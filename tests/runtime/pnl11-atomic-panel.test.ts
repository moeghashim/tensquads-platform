// Requirement tests for PNL-11 and decision 20: atomic panel version and decision commits.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { startRuntime } from "../../apps/runtime/src/index.js";
import type { Panel } from "../../packages/core/src/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const workerScript = resolve(here, "helpers/pnl11-worker.mjs");

function makePanel(budget: number, marketPosition = "Known for fresh bowls."): Panel {
	return {
		mission: "Serve fresh lunch fast.",
		goals: [{ id: "g1", title: "Grow lunch revenue" }],
		stage: "Growing",
		limits: {
			monthlyBudget: budget,
			actionsNeedingApproval: ["update_panel"],
			neverAllowedActions: ["delete_business"],
		},
		marketPosition: [marketPosition],
		openWork: [],
		performance: [
			{
				goalId: "g1",
				target: 100,
				currentValue: 80,
				direction: "higher-is-better",
				trend: "flat",
				status: "at risk",
				history: [{ value: 80, date: "2026-12-01" }],
			},
		],
	};
}

function runWorkerUntilKill(dataDir: string, businessId: string): Promise<void> {
	return new Promise((resolvePromise, reject) => {
		const child = spawn(process.execPath, [workerScript, dataDir, businessId], {
			stdio: ["ignore", "pipe", "pipe"],
		});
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
				reject(new Error(`Worker exited unexpectedly (signal=${String(signal)}): ${stderr || stdout}`));
				return;
			}
			resolvePromise();
		});
	});
}

test("PNL-11: panel versions and decisions save atomically and remain rewindable", async () => {
	const dir = mkdtempSync(join(tmpdir(), "runtime-pnl11-hist-"));
	const businessId = "biz-pnl11-hist";

	try {
		let d1EntryId = "";
		let d2EntryId = "";

		const app1 = await startRuntime({ dataDir: dir });
		try {
			const init = await app1.panel.initializePanel(businessId, makePanel(500), {
				now: () => "2026-12-01T10:00:00.000Z",
			});
			assert.equal(init.snapshot.version, 1);
			d1EntryId = init.entryId;

			await app1.panel.proposeChange(businessId, makePanel(500, "Leading lunch spot."));
			const approved = await app1.panel.approveChange(businessId, {
				now: () => "2026-12-01T10:05:00.000Z",
			});
			assert.equal(approved.snapshot.version, 2);
			d2EntryId = approved.entryId;

			await assert.rejects(
				() =>
					app1.panel.ownerChange(businessId, makePanel(9999), {
						now: () => "2026-12-01T10:10:00.000Z",
						beforeDecisionHook: async () => {
							throw new Error("simulated crash before decision append");
						},
					}),
				/simulated crash/,
			);
		} finally {
			await app1.stop();
		}

		const app2 = await startRuntime({ dataDir: dir });
		try {
			const current = await app2.panel.getCurrent(businessId);
			assert.equal(current?.version, 2);
			assert.equal(current?.content.limits.monthlyBudget, 500);
			assert.deepEqual(current?.content.marketPosition, ["Leading lunch spot."]);

			const asOfD1 = await app2.panel.getAsOfDecision(businessId, d1EntryId);
			assert.equal(asOfD1?.version, 1);
			assert.deepEqual(asOfD1?.content.marketPosition, ["Known for fresh bowls."]);

			const asOfD2 = await app2.panel.getAsOfDecision(businessId, d2EntryId);
			assert.equal(asOfD2?.version, 2);
			assert.deepEqual(asOfD2?.content.marketPosition, ["Leading lunch spot."]);

			const decisions = await app2.records.readDecisions(businessId);
			assert.equal(decisions.length, 2);
			assert.deepEqual(
				decisions.map((item) => item.record.panelVersion),
				[1, 2],
			);
		} finally {
			await app2.stop();
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("PNL-11: SIGKILL between panel edit and decision write leaves neither committed", async () => {
	const dir = mkdtempSync(join(tmpdir(), "runtime-pnl11-kill-"));
	const businessId = "biz-pnl11-kill";

	try {
		await runWorkerUntilKill(dir, businessId);

		const app = await startRuntime({ dataDir: dir });
		try {
			const current = await app.panel.getCurrent(businessId);
			assert.equal(current?.version, 1);
			assert.equal(current?.content.limits.monthlyBudget, 500);

			const decisions = await app.records.readDecisions(businessId);
			assert.equal(decisions.length, 1);
			assert.equal(decisions[0]?.record.panelVersion, 1);
		} finally {
			await app.stop();
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
