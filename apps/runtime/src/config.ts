// Runtime configuration loader.
import { readFileSync } from "node:fs";
import type { DurablePluginConfig } from "./plugins/durable/index.js";
import type { MachuPluginConfig } from "./plugins/machu.js";
import type { OwnerPluginConfig } from "./plugins/owner.js";
import type { PanelPluginConfig } from "./plugins/panel.js";
import type { PetraPluginConfig } from "./plugins/petra.js";
import type { RecordsPluginConfig } from "./plugins/records.js";
import { isRecord } from "./schema.js";

export interface RuntimeConfig {
	readonly dataDir: string;
	readonly durable?: Omit<DurablePluginConfig, "dataDir">;
	readonly panel?: PanelPluginConfig;
	readonly records?: RecordsPluginConfig;
	readonly machu?: MachuPluginConfig;
	readonly petra?: PetraPluginConfig;
	readonly owner?: OwnerPluginConfig;
}

export function loadRuntimeConfig(configPath?: string): RuntimeConfig {
	const resolvedPath = configPath ?? process.env.TENSQUADS_CONFIG;
	if (resolvedPath) {
		const raw = readFileSync(resolvedPath, "utf8");
		const parsed: unknown = JSON.parse(raw);
		if (!isRecord(parsed) || typeof parsed.dataDir !== "string" || parsed.dataDir.trim() === "") {
			throw new Error(`Runtime config file "${resolvedPath}" must include a non-empty "dataDir" string.`);
		}
		return {
			dataDir: parsed.dataDir.trim(),
			...(isRecord(parsed.machu) ? { machu: parsed.machu as MachuPluginConfig } : {}),
			...(isRecord(parsed.petra) ? { petra: parsed.petra as PetraPluginConfig } : {}),
		};
	}

	const envDataDir = process.env.TENSQUADS_DATA_DIR;
	if (envDataDir && envDataDir.trim() !== "") {
		return { dataDir: envDataDir.trim() };
	}

	throw new Error("Provide a config file path, TENSQUADS_CONFIG, or TENSQUADS_DATA_DIR.");
}
