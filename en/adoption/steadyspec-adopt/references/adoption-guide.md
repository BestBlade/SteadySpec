# Adoption guide

Use the lightest path that addresses the current task's concrete risks.
An explicit user choice or applicable project policy takes precedence.

## Level 0: Disposable exploration

For throwaway prototypes and reversible exploration. Work directly. Output may
be only the experiment and a short result; no change archive is required.

## Level 1: Ordinary maintained work — default

For local fixes, features, document revisions, and routine maintenance, including
inside a large or long-lived project.

Use the request or existing issue as intent, inspect existing implementation,
perform a relevant check, and report the outcome and limits. A short task list is
useful only when the work needs one. No mandatory proposal directory, Grounding
packet, Candidate snapshot, trust-checkpoint, or archive. Existing Git recovery
and project tests may be enough; do not duplicate them automatically.

## Level 2: Coordinated changes

Use when an explicit cross-owner/interface contract, real data/consumer
obligation, or multi-step coordination makes a durable change record useful.
A public-facing label or a database file alone is insufficient; identify the
actual consequence that needs control.

Use the governed propose/apply/verify/archive path with source grounding,
delegation, proof, and affected durable-truth updates. Existing issue/proposal
sections can hold decisions; avoid duplicate records of the same current state.
History archaeology, grill, and debate apply only to unresolved decisions they
can materially change.

## Level 3: Consequential architecture or authority

Use for costly irreversible migrations, security/authority changes, or competing
architectural directions with materially different consequences. Add the review,
recovery, and authority controls needed by that risk. Do not activate every
optional assurance mechanism merely because the level is high.

## Level 4: Project-local policy

Use only after recurring real work demonstrates a stable need for a local
protocol. Preserve its explicit scope; do not generalize one incident into an
always-on rule for every task.

## Choosing and revisiting the level

Unknown repository facts call for repository investigation. A failed test calls
for diagnosis. A missing document is not itself a product risk. Escalate only
when a discovered consequence requires an additional control; do not start a
self-reinforcing cycle of higher level, more missing documents, and higher level.

Return to the lighter path when the triggering risk no longer applies, unless
the user or project policy requires the current level. Never downshift simply
to evade an unresolved failure.

For each extra check, document, backup, or review, be able to identify the
concrete failure it addresses and the decision its result could change. This is
a decision criterion, not another required table. Reuse existing mechanisms and
fresh evidence. Stop when the authorized outcome is met within its constraints.
