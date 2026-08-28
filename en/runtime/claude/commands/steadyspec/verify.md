---
name: "steadyspec: verify"
description: "SteadySpec verify verb - run a trust checkpoint before archive, handoff, or risky continuation"
category: Workflow
tags: [steadyspec, verify, workflow, trust-checkpoint]
---

SteadySpec verify verb. Runs a trust checkpoint without archiving:

On every substrate, run `steadyspec delegation-check --change <repo-relative-change-path> --phase verify --json`; non-zero blocks verified/archive recommendations. It directly checks structural delegation lineage, not semantic truth or actor authentication.

For Level 2-3, also run `steadyspec grounding check --change <repo-relative-change-path> --phase verify --json`. Record Grounding Match separately from Intent Match and Evidence Credibility. It cannot pass with an unreconciled/blocked state, a superseded/parallel candidate path, an owner/dependency/compatibility mismatch, or an unplanned persistent concept. Question/rescue/reset counts are telemetry: a non-zero reset excludes a first-direction-prevention claim but does not permanently fail a restored and freshly proven CLEAN candidate. Packet completeness and honest drift history are not delivery value or causal proof.

If opted-in Closure reports `candidate-invalidated`, run its exact
`--restore-invalidated` recovery and atomic reset automatically. Candidate
failure does not cancel the delegated goal. Surface a question only when the
result explicitly has `attentionRequired=true`.

1. output-vs-authorized-outcome and hard-constraints review, including delegation/challenge resolution
2. evidence credibility review
3. Technical Assurance from real-entry-point plus observed wrong-shortcut rejection; missing observations route back to Agent proof refresh, not human code review
4. decision ownership and risk routing review
5. debt/fallback visibility review
6. next safest action recommendation

An explicit human rejection of the implemented direction restores the retained
change Candidate before re-propose. Replace stale current-state artifacts; do
not append a correction paragraph or patch the rejected implementation.

It may produce `trust-checkpoint.md` and a handoff snapshot. It must not write `archive.md` or move the change directory.
Any blocked trust dimension, or a misclassified Delegation/Risk Routing Review,
forces `re-open-intent`/`stop` and a blocked top-level result. Archive requires
all trust dimensions, including Grounding Match, to pass; no later evidence, closure, or cross-review
result may upgrade a failed gate.
Resolved authority refs must use change-relative `path.md#markdown-anchor` and
their targets/headings must be read back; docs mode enforces this deterministically.

---

After writing, rerun `delegation-check --phase verify` and require exact
Change/all-gate/Recommended-Next readback. For docs substrate, also require
`steadyspec check <change-id-or-path> --phase verify --substrate docs` to pass.

---

**Input:** the argument after `/steadyspec:verify` is the change-id. If absent, verify-flow asks.

Follow the steps in the `steadyspec-verify-flow` SKILL.md exactly.
