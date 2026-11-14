const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const source = fs.readFileSync(path.join(__dirname, '../en/runtime/claude/workflows/steadyspec-explore.js'), 'utf8');
const run = new AsyncFunction('args', 'phase', 'agent', source.replace('export const meta', 'const meta'));

test('explore forwards the actual topic once and returns its result without an audit chain', async () => {
  const calls = [], phases = [];
  const result = await run({ topic: 'save and reopen the editor', projectRoot: 'project' }, x => phases.push(x), async (prompt) => {
    calls.push(prompt);
    return { summary: 'Source inspected', recommendedNext: 'repair the save entry' };
  });
  assert.equal(result.mode, 'topical');
  assert.equal(result.summary, 'Source inspected');
  assert.equal(calls.length, 1);
  assert.match(calls[0], /save and reopen the editor/);
  assert.deepEqual(phases, ['Context', 'Result']);
});

test('status can start without adoption metadata; missing topical input does not launch work', async () => {
  let calls = 0;
  const agent = async () => { calls++; return { summary: 'Active work' }; };
  assert.equal((await run({}, () => {}, agent)).mode, 'status');
  assert.equal((await run({ mode: 'topical' }, () => {}, agent)).error, 'topic-required');
  assert.equal(calls, 1);
});
