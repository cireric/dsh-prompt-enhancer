/**
 * 备份信封的校验（纯函数，不触库）。
 *
 * 从 `store.ts` 抽出：这是 wire 契约，不是存储实现。错误字符串**逐字保留**——它们是
 * `importPrompts` 透传给 400 响应的用户文案。
 */
import { readTemplateVariables } from "../template-variables.ts";
import { normalizeTags } from "../tags.ts";
import { BACKUP_VERSION, clampTitle, isNonnegativeSafeInteger, type Prompt } from "../types.ts";

export interface ValidatedBackup {
  prompts: Prompt[];
  tags: Array<{ name: string; createdAt: number }>;
}

/** 校验信封：版本不符 / `prompts` 非数组 / 元素缺 `id` 或 `body` 一律拒绝（不静默跳过）。 */
export function validateBackup(input: unknown): { ok: true; value: ValidatedBackup } | { ok: false; error: string } {
  if (typeof input !== "object" || input === null) return { ok: false, error: "备份内容不是对象" };
  const raw = input as Record<string, unknown>;

  if (raw.version !== BACKUP_VERSION) {
    return { ok: false, error: `备份版本不匹配（期望 ${BACKUP_VERSION}，实际 ${String(raw.version)}）` };
  }
  if (!Array.isArray(raw.prompts)) return { ok: false, error: "备份缺少 prompts 数组" };

  const prompts: Prompt[] = [];
  const ids = new Set<string>();
  for (const [index, item] of raw.prompts.entries()) {
    if (typeof item !== "object" || item === null) return { ok: false, error: `第 ${index + 1} 条不是对象` };
    const e = item as Record<string, unknown>;
    if (typeof e.id !== "string" || !e.id) return { ok: false, error: `第 ${index + 1} 条缺少 id` };
    if (ids.has(e.id)) return { ok: false, error: `第 ${index + 1} 条含重复的提示词 id：${e.id}` };
    ids.add(e.id);
    if (typeof e.body !== "string") return { ok: false, error: `第 ${index + 1} 条缺少 body` };
    const variables = readTemplateVariables(e.variables);
    if (e.variables !== undefined && !variables) {
      return { ok: false, error: `第 ${index + 1} 条变量配置无效` };
    }
    const { updatedAt = 0, createdAt = updatedAt, aiRefinedAt = 0, usageCount = 0, lastUsedAt = 0, skillExportedAt = 0 } = e;
    const numbers = { updatedAt, createdAt, aiRefinedAt, usageCount, lastUsedAt, skillExportedAt };
    for (const [field, value] of Object.entries(numbers)) {
      if (!isNonnegativeSafeInteger(value)) {
        return { ok: false, error: `第 ${index + 1} 条的 ${field} 必须是非负安全整数` };
      }
    }
    prompts.push({
      id: e.id,
      title: typeof e.title === "string" ? clampTitle(e.title) : "",
      body: e.body,
      tags: Array.isArray(e.tags) ? normalizeTags(e.tags.filter((t): t is string => typeof t === "string")) : [],
      summary: typeof e.summary === "string" ? e.summary : undefined,
      ...(variables?.length ? { variables } : {}),
      sourceBody: typeof e.sourceBody === "string" ? e.sourceBody : undefined,
      aiRefined: e.aiRefined === true || e.aiRefined === 1,
      ...(numbers as Record<keyof typeof numbers, number>),
      skillExportedAt: 0,
    });
  }

  const tags: Array<{ name: string; createdAt: number }> = [];
  if (Array.isArray(raw.tags)) {
    for (const item of raw.tags) {
      if (typeof item !== "object" || item === null) continue;
      const t = item as Record<string, unknown>;
      if (typeof t.name === "string" && t.name.trim()) {
        const { createdAt = Date.now() } = t;
        if (!isNonnegativeSafeInteger(createdAt)) {
          return { ok: false, error: `标签 ${t.name.trim()} 的 createdAt 必须是非负安全整数` };
        }
        tags.push({ name: t.name.trim(), createdAt });
      }
    }
  }

  return { ok: true, value: { prompts, tags } };
}
