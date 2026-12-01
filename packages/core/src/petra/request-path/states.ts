// Canonical state names shared with models/petra_request.states.json and models/petra_request.tla.

export const PETRA_REQUEST_MODEL_NAME = "petra_request" as const;

export const PETRA_REQUEST_STATES = [
	"Received",
	"Waiting for owner",
	"Queued",
	"In progress",
	"Done",
	"Declined",
	"Failed",
] as const;

export type PetraRequestState = (typeof PETRA_REQUEST_STATES)[number];

// Final states for a request. REQ-9.
export const PETRA_TERMINAL_STATES = ["Done", "Declined", "Failed"] as const;

export type PetraTerminalState = (typeof PETRA_TERMINAL_STATES)[number];

// Closed list of valid final answers on the request path. REQ-7.
export const PETRA_REQUEST_ANSWERS = ["do it now", "queue it", "ask the owner", "decline"] as const;

export type PetraRequestAnswer = (typeof PETRA_REQUEST_ANSWERS)[number];

// Confidence threshold from decision 6. REQ-3.
export const DEFAULT_CONFIDENCE_THRESHOLD = 0.9;

export const DEFAULT_TARGET_BOT = "machu" as const;
