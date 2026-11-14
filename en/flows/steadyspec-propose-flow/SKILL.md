---
name: steadyspec-propose-flow
description: SteadySpec propose verb. Writes a proposal artifact with hardened intent, decision ledger, risk routing, attention report, and traceability to prior changes. Auto-incorporates project history, current state, and prior decisions. Triggers on `/steadyspec:propose <intent>` and on user phrases like "let's write a proposal", "write the spec", "create the change", "let's commit to this plan". The intent is a short user-supplied string describing what the change is about; if no intent is given, asks the user to provide one.
---

# propose-flow

For ordinary work, use `steadyspec-propose` to plan around the intended user's
or next producer's actual task. Inspect relevant product/source yourself, choose
evidence for that task, and explain material workflow or capability tradeoffs in
the existing carrier, then finish. A proposal request alone
does not select Level 2-3. Use the rest of this flow only for an explicitly
selected governed change or a concrete risk requiring that coordination.


One of SteadySpec's five outward verbs: explore -> propose -> apply -> verify -> archive. This skill is an orchestration of primitives, not a primitive itself. It describes *what to do at this phase*; the agent loads primitive skills (whose own descriptions filter selection) as the orchestration progresses.

## When this verb runs

- User invokes `/steadyspec:propose <intent>` — primary path.
- User invokes `/steadyspec:propose` without intent — ask for intent first.
- User says "write the proposal", "write the spec", "create the change", "let's commit to this plan", or equivalent phrasing.
- User just finished a topical `explore-flow` and signals readiness — explore-flow's hand-off lands here.

## Inputs for the selected governed path

1. The intent string (the user's own words for what this change is about). It
   is source material, not yet proof that Authorized Outcome, Hard Constraints,
   assumptions, means, and delegated decisions have been distinguished.
2. The substrate (per `.steadyspec/substrate.json` or detection: openspec / docs/changes / new docs/changes).
3. The next change number for the substrate (NNN), and the slug derived from the intent.
4. Project history relevant to the intent: prior changes mentioning related code areas, modules, or keywords. Read substrate's archive index, not the full archive.
5. Existing responsibility records for related changes: decision ledger entries, accepted debt, fallback, and high-risk decisions that may constrain this proposal.
6. Use the governance level selected by `steadyspec-workflow` and classify its
   existing-system, greenfield, or non-code work class. Every Level 2-3 proposal
   runs Grounding; unclear history is only one optional part of that reading.

Once the substrate, change ID, code-derived base, and active root are known,
run `steadyspec delegation-path-check --change-id <id> --substrate
<openspec|docs|meta|custom> --change-root <active-root> [--change-base
<custom-base>] --json` before writing `context.md`, `grill.md`, debate output,
or `proposal.md`. Non-zero, identity drift, or any linked/junction component
blocks all proposal artifact writes. This is model-independent path readback at
check time, not protection from a hostile host or a post-check filesystem race.

## Grounding phase

After the path preflight and before a full-governed proposal can make proposed
means ready:

1. Inspect the smallest affected end-to-end source scope, not only the file
   named in the request. For a truly contained change, record
   `single-file-contained: <source-backed reason>`.
2. Create the compact Grounding Contract v3 with repository-relative source
   locators and raw SHA-256 digests. Source count, prose length, and exact
   technical vocabulary are not quality signals.
3. Name the candidate responsibility and its strongest source-backed
   competitor. Run a repository probe capable of moving that choice and record
   `retained`, `revised`, or `rejected`.
4. Record each consequential dependency with separate `Consumer` and
   `Provider` fields plus source IDs. Inspect compatibility and existing seams
   when consequential, without manufacturing universal matrices or ledgers.
5. If a consequential repository fact is unresolved, continue investigating
   or record `blocked`; do not ask the human to supply it and do not implement.
6. Escalate only a source-irreducible `product`, `domain`, `risk`, or
   `authority` decision. Record what was searched and why source cannot decide.
   Keep readiness blocked and ask one consolidated question with evidence,
   recommendation, and impact.
7. Run exactly `steadyspec grounding prepare --change
   <repo-relative-change-path> --phase proposal --json`. Non-zero blocks ready
   status. Bind its fingerprint and zero unresolved count into proposal
   `## Grounding Readiness`.

The checker establishes declared structure, source resolution/freshness, and
binding. It does not establish semantic understanding, best-design selection,
human acceptance, or real-world effectiveness. See
`../../primitives/steadyspec-propose/references/grounding-examples.md` for
existing-system and greenfield shapes.

## Hardening the intent

Before writing artifacts, sharpen the intent. A plain propose request authorizes
this reversible hardening pass; do not ask for a mode choice. Stop only for a
source-irreducible product, domain, risk, or authority decision.

The hardening pass MUST produce a delegation boundary as defined by
[ARTIFACT_CONTRACT.md](../../../ARTIFACT_CONTRACT.md): Authorized Outcome, Hard Constraints, Challengeable
Assumptions, Proposed Means, Delegated Decisions, Challenge Resolution, and
Delegation Status. Challenge factual assumptions and proposed means even when
the user supplied them. Do not silently rewrite the Authorized Outcome or Hard
Constraints. If a consequential challenge is unresolved or ownership is
unclear, preserve `Delegation Status: needs-human`; do not manufacture `ready`.
Each consequential challenge is a structured row with finding ID, layer,
owner, status, authority basis, authority reference, and resolution. A resolved
Authorized Outcome/Hard Constraint change requires a user/shared human-decision
reference; `within-delegation` requires a concrete prior-delegation reference.
The reference is change-relative `path.md#markdown-heading-anchor`; every flow
must read back the target and heading inside the change, and docs mode also
enforces that deterministically. The Agent cannot cite itself as authority for
changing those layers.

Use the primary agent by default. Add grill, debate, or cross-agent review when
requested or useful for a specific unresolved decision within authorized resources.
A tool's availability alone does not require a mode question. `solo` means no auxiliary
agent claim is made. `grill` preserves question-driven hardening output.
`cross-review` uses `steadyspec cross-review` in `design` or `review` mode and
must preserve `raw.md`, complete `moderation.md`, and keep finding IDs tied to
primary decisions. `debate` uses a stronger challenger pass for blind spots or
direction forks; real debate-mode reviewer execution requires
`--experimental-debate` in v0.5.

1. **Grill the decision tree.** The situation calls for `steadyspec-grill` - surface this; let the agent reach for grill based on its description. Grill closes when the decision tree is hardened OR the user explicitly accepts vague-with-noted-risk.
2. **Create initial responsibility records.** Before debate routing, draft decision ledger entries for meaningful proposal decisions: scope, non-goals, proof strategy, interface/runtime behavior, accepted uncertainty, and any user-owned value/risk call. Each entry records owner (`agent` / `user` / `shared`), risk level, risk basis, reversibility, proof signal, override path, alternatives, and status.
3. **Route risk.** High-risk decisions must be user-visible. The agent may
   classify extra decisions as medium/high, but may not downgrade the hard
   triggers in [ARTIFACT_CONTRACT.md](../../../ARTIFACT_CONTRACT.md). A hard trigger is must-read, not
   automatically user-owned: keep reversible technical work Agent-owned when
   ready Delegated Decisions unambiguously cover it. Route to the user only for
   an outcome/hard-constraint change, undelegated acceptance or risk authority,
   an irreversible external effect, or an unsafe recovery boundary.
4. **Detect debate-needed conditions.** Use the actual unresolved decision:
   competing supported directions, an implementation boundary still unclear
   after source investigation, or an unresolved proof/safety question that
   challenge can help settle. Explicit user/project debate requirements apply.
   High risk requires appropriate attention and authority handling, not an
   automatic debate. Neither keywords nor file count determine this choice.
   Consensus confidence cannot erase unresolved facts, blockers, or human-owned
   decisions. Combine related issues; repeat only for remaining material
   disagreement or new evidence.
5. **If debate needed**, the situation calls for `steadyspec-debate` - surface this; let the agent reach for debate based on its description. Debate's role here is dual: settle direction AND/OR sharpen implementation boundary. Debate closes with `findings.md` (or equivalent finding record per substrate convention).
   - **WINDOWS V0.5:** If the change has a concrete artifact directory and the risk is specifically same-model blind spot or cross-model pressure, use the opposite peer: Codex host runs `steadyspec cross-review --change <change-id-or-path> --reviewer claude --mode design --run`; Claude host runs the same command with `--reviewer codex --experimental-codex`. A same-host second pass is not cross-review evidence.
   - **WINDOWS V0.5:** If `.steadyspec/cross-review.json` has `mode: advisory`, first run `steadyspec cross-review --change <change-id-or-path> --mode design --advice --json`. Treat `recommended: true` as a prompt to run the explicit Level 1 command, not as a completed review.
   - **WINDOWS V0.5:** If `.steadyspec/cross-review.json` has `mode: gated`, run `steadyspec cross-review --change <change-id-or-path> --mode design --gate --json` after the change artifacts exist. `status: blocked` means do not claim the proposal's cross-agent challenge is satisfied until an explicit `--run` has completed and moderation is `status: complete`.
   - **WINDOWS V0.5:** In auto flow execution, `steadyspec cross-review --change <change-id-or-path> --mode design --run-if-needed --json` may start the reviewer when the gate would otherwise block. It still leaves `moderation.md` for the primary agent to classify before the review is complete.
   - **WINDOWS V0.5:** After a cross-review run, moderate `cross-agent/<timestamp>/moderation.md` and run `steadyspec cross-review --change <change-id-or-path> --mode design --check-latest` with the same reviewer/mode/packet-only scope before calling the cross-agent review complete.
   - Do not describe this as sandboxed or as automatic moderation. Gated mode is an automatic readiness check; `--run-if-needed` is automatic reviewer execution only when explicitly invoked by the flow.
   - Treat this v0.5 cross-review lane as single-user Windows dogfood. On macOS/Linux, carry missing POSIX smoke evidence as a future cross-platform limitation instead of claiming cross-agent reviewer execution support.
   - Treat two-agent consensus as auxiliary raw findings plus primary moderation and final convergence. A reviewer-original P1/P2 rejection or downgrade requires the same peer to re-review the final patch without raising it again. If they do not converge, preserve the trace and leave the claim incomplete; do not invent third-party arbitration.
6. **Detect capability-lane triggers.** Use the v0.4 capability lane when there are real direction forks, evidence-risk, mainline-risk, high-impact direction choices, or explicit "wings" / stronger-solution framing. Do not trigger it for routine cleanup, typo fixes, disposable work, pure status, or simple metadata updates.
7. **When capability lane triggers, record selection support before mainline.** Ensure a `direction-map.md` or equivalent direction section exists; fold selection findings into `findings.md` when debate ran; create an optional `evidence-contract.md` for claims that need observable support; and route high-risk mainline choices to must-read attention. Same-model debate must be labeled as structured scrutiny, not independent validation. Cross-agent output must keep source-agent traceability: finding ID, reviewer artifact path, primary decision, and follow-up artifact or reason.
8. **Write an attention report.** Separate must-read user-owned/high-risk decisions, needs-glance shared/medium-risk decisions, and collapsed low-risk agent-owned ledger entries. Do not omit collapsed decisions from the ledger.

## Writing the proposal artifact

A plain propose request authorizes writing its bounded proposal artifacts after
the path preflight passes. Step through only when explicitly requested.

1. Write to `<substrate>/changes/<NNN>-<slug>/proposal.md` (or substrate's
   equivalent). The proposal contains, at minimum: the intent (in the user's
   own words); the delegation boundary and challenge resolution; the boundary
   (in scope / out of scope as separate lists); non-goals; evidence required
   for completion; stop conditions (what would pause apply and require updating
   intent); decision ledger; risk routing summary; attention report; and, for
   full-governed work, Grounding Readiness bound to `grounding.md` and its
   machine lock.
2. Link basis: reference the grill outputs and debate findings (if any) by file path. Do not inline them.
3. If capability lane triggered, add or link the direction map, selection findings, evidence contract, and `## Mainline Decision` section when the default path matters. Parked directions remain parked; rejected directions need a reason; unresolved evidence remains visible.
4. Add inherits-from: list prior change IDs that influenced this proposal (from step 4 of "Inputs to gather"). If none, omit.
5. On every substrate, run `steadyspec delegation-check --change <repo-relative-change-path> --phase proposal --json` after writing. If it fails, report the checker errors, stay in propose, and do not recommend apply. This is direct structural artifact readback, not semantic truth or human acceptance.
6. If the substrate is docs mode and `steadyspec check` is available, run `steadyspec check <change-id-or-path> --phase proposal --substrate docs` after writing. If it fails, report the checker errors and do not describe the proposal as structurally ready.

On cancel-keeping-grill-and-debate: do not write the proposal artifact, but preserve any grill / debate output files for a later resumed propose-flow invocation.

## Read budget

Aggregate read across all reads in this verb invocation should stay under approximately 10,000 tokens unless the agent explicitly needs more. The history-fetch step is the largest consumer; summarize archive index entries, only read full archive bodies for the 1-3 most-related changes.

## Report

The verb's report contains:

- **Artifact location** (full path to proposal.md and any sibling artifacts created)
- **Delegation path preflight** (`steadyspec delegation-path-check`) result from before the first artifact write
- **Grounding** (`grounding.md` path, work class, affected behavior, commitment outcome, dependency count, human-escalation count, unresolved count, and fingerprint)
- **Docs check** (`steadyspec check --phase proposal`) result when substrate is docs mode
- **Delegation artifact check** (`steadyspec delegation-check --phase proposal`) result on every substrate
- **Intent** (the hardened one-line statement)
- **Delegation boundary** (Authorized Outcome / Hard Constraints /
  Challengeable Assumptions / Proposed Means / Delegated Decisions / Challenge
  Resolution / ready-or-needs-human)
- **Boundary** (in scope / out of scope summary)
- **Evidence plan** (what proof is required for completion)
- **Capability lane** (not triggered, or direction map / findings / evidence contract / mainline decision paths)
- **Stop conditions** (what would pause apply)
- **Attention report** (must-read / needs-glance / collapsed ledger)
- **Decision ledger summary** (owner, risk, proof, and override path for meaningful decisions)
- **Basis** (grill ran? debate ran? findings file path)
- **Inherits-from** (prior change IDs)
- **Recommended next** — typically `/steadyspec:apply <NNN>-<slug>`; or "stay in propose to revise" if user wants to iterate

## Failure modes (consult while running)

- **FM-invented-decisions:** the proposal must not contain decisions that exploration / grill / debate / user confirmation did not justify. If a field needs filling and no source justifies a value, leave the field marked "unresolved" rather than synthesize.
- **FM-confident-language-over-uncertainty:** open questions and unresolved findings carry forward into the proposal explicitly, not buried in confident artifact prose.
- **FM-horizontal-tasks:** if implementation tasks are needed in the proposal, write them as vertical slices (one slice = one provable behavior). Do not write tasks as horizontal layers (DB → service → UI in sequence) when one vertical slice could prove the behavior end-to-end.
- **FM-risk-hidden-in-agent-choice:** a proposal must not hide high-risk
  decisions behind Agent-owned “implementation detail” language. Mark every
  hard trigger must-read, then assign ownership from the actual delegation;
  `high` alone is not authority to interrupt the user.
- **FM-prompt-as-monolithic-purpose:** do not freeze a user's suggested means or
  questionable factual premise into Authorized Outcome merely because it was
  written in the same sentence. Preserve the source prompt, classify the
  layers, challenge them, and record who resolved each consequential challenge.
- **FM-capability-lane-on-trivial-work:** optional lane artifacts on routine cleanup are drift toward ceremony. Do not create them unless a trigger is present.
- **FM-same-model-as-independent-validation:** debate can sharpen the choice, but it must not be described as independent validation when the same agent/model supplied the scrutiny.
- **FM-named-file-as-system:** reading the requested file without investigating the relevant responsibility and dependencies is not grounding.
- **FM-grounding-as-citation-volume:** many sources or a long packet do not substitute for a repository probe capable of moving responsibility.
- **FM-downstream-challenge-as-responsibility-proof:** a behavior-only falsifier does not challenge the proposed owner or shared responsibility path.
- **FM-ambiguous-dependency-direction:** narrative direction does not replace separate observed Consumer and Provider values.
- **FM-human-as-code-context-provider:** do not ask the human to supply repository-discoverable modules, owners, or data paths.
- **FM-repository-fact-as-human-question:** do not make a full-governed proposal ready or ask the user while a consequential repository fact remains unresolved.
