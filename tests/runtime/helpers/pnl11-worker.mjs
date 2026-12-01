// Child worker for PNL-11 atomic commit crash test.
// Commits v1 with D1, then hangs mid-commit on v2 before D2 so the parent sends SIGKILL.
import { startRuntime } from "../../../apps/runtime/dist/index.js";

const [dataDir, businessId] = process.argv.slice(2);
if (!dataDir || !businessId) {
	console.error("Usage: pnl11-worker.mjs <dataDir> <businessId>");
	process.exit(1);
}

function makePanel(budget) {
	return {
		mission: "Serve fresh lunch fast.",
		goals: [{ id: "g1", title: "Grow lunch revenue" }],
		stage: "Growing",
		limits: {
			monthlyBudget: budget,
			actionsNeedingApproval: ["update_panel"],
			neverAllowedActions: ["delete_business"],
		},
		marketPosition: ["Known for fresh bowls."],
		openWork: [],
		performance: [
			{
				goalId: "g1",
				target: 100,
				currentValue: 80,
				direction: "higher-is-better",
				trend: "flat",
				status: "at risk",
				history: [{ value: 80, date: "2026-12-01" }],
			},
		],
	};
}

const app = await startRuntime({ dataDir });

await app.panel.initializePanel(businessId, makePanel(500), {
	now: () => "2026-12-01T10:00:00.000Z",
});

await app.panel.ownerChange(businessId, makePanel(9999), {
	now: () => "2026-12-01T10:05:00.000Z",
	beforeDecisionHook: async () => {
		process.stdout.write("READY_TO_KILL\n");
		await new Promise(() => {});
	},
});
