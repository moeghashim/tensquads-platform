import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { startRuntime } from "../../apps/runtime/src/index.js";
import { createMeasure, type Panel, validatePanel } from "../../packages/core/src/index.js";

function createDemoPanel(): Panel {
	const result = validatePanel({
		mission: "Serve fresh lunch fast to local office workers.",
		goals: [
			{ id: "g1", title: "Grow weekday lunch orders" },
			{ id: "g2", title: "Keep food cost low" },
		],
		stage: "Growing",
		limits: {
			monthlyBudget: 2000,
			actionsNeedingApproval: ["launch_promo", "update_panel"],
			neverAllowedActions: ["delete_reviews"],
		},
		marketPosition: ["Fast weekday lunch near downtown offices"],
		openWork: [],
		performance: [
			createMeasure("g1", 100, 82, "2026-12-01", "higher-is-better"),
			createMeasure("g2", 30, 28, "2026-12-01", "lower-is-better"),
		],
	});
	assert.equal(result.ok, true);
	return result.value;
}

test("OWN-1, OWN-2, OWN-4, OWN-5: runtime owner plugin routes owner messages, approvals, and panel edits", async () => {
	const dataDir = mkdtempSync(join(tmpdir(), "tensquads-owner-runtime-"));
	const runtime = await startRuntime({ dataDir });
	const businessId = "demo-cafe";

	try {
		await runtime.panel.initializePanel(businessId, createDemoPanel());

		// OWN-1 & OWN-2: owner sends a request, Petra runs demo Machu and posts findings + proposed panel change.
		const outcome = await runtime.owner.sendMessage(businessId, "Check nearby lunch prices.");
		assert.equal(outcome.request.request.text, "Check nearby lunch prices.");

		const messages = await runtime.owner.getMessages(businessId);
		assert.ok(messages.some((entry) => entry.from === "owner" && entry.kind === "owner_message"));
		assert.ok(messages.some((entry) => entry.from === "petra" && entry.kind === "petra_message"));

		// OWN-4: Machu's proposed panel change appears as a pending approval that the owner can approve.
		const pending = await runtime.owner.getPendingApprovals(businessId);
		assert.equal(pending.length, 1);
		const decision = await runtime.owner.decideApproval(businessId, pending[0]!.approvalId, "approve");
		assert.equal(decision.nextState, "Approved");
		assert.equal(decision.panelSnapshot.version, 2);

		// OWN-5: Owner edits the panel and persists a new version in PiDurable.
		const edited = await runtime.owner.editPanel(businessId, {
			mission: "Be the fastest healthy lunch spot downtown.",
			stage: "Steady",
		});
		assert.equal(edited.version, 3);
		const persisted = await runtime.panel.getCurrent(businessId);
		assert.equal(persisted?.version, 3);
		assert.equal(persisted?.content.mission, "Be the fastest healthy lunch spot downtown.");
	} finally {
		await runtime.stop();
		rmSync(dataDir, { recursive: true, force: true });
	}
});
