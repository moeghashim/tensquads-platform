// Validation and limit helpers for Petra's request path.
import type { WorkOrderLimits } from "../../contract/index.js";
import type { Limits, Panel } from "../../panel/index.js";
import { PETRA_REQUEST_ANSWERS, type PetraRequestAnswer } from "./states.js";
import { type MessageComposer, type OwnerRequest, PetraRequestPathError } from "./types.js";

const VALID_ANSWERS: ReadonlySet<string> = new Set(PETRA_REQUEST_ANSWERS);

// Confirm that the final answer is one of the four allowed values. REQ-7.
export function validateRequestAnswer(answer: unknown): PetraRequestAnswer {
	if (typeof answer !== "string" || !VALID_ANSWERS.has(answer)) {
		throw new PetraRequestPathError(
			`Invalid request path answer: "${String(answer)}". Allowed answers: ${PETRA_REQUEST_ANSWERS.join(", ")}.`,
		);
	}
	return answer as PetraRequestAnswer;
}

// Confirm that a confidence value is a finite number from 0 to 1.
export function validateConfidence(value: unknown, label: string): number {
	if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
		throw new PetraRequestPathError(`Confidence for "${label}" must be a number from 0 to 1.`);
	}
	return value;
}

// Check if the requested action is in the never-allowed list. REQ-5.
export function isNeverAllowedAction(action: string | undefined, panel: Panel): boolean {
	if (!action) {
		return false;
	}
	return panel.limits.neverAllowedActions.includes(action);
}

// Check if the request needs owner approval before it starts. REQ-6.
export function needsOwnerApproval(request: OwnerRequest, panel: Panel): boolean {
	if (request.proposedPanelChange !== undefined) {
		return true;
	}
	if (!request.action) {
		return false;
	}
	return panel.limits.actionsNeedingApproval.includes(request.action);
}

// Map panel limits to the work order limit shape.
export function toWorkOrderLimits(limits: Limits): WorkOrderLimits {
	return {
		monthlyBudget: limits.monthlyBudget,
		needsApproval: [...limits.actionsNeedingApproval],
		neverAllowed: [...limits.neverAllowedActions],
	};
}

// Default plain-text message composer when no language model is injected.
export const defaultMessageComposer: MessageComposer = {
	composeDeclineMessage({ reason }) {
		return `Request declined: ${reason}`;
	},
	composeWorkStartedMessage({ botId, workOrder }) {
		return `Work started with ${botId}: ${workOrder.question}`;
	},
	composeOwnerQuestionMessage({ reason }) {
		return `Owner input needed: ${reason}`;
	},
};
