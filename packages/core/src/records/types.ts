// Types for decision records (EVD-1, EVD-3), cost records (CON-6) and record storage.

export const DECIDED_BY_VALUES = ["jev", "model", "code", "person", "tool"] as const;

export type DecidedBy = (typeof DECIDED_BY_VALUES)[number];

export interface DecisionRecord {
	readonly question: string;
	readonly answer: string;
	readonly confidence: number;
	readonly decidedBy: DecidedBy;
	readonly panelVersion: number;
	readonly time: string;
}

export interface CostRecord {
	readonly jobId: string;
	readonly bot: string;
	readonly amount: number;
	readonly unit: string;
	readonly time: string;
}

export interface RecordStore {
	appendDecision(record: DecisionRecord): Promise<void>;
	readDecisions(): Promise<readonly DecisionRecord[]>;
	appendCost(record: CostRecord): Promise<void>;
	readCosts(): Promise<readonly CostRecord[]>;
	readCostByJobId(jobId: string): Promise<CostRecord | undefined>;
}

export class RecordValidationError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "RecordValidationError";
	}
}
