import { appendFileSync } from "node:fs";
import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import { createModels } from "@earendil-works/pi-ai/models";
import { fauxAssistantMessage, fauxProvider, fauxToolCall } from "@earendil-works/pi-ai/providers/faux";
import { createRegistry, defineExtension, defineTool, Harness } from "@earendil-works/pi-durable";
import { openNodeSqliteStorage } from "@earendil-works/pi-durable/storage/sqlite/node";
import { obj, str } from "@earendil-works/pi-schema";

const [dbPath, sideEffectPath, mode] = process.argv.slice(2);
if (!dbPath || !sideEffectPath || (mode !== "after-tool" && mode !== "mid-tool")) {
	console.error("Usage: evd2-worker.ts <dbPath> <sideEffectPath> <after-tool|mid-tool>");
	process.exit(1);
}

const context = BACKGROUND_CONTEXT;
const faux = fauxProvider();
const models = createModels();
models.setProvider(faux.provider);
const model = faux.getModel();

let submissionId = "";

const recordStep = defineTool({
	name: "record_step",
	description: "Write one non-idempotent side effect.",
	parameters: obj({ step: str() }),
	execute: async (args) => {
		appendFileSync(sideEffectPath, `${args.step}\n`, "utf8");
		if (mode === "mid-tool") {
			process.stdout.write(`READY_TO_KILL:${submissionId}\n`);
			await new Promise(() => {});
		}
		return { output: [{ type: "text", text: `recorded:${args.step}` }] };
	},
});

const registry = createRegistry();
registry.install(defineExtension({ name: "spike-evd2", tools: [recordStep] }));

faux.setResponses([
	fauxAssistantMessage([fauxToolCall("record_step", { step: "charge-1" })], { stopReason: "toolUse" }),
	async () => {
		process.stdout.write(`READY_TO_KILL:${submissionId}\n`);
		await new Promise(() => {});
		return fauxAssistantMessage("unreachable");
	},
]);

const storage = await openNodeSqliteStorage(dbPath);
const harness = await Harness.open(storage, { models, registry }, context);
const root = await harness.root(context, {
	agent: { model: { provider: model.provider, modelId: model.id } },
});

const submission = await root.submit({ type: "input", content: "Run step charge-1", requestId: "evd2-req-1" }, context);
submissionId = submission.id;
await submission.wait(context);
