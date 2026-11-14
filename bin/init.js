#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const readline = require("readline");
const { spawnSync } = require("child_process");
const { runDelegationCheckCommand, runDelegationPathCheckCommand, runDocsCheckCommand } = require("./docs-check");

const DEFAULT_CROSS_REVIEW_RISKY_PATH_PATTERNS = [
  "^bin/",
  "^en/flows/",
  "^en/runtime/",
  "^ARTIFACT_CONTRACT\\.md$",
  "^README\\.md$",
  "^QUICKSTART\\.md$",
  "^CHANGELOG\\.md$",
  "^manifest\\.json$",
  "^package\\.json$",
];
const DEFAULT_GATED_SCOPE_IGNORE_PATTERNS = [
  "^\\.DS_Store$",
  "^Thumbs\\.db$",
  "^\\..*\\.swp$",
  "^\\..*\\.swo$",
  "~$",
  "\\.tmp$",
];

function parseArgs(argv) {
  const args = {
    command: "init",
    checkTarget: null,
    runtime: null,
    substrate: null,
    phase: null,
    crossReview: null,
    crossReviewReviewer: null,
    crossReviewPassEnv: [],
    crossReviewMinSignals: null,
    crossReviewPacketOnly: false,
    crossReviewHooks: null,
    closure: null,
    project: process.cwd(),
    force: false,
    dryRun: false,
    json: false,
  };

  if (argv.includes("--help") || argv.includes("-h")) {
    printHelp();
    process.exit(0);
  }

  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "init" || arg === "--here") {
      args.command = "init";
      continue;
    }
    if (arg === "check") {
      args.command = "check";
      const maybeTarget = argv[i + 1];
      if (maybeTarget && !maybeTarget.startsWith("-")) {
        args.checkTarget = maybeTarget;
        i += 1;
      }
      continue;
    }
    if (arg === "--force") {
      args.force = true;
    } else if (arg === "--dry-run") {
      args.dryRun = true;
    } else if (arg === "--json") {
      args.json = true;
    } else if (arg === "--phase") {
      const value = argv[i + 1];
      if (!value) throw new Error("--phase requires a value");
      args.phase = value;
      i += 1;
    } else if (arg === "--runtime") {
      const value = argv[i + 1];
      if (!value) throw new Error("--runtime requires a value");
      args.runtime = value;
      i += 1;
    } else if (arg === "--substrate") {
      const value = argv[i + 1];
      if (!value) throw new Error("--substrate requires a value");
      args.substrate = value;
      i += 1;
    } else if (arg === "--cross-review") {
      const value = argv[i + 1];
      if (!value) throw new Error("--cross-review requires a value");
      args.crossReview = value;
      i += 1;
    } else if (arg === "--cross-review-reviewer") {
      const value = argv[i + 1];
      if (!value) throw new Error("--cross-review-reviewer requires a value");
      args.crossReviewReviewer = value;
      i += 1;
    } else if (arg === "--cross-review-pass-env") {
      const value = argv[i + 1];
      if (!value) throw new Error("--cross-review-pass-env requires a value");
      args.crossReviewPassEnv.push(...value.split(",").map((name) => name.trim()).filter(Boolean));
      i += 1;
    } else if (arg === "--cross-review-min-signals") {
      const value = argv[i + 1];
      if (!value) throw new Error("--cross-review-min-signals requires a value");
      args.crossReviewMinSignals = Number(value);
      if (!Number.isInteger(args.crossReviewMinSignals) || args.crossReviewMinSignals <= 0) {
        throw new Error("--cross-review-min-signals must be a positive integer");
      }
      i += 1;
    } else if (arg === "--cross-review-packet-only") {
      args.crossReviewPacketOnly = true;
    } else if (arg === "--cross-review-hooks") {
      const value = argv[i + 1];
      if (!value) throw new Error("--cross-review-hooks requires a value");
      args.crossReviewHooks = value;
      i += 1;
    } else if (arg === "--closure") {
      const value = argv[i + 1];
      if (!value) throw new Error("--closure requires a value");
      args.closure = value;
      i += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (args.runtime && !["claude", "codex"].includes(args.runtime)) {
    throw new Error("--runtime must be claude or codex");
  }
  if (args.substrate && !["openspec", "docs"].includes(args.substrate)) {
    throw new Error("--substrate must be openspec or docs");
  }
  if (args.phase && !["proposal", "apply", "verify", "archive"].includes(args.phase)) {
    throw new Error("--phase must be proposal, apply, verify, or archive");
  }
  if (args.crossReview && !["off", "manual", "advisory", "gated"].includes(args.crossReview)) {
    throw new Error("--cross-review must be off, manual, advisory, or gated");
  }
  if (args.crossReviewReviewer && !["claude", "codex"].includes(args.crossReviewReviewer)) {
    throw new Error("--cross-review-reviewer must be claude or codex");
  }
  if (args.crossReviewHooks && !["off", "ask", "auto"].includes(args.crossReviewHooks)) {
    throw new Error("--cross-review-hooks must be off, ask, or auto");
  }
  if (args.closure && !["off", "manual", "auto"].includes(args.closure)) {
    throw new Error("--closure must be off, manual, or auto");
  }
  if (args.crossReviewHooks && !args.crossReview) {
    throw new Error("--cross-review-hooks requires --cross-review off|manual|advisory|gated");
  }
  if (args.crossReview === "off" && args.crossReviewHooks && args.crossReviewHooks !== "off") {
    throw new Error("--cross-review off only supports --cross-review-hooks off");
  }
  if (args.crossReviewHooks === "auto" && args.crossReview !== "gated") {
    throw new Error("--cross-review-hooks auto requires --cross-review gated; use hooks ask with manual/advisory mode");
  }
  if (!args.crossReview && (args.crossReviewReviewer || args.crossReviewPassEnv.length || args.crossReviewMinSignals !== null || args.crossReviewPacketOnly)) {
    throw new Error("--cross-review-reviewer, --cross-review-pass-env, --cross-review-min-signals, and --cross-review-packet-only require --cross-review off|manual|advisory|gated");
  }
  return args;
}

function printHelp() {
  console.log(`steadyspec

Install SteadySpec into a project or run deterministic support checks.

Usage:
  steadyspec init [options]
  steadyspec check <change-id-or-path> --phase <proposal|apply|verify|archive> [--substrate docs] [--json]
  steadyspec delegation-path-check --change-id <id> --substrate <openspec|docs|meta|custom> --change-root <path> [--change-base <path>] [--json]
  steadyspec delegation-check --change <repo-relative-change-path> --phase <proposal|apply|verify|archive> [--json]
  steadyspec grounding prepare --change <repo-relative-change-path> --phase <proposal|apply> [--json]
  steadyspec grounding check --change <repo-relative-change-path> --phase <proposal|apply|verify> [--json]
  steadyspec grounding <slice-start|slice-invalidate|slice-restore|slice-reconcile> --change <repo-relative-change-path> --slice <slice-id> [--reason <text>] [--json]
  steadyspec candidate <start|status|invalidate|restore|commit|finalize> --change <repo-relative-change-path> --slice <slice-id> [--path <repo-relative-path>] [--reason <text>] [--json]
  steadyspec candidate <restore-change|finalize-change> --change <repo-relative-change-path> [--reason <text>] [--json]
  steadyspec cross-review --change <change-id-or-path> [--reviewer claude] [--mode design|review|debate|evaluate] [--run|--run-if-needed]
  steadyspec closure --change <change-id-or-path> --prepare|--status|--run-proofs|--check|--restore-invalidated [--reason <text>] [--json]
  steadyspec assurance reduce --trace <file> --json
  steadyspec assurance fingerprint --domain <name> --input <file> --json
  steadyspec assurance project-v06 --state <file> --json
  steadyspec hooks <install|uninstall|status> [--target claude|codex|both]

Options:
  --runtime <claude|codex>  Override runtime auto-detection.
  --substrate <openspec|docs>
                            Override substrate auto-detection (skips conflict prompt
                            when both openspec/ and docs/changes/ are present).
  --here                    Install into the current directory. This is the default.
  --force                   Replace existing installed SteadySpec skill directories.
  --dry-run                 Print actions without writing files.
  --phase <phase>           Check phase for docs-mode artifacts.
  --json                    Print machine-readable check results.
  --cross-review <off|manual|advisory|gated>
                            Write .steadyspec/cross-review.json for the v0.5
                            Windows cross-agent lane. advisory emits lightweight
                            recommendations; gated enforces --gate checks but
                            reviewer execution remains explicit.
  --cross-review-reviewer <claude|codex>
                            Default reviewer for cross-review config.
  --cross-review-pass-env <names>
                            Comma-separated env var names to pass to reviewer.
  --cross-review-min-signals <n>
                            Minimum recommendation signals required before
                            advisory/gated mode recommends review. Default: 1,
                            or 2 for gated mode.
  --cross-review-packet-only
                            Inline packet content into reviewer prompts and do
                            not grant file-read tools. Default for gated mode.
  --cross-review-hooks <off|ask|auto>
                            Project-scoped host-hook policy. Default: off. ask
                            pauses eligible SteadySpec turns for a mode choice;
                            auto routes explicitly activated turns to the
                            opposite peer CLI; hooks never run long model tasks.
  --closure <off|manual|auto>
                            Write .steadyspec/closure.json for the optional v0.6
                            verification closure lane. The generated config is
                            a review template and never infers proof commands.
  --help                    Show this help.

To remove SteadySpec, see QUICKSTART.md "Uninstall" section. There is no
project-level uninstall command — removal is by manual checklist + npm uninstall -g.
`);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8").replace(/^﻿/, ""));
}

function rewriteInstalledText(text, relativeFile = "") {
  const inReferences = relativeFile.startsWith("references/");
  const phasePath = inReferences ? "phases.md" : "references/phases.md";
  const shared = `${inReferences ? "../../../../" : "../../../"}.steadyspec/reference`;
  if (relativeFile === "references/METHOD.md") {
    text = text.replace(/\]\((PRODUCT\.md|protocol\/ASSURANCE_PROTOCOL\.md)\)/g, `](${shared}/$1)`);
  }
  return text
    .replace(/\.\.\/\.\.\/\.\.\/ARTIFACT_CONTRACT\.md/g, `${shared}/ARTIFACT_CONTRACT.md`)
    .replace(/\.\.\/\.\.\/ARTIFACT_CONTRACT\.md/g, `${shared}/ARTIFACT_CONTRACT.md`)
    .replace(/\.\.\/\.\.\/\.\.\/METHOD\.md/g, "references/METHOD.md")
    .replace(/\.\.\/\.\.\/METHOD\.md/g, "references/METHOD.md")
    .replace(/\.\.\/\.\.\/adoption\/steadyspec-adopt/g, "../steadyspec-adopt")
    .replace(/\.\.\/\.\.\/router\/steadyspec-workflow/g, "../steadyspec-workflow")
    .replace(/\.\.\/\.\.\/phases\.md/g, phasePath)
    .replace(/\badoption\/steadyspec-adopt\b/g, "steadyspec-adopt")
    .replace(/\brouter\/steadyspec-workflow\b/g, "steadyspec-workflow");
}

function copyDir(src, dest, base = src) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath, base);
    } else if (entry.isFile()) {
      if (/\.(md|txt|json|yaml|yml)$/i.test(entry.name)) {
        const relativeFile = path.relative(base, srcPath).replace(/\\/g, "/");
        fs.writeFileSync(destPath, rewriteInstalledText(fs.readFileSync(srcPath, "utf8"), relativeFile), "utf8");
      } else {
        fs.copyFileSync(srcPath, destPath);
      }
    }
  }
}

function upsertSnippet(filePath, snippet) {
  const marker = "<!-- steadyspec -->";
  const endMarker = "<!-- /steadyspec -->";
  const existing = fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : "";
  const replacement = `${marker}\n${snippet.trim()}\n${endMarker}`;
  const start = existing.indexOf(marker);
  let next;
  let action;
  if (start < 0) {
    next = `${existing.trimEnd()}\n\n${replacement}\n`;
    action = "added";
  } else {
    if (existing.indexOf(marker, start + marker.length) >= 0) throw new Error(`${filePath} contains multiple SteadySpec instruction blocks`);
    const end = existing.indexOf(endMarker, start + marker.length);
    if (end < 0) throw new Error(`${filePath} contains an unterminated SteadySpec instruction block`);
    next = `${existing.slice(0, start)}${replacement}${existing.slice(end + endMarker.length)}`;
    if (!next.endsWith("\n")) next += "\n";
    action = next === existing ? "unchanged" : "updated";
  }
  if (action === "unchanged") return action;
  fs.writeFileSync(filePath, next, "utf8");
  return action;
}

function runtimePaths(project, runtime) {
  if (runtime === "claude") {
    return {
      skillsDir: path.join(project, ".claude", "skills"),
      commandsDir: path.join(project, ".claude", "commands", "steadyspec"),
      instructionFile: path.join(project, "CLAUDE.md"),
    };
  }
  return {
    skillsDir: path.join(project, ".agents", "skills"),
    commandsDir: null,
    instructionFile: path.join(project, "AGENTS.md"),
  };
}

function detectRuntime(project) {
  const claude = fs.existsSync(path.join(project, ".claude")) || fs.existsSync(path.join(project, "CLAUDE.md"));
  const codex = fs.existsSync(path.join(project, ".agents")) || fs.existsSync(path.join(project, ".codex")) || fs.existsSync(path.join(project, "AGENTS.md"));
  if (claude && codex) return ["claude", "codex"];
  if (claude) return ["claude"];
  if (codex) return ["codex"];
  return [];
}

// docs/changes/ counts as substrate-present only if it has at least one NNN-* subdirectory.
// Empty docs/changes/ does NOT count (avoids treating init's own scaffolding as user content).
function docsChangesIsPopulated(project) {
  const dcPath = path.join(project, "docs", "changes");
  if (!fs.existsSync(dcPath)) return false;
  if (!fs.statSync(dcPath).isDirectory()) return false;
  for (const entry of fs.readdirSync(dcPath, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (/^\d+-/.test(entry.name) || entry.name === "archive") return true;
  }
  return false;
}

function detectSubstrateRaw(project) {
  const detected = [];
  if (fs.existsSync(path.join(project, "openspec")) || fs.existsSync(path.join(project, ".openspec"))) {
    detected.push("openspec");
  }
  if (docsChangesIsPopulated(project)) {
    detected.push("docs");
  }
  if (fs.existsSync(path.join(project, ".github", "ISSUE_TEMPLATE")) || fs.existsSync(path.join(project, ".gitlab", "issue_templates"))) {
    detected.push("issue-tracker");
  }
  return detected;
}

async function resolveSubstrate(project, args) {
  const detected = detectSubstrateRaw(project);

  // --substrate flag bypasses everything; warn if chosen substrate doesn't exist
  if (args.substrate) {
    const targetDir = args.substrate === "openspec" ? "openspec" : "docs/changes";
    const targetPath = path.join(project, ...targetDir.split("/"));
    if (!fs.existsSync(targetPath)) {
      console.warn(`WARN: --substrate ${args.substrate} but ${targetDir}/ does not exist. Will create on first use.`);
    }
    return {
      primary: args.substrate === "openspec" ? "openspec" : "docs",
      detected,
      note: `Substrate forced to ${args.substrate} via --substrate flag.`,
      source: "flag",
    };
  }

  const hasOpenspec = detected.includes("openspec");
  const hasDocs = detected.includes("docs");

  // Conflict: both substrates present + populated. Prompt user.
  if (hasOpenspec && hasDocs) {
    const choice = await promptYesNo(
      "Both `openspec/` and `docs/changes/` substrates detected. Use openspec? [y/n] (n = use docs/changes)",
    );
    return {
      primary: choice ? "openspec" : "docs",
      detected,
      note: `Substrate chosen interactively: ${choice ? "openspec" : "docs/changes"}.`,
      source: "prompt",
    };
  }

  if (hasOpenspec) {
    return {
      primary: "openspec",
      detected,
      note: "openspec substrate detected; SteadySpec will write change records under openspec/changes/.",
      source: "auto",
    };
  }
  if (hasDocs) {
    return {
      primary: "docs",
      detected,
      note: "docs/changes/ substrate detected; SteadySpec will write change records there.",
      source: "auto",
    };
  }
  if (detected.includes("issue-tracker")) {
    // Issue trackers remain experimental and fall back to docs.
    return {
      primary: "docs",
      detected,
      note: "Issue-tracker detected but not used as primary substrate in v0.4-alpha. Will create docs/changes/ as fallback.",
      source: "auto-fallback",
    };
  }
  return {
    primary: "docs",
    detected: [],
    note: "No existing substrate detected. Will create docs/changes/ on first use.",
    source: "auto-default",
  };
}

function promptYesNo(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(`${question} `, (answer) => {
      rl.close();
      const a = (answer || "").trim().toLowerCase();
      resolve(a === "y" || a === "yes");
    });
  });
}

function substrateStatePath(project) {
  return path.join(project, ".steadyspec", "substrate.json");
}

function crossReviewStatePath(project) {
  return path.join(project, ".steadyspec", "cross-review.json");
}

function closureStatePath(project) {
  return path.join(project, ".steadyspec", "closure.json");
}

function ensureSubstrateDir(project, substrate, dryRun) {
  if (substrate.primary === "docs") {
    const dcPath = path.join(project, "docs", "changes");
    if (!fs.existsSync(dcPath)) {
      console.log(`create dir: docs/changes/`);
      if (!dryRun) fs.mkdirSync(dcPath, { recursive: true });
    }
  }
}

function installDocsSubstrateContract(project, root, substrate, dryRun) {
  if (substrate.primary !== "docs") return;
  const source = path.join(root, "en", "substrates", "docs");
  const target = path.join(project, ".steadyspec", "substrates", "docs");
  if (!fs.existsSync(source)) {
    throw new Error(`Missing docs substrate contract source: ${source}`);
  }
  console.log(`install docs contract: en/substrates/docs/ -> .steadyspec/substrates/docs/`);
  if (dryRun) return;
  if (fs.existsSync(target)) fs.rmSync(target, { recursive: true, force: true });
  copyDir(source, target);
}

// One project-local reference bundle supplies the shared normative dependencies.
// Skills retain their METHOD entry; its links point into this bundle.
const SHARED_REFERENCE_FILES = ["METHOD.md", "PRODUCT.md", "ARTIFACT_CONTRACT.md", "SCOPE.md", "EVIDENCE.md", "CHANGELOG.md"];
const SHARED_REFERENCE_DIRS = ["protocol", "docs", "release-evidence"];

function preflightSharedReferences(root) {
  for (const relative of [...SHARED_REFERENCE_FILES, ...SHARED_REFERENCE_DIRS]) {
    if (!fs.existsSync(path.join(root, relative))) throw new Error(`Missing shared reference: ${relative}`);
  }
}

function installSharedReferences(project, root, dryRun) {
  const target = path.join(project, ".steadyspec", "reference");
  console.log("install shared references: .steadyspec/reference/");
  if (dryRun) return;
  fs.mkdirSync(target, { recursive: true });
  for (const relative of [...SHARED_REFERENCE_FILES, ...SHARED_REFERENCE_DIRS]) {
    fs.cpSync(path.join(root, relative), path.join(target, relative), { recursive: true });
  }
}

function skillPlan(source, skillsDir, sourceRel) {
  const runtimeName = path.basename(sourceRel);
  return {
    runtimeName,
    sourceDir: path.join(source, sourceRel),
    targetDir: path.join(skillsDir, runtimeName),
  };
}

function preflight(runtime, project, source, manifest, force) {
  const { skillsDir, commandsDir, instructionFile } = runtimePaths(project, runtime);
  if (runtime === "codex" && !force) {
    const oldRoot = path.join(project, ".codex", "skills");
    if ([...manifest.skills, ...(manifest.flows || [])].some((source) => fs.existsSync(path.join(oldRoot, path.basename(source))))) {
      throw new Error("Existing SteadySpec skills in .codex; use --force to upgrade to .agents/skills");
    }
  }
  const skills = manifest.skills.map((sourceRel) => skillPlan(source, skillsDir, sourceRel));
  const flows = (manifest.flows || []).map((sourceRel) => skillPlan(source, skillsDir, sourceRel));
  for (const skill of [...skills, ...flows]) {
    if (!fs.existsSync(skill.sourceDir)) throw new Error(`Missing source skill: ${skill.sourceDir}`);
    if (fs.existsSync(skill.targetDir) && !force) {
      throw new Error(`${skill.targetDir} exists; pass --force to replace it`);
    }
  }
  return { runtime, skillsDir, commandsDir, instructionFile, skills, flows };
}

function installSkillsAndFlows(plan, root, source, manifest, dryRun) {
  for (const skill of [...plan.skills, ...plan.flows]) {
    console.log(`install: ${path.relative(root, skill.sourceDir).replace(/\\/g, "/")} -> ${path.relative(plan.targetDir || ".", skill.targetDir).replace(/\\/g, "/") || skill.targetDir}`);
    if (dryRun) continue;
    if (fs.existsSync(skill.targetDir)) fs.rmSync(skill.targetDir, { recursive: true, force: true });
    copyDir(skill.sourceDir, skill.targetDir);
    fs.mkdirSync(path.join(skill.targetDir, "references"), { recursive: true });
    fs.writeFileSync(
      path.join(skill.targetDir, "references", "METHOD.md"),
      rewriteInstalledText(fs.readFileSync(path.join(root, "METHOD.md"), "utf8"), "references/METHOD.md"),
      "utf8",
    );
  }

  // entry & router get phases.md
  const entrySkill = manifest.install.entrySkill;
  const routerSkill = manifest.install.routerSkill;
  for (const phaseTarget of [
    path.join(plan.skillsDir, entrySkill, "references", "phases.md"),
    path.join(plan.skillsDir, routerSkill, "references", "phases.md"),
  ]) {
    if (dryRun) continue;
    fs.mkdirSync(path.dirname(phaseTarget), { recursive: true });
    fs.writeFileSync(phaseTarget, rewriteInstalledText(fs.readFileSync(path.join(source, "phases.md"), "utf8"), "references/phases.md"), "utf8");
  }
}

function installClaudeCommands(plan, root, dryRun) {
  if (plan.runtime !== "claude" || !plan.commandsDir) return;
  const commandsSrc = path.join(root, "en", "runtime", "claude", "commands", "steadyspec");
  if (!fs.existsSync(commandsSrc)) {
    console.warn(`WARN: Claude commands source missing: ${commandsSrc}`);
    return;
  }
  console.log(`install commands: en/runtime/claude/commands/steadyspec/ -> ${path.relative(plan.skillsDir.split(path.sep).slice(0, -2).join(path.sep), plan.commandsDir).replace(/\\/g, "/")}`);
  if (dryRun) return;
  if (fs.existsSync(plan.commandsDir)) {
    fs.rmSync(plan.commandsDir, { recursive: true, force: true });
  }
  fs.mkdirSync(plan.commandsDir, { recursive: true });
  for (const entry of fs.readdirSync(commandsSrc, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith(".md")) {
      fs.copyFileSync(path.join(commandsSrc, entry.name), path.join(plan.commandsDir, entry.name));
    }
  }
}

function installClaudeWorkflows(plan, root, manifest, dryRun) {
  if (plan.runtime !== "claude") return;

  const workflowsConfig = manifest.install.workflows;
  if (!workflowsConfig || !workflowsConfig.claude) {
    console.warn("WARN: No workflows config in manifest.install.workflows.claude");
    return;
  }

  const workflowsSrc = path.join(root, "en", workflowsConfig.claude.source);
  if (!fs.existsSync(workflowsSrc)) {
    console.warn(`WARN: Claude workflows source missing: ${workflowsSrc}`);
    return;
  }

  // skillsDir is <project>/.claude/skills; workflows go to <project>/.claude/workflows
  const projectDir = path.dirname(path.dirname(plan.skillsDir));
  const workflowsTarget = path.join(projectDir, workflowsConfig.claude.target);

  // Check if there are any .js files to install
  const jsFiles = fs.readdirSync(workflowsSrc, { withFileTypes: true })
    .filter(e => e.isFile() && e.name.endsWith(".js"));
  if (jsFiles.length === 0) return;

  console.log(`install workflows: en/${workflowsConfig.claude.source}/ -> ${workflowsConfig.claude.target}/`);
  if (dryRun) return;

  fs.mkdirSync(workflowsTarget, { recursive: true });
  for (const entry of jsFiles) {
    const src = path.join(workflowsSrc, entry.name);
    const dest = path.join(workflowsTarget, entry.name);
    fs.copyFileSync(src, dest);
    console.log(`  ${entry.name}`);
  }
}

function installCodexAgents(plan, root, manifest, dryRun) {
  if (plan.runtime !== "codex") return;
  const agentsSrc = path.join(root, "en", "runtime", "codex", "agents");
  if (!fs.existsSync(agentsSrc)) {
    console.warn(`WARN: Codex agents source missing: ${agentsSrc}`);
    return;
  }
  for (const flow of plan.flows) {
    // Source yaml is `<flow-name>.yaml`; install as `<flow-target>/agents/openai.yaml`
    const yamlSrc = path.join(agentsSrc, `${flow.runtimeName}.yaml`);
    if (!fs.existsSync(yamlSrc)) {
      console.warn(`WARN: Codex yaml missing for ${flow.runtimeName}, skipping agent descriptor`);
      continue;
    }
    const agentsDir = path.join(flow.targetDir, "agents");
    const yamlDest = path.join(agentsDir, "openai.yaml");
    console.log(`install agent: en/runtime/codex/agents/${flow.runtimeName}.yaml -> ${path.relative(plan.skillsDir.split(path.sep).slice(0, -2).join(path.sep), yamlDest).replace(/\\/g, "/")}`);
    if (dryRun) continue;
    fs.mkdirSync(agentsDir, { recursive: true });
    fs.copyFileSync(yamlSrc, yamlDest);
  }
}

function removeLegacyEntrypoints(project, plan, manifest, dryRun) {
  if (plan.runtime !== "codex") return;
  const names = [...manifest.skills, ...(manifest.flows || [])].map((source) => path.basename(source));
  if (!dryRun) {
    for (const name of names) {
      if (!fs.existsSync(path.join(plan.skillsDir, name, "SKILL.md"))) {
        throw new Error(`Cannot remove legacy entry before replacement is installed: ${name}`);
      }
    }
  }
  const obsolete = names.map((name) => path.join(project, ".codex", "skills", name));
  for (const verb of ["explore", "propose", "apply", "verify", "archive"]) {
    obsolete.push(path.join(project, ".agents", "skills", `source-command-steadyspec-${verb}`));
  }
  for (const target of obsolete) {
    if (!fs.existsSync(target)) continue;
    console.log(`remove superseded entry: ${path.relative(project, target)}`);
    if (!dryRun) fs.rmSync(target, { recursive: true, force: true });
  }
}

function injectInstructionBlock(plan, project, manifest, substrate, substrateFile, dryRun) {
  const entrySkill = manifest.install.entrySkill;
  const routerSkill = manifest.install.routerSkill;
  const snippet = `
Software work uses SteadySpec ${manifest.version}. Start with
\`${routerSkill}\` in \`${path.relative(project, plan.skillsDir).replace(/\\/g, "/")}\`.
Ordinary work proceeds from the request through implementation and relevant checks.
Lightweight process keeps the same intended usefulness. Inspect the actual use and
next producer's work, choose checks from that task, and repair in-scope mismatches
before delivery. Explain material production or maintenance tradeoffs.
Use a formal change only when requested or needed for a concrete coordination risk.
Existing user authorization carries through implementation, repair, and completion.
Read \`${path.relative(project, substrateFile).replace(/\\/g, "/")}\` for the software
change location. Shared method and artifact contracts are installed in
\`.steadyspec/reference/\`. Game-design discussion and documents remain with GameSpec.
`;

  if (fs.existsSync(plan.instructionFile)) {
    const existingInstructions = fs.readFileSync(plan.instructionFile, "utf8");
    const action = existingInstructions.includes("<!-- steadyspec -->") ? "update the managed SteadySpec block in" : "append SteadySpec instructions to";
    console.log(`notice: will ${action} existing ${path.basename(plan.instructionFile)} (${fs.statSync(plan.instructionFile).size} bytes).`);
  } else {
    console.log(`notice: will create ${path.basename(plan.instructionFile)} with SteadySpec instructions.`);
  }
  if (dryRun) return;
  const action = upsertSnippet(plan.instructionFile, snippet);
  console.log(action === "unchanged" ? `Instructions already current in ${path.basename(plan.instructionFile)}` : `${action === "added" ? "Injected" : "Updated"} instructions: ${path.basename(plan.instructionFile)}`);
}

function writeSubstrateState(substrateFile, substrate, dryRun) {
  console.log(`state: ${substrateFile}`);
  if (dryRun) return;
  fs.mkdirSync(path.dirname(substrateFile), { recursive: true });
  const existing = fs.existsSync(substrateFile) ? readJson(substrateFile) : null;
  const state = {
    schemaVersion: 1,
    primary: substrate.primary,
    detected: substrate.detected,
    note: substrate.note,
    source: substrate.source,
    createdAt: existing?.schemaVersion === 1 && typeof existing.createdAt === "string" ? existing.createdAt : new Date().toISOString(),
  };
  if (substrate.primary === "docs") {
    state.contract = {
      name: "steadyspec-docs",
      version: 3,
      path: ".steadyspec/substrates/docs/contract.json",
      templates: ".steadyspec/substrates/docs/templates",
    };
  }
  const content = `${JSON.stringify(state, null, 2)}\n`;
  if (fs.existsSync(substrateFile) && fs.readFileSync(substrateFile, "utf8") === content) return;
  fs.writeFileSync(substrateFile, content, "utf8");
}

function writeCrossReviewState(project, args) {
  if (!args.crossReview) return;
  const file = crossReviewStatePath(project);
  const reviewer = args.crossReviewReviewer || "claude";
  const passEnv = [...new Set(args.crossReviewPassEnv)];
  const packetOnly = args.crossReviewPacketOnly || args.crossReview === "gated";
  const minSignals = args.crossReviewMinSignals || (args.crossReview === "gated" ? 2 : 1);
  console.log(`cross-review state: ${file}`);
  if (args.dryRun) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const state = {
    schemaVersion: 1,
    mode: args.crossReview,
    reviewer,
    passEnv,
    minSignals,
    packetOnly,
    hooks: {
      mode: args.crossReviewHooks || "off",
      reviewer: "auto",
      activation: "explicit-steadyspec-or-cross-agent-prompt",
      events: ["UserPromptSubmit", "Stop"],
      allowExperimentalDebate: false,
      activationTtlMs: 21600000,
      // Any future hook-launched model process must add an explicit per-turn spend/loop limit.
    },
    riskyPathPatterns: DEFAULT_CROSS_REVIEW_RISKY_PATH_PATTERNS,
    scopeIgnorePatterns: args.crossReview === "gated" ? DEFAULT_GATED_SCOPE_IGNORE_PATTERNS : [],
    boundary: args.crossReview === "advisory"
      ? `Level 2 advisory; emits recommendations only; hooks.mode:auto requires gated mode; no sandbox or automatic moderation.${packetOnly ? " Packet-only reviewer prompts are enabled." : ""}`
      : args.crossReview === "gated"
        ? "Level 3 gated; --gate can block flow claims until review is moderated; an activated hooks.mode:auto turn routes the primary host to the opposite peer CLI, but hooks never launch long reviewer processes; packet-only reviewer prompts are enabled by default; no automatic moderation."
        : `Level 1 manual; advisory context restrictions; no sandbox or automatic gate.${packetOnly ? " Packet-only reviewer prompts are enabled." : ""}`,
    createdAt: new Date().toISOString(),
  };
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}

function writeClosureState(project, args) {
  if (!args.closure) return;
  const file = closureStatePath(project);
  console.log(`closure state: ${file}`);
  if (args.dryRun) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const state = {
    schemaVersion: 1,
    mode: args.closure,
    acceptanceProfile: "acceptance-profile.json",
    limits: {
      wallClockMs: 3600000,
      maxAutoFiles: 3,
    },
    proofPolicies: {},
    generatedTemplate: true,
    reviewRequired: args.closure !== "off",
    boundary: "Windows single-user; proof commands remain operator-controlled; closure verdict is not human acceptance.",
  };
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}

function writeCrossReviewGitignore(project, args) {
  const file = path.join(project, ".gitignore");
  console.log(`steadyspec runtime gitignore: ${file}`);
  if (args.dryRun) return;
  const marker = "# SteadySpec local runtime artifacts";
  const patterns = [".steadyspec/runtime/"];
  if (args.crossReview && args.crossReview !== "off") patterns.unshift("**/cross-agent/");
  const existing = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  const missing = patterns.filter((pattern) => !existing.includes(pattern));
  if (!missing.length) return;
  const prefix = existing && !existing.endsWith("\n") ? "\n" : "";
  const block = `${prefix}${existing ? "\n" : ""}${marker}\n${missing.join("\n")}\n`;
  fs.appendFileSync(file, block, "utf8");
}

function printQuickStart(project, plans, substrate) {
  console.log("\nInstalled. Continue with the current task using steadyspec-workflow.");
  console.log(`Skills: ${plans.map((plan) => path.relative(project, plan.skillsDir).replace(/\\/g, "/")).join(", ")}`);
  console.log(`Software substrate: ${substrate.primary}`);
}

async function main() {
  if (process.argv[2] === "internal" && process.argv[3] === "human-transaction") {
    const script = path.join(__dirname, "human-decision-transaction.js");
    if (!fs.existsSync(script)) {
      console.error("[steadyspec] internal human-decision transaction support is not installed.");
      process.exitCode = 1;
      return;
    }
    const result = spawnSync(process.execPath, [script, ...process.argv.slice(4)], { cwd: process.cwd(), stdio: "inherit", windowsHide: true });
    if (result.error) throw result.error;
    process.exitCode = result.status === null ? 1 : result.status;
    return;
  }
  if (process.argv[2] === "hooks" || process.argv[2] === "hook-event") {
    const script = path.join(__dirname, "cross-review-hook.js");
    if (!fs.existsSync(script)) {
      console.error("[steadyspec] cross-review-hook.js is not installed; host hook support is unavailable in this build.");
      process.exitCode = 1;
      return;
    }
    const forwarded = process.argv[2] === "hooks" ? process.argv.slice(3) : ["hook-event", ...process.argv.slice(3)];
    const result = spawnSync(process.execPath, [script, ...forwarded], { cwd: process.cwd(), stdio: "inherit", windowsHide: true });
    if (result.error) throw result.error;
    process.exitCode = result.status === null ? 1 : result.status;
    return;
  }
  if (process.argv[2] === "cross-review") {
    const script = path.join(__dirname, "cross-review.js");
    if (!fs.existsSync(script)) {
      console.error("[steadyspec] cross-review runner is not installed. Expected: " + script);
      console.error("[steadyspec] Reinstall or update SteadySpec before using `steadyspec cross-review`.");
      process.exitCode = 1;
      return;
    }
    const result = spawnSync(process.execPath, [script, ...process.argv.slice(3)], {
      cwd: process.cwd(),
      stdio: "inherit",
      windowsHide: true,
    });
    if (result.error) throw result.error;
    process.exitCode = result.status === null ? 1 : result.status;
    return;
  }
  if (process.argv[2] === "assurance") {
    const script = path.join(__dirname, "assurance.js");
    if (!fs.existsSync(script)) {
      console.error("[steadyspec] assurance reference process is not installed. Expected: " + script);
      process.exitCode = 1;
      return;
    }
    const result = spawnSync(process.execPath, [script, ...process.argv.slice(3)], { cwd: process.cwd(), stdio: "inherit", windowsHide: true });
    if (result.error) throw result.error;
    process.exitCode = result.status === null ? 1 : result.status;
    return;
  }
  if (process.argv[2] === "closure") {
    const script = path.join(__dirname, "closure.js");
    if (!fs.existsSync(script)) {
      console.error("[steadyspec] closure support is not installed. Expected: " + script);
      console.error("[steadyspec] Reinstall or update SteadySpec before using `steadyspec closure`.");
      process.exitCode = 1;
      return;
    }
    const result = spawnSync(process.execPath, [script, ...process.argv.slice(3)], { cwd: process.cwd(), stdio: "inherit", windowsHide: true });
    if (result.error) throw result.error;
    process.exitCode = result.status === null ? 1 : result.status;
    return;
  }
  if (process.argv[2] === "grounding") {
    const script = path.join(__dirname, "grounding.js");
    if (!fs.existsSync(script)) {
      console.error("[steadyspec] grounding support is not installed. Expected: " + script);
      console.error("[steadyspec] Reinstall or update SteadySpec before using `steadyspec grounding`.");
      process.exitCode = 1;
      return;
    }
    const result = spawnSync(process.execPath, [script, ...process.argv.slice(3)], { cwd: process.cwd(), stdio: "inherit", windowsHide: true });
    if (result.error) throw result.error;
    process.exitCode = result.status === null ? 1 : result.status;
    return;
  }
  if (process.argv[2] === "candidate") {
    const script = path.join(__dirname, "candidate.js");
    if (!fs.existsSync(script)) {
      console.error("[steadyspec] candidate recovery support is not installed. Expected: " + script);
      console.error("[steadyspec] Reinstall or update SteadySpec before using `steadyspec candidate`.");
      process.exitCode = 1;
      return;
    }
    const result = spawnSync(process.execPath, [script, ...process.argv.slice(3)], { cwd: process.cwd(), stdio: "inherit", windowsHide: true });
    if (result.error) throw result.error;
    process.exitCode = result.status === null ? 1 : result.status;
    return;
  }
  if (process.argv[2] === "delegation-check") {
    const allowed = new Set(["delegation-check", "--change", "--phase", "--json"]);
    for (let index = 2; index < process.argv.length; index += 1) {
      const value = process.argv[index];
      if (!allowed.has(value) && process.argv[index - 1] !== "--change" && process.argv[index - 1] !== "--phase") throw new Error(`Unknown delegation-check argument: ${value}`);
    }
    const changeIndex = process.argv.indexOf("--change");
    const phaseIndex = process.argv.indexOf("--phase");
    process.exitCode = runDelegationCheckCommand({
      target: changeIndex === -1 ? "" : process.argv[changeIndex + 1],
      phase: phaseIndex === -1 ? "apply" : process.argv[phaseIndex + 1],
      json: process.argv.includes("--json"),
      project: process.cwd(),
    });
    return;
  }

  if (process.argv[2] === "delegation-path-check") {
    const allowed = new Set(["delegation-path-check", "--change-id", "--substrate", "--change-base", "--change-root", "--json"]);
    const valued = new Set(["--change-id", "--substrate", "--change-base", "--change-root"]);
    for (let index = 2; index < process.argv.length; index += 1) {
      const value = process.argv[index];
      if (!allowed.has(value) && !valued.has(process.argv[index - 1])) throw new Error(`Unknown delegation-path-check argument: ${value}`);
    }
    const valueAfter = (flag) => {
      const index = process.argv.indexOf(flag);
      return index === -1 ? "" : process.argv[index + 1];
    };
    process.exitCode = runDelegationPathCheckCommand({
      changeId: valueAfter("--change-id"),
      substrate: valueAfter("--substrate"),
      changeBase: valueAfter("--change-base"),
      changeRoot: valueAfter("--change-root"),
      json: process.argv.includes("--json"),
      project: process.cwd(),
    });
    return;
  }

  const args = parseArgs(process.argv);
  const root = path.resolve(__dirname, "..");
  const manifest = readJson(path.join(root, "manifest.json"));
  const project = path.resolve(args.project);

  if (args.command === "check") {
    if (args.substrate && args.substrate !== "docs") {
      throw new Error("steadyspec check currently supports --substrate docs only");
    }
    process.exitCode = runDocsCheckCommand({
      target: args.checkTarget,
      phase: args.phase || "proposal",
      json: args.json,
      project,
    });
    return;
  }

  const source = path.join(root, "en");

  if (!fs.existsSync(source)) throw new Error(`Missing language tree: ${source}`);

  const runtimes = args.runtime ? [args.runtime] : detectRuntime(project);
  if (!runtimes.length) {
    throw new Error("Could not detect runtime. Pass --runtime claude or --runtime codex.");
  }

  const substrate = await resolveSubstrate(project, args);
  const substrateFile = substrateStatePath(project);

  console.log(`runtime: ${runtimes.join(", ")}`);
  console.log(`substrate: ${substrate.note}`);

  const plans = runtimes.map((runtime) => preflight(runtime, project, source, manifest, args.force));
  preflightSharedReferences(root);

  installSharedReferences(project, root, args.dryRun);
  ensureSubstrateDir(project, substrate, args.dryRun);
  installDocsSubstrateContract(project, root, substrate, args.dryRun);

  for (const plan of plans) {
    console.log("");
    console.log(`--- ${plan.runtime} install ---`);
    installSkillsAndFlows(plan, root, source, manifest, args.dryRun);
    installClaudeCommands(plan, root, args.dryRun);
    installClaudeWorkflows(plan, root, manifest, args.dryRun);
    installCodexAgents(plan, root, manifest, args.dryRun);
    injectInstructionBlock(plan, project, manifest, substrate, substrateFile, args.dryRun);
    if (args.force) removeLegacyEntrypoints(project, plan, manifest, args.dryRun);
  }

  writeSubstrateState(substrateFile, substrate, args.dryRun);
  writeCrossReviewState(project, args);
  writeClosureState(project, args);
  writeCrossReviewGitignore(project, args);

  if (!args.dryRun) {
    printQuickStart(project, plans, substrate);
  }
}

main().catch((error) => {
  console.error(`ERROR: ${error.message}`);
  process.exit(1);
});
