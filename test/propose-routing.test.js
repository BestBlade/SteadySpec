const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const source = fs.readFileSync(path.resolve(__dirname, '../en/runtime/claude/workflows/steadyspec-propose.js'), 'utf8');
const executable = source.replace('export const meta', 'const meta');
const routeDebate = new Function(`${executable.slice(0, executable.indexOf('// === Main ==='))}\nreturn routeDebate;`)();
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const runProposal = new AsyncFunction('args', 'agent', 'phase', 'log', executable);
const boundary = { category: 'boundary', question: '本次改动范围是什么？', answer: '只修改帮助文字及其显示入口', status: 'accepted' };

test('light work exits before substrate selection, path preflight, or artifact writes', async () => {
  for (const intent of ['Fix capitalization in help text', 'Fix API documentation typo', '修正帮助文本', 'Add a local filter to the editor']) {
    const calls = [];
    const result = await runProposal({ intent }, async (_prompt, options) => {
      calls.push(options.label);
      assert.equal(options.label, 'classify-governance');
      return { level: 'level-1', workClass: 'level-1', basis: 'The existing owner and affected entry cover the ordinary local work.' };
    }, () => {}, () => {});
    assert.equal(result.status, 'light-path');
    assert.equal(result.artifactWrites, 0);
    assert.deepEqual(calls, ['classify-governance']);
    assert.equal(result.changeId, undefined);
  }
});

test('consequential work follows semantic classification regardless of intent language', async () => {
  const calls = [];
  const result = await runProposal({ intent: '删除所有生产数据并更换加密密钥' }, async (_prompt, options) => {
    calls.push(options.label);
    if (options.label === 'classify-governance') return { level: 'level-3', workClass: 'full-governed-existing-system', basis: 'Irreversible production data and security authority consequences require governed handling.' };
    assert.equal(options.label, 'gather-state');
    return null; // Stop at the first governed step; no filesystem work is authorized by this fixture.
  }, () => {}, () => {});
  assert.deepEqual(calls, ['classify-governance', 'gather-state']);
  assert.equal(result.error, 'state-detection-failed');
});

test('resolved Chinese boundaries and out-of-scope parked ideas do not manufacture debate', () => {
  const result = routeDebate([boundary, { category: 'other', question: '以后迁移公开 API？', status: 'parked' }]);
  assert.equal(result.required, false);
  assert.equal(result.boundaryDecision, boundary);
  assert.equal(routeDebate([{ ...boundary, status: 'blocked' }]).required, true);
  assert.equal(routeDebate([{ ...boundary, category: 'other' }]).required, true);
});

test('consensus confidence cannot erase missing boundaries, blockers, or unanswered safety facts', () => {
  const agreement = [{ verdict: 'agreed', highConfidence: true, unresolvedDisagreement: false }];
  assert.equal(routeDebate([], [], agreement).required, true);
  assert.equal(routeDebate([boundary], ['No evidence of key-rotation recovery'], agreement).required, true);
  assert.equal(routeDebate([boundary, { category: 'safety', question: '谁有权删除生产数据？', status: 'blocked' }], [], agreement).required, true);
});

test('remaining material divergence triggers debate but a source-resolved difference does not', () => {
  const divergence = { verdict: 'partially_diverged', highConfidence: true, summary: 'Two different consumers would own the write' };
  assert.equal(routeDebate([boundary], [], [divergence]).required, true);
  assert.equal(routeDebate([boundary], [], [{ ...divergence, unresolvedDisagreement: false }]).required, false);
});
