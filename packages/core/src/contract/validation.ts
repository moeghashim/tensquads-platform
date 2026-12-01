// Validation functions for the contract between Petra and a bot.
import {
	BOT_STATES,
	type BotId,
	type BotQuestion,
	type BotResult,
	type BotState,
	ContractValidationError,
	type Finding,
	PETRA_ID,
	type PetraAnswer,
	type ProposedPanelChange,
	type WorkOrder,
	type WorkOrderLimits,
} from "./types.js";

function isPlainRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertOnlyKeys(record: Record<string, unknown>, allowed: readonly string[], label: string): void {
	for (const key of Object.keys(record)) {
		if (!allowed.includes(key)) {
			throw new ContractValidationError(`${label}: unexpected field "${key}".`);
		}
	}
}

function readNonEmptyString(value: unknown, label: string): string {
	if (typeof value !== "string" || value.trim() === "") {
		throw new ContractValidationError(`${label} must be non-empty text.`);
	}
	return value;
}

function readStringList(value: unknown, label: string): readonly string[] {
	if (!Array.isArray(value)) {
		throw new ContractValidationError(`${label} must be a list.`);
	}
	return value.map((item, index) => readNonEmptyString(item, `${label}[${index}]`));
}

function validateLimits(input: unknown): WorkOrderLimits {
	if (!isPlainRecord(input)) {
		throw new ContractValidationError("Work order limits must be an object.");
	}
	assertOnlyKeys(input, ["monthlyBudget", "needsApproval", "neverAllowed"], "Work order limits");
	const budget = input.monthlyBudget;
	if (typeof budget !== "number" || !Number.isFinite(budget) || budget < 0) {
		throw new ContractValidationError("monthlyBudget must be a non-negative number.");
	}
	return {
		monthlyBudget: budget,
		needsApproval: readStringList(input.needsApproval, "needsApproval"),
		neverAllowed: readStringList(input.neverAllowed, "neverAllowed"),
	};
}

// Validate a work order with all four required parts. CON-1.
export function validateWorkOrder(input: unknown): WorkOrder {
	if (!isPlainRecord(input)) {
		throw new ContractValidationError("Work order must be an object.");
	}
	assertOnlyKeys(input, ["question", "goal", "limits", "panelVersion"], "Work order");
	const panelVersion = input.panelVersion;
	if (typeof panelVersion !== "number" || !Number.isInteger(panelVersion) || panelVersion < 1) {
		throw new ContractValidationError("panelVersion must be a positive integer.");
	}
	return {
		question: readNonEmptyString(input.question, "question"),
		goal: readNonEmptyString(input.goal, "goal"),
		limits: validateLimits(input.limits),
		panelVersion,
	};
}

function validateFinding(input: unknown, index: number): Finding {
	if (!isPlainRecord(input)) {
		throw new ContractValidationError(`findings[${index}] must be an object.`);
	}
	assertOnlyKeys(input, ["text", "source"], `findings[${index}]`);
	return {
		text: readNonEmptyString(input.text, `findings[${index}].text`),
		source: readNonEmptyString(input.source, `findings[${index}].source`),
	};
}

function validateProposedPanelChange(input: unknown): ProposedPanelChange {
	if (!isPlainRecord(input)) {
		throw new ContractValidationError("proposedPanelChange must be an object.");
	}
	assertOnlyKeys(input, ["field", "summary"], "proposedPanelChange");
	return {
		field: readNonEmptyString(input.field, "proposedPanelChange.field"),
		summary: readNonEmptyString(input.summary, "proposedPanelChange.summary"),
	};
}

// Validate a bot result and refuse any other shape. CON-2.
export function validateBotResult(input: unknown): BotResult {
	if (!isPlainRecord(input)) {
		throw new ContractValidationError("Bot result must be an object.");
	}
	assertOnlyKeys(input, ["findings", "proposedPanelChange"], "Bot result");
	if (!Array.isArray(input.findings)) {
		throw new ContractValidationError("findings must be a list.");
	}
	const findings = input.findings.map((item, index) => validateFinding(item, index));
	if (input.proposedPanelChange === undefined) {
		return { findings };
	}
	return {
		findings,
		proposedPanelChange: validateProposedPanelChange(input.proposedPanelChange),
	};
}

// Validate one of the five bot states. CON-3.
export function validateBotState(input: unknown): BotState {
	if (typeof input === "string" && (BOT_STATES as readonly string[]).includes(input)) {
		return input as BotState;
	}
	throw new ContractValidationError(`Invalid bot state: ${String(input)}.`);
}

// Validate a question from a bot to Petra. CON-4.
export function validateBotQuestion(input: unknown): BotQuestion {
	if (!isPlainRecord(input)) {
		throw new ContractValidationError("Bot question must be an object.");
	}
	assertOnlyKeys(input, ["questionId", "text"], "Bot question");
	return {
		questionId: readNonEmptyString(input.questionId, "questionId"),
		text: readNonEmptyString(input.text, "text"),
	};
}

// Validate an answer from Petra to a waiting bot. CON-4.
export function validatePetraAnswer(input: unknown): PetraAnswer {
	if (!isPlainRecord(input)) {
		throw new ContractValidationError("Petra answer must be an object.");
	}
	assertOnlyKeys(input, ["questionId", "answer"], "Petra answer");
	return {
		questionId: readNonEmptyString(input.questionId, "questionId"),
		answer: readNonEmptyString(input.answer, "answer"),
	};
}

// Validate a non-Petra bot identifier. CON-5.
export function validateBotId(input: unknown): BotId {
	const id = readNonEmptyString(input, "botId");
	if (id === PETRA_ID) {
		throw new ContractValidationError("Bot ID must not be petra.");
	}
	return id;
}

// Validate that a message connects Petra and a bot, never two bots. CON-5.
export function validateMessageRoute(from: unknown, to: unknown): { readonly from: string; readonly to: string } {
	const sender = readNonEmptyString(from, "from");
	const receiver = readNonEmptyString(to, "to");
	if (sender === receiver) {
		throw new ContractValidationError("Sender and receiver must be different.");
	}
	if (sender !== PETRA_ID && receiver !== PETRA_ID) {
		throw new ContractValidationError("Bots cannot send messages to each other.");
	}
	return { from: sender, to: receiver };
}
