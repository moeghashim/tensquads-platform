// Requirement tests for PNL-9 and PNL-10.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	calculateStatus,
	calculateTrend,
	createMeasure,
	isMeasureDirection,
	isTrendFavourable,
	MEASURE_DIRECTIONS,
	type MeasureDirection,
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

test("PNL-9: createMeasure defaults direction to higher-is-better and accepts lower-is-better", () => {
	assert.deepEqual(MEASURE_DIRECTIONS, ["higher-is-better", "lower-is-better"]);

	const defaultMeasure = createMeasure("g1", 100, 80, "2026-12-01");
	assert.equal(defaultMeasure.direction, "higher-is-better");
	assert.equal(defaultMeasure.status, "at risk");

	const lowerMeasure = createMeasure("g2", 2, 1, "2026-12-01", "lower-is-better");
	assert.equal(lowerMeasure.direction, "lower-is-better");
	assert.equal(lowerMeasure.status, "on track");

	assert.throws(() => createMeasure("g1", 100, 80, "2026-12-01", "sideways" as MeasureDirection));
});

test("PNL-9: validatePanel refuses measures with missing or invalid direction", () => {
	assert.equal(isMeasureDirection("higher-is-better"), true);
	assert.equal(isMeasureDirection("lower-is-better"), true);
	for (const invalid of ["up", "down", "", null, undefined, 42]) {
		assert.equal(isMeasureDirection(invalid), false);
	}

	const panel = makePanelWithMeasures();
	const withLower: Panel = {
		...panel,
		performance: [
			createMeasure("g1", 100, 80, "2026-12-01", "higher-is-better"),
			createMeasure("g2", 2, 1, "2026-12-01", "lower-is-better"),
		],
	};
	assert.equal(validatePanel(withLower).ok, true);

	const missingDirection = {
		...panel,
		performance: [
			{
				goalId: "g1",
				target: 100,
				currentValue: 80,
				trend: "flat",
				status: "at risk",
				history: [{ value: 80, date: "2026-12-01" }],
			},
			panel.performance[1]!,
		],
	};
	const missingResult = validatePanel(missingDirection);
	assert.equal(missingResult.ok, false);
	if (!missingResult.ok) {
		assert.ok(missingResult.errors.some((error) => error.includes("direction")));
	}

	const invalidDirection = {
		...panel,
		performance: [
			{
				...panel.performance[0]!,
				direction: "sideways",
			},
			panel.performance[1]!,
		],
	};
	const invalidResult = validatePanel(invalidDirection);
	assert.equal(invalidResult.ok, false);
	if (!invalidResult.ok) {
		assert.ok(invalidResult.errors.some((error) => error.includes("direction")));
	}
});

test("PNL-10: lower-is-better status for cost per order, refund rate and delivery time", () => {
	// Cost per order: target 20, mirrored 80% boundary is 20 / 0.8 = 25.
	assert.equal(calculateStatus(20, 20, "lower-is-better"), "on track");
	assert.equal(calculateStatus(25, 20, "lower-is-better"), "at risk");
	assert.equal(calculateStatus(26, 20, "lower-is-better"), "off track");

	// Refund rate: target 2, current 1 is on track.
	assert.equal(calculateStatus(1, 2, "lower-is-better"), "on track");

	// Delivery time: target 30, current 28 is on track.
	assert.equal(calculateStatus(28, 30, "lower-is-better"), "on track");
});

test("PNL-10: boundary values for higher-is-better and lower-is-better status", () => {
	// Higher is better, target 100: at-risk band is [80, 100).
	assert.equal(calculateStatus(100, 100, "higher-is-better"), "on track");
	assert.equal(calculateStatus(99.99, 100, "higher-is-better"), "at risk");
	assert.equal(calculateStatus(80, 100, "higher-is-better"), "at risk");
	assert.equal(calculateStatus(79.99, 100, "higher-is-better"), "off track");

	// Lower is better, target 100: at-risk band is (100, 125].
	assert.equal(calculateStatus(0, 100, "lower-is-better"), "on track");
	assert.equal(calculateStatus(100, 100, "lower-is-better"), "on track");
	assert.equal(calculateStatus(100.01, 100, "lower-is-better"), "at risk");
	assert.equal(calculateStatus(125, 100, "lower-is-better"), "at risk");
	assert.equal(calculateStatus(125.01, 100, "lower-is-better"), "off track");

	// Lower is better, zero target: zero or less is on track, above zero is off track.
	assert.equal(calculateStatus(0, 0, "lower-is-better"), "on track");
	assert.equal(calculateStatus(-1, 0, "lower-is-better"), "on track");
	assert.equal(calculateStatus(0.01, 0, "lower-is-better"), "off track");
	assert.equal(calculateStatus(1, 0, "lower-is-better"), "off track");

	assert.throws(() => calculateStatus(10, 20, "sideways" as MeasureDirection));
});

test("PNL-10: recording values keeps lower-is-better direction and recalculates status", () => {
	const delivery = createMeasure("g1", 30, 28, "2026-12-01", "lower-is-better");
	assert.equal(delivery.status, "on track");
	assert.equal(delivery.trend, "flat");

	const atRisk = recordMeasureValue(delivery, 35, "2026-12-08");
	assert.equal(atRisk.direction, "lower-is-better");
	assert.equal(atRisk.trend, "up");
	assert.equal(atRisk.status, "at risk");

	const offTrack = recordMeasureValue(atRisk, 38, "2026-12-15");
	assert.equal(offTrack.direction, "lower-is-better");
	assert.equal(offTrack.trend, "up");
	assert.equal(offTrack.status, "off track");

	const recovered = recordMeasureValue(offTrack, 27, "2026-12-22");
	assert.equal(recovered.direction, "lower-is-better");
	assert.equal(recovered.trend, "down");
	assert.equal(recovered.status, "on track");

	const panel: Panel = {
		...makePanelWithMeasures(),
		performance: [delivery, createMeasure("g2", 2, 1, "2026-12-01", "lower-is-better")],
	};
	const updatedPanel = recordPanelMeasureValue(panel, "g1", 38, "2026-12-08");
	assert.equal(updatedPanel.performance[0]?.status, "off track");
	assert.equal(updatedPanel.performance[0]?.trend, "up");
	assert.equal(validatePanel(updatedPanel).ok, true);

	const forgedLower: Panel = {
		...updatedPanel,
		performance: [
			{
				...updatedPanel.performance[0]!,
				status: "on track",
			},
			updatedPanel.performance[1]!,
		],
	};
	assert.equal(validatePanel(forgedLower).ok, false);
});

test("PNL-9: isTrendFavourable interprets raw trend using measure direction", () => {
	assert.equal(isTrendFavourable("up"), true);
	assert.equal(isTrendFavourable("flat"), false);
	assert.equal(isTrendFavourable("down"), false);

	assert.equal(isTrendFavourable("up", "higher-is-better"), true);
	assert.equal(isTrendFavourable("flat", "higher-is-better"), false);
	assert.equal(isTrendFavourable("down", "higher-is-better"), false);

	assert.equal(isTrendFavourable("down", "lower-is-better"), true);
	assert.equal(isTrendFavourable("flat", "lower-is-better"), false);
	assert.equal(isTrendFavourable("up", "lower-is-better"), false);

	assert.throws(() => isTrendFavourable("up", "sideways" as MeasureDirection));
});
