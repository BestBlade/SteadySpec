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
        ['../../../ARTIFACT_CONTRACT.md', '../../../.steadyspec/reference/ARTIFACT_CONTRACT.md'],
        ['../../../METHOD.md', 'references/METHOD.md'], ['../../METHOD.md', 'references/METHOD.md'],
        ['../../adoption/steadyspec-adopt', '../steadyspec-adopt'],
        ['../../router/steadyspec-workflow', '../steadyspec-workflow'],
        ['../../phases.md', 'references/phases.md'], ['adoption/steadyspec-adopt', 'steadyspec-adopt'],
        ['router/steadyspec-workflow', 'steadyspec-workflow'],
      ];
      for (const [from, to] of links) expected = expected.replaceAll(from, to);
      const installed = fs.readFileSync(path.join(project, runtime === 'codex' ? '.agents/skills' : '.claude/skills', path.basename(skill), 'SKILL.md'), 'utf8');
      assert.equal(installed, expected, `${runtime}: ${skill}`);
      const descriptor = path.join('agents', 'interface.yaml');
      if (fs.existsSync(path.join(source, 'en', skill, descriptor))) {
        assert.deepEqual(fs.readFileSync(path.join(project, runtime === 'codex' ? '.agents/skills' : '.claude/skills', path.basename(skill), descriptor)),
          fs.readFileSync(path.join(source, 'en', skill, descriptor)));
      }
    }
    const referenceRoot = path.join(project, '.steadyspec/reference');
    for (const document of ['METHOD.md', 'PRODUCT.md', 'ARTIFACT_CONTRACT.md', 'protocol/ASSURANCE_PROTOCOL.md']) {
      assert.deepEqual(fs.readFileSync(path.join(referenceRoot, document)), fs.readFileSync(path.join(source, document)));
      const text = fs.readFileSync(path.join(referenceRoot, document), 'utf8');
      for (const [, target] of text.matchAll(/\]\(([^)]+)\)/g)) {
        if (/^(?:[a-z]+:|#)/i.test(target)) continue;
        assert.ok(fs.existsSync(path.resolve(referenceRoot, path.dirname(document), target.split('#')[0])), `${document} -> ${target}`);
      }
    }
    const skillRoot = path.join(project, runtime === 'codex' ? '.agents/skills' : '.claude/skills');
    for (const skill of [...manifest.skills, ...manifest.flows]) {
      for (const relative of ['SKILL.md', 'references/METHOD.md']) {
        const installed = path.join(skillRoot, path.basename(skill), relative);
        for (const [, target] of fs.readFileSync(installed, 'utf8').matchAll(/\]\(([^)]+)\)/g)) {
          if (/^(?:[a-z]+:|#)/i.test(target)) continue;
          assert.ok(fs.existsSync(path.resolve(path.dirname(installed), target.split('#')[0])), `${installed} -> ${target}`);
        }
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


test('upgrade consolidates Codex entries and keeps unrelated skills and project instructions', (t) => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'steadyspec-upgrade-'));
  t.after(() => fs.rmSync(project, { recursive: true, force: true }));
  const legacy = ['.codex/skills/steadyspec-apply', '.agents/skills/source-command-steadyspec-apply'];
  for (const folder of [...legacy, '.agents/skills/project-skill']) {
    fs.mkdirSync(path.join(project, folder), { recursive: true });
    fs.writeFileSync(path.join(project, folder, 'SKILL.md'), 'existing content');
  }
  fs.writeFileSync(path.join(project, 'AGENTS.md'), 'Project instructions.\n<!-- steadyspec -->\nold rules\n<!-- /steadyspec -->\nProject tail.\n');
  const run = () => spawnSync(process.execPath, [path.resolve(__dirname, '../bin/init.js'), 'init', '--runtime', 'codex', '--substrate', 'docs', '--force'], { cwd: project, encoding: 'utf8' });
  for (let i = 0; i < 2; i++) {
    const result = run();
    assert.equal(result.status, 0, result.stdout + result.stderr);
    for (const folder of legacy) assert.equal(fs.existsSync(path.join(project, folder)), false);
    assert.equal(fs.readFileSync(path.join(project, '.agents/skills/project-skill/SKILL.md'), 'utf8'), 'existing content');
    assert.ok(fs.existsSync(path.join(project, '.agents/skills/steadyspec-apply/SKILL.md')));
  }
  const instructions = fs.readFileSync(path.join(project, 'AGENTS.md'), 'utf8');
  assert.equal(instructions.split('<!-- steadyspec -->').length, 2);
  assert.ok(instructions.startsWith('Project instructions.'));
  assert.ok(instructions.endsWith('Project tail.\n'));
});


test('a Claude-only upgrade retains Codex entries until Codex replacements are installed', (t) => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'steadyspec-host-boundary-'));
  t.after(() => fs.rmSync(project, { recursive: true, force: true }));
  const retained = ['.agents/skills/source-command-steadyspec-apply/SKILL.md', '.codex/skills/steadyspec-apply/SKILL.md'];
  for (const file of retained) {
    fs.mkdirSync(path.dirname(path.join(project, file)), { recursive: true });
    fs.writeFileSync(path.join(project, file), 'existing Codex entry');
  }
  const install = (runtime) => spawnSync(process.execPath, [path.resolve(__dirname, '../bin/init.js'), 'init', '--runtime', runtime, '--substrate', 'docs', '--force'], { cwd: project, encoding: 'utf8' });
  const claude = install('claude');
  assert.equal(claude.status, 0, claude.stdout + claude.stderr);
  for (const file of retained) assert.equal(fs.readFileSync(path.join(project, file), 'utf8'), 'existing Codex entry');
  assert.equal(fs.existsSync(path.join(project, '.agents/skills/steadyspec-apply/SKILL.md')), false);
  const claudeEntry = fs.readFileSync(path.join(project, '.claude/skills/steadyspec-apply/SKILL.md'));
  const codex = install('codex');
  assert.equal(codex.status, 0, codex.stdout + codex.stderr);
  for (const file of retained) assert.equal(fs.existsSync(path.join(project, file)), false);
  assert.ok(fs.existsSync(path.join(project, '.agents/skills/steadyspec-apply/SKILL.md')));
  assert.deepEqual(fs.readFileSync(path.join(project, '.claude/skills/steadyspec-apply/SKILL.md')), claudeEntry);
});
