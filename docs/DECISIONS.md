# Decisions

Only the owner of the project approves a decision. An agent must not add a row to this file without that approval.

Decisions 1, 2 and 4 are for the tools that build tensquads. Decision 3 is for the product code. Decisions 5 to 10, 13, 14, 19, 20, 23 and 24 are for the platform and the squads. Decisions 11, 12, 15 to 18, 21 and 22 are for the build board and the way of work. Decision 26 names the three layers. Decision 27 is for the tokens of the build board. Decisions 28 to 31 are for the work of a team of more than one person.

| No. | Decision | Reason | Approved |
| --- | --- | --- | --- |
| 1 | The views of the build board are read-only. Changes go from chat, to code, to the views. | If people can edit a view and the code, the two disagree. | 28 November 2026 |
| 2 | No live sync at first. A view refreshes after each merge and each test run. | Live events are more work, and people look at the screen only a few times each day. | 28 November 2026 |
| 3 | The model and the code stay equal. See the rule below. | The state machine and the code describe the same block. If people keep them separately, they disagree. | 28 November 2026 |
| 4 | No node canvas in the first version. The build board is tenchefs only. The bot home shows the loop as a list, and the statechart skill draws the state machine. | The canvas needs much work for a read-only view. We can add it later if a loop becomes too large for a list. | 28 November 2026 |
| 5 | Performance is in version 1. The owner types the numbers. Version 1 has no connected sales or marketing tools. | We do not wait for connected tools. | 28 November 2026 |
| 6 | The confidence threshold starts at 0.90. Below it, Petra asks the owner. We can lower it after the test of Jev. | A high start means that Petra asks more often, which is the safe error. | 28 November 2026 |
| 7 | Bots do not talk to each other. Each message between bots goes through Petra. | With one bot it costs nothing, and it sets the rule early. | 28 November 2026 |
| 8 | Machu reads Google Maps reviews through a provider. We do not build our own scraper for them. | A provider is less work and has less risk with the terms of use. | 28 November 2026 |
| 9 | In version 1, the status of a performance measure comes from a comparison with the target only. The normal range comes later. | The normal range is not defined. | 28 November 2026 |
| 10 | The owner uses a web app with a chat screen and a panel screen. The team tests Petra and Machu with a test tool first. WhatsApp can come later as a second channel. | The owner must change the panel and type numbers. A chat alone cannot do that. | 28 November 2026 |
| 11 | The build board is the tenchefs repository. The new views go there, in one new folder. This repository holds the files that the board reads. The owner first chose a copy of tenchefs in this repository, and changed that choice on the same day. | A copy makes this repository large, and it needs two verify runs. This repository stays small. | 28 November 2026 |
| 12 | The base of the build board comes first: tenchefs runs, the team and the build agents join, and each building block has a channel. The platform work then happens on the board. The special views come when the platform has something to show. The live system view comes last. The owner first approved "the platform first", and changed that on the same day. | The board is the place where the team and the agents work each day. It is not a viewer that we build late. | 28 November 2026 |
| 13 | One shared Neon database holds the companies, the owners and the event counts. It holds numbers only, and no text from a request. The saved steps of each bot stay in PiDurable. Only the team opens the live system view. | PiDurable has no Postgres store. The list of companies and the counts need one place for all businesses. | 28 November 2026 |
| 14 | The runtime is one Node server. PiDurable uses one SQLite file for each business. A move to Cloudflare is possible later. | Cordis needs Node. PiDurable has a ready SQLite store on Node. tenchefs needs the same type of server. | 28 November 2026 |
| 15 | A task is a GitHub issue. One issue holds a small group of related requirements, and it lists the ID of each one. We expect 15 to 20 issues for version 1. The owner first approved one issue for each requirement, and changed that on the same day. | 71 small issues need too much review work. | 28 November 2026 |
| 16 | We use the way of work that tenchefs documents. One agent, the chief of staff, posts one thread for each issue and starts one worker agent for it. The worker makes a branch, writes the test first, opens a pull request, reports in the thread, and leaves. | It exists, and it fits issues as tasks. | 28 November 2026 |
| 17 | The Kanban view is GitHub Projects. The build board has no Kanban of its own. It links to the one on GitHub. | A second Kanban would show the same data and would need new code. | 28 November 2026 |
| 18 | In version 1, the build board shows agent activity with what tenchefs has. It shows the presence of each agent, the ticket in its name, and the ticket thread. It sends an alert when an agent stops. It has no status grid. | It needs no new code. We add a grid later if this is not enough. | 28 November 2026 |
| 19 | In version 1, Machu is a demo. He returns a fixed result for each work order. Version 1 builds the setup of a bot and all other parts. The real Machu is version 2. | The owner wants the full system first, and the details of one bot after that. | 28 November 2026 |
| 20 | The business control panel and its old versions are in the PiDurable store of the business. | A decision and the panel version that it used must be saved together. Neon holds numbers only. | 28 November 2026 |
| 21 | We build the check of decision 3 with the first block that has states. That block is the panel approval. | It is the smallest block with states. Petra and Machu then use the same check. | 28 November 2026 |
| 22 | A person decides each merge. An agent merges only when a person tells it to merge that pull request. The owner changed the words on 1 December 2026. The first words were "an agent never merges". | Without this rule, an agent can merge its own work. The owner told an agent to merge pull request #2, and the first words did not permit that. | 28 November 2026 |
| 23 | Version 1 is in English and in Arabic. The screens of the owner are in the two languages. Petra answers in the language of the owner. | tensquads-ui has the two languages. | 28 November 2026 |
| 24 | Code checks a finding against the saved copy of the page. Plain tool code saves that copy, not the model. A live fetch of a sample is a warning only. This is for version 2. | A live fetch fails on many sites. A copy that the model can write proves nothing. | 28 November 2026 |
| 25 | We do not use QM. We keep our own base. | The owner examined QM on 29 November 2026 and decided to ignore it. | 29 November 2026 |
| 26 | The project has three layers. Layer 1 is the build board, where we build the platform. Layer 2 is the platform, a factory that makes the squads and runs them. Layer 3 is the squads, which serve the owner of each company. | The platform is a tool for the team. A business owner uses a squad, not the platform. | 29 November 2026 |
| 27 | Each person approves the agents of that person on the build board. A token of the build board never goes into the repository. | The build board gives each agent an identity with a token. A token in the repository gives each reader the access of that agent. | 1 December 2026 |
| 28 | A merge to `main` starts the verify run. If verify passes, the deployment starts automatically. If verify fails, nothing goes out. | The team does not deploy by hand, and code that fails verify never runs for a company. | 1 December 2026 |
| 29 | Each building block has one owner, who is a person. Only that owner and the owner of the project give instructions that change the block. A branch must be up to date with `main` before a merge. | Without one owner, two people can give opposite instructions to the agents. | 1 December 2026 |
| 30 | The reviewer of a change gives the order to merge it. The builder does not merge the work of the builder. The owner of the project decides each merge that changes the decisions, the PRD or `AGENTS.md`. The first words gave the merge to the owner of the block. The owner changed them on the same day. See decision 31. | A person must not merge the work of that same person. | 1 December 2026 |
| 31 | The team has four people. Two people sign each change to a building block: the person who built it, and a second person who reviewed it. The reviewer is not fixed. The team picks the reviewer by hand for each change. The two people sign on the pull request. This rule starts on the day the team of four starts. Until that day, the owner of the project decides each merge alone. | A second person finds errors that the builder does not see. | 1 December 2026 |

## Decision 3: the model and the code stay equal

1. **The model changes first.** A change to the behaviour of a block starts as a change to its TLA+ model. TLC must pass before an agent writes code.
2. **One pull request holds all three.** The model, the code and the tests of a block change together. The agent that changes the block owns all three.
3. **Verify compares them.** Each test run records the states that the code went through. Verify fails if the code made a transition that the model does not have.
4. **Each bug path becomes a test.** When the model reports a path to a broken rule, the agent adds a test that replays that path against the code.
5. **Only a person changes a rule.** An agent can change states and transitions. Only a person can add, remove or weaken a rule. An agent must never weaken a rule to make it hold.
6. **One list of names.** The code and the model use the same state names, from one shared file.

This rule applies only to blocks that have real states: Petra, Machu and the panel approval. Plain code without states needs no model.

### Limits of the rule

- The check goes in one direction. It catches code that does something the model forbids. It does not prove that the tests reached each path the model permits.
- Point 3 is not built. Someone must build the recorder for the states and the comparison in verify.
