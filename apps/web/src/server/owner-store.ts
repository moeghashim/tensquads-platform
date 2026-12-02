// In-process owner channel store for the v1 owner web app.
// Reuses @tensquads-platform/core OwnerChannel, PanelApprovalMachine, PetraRequestPath, and demo Machu.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PlatformOwnerMessage } from "@tensquads/ui/schemas";
import {
	type ApprovalDecision,
	createMeasure,
	type DecideApprovalOutcome,
	OwnerChannel,
	type OwnerChannelEntry,
	type Panel,
	PanelApprovalMachine,
	type PanelEditInput,
	type PanelSnapshot,
	type PendingApproval,
	PetraRequestPath,
	type RequestDecider,
	runDemoMachu,
	validatePanel,
} from "@tensquads-platform/core";

export interface OwnerWebState {
	readonly snapshot: PanelSnapshot<Panel>;
	readonly messages: readonly OwnerChannelEntry[];
	readonly pendingApprovals: readonly PendingApproval[];
	readonly platformMessages: readonly PlatformOwnerMessage[];
}

function createInitialPanel(): Panel {
	const result = validatePanel({
		mission: "Serve fresh lunch fast to local office workers.",
		goals: [
			{ id: "g1", title: "Grow weekday lunch orders" },
			{ id: "g2", title: "Keep food cost under 30%" },
		],
		stage: "Growing",
		limits: {
			monthlyBudget: 2000,
			actionsNeedingApproval: ["launch_promo", "update_panel"],
			neverAllowedActions: ["delete_reviews"],
		},
		marketPosition: ["Fast weekday lunch near downtown offices."],
		openWork: [],
		performance: [
			createMeasure("g1", 100, 82, "2026-12-01", "higher-is-better"),
			createMeasure("g2", 30, 28, "2026-12-01", "lower-is-better"),
		],
	});
	if (!result.ok) {
		throw new Error(`Invalid initial panel: ${result.errors.join("; ")}`);
	}
	return result.value;
}

function createV1Decider(): RequestDecider {
	return ({ panel }) => ({
		goal: { answer: panel.goals[0]?.id ?? "none", confidence: 0.95 },
		insideLimits: { answer: "yes", confidence: 0.95 },
		action: { answer: "do it now", confidence: 0.95 },
	});
}

function getDataFilePath(): string {
	const baseDir = process.env.TENSQUADS_DATA_DIR?.trim() || join(process.cwd(), ".cache", "owner-web");
	return join(baseDir, "panel-snapshot.json");
}

function tryReadSavedSnapshot(): PanelSnapshot<Panel> | undefined {
	try {
		const file = getDataFilePath();
		if (!existsSync(file)) {
			return undefined;
		}
		const parsed = JSON.parse(readFileSync(file, "utf8")) as PanelSnapshot<Panel>;
		const validated = validatePanel(parsed.content);
		if (!validated.ok || typeof parsed.version !== "number" || parsed.version < 1) {
			return undefined;
		}
		return { version: parsed.version, content: validated.value };
	} catch {
		return undefined;
	}
}

function trySaveSnapshot(snapshot: PanelSnapshot<Panel>): void {
	try {
		const file = getDataFilePath();
		const dir = join(file, "..");
		mkdirSync(dir, { recursive: true });
		writeFileSync(file, JSON.stringify(snapshot, null, 2), "utf8");
	} catch {
		// Read-only runtimes (for example Cloudflare Workers) run in memory.
	}
}

function toPlatformMessages(entries: readonly OwnerChannelEntry[]): readonly PlatformOwnerMessage[] {
	const result: PlatformOwnerMessage[] = [];
	for (const entry of entries) {
		if (entry.kind === "petra_message") {
			result.push({
				seq: entry.seq,
				at: entry.at,
				type: "reply",
				text: entry.text,
			});
		} else if (entry.kind === "approval_request") {
			result.push({
				seq: entry.seq,
				at: entry.at,
				type: "approval_request",
				approvalId: entry.approval.approvalId,
				action: entry.approval.action,
				content: entry.approval.summary,
				contentHash: entry.approval.contentHash,
				rule: entry.approval.kind === "panel_change" ? "panel_change" : "needs_approval",
				limit: null,
				amount: null,
				bot: "petra",
				taskId: entry.approval.requestId ?? entry.approval.approvalId,
			});
		} else if (entry.kind === "approval_decision") {
			result.push({
				seq: entry.seq,
				at: entry.at,
				type: "approval_decided",
				approvalId: entry.approvalId,
				decision: entry.decision === "approve" ? "approve" : "reject",
			});
		}
	}
	return result;
}

class InProcessOwnerRuntime {
	readonly #panelApproval: PanelApprovalMachine<Panel>;
	readonly #petra: PetraRequestPath;
	readonly #channel: OwnerChannel;

	constructor() {
		const saved = tryReadSavedSnapshot();
		const initialPanel = saved?.content ?? createInitialPanel();
		this.#panelApproval = new PanelApprovalMachine<Panel>(initialPanel);
		this.#petra = new PetraRequestPath({
			panelApproval: this.#panelApproval,
			decider: createV1Decider(),
		});
		this.#channel = new OwnerChannel({
			panelApproval: this.#panelApproval,
			petra: this.#petra,
		});
	}

	getState(): OwnerWebState {
		const messages = this.#channel.getMessages();
		return {
			snapshot: this.#channel.getPanelSnapshot(),
			messages,
			pendingApprovals: this.#channel.getPendingApprovals(),
			platformMessages: toPlatformMessages(messages),
		};
	}

	async sendOwnerMessage(text: string, action?: string): Promise<OwnerWebState> {
		const outcome = await this.#channel.sendOwnerMessage(text, action ? { action } : {});
		if (outcome.request.state === "In progress" && outcome.request.workOrder) {
			const botResult = runDemoMachu(outcome.request.workOrder);
			this.#petra.completeBotJob(outcome.request.targetBot);
			const summary = botResult.findings.map((finding) => `${finding.text} (${finding.source})`).join(" ");
			this.#channel.getPetraHandle().postMessage({
				requestId: outcome.request.id,
				text: summary,
			});
			if (botResult.proposedPanelChange) {
				const current = this.#channel.getPanelSnapshot().content;
				this.#channel.getPetraHandle().requestPanelChangeApproval({
					summary: botResult.proposedPanelChange.summary,
					proposedPanel: {
						...current,
						marketPosition: [...current.marketPosition, botResult.proposedPanelChange.summary],
					},
					action: "update_panel",
				});
			}
		}
		return this.getState();
	}

	async decideApproval(
		approvalId: string,
		decision: ApprovalDecision,
	): Promise<{ readonly outcome: DecideApprovalOutcome; readonly state: OwnerWebState }> {
		const outcome = await this.#channel.decideApproval(approvalId, decision);
		trySaveSnapshot(outcome.panelSnapshot);
		return { outcome, state: this.getState() };
	}

	editPanel(edits: PanelEditInput): { readonly snapshot: PanelSnapshot<Panel>; readonly state: OwnerWebState } {
		const snapshot = this.#channel.editPanel(edits);
		trySaveSnapshot(snapshot);
		return { snapshot, state: this.getState() };
	}
}

let singleton: InProcessOwnerRuntime | undefined;

export function getOwnerRuntime(): InProcessOwnerRuntime {
	if (!singleton) {
		singleton = new InProcessOwnerRuntime();
	}
	return singleton;
}
