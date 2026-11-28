# Open questions

Do not build on a question in this file. Only a person closes a question. A closed question moves to `docs/DECISIONS.md`.

| No. | Question | Proposal | Blocks |
| --- | --- | --- | --- |
| 1 | Where does the runtime run? | Cloudflare Durable Objects, one for each business. The alternative is one Node process with SQLite. | All runtime code |
| 2 | Does PiDurable pass a first test? The owner chose it. Nobody has run it. | Build the smallest Machu on it, with a local file, before we build more. | Petra, Machu |
| 3 | Do we need Cordis in version 1? The owner chose it. PiDurable has its own extension system, so the two overlap. | Not in version 1. Add it when a second bot needs it. | The structure of the code |
| 4 | Does Jev give correct answers on our questions? The owner chose it. Nobody has run it. | Test it first: ten real requests against a draft panel. | The two decision paths |
| 5 | What is the confidence threshold below which Petra asks the owner? | Not set. 0.80 and 0.90 are the two candidates. | Petra |
| 6 | Do bots talk only through Petra? | Yes. | The bot contract |
| 7 | Is a skill a written instruction or code? | A skill is a written instruction. Each hard rule stays in code as a step of the loop. | Machu |
| 8 | Which language model do Petra and Machu use? | Not set. | Petra, Machu |
| 9 | Which services supply the search and scrape tools? | Not set. | Machu |
| 10 | Can Petra stop a spend without a yes? | Yes, because a stop only saves money. | Petra |
| 11 | What does a company template set? | The starting panel and the first research subjects. The bots and the paths stay the same. | Onboarding |
| 12 | Where does the build board get its data? | A small read endpoint over the `bot.json` files and the CI results. | The build board |
| 13 | Does the owner approve the PRD? | A draft is in `docs/PRD.md`. The owner must read it and approve or change each "proposed" requirement. | The first build jobs |
| 14 | How do we calculate the normal range of a performance number? | Not set. | PNL-10, TRG-2 |
| 15 | What does the owner use to talk to Petra? | Not set. A web chat made with tensquads-ui is one candidate. | OWN-1, OWN-2, REQ-10 |
| 16 | Is Performance in version 1? It needs numbers from sales and marketing tools, and no tool is connected. | The panel part exists in version 1. The owner types the numbers. No connected tools. | PNL-9, PNL-10, TRG-2, TRG-6, TRG-7 |
| 17 | How do we measure that version 1 works? | The four measures in `docs/PRD.md`, section 7. The targets are not set. | The end of version 1 |
