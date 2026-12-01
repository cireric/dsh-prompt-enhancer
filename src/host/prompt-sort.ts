/**
 * 提示词列表的排序策略（纯函数，零依赖）。
 *
 * 从 `store.ts` 抽出：排序是「怎么排」，不是「怎么存」。`now` 可注入，7 天新鲜窗口的边界
 * 才能在测试里稳定复现。
 */
import type { Prompt, PromptSort } from "../types.ts";

/** 新建提示词「置顶」的新鲜度窗口（默认排序用）。 */
export const FRESH_MS = 7 * 24 * 60 * 60 * 1000;

/** 返回新数组，不改入参。 */
export function sortPrompts(prompts: readonly Prompt[], sort: PromptSort, now = Date.now()): Prompt[] {
  const list = [...prompts];
  switch (sort) {
    case "created":
      return list.sort((a, b) => b.createdAt - a.createdAt);
    case "updated":
      return list.sort((a, b) => b.updatedAt - a.updatedAt);
    case "used":
      return list.sort((a, b) => b.usageCount - a.usageCount || b.lastUsedAt - a.lastUsedAt);
    default: {
      const fresh = list.filter((p) => now - p.createdAt < FRESH_MS).sort((a, b) => b.createdAt - a.createdAt);
      const freshIds = new Set(fresh.map((p) => p.id));
      const rest = list.filter((p) => !freshIds.has(p.id));
      const hot = rest
        .filter((p) => p.usageCount > 0)
        .sort((a, b) => b.usageCount - a.usageCount)
        .slice(0, 3);
      const hotIds = new Set(hot.map((p) => p.id));
      const tail = rest
        .filter((p) => !hotIds.has(p.id))
        .sort((a, b) => b.updatedAt - a.updatedAt || b.usageCount - a.usageCount);
      return [...fresh, ...hot, ...tail];
    }
  }
}
