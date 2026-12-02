import { Button, Squadmate } from "@tensquads/ui/react";
import type { OwnerLocale } from "@tensquads-platform/core";
import type { ReactNode } from "react";
import { getOwnerCopy, localeDirection } from "../lib/i18n.js";

export interface OwnerShellProps {
	readonly activeScreen: "chat" | "panel";
	readonly locale: OwnerLocale;
	readonly onLocaleChange?: (locale: OwnerLocale) => void;
	readonly children: ReactNode;
}

export function OwnerShell({ activeScreen, locale, onLocaleChange, children }: OwnerShellProps) {
	const copy = getOwnerCopy(locale);
	const dir = localeDirection(locale);
	const chatHref = `/?lang=${locale}`;
	const panelHref = `/panel?lang=${locale}`;
	const enHref = `${activeScreen === "panel" ? "/panel" : "/"}?lang=en`;
	const arHref = `${activeScreen === "panel" ? "/panel" : "/"}?lang=ar`;

	return (
		<main className="owner-app" lang={locale} dir={dir} data-screen={activeScreen}>
			<header className="owner-topbar">
				<div className="owner-brand">
					<Squadmate agent="petra" state="idle" locale={locale} size={32} />
					<span>{copy.appName}</span>
				</div>
				<nav className="owner-nav" aria-label={copy.appName}>
					<a
						className="owner-nav-link"
						href={chatHref}
						aria-current={activeScreen === "chat" ? "page" : undefined}
					>
						{copy.navChat}
					</a>
					<a
						className="owner-nav-link"
						href={panelHref}
						aria-current={activeScreen === "panel" ? "page" : undefined}
					>
						{copy.navPanel}
					</a>
				</nav>
				<div className="owner-lang-switch">
					{onLocaleChange ? (
						<>
							<Button
								type="button"
								size="sm"
								variant={locale === "en" ? "solid" : "soft"}
								onClick={() => onLocaleChange("en")}
							>
								{copy.langEn}
							</Button>
							<Button
								type="button"
								size="sm"
								variant={locale === "ar" ? "solid" : "soft"}
								onClick={() => onLocaleChange("ar")}
							>
								{copy.langAr}
							</Button>
						</>
					) : (
						<>
							<a className="owner-nav-link" href={enHref} aria-current={locale === "en" ? "page" : undefined}>
								{copy.langEn}
							</a>
							<a className="owner-nav-link" href={arHref} aria-current={locale === "ar" ? "page" : undefined}>
								{copy.langAr}
							</a>
						</>
					)}
				</div>
			</header>
			{children}
		</main>
	);
}
