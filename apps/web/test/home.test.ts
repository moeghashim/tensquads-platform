import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ChatScreen } from "../src/components/ChatScreen.js";
import { PanelScreen } from "../src/components/PanelScreen.js";
import { getOwnerRuntime } from "../src/server/owner-store.js";

test("OWN-7: Chat screen renders in English (LTR) and Arabic (RTL)", () => {
	const state = getOwnerRuntime().getState();

	const enHtml = renderToStaticMarkup(createElement(ChatScreen, { locale: "en", initialState: state }));
	assert.match(enHtml, /lang="en"/);
	assert.match(enHtml, /dir="ltr"/);
	assert.match(enHtml, /Talk to Petra/);
	assert.match(enHtml, /Control Panel/);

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
	assert.match(enHtml, /Business Control Panel/);
	assert.match(enHtml, /Version 1/);

	const arHtml = renderToStaticMarkup(createElement(PanelScreen, { locale: "ar", initialState: state }));
	assert.match(arHtml, /lang="ar"/);
	assert.match(arHtml, /dir="rtl"/);
	assert.match(arHtml, /لوحة تحكم العمل/);
	assert.match(arHtml, /الإصدار 1/);
});

test("OWN-4: Chat screen renders pending approval card with Approve and Decline buttons", async () => {
	const runtime = getOwnerRuntime();
	const stateWithApproval = await runtime.sendOwnerMessage("Launch weekday lunch promo.", "launch_promo");

	const enHtml = renderToStaticMarkup(createElement(ChatScreen, { locale: "en", initialState: stateWithApproval }));
	assert.match(enHtml, /Approve/);
	assert.match(enHtml, /Decline/);

	const arHtml = renderToStaticMarkup(createElement(ChatScreen, { locale: "ar", initialState: stateWithApproval }));
	assert.match(arHtml, /موافقة/);
	assert.match(arHtml, /رفض/);
});
