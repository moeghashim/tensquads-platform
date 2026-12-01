// In-memory message router for the contract between Petra and a bot.
import {
	type BotId,
	type BotQuestion,
	type BotResult,
	type BotState,
	type ContractMessage,
	ContractValidationError,
	PETRA_ID,
	type PetraAnswer,
	type WorkOrder,
} from "./types.js";
import {
	validateBotId,
	validateBotQuestion,
	validateBotResult,
	validateBotState,
	validateMessageRoute,
	validatePetraAnswer,
	validateWorkOrder,
} from "./validation.js";

interface BotSession {
	state: BotState;
	pendingQuestionId: string | null;
}

// Routes messages between Petra and bots and enforces waiting and routing rules.
export class ContractRouter {
	readonly #sessions = new Map<BotId, BotSession>();
	readonly #messages: ContractMessage[] = [];

	getBotState(botId: BotId): BotState | undefined {
		return this.#sessions.get(botId)?.state;
	}

	getMessages(): readonly ContractMessage[] {
		return [...this.#messages];
	}

	// Send a validated work order from Petra to a bot. CON-1, CON-5.
	sendWorkOrder(botId: BotId, order: unknown): WorkOrder {
		const validBot = validateBotId(botId);
		const validOrder = validateWorkOrder(order);
		this.#sessions.set(validBot, { state: "started", pendingQuestionId: null });
		this.#messages.push({ from: PETRA_ID, to: validBot, kind: "work_order", payload: validOrder });
		return validOrder;
	}

	// Move a started bot into working. CON-3.
	startWork(botId: BotId): void {
		const session = this.#requireSession(botId);
		if (session.state !== "started") {
			throw new ContractValidationError(`Bot "${botId}" must be started before working.`);
		}
		session.state = "working";
		this.#messages.push({ from: botId, to: PETRA_ID, kind: "state", payload: "working" });
	}

	// Send a question from a working bot to Petra and enter waiting. CON-4, CON-5.
	askPetra(botId: BotId, question: unknown): BotQuestion {
		const session = this.#requireSession(botId);
		if (session.state !== "working" || session.pendingQuestionId !== null) {
			throw new ContractValidationError(`Bot "${botId}" must be working with no pending question.`);
		}
		const validQuestion = validateBotQuestion(question);
		session.state = "waiting";
		session.pendingQuestionId = validQuestion.questionId;
		this.#messages.push({ from: botId, to: PETRA_ID, kind: "question", payload: validQuestion });
		return validQuestion;
	}

	// Deliver Petra's answer to a waiting bot so it can continue. CON-4, CON-5.
	answerBot(botId: BotId, answer: unknown): PetraAnswer {
		const session = this.#requireSession(botId);
		if (session.state !== "waiting" || session.pendingQuestionId === null) {
			throw new ContractValidationError(`Bot "${botId}" is not waiting for an answer.`);
		}
		const validAnswer = validatePetraAnswer(answer);
		if (validAnswer.questionId !== session.pendingQuestionId) {
			throw new ContractValidationError(
				`Answer questionId "${validAnswer.questionId}" does not match pending question.`,
			);
		}
		session.pendingQuestionId = null;
		session.state = "working";
		this.#messages.push({ from: PETRA_ID, to: botId, kind: "answer", payload: validAnswer });
		return validAnswer;
	}

	// Confirm a bot is allowed to continue work. Refuses while waiting. CON-4.
	continueWork(botId: BotId): void {
		const session = this.#requireSession(botId);
		if (session.state === "waiting" || session.pendingQuestionId !== null) {
			throw new ContractValidationError(`Bot "${botId}" cannot continue before Petra answers.`);
		}
		if (session.state !== "working") {
			throw new ContractValidationError(`Bot "${botId}" must be working to continue.`);
		}
	}

	// Submit a validated result from a working bot to Petra. CON-2, CON-4, CON-5.
	submitResult(botId: BotId, result: unknown): BotResult {
		this.continueWork(botId);
		const validResult = validateBotResult(result);
		const session = this.#requireSession(botId);
		session.state = "done";
		this.#messages.push({ from: botId, to: PETRA_ID, kind: "result", payload: validResult });
		return validResult;
	}

	// Mark a started or working bot as failed. Refuses while waiting. CON-3, CON-4.
	failWork(botId: BotId): void {
		const session = this.#requireSession(botId);
		if (session.state === "waiting" || session.pendingQuestionId !== null) {
			throw new ContractValidationError(`Bot "${botId}" cannot fail while waiting for an answer.`);
		}
		if (session.state !== "started" && session.state !== "working") {
			throw new ContractValidationError(`Bot "${botId}" is already finished.`);
		}
		session.state = "failed";
		this.#messages.push({ from: botId, to: PETRA_ID, kind: "state", payload: "failed" });
	}

	// Route an untrusted message and refuse any bot-to-bot route. CON-5.
	route(message: unknown): ContractMessage {
		if (typeof message !== "object" || message === null || Array.isArray(message)) {
			throw new ContractValidationError("Message must be an object.");
		}
		const record = message as Record<string, unknown>;
		const { from, to } = validateMessageRoute(record.from, record.to);
		if (from === PETRA_ID) {
			return this.#routeFromPetra(to, record.kind, record.payload);
		}
		return this.#routeFromBot(from, record.kind, record.payload);
	}

	#routeFromPetra(botId: BotId, kind: unknown, payload: unknown): ContractMessage {
		if (kind === "work_order") {
			const validOrder = this.sendWorkOrder(botId, payload);
			return { from: PETRA_ID, to: botId, kind: "work_order", payload: validOrder };
		}
		if (kind === "answer") {
			const validAnswer = this.answerBot(botId, payload);
			return { from: PETRA_ID, to: botId, kind: "answer", payload: validAnswer };
		}
		throw new ContractValidationError(`Unsupported Petra message kind: ${String(kind)}.`);
	}

	#routeFromBot(botId: BotId, kind: unknown, payload: unknown): ContractMessage {
		if (kind === "question") {
			const validQuestion = this.askPetra(botId, payload);
			return { from: botId, to: PETRA_ID, kind: "question", payload: validQuestion };
		}
		if (kind === "result") {
			const validResult = this.submitResult(botId, payload);
			return { from: botId, to: PETRA_ID, kind: "result", payload: validResult };
		}
		if (kind === "state") {
			const validState = validateBotState(payload);
			if (validState === "working") {
				this.startWork(botId);
				return { from: botId, to: PETRA_ID, kind: "state", payload: "working" };
			}
			if (validState === "failed") {
				this.failWork(botId);
				return { from: botId, to: PETRA_ID, kind: "state", payload: "failed" };
			}
			throw new ContractValidationError(`State "${validState}" cannot be routed directly.`);
		}
		throw new ContractValidationError(`Unsupported bot message kind: ${String(kind)}.`);
	}

	#requireSession(botId: BotId): BotSession {
		const session = this.#sessions.get(botId);
		if (!session) {
			throw new ContractValidationError(`Unknown bot session: "${botId}".`);
		}
		return session;
	}
}
