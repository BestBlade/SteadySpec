# SteadySpec 快速开始

SteadySpec 在人类仍承担外部现实责任的条件下治理 Agent 委托。它帮助保留
已经授权的目的、质疑可疑手段、避免过早收敛到低上限方案，并让完成声明不
超过证据；它不创造或解除责任。

当前软件参考架构通过 `explore -> propose -> apply -> verify -> archive`
应用这一目的。采用前读[产品目的与连续性合同](PRODUCT.md)和
[SCOPE.md](SCOPE.md)。五个动词是当前规范手段，不是产品的最终目的。

## 从当前任务开始

日常维护默认 Level 1：请求或已有 issue、实现、相关检查、简短结果。不强制创建
proposal、Grounding 包、Candidate 快照、trust-checkpoint 或 archive。用户和项目
明确指定的治理仍然适用；只有实际协调、数据/消费者、权限或不可逆风险才升级。
缺文档或某次测试失败，应先调查，不自行升级流程。

对于完整治理的 change，初始化项目后使用五个动词：

```text
/steadyspec:explore
/steadyspec:propose <意图>
/steadyspec:apply <change-id>
/steadyspec:verify <change-id>
/steadyspec:archive <change-id>
```

对于会产生现实后果的工作，`propose` 不会把 `<意图>` 当作一整块不可拆分的
授权声明，而会记录委托边界：

- **Authorized Outcome（授权结果）** 与 **Hard Constraints（硬约束）**：
  Agent 可以质疑，但除非已有委托明确覆盖变更，否则只能由授权的人/主体修改。
- **Challengeable Assumptions（可质疑假设）** 与 **Proposed Means（建议手段）**：
  Agent 应主动检验，而不是继承过时经验或低上限技术选择。
- **Delegated Decisions（已委托决策）** 与 **Challenge Resolution（质疑处理）**：
  记录 Agent 可以调整什么、重要分歧由谁决定、最后如何处理。

只有 `Delegation Status: ready` 才能进入 `apply`。缺少分类、`needs-human`
或仍有重要质疑未解决时，流程返回 explore/propose。它证明的是决策权如何分配，
不是证明人的选择或授权结果一定正确。

宿主 Agent 的 goal 或 plan 可以串联多个 change。SteadySpec 保存每个 change
自身的意图、证据和交接记录，并汇总策略信号；它不定义 goal 到 change 的
血缘或完成语义，也不拥有或认证宿主 goal。

## 可选的两分钟 Assurance 演示

实验性 v0.7 protocol 是高代价验证、交接或收口边界上的增量声明完整性支持。
它不是默认入口，也不取代五个动词。

在源码 checkout 中运行：

```bash
node bin/assurance.js reduce --trace protocol/examples/empty-trace.json --json
node bin/assurance.js reduce --trace protocol/examples/minimal-ready-trace.json --json
```

第一条输入合法，但状态是 `target-required`；退出码 0 表示 trace 合法，
不是 ready。第二条完整的合成 trace 会得到 `ready-for-human`，但它不是
本仓库正确性的证据。运行这两个直接示例不需要安装技能、初始化项目、
编辑 closure 配置或登录 Agent。
真实 trace 结构见
[ASSURANCE_PROTOCOL.md](../protocol/ASSURANCE_PROTOCOL.md)。

53 个静态 case 仍保留在 `protocol/conformance/cases.jsonl`：51 个 `core`
case，加两个显式 `v06-projection` extension。SteadySpec 不再随产品分发
开发期 runner 和负对照程序。外部黑盒 harness 可以消费这份 catalog 与严格
schema，但其结果仍只是进程合同证据，不是产品有效性证据。

protocol/schema/conformance 在 1.0 前都是实验性表面，可能通过新的
`protocolVersion` 发生不兼容变化。

## 安装

`1.0.0-dev.1` 是仅源码的开发候选，**尚未发布，也没有发布到 npm registry**。
不要运行 registry 安装，也不要使用 `npx steadyspec`。只从官方 GitHub
仓库取得源码并固定到可信 commit，然后验证、打包并安装本地 tarball：

```powershell
git clone https://github.com/BestBlade/SteadySpec.git
Set-Location SteadySpec
git checkout <trusted-tag-or-commit>
git remote get-url origin
git rev-parse HEAD

node --version  # 必须为 18 或更高
npm test        # 只做 CLI 入口 smoke
npm pack
npm install --global .\steadyspec-1.0.0-dev.1.tgz
steadyspec --help
```

然后到你项目的目录下：

```powershell
Set-Location D:\path\to\project
steadyspec init --runtime codex --substrate docs --dry-run
steadyspec init --runtime codex --substrate docs
```

如果由 Agent 协助安装，它必须执行同一组可见命令，并报告 remote URL、
commit SHA、验证结果、tarball 名称和 `steadyspec --help` 结果。发现已有
SteadySpec 文件、runtime/substrate 冲突或需要 `--force` 时，必须停下来
交给人确认，不能把 Agent 辅助安装变成另一条不透明通道。

会自动检测你项目里的 `.claude/` 或 `.codex/`。传 `--runtime claude` 或 `--runtime codex` 手动指定。如果同时有 `openspec/` 和 `docs/changes/`，init 会问你哪个是正式介质（`--substrate openspec` 或 `--substrate docs` 可跳过提问）。docs 模式项目还会安装 `.steadyspec/substrates/docs/` 下的结构契约和模板。

## apply 内部的自动 Candidate 恢复

完整治理的 apply 委托默认使用粘性的 `auto`：切片之间或普通实现失败后不会再次询问
人。RED 之前，apply 会为每个已声明实现文件保存精确字节（包括原有脏字节）或
“不存在”；本地事务位于 Git 忽略的
`.steadyspec/runtime/candidate-recovery/`。

生命周期由 workflow 驱动；下面主要是诊断与恢复原语：

```bash
steadyspec candidate start --change <change-path> --slice <id> --path <exact-file> --json
steadyspec candidate commit --change <change-path> --slice <id> --json
steadyspec candidate invalidate --change <change-path> --slice <id> --reason <reason> --json
steadyspec candidate restore --change <change-path> --slice <id> --json
steadyspec candidate restore-change --change <change-path> --reason <direction-rejection> --json
steadyspec candidate finalize-change --change <original-change-path> --json
```

`commit` 后的精确快照会保留到 verify。局部缺陷、缺少观测或一次修复批次结束，
不自动作废正确工作。方向确实被证伪时恢复对应切片；只有整项方向被否定才使用
`restore-change`，只有 archive 已终态成功后才运行 `finalize-change`。安全恢复后，
Agent 修正被证伪的假设继续，已委托 goal 仍然有效。只有授权/结果变化、不可逆
外部副作用或不安全字节边界才交给人。这个
事务只恢复已声明的本地文件字节，不撤销网络/数据库副作用，也不证明实现正确。

## 可选的 v0.6 verify 闭环

这是 `verify` 下的可选进阶支持，不是首次使用的必经路径，也不是第六个治理
动词。只有旧 v0.6 state format 是供 v0.7 投影的 legacy 兼容表面。

闭环是长任务在 `verify` 阶段的可选支持，不是第六个治理动词。先用 manual 路由安装：

```bash
steadyspec init --runtime codex --substrate docs --closure manual
```

生成的 `.steadyspec/closure.json` 是待审模板，`proofPolicies` 默认为空，不能原样当成可执行证据。操作员必须用 executable + argv 数组、明确 cwd、超时、期望退出码、环境变量名、可变表面，以及 claim/coverage limit 配置获准的 proof；不得从变更文档或 Agent 输出推断 shell 命令。每个变更还要提供配置所引用的 `acceptance-profile.json`，封闭六个验收维度和精确候选路径。

准备状态前先验证配置、环境和至少一条正向 proof policy：

```bash
steadyspec closure --change <change-id-or-path> --validate-config --json
steadyspec closure --change <change-id-or-path> --dry-run-env --json
steadyspec closure --change <change-id-or-path> --calibrate <positive-policy-id> --json
steadyspec closure --change <change-id-or-path> --prepare --json
steadyspec closure --change <change-id-or-path> --status --json
```

正常顺序是新鲜 Critic -> 有界 Builder -> 配置的 proof policies -> 新鲜 Evaluator。支持命令只持久化并校验角色记录，不会替 Builder 修改实现文件。Evaluator 传输开始前，先创建同时绑定当前双指纹和预期运行目录的记录：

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

严格按以下顺序登记调用、启动这一次精确的外部运行并导入：

```bash
steadyspec closure --change <change> --import-critic <review-run-dir> --json
steadyspec closure --change <change> --builder-before <record.json> --json
steadyspec closure --change <change> --builder-complete <record.json> --json
steadyspec closure --change <change> --run-proofs --json
steadyspec closure --change <change> --evaluator-start <record.json> --json
# 仅按记录的 reviewer/transport 启动，并写入 expectedRunDir。
steadyspec closure --change <change> --import-evaluator <evaluate-run-dir> --json
steadyspec closure --change <change> --restore-invalidated --reason <agent-recovery-reason> --json
```

判断下一步时看 JSON 的 `state` 和 `action`，不能只看退出码或自然语言：

| State | 含义 / 下一责任人 |
|-------|-------------------|
| `critic-required` | 运行绑定当前候选指纹的新鲜只读 Critic。 |
| `builder-required` / `builder-in-progress` | 只完成已声明、token 绑定的修复切片。 |
| `proofs-required` | 只运行操作员配置的 proof policies。 |
| `evaluator-required` | 先写入并导入匹配的 evaluator-start 记录，然后才能启动传输。 |
| `evaluator-running` | 只检查精确的 `expectedRunDir`，不得重复启动；导入该运行，或由人明确 reopen/abandon。 |
| `candidate-ready` | 进入普通的人类信任检查点；这是有界就绪，不是接受。 |
| `candidate-invalidated` | Agent 执行精确的 `--restore-invalidated`；安全字节恢复与原子 reset 后，用新 Candidate 继续 goal。失效字节不能被批准或 reopen。 |
| `needs-user` | 只有 `attentionRequired=true` 指向授权、不可逆风险或不安全字节边界时才停下来找人。 |
| `blocked-by-environment` | 修复传输或运行环境，不得改写缺失输出的含义。 |
| `non-convergent` | 停止候选，检查记录的 Evaluator 或 wall-clock 边界。 |
| `stale` | 绑定的证据身份变化，只重跑指定证据阶段；候选字节变化使用 `candidate-invalidated`。 |

人的决定不能把未声明 delta 合法化，也不能继续失效候选。`resume` 只用于精确环境失败，`reopen` 只用于候选字节未变的中断 Evaluator；它只回到 `evaluator-required`，不会重新打开 Critic 或 Builder：

```bash
steadyspec closure --change <change> --decide resume --reason "<环境恢复理由>" --json
steadyspec closure --change <change> --decide reopen --reason "<中断 Evaluator 恢复理由>" --json
steadyspec closure --change <change> --decide abandon --reason "<停止工作的理由>" --json
steadyspec closure --change <change> --recover-previous --reason "<检查损坏主状态>" --json
steadyspec closure --change <change> --restore-invalidated --reason "<Agent 恢复理由>" --json
steadyspec closure --change <change> --reset --reason "<已恢复基线；开启新 lineage 的理由>" --json
```

`auto` 可在保留的恢复范围内继续经过诊断的修正。proof 失败或 Evaluator 要求修复，
不再自动触发回滚。当前证据或结论仍不充分时不能声称完成；越权、不可逆副作用、
无法安全辨认的字节和已约定资源耗尽才需要相应决策。`candidate-ready` 不授予接受、
合并或发布权。Closure 当前仍是 Windows 单用户支持；证据边界见 [EVIDENCE.md](EVIDENCE.md)。

## 五个动词

跑任意一个，本次会话就进入 spec 感知模式。Agent 会保持 SteadySpec 感知直到会话结束。

| 动词 | 什么时候用 | 示例 |
|------|-------------|---------|
| `/steadyspec:explore` | 问"项目什么状态、有什么债、接下来干什么"（无主题），或带着项目历史想一个问题（有主题） | `/steadyspec:explore` 看状态；`/steadyspec:explore "重构认证"` 做主题探索 |
| `/steadyspec:propose` | 把授权结果/硬约束与可质疑假设/建议手段分开，记录委托与证据，再硬化方向 | `/steadyspec:propose "统一会话超时"` |
| `/steadyspec:apply` | 先要求委托边界 ready，再按切片实现；漂移触及目的/约束时暂停并路由权力 | `/steadyspec:apply 099` |
| `/steadyspec:verify` | 在归档或交接前检查授权目的、委托/质疑处理、证据与风险 | `/steadyspec:verify 099` |
| `/steadyspec:archive` | 关一个变更；自动跑产出-意图审查 + 文档同步自动扫描 + confirmed_by 门 + 持久真相门 + rollup 触发检查 | `/steadyspec:archive 099` |

不输命令的 vibe 模式也照常——SteadySpec 不打扰。

## Docs 模式辅助校验

纯 docs 变更可以运行：

```bash
steadyspec check <change-id-or-path> --phase proposal --substrate docs
steadyspec check <change-id-or-path> --phase apply --substrate docs
steadyspec check <change-id-or-path> --phase verify --substrate docs
steadyspec check <change-id-or-path> --phase archive --substrate docs
```

`check` 校验 docs 模式所需的结构、证据字段、信任检查点字段，以及把 fallback/debt 写成 proof 这类 archive truth 风险。它是辅助命令，不是第六个治理动词，也不能替代 `/steadyspec:verify`。

所有 substrate 都可以直接校验当前委托工件：

```bash
steadyspec delegation-check --change <repo-relative-change-path> --phase apply --json
steadyspec delegation-check --change <repo-relative-change-path> --phase verify --json
steadyspec delegation-check --change <repo-relative-change-path> --phase archive --json
```

`propose` 会在第一次写工件之前自动运行 `steadyspec delegation-path-check`。
显式 custom 路由中，只要 custom base 或 active child 存在 symlink/junction，
或者真实路径别名到内置命名空间，该预检就会阻止写入。把工作流适配到其他
宿主时，不要绕过这一步。

archive 校验要求 `Delegation Status: ready`、可解析的授权引用、七个 trust
gate 全部为 `pass`，并且 `Recommended Next: archive`。归档事务会把这组
工件指纹绑定到 prepare/commit/resume。它仍只是结构证据，不是语义真理或
人的最终验收。

## Cross-agent 审查通道（v0.5）

高不确定性设计或实现审查可以显式调用第二个本地 Agent。先从 manual
或 advisory 开始；`gated` 只是一条本地就绪声明检查，不是合并、归档或
发布权限。

```bash
steadyspec cross-review --change <change-id-or-path> --reviewer claude --mode design --run --pass-env ANTHROPIC_AUTH_TOKEN,ANTHROPIC_BASE_URL
steadyspec cross-review --change <change-id-or-path> --mode review --include-diff --advice --json
steadyspec cross-review --change <change-id-or-path> --mode review --include-diff --check-latest --json
```

切换 reviewer 时只显式传递所需的认证变量名；不要继承整个环境。真实
review 会消耗模型配额，并把 raw output、moderation 和 `run.json` 保存为
本地审计记录。packet-only 会内联有界 packet；敏感文件过滤只是降低披露，
不是 secret scanner。当前产品边界仍是 Windows 单用户；同家族或同项目
Agent 的结论只是辅助证据，不是独立真理，也不替人接受风险。完整参数、
校准、gated 和实验性 debate/POSIX 边界见英文
[QUICKSTART.md](../QUICKSTART.md#cross-agent-review-lane-v05)。

## 可选能力通道

大多数变更不需要额外 artifact。当变更存在真实方向分叉、证据风险、主线风险、高影响产品或架构选择，或用户明确要求更强的解法搜索时，五个动词可以使用 v0.4 能力通道：

- `explore` 或 `propose` 可以创建可选的 `direction-map.md`。
- `propose` 可以加入 selection findings 和可选的 `evidence-contract.md`。
- `apply` 记录每个 slice 支持哪个 evidence-contract claim。
- `verify` 检查证据是否真的支持 mainline claim。
- `archive` 保留 promoted、parked、rejected 方向；默认路径重要时写 `Mainline Decision` section。

这个通道是可选的，不应该出现在日常清理、typo 修复或一次性工作上。

### Workflow 脚本（仅 Claude Code，v0.2.1+）

`init` 后，`.claude/workflows/` 包含确定性执行脚本（`steadyspec-*.js`），与动词流逻辑一一对应。显式阶段门控和 schema 会约束输出结构，但不保证执行质量、语义正确或人的接受。当前包包含信任检查点脚本 `steadyspec-verify.js`。这些脚本通过 Claude Code 的 Workflow 工具调用，而非 slash 命令。

## 卸载

SteadySpec 不提供按项目的卸载命令——那可能删掉你的工作。卸载分两层：

**本地安装的全局包**（一条命令；不会访问 registry）：

```powershell
npm uninstall -g steadyspec
```

**项目残留**（手动清理，每个跑过 `steadyspec init` 的项目里）：

```powershell
# 先确认当前目录确实是目标项目根目录，并列出精确目标。
Get-ChildItem -LiteralPath .claude\skills -Filter 'steadyspec-*' -ErrorAction SilentlyContinue
Get-ChildItem -LiteralPath .claude\workflows -Filter 'steadyspec-*' -ErrorAction SilentlyContinue
Get-ChildItem -LiteralPath .codex\skills -Filter 'steadyspec-*' -ErrorAction SilentlyContinue
Get-Item -LiteralPath .claude\commands\steadyspec -ErrorAction SilentlyContinue
Get-Item -LiteralPath .steadyspec -ErrorAction SilentlyContinue

# 只删除已经核对过的 SteadySpec 自有路径。
Remove-Item -LiteralPath .claude\commands\steadyspec -Recurse -ErrorAction SilentlyContinue
Remove-Item -LiteralPath .steadyspec -Recurse -ErrorAction SilentlyContinue

# 对上面列出的 steadyspec-* skill/workflow 目录，逐个使用精确
# -LiteralPath 删除。然后打开 CLAUDE.md 和/或 AGENTS.md，只删除
# <!-- steadyspec --> 与 <!-- /steadyspec --> 之间的块。
```

**别删**你自己的东西：`openspec/`（如果你用 OpenSpec）、`docs/changes/<NNN>-*` 目录（你的变更记录）、CLAUDE.md 里 SteadySpec 标记块以外的内容。

## 接着读

- [ASSURANCE_PROTOCOL.md](../protocol/ASSURANCE_PROTOCOL.md) —— 实验协议的规范状态与边界。
- [v0.7.0 候选证据](../release-evidence/v0.7.0/README.md) —— 可复验命令、结果和未覆盖项。
- [v0.8.0 候选证据](../release-evidence/v0.8.0/README.md) —— Grounding v3、失败回放与待验证的实战边界。
- [SCOPE.md](SCOPE.md) —— Agent 级别矩阵、单开发者假设、SteadySpec 不承诺什么。
- [PRODUCT.md](PRODUCT.md) —— 产品目的、稳定原则、当前软件参考生命周期和演进边界。
- [METHOD.md](METHOD.md) —— 可移植的反漂移方法。五个动词是规范的软件生命周期；领域无关方法还能迁移到软件之外。
- [README.md](README.md) —— 完整产品概览、跟 OpenSpec 怎么共存、稳定性边界。
