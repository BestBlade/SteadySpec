schemaVersion: 2

# Proposal: <title>

## Intent

<one sentence>

## Delegation Boundary

| Field | Value |
|-------|-------|
| Authorized Outcome | <result the authorized principal wants> |
| Hard Constraints | <constraints or None recorded> |
| Challengeable Assumptions | <assumptions to test or None identified after challenge> |
| Proposed Means | <current technical direction> |
| Delegated Decisions | <what the Agent may decide and the limits> |
| Challenge Resolution | See ## Challenge Resolution |
| Delegation Status | <ready or needs-human> |

## Challenge Resolution

| Finding ID | Finding | Layer | Owner | Status | Authority Basis | Authority Ref | Resolution |
|------------|---------|-------|-------|--------|-----------------|---------------|------------|
| <id> | <question or challenge> | <authorized-outcome/hard-constraint/assumption/means/delegated-decision> | <user/agent/shared> | <resolved/within-delegation/unresolved> | <human-decision/prior-delegation/agent-delegation/not-required> | <change-relative path.md#heading-anchor or none while unresolved> | <result> |

Authority Ref must target an existing Markdown heading inside this change. It
records structural lineage, not actor authentication or semantic correctness.

## Grounding Readiness

| Field | Value |
|-------|-------|
| Grounding Contract | `grounding.md` |
| Grounding Status | <draft/investigating/needs-human/grounded> |
| Grounding fingerprint | <sha256 fingerprint from `steadyspec grounding prepare --phase proposal`> |
| Work class | <full-governed-existing-system/full-governed-greenfield/full-governed-non-code> |
| Behavior surface | <smallest affected producer/consumer/owner/contract path> |
| Unresolved grounding count | <integer> |

`Delegation Status: ready` is not apply readiness without `Grounding Status:
grounded`, zero unresolved grounding findings, and the matching machine lock.

## Boundary

### In Scope

- <item>

### Out Of Scope

- <item>

## Non-Goals

- <item>

## Evidence Required

- <observable check>

## Stop Conditions

- <condition>

## Decision Ledger

| decisionId | phase | decision | owner | riskLevel | riskBasis | reversibility | proofSignal | overridePath | status |
|------------|-------|----------|-------|-----------|-----------|---------------|-------------|--------------|--------|

## Risk Routing

### Must-read

- <high-risk or user-owned decision>

### Needs glance

- <medium-risk or shared decision>

### Collapsed ledger

- <low-risk agent-owned decision>

## Attention Report

### Must-read

- <item>

### Needs glance

- <item>

### Collapsed ledger

- <item>

## Basis

- <source>
