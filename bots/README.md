# Bots

Each bot has one folder. The file `bot.json` in that folder describes the bot. The build board reads it to make the home of the bot. Nobody makes that page by hand.

To add a bot, add a folder with a `bot.json`. `make verify` checks the file.

## The fields of `bot.json`

| Field | Meaning |
| --- | --- |
| `name` | The name of the bot. |
| `kind` | `master` or `bot`. |
| `status` | `not-built`, `in-work` or `built`. |
| `what` | What the bot is for, in two or three sentences. |
| `model` | The language model. A value in square brackets is not decided. |
| `startedBy`, `stoppedBy` | Who starts and stops the bot. |
| `in`, `out` | What goes into the bot and what comes out. |
| `loop` | The steps in order. Each step has `id`, `title`, `decidedBy` and `status`. |
| `skills` | How the bot does one type of task. Each skill names the tools that it uses. |
| `tools` | One call to something outside the bot. |
| `rules` | The rules that the model of the bot must check. Only a person changes them. |

`decidedBy` is one of: `jev`, `model`, `code`, `person`, `tool`.

This format is a proposal. It can change before we build the first bot.
