// Cordis plugin for demo Machu durable tasks.
// Wraps @tensquads-platform/core Machu validation and runs jobs on the durable plugin (MCH-9, MCH-10, MCH-11).
import { type BotResult, validateMachuReport, validateWorkOrder, type WorkOrder } from "@tensquads-platform/core";
import type { Context } from "cordis";
import { createConfigSchema, isRecord, issue } from "../schema.js";
import type { MachuSignalPayload, MachuTaskInspection, MachuTaskOutcome } from "./durable/index.js";

export interface MachuPluginConfig {
	readonly defaultTimeoutMs?: number;
}

export interface StartMachuJobOptions {
	readonly waitForSignal?: boolean;
	readonly timeoutMs?: number;
}

export interface MachuService {
	startJob(
		businessId: string,
		workOrder: WorkOrder,
		options?: StartMachuJobOptions,
	): Promise<{ readonly taskId: string }>;
	deliverSignal(
		businessId: string,
		taskId: string,
		payload: MachuSignalPayload,
	): Promise<"delivered" | "closed" | "unknown">;
	abortJob(businessId: string, taskId: string): Promise<"marked" | "terminal" | "unknown">;
	getJobState(businessId: string, taskId: string): Promise<MachuTaskInspection | undefined>;
	waitForJob(businessId: string, taskId: string): Promise<MachuTaskOutcome>;
	runJob(businessId: string, workOrder: WorkOrder): Promise<BotResult>;
}

declare module "cordis" {
	interface Context {
		machu: MachuService;
	}
}

export const machuConfigSchema = createConfigSchema<MachuPluginConfig>((input) => {
	if (input === undefined) {
		return {};
	}
	if (!isRecord(input)) {
		return issue("Machu plugin config must be an object.");
	}
	if (input.defaultTimeoutMs !== undefined) {
		if (
			typeof input.defaultTimeoutMs !== "number" ||
			!Number.isFinite(input.defaultTimeoutMs) ||
			input.defaultTimeoutMs <= 0
		) {
			return issue("Machu defaultTimeoutMs must be a positive number.", ["defaultTimeoutMs"]);
		}
		return { defaultTimeoutMs: input.defaultTimeoutMs };
	}
	return {};
});

function createMachuService(ctx: Context, config: MachuPluginConfig): MachuService {
	async function startJob(
		businessId: string,
		workOrder: WorkOrder,
		options?: StartMachuJobOptions,
	): Promise<{ readonly taskId: string }> {
		const validOrder = validateWorkOrder(workOrder);
		const timeoutMs = options?.timeoutMs ?? (options?.waitForSignal ? config.defaultTimeoutMs : undefined);
		const taskId = await ctx.durable.startMachuTask(businessId, {
			workOrder: validOrder,
			waitForSignal: options?.waitForSignal ?? false,
			...(timeoutMs !== undefined ? { timeoutMs } : {}),
		});
		return { taskId };
	}

	async function waitForJob(businessId: string, taskId: string): Promise<MachuTaskOutcome> {
		const outcome = await ctx.durable.waitForMachuTask(businessId, taskId);
		if (outcome.status === "completed") {
			return {
				...outcome,
				result: validateMachuReport(outcome.result),
			};
		}
		return outcome;
	}

	return {
		startJob,

		async deliverSignal(
			businessId: string,
			taskId: string,
			payload: MachuSignalPayload,
		): Promise<"delivered" | "closed" | "unknown"> {
			return ctx.durable.signalMachuTask(businessId, taskId, payload);
		},

		async abortJob(businessId: string, taskId: string): Promise<"marked" | "terminal" | "unknown"> {
			return ctx.durable.abortMachuTask(businessId, taskId);
		},

		async getJobState(businessId: string, taskId: string): Promise<MachuTaskInspection | undefined> {
			return ctx.durable.getMachuTaskState(businessId, taskId);
		},

		waitForJob,

		async runJob(businessId: string, workOrder: WorkOrder): Promise<BotResult> {
			const { taskId } = await startJob(businessId, workOrder);
			const outcome = await waitForJob(businessId, taskId);
			if (outcome.status !== "completed") {
				const detail = outcome.status === "failed" ? outcome.errorMessage : "aborted";
				throw new Error(`Machu job "${taskId}" did not complete: ${detail}`);
			}
			return outcome.result;
		},
	};
}

export const machuPlugin = {
	name: "machu",
	provide: "machu",
	inject: ["durable", "records"],
	Config: machuConfigSchema,
	apply(ctx: Context, config: MachuPluginConfig): void {
		ctx.provide("machu", createMachuService(ctx, config));
	},
};
