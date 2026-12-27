/**
 * 技能导出**路由**的名字候选序（T6 / D-1 的宿主端；A / 重要-1 起改成**权威层**）。
 *
 * **现行次序**（`src/host/store.ts#recordSkillExport`，`src/host/skill-export.ts` 提供首次导出的候选）：
 *   `prompt.skillName（非空）→ body.name → descriptor?.name`
 *
 * 为什么名字序必须在**权威层**（而不是只靠客户端每次都显式下发）：目录名是这个技能在官方根下的
 * **身份**。客户端的 `exportNameLocked` / `precheckExport` 读的是**本地**列表里的 `skillName`，
 * 而本地列表可能陈旧（技能页只在挂载时读一次、或有别的入口根本不读）⇒ 「导出成功 → 再点 AI
 * 补全（真会换名）→ 再导出」会按 AI 名下发，**另建目录、旧目录从此无主**（后续对旧名 409）。
 * 承重不变量放权威层，任何新入口都自动被覆盖——与 R55 的教训同形。
 *
 * 故这里走**真实分发**：真的建目录、真的回名字、真的写库的 `skillName`，并比较**技能根下的目录集合**
 * （「有没有多出目录」比逐个 `existsSync` 更强：它同时挡住改名与另建）。
 *
 * 隔离：临时 `DSH_HOME`（`skills.exportSkill` 会真的写盘），绝不碰用户真实技能目录。
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { makeDispatch } from "./helpers/fake-http.mjs";

const home = mkdtempSync(join(tmpdir(), "dpe-skill-route-"));
process.env.DSH_HOME = home; // ← 必须在 import store / routes / paths 之前
const store = await import("../src/host/store.ts");
const { makeRoutes } = await import("../src/host/routes.ts");
const { dbPath, dshHome } = await import("../src/host/paths.ts");
const { API_PREFIX } = await import("../src/types.ts");
const { skillBadgeState } = await import("../src/skill-badge.ts");

after(() => rmSync(home, { recursive: true, force: true }));

/** 真跑一次分发的调用器（假 req/res 在 tests/helpers/fake-http.mjs）。 */
const dispatch = makeDispatch({ makeRoutes, API_PREFIX });

/** 真跑一次 POST（路径相对 API_PREFIX）。 */
const post = (path, body) => dispatch("POST", path, body);
const importBackup = (prompts, confirm = true) => post("/import", { backup: { version: 1, prompts }, confirm });
const conflictToken = (res) => {
  assert.equal(res.status, 409);
  const token = res.envelope.error.conflict?.token;
  assert.match(token, /^[a-f0-9]{64}$/);
  return token;
};

function legacyRow(sql, ...values) {
  const db = new DatabaseSync(dbPath());
  try {
    db.prepare(sql).run(...values);
  } finally {
    db.close();
  }
}

/** 建一条**已导出**的提示词（skillName = 目录名身份）。 */
async function exportedPrompt(title, skillName) {
  const p = store.createPrompt({ title, body: `${title} 的正文` });
  assert.equal((await post("/skills/export", { promptId: p.id, name: skillName })).status, 200);
  return p.id;
}

const skillDir = (name) => join(dshHome(), "skills", name);
const skillFile = (name) => join(skillDir(name), "SKILL.md");
/** 技能根下的目录名集合（排序后比较：导出前后「目录集合逐字不变」= 没改名也没另建）。 */
const skillNames = () => {
  const root = join(dshHome(), "skills");
  return existsSync(root) ? readdirSync(root).sort() : [];
};

test("D-1 宿主端：显式 name（= 已导出技能名）优先于 descriptor.name ⇒ 落在既有目录，**不另建**", async () => {
  const id = await exportedPrompt("周报生成", "mine");
  const res = await post("/skills/export", {
    promptId: id,
    name: "mine",
    descriptor: { name: "ai-renamed", description: "AI 描述" },
  });
  assert.equal(res.status, 200);
  assert.equal(res.envelope.data.name, "mine", "宿主取的是显式下发的锁定名");
  assert.equal(res.envelope.data.path, skillFile("mine"));
  assert.equal(existsSync(skillFile("mine")), true, "SKILL.md 写在既有目录里");
  assert.equal(existsSync(skillDir("ai-renamed")), false, "AI 名不得另建目录（旧目录会从此无主）");
  assert.equal(store.getPrompt(id).skillName, "mine", "库里的 skillName 不变");
});

test("A / 重要-1：**不下发** name 时也由 skillName 决定（descriptor.name 退到首次导出的候选）", async () => {
  const id = await exportedPrompt("周报生成 B", "mine-b");
  assert.equal(existsSync(skillFile("mine-b")), true, "先确认它在 mine-b 目录里");

  const res = await post("/skills/export", {
    promptId: id,
    descriptor: { name: "ai-renamed-b", description: "AI 描述" },
  });
  assert.equal(res.status, 200);
  assert.equal(res.envelope.data.name, "mine-b", "宿主候选序把 prompt.skillName 排在 descriptor.name 之前");
  assert.equal(res.envelope.data.path, skillFile("mine-b"));
  assert.equal(existsSync(skillDir("ai-renamed-b")), false, "不再另建目录（旧目录会从此无主）");
  assert.equal(store.getPrompt(id).skillName, "mine-b", "库里的 skillName 不变");
});

// ── A（重要-1）：权威层把「已导出条目的目录名」钉在 skillName 上 ──────────────────
//
// 变异靶：让请求候选名优先于 `prompt.skillName`。
// ⇒ 下面第一条必红（落盘名会变成 body.name、并另建一个目录）。

test("A / 重要-1：skillName 非空时，body.name 与 descriptor.name **都换了名**也仍落在既有目录", async () => {
  const id = await exportedPrompt("月报生成", "mine-locked");
  const before = skillNames();

  const res = await post("/skills/export", {
    promptId: id,
    name: "brand-new-ai-name",
    descriptor: { name: "descriptor-other-name", description: "AI 描述" },
  });
  assert.equal(res.status, 200);
  assert.equal(res.envelope.data.name, "mine-locked", "已导出的目录名只能由 skillName 决定（body.name 不得赢）");
  assert.equal(res.envelope.data.path, skillFile("mine-locked"));
  assert.equal(existsSync(skillFile("mine-locked")), true, "SKILL.md 写在既有目录里");
  assert.equal(existsSync(skillDir("brand-new-ai-name")), false, "body.name 不得另建目录");
  assert.equal(existsSync(skillDir("descriptor-other-name")), false, "descriptor.name 也不得另建目录");
  assert.equal(store.getPrompt(id).skillName, "mine-locked", "库里的 skillName 不变 ⇒ 旧目录不无主");
  assert.deepEqual(skillNames(), before, "技能根目录集合没有变化");
});

test("A / 重要-1 ②：同一次会话内连续两次导出（第二次带一个**不同的 AI 名**）⇒ 目录集合不变、skillName 不变", async () => {
  const created = store.createPrompt({ title: "连续导出", body: "连续导出的正文" });
  const before = skillNames();

  const first = await post("/skills/export", {
    promptId: created.id,
    name: "ai-first",
    descriptor: { name: "Ai First", description: "第一次" },
  });
  assert.equal(first.status, 200);
  assert.equal(first.envelope.data.name, "ai-first", "首次导出：skillName 还空着 ⇒ AI 名就是候选");
  assert.equal(store.getPrompt(created.id).skillName, "ai-first", "首次导出后名字进库 ⇒ 此后即锁定");
  const afterFirst = skillNames();
  assert.deepEqual(afterFirst, [...before, "ai-first"].sort(), "只多了 ai-first 一个目录");

  // **陈旧客户端形态**：本地列表还是导出前那一份（skillName 空）⇒ 它以为未锁定，按第二个 AI 名下发。
  // 这正是 A 的入口：技能页列表只在挂载时读一次 + 导出成功不刷新本地列表。
  const second = await post("/skills/export", {
    promptId: created.id,
    name: "ai-second",
    descriptor: { name: "Ai Second", description: "第二次" },
  });
  assert.equal(second.status, 200);
  assert.equal(second.envelope.data.name, "ai-first", "第二次仍落在第一次的目录（权威层不看客户端怎么想）");
  assert.equal(second.envelope.data.path, skillFile("ai-first"));
  assert.equal(store.getPrompt(created.id).skillName, "ai-first", "skillName 不变");
  assert.deepEqual(skillNames(), afterFirst, "目录集合逐字不变（不另建、旧目录不无主）");
  assert.equal(existsSync(skillDir("ai-second")), false, "第二个 AI 名一次都没落盘");
});

test("D-1 宿主端：未导出条目（无 skillName）仍按 AI 名建目录（AI 名是「尚未导出」条目的候选）", async () => {
  const created = store.createPrompt({ title: "全新条目", body: "全新条目的正文" });
  const res = await post("/skills/export", {
    promptId: created.id,
    name: "ai-first-name",
    descriptor: { name: "AI First Name", description: "AI 描述" },
  });
  assert.equal(res.status, 200);
  assert.equal(res.envelope.data.name, "ai-first-name");
  assert.equal(existsSync(skillFile("ai-first-name")), true);
  assert.equal(store.getPrompt(created.id).skillName, "ai-first-name", "首次导出的名字进库，此后即锁定");
});

test("覆盖确认在目标技能文件更新后失效", async () => {
  const owner = await exportedPrompt("现有技能", "changed-before-confirm");
  const p = store.createPrompt({ title: "接手", body: "new body" });
  const name = "changed-before-confirm";
  const first = await post("/skills/export", { promptId: p.id, name });
  assert.equal(first.status, 409);
  assert.equal(first.envelope.error.conflict?.name, name);
  const { token } = first.envelope.error.conflict;
  writeFileSync(skillFile(name), "externally updated, longer content");
  const retry = await post("/skills/export", { promptId: p.id, name, conflictToken: token });
  assert.equal(retry.status, 409);
  assert.notEqual(retry.envelope.error.conflict.token, token);
  assert.equal(readFileSync(skillFile(name), "utf8"), "externally updated, longer content");
  assert.equal(store.getPrompt(owner).skillName, name);
  assert.equal(store.getPrompt(p.id).skillName, undefined);
});

test("confirmed skill overwrite transfers ownership and requires confirmation from the previous prompt", async () => {
  const a = store.createPrompt({ title: "first owner", body: "body A" });
  const b = store.createPrompt({ title: "second owner", body: "body B" });
  const name = "confirmed-transfer";
  assert.equal((await post("/skills/export", { promptId: a.id, name })).status, 200);
  const token = conflictToken(await post("/skills/export", { promptId: b.id, name }));
  assert.equal((await post("/skills/export", { promptId: b.id, name, conflictConfirmed: true })).status, 409);
  assert.equal((await post("/skills/export", { promptId: b.id, name, conflictToken: token })).status, 200);
  assert.deepEqual(store.listPrompts().filter((p) => p.skillName === name).map((p) => p.id), [b.id]);
  assert.equal(store.getPrompt(a.id).skillExportedAt, 0);
  assert.equal((await post("/skills/export", { promptId: a.id, name })).status, 409);
  assert.match(readFileSync(skillFile(name), "utf8"), /body B/);
});

for (const [index, [field, value]] of [["skillName", "different-skill"], ["skillExportedAt", 123], ["skillName", null]].entries()) {
  test(`普通 PUT 不接受只读技能字段 ${field}=${value}`, async () => {
    const p = store.createPrompt({ title: "PUT", body: "original" });
    const name = `put-owned-${index}`;
    assert.equal((await post("/skills/export", { promptId: p.id, name })).status, 200);
    const before = store.getPrompt(p.id);
    const result = await dispatch("PUT", `/prompts/${p.id}`, { body: "must not save", [field]: value });
    assert.equal(result.status, 400);
    assert.ok(result.envelope.error.includes(field));
    assert.deepEqual(store.getPrompt(p.id), before);
    assert.equal((await dispatch("PUT", `/prompts/${p.id}`, { body: "normal edit" })).status, 200);
    assert.equal(store.getPrompt(p.id).skillName, before.skillName);
    assert.equal(store.getPrompt(p.id).skillExportedAt, before.skillExportedAt);
    assert.match(readFileSync(skillFile(name), "utf8"), /original/);
  });
}

test("旧备份同名不接管词库、回收站或手写技能，也不互相认领", async () => {
  const live = store.createPrompt({ title: "本机词库", body: "local live" });
  const trashed = store.createPrompt({ title: "本机回收站", body: "local trash" });
  assert.equal((await post("/skills/export", { promptId: live.id, name: "backup-live" })).status, 200);
  assert.equal((await post("/skills/export", { promptId: trashed.id, name: "backup-trash" })).status, 200);
  assert.equal(store.deletePrompt(trashed.id), true);
  mkdirSync(skillDir("handwritten"), { recursive: true });
  writeFileSync(skillFile("handwritten"), "handwritten, not managed");
  const entries = ["backup-live", "backup-trash", "handwritten", "handwritten", "unclaimed"].map((name, i) => ({
    id: `backup-claim-${i}`, body: `imported ${i}`, skillName: name, skillExportedAt: 123,
  }));
  const preview = await importBackup(entries, false);
  assert.deepEqual(preview.envelope.data, { ok: true, applied: false, stats: { added: 5, overwritten: 0, total: 5 } });
  assert.equal(store.getPrompt(entries[0].id), undefined);
  const confirmed = await importBackup(entries);
  assert.equal(confirmed.status, 200);
  assert.deepEqual(confirmed.envelope.data.overwrittenIds, []);
  for (const { id, body } of entries) {
    const imported = store.getPrompt(id);
    assert.equal(imported.body, body);
    assert.equal(imported.skillName, undefined);
    assert.equal(imported.skillExportedAt, 0);
  }
  assert.equal(store.getPrompt(live.id).skillName, "backup-live");
  assert.equal(store.listTrash().find(({ id }) => id === trashed.id).skillName, "backup-trash");
  assert.equal((await post("/skills/export", { promptId: entries[2].id, name: "handwritten" })).status, 409);
  assert.equal(readFileSync(skillFile("handwritten"), "utf8"), "handwritten, not managed");
  assert.match(readFileSync(skillFile("backup-live"), "utf8"), /local live/);
  assert.match(readFileSync(skillFile("backup-trash"), "utf8"), /local trash/);
  assert.equal(existsSync(skillDir("unclaimed")), false);
});

for (const [inTrash, fastClock] of [[false, false], [true, false], [false, true], [true, true]]) {
  test(`导入覆盖同 ID 保留本机归属并待重导（${inTrash ? "回收站" : "词库"}${fastClock ? "、快钟" : ""}）`, async () => {
    const name = `restore-owned-${inTrash ? "trash" : "live"}${fastClock ? "-fast" : ""}`;
    const p = store.createPrompt({ title: "本机提示词", body: "original skill" });
    assert.equal((await post("/skills/export", { promptId: p.id, name })).status, 200);
    if (inTrash) assert.equal(store.deletePrompt(p.id), true);
    const before = readFileSync(skillFile(name), "utf8");
    const future = Date.now() + 86_400_000;
    const dates = fastClock ? { createdAt: future - 1, updatedAt: future } : {};
    const result = await importBackup([{ id: p.id, body: "restored older text", skillName: "foreign-name", skillExportedAt: 123, ...dates }]);
    assert.equal(result.status, 200);
    assert.deepEqual(result.envelope.data.overwrittenIds, [p.id]);
    assert.deepEqual(result.envelope.data.preservedSkillIds, [p.id]);
    const restored = store.getPrompt(p.id);
    assert.equal(restored.body, "restored older text");
    assert.equal(restored.skillName, name);
    assert.equal(skillBadgeState(restored), "stale", "缺省或未来的 updatedAt 都应显示待重导");
    assert.ok(!store.listTrash().some(({ id }) => id === p.id));
    assert.equal(readFileSync(skillFile(name), "utf8"), before);
    const reexport = await post("/skills/export", { promptId: p.id, name: "foreign-name" });
    assert.equal(reexport.status, 200);
    assert.equal(reexport.envelope.data.name, name);
    assert.equal(skillBadgeState(reexport.envelope.data.prompt), "exported");
    assert.match(readFileSync(skillFile(name), "utf8"), /restored older text/);
  });
}

test("两份同 ID 的本机归属不同：拒绝整批确认导入，保留两份和技能文件", async () => {
  const live = store.createPrompt({ title: "词库", body: "live version" });
  const trashed = store.createPrompt({ title: "回收站", body: "trash version" });
  assert.equal((await post("/skills/export", { promptId: live.id, name: "split-live" })).status, 200);
  assert.equal((await post("/skills/export", { promptId: trashed.id, name: "split-trash" })).status, 200);
  assert.equal(store.deletePrompt(trashed.id), true);
  legacyRow("UPDATE trash SET id = ? WHERE id = ?", live.id, trashed.id);
  const liveBefore = store.getPrompt(live.id);
  const trashBefore = store.listTrash().find(({ id }) => id === live.id);
  const result = await importBackup([{ id: "must-not-insert", body: "new" }, { id: live.id, body: "overwrite" }]);
  assert.equal(result.status, 409);
  assert.equal(store.getPrompt("must-not-insert"), undefined);
  assert.deepEqual(store.getPrompt(live.id), liveBefore);
  assert.deepEqual(store.listTrash().find(({ id }) => id === live.id), trashBefore);
  assert.match(readFileSync(skillFile("split-live"), "utf8"), /live version/);
  assert.match(readFileSync(skillFile("split-trash"), "utf8"), /trash version/);
});

test("历史同名按落盘名匹配，确认覆盖时一并撤销回收站的归属", async () => {
  const name = "legacy-alias";
  const live = store.createPrompt({ title: "词库", body: "prior file" });
  const duplicate = store.createPrompt({ title: "历史词库条目", body: "other live prompt" });
  const trashed = store.createPrompt({ title: "回收站", body: "trash prompt" });
  assert.equal((await post("/skills/export", { promptId: live.id, name })).status, 200);
  assert.equal(store.deletePrompt(trashed.id), true);
  legacyRow("UPDATE trash SET skillName = ?, skillExportedAt = ? WHERE id = ?", "Legacy Alias", 42, trashed.id);
  const backup = readFileSync(skillFile(name), "utf8");
  const unconfirmed = await post("/skills/export", { promptId: live.id });
  assert.equal(unconfirmed.status, 409);
  assert.equal(readFileSync(skillFile(name), "utf8"), backup);
  assert.equal(store.listTrash().find(({ id }) => id === trashed.id).skillName, "Legacy Alias");
  assert.equal((await post("/skills/export", { promptId: live.id, conflictToken: conflictToken(unconfirmed) })).status, 200);
  const old = store.listTrash().find(({ id }) => id === trashed.id);
  assert.equal(old.skillName, undefined);
  assert.equal(old.skillExportedAt, 0);
  assert.equal(old.body, "trash prompt");

  legacyRow("UPDATE prompts SET skillName = ?, skillExportedAt = ? WHERE id = ?", name, 42, duplicate.id);
  const token = conflictToken(await post("/skills/export", { promptId: duplicate.id }));
  assert.equal((await post("/skills/export", { promptId: duplicate.id, conflictToken: token })).status, 200);
  assert.equal(store.getPrompt(live.id).skillName, undefined);
  assert.equal(store.getPrompt(duplicate.id).skillName, name);
});

test("invalid skill descriptor fields return 400 before creating the target directory", async () => {
  const prompt = store.createPrompt({ title: "descriptor", body: "body" });
  for (const [key, name] of [["whenToUse", "nonstring-when"], ["description", "nonstring-description"]]) {
    const invalid = await post("/skills/export", { promptId: prompt.id, name, descriptor: { [key]: 17 } });
    assert.equal(invalid.status, 400);
    assert.equal(existsSync(skillDir(name)), false);
  }
});

test("a partial skill write preserves the previous file and owner", async (t) => {
  const a = store.createPrompt({ title: "prior owner", body: "original skill" });
  const b = store.createPrompt({ title: "candidate owner", body: "updated skill" });
  const name = "failed-transfer";
  assert.equal((await post("/skills/export", { promptId: a.id, name })).status, 200);
  const original = readFileSync(skillFile(name), "utf8");
  const token = conflictToken(await post("/skills/export", { promptId: b.id, name }));
  const writeFile = fs.writeFileSync;
  const write = t.mock.method(fs, "writeFileSync", (target) => {
    writeFile(target, "partial skill", "utf8");
    throw new Error("simulated disk failure");
  });
  syncBuiltinESMExports();
  try {
    const failed = await post("/skills/export", { promptId: b.id, name, conflictToken: token });
    assert.equal(failed.status, 400);
    assert.match(failed.envelope.error, /simulated disk failure/);
    assert.equal(store.getPrompt(a.id).skillName, name);
    assert.equal(store.getPrompt(b.id).skillName, undefined);
    assert.equal(readFileSync(skillFile(name), "utf8"), original);
    assert.deepEqual(readdirSync(skillDir(name)), ["SKILL.md"]);
  } finally {
    write.mock.restore();
    syncBuiltinESMExports();
  }
});
