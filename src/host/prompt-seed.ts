/**
 * 空库首启的欢迎提示词（纯构造，不触库）。
 *
 * 从 `store.ts` 抽出：文案与默认字段是产品内容，不是存储语义；`now` 由调用方给，
 * 写入路径仍由 store 的 `insertPrompt` 统一完成。
 */
import { randomUUID } from "node:crypto";
import type { Prompt } from "../types.ts";

/** 空库首启播种 1 条中文欢迎提示词（P2-D4：不读 `settings.yaml` 的 locale）。 */
export function welcomePrompt(now: number): Prompt {
  return {
    id: randomUUID(),
    title: "欢迎使用提示词增强",
    body: [
      "这是你保存的第一条提示词，也是本插件的上手引导。",
      "",
      "你可以这样使用它：",
      "· 在输入框旁打开词库，插入 / 覆盖 / 插入并发送常用提示词；",
      "· 输入 # 触发实时筛选，快速挑一条；",
      "· 选中聊天里的文字，或把当前草稿一键存为提示词；",
      "· 用 AI 优化润色正文，并随时在「原文 ↔ 优化稿」之间切换。",
      "",
      "也可以直接编辑这条提示词，换成你自己的内容。",
    ].join("\n"),
    tags: ["欢迎"],
    aiRefined: false,
    aiRefinedAt: 0,
    createdAt: now,
    updatedAt: now,
    usageCount: 0,
    lastUsedAt: 0,
    skillExportedAt: 0,
  };
}
