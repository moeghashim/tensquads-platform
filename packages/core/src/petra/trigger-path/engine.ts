// Trigger path engine for Petra. Covers TRG-1, TRG-2, TRG-4, TRG-5, TRG-6 and TRG-7.
import {
	type BotId,
	type BotResult,
	ContractRouter,
	validateBotId,
	validateBotResult,
	type WorkOrder,
} from "../../contract/index.js";
import { type Panel, recordMeasureValue } from "../../panel/index.js";
import type { PanelApprovalMachine } from "../../panel-approval/index.js";
import { createDecisionRecord, createInMemoryRecordStore, type RecordStore } from "../../records/index.js";
import type { StateRecorder } from "../../state-recorder/index.js";
import { DEFAULT_TARGET_BOT, toWorkOrderLimits, validateConfidence } from "../request-path/index.js";
import type { OwnerMessageLevel, PetraTriggerAnswer, PetraTriggerState } from "./states.js";
import {
	type BotResultTriggerInput,
	type PerformanceCauseFinder,
	type PerformanceMessageParts,
	type PerformanceUpdateInput,
	type PerformanceUpdateOutcome,
	PetraTriggerPathError,
	type TriggerDecider,
	type TriggerKind,
	type TriggerMessageComposer,
	type TriggerOwnerMessage,
	type TriggerRecord,
} from "./types.js";
import {
	buildPerformanceMessageParts,
	defaultTriggerMessageComposer,
	findPerformanceCauseOnPanel,
	validateOwnerMessageLevel,
	validateTriggerAnswer,
} from "./validation.js";

export interface PetraTriggerPathOptions {
	readonly panelApproval: PanelApprovalMachine<Panel>;
	readonly decider: TriggerDecider;
	readonly recordStore?: RecordStore;
	readonly contractRouter?: ContractRouter;
	readonly messageComposer?: TriggerMessageComposer;
	readonly findCause?: PerformanceCauseFinder;
	readonly recorder?: StateRecorder;
	readonly now?: () => string;
}

interface MutableTriggerState {
	readonly id: string;
	readonly kind: TriggerKind;
	state: PetraTriggerState;
	readonly visitedStates: PetraTriggerState[];
	readonly panelVersion: number;
	finalAnswer?: PetraTriggerAnswer;
	goal?: string;
	workOrder?: WorkOrder;
	ownerApproved: boolean;
	declineReason?: string;
}

interface TriggerApplyContext {
	readonly entry: MutableTriggerState;
	readonly panel: Panel;
	readonly finalAnswer: PetraTriggerAnswer;
	readonly summary: string;
	readonly targetBot: BotId;
	readonly followUpQuestion?: string;
	readonly proposedPanel?: Panel;
	readonly botResult?: BotResult;
	readonly performance?: PerformanceMessageParts;
}

export class PetraTriggerPath {
	readonly #panelApproval: PanelApprovalMachine<Panel>;
	readonly #decider: TriggerDecider;
	readonly #recordStore: RecordStore;
	readonly #contractRouter: ContractRouter;
	readonly #messageComposer: TriggerMessageComposer;
	readonly #findCause: PerformanceCauseFinder;
	readonly #recorder: StateRecorder | undefined;
	readonly #now: () => string;
	readonly #triggers = new Map<string, MutableTriggerState>();
	readonly #messages: TriggerOwnerMessage[] = [];

	constructor(options: PetraTriggerPathOptions) {
		this.#panelApproval = options.panelApproval;
		this.#decider = options.decider;
		this.#recordStore = options.recordStore ?? createInMemoryRecordStore();
		this.#contractRouter = options.contractRouter ?? new ContractRouter();
		this.#messageComposer = options.messageComposer ?? defaultTriggerMessageComposer;
		this.#findCause = options.findCause ?? (({ panel }) => findPerformanceCauseOnPanel(panel));
		this.#recorder = options.recorder;
		this.#now = options.now ?? (() => new Date().toISOString());
	}

	getTrigger(triggerId: string): TriggerRecord | undefined {
		const item = this.#triggers.get(triggerId);
		return item ? this.#toRecord(item) : undefined;
	}

	getMessages(): readonly TriggerOwnerMessage[] {
		return [...this.#messages];
	}

	getMessagesForTrigger(triggerId: string): readonly TriggerOwnerMessage[] {
		return this.#messages.filter((message) => message.triggerId === triggerId);
	}

	// Process a finished bot result (CON-2 shape) as a trigger. TRG-1, TRG-4, TRG-5.
	async handleBotResult(input: BotResultTriggerInput): Promise<TriggerRecord> {
		this.#assertNewTriggerId(input.id);
		const botId = validateBotId(input.botId);
		const validResult = validateBotResult(input.result);

		const snapshot = this.#panelApproval.getCurrent();
		const panel = snapshot.content;
		const panelVersion = snapshot.version;

		const entry = this.#createEntry(input.id, "bot_result", panelVersion);
		this.#transition(entry, "ReceiveBotResult", "Reading result");

		const deciderOutput = await this.#decider({
			triggerId: entry.id,
			kind: "bot_result",
			panel,
			panelVersion,
			botResult: validResult,
		});
		const finalAnswer = this.#applyDeciderOutput(entry, deciderOutput);

		const summary =
			validResult.proposedPanelChange?.summary ??
			validResult.findings.map((finding) => finding.text).join(" ") ??
			`Bot ${botId} finished a job.`;

		return this.#applyFinalAnswer({
			entry,
			panel,
			finalAnswer,
			summary: summary || `Bot ${botId} finished a job.`,
			targetBot: input.targetBot ?? DEFAULT_TARGET_BOT,
			followUpQuestion: input.followUpQuestion,
			proposedPanel: input.proposedPanel,
			botResult: validResult,
		});
	}

	// Process a performance number update. Starts the trigger path only if status changes. TRG-2, TRG-6, TRG-7.
	async handlePerformanceUpdate(input: PerformanceUpdateInput): Promise<PerformanceUpdateOutcome> {
		this.#assertNewTriggerId(input.id);
		const snapshot = this.#panelApproval.getCurrent();
		const panel = snapshot.content;
		const panelVersion = snapshot.version;

		const existingMeasure = panel.performance.find((measure) => measure.goalId === input.goalId);
		if (!existingMeasure) {
			throw new PetraTriggerPathError(`No performance measure found for goal "${input.goalId}".`);
		}

		const updatedMeasure = recordMeasureValue(existingMeasure, input.value, input.date);
		const previousStatus = existingMeasure.status;
		const nextStatus = updatedMeasure.status;

		// TRG-2: A change that keeps the status does not start the trigger path.
		if (nextStatus === previousStatus) {
			return {
				triggered: false,
				previousStatus,
				nextStatus,
				measure: updatedMeasure,
			};
		}

		const entry = this.#createEntry(input.id, "status_change", panelVersion);
		this.#transition(entry, "ReceiveStatusChange", "Reading result");

		const deciderOutput = await this.#decider({
			triggerId: entry.id,
			kind: "status_change",
			panel,
			panelVersion,
			measure: updatedMeasure,
			previousStatus,
		});
		const finalAnswer = this.#applyDeciderOutput(entry, deciderOutput);

		const panelCause = this.#findCause({ panel, goalId: input.goalId, measure: updatedMeasure });
		const performance = buildPerformanceMessageParts({
			value: updatedMeasure.currentValue,
			panelCause,
			proposedAction: input.proposedAction,
		});

		const summary = `Goal ${input.goalId} status changed from ${previousStatus} to ${nextStatus}.`;
		const trigger = await this.#applyFinalAnswer({
			entry,
			panel,
			finalAnswer,
			summary,
			targetBot: input.targetBot ?? DEFAULT_TARGET_BOT,
			followUpQuestion: input.followUpQuestion ?? `Research why goal ${input.goalId} is ${nextStatus}.`,
			proposedPanel: input.proposedPanel,
			performance,
		});

		return {
			triggered: true,
			previousStatus,
			nextStatus,
			measure: updatedMeasure,
			trigger,
		};
	}

	// Owner approves a proposed panel update. PNL-6.
	async approvePanelUpdate(triggerId: string): Promise<TriggerRecord> {
		const entry = this.#requireWaitingTrigger(triggerId);
		const snapshot = this.#panelApproval.getCurrent();
		await this.#recordOwnerDecision("approve", snapshot.version);
		this.#panelApproval.approve();
		entry.ownerApproved = true;
		this.#transition(entry, "OwnerApprovePanel", "Done");
		return this.#toRecord(entry);
	}

	// Owner declines a proposed panel update. PNL-6.
	async declinePanelUpdate(triggerId: string, reason = "Declined by the owner."): Promise<TriggerRecord> {
		const entry = this.#requireWaitingTrigger(triggerId);
		const snapshot = this.#panelApproval.getCurrent();
		await this.#recordOwnerDecision("decline", snapshot.version);
		if (this.#panelApproval.getState() === "Proposed") {
			this.#panelApproval.decline();
		}
		entry.declineReason = reason;
		this.#transition(entry, "OwnerDeclinePanel", "Declined");
		return this.#toRecord(entry);
	}

	#applyDeciderOutput(entry: MutableTriggerState, output: Awaited<ReturnType<TriggerDecider>>): PetraTriggerAnswer {
		const finalAnswer = validateTriggerAnswer(output.action.answer);
		validateConfidence(output.changesPanel.confidence, "changesPanel");
		validateConfidence(output.touchesGoal.confidence, "touchesGoal");
		validateConfidence(output.action.confidence, "action");
		entry.finalAnswer = finalAnswer;
		entry.goal = output.touchesGoal.answer;
		return finalAnswer;
	}

	async #applyFinalAnswer(context: TriggerApplyContext): Promise<TriggerRecord> {
		const { entry, panel, finalAnswer, summary } = context;

		if (finalAnswer === "update the panel") {
			const nextPanel = this.#resolveProposedPanel(panel, context.proposedPanel, context.botResult);
			this.#panelApproval.propose(nextPanel);
			this.#transition(entry, "ProposePanelUpdate", "Waiting for owner");
			this.#emitOwnerMessage({
				triggerId: entry.id,
				level: "ask for a decision",
				text: this.#messageComposer.composePanelProposalMessage({ triggerId: entry.id, summary }),
				performance: context.performance,
			});
			return this.#toRecord(entry);
		}

		if (finalAnswer === "start new work") {
			const question = context.followUpQuestion?.trim() || summary;
			const workOrder: WorkOrder = {
				question,
				goal: entry.goal ?? "none",
				limits: toWorkOrderLimits(panel.limits),
				panelVersion: entry.panelVersion,
			};
			const validOrder = this.#contractRouter.sendWorkOrder(context.targetBot, workOrder);
			entry.workOrder = validOrder;
			this.#transition(entry, "StartNewWork", "Done");
			this.#emitOwnerMessage({
				triggerId: entry.id,
				level: "tell now",
				text: this.#messageComposer.composeWorkStartedMessage({
					triggerId: entry.id,
					botId: context.targetBot,
					workOrder: validOrder,
				}),
				performance: context.performance,
			});
			return this.#toRecord(entry);
		}

		if (finalAnswer === "tell the owner") {
			this.#transition(entry, "TellOwner", "Done");
			this.#emitOwnerMessage({
				triggerId: entry.id,
				level: "tell now",
				text: this.#messageComposer.composeTellNowMessage({
					triggerId: entry.id,
					summary,
					performance: context.performance,
				}),
				performance: context.performance,
			});
			return this.#toRecord(entry);
		}

		// Final answer is "only record it".
		this.#transition(entry, "RecordOnly", "Done");
		this.#emitOwnerMessage({
			triggerId: entry.id,
			level: "record only",
			text: this.#messageComposer.composeRecordOnlyMessage({ triggerId: entry.id, summary }),
			performance: context.performance,
		});
		return this.#toRecord(entry);
	}

	#resolveProposedPanel(panel: Panel, proposedPanel: Panel | undefined, botResult: BotResult | undefined): Panel {
		if (proposedPanel !== undefined) {
			return proposedPanel;
		}
		const change = botResult?.proposedPanelChange;
		if (change && change.field === "marketPosition") {
			return {
				...panel,
				marketPosition: [...panel.marketPosition, change.summary],
			};
		}
		throw new PetraTriggerPathError("Proposed panel content is required for update the panel.");
	}

	#emitOwnerMessage(message: TriggerOwnerMessage): void {
		const level: OwnerMessageLevel = validateOwnerMessageLevel(message.level);
		this.#messages.push({ ...message, level });
	}

	async #recordOwnerDecision(answer: "approve" | "decline", panelVersion: number): Promise<void> {
		const record = createDecisionRecord({
			question: "Does the owner approve the panel update?",
			answer,
			confidence: 1,
			decidedBy: "person",
			panelVersion,
			time: this.#now(),
		});
		await this.#recordStore.appendDecision(record);
	}

	#assertNewTriggerId(triggerId: string): void {
		if (!triggerId.trim()) {
			throw new PetraTriggerPathError("Trigger must include a non-empty id.");
		}
		if (this.#triggers.has(triggerId)) {
			throw new PetraTriggerPathError(`Trigger "${triggerId}" already exists.`);
		}
	}

	#createEntry(id: string, kind: TriggerKind, panelVersion: number): MutableTriggerState {
		const entry: MutableTriggerState = {
			id,
			kind,
			state: "Idle",
			visitedStates: ["Idle"],
			panelVersion,
			ownerApproved: false,
		};
		this.#triggers.set(id, entry);
		return entry;
	}

	#requireWaitingTrigger(triggerId: string): MutableTriggerState {
		const entry = this.#triggers.get(triggerId);
		if (!entry) {
			throw new PetraTriggerPathError(`Unknown trigger "${triggerId}".`);
		}
		if (entry.state !== "Waiting for owner") {
			throw new PetraTriggerPathError(`Trigger "${triggerId}" is not waiting for the owner.`);
		}
		return entry;
	}

	#transition(entry: MutableTriggerState, action: string, nextState: PetraTriggerState): void {
		const previous = entry.state;
		entry.state = nextState;
		entry.visitedStates.push(nextState);
		this.#recorder?.record(previous, action, nextState);
	}

	#toRecord(entry: MutableTriggerState): TriggerRecord {
		return {
			id: entry.id,
			kind: entry.kind,
			state: entry.state,
			visitedStates: [...entry.visitedStates],
			panelVersion: entry.panelVersion,
			finalAnswer: entry.finalAnswer,
			goal: entry.goal,
			workOrder: entry.workOrder,
			ownerApproved: entry.ownerApproved,
			declineReason: entry.declineReason,
		};
	}
}
