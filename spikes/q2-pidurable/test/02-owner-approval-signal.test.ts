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
} from "@earendil-works/pi-durable";
import { openNodeSqliteStorage } from "@earendil-works/pi-durable/storage/sqlite/node";
import { bool, obj, str } from "@earendil-works/pi-schema";

const OwnerApproval = defineSignal({
	name: "owner.approval",
	version: 1,
	schema: obj({ approved: bool(), note: str() }),
});

type ApprovalResult = { approved: boolean; note: string };

const AskOwner = defineTask<{ question: string }, { phase: "ask" } | { phase: "done" }, ApprovalResult>({
	name: "spike.ask-owner",
	version: 1,
	initial: () => ({ phase: "ask" }),
	phases: {
		ask: (_task, runtime, context) =>
			runtime.commit(
				() => ({
					status: "sleeping",
					signals: [OwnerApproval.key("approval")],
					checkpoint: { phase: "done" },
				}),
				context,
			),
		done: async (_task, runtime, context) => {
			const state = await runtime.readSignal(OwnerApproval, "approval", context);
			if (state?.kind !== "value") {
				await runtime.commit(
					() => ({ status: "terminal", outcome: { status: "failed", error: { message: "missing approval" } } }),
					context,
				);
				return;
			}
			await runtime.commit(
				() => ({ status: "terminal", outcome: { status: "completed", result: state.value } }),
				context,
			);
		},
	},
	abort: (_task, runtime, context) =>
		runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context),
});

function makeRegistry() {
	const registry = createRegistry();
	registry.install(defineExtension({ name: "spike-approval", tasks: [AskOwner] }));
	return registry;
}

async function waitForSleeping(harness: Harness, taskId: string): Promise<void> {
	const deadline = Date.now() + 5_000;
	while (Date.now() < deadline) {
		const inspection = await harness.inspect(BACKGROUND_CONTEXT);
		const found = inspection.tasks.find((t) => t.record.id === taskId);
		if (found?.state.kind === "sleeping") return;
		await new Promise((r) => setTimeout(r, 15));
	}
	throw new Error(`Task ${taskId} did not reach sleeping state in time`);
}

test("Owner approval: task sleeps on signal, survives restart, and wakes with delivered value", async () => {
	const dir = mkdtempSync(join(tmpdir(), "pidurable-approval-"));
	const dbPath = join(dir, "biz.sqlite");
	const context = BACKGROUND_CONTEXT;

	try {
		const storage1 = await openNodeSqliteStorage(dbPath);
		const harness1 = await Harness.open(storage1, { models: createModels(), registry: makeRegistry() }, context);
		let taskId = "";
		try {
			const root = await harness1.root(context);
			taskId = await root.commit(
				(tx) => tx.createTask(AskOwner, { question: "Approve budget increase?" }, { ownership: { kind: "conversation", conversationId: root.id } }),
				context,
			);
			harness1.resume();
			await waitForSleeping(harness1, taskId);
			assert.equal(harness1.wake().active, false, "sleeping task must not keep harness active");
		} finally {
			await harness1.close(context);
		}

		// Reopen the same SQLite store in a fresh Harness instance (simulating restart).
		const storage2 = await openNodeSqliteStorage(dbPath);
		const harness2 = await Harness.open(storage2, { models: createModels(), registry: makeRegistry() }, context);
		try {
			const inspectionBefore = await harness2.inspect(context);
			const sleepingTask = inspectionBefore.tasks.find((t) => t.record.id === taskId);
			assert.equal(sleepingTask?.state.kind, "sleeping", "task must still be sleeping after restart");

			const delivered = await harness2.signal(
				taskId,
				OwnerApproval,
				"approval",
				{ approved: true, note: "Approved by owner" },
				context,
			);
			assert.equal(delivered, "delivered");

			const settled = await harness2.waitForTask<ApprovalResult>(taskId, context);
			assert.equal(settled.state.outcome.status, "completed");
			assert.deepEqual(settled.state.outcome.result, { approved: true, note: "Approved by owner" });

			const afterDone = await harness2.signal(
				taskId,
				OwnerApproval,
				"approval",
				{ approved: false, note: "Too late" },
				context,
			);
			assert.equal(afterDone, "closed");
		} finally {
			await harness2.close(context);
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
