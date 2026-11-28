# Decisions

Only the owner of the project approves a decision. An agent must not add a row to this file without that approval.

Decisions 1, 2 and 4 are for the tools that build tensquads. Decision 3 is for the product code. Decisions 5 to 10 are for version 1 of the product.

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
