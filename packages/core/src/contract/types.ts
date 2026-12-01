// Types for the contract between Petra and a bot.

export const PETRA_ID = "petra" as const;
export type PetraId = typeof PETRA_ID;
export type BotId = string;

// Five valid bot states. Matches BotStates in models/bot_contract.tla. CON-3.
export const BOT_STATES = ["started", "working", "waiting", "done", "failed"] as const;
export type BotState = (typeof BOT_STATES)[number];

// Limits carried inside a work order. CON-1.
export interface WorkOrderLimits {
	readonly monthlyBudget: number;
	readonly needsApproval: readonly string[];
	readonly neverAllowed: readonly string[];
}

// Work order sent from Petra to a bot. CON-1.
export interface WorkOrder {
	readonly question: string;
	readonly goal: string;
	readonly limits: WorkOrderLimits;
	readonly panelVersion: number;
}

// Single finding with a required source. CON-2.
export interface Finding {
	readonly text: string;
	readonly source: string;
}

// Optional panel change proposed in a bot result. CON-2.
export interface ProposedPanelChange {
	readonly field: string;
	readonly summary: string;
}

// Result returned from a bot to Petra. CON-2.
export interface BotResult {
	readonly findings: readonly Finding[];
	readonly proposedPanelChange?: ProposedPanelChange;
}

// Question sent from a bot to Petra. CON-4.
export interface BotQuestion {
	readonly questionId: string;
	readonly text: string;
}

// Answer sent from Petra to a waiting bot. CON-4.
export interface PetraAnswer {
	readonly questionId: string;
	readonly answer: string;
}

// Messages from Petra to a bot. CON-5.
export type PetraToBotMessage =
	| { readonly from: PetraId; readonly to: BotId; readonly kind: "work_order"; readonly payload: WorkOrder }
	| { readonly from: PetraId; readonly to: BotId; readonly kind: "answer"; readonly payload: PetraAnswer };

// Messages from a bot to Petra. CON-5.
export type BotToPetraMessage =
	| { readonly from: BotId; readonly to: PetraId; readonly kind: "state"; readonly payload: BotState }
	| { readonly from: BotId; readonly to: PetraId; readonly kind: "question"; readonly payload: BotQuestion }
	| { readonly from: BotId; readonly to: PetraId; readonly kind: "result"; readonly payload: BotResult };

// All messages go between Petra and a bot. No bot-to-bot message exists. CON-5.
export type ContractMessage = PetraToBotMessage | BotToPetraMessage;

export class ContractValidationError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "ContractValidationError";
	}
}
