---- MODULE PanelApproval ----
EXTENDS Naturals

\* Panel approval state machine.
\* Covers PNL-5, PNL-6 and PNL-7.
\* Only a person adds, removes or weakens a rule in this model.

CONSTANTS
    MaxVersion,
    Values

VARIABLES
    state,
    version,
    mission,
    goals,
    stage,
    limits,
    marketPosition,
    proposedMarketPosition,
    lastEvent

vars == <<state, version, mission, goals, stage, limits, marketPosition, proposedMarketPosition, lastEvent>>

States == {"Idle", "Proposed", "Approved", "Declined"}
ReadyStates == {"Idle", "Approved", "Declined"}
Events == {"None", "PetraPropose", "OwnerApprove", "OwnerDecline", "OwnerChange"}

TypeOK ==
    /\ state \in States
    /\ version \in 1..MaxVersion
    /\ mission \in Values
    /\ goals \in Values
    /\ stage \in Values
    /\ limits \in Values
    /\ marketPosition \in Values
    /\ proposedMarketPosition \in Values
    /\ lastEvent \in Events

Init ==
    /\ state = "Idle"
    /\ version = 1
    /\ mission = 0
    /\ goals = 0
    /\ stage = 0
    /\ limits = 0
    /\ marketPosition = 0
    /\ proposedMarketPosition = 0
    /\ lastEvent = "None"

\* Petra proposes a change to the market position.
\* The panel and its version do not change in this step.
Propose(val) ==
    /\ state \in ReadyStates
    /\ val \in Values
    /\ val # marketPosition
    /\ state' = "Proposed"
    /\ proposedMarketPosition' = val
    /\ lastEvent' = "PetraPropose"
    /\ UNCHANGED <<version, mission, goals, stage, limits, marketPosition>>

\* The owner approves the proposed change to the market position.
\* The version increases by one.
Approve ==
    /\ state = "Proposed"
    /\ version < MaxVersion
    /\ state' = "Approved"
    /\ marketPosition' = proposedMarketPosition
    /\ version' = version + 1
    /\ lastEvent' = "OwnerApprove"
    /\ UNCHANGED <<mission, goals, stage, limits, proposedMarketPosition>>

\* The owner declines the proposed change.
\* The panel and its version do not change.
Decline ==
    /\ state = "Proposed"
    /\ state' = "Declined"
    /\ lastEvent' = "OwnerDecline"
    /\ UNCHANGED <<version, mission, goals, stage, limits, marketPosition, proposedMarketPosition>>

\* The owner changes mission, goals, stage or limits directly.
OwnerChangeMission(val) ==
    /\ state \in ReadyStates
    /\ version < MaxVersion
    /\ val \in Values
    /\ val # mission
    /\ state' = "Approved"
    /\ mission' = val
    /\ version' = version + 1
    /\ lastEvent' = "OwnerChange"
    /\ UNCHANGED <<goals, stage, limits, marketPosition, proposedMarketPosition>>

OwnerChangeGoals(val) ==
    /\ state \in ReadyStates
    /\ version < MaxVersion
    /\ val \in Values
    /\ val # goals
    /\ state' = "Approved"
    /\ goals' = val
    /\ version' = version + 1
    /\ lastEvent' = "OwnerChange"
    /\ UNCHANGED <<mission, stage, limits, marketPosition, proposedMarketPosition>>

OwnerChangeStage(val) ==
    /\ state \in ReadyStates
    /\ version < MaxVersion
    /\ val \in Values
    /\ val # stage
    /\ state' = "Approved"
    /\ stage' = val
    /\ version' = version + 1
    /\ lastEvent' = "OwnerChange"
    /\ UNCHANGED <<mission, goals, limits, marketPosition, proposedMarketPosition>>

OwnerChangeLimits(val) ==
    /\ state \in ReadyStates
    /\ version < MaxVersion
    /\ val \in Values
    /\ val # limits
    /\ state' = "Approved"
    /\ limits' = val
    /\ version' = version + 1
    /\ lastEvent' = "OwnerChange"
    /\ UNCHANGED <<mission, goals, stage, marketPosition, proposedMarketPosition>>

OwnerChange ==
    \E val \in Values :
        \/ OwnerChangeMission(val)
        \/ OwnerChangeGoals(val)
        \/ OwnerChangeStage(val)
        \/ OwnerChangeLimits(val)

Next ==
    \/ (\E val \in Values : Propose(val))
    \/ Approve
    \/ Decline
    \/ OwnerChange

Spec == Init /\ [][Next]_vars

PanelChanged ==
    \/ mission' # mission
    \/ goals' # goals
    \/ stage' # stage
    \/ limits' # limits
    \/ marketPosition' # marketPosition

\* PNL-5: No step changes mission, goals, stage or limits without an owner event.
OnlyOwnerChangesCoreFields ==
    [][ (mission' # mission \/ goals' # goals \/ stage' # stage \/ limits' # limits)
        => lastEvent' = "OwnerChange" ]_vars

\* PNL-6: The panel changes only after the owner approves.
PanelChangesOnlyAfterOwnerApproves ==
    [][ PanelChanged =>
        \/ (state = "Proposed" /\ lastEvent' = "OwnerApprove")
        \/ (lastEvent' = "OwnerChange" /\ marketPosition' = marketPosition)
    ]_vars

\* PNL-7: The version after an approved change is the old version plus one,
\* and a declined change keeps the version.
VersionMatchesApproval ==
    [][ /\ (lastEvent' \in {"OwnerApprove", "OwnerChange"} => version' = version + 1)
        /\ (lastEvent' = "OwnerDecline" => version' = version)
        /\ (lastEvent' = "PetraPropose" => version' = version)
    ]_vars

====
