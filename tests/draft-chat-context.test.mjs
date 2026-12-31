import assert from "node:assert/strict";
import test from "node:test";
import { DRAFT_LIMITS } from "../src/draft-limits.ts";
import {
  getUiConversation,
  setUiConversation,
  subscribeUiConversation,
} from "../src/client/utils/conversation-targets.ts";
import {
  addReferenceDraft,
  createChatSnapshotReader,
  extractOfficialChatSnapshot,
  initialReferenceDrafts,
  projectSendScopeSummary,
  referenceDraftStats,
  removeReferenceDraft,
  sameReferenceList,
  updateReferenceDraft,
} from "../src/client/utils/draft-chat-context.ts";
import {
  authorizeChatFragments,
  commitDraftTurn,
  createDraftWorkspace,
  prepareDraftTurn,
  revokeDraftAuthorization,
} from "../src/client/utils/draft-session.ts";

function makeFakeService(sessions, opts = {}) {
  const listeners = new Map();
  return {
    listeners,
    service: {
      binding(sessionId) {
        if (opts.throwOnBinding?.(sessionId)) throw new Error("unknown session");
        return {
          target(name) {
            if (name !== "chat") throw new Error("unknown target");
            return {
              getSnapshot() {
                if (opts.throwOnGet?.(sessionId)) throw new Error("getSnapshot failed");
                return sessions.get(sessionId);
              },
              subscribe(listener) {
                if (opts.throwOnSubscribe?.(sessionId)) throw new Error("subscribe failed");
                let set = listeners.get(sessionId);
                if (!set) {
                  set = new Set();
                  listeners.set(sessionId, set);
                }
                set.add(listener);
                return () => {
                  if (!opts.ignoreUnsubscribe) set.delete(listener);
                };
              },
            };
          },
        };
      },
    },
    emit(sessionId) {
      for (const fn of [...(listeners.get(sessionId) ?? [])]) fn();
    },
  };
}

test("extractOfficialChatSnapshot: 全量保序提取 user/assistant 可见文本，排除隐藏/部分/非文本且不静默截断", () => {
  const longText = "L".repeat(DRAFT_LIMITS.fragment + 25);
  const snapshot = {
    legacy: {
      nodes: [
        { kind: "system", seq: 1, content: [{ type: "text", text: "HIDDEN_SYS_MARKER" }] },
        { kind: "user", seq: 2, content: [{ type: "text", text: "U1_MARKER" }, { type: "image", text: "IMG_SKIP" }] },
        {
          kind: "assistant",
          seq: 3,
          blocks: [
            { kind: "reasoning", text: "HIDDEN_REASONING" },
            { kind: "tool_use", text: "HIDDEN_TOOL" },
            { kind: "text", text: "A1_VISIBLE" },
            { kind: "text", text: "HIDDEN_BLOCK", hidden: true },
          ],
        },
        { kind: "user", seq: 4, partial: true, content: [{ type: "text", text: "PARTIAL_USER" }] },
        { kind: "assistant", seq: 5, status: "streaming", blocks: [{ kind: "text", text: "STREAMING_TEXT" }] },
        { kind: "user", seq: 6, hidden: true, content: [{ type: "text", text: "HIDDEN_USER" }] },
        { kind: "assistant", seq: 7, visibility: "internal", blocks: [{ kind: "text", text: "INTERNAL_ASST" }] },
        { kind: "user", seq: 8, content: [{ type: "text", text: "U2_MARKER" }] },
        { kind: "assistant", seq: 9, blocks: [{ kind: "text", text: "A2_MARKER" }] },
        { kind: "user", seq: 10, content: [{ type: "text", text: "U3_MARKER" }] },
        { kind: "assistant", seq: 11, blocks: [{ kind: "text", text: longText }] },
        { kind: "user", seq: 12, content: [{ type: "text", text: "U4_MARKER" }] },
      ],
    },
  };

  const out = extractOfficialChatSnapshot(snapshot);
  assert.equal(out.readable, true);
  // 超过推荐条 3 条上限，全部可见节点均保留
  assert.deepEqual(
    out.messages.map((m) => [m.seq, m.role, m.exceedsLimit]),
    [
      [2, "user", false],
      [3, "assistant", false],
      [8, "user", false],
      [9, "assistant", false],
      [10, "user", false],
      [11, "assistant", true],
      [12, "user", false],
    ],
  );
  assert.equal(out.messages[0].text, "U1_MARKER");
  assert.equal(out.messages[1].text, "A1_VISIBLE");
  assert.equal(out.messages[5].text.length, DRAFT_LIMITS.fragment + 25);
  assert.equal(out.messages[5].charCount, DRAFT_LIMITS.fragment + 25);
  const joined = out.messages.map((m) => m.text).join("\n");
  for (const secret of ["HIDDEN_SYS_MARKER", "IMG_SKIP", "HIDDEN_REASONING", "HIDDEN_TOOL", "HIDDEN_BLOCK", "PARTIAL_USER", "STREAMING_TEXT", "HIDDEN_USER", "INTERNAL_ASST"]) {
    assert.equal(joined.includes(secret), false, `不得包含 ${secret}`);
  }
  assert.equal(out.meta.totalNodes, 12);
  assert.equal(out.meta.excludedNodes, 5);
  assert.equal(out.meta.nonTextBlocksSkipped, true);
  assert.equal(out.meta.overLimitCount, 1);
  assert.equal(out.meta.seqStart, 2);
  assert.equal(out.meta.seqEnd, 12);
});

test("extractOfficialChatSnapshot: 区分不可读快照与空投影", () => {
  assert.deepEqual(extractOfficialChatSnapshot(undefined), { readable: false, reason: "unreadable-snapshot" });
  assert.deepEqual(extractOfficialChatSnapshot({}), { readable: false, reason: "unreadable-snapshot" });
  assert.deepEqual(extractOfficialChatSnapshot({ legacy: { nodes: "bad" } }), { readable: false, reason: "unreadable-snapshot" });
  assert.deepEqual(extractOfficialChatSnapshot({ legacy: { nodes: [] } }), {
    readable: true,
    messages: [],
    meta: { totalNodes: 0, excludedNodes: 0, nonTextBlocksSkipped: false, overLimitCount: 0 },
  });
});

test("createChatSnapshotReader: A→B 组件复用隔离、订阅失败/服务缺席/迟到通知零泄露", () => {
  const sessions = new Map([
    ["chat-a", { legacy: { nodes: [{ kind: "user", seq: 1, content: [{ type: "text", text: "SECRET_A" }] }] } }],
    ["chat-b", { legacy: { nodes: [{ kind: "user", seq: 1, content: [{ type: "text", text: "PUBLIC_B" }] }] } }],
    ["chat-empty", { legacy: { nodes: [] } }],
  ]);

  let currentSvc = null;
  const svcListeners = new Set();
  const fake = makeFakeService(sessions, {
    ignoreUnsubscribe: true,
    throwOnBinding: (id) => id === "chat-no-perm",
    throwOnSubscribe: (id) => id === "chat-sub-fail",
    throwOnGet: (id) => id === "chat-get-fail",
  });

  const reader = createChatSnapshotReader({
    getService: () => currentSvc,
    subscribeService: (fn) => {
      svcListeners.add(fn);
      return () => svcListeners.delete(fn);
    },
  });
  const setSvc = (svc) => {
    currentSvc = svc;
    for (const fn of [...svcListeners]) fn();
  };

  const notifications = [];
  reader.subscribe(() => notifications.push(reader.getState()));

  // 服务缺席
  assert.deepEqual(reader.bind("inst-1", "chat-a"), { kind: "unavailable", reason: "no-service" });
  assert.deepEqual(reader.readFor("inst-1", "chat-a"), { kind: "unavailable", reason: "no-service" });

  // 注入服务并绑定 A
  setSvc(fake.service);
  const aState = reader.bind("inst-1", "chat-a");
  assert.equal(aState.kind, "ready");
  assert.equal(aState.messages[0].text, "SECRET_A");

  // A→B 复用瞬间尚未 bind(B)：readFor(B) 必须立即返回 ownership-mismatch 且不含 A 内容
  assert.deepEqual(reader.readFor("inst-1", "chat-b"), { kind: "unavailable", reason: "ownership-mismatch" });
  assert.deepEqual(reader.readFor("inst-2", "chat-a"), { kind: "unavailable", reason: "ownership-mismatch" });

  // 切换绑定 B 后，A 的迟到订阅通知不得覆盖 B
  const bState = reader.bind("inst-1", "chat-b");
  assert.equal(bState.kind, "ready");
  assert.equal(bState.messages[0].text, "PUBLIC_B");
  sessions.set("chat-a", { legacy: { nodes: [{ kind: "user", seq: 2, content: [{ type: "text", text: "LATE_A" }] }] } });
  const notifBefore = notifications.length;
  fake.emit("chat-a");
  assert.equal(notifications.length, notifBefore, "旧会话迟到通知不得触发更新");
  assert.equal(reader.readFor("inst-1", "chat-b").messages[0].text, "PUBLIC_B");

  // 空快照
  assert.equal(reader.bind("inst-1", "chat-empty").kind, "empty");

  // 权限/binding 错误、订阅失败、getSnapshot 失败均清空旧快照
  assert.equal(reader.bind("inst-1", "chat-b").kind, "ready");
  assert.deepEqual(reader.bind("inst-1", "chat-no-perm"), { kind: "unavailable", reason: "binding-error" });
  assert.deepEqual(reader.readFor("inst-1", "chat-no-perm"), { kind: "unavailable", reason: "binding-error" });

  assert.equal(reader.bind("inst-1", "chat-b").kind, "ready");
  assert.deepEqual(reader.bind("inst-1", "chat-sub-fail"), { kind: "unavailable", reason: "subscribe-error" });

  assert.equal(reader.bind("inst-1", "chat-b").kind, "ready");
  assert.deepEqual(reader.bind("inst-1", "chat-get-fail"), { kind: "unavailable", reason: "binding-error" });

  // 服务动态卸载 → 立即清快照
  assert.equal(reader.bind("inst-1", "chat-b").kind, "ready");
  setSvc(null);
  assert.deepEqual(reader.readFor("inst-1", "chat-b"), { kind: "unavailable", reason: "no-service" });
  reader.dispose();
});

test("subscribeUiConversation 在服务切换与卸载时通知监听器", () => {
  const prev = getUiConversation();
  let calls = 0;
  const off = subscribeUiConversation(() => { calls += 1; });
  try {
    const svc = { binding: () => ({ target: () => ({ getSnapshot: () => undefined, subscribe: () => () => {} }) }) };
    setUiConversation(svc);
    assert.equal(calls, 1);
    setUiConversation(svc);
    assert.equal(calls, 1, "同引用不重复通知");
    setUiConversation(null);
    assert.equal(calls, 2);
  } finally {
    off();
    setUiConversation(prev);
  }
});

test("projectSendScopeSummary 如实反映待发接收方、可见正文与已排除引用/派生状态", () => {
  const target = { provider: "demo", model: "chat", bindingVersion: "v1" };
  let ws = createDraftWorkspace({ instanceId: "i1", chatId: "c1", entryGeneration: 1 }, "原始想法", { target });
  ws = authorizeChatFragments(ws, {
    scope: ws.scope,
    snapshotId: "snap-1",
    fragments: [{ id: "chat-1", role: "user", text: "SENSITIVE_CTX" }],
  }).session;
  const prep = prepareDraftTurn(ws, { action: "start", mode: "direct" });
  assert.equal(prep.ok, true);
  ws = commitDraftTurn(prep.session, prep.guard, {
    kind: "draft",
    brief: { goal: "总结", stage: "execute", deliverable: "稿件", items: [{ kind: "quote", quote: "SENSITIVE_CTX", text: "引用", sourceIds: ["chat-1"] }] },
    body: "手改后的可见正文",
    assumptions: [],
  }).session;
  ws = revokeDraftAuthorization(ws, { removeSourceIds: ["chat-1"] }).session;

  const summary = projectSendScopeSummary(ws);
  assert.deepEqual(summary.receiver, target);
  assert.equal(summary.body, "手改后的可见正文");
  assert.equal(summary.chatFragmentsCount, 0);
  assert.equal(summary.revokedChatCount, 1);
  assert.equal(summary.briefExcluded, true);
});

test("createChatSnapshotReader 评审回归：svc1→svc2 替换清理 failedOwner、重入 subscribeService 不复活绑定、silent swap 被 readFor 拦截", () => {
  const sessions = new Map([
    ["chat-x", { legacy: { nodes: [{ kind: "user", seq: 1, content: [{ type: "text", text: "FRESH_FROM_SVC2" }] }] } }],
  ]);
  let currentSvc = null;
  const svcListeners = new Set();
  const svc1 = makeFakeService(sessions, { throwOnBinding: () => true }).service;
  const svc2 = makeFakeService(sessions).service;
  const notifySvc = (next) => {
    currentSvc = next;
    for (const fn of [...svcListeners]) fn();
  };
  const reader = createChatSnapshotReader({
    getService: () => currentSvc,
    subscribeService: (fn) => {
      svcListeners.add(fn);
      return () => svcListeners.delete(fn);
    },
  });

  // svc1 binding 失败 → 记录 failedOwner
  notifySvc(svc1);
  assert.deepEqual(reader.bind("inst-1", "chat-x"), { kind: "unavailable", reason: "binding-error" });
  // 直接替换为 svc2（无中间 null）→ 应重新绑定并读到 svc2 新数据
  notifySvc(svc2);
  const afterSwap = reader.readFor("inst-1", "chat-x");
  assert.equal(afterSwap.kind, "ready");
  assert.equal(afterSwap.messages[0].text, "FRESH_FROM_SVC2");

  // 静默替换服务引用（未触发 subscribeService）→ readFor 必须返回 ownership-mismatch
  currentSvc = makeFakeService(sessions).service;
  assert.deepEqual(reader.readFor("inst-1", "chat-x"), { kind: "unavailable", reason: "ownership-mismatch" });

  // face.subscribe() 内重入卸载服务 → bind 返回后不得复活旧绑定
  let unsubCalled = 0;
  const reentrantSvc = {
    binding() {
      return {
        target() {
          return {
            getSnapshot: () => ({ legacy: { nodes: [{ kind: "user", seq: 1, content: [{ type: "text", text: "MUST_NOT_REVIVE" }] }] } }),
            subscribe() {
              notifySvc(null);
              return () => { unsubCalled += 1; };
            },
          };
        },
      };
    },
  };
  reader.unbind();
  notifySvc(reentrantSvc);
  reader.bind("inst-1", "chat-x");
  assert.equal(unsubCalled, 1, "被重入淘汰的订阅应立即退订");
  assert.equal(reader.getState().kind, "unavailable");
  assert.deepEqual(reader.readFor("inst-1", "chat-x"), { kind: "unavailable", reason: "no-service" });
  reader.dispose();
});

test("纯手动资料辅助：保留空行/用途、ID 不冲突、超限标记与结构比较", () => {
  let rows = initialReferenceDrafts([]);
  assert.deepEqual(rows, [{ id: "ref1", purpose: "background", text: "" }]);
  rows = updateReferenceDraft(rows, 0, { text: "A", purpose: "fact" });
  rows = addReferenceDraft(rows);
  rows = updateReferenceDraft(rows, 1, { text: "B" });
  rows = addReferenceDraft(rows);
  rows = updateReferenceDraft(rows, 2, { purpose: "spec" });
  // 清空中间行保留该行与其用途及空白行
  rows = updateReferenceDraft(rows, 1, { text: "" });
  assert.equal(rows.length, 3);
  assert.equal(rows[2].purpose, "spec");
  // 移除中间行不丢第 3 行 ID/用途；再次新增不撞 ID
  rows = removeReferenceDraft(rows, 1);
  assert.deepEqual(rows.map((r) => r.id), ["ref1", "ref3"]);
  rows = addReferenceDraft(rows);
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
  // 超限统计与值比较
  const stats = referenceDraftStats([{ id: "ref1", purpose: "background", text: "x".repeat(DRAFT_LIMITS.references + 1) }]);
  assert.equal(stats.exceedsLimit, true);
  assert.equal(sameReferenceList([{ id: "ref1", purpose: "fact", text: "A" }], [{ id: "ref1", purpose: "fact", text: "A" }]), true);
  assert.equal(sameReferenceList([{ id: "ref1", purpose: "fact", text: "A" }], [{ id: "ref1", purpose: "spec", text: "A" }]), false);
});
