---
name: steadyspec-workflow
description: Choose and route the appropriate SteadySpec path for delegated software work. Use for workflow selection or a recorded change; ordinary local work can finish without a formal change packet.
---

# SteadySpec workflow

Select the path for the current task, not the size or ambition of the project.
Follow an explicit user choice or applicable project policy. Otherwise use
Level 1 for ordinary maintained work, Level 0 for disposable exploration.
Read the adoption guide only when a consequential risk makes the level unclear.
Working depth changes process overhead, not the intended usefulness or completion
standard. Judge effects on the user's actual work; a small diff or convenient
test does not make a change to production or maintenance merely routine.

## Light path: Levels 0-1

Use the request, existing issue, or current task as the intent carrier.
Do not require a change ID, proposal directory, Grounding packet, Candidate
transaction, trust checkpoint, or archive just to route the task.

Investigate the intended use and next producer's work from the request and
relevant product/source. Use `steadyspec-apply` to implement and observe that
work through its actual entry. Detect and repair in-scope mismatches yourself;
do not delegate discovery to the user. Report the useful result and material
tradeoffs. Finish when that outcome is met, without extra phase records.

## Full governed path: Levels 2-3

Use this when explicitly selected or when a concrete cross-owner contract,
external data/consumer obligation, security/authority boundary, or costly
irreversible effect needs durable coordination. Missing paperwork, a failed
test, an unfamiliar repository, or ordinary uncertainty does not itself
justify escalation. Investigate first.

Select one existing change when unambiguous. For a new change use the
repository's convention; ask only when the task identity is genuinely unclear.

- Missing or unresolved intent/delegation: explore or propose.
- Missing, stale, or unresolved required Grounding: propose.
- Unfinished implementation: apply.
- Completed implementation: verify against intent and actual proof coverage.
- Ready verification: sync affected durable truth and archive.
- Human-owned outcome, constraint, accepted-risk, or authority decision:
  ask the responsible person with the concrete choice and its consequence.

Before a governed proposal writes artifacts, use its code-owned
`delegation-path-check`. Before governed apply, require ready delegation and
fresh matching Grounding. Do not fabricate missing source facts or authority.
Keep optional debate, cross-review, closure, and assurance inactive unless
requested, configured, or justified by a specific unresolved risk.

## Correction and continuation

Feedback rejects the affected assumption and its dependent implementation.
Rewrite that semantic unit; retain correct reusable work. If the whole direction
was rejected, restore the retained change-wide Candidate before re-proposing.
A local correction, interrupted command, or missing observation does not imply
whole-change rejection. Inspect an active Candidate before resuming it;
restore only an actually invalidated scope using its exact byte transaction.

Historical question/rescue/reset counts limit prevention claims; they do not
permanently fail a corrected current result. Unresolved current problems still
block their affected operation.

Do not repeat an unchanged check or request a new document merely to complete a
phase list. Investigate a concrete failure; if retries yield no new evidence,
stop that loop, preserve the work, and change the diagnostic step. Ask the user
only when continuing needs a real scope, authority, risk, or resource decision.

Report the outcome or the next material decision. Do not make the human review
a process inventory. See [METHOD.md](../../../METHOD.md) for the shared method.

## Failure modes

- Routing ordinary work into a full packet because those files are absent.
- Silently downgrading an explicitly required governed path to evade a failure.
- Treating correction history or a retry budget as current technical failure.
- Reopening satisfied work solely to manufacture more assurance artifacts.
