// Cordis plugin for the business control panel and panel approval.
// Saves each panel version and its decision atomically through the durable plugin (PNL-11, Decision 20).
import {
	createDecisionRecord,
	InMemoryPanelVersionStore,
	type Panel,
	PanelApprovalMachine,
	type PanelSnapshot,
	validatePanel,
} from "@tensquads-platform/core";
import type { Context } from "cordis";
import { createConfigSchema, isRecord, issue } from "../schema.js";

export type PanelPluginConfig = Record<string, never>;

export interface PanelCommitOptions {
	readonly now?: () => string;
	readonly beforeDecisionHook?: () => Promise<void>;
}

export interface PanelCommitResult {
	readonly snapshot: PanelSnapshot<Panel>;
	readonly entryId: string;
}

export interface PanelService {
	initializePanel(businessId: string, initialPanel: Panel, options?: PanelCommitOptions): Promise<PanelCommitResult>;
	getCurrent(businessId: string): Promise<PanelSnapshot<Panel> | undefined>;
	getAsOfDecision(businessId: string, entryId: string): Promise<PanelSnapshot<Panel> | undefined>;
	proposeChange(businessId: string, nextPanel: Panel): Promise<PanelSnapshot<Panel>>;
	approveChange(businessId: string, options?: PanelCommitOptions): Promise<PanelCommitResult>;
	declineChange(businessId: string, options?: { readonly now?: () => string }): Promise<PanelCommitResult>;
	ownerChange(businessId: string, nextPanel: Panel, options?: PanelCommitOptions): Promise<PanelCommitResult>;
	getMachine(businessId: string): Promise<PanelApprovalMachine<Panel>>;
}

declare module "cordis" {
	interface Context {
		panel: PanelService;
	}
}

export const panelConfigSchema = createConfigSchema<PanelPluginConfig>((input) => {
	if (input === undefined) {
		return {};
	}
	if (!isRecord(input)) {
		return issue("Panel plugin config must be an object.");
	}
	return {};
});

function assertValidPanel(panel: Panel): Panel {
	const result = validatePanel(panel);
	if (!result.ok) {
		throw new Error(`Invalid control panel: ${result.errors.join("; ")}`);
	}
	return result.value;
}

function createPanelService(ctx: Context): PanelService {
	const machines = new Map<string, PanelApprovalMachine<Panel>>();

	function setMachineFromSnapshot(businessId: string, snapshot: PanelSnapshot<Panel>): PanelApprovalMachine<Panel> {
		const store = new InMemoryPanelVersionStore<Panel>();
		store.save(snapshot);
		const machine = new PanelApprovalMachine<Panel>(snapshot.content, { store });
		machines.set(businessId, machine);
		return machine;
	}

	async function getMachine(businessId: string): Promise<PanelApprovalMachine<Panel>> {
		const existing = machines.get(businessId);
		if (existing) {
			return existing;
		}
		const stored = await ctx.durable.readPanel(businessId);
		if (!stored) {
			throw new Error(`No control panel initialized for business "${businessId}".`);
		}
		return setMachineFromSnapshot(businessId, stored);
	}

	async function commitTransition(
		businessId: string,
		question: string,
		previous: PanelSnapshot<Panel> | undefined,
		nextSnapshot: PanelSnapshot<Panel>,
		options?: PanelCommitOptions,
	): Promise<PanelCommitResult> {
		const decision = createDecisionRecord({
			question,
			answer: "approve",
			confidence: 1,
			decidedBy: "person",
			panelVersion: nextSnapshot.version,
			time: (options?.now ?? (() => new Date().toISOString()))(),
		});
		try {
			const { entryId } = await ctx.durable.commitPanelWithDecision(businessId, {
				snapshot: nextSnapshot,
				decision,
				...(options?.beforeDecisionHook ? { beforeDecisionHook: options.beforeDecisionHook } : {}),
			});
			return { snapshot: nextSnapshot, entryId };
		} catch (error) {
			if (previous) {
				setMachineFromSnapshot(businessId, previous);
			}
			throw error;
		}
	}

	return {
		async initializePanel(
			businessId: string,
			initialPanel: Panel,
			options?: PanelCommitOptions,
		): Promise<PanelCommitResult> {
			const valid = assertValidPanel(initialPanel);
			const snapshot: PanelSnapshot<Panel> = { version: 1, content: structuredClone(valid) };
			const result = await commitTransition(
				businessId,
				"Initialize the business control panel?",
				undefined,
				snapshot,
				options,
			);
			setMachineFromSnapshot(businessId, snapshot);
			return result;
		},

		async getCurrent(businessId: string): Promise<PanelSnapshot<Panel> | undefined> {
			return ctx.durable.readPanel(businessId);
		},

		async getAsOfDecision(businessId: string, entryId: string): Promise<PanelSnapshot<Panel> | undefined> {
			return ctx.durable.readPanelAsOf(businessId, entryId);
		},

		async proposeChange(businessId: string, nextPanel: Panel): Promise<PanelSnapshot<Panel>> {
			const valid = assertValidPanel(nextPanel);
			const machine = await getMachine(businessId);
			return machine.propose(valid);
		},

		async approveChange(businessId: string, options?: PanelCommitOptions): Promise<PanelCommitResult> {
			const machine = await getMachine(businessId);
			const previous = machine.getCurrent();
			const nextSnapshot = machine.approve();
			return commitTransition(
				businessId,
				"Does the owner approve the panel change?",
				previous,
				nextSnapshot,
				options,
			);
		},

		async declineChange(businessId: string, options?: { readonly now?: () => string }): Promise<PanelCommitResult> {
			const machine = await getMachine(businessId);
			const snapshot = machine.decline();
			const decision = createDecisionRecord({
				question: "Does the owner approve the panel change?",
				answer: "decline",
				confidence: 1,
				decidedBy: "person",
				panelVersion: snapshot.version,
				time: (options?.now ?? (() => new Date().toISOString()))(),
			});
			const { entryId } = await ctx.durable.appendDecision(businessId, decision);
			return { snapshot, entryId };
		},

		async ownerChange(
			businessId: string,
			nextPanel: Panel,
			options?: PanelCommitOptions,
		): Promise<PanelCommitResult> {
			const valid = assertValidPanel(nextPanel);
			const machine = await getMachine(businessId);
			const previous = machine.getCurrent();
			const nextSnapshot = machine.ownerChange(valid);
			return commitTransition(
				businessId,
				"Does the owner update the control panel?",
				previous,
				nextSnapshot,
				options,
			);
		},

		getMachine,
	};
}

export const panelPlugin = {
	name: "panel",
	provide: "panel",
	inject: ["durable"],
	Config: panelConfigSchema,
	apply(ctx: Context, _config: PanelPluginConfig): void {
		ctx.provide("panel", createPanelService(ctx));
	},
};
