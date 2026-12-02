import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
	createMeasure,
	DEMO_MACHU_RESULT,
	getDirectionForLocale,
	OwnerChannel,
	OwnerChannelError,
	type Panel,
	PanelApprovalMachine,
	type RequestDecider,
	runDemoMachu,
	validatePanel,
} from "@tensquads-platform/core";

function createTestPanel(): Panel {
	const result = validatePanel({
		mission: "Serve fresh lunch fast to local office workers.",
		goals: [
			{ id: "g1", title: "Grow weekday lunch orders" },
			{ id: "g2", title: "Keep food cost low" },
		],
		stage: "Growing",
		limits: {
			monthlyBudget: 2000,
			actionsNeedingApproval: ["launch_promo", "update_panel"],
			neverAllowedActions: ["delete_reviews"],
		},
		marketPosition: ["Fast weekday lunch near downtown offices"],
		openWork: [],
		performance: [
			createMeasure("g1", 100, 82, "2026-12-01", "higher-is-better"),
			createMeasure("g2", 30, 28, "2026-12-01", "lower-is-better"),
		],
	});
	assert.equal(result.ok, true);
	return result.value;
}

function fixedDecider(action: string = "do it now", confidence = 0.95): RequestDecider {
	return () => ({
		goal: { answer: "g1", confidence },
		insideLimits: { answer: "yes", confidence },
		action: { answer: action, confidence },
	});
}

test("OWN-1: owner sends plain text through the owner channel and Petra receives it as a request", async () => {
	const panelApproval = new PanelApprovalMachine(createTestPanel());
	const channel = new OwnerChannel({
		panelApproval,
		decider: fixedDecider("do it now"),
		now: () => "2026-12-01T10:00:00.000Z",
	});

	const outcome = await channel.sendOwnerMessage("Check nearby lunch prices this week.");

	assert.equal(outcome.request.request.text, "Check nearby lunch prices this week.");
	assert.equal(outcome.request.state, "In progress");
	assert.equal(outcome.request.goal, "g1");
	assert.equal(outcome.request.panelVersion, 1);

	const entries = channel.getMessages();
	assert.equal(entries[0]?.from, "owner");
	assert.equal(entries[0]?.kind, "owner_message");
	if (entries[0]?.kind === "owner_message") {
		assert.equal(entries[0].text, "Check nearby lunch prices this week.");
	}
});

test("OWN-2: a message from Petra arrives in the owner channel", async () => {
	const panelApproval = new PanelApprovalMachine(createTestPanel());
	const channel = new OwnerChannel({
		panelApproval,
		decider: fixedDecider("do it now"),
		now: () => "2026-12-01T10:05:00.000Z",
	});

	await channel.sendOwnerMessage("Research nearby lunch menus.");
	const petraHandle = channel.getPetraHandle();
	const direct = petraHandle.postMessage({
		text: "Machu finished the research. Two nearby cafes offer a 12 USD lunch.",
	});

	const petraEntries = channel.getMessages().filter((entry) => entry.from === "petra");
	assert.ok(petraEntries.length >= 2);
	assert.equal(direct.from, "petra");
	assert.equal(direct.kind, "petra_message");
	assert.ok(
		petraEntries.some(
			(entry) =>
				entry.kind === "petra_message" &&
				entry.text === "Machu finished the research. Two nearby cafes offer a 12 USD lunch.",
		),
	);
});

test("OWN-3: only Petra can post to the owner channel and Machu has no tool to message the owner", () => {
	const panelApproval = new PanelApprovalMachine(createTestPanel());
	const channel = new OwnerChannel({
		panelApproval,
		decider: fixedDecider(),
	});

	// Sender guard permits only Petra and refuses bots.
	assert.doesNotThrow(() => channel.assertSenderAllowed("petra"));
	assert.throws(() => channel.assertSenderAllowed("machu"), OwnerChannelError);
	assert.throws(() => channel.assertSenderAllowed("other-bot"), OwnerChannelError);

	// Demo Machu returns a result for Petra and has no owner-channel handle or tool.
	const result = runDemoMachu({
		question: "Check weekday lunch prices.",
		goal: "g1",
		limits: {
			monthlyBudget: 2000,
			needsApproval: ["launch_promo"],
			neverAllowed: ["delete_reviews"],
		},
		panelVersion: 1,
	});
	assert.deepEqual(result.findings, DEMO_MACHU_RESULT.findings);

	const machuJsonPath = join(process.cwd(), "bots", "machu", "bot.json");
	const machuBot = JSON.parse(readFileSync(machuJsonPath, "utf8")) as {
		tools: Array<{ name: string; what: string }>;
		out: string[];
	};
	for (const tool of machuBot.tools) {
		assert.equal(/owner/i.test(tool.name), false, `Machu tool "${tool.name}" must not talk to owner`);
		assert.equal(/owner/i.test(tool.what), false, `Machu tool "${tool.name}" description must not talk to owner`);
	}
	for (const output of machuBot.out) {
		assert.equal(/owner/i.test(output), false, `Machu output "${output}" must not go to owner`);
	}
});

test("OWN-4: approving or declining an action approval leads to two different next states", async () => {
	const approveChannel = new OwnerChannel({
		panelApproval: new PanelApprovalMachine(createTestPanel()),
		decider: fixedDecider("do it now"),
		now: () => "2026-12-01T11:00:00.000Z",
	});
	const approveReq = await approveChannel.sendOwnerMessage("Launch a weekday lunch promo.", {
		action: "launch_promo",
	});
	assert.ok(approveReq.approval);
	assert.equal(approveReq.request.state, "Waiting for owner");

	const approvedOutcome = await approveChannel.decideApproval(approveReq.approval.approvalId, "approve");
	assert.equal(approvedOutcome.nextState, "In progress");
	assert.equal(approvedOutcome.approval.status, "approved");

	const declineChannel = new OwnerChannel({
		panelApproval: new PanelApprovalMachine(createTestPanel()),
		decider: fixedDecider("do it now"),
		now: () => "2026-12-01T11:05:00.000Z",
	});
	const declineReq = await declineChannel.sendOwnerMessage("Launch a weekday lunch promo.", {
		action: "launch_promo",
	});
	assert.ok(declineReq.approval);
	assert.equal(declineReq.request.state, "Waiting for owner");

	const declinedOutcome = await declineChannel.decideApproval(declineReq.approval.approvalId, "decline");
	assert.equal(declinedOutcome.nextState, "Declined");
	assert.equal(declinedOutcome.approval.status, "declined");
	assert.notEqual(approvedOutcome.nextState, declinedOutcome.nextState);
});

test("OWN-4: an unknown decision is refused and the approval stays pending", async () => {
	const channel = new OwnerChannel({
		panelApproval: new PanelApprovalMachine(createTestPanel()),
		decider: fixedDecider("do it now"),
		now: () => "2026-12-01T11:10:00.000Z",
	});
	const req = await channel.sendOwnerMessage("Launch a weekday lunch promo.", { action: "launch_promo" });
	assert.ok(req.approval);
	const approvalId = req.approval.approvalId;
	await assert.rejects(channel.decideApproval(approvalId, "Approve" as unknown as "approve"), OwnerChannelError);
	assert.equal(channel.getPendingApprovals().length, 1);
	assert.equal(channel.getPendingApprovals()[0]?.approvalId, approvalId);
});

test("OWN-4: approving or declining a proposed panel change leads to two different next states", async () => {
	const basePanel = createTestPanel();
	const proposedPanel: Panel = {
		...basePanel,
		marketPosition: [...basePanel.marketPosition, "Competitors win weekday traffic with a 12 USD lunch."],
	};

	const approveChannel = new OwnerChannel({
		panelApproval: new PanelApprovalMachine(basePanel),
		decider: fixedDecider(),
		now: () => "2026-12-01T11:10:00.000Z",
	});
	const approvalA = approveChannel.requestPanelChangeApproval({
		summary: "Add competitor weekday lunch finding to market position.",
		proposedPanel,
	});
	const approved = await approveChannel.decideApproval(approvalA.approvalId, "approve");
	assert.equal(approved.nextState, "Approved");
	assert.equal(approved.panelSnapshot.version, 2);
	assert.equal(approved.panelSnapshot.content.marketPosition.length, 2);

	const declineChannel = new OwnerChannel({
		panelApproval: new PanelApprovalMachine(basePanel),
		decider: fixedDecider(),
		now: () => "2026-12-01T11:15:00.000Z",
	});
	const approvalB = declineChannel.requestPanelChangeApproval({
		summary: "Add competitor weekday lunch finding to market position.",
		proposedPanel,
	});
	const declined = await declineChannel.decideApproval(approvalB.approvalId, "decline");
	assert.equal(declined.nextState, "Declined");
	assert.equal(declined.panelSnapshot.version, 1);
	assert.equal(declined.panelSnapshot.content.marketPosition.length, 1);
	assert.notEqual(approved.nextState, declined.nextState);
});

test("OWN-5: owner edits mission, goals, stage, limits and performance numbers with new versions", () => {
	const channel = new OwnerChannel({
		panelApproval: new PanelApprovalMachine(createTestPanel()),
		decider: fixedDecider(),
		now: () => "2026-12-01T12:00:00.000Z",
	});

	assert.equal(channel.getPanelSnapshot().version, 1);

	const v2 = channel.editPanel({ mission: "Deliver healthy weekday lunches in under 15 minutes." });
	assert.equal(v2.version, 2);
	assert.equal(v2.content.mission, "Deliver healthy weekday lunches in under 15 minutes.");

	const v3 = channel.editPanel({
		goals: [
			{ id: "g2", title: "Keep food cost low" },
			{ id: "g1", title: "Grow weekday lunch orders" },
		],
	});
	assert.equal(v3.version, 3);
	assert.equal(v3.content.goals[0]?.id, "g2");

	const v4 = channel.editPanel({ stage: "Steady" });
	assert.equal(v4.version, 4);
	assert.equal(v4.content.stage, "Steady");

	const v5 = channel.editPanel({
		limits: {
			monthlyBudget: 3500,
			actionsNeedingApproval: ["launch_promo", "update_panel"],
			neverAllowedActions: ["delete_reviews"],
		},
	});
	assert.equal(v5.version, 5);
	assert.equal(v5.content.limits.monthlyBudget, 3500);

	const v6 = channel.editPanel({
		performanceUpdates: [{ goalId: "g1", value: 105, date: "2026-12-02" }],
	});
	assert.equal(v6.version, 6);
	const g1Measure = v6.content.performance.find((m) => m.goalId === "g1");
	assert.equal(g1Measure?.currentValue, 105);
	assert.equal(g1Measure?.trend, "up");
	assert.equal(g1Measure?.status, "on track");
});

test("OWN-7: English uses ltr and Arabic uses rtl direction", () => {
	assert.equal(getDirectionForLocale("en"), "ltr");
	assert.equal(getDirectionForLocale("ar"), "rtl");
});
