// PiDurable document, entry, signal and task definitions.
// Only files inside apps/runtime/src/plugins/durable/ import @earendil-works/*.
import { defineDoc, defineEntry, defineSignal, defineTask, type JsonObject } from "@earendil-works/pi-durable";
import { obj, str } from "@earendil-works/pi-schema";
import {
	type BotResult,
	type CostRecord,
	type DecisionRecord,
	type Panel,
	runDemoMachu,
	type WorkOrder,
} from "@tensquads-platform/core";

export type StoredPanelDoc = {
	initialized: boolean;
	version: number;
	content: JsonObject | null;
};

export const ControlPanelDoc = defineDoc<StoredPanelDoc>({
	kind: "tensquads.control-panel",
	version: 1,
	scope: "conversation",
	history: "rewindable",
	fork: "asOf",
	initial: () => ({ initialized: false, version: 0, content: null }),
	checkpointWhen: () => false,
});

export type StoredDecisionData = {
	question: string;
	answer: string;
	confidence: number;
	decidedBy: string;
	panelVersion: number;
	time: string;
};

export const DecisionEntry = defineEntry<StoredDecisionData>("tensquads.decision");

export type StoredCostData = {
	jobId: string;
	bot: string;
	amount: number;
	unit: string;
	time: string;
};

export const CostEntry = defineEntry<StoredCostData>("tensquads.cost");

export const MachuSlowToolSignal = defineSignal({
	name: "tensquads.machu.slow-tool",
	version: 1,
	schema: obj({ payload: str() }),
});

export type MachuDurableTaskInput = {
	workOrder: JsonObject;
	waitForSignal: boolean;
	timeoutMs?: number;
};

export type MachuDurableTaskCheckpoint = { phase: "start" } | { phase: "handle" };

export type MachuDurableTaskResult = {
	result: JsonObject;
	wakeReason?: string;
	signalPayload?: string;
};

export function toJsonObject<T>(value: T): JsonObject {
	return structuredClone(value) as unknown as JsonObject;
}

export function fromStoredDecision(data: StoredDecisionData): DecisionRecord {
	return {
		question: data.question,
		answer: data.answer,
		confidence: data.confidence,
		decidedBy: data.decidedBy as DecisionRecord["decidedBy"],
		panelVersion: data.panelVersion,
		time: data.time,
	};
}

export function toStoredDecision(record: DecisionRecord): StoredDecisionData {
	return {
		question: record.question,
		answer: record.answer,
		confidence: record.confidence,
		decidedBy: record.decidedBy,
		panelVersion: record.panelVersion,
		time: record.time,
	};
}

export function fromStoredCost(data: StoredCostData): CostRecord {
	return {
		jobId: data.jobId,
		bot: data.bot,
		amount: data.amount,
		unit: data.unit,
		time: data.time,
	};
}

export function toStoredCost(record: CostRecord): StoredCostData {
	return {
		jobId: record.jobId,
		bot: record.bot,
		amount: record.amount,
		unit: record.unit,
		time: record.time,
	};
}

export function fromStoredPanel(content: JsonObject): Panel {
	return structuredClone(content) as unknown as Panel;
}

export function fromStoredBotResult(result: JsonObject): BotResult {
	return structuredClone(result) as unknown as BotResult;
}

export const MachuJobTask = defineTask<MachuDurableTaskInput, MachuDurableTaskCheckpoint, MachuDurableTaskResult>({
	name: "tensquads.machu.job",
	version: 1,
	initial: () => ({ phase: "start" }),
	phases: {
		start: (task, runtime, context) => {
			if (!task.input.waitForSignal) {
				const result = runDemoMachu(task.input.workOrder as unknown as WorkOrder);
				return runtime.commit(
					() => ({
						status: "terminal",
						outcome: {
							status: "completed",
							result: { result: toJsonObject(result) },
						},
					}),
					context,
				);
			}
			const until = task.input.timeoutMs !== undefined ? runtime.now() + task.input.timeoutMs : undefined;
			return runtime.commit(
				() => ({
					status: "sleeping",
					signals: [MachuSlowToolSignal.key("result")],
					...(until !== undefined ? { until } : {}),
					checkpoint: { phase: "handle" },
				}),
				context,
			);
		},
		handle: async (task, runtime, context) => {
			const signalState = await runtime.readSignal(MachuSlowToolSignal, "result", context);
			if (signalState?.kind === "value") {
				const result = runDemoMachu(task.input.workOrder as unknown as WorkOrder);
				await runtime.commit(
					() => ({
						status: "terminal",
						outcome: {
							status: "completed",
							result: {
								result: toJsonObject(result),
								...(task.state.wake?.reason !== undefined ? { wakeReason: task.state.wake.reason } : {}),
								signalPayload: signalState.value.payload,
							},
						},
					}),
					context,
				);
				return;
			}
			const reason = task.state.wake?.reason ?? "unknown";
			await runtime.commit(
				() => ({
					status: "terminal",
					outcome: {
						status: "failed",
						error: { message: `deadline expired (${reason})` },
					},
				}),
				context,
			);
		},
	},
	abort: (_task, runtime, context) =>
		runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context),
});
