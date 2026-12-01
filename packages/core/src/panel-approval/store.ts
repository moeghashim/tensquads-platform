// Small storage interface for versioned panel snapshots (PNL-8).
// Storage backend stays behind this interface until Q2 is closed.

export interface PanelSnapshot<T> {
	readonly version: number;
	readonly content: T;
}

export interface PanelVersionStore<T> {
	save(snapshot: PanelSnapshot<T>): void;
	get(version: number): PanelSnapshot<T> | undefined;
	latest(): PanelSnapshot<T> | undefined;
	list(): readonly PanelSnapshot<T>[];
}

export class InMemoryPanelVersionStore<T> implements PanelVersionStore<T> {
	readonly #snapshots = new Map<number, PanelSnapshot<T>>();
	#latestVersion = 0;

	save(snapshot: PanelSnapshot<T>): void {
		if (this.#snapshots.has(snapshot.version)) {
			throw new Error(`Panel version ${snapshot.version} already exists`);
		}
		const stored: PanelSnapshot<T> = {
			version: snapshot.version,
			content: structuredClone(snapshot.content),
		};
		this.#snapshots.set(snapshot.version, stored);
		if (snapshot.version > this.#latestVersion) {
			this.#latestVersion = snapshot.version;
		}
	}

	get(version: number): PanelSnapshot<T> | undefined {
		const stored = this.#snapshots.get(version);
		if (!stored) {
			return undefined;
		}
		return {
			version: stored.version,
			content: structuredClone(stored.content),
		};
	}

	latest(): PanelSnapshot<T> | undefined {
		if (this.#latestVersion === 0) {
			return undefined;
		}
		return this.get(this.#latestVersion);
	}

	list(): readonly PanelSnapshot<T>[] {
		return [...this.#snapshots.values()]
			.sort((left, right) => left.version - right.version)
			.map((snapshot) => ({
				version: snapshot.version,
				content: structuredClone(snapshot.content),
			}));
	}
}
