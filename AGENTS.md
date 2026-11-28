# Rules for agents

These rules apply to each agent and each person that changes this repository.

## Language

- Write in ASD-STE100 Simplified Technical English.
- Use short sentences. Put one idea in each sentence.
- Use the active voice and plain words. Do not use jargon.

## Before you start

1. Read `docs/DECISIONS.md`. The decisions there are approved. Do not work against them.
2. Read `docs/OPEN-QUESTIONS.md`. Do not build on a question that is open. Ask in the channel of the building block.
3. Read the `bot.json` of the bot that you change.

## How a change moves

1. A person or an agent asks for the change in the channel of the building block.
2. If the change is to the behaviour of a block that has states, change its model first. See decision 3.
3. Change the code, the model and the tests in one pull request.
4. CI runs `make verify`.
5. CI writes the done record. See `docs/DONE-RECORD.md`.

## What "done" means

- A job is done when `make verify` passes in CI and the pull request is merged.
- Your report that the job is done is a claim. It is not evidence.
- You must not write or change your own done record.
- You must not change a check to make it pass. If a check is wrong, say so in the channel and stop.

## What only a person can do

- Add, remove or weaken a rule in a model.
- Approve a decision in `docs/DECISIONS.md`.
- Close a question in `docs/OPEN-QUESTIONS.md`.

## Bots and build agents

- A bot is part of the product. Petra and Machu are bots.
- A build agent builds the product. You are a build agent.
- Do not mix the two in names, folders or messages.

## Git

- Commit as `Moe Ghashim <mohanadgh@gmail.com>`, unless the owner of the repository tells you a different identity.
- Use one branch for each job. Do not push to `main`.
- Do not commit secrets.

## Placeholders

A value in square brackets, for example `[MODEL NAME]`, is not decided. Do not replace it with a guess.
