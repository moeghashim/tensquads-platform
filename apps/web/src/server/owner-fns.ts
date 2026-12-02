import { createServerFn } from "@tanstack/react-start";
import type { ApprovalDecision, PanelEditInput } from "@tensquads-platform/core";
import { getOwnerRuntime, type OwnerWebState } from "./owner-store.js";

export const getOwnerStateFn = createServerFn({ method: "GET" }).handler(async (): Promise<OwnerWebState> => {
	return getOwnerRuntime().getState();
});

export const sendOwnerMessageFn = createServerFn({ method: "POST" })
	.validator((input: { readonly text: string; readonly action?: string }) => input)
	.handler(async ({ data }): Promise<OwnerWebState> => {
		return getOwnerRuntime().sendOwnerMessage(data.text, data.action);
	});

export const decideApprovalFn = createServerFn({ method: "POST" })
	.validator((input: { readonly approvalId: string; readonly decision: ApprovalDecision }) => input)
	.handler(async ({ data }): Promise<OwnerWebState> => {
		const { state } = await getOwnerRuntime().decideApproval(data.approvalId, data.decision);
		return state;
	});

export const editPanelFn = createServerFn({ method: "POST" })
	.validator((input: PanelEditInput) => input)
	.handler(async ({ data }): Promise<OwnerWebState> => {
		const { state } = getOwnerRuntime().editPanel(data);
		return state;
	});
