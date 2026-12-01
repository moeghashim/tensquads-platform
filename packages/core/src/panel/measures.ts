// Plain code calculations for performance measures.
import type { Measure, MeasureEntry, MeasureStatus, MeasureTrend } from "./types.js";

// Version 1 status thresholds compare current value with target only.
// Owner confirmation is needed for these default ratios.
export const STATUS_ON_TRACK_RATIO = 1;
export const STATUS_AT_RISK_RATIO = 0.8;

function isValidDateString(value: unknown): value is string {
	return typeof value === "string" && value.trim().length > 0 && !Number.isNaN(Date.parse(value));
}

function assertFiniteNumber(value: number, name: string): void {
	if (typeof value !== "number" || !Number.isFinite(value)) {
		throw new RangeError(`${name} must be a finite number.`);
	}
}

export function calculateStatus(currentValue: number, target: number): MeasureStatus {
	assertFiniteNumber(currentValue, "currentValue");
	assertFiniteNumber(target, "target");

	if (target < 0) {
		throw new RangeError("target must be zero or more.");
	}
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

export function createMeasure(goalId: string, target: number, currentValue: number, date: string): Measure {
	if (typeof goalId !== "string" || goalId.trim().length === 0) {
		throw new RangeError("goalId must be non-empty text.");
	}
	assertFiniteNumber(target, "target");
	assertFiniteNumber(currentValue, "currentValue");
	if (!isValidDateString(date)) {
		throw new RangeError("date must be a valid date string.");
	}

	const history: readonly MeasureEntry[] = [{ value: currentValue, date }];
	return {
		goalId,
		target,
		currentValue,
		trend: calculateTrend(history),
		status: calculateStatus(currentValue, target),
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
		status: calculateStatus(value, measure.target),
		history,
	};
}
