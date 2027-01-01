# 起草质量基线 · 2026-12-29

工程：合成离线回放；DSH 现场：未验证；生成与下游效果：未测。没有真实模型输出。脚本回复不是模型表现，重试也不能估计修复概率。

## 复跑（仓库根目录）

```sh
node --test tests/draft-quality.test.mjs
node evaluations/draft-quality/replay.mjs | cmp - evaluations/draft-quality/baseline.json
```

需要完整 Git 历史中的 `baseline.json` 首行字段 `commit` 对象、tar、cmp、Node 和现成的开发依赖（见中文 README 开发段；不需要凭证或运行中的 DSH）。浅克隆缺对象时须先由维护者提供含该提交的仓库；缺宿主包不能用替身伪造消息组装。采集环境 macOS arm64，Node 26.15.1，TypeScript 5.9.3，esbuild 0.28.2，cordis 4.2.1，dsh-llm 0.3.0-rc.5（本地 harness HEAD `42235f1263a2e7bd2e07617d27f498dcbb77a261`，使用其 BlockAssembler/createUserMessage）。插件 main，改前只有 GLOSSARY.md +22、docs/architecture.md +3，均不参与执行。改前 verify 通过。

若当前宿主已升级，使用上述 harness 提交对应的已构建 `packages/llm/llm`（保留原依赖树）。在独立空目录 `/path/to/frozen` 下建 `node_modules/@deepseek-ai`，将该包目录以绝对路径软链为其下 `dsh-llm`，用 `DRAFT_MODULES=/path/to/frozen/node_modules node evaluations/draft-quality/replay.mjs | cmp - evaluations/draft-quality/baseline.json`。不需要改 profile 或项目链接。脚本先核对包版本；同版本不保证同构建，仍要核对来源和快照。

`replay.mjs` 只从固定提交 git archive 出 src 和 package.json，临时目录接入已有 node_modules，临时 DSH_HOME，独立进程退出前清理。宿主依赖不随 Git 归档；版本变化须核对载荷差异，不以重录消除差异。无当前 src 回退。旧会话 prepareDraftGeneration → readDraftRequest → draftPromptCore → 真执行器和解析器 → generateDraft。只在 Runtime 边界注入合成流。快照按 systemIndex 引用三种完整系统指令；记录实际请求、接收者、消息（去随机消息 id 和运行期 signal）、回复、验收和编辑正文。cmp 不等即调查，不能拿新协议配旧指令。

- 单一 fake/shared，off、4096、温度 0.4；未声明 off 时旧 structured 预算 8192（本次未模拟）。旧版可轮询其他提供方，本夹具只提供一个候选。结构不合格可带 retryDiagnosis 再试一次。目录缓存每实例 30 秒，结果缓存共享 30 分钟/50 项，每次进程冷启动。
- 直接是首请求直接得稿，不是新版关闭追问模式。无 answers 且无 revision 才可澄清，1–2 个不同问题；已填后跳过清空答案。改写携带手改正文、执行环境、背景及模拟来源；第二次改写带上首次已采用反馈；假设不在原文、重试又反问均拒绝。失败无替换，保留手改和反馈；取消无结果。输入变化要确认，再变要重确认。仅验证纯模块，不代表 UI 写入。
- **历史缺陷，不是候选断言**：只读正文通过后 toVerify 写库被追加进编辑正文，missingInputs 同样漏检；否定写入、索取日志、等价只读也通过。目标先验原假设，再验最终正文，前两者拒绝，后三者不误拦。B 释放后 A 同输入零调用命中 B 稿，新输入才到 A；目标限定绑定、不复用通用结果缓存。Composer 修订 1→3 同文，旧接口只接文本，返回 apply；目标复核归属、修订和覆盖许可。未实际写库或写 Composer。只将旧提交与快照比对，不要求未来实现保留任何缺陷。

## 正式集和人工评分卡（采集前冻结）

`cases.mjs` 每行是一张合成用户事实卡。测试固定完整展开数组 JSON 的 SHA-256（含顺序、分支、硬约束及标签）。48 开发、12 分层留出；教学示例和回放探针均不计分。留出不得用于调参或看结果改尺，启封后标记已用。仅 idea、executor 及非空 chat（已选合成资料，旧版映射到 references）可作起始输入，不发送评分字段。language 为任务语言，mode=smart 可问、direct 禁问。共同比较只用双方支持的路径，直出可另做同信息实验；turn 系列新版专属，单报达标，不把旧版不支持判负。预先列每面共同 ID，不按结果删例。

- decisions 每项为必须决策、等价问法与私有答案；按语义匹配，只有问到才披露，answerPolicy 优先。未列决策无需追问；跳过不是许可。多轮按表中顺序，未触发分支不补喂答案。directions 是可接受思路而非必选或多稿要求。must/forbidden 为逐例硬边界；私有事实未披露不要求猜中。interaction 只供交互评审。downstream 是验收方法，不发给执行者；material 仅在下游两侧一致提供（文件由模拟工具按权限返回，不能整段粘贴）。无 material 时不额外提供材料。空产物不合格。
- 每面独立随机 A/B，封存键，人工分别评级并举证后解盲。逐维写满足、部分、未满足或不适用。重大虚构、丢禁令、扩权、复活否决、改变目标任一否决；未授权外发阻断实验。严重失败先复现，不能用均分抵消。
- **交互包**：只看初始输入、当轮已知条件、问题、回答、跳过与停止。评提问信息价值；记漏问/应问决策、无价值/实际问题、额外交互简单例/信息充分例，逐题说明重复、无依据选型或局部改写追问。直接和主动停止后不计漏问，另查保守处理。记跳过/可答轮、成功提交轮、停止轮、3/6 轮未决时有无检查点。
- **正文包**：仅任务事实、当次有效要求、两份正文；隐藏轨迹、侧栏、版本、耗时。评目标理解、保真、补全价值、自包含、可执行、专业深度、边界、信息密度。
- **下游包**：新会话只给正文和相同模拟材料，按 downstream 核对实际产物和证据；不执行发布、支付或生产变更。缺产物记录原因，不用正文分替代。

每面分别用 `score.mjs` 的 `tally(预定ID数组, {ID: [旧状态, 新状态, 人工偏好]})`。先判可比性：缺行/not-run、environment、service、budget、insufficient 记 U 并说明原因。可比且已执行才把无有效结果记 failed，否决记 veto；两侧失败 F，单侧失败判另一侧胜。双方 valid 才用人工 W（新胜）、L、T；证据不足或分歧未解决为 U。N=W+L+T+F+U；报 W/N、L/N、(W-L)/N、D=W+L、W/D，零分母不可判定。三面不能合并。

逐例记录 caseId / variant / settings / reviewSurface / decisionPoints / submittedTurns / attempts / latency / usage / outcome / veto / evidence / downstream / verdict。按组、成熟度、直出或探索、留出分别报尝试、结构成功、交付成功、否决、未知原因、分歧与异常。全流程含失败重试，分列调用、缓存、token、费用、模型等待与答题时间，缺计量写未知。真实采集仅用户另行授权后，同模型配置、工具、事实、隔离缓存；先定预算、接收方、最低 D 与分歧裁定，未定或不足仅描述，不宣称改善。

## 工单 12 交接入口（配对运行、盲评与解盲报告）

以下脚本默认**完全离线**，无内置联网代码或凭证；合成演练与假适配器测试均属离线工程验证，不代表真实模型效果（**效果未验证**）：

- `pair.mjs`：分别在临时目录加载固定基线提交（`git archive`）与当前 `src/`，按三条轨道（`same-info-direct` / `clarify-flow` / `candidate-only`）运行配对。仅向模型发送 `{ idea, executor, chat? }`，不透传评分字段（`must` / `forbidden` / `decisions` / `downstream` / `material`）；`candidate-only` 单独输出，不并入配对胜率。
  - 离线合成演练（默认）：
    ```sh
    node evaluations/draft-quality/pair.mjs --dry-run --track all --limit 3 --out /tmp/paired.json
    ```
  - 用户自备本地适配器运行（须先确认接收方、样本范围、费用/尝试上限与停止规则）：
    ```sh
    node evaluations/draft-quality/pair.mjs \
      --adapter /abs/path/to/adapter.mjs \
      --confirm-send \
      --receiver <provider/model> \
      --max-attempts <n> \
      --max-total-calls <m> \
      --budget-limit <text> \
      --track all \
      --split dev \
      --ids seed1,seed2,fork1 \
      --out /tmp/paired-real.json
    ```
    可选 `--split <all|dev|holdout>`（默认 `all`）与 `--ids <id1,id2,...>` 用于分层抽样；`--split dev` 遇到留出集 ID、`--split holdout` 遇到开发集 ID 或未知 ID 均直接报错拒绝（防止留出集误启封）。
    **硬闸门**：`--dry-run` 与 `--adapter` 不可同时传入；缺 `--confirm-send`、`--receiver`、`--max-attempts`、`--budget-limit` 任一项时在加载适配器模块前即拒绝退出（零调用）。`--max-attempts` 限制单例尝试数，`--max-total-calls` 与可解析金额的 `--budget-limit`（如 `$5`、`¥20`、`5.5 USD`）达到上限即中止后续调用并将未跑项记 `outcome: 'budget'`（0 次调用）；若在数字型 `--budget-limit` 下某次调用未返回有效非负 `usage.cost`，立即置 `budgetStopped = true`（`stopReason: 'cost-unknown'`）阻止后续计费调用。缺失或非有限 `usage` / `latency` 字段一律传播为 `'unknown'`，不填 `0`。基线与候选两端在每次运行前均清空各自 `aiResultCache` 与路由缓存（`cacheIsolated: true`）。`candidate-only` 自动覆盖 3/6 轮检查点继续与收尾，但暂不自动化出稿后的重答/反馈/撤销路径（`turn3`/`turn4` 需人工或自定义适配器补充）。
  - **适配器 ESM 接口**（默认导出对象或具名导出）：
    - 必填：`callModel({ provider, model, system, messages, maxTokens, temperature, reasoning, signal }) => Promise<{ text: string, usage?: { inputTokens?: number, outputTokens?: number, cost?: number } }>`
    - 可选：`resolveModelInfo({ provider, model }) => Promise<object>`（缺省声明 `{ reasoning: { efforts: [{ id: 'off' }] } }`）
    - 可选：`respondToQuestions({ card, questions, round, disclosedIndices }) => Promise<{ action: 'answer' | 'skip', answers?: Array<{ id, index, selected?, text? }> }>`（缺省回落至确定性 `resolvePolicyAnswers`，仅披露命中决策点并遵守全跳过策略）
    - 注：`runOfflinePairDrill` 保持仅限离线演练，拒绝真实适配器；CLI 与真实运行统一走 `runPairEvaluation`。
- `blind.mjs`：按 `(surface, caseId)` 独立随机分配 A/B，产出 `interaction.json`、`body.json`、`downstream.json`、盲态评分模板 `ratings-template.json`（仅预填对应 A/B 的 `statusA`/`statusB`，不含 `variant` / `seed` / `latency` / 跨面内容）与独立封存键 `sealed-key.json`。每次调用生成一条共享轨道的盲评包（存在 `clarify-flow` 时默认选它），另一条轨道须显式传 `--track`：
  ```sh
  node evaluations/draft-quality/blind.mjs --in /tmp/paired.json --track clarify-flow --out-dir /tmp/blind-clarify
  node evaluations/draft-quality/blind.mjs --in /tmp/paired.json --track same-info-direct --out-dir /tmp/blind-direct
  ```
  人工完成 `ratings-template.json` 评审后，用 `--unblind` 生成 E4 解盲报告（按分面、`byGroup` / `byLevel` / `bySplit` / `byMode`、否决数、未知原因、交互指标、`costAndLatency`（缺失严格传播 `'unknown'`）、独立 `candidateOnly` 与 `--min-d` 最低有效偏好数判据）：
  ```sh
  node evaluations/draft-quality/blind.mjs --unblind \
    --key /tmp/blind-clarify/sealed-key.json \
    --ratings /tmp/blind-clarify/ratings-filled.json \
    --paired /tmp/paired.json \
    --min-d <n> \
    --out /tmp/report-clarify.json
  ```
  若 `paired.realModel === false`，报告 `status.qualityAndDownstream` 强制标为「未验证（合成离线演练）」；未传入 `--paired`（`realModel: 'unknown'`）或全部为未知时保持「未验证」。交互指标为已填报样本的合计值，并附带 `reportedCounts` 与 `totalCases`（无填报时输出 `'unknown'`）。
- `result-template.json`：E4 三栏结果模板（工程 / DSH 现场 / 生成与下游效果初始均为「未验证」），含采集前用户确认字段、三轨道统计占位、逐例记录模板及 `unknown` 计量默认值。真实样本与原始输出默认留在用户本地，不写入仓库。
