// Cordis plugin for the owner channel.
// Wraps @tensquads-platform/core OwnerChannel and connects Petra, Machu, and the control panel.
import {
	type ApprovalDecision,
	type DecideApprovalOutcome,
	OwnerChannel,
	type OwnerChannelEntry,
	type Panel,
	type PanelEditInput,
	type PanelSnapshot,
	type PendingApproval,
	PetraRequestPath,
	type RequestDecider,
	type SendOwnerMessageOptions,
	type SendOwnerMessageOutcome,
} from "@tensquads-platform/core";
import type { Context } from "cordis";
import { createConfigSchema, isRecord, issue } from "../schema.js";
import { countEvent, countSubmission } from "./counts/record.js";

export interface OwnerPluginConfig {
	readonly decider?: RequestDecider;
}

export interface OwnerService {
	getChannel(businessId: string): Promise<OwnerChannel>;
	getMessages(businessId: string): Promise<readonly OwnerChannelEntry[]>;
	getPendingApprovals(businessId: string): Promise<readonly PendingApproval[]>;
	sendMessage(businessId: string, text: string, options?: SendOwnerMessageOptions): Promise<SendOwnerMessageOutcome>;
	decideApproval(businessId: string, approvalId: string, decision: ApprovalDecision): Promise<DecideApprovalOutcome>;
	editPanel(businessId: string, edits: PanelEditInput): Promise<PanelSnapshot<Panel>>;
}

declare module "cordis" {
	interface Context {
		owner: OwnerService;
	}
}

export const ownerConfigSchema = createConfigSchema<OwnerPluginConfig>((input) => {
	if (input === undefined) {
		return {};
	}
	if (!isRecord(input)) {
		return issue("Owner plugin config must be an object.");
	}
	if (input.decider !== undefined && typeof input.decider !== "function") {
		return issue("Owner decider must be a function.", ["decider"]);
	}
	return {
		...(typeof input.decider === "function" ? { decider: input.decider as RequestDecider } : {}),
	};
});

function defaultOwnerDecider(): RequestDecider {
	return ({ panel }) => ({
		goal: { answer: panel.goals[0]?.id ?? "none", confidence: 0.95 },
		insideLimits: { answer: "yes", confidence: 0.95 },
		action: { answer: "do it now", confidence: 0.95 },
	});
}

function createOwnerService(ctx: Context, config: OwnerPluginConfig): OwnerService {
	const channels = new Map<string, OwnerChannel>();
	const petraPaths = new Map<string, PetraRequestPath>();

	async function getOrCreate(businessId: string): Promise<{ channel: OwnerChannel; petra: PetraRequestPath }> {
		const existingChannel = channels.get(businessId);
		const existingPetra = petraPaths.get(businessId);
		if (existingChannel && existingPetra) {
			return { channel: existingChannel, petra: existingPetra };
		}

		const panelApproval = await ctx.panel.getMachine(businessId);
		const recordStore = ctx.records.createStore(businessId);
		const petra = new PetraRequestPath({
			panelApproval,
			decider: config.decider ?? defaultOwnerDecider(),
			recordStore,
		});
		const channel = new OwnerChannel({
			panelApproval,
			petra,
		});
		channels.set(businessId, channel);
		petraPaths.set(businessId, petra);
		return { channel, petra };
	}

	async function runBotWorkIfStarted(
		businessId: string,
		channel: OwnerChannel,
		petra: PetraRequestPath,
		outcome: SendOwnerMessageOutcome,
	): Promise<void> {
		if (outcome.request.state !== "In progress" || !outcome.request.workOrder) {
			return;
		}
		await countEvent(ctx.counts, businessId, "work_order");
		let result: Awaited<ReturnType<typeof ctx.machu.runJob>>;
		try {
			result = await ctx.machu.runJob(businessId, outcome.request.workOrder);
		} catch (error) {
			await countEvent(ctx.counts, businessId, "failed_run");
			throw error;
		}
		petra.completeBotJob(outcome.request.targetBot);
		const summary = result.findings.map((finding) => `${finding.text} (${finding.source})`).join(" ");
		channel.getPetraHandle().postMessage({
			requestId: outcome.request.id,
			text: summary,
		});
		if (result.proposedPanelChange) {
			const current = channel.getPanelSnapshot().content;
			const proposedPanel: Panel = {
				...current,
				marketPosition: [...current.marketPosition, result.proposedPanelChange.summary],
			};
			channel.getPetraHandle().requestPanelChangeApproval({
				summary: result.proposedPanelChange.summary,
				proposedPanel,
				action: "update_panel",
			});
		}
	}

	return {
		async getChannel(businessId: string): Promise<OwnerChannel> {
			const { channel } = await getOrCreate(businessId);
			return channel;
		},

		async getMessages(businessId: string): Promise<readonly OwnerChannelEntry[]> {
			const { channel } = await getOrCreate(businessId);
			return channel.getMessages();
		},

		async getPendingApprovals(businessId: string): Promise<readonly PendingApproval[]> {
			const { channel } = await getOrCreate(businessId);
			return channel.getPendingApprovals();
		},

		async sendMessage(
			businessId: string,
			text: string,
			options?: SendOwnerMessageOptions,
		): Promise<SendOwnerMessageOutcome> {
			const { channel, petra } = await getOrCreate(businessId);
			const outcome = await channel.sendOwnerMessage(text, options);
			await countSubmission(ctx.counts, businessId, outcome.request);
			await runBotWorkIfStarted(businessId, channel, petra, outcome);
			return outcome;
		},

		async decideApproval(
			businessId: string,
			approvalId: string,
			decision: ApprovalDecision,
		): Promise<DecideApprovalOutcome> {
			const { channel } = await getOrCreate(businessId);
			return channel.decideApproval(approvalId, decision);
		},

		async editPanel(businessId: string, edits: PanelEditInput): Promise<PanelSnapshot<Panel>> {
			const { channel } = await getOrCreate(businessId);
			const nextSnapshot = channel.editPanel(edits);
			await ctx.durable.commitPanelWithDecision(businessId, {
				snapshot: nextSnapshot,
				decision: {
					question: "Does the owner update the control panel?",
					answer: "approve",
					confidence: 1,
					decidedBy: "person",
					panelVersion: nextSnapshot.version,
					time: new Date().toISOString(),
				},
			});
			return nextSnapshot;
		},
	};
}

export const ownerPlugin = {
	name: "owner",
	provide: "owner",
	inject: ["counts", "durable", "panel", "records", "machu"],
	Config: ownerConfigSchema,
	apply(ctx: Context, config: OwnerPluginConfig): void {
		ctx.provide("owner", createOwnerService(ctx, config));
	},
};
