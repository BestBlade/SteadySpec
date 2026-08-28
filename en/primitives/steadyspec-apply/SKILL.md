---
name: steadyspec-apply
description: Implement SDD tasks as RED -> GREEN -> CLEAN candidates. Use when applying a recorded change, proving behavior through the real entry point, removing superseded paths, or invalidating a direction before patch-forward sediment changes intent.
---

# SDD Apply

Method link: This skill implements [METHOD.md](../../../METHOD.md) section 4, Production With Nearby Checks, applied to software SDD.

Use when intent artifacts exist and the user wants implementation to begin or continue.

TDD is a special case of `steadyspec-apply`: use a TDD skill when the proof signal is an automated test.

1. Read intent, boundary, non-goals, tasks, evidence expectations, and stop conditions.
2. Pick the next vertical slice and name the behavior it must prove.
   Inspect the existing owner/provider/seam and resolve the implementation as
   `reuse|repair|extend|replace|new`. `new`/`replace` require source-backed
   non-reuse reasons; `replace` binds every superseded path for deletion.
3. For Level 2-3 work, run the explicit apply checkpoint prepare before the
   first consequential edit. It binds proposal/grounding/lock and inventories
   the dirty baseline without mutation. Prepare cannot erase an active slice or
   recover `re-ground-required` without a genuinely new grounding binding.
4. Define and machine-bind the proof signal before changing code:
   - pass/fail test, command, fixture replay, prototype check, or manual/runtime check
   - exact command or observation to run
   - coverage limit: what this signal does not prove
   - fallback only for design-outside tail, never as full proof
   - allowed edit/observe paths, grounding basis IDs, owner/dependency
     treatment, and only applicable novelty or compatibility deltas in
     schema-v2 `grounding-slice-plan.json`, including the implementation disposition
   - successful `steadyspec grounding slice-start --change <path> --slice <id> --json`
   - exact implementation paths captured by `steadyspec candidate start`; the
     snapshot preserves pre-existing dirty bytes as local runtime state
5. Establish the proof baseline:
   - for bugs, reproduce the failure first
   - for features, create or identify the smallest proof that can fail/pass
   Do not edit implementation until the proof path is clear.
6. Implement one smallest coherent candidate that can move the proof signal.
   Keep the slice small enough to review; do not batch unrelated work, change
   target/proof to accommodate implementation, or add speculative compatibility.
7. Run the proof signal and its bound wrong-shortcut negative control through
   the real entry point. Record the observed rejection, not just the intended check.
   One local repair is allowed only when owner, model, interface, compatibility
   premise, target, and proof stay fixed and no persistent/parallel path is
   added. A second failure or directional correction invalidates the candidate;
   automatically restore the exact pre-slice bytes (plus Grounding slice
   restore when active) and rebuild with a distinct strategy. Candidate
   invalidation does not stop the delegated goal.
8. CLEAN before completion. Delete superseded code, abandoned branches,
   duplicate helpers, speculative compatibility, and unplanned tests,
   checkpoints, hashes, validators, docs, or persistent state. Leave one
   authoritative path and rerun the exact proof plus wrong-shortcut check. Do not create a cleanup layer.
9. Record proof evidence and one grounding-reconciliation row per actual path:
   - command/check run
   - result
   - output or observation summary
   - coverage limit
   - fallback/debt if any
   - real entry point and observed wrong-shortcut rejection
   - planned grounding basis, owner/dependency and compatibility delta, and
     parallel truth/path check
   Do not mark manual/runtime validation complete unless it actually ran.
10. Run `steadyspec grounding slice-reconcile --change <path> --slice <id> --json`.
   Mark the slice complete only when evidence matches the required level and
   state becomes `reconciled`.
   Fallback is residual risk, not proof.
11. If behavior, boundary, schema, validation, owner/dependency,
    compatibility, novelty, or path drift appears, stop in
    `re-ground-required`; update grounding/proposal and prepare a new binding
    before continuing.
12. Commit the Candidate snapshot after CLEAN but retain it through verify.
    Finalize change snapshots only after terminal archive. An explicit
    directional rejection uses `candidate restore-change` before re-propose.

Keep repository, proof, implementation, and safe byte recovery Agent-owned.
Request human attention only for outcome/hard-constraint authority,
irreversible external effects, or an unsafe recovery boundary whose bytes
cannot be distinguished without overwriting someone else's work.

Report completed slices, evidence, missing evidence, intent updates, remaining tasks, and whether archive is appropriate.

## Failure Modes

- Fails when a test or prototype silently rewrites intent.
- Fails when fallback is recorded as proof.
- Fails when multiple slices are batched into an unreviewable change.
- Fails when code changes before the proof path is defined.
- Fails when test count substitutes for coverage. A completion proof must touch
  the real entry point and reject a plausible wrong shortcut; fixture-only or
  self-authored structural checks are construction feedback.
- Fails when GREEN is reported while superseded or parallel paths remain.
- Fails when implementation drift causes proposal or proof to be patched in place.
- Fails when a complete-looking evidence packet is used to excuse an unplanned
  surface, structural novelty, compatibility change, or parallel source of truth.
