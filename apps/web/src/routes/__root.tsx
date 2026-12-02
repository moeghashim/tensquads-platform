import { createRootRoute, HeadContent, Outlet, Scripts, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { localeDirection, resolveLocale } from "../lib/i18n.js";
import appCss from "../styles.css?url";

export const Route = createRootRoute({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{ name: "viewport", content: "width=device-width, initial-scale=1" },
			{ title: "tensquads — Owner App" },
			{
				name: "description",
				content: "Owner chat and business control panel in English and Arabic.",
			},
		],
		links: [{ rel: "stylesheet", href: appCss }],
	}),
	component: RootComponent,
});

function RootComponent() {
	const search = useRouterState({ select: (state) => state.location.search as Record<string, unknown> });
	const locale = resolveLocale(search?.lang);
	const dir = localeDirection(locale);

	return (
		<RootDocument locale={locale} dir={dir}>
			<Outlet />
		</RootDocument>
	);
}

function RootDocument({ locale, dir, children }: Readonly<{ locale: string; dir: string; children: ReactNode }>) {
	return (
		<html lang={locale} dir={dir}>
			<head>
				<HeadContent />
			</head>
			<body>
				{children}
				<Scripts />
			</body>
		</html>
	);
}
