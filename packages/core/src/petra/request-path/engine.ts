// Request path engine for Petra. Covers REQ-3 to REQ-10.
import { type BotId, ContractRouter, type WorkOrder } from "../../contract/index.js";
import type { Panel } from "../../panel/index.js";
import type { PanelApprovalMachine } from "../../panel-approval/index.js";
import { createDecisionRecord, createInMemoryRecordStore, type RecordStore } from "../../records/index.js";
import type { StateRecorder } from "../../state-recorder/index.js";
import {
	DEFAULT_CONFIDENCE_THRESHOLD,
	DEFAULT_TARGET_BOT,
	type PetraRequestAnswer,
	type PetraRequestState,
} from "./states.js";
import {
	type MessageComposer,
	type OwnerMessage,
	type OwnerRequest,
	PetraRequestPathError,
	type RequestDecider,
	type RequestDeciderOutput,
	type RequestRecord,
} from "./types.js";
import {
	defaultMessageComposer,
	isNeverAllowedAction,
	needsOwnerApproval,
	toWorkOrderLimits,
	validateConfidence,
	validateRequestAnswer,
} from "./validation.js";

export interface PetraRequestPathOptions {
	readonly panelApproval: PanelApprovalMachine<Panel>;
	readonly decider: RequestDecider;
	readonly recordStore?: RecordStore;
	readonly contractRouter?: ContractRouter;
	readonly messageComposer?: MessageComposer;
	readonly confidenceThreshold?: number;
	readonly recorder?: StateRecorder;
	readonly now?: () => string;
}

interface MutableRequestState {
	readonly id: string;
	readonly request: OwnerRequest;
	state: PetraRequestState;
	panelVersion: number;
	readonly targetBot: BotId;
	goal?: string;
	workOrder?: WorkOrder;
	readonly needsApproval: boolean;
	ownerApproved: boolean;
	declineReason?: string;
}

export class PetraRequestPath {
	readonly #panelApproval: PanelApprovalMachine<Panel>;
	readonly #decider: RequestDecider;
	readonly #recordStore: RecordStore;
	readonly #contractRouter: ContractRouter;
	readonly #messageComposer: MessageComposer;
	readonly #confidenceThreshold: number;
	readonly #recorder: StateRecorder | undefined;
	readonly #now: () => string;
	readonly #requests = new Map<string, MutableRequestState>();
	readonly #activeByBot = new Map<BotId, string>();
	readonly #queuesByBot = new Map<BotId, string[]>();
	readonly #messages: OwnerMessage[] = [];

	constructor(options: PetraRequestPathOptions) {
		this.#panelApproval = options.panelApproval;
		this.#decider = options.decider;
		this.#recordStore = options.recordStore ?? createInMemoryRecordStore();
		this.#contractRouter = options.contractRouter ?? new ContractRouter();
		this.#messageComposer = options.messageComposer ?? defaultMessageComposer;
		this.#confidenceThreshold = options.confidenceThreshold ?? DEFAULT_CONFIDENCE_THRESHOLD;
		this.#recorder = options.recorder;
		this.#now = options.now ?? (() => new Date().toISOString());
	}

	getRequest(requestId: string): RequestRecord | undefined {
		const item = this.#requests.get(requestId);
		return item ? this.#toRecord(item) : undefined;
	}

	getMessages(): readonly OwnerMessage[] {
		return [...this.#messages];
	}

	getMessagesForRequest(requestId: string): readonly OwnerMessage[] {
		return this.#messages.filter((message) => message.requestId === requestId);
	}

	getQueuedRequestIds(botId: BotId = DEFAULT_TARGET_BOT): readonly string[] {
		return [...(this.#queuesByBot.get(botId) ?? [])];
	}

	getActiveRequest(botId: BotId = DEFAULT_TARGET_BOT): RequestRecord | undefined {
		const activeId = this.#activeByBot.get(botId);
		return activeId ? this.getRequest(activeId) : undefined;
	}

	// Process one owner request through the request path. REQ-3 to REQ-10.
	async submitRequest(request: OwnerRequest): Promise<RequestRecord> {
		if (!request.id.trim() || !request.text.trim()) {
			throw new PetraRequestPathError("Request must include non-empty id and text.");
		}
		if (this.#requests.has(request.id)) {
			throw new PetraRequestPathError(`Request "${request.id}" already exists.`);
		}

		const snapshot = this.#panelApproval.getCurrent();
		const panel = snapshot.content;
		const panelVersion = snapshot.version;
		const targetBot = request.targetBot ?? DEFAULT_TARGET_BOT;
		const requiresYes = needsOwnerApproval(request, panel);

		const entry: MutableRequestState = {
			id: request.id,
			request,
			state: "Received",
			panelVersion,
			targetBot,
			needsApproval: requiresYes,
			ownerApproved: false,
		};
		this.#requests.set(request.id, entry);

		// REQ-5: Decline a never-allowed action with one message to the owner.
		if (isNeverAllowedAction(request.action, panel)) {
			const reason = `Action "${request.action}" is never allowed by the control panel limits.`;
			await this.#recordDecision("Is it inside the limits?", "decline", 1, "code", panelVersion);
			entry.declineReason = reason;
			this.#transition(entry, "DeclineNeverAllowed", "Declined");
			this.#messages.push({
				requestId: entry.id,
				kind: "declined",
				reason,
				text: this.#messageComposer.composeDeclineMessage({ request, reason }),
			});
			return this.#toRecord(entry);
		}

		const deciderResult = await this.#decider({ request, panel, panelVersion });
		const finalAnswer = validateRequestAnswer(deciderResult.action.answer);
		const minConfidence = this.#validateAndGetMinConfidence(deciderResult);
		entry.goal = deciderResult.goal.answer;

		// REQ-4: Record each decision with the panel version it used.
		await this.#recordDeciderAnswers(deciderResult, finalAnswer, panelVersion);

		// REQ-3: Ask the owner if any confidence value is below the threshold.
		if (minConfidence < this.#confidenceThreshold) {
			const reason = `Confidence ${minConfidence} is below threshold ${this.#confidenceThreshold}.`;
			this.#transition(entry, "AskOwnerLowConfidence", "Waiting for owner");
			this.#messages.push({
				requestId: entry.id,
				kind: "ask_owner",
				reason,
				text: this.#messageComposer.composeOwnerQuestionMessage({ request, reason }),
			});
			return this.#toRecord(entry);
		}

		// REQ-6: Wait for owner approval before starting an action that needs a yes.
		if (requiresYes) {
			if (request.proposedPanelChange !== undefined) {
				this.#panelApproval.propose(request.proposedPanelChange);
			}
			const reason = "This action needs approval from the owner before it starts.";
			this.#transition(entry, "AskOwnerApproval", "Waiting for owner");
			this.#messages.push({
				requestId: entry.id,
				kind: "ask_owner",
				reason,
				text: this.#messageComposer.composeOwnerQuestionMessage({ request, reason }),
			});
			return this.#toRecord(entry);
		}

		return this.#applyFinalAnswer(entry, panel, finalAnswer);
	}

	// Owner says yes to a waiting request. REQ-6, REQ-8, REQ-10.
	async approveRequest(requestId: string): Promise<RequestRecord> {
		const entry = this.#requireRequest(requestId);
		if (entry.state !== "Waiting for owner") {
			throw new PetraRequestPathError(`Request "${requestId}" is not waiting for the owner.`);
		}

		const snapshot = this.#panelApproval.getCurrent();
		await this.#recordDecision("Does the owner approve?", "approve", 1, "person", snapshot.version);
		entry.ownerApproved = true;

		if (entry.request.proposedPanelChange !== undefined) {
			this.#panelApproval.approve();
			this.#transition(entry, "OwnerApproveComplete", "Done");
			return this.#toRecord(entry);
		}

		if (this.#isBotBusy(entry.targetBot)) {
			this.#enqueue(entry.targetBot, entry.id);
			this.#transition(entry, "OwnerApproveQueue", "Queued");
			return this.#toRecord(entry);
		}

		this.#dispatchToBot(entry, snapshot.content, "OwnerApproveStartNow");
		return this.#toRecord(entry);
	}

	// Owner says no to a waiting request. REQ-6, REQ-9.
	async declineRequest(requestId: string, reason = "Declined by the owner."): Promise<RequestRecord> {
		const entry = this.#requireRequest(requestId);
		if (entry.state !== "Waiting for owner") {
			throw new PetraRequestPathError(`Request "${requestId}" is not waiting for the owner.`);
		}

		const snapshot = this.#panelApproval.getCurrent();
		await this.#recordDecision("Does the owner approve?", "decline", 1, "person", snapshot.version);

		if (entry.request.proposedPanelChange !== undefined && this.#panelApproval.getState() === "Proposed") {
			this.#panelApproval.decline();
		}

		entry.declineReason = reason;
		this.#transition(entry, "OwnerDecline", "Declined");
		return this.#toRecord(entry);
	}

	// Mark the active bot job as done and start the next queued request. REQ-8, REQ-9.
	completeBotJob(botId: BotId = DEFAULT_TARGET_BOT): RequestRecord {
		const entry = this.#requireActiveRequest(botId);
		this.#activeByBot.delete(botId);
		this.#transition(entry, "CompleteWork", "Done");
		this.#startNextQueued(botId);
		return this.#toRecord(entry);
	}

	// Mark the active bot job as failed and start the next queued request. REQ-8, REQ-9.
	failBotJob(botId: BotId = DEFAULT_TARGET_BOT): RequestRecord {
		const entry = this.#requireActiveRequest(botId);
		this.#activeByBot.delete(botId);
		this.#transition(entry, "FailWork", "Failed");
		this.#startNextQueued(botId);
		return this.#toRecord(entry);
	}

	#applyFinalAnswer(entry: MutableRequestState, panel: Panel, finalAnswer: PetraRequestAnswer): RequestRecord {
		if (finalAnswer === "decline") {
			const reason = "Request declined by the decision model.";
			entry.declineReason = reason;
			this.#transition(entry, "DeclineRequest", "Declined");
			this.#messages.push({
				requestId: entry.id,
				kind: "declined",
				reason,
				text: this.#messageComposer.composeDeclineMessage({ request: entry.request, reason }),
			});
			return this.#toRecord(entry);
		}

		if (finalAnswer === "ask the owner") {
			const reason = "The decision model asked for owner input.";
			this.#transition(entry, "AskOwnerDecision", "Waiting for owner");
			this.#messages.push({
				requestId: entry.id,
				kind: "ask_owner",
				reason,
				text: this.#messageComposer.composeOwnerQuestionMessage({ request: entry.request, reason }),
			});
			return this.#toRecord(entry);
		}

		// REQ-8: Start now if free and answer is "do it now", else queue it.
		if (finalAnswer === "queue it" || this.#isBotBusy(entry.targetBot)) {
			this.#enqueue(entry.targetBot, entry.id);
			this.#transition(entry, "QueueRequest", "Queued");
			return this.#toRecord(entry);
		}

		this.#dispatchToBot(entry, panel, "StartWorkNow");
		return this.#toRecord(entry);
	}

	#dispatchToBot(
		entry: MutableRequestState,
		panel: Panel,
		action: "StartWorkNow" | "OwnerApproveStartNow" | "StartQueuedWork",
	): void {
		const workOrder: WorkOrder = {
			question: entry.request.text,
			goal: entry.goal ?? "none",
			limits: toWorkOrderLimits(panel.limits),
			panelVersion: entry.panelVersion,
		};
		const validOrder = this.#contractRouter.sendWorkOrder(entry.targetBot, workOrder);
		entry.workOrder = validOrder;
		this.#activeByBot.set(entry.targetBot, entry.id);
		this.#transition(entry, action, "In progress");

		// REQ-10: Send one message to the owner saying that the work has started.
		this.#messages.push({
			requestId: entry.id,
			kind: "work_started",
			text: this.#messageComposer.composeWorkStartedMessage({
				request: entry.request,
				botId: entry.targetBot,
				workOrder: validOrder,
			}),
		});
	}

	#startNextQueued(botId: BotId): void {
		const queue = this.#queuesByBot.get(botId);
		if (!queue || queue.length === 0) {
			return;
		}
		const nextId = queue.shift();
		if (!nextId) {
			return;
		}
		const nextEntry = this.#requests.get(nextId);
		if (nextEntry?.state !== "Queued") {
			return;
		}
		const snapshot = this.#panelApproval.getCurrent();
		this.#dispatchToBot(nextEntry, snapshot.content, "StartQueuedWork");
	}

	#isBotBusy(botId: BotId): boolean {
		return this.#activeByBot.has(botId);
	}

	#enqueue(botId: BotId, requestId: string): void {
		const queue = this.#queuesByBot.get(botId) ?? [];
		queue.push(requestId);
		this.#queuesByBot.set(botId, queue);
	}

	#validateAndGetMinConfidence(result: RequestDeciderOutput): number {
		const goalConf = validateConfidence(result.goal.confidence, "goal");
		const limitsConf = validateConfidence(result.insideLimits.confidence, "insideLimits");
		const actionConf = validateConfidence(result.action.confidence, "action");
		return Math.min(goalConf, limitsConf, actionConf);
	}

	async #recordDeciderAnswers(
		result: RequestDeciderOutput,
		finalAnswer: PetraRequestAnswer,
		panelVersion: number,
	): Promise<void> {
		await this.#recordDecision(
			"Which goal does the request serve?",
			result.goal.answer,
			result.goal.confidence,
			"jev",
			panelVersion,
		);
		await this.#recordDecision(
			"Is it inside the limits?",
			result.insideLimits.answer,
			result.insideLimits.confidence,
			"jev",
			panelVersion,
		);
		await this.#recordDecision("What do we do?", finalAnswer, result.action.confidence, "jev", panelVersion);
	}

	async #recordDecision(
		question: string,
		answer: string,
		confidence: number,
		decidedBy: "jev" | "code" | "person",
		panelVersion: number,
	): Promise<void> {
		const record = createDecisionRecord({
			question,
			answer,
			confidence,
			decidedBy,
			panelVersion,
			time: this.#now(),
		});
		await this.#recordStore.appendDecision(record);
	}

	#transition(entry: MutableRequestState, action: string, nextState: PetraRequestState): void {
		const previous = entry.state;
		entry.state = nextState;
		this.#recorder?.record(previous, action, nextState);
	}

	#requireRequest(requestId: string): MutableRequestState {
		const entry = this.#requests.get(requestId);
		if (!entry) {
			throw new PetraRequestPathError(`Unknown request "${requestId}".`);
		}
		return entry;
	}

	#requireActiveRequest(botId: BotId): MutableRequestState {
		const activeId = this.#activeByBot.get(botId);
		if (!activeId) {
			throw new PetraRequestPathError(`No active request for bot "${botId}".`);
		}
		return this.#requireRequest(activeId);
	}

	#toRecord(entry: MutableRequestState): RequestRecord {
		return {
			id: entry.id,
			request: entry.request,
			state: entry.state,
			panelVersion: entry.panelVersion,
			targetBot: entry.targetBot,
			goal: entry.goal,
			workOrder: entry.workOrder,
			needsApproval: entry.needsApproval,
			ownerApproved: entry.ownerApproved,
			declineReason: entry.declineReason,
		};
	}
}
