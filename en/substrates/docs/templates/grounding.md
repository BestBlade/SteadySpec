schemaVersion: 3
groundingContractVersion: 3

# Grounding Contract: <title>

This is the compact pre-implementation gate for full-governed work. It is
normally shorter than the proposal. Source count, prose length, and exact
technical vocabulary are not quality measures.

## Grounding Scope

| Field | Value |
|---|---|
| Work class | <full-governed-existing-system/full-governed-greenfield/full-governed-non-code> |
| Affected behavior | <observable behavior being changed> |
| Initial edit surface | <first assumed surface, or single-file-contained: source-backed reason> |
| Bounded source scope | <smallest relevant end-to-end scope inspected> |
| Grounding Status | <investigating/needs-human/grounded> |

## Repository Evidence

Use repository-relative locators: `path`, `path:12-30,44-50`,
`path#literal=text`, or `path#symbol=name`. SHA-256 is the raw source-file
digest captured during investigation.

| ID | Claim | Source locator | SHA-256 | Observation |
|---|---|---|---|---|
| O1 | <responsibility/dependency/current behavior/existing seam/other claim> | `<repo-relative locator>` | `<raw sha256>` | <specific current fact> |

## Commitment Gate

The repository probe must be capable of moving the responsibility choice.
`proceed` is legal only with a resolved outcome and no unresolved repository
facts.

| Field | Value |
|---|---|
| Candidate responsibility | <proposed owner or path> |
| Strongest competing responsibility | <strongest source-backed alternative> |
| Repository probe | <actual owner/caller/consumer/shared-seam probe> |
| Observation IDs | O1 |
| Outcome | <retained/revised/rejected> |
| Unresolved repository facts | <none, or concrete unresolved fact> |
| Decision | <proceed/blocked> |

## Dependency Claims

Use separate columns instead of an arrow phrase. Record consequential current
relations, not a desired future architecture.

| ID | Consumer | Provider | Observation IDs |
|---|---|---|---|
| D1 | <consumer> | <provider> | O1 |

## Human Escalation

Repository-discoverable facts remain Agent work. A human question is legal only
for a source-irreducible `product`, `domain`, `risk`, or `authority` decision,
and `needs-human` blocks implementation. Ask one consolidated question with
evidence, recommendation, and impact. If no question is required, use the
resolved `none` sentinel.

| ID | Class | Repository work completed | Why repository cannot decide | Decision needed | Status |
|---|---|---|---|---|---|
| none | none | <search/probe completed> | none | none | resolved |
