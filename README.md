# tensquads-platform

tensquads gives a small business a squad of bots. One master, Petra, talks to the owner. Petra gives work to the bots and decides with the business control panel. The platform in this repository makes these squads and runs them.

## The three layers

- **Layer 1, the build board,** is the place where the team and the build agents build the platform. It is tenchefs.
- **Layer 2, the platform,** is a factory. The team uses it to make the squads and to run them.
- **Layer 3, the squads,** are the output. A squad is Petra and the bots of one company. The owner of that company uses it.

`docs/PRD.md`, section 2, says what goes where. Section 12 shows the progress of the three layers.

## State

Design only. This repository has no product code yet.

| Part | State |
| --- | --- |
| Product plan | Written. See `docs/PLAN.md`. |
| Requirements | 68 decided, 1 unknown, 10 for a later version, 0 built, in three layers. See `docs/PRD.md`. |
| Stack | Listed. Nobody has tested a tool. See `docs/STACK.md`. |
| Decisions | 31 approved. See `docs/DECISIONS.md`. |
| Open questions | See `docs/OPEN-QUESTIONS.md`. |
| Petra | Not built. Described in `bots/petra/bot.json`. |
| Machu, the research bot | Not built. A demo in version 1. Described in `bots/machu/bot.json`. |
| Runtime | Not built. One Node server. See decision 14. |
| Build board | Not built. Its code goes into the tenchefs repository. See decision 11. |

## Where things are

| Path | What it holds |
| --- | --- |
| `AGENTS.md` | The rules for each agent that works in this repository. Read it first. |
| `docs/PLAN.md` | The product: the control panel, how Petra decides, one example. |
| `docs/PRD.md` | The requirements of the three layers. Each one has a status, a check and a build state. |
| `docs/STACK.md` | Each outside tool, with its link, its state and its known risk. |
| `docs/DECISIONS.md` | The approved decisions and the rule for models and code. |
| `docs/DONE-RECORD.md` | How a job proves that it is done. |
| `docs/OPEN-QUESTIONS.md` | What is not decided. Do not build on these. |
| `bots/<name>/bot.json` | One description file for each bot. The build board reads it. |
| `scripts/verify.mjs` | The verify run. `make verify` starts it. |

## Verify

```sh
make verify
```

The command needs Node 22 or later. It has no other dependencies. A job is done only when this command passes in CI.
