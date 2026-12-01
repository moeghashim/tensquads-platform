// Checks that recorded state transitions match the TLA+ model specs.
// Has no dependencies. Runs in make verify and CI.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const defaultRoot = new URL("..", import.meta.url).pathname;

function escapeRegex(value) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function checkModelFile(spec, rootDir) {
	const modelPath = join(rootDir, spec.modelFile);
	if (!existsSync(modelPath)) {
		return [`${spec.model}: missing model file ${spec.modelFile}`];
	}

	const errors = [];
	const modelText = readFileSync(modelPath, "utf8");
	for (const state of spec.states) {
		if (!modelText.includes(`"${state}"`)) {
			errors.push(`${spec.model}: state "${state}" is not in ${spec.modelFile}`);
		}
	}

	const actions = new Set(spec.transitions.map((item) => item.action));
	for (const action of actions) {
		const pattern = new RegExp(`\\b${escapeRegex(action)}\\b`);
		if (!pattern.test(modelText)) {
			errors.push(`${spec.model}: action "${action}" is not in ${spec.modelFile}`);
		}
	}
	return errors;
}

function checkCodeFile(spec, rootDir) {
	if (typeof spec.codeFile !== "string" || spec.codeFile.trim() === "") {
		return [];
	}

	const codePath = join(rootDir, spec.codeFile);
	if (!existsSync(codePath)) {
		return [`${spec.model}: missing code file ${spec.codeFile}`];
	}

	const errors = [];
	const codeText = readFileSync(codePath, "utf8");
	for (const state of spec.states) {
		if (!codeText.includes(`"${state}"`)) {
			errors.push(`${spec.model}: state "${state}" is not in ${spec.codeFile}`);
		}
	}
	return errors;
}

export function checkSpecAgainstFiles(spec, rootDir) {
	if (!spec || typeof spec.model !== "string" || !Array.isArray(spec.states) || !Array.isArray(spec.transitions)) {
		return ["Invalid state spec: must have model, states and transitions."];
	}
	return [...checkModelFile(spec, rootDir), ...checkCodeFile(spec, rootDir)];
}

export function checkTraceAgainstSpec(trace, spec, sourceLabel = "trace") {
	if (!trace || !Array.isArray(trace.transitions)) {
		return [`${sourceLabel}: trace has no transitions list`];
	}

	const errors = [];
	const allowedStates = new Set(spec.states);
	const allowedTransitions = new Set(spec.transitions.map((item) => `${item.from}|${item.action}|${item.to}`));

	for (let index = 0; index < trace.transitions.length; index += 1) {
		const step = trace.transitions[index];
		const stepLabel = `${sourceLabel}[${index}]`;
		if (!allowedStates.has(step.from)) {
			errors.push(`${stepLabel}: unknown source state "${step.from}" in model ${spec.model}`);
		}
		if (!allowedStates.has(step.to)) {
			errors.push(`${stepLabel}: unknown target state "${step.to}" in model ${spec.model}`);
		}
		if (!allowedTransitions.has(`${step.from}|${step.action}|${step.to}`)) {
			errors.push(
				`${stepLabel}: transition "${step.from}" --(${step.action})--> "${step.to}" is not in model ${spec.model}`,
			);
		}
	}
	return errors;
}

function loadModelSpecs(rootDir) {
	const modelsDir = join(rootDir, "models");
	const specs = new Map();
	const errors = [];
	if (!existsSync(modelsDir)) {
		return { specs, errors };
	}

	const specFiles = readdirSync(modelsDir)
		.filter((name) => name.endsWith(".states.json"))
		.sort();
	for (const file of specFiles) {
		const spec = JSON.parse(readFileSync(join(modelsDir, file), "utf8"));
		specs.set(spec.model, spec);
		errors.push(...checkSpecAgainstFiles(spec, rootDir));
	}
	return { specs, errors };
}

function checkTraceDirectory(traceDir, specs) {
	const tracedModels = new Set();
	const errors = [];
	let traceFileCount = 0;
	let transitionCount = 0;

	if (!existsSync(traceDir)) {
		return { tracedModels, errors, traceFileCount, transitionCount };
	}

	const traceFiles = readdirSync(traceDir)
		.filter((name) => name.endsWith(".json"))
		.sort();
	for (const file of traceFiles) {
		const trace = JSON.parse(readFileSync(join(traceDir, file), "utf8"));
		traceFileCount += 1;
		const spec = specs.get(trace.model);
		if (!spec) {
			errors.push(`${file}: unknown model "${trace.model}"`);
			continue;
		}
		tracedModels.add(trace.model);
		transitionCount += Array.isArray(trace.transitions) ? trace.transitions.length : 0;
		errors.push(...checkTraceAgainstSpec(trace, spec, file));
	}
	return { tracedModels, errors, traceFileCount, transitionCount };
}

export function runStateTraceCheck({
	rootDir = defaultRoot,
	traceDir = join(rootDir, ".cache", "state-traces"),
	requireTraces = false,
} = {}) {
	const { specs, errors } = loadModelSpecs(rootDir);
	const traceResult = checkTraceDirectory(traceDir, specs);
	errors.push(...traceResult.errors);

	if (requireTraces) {
		for (const modelName of specs.keys()) {
			if (!traceResult.tracedModels.has(modelName)) {
				errors.push(`No recorded state trace found for model "${modelName}" in ${traceDir}`);
			}
		}
	}

	return {
		ok: errors.length === 0,
		errors,
		modelCount: specs.size,
		traceFileCount: traceResult.traceFileCount,
		transitionCount: traceResult.transitionCount,
	};
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	const requireTraces = process.argv.includes("--require-traces");
	const result = runStateTraceCheck({ requireTraces });
	if (!result.ok) {
		console.error(`state-traces failed: ${result.errors.length} problem(s)`);
		for (const error of result.errors) {
			console.error(`  - ${error}`);
		}
		process.exit(1);
	}
	console.log(
		`state-traces passed: ${result.modelCount} model(s), ${result.traceFileCount} trace file(s), ${result.transitionCount} transition(s)`,
	);
}
