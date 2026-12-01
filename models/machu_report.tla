---- MODULE machu_report ----

\* Report model for Machu, the research bot.
\* Covers MCH-6.
\* Only a person adds, removes or weakens a rule in this model.

CONSTANTS
  Findings,
  Sources,
  NoSource

VARIABLES
  state,
  draft,
  report

vars == <<state, draft, report>>

States == {"idle", "running", "done", "aborted"}

CandidateEntries == [finding : Findings, source : Sources \cup {NoSource}]

TypeOK ==
  /\ state \in States
  /\ draft \subseteq CandidateEntries
  /\ report \subseteq CandidateEntries

Init ==
  /\ state = "idle"
  /\ draft = {}
  /\ report = {}

\* Machu starts a demo research job.
StartJob ==
  /\ state = "idle"
  /\ state' = "running"
  /\ UNCHANGED <<draft, report>>

\* A candidate finding enters the draft, with or without a source.
AddCandidate(f, s) ==
  /\ state = "running"
  /\ f \in Findings
  /\ s \in Sources \cup {NoSource}
  /\ draft' = draft \cup {[finding |-> f, source |-> s]}
  /\ UNCHANGED <<state, report>>

\* Machu publishes a report only when each finding has a source. MCH-6.
PublishReport ==
  /\ state = "running"
  /\ draft # {}
  /\ \A item \in draft : item.source # NoSource
  /\ state' = "done"
  /\ report' = draft
  /\ UNCHANGED draft

\* Machu refuses findings without a source and removes them from the draft. MCH-6.
RejectUnsourced ==
  /\ state = "running"
  /\ \E item \in draft : item.source = NoSource
  /\ draft' = {item \in draft : item.source # NoSource}
  /\ UNCHANGED <<state, report>>

\* A running demo job stops on abort.
AbortJob ==
  /\ state = "running"
  /\ state' = "aborted"
  /\ UNCHANGED <<draft, report>>

\* A finished or aborted job stays in its final state.
Terminal ==
  /\ state \in {"done", "aborted"}
  /\ UNCHANGED vars

Next ==
  \/ StartJob
  \/ (\E f \in Findings, s \in Sources \cup {NoSource} : AddCandidate(f, s))
  \/ PublishReport
  \/ RejectUnsourced
  \/ AbortJob
  \/ Terminal

Spec == Init /\ [][Next]_vars

\* Rule MCH-6: A report never holds a finding without a source.
ReportHasSources ==
  \A item \in report : item.source # NoSource

====
