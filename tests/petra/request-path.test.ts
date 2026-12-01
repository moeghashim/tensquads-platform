// Requirement tests for Petra request path: REQ-3 to REQ-10.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import {
	ContractRouter,
	createInMemoryRecordStore,
	DEFAULT_CONFIDENCE_THRESHOLD,
	type OwnerRequest,
	type Panel,
	PanelApprovalMachine,
	PETRA_REQUEST_ANSWERS,
	PETRA_REQUEST_MODEL_NAME,
	PETRA_REQUEST_STATES,
	PETRA_TERMINAL_STATES,
	PetraRequestPath,
	PetraRequestPathError,
	type RequestDecider,
	type RequestDeciderOutput,
	StateRecorder,
} from "../../packages/core/src/index.js";

const repoRoot = new URL("../..", import.meta.url).pathname;
const sharedRecorder = new StateRecorder(PETRA_REQUEST_MODEL_NAME);

after(() => {
	const traceDir = process.env.STATE_TRACE_DIR || join(repoRoot, ".cache", "state-traces");
	mkdirSync(traceDir, { recursive: true });
	const tracePath = join(traceDir, "petra-request.test.json");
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
			neverAllowedActions: ["delete_reviews", "share_customer_data"],
		},
		marketPosition: ["Nearby cafe has high weekday traffic."],
		openWork: [],
		performance: [
			{
				goalId: "g1",
				target: 100,
				currentValue: 80,
				trend: "flat",
				status: "at risk",
				history: [{ value: 80, date: "2026-12-01" }],
			},
		],
		...overrides,
	};
}

function fixedDecider(output: RequestDeciderOutput): RequestDecider {
	return () => output;
}

test("REQ-3: confidence below the 0.90 threshold moves the request to Waiting for owner", async () => {
	assert.equal(DEFAULT_CONFIDENCE_THRESHOLD, 0.9);

	const panelApproval = new PanelApprovalMachine<Panel>(makePanel());
	const path = new PetraRequestPath({
		panelApproval,
		decider: fixedDecider({
			goal: { answer: "g1", confidence: 0.95 },
			insideLimits: { answer: "yes", confidence: 0.92 },
			action: { answer: "do it now", confidence: 0.89 },
		}),
		recorder: sharedRecorder,
	});

	const record = await path.submitRequest({
		id: "req-low-conf",
		text: "Find out why the place across the road is full.",
	});

	assert.equal(record.state, "Waiting for owner");
	assert.equal(path.getMessagesForRequest("req-low-conf").length, 1);
	assert.equal(path.getMessagesForRequest("req-low-conf")[0]?.kind, "ask_owner");

	const declined = await path.declineRequest("req-low-conf", "Owner paused it.");
	assert.equal(declined.state, "Declined");
});

test("REQ-4: each decision records the panel version it used", async () => {
	const panelApproval = new PanelApprovalMachine<Panel>(makePanel());
	panelApproval.ownerChange(makePanel({ mission: "Serve fresh lunches and dinners." }));
	assert.equal(panelApproval.getVersion(), 2);

	const recordStore = createInMemoryRecordStore();
	const path = new PetraRequestPath({
		panelApproval,
		recordStore,
		decider: fixedDecider({
			goal: { answer: "g1", confidence: 0.95 },
			insideLimits: { answer: "yes", confidence: 0.96 },
			action: { answer: "do it now", confidence: 0.94 },
		}),
		recorder: sharedRecorder,
	});

	const record = await path.submitRequest({
		id: "req-version",
		text: "Check competitor lunch prices.",
	});
	assert.equal(record.panelVersion, 2);

	const decisions = await recordStore.readDecisions();
	assert.ok(decisions.length >= 1);
	for (const decision of decisions) {
		assert.equal(decision.panelVersion, 2);
	}

	const finished = path.completeBotJob("machu");
	assert.equal(finished.state, "Done");
});

test("REQ-5: never-allowed action goes to Declined with one message giving the reason", async () => {
	const panelApproval = new PanelApprovalMachine<Panel>(makePanel());
	const recordStore = createInMemoryRecordStore();
	let deciderCalled = false;

	const path = new PetraRequestPath({
		panelApproval,
		recordStore,
		decider: () => {
			deciderCalled = true;
			return {
				goal: { answer: "g1", confidence: 0.95 },
				insideLimits: { answer: "yes", confidence: 0.95 },
				action: { answer: "do it now", confidence: 0.95 },
			};
		},
		recorder: sharedRecorder,
	});

	const record = await path.submitRequest({
		id: "req-never",
		text: "Delete bad reviews on Google Maps.",
		action: "delete_reviews",
	});

	assert.equal(record.state, "Declined");
	assert.equal(deciderCalled, false);
	const messages = path.getMessagesForRequest("req-never");
	assert.equal(messages.length, 1);
	assert.equal(messages[0]?.kind, "declined");
	assert.ok(messages[0]?.reason?.includes("delete_reviews"));

	const decisions = await recordStore.readDecisions();
	assert.equal(decisions.length, 1);
	assert.equal(decisions[0]?.decidedBy, "code");
	assert.equal(decisions[0]?.panelVersion, 1);
});

test("REQ-6: an action that needs a yes does not start before the owner says yes", async () => {
	const initialPanel = makePanel();
	const updatedPanel = makePanel({
		marketPosition: ["Competitor runs a weekday set menu at a lower price."],
	});
	const panelApproval = new PanelApprovalMachine<Panel>(initialPanel);
	const contractRouter = new ContractRouter();

	const path = new PetraRequestPath({
		panelApproval,
		contractRouter,
		decider: fixedDecider({
			goal: { answer: "g1", confidence: 0.96 },
			insideLimits: { answer: "yes", confidence: 0.95 },
			action: { answer: "do it now", confidence: 0.95 },
		}),
		recorder: sharedRecorder,
	});

	const pending = await path.submitRequest({
		id: "req-panel-change",
		text: "Update market position with competitor menu.",
		action: "panel_change",
		proposedPanelChange: updatedPanel,
	});

	assert.equal(pending.state, "Waiting for owner");
	assert.equal(panelApproval.getState(), "Proposed");
	assert.equal(panelApproval.getVersion(), 1);
	assert.equal(contractRouter.getMessages().length, 0);

	const approved = await path.approveRequest("req-panel-change");
	assert.equal(approved.state, "Done");
	assert.equal(panelApproval.getState(), "Approved");
	assert.equal(panelApproval.getVersion(), 2);

	const spendPending = await path.submitRequest({
		id: "req-spend",
		text: "Run a paid ad for weekday lunch.",
		action: "paid_ad",
	});
	assert.equal(spendPending.state, "Waiting for owner");
	assert.equal(contractRouter.getMessages().length, 0);

	const spendStarted = await path.approveRequest("req-spend");
	assert.equal(spendStarted.state, "In progress");
	assert.equal(contractRouter.getMessages().length, 1);

	const spendDone = path.completeBotJob("machu");
	assert.equal(spendDone.state, "Done");
});

test("REQ-7: last answer must be one of the four valid answers and refuses others", async () => {
	assert.deepEqual([...PETRA_REQUEST_ANSWERS], ["do it now", "queue it", "ask the owner", "decline"]);

	const panelApproval = new PanelApprovalMachine<Panel>(makePanel());
	const badPath = new PetraRequestPath({
		panelApproval,
		decider: fixedDecider({
			goal: { answer: "g1", confidence: 0.95 },
			insideLimits: { answer: "yes", confidence: 0.95 },
			action: { answer: "maybe later", confidence: 0.95 },
		}),
		recorder: sharedRecorder,
	});

	await assert.rejects(
		() =>
			badPath.submitRequest({
				id: "req-bad-answer",
				text: "Research nearby bakeries.",
			}),
		PetraRequestPathError,
	);

	const declinePath = new PetraRequestPath({
		panelApproval,
		decider: fixedDecider({
			goal: { answer: "none", confidence: 0.95 },
			insideLimits: { answer: "no", confidence: 0.95 },
			action: { answer: "decline", confidence: 0.95 },
		}),
		recorder: sharedRecorder,
	});
	const declined = await declinePath.submitRequest({
		id: "req-decline-answer",
		text: "Buy a boat.",
	});
	assert.equal(declined.state, "Declined");

	const askPath = new PetraRequestPath({
		panelApproval,
		decider: fixedDecider({
			goal: { answer: "g1", confidence: 0.95 },
			insideLimits: { answer: "yes", confidence: 0.95 },
			action: { answer: "ask the owner", confidence: 0.95 },
		}),
		recorder: sharedRecorder,
	});
	const asked = await askPath.submitRequest({
		id: "req-ask-answer",
		text: "Change opening hours.",
	});
	assert.equal(asked.state, "Waiting for owner");
	await askPath.declineRequest("req-ask-answer");
});

test("REQ-8: accepted request starts now if Machu is free, queues if busy, and starts when first ends", async () => {
	const panelApproval = new PanelApprovalMachine<Panel>(makePanel());
	const contractRouter = new ContractRouter();
	const path = new PetraRequestPath({
		panelApproval,
		contractRouter,
		decider: fixedDecider({
			goal: { answer: "g1", confidence: 0.95 },
			insideLimits: { answer: "yes", confidence: 0.95 },
			action: { answer: "do it now", confidence: 0.95 },
		}),
		recorder: sharedRecorder,
	});

	const firstRequest: OwnerRequest = {
		id: "req-1",
		text: "Research competitor A.",
	};
	const secondRequest: OwnerRequest = {
		id: "req-2",
		text: "Research competitor B.",
	};

	const first = await path.submitRequest(firstRequest);
	assert.equal(first.state, "In progress");
	assert.equal(path.getActiveRequest("machu")?.id, "req-1");
	assert.equal(contractRouter.getMessages().length, 1);

	const second = await path.submitRequest(secondRequest);
	assert.equal(second.state, "Queued");
	assert.deepEqual(path.getQueuedRequestIds("machu"), ["req-2"]);
	assert.equal(contractRouter.getMessages().length, 1);

	const finishedFirst = path.completeBotJob("machu");
	assert.equal(finishedFirst.state, "Done");

	const startedSecond = path.getRequest("req-2");
	assert.equal(startedSecond?.state, "In progress");
	assert.deepEqual(path.getQueuedRequestIds("machu"), []);
	assert.equal(contractRouter.getMessages().length, 2);

	const finishedSecond = path.completeBotJob("machu");
	assert.equal(finishedSecond.state, "Done");
});

test("REQ-9: each request ends in Done, Declined or Failed", async () => {
	assert.deepEqual([...PETRA_TERMINAL_STATES], ["Done", "Declined", "Failed"]);

	const panelApproval = new PanelApprovalMachine<Panel>(makePanel());
	const path = new PetraRequestPath({
		panelApproval,
		decider: fixedDecider({
			goal: { answer: "g1", confidence: 0.95 },
			insideLimits: { answer: "yes", confidence: 0.95 },
			action: { answer: "do it now", confidence: 0.95 },
		}),
		recorder: sharedRecorder,
	});

	await path.submitRequest({ id: "req-fail", text: "Research broken site." });
	const failed = path.failBotJob("machu");
	assert.equal(failed.state, "Failed");
});

test("REQ-10: when Petra gives work to a bot, she sends one message to the owner saying work started", async () => {
	const panelApproval = new PanelApprovalMachine<Panel>(makePanel());
	const contractRouter = new ContractRouter();
	const path = new PetraRequestPath({
		panelApproval,
		contractRouter,
		decider: fixedDecider({
			goal: { answer: "g1", confidence: 0.95 },
			insideLimits: { answer: "yes", confidence: 0.95 },
			action: { answer: "do it now", confidence: 0.95 },
		}),
		messageComposer: {
			composeDeclineMessage: ({ reason }) => `Declined: ${reason}`,
			composeOwnerQuestionMessage: ({ reason }) => `Question: ${reason}`,
			composeWorkStartedMessage: ({ botId, workOrder }) => `Started ${botId} on: ${workOrder.question}`,
		},
		recorder: sharedRecorder,
	});

	const started = await path.submitRequest({
		id: "req-notify",
		text: "Find competitor lunch specials.",
	});

	assert.equal(started.state, "In progress");
	assert.equal(contractRouter.getMessages().length, 1);

	const messages = path.getMessagesForRequest("req-notify");
	assert.equal(messages.length, 1);
	assert.equal(path.getMessages().length, 1);
	assert.equal(messages[0]?.kind, "work_started");
	assert.equal(messages[0]?.text, "Started machu on: Find competitor lunch specials.");

	path.completeBotJob("machu");
});

test("shared state names match models/petra_request.states.json", () => {
	const specPath = join(repoRoot, "models", "petra_request.states.json");
	const spec = JSON.parse(readFileSync(specPath, "utf8")) as {
		model: string;
		states: string[];
	};
	assert.equal(PETRA_REQUEST_MODEL_NAME, spec.model);
	assert.deepEqual([...PETRA_REQUEST_STATES], spec.states);
});
