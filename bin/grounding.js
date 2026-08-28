#!/usr/bin/env node

"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const HASH = /^[a-f0-9]{64}$/;
const FINGERPRINT = /^sha256:[a-f0-9]{64}$/;
const FULL_GOVERNED_WORK_CLASSES = new Set([
  "full-governed-existing-system",
  "full-governed-greenfield",
  "full-governed-non-code",
]);
const LIGHT_WORK_CLASSES = new Set(["level-0", "level-1"]);
const V3_REQUIRED_HEADINGS = [
  "## Grounding Scope",
  "## Repository Evidence",
  "## Commitment Gate",
  "## Dependency Claims",
  "## Human Escalation",
];
const STATE_STATUSES = new Set(["applying", "slice-active", "reconciled", "re-ground-required"]);
const RECONCILIATION_HEADER = [
  "Slice",
  "Changed surface",
  "Planned basis",
  "Owner/dependency delta",
  "Compatibility delta",
  "Parallel truth/path check",
  "Result",
];
const GROUNDING_OUTCOME_FIELDS = [
  "Repository-fact question count",
  "Repository-fact rescue count",
  "Major structural reset count",
  "Outcome evidence",
  "Claim boundary",
];

function record(severity, code, file, message) {
  return { severity, code, file, message };
}

function error(results, code, file, message) {
  results.push(record("error", code, file, message));
}

function warning(results, code, file, message) {
  results.push(record("warning", code, file, message));
}

function hasErrors(results) {
  return results.some((item) => item.severity === "error");
}

function normalizeEol(value) {
  return String(value).replace(/\r\n/g, "\n");
}

function sha256Buffer(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function sha256Text(value) {
  return sha256Buffer(Buffer.from(normalizeEol(value), "utf8"));
}

function sha256File(file) {
  return sha256Buffer(fs.readFileSync(file));
}

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function fingerprint(value) {
  return `sha256:${sha256Buffer(Buffer.from(canonicalJson(value), "utf8"))}`;
}

function stripCode(value) {
  const text = String(value || "").trim();
  if (text.startsWith("`") && text.endsWith("`") && text.length >= 2) return text.slice(1, -1).trim();
  return text;
}

function tableCells(line) {
  if (!/^\s*\|/.test(line)) return [];
  return line.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, "|").trim());
}

function anchorCount(text, heading) {
  return normalizeEol(text).split("\n").filter((line) => line.trim() === heading).length;
}

function sectionText(text, heading) {
  const lines = normalizeEol(text).split("\n");
  const start = lines.findIndex((line) => line.trim() === heading);
  if (start === -1) return "";
  const level = heading.match(/^#+/)[0].length;
  const body = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const next = lines[index].match(/^(#+)\s+/);
    if (next && next[1].length <= level) break;
    body.push(lines[index]);
  }
  return body.join("\n").trim();
}

function parseTable(text, heading, expectedHeader, results, codePrefix) {
  const file = "grounding.md";
  const count = anchorCount(text, heading);
  if (count !== 1) {
    error(results, `${codePrefix}_SECTION_AMBIGUOUS`, file, `${heading} must appear exactly once; observed ${count}.`);
    return [];
  }
  const lines = sectionText(text, heading).split(/\r?\n/).filter((line) => /^\s*\|/.test(line));
  if (lines.length < 3) {
    error(results, `${codePrefix}_TABLE_INCOMPLETE`, file, `${heading} requires a header, separator, and at least one data row.`);
    return [];
  }
  const header = tableCells(lines[0]);
  if (JSON.stringify(header) !== JSON.stringify(expectedHeader)) {
    error(results, `${codePrefix}_HEADER_INVALID`, file, `${heading} header must be: ${expectedHeader.join(" | ")}.`);
  }
  const separator = tableCells(lines[1]);
  if (separator.length !== expectedHeader.length || separator.some((cell) => !/^:?-{3,}:?$/.test(cell))) {
    error(results, `${codePrefix}_SEPARATOR_INVALID`, file, `${heading} has an invalid Markdown table separator.`);
  }
  const rows = [];
  for (let index = 2; index < lines.length; index += 1) {
    const cells = tableCells(lines[index]);
    if (cells.length !== expectedHeader.length) {
      error(results, `${codePrefix}_ROW_INVALID`, file, `${heading} row ${index - 1} has ${cells.length} columns; expected ${expectedHeader.length}.`);
      continue;
    }
    rows.push(Object.fromEntries(expectedHeader.map((name, cellIndex) => [name, cells[cellIndex]])));
  }
  return rows;
}

function parseFieldTable(text, heading, requiredFields, results, codePrefix) {
  const rows = parseTable(text, heading, ["Field", "Value"], results, codePrefix);
  const values = {};
  for (const row of rows) {
    if (Object.prototype.hasOwnProperty.call(values, row.Field)) {
      error(results, `${codePrefix}_FIELD_DUPLICATE`, "grounding.md", `${heading} duplicates field ${row.Field}.`);
      continue;
    }
    values[row.Field] = row.Value;
  }
  for (const field of requiredFields) {
    if (!Object.prototype.hasOwnProperty.call(values, field)) {
      error(results, `${codePrefix}_FIELD_MISSING`, "grounding.md", `${heading} is missing field ${field}.`);
    } else if (!values[field] || /^(?:tbd|todo|unknown|<.*>)$/i.test(values[field].trim())) {
      error(results, `${codePrefix}_FIELD_UNFINISHED`, "grounding.md", `${heading} field ${field} is unfinished.`);
    }
  }
  return values;
}

function observationIds(value) {
  return String(value || "").split(/[\s,]+/).map((item) => item.trim()).filter(Boolean);
}

function validateObservationRefs(value, knownIds, results, code, context, allowNone = false) {
  const ids = observationIds(value);
  if (allowNone && ids.length === 1 && ids[0] === "none") return [];
  if (ids.length === 0) {
    error(results, code, "grounding.md", `${context} must cite at least one observation ID.`);
    return [];
  }
  for (const id of ids) {
    if (!knownIds.has(id)) error(results, code, "grounding.md", `${context} cites unknown observation ${id}.`);
  }
  return ids;
}

function parseLocator(raw) {
  const locator = stripCode(raw);
  const fragment = locator.match(/^(.*)#(literal|symbol)=(.+)$/);
  if (fragment) {
    return { sourcePath: fragment[1], selector: { kind: fragment[2], value: fragment[3] } };
  }
  const lines = locator.match(/^(.*?):(\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*)$/);
  if (lines) return { sourcePath: lines[1], selector: { kind: "lines", value: lines[2] } };
  return { sourcePath: locator, selector: { kind: "file", value: "*" } };
}

function containedRelative(projectRoot, rawPath, results) {
  const portable = String(rawPath || "").replace(/\\/g, "/").trim();
  if (!portable || path.isAbsolute(portable) || /^[A-Za-z]:/.test(portable)
      || portable.split("/").some((segment) => !segment || segment === "." || segment === "..")) {
    error(results, "GROUNDING_SOURCE_PATH_ESCAPE", "grounding.md", `Source path is not a contained repository-relative path: ${rawPath}.`);
    return null;
  }
  const lexical = path.resolve(projectRoot, ...portable.split("/"));
  const lexicalRelation = path.relative(projectRoot, lexical);
  if (!lexicalRelation || lexicalRelation === ".." || lexicalRelation.startsWith(`..${path.sep}`) || path.isAbsolute(lexicalRelation)) {
    error(results, "GROUNDING_SOURCE_PATH_ESCAPE", "grounding.md", `Source path escapes the repository: ${rawPath}.`);
    return null;
  }
  if (!fs.existsSync(lexical) || !fs.statSync(lexical).isFile()) {
    error(results, "GROUNDING_SOURCE_MISSING", "grounding.md", `Source file does not exist: ${portable}.`);
    return null;
  }
  const actual = fs.realpathSync(lexical);
  const actualRelation = path.relative(projectRoot, actual);
  if (!actualRelation || actualRelation === ".." || actualRelation.startsWith(`..${path.sep}`) || path.isAbsolute(actualRelation)) {
    error(results, "GROUNDING_SOURCE_PATH_ESCAPE", "grounding.md", `Source path resolves outside the repository: ${portable}.`);
    return null;
  }
  return { portable, absolute: actual };
}

function containedPlannedRelative(projectRoot, rawPath, results) {
  const portable = String(rawPath || "").replace(/\\/g, "/").trim();
  if (!portable || path.isAbsolute(portable) || /^[A-Za-z]:/.test(portable)
      || portable.split("/").some((segment) => !segment || segment === "." || segment === "..")) {
    error(results, "GROUNDING_PLAN_PATH_ESCAPE", "grounding-slice-plan.json", `Planned path is not repository-relative and contained: ${rawPath}.`);
    return null;
  }
  const lexical = path.resolve(projectRoot, ...portable.split("/"));
  const relation = path.relative(projectRoot, lexical);
  if (!relation || relation === ".." || relation.startsWith(`..${path.sep}`) || path.isAbsolute(relation)) {
    error(results, "GROUNDING_PLAN_PATH_ESCAPE", "grounding-slice-plan.json", `Planned path escapes the repository: ${rawPath}.`);
    return null;
  }
  let existing = lexical;
  while (!fs.existsSync(existing)) {
    const parent = path.dirname(existing);
    if (parent === existing) break;
    existing = parent;
  }
  if (!fs.existsSync(existing)) {
    error(results, "GROUNDING_PLAN_PATH_ESCAPE", "grounding-slice-plan.json", `No contained existing ancestor resolves for planned path: ${rawPath}.`);
    return null;
  }
  const actualAncestor = fs.realpathSync(existing);
  const actualRelation = path.relative(projectRoot, actualAncestor);
  if (actualRelation === ".." || actualRelation.startsWith(`..${path.sep}`) || path.isAbsolute(actualRelation)) {
    error(results, "GROUNDING_PLAN_PATH_ESCAPE", "grounding-slice-plan.json", `Planned path resolves through an ancestor outside the repository: ${rawPath}.`);
    return null;
  }
  if (fs.existsSync(lexical)) {
    const actual = fs.realpathSync(lexical);
    const finalRelation = path.relative(projectRoot, actual);
    if (!finalRelation || finalRelation === ".." || finalRelation.startsWith(`..${path.sep}`) || path.isAbsolute(finalRelation)) {
      error(results, "GROUNDING_PLAN_PATH_ESCAPE", "grounding-slice-plan.json", `Planned path resolves outside the repository: ${rawPath}.`);
      return null;
    }
  }
  return portable;
}

function validateSelector(file, selector, results, observationId) {
  const content = fs.readFileSync(file, "utf8");
  if (selector.kind === "file") return true;
  if (selector.kind === "lines") {
    const lineCount = normalizeEol(content).split("\n").length;
    for (const part of selector.value.split(",")) {
      const [startText, endText = startText] = part.split("-");
      const start = Number(startText);
      const end = Number(endText);
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start || end > lineCount) {
        error(results, "GROUNDING_SOURCE_SELECTOR_MISSING", "grounding.md", `${observationId} line selector ${part} does not resolve in its source.`);
        return false;
      }
    }
    return true;
  }
  const needle = selector.value;
  if (!needle || !content.includes(needle)) {
    error(results, "GROUNDING_SOURCE_SELECTOR_MISSING", "grounding.md", `${observationId} ${selector.kind} selector does not resolve in its source.`);
    return false;
  }
  return true;
}

function parseLegacyGroundingContract(text, options = {}) {
  const projectRoot = fs.realpathSync(path.resolve(options.projectRoot || process.cwd()));
  const marker = text.match(/^groundingContractVersion:\s*(\d+)\s*$/m);
  return {
    groundingContractVersion: marker ? Number(marker[1]) : 1,
    results: [],
    projectRoot,
    scope: {},
    workClass: "",
    groundingStatus: "",
    observations: [],
    unresolvedGroundingCount: 1,
    groundingSha256: `sha256:${sha256Text(text)}`,
  };
}


function parseGroundingContractV3(text, options = {}) {
  const results = [];
  const projectRoot = fs.realpathSync(path.resolve(options.projectRoot || process.cwd()));
  if (!/^schemaVersion:\s*3\s*$/m.test(text) || !/^groundingContractVersion:\s*3\s*$/m.test(text)) {
    error(results, "GROUNDING_SCHEMA_INVALID", "grounding.md", "Grounding Contract v3 requires schemaVersion: 3 and groundingContractVersion: 3.");
  }
  for (const heading of V3_REQUIRED_HEADINGS) {
    const count = anchorCount(text, heading);
    if (count !== 1) error(results, "GROUNDING_SECTION_MISSING", "grounding.md", `${heading} must appear exactly once; observed ${count}.`);
  }

  const scope = parseFieldTable(text, "## Grounding Scope",
    ["Work class", "Affected behavior", "Initial edit surface", "Bounded source scope", "Grounding Status"],
    results, "GROUNDING_SCOPE");
  const workClass = scope["Work class"] || "";
  if (workClass && !FULL_GOVERNED_WORK_CLASSES.has(workClass)) {
    error(results, "GROUNDING_WORK_CLASS_INVALID", "grounding.md", `Unsupported full-governed work class: ${workClass}.`);
  }
  if (scope["Grounding Status"] && scope["Grounding Status"] !== "grounded") {
    error(results, "GROUNDING_STATUS_NOT_READY", "grounding.md", "Machine lock prepare requires Grounding Status: grounded.");
  }

  const evidenceRows = parseTable(text, "## Repository Evidence",
    ["ID", "Claim", "Source locator", "SHA-256", "Observation"], results, "GROUNDING_EVIDENCE");
  const seenIds = new Set();
  const boundObservationIds = new Set();
  const observations = [];
  for (const row of evidenceRows) {
    const id = String(row.ID || "").trim();
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(id) || seenIds.has(id)) {
      error(results, "GROUNDING_OBSERVATION_ID_INVALID", "grounding.md", `Repository Evidence has a missing, invalid, or duplicate ID: ${id || "<empty>"}.`);
      continue;
    }
    seenIds.add(id);
    for (const field of ["Claim", "Observation"]) {
      if (!row[field] || /^(?:tbd|todo|unknown|<.*>)$/i.test(row[field])) {
        error(results, "GROUNDING_EVIDENCE_UNFINISHED", "grounding.md", `${id} requires a concrete ${field.toLowerCase()}.`);
      }
    }
    const declaredSha = stripCode(row["SHA-256"]).replace(/^sha256:/, "").toLowerCase();
    if (!HASH.test(declaredSha)) error(results, "GROUNDING_SOURCE_HASH_INVALID", "grounding.md", `${id} requires a raw SHA-256 digest.`);
    const parsedLocator = parseLocator(row["Source locator"]);
    const contained = containedRelative(projectRoot, parsedLocator.sourcePath, results);
    if (!contained) continue;
    validateSelector(contained.absolute, parsedLocator.selector, results, id);
    const actualSha = sha256File(contained.absolute);
    if (HASH.test(declaredSha) && declaredSha !== actualSha) {
      error(results, "GROUNDING_SOURCE_STALE", "grounding.md", `${id} source digest is stale for ${contained.portable}.`);
    }
    observations.push({
      id,
      claim: row.Claim,
      path: contained.portable,
      selector: parsedLocator.selector,
      sourceSha256: `sha256:${actualSha}`,
      observation: row.Observation,
    });
  }
  const distinctSourcePaths = new Set(observations.map((item) => item.path));
  if (workClass === "full-governed-existing-system" && distinctSourcePaths.size < 2
      && !/^single-file-contained:\s*\S+/i.test(scope["Initial edit surface"] || "")) {
    error(results, "GROUNDING_SCOPE_NAMED_FILE_ONLY", "grounding.md", "Existing-system grounding must cross a source boundary beyond the initial edit surface, or record a concrete single-file-contained exception.");
  }

  const commitment = parseFieldTable(text, "## Commitment Gate",
    ["Candidate responsibility", "Strongest competing responsibility", "Repository probe", "Observation IDs", "Outcome", "Unresolved repository facts", "Decision"],
    results, "GROUNDING_COMMITMENT");
  const commitmentOutcome = String(commitment.Outcome || "").trim().toLowerCase();
  if (commitmentOutcome && !new Set(["retained", "revised", "rejected"]).has(commitmentOutcome)) {
    error(results, "GROUNDING_COMMITMENT_UNRESOLVED", "grounding.md", "Commitment Gate outcome must be retained, revised, or rejected.");
  }
  const candidateResponsibility = String(commitment["Candidate responsibility"] || "").trim();
  const strongestCompetitor = String(commitment["Strongest competing responsibility"] || "").trim();
  if (candidateResponsibility && strongestCompetitor
      && candidateResponsibility.toLowerCase() === strongestCompetitor.toLowerCase()) {
    error(results, "GROUNDING_COMMITMENT_COMPETITOR_INVALID", "grounding.md", "Candidate and strongest competing responsibility must be distinct.");
  }
  const commitmentObservationIds = validateObservationRefs(commitment["Observation IDs"], seenIds, results,
    "GROUNDING_COMMITMENT_OBSERVATION_INVALID", "Commitment Gate");
  for (const id of commitmentObservationIds) boundObservationIds.add(id);
  const unresolvedRepositoryFacts = String(commitment["Unresolved repository facts"] || "").trim();
  if (unresolvedRepositoryFacts.toLowerCase() !== "none") {
    error(results, "GROUNDING_REPOSITORY_FACT_UNRESOLVED", "grounding.md", "Implementation cannot proceed while a repository fact remains unresolved; investigate or report blocked.");
  }
  const commitmentDecision = String(commitment.Decision || "").trim().toLowerCase();
  if (commitmentDecision !== "proceed") {
    error(results, "GROUNDING_COMMITMENT_BLOCKED", "grounding.md", `Commitment Gate decision must be proceed before prepare; observed ${commitmentDecision || "<empty>"}.`);
  }
  const commitmentGate = {
    candidateResponsibility,
    strongestCompetingResponsibility: strongestCompetitor,
    repositoryProbe: commitment["Repository probe"] || "",
    observationIds: commitmentObservationIds,
    outcome: commitmentOutcome,
    unresolvedRepositoryFacts,
    decision: commitmentDecision,
  };

  const dependencyRows = parseTable(text, "## Dependency Claims",
    ["ID", "Consumer", "Provider", "Observation IDs"], results, "GROUNDING_DEPENDENCY");
  if (workClass === "full-governed-existing-system" && dependencyRows.length === 0) {
    error(results, "GROUNDING_DEPENDENCY_MISSING", "grounding.md", "Existing-system grounding requires at least one consequential consumer/provider claim.");
  }
  const dependencyIds = new Set();
  const dependencyClaims = [];
  for (const row of dependencyRows) {
    const id = String(row.ID || "").trim();
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(id) || dependencyIds.has(id)) {
      error(results, "GROUNDING_DEPENDENCY_ID_INVALID", "grounding.md", `Dependency Claims has a missing, invalid, or duplicate ID: ${id || "<empty>"}.`);
      continue;
    }
    dependencyIds.add(id);
    const consumer = String(row.Consumer || "").trim();
    const provider = String(row.Provider || "").trim();
    if (!consumer || !provider || /^(?:tbd|todo|unknown|<.*>)$/i.test(consumer)
        || /^(?:tbd|todo|unknown|<.*>)$/i.test(provider) || consumer.toLowerCase() === provider.toLowerCase()) {
      error(results, "GROUNDING_DEPENDENCY_RELATION_INVALID", "grounding.md", `${id} requires distinct concrete Consumer and Provider values.`);
    }
    const refs = validateObservationRefs(row["Observation IDs"], seenIds, results,
      "GROUNDING_DEPENDENCY_OBSERVATION_INVALID", `dependency ${id}`);
    for (const ref of refs) boundObservationIds.add(ref);
    dependencyClaims.push({ id, consumer, provider, observationIds: refs });
  }

  const escalationRows = parseTable(text, "## Human Escalation",
    ["ID", "Class", "Repository work completed", "Why repository cannot decide", "Decision needed", "Status"],
    results, "GROUNDING_ESCALATION");
  const escalationIds = new Set();
  const humanEscalations = [];
  let humanNeeds = 0;
  const allowedClasses = new Set(["none", "product", "domain", "risk", "authority"]);
  for (const row of escalationRows) {
    const id = String(row.ID || "").trim();
    if (!/^(?:none|[A-Za-z][A-Za-z0-9_-]*)$/.test(id) || escalationIds.has(id)) {
      error(results, "GROUNDING_ESCALATION_ID_INVALID", "grounding.md", `Human Escalation has a missing, invalid, or duplicate ID: ${id || "<empty>"}.`);
      continue;
    }
    escalationIds.add(id);
    const decisionClass = String(row.Class || "").trim().toLowerCase();
    const status = String(row.Status || "").trim().toLowerCase();
    if (!allowedClasses.has(decisionClass)) {
      error(results, "GROUNDING_ESCALATION_CLASS_INVALID", "grounding.md", `${id} class must be none, product, domain, risk, or authority; repository facts remain Agent work.`);
    }
    if (!new Set(["resolved", "needs-human"]).has(status)) {
      error(results, "GROUNDING_ESCALATION_STATUS_INVALID", "grounding.md", `${id} status must be resolved or needs-human.`);
    }
    if (decisionClass === "none") {
      if (id !== "none" || status !== "resolved"
          || String(row["Why repository cannot decide"] || "").trim().toLowerCase() !== "none"
          || String(row["Decision needed"] || "").trim().toLowerCase() !== "none") {
        error(results, "GROUNDING_ESCALATION_NONE_INVALID", "grounding.md", "The no-question sentinel must use ID none, Class none, no decision, and resolved status.");
      }
    } else {
      for (const field of ["Repository work completed", "Why repository cannot decide", "Decision needed"]) {
        if (!row[field] || /^(?:none|tbd|todo|unknown|<.*>)$/i.test(row[field])) {
          error(results, "GROUNDING_ESCALATION_FIELD_UNFINISHED", "grounding.md", `${id} requires a concrete ${field}.`);
        }
      }
    }
    if (status === "needs-human") {
      humanNeeds += 1;
      error(results, "GROUNDING_ESCALATION_NEEDS_HUMAN", "grounding.md", `${id} is a legitimate human-owned decision but blocks implementation until resolved.`);
    }
    humanEscalations.push({
      id,
      class: decisionClass,
      repositoryWorkCompleted: row["Repository work completed"],
      whyRepositoryCannotDecide: row["Why repository cannot decide"],
      decisionNeeded: row["Decision needed"],
      status,
    });
  }

  for (const observation of observations) {
    if (!boundObservationIds.has(observation.id)) {
      warning(results, "GROUNDING_OBSERVATION_UNBOUND", "grounding.md", `${observation.id} is not bound to the commitment or a dependency; source volume is not a readiness signal.`);
    }
  }

  const unresolvedGroundingCount = (commitmentOutcome && !new Set(["retained", "revised", "rejected"]).has(commitmentOutcome) ? 1 : 0)
    + (unresolvedRepositoryFacts.toLowerCase() === "none" ? 0 : 1)
    + (commitmentDecision === "proceed" ? 0 : 1)
    + (workClass === "full-governed-existing-system" && dependencyClaims.length === 0 ? 1 : 0)
    + humanNeeds;
  return {
    groundingContractVersion: 3,
    results,
    projectRoot,
    scope,
    workClass,
    groundingStatus: scope["Grounding Status"] || "",
    observations: observations.sort((left, right) => left.id.localeCompare(right.id)),
    commitmentGate,
    dependencyClaims: dependencyClaims.sort((left, right) => left.id.localeCompare(right.id)),
    humanEscalations: humanEscalations.sort((left, right) => left.id.localeCompare(right.id)),
    compatibility: [],
    novelty: [],
    unresolvedGroundingCount,
    groundingSha256: `sha256:${sha256Text(text)}`,
  };
}

function parseGroundingContract(text, options = {}) {
  if (/^groundingContractVersion:\s*3\s*$/m.test(text)) return parseGroundingContractV3(text, options);
  return parseLegacyGroundingContract(text, options);
}

function validateChangeDir(changeDir, projectRoot, results) {
  const root = fs.realpathSync(path.resolve(projectRoot || process.cwd()));
  const candidate = path.resolve(changeDir);
  if (!fs.existsSync(candidate) || !fs.statSync(candidate).isDirectory()) {
    error(results, "GROUNDING_CHANGE_DIR_MISSING", ".", `Change directory does not exist: ${changeDir}.`);
    return { root, change: null };
  }
  const actual = fs.realpathSync(candidate);
  const relation = path.relative(root, actual);
  if (!relation || relation === ".." || relation.startsWith(`..${path.sep}`) || path.isAbsolute(relation)) {
    error(results, "GROUNDING_CHANGE_PATH_ESCAPE", ".", "Change directory must be contained by the repository root.");
    return { root, change: null };
  }
  return { root, change: actual };
}

function lockPayload(changeDir, parsed) {
  const common = {
    changeId: path.basename(changeDir),
    groundingContractVersion: parsed.groundingContractVersion,
    repositoryRootIdentity: fingerprint({ realpath: parsed.projectRoot.replace(/\\/g, "/") }),
    groundingPath: "grounding.md",
    groundingSha256: parsed.groundingSha256,
    workClass: parsed.workClass,
    affectedBehavior: parsed.scope["Affected behavior"],
    observations: parsed.observations,
    unresolvedGroundingCount: parsed.unresolvedGroundingCount,
  };
  if (parsed.groundingContractVersion === 3) {
    return {
      ...common,
      commitmentGate: parsed.commitmentGate,
      dependencyClaims: parsed.dependencyClaims,
      humanEscalations: parsed.humanEscalations,
    };
  }
  return {
    ...common,
    challenge: parsed.challenge,
    commitmentChallenge: parsed.commitmentChallenge,
    dependencyClaims: parsed.dependencyClaims,
    compatibility: parsed.compatibility,
    novelty: parsed.novelty,
  };
}

function makeLock(changeDir, parsed) {
  const payload = lockPayload(changeDir, parsed);
  return {
    schemaVersion: 1,
    contractVersion: 1,
    recordType: "grounding-lock",
    ...payload,
    groundingFingerprint: fingerprint(payload),
  };
}

function atomicWriteJson(target, value) {
  const temp = path.join(path.dirname(target), `.${path.basename(target)}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`);
  try {
    fs.writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
    fs.renameSync(temp, target);
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
}

function prepareGroundingLock(changeDir, options = {}) {
  const results = [];
  const located = validateChangeDir(changeDir, options.projectRoot || process.cwd(), results);
  if (!located.change) return { ok: false, required: true, results, lock: null, wrote: false };
  const groundingPath = path.join(located.change, "grounding.md");
  if (!fs.existsSync(groundingPath) || !fs.statSync(groundingPath).isFile()) {
    error(results, "GROUNDING_FILE_MISSING", "grounding.md", "Full governed readiness requires grounding.md.");
    return { ok: false, required: true, results, lock: null, wrote: false };
  }
  const grounding = fs.readFileSync(groundingPath, "utf8").replace(/^\uFEFF/, "");
  const parsed = parseGroundingContract(grounding, { projectRoot: located.root });
  results.push(...parsed.results);
  if (parsed.groundingContractVersion !== 3) {
    error(results, "GROUNDING_CONTRACT_VERSION_LEGACY", "grounding.md", "New proposal preparation requires Grounding Contract v3; v2 is read-only compatibility for an already-active apply transaction.");
  }
  if (hasErrors(results)) return { ok: false, required: true, results, lock: null, wrote: false, parsed };
  const lock = makeLock(located.change, parsed);
  atomicWriteJson(path.join(located.change, "grounding-lock.json"), lock);
  return { ok: true, required: true, results, lock, wrote: true, parsed };
}

function parseProposalGrounding(proposal, results) {
  const heading = "## Grounding Readiness";
  const count = anchorCount(proposal, heading);
  if (count !== 1) {
    error(results, "GROUNDING_PROPOSAL_SECTION_MISSING", "proposal.md", `${heading} must appear exactly once; observed ${count}.`);
    return {};
  }
  const rows = parseTable(proposal, heading, ["Field", "Value"], results, "GROUNDING_PROPOSAL");
  const fields = {};
  for (const row of rows) {
    if (Object.prototype.hasOwnProperty.call(fields, row.Field)) error(results, "GROUNDING_PROPOSAL_FIELD_DUPLICATE", "proposal.md", `Grounding Readiness duplicates ${row.Field}.`);
    fields[row.Field] = row.Value;
  }
  for (const field of ["Grounding Contract", "Grounding Status", "Grounding fingerprint", "Work class", "Behavior surface", "Unresolved grounding count"]) {
    if (!Object.prototype.hasOwnProperty.call(fields, field) || !fields[field]) error(results, "GROUNDING_PROPOSAL_FIELD_MISSING", "proposal.md", `Grounding Readiness is missing ${field}.`);
  }
  return fields;
}

function validateLock(lock, expected, results) {
  if (!lock || lock.schemaVersion !== 1 || lock.contractVersion !== 1 || lock.recordType !== "grounding-lock") {
    error(results, "GROUNDING_LOCK_SCHEMA_INVALID", "grounding-lock.json", "grounding-lock.json has an invalid schema identity.");
    return;
  }
  if (canonicalJson(lockPayloadFromRecord(lock)) !== canonicalJson(lockPayloadFromRecord(expected))
      || lock.groundingFingerprint !== expected.groundingFingerprint) {
    error(results, "GROUNDING_LOCK_MISMATCH", "grounding-lock.json", "grounding-lock.json does not match grounding.md and current sources.");
  }
  if (!FINGERPRINT.test(lock.groundingFingerprint || "")) error(results, "GROUNDING_LOCK_FINGERPRINT_INVALID", "grounding-lock.json", "Grounding fingerprint is invalid.");
}

function validateStoredLock(lock, changeDir, projectRoot, grounding, results) {
  if (!lock || lock.schemaVersion !== 1 || lock.contractVersion !== 1 || lock.recordType !== "grounding-lock") {
    error(results, "GROUNDING_LOCK_SCHEMA_INVALID", "grounding-lock.json", "grounding-lock.json has an invalid schema identity.");
    return;
  }
  const payload = lockPayloadFromRecord(lock);
  if (lock.groundingFingerprint !== fingerprint(payload) || !FINGERPRINT.test(lock.groundingFingerprint || "")) {
    error(results, "GROUNDING_LOCK_FINGERPRINT_INVALID", "grounding-lock.json", "Stored grounding lock fingerprint is invalid.");
  }
  if (lock.changeId !== path.basename(changeDir)) {
    error(results, "GROUNDING_LOCK_CHANGE_MISMATCH", "grounding-lock.json", "Stored grounding lock belongs to another change.");
  }
  const expectedRoot = fingerprint({ realpath: projectRoot.replace(/\\/g, "/") });
  if (lock.repositoryRootIdentity !== expectedRoot) {
    error(results, "GROUNDING_LOCK_REPOSITORY_MISMATCH", "grounding-lock.json", "Stored grounding lock belongs to another repository root.");
  }
  const actualGroundingSha = `sha256:${sha256Text(grounding)}`;
  if (lock.groundingSha256 !== actualGroundingSha) {
    error(results, "GROUNDING_LOCK_GROUNDING_STALE", "grounding.md", "grounding.md changed after the stored lock was prepared; prepare a new proposal lock.");
  }
  const legacyV1 = lock.groundingContractVersion === undefined;
  const currentV2 = lock.groundingContractVersion === 2;
  const currentV3 = lock.groundingContractVersion === 3;
  const commonContentValid = Array.isArray(lock.observations) && lock.unresolvedGroundingCount === 0;
  const v2ContentValid = currentV2
    && lock.commitmentChallenge
    && Array.isArray(lock.dependencyClaims)
    && Array.isArray(lock.novelty);
  const v3ContentValid = currentV3
    && lock.commitmentGate
    && lock.commitmentGate.decision === "proceed"
    && String(lock.commitmentGate.unresolvedRepositoryFacts || "").toLowerCase() === "none"
    && Array.isArray(lock.dependencyClaims)
    && Array.isArray(lock.humanEscalations);
  const legacyContentValid = legacyV1 && Array.isArray(lock.novelty);
  if ((!legacyV1 && !currentV2 && !currentV3) || !commonContentValid
      || (legacyV1 && !legacyContentValid) || (currentV2 && !v2ContentValid) || (currentV3 && !v3ContentValid)) {
    error(results, "GROUNDING_LOCK_CONTENT_INVALID", "grounding-lock.json", "Stored grounding lock must be a resolved v3 lock or a resolved legacy lock retained for an already-active apply transaction.");
  }
}

function lockPayloadFromRecord(lock) {
  const payload = {
    changeId: lock?.changeId,
    repositoryRootIdentity: lock?.repositoryRootIdentity,
    groundingPath: lock?.groundingPath,
    groundingSha256: lock?.groundingSha256,
    workClass: lock?.workClass,
    affectedBehavior: lock?.affectedBehavior,
    observations: lock?.observations,
    unresolvedGroundingCount: lock?.unresolvedGroundingCount,
  };
  if (lock?.groundingContractVersion === 3) {
    payload.groundingContractVersion = lock.groundingContractVersion;
    payload.commitmentGate = lock.commitmentGate;
    payload.dependencyClaims = lock.dependencyClaims;
    payload.humanEscalations = lock.humanEscalations;
  } else {
    payload.challenge = lock?.challenge;
    payload.compatibility = lock?.compatibility;
    payload.novelty = lock?.novelty;
  }
  if (lock && Object.prototype.hasOwnProperty.call(lock, "groundingContractVersion") && lock.groundingContractVersion !== 3) {
    payload.groundingContractVersion = lock.groundingContractVersion;
    payload.commitmentChallenge = lock.commitmentChallenge;
    payload.dependencyClaims = lock.dependencyClaims;
  }
  return payload;
}

function stateFingerprintPayload(state) {
  if (state?.schemaVersion === 1) {
    return {
      changeId: state.changeId,
      status: state.status,
      binding: state.binding,
      baseline: state.baseline,
    };
  }
  return {
    changeId: state.changeId,
    status: state.status,
    createdAt: state.createdAt,
    updatedAt: state.updatedAt,
    binding: state.binding,
    baseline: state.baseline,
    continuationBaseline: state.continuationBaseline,
    activeSlice: state.activeSlice,
    reconciliations: state.reconciliations,
    history: state.history,
    blockedReasons: state.blockedReasons,
  };
}

function validateState(state, changeDir, proposal, lock, results) {
  if (!state || state.schemaVersion !== 2 || state.contractVersion !== 1 || state.recordType !== "grounding-state"
      || !STATE_STATUSES.has(state.status)) {
    error(results, "GROUNDING_STATE_SCHEMA_INVALID", "grounding-state.json", "Apply requires a valid schema v2 grounding-state.json checkpoint.");
    return;
  }
  const expectedBinding = {
    proposalSha256: `sha256:${sha256Buffer(Buffer.from(proposal, "utf8"))}`,
    groundingFingerprint: lock.groundingFingerprint,
    groundingLockSha256: `sha256:${sha256File(path.join(changeDir, "grounding-lock.json"))}`,
    groundingSha256: lock.groundingSha256,
  };
  if (canonicalJson(state.binding) !== canonicalJson(expectedBinding)) {
    error(results, "GROUNDING_STATE_BINDING_STALE", "grounding-state.json", "Apply checkpoint does not bind the current proposal and grounding lock.");
  }
  if (state.changeId !== path.basename(changeDir)) {
    error(results, "GROUNDING_STATE_CHANGE_MISMATCH", "grounding-state.json", "Apply checkpoint belongs to another change.");
  }
  if (!state.baseline || !state.continuationBaseline || !Array.isArray(state.reconciliations)
      || !Array.isArray(state.history) || !Array.isArray(state.blockedReasons)) {
    error(results, "GROUNDING_STATE_SCHEMA_INVALID", "grounding-state.json", "Apply checkpoint is missing transaction history or workspace baselines.");
  }
  if (state.status === "slice-active" && !state.activeSlice) {
    error(results, "GROUNDING_STATE_ACTIVE_SLICE_MISSING", "grounding-state.json", "slice-active state requires an active slice binding.");
  }
  if (state.status !== "slice-active" && state.activeSlice !== null) {
    error(results, "GROUNDING_STATE_ACTIVE_SLICE_UNEXPECTED", "grounding-state.json", `${state.status} state cannot retain an active slice binding.`);
  }
  if (state.checkpointFingerprint !== fingerprint(stateFingerprintPayload(state))) {
    error(results, "GROUNDING_STATE_FINGERPRINT_INVALID", "grounding-state.json", "Apply checkpoint fingerprint is invalid.");
  }
}

function checkGroundingArtifacts(changeDir, options = {}) {
  if (LIGHT_WORK_CLASSES.has(options.workClass)) {
    return { ok: true, required: false, phase: options.phase || "proposal", results: [], boundary: "Level 0-1 light path; no full Grounding Contract required" };
  }
  const phase = options.phase || "proposal";
  const results = [];
  const located = validateChangeDir(changeDir, options.projectRoot || process.cwd(), results);
  if (!located.change) return { ok: false, required: true, phase, results };
  const groundingPath = path.join(located.change, "grounding.md");
  if (!fs.existsSync(groundingPath) || !fs.statSync(groundingPath).isFile()) {
    error(results, "GROUNDING_FILE_MISSING", "grounding.md", "Full governed readiness requires grounding.md.");
    return { ok: false, required: true, phase, results, changeDir: located.change };
  }
  const grounding = fs.readFileSync(groundingPath, "utf8").replace(/^\uFEFF/, "");
  let parsed = null;
  if (phase === "proposal") {
    parsed = parseGroundingContract(grounding, { projectRoot: located.root });
    results.push(...parsed.results);
    if (parsed.groundingContractVersion !== 3) {
      error(results, "GROUNDING_CONTRACT_VERSION_LEGACY", "grounding.md", "New proposal readiness requires Grounding Contract v3; v2 is read-only compatibility for an already-active apply transaction.");
    }
  }

  const lockPath = path.join(located.change, "grounding-lock.json");
  let lock = null;
  if (!fs.existsSync(lockPath) || !fs.statSync(lockPath).isFile()) {
    error(results, "GROUNDING_LOCK_MISSING", "grounding-lock.json", "Run `steadyspec grounding prepare --phase proposal` after grounding is complete.");
  } else {
    try {
      lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
      if (phase === "proposal") {
        if (parsed?.groundingContractVersion === 3 && !hasErrors(parsed.results)) {
          validateLock(lock, makeLock(located.change, parsed), results);
        }
      } else {
        validateStoredLock(lock, located.change, located.root, grounding, results);
      }
    } catch (parseError) {
      error(results, "GROUNDING_LOCK_JSON_INVALID", "grounding-lock.json", `Invalid JSON: ${parseError.message}`);
    }
  }

  const proposalPath = path.join(located.change, "proposal.md");
  let proposal = null;
  let proposalGrounding = {};
  if (options.requireReady !== false) {
    if (!fs.existsSync(proposalPath) || !fs.statSync(proposalPath).isFile()) {
      error(results, "GROUNDING_PROPOSAL_MISSING", "proposal.md", "Grounding readiness requires proposal.md.");
    } else {
      proposal = fs.readFileSync(proposalPath, "utf8").replace(/^\uFEFF/, "");
      const proposalSchemaMarker = proposal.match(/^schemaVersion:\s*(\d+)\s*$/m);
      if (proposalSchemaMarker && proposalSchemaMarker[1] !== "2") {
        error(results, "GROUNDING_PROPOSAL_SCHEMA_INVALID", "proposal.md", "A proposal that declares a SteadySpec schema must use schemaVersion: 2; substrate-owned proposals may omit the marker.");
      }
      proposalGrounding = parseProposalGrounding(proposal, results);
      if (stripCode(proposalGrounding["Grounding Contract"]) !== "grounding.md") error(results, "GROUNDING_PROPOSAL_PATH_INVALID", "proposal.md", "Grounding Contract must be grounding.md in the active change.");
      if (proposalGrounding["Grounding Status"] !== "grounded" || (parsed && proposalGrounding["Grounding Status"] !== parsed.groundingStatus)) error(results, "GROUNDING_PROPOSAL_STATUS_MISMATCH", "proposal.md", "Proposal and grounding.md must both report grounded status.");
      if (lock && proposalGrounding["Grounding fingerprint"] !== lock.groundingFingerprint) error(results, "GROUNDING_PROPOSAL_FINGERPRINT_MISMATCH", "proposal.md", "Proposal grounding fingerprint does not match grounding-lock.json.");
      const expectedWorkClass = parsed?.workClass || lock?.workClass;
      if (expectedWorkClass && proposalGrounding["Work class"] !== expectedWorkClass) error(results, "GROUNDING_PROPOSAL_WORK_CLASS_MISMATCH", "proposal.md", "Proposal work class does not match the grounding lock.");
      if (!proposalGrounding["Behavior surface"] || /^(?:tbd|todo|<.*>)$/i.test(proposalGrounding["Behavior surface"])) error(results, "GROUNDING_PROPOSAL_BEHAVIOR_UNFINISHED", "proposal.md", "Behavior surface must be concrete.");
      const unresolved = Number(proposalGrounding["Unresolved grounding count"]);
      const expectedUnresolved = parsed?.unresolvedGroundingCount ?? lock?.unresolvedGroundingCount;
      if (!Number.isInteger(unresolved) || unresolved !== 0 || unresolved !== expectedUnresolved) error(results, "GROUNDING_PROPOSAL_UNRESOLVED", "proposal.md", "Grounded readiness requires zero matching unresolved findings.");
    }
  }

  let state = null;
  let workspace = null;
  let deltas = [];
  let groundingMatch = null;
  if (phase === "apply" || phase === "verify") {
    const statePath = path.join(located.change, "grounding-state.json");
    if (!fs.existsSync(statePath) || !fs.statSync(statePath).isFile()) {
      error(results, "GROUNDING_STATE_MISSING", "grounding-state.json", "Apply requires `steadyspec grounding prepare --phase apply` before consequential edits.");
    } else if (proposal && lock) {
      try {
        state = JSON.parse(fs.readFileSync(statePath, "utf8"));
        validateState(state, located.change, proposal, lock, results);
        if (state?.schemaVersion === 2 && state.checkpointFingerprint === fingerprint(stateFingerprintPayload(state))) {
          const transaction = validateApplyWorkspace(state, located.change, located.root, lock, results);
          workspace = transaction.workspace;
          deltas = transaction.deltas;
          if (phase === "verify") groundingMatch = validateGroundingOutcome(located.change, state, results);
        }
      } catch (parseError) {
        error(results, "GROUNDING_STATE_JSON_INVALID", "grounding-state.json", `Invalid JSON: ${parseError.message}`);
      }
    }
  }

  return {
    ok: !hasErrors(results),
    required: true,
    phase,
    changeDir: located.change,
    groundingPath,
    groundingStatus: parsed?.groundingStatus || (lock ? "grounded" : ""),
    groundingFingerprint: lock?.groundingFingerprint || null,
    workClass: parsed?.workClass || lock?.workClass || "",
    unresolvedGroundingCount: parsed?.unresolvedGroundingCount ?? lock?.unresolvedGroundingCount ?? null,
    observationCount: parsed?.observations.length ?? lock?.observations?.length ?? 0,
    proposalGrounding,
    lock,
    state,
    workspace,
    deltas,
    groundingMatch,
    results,
    boundary: "deterministic structure, containment, pre-checkpoint freshness, state/path/hash transaction, and declared reconciliation only; not semantic interpretation or design quality",
  };
}

function excludedObservationPath(relative, changeRelative) {
  const portable = String(relative || "").replace(/\\/g, "/");
  if (changeRelative && (portable === changeRelative || portable.startsWith(`${changeRelative}/`))) return true;
  return portable.split("/").some((segment) => new Set([".git", ".meta", "node_modules", ".codex", ".claude", ".steadyspec"]).has(segment));
}

function gitObservation(projectRoot, changeDir = null) {
  const commit = spawnSync("git", ["-C", projectRoot, "rev-parse", "HEAD"], { encoding: "utf8", windowsHide: true });
  const status = spawnSync("git", ["-c", "core.quotePath=false", "-C", projectRoot, "status", "--porcelain=v1", "--untracked-files=all"], { encoding: "utf8", windowsHide: true });
  if (commit.status !== 0 || status.status !== 0) return { mode: "filesystem", available: false, commit: null, dirtyPaths: [] };
  const changeRelative = changeDir ? path.relative(projectRoot, changeDir).replace(/\\/g, "/") : "";
  const dirtyPaths = [];
  for (const line of normalizeEol(status.stdout).split("\n").filter(Boolean)) {
    const statusCode = line.slice(0, 2);
    let relative = line.slice(3).trim();
    if (relative.includes(" -> ")) relative = relative.split(" -> ").pop();
    if (relative.startsWith('"') && relative.endsWith('"')) {
      try { relative = JSON.parse(relative); } catch (errorValue) { /* retain Git spelling */ }
    }
    relative = relative.replace(/\\/g, "/");
    if (excludedObservationPath(relative, changeRelative)) continue;
    const absolute = path.resolve(projectRoot, ...relative.split("/"));
    const relation = path.relative(projectRoot, absolute);
    let kind = "missing";
    let digest = null;
    if (relation && !relation.startsWith(`..${path.sep}`) && !path.isAbsolute(relation) && fs.existsSync(absolute)) {
      const stat = fs.statSync(absolute);
      kind = stat.isFile() ? "file" : stat.isDirectory() ? "directory" : "other";
      if (stat.isFile()) digest = `sha256:${sha256File(absolute)}`;
    }
    dirtyPaths.push({ path: relative, status: statusCode, kind, sha256: digest });
  }
  dirtyPaths.sort((left, right) => left.path.localeCompare(right.path));
  return { mode: "git", available: true, commit: commit.stdout.trim(), dirtyPaths };
}

function filesystemObservation(projectRoot, changeDir = null) {
  const changeRelative = changeDir ? path.relative(projectRoot, changeDir).replace(/\\/g, "/") : "";
  const files = [];
  const visit = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((left, right) => left.name.localeCompare(right.name))) {
      const absolute = path.join(directory, entry.name);
      const relative = path.relative(projectRoot, absolute).replace(/\\/g, "/");
      if (excludedObservationPath(relative, changeRelative)) continue;
      if (entry.isDirectory()) visit(absolute);
      else if (entry.isFile()) files.push({ path: relative, status: "fs", kind: "file", sha256: `sha256:${sha256File(absolute)}` });
    }
  };
  visit(projectRoot);
  return { mode: "filesystem", available: false, commit: null, dirtyPaths: files };
}

function workspaceObservation(projectRoot, changeDir = null) {
  const git = gitObservation(projectRoot, changeDir);
  return git.available ? git : filesystemObservation(projectRoot, changeDir);
}

function workspaceDelta(before, after) {
  const deltas = [];
  if ((before?.commit || null) !== (after?.commit || null)) {
    deltas.push({ path: "@git-commit", before: before?.commit || null, after: after?.commit || null, kind: "commit" });
  }
  const beforeMap = new Map((before?.dirtyPaths || []).map((item) => [item.path, item]));
  const afterMap = new Map((after?.dirtyPaths || []).map((item) => [item.path, item]));
  const paths = [...new Set([...beforeMap.keys(), ...afterMap.keys()])].sort();
  for (const relative of paths) {
    const left = beforeMap.get(relative) || null;
    const right = afterMap.get(relative) || null;
    if (canonicalJson(left) !== canonicalJson(right)) deltas.push({ path: relative, before: left, after: right, kind: "path" });
  }
  return deltas;
}

function knownGroundingIds(lock) {
  return new Set([
    ...(lock?.observations || []).map((item) => item.id),
    ...(lock?.novelty || []).map((item) => item.id),
  ]);
}

function readJsonFile(file, code, results) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    error(results, `${code}_MISSING`, path.basename(file), `${path.basename(file)} is required.`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (parseError) {
    error(results, `${code}_JSON_INVALID`, path.basename(file), `Invalid JSON: ${parseError.message}`);
    return null;
  }
}

function validateBasisIds(value, knownIds, results, context, required = true) {
  if (!Array.isArray(value)) {
    if (!required && value === undefined) return [];
    error(results, "GROUNDING_PLAN_BASIS_MISSING", "grounding-slice-plan.json", `${context} requires grounding evidence IDs.`);
    return [];
  }
  if (value.length === 0) {
    if (!required) return [];
    error(results, "GROUNDING_PLAN_BASIS_MISSING", "grounding-slice-plan.json", `${context} requires at least one grounding evidence ID.`);
    return [];
  }
  const ids = [];
  for (const id of value) {
    if (typeof id !== "string" || !knownIds.has(id)) {
      error(results, "GROUNDING_PLAN_BASIS_INVALID", "grounding-slice-plan.json", `${context} cites unknown grounding basis ${id}.`);
    } else if (ids.includes(id)) {
      error(results, "GROUNDING_PLAN_BASIS_DUPLICATE", "grounding-slice-plan.json", `${context} duplicates grounding basis ${id}.`);
    } else ids.push(id);
  }
  return ids;
}

function validateImplementationDisposition(value, projectRoot, knownIds, allowedPaths, results) {
  const kinds = new Set(["reuse", "repair", "extend", "replace", "new"]);
  if (!value || typeof value !== "object" || Array.isArray(value) || !kinds.has(value.kind)) {
    error(results, "GROUNDING_PLAN_DISPOSITION_INVALID", "grounding-slice-plan.json", "implementationDisposition kind must be reuse, repair, extend, replace, or new.");
    return null;
  }
  const basisIds = validateBasisIds(value.basisIds, knownIds, results, "implementation disposition");
  const needsNoExisting = value.kind === "new";
  let existingCandidate = String(value.existingCandidate || "").replace(/\\/g, "/").trim();
  if (needsNoExisting) {
    if (existingCandidate !== "none") error(results, "GROUNDING_PLAN_DISPOSITION_EXISTING_INVALID", "grounding-slice-plan.json", "new implementation must declare existingCandidate as none.");
  } else {
    existingCandidate = containedPlannedRelative(projectRoot, existingCandidate, results) || existingCandidate;
    const absolute = path.resolve(projectRoot, ...existingCandidate.split("/"));
    if (!existingCandidate || existingCandidate === "none" || !fs.existsSync(absolute)) {
      error(results, "GROUNDING_PLAN_DISPOSITION_EXISTING_INVALID", "grounding-slice-plan.json", `${value.kind} requires an existing repository path.`);
    }
  }
  const reason = String(value.nonReuseReason || "").trim();
  if (new Set(["new", "replace"]).has(value.kind)) {
    if (!reason || /^(?:none|n\/a|tbd|todo|<.*>)$/i.test(reason)) error(results, "GROUNDING_PLAN_DISPOSITION_REASON_MISSING", "grounding-slice-plan.json", `${value.kind} requires a concrete source-backed reason why reuse or repair is insufficient.`);
  } else if (reason !== "none") {
    error(results, "GROUNDING_PLAN_DISPOSITION_REASON_INVALID", "grounding-slice-plan.json", `${value.kind} must use nonReuseReason=none.`);
  }
  const supersededPaths = [];
  if (!Array.isArray(value.supersededPaths)) {
    error(results, "GROUNDING_PLAN_DISPOSITION_SUPERSEDED_INVALID", "grounding-slice-plan.json", "implementationDisposition requires supersededPaths as an array.");
  } else {
    for (const raw of value.supersededPaths) {
      const portable = containedPlannedRelative(projectRoot, raw, results);
      if (portable && !supersededPaths.includes(portable)) supersededPaths.push(portable);
      else if (portable) error(results, "GROUNDING_PLAN_DISPOSITION_SUPERSEDED_INVALID", "grounding-slice-plan.json", `supersededPaths duplicates ${portable}.`);
    }
  }
  if (value.kind === "replace") {
    if (supersededPaths.length === 0) error(results, "GROUNDING_PLAN_DISPOSITION_SUPERSEDED_MISSING", "grounding-slice-plan.json", "replace requires at least one superseded path to remove.");
    if (!supersededPaths.includes(existingCandidate)) error(results, "GROUNDING_PLAN_DISPOSITION_EXISTING_NOT_SUPERSEDED", "grounding-slice-plan.json", "replace must include existingCandidate in supersededPaths.");
    const editable = new Set(allowedPaths.filter((item) => item.mode === "edit").map((item) => item.path));
    for (const portable of supersededPaths) if (!editable.has(portable)) error(results, "GROUNDING_PLAN_DISPOSITION_SUPERSEDED_UNBOUND", "grounding-slice-plan.json", `${portable} must be an allowed edit path before replacement can remove it.`);
  } else if (supersededPaths.length > 0) {
    error(results, "GROUNDING_PLAN_DISPOSITION_SUPERSEDED_INVALID", "grounding-slice-plan.json", `${value.kind} cannot declare supersededPaths; use replace when an old provider will be removed.`);
  }
  return { kind: value.kind, existingCandidate, basisIds, nonReuseReason: reason, supersededPaths };
}

function validateSlicePlan(plan, changeDir, projectRoot, lock, expectedSlice, results) {
  if (!plan || plan.schemaVersion !== 2 || plan.contractVersion !== 1 || plan.recordType !== "grounding-slice-plan") {
    error(results, "GROUNDING_PLAN_SCHEMA_INVALID", "grounding-slice-plan.json", "Slice plan has an invalid schema identity.");
    return null;
  }
  if (plan.changeId !== path.basename(changeDir)) error(results, "GROUNDING_PLAN_CHANGE_MISMATCH", "grounding-slice-plan.json", "Slice plan belongs to another change.");
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(plan.sliceId || "") || (expectedSlice && plan.sliceId !== expectedSlice)) {
    error(results, "GROUNDING_PLAN_SLICE_MISMATCH", "grounding-slice-plan.json", `Slice plan identity must match ${expectedSlice || "the requested slice"}.`);
  }
  for (const field of ["behavior", "proofSignal", "coverageLimit"]) {
    if (typeof plan[field] !== "string" || !plan[field].trim() || /^(?:tbd|todo|<.*>)$/i.test(plan[field].trim())) {
      error(results, "GROUNDING_PLAN_FIELD_UNFINISHED", "grounding-slice-plan.json", `Slice plan field ${field} is unfinished.`);
    }
  }
  const knownIds = knownGroundingIds(lock);
  const seenPaths = new Set();
  const allowedPaths = [];
  if (!Array.isArray(plan.allowedPaths) || plan.allowedPaths.length === 0) {
    error(results, "GROUNDING_PLAN_PATHS_MISSING", "grounding-slice-plan.json", "Slice plan requires at least one allowed path.");
  } else {
    for (const item of plan.allowedPaths) {
      const portable = containedPlannedRelative(projectRoot, item?.path, results);
      if (!portable) continue;
      if (seenPaths.has(portable)) error(results, "GROUNDING_PLAN_PATH_DUPLICATE", "grounding-slice-plan.json", `Slice plan duplicates ${portable}.`);
      seenPaths.add(portable);
      if (!new Set(["edit", "observe"]).has(item?.mode)) error(results, "GROUNDING_PLAN_MODE_INVALID", "grounding-slice-plan.json", `${portable} mode must be edit or observe.`);
      const basisIds = validateBasisIds(item?.basisIds, knownIds, results, `allowed path ${portable}`);
      allowedPaths.push({ path: portable, mode: item?.mode, basisIds });
    }
  }
  const semantic = plan.expectedSemanticDeltas;
  if (!semantic || typeof semantic !== "object" || Array.isArray(semantic)) {
    error(results, "GROUNDING_PLAN_SEMANTICS_MISSING", "grounding-slice-plan.json", "Slice plan requires expectedSemanticDeltas.");
  }
  const noveltyIds = validateBasisIds(semantic?.noveltyIds, knownIds, results, "expected novelty", false);
  const knownNovelty = new Set((lock?.novelty || []).map((item) => item.id));
  if (lock?.groundingContractVersion !== 3) {
    for (const id of noveltyIds) if (!knownNovelty.has(id)) error(results, "GROUNDING_PLAN_NOVELTY_INVALID", "grounding-slice-plan.json", `${id} is not a grounded novelty ID.`);
  }
  const ownerDependency = semantic?.ownerDependency;
  if (!ownerDependency || !new Set(["none", "change"]).has(ownerDependency.status)) {
    error(results, "GROUNDING_PLAN_OWNER_DELTA_INVALID", "grounding-slice-plan.json", "ownerDependency status must be none or change.");
  } else {
    validateBasisIds(ownerDependency.basisIds, knownIds, results, "owner/dependency delta");
    if (typeof ownerDependency.summary !== "string" || !ownerDependency.summary.trim()) error(results, "GROUNDING_PLAN_OWNER_DELTA_INVALID", "grounding-slice-plan.json", "ownerDependency requires a concrete summary.");
  }
  const compatibilityCases = [];
  const knownCases = new Set((lock?.compatibility || []).map((item) => item.case));
  if (semantic?.compatibilityCases !== undefined && !Array.isArray(semantic.compatibilityCases)) {
    error(results, "GROUNDING_PLAN_COMPATIBILITY_INVALID", "grounding-slice-plan.json", "compatibilityCases must be an array when declared.");
  } else if (Array.isArray(semantic?.compatibilityCases)) {
    const seenCases = new Set();
    for (const item of semantic.compatibilityCases) {
      if (!item?.case || seenCases.has(item.case)
          || (lock?.groundingContractVersion !== 3 && !knownCases.has(item.case))) {
        error(results, "GROUNDING_PLAN_COMPATIBILITY_INVALID", "grounding-slice-plan.json", `Compatibility case is unknown, empty, or duplicate: ${item?.case}.`);
      }
      seenCases.add(item?.case);
      if (!new Set(["preserve", "change"]).has(item?.treatment)) error(results, "GROUNDING_PLAN_COMPATIBILITY_INVALID", "grounding-slice-plan.json", `${item?.case} treatment must be preserve or change.`);
      const basisIds = validateBasisIds(item?.basisIds, knownIds, results, `compatibility case ${item?.case}`);
      compatibilityCases.push({ case: item?.case, treatment: item?.treatment, basisIds });
    }
  }
  const implementationDisposition = validateImplementationDisposition(semantic?.implementationDisposition, projectRoot, knownIds, allowedPaths, results);
  return {
    raw: plan,
    allowedPaths,
    expectedSemanticDeltas: { noveltyIds, ownerDependency, compatibilityCases, implementationDisposition },
    planFingerprint: fingerprint(plan),
  };
}

function loadSlicePlan(changeDir, projectRoot, lock, expectedSlice, results) {
  const planPath = path.join(changeDir, "grounding-slice-plan.json");
  const plan = readJsonFile(planPath, "GROUNDING_PLAN", results);
  if (!plan) return null;
  const validated = validateSlicePlan(plan, changeDir, projectRoot, lock, expectedSlice, results);
  if (!validated) return null;
  return { ...validated, path: planPath, sha256: `sha256:${sha256File(planPath)}` };
}

function parseReconciliationRows(changeDir, results) {
  const evidencePath = path.join(changeDir, "evidence.md");
  if (!fs.existsSync(evidencePath) || !fs.statSync(evidencePath).isFile()) {
    error(results, "GROUNDING_RECONCILIATION_EVIDENCE_MISSING", "evidence.md", "Slice reconciliation requires evidence.md.");
    return [];
  }
  const text = fs.readFileSync(evidencePath, "utf8").replace(/^\uFEFF/, "");
  const heading = "## Grounding Reconciliation";
  const count = anchorCount(text, heading);
  if (count !== 1) {
    error(results, "GROUNDING_RECONCILIATION_SECTION_INVALID", "evidence.md", `${heading} must appear exactly once; observed ${count}.`);
    return [];
  }
  const lines = sectionText(text, heading).split(/\r?\n/).filter((line) => /^\s*\|/.test(line));
  if (lines.length < 2 || JSON.stringify(tableCells(lines[0])) !== JSON.stringify(RECONCILIATION_HEADER)) {
    error(results, "GROUNDING_RECONCILIATION_HEADER_INVALID", "evidence.md", `Reconciliation header must be: ${RECONCILIATION_HEADER.join(" | ")}.`);
    return [];
  }
  const separator = tableCells(lines[1]);
  if (separator.length !== RECONCILIATION_HEADER.length || separator.some((cell) => !/^:?-{3,}:?$/.test(cell))) {
    error(results, "GROUNDING_RECONCILIATION_SEPARATOR_INVALID", "evidence.md", "Reconciliation table separator is invalid.");
  }
  const rows = [];
  for (let index = 2; index < lines.length; index += 1) {
    const cells = tableCells(lines[index]);
    if (cells.length !== RECONCILIATION_HEADER.length) {
      error(results, "GROUNDING_RECONCILIATION_ROW_INVALID", "evidence.md", `Reconciliation row ${index - 1} must have ${RECONCILIATION_HEADER.length} columns.`);
    } else rows.push(Object.fromEntries(RECONCILIATION_HEADER.map((name, cellIndex) => [name, stripCode(cells[cellIndex])])));
  }
  return rows;
}

function parseDocumentFieldTable(text, heading, file, codePrefix, results) {
  const count = anchorCount(text, heading);
  if (count !== 1) {
    error(results, `${codePrefix}_SECTION_INVALID`, file, `${heading} must appear exactly once; observed ${count}.`);
    return {};
  }
  const lines = sectionText(text, heading).split(/\r?\n/).filter((line) => /^\s*\|/.test(line));
  if (lines.length < 3 || JSON.stringify(tableCells(lines[0])) !== JSON.stringify(["Field", "Value"])) {
    error(results, `${codePrefix}_TABLE_INVALID`, file, `${heading} requires a Field | Value table with data rows.`);
    return {};
  }
  const fields = {};
  for (let index = 2; index < lines.length; index += 1) {
    const cells = tableCells(lines[index]);
    if (cells.length !== 2 || !cells[0]) {
      error(results, `${codePrefix}_ROW_INVALID`, file, `${heading} row ${index - 1} is invalid.`);
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(fields, cells[0])) error(results, `${codePrefix}_FIELD_DUPLICATE`, file, `${heading} duplicates ${cells[0]}.`);
    fields[cells[0]] = stripCode(cells[1]);
  }
  return fields;
}

function validateGroundingOutcome(changeDir, state, results) {
  const trustPath = path.join(changeDir, "trust-checkpoint.md");
  if (!fs.existsSync(trustPath) || !fs.statSync(trustPath).isFile()) {
    error(results, "GROUNDING_VERIFY_TRUST_MISSING", "trust-checkpoint.md", "Verify requires trust-checkpoint.md with Grounding Match and outcome observations.");
    return { expected: "blocked", observed: "missing", metrics: {}, issues: ["trust-missing"] };
  }
  const trust = fs.readFileSync(trustPath, "utf8").replace(/^\uFEFF/, "");
  const trustFields = parseDocumentFieldTable(trust, "## Trust Checkpoint", "trust-checkpoint.md", "GROUNDING_VERIFY_TRUST", results);
  const outcomeFields = parseDocumentFieldTable(trust, "## Grounding Outcome", "trust-checkpoint.md", "GROUNDING_VERIFY_OUTCOME", results);
  const observed = trustFields["Grounding Match"] || "missing";
  if (!new Set(["pass", "gap", "blocked"]).has(observed)) {
    error(results, "GROUNDING_VERIFY_MATCH_INVALID", "trust-checkpoint.md", "Grounding Match must be pass, gap, or blocked.");
  }
  for (const field of GROUNDING_OUTCOME_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(outcomeFields, field) || !outcomeFields[field]
        || /^(?:tbd|todo|unknown|<.*>)$/i.test(outcomeFields[field])) {
      error(results, "GROUNDING_VERIFY_OUTCOME_FIELD_MISSING", "trust-checkpoint.md", `Grounding Outcome requires concrete ${field}.`);
    }
  }
  const metricFields = GROUNDING_OUTCOME_FIELDS.slice(0, 3);
  const metrics = {};
  const issues = [];
  for (const field of metricFields) {
    const value = Number(outcomeFields[field]);
    metrics[field] = value;
    if (!Number.isInteger(value) || value < 0) {
      error(results, "GROUNDING_VERIFY_METRIC_INVALID", "trust-checkpoint.md", `${field} must be a non-negative integer.`);
    } else if (value > 0) {
      issues.push(`${field}=${value}`);
      error(results, "GROUNDING_VERIFY_RESCUE_OR_RESET", "trust-checkpoint.md", `${field} is ${value}; Grounding Match cannot pass.`);
    }
  }
  if (!state || state.status !== "reconciled" || !Array.isArray(state.reconciliations) || state.reconciliations.length === 0) {
    issues.push(`state=${state?.status || "missing"}`);
    error(results, "GROUNDING_VERIFY_STATE_NOT_RECONCILED", "grounding-state.json", "Grounding Match requires at least one reconciled slice and no active or blocked transaction.");
  }
  const rows = parseReconciliationRows(changeDir, results);
  for (const row of rows) {
    if (row.Result !== "reconciled" || /^unplanned(?::|$)/i.test(row["Owner/dependency delta"])
        || /^unplanned(?::|$)/i.test(row["Compatibility delta"])
        || /^concern(?::|$)/i.test(row["Parallel truth/path check"])) {
      const issue = `reconciliation:${row.Slice}:${row["Changed surface"]}`;
      issues.push(issue);
      error(results, "GROUNDING_VERIFY_RECONCILIATION_MISMATCH", "evidence.md", `${issue} prevents Grounding Match pass.`);
    }
  }
  const expected = issues.length === 0 ? "pass" : "blocked";
  if (observed !== expected) {
    error(results, "GROUNDING_VERIFY_MATCH_MISMATCH", "trust-checkpoint.md", `Grounding Match reports ${observed}; current state/outcome requires ${expected}.`);
  }
  return { expected, observed, metrics, issues, outcomeFields };
}

function validateArchivedReconciliations(state, changeDir, projectRoot, lock, results) {
  if (!state?.reconciliations?.length) return;
  const rows = parseReconciliationRows(changeDir, results);
  const knownIds = knownGroundingIds(lock);
  const containedDispositionPath = (value) => {
    const portable = String(value || "").replace(/\\/g, "/").trim();
    if (!portable || path.isAbsolute(portable) || /^[A-Za-z]:/.test(portable)
        || portable.split("/").some((segment) => !segment || segment === "." || segment === "..")) return false;
    const relation = path.relative(projectRoot, path.resolve(projectRoot, ...portable.split("/")));
    return Boolean(relation) && relation !== ".." && !relation.startsWith(`..${path.sep}`) && !path.isAbsolute(relation);
  };
  for (const entry of state.reconciliations) {
    const current = rows.filter((row) => row.Slice === entry.sliceId);
    if (fingerprint(current) !== entry.evidenceFingerprint) {
      error(results, "GROUNDING_RECONCILIATION_TAMPER", "evidence.md", `Archived reconciliation evidence changed for ${entry.sliceId}.`);
    }
    const disposition = entry.implementationDisposition;
    const validKind = new Set(["reuse", "repair", "extend", "replace", "new"]).has(disposition?.kind);
    const validBasis = Array.isArray(disposition?.basisIds) && disposition.basisIds.length > 0
      && disposition.basisIds.every((id) => knownIds.has(id));
    const validExisting = disposition?.kind === "new"
      ? disposition?.existingCandidate === "none"
      : containedDispositionPath(disposition?.existingCandidate);
    const needsReason = new Set(["new", "replace"]).has(disposition?.kind);
    const dispositionReason = String(disposition?.nonReuseReason || "").trim();
    const validReason = needsReason
      ? Boolean(dispositionReason) && !/^(?:none|n\/a|tbd|todo|<.*>)$/i.test(dispositionReason)
      : disposition?.nonReuseReason === "none";
    const validSuperseded = disposition?.kind === "replace"
      ? Array.isArray(disposition?.supersededPaths) && disposition.supersededPaths.length > 0
        && disposition.supersededPaths.every(containedDispositionPath)
        && disposition.supersededPaths.includes(disposition.existingCandidate)
      : Array.isArray(disposition?.supersededPaths) && disposition.supersededPaths.length === 0;
    if (!validKind || !validBasis || !validExisting || !validReason || !validSuperseded) {
      error(results, "GROUNDING_RECONCILIATION_DISPOSITION_MISSING", "grounding-state.json", `${entry.sliceId} lacks a valid source-bound implementation disposition; rerun the slice from a restored Candidate before archive.`);
      continue;
    }
    if (disposition.kind === "replace") {
      for (const portable of disposition.supersededPaths) {
        if (fs.existsSync(path.resolve(projectRoot, ...portable.split("/")))) {
          error(results, "GROUNDING_RECONCILIATION_SUPERSEDED_PATH_REMAINS", portable, `${entry.sliceId} declared ${portable} superseded, but it still exists.`);
        }
      }
    } else if (disposition.kind !== "new" && !fs.existsSync(path.resolve(projectRoot, ...disposition.existingCandidate.split("/")))) {
      error(results, "GROUNDING_RECONCILIATION_EXISTING_PROVIDER_MISSING", disposition.existingCandidate, `${entry.sliceId} declared ${disposition.kind} of ${disposition.existingCandidate}, but that provider no longer exists.`);
    }
  }
}

function writeState(changeDir, state) {
  state.updatedAt = new Date().toISOString();
  state.checkpointFingerprint = fingerprint(stateFingerprintPayload(state));
  atomicWriteJson(path.join(changeDir, "grounding-state.json"), state);
}

function validateApplyWorkspace(state, changeDir, projectRoot, lock, results) {
  validateArchivedReconciliations(state, changeDir, projectRoot, lock, results);
  if (state.status === "re-ground-required") {
    error(results, "GROUNDING_RE_GROUND_REQUIRED", "grounding-state.json", `Implementation is blocked: ${(state.blockedReasons || []).join("; ") || "unplanned delta"}.`);
    return { workspace: workspaceObservation(projectRoot, changeDir), deltas: [] };
  }
  const current = workspaceObservation(projectRoot, changeDir);
  if (state.status === "slice-active") {
    const plan = loadSlicePlan(changeDir, projectRoot, lock, state.activeSlice.sliceId, results);
    if (plan && (plan.sha256 !== state.activeSlice.planSha256 || plan.planFingerprint !== state.activeSlice.planFingerprint)) {
      error(results, "GROUNDING_ACTIVE_PLAN_TAMPER", "grounding-slice-plan.json", "Active slice plan changed after slice-start.");
    }
    const deltas = workspaceDelta(state.activeSlice.startWorkspace, current);
    const allowed = new Map((state.activeSlice.allowedPaths || []).map((item) => [item.path, item]));
    for (const delta of deltas) {
      const planned = allowed.get(delta.path);
      if (!planned) error(results, "GROUNDING_UNPLANNED_CHANGED_SURFACE", delta.path, `${delta.path} changed outside the active slice plan.`);
      else if (planned.mode !== "edit") error(results, "GROUNDING_OBSERVED_PATH_CHANGED", delta.path, `${delta.path} was declared observe-only but changed.`);
    }
    return { workspace: current, deltas, plan };
  }
  const deltas = workspaceDelta(state.continuationBaseline, current);
  for (const delta of deltas) error(results, "GROUNDING_UNPLANNED_PRE_SLICE_DELTA", delta.path, `${delta.path} changed before a slice-start transaction.`);
  return { workspace: current, deltas };
}

function prepareGroundingState(changeDir, options = {}) {
  const checked = checkGroundingArtifacts(changeDir, { ...options, phase: "proposal", requireReady: true });
  if (!checked.ok) return { ...checked, state: null, wrote: false };
  const projectRoot = fs.realpathSync(path.resolve(options.projectRoot || process.cwd()));
  const proposal = fs.readFileSync(path.join(checked.changeDir, "proposal.md"), "utf8").replace(/^\uFEFF/, "");
  const lockPath = path.join(checked.changeDir, "grounding-lock.json");
  const statePath = path.join(checked.changeDir, "grounding-state.json");
  const workspace = workspaceObservation(projectRoot, checked.changeDir);
  const binding = {
    proposalSha256: `sha256:${sha256Buffer(Buffer.from(proposal, "utf8"))}`,
    groundingFingerprint: checked.lock.groundingFingerprint,
    groundingLockSha256: `sha256:${sha256File(lockPath)}`,
    groundingSha256: checked.lock.groundingSha256,
  };
  const history = [];
  if (fs.existsSync(statePath)) {
    let previous;
    try {
      previous = JSON.parse(fs.readFileSync(statePath, "utf8"));
    } catch (parseError) {
      error(checked.results, "GROUNDING_STATE_JSON_INVALID", "grounding-state.json", `Cannot replace invalid prior state: ${parseError.message}`);
      return { ...checked, ok: false, state: null, wrote: false };
    }
    if (!new Set([1, 2]).has(previous.schemaVersion) || previous.recordType !== "grounding-state"
        || previous.checkpointFingerprint !== fingerprint(stateFingerprintPayload(previous))) {
      error(checked.results, "GROUNDING_STATE_FINGERPRINT_INVALID", "grounding-state.json", "Cannot replace a prior checkpoint whose identity or fingerprint is invalid.");
      return { ...checked, ok: false, state: null, wrote: false };
    }
    if (previous.schemaVersion === 2 && previous.status === "slice-active") {
      error(checked.results, "GROUNDING_SLICE_ALREADY_ACTIVE", "grounding-state.json", `Active slice ${previous.activeSlice?.sliceId || "<unknown>"} must be invalidated or reconciled; prepare cannot erase it.`);
      return { ...checked, ok: false, state: previous, wrote: false };
    }
    const sameBinding = previous.schemaVersion === 2 && canonicalJson(previous.binding) === canonicalJson(binding);
    if (previous.schemaVersion === 2) {
      const deltas = workspaceDelta(previous.continuationBaseline, workspace);
      const restoredRejectedBaseline = previous.status === "reconciled" && !sameBinding && previous.baseline?.workspace
        && workspaceDelta(previous.baseline.workspace, workspace).length === 0;
      if (deltas.length > 0 && !restoredRejectedBaseline) {
        const code = previous.status === "re-ground-required"
          ? "GROUNDING_RECOVERY_REQUIRES_BASELINE"
          : "GROUNDING_PREPARE_WOULD_LAUNDER_DELTA";
        error(checked.results, code, "grounding-state.json", "Restore the continuation baseline before preparing another candidate; a new or unchanged binding cannot adopt pending implementation bytes.");
        return { ...checked, ok: false, state: previous, wrote: false, deltas };
      }
      if (sameBinding && previous.status !== "re-ground-required") {
        return { ...checked, ok: true, state: previous, wrote: false, resumed: true };
      }
    }
    history.push(...(previous.history || []), {
      schemaVersion: previous.schemaVersion,
      status: previous.status,
      checkpointFingerprint: previous.checkpointFingerprint,
      groundingFingerprint: previous.binding?.groundingFingerprint || null,
      reconciliationCount: previous.reconciliations?.length || 0,
      blockedReasons: previous.blockedReasons || [],
      replacedAt: new Date().toISOString(),
      reason: previous.schemaVersion === 1
        ? "legacy-checkpoint-migration"
        : previous.status === "re-ground-required"
          ? (sameBinding ? "candidate-baseline-restored" : "candidate-baseline-restored-with-new-binding")
          : previous.status === "reconciled" && !sameBinding && previous.baseline?.workspace
              && workspaceDelta(previous.baseline.workspace, workspace).length === 0
            ? "rejected-direction-baseline-restored-with-new-binding"
            : "new-grounding-binding",
    });
  }
  const now = new Date().toISOString();
  const state = {
    schemaVersion: 2,
    contractVersion: 1,
    recordType: "grounding-state",
    changeId: path.basename(checked.changeDir),
    status: "applying",
    createdAt: now,
    updatedAt: now,
    binding,
    baseline: {
      gitAvailable: workspace.available,
      gitCommit: workspace.commit,
      dirtyPaths: workspace.dirtyPaths,
      workspace,
      observedSources: checked.lock.observations.map((item) => ({ path: item.path, sha256: item.sourceSha256 })),
    },
    continuationBaseline: workspace,
    activeSlice: null,
    reconciliations: [],
    history,
    blockedReasons: [],
  };
  state.checkpointFingerprint = fingerprint(stateFingerprintPayload(state));
  atomicWriteJson(statePath, state);
  return { ...checked, ok: true, state, wrote: true };
}

function startGroundingSlice(changeDir, sliceId, options = {}) {
  const projectRoot = fs.realpathSync(path.resolve(options.projectRoot || process.cwd()));
  const checked = checkGroundingArtifacts(changeDir, { projectRoot, phase: "apply", requireReady: true });
  if (!checked.ok) return { ...checked, action: "slice-start", wrote: false };
  if (!checked.state || !new Set(["applying", "reconciled"]).has(checked.state.status)) {
    error(checked.results, "GROUNDING_SLICE_START_STATE_INVALID", "grounding-state.json", "A slice may start only from applying or reconciled state.");
    return { ...checked, ok: false, action: "slice-start", wrote: false };
  }
  const plan = loadSlicePlan(checked.changeDir, projectRoot, checked.lock, sliceId, checked.results);
  if (!plan || hasErrors(checked.results)) return { ...checked, ok: false, action: "slice-start", wrote: false };
  if ((checked.state.reconciliations || []).some((entry) => entry.sliceId === sliceId)) {
    error(checked.results, "GROUNDING_SLICE_DUPLICATE", "grounding-state.json", `${sliceId} was already reconciled.`);
    return { ...checked, ok: false, action: "slice-start", wrote: false };
  }
  checked.state.status = "slice-active";
  checked.state.activeSlice = {
    sliceId,
    startedAt: new Date().toISOString(),
    startCheckpointFingerprint: checked.state.checkpointFingerprint,
    startWorkspace: checked.workspace,
    planSha256: plan.sha256,
    planFingerprint: plan.planFingerprint,
    allowedPaths: plan.allowedPaths,
    expectedSemanticDeltas: plan.expectedSemanticDeltas,
  };
  checked.state.blockedReasons = [];
  writeState(checked.changeDir, checked.state);
  return { ...checked, ok: true, action: "slice-start", state: checked.state, plan: plan.raw, wrote: true };
}

function markReGroundRequired(changeDir, state, reasons) {
  state.status = "re-ground-required";
  state.activeSlice = null;
  state.blockedReasons = [...new Set(reasons)].sort();
  writeState(changeDir, state);
}

function invalidateGroundingSlice(changeDir, sliceId, reason, options = {}) {
  const projectRoot = fs.realpathSync(path.resolve(options.projectRoot || process.cwd()));
  const checked = checkGroundingArtifacts(changeDir, { projectRoot, phase: "apply", requireReady: true });
  const state = checked.state;
  const normalizedReason = String(reason || "").trim();
  if (!normalizedReason) {
    error(checked.results, "GROUNDING_INVALIDATION_REASON_MISSING", "grounding-state.json", "slice-invalidate requires a non-empty reason.");
    return { ...checked, ok: false, action: "slice-invalidate", wrote: false };
  }
  const reasonPrefix = `candidate-invalidated:${sliceId}:`;
  if (state?.schemaVersion === 2 && state.status === "re-ground-required"
      && (state.blockedReasons || []).some((item) => item.startsWith(reasonPrefix))) {
    return { ...checked, ok: true, action: "slice-invalidate", state, wrote: false, alreadyInvalidated: true };
  }
  if (!state || state.schemaVersion !== 2 || state.status !== "slice-active" || state.activeSlice?.sliceId !== sliceId
      || state.checkpointFingerprint !== fingerprint(stateFingerprintPayload(state))) {
    error(checked.results, "GROUNDING_INVALIDATE_STATE_INVALID", "grounding-state.json", `No valid active ${sliceId} candidate is available to invalidate.`);
    return { ...checked, ok: false, action: "slice-invalidate", wrote: false };
  }
  const current = workspaceObservation(projectRoot, checked.changeDir);
  const deltas = workspaceDelta(state.activeSlice.startWorkspace, current);
  markReGroundRequired(checked.changeDir, state, [`${reasonPrefix}${normalizedReason.slice(0, 500)}`]);
  return { ...checked, ok: true, action: "slice-invalidate", state, deltas, wrote: true };
}

function restoreGroundingSlice(changeDir, sliceId, options = {}) {
  const projectRoot = fs.realpathSync(path.resolve(options.projectRoot || process.cwd()));
  const checked = checkGroundingArtifacts(changeDir, { projectRoot, phase: "apply", requireReady: true });
  const state = checked.state;
  const current = workspaceObservation(projectRoot, checked.changeDir);
  const lastHistory = state?.history?.at(-1);
  if (state?.schemaVersion === 2 && state.status === "applying"
      && lastHistory?.reason === "candidate-baseline-restored-by-agent" && lastHistory?.sliceId === sliceId
      && workspaceDelta(state.continuationBaseline, current).length === 0) {
    return { ...checked, ok: true, action: "slice-restore", state, wrote: false, alreadyRestored: true, attentionRequired: false, recoveryOwner: "agent" };
  }
  const reasonPrefix = `candidate-invalidated:${sliceId}:`;
  const unrelatedErrors = (checked.results || []).filter((item) => item.severity === "error" && item.code !== "GROUNDING_RE_GROUND_REQUIRED");
  if (!state || state.schemaVersion !== 2 || state.status !== "re-ground-required"
      || state.checkpointFingerprint !== fingerprint(stateFingerprintPayload(state))
      || !(state.blockedReasons || []).some((item) => item.startsWith(reasonPrefix))
      || unrelatedErrors.length > 0) {
    error(checked.results, "GROUNDING_RESTORE_STATE_INVALID", "grounding-state.json", `No safely recoverable invalidated ${sliceId} candidate is available.`);
    return { ...checked, ok: false, action: "slice-restore", wrote: false, attentionRequired: true, recoveryOwner: "human-or-forensics" };
  }
  const deltas = workspaceDelta(state.continuationBaseline, current);
  if (deltas.length > 0) {
    error(checked.results, "GROUNDING_RESTORE_BASELINE_MISMATCH", "grounding-state.json", "Candidate bytes must be restored exactly before the Grounding transaction can continue.");
    return { ...checked, ok: false, action: "slice-restore", state, deltas, wrote: false, attentionRequired: true, recoveryOwner: "human-or-forensics" };
  }
  state.history.push({
    schemaVersion: state.schemaVersion,
    status: state.status,
    sliceId,
    checkpointFingerprint: state.checkpointFingerprint,
    restoredAt: new Date().toISOString(),
    reason: "candidate-baseline-restored-by-agent",
  });
  state.status = "applying";
  state.activeSlice = null;
  state.blockedReasons = [];
  state.continuationBaseline = current;
  writeState(checked.changeDir, state);
  return { ...checked, ok: true, action: "slice-restore", state, deltas: [], wrote: true, attentionRequired: false, recoveryOwner: "agent" };
}

function reconcileGroundingSlice(changeDir, sliceId, options = {}) {
  const projectRoot = fs.realpathSync(path.resolve(options.projectRoot || process.cwd()));
  const checked = checkGroundingArtifacts(changeDir, { projectRoot, phase: "apply", requireReady: true });
  const state = checked.state;
  const blockingCodes = new Set([
    "GROUNDING_UNPLANNED_CHANGED_SURFACE",
    "GROUNDING_OBSERVED_PATH_CHANGED",
    "GROUNDING_ACTIVE_PLAN_TAMPER",
  ]);
  const transactionBlocks = (checked.results || []).filter((item) => blockingCodes.has(item.code));
  if (state?.schemaVersion === 2 && state.status === "slice-active" && transactionBlocks.length > 0
      && state.checkpointFingerprint === fingerprint(stateFingerprintPayload(state))) {
    markReGroundRequired(checked.changeDir, state, transactionBlocks.map((item) => `${item.code}:${item.file}`));
    return { ...checked, ok: false, action: "slice-reconcile", state, wrote: true, reGroundRequired: true };
  }
  if (!checked.ok) return { ...checked, action: "slice-reconcile", wrote: false };
  if (!state || state.status !== "slice-active" || state.activeSlice?.sliceId !== sliceId) {
    error(checked.results, "GROUNDING_RECONCILE_STATE_INVALID", "grounding-state.json", `No active ${sliceId} transaction is available to reconcile.`);
    return { ...checked, ok: false, action: "slice-reconcile", wrote: false };
  }
  const deltas = checked.deltas || [];
  if (deltas.length === 0) {
    error(checked.results, "GROUNDING_RECONCILIATION_NO_DELTA", "grounding-state.json", "A consequential slice cannot reconcile without an actual workspace delta.");
    return { ...checked, ok: false, action: "slice-reconcile", wrote: false };
  }
  const allRows = parseReconciliationRows(checked.changeDir, checked.results);
  const rows = allRows.filter((row) => row.Slice === sliceId);
  const deltaMap = new Map(deltas.map((delta) => [delta.path, delta]));
  const rowMap = new Map();
  const activeAllowed = new Map(state.activeSlice.allowedPaths.map((item) => [item.path, item]));
  const knownIds = knownGroundingIds(checked.lock);
  const citedNovelty = new Set();
  const citedCases = new Set();
  const semanticBlockReasons = [];
  for (const row of rows) {
    const surface = row["Changed surface"];
    if (rowMap.has(surface)) error(checked.results, "GROUNDING_RECONCILIATION_SURFACE_DUPLICATE", "evidence.md", `${sliceId} duplicates changed surface ${surface}.`);
    rowMap.set(surface, row);
    if (!deltaMap.has(surface)) error(checked.results, "GROUNDING_RECONCILIATION_SURFACE_EXTRA", "evidence.md", `${surface} is not an actual delta for ${sliceId}.`);
    const allowed = activeAllowed.get(surface);
    const basisIds = observationIds(row["Planned basis"]);
    if (basisIds.length === 0) error(checked.results, "GROUNDING_RECONCILIATION_BASIS_MISSING", "evidence.md", `${surface} requires a planned basis.`);
    for (const id of basisIds) {
      if (!knownIds.has(id) || !allowed?.basisIds.includes(id)) error(checked.results, "GROUNDING_RECONCILIATION_BASIS_INVALID", "evidence.md", `${surface} cites basis ${id} outside its grounded slice plan.`);
      if ((checked.lock.novelty || []).some((item) => item.id === id)
          || state.activeSlice.expectedSemanticDeltas.noveltyIds.includes(id)) citedNovelty.add(id);
    }
    const owner = row["Owner/dependency delta"];
    if (/^unplanned(?::|$)/i.test(owner)) semanticBlockReasons.push(`unplanned-owner-dependency:${surface}`);
    else if (state.activeSlice.expectedSemanticDeltas.ownerDependency.status === "none" && owner !== "none") {
      semanticBlockReasons.push(`owner-dependency-plan-mismatch:${surface}`);
    } else if (state.activeSlice.expectedSemanticDeltas.ownerDependency.status === "change" && !/^planned:[A-Za-z0-9_, -]+:.+/.test(owner)) {
      error(checked.results, "GROUNDING_RECONCILIATION_OWNER_INVALID", "evidence.md", `${surface} must describe its planned owner/dependency change.`);
    }
    const compatibility = row["Compatibility delta"];
    if (/^unplanned(?::|$)/i.test(compatibility)) semanticBlockReasons.push(`unplanned-compatibility:${surface}`);
    else if (compatibility !== "none") {
      const matched = compatibility.match(/^planned:([A-Za-z0-9_, -]+):(.+)$/);
      if (!matched) error(checked.results, "GROUNDING_RECONCILIATION_COMPATIBILITY_INVALID", "evidence.md", `${surface} compatibility delta must be none or planned:<cases>:<proof>.`);
      else for (const caseName of matched[1].split(/[\s,]+/).filter(Boolean)) citedCases.add(caseName);
    }
    const parallel = row["Parallel truth/path check"];
    if (/^concern(?::|$)/i.test(parallel)) semanticBlockReasons.push(`parallel-path-concern:${surface}`);
    else if (!/^(?:pass|not-applicable):.+/i.test(parallel)) error(checked.results, "GROUNDING_RECONCILIATION_PARALLEL_INVALID", "evidence.md", `${surface} requires pass:<proof> or not-applicable:<reason>.`);
    if (row.Result === "re-ground-required") semanticBlockReasons.push(`declared-re-ground-required:${surface}`);
    else if (row.Result !== "reconciled") error(checked.results, "GROUNDING_RECONCILIATION_RESULT_INVALID", "evidence.md", `${surface} result must be reconciled or re-ground-required.`);
  }
  for (const delta of deltas) if (!rowMap.has(delta.path)) error(checked.results, "GROUNDING_RECONCILIATION_SURFACE_MISSING", "evidence.md", `${delta.path} has no ${sliceId} reconciliation row.`);
  for (const noveltyId of state.activeSlice.expectedSemanticDeltas.noveltyIds) {
    if (!citedNovelty.has(noveltyId)) error(checked.results, "GROUNDING_RECONCILIATION_NOVELTY_MISSING", "evidence.md", `${sliceId} does not reconcile expected novelty ${noveltyId}.`);
  }
  for (const item of state.activeSlice.expectedSemanticDeltas.compatibilityCases) {
    if (!citedCases.has(item.case)) error(checked.results, "GROUNDING_RECONCILIATION_COMPATIBILITY_MISSING", "evidence.md", `${sliceId} does not reconcile compatibility case ${item.case}.`);
  }
  if (semanticBlockReasons.length > 0) {
    markReGroundRequired(checked.changeDir, state, semanticBlockReasons);
    for (const reason of semanticBlockReasons) error(checked.results, "GROUNDING_RECONCILIATION_UNPLANNED_DELTA", "evidence.md", reason);
    return { ...checked, ok: false, action: "slice-reconcile", state, wrote: true, reGroundRequired: true };
  }
  if (hasErrors(checked.results)) return { ...checked, ok: false, action: "slice-reconcile", wrote: false };
  const completedAt = new Date().toISOString();
  state.reconciliations.push({
    sliceId,
    completedAt,
    planFingerprint: state.activeSlice.planFingerprint,
    startCheckpointFingerprint: state.activeSlice.startCheckpointFingerprint,
    deltaFingerprint: fingerprint(deltas),
    changedSurfaces: deltas.map((item) => item.path),
    implementationDisposition: state.activeSlice.expectedSemanticDeltas.implementationDisposition,
    evidenceFingerprint: fingerprint(rows),
  });
  state.status = "reconciled";
  state.continuationBaseline = checked.workspace;
  state.activeSlice = null;
  state.blockedReasons = [];
  writeState(checked.changeDir, state);
  return { ...checked, ok: true, action: "slice-reconcile", state, reconciliation: state.reconciliations.at(-1), wrote: true };
}

function resolveChange(projectRoot, target) {
  const raw = String(target || "").trim().replace(/\\/g, "/");
  if (!raw || path.isAbsolute(raw) || /^[A-Za-z]:/.test(raw) || raw.split("/").some((segment) => !segment || segment === "." || segment === "..")) {
    throw new Error("--change must be a contained repository-relative active change path");
  }
  return path.resolve(projectRoot, ...raw.split("/"));
}

function printReport(report, json) {
  if (json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return;
  }
  process.stdout.write(`${report.ok ? "PASS" : "FAIL"} grounding ${report.action || report.phase || "proposal"} ${report.changeDir || ""}\n`);
  for (const item of report.results || []) process.stdout.write(`${item.severity.toUpperCase()} ${item.code} ${item.file}: ${item.message}\n`);
  if (report.ok && report.groundingFingerprint) process.stdout.write(`fingerprint: ${report.groundingFingerprint}\n`);
}

function runGroundingCommand(argv = process.argv.slice(2), options = {}) {
  const [action] = argv;
  if (!new Set(["prepare", "check", "slice-start", "slice-invalidate", "slice-restore", "slice-reconcile"]).has(action)) throw new Error("grounding action must be prepare, check, slice-start, slice-invalidate, slice-restore, or slice-reconcile");
  const allowed = new Set(["prepare", "check", "slice-start", "slice-invalidate", "slice-restore", "slice-reconcile", "--change", "--phase", "--slice", "--reason", "--json"]);
  const valued = new Set(["--change", "--phase", "--slice", "--reason"]);
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (!allowed.has(value) && !valued.has(argv[index - 1])) throw new Error(`Unknown grounding argument: ${value}`);
  }
  const valueAfter = (flag) => {
    const index = argv.indexOf(flag);
    return index === -1 ? "" : argv[index + 1];
  };
  const phase = valueAfter("--phase") || (action.startsWith("slice-") ? "apply" : "proposal");
  if (!new Set(["proposal", "apply", "verify"]).has(phase)) throw new Error("grounding --phase must be proposal, apply, or verify");
  if (action.startsWith("slice-") && phase !== "apply") throw new Error("grounding slice actions always use apply phase");
  if (action === "prepare" && phase === "verify") throw new Error("grounding prepare does not support verify phase");
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const changeDir = resolveChange(projectRoot, valueAfter("--change"));
  const sliceId = valueAfter("--slice");
  if (action.startsWith("slice-") && !sliceId) throw new Error("grounding slice actions require --slice <slice-id>");
  if (action === "slice-invalidate" && !valueAfter("--reason")) throw new Error("grounding slice-invalidate requires --reason <text>");
  let report;
  if (action === "prepare") report = phase === "apply" ? prepareGroundingState(changeDir, { projectRoot }) : prepareGroundingLock(changeDir, { projectRoot });
  else if (action === "check") report = checkGroundingArtifacts(changeDir, { projectRoot, phase, requireReady: true });
  else if (action === "slice-start") report = startGroundingSlice(changeDir, sliceId, { projectRoot });
  else if (action === "slice-invalidate") report = invalidateGroundingSlice(changeDir, sliceId, valueAfter("--reason"), { projectRoot });
  else if (action === "slice-restore") report = restoreGroundingSlice(changeDir, sliceId, { projectRoot });
  else report = reconcileGroundingSlice(changeDir, sliceId, { projectRoot });
  report.phase = phase;
  report.changePath = path.relative(projectRoot, changeDir).replace(/\\/g, "/");
  printReport(report, argv.includes("--json"));
  return report.ok ? 0 : 1;
}

if (require.main === module) {
  try {
    process.exitCode = runGroundingCommand();
  } catch (commandError) {
    process.stderr.write(`${commandError.message}\n`);
    process.exitCode = 2;
  }
}

module.exports = {
  checkGroundingArtifacts,
  invalidateGroundingSlice,
  parseGroundingContract,
  prepareGroundingLock,
  prepareGroundingState,
  reconcileGroundingSlice,
  restoreGroundingSlice,
  runGroundingCommand,
  startGroundingSlice,
  workspaceDelta,
  workspaceObservation,
};
