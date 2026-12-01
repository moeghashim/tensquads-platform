import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import { createModels } from "@earendil-works/pi-ai/models";
import { fauxAssistantMessage, fauxProvider, fauxToolCall } from "@earendil-works/pi-ai/providers/faux";
import {
	createRegistry,
	defineExtension,
	defineSignal,
	defineTask,
	defineTool,
	Harness,
	type TaskId,
} from "@earendil-works/pi-durable";
import { openNodeSqliteStorage } from "@earendil-works/pi-durable/storage/sqlite/node";
import { obj, str } from "@earendil-works/pi-schema";

const NeverSignal = defineSignal({
	name: "spike.never",
	version: 1,
	schema: obj({ ok: str() }),
});

test("MCH-9: root.abort() stops a running job and the child task it owns", async () => {
	const dir = mkdtempSync(join(tmpdir(), "pidurable-mch9-conv-"));
	const context = BACKGROUND_CONTEXT;

	try {
		const abortedEvents: string[] = [];
		let childTaskId: TaskId<string> | undefined;

		const ChildWork = defineTask<{ label: string }, { phase: "wait" } | { phase: "done" }, string>({
			name: "spike.child-work",
			version: 1,
			initial: () => ({ phase: "wait" }),
			phases: {
				wait: (_task, runtime, ctx) =>
					runtime.commit(
						() => ({
							status: "sleeping",
							signals: [NeverSignal.key("go")],
							checkpoint: { phase: "done" },
						}),
						ctx,
					),
				done: (_task, runtime, ctx) =>
					runtime.commit(() => ({ status: "terminal", outcome: { status: "completed", result: "done" } }), ctx),
			},
			abort: (task, runtime, ctx) => {
				abortedEvents.push(`child:${task.input.label}`);
				return runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), ctx);
			},
		});

		const slowResearch = defineTool({
			name: "slow_research",
			description: "Spawn an owned child task and park waiting on it.",
			parameters: obj({ query: str() }),
			execute: async (args, api, ctx) => {
				if (api.wake !== undefined) {
					return { output: [{ type: "text", text: "finished" }] };
				}
				childTaskId = await api.createTask(
					ChildWork,
					{ label: args.query },
					{ ownership: { kind: "task", taskId: api.taskId }, key: "sub" },
					ctx,
				);
				return { kind: "wait", on: [childTaskId], policy: "allSettled" };
			},
			cancel: async () => {
				abortedEvents.push("tool:cancel");
			},
		});

		const faux = fauxProvider();
		const models = createModels();
		models.setProvider(faux.provider);
		const model = faux.getModel();
		faux.setResponses([
			fauxAssistantMessage([fauxToolCall("slow_research", { query: "maps-reviews" })], { stopReason: "toolUse" }),
		]);

		const registry = createRegistry();
		registry.install(defineExtension({ name: "spike-mch9", tools: [slowResearch], tasks: [ChildWork] }));

		const storage = await openNodeSqliteStorage(join(dir, "biz.sqlite"));
		const harness = await Harness.open(storage, { models, registry }, context);
		try {
			const root = await harness.root(context, {
				agent: { model: { provider: model.provider, modelId: model.id } },
			});
			const sub = await root.submit({ type: "input", content: "Start research" }, context);

			// Wait until the owned child task is created and sleeping.
			const deadline = Date.now() + 5_000;
			while (Date.now() < deadline) {
				if (childTaskId) {
					const inspection = await harness.inspect(context);
					if (inspection.tasks.find((t) => t.record.id === childTaskId)?.state.kind === "sleeping") break;
				}
				await new Promise((r) => setTimeout(r, 15));
			}
			assert.ok(childTaskId, "child task must have been created");

			await root.abort(context);

			const settledSub = await sub.wait(context);
			assert.equal(settledSub.status, "unanswered");
			assert.equal(settledSub.reason, "aborted");

			const settledChild = await harness.waitForTask(childTaskId, context);
			assert.equal(settledChild.state.outcome.status, "aborted");
			assert.ok(abortedEvents.includes("child:maps-reviews"), "child abort handler must run");
			assert.equal((await harness.inspect(context)).tasks.length, 0, "no live tasks may remain after abort");
		} finally {
			await harness.close(context);
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("MCH-9: harness.abortTask() aborts owned child tasks bottom-up before parent abort runs", async () => {
	const dir = mkdtempSync(join(tmpdir(), "pidurable-mch9-tree-"));
	const context = BACKGROUND_CONTEXT;

	try {
		const abortOrder: string[] = [];

		const Leaf = defineTask<{ name: string }, { phase: "wait" } | { phase: "done" }, null>({
			name: "spike.leaf",
			version: 1,
			initial: () => ({ phase: "wait" }),
			phases: {
				wait: (_task, runtime, ctx) =>
					runtime.commit(
						() => ({ status: "sleeping", signals: [NeverSignal.key("go")], checkpoint: { phase: "done" } }),
						ctx,
					),
				done: (_task, runtime, ctx) =>
					runtime.commit(() => ({ status: "terminal", outcome: { status: "completed", result: null } }), ctx),
			},
			abort: (task, runtime, ctx) => {
				abortOrder.push(task.input.name);
				return runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), ctx);
			},
		});

		const Parent = defineTask<null, { phase: "spawn" } | { phase: "done" }, null>({
			name: "spike.parent",
			version: 1,
			initial: () => ({ phase: "spawn" }),
			phases: {
				spawn: (task, runtime, ctx) =>
					runtime.commit(async (tx) => {
						const c1 = await tx.createTask(Leaf, { name: "leaf-1" }, { ownership: { kind: "task", taskId: task.id } });
						const c2 = await tx.createTask(Leaf, { name: "leaf-2" }, { ownership: { kind: "task", taskId: task.id } });
						return { status: "waiting", on: [c1, c2], policy: "allSettled", checkpoint: { phase: "done" } };
					}, ctx),
				done: (_task, runtime, ctx) =>
					runtime.commit(() => ({ status: "terminal", outcome: { status: "completed", result: null } }), ctx),
			},
			abort: (_task, runtime, ctx) => {
				abortOrder.push("parent");
				return runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), ctx);
			},
		});

		const registry = createRegistry();
		registry.install(defineExtension({ name: "spike-mch9-tree", tasks: [Leaf, Parent] }));

		const storage = await openNodeSqliteStorage(join(dir, "biz.sqlite"));
		const harness = await Harness.open(storage, { models: createModels(), registry }, context);
		try {
			const root = await harness.root(context);
			const parentId = await root.commit(
				(tx) => tx.createTask(Parent, null, { ownership: { kind: "conversation", conversationId: root.id } }),
				context,
			);
			harness.resume();

			const deadline = Date.now() + 5_000;
			while (Date.now() < deadline) {
				const tasks = (await harness.inspect(context)).tasks;
				const sleepingLeaves = tasks.filter((t) => t.record.kind === "spike.leaf" && t.state.kind === "sleeping");
				if (sleepingLeaves.length === 2) break;
				await new Promise((r) => setTimeout(r, 15));
			}

			const mark = await harness.abortTask(parentId, context);
			assert.equal(mark, "marked");

			const settled = await harness.waitForTask(parentId, context);
			assert.equal(settled.state.outcome.status, "aborted");
			assert.equal(abortOrder.length, 3);
			assert.equal(abortOrder[2], "parent", "parent abort handler must run after its owned children abort");
			assert.deepEqual(abortOrder.slice(0, 2).sort(), ["leaf-1", "leaf-2"]);
		} finally {
			await harness.close(context);
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
