// Validation and pure update helpers for the business control panel.
import { reorderGoals } from "./goals.js";
import { calculateStatus, calculateTrend, isMeasureDirection, recordMeasureValue } from "./measures.js";
import {
	type Goal,
	type Limits,
	MEASURE_STATUSES,
	MEASURE_TRENDS,
	type Measure,
	type MeasureDirection,
	type MeasureEntry,
	type MeasureStatus,
	type MeasureTrend,
	type OpenWorkItem,
	PANEL_PARTS,
	type Panel,
	STAGES,
	type Stage,
	type ValidationResult,
} from "./types.js";

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyText(value: unknown): value is string {
	return typeof value === "string" && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value);
}

function isValidDateString(value: unknown): value is string {
	return isNonEmptyText(value) && !Number.isNaN(Date.parse(value));
}

function isNonEmptyTextList(value: unknown): value is readonly string[] {
	return Array.isArray(value) && value.every(isNonEmptyText);
}

function isMeasureTrend(value: unknown): value is MeasureTrend {
	return typeof value === "string" && (MEASURE_TRENDS as readonly string[]).includes(value);
}

function isMeasureStatus(value: unknown): value is MeasureStatus {
	return typeof value === "string" && (MEASURE_STATUSES as readonly string[]).includes(value);
}

export function isStage(value: unknown): value is Stage {
	return typeof value === "string" && (STAGES as readonly string[]).includes(value);
}

export function validateLimits(input: unknown): ValidationResult<Limits> {
	if (!isRecord(input)) {
		return { ok: false, errors: ["limits must be an object."] };
	}

	const errors: string[] = [];
	const { monthlyBudget, actionsNeedingApproval, neverAllowedActions } = input;

	if (monthlyBudget === undefined) {
		errors.push("limits.monthlyBudget is required.");
	} else if (!isFiniteNumber(monthlyBudget) || monthlyBudget < 0) {
		errors.push("limits.monthlyBudget must be a finite number of zero or more.");
	}

	if (actionsNeedingApproval === undefined) {
		errors.push("limits.actionsNeedingApproval is required.");
	} else if (!isNonEmptyTextList(actionsNeedingApproval)) {
		errors.push("limits.actionsNeedingApproval must be a list of non-empty text.");
	}

	if (neverAllowedActions === undefined) {
		errors.push("limits.neverAllowedActions is required.");
	} else if (!isNonEmptyTextList(neverAllowedActions)) {
		errors.push("limits.neverAllowedActions must be a list of non-empty text.");
	}

	if (errors.length > 0) {
		return { ok: false, errors };
	}

	return {
		ok: true,
		value: {
			monthlyBudget: monthlyBudget as number,
			actionsNeedingApproval: actionsNeedingApproval as readonly string[],
			neverAllowedActions: neverAllowedActions as readonly string[],
		},
	};
}

function validateGoals(input: unknown, errors: string[]): readonly Goal[] {
	if (!Array.isArray(input)) {
		errors.push("goals must be a list.");
		return [];
	}

	const goals: Goal[] = [];
	const seenIds = new Set<string>();

	for (let index = 0; index < input.length; index += 1) {
		const item = input[index];
		if (!isRecord(item) || !isNonEmptyText(item.id) || !isNonEmptyText(item.title)) {
			errors.push(`goals[${index}] must have non-empty id and title.`);
			continue;
		}
		if (seenIds.has(item.id)) {
			errors.push(`goals[${index}] uses duplicate id "${item.id}".`);
			continue;
		}
		seenIds.add(item.id);
		goals.push({ id: item.id, title: item.title });
	}

	return goals;
}

function validateOpenWorkItem(item: unknown, index: number, errors: string[]): OpenWorkItem | null {
	if (!isRecord(item) || !isNonEmptyText(item.id) || !isNonEmptyText(item.bot) || !isNonEmptyText(item.task)) {
		errors.push(`openWork[${index}] must have non-empty id, bot and task.`);
		return null;
	}
	if (item.goalId === undefined) {
		return { id: item.id, bot: item.bot, task: item.task };
	}
	if (!isNonEmptyText(item.goalId)) {
		errors.push(`openWork[${index}].goalId must be non-empty text.`);
		return null;
	}
	return { id: item.id, bot: item.bot, task: item.task, goalId: item.goalId };
}

function validateOpenWork(input: unknown, errors: string[]): readonly OpenWorkItem[] {
	if (!Array.isArray(input)) {
		errors.push("openWork must be a list.");
		return [];
	}

	const items: OpenWorkItem[] = [];
	for (let index = 0; index < input.length; index += 1) {
		const validated = validateOpenWorkItem(input[index], index, errors);
		if (validated) {
			items.push(validated);
		}
	}

	return items;
}

function validateMeasureHistory(input: unknown, index: number, errors: string[]): readonly MeasureEntry[] | null {
	if (!Array.isArray(input)) {
		errors.push(`performance[${index}].history must be a list.`);
		return null;
	}

	const entries: MeasureEntry[] = [];
	for (let entryIndex = 0; entryIndex < input.length; entryIndex += 1) {
		const entry = input[entryIndex];
		if (!isRecord(entry) || !isFiniteNumber(entry.value)) {
			errors.push(`performance[${index}].history[${entryIndex}].value must be a finite number.`);
			return null;
		}
		if (!isValidDateString(entry.date)) {
			errors.push(`performance[${index}].history[${entryIndex}].date must be a valid date string.`);
			return null;
		}
		entries.push({ value: entry.value, date: entry.date });
	}

	return entries;
}

function validateMeasureGoalId(
	rawGoalId: unknown,
	index: number,
	goalIds: ReadonlySet<string>,
	seenGoalIds: Set<string>,
	errors: string[],
): string | null {
	if (!isNonEmptyText(rawGoalId)) {
		errors.push(`performance[${index}].goalId must be non-empty text.`);
		return null;
	}
	if (!goalIds.has(rawGoalId)) {
		errors.push(`performance[${index}] references unknown goal "${rawGoalId}".`);
		return null;
	}
	if (seenGoalIds.has(rawGoalId)) {
		errors.push(`performance[${index}] duplicates measure for goal "${rawGoalId}".`);
		return null;
	}
	seenGoalIds.add(rawGoalId);
	return rawGoalId;
}

function validateMeasureNumbers(
	item: Record<string, unknown>,
	index: number,
	errors: string[],
): { readonly target: number; readonly currentValue: number } | null {
	if (!isFiniteNumber(item.target) || item.target < 0) {
		errors.push(`performance[${index}].target must be a finite number of zero or more.`);
		return null;
	}
	if (!isFiniteNumber(item.currentValue)) {
		errors.push(`performance[${index}].currentValue must be a finite number.`);
		return null;
	}
	return { target: item.target, currentValue: item.currentValue };
}

function validateMeasureItem(
	item: unknown,
	index: number,
	goalIds: ReadonlySet<string>,
	seenGoalIds: Set<string>,
	errors: string[],
): Measure | null {
	if (!isRecord(item)) {
		errors.push(`performance[${index}] must be an object.`);
		return null;
	}

	const goalId = validateMeasureGoalId(item.goalId, index, goalIds, seenGoalIds, errors);
	if (!goalId) {
		return null;
	}

	const numbers = validateMeasureNumbers(item, index, errors);
	if (!numbers) {
		return null;
	}

	if (!isMeasureDirection(item.direction)) {
		errors.push(`performance[${index}].direction must be higher-is-better or lower-is-better.`);
		return null;
	}
	if (!isMeasureTrend(item.trend)) {
		errors.push(`performance[${index}].trend must be up, flat or down.`);
		return null;
	}
	if (!isMeasureStatus(item.status)) {
		errors.push(`performance[${index}].status must be on track, at risk or off track.`);
		return null;
	}

	const validHistory = validateMeasureHistory(item.history, index, errors);
	if (!validHistory) {
		return null;
	}

	return verifyDerivedMeasureFields(
		goalId,
		numbers,
		item.direction,
		item.trend,
		item.status,
		validHistory,
		index,
		errors,
	);
}

function verifyDerivedMeasureFields(
	goalId: string,
	numbers: { readonly target: number; readonly currentValue: number },
	direction: MeasureDirection,
	trend: MeasureTrend,
	status: MeasureStatus,
	history: readonly MeasureEntry[],
	index: number,
	errors: string[],
): Measure | null {
	if (history.length > 0 && history[history.length - 1]!.value !== numbers.currentValue) {
		errors.push(`performance[${index}].currentValue must match the latest history entry.`);
		return null;
	}

	const expectedTrend = calculateTrend(history);
	if (trend !== expectedTrend) {
		errors.push(`performance[${index}].trend must be "${expectedTrend}".`);
		return null;
	}

	const expectedStatus = calculateStatus(numbers.currentValue, numbers.target, direction);
	if (status !== expectedStatus) {
		errors.push(`performance[${index}].status must be "${expectedStatus}".`);
		return null;
	}

	return {
		goalId,
		target: numbers.target,
		currentValue: numbers.currentValue,
		direction,
		trend: expectedTrend,
		status: expectedStatus,
		history,
	};
}

function validatePerformance(input: unknown, goals: readonly Goal[], errors: string[]): readonly Measure[] {
	if (!Array.isArray(input)) {
		errors.push("performance must be a list.");
		return [];
	}

	const goalIds = new Set(goals.map((goal) => goal.id));
	const seenGoalIds = new Set<string>();
	const measures: Measure[] = [];

	for (let index = 0; index < input.length; index += 1) {
		const validated = validateMeasureItem(input[index], index, goalIds, seenGoalIds, errors);
		if (validated) {
			measures.push(validated);
		}
	}

	for (const goal of goals) {
		if (!seenGoalIds.has(goal.id)) {
			errors.push(`Goal "${goal.id}" has no measure in performance.`);
		}
	}

	return measures;
}

export function validatePanel(input: unknown): ValidationResult<Panel> {
	if (!isRecord(input)) {
		return { ok: false, errors: ["Panel must be an object."] };
	}

	const errors: string[] = [];

	for (const part of PANEL_PARTS) {
		if (!(part in input) || input[part] === undefined || input[part] === null) {
			errors.push(`Panel is missing required part "${part}".`);
		}
	}

	if (errors.length > 0) {
		return { ok: false, errors };
	}

	if (!isNonEmptyText(input.mission)) {
		errors.push("mission must be non-empty text.");
	}

	const goals = validateGoals(input.goals, errors);

	if (!isStage(input.stage)) {
		errors.push(`stage must be one of: ${STAGES.join(", ")}.`);
	}

	const limitsResult = validateLimits(input.limits);
	if (!limitsResult.ok) {
		errors.push(...limitsResult.errors);
	}

	if (!isNonEmptyTextList(input.marketPosition)) {
		errors.push("marketPosition must be a list of non-empty text.");
	}

	const openWork = validateOpenWork(input.openWork, errors);
	const performance = validatePerformance(input.performance, goals, errors);

	if (errors.length > 0 || !limitsResult.ok) {
		return { ok: false, errors };
	}

	return {
		ok: true,
		value: {
			mission: input.mission as string,
			goals,
			stage: input.stage as Stage,
			limits: limitsResult.value,
			marketPosition: input.marketPosition as readonly string[],
			openWork,
			performance,
		},
	};
}

export function reorderPanelGoals(panel: Panel, orderedIds: readonly string[]): Panel {
	return {
		...panel,
		goals: reorderGoals(panel.goals, orderedIds),
	};
}

export function recordPanelMeasureValue(panel: Panel, goalId: string, value: number, date: string): Panel {
	const index = panel.performance.findIndex((measure) => measure.goalId === goalId);
	if (index === -1) {
		throw new RangeError(`No measure exists for goal "${goalId}".`);
	}

	const updated = recordMeasureValue(panel.performance[index]!, value, date);
	const nextPerformance = panel.performance.map((measure, currentIndex) =>
		currentIndex === index ? updated : measure,
	);

	return {
		...panel,
		performance: nextPerformance,
	};
}
