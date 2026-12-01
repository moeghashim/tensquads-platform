// Validation helpers for decision records and cost records.
import {
	type CostRecord,
	DECIDED_BY_VALUES,
	type DecidedBy,
	type DecisionRecord,
	RecordValidationError,
} from "./types.js";

const DECIDED_BY_SET: ReadonlySet<string> = new Set(DECIDED_BY_VALUES);

function assertPlainObject(value: unknown, label: string): Record<string, unknown> {
	if (typeof value !== "object" || value === null || Array.isArray(value)) {
		throw new RecordValidationError(`${label} must be an object.`);
	}
	return value as Record<string, unknown>;
}

function assertNonEmptyString(value: unknown, field: string): string {
	if (typeof value !== "string" || value.trim() === "") {
		throw new RecordValidationError(`Field "${field}" must be non-empty text.`);
	}
	return value;
}

function assertTimestamp(value: unknown, field: string): string {
	const text = assertNonEmptyString(value, field);
	if (Number.isNaN(Date.parse(text))) {
		throw new RecordValidationError(`Field "${field}" must be a valid date-time string.`);
	}
	return text;
}

function assertConfidence(value: unknown): number {
	if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
		throw new RecordValidationError('Field "confidence" must be a number from 0 to 1.');
	}
	return value;
}

function assertPanelVersion(value: unknown): number {
	if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
		throw new RecordValidationError('Field "panelVersion" must be a whole number of 1 or more.');
	}
	return value;
}

function assertCostAmount(value: unknown): number {
	if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
		throw new RecordValidationError('Field "amount" must be a finite number of 0 or more.');
	}
	return value;
}

export function isDecidedBy(value: unknown): value is DecidedBy {
	return typeof value === "string" && DECIDED_BY_SET.has(value);
}

export function createDecisionRecord(input: unknown): DecisionRecord {
	const raw = assertPlainObject(input, "Decision record");
	const question = assertNonEmptyString(raw.question, "question");
	const answer = assertNonEmptyString(raw.answer, "answer");
	const confidence = assertConfidence(raw.confidence);
	if (!isDecidedBy(raw.decidedBy)) {
		throw new RecordValidationError(`Field "decidedBy" must be one of: ${DECIDED_BY_VALUES.join(", ")}.`);
	}
	const panelVersion = assertPanelVersion(raw.panelVersion);
	const time = assertTimestamp(raw.time, "time");

	return {
		question,
		answer,
		confidence,
		decidedBy: raw.decidedBy,
		panelVersion,
		time,
	};
}

export function createCostRecord(input: unknown): CostRecord {
	const raw = assertPlainObject(input, "Cost record");
	const jobId = assertNonEmptyString(raw.jobId, "jobId");
	const bot = assertNonEmptyString(raw.bot, "bot");
	const amount = assertCostAmount(raw.amount);
	const unit = assertNonEmptyString(raw.unit, "unit");
	const time = assertTimestamp(raw.time, "time");

	return {
		jobId,
		bot,
		amount,
		unit,
		time,
	};
}
