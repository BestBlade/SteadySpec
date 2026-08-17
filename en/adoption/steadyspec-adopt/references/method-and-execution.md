# SDD And Execution Proof

This skill is SDD-centered, not TDD-centered.

```text
SDD preserves the change.
TDD-style loops prove the implementation.
```

## SDD Owns The Delegation Boundary

SDD answers:

- what is changing
- why it is changing
- what is out of scope
- which decisions were accepted
- which alternatives were rejected
- what evidence will prove completion
- whether implementation drifted from the original intent
- which historical constraints still matter

SDD artifacts can be specs, proposals, issues, design notes, decision records,
or plain change documents. The substrate can vary; the delegation discipline
does not. For consequential work, the record separates Authorized Outcome,
Hard Constraints, Challengeable Assumptions, Proposed Means, Delegated
Decisions, and Challenge Resolution. The prompt is source material, not a
monolithic authority statement.

## Grounding Before Commitment

For Level 2-3 work, SDD also answers what current-system facts constrain the
proposed means before implementation begins. Compact Grounding Contract v3
source-binds the candidate responsibility and strongest competitor,
consequential Consumer/Provider claims, unresolved repository facts, and any
legitimate human escalation.

Technical facts that are repository-discoverable remain Agent work. Human escalation is
for source-irreducible product, domain, risk, or authority choices, not for
identifying which module owns state or which data path already exists. An
unresolved repository fact blocks implementation instead of becoming a human
question. Level 0-1 work retains the lighter task-and-proof route.

A source-lock checker can prove declared structure, resolution, freshness, and
binding. It cannot prove semantic understanding, design quality, human
acceptance, or general effectiveness.

## SDD Keeps Scope Hard

Inside the selected design scope, every important branch needs one of:

- accepted decision
- rejected alternative
- blocker
- evidence requirement

Design-outside long tail should not expand the current change by default. Park it with trigger, risk, follow-up, and stop condition.

## SDD Reconstructs History Carefully

Use context archaeology before decisions that touch old or strange structures. Classify rationale as confirmed history, inferred rationale, obsolete rationale, or unknown context.

Only confirmed history becomes a constraint. Inference becomes a question or evidence gap.

## Execution Loops Produce Evidence

Use execution loops inside SDD apply work:

- clarification loop: ask one blocking question at a time; recommend an answer; inspect code/docs when they can answer
- grill loop: walk the decision tree one blocking question at a time
- feedback loop: define pass, fail, coverage limits, and fallback before claiming evidence
- diagnosis loop: reproduce first; build a pass/fail signal before guessing
- test-first loop: one behavior, one failing test, minimal implementation, refactor
- prototype loop: answer one design question; delete or absorb the prototype; record the conclusion
- vertical-slice loop: implement a narrow end-to-end behavior, not a horizontal layer

These loops do not replace the spec. They create evidence that the implementation satisfies the recorded intent.

Fallback is not full proof. It is a named residual risk with manual check, monitoring, follow-up, or stop condition.

## Drift Rule

If execution discovers that the intent is wrong or incomplete, classify which
delegation layer changed. The Agent may update assumptions or means within the
recorded delegation. A change to Authorized Outcome or Hard Constraints stops
execution until an explicit human decision or prior delegation covers it.

Do not let tests, prototypes, or implementation edits silently redefine the change.

## Truth Recovery

After apply, run review against intent before archive. Check missing promised behavior, scope creep, weak evidence, fallback mislabeled as proof, silent drift, and accepted debt.

Then run doc sync. Durable records must describe the implemented truth, not the pre-implementation guess.

```text
Apply proves behavior.
Review checks intent fit.
Doc sync writes truth back.
Archive closes only after truth is durable.
```

## Human Responsibility

Humans should not read every implementation detail. They should review the decisions that require responsibility:

- value trade-off
- accepted risk
- accepted debt
- fallback approval
- roadmap movement
- architecture direction

The agent may recommend, but the human decision record must mark recommendation and confirmation separately.

## Strategy Signals

Local changes can produce strategic pressure. Roll up repeated drift, fallback, accepted debt, roadmap mismatch, architecture-map deltas, stale assumptions, and recurring evidence gaps into human-reviewable strategy signals.

Strategy rollup proposes updates; it does not decide strategy.

## Useful Formula

```text
Intent first.
Feedback during apply.
Evidence before done.
Spec update before drift continues.
Archive records truth.
```
