import assert from "node:assert/strict";
import test from "node:test";
import type { PendingApproval } from "@tensquads-platform/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ChatScreen } from "../src/components/ChatScreen.js";
import { PanelScreen } from "../src/components/PanelScreen.js";
import { getOwnerRuntime, type OwnerWebState } from "../src/server/owner-store.js";

test("OWN-7: Chat screen renders in English (LTR) and Arabic (RTL)", () => {
	const state = getOwnerRuntime().getState();

	const enHtml = renderToStaticMarkup(createElement(ChatScreen, { locale: "en", initialState: state }));
	assert.match(enHtml, /lang="en"/);
	assert.match(enHtml, /dir="ltr"/);
	assert.match(enHtml, /Talk to Petra/);
	assert.match(enHtml, /Control panel/);

	const arHtml = renderToStaticMarkup(createElement(ChatScreen, { locale: "ar", initialState: state }));
	assert.match(arHtml, /lang="ar"/);
	assert.match(arHtml, /dir="rtl"/);
	assert.match(arHtml, /تحدث مع بيترا/);
	assert.match(arHtml, /لوحة التحكم/);
});

test("OWN-7: Panel screen renders in English (LTR) and Arabic (RTL)", () => {
	const state = getOwnerRuntime().getState();

	const enHtml = renderToStaticMarkup(createElement(PanelScreen, { locale: "en", initialState: state }));
	assert.match(enHtml, /lang="en"/);
	assert.match(enHtml, /dir="ltr"/);
	assert.match(enHtml, /Business control panel/);
	assert.match(enHtml, /Version 1/);

	const arHtml = renderToStaticMarkup(createElement(PanelScreen, { locale: "ar", initialState: state }));
	assert.match(arHtml, /lang="ar"/);
	assert.match(arHtml, /dir="rtl"/);
	assert.match(arHtml, /لوحة تحكم العمل/);
	assert.match(arHtml, /الإصدار 1/);
});

test("OWN-7: Screens use sidebar navigation with aria-current, no top bar, and a language switch in both locales", () => {
	const state = getOwnerRuntime().getState();

	const chatEn = renderToStaticMarkup(createElement(ChatScreen, { locale: "en", initialState: state }));
	assert.doesNotMatch(chatEn, /owner-topbar/);
	assert.match(chatEn, /class="[^"]*ts-sidebar[^"]*"/);
	assert.match(chatEn, /href="\/\?lang=en"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/\?lang=en"/);
	assert.match(chatEn, /href="\/\?lang=en"/);
	assert.match(
		chatEn,
		/class="owner-lang-links"[\s\S]*?href="\/\?lang=en"[^>]*aria-current="page"[\s\S]*?href="\/\?lang=ar"/,
	);
	assert.match(chatEn, /English/);
	assert.match(chatEn, /العربية/);

	const chatAr = renderToStaticMarkup(createElement(ChatScreen, { locale: "ar", initialState: state }));
	assert.doesNotMatch(chatAr, /owner-topbar/);
	assert.match(chatAr, /class="[^"]*ts-sidebar[^"]*"/);
	assert.match(chatAr, /href="\/\?lang=ar"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/\?lang=ar"/);
	assert.match(chatAr, /English/);
	assert.match(chatAr, /العربية/);

	const panelEn = renderToStaticMarkup(createElement(PanelScreen, { locale: "en", initialState: state }));
	assert.doesNotMatch(panelEn, /owner-topbar/);
	assert.match(panelEn, /class="[^"]*ts-sidebar[^"]*"/);
	assert.match(
		panelEn,
		/href="\/panel\?lang=en"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/panel\?lang=en"/,
	);
	assert.match(panelEn, /href="\/panel\?lang=en"/);
	assert.match(panelEn, /class="owner-lang-links"[\s\S]*?href="\/panel\?lang=ar"/);

	const panelAr = renderToStaticMarkup(createElement(PanelScreen, { locale: "ar", initialState: state }));
	assert.doesNotMatch(panelAr, /owner-topbar/);
	assert.match(panelAr, /class="[^"]*ts-sidebar[^"]*"/);
	assert.match(
		panelAr,
		/href="\/panel\?lang=ar"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/panel\?lang=ar"/,
	);
	assert.match(panelAr, /English/);
	assert.match(panelAr, /العربية/);
});

test("OWN-4: Chat screen renders pending approval card with Approve and Decline buttons and readable titles", async () => {
	const runtime = getOwnerRuntime();
	const stateWithApproval = await runtime.sendOwnerMessage("Launch weekday lunch promo.", "launch_promo");

	const enHtml = renderToStaticMarkup(createElement(ChatScreen, { locale: "en", initialState: stateWithApproval }));
	assert.match(enHtml, /Approve/);
	assert.match(enHtml, /Decline/);
	assert.match(enHtml, /Launch a promotion/);
	assert.doesNotMatch(enHtml, />launch_promo</);

	const arHtml = renderToStaticMarkup(createElement(ChatScreen, { locale: "ar", initialState: stateWithApproval }));
	assert.match(arHtml, /موافقة/);
	assert.match(arHtml, /رفض/);
	assert.match(arHtml, /إطلاق عرض ترويجي/);
	assert.doesNotMatch(arHtml, />launch_promo</);
});

test("OWN-4: ApprovalCard for update_panel shows readable title and unknown action ids avoid snake_case", () => {
	const base = getOwnerRuntime().getState();
	const updatePanelApproval: PendingApproval = {
		approvalId: "apr-panel-1",
		kind: "panel_change",
		action: "update_panel",
		summary: "Add weekday lunch set menu observation to market position.",
		contentHash: "hash-panel-1",
		status: "pending",
		requestId: "req-1",
	};
	const customApproval: PendingApproval = {
		approvalId: "apr-custom-1",
		kind: "action",
		action: "send_weekly_digest",
		summary: "Send the weekly digest to local customers.",
		contentHash: "hash-custom-1",
		status: "pending",
		requestId: "req-2",
	};
	const stateWithApprovals: OwnerWebState = {
		...base,
		pendingApprovals: [updatePanelApproval, customApproval],
	};

	const enHtml = renderToStaticMarkup(createElement(ChatScreen, { locale: "en", initialState: stateWithApprovals }));
	assert.match(enHtml, /Update the control panel/);
	assert.doesNotMatch(enHtml, /update_panel/);
	assert.match(enHtml, /Send weekly digest/);
	assert.doesNotMatch(enHtml, /send_weekly_digest/);

	const arHtml = renderToStaticMarkup(createElement(ChatScreen, { locale: "ar", initialState: stateWithApprovals }));
	assert.match(arHtml, /تحديث لوحة التحكم/);
	assert.doesNotMatch(arHtml, /update_panel/);
});

test("OWN-4: a decision shows once in the chat log, and the approval cards are not repeated", async () => {
	const runtime = getOwnerRuntime();
	const requested = await runtime.sendOwnerMessage("Launch weekday lunch promo.", "launch_promo");
	const pending = requested.pendingApprovals.find((approval) => approval.action === "launch_promo");
	assert.ok(pending);

	const beforeHtml = renderToStaticMarkup(createElement(ChatScreen, { locale: "en", initialState: requested }));
	const cards = beforeHtml.match(/ts-approval-card(?![-_\w])/g) ?? [];
	assert.equal(cards.length, requested.pendingApprovals.length);

	const { state: decided } = await runtime.decideApproval(pending.approvalId, "approve");
	const promoIds = new Set(
		decided.messages.flatMap((entry) =>
			entry.kind === "approval_request" && entry.approval.action === "launch_promo"
				? [entry.approval.approvalId]
				: [],
		),
	);
	const promoApprovals = decided.messages.filter(
		(entry) => entry.kind === "approval_decision" && entry.decision === "approve" && promoIds.has(entry.approvalId),
	);
	assert.ok(promoApprovals.length >= 1);
	const enHtml = renderToStaticMarkup(createElement(ChatScreen, { locale: "en", initialState: decided }));
	assert.equal((enHtml.match(/You approved: Launch a promotion/g) ?? []).length, promoApprovals.length);

	const arHtml = renderToStaticMarkup(createElement(ChatScreen, { locale: "ar", initialState: decided }));
	assert.match(arHtml, /وافقت على: إطلاق عرض ترويجي/);
});

test("OWN-7: the Arabic panel shows the status and the trend of each measure in Arabic", () => {
	const state = getOwnerRuntime().getState();
	const arHtml = renderToStaticMarkup(createElement(PanelScreen, { locale: "ar", initialState: state }));
	assert.match(arHtml, /على المسار|معرّض للخطر|خارج المسار/);
	assert.match(arHtml, /صاعد|ثابت|هابط/);
	assert.doesNotMatch(arHtml, />(on track|at risk|off track)</);
});
