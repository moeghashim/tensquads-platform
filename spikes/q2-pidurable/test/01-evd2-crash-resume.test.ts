import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import { createModels } from "@earendil-works/pi-ai/models";
import { fauxAssistantMessage, fauxProvider } from "@earendil-works/pi-ai/providers/faux";
import {
	AssistantEntry,
	createRegistry,
	defineExtension,
	defineTool,
	Harness,
	ToolResultEntry,
} from "@earendil-works/pi-durable";
import { openNodeSqliteStorage } from "@earendil-works/pi-durable/storage/sqlite/node";
import { obj, str } from "@earendil-works/pi-schema";

const here = dirname(fileURLToPath(import.meta.url));
const workerScript = resolve(here, "helpers/evd2-worker.ts");

function runWorkerUntilKill(dbPath: string, sideEffectPath: string, mode: "after-tool" | "mid-tool"): Promise<string> {
	return new Promise((resolvePromise, reject) => {
		const child = spawn(process.execPath, [workerScript, dbPath, sideEffectPath, mode], {
			stdio: ["ignore", "pipe", "pipe"],
		});
		let stdout = "";
		let stderr = "";
		let submissionId = "";
		let killed = false;

		child.stdout.on("data", (chunk: Buffer) => {
			stdout += chunk.toString("utf8");
			const match = /READY_TO_KILL:([^\n]+)/.exec(stdout);
			if (match && !killed) {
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
				reject(new Error(`Worker exited unexpectedly (signal=${signal}): ${stderr || stdout}`));
				return;
			}
			resolvePromise(submissionId);
		});
	});
}

test("EVD-2: SIGKILL after tool commit resumes once without re-running non-replay-safe tool", async () => {
	const dir = mkdtempSync(join(tmpdir(), "pidurable-evd2-after-"));
	const dbPath = join(dir, "biz.sqlite");
	const sideEffectPath = join(dir, "side-effects.log");
	const context = BACKGROUND_CONTEXT;

	try {
		const submissionId = await runWorkerUntilKill(dbPath, sideEffectPath, "after-tool");
		assert.ok(submissionId.length > 0);
		assert.deepEqual(readFileSync(sideEffectPath, "utf8").trim().split("\n"), ["charge-1"]);

		let resumeToolCalls = 0;
		const faux = fauxProvider();
		const models = createModels();
		models.setProvider(faux.provider);
		faux.setResponses([fauxAssistantMessage("job complete after resume")]);

		const recordStep = defineTool({
			name: "record_step",
			description: "Write one non-idempotent side effect.",
			parameters: obj({ step: str() }),
			execute: async () => {
				resumeToolCalls += 1;
				return { output: [{ type: "text", text: "should-not-run" }] };
			},
		});

		const registry = createRegistry();
		registry.install(defineExtension({ name: "spike-evd2", tools: [recordStep] }));

		const storage = await openNodeSqliteStorage(dbPath);
		const harness = await Harness.open(storage, { models, registry }, context);
		try {
			harness.resume();
			const sub = await harness.submission(submissionId, context);
			assert.ok(sub, "submission must exist after restart");
			const settled = await sub.wait(context);
			assert.equal(settled.status, "done");
			assert.equal(settled.type, "input");

			const root = await harness.root(context);
			const answer = await root.commit((tx) => tx.entry(AssistantEntry, settled.answer), context);
			const textBlock = answer?.model?.[0]?.content.find((b) => b.type === "text");
			assert.equal(textBlock?.type, "text");
			assert.equal(textBlock.text, "job complete after resume");

			assert.equal(resumeToolCalls, 0, "committed tool must not re-run after SIGKILL");
			assert.deepEqual(readFileSync(sideEffectPath, "utf8").trim().split("\n"), ["charge-1"]);
		} finally {
			await harness.close(context);
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("EVD-2: SIGKILL mid-tool does not re-run non-replay-safe tool and reports interrupted", async () => {
	const dir = mkdtempSync(join(tmpdir(), "pidurable-evd2-mid-"));
	const dbPath = join(dir, "biz.sqlite");
	const sideEffectPath = join(dir, "side-effects.log");
	const context = BACKGROUND_CONTEXT;

	try {
		const submissionId = await runWorkerUntilKill(dbPath, sideEffectPath, "mid-tool");
		assert.deepEqual(readFileSync(sideEffectPath, "utf8").trim().split("\n"), ["charge-1"]);

		let resumeToolCalls = 0;
		const faux = fauxProvider();
		const models = createModels();
		models.setProvider(faux.provider);
		faux.setResponses([fauxAssistantMessage("recovered after interrupted tool")]);

		const recordStep = defineTool({
			name: "record_step",
			description: "Write one non-idempotent side effect.",
			parameters: obj({ step: str() }),
			execute: async () => {
				resumeToolCalls += 1;
				return { output: [{ type: "text", text: "should-not-run" }] };
			},
		});

		const registry = createRegistry();
		registry.install(defineExtension({ name: "spike-evd2", tools: [recordStep] }));

		const storage = await openNodeSqliteStorage(dbPath);
		const harness = await Harness.open(storage, { models, registry }, context);
		try {
			harness.resume();
			const sub = await harness.submission(submissionId, context);
			assert.ok(sub);
			const settled = await sub.wait(context);
			assert.equal(settled.status, "done");

			assert.equal(resumeToolCalls, 0, "non-replay-safe tool must not re-run after mid-tool SIGKILL");
			assert.deepEqual(readFileSync(sideEffectPath, "utf8").trim().split("\n"), ["charge-1"]);

			const root = await harness.root(context);
			const entries = await root.commit((tx) => tx.scanEntries({ conversationId: root.id }, 50), context);
			const toolResults = entries.items.filter((e) => ToolResultEntry.is(e));
			assert.equal(toolResults.length, 1);
			assert.ok(
				toolResults[0].data.diagnostics.some((d) => d.code === "interrupted"),
				"interrupted tool call must record an interrupted diagnostic",
			);
		} finally {
			await harness.close(context);
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
