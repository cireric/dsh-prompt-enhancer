import assert from "node:assert/strict";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";

const home = fs.mkdtempSync(join(tmpdir(), "dpe-export-"));
process.env.DSH_HOME = home;
after(() => fs.rmSync(home, { recursive: true, force: true }));
const store = await import("../src/host/store.ts");
const { exportPromptAsSkill, SkillExportError } = await import("../src/host/skill-export.ts");

function conflict(input) {
  let token;
  assert.throws(() => exportPromptAsSkill(input), (error) => {
    assert.ok(error instanceof SkillExportError);
    assert.equal(error.kind, "conflict");
    assert.equal(error.conflict?.name, input.name);
    token = error.conflict.token;
    assert.ok(token);
    return true;
  });
  return token;
}

function competingExport(name) {
  const owner = store.createPrompt({ title: name, body: "原正文" });
  const next = store.createPrompt({ title: name, body: "新正文" });
  const { path } = exportPromptAsSkill({ promptId: owner.id, name });
  const input = { promptId: next.id, name };
  return { owner, path, input, conflictToken: conflict(input) };
}

test("目标文件变化使旧确认失效，重新确认后转移唯一归属", () => {
  const { owner, path, input, conflictToken } = competingExport("changed-file");
  fs.writeFileSync(path, "外部编辑");
  const fresh = conflict({ ...input, conflictToken });
  assert.notEqual(fresh, conflictToken);
  assert.equal(fs.readFileSync(path, "utf8"), "外部编辑");
  assert.equal(store.getPrompt(owner.id).skillName, input.name);
  assert.equal(store.getPrompt(input.promptId).skillName, undefined);

  const receipt = exportPromptAsSkill({ ...input, conflictToken: fresh });
  assert.equal(receipt.path, path);
  assert.match(fs.readFileSync(path, "utf8"), /新正文/);
  assert.equal(store.getPrompt(owner.id).skillName, undefined);
  assert.equal(store.getPrompt(input.promptId).skillName, input.name);
});

test("手写技能消失后旧确认失效，不重建文件或取得归属", () => {
  const name = "removed-file";
  const dir = join(home, "skills", name);
  const path = join(dir, "SKILL.md");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path, "手写技能");
  const prompt = store.createPrompt({ title: name, body: "正文" });
  const input = { promptId: prompt.id, name };
  const conflictToken = conflict(input);
  fs.unlinkSync(path);
  assert.throws(() => exportPromptAsSkill({ ...input, conflictToken }), (error) =>
    error instanceof SkillExportError && error.kind === "conflict" && error.conflict === undefined);
  assert.equal(fs.existsSync(path), false);
  assert.equal(store.getPrompt(prompt.id).skillName, undefined);
});

test("确认后部分写入失败，回滚双方归属并保留原文件", (t) => {
  const { owner, path, input, conflictToken } = competingExport("partial-write");
  const original = fs.readFileSync(path, "utf8");
  const write = fs.writeFileSync;
  const mock = t.mock.method(fs, "writeFileSync", (fd) => {
    write(fd, "partial");
    throw new Error("模拟磁盘故障");
  });
  syncBuiltinESMExports();
  try {
    assert.throws(() => exportPromptAsSkill({ ...input, conflictToken }), /模拟磁盘故障/);
  } finally {
    mock.mock.restore();
    syncBuiltinESMExports();
  }
  assert.equal(store.getPrompt(owner.id).skillName, input.name);
  assert.equal(store.getPrompt(input.promptId).skillName, undefined);
  assert.equal(fs.readFileSync(path, "utf8"), original);
  assert.deepEqual(fs.readdirSync(dirname(path)), ["SKILL.md"]);
});
