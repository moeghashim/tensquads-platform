// Cordis plugin for the shared Neon/Postgres counts database (EVD-4, decision 13).
import type { Context } from "cordis";
import { createConfigSchema, isRecord, issue } from "../../schema.js";
import { PostgresCountsStore } from "./postgres-store.js";
import type { CompanyEventCounts, CountsEventType, CountsPluginConfig, CountsService, SystemCounts } from "./types.js";

declare module "cordis" {
	interface Context {
		counts: CountsService;
	}
}

export const countsConfigSchema = createConfigSchema<CountsPluginConfig>((input) => {
	if (input === undefined) {
		return {};
	}
	if (!isRecord(input)) {
		return issue("Counts plugin config must be an object.");
	}
	if (input.connectionString !== undefined) {
		if (typeof input.connectionString !== "string" || input.connectionString.trim() === "") {
			return issue("Counts connectionString must be a non-empty Postgres URL.", ["connectionString"]);
		}
		const trimmed = input.connectionString.trim();
		if (!trimmed.startsWith("postgres://") && !trimmed.startsWith("postgresql://")) {
			return issue("Counts connectionString must start with postgres:// or postgresql://.", ["connectionString"]);
		}
		return { connectionString: trimmed };
	}
	return {};
});

function createUnconfiguredCountsService(): CountsService {
	const notConfigured = (): never => {
		throw new Error(
			"Shared counts database is not configured. Provide counts.connectionString or set NEON_DATABASE_URL.",
		);
	};
	return {
		isConfigured: false,
		async ready(): Promise<void> {},
		async recordEvent(_companyId: string, _eventType: CountsEventType, _delta?: number): Promise<void> {},
		async getCompanyCounts(_companyId: string): Promise<CompanyEventCounts> {
			return notConfigured();
		},
		async getSystemCounts(): Promise<SystemCounts> {
			return notConfigured();
		},
	};
}

function createCountsService(ctx: Context, config: CountsPluginConfig): CountsService {
	if (!config.connectionString) {
		return createUnconfiguredCountsService();
	}

	const store = new PostgresCountsStore(config.connectionString);
	ctx.effect(() => async () => {
		await store.close();
	});

	return {
		isConfigured: true,
		ready: () => store.ready(),
		recordEvent: (companyId, eventType, delta) => store.recordEvent(companyId, eventType, delta),
		getCompanyCounts: (companyId) => store.getCompanyCounts(companyId),
		getSystemCounts: () => store.getSystemCounts(),
	};
}

export const countsPlugin = {
	name: "counts",
	provide: "counts",
	Config: countsConfigSchema,
	apply(ctx: Context, config: CountsPluginConfig): void {
		ctx.provide("counts", createCountsService(ctx, config));
	},
};

export { SHARED_COUNTS_SCHEMA_SQL } from "./schema.js";
export {
	COUNTS_EVENT_TYPES,
	type CompanyEventCounts,
	type CountsEventType,
	type CountsPluginConfig,
	type CountsService,
	type SystemCounts,
} from "./types.js";
