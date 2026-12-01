---- MODULE petra_trigger ----
EXTENDS Naturals

\* Petra trigger path state machine.
\* Covers TRG-1, TRG-4 and PNL-6.
\* Only a person adds, removes or weakens a rule in this model.

VARIABLES
    state,
    triggerKind,
    lastAnswer,
    ownerApproved,
    panelVersion,
    panelChanged

vars == <<
    state,
    triggerKind,
    lastAnswer,
    ownerApproved,
    panelVersion,
    panelChanged
>>

States == {
    "Idle",
    "Reading result",
    "Waiting for owner",
    "Done",
    "Declined"
}

TerminalStates == {"Done", "Declined"}

TriggerKinds == {"None", "BotResult", "StatusChange"}

\* TRG-4: The four allowed final answers on the trigger path.
Answers == {
    "update the panel",
    "start new work",
    "tell the owner",
    "only record it"
}

TypeOK ==
    /\ state \in States
    /\ triggerKind \in TriggerKinds
    /\ lastAnswer \in Answers \cup {"None"}
    /\ ownerApproved \in BOOLEAN
    /\ panelVersion \in 1..2
    /\ panelChanged \in BOOLEAN

Init ==
    /\ state = "Idle"
    /\ triggerKind = "None"
    /\ lastAnswer = "None"
    /\ ownerApproved = FALSE
    /\ panelVersion = 1
    /\ panelChanged = FALSE

\* TRG-1: A finished bot job reaches Petra and moves her to "Reading result".
ReceiveBotResult ==
    /\ state = "Idle"
    /\ state' = "Reading result"
    /\ triggerKind' = "BotResult"
    /\ UNCHANGED <<lastAnswer, ownerApproved, panelVersion, panelChanged>>

\* TRG-2: A change of a performance status starts the trigger path.
ReceiveStatusChange ==
    /\ state = "Idle"
    /\ state' = "Reading result"
    /\ triggerKind' = "StatusChange"
    /\ UNCHANGED <<lastAnswer, ownerApproved, panelVersion, panelChanged>>

\* TRG-4 and PNL-6: Propose a panel update and wait for the owner to approve.
ProposePanelUpdate ==
    /\ state = "Reading result"
    /\ state' = "Waiting for owner"
    /\ lastAnswer' = "update the panel"
    /\ UNCHANGED <<triggerKind, ownerApproved, panelVersion, panelChanged>>

\* TRG-4: Start new work with a bot.
StartNewWork ==
    /\ state = "Reading result"
    /\ state' = "Done"
    /\ lastAnswer' = "start new work"
    /\ UNCHANGED <<triggerKind, ownerApproved, panelVersion, panelChanged>>

\* TRG-4: Tell the owner.
TellOwner ==
    /\ state = "Reading result"
    /\ state' = "Done"
    /\ lastAnswer' = "tell the owner"
    /\ UNCHANGED <<triggerKind, ownerApproved, panelVersion, panelChanged>>

\* TRG-4: Only record the trigger.
RecordOnly ==
    /\ state = "Reading result"
    /\ state' = "Done"
    /\ lastAnswer' = "only record it"
    /\ UNCHANGED <<triggerKind, ownerApproved, panelVersion, panelChanged>>

\* PNL-6: The owner approves the proposed panel update.
OwnerApprovePanel ==
    /\ state = "Waiting for owner"
    /\ panelVersion = 1
    /\ state' = "Done"
    /\ ownerApproved' = TRUE
    /\ panelVersion' = panelVersion + 1
    /\ panelChanged' = TRUE
    /\ UNCHANGED <<triggerKind, lastAnswer>>

\* PNL-6: The owner declines the proposed panel update.
OwnerDeclinePanel ==
    /\ state = "Waiting for owner"
    /\ state' = "Declined"
    /\ UNCHANGED <<triggerKind, lastAnswer, ownerApproved, panelVersion, panelChanged>>

\* A finished trigger stays in its final state.
Terminate ==
    /\ state \in TerminalStates
    /\ UNCHANGED vars

Next ==
    \/ ReceiveBotResult
    \/ ReceiveStatusChange
    \/ ProposePanelUpdate
    \/ StartNewWork
    \/ TellOwner
    \/ RecordOnly
    \/ OwnerApprovePanel
    \/ OwnerDeclinePanel
    \/ Terminate

Spec == Init /\ [][Next]_vars

\* TRG-1: A finished bot job moves Petra to "Reading result".
BotResultMovesToReadingResult ==
    [][ (state = "Idle" /\ triggerKind' = "BotResult") => state' = "Reading result" ]_vars

\* TRG-4: The last answer is one of the four allowed answers.
ValidFinalAnswer ==
    /\ (lastAnswer # "None") => (lastAnswer \in Answers)
    /\ (state \in {"Waiting for owner", "Done", "Declined"}) => (lastAnswer \in Answers)

\* PNL-6: The panel changes only after the owner approves.
PanelChangesOnlyAfterOwnerApproves ==
    (panelChanged \/ panelVersion > 1) => (ownerApproved /\ lastAnswer = "update the panel")

====
