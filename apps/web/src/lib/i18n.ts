import {
	getDirectionForLocale,
	type MeasureStatus,
	type MeasureTrend,
	type OwnerDirection,
	type OwnerLocale,
	type Stage,
} from "@tensquads-platform/core";

export function resolveLocale(value: unknown): OwnerLocale {
	return value === "ar" ? "ar" : "en";
}

export function localeDirection(locale: OwnerLocale): OwnerDirection {
	return getDirectionForLocale(locale);
}

interface OwnerCopy {
	readonly appName: string;
	readonly workspaceLabel: string;
	readonly openNavLabel: string;
	readonly navChat: string;
	readonly navPanel: string;
	readonly languageLabel: string;
	readonly langEn: string;
	readonly langAr: string;
	readonly ownerName: string;
	readonly ownerInitials: string;
	readonly ownerRole: string;
	readonly chatTitle: string;
	readonly chatSubtitle: string;
	readonly chatEmptyTitle: string;
	readonly chatEmptyDescription: string;
	readonly chatPlaceholder: string;
	readonly sendLabel: string;
	readonly petraName: string;
	readonly petraRole: string;
	readonly ownerLabel: string;
	readonly approvalsHeading: string;
	readonly noApprovals: string;
	readonly approveLabel: string;
	readonly declineLabel: string;
	readonly approvedLabel: string;
	readonly declinedLabel: string;
	readonly youApprovedLabel: string;
	readonly youDeclinedLabel: string;
	readonly actionLabels: Readonly<Record<string, string>>;
	readonly quickApprovalPrompt: string;
	readonly panelTitle: string;
	readonly panelSubtitle: string;
	readonly versionLabel: string;
	readonly missionTitle: string;
	readonly missionLabel: string;
	readonly goalsTitle: string;
	readonly goalsHint: string;
	readonly moveUpLabel: string;
	readonly moveDownLabel: string;
	readonly stageTitle: string;
	readonly stageSubtitle: string;
	readonly stageCurrentLabel: string;
	readonly stageLabels: Record<Stage, string>;
	readonly measureStatusLabels: Record<MeasureStatus, string>;
	readonly trendLabels: Record<MeasureTrend, string>;
	readonly limitsTitle: string;
	readonly limitsSubtitle: string;
	readonly budgetLabel: string;
	readonly approvalActionsLabel: string;
	readonly neverAllowedLabel: string;
	readonly performanceTitle: string;
	readonly targetLabel: string;
	readonly currentLabel: string;
	readonly newValueLabel: string;
	readonly saveLabel: string;
	readonly savedStatus: string;
	readonly marketPositionTitle: string;
	readonly marketPositionSubtitle: string;
}

const EN_COPY: OwnerCopy = {
	appName: "tensquads",
	workspaceLabel: "Owner workspace",
	openNavLabel: "Open workspace navigation",
	navChat: "Chat",
	navPanel: "Control panel",
	languageLabel: "Language",
	langEn: "English",
	langAr: "العربية",
	ownerName: "Owner",
	ownerInitials: "OW",
	ownerRole: "Business owner",
	chatTitle: "Talk to Petra",
	chatSubtitle: "Send a request in plain words. Only Petra talks to you.",
	chatEmptyTitle: "Ask Petra anything about your business",
	chatEmptyDescription: "Petra reads your control panel, assigns work to Machu, and asks before panel changes.",
	chatPlaceholder: "Ask Petra to check lunch prices or propose a promo...",
	sendLabel: "Send",
	petraName: "Petra",
	petraRole: "Squad lead",
	ownerLabel: "You",
	approvalsHeading: "Waiting for your decision",
	noApprovals: "No approvals waiting.",
	approveLabel: "Approve",
	declineLabel: "Decline",
	approvedLabel: "Approved",
	declinedLabel: "Declined",
	youApprovedLabel: "You approved",
	youDeclinedLabel: "You declined",
	actionLabels: {
		update_panel: "Update the control panel",
		launch_promo: "Launch a promotion",
		confirm_request: "Confirm a request",
	},
	quickApprovalPrompt: "Request promo approval",
	panelTitle: "Business control panel",
	panelSubtitle: "Edit your mission, goals, stage, limits, and performance numbers.",
	versionLabel: "Version",
	missionTitle: "Mission",
	missionLabel: "Business mission",
	goalsTitle: "Goals",
	goalsHint: "The first goal carries the highest weight.",
	moveUpLabel: "Move up",
	moveDownLabel: "Move down",
	stageTitle: "Stage",
	stageSubtitle: "Guides how aggressively your squad proposes growth actions.",
	stageCurrentLabel: "Current stage",
	stageLabels: {
		New: "New",
		Growing: "Growing",
		Steady: "Steady",
	},
	measureStatusLabels: {
		"on track": "on track",
		"at risk": "at risk",
		"off track": "off track",
	},
	trendLabels: {
		up: "up",
		flat: "flat",
		down: "down",
	},
	limitsTitle: "Limits",
	limitsSubtitle: "Guardrails Petra checks before assigning work.",
	budgetLabel: "Monthly budget (USD)",
	approvalActionsLabel: "Actions needing approval (comma separated)",
	neverAllowedLabel: "Never allowed actions (comma separated)",
	performanceTitle: "Performance numbers",
	targetLabel: "Target",
	currentLabel: "Current",
	newValueLabel: "New number",
	saveLabel: "Save changes",
	savedStatus: "Saved",
	marketPositionTitle: "Market position",
	marketPositionSubtitle: "Facts Petra uses when comparing local offers.",
};

const AR_COPY: OwnerCopy = {
	appName: "تين سكوادز",
	workspaceLabel: "مساحة المالك",
	openNavLabel: "فتح قائمة مساحة العمل",
	navChat: "المحادثة",
	navPanel: "لوحة التحكم",
	languageLabel: "اللغة",
	langEn: "English",
	langAr: "العربية",
	ownerName: "المالك",
	ownerInitials: "م",
	ownerRole: "مالك العمل",
	chatTitle: "تحدث مع بيترا",
	chatSubtitle: "أرسل طلبك بكلمات بسيطة. بيترا وحدها تتحدث معك.",
	chatEmptyTitle: "اسأل بيترا عن أي أمر في عملك",
	chatEmptyDescription: "تقرأ بيترا لوحة التحكم وتكلف ماتشو بالمهام وتطلب موافقتك قبل أي تغيير.",
	chatPlaceholder: "اطلب من بيترا مراجعة أسعار الغداء أو اقتراح عرض...",
	sendLabel: "إرسال",
	petraName: "بيترا",
	petraRole: "قائدة الفريق",
	ownerLabel: "أنت",
	approvalsHeading: "بانتظار قرارك",
	noApprovals: "لا توجد موافقات معلقة.",
	approveLabel: "موافقة",
	declineLabel: "رفض",
	approvedLabel: "تمت الموافقة",
	declinedLabel: "تم الرفض",
	youApprovedLabel: "وافقت على",
	youDeclinedLabel: "رفضت",
	actionLabels: {
		update_panel: "تحديث لوحة التحكم",
		launch_promo: "إطلاق عرض ترويجي",
		confirm_request: "تأكيد طلب",
	},
	quickApprovalPrompt: "طلب موافقة على عرض",
	panelTitle: "لوحة تحكم العمل",
	panelSubtitle: "عدّل الرسالة والأهداف والمرحلة والحدود وأرقام الأداء.",
	versionLabel: "الإصدار",
	missionTitle: "الرسالة",
	missionLabel: "رسالة العمل",
	goalsTitle: "الأهداف",
	goalsHint: "الهدف الأول له الوزن الأعلى.",
	moveUpLabel: "أعلى",
	moveDownLabel: "أسفل",
	stageTitle: "المرحلة",
	stageSubtitle: "توجّه مدى جرأة فريقك في اقتراح خطوات النمو.",
	stageCurrentLabel: "المرحلة الحالية",
	stageLabels: {
		New: "جديد",
		Growing: "ينمو",
		Steady: "مستقر",
	},
	measureStatusLabels: {
		"on track": "على المسار",
		"at risk": "معرّض للخطر",
		"off track": "خارج المسار",
	},
	trendLabels: {
		up: "صاعد",
		flat: "ثابت",
		down: "هابط",
	},
	limitsTitle: "الحدود",
	limitsSubtitle: "الحدود التي تراجعها بيترا قبل تكليف الفريق بالعمل.",
	budgetLabel: "الميزانية الشهرية (دولار)",
	approvalActionsLabel: "إجراءات تحتاج موافقة (مفصولة بفاصلة)",
	neverAllowedLabel: "إجراءات غير مسموحة أبداً (مفصولة بفاصلة)",
	performanceTitle: "أرقام الأداء",
	targetLabel: "الهدف",
	currentLabel: "الحالي",
	newValueLabel: "الرقم الجديد",
	saveLabel: "حفظ التغييرات",
	savedStatus: "تم الحفظ",
	marketPositionTitle: "الموقع في السوق",
	marketPositionSubtitle: "حقائق تعتمد عليها بيترا عند مقارنة العروض المحلية.",
};

export function getOwnerCopy(locale: OwnerLocale): OwnerCopy {
	return locale === "ar" ? AR_COPY : EN_COPY;
}

function formatActionLabel(actionId: string, copy: OwnerCopy): string {
	if (Object.hasOwn(copy.actionLabels, actionId)) {
		return copy.actionLabels[actionId] ?? actionId;
	}
	const words = actionId.replace(/[_-]+/g, " ").trim().replace(/\s+/g, " ");
	if (!words) {
		return actionId;
	}
	return words.charAt(0).toUpperCase() + words.slice(1);
}

export function buildActionLabels(actionIds: readonly string[], copy: OwnerCopy): Record<string, string> {
	const labels: Record<string, string> = { ...copy.actionLabels };
	for (const id of actionIds) {
		if (!Object.hasOwn(labels, id)) {
			labels[id] = formatActionLabel(id, copy);
		}
	}
	return labels;
}
