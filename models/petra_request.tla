---- MODULE petra_request ----
EXTENDS Naturals

\* Petra request path state machine.
\* Covers REQ-3, REQ-4, REQ-5, REQ-6 and REQ-9.
\* Only a person adds, removes or weakens a rule in this model.

CONSTANTS
    Threshold,
    ConfidenceValues,
    PanelVersions

VARIABLES
    state,
    panelVersion,
    decisionCount,
    recordedPanelVersion,
    lastConfidence,
    lastActionNeverAllowed,
    needsOwnerYes,
    ownerApproved,
    spendStarted

vars == <<
    state,
    panelVersion,
    decisionCount,
    recordedPanelVersion,
    lastConfidence,
    lastActionNeverAllowed,
    needsOwnerYes,
    ownerApproved,
    spendStarted
>>

States == {
    "Received",
    "Waiting for owner",
    "Queued",
    "In progress",
    "Done",
    "Declined",
    "Failed"
}

TerminalStates == {"Done", "Declined", "Failed"}

TypeOK ==
    /\ state \in States
    /\ panelVersion \in PanelVersions
    /\ decisionCount \in 0..2
    /\ recordedPanelVersion \in PanelVersions \cup {0}
    /\ lastConfidence \in ConfidenceValues
    /\ lastActionNeverAllowed \in BOOLEAN
    /\ needsOwnerYes \in BOOLEAN
    /\ ownerApproved \in BOOLEAN
    /\ spendStarted \in BOOLEAN

Init ==
    /\ state = "Received"
    /\ panelVersion \in PanelVersions
    /\ decisionCount = 0
    /\ recordedPanelVersion = 0
    /\ lastConfidence = Threshold
    /\ lastActionNeverAllowed = FALSE
    /\ needsOwnerYes \in BOOLEAN
    /\ ownerApproved = FALSE
    /\ spendStarted = FALSE

\* REQ-5: A never-allowed action goes to Declined.
DeclineNeverAllowed ==
    /\ state = "Received"
    /\ state' = "Declined"
    /\ decisionCount' = decisionCount + 1
    /\ recordedPanelVersion' = panelVersion
    /\ lastConfidence' = Threshold
    /\ lastActionNeverAllowed' = TRUE
    /\ UNCHANGED <<panelVersion, needsOwnerYes, ownerApproved, spendStarted>>

\* REQ-3: Below the threshold, the next state is "Waiting for owner".
AskOwnerLowConfidence(c) ==
    /\ state = "Received"
    /\ c \in ConfidenceValues
    /\ c < Threshold
    /\ state' = "Waiting for owner"
    /\ decisionCount' = decisionCount + 1
    /\ recordedPanelVersion' = panelVersion
    /\ lastConfidence' = c
    /\ lastActionNeverAllowed' = FALSE
    /\ UNCHANGED <<panelVersion, needsOwnerYes, ownerApproved, spendStarted>>

\* REQ-6: An action that needs a yes waits for the owner before it starts.
AskOwnerApproval(c) ==
    /\ state = "Received"
    /\ needsOwnerYes
    /\ c \in ConfidenceValues
    /\ c >= Threshold
    /\ state' = "Waiting for owner"
    /\ decisionCount' = decisionCount + 1
    /\ recordedPanelVersion' = panelVersion
    /\ lastConfidence' = c
    /\ lastActionNeverAllowed' = FALSE
    /\ UNCHANGED <<panelVersion, needsOwnerYes, ownerApproved, spendStarted>>

\* Petra asks the owner when the last answer is "ask the owner".
AskOwnerDecision(c) ==
    /\ state = "Received"
    /\ c \in ConfidenceValues
    /\ c >= Threshold
    /\ state' = "Waiting for owner"
    /\ decisionCount' = decisionCount + 1
    /\ recordedPanelVersion' = panelVersion
    /\ lastConfidence' = c
    /\ lastActionNeverAllowed' = FALSE
    /\ UNCHANGED <<panelVersion, needsOwnerYes, ownerApproved, spendStarted>>

\* Petra declines when the last answer is "decline".
DeclineRequest(c) ==
    /\ state = "Received"
    /\ c \in ConfidenceValues
    /\ c >= Threshold
    /\ state' = "Declined"
    /\ decisionCount' = decisionCount + 1
    /\ recordedPanelVersion' = panelVersion
    /\ lastConfidence' = c
    /\ lastActionNeverAllowed' = FALSE
    /\ UNCHANGED <<panelVersion, needsOwnerYes, ownerApproved, spendStarted>>

\* Petra starts work now when the bot is free and no yes is needed.
StartWorkNow(c) ==
    /\ state = "Received"
    /\ ~needsOwnerYes
    /\ c \in ConfidenceValues
    /\ c >= Threshold
    /\ state' = "In progress"
    /\ decisionCount' = decisionCount + 1
    /\ recordedPanelVersion' = panelVersion
    /\ lastConfidence' = c
    /\ lastActionNeverAllowed' = FALSE
    /\ UNCHANGED <<panelVersion, needsOwnerYes, ownerApproved, spendStarted>>

\* Petra queues the request when the bot is busy and no yes is needed.
QueueRequest(c) ==
    /\ state = "Received"
    /\ ~needsOwnerYes
    /\ c \in ConfidenceValues
    /\ c >= Threshold
    /\ state' = "Queued"
    /\ decisionCount' = decisionCount + 1
    /\ recordedPanelVersion' = panelVersion
    /\ lastConfidence' = c
    /\ lastActionNeverAllowed' = FALSE
    /\ UNCHANGED <<panelVersion, needsOwnerYes, ownerApproved, spendStarted>>

\* The owner says yes and the bot starts now.
OwnerApproveStartNow ==
    /\ state = "Waiting for owner"
    /\ state' = "In progress"
    /\ decisionCount' = decisionCount + 1
    /\ recordedPanelVersion' = panelVersion
    /\ ownerApproved' = TRUE
    /\ spendStarted' = (spendStarted \/ needsOwnerYes)
    /\ UNCHANGED <<panelVersion, lastConfidence, lastActionNeverAllowed, needsOwnerYes>>

\* The owner says yes and the request waits in the queue.
OwnerApproveQueue ==
    /\ state = "Waiting for owner"
    /\ state' = "Queued"
    /\ decisionCount' = decisionCount + 1
    /\ recordedPanelVersion' = panelVersion
    /\ ownerApproved' = TRUE
    /\ UNCHANGED <<panelVersion, lastConfidence, lastActionNeverAllowed, needsOwnerYes, spendStarted>>

\* The owner says yes and a panel change completes without a bot job.
OwnerApproveComplete ==
    /\ state = "Waiting for owner"
    /\ state' = "Done"
    /\ decisionCount' = decisionCount + 1
    /\ recordedPanelVersion' = panelVersion
    /\ ownerApproved' = TRUE
    /\ UNCHANGED <<panelVersion, lastConfidence, lastActionNeverAllowed, needsOwnerYes, spendStarted>>

\* The owner says no.
OwnerDecline ==
    /\ state = "Waiting for owner"
    /\ state' = "Declined"
    /\ decisionCount' = decisionCount + 1
    /\ recordedPanelVersion' = panelVersion
    /\ UNCHANGED <<panelVersion, lastConfidence, lastActionNeverAllowed, needsOwnerYes, ownerApproved, spendStarted>>

\* A queued request starts when the job before it ends.
StartQueuedWork ==
    /\ state = "Queued"
    /\ state' = "In progress"
    /\ spendStarted' = (spendStarted \/ needsOwnerYes)
    /\ UNCHANGED <<panelVersion, decisionCount, recordedPanelVersion, lastConfidence, lastActionNeverAllowed, needsOwnerYes, ownerApproved>>

\* The bot finishes the work.
CompleteWork ==
    /\ state = "In progress"
    /\ state' = "Done"
    /\ UNCHANGED <<panelVersion, decisionCount, recordedPanelVersion, lastConfidence, lastActionNeverAllowed, needsOwnerYes, ownerApproved, spendStarted>>

\* The bot fails the work.
FailWork ==
    /\ state = "In progress"
    /\ state' = "Failed"
    /\ UNCHANGED <<panelVersion, decisionCount, recordedPanelVersion, lastConfidence, lastActionNeverAllowed, needsOwnerYes, ownerApproved, spendStarted>>

\* A finished request stays in its final state.
Terminate ==
    /\ state \in TerminalStates
    /\ UNCHANGED vars

Progress ==
    \/ DeclineNeverAllowed
    \/ (\E c \in ConfidenceValues :
            \/ AskOwnerLowConfidence(c)
            \/ AskOwnerApproval(c)
            \/ AskOwnerDecision(c)
            \/ DeclineRequest(c)
            \/ StartWorkNow(c)
            \/ QueueRequest(c))
    \/ OwnerApproveStartNow
    \/ OwnerApproveQueue
    \/ OwnerApproveComplete
    \/ OwnerDecline
    \/ StartQueuedWork
    \/ CompleteWork
    \/ FailWork

Next ==
    \/ Progress
    \/ Terminate

Spec == Init /\ [][Next]_vars /\ WF_vars(Progress)

\* REQ-3: Below the threshold, the next state is "Waiting for owner".
LowConfidenceAsksOwner ==
    [][ (state = "Received" /\ lastConfidence' < Threshold) => state' = "Waiting for owner" ]_vars

\* REQ-4: Each decision records a panel version.
EachDecisionRecordsPanelVersion ==
    decisionCount > 0 => recordedPanelVersion \in PanelVersions

\* REQ-5: A never-allowed action goes to Declined.
NeverAllowedGoesToDeclined ==
    [][ (state = "Received" /\ lastActionNeverAllowed') => state' = "Declined" ]_vars

\* REQ-6: Petra never starts a spend without a yes from the owner.
NeverStartSpendWithoutOwnerYes ==
    spendStarted => ownerApproved

\* REQ-9: Each request ends in Done, Declined or Failed.
RequestAlwaysEnds ==
    <>(state \in TerminalStates)

====
