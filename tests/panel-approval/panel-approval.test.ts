// Requirement tests for panel approval: PNL-5, PNL-6, PNL-7, PNL-8.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import {
	InMemoryPanelVersionStore,
	InvalidTransitionError,
	PANEL_APPROVAL_MODEL_NAME,
	PANEL_APPROVAL_STATES,
	PanelApprovalMachine,
	StateRecorder,
} from "../../packages/core/src/index.js";

const repoRoot = new URL("../..", import.meta.url).pathname;
const sharedRecorder = new StateRecorder(PANEL_APPROVAL_MODEL_NAME);

interface SamplePanel {
	readonly label: string;
	readonly note: string;
}

after(() => {
	const traceDir = process.env.STATE_TRACE_DIR || join(repoRoot, ".cache", "state-traces");
	mkdirSync(traceDir, { recursive: true });
	const tracePath = join(traceDir, "panel-approval.test.json");
	writeFileSync(tracePath, `${JSON.stringify(sharedRecorder.getTrace(), null, 2)}\n`, "utf8");
});

test("PNL-5: Petra has no tool that writes mission, goals, stage or limits", () => {
	const petraPath = join(repoRoot, "bots", "petra", "bot.json");
	const petra = JSON.parse(readFileSync(petraPath, "utf8")) as {
		tools: Array<{ name: string; what: string }>;
	};
	const protectedTerms = ["mission", "goals", "stage", "limits"];
	const writeTerms = ["write", "edit", "update", "set", "delete"];

	for (const tool of petra.tools) {
		const combined = `${tool.name} ${tool.what}`.toLowerCase();
		const touchesProtected = protectedTerms.some((term) => combined.includes(term));
		const performsWrite = writeTerms.some((term) => combined.includes(term));
		assert.equal(
			touchesProtected && performsWrite,
			false,
			`Petra tool "${tool.name}" must not write protected panel parts`,
		);
	}

	const machine = new PanelApprovalMachine<SamplePanel>(
		{ label: "v1", note: "initial" },
		{ recorder: sharedRecorder },
	);
	const updated = machine.ownerChange({ label: "v2", note: "owner edit" });
	assert.equal(updated.version, 2);
	assert.deepEqual(updated.content, { label: "v2", note: "owner edit" });
	assert.equal(machine.getState(), "Approved");
});

test("PNL-6: Petra can propose a change, and it applies only after the owner approves", () => {
	const machine = new PanelApprovalMachine<SamplePanel>(
		{ label: "v1", note: "initial position" },
		{ recorder: sharedRecorder },
	);

	assert.throws(() => machine.approve(), InvalidTransitionError);
	assert.throws(() => machine.decline(), InvalidTransitionError);

	const beforeApproval = machine.propose({ label: "v2", note: "proposed position" });
	assert.equal(machine.getState(), "Proposed");
	assert.equal(beforeApproval.version, 1);
	assert.deepEqual(beforeApproval.content, { label: "v1", note: "initial position" });
	assert.deepEqual(machine.getCurrent().content, { label: "v1", note: "initial position" });
	assert.deepEqual(machine.getPendingProposal(), { label: "v2", note: "proposed position" });

	assert.throws(() => machine.propose({ label: "v3", note: "second proposal" }), InvalidTransitionError);
	assert.throws(() => machine.ownerChange({ label: "v3", note: "while proposed" }), InvalidTransitionError);

	const afterApproval = machine.approve();
	assert.equal(machine.getState(), "Approved");
	assert.equal(afterApproval.version, 2);
	assert.deepEqual(afterApproval.content, { label: "v2", note: "proposed position" });
	assert.equal(machine.getPendingProposal(), undefined);
});

test("PNL-7: approved change increases version by one, declined change keeps version", () => {
	const machine = new PanelApprovalMachine<string>("market-v1", { recorder: sharedRecorder });
	assert.equal(machine.getVersion(), 1);

	machine.propose("market-v2");
	assert.equal(machine.getVersion(), 1);

	const approved = machine.approve();
	assert.equal(approved.version, 2);
	assert.equal(machine.getVersion(), 2);

	machine.propose("market-rejected");
	const declined = machine.decline();
	assert.equal(machine.getState(), "Declined");
	assert.equal(declined.version, 2);
	assert.equal(declined.content, "market-v2");
	assert.equal(machine.getVersion(), 2);
	assert.equal(machine.getPendingProposal(), undefined);

	machine.propose("market-v3");
	const approvedAgain = machine.approve();
	assert.equal(approvedAgain.version, 3);
	assert.equal(approvedAgain.content, "market-v3");
});

test("PNL-8: old versions stay readable after two approved changes", () => {
	const store = new InMemoryPanelVersionStore<SamplePanel>();
	const machine = new PanelApprovalMachine<SamplePanel>(
		{ label: "v1", note: "first" },
		{ store, recorder: sharedRecorder },
	);

	machine.propose({ label: "v2", note: "second" });
	machine.approve();

	machine.propose({ label: "v3", note: "third" });
	machine.approve();

	assert.equal(machine.getVersion(), 3);
	const v1 = machine.getVersionSnapshot(1);
	const v2 = machine.getVersionSnapshot(2);
	const v3 = machine.getVersionSnapshot(3);

	assert.deepEqual(v1, { version: 1, content: { label: "v1", note: "first" } });
	assert.deepEqual(v2, { version: 2, content: { label: "v2", note: "second" } });
	assert.deepEqual(v3, { version: 3, content: { label: "v3", note: "third" } });
	assert.equal(machine.getVersionSnapshot(4), undefined);
	assert.equal(store.list().length, 3);
});

test("shared state names match models/PanelApproval.states.json", () => {
	const specPath = join(repoRoot, "models", "PanelApproval.states.json");
	const spec = JSON.parse(readFileSync(specPath, "utf8")) as {
		model: string;
		states: string[];
	};
	assert.equal(PANEL_APPROVAL_MODEL_NAME, spec.model);
	assert.deepEqual([...PANEL_APPROVAL_STATES], spec.states);
});
