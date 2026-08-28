"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function fingerprint(value) {
  return `sha256:${sha256(Buffer.from(canonicalJson(value), "utf8"))}`;
}

function containedPath(projectRoot, raw) {
  const root = fs.realpathSync(path.resolve(projectRoot));
  const portable = String(raw || "").replace(/\\/g, "/").trim();
  if (!portable || path.isAbsolute(portable) || /^[A-Za-z]:/.test(portable)
      || portable.split("/").some((segment) => !segment || segment === "." || segment === "..")) {
    throw new Error(`candidate recovery path is not contained: ${raw}`);
  }
  if (portable === ".git" || portable.startsWith(".git/") || portable === ".steadyspec" || portable.startsWith(".steadyspec/")) {
    throw new Error(`candidate recovery cannot bind control-plane path: ${portable}`);
  }
  const absolute = path.resolve(root, ...portable.split("/"));
  const relation = path.relative(root, absolute);
  if (!relation || relation === ".." || relation.startsWith(`..${path.sep}`) || path.isAbsolute(relation)) {
    throw new Error(`candidate recovery path escapes repository: ${portable}`);
  }
  let ancestor = absolute;
  while (!fs.existsSync(ancestor)) {
    const parent = path.dirname(ancestor);
    if (parent === ancestor) break;
    ancestor = parent;
  }
  if (!fs.existsSync(ancestor)) throw new Error(`candidate recovery path has no existing ancestor: ${portable}`);
  const actualAncestor = fs.realpathSync(ancestor);
  const actualRelation = path.relative(root, actualAncestor);
  if (actualRelation === ".." || actualRelation.startsWith(`..${path.sep}`) || path.isAbsolute(actualRelation)) {
    throw new Error(`candidate recovery path resolves outside repository: ${portable}`);
  }
  return { root, portable, absolute };
}

function recoveryRoot(projectRoot) {
  const root = path.resolve(projectRoot, ".steadyspec", "runtime", "candidate-recovery");
  fs.mkdirSync(path.join(root, "snapshots"), { recursive: true });
  fs.mkdirSync(path.join(root, "active"), { recursive: true });
  return fs.realpathSync(root);
}

function inside(root, candidate) {
  const relation = path.relative(root, candidate);
  return Boolean(relation) && relation !== ".." && !relation.startsWith(`..${path.sep}`) && !path.isAbsolute(relation);
}

function snapshotDirectory(projectRoot, candidateId) {
  if (!/^[a-f0-9]{32}$/.test(candidateId || "")) throw new Error("candidate recovery ID is invalid");
  const root = recoveryRoot(projectRoot);
  const directory = path.resolve(root, "snapshots", candidateId);
  if (!inside(root, directory)) throw new Error("candidate recovery directory escapes runtime root");
  return directory;
}

function observeIndex(projectRoot, paths) {
  const result = spawnSync("git", ["-C", projectRoot, "diff", "--cached", "--raw", "--no-abbrev", "-z", "--", ...paths], {
    encoding: null,
    windowsHide: true,
  });
  if (result.status !== 0) return null;
  return `sha256:${sha256(result.stdout || Buffer.alloc(0))}`;
}

function observePath(projectRoot, relative) {
  const { absolute, portable } = containedPath(projectRoot, relative);
  if (!fs.existsSync(absolute)) return { path: portable, kind: "missing" };
  const stat = fs.lstatSync(absolute);
  if (stat.isSymbolicLink()) {
    const target = fs.readlinkSync(absolute);
    return { path: portable, kind: "symlink", target, sha256: `sha256:${sha256(Buffer.from(target, "utf8"))}` };
  }
  if (stat.isFile()) {
    const bytes = fs.readFileSync(absolute);
    return { path: portable, kind: "file", sha256: `sha256:${sha256(bytes)}`, bytes: bytes.length, mode: stat.mode & 0o777 };
  }
  return { path: portable, kind: stat.isDirectory() ? "directory" : "unsupported" };
}

function observeEntries(projectRoot, entries) {
  const paths = entries.map((entry) => entry.path);
  const value = {
    schemaVersion: 1,
    indexFingerprint: observeIndex(projectRoot, paths),
    paths: paths.map((relative) => observePath(projectRoot, relative)),
  };
  return { ...value, fingerprint: fingerprint(value) };
}

function observeCandidatePaths(projectRoot, snapshot) {
  validateSnapshot(snapshot);
  return observeEntries(projectRoot, snapshot.entries);
}

function snapshotPayload(snapshot) {
  const { snapshotFingerprint, ...payload } = snapshot;
  return payload;
}

function validateSnapshot(snapshot) {
  if (!snapshot || snapshot.schemaVersion !== 1 || !/^[a-f0-9]{32}$/.test(snapshot.candidateId || "")
      || !Array.isArray(snapshot.entries) || !snapshot.baselineObservation) {
    throw new Error("candidate recovery snapshot is invalid");
  }
  if (snapshot.snapshotFingerprint !== fingerprint(snapshotPayload(snapshot))) throw new Error("candidate recovery snapshot fingerprint is invalid");
}

function captureCandidateBaseline(projectRoot, identity, rawPaths) {
  const paths = [...new Set((rawPaths || []).map((raw) => containedPath(projectRoot, raw).portable))].sort();
  if (paths.length === 0) throw new Error("candidate recovery requires at least one exact edit path");
  const candidateId = crypto.randomBytes(16).toString("hex");
  const directory = snapshotDirectory(projectRoot, candidateId);
  const blobs = path.join(directory, "blobs");
  fs.mkdirSync(blobs, { recursive: true });
  try {
    const entries = [];
    for (const relative of paths) {
      const observed = observePath(projectRoot, relative);
      if (!new Set(["file", "missing"]).has(observed.kind)) throw new Error(`candidate recovery supports only regular files or missing paths: ${relative} is ${observed.kind}`);
      if (observed.kind === "missing") {
        entries.push(observed);
        continue;
      }
      const source = containedPath(projectRoot, relative).absolute;
      const blobName = `${observed.sha256.slice("sha256:".length)}.blob`;
      const blob = path.join(blobs, blobName);
      if (!fs.existsSync(blob)) fs.copyFileSync(source, blob, fs.constants.COPYFILE_EXCL);
      if (`sha256:${sha256(fs.readFileSync(blob))}` !== observed.sha256) throw new Error(`candidate recovery blob readback failed: ${relative}`);
      entries.push({ ...observed, blob: `blobs/${blobName}` });
    }
    const draft = { schemaVersion: 1, candidateId, identity, entries, baselineObservation: null, createdAt: new Date().toISOString() };
    draft.baselineObservation = observeEntries(projectRoot, entries);
    const snapshot = { ...draft, snapshotFingerprint: "pending" };
    snapshot.snapshotFingerprint = fingerprint(snapshotPayload(snapshot));
    validateSnapshot(snapshot);
    return snapshot;
  } catch (error) {
    if (fs.existsSync(directory)) fs.rmSync(directory, { recursive: true, force: true });
    throw error;
  }
}

function entryMap(observation) {
  return new Map((observation?.paths || []).map((entry) => [entry.path, entry]));
}

function canResumePartialRestore(current, baseline, invalidated) {
  if (current.indexFingerprint !== baseline.indexFingerprint) return false;
  const baselineMap = entryMap(baseline);
  const invalidatedMap = entryMap(invalidated);
  return (current.paths || []).every((entry) => {
    const encoded = canonicalJson(entry);
    return encoded === canonicalJson(baselineMap.get(entry.path)) || encoded === canonicalJson(invalidatedMap.get(entry.path));
  });
}

function restoreCandidateBaseline(projectRoot, snapshot, invalidatedObservation) {
  validateSnapshot(snapshot);
  const baseline = snapshot.baselineObservation;
  const current = observeCandidatePaths(projectRoot, snapshot);
  if (current.fingerprint === baseline.fingerprint) return { ok: true, alreadyRestored: true, restoredPaths: [], observation: current };
  if (!invalidatedObservation || !canResumePartialRestore(current, baseline, invalidatedObservation)) {
    return { ok: false, reason: "candidate-paths-changed-after-invalidation-or-index-changed", observation: current };
  }
  const directory = snapshotDirectory(projectRoot, snapshot.candidateId);
  for (const entry of snapshot.entries) {
    if (entry.kind !== "file") continue;
    const blob = path.resolve(directory, ...entry.blob.split("/"));
    if (!inside(directory, blob) || !fs.existsSync(blob) || `sha256:${sha256(fs.readFileSync(blob))}` !== entry.sha256) {
      return { ok: false, reason: `candidate-recovery-blob-invalid:${entry.path}`, observation: current };
    }
  }
  const restoredPaths = [];
  for (const entry of snapshot.entries) {
    const { absolute } = containedPath(projectRoot, entry.path);
    if (fs.existsSync(absolute) && fs.lstatSync(absolute).isDirectory()) {
      return { ok: false, reason: `candidate-recovery-target-became-directory:${entry.path}`, observation: current };
    }
    if (entry.kind === "missing") {
      if (fs.existsSync(absolute)) fs.unlinkSync(absolute);
      restoredPaths.push(entry.path);
      continue;
    }
    const blob = path.resolve(directory, ...entry.blob.split("/"));
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    const temporary = path.join(path.dirname(absolute), `.steadyspec-restore-${process.pid}-${crypto.randomBytes(4).toString("hex")}.tmp`);
    fs.copyFileSync(blob, temporary);
    if (fs.existsSync(absolute)) fs.unlinkSync(absolute);
    fs.renameSync(temporary, absolute);
    try { fs.chmodSync(absolute, entry.mode); } catch (error) { /* Windows may not expose POSIX mode changes. */ }
    restoredPaths.push(entry.path);
  }
  const after = observeCandidatePaths(projectRoot, snapshot);
  return after.fingerprint === baseline.fingerprint
    ? { ok: true, alreadyRestored: false, restoredPaths, observation: after }
    : { ok: false, reason: "candidate-baseline-readback-mismatch", restoredPaths, observation: after };
}

function cleanupSnapshotBlobs(projectRoot, snapshot) {
  validateSnapshot(snapshot);
  const directory = snapshotDirectory(projectRoot, snapshot.candidateId);
  const blobs = path.join(directory, "blobs");
  if (inside(directory, blobs) && fs.existsSync(blobs)) fs.rmSync(blobs, { recursive: true, force: true });
}

function discardCandidateSnapshot(projectRoot, snapshot) {
  validateSnapshot(snapshot);
  const directory = snapshotDirectory(projectRoot, snapshot.candidateId);
  const root = recoveryRoot(projectRoot);
  if (!inside(root, directory)) throw new Error("candidate snapshot cleanup path is unsafe");
  if (fs.existsSync(directory)) fs.rmSync(directory, { recursive: true, force: true });
}

module.exports = {
  canonicalJson,
  captureCandidateBaseline,
  cleanupSnapshotBlobs,
  discardCandidateSnapshot,
  fingerprint,
  observeCandidatePaths,
  recoveryRoot,
  restoreCandidateBaseline,
  snapshotDirectory,
  validateSnapshot,
};
