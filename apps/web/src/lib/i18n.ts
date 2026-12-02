import { getDirectionForLocale, type OwnerDirection, type OwnerLocale, type Stage } from "@tensquads-platform/core";

export function resolveLocale(value: unknown): OwnerLocale {
	return value === "ar" ? "ar" : "en";
}

export function localeDirection(locale: OwnerLocale): OwnerDirection {
	return getDirectionForLocale(locale);
}

export interface OwnerCopy {
	readonly appName: string;
	readonly navChat: string;
	readonly navPanel: string;
	readonly langEn: string;
	readonly langAr: string;
	readonly chatTitle: string;
	readonly chatSubtitle: string;
	readonly chatEmptyTitle: string;
	readonly chatEmptyDescription: string;
	readonly chatPlaceholder: string;
	readonly sendLabel: string;
	readonly petraName: string;
	readonly ownerLabel: string;
	readonly approvalsHeading: string;
	readonly noApprovals: string;
	readonly approveLabel: string;
	readonly declineLabel: string;
	readonly approvedLabel: string;
	readonly declinedLabel: string;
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
	readonly stageLabels: Record<Stage, string>;
	readonly limitsTitle: string;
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
}

const EN_COPY: OwnerCopy = {
	appName: "tensquads",
	navChat: "Chat",
	navPanel: "Control Panel",
	langEn: "English",
	langAr: "العربية",
	chatTitle: "Talk to Petra",
	chatSubtitle: "Send a request in plain words. Only Petra talks to you.",
	chatEmptyTitle: "Ask Petra anything about your business",
	chatEmptyDescription: "Petra reads your control panel, assigns work to Machu, and asks before panel changes.",
	chatPlaceholder: "Ask Petra to check lunch prices or propose a promo...",
	sendLabel: "Send",
	petraName: "Petra",
	ownerLabel: "You",
	approvalsHeading: "Waiting for your decision",
	noApprovals: "No approvals waiting.",
	approveLabel: "Approve",
	declineLabel: "Decline",
	approvedLabel: "Approved",
	declinedLabel: "Declined",
	quickApprovalPrompt: "Request promo approval",
	panelTitle: "Business Control Panel",
	panelSubtitle: "Edit your mission, goals, stage, limits, and performance numbers.",
	versionLabel: "Version",
	missionTitle: "Mission",
	missionLabel: "Business mission",
	goalsTitle: "Goals",
	goalsHint: "The first goal carries the highest weight.",
	moveUpLabel: "Move up",
	moveDownLabel: "Move down",
	stageTitle: "Stage",
	stageLabels: {
		New: "New",
		Growing: "Growing",
		Steady: "Steady",
	},
	limitsTitle: "Limits",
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
};

const AR_COPY: OwnerCopy = {
	appName: "تين سكوادز",
	navChat: "المحادثة",
	navPanel: "لوحة التحكم",
	langEn: "English",
	langAr: "العربية",
	chatTitle: "تحدث مع بيترا",
	chatSubtitle: "أرسل طلبك بكلمات بسيطة. بيترا وحدها تتحدث معك.",
	chatEmptyTitle: "اسأل بيترا عن أي أمر في عملك",
	chatEmptyDescription: "تقرأ بيترا لوحة التحكم وتكلف ماتشو بالمهام وتطلب موافقتك قبل أي تغيير.",
	chatPlaceholder: "اطلب من بيترا مراجعة أسعار الغداء أو اقتراح عرض...",
	sendLabel: "إرسال",
	petraName: "بيترا",
	ownerLabel: "أنت",
	approvalsHeading: "بانتظار قرارك",
	noApprovals: "لا توجد موافقات معلقة.",
	approveLabel: "موافقة",
	declineLabel: "رفض",
	approvedLabel: "تمت الموافقة",
	declinedLabel: "تم الرفض",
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
	stageLabels: {
		New: "جديد",
		Growing: "ينمو",
		Steady: "مستقر",
	},
	limitsTitle: "الحدود",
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
};

export function getOwnerCopy(locale: OwnerLocale): OwnerCopy {
	return locale === "ar" ? AR_COPY : EN_COPY;
}
