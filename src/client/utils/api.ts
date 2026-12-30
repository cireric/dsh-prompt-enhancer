import { makeImportRequest } from "../../backup-transfer.ts";
import type { AiRefineResult } from "../../host/refine.ts";
import {
  type AiSelectable,
  type DraftCheckRequest,
  type DraftRefineRequest,
  type DraftTargetStatus,
  type DraftTurnRequest,
  type DraftTurnResult,
  type ImportResult,
  type PluginSettings,
  type PromptCheckResult,
  type PromptCheckRevision,
  type PromptCheckRevisionRequest,
  type PromptDraftContext,
  type PromptDraftRequest,
  type PromptDraftResult,
  type PromptDraftSearchResult,
  type PromptInput,
  type PromptPayload,
  type PromptSort,
  type PromptWritablePatch,
  type SkillDescriptor,
  type SkillExportReceipt,
  type TrashItem,
} from "../../types.ts";
import { request } from "./http.ts";

export { ApiError } from "./http.ts";
export type { AiRefineResult } from "../../host/refine.ts";
export type { AiSelectable, PromptPayload, SkillExportReceipt } from "../../types.ts";
export type { SkillDescriptor as SkillDescriptorPayload } from "../../types.ts";

/** 前端 AI 路由超时（120s，用户裁定）；超时由 AbortSignal.timeout 触发，分类见 ai-flow.ts#aiErrorKey。 */
export const AI_TIMEOUT_MS = 120_000;
const STRUCTURED_AI_TIMEOUT_MS = 225_000;

/**
 * `/ai/providers` 探测超时（15s）。
 *
 * 与 AI_TIMEOUT_MS 分开：探测只问「有没有可用模型」，不该让按钮等满 2 分钟。
 * 它是硬需求而非优化——任务 2 的重入闸门（busyRef）会一直持有到该请求落定，
 * 没有 signal 时一次挂起的 GET 等于 AI 按钮永久 disabled，而「最长约 2 分钟」
 * 那句文案约束不到这个请求。
 */
export const AI_PROBE_TIMEOUT_MS = 15_000;

/**
 * 清 per-prompt meta 键（`DELETE /meta/:key`）的超时（T7-1 / P7 §10.4-1）。
 *
 * **有界且独立命名**：它既不是 AI 调用超时（120s，真的在等模型），也不是探测超时（15s，只问
 * 「有没有可用模型」）——它等的是宿主一次 KV 删除。修前这条路由**不设超时**（`call()` 的
 * `timeoutMs` 缺省即不挂 signal）：一次挂住的 `DELETE /meta` 会让 `deletePrompts` 的
 * `Promise.allSettled` 永不落定 ⇒ 既无 `console.warn` 也无 UI 信号（P7 M7 的 Minor 3）。
 */
export const CLEAR_TIMEOUT_MS = 15_000;
const PROMPT_VERIFICATION_TIMEOUT_MS = 5_000;

/**
 * 端点声明：只描述路径、方法与超时策略；请求怎么发、信封怎么解归 `http.ts`。
 * 对外仍导出单一 `api` 门面；`ApiError` 由 http.ts 提供并在此 re-export，调用方 import 路径不变。
 */
export const api = {
  listPrompts: (opts: { q?: string; tag?: string; sort?: PromptSort } = {}) => {
    const qs = new URLSearchParams();
    if (opts.q) qs.set("q", opts.q);
    if (opts.tag) qs.set("tag", opts.tag);
    if (opts.sort) qs.set("sort", opts.sort);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<PromptPayload[]>({ method: "GET", path: `/prompts${suffix}` });
  },
  recordUsage: (id: string) => request<PromptPayload>({ method: "POST", path: `/prompts/${encodeURIComponent(id)}/use` }),
  getSettings: () => request<PluginSettings>({ method: "GET", path: "/settings" }),
  /** 写设置（降级路径：无 `configForms` 时用；有 form 时写走宿主 ConfigForm.set）。 */
  updateSettings: (patch: Partial<PluginSettings>) => request<PluginSettings>({ method: "PUT", path: "/settings", body: patch }),
  getMeta: (key: string) => request<{ key: string; value: string }>({ method: "GET", path: `/meta/${encodeURIComponent(key)}` }).then((r) => r.value),
  setMeta: (key: string, value: string, timeoutMs?: number) =>
    request<{ key: string; value: string }>({ method: "PUT", path: `/meta/${encodeURIComponent(key)}`, body: { value }, timeoutMs }),
  /**
   * 删一条 meta KV（`DELETE /meta/:key`，T6 / O-1）。**幂等**：键不存在时宿主同样回 ok
   * （`deleted: false` 只说明「这次没删到行」，不是失败）。**通用通道**：键名约定（`pl:...`）
   * 归调用方，宿主不认识它——故这里也不做任何键名特判，调用方拼好键名传进来即可。
   *
   * **超时（T7-1 / P7 §10.4-1）**：挂 `CLEAR_TIMEOUT_MS`（有界、独立命名）。到点 ⇒ `AbortSignal.timeout`
   * 中断请求 ⇒ `fetch` 拒绝（`DOMException: TimeoutError`）⇒ `deletePrompts` 的 `Promise.allSettled`
   * 记一笔 failed 并 `console.warn`。修前不设超时：挂住的 DELETE 让收尾永不落定，连 warn 都没有。
   */
  deleteMeta: (key: string) =>
    request<{ key: string; deleted: boolean }>({ method: "DELETE", path: `/meta/${encodeURIComponent(key)}`, timeoutMs: CLEAR_TIMEOUT_MS }),

  createPrompt: (input: PromptInput & { approvedEvictions?: string[] }) =>
    request<{ prompt: PromptPayload; evicted: string[] }>({ method: "POST", path: "/prompts", body: input }),
  /** 普通编辑只发可写字段；`aiWriteBack` 请求宿主派生 AI 来源，不直接提交来源或技能归属。 */
  updatePrompt: (id: string, patch: PromptWritablePatch & { aiWriteBack?: boolean; contentVersion?: string }) =>
    request<PromptPayload>({ method: "PUT", path: "/prompts/" + encodeURIComponent(id), body: patch }),
  rollbackPrompt: (id: string, contentVersion?: string) =>
    request<PromptPayload>({ method: "POST", path: "/prompts/" + encodeURIComponent(id) + "/rollback", body: contentVersion ? { contentVersion } : undefined }),
  /** 探测（T7-7）：`probe = true` ⇒ 到点抛**带标记**的 ApiError，分类器据此给「探测超时」专属文案。 */
  listAiProviders: () =>
    request<AiSelectable[]>({ method: "GET", path: "/ai/providers", timeoutMs: AI_PROBE_TIMEOUT_MS, probe: true }),
  /**
   * `keepVariables` **必填**（P5 延期 #9 / T6-A3）：缺省 `true` 会让漏传的调用方静默落回被否决的
   * 常量，改成必填即由编译期拦住漏传。运行期仍按 `!== false` 判定，JS 调用方缺省时的旧行为不变。
   */
  polishPrompt: (body: string, opts: { keepVariables: boolean }, signal?: AbortSignal) =>
    request<{ polished: string; summary?: string }>({
      method: "POST",
      path: "/ai/polish",
      body: { body, keepVariables: opts.keepVariables !== false, withSummary: false },
      timeoutMs: AI_TIMEOUT_MS,
      signal,
    }),
  checkPrompt: (body: string, signal?: AbortSignal, draftContext?: PromptDraftContext) =>
    request<PromptCheckResult>({ method: "POST", path: "/ai/check", body: { body, draftContext }, timeoutMs: STRUCTURED_AI_TIMEOUT_MS, signal }),
  reviseCheckedPrompt: (payload: PromptCheckRevisionRequest, signal?: AbortSignal) =>
    request<PromptCheckRevision>({ method: "POST", path: "/ai/check/revise", body: payload, timeoutMs: STRUCTURED_AI_TIMEOUT_MS, signal }),
  getDraftTarget: (signal?: AbortSignal) =>
    request<DraftTargetStatus>({
      method: "GET",
      path: "/ai/draft/target",
      timeoutMs: AI_PROBE_TIMEOUT_MS,
      signal,
      probe: true,
      cache: "no-store",
    }),
  draftTurn: (payload: DraftTurnRequest, signal?: AbortSignal) =>
    request<DraftTurnResult>({ method: "POST", path: "/ai/draft/turn", body: payload, timeoutMs: STRUCTURED_AI_TIMEOUT_MS, signal }),
  draftCheck: (payload: DraftCheckRequest, signal?: AbortSignal) =>
    request<PromptCheckResult>({ method: "POST", path: "/ai/draft/check", body: payload, timeoutMs: STRUCTURED_AI_TIMEOUT_MS, signal }),
  draftRefine: (payload: DraftRefineRequest, signal?: AbortSignal) =>
    request<AiRefineResult>({ method: "POST", path: "/ai/draft/refine", body: payload, timeoutMs: STRUCTURED_AI_TIMEOUT_MS, signal }),
  draftPrompt: (payload: PromptDraftRequest, signal?: AbortSignal) =>
    request<PromptDraftResult>({ method: "POST", path: "/ai/draft", body: payload, timeoutMs: STRUCTURED_AI_TIMEOUT_MS, signal }),
  searchDraft: (query: string, signal?: AbortSignal) =>
    request<PromptDraftSearchResult>({ method: "POST", path: "/ai/draft/search", body: { query }, timeoutMs: AI_PROBE_TIMEOUT_MS, signal }),
  refinePrompt: (body: string, signal?: AbortSignal) =>
    request<AiRefineResult>({ method: "POST", path: "/ai/refine", body: { body }, timeoutMs: STRUCTURED_AI_TIMEOUT_MS, signal }),
  /**
   * 逐条 AI 补全技能名与描述（`POST /ai/skill-descriptor`；规格 §7.6 的「AI 补全名称与描述」）。
   *
   * `body` 必填（宿主空 body 直接 400「缺少 body」）；`title` / `summary` / `tags` 是上下文，
   * 宿主原样喂给提示词。走 `AI_TIMEOUT_MS`（同 /ai/polish）；
   * AI 不可用 → 宿主 **503**，经 `call()` 变成带 status 的 ApiError（失败必须可见）。
   */
  aiSkillDescriptor: (input: { body: string; title?: string; summary?: string; tags?: string[] }) =>
    request<SkillDescriptor>({ method: "POST", path: "/ai/skill-descriptor", body: input, timeoutMs: AI_TIMEOUT_MS }),

  // ── 技能导出（P7 T2）──────────────────────────────────────────────────
  /**
   * 导出为官方 DSH 技能（`POST /skills/export`）。**不设超时**（写盘，同其余非 AI 路由，
   * 保持 P4 行为）。错误映射全部走 `call()` 的信封路径，调用方**按 status 分类**、不匹配文案：
   *   · 400 技能名非法 / description 兜底链全空（宿主原文）；
   *   · 404 提示词不存在；
   *   · 409 带宿主锁定的技能名及 `conflictToken`；确认后仅用该凭据重试。
   * 缺省不发的键由 `JSON.stringify` 丢弃：只传 `promptId` 时宿主自己推名字，候选序为
   * `prompt.skillName（非空）→ body.name → descriptor?.name`（**唯一事实源**：`routes.ts` 的技能导出分支）。
   */
  exportPromptAsSkill: (input: {
    promptId: string;
    name?: string;
    descriptor?: SkillDescriptor;
    conflictToken?: string;
  }) => request<SkillExportReceipt>({ method: "POST", path: "/skills/export", body: input }),

  // ── 提示词：单条读写（P6）──────────────────────────────────────────────
  /** 单条读取，不复用缓存；确认取用时传 signal，使等待有界且可取消。 */
  getPrompt: (id: string, signal?: AbortSignal) =>
    request<PromptPayload>({
      method: "GET",
      path: "/prompts/" + encodeURIComponent(id),
      timeoutMs: signal ? PROMPT_VERIFICATION_TIMEOUT_MS : undefined,
      signal,
      cache: "no-store",
    }),
  /** 软删除：进回收站（规格 §4.4），故返回的是「已删除」而不是被删实体。 */
  deletePrompt: (id: string) => request<{ deleted: true }>({ method: "DELETE", path: "/prompts/" + encodeURIComponent(id) }),

  // ── 标签（P6）──────────────────────────────────────────────────────────
  listTags: () => request<Array<{ name: string; count: number }>>({ method: "GET", path: "/tags" }),
  createTag: (name: string) => request<{ name: string }>({ method: "POST", path: "/tags", body: { name } }),
  /** 改名：旧名是路径段，新名在新体（宿主 PUT 只读 body.to）。 */
  renameTag: (from: string, to: string) =>
    request<{ affected: number }>({ method: "PUT", path: "/tags/" + encodeURIComponent(from), body: { to } }),
  /** 在用标签宿主回 400 并带用量（信封失败 → ApiError.status === 400），调用方按状态分类。 */
  deleteTag: (name: string) =>
    request<{ deleted: boolean; inUse: number }>({ method: "DELETE", path: "/tags/" + encodeURIComponent(name) }),

  // ── 回收站（P6）────────────────────────────────────────────────────────
  listTrash: () => request<TrashItem[]>({ method: "GET", path: "/trash" }),
  restoreTrash: (id: string) =>
    request<{ restored: number }>({ method: "POST", path: "/trash/" + encodeURIComponent(id) + "/restore" }),
  deleteTrash: (id: string) => request<{ removed: number }>({ method: "DELETE", path: "/trash/" + encodeURIComponent(id) }),
  /**
   * 清空回收站（T7 ⑦ / 修复轮 1）。回执**同时**给两样：
   *   · `removed` = 被删**条数**（既有形状，未变——不破坏任何既有读法）；
   *   · `ids` = 被**物理删除的 id 列表**——客户端按**它**清 per-prompt meta（`prompt-meta.ts#deletePrompts`）；
   *     面板列出的 items 是**打开那一刻**的快照，清空与列表之间的竞态窗口内新增的行同样被删，
   *     却不在快照里（按快照清键就会留下残键）。`ids.length === removed`。
   */
  emptyTrash: () => request<{ removed: number; ids: string[] }>({ method: "DELETE", path: "/trash" }),

  // ── 导入导出（P6）──────────────────────────────────────────────────────
  /**
   * 导入备份。**只是信封封装，语义照宿主**（P6-4 裁定）：confirm 不为 true 时宿主只回预览
   * （applied: false + stats），且**不**自动淘汰超限条目（「导入不淘汰」是用户裁定）。
   * confirm 缺省时不发该键（宿主同判为未确认），调用方显式传 true 才落库。
   */
  importBackup: (backup: unknown, confirm?: boolean) =>
    request<ImportResult>({ method: "POST", path: "/import", body: makeImportRequest(backup, confirm) }),
  /** 把备份写到宿主可写的绝对路径目录；文件名由服务端生成（客户端不能指定任意文件名）。 */
  exportBackup: (dir: string) =>
    request<{ path: string; prompts: number; tags: number }>({ method: "POST", path: "/export/save", body: { dir } }),
};
