// Requirement tests for MCH-10: sleeping Machu task wakes on signal or fails at deadline.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { type DurableClock, startRuntime } from "../../apps/runtime/src/index.js";
import type { WorkOrder } from "../../packages/core/src/index.js";

class FakeClock implements DurableClock {
	#now: number;
	#nextId = 1;
	#timers = new Map<number, { at: number; cb: () => void }>();

	constructor(startMs = 1_700_000_000_000) {
		this.#now = startMs;
	}

	now = (): number => this.#now;

	setTimer: DurableClock["setTimer"] = (callback, delayMs, options) => {
		if (options.background) {
			return undefined;
		}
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
			if (!earliest) {
				break;
			}
			this.#timers.delete(earliest[0]);
			earliest[1].cb();
		}
	}
}

const SAMPLE_WORK_ORDER: WorkOrder = {
	question: "Check local cafe review trends.",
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

test("MCH-10: sleeping Machu task wakes on signal before deadline", async () => {
	const dir = mkdtempSync(join(tmpdir(), "runtime-mch10-sig-"));
	const businessId = "biz-mch10-sig";
	const clock = new FakeClock();

	try {
		const app = await startRuntime({
			dataDir: dir,
			durable: { clock },
		});
		try {
			const { taskId } = await app.machu.startJob(businessId, SAMPLE_WORK_ORDER, {
				waitForSignal: true,
				timeoutMs: 60_000,
			});
			await waitForSleeping(() => app.machu.getJobState(businessId, taskId), taskId);

			clock.advance(10_000);
			const delivered = await app.machu.deliverSignal(businessId, taskId, {
				payload: "reviews-ready",
			});
			assert.equal(delivered, "delivered");

			const outcome = await app.machu.waitForJob(businessId, taskId);
			assert.equal(outcome.status, "completed");
			assert.equal(outcome.wakeReason, "signal");
			assert.ok(outcome.result.findings.length > 0);
		} finally {
			await app.stop();
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("MCH-10: sleeping Machu task fails at exact deadline via injected clock", async () => {
	const dir = mkdtempSync(join(tmpdir(), "runtime-mch10-exp-"));
	const businessId = "biz-mch10-exp";
	const clock = new FakeClock();

	try {
		const app = await startRuntime({
			dataDir: dir,
			durable: { clock },
		});
		try {
			const { taskId } = await app.machu.startJob(businessId, SAMPLE_WORK_ORDER, {
				waitForSignal: true,
				timeoutMs: 60_000,
			});
			await waitForSleeping(() => app.machu.getJobState(businessId, taskId), taskId);

			clock.advance(59_999);
			const beforeDeadline = await app.machu.getJobState(businessId, taskId);
			assert.equal(beforeDeadline?.status, "sleeping");

			clock.advance(1);
			const outcome = await app.machu.waitForJob(businessId, taskId);
			assert.equal(outcome.status, "failed");
			assert.match(outcome.errorMessage, /deadline expired/);

			const late = await app.machu.deliverSignal(businessId, taskId, { payload: "too-late" });
			assert.equal(late, "closed");
		} finally {
			await app.stop();
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
