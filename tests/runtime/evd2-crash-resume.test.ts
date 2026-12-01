// Requirement tests for EVD-2: crash recovery without re-running non-replay-safe tools.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { startRuntime } from "../../apps/runtime/src/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const workerScript = resolve(here, "helpers/evd2-worker.mjs");

function runWorkerUntilKill(
	dataDir: string,
	businessId: string,
	sideEffectPath: string,
	mode: "after-tool" | "mid-tool",
): Promise<string> {
	return new Promise((resolvePromise, reject) => {
		const child = spawn(process.execPath, [workerScript, dataDir, businessId, sideEffectPath, mode], {
			stdio: ["ignore", "pipe", "pipe"],
		});
		let stdout = "";
		let stderr = "";
		let submissionId = "";
		let killed = false;

		child.stdout.on("data", (chunk: Buffer) => {
			stdout += chunk.toString("utf8");
			const match = /READY_TO_KILL:([^\n]+)/.exec(stdout);
			if (match?.[1] && !killed) {
				submissionId = match[1].trim();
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
			resolvePromise(submissionId);
		});
	});
}

test("EVD-2: SIGKILL after tool commit resumes once without re-running the tool", async () => {
	const dir = mkdtempSync(join(tmpdir(), "runtime-evd2-after-"));
	const sideEffectPath = join(dir, "side-effects.log");
	const businessId = "biz-evd2-after";

	try {
		const submissionId = await runWorkerUntilKill(dir, businessId, sideEffectPath, "after-tool");
		assert.ok(submissionId.length > 0);
		assert.deepEqual(readFileSync(sideEffectPath, "utf8").trim().split("\n"), ["charge-1"]);

		let resumeToolCalls = 0;
		const app = await startRuntime({
			dataDir: dir,
			durable: {
				fauxResponses: [{ type: "text", text: "job complete after resume" }],
			},
		});
		try {
			app.durable.registerTool({
				name: "record_step",
				description: "Write one non-idempotent side effect.",
				parameters: { step: "string" },
				execute: async () => {
					resumeToolCalls += 1;
					return "should-not-run";
				},
			});

			await app.durable.resumeBusiness(businessId);
			const result = await app.durable.waitForDurableJob(businessId, submissionId);
			assert.equal(result.status, "done");
			assert.equal(result.answerText, "job complete after resume");
			assert.equal(resumeToolCalls, 0);
			assert.deepEqual(readFileSync(sideEffectPath, "utf8").trim().split("\n"), ["charge-1"]);
		} finally {
			await app.stop();
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("EVD-2: SIGKILL mid-tool does not re-run the tool and records interrupted", async () => {
	const dir = mkdtempSync(join(tmpdir(), "runtime-evd2-mid-"));
	const sideEffectPath = join(dir, "side-effects.log");
	const businessId = "biz-evd2-mid";

	try {
		const submissionId = await runWorkerUntilKill(dir, businessId, sideEffectPath, "mid-tool");
		assert.deepEqual(readFileSync(sideEffectPath, "utf8").trim().split("\n"), ["charge-1"]);

		let resumeToolCalls = 0;
		const app = await startRuntime({
			dataDir: dir,
			durable: {
				fauxResponses: [{ type: "text", text: "recovered after interrupted tool" }],
			},
		});
		try {
			app.durable.registerTool({
				name: "record_step",
				description: "Write one non-idempotent side effect.",
				parameters: { step: "string" },
				execute: async () => {
					resumeToolCalls += 1;
					return "should-not-run";
				},
			});

			await app.durable.resumeBusiness(businessId);
			const result = await app.durable.waitForDurableJob(businessId, submissionId);
			assert.equal(result.status, "done");
			assert.equal(resumeToolCalls, 0);
			assert.deepEqual(readFileSync(sideEffectPath, "utf8").trim().split("\n"), ["charge-1"]);
			assert.equal(result.interruptedToolCount, 1);
		} finally {
			await app.stop();
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
