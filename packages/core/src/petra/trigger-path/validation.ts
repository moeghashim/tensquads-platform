// Validation and message helpers for Petra trigger path.
import type { Panel } from "../../panel/index.js";
import {
	OWNER_MESSAGE_LEVELS,
	type OwnerMessageLevel,
	PETRA_TRIGGER_ANSWERS,
	type PetraTriggerAnswer,
	RESEARCH_PROPOSED_ACTION,
	UNKNOWN_PERFORMANCE_CAUSE,
} from "./states.js";
import {
	type PerformanceMessageParts,
	PetraTriggerPathError,
	type TriggerMessageComposer,
	type TriggerOwnerMessage,
	type WeeklySummaryMessage,
} from "./types.js";

const VALID_TRIGGER_ANSWERS: ReadonlySet<string> = new Set(PETRA_TRIGGER_ANSWERS);
const VALID_MESSAGE_LEVELS: ReadonlySet<string> = new Set(OWNER_MESSAGE_LEVELS);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireNonEmptyText(value: unknown, label: string): string {
	if (typeof value !== "string" || value.trim() === "") {
		throw new PetraTriggerPathError(`${label} must be non-empty text.`);
	}
	return value.trim();
}

// Confirm that the final answer is one of the four allowed values. TRG-4.
export function validateTriggerAnswer(answer: unknown): PetraTriggerAnswer {
	if (typeof answer !== "string" || !VALID_TRIGGER_ANSWERS.has(answer)) {
		throw new PetraTriggerPathError(
			`Invalid trigger path answer: "${String(answer)}". Allowed answers: ${PETRA_TRIGGER_ANSWERS.join(", ")}.`,
		);
	}
	return answer as PetraTriggerAnswer;
}

// Confirm that a message level is one of the four allowed levels. TRG-5.
export function validateOwnerMessageLevel(level: unknown): OwnerMessageLevel {
	if (typeof level !== "string" || !VALID_MESSAGE_LEVELS.has(level)) {
		throw new PetraTriggerPathError(
			`Invalid owner message level: "${String(level)}". Allowed levels: ${OWNER_MESSAGE_LEVELS.join(", ")}.`,
		);
	}
	return level as OwnerMessageLevel;
}

// Confirm that a performance message holds number, probable cause and proposed action. TRG-6.
export function validatePerformanceMessage(input: unknown): PerformanceMessageParts {
	if (!isPlainRecord(input)) {
		throw new PetraTriggerPathError("Performance message must be an object.");
	}
	const value = input.number;
	if (typeof value !== "number" || !Number.isFinite(value)) {
		throw new PetraTriggerPathError("Performance message must include a finite number.");
	}
	const probableCause = requireNonEmptyText(input.probableCause, "probableCause");
	const proposedAction = requireNonEmptyText(input.proposedAction, "proposedAction");
	const causeStated = typeof input.causeStated === "boolean" ? input.causeStated : true;

	return {
		number: value,
		probableCause,
		proposedAction,
		causeStated,
	};
}

// Find a known cause on the control panel, if one exists. TRG-7.
export function findPerformanceCauseOnPanel(panel: Panel): string | undefined {
	for (const entry of panel.marketPosition) {
		const trimmed = entry.trim();
		if (trimmed.length > 0) {
			return trimmed;
		}
	}
	return undefined;
}

// Build performance message parts while enforcing TRG-6 and TRG-7.
export function buildPerformanceMessageParts(input: {
	readonly value: number;
	readonly panelCause: string | undefined;
	readonly proposedAction: string | undefined;
}): PerformanceMessageParts {
	if (input.panelCause === undefined || input.panelCause.trim() === "") {
		return validatePerformanceMessage({
			number: input.value,
			probableCause: UNKNOWN_PERFORMANCE_CAUSE,
			proposedAction: RESEARCH_PROPOSED_ACTION,
			causeStated: false,
		});
	}

	return validatePerformanceMessage({
		number: input.value,
		probableCause: input.panelCause,
		proposedAction: input.proposedAction,
		causeStated: true,
	});
}

// Group record-only items into one weekly summary message. TRG-5.
export function buildWeeklySummary(messages: readonly TriggerOwnerMessage[]): WeeklySummaryMessage {
	const recordItems: TriggerOwnerMessage[] = [];
	for (const message of messages) {
		validateOwnerMessageLevel(message.level);
		if (message.level === "record only") {
			recordItems.push(message);
		}
	}

	const text =
		recordItems.length === 0
			? "Weekly summary: no recorded items."
			: `Weekly summary (${recordItems.length} item(s)): ${recordItems.map((item) => item.text).join(" | ")}`;

	return {
		level: "weekly summary",
		items: recordItems,
		text,
	};
}

// Default plain-text message composer when no language model is injected.
export const defaultTriggerMessageComposer: TriggerMessageComposer = {
	composePanelProposalMessage({ summary }) {
		return `Panel update needs your decision: ${summary}`;
	},
	composeTellNowMessage({ summary, performance }) {
		if (performance) {
			return `Number: ${performance.number}. Probable cause: ${performance.probableCause}. Proposed action: ${performance.proposedAction}.`;
		}
		return summary;
	},
	composeRecordOnlyMessage({ summary }) {
		return `Recorded: ${summary}`;
	},
	composeWorkStartedMessage({ botId, workOrder }) {
		return `Started new work with ${botId}: ${workOrder.question}`;
	},
};
