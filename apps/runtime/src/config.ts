// Runtime configuration loader.
import { readFileSync } from "node:fs";
import type { CountsPluginConfig } from "./plugins/counts/index.js";
import type { DurablePluginConfig } from "./plugins/durable/index.js";
import type { MachuPluginConfig } from "./plugins/machu.js";
import type { OwnerPluginConfig } from "./plugins/owner.js";
import type { PanelPluginConfig } from "./plugins/panel.js";
import type { PetraPluginConfig } from "./plugins/petra.js";
import type { RecordsPluginConfig } from "./plugins/records.js";
import { isRecord } from "./schema.js";

export interface RuntimeConfig {
	readonly dataDir: string;
	readonly counts?: CountsPluginConfig;
	readonly durable?: Omit<DurablePluginConfig, "dataDir">;
	readonly panel?: PanelPluginConfig;
	readonly records?: RecordsPluginConfig;
	readonly machu?: MachuPluginConfig;
	readonly petra?: PetraPluginConfig;
	readonly owner?: OwnerPluginConfig;
}

function readEnvCountsConfig(): CountsPluginConfig | undefined {
	const url = process.env.NEON_DATABASE_URL ?? process.env.DATABASE_URL;
	if (url && url.trim() !== "") {
		return { connectionString: url.trim() };
	}
	return undefined;
}

function loadRuntimeConfigFromFile(resolvedPath: string, envCounts?: CountsPluginConfig): RuntimeConfig {
	const raw = readFileSync(resolvedPath, "utf8");
	const parsed: unknown = JSON.parse(raw);
	if (!isRecord(parsed) || typeof parsed.dataDir !== "string" || parsed.dataDir.trim() === "") {
		throw new Error(`Runtime config file "${resolvedPath}" must include a non-empty "dataDir" string.`);
	}
	const counts = isRecord(parsed.counts) ? (parsed.counts as CountsPluginConfig) : envCounts;
	return {
		dataDir: parsed.dataDir.trim(),
		...(counts ? { counts } : {}),
		...(isRecord(parsed.machu) ? { machu: parsed.machu as MachuPluginConfig } : {}),
		...(isRecord(parsed.petra) ? { petra: parsed.petra as PetraPluginConfig } : {}),
	};
}

export function loadRuntimeConfig(configPath?: string): RuntimeConfig {
	const envCounts = readEnvCountsConfig();
	const resolvedPath = configPath ?? process.env.TENSQUADS_CONFIG;
	if (resolvedPath) {
		return loadRuntimeConfigFromFile(resolvedPath, envCounts);
	}

	const envDataDir = process.env.TENSQUADS_DATA_DIR;
	if (envDataDir && envDataDir.trim() !== "") {
		return {
			dataDir: envDataDir.trim(),
			...(envCounts ? { counts: envCounts } : {}),
		};
	}

	throw new Error("Provide a config file path, TENSQUADS_CONFIG, or TENSQUADS_DATA_DIR.");
}
