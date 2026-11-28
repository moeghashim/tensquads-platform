# tensquads-platform

tensquads gives a small business a team of bots. One master, Petra, talks to the owner. Petra gives work to the bots and decides with the business control panel.

## State

Design only. This repository has no product code yet.

| Part | State |
| --- | --- |
| Product plan | Written. See `docs/PLAN.md`. |
| Decisions | Four approved. See `docs/DECISIONS.md`. |
| Open questions | See `docs/OPEN-QUESTIONS.md`. |
| Petra | Not built. Described in `bots/petra/bot.json`. |
| Machu, the research bot | Not built. Described in `bots/machu/bot.json`. |
| Runtime | Not built. The host is not decided. |

## Where things are

| Path | What it holds |
| --- | --- |
| `AGENTS.md` | The rules for each agent that works in this repository. Read it first. |
| `docs/PLAN.md` | The product: the control panel, how Petra decides, one example. |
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
