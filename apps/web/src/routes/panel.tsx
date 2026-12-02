import { createFileRoute, useNavigate } from "@tanstack/react-router";
import type { OwnerLocale } from "@tensquads-platform/core";
import { PanelScreen } from "../components/PanelScreen.js";
import { resolveLocale } from "../lib/i18n.js";
import { editPanelFn, getOwnerStateFn } from "../server/owner-fns.js";

export const Route = createFileRoute("/panel")({
	validateSearch: (search: Record<string, unknown>): { lang: OwnerLocale } => ({
		lang: resolveLocale(search.lang),
	}),
	loader: () => getOwnerStateFn(),
	component: OwnerPanelRoute,
});

function OwnerPanelRoute() {
	const initialState = Route.useLoaderData();
	const { lang } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });

	return (
		<PanelScreen
			locale={lang}
			initialState={initialState}
			onLocaleChange={(nextLocale) => {
				void navigate({ search: { lang: nextLocale } });
			}}
			onEditPanel={(edits) => editPanelFn({ data: edits })}
		/>
	);
}
