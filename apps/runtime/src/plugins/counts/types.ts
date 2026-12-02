// Types for the shared Neon/Postgres counts plugin (EVD-4, decision 13).

export const COUNTS_EVENT_TYPES = ["request", "work_order", "waiting_request", "failed_run"] as const;

export type CountsEventType = (typeof COUNTS_EVENT_TYPES)[number];

export interface CountsPluginConfig {
	readonly connectionString?: string;
}

export interface SystemCounts {
	readonly companies: number;
	readonly owners: number;
	readonly requests: number;
	readonly workOrders: number;
	readonly waitingRequests: number;
	readonly failedRuns: number;
}

export interface CompanyEventCounts {
	readonly companyId: string;
	readonly requests: number;
	readonly workOrders: number;
	readonly waitingRequests: number;
	readonly failedRuns: number;
}

export interface CountsService {
	readonly isConfigured: boolean;
	ready(): Promise<void>;
	recordEvent(companyId: string, eventType: CountsEventType, delta?: number): Promise<void>;
	getCompanyCounts(companyId: string): Promise<CompanyEventCounts>;
	getSystemCounts(): Promise<SystemCounts>;
}
