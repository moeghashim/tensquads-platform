// Requirement tests for the contract between Petra and a bot.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
	BOT_STATES,
	ContractRouter,
	ContractValidationError,
	PETRA_ID,
	validateBotId,
	validateBotQuestion,
	validateBotResult,
	validateBotState,
	validateMessageRoute,
	validatePetraAnswer,
	validateWorkOrder,
} from "../../packages/core/src/index.js";

const validLimits = {
	monthlyBudget: 500,
	needsApproval: ["panel-change"],
	neverAllowed: ["delete-data"],
};

const validWorkOrder = {
	question: "Why is the cafe across the street full on weekdays?",
	goal: "More weekday bookings",
	limits: validLimits,
	panelVersion: 1,
};

const validResult = {
	findings: [
		{
			text: "The cafe offers a weekday lunch set menu.",
			source: "https://example.com/menu",
		},
	],
};

describe("CON-1: work order validation", () => {
	test("CON-1 accepts a work order with all four parts", () => {
		const order = validateWorkOrder(validWorkOrder);
		assert.equal(order.question, validWorkOrder.question);
		assert.equal(order.goal, validWorkOrder.goal);
		assert.deepEqual(order.limits, validLimits);
		assert.equal(order.panelVersion, 1);
	});

	test("CON-1 refuses a work order without a question", () => {
		const { question: _, ...missingQuestion } = validWorkOrder;
		assert.throws(() => validateWorkOrder(missingQuestion), ContractValidationError);
		assert.throws(() => validateWorkOrder({ ...validWorkOrder, question: "   " }), ContractValidationError);
	});

	test("CON-1 refuses a work order without a goal", () => {
		const { goal: _, ...missingGoal } = validWorkOrder;
		assert.throws(() => validateWorkOrder(missingGoal), ContractValidationError);
		assert.throws(() => validateWorkOrder({ ...validWorkOrder, goal: "" }), ContractValidationError);
	});

	test("CON-1 refuses a work order without limits", () => {
		const { limits: _, ...missingLimits } = validWorkOrder;
		assert.throws(() => validateWorkOrder(missingLimits), ContractValidationError);
		assert.throws(
			() =>
				validateWorkOrder({
					...validWorkOrder,
					limits: { monthlyBudget: -1, needsApproval: [], neverAllowed: [] },
				}),
			ContractValidationError,
		);
	});

	test("CON-1 refuses a work order without a valid panel version", () => {
		const { panelVersion: _, ...missingVersion } = validWorkOrder;
		assert.throws(() => validateWorkOrder(missingVersion), ContractValidationError);
		assert.throws(() => validateWorkOrder({ ...validWorkOrder, panelVersion: 0 }), ContractValidationError);
		assert.throws(() => validateWorkOrder({ ...validWorkOrder, panelVersion: 1.5 }), ContractValidationError);
	});

	test("CON-1 refuses a work order with extra fields", () => {
		assert.throws(() => validateWorkOrder({ ...validWorkOrder, extra: true }), ContractValidationError);
	});
});

describe("CON-2: bot result validation", () => {
	test("CON-2 accepts findings with sources and no proposed panel change", () => {
		const result = validateBotResult(validResult);
		assert.equal(result.findings.length, 1);
		assert.equal(result.proposedPanelChange, undefined);
	});

	test("CON-2 accepts findings with sources and an optional proposed panel change", () => {
		const result = validateBotResult({
			...validResult,
			proposedPanelChange: {
				field: "marketPosition",
				summary: "Competitor runs a weekday lunch set menu.",
			},
		});
		assert.equal(result.proposedPanelChange?.field, "marketPosition");
	});

	test("CON-2 refuses a result when a finding has no source", () => {
		assert.throws(
			() =>
				validateBotResult({
					findings: [{ text: "A finding with no source." }],
				}),
			ContractValidationError,
		);
		assert.throws(
			() =>
				validateBotResult({
					findings: [{ text: "A finding with an empty source.", source: "  " }],
				}),
			ContractValidationError,
		);
	});

	test("CON-2 refuses a result with a different shape", () => {
		assert.throws(() => validateBotResult(null), ContractValidationError);
		assert.throws(() => validateBotResult({}), ContractValidationError);
		assert.throws(() => validateBotResult({ ...validResult, extra: "nope" }), ContractValidationError);
		assert.throws(
			() =>
				validateBotResult({
					findings: [{ text: "Text", source: "https://example.com", extra: 1 }],
				}),
			ContractValidationError,
		);
		assert.throws(
			() =>
				validateBotResult({
					...validResult,
					proposedPanelChange: { field: "marketPosition" },
				}),
			ContractValidationError,
		);
	});
});

describe("CON-3: bot state validation", () => {
	test("CON-3 accepts the five valid bot states", () => {
		assert.deepEqual([...BOT_STATES], ["started", "working", "waiting", "done", "failed"]);
		for (const state of BOT_STATES) {
			assert.equal(validateBotState(state), state);
		}
	});

	test("CON-3 refuses any state outside the five valid states", () => {
		assert.throws(() => validateBotState("idle"), ContractValidationError);
		assert.throws(() => validateBotState("aborted"), ContractValidationError);
		assert.throws(() => validateBotState(""), ContractValidationError);
		assert.throws(() => validateBotState(42), ContractValidationError);
	});
});

describe("CON-4: bot question to Petra and waiting rule", () => {
	test("CON-4 makes a bot wait until Petra answers and blocks work before the answer", () => {
		const router = new ContractRouter();
		router.sendWorkOrder("machu", validWorkOrder);
		assert.equal(router.getBotState("machu"), "started");

		router.startWork("machu");
		assert.equal(router.getBotState("machu"), "working");

		router.askPetra("machu", {
			questionId: "q-1",
			text: "Which street block should I check?",
		});
		assert.equal(router.getBotState("machu"), "waiting");

		// The bot cannot continue, finish or fail before Petra answers.
		assert.throws(() => router.continueWork("machu"), ContractValidationError);
		assert.throws(() => router.submitResult("machu", validResult), ContractValidationError);
		assert.throws(() => router.failWork("machu"), ContractValidationError);

		// A wrong question ID does not unblock the bot.
		assert.throws(
			() =>
				router.answerBot("machu", {
					questionId: "q-other",
					answer: "Main Street.",
				}),
			ContractValidationError,
		);
		assert.equal(router.getBotState("machu"), "waiting");

		// Petra answers the pending question, so the bot continues.
		router.answerBot("machu", {
			questionId: "q-1",
			answer: "Check the two blocks on Main Street.",
		});
		assert.equal(router.getBotState("machu"), "working");

		router.continueWork("machu");
		router.submitResult("machu", validResult);
		assert.equal(router.getBotState("machu"), "done");
		assert.equal(router.getMessages().length, 5);
	});

	test("CON-4 validates bot questions and Petra answers", () => {
		const question = validateBotQuestion({ questionId: "q-2", text: "Which city?" });
		const answer = validatePetraAnswer({ questionId: "q-2", answer: "Austin." });
		assert.equal(question.questionId, "q-2");
		assert.equal(answer.answer, "Austin.");
		assert.throws(() => validateBotQuestion({ questionId: "q-2" }), ContractValidationError);
		assert.throws(() => validatePetraAnswer({ questionId: "q-2", answer: "" }), ContractValidationError);
	});
});

describe("CON-5: no bot-to-bot messages", () => {
	test("CON-5 allows messages between Petra and a bot only", () => {
		assert.equal(validateBotId("machu"), "machu");
		assert.throws(() => validateBotId(PETRA_ID), ContractValidationError);
		assert.deepEqual(validateMessageRoute(PETRA_ID, "machu"), { from: PETRA_ID, to: "machu" });
		assert.deepEqual(validateMessageRoute("machu", PETRA_ID), { from: "machu", to: PETRA_ID });

		const router = new ContractRouter();
		router.route({ from: PETRA_ID, to: "machu", kind: "work_order", payload: validWorkOrder });
		router.route({ from: "machu", to: PETRA_ID, kind: "state", payload: "working" });
		router.route({ from: "machu", to: PETRA_ID, kind: "state", payload: "failed" });
		assert.equal(router.getBotState("machu"), "failed");
	});

	test("CON-5 refuses direct messages from one bot to another bot", () => {
		assert.throws(() => validateMessageRoute("machu", "other"), ContractValidationError);
		assert.throws(() => validateMessageRoute("machu", "machu"), ContractValidationError);
		assert.throws(() => validateMessageRoute(PETRA_ID, PETRA_ID), ContractValidationError);

		const router = new ContractRouter();
		router.sendWorkOrder("machu", validWorkOrder);
		router.startWork("machu");

		assert.throws(
			() =>
				router.route({
					from: "machu",
					to: "other",
					kind: "question",
					payload: { questionId: "q-1", text: "Can you help?" },
				}),
			ContractValidationError,
		);
	});
});
