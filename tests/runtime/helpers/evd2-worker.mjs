// Child worker for EVD-2 crash-resume tests.
// Runs a durable job through the runtime and pauses for SIGKILL.
import { appendFileSync } from "node:fs";
import { startRuntime } from "../../../apps/runtime/dist/index.js";

const [dataDir, businessId, sideEffectPath, mode] = process.argv.slice(2);
if (!dataDir || !businessId || !sideEffectPath || (mode !== "after-tool" && mode !== "mid-tool")) {
	console.error("Usage: evd2-worker.mjs <dataDir> <businessId> <sideEffectPath> <after-tool|mid-tool>");
	process.exit(1);
}

let submissionId = "";

const app = await startRuntime({
	dataDir,
	durable: {
		fauxResponses: [
			{
				type: "toolCall",
				toolName: "record_step",
				args: { step: "charge-1" },
			},
			{
				type: "hang",
				onEnter: () => {
					process.stdout.write(`READY_TO_KILL:${submissionId}\n`);
				},
			},
		],
	},
});

app.durable.registerTool({
	name: "record_step",
	description: "Write one non-idempotent side effect.",
	parameters: { step: "string" },
	execute: async (args) => {
		appendFileSync(sideEffectPath, `${String(args.step)}\n`, "utf8");
		if (mode === "mid-tool") {
			process.stdout.write(`READY_TO_KILL:${submissionId}\n`);
			await new Promise(() => {});
		}
		return `recorded:${String(args.step)}`;
	},
});

const submitted = await app.durable.submitDurableJob(businessId, "Run step charge-1", {
	requestId: "evd2-req-1",
});
submissionId = submitted.submissionId;
await app.durable.waitForDurableJob(businessId, submissionId);
