#!/usr/bin/env node

import { spawn } from "node:child_process";

const root = process.cwd();
const isPullRequest = process.env.GITHUB_EVENT_NAME === "pull_request";
const prBase = process.env.PR_BASE;

// Build the workspace packages one time, before the parallel tasks read their dist/ folders.
const buildTask = { name: "build:deps", command: "pnpm", args: ["run", "build:deps"] };

const tasks = [
	{ name: "check", command: "pnpm", args: ["run", "check"] },
	{ name: "test:app", command: "pnpm", args: ["run", "test:app"] },
	{ name: "test:repo", command: "pnpm", args: ["run", "test:repo"] },
	{ name: "test:req", command: "pnpm", args: ["run", "test:req:run"] },
	{ name: "agent:check", command: "pnpm", args: ["run", "agent:check"] },
];

if (isPullRequest) {
	tasks.push({
		name: "fallow:audit",
		command: "pnpm",
		args: ["exec", "fallow", "audit", "--changed-since", prBase || "origin/main", "--no-cache"],
	});
}

function runTask(task) {
	const startedAt = Date.now();
	return new Promise((resolve) => {
		const child = spawn(task.command, task.args, { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
		let output = "";
		child.stdout.on("data", (chunk) => {
			output += chunk;
		});
		child.stderr.on("data", (chunk) => {
			output += chunk;
		});
		child.on("error", (error) => {
			resolve({ ...task, code: 1, ms: Date.now() - startedAt, output: `${output}${error.message}\n` });
		});
		child.on("close", (code) => {
			resolve({ ...task, code: code ?? 1, ms: Date.now() - startedAt, output });
		});
	});
}

function report(result) {
	const seconds = (result.ms / 1000).toFixed(2);
	if (result.code === 0) {
		console.log(`[${result.name}] passed in ${seconds}s`);
		return true;
	}
	console.error(`\n[${result.name}] failed in ${seconds}s (exit ${result.code}):`);
	if (result.output.trim()) {
		console.error(result.output.trimEnd());
	}
	return false;
}

if (!report(await runTask(buildTask))) {
	process.exit(1);
}

const results = await Promise.all(tasks.map(runTask));
const passed = results.map(report).every(Boolean);

if (!passed) {
	process.exit(1);
}
