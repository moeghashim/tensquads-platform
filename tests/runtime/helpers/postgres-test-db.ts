// Ephemeral PostgreSQL helper for EVD-4 tests.
// Uses TENSQUADS_TEST_DATABASE_URL (or DATABASE_URL) when set, or starts a local Postgres cluster via initdb/pg_ctl.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { Client } from "pg";

export interface TestPostgresDatabase {
	readonly connectionString: string;
	cleanup(): Promise<void>;
}

function hasServerBinaries(dir: string): boolean {
	return existsSync(join(dir, "postgres")) && existsSync(join(dir, "initdb")) && existsSync(join(dir, "pg_ctl"));
}

function findPostgresBinDir(): string | undefined {
	const candidates: string[] = [];
	if (process.env.PG_BIN_DIR) {
		candidates.push(process.env.PG_BIN_DIR);
	}
	if (process.env.PATH) {
		candidates.push(...process.env.PATH.split(delimiter).filter(Boolean));
	}
	for (const base of ["/opt/homebrew/opt", "/usr/local/opt"]) {
		if (existsSync(base)) {
			for (const entry of readdirSync(base)) {
				if (entry.startsWith("postgresql")) {
					candidates.push(join(base, entry, "bin"));
				}
			}
		}
	}
	if (existsSync("/usr/lib/postgresql")) {
		for (const version of readdirSync("/usr/lib/postgresql")) {
			candidates.push(join("/usr/lib/postgresql", version, "bin"));
		}
	}
	return candidates.find(hasServerBinaries);
}

function getFreePort(): Promise<number> {
	return new Promise((resolve, reject) => {
		const server = createServer();
		server.unref();
		server.on("error", reject);
		server.listen(0, "127.0.0.1", () => {
			const address = server.address();
			if (!address || typeof address === "string") {
				server.close(() => reject(new Error("Could not allocate a free TCP port for local Postgres.")));
				return;
			}
			const { port } = address;
			server.close((error) => {
				if (error) {
					reject(error);
					return;
				}
				resolve(port);
			});
		});
	});
}

async function createIsolatedDatabase(adminUrl: string): Promise<TestPostgresDatabase> {
	const dbName = `evd4_test_${randomBytes(6).toString("hex")}`;
	const admin = new Client({ connectionString: adminUrl });
	await admin.connect();
	try {
		await admin.query(`CREATE DATABASE "${dbName}"`);
	} finally {
		await admin.end();
	}

	const url = new URL(adminUrl);
	url.pathname = `/${dbName}`;

	return {
		connectionString: url.toString(),
		async cleanup(): Promise<void> {
			const cleaner = new Client({ connectionString: adminUrl });
			await cleaner.connect();
			try {
				await cleaner.query(
					"SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()",
					[dbName],
				);
				await cleaner.query(`DROP DATABASE IF EXISTS "${dbName}"`);
			} finally {
				await cleaner.end();
			}
		},
	};
}

async function startLocalPostgres(): Promise<TestPostgresDatabase> {
	const binDir = findPostgresBinDir();
	if (!binDir) {
		throw new Error(
			"Could not find local Postgres binaries (postgres, initdb, pg_ctl). Install Postgres or set TENSQUADS_TEST_DATABASE_URL.",
		);
	}
	const initdbBin = join(binDir, "initdb");
	const pgCtlBin = join(binDir, "pg_ctl");

	const root = mkdtempSync(join(tmpdir(), "tensquads-pg-"));
	const dataDir = join(root, "data");
	const socketDir = join(root, "sock");
	const logFile = join(root, "postgres.log");
	mkdirSync(socketDir, { recursive: true });

	try {
		const port = await getFreePort();
		execFileSync(initdbBin, ["-D", dataDir, "-U", "postgres", "-A", "trust", "--encoding=UTF8", "--no-locale"], {
			stdio: "pipe",
		});
		execFileSync(
			pgCtlBin,
			["-D", dataDir, "-l", logFile, "-w", "-o", `-h 127.0.0.1 -p ${port} -k ${socketDir} -F`, "start"],
			{ stdio: "pipe" },
		);

		const connectionString = `postgresql://postgres@127.0.0.1:${port}/postgres`;
		return {
			connectionString,
			async cleanup(): Promise<void> {
				try {
					execFileSync(pgCtlBin, ["-D", dataDir, "-m", "immediate", "-w", "stop"], { stdio: "pipe" });
				} finally {
					rmSync(root, { recursive: true, force: true });
				}
			},
		};
	} catch (error) {
		rmSync(root, { recursive: true, force: true });
		throw new Error(
			`Could not start local Postgres for EVD-4 tests. Install Postgres (initdb, pg_ctl) or set TENSQUADS_TEST_DATABASE_URL. Cause: ${
				error instanceof Error ? error.message : String(error)
			}`,
		);
	}
}

export async function createTestPostgresDatabase(): Promise<TestPostgresDatabase> {
	const configuredUrl = process.env.TENSQUADS_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
	if (configuredUrl && configuredUrl.trim() !== "") {
		return createIsolatedDatabase(configuredUrl.trim());
	}
	return startLocalPostgres();
}
