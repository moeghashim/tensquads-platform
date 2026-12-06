import {
	SegmentedControl,
	SegmentedControlIndicator,
	SegmentedControlItem,
	Sidebar,
	SidebarBrand,
	SidebarItem,
	SidebarSection,
	SidebarUser,
	Squadmate,
} from "@tensquads/ui/react";
import type { OwnerLocale } from "@tensquads-platform/core";
import type { ReactNode } from "react";
import { getOwnerCopy, localeDirection } from "../lib/i18n.js";

const NAV_ICONS = {
	chat: "M4 5h16v11H9l-5 4z",
	panel: "M5 6h14M5 12h14M5 18h14M8 4v4m8 2v4m-5 2v4",
} as const;

function NavIcon({ path }: Readonly<{ path: string }>) {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.6"
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			<path d={path} />
		</svg>
	);
}

interface OwnerShellProps {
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
	const basePath = activeScreen === "panel" ? "/panel" : "/";
	const enHref = `${basePath}?lang=en`;
	const arHref = `${basePath}?lang=ar`;

	return (
		<div className="template-shell" lang={locale} dir={dir} data-screen={activeScreen}>
			<aside className="template-shell__sidebar" aria-label={copy.workspaceLabel}>
				<Sidebar className="template-shell__navigation" label={copy.navLabel} mobileLabel={copy.openNavLabel}>
					<SidebarBrand
						icon={<Squadmate agent="petra" state="idle" locale={locale} size={28} />}
						title={copy.appName}
						subtitle={copy.workspaceLabel}
					/>
					<SidebarSection label={copy.workspaceLabel}>
						<SidebarItem
							icon={<NavIcon path={NAV_ICONS.chat} />}
							active={activeScreen === "chat"}
							render={<a href={chatHref} />}
						>
							{copy.navChat}
						</SidebarItem>
						<SidebarItem
							icon={<NavIcon path={NAV_ICONS.panel} />}
							active={activeScreen === "panel"}
							render={<a href={panelHref} />}
						>
							{copy.navPanel}
						</SidebarItem>
					</SidebarSection>
					<div className="owner-sidebar-bottom">
						<div className="owner-sidebar-lang">
							<SegmentedControl
								className="owner-lang-switch"
								aria-label={copy.languageLabel}
								value={locale}
								onValueChange={
									onLocaleChange
										? (next) => {
												if (next === "en" || next === "ar") {
													onLocaleChange(next);
												}
											}
										: undefined
								}
							>
								<SegmentedControlIndicator />
								<SegmentedControlItem
									value="en"
									lang="en"
									render={
										onLocaleChange
											? undefined
											: (props) => (
													<a {...props} href={enHref}>
														{props.children}
													</a>
												)
									}
								>
									{copy.langEn}
								</SegmentedControlItem>
								<SegmentedControlItem
									value="ar"
									lang="ar"
									render={
										onLocaleChange
											? undefined
											: (props) => (
													<a {...props} href={arHref}>
														{props.children}
													</a>
												)
									}
								>
									{copy.langAr}
								</SegmentedControlItem>
							</SegmentedControl>
						</div>
						<SidebarUser initials={copy.ownerInitials} name={copy.ownerName} userRole={copy.ownerRole} />
					</div>
				</Sidebar>
			</aside>
			<main id="main" className="template-shell__panel">
				{children}
			</main>
		</div>
	);
}
