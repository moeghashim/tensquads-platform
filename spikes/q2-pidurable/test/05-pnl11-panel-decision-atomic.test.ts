import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import { createModels } from "@earendil-works/pi-ai/models";
import { createRegistry, defineDoc, defineEntry, Harness } from "@earendil-works/pi-durable";
import { openNodeSqliteStorage } from "@earendil-works/pi-durable/storage/sqlite/node";

type ControlPanel = {
	version: number;
	budgetCap: number;
	rules: string[];
};

const ControlPanelDoc = defineDoc<ControlPanel>({
	kind: "squad.control-panel",
	version: 1,
	scope: "conversation",
	history: "rewindable",
	fork: "asOf",
	initial: () => ({ version: 0, budgetCap: 0, rules: [] }),
	checkpointWhen: () => false,
});

const DecisionEntry = defineEntry<{ decisionId: string; choice: string; panelVersion: number }>("squad.decision");

const here = dirname(fileURLToPath(import.meta.url));
const workerScript = resolve(here, "helpers/pnl11-worker.ts");

function runWorkerUntilKill(dbPath: string): Promise<void> {
	return new Promise((resolvePromise, reject) => {
		const child = spawn(process.execPath, [workerScript, dbPath], { stdio: ["ignore", "pipe", "pipe"] });
		let stdout = "";
		let stderr = "";
		let killed = false;
		child.stdout.on("data", (chunk: Buffer) => {
			stdout += chunk.toString("utf8");
			if (stdout.includes("READY_TO_KILL") && !killed) {
				killed = true;
				child.kill("SIGKILL");
			}
		});
		child.stderr.on("data", (chunk: Buffer) => {
			stderr += chunk.toString("utf8");
		});
		child.on("error", reject);
		child.on("close", (_code, signal) => {
			if (!killed || signal !== "SIGKILL") {
				reject(new Error(`Worker exited unexpectedly (signal=${signal}): ${stderr || stdout}`));
				return;
			}
			resolvePromise();
		});
	});
}

test("PNL-11 / Decision 20: rewindable panel versions and decisions save atomically in one store", async () => {
	const dir = mkdtempSync(join(tmpdir(), "pidurable-pnl11-hist-"));
	const dbPath = join(dir, "biz.sqlite");
	const context = BACKGROUND_CONTEXT;

	try {
		const storage1 = await openNodeSqliteStorage(dbPath);
		const harness1 = await Harness.open(storage1, { models: createModels(), registry: createRegistry() }, context);
		let d1EntryId = "";
		let d2EntryId = "";
		try {
			const root = await harness1.root(context);

			d1EntryId = await root.commit(async (tx) => {
				const panel = await tx.doc(ControlPanelDoc, root.id);
				panel.version = 1;
				panel.budgetCap = 500;
				panel.rules = ["ask above 500"];
				const entry = await tx.appendEntry(DecisionEntry, root.id, {
					data: { decisionId: "D1", choice: "approve", panelVersion: 1 },
				});
				return entry.id;
			}, context);

			d2EntryId = await root.commit(async (tx) => {
				const panel = await tx.doc(ControlPanelDoc, root.id);
				panel.version = 2;
				panel.budgetCap = 1000;
				panel.rules = ["ask above 1000"];
				const entry = await tx.appendEntry(DecisionEntry, root.id, {
					data: { decisionId: "D2", choice: "escalate", panelVersion: 2 },
				});
				return entry.id;
			}, context);

			// A throw between panel update and decision append rolls back both.
			await assert.rejects(
				() =>
					root.commit(async (tx) => {
						const panel = await tx.doc(ControlPanelDoc, root.id);
						panel.version = 3;
						panel.budgetCap = 9999;
						throw new Error("simulated failure before decision append");
					}, context),
				/simulated failure/,
			);
		} finally {
			await harness1.close(context);
		}

		// Reopen SQLite and verify latest state, historical versions, and rollback.
		const storage2 = await openNodeSqliteStorage(dbPath);
		const harness2 = await Harness.open(storage2, { models: createModels(), registry: createRegistry() }, context);
		try {
			const root = await harness2.root(context);
			const current = await harness2.snapshot(ControlPanelDoc, root.id, context);
			assert.deepEqual(current, { version: 2, budgetCap: 1000, rules: ["ask above 1000"] });

			const asOfD1 = await harness2.snapshotAsOf(ControlPanelDoc, root.id, d1EntryId, context);
			assert.deepEqual(asOfD1, { version: 1, budgetCap: 500, rules: ["ask above 500"] });

			const asOfD2 = await harness2.snapshotAsOf(ControlPanelDoc, root.id, d2EntryId, context);
			assert.deepEqual(asOfD2, { version: 2, budgetCap: 1000, rules: ["ask above 1000"] });

			const entries = await root.commit(
				(tx) => tx.scanEntries({ conversationId: root.id, order: "ascending" }, 20),
				context,
			);
			const decisions = entries.items.filter((e) => DecisionEntry.is(e));
			assert.deepEqual(
				decisions.map((d) => d.data.decisionId),
				["D1", "D2"],
			);
		} finally {
			await harness2.close(context);
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("PNL-11 / Decision 20: SIGKILL between panel edit and decision write leaves neither committed", async () => {
	const dir = mkdtempSync(join(tmpdir(), "pidurable-pnl11-kill-"));
	const dbPath = join(dir, "biz.sqlite");
	const context = BACKGROUND_CONTEXT;

	try {
		await runWorkerUntilKill(dbPath);

		const storage = await openNodeSqliteStorage(dbPath);
		const harness = await Harness.open(storage, { models: createModels(), registry: createRegistry() }, context);
		try {
			const root = await harness.root(context);
			const current = await harness.snapshot(ControlPanelDoc, root.id, context);
			assert.deepEqual(current, { version: 1, budgetCap: 500, rules: ["ask above 500"] });

			const entries = await root.commit(
				(tx) => tx.scanEntries({ conversationId: root.id, order: "ascending" }, 20),
				context,
			);
			const decisions = entries.items.filter((e) => DecisionEntry.is(e));
			assert.deepEqual(
				decisions.map((d) => d.data.decisionId),
				["D1"],
			);
		} finally {
			await harness.close(context);
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
