// In-memory record store for tests. Real storage comes later.
import { type CostRecord, type DecisionRecord, type RecordStore, RecordValidationError } from "./types.js";
import { createCostRecord, createDecisionRecord } from "./validation.js";

class InMemoryRecordStore implements RecordStore {
	readonly #decisions: DecisionRecord[] = [];
	readonly #costs: CostRecord[] = [];
	readonly #costByJobId = new Map<string, CostRecord>();

	async appendDecision(record: DecisionRecord): Promise<void> {
		const validated = createDecisionRecord(record);
		this.#decisions.push(validated);
	}

	async readDecisions(): Promise<readonly DecisionRecord[]> {
		return this.#decisions.map((item) => ({ ...item }));
	}

	async appendCost(record: CostRecord): Promise<void> {
		const validated = createCostRecord(record);
		if (this.#costByJobId.has(validated.jobId)) {
			throw new RecordValidationError(`A cost record for job "${validated.jobId}" already exists.`);
		}
		this.#costs.push(validated);
		this.#costByJobId.set(validated.jobId, validated);
	}

	async readCosts(): Promise<readonly CostRecord[]> {
		return this.#costs.map((item) => ({ ...item }));
	}

	async readCostByJobId(jobId: string): Promise<CostRecord | undefined> {
		const found = this.#costByJobId.get(jobId);
		return found ? { ...found } : undefined;
	}
}

export function createInMemoryRecordStore(): RecordStore {
	return new InMemoryRecordStore();
}
