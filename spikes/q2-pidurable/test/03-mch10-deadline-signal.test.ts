import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import { createModels } from "@earendil-works/pi-ai/models";
import {
	createRegistry,
	defineExtension,
	defineSignal,
	defineTask,
	Harness,
	type SetTimer,
} from "@earendil-works/pi-durable";
import { openNodeSqliteStorage } from "@earendil-works/pi-durable/storage/sqlite/node";
import { obj, str } from "@earendil-works/pi-schema";

class FakeClock {
	#now: number;
	#nextId = 1;
	#timers = new Map<number, { at: number; cb: () => void }>();

	constructor(startMs = 1_700_000_000_000) {
		this.#now = startMs;
	}

	now = (): number => this.#now;

	setTimer: SetTimer = (callback, delayMs, options) => {
		if (options.background) return undefined;
		const id = this.#nextId++;
		this.#timers.set(id, { at: this.#now + Math.max(0, delayMs), cb: callback });
		return () => {
			this.#timers.delete(id);
		};
	};

	advance(ms: number): void {
		this.#now += ms;
		while (true) {
			let earliest: [number, { at: number; cb: () => void }] | undefined;
			for (const entry of this.#timers.entries()) {
				if (entry[1].at <= this.#now && (!earliest || entry[1].at < earliest[1].at)) {
					earliest = entry;
				}
			}
			if (!earliest) break;
			this.#timers.delete(earliest[0]);
			earliest[1].cb();
		}
	}
}

const SlowToolResult = defineSignal({
	name: "machu.slow-tool",
	version: 1,
	schema: obj({ payload: str() }),
});

type WaitResult = { payload: string; wakeReason: string | undefined };

const WaitWithDeadline = defineTask<{ timeoutMs: number }, { phase: "wait" } | { phase: "handle" }, WaitResult>({
	name: "spike.wait-with-deadline",
	version: 1,
	initial: () => ({ phase: "wait" }),
	phases: {
		wait: (task, runtime, context) =>
			runtime.commit(
				() => ({
					status: "sleeping",
					signals: [SlowToolResult.key("result")],
					until: runtime.now() + task.input.timeoutMs,
					checkpoint: { phase: "handle" },
				}),
				context,
			),
		handle: async (task, runtime, context) => {
			const state = await runtime.readSignal(SlowToolResult, "result", context);
			if (state?.kind === "value") {
				await runtime.commit(
					() => ({
						status: "terminal",
						outcome: {
							status: "completed",
							result: { payload: state.value.payload, wakeReason: task.state.wake?.reason },
						},
					}),
					context,
				);
				return;
			}
			await runtime.commit(
				() => ({
					status: "terminal",
					outcome: {
						status: "failed",
						error: { message: `deadline expired (${task.state.wake?.reason ?? "unknown"})` },
					},
				}),
				context,
			);
		},
	},
	abort: (_task, runtime, context) =>
		runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context),
});

function makeRegistry() {
	const registry = createRegistry();
	registry.install(defineExtension({ name: "spike-mch10", tasks: [WaitWithDeadline] }));
	return registry;
}

async function waitForSleeping(harness: Harness, taskId: string): Promise<void> {
	const deadline = Date.now() + 5_000;
	while (Date.now() < deadline) {
		const inspection = await harness.inspect(BACKGROUND_CONTEXT);
		if (inspection.tasks.find((t) => t.record.id === taskId)?.state.kind === "sleeping") return;
		await new Promise((r) => setTimeout(r, 10));
	}
	throw new Error(`Task ${taskId} did not reach sleeping state`);
}

test("MCH-10: sleeping task with deadline wakes on signal before deadline", async () => {
	const dir = mkdtempSync(join(tmpdir(), "pidurable-mch10-sig-"));
	const clock = new FakeClock();
	const context = BACKGROUND_CONTEXT;

	try {
		const storage = await openNodeSqliteStorage(join(dir, "biz.sqlite"));
		const harness = await Harness.open(
			storage,
			{ models: createModels(), registry: makeRegistry(), now: clock.now, setTimer: clock.setTimer },
			context,
		);
		try {
			const root = await harness.root(context);
			const taskId = await root.commit(
				(tx) =>
					tx.createTask(
						WaitWithDeadline,
						{ timeoutMs: 60_000 },
						{ ownership: { kind: "conversation", conversationId: root.id } },
					),
				context,
			);
			harness.resume();
			await waitForSleeping(harness, taskId);

			clock.advance(10_000);
			const res = await harness.signal(taskId, SlowToolResult, "result", { payload: "reviews-ready" }, context);
			assert.equal(res, "delivered");

			const settled = await harness.waitForTask<WaitResult>(taskId, context);
			assert.equal(settled.state.outcome.status, "completed");
			assert.deepEqual(settled.state.outcome.result, { payload: "reviews-ready", wakeReason: "signal" });
		} finally {
			await harness.close(context);
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("MCH-10: sleeping task with deadline fails at deadline via injected clock when no signal arrives", async () => {
	const dir = mkdtempSync(join(tmpdir(), "pidurable-mch10-exp-"));
	const clock = new FakeClock();
	const context = BACKGROUND_CONTEXT;

	try {
		const storage = await openNodeSqliteStorage(join(dir, "biz.sqlite"));
		const harness = await Harness.open(
			storage,
			{ models: createModels(), registry: makeRegistry(), now: clock.now, setTimer: clock.setTimer },
			context,
		);
		try {
			const root = await harness.root(context);
			const taskId = await root.commit(
				(tx) =>
					tx.createTask(
						WaitWithDeadline,
						{ timeoutMs: 60_000 },
						{ ownership: { kind: "conversation", conversationId: root.id } },
					),
				context,
			);
			harness.resume();
			await waitForSleeping(harness, taskId);
			assert.equal(harness.wake().at, clock.now() + 60_000);

			clock.advance(59_999);
			const stillSleeping = (await harness.inspect(context)).tasks.find((t) => t.record.id === taskId);
			assert.equal(stillSleeping?.state.kind, "sleeping", "must not wake before deadline");

			clock.advance(1);
			const settled = await harness.waitForTask<WaitResult>(taskId, context);
			assert.equal(settled.state.outcome.status, "failed");
			assert.equal(settled.state.outcome.error.message, "deadline expired (expired)");

			const late = await harness.signal(taskId, SlowToolResult, "result", { payload: "too-late" }, context);
			assert.equal(late, "closed");
		} finally {
			await harness.close(context);
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
