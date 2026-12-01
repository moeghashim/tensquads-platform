// Node server entry point for the tensquads runtime.
// Usage: node ./dist/server.js [configPath]
import { fileURLToPath } from "node:url";
import { startRuntime } from "./app.js";
import { loadRuntimeConfig } from "./config.js";

export async function runServer(configPath?: string): Promise<void> {
	const config = loadRuntimeConfig(configPath);
	const app = await startRuntime(config);

	const shutdown = async () => {
		await app.stop();
		process.exit(0);
	};

	process.once("SIGINT", () => {
		void shutdown();
	});
	process.once("SIGTERM", () => {
		void shutdown();
	});

	console.log(`tensquads runtime started (dataDir=${config.dataDir})`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	await runServer(process.argv[2]);
}
