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


test('one suite can prove the intended behavior and reject a wrong shortcut without weakening observation requirements', () => {
  const check = new Function(`${source.slice(0, source.indexOf('// === Main ===')).replace('export const meta', 'const meta')}\nreturn { technicalVerificationErrors, wrongShortcutRejectionIsBound, candidateProofErrors };`)();
  const command = 'node --test editor-persistence.test.js';
  const value = { sliceIndex: 1, proofCommand: command, realEntryPoint: 'Editor edit/save/reopen',
    wrongShortcut: 'regeneration discards a saved edit', wrongShortcutCheck: command,
    wrongShortcutObservation: 'saved-edit case retained the edit; the discard-edit negative fixture was rejected' };
  assert.deepEqual(check.technicalVerificationErrors(value, 1, command), []);
  const definition = { ...value, candidateStrategy: 'repair the existing persistence owner' };
  assert.deepEqual(check.candidateProofErrors(definition, ['editor.js'], { errors: [] }), []);
  assert.ok(check.candidateProofErrors({ ...definition, wrongShortcutCheck: '' }, ['editor.js'], { errors: [] }).includes('wrong-shortcut-check-unfinished'));
  const entry = { proofCommand: command, wrongShortcutRejection: `discarded edit; check: ${command}; observed: ${value.wrongShortcutObservation}` };
  assert.equal(check.wrongShortcutRejectionIsBound(entry), true);
  assert.ok(check.technicalVerificationErrors({ ...value, wrongShortcutObservation: 'not observed' }, 1, command).includes('wrong-shortcut-rejection-unobserved'));
  assert.equal(check.wrongShortcutRejectionIsBound({ ...entry, wrongShortcutRejection: `check: ${command}; observed: unknown` }), false);
  const verify = fs.readFileSync(path.resolve(__dirname, '../en/runtime/claude/workflows/steadyspec-verify.js'), 'utf8');
  const verification = new Function(`${verify.slice(verify.indexOf('// BEGIN EVIDENCE CONTINUITY PURE'), verify.indexOf('// END EVIDENCE CONTINUITY PURE'))}\nreturn wrongShortcutRejectionIsBound;`)();
  assert.equal(verification(entry), true);
});


test('the docs verification entry accepts a shared proof command only with an observed negative case', (t) => {
  const os = require('node:os');
  const { checkDocsChange } = require('../bin/docs-check');
  const change = fs.mkdtempSync(path.join(os.tmpdir(), 'steadyspec-shared-proof-'));
  t.after(() => fs.rmSync(change, { recursive: true, force: true }));
  fs.writeFileSync(path.join(change, 'trust-checkpoint.md'), `schemaVersion: 1
## Trust Checkpoint
| Field | Value |
|---|---|
| Change | ${path.basename(change)} |
| Technical Assurance | pass |
`);
  const evidence = (observation) => fs.writeFileSync(path.join(change, 'evidence.md'), `schemaVersion: 2
## Slice 1
| Field | Value |
|---|---|
| Proof Command | node --test persistence.test.js |
| Result | pass |
| Real Entry Point | Editor save and reopen |
| Wrong Shortcut Rejection | discard edits; check: node --test persistence.test.js; observed: ${observation} |
`);
  const assuranceErrors = () => checkDocsChange(change, 'verify').results.filter(item => item.code.endsWith('TECHNICAL_ASSURANCE_UNSUPPORTED'));
  evidence('negative fixture discarding the edited value failed at reopen');
  assert.deepEqual(assuranceErrors(), []);
  evidence('not observed');
  assert.ok(assuranceErrors().some(item => item.message.includes('wrong-shortcut-rejection-not-observed')));
});
