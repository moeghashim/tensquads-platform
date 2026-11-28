# Open questions

Do not build on a question in this file. Only a person closes a question. A closed question moves to `docs/DECISIONS.md`.

| No. | Question | Proposal | Blocks |
| --- | --- | --- | --- |
| 1 | Where does the runtime run? | Cloudflare Durable Objects, one for each business. The alternative is one Node process with SQLite. | All runtime code |
| 2 | Do we use PiDurable for the saved steps? | Yes. It is experimental, so we must test it first. | Petra, Machu |
| 3 | Do we use Cordis for plugins? | Not in the first version. PiDurable has its own extension system. | The structure of the code |
| 4 | Is Jev the decision model? | Test it first: ten real requests against a draft panel. | The two decision paths |
| 5 | What is the confidence threshold below which Petra asks the owner? | Not set. 0.80 and 0.90 are the two candidates. | Petra |
| 6 | Do bots talk only through Petra? | Yes. | The bot contract |
| 7 | Is a skill a written instruction or code? | A skill is a written instruction. Each hard rule stays in code as a step of the loop. | Machu |
| 8 | Which language model do Petra and Machu use? | Not set. | Petra, Machu |
| 9 | Which services supply the search and scrape tools? | Not set. | Machu |
| 10 | Can Petra stop a spend without a yes? | Yes, because a stop only saves money. | Petra |
| 11 | What does a company template set? | The starting panel and the first research subjects. The bots and the paths stay the same. | Onboarding |
| 12 | Where does the build board get its data? | A small read endpoint over the `bot.json` files and the CI results. | The build board |
| 13 | Do we write a PRD for the product? | Yes, for Petra, the control panel and Machu. | The first build jobs |
