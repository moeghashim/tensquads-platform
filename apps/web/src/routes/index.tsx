import { createFileRoute, useNavigate } from "@tanstack/react-router";
import type { OwnerLocale } from "@tensquads-platform/core";
import { ChatScreen } from "../components/ChatScreen.js";
import { resolveLocale } from "../lib/i18n.js";
import { decideApprovalFn, getOwnerStateFn, sendOwnerMessageFn } from "../server/owner-fns.js";

export const Route = createFileRoute("/")({
	validateSearch: (search: Record<string, unknown>): { lang: OwnerLocale } => ({
		lang: resolveLocale(search.lang),
	}),
	loader: () => getOwnerStateFn(),
	component: OwnerChatRoute,
});

function OwnerChatRoute() {
	const initialState = Route.useLoaderData();
	const { lang } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });

	return (
		<ChatScreen
			locale={lang}
			initialState={initialState}
			onLocaleChange={(nextLocale) => {
				void navigate({ search: { lang: nextLocale } });
			}}
			onSendMessage={(text, action) => sendOwnerMessageFn({ data: { text, ...(action ? { action } : {}) } })}
			onDecideApproval={(approvalId, decision) => decideApprovalFn({ data: { approvalId, decision } })}
		/>
	);
}
