/**
 * 候选执行模块的 interface 测试。
 *
 * 只跨 module 的公开 seam：`createCandidateExecution(deps).run(请求, 验收, 策略)`。
 * 断言的是策略语义（轮数 / 诊断 / 缓存 / 预算 / 绑定隔离），不是内部时序实现。
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createCandidateExecution } from "../src/host/ai-execution.ts";
import { startAiBudget } from "../src/host/ai-budget.ts";
import { attemptFailure } from "../src/host/ai-errors.ts";

const settings = { aiProvider: "", aiModel: "" };

function fakeStream(text) {
  return async function* () {
    yield { type: "text-delta", index: 0, text };
    yield { type: "finish", reason: { kind: "stop" } };
  };
}

/** 按 provider 顺序回话的假 runtime；calls 记录实际打到的 provider。 */
function runtime(providers, reply) {
  const calls = [];
  return {
    calls,
    runtime: {
      listProviders: () => providers.map((id) => ({ id })),
      listModels: async () => [{ id: "chat" }],
      async *stream({ provider }) {
        calls.push(provider);
        yield* fakeStream(reply(provider))();
      },
    },
  };
}

function memoryCache() {
  const entries = new Map();
  return {
    get: (key) => entries.get(key),
    set: (key, value) => entries.set(key, value),
    size: () => entries.size,
  };
}

function execution(runtimeImpl, cache = memoryCache(), isActive) {
  return createCandidateExecution({ runtime: runtimeImpl, cache, log: () => {}, isActive });
}

/** 只接受 JSON 对象的验收器；失败时带 detail。 */
function jsonAccept(text) {
  try {
    const value = JSON.parse(text);
    return { value };
  } catch {
    return { failure: attemptFailure("schema-mismatch", "不是 JSON") };
  }
}

test("策略 rounds：三轮各自扫盘，失败轮不叠加诊断重试", async () => {
  const { runtime: impl, calls } = runtime(["fake"], () => "不是 JSON");
  const exec = execution(impl);
  const outcome = await exec.run({ system: "s", input: "u", settings }, jsonAccept, {
    preset: "text", rounds: 3, diagnosis: false, cache: false,
  });
  assert.equal(calls.length, 3, "每一轮都真实调用一次");
  assert.deepEqual(outcome, { ok: false, code: "schema-mismatch", detail: "不是 JSON" });
});

test("逐候选验收：内容不合格换下一个候选，接受只记一次", async () => {
  const { runtime: impl, calls } = runtime(["primary", "backup"],
    (provider) => (provider === "primary" ? "不是 JSON" : '{"ok":1}'));
  const exec = execution(impl);
  const events = [];
  const outcome = await exec.run(
    { system: "s", input: "u", settings },
    jsonAccept,
    { preset: "text", cache: false },
    { trace: (event, fields) => events.push({ event, ...fields }) },
  );
  assert.deepEqual(outcome, { ok: true, value: { ok: 1 } });
  assert.deepEqual(calls, ["primary", "backup"]);
  assert.equal(events.filter((e) => e.event === "candidate-accepted").length, 1);
  assert.deepEqual(events.filter((e) => e.event === "candidate-rejected").map((e) => e.code), ["schema-mismatch"]);
});

test("缓存只在首选路由通过验收时回填", async () => {
  const cache = memoryCache();
  const fallback = runtime(["primary", "backup"],
    (provider) => (provider === "primary" ? "不是 JSON" : '{"ok":1}'));
  const exec = execution(fallback.runtime, cache);
  const first = await exec.run({ system: "s", input: "u", settings }, jsonAccept, { preset: "text" });
  assert.equal(first.ok, true);
  assert.equal(cache.size(), 0, "回退结果不得填充首选项的缓存键");

  const second = await exec.run({ system: "s", input: "u", settings }, jsonAccept, { preset: "text" });
  assert.equal(second.ok, true);
  assert.deepEqual(fallback.calls, ["primary", "backup", "primary", "backup"],
    "没有缓存回填 ⇒ 第二次仍要走候选");
});

test("首选通过验收时命中缓存，只调用一次模型", async () => {
  const { runtime: impl, calls } = runtime(["primary"], () => '{"ok":1}');
  const exec = execution(impl);
  const events = [];
  const first = await exec.run({ system: "s", input: "u", settings }, jsonAccept, { preset: "text" });
  const second = await exec.run({ system: "s", input: "u", settings }, jsonAccept, { preset: "text" },
    { trace: (event, fields) => events.push({ event, ...fields }) });
  assert.deepEqual(first, { ok: true, value: { ok: 1 } });
  assert.deepEqual(second, first);
  assert.equal(calls.length, 1);
  assert.equal(events.filter((e) => e.event === "cache-hit").length, 1);
});

test("目录 epoch 失效后，在途结果不写回缓存", async () => {
  const { runtime: impl, calls } = runtime(["primary"], () => '{"ok":1}');
  const cache = memoryCache();
  const exec = execution(impl, cache);
  const outcome = await exec.run(
    { system: "s", input: "u", settings },
    (text) => {
      exec.clearCatalog(); // 模拟在途期间设置变更 / 绑定切换
      return jsonAccept(text);
    },
    { preset: "text" },
  );
  assert.equal(outcome.ok, true);
  assert.equal(cache.size(), 0, "目录失效后旧结果不得落缓存");
  await exec.run({ system: "s", input: "u", settings }, jsonAccept, { preset: "text" });
  assert.equal(calls.length, 2, "第二次必须重新请求模型");
});

test("预算耗尽：一次请求都不发", async () => {
  const { runtime: impl, calls } = runtime(["primary"], () => '{"ok":1}');
  const exec = execution(impl);
  const outcome = await exec.run({ system: "s", input: "u", settings }, jsonAccept,
    { preset: "structured" }, { budget: startAiBudget(0) });
  assert.deepEqual(outcome, { ok: false, code: "timeout" });
  assert.equal(calls.length, 0);
});

test("两个实例互不共享目录与绑定", async () => {
  const a = runtime(["alpha"], () => '{"from":"a"}');
  const b = runtime(["beta"], () => '{"from":"b"}');
  const execA = execution(a.runtime, memoryCache(), () => true);
  const execB = execution(b.runtime, memoryCache(), () => true);
  assert.deepEqual(await execA.run({ system: "s", input: "u", settings }, jsonAccept, { preset: "text", cache: false }),
    { ok: true, value: { from: "a" } });
  assert.deepEqual(await execB.run({ system: "s", input: "u", settings }, jsonAccept, { preset: "text", cache: false }),
    { ok: true, value: { from: "b" } });
  assert.deepEqual(a.calls, ["alpha"]);
  assert.deepEqual(b.calls, ["beta"]);
});

test("失败 detail 一路带到 module 出口", async () => {
  const { runtime: impl } = runtime(["primary"], () => "不是 JSON");
  const exec = execution(impl);
  const outcome = await exec.run({ system: "s", input: "u", settings }, jsonAccept,
    { preset: "text", diagnosis: false, cache: false });
  assert.deepEqual(outcome, { ok: false, code: "schema-mismatch", detail: "不是 JSON" });
});
