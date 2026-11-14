---
name: steadyspec-archive-flow
description: SteadySpec archive verb. Close a change with no silent close - runs review-against-intent, doc-sync auto-scan, confirmed_by gate, completeness, durable truth gates, and rollup-trigger check, all gating the actual archive write. Triggers on `/steadyspec:archive <change-id>` and on user phrases like "close this change", "archive 099", "wrap up the change". The change-id is the substrate's id for the change to archive.
---

# archive-flow

For Level 0-1, close the requested completed work in its existing carrier after
reviewing the intended use via `steadyspec-review-against-intent` and syncing
relevant documentation. Reuse prior authorization.
Ordinary completion needs no new archive packet or trust checkpoint. Continue
below only for a governed change that adopted this archive procedure.


One of SteadySpec's five outward verbs: explore -> propose -> apply -> verify -> archive. This skill is an orchestration of primitives, not a primitive itself. It describes *what to do at this phase*; the agent loads primitive skills (whose own descriptions filter selection) as the orchestration progresses.

## When this verb runs

- User invokes `/steadyspec:archive <change-id>` — primary path.
- User invokes `/steadyspec:archive` without id — ask for the id.
- User says "close this change", "wrap up", "archive 099", or equivalent.
- User just finished `apply-flow` with all slices passed — apply-flow's hand-off lands here.

## Inputs to gather

1. The change directory (`<substrate>/changes/<change-id>/`) and all artifacts in it: proposal.md, evidence.md, decision ledger, attention report, any trust checkpoint, handoff snapshot, debt / fallback / finding records, and any human-decision-records linked to this change.
2. `git diff` between the change's start state and current HEAD — list of changed source files.
3. Substrate convention for archive location (e.g. OpenSpec moves to `openspec/changes/archive/<change-id>/`).
4. Public docs or section anchors cited by the proposed archive.
5. Any v0.4 capability-lane artifacts: direction map, selection findings, evidence contract, trust checkpoint notes about mainline credibility, parked directions, rejected directions, and qualitative evidence source labels.
6. Any cross-agent review artifacts or claims under `cross-agent/`.
7. For Level 2-3, Grounding Match, repository-fact question/rescue counts,
   major structural reset count, outcome evidence, claim boundary,
   and the verify-phase grounding check result.

## Gates (must pass in order; any STOP halts archive write)

Before closure or the five ordinary gates, enforce the delegation/trust pre-gate
for every substrate, not only docs mode:

1. Read the structured Delegation Boundary from `proposal.md`; do not infer it
   from a monolithic intent string. It must be `ready`, have a concrete
   Authorized Outcome, and contain no unresolved or structurally unbound
   challenge.
2. Every resolved challenge authority reference must use a portable
   change-relative `path.md#markdown-anchor`; read back the target file and
   heading inside the active change. Docs mode additionally enforces this
   existence check deterministically.
3. Read `trust-checkpoint.md`. Intent Match, Grounding Match, Delegation Review,
   Evidence Credibility, Technical Assurance, Risk Routing Review, and
   Debt/Fallback Visibility must all be
   `pass`, and Recommended Next must be `archive`. A missing checkpoint, any
   `gap`/`blocked`/`misclassified` gate, or any other recommendation STOPs
   archive and routes back to `steadyspec-verify-flow`.

This gate applies to OpenSpec, docs, `.meta`, and custom substrates. The later
docs checker is defense in depth, not the only enforcement point. A structurally
valid reference does not authenticate its author or prove the decision wise.

Run `steadyspec delegation-check --change <repo-relative-change-path> --phase archive --json` before rendering or moving archive truth. A non-zero result
stops archive. The archive transaction binds the directly read proposal/trust
fingerprint and rechecks it on commit and recovery.
For Level 2-3 this readback includes `steadyspec grounding check --phase verify`;
an active/re-ground-required state or Grounding Match other than `pass` stops
archive even when behavior tests and Intent Match are green. Non-zero question/
rescue/reset counts remain visible telemetry and narrow the claim boundary; they
do not permanently block a freshly proven CLEAN candidate.

Before the five ordinary archive gates, archive-flow applies the optional v0.6
closure pre-gate. This is still the `archive` verb; `closure` remains a
deterministic support command under `verify`, not a sixth governed verb.

### Gate 0: optional v0.6 closure pre-gate

1. If `.steadyspec/closure.json` does not exist, record `closure: not opted in`
   and continue the ordinary archive lifecycle unchanged.
2. If the config exists, run:

   ```text
   steadyspec closure --change <change-id-or-path> --check --json
   ```

3. Continue to Gate 1 only when the current status is `candidate-ready` for the
   current candidate and evidence bundle. This is bounded machine readiness;
   it only permits the existing human-owned trust and archive gates to run. It
   is not acceptance, correctness, truth, merge authority, release authority,
   or permission to auto-archive.
4. For `stale`, `critic-required`, `builder-required`, `proofs-required`,
   `evaluator-required`, `candidate-invalidated`, `needs-user`,
   `blocked-by-environment`, `non-convergent`, an invalid/missing state, or any
   non-zero/ambiguous check result: STOP before writing or moving archive
   truth. Report `state`, `action`, `attentionRequired`, fingerprints, and
   residual unknowns. When `attentionRequired=false`, automatically route back
   to `steadyspec-verify-flow`; in particular, let verify run the exact
   Candidate restore/reset action. Ask the user only when the machine result
   identifies a real authority, irreversible-risk, or unsafe-byte boundary.

Archive never launches or repairs the closure candidate itself. That separation
keeps archive deterministic about durable truth while verify owns the bounded
Critic/Builder/proof/Evaluator progression.

archive-flow then runs five ordinary gates. Each gate has a real check, not a
polite suggestion. If any gate fails, the verb reports the failure and does not
write the archive.

### Gate 1: review-against-intent

The situation calls for `steadyspec-review-against-intent` — surface this; let the agent reach for it based on its description. Review classifies findings as pass / blocker / accepted-debt / doc-sync-required.

- If any blocker: STOP. Report blocker. User must address before re-running archive.
- Also review responsibility drift: any low-risk agent-owned decision that should have been user-owned or medium/high risk is a blocker unless the user accepts and records the ownership correction.

### Gate 2: doc-sync auto-scan

Run a 3-layer scan to identify candidate docs that may need updates:

- **Layer 1**: `git diff` between change-start and HEAD → list of changed source files.
- **Layer 2a**: For each changed source file, grep the project for markdown link references to the file path → candidate docs.
- **Layer 3**: Always-check convention list: README.md, CHANGELOG.md, docs/**/*.md, openspec/specs/**/*.md (if openspec substrate).

Classify each candidate doc with confidence: `must-update` (direct link or strong identifier match) / `should-check` (mentions identifier, weaker signal) / `unlikely` (convention only, no signal).

- For each `must-update` not yet updated in this change's commits: STOP archive
  and automatically route the Agent to doc-sync/apply; do not ask the user to
  perform the edit.
- For each `should-check`: inspect the source and document. Resolve repository
  facts as Agent work; request attention only when the remaining question is a
  product/domain/authority judgment.
- The situation calls for `steadyspec-doc-sync` — use it for the resolved
  must-update and should-check list.

If `--thorough` flag is passed, additionally run Layer 2b (parse changed source files for declarations and grep each as identifier reference). Default mode skips Layer 2b for performance (target: <5s on 100k-LOC project; if first-dogfood reveals >10s, escalate to v0.3 budget design).

### Gate 3: confirmed_by gate (human-decision)

List all human-decision-record files linked by this change. For file substrates, grep `confirmed_by:`. If any required record lacks `confirmed_by: <human>`: STOP. Ask the user to confirm before continuing.

### Gate 4: completeness check (no partial-archive)

archive-flow always writes a complete archive. Verify the archive.md fields can be filled from real artifacts: final decisions, preserved rejected alternatives, accepted debt + follow-up, fallback (if any), human-decision-record links, drift events from evidence, strategy-rollup link (if rollup ran). If any required field has no source: STOP. Report missing source. (Partial archives — specs-only or skeleton entries — are NOT created by archive-flow. If a user wants to preserve specs without a full archive, they manually move files and skip archive-flow.)

For v0.4 capability-lane changes, completeness also requires preserving promoted, parked, and rejected directions separately. If a default path mattered, archive.md must include or link a `## Mainline Decision` section with support, coverage limits, fallback or reopen triggers, and owner for any high-risk direction call.

### Gate 5: durable truth gates

Before writing archive.md:

1. Verify that citations to document sections resolve to real headings or anchors. Missing anchors are STOP, not prose cleanup.
2. Check whether the archive converts fallback, accepted debt, unverified
   manual checks, packet completeness, or honest drift
   history into proof. If yes, STOP and rewrite the claim. Preserve corrections
   and rescue/reset observations as telemetry, not design correctness, causal
   prevention, delivery value, or general effectiveness.
3. Surface cross-change doc staleness candidates as strategy-rollup input. Do not auto-edit docs and do not block archive by default unless a must-update doc from Gate 2 is unresolved.
4. Treat structural rot findings only as external proof input. Do not invent linter, complexity, or architecture metrics inside archive-flow.
5. Treat the v0.5 cross-review lane as single-user Windows support; on macOS/Linux, carry missing POSIX smoke evidence as a future cross-platform limitation instead of claiming reviewer execution support. Two-agent consensus requires auxiliary findings, primary moderation, and same-peer final convergence for rejected or downgraded P1/P2 findings; it does not require third-party arbitration.
   - Resolve the opposite peer by host: Codex uses Claude; Claude uses Codex with `--experimental-codex`. Preserve that reviewer across run and check-latest; same-host output is only a second pass.
   - **WINDOWS V0.5:** If `.steadyspec/cross-review.json` has `mode: advisory`, run `steadyspec cross-review --change <change-id-or-path> --mode review --include-diff --advice --json` and surface any `recommended: true` result before archive readiness is claimed; advisory mode is non-blocking, so the primary agent decides whether to run or carry the recommendation as a limitation.
   - **WINDOWS V0.5 / POSIX UNTESTED / CALIBRATION REQUIRED:** If the config has `mode: gated`, run `steadyspec cross-review --change <change-id-or-path> --mode review --include-diff --gate --json`. Gated mode is a v0.5 mechanism demo for a single operator; multi-user defaults are outside v0.5.
   - Interpret gate JSON by status:
     | status | Archive action |
     |--------|----------------|
      | `blocked` | WARN / claim-stop: the archive cannot claim cross-agent review readiness until the recommended review has a successful moderated run; in v0.5 do not use gated mode as a release or merge gate by itself. |
     | `moderation-required` action on `blocked` | Moderate `moderation.md`, then rerun the same gate/check. |
      | `needs-user` | STOP for the cross-agent claim: surface the P1/P2 `needs-user` moderation row to the user; do not claim cross-agent review readiness until the user confirms or the moderation is revised. |
     | `satisfied` | Continue. |
     | `satisfied-with-warning` | Continue only after inspecting `warnings`; carry ordinary limitations into the archive, but surface all-rejected moderation warnings as review-quality flags before claiming readiness. |
     | `not-enforced` | Continue; report that policy is advisory/manual, not a gated pass. |
     | `not-required` | Continue; report no recommendation signal fired. |
     | `off` | Continue; report that cross-review is disabled. |
   - **WINDOWS V0.5 / PLATFORM BRANCH:** In auto flow execution on Windows, `steadyspec cross-review --change <change-id-or-path> --mode review --include-diff --run-if-needed --json` may start the reviewer, but the primary agent must moderate `moderation.md` before archive can continue. On macOS/Linux, either add `--experimental-posix` and carry the smoke-untested limitation, or run `--advice --json` only and report that reviewer execution was skipped because POSIX smoke is open. Interpret `--run-if-needed --json` by `status`/`action` (`already-satisfied`, `already-satisfied-with-warning`, `ran-reviewer-moderation-required`); do not reuse the `--check-latest` exit-code table for it. Gated mode blocks all-rejected moderation tables instead of treating them as satisfied-with-warning.
   - **WINDOWS V0.5:** For packet-only review evidence, spot-check or recompute the manifest SHA-256 hash for any design/evidence artifact that carries an archive/readiness claim; packet-only reviewers cannot independently verify those hashes.
   - **TRACE REQUIRED:** When archive claims cross-agent review, link the specific `cross-agent/<timestamp>-<reviewer>-<mode>/` run and preserve which auxiliary finding IDs were accepted, carried forward, rejected, or routed to `needs-user`.
6. **WINDOWS V0.5:** If the archive would claim external or cross-agent implementation review, run `steadyspec cross-review --change <change-id-or-path> --mode review --include-diff --check-latest --json` with the same reviewer/mode/include-diff/packet-only scope as the claim. Exit `0` is pass, exit `1` is pass-with-warning, and exits `2`/`3`/`4` are STOP for that claim. Missing, stale, skipped, failed, unstructured, or unmoderated cross-agent runs are not evidence. Inspect JSON `warnings` for exit `1`; ordinary advisory context-boundary warnings may be carried as limitations, but all-rejected moderation warnings are review-quality flags to surface before claiming archive readiness.

## Rollup trigger check (after gates pass, before write)

Read the last 10 archived changes' debt / fallback / finding fields. If 3 or more mention the same module or keyword, the situation calls for `steadyspec-strategy-rollup` — surface this; let the agent reach for rollup based on its description. A standing auto preference may authorize it; otherwise keep the signal visible without manufacturing another archive prerequisite. Record any output digest as a sibling artifact and reference it from archive.md.

## Archive write

Ask once for the human-owned finalization decision: confirm archive or cancel.
This is acceptance/authority, not a mode prompt and not a request to redo the
mechanical gates.

On confirm:

1. Write `<substrate>/changes/<change-id>/archive.md` (or substrate's equivalent) with the complete fields verified in Gate 4, the durable truth results from Gate 5, promoted/parked/rejected directions when capability lane exists, and rollup link if any.
2. If the substrate is docs mode and `steadyspec check` is available, run `steadyspec check <change-id-or-path> --phase archive --substrate docs` after writing `archive.md` and before moving/closing the change. If it fails, leave the change active, report the checker errors, and do not archive.
3. Move the change directory to the substrate's archive location (e.g. `openspec/changes/archive/<change-id>/` for OpenSpec).
4. Only after the move transaction reports terminal archived state, run
   `steadyspec candidate finalize-change --change
   <original-repo-relative-change-path> --json`. This removes only committed or
   already-restored Candidate snapshots. If cleanup fails, the archive remains
   archived; recovery is Agent-owned and must not repeat the archive transaction
   or ask the human to inspect code.

On cancel: do not write or move. Preserve gate outputs for resumed archive-flow invocation.

## Read budget

Aggregate read across all reads in this verb invocation should stay under approximately 10,000 tokens unless the agent explicitly needs more. Doc-sync Layer 2 is the largest variable; the <5s default-mode budget is the practical cap.

## Report

The verb's report contains:

- **Change id** and final archive location
- **Gate results**: review status / doc-sync touched-docs list / confirmed_by status / completeness verified / durable truth verified
- **Docs check** (`steadyspec check --phase archive`) result when substrate is docs mode
- **Cross-review check** result when cross-agent artifacts or claims are present
- **Attention report**: must-read ownership or risk items preserved in the final record
- **Rollup**: triggered? digest path if yes
- **Drift events** carried from evidence.md (summary)
- **Final decisions** + accepted debt + fallback + follow-up triggers
- **Capability lane preservation** (promoted / parked / rejected / mainline decision, when applicable)
- **Recommended next** — typically "the next active change can begin"; or specific suggestion if rollup digest recommended a strategic action

## Failure modes (consult while running)

- **FM-archive-bypasses-delegation:** a non-docs substrate or disabled closure
  lane does not permit archive to skip Delegation Boundary plus Trust Checkpoint.
- **FM-prose-hides-decisions:** human-owned decisions, accepted debt, fallback, and strategy signals must be named items in archive.md, not buried in narrative paragraphs that read smoothly but hide responsibility.
- **FM-must-update-doc-skipped:** a `must-update` doc found in Gate 2 but unchecked is a Gate 2 STOP, not a "should-check" downgrade. Confidence levels are not negotiable to keep momentum.
- **FM-fallback-as-evidence:** a fallback path is residual risk, not evidence that intent was met. Same FM as apply-flow; restated here because archive is the last gate.
- **FM-anchor-fiction:** archive citations must not point to headings or anchors that do not exist.
- **FM-risk-misclassification:** archive must not close when a hard high-risk trigger was treated as low-risk agent-owned work.
- **FM-parked-directions-erased:** archive must preserve parked alternatives and reopen triggers instead of rewriting the winning mainline as if no serious alternatives existed.
- **FM-grounding-packet-as-value:** archive must not turn Grounding Contract
  completeness or well-documented corrections into
  evidence that the original direction was grounded or the product effective.
