import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import { createModels } from "@earendil-works/pi-ai/models";
import {
	createRegistry,
	defineDoc,
	defineEntry,
	Harness,
	ReadOnlySession,
} from "@earendil-works/pi-durable";
import { openNodeSqliteStorage } from "@earendil-works/pi-durable/storage/sqlite/node";

const BusinessDoc = defineDoc<{ businessName: string; currency: string }>({
	kind: "squad.business",
	version: 1,
	scope: "conversation",
	history: "latest",
	fork: "initial",
	initial: () => ({ businessName: "", currency: "USD" }),
	checkpointWhen: () => false,
});

const AuditEntry = defineEntry<{ note: string }>("squad.audit");

test("Decision 14: two SQLite stores open side by side in one Node process stay completely separate", async () => {
	const dir = mkdtempSync(join(tmpdir(), "pidurable-d14-"));
	const pathA = join(dir, "business-alpha.sqlite");
	const pathB = join(dir, "business-beta.sqlite");
	const context = BACKGROUND_CONTEXT;

	try {
		const harnessA = await Harness.open(
			await openNodeSqliteStorage(pathA),
			{ models: createModels(), registry: createRegistry() },
			context,
		);
		const harnessB = await Harness.open(
			await openNodeSqliteStorage(pathB),
			{ models: createModels(), registry: createRegistry() },
			context,
		);

		try {
			const rootA = await harnessA.root(context);
			const rootB = await harnessB.root(context);

			await rootA.commit(async (tx) => {
				const doc = await tx.doc(BusinessDoc, rootA.id);
				doc.businessName = "Alpha Bakery";
				doc.currency = "USD";
				await tx.appendEntry(AuditEntry, rootA.id, { data: { note: "alpha-only" } });
			}, context);

			await rootB.commit(async (tx) => {
				const doc = await tx.doc(BusinessDoc, rootB.id);
				doc.businessName = "Beta Coffee";
				doc.currency = "SAR";
				await tx.appendEntry(AuditEntry, rootB.id, { data: { note: "beta-only" } });
			}, context);

			assert.deepEqual(await harnessA.snapshot(BusinessDoc, rootA.id, context), {
				businessName: "Alpha Bakery",
				currency: "USD",
			});
			assert.deepEqual(await harnessB.snapshot(BusinessDoc, rootB.id, context), {
				businessName: "Beta Coffee",
				currency: "SAR",
			});

			const entriesA = await rootA.commit((tx) => tx.scanEntries({ conversationId: rootA.id }, 20), context);
			const entriesB = await rootB.commit((tx) => tx.scanEntries({ conversationId: rootB.id }, 20), context);
			assert.deepEqual(
				entriesA.items.filter((e) => AuditEntry.is(e)).map((e) => e.data.note),
				["alpha-only"],
			);
			assert.deepEqual(
				entriesB.items.filter((e) => AuditEntry.is(e)).map((e) => e.data.note),
				["beta-only"],
			);

			// A read-only viewer can open the same SQLite file beside the single writer,
			// but every write on the viewer rejects with ReadOnlySession.
			const viewerA = await Harness.open(
				await openNodeSqliteStorage(pathA),
				{ models: createModels(), registry: createRegistry(), readOnly: true },
				context,
			);
			try {
				const viewerRoot = await viewerA.root(context);
				assert.deepEqual(await viewerA.snapshot(BusinessDoc, viewerRoot.id, context), {
					businessName: "Alpha Bakery",
					currency: "USD",
				});
				await assert.rejects(
					() =>
						viewerRoot.commit(async (tx) => {
							await tx.appendEntry(AuditEntry, viewerRoot.id, { data: { note: "forbidden" } });
						}, context),
					(err: unknown) => err instanceof ReadOnlySession,
				);
			} finally {
				await viewerA.close(context);
			}
		} finally {
			await harnessA.close(context);
			await harnessB.close(context);
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
