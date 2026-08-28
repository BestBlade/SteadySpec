---
name: steadyspec-workflow
description: Route and operate an SDD workflow with proof-gated execution. Use when a user wants spec-driven development, traceable changes, governance level selection, or coordination between explore, context archaeology, grill, debate, propose, apply, review, doc sync, archive, human decision record, and strategy rollup skills.
---

# SDD Workflow

Method link: This skill routes work across the portable mechanisms in [METHOD.md](../../../METHOD.md), applied to software SDD.

Use when the user wants an end-to-end SDD flow or is unsure which SDD skill to use.

1. Identify the substrate and governance level.
   Use `../../adoption/steadyspec-adopt/references/adoption-guide.md` and `../../adoption/steadyspec-adopt/references/substrates.md`.
   Do not force heavy governance onto low-risk work.
2. Select one change id before reading state.
   Use the active issue/change directory when unambiguous; ask when multiple changes or no target change are plausible.
3. Look for valid current-state artifacts for that change:
   - intent record, including a delegation boundary for consequential work:
     Authorized Outcome, Hard Constraints, Challengeable Assumptions, Proposed
     Means, Delegated Decisions, Challenge Resolution, and Delegation Status
   - for Level 2-3 full-governed work, `grounding.md`, a fresh grounding lock,
     and proposal Grounding Readiness with `Grounding Status: grounded`, a
     matching fingerprint, and zero unresolved grounding findings
   - evidence record
   - review record
   - doc-sync record
   - decision records
   - strategy/roadmap notes
   Use `../../phases.md` for artifact names and record validity when the substrate has no project-local convention.
   Empty sections do not count as records. A consequential intent record is not
   valid for apply when these layers are collapsed into one prompt string or
   Delegation Status is not `ready`. Route it to explore/propose for
   classification; do not guess ownership. If intent changed after
   evidence/review, treat downstream records as stale.
   After propose writes a consequential record, require a passing `steadyspec
   delegation-check --change <repo-relative-change-path> --phase proposal
   --json` observation before routing it to apply. A missing/failed observation
   routes back to propose; it is structural lineage evidence, not semantic
   acceptance.
   For full-governed work, that readback must consume a passing grounding-check.
   A missing, stale, unbound, or unresolved Grounding Contract routes back to
   propose. Level 0-1 work does not acquire the full packet merely to satisfy
   this router.
4. Route by decision tree:
   - if the user explicitly rejects the current implementation direction ->
     `steadyspec-verify`; its rejection branch must restore the retained
     change-wide Candidate before rewriting current-state proposal/evidence and
     routing a fresh direction to propose
   - if no valid intent record: unclear plan -> `steadyspec-explore`; forked direction -> `steadyspec-debate`; otherwise -> `steadyspec-propose`, whose full-governed path always performs current-system grounding and conditionally performs history archaeology
   - elif Level 2-3 grounding readiness is missing, stale, or unresolved -> `steadyspec-propose`
   - elif no valid evidence record -> `steadyspec-apply`
   - elif no valid review record -> `steadyspec-review-against-intent`
   - elif no valid doc-sync record and durable docs may be stale -> `steadyspec-doc-sync`
   - elif a human-owned decision is pending -> `steadyspec-human-decision-record`
   - elif repeated strategic signals appear -> `steadyspec-strategy-rollup`
   - else -> `steadyspec-archive`
   Any route to `steadyspec-propose` MUST use a propose implementation that
   runs `steadyspec delegation-path-check` against the code-derived substrate,
   change base, change ID, and active root before its first context, grill,
   debate, findings, proposal, design, spec, or task write. Non-zero, identity
   mismatch, or a symlink/junction component routes to a stopped propose state
   with zero proposal artifact writes; the router must not substitute a
   post-write `delegation-check` for this pre-write gate.
   Do not start implementation before intent, a ready delegation boundary, and
   evidence expectations exist. Level 2-3 work additionally requires grounded
   current-system readiness; Level 0-1 retains its light path. The Agent may challenge every layer, but a
   change to Authorized Outcome or Hard Constraints requires an explicit human
   decision or unambiguous prior delegation.
   Do not archive before review and doc sync are complete or explicitly not applicable.
5. Escalate level only when ambiguity, drift, risk, or missing evidence appears.

Report selected level, substrate, artifacts found/missing, next skill, human decision needs, strategy rollup needs, and current stop condition.

## Failure Modes

- Fails when missing, empty, or stale artifacts are treated as completed phases.
- Fails when ambiguous state is routed by default instead of pausing.
- Fails when explicit implementation rejection is treated as ordinary feedback
  and routed into another patch without Candidate restoration.
- Fails when the router starts doing phase work instead of handing off.
- Fails when it routes to a propose surface that lacks the code-owned pre-write path gate.
- Fails when `Delegation Status: ready` is treated as full-governed apply readiness without a fresh matching Grounding Status.
