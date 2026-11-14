# SteadySpec Method

SteadySpec is a method for governing Agent delegation under retained external
human accountability. Its current product applies the method to consequential
software work where Agent throughput may exceed what the responsible person can
practically reperform or inspect item by item.

The method seeks purpose-faithful realization of available Agent capability. It
addresses two coupled failures: work can drift away from authorized purpose and
truth, and it can converge too early on a coherent but avoidably weak answer.
The human may not be the strongest technical implementer; the human remains the
current authority and consequence bearer for delegation, value, risk, and final
acceptance. SteadySpec records and routes that relationship but does not create,
authenticate, transfer, or discharge it.

Use this document as the portable method. The experimental
[Assurance Protocol Candidate 0.7](protocol/ASSURANCE_PROTOCOL.md) extracts a
machine-checkable claim boundary from the method; it does not replace these
eight mechanisms or prove their real-world effect. The software product applies
the method through the current normative, compatibility-protected lifecycle
`explore -> propose -> apply -> verify -> archive`; see [PRODUCT.md](PRODUCT.md)
for the stable purpose/current-architecture distinction and
`recipes/software-sdd.md` for the mapping.

SteadySpec has both rails and wings. The rails reduce silent drift and preserve
responsibility and truth. The wings help an Agent recover context,
generate better questions, expand technical directions, and pressure-test a
mainline when the human cannot supply a perfect prompt, implementation plan, or
temporary domain expertise. Neither side transfers value, risk, direction, or
final acceptance authority away from the human.

The prompt is not automatically the purpose. The method distinguishes
authorized outcomes and hard constraints from factual assumptions, problem
framing, and proposed means. The Agent should challenge the latter and may
recommend reopening the former, but it must not silently substitute its own
purpose or risk decision.

## How Work Drifts

Everyone's coding with agents now. Self-paid, company-funded — it doesn't matter.

And quickly, people notice a pattern. Agents are great at single, small tasks. But when you keep going — no guardrails, conversation stretching across dozens of turns — the output becomes unstable. The agent quietly edits something you never asked it to touch. It made a judgment call, and you weren't in the room.

So document-driven development gets pulled off the shelf. The idea: before the agent writes a line, talk through the requirements. Lock down the direction. Write a spec. Hand the agent that spec and say: follow this. This approach — roughly L3 in AI-coding circles — is the first serious attempt to put a fence around the problem.

**→ Intent Before Production (1).** The spec is an intent record — a short note, written before work begins, that says what you're trying to achieve, where the boundary is, and what evidence would make completion credible. When the agent later touches something outside the boundary, you can point at the record. Without it, the boundary lives only in your head.

L3 works. Until it doesn't.

Code pours out of the agent faster than anyone can read it. The bottleneck moves to you: you're supposed to audit docs AND read code, and the gap between "done" and "next" keeps shrinking. Your brain cannot compile every changed file.

**→ Production With Nearby Checks (4).** Reviewing a finished pile of changes is too late. The fifth change may have quietly undone an assumption the first change depended on. The fix is not "review harder" — it's checking at the moment each small unit is produced. One unit. One check. Record. Then continue.

Then there's the other thing. The agent almost never considers how this new requirement connects to the system you already have. It wants the fastest path to done. Over time, your system fills with scattered one-off functions, duplicated logic, things only there because "the agent put it there."

**→ Durable Record Sync (6).** The code changed. The docs didn't. Every missed update erodes trust, until nobody reads the docs — they know the docs lie. The fix isn't a reminder. It's a gate: before closing, scan which docs reference the changed code, and block until must-update ones are updated.

And here the loop tightens. AI writes. AI builds. AI reviews. The human becomes a Yes machine — approving too fast, too many, too shallowly. When you ship multiple changes a day, you won't remember what the code looked like this morning.

**→ Output-Vs-Intent Review (5).** Review becomes "does the code look good?" instead of "did we solve the problem we opened this for?" You need to go back to the *original intent* — the one written before any code existed — and compare. Not the tests. Not the evolved spec. The intent.

At this point, the agent is like a new hire who starts fresh every morning. Highly capable, zero project memory. Every new session, you reteach the why and the how.

**→ Context Before Confidence (2).** Before the agent acts on unclear history — "this looks like dead code" — separate what's confirmed from what's inferred from what's unknown. Don't let "probably" harden into "definitely." When nobody wrote down why the weird workaround exists, the right answer is "we don't know — flag it."

**→ Decision Pressure Before Agreement (3).** Two messages to agreement feels efficient. It's often just shared blind spots. Before locking a direction, ask: "What would break this? And if it breaks, what alternative handles it better?" Consensus without pressure is just politeness.

Around here, a newer idea surfaces: put explicit boundaries around the workflow itself. SDD tells the agent what to build. This governance layer tells the agent how the work must be governed — what evidence is required before each step can be called complete, what records must be updated, what gates must be passed.

**→ Finalization Without Truth Drift (7).** Closing work is the most dangerous moment. Everyone wants a clean story. The archive wants to say "done" — it doesn't mention the fallback, the untested edge case, the deferred decision. But a clean archive is a lie that compounds: the next person trusts it, and builds on an incomplete foundation. The archive must preserve what actually happened.

**→ Local Signals To Strategy (8).** Ten changes shipped. Three carried the same debt: "manual validation pending." Each one looked reasonable in isolation — "I'll finish later." But three identical deferrals is a pattern. You can't see a pattern looking at one change at a time. The system needs to force that cross-change view.

---

These eight moments are not a list. They're a timeline — the life of a single piece of work:

```
Intent (1) → Context (2) → Decisions (3) → Production (4)
    → Review against intent (5) → Doc sync (6) → Archive (7)
                                                          ↓
                                              Strategy from patterns (8)
```

Skip intent (1), and you can't review against it later (5). Skip review (5), and you don't know what docs need updating (6). Skip doc sync (6), and your archive describes a world that doesn't exist (7). Archive fiction (7), and you'll never spot the strategy patterns (8).

The mechanisms are checkpoints along a path that work naturally drifts off of — each one catching the drift the previous checkpoint can't see.

The story above happens to be about code. Similar failure shapes may appear in
contracts, research, or creative work, but transfer is a hypothesis rather than
validated effectiveness. Each domain must first define its own authority,
evidence, harm, and finalization boundaries; swapping software nouns is not
enough.

## Attention And Responsibility

v0.3 adds one cross-cutting question to the eight mechanisms:

> For each meaningful decision, who owns it, how risky is it, and how much user attention does it deserve now?

The answer is a responsibility layer:

1. Record meaningful choices in a decision ownership ledger.
2. Make hard high-risk triggers must-read; route only user/shared authority or
   work outside the ready delegation to the user.
3. Collapse low-risk agent-owned detail only after it remains auditable.
4. Use a trust checkpoint before archive or handoff when confidence matters.

This does not make the method heavier by default. It makes the heavy parts
visible only where ownership or risk requires attention. Attention routing is
triage, not proof of understanding or discharge of responsibility. When the
decision basis is not understandable enough, route to deeper review, an
appropriate expert, narrower delegation, or stop.

---

## Capability Without Drift

v0.4 adds a bounded capability lane to the method. The eight mechanisms keep work from lying to itself; the capability lane helps avoid a different failure mode: a coherent, well-governed, low-ceiling answer chosen too early.

The lane is optional. It triggers when there are real direction forks, evidence-risk, mainline-risk, high-impact choices, or an explicit request to look for a stronger solution space. It should not trigger for typo fixes, routine cleanup, disposable work, or status reports.

Capability work stays inside responsibility routing:

1. Expand directions before selecting a mainline.
2. Preserve parked directions as parked, not as failures.
3. Bind important claims to an evidence contract before treating them as supported.
4. Label qualitative review evidence by source and coverage limit.
5. Make high-risk mainline choices visible; route user-owned choices to the
   user while allowing explicitly delegated, reversible choices to remain
   Agent-owned.

This is "wings" on top of rails, not a replacement for rails. A better answer that loses ownership, evidence boundaries, or archive truth is still drift.

The inverse is also important: perfect record-keeping around a needlessly weak
answer is not the product goal. Capability support is bounded and
risk-triggered, but it is part of SteadySpec's method rather than historical
decoration. Assurance may later constrain claims about the selected result; it
cannot perform this search and selection work for the lifecycle.

---

## Key Terms

These appear throughout the mechanisms. Each names the thing whose absence is where drift gets in.

| Term | What it means |
|---|---|
| **Intent record** | A short note, written before work starts, that says what you're trying to do and where the boundary is. The thing you can point at later. |
| **Observable check** | A concrete signal that something happened — a passing test, a command output you can see, a reviewer's confirmation. Not "I think it works." |
| **Output-vs-intent review** | After the work, comparing what was built against the original intent — not the tests, not the code quality. "Did we solve the problem we set out to solve?" |
| **Human-owned decision** | A call whose authority remains with the responsible human under the current delegation model. An Agent can analyze and recommend; only the authorized principal can accept debt or risk in that relationship. |
| **Drift** | The quiet gap between what was intended and what actually happened. Not a bug. Not a mistake. The natural tendency of work to wander when nobody's watching the boundary. |
| **Decision ownership ledger** | A record of meaningful decisions with owner, risk, basis, reversibility, proof signal, override path, alternatives, and status. |
| **Attention report** | A user-facing summary that shows must-read high-risk/user-owned decisions first, then medium/shared items, while keeping low-risk agent-owned decisions auditable. |
| **Trust checkpoint** | A pre-archive or pre-handoff review that checks output-vs-intent, evidence credibility, risk routing, debt/fallback visibility, and the next safest action. |
| **Direction map** | An optional pre-mainline record of plausible directions, promoted choices, parked options, rejected options, evidence needed, and reopen triggers. |
| **Evidence contract** | An optional record that names a claim, what would support it, what would falsify it, and what coverage limits remain. |
| **Mainline decision** | A proposal or archive section that records why one direction became the default path while alternatives remained parked or rejected. |
| **Grounding Contract** | For full-governed work, a compact pre-implementation gate that source-binds the candidate responsibility and strongest competitor, consequential Consumer/Provider claims, unresolved repository facts, and any legitimate human escalation. It is a readiness input, not proof that the interpretation or design is correct. |

Additional vocabulary (working medium, unit of work, finalized record) is defined in context within each mechanism.

## 1. Intent Before Production

### Mechanism

Establish the intended result from the request and relevant current product,
source, and working practices. The existing request or issue can carry it.
Determine what the intended user or next producer needs to accomplish through
which real entry point, and which qualities or choices make the result useful.
The Agent investigates these facts rather than asking the human to reconstruct
the system or discover the mismatch after delivery. Where no working path exists,
choose a reasonable reversible approach and explain consequential assumptions.

Choose implementation and evidence against that task. Tool familiarity, easy
code generation, or readily available tests may reduce cost when they preserve
the outcome. They cannot redefine it. When a choice changes the editing source,
production entry, later maintenance, or a required experience, explain the
concrete effect and a suitable alternative in the current work. Resolve delegated
choices; ask only for an unresolved choice outside existing authority.

For consequential work in an existing system, a clear intent is necessary but
not sufficient for implementation readiness. Before proposed means become
ready, bind them to a Grounding Contract that recovers the smallest relevant
source scope, challenges the proposed responsibility against its strongest
competitor, records consequential Consumer/Provider relations, and reaches zero
unresolved repository facts. Repository facts remain Agent work; only
source-irreducible product, domain, risk, or authority choices go to the human. This
prevents a plausible first reading from becoming the governing plan merely
because it was expressed confidently.

This prevents the most common drift: output accumulates, then the team retrofits a story that makes the output look intended.

### Example In Software SDD

`steadyspec-propose` records the change intent, evidence plan, stop conditions, and implementation boundary before `steadyspec-apply` changes code or durable docs.

### Transferable Shape

Before starting:
1. State the intended outcome.
2. State what is outside the work.
3. State what observable checks would make completion credible.
4. For full-governed existing-system work, challenge the proposed
   responsibility placement, source-bind consequential Consumer/Provider
   relations, and block while a repository fact remains unresolved.
5. State when to stop or re-open intent.

## 2. Context Before Confidence

### Mechanism

Before confidence, recover the smallest source scope that makes the affected
behavior real: current responsibility, consequential consumers/providers, and
the existing seam. Observe compatibility and failure behavior where they are
consequential rather than manufacturing a universal checklist. When history
is unclear, also separate confirmed history from inference and unknowns. Do not
turn plausible memory into durable fact.

This prevents context drift: the group acts as though it remembers why earlier choices were made, but the record no longer supports that confidence.

### Example In Software SDD

`steadyspec-context-archaeology` supplies source-bound current-system facts and,
when needed, separates confirmed history, missing context, stale assumptions,
and constraints. The full-governed proposal path records these in
`grounding.md`, challenges the proposed owner/path against its strongest
repository-backed alternative, confirms consequential Consumer/Provider
relations, and blocks implementation on any unresolved repository fact.

### Transferable Shape

Before relying on context:
1. Trace a bounded responsibility and dependency scope to source observations.
2. Challenge the candidate owner with the strongest source-backed alternative.
3. Record consequential Consumer and Provider values separately.
4. Inspect compatibility and existing seams where they can change the plan.
5. Continue investigating or block when a repository fact remains unresolved.
6. Escalate only a source-irreducible human-owned decision, with the completed
   repository work and exact decision recorded. Keep guesses out of the record.

## 3. Decision Pressure Before Agreement

### Mechanism

Before locking a direction, pressure-test the decision tree. Ask one hard question at a time. When there are competing directions, run a structured debate. Require breaking scenarios, alternatives, and blind-spot checks.

This prevents consensus drift: a group confuses quick agreement with tested agreement.

### Example In Software SDD

`steadyspec-grill` hardens unresolved design branches. `steadyspec-debate` separates proposer, challenger, moderator, and expert blind-spot passes, while declaring runtime isolation limits.

### Transferable Shape

Before agreement:
1. Ask what would break the current direction.
2. Ask what alternative would be better under that failure.
3. Separate local objections from strategic objections.
4. Record unresolved human-owned decisions instead of hiding them in process language.

## 4. Production With Nearby Checks

### Mechanism

Produce a coherent unit with nearby checks: inspect the existing carrier,
choose reuse/repair before new ownership, and use evidence that distinguishes
the requested behavior from a plausible wrong implementation. Remove superseded
paths and contradictory current-state text. Rerun checks affected by the edits;
reuse fresh evidence otherwise. Do not widen intent to preserve a failed idea.
Correct the wrong semantic unit and its dependencies, retaining valid work.

This prevents execution drift: production changes the target, but the record still claims the original target was followed.

### Example In Software SDD

For full governed Level 2-3 work, `steadyspec-apply` prepares a machine-bound checkpoint that preserves the
current dirty-work inventory. Before each consequential slice it binds a
schema-v2 `grounding-slice-plan.json` with a source-backed implementation
disposition, then builds one coherent implementation, runs the
proof, removes superseded or parallel paths, reruns the same proof, and
reconciles every actual path delta in `evidence.md`. A post-checkpoint
source edit is an implementation candidate, not retroactive proof that the
original source lock was stale. An unplanned surface, novelty, owner/dependency
move, compatibility delta, or parallel truth/path concern enters
`re-ground-required` and blocks the next slice. TDD is one special case where
the observable check is an automated test.

### Transferable Shape

During production:
1. Work in small units.
2. Attach each unit to an observable check.
3. Record pass, fail, fallback, or blocked explicitly.
4. Treat test count as irrelevant to coverage. A completion check must reach
   the real entry point and reject a plausible wrong shortcut.
5. CLEAN each unit before completion: one authoritative path, no superseded
   candidate, no unplanned persistent concept.
6. Compare the actual changed surface with the grounded slice plan; do not let
   a complete-looking evidence record launder an unplanned structure.
7. Repair while diagnosis advances and the direction remains valid. A repeated
   failure or an exhausted execution budget pauses the loop, not the validity
   of all current work. Investigate instead of repeating unchanged actions.
8. In the governed path, retain exact recovery through verify and finalize after
   archive. Restore the affected invalidated slice; restore a whole change only
   when its whole direction is rejected. Preserve unrelated accepted slices.

### Composition Rule

Grounding binds consequential structure; cross-review and Critic contribute
findings; optional Closure supports bounded repairs and proof/Evaluator binding.
Assurance invalidates downstream claims when their basis changes. None of these
mechanisms can make wrong behavior correct, but neither should one manufacture
a permanent failure from historical correction cost. A failed observation is
not automatically an invalid implementation. A refuted direction requires
semantic replacement; a local defect or checker defect calls for diagnosis and
repair within authority. Do not create an exception layer around an obsolete
rule when the rule itself must be corrected.

Invalidating a candidate rejects one attempted means; it does not cancel the
authorized outcome. When exact local bytes can be restored safely, restoration,
proof repair, repository investigation, and replacement of the disproved direction
remain Agent-owned and continue without another human prompt. Human attention
is reserved for changing the outcome or hard constraints, exercising authority,
accepting irreversible external effects, or resolving bytes that cannot be
distinguished without risking someone else's work.

### Progress and process cost

Ordinary maintained work defaults to a light task-and-proof path. Light means
less process, with the same intended usefulness and completion standard. Classify
by the effects on the user's work and existing commitments, not the size of the
diff or how easily the Agent can implement and test it. Full change packets are
conditional on actual coordination, authority, or irreversible risk. Investigating
and correcting an in-scope mismatch remains Agent work within the light path.
Respect explicit project policy.

Each additional check, backup, document, or review needs a concrete failure it
addresses and a result that could change the next decision. This is a selection
criterion, not another form. Prefer existing mechanisms. Stop process work when
the requested outcome and proportionate evidence are sufficient. Report genuine
remaining risks rather than manufacturing more tasks to appear cautious.

## 5. Output-Vs-Intent Review

### Mechanism

Review the result from the original request and the intended user's or next
producer's task, independently of the implementation's own tests and success
criteria. Inspect what the delivered result actually lets them do and detect
lost capabilities, shifted work, or changed production assumptions yourself.

Observe the materially affected behavior through its intended use path. For
authoring work, that may include editing the source, saving, reopening, and
retaining the change through regeneration or build. A helper script can support
that observation; it cannot stand in for an editing workflow merely because it
is convenient to execute. Use only the operations relevant to the change and
reuse unaffected evidence. Investigate an unavailable observation or find another
way to observe the same behavior; keep the specific remaining gap visible.

Repair in-scope discrepancies before delivery. Explain consequential choices
through their effect on actual work, and show the result in an appropriate form.
User feedback and taste decisions complement this work; the human is not the
first-line tester of Agent-detectable mismatches. Apply this within existing
implementation and review, without another form, approval, or reviewer requirement.

### Example In Software SDD

`steadyspec-review-against-intent` checks implementation against intent, evidence
gaps, residual debt, and whether doc-sync or archive can proceed. For Level 2-3,
verify also records **Grounding Match** separately from Intent Match and Evidence
Credibility. Passing compilation or behavior tests cannot make Grounding Match
pass while a parallel path, ownership/dependency move, unresolved structural
fact, or unreconciled slice remains.
It also records **Technical Assurance** separately from human authority. This
passes only when current evidence names the real entry point and the observed
rejection of a plausible wrong shortcut; test volume and packet shape cannot
substitute for that observation.

### Transferable Shape

Before accepting output:
1. Compare output to each intent point.
2. Compare output to each stated boundary.
3. Mark evidence gaps separately from defects.
4. Do not treat fallback as proof.
5. Count repository-fact questions, repository-fact rescues, and major
   structural resets. Any non-zero count excludes a first-direction-prevention
   claim, but does not permanently fail a restored and freshly proven CLEAN
   candidate.
6. A complete and credible packet does not prove semantic correctness,
   prevention, or effectiveness.

## 6. Durable Record Sync

### Mechanism

When output changes what is true, update the durable record before the next
phase depends on old truth. Revise or rewrite the semantic unit that is now
wrong; do not leave the false current-state paragraph in place and append a
correction beneath it. History belongs in version control or an explicit
history section. The current record should say what is implemented, what is
not, and what remains uncertain.

This prevents record drift: the work is real, but the durable record keeps describing a previous world.

### Example In Software SDD

`steadyspec-doc-sync` writes implemented truth back to specs, change records, tasks, or project-local docs after review and before archive.

### Transferable Shape

Before moving on:
1. Identify durable records that future workers will trust.
2. Update them with implemented truth.
3. Separate completed work, accepted debt, fallback, and open risk.
4. Leave source links to the evidence.

## 7. Finalization Without Truth Drift

### Mechanism

Closing work is a high-risk moment. People want a clean story. The final record must resist that pressure by preserving what actually happened, including incomplete items, fallback decisions, and human-owned risk acceptance.

This prevents archive truth drift: the archive becomes a success narrative instead of a reusable record.

### Example In Software SDD

`steadyspec-archive` verifies human decision records, review status, Grounding
Match, doc-sync, accepted debt, and follow-up links before closing the change.
It preserves the verified grounding outcome fields byte-for-field in the archive;
it does not convert correction history or packet completeness into delivery value.

### Transferable Shape

Before declaring work finalized:
1. List all items claimed complete and verify evidence.
2. Separate process outputs from human-owned decisions.
3. Mark fallbacks as residual risk, not validation.
4. Preserve unresolved debt with an owner or follow-up.
5. Preserve grounding corrections, resets, and claim boundaries; never
   summarize them away into a clean success narrative.

## 8. Local Signals To Strategy

### Mechanism

Repeated local friction is not always local. When the same kind of drift appears across work items, roll it up as a strategy signal for human review rather than repeatedly fixing symptoms.

This prevents strategy drift: local patches accumulate while the real operating model remains wrong.

### Example In Software SDD

`steadyspec-strategy-rollup` gathers repeated local signals, including repository-
fact questions, repository-fact rescues, and structural resets;
it proposes doc updates and hands value judgments to
`steadyspec-human-decision-record`.

### Transferable Shape

When patterns repeat:
1. Group repeated failures or exceptions.
2. Name the larger assumption they challenge.
3. Recommend a human decision or durable process update.
4. Avoid turning one local incident into strategy without evidence.

## Using This Method Outside Software

To adapt SteadySpec to a new domain, map the vocabulary first:

1. What is the intent record?
2. What is the working medium?
3. What is the unit of work?
4. What counts as an observable check?
5. Who owns value or risk decisions?
6. What record will future workers trust after finalization?

Then use the eight mechanisms as a starting template, not a proven universal
recipe. A research paper, contract, product brief, or novel outline may benefit
from a similar shape, but the adaptation remains unvalidated until its own
records, checks, authority, risks, and outcomes are tested.
