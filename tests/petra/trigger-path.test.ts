// Requirement tests for Petra trigger path: TRG-1, TRG-2, TRG-4, TRG-5, TRG-6 and TRG-7.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import {
	type BotResult,
	buildWeeklySummary,
	ContractRouter,
	ContractValidationError,
	createInMemoryRecordStore,
	OWNER_MESSAGE_LEVELS,
	type Panel,
	PanelApprovalMachine,
	PETRA_TRIGGER_ANSWERS,
	PETRA_TRIGGER_MODEL_NAME,
	PETRA_TRIGGER_STATES,
	PetraTriggerPath,
	PetraTriggerPathError,
	RESEARCH_PROPOSED_ACTION,
	StateRecorder,
	type TriggerDecider,
	type TriggerDeciderOutput,
	UNKNOWN_PERFORMANCE_CAUSE,
	validateOwnerMessageLevel,
	validatePerformanceMessage,
} from "../../packages/core/src/index.js";

const repoRoot = new URL("../..", import.meta.url).pathname;
const sharedRecorder = new StateRecorder(PETRA_TRIGGER_MODEL_NAME);

after(() => {
	const traceDir = process.env.STATE_TRACE_DIR || join(repoRoot, ".cache", "state-traces");
	mkdirSync(traceDir, { recursive: true });
	const tracePath = join(traceDir, "petra-trigger.test.json");
	writeFileSync(tracePath, `${JSON.stringify(sharedRecorder.getTrace(), null, 2)}\n`, "utf8");
});

function makePanel(overrides: Partial<Panel> = {}): Panel {
	return {
		mission: "Serve fresh weekday lunches.",
		goals: [{ id: "g1", title: "More weekday bookings" }],
		stage: "Growing",
		limits: {
			monthlyBudget: 500,
			actionsNeedingApproval: ["panel_change", "paid_ad"],
			neverAllowedActions: ["delete_reviews"],
		},
		marketPosition: ["Nearby cafe runs a weekday set menu at a lower price."],
		openWork: [],
		performance: [
			{
				goalId: "g1",
				target: 100,
				currentValue: 100,
				trend: "flat",
				status: "on track",
				history: [{ value: 100, date: "2026-12-01" }],
			},
		],
		...overrides,
	};
}

function fixedDecider(output: TriggerDeciderOutput): TriggerDecider {
	return () => output;
}

test("TRG-1: a finished bot job moves Petra to Reading result and refuses invalid CON-2 shapes", async () => {
	const panelApproval = new PanelApprovalMachine<Panel>(makePanel());
	const observedStates: string[] = [];
	const path = new PetraTriggerPath({
		panelApproval,
		decider: (input) => {
			observedStates.push(path.getTrigger(input.triggerId)?.state ?? "missing");
			return {
				changesPanel: { answer: "no", confidence: 0.95 },
				touchesGoal: { answer: "g1", confidence: 0.95 },
				action: { answer: "tell the owner", confidence: 0.95 },
			};
		},
		recorder: sharedRecorder,
	});

	const validResult: BotResult = {
		findings: [
			{
				text: "Competitor runs a weekday set menu at a lower price.",
				source: "https://example.com/menu",
			},
		],
		proposedPanelChange: {
			field: "marketPosition",
			summary: "Competitor runs a weekday set menu at a lower price.",
		},
	};

	const record = await path.handleBotResult({
		id: "trg-bot-1",
		botId: "machu",
		result: validResult,
	});

	assert.deepEqual(observedStates, ["Reading result"]);
	assert.ok(record.visitedStates.includes("Reading result"));
	assert.equal(record.state, "Done");

	await assert.rejects(
		() =>
			path.handleBotResult({
				id: "trg-bot-bad",
				botId: "machu",
				result: { findings: [{ text: "Missing source" }] } as unknown as BotResult,
			}),
		ContractValidationError,
	);
});

test("TRG-2: a performance status change starts the trigger path, while a change that keeps status does not", async () => {
	const panelApproval = new PanelApprovalMachine<Panel>(makePanel());
	let deciderCalls = 0;

	const path = new PetraTriggerPath({
		panelApproval,
		decider: () => {
			deciderCalls += 1;
			return {
				changesPanel: { answer: "no", confidence: 0.95 },
				touchesGoal: { answer: "g1", confidence: 0.95 },
				action: { answer: "tell the owner", confidence: 0.95 },
			};
		},
		recorder: sharedRecorder,
	});

	// 100 -> 105 keeps status "on track" (target is 100).
	const unchanged = await path.handlePerformanceUpdate({
		id: "trg-perf-same",
		goalId: "g1",
		value: 105,
		date: "2026-12-02",
	});

	assert.equal(unchanged.triggered, false);
	assert.equal(unchanged.previousStatus, "on track");
	assert.equal(unchanged.nextStatus, "on track");
	assert.equal(deciderCalls, 0);
	assert.equal(path.getTrigger("trg-perf-same"), undefined);

	// 100 -> 85 changes status from "on track" to "at risk".
	const changed = await path.handlePerformanceUpdate({
		id: "trg-perf-changed",
		goalId: "g1",
		value: 85,
		date: "2026-12-03",
		proposedAction: "Test a weekday lunch special.",
	});

	assert.equal(changed.triggered, true);
	assert.equal(changed.previousStatus, "on track");
	assert.equal(changed.nextStatus, "at risk");
	assert.equal(deciderCalls, 1);
	assert.equal(changed.trigger?.state, "Done");
	assert.ok(changed.trigger?.visitedStates.includes("Reading result"));
});

test("TRG-4: last answer is one of the four allowed answers, refuses others, and panel update needs owner approval (PNL-6)", async () => {
	assert.deepEqual(
		[...PETRA_TRIGGER_ANSWERS],
		["update the panel", "start new work", "tell the owner", "only record it"],
	);

	// Refuse an invalid answer.
	const badPanel = new PanelApprovalMachine<Panel>(makePanel());
	const badPath = new PetraTriggerPath({
		panelApproval: badPanel,
		decider: fixedDecider({
			changesPanel: { answer: "no", confidence: 0.95 },
			touchesGoal: { answer: "g1", confidence: 0.95 },
			action: { answer: "do it now", confidence: 0.95 },
		}),
		recorder: sharedRecorder,
	});

	await assert.rejects(
		() =>
			badPath.handleBotResult({
				id: "trg-bad-answer",
				botId: "machu",
				result: { findings: [{ text: "Finding", source: "https://example.com" }] },
			}),
		PetraTriggerPathError,
	);

	// Answer 1: "update the panel" goes through panel-approval and waits for owner yes (PNL-6).
	const updatePanelApproval = new PanelApprovalMachine<Panel>(makePanel());
	const recordStore = createInMemoryRecordStore();
	const updatePath = new PetraTriggerPath({
		panelApproval: updatePanelApproval,
		recordStore,
		decider: fixedDecider({
			changesPanel: { answer: "yes", confidence: 0.95 },
			touchesGoal: { answer: "g1", confidence: 0.95 },
			action: { answer: "update the panel", confidence: 0.95 },
		}),
		recorder: sharedRecorder,
	});

	const nextPanel = makePanel({
		marketPosition: ["Competitor runs a weekday set menu at a lower price."],
	});
	const pending = await updatePath.handleBotResult({
		id: "trg-update-approve",
		botId: "machu",
		result: {
			findings: [{ text: "Competitor weekday set menu.", source: "https://example.com" }],
			proposedPanelChange: {
				field: "marketPosition",
				summary: "Competitor runs a weekday set menu at a lower price.",
			},
		},
		proposedPanel: nextPanel,
	});

	assert.equal(pending.state, "Waiting for owner");
	assert.equal(updatePanelApproval.getState(), "Proposed");
	assert.equal(updatePanelApproval.getVersion(), 1);

	const approved = await updatePath.approvePanelUpdate("trg-update-approve");
	assert.equal(approved.state, "Done");
	assert.equal(updatePanelApproval.getState(), "Approved");
	assert.equal(updatePanelApproval.getVersion(), 2);

	// Declining a proposed panel update keeps the version unchanged.
	const declinedPending = await updatePath.handleBotResult({
		id: "trg-update-decline",
		botId: "machu",
		result: {
			findings: [{ text: "Another finding.", source: "https://example.com/2" }],
			proposedPanelChange: {
				field: "marketPosition",
				summary: "Unconfirmed claim.",
			},
		},
		proposedPanel: makePanel({ marketPosition: ["Unconfirmed claim."] }),
	});
	assert.equal(declinedPending.state, "Waiting for owner");
	assert.equal(updatePanelApproval.getVersion(), 2);

	const declined = await updatePath.declinePanelUpdate("trg-update-decline", "Not confirmed.");
	assert.equal(declined.state, "Declined");
	assert.equal(updatePanelApproval.getState(), "Declined");
	assert.equal(updatePanelApproval.getVersion(), 2);

	// Answer 2: "start new work" dispatches a work order via ContractRouter.
	const workPanelApproval = new PanelApprovalMachine<Panel>(makePanel());
	const contractRouter = new ContractRouter();
	const workPath = new PetraTriggerPath({
		panelApproval: workPanelApproval,
		contractRouter,
		decider: fixedDecider({
			changesPanel: { answer: "no", confidence: 0.95 },
			touchesGoal: { answer: "g1", confidence: 0.95 },
			action: { answer: "start new work", confidence: 0.95 },
		}),
		recorder: sharedRecorder,
	});

	const started = await workPath.handleBotResult({
		id: "trg-start-work",
		botId: "machu",
		result: { findings: [{ text: "Need more menu data.", source: "https://example.com" }] },
		followUpQuestion: "Check competitor dinner prices.",
	});
	assert.equal(started.state, "Done");
	assert.equal(started.workOrder?.question, "Check competitor dinner prices.");
	assert.equal(contractRouter.getMessages().length, 1);

	// Answer 3 ("tell the owner") and Answer 4 ("only record it").
	const recordPath = new PetraTriggerPath({
		panelApproval: new PanelApprovalMachine<Panel>(makePanel()),
		decider: fixedDecider({
			changesPanel: { answer: "no", confidence: 0.95 },
			touchesGoal: { answer: "none", confidence: 0.95 },
			action: { answer: "only record it", confidence: 0.95 },
		}),
		recorder: sharedRecorder,
	});
	const recorded = await recordPath.handleBotResult({
		id: "trg-record-only",
		botId: "machu",
		result: { findings: [{ text: "No price change.", source: "https://example.com" }] },
	});
	assert.equal(recorded.state, "Done");
});

test("TRG-5: each message to the owner has one of the four levels and weekly summary groups record-only items", async () => {
	assert.deepEqual([...OWNER_MESSAGE_LEVELS], ["record only", "weekly summary", "tell now", "ask for a decision"]);
	assert.throws(() => validateOwnerMessageLevel("urgent"), PetraTriggerPathError);

	const panelApproval = new PanelApprovalMachine<Panel>(makePanel());
	const askPath = new PetraTriggerPath({
		panelApproval,
		decider: fixedDecider({
			changesPanel: { answer: "yes", confidence: 0.95 },
			touchesGoal: { answer: "g1", confidence: 0.95 },
			action: { answer: "update the panel", confidence: 0.95 },
		}),
		recorder: sharedRecorder,
	});

	await askPath.handleBotResult({
		id: "trg-level-ask",
		botId: "machu",
		result: {
			findings: [{ text: "New competitor opened.", source: "https://example.com" }],
			proposedPanelChange: { field: "marketPosition", summary: "New competitor opened." },
		},
		proposedPanel: makePanel({ marketPosition: ["New competitor opened."] }),
	});

	const askMessages = askPath.getMessagesForTrigger("trg-level-ask");
	assert.equal(askMessages.length, 1);
	assert.equal(askMessages[0]?.level, "ask for a decision");
	await askPath.declinePanelUpdate("trg-level-ask");

	const tellPath = new PetraTriggerPath({
		panelApproval: new PanelApprovalMachine<Panel>(makePanel()),
		decider: fixedDecider({
			changesPanel: { answer: "no", confidence: 0.95 },
			touchesGoal: { answer: "g1", confidence: 0.95 },
			action: { answer: "tell the owner", confidence: 0.95 },
		}),
		recorder: sharedRecorder,
	});
	await tellPath.handleBotResult({
		id: "trg-level-tell",
		botId: "machu",
		result: { findings: [{ text: "Bookings dropped.", source: "https://example.com" }] },
	});
	const tellMessages = tellPath.getMessagesForTrigger("trg-level-tell");
	assert.equal(tellMessages.length, 1);
	assert.equal(tellMessages[0]?.level, "tell now");

	const recordPath = new PetraTriggerPath({
		panelApproval: new PanelApprovalMachine<Panel>(makePanel()),
		decider: fixedDecider({
			changesPanel: { answer: "no", confidence: 0.95 },
			touchesGoal: { answer: "g1", confidence: 0.95 },
			action: { answer: "only record it", confidence: 0.95 },
		}),
		recorder: sharedRecorder,
	});
	await recordPath.handleBotResult({
		id: "trg-rec-1",
		botId: "machu",
		result: { findings: [{ text: "Menu unchanged.", source: "https://example.com/1" }] },
	});
	await recordPath.handleBotResult({
		id: "trg-rec-2",
		botId: "machu",
		result: { findings: [{ text: "Hours unchanged.", source: "https://example.com/2" }] },
	});

	const allMessages = [...askPath.getMessages(), ...tellPath.getMessages(), ...recordPath.getMessages()];
	for (const message of allMessages) {
		assert.ok((OWNER_MESSAGE_LEVELS as readonly string[]).includes(message.level));
	}

	const summary = buildWeeklySummary(allMessages);
	assert.equal(summary.level, "weekly summary");
	assert.equal(summary.items.length, 2);
	assert.deepEqual(
		summary.items.map((item) => item.triggerId),
		["trg-rec-1", "trg-rec-2"],
	);
	assert.ok(summary.text.length > 0);
});

test("TRG-6: performance message requires number, probable cause and one proposed action and refuses incomplete messages", async () => {
	const valid = validatePerformanceMessage({
		number: 72,
		probableCause: "Nearby cafe runs a weekday set menu at a lower price.",
		proposedAction: "Test a weekday lunch special.",
	});
	assert.equal(valid.number, 72);
	assert.equal(valid.probableCause, "Nearby cafe runs a weekday set menu at a lower price.");
	assert.equal(valid.proposedAction, "Test a weekday lunch special.");

	// Missing number.
	assert.throws(
		() =>
			validatePerformanceMessage({
				probableCause: "Lower competitor prices.",
				proposedAction: "Offer a set menu.",
			}),
		PetraTriggerPathError,
	);

	// Missing probable cause.
	assert.throws(
		() =>
			validatePerformanceMessage({
				number: 72,
				probableCause: "   ",
				proposedAction: "Offer a set menu.",
			}),
		PetraTriggerPathError,
	);

	// Missing proposed action.
	assert.throws(
		() =>
			validatePerformanceMessage({
				number: 72,
				probableCause: "Lower competitor prices.",
				proposedAction: "",
			}),
		PetraTriggerPathError,
	);

	// Performance trigger emits a message with all three validated parts.
	const panelApproval = new PanelApprovalMachine<Panel>(makePanel());
	const path = new PetraTriggerPath({
		panelApproval,
		decider: fixedDecider({
			changesPanel: { answer: "no", confidence: 0.95 },
			touchesGoal: { answer: "g1", confidence: 0.95 },
			action: { answer: "tell the owner", confidence: 0.95 },
		}),
		recorder: sharedRecorder,
	});

	await path.handlePerformanceUpdate({
		id: "trg-perf-parts",
		goalId: "g1",
		value: 70,
		date: "2026-12-03",
		proposedAction: "Test a weekday lunch special.",
	});

	const messages = path.getMessagesForTrigger("trg-perf-parts");
	assert.equal(messages.length, 1);
	assert.equal(messages[0]?.level, "tell now");
	assert.equal(messages[0]?.performance?.number, 70);
	assert.equal(messages[0]?.performance?.probableCause, "Nearby cafe runs a weekday set menu at a lower price.");
	assert.equal(messages[0]?.performance?.proposedAction, "Test a weekday lunch special.");
});

test("TRG-7: when the panel holds no cause, Petra proposes research and does not state a cause", async () => {
	const panelWithoutCause = makePanel({ marketPosition: [] });
	const panelApproval = new PanelApprovalMachine<Panel>(panelWithoutCause);
	const path = new PetraTriggerPath({
		panelApproval,
		decider: fixedDecider({
			changesPanel: { answer: "no", confidence: 0.95 },
			touchesGoal: { answer: "g1", confidence: 0.95 },
			action: { answer: "tell the owner", confidence: 0.95 },
		}),
		recorder: sharedRecorder,
	});

	const outcome = await path.handlePerformanceUpdate({
		id: "trg-no-cause",
		goalId: "g1",
		value: 65,
		date: "2026-12-04",
		proposedAction: "Lower lunch prices right away.",
	});

	assert.equal(outcome.triggered, true);
	const messages = path.getMessagesForTrigger("trg-no-cause");
	assert.equal(messages.length, 1);
	assert.equal(messages[0]?.performance?.number, 65);
	assert.equal(messages[0]?.performance?.causeStated, false);
	assert.equal(messages[0]?.performance?.probableCause, UNKNOWN_PERFORMANCE_CAUSE);
	assert.equal(messages[0]?.performance?.proposedAction, RESEARCH_PROPOSED_ACTION);
});

test("shared state names match models/petra_trigger.states.json", () => {
	const specPath = join(repoRoot, "models", "petra_trigger.states.json");
	const spec = JSON.parse(readFileSync(specPath, "utf8")) as {
		model: string;
		states: string[];
	};
	assert.equal(PETRA_TRIGGER_MODEL_NAME, spec.model);
	assert.deepEqual([...PETRA_TRIGGER_STATES], spec.states);
});
