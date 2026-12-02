import { Badge, Button, Card, Field, FieldLabel, Input, PageHeader, Textarea } from "@tensquads/ui/react";
import { type Goal, type OwnerLocale, type PanelEditInput, STAGES, type Stage } from "@tensquads-platform/core";
import { useState } from "react";
import { getOwnerCopy } from "../lib/i18n.js";
import type { OwnerWebState } from "../server/owner-store.js";
import { OwnerShell } from "./OwnerShell.js";

export interface PanelScreenProps {
	readonly locale: OwnerLocale;
	readonly initialState: OwnerWebState;
	readonly onLocaleChange?: (locale: OwnerLocale) => void;
	readonly onEditPanel?: (edits: PanelEditInput) => Promise<OwnerWebState>;
}

function parseList(raw: string): string[] {
	return raw
		.split(",")
		.map((item) => item.trim())
		.filter((item) => item.length > 0);
}

export function PanelScreen({ locale, initialState, onLocaleChange, onEditPanel }: PanelScreenProps) {
	const copy = getOwnerCopy(locale);
	const [state, setState] = useState<OwnerWebState>(initialState);
	const panel = state.snapshot.content;

	const [mission, setMission] = useState(panel.mission);
	const [goals, setGoals] = useState<Goal[]>([...panel.goals]);
	const [stage, setStage] = useState<Stage>(panel.stage);
	const [monthlyBudget, setMonthlyBudget] = useState(String(panel.limits.monthlyBudget));
	const [approvalActions, setApprovalActions] = useState(panel.limits.actionsNeedingApproval.join(", "));
	const [neverAllowedActions, setNeverAllowedActions] = useState(panel.limits.neverAllowedActions.join(", "));
	const [perfDrafts, setPerfDrafts] = useState<Record<string, string>>(() =>
		Object.fromEntries(panel.performance.map((measure) => [measure.goalId, String(measure.currentValue)])),
	);
	const [saving, setSaving] = useState(false);
	const [statusNote, setStatusNote] = useState<string | null>(null);

	function moveGoal(index: number, delta: -1 | 1) {
		const target = index + delta;
		if (target < 0 || target >= goals.length) {
			return;
		}
		const next = [...goals];
		const [item] = next.splice(index, 1);
		if (!item) {
			return;
		}
		next.splice(target, 0, item);
		setGoals(next);
	}

	function updateGoalTitle(index: number, title: string) {
		setGoals((prev) => prev.map((goal, idx) => (idx === index ? { ...goal, title } : goal)));
	}

	async function handleSave() {
		if (!onEditPanel) {
			return;
		}
		setSaving(true);
		setStatusNote(null);
		try {
			const today = new Date().toISOString().slice(0, 10);
			const performanceUpdates = panel.performance
				.map((measure) => {
					const raw = perfDrafts[measure.goalId];
					const numeric = Number(raw);
					if (raw === undefined || !Number.isFinite(numeric) || numeric === measure.currentValue) {
						return null;
					}
					return { goalId: measure.goalId, value: numeric, date: today };
				})
				.filter((item): item is NonNullable<typeof item> => item !== null);

			const nextState = await onEditPanel({
				mission: mission.trim(),
				goals,
				stage,
				limits: {
					monthlyBudget: Number(monthlyBudget),
					actionsNeedingApproval: parseList(approvalActions),
					neverAllowedActions: parseList(neverAllowedActions),
				},
				...(performanceUpdates.length > 0 ? { performanceUpdates } : {}),
			});
			setState(nextState);
			setStatusNote(`${copy.savedStatus} (${copy.versionLabel} ${nextState.snapshot.version})`);
		} finally {
			setSaving(false);
		}
	}

	return (
		<OwnerShell activeScreen="panel" locale={locale} onLocaleChange={onLocaleChange}>
			<PageHeader
				title={copy.panelTitle}
				subtitle={copy.panelSubtitle}
				meta={
					<Badge data-testid="panel-version">
						{copy.versionLabel} {state.snapshot.version}
					</Badge>
				}
				actions={
					<Button type="button" variant="solid" disabled={saving} onClick={() => void handleSave()}>
						{copy.saveLabel}
					</Button>
				}
			/>

			{statusNote ? <p className="owner-muted">{statusNote}</p> : null}

			<div className="owner-panel-grid">
				<Card title={copy.missionTitle}>
					<Field name="mission">
						<FieldLabel>{copy.missionLabel}</FieldLabel>
						<Textarea value={mission} onValueChange={setMission} />
					</Field>
				</Card>

				<Card title={copy.stageTitle}>
					<fieldset className="owner-stage-group" aria-label={copy.stageTitle}>
						{STAGES.map((option) => (
							<Button
								key={option}
								type="button"
								size="sm"
								variant={stage === option ? "solid" : "soft"}
								onClick={() => setStage(option)}
							>
								{copy.stageLabels[option]}
							</Button>
						))}
					</fieldset>
				</Card>

				<Card title={copy.goalsTitle} subtitle={copy.goalsHint}>
					<div className="owner-form-stack">
						{goals.map((goal, index) => (
							<div className="owner-row" key={goal.id}>
								<Input
									aria-label={`${copy.goalsTitle} ${index + 1}`}
									value={goal.title}
									onValueChange={(value) => updateGoalTitle(index, value)}
								/>
								<div className="owner-lang-switch">
									<Button
										type="button"
										size="sm"
										variant="soft"
										disabled={index === 0}
										onClick={() => moveGoal(index, -1)}
									>
										{copy.moveUpLabel}
									</Button>
									<Button
										type="button"
										size="sm"
										variant="soft"
										disabled={index === goals.length - 1}
										onClick={() => moveGoal(index, 1)}
									>
										{copy.moveDownLabel}
									</Button>
								</div>
							</div>
						))}
					</div>
				</Card>

				<Card title={copy.limitsTitle}>
					<div className="owner-form-stack">
						<Field name="monthlyBudget">
							<FieldLabel>{copy.budgetLabel}</FieldLabel>
							<Input type="number" value={monthlyBudget} onValueChange={setMonthlyBudget} />
						</Field>
						<Field name="approvalActions">
							<FieldLabel>{copy.approvalActionsLabel}</FieldLabel>
							<Input value={approvalActions} onValueChange={setApprovalActions} />
						</Field>
						<Field name="neverAllowedActions">
							<FieldLabel>{copy.neverAllowedLabel}</FieldLabel>
							<Input value={neverAllowedActions} onValueChange={setNeverAllowedActions} />
						</Field>
					</div>
				</Card>

				<Card title={copy.performanceTitle}>
					<div className="owner-form-stack">
						{panel.performance.map((measure) => {
							const goal = panel.goals.find((g) => g.id === measure.goalId);
							return (
								<div className="owner-form-stack" key={measure.goalId}>
									<div className="owner-row">
										<strong>{goal?.title ?? measure.goalId}</strong>
										<Badge>{measure.status}</Badge>
									</div>
									<p className="owner-muted">
										{copy.targetLabel}: {measure.target} | {copy.currentLabel}: {measure.currentValue} (
										{measure.trend})
									</p>
									<Field name={`perf-${measure.goalId}`}>
										<FieldLabel>{copy.newValueLabel}</FieldLabel>
										<Input
											type="number"
											value={perfDrafts[measure.goalId] ?? String(measure.currentValue)}
											onValueChange={(value) =>
												setPerfDrafts((prev) => ({
													...prev,
													[measure.goalId]: value,
												}))
											}
										/>
									</Field>
								</div>
							);
						})}
					</div>
				</Card>

				<Card title={copy.marketPositionTitle}>
					<ul>
						{panel.marketPosition.map((item) => (
							<li key={item}>{item}</li>
						))}
					</ul>
				</Card>
			</div>
		</OwnerShell>
	);
}
