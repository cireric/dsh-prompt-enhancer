/**
 * 排序策略的纯函数测试：四档排序、默认档的新鲜/热门/尾部、时钟注入、不改入参。
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { FRESH_MS, sortPrompts } from "../src/host/prompt-sort.ts";

const prompt = (id, { createdAt = 0, updatedAt = 0, usageCount = 0, lastUsedAt = 0 } = {}) => ({
  id, title: id, body: id, tags: [], aiRefined: false, aiRefinedAt: 0,
  createdAt, updatedAt, usageCount, lastUsedAt, skillExportedAt: 0,
});

test("created / updated / used 三档按对应字段降序", () => {
  const list = [
    prompt("a", { createdAt: 1, updatedAt: 3, usageCount: 0, lastUsedAt: 9 }),
    prompt("b", { createdAt: 3, updatedAt: 1, usageCount: 2, lastUsedAt: 1 }),
    prompt("c", { createdAt: 2, updatedAt: 2, usageCount: 2, lastUsedAt: 8 }),
  ];
  assert.deepEqual(sortPrompts(list, "created").map((p) => p.id), ["b", "c", "a"]);
  assert.deepEqual(sortPrompts(list, "updated").map((p) => p.id), ["a", "c", "b"]);
  assert.deepEqual(sortPrompts(list, "used").map((p) => p.id), ["c", "b", "a"], "usage 相同时按 lastUsedAt 降序");
});

test("默认档：7 天内新建置顶，其后热门 top3，再按 updated / usage", () => {
  const now = 100 * FRESH_MS;
  const list = [
    prompt("old-hot", { createdAt: now - FRESH_MS * 2, updatedAt: 5, usageCount: 9 }),
    prompt("fresh-1", { createdAt: now - 10, updatedAt: 1 }),
    prompt("fresh-2", { createdAt: now - 20, updatedAt: 2 }),
    prompt("old-cold", { createdAt: now - FRESH_MS * 3, updatedAt: 7 }),
    prompt("old-warm", { createdAt: now - FRESH_MS * 2, updatedAt: 3, usageCount: 1 }),
  ];
  assert.deepEqual(
    sortPrompts(list, "default", now).map((p) => p.id),
    ["fresh-1", "fresh-2", "old-hot", "old-warm", "old-cold"],
  );
});

test("新鲜窗口边界：恰好 7 天不算新鲜，7 天减 1ms 算", () => {
  const now = 10 * FRESH_MS;
  const atEdge = prompt("edge", { createdAt: now - FRESH_MS, updatedAt: 1 });
  const justOld = prompt("old", { createdAt: now - FRESH_MS - 1, updatedAt: 99 });
  const inside = prompt("inside", { createdAt: now - FRESH_MS + 1, updatedAt: 0 });
  // 若 edge 被误判为新鲜，它会在 old 之前；判对时两者都落入尾部，按 updated 降序 old 在前。
  assert.deepEqual(
    sortPrompts([atEdge, justOld, inside], "default", now).map((p) => p.id),
    ["inside", "old", "edge"],
  );
});

test("不改动入参数组", () => {
  const list = [prompt("a", { createdAt: 1 }), prompt("b", { createdAt: 2 })];
  const before = list.map((p) => p.id);
  sortPrompts(list, "created");
  assert.deepEqual(list.map((p) => p.id), before);
});
