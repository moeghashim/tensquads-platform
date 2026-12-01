import assert from "node:assert/strict";
import { test } from "node:test";
import { findTlaFiles, sha256Buffer, TLA_JAR_SHA256, TLA_JAR_URL, TLA_VERSION } from "../run-tlc.mjs";

const modelsDir = new URL("../../models", import.meta.url).pathname;

test("run-tlc pins version, URL, and SHA-256", () => {
	assert.match(TLA_VERSION, /^v\d+\.\d+\.\d+$/);
	assert.ok(TLA_JAR_URL.includes(TLA_VERSION));
	assert.match(TLA_JAR_SHA256, /^[a-f0-9]{64}$/);
	assert.equal(sha256Buffer(Buffer.from("abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("run-tlc discovers models/PanelApproval.tla", () => {
	const files = findTlaFiles(modelsDir);
	assert.ok(files.includes("PanelApproval.tla"));
});
