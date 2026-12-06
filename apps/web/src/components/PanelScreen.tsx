import {
	Badge,
	type BadgeTone,
	Button,
	Card,
	Field,
	FieldLabel,
	Input,
	PageHeader,
	SegmentedControl,
	SegmentedControlIndicator,
	SegmentedControlItem,
	Textarea,
} from "@tensquads/ui/react";
import {
	type Goal,
	type MeasureStatus,
	type OwnerLocale,
	type PanelEditInput,
	STAGES,
	type Stage,
} from "@tensquads-platform/core";
import { useState } from "react";
import { getOwnerCopy } from "../lib/i18n.js";
import type { OwnerWebState } from "../server/owner-store.js";
import { OwnerShell } from "./OwnerShell.js";

interface PanelScreenProps {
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

function isStage(value: unknown): value is Stage {
	return typeof value === "string" && (STAGES as readonly string[]).includes(value);
}

function measureStatusTone(status: MeasureStatus): BadgeTone {
	if (status === "on track") {
		return "success";
	}
	if (status === "at risk") {
		return "warning";
	}
	return "danger";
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
					<Button type="button" variant="solid" pill disabled={saving} onClick={() => void handleSave()}>
						{copy.saveLabel}
					</Button>
				}
			/>

			{statusNote ? (
				<p className="owner-status-note" role="status">
					{statusNote}
				</p>
			) : null}

			<div className="owner-panel-grid">
				<Card title={copy.missionTitle}>
					<Field name="mission">
						<FieldLabel>{copy.missionLabel}</FieldLabel>
						<Textarea dir="auto" value={mission} onValueChange={setMission} />
					</Field>
				</Card>

				<Card title={copy.stageTitle} subtitle={copy.stageSubtitle}>
					<div className="owner-field-stack">
						<span className="owner-field-label">{copy.stageCurrentLabel}</span>
						<SegmentedControl
							aria-label={copy.stageTitle}
							value={stage}
							onValueChange={(next) => {
								if (isStage(next)) {
									setStage(next);
								}
							}}
						>
							<SegmentedControlIndicator />
							{STAGES.map((option) => (
								<SegmentedControlItem key={option} value={option}>
									{copy.stageLabels[option]}
								</SegmentedControlItem>
							))}
						</SegmentedControl>
					</div>
				</Card>

				<Card title={copy.goalsTitle} subtitle={copy.goalsHint}>
					<ol className="owner-goals-list">
						{goals.map((goal, index) => (
							<li className="owner-goal-item" key={goal.id}>
								<Input
									dir="auto"
									aria-label={`${copy.goalsTitle} ${index + 1}`}
									value={goal.title}
									onValueChange={(value) => updateGoalTitle(index, value)}
								/>
								<div className="owner-goal-actions">
									<Button
										type="button"
										size="sm"
										variant="soft"
										pill
										disabled={index === 0}
										onClick={() => moveGoal(index, -1)}
									>
										{copy.moveUpLabel}
									</Button>
									<Button
										type="button"
										size="sm"
										variant="soft"
										pill
										disabled={index === goals.length - 1}
										onClick={() => moveGoal(index, 1)}
									>
										{copy.moveDownLabel}
									</Button>
								</div>
							</li>
						))}
					</ol>
				</Card>

				<Card title={copy.limitsTitle} subtitle={copy.limitsSubtitle}>
					<div className="owner-form-stack">
						<Field name="monthlyBudget">
							<FieldLabel>{copy.budgetLabel}</FieldLabel>
							<Input
								className="owner-num-input"
								type="number"
								value={monthlyBudget}
								onValueChange={setMonthlyBudget}
							/>
						</Field>
						<Field name="approvalActions">
							<FieldLabel>{copy.approvalActionsLabel}</FieldLabel>
							<Input dir="auto" value={approvalActions} onValueChange={setApprovalActions} />
						</Field>
						<Field name="neverAllowedActions">
							<FieldLabel>{copy.neverAllowedLabel}</FieldLabel>
							<Input dir="auto" value={neverAllowedActions} onValueChange={setNeverAllowedActions} />
						</Field>
					</div>
				</Card>

				<Card title={copy.performanceTitle}>
					<div className="owner-perf-list">
						{panel.performance.map((measure) => {
							const goal = panel.goals.find((g) => g.id === measure.goalId);
							return (
								<div className="owner-perf-row" key={measure.goalId}>
									<div className="owner-perf-head">
										<strong>{goal?.title ?? measure.goalId}</strong>
										<Badge tone={measureStatusTone(measure.status)}>
											{copy.measureStatusLabels[measure.status]}
										</Badge>
									</div>
									<p className="owner-perf-meta">
										{copy.targetLabel}: {measure.target} · {copy.currentLabel}: {measure.currentValue} (
										{copy.trendLabels[measure.trend]})
									</p>
									<Field name={`perf-${measure.goalId}`}>
										<FieldLabel>{copy.newValueLabel}</FieldLabel>
										<Input
											className="owner-num-input"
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

				<Card title={copy.marketPositionTitle} subtitle={copy.marketPositionSubtitle}>
					<ul className="owner-position-list">
						{panel.marketPosition.map((item) => (
							<li key={item}>
								<bdi>{item}</bdi>
							</li>
						))}
					</ul>
				</Card>
			</div>
		</OwnerShell>
	);
}
