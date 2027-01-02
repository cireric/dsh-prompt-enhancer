# dsh-prompt-enhancer · 架构与决策（活文档）

本文是运行时结构、接口边界和设计决策的导航。硬约束见 [AGENTS.md](../AGENTS.md)，实现以链接的源码和测试为准。§6 保留决策编号；术语与历史材料见 [§9](#9-术语与来源)。

---

## 1. 这是什么

插件围绕提示词的管理、AI 优化、沉淀与复用。功能和来源见[中文 README](../README.zh.md)。

**产品边界**：词库在同一个 `DSH_HOME` 下共享，不按会话或工作区分库。提示词只在用户显式操作时写入 Composer；读取当前会话以排序推荐，不等于绑定条目或自动捕获。插件不注册 `systemPrompt` section，不维护版本历史，也不提供技能反向导入、自动同步、斜杠命令或自动更新。

---

## 2. 运行时结构

- **宿主入口**：[src/index.ts](../src/index.ts) 导出 `Config`，无静态必需服务。`webServer` 就位时注册 `/api/prompt-enhancer`，卸载时取消在途 AI 请求并撤销路由。`llm` 缺席时，模型生成返回 503、模型清单为空；`web` 缺席时，起草来源搜索返回 `unavailable`，不影响手动补资料。每次 `apply` 把自己的宿主绑定交给 `makeRoutes`，分发时由同一份 `ROUTE_SPECS` 使用（D50）。LLM 绑定见 D30。
- **浏览器入口**：[src/client/index.ts](../src/client/index.ts) 静态注入 `slots`、`locale`，在官方插槽注册词库、AI、`#` 候选、推荐条、侧栏入口和设置页。管理弹窗由常驻的 `shell.overlay` 托管，无需打开会话。插槽元数据与注入顺序由 [smoke 账本](../scripts/smoke.mjs) 核对。
- **可选客户端服务**：无 `uiWorkspace` 时不能选目录导出备份；无 `uiConversation` 时只按当前草稿推荐；无配置表单绑定时，通过 HTTP 读取和写入设置。词库变更通过同页 `window` 事件通知组件重拉，不跨标签页同步（D6）。

**构建契约**：[scripts/build.mjs](../scripts/build.mjs) 生成 Node ESM 宿主入口 `lib/index.js`，并将 CJS 客户端入口 `lib/client.js` 包装为 `window.__ModuleLoader__.load({ id, factory })`。`id` 取包名，工厂直接返回 `{ apply, inject }`，不暴露 CJS interop getter。宿主依赖的 external 规则见 [AGENTS.md](../AGENTS.md#硬约束)。

---

## 3. 数据与存储

SQLite 主库位于 `$DSH_HOME/prompt-enhancer/db/prompts.db`（[paths.ts](../src/host/paths.ts)）。[store.ts](../src/host/store.ts) 首次访问时打开数据库，初始化 `prompts`、`trash`、`tags`、`meta`，在事务内执行幂等 `MIGRATIONS` 并记录 `schemaVersion`。数据库和备份版本分别见 `types.ts` 的 `SCHEMA_VERSION`、`BACKUP_VERSION`。

- **AI 写回与回滚**：普通补丁不能直接写 `sourceBody`、`aiRefined` 或 `aiRefinedAt`。正文发生变化且无已记录原文时，`updatePrompt` 才根据 `aiWriteBack` 保留旧正文。回滚只交换 `body` 与 `sourceBody`，不是恢复整条记录。方向取客户端记录；缺失时用中性标签，不猜哪侧是原文。
- **淘汰**：客户端预演和宿主共用 [eviction-order.ts](../src/eviction-order.ts) 的键序。宿主在同一事务核对确认名单、创建条目、同步标签和执行淘汰；本次新条目不参与淘汰（D23）。
- **条目元数据**：[prompt-meta.ts](../src/client/utils/prompt-meta.ts) 枚举每条目的方向、技能描述符和模板填值记忆键。软删除不清键；永久删除、淘汰、导入覆盖由客户端分别收尾。导入的清理边界见 D32。
- **JSON 备份**：`exportPrompts` 只导出在库条目和标签，不是整个 SQLite 库。确认导入按 ID 覆盖，客户端使用事务回执清理元数据；备份不能认领技能目录，详见 D32–D33。
- **纯策略在 store 之外**：排序 [prompt-sort.ts](../src/host/prompt-sort.ts)（可注入时钟）、备份 wire 校验 [backup-schema.ts](../src/host/backup-schema.ts)（错误文案逐字保留）、首启欢迎词 [prompt-seed.ts](../src/host/prompt-seed.ts)（只构造，写入走 `insertPrompt`）。`store.ts` 仍是唯一事务所有者。
- **写失败单一通道**：单条写失败抛 `StoreError { code }`（`not-found` / `conflict` / `invalid` / `in-use` / `eviction-changed`），路由按 code 映射 404 / 409 / 400；`message` 是用户文案。批量与计数操作（恢复、清空回收站、改名）仍返回处理条数——0 是合法结果。读未命中仍是 `undefined`。

---

## 4. 接口面

### 4.1 HTTP（单条 prefix 路由）

[routes.ts](../src/host/routes.ts) 的 `ROUTE_SPECS` 是 HTTP 方法和路径的真源，由 [api.test.mjs](../tests/api.test.mjs) 按 `pattern` 核对覆盖。客户端由 [http.ts](../src/client/utils/http.ts) 发请求并解 `{ ok: true, data }` / `{ ok: false, error }`，[api.ts](../src/client/utils/api.ts) 只声明端点；wire 类型在 [types.ts](../src/types.ts) 单点定义。普通失败用字符串；模型能力失败用 `{ code, message? }`（`message` 仅开发构建下发）；技能冲突用 `{ message, conflict? }`。请求无效、跨源证据拦截、资源缺失、写入冲突、未预期异常和能力不可用分别对应 400、403、404、409、500 和 503。

**跨源写入闸**（D9）：除 GET、HEAD、OPTIONS 外，先检查 `Sec-Fetch-Site` 和 `Origin`，再读请求体。跨站标记、`Origin: null`、无法解析的 `Origin`，或 `Origin` 的 host（含端口）与 `Host` 不符会被拒绝。没有跨站标记且未带 `Origin` 的请求不被此闸拒绝；它防护带跨源证据的写入，不做认证。

| 组 | 路由 |
|---|---|
| 提示词 | `GET /prompts`（`q`/`tag`/`sort=default\|updated\|used\|created`）· `POST /prompts`（需要淘汰时携带 `approvedEvictions`）· `GET/PUT/DELETE /prompts/:id` · `POST /prompts/:id/use` · `POST /prompts/:id/rollback` |
| 标签 | `GET /tags` · `POST /tags` · `PUT /tags/:from`（改名）· `DELETE /tags/:name`（在用保护） |
| 回收站 | `GET /trash` · `POST /trash/:id/restore` · `DELETE /trash/:id` · `DELETE /trash`（回 `{removed, ids}`） |
| AI | `GET /ai/providers` · `POST /ai/polish` · `POST /ai/check`（原文引用、问题、建议；旧 `draftContext` 返回 409 `version-incompatible`）· `POST /ai/check/revise`（已选建议 → 改稿与待确认问题）· `GET /ai/draft/target`（无正文目标状态，禁缓存）· `POST /ai/draft/turn`（多轮起草与最终验收）· `POST /ai/draft/check`（最小依据检查）· `POST /ai/draft/refine`（无历史、无词库标签增强）· `POST /ai/draft`（已退役，恒返回 409 `version-incompatible`）· `POST /ai/draft/search`（只查关键词）· `POST /ai/refine`（`title`、`tags`、`summary`、`body`、可选 `suggestions`）· `POST /ai/skill-descriptor` |
| 设置 | `GET /settings` · `PUT /settings`（写入后清 AI 路由缓存） |
| 导入导出 | `POST /export/save`（宿主生成文件名 + 目录来自 `uiWorkspace.pickDirectory()`）· `POST /import`（`{backup, confirm}`，未确认只回预览） |
| meta | `GET/PUT/DELETE /meta/:key`（模板变量记忆等客户端键名的通用通道，宿主不认识键名约定） |
| 技能 | `POST /skills/export`（可确认的 409 返回 `error.conflict: { name, token }`；重试携带 `conflictToken`） |

### 4.2 设置

[settings.ts](../src/host/settings.ts) 定义 volatile `Config`；宿主按 profile 条目 ID 保存，`loader/volatile-update` 刷新模型目录缓存。HTTP 写设置走 `ctx.settings.update(entryId, patch)`，条目 ID 取自 `ctx.fiber.entry.options.id`。没有 Loader 条目时沿用 `prompt-enhancer`；共用同一设置后端的多个无 ID 实例无法据此区分写入目标。

[settings-store.ts](../src/client/utils/settings-store.ts) 订阅 `configForms`：优先识别固定条目，动态 ID 按设置键签名匹配；没有绑定时通过 HTTP 降级，读取每个缺失周期只试一次。初始默认值可用于渲染，但未就绪的快照不能当作淘汰预演的权威上限。

设置键的归一化见 [settings-shape.ts](../src/settings-shape.ts)，默认值见 [types.ts](../src/types.ts)。

### 4.3 客户端组件与纯逻辑的分工

组件连接宿主插槽、状态与视图。业务判定可直接在 Node 中测试；接线验收见 §7。

| 查找 | 模块 |
|---|---|
| 检查、起草与模板结果 | [check-revision.ts](../src/client/utils/check-revision.ts)、[draft-session.ts](../src/client/utils/draft-session.ts)、[draft-chat-context.ts](../src/client/utils/draft-chat-context.ts)、[draft-view.ts](../src/client/utils/draft-view.ts)、[draft-workspace-host.ts](../src/client/utils/draft-workspace-host.ts)、[template-refine-session.ts](../src/client/utils/template-refine-session.ts) 管各自会话、官方聊天快照适配、纯视图投影与判定（D72）、独立起草工作区宿主桥接（自持极简子视图状态、检查/增强失败重试操作与统一 `commitSession` 事务点，D71–D72）。 |
| 请求与存库 | [ai-request-lifecycle.ts](../src/client/utils/ai-request-lifecycle.ts) 管并发和取消；[template-save.ts](../src/client/utils/template-save.ts) 编排创建与写回（D38–D39）。 |
| 应用到 Composer | [composer-application.ts](../src/client/utils/composer-application.ts) 管 AI 应用；[library-insertion.ts](../src/client/utils/library-insertion.ts) 管词库选择器。词库选择器和普通检查复用 [insert.ts](../src/client/utils/insert.ts) 的宿主写入保护；起草直接应用与起草模板增强/试填复用 `applyDraftToComposer`（D24、D31、D40、D65、D70）。 |
| AI 面板 | [ai-panel-session.ts](../src/client/utils/ai-panel-session.ts) 管 Composer AI 面板的相位、转移、重置与视图（不含起草切片，D71）；[AIPolishButton.tsx](../src/client/components/AIPolishButton.tsx) 只做渲染与异步命令。 |
| 浮层互斥 | [overlay-claim.ts](../src/overlay-claim.ts) 管词库选择器、AI 面板和 `#` 候选；[ui-state.ts](../src/client/utils/ui-state.ts) 持有 claim。推荐条和管理弹窗不加入该寄存器。 |

---

## 5. AI 子系统

| 面 | 行为与源码入口 |
|---|---|
| 结果形态 | 六项能力统一返回 `AiOutcome<wire payload>`：`{ ok: true, value }` 或 `{ ok: false, code, detail? }`；路由只做失败映射与 `ok(res, value)`，HTTP `data` 形状不变。 |
| 候选发现 | [ai-execution.ts](../src/host/ai-execution.ts) 的候选执行实例先尝试显式设置的 provider/model，不要求它出现在目录里。自动选择或回退时按宿主顺序惰性查询，每个 provider 取一个模型（优先 ID 含 `chat` 或 `deepseek`，否则取第一个），目录缓存 30s（实例私有）。 |
| 调用与取消 | 能力层只调 [ai-execution.ts](../src/host/ai-execution.ts) 的 `run(请求, 验收, 策略)`；实现里通过进程内串行锁运行单次尝试，每次上限取单次配额与排队后剩余预算的较小值。[AiBudget](../src/host/ai-budget.ts) 覆盖目录、模型元数据、排队、流式调用和重试。到期或取消会停止请求等待与后续尝试；底层流何时释放锁取决于宿主对取消信号的响应。上限见 D10，结构化输出设置见 D21，模块形状见 D43。 |
| 候选验收与重试 | 传输成功且能力验收器通过后才记录 `candidate-accepted`；否则记录 `candidate-rejected` 并继续候选。策略允许时再跑一轮诊断重试：纯文本追加诊断，JSON 请求增加 `retryDiagnosis` 字段。技能描述符最多三轮，不注入诊断。错误码由 [ai-errors.ts](../src/host/ai-errors.ts) 定义，失败结果带 `detail?`（仅开发诊断），界面按 code 映射 i18n。 |
| 结果缓存 | [ai-cache.ts](../src/host/ai-cache.ts) 对能力调用结果做进程内 LRU + TTL，以 system、user、首选路由为键。只缓存首选候选通过验收的结果；回退候选不能填充首选项，技能描述符不走结果缓存。回填前复核目录 epoch 与当前绑定（D43），清模型目录不等于清结果缓存。 |
| 字面校验 | 润色和模板增强保护占位符及可识别的命令、路径、权限约束；检查报告的引用须出现在原文，普通检查改稿校验原占位符；起草的假设须出现在正文（D29）。文本先经 [structured-output.ts](../src/host/structured-output.ts) 取出 JSON 对象（统一容忍围栏与散文），再由 [refine.ts](../src/host/refine.ts)、[check.ts](../src/host/check.ts)、[draft.ts](../src/host/draft.ts) 与 [ai.ts](../src/host/ai.ts) 的 `parseSkillJson` 校验各自字段。 |
| 请求诊断 | [review-trace.ts](../src/host/review-trace.ts) 在正式构建也写 `$DSH_HOME/prompt-enhancer/log/review-YYYY-MM-DD.jsonl`（UTC 日期）。匹配到的 `/ai/` 请求按 `id` 串联阶段、耗时和结果；不写提示词、模型输出或错误原文。日志用法见 [AI 模型排障](troubleshooting-ai.md)。 |

**质量边界**：通过解析和字面校验并不证明原意没有改变，也不验证模型生成的事实。用户在复制、存库或应用前仍需核对结果。

---

## 6. 关键决策台账（编号 → 内容 → 出处）

| 编号 | 决策 | 出处 |
|---|---|---|
| D1 | 复用只做**主动插入**：不做 systemPrompt 注入、不做会话/工作区作用域绑定 | 本文 §1、§4.1 |
| D2 | 持续优化 = AI 优化 + 使用统计 + 可回滚；**不引入版本历史表** | 本文 §1、§3 |
| D3 | 词库只收录用户明确保存的内容，不从用量或聊天内容自学习，不自动捕获。 | 本文 §1、§9 |
| D4 | 实现路线：移植 host 存储层 + 通用组件 + 模板变量 + AI 模块，重写巨型弹窗，**只用官方插槽** | 本文 §2、`AGENTS.md` 硬约束 3 |
| D5 | 浏览器读导入文件；导出使用宿主目录选择能力，宿主负责写盘。文件和封装后的导入请求分别限长；写盘前核对导出能通过同一导入大小上限，使用唯一文件名独占创建。 | §4.1、`backup-transfer.ts#MAX_REQUEST_BODY_BYTES` |
| D6 | 同页组件用 `window` 事件通知数据变更后各自重拉；没有 WebSocket 或跨标签页词库同步。 | §2、`data-sync.ts` |
| D7 | 命名空间：包 `dsh-prompt-enhancer` / HTTP `/api/prompt-enhancer` / i18n `prompt-enhancer` / 数据 `$DSH_HOME/prompt-enhancer/` | 本文 §2、§3 |
| D8 | 技能导出**单向**：写 `$DSH_HOME/skills/<name>/SKILL.md` + 过期徽标 + 一键重导；**不做反向导入、不做活同步、不做项目级技能根** | 本文 §4.1（`/skills/export`） |
| §13.8-四 | AI 写回走 `PUT /prompts/:id` 的 `aiWriteBack`，仅在正文变化且无原文记录时回填；最终模板与原文相同则只创建，不生成切换入口。 | 本文 §3、D38 |
| §13.10-一 | 淘汰只考虑已有条目，本次创建的提示词不参与。 | 本文 §3 |
| §13.10-二 | 客户端预演与宿主共用淘汰键序，最后用 `id` 打破并列。 | [eviction-order.ts](../src/eviction-order.ts) |
| §13.10-四 → §13.11-一 | 浮层互斥由 claim 寄存器管理。 | 本文 §4.3 |
| §13.11-二 | 来源未知时切换，方向记录作废；丢弃切换前发起、切换后才返回的读取结果。 | [refined-direction.ts](../src/client/utils/refined-direction.ts) |
| §13.11-三 | 已有技能归属时按 `skillName` 决定目录，导出请求的 `name` 只参与首次命名。 | `store.ts#recordSkillExport` |
| §13.13 | 写回缝在存储层收口，普通补丁类型不允许直接写 AI 来源字段。 | 本文 §3、`types.ts#PROMPT_WRITABLE_KEYS` |
| dsh 0.2.0 迁移 | `Config` + `configForms` 取代旧 `settingsScope`；宿主写入改用 `ctx.settings.update`。 | 本文 §4.2 |
| 首包（已交付） | 统一 AI 错误码、诊断重试与结果缓存；推荐必须命中草稿词，使用量仅辅助排序。 | 本文 §5、[context-recommend.ts](../src/client/utils/context-recommend.ts) |
| D9 | **跨源写入闸**：在插件路由层拦截带跨源证据的写请求，不依赖宿主的其他路由做认证。 | §4.1、`routes.ts#isCrossSiteWrite` |
| D10 | 润色和技能描述符的单次尝试／宿主总预算／客户端超时分别为 30s／110s／120s；检查、检查改稿、模板增强和起草为 180s／215s／225s。候选目录单次查询上限为 30s，各阶段均受剩余总预算约束。模型探测与来源搜索有独立超时，不套用生成预算。 | 本文 §5、`ai-budget.ts`、`api.ts`、`draft-search.ts` |
| D11 | **超限响应先于关连接**：5 MiB 闸不得先 `req.destroy()`，否则客户端可能只见断连；停止读取并在 400 响应中带 `Connection: close`。 | `routes.ts#readBody`、`backup-transfer.ts#MAX_REQUEST_BODY_BYTES` |
| D12 | **产物源码指纹**：`build` 把 `src/**` 的 hash 写进 `.build-meta.json`，`smoke` 比对当前 src 并红——测试验证源码，smoke 另外确认构建产物与源码同步 | 本文 §7、`scripts/source-hash.mjs` |
| D13 | **路由清单单一真源**：`ROUTE_SPECS` 驱动 `dispatch`，测试的覆盖账本按 `pattern` 与它双向对齐（此前 dispatch 是手写 if 链、测试另有一份手抄副本） | 本文 §4.1、`routes.ts#ROUTE_SPECS` |
| D14 | Composer 左侧并排显示选择器与 AI 优化。选择器点条目后进入独立预览，可返回搜索结果。AI 优化可直接选轻度润色或增强为模板。最终模板实时合并正文与勾选建议，复制、入库与试填共用同一份结果。AI 试填未填完时须显式选择保留占位符，应用时保护已变化的草稿。 | `PromptLibraryButton.tsx`、`AIPolishButton.tsx`、`ai-flow.ts` |
| D15 | 变量说明与默认值可在 AI 结果的「条目信息」或管理器编辑页配置。AI 试填使用当前配置，最终正文与变量配置一同写入词库。配置与正文同存，随回收站和 JSON 备份往返。默认值跟随模板。显式记住的填值以模板 ID 单独保存，恢复默认值后确认插入会清除该模板的填值记忆。旧的共享填值不会自动带入。 | `TemplateVariablesDialog.tsx`、`store.ts` |
| D16 | 选择器空查询时优先列出最近插入的条目。方向键聚焦结果，Enter 打开预览，Esc 返回列表。最终模板在同一份文本里标记新增变量与勾选建议，缺少原变量时可直接返回编辑。 | `PromptLibraryButton.tsx`、`AIPolishButton.tsx` |
| D17 | AI 菜单默认高亮轻度润色。检查基于草稿快照，要求模型只报告影响执行或验收的实质问题，附逐字引用及可直接使用的改法或具体待确认问题。空报告说明未运行提示词。检查结果只读，可单独复制一条建议正文，草稿变化后允许检查新版。 | `AIPolishButton.tsx`、`ai.ts`、`check.ts` |
| D18 | Composer 为空时仍可开启 AI 菜单，仅启用并高亮「从想法起草」。场景示例默认收起，只能填入空白想法，不改补充输入或触发请求。*（单轮澄清上限与旧内联表单已被 D55–D56、D62–D67 取代。）* | `AIPolishButton.tsx`、`PromptDraftForm.tsx`、`draft.ts` |
| D19 | 起草将影响结论的外部事实写成正文中的核实步骤，追问聚焦用户偏好。用户可主动通过宿主 `ctx.web.search()` 查询来源，发送范围限于独立填写的关键词。搜索不可用时可自行补充链接或摘录并继续起草。 | `draft-search.ts`、`draft.ts`、`PromptDraftForm.tsx` |
| D20 | AI 请求的最终错误码只描述用户收到的结果。请求日志保留每轮候选的结束状态、插件计时器是否触发和校验结果，供定位更早的故障。 | 本文 §5、`review-trace.ts` |
| D21 | 检查、检查改稿、模板增强和起草优先使用候选模型声明的 `off` 推理档位。关闭推理时，检查报告分配 2048 个输出 token，检查改稿、增强或起草分配 4096 个。模型未声明该档位时使用 8192 输出 token，为共用预算的推理和 JSON 正文留出空间。起草在接受候选前校验完整结果，截断或结构错误可继续尝试下一候选或诊断重试。 | `ai.ts#collectText`、`ai.ts#draftPromptCore` |
| D22 | AI 面板等待时显示已用时长。取消返回发起处：操作菜单、起草面板或生成改稿前的检查报告。HTTP 响应提前关闭或插件卸载时，宿主取消在途等待，不启动后续候选或重试。 | `AIPolishButton.tsx`、`routes.ts#dispatch`、本文 §5 |
| D23 | 写入冲突保护。管理器仅提交改动字段，保存和换稿携带宿主签发的 `contentVersion`。旧调用仍可省略该字段。创建需要淘汰时必须提交已确认的 ID，名单过期返回 409。确认导入按同 ID 覆盖在用条目或回收站条目，恢复遇到历史同 ID 冲突时保留两份并返回 409。 | `store.ts#createPromptWithEvictions`、`store.ts#importPrompts`、`prompt-edit.ts` |
| D24 | 覆盖使用宿主整体替换正文和内联引用，不改独立附件。追加和替换尾部令牌用区间插入保留内联引用。公开输入状态未暴露引用选区卡片的完整坐标，含此类卡片的尾部编辑可能被宿主拒绝，界面保留草稿并提示失败。 | `insert.ts` |
| D25 | 按实际落盘名识别同名归属，历史重复项不自动选主。宿主将确认凭据绑定到目标名、待导出内容、竞争归属和目标文件版本；状态变化时旧凭据不可写盘，旧布尔标记不授权覆盖。确认后转移唯一归属并撤销回收站旧归属。写盘失败回滚数据库归属；SQLite 与文件系统不共享原子提交。 | D54、`skill-export.ts#exportPromptAsSkill`、`store.ts#recordSkillExport`、`skills.ts#exportSkill` |
| D26 | 起草接收可选的下游执行环境，按模型能看到的上下文及可用工具生成自包含正文，交付前检查约束、能力和验收条件。*（旧 `draftPromptCore` 与单轮改写接口已被 D55、D61、D67 取代。）* | `PromptDraftForm.tsx`、`draft.ts`、`draft-prompt.ts` |
| D27 | 起草从已有信息补齐交付要求和验收条件，在正文写明影响执行的默认值和待补材料。澄清聚焦会改变任务的用户选择。结论依赖外部事实时，正文按需增加一手来源溯源、适用性检查和证据强度约束。*（旧单轮约束与 `draftPromptCore` 已被 D55、D61、D67 取代。）* | `draft-prompt.ts`、`draft.ts` |
| D28 | 起草按单次任务、可复用工作流或长期角色组织正文，并展示生成时理解的目标和执行前待补材料。起草面板触发的检查对照该稿的最小授权依据投影，可把当前检查报告中的单条建议带回反馈框，由用户编辑并提交。*（旧 `/ai/check` `draftContext` 路径已被 D57、D61、D67 取代。）* | `draft.ts`、`ai.ts#draftCheckCore`、`PromptDraftForm.tsx` |
| D29 | 起草的关键假设须逐字出现在正文；缺失则拒绝候选，避免自动加入可能冲突的默认值。待补材料和待核实步骤不同：解析器会将正文中缺失的这些步骤去重后追加到正文。校验不判断语义忠实性。*（旧 `parseDraftResult` 与 `draftPromptCore` 已按 D61、D67 移除；现行验收见 `acceptDraftTurnCandidate` 与 D60。）* | `draft.ts#acceptDraftTurnCandidate` |
| D30 | 每次 LLM 注入持有独立绑定，卸载只释放自身；多实例共享同一服务对象时也不相互清空。当前绑定释放后恢复最近仍存活的绑定，最后一个释放后停用 AI。绑定切换时清除模型目录缓存。 | `ai.ts#registerLlm`、`index.ts#apply`、`host-lifecycle.test.mjs` |
| D31 | Composer 词库选择器在填值记忆与未缓存的条目 ID 查询后复核同一确认。追加用最新草稿；覆盖和插入并发送遇草稿正文或修订号变化时，展示最新草稿并要求再次确认。发送还复核有序附件 ID，展示数量并提示核对附件栏。查询只核实条目仍在库，不比较版本、不替换已确认正文，也不与草稿写入构成原子操作；缺失保留查询与草稿，核验失败保留操作供重试。关闭、切换会话或失去浮层显示权使已提交的确认失效，但不撤销独立的填值记忆操作。锁定期不覆盖；拒写不发送、不记用量。 | `library-insertion.ts`、`PromptLibraryButton.tsx` |
| D32 | 确认导入的 `overwrittenIds` 由写入事务确定，覆盖词库和回收站；预览只有统计。客户端只按有效回执在后台清理已有元数据，落库后的清理与通知不依赖面板是否仍挂载。回执中的 `preservedSkillIds` 标出应保留重导描述符的覆盖项；缺少此字段时不删描述符。清理与导入不原子；旧宿主缺覆盖回执时不猜清理名单。 | `store.ts#importPrompts`、`transfer.ts#confirmBackupImport` |
| D33 | 普通提示词 PUT 带归属名或导出时间返回 400，整次不写。备份仍可携带旧字段，但导入不使用它们认领技能，也不写技能文件。同 ID 覆盖保留本机归属并标为待重导；词库和回收站有同 ID 且分别绑定不同技能时，整批导入返回 409，保留两份。导入的创建和编辑时间最多取本机确认导入时间，避免来源时钟偏快导致后续导出仍显示过期。 | `routes.ts`、`store.ts#importPrompts` |
| D34 | 起草会话不依赖 React。*（旧单轮 `DraftSession` 导出及其澄清上限/改写函数已按 D55–D56、D67 退役移除；现行多轮与重授权语义见 D59–D66。）* | `draft-session.ts`、`draft-session.test.mjs` |
| D35 | 普通 Composer 检查默认不选建议；只把选中内容与检查原文交给改稿接口。结果保留原占位符，待用户决定的问题不写进正文。编辑稿可复制或显式覆盖输入框，检查快照只读。覆盖基于正文和修订号复核，变化后先展示待替换内容并确认，不发送或写库。 | `check.ts`、`check-revision.ts`、`AIPolishButton.tsx` |
| D36 | **AI 优化检查解耦**：保留单一宿主入口、浮层互斥及共享请求生命周期。普通检查会话独立管理阶段、原文快照、勾选、编辑稿和待确认版本。普通检查与起草检查共享报告视图，各自提供动作；对照面板只发出操作意图，宿主接线沿用覆盖保护。行为基线见 D22、D28、D34、D35。 | `AIPolishButton.tsx`、`check-revision.ts`、`PromptCheckReport.tsx`、`PromptCheckRevisionPanel.tsx` |
| D37 | **模板增强解耦**：模板增强会话管理增强原文、正文编辑、建议勾选和变量配置；结果视图只发出操作意图。预览、复制、试填和存库共用最终模板，试填稿只用于应用。单一宿主入口保留浮层、共享 AI 请求和 Composer 写入保护，分别沿用直接增强与起草交接的覆盖基线。 | D14、D15、D18、D34、`AIPolishButton.tsx`、`template-refine-session.ts`、`PromptTemplateResult.tsx` |
| D38 | **模板存库不是原子事务**：先创建增强原文；取消淘汰确认不创建，最终模板正文与原文逐字相同时随创建保存变量配置，不写回。写回失败保留已创建的条目及淘汰提示；重试只重发原载荷并使用原创建回执的 ID 和版本，冲突不自动覆盖。创建成功立即通知；若收到创建回执时组件已卸载，不启动写回。已发出的写回可完成，成功后播种方向并通知，不更新已卸载界面；播种失败不改判写回。 | `template-save.ts`、`capture.ts`、`ai-flow.ts` |
| D39 | **AI 请求生命周期**：每个入口只有一个同步占用，AI 与存库（含写回重试）互斥。只有当前 AI 请求可更新界面或释放占用；取消先失效再中止，由各流程返回原位置。卸载中止 AI 但不导航，不中止存库（D38）。计时按每次请求起点计算；浮层让位不使请求失效，Composer 所属变化只使普通检查失效。 | `ai-request-lifecycle.ts`、`AIPolishButton.tsx` |
| D40 | **应用判定共享，覆盖策略不共享**：应用模块按来源处理试填和覆盖，组件负责呈现结果。直接润色、增强按各自的原文快照阻止覆盖；起草及其增强沿用 D34；只有普通检查走 D35 的修订号复核与宿主写入保护。试填取消不应用，提交时才核对 Composer。 | `composer-application.ts`、`AIPolishButton.tsx` |
| D41 | **请求来源与报告归属分开**：*（两套面板物理独立后，`ai-round-trip.ts` 已按 D71 移除；独立起草宿主直接通过 `failedOperation` 精确重试原操作。）* 检查与模板增强在发起时认定来源（Composer 或起草稿），据此交付结果并决定取消、失败后的去向。当前报告的归属决定报告动作及「检查新版」的请求来源。重开起草报告不改写最近一次请求的来源；失败重试保留原操作与来源。失效请求不能更新视图。 | `AIPolishButton.tsx`、`draft-workspace-host.ts` |
| D42 | 非空查询时，`#` 候选和 Composer 词库选择器在截断前优先排列完整标题匹配；同档保留列表来序。管理面板共用匹配范围，仍按用户选择的排序方式列出结果。 | [`search-match.ts`](../src/search-match.ts)、[`hash-token.ts`](../src/client/utils/hash-token.ts) |
| D43 | **候选执行模块收口**：一次能力调用（候选发现、总预算、全局串行、诊断重试、多轮、逐候选验收、缓存回填）只由 `ai-execution.ts` 的实例实现；能力层只声明验收规则与策略（轮数 / 诊断 / 缓存，数值取预设）。验收先于 `candidate-accepted`；缓存回填以目录 epoch 与当前绑定为门，不再依赖对象同一性。成功字段仍是各能力的 payload，失败统一为 `{ code, detail? }`。 | 本文 §5、[`ai-execution.ts`](../src/host/ai-execution.ts)、[`ai-cache-integration.test.mjs`](../tests/ai-cache-integration.test.mjs) |
| D44 | **AI 面板会话下潜**：面板的相位、转移、重置与视图收进 `ai-panel-session.ts`；状态按 request / result / check / template / save 切片，转移只操作切片（起草切片与起草意图已按 D67/D71 彻底剥离，由独立起草宿主自持）。`selectPanelView` 输出唯一视图（menu / working / report / revision / template / done / error），`CHECK_STATUS` 的压缩投影删除。异步命令（HTTP、存库、Composer 写入）仍在组件；D36/D37/D39/D40/D41 行为不变。 | 本文 §4.3、[`ai-panel-session.ts`](../src/client/utils/ai-panel-session.ts)、[`ai-panel-session.test.mjs`](../tests/ai-panel-session.test.mjs) |
| D45 | **结构化输出提取收口**：模型文本 → JSON 对象只由 `structured-output.ts#readJsonObject` 实现（整串 → 围栏块 → 字符串感知的花括号候选；字符串内的括号与转义不计，数组不算对象），所有能力共用同一容忍策略；字段校验仍在各能力解析器，解析失败仍归 `schema-mismatch`。`check` / `draft` 不再要求整串围栏。 | 本文 §5、[`structured-output.ts`](../src/host/structured-output.ts)、[`structured-output.test.mjs`](../tests/structured-output.test.mjs) |
| D46 | **HTTP 传输与端点分离**：`http.ts` 只管发请求、解信封、抛 `ApiError`（`request({ method, path, body?, signal?, timeoutMs?, probe?, cache? })`）；`api.ts` 只声明端点。wire 类型（`SkillDescriptor` / `AiSelectable` / `SkillExportReceipt` / `PromptPayload`）收进 `types.ts`，宿主与客户端 type-only 共享；读取端点的 `contentVersion` 在类型上必填（wire 恒有，路由 `versioned()` 补齐）。 | 本文 §4.1、[`http.ts`](../src/client/utils/http.ts)、[`http.test.mjs`](../tests/http.test.mjs) |
| D47 | **store 的纯策略外移**：`sortPrompts`（`prompt-sort.ts`，`now` 可注入）、`validateBackup`（`backup-schema.ts`，错误文案逐字保留）、`welcomePrompt`（`prompt-seed.ts`，只构造）搬出 `store.ts`；store 仍是提示词/回收站/标签/meta/技能归属与淘汰执行的唯一事务所有者。失败约定的统一不在本决策内，另单处理。 | 本文 §3、[`prompt-sort.ts`](../src/host/prompt-sort.ts)、[`backup-schema.ts`](../src/host/backup-schema.ts)、[`prompt-seed.ts`](../src/host/prompt-seed.ts) |
| D48 | **store 写失败统一**：单条写失败一律抛 `StoreError(code, message)`；路由 `failStore` 把 `not-found` / `conflict` / `invalid` / `in-use` / `eviction-changed` 映射为 404 / 409 / 400 / 400 / 409，message 仍由 store 提供。批量/计数操作保持返回条数（0 合法）；读未命中仍 `undefined`；`PromptConflict` 删除。成功形态不变。 | 本文 §3、[`store.ts`](../src/host/store.ts)、[`routes.ts`](../src/host/routes.ts) |
| D49 | **能力结果统一**：各项能力返回 `AiOutcome<T>`，`value` 即 wire payload（`{polished}` / `AiRefineResult` / `PromptCheckResult` / `PromptCheckRevision` / `DraftTurnResult` / `SkillDescriptor`）；路由只做失败映射与 `ok(res, value)`。`PolishCoreResult` 等别名与技能描述符的 `{desc}|{fail}` 删除，HTTP data 形状逐字不变。*（旧 `PromptDraftResult` 已随单轮起草接口退役，见 D61、D67。）* | 本文 §5、[`ai.ts`](../src/host/ai.ts)、[`routes.ts`](../src/host/routes.ts) |
| D50 | **宿主绑定按插件实例归属**：设置读写、创建时的淘汰上限、AI 模型偏好与起草搜索只取自注册该路由的实例，缺少能力时不借用其他实例。路由卸载时，未交给宿主的设置写入返回 503；已提交的等待原宿主回执，不撤销、不转发。搜索沿用 D22，LLM 选择沿用 D30，词库仍按 `DSH_HOME` 共享。 | 本文 §4.2、`index.ts#apply`、`routes.ts#makeRoutes`、[`host-lifecycle.test.mjs`](../tests/host-lifecycle.test.mjs) |
| D51 | **设置值与就绪状态一起发布**：切换绑定即作废此前的 HTTP 回执，拒绝旧期未发出的写入。表单值和状态取自同一份镜像；每个缺失期从默认值、未就绪开始，GET 至多一次，PUT 按调用顺序串行提交，失败不阻塞下一笔。GET 和 PUT 均返回完整设置，采纳成功回执即就绪，发起更早的请求不能再覆盖它。写失败仍向调用方报错，不作废在途读取。 | 本文 §4.2、`settings-store.ts`、[`settings-store.test.mjs`](../tests/settings-store.test.mjs) |
| D52 | **面板动作随操作类型决定**：AI 请求允许取消并显示计时；模板存库和写回重试只显示进度，不提供取消或关闭。普通检查改稿拒写在原对照页提示，保留编辑稿与已有确认基线，不进入请求失败页。检查报告、对照和顶部动作由 `selectPanelView` 提供，入口仍负责校验 Composer 归属和执行命令。 | D38–D41、D44、[`ai-panel-session.test.mjs`](../tests/ai-panel-session.test.mjs) |
| D53 | **候选路由身份保留字段边界**：显式路由去重、结果缓存键和首选回填资格共用有序的 `(provider, model)` 二元组。斜杠拼接仅供展示，回退路由即使与首选同名也不能填充首选缓存。 | 本文 §5、D43、`ai-execution.ts#routeIdentity`、[`ai-cache-integration.test.mjs`](../tests/ai-cache-integration.test.mjs) |
| D54 | **技能覆盖确认归导出流程**：首次导出与重导共用 `exportPromptAsSkill`。HTTP 只校验输入和映射回执、错误；导出流程在 store 的归属事务内核验 D25 凭据并调用文件写入，拒绝或失败抛错以回滚归属。文件模块保留写前检查与临时文件替换。 | [`skill-export.ts`](../src/host/skill-export.ts)、[`host-skill-export.test.mjs`](../tests/host-skill-export.test.mjs)、[`skill-export-route.test.mjs`](../tests/skill-export-route.test.mjs) |
| D55 | **现行：需求充分即出稿。** 保留用户原话与每稿生成依据，按有效片段整理需求。探索本身不换稿，后续回答可出稿；撤销改写同步撤销该次反馈及专属回答。每三轮仍需追问时由用户决定是否继续。直接生成只关闭追问。取代 D18、D26、D27、D34 的单轮及改写规则。保留 D29 的原始假设检查；补入待补或核实步骤后必须再验最终正文，不能让新增文本绕过约束。 | [起草术语](../GLOSSARY.md)、D58–D63、D67 |
| D56 | **现行（含 rc.5 写入回执限制）：起草内容与浮层分离。** 每个聊天在当前页面有独立临时起草会话，关闭可恢复，切换聊天隔离在途请求；最近一次改写可撤销。扩展 D39、D44 的起草生命周期，强化 D40 中起草及其试填的所有者、修订号与覆盖确认；写前复核最终待写文本与有效硬限制，可归因的写入成功才清稿。已知限制：`dsh-v0.3.0-rc.5` 下 `setDraft` 返回 `void` 无可归因回执，写入后保持 `unconfirmed` 保稿核对而不自动清稿（见 02/D65）。D1 的词库作用域、D38 存库语义不变。 | D59、D62–D65、D67 |
| D57 | **现行（含 rc.5 接收边界）：先确定接收方再传递起草内容。** 起草及其检查、增强在 D30/D50 基础上限定路由所属实例的有效 LLM 绑定，从预览到分发核对实际接收方，只用已选目标，不复用通用结果缓存。聊天只发预览确认的可见片段；不能排除可撤回材料或派生内容时不自动重发。失效许可不随重试或撤销恢复。切换接收方（含同名换绑）或移除引用时立即清空聊天授权及派生上下文并要求重授权。仍共用 D43 执行器，普通能力策略不变。已知限制：`dsh-v0.3.0-rc.5` 下同名 Adapter 不重注册、仅后台静默换址无事件（D64）；`uiConversation` 快照不证明历史完整性/最终性（02/D66）；T6 新旧混用已按 D68 运维口径裁定，不再阻塞发布。 | D61、D64、D66–D68 |
| D58 | **多轮起草纯契约与预算**：`readDraftTurn` / `parseDraftTurnResult`*（`parseDraftTurnResult` 与 `matchesDraftQuestions` 已按 D73 移除；统一经 `acceptDraftTurnCandidate` 与 `src/draft-limits.ts#allowedDraftResultKinds` 校验）* 只校验白名单、动作结果矩阵、来源引用和结构，不接管会话或最终保真。单答按所选值与补充文字合计 2000 UTF‑16 单元，反馈 2000*（原 `types.ts#DRAFT_FEEDBACK_MAX_LENGTH` 已按 D73 归入 `DRAFT_LIMITS.feedback`）*，单片段 4000，执行环境 1000，动态证据合计 128 条；材料沿用 4000，来源沿用 4 条及既有字段上限。`brief` 按紧凑 JSON UTF‑8 计 8192 字节，请求含封装沿用 5 MiB，页面保留快照预算 20 MiB；超限拒绝而不截断。窗口未知返回 `unknown`，不显示虚假余量*（零调用方 `draftWindowFit` 与 `DRAFT_FAILURES.recovery` 已按 D73 移除）*。反馈和修正使用独立稳定 ID，生效修正可脱离旧值投影；题目真实性由会话提供展示快照比对。 | `src/types.ts`、`src/draft-limits.ts`、`src/host/draft.ts`、`tests/draft-contract.test.mjs`、技术方案 T2.2–T3 |
| D59 | **纯起草会话与需求修正**：`draft-session.ts` 以无 React/DSH 依赖的多轮状态机作为唯一业务所有者*（原暂留的旧单轮导出已按 D67 移除；零生产调用方导出与 10 个无错误码同步迁移已按 D72 收口进 `DraftWorkspaceEdit`）*。每 3 轮（探索/改写组按各自组内轮数）有 `clarify` 才进入检查点暂存问题，继续不调模型；重复 `turn.id` 拒绝不重复计轮；改历史不重置轮数。局部引文唯一命中才替换，重复引文标待复核不猜位置；未选不等于否决，明确否决与硬要求独立投影；手改普通选择仅在改写成功后取代，删除硬要求不撤销且否定句不误拦冲突。智能改写按实际 `draft/clarify` 分流，待办改写跨轮复用同一 ID；取消回原位，放弃改写/探索恢复原稿或反馈并保留已收紧限制；单层撤销不带回撤销的反馈与专属回答，保留独立修正与收紧限制。同正文新 `generationId` 使旧建议失效。撤回授权先升 `authVersion` 再中止，连带失效派生问题/检查点/回答/摘要与未重授权载荷；仅按可见正文重授权不复活旧引用。多聊天注册表按 `(instanceId, chatId)` 分区，20 MiB 预算超限拒绝且不自动淘汰未完成稿。`ai-panel-session.ts` 仅投影 `draftView`，视图严格互斥*（已按 D71 剥离，起草宿主自持 `DraftHostView`）*。 | `src/client/utils/draft-session.ts`、`src/client/utils/ai-panel-session.ts`、`tests/draft-session.test.mjs`、`tests/ai-panel-session.test.mjs`、技术方案 T2/T4/T5.2 |
| D60 | **需求证据核验与最终正文验收**：`src/text.ts#extractProtectedLiterals`（原 `src/host/text.ts`，见 D69）统一提取占位符、非纯数字代码、命令与非纯数字日期/比例路径。新增无宿主依赖的 `src/draft-constraints.ts`（`isClauseNegated`、`extractRejectedTarget`、`deriveSelfConstraints`、`checkEffectiveHardConstraints`；`HARD_RULE_SPECS` 已按 D69 移除），供宿主最终正文验收与客户端写前检查复用；`filledVariables` 豁免已正常填值的占位符。`src/host/draft.ts` 保留 `parseDraftTurnResult` 05 契约签名，并新增 `deriveEffectiveConstraints`、`classifyBriefProvenance`、`acceptDraftTurnCandidate`（`parse → evidence → pre-merge → merge → final-body` 五段式，验收通过后零修改）*（原过渡加固的 `parseDraftResult` 已按 D67 移除；`parseDraftTurnResult` 与零消费者 `classifyBriefProvenance`/`provenance` 已按 D73 移除，`deriveEffectiveConstraints` 降为私有）*。只有 `origin === "confirmation"` 或已选选择题选项可签发 `confirmed`；`goal`/`stage`/`deliverable` 与推断恒为 `understanding`；非 `spec` 材料/搜索/助手消息不进入硬约束且自称确认仅作 `material-unverified` 与低置信提示。所有失败诊断只返回 `{ reason, stage, sourceId?, message }` 静态信息，不回显用户输入、材料、引文或模型输出；不可识别的间接语义越权与隐含外发记入各规则边界，不靠无限重试或全拒绝掩盖。 | `src/text.ts`、`src/draft-constraints.ts`、`src/host/draft.ts`、`tests/draft-assumptions.test.mjs`、`tests/draft-fidelity.test.mjs`、技术方案 T2.1/T5.3 |
| D61 | **多轮起草端点、验收接线与旧协议迁移**：移除旧单轮生成器 `draftPromptCore`，`draft-prompt.ts` 统一按 T5.3 七段顺序及 `(action, mode)` 合法输出矩阵*（现按 D73 统一消费 `src/draft-limits.ts#allowedDraftResultKinds`）*组装多轮指令。`src/host/ai.ts` 新增 `DraftOwner.draft.status()` / `authorizeDetailed()`*（已按 D74 收口为 `status()`/`authorize()`/`invalidate()`，并由 `DraftCall.resolveFailure` 缓存首次失效码）*（区分 `no-llm` / `not-configured` / `route` / `target-stale`，空或半配置不视为就绪）、`draftTurnCore`（剥离 `target`，调用 `acceptDraftTurnCandidate` 并在 `candidate-accepted` 前完成拒绝，返回结果零修改，低置信 `warnings` 独立挂载）、`draftCheckCore`（仅 `{ body, basis }`）及 `draftRefineCore`（复用 `refinePromptCore`，传空标签 `[]` 且不读 `store.listTags()`；*已按 D74 删除纯透传层，路由直调 `refinePromptCore`*）。`routes.ts` 注册 `GET /ai/draft/target` 与 `POST /ai/draft/{turn,check,refine}`（均设 `Cache-Control: no-store`，失败按 `DRAFT_FAILURE_STATUS` 映射状态码，原 `DRAFT_FAILURES` 见 D73）；仅宿主确认无任何可撤回材料/派生状态的 `start`/`regenerate` 允许同目标诊断一次，检查/增强与含材料或派生状态请求一律单次执行且绕过缓存。`BadRequest` 携带可选 `code` 使起草协议的非法 JSON / 超限返回结构化 400（保留 D11 `Connection: close`）。`http.ts` 保护 `probe` 路径下的主动取消不被误报为探测超时；`api.ts` 新增 4 个端点方法且遇旧宿主 404 不降级重发。旧 `POST /ai/draft` 与带 `draftContext` 的 `POST /ai/check` 恒在模型前返回 `409 version-incompatible`；普通 `POST /ai/refine` 契约不变，T6 新旧混用已按 D68 运维口径裁定，不再阻塞发布。 | `src/types.ts`、`src/host/{draft-prompt,ai,routes}.ts`、`src/client/utils/{http,api}.ts`、`tests/{api,draft-endpoints,ai-errors-route,ai-cache-integration,host-lifecycle,draft-assumptions,http}.test.mjs`、技术方案 T3/T5–T6 |
| D62 | **独立起草工作区与页面内恢复（07）**：保持现有插槽、`inject` 与 `ctx.inject` 顺序不变，复用 `shell.overlay` → `PromptSurfaceHost.tsx` 托管居中起草工作区（关闭态与无确认时仍 `return null`）。新增无顶层 React/DOM/DSH 依赖的 `draft-workspace-host.ts`*（同步转发方法与 `refreshChatPreview`/`setChatPreviewSelection`、`warningsByResult` Map 已按 D72 收口进 `editWorkspace`、`commitSession` 与 `DraftResultRecord.warnings`）*，经 `activateDraftInstance`/`disposeDraftInstance` 按 `(instanceId, chatId)` 管理页面内临时草稿，使用全局单调 `allocateDraftEntryGeneration()` 防止同聊天重挂碰撞；缺失聊天身份不回退默认键、不复用其他稿件；实例卸载清理内存并中止在途请求。关闭隐藏保留原稿与 `composerBaseline`，恢复时不请求模型；已有稿新建与放弃均需 `requestConfirm` 确认，确认期间切聊天或重挂使确认失效。`GET /ai/draft/target` 与 `POST /ai/draft/turn` 对 `not-configured` / `unavailable` / `404` / `version-incompatible` / `409 target-stale` 均清除 `auth.target`、禁用提交与重试，绝不自动试发或回退旧端点。取消严格先更新 `cancelDraftTurn` 并清缓存快照再 `abort`；复制正文保稿不关闭；与管理面板互斥。`AIPolishButton.tsx` 移除旧内联起草表单与旧端点调用，保留普通润色/检查/模板增强与浮层 claim。`ConfirmDialog` 补齐取消初始焦点、Tab 焦点循环、IME 安全 `Esc` 与安全焦点归还；`PromptDraftForm.tsx` 采用主题变量、响应式单/双栏、Tab 环与正确单/多选 ARIA 语义，暂不接未证实成功归因的 `setDraft`。 | `src/client/index.ts`、`src/client/utils/{draft-workspace-host,draft-session,ai-panel-session,i18n}.ts`、`src/client/components/{AIPolishButton,PromptDraftForm,PromptSurfaceHost}.tsx`、`tests/{draft-workspace-host,draft-session,ai-panel-session,i18n}.test.mjs`、交互设计 U1/U4–U5、技术方案 T1/T4/T5.1/T6 |
| D63 | **澄清、检查点与需求摘要接线（08）**：新增无 React/DOM/DSH 依赖的纯投影模块 `draft-exploration-view.ts`*（已按 D72 重命名深化为 `draft-view.ts`，裁除死字段并收口 `PromptDraftForm.tsx` 可测判定）*（`projectRoundBadge`、`projectStoppedDirectIntent`、`projectQuestionControls`、`projectBriefSummary`、`projectHistoryGroups`、`projectCorrectionTargets`、`previewCorrectionImpact`、`projectOldDraftDiff`），`PromptDraftForm.tsx` 只做 U1–U3 渲染接线，不引入通用动态表单或额外模型审查。`draft-session.ts` 仅补 `EvidenceRecord.round`/`turnId`（累计轮次供按轮折叠与展示，不预测总数）、`viewingOldDraftFrom`（回看旧稿严格只读，退出恢复原步，各出口清理）、`sourceTextById` 兼容纯选择题 `selected` 局部引文，以及 `pendingOverwrite` 阻断 `prepareDraftTurn`。`draft-workspace-host.ts` 暴露 `confirmOverwrite`/`cancelOverwrite`/`abandonExplore`/`viewOldDraft`/`exitOldDraft`/`adoptOldDraft`*（无错误码同步动作已按 D72 合流进 `editWorkspace`）*，`submitTurn` 返回提交布尔值（仅成功提交才清空修正输入，取消与失败保留），候选 `warnings` 归属到 `pendingOverwrite.candidate.generationId` 而不污染旧稿*（已按 D72 纳入 `DraftResultRecord.warnings`）*，`copyBody` 在回看旧稿时复制展示的 `modelBody`，且 `editWorkspace` 在 `pendingOverwrite` 期间拒写。摘要默认仅展开理解与「需要你注意」，严格区分用户确认证据与模型理解；已确认、假设与缺失、待核实、来源、历史均默认折叠。窄屏下打开修正编辑器自动展开摘要 `<details>`，修正校验错误（如 `quote-not-found`）直通错误栏可见呈现。旧稿分叉与采纳同时受硬冲突和撤回授权检查约束（现统一为全部 7 条硬规则，见 D69）。 | `src/client/utils/{draft-view,draft-session,draft-workspace-host,i18n}.ts`、`src/client/components/PromptDraftForm.tsx`、`tests/{draft-view,draft-session,draft-workspace-host}.test.mjs`、交互设计 U1–U3/U6b/U6c/U6i |
| D64 | **rc.5 起草目标解锁（用户明确授权）**：`src/index.ts#apply` 在每个 `llm` 注入内维护实例级 `adapterRev`，传给 `registerLlm(llmCtx.llm, host, () => adapterRev)` 并在 `llm/adapters-updated` 时递增与失效 `host.draft`；`loader/volatile-update` 同样失效目标。其余保护全部保留（须显式选定非空 `aiProvider`/`aiModel`、单目标无跨提供方回退、`409 target-stale` 拦截伪造/过期快照、旧端点 `409 version-incompatible`、零结果缓存、`Cache-Control: no-store`）。已知限制：`dsh-v0.3.0-rc.5` 下同名 Adapter 不重注册、仅后台静默修改连接地址时不触发事件，待宿主提供官方连接代次后再收紧；T6 新旧混用已按 D68 运维口径裁定，不再阻塞发布。 | `src/index.ts`、`tests/host-lifecycle.test.mjs`、02/04 工单记录 |
| D65 | **改写保护、起草检查/增强往返与安全交付（10）**：`draft-session.ts` 补 `DraftComposerSnapshot`、`deriveWorkspaceEffectiveConstraints` 与 `canApplyWorkspaceCheckSuggestion`（原平行 `checkWorkspacePreWriteConstraints` 已按 D69 收口至 `inspectDraftConflicts`；`compactWorkspaceSnapshot` 已按 D72 降为 `putWorkspace` 内部实现）；撤销保留 `revoked` 授权记录，`compactWorkspaceSnapshot` 仅在授权失效（`!basisValid`）时清报告而保留只读过期报告。`composer-application.ts` 新增 `applyDraftToComposer`（原 `evaluateDraftWriteReadback` 与零适配器写入回执机制已按 D70 移除）：写前以 `draft-constraints.ts` 复核实际待写文本（含 `filledVariables` 豁免），核对进入基线/确认快照、`draftRev`、`captureInsertion`、锁定状态与内联引用；按 02 结论，无官方可归因回执（rc.5 `void`）只判 `unconfirmed` 保稿不自动清稿、不重复覆盖、不发送，仅可归因成功且归属令牌未过期才清理当前聊天会话。`draft-workspace-host.ts` 接通工作区内检查报告（`POST /ai/draft/check`）与模板增强/试填/存库（`POST /ai/draft/refine`，不改普通检查与存库；原共用 `ai-panel-session.ts` 切片已按 D71 迁入起草宿主本地子视图状态），瞬态 `DraftComposerEntry` 绑定不入会话状态，存库期间禁止关闭/取消（D52）。`TemplateVariablesDialog.tsx` 向下兼容透传 `filledNames`，`PromptDraftForm.tsx` 接通单层改写对照/撤销、反馈改写、更多菜单及共享 `ComposerApplyBanner`。 | `src/client/utils/{draft-session,composer-application,ai-panel-session,draft-workspace-host,i18n}.ts`、`src/client/components/{AIPolishButton,PromptDraftForm,PromptSurfaceHost,TemplateVariablesDialog}.tsx`、`tests/{draft-session,composer-application,ai-panel-session,ai-round-trip,draft-workspace-host}.test.mjs`、02/10 工单记录 |
| D66 | **可预览聊天引用、撤回隔离与重授权（09）**：`conversation-targets.ts` 新增 `subscribeUiConversation`，不改变 `ContextRecommendations.tsx` 行为。新增纯模块 `draft-chat-context.ts`（`extractOfficialChatSnapshot` 全量保序提取官方 `user`/`assistant` 可见文本、排除隐藏/未完成/非文本块、超 `DRAFT_LIMITS.fragment` 仅标 `exceedsLimit` 不截断；`createChatSnapshotReader` 按 `(instanceId, chatId, gen)` 隔离并在服务卸载、绑定/订阅/读快照失败时立即清旧快照且丢弃迟到通知；原 `projectSendScopeSummary` 与 6 个手动资料辅助已按 D72 分别迁入 `draft-view.ts` 与 `draft-session.ts`）。`draft-session.ts` 在 `DraftAuthorization`/`DraftResultRecord` 记录 `chatAuthorizedTarget`/`generatedTarget`：`authorizeChatFragments` 绑定接收方且拒空片段，目标变化（含同名不同 `bindingVersion`）与 `clearDraftTarget` 清空 `chatFragments` 并记旧快照失效；导出 `needsBodyReauthorization` 供 `draft-view.ts` 与宿主桥接复用。`routes.ts#isNonRevocableTurn` 收紧为仅 `action === "start"`，`regenerate` 即使不含 `chat` 字段也一律单次执行且零诊断/零缓存/零回退。`draft-workspace-host.ts` 接入默认关闭的 `chatPreview`（新消息仅标 `hasNewerMessages` 不自动混入、未就绪禁确认、刷新取消不泄露）、在途撤回先持久化递增 `authVersion` 再中止并排除派生内容、拒绝重授权零发送且确认仅授权当前可见正文不复活旧引用。`PromptDraftForm.tsx` 接入 `ChatContextSection`、多条手动资料与用途（修复空文本切换用途回弹；现按 D72 直接读写 `draft-session.ts` 单一事实源）、独立关键词搜索、「已引用对话」与「已确认需求」分离（忙态仍可移除）、撤回提示与 `ReauthReviewBanner`；零 DOM 抓取、零隐藏读取、零数据库写入。 | `src/client/utils/{conversation-targets,draft-chat-context,draft-session,draft-view,draft-workspace-host,i18n}.ts`、`src/host/routes.ts`、`src/client/components/PromptDraftForm.tsx`、`tests/{draft-chat-context,draft-session,draft-workspace-host,draft-endpoints}.test.mjs`、09 工单记录 |
| D67 | **工程收口、单轮残留清理、U6k 汇合与评测交接（11）**：`authorizeDraftTarget`/`clearDraftTarget` 在存在 `chatFragments` 或 chat 起源来源 ID 时统一复用 `revokeDraftAuthorization` 清理派生 `brief`/`questions`/`checkpoint`/`stopped`/`evidence` 及 `result`/`undo`/`checked` 依据；无 chat 引用时保留用户非 chat 需求。`draft-workspace-host.ts` 在 `requestUndo`/`confirmUndo`/`confirmOverwrite` 同步 `reauthReview` 状态，在 `probeTarget` 探测就绪或失败时统一对齐 `reauthReview` 与关闭旧 `chatPreview`。彻底删除单轮残留（`DraftSession`/`editDraftSession`/`prepareDraftGeneration`/`generateDraft`、`ai-panel-session.ts` 旧 `draft` 切片与意图、`composer-application.ts` 的 `confirmDraftApplication`/`DraftReplacement`、`api.draftPrompt` 与 `checkPrompt` 旧 `draftContext` 参数、`host/draft.ts` 的 `readDraftRequest`/`parseDraftResult`、`types.ts` 旧 `PromptDraft*` 类型）；宿主继续保留 `POST /ai/draft` 与 `draftContext` 的 `409 version-incompatible` 退役门禁（T6）。交付 `evaluations/draft-quality/{pair.mjs,blind.mjs,result-template.json}`（默认纯离线合成演练，真实运行缺授权参数即零调用拒绝）。 | `src/client/utils/{draft-session,draft-workspace-host,ai-panel-session,composer-application,api}.ts`、`src/host/draft.ts`、`src/types.ts`、`tests/{draft-acceptance-u6k,draft-eval-handoff,api,structured-output,draft-assumptions,draft-session,ai-panel-session,composer-application}.test.mjs`、`evaluations/draft-quality/{pair.mjs,blind.mjs,result-template.json,README.md}`、11 工单记录 |
| D68 | **T6 新旧混用发布阻塞按本地插件运维口径解除（用户裁定）**：本插件为本机自装 DSH 插件，升级后须重启 `dsh web` 并刷新全部已开标签页，不支持旧页面与新版后端混用。旧 `POST /ai/draft` 与带 `draftContext` 的 `POST /ai/check` 仍保持 `409 version-incompatible`，普通 `POST /ai/refine` 契约不变。 | README.zh.md、README.md、02/11 工单记录 |
| D69 | **有效硬约束与冲突检测统一收口**：将纯模块 `src/host/text.ts` 提升为 `src/text.ts`，消除 `src/draft-constraints.ts` 对 `src/host/` 的反向依赖。`src/draft-constraints.ts` 统一承载 `collectSupersessions`、`stripUniqueQuotes`、`deriveEffectiveConstraintSet` 与全 7 条硬规则校验（`checkParaphrase` 统一覆盖 `hard` / `tightenedRestriction` / `requirement` / `confirmation` 的非阻塞改写复核提示）。宿主 `draft.ts#deriveEffectiveConstraints` 与客户端 `draft-session.ts#deriveWorkspaceEffectiveConstraints` 改为薄映射，修复 `idea`/`evidence` 未落位局部修正漏剥离漂移。`inspectDraftConflicts`、`adoptOldDraft` 与 `draft-exploration-view.ts`（Brief 摘要按 `(code, sourceId)` 去重 `warnings`、旧稿差异）统一收口至 `ConstraintCheckResult`，复用现有静态 `HARD_RULE_KEYS`/`WARNING_KEYS`。删除 `HARD_RULE_SPECS`、`findReadonlyWriteConflictMatch`、`findOfflineNetworkConflictMatch`、`checkWorkspacePreWriteConstraints`、`DraftConflict`/`DraftReviewFlag`/`DraftConflictReport` 及 3 条旧 i18n key（`ai.draft.conflictReadonly`/`conflictOffline`/`hardRequirementDeleted`）。 | `GLOSSARY.md`、`src/text.ts`、`src/draft-constraints.ts`、`src/host/draft.ts`、`src/client/utils/{draft-session,draft-exploration-view,i18n}.ts`、`src/client/components/PromptDraftForm.tsx`、`tests/{text,draft-fidelity,draft-session,draft-exploration-view}.test.mjs` |
| D70 | **移除 rc.5 下零适配器的 Composer 写入回执机制**：`dsh-v0.3.0-rc.5` 下 `InputActions.setDraft` 返回 `void` 且生产调用方（`AIPolishButton.tsx`）仅传入 `{ readState, actions }`，从未传入 `readAfter` 或 `verifyWrite`。按「无第二适配器不保留假想接缝」删除 `DraftWriteReceipt`、`evaluateDraftWriteReadback`、`normalizeDraftText`、`readAfter`/`receipt`、`"applied"`、`"write-rejected"`、`unconfirmed.before`、`verifying`、`WriteToken`/`writeSeq`/`isWriteTokenAlive`/`clearAppliedSession`/`settleAsyncWrite` 与 `ai.draft.applyVerifying`（`confirmComposerApply` 改为同步）。完整保留写前 7 条有效硬约束复核、基线/`draftRev`/`captureInsertion`/锁定态/内联引用确认、`write-threw` 拦截与 `unconfirmed` 保稿契约；待 DSH 宿主提供官方可归因回执后再接入真实适配器。 | `src/client/utils/{composer-application,draft-workspace-host,i18n}.ts`、`src/client/components/PromptDraftForm.tsx`、`tests/{composer-application,draft-workspace-host}.test.mjs` |
| D71 | **将起草会话从面板会话剥离并移除单来源往返表**：D62 将起草工作区迁入 `PromptSurfaceHost` 后，`draft-workspace-host.ts` 仍实例化第二份与 `AIPolishButton` 零共享状态的 `PanelState`，导致 12 个起草专属意图、零读者 `draftView` 与 `panel.template`/`panel.save` 跨接缝泄漏；且 `AIPolishButton` 仅允许 `source === "composer"`。现从 `ai-panel-session.ts` 删除 `draftWorkspace` 切片、`request.trip`、`source` 与 13 个起草/无用相位与意图，删除 `ai-round-trip.ts`（含其测试）与零读者 `draft-session.ts#projectDraftWorkspaceView`；`draft-workspace-host.ts` 改为自持极简子视图状态（`phase`/`template`/`save`/`fillTarget`/`copyFeedback`/`errorKey`/`failedOperation`）并通过 `DraftHostView` 对外投影（快照不再暴露原始 `panel`），精确保留起草检查/增强失败后的 `failedOperation` 原操作重试与存库禁关语义。 | `GLOSSARY.md`、`src/client/utils/{ai-panel-session,draft-workspace-host,draft-session}.ts`、`src/client/components/{AIPolishButton,PromptDraftForm,PromptSurfaceHost}.tsx`、`tests/{ai-panel-session,draft-workspace-host}.test.mjs` |
| D72 | **深化客户端起草会话并收口 `draft-workspace-host`**：① `draft-session.ts` 删除 4 个零生产调用方导出（`projectDraftTurnPayload`/`deleteChatWorkspace`/`canRetrySubmission`/`compactWorkspaceSnapshot` 降为私有），将 10 个无错误码同步状态迁移（覆盖确认/取消、放弃探索/改写、回看/退出旧稿、撤销请求/确认/取消、带入检查建议）与 3 个参考资料编辑动作（`addReference`/`updateReference`/`removeReference`，支持空草稿行并在请求载荷、约束与 `sourceTextById` 中统一按 `trim()` 过滤）合流进 `DraftWorkspaceEdit`；`DraftResultRecord` 新增 `warnings`，随覆盖与撤销自然流转。② `draft-workspace-host.ts` 删除外部 `warningsByResult` Map、`setChatPreviewSelection` 与重复的 `refreshChatPreview`（返回方法 56 → 44），引入单一内部事务点 `commitSession` 统一对齐 `reauthReview`（`auto` 在 `false→true` 自动拉起、`false` 自动归零并保留用户已取消的紧凑条，修正编辑正文漏对齐）、`composerApply`（修正 `adoptOldDraft`/`viewOldDraft` 漏清）与 `errorKey`。③ `draft-chat-context.ts` 回归纯官方聊天快照适配器（删去 `projectSendScopeSummary` 与 6 个参考资料辅助）；`draft-exploration-view.ts` 重命名深化为 `draft-view.ts`，裁除 7 个死投影字段与 `hasUnsubmittedQuestionDraft` 导出，接管 `projectReauthScopeSummary`、`projectReferenceEditor`、`projectReceiverStatus`、`projectDraftStepTitle`、`projectResultActions` 与 12 层 `resolveDraftEscapeAction`；`PromptDraftForm.tsx` 移除内联可测判定与 `IdeaScreen` 的 `refDrafts` `useEffect` 双向镜像。 | `src/client/utils/{draft-session,draft-workspace-host,draft-chat-context,draft-view}.ts`、`src/client/components/PromptDraftForm.tsx`、`tests/{draft-session,draft-workspace-host,draft-chat-context,draft-view,draft-acceptance-u6k}.test.mjs` |
| D73 | **裁撤宿主零消费者 `provenance` 计算、收口 `src/host/draft.ts` 并统一动作结果矩阵与预算常量**：① 删除 `classifyBriefProvenance`、`BriefItemProvenance`、`DraftBriefProvenance`、`DraftCandidateAcceptance.provenance` 与死字段 `SourceEntry.canConfirm`（消除每次验收对 `buildSourceIndex` 的二次重建；完整保留 Stage 2 拒绝门禁与非 `spec` 材料警告）。② 删除零生产调用方导出 `matchesDraftQuestions` 与 `parseDraftTurnResult`，将 `deriveEffectiveConstraints` 降为私有，使 `src/host/draft.ts` 仅暴露 4 个生产入口（`readDraftTurn`/`readDraftCheckRequest`/`readDraftRefineRequest`/`acceptDraftTurnCandidate`）。③ 在 `src/draft-limits.ts` 新增唯一真源 `allowedDraftResultKinds` 与 `isDraftResultKindAllowed`，由 `host/draft.ts`、`host/draft-prompt.ts` 与 `client/utils/draft-session.ts` 三处共用；将 `types.ts#DRAFT_FEEDBACK_MAX_LENGTH` 归入 `DRAFT_LIMITS.feedback`；删除零调用方 `draftWindowFit` 并将 `DRAFT_FAILURES` 精简为无 `recovery` 死字段的 `DRAFT_FAILURE_STATUS`。 | `src/types.ts`、`src/draft-limits.ts`、`src/host/{draft,draft-prompt,routes}.ts`、`src/client/utils/draft-session.ts`、`src/client/components/PromptDraftForm.tsx`、`tests/{draft-contract,draft-fidelity,structured-output,draft-session}.test.mjs` |
| D74 | **收口宿主 `发送许可` 接缝、清理薄透传与路由死代码**：① `src/host/ai.ts#DraftOwner.draft` 删除有损包装 `authorize()` 与零外部调用方 `target()`，将 `authorizeDetailed` 重命名为唯一授权入口 `authorize()`（仅保留 `status`/`authorize`/`invalidate` 三个正交方法，D64 `connectionRevision` 契约不变）；`DraftCall` 内部缓存 `current()` 首次观测到的 `staleCode` 并暴露 `resolveFailure(code)`（不污染通用 `AiErrorCode` 与 `ai-execution.ts`）；删除纯透传 `draftRefineCore`。② `src/host/routes.ts` 删除 `isNonRevocableTurn` 中不可达的 `explore`/`revise`/`revision` 死代码、`resolveDraftFailureCode` 跨接缝反查及与 `dispatch` 重复的 `Cache-Control: no-store`（保留 `POST /ai/check` 带 `draftContext` 处），并以私有辅助 `handleDraftPost` 收口 3 个起草 POST handler（`/ai/draft/refine` 直调 `ai.refinePromptCore`）。③ 从 `src/host/draft-search.ts` 抽出纯函数 `parseDraftSourceUrl`，由 `readDraftSources` 与 `src/host/draft.ts#readTurnInput` 共用，解除严格拒绝路径对截断函数的借调。 | `src/host/{ai,routes,draft-search,draft}.ts`、`tests/helpers/draft-runtime.mjs`、`tests/{host-lifecycle,ai-cache-integration,draft-assumptions,ai-errors-route,draft-endpoints,draft-contract}.test.mjs` |

---

## 7. 质量门禁与验收纪律

验证门禁见 [AGENTS.md](../AGENTS.md#命令与完成标准)，复跑步骤见 [README](../README.zh.md#开发)。构建检查打包输入；smoke 执行 bundle，检查模块与插槽注册、注入顺序和源码指纹（D12）。它不是浏览器或真实 DSH 端到端测试。

组件接线用 DSH 现场验收。记录代码基线、实际点测结果、未验证项及副作用；不要把纯模块测试或历史点测当成当前现场验证。历史记录与离线评估的入口见 §9。

---

## 8. 已知取舍

- **词库入口与 `#` 浮层**：候选在屏时，词库入口拦截非指针激活（`event.detail === 0`）；指针点击不走此分支。关闭词库面板不主动恢复 `#` 候选（`PromptLibraryButton.tsx`；早期取舍见规格 §13.10-五和 P8 记录）。
- **填窗局部态**：逐键填值随弹窗卸载丢失。显式关闭词库会清除待执行动作；临时让位只可保留未提交的填窗选择。已记住的值不受卸载影响（`TemplateVariablesDialog.tsx`、`PromptLibraryButton.tsx`、D15、D31）。
- **浮层落点**：AI 结果面板锚在输入框旁，可能遮挡部分输入区（`AIPolishButton.tsx#ANCHOR`；P8 记录）。
- **设置首屏**：设置 store 先提供默认值，再用宿主配置或 HTTP 读取结果更新。因此隐藏入口在设置就绪前可能短暂出现。早期采样只代表当时的宿主和代码（`settings-store.ts`）。

[社区功能提案](proposals/2026-10-03-pending-features-from-community-plugins.md) 是历史材料，不是现行待办。

---

## 9. 术语与来源

下表用于阅读现行实现与历史决策；领域建模时另查根目录的 [GLOSSARY.md](../GLOSSARY.md)。

| 术语 | 含义 |
|---|---|
| 写回缝 | 把 AI 结果写回提示词正文的**唯一**路径（`aiWriteBack: true`） |
| 悬浮层三面 | 词库选择器 / AI 面板 / `#` 候选，见 §4.3；不含管理弹窗。 |
| 检查报告 | 对一份提示词输入的诊断结果，不是可应用的改稿。 |
| 普通检查会话 | 针对一次 Composer 草稿检查，从取得检查原文到勾选建议、生成改稿和确认覆盖的过程。重新检查开启新一轮。 |
| 起草检查 | 针对起草结果的检查。报告中的建议可带回起草反馈，不直接改写稿件。 |
| 增强原文 | 发起「增强为模板」时的正文快照，可来自 Composer 草稿或当前起草稿。 |
| 最终模板 | 当前编辑正文与已勾选建议合成的模板，保留变量占位符。 |
| 试填稿 | 用最终模板生成的一次性填值结果，只用于应用到 Composer，不替换最终模板。 |
| 方向记录 | meta `pl:refined-dir:<id>`，值为裸的 `original` / `refined`；空串 = 无记录 |
| 技能归属 | 本机提示词与技能目录之间的绑定。词库条目移入回收站后仍持有绑定；备份中的同名记录不构成本机归属。 |
| 技能过期 | 有技能归属，且尚待重导或提示词在技能导出后又有改动。判定见 `src/skill-badge.ts#isSkillStale`。 |
| 沉淀 | 用户将提示词存入词库：手动新建、保存选中文字或当前草稿，也可把增强后的模板存为条目。 |
| 淘汰预演 | 客户端按共享键序预演受害者并确认。宿主在创建事务内核对已批准的 ID |

### 历史资料与排障

- 早期规格、P1–P8 计划与现场记录、上游分析已从当前树移除。需要追溯时，从 `8a759cc` 查阅原 `docs/` 树；`71f1fd9` 记录了退役原因。§6 中以 `§13` 开头的条目编号指向早期规格。
- [起草关键假设评估](../evaluations/draft-assumptions/README.md) 保留冻结基线、离线回放及证据边界，不代表真实模型或当前 DSH 现场验收。
- 模型配置与日志用法见 [AI 模型排障](troubleshooting-ai.md)。
