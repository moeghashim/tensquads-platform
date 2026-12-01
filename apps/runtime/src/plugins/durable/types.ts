// Public types for the durable plugin adapter.
// No @earendil-works/* types leak outside apps/runtime/src/plugins/durable/.
import type { BotResult, DecisionRecord, Panel, PanelSnapshot, WorkOrder } from "@tensquads-platform/core";

export type DurableCancelTimer = () => void;

export type DurableSetTimer = (
	callback: () => void,
	delayMs: number,
	options: { readonly background?: boolean },
) => DurableCancelTimer | undefined;

export interface DurableClock {
	readonly now: () => number;
	readonly setTimer: DurableSetTimer;
}

export type DurableFauxResponse =
	| {
			readonly type: "text";
			readonly text: string;
	  }
	| {
			readonly type: "toolCall";
			readonly toolName: string;
			readonly args: Record<string, string | number | boolean | null>;
	  }
	| {
			readonly type: "hang";
			readonly onEnter?: () => void;
	  };

export interface DurablePluginConfig {
	readonly dataDir: string;
	readonly clock?: DurableClock;
	readonly fauxResponses?: readonly DurableFauxResponse[];
}

export interface DurableToolDefinition {
	readonly name: string;
	readonly description: string;
	readonly parameters: Readonly<Record<string, "string">>;
	readonly execute: (args: Record<string, string>) => Promise<string>;
}

export interface DurableDecisionEntry {
	readonly entryId: string;
	readonly record: DecisionRecord;
}

export interface CommitPanelWithDecisionInput {
	readonly snapshot: PanelSnapshot<Panel>;
	readonly decision: DecisionRecord;
	readonly beforeDecisionHook?: () => Promise<void>;
}

export interface MachuTaskInput {
	readonly workOrder: WorkOrder;
	readonly waitForSignal?: boolean;
	readonly timeoutMs?: number;
}

export interface MachuSignalPayload {
	readonly payload: string;
}

export type MachuTaskStatus = "pending" | "running" | "sleeping" | "waiting" | "blocked" | "completing" | "terminal";

export interface MachuTaskInspection {
	readonly taskId: string;
	readonly status: MachuTaskStatus;
}

export type MachuTaskOutcome =
	| {
			readonly status: "completed";
			readonly result: BotResult;
			readonly wakeReason?: string;
			readonly signalPayload?: string;
	  }
	| {
			readonly status: "aborted";
	  }
	| {
			readonly status: "failed";
			readonly errorMessage: string;
	  };

export interface DurableJobResult {
	readonly status: string;
	readonly answerText?: string;
	readonly interruptedToolCount: number;
}
