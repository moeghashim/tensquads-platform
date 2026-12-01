// Runs the TLC model checker on every TLA+ model in models/.
// Downloads and verifies a pinned tla2tools.jar when needed.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

export const TLA_VERSION = "v1.7.4";
export const TLA_JAR_URL = `https://github.com/tlaplus/tlaplus/releases/download/${TLA_VERSION}/tla2tools.jar`;
export const TLA_JAR_SHA256 = "936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88";

const root = new URL("..", import.meta.url).pathname;

export function sha256Buffer(buffer) {
	return createHash("sha256").update(buffer).digest("hex");
}

function hasJava() {
	return spawnSync("java", ["-version"], { stdio: "ignore" }).status === 0;
}

async function ensureJar(jarPath) {
	if (!existsSync(jarPath)) {
		mkdirSync(join(root, ".cache"), { recursive: true });
		console.log(`Downloading tla2tools.jar (${TLA_VERSION})...`);
		const response = await fetch(TLA_JAR_URL);
		if (!response.ok) {
			throw new Error(`Failed to download tla2tools.jar: HTTP ${response.status}`);
		}
		writeFileSync(jarPath, Buffer.from(await response.arrayBuffer()));
	}

	const actualSha = sha256Buffer(readFileSync(jarPath));
	if (actualSha !== TLA_JAR_SHA256) {
		throw new Error(`SHA-256 mismatch for ${jarPath}: expected ${TLA_JAR_SHA256}, got ${actualSha}`);
	}
}

export function findTlaFiles(modelsDir) {
	if (!existsSync(modelsDir)) {
		return [];
	}
	return readdirSync(modelsDir)
		.filter((name) => name.endsWith(".tla"))
		.sort();
}

function runTlcOnModel(modelsDir, jarPath, file) {
	const modelName = basename(file, ".tla");
	const cfgFile = `${modelName}.cfg`;
	if (!existsSync(join(modelsDir, cfgFile))) {
		throw new Error(`missing config file models/${cfgFile}`);
	}

	const metaDir = join(root, ".cache", "tlc-states", modelName);
	mkdirSync(metaDir, { recursive: true });

	console.log(`Running TLC on models/${file}...`);
	const result = spawnSync(
		"java",
		[
			"-XX:+UseParallelGC",
			"-cp",
			jarPath,
			"tlc2.TLC",
			"-workers",
			"auto",
			"-cleanup",
			"-metadir",
			metaDir,
			"-config",
			cfgFile,
			file,
		],
		{ cwd: modelsDir, stdio: "inherit" },
	);

	if (result.status !== 0) {
		throw new Error(`models/${file} exited with code ${result.status ?? 1}`);
	}
}

async function main() {
	const optional = process.argv.includes("--optional") && !process.env.CI;
	if (!hasJava()) {
		const message = "Java runtime not found. Install Java 17+ to run TLC locally.";
		if (optional) {
			console.log(`tlc skipped: ${message}`);
			return;
		}
		throw new Error(message);
	}

	const modelsDir = join(root, "models");
	const tlaFiles = findTlaFiles(modelsDir);
	if (tlaFiles.length === 0) {
		console.log("tlc passed: no .tla files found in models/.");
		return;
	}

	const jarPath = process.env.TLA2TOOLS_JAR || join(root, ".cache", `tla2tools-${TLA_VERSION}.jar`);
	await ensureJar(jarPath);

	for (const file of tlaFiles) {
		runTlcOnModel(modelsDir, jarPath, file);
	}
	console.log(`tlc passed: checked ${tlaFiles.length} model(s).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	main().catch((error) => {
		console.error(`tlc failed: ${error.message}`);
		process.exit(1);
	});
}
