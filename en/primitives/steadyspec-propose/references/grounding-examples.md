# Grounding Examples

These are shape examples, not reusable facts. Replace every locator, digest,
observation, owner, and behavior with evidence from the active repository.

## Existing-system example

A request names `consumer.js`, but the affected behavior is produced in
`producer.js` and exported through a shared module seam. A compact packet cites
both files and records this commitment gate:

> If the producer already exposes the complete result, a second consumer-owned
> representation is unnecessary.

The candidate responsibility is the shared producer; the strongest competitor
is a consumer-owned representation. The repository probe traces exports and
callers, then records retained/revised/rejected. The dependency row stores
`consumer.js` in Consumer and `producer.js` in Provider. If a relevant
compatibility behavior or existing seam can change the choice, record it as
repository evidence rather than filling a universal matrix. If the work is
genuinely contained in one file, `Initial edit surface` uses
`single-file-contained: <concrete reason>`.

## Greenfield example

Greenfield does not mean context-free. Cite at least:

- an integration boundary such as the host package, public entry, adapter, or
  deployment surface; and
- a repository absence probe showing that the proposed responsibility or
  behavior does not already have an owner or compatibility contract.

Map the integration owner and consequential Consumer/Provider fields against
those observations. Source absence must be investigated, not assumed.

## What does not qualify

Decorative citations do not make a commitment grounded. Asking the human which
module, owner, class, or data path exists is unfinished repository work, not
escalation. A missing competitor, reversed Consumer/Provider claim, unresolved
repository fact, or `technical` human-escalation class blocks readiness. A
legitimate human question must state the completed repository work, why source
cannot decide, and the exact product/domain/risk/authority decision.
