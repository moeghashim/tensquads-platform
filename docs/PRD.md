# Product requirements: tensquads, version 1

Status: draft. The owner of the project has not approved this file.

## 1. How to read this file

Each requirement has a status and a check.

| Status | Meaning |
| --- | --- |
| `decided` | The owner of the project stated it or approved it. Build it. |
| `proposed` | Someone proposed it. The owner has not approved it. Do not build on it. |
| `unknown` | We know that we need it, but an open question blocks it. Do not build it. |

| Check | Meaning |
| --- | --- |
| `test` | An automatic test in `make verify`. |
| `model` | A rule in the TLA+ model of the block. TLC checks it. See decision 3. |
| `record` | Plain code compares the result with a record outside the model, for example a web page. |
| `person` | A person examines it and approves. Use this only when no machine can check it. |

A requirement is done when its check passes in CI. See `docs/DONE-RECORD.md`.

The column "Blocked by" names an open question in `docs/OPEN-QUESTIONS.md`, for example Q5.

## 2. The problem

Status of this section: proposed.

The owner of a small business does many jobs alone: marketing, research, the website, customer questions. The owner has no time to do each job well and no money to pay a person for each job.

tensquads gives the owner a team of bots. The owner talks to one master, Petra. Petra knows the goals and the limits of the business. She decides what each request means for the business, gives the work to a bot, and reports back.

## 3. The users

Status of this section: proposed.

| User | What they do |
| --- | --- |
| The owner | Owns one small business. Version 1 is for a restaurant or a grocer. Talks only to Petra. Approves each change to the control panel. |
| The tensquads team | Builds and watches the system. Does not talk to Petra for the owner. |

We have not talked to a real owner about this product. The problem and the user are our own description.

## 4. The scope of version 1

### In

- The business control panel.
- Petra, with the request path and the trigger path.
- One bot: Machu, the research bot.
- One business type, with one starting panel.

### Out

- Other bots, for example the website builder and customer support.
- More than one company template.
- Numbers from connected sales and marketing tools. In version 1, the owner types the numbers.
- Petra stops a spend without a yes. Machu only researches, so version 1 has no spend to stop.
- A screen that shows all companies to the tensquads team.
- Payment and plans.
- The build board. It is a tool, and `docs/DECISIONS.md` describes it.

## 5. Requirements

### 5.1 The owner

| ID | Requirement | Status | Check | How we verify | Blocked by |
| --- | --- | --- | --- | --- | --- |
| OWN-1 | The owner can send a request to Petra in plain words, on the chat screen of a web app. | decided | test | A test sends a message through the owner channel and confirms that Petra receives it as a request. | None |
| OWN-2 | The owner gets each message from Petra on the same chat screen. | decided | test | A test confirms that a message from Petra arrives in the owner channel. | None |
| OWN-3 | Only Petra talks to the owner. A bot does not. | decided | model, test | The model has no step in which a bot sends a message to the owner. A test confirms that the bot has no tool that can do it. | None |
| OWN-4 | The owner approves or declines with one button on the chat screen. This applies to an action that needs a yes and to a proposed change to the panel. | decided | test | A test sends an approval request, presses each button, and confirms the two different next states. | None |
| OWN-5 | The owner changes the mission, the goals, the stage, the limits and the performance numbers on a panel screen. | decided | test | A test changes each part on the panel screen and confirms the new value and a new version number. | None |
| OWN-6 | The owner signs in. The owner sees only the data of the business of that owner. | unknown | test | A test signs in as one owner and confirms that the data of a second business is not readable. | Q18 |

### 5.2 The control panel

| ID | Requirement | Status | Check | How we verify | Blocked by |
| --- | --- | --- | --- | --- | --- |
| PNL-1 | The panel holds seven parts: mission, goals, stage, limits, market position, open work and performance. | decided | test | A test refuses a panel that does not have one of the seven parts. | None |
| PNL-2 | The goals have an order. The first goal has the most weight. | decided | test | A test changes the order of two goals and confirms that the rank of each goal changes. | None |
| PNL-3 | The stage is New, Growing or Steady. | decided | test | A test refuses a different value. | None |
| PNL-4 | The limits hold the monthly budget, the actions that need a yes, and the actions that are never allowed. | decided | test | A test refuses limits that do not have one of the three lists. | None |
| PNL-5 | Only the owner changes the mission, the goals, the stage and the limits. | decided | model, test | The model has no step that changes these parts without an owner event. A test confirms that Petra has no tool that writes them. | None |
| PNL-6 | Petra can propose a change to the market position. The change applies only after the owner approves it. | decided | model | The rule "The panel changes only after the owner approves" holds. | None |
| PNL-7 | Each approved change gives the panel a new version number. | decided | model, test | The version after an approved change is the old version plus one. A declined change does not change the version. | None |
| PNL-8 | Each old version of the panel stays readable. | decided | test | A test approves two changes and reads version 1 again. | None |
| PNL-9 | The performance part holds one measure for each goal: target, current value, trend and status. In version 1, the owner types the numbers. | decided | test | A test refuses a goal that has no measure. | None |
| PNL-10 | Plain code sets the status of a measure: on track, at risk or off track. No model sets it. In version 1, the code compares the current value with the target only. | decided | test | A test gives fixed numbers and confirms the status. | None |

### 5.3 Petra: the request path

| ID | Requirement | Status | Check | How we verify | Blocked by |
| --- | --- | --- | --- | --- | --- |
| REQ-1 | For each request, Petra records which goal it serves. "None" is a permitted answer. | decided | test | A test sends three fixed requests and confirms that each decision record names one goal or "none". | Q4 |
| REQ-2 | Each answer of the decision model comes from a closed list and has a confidence value. | decided | test | A test refuses an answer that is not in the list, and an answer without a confidence value. | Q4 |
| REQ-3 | If the confidence of an answer is below the threshold, Petra asks the owner. The threshold starts at 0.90. | decided | model, test | A test gives a fixed answer below the threshold and confirms that the next state is "Waiting for owner". | None |
| REQ-4 | Each decision records the version of the panel that it used. | decided | model, test | The rule "Each decision records a panel version" holds. A test reads the record. | None |
| REQ-5 | Petra declines a request for an action that the limits never allow. She tells the owner the reason. | decided | model, test | A test sends a request for an action in the "never allowed" list and confirms the state "Declined" and one message to the owner. | None |
| REQ-6 | An action that needs a yes does not start before the owner says yes. | decided | model | The rule "Petra never starts a spend without a yes from the owner" holds. | None |
| REQ-7 | The last answer on the request path is one of four: do it now, queue it, ask the owner, or decline. | decided | test | A test refuses a different answer. | None |
| REQ-8 | A request that Petra accepts starts now if Machu is free. It goes to the queue if Machu is busy. | decided | test | A test sends two requests. It confirms that the second one waits and that it starts when the first job ends. | None |
| REQ-9 | Each request ends in one of three states: Done, Declined or Failed. | decided | model | The rule "Each request ends in Done, Declined or Failed" holds. | None |
| REQ-10 | When Petra gives work to a bot, she tells the owner that the work has started. | decided | test | A test confirms one message to the owner after the work order. | None |

### 5.4 Petra: the trigger path

| ID | Requirement | Status | Check | How we verify | Blocked by |
| --- | --- | --- | --- | --- | --- |
| TRG-1 | A result from a bot reaches Petra as a trigger. | decided | model, test | A test finishes a bot job and confirms that Petra moves to "Reading result". | None |
| TRG-2 | A change of a performance status is a trigger. | decided | test | A test changes a number so that the status changes, and confirms that the trigger path starts. A change that keeps the status does not start it. | None |
| TRG-3 | For each trigger, Petra records three answers: does it change the panel, does it touch a goal, and what do we do. | decided | test | A test reads the decision record of a fixed trigger. | Q4 |
| TRG-4 | The last answer on the trigger path is one of four: update the panel, start new work, tell the owner, or only record it. | decided | test | A test refuses a different answer. | None |
| TRG-5 | Petra talks to the owner at one of four levels: record only, weekly summary, tell now, or ask for a decision. | decided | test | A test confirms that each message to the owner has one of the four levels. | None |
| TRG-6 | A message about performance has three parts: the number, the probable cause, and one proposed action. | decided | test | A test refuses a message that does not have one of the three parts. | None |
| TRG-7 | If the panel does not hold the cause of a change, Petra proposes research. She does not state a cause. | decided | test | A test gives a change with no cause on the panel and confirms that the proposed action is research. | None |

### 5.5 Machu, the research bot

| ID | Requirement | Status | Check | How we verify | Blocked by |
| --- | --- | --- | --- | --- | --- |
| MCH-1 | Machu can research the wider market of the business. | decided | test | A test runs the job with saved tool answers and confirms a report with one finding or more. | Q9 |
| MCH-2 | Machu can research one specified location. | decided | test | The same test, with a location question. | Q9 |
| MCH-3 | Machu can read the website of a competitor. | decided | record | Code fetches the page again and confirms that the text of each finding is on it. | Q9 |
| MCH-4 | Machu can read the Google Maps reviews of a competitor, through a provider. | decided | record | Code fetches the reviews again and confirms that the text of each finding is in them. | Q9 |
| MCH-5 | Machu works as a loop: plan, call tools, check the evidence, then report or search again. | decided | model | The model has these states and no other path to a report. | None |
| MCH-6 | Each finding in a report has a source. | decided | model, test | The rule "A report never holds a finding without a source" holds. A test refuses a report with a finding that has no source. | None |
| MCH-7 | Plain code fetches each source again and confirms that the text of the finding is there. | decided | record | A test gives one true source and one false source and confirms that the code refuses the false one. | None |
| MCH-8 | Machu saves the text of each page that he uses, with the time and a hash. | decided | test | A test confirms one saved copy for each source of a report. | None |
| MCH-9 | Machu stops when Petra sends an abort. | decided | model, test | The model has the step. A test aborts a running job and confirms the state "Aborted". | None |
| MCH-10 | A job that waits for a slow tool wakes when the result arrives, or fails at its deadline. | decided | model | The rule "A sleeping task always wakes or fails at its deadline" holds. | None |

### 5.6 The contract between Petra and a bot

| ID | Requirement | Status | Check | How we verify | Blocked by |
| --- | --- | --- | --- | --- | --- |
| CON-1 | A work order holds the question, the goal that it serves, the limits and the panel version. | decided | test | A test refuses a work order that does not have one of the four parts. | None |
| CON-2 | A result holds the findings, a source for each finding, and an optional proposed change to the panel. | decided | test | A test refuses a result with a different shape. | None |
| CON-3 | A bot reports one of five states: started, working, waiting, done or failed. | decided | test | A test refuses a different state. | None |
| CON-4 | A bot can ask Petra a question. The bot waits until Petra answers. | decided | model, test | The model has the step. A test confirms that the bot does not continue before the answer. | None |
| CON-5 | Bots do not talk to each other. Each message between bots goes through Petra. | decided | model | The model has no step from one bot to a different bot. | None |
| CON-6 | The system records the cost of each job. | decided | test | A test confirms a cost record for a finished job. | None |

### 5.7 Records and recovery

| ID | Requirement | Status | Check | How we verify | Blocked by |
| --- | --- | --- | --- | --- | --- |
| EVD-1 | The system saves each decision with the question, the answer, the confidence value, who decided, the panel version and the time. | decided | test | A test reads the record of a fixed decision and confirms the six fields. | None |
| EVD-2 | After the process stops, the work continues from the last saved step. No step runs twice. | decided | test | A test stops the process in the middle of a job, starts it again, and confirms one report and no repeated tool call. | Q1, Q2 |
| EVD-3 | "Who decided" is one of five: the decision model, a language model, code, a person or a tool. | decided | test | A test refuses a different value. | None |

### 5.8 The build order

The owner set this order on 28 November 2026.

1. Build Petra and Machu first, and test them with a test tool. Build the web app for the owner after that.
2. Build the request path before the trigger path.
3. For Machu, build MCH-3 first, because it is the easiest to verify. Build MCH-1 last, because "the wider market" is the least exact.
4. Build TRG-2 after the request path. Build TRG-6 after TRG-2.
5. For TRG-5, build "tell now" and "ask for a decision" first. Build the weekly summary last.

## 6. What version 1 does not promise

- A source can be wrong. MCH-7 proves that the source says it. It does not prove that it is true.
- The decision model can give a wrong answer with high confidence. REQ-3 does not catch that.
- No requirement says how fast the system answers. We have no number for it.

## 7. How we know that version 1 works

Status of this section: proposed. The targets are not set. See Q17.

| Measure | Why it matters | Target |
| --- | --- | --- |
| The share of requests that Petra sends to the owner | A high share means that the panel or the threshold is wrong. | [TARGET] |
| The share of Machu reports in which each source passes MCH-7 | It shows that the research is real. | [TARGET] |
| The share of proposed panel changes that the owner approves | It shows that Petra understands the business. | [TARGET] |
| The number of weeks that one real business uses the system | It shows that the product has value. | [TARGET] |

## 8. Counts

| Status | Requirements |
| --- | --- |
| decided | 51 |
| proposed | 0 |
| unknown | 1 |

`make verify` confirms these counts.
