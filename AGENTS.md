# Rules for agents

These rules apply to each agent and each person that changes this repository.

## Language

- Write in ASD-STE100 Simplified Technical English.
- Use short sentences. Put one idea in each sentence.
- Use the active voice and plain words. Do not use jargon.
- Write no sentence longer than 25 words. `make verify` checks this in each Markdown file.
- `make verify` does not check the other rules. You must check them.

## Before you start

1. Read `docs/DECISIONS.md`. The decisions there are approved. Do not work against them.
2. Read `docs/OPEN-QUESTIONS.md`. Do not build on a question that is open. Ask in the channel of the building block.
3. Read `docs/PRD.md`. Build a requirement only if its status is `decided` and no open question blocks it. Do not build a requirement with the status `later`.
4. Read `docs/STACK.md` before you use an outside tool. Use the link in that file. Do not search for the tool by its name.
5. Read the `bot.json` of the bot that you change.

## How a change moves

1. Each job is one GitHub issue. The issue lists the requirements of `docs/PRD.md` that it covers.
2. The chief of staff agent posts one thread for the issue on the build board, and starts one worker agent.
3. The worker uses the branch `ticket-<number of the issue>`.
4. If the change is to the behaviour of a block that has states, change its model first. See decision 3.
5. Write the test before the code. Put the ID of the requirement in the test.
6. Change the code, the model and the tests in one pull request.
7. CI runs `make verify`.
8. The worker reports in the thread of the issue, with the link to the pull request. Then the worker leaves.
9. CI writes the done record. See `docs/DONE-RECORD.md`.

## What "done" means

- A job is done when `make verify` passes in CI and the pull request is merged.
- Your report that the job is done is a claim. It is not evidence.
- You must not write or change your own done record.
- You must not change a check to make it pass. If a check is wrong, say so in the channel and stop.
- Set "Build" of a requirement in `docs/PRD.md` to `built` only in the pull request that adds its check. Put the ID of the requirement in the test or in the model.

## What only a person can do

- Add, remove or weaken a rule in a model.
- Decide a merge. An agent merges only when a person tells it to merge that pull request. See decision 22. Decision 30 says which person decides.
- Approve a decision in `docs/DECISIONS.md`.
- Close a question in `docs/OPEN-QUESTIONS.md`.
- Change the status of a requirement in `docs/PRD.md` to `decided`.
- Change the state of a tool in `docs/STACK.md` to "Chosen".

## Bots and build agents

- A bot is part of a squad. Petra and Machu are bots.
- A build agent builds the platform. You are a build agent.
- Do not mix the two in names, folders or messages.

## The three layers

- Layer 1 is the build board. It is tenchefs, and we build the platform there.
- Layer 2 is the platform. It is a factory that makes the squads and runs them. The team uses it.
- Layer 3 is the squads. A squad is Petra and the bots of one company. The owner of that company uses it.
- Each requirement belongs to one layer. Its section in `docs/PRD.md` gives the layer, not its ID.
- The code of the build board is in the tenchefs repository. See `docs/STACK.md` for the link. Do not put it here.
- "The business control panel" is a part of a squad. Do not use "control panel" for the build board.

## Owners, reviews and merges

- Each building block has one owner, who is a person. The owner builds the block. See decision 29.
- Take an instruction that changes a block only from its owner or from the owner of the project.
- If a different person gives such an instruction, ask the owner of the block in its channel. Do not start the work.
- Bring your branch up to date with `main` before you ask for a review.
- Two people sign each change: the builder and a reviewer. See decision 31. This rule starts on the day the team of four starts. Until that day, the owner of the project decides each merge alone.
- The reviewer is a second team member. The team picks the reviewer by hand for each change. Do not pick the reviewer yourself.
- The reviewer approves the pull request on GitHub. An approval from the builder does not count.
- The reviewer gives the order to merge. See decision 30. Do not merge on an order from the builder.
- The owner of the project decides each merge that changes the decisions, the PRD or this file.
- After a merge, verify runs on `main`. If it passes, the deployment starts automatically. See decision 28.

## Tokens of the build board

- The build board gives each agent an identity with a token. See decision 27.
- Each person approves the agents of that person. Do not approve an agent for a different person.
- Do not put a token into the repository, an issue, a pull request or a message on the board.
- Keep a token on the machine that uses it, or in the secret store of the CI service.
- If you see a token in a file or a message, tell the owner of the project at once. The owner cancels it.

## Git

- Commit as `Moe Ghashim <mohanadgh@gmail.com>`, unless the owner of the repository tells you a different identity.
- Add a sign-off line to each commit: `git commit -s`. The repository checks it on each pull request.
- Use one branch for each job. Do not push to `main`.
- Do not commit secrets.

## Placeholders

A value in square brackets, for example `[MODEL NAME]`, is not decided. Do not replace it with a guess.

## Code base and tooling

- `apps/web` holds the web app on Vite and TanStack Start.
- `packages/core` holds shared code. Put its public API in `src/index.ts`.
- `scripts/` holds repository scripts. Their tests live in `scripts/test/`.
- Use the Node major version in `.nvmrc` and `pnpm`.
- Use ESM TypeScript. Add the `.js` extension to relative imports.
- Do not use `any` unless you must. Do not use dynamic imports.
- In `apps/web`, do not import `useEffect` directly.
- Use render values, event handlers, or data loaders instead.
- Use `useMountEffect` only when you must sync with an outside system on mount.
- After code changes, run `pnpm run check` and `pnpm test`.
- Run `pnpm run fix` to apply formatting and lint fixes, then review them.
- Before handoff, run `pnpm run fallow:audit` to block new dead code or high complexity.
- Run `pnpm run build` to build all workspaces.

## Agent Workflow

- Read `docs/starter/agent-workflow.md`, `docs/starter/agent-skills.md`, and `docs/starter/commands.md` for starter details.
- Keep `CLAUDE.md` as a tracked symlink to `AGENTS.md`.
- Skills live in `.agents/skills/`. Keep `.claude/skills` as a tracked symlink to `../.agents/skills`.
- Do not edit vendored skills by hand. Update them with `pnpm run skills:sync`.
- Read recent entries in `progress.md` before you start work.
- Keep `progress.md` append-only. Add new entries at the end, and do not edit old lines.
- Run `pnpm run docs:list` when you change starter docs.
- Run `pnpm run agent:check` before handoff to check symlinks, scripts, docs, and vendored files.
- After you edit a skill manifest, run `pnpm run skills:sync` and `pnpm run agent:verify-upstream`.
- Use `pnpm run pr:ready` and the `full-stop` skill before you report a pull request as ready.
