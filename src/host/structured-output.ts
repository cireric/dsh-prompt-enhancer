/**
 * 结构化输出的提取模块（内容验收的第一段）：把模型文本变成 JSON 对象。
 *
 * 只回答「对象在哪、能不能解析」，不回答「字段够不够」——字段校验仍归各能力的解析器
 * （check 的 quote 必须在原文、draft 的假设必须在正文、refine 的字面保留）。
 *
 * 容忍策略只有一份：整串 JSON → 每个围栏块 → 每个「不在数组里的 `{`」起做字符串感知的配平扫描。
 * 解析器不因模型多说了「以下是结果」而失败，也不把数组元素误当成对象。
 *
 * 本模块零依赖（不 import 宿主包 / node:*），可直接用 node --test 验证。
 */

export type JsonRead =
  | { readonly ok: true; readonly value: Record<string, unknown> }
  | { readonly ok: false; readonly reason: "no-object" | "invalid-json" };

/** 从模型文本里取出第一个合法的 JSON 对象。 */
export function readJsonObject(text: string): JsonRead {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, reason: "no-object" };

  const whole = asObject(parseJson(trimmed));
  if (whole) return { ok: true, value: whole };

  for (const block of fencedBlocks(trimmed)) {
    const parsed = asObject(parseJson(block.trim()));
    if (parsed) return { ok: true, value: parsed };
  }

  for (const start of objectStarts(trimmed)) {
    const end = balancedEnd(trimmed, start);
    if (end === -1) continue;
    const parsed = asObject(parseJson(trimmed.slice(start, end + 1)));
    if (parsed) return { ok: true, value: parsed };
  }

  return { ok: false, reason: trimmed.includes("{") ? "invalid-json" : "no-object" };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function asObject(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

/** 围栏块内容（```json … ``` 或 ``` … ```）；不匹配行内代码。 */
function* fencedBlocks(text: string): Generator<string> {
  const pattern = /```[a-zA-Z0-9_-]*[ \t]*\r?\n([\s\S]*?)```/g;
  for (const match of text.matchAll(pattern)) {
    if (match[1] !== undefined) yield match[1];
  }
}

/**
 * 所有「不在数组里」的 `{` 的位置。
 * 数组里的对象（`[{"a":1}]`）不算候选：契约是「一个 JSON 对象」，取数组元素等于猜。
 */
function* objectStarts(text: string): Generator<number> {
  let inString = false;
  let escaped = false;
  let arrayDepth = 0;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "[") arrayDepth++;
    else if (char === "]") arrayDepth = Math.max(0, arrayDepth - 1);
    else if (char === "{" && arrayDepth === 0) yield index;
  }
}

/** 从 start 的 `{` 起配平，返回配对的 `}` 下标；字符串内的括号与转义不计。 */
function balancedEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < text.length; index++) {
    const char = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth++;
    else if (char === "}") {
      depth--;
      if (depth === 0) return index;
    }
  }
  return -1;
}
