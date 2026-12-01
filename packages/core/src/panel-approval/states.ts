// Canonical state names shared with models/PanelApproval.states.json and models/PanelApproval.tla.

export const PANEL_APPROVAL_MODEL_NAME = "PanelApproval" as const;

export const PANEL_APPROVAL_STATES = ["Idle", "Proposed", "Approved", "Declined"] as const;

export type PanelApprovalState = (typeof PANEL_APPROVAL_STATES)[number];
