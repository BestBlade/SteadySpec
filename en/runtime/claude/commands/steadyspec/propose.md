---
name: "steadyspec: propose"
description: "SteadySpec propose verb - write a proposal with decision ledger, risk routing, and attention report"
category: Workflow
tags: [steadyspec, propose, workflow]
---

SteadySpec propose verb. Treats the prompt as source material and records a delegation boundary: Authorized Outcome, Hard Constraints, Challengeable Assumptions, Proposed Means, Delegated Decisions, structured Challenge Resolution authority rows, and Delegation Status. Outcome/constraint changes require a concrete human-decision or prior-delegation reference in change-relative `path.md#markdown-anchor` form; read back the target and heading, with deterministic docs enforcement. Agent ownership cannot self-authorize them. It challenges assumptions and means without silently rewriting human-owned outcome or constraints, then runs history/grill/conditional debate and records decision/risk/attention evidence. It recommends `/steadyspec:apply` only when delegation is concretely ready.

For Level 2-3 work it first creates a source-bound Grounding Contract in
`grounding.md`: candidate responsibility versus its strongest source-backed
competitor, consequential Consumer and Provider fields, zero unresolved
repository facts, and any legitimate human escalation. Technical facts that
are repository-discoverable remain Agent work; continue investigating or block
instead of asking the human. Ask one consolidated question only for a
source-irreducible product/domain/risk/authority decision. Run `steadyspec grounding prepare --change
<repo-relative-change-path> --phase proposal --json` and bind its fingerprint
and zero unresolved count in Grounding Readiness before ready proposed means.
Level 0-1 retains the light path. The checker is structural/freshness/binding
evidence, not semantic understanding or human acceptance.

Before writing context, grill, debate, or proposal artifacts, run the exact
code-derived `steadyspec delegation-path-check` preflight. A non-zero result,
identity mismatch, or linked/junction path component blocks every write.

On every substrate, run `steadyspec delegation-check --change <repo-relative-change-path> --phase proposal --json` after writing and do not recommend apply on non-zero. This is direct structural readback, not semantic truth or human acceptance.

For docs substrate, run `steadyspec check <change-id-or-path> --phase proposal --substrate docs` after writing the proposal and report the result.

---

**Input:** the argument after `/steadyspec:propose` is the user's own short statement of what this change is about (the intent string). If absent, propose-flow asks for it before continuing.

Follow the steps in the `steadyspec-propose-flow` SKILL.md exactly.
