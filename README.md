# tensquads-platform

tensquads gives a small business a team of bots. One master, Petra, talks to the owner. Petra gives work to the bots and decides with the business control panel.

## The two things we build

- **The platform** is the product. A business owner uses it. Its screens use tensquads-ui.
- **The build board** is the place where the team and the build agents work each day. It is tenchefs with new views. Its code is in the tenchefs repository.

`docs/PRD.md`, section 2, says what goes where. Section 11 shows the progress of both.

## State

Design only. This repository has no product code yet.

| Part | State |
| --- | --- |
| Product plan | Written. See `docs/PLAN.md`. |
| Requirements | 68 decided, 1 unknown, 10 for a later version, 0 built. See `docs/PRD.md`. |
| Stack | Listed. Nobody has tested a tool. See `docs/STACK.md`. |
| Decisions | 24 approved. See `docs/DECISIONS.md`. |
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
| `docs/PRD.md` | The requirements of the platform and of the build board. Each one has a status, a check and a build state. |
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
