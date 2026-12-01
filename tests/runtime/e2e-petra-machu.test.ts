// End-to-end test for the Cordis runtime skeleton, plugins and PiDurable isolation.
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadRuntimeConfig, startRuntime } from "../../apps/runtime/src/index.js";
import type { Panel, RequestDecider } from "../../packages/core/src/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../..");

function makePanel(mission: string, budget = 500): Panel {
	return {
		mission,
		goals: [{ id: "g1", title: "Grow weekday lunch traffic" }],
		stage: "Growing",
		limits: {
			monthlyBudget: budget,
			actionsNeedingApproval: ["update_panel"],
			neverAllowedActions: ["delete_business"],
		},
		marketPosition: ["Fresh lunch bowls."],
		openWork: [],
		performance: [
			{
				goalId: "g1",
				target: 100,
				currentValue: 82,
				direction: "higher-is-better",
				trend: "flat",
				status: "at risk",
				history: [{ value: 82, date: "2026-12-01" }],
			},
		],
	};
}

const stubDecider: RequestDecider = async () => ({
	goal: { answer: "g1", confidence: 0.96 },
	insideLimits: { answer: "yes", confidence: 0.98 },
	action: { answer: "do it now", confidence: 0.95 },
});

test("end-to-end: start runtime from config, send work order via Petra to demo Machu, read result", async () => {
	const dir = mkdtempSync(join(tmpdir(), "runtime-e2e-"));
	const dataDir = join(dir, "squads");
	const configPath = join(dir, "runtime.json");
	const businessId = "biz-alpha";

	try {
		writeFileSync(configPath, JSON.stringify({ dataDir }), "utf8");
		const config = loadRuntimeConfig(configPath);
		assert.equal(config.dataDir, dataDir);

		const app = await startRuntime(config);
		try {
			await app.panel.initializePanel(businessId, makePanel("Serve fresh lunch fast."), {
				now: () => "2026-12-01T10:00:00.000Z",
			});

			const handled = await app.petra.handleRequest(
				businessId,
				{
					id: "req-1",
					text: "Research nearby weekday lunch menus.",
					action: "research",
				},
				{ decider: stubDecider },
			);

			assert.equal(handled.request.state, "Done");
			assert.ok(handled.result, "demo Machu must return a report");
			assert.ok(handled.result.findings.length >= 2);
			for (const finding of handled.result.findings) {
				assert.ok(finding.source.length > 0);
			}
			assert.equal(
				handled.messages.some((msg) => msg.kind === "work_started"),
				true,
			);

			const decisions = await app.records.readDecisions(businessId);
			assert.ok(decisions.length >= 4, "panel init and Petra decisions must persist");
			assert.deepEqual(app.durable.listOpenBusinesses(), [businessId]);
		} finally {
			await app.stop();
		}

		assert.deepEqual(app.durable.listOpenBusinesses(), [], "stop must close every Harness");
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("Decision 14: two businesses keep isolated SQLite stores in one runtime process", async () => {
	const dir = mkdtempSync(join(tmpdir(), "runtime-multi-"));

	try {
		const app = await startRuntime({ dataDir: dir });
		try {
			await app.panel.initializePanel("alpha", makePanel("Alpha Bakery", 500));
			await app.panel.initializePanel("beta", makePanel("Beta Coffee", 1200));

			const alphaPanel = await app.panel.getCurrent("alpha");
			const betaPanel = await app.panel.getCurrent("beta");
			assert.equal(alphaPanel?.content.mission, "Alpha Bakery");
			assert.equal(alphaPanel?.content.limits.monthlyBudget, 500);
			assert.equal(betaPanel?.content.mission, "Beta Coffee");
			assert.equal(betaPanel?.content.limits.monthlyBudget, 1200);
			assert.deepEqual([...app.durable.listOpenBusinesses()].sort(), ["alpha", "beta"]);
		} finally {
			await app.stop();
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("runtime rejects invalid config through Cordis plugin config schema", async () => {
	await assert.rejects(() => startRuntime({ dataDir: "   " }));
});

test("only the durable plugin imports @earendil-works packages", () => {
	const runtimeSrc = join(repoRoot, "apps/runtime/src");
	const durableDir = join(runtimeSrc, "plugins/durable");

	function collectFiles(dir: string, out: string[] = []): string[] {
		for (const name of readdirSync(dir)) {
			const full = join(dir, name);
			if (statSync(full).isDirectory()) {
				collectFiles(full, out);
			} else if (name.endsWith(".ts")) {
				out.push(full);
			}
		}
		return out;
	}

	for (const file of collectFiles(runtimeSrc)) {
		if (file.startsWith(durableDir)) {
			continue;
		}
		const content = readFileSync(file, "utf8");
		assert.equal(content.includes("@earendil-works/"), false, `${file} must not import @earendil-works/* directly`);
	}
});
