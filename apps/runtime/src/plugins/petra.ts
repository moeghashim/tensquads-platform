// Cordis plugin for Petra's request path.
// Wraps @tensquads-platform/core PetraRequestPath, gives work orders to Machu, and reads results.
import {
	type BotResult,
	DEFAULT_CONFIDENCE_THRESHOLD,
	type OwnerMessage,
	type OwnerRequest,
	PetraRequestPath,
	type RequestDecider,
	type RequestRecord,
} from "@tensquads-platform/core";
import type { Context } from "cordis";
import { createConfigSchema, isRecord, issue } from "../schema.js";
import type { CountsEventType } from "./counts/index.js";

export interface PetraPluginConfig {
	readonly confidenceThreshold?: number;
	readonly decider?: RequestDecider;
}

export interface PetraHandleOptions {
	readonly decider?: RequestDecider;
	readonly now?: () => string;
}

export interface PetraHandleResult {
	readonly request: RequestRecord;
	readonly result?: BotResult;
	readonly messages: readonly OwnerMessage[];
}

export interface PetraService {
	getMessages(businessId: string): readonly OwnerMessage[];
	handleRequest(businessId: string, request: OwnerRequest, options?: PetraHandleOptions): Promise<PetraHandleResult>;
}

declare module "cordis" {
	interface Context {
		petra: PetraService;
	}
}

export const petraConfigSchema = createConfigSchema<PetraPluginConfig>((input) => {
	if (input === undefined) {
		return {};
	}
	if (!isRecord(input)) {
		return issue("Petra plugin config must be an object.");
	}
	let confidenceThreshold: number | undefined;
	if (input.confidenceThreshold !== undefined) {
		if (
			typeof input.confidenceThreshold !== "number" ||
			!Number.isFinite(input.confidenceThreshold) ||
			input.confidenceThreshold < 0 ||
			input.confidenceThreshold > 1
		) {
			return issue("Petra confidenceThreshold must be a number between 0 and 1.", ["confidenceThreshold"]);
		}
		confidenceThreshold = input.confidenceThreshold;
	}
	let decider: RequestDecider | undefined;
	if (input.decider !== undefined) {
		if (typeof input.decider !== "function") {
			return issue("Petra decider must be a function.", ["decider"]);
		}
		decider = input.decider as RequestDecider;
	}
	return {
		...(confidenceThreshold !== undefined ? { confidenceThreshold } : {}),
		...(decider ? { decider } : {}),
	};
});

// A count is a side record. A failure of the counts database must not fail the owner's request.
async function countEvent(ctx: Context, businessId: string, eventType: CountsEventType): Promise<void> {
	try {
		await ctx.counts.recordEvent(businessId, eventType);
	} catch (error) {
		console.warn(`Could not record the "${eventType}" count for "${businessId}".`, error);
	}
}

async function recordSubmissionCounts(ctx: Context, businessId: string, submitted: RequestRecord): Promise<void> {
	await countEvent(ctx, businessId, "request");
	if (submitted.state === "Waiting for owner" || submitted.state === "Queued") {
		await countEvent(ctx, businessId, "waiting_request");
	} else if (submitted.state === "Failed") {
		await countEvent(ctx, businessId, "failed_run");
	}
}

async function runActiveBotJob(
	ctx: Context,
	businessId: string,
	engine: PetraRequestPath,
	submitted: RequestRecord,
): Promise<{ readonly request: RequestRecord; readonly result?: BotResult }> {
	if (submitted.state !== "In progress" || !submitted.workOrder) {
		return { request: submitted };
	}
	await countEvent(ctx, businessId, "work_order");
	try {
		const result = await ctx.machu.runJob(businessId, submitted.workOrder);
		const request = engine.completeBotJob(submitted.targetBot);
		return { request, result };
	} catch (error) {
		engine.failBotJob(submitted.targetBot);
		await countEvent(ctx, businessId, "failed_run");
		throw error;
	}
}

function createPetraService(ctx: Context, config: PetraPluginConfig): PetraService {
	const messagesByBusiness = new Map<string, OwnerMessage[]>();

	return {
		getMessages(businessId: string): readonly OwnerMessage[] {
			return [...(messagesByBusiness.get(businessId) ?? [])];
		},

		async handleRequest(
			businessId: string,
			request: OwnerRequest,
			options?: PetraHandleOptions,
		): Promise<PetraHandleResult> {
			const decider = options?.decider ?? config.decider;
			if (!decider) {
				throw new Error("Petra requires an injected decider function. No live model is called in this version.");
			}
			const panelApproval = await ctx.panel.getMachine(businessId);
			const recordStore = ctx.records.createStore(businessId);
			const engine = new PetraRequestPath({
				panelApproval,
				decider,
				recordStore,
				confidenceThreshold: config.confidenceThreshold ?? DEFAULT_CONFIDENCE_THRESHOLD,
				...(options?.now ? { now: options.now } : {}),
			});

			const submitted = await engine.submitRequest(request);
			await recordSubmissionCounts(ctx, businessId, submitted);
			const completed = await runActiveBotJob(ctx, businessId, engine, submitted);

			const messages = engine.getMessagesForRequest(request.id);
			const existing = messagesByBusiness.get(businessId) ?? [];
			existing.push(...messages);
			messagesByBusiness.set(businessId, existing);

			return {
				request: completed.request,
				...(completed.result ? { result: completed.result } : {}),
				messages,
			};
		},
	};
}

export const petraPlugin = {
	name: "petra",
	provide: "petra",
	inject: ["counts", "panel", "records", "machu"],
	Config: petraConfigSchema,
	apply(ctx: Context, config: PetraPluginConfig): void {
		ctx.provide("petra", createPetraService(ctx, config));
	},
};
