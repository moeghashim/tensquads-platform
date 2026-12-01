// Types for demo Machu, the research bot.

export const MACHU_ID = "machu" as const;

// States of a runtime-free demo Machu job.
export const MACHU_JOB_STATUSES = ["running", "done", "aborted"] as const;
export type MachuJobStatus = (typeof MACHU_JOB_STATUSES)[number];

// Optional outside call hooks. Demo Machu never calls them. MCH-11.
export interface MachuDeps {
	readonly fetch?: (...args: readonly unknown[]) => unknown;
	readonly callTool?: (...args: readonly unknown[]) => unknown;
}

// Error thrown when a Machu job state transition is not allowed.
export class MachuError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "MachuError";
	}
}
