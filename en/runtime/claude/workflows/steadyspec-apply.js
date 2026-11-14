// SteadySpec apply-flow as deterministic Workflow script.
// Replaces agent-inferred orchestration with an explicit RED -> GREEN -> CLEAN
// slice loop, candidate invalidation, and evidence recording.
//
// Invocation: /steadyspec:apply <change-id>
//
// args: { changeId: string, projectRoot: string, mode?: "auto"|"step-through"|"skip"|"verify", changeDir?: string }
//   - mode="verify": re-run proof signals for already-complete slices to verify they still pass

export const meta = {
  name: 'steadyspec-apply',
  description: 'SteadySpec apply verb as deterministic workflow — slice-by-slice RED -> GREEN -> CLEAN with candidate invalidation and evidence recording',
  phases: [
    { title: 'Gather', detail: 'Read proposal, evidence, and drift signals for the change' },
    { title: 'Slice', detail: 'Execute RED -> GREEN -> CLEAN slices one at a time' },
    { title: 'Verify', detail: 'Re-run proof signals for already-complete slices (retroactive mode)' },
    { title: 'Evidence', detail: 'Record evidence and handle drift per slice' },
    { title: 'Report', detail: 'Compose apply report with slices, drift events, and next action' },
  ],
}

// BEGIN LOCAL REPAIR LOOP
async function runLocalRepairs(initial, repair, maxAttempts = 3) {
  let result = initial
  const seen = new Set()
  let attempts = 0
  while (result?.proofResult === 'fail' && result.candidateDisposition === 'local-repair'
    && !result.driftDetected && !result.reSliceNeeded && !result.externalSideEffects
    && !['user', 'shared'].includes(result.recoveryOwner)) {
    const observation = String(result.outputSummary || '').trim()
    if (!observation || seen.has(observation)) return { result, stopReason: 'no-new-evidence', attempts }
    if (attempts >= maxAttempts) return { result, stopReason: 'repair-batch-budget', attempts }
    seen.add(observation)
    const next = await repair(result, ++attempts)
    if (!next) return { result, stopReason: 'repair-unobserved', attempts }
    result = next
  }
  return { result, stopReason: null, attempts }
}
// END LOCAL REPAIR LOOP

// === Schemas ===

const EVIDENCE_SOURCE_SCHEMA = {
  type: 'object',
  properties: {
    path: { type: 'string' },
    status: { type: 'string', enum: ['absent', 'present', 'unreadable'] },
    content: { type: 'string' },
    complete: { type: 'boolean' },
    truncated: { type: 'boolean' },
    readError: { type: 'string' },
  },
  required: ['path', 'status', 'content', 'complete', 'truncated', 'readError'],
}

const DELEGATION_BOUNDARY_SCHEMA = {
  type: 'object',
  properties: {
    authorizedOutcome: { type: 'string' },
    hardConstraints: { type: 'array', items: { type: 'string' } },
    challengeableAssumptions: { type: 'array', items: { type: 'string' } },
    proposedMeans: { type: 'array', items: { type: 'string' } },
    delegatedDecisions: { type: 'array', items: { type: 'string' } },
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
    status: { type: 'string', enum: ['ready', 'needs-human', 'missing'] },
  },
  required: ['authorizedOutcome', 'hardConstraints', 'challengeableAssumptions', 'proposedMeans', 'delegatedDecisions', 'challengeResolution', 'status'],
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

// BEGIN GROUNDING TRANSACTION CHECK
const GROUNDING_COMMAND_OBSERVATION_SCHEMA = {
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

async function runGroundingTransaction(action, changeRoot, workflowPhase, sliceId = '', reason = '') {
  const argv = ['steadyspec', 'grounding', action, '--change', changeRoot]
  if (action === 'prepare' || action === 'check') argv.push('--phase', 'apply')
  if (action.startsWith('slice-')) argv.push('--slice', sliceId)
  if (action === 'slice-invalidate') argv.push('--reason', reason)
  argv.push('--json')
  const observation = await agent(
    `Execute exactly one SteadySpec grounding process without a shell. This command may mutate only its declared machine grounding artifact when action is prepare, slice-start, slice-invalidate, slice-restore, or slice-reconcile.\n\nEXACT ARGV JSON:\n${JSON.stringify(argv)}\n\nDo not run any other command. Return exact argv, exit code, stdout, stderr, and extraCommands=true if anything else ran.`,
    { label: `grounding-${action}-${sliceId || 'apply'}`, phase: workflowPhase, schema: GROUNDING_COMMAND_OBSERVATION_SCHEMA },
  )
  const errors = []
  if (!observation || JSON.stringify(observation.executedArgv) !== JSON.stringify(argv)) errors.push('grounding-command-argv-mismatch')
  if (observation?.extraCommands !== false) errors.push('grounding-command-extra-command')
  if (String(observation?.stderr || '').trim()) errors.push('grounding-command-stderr-not-empty')
  let report = null
  try { report = JSON.parse(observation?.stdout || '') } catch (error) { errors.push('grounding-command-json-invalid') }
  if (observation?.exitCode !== 0 || report?.ok !== true) errors.push(`grounding-${action}-not-ready`)
  const expectedChangePath = String(changeRoot || '').replace(/\\/g, '/').replace(/^\.\//, '')
  if (report?.changePath !== expectedChangePath) errors.push('grounding-command-change-identity-mismatch')
  if (!Array.isArray(report?.results)) errors.push('grounding-command-report-shape-invalid')
  if (action.startsWith('slice-') && report?.action !== action) errors.push('grounding-command-action-mismatch')
  if ((action === 'prepare' || action === 'check') && report?.phase !== 'apply') errors.push('grounding-command-phase-mismatch')
  if (report?.state && !/^sha256:[a-f0-9]{64}$/.test(report.state.checkpointFingerprint || '')) errors.push('grounding-command-state-fingerprint-invalid')
  return { ok: errors.length === 0, errors, report, observationBoundary: 'exact-process-observation-by-agent-not-host-attestation' }
}
// END GROUNDING TRANSACTION CHECK

// BEGIN CANDIDATE TRANSACTION CHECK
async function runCandidateTransaction(action, changeRoot, workflowPhase, sliceId, paths = [], reason = '') {
  const argv = ['steadyspec', 'candidate', action, '--change', changeRoot, '--slice', sliceId]
  if (action === 'start') for (const candidatePath of paths) argv.push('--path', candidatePath)
  if (action === 'invalidate') argv.push('--reason', reason)
  argv.push('--json')
  const observation = await agent(
    `Execute exactly one SteadySpec Candidate transaction without a shell. It may write only .steadyspec/runtime, except restore may restore the exact declared implementation-path bytes captured by start.\n\nEXACT ARGV JSON:\n${JSON.stringify(argv)}\n\nDo not run any other command. Return exact argv, exit code, stdout, stderr, and extraCommands=true if anything else ran.`,
    { label: `candidate-${action}-${sliceId}`, phase: workflowPhase, schema: GROUNDING_COMMAND_OBSERVATION_SCHEMA },
  )
  const errors = []
  if (!observation || JSON.stringify(observation.executedArgv) !== JSON.stringify(argv)) errors.push('candidate-command-argv-mismatch')
  if (observation?.extraCommands !== false) errors.push('candidate-command-extra-command')
  if (String(observation?.stderr || '').trim()) errors.push('candidate-command-stderr-not-empty')
  let report = null
  try { report = JSON.parse(observation?.stdout || '') } catch (error) { errors.push('candidate-command-json-invalid') }
  if (observation?.exitCode !== 0 || report?.ok !== true) errors.push(`candidate-${action}-not-ready`)
  const expectedChangePath = String(changeRoot || '').replace(/\\/g, '/').replace(/^\.\//, '')
  if (report?.changePath && report.changePath !== expectedChangePath) errors.push('candidate-command-change-identity-mismatch')
  if (report?.sliceId && report.sliceId !== sliceId) errors.push('candidate-command-slice-identity-mismatch')
  if (typeof report?.attentionRequired !== 'boolean' || !Array.isArray(report?.errors)) errors.push('candidate-command-report-shape-invalid')
  return { ok: errors.length === 0, errors, report, observationBoundary: 'exact-process-observation-by-agent-not-host-attestation' }
}

function normalizedCandidatePaths(values) {
  return [...new Set((values || []).map(value => String(value || '').replace(/\\/g, '/').replace(/^\.\//, '').trim()).filter(Boolean))].sort()
}

function normalizedImplementationDisposition(value) {
  return {
    kind: String(value?.kind || '').trim(),
    existingCandidate: String(value?.existingCandidate || '').replace(/\\/g, '/').replace(/^\.\//, '').trim(),
    nonReuseReason: String(value?.nonReuseReason || '').trim(),
    supersededPaths: normalizedCandidatePaths(value?.supersededPaths),
  }
}

function validateImplementationDisposition(value, candidatePaths) {
  const disposition = normalizedImplementationDisposition(value)
  const errors = []
  if (!['reuse', 'repair', 'extend', 'replace', 'new'].includes(disposition.kind)) errors.push('implementation-disposition-kind-invalid')
  const noExisting = disposition.existingCandidate === 'none'
  if (disposition.kind === 'new' && !noExisting) errors.push('new-must-declare-no-existing-candidate')
  if (disposition.kind !== 'new' && (noExisting || !disposition.existingCandidate || /^(?:tbd|todo|<.*>)$/i.test(disposition.existingCandidate))) errors.push('non-new-must-name-existing-candidate')
  const needsReason = ['replace', 'new'].includes(disposition.kind)
  const concreteReason = disposition.nonReuseReason && !/^(?:none|n\/a|tbd|todo|<.*>)$/i.test(disposition.nonReuseReason)
  if (needsReason && !concreteReason) errors.push('non-reuse-reason-missing')
  if (!needsReason && disposition.nonReuseReason !== 'none') errors.push('non-reuse-reason-unexpected')
  if (disposition.kind === 'replace' && disposition.supersededPaths.length === 0) errors.push('replace-superseded-paths-missing')
  if (disposition.kind !== 'replace' && disposition.supersededPaths.length > 0) errors.push('superseded-paths-require-replace')
  if (disposition.kind === 'replace' && !disposition.supersededPaths.includes(disposition.existingCandidate)) errors.push('replace-must-supersede-existing-candidate')
  const edits = new Set(normalizedCandidatePaths(candidatePaths))
  for (const candidatePath of disposition.supersededPaths) if (!edits.has(candidatePath)) errors.push(`superseded-path-not-editable:${candidatePath}`)
  return { ok: errors.length === 0, disposition, errors }
}

async function recoverCandidateTransaction(changeRoot, workflowPhase, sliceId, reason, groundingRequired, groundingStateStatus) {
  let status = await runCandidateTransaction('status', changeRoot, workflowPhase, sliceId)
  let report = status.report
  if (!report || report.status === 'absent') {
    return { ok: false, attentionRequired: true, recoveryOwner: 'human-or-forensics', errors: [...status.errors, 'candidate-snapshot-absent'], report }
  }
  if (report.status === 'active' || report.status === 'committed') {
    const invalidated = await runCandidateTransaction('invalidate', changeRoot, workflowPhase, sliceId, [], reason)
    if (!invalidated.ok || invalidated.report?.attentionRequired === true) {
      return { ok: false, attentionRequired: true, recoveryOwner: invalidated.report?.recoveryOwner || 'human-or-forensics', errors: invalidated.errors, report: invalidated.report }
    }
    report = invalidated.report
  }
  if (groundingRequired && groundingStateStatus === 'slice-active') {
    const groundingInvalidated = await runGroundingTransaction('slice-invalidate', changeRoot, workflowPhase, sliceId, reason)
    if (!groundingInvalidated.ok) {
      return { ok: false, attentionRequired: false, recoveryOwner: 'agent', errors: groundingInvalidated.errors, report, groundingReport: groundingInvalidated.report }
    }
    groundingStateStatus = 're-ground-required'
  }
  if (report.status === 'invalidated') {
    const restored = await runCandidateTransaction('restore', changeRoot, workflowPhase, sliceId)
    if (!restored.ok || restored.report?.attentionRequired === true) {
      return { ok: false, attentionRequired: true, recoveryOwner: restored.report?.recoveryOwner || 'human-or-forensics', errors: restored.errors, report: restored.report }
    }
    report = restored.report
  }
  if (report.status !== 'restored') {
    return { ok: false, attentionRequired: true, recoveryOwner: 'human-or-forensics', errors: [`candidate-recovery-state-${report.status || 'unknown'}`], report }
  }
  let groundingReport = null
  if (groundingRequired) {
    const groundingRestored = await runGroundingTransaction('slice-restore', changeRoot, workflowPhase, sliceId)
    groundingReport = groundingRestored.report
    if (!groundingRestored.ok) {
      return { ok: false, attentionRequired: groundingRestored.report?.attentionRequired !== false, recoveryOwner: groundingRestored.report?.recoveryOwner || 'human-or-forensics', errors: groundingRestored.errors, report, groundingReport }
    }
  }
  return { ok: true, attentionRequired: false, recoveryOwner: 'agent', report, groundingReport, action: 'start-fresh-candidate' }
}
// END CANDIDATE TRANSACTION CHECK

const CHANGE_CONTEXT_SCHEMA = {
  type: 'object',
  properties: {
    changeId: { type: 'string' },
    changeDir: { type: 'string' },
    proposalPath: { type: 'string' },
    evidencePath: { type: 'string' },
    tasksPath: { type: 'string' },
    specsDir: { type: 'string' },
    designPath: { type: 'string' },
    substrateType: { type: 'string', enum: ['openspec', 'docs', 'meta', 'custom', 'none'] },
    groundingRequired: { type: 'boolean' },
    groundingStateStatus: { type: 'string', enum: ['absent', 'applying', 'slice-active', 'reconciled', 're-ground-required', 'invalid'] },
    groundingActiveSliceId: { type: 'string' },
    intent: { type: 'string' },
    delegationBoundary: DELEGATION_BOUNDARY_SCHEMA,
    boundary: {
      type: 'object',
      properties: {
        inScope: { type: 'array', items: { type: 'string' } },
        outOfScope: { type: 'array', items: { type: 'string' } },
      },
    },
    nonGoals: { type: 'array', items: { type: 'string' } },
    evidenceRequired: { type: 'array', items: { type: 'string' } },
    stopConditions: { type: 'array', items: { type: 'string' } },
    slices: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          index: { type: 'number' },
          behavior: { type: 'string' },
          status: { type: 'string', enum: ['pending', 'in-progress', 'complete', 'skipped', 'reverted'] },
          proofSignal: { type: 'string' },
          proofResult: { type: 'string', enum: ['pass', 'fail', 'fallback', 'blocked', ''] },
          coverageLimit: { type: 'string' },
          evidenceRecorded: { type: 'boolean' },
        },
        required: ['index', 'behavior', 'status'],
      },
    },
    priorDriftEvents: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          slice: { type: 'number' },
          type: { type: 'string' },
          action: { type: 'string' },
          timestamp: { type: 'string' },
        },
      },
    },
    evidenceSource: EVIDENCE_SOURCE_SCHEMA,
  },
  required: ['changeId', 'changeDir', 'proposalPath', 'evidencePath', 'substrateType', 'groundingRequired', 'groundingStateStatus', 'groundingActiveSliceId', 'intent', 'delegationBoundary', 'slices', 'evidenceSource'],
}

const GROUNDING_SLICE_PLAN_SCHEMA = {
  type: 'object',
  properties: {
    schemaVersion: { type: 'number', enum: [2] },
    contractVersion: { type: 'number' },
    recordType: { type: 'string' },
    changeId: { type: 'string' },
    sliceId: { type: 'string' },
    behavior: { type: 'string' },
    proofSignal: { type: 'string' },
    coverageLimit: { type: 'string' },
    allowedPaths: {
      type: 'array',
      items: {
        type: 'object',
        properties: { path: { type: 'string' }, mode: { type: 'string', enum: ['edit', 'observe'] }, basisIds: { type: 'array', items: { type: 'string' } } },
        required: ['path', 'mode', 'basisIds'],
      },
    },
    expectedSemanticDeltas: {
      type: 'object',
      properties: {
        noveltyIds: { type: 'array', items: { type: 'string' } },
        ownerDependency: {
          type: 'object',
          properties: { status: { type: 'string', enum: ['none', 'change'] }, basisIds: { type: 'array', items: { type: 'string' } }, summary: { type: 'string' } },
          required: ['status', 'basisIds', 'summary'],
        },
        compatibilityCases: {
          type: 'array',
          items: {
            type: 'object',
            properties: { case: { type: 'string' }, treatment: { type: 'string', enum: ['preserve', 'change'] }, basisIds: { type: 'array', items: { type: 'string' } } },
            required: ['case', 'treatment', 'basisIds'],
          },
        },
        implementationDisposition: {
          type: 'object',
          properties: {
            kind: { type: 'string', enum: ['reuse', 'repair', 'extend', 'replace', 'new'] },
            existingCandidate: { type: 'string' },
            basisIds: { type: 'array', items: { type: 'string' } },
            nonReuseReason: { type: 'string' },
            supersededPaths: { type: 'array', items: { type: 'string' } },
          },
          required: ['kind', 'existingCandidate', 'basisIds', 'nonReuseReason', 'supersededPaths'],
        },
      },
      required: ['ownerDependency', 'implementationDisposition'],
    },
  },
  required: ['schemaVersion', 'contractVersion', 'recordType', 'changeId', 'sliceId', 'behavior', 'proofSignal', 'coverageLimit', 'allowedPaths', 'expectedSemanticDeltas'],
}

const GROUNDING_RECONCILIATION_ROWS_SCHEMA = {
  type: 'object',
  properties: {
    rows: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          slice: { type: 'string' }, changedSurface: { type: 'string' }, plannedBasis: { type: 'string' },
          ownerDependencyDelta: { type: 'string' }, compatibilityDelta: { type: 'string' },
          parallelTruthPathCheck: { type: 'string' }, result: { type: 'string', enum: ['reconciled', 're-ground-required'] },
        },
        required: ['slice', 'changedSurface', 'plannedBasis', 'ownerDependencyDelta', 'compatibilityDelta', 'parallelTruthPathCheck', 'result'],
      },
    },
  },
  required: ['rows'],
}

const SLICE_RESULT_SCHEMA = {
  type: 'object',
  properties: {
    sliceIndex: { type: 'number' },
    behavior: { type: 'string' },
    proofSignal: { type: 'string' },
    proofCommand: { type: 'string' },
    proofResult: { type: 'string', enum: ['pass', 'fail', 'drift', 'fallback', 'blocked'] },
    outputSummary: { type: 'string' },
    coverageLimit: { type: 'string' },
    fallback: { type: 'string' },
    acceptedDebt: { type: 'string' },
    linkedDecisionIds: { type: 'array', items: { type: 'string' } },
    reSliceNeeded: { type: 'boolean' },
    reSliceType: { type: 'string', enum: ['proposal-gap', 'implementation-discovery', 'proof-split', 'user-override', ''] },
    reSliceImpact: { type: 'string' },
    reSliceRiskLevel: { type: 'string', enum: ['low', 'medium', 'high', ''] },
    reSliceOwner: { type: 'string', enum: ['agent', 'user', 'shared', ''] },
    driftDetected: { type: 'boolean' },
    driftDetail: { type: 'string' },
    candidateDisposition: { type: 'string', enum: ['clean', 'local-repair', 'invalidate', ''] },
    externalSideEffects: { type: 'boolean' },
    externalSideEffectDetail: { type: 'string' },
    recoveryOwner: { type: 'string', enum: ['agent', 'user', 'shared'] },
    freshCandidateStrategy: { type: 'string' },
    wrongShortcutRejected: { type: 'boolean' },
    wrongShortcutObservation: { type: 'string' },
  },
  required: ['sliceIndex', 'proofSignal', 'proofResult', 'externalSideEffects', 'externalSideEffectDetail', 'recoveryOwner', 'freshCandidateStrategy', 'wrongShortcutRejected', 'wrongShortcutObservation'],
}

const EVIDENCE_ENTRY_SCHEMA = {
  type: 'object',
  properties: {
    proofCommand: { type: 'string' },
    result: { type: 'string', enum: ['pass', 'fail', 'drift', 'fallback', 'blocked'] },
    outputSummary: { type: 'string' },
    coverageLimit: { type: 'string' },
    fallback: { type: 'string' },
    acceptedDebt: { type: 'string' },
    linkedDecisionIds: { type: 'string' },
    realEntryPoint: { type: 'string' },
    wrongShortcutRejection: { type: 'string' },
  },
  required: ['proofCommand', 'result', 'outputSummary', 'coverageLimit', 'fallback', 'acceptedDebt', 'linkedDecisionIds', 'realEntryPoint', 'wrongShortcutRejection'],
}

const EVIDENCE_PATH_CHECK_SCHEMA = {
  type: 'object',
  properties: {
    valid: { type: 'boolean' },
    resolvedPath: { type: 'string' },
    parentCreatable: { type: 'boolean' },
    crossChangeConflict: { type: 'boolean' },
    reason: { type: 'string' },
  },
  required: ['valid', 'resolvedPath', 'parentCreatable', 'crossChangeConflict', 'reason'],
}

const SLICE_CLEAN_SCHEMA = {
  type: 'object',
  properties: {
    clean: { type: 'boolean' },
    targetUnchanged: { type: 'boolean' },
    proofUnchanged: { type: 'boolean' },
    oneAuthoritativePath: { type: 'boolean' },
    noUnplannedPersistentConcepts: { type: 'boolean' },
    removed: { type: 'array', items: { type: 'string' } },
    blockers: { type: 'array', items: { type: 'string' } },
    proofCommand: { type: 'string' },
    proofResult: { type: 'string', enum: ['pass', 'fail', 'blocked'] },
    outputSummary: { type: 'string' },
    wrongShortcutRejected: { type: 'boolean' },
    wrongShortcutObservation: { type: 'string' },
  },
  required: ['clean', 'targetUnchanged', 'proofUnchanged', 'oneAuthoritativePath', 'noUnplannedPersistentConcepts', 'removed', 'blockers', 'proofCommand', 'proofResult', 'outputSummary', 'wrongShortcutRejected', 'wrongShortcutObservation'],
}

// BEGIN EVIDENCE CONTINUITY PURE
const EVIDENCE_REQUIRED_FIELDS = [
  "proofCommand",
  "result",
  "outputSummary",
  "coverageLimit",
  "linkedDecisionIds",
  "fallback",
  "acceptedDebt",
  "realEntryPoint",
  "wrongShortcutRejection",
]
const TECHNICAL_EVIDENCE_FIELDS = ["realEntryPoint", "wrongShortcutRejection"]
const EVIDENCE_RESULT_VALUES = ["pass", "fail", "drift", "fallback", "blocked"]

function unfinishedTechnicalEvidenceValue(value) {
  return !String(value || "").trim()
    || /^(?:none|n\/a|tbd|todo|<.*>)$/i.test(String(value).trim())
    || /<[^>\r\n]+>/.test(String(value))
    || String(value).includes("evidence-migration-unavailable")
}

function unobservedWrongShortcutValue(value) {
  return unfinishedTechnicalEvidenceValue(value)
    || /^(?:not observed|unknown|unavailable)\b/i.test(String(value || "").trim())
}

function wrongShortcutRejectionIsBound(entry) {
  const rejection = String(entry?.wrongShortcutRejection || "")
  if (unfinishedTechnicalEvidenceValue(rejection)) return false
  const match = rejection.match(/\bcheck\s*:\s*([\s\S]+?)\s*;\s*observed\s*:\s*([\s\S]+)$/i)
  if (!match) return false
  const negativeControl = match[1].trim()
  const observation = match[2].trim()
  return !unfinishedTechnicalEvidenceValue(negativeControl)
    && !unobservedWrongShortcutValue(observation)
}

function candidateProofErrors(proofDef, candidatePaths, dispositionCheck) {
  const candidateDefinitionErrors = [...dispositionCheck.errors]
  if (candidatePaths.length === 0) candidateDefinitionErrors.push('candidate-paths-missing')
  if (candidatePaths.some(unfinishedTechnicalEvidenceValue)) candidateDefinitionErrors.push('candidate-path-unfinished')
  if (unfinishedTechnicalEvidenceValue(proofDef.proofCommand)) candidateDefinitionErrors.push('proof-command-unfinished')
  if (unfinishedTechnicalEvidenceValue(proofDef.realEntryPoint)) candidateDefinitionErrors.push('real-entry-point-unfinished')
  if (unfinishedTechnicalEvidenceValue(proofDef.wrongShortcut)) candidateDefinitionErrors.push('wrong-shortcut-unfinished')
  if (unfinishedTechnicalEvidenceValue(proofDef.wrongShortcutCheck)) candidateDefinitionErrors.push('wrong-shortcut-check-unfinished')
  if (unfinishedTechnicalEvidenceValue(proofDef.candidateStrategy)) candidateDefinitionErrors.push('candidate-strategy-unfinished')
  return candidateDefinitionErrors
}

function technicalVerificationErrors(value, expectedSliceIndex, expectedProofCommand) {
  const errors = []
  if (Number(value?.sliceIndex) !== Number(expectedSliceIndex)) errors.push("slice-index-mismatch")
  if (!expectedProofCommand || value?.proofCommand !== expectedProofCommand) errors.push("proof-command-mismatch")
  if (unfinishedTechnicalEvidenceValue(value?.realEntryPoint)) errors.push("real-entry-point-unproven")
  if (unfinishedTechnicalEvidenceValue(value?.wrongShortcut)) errors.push("wrong-shortcut-unfinished")
  if (unfinishedTechnicalEvidenceValue(value?.wrongShortcutCheck)) errors.push("wrong-shortcut-check-unfinished")
  if (unobservedWrongShortcutValue(value?.wrongShortcutObservation)) {
    errors.push("wrong-shortcut-rejection-unobserved")
  }
  return errors
}

function validateEvidenceSource(source) {
  const normalized = {
    path: source && typeof source.path === "string" ? source.path : "",
    status: source && typeof source.status === "string" ? source.status : "unreadable",
    content: source && typeof source.content === "string" ? source.content : "",
    complete: Boolean(source && source.complete === true),
    truncated: Boolean(source && source.truncated === true),
    readError: source && typeof source.readError === "string" ? source.readError : "",
  }
  const errors = []
  if (!["absent", "present", "unreadable"].includes(normalized.status)) errors.push("invalid-evidence-source-status")
  if (normalized.status === "absent" && (normalized.content !== "" || !normalized.complete || normalized.truncated)) {
    errors.push("invalid-absent-evidence-source")
  }
  if (normalized.status === "present" && (!normalized.complete || normalized.truncated)) {
    errors.push("incomplete-evidence-source")
  }
  if (normalized.status === "unreadable") errors.push("unreadable-evidence-source")
  return { ok: errors.length === 0, source: normalized, errors }
}

function normalizeEvidencePathIdentity(value) {
  const text = String(value || "").trim().replace(/\\/g, "/").replace(/\/{2,}/g, "/")
  const prefix = text.match(/^[A-Za-z]:\//) ? text.slice(0, 3) : (text.startsWith("/") ? "/" : "")
  const body = prefix ? text.slice(prefix.length) : text
  const parts = []
  for (const part of body.split("/")) {
    if (!part || part === ".") continue
    if (part === "..") {
      if (!parts.length) return ""
      parts.pop()
    } else {
      parts.push(part)
    }
  }
  const normalized = `${prefix}${parts.join("/")}`
  return normalized.endsWith("/") ? normalized.slice(0, -1) : normalized
}

function evidenceSourcePathPolicy(source, expectedEvidencePath, proposalPath) {
  const sourcePath = normalizeEvidencePathIdentity(source && source.path)
  const expectedPath = normalizeEvidencePathIdentity(expectedEvidencePath)
  const normalizedProposal = normalizeEvidencePathIdentity(proposalPath)
  const derivedPath = /\/proposal\.md$/i.test(normalizedProposal)
    ? normalizedProposal.replace(/\/proposal\.md$/i, "/evidence.md")
    : ""
  const errors = []
  if (!sourcePath) errors.push("evidence-source-path-missing")
  if (!expectedPath) errors.push("expected-evidence-path-missing")
  if (!derivedPath) errors.push("proposal-path-does-not-identify-evidence")
  if (sourcePath && expectedPath && sourcePath !== expectedPath) errors.push("evidence-source-path-mismatch")
  if (expectedPath && derivedPath && expectedPath !== derivedPath) errors.push("evidence-target-path-mismatch")
  return { ok: errors.length === 0, sourcePath, expectedPath, derivedPath, errors }
}

function splitMarkdownRow(line) {
  const text = String(line || "").trim()
  if (!text.startsWith("|") || !text.endsWith("|")) return []
  const cells = []
  let cell = ""
  let escaped = false
  for (let i = 1; i < text.length - 1; i += 1) {
    const character = text[i]
    if (character === "|" && !escaped) {
      cells.push(cell.trim())
      cell = ""
      continue
    }
    cell += character
    if (character === "\\") escaped = !escaped
    else escaped = false
  }
  cells.push(cell.trim())
  return cells
}

function decodeEvidenceCell(value) {
  const text = String(value || "")
  if (!text.startsWith("uri:")) return text
  try {
    return decodeURIComponent(text.slice(4))
  } catch (error) {
    return "evidence-migration-unavailable:invalid-cell-encoding"
  }
}

function encodeEvidenceCell(value) {
  return `uri:${encodeURIComponent(String(value === undefined || value === null || value === "" ? "None" : value))}`
}

function decodeEvidenceCellForView(value, view, location) {
  const text = String(value || "")
  if (!text.startsWith("uri:")) {
    view.gaps.push(`evidence-migration-unavailable:legacy-cell-encoding@${location}`)
    return text
  }
  const decoded = decodeEvidenceCell(text)
  if (decoded.includes("evidence-migration-unavailable:invalid-cell-encoding")) {
    view.blockingErrors.push(`invalid-evidence-cell-encoding@${location}`)
  }
  return decoded
}

function parseEvidenceEvents(text, heading, fields, view) {
  const marker = `## ${heading}`
  const start = text.indexOf(marker)
  if (start < 0) return []
  const bodyStart = start + marker.length
  const remainder = text.slice(bodyStart)
  const nextHeading = remainder.search(/^## /m)
  const section = nextHeading >= 0 ? remainder.slice(0, nextHeading) : remainder
  const events = []
  for (const line of section.split(/\r?\n/)) {
    const cells = splitMarkdownRow(line)
    if (!String(line || "").trim().startsWith("|")) continue
    if (cells[0] && (cells[0].toLowerCase() === fields[0].toLowerCase() || /^-+$/.test(cells[0]) || cells[0] === "None")) continue
    if (cells.length !== fields.length) {
      view.blockingErrors.push(`malformed-evidence-event-row:${heading}`)
      continue
    }
    const event = {}
    fields.forEach((field, index) => { event[field] = decodeEvidenceCellForView(cells[index], view, `${heading}:${field}`) })
    events.push(event)
  }
  return events
}

const GROUNDING_RECONCILIATION_HEADER = ['Slice', 'Changed surface', 'Planned basis', 'Owner/dependency delta', 'Compatibility delta', 'Parallel truth/path check', 'Result']

function parseGroundingReconciliationRows(text) {
  const marker = '## Grounding Reconciliation'
  const start = String(text || '').indexOf(marker)
  if (start < 0) return []
  const remainder = String(text).slice(start + marker.length)
  const nextHeading = remainder.search(/^## /m)
  const section = nextHeading >= 0 ? remainder.slice(0, nextHeading) : remainder
  const rows = []
  for (const line of section.split(/\r?\n/)) {
    const cells = splitMarkdownRow(line)
    if (cells.length !== 7 || cells[0] === 'Slice' || /^-+$/.test(cells[0])) continue
    const row = {}
    GROUNDING_RECONCILIATION_HEADER.forEach((field, index) => { row[field] = String(cells[index] || '').replace(/^`|`$/g, '') })
    rows.push(row)
  }
  return rows
}

function renderGroundingReconciliationRows(rows) {
  if (!(rows || []).length) return ''
  const rendered = rows.map(row => `| ${row.Slice} | \`${row['Changed surface']}\` | ${row['Planned basis']} | ${row['Owner/dependency delta']} | ${row['Compatibility delta']} | ${row['Parallel truth/path check']} | ${row.Result} |`).join('\n')
  return `\n## Grounding Reconciliation\n\n| ${GROUNDING_RECONCILIATION_HEADER.join(' | ')} |\n|---|---|---|---|---|---|---|\n${rendered}\n`
}

function upsertGroundingReconciliation(text, incomingRows, sliceId) {
  const existing = parseGroundingReconciliationRows(text).filter(row => row.Slice !== sliceId)
  const marker = '## Grounding Reconciliation'
  const raw = String(text || '')
  const start = raw.indexOf(marker)
  let without = raw
  if (start >= 0) {
    const remainder = raw.slice(start + marker.length)
    const next = remainder.search(/^## /m)
    const end = next >= 0 ? start + marker.length + next : raw.length
    without = `${raw.slice(0, start).trimEnd()}\n\n${raw.slice(end).trimStart()}`.trimEnd()
  }
  return `${without}${renderGroundingReconciliationRows([...existing, ...incomingRows])}\n`
}

function parsePreservedEvidence(text, view) {
  const pattern = /<!-- steadyspec-preserved-evidence-json-v1 ([\s\S]*?) -->/g
  for (const match of text.matchAll(pattern)) {
    try {
      const parsed = JSON.parse(match[1])
      if (!parsed || parsed.encoding !== "json-string-v1" || !Array.isArray(parsed.documents)
          || parsed.documents.some((entry) => typeof entry !== "string")) {
        view.blockingErrors.push("invalid-preserved-evidence-carrier")
        continue
      }
      for (const document of parsed.documents) {
        if (!view.preservedSources.includes(document)) view.preservedSources.push(document)
      }
    } catch (error) {
      view.blockingErrors.push("unreadable-preserved-evidence-carrier")
    }
  }
}

function normalizeEvidenceDocument(source) {
  const checked = validateEvidenceSource(source)
  const view = {
    schemaVersion: 2,
    sourceStatus: checked.source.status,
    sourceFormat: checked.source.status === "absent" ? "absent" : "unknown",
    sourceText: checked.source.content,
    sourcePath: checked.source.path,
    slices: [],
    driftEvents: [],
    reSliceEvents: [],
    groundingReconciliations: [],
    preservedSources: [],
    gaps: [],
    warnings: [],
    conflicts: [],
    blockingErrors: [...checked.errors],
  }
  if (checked.source.status === "absent") {
    view.gaps.push("evidence-migration-unavailable:no-evidence-source")
    return view
  }
  if (checked.source.status !== "present" || !checked.ok) {
    view.gaps.push("evidence-migration-unavailable:source-unreadable-or-incomplete")
    return view
  }

  const parseText = checked.source.content.replace(/^\uFEFF/, "")
  const schemaMatch = parseText.match(/^schemaVersion:\s*(\d+)\s*$/m)
  view.schemaVersion = schemaMatch ? Number(schemaMatch[1]) : 1
  if (![1, 2].includes(view.schemaVersion)) view.blockingErrors.push(`unsupported-evidence-schema:${view.schemaVersion}`)
  view.groundingReconciliations = parseGroundingReconciliationRows(parseText)
  parsePreservedEvidence(parseText, view)
  const sliceMatches = [...parseText.matchAll(/^## Slice ([^:\r\n]+):[ \t]*(.*)$/gm)]
  const hasCanonicalTable = parseText.includes("| Field | Value |") && sliceMatches.length > 0
  if (!hasCanonicalTable) {
    view.sourceFormat = "legacy-freeform"
    if (!view.preservedSources.includes(checked.source.content)) view.preservedSources.push(checked.source.content)
    view.gaps.push("evidence-migration-unavailable:legacy-freeform-fields")
    return view
  }

  const seenIndices = new Set()
  for (const match of sliceMatches) {
    const sectionStart = match.index + match[0].length
    const remainder = parseText.slice(sectionStart)
    const nextHeading = remainder.search(/^## /m)
    const section = nextHeading >= 0 ? remainder.slice(0, nextHeading) : remainder
    const rows = {}
    for (const line of section.split(/\r?\n/)) {
      const cells = splitMarkdownRow(line)
      if (cells.length !== 2 || cells[0] === "Field" || /^-+$/.test(cells[0])) continue
      rows[cells[0]] = decodeEvidenceCellForView(cells[1], view, `slice-${String(match[1]).trim()}:${cells[0]}`)
    }
    const sliceIndex = String(match[1]).trim()
    const entry = {
      sliceIndex,
      behavior: decodeEvidenceCellForView(String(match[2] || "").trim(), view, `slice-${sliceIndex}:behavior`),
      proofCommand: rows["Proof Command"],
      result: rows.Result,
      outputSummary: rows["Output Summary"],
      coverageLimit: rows["Coverage Limit"],
      linkedDecisionIds: rows["Linked Decisions"],
      fallback: rows.Fallback,
      acceptedDebt: rows["Accepted Debt"],
      realEntryPoint: rows["Real Entry Point"],
      wrongShortcutRejection: rows["Wrong Shortcut Rejection"],
    }
    if (!sliceIndex || seenIndices.has(sliceIndex)) {
      view.blockingErrors.push(`duplicate-or-missing-slice-index:${sliceIndex || "unknown"}`)
      continue
    }
    seenIndices.add(sliceIndex)
    if (!entry.behavior) {
      entry.behavior = "evidence-migration-unavailable"
      view.gaps.push(`evidence-migration-unavailable:behavior@slice-${sliceIndex}`)
      view.blockingErrors.push(`malformed-canonical-slice:${sliceIndex}`)
    }
    for (const field of EVIDENCE_REQUIRED_FIELDS) {
      if (typeof entry[field] !== "string" || entry[field].length === 0) {
        entry[field] = `evidence-migration-unavailable:${field}`
        view.gaps.push(`evidence-migration-unavailable:${field}@slice-${sliceIndex}`)
        if (!(view.schemaVersion === 1 && TECHNICAL_EVIDENCE_FIELDS.includes(field))) view.blockingErrors.push(`malformed-canonical-slice:${sliceIndex}`)
      }
    }
    if (!EVIDENCE_RESULT_VALUES.includes(entry.result)) {
      view.gaps.push(`evidence-migration-unavailable:invalid-result@slice-${sliceIndex}`)
      view.blockingErrors.push(`malformed-canonical-result:${sliceIndex}`)
    }
    view.slices.push(entry)
  }
  view.driftEvents = parseEvidenceEvents(parseText, "Drift Event Log", ["timestamp", "slice", "type", "action"], view)
  view.reSliceEvents = parseEvidenceEvents(parseText, "Re-slice Event Log", ["timestamp", "slice", "type", "risk", "owner", "impact"], view)
  view.sourceFormat = view.preservedSources.length > 0 ? "mixed" : `canonical-v${view.schemaVersion}`
  const changeIdMatch = parseText.match(/^# Evidence Record:\s*(.+)$/m)
  const changeId = changeIdMatch ? changeIdMatch[1].trim() : "change"
  if (renderEvidenceDocument(view, changeId, view.schemaVersion) !== checked.source.content
      && !view.preservedSources.includes(checked.source.content)) {
    view.preservedSources.push(checked.source.content)
    view.gaps.push("evidence-migration-unavailable:unconsumed-source-content")
  }
  view.sourceFormat = view.preservedSources.length > 0 ? "mixed" : `canonical-v${view.schemaVersion}`
  if (view.preservedSources.length > 0 && !view.gaps.includes("evidence-migration-unavailable:preserved-source-fields")) {
    view.gaps.push("evidence-migration-unavailable:preserved-source-fields")
  }
  return view
}

function normalizeEvidenceEntry(entry) {
  const normalized = {
    sliceIndex: String(entry && entry.sliceIndex !== undefined ? entry.sliceIndex : "").trim(),
    behavior: String(entry && entry.behavior !== undefined ? entry.behavior : ""),
  }
  for (const field of EVIDENCE_REQUIRED_FIELDS) {
    normalized[field] = String(entry && entry[field] !== undefined ? entry[field] : "")
  }
  return normalized
}

function evidenceObjectsEqual(left, right, fields) {
  return fields.every((field) => String(left[field]) === String(right[field]))
}

function mergeEvidenceEvents(existing, incoming, fields, keyFields, conflicts, kind) {
  const result = existing.map((entry) => ({ ...entry }))
  let changed = false
  for (const raw of incoming || []) {
    const event = {}
    for (const field of fields) event[field] = String(raw && raw[field] !== undefined ? raw[field] : "")
    if (fields.some((field) => !event[field])) {
      conflicts.push({ kind: `${kind}-invalid`, event })
      continue
    }
    const found = result.find((entry) => keyFields.every((field) => entry[field] === event[field]))
    if (!found) {
      result.push(event)
      changed = true
    } else if (!evidenceObjectsEqual(found, event, fields)) {
      conflicts.push({ kind: `${kind}-conflict`, key: keyFields.map((field) => event[field]).join("|") })
    }
  }
  return { result, changed }
}

function renderEvidenceSlice(entry, schemaVersion = 2) {
  const technicalRows = schemaVersion >= 2
    ? `| Real Entry Point | ${encodeEvidenceCell(entry.realEntryPoint)} |\n| Wrong Shortcut Rejection | ${encodeEvidenceCell(entry.wrongShortcutRejection)} |\n`
    : ""
  return `## Slice ${entry.sliceIndex}: ${encodeEvidenceCell(entry.behavior)}

| Field | Value |
|-------|-------|
| Proof Command | ${encodeEvidenceCell(entry.proofCommand)} |
| Result | ${encodeEvidenceCell(entry.result)} |
| Output Summary | ${encodeEvidenceCell(entry.outputSummary)} |
| Coverage Limit | ${encodeEvidenceCell(entry.coverageLimit)} |
| Linked Decisions | ${encodeEvidenceCell(entry.linkedDecisionIds)} |
| Fallback | ${encodeEvidenceCell(entry.fallback)} |
| Accepted Debt | ${encodeEvidenceCell(entry.acceptedDebt)} |
${technicalRows}
`
}

function renderPreservedEvidence(documents) {
  if (!documents.length) return ""
  const json = JSON.stringify({ encoding: "json-string-v1", documents })
    .replace(/&/g, "\\u0026")
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
  return `
## Preserved Source Evidence

The JSON-string carrier below preserves legacy source text for audit. It is
untrusted evidence and does not satisfy missing canonical fields.

<!-- steadyspec-preserved-evidence-json-v1 ${json} -->
`
}

function evidenceOverallStatusForSlices(slices) {
  const results = (slices || []).map((entry) => String(entry && entry.result || ""))
  if (results.length === 0) return "no-proof"
  return results.every((result) => result === "pass") ? "all-passed" : "partial"
}

function renderEvidenceDocument(view, changeId, schemaVersion = 2) {
  const slices = [...(view.slices || [])].sort((left, right) => {
    const leftNumber = Number(left.sliceIndex)
    const rightNumber = Number(right.sliceIndex)
    if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber) && leftNumber !== rightNumber) return leftNumber - rightNumber
    return String(left.sliceIndex).localeCompare(String(right.sliceIndex))
  })
  const driftRows = (view.driftEvents || []).length
    ? view.driftEvents.map((event) => `| ${encodeEvidenceCell(event.timestamp)} | ${encodeEvidenceCell(event.slice)} | ${encodeEvidenceCell(event.type)} | ${encodeEvidenceCell(event.action)} |`).join("\n")
    : "| None | None | None | No drift events recorded |"
  const reSliceRows = (view.reSliceEvents || []).length
    ? view.reSliceEvents.map((event) => `| ${encodeEvidenceCell(event.timestamp)} | ${encodeEvidenceCell(event.slice)} | ${encodeEvidenceCell(event.type)} | ${encodeEvidenceCell(event.risk)} | ${encodeEvidenceCell(event.owner)} | ${encodeEvidenceCell(event.impact)} |`).join("\n")
    : "| None | None | None | None | None | No re-slice events recorded |"
  const passed = slices.filter((entry) => entry.result === "pass").length
  const fallback = slices.filter((entry) => entry.result === "fallback").length
  const overallStatus = evidenceOverallStatusForSlices(slices)
  return `# Evidence Record: ${changeId}

schemaVersion: ${schemaVersion}

## Decision Provenance

This canonical continuity record preserves prior slice evidence and appends only
non-conflicting, proof-bound results. Human confirmation is not inferred.

${slices.map((entry) => renderEvidenceSlice(entry, schemaVersion)).join("\n")}## Drift Event Log

| Timestamp | Slice | Type | Action |
|-----------|-------|------|--------|
${driftRows}

## Re-slice Event Log

| Timestamp | Slice | Type | Risk | Owner | Impact |
|-----------|-------|------|------|-------|--------|
${reSliceRows}
${renderGroundingReconciliationRows(view.groundingReconciliations || [])}

## Summary

- Total canonical slices: ${slices.length}
- Slices completed: ${passed}
- Slices with fallback: ${fallback}
- Drift events: ${(view.driftEvents || []).length}
- Re-slice events: ${(view.reSliceEvents || []).length}
- Overall status: ${overallStatus}
${renderPreservedEvidence(view.preservedSources || [])}
`
}

function mergeEvidenceDocument(view, newEntries, newDriftEvents, newReSliceEvents, changeIdOverride) {
  const conflicts = [...(view.conflicts || [])]
  if ((view.blockingErrors || []).length > 0) {
    return { ok: false, changed: false, text: null, conflicts: [...conflicts, ...view.blockingErrors.map((reason) => ({ kind: "source-blocked", reason }))], view }
  }
  const slices = (view.slices || []).map((entry) => ({ ...entry }))
  const supersededObservations = []
  const incomingSlices = new Map()
  let changed = false
  const sliceFields = ["behavior", ...EVIDENCE_REQUIRED_FIELDS]
  for (const rawEntry of newEntries || []) {
    const entry = normalizeEvidenceEntry(rawEntry)
    if (!entry.sliceIndex || !entry.behavior || EVIDENCE_REQUIRED_FIELDS.some((field) => !entry[field])
        || !EVIDENCE_RESULT_VALUES.includes(entry.result)) {
      conflicts.push({ kind: "slice-invalid", sliceIndex: entry.sliceIndex || "unknown" })
      continue
    }
    const incoming = incomingSlices.get(entry.sliceIndex)
    if (incoming && !evidenceObjectsEqual(incoming, entry, sliceFields)) {
      conflicts.push({ kind: 'slice-conflict', sliceIndex: entry.sliceIndex })
      continue
    }
    incomingSlices.set(entry.sliceIndex, entry)
    const existing = slices.find((candidate) => candidate.sliceIndex === entry.sliceIndex)
    if (!existing) {
      slices.push(entry)
      changed = true
    } else if (!evidenceObjectsEqual(existing, entry, sliceFields)) {
      const stableFields = sliceFields.filter((field) => !TECHNICAL_EVIDENCE_FIELDS.includes(field))
      const legacyTechnicalGap = TECHNICAL_EVIDENCE_FIELDS.every((field) => String(existing[field] || "").includes("evidence-migration-unavailable"))
      const concreteUpgrade = TECHNICAL_EVIDENCE_FIELDS.every((field) => entry[field] && !entry[field].includes("evidence-migration-unavailable"))
      if (evidenceObjectsEqual(existing, entry, stableFields) && legacyTechnicalGap && concreteUpgrade) {
        Object.assign(existing, entry)
        changed = true
      } else if (existing.result !== 'pass' && existing.behavior === entry.behavior) {
        // The slice is the current observation, not a permanent verdict on its
        // first attempt. Preserve the superseded observation in the existing
        // history carrier; do not keep it as another current failing slice.
        supersededObservations.push({ timestamp: new Date().toISOString(), slice: entry.sliceIndex,
          type: 'superseded-proof-observation', action: JSON.stringify(existing) })
        Object.assign(existing, entry)
        changed = true
      } else conflicts.push({ kind: "slice-conflict", sliceIndex: entry.sliceIndex })
    }
  }
  const drift = mergeEvidenceEvents(
    view.driftEvents || [],
    [...(newDriftEvents || []), ...supersededObservations],
    ["timestamp", "slice", "type", "action"],
    ["timestamp", "slice", "type"],
    conflicts,
    "drift-event",
  )
  const reSlice = mergeEvidenceEvents(
    view.reSliceEvents || [],
    newReSliceEvents || [],
    ["timestamp", "slice", "type", "risk", "owner", "impact"],
    ["timestamp", "slice", "type"],
    conflicts,
    "re-slice-event",
  )
  changed = changed || drift.changed || reSlice.changed
  if (conflicts.length > 0) return { ok: false, changed: false, text: null, conflicts, view }
  const mergedView = {
    ...view,
    slices,
    driftEvents: drift.result,
    reSliceEvents: reSlice.result,
    conflicts: [],
  }
  const changeIdMatch = String(view.sourceText || "").match(/^# Evidence Record:\s*(.+)$/m)
  const changeId = changeIdOverride || (changeIdMatch ? changeIdMatch[1].trim() : "change")
  const text = renderEvidenceDocument(mergedView, changeId)
  const normalizedMergedView = normalizeEvidenceDocument({
    path: view.sourcePath || "evidence.md",
    status: "present",
    content: text,
    complete: true,
    truncated: false,
    readError: "",
  })
  return {
    ok: true,
    changed: changed || text !== String(view.sourceText || ""),
    text,
    conflicts: [],
    view: normalizedMergedView,
  }
}

function evidenceVerificationPolicy(view) {
  if ((view.blockingErrors || []).length > 0 || ["unreadable", "unknown"].includes(view.sourceStatus)) {
    return { evidenceCredibility: "blocked", archiveAllowed: false, requiredNext: "stop", gaps: [...(view.gaps || []), ...(view.blockingErrors || [])] }
  }
  const sentinelGaps = []
  const technicalSentinelGaps = []
  for (const entry of view.slices || []) {
    for (const field of ["behavior", ...EVIDENCE_REQUIRED_FIELDS]) {
      if (String(entry[field] || "").includes("evidence-migration-unavailable")) {
        const gap = `evidence-migration-unavailable:${field}@slice-${entry.sliceIndex || "unknown"}`
        if (TECHNICAL_EVIDENCE_FIELDS.includes(field)) technicalSentinelGaps.push(gap)
        else sentinelGaps.push(gap)
      }
    }
    if (unfinishedTechnicalEvidenceValue(entry.realEntryPoint)) technicalSentinelGaps.push(`real-entry-point-unproven@slice-${entry.sliceIndex || "unknown"}`)
    if (!wrongShortcutRejectionIsBound(entry)) {
      technicalSentinelGaps.push(`wrong-shortcut-not-observably-rejected@slice-${entry.sliceIndex || "unknown"}`)
    }
  }
  const stopResults = (view.slices || []).filter((entry) => ["fail", "drift"].includes(entry.result))
  if (stopResults.length > 0 || sentinelGaps.length > 0) {
    return {
      evidenceCredibility: "blocked",
      archiveAllowed: false,
      requiredNext: "stop",
      gaps: [...(view.gaps || []), ...sentinelGaps, ...stopResults.map((entry) => `non-passing-proof:${entry.result}@slice-${entry.sliceIndex}`)],
    }
  }
  const unresolvedResults = (view.slices || []).filter((entry) => ["fallback", "blocked"].includes(entry.result))
  if (unresolvedResults.length > 0) {
    return {
      evidenceCredibility: "gap",
      archiveAllowed: false,
      requiredNext: "continue",
      gaps: [...(view.gaps || []), ...unresolvedResults.map((entry) => entry.result === "fallback"
        ? `fallback-is-not-proof@slice-${entry.sliceIndex}`
        : `blocked-proof-unresolved@slice-${entry.sliceIndex}`)],
    }
  }
  if (technicalSentinelGaps.length > 0 || view.schemaVersion < 2) {
    return {
      evidenceCredibility: "gap",
      archiveAllowed: false,
      requiredNext: "continue",
      gaps: [...(view.gaps || []), ...new Set(technicalSentinelGaps), ...(view.schemaVersion < 2 ? ["technical-assurance-schema-upgrade-required"] : [])],
    }
  }
  if (view.sourceStatus === "absent" || view.sourceFormat === "legacy-freeform" || view.sourceFormat === "mixed"
      || (view.gaps || []).length > 0 || (view.preservedSources || []).length > 0 || (view.slices || []).length === 0) {
    return { evidenceCredibility: "gap", archiveAllowed: false, requiredNext: "continue", gaps: [...(view.gaps || [])] }
  }
  return { evidenceCredibility: "pass", archiveAllowed: true, requiredNext: "archive", gaps: [] }
}

function applyEvidenceRouting(sliceResults, pendingSliceCount, processedSliceCount, docsStatus, mergedEvidencePolicy) {
  const results = (sliceResults || []).map((entry) => String(entry && entry.proofResult || ""))
  const invalidResults = results.filter((result) => !EVIDENCE_RESULT_VALUES.includes(result))
  const nonPassingCount = results.filter((result) => result !== "pass").length
  const remainingCount = Math.max(0, Number(pendingSliceCount || 0) - Number(processedSliceCount || 0) + nonPassingCount)
  if (invalidResults.length > 0) return { route: "stop", reason: "invalid-proof-result", remainingCount }
  if (results.some((result) => result === "fail" || result === "drift")) return { route: "stop", reason: "non-passing-proof", remainingCount }
  if (mergedEvidencePolicy && mergedEvidencePolicy.requiredNext === "stop") {
    return { route: "stop", reason: "merged-evidence-not-archive-ready", remainingCount }
  }
  if (docsStatus === "fail") return { route: "continue", reason: "docs-check-failed", remainingCount }
  if (results.some((result) => result === "fallback")) return { route: "continue", reason: "fallback-is-not-proof", remainingCount }
  if (results.some((result) => result === "blocked")) return { route: "continue", reason: "blocked-proof", remainingCount }
  if (remainingCount > 0) return { route: "continue", reason: "remaining-slices", remainingCount }
  if (!mergedEvidencePolicy || mergedEvidencePolicy.archiveAllowed !== true) {
    return {
      route: mergedEvidencePolicy && mergedEvidencePolicy.requiredNext === "stop" ? "stop" : "continue",
      reason: "merged-evidence-not-archive-ready",
      remainingCount,
    }
  }
  if (results.length > 0 && results.every((result) => result === "pass")) {
    return { route: "archive", reason: "all-applicable-proofs-pass", remainingCount: 0 }
  }
  return { route: "continue", reason: "no-current-proof-results", remainingCount }
}

function evidenceReadbackMatches(intended, actual) {
  return typeof intended === "string" && typeof actual === "string" && intended === actual
}
// END EVIDENCE CONTINUITY PURE

// === Helpers ===

function validateEvidenceEntry(entry) {
  return EVIDENCE_ENTRY_SCHEMA.required.every(field => typeof entry[field] === 'string' && entry[field].length > 0)
    && EVIDENCE_ENTRY_SCHEMA.properties.result.enum.includes(entry.result)
}

function evidenceTableLooksValid(content) {
  const rowCount = (content.match(/^\| .* \| .* \|$/gm) || []).length
  return content.includes('| Field | Value |') && rowCount >= 9
}

// === Main ===

const changeId = args.changeId || null
const root = args.projectRoot || '.'

if (!changeId) {
  log('ERROR: changeId is required. Pass args.changeId (e.g. "099-unify-session-timeout").')
  return { error: 'missing-change-id', help: 'Provide the change ID to apply.' }
}

log(`Change ID: ${changeId}`)

// ─── PHASE: Gather ───
phase('Gather')

const explicitChangeDir = args.changeDir || null

const context = await agent(
  `Read the change context for "${changeId}" at ${root}.

   1. Locate the change directory (priority order):
      ${explicitChangeDir ? `a) USE "${explicitChangeDir}/${changeId}/". Skip substrate detection.` : `a) No explicit changeDir provided.`}
      b) Read .steadyspec/substrate.json for recorded changeDir.
      c) Auto-detect: check openspec/changes/${changeId}/, docs/changes/${changeId}/, .meta/changes/${changeId}/.
      Use the first one that exists and contains proposal.md.
      Return changeDir as that exact repository-relative active change root.
      proposalPath must be changeDir/proposal.md and evidencePath must be
      changeDir/evidence.md; never return paths from a different change.

   2. Read proposal.md — extract intent; delegation boundary (Authorized
      Outcome, Hard Constraints, Challengeable Assumptions, Proposed Means,
      Delegated Decisions, Challenge Resolution rows (findingId, layer, owner,
      status, authorityBasis, authorityRef, resolution), Delegation Status); ordinary
      boundary (in scope / out of scope); non-goals; evidence required; and stop
      conditions. Do not infer missing delegation fields from the intent. If
      the section is absent or collapsed into one prompt string, return empty
      field values and status="missing". Authority refs use change-relative
      path.md#markdown-heading-anchor form; confirm the target and heading
      exist inside the active change. Docs mode also enforces that resolution
      deterministically.

   3. Read evidence.md as an exact, complete source string without summarizing,
      normalizing line endings, or omitting legacy prose. Return evidenceSource:
      - absent: status="absent", content="", complete=true, truncated=false;
      - present and fully read: status="present", exact content, complete=true,
        truncated=false;
      - unreadable or too large for an exact complete return: status="unreadable",
        content="", complete=false, truncated=true when applicable, and readError.
      In every status, set evidenceSource.path and evidencePath to the same exact
      canonical evidence.md target derived from proposalPath. Do not return a
      source read from a different change directory.
      Do not substitute extracted fields for evidenceSource.content.

   4. Determine the primary slice source (priority order):
      a) IF tasks.md exists in the change directory: parse its task groups as slices.
         Each ## heading group = one slice. Each "- [ ] item" = a subtask within that slice.
         tasks.md is the authoritative work plan when present — use it even if proposal.md also lists tasks.
      b) ELSE IF proposal.md defines implementation tasks: parse them as slices.
      c) ELSE: derive slices from the evidence required list — each evidence item = one slice.

   5. IF specs/ directory exists in the change directory: read each spec-*.md file.
      Map each spec to its corresponding slice by topic/keyword match.
      Attach the spec's requirements and acceptance criteria to the slice as verification context.

   6. IF design.md exists: extract architecture constraints, key decisions, and risks.
      These constrain ALL slices — violations of design.md decisions are drift events.

   7. Record the substrate type: "openspec" if openspec/changes/ is the parent, "docs" if docs/changes/, "meta" if .meta/changes/, "custom" if explicit changeDir was provided, "none" if no substrate.

   8. Determine grounding transaction state. Set groundingRequired=true when
      grounding.md / Grounding Readiness identifies full-governed Level 2-3
      work; light Level 0-1 work is false. If required, read
      grounding-state.json without changing it and return groundingStateStatus
      plus its activeSlice.sliceId when present. Missing state is "absent";
      malformed or unsupported state is "invalid". Do not infer a clean state
      from a complete-looking evidence.md.

   9. Mark a slice "complete" only when its current evidence passes and no
      required reconciliation remains. Failed/blocked/drift observations mean
      "in-progress", not complete merely because an evidence section exists.
      With no implementation or observation yet, use "pending".

   10. List prior drift events from evidence.md (timestamp, slice, type, action taken).`,
  { label: 'gather-context', phase: 'Gather', schema: CHANGE_CONTEXT_SCHEMA }
)

if (!context) {
  return { error: 'context-gather-failed', status: 'agent-recovery-required', attentionRequired: false, continuationOwner: 'agent', changeId, recommendedNext: 'AUTO-CONTINUE: retry repository context gathering or report the exact inaccessible resource.' }
}

const activeIdentity = deriveActiveChangeIdentity(changeId, context.substrateType, explicitChangeDir, context.changeDir)
const activeIdentityErrors = activeChangeContextErrors(context, activeIdentity)
if (activeIdentityErrors.length > 0) {
  return {
    error: 'active-change-identity-mismatch',
    status: 'blocked',
    attentionRequired: false, continuationOwner: 'agent',
    changeId,
    identityErrors: [...new Set(activeIdentityErrors)],
    activeIdentity,
    recommendedNext: 'AUTO-CONTINUE: restore the exact code-owned substrate/change path identity before support commands or writes.',
  }
}

const delegationBoundary = context.delegationBoundary || { status: 'missing' }
const delegationErrors = delegationGateErrors(delegationBoundary, true)
if (delegationErrors.length > 0) {
  return {
    error: 'delegation-boundary-not-ready',
    status: 'needs-user', attentionRequired: true, continuationOwner: 'human',
    changeId,
    delegationStatus: delegationBoundary.status || 'missing',
    delegationErrors,
    recommendedNext: 'Stop implementation and classify or resolve the delegation boundary in explore/propose. Do not guess ownership from the prompt.',
  }
}

const delegationArtifactCheck = await runDelegationArtifactCheck(
  activeIdentity.activeRoot,
  'apply',
  'Gather',
)
if (!delegationArtifactCheck.ok) {
  return {
    error: 'delegation-artifact-check-failed',
    status: 'agent-recovery-required', attentionRequired: false, continuationOwner: 'agent',
    changeId,
    delegationErrors: delegationArtifactCheck.errors,
    delegationArtifactReport: delegationArtifactCheck.report,
    observationBoundary: delegationArtifactCheck.observationBoundary,
    recommendedNext: 'AUTO-CONTINUE: restore the active change delegation artifacts and authority targets before implementation; escalate only a genuinely missing authority decision.',
  }
}
const delegationReadbackErrors = delegationBoundaryReadbackErrors(context.delegationBoundary, delegationArtifactCheck.report?.delegationBoundary)
if (delegationReadbackErrors.length > 0) {
  return {
    error: 'delegation-boundary-readback-mismatch',
    status: 'agent-recovery-required', attentionRequired: false, continuationOwner: 'agent',
    changeId,
    delegationErrors: delegationReadbackErrors,
    observedDelegationBoundary: delegationArtifactCheck.report?.delegationBoundary || null,
    recommendedNext: 'AUTO-CONTINUE: re-read the deterministic proposal boundary; do not implement either mismatching interpretation.',
  }
}

if (context.changeId !== changeId) {
  return {
    error: 'change-identity-mismatch', status: 'agent-recovery-required', attentionRequired: false, continuationOwner: 'agent', changeId,
    gatheredChangeId: context.changeId,
    gatheredProposalPath: context.proposalPath,
    recommendedNext: 'AUTO-CONTINUE: correct the gathered change identity before implementation or evidence writes.',
  }
}

const evidenceIdentity = evidenceSourcePathPolicy(context.evidenceSource, context.evidencePath, context.proposalPath)
if (!evidenceIdentity.ok) {
  return {
    error: 'evidence-source-identity-mismatch',
    status: 'agent-recovery-required', attentionRequired: false, continuationOwner: 'agent',
    changeId,
    blockingErrors: evidenceIdentity.errors,
    sourcePath: evidenceIdentity.sourcePath,
    expectedPath: evidenceIdentity.expectedPath,
    derivedPath: evidenceIdentity.derivedPath,
    recommendedNext: 'AUTO-CONTINUE: restore the canonical evidence source identity before resuming apply; no implementation or evidence write was started.',
  }
}

let currentEvidenceText = context.evidenceSource?.status === 'present'
  ? context.evidenceSource.content
  : `# Evidence Record: ${changeId}\n\nschemaVersion: 2\n`
let priorEvidenceView = normalizeEvidenceDocument(context.evidenceSource)
if (priorEvidenceView.blockingErrors.length > 0) {
  return {
    error: 'evidence-source-blocked',
    status: 'agent-recovery-required', attentionRequired: false, continuationOwner: 'agent',
    changeId,
    evidencePath: context.evidenceSource?.path || context.evidencePath || null,
    evidenceGaps: priorEvidenceView.gaps,
    blockingErrors: priorEvidenceView.blockingErrors,
    recommendedNext: 'AUTO-CONTINUE: restore a complete readable evidence.md source before resuming apply; no implementation or evidence write was started.',
  }
}

log(`Intent: ${context.intent}`)
log(`Slices: ${context.slices.length} total, ${context.slices.filter(s => s.status === 'complete').length} complete, ${context.slices.filter(s => s.status === 'pending').length} pending`)

// ─── PHASE: Slice ───
// Process pending slices one at a time (TDD discipline: one behavior → one proof → one implementation)
phase('Slice')

const pendingSlices = context.slices.filter(s => s.status === 'pending' || s.status === 'in-progress')
const sliceResults = []
const driftEvents = []
const reSliceEvents = []
let continuation = null
const committedCandidateSlices = new Set()

let groundingCheckpoint = null
if (context.groundingRequired && pendingSlices.length > 0) {
  if (context.groundingStateStatus === 'invalid') {
    return {
      error: 'grounding-state-blocked', status: 'blocked', changeId,
      attentionRequired: false, continuationOwner: 'agent',
      groundingStateStatus: context.groundingStateStatus,
      recommendedNext: 'AUTO-CONTINUE: inspect and repair the invalid grounding record before consequential edits; ask the user only if authority or unrecoverable bytes are involved.',
    }
  }
  if (context.groundingStateStatus === 'slice-active' || context.groundingStateStatus === 're-ground-required') {
    const activeSliceId = context.groundingActiveSliceId || `slice-${pendingSlices[0]?.index}`
    const candidateStatus = await runCandidateTransaction('status', activeIdentity.activeRoot, 'Slice', activeSliceId)
    if (context.groundingStateStatus === 'slice-active' && ['active', 'committed'].includes(candidateStatus.report?.status)) {
      const currentBinding = await runGroundingTransaction('check', activeIdentity.activeRoot, 'Slice')
      if (!currentBinding.ok) return { error: 'active-candidate-binding-invalid', status: 'agent-recovery-required', attentionRequired: false, continuationOwner: 'agent', changeId, groundingReport: currentBinding.report, recommendedNext: 'Inspect the reported binding or path mismatch before any edit; preserve the current bytes.' }
      groundingCheckpoint = { resumedCommittedCandidate: candidateStatus.report.status === 'committed', candidate: candidateStatus.report, activeSliceId }
    } else {
      const interrupted = await recoverCandidateTransaction(
        activeIdentity.activeRoot, 'Slice', activeSliceId,
        'interrupted-candidate-invalidated-before-fresh-strategy',
        true, context.groundingStateStatus,
      )
      const attentionRequired = interrupted.attentionRequired === true
      return {
        error: 'grounding-active-candidate-recovered',
        status: interrupted.ok ? 'candidate-retry-ready' : attentionRequired ? 'needs-user' : 'agent-recovery-required',
        attentionRequired,
        continuationOwner: attentionRequired ? 'human' : 'agent',
        changeId,
        activeSliceId,
        candidateRecovery: interrupted,
        recommendedNext: interrupted.ok
          ? `AUTO-CONTINUE /steadyspec:apply ${changeId}: start a fresh Candidate with a directionally distinct strategy; the goal delegation remains active.`
          : attentionRequired
            ? 'Inspect the unsafe or missing byte boundary before any overwrite; ask for human ownership only where the bytes or authority cannot be distinguished.'
            : `AUTO-CONTINUE recovery for ${changeId}; do not ask the user to repeat a mechanical restoration step.`,
      }
    }
  } else if (!groundingCheckpoint) {
    groundingCheckpoint = await runGroundingTransaction('prepare', activeIdentity.activeRoot, 'Slice')
    if (!groundingCheckpoint.ok) {
      return {
        error: 'grounding-apply-prepare-failed', status: 'blocked', changeId,
        attentionRequired: false, continuationOwner: 'agent',
        groundingErrors: groundingCheckpoint.errors, groundingReport: groundingCheckpoint.report,
        observationBoundary: groundingCheckpoint.observationBoundary,
        recommendedNext: 'AUTO-CONTINUE: repair the proposal/grounding/lock mechanics or report the exact non-mechanical authority blocker; do not transfer repository investigation to the user.',
      }
    }
  }
}

for (let i = 0; i < pendingSlices.length && !continuation; i++) {
  const slice = pendingSlices[i]
  const groundingSliceId = `slice-${slice.index}`
  log(`--- Slice ${slice.index}: ${slice.behavior} ---`)

  // Step 1: Define the proof signal
  const proofDef = await agent(
    `Define the proof signal for this slice BEFORE writing any code.
     Use the shared steadyspec-apply skill's intended-use guidance. Reconstruct
     the user's or next producer's task from the request and relevant product/source.
     Bind the existing behavior, realEntryPoint, and proofSignal to that task,
     including materially affected continuation or edit-retention actions.
     Inspect and resolve mismatches yourself. A convenient script or passing
     implementation test cannot define a narrower completion target.
     Explain material source/editing/maintenance tradeoffs within existing records;
     do not add another form or approval.

     CHANGE INTENT: ${context.intent}
     AUTHORIZED OUTCOME: ${context.delegationBoundary.authorizedOutcome}
     HARD CONSTRAINTS: ${(context.delegationBoundary.hardConstraints || []).join('; ') || 'None recorded'}
     CHALLENGEABLE ASSUMPTIONS: ${(context.delegationBoundary.challengeableAssumptions || []).join('; ') || 'None identified'}
     PROPOSED MEANS: ${(context.delegationBoundary.proposedMeans || []).join('; ') || 'not recorded'}
     DELEGATED DECISIONS: ${(context.delegationBoundary.delegatedDecisions || []).join('; ') || 'None recorded'}
     CHALLENGE RESOLUTION: ${JSON.stringify(context.delegationBoundary.challengeResolution || [])}
     BOUNDARY: in scope [${(context.boundary?.inScope || []).join(', ')}] / out of scope [${(context.boundary?.outOfScope || []).join(', ')}]
     NON-GOALS: ${(context.nonGoals || []).join(', ')}
     SLICE BEHAVIOR: ${slice.behavior}
     EVIDENCE REQUIRED (overall): ${(context.evidenceRequired || []).join('; ')}
     ${slice.specRef ? `SPEC REFERENCE: ${slice.specRef}` : ''}
     ${slice.acceptanceCriteria ? `ACCEPTANCE CRITERIA (from spec): ${JSON.stringify(slice.acceptanceCriteria)}` : ''}
     ${context.designPath ? `DESIGN CONSTRAINTS (from design.md): must not violate architecture decisions or key constraints recorded in design.md.` : ''}

     Define in writing:
     1. What exact proof signal will demonstrate this slice's behavior is met (test command, runtime check, fixture replay, manual check steps).
        ${slice.acceptanceCriteria ? 'The proof MUST verify each acceptance criterion from the spec. Map each criterion to a concrete check.' : ''}
     2. The coverage limit — what this proof does NOT prove.
     3. The expected RED state (proof fails before implementation) and GREEN state (proof passes after).
     4. The real product entry point exercised by this proof.
     5. One plausible wrong shortcut and the exact negative-control command or
        steps that demonstrate the shortcut is rejected. The same suite/command may
        cover both behaviors; record the specific negative case and observation.
     6. Inspect the existing owner/provider/seam before choosing files. Classify
        the implementation as reuse, repair, extend, replace, or new. Name the
        existing candidate, or use exact "none" only for new. "new" and "replace"
        require a concrete reason why reuse/repair is insufficient; "replace"
        must name every superseded path that the candidate will remove.
     7. The exact repository-relative implementation files this candidate may
        edit. Name files, not directories or globs; exclude proposal/evidence
        control artifacts.
     8. One coherent candidate strategy. Preserve valid owners and reusable work.
        Change direction only when evidence refutes it, not because a prior
        command failed or a repair budget ended. On active resume read the
        existing grounding-slice-plan.json and keep its proof and paths fixed:
        ${JSON.stringify(context.priorDriftEvents || [])}

     A same-session unit test, fixture, schema check, or self-authored validator
     is construction feedback, not completion evidence by itself. Set
     completionEligible=false when the proof does not exercise the real entry
     point, cannot reject a plausible wrong shortcut, or its coverage limit
     intersects the slice's authorized outcome or hard constraints. Do not
     compensate by proposing more tests.`,
    { label: `slice-${slice.index}-define`, phase: 'Slice', schema: {
      type: 'object',
      properties: {
        proofSignal: { type: 'string' },
        proofCommand: { type: 'string' },
        coverageLimit: { type: 'string' },
        expectedRed: { type: 'string' },
        expectedGreen: { type: 'string' },
        realEntryPoint: { type: 'string' },
        wrongShortcut: { type: 'string' },
        wrongShortcutCheck: { type: 'string' },
        implementationDisposition: {
          type: 'object',
          properties: {
            kind: { type: 'string', enum: ['reuse', 'repair', 'extend', 'replace', 'new'] },
            existingCandidate: { type: 'string' },
            nonReuseReason: { type: 'string' },
            supersededPaths: { type: 'array', items: { type: 'string' } },
          },
          required: ['kind', 'existingCandidate', 'nonReuseReason', 'supersededPaths'],
        },
        completionEligible: { type: 'boolean' },
        ineligibilityReason: { type: 'string' },
        candidatePaths: { type: 'array', items: { type: 'string' } },
        candidateStrategy: { type: 'string' },
      },
      required: ['proofSignal', 'proofCommand', 'coverageLimit', 'realEntryPoint', 'wrongShortcut', 'wrongShortcutCheck', 'implementationDisposition', 'completionEligible', 'ineligibilityReason', 'candidatePaths', 'candidateStrategy'],
    }}
  )

  if (!proofDef) {
    log(`Slice ${slice.index}: proof definition failed — returning to Agent-owned proof design`)
    sliceResults.push({ sliceIndex: slice.index, behavior: slice.behavior, proofResult: 'blocked', outputSummary: 'Proof definition failed' })
    continuation = {
      status: 'proof-redefinition-ready', attentionRequired: false, continuationOwner: 'agent',
      recommendedNext: `AUTO-CONTINUE /steadyspec:apply ${changeId}: define a concrete completion proof; do not ask the user to repair an Agent output failure.`,
    }
    continue
  }

  if (proofDef.completionEligible !== true) {
    log(`Slice ${slice.index}: proof is not completion-eligible — ${proofDef.ineligibilityReason}`)
    sliceResults.push({
      sliceIndex: slice.index,
      behavior: slice.behavior,
      proofSignal: proofDef.proofSignal,
      proofCommand: proofDef.proofCommand,
      proofResult: 'blocked',
      outputSummary: `Proof theater rejected: ${proofDef.ineligibilityReason}`,
      coverageLimit: proofDef.coverageLimit,
    })
    continuation = {
      status: 'proof-redefinition-ready', attentionRequired: false, continuationOwner: 'agent',
      recommendedNext: `AUTO-CONTINUE proof design for ${changeId}; use a real-entry-point signal whose coverage can support the delegated outcome.`,
    }
    continue
  }

  log(`Proof: ${proofDef.proofSignal} (limit: ${proofDef.coverageLimit})`)
  let candidatePaths = normalizedCandidatePaths(proofDef.candidatePaths)
  const dispositionCheck = validateImplementationDisposition(proofDef.implementationDisposition, candidatePaths)
  const implementationDisposition = dispositionCheck.disposition
  const candidateDefinitionErrors = candidateProofErrors(proofDef, candidatePaths, dispositionCheck)
  if (candidateDefinitionErrors.length > 0) {
    sliceResults.push({
      sliceIndex: slice.index, behavior: slice.behavior, proofSignal: proofDef.proofSignal,
      proofCommand: proofDef.proofCommand, proofResult: 'blocked',
      outputSummary: `Candidate definition is incomplete: ${candidateDefinitionErrors.join(', ')}.`, coverageLimit: proofDef.coverageLimit,
    })
    continuation = {
      status: 'candidate-definition-ready', attentionRequired: false, continuationOwner: 'agent',
      recommendedNext: `AUTO-CONTINUE /steadyspec:apply ${changeId}: declare exact implementation files and one coherent strategy before editing.`,
    }
    continue
  }
  let resumedCommittedCandidate = groundingCheckpoint?.resumedCommittedCandidate === true
    && groundingCheckpoint.activeSliceId === groundingSliceId
  let resumedActiveCandidate = false
  let candidateStatus = resumedCommittedCandidate
    ? { ok: true, report: groundingCheckpoint.candidate, errors: [] }
    : await runCandidateTransaction('status', activeIdentity.activeRoot, 'Slice', groundingSliceId)
  if (candidateStatus.report?.status === 'committed') {
    resumedCommittedCandidate = true
    candidatePaths = normalizedCandidatePaths(candidateStatus.report.paths)
  } else if (candidateStatus.report?.status === 'active') {
    resumedActiveCandidate = true
    if (JSON.stringify(candidatePaths) !== JSON.stringify(normalizedCandidatePaths(candidateStatus.report.paths))) {
      return { error: 'active-candidate-path-mismatch', status: 'agent-recovery-required', attentionRequired: false, continuationOwner: 'agent', changeId, recommendedNext: 'Reconcile the original active slice paths before editing; do not discard unrelated valid work.' }
    }
  } else if (candidateStatus.report && !new Set(['absent', 'restored']).has(candidateStatus.report.status)) {
    const recovered = await recoverCandidateTransaction(
      activeIdentity.activeRoot, 'Slice', groundingSliceId,
      'interrupted-candidate-invalidated-before-fresh-strategy', false, 'applying',
    )
    continuation = {
      status: recovered.ok ? 'candidate-retry-ready' : recovered.attentionRequired ? 'needs-user' : 'agent-recovery-required',
      attentionRequired: recovered.attentionRequired === true,
      continuationOwner: recovered.attentionRequired === true ? 'human' : 'agent',
      candidateRecovery: recovered,
      recommendedNext: recovered.ok
        ? `AUTO-CONTINUE /steadyspec:apply ${changeId} with a directionally distinct Candidate strategy.`
        : 'Inspect only the unsafe byte boundary; do not turn an Agent-owned implementation failure into a product decision.',
    }
    continue
  }
  const groundingAlreadyReconciled = resumedCommittedCandidate && context.groundingRequired
    && context.groundingStateStatus === 'reconciled'

  let slicePlan = null
  if (context.groundingRequired && resumedActiveCandidate) {
    slicePlan = await agent(`Read ${activeIdentity.activeRoot}/grounding-slice-plan.json without editing it. Return the exact JSON object.`,
      { label: `resume-grounding-plan-${groundingSliceId}`, phase: 'Slice', schema: GROUNDING_SLICE_PLAN_SCHEMA })
    if (!slicePlan || slicePlan.sliceId !== groundingSliceId || slicePlan.proofSignal !== proofDef.proofCommand
      || JSON.stringify(normalizedImplementationDisposition(slicePlan.expectedSemanticDeltas?.implementationDisposition)) !== JSON.stringify(implementationDisposition)) {
      return { error: 'active-candidate-proof-mismatch', status: 'agent-recovery-required', attentionRequired: false, continuationOwner: 'agent', changeId, recommendedNext: 'Use the existing bound proof and disposition. Investigate any genuine contract change before more edits; no rollback has been performed.' }
    }
  }
  if (context.groundingRequired && !resumedCommittedCandidate && !resumedActiveCandidate) {
    slicePlan = await agent(
      `Prepare the exact machine slice plan for ${groundingSliceId} before any implementation or RED command.

       Active change: ${activeIdentity.activeRoot}
       Change id: ${changeId}
       Behavior: ${slice.behavior}
       Proof signal: ${proofDef.proofCommand}
       Coverage limit: ${proofDef.coverageLimit}
       Real entry point: ${proofDef.realEntryPoint}
       Wrong shortcut rejected: ${proofDef.wrongShortcut}
       Tentative implementation disposition: ${JSON.stringify(implementationDisposition)}

       Read grounding.md and grounding-lock.json. Return a grounding-slice-plan
       schema v2 object with recordType="grounding-slice-plan", exact changeId
       and sliceId, all repository-relative edit/observe paths this slice may
       touch, grounding observation basis IDs for each path, and
       owner/dependency treatment. Bind implementationDisposition to exact
       grounding basis IDs that show the existing provider/seam inspection;
       its kind, existingCandidate, nonReuseReason, and supersededPaths must
       exactly match the tentative disposition above. Include novelty IDs or compatibility cases
       only when this slice actually introduces them. Do not invent IDs. A broad directory or catch-all
       path is invalid; name bounded files. Do not edit any file.`,
      { label: `grounding-plan-${groundingSliceId}`, phase: 'Slice', schema: GROUNDING_SLICE_PLAN_SCHEMA },
    )
    if (!slicePlan) {
      return { error: 'grounding-slice-plan-missing', status: 'blocked', attentionRequired: false, continuationOwner: 'agent', changeId, sliceId: groundingSliceId, recommendedNext: `AUTO-CONTINUE: regenerate the exact bounded Grounding plan for ${groundingSliceId}.` }
    }
    const groundedEditPaths = normalizedCandidatePaths(slicePlan.allowedPaths.filter(item => item.mode === 'edit').map(item => item.path))
    if (JSON.stringify(groundedEditPaths) !== JSON.stringify(candidatePaths)) {
      return {
        error: 'candidate-grounding-path-mismatch', status: 'blocked', attentionRequired: false, continuationOwner: 'agent',
        changeId, sliceId: groundingSliceId, candidatePaths, groundedEditPaths,
        recommendedNext: 'AUTO-CONTINUE: make the proof definition and Grounding plan name the same exact edit files before starting a Candidate.',
      }
    }
    const groundedDisposition = normalizedImplementationDisposition(slicePlan.expectedSemanticDeltas?.implementationDisposition)
    if (JSON.stringify(groundedDisposition) !== JSON.stringify(implementationDisposition)) {
      return {
        error: 'candidate-grounding-disposition-mismatch', status: 'blocked', attentionRequired: false, continuationOwner: 'agent',
        changeId, sliceId: groundingSliceId, implementationDisposition, groundedDisposition,
        recommendedNext: 'AUTO-CONTINUE: resolve the existing implementation from Grounding and make the proof definition and machine plan declare the same reuse disposition.',
      }
    }
    const planPath = `${activeIdentity.activeRoot}/grounding-slice-plan.json`
    const planText = `${JSON.stringify(slicePlan, null, 2)}\n`
    await agent(
      `Write the following exact UTF-8 content to ${planPath}. Do not modify any other file and do not normalize or summarize the content.

${planText}`,
      { label: `write-grounding-plan-${groundingSliceId}`, phase: 'Slice' },
    )
    const planReadback = await agent(
      `Read ${planPath} exactly and return its complete text without normalization.`,
      { label: `read-grounding-plan-${groundingSliceId}`, phase: 'Slice', schema: {
        type: 'object', properties: { text: { type: 'string' } }, required: ['text'],
      } },
    )
    if (planReadback?.text !== planText) {
      return { error: 'grounding-slice-plan-readback-mismatch', status: 'blocked', attentionRequired: false, continuationOwner: 'agent', changeId, sliceId: groundingSliceId, recommendedNext: 'AUTO-CONTINUE: repair the machine write/readback; no user decision is required.' }
    }
    const startedGrounding = await runGroundingTransaction('slice-start', activeIdentity.activeRoot, 'Slice', groundingSliceId)
    if (!startedGrounding.ok) {
      return {
        error: 'grounding-slice-start-failed', status: 'blocked', changeId, sliceId: groundingSliceId,
        attentionRequired: false, continuationOwner: 'agent',
        groundingErrors: startedGrounding.errors, groundingReport: startedGrounding.report,
        observationBoundary: startedGrounding.observationBoundary,
        recommendedNext: 'AUTO-CONTINUE: repair the exact slice transaction and retry without transferring repository work to the user.',
      }
    }
  }

  if (!resumedCommittedCandidate && !resumedActiveCandidate) {
    const startedCandidate = await runCandidateTransaction('start', activeIdentity.activeRoot, 'Slice', groundingSliceId, candidatePaths)
    if (!startedCandidate.ok) {
      return { status: 'candidate-investigation-required', changeId,
        attentionRequired: false, continuationOwner: 'agent', candidateRetained: true, autoRetry: false,
        candidateReport: startedCandidate.report,
        recommendedNext: 'Inspect the existing transaction or failed start. Resume valid bound work; a start failure does not establish that its direction is wrong.' }
    }
  } else {
    log(`Slice ${slice.index}: resuming ${resumedCommittedCandidate ? 'committed work for observation only' : 'active work within its original boundary'}.`)
  }

  // Step 2: observe the baseline. Existing correct behavior needs no manufactured RED.
  const redCheck = resumedCommittedCandidate || resumedActiveCandidate ? {
    proofRan: false, actualOutput: 'Resume checks current behavior; it does not recreate or claim a new RED baseline.',
    wasRed: true, redDetail: 'resume-existing-candidate', unexpectedPass: false,
  } : await agent(
    `Run the proof signal BEFORE making any code changes. Observe whether it fails or already passes; do not manufacture RED.

     PROOF COMMAND: ${proofDef.proofCommand}
     EXPECTED RED STATE: ${proofDef.expectedRed || 'Proof should fail because the implementation does not exist yet.'}

     Execute the proof command exactly as written. Do NOT modify any source files.
     Report: (1) whether the proof ran, (2) actual output, (3) whether it was RED (failed) as expected.

     If the proof PASSES unexpectedly (no RED), this means the behavior already exists or the proof is mis-specified. Report this as a signal that the slice may be redundant or mis-scoped.`,
    { label: `slice-${slice.index}-red`, phase: 'Slice', schema: {
      type: 'object',
      properties: {
        proofRan: { type: 'boolean' },
        actualOutput: { type: 'string' },
        wasRed: { type: 'boolean' },
        redDetail: { type: 'string' },
        unexpectedPass: { type: 'boolean' },
      },
      required: ['proofRan', 'wasRed'],
    }}
  )

  if (!redCheck || (!resumedCommittedCandidate && !resumedActiveCandidate && redCheck.proofRan !== true)
    || (!redCheck.wasRed && !redCheck.unexpectedPass)) {
    return { status: 'candidate-investigation-required', changeId,
      attentionRequired: false, continuationOwner: 'agent', candidateRetained: true, autoRetry: false,
      observation: redCheck?.actualOutput || 'Baseline observation unavailable.',
      recommendedNext: 'Diagnose the missing or inconclusive baseline observation before implementation. Preserve the transaction; no semantic rejection has been established.' }
  }
  const observeOnly = resumedCommittedCandidate || redCheck.unexpectedPass === true
  if (observeOnly) {
    log(`Slice ${slice.index}: inspect existing behavior and proof adequacy without editing.`)
  } else if (resumedActiveCandidate) {
    log(`Slice ${slice.index}: resume current work; no new RED observation claimed.`)
  } else {
    log(`Slice ${slice.index}: RED confirmed — ${redCheck.redDetail}`)
  }

  // Step 3: GREEN — coherent implementation, then evidence-led local repair.
  let impl = observeOnly ? await agent(
    `Verify the existing behavior without editing any file. ${resumedCommittedCandidate ? 'This Candidate is already committed.' : 'The baseline already passes; determine whether the requirement is actually satisfied.'}

     SLICE: ${slice.behavior}
     EXACT PROOF COMMAND: ${proofDef.proofCommand}
     EXACT WRONG-SHORTCUT CHECK: ${proofDef.wrongShortcutCheck}
     DECLARED CANDIDATE PATHS: ${candidatePaths.join(', ')}
     IMPLEMENTATION DISPOSITION: ${JSON.stringify(implementationDisposition)}

     Inspect the implementation and current diff for one authoritative path.
     Reuse the baseline output when it is fresh and unchanged; otherwise run the
     exact proof once. Run the wrong-shortcut check once. Return pass only if the
     proof passes, the wrong shortcut is observably rejected, target/proof/coverage
     are unchanged, and no superseded or parallel path remains. Otherwise report
     the concrete defect or observation gap; do not infer directional drift
     merely from a failed command. externalSideEffects=true
     only when an external effect remains irreversible, cannot be safely
     reverted by the Agent, or needs external authority; reversible external
     mechanics stay Agent-owned after cleanup. recoveryOwner is user/shared
     only for authority, target, hard-constraint, or irreversible risk
     decisions; technical failure remains agent-owned. Do not edit.`,
    { label: `slice-${slice.index}-resume-committed`, phase: 'Slice', schema: SLICE_RESULT_SCHEMA },
  ) : await agent(
    `IMPLEMENT the smallest coherent end state that makes this proof pass.

     CHANGE INTENT: ${context.intent}
     AUTHORIZED OUTCOME (MUST PRESERVE): ${context.delegationBoundary.authorizedOutcome}
     HARD CONSTRAINTS (MUST PRESERVE): ${(context.delegationBoundary.hardConstraints || []).join('; ') || 'None recorded'}
     PROPOSED MEANS: ${(context.delegationBoundary.proposedMeans || []).join('; ') || 'not recorded'}
     DELEGATED DECISIONS: ${(context.delegationBoundary.delegatedDecisions || []).join('; ') || 'None recorded'}
     CHALLENGE RESOLUTION: ${JSON.stringify(context.delegationBoundary.challengeResolution || [])}
     BOUNDARY (DO NOT EXCEED): in scope [${(context.boundary?.inScope || []).join(', ')}]
     OUT OF SCOPE (DO NOT TOUCH): [${(context.boundary?.outOfScope || []).join(', ')}]
     SLICE BEHAVIOR: ${slice.behavior}
     PROOF SIGNAL: ${proofDef.proofSignal}
     PROOF COMMAND: ${proofDef.proofCommand}
     COVERAGE LIMIT: ${proofDef.coverageLimit}
     REAL ENTRY POINT: ${proofDef.realEntryPoint}
     WRONG SHORTCUT THE PROOF MUST REJECT: ${proofDef.wrongShortcut}
     EXACT WRONG-SHORTCUT CHECK: ${proofDef.wrongShortcutCheck}
     EXPECTED GREEN: ${proofDef.expectedGreen || 'Proof passes after implementation.'}
     RED CHECK OUTPUT: ${redCheck.actualOutput || 'not available'}
     CANDIDATE STRATEGY: ${proofDef.candidateStrategy}
     IMPLEMENTATION DISPOSITION: ${JSON.stringify(implementationDisposition)}
     EXACT EDIT PATHS: ${candidatePaths.join(', ')}
     STOP CONDITIONS: ${(context.stopConditions || []).join('; ')}
     ${context.groundingRequired ? `GROUNDING TRANSACTION: ${groundingSliceId} is machine-bound. Read grounding-slice-plan.json and edit only its mode=edit paths. Before resuming after any interruption, run steadyspec grounding check --change ${activeIdentity.activeRoot} --phase apply --json and stop on non-zero.` : ''}
     ${context.designPath ? `DESIGN CONSTRAINTS: Read design.md at the change directory. Do NOT violate architecture decisions, key constraints, or trade-offs recorded there. A violation of design.md is a drift event.` : ''}

     RULES:
     1. Make one coherent implementation attempt — keep this slice review-sized.
     2. Do NOT refactor. The RED is already confirmed — get to GREEN first.
     3. Do NOT anticipate the next slice.
     4. You may improve assumptions or means only within Delegated Decisions.
        A technically better solution does not authorize changing Authorized
        Outcome or Hard Constraints; report that as drift requiring the owner.
     4. Do NOT touch out-of-scope areas.
     5. If the implementation reveals the intent/boundary was wrong, report it as drift.
     6. Link the proof to decision ledger ids when proposal.md contains a ledger.
     7. If the original slice shape needs to change, report reSliceNeeded=true with:
        proposal-gap, implementation-discovery, proof-split, or user-override.
        A re-slice that changes only technical decomposition, implementation
        scope, or proof organization inside Authorized Outcome, Hard
        Constraints, and ready Delegated Decisions is high-risk-visible but
        reSliceOwner="agent". Use user/shared only for authorized scope/outcome,
        an acceptance claim or policy outside delegation, risk authority, or an
        irreversible effect. "high" alone does not require a user prompt.
     8. Do not change the bound target, proof command, expected result, or
        coverage claim to accommodate the implementation.
     9. A complete-looking evidence packet is not permission to add a parallel
        owner/path or an unplanned compatibility delta. Report those as drift;
        do not rationalize them after implementation.
     10. Do not add a fallback, adapter, compatibility layer, checkpoint, hash,
         validator, test-only seam, or new persistent concept unless the bound
         target already requires it. Needing one to save this attempt is drift.
     11. Edit only the exact Candidate paths. Report externalSideEffects=true
         only when an external effect remains irreversible, cannot be safely
         reverted by the Agent, or needs external authority. Reversible
         external mechanics stay Agent-owned after cleanup. recoveryOwner is
         user/shared only when authority, target, hard constraints, or
         irreversible risk truly requires that owner; ordinary implementation,
         proof, and repository failures are Agent-owned.

     After implementing, run the exact bound proof command once and the exact
     wrong-shortcut check once. Report pass only when the proof is GREEN and the
     shortcut is observably rejected. Otherwise stop changing code and report fail with
     candidateDisposition="local-repair" only for a local defect that preserves
     owner, data model, interface, compatibility premise, target, and proof and
     adds no persistent or parallel path. Otherwise report drift and
     candidateDisposition="invalidate". Do not patch a failed attempt inside
     this call. On resume inspect the current diff and bound proof first; keep
     correct work. freshCandidateStrategy replaces only the disproved assumption
     and its dependent implementation, not unrelated valid code.`,
    { label: `slice-${slice.index}-implement`, phase: 'Slice', schema: SLICE_RESULT_SCHEMA }
  )

  if (!impl) {
    return { status: 'candidate-investigation-required', changeId, candidateRetained: true,
      attentionRequired: false, continuationOwner: 'agent', autoRetry: false,
      recommendedNext: 'Inspect the current diff and bound proof after the missing implementation response. Preserve valid work; do not infer directional failure or repeat the implementation blindly.' }
  }
  if (impl.externalSideEffects === true || ['user', 'shared'].includes(impl.recoveryOwner)) {
    return { status: 'needs-user', changeId, candidateRetained: true, attentionRequired: true,
      continuationOwner: 'human', recommendedNext: impl.externalSideEffectDetail || 'Resolve the reported authority or irreversible-effect boundary before further edits.' }
  }
  if (observeOnly && (impl.proofResult !== 'pass' || impl.driftDetected || impl.reSliceNeeded
    || impl.candidateDisposition === 'invalidate' || impl.proofCommand !== proofDef.proofCommand
    || impl.wrongShortcutRejected !== true || unobservedWrongShortcutValue(impl.wrongShortcutObservation))) {
    return { status: 'candidate-investigation-required', changeId, candidateRetained: true,
      attentionRequired: false, continuationOwner: 'agent', autoRetry: false,
      observation: impl.outputSummary,
      recommendedNext: 'Diagnose whether existing behavior, the proof, or its observation is wrong before choosing a correction. A passing baseline is not a reason to implement a duplicate or manufacture RED.' }
  }

  // A batch budget yields control; it never means the implementation is wrong.
  const repairRun = await runLocalRepairs(impl, async (failure) => {
    log(`Slice ${slice.index}: investigate the observed local defect and repair its cause.`)
    return agent(
      `Diagnose and repair the current local defect, then run the affected bound checks.

       BOUND TARGET: ${context.delegationBoundary.authorizedOutcome}
       HARD CONSTRAINTS: ${(context.delegationBoundary.hardConstraints || []).join('; ') || 'None recorded'}
       SLICE BEHAVIOR: ${slice.behavior}
       EXACT PROOF COMMAND: ${proofDef.proofCommand}
       EXACT WRONG-SHORTCUT CHECK: ${proofDef.wrongShortcutCheck}
       IMPLEMENTATION DISPOSITION: ${JSON.stringify(implementationDisposition)}
       OBSERVED FAILURE: ${failure.outputSummary || 'No summary recorded.'}

       A local repair may correct a typo, branch condition, or equally local
       defect only when owner, data model, public/internal interface,
       compatibility premise, target, and proof remain unchanged and no new
       fallback, adapter, helper layer, test seam, checkpoint, hash, validator,
       document, or persistent state is introduced. Do not edit proposal or
       redefine proof. If those conditions do not hold, make no further edits
       and return driftDetected=true, candidateDisposition="invalidate".
       Report the actual failing observation in outputSummary, preserving it
       verbatim when unchanged. Another local defect may remain local-repair;
       repeated failure alone is not directional drift. If diagnosis has not
       advanced, stop editing and return blocked; do not add compensating layers.
       Report a disproved direction as invalidate and preserve valid work
       outside its affected slice. Ordinary investigation is Agent-owned.`,
      { label: `slice-${slice.index}-local-repair`, phase: 'Slice', schema: SLICE_RESULT_SCHEMA },
    )
  }, resumedCommittedCandidate ? 0 : 3)
  impl = repairRun.result
  if (impl.externalSideEffects === true || ['user', 'shared'].includes(impl.recoveryOwner)
    || (impl.reSliceNeeded && ['user', 'shared'].includes(impl.reSliceOwner))) {
    return { status: 'needs-user', changeId, candidateRetained: true, attentionRequired: true,
      continuationOwner: 'human', recommendedNext: impl.externalSideEffectDetail || impl.reSliceImpact
        || 'Resolve the authority or irreversible-effect boundary discovered during repair before further edits.' }
  }

  if (impl.proofResult !== 'pass' && !impl.driftDetected && !impl.reSliceNeeded
    && impl.candidateDisposition !== 'invalidate') {
    sliceResults.push({ sliceIndex: slice.index, behavior: slice.behavior, proofCommand: proofDef.proofCommand,
      proofResult: 'blocked', outputSummary: impl.outputSummary, coverageLimit: proofDef.coverageLimit })
    const attentionRequired = impl.externalSideEffects === true || ['user', 'shared'].includes(impl.recoveryOwner)
    continuation = {
      status: 'candidate-investigation-required', attentionRequired, continuationOwner: attentionRequired ? 'human' : 'agent',
      autoRetry: false, candidateRetained: true, reason: repairRun.stopReason || 'proof-incomplete',
      recommendedNext: attentionRequired ? 'Resolve the recorded authority or irreversible-effect boundary.'
        : 'Preserve the current candidate. Investigate the observed failure before another edit; resume with new evidence, not by repeating this workflow or resetting its baseline.',
    }
    continue
  }

  let candidateInvalid = impl.proofResult !== 'pass'
    || impl.driftDetected === true
    || impl.reSliceNeeded === true
    || impl.candidateDisposition === 'invalidate'
    || (impl.proofCommand && impl.proofCommand !== proofDef.proofCommand)
    || impl.wrongShortcutRejected !== true
    || unobservedWrongShortcutValue(impl.wrongShortcutObservation)

  if (candidateInvalid) {
    committedCandidateSlices.delete(groundingSliceId)
    const reason = impl.driftDetail
      || impl.reSliceImpact
      || impl.outputSummary
      || 'Candidate did not reach the bound proof without changing direction.'
    driftEvents.push({
      slice: slice.index,
      type: 'candidate-invalidated',
      detail: reason,
      action: `restore-pre-slice-baseline-and-rebuild:${impl.freshCandidateStrategy || 'choose-a-directionally-distinct-strategy'}; do-not-patch-target-or-proof`,
      timestamp: new Date().toISOString().slice(0, 19).replace('T', ' '),
    })
    impl.proofResult = 'drift'
    impl.outputSummary = `Candidate invalidated: ${reason}`
    impl.driftDetected = true
    impl.driftDetail = reason
    log(`CANDIDATE INVALIDATED in slice ${slice.index}: ${reason}`)
  }

  if (impl.reSliceNeeded) {
    const reSliceEvent = {
      slice: slice.index,
      type: impl.reSliceType || 'implementation-discovery',
      impact: impl.reSliceImpact || 'No impact detail recorded.',
      riskLevel: impl.reSliceRiskLevel || 'medium',
      owner: impl.reSliceOwner || 'agent',
      timestamp: new Date().toISOString().slice(0, 19).replace('T', ' '),
    }
    reSliceEvents.push(reSliceEvent)
    log(`RE-SLICE EVENT in slice ${slice.index}: ${reSliceEvent.type} (${reSliceEvent.riskLevel}/${reSliceEvent.owner})`)
    if (reSliceEvent.owner === 'user' || reSliceEvent.owner === 'shared') {
      log('ATTENTION: re-slice crosses the recorded delegation or authority boundary.')
    } else if (reSliceEvent.riskLevel === 'high') {
      log('MUST-READ: high-risk technical re-slice remains Agent-owned inside ready delegation.')
    }
  }

  // Step 4: CLEAN — completion is a coherent end state, not merely GREEN.
  if (!candidateInvalid && !observeOnly) {
    const cleanResult = await agent(
      `Inspect the current slice for CLEAN completion. Recheck behavior only if cleanup changes a relevant input.

       BOUND TARGET: ${context.delegationBoundary.authorizedOutcome}
       HARD CONSTRAINTS: ${(context.delegationBoundary.hardConstraints || []).join('; ') || 'None recorded'}
       SLICE BEHAVIOR: ${slice.behavior}
       EXACT PROOF COMMAND: ${proofDef.proofCommand}
       EXACT WRONG-SHORTCUT CHECK: ${proofDef.wrongShortcutCheck}
       COVERAGE LIMIT: ${proofDef.coverageLimit}
       REAL ENTRY POINT: ${proofDef.realEntryPoint}
       IMPLEMENTATION DISPOSITION: ${JSON.stringify(implementationDisposition)}

       Inspect the actual slice diff. Delete superseded code, duplicate helpers,
       abandoned branches, adapters/fallbacks added only to preserve a rejected
       attempt, speculative compatibility, and unplanned tests, checkpoints,
       hashes, validators, documents, or persistent state. Leave exactly one
       authoritative path. For replace, remove every declared superseded path;
       for reuse/repair/extend, do not leave a parallel provider; for new, do
       not silently preserve a discovered equivalent provider. Do not create a
       new abstraction to perform cleanup. Do not change proposal, target,
       proof command, wrong-shortcut check, expected result, or coverage claim.
       Re-run the exact proof and wrong-shortcut check after relevant cleanup.
       If nothing relevant changed, reuse these fresh observations:
       ${JSON.stringify({ proofResult: impl.proofResult, proofCommand: impl.proofCommand, outputSummary: impl.outputSummary, wrongShortcutRejected: impl.wrongShortcutRejected, wrongShortcutObservation: impl.wrongShortcutObservation })}

       clean=true only when target and proof are unchanged, one authoritative
       path remains, no unplanned persistent concept remains, and the exact
       proof passes and the wrong shortcut is observably rejected. Empty removed[] is valid when inspection finds nothing to
       delete. Distinguish an actual semantic conflict from a local defect or
       unavailable observation; only the former establishes directional drift.`,
      { label: `slice-${slice.index}-clean`, phase: 'Slice', schema: SLICE_CLEAN_SCHEMA },
    )
    const cleanPassed = cleanResult
      && cleanResult.clean === true
      && cleanResult.targetUnchanged === true
      && cleanResult.proofUnchanged === true
      && cleanResult.oneAuthoritativePath === true
      && cleanResult.noUnplannedPersistentConcepts === true
      && cleanResult.proofCommand === proofDef.proofCommand
      && cleanResult.proofResult === 'pass'
      && cleanResult.wrongShortcutRejected === true
      && !unobservedWrongShortcutValue(cleanResult.wrongShortcutObservation)
    if (!cleanPassed) {
      const semanticFailure = cleanResult && (cleanResult.targetUnchanged === false
        || cleanResult.proofUnchanged === false || cleanResult.oneAuthoritativePath === false
        || cleanResult.noUnplannedPersistentConcepts === false)
      if (!semanticFailure) return {
        status: 'candidate-investigation-required', attentionRequired: false, continuationOwner: 'agent',
        changeId, candidateRetained: true, autoRetry: false,
        recommendedNext: 'Inspect the incomplete CLEAN observation or failing check. Preserve correct work; do not infer a rejected direction from an unavailable observation.',
      }
      const reason = cleanResult?.blockers?.join('; ')
        || cleanResult?.outputSummary
        || 'CLEAN result was missing or incomplete.'
      driftEvents.push({
        slice: slice.index,
        type: 'candidate-invalidated',
        detail: reason,
        action: `restore-pre-slice-baseline-and-rebuild:${impl.freshCandidateStrategy || 'rebuild-without-the-clean-gate-blocker'}; clean-gate-failed`,
        timestamp: new Date().toISOString().slice(0, 19).replace('T', ' '),
      })
      impl.proofResult = 'drift'
      impl.outputSummary = `Candidate invalidated at CLEAN: ${reason}`
      impl.driftDetected = true
      impl.driftDetail = reason
      candidateInvalid = true
      log(`CANDIDATE INVALIDATED at CLEAN in slice ${slice.index}: ${reason}`)
    } else {
      const removed = cleanResult.removed.length > 0
        ? ` Removed: ${cleanResult.removed.join(', ')}.`
        : ' No superseded surface remained.'
      impl.outputSummary = `${impl.outputSummary || 'Bound proof passed.'} CLEAN passed.${removed}`
      impl.candidateDisposition = 'clean'
      impl.wrongShortcutRejected = true
      impl.wrongShortcutObservation = cleanResult.wrongShortcutObservation
      log(`Slice ${slice.index}: CLEAN passed; one authoritative path remains.`)
    }
  }

  let candidateCommit = null
  if (!candidateInvalid) {
    candidateCommit = await runCandidateTransaction('commit', activeIdentity.activeRoot, 'Slice', groundingSliceId)
    if (!candidateCommit.ok) {
      const reason = candidateCommit.report?.errors?.join('; ') || candidateCommit.errors.join('; ') || 'Candidate boundary commit failed.'
      return { status: 'candidate-boundary-check-required', changeId, candidateRetained: true,
        attentionRequired: candidateCommit.report?.attentionRequired === true,
        continuationOwner: candidateCommit.report?.attentionRequired === true ? 'human' : 'agent',
        candidateReport: candidateCommit.report, reason,
        recommendedNext: 'Inspect the concrete boundary mismatch. Repair a parser or observation failure without rebuilding valid code; resolve unexpected ownership before changing bytes. Completion remains unclaimed.' }
    } else {
      committedCandidateSlices.add(groundingSliceId)
    }
  }

  // Record result
  sliceResults.push({
    sliceIndex: slice.index,
    behavior: slice.behavior,
    proofSignal: proofDef.proofSignal,
    proofCommand: impl.proofCommand || proofDef.proofCommand,
    proofResult: impl.proofResult,
    outputSummary: impl.outputSummary || '',
    coverageLimit: impl.coverageLimit || proofDef.coverageLimit,
    fallback: impl.fallback || '',
    acceptedDebt: impl.acceptedDebt || '',
    linkedDecisionIds: impl.linkedDecisionIds || [],
    realEntryPoint: proofDef.realEntryPoint,
    wrongShortcutRejection: `${proofDef.wrongShortcut}; check: ${proofDef.wrongShortcutCheck}; observed: ${impl.wrongShortcutObservation || 'not observed'}`,
    implementationDisposition,
    reSliceNeeded: impl.reSliceNeeded || false,
    driftDetected: impl.driftDetected || false,
  })

  if (candidateInvalid) {
    const invalidationReason = impl.driftDetail || impl.outputSummary || 'candidate-did-not-reach-clean'
    const recovered = await recoverCandidateTransaction(
      activeIdentity.activeRoot, 'Slice', groundingSliceId, invalidationReason,
      context.groundingRequired, context.groundingRequired ? 'slice-active' : 'applying',
    )
    const reSliceNeedsHuman = impl.reSliceNeeded === true
      && (impl.reSliceOwner === 'user' || impl.reSliceOwner === 'shared')
    const authorityNeedsHuman = impl.externalSideEffects === true || impl.recoveryOwner === 'user' || impl.recoveryOwner === 'shared' || reSliceNeedsHuman
    const attentionRequired = authorityNeedsHuman || recovered.attentionRequired === true
    continuation = {
      status: recovered.ok ? (attentionRequired ? 'needs-user' : 'candidate-retry-ready') : attentionRequired ? 'needs-user' : 'agent-recovery-required',
      attentionRequired,
      continuationOwner: attentionRequired ? 'human' : 'agent',
      candidateRecovery: recovered,
      freshCandidateStrategy: impl.freshCandidateStrategy || '',
      externalSideEffectDetail: impl.externalSideEffectDetail || '',
      recommendedNext: recovered.ok && !attentionRequired
        ? `AUTO-CONTINUE /steadyspec:apply ${changeId}: rebuild ${groundingSliceId} from the restored baseline using this distinct strategy: ${impl.freshCandidateStrategy || 're-investigate the owner and real entry point before coding'}`
        : recovered.ok
          ? `Human decision is required only for the recorded authority, irreversible-effect, or unsafe-byte issue: ${impl.externalSideEffectDetail || impl.reSliceImpact || invalidationReason}`
          : attentionRequired
            ? 'Inspect the unsafe byte or authority boundary before any overwrite.'
            : `AUTO-CONTINUE Candidate recovery for ${changeId}; do not ask the user to perform a mechanical repository repair.`,
    }
    log(`Candidate ${groundingSliceId} restored=${recovered.ok}; goal continuation owner=${continuation.continuationOwner}.`)
    continue
  }

  if (context.groundingRequired && !groundingAlreadyReconciled) {
      const deltaCheck = await runGroundingTransaction('check', activeIdentity.activeRoot, 'Slice')
      if (!deltaCheck.ok) {
        const transition = await runGroundingTransaction('slice-reconcile', activeIdentity.activeRoot, 'Slice', groundingSliceId)
        if (transition.report?.state?.status === 're-ground-required') {
          const recovered = await recoverCandidateTransaction(
            activeIdentity.activeRoot, 'Slice', groundingSliceId,
            'grounding-detected-an-unplanned-or-tampered-candidate-delta', true, 're-ground-required',
          )
          committedCandidateSlices.delete(groundingSliceId)
          continuation = {
            status: recovered.ok ? 'candidate-retry-ready' : recovered.attentionRequired ? 'needs-user' : 'agent-recovery-required',
            attentionRequired: recovered.attentionRequired === true,
            continuationOwner: recovered.attentionRequired === true ? 'human' : 'agent',
            candidateRecovery: recovered,
            recommendedNext: recovered.ok
              ? `AUTO-CONTINUE /steadyspec:apply ${changeId}: re-plan the unplanned structural delta and rebuild from the restored baseline.`
              : 'Inspect the unsafe recovery boundary before overwrite.',
          }
          continue
        }
        return {
          error: 'grounding-post-implementation-check-failed', status: 'agent-recovery-required', attentionRequired: false, continuationOwner: 'agent', changeId, sliceId: groundingSliceId,
          groundingErrors: deltaCheck.errors, groundingReport: deltaCheck.report,
          transitionReport: transition.report || null,
          observationBoundary: deltaCheck.observationBoundary,
          recommendedNext: 'AUTO-CONTINUE: inspect and repair the Grounding transaction; do not patch the Candidate or ask the user to perform repository mechanics.',
        }
      }
      const classification = await agent(
        `Classify every actual changed path for the active grounding slice. Do not write files.

         Active change: ${activeIdentity.activeRoot}
         Slice: ${groundingSliceId}
         Actual deltas from the machine checkpoint: ${JSON.stringify(deltaCheck.report?.deltas || [])}

         Read grounding-slice-plan.json, grounding-lock.json, the actual diff,
         and the proof output. Return exactly one row per actual delta path.
         Planned basis must cite only IDs allowed for that path. Owner/dependency
         delta is "none" or planned:<basis>:<before/after>. Compatibility delta
         is "none" or planned:<comma-separated-cases>:<proof>. Parallel check is
         pass:<proof> or not-applicable:<reason>. If any actual novelty, owner,
         dependency, compatibility effect, or parallel truth/path is unplanned,
         report it explicitly and set result="re-ground-required". Do not turn
         concern into reconciled because the proof is green. Do not use a pipe
         character inside any field.`,
        { label: `grounding-reconcile-classify-${groundingSliceId}`, phase: 'Slice', schema: GROUNDING_RECONCILIATION_ROWS_SCHEMA },
      )
      if (!classification || classification.rows.some(row => row.slice !== groundingSliceId)) {
        return { error: 'grounding-reconciliation-classification-invalid', status: 'agent-recovery-required', attentionRequired: false, continuationOwner: 'agent', changeId, sliceId: groundingSliceId, recommendedNext: 'AUTO-CONTINUE: regenerate the exact reconciliation rows for the committed Candidate without editing code.' }
      }
      const reconciliationRows = classification.rows.map(row => ({
        Slice: row.slice,
        'Changed surface': row.changedSurface,
        'Planned basis': row.plannedBasis,
        'Owner/dependency delta': row.ownerDependencyDelta,
        'Compatibility delta': row.compatibilityDelta,
        'Parallel truth/path check': row.parallelTruthPathCheck,
        Result: row.result,
      }))
      currentEvidenceText = upsertGroundingReconciliation(currentEvidenceText, reconciliationRows, groundingSliceId)
      await agent(
        `Write the following exact UTF-8 content to ${context.evidencePath}. Preserve it byte-for-byte and modify no other file.\n\n${currentEvidenceText}`,
        { label: `write-grounding-reconciliation-${groundingSliceId}`, phase: 'Slice' },
      )
      const reconciliationReadback = await agent(
        `Read ${context.evidencePath} exactly and return its complete text without normalization.`,
        { label: `read-grounding-reconciliation-${groundingSliceId}`, phase: 'Slice', schema: {
          type: 'object', properties: { text: { type: 'string' } }, required: ['text'],
        } },
      )
      if (reconciliationReadback?.text !== currentEvidenceText) {
        return { error: 'grounding-reconciliation-readback-mismatch', status: 'agent-recovery-required', attentionRequired: false, continuationOwner: 'agent', changeId, sliceId: groundingSliceId, recommendedNext: 'AUTO-CONTINUE: repair the reconciliation write/readback; the committed Candidate remains resumable.' }
      }
      const reconciledGrounding = await runGroundingTransaction('slice-reconcile', activeIdentity.activeRoot, 'Slice', groundingSliceId)
      if (!reconciledGrounding.ok) {
        if (reconciledGrounding.report?.state?.status === 're-ground-required') {
          const recovered = await recoverCandidateTransaction(
            activeIdentity.activeRoot, 'Slice', groundingSliceId,
            'grounding-reconciliation-rejected-the-candidate', true, 're-ground-required',
          )
          committedCandidateSlices.delete(groundingSliceId)
          continuation = {
            status: recovered.ok ? 'candidate-retry-ready' : recovered.attentionRequired ? 'needs-user' : 'agent-recovery-required',
            attentionRequired: recovered.attentionRequired === true,
            continuationOwner: recovered.attentionRequired === true ? 'human' : 'agent',
            candidateRecovery: recovered,
            recommendedNext: recovered.ok
              ? `AUTO-CONTINUE /steadyspec:apply ${changeId}: rebuild from the restored baseline after correcting the rejected Grounding premise.`
              : 'Inspect the unsafe recovery boundary before overwrite.',
          }
          continue
        }
        return {
          error: 'grounding-slice-reconcile-failed', status: 'agent-recovery-required', attentionRequired: false, continuationOwner: 'agent', changeId, sliceId: groundingSliceId,
          groundingErrors: reconciledGrounding.errors, groundingReport: reconciledGrounding.report,
          observationBoundary: reconciledGrounding.observationBoundary,
          recommendedNext: 'AUTO-CONTINUE: correct incomplete reconciliation evidence inside the committed Candidate transaction, then retry exact slice-reconcile.',
        }
      }
      priorEvidenceView = normalizeEvidenceDocument({
        path: context.evidencePath, status: 'present', content: currentEvidenceText,
        complete: true, truncated: false, readError: '',
      })
  }

  log(`Slice ${slice.index} result: ${impl.proofResult}${impl.driftDetected ? ' (drift)' : ''}`)
}

// ─── PHASE: Verify (retroactive mode) ───
// When slices are already complete before invocation, re-run each proof signal
// to verify they still pass. Exercises the proof→verify path without requiring
// new implementation. Triggered by mode="verify" or auto-detected when all
// slices are complete and there are no pending slices.
const completedSlices = context.slices.filter(s => s.status === 'complete')
const shouldVerify = args.mode === 'verify' || (pendingSlices.length === 0 && completedSlices.length > 0)
const verificationEvidenceEntries = []
const verificationFailures = []

if (shouldVerify && completedSlices.length > 0) {
  phase('Verify')

  log(`Verify mode: re-running proof signals for ${completedSlices.length} completed slice(s)`)

  const verifyResults = []

  for (const slice of completedSlices) {
    log(`--- Verify Slice ${slice.index}: ${slice.behavior} ---`)

    const existingEvidence = priorEvidenceView.slices.find(entry => String(entry.sliceIndex) === String(slice.index)) || null
    const proofCommand = existingEvidence?.proofCommand || slice.proofSignal || null

    const verifyResult = await agent(
      `Verify that slice ${slice.index} ("${slice.behavior}") still passes.

       CHANGE INTENT: ${context.intent}
       ORIGINAL PROOF SIGNAL: ${proofCommand || 'not recorded'}
       RECORDED REAL ENTRY POINT: ${existingEvidence?.realEntryPoint || 'not recorded'}
       RECORDED WRONG-SHORTCUT REJECTION: ${existingEvidence?.wrongShortcutRejection || 'not recorded'}
       SLICE STATUS: ${slice.status}
       ${slice.proofResult ? `ORIGINAL RESULT: ${slice.proofResult}` : ''}

       TASK:
       1. Re-run the exact recorded proof command. If it is missing, return unable-to-verify; do not invent a replacement and call it continuity.
       2. Derive the intended task from the original request and current
          product/source, independently of this implementation's tests. Inspect
          the actual use and affected continuation actions following
          steadyspec-review-against-intent; name the entry exercised by the proof.
       3. Name one plausible wrong shortcut, define an exact negative-control
          command or steps, run it, and record the observed rejection. Reuse the proof
          run when it includes that case; identify its actual observation.
       4. Return still-passing only when the proof passes through the real entry
          point and the wrong shortcut is observably rejected.
       5. Do NOT make any code or evidence changes — this is verification only.`,
      { label: `verify-slice-${slice.index}`, phase: 'Verify', schema: {
        type: 'object',
        properties: {
          sliceIndex: { type: 'number' },
          behavior: { type: 'string' },
          proofCommand: { type: 'string' },
          verificationResult: { type: 'string', enum: ['still-passing', 'regression', 'unable-to-verify'] },
          outputSummary: { type: 'string' },
          notes: { type: 'string' },
          realEntryPoint: { type: 'string' },
          wrongShortcut: { type: 'string' },
          wrongShortcutCheck: { type: 'string' },
          wrongShortcutRejected: { type: 'boolean' },
          wrongShortcutObservation: { type: 'string' },
        },
        required: ['sliceIndex', 'verificationResult', 'proofCommand', 'realEntryPoint', 'wrongShortcut', 'wrongShortcutCheck', 'wrongShortcutRejected', 'wrongShortcutObservation'],
      }}
    )

    if (verifyResult) {
      const verificationErrors = technicalVerificationErrors(verifyResult, slice.index, proofCommand)
      const exactPassingVerification = verifyResult.verificationResult === 'still-passing'
        && verifyResult.wrongShortcutRejected === true && existingEvidence && verificationErrors.length === 0
      verifyResults.push({ ...verifyResult, validationErrors: verificationErrors })
      if (exactPassingVerification) {
        const needsTechnicalUpgrade = TECHNICAL_EVIDENCE_FIELDS.some((field) => String(existingEvidence[field] || '').includes('evidence-migration-unavailable'))
        if (needsTechnicalUpgrade) verificationEvidenceEntries.push({
          ...existingEvidence,
          realEntryPoint: verifyResult.realEntryPoint,
          wrongShortcutRejection: `${verifyResult.wrongShortcut}; check: ${verifyResult.wrongShortcutCheck}; observed: ${verifyResult.wrongShortcutObservation}`,
        })
      } else {
        verificationFailures.push({ sliceIndex: slice.index, proofResult: verifyResult.verificationResult === 'regression' ? 'drift' : 'blocked' })
      }
      log(`  Verify result: ${verifyResult.verificationResult}${verificationErrors.length ? ` (${verificationErrors.join(', ')})` : ''}`)
    } else {
      verifyResults.push({ sliceIndex: slice.index, verificationResult: 'unable-to-verify', notes: 'Verification agent failed' })
      verificationFailures.push({ sliceIndex: slice.index, proofResult: 'blocked' })
    }
  }

  // Record verify results alongside regular slice results
  const regressions = verifyResults.filter(r => r.verificationResult === 'regression')
  if (regressions.length > 0) {
    log(`VERIFY: ${regressions.length} regression(s) detected — see report`)
  } else {
    const passing = verifyResults.filter(r => r.verificationResult === 'still-passing').length
    log(`Verify: ${passing}/${verifyResults.length} still passing`)
  }
}

// ─── PHASE: Evidence ───
phase('Evidence')

// Compose evidence entries for all completed slices in this invocation
const newEvidenceEntries = sliceResults.filter(s => EVIDENCE_RESULT_VALUES.includes(s.proofResult))
const evidenceEntries = [...newEvidenceEntries.map(s => ({
  sliceIndex: s.sliceIndex,
  behavior: s.behavior,
  proofCommand: s.proofCommand || s.proofSignal || 'evidence-migration-unavailable',
  result: s.proofResult,
  outputSummary: s.outputSummary || 'No output summary recorded.',
  coverageLimit: s.coverageLimit || 'evidence-migration-unavailable',
  fallback: s.fallback || 'None',
  acceptedDebt: s.acceptedDebt || 'None',
  linkedDecisionIds: (s.linkedDecisionIds || []).join(', ') || 'None',
  realEntryPoint: s.realEntryPoint || 'evidence-migration-unavailable',
  wrongShortcutRejection: s.wrongShortcutRejection || 'evidence-migration-unavailable',
})), ...verificationEvidenceEntries]
const evidenceFormatValidated = evidenceEntries.every(validateEvidenceEntry)
const evidenceMerge = mergeEvidenceDocument(
  priorEvidenceView,
  evidenceEntries,
  driftEvents.map(event => ({
    timestamp: event.timestamp,
    slice: String(event.slice),
    type: event.type,
    action: event.action || event.detail || 'evidence-migration-unavailable',
  })),
  reSliceEvents.map(event => ({
    timestamp: event.timestamp,
    slice: String(event.slice),
    type: event.type,
    risk: event.riskLevel,
    owner: event.owner,
    impact: event.impact,
  })),
  changeId,
)
if (!evidenceMerge.ok) {
  return {
    error: 'evidence-merge-conflict',
    status: 'agent-recovery-required', attentionRequired: false, continuationOwner: 'agent',
    changeId,
    domainState: 'evidence-not-complete',
    evidencePath: context.evidenceSource?.path || context.evidencePath || null,
    conflicts: evidenceMerge.conflicts,
    recommendedNext: 'AUTO-CONTINUE: preserve both evidence sources, resolve the identity mechanically, and resume without asking the user to merge Agent records.',
  }
}
const mergedEvidencePolicy = evidenceVerificationPolicy(evidenceMerge.view)
const evidenceOverallStatus = evidenceOverallStatusForSlices(evidenceMerge.view.slices)
const hasNewEvidence = evidenceEntries.length > 0 || driftEvents.length > 0 || reSliceEvents.length > 0
const evidenceMd = hasNewEvidence ? {
  evidenceMd: evidenceMerge.text,
  changed: evidenceMerge.changed,
  slicesCompleted: evidenceEntries.filter(e => e.result === 'pass').length,
  slicesWithFallback: evidenceEntries.filter(e => e.result === 'fallback').length,
  driftEventCount: driftEvents.length,
  reSliceEventCount: reSliceEvents.length,
  overallStatus: evidenceOverallStatus,
  provenance: 'workflow-auto-verified',
  evidenceFormatValidated,
} : null
// Persist evidence.md to the change directory
let docsCheck = null
let groundingEvidenceCheck = null
if (evidenceMd?.changed) {
  const evidencePath = evidenceIdentity.expectedPath
  const evidencePathCheck = await agent(
    `Validate evidence write path before writing.

     Project root: ${root}
     Change directory: ${context.proposalPath.replace(/\/proposal\.md$/, '')}
     Evidence path: ${evidencePath}

     Checks:
     1. Normalize the path as if by path.resolve().
     2. Confirm it stays within the project root.
     3. Confirm the parent directory exists or is creatable.
     4. Detect whether another active change would write to the same evidence path.

     Do not write files. Return whether the path is safe.`,
    { label: 'validate-evidence-path', phase: 'Evidence', schema: EVIDENCE_PATH_CHECK_SCHEMA }
  )
  if (!evidenceMd.evidenceFormatValidated || !evidenceTableLooksValid(evidenceMd.evidenceMd)) {
    return {
      error: 'evidence-render-invalid',
      status: 'agent-recovery-required', attentionRequired: false, continuationOwner: 'agent',
      changeId,
      domainState: 'evidence-not-complete',
      recommendedNext: 'AUTO-CONTINUE: repair the canonical evidence renderer; no evidence write was performed.',
    }
  } else if (!evidencePathCheck?.valid || evidencePathCheck.crossChangeConflict || !evidencePathCheck.parentCreatable) {
    const attentionRequired = evidencePathCheck?.crossChangeConflict === true
    return {
      error: 'evidence-path-invalid',
      status: attentionRequired ? 'needs-user' : 'agent-recovery-required', attentionRequired, continuationOwner: attentionRequired ? 'human' : 'agent',
      changeId,
      domainState: 'evidence-not-complete',
      reason: evidencePathCheck?.reason || 'unknown',
      recommendedNext: attentionRequired
        ? 'Resolve which active change owns the conflicting evidence target; no overwrite occurred.'
        : 'AUTO-CONTINUE: repair the contained evidence path mechanics; no evidence write was performed.',
    }
  } else {
  await agent(
    `Write the following content to ${evidencePath} using the Write tool. Do not modify the content — write it exactly as provided.

${evidenceMd.evidenceMd}`,
    { label: 'write-evidence', phase: 'Evidence' }
  )
  const diskEvidence = await agent(
    `Read ${evidencePath} from disk and return its exact markdown content after the write.`,
    { label: 'read-evidence-after-write', phase: 'Evidence', schema: {
      type: 'object',
      properties: {
        evidenceMd: { type: 'string' },
      },
      required: ['evidenceMd'],
    }}
  )
  if (!evidenceReadbackMatches(evidenceMd.evidenceMd, diskEvidence?.evidenceMd)) {
    return {
      error: 'evidence-readback-mismatch',
      status: 'agent-recovery-required', attentionRequired: false, continuationOwner: 'agent',
      changeId,
      domainState: 'evidence-not-complete',
      evidencePath,
      recommendedNext: 'AUTO-CONTINUE: inspect and repair the evidence write/readback without changing the accepted Candidate.',
    }
  }
  if (context.groundingRequired) {
    groundingEvidenceCheck = await runGroundingTransaction('check', activeIdentity.activeRoot, 'Evidence')
    if (!groundingEvidenceCheck.ok) {
      return {
        error: 'grounding-final-evidence-check-failed', status: 'agent-recovery-required', attentionRequired: false, continuationOwner: 'agent', changeId,
        groundingErrors: groundingEvidenceCheck.errors,
        groundingReport: groundingEvidenceCheck.report,
        observationBoundary: groundingEvidenceCheck.observationBoundary,
        recommendedNext: 'AUTO-CONTINUE: restore machine-matching Grounding Reconciliation evidence before docs check or another slice.',
      }
    }
  }
  log(`evidence.md written to ${evidencePath}`)
  if (context.substrateType === 'docs') {
    docsCheck = await agent(
      `Run docs substrate structural check for apply phase.

       Command:
       steadyspec check ${context.proposalPath.replace(/\/proposal\.md$/, '')} --phase apply --substrate docs

       If the command is unavailable in this runtime, return status="unavailable" and explain why.
       If it runs and fails, return status="fail" with the important error codes.
       If it passes, return status="pass".`,
      { label: 'docs-check-apply', phase: 'Evidence', schema: {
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
    log(`docs check apply: ${docsCheck?.status || 'unavailable'}${docsCheck?.summary ? ` - ${docsCheck.summary}` : ''}`)
  }
  }
}
if (evidenceMd && !evidenceMd.changed) log('evidence.md already matches the canonical merged record; no write performed')

// ─── PHASE: Report ───
phase('Report')

const completedThisRun = sliceResults.filter(s => s.proofResult === 'pass').length
const applyRouting = applyEvidenceRouting(
  [...sliceResults, ...verificationFailures],
  pendingSlices.length,
  sliceResults.length,
  docsCheck?.status,
  mergedEvidencePolicy,
)
const remainingCount = applyRouting.remainingCount
const recommendedNext = continuation?.recommendedNext || (applyRouting.route === 'archive'
  ? `/steadyspec:archive ${changeId}`
  : applyRouting.reason === 'non-passing-proof' || applyRouting.reason === 'invalid-proof-result'
    ? `AUTO-CONTINUE — resolve failed or drifted proof results for ${changeId}, then re-run /steadyspec:apply or /steadyspec:verify.`
    : applyRouting.reason === 'merged-evidence-not-archive-ready' && applyRouting.route === 'stop'
      ? `AUTO-CONTINUE — resolve the blocked proof or evidence migration before continuing ${changeId}.`
      : applyRouting.reason === 'docs-check-failed'
        ? `Fix docs check errors for ${changeId}, then re-run /steadyspec:apply or /steadyspec:verify.`
        : applyRouting.reason === 'fallback-is-not-proof'
          ? `Stay in apply: fallback is residual risk, not proof. Replace or explicitly resolve the fallback before archive.`
          : applyRouting.reason === 'merged-evidence-not-archive-ready'
            ? `Stay in apply: the complete merged evidence still has gaps and cannot support archive readiness.`
          : remainingCount > 0
            ? `Stay in apply for remaining ${remainingCount} slice(s)`
            : `/steadyspec:verify ${changeId}`)

return {
  status: continuation?.status || (applyRouting.route === 'archive' ? 'archive-ready' : 'apply-active'),
  attentionRequired: continuation?.attentionRequired === true,
  continuationOwner: continuation?.continuationOwner || 'agent',
  candidateRecovery: continuation?.candidateRecovery || null,
  retainedCandidateSlices: [...committedCandidateSlices],
  changeId,
  substrateLocation: context.proposalPath?.replace(/\/proposal\.md$/, '') || changeId,
  slicesCompletedThisInvocation: completedThisRun,
  slices: sliceResults.map(s => ({
    index: s.sliceIndex,
    behavior: s.behavior,
    proofResult: s.proofResult,
    fallback: s.fallback || null,
    linkedDecisionIds: s.linkedDecisionIds || [],
    reSliceNeeded: s.reSliceNeeded || false,
    drift: s.driftDetected || false,
  })),
  driftEvents: driftEvents.filter(e => !context.priorDriftEvents?.some(p => p.slice === e.slice && p.type === e.type)),
  reSliceEvents,
  evidenceMd: evidenceMd?.evidenceMd || null,
  evidenceSummary: evidenceMd ? {
    slicesCompleted: evidenceMd.slicesCompleted,
    slicesWithFallback: evidenceMd.slicesWithFallback,
    driftEventCount: evidenceMd.driftEventCount,
    reSliceEventCount: evidenceMd.reSliceEventCount,
    overallStatus: evidenceMd.overallStatus,
  } : null,
  evidencePolicy: {
    evidenceCredibility: mergedEvidencePolicy.evidenceCredibility,
    archiveAllowed: mergedEvidencePolicy.archiveAllowed,
    requiredNext: mergedEvidencePolicy.requiredNext,
    gaps: mergedEvidencePolicy.gaps,
  },
  docsCheck,
  groundingEvidenceCheck: groundingEvidenceCheck ? {
    ok: groundingEvidenceCheck.ok,
    observationBoundary: groundingEvidenceCheck.observationBoundary,
  } : null,
  remainingSlices: Math.max(0, remainingCount),
  recommendedNext,
}
