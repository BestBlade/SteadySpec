const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const test = require('node:test');

const cli = path.resolve(__dirname, '../bin/init.js');
const table = (fields) => '| Field | Value |\n|---|---|\n' + Object.entries(fields).map(([key, value]) => `| ${key} | ${value} |`).join('\n');

function fixture(t) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'steadyspec-recovery-'));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  const change = 'docs/changes/001-triple';
  const write = (file, content) => {
    const target = path.join(repo, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  };
  const run = (command, args, success = true) => {
    const result = spawnSync(command, args, { cwd: repo, encoding: 'utf8', windowsHide: true });
    if (success) {
      const detail = args.includes('--json') && result.stdout ? JSON.parse(result.stdout).results : result.stdout;
      assert.equal(result.status, 0, `${args.join(' ')}\n${JSON.stringify(detail)}\n${result.stderr}`);
    }
    return result;
  };
  const command = (args, success = true) => {
    const result = run(process.execPath, [cli, ...args, '--json'], success);
    return { ...JSON.parse(result.stdout), exitCode: result.status };
  };
  const grounding = (action, extra = [], success = true) => command(['grounding', action, '--change', change, ...extra], success);
  const candidate = (action, extra = []) => command(['candidate', action, '--change', change, ...extra]);
  const proof = (value) => run(process.execPath, ['entry.js', String(value)]).stdout.trim();
  const baseline = 'module.exports = value => value * 2;\n';
  write('provider.js', baseline);
  write('entry.js', "console.log(require('./provider')(Number(process.argv[2])));\n");
  write('.gitignore', '.steadyspec/\ndocs/changes/\n');
  run('git', ['init', '--quiet']);
  run('git', ['add', '.']);
  run('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '--quiet', '-m', 'baseline']);

  const observations = ['provider.js', 'entry.js'].map((file, index) =>
    `| O${index + 1} | ${file} owns its existing behavior | ${file} | ${crypto.createHash('sha256').update(fs.readFileSync(path.join(repo, file))).digest('hex')} | ${file === 'entry.js' ? 'Calls provider with the supplied number' : 'Currently doubles the input'} |`).join('\n');
  write(`${change}/grounding.md`, `schemaVersion: 3\ngroundingContractVersion: 3
## Grounding Scope
${table({ 'Work class': 'full-governed-existing-system', 'Affected behavior': 'Triple inputs through entry.js', 'Initial edit surface': 'provider.js', 'Bounded source scope': 'provider.js and entry.js', 'Grounding Status': 'grounded' })}
## Repository Evidence
| ID | Claim | Source locator | SHA-256 | Observation |
|---|---|---|---|---|
${observations}
## Commitment Gate
${table({ 'Candidate responsibility': 'provider.js', 'Strongest competing responsibility': 'entry.js', 'Repository probe': 'Read the provider export and entry caller', 'Observation IDs': 'O1, O2', Outcome: 'retained', 'Unresolved repository facts': 'none', Decision: 'proceed' })}
## Dependency Claims
| ID | Consumer | Provider | Observation IDs |
|---|---|---|---|
| D1 | entry.js | provider.js | O1, O2 |
## Human Escalation
| ID | Class | Repository work completed | Why repository cannot decide | Decision needed | Status |
|---|---|---|---|---|---|
| none | none | Read both files | none | none | resolved |
`);
  const { lock } = grounding('prepare', ['--phase', 'proposal']);
  write(`${change}/proposal.md`, `schemaVersion: 2
## Intent
Triple the input using the existing provider.
## Delegation Boundary
${table({ 'Authorized Outcome': 'Triple inputs through entry.js', 'Hard Constraints': 'Preserve the caller interface', 'Challengeable Assumptions': 'The provider is the correct owner', 'Proposed Means': 'Repair provider.js', 'Delegated Decisions': 'Reversible implementation and proof repair', 'Challenge Resolution': 'See ## Challenge Resolution', 'Delegation Status': 'ready' })}
## Challenge Resolution
| Finding ID | Finding | Layer | Owner | Status | Authority Basis | Authority Ref | Resolution |
|---|---|---|---|---|---|---|---|
| F1 | Which file owns arithmetic | means | agent | resolved | agent-delegation | proposal.md#delegation-boundary | Existing export is the owner |
## Grounding Readiness
${table({ 'Grounding Contract': 'grounding.md', 'Grounding Status': 'grounded', 'Grounding fingerprint': lock.groundingFingerprint, 'Work class': 'full-governed-existing-system', 'Behavior surface': 'entry.js to provider.js', 'Unresolved grounding count': 0 })}
## Boundary
Only provider.js changes.
## Evidence Required
entry.js returns 6 for 2 and 9 for 3; a constant result must fail.
## Stop Conditions
Unauthorized interface changes.
## Decision Ledger
Repair the existing provider within delegation.
## Risk Routing
Reversible local implementation is agent-owned.
## Attention Report
No pending human decision.
`);
  grounding('prepare', ['--phase', 'apply']);
  const start = (slice) => {
    write(`${change}/grounding-slice-plan.json`, JSON.stringify({
      schemaVersion: 2, contractVersion: 1, recordType: 'grounding-slice-plan', changeId: '001-triple', sliceId: slice,
      behavior: 'Triple input', proofSignal: 'node entry.js 2; node entry.js 3', coverageLimit: 'Two numeric inputs, not all JavaScript values',
      allowedPaths: [{ path: 'provider.js', mode: 'edit', basisIds: ['O1'] }],
      expectedSemanticDeltas: {
        implementationDisposition: { kind: 'repair', existingCandidate: 'provider.js', basisIds: ['O1'], nonReuseReason: 'none', supersededPaths: [] },
        ownerDependency: { status: 'none', basisIds: ['O1', 'O2'], summary: 'Retain provider and caller' },
      },
    }));
    grounding('slice-start', ['--slice', slice]);
    candidate('start', ['--slice', slice, '--path', 'provider.js']);
  };
  const outcome = (counts = [0, 0, 1]) => ({
    'Repository-fact question count': counts[0], 'Repository-fact rescue count': counts[1], 'Major structural reset count': counts[2],
    'Outcome evidence': 'The constant candidate was rejected; the restored provider was repaired and both entry checks passed.',
    'Claim boundary': 'Current candidate only; correction history remains visible. No first-direction prevention or general effectiveness claim.',
  });
  const trust = (counts) => write(`${change}/trust-checkpoint.md`, `schemaVersion: 1
## Trust Checkpoint
${table({ Change: '001-triple', 'Intent Match': 'pass', 'Grounding Match': 'pass', 'Delegation Review': 'pass', 'Evidence Credibility': 'pass', 'Technical Assurance': 'pass', 'Risk Routing Review': 'pass', 'Debt/Fallback Visibility': 'pass', 'Recommended Next': 'archive' })}
## Grounding Outcome
${table(outcome(counts))}
`);
  const archive = (counts) => write(`${change}/archive.md`, `schemaVersion: 1
## Final Decisions
Repair provider.js.
## Intent Match
pass
## Grounding Match
${table({ 'Grounding Match': 'pass', ...outcome(counts) })}
## Evidence Summary
Both entry checks passed; limited to the tested inputs.
## Accepted Debt And Fallback
None.
## Drift And Re-Slice Events
One rejected constant implementation, restored before the accepted implementation.
## Human Decisions
None pending.
## Doc Sync
Current implementation is documented in the proposal.
## Durable Truth Gates
One provider remains.
## Follow-Up And Re-Open Triggers
New input requirements.
`);
  const check = (phase, success = true) => command(['check', change, '--phase', phase, '--substrate', 'docs'], success);
  return { repo, change, write, proof, baseline, start, grounding, candidate, trust, archive, check };
}

test('full grounding lifecycle preserves nonzero telemetry and rejects unresolved or falsified closure', async (t) => {
  const f = fixture(t);
  assert.equal(f.proof(2), '4');
  f.start('rejected');
  f.write('provider.js', 'module.exports = () => 6;\n');
  assert.equal(f.proof(2), '6');
  assert.notEqual(f.proof(3), '9', 'the real entry must reject the constant-result shortcut');
  f.candidate('invalidate', ['--slice', 'rejected', '--reason', 'constant result rejected']);
  f.grounding('slice-invalidate', ['--slice', 'rejected', '--reason', 'constant result rejected']);
  f.candidate('restore', ['--slice', 'rejected']);
  f.grounding('slice-restore', ['--slice', 'rejected']);
  assert.equal(fs.readFileSync(path.join(f.repo, 'provider.js'), 'utf8'), f.baseline);

  f.start('accepted');
  f.trust([0, 0, 0]);
  let blocked = f.grounding('check', ['--phase', 'verify'], false);
  assert.equal(blocked.ok, false, 'zero telemetry must not excuse an active slice');
  assert.ok(blocked.results.some((r) => r.code === 'GROUNDING_VERIFY_STATE_NOT_RECONCILED'));
  f.write('provider.js', 'module.exports = value => value * 3;\n');
  assert.equal(f.proof(2), '6');
  assert.equal(f.proof(3), '9');
  f.write(`${f.change}/tasks.md`, 'schemaVersion: 1\n- [x] Triple the input\n');
  f.write(`${f.change}/evidence.md`, `schemaVersion: 2
## Slice accepted
${table({ 'Proof Command': 'node entry.js 2; node entry.js 3', Result: 'pass', 'Output Summary': '6 and 9', 'Coverage Limit': 'Two numeric inputs', 'Linked Decisions': 'F1', Fallback: 'none', 'Accepted Debt': 'none', 'Real Entry Point': 'entry.js', 'Wrong Shortcut Rejection': 'check: node entry.js 3 on constant candidate; observed: 6, expected 9' })}
## Grounding Reconciliation
| Slice | Changed surface | Planned basis | Owner/dependency delta | Compatibility delta | Parallel truth/path check | Result |
|---|---|---|---|---|---|---|
| accepted | provider.js | O1 | none | none | pass: entry.js still calls the sole provider | reconciled |
`);
  f.candidate('commit', ['--slice', 'accepted']);
  f.grounding('slice-reconcile', ['--slice', 'accepted']);
  for (const counts of [[0, 0, 1], [1, 2, 1], [0, 0, 0]]) {
    f.trust(counts);
    f.archive(counts);
    assert.equal(f.check('verify').ok, true);
    assert.equal(f.check('archive').ok, true);
  }
  f.trust([0, 0, -1]);
  blocked = f.check('verify', false);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.results.some((r) => r.code === 'GROUNDING_VERIFY_METRIC_INVALID'));
  f.trust([0, 0, 1]);
  f.archive([0, 0, 0]);
  blocked = f.check('archive', false);
  assert.equal(blocked.ok, false, 'archive must not launder the reset count');
  assert.ok(blocked.results.some((r) => r.code === 'DOCS_ARCHIVE_GROUNDING_OUTCOME_MISMATCH'));
  f.archive([0, 0, 1]);
  assert.equal(f.check('archive').ok, true);
  const archived = path.join(f.repo, 'docs/changes/archive/001-triple');
  fs.mkdirSync(path.dirname(archived), { recursive: true });
  fs.renameSync(path.join(f.repo, f.change), archived);
  assert.equal(f.candidate('finalize-change').status, 'finalized');
  assert.match(fs.readFileSync(path.join(archived, 'archive.md'), 'utf8'), /Major structural reset count \| 1/);
});
