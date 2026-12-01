// Shared state names for models/petra_trigger.states.json and models/petra_trigger.tla.

export const PETRA_TRIGGER_MODEL_NAME = "petra_trigger" as const;

export const PETRA_TRIGGER_STATES = ["Idle", "Reading result", "Waiting for owner", "Done", "Declined"] as const;

export type PetraTriggerState = (typeof PETRA_TRIGGER_STATES)[number];

export const PETRA_TRIGGER_TERMINAL_STATES = ["Done", "Declined"] as const;

export type PetraTriggerTerminalState = (typeof PETRA_TRIGGER_TERMINAL_STATES)[number];

// Closed list of valid final answers on the trigger path. TRG-4.
export const PETRA_TRIGGER_ANSWERS = [
	"update the panel",
	"start new work",
	"tell the owner",
	"only record it",
] as const;

export type PetraTriggerAnswer = (typeof PETRA_TRIGGER_ANSWERS)[number];

// Closed list of owner message levels. TRG-5.
export const OWNER_MESSAGE_LEVELS = ["record only", "weekly summary", "tell now", "ask for a decision"] as const;

export type OwnerMessageLevel = (typeof OWNER_MESSAGE_LEVELS)[number];

// Required proposed action when the panel holds no cause. TRG-7.
export const RESEARCH_PROPOSED_ACTION = "start research" as const;

// Placeholder text when the panel holds no cause. TRG-7.
export const UNKNOWN_PERFORMANCE_CAUSE = "Not on the panel" as const;
