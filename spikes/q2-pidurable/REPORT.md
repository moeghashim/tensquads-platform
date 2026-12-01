# Q2 spike report: PiDurable first test

This report answers GitHub issue #39 for open question 2.
Only the owner of the project closes open question 2.

## Pinned versions

All tests run on Node.js v26.13.1 with exact npm versions.

| Package | Version | Reason |
| --- | --- | --- |
| `@earendil-works/pi-durable` | `1.7.0` | Newest npm release. Includes signals, tool parks, and Node SQLite storage. |
| `@earendil-works/pi-ai` | `1.7.0` | Matches `pi-durable`. Includes the built-in `faux` test provider. |
| `@earendil-works/chord` | `1.7.0` | Matches `pi-durable`. Provides `BACKGROUND_CONTEXT`. |
| `@earendil-works/pi-schema` | `1.7.0` | Matches `pi-durable`. Defines tool and signal schemas. |

No pinned git commit was needed.
An older spike used a git commit because npm release `1.5.2` lacked signals and tool parks.
Release `1.7.0` ships both on npm.
No real language model or API key was used.

## How to run the tests

Run this command from the repository root:

```bash
cd spikes/q2-pidurable && npm install && npm test
```

All 10 tests across 6 test files pass in about 4 seconds.

## Results

| Item | Result | Evidence | Test file |
| --- | --- | --- | --- |
| 1. EVD-2 crash and restart | PASS | `SIGKILL` killed the worker after a tool commit and mid-tool. On resume, the job finished once. The side-effect file recorded 1 call. | `test/01-evd2-crash-resume.test.ts` |
| 2. Owner approval signal | PASS | A task slept on `owner.approval`. After close and reopen on SQLite, `harness.signal()` woke it with the value. Late signals returned `closed`. | `test/02-owner-approval-signal.test.ts` |
| 3. MCH-10 deadline and signal | PASS | With an injected clock, a signal before the deadline completed the task. Without a signal, the task failed at the exact deadline. | `test/03-mch10-deadline-signal.test.ts` |
| 4. MCH-9 abort | PASS | `root.abort()` stopped a running job and its owned child task. `harness.abortTask()` aborted child tasks bottom-up before the parent abort ran. | `test/04-mch9-abort.test.ts` |
| 5. PNL-11 and decision 20 | PASS | A rewindable doc and a decision entry saved in one `commit()`. `snapshotAsOf()` read old panel versions. Errors and `SIGKILL` rolled back both. | `test/05-pnl11-panel-decision-atomic.test.ts` |
| 6. Decision 14 multi-store | PASS | Two SQLite stores stayed separate in one Node process. A `readOnly: true` harness read safely and rejected writes with `ReadOnlySession`. | `test/06-decision14-multi-store.test.ts` |

## Notes on each item

### 1. EVD-2 crash and restart

Two child-process tests used a real `SIGKILL` signal on SQLite storage.
In test one, the kill happened after the non-replay-safe tool committed and during the next model turn.
After reopen and `harness.resume()`, the job finished once and did not run the tool again.
In test two, the kill happened inside the tool before its result committed.
After reopen, PiDurable did not run the tool again.
Instead, it wrote a `ToolResultEntry` with the `interrupted` diagnostic and let the model finish.

### 2. Owner approval signal

A custom task slept on `OwnerApproval.key("approval")` with no deadline.
While it slept, `harness.wake().active` was `false`.
Closing the harness and reopening the same SQLite file kept the task in the `sleeping` state.
Calling `harness.signal()` delivered the value, woke the task, and completed it.

### 3. MCH-10 deadline and signal

`Harness.open()` accepts custom `now` and `setTimer` functions.
A fake clock controlled all sleep deadlines with no real wait time.
A signal before the deadline woke the task with `wake.reason === "signal"`.
Advancing the clock to the exact deadline woke the task with `wake.reason === "expired"`.
The task then committed a `failed` outcome, and a later signal returned `closed`.

### 4. MCH-9 abort

A tool created an owned child task with `ownership: { kind: "task", taskId }` and parked on it.
Calling `root.abort()` withdrew the run, settled the submission as `unanswered` with reason `aborted`, and aborted the child task.
No live tasks remained after `root.abort()` returned.
A second test verified that `harness.abortTask()` aborts owned children before it runs the parent abort handler.

### 5. PNL-11 and decision 20

PiDurable supports this natively without custom SQLite tables.
`ControlPanelDoc` uses `defineDoc` with `history: "rewindable"`.
`DecisionEntry` uses `defineEntry`.
Updating the panel and appending the decision inside one `root.commit()` runs in one SQLite transaction.
`harness.snapshotAsOf()` reads the exact panel state as of any past decision entry, even after a restart.
Both a thrown error and a `SIGKILL` inside `commit()` left neither the panel update nor the decision entry in SQLite.

### 6. Decision 14 multi-store and one-writer limit

Opening two SQLite files side by side in one Node process kept all documents and entries separate.
PiDurable allows only one writer per SQLite store at a time, with no cross-process lock.
For one Node server, this means the server must keep one `Harness` map keyed by business ID.
All writes and signals for a business must route to that single `Harness` instance.
A second process can open the file only with `readOnly: true`.
Scaling to multiple Node servers later will require routing each business to one server or moving to Cloudflare Durable Objects.

## Risks found

- **Experimental API:** The README warns that the API changes without notice between releases.
- **One writer per store:** Two writable processes on one SQLite file are unsafe. The Node server must enforce single-writer ownership per business.
- **SQLite WAL durability:** Node SQLite uses WAL mode with `synchronous = NORMAL`. Commits survive a process crash, but a power loss can lose the newest commit.
- **Extension overlap with Cordis:** PiDurable has its own extension registry (`defineExtension`, `createRegistry`). Open question 3 must settle how this fits with Cordis.
- **Node version floor:** `@earendil-works/pi-durable@1.7.0` requires Node.js `>=22.19.0` for `node:sqlite`. This repository targets Node 26, which satisfies it.

## Recommendation

**Yes.** PiDurable `1.7.0` passes the first test on all six items.

Use it under these conditions:

1. Pin exact `@earendil-works/pi-*` and `@earendil-works/chord` versions in `package.json`.
2. Keep one in-process `Harness` instance per business SQLite file on the single Node server.
3. Save each control panel change and its decision entry in the same `commit()` call, using a `rewindable` document.
4. Wrap PiDurable calls behind a small platform adapter so future API changes stay isolated.
