// Types for the owner channel: OWN-1, OWN-2, OWN-3, OWN-4, OWN-5, OWN-7.
import type { BotId, PetraId } from "../contract/index.js";
import type { Goal, Limits, Panel, Stage } from "../panel/index.js";
import type { PanelSnapshot } from "../panel-approval/index.js";
import type { OwnerMessageKind, RequestRecord } from "../petra/request-path/index.js";

export const OWNER_ID = "owner" as const;
export type OwnerId = typeof OWNER_ID;

export type OwnerLocale = "en" | "ar";
export type OwnerDirection = "ltr" | "rtl";

export function getDirectionForLocale(locale: OwnerLocale): OwnerDirection {
	return locale === "ar" ? "rtl" : "ltr";
}

export type ApprovalKind = "action" | "panel_change";
export type ApprovalDecision = "approve" | "decline";
export type ApprovalStatus = "pending" | "approved" | "declined";

export interface PendingApproval {
	readonly approvalId: string;
	readonly requestId?: string;
	readonly kind: ApprovalKind;
	readonly action: string;
	readonly summary: string;
	readonly contentHash: string;
	readonly proposedPanel?: Panel;
	readonly status: ApprovalStatus;
	readonly nextState?: string;
}

export type OwnerChannelEntry =
	| {
			readonly id: string;
			readonly seq: number;
			readonly at: string;
			readonly from: OwnerId;
			readonly kind: "owner_message";
			readonly requestId: string;
			readonly text: string;
	  }
	| {
			readonly id: string;
			readonly seq: number;
			readonly at: string;
			readonly from: PetraId;
			readonly kind: "petra_message";
			readonly requestId?: string;
			readonly text: string;
			readonly messageKind?: OwnerMessageKind;
	  }
	| {
			readonly id: string;
			readonly seq: number;
			readonly at: string;
			readonly from: PetraId;
			readonly kind: "approval_request";
			readonly approval: PendingApproval;
	  }
	| {
			readonly id: string;
			readonly seq: number;
			readonly at: string;
			readonly from: OwnerId;
			readonly kind: "approval_decision";
			readonly approvalId: string;
			readonly decision: ApprovalDecision;
			readonly nextState: string;
	  };

export interface SendOwnerMessageOptions {
	readonly id?: string;
	readonly action?: string;
	readonly proposedPanelChange?: Panel;
	readonly targetBot?: BotId;
}

export interface SendOwnerMessageOutcome {
	readonly request: RequestRecord;
	readonly messages: readonly OwnerChannelEntry[];
	readonly approval?: PendingApproval;
}

export interface PostPetraMessageInput {
	readonly text: string;
	readonly requestId?: string;
	readonly messageKind?: OwnerMessageKind;
}

export interface ProposePanelChangeInput {
	readonly summary: string;
	readonly proposedPanel: Panel;
	readonly action?: string;
}

export interface DecideApprovalOutcome {
	readonly approval: PendingApproval;
	readonly request?: RequestRecord;
	readonly panelSnapshot: PanelSnapshot<Panel>;
	readonly nextState: string;
}

export interface PerformanceNumberUpdate {
	readonly goalId: string;
	readonly value: number;
	readonly date: string;
}

export interface PanelEditInput {
	readonly mission?: string;
	readonly goals?: readonly Goal[];
	readonly stage?: Stage;
	readonly limits?: Limits;
	readonly performanceUpdates?: readonly PerformanceNumberUpdate[];
}

// Capability handle given only to Petra. Bots never receive this handle (OWN-3).
export interface PetraOwnerHandle {
	postMessage(input: PostPetraMessageInput): OwnerChannelEntry;
	requestPanelChangeApproval(input: ProposePanelChangeInput): PendingApproval;
}

export class OwnerChannelError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "OwnerChannelError";
	}
}
