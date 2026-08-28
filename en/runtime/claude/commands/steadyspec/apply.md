---
name: "steadyspec: apply"
description: "SteadySpec apply verb - implement RED -> GREEN -> CLEAN and invalidate directional drift"
category: Workflow
tags: [steadyspec, apply, workflow]
---

SteadySpec apply verb. Requires concrete ready delegation before code. It binds a completion-eligible real-entry-point proof and exact Candidate byte baseline, then runs each slice as RED -> GREEN -> CLEAN. Target and proof do not move to accommodate implementation. One strictly local repair is allowed; directional correction, a second failure, new persistent/parallel path, or failed CLEAN invalidates and restores the Candidate automatically. The delegated goal continues with a distinct strategy; only authority, outcome/hard-constraint, irreversible external-effect, or unsafe-byte decisions require human attention. A plain apply delegation defaults to sticky auto mode and does not prompt per slice or retry.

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
