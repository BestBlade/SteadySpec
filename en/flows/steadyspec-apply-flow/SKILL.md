---
name: steadyspec-apply-flow
description: Implement a recorded SteadySpec change with governed source binding, semantic correction, and behavior-focused verification. Use for /steadyspec:apply with a change ID; route ordinary Level 0-1 tasks to the lightweight apply primitive.
---

# Apply a governed change

For Level 0-1, use `steadyspec-apply` directly and stop reading this flow.
The rest applies to a full governed change or an explicitly selected workflow.

## Establish the boundary

Read the active proposal, tasks, relevant existing evidence, and Grounding state.
Use the authorized outcome and hard constraints as the boundary; suggested means
are challengeable within delegated authority. A request to implement defaults to
auto continuation inside that boundary, not repeated confirmation per slice.

Run `steadyspec delegation-check --change <path> --phase apply --json` before
implementation. For Level 2-3, require the grounded proposal/lock and run
`steadyspec grounding prepare --change <path> --phase apply --json` before the
first slice. On resume inspect the existing transaction rather than preparing
over it. Nonzero blocks the affected edit, not unrelated safe investigation.

## Work a coherent slice

1. Inspect the existing owner/provider and relevant consumers. Resolve the
   implementation as `reuse|repair|extend|replace|new`. Explain non-reuse from
   actual source when choosing new/replace; name obsolete paths to remove.
2. Derive behavior and the real entry from the intended user's or next
   producer's task using the request and current product/source. Follow
   `steadyspec-apply` for observing the affected use and continuation actions.
   Define the completion check, plausible wrong shortcut, and coverage limit
   against that purpose; a convenient script cannot redefine the required work.
   Explain consequential editing/source/maintenance changes in the existing
   decision carrier. Reuse applicable checks and repair observation defects.
3. Bind exact paths and semantic disposition in the existing
   `grounding-slice-plan.json`; run `grounding slice-start`. Start the exact
   per-slice `candidate start` transaction before changing those files.
   An active, valid transaction is resumable; it is not automatically rejected.
4. Establish the relevant baseline and implement the smallest coherent end state.
   RED/GREEN describes observed behavior, not a requirement to manufacture a
   failure when the requirement is already satisfied.
5. Run the affected proof. Repair local defects while diagnosis produces new
   evidence and the owner/model/interface/compatibility premise/target remain
   valid. Keep correct code. A second repair does not invalidate a direction.
6. Remove superseded code and contradictory current-state text. Leave one
   authoritative implementation. Recheck only evidence affected by those edits;
   unchanged inputs do not need another ceremonial pass.
7. Record the observed result and coverage in existing evidence. For grounded
   work retain one reconciliation row per changed path and run
   `grounding slice-reconcile`. An unresolved actual path, ownership, dependency,
   compatibility, or parallel-truth conflict still blocks completion.
8. Commit a CLEAN Candidate and retain its snapshot through verify. Finalize only
   after terminal archive. Update affected task/decision entries in place.

## Correct a failed attempt

Distinguish three cases before choosing recovery:

- **Local defect or observation failure:** investigate and repair the cause.
  Preserve current correct work; do not restore bytes because a command failed,
  an observation was missing, or a repair batch ended.
- **Disproved semantic direction:** replace the affected semantic unit and its
  dependent implementation. Invalidate and restore the corresponding Candidate
  slice with `candidate invalidate/restore` and, when active,
  `grounding slice-invalidate/slice-restore`. Rebind genuinely changed
  Grounding/proof assumptions before implementing the new direction.
- **Whole-change rejection:** when feedback actually rejects the whole direction,
  use `candidate restore-change --reason <rejection>` before re-propose. Do not
  apply whole-change restoration to a local finding.

The byte transaction defines an exact recoverable scope, not the semantic size
of every correction. Preserve unrelated accepted slices. Do not mix them into a
single recoverable unit merely for convenience.

The Claude adapter limits a local-repair batch to three calls to yield control,
not to judge correctness. A repeated unchanged failure or an exhausted batch
retains the active Candidate and requests diagnosis. Do not restart the workflow
unchanged to reset that budget. Resume the existing work after inspecting the
failure and obtaining a concrete next step.

Changes to technical decomposition, proof execution, or the governance tool
itself remain Agent-owned when they implement the already-authorized rule.
Changing the outcome, hard constraints, accepted risk, or authority requires the
appropriate owner. Do not bypass a real constraint to make a validator green.

## Verification and handoff

Completion proof must reach the behavior being claimed and reject a plausible
wrong implementation. Unit tests and structural checks retain their narrower
useful roles; test count is not coverage. Missing observations stay missing.

Run docs structural checks when the chosen substrate requires them, after
reconciliation. Reuse fresh relevant evidence across apply and verify; rerun
when inputs, scope, environment, or a concrete concern invalidate it.

Report the delivered behavior, consequential remaining issue, and proof limits.
Keep routine operation details in the existing evidence, not a new document or
a long human-facing checklist. Once the scoped outcome is satisfied, finish.

## Failure modes

- Preserving a wrong semantic unit through appended corrections.
- Creating a parallel provider instead of reusing correct existing code.
- Resetting valid work due solely to repair count or tool failure.
- Looping on unchanged checks, artifacts, or attempts without new information.
- Claiming completion while current defects, unauthorized changes, or missing
  required behavior evidence remain.
