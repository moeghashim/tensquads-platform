// Small Standard Schema v1 helper for Cordis plugin configs.

export interface ConfigIssue {
	readonly message: string;
	readonly path?: readonly PropertyKey[];
}

export type ConfigValidationResult<T> =
	| { readonly value: T; readonly issues?: undefined }
	| { readonly issues: readonly ConfigIssue[] };

export interface StandardConfigSchema<T> {
	readonly "~standard": {
		readonly version: 1;
		readonly vendor: string;
		readonly validate: (value: unknown) => ConfigValidationResult<T>;
	};
}

export type ConfigValidator<T> = (input: unknown) => T | { readonly issues: readonly ConfigIssue[] };

export function createConfigSchema<T>(validate: ConfigValidator<T>): StandardConfigSchema<T> {
	return {
		"~standard": {
			version: 1,
			vendor: "tensquads-platform",
			validate(value: unknown): ConfigValidationResult<T> {
				const outcome = validate(value);
				if (outcome !== null && typeof outcome === "object" && "issues" in outcome) {
					return { issues: outcome.issues };
				}
				return { value: outcome };
			},
		},
	};
}

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function issue(message: string, path?: readonly PropertyKey[]): { readonly issues: readonly ConfigIssue[] } {
	return {
		issues: [path ? { message, path } : { message }],
	};
}
