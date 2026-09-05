const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");

const cli = path.resolve(__dirname, "..", "bin", "init.js");

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, encoding: "utf8", windowsHide: true });
  assert.equal(result.status, 0, `${command} ${args.join(" ")}\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
}

test("Candidate commits declared non-ASCII Git paths", (t) => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "steadyspec-unicode-"));
  t.after(() => fs.rmSync(project, { recursive: true, force: true }));

  const change = path.join(project, ".meta", "changes", "001-unicode-paths");
  const original = path.join(project, "gamespec", "agents", "game-导航.md");
  const replacement = path.join(project, "gamespec", "roles", "agents", "game-导航.md");
  fs.mkdirSync(change, { recursive: true });
  fs.mkdirSync(path.dirname(original), { recursive: true });
  fs.writeFileSync(path.join(change, "proposal.md"), "# Unicode path fixture\n");
  fs.writeFileSync(original, "legacy role\n");
  fs.writeFileSync(path.join(project, "notes.md"), "user draft\n");

  run("git", ["init", "--quiet"], project);
  run("git", ["config", "user.email", "test@example.invalid"], project);
  run("git", ["config", "user.name", "SteadySpec Test"], project);
  run("git", ["add", ".meta/changes/001-unicode-paths/proposal.md", "gamespec/agents/game-导航.md"], project);
  run("git", ["commit", "--quiet", "-m", "baseline"], project);

  const start = JSON.parse(run(process.execPath, [
    cli, "candidate", "start",
    "--change", ".meta/changes/001-unicode-paths",
    "--slice", "move-role",
    "--path", "gamespec/agents/game-导航.md",
    "--path", "gamespec/roles/agents/game-导航.md",
    "--json"
  ], project));
  assert.equal(start.ok, true);

  fs.mkdirSync(path.dirname(replacement), { recursive: true });
  fs.renameSync(original, replacement);

  const attempt = (action, extra = []) => {
    const result = spawnSync(process.execPath, [cli, 'candidate', action,
      '--change', '.meta/changes/001-unicode-paths', '--slice', 'move-role', ...extra, '--json'],
    { cwd: project, encoding: 'utf8', windowsHide: true });
    assert.notEqual(result.status, 0);
    return JSON.parse(result.stdout);
  };
  assert.equal(attempt('start', ['--path', 'gamespec/roles/agents/game-导航.md']).action, 'inspect-and-resume');
  assert.equal(fs.readFileSync(replacement, 'utf8'), 'legacy role\n');
  fs.writeFileSync(path.join(project, 'notes.md'), 'concurrent user edit\n');
  const outsideBoundary = attempt('commit');
  assert.equal(outsideBoundary.action, 'inspect-boundary');
  assert.equal(outsideBoundary.status, 'active');
  assert.equal(fs.readFileSync(path.join(project, 'notes.md'), 'utf8'), 'concurrent user edit\n');
  assert.equal(fs.readFileSync(replacement, 'utf8'), 'legacy role\n');
  // Simulate resolution of the concurrent edit within this disposable fixture.
  fs.writeFileSync(path.join(project, 'notes.md'), 'user draft\n');

  const committed = JSON.parse(run(process.execPath, [
    cli, "candidate", "commit",
    "--change", ".meta/changes/001-unicode-paths",
    "--slice", "move-role",
    "--json"
  ], project));
  assert.equal(committed.ok, true);
  assert.equal(committed.status, "committed");
});
