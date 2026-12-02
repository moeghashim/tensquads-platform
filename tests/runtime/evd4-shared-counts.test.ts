// Tests for EVD-4: shared Neon/Postgres database for companies, owners and event counts.
// Confirms request counts update through Petra's request path and no column holds request text or bot steps.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Client } from "pg";
import { startRuntime } from "../../apps/runtime/src/index.js";
import type { Panel, RequestDecider } from "../../packages/core/src/index.js";
import { createTestPostgresDatabase } from "./helpers/postgres-test-db.js";

function makePanel(mission: string): Panel {
	return {
		mission,
		goals: [{ id: "g1", title: "Grow weekday lunch traffic" }],
		stage: "Growing",
		limits: {
			monthlyBudget: 500,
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

const acceptDecider: RequestDecider = async () => ({
	goal: { answer: "g1", confidence: 0.96 },
	insideLimits: { answer: "yes", confidence: 0.98 },
	action: { answer: "do it now", confidence: 0.95 },
});

const lowConfidenceDecider: RequestDecider = async () => ({
	goal: { answer: "g1", confidence: 0.65 },
	insideLimits: { answer: "yes", confidence: 0.98 },
	action: { answer: "do it now", confidence: 0.95 },
});

test("EVD-4: running one request through Petra updates shared database counts and stores no request text or bot steps", async () => {
	const dir = mkdtempSync(join(tmpdir(), "evd4-counts-"));
	const pgDb = await createTestPostgresDatabase();
	const secretRequestText = "SECRET-REQUEST-TEXT-EVD4-9941: Compare lunch prices across nearby cafes.";
	const businessId = "biz-alpha";

	try {
		const app = await startRuntime({
			dataDir: dir,
			counts: { connectionString: pgDb.connectionString },
		});
		try {
			assert.equal(app.counts.isConfigured, true);
			await app.panel.initializePanel(businessId, makePanel("Serve fresh lunch fast."));

			const handled = await app.petra.handleRequest(
				businessId,
				{
					id: "req-evd4-1",
					text: secretRequestText,
					action: "research",
				},
				{ decider: acceptDecider },
			);

			assert.equal(handled.request.state, "Done");
			assert.ok(handled.result, "demo Machu must return a report");

			const systemCounts = await app.counts.getSystemCounts();
			assert.deepEqual(systemCounts, {
				companies: 1,
				owners: 0,
				requests: 1,
				workOrders: 1,
				waitingRequests: 0,
				failedRuns: 0,
			});

			const companyCounts = await app.counts.getCompanyCounts(businessId);
			assert.deepEqual(companyCounts, {
				companyId: businessId,
				requests: 1,
				workOrders: 1,
				waitingRequests: 0,
				failedRuns: 0,
			});
		} finally {
			await app.stop();
		}

		// Independently inspect the Postgres schema and every cell in every table.
		const inspector = new Client({ connectionString: pgDb.connectionString });
		await inspector.connect();
		try {
			const tablesRes = await inspector.query<{ table_name: string }>(
				`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`,
			);
			assert.deepEqual(
				tablesRes.rows.map((row) => row.table_name),
				["companies", "event_counts", "owners"],
				"shared database must hold only companies, owners, and event_counts (no bot steps)",
			);

			const columnsRes = await inspector.query<{ table_name: string; column_name: string }>(
				`SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position`,
			);
			assert.deepEqual(columnsRes.rows, [
				{ table_name: "companies", column_name: "company_id" },
				{ table_name: "companies", column_name: "created_at" },
				{ table_name: "event_counts", column_name: "company_id" },
				{ table_name: "event_counts", column_name: "event_type" },
				{ table_name: "event_counts", column_name: "count" },
				{ table_name: "event_counts", column_name: "updated_at" },
				{ table_name: "owners", column_name: "owner_id" },
				{ table_name: "owners", column_name: "company_id" },
				{ table_name: "owners", column_name: "created_at" },
			]);

			const forbiddenSnippets = ["SECRET-REQUEST-TEXT-EVD4-9941", "Compare lunch prices", "req-evd4-1"];
			for (const table of ["companies", "owners", "event_counts"]) {
				const rowsRes = await inspector.query(`SELECT * FROM "${table}"`);
				for (const row of rowsRes.rows) {
					const serialized = JSON.stringify(row);
					for (const snippet of forbiddenSnippets) {
						assert.equal(
							serialized.includes(snippet),
							false,
							`table "${table}" must not hold request text ("${snippet}")`,
						);
					}
				}
			}
		} finally {
			await inspector.end();
		}
	} finally {
		await pgDb.cleanup();
		rmSync(dir, { recursive: true, force: true });
	}
});

test("EVD-4: waiting requests, failed runs, and multiple companies are counted in one shared database", async () => {
	const dir = mkdtempSync(join(tmpdir(), "evd4-multi-"));
	const pgDb = await createTestPostgresDatabase();

	try {
		const app = await startRuntime({
			dataDir: dir,
			counts: { connectionString: pgDb.connectionString },
		});
		try {
			await app.panel.initializePanel("biz-alpha", makePanel("Alpha Bakery"));
			await app.panel.initializePanel("biz-beta", makePanel("Beta Coffee"));

			const waiting = await app.petra.handleRequest(
				"biz-alpha",
				{
					id: "req-wait-1",
					text: "Ambiguous request that waits for owner.",
					action: "research",
				},
				{ decider: lowConfidenceDecider },
			);
			assert.equal(waiting.request.state, "Waiting for owner");

			const accepted = await app.petra.handleRequest(
				"biz-beta",
				{
					id: "req-go-1",
					text: "Clear request for Beta Coffee.",
					action: "research",
				},
				{ decider: acceptDecider },
			);
			assert.equal(accepted.request.state, "Done");

			await app.counts.recordEvent("biz-beta", "failed_run");

			assert.deepEqual(await app.counts.getSystemCounts(), {
				companies: 2,
				owners: 0,
				requests: 2,
				workOrders: 1,
				waitingRequests: 1,
				failedRuns: 1,
			});

			assert.deepEqual(await app.counts.getCompanyCounts("biz-alpha"), {
				companyId: "biz-alpha",
				requests: 1,
				workOrders: 0,
				waitingRequests: 1,
				failedRuns: 0,
			});

			assert.deepEqual(await app.counts.getCompanyCounts("biz-beta"), {
				companyId: "biz-beta",
				requests: 1,
				workOrders: 1,
				waitingRequests: 0,
				failedRuns: 1,
			});
		} finally {
			await app.stop();
		}
	} finally {
		await pgDb.cleanup();
		rmSync(dir, { recursive: true, force: true });
	}
});

test("EVD-4: schema rejects unknown event types and negative counts, and counts owners", async () => {
	const dir = mkdtempSync(join(tmpdir(), "evd4-schema-"));
	const pgDb = await createTestPostgresDatabase();

	try {
		const app = await startRuntime({
			dataDir: dir,
			counts: { connectionString: pgDb.connectionString },
		});
		try {
			const client = new Client({ connectionString: pgDb.connectionString });
			await client.connect();
			try {
				await client.query(`INSERT INTO companies (company_id) VALUES ($1)`, ["biz-gamma"]);
				await client.query(`INSERT INTO owners (owner_id, company_id) VALUES ($1, $2)`, ["owner-1", "biz-gamma"]);

				await assert.rejects(() =>
					client.query(`INSERT INTO event_counts (company_id, event_type, count) VALUES ($1, $2, $3)`, [
						"biz-gamma",
						"request_text",
						1,
					]),
				);

				await assert.rejects(() =>
					client.query(`INSERT INTO event_counts (company_id, event_type, count) VALUES ($1, $2, $3)`, [
						"biz-gamma",
						"request",
						-1,
					]),
				);
			} finally {
				await client.end();
			}

			const counts = await app.counts.getSystemCounts();
			assert.equal(counts.companies, 1);
			assert.equal(counts.owners, 1);
		} finally {
			await app.stop();
		}
	} finally {
		await pgDb.cleanup();
		rmSync(dir, { recursive: true, force: true });
	}
});

test("EVD-4: runtime without counts connectionString reports unconfigured and refuses reads", async () => {
	const dir = mkdtempSync(join(tmpdir(), "evd4-disabled-"));

	try {
		const app = await startRuntime({ dataDir: dir });
		try {
			assert.equal(app.counts.isConfigured, false);
			await assert.rejects(() => app.counts.getSystemCounts(), /not configured/i);
			await assert.rejects(() => app.counts.getCompanyCounts("biz-alpha"), /not configured/i);
		} finally {
			await app.stop();
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("EVD-4: a counts database failure does not break the owner's request", async () => {
	const dir = mkdtempSync(join(tmpdir(), "evd4-outage-"));
	const warnings: unknown[] = [];
	const originalWarn = console.warn;
	console.warn = (...args: unknown[]) => {
		warnings.push(args);
	};

	try {
		const app = await startRuntime({ dataDir: dir });
		try {
			app.counts.recordEvent = async () => {
				throw new Error("counts database is down");
			};
			await app.panel.initializePanel("biz-outage", makePanel("Serve fresh lunch fast."));

			const handled = await app.petra.handleRequest(
				"biz-outage",
				{ id: "req-outage-1", text: "Compare lunch prices.", action: "research" },
				{ decider: acceptDecider },
			);

			assert.equal(handled.request.state, "Done");
			assert.ok(warnings.length > 0, "a counts failure must be logged");
		} finally {
			await app.stop();
		}
	} finally {
		console.warn = originalWarn;
		rmSync(dir, { recursive: true, force: true });
	}
});

test("EVD-4: a request through the owner channel updates the shared counts", async () => {
	const dir = mkdtempSync(join(tmpdir(), "evd4-owner-"));
	const recorded: string[] = [];

	try {
		const app = await startRuntime({ dataDir: dir });
		try {
			app.counts.recordEvent = async (companyId, eventType) => {
				recorded.push(`${companyId}:${eventType}`);
			};
			await app.panel.initializePanel("biz-owner", makePanel("Serve fresh lunch fast."));

			const outcome = await app.owner.sendMessage("biz-owner", "Compare lunch prices.");

			assert.equal(outcome.request.state, "In progress");
			assert.deepEqual(recorded, ["biz-owner:request", "biz-owner:work_order"]);
		} finally {
			await app.stop();
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
