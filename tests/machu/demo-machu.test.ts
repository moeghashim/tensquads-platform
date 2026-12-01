// Requirement tests for demo Machu.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
	ContractValidationError,
	DEMO_MACHU_RESULT,
	MACHU_ID,
	MachuError,
	runDemoMachu,
	startDemoMachuJob,
	validateBotResult,
	validateMachuReport,
} from "../../packages/core/src/index.js";

const validLimits = {
	monthlyBudget: 500,
	needsApproval: ["panel-change"],
	neverAllowed: ["delete-data"],
};

const firstWorkOrder = {
	question: "Why is the cafe across the street full on weekdays?",
	goal: "More weekday bookings",
	limits: validLimits,
	panelVersion: 1,
};

const secondWorkOrder = {
	question: "What delivery apps do nearby grocers use?",
	goal: "Higher online orders",
	limits: validLimits,
	panelVersion: 2,
};

describe("MCH-11: demo Machu returns a fixed result with no outside call", () => {
	test("MCH-11 returns the fixed CON-2 result with sources for each valid work order", () => {
		assert.equal(MACHU_ID, "machu");

		const firstResult = runDemoMachu(firstWorkOrder);
		const secondResult = runDemoMachu(secondWorkOrder);

		assert.deepEqual(firstResult, DEMO_MACHU_RESULT);
		assert.deepEqual(secondResult, DEMO_MACHU_RESULT);
		assert.ok(firstResult.findings.length > 0);
		for (const finding of firstResult.findings) {
			assert.ok(finding.source.trim().length > 0);
		}
		assert.deepEqual(validateBotResult(firstResult), firstResult);
	});

	test("MCH-11 refuses an invalid work order", () => {
		const { question: _, ...missingQuestion } = firstWorkOrder;
		assert.throws(() => runDemoMachu(missingQuestion), ContractValidationError);
	});

	test("MCH-11 makes zero outside fetch or tool calls", () => {
		let injectedFetchCalls = 0;
		let injectedToolCalls = 0;
		let globalFetchCalls = 0;

		const originalFetch = globalThis.fetch;
		globalThis.fetch = (async () => {
			globalFetchCalls += 1;
			throw new Error("Demo Machu must not call global fetch.");
		}) as typeof globalThis.fetch;

		try {
			const result = runDemoMachu(firstWorkOrder, {
				fetch: () => {
					injectedFetchCalls += 1;
					throw new Error("Demo Machu must not call injected fetch.");
				},
				callTool: () => {
					injectedToolCalls += 1;
					throw new Error("Demo Machu must not call any tool.");
				},
			});

			assert.deepEqual(result, DEMO_MACHU_RESULT);
			assert.equal(injectedFetchCalls, 0);
			assert.equal(injectedToolCalls, 0);
			assert.equal(globalFetchCalls, 0);
		} finally {
			globalThis.fetch = originalFetch;
		}
	});
});

describe("MCH-6: each finding in a Machu report has a source", () => {
	test("MCH-6 accepts a report when every finding has a source", () => {
		const report = validateMachuReport({
			findings: [
				{
					text: "The cafe serves a weekday lunch menu.",
					source: "https://example.com/cafe-menu",
				},
			],
		});
		assert.equal(report.findings.length, 1);
		assert.equal(report.findings[0]?.source, "https://example.com/cafe-menu");
	});

	test("MCH-6 refuses a report with a finding that has no source", () => {
		assert.throws(
			() =>
				validateMachuReport({
					findings: [{ text: "Competitor lowered prices." }],
				}),
			ContractValidationError,
		);
		assert.throws(
			() =>
				validateMachuReport({
					findings: [{ text: "Competitor lowered prices.", source: "" }],
				}),
			ContractValidationError,
		);
		assert.throws(
			() =>
				validateMachuReport({
					findings: [
						{ text: "Finding with source.", source: "https://example.com/source" },
						{ text: "Finding with blank source.", source: "   " },
					],
				}),
			ContractValidationError,
		);
	});
});

describe("MCH-9: runtime-free demo abort transition", () => {
	test("MCH-9 moves a running demo job to aborted on abort() and blocks completion", () => {
		const job = startDemoMachuJob(firstWorkOrder);
		assert.equal(job.status, "running");

		job.abort();
		assert.equal(job.status, "aborted");
		assert.throws(() => job.complete(), MachuError);
	});

	test("MCH-9 completes a running demo job to done and refuses abort after done", () => {
		const job = startDemoMachuJob(firstWorkOrder);
		assert.equal(job.status, "running");

		const result = job.complete();
		assert.equal(job.status, "done");
		assert.deepEqual(result, DEMO_MACHU_RESULT);
		assert.throws(() => job.abort(), MachuError);
	});
});
