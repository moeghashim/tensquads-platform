// State machine for panel approval (PNL-5, PNL-6, PNL-7, PNL-8).
// Operates on an opaque panel content type T.
import type { StateRecorder } from "../state-recorder/index.js";
import type { PanelApprovalState } from "./states.js";
import { InMemoryPanelVersionStore, type PanelSnapshot, type PanelVersionStore } from "./store.js";

export class InvalidTransitionError extends Error {
	constructor(from: PanelApprovalState, action: string) {
		super(`Invalid panel approval transition: "${action}" is not allowed from state "${from}"`);
		this.name = "InvalidTransitionError";
	}
}

export interface PanelApprovalOptions<T> {
	readonly store?: PanelVersionStore<T>;
	readonly recorder?: StateRecorder;
}

const READY_STATES = new Set<PanelApprovalState>(["Idle", "Approved", "Declined"]);

export class PanelApprovalMachine<T> {
	#state: PanelApprovalState = "Idle";
	#pendingProposal: T | undefined;
	readonly #store: PanelVersionStore<T>;
	readonly #recorder: StateRecorder | undefined;

	constructor(initialContent: T, options: PanelApprovalOptions<T> = {}) {
		this.#store = options.store ?? new InMemoryPanelVersionStore<T>();
		this.#recorder = options.recorder;
		if (!this.#store.latest()) {
			this.#store.save({ version: 1, content: initialContent });
		}
	}

	getState(): PanelApprovalState {
		return this.#state;
	}

	getVersion(): number {
		return this.getCurrent().version;
	}

	getCurrent(): PanelSnapshot<T> {
		const latest = this.#store.latest();
		if (!latest) {
			throw new Error("Panel store has no initial version");
		}
		return latest;
	}

	getVersionSnapshot(version: number): PanelSnapshot<T> | undefined {
		return this.#store.get(version);
	}

	getPendingProposal(): T | undefined {
		if (this.#pendingProposal === undefined) {
			return undefined;
		}
		return structuredClone(this.#pendingProposal);
	}

	propose(nextContent: T): PanelSnapshot<T> {
		if (!READY_STATES.has(this.#state)) {
			throw new InvalidTransitionError(this.#state, "Propose");
		}
		const previous = this.#state;
		this.#pendingProposal = structuredClone(nextContent);
		this.#state = "Proposed";
		this.#recorder?.record(previous, "Propose", "Proposed");
		return this.getCurrent();
	}

	approve(): PanelSnapshot<T> {
		if (this.#state !== "Proposed" || this.#pendingProposal === undefined) {
			throw new InvalidTransitionError(this.#state, "Approve");
		}
		const nextVersion = this.getVersion() + 1;
		const nextSnapshot: PanelSnapshot<T> = {
			version: nextVersion,
			content: this.#pendingProposal,
		};
		this.#store.save(nextSnapshot);
		this.#pendingProposal = undefined;
		this.#state = "Approved";
		this.#recorder?.record("Proposed", "Approve", "Approved");
		return this.getCurrent();
	}

	decline(): PanelSnapshot<T> {
		if (this.#state !== "Proposed") {
			throw new InvalidTransitionError(this.#state, "Decline");
		}
		this.#pendingProposal = undefined;
		this.#state = "Declined";
		this.#recorder?.record("Proposed", "Decline", "Declined");
		return this.getCurrent();
	}

	ownerChange(nextContent: T): PanelSnapshot<T> {
		if (!READY_STATES.has(this.#state)) {
			throw new InvalidTransitionError(this.#state, "OwnerChange");
		}
		const previous = this.#state;
		const nextVersion = this.getVersion() + 1;
		this.#store.save({ version: nextVersion, content: nextContent });
		this.#state = "Approved";
		this.#recorder?.record(previous, "OwnerChange", "Approved");
		return this.getCurrent();
	}
}
