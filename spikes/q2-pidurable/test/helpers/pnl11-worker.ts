import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import { createModels } from "@earendil-works/pi-ai/models";
import { createRegistry, defineDoc, defineEntry, Harness } from "@earendil-works/pi-durable";
import { openNodeSqliteStorage } from "@earendil-works/pi-durable/storage/sqlite/node";

const [dbPath] = process.argv.slice(2);
if (!dbPath) {
	console.error("Usage: pnl11-worker.ts <dbPath>");
	process.exit(1);
}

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

const context = BACKGROUND_CONTEXT;
const storage = await openNodeSqliteStorage(dbPath);
const harness = await Harness.open(storage, { models: createModels(), registry: createRegistry() }, context);
const root = await harness.root(context);

// Commit 1: v1 panel + D1 decision together.
await root.commit(async (tx) => {
	const panel = await tx.doc(ControlPanelDoc, root.id);
	panel.version = 1;
	panel.budgetCap = 500;
	panel.rules = ["ask above 500"];
	await tx.appendEntry(DecisionEntry, root.id, {
		data: { decisionId: "D1", choice: "approve", panelVersion: 1 },
	});
}, context);

// Commit 2: mutate panel to v2, then hang before appending D2 and committing.
await root.commit(async (tx) => {
	const panel = await tx.doc(ControlPanelDoc, root.id);
	panel.version = 2;
	panel.budgetCap = 9999;
	panel.rules = ["uncommitted"];
	process.stdout.write("READY_TO_KILL\n");
	await new Promise(() => {});
	await tx.appendEntry(DecisionEntry, root.id, {
		data: { decisionId: "D2", choice: "approve", panelVersion: 2 },
	});
}, context);
