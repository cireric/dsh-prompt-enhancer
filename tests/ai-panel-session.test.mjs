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
import { createDraftSession } from "../src/client/utils/draft-session.ts";
import { createTemplateRefinement } from "../src/client/utils/template-refine-session.ts";

const report = { findings: [] };
const revision = { body: "改稿", pending: [] };
const template = createTemplateRefinement("原文", { title: "t", tags: [], summary: "", body: "正文", suggestions: [] });
const baseline = { draft: "草稿", draftRev: 1 };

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

test("新请求清上一轮结果，但保留起草会话", () => {
  const draft = createDraftSession("草稿");
  const state = run(
    { type: "open" },
    { type: "draftStarted", session: draft },
    { type: "polishDone", text: "旧结果" },
    { type: "requestStart", mode: "polish", source: "composer", snapshot: "草稿", keepVars: true },
  );
  assert.equal(state.result, null, "上一轮的润色结果必须清掉");
  assert.equal(state.draft?.session, draft, "起草会话不随新请求清空");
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

test("起草来源的取消回到起草表单，不回到菜单", () => {
  const draft = createDraftSession("草稿");
  const state = run(
    { type: "open" },
    { type: "draftStarted", session: draft },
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
  const draft = createDraftSession("草稿");
  let state = run(
    { type: "open" },
    { type: "draftStarted", session: draft },
    { type: "requestStart", mode: "check", source: "draft", snapshot: "草稿", keepVars: false },
    { type: "draftChecked", edit: { type: "checked", snapshot: { body: "草稿", generatedFrom: {} }, report } },
  );
  const view = selectPanelView(state);
  assert.equal(view.kind, "report");
  assert.equal(view.reportOwner, "draft-check");
  assert.equal(state.panel.phase, "draftReport");
});

test("生成可取消并计时；首次存库与写回重试只显示进度", () => {
  const start = { type: "requestStart", mode: "template", source: "draft", snapshot: "原文", keepVars: false };
  let state = run({ type: "draftStarted", session: createDraftSession("原文") }, start);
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
  const draft = createDraftSession("草稿");
  const state = run(
    { type: "open" },
    { type: "draftStarted", session: draft },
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
  const draft = createDraftSession("草稿");
  let state = run(
    { type: "open" },
    { type: "draftStarted", session: draft },
    { type: "error", errorKey: "ai.timeout" },
    { type: "draftGenerating" },
  );
  assert.equal(state.request?.errorKey, null, "生成开始即清错误");
  assert.equal(selectPanelView(state).busyKey, "ai.draft.generating");
  state = reducePanel(state, { type: "draftAbandoned" });
  assert.equal(selectPanelView(state).kind, "menu");
  assert.equal(state.draft, null);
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
