---
name: steadyspec-context-archaeology
description: Reconstruct the bounded current-system path and relevant project history before an SDD decision. Use for full-governed proposals, when code looks strange, old behavior may encode past constraints, a change would delete or replace existing structure, or the agent must avoid pretending to understand why the system works this way.
---

# SDD Context Archaeology

Method link: This skill implements [METHOD.md](../../../METHOD.md) section 2, Context Before Confidence, applied to software SDD.

Use as the repository-reading primitive for every Level 2-3 full-governed
proposal. History archaeology remains conditional; current-system grounding is
not. Level 0-1 work keeps the light task-and-proof path.

1. Bound the affected behavior and inspect the smallest relevant end-to-end
   source scope. A named edit file or a large citation list is not a traced
   responsibility. For a contained single-file change, state why.
2. Cite repository-relative evidence for current responsibility, consequential
   consumer/provider relations, and any compatibility or existing-seam fact
   that can change the plan.
3. When useful, state the first plausible interpretation and an observation that could
   change it, run that repository/data/history/behavior probe, and record the
   probe outcome as retained, revised, or rejected.
   “Reviewed it; looks fine” is not a falsifier.
4. For existing-system work, separately name the candidate responsibility path
   and its strongest source-backed competitor. Run a repository probe capable
   of moving that ownership/path decision and record retained, revised, or
   rejected. Record each consequential dependency with separate source-bound
   Consumer and Provider values.
5. Inspect compatibility behavior and existing seams when they are
   consequential; do not manufacture a universal matrix or novelty ledger.
6. If a consequential repository fact remains unresolved, keep investigating
   or block. Do not ask the human to reconstruct the codebase for the Agent.
7. Escalate only when source cannot decide a product, domain, risk, or authority
   choice. Record what was searched and consolidate the exact decision.
8. Read relevant specs, issues, decisions, changelog, commit messages, docs,
   and history when rationale may constrain the change. Classify every rationale:
   - confirmed history
   - inferred rationale
   - obsolete rationale
   - unknown context
9. Turn confirmed history into constraints for `steadyspec-grill`,
   `steadyspec-debate`, `steadyspec-propose`, or `steadyspec-apply`.
10. Turn inferred or unknown history into evidence gaps. Ask the human only
   when the remaining issue is a product, domain, risk, or authority decision;
   do not ask them to reconstruct repository history or turn inference into fact.
11. If a historical reason is obsolete, state what evidence makes it obsolete and what can be safely removed.
   Do not preserve or delete old structure just because it is old.

Report the bounded source scope, evidence, commitment gate, dependency claims,
human escalation state, relevant compatibility/novelty observations, confirmed
constraints, inferred rationale, obsolete rationale, unknown context, and the
next recommended SDD skill.

## Failure Modes

- Fails when inferred rationale is promoted to confirmed history.
- Fails when old structure is preserved or deleted only because it is old.
- Fails when storytelling replaces cited evidence.
- Fails when only the named file is read and upstream/downstream owners remain assumed.
- Fails when source volume substitutes for a repository probe capable of moving responsibility.
- Fails when downstream behavior review substitutes for a competing responsibility-path challenge.
- Fails when Consumer and Provider are reversed, desired rather than observed, or not source-bound.
- Fails when the human is asked to supply repository-discoverable code structure.
