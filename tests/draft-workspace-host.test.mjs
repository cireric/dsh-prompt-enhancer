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
  assert.equal(host.getSnapshot().warnings.length, 1);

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
  assert.equal(host.getSnapshot().warnings.length, 1);
  const huge = "x".repeat(21 * 1024 * 1024);
  confirmImpl = async () => true;
  assert.deepEqual(
    await host.startNewWorkspace({ chatId: "chat-r", entryGeneration: 10, composerDraft: huge }),
    { ok: false, reason: "budget" },
  );
  assert.equal(host.getSnapshot().errorKey, "ai.draft.pageBudgetExceeded");
  assert.equal(host.getChatWorkspace("chat-r")?.idea, "原想法");
  assert.equal(host.getSnapshot().warnings.length, 1);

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
