---- MODULE bot_contract ----

\* Contract between Petra and a bot.
\* Covers CON-3, CON-4 and CON-5.

CONSTANTS
  Bots,
  Petra

VARIABLES
  state,
  pendingQuestion,
  answerReady,
  messages

vars == <<state, pendingQuestion, answerReady, messages>>

\* Five valid bot states. CON-3.
BotStates == {"started", "working", "waiting", "done", "failed"}

Actors == Bots \cup {Petra}

MessageKinds == {"work_order", "question", "answer", "result"}

TypeOK ==
  /\ state \in [Bots -> BotStates]
  /\ pendingQuestion \in [Bots -> BOOLEAN]
  /\ answerReady \in [Bots -> BOOLEAN]
  /\ messages \subseteq [from : Actors, to : Actors, kind : MessageKinds]

Init ==
  /\ state = [b \in Bots |-> "started"]
  /\ pendingQuestion = [b \in Bots |-> FALSE]
  /\ answerReady = [b \in Bots |-> FALSE]
  /\ messages = {[from |-> Petra, to |-> b, kind |-> "work_order"] : b \in Bots}

StartWork(b) ==
  /\ state[b] = "started"
  /\ state' = [state EXCEPT ![b] = "working"]
  /\ UNCHANGED <<pendingQuestion, answerReady, messages>>

\* A bot asks Petra a question and waits. CON-4.
AskPetra(b) ==
  /\ state[b] = "working"
  /\ ~pendingQuestion[b]
  /\ state' = [state EXCEPT ![b] = "waiting"]
  /\ pendingQuestion' = [pendingQuestion EXCEPT ![b] = TRUE]
  /\ answerReady' = [answerReady EXCEPT ![b] = FALSE]
  /\ messages' = messages \cup {[from |-> b, to |-> Petra, kind |-> "question"]}

\* Petra answers the waiting bot. CON-4.
PetraAnswers(b) ==
  /\ state[b] = "waiting"
  /\ pendingQuestion[b]
  /\ ~answerReady[b]
  /\ answerReady' = [answerReady EXCEPT ![b] = TRUE]
  /\ messages' = messages \cup {[from |-> Petra, to |-> b, kind |-> "answer"]}
  /\ UNCHANGED <<state, pendingQuestion>>

\* The bot continues only after Petra answers. CON-4.
ResumeAfterAnswer(b) ==
  /\ state[b] = "waiting"
  /\ pendingQuestion[b]
  /\ answerReady[b]
  /\ state' = [state EXCEPT ![b] = "working"]
  /\ pendingQuestion' = [pendingQuestion EXCEPT ![b] = FALSE]
  /\ answerReady' = [answerReady EXCEPT ![b] = FALSE]
  /\ UNCHANGED messages

FinishWork(b) ==
  /\ state[b] = "working"
  /\ ~pendingQuestion[b]
  /\ state' = [state EXCEPT ![b] = "done"]
  /\ messages' = messages \cup {[from |-> b, to |-> Petra, kind |-> "result"]}
  /\ UNCHANGED <<pendingQuestion, answerReady>>

FailWork(b) ==
  /\ state[b] \in {"started", "working"}
  /\ ~pendingQuestion[b]
  /\ state' = [state EXCEPT ![b] = "failed"]
  /\ UNCHANGED <<pendingQuestion, answerReady, messages>>

AllFinished ==
  /\ \A b \in Bots : state[b] \in {"done", "failed"}
  /\ UNCHANGED vars

Next ==
  \/ \E b \in Bots :
       \/ StartWork(b)
       \/ AskPetra(b)
       \/ PetraAnswers(b)
       \/ ResumeAfterAnswer(b)
       \/ FinishWork(b)
       \/ FailWork(b)
  \/ AllFinished

Spec == Init /\ [][Next]_vars

\* Rule CON-4: a bot with a pending question stays in waiting.
WaitingUntilAnswered ==
  \A b \in Bots : pendingQuestion[b] => state[b] = "waiting"

\* Rule CON-4: a waiting bot does not continue before Petra answers.
NoContinueBeforeAnswer ==
  [][\A b \in Bots : (state[b] = "waiting" /\ ~answerReady[b]) => state'[b] = "waiting"]_vars

\* Rule CON-5: no message goes from one bot to a different bot.
NoBotToBotMessages ==
  \A m \in messages : ~(m.from \in Bots /\ m.to \in Bots)

====
