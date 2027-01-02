import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { Context } from "@deepseek-ai/cordis";
import { fakeReq, fakeRes, makeDispatch } from "./helpers/fake-http.mjs";

const home = mkdtempSync(join(tmpdir(), "dpe-host-lifecycle-"));
process.env.DSH_HOME = home;
globalThis.__DEV__ = false;
const { apply, Config } = await import("../src/index.ts");
const { makeRoutes } = await import("../src/host/routes.ts");
const { API_PREFIX } = await import("../src/types.ts");
after(() => rmSync(home, { recursive: true, force: true }));

async function installHost(services = {}, config = {}, entryId) {
  const ctx = new Context();
  let routes = [];
  ctx.provide("webServer", {
    register(route) {
      routes.push(route);
      return () => { routes = routes.filter((candidate) => candidate !== route); };
    },
  });
  for (const [name, service] of Object.entries(services)) ctx.provide(name, service);
  const fiber = ctx.plugin({
    apply(scope, options) {
      if (entryId) scope.fiber.entry = { id: `group:${entryId}`, options: { id: entryId } };
      return apply(scope, options);
    },
  }, Config(config));
  await fiber;
  const currentRoutes = () => routes;
  return { ctx, fiber, routes: currentRoutes, dispatch: makeDispatch({ makeRoutes: currentRoutes, API_PREFIX }) };
}

test("GET /ai/draft/target：区分 no-llm / not-configured / unavailable(route) / ready，禁缓存且零探测调用", async (t) => {
  const { registerLlm } = await import("../src/host/ai.ts");
  const modelCalls = [];
  const runtime = {
    listProviders() { modelCalls.push("listProviders"); return [{ id: "demo" }]; },
    async listModels() { modelCalls.push("listModels"); return [{ id: "chat" }]; },
    async prepareCall() { modelCalls.push("prepareCall"); throw new Error("should not run"); },
    async *stream() { modelCalls.push("stream"); },
  };
  const owner = {};
  const dispatch = makeDispatch({ makeRoutes: () => makeRoutes(owner), API_PREFIX });

  // ① 未注入 LLM → unavailable / no-llm
  const noLlm = await dispatch("GET", "/ai/draft/target");
  assert.equal(noLlm.status, 200);
  assert.equal(noLlm.headers["Cache-Control"], "no-store");
  assert.deepEqual(noLlm.envelope, { ok: true, data: { status: "unavailable", reason: "no-llm" } });

  // ② 注入无 connectionRevision 的 rc.5 绑定 + 明确配置 → unavailable / route
  owner.config = { aiProvider: "demo", aiModel: "chat" };
  let release = registerLlm(runtime, owner);
  const unproven = await dispatch("GET", "/ai/draft/target");
  assert.equal(unproven.status, 200);
  assert.equal(unproven.headers["Cache-Control"], "no-store");
  assert.deepEqual(unproven.envelope, { ok: true, data: { status: "unavailable", reason: "route" } });
  assert.deepEqual(owner.draft.authorize({ provider: "demo", model: "chat", bindingVersion: "x" }), { ok: false, code: "route" });
  release();

  // ③ 自动发现（空/空）与不完整配置（仅 provider / 仅 model）→ not-configured
  let revision = 1;
  release = registerLlm(runtime, owner, () => revision);
  t.after(release);
  for (const cfg of [
    { aiProvider: "", aiModel: "" },
    { aiProvider: "demo", aiModel: "" },
    { aiProvider: "", aiModel: "chat" },
    { aiProvider: "  ", aiModel: "chat" },
    { aiProvider: " demo ", aiModel: "chat" },
    { aiProvider: "demo", aiModel: "chat " },
  ]) {
    owner.config = cfg;
    const res = await dispatch("GET", "/ai/draft/target");
    assert.equal(res.status, 200);
    assert.equal(res.headers["Cache-Control"], "no-store");
    assert.deepEqual(res.envelope, { ok: true, data: { status: "not-configured" } });
    assert.deepEqual(owner.draft.authorize({ provider: "demo", model: "chat", bindingVersion: "x" }), { ok: false, code: "not-configured" });
  }

  // ③b 非有限代次（如 NaN）→ unavailable / route，不得签发 ready
  owner.config = { aiProvider: "demo", aiModel: "chat" };
  revision = Number.NaN;
  const nanRev = await dispatch("GET", "/ai/draft/target");
  assert.equal(nanRev.status, 200);
  assert.equal(nanRev.headers["Cache-Control"], "no-store");
  assert.deepEqual(nanRev.envelope, { ok: true, data: { status: "unavailable", reason: "route" } });
  revision = 1;

  // ④ 明确配置 + 稳定代次 → ready；旧快照 authorize 返回 target-stale
  owner.config = { aiProvider: "demo", aiModel: "chat" };
  const ready = await dispatch("GET", "/ai/draft/target");
  assert.equal(ready.status, 200);
  assert.equal(ready.headers["Cache-Control"], "no-store");
  assert.equal(ready.envelope.data.status, "ready");
  assert.equal(ready.envelope.data.target.provider, "demo");
  assert.equal(ready.envelope.data.target.model, "chat");
  assert.ok(ready.envelope.data.target.bindingVersion);
  const target = ready.envelope.data.target;
  assert.equal(owner.draft.authorize(target).ok, true);
  assert.deepEqual(owner.draft.authorize({ ...target, bindingVersion: "stale" }), { ok: false, code: "target-stale" });
  assert.deepEqual(owner.draft.authorize({ ...target, provider: "other" }), { ok: false, code: "target-stale" });
  assert.deepEqual(owner.draft.authorize(undefined), { ok: false, code: "target-stale" });

  // ⑤ 卸载后 → unavailable / no-llm
  release();
  const afterRelease = await dispatch("GET", "/ai/draft/target");
  assert.equal(afterRelease.headers["Cache-Control"], "no-store");
  assert.deepEqual(afterRelease.envelope, { ok: true, data: { status: "unavailable", reason: "no-llm" } });
  assert.deepEqual(modelCalls, [], "目标探测不得调用任何模型或目录接口");
});

test("起草目标只属于本次注入，连接、设置或注册代次失效不能复活", async (t) => {
  const { registerLlm } = await import("../src/host/ai.ts");
  const { readyTarget } = await import("./helpers/draft-runtime.mjs");
  const runtime = catalogRuntime("demo");
  const config = { aiProvider: "demo", aiModel: "chat" };
  const a = { config }, b = { config };
  let revision = 1;
  const bind = owner => {
    const release = registerLlm(runtime, owner, () => revision);
    t.after(release);
    return release;
  };
  const unproven = { config };
  t.after(registerLlm(runtime, unproven));
  assert.equal(readyTarget(unproven), undefined);
  const releaseA = bind(a);
  bind(b);
  for (const field of ["aiProvider", "aiModel"]) {
    const original = config[field];
    for (const value of ["", "  ", { get() { throw new Error("PRIVATE"); } }]) {
      config[field] = value;
      assert.equal(readyTarget(a), undefined);
    }
    config[field] = original;
  }
  const first = readyTarget(a);
  assert.equal(first.provider, "demo");
  assert.equal(b.draft.authorize(first).ok, false);
  const other = readyTarget(b);
  releaseA();
  assert.deepEqual(readyTarget(b), other);
  bind(a);
  assert.equal(a.draft.authorize(first).ok, false);
  for (const change of [() => revision++, () => a.draft.invalidate(), () => {
    delete a.config;
    assert.equal(readyTarget(a), undefined);
    a.config = config;
  }, () => {
    config.aiModel = "";
    assert.equal(readyTarget(a), undefined);
    config.aiModel = "chat";
  }]) {
    const target = readyTarget(a);
    const auth = a.draft.authorize(target);
    assert.equal(auth.ok, true);
    const call = auth.call;
    assert.equal(call.current(), true);
    change();
    assert.equal(call.current(), false);
    assert.equal(a.draft.authorize(target).ok, false);
  }

  // D74 负样本：current() 首次观测到 not-configured 后立即恢复配置，resolveFailure 仍锁定首次失效码
  const raceTarget = readyTarget(a);
  const raceAuth = a.draft.authorize(raceTarget);
  assert.equal(raceAuth.ok, true);
  config.aiModel = "";
  assert.equal(raceAuth.call.current(), false);
  config.aiModel = "chat";
  assert.equal(raceAuth.call.current(), false);
  assert.equal(raceAuth.call.resolveFailure("route"), "not-configured");
});

test("rc.5 实例解锁后：显式配置签发 ready、伪造/过期 target 返回 409、adapters-updated 失效、空配置拒发", async (t) => {
  const calls = [];
  const runtime = {
    ...catalogRuntime("demo"),
    async prepareCall(route, _signal, configure) {
      calls.push("prepare");
      return {
        config: { ...route, ...configure({ temperature: route.temperature }, {}) },
        stream: async function* () {
          calls.push("stream");
          yield { type: "text-delta", index: 0, text: '{"kind":"draft","brief":{"goal":"g","stage":"execute","deliverable":"d","items":[]},"body":"ok","assumptions":[]}' };
          yield { type: "finish", reason: { kind: "stop" } };
        },
      };
    },
  };
  const host = await installHost({ llm: runtime }, { aiProvider: "demo", aiModel: "chat" });
  t.after(() => host.fiber.dispose());

  // 1) 显式配置返回 ready 且禁缓存
  const probed = await host.dispatch("GET", "/ai/draft/target");
  assert.equal(probed.status, 200);
  assert.equal(probed.headers["Cache-Control"], "no-store");
  assert.equal(probed.envelope.data.status, "ready");
  const validTarget = probed.envelope.data.target;
  assert.equal(validTarget.provider, "demo");
  assert.equal(validTarget.model, "chat");
  assert.ok(validTarget.bindingVersion);

  // 2) 伪造/过期 bindingVersion 一律 409 target-stale，零模型调用
  const fakeTarget = { provider: "demo", model: "chat", bindingVersion: "client" };
  for (const [path, body] of [
    ["draft/turn", { action: "start", mode: "direct", target: fakeTarget, input: { idea: "idea" } }],
    ["draft/check", { target: fakeTarget, body: "body", basis: { idea: "idea" } }],
    ["draft/refine", { target: fakeTarget, body: "body" }],
  ]) {
    const result = await host.dispatch("POST", "/ai/" + path, body);
    assert.equal(result.status, 409);
    assert.equal(result.headers["Cache-Control"], "no-store");
    assert.equal(result.envelope.error.code, "target-stale");
  }
  // 3) 已退役旧端点仍 409 version-incompatible，零模型调用
  for (const [path, body] of [
    ["draft", { idea: "idea", target: validTarget }],
    ["check", { body: "body", draftContext: { idea: "idea" }, target: validTarget }],
  ]) {
    const result = await host.dispatch("POST", "/ai/" + path, body);
    assert.equal(result.status, 409);
    assert.equal(result.headers["Cache-Control"], "no-store");
    assert.equal(result.envelope.error.code, "version-incompatible");
  }
  assert.deepEqual(calls, []);

  // 4) 合法 target 可正常派发到选定的 demo/chat
  const okTurn = await host.dispatch("POST", "/ai/draft/turn", {
    action: "start",
    mode: "direct",
    target: validTarget,
    input: { idea: "idea" },
  });
  assert.equal(okTurn.status, 200);
  assert.equal(okTurn.headers["Cache-Control"], "no-store");
  assert.equal(okTurn.envelope.data.kind, "draft");
  assert.deepEqual(calls, ["prepare", "stream"]);

  // 5) llm/adapters-updated 使旧 target 失效，重新探测签发新 bindingVersion
  host.ctx.emit("llm/adapters-updated");
  const staleAfterUpdate = await host.dispatch("POST", "/ai/draft/turn", {
    action: "start",
    mode: "direct",
    target: validTarget,
    input: { idea: "idea" },
  });
  assert.equal(staleAfterUpdate.status, 409);
  assert.equal(staleAfterUpdate.envelope.error.code, "target-stale");
  assert.deepEqual(calls, ["prepare", "stream"]);
  const refreshed = await host.dispatch("GET", "/ai/draft/target");
  assert.equal(refreshed.envelope.data.status, "ready");
  assert.notEqual(refreshed.envelope.data.target.bindingVersion, validTarget.bindingVersion);

  // 6) 自动发现（空配置）仍返回 not-configured 且拒发（零模型调用）
  const autoHost = await installHost({ llm: runtime }, { aiProvider: "", aiModel: "" });
  t.after(() => autoHost.fiber.dispose());
  const autoTarget = await autoHost.dispatch("GET", "/ai/draft/target");
  assert.equal(autoTarget.status, 200);
  assert.equal(autoTarget.envelope.data.status, "not-configured");
  const autoTurn = await autoHost.dispatch("POST", "/ai/draft/turn", {
    action: "start",
    mode: "direct",
    target: fakeTarget,
    input: { idea: "idea" },
  });
  assert.equal(autoTurn.status, 503);
  assert.equal(autoTurn.envelope.error.code, "not-configured");
  assert.deepEqual(calls, ["prepare", "stream"]);
});

test("同一 Runtime 排队或准备时实际替换同名 Adapter：旧请求不分发，新预览只到 B", async (t) => {
  const { default: Runtime, LlmAdapter } = await import("@deepseek-ai/dsh-llm");
  const { registerLlm, draftTurnCore } = await import("../src/host/ai.ts");
  const ctx = new Context();
  const fiber = ctx.plugin(Runtime);
  await fiber;
  t.after(() => fiber.dispose());
  const config = { aiProvider: "demo", aiModel: "chat" };
  const owner = { config };
  const preparing = Promise.withResolvers(), resume = Promise.withResolvers();
  const received = [], events = [];
  class Adapter extends LlmAdapter {
    constructor(name) { super(); this.name = name; }
    async resolveModel() {
      if (this.name === "A") { preparing.resolve(); await resume.promise; }
      return { provider: "demo", id: "chat", name: "Chat" };
    }
    async *stream() {
      received.push(this.name);
      yield { type: "text-delta", index: 0, text: '{"kind":"draft","brief":{"goal":"g","stage":"execute","deliverable":"d","items":[]},"body":"ok","assumptions":[]}' };
      yield { type: "finish", reason: { kind: "stop" } };
    }
  }
  // 仅这两个连接不可变的假 Adapter 可由测试完整计次。
  let revision = 1;
  const releaseA = ctx.llm.registerAdapter(["demo"], new Adapter("A"));
  t.after(registerLlm(ctx.llm, owner, () => revision));
  const queued = Promise.withResolvers();
  const { readyTarget, authCall } = await import("./helpers/draft-runtime.mjs");
  const run = () => {
    const target = readyTarget(owner);
    return draftTurnCore({ action: "start", mode: "direct", target, input: { idea: "same" } }, config, (event, fields) => {
      events.push([event, fields]);
      if (event === "queue-enter" && events.filter(([e]) => e === event).length === 2) queued.resolve();
    }, undefined, authCall(owner, target));
  };
  const first = run();
  await preparing.promise;
  const second = run();
  await queued.promise;
  releaseA();
  t.after(ctx.llm.registerAdapter(["demo"], new Adapter("B")));
  revision++;
  resume.resolve();
  for (const result of await Promise.all([first, second])) assert.equal(result.code, "route");
  assert.deepEqual(received, []);
  assert.equal((await run()).ok, true);
  assert.deepEqual(received, ["B"]);
  assert.deepEqual(events.filter(([event]) => event === "stream-start").map(([, f]) => f.maxTokens), [8192]);
});

for (const firstOut of [0, 1]) {
  test(`设置与起草搜索按实例归属，先卸载实例 ${firstOut} 不影响另一实例`, async (t) => {
    const writes = [];
    const searches = [];
    const hosts = [];
    for (const id of [0, 1]) {
      const host = await installHost({
        settings: { async update(entry, patch) { writes.push({ id, entry, patch }); } },
        web: { async search({ query }) { searches.push({ id, query }); return { sources: [] }; } },
      }, { maxPromptCount: 40 + id }, `dynamic-${id}`);
      t.after(() => host.fiber.dispose());
      hosts.push(host);
    }
    async function check(id) {
      const { dispatch } = hosts[id];
      assert.equal((await dispatch("GET", "/settings")).envelope.data.maxPromptCount, 40 + id);
      const patch = { panelWidth: 500 + id };
      assert.equal((await dispatch("PUT", "/settings", patch)).status, 200);
      assert.deepEqual(writes.pop(), { id, entry: `dynamic-${id}`, patch });
      const query = `search-${id}`;
      assert.equal((await dispatch("POST", "/ai/draft/search", { query })).envelope.data.status, "empty");
      assert.deepEqual(searches.pop(), { id, query });
    }
    await check(0);
    await check(1);
    await hosts[firstOut].fiber.dispose();
    await check(1 - firstOut);
  });
}

test("缺少可选能力时不借用其他实例的设置写入和搜索", async (t) => {
  const calls = [];
  const offline = await installHost();
  t.after(() => offline.fiber.dispose());
  const other = await installHost({
    settings: { async update() { calls.push("update"); } },
    web: { async search() { calls.push("search"); return { sources: [] }; } },
  });
  t.after(() => other.fiber.dispose());
  const result = await offline.dispatch("POST", "/ai/draft/search", { query: "private" });
  assert.equal(result.envelope.data.status, "unavailable");
  assert.equal((await offline.dispatch("PUT", "/settings", { panelWidth: 500 })).status, 503);
  assert.deepEqual(calls, []);
});

test("请求体已结束但处理函数尚未恢复时卸载，不得提交设置写入", async () => {
  const lifetime = new AbortController();
  const writes = [];
  const settings = { async update(entry) { writes.push(entry); } };
  const [route] = makeRoutes({ settings }, lifetime.signal);
  const req = Object.assign(new EventEmitter(), { method: "PUT", url: API_PREFIX + "/settings", headers: {} });
  const res = fakeRes();
  const pending = route.handler(req, res);
  req.emit("data", Buffer.from('{"panelWidth":500}'));
  req.emit("end");
  lifetime.abort(); // 同步撤销，先于 await readBody 的续跑。
  await pending;
  assert.deepEqual(writes, []);
  assert.equal(res.statusCode, 503);
});

test("卸载时尚未读完请求体的设置写入不能转交新实例", async (t) => {
  const writes = [];
  const settings = { async update(entry) { writes.push(entry); } };
  const host = await installHost({ settings });
  t.after(() => host.fiber.dispose());
  const req = Object.assign(new EventEmitter(), { method: "PUT", url: API_PREFIX + "/settings", headers: {} });
  const res = fakeRes();
  const pending = host.routes()[0].handler(req, res);
  req.emit("data", Buffer.from('{"panelWidth":500}'));
  await host.fiber.dispose();
  const other = await installHost({ settings });
  t.after(() => other.fiber.dispose());
  req.emit("end");
  await pending;
  assert.deepEqual(writes, []);
  assert.equal(res.statusCode, 503);
  assert.equal(JSON.parse(res.body).ok, false);
});

test("已发出的设置写入等原宿主完成，回执不读取新实例配置", { timeout: 2000 }, async (t) => {
  const started = Promise.withResolvers();
  const release = Promise.withResolvers();
  const writes = [];
  const host = await installHost({ settings: {
    async update(entry) { writes.push(entry); started.resolve(); await release.promise; },
  } }, { maxPromptCount: 40 });
  t.after(() => host.fiber.dispose());
  const pending = host.dispatch("PUT", "/settings", { panelWidth: 500 });
  await started.promise;
  await host.fiber.dispose();
  const other = await installHost({ settings: { async update() { writes.push("other"); } } }, { maxPromptCount: 55 });
  t.after(() => other.fiber.dispose());
  release.resolve();
  const result = await pending;
  assert.equal(result.status, 200);
  assert.equal(result.envelope.data.maxPromptCount, 40);
  assert.deepEqual(writes, ["prompt-enhancer"]);
});

async function readProviders(host) {
  const res = fakeRes();
  await host.routes()[0].handler(fakeReq("GET", API_PREFIX + "/ai/providers"), res);
  assert.equal(res.statusCode, 200);
  return JSON.parse(res.body).data;
}

function catalogRuntime(id) {
  return {
    listProviders: () => [{ id }],
    listModels: async () => [{ id: "chat" }],
    async *stream() { assert.fail("列出模型不能执行生成请求"); },
  };
}

test("卸载旧实例不会清空新实例的模型目录，即使两者绑定同一个 LLM 对象", async () => {
  const llm = catalogRuntime("shared");
  const first = await installHost({ llm });
  const second = await installHost({ llm });
  try {
    const expected = await readProviders(second);
    assert.equal(expected[0].provider, "shared");
    await first.fiber.dispose();
    assert.deepEqual(await readProviders(second), expected);
  } finally {
    await first.fiber.dispose();
    await second.fiber.dispose();
  }
  const { listAiSelectables } = await import("../src/host/ai.ts");
  assert.deepEqual(await listAiSelectables(), []);
});

test("撤回新实例后恢复仍存活旧实例的 LLM，最后一个实例卸载后清空目录", async () => {
  const first = await installHost({ llm: catalogRuntime("original") });
  const second = await installHost({ llm: catalogRuntime("replacement") });
  try {
    assert.equal((await readProviders(second))[0].provider, "replacement");
    await second.fiber.dispose();
    assert.equal((await readProviders(first))[0]?.provider, "original");
  } finally {
    await second.fiber.dispose();
    await first.fiber.dispose();
  }
  const { listAiSelectables } = await import("../src/host/ai.ts");
  assert.deepEqual(await listAiSelectables(), []);
});

test("unloading the plugin aborts a running generation and prevents fallback", { timeout: 2000 }, async () => {
  const started = Promise.withResolvers();
  const release = Promise.withResolvers();
  const calls = [];
  const host = await installHost({
    llm: {
      listProviders: () => [{ id: "first" }, { id: "fallback" }],
      listModels: async () => [{ id: "chat" }],
      async *stream({ provider, signal }) {
        calls.push(provider);
        if (provider === "first") {
          started.resolve(signal);
          await release.promise;
          yield { type: "finish", reason: { kind: "aborted" } };
        } else {
          yield { type: "text-delta", index: 0, text: '{"findings":[]}' };
          yield { type: "finish", reason: { kind: "stop" } };
        }
      },
    },
  });
  const [route] = host.routes();
  assert.ok(route);
  const res = Object.assign(new EventEmitter(), fakeRes());
  const pending = route.handler(fakeReq("POST", API_PREFIX + "/ai/check", { body: "Review this prompt" }), res);
  const signal = await started.promise;
  await host.fiber.dispose();
  release.resolve();
  await pending;
  assert.deepEqual(host.routes(), []);
  assert.equal(signal.aborted, true);
  assert.deepEqual(calls, ["first"]);
  assert.equal(res.statusCode, 503);
  assert.equal(res.listenerCount("close"), 0);
});

test("PUT settings reports 503 when the real Cordis context has no optional service", async () => {
  const host = await installHost();
  try {
    const [route] = host.routes();
    const res = fakeRes();
    await route.handler(fakeReq("PUT", API_PREFIX + "/settings", { maxPromptCount: 50 }), res);
    assert.equal(res.statusCode, 503);
    assert.equal(JSON.parse(res.body).ok, false);
  } finally {
    await host.fiber.dispose();
  }
});

test("PUT settings uses the active optional Cordis service when present", async () => {
  const writes = [];
  const host = await installHost({
    settings: {
      writable: true,
      async update(entry, patch) { writes.push({ entry, patch }); },
    },
  });
  try {
    const [route] = host.routes();
    const res = fakeRes();
    await route.handler(fakeReq("PUT", API_PREFIX + "/settings", { maxPromptCount: 50 }), res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(writes, [{ entry: "prompt-enhancer", patch: { maxPromptCount: 50 } }]);
  } finally {
    await host.fiber.dispose();
  }
});
