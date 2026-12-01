// Requirement tests for PNL-1, PNL-2, PNL-3 and PNL-4.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	createMeasure,
	getGoalRank,
	isStage,
	PANEL_PARTS,
	type Panel,
	rankGoals,
	reorderGoals,
	reorderPanelGoals,
	STAGES,
	validateLimits,
	validatePanel,
} from "../../packages/core/src/index.js";

function makeValidPanel(): Panel {
	return {
		mission: "Serve fresh weekday lunches to nearby offices.",
		goals: [
			{ id: "g1", title: "More weekday bookings" },
			{ id: "g2", title: "Higher repeat orders" },
		],
		stage: "Growing",
		limits: {
			monthlyBudget: 1500,
			actionsNeedingApproval: ["Any spend", "Change menu prices"],
			neverAllowedActions: ["Post without review"],
		},
		marketPosition: ["Competitor across the street offers a weekday set menu."],
		openWork: [{ id: "w1", bot: "Machu", task: "Check weekday competitor prices", goalId: "g1" }],
		performance: [createMeasure("g1", 100, 100, "2026-12-01"), createMeasure("g2", 50, 45, "2026-12-01")],
	};
}

test("PNL-1: accepts a valid panel with all seven parts", () => {
	const panel = makeValidPanel();
	const result = validatePanel(panel);
	assert.equal(result.ok, true);
	if (result.ok) {
		assert.deepEqual(result.value, panel);
	}
});

test("PNL-1: refuses a panel that misses any of the seven parts", () => {
	assert.equal(PANEL_PARTS.length, 7);

	for (const part of PANEL_PARTS) {
		const broken: Record<string, unknown> = { ...makeValidPanel() };
		delete broken[part];

		const result = validatePanel(broken);
		assert.equal(result.ok, false, `Expected panel without "${part}" to be refused`);
		if (!result.ok) {
			assert.ok(
				result.errors.some((error) => error.includes(part)),
				`Expected an error that names "${part}", got: ${result.errors.join("; ")}`,
			);
		}
	}
});

test("PNL-1: refuses non-object panel input and empty mission", () => {
	assert.equal(validatePanel(null).ok, false);
	assert.equal(validatePanel("not a panel").ok, false);

	const emptyMission = { ...makeValidPanel(), mission: "   " };
	assert.equal(validatePanel(emptyMission).ok, false);
});

test("PNL-2: first goal has rank 1 and the most weight", () => {
	const panel = makeValidPanel();
	const ranked = rankGoals(panel.goals);

	assert.equal(ranked[0]?.id, "g1");
	assert.equal(ranked[0]?.rank, 1);
	assert.equal(ranked[1]?.id, "g2");
	assert.equal(ranked[1]?.rank, 2);
	assert.ok((ranked[0]?.weight ?? 0) > (ranked[1]?.weight ?? 0));
});

test("PNL-2: changing the order of two goals changes the rank of each goal", () => {
	const panel = makeValidPanel();
	assert.equal(getGoalRank(panel.goals, "g1"), 1);
	assert.equal(getGoalRank(panel.goals, "g2"), 2);

	const reordered = reorderPanelGoals(panel, ["g2", "g1"]);
	assert.equal(getGoalRank(reordered.goals, "g2"), 1);
	assert.equal(getGoalRank(reordered.goals, "g1"), 2);

	const ranked = rankGoals(reordered.goals);
	assert.equal(ranked[0]?.id, "g2");
	assert.equal(ranked[1]?.id, "g1");
	assert.ok((ranked[0]?.weight ?? 0) > (ranked[1]?.weight ?? 0));
	assert.equal(validatePanel(reordered).ok, true);
});

test("PNL-2: refuses invalid goal reorder lists and duplicate goal IDs", () => {
	const panel = makeValidPanel();
	assert.throws(() => reorderGoals(panel.goals, ["g1"]));
	assert.throws(() => reorderGoals(panel.goals, ["g1", "g1"]));
	assert.throws(() => reorderGoals(panel.goals, ["g1", "unknown"]));

	const duplicateGoals: Panel = {
		...panel,
		goals: [
			{ id: "g1", title: "First" },
			{ id: "g1", title: "Duplicate" },
		],
	};
	assert.equal(validatePanel(duplicateGoals).ok, false);
});

test("PNL-3: accepts New, Growing and Steady stages", () => {
	assert.deepEqual(STAGES, ["New", "Growing", "Steady"]);

	for (const stage of STAGES) {
		assert.equal(isStage(stage), true);
		const result = validatePanel({ ...makeValidPanel(), stage });
		assert.equal(result.ok, true, `Expected stage "${stage}" to be valid`);
	}
});

test("PNL-3: refuses a stage that is not New, Growing or Steady", () => {
	const invalidStages: unknown[] = ["Mature", "new", "growing", "STEADY", "", null, 42];

	for (const stage of invalidStages) {
		assert.equal(isStage(stage), false);
		const result = validatePanel({ ...makeValidPanel(), stage });
		assert.equal(result.ok, false, `Expected stage ${String(stage)} to be refused`);
	}
});

test("PNL-4: accepts limits with monthly budget, approval actions and never-allowed actions", () => {
	const result = validateLimits({
		monthlyBudget: 0,
		actionsNeedingApproval: [],
		neverAllowedActions: [],
	});
	assert.equal(result.ok, true);
});

test("PNL-4: refuses limits that miss monthly budget, approval actions or never-allowed actions", () => {
	const base = makeValidPanel().limits;

	const withoutBudget: Record<string, unknown> = { ...base };
	delete withoutBudget.monthlyBudget;
	assert.equal(validateLimits(withoutBudget).ok, false);
	assert.equal(validatePanel({ ...makeValidPanel(), limits: withoutBudget }).ok, false);

	const withoutApproval: Record<string, unknown> = { ...base };
	delete withoutApproval.actionsNeedingApproval;
	assert.equal(validateLimits(withoutApproval).ok, false);
	assert.equal(validatePanel({ ...makeValidPanel(), limits: withoutApproval }).ok, false);

	const withoutNeverAllowed: Record<string, unknown> = { ...base };
	delete withoutNeverAllowed.neverAllowedActions;
	assert.equal(validateLimits(withoutNeverAllowed).ok, false);
	assert.equal(validatePanel({ ...makeValidPanel(), limits: withoutNeverAllowed }).ok, false);
});

test("PNL-4: refuses invalid budget numbers and non-list action fields", () => {
	const base = makeValidPanel().limits;

	assert.equal(validateLimits({ ...base, monthlyBudget: -10 }).ok, false);
	assert.equal(validateLimits({ ...base, monthlyBudget: Number.NaN }).ok, false);
	assert.equal(validateLimits({ ...base, actionsNeedingApproval: "Any spend" }).ok, false);
	assert.equal(validateLimits({ ...base, neverAllowedActions: [""] }).ok, false);
});
