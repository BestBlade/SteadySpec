schemaVersion: 2

# Evidence: <title>

## Slice 1: <behavior>

| Field | Value |
|-------|-------|
| Proof Command | <command or manual check> |
| Result | pass |
| Output Summary | <summary> |
| Coverage Limit | <what this does not prove> |
| Linked Decisions | <decision ids or None> |
| Fallback | <fallback or None> |
| Accepted Debt | <debt or None> |
| Real Entry Point | <product entry point actually exercised> |
| Wrong Shortcut Rejection | <shortcut>; check: <negative control>; observed: <rejection output> |

## Grounding Reconciliation

Add one row for every actual path changed by a completed Level 2-3 slice. The
machine compares these rows with the active checkpoint and slice plan. A
concern or unplanned semantic delta must use `re-ground-required`; it is not a
successful documentation-only closeout.

| Slice | Changed surface | Planned basis | Owner/dependency delta | Compatibility delta | Parallel truth/path check | Result |
|---|---|---|---|---|---|---|
| <slice-id> | `<repo-relative-path>` | <observation and novelty IDs> | none or planned:<basis>:<before/after> | none or planned:<cases>:<proof> | pass:<proof> or not-applicable:<reason> | reconciled or re-ground-required |
