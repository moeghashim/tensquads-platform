import {
	ApprovalCard,
	Badge,
	Button,
	Card,
	Chat,
	ChatAssistantMessage,
	ChatComposer,
	ChatEmptyState,
	ChatLog,
	ChatReply,
	ChatUserMessage,
	OwnerMessageView,
	PageHeader,
	Squadmate,
} from "@tensquads/ui/react";
import type { PlatformApprovalRequest, PlatformOwnerCommandBody } from "@tensquads/ui/schemas";
import type { ApprovalDecision, OwnerLocale, PendingApproval } from "@tensquads-platform/core";
import { useState } from "react";
import { buildActionLabels, getOwnerCopy } from "../lib/i18n.js";
import type { OwnerWebState } from "../server/owner-store.js";
import { OwnerShell } from "./OwnerShell.js";

interface ChatScreenProps {
	readonly locale: OwnerLocale;
	readonly initialState: OwnerWebState;
	readonly onLocaleChange?: (locale: OwnerLocale) => void;
	readonly onSendMessage?: (text: string, action?: string) => Promise<OwnerWebState>;
	readonly onDecideApproval?: (approvalId: string, decision: ApprovalDecision) => Promise<OwnerWebState>;
}

function toApprovalCardRequest(
	approval: PendingApproval,
): Pick<
	PlatformApprovalRequest,
	"approvalId" | "action" | "content" | "contentHash" | "rule" | "limit" | "amount" | "bot" | "taskId"
> {
	return {
		approvalId: approval.approvalId,
		action: approval.action,
		content: approval.summary,
		contentHash: approval.contentHash,
		rule: approval.kind === "panel_change" ? "panel_change" : "needs_approval",
		limit: null,
		amount: null,
		bot: "petra",
		taskId: approval.requestId ?? approval.approvalId,
	};
}

export function ChatScreen({ locale, initialState, onLocaleChange, onSendMessage, onDecideApproval }: ChatScreenProps) {
	const copy = getOwnerCopy(locale);
	const [state, setState] = useState<OwnerWebState>(initialState);
	const [draft, setDraft] = useState("");
	const [busy, setBusy] = useState(false);

	async function handleSend(text: string, action?: string) {
		const trimmed = text.trim();
		if (!trimmed || !onSendMessage) {
			return;
		}
		setBusy(true);
		try {
			const next = await onSendMessage(trimmed, action);
			setState(next);
			setDraft("");
		} finally {
			setBusy(false);
		}
	}

	async function handleApprovalDecision(approvalId: string, decision: ApprovalDecision) {
		if (!onDecideApproval) {
			return;
		}
		setBusy(true);
		try {
			const next = await onDecideApproval(approvalId, decision);
			setState(next);
		} finally {
			setBusy(false);
		}
	}

	function handleOwnerCommand(command: PlatformOwnerCommandBody) {
		if (command.type === "ApprovalDecision") {
			const decision: ApprovalDecision = command.decision === "approve" ? "approve" : "decline";
			void handleApprovalDecision(command.approvalId, decision);
		}
	}

	const approvalCards = state.pendingApprovals;
	const actionIds: string[] = approvalCards.map((approval) => approval.action);
	for (const message of state.platformMessages) {
		if (message.type === "approval_request") {
			actionIds.push(message.action);
		}
	}
	const actionLabels = buildActionLabels(actionIds, copy);

	return (
		<OwnerShell activeScreen="chat" locale={locale} onLocaleChange={onLocaleChange}>
			<PageHeader
				title={copy.chatTitle}
				subtitle={copy.chatSubtitle}
				meta={
					<Badge>
						{copy.versionLabel} {state.snapshot.version}
					</Badge>
				}
				actions={
					<Button
						type="button"
						size="md"
						variant="soft"
						pill
						disabled={busy}
						onClick={() => void handleSend("Launch weekday lunch promo.", "launch_promo")}
					>
						{copy.quickApprovalPrompt}
					</Button>
				}
			/>

			<div className="template-chat">
				<Chat className="template-chat__surface" aria-label={copy.chatTitle}>
					<header className="template-chat__header">
						<Squadmate agent="petra" state="idle" locale={locale} size={36} />
						<div>
							<h2>{copy.petraName}</h2>
							<p>{copy.petraRole}</p>
						</div>
					</header>
					<ChatLog aria-label={copy.chatTitle}>
						{state.messages.length === 0 ? (
							<ChatEmptyState
								locale={locale}
								title={copy.chatEmptyTitle}
								description={copy.chatEmptyDescription}
								glyph={<Squadmate agent="petra" state="idle" locale={locale} size={48} />}
							/>
						) : (
							state.messages.map((entry) => {
								if (entry.kind === "owner_message") {
									return <ChatUserMessage key={entry.id}>{entry.text}</ChatUserMessage>;
								}
								if (entry.kind === "petra_message") {
									return (
										<ChatAssistantMessage
											key={entry.id}
											author={copy.petraName}
											locale={locale}
											avatar={<Squadmate agent="petra" state="idle" locale={locale} size={28} />}
										>
											<ChatReply reply={entry.text} locale={locale} plainText />
										</ChatAssistantMessage>
									);
								}
								return null;
							})
						)}
					</ChatLog>
					<div className="template-chat__composer">
						<ChatComposer
							locale={locale}
							value={draft}
							onValueChange={setDraft}
							onSend={(value) => void handleSend(value)}
							busy={busy}
							placeholder={copy.chatPlaceholder}
							sendLabel={copy.sendLabel}
						/>
					</div>
				</Chat>

				<Card title={copy.approvalsHeading} count={approvalCards.length}>
					{approvalCards.length === 0 ? (
						<p className="owner-muted">{copy.noApprovals}</p>
					) : (
						<div className="owner-approvals-stack">
							{approvalCards.map((approval) => (
								<ApprovalCard
									key={approval.approvalId}
									request={toApprovalCardRequest(approval)}
									locale={locale}
									actionLabels={actionLabels}
									disabled={busy}
									squadmates={{ petra: "petra" }}
									labels={{
										approve: copy.approveLabel,
										decline: copy.declineLabel,
										approved: copy.approvedLabel,
										declined: copy.declinedLabel,
									}}
									onDecision={(command) => {
										const decision: ApprovalDecision = command.decision === "approve" ? "approve" : "decline";
										void handleApprovalDecision(command.approvalId, decision);
									}}
								/>
							))}
						</div>
					)}
				</Card>
			</div>

			{state.platformMessages.length > 0 ? (
				<div className="owner-platform-messages">
					<OwnerMessageView
						messages={state.platformMessages}
						locale={locale}
						actionLabels={actionLabels}
						squadmates={{ petra: "petra" }}
						onCommand={handleOwnerCommand}
					/>
				</div>
			) : null}
		</OwnerShell>
	);
}
