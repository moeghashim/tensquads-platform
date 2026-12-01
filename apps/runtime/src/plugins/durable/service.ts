// PiDurable adapter service for Cordis.
// Keeps one writer Harness per business SQLite file in a map keyed by business ID.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import { createModels } from "@earendil-works/pi-ai/models";
import {
	type FauxResponseStep,
	fauxAssistantMessage,
	fauxProvider,
	fauxToolCall,
} from "@earendil-works/pi-ai/providers/faux";
import {
	AssistantEntry,
	createRegistry,
	defineExtension,
	defineTool,
	type EntryId,
	Harness,
	type SetTimer,
	type SubmissionId,
	type TaskId,
	ToolResultEntry,
} from "@earendil-works/pi-durable";
import { openNodeSqliteStorage } from "@earendil-works/pi-durable/storage/sqlite/node";
import { obj, type Schema, str } from "@earendil-works/pi-schema";
import type { CostRecord, DecisionRecord, Panel, PanelSnapshot } from "@tensquads-platform/core";
import type { Context } from "cordis";
import {
	ControlPanelDoc,
	CostEntry,
	DecisionEntry,
	fromStoredBotResult,
	fromStoredCost,
	fromStoredDecision,
	fromStoredPanel,
	type MachuDurableTaskResult,
	MachuJobTask,
	MachuSlowToolSignal,
	type StoredPanelDoc,
	toJsonObject,
	toStoredCost,
	toStoredDecision,
} from "./definitions.js";
import type {
	CommitPanelWithDecisionInput,
	DurableDecisionEntry,
	DurableFauxResponse,
	DurableJobResult,
	DurablePluginConfig,
	DurableToolDefinition,
	MachuSignalPayload,
	MachuTaskInput,
	MachuTaskInspection,
	MachuTaskOutcome,
} from "./types.js";

const BUSINESS_ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const SCAN_LIMIT = 500;

interface BusinessStore {
	readonly businessId: string;
	readonly dbPath: string;
	readonly harness: Harness;
	readonly defaultModel?: { readonly provider: string; readonly modelId: string };
}

export interface DurableService {
	readonly dataDir: string;
	getStorePath(businessId: string): string;
	listOpenBusinesses(): readonly string[];
	registerTool(definition: DurableToolDefinition): void;
	openBusiness(businessId: string): Promise<void>;
	closeBusiness(businessId: string): Promise<void>;
	closeAll(): Promise<void>;
	readPanel(businessId: string): Promise<PanelSnapshot<Panel> | undefined>;
	readPanelAsOf(businessId: string, entryId: string): Promise<PanelSnapshot<Panel> | undefined>;
	commitPanelWithDecision(
		businessId: string,
		input: CommitPanelWithDecisionInput,
	): Promise<{ readonly entryId: string }>;
	appendDecision(businessId: string, record: DecisionRecord): Promise<{ readonly entryId: string }>;
	readDecisions(businessId: string): Promise<readonly DurableDecisionEntry[]>;
	appendCost(businessId: string, record: CostRecord): Promise<void>;
	readCosts(businessId: string): Promise<readonly CostRecord[]>;
	startMachuTask(businessId: string, input: MachuTaskInput): Promise<string>;
	signalMachuTask(
		businessId: string,
		taskId: string,
		payload: MachuSignalPayload,
	): Promise<"delivered" | "closed" | "unknown">;
	abortMachuTask(businessId: string, taskId: string): Promise<"marked" | "terminal" | "unknown">;
	getMachuTaskState(businessId: string, taskId: string): Promise<MachuTaskInspection | undefined>;
	waitForMachuTask(businessId: string, taskId: string): Promise<MachuTaskOutcome>;
	submitDurableJob(
		businessId: string,
		prompt: string,
		options?: { readonly requestId?: string },
	): Promise<{ readonly submissionId: string }>;
	resumeBusiness(businessId: string): Promise<void>;
	waitForDurableJob(businessId: string, submissionId: string): Promise<DurableJobResult>;
}

function validateBusinessId(businessId: string): string {
	const trimmed = businessId.trim();
	if (!BUSINESS_ID_PATTERN.test(trimmed)) {
		throw new Error(`Invalid business ID "${businessId}". Use letters, numbers, "-" or "_".`);
	}
	return trimmed;
}

function parseNumericId(value: string, label: string): number {
	const parsed = Number(value);
	if (!Number.isInteger(parsed) || parsed < 0) {
		throw new Error(`Invalid ${label} "${value}".`);
	}
	return parsed;
}

function toEntryId(value: string): EntryId {
	return parseNumericId(value, "entryId") as EntryId;
}

function toTaskId(value: string): TaskId<MachuDurableTaskResult> {
	return parseNumericId(value, "taskId") as TaskId<MachuDurableTaskResult>;
}

function toSubmissionId(value: string): SubmissionId {
	return parseNumericId(value, "submissionId") as SubmissionId;
}

function toPanelSnapshot(doc: Readonly<StoredPanelDoc> | undefined): PanelSnapshot<Panel> | undefined {
	if (!doc?.initialized || doc.content === null) {
		return undefined;
	}
	return {
		version: doc.version,
		content: fromStoredPanel(doc.content),
	};
}

function toFauxSteps(responses: readonly DurableFauxResponse[]): FauxResponseStep[] {
	return responses.map((step): FauxResponseStep => {
		if (step.type === "text") {
			return fauxAssistantMessage(step.text);
		}
		if (step.type === "toolCall") {
			return fauxAssistantMessage([fauxToolCall(step.toolName, step.args)], { stopReason: "toolUse" });
		}
		return async () => {
			step.onEnter?.();
			await new Promise(() => {});
			return fauxAssistantMessage("unreachable");
		};
	});
}

function buildToolParametersSchema(parameters: Readonly<Record<string, "string">>) {
	const shape: Record<string, Schema<string>> = {};
	for (const key of Object.keys(parameters)) {
		shape[key] = str();
	}
	return obj(shape);
}

function extractAnswerText(content: unknown): string | undefined {
	if (typeof content === "string") {
		return content;
	}
	if (!Array.isArray(content)) {
		return undefined;
	}
	for (const block of content) {
		if (typeof block === "object" && block !== null && "type" in block && block.type === "text" && "text" in block) {
			return String(block.text);
		}
	}
	return undefined;
}

function countInterruptedTools(items: readonly unknown[]): number {
	let count = 0;
	for (const item of items) {
		if (
			ToolResultEntry.is(item as Parameters<typeof ToolResultEntry.is>[0]) &&
			(item as { data: { diagnostics: readonly { code: string }[] } }).data.diagnostics.some(
				(diag) => diag.code === "interrupted",
			)
		) {
			count += 1;
		}
	}
	return count;
}

export function createDurableService(ctx: Context, config: DurablePluginConfig): DurableService {
	const stores = new Map<string, BusinessStore>();
	const opening = new Map<string, Promise<BusinessStore>>();
	const tools = new Map<string, DurableToolDefinition>();

	async function openStore(businessId: string): Promise<BusinessStore> {
		mkdirSync(config.dataDir, { recursive: true });
		const dbPath = join(config.dataDir, `${businessId}.sqlite`);
		const storage = await openNodeSqliteStorage(dbPath);

		const models = createModels();
		let defaultModel: { readonly provider: string; readonly modelId: string } | undefined;
		if (config.fauxResponses && config.fauxResponses.length > 0) {
			const faux = fauxProvider();
			models.setProvider(faux.provider);
			const model = faux.getModel();
			defaultModel = { provider: model.provider, modelId: model.id };
			faux.setResponses(toFauxSteps(config.fauxResponses));
		}

		const registry = createRegistry();
		const registeredTools = [...tools.values()].map((toolDef) =>
			defineTool({
				name: toolDef.name,
				description: toolDef.description,
				parameters: buildToolParametersSchema(toolDef.parameters),
				execute: async (args) => {
					const text = await toolDef.execute(args);
					return { output: [{ type: "text", text }] };
				},
			}),
		);
		registry.install(
			defineExtension({
				name: "tensquads-durable",
				tasks: [MachuJobTask],
				tools: registeredTools,
			}),
		);

		const clock = config.clock;
		const setTimer: SetTimer | undefined = clock
			? (callback, delayMs, options) => clock.setTimer(callback, delayMs, options)
			: undefined;

		const harness = await Harness.open(
			storage,
			{
				models,
				registry,
				...(clock ? { now: clock.now, setTimer } : {}),
			},
			BACKGROUND_CONTEXT,
		);

		return {
			businessId,
			dbPath,
			harness,
			...(defaultModel ? { defaultModel } : {}),
		};
	}

	async function getOrOpenStore(businessId: string): Promise<BusinessStore> {
		const validId = validateBusinessId(businessId);
		const existing = stores.get(validId);
		if (existing) {
			return existing;
		}
		const pending = opening.get(validId);
		if (pending) {
			return pending;
		}
		const openPromise = openStore(validId);
		opening.set(validId, openPromise);
		try {
			const store = await openPromise;
			stores.set(validId, store);
			return store;
		} finally {
			opening.delete(validId);
		}
	}

	async function scanRootEntries(businessId: string) {
		const store = await getOrOpenStore(businessId);
		const root = await store.harness.root(BACKGROUND_CONTEXT);
		const page = await root.commit(
			(tx) => tx.scanEntries({ conversationId: root.id, order: "ascending" }, SCAN_LIMIT),
			BACKGROUND_CONTEXT,
		);
		return page.items;
	}

	async function closeAll(): Promise<void> {
		const entries = [...stores.entries()];
		stores.clear();
		for (const [, store] of entries) {
			await store.harness.close(BACKGROUND_CONTEXT);
		}
	}

	ctx.effect(() => async () => {
		await closeAll();
	});

	return {
		dataDir: config.dataDir,

		getStorePath(businessId: string): string {
			const validId = validateBusinessId(businessId);
			return join(config.dataDir, `${validId}.sqlite`);
		},

		listOpenBusinesses(): readonly string[] {
			return [...stores.keys()];
		},

		registerTool(definition: DurableToolDefinition): void {
			tools.set(definition.name, definition);
		},

		async openBusiness(businessId: string): Promise<void> {
			await getOrOpenStore(businessId);
		},

		async closeBusiness(businessId: string): Promise<void> {
			const validId = validateBusinessId(businessId);
			const store = stores.get(validId);
			if (!store) {
				return;
			}
			stores.delete(validId);
			await store.harness.close(BACKGROUND_CONTEXT);
		},

		closeAll,

		async readPanel(businessId: string): Promise<PanelSnapshot<Panel> | undefined> {
			const store = await getOrOpenStore(businessId);
			const root = await store.harness.root(BACKGROUND_CONTEXT);
			const doc = await store.harness.snapshot(ControlPanelDoc, root.id, BACKGROUND_CONTEXT);
			return toPanelSnapshot(doc);
		},

		async readPanelAsOf(businessId: string, entryId: string): Promise<PanelSnapshot<Panel> | undefined> {
			const store = await getOrOpenStore(businessId);
			const root = await store.harness.root(BACKGROUND_CONTEXT);
			const doc = await store.harness.snapshotAsOf(ControlPanelDoc, root.id, toEntryId(entryId), BACKGROUND_CONTEXT);
			return toPanelSnapshot(doc);
		},

		async commitPanelWithDecision(
			businessId: string,
			input: CommitPanelWithDecisionInput,
		): Promise<{ readonly entryId: string }> {
			const store = await getOrOpenStore(businessId);
			const root = await store.harness.root(BACKGROUND_CONTEXT);
			const entryId = await root.commit(async (tx) => {
				const doc = await tx.doc(ControlPanelDoc, root.id);
				doc.initialized = true;
				doc.version = input.snapshot.version;
				doc.content = toJsonObject(input.snapshot.content);
				if (input.beforeDecisionHook) {
					await input.beforeDecisionHook();
				}
				const entry = await tx.appendEntry(DecisionEntry, root.id, {
					data: toStoredDecision(input.decision),
				});
				return String(entry.id);
			}, BACKGROUND_CONTEXT);
			return { entryId };
		},

		async appendDecision(businessId: string, record: DecisionRecord): Promise<{ readonly entryId: string }> {
			const store = await getOrOpenStore(businessId);
			const root = await store.harness.root(BACKGROUND_CONTEXT);
			const entryId = await root.commit(async (tx) => {
				const entry = await tx.appendEntry(DecisionEntry, root.id, { data: toStoredDecision(record) });
				return String(entry.id);
			}, BACKGROUND_CONTEXT);
			return { entryId };
		},

		async readDecisions(businessId: string): Promise<readonly DurableDecisionEntry[]> {
			const items = await scanRootEntries(businessId);
			const results: DurableDecisionEntry[] = [];
			for (const item of items) {
				if (DecisionEntry.is(item)) {
					results.push({ entryId: String(item.id), record: fromStoredDecision(item.data) });
				}
			}
			return results;
		},

		async appendCost(businessId: string, record: CostRecord): Promise<void> {
			const store = await getOrOpenStore(businessId);
			const root = await store.harness.root(BACKGROUND_CONTEXT);
			await root.commit(async (tx) => {
				await tx.appendEntry(CostEntry, root.id, { data: toStoredCost(record) });
			}, BACKGROUND_CONTEXT);
		},

		async readCosts(businessId: string): Promise<readonly CostRecord[]> {
			const items = await scanRootEntries(businessId);
			const results: CostRecord[] = [];
			for (const item of items) {
				if (CostEntry.is(item)) {
					results.push(fromStoredCost(item.data));
				}
			}
			return results;
		},

		async startMachuTask(businessId: string, input: MachuTaskInput): Promise<string> {
			const store = await getOrOpenStore(businessId);
			const root = await store.harness.root(BACKGROUND_CONTEXT);
			const taskId = await root.commit(
				(tx) =>
					tx.createTask(
						MachuJobTask,
						{
							workOrder: toJsonObject(input.workOrder),
							waitForSignal: input.waitForSignal ?? false,
							...(input.timeoutMs !== undefined ? { timeoutMs: input.timeoutMs } : {}),
						},
						{ ownership: { kind: "conversation" } },
					),
				BACKGROUND_CONTEXT,
			);
			store.harness.resume();
			return String(taskId);
		},

		async signalMachuTask(
			businessId: string,
			taskId: string,
			payload: MachuSignalPayload,
		): Promise<"delivered" | "closed" | "unknown"> {
			const store = await getOrOpenStore(businessId);
			const outcome = await store.harness.signal(
				toTaskId(taskId),
				MachuSlowToolSignal,
				"result",
				{ payload: payload.payload },
				BACKGROUND_CONTEXT,
			);
			return outcome === "delivered" || outcome === "closed" ? outcome : "unknown";
		},

		async abortMachuTask(businessId: string, taskId: string): Promise<"marked" | "terminal" | "unknown"> {
			const store = await getOrOpenStore(businessId);
			const outcome = await store.harness.abortTask(toTaskId(taskId), BACKGROUND_CONTEXT);
			return outcome === "marked" || outcome === "terminal" ? outcome : "unknown";
		},

		async getMachuTaskState(businessId: string, taskId: string): Promise<MachuTaskInspection | undefined> {
			const store = await getOrOpenStore(businessId);
			const targetId = toTaskId(taskId);
			const inspection = await store.harness.inspect(BACKGROUND_CONTEXT);
			const found = inspection.tasks.find((task) => task.record.id === targetId);
			if (!found) {
				return undefined;
			}
			return {
				taskId: String(found.record.id),
				status: found.state.kind,
			};
		},

		async waitForMachuTask(businessId: string, taskId: string): Promise<MachuTaskOutcome> {
			const store = await getOrOpenStore(businessId);
			const settled = await store.harness.waitForTask<MachuDurableTaskResult>(toTaskId(taskId), BACKGROUND_CONTEXT);
			const outcome = settled.state.outcome;
			if (outcome.status === "completed") {
				return {
					status: "completed",
					result: fromStoredBotResult(outcome.result.result),
					...(outcome.result.wakeReason !== undefined ? { wakeReason: outcome.result.wakeReason } : {}),
					...(outcome.result.signalPayload !== undefined ? { signalPayload: outcome.result.signalPayload } : {}),
				};
			}
			if (outcome.status === "aborted") {
				return { status: "aborted" };
			}
			return {
				status: "failed",
				errorMessage: outcome.error?.message ?? "task failed",
			};
		},

		async submitDurableJob(
			businessId: string,
			prompt: string,
			options?: { readonly requestId?: string },
		): Promise<{ readonly submissionId: string }> {
			const store = await getOrOpenStore(businessId);
			const root = store.defaultModel
				? await store.harness.root(BACKGROUND_CONTEXT, { agent: { model: store.defaultModel } })
				: await store.harness.root(BACKGROUND_CONTEXT);
			const submission = await root.submit(
				{
					type: "input",
					content: prompt,
					...(options?.requestId !== undefined ? { requestId: options.requestId } : {}),
				},
				BACKGROUND_CONTEXT,
			);
			return { submissionId: String(submission.id) };
		},

		async resumeBusiness(businessId: string): Promise<void> {
			const store = await getOrOpenStore(businessId);
			store.harness.resume();
		},

		async waitForDurableJob(businessId: string, submissionId: string): Promise<DurableJobResult> {
			const store = await getOrOpenStore(businessId);
			const submission = await store.harness.submission(toSubmissionId(submissionId), BACKGROUND_CONTEXT);
			if (!submission) {
				throw new Error(`Submission "${submissionId}" was not found for business "${businessId}".`);
			}
			const settled = await submission.wait(BACKGROUND_CONTEXT);
			const root = await store.harness.root(BACKGROUND_CONTEXT);

			let answerText: string | undefined;
			if (settled.status === "done" && settled.type === "input") {
				const answer = await root.commit((tx) => tx.entry(AssistantEntry, settled.answer), BACKGROUND_CONTEXT);
				answerText = extractAnswerText(answer?.model?.[0]?.content);
			}

			const items = await scanRootEntries(businessId);
			const interruptedToolCount = countInterruptedTools(items);

			return {
				status: settled.status,
				...(answerText !== undefined ? { answerText } : {}),
				interruptedToolCount,
			};
		},
	};
}
