// Requirement tests for EVD-1 and EVD-3.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
	createDecisionRecord,
	createInMemoryRecordStore,
	DECIDED_BY_VALUES,
	type DecisionRecord,
	isDecidedBy,
	RecordValidationError,
} from "../../packages/core/src/index.js";

const validInput = {
	question: "Which goal does this request serve?",
	answer: "Increase repeat orders",
	confidence: 0.94,
	decidedBy: "jev" as const,
	panelVersion: 3,
	time: "2026-12-01T12:00:00.000Z",
};

describe("EVD-1: decision records", () => {
	test("EVD-1 saves a fixed decision and reads back all six fields", async () => {
		const store = createInMemoryRecordStore();
		const record = createDecisionRecord(validInput);

		await store.appendDecision(record);
		const records = await store.readDecisions();

		assert.equal(records.length, 1);
		assert.deepEqual(records[0], {
			question: "Which goal does this request serve?",
			answer: "Increase repeat orders",
			confidence: 0.94,
			decidedBy: "jev",
			panelVersion: 3,
			time: "2026-12-01T12:00:00.000Z",
		});
	});

	test("EVD-1 refuses a decision record that misses any required field", () => {
		const requiredFields = ["question", "answer", "confidence", "decidedBy", "panelVersion", "time"] as const;

		for (const field of requiredFields) {
			const partial: Record<string, unknown> = { ...validInput };
			delete partial[field];

			assert.throws(
				() => createDecisionRecord(partial),
				RecordValidationError,
				`Expected error when field "${field}" is missing`,
			);
		}
	});

	test("EVD-1 refuses invalid field values in a decision record", () => {
		const invalidCases: Array<{ label: string; input: Record<string, unknown> }> = [
			{ label: "empty question", input: { ...validInput, question: "   " } },
			{ label: "empty answer", input: { ...validInput, answer: "" } },
			{ label: "confidence below 0", input: { ...validInput, confidence: -0.1 } },
			{ label: "confidence above 1", input: { ...validInput, confidence: 1.01 } },
			{ label: "non-finite confidence", input: { ...validInput, confidence: Number.NaN } },
			{ label: "zero panelVersion", input: { ...validInput, panelVersion: 0 } },
			{ label: "fractional panelVersion", input: { ...validInput, panelVersion: 1.5 } },
			{ label: "invalid time", input: { ...validInput, time: "not-a-date" } },
			{ label: "empty time", input: { ...validInput, time: "" } },
		];

		for (const { label, input } of invalidCases) {
			assert.throws(() => createDecisionRecord(input), RecordValidationError, `Expected error for ${label}`);
		}
	});

	test("EVD-1 store refuses an invalid record on append and protects stored copies", async () => {
		const store = createInMemoryRecordStore();
		const invalid = { ...validInput, question: "" } as unknown as DecisionRecord;

		await assert.rejects(() => store.appendDecision(invalid), RecordValidationError);

		const record = createDecisionRecord(validInput);
		await store.appendDecision(record);
		const readBack = await store.readDecisions();
		assert.equal(readBack.length, 1);
		assert.notEqual(readBack[0], record);
	});
});

describe("EVD-3: who decided", () => {
	test("EVD-3 accepts each of the five allowed decider values", async () => {
		assert.deepEqual([...DECIDED_BY_VALUES], ["jev", "model", "code", "person", "tool"]);

		const store = createInMemoryRecordStore();
		for (const decidedBy of DECIDED_BY_VALUES) {
			assert.equal(isDecidedBy(decidedBy), true);
			const record = createDecisionRecord({ ...validInput, decidedBy });
			await store.appendDecision(record);
		}

		const saved = await store.readDecisions();
		assert.equal(saved.length, 5);
		assert.deepEqual(
			saved.map((item) => item.decidedBy),
			["jev", "model", "code", "person", "tool"],
		);
	});

	test("EVD-3 refuses any value of decidedBy outside the five allowed values", () => {
		const rejectedValues: unknown[] = ["bot", "petra", "owner", "human", "llm", "", "JEV", 42, null, undefined];

		for (const value of rejectedValues) {
			assert.equal(isDecidedBy(value), false);
			assert.throws(
				() => createDecisionRecord({ ...validInput, decidedBy: value }),
				RecordValidationError,
				`Expected error for decidedBy=${String(value)}`,
			);
		}
	});
});
