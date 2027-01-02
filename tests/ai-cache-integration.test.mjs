/**
 * T2a 缓存接入收尾（issue #4 验收 5）：润色 / 一键完善经 `ai.ts` 的接入点。
 *
 * - 键含 route 维度：换候选路由不命中旧缓存；
 * - 失败结果不入缓存：失败后再调 = 再次真实调用（两次都打到假 runtime）；
 * - 命中仅开发日志：`__DEV__` = false 时命中行为与生产一致（零写盘），开发构建才落盘；
 * - 写回类操作（技能描述符）不接缓存：同一输入两次调用 = 两次真实调用。
 *
 * 用假 LlmRuntime 经 `registerLlm` 注入（ai.ts 的公开注入面），DSH_HOME 指向临时目录。
 */
import { test, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

globalThis.__DEV__ = false;
const HOME_BEFORE = process.env.DSH_HOME;
process.env.DSH_HOME = mkdtempSync(join(tmpdir(), "dpe-ai-cache-"));

const ai = await import("../src/host/ai.ts");
const { startAiBudget } = await import("../src/host/ai-budget.ts");
const { aiResultCache } = await import("../src/host/ai-cache.ts");

after(() => {
  rmSync(process.env.DSH_HOME, { recursive: true, force: true });
  if (HOME_BEFORE === undefined) delete process.env.DSH_HOME;
  else process.env.DSH_HOME = HOME_BEFORE;
});

beforeEach(() => {
  aiResultCache.clear();
  ai.clearRouteCache();
  ai.registerLlm(undefined);
});

function fakeStream(script) {
  return async function* () {
    for (const step of script) {
      if (typeof step === "string") yield { type: "text-delta", index: 0, text: step };
      else yield step;
    }
  };
}

const settings = { aiProvider: "", aiModel: "" };

test("起草、重生、带依据检查绕过旧缓存且不回填，追踪不泄露输入与接收地址", async (t) => {
  const host = { config: { aiProvider: "https://PRIVATE", aiModel: "chat" } };
  const reads = t.mock.method(aiResultCache, "get", () => "旧结果");
  const writes = t.mock.method(aiResultCache, "set");
  const events = [], received = [];
  const trace = (...args) => events.push(args);
  t.after(ai.registerLlm({
    async prepareCall(route, signal, configure) {
      const config = configure({}, {});
      return { config, async *stream(options) {
        received.push(options);
        if (received.length === 4) throw new Error("PRIVATE_ERROR");
        const text = options.system.includes("提示词审查员")
          ? JSON.stringify({ findings: [] })
          : JSON.stringify({ kind: "draft", brief, body: "PRIVATE_OUTPUT", assumptions: [] });
        yield { type: "text-delta", index: 0, text };
        yield { type: "finish", reason: { kind: "stop" } };
      } };
    },
  }, host, () => 1));
  const status = host.draft.status();
  assert.equal(status.status, "ready");
  const target = status.target;
  const auth = host.draft.authorize(target);
  assert.equal(auth.ok, true);
  const call = auth.call;
  const brief = { goal: "g", stage: "execute", deliverable: "d", items: [] };
  const turn = { action: "start", mode: "direct", target, input: { idea: "PRIVATE_INPUT" } };
  const checkReq = { target, body: "PRIVATE_BODY", basis: { idea: "PRIVATE_INPUT" } };
  const refineReq = { target, body: "PRIVATE_BODY" };
  const run = () => ai.draftTurnCore(turn, host.config, trace, undefined, call);
  assert.equal((await run()).value.body, "PRIVATE_OUTPUT");
  assert.equal((await run()).value.body, "PRIVATE_OUTPUT");
  assert.deepEqual((await ai.draftCheckCore(checkReq, host.config, trace, undefined, call)).value, { findings: [] });
  assert.equal((await ai.refinePromptCore(refineReq.body, host.config, [], { trace, restricted: call })).ok, false);
  assert.equal(received.length, 4);
  assert.equal(reads.mock.callCount(), 0);
  assert.equal(writes.mock.callCount(), 0);
  assert.ok(events.some(([event]) => event === "candidate-rejected"));
  assert.doesNotMatch(JSON.stringify(events), /PRIVATE/);
});

/** 记调用次数的假 runtime；剧本耗尽后重复最后一份。 */
function countingRuntime(scripts) {
  const queue = [...scripts];
  let calls = 0;
  return {
    runtime: {
      listProviders: () => [{ id: "fake", name: "Fake" }],
      listModels: async () => [{ id: "fake-chat", name: "Fake Chat" }],
      stream: () => {
        calls++;
        const script = queue.length > 1 ? queue.shift() : queue[0];
        return fakeStream(script)();
      },
    },
    get calls() {
      return calls;
    },
  };
}

test("缓存命中：同输入第二次润色零模型调用、结果一致", async () => {
  const fake = countingRuntime([["润色稿 A", { type: "finish", reason: { kind: "stop" } }]]);
  ai.registerLlm(fake.runtime);
  const first = await ai.polishPromptBodyCore("草稿", settings);
  const second = await ai.polishPromptBodyCore("草稿", settings);
  assert.deepEqual(first, { ok: true, value: { polished: "润色稿 A" } });
  assert.deepEqual(second, first, "命中缓存返回同一结果");
  assert.equal(fake.calls, 1, "第二次调用必须命中缓存（0 次模型调用）");
});

test("键含 route 维度：换候选路由不命中旧缓存", async () => {
  // 两个 runtime 的 route 必须**不同**（键含 route ⇒ 同 route 命中是正确行为，不构成本用例）。
  const runtimeA = {
    listProviders: () => [{ id: "fake-a", name: "Fake A" }],
    listModels: async () => [{ id: "chat-a", name: "Chat A" }],
    stream: () => fakeStream([["A 的润色稿", { type: "finish", reason: { kind: "stop" } }]])(),
  };
  ai.registerLlm(runtimeA);
  await ai.polishPromptBodyCore("草稿", settings);

  const fakeB = countingRuntime([["B 的润色稿", { type: "finish", reason: { kind: "stop" } }]]);
  // 给 B 一个不同的 provider id：listProviders 返回 fake-b ⇒ 候选路由 fake-b/... ≠ fake-a/...
  fakeB.runtime.listProviders = () => [{ id: "fake-b", name: "Fake B" }];
  ai.registerLlm(fakeB.runtime); // registerLlm 顺带清路由缓存
  ai.clearRouteCache();
  const second = await ai.polishPromptBodyCore("草稿", settings);
  assert.deepEqual(second, { ok: true, value: { polished: "B 的润色稿" } }, "route 不同 ⇒ 不得命中 A 的缓存");
  assert.equal(fakeB.calls, 1, "换路由后必须真实调用");
});

test("失败不入缓存：失败后再次调用 = 再次真实调用（拿到第二次机会）", async () => {
  // 注意：能力调用内部自带诊断重试（首试失败会再试一次），故**两个轮次都失败**才算整体失败；
  // 第三份剧本给「失败之后的那次调用」成功——若失败结果被错误入缓存，第三次调用会命中缓存拿不到它。
  const fake = countingRuntime([
    [{ type: "finish", reason: { kind: "stop" } }], // 首调重试轮 1：空回复
    [{ type: "finish", reason: { kind: "stop" } }], // 首调重试轮 2：仍空回复 ⇒ 整体失败
    ["失败后的成功稿", { type: "finish", reason: { kind: "stop" } }],
  ]);
  ai.registerLlm(fake.runtime);
  const first = await ai.polishPromptBodyCore("草稿", settings);
  assert.equal(first.ok, false);
  const second = await ai.polishPromptBodyCore("草稿", settings);
  assert.deepEqual(second, { ok: true, value: { polished: "失败后的成功稿" } }, "失败不入缓存 ⇒ 第二次调用真实执行并成功");
  assert.equal(fake.calls, 3, "2（首调含重试）+ 1（第二次调用）= 3 次模型调用");
});

test("refine 同规则：同输入命中缓存；写回类（技能描述符）不接缓存", async () => {
  const refineFake = countingRuntime([
    ['{"title":"t","tags":[],"summary":"s","body":"完善正文"}', { type: "finish", reason: { kind: "stop" } }],
  ]);
  ai.registerLlm(refineFake.runtime);
  const r1 = await ai.refinePromptCore("草稿", settings, []);
  const r2 = await ai.refinePromptCore("草稿", settings, []);
  assert.deepEqual(r2, r1);
  assert.equal(refineFake.calls, 1, "refine 同输入第二次命中缓存");

  const descFake = countingRuntime([
    ['{"name":"skill-a","description":"d","whenToUse":"w"}', { type: "finish", reason: { kind: "stop" } }],
  ]);
  ai.registerLlm(descFake.runtime);
  const prompt = { title: "t", body: "正文" };
  await ai.generateSkillDescriptor(prompt, settings);
  await ai.generateSkillDescriptor(prompt, settings);
  assert.equal(descFake.calls, 2, "技能描述符是写回类操作的输入，不接缓存");
});

test("命中日志仅开发构建：__DEV__=false 时命中不写任何 AI 日志", async () => {
  const fake = countingRuntime([["润色稿", { type: "finish", reason: { kind: "stop" } }]]);
  ai.registerLlm(fake.runtime);
  await ai.polishPromptBodyCore("草稿", settings);
  await ai.polishPromptBodyCore("草稿", settings); // 命中
  const logRoot = join(process.env.DSH_HOME, "prompt-enhancer", "log");
  assert.equal(existsSync(logRoot), false, "非 dev 构建不得创建日志目录（命中与未命中都不写）");
});

// ── Issue #6 收口：技能描述符重试预算 + 有损错误码映射 ─────────────────────

test("技能描述符：每轮恰一次模型调用（重试预算与文档一致，不叠加诊断重试）", async () => {
  const descFake = countingRuntime([
    ['{"name":"skill-ok","description":"d"}', { type: "finish", reason: { kind: "stop" } }],
  ]);
  ai.registerLlm(descFake.runtime);
  const prompt = { title: "t", body: "正文" };
  const r = await ai.generateSkillDescriptor(prompt, settings);
  assert.ok(r.ok && r.value, "成功路径应产出描述符");
  assert.equal(descFake.calls, 1, "首轮成功 = 恰好 1 次模型调用（旧实现叠加诊断重试会变多）");
});

test("技能描述符：全部轮次超时 → 最终 code = timeout（映射无损，不再一律归 schema-mismatch）", async () => {
  const descFake = countingRuntime([
    [{ type: "finish", reason: { kind: "aborted" } }],
    [{ type: "finish", reason: { kind: "aborted" } }],
    [{ type: "finish", reason: { kind: "aborted" } }],
  ]);
  ai.registerLlm(descFake.runtime);
  const r = await ai.generateSkillDescriptor({ title: "t", body: "正文" }, settings);
  assert.equal(r.code, "timeout");
  assert.ok(r.ok === false, "全部轮次超时必须报 timeout");
});

test("技能描述符：第 1 轮空输出 + 第 2 轮超时 → 最终 code = timeout（最后轮次优先，不掩码）", async () => {
  const descFake = countingRuntime([
    [{ type: "finish", reason: { kind: "stop" } }], // 轮 1：空输出
    [{ type: "finish", reason: { kind: "aborted" } }], // 轮 2：超时
    [{ type: "finish", reason: { kind: "aborted" } }], // 轮 3：超时
  ]);
  ai.registerLlm(descFake.runtime);
  const r = await ai.generateSkillDescriptor({ title: "t", body: "正文" }, settings);
  assert.equal(r.code, "timeout");
  assert.ok(r.ok === false, "最后轮次的失败形态决定最终 code");
});

test("技能描述符：全部轮次空输出 → 最终 code = empty-output（原有归并保留）", async () => {
  const descFake = countingRuntime([
    [{ type: "finish", reason: { kind: "stop" } }],
    [{ type: "finish", reason: { kind: "stop" } }],
    [{ type: "finish", reason: { kind: "stop" } }],
  ]);
  ai.registerLlm(descFake.runtime);
  const r = await ai.generateSkillDescriptor({ title: "t", body: "正文" }, settings);
  assert.equal(r.code, "empty-output");
});
test("技能描述符：解析失败轮不叠加诊断重试（每轮恰一次模型调用）", async () => {
  const descFake = countingRuntime([
    ["不是 JSON 的文本", { type: "finish", reason: { kind: "stop" } }],
  ]);
  ai.registerLlm(descFake.runtime);
  const r = await ai.generateSkillDescriptor({ title: "t", body: "正文" }, settings);
  assert.equal(descFake.calls, 3, "3 轮循环 = 恰 3 次模型调用（叠加诊断重试会到 6）");
  assert.equal(r.code, "schema-mismatch");
  assert.ok(r.ok === false, "拿到文本但解析不出 name → schema-mismatch（映射无损）");
});
test("技能描述符：全部轮次失败 → 恰 3 次模型调用（重试预算与文档一致，不叠加诊断重试）", async () => {
  const descFake = countingRuntime([
    [{ type: "finish", reason: { kind: "aborted" } }],
  ]);
  ai.registerLlm(descFake.runtime);
  const r = await ai.generateSkillDescriptor({ title: "t", body: "正文" }, settings);
  assert.equal(descFake.calls, 3, "3 轮循环 = 恰 3 次模型调用（旧实现叠加诊断重试会到 6）");
  assert.equal(r.code, "timeout");
});

// ── 阶段 5 · 模型候选验收 ────────────────────────────────────────────────

// 变异靶：把 decode 退回恒等（(text) => ({ value: text })），让坏内容先记 candidate-accepted。
test("阶段 5：无效文本不被记作 candidate-accepted（内容验收在候选级）", async () => {
  const events = [];
  const descFake = countingRuntime([
    ["不是 JSON 的文本", { type: "finish", reason: { kind: "stop" } }],
  ]);
  ai.registerLlm(descFake.runtime);
  const r = await ai.generateSkillDescriptor({ title: "t", body: "正文" }, settings,
    startAiBudget(), (event, fields) => events.push({ event, ...fields }));
  assert.equal(r.code, "schema-mismatch");
  assert.equal(events.filter((e) => e.event === "candidate-accepted").length, 0,
    "内容不合格的候选不得记为 candidate-accepted（旧实现在 parse 前就记了）");
  assert.ok(events.some((e) => e.event === "candidate-rejected" && e.code === "schema-mismatch"),
    "内容不合格必须记为 candidate-rejected 并带 schema-mismatch");
});

test("技能描述符：内容拒绝后同轮采用备选，成功验收只记录一次", async () => {
  const stop = { type: "finish", reason: { kind: "stop" } };
  const calls = [];
  const events = [];
  ai.registerLlm({
    listProviders: () => [{ id: "primary" }, { id: "backup" }],
    listModels: async () => [{ id: "chat" }],
    stream({ provider }) {
      calls.push(provider);
      if (provider === "primary") return fakeStream(["不是 JSON 的文本", stop])();
      return fakeStream(["{\"name\":\"skill-ok\",\"description\":\"d\"}", stop])();
    },
  });
  const r = await ai.generateSkillDescriptor({ title: "t", body: "正文" },
    { aiProvider: "primary", aiModel: "chat" }, startAiBudget(),
    (event, fields) => events.push({ event, ...fields }));
  assert.deepEqual(r, { ok: true, value: { name: "skill-ok", description: "d", whenToUse: undefined } });
  assert.deepEqual(calls, ["primary", "backup"]);
  assert.equal(events.filter((e) => e.event === "validation-end" && e.result === "descriptor").length, 1,
    "成功的描述符只能记录一次验收完成");
});
test("展示名相同的路由分别参与回退，首选恢复后各自命中自己的缓存", async () => {
  const primary = { aiProvider: "a", aiModel: "b/chat" };
  const backup = { aiProvider: "a/b", aiModel: "chat" };
  const calls = [];
  const stop = { type: "finish", reason: { kind: "stop" } };
  let healthy = false;
  ai.registerLlm({
    listProviders: () => [{ id: "a" }, { id: "a/b" }],
    listModels: async (provider) => [{ id: provider === "a" ? "b/chat" : "chat" }],
    stream({ provider, model }) {
      calls.push([provider, model]);
      return fakeStream(provider === "a" && !healthy ? [stop] : [provider, stop])();
    },
  });
  const polish = (config) => ai.polishPromptBodyCore("草稿", config);
  const preferred = { ok: true, value: { polished: "a" } };
  const fallback = { ok: true, value: { polished: "a/b" } };
  assert.deepEqual(await polish(primary), fallback);
  healthy = true;
  assert.deepEqual(await polish(primary), preferred);
  assert.deepEqual(await polish(backup), fallback);
  assert.deepEqual(await polish(primary), preferred);
  assert.deepEqual(await polish(backup), fallback);
  assert.deepEqual(calls, [["a", "b/chat"], ["a/b", "chat"], ["a", "b/chat"], ["a/b", "chat"]]);
});

test("回退结果可返回，但无法遮蔽配置模型恢复后的结果", async () => {
  const stop = { type: "finish", reason: { kind: "stop" } };
  const calls = [];
  let primaryHealthy = false;
  ai.registerLlm({
    listProviders: () => [{ id: "primary" }, { id: "backup" }],
    listModels: async () => [{ id: "chat" }],
    stream({ provider }) {
      calls.push(provider);
      if (provider === "primary" && !primaryHealthy) return fakeStream([stop])();
      return fakeStream([provider, stop])();
    },
  });
  const config = { aiProvider: "primary", aiModel: "chat" };
  assert.deepEqual(await ai.polishPromptBodyCore("草稿", config), { ok: true, value: { polished: "backup" } });
  primaryHealthy = true;
  assert.deepEqual(await ai.polishPromptBodyCore("草稿", config), { ok: true, value: { polished: "primary" } });
  assert.deepEqual(await ai.polishPromptBodyCore("草稿", config), { ok: true, value: { polished: "primary" } });
  assert.deepEqual(calls, ["primary", "backup", "primary"]);
});
