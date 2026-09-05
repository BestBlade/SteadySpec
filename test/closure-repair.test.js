const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const test = require('node:test');
const { DIMENSION_IDS } = require('../bin/closure');

test('opt-in closure permits a second diagnosed repair and retains the original recovery scope', (t) => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'steadyspec-closure-repair-'));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  const change = 'docs/changes/001-repair';
  const write = (file, content) => {
    fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
    fs.writeFileSync(path.join(repo, file), typeof content === 'string' ? content : JSON.stringify(content));
  };
  const readState = () => JSON.parse(fs.readFileSync(path.join(repo, change, 'closure/state.json'), 'utf8'));
  const run = (args, expectedExit = 0) => {
    const result = spawnSync(process.execPath, [path.resolve(__dirname, '../bin/closure.js'), '--repo', repo, '--change', change, ...args, '--json'], { cwd: repo, encoding: 'utf8', windowsHide: true });
    const report = JSON.parse(result.stdout);
    assert.equal(result.status, expectedExit, `${args.join(' ')}: ${JSON.stringify(report.errors)} ${result.stderr}`);
    return report;
  };
  write('src/app.js', 'module.exports = 1;\n');
  write(`${change}/proposal.md`, '# Intent\nThe app must export 3.\n');
  write(`${change}/acceptance-profile.json`, {
    schemaVersion: 1, id: 'repair-test', candidatePaths: ['src/**', `${change}/**`],
    dimensions: DIMENSION_IDS.map((id) => ({ id, required: true, proofPolicyIds: ['value'], requiredSourceClasses: [], coverageLimit: 'Only the fixture export' })),
  });
  write('.steadyspec/closure.json', {
    schemaVersion: 1, mode: 'manual', acceptanceProfile: 'acceptance-profile.json', limits: { wallClockMs: 60000, maxAutoFiles: 2 },
    proofPolicies: { value: {
      executable: 'node', args: ['-e', "require('assert/strict').equal(require('./src/app'), 3)"], cwd: '.', timeoutMs: 10000,
      maxOutputBytes: 10000, envKeys: [], idempotent: true, dependsOn: [], outputs: [], mutableStateSurfaces: [], expectedExitCodes: [0],
      evidenceContract: { kind: 'exit-code-only', claim: 'app exports 3', coverageLimit: 'Only the fixture export' },
    } },
  });
  const prepared = run(['--prepare']);
  const criticDir = `${change}/cross-agent/fixture-critic`;
  write(`${criticDir}/raw.md`, '- No findings: confirmed\n');
  write(`${criticDir}/run.json`, { mode: 'review', reviewer: 'fixture', reviewerStatus: 'success', outputFormat: 'findings_table', candidateFingerprint: prepared.candidateFingerprint });
  run(['--import-critic', criticDir]);
  assert.equal(run(['--run-proofs'], 2).state, 'builder-required');

  let snapshot;
  for (const value of [2, 3]) {
    const state = readState();
    const ids = state.findings.filter((f) => f.status === 'open').map((f) => f.findingId);
    write('.steadyspec/before.json', { candidateFingerprint: state.candidateFingerprint, findingIds: ids,
      changes: [{ path: 'src/app.js', changeSummary: `Set the diagnosed value to ${value}` }], authorityIds: ['fixture-delegation'], proofPolicyIds: ['value'], riskClass: 'local' });
    const before = run(['--builder-before', '.steadyspec/before.json']);
    const currentSnapshot = readState().builder.beforeSnapshot.snapshotFingerprint;
    if (snapshot) assert.equal(currentSnapshot, snapshot, 'repair must not replace the original byte baseline');
    snapshot = currentSnapshot;
    write('src/app.js', `module.exports = ${value};\n`);
    write('.steadyspec/completion.json', { completionToken: before.completionToken, findings: ids.map((findingId) => ({ findingId, status: 'fixed', evidence: ['Attempted source correction; proof follows'] })) });
    run(['--builder-complete', '.steadyspec/completion.json']);
    const proof = run(['--run-proofs'], value === 3 ? 0 : 2);
    assert.equal(proof.state, value === 3 ? 'evaluator-required' : 'builder-required');
    if (value === 2) {
      assert.equal(proof.autoRetry, false, 'a failure requests diagnosis, not an automatic repeat');
      assert.equal(fs.readFileSync(path.join(repo, 'src/app.js'), 'utf8'), 'module.exports = 2;\n');
    }
  }
  assert.equal(readState().escalations.some((event) => event.reason === 'second-proof-failure'), false);
  assert.equal(readState().candidateManifest.files.some((file) => file.path === 'src/app.js'), true);

  // Synthetic review data exercises the actual import transition, not review quality.
  const current = readState();
  const evaluatorDir = `${change}/cross-agent/fixture-evaluator`;
  write('.steadyspec/evaluator-start.json', { schemaVersion: 1, candidateFingerprint: current.candidateFingerprint,
    evidenceBundleFingerprint: current.evidenceBundleFingerprint, invocationId: 'fixture-evaluation',
    reviewer: 'fixture', transport: 'fixture', expectedRunDir: evaluatorDir });
  run(['--evaluator-start', '.steadyspec/evaluator-start.json']);
  const baselineFingerprint = readState().evaluator.targetBaselineFingerprint;
  write(`${evaluatorDir}/run.json`, { mode: 'evaluate', reviewer: 'fixture', transport: 'fixture',
    reviewerStatus: 'success', outputFormat: 'evaluator_json', candidateFingerprint: current.candidateFingerprint,
    evidenceBundleFingerprint: current.evidenceBundleFingerprint, targetBaselineFingerprint: baselineFingerprint });
  write(`${evaluatorDir}/evaluation.json`, { schemaVersion: 1, role: 'evaluator', verdict: 'fix-required',
    verdictReason: 'Synthetic finding to exercise diagnosed continuation', candidateFingerprint: current.candidateFingerprint,
    evidenceBundleFingerprint: current.evidenceBundleFingerprint, targetBaselineFingerprint: baselineFingerprint,
    dimensions: DIMENSION_IDS.map((id) => ({ id, status: 'gap' })),
    wholeIntent: { status: 'gap', coverageLimit: 'Synthetic evaluator transport; not independent semantic review' },
    findingClosure: [], newFindings: [{ findingId: 'fixture-followup', severity: 'medium', description: 'Synthetic followup' }],
    residualUnknowns: ['Review quality not tested'], independence: { class: 'fixture' } });
  const followup = run(['--import-evaluator', evaluatorDir], 2);
  assert.equal(followup.state, 'builder-required');
  assert.equal(followup.autoRetry, false);
  assert.equal(readState().builder.beforeSnapshot.snapshotFingerprint, snapshot);
  assert.equal(fs.readFileSync(path.join(repo, 'src/app.js'), 'utf8'), 'module.exports = 3;\n');

  const afterReview = readState();
  write('.steadyspec/before.json', { candidateFingerprint: afterReview.candidateFingerprint, findingIds: ['fixture-followup'],
    changes: [{ path: 'src/app.js', changeSummary: 'Fixture formatting correction' }], authorityIds: ['fixture-delegation'], proofPolicyIds: ['value'], riskClass: 'local' });
  const lastBefore = run(['--builder-before', '.steadyspec/before.json']);
  write('src/app.js', 'module.exports=3;\n');
  write('.steadyspec/completion.json', { completionToken: lastBefore.completionToken,
    findings: [{ findingId: 'fixture-followup', status: 'fixed', evidence: ['Fixture formatting changed; proof follows'] }] });
  run(['--builder-complete', '.steadyspec/completion.json']);
  run(['--run-proofs']);
  const beforeInvalidation = readState();
  write('.steadyspec/evaluator-start.json', { schemaVersion: 1, candidateFingerprint: beforeInvalidation.candidateFingerprint,
    evidenceBundleFingerprint: beforeInvalidation.evidenceBundleFingerprint, invocationId: 'fixture-final-evaluation',
    reviewer: 'fixture', transport: 'fixture', expectedRunDir: evaluatorDir });
  run(['--evaluator-start', '.steadyspec/evaluator-start.json']);
  write('src/app.js', 'module.exports = 99;\n');
  assert.equal(run(['--import-evaluator', evaluatorDir], 2).state, 'candidate-invalidated');
  assert.equal(run(['--restore-invalidated', '--reason', 'fixture binding violation']).status, 'candidate-restored-and-reset');
  assert.equal(fs.readFileSync(path.join(repo, 'src/app.js'), 'utf8'), 'module.exports = 1;\n', 'restore uses the original baseline, not a later repair');
});
