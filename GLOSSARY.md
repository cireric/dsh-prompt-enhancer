# GLOSSARY

## 宿主装配

**宿主绑定（host binding）** — 一次 `apply` 为自己的 HTTP 路由提供的配置引用、设置写入目标和可选搜索服务。两个实例可以使用同一个服务对象，但卸载一个实例不会撤销另一个的绑定。与 LLM 绑定的区别见[架构决策 D30、D50](docs/architecture.md)。

**设置条目 ID（settings entry ID）** — 宿主定位插件配置时使用的 `entry.options.id`，不是可能带路径前缀的 `entry.id`，也不是词库中的提示词 ID。

## AI 候选执行

**能力调用（capability call）** — 一次能力请求从候选发现到结果返回的完整过程，包含轮、候选、总预算、诊断重试与内容验收。调用方只提供请求、验收规则与策略（轮数 / 是否诊断 / 是否缓存）；具体数值取预设，不由各能力各自记忆。

**候选路由（candidate route）** — 一次能力可用的一个 provider + model 组合。一次能力按候选顺序轮询，候选清单由目录和模型元数据决定。见 `src/host/ai-execution.ts` 的 `AiRoute`。

**候选执行模块（candidate-execution module）** — 执行一次能力调用的模块，实现候选轮询、接受 / 拒绝判定、预算、诊断重试与缓存回填。拒绝后同轮尝试下一个候选；整轮扫完全部失败，本轮才算失败。每个 LLM 绑定一个实例。

**内容验收（content validation）** — 对候选返回文本的解析与结构校验：先取出 JSON 对象（容忍围栏与前后散文，数组不算对象），再按各能力的字段规则判定（如技能描述符的 `parseSkillJson`：非 JSON 或无 `name` 即不合格）。只有通过内容验收才记 `candidate-accepted`；不合格记 `candidate-rejected` 并带错误码（解析失败属 `schema-mismatch`）。

**候选接受（candidate-accepted）** / **候选拒绝（candidate-rejected）** — 请求追踪里单次候选调用的结束状态事件。接受 = 传输成功且内容验收通过；拒绝 = 传输失败或内容不合格，事件带失败 code。

**轮（round）** — 一次完整扫过候选清单的执行过程；诊断重试算下一轮。技能描述符最多三轮；轮内按候选回退，轮间重试（描述符不叠加诊断注入重试）。一次能力的全部轮次、候选与排队共享同一个总预算（`AiBudget`）。

**技能描述符（skill descriptor）** — AI 为提示词生成的 `{ name, description, whenToUse? }` 三字段产物，全部落盘，写回类操作，不接结果缓存。

## AI 面板

**面板会话（panel session）** — AI 面板的相位、转移、重置与视图。状态按生命周期切片（请求 / 结果 / 检查 / 起草 / 模板 / 存库），转移只操作切片；视图是一个联合类型（报告 / 改稿 / 起草 / 模板 / 错误），不由压缩字符串二次推导。不触达 React、fetch 与 DOM。

