# Open questions

Do not build on a question in this file. Only a person closes a question. A closed question keeps its number and its row, and its answer is in `docs/DECISIONS.md`.

| No. | Question | Proposal | Blocks | State |
| --- | --- | --- | --- | --- |
| 1 | Where does the runtime run? | Closed. See decision 14. | All runtime code | closed |
| 2 | Does PiDurable pass a first test? The owner chose it. Nobody has run it. | Build the smallest Machu on it, with a local file, before we build more. | Petra, Machu | open |
| 3 | Do we need Cordis in version 1? The owner chose it. PiDurable has its own extension system, so the two overlap. | Not in version 1. Add it when a second bot needs it. | The structure of the code | open |
| 4 | Does Jev give correct answers on our questions? The owner chose it. Nobody has run it. | Test it first: ten real requests against a draft panel. | The two decision paths | open |
| 5 | What is the confidence threshold below which Petra asks the owner? | Closed. See decision 6. | Petra | closed |
| 6 | Do bots talk only through Petra? | Closed. See decision 7. | The bot contract | closed |
| 7 | Is a skill a written instruction or code? | A skill is a written instruction. Each hard rule stays in code as a step of the loop. | Machu | open |
| 8 | Which language model do Petra and Machu use? | Not set. | Petra, Machu | open |
| 9 | Which services supply the search and scrape tools? | Not set. For the Google Maps reviews, we use a provider. See decision 8. | Machu | open |
| 10 | Can Petra stop a spend without a yes? | Yes, because a stop only saves money. Not in version 1. | A later version | open |
| 11 | What does a company template set? | The starting panel and the first research subjects. The bots and the paths stay the same. | Onboarding | open |
| 12 | Where does the build board get its data? | A small read endpoint over the `bot.json` files and the CI results. | The build board | open |
| 13 | Does the owner approve the PRD? | A draft is in `docs/PRD.md`. The owner must read it and approve or change each "proposed" requirement. | The first build jobs | open |
| 14 | How do we calculate the normal range of a performance number? | Closed for version 1. See decision 9. | PNL-10, TRG-2 | closed |
| 15 | What does the owner use to talk to Petra? | Closed. See decision 10. | OWN-1, OWN-2, REQ-10 | closed |
| 16 | Is Performance in version 1? It needs numbers from sales and marketing tools, and the system has no connected tool. | Closed. See decision 5. | PNL-9, PNL-10, TRG-2, TRG-6, TRG-7 | closed |
| 17 | How do we measure that version 1 works? | The four measures in `docs/PRD.md`, section 9. The targets are not set. | The end of version 1 | open |
| 18 | How does the owner sign in to the web app? | Not set. No tool in `docs/STACK.md` covers it. | OWN-6 | open |
| 19 | Where does the code of the build board go? | Closed. See decision 11. | BRD-1, BRD-7, BRD-8, BRD-9, BRD-13 | closed |
| 20 | Where do the numbers of all companies come from, and who can see them? | Closed. See decision 13. | BRD-12 | closed |
| 21 | Which service runs the Node server: Fly or Render? | Not set. tenchefs has a ready configuration for both. | The first deployment | open |
| 22 | How does this repository learn that a build board requirement is built? Its tests are in the tenchefs repository. | The CI of tenchefs writes a done record into the folder `records/` of this repository, in a pull request. | The Build column of each BRD requirement | open |
| 23 | Where does the chief of staff agent run, and which tool runs the worker agents? | The documents of tenchefs describe a cloud routine for the workers. Only a person can create it. | BRD-17 | open |
