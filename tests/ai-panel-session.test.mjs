/**
 * Composer AI 面板会话的 interface 测试：意图 × 相位 → state / view。
 * 不渲染、不 mock fetch；只验证「状态怎么变」与「屏幕怎么判」。
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialPanelState, reducePanel, selectPanelView, panelWanted,
} from "../src/client/utils/ai-panel-session.ts";
import { startCheck, beginCheckRevision } from "../src/client/utils/check-revision.ts";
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

test("新请求清上一轮结果", () => {
  const state = run(
    { type: "open" },
    { type: "polishDone", text: "旧结果" },
    { type: "requestStart", mode: "polish", snapshot: "草稿", keepVars: true },
  );
  assert.equal(state.result, null, "上一轮的润色结果必须清掉");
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
    { type: "requestStart", mode: "check", snapshot: "草稿", keepVars: false, check: { session: check, owner: "owner-a" } },
  );
  assert.equal(selectPanelView(state).kind, "working");

  state = reducePanel(state, { type: "checkEdited", edit: { type: "reported", report: { findings: [finding] } } });
  state = reducePanel(state, { type: "checkEdited", edit: { type: "select", index: 0, selected: true } });
  let view = selectPanelView(state);
  assert.equal(view.kind, "report");
  assert.equal(view.showCheckReport, true);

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
});

test("取消与失败回到菜单或错误屏", () => {
  const cancelled = run(
    { type: "open" },
    { type: "requestStart", mode: "check", snapshot: "草稿", keepVars: false },
    { type: "requestCancel" },
  );
  assert.equal(selectPanelView(cancelled).kind, "menu");
  assert.equal(cancelled.check, null);

  const failed = run(
    { type: "open" },
    { type: "requestStart", mode: "check", snapshot: "草稿", keepVars: false },
    { type: "requestFail", errorKey: "ai.timeout" },
  );
  const view = selectPanelView(failed);
  assert.equal(view.kind, "error");
  assert.equal(view.showMenu, true);
  assert.equal(view.errorKey, "ai.timeout");
});

test("存库：saving 可见且不算 settled，saveFailed 保留可编辑稿，saved 切标题", () => {
  let state = run(
    { type: "open" },
    { type: "requestStart", mode: "template", snapshot: "原文", keepVars: false },
    { type: "templateCreated", session: template },
  );
  state = reducePanel(state, { type: "draftChanged", value: true });
  assert.equal(selectPanelView(state).showDraftChanged, false, "编辑模板时由模板内部提示");
  assert.equal(selectPanelView(state).kind, "template");
  assert.equal(selectPanelView(state).showRefined, true);
  assert.equal(selectPanelView(state).settled, true);

  state = reducePanel(state, { type: "saveStart" });
  const saving = selectPanelView(state);
  assert.equal(saving.busyKey, "ai.saving");
  assert.equal(saving.headerAction, null);
  assert.equal(saving.waiting, false);
  assert.equal(saving.settled, false, "浮层外点击不得关闭正在写的库");
  assert.equal(saving.showTemplateResult, false);
  assert.equal(saving.showDraftChanged, false);

  state = reducePanel(state, { type: "saveSettled", result: { kind: "saveFailed", reason: "x" } });
  assert.equal(selectPanelView(state).showRefined, true, "失败仍可继续编辑");
  assert.equal(selectPanelView(state).settled, true);

  state = reducePanel(state, { type: "saveSettled", result: { kind: "saved", prompt: {}, evicted: false } });
  const view = selectPanelView(state);
  assert.equal(view.showRefined, false);
  assert.equal(view.dialogLabelKey, "ai.saved");
});

test("关闭清空全部业务切片", () => {
  const state = run(
    { type: "open" },
    { type: "requestStart", mode: "template", snapshot: "草稿", keepVars: true },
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

test("复制回执与过期只认自己那一次点击", () => {
  const pending = { target: "result" };
  let state = run({ type: "open" }, { type: "copy", feedback: pending });
  state = reducePanel(state, { type: "copySettled", pending: { target: "result" }, label: "ai.copied" });
  assert.equal(state.panel.copy, pending, "新对象不是同一次点击，不得改写");
  state = reducePanel(state, { type: "copySettled", pending, label: "ai.copyFail" });
  assert.equal(state.panel.copy.label, "ai.copyFail");
  const settled = state.panel.copy;
  state = reducePanel(state, { type: "copyExpired", pending: { target: "result" } });
  assert.equal(state.panel.copy, settled);
  state = reducePanel(state, { type: "copyExpired", pending: settled });
  assert.equal(state.panel.copy, null);
});

test("waiting / settled / showCheck 等派生开关只来自视图", () => {
  const check = startCheck(baseline);
  let state = run(
    { type: "open" },
    { type: "requestStart", mode: "check", snapshot: "草稿", keepVars: false, check: { session: check, owner: "o" } },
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

  state = reducePanel(state, { type: "checkAbandoned" });
  assert.equal(selectPanelView(state).kind, "menu");
  assert.equal(state.check, null);
});
