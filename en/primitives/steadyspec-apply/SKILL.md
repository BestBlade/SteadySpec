---
name: steadyspec-apply
description: Implement delegated work using existing code and behavior-focused checks. Use for direct local tasks or recorded SteadySpec changes, including semantic replacement of a rejected implementation.
---

# Apply

Read the requested outcome, hard constraints, relevant source, and existing
evidence. The request or existing issue is enough for ordinary Level 0-1 work;
do not invent a formal change packet. Explicit project governance still applies.

## Implement and check

1. Locate the existing owner and its consumers. Prefer reuse or repair when
   semantics fit. Extend where necessary; replace an incorrect semantic unit.
   Create a new owner only when the existing implementation cannot serve the
   requested behavior. A development-stage project does not acquire hypothetical
   production-data compatibility obligations.
2. Choose a check that can distinguish the requested behavior from a plausible
   mistake. Reuse relevant tests and the actual product entry point. Reproduce a
   bug when practical; tests, inspection, runtime observation, and prototypes
   have different coverage limits. Do not create tests to increase a count.
3. Implement a coherent end state within the authorized boundary. Correct local
   defects while diagnosis progresses. Repeated failure calls for investigation,
   not automatic rollback or a forced new architecture. If the direction is
   disproved, replace its dependent implementation and remove obsolete paths.
4. Inspect the result for remaining contradictory code/text, duplicate providers,
   speculative compatibility, and machinery added only to rescue a bad attempt.
   Preserve correct reusable parts. Rerun affected checks after relevant changes;
   reuse fresh evidence when its inputs and scope have not changed.
5. Finish when the requested outcome and proportionate checks are satisfied.
   Report what changed, what was verified, and what remains unknown. Do not add
   documents, hashes, backups, or repeated checks solely to decorate completion.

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
