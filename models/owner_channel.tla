---- MODULE owner_channel ----

\* Owner channel message routing model.
\* Covers OWN-3: only Petra talks to the owner. A bot does not.

CONSTANTS
  Owner,
  Petra,
  Bots

VARIABLES
  messages,
  pendingApproval,
  approvalOutcome

vars == <<messages, pendingApproval, approvalOutcome>>

Actors == {Owner, Petra} \cup Bots

MessageKinds == {
  "owner_request",
  "petra_message",
  "approval_request",
  "approval_decision",
  "work_order",
  "bot_result"
}

ApprovalOutcomes == {"none", "approved", "declined"}

TypeOK ==
  /\ messages \subseteq [from : Actors, to : Actors, kind : MessageKinds]
  /\ pendingApproval \in BOOLEAN
  /\ approvalOutcome \in ApprovalOutcomes

Init ==
  /\ messages = {}
  /\ pendingApproval = FALSE
  /\ approvalOutcome = "none"

\* Owner sends a plain-text request to Petra.
OwnerSendRequest ==
  /\ messages' = messages \cup {[from |-> Owner, to |-> Petra, kind |-> "owner_request"]}
  /\ UNCHANGED <<pendingApproval, approvalOutcome>>

\* Petra sends a message to the owner.
PetraSendMessage ==
  /\ messages' = messages \cup {[from |-> Petra, to |-> Owner, kind |-> "petra_message"]}
  /\ UNCHANGED <<pendingApproval, approvalOutcome>>

\* Petra asks the owner to approve or decline an action or panel change.
PetraRequestApproval ==
  /\ ~pendingApproval
  /\ pendingApproval' = TRUE
  /\ approvalOutcome' = "none"
  /\ messages' = messages \cup {[from |-> Petra, to |-> Owner, kind |-> "approval_request"]}

\* Owner approves the pending approval request.
OwnerApprove ==
  /\ pendingApproval
  /\ pendingApproval' = FALSE
  /\ approvalOutcome' = "approved"
  /\ messages' = messages \cup {[from |-> Owner, to |-> Petra, kind |-> "approval_decision"]}

\* Owner declines the pending approval request.
OwnerDecline ==
  /\ pendingApproval
  /\ pendingApproval' = FALSE
  /\ approvalOutcome' = "declined"
  /\ messages' = messages \cup {[from |-> Owner, to |-> Petra, kind |-> "approval_decision"]}

\* Petra sends a work order to a bot.
PetraSendWorkOrder(b) ==
  /\ messages' = messages \cup {[from |-> Petra, to |-> b, kind |-> "work_order"]}
  /\ UNCHANGED <<pendingApproval, approvalOutcome>>

\* A bot returns a result to Petra only. Never to the owner.
BotSendResult(b) ==
  /\ messages' = messages \cup {[from |-> b, to |-> Petra, kind |-> "bot_result"]}
  /\ UNCHANGED <<pendingApproval, approvalOutcome>>

Next ==
  \/ OwnerSendRequest
  \/ PetraSendMessage
  \/ PetraRequestApproval
  \/ OwnerApprove
  \/ OwnerDecline
  \/ \E b \in Bots :
       \/ PetraSendWorkOrder(b)
       \/ BotSendResult(b)

Spec == Init /\ [][Next]_vars

\* Rule OWN-3: no bot sends a message to the owner.
NoBotToOwnerMessages ==
  \A m \in messages : ~(m.from \in Bots /\ m.to = Owner)

\* Rule OWN-3: every message delivered to the owner comes from Petra.
OnlyPetraTalksToOwner ==
  \A m \in messages : (m.to = Owner) => (m.from = Petra)

====
