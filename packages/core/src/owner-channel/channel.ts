// Owner channel core module: OWN-1, OWN-2, OWN-3, OWN-4, OWN-5.
import { PETRA_ID, type PetraId } from "../contract/index.js";
import { type Measure, type Panel, recordMeasureValue, validatePanel } from "../panel/index.js";
import type { PanelApprovalMachine, PanelSnapshot } from "../panel-approval/index.js";
import {
	type OwnerMessageKind,
	PetraRequestPath,
	type RequestDecider,
	type RequestRecord,
} from "../petra/request-path/index.js";
import {
	type ApprovalDecision,
	type DecideApprovalOutcome,
	OWNER_ID,
	type OwnerChannelEntry,
	OwnerChannelError,
	type PanelEditInput,
	type PendingApproval,
	type PerformanceNumberUpdate,
	type PetraOwnerHandle,
	type PostPetraMessageInput,
	type ProposePanelChangeInput,
	type SendOwnerMessageOptions,
	type SendOwnerMessageOutcome,
} from "./types.js";

export interface OwnerChannelOptions {
	readonly panelApproval: PanelApprovalMachine<Panel>;
	readonly petra?: PetraRequestPath;
	readonly decider?: RequestDecider;
	readonly now?: () => string;
}

function hashText(input: string): string {
	let hash = 2166136261;
	for (let i = 0; i < input.length; i += 1) {
		hash ^= input.charCodeAt(i);
		hash = Math.imul(hash, 16777619);
	}
	return (hash >>> 0).toString(16).padStart(8, "0");
}

function defaultDecider(): RequestDecider {
	return ({ panel }) => ({
		goal: { answer: panel.goals[0]?.id ?? "none", confidence: 0.95 },
		insideLimits: { answer: "yes", confidence: 0.95 },
		action: { answer: "do it now", confidence: 0.95 },
	});
}

function applyPerformanceUpdates(
	current: readonly Measure[],
	updates: readonly PerformanceNumberUpdate[] | undefined,
): Measure[] {
	const next = [...current];
	if (!updates || updates.length === 0) {
		return next;
	}
	for (const update of updates) {
		const index = next.findIndex((measure) => measure.goalId === update.goalId);
		if (index === -1) {
			throw new OwnerChannelError(`Unknown goal "${update.goalId}" in performance update.`);
		}
		next[index] = recordMeasureValue(next[index]!, update.value, update.date);
	}
	return next;
}

export class OwnerChannel {
	readonly #panelApproval: PanelApprovalMachine<Panel>;
	readonly #petra: PetraRequestPath;
	readonly #now: () => string;
	readonly #entries: OwnerChannelEntry[] = [];
	readonly #approvals = new Map<string, PendingApproval>();
	#seq = 0;
	#requestSeq = 0;
	#approvalSeq = 0;

	constructor(options: OwnerChannelOptions) {
		this.#panelApproval = options.panelApproval;
		this.#now = options.now ?? (() => new Date().toISOString());
		this.#petra =
			options.petra ??
			new PetraRequestPath({
				panelApproval: options.panelApproval,
				decider: options.decider ?? defaultDecider(),
				now: this.#now,
			});
	}

	// Only Petra can send messages to the owner (OWN-3).
	assertSenderAllowed(sender: string): asserts sender is PetraId {
		if (sender !== PETRA_ID) {
			throw new OwnerChannelError(`Only Petra can send messages to the owner. Sender "${sender}" is not allowed.`);
		}
	}

	getPetraHandle(): PetraOwnerHandle {
		return {
			postMessage: (input) => this.postFromPetra(input),
			requestPanelChangeApproval: (input) => this.requestPanelChangeApproval(input),
		};
	}

	getMessages(): readonly OwnerChannelEntry[] {
		return [...this.#entries];
	}

	getPendingApprovals(): readonly PendingApproval[] {
		return [...this.#approvals.values()].filter((item) => item.status === "pending");
	}

	getPanelSnapshot(): PanelSnapshot<Panel> {
		return this.#panelApproval.getCurrent();
	}

	// Owner sends a plain-text request to Petra (OWN-1) and receives Petra's replies (OWN-2).
	async sendOwnerMessage(text: string, options: SendOwnerMessageOptions = {}): Promise<SendOwnerMessageOutcome> {
		const trimmed = text.trim();
		if (trimmed.length === 0) {
			throw new OwnerChannelError("Owner message text must not be empty.");
		}

		const requestId = options.id?.trim() || `req-${++this.#requestSeq}`;
		const startIndex = this.#entries.length;
		this.#append({ from: OWNER_ID, kind: "owner_message", requestId, text: trimmed });

		const record = await this.#petra.submitRequest({
			id: requestId,
			text: trimmed,
			...(options.action ? { action: options.action } : {}),
			...(options.proposedPanelChange ? { proposedPanelChange: options.proposedPanelChange } : {}),
			...(options.targetBot ? { targetBot: options.targetBot } : {}),
		});

		this.#deliverPetraRequestMessages(requestId);
		const approval =
			record.state === "Waiting for owner" ? this.#recordWaitingApproval(requestId, trimmed, options) : undefined;

		return {
			request: record,
			messages: this.#entries.slice(startIndex),
			...(approval ? { approval } : {}),
		};
	}

	// Deliver a message from Petra to the owner channel (OWN-2, OWN-3).
	postFromPetra(input: PostPetraMessageInput): OwnerChannelEntry {
		this.assertSenderAllowed(PETRA_ID);
		const trimmed = input.text.trim();
		if (trimmed.length === 0) {
			throw new OwnerChannelError("Petra message text must not be empty.");
		}
		return this.#append({
			from: PETRA_ID,
			kind: "petra_message",
			text: trimmed,
			...(input.requestId ? { requestId: input.requestId } : {}),
			...(input.messageKind ? { messageKind: input.messageKind } : {}),
		});
	}

	// Propose a control panel change for owner approval (OWN-4, reusing PanelApprovalMachine).
	requestPanelChangeApproval(input: ProposePanelChangeInput): PendingApproval {
		const summary = input.summary.trim();
		if (summary.length === 0) {
			throw new OwnerChannelError("Panel change proposal summary must not be empty.");
		}
		const validated = validatePanel(input.proposedPanel);
		if (!validated.ok) {
			throw new OwnerChannelError(`Invalid proposed panel: ${validated.errors.join("; ")}`);
		}
		this.#panelApproval.propose(validated.value);

		const approvalId = `apr-${++this.#approvalSeq}`;
		const action = input.action?.trim() || "update_panel";
		const approval: PendingApproval = {
			approvalId,
			kind: "panel_change",
			action,
			summary,
			contentHash: hashText(`${approvalId}:${action}:${summary}`),
			proposedPanel: structuredClone(validated.value),
			status: "pending",
		};
		this.#approvals.set(approvalId, approval);
		this.#append({ from: PETRA_ID, kind: "approval_request", approval });
		return approval;
	}

	// Owner approves or declines a pending approval request (OWN-4).
	async decideApproval(approvalId: string, decision: ApprovalDecision): Promise<DecideApprovalOutcome> {
		// The decision comes from the web. Refuse a value that is not one of the two buttons.
		if (decision !== "approve" && decision !== "decline") {
			throw new OwnerChannelError(`Unknown decision "${String(decision)}". Use "approve" or "decline".`);
		}
		const existing = this.#requirePendingApproval(approvalId);
		const { nextState, requestRecord } = await this.#applyApprovalDecision(existing, decision);
		const updated: PendingApproval = {
			...existing,
			status: decision === "approve" ? "approved" : "declined",
			nextState,
		};
		this.#approvals.set(approvalId, updated);
		this.#append({ from: OWNER_ID, kind: "approval_decision", approvalId, decision, nextState });

		const panelSnapshot = this.#panelApproval.getCurrent();
		const verb = decision === "approve" ? "Approved" : "Declined";
		this.postFromPetra({
			...(existing.requestId ? { requestId: existing.requestId } : {}),
			text: `${verb} "${existing.summary}". Next state: ${nextState}.`,
		});

		return {
			approval: updated,
			...(requestRecord ? { request: requestRecord } : {}),
			panelSnapshot,
			nextState,
		};
	}

	// Owner edits mission, goals, stage, limits, or performance numbers on the panel (OWN-5).
	editPanel(edits: PanelEditInput): PanelSnapshot<Panel> {
		const current = this.#panelApproval.getCurrent().content;
		const candidate: Panel = {
			...current,
			mission: edits.mission ?? current.mission,
			goals: edits.goals ? [...edits.goals] : [...current.goals],
			stage: edits.stage ?? current.stage,
			limits: edits.limits ?? current.limits,
			performance: applyPerformanceUpdates(current.performance, edits.performanceUpdates),
		};

		const validated = validatePanel(candidate);
		if (!validated.ok) {
			throw new OwnerChannelError(`Invalid panel edit: ${validated.errors.join("; ")}`);
		}
		return this.#panelApproval.ownerChange(validated.value);
	}

	#deliverPetraRequestMessages(requestId: string): void {
		for (const msg of this.#petra.getMessagesForRequest(requestId)) {
			this.postFromPetra({ requestId, text: msg.text, messageKind: msg.kind });
		}
	}

	#recordWaitingApproval(requestId: string, summary: string, options: SendOwnerMessageOptions): PendingApproval {
		const approvalId = `apr-${++this.#approvalSeq}`;
		const kind = options.proposedPanelChange ? "panel_change" : "action";
		const action = options.action ?? (kind === "panel_change" ? "update_panel" : "confirm_request");
		const approval: PendingApproval = {
			approvalId,
			requestId,
			kind,
			action,
			summary,
			contentHash: hashText(`${approvalId}:${action}:${summary}`),
			...(options.proposedPanelChange ? { proposedPanel: structuredClone(options.proposedPanelChange) } : {}),
			status: "pending",
		};
		this.#approvals.set(approvalId, approval);
		this.#append({ from: PETRA_ID, kind: "approval_request", approval });
		return approval;
	}

	#requirePendingApproval(approvalId: string): PendingApproval {
		const existing = this.#approvals.get(approvalId);
		if (!existing) {
			throw new OwnerChannelError(`Unknown approval "${approvalId}".`);
		}
		if (existing.status !== "pending") {
			throw new OwnerChannelError(`Approval "${approvalId}" is already ${existing.status}.`);
		}
		return existing;
	}

	async #applyApprovalDecision(
		existing: PendingApproval,
		decision: ApprovalDecision,
	): Promise<{ readonly nextState: string; readonly requestRecord?: RequestRecord }> {
		if (existing.requestId) {
			const requestRecord =
				decision === "approve"
					? await this.#petra.approveRequest(existing.requestId)
					: await this.#petra.declineRequest(existing.requestId);
			return { nextState: requestRecord.state, requestRecord };
		}
		if (decision === "approve") {
			this.#panelApproval.approve();
		} else {
			this.#panelApproval.decline();
		}
		return { nextState: this.#panelApproval.getState() };
	}

	#append(
		entry:
			| {
					readonly from: typeof OWNER_ID;
					readonly kind: "owner_message";
					readonly requestId: string;
					readonly text: string;
			  }
			| {
					readonly from: PetraId;
					readonly kind: "petra_message";
					readonly requestId?: string;
					readonly text: string;
					readonly messageKind?: OwnerMessageKind;
			  }
			| { readonly from: PetraId; readonly kind: "approval_request"; readonly approval: PendingApproval }
			| {
					readonly from: typeof OWNER_ID;
					readonly kind: "approval_decision";
					readonly approvalId: string;
					readonly decision: ApprovalDecision;
					readonly nextState: string;
			  },
	): OwnerChannelEntry {
		const seq = ++this.#seq;
		const fullEntry: OwnerChannelEntry = {
			...entry,
			id: `msg-${seq}`,
			seq,
			at: this.#now(),
		};
		this.#entries.push(fullEntry);
		return fullEntry;
	}
}
