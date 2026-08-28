---
name: steadyspec-verify-flow
description: SteadySpec verify verb. Run a trust checkpoint before archive, handoff, or risky continuation. Re-checks output against original intent, evidence credibility, decision ownership, risk routing, debt/fallback visibility, and next safest action. Triggers on `/steadyspec:verify <change-id>` and on user phrases like "verify this change", "trust checkpoint", "can we archive this", "is this still aligned", or "handoff status".
---

# verify-flow

The trust checkpoint for SteadySpec v0.3. This skill is an orchestration of primitives, not a primitive itself. It can run after apply, before archive, before handoff, or whenever the user asks whether current work is still trustworthy.

## When this verb runs

- User invokes `/steadyspec:verify <change-id>` - primary path.
- User invokes `/steadyspec:verify` without id - ask for the id, list active candidates if helpful.
- User says "verify this change", "trust checkpoint", "can we archive this", "is this still aligned", "handoff status", or equivalent.
- User just finished `apply-flow` and wants confidence before `archive-flow`.

## Inputs to gather

1. The change directory and its proposal.md, evidence.md, tasks.md if present, review.md if present, decision ledger, attention report, re-slice events, handoff snapshot, and any human-decision-records.
2. Current git diff or changed-file list when available.
3. The original intent; delegation boundary (Authorized Outcome, Hard
   Constraints, Challengeable Assumptions, Proposed Means, Delegated Decisions,
   Challenge Resolution, Delegation Status); boundary; non-goals; evidence
   required; and stop conditions.
4. Proof signals that were claimed passed, failed, missing, blocked, fallback, or accepted as debt.
5. Any v0.4 capability-lane artifacts: direction map, selection findings, evidence contract, mainline decision section, parked directions, rejected directions, and source labels for qualitative evidence.
6. Any cross-agent review artifacts under `cross-agent/`, especially `run.json`, `raw.md`, and `moderation.md`.
7. If `.steadyspec/closure.json` exists, the acceptance profile,
   `closure/state.json`, current Candidate records, and `steadyspec closure
   --change <change-id-or-path> --check --json` output.
8. For Level 2-3, `grounding.md`, `grounding-lock.json`, the fingerprinted
   `grounding-state.json`, every `## Grounding Reconciliation` row, and the
   outcome observations for repository-fact questions, repository-fact rescue,
   and major structural reset.

## Checkpoint gates

Run the gates in order. Do not write archive.md. Do not move the change directory.

### Gate 1: output-vs-intent

The situation calls for `steadyspec-review-against-intent` - surface this and let the agent reach for it based on its description.

Classify each Authorized Outcome, Hard Constraint, and ordinary boundary point
as pass, gap, accepted-debt, or blocker. Confirm that changed assumptions or
means stayed within Delegated Decisions and that every consequential challenge
has a recorded owner/resolution. Missing or non-ready delegation boundary, or
an unauthorized outcome/constraint change, is `blocked`; do not credit it as a
better implementation.
For outcome/hard-constraint challenges, require either user/shared +
human-decision reference for `resolved`, or a concrete prior-delegation
reference for `within-delegation`. References use change-relative
`path.md#markdown-heading-anchor`; read back the target and heading in every
substrate, while docs mode also resolves them deterministically.
Any `blocked` trust dimension, or `misclassified` Delegation/Risk Routing
Review, must set Recommended Next to `re-open-intent` or `stop`, and the
top-level verify result remains blocked. An `archive` recommendation requires
all seven persisted trust dimensions to be `pass`; a `gap` remains visible and
routes to `continue` or `handoff` instead.

On every substrate, run `steadyspec delegation-check --change <repo-relative-change-path> --phase verify --json`. A non-zero result blocks a
verified/archive recommendation. This direct artifact readback checks structural
delegation lineage; it does not prove the work correct or authenticate the
human named by an authority record.

### Gate 1.5: Grounding Match

Assess Grounding Match separately from Intent Match and Evidence Credibility.
Run `steadyspec grounding check --change <repo-relative-change-path> --phase verify --json`
for Level 2-3 and stop on non-zero. A pass requires a fingerprint-valid
`reconciled` state, machine-matching per-path evidence, one authoritative
candidate path, zero unresolved superseded/parallel/owner/dependency/
compatibility concerns, no unplanned persistent concepts, and concrete
Grounding Outcome observations. Compilation or behavior GREEN does not
override a structural mismatch.

Record these metrics as observations, not self-awarded success points:

- repository-fact question count: the Agent asked the human for a code/data/
  history fact reasonably discoverable in the repository;
- repository-fact rescue count: a human supplied a code/data/history fact the
  Agent could reasonably have recovered;
- major structural reset count: whole-direction/file revert, owner relocation,
  or removal of a new parallel abstraction/pipeline;

These counts are telemetry, not permanent failure of a later clean candidate.
Any non-zero metric excludes a first-direction-prevention claim. After the
rejected candidate is restored away and a fresh candidate reaches CLEAN with
current proof, Grounding Match may pass for that current candidate while the
claim boundary preserves the reset. Packet completeness still does not prove
semantic correctness, causality, or general effectiveness.

### Gate 2: evidence credibility

For each completed slice, compare the proof signal to the claim it supports.

- Passing tests prove only the behavior they actually cover.
- Manual checks must name who/what observed them.
- Fallback is residual risk, not proof.
- Missing proof is a gap even if the implementation looks plausible.
- A same-session unit test, fixture, schema check, or self-authored validator is
  construction feedback unless it also exercises the real entry point and
  rejects a plausible wrong shortcut. Test count is not coverage.
- If the proof's coverage limit intersects Authorized Outcome or a Hard
  Constraint, verification is incomplete rather than pass-with-caveat.

If all slices are already complete and the runtime supports it, verify-flow may use the apply workflow's `mode: "verify"` behavior to re-run proof signals without implementing new code.

### Gate 2.5: Technical Assurance

Assess Technical Assurance separately from human authority and Evidence
Credibility. It is `pass` only when every current passing slice records the real
product entry point and an actually observed rejection of a plausible wrong
shortcut. A same-session test count, fixture, checkpoint, hash, or validator is
not a substitute. Missing observations are Agent-owned: rerun the completed
slice in apply `mode: "verify"`; do not ask the human to read generated code.

If the user explicitly rejects the implemented direction, run `steadyspec
candidate restore-change --change <repo-relative-change-path> --reason
<rejection> --json` before re-propose. Replace stale current-state proposal and
evidence content; do not append “the prior text was wrong” beneath it or patch
the rejected implementation. A new proposal/Grounding binding starts from the
restored baseline.

#### Optional v0.6 closure lane

Closure is a support engine under `verify`, not a sixth governed verb. It is
inactive unless the project has explicitly written `.steadyspec/closure.json`
and the change has its referenced acceptance profile. When active, inspect it
before recommending archive:

```bash
steadyspec closure --change <change-id-or-path> --check --json
```

Interpret the JSON rather than prose or exit code alone:

| State/status | Verify action |
|--------------|---------------|
| `candidate-ready` | Continue the ordinary human trust checkpoint. This is bounded machine readiness, not acceptance, correctness, truth, merge authority, or release authority. |
| `critic-required` | Run a fresh read-only Critic, preserve structured finding IDs, and import that exact run. |
| `builder-required` / `builder-in-progress` | Complete only the fingerprint-bound Builder slice; never infer completion after interruption. |
| `proofs-required` | Run only operator-declared policies through `steadyspec closure --run-proofs`. |
| `evaluator-required` | Run a fresh Evaluator bound to both printed fingerprints and import its structured verdict. |
| `candidate-invalidated` | Run `steadyspec closure --restore-invalidated --reason <agent-recovery-reason> --json`. Exact safe restoration and atomic reset are Agent-owned; automatically continue the goal with a fresh Candidate. Do not approve, reopen, or patch the rejected bytes. |
| `stale` | Re-run only the requested evidence stage; candidate-byte drift is `candidate-invalidated`. |
| `needs-user` / `blocked-by-environment` / `non-convergent` | Stop for the user only when `attentionRequired=true` identifies authority, irreversible risk, or an unsafe indistinguishable byte boundary. Otherwise keep the recovery Agent-owned and continue automatically. |
| no closure config | Continue ordinary verify and state that closure was not opted in. |

Auto mode may route one low-risk Builder repair followed by proof/Evaluator. It
may not narrow requirements, change proof strategy, accept undeclared or
user-visible semantic changes, reset/abandon evidence, or convert consensus into
truth. Any follow-up failure invalidates the Candidate. Preserve its findings
and residual unknowns in the trust checkpoint; do not use them as authority for
another patch. A non-ready closure state blocks an `archive` recommendation.

If the v0.4 capability lane exists, also check:

- selected mainline still matches the proposal intent and boundary
- evidence supports the mainline claim it names, not merely adjacent work
- parked directions remain preserved as parked, not rewritten as failures
- rejected directions have reasons and are not silently erased
- same-model debate is labeled as structured scrutiny, not independent validation
- qualitative evidence names source label and coverage limit

If the change claims external or cross-agent review was completed, run:

<!-- WINDOWS V0.5: cross-review is single-user Windows support; macOS/Linux reviewer execution is future cross-platform work. -->

```bash
steadyspec cross-review --change <change-id-or-path> --mode review --include-diff --check-latest --json
```

This v0.5 cross-review lane is single-user Windows support. On macOS/Linux,
carry missing POSIX smoke evidence as a future cross-platform limitation instead
of claiming cross-agent reviewer execution support. Two-agent consensus means
auxiliary raw findings plus primary moderation and same-peer final convergence
for any rejected or downgraded P1/P2; otherwise the claim remains incomplete
rather than invoking third-party arbitration. This is a flow obligation;
`--gate` alone does not prove cross-run convergence.

Resolve the opposite peer by host: Codex uses Claude; Claude uses Codex with
`--experimental-codex`. Preserve that reviewer across run, moderation, and
check-latest. A same-host second pass cannot satisfy cross-agent evidence.

Interpret exit codes explicitly: `0` is pass, `1` is pass-with-warning, and
`2`/`3`/`4` are gaps. A missing, skipped, failed, unstructured, or unmoderated
cross-agent run is not evidence. Warnings about advisory context boundaries must
be reported with the trust checkpoint as limitations. Prefer the JSON `status`,
`warnings`, and `errors` fields over parsing human-readable output.
For exit `1`, inspect JSON `warnings` before treating the run as usable
evidence. A warning that moderation rejected every finding is a review-quality
flag: surface it to the user or rerun/remoderate before claiming verification
confidence.

If `.steadyspec/cross-review.json` has `mode: gated`, run the gate even when the
change has not claimed cross-agent review yet:

<!-- WINDOWS V0.5: cross-review is single-user Windows support; macOS/Linux reviewer execution is future cross-platform work. -->
<!-- POSIX UNTESTED / CALIBRATION REQUIRED: gated mode is a v0.5 mechanism demo for a single operator; multi-user defaults are outside v0.5. -->

```bash
steadyspec cross-review --change <change-id-or-path> --mode review --include-diff --gate --json
```

Interpret gate JSON by status:

| status | Verify action |
|--------|---------------|
| `blocked` | WARN / claim-stop: do not claim cross-agent review is satisfied until a reviewer run exists and moderation is complete; in v0.5 do not use gated mode as a release or merge gate by itself. |
| `moderation-required` action on `blocked` | Moderate `moderation.md`, then rerun the same gate/check. |
| `needs-user` | STOP for the cross-agent claim: surface the P1/P2 `needs-user` moderation row to the user; do not claim cross-agent review is satisfied until the user confirms or the moderation is revised. |
| `satisfied` | Continue. |
| `satisfied-with-warning` | Continue only after inspecting `warnings`; carry ordinary limitations into the checkpoint, but surface all-rejected moderation warnings as review-quality flags. |
| `not-enforced` | Continue; report that policy is advisory/manual, not a gated pass. |
| `not-required` | Continue; report no recommendation signal fired. |
| `off` | Continue; report that cross-review is disabled. |

In auto flow execution, the agent may run:

<!-- WINDOWS V0.5: cross-review is single-user Windows support; macOS/Linux reviewer execution is future cross-platform work. -->
<!-- PLATFORM BRANCH: On Windows, run this command as written. On macOS/Linux, either add --experimental-posix and carry the smoke-untested limitation, or run --advice --json only and report that reviewer execution was skipped because POSIX smoke is open. -->

```bash
steadyspec cross-review --change <change-id-or-path> --mode review --include-diff --run-if-needed --json
```

If this starts a reviewer and returns `status: ran-reviewer-moderation-required`,
moderate the generated `moderation.md` before re-running `--gate` or
`--check-latest` with the same reviewer/mode/include-diff/packet-only scope. Do not treat
raw reviewer output as durable truth until moderation is complete.
Keep the trace intact: preserve which auxiliary agent finding ID produced each
accepted, carried-forward, rejected, or `needs-user` direction, and link the
specific `cross-agent/<timestamp>-<reviewer>-<mode>/` artifact path in the trust
checkpoint when verification claims cross-agent review.
Do not reuse the `--check-latest` exit-code table for `--run-if-needed`.
For `--run-if-needed --json`, drive flow control from JSON `status` and `action`:
`already-satisfied` means no run was needed, `already-satisfied-with-warning`
means carry warnings, `ran-reviewer-moderation-required` means moderate the new
run, and exit `3` means the attempted reviewer output was unusable rather than
an automatic retry signal.

### Gate 3: responsibility review

Review the decision ledger and risk routing:

- Every meaningful decision has owner, risk level, risk basis, reversibility, proof signal, override path, alternatives, and status.
- Hard high-risk triggers from `ARTIFACT_CONTRACT.md` are not downgraded by
  Agent judgment and remain must-read.
- A high-risk trigger may remain Agent-owned when ready Delegated Decisions
  explicitly cover reversible work. `high` alone is not a pending user decision.
- Any low-risk classification that should be medium/high, or Agent ownership
  that crosses the delegation/authority boundary, is a misclassification.
- Actual user/shared decisions are confirmed or listed as pending; mechanical
  classification repair remains Agent-owned.

### Gate 4: debt and fallback visibility

Check that accepted debt, fallback, uncertainty, and reduced confidence remain visible in evidence, attention report, and the recommended next action.

### Gate 5: next safest action

Recommend exactly one of:

- `continue` - more apply slices remain and no blocker prevents safe continuation
- `archive` - intent, evidence, ownership, and debt visibility are sufficient for archive-flow
- `handoff` - state is clear enough for a successor but not ready to archive
- `re-open-intent` - implementation changed the target and proposal must be updated or replaced
- `stop` - blocker or unresolved user-owned high-risk decision prevents progress

## Output artifact

Write or update `<substrate>/changes/<change-id>/trust-checkpoint.md` when the substrate is file-based.
Failure to write the exact code-owned checkpoint path blocks `verified`.

Minimum shape:

```markdown
## Trust Checkpoint

| Field | Value |
|-------|-------|
| Change | <change id> |
| Intent Match | pass|gap|blocked |
| Grounding Match | pass|gap|blocked |
| Delegation Review | pass|misclassified|blocked |
| Evidence Credibility | pass|gap|blocked |
| Technical Assurance | pass|gap|blocked |
| Risk Routing Review | pass|misclassified|blocked |
| Debt/Fallback Visibility | pass|gap|blocked |
| Recommended Next | continue|archive|handoff|re-open-intent|stop |
```

Also persist exactly one `## Grounding Outcome` Field/Value table containing
repository-fact question/rescue counts, major structural reset count, outcome
evidence, and claim boundary. `archive` requires Grounding Match `pass` in addition to the existing
trust dimensions.

Also include:

- must-read decisions
- evidence gaps
- risk misclassifications
- pending user decisions
- next safest action rationale

After writing on every substrate, rerun `steadyspec delegation-check --change
<repo-relative-change-path> --phase verify --json` and require its Change, seven
trust dimensions, and Recommended Next to equal the intended checkpoint. A
mismatch blocks `verified`. In docs mode also run `steadyspec check
<change-id-or-path> --phase verify --substrate docs`; fail or unavailable is
blocked rather than a verified result.

## Handoff snapshot

If the recommended next action is `handoff`, or the user asked for handoff/status, write a handoff snapshot with:

- change id and location
- current intent
- boundary and non-goals
- ledger summary
- pending high-risk decisions
- proof signals passed/failed/missing
- drift events
- accepted debt and fallback
- next safest action

## Report

The verb's report contains:

- **Change id** and substrate location
- **Trust checkpoint result** (intent / evidence / risk routing / debt visibility / recommended next)
- **Docs check** (`steadyspec check --phase verify`) result when substrate is docs mode
- **Cross-review check** result when cross-agent artifacts or claims are present
- **Attention report** (must-read first, needs-glance second, collapsed ledger count last)
- **Evidence gaps** and proof claims that are too broad
- **Capability lane credibility** (mainline support / parked directions / qualitative evidence limits, when applicable)
- **Pending user-owned decisions**
- **Continuation routing** (`attentionRequired`, `continuationOwner`, and one
  exact recommended next action; Agent-owned recovery auto-continues)
- **Handoff snapshot path** if generated

## Failure modes (consult while running)

- **FM-verify-becomes-archive:** verify-flow must not write archive.md or move the change.
- **FM-test-equals-truth:** a passing check does not prove broader intent unless the proof signal covers that intent.
- **FM-authority-equals-truth:** a human-owned decision proves who was
  authorized to decide, not that the decision was factually or technically
  correct. Keep both authority and evidence checks.
- **FM-risk-rubberstamp:** do not accept low-risk classification for a hard
  high-risk trigger, but do not convert risk visibility into fake human
  ownership when ready delegation covers reversible technical work.
- **FM-clean-handoff:** handoff must preserve debt, fallback, drift, and pending decisions instead of making the state look cleaner than it is.
- **FM-mainline-unsupported:** a mainline decision is not credible just because work happened nearby. The evidence must name and support the actual claim, with limits.
- **FM-grounding-packet-as-delivery:** complete grounding/reconciliation files
  or an honest drift history do not establish that the first direction used the
  right seam. Grounding Match follows outcome/state evidence, not packet size.
