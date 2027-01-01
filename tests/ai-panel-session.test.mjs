/**
 * 面板会话的 interface 测试：意图 × 相位 → state / view。
 * 不渲染、不 mock fetch；只验证「状态怎么变」与「屏幕怎么判」。
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialPanelState, reducePanel, selectPanelView, panelWanted,
} from "../src/client/utils/ai-panel-session.ts";
import { startCheck, beginCheckRevision } from "../src/client/utils/check-revision.ts";
import {
  createDraftWorkspace, editDraftWorkspace,
  prepareDraftTurn, commitDraftTurn, cancelDraftTurn, recordDraftCheck,
} from "../src/client/utils/draft-session.ts";
import { createTemplateRefinement } from "../src/client/utils/template-refine-session.ts";

const report = { findings: [] };
const revision = { body: "改稿", pending: [] };
const template = createTemplateRefinement("原文", { title: "t", tags: [], summary: "", body: "正文", suggestions: [] });
const baseline = { draft: "草稿", draftRev: 1 };

function makeDraftWs(body = "草稿") {
  const target = { provider: "demo", model: "chat", bindingVersion: "v1" };
  const brief = { goal: "目标", stage: "execute", deliverable: "提示词", items: [] };
  let ws = createDraftWorkspace({ instanceId: "i1", chatId: "chat-a", entryGeneration: 1 }, "", { target });
  ws = editDraftWorkspace(ws, { type: "idea", value: "需求" });
  const p = prepareDraftTurn(ws, { action: "start", mode: "direct" });
  return commitDraftTurn(p.session, p.guard, { kind: "draft", brief, body, assumptions: [] }).session;
}

function run(...intents) {
  return intents.reduce(reducePanel, initialPanelState());
}

test("初始关闭，打开进入菜单", () => {
  const closed = initialPanelState();
  assert.equal(selectPanelView(closed).kind, "closed");
  assert.equal(panelWanted(true, selectPanelView(closed)), false);
  const menu = run({ type: "open" });
  assert.equal(selectPanelView(menu).kind, "menu");
  assert.equal(selectPanelView(menu).showMenu, true);
});

test("新请求清上一轮结果，但保留起草工作区", () => {
  const ws = makeDraftWs("草稿");
  const state = run(
    { type: "open" },
    { type: "draftWorkspaceOpen", workspace: ws },
    { type: "polishDone", text: "旧结果" },
    { type: "requestStart", mode: "polish", source: "composer", snapshot: "草稿", keepVars: true },
  );
  assert.equal(state.result, null, "上一轮的润色结果必须清掉");
  assert.strictEqual(state.draftWorkspace, ws, "起草工作区不随新请求清空");
  assert.equal(state.request.keepVars, true);
  const view = selectPanelView(state);
  assert.equal(view.kind, "working");
  assert.equal(view.busyKey, "ai.polishing");
});

test("检查报告 → 改稿 → 待确认：视图不用压缩字符串区分", () => {
  const check = startCheck(baseline);
  const finding = { quote: "草稿", issue: "问题", suggestion: "改法" };
  let state = run(
    { type: "open" },
    { type: "requestStart", mode: "check", source: "composer", snapshot: "草稿", keepVars: false, check: { session: check, owner: "owner-a" } },
  );
  assert.equal(selectPanelView(state).kind, "working");

  state = reducePanel(state, { type: "checkEdited", edit: { type: "reported", report: { findings: [finding] } } });
  state = reducePanel(state, { type: "checkEdited", edit: { type: "select", index: 0, selected: true } });
  let view = selectPanelView(state);
  assert.equal(view.kind, "report");
  assert.equal(view.reportOwner, "composer-check");

  const generation = beginCheckRevision(state.check.session);
  state = reducePanel(state, { type: "checkReplaced", session: generation.session });
  view = selectPanelView(state);
  assert.equal(view.kind, "working");
  assert.equal(view.busyKey, "ai.checkGenerating");

  state = reducePanel(state, { type: "error", errorKey: "ai.fail" });
  state = reducePanel(state, { type: "checkEdited", edit: { type: "returnToReport" } });
  assert.equal(selectPanelView(state).errorKey, "ai.fail");
  const retry = beginCheckRevision(state.check.session);
  state = reducePanel(state, { type: "checkReplaced", session: retry.session });
  assert.equal(selectPanelView(state).errorKey, null, "重试开始时清除旧的生成错误");
  state = reducePanel(state, { type: "checkEdited", edit: { type: "revised", revision } });
  view = selectPanelView(state);
  assert.equal(view.errorKey, null);
  assert.equal(view.kind, "revision");
  assert.equal(view.showCheckRevision, true);

  state = reducePanel(state, { type: "checkEdited", edit: { type: "confirm", reviewed: baseline } });
  assert.equal(selectPanelView(state).kind, "revision");
  assert.equal(state.check.session.phase, "confirming");
  state = reducePanel(state, { type: "error", errorKey: "error.insert" });
  view = selectPanelView(state);
  assert.equal(view.kind, "revision");
  assert.equal(view.comparedCheck.revision, revision);
  assert.equal(view.checkApproval, baseline);
  assert.equal(view.errorKey, "error.insert");
  assert.equal(view.headerKey, "ai.checkRevised");
  assert.equal(view.showMenu, false);
  assert.equal(view.reportedCheck, undefined);
  assert.equal(view.failureActions, undefined);
});

test("起草来源的取消回到起草工作区，不回到菜单", () => {
  const ws = makeDraftWs("草稿");
  const state = run(
    { type: "open" },
    { type: "draftWorkspaceOpen", workspace: ws },
    { type: "requestStart", mode: "check", source: "draft", snapshot: "草稿", keepVars: false },
    { type: "requestCancel" },
  );
  assert.equal(selectPanelView(state).kind, "draft");
  assert.equal(state.check, null);
});

test("失败进入错误屏，菜单可见且保留重试入口", () => {
  const state = run(
    { type: "open" },
    { type: "requestStart", mode: "check", source: "composer", snapshot: "草稿", keepVars: false },
    { type: "requestFail", errorKey: "ai.timeout" },
  );
  const view = selectPanelView(state);
  assert.equal(view.kind, "error");
  assert.equal(view.showMenu, true);
  assert.equal(view.errorKey, "ai.timeout");
  assert.equal(view.failureActions.menu, true, "Composer 侧失败回菜单改选，不给重试");
  assert.equal(view.failureRetry, undefined);
});

test("起草检查报告归属 draft-check，可返回起草", () => {
  const ws = makeDraftWs("草稿");
  const checkedWs = recordDraftCheck(ws, { generationId: ws.result.generationId, body: ws.body }, report);
  const state = run(
    { type: "open" },
    { type: "draftWorkspaceOpen", workspace: ws },
    { type: "requestStart", mode: "check", source: "draft", snapshot: "草稿", keepVars: false },
    { type: "draftWorkspaceChecked", workspace: checkedWs },
  );
  const view = selectPanelView(state);
  assert.equal(view.kind, "report");
  assert.equal(view.reportOwner, "draft-check");
  assert.equal(state.panel.phase, "draftReport");
});

test("生成可取消并计时；首次存库与写回重试只显示进度", () => {
  const start = { type: "requestStart", mode: "template", source: "draft", snapshot: "原文", keepVars: false };
  let state = run({ type: "draftWorkspaceOpen", workspace: makeDraftWs("原文") }, start);
  function expectView(kind, action, waiting) {
    const view = selectPanelView(state);
    assert.equal(view.kind, kind);
    assert.equal(view.headerAction, action);
    assert.equal(view.waiting, waiting);
    assert.equal(view.failureRetry, undefined);
    assert.equal(view.showMenu, false);
    assert.equal(view.showCheckReport, false);
    assert.equal(view.showCheckRevision, false);
    assert.equal(view.showDraft, kind === "draft");
    return view;
  }
  expectView("working", "cancel", true);
  state = reducePanel(state, { type: "requestCancel" });
  expectView("draft", "close", false);
  state = reducePanel(reducePanel(state, start), { type: "templateCreated", session: template });
  state = reducePanel(state, { type: "draftChanged", value: true });
  assert.equal(selectPanelView(state).showDraftChanged, false, "编辑模板时由模板内部提示");
  for (const result of [{ kind: "writeBackFailed" }, { kind: "saved" }]) {
    assert.equal(expectView("template", "close", false).showTemplateResult, true);
    state = reducePanel(state, { type: "saveStart" });
    const saving = expectView("working", null, false);
    assert.equal(saving.busyKey, "ai.saving");
    assert.equal(saving.showTemplateResult, false);
    assert.equal(saving.settled, false);
    assert.equal(saving.showDraftChanged, false);
    state = reducePanel(state, { type: "saveSettled", result });
    assert.equal(selectPanelView(state).showDraftChanged, true);
  }
  assert.equal(expectView("template", "close", false).dialogLabelKey, "ai.saved");
});

test("存库：saving 可见，saveFailed 保留可编辑稿，saved 切标题", () => {
  let state = run(
    { type: "open" },
    { type: "requestStart", mode: "template", source: "composer", snapshot: "原文", keepVars: false },
    { type: "templateCreated", session: template },
  );
  assert.equal(selectPanelView(state).kind, "template");
  assert.equal(selectPanelView(state).showRefined, true);

  state = reducePanel(state, { type: "saveStart" });
  assert.equal(selectPanelView(state).busyKey, "ai.saving");

  state = reducePanel(state, { type: "saveSettled", result: { kind: "saveFailed", reason: "x" } });
  assert.equal(selectPanelView(state).showRefined, true, "失败仍可继续编辑");

  state = reducePanel(state, { type: "saveSettled", result: { kind: "saved", prompt: {}, evicted: false } });
  const view = selectPanelView(state);
  assert.equal(view.showRefined, false);
  assert.equal(view.dialogLabelKey, "ai.saved");
});

test("关闭清空全部业务切片", () => {
  const ws = makeDraftWs("草稿");
  const state = run(
    { type: "open" },
    { type: "draftWorkspaceOpen", workspace: ws },
    { type: "requestStart", mode: "template", source: "draft", snapshot: "草稿", keepVars: true },
    { type: "templateCreated", session: template },
    { type: "saveSettled", result: { kind: "saved", prompt: {}, evicted: false } },
    { type: "copy", feedback: { target: "result" } },
    { type: "fillTarget", value: "x" },
    { type: "draftChanged", value: true },
    { type: "close" },
  );
  assert.deepEqual(state, initialPanelState());
  assert.equal(selectPanelView(state).kind, "closed");
});

test("复制回执只认自己那一次点击", () => {
  const pending = { target: "result" };
  let state = run({ type: "open" }, { type: "copy", feedback: pending });
  state = reducePanel(state, { type: "copySettled", pending: { target: "result" }, label: "ai.copied" });
  assert.equal(state.panel.copy, pending, "新对象不是同一次点击，不得改写");
  state = reducePanel(state, { type: "copySettled", pending, label: "ai.copyFailed" });
  assert.equal(state.panel.copy.label, "ai.copyFailed");
});

test("waiting / settled / showCheck 等派生开关只来自视图", () => {
  const check = startCheck(baseline);
  let state = run(
    { type: "open" },
    { type: "requestStart", mode: "check", source: "composer", snapshot: "草稿", keepVars: false, check: { session: check, owner: "o" } },
  );
  let view = selectPanelView(state);
  assert.equal(view.waiting, true);
  assert.equal(view.settled, false);
  assert.equal(view.showCheck, true);

  state = reducePanel(state, { type: "checkEdited", edit: { type: "reported", report } });
  view = selectPanelView(state);
  assert.equal(view.waiting, false);
  assert.equal(view.settled, true);
  assert.equal(view.showCheckReport, true);
});

test("保存中不算 settled（浮层外点击不得关闭正在写的库）", () => {
  let state = run(
    { type: "open" },
    { type: "requestStart", mode: "template", source: "composer", snapshot: "原文", keepVars: false },
    { type: "templateCreated", session: template },
  );
  assert.equal(selectPanelView(state).settled, true);
  state = reducePanel(state, { type: "saveStart" });
  assert.equal(selectPanelView(state).settled, false);
  state = reducePanel(state, { type: "saveSettled", result: { kind: "saveFailed", reason: "x" } });
  assert.equal(selectPanelView(state).settled, true);
});

test("起草生成会清掉上一轮错误，放弃起草回到菜单", () => {
  const ws = makeDraftWs("草稿");
  let state = run(
    { type: "open" },
    { type: "draftWorkspaceOpen", workspace: ws },
    { type: "error", errorKey: "ai.timeout" },
    { type: "draftGenerating" },
  );
  assert.equal(state.request?.errorKey, null, "生成开始即清错误");
  assert.equal(selectPanelView(state).busyKey, "ai.draft.generating");
  state = reducePanel(state, { type: "draftWorkspaceClear" });
  assert.equal(selectPanelView(state).kind, "menu");
  assert.equal(state.draftWorkspace, null);
});

test("checkAbandoned 丢弃报告回到菜单", () => {
  const check = startCheck(baseline);
  let state = run(
    { type: "open" },
    { type: "requestStart", mode: "check", source: "composer", snapshot: "草稿", keepVars: false, check: { session: check, owner: "o" } },
    { type: "checkEdited", edit: { type: "reported", report } },
  );
  state = reducePanel(state, { type: "checkAbandoned" });
  assert.equal(selectPanelView(state).kind, "menu");
  assert.equal(state.check, null);
});

test("copyExpired 只清自己那次反馈", () => {
  const pending = { target: "result" };
  let state = run({ type: "open" }, { type: "copy", feedback: pending });
  state = reducePanel(state, { type: "copyExpired", pending: { target: "result" } });
  assert.equal(state.panel.copy, pending);
  state = reducePanel(state, { type: "copyExpired", pending });
  assert.equal(state.panel.copy, null);
});

test("多轮起草工作区投影：单一状态所有者、视图互斥、关闭可恢复第 3 轮检查点、切聊天隔离", () => {
  const target = { provider: "demo", model: "chat", bindingVersion: "v1" };
  const brief = { goal: "读懂项目", stage: "explore", deliverable: "提示词", items: [] };
  const clarify = (q) => ({ kind: "clarify", brief, questions: [{ type: "single", question: q, impact: "范围", options: ["A", "B"] }] });
  const draftRes = (body) => ({ kind: "draft", brief, body, assumptions: [] });

  let wsA = createDraftWorkspace({ instanceId: "i1", chatId: "chat-a", entryGeneration: 1 }, "", { target });
  wsA = editDraftWorkspace(wsA, { type: "idea", value: "聊天A需求" });

  function assertUniqueView(view, expectedKind, expectedScreen) {
    assert.equal(view.kind, expectedKind);
    const activeFlags = [
      view.showMenu && expectedKind !== "error",
      view.showDraft,
      view.showCheckReport,
      view.showCheckRevision,
      view.showTemplateResult,
      view.kind === "done",
    ].filter(Boolean);
    assert.ok(activeFlags.length <= 1, `expected at most one active view surface, got ${JSON.stringify(view)}`);
    if (expectedScreen) {
      assert.equal(view.draftView?.screen, expectedScreen);
    } else {
      assert.equal(view.draftView, undefined);
    }
  }

  let state = run({ type: "draftWorkspaceOpen", workspace: wsA });
  assertUniqueView(selectPanelView(state), "draft", "idea");
  assert.strictEqual(state.draftWorkspace, wsA);

  // 推进到第 3 轮检查点
  const p0 = prepareDraftTurn(wsA, { action: "start", mode: "smart" });
  wsA = commitDraftTurn(p0.session, p0.guard, clarify("Q1")).session;
  for (let i = 1; i <= 3; i++) {
    wsA = editDraftWorkspace(wsA, { type: "toggleOption", questionId: wsA.questions[0].id, option: "A" });
    const pi = prepareDraftTurn(wsA, { action: "answer", mode: "smart" });
    wsA = commitDraftTurn(pi.session, pi.guard, clarify(`Q${i + 1}`)).session;
  }
  state = reducePanel(state, { type: "draftWorkspaceSync", workspace: wsA });
  assertUniqueView(selectPanelView(state), "draft", "checkpoint");
  assert.equal(selectPanelView(state).draftView.roundCount, 3);

  // 关闭面板只隐藏（draftWorkspaceHide），不销毁第 3 轮检查点；重开恢复原检查点
  state = reducePanel(state, { type: "draftWorkspaceHide" });
  assertUniqueView(selectPanelView(state), "closed");
  assert.strictEqual(state.draftWorkspace, wsA);
  state = reducePanel(state, { type: "draftWorkspaceReopen" });
  assertUniqueView(selectPanelView(state), "draft", "checkpoint");
  assert.equal(selectPanelView(state).draftView.roundCount, 3);

  // 在途与取消回到发起视图
  state = reducePanel(state, { type: "draftGenerating" });
  const busyView = selectPanelView(state);
  assert.equal(busyView.waiting, true);
  assert.equal(busyView.busyKey, "ai.draft.generating");
  state = reducePanel(state, { type: "draftSettled" });
  assertUniqueView(selectPanelView(state), "draft", "checkpoint");

  // 切换聊天隔离临时态（check/replacement/error/template/save）
  let wsB = createDraftWorkspace({ instanceId: "i1", chatId: "chat-b", entryGeneration: 2 }, "", { target });
  wsB = editDraftWorkspace(wsB, { type: "idea", value: "聊天B需求" });
  const pb = prepareDraftTurn(wsB, { action: "start", mode: "direct" });
  wsB = commitDraftTurn(pb.session, pb.guard, draftRes("聊天B正文")).session;
  state = reducePanel(state, { type: "error", errorKey: "ai.timeout" });
  state = reducePanel(state, { type: "draftWorkspaceSwitch", workspace: wsB });
  assert.equal(selectPanelView(state).errorKey, null);
  assert.equal(state.check, null);
  assert.equal(state.template, null);
  assert.equal(state.save, undefined);
  assertUniqueView(selectPanelView(state), "draft", "result");
  assert.equal(selectPanelView(state).draftView.body, "聊天B正文");

  // 切换到无草稿的聊天进入菜单；清空后不留旧 draftWorkspace
  state = reducePanel(state, { type: "draftWorkspaceSwitch", workspace: null });
  assertUniqueView(selectPanelView(state), "menu");
  assert.equal(state.draftWorkspace, null);

  // 取消在途草稿请求回到原屏幕
  let inflight = editDraftWorkspace(wsA, { type: "continueCheckpoint" });
  inflight = editDraftWorkspace(inflight, { type: "toggleOption", questionId: inflight.questions[0].id, option: "A" });
  const p4 = prepareDraftTurn(inflight, { action: "answer", mode: "smart" });
  state = reducePanel(state, { type: "draftWorkspaceOpen", workspace: p4.session });
  assert.equal(selectPanelView(state).draftView.screen, "questions");
  const cancelled = cancelDraftTurn(p4.session, p4.guard.requestId);
  state = reducePanel(state, { type: "draftWorkspaceSync", workspace: cancelled });
  assertUniqueView(selectPanelView(state), "draft", "questions");

  // stopped 屏幕投影
  const pStop = prepareDraftTurn(cancelled, { action: "answer", mode: "smart" });
  const stoppedWs = commitDraftTurn(pStop.session, pStop.guard, { kind: "reviewed", brief, reason: "无新进展" }).session;
  state = reducePanel(state, { type: "draftWorkspaceSync", workspace: stoppedWs });
  assertUniqueView(selectPanelView(state), "draft", "stopped");
  assert.equal(selectPanelView(state).draftView.reason, "无新进展");

  // draftReport 与 template 视图下 draftView 为 undefined
  const checkedWsA = recordDraftCheck(wsB, { generationId: wsB.result.generationId, body: wsB.body }, report);
  state = reducePanel(state, { type: "draftWorkspaceOpen", workspace: wsB });
  state = reducePanel(state, { type: "draftWorkspaceChecked", workspace: checkedWsA });
  assertUniqueView(selectPanelView(state), "report");
  assert.equal(selectPanelView(state).draftView, undefined);
  state = reducePanel(state, { type: "templateCreated", session: template });
  assertUniqueView(selectPanelView(state), "template");
  assert.equal(selectPanelView(state).draftView, undefined);

  // 显式清理工作区
  state = reducePanel(state, { type: "draftWorkspaceClear" });
  assertUniqueView(selectPanelView(state), "menu");
  assert.equal(state.draftWorkspace, null);

  // draftSearching 与 draftGenerating 一致：清除上一轮 request.errorKey
  state = reducePanel(state, { type: "draftWorkspaceOpen", workspace: wsA });
  state = reducePanel(state, { type: "error", errorKey: "ai.timeout" });
  assert.equal(selectPanelView(state).errorKey, "ai.timeout");
  state = reducePanel(state, { type: "draftSearching" });
  assert.equal(selectPanelView(state).busyKey, "ai.draft.searching");
  assert.equal(selectPanelView(state).errorKey, null);
});

test("10 draftWorkspace 检查报告 → 返回 → 重开旧报告 → 模板增强 → 存库 → 隐藏均不丢会话且视图互斥", () => {
  const target = { provider: "demo", model: "chat", bindingVersion: "v1" };
  const brief = { goal: "写方案", stage: "plan", deliverable: "提示词", items: [] };
  let ws = createDraftWorkspace({ instanceId: "i1", chatId: "chat-a", entryGeneration: 1 }, "", { target });
  ws = editDraftWorkspace(ws, { type: "idea", value: "方案需求" });
  const p = prepareDraftTurn(ws, { action: "start", mode: "direct" });
  ws = commitDraftTurn(p.session, p.guard, { kind: "draft", brief, body: "初始稿", assumptions: [] }).session;

  let state = run({ type: "draftWorkspaceOpen", workspace: ws });
  // 发起起草检查
  state = reducePanel(state, { type: "requestStart", mode: "check", source: "draft", snapshot: ws.body, keepVars: false });
  assert.equal(selectPanelView(state).kind, "working");
  assert.equal(selectPanelView(state).busyKey, "ai.checking");
  assert.strictEqual(state.draftWorkspace, ws);

  // 检查成功进入 draftReport
  const checkedWs = recordDraftCheck(ws, { generationId: ws.result.generationId, body: ws.body }, { findings: [{ quote: "初始", issue: "泛", suggestion: "具体化。" }] });
  state = reducePanel(state, { type: "draftWorkspaceChecked", workspace: checkedWs });
  let view = selectPanelView(state);
  assert.equal(view.kind, "report");
  assert.equal(view.reportOwner, "draft-check");
  assert.equal(view.showDraft, false);
  assert.equal(view.draftView, undefined);
  assert.strictEqual(state.draftWorkspace, checkedWs);

  // 返回起草再重开已有报告
  state = reducePanel(state, { type: "backToDraft" });
  assert.equal(selectPanelView(state).kind, "draft");
  state = reducePanel(state, { type: "draftReport" });
  assert.equal(selectPanelView(state).kind, "report");
  assert.equal(selectPanelView(state).reportOwner, "draft-check");

  // 发起模板增强（重开报告不改写最近一次请求来源）→ 进入模板 → 存库（saving 无取消/关闭）
  state = reducePanel(state, { type: "requestStart", mode: "template", source: "draft", snapshot: ws.body, keepVars: false });
  state = reducePanel(state, { type: "templateCreated", session: template });
  view = selectPanelView(state);
  assert.equal(view.kind, "template");
  assert.equal(view.showTemplateResult, true);
  assert.equal(view.showDraft, false);
  assert.strictEqual(state.draftWorkspace, checkedWs);

  state = reducePanel(state, { type: "saveStart" });
  view = selectPanelView(state);
  assert.equal(view.kind, "working");
  assert.equal(view.busyKey, "ai.saving");
  assert.equal(view.headerAction, null);
  assert.equal(view.settled, false);

  state = reducePanel(state, { type: "saveSettled", result: { kind: "saved", prompt: {}, evicted: false } });
  assert.equal(selectPanelView(state).kind, "template");
  assert.strictEqual(state.draftWorkspace, checkedWs);

  // 隐藏清理瞬态模板/存库/填窗，但保留 draftWorkspace
  state = reducePanel(state, { type: "fillTarget", value: "x" });
  state = reducePanel(state, { type: "draftWorkspaceHide" });
  assert.equal(selectPanelView(state).kind, "closed");
  assert.equal(state.template, null);
  assert.equal(state.save, undefined);
  assert.equal(state.panel.fillTarget, null);
  assert.strictEqual(state.draftWorkspace, checkedWs);

  // 重开直接回到起草结果
  state = reducePanel(state, { type: "draftWorkspaceReopen" });
  assert.equal(selectPanelView(state).kind, "draft");
  assert.equal(selectPanelView(state).draftView.screen, "result");
});
