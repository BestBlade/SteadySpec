# Phases

Use this as the phase index. Individual skills keep the local loop.

Every skill must name its own local failure modes. A skill that only says how to succeed is an amplifier; a skill that names how it misfires has a feedback branch.

Before adding a new gate or constraint, answer:

- Does this reduce agent drift, or create form-filling inertia?
- Can the constraint move closer to the action it limits?
- Does this layer have more than one instance?
- Is this gate an evidence obligation, or a ritual check?

When re-entering unknown work, start at `steadyspec-workflow`.
When governance level is unknown, start at `steadyspec-adopt`.

## Runtime Modes

Runtime mode must be declared when it changes conclusion credibility or role isolation. Today this applies to `steadyspec-debate`: record whether it ran as `mode-1-local-dual-role`, `mode-2-pseudo-cross-debate`, or used external `mode-3-true-cross-debate` findings. Record the isolation limit when the mode is local or same-model.

For other primitives, subagents are execution aids, not proof. Use them only for breadth, parallel reading, or parallel sidecar review when the runtime and user/project allow it; do not treat same-model subagent output as independent validation unless the skill declares a debate mode.

## Artifact Conventions

- Plain docs: `docs/changes/<id>/{intent,evidence,review,doc-sync}.md`.
- OpenSpec substrate: `openspec/changes/<id>/{proposal,tasks}.md` plus `.agent/{evidence,review,doc-sync}.md` when no project-local names exist.
- Issue tracker: issue body sections `## Intent`, `## Evidence`, `## Review`, and `## Doc Sync`.
- v0.3 responsibility artifacts may live inside proposal/evidence/review/archive or as siblings: decision ledger, attention report, `trust-checkpoint.md`, `handoff-snapshot.md`, and re-slice events.
- Level 2-3 grounding artifacts live with the active change: `grounding.md`,
  machine-produced `grounding-lock.json`, and proposal `## Grounding Readiness`.
  Grounding is a readiness relation inside propose/apply/verify, not a sixth verb.
- Level 2-3 apply also uses machine-produced `grounding-state.json`, a
  one-slice `grounding-slice-plan.json`, and `evidence.md#grounding-reconciliation`.
  Prepare the checkpoint before consequential edits, start exactly one slice,
  then reconcile it before another slice may start. `re-ground-required` is a
  blocking state, not a documentation result that permits continuation. A
  later evidence rewrite must preserve the fingerprinted reconciliation rows.

## Artifact State

- For governed work select one change id before routing. Light work can use the
  request or existing issue directly; missing phase records do not trigger escalation.
- A record exists only when the file or issue section is non-empty and carries its minimum payload:
  - intent: problem, boundary, non-goals or assumptions, evidence expectation, stop condition
  - evidence: proof signal, result, coverage limit, and fallback/debt if any
  - review: pass/blocker/debt/doc-sync finding against intent
  - doc-sync: docs changed, or no-op reason
  - trust checkpoint: intent match, Grounding Match, delegation review, evidence
    credibility, Technical Assurance, risk routing review, debt/fallback
    visibility, recommended next action, and the Grounding Outcome
    cost/correction observations
  - handoff snapshot: current intent, active change path, ledger summary, pending high-risk decisions, proof status, drift, debt/fallback, next safest action
- If intent changes after evidence or review exists, downstream evidence/review/doc-sync records are stale until refreshed. Do not route past a stale record.

## Route

- `steadyspec-adopt`: choose governance strength and substrate.
- `steadyspec-workflow`: decide the next phase from existing artifacts and risk.

## Before Proposal

- `steadyspec-explore`: clarify intent.
- `steadyspec-context-archaeology`: recover confirmed history and unknown context.
- `steadyspec-context-archaeology`: for full-governed work, also recover the
  candidate responsibility, strongest competing responsibility, decisive
  repository probe, and consequential consumer/provider relations used by
  `grounding.md`.
- `steadyspec-grill`: harden the decision tree.
- `steadyspec-debate`: compare competing directions.
- `steadyspec-propose/references/governed-proposal-path.md`: high-risk proposal path.

## Change Record

- `steadyspec-propose`: write intent and stop conditions; for Level 2-3, prepare
  and bind grounded readiness before proposed means become ready.
- `steadyspec-apply`: checkpoint, start, implement, prove, and reconcile one
  grounded schema-v2 slice plan, including reuse/repair/extend/replace/new,
  before the next consequential edit.
- `steadyspec-verify`: run a trust checkpoint before archive, handoff, or risky
  continuation. For Level 2-3, run exact verify-phase grounding readback and keep
  Grounding Match separate from intent and evidence. Green behavior cannot
  override an unresolved path/owner/compatibility mismatch. Historical question,
  rescue, and reset counts constrain prevention claims, not current readiness.
- `steadyspec-review-against-intent`: check implementation against intent.
- `steadyspec-doc-sync`: write implemented truth back to durable records.
- `steadyspec-archive`: close after truth is durable and every trust gate,
  including Grounding Match and Technical Assurance, passes; preserve grounding corrections without
  turning packet completeness into delivery value or causal proof.

## Scale

- `steadyspec-human-decision-record`: record human-owned value/risk decisions.
- `steadyspec-strategy-rollup`: summarize repeated local signals for human
  review; treat repository-fact question/rescue and structural-reset counts as
  signals only.
