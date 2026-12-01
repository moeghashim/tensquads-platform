// Cordis plugin definition for the PiDurable adapter.
import type { Context } from "cordis";
import { createConfigSchema, isRecord, issue } from "../../schema.js";
import { createDurableService, type DurableService } from "./service.js";
import type { DurableClock, DurableFauxResponse, DurablePluginConfig } from "./types.js";

declare module "cordis" {
	interface Context {
		durable: DurableService;
	}
}

export const durableConfigSchema = createConfigSchema<DurablePluginConfig>((input) => {
	if (!isRecord(input)) {
		return issue("Durable plugin config must be an object.");
	}
	if (typeof input.dataDir !== "string" || input.dataDir.trim() === "") {
		return issue("Durable plugin config requires a non-empty dataDir string.", ["dataDir"]);
	}
	let clock: DurableClock | undefined;
	if (input.clock !== undefined) {
		if (
			!isRecord(input.clock) ||
			typeof input.clock.now !== "function" ||
			typeof input.clock.setTimer !== "function"
		) {
			return issue("Durable plugin clock must provide now() and setTimer() functions.", ["clock"]);
		}
		clock = input.clock as unknown as DurableClock;
	}
	let fauxResponses: readonly DurableFauxResponse[] | undefined;
	if (input.fauxResponses !== undefined) {
		if (!Array.isArray(input.fauxResponses)) {
			return issue("Durable plugin fauxResponses must be an array.", ["fauxResponses"]);
		}
		fauxResponses = input.fauxResponses as readonly DurableFauxResponse[];
	}
	return {
		dataDir: input.dataDir.trim(),
		...(clock ? { clock } : {}),
		...(fauxResponses ? { fauxResponses } : {}),
	};
});

export const durablePlugin = {
	name: "durable",
	provide: "durable",
	Config: durableConfigSchema,
	apply(ctx: Context, config: DurablePluginConfig): void {
		ctx.provide("durable", createDurableService(ctx, config));
	},
};

export type { DurableService } from "./service.js";
export type {
	CommitPanelWithDecisionInput,
	DurableCancelTimer,
	DurableClock,
	DurableDecisionEntry,
	DurableFauxResponse,
	DurableJobResult,
	DurablePluginConfig,
	DurableSetTimer,
	DurableToolDefinition,
	MachuSignalPayload,
	MachuTaskInput,
	MachuTaskInspection,
	MachuTaskOutcome,
	MachuTaskStatus,
} from "./types.js";
