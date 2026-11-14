---
name: steadyspec-apply
description: Implement delegated work using existing code and behavior-focused checks. Use for direct local tasks or recorded SteadySpec changes, including semantic replacement of a rejected implementation.
---

# Apply

Read the requested outcome, hard constraints, relevant source, and existing
evidence. The request or existing issue is enough for ordinary Level 0-1 work;
do not invent a formal change packet. Explicit project governance still applies.

## Implement and check

1. Trace the intended user's or next producer's task through the existing
   product, source, and working practices. Locate the behavior's owner and its
   consumers. Investigate missing facts yourself. Reuse or repair when semantics
   fit; replace for a concrete mismatch. Choose a simple implementation when it
   preserves the intended capabilities. Explain consequential changes to editing
   sources, production entry, experience, or maintenance, and a suitable alternative;
   resolve delegated choices without another approval. Do not invent production
   compatibility obligations for a development-stage project.
2. Choose observations from that task and its original purpose, not from what
   the chosen implementation makes easy to test. Exercise the materially affected
   action through its intended entry. For authoring tools, follow the relevant
   edit/save/reopen/regenerate or build path to check that work survives. Use only
   the affected operations and reuse valid evidence. A script, generated artifact,
   compile, or schema check can support a result but cannot replace a required
   editing, use, or continuation action. Reproduce a bug when practical.
3. Implement a coherent end state within the authorized boundary. Correct local
   defects while diagnosis progresses. Repeated failure calls for investigation,
   not automatic rollback or a forced new architecture. If the direction is
   disproved, replace its dependent implementation and remove obsolete paths.
4. Revisit the original task independently of the tests you wrote. Inspect
   whether the user or next producer can complete it, including lost capabilities
   or manual work displaced onto them. Repair in-scope mismatches before delivery.
   Remove contradictory code/text, duplicate providers, and obsolete rescue paths.
   Preserve correct work and rerun only observations affected by the correction.
5. Finish when the requested use is supported by the relevant observations.
   Show the useful result and explain material tradeoffs in the existing response
   or deliverable. Investigate missing observations or seek another way to observe
   the same behavior; name the specific remaining gap instead of asking the user
   to validate the whole product. Add no checklist, approval, or report just for this.

A missing tool result or broken checker is an observation problem until
investigation shows otherwise. Repair that path without automatically discarding
valid implementation. Never weaken a check to accommodate wrong behavior.
Correct a check that contradicts the authorized requirement and retain an
explicit limit on the old evidence.

## Full governed work only

For Level 2-3, follow `steadyspec-apply-flow` for required delegation readback,
Grounding binding, exact Candidate recovery, and per-path reconciliation.
These mechanisms are not prerequisites for the light path. Reuse the existing
task/evidence carrier; do not maintain a second account of the same current state.

Safe implementation, investigation, and recovery within the authorized outcome
remain Agent-owned. Stop the affected action for an unresolved authority,
irreversible effect, unsafe ownership boundary, or exhausted agreed resources.
Do not spin on the same failed action while calling it progress.

## Failure modes

- A new helper duplicates correct existing behavior without a source-backed need.
- Wrong text/code survives with an appended correction or compensating layer.
- Passing checks are presented as broader evidence than their actual coverage.
- A repair count substitutes for determining whether the direction is wrong.
- Process work continues after the useful task is complete.
