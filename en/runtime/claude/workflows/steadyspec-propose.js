// SteadySpec propose-flow as deterministic Workflow script.
// Replaces agent-inferred orchestration with explicit phase gating,
// schema-validated structured output, and deterministic routing.
// Enforces: context-archaeology → grill → [debate] → proposal artifact.
//
// Invocation: /steadyspec:propose <intent>
//
// args: { intent: string, projectRoot: string, substrate?: "openspec"|"docs", changeDir?: string, autoMode?: "single"|"cross-verify" }
//   - intent is required (the user's own words for what this change is about)
//   - substrate overrides auto-detection
//   - changeDir explicitly sets the change directory (skips substrate detection)

export const meta = {
  name: 'steadyspec-propose',
  description: 'SteadySpec propose verb as deterministic workflow — context archaeology → grill → debate (conditional) → proposal artifact with schema-validated gates',
  phases: [
    { title: 'Gather', detail: 'Read substrate state, detect change number, fetch project history' },
    { title: 'Archaeology', detail: 'Recover confirmed history when rationale is unclear' },
    { title: 'Grounding', detail: 'Bind the current path, compatibility, falsifier, and novelty burden to source observations' },
    { title: 'Grill', detail: 'Harden the decision tree one question at a time' },
    { title: 'Debate', detail: 'Proposer vs Challenger with blind-spot check' },
    { title: 'Proposal', detail: 'Write proposal artifact with validated fields' },
    { title: 'OpenSpec', detail: 'Generate OpenSpec-compliant artifacts (tasks.md, design.md, specs/) for external projects' },
  ],
}

// === Schemas ===

const SUBSTRATE_STATE_SCHEMA = {
  type: 'object',
  properties: {
    primary: { type: 'string', enum: ['openspec', 'docs', 'meta', 'custom', 'none'] },
    changeDir: { type: 'string' },
    archiveDir: { type: 'string' },
    nextChangeNumber: { type: 'number' },
  },
  required: ['primary', 'changeDir', 'archiveDir', 'nextChangeNumber'],
}

const HISTORY_SCHEMA = {
  type: 'object',
  properties: {
    relatedChanges: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          summary: { type: 'string' },
          relevance: { type: 'string' },
        },
        required: ['id', 'summary'],
      },
    },
    needsArchaeology: { type: 'boolean' },
    archaeologyReason: { type: 'string' },
  },
  required: ['relatedChanges', 'needsArchaeology'],
}

const ARCHAEOLOGY_SCHEMA = {
  type: 'object',
  properties: {
    confirmedFacts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          fact: { type: 'string' },
          source: { type: 'string' },
        },
        required: ['fact', 'source'],
      },
    },
    unknowns: { type: 'array', items: { type: 'string' } },
    staleAssumptions: { type: 'array', items: { type: 'string' } },
    constraints: { type: 'array', items: { type: 'string' } },
  },
  required: ['confirmedFacts', 'unknowns', 'constraints'],
}

const GOVERNANCE_SCHEMA = {
  type: 'object',
  properties: {
    level: { type: 'string', enum: ['level-0', 'level-1', 'level-2', 'level-3'] },
    workClass: {
      type: 'string',
      enum: ['level-0', 'level-1', 'full-governed-existing-system', 'full-governed-greenfield', 'full-governed-non-code'],
    },
    basis: { type: 'string' },
  },
  required: ['level', 'workClass', 'basis'],
}

const OBSERVATION_REF_SCHEMA = { type: 'array', minItems: 1, items: { type: 'string' } }

const GROUNDING_SCHEMA = {
  type: 'object',
  properties: {
    workClass: {
      type: 'string',
      enum: ['full-governed-existing-system', 'full-governed-greenfield', 'full-governed-non-code'],
    },
    affectedBehavior: { type: 'string', minLength: 1 },
    initialEditSurface: { type: 'string', minLength: 1 },
    boundedSourceScope: { type: 'string', minLength: 1 },
    observations: {
      type: 'array', minItems: 1,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          claim: { type: 'string' },
          sourceLocator: { type: 'string' },
          sha256: { type: 'string' },
          observation: { type: 'string' },
        },
        required: ['id', 'claim', 'sourceLocator', 'sha256', 'observation'],
      },
    },
    commitmentGate: {
      type: 'object',
      properties: {
        candidateResponsibility: { type: 'string' },
        strongestCompetingResponsibility: { type: 'string' },
        repositoryProbe: { type: 'string' },
        observationIds: OBSERVATION_REF_SCHEMA,
        outcome: { type: 'string', enum: ['retained', 'revised', 'rejected'] },
        unresolvedRepositoryFacts: { type: 'string' },
        decision: { type: 'string', enum: ['proceed', 'blocked'] },
      },
      required: ['candidateResponsibility', 'strongestCompetingResponsibility', 'repositoryProbe', 'observationIds', 'outcome', 'unresolvedRepositoryFacts', 'decision'],
    },
    dependencyClaims: {
      type: 'array', minItems: 1,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          consumer: { type: 'string' },
          provider: { type: 'string' },
          observationIds: OBSERVATION_REF_SCHEMA,
        },
        required: ['id', 'consumer', 'provider', 'observationIds'],
      },
    },
    humanEscalations: {
      type: 'array', minItems: 1,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          decisionClass: { type: 'string', enum: ['none', 'product', 'domain', 'risk', 'authority'] },
          repositoryWorkCompleted: { type: 'string' },
          whyRepositoryCannotDecide: { type: 'string' },
          decisionNeeded: { type: 'string' },
          status: { type: 'string', enum: ['resolved', 'needs-human'] },
        },
        required: ['id', 'decisionClass', 'repositoryWorkCompleted', 'whyRepositoryCannotDecide', 'decisionNeeded', 'status'],
      },
    },
  },
  required: ['workClass', 'affectedBehavior', 'initialEditSurface', 'boundedSourceScope', 'observations', 'commitmentGate', 'dependencyClaims', 'humanEscalations'],
}

const GRILL_QUESTION_SCHEMA = {
  type: 'object',
  properties: {
    "question": { type: 'string' },
    "category": {
      type: 'string',
      enum: ['boundary', 'evidence', 'stop-condition', 'non-goal', 'safety', 'dependency', 'other'],
    },
    "recommendedAnswer": { type: 'string' },
    "reasoning": { type: 'string' },
    "resolvedBranch": { type: 'string', enum: ['accepted', 'rejected', 'blocked', 'parked'] },
    "newQuestions": { type: 'array', items: { type: 'string' } },
    "parkingLotItem": {
      type: 'object',
      properties: {
        concern: { type: 'string' },
        trigger: { type: 'string' },
        risk: { type: 'string' },
        followUpOwner: { type: 'string' },
      },
    },
    "confidence": { type: 'number' },
    "crossVerifyResult": { type: 'object' },
  },
  required: ['question', 'recommendedAnswer', 'resolvedBranch'],
}

const GRILL_REPORT_SCHEMA = {
  type: 'object',
  properties: {
    resolvedDecisions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          answer: { type: 'string' },
          status: { type: 'string', enum: ['accepted', 'rejected', 'blocked', 'parked'] },
        },
        required: ['question', 'answer', 'status'],
      },
    },
    unresolvedBlockers: { type: 'array', items: { type: 'string' } },
    parkedConcerns: { type: 'array', items: { type: 'string' } },
    triggersDebate: { type: 'boolean' },
    debateReasons: { type: 'array', items: { type: 'string' } },
  },
  required: ['resolvedDecisions', 'triggersDebate'],
}

const GRILL_RECONCILER_SCHEMA = {
  type: 'object',
  properties: {
    divergenceVerdict: { type: 'string', enum: ['agreed', 'diverged', 'partially_diverged'] },
    agentAnswerReferences: { type: 'array', items: { type: 'string' } },
    divergenceSummary: { type: 'string' },
    escalatedBranch: { type: 'string' },
    reconcilerAnswer: { type: 'string' },
    reconciledBranch: { type: 'string' },
  },
  required: ['divergenceVerdict', 'agentAnswerReferences', 'divergenceSummary', 'escalatedBranch', 'reconcilerAnswer', 'reconciledBranch'],
}

const DEBATE_POSITION_SCHEMA = {
  type: 'object',
  properties: {
    approach: { type: 'string' },
    architecture: { type: 'string' },
    implementationBoundary: {
      type: 'object',
      properties: {
        inScope: { type: 'array', items: { type: 'string' } },
        outOfScope: { type: 'array', items: { type: 'string' } },
      },
      required: ['inScope', 'outOfScope'],
    },
    risks: { type: 'array', items: { type: 'string' } },
    assumptions: { type: 'array', items: { type: 'string' } },
  },
  required: ['approach', 'implementationBoundary'],
}

const DEBATE_CHALLENGE_SCHEMA = {
  type: 'object',
  properties: {
    objections: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          flaw: { type: 'string' },
          breakingScenario: { type: 'string' },
          alternative: { type: 'string' },
        },
        required: ['flaw', 'breakingScenario', 'alternative'],
      },
    },
    blindSpots: { type: 'array', items: { type: 'string' } },
    missingEvidence: { type: 'array', items: { type: 'string' } },
  },
  required: ['objections'],
}

const FINDINGS_SCHEMA = {
  type: 'object',
  properties: {
    decision: { type: 'string' },
    basis: { type: 'string' },
    strongestCounterCase: { type: 'string' },
    missingEvidence: { type: 'array', items: { type: 'string' } },
    blindSpotResult: { type: 'string' },
    status: { type: 'string', enum: ['finding', 'contested', 'unverified', 'blocked'] },
    implicationsForApply: { type: 'string' },
  },
  required: ['decision', 'basis', 'status', 'blindSpotResult', 'missingEvidence'],
}

const PROPOSAL_SCHEMA = {
  type: 'object',
  properties: {
    intent: { type: 'string' },
    delegationBoundary: {
      type: 'object',
      properties: {
        authorizedOutcome: { type: 'string', minLength: 1 },
        hardConstraints: { type: 'array', items: { type: 'string' } },
        challengeableAssumptions: { type: 'array', items: { type: 'string' } },
        proposedMeans: { type: 'array', minItems: 1, items: { type: 'string', minLength: 1 } },
        delegatedDecisions: { type: 'array', minItems: 1, items: { type: 'string', minLength: 1 } },
        challengeResolution: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              findingId: { type: 'string' },
              finding: { type: 'string' },
              layer: { type: 'string', enum: ['authorized-outcome', 'hard-constraint', 'assumption', 'means', 'delegated-decision'] },
              owner: { type: 'string', enum: ['user', 'agent', 'shared'] },
              status: { type: 'string', enum: ['resolved', 'unresolved', 'within-delegation'] },
              authorityBasis: { type: 'string', enum: ['human-decision', 'prior-delegation', 'agent-delegation', 'not-required'] },
              authorityRef: { type: 'string' },
              resolution: { type: 'string' },
            },
            required: ['findingId', 'finding', 'layer', 'owner', 'status', 'authorityBasis', 'authorityRef', 'resolution'],
          },
        },
        status: { type: 'string', enum: ['ready', 'needs-human'] },
      },
      required: ['authorizedOutcome', 'hardConstraints', 'challengeableAssumptions', 'proposedMeans', 'delegatedDecisions', 'challengeResolution', 'status'],
    },
    groundingReadiness: {
      type: 'object',
      properties: {
        groundingContract: { type: 'string', enum: ['grounding.md'] },
        groundingStatus: { type: 'string', enum: ['grounded'] },
        groundingFingerprint: { type: 'string' },
        workClass: { type: 'string', enum: ['full-governed-existing-system', 'full-governed-greenfield', 'full-governed-non-code'] },
        behaviorSurface: { type: 'string', minLength: 1 },
        unresolvedGroundingCount: { type: 'number', enum: [0] },
      },
      required: ['groundingContract', 'groundingStatus', 'groundingFingerprint', 'workClass', 'behaviorSurface', 'unresolvedGroundingCount'],
    },
    boundary: {
      type: 'object',
      properties: {
        inScope: { type: 'array', items: { type: 'string' } },
        outOfScope: { type: 'array', items: { type: 'string' } },
      },
      required: ['inScope', 'outOfScope'],
    },
    nonGoals: { type: 'array', items: { type: 'string' } },
    evidenceRequired: { type: 'array', items: { type: 'string' } },
    stopConditions: { type: 'array', items: { type: 'string' } },
    decisionLedger: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          decisionId: { type: 'string' },
          phase: { type: 'string', enum: ['explore', 'propose', 'apply', 'verify', 'archive'] },
          decision: { type: 'string' },
          owner: { type: 'string', enum: ['agent', 'user', 'shared'] },
          riskLevel: { type: 'string', enum: ['low', 'medium', 'high'] },
          riskBasis: { type: 'string' },
          basis: { type: 'string' },
          alternatives: { type: 'array', items: { type: 'string' } },
          reversibility: { type: 'string', enum: ['easy', 'moderate', 'hard', 'irreversible'] },
          proofSignal: { type: 'string' },
          overridePath: { type: 'string' },
          status: { type: 'string', enum: ['proposed', 'accepted', 'overridden', 'superseded'] },
        },
        required: ['decisionId', 'phase', 'decision', 'owner', 'riskLevel', 'riskBasis', 'basis', 'alternatives', 'reversibility', 'overridePath', 'status'],
      },
    },
    riskRouting: {
      type: 'object',
      properties: {
        hardHighRiskTriggers: { type: 'array', items: { type: 'string' } },
        userRoutedDecisions: { type: 'array', items: { type: 'string' } },
        agentOwnedDecisions: { type: 'array', items: { type: 'string' } },
      },
      required: ['hardHighRiskTriggers', 'userRoutedDecisions', 'agentOwnedDecisions'],
    },
    attentionReport: {
      type: 'object',
      properties: {
        mustRead: { type: 'array', items: { type: 'string' } },
        needsGlance: { type: 'array', items: { type: 'string' } },
        collapsedLedger: { type: 'array', items: { type: 'string' } },
      },
      required: ['mustRead', 'needsGlance', 'collapsedLedger'],
    },
    inheritsFrom: { type: 'array', items: { type: 'string' } },
    basis: {
      type: 'object',
      properties: {
        grillRan: { type: 'boolean' },
        debateRan: { type: 'boolean' },
        debateFindingsPath: { type: 'string' },
        archaeologyRan: { type: 'boolean' },
      },
      required: ['grillRan', 'debateRan'],
    },
    unresolvedFields: { type: 'array', items: { type: 'string' } },
  },
  required: ['intent', 'delegationBoundary', 'groundingReadiness', 'boundary', 'evidenceRequired', 'stopConditions', 'decisionLedger', 'riskRouting', 'attentionReport', 'basis'],
}

// BEGIN DELEGATION GATE PURE
function unfinishedDelegationValue(value) {
  const normalized = String(value || "").trim()
  if (!normalized || /^<[^>]+>$/.test(normalized)) return true
  return /^(?:unresolved|unknown|tbd|todo|pending)(?:\b|\s*:)/i.test(normalized)
    || /^not\s+(?:recorded|yet\s+(?:known|decided|resolved)|determined)\b/i.test(normalized)
}

function authorityRefParts(value) {
  const normalized = String(value || "").trim()
  if (unfinishedDelegationValue(normalized) || /^(?:none|n\/a|not-required)$/i.test(normalized)) return null
  const hash = normalized.indexOf("#")
  if (hash <= 0 || hash !== normalized.lastIndexOf("#")) return null
  const artifactPath = normalized.slice(0, hash)
  const anchor = normalized.slice(hash + 1)
  const segments = artifactPath.split("/")
  if (!artifactPath.endsWith(".md") || artifactPath.startsWith("/") || artifactPath.includes("\\") || /^[A-Za-z]:/.test(artifactPath)) return null
  if (segments.some((segment) => !segment || segment === "." || segment === ".." || !/^[A-Za-z0-9._-]+$/.test(segment) || /[. ]$/.test(segment) || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(segment))) return null
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(anchor)) return null
  return { artifactPath, anchor }
}

function concreteAuthorityRef(value) {
  return authorityRefParts(value) !== null
}

function docsProposalSchemaPrefix(substrate) {
  return substrate === "docs" ? "schemaVersion: 2\n\n" : ""
}

function canonicalActiveChangePath(value) {
  const raw = String(value || "")
  if (!raw || raw !== raw.trim() || raw.includes("\\") || raw.startsWith("/") || /^[A-Za-z]:/.test(raw)) return null
  const segments = raw.split("/")
  if (segments.some((segment) => !segment
    || segment === "."
    || segment === ".."
    || segment.endsWith(".")
    || segment.endsWith(" ")
    || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(segment)
    || !/^[A-Za-z0-9._-]+$/.test(segment))) return null
  return segments.join("/")
}

function deriveActiveChangeIdentity(changeId, substrate, explicitChangeBase, observedChangeRoot) {
  const id = canonicalActiveChangePath(changeId)
  if (!id || id.includes("/")) return { ok: false, errors: ["active-change-id-invalid"] }
  const builtInBases = { openspec: "openspec/changes", docs: "docs/changes", meta: ".meta/changes" }
  let baseRaw = builtInBases[substrate]
  if (substrate === "custom") {
    baseRaw = explicitChangeBase
    const customBase = canonicalActiveChangePath(baseRaw)
    if (!customBase) return { ok: false, errors: ["active-custom-base-required"] }
    if (Object.values(builtInBases).some((reserved) => customBase.toLowerCase() === reserved.toLowerCase() || customBase.toLowerCase().startsWith(`${reserved.toLowerCase()}/`))) {
      return { ok: false, errors: ["active-custom-base-reserved"] }
    }
  }
  if (!baseRaw) return { ok: false, errors: ["active-substrate-invalid"] }
  const base = canonicalActiveChangePath(baseRaw)
  const observed = canonicalActiveChangePath(observedChangeRoot)
  if (!base || !observed) return { ok: false, errors: ["active-change-path-invalid"] }
  const activeRoot = `${base}/${id}`
  if (substrate === "custom" && Object.values(builtInBases).some((reserved) => activeRoot.toLowerCase() === reserved.toLowerCase() || activeRoot.toLowerCase().startsWith(`${reserved.toLowerCase()}/`))) {
    return { ok: false, errors: ["active-custom-root-reserved"] }
  }
  if (observed !== activeRoot) return { ok: false, errors: ["active-change-root-mismatch"] }
  return {
    ok: true,
    changeId: id,
    changeBase: base,
    activeRoot,
    proposalPath: `${activeRoot}/proposal.md`,
    evidencePath: `${activeRoot}/evidence.md`,
    checkpointPath: `${activeRoot}/trust-checkpoint.md`,
    handoffPath: `${activeRoot}/handoff-snapshot.md`,
    errors: [],
  }
}

function activeChangeContextErrors(context, identity, options = {}) {
  if (!identity || !identity.ok) return [...(identity?.errors || ["active-change-identity-missing"])]
  const errors = []
  if (context?.changeId !== identity.changeId) errors.push("context-change-id-mismatch")
  if (context?.changeDir !== identity.activeRoot) errors.push("context-change-root-mismatch")
  if (context?.proposalPath !== identity.proposalPath) errors.push("context-proposal-path-mismatch")
  if (context?.evidencePath !== identity.evidencePath) errors.push("context-evidence-path-mismatch")
  if (options.requireCheckpoint && context?.checkpointPath !== identity.checkpointPath) errors.push("context-checkpoint-path-mismatch")
  if (context?.checkpointPath && context.checkpointPath !== identity.checkpointPath) errors.push("context-checkpoint-path-mismatch")
  if (context?.handoffPath && context.handoffPath !== identity.handoffPath) errors.push("context-handoff-path-mismatch")
  return [...new Set(errors)]
}

function delegationBoundaryReadbackErrors(expected, observed) {
  const normalize = (value) => ({
    authorizedOutcome: String(value?.authorizedOutcome || ""),
    hardConstraints: Array.isArray(value?.hardConstraints) ? value.hardConstraints.map(String) : [],
    challengeableAssumptions: Array.isArray(value?.challengeableAssumptions) ? value.challengeableAssumptions.map(String) : [],
    proposedMeans: Array.isArray(value?.proposedMeans) ? value.proposedMeans.map(String) : [],
    delegatedDecisions: Array.isArray(value?.delegatedDecisions) ? value.delegatedDecisions.map(String) : [],
    challengeResolution: Array.isArray(value?.challengeResolution) ? value.challengeResolution.map((row) => ({
      findingId: String(row?.findingId || ""), finding: String(row?.finding || ""), layer: String(row?.layer || ""), owner: String(row?.owner || ""),
      status: String(row?.status || ""), authorityBasis: String(row?.authorityBasis || ""), authorityRef: String(row?.authorityRef || ""), resolution: String(row?.resolution || ""),
    })) : [],
    status: String(value?.status || ""),
  })
  return JSON.stringify(normalize(expected)) === JSON.stringify(normalize(observed)) ? [] : ["delegation-boundary-readback-mismatch"]
}

function delegationGateErrors(boundary, requireReady) {
  const errors = []
  if (!boundary || typeof boundary !== "object") return ["delegation-boundary-missing"]
  if (requireReady && boundary.status !== "ready") errors.push("delegation-status-not-ready")
  if (requireReady && unfinishedDelegationValue(boundary.authorizedOutcome)) errors.push("authorized-outcome-not-concrete")
  const hardConstraints = Array.isArray(boundary.hardConstraints) ? boundary.hardConstraints : []
  const challengeableAssumptions = Array.isArray(boundary.challengeableAssumptions) ? boundary.challengeableAssumptions : []
  const proposedMeans = Array.isArray(boundary.proposedMeans) ? boundary.proposedMeans : []
  const delegatedDecisions = Array.isArray(boundary.delegatedDecisions) ? boundary.delegatedDecisions : []
  if (requireReady && (hardConstraints.length === 0 || hardConstraints.some(unfinishedDelegationValue))) errors.push("hard-constraints-not-concrete")
  if (requireReady && (challengeableAssumptions.length === 0 || challengeableAssumptions.some(unfinishedDelegationValue))) errors.push("challengeable-assumptions-not-concrete")
  if (requireReady && (proposedMeans.length === 0 || proposedMeans.some(unfinishedDelegationValue))) errors.push("proposed-means-not-concrete")
  if (requireReady && (delegatedDecisions.length === 0 || delegatedDecisions.some(unfinishedDelegationValue))) errors.push("delegated-decisions-not-concrete")
  const resolutions = Array.isArray(boundary.challengeResolution) ? boundary.challengeResolution : []
  for (const row of resolutions) {
    const id = row && row.findingId ? row.findingId : "unknown"
    if (!row || typeof row !== "object") {
      errors.push(`${id}:challenge-resolution-invalid`)
      continue
    }
    if ([row.findingId, row.finding, row.resolution].some(unfinishedDelegationValue)) errors.push(`${id}:unfinished-challenge-resolution`)
    if (requireReady && row.status === "unresolved") errors.push(`${id}:challenge-unresolved`)
    const coreLayer = row.layer === "authorized-outcome" || row.layer === "hard-constraint"
    if (coreLayer && row.status === "resolved") {
      if (!["user", "shared"].includes(row.owner) || row.authorityBasis !== "human-decision" || !concreteAuthorityRef(row.authorityRef)) {
        errors.push(`${id}:core-change-without-human-decision`)
      }
    } else if (coreLayer && row.status === "within-delegation") {
      if (row.authorityBasis !== "prior-delegation" || !concreteAuthorityRef(row.authorityRef)) errors.push(`${id}:core-change-without-prior-delegation`)
    } else if (row.status !== "unresolved") {
      if (row.authorityBasis === "not-required" || !concreteAuthorityRef(row.authorityRef)) errors.push(`${id}:resolved-challenge-without-authority-ref`)
    }
  }
  return [...new Set(errors)]
}

function archiveDelegationGate(boundary, trustCheckpoint) {
  const delegationErrors = delegationGateErrors(boundary, true)
  const trust = trustCheckpoint && typeof trustCheckpoint === "object"
    ? trustCheckpoint
    : { present: false, delegationReview: "missing", recommendedNext: "missing", sourcePath: "" }
  const trustErrors = []
  if (trust.present !== true) trustErrors.push("trust-checkpoint-missing")
  for (const [field, value] of Object.entries({
    "intent-match": trust.intentMatch,
    "delegation-review": trust.delegationReview,
    "evidence-credibility": trust.evidenceCredibility,
    "risk-routing-review": trust.riskRoutingReview,
    "debt-fallback-visibility": trust.debtFallbackVisibility,
  })) if (value !== "pass") trustErrors.push(`${field}-${value || "missing"}`)
  if (trust.recommendedNext !== "archive") trustErrors.push(`trust-recommended-next-${trust.recommendedNext || "missing"}`)
  return { gateFailed: delegationErrors.length > 0 || trustErrors.length > 0, delegationErrors, trustErrors, trust }
}

function finalizeDelegationCheckpoint(initialErrors, checkpoint) {
  const next = {
    ...checkpoint,
    pendingUserDecisions: [...(checkpoint.pendingUserDecisions || [])],
    evidenceGaps: [...(checkpoint.evidenceGaps || [])],
  }
  const gateValues = [next.intentMatch, next.delegationReview, next.evidenceCredibility, next.riskRoutingReview, next.debtFallbackVisibility]
  const hardBlocked = gateValues.some((value) => value === "blocked" || value === "misclassified")
  const pendingDecision = next.pendingUserDecisions.length > 0
  const gateFailed = (initialErrors || []).length > 0 || hardBlocked || pendingDecision
  if (gateFailed) {
    if ((initialErrors || []).length > 0) {
      next.intentMatch = "blocked"
      next.delegationReview = "blocked"
    }
    const reOpen = (initialErrors || []).length > 0 || [next.intentMatch, next.delegationReview, next.riskRoutingReview].some((value) => value === "blocked" || value === "misclassified")
    next.recommendedNext = reOpen ? "re-open-intent" : "stop"
    const reason = `Trust gate failed: ${[...(initialErrors || []), ...(hardBlocked ? ["blocked-or-misclassified-trust-dimension"] : []), ...(pendingDecision ? ["pending-user-decision"] : [])].join(", ")}.`
    if (!next.pendingUserDecisions.includes(reason)) next.pendingUserDecisions.push(reason)
  } else if (next.recommendedNext === "archive" && gateValues.some((value) => value !== "pass")) {
    next.recommendedNext = "continue"
    const reason = "Archive was withheld because every persisted trust dimension must pass; gaps remain visible."
    if (!next.evidenceGaps.includes(reason)) next.evidenceGaps.push(reason)
  }
  return { gateFailed, checkpoint: next }
}
// END DELEGATION GATE PURE

// BEGIN DELEGATION ARTIFACT CHECK
const DELEGATION_CHECK_OBSERVATION_SCHEMA = {
  type: 'object',
  properties: {
    executedArgv: { type: 'array', items: { type: 'string' } },
    exitCode: { type: 'number' },
    stdout: { type: 'string' },
    stderr: { type: 'string' },
    extraCommands: { type: 'boolean' },
  },
  required: ['executedArgv', 'exitCode', 'stdout', 'stderr', 'extraCommands'],
}

async function runDelegationArtifactCheck(changeRoot, artifactPhase, workflowPhase) {
  const argv = ['steadyspec', 'delegation-check', '--change', changeRoot, '--phase', artifactPhase, '--json']
  const expectedChangePath = String(changeRoot || '').replace(/\\/g, '/').replace(/^\.\//, '')
  const observation = await agent(
    `Execute exactly one read-only SteadySpec process without a shell.\n\nEXACT ARGV JSON:\n${JSON.stringify(argv)}\n\nDo not write files and do not run any other command. Return exact argv, exit code, stdout, stderr, and extraCommands=true if anything else ran.`,
    { label: `delegation-artifact-${artifactPhase}`, phase: workflowPhase, schema: DELEGATION_CHECK_OBSERVATION_SCHEMA },
  )
  const errors = []
  if (!observation || JSON.stringify(observation.executedArgv) !== JSON.stringify(argv)) errors.push('delegation-check-argv-mismatch')
  if (observation?.extraCommands !== false) errors.push('delegation-check-extra-command')
  if (String(observation?.stderr || '').trim()) errors.push('delegation-check-stderr-not-empty')
  let report = null
  try { report = JSON.parse(observation?.stdout || '') } catch (error) { errors.push('delegation-check-json-invalid') }
  if (observation?.exitCode !== 0 || report?.ok !== true) errors.push('delegation-check-not-ready')
  if (report?.phase !== artifactPhase) errors.push('delegation-check-phase-mismatch')
  if (report?.changePath !== expectedChangePath) errors.push('delegation-check-change-identity-mismatch')
  if (!Array.isArray(report?.results) || !Array.isArray(report?.authorityArtifacts)) errors.push('delegation-check-report-shape-invalid')
  if (typeof report?.proposalContent !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(report?.proposalSha256 || '') || !report?.delegationBoundary || typeof report.delegationBoundary !== 'object') errors.push('delegation-check-proposal-readback-invalid')
  if (['verify', 'archive'].includes(artifactPhase) && (!report?.trustGates || typeof report.trustGates !== 'object' || !/^sha256:[a-f0-9]{64}$/.test(report?.trustSha256 || ''))) errors.push('delegation-check-trust-readback-invalid')
  if (!/^sha256:[a-f0-9]{64}$/.test(report?.artifactFingerprint || '')) errors.push('delegation-check-fingerprint-invalid')
  return { ok: errors.length === 0, errors, report, observationBoundary: 'model-independent-process-readback-observed-by-agent-not-host-attestation' }
}
// END DELEGATION ARTIFACT CHECK

// BEGIN GROUNDING PREPARE OBSERVATION
async function runGroundingPrepare(changeRoot, workflowPhase) {
  // Exact CLI shape: steadyspec grounding prepare --change <path> --phase proposal --json
  const argv = ['steadyspec', 'grounding', 'prepare', '--change', changeRoot, '--phase', 'proposal', '--json']
  const expectedChangePath = String(changeRoot || '').replace(/\\/g, '/').replace(/^\.\//, '')
  const observation = await agent(
    `Execute exactly one SteadySpec process without a shell. It validates grounding.md and atomically writes grounding-lock.json only on success.\n\nEXACT ARGV JSON:\n${JSON.stringify(argv)}\n\nDo not edit artifacts and do not run any other command. Return exact argv, exit code, stdout, stderr, and extraCommands=true if anything else ran.`,
    { label: 'grounding-prepare-proposal', phase: workflowPhase, schema: DELEGATION_CHECK_OBSERVATION_SCHEMA },
  )
  const errors = []
  if (!observation || JSON.stringify(observation.executedArgv) !== JSON.stringify(argv)) errors.push('grounding-prepare-argv-mismatch')
  if (observation?.extraCommands !== false) errors.push('grounding-prepare-extra-command')
  if (String(observation?.stderr || '').trim()) errors.push('grounding-prepare-stderr-not-empty')
  let report = null
  try { report = JSON.parse(observation?.stdout || '') } catch (error) { errors.push('grounding-prepare-json-invalid') }
  if (observation?.exitCode !== 0 || report?.ok !== true || report?.wrote !== true) errors.push('grounding-prepare-not-ready')
  if (report?.phase !== 'proposal') errors.push('grounding-prepare-phase-mismatch')
  if (report?.changePath !== expectedChangePath) errors.push('grounding-prepare-change-identity-mismatch')
  if (!Array.isArray(report?.results) || !report?.lock || typeof report.lock !== 'object') errors.push('grounding-prepare-report-shape-invalid')
  if (!/^sha256:[a-f0-9]{64}$/.test(report?.lock?.groundingFingerprint || '')) errors.push('grounding-prepare-fingerprint-invalid')
  if (report?.lock?.unresolvedGroundingCount !== 0) errors.push('grounding-prepare-unresolved')
  return {
    ok: errors.length === 0,
    errors,
    report,
    groundingFingerprint: report?.lock?.groundingFingerprint || null,
    workClass: report?.lock?.workClass || null,
    affectedBehavior: report?.lock?.affectedBehavior || null,
    unresolvedGroundingCount: report?.lock?.unresolvedGroundingCount,
    observationBoundary: 'machine structure-source-freshness-and-binding-check-not-semantic-understanding-or-best-design-proof',
  }
}
// END GROUNDING PREPARE OBSERVATION

// BEGIN DELEGATION PATH PREFLIGHT
async function runDelegationPathPreflight(identity, substrate, workflowPhase) {
  const argv = [
    'steadyspec', 'delegation-path-check',
    '--change-id', identity.changeId,
    '--substrate', substrate,
    '--change-root', identity.activeRoot,
  ]
  if (substrate === 'custom') argv.push('--change-base', identity.changeBase)
  argv.push('--json')
  const observation = await agent(
    `Execute exactly one read-only SteadySpec process without a shell before any proposal artifact write.\n\nEXACT ARGV JSON:\n${JSON.stringify(argv)}\n\nDo not write files and do not run any other command. Return exact argv, exit code, stdout, stderr, and extraCommands=true if anything else ran.`,
    { label: 'delegation-path-preflight', phase: workflowPhase, schema: DELEGATION_CHECK_OBSERVATION_SCHEMA },
  )
  const errors = []
  if (!observation || JSON.stringify(observation.executedArgv) !== JSON.stringify(argv)) errors.push('delegation-path-check-argv-mismatch')
  if (observation?.extraCommands !== false) errors.push('delegation-path-check-extra-command')
  if (String(observation?.stderr || '').trim()) errors.push('delegation-path-check-stderr-not-empty')
  let report = null
  try { report = JSON.parse(observation?.stdout || '') } catch (error) { errors.push('delegation-path-check-json-invalid') }
  if (observation?.exitCode !== 0 || report?.ok !== true) errors.push('delegation-path-check-not-ready')
  if (report?.phase !== 'path-preflight') errors.push('delegation-path-check-phase-mismatch')
  if (report?.changeId !== identity.changeId || report?.substrate !== substrate || report?.changeBase !== identity.changeBase || report?.activeRoot !== identity.activeRoot) errors.push('delegation-path-check-identity-mismatch')
  if (!Array.isArray(report?.results) || !Array.isArray(report?.linkedComponents)) errors.push('delegation-path-check-report-shape-invalid')
  if ((report?.linkedComponents || []).length > 0) errors.push('delegation-path-check-linked-component')
  if (!/^sha256:[a-f0-9]{64}$/.test(report?.pathIdentityFingerprint || '')) errors.push('delegation-path-check-fingerprint-invalid')
  return { ok: errors.length === 0, errors, report, observationBoundary: 'model-independent-pre-write-path-readback-observed-by-agent-not-host-attestation-or-race-prevention' }
}
// END DELEGATION PATH PREFLIGHT

const OPENSPEC_TASKS_SCHEMA = {
  type: 'object',
  properties: {
    tasks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          heading: { type: 'string' },
          items: { type: 'array', items: { type: 'string' } },
        },
        required: ['heading', 'items'],
      },
    },
  },
  required: ['tasks'],
}

const OPENSPEC_DESIGN_SCHEMA = {
  type: 'object',
  properties: {
    architecture: { type: 'string' },
    keyDecisions: { type: 'array', items: { type: 'string' } },
    tradeoffs: { type: 'array', items: { type: 'string' } },
    constraints: { type: 'array', items: { type: 'string' } },
    risks: { type: 'array', items: { type: 'string' } },
  },
  required: ['architecture', 'keyDecisions'],
}

const OPENSPEC_SPEC_SCHEMA = {
  type: 'object',
  properties: {
    specs: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          filename: { type: 'string' },
          content: { type: 'string' },
        },
        required: ['filename', 'content'],
      },
    },
  },
  required: ['specs'],
}

// === Helpers ===

const HIGH_RISK_KEYWORDS = [
  'architecture', 'data model', 'schema', 'migration',
  'public api', 'api', 'interface', 'security', 'auth',
  'authentication', 'authorization', 'encryption',
]

const MAX_GRILL_DEPTH = 5
const MAX_AGENT_CALLS = 40

function touchesHighRiskArea(intent, archaeology) {
  const text = (intent + ' ' + JSON.stringify(archaeology || {})).toLowerCase()
  return HIGH_RISK_KEYWORDS.some(kw => text.includes(kw))
}

function countNamedFiles(text) {
  return (text?.match(/\b[\w.-]+\.[A-Za-z0-9]+\b/g) || []).length
}

function isTrivialChange(intent, boundaryDecision = null) {
  if (countNamedFiles(intent) > 3) return false

  const expansive = /\b(all|every|multiple|many|several|each|restructure|reorganize)\b/i
  if (expansive.test(intent)) return false

  if (boundaryDecision && countNamedFiles(boundaryDecision.answer || '') > 3) {
    return false
  }

  const trivial = /^(fix typo|doc-only|doc update|readme|changelog|comment|format|cleanup import|remove dead code)\b/i
  return trivial.test(intent.trim())
}

function migrateEvidenceFormat(evidenceContent) {
  if (!evidenceContent) {
    return {
      format: 'absent',
      migrated: false,
      notes: ['No evidence.md content supplied during propose gather.'],
    }
  }
  if (evidenceContent.includes('| Field | Value |')) {
    return {
      format: 'table',
      migrated: false,
      notes: ['Evidence already uses the structured table format.'],
    }
  }
  return {
    format: 'legacy-freeform',
    migrated: true,
    notes: ['Treat missing structured fields as evidence-migration-unavailable.'],
  }
}

function parkDepthQuestions(newQuestions, sourceQuestion, parkedConcerns) {
  for (const question of newQuestions || []) {
    parkedConcerns.push(JSON.stringify({
      concern: question,
      trigger: 'depth-cap-exceeded',
      risk: `Question discovered after max grill depth while resolving: ${sourceQuestion}`,
      followUpOwner: 'future apply/re-propose',
    }))
  }
}

function slugFromIntent(intent) {
  return intent
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60)
}

// === Main ===

const intent = args.intent || null
const root = args.projectRoot || '.'
const forcedSubstrate = args.substrate || null

if (!intent) {
  log('ERROR: intent is required for propose. Pass args.intent with the user\'s change description.')
  return { error: 'missing-intent', help: 'Provide an intent string describing the change.' }
}

const autoMode = args.autoMode || 'single'

log(`Intent: "${intent}"`)

// ─── PHASE: Gather ───
phase('Gather')

const explicitChangeDir = args.changeDir || null
const evidenceMigration = migrateEvidenceFormat(null)

const state = await agent(
  `Determine the project state for a new proposal at ${root}.

   1. Determine changeDir (priority order):
      ${explicitChangeDir ? `a) USE explicitly provided changeDir: "${explicitChangeDir}". Set primary="custom", changeDir="${explicitChangeDir}", archiveDir="${explicitChangeDir}/archive". Skip all detection.` : 'a) No explicit changeDir provided.'}
      b) Read .steadyspec/substrate.json if present. Use only a recorded built-in
         openspec/docs/meta substrate. A recorded custom changeDir is context
         only: custom routing requires args.changeDir on every invocation.
      c) Auto-detect: openspec/ → primary="openspec", changeDir="openspec/changes".
         docs/changes/ with NNN-* → primary="docs", changeDir="docs/changes".
         .meta/changes/ → primary="meta", changeDir=".meta/changes".
         Otherwise → primary="docs", changeDir="docs/changes".
      ${forcedSubstrate ? `NOTE: User forced substrate type to "${forcedSubstrate}". Use this for primary but still respect explicit changeDir if set.` : ''}

   2. Determine the next change number:
      - For NNN-prefix substrates (openspec, docs): find the highest NNN in changeDir (excluding archive/), add 1. Start at 001 if no prior changes.
      - For non-NNN substrates (meta): use 0 as placeholder (the substrate uses descriptive slugs).

   3. Set archiveDir = changeDir + "/archive".

   Legacy evidence migration rule from ARTIFACT_CONTRACT.md:
   ${JSON.stringify(evidenceMigration)}
   If any related evidence.md is read while gathering history, detect whether it
   contains "| Field | Value |". Missing header means legacy free-form evidence;
   preserve it and mark unavailable structured fields as
   "evidence-migration-unavailable".

   Output: primary, changeDir, archiveDir, nextChangeNumber.`,
  { label: 'gather-state', phase: 'Gather', schema: SUBSTRATE_STATE_SCHEMA }
)

if (!state) {
  return { error: 'state-detection-failed' }
}

const substrate = explicitChangeDir ? 'custom' : (forcedSubstrate || state.primary)
const changeNumber = String(state.nextChangeNumber).padStart(3, '0')
const slug = slugFromIntent(intent)
const changeId = `${changeNumber}-${slug}`
const proposalDir = `${state.changeDir}/${changeId}`
const activeIdentity = deriveActiveChangeIdentity(changeId, substrate, explicitChangeDir, proposalDir)
if (!activeIdentity.ok || activeIdentity.activeRoot !== proposalDir) {
  return {
    error: 'active-change-identity-mismatch',
    status: 'blocked',
    changeId,
    identityErrors: activeIdentity.errors,
    activeIdentity,
    recommendedNext: 'Stop before writing proposal artifacts. Restore the exact code-owned substrate/change base identity.',
  }
}

const delegationPathPreflight = await runDelegationPathPreflight(activeIdentity, substrate, 'Gather')
if (!delegationPathPreflight.ok) {
  return {
    error: 'delegation-path-preflight-failed',
    status: 'blocked',
    changeId,
    activeIdentity,
    delegationPathPreflight,
    recommendedNext: 'Stop before every proposal artifact write. Remove linked/junction path components or restore the exact contained substrate/change identity, then start a new proposal run.',
  }
}

log(`Substrate: ${substrate} | Change ID: ${changeId} | Dir: ${proposalDir}`)

// Fetch project history
const history = await agent(
  `Search for prior changes relevant to intent: "${intent}"

   Project root: ${root}
   Archive index: ${state.archiveDir}/
   Active changes: ${state.changeDir}/

   1. Read the archive index and scan for changes mentioning keywords from the intent.
   2. Read proposal.md summaries for the 1-3 most related prior changes.
   3. Determine if context-archaeology is needed:
      - The intent mentions code areas with potentially unclear history
      - Prior changes suggest conflicting or unclear decisions
      - There are known unknowns in the affected code area

   Flag needsArchaeology=true only when there is genuine historical uncertainty.
   Do not flag for routine changes in well-documented areas.`,
  { label: 'fetch-history', phase: 'Gather', schema: HISTORY_SCHEMA }
)

const inheritsFrom = (history?.relatedChanges || []).map(c => c.id)
log(`Related prior changes: ${inheritsFrom.length > 0 ? inheritsFrom.join(', ') : 'none'}`)
if (history?.needsArchaeology) {
  log(`Archaeology needed: ${history.archaeologyReason}`)
}

// ─── PHASE: Archaeology (conditional) ───
const governance = await agent(
  `Classify the requested work for SteadySpec governance.

   Intent: ${intent}
   Project root: ${root}
   Related changes: ${JSON.stringify(history?.relatedChanges || [])}

   Use level-0/level-1 only for genuinely light, local, reversible work that
   does not need a governed proposal. A formal change with meaningful behavior,
   compatibility, public/runtime interface, owner/dependency, data, migration,
   security, or multi-layer consequences is level-2 or level-3.

   For level-2/level-3 choose exactly one workClass:
   - full-governed-existing-system when current behavior/structure exists;
   - full-governed-greenfield when the repository has an integration boundary
     but the proposed behavior/responsibility is absent;
   - full-governed-non-code for consequential non-code work.

   Return level, workClass, and a concrete basis.`,
  { label: 'classify-governance', phase: 'Gather', schema: GOVERNANCE_SCHEMA },
)

if (!governance) return { error: 'governance-classification-failed', status: 'blocked' }
const lightWork = governance.level === 'level-0' || governance.level === 'level-1'
if (lightWork) {
  if (governance.workClass !== governance.level) {
    return { error: 'governance-work-class-mismatch', status: 'blocked', governance }
  }
  return {
    changeId,
    status: 'light-path',
    governance,
    delegationPathPreflight,
    artifactWrites: 0,
    recommendedNext: 'Use the Level 0-1 task-and-proof path; do not create a full Grounding Contract merely to satisfy propose.',
  }
}
if (!['level-2', 'level-3'].includes(governance.level) || !String(governance.workClass).startsWith('full-governed-')) {
  return { error: 'governance-work-class-mismatch', status: 'blocked', governance }
}

let archaeology = null

if (history?.needsArchaeology) {
  phase('Archaeology')

  archaeology = await agent(
    `Run context archaeology for intent: "${intent}"

     Project root: ${root}
     Related changes: ${JSON.stringify(history.relatedChanges)}

     Using git log, file history, prior proposal/archive records, and doc references:
     1. List confirmed facts with source links (file paths, commit hashes, change IDs).
     2. List unknowns separately — things the record doesn't explain.
     3. Convert confirmed history into constraints for the proposal.
     4. Identify stale assumptions (things that were true but may no longer be).
     5. Keep guesses out. Unknown history stays labeled as unknown.`,
    { label: 'archaeology', phase: 'Archaeology', schema: ARCHAEOLOGY_SCHEMA }
  )

  if (archaeology) {
    log(`Archaeology: ${archaeology.confirmedFacts.length} confirmed, ${archaeology.unknowns.length} unknown, ${archaeology.constraints.length} constraints`)

    // Write context.md (archaeology results) as separate artifact
    const contextMd = `# Context Archaeology

## Confirmed Facts

${archaeology.confirmedFacts.map(f => `- **${f.fact}** (source: ${f.source})`).join('\n')}

${archaeology.unknowns.length > 0 ? `## Unknowns\n${archaeology.unknowns.map(u => `- ${u}`).join('\n')}\n` : ''}
${archaeology.staleAssumptions?.length > 0 ? `## Stale Assumptions\n${archaeology.staleAssumptions.map(s => `- ${s}`).join('\n')}\n` : ''}

## Constraints Carried Forward

${archaeology.constraints.map(c => `- ${c}`).join('\n')}
`
    await agent(
      `Write the following context.md content to ${proposalDir}/context.md using the Write tool. Do not modify — write exactly as provided.\n\n${contextMd}`,
      { label: 'write-context', phase: 'Archaeology' }
    )
    log(`context.md written to ${proposalDir}/context.md`)
  }
}

// ─── PHASE: Grill ───
phase('Grounding')

const grounding = await agent(
  `Build the pre-proposal Grounding Contract for this full-governed change.

   INTENT: ${intent}
   PROJECT ROOT: ${root}
   ACTIVE CHANGE: ${proposalDir}
   WORK CLASS: ${governance.workClass}
   RELATED CHANGES: ${JSON.stringify(history?.relatedChanges || [])}
   HISTORY CONTEXT: ${archaeology ? JSON.stringify(archaeology) : 'No additional history archaeology was required.'}

   Inspect the repository with tools before returning. Do not ask the human for
   repository-discoverable modules, owners, data paths, symbols, callers, or
   compatibility behavior.

   Requirements:
   1. Bound the smallest affected end-to-end source scope. For existing-system
      work inspect beyond the named file unless it is genuinely contained; in
      that case initialEditSurface begins \`single-file-contained:\` and gives a
      source-backed reason.
   2. Every evidence row uses a repository-relative path, path:lines,
      path#literal=value, or path#symbol=value locator plus the actual raw
      SHA-256. Record a concrete claim and current observation; citation count
      and prose length are not quality signals.
   3. Name the candidate responsibility and its strongest competing
      responsibility. Run a repository probe capable of moving that choice,
      bind its evidence IDs, and record retained/revised/rejected.
   4. Record each consequential dependency with separate consumer and provider
      values plus evidence IDs. Do not encode direction as persuasive prose.
   5. Inspect current compatibility behavior and existing seams when they are
      consequential to this change, but do not manufacture a universal case
      matrix or novelty record.
   6. If a consequential repository fact remains unresolved, set the
      commitment decision to blocked and name the fact. Continue repository
      investigation; do not ask the human to supply it.
   7. Human escalation is allowed only for a source-irreducible product,
      domain, risk, or authority decision. Record the repository work already
      completed, why source cannot decide, and the exact decision needed. A
      needs-human row blocks readiness and should be surfaced as one
      consolidated question with evidence, recommendation, and impact.
   8. If no human decision remains, return one sentinel with id=none,
      decisionClass=none, whyRepositoryCannotDecide=none,
      decisionNeeded=none, and status=resolved.

   This record is a bounded interpretation input, not a claim that the design
   is best or semantically proven.`,
  { label: 'build-grounding', phase: 'Grounding', schema: GROUNDING_SCHEMA },
)

if (!grounding) return { error: 'grounding-composition-failed', status: 'blocked', governance }
if (grounding.workClass !== governance.workClass) {
  return { error: 'grounding-work-class-mismatch', status: 'blocked', governance, observedWorkClass: grounding.workClass }
}
if (!grounding.commitmentGate || (grounding.workClass === 'full-governed-existing-system'
    && (!Array.isArray(grounding.dependencyClaims) || grounding.dependencyClaims.length === 0))) {
  return { error: 'grounding-hard-gate-missing', status: 'blocked', governance }
}
const groundingNeedsHuman = (grounding.humanEscalations || []).some(item => item.status === 'needs-human')
if (grounding.commitmentGate.decision !== 'proceed'
    || String(grounding.commitmentGate.unresolvedRepositoryFacts || '').trim().toLowerCase() !== 'none'
    || groundingNeedsHuman) {
  return {
    error: groundingNeedsHuman ? 'grounding-human-decision-required' : 'grounding-repository-investigation-incomplete',
    status: 'blocked',
    governance,
    grounding,
    recommendedNext: groundingNeedsHuman
      ? 'Surface one consolidated source-irreducible human decision with evidence, recommendation, and impact.'
      : 'Continue repository investigation. Do not ask the human for the unresolved technical fact and do not write a ready proposal.',
  }
}

const groundingCell = (value) => String(value ?? '').replaceAll('|', '&#124;').replaceAll('\r', '').replaceAll('\n', '<br>')
const groundingRefs = (values) => (values || []).map(groundingCell).join(', ')
const groundingTitle = groundingCell(intent).replaceAll('<br>', ' ')
const groundingMd = `schemaVersion: 3
groundingContractVersion: 3

# Grounding Contract: ${groundingTitle}

This is a bounded current-system interpretation input. It does not prove
semantic understanding, best-design selection, human acceptance, or general
effectiveness.

## Grounding Scope

| Field | Value |
|---|---|
| Work class | ${groundingCell(grounding.workClass)} |
| Affected behavior | ${groundingCell(grounding.affectedBehavior)} |
| Initial edit surface | ${groundingCell(grounding.initialEditSurface)} |
| Bounded source scope | ${groundingCell(grounding.boundedSourceScope)} |
| Grounding Status | grounded |

## Repository Evidence

| ID | Claim | Source locator | SHA-256 | Observation |
|---|---|---|---|---|
${grounding.observations.map(item => `| ${groundingCell(item.id)} | ${groundingCell(item.claim)} | \`${groundingCell(item.sourceLocator)}\` | \`${groundingCell(item.sha256)}\` | ${groundingCell(item.observation)} |`).join('\n')}

## Commitment Gate

| Field | Value |
|---|---|
| Candidate responsibility | ${groundingCell(grounding.commitmentGate.candidateResponsibility)} |
| Strongest competing responsibility | ${groundingCell(grounding.commitmentGate.strongestCompetingResponsibility)} |
| Repository probe | ${groundingCell(grounding.commitmentGate.repositoryProbe)} |
| Observation IDs | ${groundingRefs(grounding.commitmentGate.observationIds)} |
| Outcome | ${groundingCell(grounding.commitmentGate.outcome)} |
| Unresolved repository facts | ${groundingCell(grounding.commitmentGate.unresolvedRepositoryFacts)} |
| Decision | ${groundingCell(grounding.commitmentGate.decision)} |

## Dependency Claims

| ID | Consumer | Provider | Observation IDs |
|---|---|---|---|
${grounding.dependencyClaims.map(item => `| ${groundingCell(item.id)} | ${groundingCell(item.consumer)} | ${groundingCell(item.provider)} | ${groundingRefs(item.observationIds)} |`).join('\n')}

## Human Escalation

| ID | Class | Repository work completed | Why repository cannot decide | Decision needed | Status |
|---|---|---|---|---|---|
${grounding.humanEscalations.map(item => `| ${groundingCell(item.id)} | ${groundingCell(item.decisionClass)} | ${groundingCell(item.repositoryWorkCompleted)} | ${groundingCell(item.whyRepositoryCannotDecide)} | ${groundingCell(item.decisionNeeded)} | ${groundingCell(item.status)} |`).join('\n')}
`

await agent(
  `Write the following grounding.md content to ${proposalDir}/grounding.md using the Write tool. Create the directory if needed. Do not modify the content.\n\n${groundingMd}`,
  { label: 'write-grounding', phase: 'Grounding' },
)
log(`grounding.md written to ${proposalDir}/grounding.md`)

const groundingPrepare = await runGroundingPrepare(proposalDir, 'Grounding')
if (!groundingPrepare.ok) {
  return {
    error: 'grounding-prepare-failed',
    status: 'blocked',
    groundingPath: `${proposalDir}/grounding.md`,
    groundingPrepare,
    recommendedNext: 'Correct source resolution, commitment, dependency, unresolved-repository-fact, or human-escalation state; then re-run propose. Do not write a ready proposal.',
  }
}
if (groundingPrepare.workClass !== governance.workClass || groundingPrepare.affectedBehavior !== grounding.affectedBehavior) {
  return { error: 'grounding-prepare-readback-mismatch', status: 'blocked', governance, groundingPrepare }
}

const groundingReadiness = {
  groundingContract: 'grounding.md',
  groundingStatus: 'grounded',
  groundingFingerprint: groundingPrepare.groundingFingerprint,
  workClass: groundingPrepare.workClass,
  behaviorSurface: grounding.affectedBehavior,
  unresolvedGroundingCount: groundingPrepare.unresolvedGroundingCount,
}

phase('Grill')

// Build context for grill
const grillContext = {
  intent,
  constraints: archaeology?.constraints || [],
  unknowns: archaeology?.unknowns || [],
  grounding: {
    affectedBehavior: grounding.affectedBehavior,
    commitmentGate: grounding.commitmentGate,
    dependencyClaims: grounding.dependencyClaims,
    humanEscalations: grounding.humanEscalations,
  },
  relatedChanges: inheritsFrom,
  substrate,
}

// Dynamically discover initial grill questions from intent + context.
// The grill SKILL says questions should be discovered, not templated.
const seedQuestions = await agent(
  `Analyze the change intent and generate the initial set of grill questions.

   INTENT: "${intent}"
   CONSTRAINTS: ${JSON.stringify(grillContext.constraints)}
   UNKNOWNS: ${JSON.stringify(grillContext.unknowns)}
   GROUNDING: ${JSON.stringify(grillContext.grounding)}
   RELATED CHANGES: ${JSON.stringify(inheritsFrom)}
   SUBSTRATE: ${substrate}

   Generate the essential blocking questions that must be answered before this change can be proposed.
   Cover these dimensions (adapting each to the specific intent, not generic templates):
   - Implementation boundary: what files/layers/interfaces are in vs out of scope?
   - Evidence: what observable proof will show this change is complete?
   - Stop conditions: what would force us to pause and revise?
   - Non-goals: what are we deliberately NOT doing?
   - Safety: any risks or side effects specific to this change?

   Rules:
   - Each question must be SPECIFIC to the intent. Do not use generic phrasing.
   - Inspect the codebase if the intent mentions specific files or modules.
   - Include unknowns from archaeology as questions if present.
   - Start with 4-6 questions. The grill loop can discover more.`,
  { label: 'grill-seed', phase: 'Grill', schema: {
    type: 'object',
    properties: {
      questions: { type: 'array', items: { type: 'string' } },
      rationale: { type: 'string' },
    },
    required: ['questions'],
  }}
)

const grillQuestions = seedQuestions?.questions?.length > 0
  ? seedQuestions.questions
  : [
      `What is the implementation boundary for "${intent}"? Which files, layers, or interfaces are in scope vs out of scope?`,
      `What evidence will prove this change is complete? What observable checks are required?`,
      `What are the stop conditions? What would cause us to pause implementation and revise the intent?`,
      `What are the explicit non-goals — things we are deliberately NOT doing in this change?`,
    ]

log(`Grill seed: ${grillQuestions.length} initial questions discovered`)

const resolvedDecisions = []
const unresolvedBlockers = []
const parkedConcerns = []
let triggersDebate = false
const debateReasons = []

// Ask one question at a time (loop-until-dry pattern for decision tree)
const questionsToAsk = grillQuestions.map(question => ({ question, depth: 0 }))
const crossVerifyResults = []
let agentCallCount = 0

if (autoMode === "cross-verify") {
  // Cross-verify: two parallel agents per question + reconciler
  for (let i = 0; i < questionsToAsk.length; i++) {
    const qItem = questionsToAsk[i]
    const q = qItem.question
    const depth = qItem.depth || 0

    if (agentCallCount + 3 > MAX_AGENT_CALLS) {
      log(`WARN: Grill agent call budget (${MAX_AGENT_CALLS}) reached; stopping with partial results.`)
      break
    }

    const grillPrompt = `GRILL QUESTION ${i + 1}/${questionsToAsk.length}

     Intent: "${intent}"
     Context so far:
     - Constraints: ${JSON.stringify(grillContext.constraints)}
     - Already resolved: ${JSON.stringify(resolvedDecisions)}
     - Known unknowns: ${JSON.stringify(grillContext.unknowns)}

     Question: ${q}

     Rules:
     - Ask ONE blocking question. Give the recommended answer and why.
     - If code/docs/history can answer, inspect them instead of asking.
     - Resolve the branch: accepted answer, rejected alternative, or explicit blocker.
     - Do NOT accept vague answers when they affect scope, correctness, or stop conditions.
     - Put design-outside long tail into the parking lot (trigger, risk, follow-up owner).
       Parked items are NOT new questions — they are explicitly deferred.
     - Only list a new question if you discover a genuine dependency: a decision
       that MUST be resolved before the current branch can be considered complete.
       Unrelated curiosities and nice-to-know items do not qualify.`

    agentCallCount += 2
    const [agent1, agent2] = await parallel([
      () => agent(grillPrompt, { label: `grill-xv-a1-q${i + 1}`, phase: 'Grill', schema: GRILL_QUESTION_SCHEMA }),
      () => agent(grillPrompt, { label: `grill-xv-a2-q${i + 1}`, phase: 'Grill', schema: GRILL_QUESTION_SCHEMA }),
    ])

    if (!agent1 || !agent2) {
      unresolvedBlockers.push(`Grill question ${i + 1} cross-verify failed: ${q}`)
      continue
    }

    agentCallCount += 1
    const reconciler = await agent(
      `You are the RECONCILER for a parallel grill question.

       Question: ${q}

       AGENT 1 ANSWER:
       ${JSON.stringify(agent1)}

       AGENT 2 ANSWER:
       ${JSON.stringify(agent2)}

       TASK:
       1. Compare both agents' answers.
       2. Determine divergence verdict: "agreed" (same answer/same branch), "diverged" (different answers), or "partially_diverged" (same branch but different reasoning).
       3. If diverged, summarize the key differences and recommend an escalated branch.
       4. Provide a single reconcilerAnswer and reconciledBranch for downstream use.
       5. Reference both agent answers in agentAnswerReferences.

       When agents agree, the reconcilerAnswer should match the agreed answer.
       When agents diverge, choose the more conservative, well-reasoned answer.`,
      { label: `grill-xv-reconciler-q${i + 1}`, phase: 'Grill', schema: GRILL_RECONCILER_SCHEMA }
    )

    if (!reconciler) {
      unresolvedBlockers.push(`Grill question ${i + 1} reconciler failed: ${q}`)
      continue
    }

    resolvedDecisions.push({
      originalQuestion: q,
      question: q,
      category: agent1.category || agent2.category || 'other',
      answer: reconciler.reconcilerAnswer || agent1.recommendedAnswer,
      status: reconciler.reconciledBranch || agent1.resolvedBranch,
    })

    if (reconciler.reconciledBranch === 'blocked' || agent1.resolvedBranch === 'blocked') {
      unresolvedBlockers.push(q)
    }

    const highConfidence = (agent1.confidence || 0) > 0.8 && (agent2.confidence || 0) > 0.8
    crossVerifyResults.push({
      verdict: reconciler.divergenceVerdict,
      summary: reconciler.divergenceSummary,
      highConfidence,
    })

    // Add new questions discovered during this round (from agent1)
    if (agent1.newQuestions?.length > 0) {
      if (depth >= MAX_GRILL_DEPTH) {
        parkDepthQuestions(agent1.newQuestions, q, parkedConcerns)
        log(`Grill depth cap (${MAX_GRILL_DEPTH}) reached: parked ${agent1.newQuestions.length} question(s)`)
      } else {
        questionsToAsk.push(...agent1.newQuestions.map(question => ({ question, depth: depth + 1 })))
        log(`Grill cross-verify discovered ${agent1.newQuestions.length} new question(s)`)
      }
    }

    if (agent1.parkingLotItem) {
      parkedConcerns.push(JSON.stringify(agent1.parkingLotItem))
    }
  }
} else {
  for (let i = 0; i < questionsToAsk.length; i++) {
    const qItem = questionsToAsk[i]
    const q = qItem.question
    const depth = qItem.depth || 0

    if (agentCallCount + 1 > MAX_AGENT_CALLS) {
      log(`WARN: Grill agent call budget (${MAX_AGENT_CALLS}) reached; stopping with partial results.`)
      break
    }

    agentCallCount += 1
    const answer = await agent(
      `GRILL QUESTION ${i + 1}/${questionsToAsk.length}

     Intent: "${intent}"
     Context so far:
     - Constraints: ${JSON.stringify(grillContext.constraints)}
     - Already resolved: ${JSON.stringify(resolvedDecisions)}
     - Known unknowns: ${JSON.stringify(grillContext.unknowns)}

     Question: ${q}

     Rules:
     - Ask ONE blocking question. Give the recommended answer and why.
     - If code/docs/history can answer, inspect them instead of asking.
     - Resolve the branch: accepted answer, rejected alternative, or explicit blocker.
     - Do NOT accept vague answers when they affect scope, correctness, or stop conditions.
     - Put design-outside long tail into the parking lot (trigger, risk, follow-up owner).
       Parked items are NOT new questions — they are explicitly deferred.
     - Only list a new question if you discover a genuine dependency: a decision
       that MUST be resolved before the current branch can be considered complete.
       Unrelated curiosities and nice-to-know items do not qualify.`,
      { label: `grill-q${i + 1}`, phase: 'Grill', schema: GRILL_QUESTION_SCHEMA }
    )

    if (!answer) {
      unresolvedBlockers.push(`Grill question ${i + 1} failed to produce an answer: ${q}`)
      continue
    }

    resolvedDecisions.push({
      originalQuestion: q,
      question: q,
      category: answer.category || 'other',
      answer: answer.recommendedAnswer,
      status: answer.resolvedBranch,
    })

    if (answer.resolvedBranch === 'blocked') {
      unresolvedBlockers.push(q)
    }

    if (answer.parkingLotItem) {
      parkedConcerns.push(JSON.stringify(answer.parkingLotItem))
    }

    // Add any new questions discovered during this round
    if (answer.newQuestions?.length > 0) {
      if (depth >= MAX_GRILL_DEPTH) {
        parkDepthQuestions(answer.newQuestions, q, parkedConcerns)
        log(`Grill depth cap (${MAX_GRILL_DEPTH}) reached: parked ${answer.newQuestions.length} question(s)`)
      } else {
        questionsToAsk.push(...answer.newQuestions.map(question => ({ question, depth: depth + 1 })))
        log(`Grill discovered ${answer.newQuestions.length} new question(s)`)
      }
    }
  }
}

log(`Grill complete: ${resolvedDecisions.length} decisions, ${unresolvedBlockers.length} blockers, ${parkedConcerns.length} parked`)

// Write grill.md as separate artifact
const provenanceMode = autoMode === 'cross-verify' ? 'cross-verify' : 'single-agent-auto'
const grillMd = `# Grill Results

## Decision Provenance

Mode: **${provenanceMode}**
${provenanceMode === 'cross-verify' ? 'Each decision was answered by two independent agents in parallel with a reconciler resolving divergence. Decisions with unanimous high-confidence agreement were auto-accepted. Divergent answers triggered debate.' : 'Each decision was answered by a single agent in auto mode. No human confirmation was sought during grill.'}

## Intent

${intent}

## Resolved Decisions

${resolvedDecisions.map((d, i) => `### Decision ${i + 1}

**Question:** ${d.question}
**Answer:** ${d.answer}
**Status:** ${d.status}
`).join('\n')}
${unresolvedBlockers.length > 0 ? `## Unresolved Blockers\n${unresolvedBlockers.map(b => `- ${b}`).join('\n')}\n` : ''}
${parkedConcerns.length > 0 ? `## Parked Concerns\n${parkedConcerns.map(p => `- ${p}`).join('\n')}\n` : ''}
${autoMode === 'cross-verify' ? `## Cross-Verify Results\n${crossVerifyResults.map((r, i) => `- Q${i + 1}: ${r.verdict} (highConfidence: ${r.highConfidence})`).join('\n')}\n` : ''}
`

await agent(
  `Write the following grill.md content to ${proposalDir}/grill.md using the Write tool. Do not modify — write exactly as provided.\n\n${grillMd}`,
  { label: 'write-grill', phase: 'Grill' }
)
log(`grill.md written to ${proposalDir}/grill.md`)

// Determine if debate is needed
// Conditions: fork, high-risk area, or boundary not sharp
const hasFork = resolvedDecisions.some(d => d.status === 'blocked' || d.status === 'parked')
const isHighRisk = touchesHighRiskArea(intent, archaeology)
const boundaryDecision = resolvedDecisions.find(d => d.question.includes('boundary'))
const boundarySharp = boundaryDecision && boundaryDecision.status === 'accepted' && !boundaryDecision.answer.includes('unclear')

if (hasFork) {
  triggersDebate = true
  debateReasons.push('fork: grill found unresolved or contested directions')
}
if (isHighRisk) {
  triggersDebate = true
  debateReasons.push(`high-risk area: intent touches architecture, data model, public API, migration, or security`)
}
if (!boundarySharp) {
  triggersDebate = true
  debateReasons.push('boundary not sharp: implementation boundary is not yet clear enough for apply to provably stay inside')
}

// Cross-verify debate trigger extension
if (autoMode === 'cross-verify' && crossVerifyResults.length > 0) {
  const anyDiverged = crossVerifyResults.some(r => r.verdict === 'diverged')
  const allAgreedHighConf = crossVerifyResults.every(r => r.verdict === 'agreed' && r.highConfidence)
  const anyPartial = crossVerifyResults.some(r => r.verdict === 'partially_diverged')

  if (allAgreedHighConf) {
    triggersDebate = false
    debateReasons.length = 0
    log('Cross-verify: unanimous high-confidence agreement across all grill questions — debate suppressed')
  } else if (anyDiverged) {
    triggersDebate = true
    debateReasons.push('cross-verify: parallel agents diverged on one or more grill questions')
  } else if (anyPartial) {
    triggersDebate = true
    debateReasons.push('cross-verify: partial divergence detected in grill answers')
  }
}

// ─── PHASE: Debate (conditional) ───
let debateFindings = null
let debateFindingsPath = null

if (triggersDebate) {
  phase('Debate')

  log(`Debate triggered: ${debateReasons.join('; ')}`)
  log('Running mode-2 pseudo-cross-debate (Proposer + Challenger subagents with same-model blind-spot check)')

  // Build debate brief
  const debateBrief = {
    intent,
    constraints: archaeology?.constraints || [],
    grillDecisions: resolvedDecisions,
    boundary: boundaryDecision?.answer || 'not yet resolved',
  }

  // Spawn Proposer and Challenger in parallel
  const [proposer, challenger] = await parallel([
    () => agent(
      `You are the PROPOSER in a structured SDD debate.

       TOPIC: ${JSON.stringify(debateBrief)}

       ROLE: Make the strongest, most concrete case for the best approach.
       - Propose a specific architecture and implementation boundary.
       - List in-scope and out-of-scope items explicitly.
       - Name risks and assumptions honestly.
       - This is your complete pass — make it concrete enough to be challenged.`,
      { label: 'proposer', phase: 'Debate', schema: DEBATE_POSITION_SCHEMA }
    ),
    () => agent(
      `You are the CHALLENGER in a structured SDD debate.

       TOPIC: ${JSON.stringify(debateBrief)}

       ROLE: Find flaws in the proposer's approach.
       - For each objection, provide: the flaw, a breaking scenario, and a concrete alternative.
       - Objections without a breaking scenario AND alternative are invalid.
       - Identify blind spots the proposer may have missed.
       - Identify missing evidence that would change the decision.
       - Do NOT propose your own approach from scratch — challenge the proposer's specific claims.`,
      { label: 'challenger', phase: 'Debate', schema: DEBATE_CHALLENGE_SCHEMA }
    ),
  ])

  if (!proposer || !challenger) {
    log('WARN: Debate subagent(s) failed. Proceeding without debate findings.')
  } else {
    // Moderator synthesizes findings
    const findings = await agent(
      `You are the MODERATOR in a structured SDD debate.

       INTENT: ${intent}

       PROPOSER'S CASE:
       ${JSON.stringify(proposer)}

       CHALLENGER'S OBJECTIONS:
       ${JSON.stringify(challenger)}

       TASK:
       1. Map each objection to: accepted, rejected, or carried forward.
       2. If positions stall, propose a third direction or smaller reframing.
       3. Run an expert blind-spot pass (unconditional):
          - same-model or shared-training limits
          - missing domain expert view
          - moderator bias risk
          - consensus without external evidence
       4. Produce findings: decision, basis, strongest counter-case, missing evidence,
          blind-spot result, status, and implications for apply.

       Remember: consensus is not proof. Missing evidence stays visible.`,
      { label: 'moderator', phase: 'Debate', schema: FINDINGS_SCHEMA }
    )

    if (findings) {
      debateFindings = findings
      debateFindingsPath = `${proposalDir}/debate-findings.md`
      log(`Debate complete: status=${findings.status}`)

      // Write debate-findings.md as separate artifact
      const debateMd = `# Debate Findings

## Decision Provenance

**Moderator:** agent-moderated (mode-2 pseudo-cross-debate)
${autoMode === 'cross-verify' ? '**Trigger:** cross-verify divergence detected in grill answers.' : '**Trigger:** standard debate conditions (fork, high-risk, or boundary-not-sharp).'}
**Limitation:** same-model blind spots remain — Proposer, Challenger, and Moderator share the same model.

## Decision

${findings.decision}

## Basis

${findings.basis}

## Strongest Counter-Case

${findings.strongestCounterCase || 'None presented.'}

## Missing Evidence

${(findings.missingEvidence || []).map(e => `- ${e}`).join('\n')}

## Expert Blind-Spot Pass

${findings.blindSpotResult}

## Status

${findings.status}

## Implications for Apply

${findings.implicationsForApply || 'None noted.'}
`
      await agent(
        `Write the following debate-findings.md content to ${debateFindingsPath} using the Write tool. Do not modify — write exactly as provided.\n\n${debateMd}`,
        { label: 'write-debate-findings', phase: 'Debate' }
      )
      log(`debate-findings.md written to ${debateFindingsPath}`)

      // Round 2: second debate pass for architecture, data, security, migration, public API
      if (isHighRisk) {
        log('Round 2 debate triggered — decision affects architecture, data, security, or migration')

        const [proposerR2, challengerR2] = await parallel([
          () => agent(
            `You are the PROPOSER in ROUND 2 of a structured SDD debate.

             INTENT: ${intent}
             ROUND 1 FINDINGS: ${JSON.stringify(findings)}
             CHALLENGER'S R1 OBJECTIONS: ${JSON.stringify(challenger)}

             ROLE: Refine your position based on the challenger's objections.
             - Address each objection explicitly: accepted, rejected with reason, or incorporated.
             - Update your architecture and implementation boundary.
             - Update risks and assumptions based on the debate so far.
             - Do NOT repeat your round 1 position unchanged — this round must show evolution.`,
            { label: 'proposer-r2', phase: 'Debate', schema: DEBATE_POSITION_SCHEMA }
          ),
          () => agent(
            `You are the CHALLENGER in ROUND 2 of a structured SDD debate.

             INTENT: ${intent}
             ROUND 1 FINDINGS: ${JSON.stringify(findings)}
             PROPOSER'S R1 CASE: ${JSON.stringify(proposer)}

             ROLE: Challenge the proposer's refined position.
             - New objections only — do not repeat objections the proposer has already addressed.
             - If you find no new flaws, say so honestly. Do not fabricate objections.
             - Identify any remaining blind spots or missing evidence that round 1 missed.
             - Focus on what changed between round 1 and round 2.`,
            { label: 'challenger-r2', phase: 'Debate', schema: DEBATE_CHALLENGE_SCHEMA }
          ),
        ])

        if (proposerR2 && challengerR2) {
          const findingsR2 = await agent(
            `You are the MODERATOR for ROUND 2 of a structured SDD debate.

             INTENT: ${intent}
             ROUND 1 FINDINGS: ${JSON.stringify(findings)}

             PROPOSER R2 REFINED CASE:
             ${JSON.stringify(proposerR2)}

             CHALLENGER R2 OBJECTIONS:
             ${JSON.stringify(challengerR2)}

             TASK:
             1. Synthesize across BOTH rounds. The final decision should reflect the full two-round debate.
             2. Note what changed between rounds (refinement, concession, hardening).
             3. Run an expert blind-spot pass (unconditional) covering both rounds.
             4. Produce final findings: decision, basis, strongest counter-case, missing evidence,
                blind-spot result, status, and implications for apply.

             The round 2 findings REPLACE round 1 findings as the authoritative debate output.`,
            { label: 'moderator-r2', phase: 'Debate', schema: FINDINGS_SCHEMA }
          )

          if (findingsR2) {
            debateFindings = findingsR2
            log(`Debate round 2 complete: status=${findingsR2.status}`)

            // Rewrite debate-findings.md with round 2 synthesis
            const debateMdR2 = `# Debate Findings (2 Rounds)

## Decision Provenance

**Moderator:** agent-moderated (mode-2 pseudo-cross-debate, 2 rounds)
**Round 2 triggered:** decision affects architecture, data, security, migration, or public API.
**Limitation:** same-model blind spots remain — Proposer, Challenger, and Moderator share the same model.

## Round Summary

- Round 1: initial Proposer/Challenger positions established, Moderator synthesized.
- Round 2: Proposer refined based on Challenger objections, Challenger challenged refined position, Moderator produced final synthesis.

## Decision

${findingsR2.decision}

## Basis

${findingsR2.basis}

## Strongest Counter-Case

${findingsR2.strongestCounterCase || 'None presented.'}

## Missing Evidence

${(findingsR2.missingEvidence || []).map(e => `- ${e}`).join('\n')}

## Expert Blind-Spot Pass

${findingsR2.blindSpotResult}

## Status

${findingsR2.status}

## Implications for Apply

${findingsR2.implicationsForApply || 'None noted.'}
`
            await agent(
              `Overwrite ${debateFindingsPath} with the following round 2 debate-findings.md content using the Write tool. Do not modify — write exactly as provided.\n\n${debateMdR2}`,
              { label: 'write-debate-findings-r2', phase: 'Debate' }
            )
            log(`debate-findings.md overwritten with round 2 synthesis`)
          }
        }
      }
    }
  }
} else {
  log('Debate not triggered — conditions not met.')
}

// ─── PHASE: Proposal ───
phase('Proposal')

const proposal = await agent(
  `Write the proposal artifact for change "${changeId}".

   === INTENT (user's own words) ===
   ${intent}

   === GRILL RESULTS ===
   Resolved decisions: ${JSON.stringify(resolvedDecisions)}
   Unresolved blockers: ${JSON.stringify(unresolvedBlockers)}
   Parked concerns: ${JSON.stringify(parkedConcerns)}

   === DEBATE FINDINGS ===
   ${debateFindings ? JSON.stringify(debateFindings) : 'Debate not run.'}

   === ARCHAEOLOGY ===
   ${archaeology ? `Confirmed: ${JSON.stringify(archaeology.confirmedFacts)}. Unknowns: ${JSON.stringify(archaeology.unknowns)}. Constraints: ${JSON.stringify(archaeology.constraints)}` : 'Not run.'}

   === GROUNDING READINESS (machine readback; copy exactly) ===
   ${JSON.stringify(groundingReadiness)}
   Commitment gate: ${JSON.stringify(grounding.commitmentGate)}
   Dependency claims: ${JSON.stringify(grounding.dependencyClaims)}
   Human escalation: ${JSON.stringify(grounding.humanEscalations)}

   === PRIOR CHANGES ===
   Inherits from: ${JSON.stringify(inheritsFrom)}

   === SUBSTRATE ===
   ${substrate} — write to ${proposalDir}/proposal.md

   Compose the proposal with:
   1. **Intent** — preserve the user's source statement.
   2. **Delegation boundary** - distinguish Authorized Outcome, Hard
      Constraints, Challengeable Assumptions, Proposed Means, and Delegated
      Decisions; bind each consequential challenge to findingId, layer, owner,
      status, authorityBasis, authorityRef, and resolution. Non-unresolved refs
      use change-relative path.md#markdown-heading-anchor form; read back the
      target and heading inside the active change. Docs mode additionally
      enforces that resolution deterministically. Changes to
      Authorized Outcome/Hard Constraints require either user/shared resolved
      + human-decision ref, or within-delegation + prior-delegation ref. Agent
      ownership cannot self-resolve those layers. Set status=ready only when
      none remains unresolved and all required authority refs are concrete.
   3. **Boundary** — in scope (explicit list) / out of scope (explicit list)
   4. **Non-goals** — what we are deliberately NOT doing
   5. **Evidence required** — what observable checks make completion credible
   6. **Stop conditions** — what would pause apply and require intent revision
   7. **Decision ledger** - meaningful decisions with owner, risk, basis, alternatives, reversibility, proof signal, override path, and status
   8. **Risk routing** - hard high-risk triggers, user-routed decisions, and agent-owned low-risk decisions
   9. **Attention report** - must-read, needs-glance, and collapsed ledger
   10. **Basis** — grill ran? debate ran? findings file path (if run)
   11. **Inherits-from** — prior change IDs that influenced this proposal

   Include **Grounding Readiness** as a distinct proposal section. Copy the
   machine-readback object exactly; do not synthesize or alter its contract
   path, fingerprint, work class, behavior surface, status, or unresolved count.

   CRITICAL RULES:
   - Do NOT invent decisions that grill/debate/user did not justify.
     If a field has no source, mark it "unresolved" in unresolvedFields.
   - The user's suggested implementation and factual premises are not
     automatically Authorized Outcome. Challenge them and classify them.
   - Never silently rewrite Authorized Outcome or Hard Constraints. Preserve
     needs-human when the authorized owner has not resolved a consequential
     challenge.
   - Hard high-risk triggers from ARTIFACT_CONTRACT.md must route to the user.
   - Low-risk agent-owned decisions may be collapsed in the attention report, but must remain in decisionLedger.
   - Open questions carry forward explicitly, not buried in confident prose.
   - If implementation tasks are included, write as VERTICAL SLICES (one slice = one provable behavior).
     Do NOT write horizontal layers (DB → service → UI).
   - Links to grill outputs and debate findings by file path. Do not inline them.`,
  { label: 'write-proposal', phase: 'Proposal', schema: PROPOSAL_SCHEMA }
)

if (!proposal) {
  return { error: 'proposal-composition-failed' }
}

const delegationErrors = delegationGateErrors(
  proposal.delegationBoundary,
  proposal.delegationBoundary.status === 'ready',
)
if (delegationErrors.length > 0) {
  return {
    error: 'delegation-boundary-inconsistent',
    status: 'blocked',
    delegationErrors,
    recommendedNext: 'Correct the incomplete or self-authorizing delegation record. Human-owned outcome/constraint changes require a concrete human-decision or prior-delegation reference.',
  }
}

const groundingReadbackErrors = []
for (const field of ['groundingContract', 'groundingStatus', 'groundingFingerprint', 'workClass', 'behaviorSurface', 'unresolvedGroundingCount']) {
  if (proposal.groundingReadiness?.[field] !== groundingReadiness[field]) groundingReadbackErrors.push(`grounding-readiness-${field}-mismatch`)
}
if (groundingReadbackErrors.length > 0) {
  return {
    error: 'grounding-readiness-composition-mismatch',
    status: 'blocked',
    groundingReadbackErrors,
    expectedGroundingReadiness: groundingReadiness,
    observedGroundingReadiness: proposal.groundingReadiness || null,
    recommendedNext: 'Recompose the proposal from the exact grounding prepare readback; do not alter or invent the binding.',
  }
}

const proposalTableValue = (value, empty) => {
  const text = Array.isArray(value) ? (value.length ? value.join('<br>') : empty) : (value || empty)
  return String(text).replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>')
}

// === Compose the actual proposal.md content ===
const proposalMd = `${docsProposalSchemaPrefix(substrate)}# Proposal: ${proposal.delegationBoundary.authorizedOutcome || proposal.intent}

## Intent

${intent}

## Delegation Boundary

| Field | Value |
|-------|-------|
| Authorized Outcome | ${proposalTableValue(proposal.delegationBoundary.authorizedOutcome, 'unresolved')} |
| Hard Constraints | ${proposalTableValue(proposal.delegationBoundary.hardConstraints, 'None recorded')} |
| Challengeable Assumptions | ${proposalTableValue(proposal.delegationBoundary.challengeableAssumptions, 'None identified after challenge')} |
| Proposed Means | ${proposalTableValue(proposal.delegationBoundary.proposedMeans, 'unresolved')} |
| Delegated Decisions | ${proposalTableValue(proposal.delegationBoundary.delegatedDecisions, 'None recorded')} |
| Challenge Resolution | See ## Challenge Resolution |
| Delegation Status | ${proposal.delegationBoundary.status} |

## Challenge Resolution

| Finding ID | Finding | Layer | Owner | Status | Authority Basis | Authority Ref | Resolution |
|------------|---------|-------|-------|--------|-----------------|---------------|------------|
${(proposal.delegationBoundary.challengeResolution || []).length > 0
  ? proposal.delegationBoundary.challengeResolution.map(item => `| ${proposalTableValue(item.findingId, 'unresolved')} | ${proposalTableValue(item.finding, 'unresolved')} | ${item.layer} | ${item.owner} | ${item.status} | ${item.authorityBasis} | ${proposalTableValue(item.authorityRef, 'none')} | ${proposalTableValue(item.resolution, 'unresolved')} |`).join('\n')
  : '| none | No consequential challenge raised. | none | none | none-raised | not-required | none | None. |'}

Authority Ref uses change-relative \`path.md#markdown-heading-anchor\`. It records
structural lineage, not actor authentication or semantic correctness.

## Grounding Readiness

| Field | Value |
|-------|-------|
| Grounding Contract | \`${proposalTableValue(proposal.groundingReadiness.groundingContract, 'grounding.md')}\` |
| Grounding Status | ${proposal.groundingReadiness.groundingStatus} |
| Grounding fingerprint | ${proposal.groundingReadiness.groundingFingerprint} |
| Work class | ${proposal.groundingReadiness.workClass} |
| Behavior surface | ${proposalTableValue(proposal.groundingReadiness.behaviorSurface, 'unresolved')} |
| Unresolved grounding count | ${proposal.groundingReadiness.unresolvedGroundingCount} |

This binding proves declared structure, source resolution/freshness, and
artifact identity only. It does not prove semantic understanding, best-design
selection, human acceptance, or real-world effectiveness.

## Boundary

### In Scope
${proposal.boundary.inScope.map(s => `- ${s}`).join('\n')}

### Out of Scope
${proposal.boundary.outOfScope.map(s => `- ${s}`).join('\n')}

## Non-Goals
${(proposal.nonGoals || []).map(g => `- ${g}`).join('\n')}

## Evidence Required
${proposal.evidenceRequired.map(e => `- ${e}`).join('\n')}

## Stop Conditions
${proposal.stopConditions.map(s => `- ${s}`).join('\n')}

## Decision Ledger
${(proposal.decisionLedger || []).length > 0
  ? `| decisionId | phase | owner | riskLevel | decision | riskBasis | reversibility | proofSignal | overridePath | status |
|------------|-------|-------|-----------|----------|-----------|---------------|-------------|--------------|--------|
${proposal.decisionLedger.map(d => `| ${d.decisionId} | ${d.phase} | ${d.owner} | ${d.riskLevel} | ${d.decision} | ${d.riskBasis} | ${d.reversibility} | ${d.proofSignal || 'None'} | ${d.overridePath} | ${d.status} |`).join('\n')}`
  : '- None recorded'}

## Risk Routing

### Hard High-Risk Triggers
${(proposal.riskRouting?.hardHighRiskTriggers || []).length > 0 ? proposal.riskRouting.hardHighRiskTriggers.map(s => `- ${s}`).join('\n') : '- None'}

### User-Routed Decisions
${(proposal.riskRouting?.userRoutedDecisions || []).length > 0 ? proposal.riskRouting.userRoutedDecisions.map(s => `- ${s}`).join('\n') : '- None'}

### Agent-Owned Decisions
${(proposal.riskRouting?.agentOwnedDecisions || []).length > 0 ? proposal.riskRouting.agentOwnedDecisions.map(s => `- ${s}`).join('\n') : '- None'}

## Attention Report

### Must-read
${(proposal.attentionReport?.mustRead || []).length > 0 ? proposal.attentionReport.mustRead.map(s => `- ${s}`).join('\n') : '- None'}

### Needs glance
${(proposal.attentionReport?.needsGlance || []).length > 0 ? proposal.attentionReport.needsGlance.map(s => `- ${s}`).join('\n') : '- None'}

### Collapsed ledger
${(proposal.attentionReport?.collapsedLedger || []).length > 0 ? proposal.attentionReport.collapsedLedger.map(s => `- ${s}`).join('\n') : '- None'}

## Basis

- **Decision provenance:** ${provenanceMode}${autoMode === 'cross-verify' && proposal.basis.debateRan ? ' + agent-moderated debate' : ''}
- Grill ran: ${proposal.basis.grillRan ? 'yes' : 'no'}
- Debate ran: ${proposal.basis.debateRan ? 'yes' : 'no'}
${proposal.basis.debateFindingsPath ? `- Debate findings: ${proposal.basis.debateFindingsPath}` : ''}
- Context archaeology ran: ${proposal.basis.archaeologyRan ? 'yes' : 'no'}

## Inherits From
${(proposal.inheritsFrom || []).length > 0 ? proposal.inheritsFrom.map(id => `- ${id}`).join('\n') : '- (none — first change in this area)'}

${(proposal.unresolvedFields || []).length > 0 ? `## Unresolved Fields\n${proposal.unresolvedFields.map(f => `- ${f}`).join('\n')}` : ''}
`

// ─── PHASE: OpenSpec (external projects only) ───
await agent(
  `Write the following proposal.md content to ${proposalDir}/proposal.md using the Write tool. Create the directory if needed. Do not modify the content - write it exactly as provided.\n\n${proposalMd}`,
  { label: 'write-proposal-file', phase: 'Proposal' }
)
log(`proposal.md written to ${proposalDir}/proposal.md`)

const delegationArtifactCheck = await runDelegationArtifactCheck(proposalDir, 'proposal', 'Proposal')
if (!delegationArtifactCheck.ok) {
  return {
    error: 'delegation-artifact-check-failed',
    status: 'blocked',
    artifactLocation: `${proposalDir}/proposal.md`,
    delegationArtifactCheck,
    recommendedNext: 'Correct the written delegation sections and authority references, then re-run propose. Do not route to apply.',
  }
}
if (delegationArtifactCheck.report?.proposalContent !== proposalMd) {
  return {
    error: 'proposal-composition-readback-mismatch',
    status: 'blocked',
    artifactLocation: `${proposalDir}/proposal.md`,
    expectedProposal: proposalMd,
    observedProposal: delegationArtifactCheck.report?.proposalContent || null,
    observedProposalSha256: delegationArtifactCheck.report?.proposalSha256 || null,
    recommendedNext: 'Stop. The persisted proposal is not the exact code-composed proposal reviewed in this run; do not route to apply.',
  }
}

let docsCheck = null
if (substrate === 'docs') {
  docsCheck = await agent(
    `Run docs substrate structural check for proposal phase.

     Command:
     steadyspec check ${proposalDir} --phase proposal --substrate docs

     If the command is unavailable in this runtime, return status="unavailable" and explain why.
     If it runs and fails, return status="fail" with the important error codes.
     If it passes, return status="pass".`,
    { label: 'docs-check-proposal', phase: 'Proposal', schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['pass', 'fail', 'unavailable'] },
        command: { type: 'string' },
        summary: { type: 'string' },
        errorCodes: { type: 'array', items: { type: 'string' } },
      },
      required: ['status', 'summary'],
    }}
  )
  log(`docs check proposal: ${docsCheck?.status || 'unavailable'}${docsCheck?.summary ? ` - ${docsCheck.summary}` : ''}`)
}

// Generate OpenSpec-compliant artifacts for non-meta substrates.
// Self-dogfood (.meta/) skips this phase — it uses the simpler 4-file convention.
let openSpecArtifacts = null

if (substrate !== 'meta') {
  phase('OpenSpec')

  log(`Generating OpenSpec artifacts for substrate: ${substrate}`)

  // Generate tasks.md
  const tasks = await agent(
    `Generate tasks.md content for change "${changeId}".

     PROPOSAL INTENT: ${proposal.intent}
     IN SCOPE: ${JSON.stringify(proposal.boundary.inScope)}
     OUT OF SCOPE: ${JSON.stringify(proposal.boundary.outOfScope)}
     EVIDENCE REQUIRED: ${JSON.stringify(proposal.evidenceRequired)}
     GRILL DECISIONS: ${JSON.stringify(resolvedDecisions)}

     Produce an OpenSpec-compliant tasks.md with checkbox items.
     Group tasks under ## headings by spec area. Each task is a "- [ ] description" line.
     Tasks should be concrete, verifiable implementation steps derived from the proposal boundary and evidence plan.
     Do NOT include horizontal-layer tasks — use vertical slices.`,
    { label: 'generate-tasks', phase: 'OpenSpec', schema: OPENSPEC_TASKS_SCHEMA }
  )

  if (tasks) {
    const tasksMd = `# Tasks: ${proposal.intent}

${tasks.tasks.map(g => `## ${g.heading}\n${g.items.map(i => `- [ ] ${i}`).join('\n')}`).join('\n\n')}
`
    await agent(
      `Write the following tasks.md content to ${proposalDir}/tasks.md using the Write tool. Do not modify — write exactly as provided.\n\n${tasksMd}`,
      { label: 'write-tasks', phase: 'OpenSpec' }
    )
    log(`tasks.md written to ${proposalDir}/tasks.md`)
  }

  // Generate design.md
  const design = await agent(
    `Generate design.md content for change "${changeId}".

     INTENT: ${proposal.intent}
     GRILL DECISIONS: ${JSON.stringify(resolvedDecisions)}
     DEBATE FINDINGS: ${debateFindings ? JSON.stringify(debateFindings) : 'None.'}
     ARCHAEOLOGY CONSTRAINTS: ${JSON.stringify(archaeology?.constraints || [])}
     BOUNDARY: in=${JSON.stringify(proposal.boundary.inScope)}, out=${JSON.stringify(proposal.boundary.outOfScope)}

     Produce an OpenSpec-compliant design.md covering:
     1. Architecture — the high-level structure and approach
     2. Key Decisions — the important choices made during grill/debate and why
     3. Trade-offs — what was sacrificed and why
     4. Constraints — hard constraints from archaeology or prior changes
     5. Risks — known risks and mitigation strategies`,
    { label: 'generate-design', phase: 'OpenSpec', schema: OPENSPEC_DESIGN_SCHEMA }
  )

  if (design) {
    const designMd = `# Design: ${proposal.intent}

## Architecture

${design.architecture}

## Key Decisions

${design.keyDecisions.map((d, i) => `${i + 1}. ${d}`).join('\n')}

${design.tradeoffs?.length > 0 ? `## Trade-offs\n${design.tradeoffs.map(t => `- ${t}`).join('\n')}\n` : ''}
${design.constraints?.length > 0 ? `## Constraints\n${design.constraints.map(c => `- ${c}`).join('\n')}\n` : ''}
${design.risks?.length > 0 ? `## Risks\n${design.risks.map(r => `- ${r}`).join('\n')}\n` : ''}
`
    await agent(
      `Write the following design.md content to ${proposalDir}/design.md using the Write tool. Do not modify — write exactly as provided.\n\n${designMd}`,
      { label: 'write-design', phase: 'OpenSpec' }
    )
    log(`design.md written to ${proposalDir}/design.md`)
  }

  // Generate specs/*.md
  const specsDir = `${proposalDir}/specs`
  const specs = await agent(
    `Generate spec files for change "${changeId}".

     INTENT: ${proposal.intent}
     IN SCOPE: ${JSON.stringify(proposal.boundary.inScope)}
     EVIDENCE REQUIRED: ${JSON.stringify(proposal.evidenceRequired)}
     GRILL DECISIONS: ${JSON.stringify(resolvedDecisions)}

     Produce one spec file per distinct spec area in the in-scope boundary.
     Each spec file defines:
     - Requirements (what the system must do)
     - Acceptance criteria (how to verify each requirement)
     - Dependencies on other specs or external systems

     Return filename (e.g. "auth-spec.md") and full markdown content for each spec.
     Specs should be concrete and testable, derived from the evidence plan.`,
    { label: 'generate-specs', phase: 'OpenSpec', schema: OPENSPEC_SPEC_SCHEMA }
  )

  if (specs) {
    for (const spec of specs.specs) {
      await agent(
        `Write the following spec content to ${specsDir}/${spec.filename} using the Write tool. Create the directory if needed. Do not modify — write exactly as provided.\n\n${spec.content}`,
        { label: `write-spec-${spec.filename}`, phase: 'OpenSpec' }
      )
    }
    log(`${specs.specs.length} spec(s) written to ${specsDir}/`)
  }

  openSpecArtifacts = {
    tasksWritten: !!tasks,
    designWritten: !!design,
    specsWritten: specs ? specs.specs.length : 0,
    specsDir,
  }
}

// === Compose report ===
return {
  changeId,
  artifactLocation: `${proposalDir}/proposal.md`,
  proposalMd,
  intent: proposal.intent,
  boundary: proposal.boundary,
  evidencePlan: proposal.evidenceRequired,
  stopConditions: proposal.stopConditions,
  decisionLedger: proposal.decisionLedger || [],
  riskRouting: proposal.riskRouting || null,
  attentionReport: proposal.attentionReport || null,
  governance,
  grounding: {
    path: `${proposalDir}/grounding.md`,
    workClass: groundingReadiness.workClass,
    affectedBehavior: groundingReadiness.behaviorSurface,
    observationCount: grounding.observations.length,
    commitmentOutcome: grounding.commitmentGate.outcome,
    dependencyCount: grounding.dependencyClaims.length,
    humanEscalationCount: grounding.humanEscalations.filter(item => item.decisionClass !== 'none').length,
    unresolvedGroundingCount: groundingReadiness.unresolvedGroundingCount,
    fingerprint: groundingReadiness.groundingFingerprint,
    coverageLimit: groundingPrepare.observationBoundary,
  },
  basis: {
    grillRan: proposal.basis.grillRan,
    debateRan: proposal.basis.debateRan,
    debateFindingsPath: proposal.basis.debateFindingsPath || null,
    archaeologyRan: proposal.basis.archaeologyRan || false,
  },
  delegationPathPreflight,
  groundingPrepare,
  inheritsFrom: proposal.inheritsFrom || [],
  unresolvedFields: proposal.unresolvedFields || [],
  delegationArtifactCheck,
  docsCheck,
  debateFindings: debateFindings || null,
  archaeology: archaeology ? {
    confirmedCount: archaeology.confirmedFacts.length,
    unknownCount: archaeology.unknowns.length,
    constraintCount: archaeology.constraints.length,
  } : null,
  recommendedNext: proposal.delegationBoundary.status !== 'ready'
    ? 'Stay in propose until Delegation Status is ready and the authorized owner resolves consequential challenges.'
    : proposal.unresolvedFields?.length > 0
    ? `Stay in propose to resolve: ${proposal.unresolvedFields.join(', ')}`
    : docsCheck?.status === 'fail'
      ? `Fix docs check errors for ${changeId}, then re-run /steadyspec:propose or /steadyspec:apply.`
    : `/steadyspec:apply ${changeId}`,
  openSpecArtifacts: openSpecArtifacts || null,
}
