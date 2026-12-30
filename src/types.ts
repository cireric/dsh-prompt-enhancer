/**
 * 插件共享的纯类型与常量（host 与 client 皆不依赖任何宿主服务）。
 *
 * 本文件不含任何运行时代码生成语法（`erasableSyntaxOnly` 强制），
 * 以便测试直接 import `.ts` 源码执行。
 */

import type { ConstraintWarning } from "./draft-constraints.ts";

/** 小标题允许的最大字符数（中文按字计，超长直接截断）。 */
export const TITLE_MAX_LEN = 25;

/** 提示词最大存储数量（超出时按规格 §4.4 的淘汰策略清理）。 */
export const DEFAULT_MAX_PROMPT_COUNT = 300;

/** 数据库 schema 版本，写入 meta 表。v4：修复旧库中的无效整数。 */
export const SCHEMA_VERSION = 4;

/** 导入导出信封的版本号（与参考项目同构，见规格 §4.3）。 */
export const BACKUP_VERSION = 1;

/** SQLite 中按 JavaScript number 读取的计数与时间戳。 */
export function isNonnegativeSafeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/** 唯一路由前缀：host 注册（routes.ts）与 client 调用（api.ts）共用，避免两处字面量漂移。 */
export const API_PREFIX = "/api/prompt-enhancer";

/** 把小标题限制在 TITLE_MAX_LEN 个字符内。 */
export function clampTitle(title: string): string {
  return title.slice(0, TITLE_MAX_LEN);
}

/** 一条模板变量的人工配置。 */
export interface TemplateVariable {
  name: string;
  description?: string;
  defaultValue?: string;
}

/** A read-only finding about the text of a draft. */
export interface PromptCheckFinding {
  quote: string;
  issue: string;
  suggestion: string;
}

export interface PromptCheckResult {
  findings: PromptCheckFinding[];
}

export interface PromptCheckRevisionRequest {
  body: string;
  findings: PromptCheckFinding[];
}

export interface PromptCheckRevision {
  body: string;
  pending: string[];
}

export interface PromptDraftQuestion {
  question: string;
  options: string[];
}

export interface PromptDraftContext {
  idea: string;
  executor?: string;
  /** Absent on the first request. Present to generate after the clarification round. */
  answers?: Array<{ question: string; answer: string }>;
  references?: string;
  sources?: PromptDraftSource[];
  feedbackHistory?: string[];
}

export interface PromptDraftRequest extends PromptDraftContext {
  revision?: { body: string; feedback: string };
}

export const DRAFT_FEEDBACK_MAX_LENGTH = 2000;

export interface DraftTarget { provider: string; model: string; bindingVersion: string }
export type DraftTargetStatus =
  | { status: "ready"; target: DraftTarget }
  | { status: "not-configured" }
  | { status: "unavailable"; reason: "no-llm" | "route" };
export type DraftBrief = {
  goal: string;
  stage: "explore" | "decide" | "plan" | "execute";
  deliverable: string;
  items: Array<{
    text: string;
    kind: "quote" | "preference" | "inference" | "suggestion" | "assumption" | "pending" | "rejection-proposal";
    sourceIds: string[];
    quote?: string;
  }>;
};
export type DraftCorrection = { id: string; text: string; replaces: { id: string; quote?: string } };
export type DraftEvidence =
  | ({ origin: "answer" } & DraftAnswer)
  | { id: string; text: string; origin: "feedback" | "confirmation" | "requirement" | "rejection" }
  | { id: string; text: string; origin: "correction"; replaces?: DraftCorrection["replaces"] };
export interface DraftTurnInput {
  idea: string;
  executor?: string;
  references?: Array<{ id: string; purpose: "background" | "fact" | "style" | "spec"; text: string }>;
  sources?: Array<PromptDraftSource & { id: string }>;
  chat?: Array<{ id: string; role: "user" | "assistant"; text: string }>;
  evidence?: DraftEvidence[];
  brief?: DraftBrief;
}
export type DraftAnswer = { id: string; question: string; text?: string } & (
  | { type: "text"; text: string }
  | { type: "single" | "multiple"; options: string[]; selected: string[] }
);
type DraftRevision = NonNullable<PromptDraftRequest["revision"]> & { id: string };
export type DraftTurnRequest = { target: DraftTarget; input: DraftTurnInput } & (
  | { action: "start"; mode: "smart" | "direct" }
  | { action: "regenerate"; mode: "direct" }
  | { action: "explore"; mode: "smart"; body: string; basis: DraftBrief }
  | { action: "correct"; mode: "smart"; correction: DraftCorrection; revision?: DraftRevision }
  | { action: "revise"; mode: "smart" | "direct"; revision: DraftRevision }
  | { action: "answer"; revision?: DraftRevision } & (
    | { mode: "smart"; turn: { id: string; answers: DraftAnswer[] } }
    | { mode: "direct"; turn: { id: string; answers: DraftAnswer[]; finishOnly?: true } }
  )
);

export type DraftTurnQuestion = { question: string; impact: string } & (
  | { type: "text" }
  | { type: "single" | "multiple"; options: string[]; recommendation?: { option: string; reason: string } }
);
export type DraftTurnResult = { brief: DraftBrief; warnings?: readonly ConstraintWarning[] } & (
  | { kind: "clarify"; questions: DraftTurnQuestion[] }
  | { kind: "reviewed"; reason: string }
  | { kind: "draft"; body: string; assumptions: string[]; missingInputs?: string[]; toVerify?: string[] }
);
export type DraftCheckBasis = Pick<DraftTurnInput, "idea" | "executor" | "evidence" | "brief">;
export interface DraftCheckRequest { target: DraftTarget; body: string; basis: DraftCheckBasis }
export interface DraftRefineRequest { target: DraftTarget; body: string }

export interface PromptDraftSource {
  url: string;
  title?: string;
  snippet?: string;
}

export type PromptDraftSearchResult =
  | { status: "found"; sources: PromptDraftSource[] }
  | { status: "unavailable" | "empty" | "failed" };

export type PromptDraftResult =
  | { kind: "clarify"; questions: PromptDraftQuestion[] }
  | { kind: "draft"; body: string; understanding?: string; assumptions: string[]; missingInputs?: string[]; toVerify?: string[] };

/** 一条提示词。 */
export interface Prompt {
  id: string;
  /** Host-issued revision for optimistic content edits. */
  contentVersion?: string;
  title: string;
  body: string;
  tags: string[];
  summary?: string;
  variables?: TemplateVariable[];
  /** AI 优化前原文；非空即可在「原文 ↔ 优化稿」之间双向切换（规格 §4.4）。 */
  sourceBody?: string;
  aiRefined: boolean;
  aiRefinedAt: number;
  createdAt: number;
  updatedAt: number;
  usageCount: number;
  lastUsedAt: number;
  /** 本机提示词绑定的 DSH 技能目录名；undefined 表示未绑定。 */
  skillName?: string;
  /** 技能同步时间；有归属时，0 表示待重导，非零值用于判断是否过期。 */
  skillExportedAt: number;
}

/** 读取类端点返回的提示词：`contentVersion` 在 wire 上恒有（路由的 `versioned()` 补齐）。 */
export type PromptPayload = Prompt & { contentVersion: string };

/** 回收站条目（提示词行 + 删除时间）。 */
export interface TrashItem extends Prompt {
  deletedAt: number;
}

/** 模型提供方与模型清单（设置页与 `/ai/providers` 共用）。 */
export interface AiSelectable {
  provider: string;
  name: string;
  models: Array<{ id: string; name: string }>;
}

/** AI 生成的技能描述符（三字段全部落盘）。 */
export interface SkillDescriptor {
  name: string;
  description: string;
  whenToUse?: string;
}

/** 技能导出回执。 */
export interface SkillExportReceipt {
  name: string;
  /** 宿主算出的目标 SKILL.md 绝对路径；客户端不得自行拼接。 */
  path?: string;
  prompt?: PromptPayload;
}

/** 新建提示词的入参。 */
export interface PromptInput {
  title: string;
  body: string;
  tags?: string[];
  summary?: string;
  variables?: TemplateVariable[];
}

/** 更新提示词的补丁（仅传入的字段生效）。 */
export interface PromptPatch {
  title?: string;
  body?: string;
  tags?: string[];
  summary?: string;
  variables?: TemplateVariable[];
  sourceBody?: string;
  aiRefined?: boolean;
  aiRefinedAt?: number;
}

/** 宿主普通 PUT 可直接修改的提示词字段；技能归属字段显式拒绝。 */
export const PROMPT_WRITABLE_KEYS = ["title", "body", "tags", "summary", "variables"] as const;

/** 客户端可经 PUT 写入的补丁子集（不含 `sourceBody` / `aiRefined` / `aiRefinedAt`）。 */
export type PromptWritablePatch = Pick<PromptPatch, (typeof PROMPT_WRITABLE_KEYS)[number]>;

/**
 * `store.updatePrompt` 可接受的补丁类型（§13.13）：与 `PromptWritablePatch` 同键集。
 * AI 三字段（`sourceBody` / `aiRefined` / `aiRefinedAt`）只能由 `aiWriteBack: true`
 * 在 store 内部派生（§13.8-决定四的写回缝唯一性），任何调用方都不得经补丁直接写。
 */
export type PromptInternalPatch = PromptWritablePatch;

/** 插件设置（规格 §4.2）。P3 由它派生宿主 settings 命名空间的 schema。 */
export interface PluginSettings {
  panelWidth: number;
  panelHeight: number;
  showComposerButton: boolean;
  composerButtonIconOnly: boolean;
  showAIPolishButton: boolean;
  aiPolishButtonIconOnly: boolean;
  hashTriggerEnabled: boolean;
  contextRecommendEnabled: boolean;
  selectionAddEnabled: boolean;
  showSidebarButton: boolean;
  maxPromptCount: number;
  aiProvider: string;
  aiModel: string;
}

/** 设置默认值。 */
export const DEFAULT_SETTINGS: PluginSettings = {
  panelWidth: 420,
  panelHeight: 560,
  showComposerButton: true,
  composerButtonIconOnly: true,
  showAIPolishButton: true,
  aiPolishButtonIconOnly: true,
  hashTriggerEnabled: true,
  contextRecommendEnabled: true,
  selectionAddEnabled: true,
  showSidebarButton: true,
  maxPromptCount: DEFAULT_MAX_PROMPT_COUNT,
  aiProvider: "",
  aiModel: "",
};

/** 导入导出信封（与参考项目同构：旧插件导出可直接导入）。 */
export interface PromptBackup {
  version: number;
  exportedAt: number;
  prompts: Prompt[];
  tags: Array<{ name: string; createdAt: number }>;
}

/** 列表排序方式：默认三段式 / 最近更新 / 最常使用 / 最近创建。 */
export type PromptSort = "default" | "updated" | "used" | "created";

/** `listPrompts` 的筛选与排序选项。 */
export interface ListPromptsOptions {
  /** 大小写不敏感子串，匹配 title / body / tags。 */
  q?: string;
  /** 精确匹配某一个标签。 */
  tag?: string;
  sort?: PromptSort;
}

/** 导入预览统计。 */
export interface ImportStats {
  added: number;
  overwritten: number;
  total: number;
}

/** 导入结果：未确认时只返回预览，已确认时同时返回落库统计；失败走 StoreError。 */
export type ImportResult =
  | { ok: true; applied: false; stats: ImportStats }
  | {
      ok: true;
      applied: true;
      stats: ImportStats;
      /** 已确认导入在同一事务内替换的条目 ID（含回收站）。 */
      overwrittenIds: string[];
      /** 被替换且保留本机技能归属的条目 ID；客户端保留其重导描述符。 */
      preservedSkillIds: string[];
    };
