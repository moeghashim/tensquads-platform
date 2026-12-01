// Types for Petra's request path. REQ-3 to REQ-10.
import type { BotId, WorkOrder } from "../../contract/index.js";
import type { Panel } from "../../panel/index.js";
import type { PetraRequestState } from "./states.js";

export interface OwnerRequest {
	readonly id: string;
	readonly text: string;
	readonly action?: string;
	readonly proposedPanelChange?: Panel;
	readonly targetBot?: BotId;
}

export interface DecisionAnswer<T extends string = string> {
	readonly answer: T;
	readonly confidence: number;
}

export interface RequestDeciderInput {
	readonly request: OwnerRequest;
	readonly panel: Panel;
	readonly panelVersion: number;
}

export interface RequestDeciderOutput {
	readonly goal: DecisionAnswer<string>;
	readonly insideLimits: DecisionAnswer<"yes" | "no">;
	readonly action: DecisionAnswer<string>;
}

// Injected decision model function. Tests return fixed values.
export type RequestDecider = (input: RequestDeciderInput) => RequestDeciderOutput | Promise<RequestDeciderOutput>;

// Injected message composer. Replaces a language model while Q8 is open.
export interface MessageComposer {
	composeDeclineMessage(input: { readonly request: OwnerRequest; readonly reason: string }): string;
	composeWorkStartedMessage(input: {
		readonly request: OwnerRequest;
		readonly botId: BotId;
		readonly workOrder: WorkOrder;
	}): string;
	composeOwnerQuestionMessage(input: { readonly request: OwnerRequest; readonly reason: string }): string;
}

export type OwnerMessageKind = "declined" | "work_started" | "ask_owner";

export interface OwnerMessage {
	readonly requestId: string;
	readonly kind: OwnerMessageKind;
	readonly text: string;
	readonly reason?: string;
}

export interface RequestRecord {
	readonly id: string;
	readonly request: OwnerRequest;
	readonly state: PetraRequestState;
	readonly panelVersion: number;
	readonly targetBot: BotId;
	readonly goal?: string;
	readonly workOrder?: WorkOrder;
	readonly needsApproval: boolean;
	readonly ownerApproved: boolean;
	readonly declineReason?: string;
}

export class PetraRequestPathError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "PetraRequestPathError";
	}
}
