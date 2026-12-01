// Ordering and ranking functions for panel goals.
import type { Goal, RankedGoal } from "./types.js";

export function rankGoals(goals: readonly Goal[]): readonly RankedGoal[] {
	const count = goals.length;
	return goals.map((goal, index) => ({
		...goal,
		rank: index + 1,
		weight: count - index,
	}));
}

export function getGoalRank(goals: readonly Goal[], goalId: string): number {
	const index = goals.findIndex((goal) => goal.id === goalId);
	if (index === -1) {
		throw new RangeError(`Goal "${goalId}" does not exist.`);
	}
	return index + 1;
}

export function reorderGoals(goals: readonly Goal[], orderedIds: readonly string[]): readonly Goal[] {
	if (orderedIds.length !== goals.length) {
		throw new RangeError("orderedIds must include each goal once.");
	}

	const byId = new Map(goals.map((goal) => [goal.id, goal]));
	const seen = new Set<string>();
	const next: Goal[] = [];

	for (const id of orderedIds) {
		if (seen.has(id)) {
			throw new RangeError(`Goal "${id}" appears twice in orderedIds.`);
		}
		const goal = byId.get(id);
		if (!goal) {
			throw new RangeError(`Goal "${id}" does not exist.`);
		}
		seen.add(id);
		next.push(goal);
	}

	return next;
}
