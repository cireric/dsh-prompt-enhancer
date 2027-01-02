/**
 * 结构化输出提取的 interface 测试：文本 → JSON 对象。
 * 以及四个能力解析器共用同一容忍策略的跨能力对照。
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readJsonObject } from "../src/host/structured-output.ts";
import { parsePromptCheck } from "../src/host/check.ts";
import { acceptDraftTurnCandidate } from "../src/host/draft.ts";
import { parseRefineResult } from "../src/host/refine.ts";

const shapes = (json) => [
  ["裸 JSON", json],
  ["整串围栏", "```json\n" + json + "\n```"],
  ["围栏 + 前后散文", "好的，以下是结果：\n```json\n" + json + "\n```\n请查收。"],
  ["散文 + 花括号", "好的，以下是结果：" + json + " 请查收。"],
];

test("readJsonObject：四种常见形态都能取到同一个对象", () => {
  for (const [name, input] of shapes('{"ok":1}')) {
    assert.deepEqual(readJsonObject(input), { ok: true, value: { ok: 1 } }, name);
  }
});

test("readJsonObject：字符串内的花括号与转义不参与配平", () => {
  const input = '说明：{"body":"含 } 与 \\"引号\\" 的正文","nested":{"a":{"b":1}}} 完毕';
  assert.deepEqual(readJsonObject(input), {
    ok: true,
    value: { body: '含 } 与 "引号" 的正文', nested: { a: { b: 1 } } },
  });
});

test("readJsonObject：跳过坏候选，取第一个能解析的对象", () => {
  const input = '示例 {不是 JSON}，真正结果：{"ok":true}';
  assert.deepEqual(readJsonObject(input), { ok: true, value: { ok: true } });
});

test("readJsonObject：数组不算对象（不得取数组元素）", () => {
  assert.deepEqual(readJsonObject('[{"a":1}]'), { ok: false, reason: "invalid-json" });
  assert.deepEqual(readJsonObject('结果如下：[{"a":1}]'), { ok: false, reason: "invalid-json" });
});

test("readJsonObject：空文本 / 无对象 / 坏 JSON 的原因可辨", () => {
  assert.deepEqual(readJsonObject("   "), { ok: false, reason: "no-object" });
  assert.deepEqual(readJsonObject("只是一段闲聊"), { ok: false, reason: "no-object" });
  assert.deepEqual(readJsonObject("{缺引号的 JSON}"), { ok: false, reason: "invalid-json" });
});

test("跨能力：同一段四种形态在 check / draft / refine 都通过", () => {
  const draftRequest = {
    action: "start",
    mode: "direct",
    target: { provider: "fake", model: "chat", bindingVersion: "v1" },
    input: { idea: "草稿" },
  };
  const checkJson = JSON.stringify({ findings: [{ quote: "草稿", issue: "问题", suggestion: "改法" }] });
  const draftJson = JSON.stringify({
    kind: "draft",
    brief: { goal: "目标", stage: "execute", deliverable: "提示词", items: [] },
    body: "正文",
    assumptions: [],
  });
  const refineJson = JSON.stringify({ title: "T", tags: [], summary: "", body: "正文" });

  for (const [name, input] of shapes(checkJson)) {
    const report = parsePromptCheck(input, "草稿");
    assert.equal(report?.findings.length, 1, `check / ${name}`);
    assert.equal(report.findings[0].quote, "草稿");
  }
  for (const [name, input] of shapes(draftJson)) {
    const parsed = acceptDraftTurnCandidate(input, draftRequest);
    assert.equal(parsed.ok, true, `draft / ${name}`);
    assert.equal(parsed.value.kind, "draft", `draft / ${name}`);
  }
  for (const [name, input] of shapes(refineJson)) {
    assert.equal(parseRefineResult(input)?.body, "正文", `refine / ${name}`);
  }
});

test("跨能力：数组输出在四个解析器都判失败", () => {
  const draftRequest = {
    action: "start",
    mode: "direct",
    target: { provider: "fake", model: "chat", bindingVersion: "v1" },
    input: { idea: "草稿" },
  };
  const array = '[{"quote":"草稿","issue":"问题","suggestion":"改法"}]';
  assert.equal(parsePromptCheck(array, "草稿"), undefined);
  assert.equal(acceptDraftTurnCandidate(array, draftRequest).ok, false);
  assert.equal(parseRefineResult(array), undefined);
});
