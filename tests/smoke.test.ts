// The runner for the requirement tests. Each later test names the ID of its requirement.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as core from "../packages/core/src/index.js";

test("the core package loads", () => {
	assert.equal(typeof core, "object");
});
