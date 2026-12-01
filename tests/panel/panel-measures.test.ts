// Requirement tests for PNL-9 and PNL-10.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	calculateStatus,
	calculateTrend,
	createMeasure,
	type Panel,
	recordMeasureValue,
	recordPanelMeasureValue,
	STATUS_AT_RISK_RATIO,
	STATUS_ON_TRACK_RATIO,
	validatePanel,
} from "../../packages/core/src/index.js";

function makePanelWithMeasures(): Panel {
	return {
		mission: "Serve fresh weekday lunches to nearby offices.",
		goals: [
			{ id: "g1", title: "More weekday bookings" },
			{ id: "g2", title: "Higher repeat orders" },
		],
		stage: "Growing",
		limits: {
			monthlyBudget: 1500,
			actionsNeedingApproval: ["Any spend"],
			neverAllowedActions: ["Post without review"],
		},
		marketPosition: [],
		openWork: [],
		performance: [createMeasure("g1", 100, 80, "2026-12-01"), createMeasure("g2", 50, 50, "2026-12-01")],
	};
}

test("PNL-9: refuses a goal that has no measure", () => {
	const panel = makePanelWithMeasures();
	const missingMeasure: Panel = {
		...panel,
		performance: [panel.performance[0]!],
	};

	const result = validatePanel(missingMeasure);
	assert.equal(result.ok, false);
	if (!result.ok) {
		assert.ok(result.errors.some((error) => error.includes("g2")));
	}
});

test("PNL-9: refuses duplicate measures and measures for unknown goals", () => {
	const panel = makePanelWithMeasures();

	const duplicateMeasure: Panel = {
		...panel,
		performance: [
			createMeasure("g1", 100, 80, "2026-12-01"),
			createMeasure("g1", 100, 90, "2026-12-02"),
			createMeasure("g2", 50, 50, "2026-12-01"),
		],
	};
	assert.equal(validatePanel(duplicateMeasure).ok, false);

	const unknownGoalMeasure: Panel = {
		...panel,
		performance: [...panel.performance, createMeasure("g99", 10, 10, "2026-12-01")],
	};
	assert.equal(validatePanel(unknownGoalMeasure).ok, false);
});

test("PNL-9: keeps each typed number with its date and sets trend up, flat or down", () => {
	const first = createMeasure("g1", 100, 80, "2026-12-01");
	assert.equal(first.trend, "flat");
	assert.deepEqual(first.history, [{ value: 80, date: "2026-12-01" }]);

	const up = recordMeasureValue(first, 95, "2026-12-08");
	assert.equal(up.currentValue, 95);
	assert.equal(up.trend, "up");
	assert.deepEqual(up.history, [
		{ value: 80, date: "2026-12-01" },
		{ value: 95, date: "2026-12-08" },
	]);

	const flat = recordMeasureValue(up, 95, "2026-12-15");
	assert.equal(flat.trend, "flat");
	assert.equal(flat.history.length, 3);

	const down = recordMeasureValue(flat, 70, "2026-12-22");
	assert.equal(down.currentValue, 70);
	assert.equal(down.trend, "down");
	assert.equal(down.history.length, 4);
	assert.deepEqual(down.history[3], { value: 70, date: "2026-12-22" });
});

test("PNL-9: updates a measure on a panel and keeps the panel valid", () => {
	const panel = makePanelWithMeasures();
	const updated = recordPanelMeasureValue(panel, "g1", 105, "2026-12-08");

	const measure = updated.performance.find((item) => item.goalId === "g1");
	assert.ok(measure);
	assert.equal(measure.currentValue, 105);
	assert.equal(measure.trend, "up");
	assert.equal(measure.status, "on track");
	assert.equal(measure.history.length, 2);
	assert.equal(validatePanel(updated).ok, true);
});

test("PNL-9: calculateTrend returns flat for empty or single-entry history", () => {
	assert.equal(calculateTrend([]), "flat");
	assert.equal(calculateTrend([{ value: 42, date: "2026-12-01" }]), "flat");
});

test("PNL-9: refuses invalid dates or non-finite values when recording a number", () => {
	const measure = createMeasure("g1", 100, 80, "2026-12-01");
	assert.throws(() => recordMeasureValue(measure, Number.NaN, "2026-12-02"));
	assert.throws(() => recordMeasureValue(measure, 90, "not-a-date"));
	assert.throws(() => recordMeasureValue(measure, 90, ""));
});

test("PNL-10: plain code sets status from current value and target thresholds", () => {
	assert.equal(STATUS_ON_TRACK_RATIO, 1);
	assert.equal(STATUS_AT_RISK_RATIO, 0.8);

	assert.equal(calculateStatus(120, 100), "on track");
	assert.equal(calculateStatus(100, 100), "on track");
	assert.equal(calculateStatus(99, 100), "at risk");
	assert.equal(calculateStatus(80, 100), "at risk");
	assert.equal(calculateStatus(79, 100), "off track");
	assert.equal(calculateStatus(0, 100), "off track");
});

test("PNL-10: handles zero target cleanly", () => {
	assert.equal(calculateStatus(0, 0), "on track");
	assert.equal(calculateStatus(5, 0), "on track");
	assert.equal(calculateStatus(-1, 0), "off track");
});

test("PNL-10: refuses a panel measure whose status disagrees with plain code calculation", () => {
	const panel = makePanelWithMeasures();
	const forged: Panel = {
		...panel,
		performance: [
			{
				...panel.performance[0]!,
				currentValue: 50,
				status: "on track",
				history: [{ value: 50, date: "2026-12-01" }],
			},
			panel.performance[1]!,
		],
	};

	const result = validatePanel(forged);
	assert.equal(result.ok, false);
});
