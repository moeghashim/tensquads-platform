// Cordis plugin for decision and cost records.
// Wraps @tensquads-platform/core records and persists them through the durable plugin.
import {
	type CostRecord,
	createCostRecord,
	createDecisionRecord,
	type DecisionRecord,
	type RecordStore,
} from "@tensquads-platform/core";
import type { Context } from "cordis";
import { createConfigSchema, isRecord, issue } from "../schema.js";
import type { DurableDecisionEntry } from "./durable/index.js";

export type RecordsPluginConfig = Record<string, never>;

export interface RecordsService {
	appendDecision(businessId: string, input: DecisionRecord): Promise<{ readonly entryId: string }>;
	readDecisions(businessId: string): Promise<readonly DurableDecisionEntry[]>;
	appendCost(businessId: string, input: CostRecord): Promise<void>;
	readCosts(businessId: string): Promise<readonly CostRecord[]>;
	readCostByJobId(businessId: string, jobId: string): Promise<CostRecord | undefined>;
	createStore(businessId: string): RecordStore;
}

declare module "cordis" {
	interface Context {
		records: RecordsService;
	}
}

export const recordsConfigSchema = createConfigSchema<RecordsPluginConfig>((input) => {
	if (input === undefined) {
		return {};
	}
	if (!isRecord(input)) {
		return issue("Records plugin config must be an object.");
	}
	return {};
});

function createRecordsService(ctx: Context): RecordsService {
	async function appendDecision(businessId: string, input: DecisionRecord): Promise<{ readonly entryId: string }> {
		const valid = createDecisionRecord(input);
		return ctx.durable.appendDecision(businessId, valid);
	}

	async function readDecisions(businessId: string): Promise<readonly DurableDecisionEntry[]> {
		return ctx.durable.readDecisions(businessId);
	}

	async function appendCost(businessId: string, input: CostRecord): Promise<void> {
		const valid = createCostRecord(input);
		await ctx.durable.appendCost(businessId, valid);
	}

	async function readCosts(businessId: string): Promise<readonly CostRecord[]> {
		return ctx.durable.readCosts(businessId);
	}

	async function readCostByJobId(businessId: string, jobId: string): Promise<CostRecord | undefined> {
		const costs = await readCosts(businessId);
		return costs.find((item) => item.jobId === jobId);
	}

	return {
		appendDecision,
		readDecisions,
		appendCost,
		readCosts,
		readCostByJobId,
		createStore(businessId: string): RecordStore {
			return {
				appendDecision: async (record) => {
					await appendDecision(businessId, record);
				},
				readDecisions: async () => {
					const entries = await readDecisions(businessId);
					return entries.map((item) => item.record);
				},
				appendCost: async (record) => {
					await appendCost(businessId, record);
				},
				readCosts: () => readCosts(businessId),
				readCostByJobId: (jobId) => readCostByJobId(businessId, jobId),
			};
		},
	};
}

export const recordsPlugin = {
	name: "records",
	provide: "records",
	inject: ["durable"],
	Config: recordsConfigSchema,
	apply(ctx: Context, _config: RecordsPluginConfig): void {
		ctx.provide("records", createRecordsService(ctx));
	},
};
