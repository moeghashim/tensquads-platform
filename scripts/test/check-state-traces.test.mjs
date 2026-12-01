import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { checkTraceAgainstSpec, runStateTraceCheck } from "../check-state-traces.mjs";

const sampleSpec = {
	model: "PanelApproval",
	modelFile: "models/PanelApproval.tla",
	initialState: "Idle",
	states: ["Idle", "Proposed", "Approved", "Declined"],
	transitions: [
		{ from: "Idle", action: "Propose", to: "Proposed" },
		{ from: "Proposed", action: "Approve", to: "Approved" },
		{ from: "Proposed", action: "Decline", to: "Declined" },
	],
};

describe("check-state-traces", () => {
	test("accepts transitions that exist in the model", () => {
		const trace = {
			model: "PanelApproval",
			transitions: [
				{ from: "Idle", action: "Propose", to: "Proposed" },
				{ from: "Proposed", action: "Approve", to: "Approved" },
			],
		};
		const errors = checkTraceAgainstSpec(trace, sampleSpec);
		assert.deepEqual(errors, []);
	});

	test("fails when code makes a transition that the model does not have", () => {
		const trace = {
			model: "PanelApproval",
			transitions: [{ from: "Idle", action: "Approve", to: "Approved" }],
		};
		const errors = checkTraceAgainstSpec(trace, sampleSpec);
		assert.equal(errors.length, 1);
		assert.match(errors[0], /is not in model PanelApproval/);
	});

	test("fails with requireTraces when no trace file exists", () => {
		const tempDir = mkdtempSync(join(tmpdir(), "state-traces-"));
		try {
			const modelsDir = join(tempDir, "models");
			const traceDir = join(tempDir, "traces");
			mkdirSync(modelsDir, { recursive: true });
			mkdirSync(traceDir, { recursive: true });
			writeFileSync(
				join(modelsDir, "PanelApproval.tla"),
				'States == {"Idle", "Proposed", "Approved", "Declined"}\nPropose == TRUE\nApprove == TRUE\nDecline == TRUE\n',
				"utf8",
			);
			writeFileSync(join(modelsDir, "PanelApproval.states.json"), JSON.stringify(sampleSpec), "utf8");

			const result = runStateTraceCheck({
				rootDir: tempDir,
				traceDir,
				requireTraces: true,
			});
			assert.equal(result.ok, false);
			assert.match(result.errors[0], /No recorded state trace found/);
		} finally {
			rmSync(tempDir, { recursive: true, force: true });
		}
	});
});
