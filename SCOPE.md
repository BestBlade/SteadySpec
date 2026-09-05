# SteadySpec Scope and Boundaries

SteadySpec governs delegation of consequential software work under retained
external human accountability. It aims to support purpose fidelity, challenge
without usurpation, capability realization, evidence-bounded claims, and
attention-scalable human decisions. It does not create or discharge
responsibility and does not assume the person is technically superior.

The current software reference architecture applies [METHOD.md](METHOD.md)
through five normative, compatibility-protected outward verbs (`explore` /
`propose` / `apply` / `verify` / `archive`). v0.7 adds an optional,
experimental assurance protocol beneath verification, handoff, and truthful
finalization. Purpose, stable principles, current architecture, and evolution
rules are separated in [PRODUCT.md](PRODUCT.md).

## Product continuity and host-goal boundary

A host agent's goal/task/plan facility may sequence multiple SteadySpec changes
toward a longer objective. SteadySpec retains each change's own intent and
evidence records, handoff truth, and prior decisions, and aggregates
cross-change strategy signals. It does not define goal-to-change lineage or
completion semantics; does not own, authenticate, or guarantee the host goal
state; and does not claim that multiple changes produce an unbiased result.

Changing the stable core or current reference architecture is a human-owned,
versioned product decision under [PRODUCT.md](PRODUCT.md). It requires a
coverage map, compatibility/migration treatment, evidence boundary, and public
history. Validators make declared changes visible; they cannot authenticate
approval, informed understanding, or legal accountability.

## Product effectiveness boundary

SteadySpec has not shown causal improvement over a strong Agent baseline. The
current implementation, conformance, and dogfood evidence is primarily bounded
to declared single-operator software environments. Team use, non-software work,
and materially different authority models remain unvalidated transfers.

The future whole-product experiment design candidate is recorded in
[docs/experiments/whole-product-pilot.md](docs/experiments/whole-product-pilot.md).
It is not yet pre-registered. Repository validators, assurance conformance, and
cross-agent agreement do not answer that experiment.

## v0.7 assurance protocol boundary

The protocol is domain-neutral vocabulary and deterministic trace behavior, not
evidence that it is useful in every domain. It binds exact target, candidate,
evidence, assessment, invalidation, invocation, and declared-decision records.
Its strongest state is `ready-for-human`, never acceptance or external action
authority.

v0.7 evidence covers the reference process and reusable black-box conformance
cases, including a deliberately bad implementation. It does not cover causal
reduction of drift, human burden, or recovery cost; external adoption; actor
authentication; remote attestation; newest-snapshot rollback protection; team
coordination; or semantic truth. Existing Codex/Claude workflows and the v0.6
closure engine are not claimed to be conformant thin adapters.

The protocol can be evaluated without installing the five verbs because its
conformance boundary is intentionally smaller than SteadySpec product
conformance. Ordinary users may adopt the current software lifecycle without using the
protocol. Neither independence statement makes the protocol a replacement
product.

## v0.9 source-release distribution boundary

`0.9.1` is distributed as a GitHub source release and is blocked from npm
publication by `package.json`. Users install a locally built
tarball from a trusted commit. Local validation, CI, and ordinary dogfood are
bounded evidence. RED -> GREEN -> CLEAN and candidate invalidation are apply
semantics and also constrain optional mechanisms that request another edit turn.
Grounding may bind structure, cross-review/Critic may report findings, closure
may perform one bounded repair, and assurance may invalidate claims; none may
continue an invalidated candidate. Baseline restoration may reuse an unchanged
target and grounding binding. Apply and Closure share ignored local recovery
state under `.steadyspec/runtime/candidate-recovery/`: it captures exact bytes
or absence only for declared implementation paths, rejects index or out-of-bound
drift, and restores only when current bytes still match the bound baseline or
invalidated observation. Safe restoration and a fresh technical strategy remain
Agent-owned; machine reports use `attentionRequired` and `continuationOwner` so
Candidate failure does not become Goal cancellation. This is a continuation
directive to the host Agent, not a claim that SteadySpec owns or authenticates
the host's goal state.

The 0.9.1 correction keeps committed snapshots through
verify and removes them only after terminal archive. An explicit direction
rejection may restore every slice before re-propose. Level 2-3 slice plans bind
`reuse|repair|extend|replace|new`; `new`/`replace` require source-backed reasons.
Technical Assurance requires the real entry point plus an observed rejection
of a plausible wrong shortcut. These mechanisms reduce patch-forward and proof
theater opportunities; they still do not prove semantic correctness or causal
reduction in human attention.

This is mechanism-level sufficiency only for the declared-path, single-operator,
file-workspace boundary. It does not roll back external effects, authenticate a
host goal, guarantee worktree isolation, prove semantic correctness, or show
causal reduction of accretion or human attention. Historical release evidence
remains under `release-evidence/`.

## v0.6 closure product boundary

The v0.6 closure lane is an optional product/runtime extension beneath
`verify`; it does not rewrite the portable method in [METHOD.md](METHOD.md) and
it is not a sixth governed verb. Within the Windows single-user boundary, it
binds a fresh Critic, bounded Builder, operator-configured proof, and fresh
Evaluator to candidate and evidence fingerprints. Declared repairs may continue
after diagnosis within the retained recovery scope. Failed proof and Evaluator
`fix-required` do not alone invalidate a direction. Candidate binding drift or
undeclared/protected changes still prevent adoption; unfinished proof/findings
prevent readiness. This optional engine does not impose its records on light work.

The automated lane cannot own or change scope, narrow requirements, redefine a
public surface, security/permission or data/migration semantics, select proof
policy, dispose of debt, accept risk, merge, archive, or publish. Those authority
decisions surface to the human unchanged. Mechanical recovery and environment
work remain Agent-owned unless an irreversible effect, missing authority, or
unsafe indistinguishable byte boundary sets `attentionRequired=true`.
`candidate-ready` means bounded machine readiness for the observed candidate
and evidence bundle; it is not human acceptance or multi-agent truth.

Closure does not promise a Builder OS sandbox, general side-effect isolation,
complete proof-process isolation, correctness about unprovided reality, POSIX
reviewer execution, multi-author coordination, or release authority. v0.6.1
adds source portability and CI contracts without expanding those authorities.

## Historical Agent capability bands

SteadySpec relies on Agents reading SKILL descriptions, matching them to user
intent, loading the right skill, and following constraints. The bands below are
historical targeting notes last revised 2026-07-22, not current support claims
or guarantees. A model/runtime/task combination is verified only when release
evidence names that exact combination and observation.

| Tier | Agents | Status |
|------|--------|--------|
| **Tier 1** | Historical examples: Claude Opus 4.x; GPT-5-class | Expected strong-fit band, unverified for a current release unless exact model/runtime/task evidence is linked. Do not infer support from the model name. |
| **Tier 2** | Historical examples: **DeepSeek-V4-Pro**, Claude Sonnet 4.5, GPT-4o-class | Historical optimization band. One bounded DeepSeek-V4-Pro flow-to-primitive spike is recorded in [EVIDENCE.md](EVIDENCE.md); this is not reliable-adherence evidence for every task or the other examples. |
| **Tier 3** | Claude Sonnet < 4.5; Claude Haiku; GPT-3.5 and below; local models under 30B; any model with limited tool-use reliability | **Not promised.** SteadySpec may load skills, but auto-triggering, MUST-step adherence, and failure-mode self-checks are not reliable. Use with explicit user guidance per turn or consider a different methodology. |

If no exact current observation applies, treat the combination as unverified
and use the Tier 3 operating caution.

## When to use which path

SteadySpec provides a spectrum, not a single workflow. Most of your time should be spent at the light end.

| Path | Use when | What you do |
|---|---|---|
| **Vibe mode** | Disposable experiments, quick questions, one-off scripts | No verbs. No records. Just work. |
| **Level 0–1** | Small maintained projects, routine bug fixes | Light task list + evidence per task. No full proposal/archive. |
| **Level 2-3** (full governed workflow) | Long-lived features, API changes, data model changes, anything you'll need to remember in 6 months | Full propose -> apply -> verify -> archive with drift gates. The heavy path. |
| **Level 4** | Repeated agent work on a mature system | Project-local protocol. Triggered by strategy-rollup signals, not used by default. |

The rule: start one level lighter than you think you need. Escalate only when drift actually appears. A config-file change does not need five verbs and every gate. Using the full workflow on trivial changes is the fastest way to stop using it on important ones.

## v0.3 responsibility boundary

v0.3 makes public interfaces, migrations, storage/data-loss risk, security or
permission boundaries, deletion/removal/narrowing, contradictions, broad
cross-layer changes, consequential re-slicing, and archive claims hard
high-risk triggers. They must be recorded and must-read; risk level alone does
not manufacture a new user decision. Work may remain Agent-owned when the ready
Delegated Decisions unambiguously cover it and it is reversible. Crossing the
Authorized Outcome or Hard Constraints, exercising undelegated acceptance/risk
authority, an irreversible external effect, or an unsafe indistinguishable-byte
boundary requires human attention.

Low-risk agent-owned decisions may be collapsed in reports, but they remain auditable in the decision ledger.

## v0.4 capability lane boundary

v0.4 adds an optional capability lane for work where early convergence is itself a risk. It may be used for direction forks, evidence-risk, mainline-risk, high-impact product or architecture choices, or explicit "wings" requests from the user. It should not trigger on typo fixes, routine cleanup, disposable experiments, pure status reports, local scratch notes, or simple metadata updates.

The lane lets the Agent expand directions, draft evidence contracts,
pressure-test mainline selection, and preserve parked or rejected alternatives.
It does not let the Agent choose outside the ready delegation. Public surface,
data, security, migration, irreversible deletion, and long-lived mainline
decisions are always must-read; explicitly delegated reversible choices may be
Agent-owned, while authority, hard constraints, irreversible risk, and final
acceptance remain human-owned.

## Single-developer assumption

The software skill pack is designed for **one author per change**. The
"human" referenced in skills (`steadyspec-human-decision-record`,
`steadyspec-strategy-rollup`, `verify-flow`, archive gates) means future-you or
a successor who needs to re-evaluate decisions without the original context.

What this means in practice:

- Records must stand alone. Do not assume the reader was present.
- No multi-owner workflows, no review assignment, no parallel-author conflict resolution.
- No team rituals (standups, sprint planning, cross-functional sign-off).
- The drift SteadySpec defends against is **time drift** (you forgetting why you decided X) and **succession drift** (a new owner inheriting unclear state), not **coordination drift** (multiple authors moving in different directions simultaneously).

Team usage is not forbidden, but is not validated and not designed for. If you adopt SteadySpec on a team, you carry the cost of adapting the future-self framing to multi-person contexts.

## What SteadySpec does NOT promise

To save users from misaligned expectations:

- **It does not auto-detect drift.** It provides verbs you invoke when you suspect drift; it does not run a background watcher.
- **It does not prevent agents from making mistakes.** It increases the chance an agent will pause at the right moment if you have called the right verb.
- **It relies on the agent to detect drift caused by the agent.** v0.3 adds a trust checkpoint and risk-routing review, but the same-agent limitation still exists. An external reviewer is recommended for high-risk work. The honest-tuning failure — where the same agent wrote a violation and the validator that missed it — illustrates this structural limitation.
- **It does not version your specs.** The substrate (OpenSpec, plain docs, issue tracker) is responsible for that. SteadySpec adds drift defense around the substrate. Docs mode has a SteadySpec structural checker; OpenSpec still owns its own schema and lifecycle.
- **It does not own the host agent's goal state.** Goal/task/plan facilities may sequence multiple changes, but SteadySpec currently defines no model-independent goal schema, fingerprint, or goal-to-change completion contract.
- **It does not replace tests.** Tests are one form of observable check. SteadySpec asks whether the right thing was built; tests verify whether the built thing works.
- **It does not enforce its own use.** You can install SteadySpec and never invoke a single verb. The package will not complain.
- **Its support commands are bounded, not new methodology verbs.** In addition
  to `init` and docs-mode `check`, the CLI exposes `assurance`, `cross-review`,
  `closure`, and `hooks`. There is no top-level `update`, project-level `uninstall`, or
  general `status`. `check` proves declared docs structure, not semantics;
  cross-review and closure retain their separate evidence limits. Upgrade by
  pinning and validating a new source revision, then previewing `init --force`.
  Use the manual cleanup checklist in [QUICKSTART.md](QUICKSTART.md).
- **Issue-tracker substrates remain experimental.** v0.4 adds native docs-mode structure; GitHub issues / Jira / Linear can be used as external records, but SteadySpec does not yet own their schema or lifecycle.
- **Tier 2 optimization is a moving target.** The method relies on agents following MUST-prefixed instructions and skill-description-based selection. Model behavior changes across versions; no API contract guarantees that a model which follows MUST-prefix today will do so after the next update. The Tier 2 designation describes the models SteadySpec was tested against at release time, not a permanent guarantee.
- **It does not guarantee correct primitive skill selection during multi-step verb-flow orchestration.** v0.3 adds more explicit flow contracts, but primitive selection still depends on agent reliability. If you observe wrong primitives being loaded during `propose-flow` / `apply-flow` / `verify-flow` / `archive-flow`, treat it as a routing failure and report.
- **Docs-mode structural checks are not semantic truth.** `steadyspec check` can reject missing anchors, missing evidence fields, invalid trust next action, and archive claims that convert fallback/debt into proof. It cannot prove the work is correct.
- **The capability lane is optional, not default ceremony.** If it appears on routine work, treat that as a workflow smell.
- **Same-model debate is not independent validation.** It structures scrutiny and records limits; use an external reviewer for high-risk claims when independence matters.
- **High-risk mainline decisions remain must-read.** The Agent may select an
  explicitly delegated reversible direction and record it, but cannot privately
  change Authorized Outcome/Hard Constraints, accept risk, or convert a
  high-impact option into final durable truth.
- **Qualitative evidence needs source and coverage labels.** User reports, same-agent review, manual observation, and external review are useful signals, but they do not have the same strength as deterministic checks.
- **`steadyspec-explore-flow` adopt signals are attention inputs, not automatic governance escalation.** LOC growth, change count growth, repeated module drift, or new structural class can raise attention, but they do not auto-change the project's governance level.

## SteadySpec's own self-governance

SteadySpec applies its own method to itself. The records of those self-applications live in `.meta/changes/` in the source repo. **`.meta/` is git-ignored and is not shipped to npm.** This means:

- The published package contains the *result* (verbs, primitives, methodology, recipes), not the *process record* of how it was built.
- Successors inheriting the source repo may not see `.meta/`. That is intentional. Read the public CHANGELOG.md and `git log` for the durable history.
- Treat `.meta/changes/` as SteadySpec's private substrate. **Do not adopt it as your project's substrate.** Use one of the substrates documented in the user-facing recipes.

## Deciding whether the software lifecycle fits your project

SteadySpec fits when **all** of these are true:

0. **You have experienced drift — not hypothetically.** You've shipped something and later discovered the agent changed what you didn't ask for, or the docs no longer match the code, or you approved too fast and regretted it. SteadySpec is a method for people who already know why they need it. If you haven't felt that cost yet, this will look like extra work for no reason. Bookmark it. Come back when you do.
1. Your agent is Tier 1 or Tier 2.
2. You are working alone or coordinating asynchronously without parallel authors.
3. You expect the work to live long enough that future-you (or a successor) will need the records.
4. You are willing to invoke the five verbs explicitly when the situation calls for them.

If any of those is false, the SteadySpec software lifecycle is not the right
fit. Use a lighter or different tool.

## Deciding whether assurance augmentation fits

Within a project that uses SteadySpec or another workflow, consider the v0.7
protocol candidate when an exact snapshot may cross agents, contexts,
interruptions, or days and a stale or fabricated readiness claim would be
materially costly. Do not use it merely to add ceremony to a short task. Until
comparative pilots exist, treat adoption as dogfood and measure its incremental
benefit and burden against the same workflow without assurance augmentation.
