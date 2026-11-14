---
name: steadyspec-verify-flow
description: Verify a recorded SteadySpec change against authorized intent and current evidence before handoff or archive. Use for /steadyspec:verify with a change ID; ordinary Level 0-1 work needs only a proportionate result check.
---

# Verify

At every level, use `steadyspec-review-against-intent` to compare the result
with the original request and intended use/continuation actions, independently
of the implementation's own tests. Investigate and repair authorized in-scope
mismatches yourself. For Level 0-1, report the useful result, material tradeoffs,
and specific remaining gaps, then finish. The following is the governed path.

## Read the current work

Read the proposal/delegation, completed-task evidence, relevant decisions, and
affected implementation. For Level 2-3 include current Grounding state and
reconciliation. Load optional capability, cross-review, or closure records only
when the change actually uses them.

Reuse fresh checks whose inputs, environment, and claim scope remain valid.
Rerun a check when the candidate changed or a concrete concern invalidates it;
do not replay apply solely to produce another success log.

## Decide readiness

Assess these dimensions separately:

- Intent Match: the authorized outcome and hard constraints are satisfied.
- Grounding Match: current state is reconciled, source binding is valid, and no
  unresolved owner/dependency/compatibility or parallel-truth conflict remains.
- Delegation Review: changes stayed within authority; required human references
  resolve. Human approval records authority, not technical truth.
- Evidence Credibility: evidence supports its actual claim and coverage.
  Fallback or an unperformed check cannot be called proof.
- Technical Assurance: current evidence reaches the entry used for the intended
  task and its affected continuation actions, and observes rejection of a plausible
  wrong shortcut. A script chosen by the implementation does not define that task.
- Risk Routing Review: consequential risks remain visible. High risk does not
  automatically imply a pending human decision when reversible work is delegated.
- Debt/Fallback Visibility: remaining limits are explicit and do not intersect
  a supposedly completed authorized outcome.

Historical repository-fact question, rescue, and structural-reset counts record
cost and correction. Preserve them. Nonzero values restrict prevention claims;
they do not permanently disqualify a corrected current candidate. Zero values
do not excuse an unresolved present defect.

A local finding calls for repair or semantic replacement of the affected unit,
not whole-change restoration. For an actually rejected whole direction use
`candidate restore-change --change <path> --reason <rejection>` before re-propose.
Replace wrong current-state text; do not append a correction underneath it.
Missing observations and checker defects remain Agent-owned investigation.

## Optional support

Only if closure was explicitly configured, run
`steadyspec closure --change <path> --check --json` and inspect its state.
Required unfinished proof/findings still block that closure claim. A failed
proof or Evaluator fix request requires diagnosis, not automatic baseline
restoration. A genuinely invalidated Candidate uses `--restore-invalidated`
only when its exact recovery boundary is safe. Do not restart unchanged failed
actions, manufacture a human decision, or approve rejected bytes.

Only if cross-agent review was configured or claimed, inspect the corresponding
run, raw findings, moderation, and the matching CLI check. Preserve reviewer and
scope; same-model agreement is not independent evidence. Gated cross-review
does not itself authorize merge or release. For execution and exit-code details
read the existing cross-review documentation; do not launch external reviewers
merely because verify is running.

## Persist and check once

Write the existing `trust-checkpoint.md` in place. Its `## Trust Checkpoint`
Field/Value table contains Change, the seven dimensions above, and Recommended
Next. Preserve one `## Grounding Outcome` Field/Value table with:

- Repository-fact question count
- Repository-fact rescue count
- Major structural reset count
- Outcome evidence
- Claim boundary

Use `continue` for unfinished Agent-owned work, `archive` only when every trust
dimension passes, `handoff` for an incomplete but transferable state,
`re-open-intent` for a genuine intent change, and `stop` for an unresolved
authority or safety boundary. Never use a clean summary to conceal a blocker.

After writing, run `steadyspec delegation-check --change <path> --phase verify
--json`; its deterministic readback includes required Grounding checks. In docs
mode also run `steadyspec check <path> --phase verify --substrate docs --json`.
Inspect the actual errors, not just the exit code. Nonzero blocks a verified
claim; investigate and correct the cause within authority.

Do not write archive.md or move the change from verify. A handoff snapshot is
needed only for an actual handoff; reuse existing state rather than copying an
entire second account. Report outcome, proof limits, and the next material
decision, keeping routine machinery out of the human's attention queue.

## Failure modes

- Rejecting corrected work because history was honestly recorded.
- Passing an unresolved current problem because its counters are zero.
- Treating tests, hashes, complete forms, or approval as broader semantic proof.
- Restoring a whole change for a local observation or implementation defect.
- Activating optional protocols or repeating checks without a concrete need.
