/** 首启欢迎提示词的纯构造测试。 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { welcomePrompt } from "../src/host/prompt-seed.ts";

test("welcomePrompt：完整 Prompt、时间戳来自入参、无技能归属", () => {
  const prompt = welcomePrompt(1234);
  assert.ok(prompt.id);
  assert.equal(prompt.title, "欢迎使用提示词增强");
  assert.deepEqual(prompt.tags, ["欢迎"]);
  assert.equal(prompt.createdAt, 1234);
  assert.equal(prompt.updatedAt, 1234);
  assert.equal(prompt.aiRefined, false);
  assert.equal(prompt.aiRefinedAt, 0);
  assert.equal(prompt.usageCount, 0);
  assert.equal(prompt.lastUsedAt, 0);
  assert.equal(prompt.skillExportedAt, 0);
  assert.equal(prompt.skillName, undefined);
  assert.match(prompt.body, /插入 \/ 覆盖 \/ 插入并发送/);
  assert.match(prompt.body, /输入 # 触发实时筛选/);
});

test("welcomePrompt：每次调用生成不同 id", () => {
  assert.notEqual(welcomePrompt(1).id, welcomePrompt(1).id);
});
