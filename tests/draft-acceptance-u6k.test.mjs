/**
 * 工单 11 · U6k 与 T5.2 汇合端到端集成测试
 *
 * 真实接线：createDraftWorkspaceHost → makeRoutes（假 HTTP）→ ai.registerLlm（合成假 Runtime），
 * 使用临时 DSH_HOME 隔离 SQLite 与日志。不调用真实模型，不操作 DSH profile。
 */
import { test, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

globalThis.__DEV__ = false;
const HOME_BEFORE = process.env.DSH_HOME;
const tempHome = mkdtempSync(join(tmpdir(), "dpe-u6k-"));
process.env.DSH_HOME = tempHome;

const { makeRoutes } = await import("../src/host/routes.ts");
const { API_PREFIX } = await import("../src/types.ts");
const ai = await import("../src/host/ai.ts");
const { aiResultCache } = await import("../src/host/ai-cache.ts");
const store = await import("../src/host/store.ts");
const { ApiError } = await import("../src/client/utils/api.ts");
const { createDraftWorkspaceHost } = await import("../src/client/utils/draft-workspace-host.ts");
const { needsBodyReauthorization } = await import("../src/client/utils/draft-session.ts");
const { makeDispatch } = await import("./helpers/fake-http.mjs");

const stop = { type: "finish", reason: { kind: "stop" } };

after(() => {
  rmSync(tempHome, { recursive: true, force: true });
  if (HOME_BEFORE === undefined) delete process.env.DSH_HOME;
  else process.env.DSH_HOME = HOME_BEFORE;
});

beforeEach(() => {
  aiResultCache.clear();
  ai.clearRouteCache();
  ai.registerLlm(undefined);
});

function createFakeUiConversation(initialNodes = []) {
  let nodes = initialNodes;
  const listeners = new Set();
  const chatTarget = {
    getSnapshot: () => ({ legacy: { nodes } }),
    subscribe: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
  return {
    service: {
      binding: () => ({
        target: (name) => {
          if (name !== "chat") throw new Error("unknown target");
          return chatTarget;
        },
      }),
    },
    setNodes(next) {
      nodes = next;
      for (const cb of [...listeners]) cb();
    },
  };
}

function makeNode(seq, kind, text) {
  if (kind === "user") {
    return { kind: "user", seq, content: [{ type: "text", text }] };
  }
  return { kind: "assistant", seq, blocks: [{ kind: "text", text }], partial: false };
}

function createReceiverHarness(provider, model, handler) {
  let adapterRev = 1;
  const calls = [];
  const host = { config: { aiProvider: provider, aiModel: model } };
  const release = ai.registerLlm({
    listProviders: () => [{ id: provider }],
    listModels: async () => [{ id: model }],
    resolveModelInfo: async () => ({ reasoning: { efforts: [{ id: "off" }] } }),
    async prepareCall(route, signal, configure) {
      const config = { ...route, ...configure({ temperature: route.temperature }, { reasoning: { efforts: [{ id: "off" }] } }) };
      return {
        config,
        stream: async function* (options) {
          const userText = options.messages.map((m) => m.content.map((c) => c.text ?? "").join("")).join("\n");
          const callRecord = { provider, model, system: options.system, userText, raw: JSON.parse(userText) };
          calls.push(callRecord);
          const reply = await handler(callRecord, calls.length);
          if (reply === "throw") throw new Error("SYNTHETIC_FAIL");
          yield { type: "text-delta", index: 0, text: JSON.stringify(reply) };
          yield stop;
        },
      };
    },
  }, host, () => adapterRev);
  const dispatch = makeDispatch({ makeRoutes: () => makeRoutes(host), API_PREFIX });
  return {
    host,
    calls,
    dispatch,
    bumpRev() { adapterRev += 1; },
    release,
  };
}

function unwrap(res) {
  if (res.status >= 200 && res.status < 300 && res.envelope?.ok) {
    return res.envelope.data;
  }
  const err = res.envelope?.error;
  if (err && typeof err === "object") {
    throw new ApiError(res.status, err.message ?? err.code, err.code);
  }
  throw new ApiError(res.status, typeof err === "string" ? err : `HTTP ${res.status}`);
}

function createHostBridge(getDispatch, uiConv, { confirm = async () => true, searchDraft = async () => ({ status: "unavailable" }) } = {}) {
  return createDraftWorkspaceHost({
    getDraftTarget: async () => unwrap(await getDispatch()("GET", "/ai/draft/target")),
    draftTurn: async (payload) => unwrap(await getDispatch()("POST", "/ai/draft/turn", payload)),
    draftCheck: async (payload) => unwrap(await getDispatch()("POST", "/ai/draft/check", payload)),
    draftRefine: async (payload) => unwrap(await getDispatch()("POST", "/ai/draft/refine", payload)),
    searchDraft,
    confirm,
    writeClipboard: async () => {},
    closeManager: () => {},
    subscribeManagerOpen: () => () => {},
    isManagerOpen: () => false,
    ...(uiConv ? { getUiConversation: () => uiConv } : {}),
  });
}

function collectLogText() {
  const dir = join(tempHome, "prompt-enhancer", "log");
  try {
    return readdirSync(dir)
      .filter((f) => f.endsWith(".jsonl"))
      .map((f) => readFileSync(join(dir, f), "utf8"))
      .join("\n");
  } catch {
    return "";
  }
}

test("U6k + T5.2 全链路：排除→生成→改写→失败→移除→撤销→重试→检查→增强，真实分发载荷零泄露且不进缓存", async () => {
  // 在临时 SQLite 词库中种入真实标签，验证 /ai/draft/refine 绝不读取或透传词库标签。
  const seededTag = "SECRET_LIB_TAG_U6K";
  store.createTag(seededTag);
  assert.ok(store.listTags().some((t) => t.name === seededTag));

  const conv = createFakeUiConversation([
    makeNode(1, "user", "REVOCABLE_SECRET：请只保留核心步骤。"),
    makeNode(2, "assistant", "EXCLUDED_SECRET：这是被排除的历史建议。"),
  ]);

  let currentDispatch;
  const rxA = createReceiverHarness("provA", "modelA", (call) => {
    const raw = call.raw;
    // refine 请求：无 action 字段且有 body，无 basis
    if (!raw.action && raw.body && !raw.basis) {
      return { title: "增强标题", tags: [], summary: "摘要", body: raw.body };
    }
    // check 请求：无 action 字段且有 basis
    if (!raw.action && raw.basis) {
      return { findings: [{ quote: raw.body.slice(0, 6), issue: "可更具体", suggestion: "补充验收标准。" }] };
    }
    // turn 请求
    const chatIds = (raw.input.chat ?? []).map((c) => c.id);
    if (raw.action === "start") {
      return {
        kind: "draft",
        brief: {
          goal: "整理部署说明",
          stage: "execute",
          deliverable: "部署步骤",
          items: chatIds.length > 0
            ? [{ text: "只保留核心步骤", kind: "preference", sourceIds: [chatIds[0]] }]
            : [],
        },
        body: "v1 稿：包含 REVOCABLE_SECRET 与核心步骤。",
        assumptions: [],
      };
    }
    if (raw.action === "revise") {
      if (raw.revision.feedback === "触发失败") return "throw";
      return {
        kind: "draft",
        brief: {
          goal: "整理精简部署说明",
          stage: "execute",
          deliverable: "精简步骤",
          items: chatIds.length > 0
            ? [{ text: "保持精简", kind: "preference", sourceIds: [chatIds[0]] }]
            : [],
        },
        body: "v2 稿：精简版部署步骤。",
        assumptions: [],
      };
    }
    return "throw";
  });
  currentDispatch = rxA.dispatch;

  const host = createHostBridge(() => currentDispatch, conv.service);
  const inst = host.activateInstance();
  host.bindEntry("chat-u6k", 1, {
    readState: () => ({ draft: "", draftRev: 1, phase: "plain" }),
    actions: { setDraft: () => {} },
  });

  await host.startNewWorkspace({ chatId: "chat-u6k", entryGeneration: 1, composerDraft: "" });
  await host.probeTarget();
  host.editWorkspace({ type: "idea", value: "写一份部署步骤提示词" });

  // 预览两条，排除第 2 条（EXCLUDED_SECRET），仅确认第 1 条（REVOCABLE_SECRET）
  const preview = host.openChatPreview();
  assert.equal(preview.kind, "ready");
  assert.equal(preview.items.length, 2);
  const excludedItem = preview.items.find((m) => m.text.includes("EXCLUDED_SECRET"));
  const keptItem = preview.items.find((m) => m.text.includes("REVOCABLE_SECRET"));
  assert.ok(excludedItem && keptItem);
  host.toggleChatPreviewItem(excludedItem.fragmentId);
  assert.deepEqual(host.confirmChatPreview(), { ok: true });

  // 1) start + direct → 假服务载荷含 REVOCABLE_SECRET，零 EXCLUDED_SECRET
  assert.equal(await host.submitTurn({ action: "start", mode: "direct" }), true);
  assert.equal(rxA.calls.length, 1);
  assert.ok(rxA.calls[0].userText.includes("REVOCABLE_SECRET"));
  assert.equal(rxA.calls[0].userText.includes("EXCLUDED_SECRET"), false);
  const chatFragId = host.getSnapshot().workspace.auth.chatFragments[0].id;

  // 2) revise 成功生成 v2，形成 undo → v1（v1 brief 引用了 chatFragId）
  host.editWorkspace({ type: "feedback", value: "精简表述" });
  assert.equal(await host.submitTurn({ action: "revise", mode: "direct" }), true);
  assert.equal(host.getSnapshot().workspace.body, "v2 稿：精简版部署步骤。");
  assert.ok(host.getSnapshot().workspace.undo);
  assert.ok(host.getSnapshot().workspace.undo.previousBriefSourceIds.includes(chatFragId));

  // 3) 再触发一次失败改写，留下 lastFailure
  host.editWorkspace({ type: "feedback", value: "触发失败" });
  assert.equal(await host.submitTurn({ action: "revise", mode: "direct" }), false);
  const callsBeforeRevoke = rxA.calls.length;
  assert.ok(host.getSnapshot().workspace.lastFailure);

  // 4) 移除引用：authVersion 递增、notice 可见、reauthReview 立即 pending、lastFailure 失效
  const verBeforeRevoke = host.getSnapshot().workspace.auth.version;
  assert.equal(host.revokeChatReferences(), true);
  const afterRevoke = host.getSnapshot();
  assert.ok(afterRevoke.workspace.auth.version > verBeforeRevoke);
  assert.equal(afterRevoke.workspace.auth.chatFragments.length, 0);
  assert.ok(afterRevoke.workspace.auth.revokedSourceIds.includes(chatFragId));
  assert.equal(afterRevoke.chatRevokedNotice, true);
  assert.equal(afterRevoke.reauthReview.kind, "pending");
  assert.equal(afterRevoke.workspace.lastFailure, undefined);
  assert.equal(afterRevoke.workspace.briefTainted, true);
  assert.equal(afterRevoke.workspace.result.basisValid, false);
  assert.equal(afterRevoke.workspace.undo.previousResult.basisValid, false);

  // 5) 先重授权 v2 可见正文，再手改后经确认弹窗撤销（requestUndo → confirmUndo）回 v1：
  //    必须保留 revoked、不复活授权，且立即恢复 reauthReview.kind === "pending"
  assert.equal(await host.confirmBodyReauthorization(), true);
  assert.equal(host.getSnapshot().reauthReview.kind, "idle");
  host.editWorkspace({ type: "body", value: "v2 手改稿" });
  assert.equal(host.editWorkspace({ type: "requestUndo" }), true);
  assert.equal(host.getSnapshot().workspace.pendingUndoConfirm, true);
  host.cancelBodyReauthorization();
  assert.equal(host.getSnapshot().reauthReview.kind, "idle");
  assert.equal(host.editWorkspace({ type: "confirmUndo" }), true);
  const afterUndo = host.getSnapshot();
  assert.equal(afterUndo.workspace.body, "v1 稿：包含 REVOCABLE_SECRET 与核心步骤。");
  assert.equal(afterUndo.workspace.auth.chatFragments.length, 0);
  assert.ok(afterUndo.workspace.auth.revokedSourceIds.includes(chatFragId));
  assert.equal(afterUndo.workspace.briefTainted, true);
  assert.equal(afterUndo.workspace.result.basisValid, false);
  assert.equal(needsBodyReauthorization(afterUndo.workspace), true);
  assert.equal(afterUndo.reauthReview.kind, "pending", "撤销回被污染的 v1 后必须立即进入待重授权状态");

  // 6) 未重授权时：重试 / 检查 / 增强 / 取消重授权 均零发送
  assert.equal(await host.retryLastTurn(), false);
  assert.equal(await host.runDraftCheck(), false);
  assert.equal(await host.runDraftRefine(), false);
  host.cancelBodyReauthorization();
  assert.equal(rxA.calls.length, callsBeforeRevoke);

  // 7) 删改 v1 可见正文去除 REVOCABLE_SECRET，显式重授权后跑检查与增强
  host.editWorkspace({ type: "body", value: "v1 清洁稿：只保留核心部署步骤。" });
  host.openReauthReview();
  assert.equal(await host.confirmBodyReauthorization(), true);
  assert.equal(await host.runDraftCheck(), true);
  assert.equal(await host.runDraftRefine(), true);

  const checkCall = rxA.calls.at(-2);
  const refineCall = rxA.calls.at(-1);
  assert.ok(checkCall && refineCall);
  for (const call of [checkCall, refineCall]) {
    assert.equal(call.userText.includes("REVOCABLE_SECRET"), false);
    assert.equal(call.userText.includes("EXCLUDED_SECRET"), false);
    assert.equal(call.userText.includes("整理部署说明"), false, "已撤销的 chat 派生 brief 不得泄露");
    assert.equal(call.userText.includes(chatFragId), false, "已撤销的 chat fragment ID 不得泄露");
  }
  assert.equal(refineCall.system.includes(seededTag), false, "draft/refine 不得泄露词库标签");
  assert.equal(refineCall.userText.includes(seededTag), false, "draft/refine 不得泄露词库标签");
  assert.equal(aiResultCache.size, 0, "起草链路不得写入通用结果缓存");

  // 诊断日志零泄露
  const logText = collectLogText();
  assert.equal(logText.includes("REVOCABLE_SECRET"), false);
  assert.equal(logText.includes("EXCLUDED_SECRET"), false);
  assert.equal(logText.includes("v1 清洁稿"), false);

  host.disposeInstance(inst);
  host.dispose();
  rxA.release();
});

test("U6k 接收边界切换（A→B 与同名换绑）：未手动撤回也清空 chat 派生 brief/evidence/questions 并要求重授权", async () => {
  const conv = createFakeUiConversation([
    makeNode(1, "user", "CHAT_ON_A_ONLY：仅限内部评审。"),
  ]);

  let currentDispatch;
  const rxA = createReceiverHarness("provA", "modelA", (call) => {
    const chatIds = (call.raw.input.chat ?? []).map((c) => c.id);
    return {
      kind: "draft",
      brief: {
        goal: "内部评审方案（A 派生）",
        stage: "plan",
        deliverable: "评审清单",
        items: chatIds.length ? [{ text: "来自 A 的聊天约束", kind: "preference", sourceIds: [chatIds[0]] }] : [],
      },
      body: "A 生成稿：内部评审清单。",
      assumptions: [],
    };
  });
  const rxB = createReceiverHarness("provB", "modelB", (call) => {
    if (!call.raw.action && call.raw.body && !call.raw.basis) {
      return { title: "B 增强", tags: [], summary: "", body: call.raw.body };
    }
    if (!call.raw.action && call.raw.basis) {
      return { findings: [] };
    }
    return {
      kind: "draft",
      brief: { goal: "B 重评目标", stage: "plan", deliverable: "清单", items: [] },
      body: "B 新稿。",
      assumptions: [],
    };
  });
  currentDispatch = rxA.dispatch;

  const host = createHostBridge(() => currentDispatch, conv.service);
  const inst = host.activateInstance();
  host.bindEntry("chat-switch", 1, {
    readState: () => ({ draft: "", draftRev: 1, phase: "plain" }),
    actions: { setDraft: () => {} },
  });

  await host.startNewWorkspace({ chatId: "chat-switch", entryGeneration: 1, composerDraft: "" });
  await host.probeTarget();
  host.editWorkspace({ type: "idea", value: "写一个评审方案" });
  host.openChatPreview();
  assert.deepEqual(host.confirmChatPreview(), { ok: true });
  assert.equal(await host.submitTurn({ action: "start", mode: "direct" }), true);
  assert.equal(rxA.calls.length, 1);

  // 未手动撤回，直接切换接收方 A → B
  currentDispatch = rxB.dispatch;
  await host.probeTarget();

  const afterSwitch = host.getSnapshot();
  assert.equal(afterSwitch.workspace.auth.chatFragments.length, 0);
  assert.equal(afterSwitch.workspace.brief, undefined, "A 的 chat 派生 brief 必须被清除");
  assert.equal(afterSwitch.workspace.briefTainted, true);
  assert.equal(afterSwitch.workspace.result.basisValid, false);
  assert.equal(afterSwitch.reauthReview.kind, "pending");

  // 重授权前 A 与 B 均零新调用
  assert.equal(await host.runDraftCheck(), false);
  assert.equal(await host.runDraftRefine(), false);
  assert.equal(rxA.calls.length, 1);
  assert.equal(rxB.calls.length, 0);

  // 重授权可见正文后向 B 发送 revise；生成新稿仍保留派生标记，check/refine 须先确认新稿可见正文
  assert.equal(await host.confirmBodyReauthorization(), true);
  host.editWorkspace({ type: "feedback", value: "调整措辞" });
  assert.equal(await host.submitTurn({ action: "revise", mode: "direct" }), true);
  assert.equal(rxB.calls.length, 1);
  assert.equal(await host.runDraftCheck(), false);
  assert.equal(host.getSnapshot().reauthReview.kind, "pending");
  assert.equal(rxB.calls.length, 1);
  assert.equal(await host.confirmBodyReauthorization(), true);
  assert.equal(await host.runDraftCheck(), true);
  assert.equal(await host.runDraftRefine(), true);
  assert.equal(rxB.calls.length, 3);
  for (const call of rxB.calls) {
    assert.equal(call.userText.includes("CHAT_ON_A_ONLY"), false);
    assert.equal(call.userText.includes("内部评审方案（A 派生）"), false);
    assert.equal(call.userText.includes("来自 A 的聊天约束"), false);
  }
  assert.equal(rxA.calls.length, 1);

  host.disposeInstance(inst);
  host.dispose();
  rxA.release();
  rxB.release();
});

test("U6k 同名换绑在 questions 阶段清空 chat 派生问题与 brief；无 chat 引用时保留非 chat 需求", async () => {
  const conv = createFakeUiConversation([makeNode(1, "user", "SECRET_Q_CHAT")]);
  const rxA = createReceiverHarness("sameP", "sameM", (call) => {
    const chatIds = (call.raw.input.chat ?? []).map((c) => c.id);
    return {
      kind: "clarify",
      brief: {
        goal: chatIds.length ? "chat 派生目标" : "纯手填目标",
        stage: "explore",
        deliverable: "提示词",
        items: chatIds.length ? [{ text: "派生项", kind: "inference", sourceIds: [chatIds[0]] }] : [],
      },
      questions: [{ type: "single", question: chatIds.length ? "依赖聊天的追问？" : "普通追问？", impact: "决定范围", options: ["A", "B"] }],
    };
  });
  const host = createHostBridge(() => rxA.dispatch, conv.service);
  const inst = host.activateInstance();
  host.bindEntry("chat-q", 1, {
    readState: () => ({ draft: "", draftRev: 1, phase: "plain" }),
    actions: { setDraft: () => {} },
  });

  // 场景 1：含 chat 引用，同名换绑（bumpRev）→ 清理 chat 派生 questions 与 brief
  await host.startNewWorkspace({ chatId: "chat-q", entryGeneration: 1, composerDraft: "" });
  await host.probeTarget();
  host.editWorkspace({ type: "idea", value: "整理方案" });
  host.openChatPreview();
  assert.deepEqual(host.confirmChatPreview(), { ok: true });
  assert.equal(await host.submitTurn({ action: "start", mode: "smart" }), true);
  assert.equal(host.getSnapshot().workspace.step, "questions");

  rxA.bumpRev();
  await host.probeTarget();
  const afterRotate = host.getSnapshot().workspace;
  assert.equal(afterRotate.auth.chatFragments.length, 0);
  assert.equal(afterRotate.step, "idea");
  assert.equal(afterRotate.questions.length, 0);
  assert.equal(afterRotate.brief, undefined);
  assert.equal(afterRotate.briefTainted, true);

  // 场景 2：无 chat 引用，切换接收方 → 保留用户非 chat 的 brief 与 questions
  host.bindEntry("chat-no-ref", 2, {
    readState: () => ({ draft: "", draftRev: 1, phase: "plain" }),
    actions: { setDraft: () => {} },
  });
  await host.startNewWorkspace({ chatId: "chat-no-ref", entryGeneration: 2, composerDraft: "" });
  await host.probeTarget();
  host.editWorkspace({ type: "idea", value: "纯手填想法" });
  assert.equal(await host.submitTurn({ action: "start", mode: "smart" }), true);
  assert.equal(host.getSnapshot().workspace.step, "questions");
  rxA.bumpRev();
  await host.probeTarget();
  const kept = host.getSnapshot().workspace;
  assert.equal(kept.step, "questions");
  assert.equal(kept.questions.length, 1);
  assert.equal(kept.brief?.goal, "纯手填目标");
  assert.equal(kept.briefTainted, false);

  host.disposeInstance(inst);
  host.dispose();
  rxA.release();
});

test("官方快照缺失/绑定异常/不可读时显式标 unavailable，手动参考资料退路端到端通过", async () => {
  const rx = createReceiverHarness("provM", "modelM", (call) => ({
    kind: "draft",
    brief: { goal: "手填资料起草", stage: "execute", deliverable: "提示词", items: [] },
    body: `已使用手填资料：${call.raw.input.references?.[0]?.text ?? ""}`,
    assumptions: [],
  }));

  for (const [label, uiConv, expectedReason] of [
    ["无服务", undefined, "no-service"],
    ["绑定抛错", { binding: () => { throw new Error("DENIED"); } }, "binding-error"],
    ["快照不可读", { binding: () => ({ target: () => ({ getSnapshot: () => ({ weird: true }), subscribe: () => () => {} }) }) }, "unreadable-snapshot"],
  ]) {
    const host = createHostBridge(() => rx.dispatch, uiConv);
    const inst = host.activateInstance();
    host.bindEntry(`chat-${label}`, 1, {
      readState: () => ({ draft: "", draftRev: 1, phase: "plain" }),
      actions: { setDraft: () => {} },
    });
    await host.startNewWorkspace({ chatId: `chat-${label}`, entryGeneration: 1, composerDraft: "" });
    await host.probeTarget();
    const preview = host.openChatPreview();
    assert.deepEqual(preview, { kind: "unavailable", reason: expectedReason }, label);
    host.editWorkspace({ type: "idea", value: "基于手填资料写提示词" });
    host.editWorkspace({
      type: "references",
      references: [{ id: "ref-1", purpose: "fact", text: `MANUAL_FACT_${label}` }],
    });
    assert.equal(await host.submitTurn({ action: "start", mode: "direct" }), true, label);
    assert.ok(rx.calls.at(-1).userText.includes(`MANUAL_FACT_${label}`), label);
    assert.equal(rx.calls.at(-1).raw.input.chat, undefined, label);
    host.disposeInstance(inst);
    host.dispose();
  }
  rx.release();
});

test("U6k 在途请求期间 probeTarget 检测到接收方变更：立即中止在途、释放占用并置 chatRevokedNotice", async () => {
  const conv = createFakeUiConversation([makeNode(1, "user", "MIDFLIGHT_CHAT_SECRET")]);
  let releaseStream;
  let capturedSignal;
  const rxA = createReceiverHarness("provA", "modelA", () => {
    return new Promise((resolve) => {
      releaseStream = () => resolve({
        kind: "draft",
        brief: { goal: "晚到结果", stage: "execute", deliverable: "提示词", items: [] },
        body: "不应落地的晚到正文",
        assumptions: [],
      });
    });
  });
  const rxB = createReceiverHarness("provB", "modelB", () => ({
    kind: "draft",
    brief: { goal: "B", stage: "execute", deliverable: "提示词", items: [] },
    body: "B 正文",
    assumptions: [],
  }));
  let currentDispatch = rxA.dispatch;
  const host = createDraftWorkspaceHost({
    getDraftTarget: async () => unwrap(await currentDispatch("GET", "/ai/draft/target")),
    draftTurn: async (payload, signal) => {
      capturedSignal = signal;
      return unwrap(await currentDispatch("POST", "/ai/draft/turn", payload));
    },
    draftCheck: async (payload) => unwrap(await currentDispatch("POST", "/ai/draft/check", payload)),
    draftRefine: async (payload) => unwrap(await currentDispatch("POST", "/ai/draft/refine", payload)),
    searchDraft: async () => ({ status: "unavailable" }),
    confirm: async () => true,
    writeClipboard: async () => {},
    closeManager: () => {},
    subscribeManagerOpen: () => () => {},
    isManagerOpen: () => false,
    getUiConversation: () => conv.service,
  });
  const inst = host.activateInstance();
  host.bindEntry("chat-midflight", 1, {
    readState: () => ({ draft: "", draftRev: 1, phase: "plain" }),
    actions: { setDraft: () => {} },
  });
  await host.startNewWorkspace({ chatId: "chat-midflight", entryGeneration: 1, composerDraft: "" });
  await host.probeTarget();
  host.editWorkspace({ type: "idea", value: "在途切换测试" });
  host.openChatPreview();
  assert.deepEqual(host.confirmChatPreview(), { ok: true });

  const turnPromise = host.submitTurn({ action: "start", mode: "direct" });
  // 等待微任务让 draftTurn 开始执行
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(host.getSnapshot().view.waiting, true);
  assert.equal(capturedSignal?.aborted, false);

  // 切换接收方并重新探测：在途必须被立即中止、释放占用并置 chatRevokedNotice
  currentDispatch = rxB.dispatch;
  await host.probeTarget();
  assert.equal(capturedSignal?.aborted, true, "接收方变更必须立即中止在途请求");
  const snap = host.getSnapshot();
  assert.equal(snap.view.waiting, false, "接收方变更必须立即释放等待占用");
  assert.equal(snap.workspace.auth.chatFragments.length, 0);
  assert.equal(snap.chatRevokedNotice, true);
  assert.equal(snap.workspace.body, "");

  releaseStream?.();
  assert.equal(await turnPromise, false);
  assert.equal(host.getSnapshot().workspace.body, "", "晚到响应不得落地");

  host.disposeInstance(inst);
  host.dispose();
  rxA.release();
  rxB.release();
});
