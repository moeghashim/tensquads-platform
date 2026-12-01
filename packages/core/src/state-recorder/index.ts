// Records state transitions made by code during tests.
// Verify checks these traces against the TLA+ model.

export interface StateTransition {
	readonly model: string;
	readonly from: string;
	readonly action: string;
	readonly to: string;
	readonly timestamp: string;
}

export interface StateTrace {
	readonly model: string;
	readonly transitions: readonly StateTransition[];
}

export class StateRecorder {
	readonly model: string;
	readonly #transitions: StateTransition[] = [];

	constructor(model: string) {
		this.model = model;
	}

	record(from: string, action: string, to: string): StateTransition {
		const entry: StateTransition = {
			model: this.model,
			from,
			action,
			to,
			timestamp: new Date().toISOString(),
		};
		this.#transitions.push(entry);
		return entry;
	}

	getTrace(): StateTrace {
		return {
			model: this.model,
			transitions: [...this.#transitions],
		};
	}
}
