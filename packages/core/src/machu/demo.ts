// Demo Machu implementation for version 1.
// Covers MCH-11, MCH-6 and the runtime-free abort transition for MCH-9.
import { type BotResult, validateBotResult, validateWorkOrder, type WorkOrder } from "../contract/index.js";
import { type MachuDeps, MachuError, type MachuJobStatus } from "./types.js";

// Fixed demo result returned for each valid work order. MCH-11, MCH-6.
export const DEMO_MACHU_RESULT: BotResult = Object.freeze({
	findings: Object.freeze([
		Object.freeze({
			text: "Nearby cafes promote a weekday lunch set menu at 12 USD.",
			source: "https://demo.tensquads.local/machu/sources/weekday-lunch-menu",
		}),
		Object.freeze({
			text: "Local customer reviews praise fast table turn between 12:00 and 14:00.",
			source: "https://demo.tensquads.local/machu/sources/local-reviews-summary",
		}),
	]),
	proposedPanelChange: Object.freeze({
		field: "marketPosition",
		summary: "Competitors win weekday traffic with a fixed-price lunch menu.",
	}),
});

function cloneDemoResult(): BotResult {
	return {
		findings: DEMO_MACHU_RESULT.findings.map((finding) => ({
			text: finding.text,
			source: finding.source,
		})),
		...(DEMO_MACHU_RESULT.proposedPanelChange
			? {
					proposedPanelChange: {
						field: DEMO_MACHU_RESULT.proposedPanelChange.field,
						summary: DEMO_MACHU_RESULT.proposedPanelChange.summary,
					},
				}
			: {}),
	};
}

// Validate a Machu report and refuse any finding without a source. MCH-6.
export function validateMachuReport(input: unknown): BotResult {
	return validateBotResult(input);
}

// Run demo Machu on a work order and return the fixed result. Calls no outside tool. MCH-11.
export function runDemoMachu(order: unknown, _deps?: MachuDeps): BotResult {
	validateWorkOrder(order);
	return validateMachuReport(cloneDemoResult());
}

// Runtime-free demo job that supports aborting a running job. MCH-9, MCH-11.
export class DemoMachuJob {
	readonly workOrder: WorkOrder;
	#status: MachuJobStatus = "running";

	constructor(workOrder: WorkOrder) {
		this.workOrder = workOrder;
	}

	get status(): MachuJobStatus {
		return this.#status;
	}

	// Stop a running demo job and move it to aborted. MCH-9.
	abort(): void {
		if (this.#status === "done") {
			throw new MachuError("Cannot abort a finished Machu job.");
		}
		this.#status = "aborted";
	}

	// Finish a running demo job and return the fixed result. MCH-11.
	complete(): BotResult {
		if (this.#status === "aborted") {
			throw new MachuError("Cannot complete an aborted Machu job.");
		}
		if (this.#status === "done") {
			throw new MachuError("Machu job is already done.");
		}
		this.#status = "done";
		return validateMachuReport(cloneDemoResult());
	}
}

// Start a running demo Machu job for a validated work order. MCH-9, MCH-11.
export function startDemoMachuJob(order: unknown, _deps?: MachuDeps): DemoMachuJob {
	const validOrder = validateWorkOrder(order);
	return new DemoMachuJob(validOrder);
}
