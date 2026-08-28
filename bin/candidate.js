#!/usr/bin/env node

"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const {
  canonicalJson,
  captureCandidateBaseline,
  cleanupSnapshotBlobs,
  fingerprint,
  observeCandidatePaths,
  recoveryRoot,
  restoreCandidateBaseline,
  snapshotDirectory,
} = require("./candidate-recovery");
const { workspaceDelta, workspaceObservation } = require("./grounding");

const ACTIONS = new Set(["start", "status", "invalidate", "restore", "commit", "finalize"]);

function containedChange(projectRoot, raw) {
  const portable = String(raw || "").replace(/\\/g, "/").trim();
  if (!portable || path.isAbsolute(portable) || /^[A-Za-z]:/.test(portable)
      || portable.split("/").some((segment) => !segment || segment === "." || segment === "..")) throw new Error("candidate --change must be repository-relative and contained");
  const root = fs.realpathSync(path.resolve(projectRoot));
  const changeDir = path.resolve(root, ...portable.split("/"));
  const relation = path.relative(root, changeDir);
  if (!relation || relation === ".." || relation.startsWith(`..${path.sep}`) || path.isAbsolute(relation)) throw new Error("candidate change escapes repository");
  if (!fs.existsSync(changeDir) || !fs.statSync(changeDir).isDirectory()) throw new Error(`candidate change directory does not exist: ${portable}`);
  return { root, changeDir, changePath: relation.replace(/\\/g, "/") };
}

function transactionKey(changePath, sliceId) {
  return crypto.createHash("sha256").update(`${changePath}\0${sliceId}`).digest("hex").slice(0, 32);
}

function pointerPath(projectRoot, changePath, sliceId) {
  return path.join(recoveryRoot(projectRoot), "active", `${transactionKey(changePath, sliceId)}.json`);
}

function transactionPath(projectRoot, candidateId) {
  return path.join(snapshotDirectory(projectRoot, candidateId), "transaction.json");
}

function transactionPayload(transaction) {
  const { transactionFingerprint, ...payload } = transaction;
  return payload;
}

function writeJsonAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = path.join(path.dirname(file), `.${path.basename(file)}-${process.pid}-${crypto.randomBytes(4).toString("hex")}.tmp`);
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  fs.renameSync(temporary, file);
}

function writeTransaction(projectRoot, transaction) {
  transaction.updatedAt = new Date().toISOString();
  transaction.transactionFingerprint = fingerprint(transactionPayload(transaction));
  writeJsonAtomic(transactionPath(projectRoot, transaction.candidateId), transaction);
}

function loadTransaction(projectRoot, changePath, sliceId) {
  const pointer = pointerPath(projectRoot, changePath, sliceId);
  if (!fs.existsSync(pointer)) return null;
  const reference = JSON.parse(fs.readFileSync(pointer, "utf8"));
  if (!/^[a-f0-9]{32}$/.test(reference.candidateId || "") || reference.changePath !== changePath || reference.sliceId !== sliceId) throw new Error("candidate recovery pointer is invalid");
  const file = transactionPath(projectRoot, reference.candidateId);
  if (!fs.existsSync(file)) throw new Error("candidate recovery pointer has no transaction");
  const transaction = JSON.parse(fs.readFileSync(file, "utf8"));
  if (transaction.transactionFingerprint !== fingerprint(transactionPayload(transaction))) throw new Error("candidate transaction fingerprint is invalid");
  if (transaction.candidateId !== reference.candidateId || transaction.changePath !== changePath || transaction.sliceId !== sliceId) throw new Error("candidate transaction identity mismatch");
  return transaction;
}

function removeFinalized(projectRoot, changePath, sliceId, transaction) {
  if (!transaction || transaction.status !== "restored") return;
  const directory = snapshotDirectory(projectRoot, transaction.candidateId);
  const root = recoveryRoot(projectRoot);
  const relation = path.relative(root, directory);
  if (!relation || relation === ".." || relation.startsWith(`..${path.sep}`) || path.isAbsolute(relation)) throw new Error("candidate cleanup path is unsafe");
  fs.rmSync(directory, { recursive: true, force: true });
  const pointer = pointerPath(projectRoot, changePath, sliceId);
  if (fs.existsSync(pointer)) fs.unlinkSync(pointer);
}

function reportBase(transaction) {
  return {
    schemaVersion: 1,
    candidateId: transaction.candidateId,
    changePath: transaction.changePath,
    sliceId: transaction.sliceId,
    status: transaction.status,
    attentionRequired: transaction.attentionRequired === true,
    recoveryOwner: transaction.attentionRequired === true ? "human-or-forensics" : "agent",
    paths: transaction.snapshot?.entries?.map((entry) => entry.path) || [],
  };
}

function startCandidate(context, paths) {
  const prior = loadTransaction(context.root, context.changePath, context.sliceId);
  if (prior && prior.status !== "restored") {
    const action = prior.status === "active" ? "invalidate" : prior.status === "invalidated" ? "restore" : "resume-or-finalize";
    return { ok: false, ...reportBase(prior), action, errors: [`existing ${prior.status} candidate must be closed before another candidate starts`] };
  }
  removeFinalized(context.root, context.changePath, context.sliceId, prior);
  const portablePaths = paths.map((raw) => String(raw || "").replace(/\\/g, "/").trim());
  if (portablePaths.some((candidatePath) => candidatePath === context.changePath || candidatePath.startsWith(`${context.changePath}/`))) {
    throw new Error("candidate recovery paths cannot include the active change control plane");
  }
  const snapshot = captureCandidateBaseline(context.root, { changePath: context.changePath, sliceId: context.sliceId }, paths);
  const now = new Date().toISOString();
  const transaction = {
    schemaVersion: 1,
    candidateId: snapshot.candidateId,
    changePath: context.changePath,
    sliceId: context.sliceId,
    status: "active",
    snapshot,
    startWorkspace: workspaceObservation(context.root, context.changeDir),
    invalidatedWorkspace: null,
    invalidatedObservation: null,
    deltas: [],
    unsafeDeltas: [],
    reason: null,
    attentionRequired: false,
    createdAt: now,
    updatedAt: now,
    transactionFingerprint: "pending",
  };
  writeTransaction(context.root, transaction);
  writeJsonAtomic(pointerPath(context.root, context.changePath, context.sliceId), { candidateId: transaction.candidateId, changePath: context.changePath, sliceId: context.sliceId });
  return { ok: true, ...reportBase(transaction), action: "implement", paths: snapshot.entries.map((entry) => entry.path), baselineFingerprint: snapshot.baselineObservation.fingerprint };
}

function invalidateCandidate(context, reason) {
  const transaction = loadTransaction(context.root, context.changePath, context.sliceId);
  if (!transaction) throw new Error("candidate transaction does not exist");
  if (transaction.status === "invalidated") return { ok: true, ...reportBase(transaction), action: transaction.attentionRequired ? "inspect-unsafe-recovery" : "restore", alreadyInvalidated: true, unsafeDeltas: transaction.unsafeDeltas };
  if (!new Set(["active", "committed"]).has(transaction.status)) throw new Error(`candidate invalidate requires active or committed state; current ${transaction.status}`);
  const currentWorkspace = workspaceObservation(context.root, context.changeDir);
  const deltas = workspaceDelta(transaction.startWorkspace, currentWorkspace);
  const allowed = new Set(transaction.snapshot.entries.map((entry) => entry.path));
  const invalidatedObservation = observeCandidatePaths(context.root, transaction.snapshot);
  const unsafeDeltas = deltas.filter((delta) => delta.path === "@git-commit" || !allowed.has(delta.path));
  if (invalidatedObservation.indexFingerprint !== transaction.snapshot.baselineObservation.indexFingerprint) unsafeDeltas.push({ path: "@git-index", kind: "index" });
  transaction.status = "invalidated";
  transaction.invalidatedWorkspace = currentWorkspace;
  transaction.invalidatedObservation = invalidatedObservation;
  transaction.deltas = deltas;
  transaction.unsafeDeltas = unsafeDeltas;
  transaction.reason = String(reason || "").trim();
  transaction.attentionRequired = unsafeDeltas.length > 0;
  writeTransaction(context.root, transaction);
  return { ok: true, ...reportBase(transaction), action: unsafeDeltas.length ? "inspect-unsafe-recovery" : "restore", deltas, unsafeDeltas };
}

function restoreCandidate(context) {
  const transaction = loadTransaction(context.root, context.changePath, context.sliceId);
  if (!transaction) throw new Error("candidate transaction does not exist");
  if (transaction.status === "restored") return { ok: true, ...reportBase(transaction), action: "start-fresh-candidate", alreadyRestored: true };
  if (transaction.status !== "invalidated") throw new Error(`candidate restore requires invalidated state; current ${transaction.status}`);
  if (transaction.unsafeDeltas.length > 0) return { ok: false, ...reportBase(transaction), action: "inspect-unsafe-recovery", errors: ["candidate changed paths or Git index outside its declared recovery boundary"], unsafeDeltas: transaction.unsafeDeltas };
  const currentWorkspace = workspaceObservation(context.root, context.changeDir);
  const baselineFingerprint = fingerprint(transaction.startWorkspace);
  const allowed = new Set(transaction.snapshot.entries.map((entry) => entry.path));
  const postInvalidationDeltas = workspaceDelta(transaction.invalidatedWorkspace, currentWorkspace);
  const unsafePostInvalidationDeltas = postInvalidationDeltas.filter((delta) => delta.path === "@git-commit" || !allowed.has(delta.path));
  if (unsafePostInvalidationDeltas.length > 0) {
    transaction.attentionRequired = true;
    writeTransaction(context.root, transaction);
    return { ok: false, ...reportBase(transaction), action: "inspect-post-invalidation-drift", errors: ["workspace changed outside the candidate boundary after invalidation; automatic restore would overwrite unbound bytes"], unsafeDeltas: unsafePostInvalidationDeltas };
  }
  const restored = restoreCandidateBaseline(context.root, transaction.snapshot, transaction.invalidatedObservation);
  if (!restored.ok) {
    transaction.attentionRequired = true;
    writeTransaction(context.root, transaction);
    return { ok: false, ...reportBase(transaction), action: "inspect-unsafe-recovery", errors: [restored.reason] };
  }
  const afterWorkspace = workspaceObservation(context.root, context.changeDir);
  if (fingerprint(afterWorkspace) !== baselineFingerprint) {
    transaction.attentionRequired = true;
    writeTransaction(context.root, transaction);
    return { ok: false, ...reportBase(transaction), action: "inspect-baseline-mismatch", errors: ["declared files were restored but the whole workspace did not return to the pre-candidate observation"], remainingDeltas: workspaceDelta(transaction.startWorkspace, afterWorkspace) };
  }
  transaction.status = "restored";
  transaction.attentionRequired = false;
  transaction.restoredAt = new Date().toISOString();
  transaction.restoredPaths = restored.restoredPaths;
  writeTransaction(context.root, transaction);
  cleanupSnapshotBlobs(context.root, transaction.snapshot);
  return { ok: true, ...reportBase(transaction), action: "start-fresh-candidate", restoredPaths: restored.restoredPaths, workspaceRestored: true };
}

function commitCandidate(context) {
  const transaction = loadTransaction(context.root, context.changePath, context.sliceId);
  if (!transaction) throw new Error("candidate transaction does not exist");
  if (!new Set(["active", "committed"]).has(transaction.status)) throw new Error(`candidate commit requires active or committed state; current ${transaction.status}`);
  const current = workspaceObservation(context.root, context.changeDir);
  const deltas = workspaceDelta(transaction.startWorkspace, current);
  const allowed = new Set(transaction.snapshot.entries.map((entry) => entry.path));
  const unsafeDeltas = deltas.filter((delta) => delta.path === "@git-commit" || !allowed.has(delta.path));
  const observation = observeCandidatePaths(context.root, transaction.snapshot);
  if (observation.indexFingerprint !== transaction.snapshot.baselineObservation.indexFingerprint) unsafeDeltas.push({ path: "@git-index", kind: "index" });
  if (unsafeDeltas.length > 0) return { ok: false, ...reportBase(transaction), action: "invalidate", errors: ["candidate cannot commit changes outside declared paths or to the Git index"], deltas, unsafeDeltas };
  if (transaction.status === "committed") {
    const workspaceMatches = transaction.committedWorkspace && fingerprint(current) === fingerprint(transaction.committedWorkspace);
    const pathsMatch = transaction.committedObservation && observation.fingerprint === transaction.committedObservation.fingerprint;
    return workspaceMatches && pathsMatch
      ? { ok: true, ...reportBase(transaction), action: "continue", alreadyCommitted: true, deltas }
      : { ok: false, ...reportBase(transaction), action: "invalidate", errors: ["committed candidate changed before downstream reconciliation completed"], deltas };
  }
  transaction.status = "committed";
  transaction.deltas = deltas;
  transaction.committedWorkspace = current;
  transaction.committedObservation = observation;
  transaction.committedAt = new Date().toISOString();
  writeTransaction(context.root, transaction);
  return { ok: true, ...reportBase(transaction), action: "continue", deltas };
}

function finalizeCandidate(context) {
  const transaction = loadTransaction(context.root, context.changePath, context.sliceId);
  if (!transaction) return { ok: true, schemaVersion: 1, status: "absent", attentionRequired: false, recoveryOwner: "agent", action: "continue", alreadyFinalized: true, paths: [] };
  if (transaction.status !== "committed") throw new Error(`candidate finalize requires committed state; current ${transaction.status}`);
  cleanupSnapshotBlobs(context.root, transaction.snapshot);
  const directory = snapshotDirectory(context.root, transaction.candidateId);
  const root = recoveryRoot(context.root);
  const relation = path.relative(root, directory);
  if (!relation || relation === ".." || relation.startsWith(`..${path.sep}`) || path.isAbsolute(relation)) throw new Error("candidate finalize path is unsafe");
  fs.rmSync(directory, { recursive: true, force: true });
  const pointer = pointerPath(context.root, context.changePath, context.sliceId);
  if (fs.existsSync(pointer)) fs.unlinkSync(pointer);
  return { ok: true, ...reportBase(transaction), status: "finalized", action: "continue", finalizedCandidateId: transaction.candidateId };
}

function parseArgs(argv) {
  const action = argv[0];
  if (!ACTIONS.has(action)) throw new Error("candidate action must be start, status, invalidate, restore, commit, or finalize");
  const args = { action, repo: process.cwd(), change: "", slice: "", reason: "", paths: [], json: false };
  for (let index = 1; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--json") { args.json = true; continue; }
    if (!new Set(["--repo", "--change", "--slice", "--reason", "--path"]).has(value)) throw new Error(`Unknown candidate argument: ${value}`);
    const next = argv[index + 1];
    if (!next) throw new Error(`${value} requires a value`);
    if (value === "--repo") args.repo = next;
    else if (value === "--change") args.change = next;
    else if (value === "--slice") args.slice = next;
    else if (value === "--reason") args.reason = next;
    else args.paths.push(next);
    index += 1;
  }
  if (!args.change || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(args.slice)) throw new Error("candidate requires --change <path> and --slice <id>");
  if (action === "start" && args.paths.length === 0) throw new Error("candidate start requires at least one --path");
  if (action === "invalidate" && !args.reason.trim()) throw new Error("candidate invalidate requires --reason");
  return args;
}

function runCandidateCommand(argv = process.argv.slice(2), options = {}) {
  const args = parseArgs(argv);
  const located = containedChange(path.resolve(options.projectRoot || args.repo), args.change);
  const context = { ...located, sliceId: args.slice };
  let report;
  if (args.action === "start") report = startCandidate(context, args.paths);
  else if (args.action === "invalidate") report = invalidateCandidate(context, args.reason);
  else if (args.action === "restore") report = restoreCandidate(context);
  else if (args.action === "commit") report = commitCandidate(context);
  else if (args.action === "finalize") report = finalizeCandidate(context);
  else {
    const transaction = loadTransaction(context.root, context.changePath, context.sliceId);
    report = transaction ? { ok: true, ...reportBase(transaction), action: transaction.status } : { ok: false, schemaVersion: 1, status: "absent", attentionRequired: false, recoveryOwner: "agent", action: "start", errors: ["candidate transaction does not exist"] };
  }
  const output = { ...report, errors: report.errors || [], boundary: "exact declared implementation-path bytes plus workspace observation outside the active change/control directories; no external side-effect rollback or semantic proof" };
  if (args.json) process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
  else process.stdout.write(`${output.ok ? "PASS" : "FAIL"} candidate ${args.action} ${output.status}\n`);
  return output.ok ? 0 : 1;
}

if (require.main === module) {
  try { process.exitCode = runCandidateCommand(); }
  catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 2;
  }
}

module.exports = { runCandidateCommand };
