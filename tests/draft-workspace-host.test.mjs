import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "../src/client/utils/http.ts";
import {
  allocateDraftEntryGeneration,
  createDraftWorkspaceHost,
  draftErrorKey,
  draftExcerpt,
  canSubmitDraftTurn,
} from "../src/client/utils/draft-workspace-host.ts";

const TARGET_1 = { provider: "demo", model: "chat", bindingVersion: "v1" };
const TARGET_2 = { provider: "demo", model: "chat", bindingVersion: "v2" };
const BRIEF = { goal: "写感谢邮件", stage: "execute", deliverable: "邮件正文", items: [] };

function makeDraftResult(body = "您好，非常感谢您的帮助。", extra = {}) {
  return { kind: "draft", brief: BRIEF, body, assumptions: [], ...extra };
}

function makeHarness(overrides = {}) {
  const calls = { target: [], turn: [], search: [], confirm: [], clipboard: [], closeManager: 0 };
  let managerOpen = false;
  const managerListeners = new Set();
  const timers = [];
  const host = createDraftWorkspaceHost({
    getDraftTarget: overrides.getDraftTarget ?? (async (signal) => {
      calls.target.push({ signal });
      return { status: "ready", target: TARGET_1 };
    }),
    draftTurn: overrides.draftTurn ?? (async (payload, signal) => {
      calls.turn.push({ payload, signal });
      return makeDraftResult();
    }),
    searchDraft: overrides.searchDraft ?? (async (query, signal) => {
      calls.search.push({ query, signal });
      return { status: "empty" };
    }),
    confirm: overrides.confirm ?? (async (input) => {
      calls.confirm.push(input);
      return true;
    }),
    writeClipboard: overrides.writeClipboard ?? (async (text) => {
      calls.clipboard.push(text);
    }),
    closeManager: () => {
      calls.closeManager += 1;
      managerOpen = false;
      for (const l of [...managerListeners]) l(false);
    },
    subscribeManagerOpen: (listener) => {
      managerListeners.add(listener);
      return () => managerListeners.delete(listener);
    },
    isManagerOpen: () => managerOpen,
    now: overrides.now ?? (() => 0),
    setTimer: (fn, ms) => {
      const entry = { fn, ms, cancelled: false };
      timers.push(entry);
      return () => { entry.cancelled = true; };
    },
  });
  const setManagerOpen = (open) => {
    managerOpen = open;
    for (const l of [...managerListeners]) l(open);
  };
  return { host, calls, setManagerOpen, timers };
}

// ── Slice A: 实例生命周期、A/B 隔离与缺失聊天身份 ─────────────────────────────

test("Slice A: 实例卸载清内存且隔离另一实例；缺失聊天身份不复用其他稿件", async () => {
  const { host, calls } = makeHarness();
  const instA = host.activateInstance();
  host.bindEntry("chat-a", 1);

  // 缺失聊天身份
  assert.equal(host.getChatWorkspace(undefined), undefined);
  assert.equal(host.getChatWorkspace(""), undefined);
  assert.equal(host.getChatWorkspace("   "), undefined);
  assert.deepEqual(
    await host.startNewWorkspace({ chatId: "  ", entryGeneration: 1, composerDraft: "x" }),
    { ok: false, reason: "missing-chat" },
  );
  assert.deepEqual(
    host.resumeWorkspace({ chatId: undefined, entryGeneration: 1 }),
    { ok: false, reason: "missing-chat" },
  );

  // A 起草
  const startA = await host.startNewWorkspace({ chatId: "chat-a", entryGeneration: 1, composerDraft: "A 初始想法" });
  assert.deepEqual(startA, { ok: true });
  assert.equal(host.getChatWorkspace("chat-a")?.idea, "A 初始想法");

  // 切到 B：隐藏 A，不串稿，B 找不到 A 的稿件
  host.bindEntry("chat-b", 2);
  assert.equal(host.getSnapshot().view.kind, "closed");
  assert.equal(host.getChatWorkspace("chat-b")?.idea, undefined);
  const startB = await host.startNewWorkspace({ chatId: "chat-b", entryGeneration: 2, composerDraft: "B 想法" });
  assert.deepEqual(startB, { ok: true });
  assert.equal(host.getChatWorkspace("chat-a")?.idea, "A 初始想法");
  assert.equal(host.getChatWorkspace("chat-b")?.idea, "B 想法");

  // 激活实例 B 并卸载实例 A：B 完好，A 清空
  const instB = host.activateInstance();
  assert.notEqual(instA, instB);
  host.bindEntry("chat-b", 3);
  await host.startNewWorkspace({ chatId: "chat-b", entryGeneration: 3, composerDraft: "instB 草稿" });
  host.disposeInstance(instA);
  assert.equal(host.getChatWorkspace("chat-b")?.idea, "instB 草稿");
  assert.equal(host.getChatWorkspace("chat-a"), undefined);
  assert.equal(host.getSnapshot().view.kind, "draft");

  // 卸载实例 B：清空内存并关闭工作区
  host.disposeInstance(instB);
  assert.equal(host.getChatWorkspace("chat-b"), undefined);
  assert.equal(host.getSnapshot().view.kind, "closed");
  assert.equal(host.getSnapshot().workspace, null);
  assert.equal(calls.turn.length, 0);

  // 释放内存可观测：11 MiB 大稿在 disposeInstance 后不再占用 20 MiB 页面预算
  const big = "x".repeat(11 * 1024 * 1024);
  const instC = host.activateInstance();
  host.bindEntry("chat-big-1", 10);
  assert.deepEqual(await host.startNewWorkspace({ chatId: "chat-big-1", entryGeneration: 10, composerDraft: big }), { ok: true });
  host.disposeInstance(instC);
  const instD = host.activateInstance();
  host.bindEntry("chat-big-2", 11);
  assert.deepEqual(await host.startNewWorkspace({ chatId: "chat-big-2", entryGeneration: 11, composerDraft: big }), { ok: true });
  host.disposeInstance(instD);
});

// ── Slice B: 新建确认、关闭恢复与进入基线不变 ────────────────────────────────

test("Slice B: 新建确认保护原稿；关闭重开保留原稿与进入基线且不请求模型；确认期切聊失效", async () => {
  let confirmDecision = false;
  let resolveDeferredConfirm;
  const { host, calls } = makeHarness({
    confirm: async (input) => {
      calls.confirm.push(input);
      if (resolveDeferredConfirm) {
        return new Promise((resolve) => { resolveDeferredConfirm = resolve; });
      }
      return confirmDecision;
    },
  });
  host.activateInstance();
  host.bindEntry("chat-a", 1);

  // 首次新建无需确认
  assert.deepEqual(await host.startNewWorkspace({ chatId: "chat-a", entryGeneration: 1, composerDraft: "初始基线" }), { ok: true });
  assert.equal(calls.confirm.length, 0);
  host.editWorkspace({ type: "idea", value: "第一稿想法" });

  // 关闭后 Composer 变了，重开恢复原稿与原基线，零 draftTurn 调用
  host.hideWorkspace();
  assert.equal(host.getSnapshot().view.kind, "closed");
  assert.equal(host.getChatWorkspace("chat-a")?.idea, "第一稿想法");
  host.bindEntry("chat-a", 2);
  const resumed = host.resumeWorkspace({ chatId: "chat-a", entryGeneration: 2 });
  assert.deepEqual(resumed, { ok: true });
  assert.equal(host.getSnapshot().workspace?.idea, "第一稿想法");
  assert.equal(host.getSnapshot().workspace?.composerBaseline, "初始基线");
  assert.equal(calls.turn.length, 0);

  // 已有稿时新建取消：原稿与基线完全不受影响
  confirmDecision = false;
  const cancelledNew = await host.startNewWorkspace({ chatId: "chat-a", entryGeneration: 2, composerDraft: "覆盖想法" });
  assert.deepEqual(cancelledNew, { ok: false, reason: "cancelled" });
  assert.equal(calls.confirm.length, 1);
  assert.equal(host.getChatWorkspace("chat-a")?.idea, "第一稿想法");
  assert.equal(host.getChatWorkspace("chat-a")?.composerBaseline, "初始基线");

  // 确认期间切换聊天：迟到确认不得覆盖 A 或 B
  resolveDeferredConfirm = () => {};
  const pendingNew = host.startNewWorkspace({ chatId: "chat-a", entryGeneration: 2, composerDraft: "迟到新想法" });
  host.bindEntry("chat-b", 3);
  resolveDeferredConfirm(true);
  resolveDeferredConfirm = undefined;
  assert.deepEqual(await pendingNew, { ok: false, reason: "stale" });
  assert.equal(host.getChatWorkspace("chat-a")?.idea, "第一稿想法");
  assert.equal(host.getChatWorkspace("chat-b"), undefined);

  // 切回 A 并确认新建：替换原稿并更新基线
  host.bindEntry("chat-a", 4);
  confirmDecision = true;
  assert.deepEqual(await host.startNewWorkspace({ chatId: "chat-a", entryGeneration: 4, composerDraft: "确认后的新基线" }), { ok: true });
  assert.equal(host.getChatWorkspace("chat-a")?.idea, "确认后的新基线");
  assert.equal(host.getChatWorkspace("chat-a")?.composerBaseline, "确认后的新基线");
  assert.equal(calls.turn.length, 0);
});

// ── Slice C: 目标探测与防自动试发 / 同名换绑 / 旧端点缺失 ────────────────────

test("Slice C: 未配置/不可用/探测失败/404/409 同名换绑均清 target 且零试发，ready 不自动提交", async () => {
  let probeImpl = async () => ({ status: "ready", target: TARGET_1 });
  let turnImpl = async () => makeDraftResult("正文");
  let deferredProbe;
  const { host, calls } = makeHarness({
    getDraftTarget: async (signal) => {
      calls.target.push({ signal });
      if (deferredProbe) return deferredProbe.promise;
      return probeImpl(signal);
    },
    draftTurn: async (payload, signal) => {
      calls.turn.push({ payload, signal });
      return turnImpl(payload, signal);
    },
  });
  host.activateInstance();
  host.bindEntry("chat-a", 1);

  // ready 只授权，不自动提交
  await host.startNewWorkspace({ chatId: "chat-a", entryGeneration: 1, composerDraft: "写感谢邮件" });
  await host.probeTarget();
  assert.deepEqual(host.getSnapshot().targetProbe, { kind: "ready", target: TARGET_1 });
  assert.equal(calls.turn.length, 0);
  assert.equal(canSubmitDraftTurn(host.getSnapshot(), { action: "start", mode: "direct" }), true);

  // 先前 ready 后再探测到 not-configured / unavailable / 404 / error → 清旧 target 且零发送
  const failCases = [
    [async () => ({ status: "not-configured" }), { kind: "not-configured" }],
    [async () => ({ status: "unavailable", reason: "no-llm" }), { kind: "unavailable", reason: "no-llm" }],
    [async () => ({ status: "unavailable", reason: "route" }), { kind: "unavailable", reason: "route" }],
    [async () => { throw new ApiError("missing", 404); }, { kind: "incompatible" }],
    [async () => { throw new ApiError("old", 409, false, "version-incompatible"); }, { kind: "incompatible" }],
    [async () => { throw new ApiError("timeout", 0, true); }, { kind: "error", errorKey: "ai.probeTimeout" }],
  ];
  for (const [fn, expected] of failCases) {
    probeImpl = async () => ({ status: "ready", target: TARGET_1 });
    await host.probeTarget();
    assert.ok(host.getSnapshot().workspace?.auth.target);

    probeImpl = fn;
    await host.probeTarget();
    assert.deepEqual(host.getSnapshot().targetProbe, expected);
    assert.equal(host.getSnapshot().workspace?.auth.target, undefined);
    assert.equal(canSubmitDraftTurn(host.getSnapshot(), { action: "start", mode: "direct" }), false);
    await host.submitTurn({ action: "start", mode: "direct" });
    assert.equal(calls.turn.length, 0, "非 ready 状态不得发出 draftTurn");
  }

  // 迟到探测响应不得覆盖更新的探测结果
  const lateProbe = Promise.withResolvers();
  deferredProbe = lateProbe;
  const slowProbe = host.probeTarget();
  deferredProbe = undefined;
  probeImpl = async () => ({ status: "ready", target: TARGET_2 });
  await host.probeTarget();
  assert.deepEqual(host.getSnapshot().targetProbe, { kind: "ready", target: TARGET_2 });

  // 409 target-stale（同名换绑）→ 清 target、标 stale、保稿、不自动重发
  turnImpl = async () => { throw new ApiError("stale", 409, false, "target-stale"); };
  await host.submitTurn({ action: "start", mode: "direct" });
  assert.equal(calls.turn.length, 1);
  assert.deepEqual(host.getSnapshot().targetProbe, { kind: "stale" });
  assert.equal(host.getSnapshot().workspace?.auth.target, undefined);
  assert.equal(host.getSnapshot().workspace?.idea, "写感谢邮件");
  assert.equal(host.getSnapshot().errorKey, "ai.draft.error.targetStale");
  assert.equal(canSubmitDraftTurn(host.getSnapshot(), { action: "start", mode: "direct" }), false);

  // 重新探测拿到新版本后仍等待用户主动提交
  probeImpl = async () => ({ status: "ready", target: { ...TARGET_1, bindingVersion: "v3" } });
  await host.probeTarget();
  assert.equal(calls.turn.length, 1);
  assert.equal(host.getSnapshot().targetProbe.kind, "ready");
  lateProbe.resolve({ status: "ready", target: TARGET_1 });
  await slowProbe;
  assert.equal(host.getSnapshot().targetProbe.target.bindingVersion, "v3");

  // draftTurn 返回 not-configured / unavailable / 404 同样清 target 并禁用提交与重试
  const turnFailCases = [
    [() => { throw new ApiError("nc", 503, false, "not-configured"); }, { kind: "not-configured" }],
    [() => { throw new ApiError("no-llm", 503, false, "no-llm"); }, { kind: "unavailable", reason: "no-llm" }],
    [() => { throw new ApiError("route", 503, false, "route"); }, { kind: "unavailable", reason: "route" }],
    [() => { throw new ApiError("gone", 404); }, { kind: "incompatible" }],
  ];
  for (const [thrower, expectedProbe] of turnFailCases) {
    probeImpl = async () => ({ status: "ready", target: { ...TARGET_1, bindingVersion: "v4" } });
    await host.probeTarget();
    turnImpl = async () => thrower();
    await host.submitTurn({ action: "start", mode: "direct" });
    assert.deepEqual(host.getSnapshot().targetProbe, expectedProbe);
    assert.equal(host.getSnapshot().workspace?.auth.target, undefined);
    assert.equal(host.getSnapshot().canRetry, false);
    assert.equal(canSubmitDraftTurn(host.getSnapshot(), { action: "start", mode: "direct" }), false);
  }
});

// ── Slice D: 提交、搜索、取消先于 abort、迟到响应失效与重试 ────────────────────

test("Slice D: 取消先于 abort；迟到响应（取消/隐藏/切聊/重挂）均失效；搜索与失败重试受控", async () => {
  const events = [];
  let turnResolver;
  let searchResolver;
  const { host, calls } = makeHarness({
    draftTurn: async (payload, signal) => {
      calls.turn.push({ payload, signal });
      signal.addEventListener("abort", () => {
        events.push(`abort:inFlight=${Boolean(host.getSnapshot().workspace?.inFlight)}`);
      }, { once: true });
      if (turnResolver) return turnResolver.promise;
      return makeDraftResult("成功正文", { warnings: [{ code: "material-self-claimed-confirmation", sourceId: "r1" }] });
    },
    searchDraft: async (query, signal) => {
      calls.search.push({ query, signal });
      if (searchResolver) return searchResolver.promise;
      return { status: "found", sources: [{ url: "https://example.org", title: "示例" }] };
    },
  });
  host.activateInstance();
  host.bindEntry("chat-a", 1);
  await host.startNewWorkspace({ chatId: "chat-a", entryGeneration: 1, composerDraft: "需求 A" });
  await host.probeTarget();

  // 取消先于 abort，迟到 resolve 不写回
  turnResolver = Promise.withResolvers();
  const pending1 = host.submitTurn({ action: "start", mode: "direct" });
  assert.equal(host.getSnapshot().view.waiting, true);
  // 并发提交被同步拦截
  await host.submitTurn({ action: "start", mode: "direct" });
  assert.equal(calls.turn.length, 1);
  host.cancelActiveRequest();
  assert.equal(host.getSnapshot().workspace?.inFlight, undefined);
  assert.equal(host.getSnapshot().view.waiting, false);
  assert.deepEqual(events, ["abort:inFlight=false"]);
  turnResolver.resolve(makeDraftResult("迟到的旧结果"));
  await pending1;
  assert.equal(host.getSnapshot().workspace?.body, "");
  assert.equal(host.getSnapshot().workspace?.step, "idea");

  // 切换聊天取消 A 的在途请求，迟到响应不污染 A 或 B
  turnResolver = Promise.withResolvers();
  const pendingA = host.submitTurn({ action: "start", mode: "direct" });
  host.bindEntry("chat-b", 2);
  assert.equal(calls.turn[1].signal.aborted, true);
  turnResolver.resolve(makeDraftResult("A 的迟到正文"));
  await pendingA;
  assert.equal(host.getChatWorkspace("chat-a")?.body, "");
  assert.equal(host.getChatWorkspace("chat-b"), undefined);

  // 切回 A，发起并完成正常提交，warnings 透传
  host.bindEntry("chat-a", 3);
  host.resumeWorkspace({ chatId: "chat-a", entryGeneration: 3 });
  assert.equal(host.getSnapshot().targetProbe.kind, "probing");
  await host.probeTarget();
  turnResolver = undefined;
  await host.submitTurn({ action: "start", mode: "direct" });
  assert.equal(host.getSnapshot().workspace?.body, "成功正文");
  assert.equal((host.getSnapshot().workspace?.result?.warnings ?? []).length, 1);

  // 搜索：先修改 query，异步迟到搜索结果在隐藏后不覆盖
  host.editWorkspace({ type: "query", value: "dsh" });
  searchResolver = Promise.withResolvers();
  const pendingSearch = host.searchSources();
  host.hideWorkspace();
  searchResolver.resolve({ status: "found", sources: [{ url: "https://late.example" }] });
  await pendingSearch;
  assert.deepEqual(host.getChatWorkspace("chat-a")?.sources, []);

  // 失败后编辑输入拒绝重试（防静默重放旧包）
  host.resumeWorkspace({ chatId: "chat-a", entryGeneration: 3 });
  await host.probeTarget();
  turnResolver = Promise.withResolvers();
  const failing2 = host.submitTurn({ action: "regenerate", mode: "direct" });
  turnResolver.reject(new ApiError("timeout", 503, false, "timeout"));
  await failing2;
  assert.equal(host.getSnapshot().canRetry, true);
  host.editWorkspace({ type: "idea", value: "改动后的需求 A" });
  assert.equal(host.getSnapshot().canRetry, false);
  const callsBeforeBlockedRetry = calls.turn.length;
  await host.retryLastTurn();
  assert.equal(calls.turn.length, callsBeforeBlockedRetry);

  // 正常重试：失败后不改输入可重试
  turnResolver = Promise.withResolvers();
  const failing3 = host.submitTurn({ action: "regenerate", mode: "direct" });
  turnResolver.reject(new ApiError("timeout", 503, false, "timeout"));
  await failing3;
  assert.equal(host.getSnapshot().canRetry, true);
  assert.equal(host.getSnapshot().errorKey, "ai.code.timeout");
  assert.equal(host.getSnapshot().workspace?.body, "成功正文");

  turnResolver = undefined;
  await host.retryLastTurn();
  assert.equal(host.getSnapshot().errorKey, null);
  assert.equal(host.getSnapshot().workspace?.body, "成功正文");

  // disposeInstance 中止在途请求并忽略迟到回执
  turnResolver = Promise.withResolvers();
  const beforeDispose = calls.turn.length;
  const pendingDispose = host.submitTurn({ action: "regenerate", mode: "direct" });
  host.disposeInstance(host.getSnapshot().instanceId);
  assert.equal(calls.turn[beforeDispose].signal.aborted, true);
  turnResolver.resolve(makeDraftResult("卸载后迟到结果"));
  await pendingDispose;
  assert.equal(host.getSnapshot().workspace, null);
});

// ── Slice E: 复制保稿、明确放弃、管理器互斥与辅助函数 ─────────────────────────

test("Slice E: 复制不关稿不丢稿、放弃仅清当前聊天、管理器互斥与辅助函数", async () => {
  let abandonDecision = false;
  let shouldFailCopy = false;
  const { host, calls, setManagerOpen, timers } = makeHarness({
    confirm: async (input) => {
      calls.confirm.push(input);
      return abandonDecision;
    },
    writeClipboard: async (text) => {
      calls.clipboard.push(text);
      if (shouldFailCopy) throw new Error("denied");
    },
  });
  host.activateInstance();
  host.bindEntry("chat-a", 1);
  await host.startNewWorkspace({ chatId: "chat-a", entryGeneration: 1, composerDraft: "A 稿" });
  await host.probeTarget();
  await host.submitTurn({ action: "start", mode: "direct" });

  host.bindEntry("chat-b", 2);
  await host.startNewWorkspace({ chatId: "chat-b", entryGeneration: 2, composerDraft: "B 稿" });

  // 切回 A，复制正文：成功保稿，不关闭不清理
  host.bindEntry("chat-a", 3);
  host.resumeWorkspace({ chatId: "chat-a", entryGeneration: 3 });
  await host.copyBody();
  assert.deepEqual(calls.clipboard, ["您好，非常感谢您的帮助。"]);
  assert.equal(host.getSnapshot().copyFeedback?.label, "ai.copied");
  assert.equal(host.getSnapshot().view.kind, "draft");
  assert.ok(host.getChatWorkspace("chat-a"));
  assert.equal(timers.length, 1);
  timers[0].fn();
  assert.equal(host.getSnapshot().copyFeedback, null);

  // 复制失败显示 ai.copyFail，仍保稿
  shouldFailCopy = true;
  await host.copyBody();
  assert.equal(host.getSnapshot().copyFeedback?.label, "ai.copyFail");
  assert.equal(host.getSnapshot().view.kind, "draft");

  // 管理器打开 → 隐藏工作区但保稿；恢复工作区 → 关闭管理器
  setManagerOpen(true);
  assert.equal(host.getSnapshot().view.kind, "closed");
  assert.ok(host.getChatWorkspace("chat-a"));
  host.resumeWorkspace({ chatId: "chat-a", entryGeneration: 3 });
  assert.equal(host.getSnapshot().view.kind, "draft");
  assert.equal(calls.closeManager, 1);

  // 放弃起草：取消保留；确认仅清 A 不影响 B
  abandonDecision = false;
  assert.equal(await host.abandonCurrentWorkspace({ confirm: true }), false);
  assert.ok(host.getChatWorkspace("chat-a"));
  assert.equal(host.getSnapshot().view.kind, "draft");

  abandonDecision = true;
  assert.equal(await host.abandonCurrentWorkspace({ confirm: true }), true);
  assert.equal(host.getChatWorkspace("chat-a"), undefined);
  assert.equal(host.getChatWorkspace("chat-b")?.idea, "B 稿");
  assert.equal(host.getSnapshot().view.kind, "closed");

  // 辅助函数
  assert.equal(draftExcerpt({ idea: "  第一行\n第二行  ", body: "" }, 6), "第一行 第二…");
  assert.equal(draftExcerpt({ idea: "想法", body: "正式正文标题" }, 4), "正式正文…");
  assert.equal(draftErrorKey(new ApiError("p", 0, true)), "ai.probeTimeout");
  assert.equal(draftErrorKey(new ApiError("x", 409, false, "target-stale")), "ai.draft.error.targetStale");
  assert.equal(draftErrorKey(new ApiError("x", 404)), "ai.draft.error.versionIncompatible");
  assert.equal(draftErrorKey("not-configured"), "ai.draft.error.notConfigured");
  assert.equal(draftErrorKey("page-budget-exceeded"), "ai.draft.pageBudgetExceeded");
  host.dispose();
});

test("评审回归：单调 entryGeneration、预算超限保留原稿与 warnings、过期放弃、rebind 取消在途、空想法禁发、搜索失败落态与迟到复制", async () => {
  // 1) allocateDraftEntryGeneration 全局单调递增（跨重挂不复用）
  const g1 = allocateDraftEntryGeneration();
  const g2 = allocateDraftEntryGeneration();
  assert.ok(g2 > g1);

  let turnImpl = async () => makeDraftResult("首稿", { warnings: [{ code: "material-self-claimed-confirmation", sourceId: "r1" }] });
  let searchImpl = async () => ({ status: "failed" });
  let confirmImpl = async () => true;
  let clipboardDeferred;
  const { host, calls } = makeHarness({
    draftTurn: async (payload, signal) => {
      calls.turn.push({ payload, signal });
      return turnImpl(payload, signal);
    },
    searchDraft: async (query, signal) => {
      calls.search.push({ query, signal });
      return searchImpl(query, signal);
    },
    confirm: async (input) => confirmImpl(input),
    writeClipboard: async (text) => {
      calls.clipboard.push(text);
      if (clipboardDeferred) return clipboardDeferred.promise;
    },
  });
  host.activateInstance();
  host.bindEntry("chat-r", 10);

  // 2) 空想法禁止提交
  await host.startNewWorkspace({ chatId: "chat-r", entryGeneration: 10, composerDraft: "   " });
  await host.probeTarget();
  assert.equal(canSubmitDraftTurn(host.getSnapshot(), { action: "start", mode: "direct" }), false);
  await host.submitTurn({ action: "start", mode: "direct" });
  assert.equal(calls.turn.length, 0);

  // 3) 写入想法并出稿（带 warnings），随后新建 21 MiB 触发 page-budget-exceeded：原稿与 warnings 完好保留
  host.editWorkspace({ type: "idea", value: "原想法" });
  await host.submitTurn({ action: "start", mode: "direct" });
  assert.equal((host.getSnapshot().workspace?.result?.warnings ?? []).length, 1);
  const huge = "x".repeat(21 * 1024 * 1024);
  confirmImpl = async () => true;
  assert.deepEqual(
    await host.startNewWorkspace({ chatId: "chat-r", entryGeneration: 10, composerDraft: huge }),
    { ok: false, reason: "budget" },
  );
  assert.equal(host.getSnapshot().errorKey, "ai.draft.pageBudgetExceeded");
  assert.equal(host.getChatWorkspace("chat-r")?.idea, "原想法");
  assert.equal((host.getSnapshot().workspace?.result?.warnings ?? []).length, 1);

  // 4) 重试提交新正文（不同于原正文）证实重试结果真正提交
  const retryErr = Promise.withResolvers();
  turnImpl = async () => retryErr.promise;
  const failing = host.submitTurn({ action: "regenerate", mode: "direct" });
  retryErr.reject(new ApiError("timeout", 503, false, "timeout"));
  await failing;
  assert.equal(host.getSnapshot().canRetry, true);
  turnImpl = async () => makeDraftResult("重试后正文");
  await host.retryLastTurn();
  assert.equal(host.getSnapshot().workspace?.body, "重试后正文");

  // 5) rebindEntry 变更 entryGeneration 会中止同聊天在途请求并保留原稿
  const inflight = Promise.withResolvers();
  turnImpl = async () => inflight.promise;
  const beforeRebind = calls.turn.length;
  const pendingRebind = host.submitTurn({ action: "regenerate", mode: "direct" });
  host.bindEntry("chat-r", 11);
  assert.equal(calls.turn[beforeRebind].signal.aborted, true);
  inflight.resolve(makeDraftResult("rebind 前迟到结果"));
  await pendingRebind;
  assert.equal(host.getSnapshot().workspace?.body, "重试后正文");

  // 6) abandonCurrentWorkspace 在确认期间发生 entryGeneration 变更 → 过期放弃不删稿
  const abandonDeferred = Promise.withResolvers();
  confirmImpl = async () => abandonDeferred.promise;
  const pendingAbandon = host.abandonCurrentWorkspace({ confirm: true });
  host.bindEntry("chat-r", 12);
  abandonDeferred.resolve(true);
  assert.equal(await pendingAbandon, false);
  assert.ok(host.getChatWorkspace("chat-r"));

  // 7) searchSources 失败 / 不可用 / 空结果均落态且清空 sources
  host.editWorkspace({ type: "query", value: "关键词" });
  for (const status of ["failed", "unavailable", "empty"]) {
    searchImpl = async () => {
      if (status === "failed") throw new Error("boom");
      return { status };
    };
    await host.searchSources();
    assert.equal(host.getSnapshot().workspace?.search?.status, status);
    assert.deepEqual(host.getSnapshot().workspace?.sources, []);
  }

  // 8) 复制回执在切换/新会话后迟到 → 不污染新会话 copyFeedback
  clipboardDeferred = Promise.withResolvers();
  const pendingCopy = host.copyBody();
  host.bindEntry("chat-s", 13);
  await host.startNewWorkspace({ chatId: "chat-s", entryGeneration: 13, composerDraft: "S" });
  clipboardDeferred.resolve();
  await pendingCopy;
  assert.equal(host.getSnapshot().copyFeedback, null);
  host.dispose();
});

// ── Ticket 08: U6b / U6c / U6i / explore / overwrite / old-draft ─────────────

test("08 简单直达与复杂多轮：1–2 问、推荐不预选、部分/全空直出、U6b 检查点零后台请求", async () => {
  const makeClarify = (questions) => ({ kind: "clarify", brief: BRIEF, questions });
  let turnImpl = async () => makeDraftResult("感谢您的帮助。");
  const { host, calls } = makeHarness({
    draftTurn: async (payload, signal) => {
      calls.turn.push({ payload, signal });
      return turnImpl(payload, signal);
    },
  });
  host.activateInstance();
  host.bindEntry("chat-simple", 1);

  // 简单需求一次智能起草直接到正文
  await host.startNewWorkspace({ chatId: "chat-simple", entryGeneration: 1, composerDraft: "写一封简短的感谢邮件" });
  await host.probeTarget();
  const okSimple = await host.submitTurn({ action: "start", mode: "smart" });
  assert.equal(okSimple, true);
  assert.equal(host.getSnapshot().workspace?.step, "result");
  assert.equal(host.getSnapshot().workspace?.body, "感谢您的帮助。");
  assert.equal(calls.turn.length, 1);

  // 复杂需求：第 1–3 轮推进到 U6b 检查点
  host.bindEntry("chat-u6b", 2);
  await host.startNewWorkspace({ chatId: "chat-u6b", entryGeneration: 2, composerDraft: "设计协作工具" });
  await host.probeTarget();
  turnImpl = async () => makeClarify([
    { type: "single", question: "部署方式？", impact: "决定成本", options: ["本地", "云端"], recommendation: { option: "本地", reason: "零外发" } },
    { type: "multiple", question: "目标平台？", impact: "决定端", options: ["Web", "桌面"] },
  ]);
  assert.equal(await host.submitTurn({ action: "start", mode: "smart" }), true);
  assert.equal(host.getSnapshot().workspace?.questions.length, 2);
  assert.deepEqual(host.getSnapshot().workspace?.answerDrafts[host.getSnapshot().workspace.questions[0].id].selected, []);

  // 第 1 轮仅填补充文字即可提交
  for (let i = 1; i <= 3; i++) {
    const q0 = host.getSnapshot().workspace.questions[0].id;
    host.editWorkspace({ type: "answerText", questionId: q0, text: `回答-${i}` });
    assert.equal(await host.submitTurn({ action: "answer", mode: "smart" }), true);
  }
  assert.equal(host.getSnapshot().workspace?.step, "checkpoint");
  assert.equal(host.getSnapshot().workspace?.checkpoint?.afterRound, 3);

  // U6b: 点击继续澄清不触发后台请求
  const beforeContinue = calls.turn.length;
  host.editWorkspace({ type: "continueCheckpoint" });
  assert.equal(host.getSnapshot().workspace?.step, "questions");
  assert.equal(calls.turn.length, beforeContinue);

  // 全空直接生成也允许并带上空回答数组
  turnImpl = async () => makeDraftResult("按当前理解生成的正文");
  assert.equal(await host.submitTurn({ action: "answer", mode: "direct" }), true);
  assert.equal(host.getSnapshot().workspace?.step, "result");
  assert.deepEqual(calls.turn.at(-1).payload.turn.answers, []);
  host.dispose();
});

test("08 U6c 修正与旧稿回看/采纳 + U6i 第 5 轮改历史第 6 轮检查点直出失败重试", async () => {
  const makeClarify = (q) => ({ kind: "clarify", brief: BRIEF, questions: [{ type: "single", question: q, impact: "范围", options: ["云端", "离线"] }] });
  let turnImpl = async () => makeClarify("部署？");
  const { host, calls } = makeHarness({
    draftTurn: async (payload, signal) => {
      calls.turn.push({ payload, signal });
      return turnImpl(payload, signal);
    },
  });
  host.activateInstance();
  host.bindEntry("chat-u6i", 1);
  await host.startNewWorkspace({ chatId: "chat-u6i", entryGeneration: 1, composerDraft: "构建分析工具" });
  await host.probeTarget();
  await host.submitTurn({ action: "start", mode: "smart" });
  const firstQId = host.getSnapshot().workspace.questions[0].id;

  // 推进到第 5 轮
  for (let i = 1; i <= 4; i++) {
    const qid = host.getSnapshot().workspace.questions[0].id;
    host.editWorkspace({ type: "toggleOption", questionId: qid, option: "云端" });
    turnImpl = async () => makeClarify(`Q${i + 1}`);
    await host.submitTurn({ action: "answer", mode: "smart" });
    if (i === 3) host.editWorkspace({ type: "continueCheckpoint" });
  }
  assert.equal(host.getSnapshot().workspace?.roundCount, 4);
  const q5 = host.getSnapshot().workspace.questions[0].id;
  host.editWorkspace({ type: "toggleOption", questionId: q5, option: "云端" });
  turnImpl = async () => makeDraftResult("旧稿：写入数据库。");
  await host.submitTurn({ action: "answer", mode: "direct" });
  assert.equal(host.getSnapshot().workspace?.roundCount, 5);

  // U6c: 添加硬要求后，修正第 1 轮取消返回 false（不丢输入）
  host.editWorkspace({ type: "addEvidence", entry: { id: "ev-ro", origin: "requirement", text: "只读分析，禁止写入。", hard: true } });
  const cancelRes = Promise.withResolvers();
  turnImpl = async () => cancelRes.promise;
  const pendingCorr = host.submitTurn({
    action: "correct",
    mode: "smart",
    correction: { replaces: { id: firstQId }, text: "完全离线" },
  });
  host.cancelActiveRequest();
  cancelRes.resolve(makeClarify("迟到问题"));
  assert.equal(await pendingCorr, false);
  assert.equal(host.getSnapshot().workspace?.step, "result");

  // 真正提交第 1 轮修正 → 轮数仍为 5，进入 questions
  turnImpl = async () => makeClarify("Q6");
  assert.equal(await host.submitTurn({
    action: "correct",
    mode: "smart",
    correction: { replaces: { id: firstQId }, text: "完全离线" },
  }), true);
  assert.equal(host.getSnapshot().workspace?.roundCount, 5);
  assert.equal(host.getSnapshot().workspace?.step, "questions");

  // 回看旧稿与返回原步骤（U6c），硬冲突旧稿拒绝采纳
  assert.equal(host.editWorkspace({ type: "viewOldDraft" }), true);
  assert.equal(host.getSnapshot().workspace?.step, "result");
  assert.equal(host.getSnapshot().workspace?.viewingOldDraft, true);
  const badAdopt = host.adoptOldDraft();
  assert.deepEqual(badAdopt, { ok: false, code: "hard-conflict" });
  assert.equal(host.getSnapshot().errorKey, "ai.draft.error.hardConflict");
  assert.equal(host.editWorkspace({ type: "exitOldDraft" }), true);
  assert.equal(host.getSnapshot().workspace?.step, "questions");

  // U6i: 第 6 轮提交进入检查点（绝不展示第 7 轮），直出失败后重试保持 finishOnly 且不重复计轮
  const q6 = host.getSnapshot().workspace.questions[0].id;
  host.editWorkspace({ type: "toggleOption", questionId: q6, option: "离线" });
  turnImpl = async () => makeClarify("Q7");
  assert.equal(await host.submitTurn({ action: "answer", mode: "smart" }), true);
  assert.equal(host.getSnapshot().workspace?.step, "checkpoint");
  assert.equal(host.getSnapshot().workspace?.checkpoint?.afterRound, 6);

  turnImpl = async () => { throw new ApiError("timeout", 503, false, "timeout"); };
  assert.equal(await host.submitTurn({ action: "answer", mode: "direct" }), false);
  assert.equal(calls.turn.at(-1).payload.turn.finishOnly, true);
  assert.equal(host.getSnapshot().workspace?.step, "checkpoint");
  assert.equal(host.getSnapshot().canRetry, true);

  turnImpl = async () => makeDraftResult("第 6 轮直出正文");
  assert.equal(await host.retryLastTurn(), true);
  assert.equal(host.getSnapshot().workspace?.roundCount, 6);
  assert.equal(host.getSnapshot().workspace?.body, "第 6 轮直出正文");
  host.dispose();
});

test("08 explore 不直接换稿、覆盖确认与候选 warnings 归属、abandonExplore 及双击并发保护", async () => {
  const warnCandidate = [{ code: "unverified-inference-upgrade", sourceId: "idea" }];
  let turnImpl = async () => makeDraftResult("初稿");
  const { host, calls } = makeHarness({
    draftTurn: async (payload, signal) => {
      calls.turn.push({ payload, signal });
      return turnImpl(payload, signal);
    },
  });
  host.activateInstance();
  host.bindEntry("chat-exp", 1);
  await host.startNewWorkspace({ chatId: "chat-exp", entryGeneration: 1, composerDraft: "写方案" });
  await host.probeTarget();
  await host.submitTurn({ action: "start", mode: "direct" });

  // 手改初稿
  host.editWorkspace({ type: "body", value: "手改初稿" });

  // explore 若模型越权返回 draft 必须拒绝
  turnImpl = async () => makeDraftResult("越权换稿");
  assert.equal(await host.submitTurn({ action: "explore", mode: "smart" }), false);
  assert.equal(host.getSnapshot().workspace?.body, "手改初稿");
  assert.equal(host.getSnapshot().errorKey, "ai.code.schemaMismatch");

  // explore 返回 clarify：进入探索组但不换稿
  turnImpl = async () => ({ kind: "clarify", brief: BRIEF, questions: [{ type: "single", question: "受众？", impact: "语气", options: ["技术", "管理"] }] });
  assert.equal(await host.submitTurn({ action: "explore", mode: "smart" }), true);
  assert.ok(host.getSnapshot().workspace?.exploreGroup);
  assert.equal(host.getSnapshot().workspace?.body, "手改初稿");

  // abandonExplore 保留手改稿与原结果
  assert.equal(host.editWorkspace({ type: "abandonExplore" }), true);
  assert.equal(host.getSnapshot().workspace?.step, "result");
  assert.equal(host.getSnapshot().workspace?.exploreGroup, undefined);
  assert.equal(host.getSnapshot().workspace?.body, "手改初稿");

  // 再次 explore 并由后续 answer 产出新稿（含候选 warnings）：挂起覆盖确认，不污染旧稿 warnings
  assert.equal(await host.submitTurn({ action: "explore", mode: "smart" }), true);
  const qid = host.getSnapshot().workspace.questions[0].id;
  host.editWorkspace({ type: "toggleOption", questionId: qid, option: "技术" });
  turnImpl = async () => makeDraftResult("探索新版正文", { warnings: warnCandidate });
  assert.equal(await host.submitTurn({ action: "answer", mode: "smart" }), true);
  assert.ok(host.getSnapshot().workspace?.pendingOverwrite);
  assert.equal(host.getSnapshot().workspace?.body, "手改初稿");
  assert.equal((host.getSnapshot().workspace?.result?.warnings ?? []).length, 0, "candidate warnings must not attach to old draft");
  assert.equal(canSubmitDraftTurn(host.getSnapshot(), { action: "regenerate", mode: "direct" }), false);

  // 取消覆盖保留手改稿并清理候选 warnings
  assert.equal(host.editWorkspace({ type: "cancelOverwrite" }), true);
  assert.equal(host.getSnapshot().workspace?.pendingOverwrite, undefined);
  assert.equal(host.getSnapshot().workspace?.body, "手改初稿");
  assert.equal((host.getSnapshot().workspace?.result?.warnings ?? []).length, 0);

  // 再次产生覆盖并确认：新稿生效且候选 warnings 可见
  turnImpl = async () => ({ kind: "clarify", brief: BRIEF, questions: [{ type: "single", question: "受众？", impact: "语气", options: ["技术", "管理"] }] });
  assert.equal(await host.submitTurn({ action: "explore", mode: "smart" }), true);
  const qid2 = host.getSnapshot().workspace.questions[0].id;
  host.editWorkspace({ type: "toggleOption", questionId: qid2, option: "管理" });
  turnImpl = async () => makeDraftResult("确认后的新版正文", { warnings: warnCandidate });
  assert.equal(await host.submitTurn({ action: "answer", mode: "smart" }), true);
  assert.equal(host.editWorkspace({ type: "confirmOverwrite" }), true);
  assert.equal(host.getSnapshot().workspace?.body, "确认后的新版正文");
  assert.equal((host.getSnapshot().workspace?.result?.warnings ?? []).length, 1);

  // 双击保护：在途时 confirmOverwrite/viewOldDraft/submitTurn 均被拒绝
  const deferred = Promise.withResolvers();
  turnImpl = async () => deferred.promise;
  const beforeDouble = calls.turn.length;
  const p1 = host.submitTurn({ action: "explore", mode: "smart" });
  const p2 = host.submitTurn({ action: "explore", mode: "smart" });
  assert.equal(await p2, false);
  assert.equal(host.editWorkspace({ type: "viewOldDraft" }), false);
  assert.equal(calls.turn.length, beforeDouble + 1);
  deferred.resolve({ kind: "clarify", brief: BRIEF, questions: [{ type: "text", question: "补充？", impact: "细节" }] });
  assert.equal(await p1, true);

  // error key mappings
  assert.equal(draftErrorKey("quote-not-found"), "ai.draft.error.quoteNotFound");
  assert.equal(draftErrorKey("hard-conflict"), "ai.draft.error.hardConflict");
  assert.equal(draftErrorKey("reauth-required"), "ai.draft.error.reauthRequired");
  assert.equal(draftErrorKey("busy"), "ai.draft.error.busy");
  host.dispose();
});

test("08 评审回归：viewingOldDraft 复制 modelBody、correct quote-not-found 显式报错、pendingOverwrite 禁 edit/canRetry", async () => {
  let turnImpl = async () => makeDraftResult("旧稿正文内容");
  const { host, calls } = makeHarness({
    draftTurn: async (payload, signal) => {
      calls.turn.push({ payload, signal });
      return turnImpl(payload, signal);
    },
  });
  host.activateInstance();
  host.bindEntry("chat-r8", 1);
  await host.startNewWorkspace({ chatId: "chat-r8", entryGeneration: 1, composerDraft: "初始需求" });
  await host.probeTarget();
  await host.submitTurn({ action: "start", mode: "direct" });
  host.editWorkspace({ type: "body", value: "已手改的正文内容" });

  // viewingOldDraft 时复制按钮必须复制画面展示的旧稿 modelBody 而非手改的 ws.body
  assert.equal(host.editWorkspace({ type: "viewOldDraft" }), true);
  await host.copyBody();
  assert.equal(calls.clipboard.at(-1), "旧稿正文内容");
  assert.equal(host.editWorkspace({ type: "exitOldDraft" }), true);

  // quote-not-found 经 submitTurn 返回 false 并暴露 errorKey
  const okBadQuote = await host.submitTurn({
    action: "correct",
    mode: "smart",
    correction: { replaces: { id: "idea", quote: "完全不存在的词" }, text: "新词" },
  });
  assert.equal(okBadQuote, false);
  assert.equal(host.getSnapshot().errorKey, "ai.draft.error.quoteNotFound");

  // pendingOverwrite 期间：editWorkspace 被阻止、canRetry === false
  turnImpl = async () => ({ kind: "clarify", brief: BRIEF, questions: [{ type: "single", question: "受众？", impact: "语气", options: ["A", "B"] }] });
  assert.equal(await host.submitTurn({ action: "explore", mode: "smart" }), true);
  const qid = host.getSnapshot().workspace.questions[0].id;
  host.editWorkspace({ type: "toggleOption", questionId: qid, option: "A" });
  turnImpl = async () => makeDraftResult("新探索候选稿");
  assert.equal(await host.submitTurn({ action: "answer", mode: "smart" }), true);
  assert.ok(host.getSnapshot().workspace?.pendingOverwrite);
  assert.equal(host.getSnapshot().canRetry, false);
  host.editWorkspace({ type: "body", value: "不应写入的修改" });
  assert.equal(host.getSnapshot().workspace?.body, "已手改的正文内容");
  host.dispose();
});

// ── Ticket 10: 改写保护、起草检查/增强往返与安全交付 ─────────────────────────

function makeComposerEntry(initial = {}) {
  let state = {
    draft: initial.draft ?? "进入时的草稿",
    draftRev: initial.draftRev ?? 1,
    phase: initial.phase ?? "plain",
    occurrences: initial.occurrences ?? [],
    claim: initial.claim,
  };
  const writes = [];
  let submits = 0;
  const entry = {
    readState: () => state,
    actions: {
      setDraft: (text) => {
        writes.push(text);
        if (initial.throwOnWrite) throw new Error("write boom");
        if (initial.onWrite) {
          state = initial.onWrite(state, text);
        } else {
          state = {
            ...state,
            draft: text.replace(/\r\n?/g, "\n"),
            draftRev: (state.draftRev ?? 0) + 1,
            occurrences: [],
            claim: undefined,
          };
        }
      },
      captureInsertion: () => ({ start: 0, end: 0, draftRev: state.draftRev }),
      submit: () => { submits += 1; },
    },
  };
  return {
    entry,
    writes,
    getSubmits: () => submits,
    setState: (patch) => { state = { ...state, ...patch }; },
    getState: () => state,
  };
}

function makeTicket10Harness(overrides = {}) {
  const calls = { target: [], turn: [], check: [], refine: [], search: [], clipboard: [], confirm: [] };
  const host = createDraftWorkspaceHost({
    getDraftTarget: overrides.getDraftTarget ?? (async () => ({ status: "ready", target: TARGET_1 })),
    draftTurn: overrides.draftTurn ?? (async (payload) => {
      calls.turn.push(payload);
      return makeDraftResult("初始正文");
    }),
    draftCheck: overrides.draftCheck ?? (async (payload) => {
      calls.check.push(payload);
      return { findings: [{ quote: "初始", issue: "不够具体", suggestion: "补充交付格式。" }] };
    }),
    draftRefine: overrides.draftRefine ?? (async (payload) => {
      calls.refine.push(payload);
      return {
        title: "模板标题",
        tags: [],
        summary: "模板摘要",
        body: "只读分析 {{log}}，禁止写入。",
        suggestions: ["将汇总写入原库。"],
      };
    }),
    searchDraft: overrides.searchDraft ?? (async (q) => {
      calls.search.push(q);
      return { status: "empty" };
    }),
    saveTemplateDeps: overrides.saveTemplateDeps ?? {
      create: async (input) => ({ prompt: { id: "p1", title: input.title, body: input.body, tags: [], summary: "", contentVersion: "cv1" }, evicted: false }),
      update: async (_id, patch) => ({ id: "p1", body: patch.body, contentVersion: "cv2" }),
      seed: () => {},
      notify: () => {},
      isAlive: () => true,
    },
    confirm: overrides.confirm ?? (async (input) => {
      calls.confirm.push(input);
      return true;
    }),
    writeClipboard: overrides.writeClipboard ?? (async (text) => {
      calls.clipboard.push(text);
    }),
    closeManager: () => {},
    subscribeManagerOpen: () => () => {},
    isManagerOpen: () => false,
    now: overrides.now ?? (() => 0),
    setTimer: (fn) => {
      return () => { void fn; };
    },
  });
  return { host, calls };
}

test("10 改写对照与撤销、放弃改写、重生与失败重试语义分开", async () => {
  let turnImpl = async () => makeDraftResult("第一稿");
  const { host, calls } = makeTicket10Harness({
    draftTurn: async (payload) => {
      calls.turn.push(payload);
      return turnImpl(payload);
    },
  });
  host.activateInstance();
  host.bindEntry("chat-10a", 1);
  await host.startNewWorkspace({ chatId: "chat-10a", entryGeneration: 1, composerDraft: "写报告" });
  await host.probeTarget();
  await host.submitTurn({ action: "start", mode: "direct" });

  // 改写成功 → 有 undo；再手改后请求撤销 → 进入确认，取消不动，确认恢复前稿与未提交反馈
  host.editWorkspace({ type: "feedback", value: "精简为三点" });
  turnImpl = async () => makeDraftResult("第二稿");
  assert.equal(await host.submitTurn({ action: "revise", mode: "smart" }), true);
  assert.ok(host.getSnapshot().workspace?.undo);
  host.editWorkspace({ type: "body", value: "第二稿（已手改）" });

  assert.equal(host.editWorkspace({ type: "requestUndo" }), true);
  assert.equal(host.getSnapshot().workspace?.pendingUndoConfirm, true);
  assert.equal(canSubmitDraftTurn(host.getSnapshot(), { action: "regenerate", mode: "direct" }), false);
  assert.equal(host.editWorkspace({ type: "cancelUndo" }), true);
  assert.equal(host.getSnapshot().workspace?.pendingUndoConfirm, undefined);
  assert.equal(host.getSnapshot().workspace?.body, "第二稿（已手改）");

  assert.equal(host.editWorkspace({ type: "requestUndo" }), true);
  assert.equal(host.editWorkspace({ type: "confirmUndo" }), true);
  assert.equal(host.getSnapshot().workspace?.body, "第一稿");
  assert.equal(host.getSnapshot().workspace?.feedback, "精简为三点");
  assert.equal(host.getSnapshot().workspace?.undo, undefined);

  // 改写触发澄清后放弃改写：恢复原稿与反馈，保留已收紧限制
  host.editWorkspace({ type: "tightenRestriction", text: "禁止写入生产库。" });
  turnImpl = async () => ({ kind: "clarify", brief: BRIEF, questions: [{ type: "single", question: "删哪段？", impact: "范围", options: ["开头", "结尾"] }] });
  assert.equal(await host.submitTurn({ action: "revise", mode: "smart" }), true);
  assert.ok(host.getSnapshot().workspace?.pendingRevision);
  assert.equal(host.editWorkspace({ type: "abandonRevise" }), true);
  assert.equal(host.getSnapshot().workspace?.step, "result");
  assert.equal(host.getSnapshot().workspace?.body, "第一稿");
  assert.equal(host.getSnapshot().workspace?.feedback, "精简为三点");
  assert.ok(host.getSnapshot().workspace?.evidence.some((e) => e.tightenedRestriction && e.status === "active"));

  // 重生失败保留当前稿和既有撤销资格
  turnImpl = async () => makeDraftResult("第三稿");
  assert.equal(await host.submitTurn({ action: "revise", mode: "smart" }), true);
  assert.ok(host.getSnapshot().workspace?.undo);
  turnImpl = async () => { throw new ApiError("timeout", 503, false, "timeout"); };
  assert.equal(await host.submitTurn({ action: "regenerate", mode: "direct" }), false);
  assert.equal(host.getSnapshot().workspace?.body, "第三稿");
  assert.ok(host.getSnapshot().workspace?.undo);
  host.dispose();
});

test("10 起草检查与模板增强往返：同文新稿旧建议失效、带入只预填、模板返回不丢会话、存库禁关", async () => {
  let checkDeferred;
  let saveDeferred;
  let turnImpl = async () => makeDraftResult("初始正文");
  const { host, calls } = makeTicket10Harness({
    draftTurn: async (payload) => {
      calls.turn.push(payload);
      return turnImpl(payload);
    },
    draftCheck: async (payload) => {
      calls.check.push(payload);
      if (checkDeferred) return checkDeferred.promise;
      return { findings: [{ quote: "初始", issue: "不够具体", suggestion: "补充交付格式。" }] };
    },
    saveTemplateDeps: {
      create: async (input) => {
        if (saveDeferred) await saveDeferred.promise;
        return { prompt: { id: "p1", title: input.title, body: input.body, tags: [], summary: "", contentVersion: "cv1" }, evicted: false };
      },
      update: async (_id, patch) => ({ id: "p1", body: patch.body, contentVersion: "cv2" }),
      seed: () => {},
      notify: () => {},
      isAlive: () => true,
    },
  });
  host.activateInstance();
  host.bindEntry("chat-10b", 1);
  await host.startNewWorkspace({ chatId: "chat-10b", entryGeneration: 1, composerDraft: "写方案" });
  await host.probeTarget();
  await host.submitTurn({ action: "start", mode: "direct" });

  // 检查成功进入 report；带入建议只预填反馈并回到 result
  assert.equal(await host.runDraftCheck(), true);
  assert.equal(host.getSnapshot().view.kind, "report");
  assert.ok(host.getSnapshot().workspace.checked);
  const finding = host.getSnapshot().workspace.checked.report.findings[0];
  assert.equal(host.editWorkspace({ type: "applyCheckSuggestion", finding }), true);
  assert.equal(host.getSnapshot().view.kind, "draft");
  assert.equal(host.getSnapshot().workspace.feedback, "补充交付格式。");
  assert.equal(host.getSnapshot().workspace.body, "初始正文");

  // 重生出相同文本但新 generationId → 旧报告可读但不可带入
  turnImpl = async () => makeDraftResult("初始正文");
  await host.submitTurn({ action: "regenerate", mode: "direct" });
  assert.equal(host.openExistingReport(), true);
  assert.equal(host.getSnapshot().view.kind, "report");
  assert.equal(host.editWorkspace({ type: "applyCheckSuggestion", finding }), false);
  host.backToDraft();

  // 进入模板增强并返回不丢起草会话
  assert.equal(await host.runDraftRefine(), true);
  assert.equal(host.getSnapshot().view.kind, "template");
  assert.ok(host.getSnapshot().template);
  host.backToDraft();
  assert.equal(host.getSnapshot().view.kind, "draft");
  assert.equal(host.getSnapshot().workspace.body, "初始正文");

  // 再次进入模板增强并发起存库：saving 阶段 hideWorkspace 被忽略
  assert.equal(await host.runDraftRefine(), true);
  saveDeferred = Promise.withResolvers();
  const saving = host.saveDraftTemplate();
  assert.equal(host.getSnapshot().view.saving, true);
  host.hideWorkspace();
  assert.equal(host.getSnapshot().view.kind, "working");
  saveDeferred.resolve();
  await saving;
  assert.equal(host.getSnapshot().view.kind, "template");
  assert.equal(host.getSnapshot().workspace.body, "初始正文");

  // 取消在途检查回到起草 result，迟到结果不覆盖
  host.backToDraft();
  checkDeferred = Promise.withResolvers();
  const pendingCheck = host.runDraftCheck();
  host.cancelActiveRequest();
  checkDeferred.resolve({ findings: [{ quote: "初始", issue: "迟到问题", suggestion: "不应出现" }] });
  assert.equal(await pendingCheck, false);
  assert.equal(host.getSnapshot().view.kind, "draft");
  assert.notEqual(host.getSnapshot().workspace.checked?.report.findings[0]?.issue, "迟到问题");

  // 检查失败后 retryRoundTripFailure 精确重试检查（不退回模板增强）
  checkDeferred = Promise.withResolvers();
  const failedCheck = host.runDraftCheck();
  checkDeferred.reject(new ApiError(503, "boom", "route"));
  assert.equal(await failedCheck, false);
  assert.equal(host.getSnapshot().view.kind, "error");
  assert.equal(host.getSnapshot().view.failedOperation, "check");
  assert.equal(host.getSnapshot().canRetryRoundTrip, true);
  checkDeferred = undefined;
  assert.equal(await host.retryRoundTripFailure(), true);
  assert.equal(host.getSnapshot().view.kind, "report");
  host.dispose();
});

test("10 安全交付全流程：T4.1 只读拦截、共用进入基线、两次变化、无回执保稿与切聊保留", async () => {
  const cA = makeComposerEntry({ draft: "进入原稿", draftRev: 1 });
  const cB = makeComposerEntry({ draft: "B 原稿", draftRev: 1 });
  let turnImpl = async () => makeDraftResult("只读分析 {{log}}，禁止写入。");
  const { host } = makeTicket10Harness({
    draftTurn: async () => turnImpl(),
  });
  host.activateInstance();
  host.bindEntry("chat-a", 1, cA.entry);
  await host.startNewWorkspace({
    chatId: "chat-a",
    entryGeneration: 1,
    composerDraft: cA.getState().draft,
    composerSnapshot: { chatId: "chat-a", entryGeneration: 1, draft: "进入原稿", draftRev: 1, occurrencesCount: 0, hasClaim: false },
  });
  host.editWorkspace({ type: "idea", value: "只读分析 {{log}}，禁止写入。" });
  await host.probeTarget();
  await host.submitTurn({ action: "start", mode: "direct" });

  // 只读限制下：模板勾选写库建议 → blocked-constraint，setDraft 零调用
  await host.runDraftRefine();
  host.editTemplate({ type: "suggestion", index: 0, checked: true });
  const sugBlocked = host.requestApplyToComposer({
    source: "template",
    text: "只读分析日志，禁止写入。将汇总写入原库。",
    filledVariables: ["log"],
  });
  assert.equal(sugBlocked.kind, "blocked-constraint");
  assert.equal(cA.writes.length, 0);

  // 变量正常填入「索取日志」且 Composer 两次变化 → 两次确认后单次写入（无官方归因回执 → unconfirmed 保稿）
  cA.setState({ draft: "第一次改动", draftRev: 2 });
  const confirm1 = host.requestApplyToComposer({
    source: "template",
    text: "只读分析，先索取日志。禁止写入。",
    filledVariables: ["log"],
  });
  assert.equal(confirm1.kind, "confirm");
  assert.equal(cA.writes.length, 0);

  cA.setState({ draft: "第二次改动", draftRev: 3 });
  const confirm2 = host.confirmComposerApply();
  assert.equal(confirm2.kind, "confirm");
  assert.equal(cA.writes.length, 0);

  const unconfirmed = host.confirmComposerApply();
  assert.equal(unconfirmed.kind, "unconfirmed");
  assert.equal(cA.writes.length, 1);
  assert.equal(cA.getSubmits(), 0);
  assert.ok(host.getChatWorkspace("chat-a"), "rc.5 无归因回执不得自动清稿");

  // 取消确认不写入
  cA.setState({ draft: "取消测试", draftRev: 5 });
  assert.equal(host.requestApplyToComposer({ source: "draft", text: "只读分析 {{log}}，禁止写入。" }).kind, "confirm");
  host.cancelComposerApply();
  assert.equal(host.getSnapshot().composerApply.kind, "idle");
  assert.equal(cA.writes.length, 1);

  // 切聊 B 保留 A 的 unconfirmed 草稿
  host.bindEntry("chat-b", 3, cB.entry);
  await host.startNewWorkspace({
    chatId: "chat-b",
    entryGeneration: 3,
    composerDraft: "B 原稿",
    composerSnapshot: { chatId: "chat-b", entryGeneration: 3, draft: "B 原稿", draftRev: 1, occurrencesCount: 0, hasClaim: false },
  });
  assert.equal(host.getSnapshot().composerApply.kind, "idle");
  assert.ok(host.getChatWorkspace("chat-a"), "切聊 B 不得清 A 草稿");
  assert.ok(host.getChatWorkspace("chat-b"));
  host.dispose();
});

test("10 React ref 写后未同步重渲染返回 unconfirmed 保稿而不误判 rejected；viewingOldDraft 禁检查/增强/应用", async () => {
  const staleRef = { draft: "旧内容", draftRev: 1, phase: "plain", occurrences: [] };
  const writes = [];
  const staleEntry = {
    readState: () => staleRef,
    actions: {
      // 模拟 React ref 在 setDraft 返回瞬间尚未重渲染更新
      setDraft: (text) => { writes.push(text); },
      captureInsertion: () => ({ start: 0, end: 0, draftRev: staleRef.draftRev }),
    },
  };
  const { host } = makeTicket10Harness({
    draftTurn: async () => makeDraftResult("待写入正文"),
  });
  host.activateInstance();
  host.bindEntry("chat-ref", 1, staleEntry);
  await host.startNewWorkspace({
    chatId: "chat-ref",
    entryGeneration: 1,
    composerDraft: "旧内容",
    composerSnapshot: { chatId: "chat-ref", entryGeneration: 1, draft: "旧内容", draftRev: 1, occurrencesCount: 0, hasClaim: false },
  });
  await host.probeTarget();
  await host.submitTurn({ action: "start", mode: "direct" });

  // 回看旧稿期间：禁止发起检查、增强与应用
  assert.equal(host.editWorkspace({ type: "viewOldDraft" }), true);
  assert.equal(await host.runDraftCheck(), false);
  assert.equal(await host.runDraftRefine(), false);
  assert.deepEqual(host.requestApplyToComposer({ source: "draft", text: "待写入正文" }), { kind: "ignored" });
  assert.equal(host.editWorkspace({ type: "exitOldDraft" }), true);

  // 打开填窗后触发 blocked-constraint / confirm / unconfirmed，均自动收起 fillTarget 以展示横幅
  host.setFillTarget("v");
  const outcome = host.requestApplyToComposer({ source: "draft", text: "待写入正文" });
  assert.equal(outcome.kind, "unconfirmed");
  assert.equal(host.getSnapshot().fillTarget, null);
  assert.equal(writes.length, 1);
  assert.ok(host.getChatWorkspace("chat-ref"));

  // 编辑稿件后清理 composerApply 横幅
  host.editWorkspace({ type: "body", value: "重新编辑" });
  assert.equal(host.getSnapshot().composerApply.kind, "idle");
  host.dispose();
});

// ── Ticket 09: 可预览聊天引用、防混入、撤回与重授权 ────────────────────────────

function makeTicket09Harness(sessions, overrides = {}) {
  const listeners = new Map();
  let svcActive = overrides.svcActive ?? true;
  const svcListeners = new Set();
  const calls = { target: [], turn: [], check: [], refine: [], search: [], confirm: [], clipboard: [], closeManager: 0 };
  let managerOpen = false;
  const managerListeners = new Set();
  let fakeService = {
    binding(sessionId) {
      if (overrides.throwOnBinding?.(sessionId)) throw new Error("no permission");
      return {
        target(name) {
          if (name !== "chat") throw new Error("bad target");
          return {
            getSnapshot() {
              if (overrides.throwOnGet?.(sessionId)) throw new Error("get failed");
              return sessions.get(sessionId);
            },
            subscribe(listener) {
              if (overrides.throwOnSubscribe?.(sessionId)) throw new Error("sub failed");
              let set = listeners.get(sessionId);
              if (!set) {
                set = new Set();
                listeners.set(sessionId, set);
              }
              set.add(listener);
              return () => {
                if (!overrides.ignoreUnsubscribe) set.delete(listener);
              };
            },
          };
        },
      };
    },
  };
  const host = createDraftWorkspaceHost({
    getDraftTarget: overrides.getDraftTarget ?? (async (signal) => {
      calls.target.push({ signal });
      return { status: "ready", target: TARGET_1 };
    }),
    draftTurn: overrides.draftTurn ?? (async (payload, signal) => {
      calls.turn.push({ payload, signal });
      return makeDraftResult();
    }),
    draftCheck: overrides.draftCheck ?? (async (payload, signal) => {
      calls.check.push({ payload, signal });
      return { findings: [] };
    }),
    draftRefine: overrides.draftRefine ?? (async (payload, signal) => {
      calls.refine.push({ payload, signal });
      return { title: "标题", tags: [], summary: "摘要", body: payload.body };
    }),
    searchDraft: overrides.searchDraft ?? (async (query, signal) => {
      calls.search.push({ query, signal });
      return { status: "empty" };
    }),
    confirm: overrides.confirm ?? (async (input) => {
      calls.confirm.push(input);
      return true;
    }),
    writeClipboard: async (text) => { calls.clipboard.push(text); },
    closeManager: () => {
      calls.closeManager += 1;
      managerOpen = false;
      for (const l of [...managerListeners]) l(false);
    },
    subscribeManagerOpen: (listener) => {
      managerListeners.add(listener);
      return () => managerListeners.delete(listener);
    },
    isManagerOpen: () => managerOpen,
    getUiConversation: () => (svcActive ? fakeService : null),
    subscribeUiConversation: (fn) => {
      svcListeners.add(fn);
      return () => svcListeners.delete(fn);
    },
  });
  return {
    host,
    calls,
    emitChat(sessionId) {
      for (const fn of [...(listeners.get(sessionId) ?? [])]) fn();
    },
    setServiceActive(active) {
      svcActive = active;
      for (const fn of [...svcListeners]) fn();
    },
    setServiceActiveSilently(active) {
      svcActive = active;
    },
    replaceServiceSilently(nextService) {
      fakeService = nextService;
      svcActive = true;
    },
  };
}

test("09 默认关闭、预览未确认、取消、排除单条、超限不截断、未就绪禁确认及载荷 1:1 一致", async () => {
  const overLimit = "X".repeat(4005);
  const sessions = new Map([
    ["chat-a", {
      legacy: {
        nodes: [
          { kind: "user", seq: 1, content: [{ type: "text", text: "KEEP_U1" }] },
          { kind: "assistant", seq: 2, blocks: [{ kind: "reasoning", text: "HIDDEN_R" }, { kind: "text", text: "DROP_A1" }] },
          { kind: "user", seq: 3, content: [{ type: "text", text: overLimit }] },
        ],
      },
    }],
  ]);
  let targetReady = false;
  const { host, calls } = makeTicket09Harness(sessions, {
    getDraftTarget: async () => (targetReady ? { status: "ready", target: TARGET_1 } : { status: "not-configured" }),
  });
  host.activateInstance();
  host.bindEntry("chat-a", 1);
  await host.startNewWorkspace({ chatId: "chat-a", entryGeneration: 1, composerDraft: "总结重点" });
  assert.equal(host.getSnapshot().chatPreview.kind, "closed");
  assert.equal(host.getSnapshot().workspace.auth.chatFragments.length, 0);

  // 打开预览：未确认前不授权、不发请求；超限项默认不选且禁选，保留原文长度
  const preview = host.openChatPreview();
  assert.equal(preview.kind, "ready");
  assert.equal(preview.items.length, 3);
  assert.equal(preview.items[2].exceedsLimit, true);
  assert.equal(preview.items[2].text.length, 4005);
  assert.equal(preview.selectedIds.length, 2);
  assert.equal(host.toggleChatPreviewItem(preview.items[2].fragmentId), false);
  assert.equal(host.getSnapshot().workspace.auth.chatFragments.length, 0);

  // 接收方未就绪时禁止确认
  assert.deepEqual(host.confirmChatPreview(), { ok: false, code: "not-configured" });
  assert.equal(host.getSnapshot().workspace.auth.chatFragments.length, 0);

  // 取消预览不泄露
  host.cancelChatPreview();
  assert.equal(host.getSnapshot().chatPreview.kind, "closed");
  assert.equal(host.getSnapshot().workspace.auth.chatFragments.length, 0);

  // 就绪后重新预览、排除 assistant 条目并确认
  targetReady = true;
  await host.probeTarget();
  const preview2 = host.openChatPreview();
  assert.equal(host.toggleChatPreviewItem(preview2.items[1].fragmentId), true);
  assert.deepEqual(host.confirmChatPreview(), { ok: true });
  assert.equal(host.getSnapshot().chatPreview.kind, "closed");
  assert.deepEqual(
    host.getSnapshot().workspace.auth.chatFragments.map((f) => [f.role, f.text]),
    [["user", "KEEP_U1"]],
  );

  // 实际发送载荷 1:1 吻合预览选区，不含 DROP_A1 / HIDDEN_R / overLimit
  await host.submitTurn({ action: "start", mode: "direct" });
  assert.equal(calls.turn.length, 1);
  const sentChat = calls.turn[0].payload.input.chat;
  assert.deepEqual(sentChat.map((c) => [c.role, c.text]), [["user", "KEEP_U1"]]);
  const serialized = JSON.stringify(calls.turn[0].payload);
  assert.equal(serialized.includes("DROP_A1"), false);
  assert.equal(serialized.includes("HIDDEN_R"), false);
  assert.equal(serialized.includes(overLimit), false);

  // 独立关键词搜索只发 query
  host.editWorkspace({ type: "query", value: "independent keyword" });
  await host.searchSources();
  assert.deepEqual(calls.search.map((c) => c.query), ["independent keyword"]);
  host.dispose();
});

test("09 新增消息不自动混入预览或已授权片段；刷新重捕后取消不泄露；服务消失与 A→B 隔离", async () => {
  const sessions = new Map([
    ["chat-a", { legacy: { nodes: [{ kind: "user", seq: 1, content: [{ type: "text", text: "MSG_A1" }] }] } }],
    ["chat-b", { legacy: { nodes: [{ kind: "user", seq: 1, content: [{ type: "text", text: "MSG_B1" }] }] } }],
  ]);
  const { host, calls, emitChat, setServiceActive } = makeTicket09Harness(sessions, { ignoreUnsubscribe: true });
  host.activateInstance();
  host.bindEntry("chat-a", 1);
  await host.startNewWorkspace({ chatId: "chat-a", entryGeneration: 1, composerDraft: "整理" });
  await host.probeTarget();

  // 打开预览后新增消息：不自动混入 items 或 selectedIds，仅提示 hasNewerMessages
  const p1 = host.openChatPreview();
  assert.equal(p1.hasNewerMessages, false);
  sessions.set("chat-a", {
    legacy: {
      nodes: [
        { kind: "user", seq: 1, content: [{ type: "text", text: "MSG_A1" }] },
        { kind: "user", seq: 2, content: [{ type: "text", text: "NEW_MSG_LATE" }] },
      ],
    },
  });
  emitChat("chat-a");
  const afterNew = host.getSnapshot().chatPreview;
  assert.equal(afterNew.kind, "ready");
  assert.equal(afterNew.hasNewerMessages, true);
  assert.equal(afterNew.items.length, 1);
  assert.equal(afterNew.items[0].text, "MSG_A1");

  // 确认仅包含 MSG_A1
  assert.deepEqual(host.confirmChatPreview(), { ok: true });
  assert.deepEqual(host.getSnapshot().workspace.auth.chatFragments.map((f) => f.text), ["MSG_A1"]);

  // 刷新选择看到新消息，但取消刷新不改变原授权
  const refreshed = host.openChatPreview();
  assert.equal(refreshed.kind, "ready");
  assert.equal(refreshed.items.length, 2);
  host.cancelChatPreview();
  assert.deepEqual(host.getSnapshot().workspace.auth.chatFragments.map((f) => f.text), ["MSG_A1"]);

  // 切到 B 后，A 的迟到通知不得影响 B；服务消失立即呈 unavailable
  host.bindEntry("chat-b", 2);
  assert.equal(host.getSnapshot().chatPreview.kind, "closed");
  await host.startNewWorkspace({ chatId: "chat-b", entryGeneration: 2, composerDraft: "B 整理" });
  const pB = host.openChatPreview();
  assert.deepEqual(pB.items.map((i) => i.text), ["MSG_B1"]);
  emitChat("chat-a");
  assert.deepEqual(host.getSnapshot().chatPreview.items.map((i) => i.text), ["MSG_B1"]);
  setServiceActive(false);
  assert.deepEqual(host.getSnapshot().chatPreview, { kind: "unavailable", reason: "no-service" });
  assert.equal(calls.turn.length, 0);
  host.dispose();
});

test("09 在途撤回先升 authVersion 再 abort；撤回后拒绝重授权零发送、确认重授权仅发可见正文不复活旧引用", async () => {
  const sessions = new Map([
    ["chat-a", { legacy: { nodes: [{ kind: "user", seq: 1, content: [{ type: "text", text: "SENSITIVE_CHAT" }] }] } }],
  ]);
  let resolveTurn;
  let capturedSignal;
  const { host, calls } = makeTicket09Harness(sessions, {
    draftTurn: async (payload, signal) => {
      calls.turn.push({ payload, signal });
      capturedSignal = signal;
      if (resolveTurn) {
        return new Promise((resolve) => { resolveTurn = resolve; });
      }
      return {
        kind: "draft",
        brief: {
          goal: "总结",
          stage: "execute",
          deliverable: "提示词",
          items: [{ kind: "quote", quote: "SENSITIVE_CHAT", text: "引用", sourceIds: [payload.input.chat[0].id] }],
        },
        body: "派生初稿正文",
        assumptions: [],
      };
    },
  });
  host.activateInstance();
  host.bindEntry("chat-a", 1);
  await host.startNewWorkspace({ chatId: "chat-a", entryGeneration: 1, composerDraft: "根据对话起草" });
  await host.probeTarget();
  host.openChatPreview();
  assert.deepEqual(host.confirmChatPreview(), { ok: true });

  // 第一次生成带派生标记的稿件
  assert.equal(await host.submitTurn({ action: "start", mode: "direct" }), true);
  assert.equal(host.getSnapshot().workspace.body, "派生初稿正文");

  // 发起在途改写后立即撤回引用 → 先升 authVersion 再 abort，迟到响应不得落盘
  host.editWorkspace({ type: "feedback", value: "精简一下" });
  const versionBeforeRevoke = host.getSnapshot().workspace.auth.version;
  resolveTurn = () => {};
  const inFlight = host.submitTurn({ action: "revise", mode: "smart" });
  assert.equal(host.revokeChatReferences(), true);
  assert.ok(host.getSnapshot().workspace.auth.version > versionBeforeRevoke);
  assert.equal(capturedSignal.aborted, true);
  assert.equal(host.getSnapshot().chatRevokedNotice, true);
  assert.equal(host.getSnapshot().workspace.auth.chatFragments.length, 0);
  assert.equal(host.getSnapshot().reauthReview.kind, "pending");
  resolveTurn(makeDraftResult("迟到脏稿"));
  resolveTurn = undefined;
  assert.equal(await inFlight, false);
  assert.equal(host.getSnapshot().workspace.body, "派生初稿正文");

  // 拒绝重授权 → 零发送，手改稿保留
  host.editWorkspace({ type: "body", value: "手改后的可见文本" });
  host.cancelBodyReauthorization();
  assert.equal(host.getSnapshot().reauthReview.kind, "idle");
  assert.equal(host.getSnapshot().workspace.body, "手改后的可见文本");

  // 未重授权时 check / refine / regenerate / retry 全部拦截零发送并打开重授权复核
  const turnsBefore = calls.turn.length;
  assert.equal(await host.runDraftCheck(), false);
  assert.equal(calls.check.length, 0);
  assert.equal(host.getSnapshot().reauthReview.kind, "pending");
  host.cancelBodyReauthorization();
  assert.equal(await host.runDraftRefine(), false);
  assert.equal(calls.refine.length, 0);
  assert.equal(host.getSnapshot().reauthReview.kind, "pending");
  host.cancelBodyReauthorization();
  assert.equal(await host.retryLastTurn(), false);
  assert.equal(calls.turn.length, turnsBefore);

  // 确认仅授权当前可见文本并继续增强 → 仅发手改稿，绝不附带旧 chatFragments
  assert.equal(await host.runDraftRefine(), false);
  assert.equal(await host.confirmBodyReauthorization({ executePending: true }), true);
  assert.equal(calls.refine.length, 1);
  assert.equal(calls.refine[0].payload.body, "手改后的可见文本");
  assert.equal(host.getSnapshot().workspace.auth.chatFragments.length, 0);
  assert.equal(JSON.stringify(calls.refine[0].payload).includes("SENSITIVE_CHAT"), false);
  host.dispose();
});

test("09 单条移除、切聊后旧预览失效及模型建议不进入 confirmed 列表", async () => {
  const { projectBriefSummary } = await import("../src/client/utils/draft-view.ts");
  const sessions = new Map([
    ["chat-a", {
      legacy: {
        nodes: [
          { kind: "user", seq: 1, content: [{ type: "text", text: "USER_KEEP" }] },
          { kind: "assistant", seq: 2, blocks: [{ kind: "text", text: "ASST_DROP_SUGGESTION" }] },
        ],
      },
    }],
  ]);
  const { host } = makeTicket09Harness(sessions, {
    draftTurn: async (payload) => ({
      kind: "draft",
      brief: {
        goal: "总结",
        stage: "execute",
        deliverable: "提示词",
        items: [{ kind: "suggestion", text: "ASST_DROP_SUGGESTION", sourceIds: [payload.input.chat[1].id] }],
      },
      body: "正文",
      assumptions: [],
    }),
  });
  host.activateInstance();
  host.bindEntry("chat-a", 1);
  await host.startNewWorkspace({ chatId: "chat-a", entryGeneration: 1, composerDraft: "总结" });
  await host.probeTarget();
  host.openChatPreview();
  assert.deepEqual(host.confirmChatPreview(), { ok: true });
  assert.equal(await host.submitTurn({ action: "start", mode: "direct" }), true);

  // 已引用对话与模型建议均不得出现在 confirmed 中
  const summary = projectBriefSummary(host.getSnapshot().workspace);
  assert.equal(summary.confirmed.length, 0);

  // 单条排除 assistant 片段后，仅保留 user 片段
  const asstId = host.getSnapshot().workspace.auth.chatFragments[1].id;
  assert.equal(host.revokeChatReferences([asstId]), true);
  assert.deepEqual(host.getSnapshot().workspace.auth.chatFragments.map((f) => f.text), ["USER_KEEP"]);
  // 撤回后旧摘要已失效，且提示需要重授权
  assert.equal(host.getSnapshot().reauthReview.kind, "pending");
  assert.equal(host.getSnapshot().workspace.briefTainted, true);
  host.dispose();
});

test("09 评审回归：预览期切换 receiver/重挂关闭预览并报错；重新确认不吞 reauthReview；check 在途撤回释放等待态", async () => {
  const sessions = new Map([
    ["chat-a", {
      legacy: {
        nodes: [{ kind: "user", seq: 1, content: [{ type: "text", text: "CTX_R" }] }],
      },
    }],
  ]);
  let probeTargetVal = TARGET_1;
  let resolveCheck;
  let checkSignal;
  const { host } = makeTicket09Harness(sessions, {
    getDraftTarget: async () => ({ status: "ready", target: probeTargetVal }),
    draftTurn: async (payload) => ({
      kind: "draft",
      brief: {
        goal: "总结",
        stage: "execute",
        deliverable: "提示词",
        items: [{ kind: "quote", quote: "CTX_R", text: "引用", sourceIds: payload.input.chat ? [payload.input.chat[0].id] : ["idea"] }],
      },
      body: "派生稿",
      assumptions: [],
    }),
    draftCheck: async (_payload, signal) => {
      checkSignal = signal;
      return new Promise((resolve) => { resolveCheck = resolve; });
    },
  });
  host.activateInstance();
  host.bindEntry("chat-a", 1);
  await host.startNewWorkspace({ chatId: "chat-a", entryGeneration: 1, composerDraft: "总结" });
  await host.probeTarget();

  // 1) 预览期切换 receiver（同名不同 bindingVersion）→ 预览自动关闭，confirmChatPreview 拒绝且报错可见
  const p1 = host.openChatPreview();
  assert.equal(p1.kind, "ready");
  assert.deepEqual(p1.target, TARGET_1);
  probeTargetVal = TARGET_2;
  await host.probeTarget();
  assert.equal(host.getSnapshot().chatPreview.kind, "closed");
  assert.deepEqual(host.confirmChatPreview(), { ok: false, code: "invalid-input" });

  // 2) 同聊天重挂关闭旧预览
  assert.equal(host.openChatPreview().kind, "ready");
  host.bindEntry("chat-a", 2);
  assert.equal(host.getSnapshot().chatPreview.kind, "closed");

  // 3) 授权并生成派生稿 → check 在途撤回：先升 authVersion、abort check、清理 panel.request
  host.openChatPreview();
  assert.deepEqual(host.confirmChatPreview(), { ok: true });
  assert.equal(await host.submitTurn({ action: "start", mode: "direct" }), true);
  const verBefore = host.getSnapshot().workspace.auth.version;
  const inFlightCheck = host.runDraftCheck();
  assert.equal(host.getSnapshot().view.kind, "working");
  assert.equal(host.getSnapshot().view.busyKey, "ai.checking");
  assert.equal(host.revokeChatReferences(), true);
  assert.ok(host.getSnapshot().workspace.auth.version > verBefore);
  assert.equal(checkSignal.aborted, true);
  assert.equal(host.getSnapshot().view.kind, "draft");
  assert.equal(host.getSnapshot().view.waiting, false);
  assert.equal(host.getSnapshot().view.failedOperation, null);
  assert.equal(host.getSnapshot().canRetryRoundTrip, false);
  assert.equal(host.getSnapshot().reauthReview.kind, "pending");
  resolveCheck({ findings: [] });
  assert.equal(await inFlightCheck, false);

  // 4) 仍需重授权时重新确认新聊天片段，不得静默关闭 reauthReview
  host.openChatPreview();
  assert.deepEqual(host.confirmChatPreview(), { ok: true });
  assert.equal(host.getSnapshot().reauthReview.kind, "pending");
  host.dispose();
});

test("09 评审回归：revokeDraftAuthorization 当 undo.previousBriefSourceIds 命中被移除片段时同时失效 previousResult.basisValid", async () => {
  const {
    createDraftWorkspace, authorizeChatFragments, prepareDraftTurn, commitDraftTurn,
    editDraftWorkspace, revokeDraftAuthorization,
  } = await import("../src/client/utils/draft-session.ts");
  let ws = createDraftWorkspace({ instanceId: "i1", chatId: "c1", entryGeneration: 1 }, "写报告", { target: TARGET_1 });
  const briefWithChat = {
    goal: "总结",
    stage: "execute",
    deliverable: "报告",
    items: [{ kind: "quote", quote: "SECRET_U", text: "引用", sourceIds: ["chat-u1"] }],
  };
  ws = authorizeChatFragments(ws, {
    scope: ws.scope,
    snapshotId: "snap-u1",
    target: TARGET_1,
    fragments: [{ id: "chat-u1", role: "user", text: "SECRET_U" }],
  }).session;
  const p1 = prepareDraftTurn(ws, { action: "start", mode: "direct" });
  ws = commitDraftTurn(p1.session, p1.guard, { kind: "draft", brief: briefWithChat, body: "v1", assumptions: [] }).session;
  ws = editDraftWorkspace(ws, { type: "feedback", value: "精简" });
  const p2 = prepareDraftTurn(ws, { action: "revise", mode: "direct" });
  ws = commitDraftTurn(p2.session, p2.guard, { kind: "draft", brief: { goal: "精简", stage: "execute", deliverable: "报告", items: [] }, body: "v2", assumptions: [] }).session;
  // 模拟 previousResult 本身无 taintedSourceIds 但 previousBriefSourceIds 引用了 chat-u1
  ws = {
    ...ws,
    undo: { ...ws.undo, previousResult: { ...ws.undo.previousResult, taintedSourceIds: [] } },
  };
  const revoked = revokeDraftAuthorization(ws, { removeSourceIds: ["chat-u1"] }).session;
  assert.equal(revoked.undo.previousResult.basisValid, false);
});

test("09 预览恢复回归：晚注入或首次 binding 瞬态失败后点击预览/刷新可恢复；归属不匹配或服务卸载不误恢复", async () => {
  const sessions = new Map([
    ["chat-a", { legacy: { nodes: [{ kind: "user", seq: 1, content: [{ type: "text", text: "RECOVERED_MSG" }] }] } }],
    ["chat-b", { legacy: { nodes: [{ kind: "user", seq: 1, content: [{ type: "text", text: "OTHER_CHAT_MSG" }] }] } }],
  ]);

  // 1) 服务晚注入（未发 subscribeUiConversation 通知）：首次预览不可用，服务出现后点击预览/刷新可恢复
  const lateSvc = makeTicket09Harness(sessions, { svcActive: false });
  lateSvc.host.activateInstance();
  lateSvc.host.bindEntry("chat-a", 1);
  await lateSvc.host.startNewWorkspace({ chatId: "chat-a", entryGeneration: 1, composerDraft: "总结" });
  assert.deepEqual(lateSvc.host.openChatPreview(), { kind: "unavailable", reason: "no-service" });
  lateSvc.setServiceActiveSilently(true);
  const recoveredLate = lateSvc.host.openChatPreview();
  assert.equal(recoveredLate.kind, "ready");
  assert.deepEqual(recoveredLate.items.map((i) => i.text), ["RECOVERED_MSG"]);
  // 服务再次卸载后不得误恢复或保留旧快照
  lateSvc.setServiceActive(false);
  assert.deepEqual(lateSvc.host.openChatPreview(), { kind: "unavailable", reason: "no-service" });
  lateSvc.host.dispose();

  // 2) 首次 binding() 瞬态抛错，恢复后点击预览/刷新可重试成功
  let shouldThrow = true;
  const transient = makeTicket09Harness(sessions, {
    throwOnBinding: () => shouldThrow,
  });
  transient.host.activateInstance();
  transient.host.bindEntry("chat-a", 1);
  await transient.host.startNewWorkspace({ chatId: "chat-a", entryGeneration: 1, composerDraft: "总结" });
  assert.deepEqual(transient.host.openChatPreview(), { kind: "unavailable", reason: "binding-error" });
  shouldThrow = false;
  const recoveredTransient = transient.host.openChatPreview();
  assert.equal(recoveredTransient.kind, "ready");
  assert.deepEqual(recoveredTransient.items.map((i) => i.text), ["RECOVERED_MSG"]);
  transient.host.dispose();

  // 3) 负样本：ws.scope.chatId !== boundChatId 时，不得因瞬态重绑逻辑跨会话恢复
  const mismatch = makeTicket09Harness(sessions);
  mismatch.host.activateInstance();
  mismatch.host.bindEntry("chat-b", 1);
  await mismatch.host.startNewWorkspace({ chatId: "chat-a", entryGeneration: 1, composerDraft: "A" });
  mismatch.replaceServiceSilently({
    binding(id) {
      return {
        target() {
          return {
            getSnapshot: () => sessions.get(id),
            subscribe: () => () => {},
          };
        },
      };
    },
  });
  assert.deepEqual(mismatch.host.openChatPreview(), { kind: "unavailable", reason: "ownership-mismatch" });
  assert.deepEqual(mismatch.host.openChatPreview(), { kind: "unavailable", reason: "ownership-mismatch" });
  mismatch.host.dispose();
});

test("审查回归 P2-3：probeTarget 非就绪/失败清空过期 reauthReview；saving 期切聊立即隐藏且落定不复活旧浮层", async () => {
  let targetOutcome = { kind: "ready" };
  let saveDeferred;
  const host = createDraftWorkspaceHost({
    getDraftTarget: async () => {
      if (targetOutcome.kind === "throw") throw new Error("network down");
      if (targetOutcome.kind === "not-configured") return { status: "not-configured" };
      if (targetOutcome.kind === "unavailable") return { status: "unavailable", reason: "route" };
      return { status: "ready", target: TARGET_1 };
    },
    draftTurn: async () => makeDraftResult("草稿正文"),
    draftRefine: async () => ({ title: "T", tags: ["tag"], summary: "S", body: "T body", suggestions: [] }),
    searchDraft: async () => ({ status: "empty" }),
    saveTemplateDeps: {
      create: () => saveDeferred.promise,
      update: async () => { throw new Error("unused"); },
      seed: async () => {},
      notify: () => {},
    },
    confirm: async () => true,
    writeClipboard: async () => {},
    closeManager: () => {},
    subscribeManagerOpen: () => () => {},
    isManagerOpen: () => false,
  });

  host.activateInstance();
  host.bindEntry("chat-a", 1, {
    readState: () => ({ draft: "", draftRev: 1, phase: "idle" }),
    actions: { setDraft: () => {} },
  });
  await host.startNewWorkspace({ chatId: "chat-a", entryGeneration: 1, composerDraft: "需求" });
  await host.probeTarget();
  await host.submitTurn({ action: "start", mode: "direct" });

  // not-configured / unavailable / error 均应清理 pending reauthReview
  for (const outcome of ["not-configured", "unavailable", "throw"]) {
    host.openReauthReview({ kind: "check" });
    assert.equal(host.getSnapshot().reauthReview.kind, "pending");
    targetOutcome = { kind: outcome };
    await host.probeTarget();
    assert.deepEqual(host.getSnapshot().reauthReview, { kind: "idle" }, outcome);
  }

  // saving 期间切换到聊天 B：立即隐藏旧浮层，后台存库完成后不复活到聊天 B
  targetOutcome = { kind: "ready" };
  await host.probeTarget();
  assert.equal(await host.runDraftRefine(), true);
  saveDeferred = Promise.withResolvers();
  const savePromise = host.saveDraftTemplate();
  assert.equal(host.getSnapshot().view.saving, true);

  host.bindEntry("chat-b", 2, {
    readState: () => ({ draft: "B", draftRev: 1, phase: "idle" }),
    actions: { setDraft: () => {} },
  });
  assert.equal(host.getSnapshot().view.kind, "closed");

  saveDeferred.resolve({ kind: "cancelled" });
  await savePromise;
  assert.equal(host.getSnapshot().view.kind, "closed");

  host.dispose();
});

test("D72 commitSession 统一同步：body 编辑自动对齐 reauthReview、undo 恢复旧 warnings、viewOldDraft/confirmOverwrite 清理 composerApply", async () => {
  const warnV1 = [{ code: "material-self-claimed-confirmation", sourceId: "r1" }];
  const warnV2 = [{ code: "unverified-inference-upgrade", sourceId: "r2" }];
  let turnIndex = 0;
  const composer = makeComposerEntry({ draft: "已有草稿", draftRev: 2 });
  const sessions = new Map([
    ["chat-a", { legacy: { nodes: [{ kind: "user", seq: 1, content: [{ type: "text", text: "秘密上下文" }] }] } }],
  ]);
  const { host } = makeTicket09Harness(sessions, {
    draftTurn: async () => {
      turnIndex += 1;
      if (turnIndex === 1) return makeDraftResult("V1", { warnings: warnV1 });
      if (turnIndex === 2) return makeDraftResult("V2", { warnings: warnV2 });
      return makeDraftResult("V3");
    },
  });
  host.activateInstance();
  host.bindEntry("chat-a", 1, composer.entry);
  await host.startNewWorkspace({
    chatId: "chat-a",
    entryGeneration: 1,
    composerDraft: "写方案",
    composerSnapshot: { chatId: "chat-a", entryGeneration: 1, draft: "写方案", draftRev: 1, occurrencesCount: 0, hasClaim: false },
  });
  await host.probeTarget();
  host.openChatPreview();
  assert.deepEqual(host.confirmChatPreview(), { ok: true });
  assert.equal(await host.submitTurn({ action: "start", mode: "direct" }), true);
  assert.deepEqual(host.getSnapshot().workspace?.result?.warnings, warnV1);

  // 改写产出 V2（warnV2），撤销回 V1 后恢复 warnV1
  host.editWorkspace({ type: "feedback", value: "改成 V2" });
  assert.equal(await host.submitTurn({ action: "revise", mode: "direct" }), true);
  assert.deepEqual(host.getSnapshot().workspace?.result?.warnings, warnV2);
  assert.equal(host.editWorkspace({ type: "requestUndo" }), true);
  assert.deepEqual(host.getSnapshot().workspace?.result?.warnings, warnV1);

  // 撤回引用并重授权 V1 正文；再次修改正文自动拉起 reauthReview，改回原正文自动归 idle
  assert.equal(host.revokeChatReferences(), true);
  assert.equal(host.getSnapshot().reauthReview.kind, "pending");
  assert.equal(await host.confirmBodyReauthorization(), true);
  assert.equal(host.getSnapshot().reauthReview.kind, "idle");
  host.editWorkspace({ type: "body", value: "V1 已修改" });
  assert.equal(host.getSnapshot().reauthReview.kind, "pending");
  host.editWorkspace({ type: "body", value: "V1" });
  assert.equal(host.getSnapshot().reauthReview.kind, "idle");

  // viewOldDraft 重置挂起的 composerApply confirm 横幅
  const applyRes = host.requestApplyToComposer({ source: "draft", text: "V1" });
  assert.equal(applyRes.kind, "confirm");
  assert.equal(host.getSnapshot().composerApply.kind, "confirm");
  assert.equal(host.editWorkspace({ type: "viewOldDraft" }), true);
  assert.equal(host.getSnapshot().composerApply.kind, "idle");

  host.dispose();
});

test("缺陷 A 回归：regenerate 清理旧稿 composerApply、提交超预算不卡死 inFlight、target-stale 同步撤回态", async () => {
  let turnBehavior = () => makeDraftResult("V1");
  const composer = makeComposerEntry({ draft: "原草稿", draftRev: 2 });
  const sessions = new Map([
    ["chat-a", { legacy: { nodes: [{ kind: "user", seq: 1, content: [{ type: "text", text: "聊天片段" }] }] } }],
  ]);
  const { host } = makeTicket09Harness(sessions, {
    draftTurn: async () => turnBehavior(),
  });
  host.activateInstance();
  host.bindEntry("chat-a", 1, composer.entry);
  await host.startNewWorkspace({
    chatId: "chat-a",
    entryGeneration: 1,
    composerDraft: "需求",
    composerSnapshot: { chatId: "chat-a", entryGeneration: 1, draft: "需求", draftRev: 1, occurrencesCount: 0, hasClaim: false },
  });
  await host.probeTarget();
  assert.equal(await host.submitTurn({ action: "start", mode: "direct" }), true);

  // V1 挂起确认横幅后发起 regenerate 生成 V2，必须清理确认且禁止写入 V1
  assert.equal(host.requestApplyToComposer({ source: "draft", text: "V1" }).kind, "confirm");
  assert.equal(host.getSnapshot().composerApply.kind, "confirm");
  turnBehavior = () => makeDraftResult("V2");
  assert.equal(await host.submitTurn({ action: "regenerate", mode: "direct" }), true);
  assert.equal(host.getSnapshot().workspace?.body, "V2");
  assert.equal(host.getSnapshot().composerApply.kind, "idle");
  assert.deepEqual(host.confirmComposerApply(), { kind: "ignored" });

  // 含聊天引用时收到 409 target-stale：同步 chatRevokedNotice、reauthReview 与 composerApply
  host.openChatPreview();
  assert.deepEqual(host.confirmChatPreview(), { ok: true });
  turnBehavior = () => makeDraftResult("带引用稿");
  assert.equal(await host.submitTurn({ action: "regenerate", mode: "direct" }), true);
  assert.equal(host.requestApplyToComposer({ source: "draft", text: "带引用稿" }).kind, "confirm");
  turnBehavior = () => { throw new ApiError("stale", 409, false, "target-stale"); };
  assert.equal(await host.submitTurn({ action: "regenerate", mode: "direct" }), false);
  assert.equal(host.getSnapshot().chatRevokedNotice, true);
  assert.equal(host.getSnapshot().reauthReview.kind, "idle");
  assert.equal(host.getSnapshot().composerApply.kind, "idle");

  // 提交结果超 20 MiB 预算：返回 false、展示预算错误、清除 inFlight 不卡死后续编辑
  host.bindEntry("chat-budget", 2, makeComposerEntry({ draft: "原草稿", draftRev: 2 }).entry);
  await host.startNewWorkspace({
    chatId: "chat-budget",
    entryGeneration: 2,
    composerDraft: "需求",
    composerSnapshot: { chatId: "chat-budget", entryGeneration: 2, draft: "需求", draftRev: 1, occurrencesCount: 0, hasClaim: false },
  });
  await host.probeTarget();
  turnBehavior = () => makeDraftResult("x".repeat(21 * 1024 * 1024));
  assert.equal(await host.submitTurn({ action: "start", mode: "direct" }), false);
  assert.equal(host.getSnapshot().errorKey, "ai.draft.pageBudgetExceeded");
  assert.equal(host.getSnapshot().workspace?.inFlight, undefined);
  assert.equal(host.editWorkspace({ type: "idea", value: "仍可编辑" }), true);

  host.dispose();
});

test("缺陷 B 回归：report/error 遇到 reauth-required 切回草稿页，check 超预算不卡在 checking", async () => {
  let targetVersion = "v1";
  let checkImpl = async () => ({ findings: [] });
  let refineImpl = async () => { throw new ApiError("timeout", 503, false, "timeout"); };
  const sessions = new Map([
    ["chat-a", { legacy: { nodes: [{ kind: "user", seq: 1, content: [{ type: "text", text: "敏感消息" }] }] } }],
  ]);
  const { host } = makeTicket09Harness(sessions, {
    getDraftTarget: async () => ({
      status: "ready",
      target: { provider: "demo", model: "chat", bindingVersion: targetVersion },
    }),
    draftTurn: async () => makeDraftResult("正文"),
    draftCheck: async (payload, signal) => checkImpl(payload, signal),
    draftRefine: async (payload, signal) => refineImpl(payload, signal),
  });
  host.activateInstance();
  host.bindEntry("chat-a", 1, makeComposerEntry().entry);
  await host.startNewWorkspace({ chatId: "chat-a", entryGeneration: 1, composerDraft: "需求" });
  await host.probeTarget();
  host.openChatPreview();
  assert.deepEqual(host.confirmChatPreview(), { ok: true });
  assert.equal(await host.submitTurn({ action: "start", mode: "direct" }), true);

  // report 视图下切目标触发撤回，再点检查必须切回 draft 并显示 reauthReview
  assert.equal(await host.runDraftCheck(), true);
  assert.equal(host.getSnapshot().view.kind, "report");
  targetVersion = "v2";
  await host.probeTarget();
  assert.equal(await host.runDraftCheck(), false);
  assert.equal(host.getSnapshot().view.kind, "draft");
  assert.equal(host.getSnapshot().reauthReview.kind, "pending");

  // error 视图（failedOperation = "template"）下切目标后重试，必须切回 draft 并显示 reauthReview
  assert.equal(await host.confirmBodyReauthorization(), true);
  assert.equal(await host.runDraftRefine(), false);
  assert.equal(host.getSnapshot().view.kind, "error");
  assert.equal(host.getSnapshot().view.failedOperation, "template");
  targetVersion = "v3";
  await host.probeTarget();
  assert.equal(await host.retryRoundTripFailure(), false);
  assert.equal(host.getSnapshot().view.kind, "draft");
  assert.equal(host.getSnapshot().reauthReview.kind, "pending");

  // runDraftCheck 在有效依据（basisValid=true）下返回超大报告触发 20 MiB 预算失败：不得卡在 checking/waiting
  host.bindEntry("chat-clean", 2, makeComposerEntry().entry);
  await host.startNewWorkspace({ chatId: "chat-clean", entryGeneration: 2, composerDraft: "需求" });
  await host.probeTarget();
  assert.equal(await host.submitTurn({ action: "start", mode: "direct" }), true);
  checkImpl = async () => ({
    findings: [{ quote: "正文", issue: "x".repeat(21 * 1024 * 1024), suggestion: "修" }],
  });
  assert.equal(await host.runDraftCheck(), false);
  assert.equal(host.getSnapshot().view.kind, "draft");
  assert.equal(host.getSnapshot().view.waiting, false);
  assert.equal(host.getSnapshot().errorKey, "ai.draft.pageBudgetExceeded");

  host.dispose();
});

test("缺陷 D 回归：saving 期间切到新聊天发请求不卡死 activeRequest/inFlight", async () => {
  const saveDeferred = Promise.withResolvers();
  const host = createDraftWorkspaceHost({
    getDraftTarget: async () => ({
      status: "ready",
      target: { provider: "demo", model: "chat", bindingVersion: "v1" },
    }),
    draftTurn: async () => makeDraftResult("草稿正文"),
    draftRefine: async () => ({ title: "T", tags: ["tag"], summary: "S", body: "T body", suggestions: [] }),
    searchDraft: async () => ({ status: "empty" }),
    saveTemplateDeps: {
      create: () => saveDeferred.promise,
      update: async () => { throw new Error("unused"); },
      seed: async () => {},
      notify: () => {},
    },
    confirm: async () => true,
    writeClipboard: async () => {},
    closeManager: () => {},
    subscribeManagerOpen: () => () => {},
    isManagerOpen: () => false,
  });

  host.activateInstance();
  host.bindEntry("chat-a", 1, makeComposerEntry().entry);
  await host.startNewWorkspace({ chatId: "chat-a", entryGeneration: 1, composerDraft: "需求 A" });
  await host.probeTarget();
  assert.equal(await host.submitTurn({ action: "start", mode: "direct" }), true);
  assert.equal(await host.runDraftRefine(), true);
  const savePromise = host.saveDraftTemplate();
  assert.equal(host.getSnapshot().view.saving, true);

  // 切到聊天 B 启动草稿并发起 submitTurn：存库占用期间直接返回 false，不写 inFlight
  host.bindEntry("chat-b", 2, makeComposerEntry().entry);
  await host.startNewWorkspace({ chatId: "chat-b", entryGeneration: 2, composerDraft: "需求 B" });
  await host.probeTarget();
  assert.equal(await host.submitTurn({ action: "start", mode: "direct" }), false);
  assert.equal(host.getSnapshot().workspace?.inFlight, undefined);
  assert.equal(host.getSnapshot().view.waiting, false);

  // 聊天 A 存库结束后，聊天 B 可正常出稿
  saveDeferred.resolve({ kind: "cancelled" });
  await savePromise;
  assert.equal(await host.submitTurn({ action: "start", mode: "direct" }), true);
  assert.equal(host.getSnapshot().workspace?.body, "草稿正文");

  host.dispose();
});
