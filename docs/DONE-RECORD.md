# The done record

Status: proposed. The principle is the rule of this project: done means a passing verify run in CI and a merged pull request. This file describes how to record the evidence.

## The principle

The report of an agent that it finished is a claim. Evidence comes from something else: the environment, a check, or a second party.

## Five rules

1. **Define "done" before the work starts.** Write the goal as checks that a machine can run. A different agent or a person writes them, not the worker.
2. **The worker cannot change the checks.** If a job changes its own checks, verify fails.
3. **The evidence comes from a neutral place.** The verify run happens in CI, not in the sandbox of the agent. CI writes the record. The worker does not.
4. **Anyone can run it again.** The record names the commit, the command, the exit code and the log.
5. **A second agent tries to break it.** A reviewer that did not do the work gets the goal and the evidence. Its task is to find a case that fails.

## The fields of a record

| Field | Example |
| --- | --- |
| `goal` | `petra#4`: a request with a discount returns "needs a yes" |
| `checks` | The ids of the tests and rules, written before the work |
| `commit` | The full commit hash |
| `command` | `make verify` |
| `exitCode` | `0` |
| `log` | A link to the CI log |
| `outputs` | A hash of each output file |
| `producedBy` | The CI run and its number |
| `reviewer` | Pass or fail, with the case that the reviewer tried |

## For a research bot

A research job has no test suite. The evidence is different:

- Each finding has a source. Plain code fetches the source again and confirms that the text is there.
- The bot saves a copy of each page with the time and a hash.
- This proves that the source says it. It does not prove that the source is correct.

## Three types of goal

- **A machine can check it.** Strong evidence is possible.
- **An outside record can confirm it.** Check the record in the other system, not the word of the model.
- **It needs judgement.** No proof is possible. Make part of it checkable, and let a person approve the remaining part.

## Known ways around the checks

- The checks are weak. Break the code on purpose, and confirm that a check fails.
- The model writes code for the test, not for the goal. Keep some tests hidden from the worker.
- Someone writes the checks after the work. Rule 1 prevents this.

## Not built

CI does not write a done record yet. `make verify` today checks only the structure of this repository.
