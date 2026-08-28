---
name: "steadyspec: archive"
description: "SteadySpec archive verb - close a change with no silent close, five gates all must pass"
category: Workflow
tags: [steadyspec, archive, workflow]
---

SteadySpec archive verb. Before the five ordinary gates, require on every
substrate a ready structured Delegation Boundary plus a current
`trust-checkpoint.md` whose trust gates, including Grounding Match and Technical Assurance, are all `pass` and whose
Recommended Next is `archive`. Resolved authority refs use change-relative `path.md#anchor` and
their targets/headings are read back inside the change; missing,
unresolved, unbound, blocked, misclassified, or non-archive states route back to
verify. The docs checker is defense in depth, not the only enforcement point.

On every substrate, run `steadyspec delegation-check --change <repo-relative-change-path> --phase archive --json` before rendering or moving archive truth. Non-zero stops archive. The filesystem transaction independently binds and rechecks the proposal/trust artifact fingerprint, including resumed commits.

For Level 2-3, archive also preserves repository-fact question/rescue counts,
major structural reset count, outcome evidence, and claim boundary. Non-zero
counts narrow claims rather than permanently failing a freshly proven CLEAN
candidate. A complete grounding packet or
honest drift history is not delivery value, design correctness, causal
prevention, or general effectiveness evidence.

Then run five gates in order, each of which must pass before archive is written:

1. `review-against-intent` — implementation must match what the proposal promised
2. `doc-sync` auto-scan — the Agent resolves repository-fact doc checks and routes back to apply for required edits; only semantic/authority ambiguity prompts the user
3. `confirmed_by` gate — any human-decision-records linked to this change must have human confirmation
4. completeness - every archive.md field must trace to real artifact source; partial archives are not created here
5. durable truth gates - citation anchors resolve, risk misclassification is caught, and fallback/debt is not turned into proof

If the optional Closure pre-gate is non-ready with `attentionRequired=false`,
do not prompt: automatically route back to verify for its exact recovery action.
Only `attentionRequired=true` transfers control to the user.

If any gate fails, archive does not write and the verb reports what blocked. After gates pass, checks the rollup trigger (3 or more of the last 10 archived mention same module/keyword); if so, surfaces strategy-rollup and may auto-run per your standing preference.

---

For docs substrate, run `steadyspec check <change-id-or-path> --phase archive --substrate docs` after writing `archive.md` and before moving/closing the change. If it fails, leave the change active and report the checker errors.

After the archive transaction alone reports terminal archived state, run
`steadyspec candidate finalize-change --change <original-change-path> --json`.
Cleanup failure is Agent-owned and must not repeat archive.

---

**Input:** the argument after `/steadyspec:archive` is the change-id. If absent, archive-flow asks.

Follow the steps in the `steadyspec-archive-flow` SKILL.md exactly.
