const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const test = require('node:test');

test('fresh installs deliver current instructions without enabling optional governance', (t) => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'steadyspec-install-test-'));
  t.after(() => fs.rmSync(temporary, { recursive: true, force: true }));
  const source = path.resolve(__dirname, '..');
  const manifest = require('../manifest.json');
  assert.equal(manifest.version, require('../package.json').version);
  for (const runtime of ['codex', 'claude']) {
    const project = path.join(temporary, runtime);
    fs.mkdirSync(project);
    const instructions = path.join(project, runtime === 'codex' ? 'AGENTS.md' : 'CLAUDE.md');
    fs.writeFileSync(instructions, 'User-owned project instructions.\n');
    const result = spawnSync(process.execPath, [path.join(source, 'bin/init.js'), 'init', '--runtime', runtime, '--substrate', 'docs'],
      { cwd: project, encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const installedInstructions = fs.readFileSync(instructions, 'utf8');
    assert.ok(installedInstructions.startsWith('User-owned project instructions.\n'));
    assert.ok(installedInstructions.includes(manifest.version));
    for (const skill of [...manifest.skills, ...manifest.flows]) {
      let expected = fs.readFileSync(path.join(source, 'en', skill, 'SKILL.md'), 'utf8');
      // The installed layout flattens skills and localizes shared references.
      const links = [
        ['../../../METHOD.md', 'references/METHOD.md'], ['../../METHOD.md', 'references/METHOD.md'],
        ['../../adoption/steadyspec-adopt', '../steadyspec-adopt'],
        ['../../router/steadyspec-workflow', '../steadyspec-workflow'],
        ['../../phases.md', 'references/phases.md'], ['adoption/steadyspec-adopt', 'steadyspec-adopt'],
        ['router/steadyspec-workflow', 'steadyspec-workflow'],
      ];
      for (const [from, to] of links) expected = expected.replaceAll(from, to);
      const installed = fs.readFileSync(path.join(project, `.${runtime}/skills`, path.basename(skill), 'SKILL.md'), 'utf8');
      assert.equal(installed, expected, `${runtime}: ${skill}`);
      const descriptor = path.join('agents', 'interface.yaml');
      if (fs.existsSync(path.join(source, 'en', skill, descriptor))) {
        assert.deepEqual(fs.readFileSync(path.join(project, `.${runtime}/skills`, path.basename(skill), descriptor)),
          fs.readFileSync(path.join(source, 'en', skill, descriptor)));
      }
    }
    for (const optional of ['closure.json', 'cross-review.json']) {
      assert.equal(fs.existsSync(path.join(project, '.steadyspec', optional)), false, optional);
    }
    if (runtime === 'claude') {
      assert.deepEqual(fs.readFileSync(path.join(project, '.claude/workflows/steadyspec-apply.js')),
        fs.readFileSync(path.join(source, 'en/runtime/claude/workflows/steadyspec-apply.js')));
    }
  }
});
