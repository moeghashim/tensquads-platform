// Requirement tests for CON-6.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
	type CostRecord,
	createCostRecord,
	createInMemoryRecordStore,
	RecordValidationError,
} from "../../packages/core/src/index.js";

const validCostInput = {
	jobId: "job-101",
	bot: "machu",
	amount: 0.04,
	unit: "USD",
	time: "2026-12-01T12:05:00.000Z",
};

describe("CON-6: job cost records", () => {
	test("CON-6 saves a cost record for a finished job and reads it back", async () => {
		const store = createInMemoryRecordStore();
		const record = createCostRecord(validCostInput);

		await store.appendCost(record);

		const allCosts = await store.readCosts();
		assert.equal(allCosts.length, 1);
		assert.deepEqual(allCosts[0], {
			jobId: "job-101",
			bot: "machu",
			amount: 0.04,
			unit: "USD",
			time: "2026-12-01T12:05:00.000Z",
		});

		const byJob = await store.readCostByJobId("job-101");
		assert.deepEqual(byJob, allCosts[0]);
		assert.equal(await store.readCostByJobId("missing-job"), undefined);
	});

	test("CON-6 accepts zero cost for a demo job", async () => {
		const store = createInMemoryRecordStore();
		const record = createCostRecord({ ...validCostInput, jobId: "job-demo-1", amount: 0 });

		await store.appendCost(record);
		const saved = await store.readCostByJobId("job-demo-1");
		assert.equal(saved?.amount, 0);
	});

	test("CON-6 keeps one cost record for each finished job and refuses a duplicate jobId", async () => {
		const store = createInMemoryRecordStore();
		await store.appendCost(createCostRecord(validCostInput));

		await assert.rejects(
			() => store.appendCost(createCostRecord({ ...validCostInput, amount: 0.08 })),
			RecordValidationError,
		);
	});

	test("CON-6 refuses a cost record that misses a required field or has invalid values", () => {
		const requiredFields = ["jobId", "bot", "amount", "unit", "time"] as const;

		for (const field of requiredFields) {
			const partial: Record<string, unknown> = { ...validCostInput };
			delete partial[field];

			assert.throws(
				() => createCostRecord(partial),
				RecordValidationError,
				`Expected error when field "${field}" is missing`,
			);
		}

		const invalidCases: Array<{ label: string; input: Record<string, unknown> }> = [
			{ label: "empty jobId", input: { ...validCostInput, jobId: "  " } },
			{ label: "empty bot", input: { ...validCostInput, bot: "" } },
			{ label: "negative amount", input: { ...validCostInput, amount: -0.01 } },
			{ label: "non-finite amount", input: { ...validCostInput, amount: Number.POSITIVE_INFINITY } },
			{ label: "empty unit", input: { ...validCostInput, unit: "" } },
			{ label: "invalid time", input: { ...validCostInput, time: "invalid" } },
		];

		for (const { label, input } of invalidCases) {
			assert.throws(() => createCostRecord(input), RecordValidationError, `Expected error for ${label}`);
		}
	});

	test("CON-6 store refuses an invalid cost record on append", async () => {
		const store = createInMemoryRecordStore();
		const invalid = { ...validCostInput, amount: -1 } as unknown as CostRecord;

		await assert.rejects(() => store.appendCost(invalid), RecordValidationError);
	});
});
