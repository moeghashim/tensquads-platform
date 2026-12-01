// Types and constants for the business control panel.

export const PANEL_PARTS = [
	"mission",
	"goals",
	"stage",
	"limits",
	"marketPosition",
	"openWork",
	"performance",
] as const;

export type PanelPart = (typeof PANEL_PARTS)[number];

export const STAGES = ["New", "Growing", "Steady"] as const;

export type Stage = (typeof STAGES)[number];

export const MEASURE_DIRECTIONS = ["higher-is-better", "lower-is-better"] as const;

export type MeasureDirection = (typeof MEASURE_DIRECTIONS)[number];

export const MEASURE_TRENDS = ["up", "flat", "down"] as const;

export type MeasureTrend = (typeof MEASURE_TRENDS)[number];

export const MEASURE_STATUSES = ["on track", "at risk", "off track"] as const;

export type MeasureStatus = (typeof MEASURE_STATUSES)[number];

export interface Goal {
	readonly id: string;
	readonly title: string;
}

export interface RankedGoal extends Goal {
	readonly rank: number;
	readonly weight: number;
}

export interface Limits {
	readonly monthlyBudget: number;
	readonly actionsNeedingApproval: readonly string[];
	readonly neverAllowedActions: readonly string[];
}

export interface OpenWorkItem {
	readonly id: string;
	readonly bot: string;
	readonly task: string;
	readonly goalId?: string;
}

export interface MeasureEntry {
	readonly value: number;
	readonly date: string;
}

export interface Measure {
	readonly goalId: string;
	readonly target: number;
	readonly currentValue: number;
	readonly direction: MeasureDirection;
	readonly trend: MeasureTrend;
	readonly status: MeasureStatus;
	readonly history: readonly MeasureEntry[];
}

export interface Panel {
	readonly mission: string;
	readonly goals: readonly Goal[];
	readonly stage: Stage;
	readonly limits: Limits;
	readonly marketPosition: readonly string[];
	readonly openWork: readonly OpenWorkItem[];
	readonly performance: readonly Measure[];
}

export type ValidationResult<T> =
	| { readonly ok: true; readonly value: T }
	| { readonly ok: false; readonly errors: readonly string[] };
