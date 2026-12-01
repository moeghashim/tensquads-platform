# Open questions

Do not build on a question in this file. Only a person closes a question. A closed question keeps its number and its row, and its answer is in `docs/DECISIONS.md`.

| No. | Question | Proposal | Blocks | State |
| --- | --- | --- | --- | --- |
| 1 | Where does the runtime run? | Closed. See decision 14. | All runtime code | closed |
| 2 | Does PiDurable pass a first test? The owner chose it. Nobody has run it. | A second agent runs this test now. It must also test a panel with versions in the same store. See decision 20. | Petra, Machu | open |
| 3 | Do we need Cordis in version 1? The owner chose it. PiDurable has its own extension system, so the two overlap. | A second agent tests this now, with the PiDurable test. Only the owner closes this question. | The structure of the code | open |
| 4 | Does Jev give correct answers on our questions? The owner chose it. Nobody has run it. | A second agent runs this test now. It must include Arabic requests. See decision 23. | The two decision paths | open |
| 5 | What is the confidence threshold below which Petra asks the owner? | Closed. See decision 6. | Petra | closed |
| 6 | Do bots talk only through Petra? | Closed. See decision 7. | The bot contract | closed |
| 7 | Is a skill a written instruction or code? | A skill is a written instruction. Each hard rule stays in code as a step of the loop. | Machu | open |
| 8 | Which language model do Petra and Machu use? | Not set. | Petra, Machu | open |
| 9 | Which services supply the search and scrape tools? | Not needed in version 1, because Machu is a demo. See decision 19. For version 2, a provider reads the Google Maps reviews. See decision 8. | Version 2 | open |
| 10 | Can Petra stop a spend without a yes? | Yes, because a stop only saves money. Not in version 1. | A later version | open |
| 11 | What does a company template set? | The starting panel and the first research subjects. The bots and the paths stay the same. | Onboarding | open |
| 12 | Where does the build board get its data? | A small read endpoint over the `bot.json` files and the CI results. | The build board | open |
| 13 | Does the owner approve the PRD? | The owner decided each requirement row. The text of sections 3, 4 and 10 of `docs/PRD.md` still needs approval. | Nothing | open |
| 14 | How do we calculate the normal range of a performance number? | Closed for version 1. See decision 9. | PNL-10, TRG-2 | closed |
| 15 | What does the owner use to talk to Petra? | Closed. See decision 10. | OWN-1, OWN-2, REQ-10 | closed |
| 16 | Is Performance in version 1? It needs numbers from sales and marketing tools, and the system has no connected tool. | Closed. See decision 5. | PNL-9, PNL-10, TRG-2, TRG-6, TRG-7 | closed |
| 17 | How do we measure that version 1 works? | The four measures in `docs/PRD.md`, section 10. The targets are not set. | The end of version 1 | open |
| 18 | How does the owner sign in to the web app? | Not set. No tool in `docs/STACK.md` covers it. | OWN-6 | open |
| 19 | Where does the code of the build board go? | Closed. See decision 11. | BRD-1, BRD-7, BRD-8, BRD-9, BRD-13 | closed |
| 20 | Where do the numbers of all companies come from, and who can see them? | Closed. See decision 13. | BRD-12 | closed |
| 21 | Which service runs the Node server: Fly or Render? | Not set. tenchefs has a ready configuration for both. | The first deployment | open |
| 22 | How does this repository learn that a build board requirement is built? Its tests are in the tenchefs repository. | The CI of tenchefs writes a done record into the folder `records/` of this repository, in a pull request. | The Build column of each BRD requirement | open |
| 23 | Where does the chief of staff agent run, and which tool runs the worker agents? | The documents of tenchefs describe a cloud routine for the workers. Only a person can create it. | BRD-17 | open |
| 24 | What is the cost limit for one job, and the maximum number of search rounds? | Not set. Set them when we build the real Machu. | CON-7, MCH-12 in version 2 | open |
| 25 | How does CI run the TLA+ model checker? It needs Java. | Not set. Decide it in the issue of the panel approval. See decision 21. | The check of decision 3 | open |
| 26 | Do we build on QM, or on our own base with PiDurable? | Closed. See decision 25. | The base of the platform | closed |
| 27 | Where does the code of the layer 2 views go: the home of a bot, the company template view and the live system view? Decision 11 puts them into the tenchefs repository, but they belong to the platform. | Not set. | BRD-7, BRD-8, BRD-9, BRD-11, BRD-12 | open |
| 28 | What are the requirements of layer 2? How does the team create a company, give it a starting panel, add a bot, update the squads that run, and stop a squad? | Not set. See `docs/PRD.md`, section 7.3. | The platform | open |
| 29 | Who cancels the tokens and the agents of a person that leaves the team, and how fast? | The owner of the project cancels them on the same day. | The build board with more than one person | open |
| 30 | Who owns each building block? The team has four people. | Not set. Until the owner of the project names the owners, the owner of the project owns each block. | Decisions 29 and 30 | open |
| 31 | How does the deployment run after verify passes on `main`? | Not set. It depends on question 21, Fly or Render. No code exists to deploy. | Decision 28 | open |
| 32 | On which day does the team of four start? The rule of two signatures starts on that day. | Not set. The owner of the project writes the date into decision 31. | Decisions 30 and 31 | open |
