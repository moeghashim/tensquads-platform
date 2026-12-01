# Stack

This file lists each outside tool that the project uses or considers. Read the link before you use a tool. Do not search for a tool by its name, because you can find the wrong project.

"Chosen" means that the owner of the project selected the tool. "Not tested" means that nobody has run it for this project.

## The platform and the squads

| Tool | Link | What we use it for | State | Version read | Known risk |
| --- | --- | --- | --- | --- | --- |
| PiDurable | https://github.com/earendil-works/pi/tree/main/packages/durable | It saves each step of Petra and of each bot. After a crash, the work continues from the last saved step. It also gives tasks that sleep and wake. | Chosen. Tested on 1 December 2026. See `spikes/q2-pidurable/REPORT.md` and decision 32. | 1.7.0 | It says that it is experimental. Its API can change between releases. One process writes one store at a time. |
| Cordis | https://github.com/cordiverse/cordis | Each part of the system is a plugin. | Chosen. Not tested. See decision 37. | 4.0.0-rc.14 | Its API is not stable. Its loader and its hot reload use Node internals, so they cannot run on Cloudflare Workers. PiDurable has its own extension system, so the two overlap. |
| Jev | https://typesafe.ai/blog/introducing-system-one-models-and-jev | The decision model. Petra sends a question with a closed list of answers. Jev returns one answer and a confidence value. | Chosen. Not tested. See open question 4. | Not applicable | It is new. No outside party has published a test of it. It selects an answer. It does not find causes. |
| Neon | https://neon.com | The shared Postgres database. It holds the companies, the owners and the event counts. See decision 13. | Chosen. Not tested. | Not applicable | It is a second store next to PiDurable. Each type of data must have one place only. |
| Node.js | https://nodejs.org | The runtime. One server runs the platform. See decision 14. | Chosen. | Not set | One server fits the first companies. It does not fit thousands of companies. |
| boat.dev | https://boat.dev | It runs the Node server on a Linux machine with a persistent disk. See decision 36. | Chosen. Not tested. | Read on 1 December 2026 | It is not in Stripe Projects. It saves the disk once each minute, so a machine failure can lose up to one minute of data. |
| Claude Sonnet 5.5 | https://docs.claude.com | The language model of Petra. See decision 38. | Chosen. Not tested. | Not applicable | Each request has a cost. The model can give a wrong answer with high confidence. |
| tensquads-ui | https://github.com/moeghashim/tensquads-ui | The component library for the screens that a business owner uses. | Chosen for the product. Not used in the build board. See decision 4. | Commit of 26 November 2026 | Its workflow builder does not save edits. |

## Considered, not chosen

| Tool | Link | What it is | State | Version read | Why it matters |
| --- | --- | --- | --- | --- | --- |
| QM | https://github.com/yc-software/qm | An agent system for the people of one organization, in Slack and on the web. It runs on Node with Postgres, and its agent loop is Pi. | Considered on 29 November 2026. The owner decided to ignore it. See decision 25. | Commit of 28 November 2026. We read its documents, not its code. | It has sessions, worker agents, schedules, approvals, sign-in and a web app. It has no control panel, no closed-list decisions and no checked rules. It is a tool for one team, as layer 2 is. |

## The build tools

| Tool | Link | What we use it for | State | Version read | Known risk |
| --- | --- | --- | --- | --- | --- |
| tenchefs | https://github.com/moeghashim/tenchefs | The build board. People and build agents talk in channels and threads. It is a copy of `mattpocock/cookout`. The new views go into that repository. See decision 11. | Chosen. Not deployed. | Read on 27 November 2026 | It needs one process that is always on. It has no sandbox, no model settings and no task state. Each change to it makes updates from the original project harder to merge. |
| GitHub Issues and GitHub Projects | https://docs.github.com/issues | The tasks and the Kanban view. Each decided requirement becomes one issue. See decisions 15 and 17. | Chosen. No issue exists. | Not applicable | The PRD and the issues can disagree. The issue must name the ID of its requirement. |
| The statechart skill | https://github.com/cursor/plugins/tree/main/pstack/skills/statechart | It checks a TLA+ model with TLC and draws the state machine. It reports the shortest path to each broken rule. | Chosen. Not tested. See decision 3. | Read on 28 November 2026 | Its design is for a run on request. It needs Java. For decision 3, verify must run it. |
| T3 Code | [LINK NOT CONFIRMED] | A window to watch one build agent on a local machine. | Not decided. | Not read | It overlaps with tenchefs. Each tool wants to be the place where people talk to agents. |

## Not decided

| Subject | See |
| --- | --- |
| How the owner signs in | Open question 18 |
| The language model of the real Machu, in version 2 | Not set |
| The services for the search and scrape tools | Open question 9 |

## Not carried over

The plan of October 2026 named a different stack. This project starts from zero. A tool from the old plan is not part of this project unless this file names it.
