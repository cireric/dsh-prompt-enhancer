/**
 * 备份信封校验的纯函数测试：接受的最小/完整形态，以及每一类拒绝原因。
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateBackup } from "../src/host/backup-schema.ts";
import { BACKUP_VERSION } from "../src/types.ts";

const backup = (over = {}) => ({
  version: BACKUP_VERSION,
  exportedAt: 1,
  prompts: [{ id: "p1", title: "T", body: "B", tags: ["x"], updatedAt: 5, createdAt: 4 }],
  tags: [{ name: "x", createdAt: 9 }],
  ...over,
});

test("最小备份：补默认值，skillExportedAt 强制 0", () => {
  const result = validateBackup({ version: BACKUP_VERSION, prompts: [{ id: "p", body: "b", skillExportedAt: 123 }] });
  assert.equal(result.ok, true);
  const p = result.value.prompts[0];
  assert.equal(p.id, "p");
  assert.equal(p.body, "b");
  assert.deepEqual(p.tags, []);
  assert.equal(p.createdAt, 0);
  assert.equal(p.skillExportedAt, 0, "本机归属不得从备份认领");
  assert.equal(result.value.tags.length, 0);
});

test("完整备份：变量、标签、AI 来源原样恢复", () => {
  const result = validateBackup(backup({
    prompts: [{
      id: "p1", title: "T", body: "B {{v}}", tags: [" x ", "x"], updatedAt: 5, createdAt: 4,
      variables: [{ name: "v", description: "说明", defaultValue: "d" }],
      sourceBody: "原文", aiRefined: 1, aiRefinedAt: 3, usageCount: 2, lastUsedAt: 1, skillExportedAt: 99,
    }],
  }));
  assert.equal(result.ok, true);
  const p = result.value.prompts[0];
  assert.deepEqual(p.tags, ["x"], "标签归一去重");
  assert.deepEqual(p.variables, [{ name: "v", description: "说明", defaultValue: "d" }]);
  assert.equal(p.aiRefined, true);
  assert.equal(p.skillExportedAt, 0);
  assert.deepEqual(result.value.tags, [{ name: "x", createdAt: 9 }]);
});

test("拒绝：非对象 / 版本不符 / prompts 缺失", () => {
  assert.deepEqual(validateBackup(null), { ok: false, error: "备份内容不是对象" });
  assert.deepEqual(validateBackup("x"), { ok: false, error: "备份内容不是对象" });
  assert.equal(validateBackup({ version: 999, prompts: [] }).error.includes("备份版本不匹配"), true);
  assert.deepEqual(validateBackup({ version: BACKUP_VERSION }), { ok: false, error: "备份缺少 prompts 数组" });
});

test("拒绝：条目缺 id / 重复 id / 缺 body / 变量无效", () => {
  assert.equal(validateBackup(backup({ prompts: [{}] })).error, "第 1 条缺少 id");
  assert.equal(
    validateBackup(backup({ prompts: [{ id: "a", body: "b" }, { id: "a", body: "c" }] })).error,
    "第 2 条含重复的提示词 id：a",
  );
  assert.equal(validateBackup(backup({ prompts: [{ id: "a" }] })).error, "第 1 条缺少 body");
  assert.equal(
    validateBackup(backup({ prompts: [{ id: "a", body: "b", variables: "bad" }] })).error,
    "第 1 条变量配置无效",
  );
});

test("拒绝：时间/计数必须是非负安全整数", () => {
  const result = validateBackup(backup({ prompts: [{ id: "a", body: "b", usageCount: -1 }] }));
  assert.equal(result.ok, false);
  assert.match(result.error, /usageCount 必须是非负安全整数/);
});

test("拒绝：标签 createdAt 非整数；无名字的标签忽略", () => {
  assert.match(
    validateBackup(backup({ tags: [{ name: "x", createdAt: 1.5 }] })).error,
    /标签 x 的 createdAt 必须是非负安全整数/,
  );
  const result = validateBackup(backup({ tags: [{ name: "  " }, { name: "ok" }] }));
  assert.equal(result.ok, true);
  assert.deepEqual(result.value.tags.map((t) => t.name), ["ok"]);
});
