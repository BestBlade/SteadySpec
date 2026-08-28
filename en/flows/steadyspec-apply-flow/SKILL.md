---
name: steadyspec-apply-flow
description: SteadySpec apply verb. Implement a recorded change as RED -> GREEN -> CLEAN slices. Keep target and proof fixed while a candidate is active; invalidate and rebuild directional failures instead of patching intent or accumulating compatibility paths. TDD is the special case where the proof signal is an automated test. Triggers on `/steadyspec:apply <change-id>` and on user phrases like "implement this change", "start coding", "execute the tasks", "apply 099". The change-id is the substrate's id for the change to apply (e.g. `099-unify-session-timeout` in OpenSpec, or `001-improve-logging` in plain docs/changes).
---

# apply-flow

One of SteadySpec's five outward verbs: explore -> propose -> apply -> verify -> archive. This skill is an orchestration of primitives, not a primitive itself. It describes *what to do at this phase*; the agent loads primitive skills (whose own descriptions filter selection) as the orchestration progresses.

## When this verb runs

- User invokes `/steadyspec:apply <change-id>` — primary path.
- User invokes `/steadyspec:apply` without id — ask for the id, list candidates from active changes if helpful.
- User says "implement this", "start coding", "execute the tasks", "apply 099", or equivalent phrasing.
- User just finished `propose-flow` and signals readiness — propose-flow's hand-off lands here.

## TDD discipline (inherited)

apply-flow's per-slice loop is a generalization of TDD; TDD is the special case where the proof signal is an automated test. Four core disciplines apply, regardless of whether the proof signal is a test, a manual check, a fixture replay, or runtime observation:

1. **Vertical slices via tracer bullets.** One behavior → one proof → one minimal implementation, then repeat. Do not write multiple proofs first then multiple implementations.
2. **Do not refactor while the proof is RED.** Get to GREEN first.
3. **Do not anticipate the next slice.** Each slice's proof is decided after the previous slice closes, not in advance.
4. **CLEAN before closing each slice.** GREEN is construction feedback. A slice
   closes only after superseded paths are removed, one authoritative path
   remains, and the same proof still passes.

## Inputs to gather before applying

1. The change directory (`<substrate>/changes/<change-id>/`) and its proposal.md
   (intent / delegation boundary / boundary / non-goals / evidence required /
   stop conditions / tasks if any).
2. The decision ledger, risk routing summary, and attention report from proposal.md or sibling artifacts.
3. Any prior evidence already recorded for this change (resumed apply scenario).
4. Any trust checkpoint or handoff snapshot already recorded for this change.
5. The drift signals already known for this change (any earlier pause + decision recorded in evidence.md).
6. Any v0.4 capability-lane artifacts: `direction-map.md`, `findings.md` selection section, `evidence-contract.md`, or `## Mainline Decision` section.
7. For Level 2-3 work, the bound `grounding.md`, `grounding-lock.json`, current
   `grounding-state.json` when resuming, and prior `## Grounding Reconciliation`
   rows. Treat the checkpoint as an inventory, never permission to overwrite
   dirty work.

Before the first slice, require Delegation Status `ready`. Compare the proposed
slice to Authorized Outcome, Hard Constraints, Proposed Means, and Delegated
Decisions. If the boundary is missing, collapsed into one intent string, or
`needs-human`, stop and route back to explore/propose. The Agent may improve the
means within Delegated Decisions. A “better solution” is not authority to
change Authorized Outcome or Hard Constraints; that requires an explicit human
decision record or unambiguous prior delegation.
Reject `ready` when the outcome/means are placeholders or when a challenge row
lacks its required authority basis/reference. An Agent-owned `resolved` row can
never authorize an outcome or hard-constraint change.

On every substrate, run `steadyspec delegation-check --change <repo-relative-change-path> --phase apply --json` before consequential
implementation. A non-zero result blocks apply. This command directly reads the
active proposal and authority-reference targets; it is structural lineage
evidence, not semantic proof or human acceptance.

Choose execution mode once per apply delegation. A plain request to implement or
finish the change means `auto`; `step-through` or `skip` applies only when the
user explicitly requests it. `auto` is sticky across every Agent-owned slice,
retry, proof repair, and recovery in this goal; do not ask at slice boundaries.
A Candidate failure never resets that choice.

For Level 2-3 work, explicitly run
`steadyspec grounding prepare --change <repo-relative-change-path> --phase apply --json`
immediately before the first consequential slice. A non-zero result blocks.
This binds fresh proposal/grounding/lock bytes and inventories the current
dirty baseline without modifying it. On safe resume with the same valid
binding it is idempotent; it must not erase an active slice or launder pending
workspace deltas.

## Per-slice loop

For each unfinished slice (in order):

1. **Slice setup.** Inspect the existing owner/provider/seam and classify the
   implementation as `reuse|repair|extend|replace|new`. Name the existing path;
   `new` and `replace` require a source-backed reason why reuse/repair is
   insufficient, and `replace` names every superseded path to remove. Then
   state the behavior, proof, coverage limit, exact edit files, real product
   entry point, plausible wrong shortcut plus its negative-control check, and
   linked decisions. Follow the selected mode; do not ask again in `auto`.
2. **Define and bind the slice before any code change.** Write the proof signal,
   coverage limit, allowed edit/observe paths with grounding basis IDs, expected
   owner/dependency treatment, the source-bound implementation disposition,
   and only applicable novelty or compatibility deltas to the fixed schema-v2
   `grounding-slice-plan.json` carrier. Run
   `steadyspec grounding slice-start --change <repo-relative-change-path> --slice <slice-id> --json`.
   Non-zero blocks the edit. The situation also calls for the
   `steadyspec-apply` primitive; its proof discipline remains mandatory.
   Start `steadyspec candidate start --change <path> --slice <id> --path
   <exact-file> ... --json` before RED. This ignored local transaction captures
   exact pre-Candidate bytes, including an already-dirty baseline. It does not
   authorize the edit; proof and Grounding remain the authority.
3. **Run the proof signal.** RED state. Do not refactor here.
4. **Implement the smallest coherent end state that can move the proof signal to GREEN.** Make one candidate attempt, keep it review-sized and inside the bound paths, and do not alter target, proof, or coverage to accommodate it. During a resume, run `steadyspec grounding check --change <repo-relative-change-path> --phase apply --json`; planned post-checkpoint deltas remain candidates, while an outside path or tamper fails closed.
5. **Re-run the proof signal and the bound wrong-shortcut check.** PASS requires
   the real entry point to work and the plausible shortcut to be observably
   rejected.
   - PASS because implementation is complete: continue to step 6.
   - FAIL from a local defect that preserves owner, model, interface,
     compatibility premise, target, and proof and adds no persistent concept:
     allow one local repair, then rerun the same proof.
   - Any second failure, directional correction, re-slice, proof change, or new
     fallback/adapter/parallel path: invalidate the Candidate, not the goal.
     Restore its exact pre-slice bytes (plus Grounding `slice-invalidate` then
     `slice-restore` when active), then automatically start a fresh Candidate
     with a directionally distinct strategy in sticky `auto`.
6. **CLEAN the slice.** Inspect the actual diff. Delete superseded code,
   abandoned branches, duplicate helpers, speculative compatibility, and
   unplanned tests/checkpoints/hashes/validators/docs or persistent state.
   Do not create a cleanup abstraction. For `replace`, delete every declared
   superseded path; for reuse/repair/extend, leave no parallel provider. Rerun
   the exact proof and wrong-shortcut check. Any remaining parallel path,
   target/proof change, accepted shortcut, or failed proof invalidates the candidate.
7. **Update responsibility records.** If implementation confirmed, superseded, or changed a decision, update the ledger entry status and basis. If the slice creates a new meaningful decision, add a ledger entry before moving on.
8. **Record proof and grounding reconciliation.** Write the ordinary proof
   fields plus `Real Entry Point` and the observed `Wrong Shortcut Rejection`,
   plus one `## Grounding Reconciliation` row for every actual changed/new path:
   planned basis, owner/dependency delta, compatibility delta, parallel
   truth/path result, and `reconciled` or `re-ground-required`. Then run
   `steadyspec grounding slice-reconcile --change <repo-relative-change-path> --slice <slice-id> --json`.
   Missing rows may be corrected inside the active slice. An unplanned surface,
   novelty, owner/dependency/compatibility delta, or parallel-path concern moves
   the state to `re-ground-required`; do not begin another consequential edit.
9. **Run docs structural check when applicable.** If the substrate is docs mode and `steadyspec check` is available, run `steadyspec check <change-id-or-path> --phase apply --substrate docs` only after grounding reconciliation succeeds. If it fails, keep the slice from being reported as cleanly complete until the structural error is fixed or explicitly recorded as blocked.
10. **Refresh attention report when needed.** If a decision becomes high-risk, user-owned, or shared, move it to must-read / needs-glance in the report.
11. **Mark this slice complete only when CLEAN and evidence match the required level for the change's chosen governance.** Fallback is residual risk, not full proof.

Commit the Candidate transaction after CLEAN, but do not finalize it in apply.
The committed snapshot remains the exact rollback boundary through verify and
is cleaned only after terminal archive.

## Drift handling

When step 5 or CLEAN detects drift, invalidate the candidate. apply-flow never
edits proposal or proof to save an implementation and never accepts a
limitation that intersects Authorized Outcome, Hard Constraints, or completion
proof. Record the reason, stop consequential edits, and require restoration of
the pre-slice baseline. If target or proof genuinely needs revision, return to
explore/propose; the revised intent starts a fresh candidate, not a continuation
of the rejected one.

Candidate invalidation is not goal cancellation and is not itself a
human-attention event. Safe same-target byte restoration, proof repair,
repository investigation, and a fresh technical strategy are Agent-owned.
Escalate only when the unresolved issue changes Authorized Outcome or Hard
Constraints, needs authority, carries an irreversible external side effect, or
cannot distinguish bytes inside an unsafe recovery boundary. In `auto`, an
Agent-owned `candidate-retry-ready` or `agent-recovery-required` result means
continue the same goal automatically, never ask the user to perform recovery.

An in-place repair is local only when it preserves responsibility owner, data
model, interface, compatibility premise, target, and proof and adds no new
persistent concept or parallel path. It gets one attempt. A second correction
invalidates the candidate even if every individual patch looks reasonable.

If the human later rejects the implemented direction, run `steadyspec candidate
restore-change --change <repo-relative-change-path> --reason <rejection> --json`
before re-propose. Replace stale current-state proposal/evidence text instead of
appending a correction beneath it. A changed proposal/Grounding binding may then
prepare from the restored original baseline; do not patch the rejected code.

### Re-slice events

If implementation reveals that the original slice shape is wrong, invalidate
the candidate and record a re-slice event before changing the task plan. Event type must be one of:

- `proposal-gap`: the original proposal under-specified the behavior
- `implementation-discovery`: real scope became visible during implementation
- `proof-split`: one proof signal became multiple independent proof signals
- `user-override`: user keeps the original slice despite a recommendation

Re-slicing is high-risk-visible but remains Agent-owned when it changes only
technical decomposition, implementation scope, or proof organization inside
Authorized Outcome, Hard Constraints, and ready Delegated Decisions. Route it
to the user only when it changes authorized scope/outcome, changes an
acceptance claim or policy outside delegation, needs risk authority, or creates
an irreversible effect. `high` alone means must-read, not `needs-user`.

## Read budget

Aggregate read across all reads in this verb invocation should stay under approximately 10,000 tokens unless the agent explicitly needs more. Most of the read is at start (proposal + prior evidence); per-slice reads are smaller.

## Report

The verb's report contains:

- **Change id** and substrate location
- **Slices completed this invocation** (count + brief per-slice line: behavior + proof result)
- **Drift events** (if any: which slice, which option chosen, what was patched / accepted / reverted)
- **Re-slice events** (if any: type, owner, risk level, proof impact, user decision if required)
- **Attention report** (must-read user-owned/high-risk decisions first)
- **Evidence summary** (where evidence.md is, what proofs were recorded)
- **Capability lane support** (claim touched / main path touched / coverage limit, when applicable)
- **Docs check** (`steadyspec check --phase apply`) result when substrate is docs mode
- **Remaining slices** (if any, or "all slices passed")
- **Recommended next** — typically `/steadyspec:archive <change-id>` if all slices pass; or "stay in apply for next invocation" if slices remain; or "open new change" if STOP path was taken

## Failure modes (consult while running)

- **FM-test-rewrites-intent:** a passing test or working prototype must not silently redefine what the change was supposed to do. If the proof is GREEN but the change accomplished something different from the proposal's intent, that is FAIL by drift, not PASS.
- **FM-batch-slices:** combining multiple unrelated changes into one slice for convenience. Each slice proves one behavior; if the work is unrelated, it belongs in a separate slice or a separate change.
- **FM-fallback-as-proof:** a fallback path is residual risk, not evidence that intent was met. Recording fallback as proof inflates apparent completion.
- **FM-re-slice-without-ownership:** changing slice shape still requires a
  re-slice event and risk visibility. Keep reversible technical reshaping
  Agent-owned inside ready delegation; do not use `high` alone to manufacture a
  user prompt, and do not hide a real outcome/constraint/acceptance change as
  implementation detail.
- **FM-claim-proof-mismatch:** when an evidence contract exists, a slice cannot be reported as supporting a mainline claim unless the evidence names that claim, says whether it touched the main path, and states its coverage limit.
- **FM-better-solution-usurps-purpose:** technical superiority does not grant
  authority. Do not replace Authorized Outcome or Hard Constraints while
  describing the result as an implementation improvement.
- **FM-proof-theater:** test count is not coverage. A same-session unit test,
  fixture, schema check, or self-authored validator cannot alone complete a core
  outcome; proof must exercise the real entry point and reject a plausible
  wrong shortcut. If its coverage limit intersects the target, status is blocked.
- **FM-green-with-sediment:** GREEN is not completion while superseded code,
  duplicate helpers, speculative compatibility, or parallel truth paths remain.
- **FM-complete-packet-launders-structure:** a complete-looking evidence
  packet cannot reconcile an unplanned path, owner, dependency,
  compatibility effect, novelty, or parallel truth source. Enter
  `re-ground-required` and block the next consequential edit.
