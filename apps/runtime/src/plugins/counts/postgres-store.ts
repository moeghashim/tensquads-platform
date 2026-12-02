// Postgres-backed store for shared company, owner and event counts (EVD-4, decision 13).
// Compatible with Neon serverless Postgres and local PostgreSQL over standard connection strings.
import { Pool } from "pg";
import { SHARED_COUNTS_SCHEMA_SQL } from "./schema.js";
import { COUNTS_EVENT_TYPES, type CompanyEventCounts, type CountsEventType, type SystemCounts } from "./types.js";

const VALID_EVENT_TYPES: ReadonlySet<string> = new Set(COUNTS_EVENT_TYPES);

function assertNonEmptyId(value: string, label: string): string {
	if (typeof value !== "string" || value.trim() === "") {
		throw new Error(`${label} must be a non-empty string.`);
	}
	return value.trim();
}

function assertEventType(eventType: CountsEventType): CountsEventType {
	if (!VALID_EVENT_TYPES.has(eventType)) {
		throw new Error(`Unknown counts event type "${String(eventType)}".`);
	}
	return eventType;
}

function assertPositiveInteger(value: number): number {
	if (!Number.isInteger(value) || value <= 0) {
		throw new Error(`Event count delta must be a positive integer. Received ${String(value)}.`);
	}
	return value;
}

function toCountMap(rows: ReadonlyArray<{ event_type: string; total: string }>): Record<CountsEventType, number> {
	const totals: Record<CountsEventType, number> = {
		request: 0,
		work_order: 0,
		waiting_request: 0,
		failed_run: 0,
	};
	for (const row of rows) {
		if (VALID_EVENT_TYPES.has(row.event_type)) {
			totals[row.event_type as CountsEventType] = Number(row.total);
		}
	}
	return totals;
}

export class PostgresCountsStore {
	readonly #pool: Pool;
	#schemaReady: Promise<void> | undefined;
	#closed = false;

	constructor(connectionString: string) {
		this.#pool = new Pool({ connectionString });
	}

	async ready(): Promise<void> {
		if (!this.#schemaReady) {
			this.#schemaReady = this.#pool.query(SHARED_COUNTS_SCHEMA_SQL).then(() => undefined);
		}
		await this.#schemaReady;
	}

	async recordEvent(companyId: string, eventType: CountsEventType, delta = 1): Promise<void> {
		const id = assertNonEmptyId(companyId, "companyId");
		const kind = assertEventType(eventType);
		const step = assertPositiveInteger(delta);
		await this.ready();

		const client = await this.#pool.connect();
		try {
			await client.query("BEGIN");
			await client.query("INSERT INTO companies (company_id) VALUES ($1) ON CONFLICT (company_id) DO NOTHING", [id]);
			await client.query(
				`INSERT INTO event_counts (company_id, event_type, count, updated_at)
				 VALUES ($1, $2, $3, NOW())
				 ON CONFLICT (company_id, event_type)
				 DO UPDATE SET count = event_counts.count + EXCLUDED.count, updated_at = NOW()`,
				[id, kind, step],
			);
			await client.query("COMMIT");
		} catch (error) {
			await client.query("ROLLBACK");
			throw error;
		} finally {
			client.release();
		}
	}

	async getCompanyCounts(companyId: string): Promise<CompanyEventCounts> {
		const id = assertNonEmptyId(companyId, "companyId");
		await this.ready();

		const res = await this.#pool.query<{ event_type: string; total: string }>(
			"SELECT event_type, count::text AS total FROM event_counts WHERE company_id = $1",
			[id],
		);
		const totals = toCountMap(res.rows);
		return {
			companyId: id,
			requests: totals.request,
			workOrders: totals.work_order,
			waitingRequests: totals.waiting_request,
			failedRuns: totals.failed_run,
		};
	}

	async getSystemCounts(): Promise<SystemCounts> {
		await this.ready();

		const [companiesRes, ownersRes, eventsRes] = await Promise.all([
			this.#pool.query<{ total: string }>("SELECT COUNT(*)::text AS total FROM companies"),
			this.#pool.query<{ total: string }>("SELECT COUNT(*)::text AS total FROM owners"),
			this.#pool.query<{ event_type: string; total: string }>(
				"SELECT event_type, COALESCE(SUM(count), 0)::text AS total FROM event_counts GROUP BY event_type",
			),
		]);
		const totals = toCountMap(eventsRes.rows);
		return {
			companies: Number(companiesRes.rows[0]?.total ?? "0"),
			owners: Number(ownersRes.rows[0]?.total ?? "0"),
			requests: totals.request,
			workOrders: totals.work_order,
			waitingRequests: totals.waiting_request,
			failedRuns: totals.failed_run,
		};
	}

	async close(): Promise<void> {
		if (this.#closed) {
			return;
		}
		this.#closed = true;
		await this.#pool.end();
	}
}
