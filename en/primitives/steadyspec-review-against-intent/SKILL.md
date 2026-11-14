---
name: steadyspec-review-against-intent
description: Review implemented software against the requested outcome, constraints, and relevant evidence.
---

# Review against intent

Start from the request and the intended user's or next producer's actual task,
then inspect the delivered implementation and observations. Reconstruct the use
path from relevant source and product practices yourself. Compare it with the
original purpose independently of the implementation's tests and self-description.
Look for capabilities simplified away, changed editing/source ownership, and
manual or maintenance work shifted to the user. A convenient script is sufficient
only when it serves the intended workflow. Follow the materially affected actions;
for authoring, include persistence through the relevant save/reopen/build or
regeneration path. Existing valid observations can cover unchanged behavior.

Find Agent-detectable mismatches before handing the result to the user. When
editing is authorized, repair them within scope; otherwise report the concrete
finding and its effect on actual work. Explain consequential tradeoffs and useful
alternatives without adding a mandatory reviewer or approval.

Report actionable findings with their conditions and consequences. Use current
passing evidence when still applicable. A corrected historical failure is useful
context; judge the current result. Review stays read-only unless edits were requested.

For Level 2-3, also inspect the change's adopted Grounding, reconciliation, and
required decision records. Resolve current owner, dependency, compatibility,
and parallel-path conflicts before closing the affected change. Apply only the
mechanisms that this change actually adopted.

Finish with the result and material gaps. Update affected durable documentation
when authorized. Ordinary review does not create an archive requirement.
