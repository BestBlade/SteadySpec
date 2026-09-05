---
name: steadyspec-adopt
description: Bootstrap or operate a proof-gated change workflow. Use when a project needs lightweight or strong governance for planning, implementing, validating, and archiving changes without tying the workflow to one domain or spec tool.
---

# Proof-Gated Change

Method link: This skill adapts the portable method in [METHOD.md](../../../METHOD.md) to a project working medium and governance level.

Use when the user wants to start, adapt, or run a change workflow where implementation must preserve intent and completion must be backed by evidence.

1. Assess the current task using [adoption-guide.md](references/adoption-guide.md).
   Default ordinary maintained work to Level 1, respecting explicit project
   policy. Project size and missing artifacts alone do not raise the level.
2. Keep the SDD/TDD boundary clear using [method-and-execution.md](references/method-and-execution.md).
   Tests, diagnosis, and prototypes produce evidence; they do not replace recorded intent.
3. Bind to the available substrate using [substrates.md](references/substrates.md): none, OpenSpec, or existing docs/issues.
   Substrates store the workflow; they are not the governance policy.
4. State intent before implementation: problem, boundary, non-goals, and evidence required.
5. For Level 2-3 work, require a Grounding Contract before consequential
   implementation: source-bound candidate and competing responsibilities,
   consequential consumer/provider relations, zero unresolved repository
   facts, and only source-irreducible human escalation. Level 0-1 stays on the
   light task-and-proof path.
6. Apply in narrow slices. If behavior, boundary, schema, validation, grounded
   owner/path, compatibility, or novelty changes, stop and reconcile before the
   next consequential slice.
7. Complete only with evidence using [evidence-levels.md](references/evidence-levels.md).
8. For full SDD flow, route through `../../router/steadyspec-workflow`; see `../../phases.md` for the phase index.
9. If the workflow becomes project-specific, localize it using [project-localization.md](references/project-localization.md).

Report the selected level, substrate, intent record location, evidence produced, remaining uncertainty, and whether the change is complete, paused, or ready to archive.

## Failure Modes

- Fails when governance level is chosen by ambition instead of project risk.
- Fails when the substrate is treated as the governance policy.
- Fails when "complete" is declared without evidence at the selected level.
- Fails when Level 2-3 adopts the Grounding Contract as paperwork while the Agent still asks the human for repository-discoverable technical context.
