// Types for Petra trigger path: TRG-1, TRG-2, TRG-4, TRG-5, TRG-6 and TRG-7.
import type { BotId, BotResult, WorkOrder } from "../../contract/index.js";
import type { Measure, MeasureStatus, Panel } from "../../panel/index.js";
import type { DecisionAnswer } from "../request-path/index.js";
import type { OwnerMessageLevel, PetraTriggerAnswer, PetraTriggerState } from "./states.js";

export type TriggerKind = "bot_result" | "status_change";

export interface BotResultTriggerInput {
	readonly id: string;
	readonly botId: BotId;
	readonly result: BotResult;
	readonly proposedPanel?: Panel;
	readonly followUpQuestion?: string;
	readonly targetBot?: BotId;
}

export interface PerformanceUpdateInput {
	readonly id: string;
	readonly goalId: string;
	readonly value: number;
	readonly date: string;
	readonly proposedAction?: string;
	readonly proposedPanel?: Panel;
	readonly followUpQuestion?: string;
	readonly targetBot?: BotId;
}

export interface TriggerDeciderInput {
	readonly triggerId: string;
	readonly kind: TriggerKind;
	readonly panel: Panel;
	readonly panelVersion: number;
	readonly botResult?: BotResult;
	readonly measure?: Measure;
	readonly previousStatus?: MeasureStatus;
}

export interface TriggerDeciderOutput {
	readonly changesPanel: DecisionAnswer<"yes" | "no">;
	readonly touchesGoal: DecisionAnswer<string>;
	readonly action: DecisionAnswer<string>;
}

// Injected decision model function. Tests return fixed values.
export type TriggerDecider = (input: TriggerDeciderInput) => TriggerDeciderOutput | Promise<TriggerDeciderOutput>;

// Optional cause lookup on the panel. Used by TRG-7.
export type PerformanceCauseFinder = (input: {
	readonly panel: Panel;
	readonly goalId: string;
	readonly measure: Measure;
}) => string | undefined;

// Three required parts of a performance message. TRG-6 and TRG-7.
export interface PerformanceMessageParts {
	readonly number: number;
	readonly probableCause: string;
	readonly proposedAction: string;
	readonly causeStated?: boolean;
}

export interface TriggerOwnerMessage {
	readonly triggerId: string;
	readonly level: OwnerMessageLevel;
	readonly text: string;
	readonly performance?: PerformanceMessageParts;
}

export interface WeeklySummaryMessage {
	readonly level: "weekly summary";
	readonly items: readonly TriggerOwnerMessage[];
	readonly text: string;
}

// Injected message composer. Replaces a language model here.
export interface TriggerMessageComposer {
	composePanelProposalMessage(input: { readonly triggerId: string; readonly summary: string }): string;
	composeTellNowMessage(input: {
		readonly triggerId: string;
		readonly summary: string;
		readonly performance?: PerformanceMessageParts;
	}): string;
	composeRecordOnlyMessage(input: { readonly triggerId: string; readonly summary: string }): string;
	composeWorkStartedMessage(input: {
		readonly triggerId: string;
		readonly botId: BotId;
		readonly workOrder: WorkOrder;
	}): string;
}

export interface TriggerRecord {
	readonly id: string;
	readonly kind: TriggerKind;
	readonly state: PetraTriggerState;
	readonly visitedStates: readonly PetraTriggerState[];
	readonly panelVersion: number;
	readonly finalAnswer?: PetraTriggerAnswer;
	readonly goal?: string;
	readonly workOrder?: WorkOrder;
	readonly ownerApproved: boolean;
	readonly declineReason?: string;
}

export interface PerformanceUpdateOutcome {
	readonly triggered: boolean;
	readonly previousStatus: MeasureStatus;
	readonly nextStatus: MeasureStatus;
	readonly measure: Measure;
	readonly trigger?: TriggerRecord;
}

export class PetraTriggerPathError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "PetraTriggerPathError";
	}
}
