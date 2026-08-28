---
name: "steadyspec: apply"
description: "SteadySpec apply verb - implement RED -> GREEN -> CLEAN and invalidate directional drift"
category: Workflow
tags: [steadyspec, apply, workflow]
---

SteadySpec apply verb. Requires concrete ready delegation before code. It resolves the existing implementation as reuse/repair/extend/replace/new, binds source-backed non-reuse reasons where needed, and binds a completion-eligible real-entry-point proof, observed wrong-shortcut rejection, and exact Candidate byte baseline. It then runs each slice as RED -> GREEN -> CLEAN. Directional correction, accepted shortcut, a second failure, new persistent/parallel path, or failed CLEAN invalidates and restores the Candidate automatically. Passing Candidate snapshots remain recoverable through verify and are finalized only after archive. The delegated goal continues with a distinct strategy; only authority, outcome/hard-constraint, irreversible external-effect, or unsafe-byte decisions require human attention.

On every substrate, run `steadyspec delegation-check --change <repo-relative-change-path> --phase apply --json` before implementation and stop on non-zero. It is direct structural artifact readback, not semantic proof or human acceptance.

For Level 2-3, run explicit `steadyspec grounding prepare --phase apply`, bind
each slice with `grounding-slice-plan.json` plus `grounding slice-start`, and do
not edit on non-zero. After proof, add one `## Grounding Reconciliation` row per
actual path and require `grounding slice-reconcile` before the next slice.
Unplanned surfaces, novelty, owner/dependency or compatibility movement,
parallel-path concern, or transaction tamper enters `re-ground-required`; a
complete-looking packet cannot override that state.

---

For docs substrate, run `steadyspec check <change-id-or-path> --phase apply --substrate docs` only after grounding reconciliation succeeds and report the result.

---

**Input:** the argument after `/steadyspec:apply` is the change-id in your substrate (e.g. `099-unify-session-timeout` for OpenSpec, `001-improve-logging` for plain docs/changes). If absent, apply-flow asks for it.

Follow the steps in the `steadyspec-apply-flow` SKILL.md exactly.
