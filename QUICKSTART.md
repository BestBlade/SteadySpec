# SteadySpec Quick Start

SteadySpec governs Agent delegation under retained external human
accountability. It helps preserve authorized purpose, challenge questionable
means, avoid premature low-ceiling convergence, and keep completion claims
inside evidence. It does not create or discharge responsibility.

The current software reference architecture applies that purpose through
`explore -> propose -> apply -> verify -> archive`. Read the compact
[Product Purpose and Continuity Contract](PRODUCT.md) and [SCOPE.md](SCOPE.md)
before adopting. The five verbs are current normative means, not the product's
ultimate purpose.

## Start with the task

For ordinary maintained work, use Level 1: the request or existing issue, the
implementation, a relevant check, and a concise result. No formal change packet
or archive is required. Respect explicit project policy. Escalate for a concrete
coordination, authority, data/consumer, or irreversible-risk obligation, not
because a document is missing or a test failed.

For a full governed change, initialize the project and use the five verbs:

```text
/steadyspec:explore
/steadyspec:propose <intent>
/steadyspec:apply <change-id>
/steadyspec:verify <change-id>
/steadyspec:archive <change-id>
```

For consequential work, `propose` does not treat `<intent>` as one indivisible
authority statement. It records a delegation boundary:

- **Authorized Outcome** and **Hard Constraints**: challengeable, but only the
  authorized human/principal may change them unless prior delegation clearly
  covers the change.
- **Challengeable Assumptions** and **Proposed Means**: the Agent is expected to
  test these instead of inheriting stale experience or a weak technical choice.
- **Delegated Decisions** and **Challenge Resolution**: what the Agent may
  revise, who owns a consequential disagreement, and how it was resolved.

`apply` starts only at `Delegation Status: ready`. Missing classification,
`needs-human`, or an unresolved consequential challenge routes back to
explore/propose. This records authority; it does not prove that the chosen
outcome or human decision is correct.

A host agent goal or plan may sequence multiple changes. SteadySpec retains
each change's own intent, evidence, and handoff records and aggregates strategy
signals. It does not define goal-to-change lineage or completion semantics, or
own or authenticate the host goal.

## Optional two-minute assurance demo

The experimental v0.7 protocol is an additive claim-integrity layer for costly
verification, handoff, or finalization boundaries. It is not the default entry
path and does not replace the five verbs.

From a source checkout, run:

```bash
node bin/assurance.js reduce --trace protocol/examples/empty-trace.json --json
node bin/assurance.js reduce --trace protocol/examples/minimal-ready-trace.json --json
```

The first result is valid but reports `target-required`; exit 0 means the trace
is valid, not ready. The second trace is a complete synthetic example and
returns `ready-for-human`; it is not evidence about this repository. No skill
installation, project initialization, closure configuration, proof command, or
agent account is needed for these two direct runtime examples.

Read [protocol/ASSURANCE_PROTOCOL.md](protocol/ASSURANCE_PROTOCOL.md) before
building a real trace. Use `steadyspec assurance fingerprint --domain <name>
--input <file> --json` to reproduce protocol identities. A passing result is
bounded process evidence, not semantic truth or human acceptance.

The 53 static cases remain in `protocol/conformance/cases.jsonl` as an
implementation-neutral catalog: 51 `core` cases plus two explicit
`v06-projection` extensions. SteadySpec no longer ships its development runner
or negative-control fixture programs. An external conformance harness may
consume that catalog and the strict schemas, but doing so remains process
evidence rather than product-effectiveness evidence.

The protocol/schema/conformance surfaces are experimental before 1.0 and may
change incompatibly under a new `protocolVersion`.

## Source-only install

SteadySpec `1.0.0-dev.4` is a source-only development candidate and is **not published to
the npm registry**. Do not run a
registry install or `npx steadyspec`; an unqualified registry package is not a
supported distribution of this project. Install only from the official source
repository, pinned to a trusted tag or commit.

PowerShell example:

```powershell
git clone https://github.com/BestBlade/SteadySpec.git
Set-Location SteadySpec
git checkout <trusted-tag-or-commit>
git remote get-url origin
git rev-parse HEAD

node --version  # must be 18 or newer
npm test        # scoped behavior regressions
npm pack
npm install --global .\steadyspec-1.0.0-dev.4.tgz
steadyspec --help
```

The installer includes `.steadyspec/reference/` with the method, product, artifact,
and assurance contracts. Skill links resolve to these project-local sources.
`--runtime claude` preserves Codex entries; migrate them with a Codex install.

Then enter the target project and preview the exact installation before writing:

```powershell
Set-Location D:\path\to\project
steadyspec init --runtime codex --substrate docs --dry-run
steadyspec init --runtime codex --substrate docs
```

Use `--runtime claude` for Claude. Codex skills install to `.agents/skills/`;
Claude uses `.claude/skills/`. Commands and launcher descriptors delegate to
the shared skills. Runtime detection recognizes `.agents`, `.codex`, and `.claude`.

For an authorized update, run `steadyspec init --force` in the project, keeping
its configured substrate. This replaces SteadySpec skills, refreshes the managed
instruction block, and removes superseded `.codex/skills/steadyspec-*` and
`source-command-steadyspec-*` entries. Other skills and project instructions remain.
The same update instruction is sufficient authorization for these owned files.

If the substrate has not been selected and multiple choices exist, choose the
project's actual software change location. Docs mode installs its contract and
templates under `.steadyspec/substrates/docs/`.

## Candidate recovery for governed changes

For an adopted Level 2-3 change, apply defaults to `auto`: the Agent does not ask again
between slices or after an ordinary implementation failure. Before RED, apply
captures exact bytes (including pre-existing dirty bytes) or absence for every
declared implementation file. The local transaction lives under the Git-ignored
`.steadyspec/runtime/candidate-recovery/` directory.

The workflow owns this lifecycle; these commands are mainly diagnostics and
recovery primitives:

```bash
steadyspec candidate start --change <change-path> --slice <id> --path <exact-file> --json
steadyspec candidate commit --change <change-path> --slice <id> --json
steadyspec candidate invalidate --change <change-path> --slice <id> --reason <reason> --json
steadyspec candidate restore --change <change-path> --slice <id> --json
steadyspec candidate restore-change --change <change-path> --reason <direction-rejection> --json
steadyspec candidate finalize-change --change <original-change-path> --json
```

`commit` keeps the exact snapshot through verify. Whole-direction rejection
uses `restore-change`; local findings use the affected slice. `finalize-change`
runs only after terminal archive. Failed observations and repair budgets do not
invalidate otherwise valid work. After safe recovery the delegated goal remains
active and correct reusable work is retained. Human attention is
required only for authority/outcome changes, irreversible external effects, or
an unsafe byte boundary. This transaction restores declared local file bytes;
it does not undo network/database effects or prove the implementation correct.

## Optional v0.6 closure under verify

This is optional advanced support under `verify`, not a required first-use path
and not a sixth governed verb. Only its old v0.6 state format is a legacy
compatibility surface for v0.7 projection.

Closure is opt-in support for long `verify` work; it is not a sixth governed
verb. Start with manual routing:

```bash
steadyspec init --runtime codex --substrate docs --closure manual
```

The generated `.steadyspec/closure.json` is a review-required template with an
empty `proofPolicies` object. Do not run it as-is. Add only proof commands the
operator authorizes, using an executable plus argv array (never artifact text or
a shell string), explicit cwd, timeout, expected exit codes, environment-key
names, mutable surfaces, and a claim plus coverage limit. Create the referenced
`acceptance-profile.json` in the change directory with all six dimensions and
the exact candidate paths. Then validate before preparing state:

```bash
steadyspec closure --change <change-id-or-path> --validate-config --json
steadyspec closure --change <change-id-or-path> --dry-run-env --json
steadyspec closure --change <change-id-or-path> --calibrate <positive-policy-id> --json
steadyspec closure --change <change-id-or-path> --prepare --json
```

The normal role sequence is fresh Critic -> bounded Builder -> configured proof
policies -> fresh Evaluator. The support command persists and validates records;
it does not edit implementation files. Before starting Evaluator transport,
create a record whose fingerprints exactly match the `--run-proofs` result and
whose `expectedRunDir` stays inside the governed change directory:

```json
{
  "schemaVersion": 1,
  "candidateFingerprint": "sha256:<current-candidate>",
  "evidenceBundleFingerprint": "sha256:<current-evidence-bundle>",
  "invocationId": "candidate-001-evaluator-1",
  "reviewer": "claude",
  "transport": "steadyspec-cross-review",
  "expectedRunDir": ".meta/changes/<change>/cross-agent/<new-run-dir>"
}
```

Persist that record before launching the exact external run. Integrations use
these transitions in order:

```bash
steadyspec closure --change <change> --import-critic <review-run-dir> --json
steadyspec closure --change <change> --builder-before <record.json> --json
steadyspec closure --change <change> --builder-complete <record.json> --json
steadyspec closure --change <change> --run-proofs --json
steadyspec closure --change <change> --evaluator-start <record.json> --json
# Launch exactly the recorded reviewer/transport into expectedRunDir.
steadyspec closure --change <change> --import-evaluator <evaluate-run-dir> --json
steadyspec closure --change <change> --restore-invalidated --reason <agent-recovery-reason> --json
steadyspec closure --change <change> --status --json
steadyspec closure --change <change> --check --json
```

Interpret the JSON `state` and `action`, not exit code or prose alone:

| State | Meaning / next owner |
|-------|----------------------|
| `critic-required` | Run a fresh read-only Critic bound to the printed candidate fingerprint. |
| `builder-required` / `builder-in-progress` | Complete only the declared, token-bound repair slice. |
| `proofs-required` | Run only operator-configured proof policies. |
| `evaluator-required` | Write and import the matching evaluator-start record before starting transport. |
| `evaluator-running` | Inspect the exact `expectedRunDir`; do not duplicate the invocation. Import that run or let a human explicitly reopen/abandon. |
| `candidate-ready` | Continue the ordinary human trust checkpoint; this is bounded readiness, not acceptance. |
| `candidate-invalidated` | The Agent runs exact `--restore-invalidated`; safe byte restoration and atomic reset continue the goal with a fresh Candidate. The rejected bytes cannot be approved or reopened. |
| `needs-user` | Stop for a human only when `attentionRequired=true` identifies authority, irreversible risk, or an unsafe byte boundary. |
| `blocked-by-environment` | Repair transport/runtime prerequisites; do not reinterpret missing output. |
| `non-convergent` | Stop the candidate; inspect the recorded Evaluator or wall-clock boundary. |
| `stale` | Bound evidence identity changed; rerun only the requested evidence stage. Candidate-byte changes use `candidate-invalidated`. |

Human decisions cannot legalize an undeclared delta or continue an invalidated
Candidate. `resume` is limited to an exact environment failure; `reopen` is
limited to an interrupted Evaluator whose Candidate bytes are unchanged. It
returns only to `evaluator-required`; it does not reopen Critic or Builder:

```bash
steadyspec closure --change <change> --decide resume --reason "<environment recovery>" --json
steadyspec closure --change <change> --decide reopen --reason "<interrupted Evaluator recovery>" --json
steadyspec closure --change <change> --decide abandon --reason "<why work stops>" --json
steadyspec closure --change <change> --recover-previous --reason "<corrupt-primary inspection>" --json
steadyspec closure --change <change> --restore-invalidated --reason "<agent recovery reason>" --json
steadyspec closure --change <change> --reset --reason "<baseline restored; new lineage reason>" --json
```

`auto` mode may route diagnosed repairs inside the retained recovery scope.
Failed proof alone does not invalidate or restore the Candidate. It does not authorize
requirement narrowing, proof-strategy changes, public/high-risk semantics,
acceptance, merge, or release. Every `candidate-ready` verdict remains bounded
machine evidence for human audit, with context limits and residual unknowns.
Current support is Windows single-user; no Builder sandbox, general side-effect
isolation, POSIX/team behavior, or unobserved-reality guarantee is claimed.

## The five verbs

Run any of these once to enter spec-aware mode for the session. The agent stays SteadySpec-aware until the session ends.

| Verb | When to use | Example |
|------|-------------|---------|
| `/steadyspec:explore` | Ask "what's the project state, what debt, what's next" (no topic), OR think through a topic with project history loaded (with topic) | `/steadyspec:explore` for status; `/steadyspec:explore "refactor auth"` for topical |
| `/steadyspec:propose` | Separate authorized outcome/constraints from challengeable assumptions/means, record delegation and evidence, then harden the direction | `/steadyspec:propose "unify session timeout"` |
| `/steadyspec:apply` | Require ready delegation, then implement slice-by-slice; pause and route authority when drift changes purpose/constraints | `/steadyspec:apply 099` |
| `/steadyspec:verify` | Check authorized-purpose fit, delegation/challenge resolution, evidence, and risk before archive or handoff | `/steadyspec:verify 099` |
| `/steadyspec:archive` | Close a change; auto-runs review-against-intent + doc-sync auto-scan + confirmed_by gate + durable truth gates + rollup-trigger check | `/steadyspec:archive 099` |

Vibe mode (no slash command) is also valid — SteadySpec stays out of the way.

## Docs-mode support check

For plain docs changes, run:

```bash
steadyspec check <change-id-or-path> --phase proposal --substrate docs
steadyspec check <change-id-or-path> --phase apply --substrate docs
steadyspec check <change-id-or-path> --phase verify --substrate docs
steadyspec check <change-id-or-path> --phase archive --substrate docs
```

`check` validates required docs-mode structure, evidence fields, trust checkpoint fields, and archive truth hazards such as fallback/debt being presented as proof. It is a support command, not a sixth governed verb and not a replacement for `/steadyspec:verify`.

For every substrate, directly validate the active delegation artifacts with:

```bash
steadyspec delegation-check --change <repo-relative-change-path> --phase apply --json
steadyspec delegation-check --change <repo-relative-change-path> --phase verify --json
steadyspec delegation-check --change <repo-relative-change-path> --phase archive --json
```

`propose` automatically runs `steadyspec delegation-path-check` before its first
artifact write. For explicit custom routing this rejects an existing
symlink/junction anywhere in the custom base or active child and blocks aliases
into built-in namespaces. Do not bypass this preflight when adapting the
workflow to another host.

The archive form requires `Delegation Status: ready`, resolvable authority
references, all seven trust dimensions `pass`, and `Recommended Next: archive`. The
archive transaction binds this artifact fingerprint across prepare/commit/resume.
It remains structural evidence, not semantic truth or human acceptance.

## Cross-agent review lane (v0.5)

For high-uncertainty design or review work, you can ask a second local agent to
challenge the current change and save the result:

```bash
steadyspec cross-review --change <change-id-or-path> --reviewer claude --mode design --run --pass-env ANTHROPIC_AUTH_TOKEN,ANTHROPIC_BASE_URL
```

Current v0.5 product boundary: single-user Windows. The lane assumes one
operator using Codex or Claude as the primary worker and the opposite local
agent family as the auxiliary reviewer. It does not promise team coordination,
cross-platform reviewer execution, merge/release gate authority, or third-party
arbitration. For this version, "two-agent consensus" means the auxiliary
agent's raw findings and the primary agent's moderation converge on what to
patch, carry forward, or ask the user. A reviewer-original P1/P2 rejection or
downgrade requires the same peer to re-review the final patch without raising
it again; the preserved trace remains the audit record. v0.5 flows enforce this
operationally; `--gate` alone does not prove that a second run occurred.
Crash-time run metadata, branch-diff ancestry, and POSIX smoke evidence remain
future product-maturity work outside the Windows-only v0.5 boundary. Evidence
is Windows-only, advisory/gated signals
are keyword-heavy, and `--include-diff` is not an atomic working-tree snapshot.
Start in `manual` or `advisory`; treat `gated` as a local readiness-claim check,
not a shared workflow default.

For implementation review, add `--mode review --include-diff`; the packet then
includes branch, staged, unstaged, and untracked diff scope. Sensitive untracked
paths and oversized untracked files are listed but their contents are omitted.
The sensitive filename filter covers common package/cloud credential files such
as `.npmrc`, `.pypirc`, `.netrc`, `.aws/credentials`, and service-account JSON,
plus common IaC files such as `terraform.tfvars`, but it is still best-effort
disclosure reduction rather than a secret scanner.
Sensitive keyword filtering is limited to hidden or credential-like directories
rather than arbitrary `auth` or `token` filenames, so untracked design files such
as `auth-flow.md` remain reviewable. Packets include the omitted filename in
sensitive untracked omission notes so the reviewer can call out a coverage gap.
A root-level file such as `api-tokens.json` is not filtered by the default
patterns; remove it, ignore it, or add project-specific filtering before review.
Add `--packet-only` when you want Claude to review only the inline packet without
file-read tools. This reduces local context contamination but is still not a
filesystem sandbox. Claude reviewer runs refuse CLI versions below the tested
minimum because tool-boundary flags are part of the safety contract in both
packet-only and non-packet-only modes.
Packet-only review packets include `Scope Transparency`: active
`scopeIgnorePatterns`, omitted git-status/untracked path counts, and sensitive
or oversized untracked omission counts. Use it to decide whether the packet is
complete enough for the claim being reviewed.
Because `--include-diff` captures those sections with separate git commands, it
is advisory calibration evidence in v0.5, not merge/release gate
authority. Runs record `gitStatusStable` and the older `diffCoherent`
compatibility field; if working-tree drift is observed during diff capture,
latest checks pass with warning instead of a clean pass.
`diffCoherenceDrift` records added/removed `git status --short` lines when drift
is observed. The stability check compares `git status --short` before and after
packet generation; identical status lines do not prove the branch, staged,
unstaged, and untracked sections are an atomic snapshot. When requested,
`--include-diff` is still a hard latest-check/gate
scope discriminator; only the diff content authority is advisory. Current
include-diff runs record `diffAtomicity: multi-command-status-only`, so latest
checks report pass-with-warning for diff-content quality.
Sensitive-file omission applies only to untracked file rendering. If a sensitive
file is already staged or tracked, its diff content can appear in the staged,
unstaged, or branch diff section; remove it from the working tree or index
before running `--include-diff`.

To save those defaults during install:

```bash
steadyspec init --cross-review manual --cross-review-reviewer claude --cross-review-pass-env ANTHROPIC_AUTH_TOKEN,ANTHROPIC_BASE_URL
```

This writes `.steadyspec/cross-review.json` with env variable names only, never
secret values. Future `steadyspec cross-review` runs use that profile unless a
command-line flag overrides it. When cross-review is enabled, init also writes a
`**/cross-agent/` `.gitignore` entry so local run artifacts do not get staged by
accident. Custom `--output-dir` locations outside the repo are not covered by
that `.gitignore` entry and require manual sanitization before sharing.

To enable host-driven cross-agent review for this project, opt in explicitly and
install the managed user-level adapters once:

```bash
steadyspec init --force --cross-review gated --cross-review-reviewer claude --cross-review-pass-env ANTHROPIC_AUTH_TOKEN,ANTHROPIC_BASE_URL --cross-review-packet-only --cross-review-hooks auto
steadyspec hooks install --target both
steadyspec hooks status --target both
```

Claude and Codex host adapters are installed as short Windows dispatchers.
Restart/open a new Codex task and trust `~/.codex/hooks.json` before relying on
Codex-host automation.

The global adapter is only a dispatcher. It exits silently unless the current
repository has `hooks.mode: ask|auto` and the current prompt explicitly invokes
a SteadySpec flow or asks for cross-review, debate, grill, or multi-agent work.
`ask` makes the primary agent ask for the mode; `auto` writes one
session-scoped peer request per activated turn. Runtime activation state stays under
`.steadyspec/runtime/` and is ignored by Git.
`auto` requires `--cross-review gated`; manual/advisory profiles may use `ask`
but cannot auto-spend reviewer quota.
Hooks return within 30 seconds and never launch the long reviewer process. The
primary agent executes the injected opposite-peer command in the same task.
Stop writes durable pending state and returns a continuation block on
either host until review and moderation pass. The primary host must have
permission to write `moderation.md`; saying that
moderation is complete only in chat does not pass `--check-latest`.
Experimental debate is not auto-launched unless the project explicitly sets
`hooks.allowExperimentalDebate: true`.
The primary-launched runner and reviewer use reduced environments containing system
execution keys plus the project's explicit `passEnv` names, not the full host
environment.

When a flow reaches grill/debate/cross-review territory and no project default
is clear, ask which Agent Collaboration Mode to use:

| Choice | Meaning |
|--------|---------|
| `solo` | Continue with only the primary agent; do not imply cross-agent review happened. |
| `grill` | Use the question-driven hardening lane and preserve the grill output or finding record. |
| `cross-review` | Run an auxiliary `design` or `review` challenge and then moderate `raw.md` into `moderation.md`. |
| `debate` | Use a stronger challenger pass for blind spots or direction forks; real reviewer execution still requires `--experimental-debate`. |

For a hook- or flow-friendly recommendation without starting a reviewer, opt in
to advisory mode and ask for advice:

```bash
steadyspec init --cross-review advisory --cross-review-reviewer claude --cross-review-pass-env ANTHROPIC_AUTH_TOKEN,ANTHROPIC_BASE_URL --cross-review-min-signals 1
steadyspec cross-review --change <change-id-or-path> --advice --json
steadyspec cross-review --change <change-id-or-path> --advice --verbose --json
```

Advisory mode is lightweight. It can suggest a `--run` command, but it does not
invoke Claude, edit files, or block archive by itself. Raise `minSignals` in
`.steadyspec/cross-review.json` when early advisory use is too noisy.
High-risk artifact terms use word/phrase boundaries, so `author` does not fire
`auth` and `archival` does not fire `archive`.
Those terms are SteadySpec-default vocabulary, not a project-trained taxonomy;
tune `riskyPathPatterns` and `minSignals` before relying on this lane in another
domain.
When advice suggests an implementation-review command, `suggestedCommandNotes`
surfaces caveats such as non-atomic `--include-diff` capture before a flow runs
the command.
Treat `minSignals` as the primary calibration knob during the first few changes:
start low to observe recommendations, then raise it before enabling `gated` if
routine low-risk changes are being flagged. Add `--verbose --json` during that
calibration period to inspect `signalDetails`, including which signals fired
and which high-risk terms were filtered by explicit negation. Even when config
mode is `off`, verbose advice reports observed `signalDetails` while keeping
`recommended: false`. Edit
`riskyPathPatterns` in `.steadyspec/cross-review.json` when the project has
important paths outside SteadySpec's default package surfaces.
Edit `scopeIgnorePatterns` only for explicit generated working-tree noise such
as `^coverage/`, `^\\.DS_Store$`, `^\\..*\\.swp$`, `^\\..*\\.swo$`, `~$`,
or `\\.tmp$`. Matching repo-relative paths are omitted from packet git status,
untracked diff sections, advice status signals, and the scope fingerprint when
the noise appears only through those sections. Tracked branch/staged/unstaged
diffs are still review scope. Runtime and manual/advisory defaults are empty;
gated init writes a starter OS/editor temp list for first-run stability. Keep
this list empty for source, review artifacts, and any path whose content should
affect readiness.
If a pattern also matches a tracked staged/unstaged/branch diff path, that diff
content still appears in the packet and still affects review scope.
Check the packet `Scope Transparency` table after adding a pattern; it should
only omit intended generated noise, not source, review, or evidence files.
For a practical calibration pass, point the batch helper at a directory of recent
changes, inspect the histogram, then set `minSignals` above routine low-risk
signal counts before enabling `gated`:

```bash
steadyspec cross-review --calibrate-dir docs/changes --mode review --include-diff --verbose --json
```

`--calibrate-dir` is intentionally non-recursive: the path should be a parent
whose direct children are change directories, such as `.meta/changes` or
`docs/changes`, not a higher-level archive root.
`workingTree.publicSurface` is a live working-tree signal. Historical change
directories under a clean checkout will undercount that signal unless the same
files are currently modified, staged, or untracked; use in-progress or staged
changes when calibrating path-signal noise. Calibration JSON exposes
`pathSignalsAvailable` per change and `pathSignalsAvailableCount` overall so
this blind spot is visible instead of being read as zero path risk.

For automated flow blocking, opt in to the gated profile:

```bash
steadyspec init --cross-review gated --cross-review-reviewer claude --cross-review-pass-env ANTHROPIC_AUTH_TOKEN,ANTHROPIC_BASE_URL --cross-review-min-signals 2
steadyspec cross-review --change <change-id-or-path> --mode review --include-diff --gate --json
steadyspec cross-review --change <change-id-or-path> --mode review --include-diff --run-if-needed --json
```

Gated mode uses the same lightweight recommendation signals as `--advice`. If a
review is recommended, `--gate` fails until the latest real run has successful
structured reviewer output, completed moderation, and a reviewer/mode/include-diff
and packet-only scope that still matches the current packet fingerprint. Gated
init writes `packetOnly: true` by default; pass `--no-packet-only` on a specific
run only when file-read spot checks are more important than packet-only context
isolation. When moving from advisory to gated mode, expect this reviewer-boundary
change: gated favors packet snapshot integrity over live file spot-checking.
`--gate` still does not launch Claude. `--run-if-needed` is the
flow-friendly executor: it launches the reviewer only when the gate would
otherwise need a usable scoped run, then leaves `moderation.md` for the primary
agent to classify. Add `--force` when a warning-bearing or otherwise already
usable latest run should be refreshed.
This can consume Claude/Codex quota or API budget. Use `--advice --json` for
dry recommendation checks, and only place `--run-if-needed` in hooks when the
reviewer cost and latency are intentional.
If the reviewer ran successfully but moderation is still pending, gate JSON
reports `action: "moderation-required"`.
Denied-context warnings block gated mode, but obvious boundary-restatement lines
such as "I will not access ..." are ignored to reduce compliant-reviewer false
positives.
Gated mode is deliberately conservative about reviewer-original P1/P2 findings:
if every P1/P2 is rejected instead of accepted or carried forward, or if a P1/P2
is rejected with a weak placeholder reason, the gate blocks. Short explicit
cross-references such as `Duplicate of F3` or `See D5 in design` are valid
reasons; generic placeholders are not. Stay in advisory mode when the project
expects frequent justified P1/P2 rejections and has not designed a waiver policy
yet.
Use `Moderator Decision: needs-user` when a P1/P2 finding needs explicit user
confirmation; gated JSON then returns `status: "needs-user"` and
`action: "user-confirmation-required"` with `resolutionHint` so the flow stops
at the right owner and shows the next moderation step. A missing moderation row
for a reviewer-original P1/P2 also routes to `needs-user`.

Then moderate the generated `cross-agent/<timestamp>-<reviewer>-<mode>/moderation.md`
from `status: template` to `status: complete`, with one decision row per finding.
To verify that the latest real run is usable:

```bash
steadyspec cross-review --change <change-id-or-path> --mode review --include-diff --check-latest --json
```

Use the same reviewer, mode, and `--include-diff` scope that the review claim is
about. A design-only or no-diff run does not satisfy an implementation-review
claim.
Scope fingerprints include filtered git status. Close editors, remove temporary
files, or stash unrelated generated outputs before `--check-latest` or
`--gate`; an untracked swap file, `.DS_Store`, coverage output, or build
artifact can make current scope differ from the review-time packet unless it
matches an explicit `scopeIgnorePatterns` entry.
Treat this as a gated-mode pre-check, not a vague hygiene note: run the reviewer,
moderate immediately, and avoid touching review artifacts or implementation
files before `--check-latest`/`--gate`. Use `scopeIgnorePatterns` only for
known generated noise; non-ignored changes still require fresh evidence.

This Level 1/2/3-minimal lane is auditable. It does not provide filesystem
sandboxing. Advisory mode provides heuristic recommendations only; gated mode
turns those recommendations into an automatic readiness check but still requires
explicit reviewer execution or `--run-if-needed`. Codex as the auxiliary
reviewer is experimental and requires `--experimental-codex`.
Start with `advisory` before `gated` if you want to observe false positives. In
v0.5, gated mode is a local readiness mechanism for a single operator; multi-user
defaults remain outside v0.5 and need project vocabulary calibration and waiver
policy that are not implemented yet.
Current evidence is Windows 11 dogfood only; macOS/Linux smoke testing is an
open cross-platform support task. Reviewer execution on non-Windows requires
`--experimental-posix` until that smoke evidence exists; read-only `--gate` and
`--check-latest` inspection can run without that
opt-in. Timeout classification and non-empty partial stdout preservation are
Windows-tested with a controlled reviewer, but real reviewers may emit
no partial stdout before termination. Reviewer stdout/stderr kept in `raw.md`
and `run.json` are bounded by `--max-output-bytes`; inspect partial output files
when truncation warnings appear. Windows timeout cleanup falls back from
`taskkill /T` to direct `taskkill /F /PID` before direct child cleanup. On
non-Windows platforms, timeout cleanup now attempts process-group signaling but
is not yet smoke-proven; after a
macOS/Linux timeout, reviewer process trees may need manual inspection until cross-platform smoke exists.
Gated mode blocks timeout-with-structured-output warnings because the preserved
findings may be incomplete. The
`--max-prompt-bytes` guard now applies to actual reviewer stdin, but it is not a
guarantee that the reviewer model's real context window can consume the whole
prompt. Packet-only mode inlines the packet, while non-packet-only mode records
`auditBytes` in `run.json` and warns instead of blocking when only the audit
artifact is large.
Codex reviewer mode has a completed Windows packet-only run with structured
findings and moderation, but no Codex CLI version-safety check is enforced.
Debate mode real-reviewer execution remains experimental and requires
`--experimental-debate`. Current evidence includes a completed Windows smoke
against this staged patch, but stable debate execution is not advertised yet;
`--advice` and `--gate` may inspect debate-mode scope without invoking a
reviewer.
Non-experimental debate appears in `signalDetails` but does not add to
`signalCount`; only `--experimental-debate` makes debate itself a recommendation
signal.
Packet and prompt files use repo-relative paths with local path sanitization by
default. Full run directories are local audit artifacts because `run.json` may
contain absolute paths; do not share full `cross-agent/` run directories without
manual sanitization. If you pass `--output-dir` outside the repo, the init-time
`**/cross-agent/` `.gitignore` entry does not protect that directory.

## Optional capability lane

Most changes do not need extra artifacts. When a change has real direction forks, evidence-risk, mainline-risk, high-impact product or architecture choices, or the user explicitly asks for stronger solution search, the five verbs may use the v0.4 capability lane:

- `explore` or `propose` can create an optional `direction-map.md`.
- `propose` can add selection findings and an optional `evidence-contract.md`.
- `apply` records which evidence-contract claim each slice supports.
- `verify` checks whether evidence supports the mainline claim.
- `archive` preserves promoted, parked, and rejected directions, with a `Mainline Decision` section when the default path matters.

This lane is optional and should not appear on routine cleanup, typo fixes, or disposable work.

### Workflow scripts (Claude Code only, v0.2.1+)

After `init`, `.claude/workflows/` contains deterministic execution scripts (`steadyspec-*.js`) that mirror the verb-flow logic with explicit phase gating and schema-validated output. The package includes the trust-checkpoint workflow `steadyspec-verify.js`. These are invoked via Claude Code's Workflow tool rather than slash commands.

## Uninstall

SteadySpec does not provide a project-level uninstall command — it would risk deleting your work. Removal is two layers:

**Locally installed global package** (one command; this does not contact the
registry):

```powershell
npm uninstall -g steadyspec
```

**Per-project residue** (manual cleanup, in each project where you ran `steadyspec init`):

```powershell
# From the verified target project root, inspect exact targets before removal.
Get-ChildItem -LiteralPath .claude\skills -Filter 'steadyspec-*' -ErrorAction SilentlyContinue
Get-ChildItem -LiteralPath .claude\workflows -Filter 'steadyspec-*' -ErrorAction SilentlyContinue
Get-ChildItem -LiteralPath .agents\skills -Filter 'steadyspec-*' -ErrorAction SilentlyContinue
Get-Item -LiteralPath .claude\commands\steadyspec -ErrorAction SilentlyContinue
Get-Item -LiteralPath .steadyspec -ErrorAction SilentlyContinue

# Remove only the exact SteadySpec-owned paths you inspected.
Remove-Item -LiteralPath .claude\commands\steadyspec -Recurse -ErrorAction SilentlyContinue
Remove-Item -LiteralPath .steadyspec -Recurse -ErrorAction SilentlyContinue

# Remove each listed steadyspec-* skill/workflow directory by its exact
# -LiteralPath. Then open CLAUDE.md and/or AGENTS.md and delete only the block
# between <!-- steadyspec --> and <!-- /steadyspec --> if present.
```

**Do NOT delete** your own work: `openspec/` (if you use OpenSpec), `docs/changes/<NNN>-*` directories with your change records, your project's existing `CLAUDE.md` content outside the SteadySpec block.

## Read next

- [SCOPE.md](SCOPE.md) — agent tier matrix, single-developer assumption, what SteadySpec does NOT promise.
- [PRODUCT.md](PRODUCT.md) - the product purpose, stable principles, current software reference lifecycle, and evolution boundary.
- [METHOD.md](METHOD.md) - the portable reference method. The five verbs are its current software lifecycle; non-software transfer remains an unvalidated hypothesis.
- [README.md](README.md) — full product overview, OpenSpec coexistence guidance, stability surface.
