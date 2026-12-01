// Requirement test for MCH-9: aborting a running durable Machu job.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { startRuntime } from "../../apps/runtime/src/index.js";
import type { WorkOrder } from "../../packages/core/src/index.js";

const SAMPLE_WORK_ORDER: WorkOrder = {
	question: "Compare lunch prices of nearby cafes.",
	goal: "g1",
	limits: {
		monthlyBudget: 500,
		needsApproval: ["update_panel"],
		neverAllowed: ["delete_business"],
	},
	panelVersion: 1,
};

async function waitForSleeping(check: () => Promise<{ status: string } | undefined>, taskId: string): Promise<void> {
	const deadline = Date.now() + 5_000;
	while (Date.now() < deadline) {
		const state = await check();
		if (state?.status === "sleeping") {
			return;
		}
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
	throw new Error(`Task ${taskId} did not reach sleeping state.`);
}

test("MCH-9: aborting a running Machu durable task moves it to aborted", async () => {
	const dir = mkdtempSync(join(tmpdir(), "runtime-mch9-"));
	const businessId = "biz-mch9";

	try {
		const app = await startRuntime({ dataDir: dir });
		try {
			const { taskId } = await app.machu.startJob(businessId, SAMPLE_WORK_ORDER, {
				waitForSignal: true,
			});

			await waitForSleeping(() => app.machu.getJobState(businessId, taskId), taskId);

			const mark = await app.machu.abortJob(businessId, taskId);
			assert.equal(mark, "marked");

			const outcome = await app.machu.waitForJob(businessId, taskId);
			assert.equal(outcome.status, "aborted");
		} finally {
			await app.stop();
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
