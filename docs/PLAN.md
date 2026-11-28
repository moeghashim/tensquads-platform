# Product plan

Status: draft. This file is not a PRD. It records the design that exists on 28 November 2026.

## Purpose

A small business owner gets a team of bots. The owner talks to one master, Petra. Petra decides what each request means for the business, gives work to a bot, and reports back.

The first version has Petra, the business control panel and one bot: Machu, the research bot. In version 1, Machu is a demo that returns a fixed result. See decision 19.

## The business control panel

The panel is the record of the business. Petra reads it for each decision.

| Part | What it holds | Who changes it |
| --- | --- | --- |
| Mission | One or two sentences that say what the business is for. | Owner |
| Goals | The goals in priority order. The first goal has the most weight. | Owner |
| Stage | New, Growing or Steady. | Owner |
| Limits | The monthly budget, the actions that need a yes, and the actions that are never allowed. | Owner |
| Market position | What we know about customers and competitors. | Petra proposes. The owner approves. |
| Open work | The work that each bot does now. | The system |
| Performance | One measure for each goal: target, current value, trend and status. | The system calculates the numbers. The owner sets the targets. |

Three rules apply:

1. Petra proposes changes to the panel. Only the owner approves them.
2. Each decision records the version of the panel that it used.
3. "None" is a permitted answer. A request can serve no goal.

## How Petra decides

Petra uses the panel on two paths. On each path, a decision model answers a fixed set of questions in order. Each answer comes from a closed list and has a confidence value. If the confidence is below the threshold, Petra asks the owner.

The decision model is Jev. The owner chose it, and nobody has tested it. See `docs/OPEN-QUESTIONS.md`.

### Request path

The owner asks Petra for something.

1. Which goal does the request serve? The answer is one goal or none.
2. How much does it matter? The answer comes from the rank of the goal.
3. Is it inside the limits?
4. What do we do? The answer is: do it now, queue it, ask the owner, or decline.

### Trigger path

The system reports something. For example, a bot returns a result, or a performance status changes.

1. Does the result change the panel?
2. Does it touch a goal?
3. What do we do? The answer is: update the panel, start new work, tell the owner, or only record it.

## How performance drives Petra

1. The system reads the numbers from the connected sales and marketing tools on a schedule.
2. Plain code compares each number with its target and its normal range. It sets the status: on track, at risk or off track.
3. A change of status goes to the trigger path. A small change inside the normal range does not.
4. Petra talks to the owner at one of four levels.

| Level | When |
| --- | --- |
| Record only | The change is small or expected. |
| Weekly summary | The goal is on track. |
| Tell now | A status changed. |
| Ask for a decision | The action needs a yes, or the panel must change. |

Each message has three parts: the number, the probable cause, and one proposed action.

The decision model does not find causes. If the panel does not hold the cause, the correct answer is "start research".

## The contract between Petra and a bot

Status: proposed.

1. **Work order in:** the question, the goal it serves, the limits, and the panel version.
2. **Status:** started, working, waiting, done or failed.
3. **Question to Petra:** the bot sleeps until Petra answers.
4. **Result out:** findings, a source for each finding, and an optional proposed panel change.
5. **Cost:** the spend of the job.

A bot does not talk to the owner. Only Petra does.

## Walk-through example

A restaurant owner asks one question, and the answer changes the panel. The data is sample data.

The panel before the request: goal 1 is "more weekday bookings". The stage is Growing. Any spend needs a yes.

### Request path

1. The owner types: "Find out why the place across the road is always full."
2. The decision model answers: the request serves goal 1.
3. It matters much, because goal 1 is first.
4. It is inside the limits. The research job is below the cost limit for one job.
5. The answer to the last question is: do it now.
6. Petra starts Machu with a work order. The panel shows the task in Open work.
7. Petra tells the owner that the research has started.

### Trigger path

1. Machu returns his report. It says that the competitor runs a weekday set menu at a lower price.
2. The decision model answers: the result changes Market position.
3. It touches goal 1.
4. The answer to the last question is: update the panel and tell the owner.
5. Petra proposes a change to Market position: "Competitor move: weekday set menu at a lower price."
6. The owner approves the change. The panel gets a new version number.
7. Petra tells the owner what she suggests next. For example, a test of a weekday set menu. A discount needs a yes, so Petra asks first.

### What the example shows

- The same request gets a different answer if the goals change. If "more weekday bookings" moves to rank 3, Petra queues the request.
- Petra does not change the panel herself. She proposes, and the owner decides.
- Each decision records the panel version. We can examine later why Petra decided as she did.
