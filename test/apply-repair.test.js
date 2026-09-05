const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const source = fs.readFileSync(path.resolve(__dirname, '../en/runtime/claude/workflows/steadyspec-apply.js'), 'utf8');
// Execute the shipped loop, not a second implementation or wording assertion.
const loop = source.slice(source.indexOf('// BEGIN LOCAL REPAIR LOOP'), source.indexOf('// END LOCAL REPAIR LOOP'));
const runLocalRepairs = new Function(`${loop}\nreturn runLocalRepairs;`)();
const failed = (outputSummary) => ({ proofResult: 'fail', candidateDisposition: 'local-repair', outputSummary });
const evidence = new Function(`${source.slice(0, source.indexOf('// === Main ===')).replace('export const meta', 'const meta')}\nreturn { normalizeEvidenceDocument, mergeEvidenceDocument, evidenceVerificationPolicy };`)();

test('a recovered slice replaces its current failed observation without erasing history or accepting conflicting passes', () => {
  const absent = evidence.normalizeEvidenceDocument({ path: 'evidence.md', status: 'absent', content: '', complete: true, truncated: false, readError: '' });
  const entry = { sliceIndex: '1', behavior: 'multiply through the real entry', proofCommand: 'node entry.js 3',
    result: 'fail', outputSummary: 'observed 6 instead of 9', coverageLimit: 'fixture numeric entry only',
    linkedDecisionIds: 'None', fallback: 'None', acceptedDebt: 'None', realEntryPoint: 'entry.js',
    wrongShortcutRejection: 'constant value; check: node entry.js 4; observed: expected 12, got 6' };
  const first = evidence.mergeEvidenceDocument(absent, [entry], [], [], 'recovery');
  assert.equal(first.ok, true);
  assert.equal(evidence.evidenceVerificationPolicy(first.view).archiveAllowed, false);
  const fixed = { ...entry, result: 'pass', outputSummary: 'observed 9', wrongShortcutRejection: 'constant value; check: node entry.js 4; observed: 12, unlike constant 9' };
  const recovered = evidence.mergeEvidenceDocument(first.view, [fixed], [], [], 'recovery');
  assert.equal(recovered.ok, true);
  assert.equal(recovered.view.slices.length, 1);
  assert.equal(recovered.view.slices[0].result, 'pass');
  assert.deepEqual(JSON.parse(recovered.view.driftEvents[0].action), entry);
  assert.equal(evidence.evidenceVerificationPolicy(recovered.view).archiveAllowed, true);
  assert.equal(evidence.mergeEvidenceDocument(recovered.view, [fixed], [], [], 'recovery').changed, false);
  assert.equal(evidence.mergeEvidenceDocument(recovered.view, [{ ...fixed, proofCommand: 'unrelated check' }], [], [], 'recovery').ok, false);
  assert.equal(evidence.mergeEvidenceDocument(first.view, [entry, fixed], [], [], 'recovery').ok, false);
});

test('two distinct local defects can be repaired without invalidating the direction', async () => {
  const next = [failed('boundary branch failed at zero'), { proofResult: 'pass', candidateDisposition: 'clean' }];
  const outcome = await runLocalRepairs(failed('argument conversion failed'), async () => next.shift());
  assert.equal(outcome.result.proofResult, 'pass');
  assert.equal(outcome.attempts, 2);
  assert.equal(outcome.stopReason, null);
});

test('unchanged failure, unavailable observation and batch budget retain rather than invalidate work', async () => {
  const repeated = failed('the same failing assertion');
  let calls = 0;
  const stalled = await runLocalRepairs(repeated, async () => { calls++; return repeated; });
  assert.equal(calls, 1);
  assert.equal(stalled.stopReason, 'no-new-evidence');
  assert.equal(stalled.result, repeated);
  const unavailable = await runLocalRepairs(repeated, async () => null);
  assert.equal(unavailable.stopReason, 'repair-unobserved');
  assert.equal(unavailable.result, repeated);
  const budgeted = await runLocalRepairs(repeated, async () => failed('a different observed defect'), 1);
  assert.equal(budgeted.stopReason, 'repair-batch-budget');
  assert.equal(budgeted.result.candidateDisposition, 'local-repair');
});

test('directional drift and authority boundaries stop local repair immediately', async () => {
  for (const boundary of [{ driftDetected: true }, { reSliceNeeded: true }, { externalSideEffects: true }, { recoveryOwner: 'user' }]) {
    const original = { ...failed('failure'), ...boundary };
    const outcome = await runLocalRepairs(original, async () => assert.fail('must not edit across boundary'));
    assert.equal(outcome.result, original);
    assert.equal(outcome.attempts, 0);
  }
  const drift = { proofResult: 'drift', candidateDisposition: 'invalidate', driftDetected: true };
  const outcome = await runLocalRepairs(failed('first defect'), async () => drift);
  assert.equal(outcome.result, drift);
  assert.equal(outcome.attempts, 1);
});

test('shipped workflow parses with its host-provided async execution contract', () => {
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const directory = path.resolve(__dirname, '../en/runtime/claude/workflows');
  for (const file of fs.readdirSync(directory).filter((name) => name.endsWith('.js'))) {
    const script = fs.readFileSync(path.join(directory, file), 'utf8');
    assert.doesNotThrow(() => new AsyncFunction('args', 'agent', 'phase', 'log', script.replace('export const meta', 'const meta')), file);
  }
});
