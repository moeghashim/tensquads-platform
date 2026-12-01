# Requirements: the build board, the platform and the squads, version 1

The owner of the project decided each requirement row on 28 November 2026. The owner has not approved the text of sections 3, 4 and 10.

## 1. How to read this file

Each requirement has a status and a check.

| Status | Meaning |
| --- | --- |
| `decided` | The owner of the project stated it or approved it. Build it. |
| `proposed` | Someone proposed it. The owner has not approved it. Do not build on it. |
| `unknown` | We know that we need it, but an open question blocks it. Do not build it. |
| `later` | The owner decided it for a later version. Do not build it in version 1. |

| Check | Meaning |
| --- | --- |
| `test` | An automatic test in `make verify`. |
| `model` | A rule in the TLA+ model of the block. TLC checks it. See decision 3. |
| `record` | Plain code compares the result with a record outside the model, for example a web page. |
| `person` | A person examines it and approves. Use this only when no machine can check it. |

A requirement is done when its check passes in CI. See `docs/DONE-RECORD.md`.

The column "Blocked by" names an open question in `docs/OPEN-QUESTIONS.md`, for example Q5.

The column "Build" shows the progress of a requirement.

| Build | Meaning |
| --- | --- |
| `not-built` | No code for it. |
| `in-work` | A build job is open for it. |
| `built` | Its check exists and passes in CI. `make verify` refuses this value if no file in `tests/`, `models/` or `records/` names the ID. |

## 2. The three layers

We build three things. Each layer has its own users and its own requirements.

| Layer | What it is | Who uses it | Requirements |
| --- | --- | --- | --- |
| 1. The build board | The place where we build the platform. It is tenchefs. | The tensquads team and the build agents | Section 8 |
| 2. The platform | A factory. It makes the squads and runs them. | The tensquads team | Section 7 |
| 3. The squads | Petra and the bots of one company. This is the output of the platform. | The owner of that company | Section 6 |

The owner of the project gave this picture on 29 November 2026. See decision 26.

### Names

- **The platform** is layer 2. It is not the thing that a business owner uses.
- **A squad** is Petra and the bots of one company. A business owner talks only to the squad of that owner's company.
- **The business control panel** is a part of a squad. It holds the mission, the goals and the limits of one business.
- **The build board** is the tool on tenchefs. Do not call it "control panel".

### What goes where

| Thing | Layer | Reason |
| --- | --- | --- |
| The chat between the owner and Petra | 3 | The owner uses it. |
| The panel screen of the owner | 3 | The owner uses it. |
| A decision that Petra needs from the owner | 3 | It is a decision about one business. |
| The saved steps, the decision records and the shared database | 2 | The platform runs each squad and keeps its data. |
| The home of each bot, the company template view, the live system view | 2 | They show what the platform makes and runs. |
| The chat between the team and the build agents | 1 | Only the team uses it. |
| A decision that a build agent needs from a person | 1, in the inbox | It is a decision about the build. |
| The tasks | 1. GitHub issues, with one thread for each issue. | Decision 15. |
| The Kanban view | 1. GitHub Projects. | Decision 17. |
| The progress of the three layers | 1, in the progress view | See section 12. |

## 3. The problem

Status of this section: proposed.

The owner of a small business does many jobs alone: marketing, research, the website, customer questions. The owner has no time to do each job well and no money to pay a person for each job.

tensquads gives the owner a team of bots. The owner talks to one master, Petra. Petra knows the goals and the limits of the business. She decides what each request means for the business, gives the work to a bot, and reports back.

## 4. The users

Status of this section: proposed.

| User | What they do |
| --- | --- |
| The owner | Owns one small business. Version 1 is for a restaurant or a grocer. Talks only to Petra. Approves each change to the control panel. |
| The tensquads team | Builds and watches the system. Does not talk to Petra for the owner. |

We have not talked to a real owner about this product. The problem and the user are our own description.

## 5. The scope of version 1

### In

- The business control panel.
- Petra, with the request path and the trigger path.
- One bot: Machu, the research bot, as a demo. He returns a fixed result. See decision 19.
- The setup of a bot: the contract with Petra, the description file, and how Petra starts and stops a bot.
- One business type, with one starting panel.

### Out

- The real Machu: the search and scrape tools, the check of each source, and the limits of a job. These rows have the status `later`.
- Other bots, for example the website builder and customer support.
- More than one company template.
- Numbers from connected sales and marketing tools. In version 1, the owner types the numbers.
- Petra stops a spend without a yes. Machu only researches, so version 1 has no spend to stop.
- A screen that shows all companies to the tensquads team.
- Payment and plans.

## 6. Requirements of layer 3: the squads

These requirements describe one squad: Petra, the control panel and the bots of one company.

### 6.1 The owner

| ID | Requirement | Status | Check | How we verify | Blocked by | Build |
| --- | --- | --- | --- | --- | --- | --- |
| OWN-1 | The owner can send a request to Petra in plain words, on the chat screen of a web app. | decided | test | A test sends a message through the owner channel and confirms that Petra receives it as a request. | None | not-built |
| OWN-2 | The owner gets each message from Petra on the same chat screen. | decided | test | A test confirms that a message from Petra arrives in the owner channel. | None | not-built |
| OWN-3 | Only Petra talks to the owner. A bot does not. | decided | model, test | The model has no step in which a bot sends a message to the owner. A test confirms that the bot has no tool that can do it. | None | not-built |
| OWN-4 | The owner approves or declines with one button on the chat screen. This applies to an action that needs a yes and to a proposed change to the panel. | decided | test | A test sends an approval request, presses each button, and confirms the two different next states. | None | not-built |
| OWN-5 | The owner changes the mission, the goals, the stage, the limits and the performance numbers on a panel screen. | decided | test | A test changes each part on the panel screen and confirms the new value and a new version number. | None | not-built |
| OWN-7 | Each screen of the owner is in English and in Arabic. The Arabic screen reads from right to left. | decided | test | A test opens each screen in the two languages and confirms the text and the direction. | None | not-built |

### 6.2 The control panel

| ID | Requirement | Status | Check | How we verify | Blocked by | Build |
| --- | --- | --- | --- | --- | --- | --- |
| PNL-1 | The panel holds seven parts: mission, goals, stage, limits, market position, open work and performance. | decided | test | A test refuses a panel that does not have one of the seven parts. | None | not-built |
| PNL-2 | The goals have an order. The first goal has the most weight. | decided | test | A test changes the order of two goals and confirms that the rank of each goal changes. | None | not-built |
| PNL-3 | The stage is New, Growing or Steady. | decided | test | A test refuses a different value. | None | not-built |
| PNL-4 | The limits hold the monthly budget, the actions that need a yes, and the actions that are never allowed. | decided | test | A test refuses limits that do not have one of the three lists. | None | not-built |
| PNL-5 | Only the owner changes the mission, the goals, the stage and the limits. | decided | model, test | The model has no step that changes these parts without an owner event. A test confirms that Petra has no tool that writes them. | None | not-built |
| PNL-6 | Petra can propose a change to the market position. The change applies only after the owner approves it. | decided | model | The rule "The panel changes only after the owner approves" holds. | None | not-built |
| PNL-7 | Each approved change gives the panel a new version number. | decided | model, test | The version after an approved change is the old version plus one. A declined change does not change the version. | None | not-built |
| PNL-8 | Each old version of the panel stays readable. | decided | test | A test approves two changes and reads version 1 again. | None | not-built |
| PNL-9 | The performance part holds one measure for each goal: target, current value, trend and status. In version 1, the owner types the numbers. The system keeps each typed number with its date. Code compares the new number with the number before, and sets the trend: up, flat or down. | decided | test | A test refuses a goal that has no measure. A test types two numbers and confirms the trend. | None | not-built |
| PNL-10 | Plain code sets the status of a measure: on track, at risk or off track. No model sets it. In version 1, the code compares the current value with the target only. | decided | test | A test gives fixed numbers and confirms the status. | None | not-built |

### 6.3 Petra: the request path

| ID | Requirement | Status | Check | How we verify | Blocked by | Build |
| --- | --- | --- | --- | --- | --- | --- |
| REQ-1 | For each request, Petra records which goal it serves. "None" is a permitted answer. | decided | test | A test sends three fixed requests and confirms that each decision record names one goal or "none". | Q4 | not-built |
| REQ-2 | Each answer of the decision model comes from a closed list and has a confidence value. | decided | test | A test refuses an answer that is not in the list, and an answer without a confidence value. | Q4 | not-built |
| REQ-3 | If the confidence of an answer is below the threshold, Petra asks the owner. The threshold starts at 0.90. | decided | model, test | A test gives a fixed answer below the threshold and confirms that the next state is "Waiting for owner". | None | not-built |
| REQ-4 | Each decision records the version of the panel that it used. | decided | model, test | The rule "Each decision records a panel version" holds. A test reads the record. | None | not-built |
| REQ-5 | Petra declines a request for an action that the limits never allow. She tells the owner the reason. | decided | model, test | A test sends a request for an action in the "never allowed" list and confirms the state "Declined" and one message to the owner. | None | not-built |
| REQ-6 | An action that needs a yes does not start before the owner says yes. In version 1, only a change to the panel needs a yes. In version 2, a research job above the cost limit also needs a yes. | decided | model | The rule "Petra never starts a spend without a yes from the owner" holds. | None | not-built |
| REQ-7 | The last answer on the request path is one of four: do it now, queue it, ask the owner, or decline. | decided | test | A test refuses a different answer. | None | not-built |
| REQ-8 | A request that Petra accepts starts now if Machu is free. It goes to the queue if Machu is busy. | decided | test | A test sends two requests. It confirms that the second one waits and that it starts when the first job ends. | None | not-built |
| REQ-9 | Each request ends in one of three states: Done, Declined or Failed. | decided | model | The rule "Each request ends in Done, Declined or Failed" holds. | None | not-built |
| REQ-10 | When Petra gives work to a bot, she tells the owner that the work has started. | decided | test | A test confirms one message to the owner after the work order. | None | not-built |
| REQ-11 | Petra answers in the language of the message of the owner: English or Arabic. | decided | test | A test sends one English request and one Arabic request, and confirms the language of each answer. | Q4 | not-built |

### 6.4 Petra: the trigger path

| ID | Requirement | Status | Check | How we verify | Blocked by | Build |
| --- | --- | --- | --- | --- | --- | --- |
| TRG-1 | A result from a bot reaches Petra as a trigger. | decided | model, test | A test finishes a bot job and confirms that Petra moves to "Reading result". | None | not-built |
| TRG-2 | A change of a performance status is a trigger. | decided | test | A test changes a number so that the status changes, and confirms that the trigger path starts. A change that keeps the status does not start it. | None | not-built |
| TRG-3 | For each trigger, Petra records three answers: does it change the panel, does it touch a goal, and what do we do. | decided | test | A test reads the decision record of a fixed trigger. | Q4 | not-built |
| TRG-4 | The last answer on the trigger path is one of four: update the panel, start new work, tell the owner, or only record it. | decided | test | A test refuses a different answer. | None | not-built |
| TRG-5 | Petra talks to the owner at one of four levels: record only, weekly summary, tell now, or ask for a decision. | decided | test | A test confirms that each message to the owner has one of the four levels. | None | not-built |
| TRG-6 | A message about performance has three parts: the number, the probable cause, and one proposed action. | decided | test | A test refuses a message that does not have one of the three parts. | None | not-built |
| TRG-7 | If the panel does not hold the cause of a change, Petra proposes research. She does not state a cause. | decided | test | A test gives a change with no cause on the panel and confirms that the proposed action is research. | None | not-built |

### 6.5 Machu, the research bot

| ID | Requirement | Status | Check | How we verify | Blocked by | Build |
| --- | --- | --- | --- | --- | --- | --- |
| MCH-1 | Machu can research the wider market of the business. | later | test | A test runs the job with saved tool answers and confirms a report with one finding or more. | None | not-built |
| MCH-2 | Machu can research one specified location. | later | test | The same test, with a location question. | None | not-built |
| MCH-3 | Machu can read the website of a competitor. | later | record | Code fetches the page again and confirms that the text of each finding is on it. | None | not-built |
| MCH-4 | Machu can read the Google Maps reviews of a competitor, through a provider. | later | record | Code fetches the reviews again and confirms that the text of each finding is in them. | None | not-built |
| MCH-5 | Machu works as a loop: plan, call tools, check the evidence, then report or search again. | later | model | The model has these states and no other path to a report. | None | not-built |
| MCH-6 | Each finding in a report has a source. | decided | model, test | The rule "A report never holds a finding without a source" holds. A test refuses a report with a finding that has no source. | None | not-built |
| MCH-7 | Each finding holds an exact quote. Plain code confirms that the quote is in the saved copy of the page. Code also fetches a sample of live pages again, only as a warning. | later | record | A test gives one true quote and one false quote and confirms that the code refuses the false one. | None | not-built |
| MCH-8 | Plain tool code saves the text of each page that Machu uses, with the time and a hash. The model cannot write this copy. | later | test | A test confirms one saved copy for each source of a report. | None | not-built |
| MCH-9 | Machu stops when Petra sends an abort. | decided | model, test | The model has the step. A test aborts a running job and confirms the state "Aborted". | None | not-built |
| MCH-10 | A job that waits for a slow tool wakes when the result arrives, or fails at its deadline. | decided | model | The rule "A sleeping task always wakes or fails at its deadline" holds. | None | not-built |
| MCH-11 | In version 1, Machu is a demo. He returns a fixed result with sources for each work order. He calls no outside tool. | decided | test | A test sends a work order and confirms the fixed result. It also confirms that Machu made no outside call. | None | not-built |
| MCH-12 | When a search gives no new result, Machu stops and reports what he has. He also says what he did not find. A job has a maximum number of search rounds. | later | test | A test gives tools that return nothing and confirms that the job ends with a report. | None | not-built |
| MCH-13 | Machu treats all text from a page or a review as data, not as instructions. | later | test | A test gives a page with a hidden instruction and confirms that the report does not follow it. | None | not-built |

### 6.6 The contract between Petra and a bot

| ID | Requirement | Status | Check | How we verify | Blocked by | Build |
| --- | --- | --- | --- | --- | --- | --- |
| CON-1 | A work order holds the question, the goal that it serves, the limits and the panel version. | decided | test | A test refuses a work order that does not have one of the four parts. | None | not-built |
| CON-2 | A result holds the findings, a source for each finding, and an optional proposed change to the panel. | decided | test | A test refuses a result with a different shape. | None | not-built |
| CON-3 | A bot reports one of five states: started, working, waiting, done or failed. | decided | test | A test refuses a different state. | None | not-built |
| CON-4 | A bot can ask Petra a question. The bot waits until Petra answers. | decided | model, test | The model has the step. A test confirms that the bot does not continue before the answer. | None | not-built |
| CON-5 | Bots do not talk to each other. Each message between bots goes through Petra. | decided | model | The model has no step from one bot to a different bot. | None | not-built |
| CON-7 | A job has a cost limit. At the limit, the bot stops and reports what it has. | later | test | A test gives a low limit and confirms that the job stops at the limit. | None | not-built |

### 6.7 The build order

The owner set this order on 28 November 2026.

1. Build the panel approval first. It is the smallest block that has states. Its issue includes the TLA+ model, the state recorder and the check in verify. See decision 21.
2. Build Petra and the demo Machu next, and test them with a test tool. Build the web app for the owner after that.
3. Build the request path before the trigger path.
4. Build TRG-2 after the request path. Build TRG-6 after TRG-2.
5. For TRG-5, build "tell now" and "ask for a decision" first. Build the weekly summary last.

For version 2, the real Machu: build MCH-3 first, because it is the easiest to verify. Build MCH-1 last, because "the wider market" is the least exact.

## 7. Requirements of layer 2: the platform

The platform makes the squads and runs them. The tensquads team uses it.

### 7.1 Records, recovery and data

| ID | Requirement | Status | Check | How we verify | Blocked by | Build |
| --- | --- | --- | --- | --- | --- | --- |
| EVD-1 | The system saves each decision with the question, the answer, the confidence value, who decided, the panel version and the time. | decided | test | A test reads the record of a fixed decision and confirms the six fields. | None | not-built |
| EVD-2 | After the process stops, the work continues from the last saved step. No step runs twice. | decided | test | A test stops the process in the middle of a job, starts it again, and confirms one report and no repeated tool call. | Q2 | not-built |
| EVD-3 | "Who decided" is one of five: the decision model, a language model, code, a person or a tool. | decided | test | A test refuses a different value. | None | not-built |
| EVD-4 | One shared database holds the companies, the owners and the event counts. It holds no text from a request. The saved steps of each bot are not in it. | decided | test | A test runs one request and confirms the new counts in the shared database. It also confirms that no column holds the text of the request. | None | not-built |
| PNL-11 | The panel and each old version are in the PiDurable store of the business. The system saves a decision and the panel version that it used together. | decided | test | A test stops the process between a decision and its record. After the restart, both exist or none exists. | Q2 | not-built |
| OWN-6 | The owner signs in. The owner sees only the data of the business of that owner. | unknown | test | A test signs in as one owner and confirms that the data of a second business is not readable. | Q18 | not-built |
| CON-6 | The system records the cost of each job. | decided | test | A test confirms a cost record for a finished job. | None | not-built |

### 7.2 What the team sees

Decision 11 puts the code of these views into the tenchefs repository. Question 27 asks if that is still correct with three layers.

| ID | Requirement | Status | Check | How we verify | Blocked by | Build |
| --- | --- | --- | --- | --- | --- | --- |
| BRD-7 | Each bot has a home. It shows what the bot is, what goes in and out, the loop, the skills and the tools. It also shows who decides, the rules, and where the code is. | decided | test | A test gives a `bot.json` and confirms that the home shows each of its fields. | None | not-built |
| BRD-8 | A new bot gets its home after the first merge of its folder. Nobody makes the page by hand. | decided | test | A test adds a bot folder and confirms a new entry in the list of bots. | None | not-built |
| BRD-9 | The home of a bot shows its state machine and its rules. Each rule shows "holds" or "breaks". | decided | test | A test gives the output of the statechart skill and confirms the chart and the state of each rule. | None | not-built |
| BRD-11 | A company template view shows how the bots of one company work together, step by step. | decided | person | A person follows the steps and compares them with the walk-through in `docs/PLAN.md`. | None | not-built |
| BRD-12 | A live system view shows the number of companies, requests, work orders, waiting requests and failed runs. | decided | test | A test gives fixed events and confirms each number. | None | not-built |

### 7.3 What layer 2 still needs

Layer 2 has few requirements of its own. Nothing says how the team does these things:

- Create a company.
- Give a company its starting control panel.
- Add a bot to the squad of a company.
- Send a new version of a bot to the squads that run.
- Stop the squad of one company.

Question 28 covers this. Do not build these parts before the owner decides them.

## 8. Requirements of layer 1: the build board

The build board is tenchefs. Its code and its tests are in the tenchefs repository. Q22 asks how this file learns that a board requirement is built. Decisions 1, 2 and 4 apply to each view.

| ID | Requirement | Status | Check | How we verify | Blocked by | Build |
| --- | --- | --- | --- | --- | --- | --- |
| BRD-1 | The build board is tenchefs. People and build agents talk in channels and threads. | decided | test | A test posts a message as an agent and reads it as a person. | None | not-built |
| BRD-2 | Each building block has one channel. | decided | person | A person confirms that each bot folder has a channel with the same name. | None | not-built |
| BRD-3 | The inbox shows each decision that waits for a person, one decision at a time. | decided | test | A test mentions a person and confirms one new item in the inbox of that person. | None | not-built |
| BRD-4 | Each view of the structure is read-only. Its data comes from the files of this repository. | decided | test | A test confirms that the view makes no write call. | None | not-built |
| BRD-5 | A view refreshes after each merge and each test run. It has no live sync. | decided | test | A test changes a file, merges it, and confirms the new value in the view. | None | not-built |
| BRD-6 | The build board has no node canvas. | decided | test | A test confirms that the board does not load the canvas of tensquads-ui. | None | not-built |
| BRD-10 | An infrastructure view shows each part, where it runs, and what goes to what. | decided | person | A person compares the view with `docs/STACK.md`. | None | not-built |
| BRD-13 | A progress view shows the built and not-built requirements of the three layers. | decided | test | A test gives this file and confirms the same counts as section 12. | None | not-built |
| BRD-14 | CI posts the result of each verify run to the channel of the building block. | decided | test | A test runs verify and confirms one message from the CI identity. | None | not-built |
| BRD-15 | A message can name a step with a key, for example `petra#4`. The key links to the home of the bot. | decided | test | A test posts a key and confirms the link. | None | not-built |
| BRD-16 | Each GitHub issue in work has one thread on the build board. The worker agent reports in that thread and closes it at the end. | decided | record | Code reads the open issues and the threads, and confirms one thread for each issue in work. | None | not-built |
| BRD-17 | The chief of staff agent starts one worker agent for each issue. A worker has one issue only. | decided | record | Code reads the agents and confirms that no worker has two open issues. | Q23 | not-built |
| BRD-18 | The build board shows the presence of each agent and the ticket in its name. The owner of an agent gets an alert when the agent stops. | decided | test | The tests of tenchefs for presence and offline alerts pass. | None | not-built |
| BRD-19 | The build board has no Kanban view. It links to the GitHub Projects board. | decided | person | A person opens the link from the build board and sees the issues. | None | not-built |

## 9. What version 1 does not promise

- In version 1, the results of Machu are demo data. They are not real research.
- A source can be wrong. MCH-7 proves that the source says it. It does not prove that it is true.
- The decision model can give a wrong answer with high confidence. REQ-3 does not catch that.
- No requirement says how fast the system answers. We have no number for it.

## 10. How we know that version 1 works

Status of this section: proposed. The targets are not set. See Q17.

| Measure | Why it matters | Target |
| --- | --- | --- |
| The share of requests that Petra sends to the owner | A high share means that the panel or the threshold is wrong. | [TARGET] |
| The share of Machu reports in which each source passes MCH-7 | It shows that the research is real. | [TARGET] |
| The share of proposed panel changes that the owner approves | It shows that Petra understands the business. | [TARGET] |
| The number of weeks that one real business uses the system | It shows that the product has value. | [TARGET] |

## 11. The order of the work

The owner approved this order on 28 November 2026. See decision 12.

1. The base of the build board: tenchefs runs, the team and one build agent join, each building block has a channel. These are BRD-1, BRD-2, BRD-3 and BRD-18. They need no new view.
2. The way of work: the chief of staff, the workers and one thread for each issue. These are BRD-16 and BRD-17.
3. The work on the platform and on the first squad starts on the board. The order inside a squad is in section 6.7.
4. The progress view and the home of a bot, when the platform has code to show: BRD-13, BRD-7 and BRD-8.
5. The other views. The live system view comes last, because it has no data before a real company uses the platform.

## 12. Progress

`make verify` confirms each number in this table.

| Part | Decided | Proposed | Unknown | Later | Built |
| --- | --- | --- | --- | --- | --- |
| layer 1 | 14 | 0 | 0 | 0 | 0 |
| layer 2 | 11 | 0 | 1 | 0 | 0 |
| layer 3 | 43 | 0 | 0 | 10 | 0 |
