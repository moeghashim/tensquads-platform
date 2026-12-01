// Plain code calculations for performance measures.
import {
	MEASURE_DIRECTIONS,
	type Measure,
	type MeasureDirection,
	type MeasureEntry,
	type MeasureStatus,
	type MeasureTrend,
} from "./types.js";

// Version 1 status thresholds compare current value with target only.
// The owner confirmed these ratios on 1 December 2026.
export const STATUS_ON_TRACK_RATIO = 1;
export const STATUS_AT_RISK_RATIO = 0.8;
export const DEFAULT_MEASURE_DIRECTION: MeasureDirection = "higher-is-better";

function isValidDateString(value: unknown): value is string {
	return typeof value === "string" && value.trim().length > 0 && !Number.isNaN(Date.parse(value));
}

function assertFiniteNumber(value: number, name: string): void {
	if (typeof value !== "number" || !Number.isFinite(value)) {
		throw new RangeError(`${name} must be a finite number.`);
	}
}

export function isMeasureDirection(value: unknown): value is MeasureDirection {
	return typeof value === "string" && (MEASURE_DIRECTIONS as readonly string[]).includes(value);
}

function assertMeasureDirection(value: MeasureDirection): void {
	if (!isMeasureDirection(value)) {
		throw new RangeError("direction must be higher-is-better or lower-is-better.");
	}
}

function calculateLowerIsBetterStatus(currentValue: number, target: number): MeasureStatus {
	if (target === 0) {
		// Zero or less meets a zero target.
		// Any value above zero is off track because no band exists above zero.
		return currentValue <= 0 ? "on track" : "off track";
	}
	if (currentValue <= target) {
		return "on track";
	}
	if (currentValue <= target / STATUS_AT_RISK_RATIO) {
		return "at risk";
	}
	return "off track";
}

function calculateHigherIsBetterStatus(currentValue: number, target: number): MeasureStatus {
	if (target === 0) {
		return currentValue >= 0 ? "on track" : "off track";
	}

	const ratio = currentValue / target;
	if (ratio >= STATUS_ON_TRACK_RATIO) {
		return "on track";
	}
	if (ratio >= STATUS_AT_RISK_RATIO) {
		return "at risk";
	}
	return "off track";
}

export function calculateStatus(
	currentValue: number,
	target: number,
	direction: MeasureDirection = DEFAULT_MEASURE_DIRECTION,
): MeasureStatus {
	assertFiniteNumber(currentValue, "currentValue");
	assertFiniteNumber(target, "target");
	assertMeasureDirection(direction);

	if (target < 0) {
		throw new RangeError("target must be zero or more.");
	}

	if (direction === "lower-is-better") {
		return calculateLowerIsBetterStatus(currentValue, target);
	}
	return calculateHigherIsBetterStatus(currentValue, target);
}

export function calculateTrend(history: readonly MeasureEntry[]): MeasureTrend {
	if (history.length < 2) {
		return "flat";
	}

	const previous = history[history.length - 2]!;
	const latest = history[history.length - 1]!;

	if (latest.value > previous.value) {
		return "up";
	}
	if (latest.value < previous.value) {
		return "down";
	}
	return "flat";
}

// Returns true when the raw trend moves toward the goal direction.
// A flat trend returns false because the value did not change.
export function isTrendFavourable(
	trend: MeasureTrend,
	direction: MeasureDirection = DEFAULT_MEASURE_DIRECTION,
): boolean {
	assertMeasureDirection(direction);
	if (trend === "up") {
		return direction === "higher-is-better";
	}
	if (trend === "down") {
		return direction === "lower-is-better";
	}
	return false;
}

export function createMeasure(
	goalId: string,
	target: number,
	currentValue: number,
	date: string,
	direction: MeasureDirection = DEFAULT_MEASURE_DIRECTION,
): Measure {
	if (typeof goalId !== "string" || goalId.trim().length === 0) {
		throw new RangeError("goalId must be non-empty text.");
	}
	assertFiniteNumber(target, "target");
	assertFiniteNumber(currentValue, "currentValue");
	assertMeasureDirection(direction);
	if (!isValidDateString(date)) {
		throw new RangeError("date must be a valid date string.");
	}

	const history: readonly MeasureEntry[] = [{ value: currentValue, date }];
	return {
		goalId,
		target,
		currentValue,
		direction,
		trend: calculateTrend(history),
		status: calculateStatus(currentValue, target, direction),
		history,
	};
}

export function recordMeasureValue(measure: Measure, value: number, date: string): Measure {
	assertFiniteNumber(value, "value");
	if (!isValidDateString(date)) {
		throw new RangeError("date must be a valid date string.");
	}

	const history: readonly MeasureEntry[] = [...measure.history, { value, date }];
	return {
		...measure,
		currentValue: value,
		trend: calculateTrend(history),
		status: calculateStatus(value, measure.target, measure.direction),
		history,
	};
}
