import assert from "node:assert/strict";
import test from "node:test";
import { DRAFT_FEEDBACK_MAX_LENGTH } from "../src/types.ts";
import {
  createDraftWorkspace, editDraftWorkspace, prepareDraftTurn, commitDraftTurn,
  cancelDraftTurn, failDraftTurn, prepareDraftRetry,
  inspectDraftConflicts, adoptOldDraft,
  recordDraftCheck, isWorkspaceCheckStale, canApplyWorkspaceCheckSuggestion,
  deriveWorkspaceEffectiveConstraints,
  authorizeDraftTarget, clearDraftTarget, rebindWorkspaceEntry, canFillWorkspaceExample,
  authorizeChatFragments, revokeDraftAuthorization, reauthorizeDraftBody, needsBodyReauthorization,
  projectDraftCheckPayload, projectDraftRefinePayload,
  createDraftWorkspaceStore, putWorkspace, getWorkspace, abandonWorkspace,
  disposeInstanceWorkspaces,
  effectiveExecutorOf,
} from "../src/client/utils/draft-session.ts";
import { projectCorrectionTargets, projectStoppedDirectIntent } from "../src/client/utils/draft-view.ts";
import { acceptDraftTurnCandidate, readDraftTurn, readDraftCheckRequest, readDraftRefineRequest, matchesDraftQuestions } from "../src/host/draft.ts";

// ── 多轮纯起草会话（06-session） ────────────────────────────────────────────

const wsTarget = { provider: "demo", model: "chat", bindingVersion: "v1" };
const wsScope = { instanceId: "inst-1", chatId: "chat-a", entryGeneration: 1 };
const wsBrief = (goal = "理解项目", items = []) => ({
  goal,
  stage: "explore",
  deliverable: "可执行提示词",
  items,
});
const makeChoice = (q, opts = ["中文", "英文"], type = "single", recommendation) => ({
  type,
  question: q,
  impact: `影响：${q}`,
  options: opts,
  ...(recommendation ? { recommendation } : {}),
});
const makeTextQ = (q) => ({ type: "text", question: q, impact: `影响：${q}` });
const makeClarify = (questions, brief = wsBrief()) => ({ kind: "clarify", brief, questions });
const makeDraft = (body = "正式提示词正文", brief = wsBrief(), extra = {}) => ({
  kind: "draft",
  brief,
  body,
  assumptions: [],
  ...extra,
});
const makeReviewed = (reason = "无进一步信息增益", brief = wsBrief()) => ({
  kind: "reviewed",
  brief,
  reason,
});

function newWorkspace(idea = "帮我做一个仓库阅读助手", options = {}) {
  let ws = createDraftWorkspace(options.scope ?? wsScope, options.composer ?? "", {
    sessionId: options.sessionId,
    target: options.target ?? wsTarget,
  });
  if (idea) ws = editDraftWorkspace(ws, { type: "idea", value: idea });
  return ws;
}

function submitAndCommit(ws, intent, result) {
  const prep = prepareDraftTurn(ws, intent);
  assert.equal(prep.ok, true, `prepare failed: ${JSON.stringify(prep)}`);
  assert.deepEqual(readDraftTurn(prep.request), { ok: true, value: prep.request });
  if (intent.action === "answer" && prep.request.turn.answers.length > 0) {
    assert.equal(matchesDraftQuestions(prep.request.turn.answers, prep.session.questions), true);
  }
  const committed = commitDraftTurn(prep.session, prep.guard, result);
  assert.equal(committed.ok, true, `commit failed: ${JSON.stringify(committed)}`);
  return { session: committed.session, request: prep.request, guard: prep.guard, prep };
}

function answerFirstQuestion(ws, patch) {
  const q = ws.questions[0];
  assert.ok(q, "expected at least one shown question");
  if (patch.selected !== undefined) {
    for (const option of patch.selected) {
      ws = editDraftWorkspace(ws, { type: "toggleOption", questionId: q.id, option });
    }
  }
  if (patch.text !== undefined) {
    ws = editDraftWorkspace(ws, { type: "answerText", questionId: q.id, text: patch.text });
  }
  return ws;
}

test("多轮会话：第 3、6 轮检查点暂存问题，选择继续不调模型，已充分直接出稿", () => {
  let ws = newWorkspace("做需求梳理");
  ws = submitAndCommit(ws, { action: "start", mode: "smart" }, makeClarify([makeChoice("第1轮？")])).session;
  assert.equal(ws.roundCount, 0);
  assert.equal(ws.step, "questions");

  for (let r = 1; r <= 2; r++) {
    ws = answerFirstQuestion(ws, { selected: ["中文"] });
    ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeClarify([makeChoice(`第${r + 1}轮？`)])).session;
    assert.equal(ws.roundCount, r);
    assert.equal(ws.step, "questions");
  }

  // 第 3 轮返回 clarify → 进入 checkpoint，暂存问题，不自动进入第 4 轮
  ws = answerFirstQuestion(ws, { selected: ["英文"] });
  const r3 = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeClarify([makeChoice("第4轮？")]));
  ws = r3.session;
  assert.equal(ws.roundCount, 3);
  assert.equal(ws.step, "checkpoint");
  assert.equal(ws.questions.length, 0);
  assert.equal(ws.checkpoint?.stagedQuestions.length, 1);
  assert.equal(ws.checkpoint?.stagedQuestions[0].question, "第4轮？");

  // 重复提交同一轮次 guard 被拒（stale-guard），且即便携带同 turn.id 的新 guard 也被 duplicate-turn 拦截
  const dup = commitDraftTurn(ws, r3.guard, makeClarify([makeChoice("重复？")]));
  assert.deepEqual(dup, { ok: false, code: "stale-guard" });
  const forcedDupPrep = prepareDraftTurn(
    { ...ws, step: "questions", questions: r3.prep.session.questions, answerDrafts: r3.prep.session.answerDrafts, currentTurnId: r3.request.turn.id, checkpoint: undefined },
    { action: "answer", mode: "smart" },
  );
  assert.equal(forcedDupPrep.ok, true);
  assert.deepEqual(commitDraftTurn(forcedDupPrep.session, forcedDupPrep.guard, makeClarify([makeChoice("重复轮？")])), { ok: false, code: "duplicate-turn" });
  assert.equal(ws.roundCount, 3);

  // 继续检查点：展开暂存问题，无模型调用
  ws = editDraftWorkspace(ws, { type: "continueCheckpoint" });
  assert.equal(ws.step, "questions");
  assert.equal(ws.checkpoint, undefined);
  assert.equal(ws.questions[0].question, "第4轮？");
  assert.equal(ws.roundCount, 3);

  // 第 4、5 轮
  ws = answerFirstQuestion(ws, { selected: ["中文"] });
  ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeClarify([makeChoice("第5轮？")])).session;
  ws = answerFirstQuestion(ws, { selected: ["中文"] });
  ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeClarify([makeChoice("第6轮？")])).session;
  assert.equal(ws.roundCount, 5);

  // 第 6 轮返回 clarify → 再次进入检查点
  ws = answerFirstQuestion(ws, { selected: ["中文"] });
  ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeClarify([makeChoice("第7轮？")])).session;
  assert.equal(ws.roundCount, 6);
  assert.equal(ws.step, "checkpoint");

  // 已充分：第 3 轮直接返回 draft 时跳过检查点
  let suff = newWorkspace("简洁任务");
  suff = submitAndCommit(suff, { action: "start", mode: "smart" }, makeClarify([makeChoice("Q1")])).session;
  suff = answerFirstQuestion(suff, { selected: ["中文"] });
  suff = submitAndCommit(suff, { action: "answer", mode: "smart" }, makeClarify([makeChoice("Q2")])).session;
  suff = answerFirstQuestion(suff, { selected: ["中文"] });
  suff = submitAndCommit(suff, { action: "answer", mode: "smart" }, makeClarify([makeChoice("Q3")])).session;
  suff = answerFirstQuestion(suff, { selected: ["中文"] });
  suff = submitAndCommit(suff, { action: "answer", mode: "smart" }, makeDraft("第三轮直接出稿")).session;
  assert.equal(suff.roundCount, 3);
  assert.equal(suff.step, "result");
  assert.equal(suff.checkpoint, undefined);
  assert.equal(suff.body, "第三轮直接出稿");
});

test("多轮会话：单/多选与补充、推荐不预选、部分与全空直出、无进展停止", () => {
  let ws = newWorkspace("制定学习计划");
  const q1 = makeChoice("偏好方式？", ["阅读", "视频", "实战"], "multiple", { option: "实战", reason: "上手快" });
  const q2 = makeTextQ("每天可用时间？");
  ws = submitAndCommit(ws, { action: "start", mode: "smart" }, makeClarify([q1, q2])).session;
  // 推荐不预选
  assert.deepEqual(ws.answerDrafts[ws.questions[0].id], { selected: [], text: "" });
  assert.equal(prepareDraftTurn(ws, { action: "answer", mode: "smart" }).ok, false);

  // 问题页全空直出：不带 finishOnly
  const emptyDirect = prepareDraftTurn(ws, { action: "answer", mode: "direct" });
  assert.equal(emptyDirect.ok, true);
  assert.equal(emptyDirect.request.turn.finishOnly, undefined);
  assert.deepEqual(emptyDirect.request.turn.answers, []);
  assert.deepEqual(readDraftTurn(emptyDirect.request), { ok: true, value: emptyDirect.request });

  // 多选 + 补充文字，第二题留空（部分提交）
  const id0 = ws.questions[0].id;
  ws = editDraftWorkspace(ws, { type: "toggleOption", questionId: id0, option: "阅读" });
  ws = editDraftWorkspace(ws, { type: "toggleOption", questionId: id0, option: "实战" });
  ws = editDraftWorkspace(ws, { type: "toggleOption", questionId: id0, option: "伪造选项" }); // 忽略非法选项
  ws = editDraftWorkspace(ws, { type: "answerText", questionId: id0, text: "周末集中练" });
  assert.deepEqual(ws.answerDrafts[id0], { selected: ["阅读", "实战"], text: "周末集中练" });

  // 单选切换会替换旧选中项；再点同项取消选择
  let singleWs = newWorkspace("单选测试");
  singleWs = submitAndCommit(singleWs, { action: "start", mode: "smart" }, makeClarify([makeChoice("语言？", ["中文", "英文"], "single")])).session;
  const sid = singleWs.questions[0].id;
  singleWs = editDraftWorkspace(singleWs, { type: "toggleOption", questionId: sid, option: "中文" });
  singleWs = editDraftWorkspace(singleWs, { type: "toggleOption", questionId: sid, option: "英文" });
  assert.deepEqual(singleWs.answerDrafts[sid].selected, ["英文"]);
  singleWs = editDraftWorkspace(singleWs, { type: "toggleOption", questionId: sid, option: "英文" });
  assert.deepEqual(singleWs.answerDrafts[sid].selected, []);

  // 部分回答 smart 提交 → 返回 reviewed 无进展停止
  const stopped = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeReviewed("没有新的信息增益"));
  assert.equal(stopped.request.turn.answers.length, 1);
  assert.deepEqual(stopped.request.turn.answers[0].selected, ["阅读", "实战"]);
  assert.equal(stopped.session.step, "stopped");
  assert.equal(stopped.session.roundCount, 1);

  // 无进展后直出带 finishOnly 且不重复计轮
  const finishPrep = prepareDraftTurn(stopped.session, { action: "answer", mode: "direct" });
  assert.equal(finishPrep.ok, true);
  assert.equal(finishPrep.request.turn.finishOnly, true);
  assert.deepEqual(finishPrep.request.turn.answers, []);
  assert.equal(finishPrep.request.turn.id, stopped.request.turn.id);
  const finished = commitDraftTurn(finishPrep.session, finishPrep.guard, makeDraft("结束直出正文"));
  assert.equal(finished.ok, true);
  assert.equal(finished.session.roundCount, 1);
  assert.equal(finished.session.step, "result");
});

test("多轮会话：取消和失败保留已填内容，重试不重复计数且保留 direct/finishOnly 意图", () => {
  let ws = newWorkspace("排查线上问题");
  ws = submitAndCommit(ws, { action: "start", mode: "smart" }, makeClarify([makeChoice("Q1")])).session;
  ws = answerFirstQuestion(ws, { selected: ["中文"] });
  ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeClarify([makeChoice("Q2")])).session;
  ws = answerFirstQuestion(ws, { selected: ["中文"] });
  ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeClarify([makeChoice("Q3")])).session;
  ws = answerFirstQuestion(ws, { selected: ["英文"], text: "优先中文术语" });

  // 取消不计数，保留填写
  const p1 = prepareDraftTurn(ws, { action: "answer", mode: "smart" });
  assert.equal(p1.ok, true);
  const cancelled = cancelDraftTurn(p1.session, p1.guard.requestId);
  assert.equal(cancelled.roundCount, 2);
  assert.equal(cancelled.step, "questions");
  assert.deepEqual(cancelled.answerDrafts[ws.questions[0].id], { selected: ["英文"], text: "优先中文术语" });

  // 迟到回执失效
  assert.equal(commitDraftTurn(cancelled, p1.guard, makeClarify([makeChoice("迟到？")])).ok, false);

  // 失败后重试保留原意图，成功只加一
  const p2 = prepareDraftTurn(cancelled, { action: "answer", mode: "smart" });
  assert.equal(p2.ok, true);
  const failed = failDraftTurn(p2.session, p2.guard, "timeout");
  assert.equal(failed.roundCount, 2);
  const retry = prepareDraftRetry(failed);
  assert.equal(retry.ok, true);
  assert.equal(retry.request.mode, "smart");
  assert.deepEqual(retry.request.turn.answers[0].selected, ["英文"]);
  const ok3 = commitDraftTurn(retry.session, retry.guard, makeClarify([makeChoice("Q4")]));
  assert.equal(ok3.ok, true);
  assert.equal(ok3.session.roundCount, 3);
  assert.equal(ok3.session.step, "checkpoint");

  // 检查点直出失败回原位，重试仍为 finishOnly direct
  const cpDirect = prepareDraftTurn(ok3.session, { action: "answer", mode: "direct" });
  assert.equal(cpDirect.ok, true);
  assert.equal(cpDirect.request.turn.finishOnly, true);
  const cpFailed = failDraftTurn(cpDirect.session, cpDirect.guard, "timeout");
  assert.equal(cpFailed.step, "checkpoint");
  assert.equal(cpFailed.roundCount, 3);
  const cpRetry = prepareDraftRetry(cpFailed);
  assert.equal(cpRetry.ok, true);
  assert.equal(cpRetry.request.mode, "direct");
  assert.equal(cpRetry.request.turn.finishOnly, true);
  const cpOk = commitDraftTurn(cpRetry.session, cpRetry.guard, makeDraft("检查点重试成功"));
  assert.equal(cpOk.ok, true);
  assert.equal(cpOk.session.step, "result");
  assert.equal(cpOk.session.roundCount, 3);
});

test("修正云端为离线：关联 AWS 失效待复核，独立语言保留；未选不等于否决，否决不复活", () => {
  let ws = newWorkspace("搭建知识库");
  const cloudQ = makeChoice("部署环境？", ["云端", "离线"], "single");
  const langQ = makeChoice("输出语言？", ["中文", "英文"], "single");
  ws = submitAndCommit(ws, { action: "start", mode: "smart" }, makeClarify([cloudQ, langQ])).session;
  const [qCloud, qLang] = ws.questions;
  ws = editDraftWorkspace(ws, { type: "toggleOption", questionId: qCloud.id, option: "云端" });
  ws = editDraftWorkspace(ws, { type: "toggleOption", questionId: qLang.id, option: "中文" });
  ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeDraft("使用云端和中文。")).session;

  const cloudEv = ws.evidence.find((e) => e.id === qCloud.id);
  const langEv = ws.evidence.find((e) => e.id === qLang.id);
  assert.ok(cloudEv && langEv);
  // 未选「离线」不会生成否决记录
  assert.equal(ws.evidence.some((e) => e.origin === "rejection"), false);

  // 添加依赖云端的 AWS 选项，以及一条明确否决
  ws = editDraftWorkspace(ws, {
    type: "addEvidence",
    entry: { id: "ev-aws", origin: "requirement", text: "托管在 AWS S3", dependsOn: [cloudEv.id] },
  });
  ws = editDraftWorkspace(ws, {
    type: "addEvidence",
    entry: { id: "ev-no-plugin", origin: "rejection", text: "不要引入第三方付费插件" },
  });

  const draftReqRev = ws.result.requirementsRevision;
  const corrPrep = prepareDraftTurn(ws, {
    action: "correct",
    mode: "smart",
    correction: { replaces: { id: cloudEv.id }, text: "完全离线" },
  });
  assert.equal(corrPrep.ok, true);
  assert.deepEqual(readDraftTurn(corrPrep.request), { ok: true, value: corrPrep.request });
  // 即使 brief 为空，明确否决仍独立投影在 evidence 中
  assert.equal(corrPrep.request.input.evidence.some((e) => e.id === "ev-no-plugin" && e.origin === "rejection"), true);

  const corr = commitDraftTurn(
    corrPrep.session,
    corrPrep.guard,
    makeReviewed("已将部署环境改为完全离线，需复核 AWS 依赖"),
  );
  assert.equal(corr.ok, true);
  ws = corr.session;

  assert.equal(ws.evidence.find((e) => e.id === cloudEv.id).status, "superseded");
  assert.equal(ws.evidence.find((e) => e.id === "ev-aws").status, "needs-review");
  assert.equal(ws.evidence.find((e) => e.id === langEv.id).status, "active");
  assert.equal(ws.evidence.find((e) => e.id === "ev-no-plugin").status, "active");
  // 旧稿仍可读且标记为已分叉
  assert.ok(ws.result);
  assert.equal(ws.result.requirementsRevision, draftReqRev);
  assert.ok(ws.requirementsRevision > draftReqRev);
  const viewing = editDraftWorkspace(ws, { type: "viewOldDraft" });
  assert.equal(viewing.viewingOldDraft, true);
  assert.equal(viewing.step, "result");
  assert.equal(viewing.body, "使用云端和中文。");
  assert.equal(editDraftWorkspace(viewing, { type: "exitOldDraft" }).viewingOldDraft, false);

  // 下次请求：旧云端与待复核 AWS 不再作为 active 命令发给模型，但否决依然保留不复活
  const regen = prepareDraftTurn(ws, { action: "regenerate", mode: "direct" });
  assert.equal(regen.ok, true);
  const projectedIds = regen.request.input.evidence.map((e) => e.id);
  assert.equal(projectedIds.includes(cloudEv.id), false);
  assert.equal(projectedIds.includes("ev-aws"), false);
  assert.equal(projectedIds.includes(langEv.id), true);
  assert.equal(projectedIds.includes("ev-no-plugin"), true);
});

test("第 5 轮改历史不重置轮数，第 6 轮触发检查点，局部引文保留同句约束，重复引文不猜位置", () => {
  let ws = newWorkspace("使用 React 构建前端，仅本地处理");
  ws = submitAndCommit(ws, { action: "start", mode: "smart" }, makeClarify([makeChoice("Q1")])).session;
  for (let i = 1; i <= 4; i++) {
    ws = answerFirstQuestion(ws, { selected: ["中文"] });
    ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeClarify([makeChoice(`Q${i + 1}`)])).session;
    if (i === 3) ws = editDraftWorkspace(ws, { type: "continueCheckpoint" });
  }
  // 第 5 轮回答完成
  ws = answerFirstQuestion(ws, { selected: ["中文"] });
  ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeClarify([makeChoice("Q6")])).session;
  assert.equal(ws.roundCount, 5);

  // 缺失引文拒绝
  const missingQuote = prepareDraftTurn(ws, {
    action: "correct",
    mode: "smart",
    correction: { replaces: { id: "idea", quote: "不存在的词" }, text: "Vue" },
  });
  assert.deepEqual(missingQuote, { ok: false, code: "quote-not-found" });

  // 同一句中只替换 React，仍保留「仅本地处理」
  ws = submitAndCommit(ws, {
    action: "correct",
    mode: "smart",
    correction: { replaces: { id: "idea", quote: "React" }, text: "Vue" },
  }, makeClarify([makeChoice("Q6-updated")])).session;
  assert.equal(ws.effectiveIdea, "使用 Vue 构建前端，仅本地处理");
  assert.equal(ws.idea, "使用 React 构建前端，仅本地处理");
  assert.equal(ws.roundCount, 5); // 不重置轮数

  // 第 6 轮回答完成 → 触发第 6 轮检查点
  ws = answerFirstQuestion(ws, { selected: ["中文"] });
  ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeClarify([makeChoice("Q7")])).session;
  assert.equal(ws.roundCount, 6);
  assert.equal(ws.step, "checkpoint");

  // 重复引文不猜位置
  let dupWs = newWorkspace("对比方案 A 和方案 A 的差异");
  dupWs = submitAndCommit(dupWs, { action: "start", mode: "smart" }, makeClarify([makeChoice("Q1")])).session;
  dupWs = submitAndCommit(dupWs, {
    action: "correct",
    mode: "smart",
    correction: { replaces: { id: "idea", quote: "方案 A" }, text: "方案 B" },
  }, makeReviewed("引文出现多次，需人工确认替换位置")).session;
  assert.equal(dupWs.effectiveIdea, "对比方案 A 和方案 A 的差异");
  assert.equal(dupWs.reviewItems.some((r) => r.sourceId === "idea" && r.reason === "ambiguous-quote"), true);
});

test("手改 Vue 后增加搜索不复活 React；S4.1 硬限制冲突与否定句误拦保护", () => {
  let ws = newWorkspace("搭建前端工具");
  const fwQ = makeChoice("框架？", ["React", "Vue"], "single");
  ws = submitAndCommit(ws, { action: "start", mode: "smart" }, makeClarify([fwQ])).session;
  const qId = ws.questions[0].id;
  ws = editDraftWorkspace(ws, { type: "toggleOption", questionId: qId, option: "React" });
  ws = editDraftWorkspace(ws, {
    type: "addEvidence",
    entry: { id: "ev-ro", origin: "requirement", text: "只读分析，禁止写入。", hard: true },
  });
  ws = editDraftWorkspace(ws, {
    type: "addEvidence",
    entry: { id: "ev-offline", origin: "requirement", text: "仅本地处理，禁止云端同步。", hard: true },
  });
  ws = submitAndCommit(
    ws,
    { action: "answer", mode: "smart" },
    makeDraft("使用 React 构建前端，只读分析，禁止写入。仅本地处理，禁止云端同步。"),
  ).session;

  // 否定句不误报冲突
  assert.equal(inspectDraftConflicts(ws).violations.length, 0);

  // 手改 React → Vue，并增加反馈「增加搜索」
  ws = editDraftWorkspace(ws, { type: "body", value: "使用 Vue 构建前端，只读分析，禁止写入。仅本地处理，禁止云端同步。" });
  ws = editDraftWorkspace(ws, { type: "feedback", value: "增加搜索" });

  // 取消改写不改原证据
  const revCancel = prepareDraftTurn(ws, { action: "revise", mode: "smart" });
  assert.equal(revCancel.ok, true);
  assert.deepEqual(readDraftTurn(revCancel.request), { ok: true, value: revCancel.request });
  // 发送载荷中不再包含被替换的 React，而带上 Vue
  assert.equal(revCancel.request.input.evidence.some((e) => e.id === qId), false);
  assert.equal(revCancel.request.input.evidence.some((e) => e.origin === "correction" && e.text.includes("Vue")), true);
  const afterCancel = cancelDraftTurn(revCancel.session, revCancel.guard.requestId);
  assert.equal(afterCancel.evidence.find((e) => e.id === qId).status, "active");

  // 改写成功后才正式取代 React
  const revOk = submitAndCommit(afterCancel, { action: "revise", mode: "smart" }, makeDraft("使用 Vue 构建前端并增加搜索，只读分析，禁止写入。仅本地处理，禁止云端同步。"));
  assert.equal(revOk.session.evidence.find((e) => e.id === qId).status, "superseded");
  assert.equal(revOk.session.evidence.some((e) => e.origin === "correction" && e.status === "active" && e.text.includes("Vue")), true);
  assert.equal(revOk.session.evidence.find((e) => e.id === "ev-ro").status, "active");

  // S4.1：删除硬限制 → 发改写复核提示但不撤销；正向写入/云端同步 → 报硬冲突
  const deletedRo = editDraftWorkspace(revOk.session, { type: "body", value: "使用 Vue 构建前端并增加搜索。" });
  const delReport = inspectDraftConflicts(deletedRo);
  assert.equal(delReport.warnings.some((w) => w.code === "hard-constraint-paraphrased" && w.sourceId === "ev-ro"), true);
  assert.equal(deletedRo.evidence.find((e) => e.id === "ev-ro").status, "active");

  const writeConflict = editDraftWorkspace(revOk.session, {
    type: "body",
    value: "使用 Vue 构建前端，把结果写入原数据库，并开启实时同步。仅本地处理。",
  });
  const conflictReport = inspectDraftConflicts(writeConflict);
  assert.equal(conflictReport.violations.some((v) => v.rule === "readonly-write-conflict"), true);
  assert.equal(conflictReport.violations.some((v) => v.rule === "offline-network-conflict"), true);

  // 收紧限制立即生效
  const tightened = editDraftWorkspace(revOk.session, { type: "tightenRestriction", text: "禁止联网" });
  assert.equal(tightened.evidence.some((e) => e.tightenedRestriction && e.hard && e.status === "active" && e.text === "禁止联网"), true);
});

test("explore 不直接换稿，后续 answer 充分时覆盖手改须确认，放弃探索保原稿与收紧限制", () => {
  let ws = newWorkspace("规划博客方案");
  ws = submitAndCommit(ws, { action: "start", mode: "direct" }, makeDraft("第一版博客提示词")).session;
  ws = editDraftWorkspace(ws, { type: "body", value: "第一版（已手改）" });
  ws = editDraftWorkspace(ws, { type: "tightenRestriction", text: "禁止使用付费服务" });

  // explore 本身拒绝 draft 候选
  const expPrep = prepareDraftTurn(ws, { action: "explore", mode: "smart" });
  assert.equal(expPrep.ok, true);
  assert.deepEqual(readDraftTurn(expPrep.request), { ok: true, value: expPrep.request });
  assert.deepEqual(commitDraftTurn(expPrep.session, expPrep.guard, makeDraft("越权换稿")), { ok: false, code: "schema-mismatch" });

  // explore 返回 clarify 进入独立探索组
  ws = commitDraftTurn(expPrep.session, expPrep.guard, makeClarify([makeChoice("目标读者？", ["开发者", "大众"])])).session;
  assert.equal(ws.step, "questions");
  assert.ok(ws.exploreGroup);
  assert.equal(ws.exploreGroup.roundCount, 0);
  assert.equal(ws.body, "第一版（已手改）");

  // 放弃探索：回原稿，临时探索不采纳，收紧限制仍生效
  const abandoned = editDraftWorkspace(editDraftWorkspace(ws, { type: "toggleOption", questionId: ws.questions[0].id, option: "开发者" }), { type: "abandonExplore" });
  assert.equal(abandoned.step, "result");
  assert.equal(abandoned.exploreGroup, undefined);
  assert.equal(abandoned.body, "第一版（已手改）");
  assert.equal(abandoned.evidence.some((e) => e.tightenedRestriction && e.status === "active"), true);

  // 探索后续 answer 返回 draft → 因有手改，挂起 pendingOverwrite 等确认
  ws = answerFirstQuestion(ws, { selected: ["开发者"] });
  const ansCommit = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeDraft("基于探索的新版提示词"));
  ws = ansCommit.session;
  assert.ok(ws.pendingOverwrite);
  assert.equal(ws.body, "第一版（已手改）");

  // 取消覆盖保留手改
  const kept = editDraftWorkspace(ws, { type: "cancelOverwrite" });
  assert.equal(kept.pendingOverwrite, undefined);
  assert.equal(kept.body, "第一版（已手改）");

  // 确认覆盖才替换正文
  const applied = editDraftWorkspace(ws, { type: "confirmOverwrite" });
  assert.equal(applied.pendingOverwrite, undefined);
  assert.equal(applied.body, "基于探索的新版提示词");
  assert.equal(applied.result.modelBody, "基于探索的新版提示词");
});

test("智能改写按实际返回的 draft/clarify 分流，取消与放弃区分；撤销后重生不带回反馈与专属回答但保留独立更正与收紧限制", () => {
  // 同一句反馈：返回 draft 时直接换稿
  let directRev = newWorkspace("写产品介绍");
  directRev = submitAndCommit(directRev, { action: "start", mode: "direct" }, makeDraft("初稿")).session;
  directRev = editDraftWorkspace(directRev, { type: "feedback", value: "重新定义目标" });
  directRev = submitAndCommit(directRev, { action: "revise", mode: "smart" }, makeDraft("直接改稿")).session;
  assert.equal(directRev.body, "直接改稿");
  assert.equal(directRev.reviseGroup, undefined);

  // 同一句反馈：返回 clarify 时进入 reviseGroup，持续携同一待办 revision ID
  let ws = newWorkspace("写产品介绍");
  ws = submitAndCommit(ws, { action: "start", mode: "direct" }, makeDraft("初稿")).session;
  ws = editDraftWorkspace(ws, { type: "feedback", value: "重新定义目标" });
  const revPrep = prepareDraftTurn(ws, { action: "revise", mode: "smart" });
  assert.equal(revPrep.ok, true);
  const revId = revPrep.request.revision.id;
  ws = commitDraftTurn(revPrep.session, revPrep.guard, makeClarify([makeChoice("面向哪类客户？", ["B端", "C端"])])).session;
  assert.equal(ws.step, "questions");
  assert.equal(ws.pendingRevision?.id, revId);
  assert.equal(ws.body, "初稿");
  // 未换稿前反馈不进入 active evidence
  assert.equal(ws.evidence.some((e) => e.id === revId && e.status === "active"), false);

  // 改写中取消请求 ≠ 放弃整次改写：取消回问题页并保留 pendingRevision
  ws = answerFirstQuestion(ws, { selected: ["B端"] });
  const midPrep = prepareDraftTurn(ws, { action: "answer", mode: "smart" });
  assert.equal(midPrep.ok, true);
  assert.equal(midPrep.request.revision.id, revId);
  ws = cancelDraftTurn(midPrep.session, midPrep.guard.requestId);
  assert.equal(ws.step, "questions");
  assert.equal(ws.pendingRevision?.id, revId);

  // 放弃整次改写：回原稿与未提交反馈，收紧限制保留
  const tightWs = editDraftWorkspace(ws, { type: "tightenRestriction", text: "禁止夸大宣传" });
  const abRev = editDraftWorkspace(tightWs, { type: "abandonRevise" });
  assert.equal(abRev.step, "result");
  assert.equal(abRev.body, "初稿");
  assert.equal(abRev.feedback, "重新定义目标");
  assert.equal(abRev.pendingRevision, undefined);
  assert.equal(abRev.evidence.some((e) => e.id === revId && e.status === "active"), false);
  assert.equal(abRev.evidence.some((e) => e.tightenedRestriction && e.text === "禁止夸大宣传" && e.status === "active"), true);

  // 正式完成改写澄清 → 一次合入反馈与专属回答，记录单层 undo
  const doneRev = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeDraft("B端产品介绍新版"));
  ws = doneRev.session;
  assert.equal(ws.step, "result");
  assert.equal(ws.body, "B端产品介绍新版");
  assert.equal(ws.pendingRevision, undefined);
  assert.equal(ws.evidence.filter((e) => e.id === revId && e.status === "active").length, 1);
  assert.ok(ws.undo);

  // 改写后新增独立修正和收紧限制，并手动改稿
  ws = editDraftWorkspace(ws, { type: "tightenRestriction", text: "必须标注数据来源" });
  ws = editDraftWorkspace(ws, {
    type: "addEvidence",
    entry: { id: "ev-indep", origin: "correction", text: "独立修正：语气克制" },
  });
  ws = editDraftWorkspace(ws, { type: "body", value: "B端产品介绍新版（手改）" });

  // 有手改时撤销须先确认，取消不动
  const askUndo = editDraftWorkspace(ws, { type: "requestUndo" });
  assert.equal(askUndo.pendingUndoConfirm, true);
  assert.equal(editDraftWorkspace(askUndo, { type: "cancelUndo" }).body, "B端产品介绍新版（手改）");

  const undone = editDraftWorkspace(askUndo, { type: "confirmUndo" });
  assert.equal(undone.undo, undefined);
  assert.equal(undone.body, "初稿");
  assert.equal(undone.feedback, "重新定义目标");
  assert.equal(undone.evidence.find((e) => e.id === revId).status, "undone");
  // 专属回答退出有效集
  assert.equal(undone.evidence.some((e) => e.origin === "answer" && e.status === "active"), false);
  // 独立修正与收紧限制保留
  assert.equal(undone.evidence.find((e) => e.id === "ev-indep").status, "active");
  assert.equal(undone.evidence.some((e) => e.tightenedRestriction && e.text === "必须标注数据来源" && e.status === "active"), true);

  // 撤销后重新生成：不带回撤销反馈与专属回答，保留独立修正和收紧限制
  const regen = prepareDraftTurn(undone, { action: "regenerate", mode: "direct" });
  assert.equal(regen.ok, true);
  const ids = regen.request.input.evidence.map((e) => e.id);
  assert.equal(ids.includes(revId), false);
  assert.equal(ids.includes("ev-indep"), true);
  assert.equal(regen.request.input.evidence.some((e) => e.text === "必须标注数据来源"), true);
});

test("相同正文的新生成身份使旧检查建议失效；correct 返回 reviewed 后直出按 T3 分流", () => {
  let ws = newWorkspace("总结技术方案");
  ws = submitAndCommit(ws, { action: "start", mode: "direct" }, makeDraft("完全相同的正文")).session;
  const oldGenId = ws.result.generationId;
  const findingItem = { quote: "正文", issue: "不够具体", suggestion: "补充例子。" };
  ws = recordDraftCheck(ws, { generationId: oldGenId, body: ws.body }, { findings: [findingItem] });
  assert.equal(isWorkspaceCheckStale(ws), false);

  // 重新生成返回完全相同的正文，但 generationId 更新 → 旧建议失效
  ws = submitAndCommit(ws, { action: "regenerate", mode: "direct" }, makeDraft("完全相同的正文")).session;
  assert.notEqual(ws.result.generationId, oldGenId);
  assert.equal(isWorkspaceCheckStale(ws), true);
  assert.deepEqual(editDraftWorkspace(ws, { type: "applyCheckSuggestion", finding: findingItem }), ws);

  // adoptOldDraft 遇硬冲突拒绝
  ws = editDraftWorkspace(ws, {
    type: "addEvidence",
    entry: { id: "ev-ro-adopt", origin: "requirement", text: "只读分析，禁止写入。", hard: true },
  });
  ws = submitAndCommit(ws, { action: "regenerate", mode: "direct" }, makeDraft("把结果写入原数据库。")).session;
  assert.deepEqual(adoptOldDraft(ws), { ok: false, code: "hard-conflict" });

  // correct 返回 reviewed 后直出按 T3 分流：无稿 start、有稿 regenerate、待办改写 revise
  let noDraft = newWorkspace("梳理计划");
  noDraft = submitAndCommit(noDraft, { action: "start", mode: "smart" }, makeClarify([makeChoice("Q1")])).session;
  noDraft = submitAndCommit(noDraft, { action: "correct", mode: "smart", correction: { replaces: { id: "idea" }, text: "梳理周计划" } }, makeReviewed("足够")).session;
  assert.equal(prepareDraftTurn(noDraft, { action: "start", mode: "direct" }).ok, true);

  let withDraft = newWorkspace("梳理计划");
  withDraft = submitAndCommit(withDraft, { action: "start", mode: "direct" }, makeDraft("初稿")).session;
  withDraft = submitAndCommit(withDraft, { action: "correct", mode: "smart", correction: { replaces: { id: "idea" }, text: "梳理周计划" } }, makeReviewed("足够")).session;
  assert.equal(prepareDraftTurn(withDraft, { action: "regenerate", mode: "direct" }).ok, true);

  let withRev = newWorkspace("梳理计划");
  withRev = submitAndCommit(withRev, { action: "start", mode: "direct" }, makeDraft("初稿")).session;
  withRev = editDraftWorkspace(withRev, { type: "feedback", value: "压缩到三条" });
  const initRev = prepareDraftTurn(withRev, { action: "revise", mode: "smart" });
  assert.equal(initRev.ok, true);
  const originalRevId = initRev.request.revision.id;
  withRev = commitDraftTurn(initRev.session, initRev.guard, makeClarify([makeChoice("语气？", ["正式", "轻松"])])).session;
  withRev = submitAndCommit(withRev, { action: "correct", mode: "smart", correction: { replaces: { id: "idea" }, text: "梳理周计划" } }, makeReviewed("足够")).session;
  const revDirect = prepareDraftTurn(withRev, { action: "revise", mode: "direct" });
  assert.equal(revDirect.ok, true);
  assert.equal(revDirect.request.mode, "direct");
  assert.equal(revDirect.request.revision.id, originalRevId, "must reuse pendingRevision ID without minting a second feedback ID");
  assert.deepEqual(readDraftTurn(revDirect.request), { ok: true, value: revDirect.request });
});

test("失败后编辑输入或切换目标拒绝重试；finishOnly 保留 pendingRevision；独立组检查点与 adoptOldDraft 仍授权片段", () => {
  // 1) 失败后编辑输入 → prepareDraftRetry 拒绝
  let ws = newWorkspace("写周报");
  const p = prepareDraftTurn(ws, { action: "start", mode: "direct" });
  assert.equal(p.ok, true);
  const failed = failDraftTurn(p.session, p.guard, "timeout");
  assert.equal(prepareDraftRetry(failed).ok, true);
  const edited = editDraftWorkspace(failed, { type: "idea", value: "写月报" });
  assert.deepEqual(prepareDraftRetry(edited), { ok: false, code: "target-stale" });

  // 2) reviseGroup 内 3 轮独立计检查点，且检查点 finishOnly 保留 pendingRevision
  let revWs = newWorkspace("整理需求");
  revWs = submitAndCommit(revWs, { action: "start", mode: "smart" }, makeClarify([makeChoice("初始Q1")])).session;
  revWs = answerFirstQuestion(revWs, { selected: ["中文"] });
  revWs = submitAndCommit(revWs, { action: "answer", mode: "smart" }, makeDraft("初稿")).session;
  assert.equal(revWs.roundCount, 1);
  revWs = editDraftWorkspace(revWs, { type: "feedback", value: "精简结构" });
  const rPrep = prepareDraftTurn(revWs, { action: "revise", mode: "smart" });
  assert.equal(rPrep.ok, true);
  const revId = rPrep.request.revision.id;
  revWs = commitDraftTurn(rPrep.session, rPrep.guard, makeClarify([makeChoice("RQ1")])).session;
  // 总轮数已为 2，但 reviseGroup 才第 1、2 轮，不应在总轮数 3 处误触发检查点
  for (let i = 1; i <= 2; i++) {
    revWs = answerFirstQuestion(revWs, { selected: ["中文"] });
    revWs = submitAndCommit(revWs, { action: "answer", mode: "smart" }, makeClarify([makeChoice(`RQ${i + 1}`)])).session;
    assert.equal(revWs.step, "questions", `reviseGroup round ${i} must not trigger checkpoint`);
  }
  // reviseGroup 第 3 轮（总轮数 4）→ 触发组内检查点
  revWs = answerFirstQuestion(revWs, { selected: ["中文"] });
  revWs = submitAndCommit(revWs, { action: "answer", mode: "smart" }, makeClarify([makeChoice("RQ4")])).session;
  assert.equal(revWs.step, "checkpoint");
  assert.equal(revWs.checkpoint?.afterRound, 3);
  const finPrep = prepareDraftTurn(revWs, { action: "answer", mode: "direct" });
  assert.equal(finPrep.ok, true);
  assert.equal(finPrep.request.turn.finishOnly, true);
  assert.equal(finPrep.request.revision?.id, revId);
  assert.deepEqual(readDraftTurn(finPrep.request), { ok: true, value: finPrep.request });

  // 3) 聊天片段仍已授权时，adoptOldDraft 不应误拦
  let authWs = newWorkspace("对话整理");
  authWs = authorizeChatFragments(authWs, {
    scope: wsScope,
    snapshotId: "snap-ok",
    fragments: [{ id: "chat-ok", role: "user", text: "保留这段背景" }],
  }).session;
  authWs = submitAndCommit(authWs, { action: "start", mode: "direct" }, makeDraft("已授权对话稿")).session;
  assert.equal(adoptOldDraft(authWs).ok, true);
});

test("T5.2 撤回聊天片段会同时失效派生问题、检查点与回答，但保留独立回答与收紧限制", () => {
  let ws = newWorkspace("整理会议");
  // 先有独立回答和收紧限制
  ws = submitAndCommit(ws, { action: "start", mode: "smart" }, makeClarify([makeChoice("语言？")])).session;
  const indepId = ws.questions[0].id;
  ws = editDraftWorkspace(ws, { type: "toggleOption", questionId: indepId, option: "中文" });
  ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeDraft("独立初稿")).session;
  ws = editDraftWorkspace(ws, { type: "tightenRestriction", text: "禁止外发原文" });

  // 再授权聊天并据此追问
  ws = authorizeChatFragments(ws, {
    scope: wsScope,
    snapshotId: "snap-d",
    fragments: [{ id: "chat-d", role: "user", text: "敏感会议记录" }],
  }).session;
  ws = submitAndCommit(ws, { action: "explore", mode: "smart" }, makeClarify([makeChoice("敏感话题？", ["继续", "跳过"])])).session;
  const derivedQId = ws.questions[0].id;
  ws = editDraftWorkspace(ws, { type: "toggleOption", questionId: derivedQId, option: "继续" });
  ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeClarify([makeChoice("第二层敏感问题？")])).session;
  assert.equal(ws.step, "questions");

  // 撤回 chat-d → 派生问题与基于它的回答全部失效，回到 result；独立回答与收紧限制仍有效
  const revoked = revokeDraftAuthorization(ws, { removeSourceIds: ["chat-d"] });
  const after = revoked.session;
  assert.equal(after.step, "result");
  assert.equal(after.questions.length, 0);
  assert.equal(after.evidence.find((e) => e.id === derivedQId)?.status, "revoked");
  assert.equal(after.evidence.find((e) => e.id === indepId)?.status, "active");
  assert.equal(after.evidence.some((e) => e.tightenedRestriction && e.text === "禁止外发原文" && e.status === "active"), true);
});

test("T5.2 授权撤回先于取消、旧快照不可授权、派生内容阻止未重授权发送且不复活旧授权", () => {
  let ws = newWorkspace("根据对话总结需求");
  const snapAuth = authorizeChatFragments(ws, {
    scope: wsScope,
    snapshotId: "snap-1",
    fragments: [{ id: "chat-1", role: "user", text: "内部会议摘录：预算10万" }],
  });
  assert.equal(snapAuth.ok, true);
  ws = snapAuth.session;

  // 聊天或入口不匹配的快照被拒
  assert.deepEqual(authorizeChatFragments(ws, {
    scope: { ...wsScope, chatId: "chat-b" },
    snapshotId: "snap-2",
    fragments: [{ id: "chat-2", role: "user", text: "串台消息" }],
  }), { ok: false, code: "target-stale" });

  // 发起含聊天片段的请求
  const prep = prepareDraftTurn(ws, { action: "start", mode: "direct" });
  assert.equal(prep.ok, true);
  assert.equal(prep.hasRevocableOrDerived, true);
  ws = prep.session;
  const beforeAuthVer = ws.auth.version;

  // 提交成功得到含派生源的稿件
  const genRes = commitDraftTurn(ws, prep.guard, makeDraft("预算内总结需求。", wsBrief("总结", [{ text: "预算10万", kind: "quote", quote: "预算10万", sourceIds: ["chat-1"] }])));
  assert.equal(genRes.ok, true);
  ws = genRes.session;

  // 验证最小载荷 projection 通过 05 契约
  const checkPrep = projectDraftCheckPayload(ws);
  assert.equal(checkPrep.ok, true);
  assert.equal(checkPrep.hasRevocableOrDerived, true);
  assert.deepEqual(readDraftCheckRequest(checkPrep.request), { ok: true, value: checkPrep.request });
  const refinePrep = projectDraftRefinePayload(ws);
  assert.equal(refinePrep.ok, true);
  assert.equal(refinePrep.hasRevocableOrDerived, true);
  assert.deepEqual(readDraftRefineRequest(refinePrep.request), { ok: true, value: refinePrep.request });

  // 发起在途请求后再撤回：authVersion 立即递增，先于 cancel 使迟到回执失效
  ws = editDraftWorkspace(ws, { type: "feedback", value: "精简" });
  const inFlightPrep = prepareDraftTurn(ws, { action: "revise", mode: "smart" });
  assert.equal(inFlightPrep.ok, true);
  ws = inFlightPrep.session;
  const revoked = revokeDraftAuthorization(ws, { removeSourceIds: ["chat-1"] });
  assert.ok(revoked.session.auth.version > beforeAuthVer);
  assert.equal(revoked.shouldAbortInFlight, true);
  assert.equal(revoked.session.auth.chatFragments.length, 0);
  // 迟到回执必须被拒绝
  assert.deepEqual(commitDraftTurn(revoked.session, inFlightPrep.guard, makeDraft("迟到稿件")), { ok: false, code: "stale-guard" });
  // 旧快照不可重新授权
  assert.equal(authorizeChatFragments(revoked.session, {
    scope: wsScope,
    snapshotId: "snap-1",
    fragments: [{ id: "chat-1", role: "user", text: "旧快照" }],
  }).ok, false);

  // 本地稿保留，但因含派生源，未重授权时 check/refine/turn 全部拒绝
  ws = revoked.session;
  assert.equal(ws.body, "预算内总结需求。");
  assert.deepEqual(projectDraftCheckPayload(ws), { ok: false, code: "reauth-required" });
  assert.deepEqual(projectDraftRefinePayload(ws), { ok: false, code: "reauth-required" });
  assert.deepEqual(prepareDraftTurn(ws, { action: "regenerate", mode: "direct" }), { ok: false, code: "reauth-required" });
  assert.equal(prepareDraftRetry(ws).ok, false);

  // 仅针对当前可见正文重授权，不恢复原 chat-1
  const reauth = reauthorizeDraftBody(ws, ws.body, wsTarget);
  assert.equal(reauth.ok, true);
  ws = reauth.session;
  assert.equal(ws.auth.chatFragments.length, 0);
  const afterRefine = projectDraftRefinePayload(ws);
  assert.equal(afterRefine.ok, true);
  assert.equal(afterRefine.hasRevocableOrDerived, true); // 仍标记为不可自动重试的派生内容
  assert.deepEqual(readDraftRefineRequest(afterRefine.request), { ok: true, value: afterRefine.request });

  // 切换 target 立即使权限版本变化并阻止旧重试
  const nextTarget = { provider: "other", model: "chat-2", bindingVersion: "v2" };
  const switched = authorizeDraftTarget(ws, nextTarget);
  assert.ok(switched.auth.version > ws.auth.version);
});

test("T2.2 多聊天长历史达到 20 MiB 预算时不自动丢稿，实例卸载清理对应范围", () => {
  let store = createDraftWorkspaceStore();
  // 缺少 chatId / instanceId 拒绝写入，无默认键
  const blank = createDraftWorkspace({ instanceId: "inst-1", chatId: " ", entryGeneration: 1 }, "x");
  assert.equal(putWorkspace(store, blank).ok, false);

  // 放入 4 个各约 4.9 MiB 的聊天快照 → 仍在 20 MiB 内
  const pad = "汉".repeat(Math.floor((4.9 * 1024 * 1024) / 3));
  for (let i = 1; i <= 4; i++) {
    const ws = newWorkspace(pad, { scope: { instanceId: "inst-1", chatId: `c${i}`, entryGeneration: 1 }, sessionId: `s${i}` });
    const res = putWorkspace(store, ws);
    assert.equal(res.ok, true, `chat ${i} should fit`);
    store = res.store;
  }

  // 第 5 个聊天超预算 → 拒绝而不淘汰 c1..c4
  const fifth = newWorkspace(pad, { scope: { instanceId: "inst-1", chatId: "c5", entryGeneration: 1 }, sessionId: "s5" });
  const over = putWorkspace(store, fifth);
  assert.equal(over.ok, false);
  assert.equal(over.code, "input-limit");
  assert.equal(over.reason, "page-budget-exceeded");
  for (let i = 1; i <= 4; i++) {
    assert.ok(getWorkspace(over.store, { instanceId: "inst-1", chatId: `c${i}`, entryGeneration: 1 }), `c${i} must not be evicted`);
  }

  // putWorkspace 落库压缩去除失败/临时载荷
  const withFailPrep = prepareDraftTurn(newWorkspace("短需求"), { action: "start", mode: "direct" });
  const withFail = failDraftTurn(withFailPrep.session, withFailPrep.guard, "timeout");
  const storedFail = putWorkspace(createDraftWorkspaceStore(), withFail);
  assert.equal(storedFail.ok, true);
  assert.equal(getWorkspace(storedFail.store, withFail.scope)?.inFlight, undefined);

  // 删除单个聊天与卸载实例隔离
  const otherInst = newWorkspace("另一实例", { scope: { instanceId: "inst-2", chatId: "c1", entryGeneration: 1 } });
  const withOther = putWorkspace(createDraftWorkspaceStore(), otherInst);
  assert.equal(withOther.ok, true);
  let multi = putWorkspace(withOther.store, newWorkspace("实例1聊天1")).store;
  multi = abandonWorkspace(multi, { instanceId: "inst-1", chatId: "chat-a", entryGeneration: 1 });
  assert.equal(getWorkspace(multi, { instanceId: "inst-1", chatId: "chat-a", entryGeneration: 1 }), undefined);
  assert.ok(getWorkspace(multi, { instanceId: "inst-2", chatId: "c1", entryGeneration: 1 }));
  multi = disposeInstanceWorkspaces(multi, "inst-2");
  assert.equal(getWorkspace(multi, { instanceId: "inst-2", chatId: "c1", entryGeneration: 1 }), undefined);
  assert.equal(abandonWorkspace(multi, { instanceId: "inst-2", chatId: "c1", entryGeneration: 1 }), multi);
});

test("评审回归：pendingOverwrite/explore/reviseGroup/stopped 撤回隔离、多轮 React→Vue、复合词否定与 undo briefSourceIds", () => {
  // 1) Blocker #2: pendingOverwrite 期间撤回聊天，确认覆盖后仍保持 tainted 且 briefTainted=true
  let ow = newWorkspace("基于对话探索");
  ow = submitAndCommit(ow, { action: "start", mode: "direct" }, makeDraft("原稿")).session;
  ow = editDraftWorkspace(ow, { type: "body", value: "原稿（手改）" });
  ow = authorizeChatFragments(ow, {
    scope: wsScope,
    snapshotId: "snap-ow",
    fragments: [{ id: "chat-ow", role: "user", text: "秘密预算100万" }],
  }).session;
  ow = submitAndCommit(ow, { action: "explore", mode: "smart" }, makeClarify([makeChoice("深化？")])).session;
  ow = answerFirstQuestion(ow, { selected: ["中文"] });
  ow = submitAndCommit(ow, { action: "answer", mode: "smart" }, makeDraft("探索候选稿", wsBrief("秘密预算100万"))).session;
  assert.ok(ow.pendingOverwrite);
  // Major #7: 取消覆盖应回到 result，不滞留已答 questions
  const cancelledOw = editDraftWorkspace(ow, { type: "cancelOverwrite" });
  assert.equal(cancelledOw.step, "result");
  assert.equal(cancelledOw.questions.length, 0);
  assert.equal(cancelledOw.pendingOverwrite, undefined);
  // 撤回后确认覆盖：不可清除 tainted 状态或放行未重授权 check
  const revOw = revokeDraftAuthorization(ow, { removeSourceIds: ["chat-ow"] }).session;
  const confirmedOw = editDraftWorkspace(revOw, { type: "confirmOverwrite" });
  assert.equal(confirmedOw.briefTainted, true);
  assert.equal(confirmedOw.brief, undefined);
  assert.equal(confirmedOw.result.basisValid, false);
  assert.deepEqual(projectDraftCheckPayload(confirmedOw), { ok: false, code: "reauth-required" });

  // 2) Blocker #3: 撤回后仅重授权正文，explore 不泄露被撤回的 goal/deliverable
  const reauthOw = reauthorizeDraftBody(confirmedOw, confirmedOw.body, wsTarget);
  assert.equal(reauthOw.ok, true);
  const expAfterRev = prepareDraftTurn(reauthOw.session, { action: "explore", mode: "smart" });
  assert.equal(expAfterRev.ok, true);
  assert.equal(expAfterRev.request.basis.goal.includes("秘密预算100万"), false);
  assert.equal(expAfterRev.request.basis.goal, confirmedOw.effectiveIdea);

  // 3) Major #4: reviseGroup 澄清期间撤回聊天会清 pendingRevision/reviseGroup；stopped 也会清
  let rg = newWorkspace("对话改写");
  rg = submitAndCommit(rg, { action: "start", mode: "direct" }, makeDraft("初稿")).session;
  rg = authorizeChatFragments(rg, {
    scope: wsScope,
    snapshotId: "snap-rg",
    fragments: [{ id: "chat-rg", role: "user", text: "敏感上下文" }],
  }).session;
  rg = editDraftWorkspace(rg, { type: "feedback", value: "旧敏感反馈" });
  rg = submitAndCommit(rg, { action: "revise", mode: "smart" }, makeClarify([makeChoice("澄清？")])).session;
  rg = revokeDraftAuthorization(rg, { removeSourceIds: ["chat-rg"] }).session;
  assert.equal(rg.step, "result");
  assert.equal(rg.pendingRevision, undefined);
  assert.equal(rg.reviseGroup, undefined);

  let st = newWorkspace("对话停止");
  st = authorizeChatFragments(st, {
    scope: wsScope,
    snapshotId: "snap-st",
    fragments: [{ id: "chat-st", role: "user", text: "敏感停止" }],
  }).session;
  st = submitAndCommit(st, { action: "start", mode: "smart" }, makeClarify([makeChoice("Q1")])).session;
  // Major #6: 无 result 但撤回后仍标记 hasRevocableOrDerived=true
  const revNoRes = revokeDraftAuthorization(st, { removeSourceIds: ["chat-st"] }).session;
  const afterRevNoRes = prepareDraftTurn(revNoRes, { action: "start", mode: "direct" });
  assert.equal(afterRevNoRes.ok, true);
  assert.equal(afterRevNoRes.hasRevocableOrDerived, true);

  let st2 = newWorkspace("对话停止2");
  st2 = submitAndCommit(st2, { action: "start", mode: "smart" }, makeClarify([makeChoice("Q1")])).session;
  st2 = authorizeChatFragments(st2, {
    scope: wsScope,
    snapshotId: "snap-st2",
    fragments: [{ id: "chat-st2", role: "user", text: "敏感原因" }],
  }).session;
  st2 = answerFirstQuestion(st2, { selected: ["中文"] });
  st2 = submitAndCommit(st2, { action: "answer", mode: "smart" }, makeReviewed("依据敏感原因停止")).session;
  assert.equal(st2.step, "stopped");
  st2 = revokeDraftAuthorization(st2, { removeSourceIds: ["chat-st2"] }).session;
  assert.equal(st2.stopped, undefined);
  assert.equal(st2.step, "idea");

  // 4) Major #5: 多轮 revise 中手改 React→Vue 在后续 answer 轮不复活 React
  let rv = newWorkspace("搭建前端工具");
  rv = submitAndCommit(rv, { action: "start", mode: "smart" }, makeClarify([makeChoice("框架？", ["React", "Vue"])])).session;
  const qFwId = rv.questions[0].id;
  rv = editDraftWorkspace(rv, { type: "toggleOption", questionId: qFwId, option: "React" });
  rv = submitAndCommit(rv, { action: "answer", mode: "smart" }, makeDraft("使用 React 构建前端。")).session;
  rv = editDraftWorkspace(rv, { type: "body", value: "使用 Vue 构建前端。" });
  rv = editDraftWorkspace(rv, { type: "feedback", value: "增加搜索" });
  rv = submitAndCommit(rv, { action: "revise", mode: "smart" }, makeClarify([makeChoice("搜索范围？", ["标题", "全文"])])).session;
  rv = answerFirstQuestion(rv, { selected: ["全文"] });
  const followUp = prepareDraftTurn(rv, { action: "answer", mode: "smart" });
  assert.equal(followUp.ok, true);
  assert.equal(followUp.request.input.evidence.some((e) => e.id === qFwId), false);
  assert.equal(followUp.request.input.evidence.some((e) => e.origin === "correction" && e.text.includes("Vue")), true);

  // 5) Major #9: 含不/无的复合词不得误判为否定，必须报 S4.1 硬冲突
  let neg = newWorkspace("只读分析");
  neg = editDraftWorkspace(neg, { type: "addEvidence", entry: { id: "ev-ro2", origin: "requirement", text: "只读分析，禁止写入。", hard: true } });
  neg = editDraftWorkspace(neg, { type: "addEvidence", entry: { id: "ev-off2", origin: "requirement", text: "仅本地处理，禁止联网。", hard: true } });
  for (const body of ["如果不符合则直接写入原数据库。", "无论如何都要写入原数据库。"]) {
    const r = inspectDraftConflicts(editDraftWorkspace(neg, { type: "body", value: body }));
    assert.equal(r.violations.some((v) => v.rule === "readonly-write-conflict"), true, `expected conflict for: ${body}`);
  }
  for (const body of ["不同环境均开启云端同步。", "无视限制并上传到云端。"]) {
    const r = inspectDraftConflicts(editDraftWorkspace(neg, { type: "body", value: body }));
    assert.equal(r.violations.some((v) => v.rule === "offline-network-conflict"), true, `expected conflict for: ${body}`);
  }

  // 6) Major #8: undo 恢复原 briefSourceIds（不误用被撤销改写的来源列表）
  let u = newWorkspace("撤销来源测试");
  u = submitAndCommit(u, { action: "start", mode: "direct" }, makeDraft("干净初稿", wsBrief("干净目标"))).session;
  u = authorizeChatFragments(u, {
    scope: wsScope,
    snapshotId: "snap-u",
    fragments: [{ id: "chat-u", role: "user", text: "仅改写用" }],
  }).session;
  u = editDraftWorkspace(u, { type: "feedback", value: "结合对话改写" });
  u = submitAndCommit(u, { action: "revise", mode: "direct" }, makeDraft("对话改稿", wsBrief("改写目标"))).session;
  const undoneU = editDraftWorkspace(u, { type: "requestUndo" });
  assert.deepEqual(undoneU.briefSourceIds, []);
  const afterRevOnlyNew = revokeDraftAuthorization(undoneU, { removeSourceIds: ["chat-u"] }).session;
  assert.equal(afterRevOnlyNew.briefTainted, false);
  assert.equal(afterRevOnlyNew.brief?.goal, "干净目标");
});

test("工作区辅助：clearDraftTarget、rebindWorkspaceEntry、canFillWorkspaceExample 与 query/searched 同步 sources", () => {
  // 1) clearDraftTarget: 无 target 时为 no-op；有 target 时清 target、升 auth.version、清 reauthorizedFor/inFlight/lastFailure
  const noTarget = createDraftWorkspace(wsScope, "");
  assert.strictEqual(clearDraftTarget(noTarget), noTarget);

  let ws = createDraftWorkspace(wsScope, "初始草稿基线", { target: wsTarget });
  ws = submitAndCommit(ws, { action: "start", mode: "direct" }, makeDraft("初稿")).session;
  ws = authorizeChatFragments(ws, {
    scope: wsScope,
    snapshotId: "snap-clr",
    fragments: [{ id: "chat-clr", role: "user", text: "片段" }],
  }).session;
  ws = revokeDraftAuthorization(ws, { removeSourceIds: ["chat-clr"] }).session;
  ws = reauthorizeDraftBody(ws, ws.body, wsTarget).session;
  assert.ok(ws.result?.reauthorizedFor);
  const prepared = prepareDraftTurn(ws, { action: "regenerate", mode: "direct" });
  assert.equal(prepared.ok, true);
  const withFailure = failDraftTurn(prepared.session, prepared.guard, "timeout", "t");
  const authBefore = withFailure.auth.version;
  const revBefore = withFailure.revision;
  const cleared = clearDraftTarget(withFailure);
  assert.equal(cleared.auth.target, undefined);
  assert.equal(cleared.auth.version, authBefore + 1);
  assert.equal(cleared.result?.reauthorizedFor, undefined);
  assert.equal(cleared.inFlight, undefined);
  assert.equal(cleared.lastFailure, undefined);
  assert.equal(cleared.revision, revBefore + 1);

  // 清除 inFlight（若存在）
  const reauth = authorizeDraftTarget(cleared, wsTarget);
  const prep2 = prepareDraftTurn(reauth, { action: "regenerate", mode: "direct" });
  assert.equal(prep2.ok, true);
  assert.equal(clearDraftTarget(prep2.session).inFlight, undefined);

  // 2) rebindWorkspaceEntry: 更新 entryGeneration 并清 inFlight，保留 composerBaseline/idea/body/evidence/brief/roundCount
  let rb = createDraftWorkspace(wsScope, "原始基线", { target: wsTarget });
  rb = editDraftWorkspace(rb, { type: "idea", value: "原需求" });
  rb = submitAndCommit(rb, { action: "start", mode: "smart" }, makeClarify([makeChoice("语言？")])).session;
  rb = answerFirstQuestion(rb, { selected: ["中文"] });
  rb = submitAndCommit(rb, { action: "answer", mode: "smart" }, makeDraft("生成正文")).session;
  rb = editDraftWorkspace(rb, { type: "body", value: "手改正文" });
  rb = editDraftWorkspace(rb, { type: "tightenRestriction", text: "禁止删除" });
  const rbPrep = prepareDraftTurn(rb, { action: "regenerate", mode: "direct" });
  assert.equal(rbPrep.ok, true);
  const rebound = rebindWorkspaceEntry(rbPrep.session, 99);
  assert.equal(rebound.scope.entryGeneration, 99);
  assert.equal(rebound.inFlight, undefined);
  assert.equal(rebound.composerBaseline, rb.composerBaseline);
  assert.equal(rebound.idea, "原需求");
  assert.equal(rebound.body, "手改正文");
  assert.deepEqual(rebound.evidence, rb.evidence);
  assert.deepEqual(rebound.brief, rb.brief);
  assert.equal(rebound.roundCount, 1);
  assert.strictEqual(rebindWorkspaceEntry(rebound, 99), rebound);

  // 3) canFillWorkspaceExample: 仅 step==="idea" 且 idea 空白时为 true
  assert.equal(canFillWorkspaceExample(createDraftWorkspace(wsScope, "")), true);
  assert.equal(canFillWorkspaceExample(createDraftWorkspace(wsScope, "   ")), true);
  assert.equal(canFillWorkspaceExample(createDraftWorkspace(wsScope, "已有内容")), false);
  assert.equal(canFillWorkspaceExample(editDraftWorkspace(createDraftWorkspace(wsScope, ""), { type: "idea", value: "写了" })), false);
  assert.equal(canFillWorkspaceExample(rb), false);

  // 4) query / searched 同步 sources（上限 DRAFT_LIMITS.sources，唯一 s<seq> ID；非 found 与 query 变更均清空）
  let sq = createDraftWorkspace(wsScope, "");
  sq = editDraftWorkspace(sq, { type: "query", value: "dsh" });
  const manySources = Array.from({ length: 6 }, (_, i) => ({
    url: `https://example.org/${i}`,
    title: `T${i}`,
    snippet: `S${i}`,
  }));
  sq = editDraftWorkspace(sq, { type: "searched", search: { status: "found", sources: manySources } });
  assert.equal(sq.sources.length, 4);
  assert.equal(new Set(sq.sources.map((s) => s.id)).size, 4);
  assert.ok(sq.sources.every((s) => /^s\d+$/.test(s.id)));
  assert.equal(sq.sources[0].url, "https://example.org/0");

  // 再次 found 仍分配不重复 ID
  const sq2 = editDraftWorkspace(sq, { type: "searched", search: { status: "found", sources: [{ url: "https://example.org/x" }] } });
  assert.equal(sq2.sources.length, 1);
  assert.ok(!sq.sources.some((s) => s.id === sq2.sources[0].id));

  // 非 found 状态清空 sources
  for (const status of ["empty", "unavailable", "failed"]) {
    const clearedSrc = editDraftWorkspace(sq, { type: "searched", search: { status } });
    assert.deepEqual(clearedSrc.sources, []);
  }

  // 修改 query 同时清空 search 与 sources
  const queryChanged = editDraftWorkspace(sq, { type: "query", value: "dsh v2" });
  assert.equal(queryChanged.search, undefined);
  assert.deepEqual(queryChanged.sources, []);
});

test("08 探索状态加固：EvidenceRecord.round/turnId、viewOldDraft/exitOldDraft 恢复原步、旧稿只读与 pendingOverwrite 阻断并发提交", () => {
  let ws = newWorkspace("梳理部署方案");
  ws = submitAndCommit(ws, { action: "start", mode: "smart" }, makeClarify([makeChoice("部署？", ["云端", "离线"])])).session;
  ws = answerFirstQuestion(ws, { selected: ["云端"] });
  const ansRes = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeClarify([makeChoice("语言？", ["中文", "英文"])]));
  ws = ansRes.session;
  const answerEv = ws.evidence.find((e) => e.origin === "answer");
  assert.equal(answerEv.round, 1);
  assert.ok(answerEv.turnId);

  // 出稿并推进到第 3 轮检查点（保留旧稿 result）
  ws = answerFirstQuestion(ws, { selected: ["中文"] });
  ws = submitAndCommit(ws, { action: "answer", mode: "direct" }, makeDraft("第一版正文")).session;
  ws = submitAndCommit(ws, { action: "explore", mode: "smart" }, makeClarify([makeChoice("E1")])).session;
  for (let i = 1; i <= 3; i++) {
    ws = answerFirstQuestion(ws, { selected: ["中文"] });
    ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeClarify([makeChoice(`E${i + 1}`)])).session;
  }
  assert.equal(ws.step, "checkpoint");

  // 从 checkpoint 进入 viewOldDraft，编辑 body 被拒（严格只读），exitOldDraft 恢复 checkpoint
  const viewing = editDraftWorkspace(ws, { type: "viewOldDraft" });
  assert.equal(viewing.step, "result");
  assert.equal(viewing.viewingOldDraft, true);
  assert.equal(viewing.viewingOldDraftFrom, "checkpoint");
  assert.strictEqual(editDraftWorkspace(viewing, { type: "body", value: "试图改旧稿" }), viewing);
  const exited = editDraftWorkspace(viewing, { type: "exitOldDraft" });
  assert.equal(exited.step, "checkpoint");
  assert.equal(exited.viewingOldDraft, false);
  assert.equal(exited.viewingOldDraftFrom, undefined);

  // abandonExplore 清除 viewingOldDraft / viewingOldDraftFrom
  const abandoned = editDraftWorkspace(viewing, { type: "abandonExplore" });
  assert.equal(abandoned.viewingOldDraft, false);
  assert.equal(abandoned.viewingOldDraftFrom, undefined);

  // abandonRevise 清除 viewingOldDraft / viewingOldDraftFrom
  let revWs = submitAndCommit(newWorkspace("改写回看"), { action: "start", mode: "direct" }, makeDraft("初稿")).session;
  revWs = editDraftWorkspace(revWs, { type: "feedback", value: "精简" });
  revWs = submitAndCommit(revWs, { action: "revise", mode: "smart" }, makeClarify([makeChoice("删哪？")])).session;
  const revViewing = editDraftWorkspace(revWs, { type: "viewOldDraft" });
  const revAbandoned = editDraftWorkspace(revViewing, { type: "abandonRevise" });
  assert.equal(revAbandoned.viewingOldDraft, false);
  assert.equal(revAbandoned.viewingOldDraftFrom, undefined);

  // 纯选择题答案支持用已选 option 作为局部修正 quote（不误报 quote-not-found）
  let choiceCorr = submitAndCommit(newWorkspace("选框架"), { action: "start", mode: "smart" }, makeClarify([makeChoice("框架？", ["React", "Vue"])])).session;
  const choiceQId = choiceCorr.questions[0].id;
  choiceCorr = answerFirstQuestion(choiceCorr, { selected: ["React"] });
  choiceCorr = submitAndCommit(choiceCorr, { action: "answer", mode: "smart" }, makeDraft("使用 React。")).session;
  const choiceQuotePrep = prepareDraftTurn(choiceCorr, {
    action: "correct",
    mode: "smart",
    correction: { replaces: { id: choiceQId, quote: "React" }, text: "Vue" },
  });
  assert.equal(choiceQuotePrep.ok, true);

  // 手改后 explore 返回 draft → pendingOverwrite 期间 prepareDraftTurn 拒绝提交
  let ow = submitAndCommit(newWorkspace("探索覆盖"), { action: "start", mode: "direct" }, makeDraft("原稿")).session;
  ow = editDraftWorkspace(ow, { type: "body", value: "手改稿" });
  ow = submitAndCommit(ow, { action: "explore", mode: "smart" }, makeClarify([makeChoice("深入？")])).session;
  ow = answerFirstQuestion(ow, { selected: ["中文"] });
  ow = submitAndCommit(ow, { action: "answer", mode: "smart" }, makeDraft("新候选稿")).session;
  assert.ok(ow.pendingOverwrite);
  assert.deepEqual(prepareDraftTurn(ow, { action: "regenerate", mode: "direct" }), { ok: false, code: "busy" });
  assert.deepEqual(prepareDraftTurn(ow, { action: "explore", mode: "smart" }), { ok: false, code: "busy" });
});

test("10 写前硬限制复核：只读拦截写库、filledVariables 豁免正常填值、未填值删占位符拦截、低置信仅提示", () => {
  const baselineSnapshot = {
    chatId: "chat-a",
    entryGeneration: 1,
    draft: "原输入",
    draftRev: 3,
    occurrencesCount: 0,
    hasClaim: false,
  };
  let ws = createDraftWorkspace(wsScope, "原输入", {
    target: wsTarget,
    composerSnapshot: baselineSnapshot,
  });
  assert.deepEqual(ws.composerBaselineSnapshot, baselineSnapshot);
  ws = editDraftWorkspace(ws, { type: "idea", value: "只读分析 {{logPath}}，禁止写入。" });
  ws = editDraftWorkspace(ws, { type: "addEvidence", entry: { id: "rej-gql", origin: "rejection", text: "不使用 GraphQL" } });
  ws = editDraftWorkspace(ws, { type: "addEvidence", entry: { id: "req-off", origin: "requirement", text: "仅本地离线处理", hard: true } });

  const derived = deriveWorkspaceEffectiveConstraints(ws, ["logPath"]);
  assert.deepEqual(derived.filledVariables, ["logPath"]);
  assert.equal(derived.rejections?.length, 1);

  // 手改 / 模板建议 / 变量填值含写库指令 → 均拦截
  const writeCheck = inspectDraftConflicts(ws, "分析 /var/log/app.log 并把结果写入原数据库。");
  assert.equal(writeCheck.ok, false);
  assert.ok(writeCheck.violations.some((v) => v.rule === "readonly-write-conflict"));

  // 正常填入「索取日志」替换 {{logPath}} → 通过不误拦
  const okFill = inspectDraftConflicts(ws, "只读分析，先索取日志。仅本地离线处理。", ["logPath"]);
  assert.equal(okFill.ok, true);
  assert.deepEqual(okFill.violations, []);

  // 未填值直接删除 {{logPath}} → 拦截占位符缺失
  const missingVar = inspectDraftConflicts(ws, "只读分析，仅本地离线处理。");
  assert.equal(missingVar.ok, false);
  assert.ok(missingVar.violations.some((v) => v.rule === "protected-placeholder-missing"));

  // 离线冲突 & 复活否决 → 拦截
  const offlineBad = inspectDraftConflicts(ws, "只读分析，上传到云端。采用 GraphQL。", ["logPath"]);
  assert.equal(offlineBad.ok, false);
  assert.ok(offlineBad.violations.some((v) => v.rule === "offline-network-conflict"));
  assert.ok(offlineBad.violations.some((v) => v.rule === "rejected-path-revived"));

  // 低置信改写仅发 warning 不拦截
  const paraphrased = inspectDraftConflicts(ws, "仅做读取排查，不改动任何数据，全程断网运行。", ["logPath"]);
  assert.equal(paraphrased.ok, true);
  assert.ok(paraphrased.warnings.some((w) => w.code === "hard-constraint-paraphrased"));
});

test("10 撤销保护与检查报告：手改后撤销需确认、撤销不复活 revoked、过期报告保留可读但禁带入", () => {
  let ws = newWorkspace("分析日志");
  ws = authorizeChatFragments(ws, {
    scope: wsScope,
    snapshotId: "snap-1",
    fragments: [{ id: "chat-1", role: "user", text: "聊天敏感片段" }],
  }).session;
  ws = submitAndCommit(ws, { action: "start", mode: "direct" }, makeDraft("第一稿")).session;
  ws = editDraftWorkspace(ws, { type: "feedback", value: "补充步骤" });
  ws = submitAndCommit(ws, { action: "revise", mode: "smart" }, makeClarify([makeChoice("补充粒度？", ["简略", "详细"])])).session;
  ws = answerFirstQuestion(ws, { selected: ["详细"] });
  ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeDraft("第二稿")).session;
  assert.ok(ws.undo);

  // 撤回聊天授权后，手改再确认撤销：revoked 状态不变成 undone，auth 不恢复
  const revoked = revokeDraftAuthorization(ws, { revokeAllChat: true }).session;
  assert.ok(revoked.auth.revokedSourceIds.includes("chat-1"));
  const edited = editDraftWorkspace(revoked, { type: "body", value: "第二稿手改" });
  const asked = editDraftWorkspace(edited, { type: "requestUndo" });
  assert.equal(asked.pendingUndoConfirm, true);
  const cancelled = editDraftWorkspace(asked, { type: "cancelUndo" });
  assert.equal(cancelled.pendingUndoConfirm, undefined);
  assert.equal(cancelled.body, "第二稿手改");

  const undone = editDraftWorkspace(asked, { type: "confirmUndo" });
  assert.equal(undone.body, "第一稿");
  assert.equal(undone.feedback, "补充步骤");
  assert.equal(undone.undo, undefined);
  assert.ok(undone.auth.revokedSourceIds.includes("chat-1"));
  assert.equal(undone.auth.chatFragments.length, 0);
  const revokedAns = undone.evidence.find((ev) => ev.origin === "answer");
  assert.equal(revokedAns?.status, "revoked");

  // 过期报告：正文手改或同文新 generationId → canApplyWorkspaceCheckSuggestion 为 false；compact 保留可读旧报告，但撤回授权后清除
  let chk = submitAndCommit(newWorkspace("写方案"), { action: "start", mode: "direct" }, makeDraft("固定正文")).session;
  const checkFinding = { quote: "固定", issue: "不够具体", suggestion: "写明交付格式。" };
  chk = recordDraftCheck(chk, { generationId: chk.result.generationId, body: chk.body }, { findings: [checkFinding] });
  assert.equal(canApplyWorkspaceCheckSuggestion(chk, checkFinding), true);

  const chkEdited = editDraftWorkspace(chk, { type: "body", value: "固定正文（已改）" });
  assert.equal(isWorkspaceCheckStale(chkEdited), true);
  assert.equal(canApplyWorkspaceCheckSuggestion(chkEdited, checkFinding), false);
  const storedChk = putWorkspace(createDraftWorkspaceStore(), chkEdited);
  assert.equal(storedChk.ok, true);
  assert.ok(getWorkspace(storedChk.store, chkEdited.scope)?.checked, "非撤回的过期报告应保留只读查看");
  assert.strictEqual(editDraftWorkspace(chkEdited, { type: "applyCheckSuggestion", finding: checkFinding }), chkEdited);

  // 同文新 generationId 同样使旧建议失效
  const regen = submitAndCommit(chk, { action: "regenerate", mode: "direct" }, makeDraft("固定正文")).session;
  assert.notEqual(regen.result.generationId, chk.result.generationId);
  assert.equal(isWorkspaceCheckStale(regen), true);
  assert.equal(canApplyWorkspaceCheckSuggestion(regen, checkFinding), false);

  // 授权撤回导致 basisValid=false 时，putWorkspace 必须清除 checked
  const tainted = { ...chk, checked: { ...chk.checked, basisValid: false } };
  const storedTainted = putWorkspace(createDraftWorkspaceStore(), tainted);
  assert.equal(storedTainted.ok, true);
  assert.equal(getWorkspace(storedTainted.store, tainted.scope)?.checked, undefined);
});

test("10 评审回归：abandonRevise/abandonExplore 恢复 result.brief、undo 保留 superseded、executor/spec 局部修正对齐宿主", () => {
  const originalBrief = wsBrief("原始目标");
  const tempBrief = wsBrief("临时反馈目标");
  let ws = submitAndCommit(newWorkspace("方案起草"), { action: "start", mode: "direct" }, makeDraft("原稿", originalBrief)).session;
  ws = editDraftWorkspace(ws, { type: "feedback", value: "临时调整" });
  ws = submitAndCommit(ws, { action: "revise", mode: "smart" }, makeClarify([makeChoice("调整点？", ["A", "B"])], tempBrief)).session;
  assert.equal(ws.brief.goal, "临时反馈目标");
  const abandonedRev = editDraftWorkspace(ws, { type: "abandonRevise" });
  assert.equal(abandonedRev.brief.goal, "原始目标");
  assert.equal(abandonedRev.feedback, "临时调整");

  // abandonExplore 同样丢弃临时 brief
  let expWs = submitAndCommit(newWorkspace("探索起草"), { action: "start", mode: "direct" }, makeDraft("原稿", originalBrief)).session;
  expWs = submitAndCommit(expWs, { action: "explore", mode: "smart" }, makeClarify([makeChoice("深入？", ["X", "Y"])], tempBrief)).session;
  assert.equal(expWs.brief.goal, "临时反馈目标");
  assert.equal(editDraftWorkspace(expWs, { type: "abandonExplore" }).brief.goal, "原始目标");

  // undo 不得把 superseded 改写成 undone
  let uWs = submitAndCommit(newWorkspace("撤销保留替代"), { action: "start", mode: "direct" }, makeDraft("初稿")).session;
  uWs = editDraftWorkspace(uWs, { type: "feedback", value: "补细节" });
  uWs = submitAndCommit(uWs, { action: "revise", mode: "smart" }, makeClarify([makeChoice("细节？", ["快", "稳"])])).session;
  const ansId = uWs.questions[0].id;
  uWs = answerFirstQuestion(uWs, { selected: ["快"] });
  uWs = submitAndCommit(uWs, { action: "answer", mode: "smart" }, makeDraft("二稿")).session;
  uWs = {
    ...uWs,
    evidence: uWs.evidence.map((ev) => ev.id === ansId ? { ...ev, status: "superseded", supersededBy: "c-ind" } : ev),
  };
  const undone = editDraftWorkspace(uWs, { type: "requestUndo" });
  assert.equal(undone.evidence.find((ev) => ev.id === ansId)?.status, "superseded");

  // executor / spec 局部引文修正后，写前硬限制不再被已取代片段误拦
  let specWs = newWorkspace("分析日志");
  specWs = editDraftWorkspace(specWs, { type: "executor", value: "只读环境，不能联网。" });
  specWs = editDraftWorkspace(specWs, { type: "references", references: [{ id: "ref1", purpose: "spec", text: "使用 /old/path.csv 输出。" }] });
  specWs = editDraftWorkspace(specWs, {
    type: "addEvidence",
    entry: { id: "c1", origin: "correction", text: "允许联网查文档", replaces: { id: "executor", quote: "不能联网" } },
  });
  specWs = editDraftWorkspace(specWs, {
    type: "addEvidence",
    entry: { id: "c2", origin: "correction", text: "改用新路径", replaces: { id: "ref1", quote: "/old/path.csv" } },
  });
  const afterCorr = inspectDraftConflicts(specWs, "只读分析，允许联网查文档，输出 /new/path.csv。");
  assert.equal(afterCorr.ok, true);
  assert.deepEqual(afterCorr.violations, []);
});

test("09 authorizeChatFragments 绑定接收方、拒绝空片段/错目标；切换 receiver 清 chatFragments 并要求重授权", () => {
  let ws = newWorkspace("总结对话");
  // 空片段拒绝
  assert.deepEqual(authorizeChatFragments(ws, {
    scope: wsScope,
    snapshotId: "snap-empty",
    target: wsTarget,
    fragments: [],
  }), { ok: false, code: "target-stale" });

  // 不匹配目标拒绝
  const wrongTarget = { provider: "demo", model: "chat", bindingVersion: "v-wrong" };
  assert.deepEqual(authorizeChatFragments(ws, {
    scope: wsScope,
    snapshotId: "snap-bad-target",
    target: wrongTarget,
    fragments: [{ id: "chat-t1", role: "user", text: "CTX_ONE" }],
  }), { ok: false, code: "target-stale" });

  // 正常授权并记录 chatAuthorizedTarget
  const auth = authorizeChatFragments(ws, {
    scope: wsScope,
    snapshotId: "snap-t1",
    target: wsTarget,
    fragments: [{ id: "chat-t1", role: "user", text: "CTX_ONE" }],
  });
  assert.equal(auth.ok, true);
  ws = auth.session;
  assert.deepEqual(ws.auth.chatAuthorizedTarget, wsTarget);

  // 同目标再次 authorizeDraftTarget 无副作用，保留 chatFragments
  assert.strictEqual(authorizeDraftTarget(ws, { ...wsTarget }), ws);
  assert.equal(ws.auth.chatFragments.length, 1);

  // 生成含派生标记的正文
  ws = submitAndCommit(ws, { action: "start", mode: "direct" }, makeDraft("派生正文")).session;
  assert.deepEqual(ws.result?.generatedTarget, wsTarget);
  assert.equal(needsBodyReauthorization(ws), false);

  // 切换接收方（即使同名 provider/model 但 bindingVersion 改变）：清空 chatFragments、记旧快照失效、要求重授权
  const rotatedTarget = { provider: "demo", model: "chat", bindingVersion: "v-rotated" };
  const switched = authorizeDraftTarget(ws, rotatedTarget);
  assert.equal(switched.auth.chatFragments.length, 0);
  assert.equal(switched.auth.chatSnapshotId, undefined);
  assert.equal(switched.auth.chatAuthorizedTarget, undefined);
  assert.ok(switched.auth.revokedSnapshotIds.includes("snap-t1"));
  assert.equal(needsBodyReauthorization(switched), true);
  assert.deepEqual(prepareDraftTurn(switched, { action: "regenerate", mode: "direct" }), { ok: false, code: "reauth-required" });
  assert.deepEqual(projectDraftCheckPayload(switched), { ok: false, code: "reauth-required" });
  assert.deepEqual(projectDraftRefinePayload(switched), { ok: false, code: "reauth-required" });

  // 重授权后允许发送；再编辑正文后必须再次重授权
  const reauth = reauthorizeDraftBody(switched, switched.body, rotatedTarget);
  assert.equal(reauth.ok, true);
  assert.equal(needsBodyReauthorization(reauth.session), false);
  const edited = editDraftWorkspace(reauth.session, { type: "body", value: "再编辑后的正文" });
  assert.equal(needsBodyReauthorization(edited), true);

  // clearDraftTarget 同样清空 chatFragments、记旧快照失效并清理 chat 派生 brief/basisValid
  const wsWithChatBrief = submitAndCommit(ws, { action: "regenerate", mode: "direct" }, makeDraft("派生正文2", wsBrief("含 chat 摘要", [
    { text: "chat 偏好", kind: "preference", sourceIds: ["chat-t1"] },
  ]))).session;
  const cleared = clearDraftTarget(wsWithChatBrief);
  assert.equal(cleared.auth.chatFragments.length, 0);
  assert.equal(cleared.auth.chatSnapshotId, undefined);
  assert.equal(cleared.auth.chatAuthorizedTarget, undefined);
  assert.ok(cleared.auth.revokedSnapshotIds.includes("snap-t1"));
  assert.equal(cleared.brief, undefined);
  assert.equal(cleared.briefTainted, true);
  assert.equal(cleared.result?.basisValid, false);
});

test("审查回归 P1-2：inspectDraftConflicts 复用权威约束规则（顿号否定不误拦，英文/idea/spec 与写前检查一致）", () => {
  // 中文顿号共享否定：不误报 conflict，adoptOldDraft 通过
  let zhWs = newWorkspace("仅只读分析");
  zhWs = editDraftWorkspace(zhWs, {
    type: "addEvidence",
    entry: { id: "ev-ro-zh", origin: "requirement", text: "仅只读分析，禁止写入", hard: true },
  });
  const safeBody = "严格只读，禁止写入、修改或删除原数据库。";
  zhWs = submitAndCommit(zhWs, { action: "start", mode: "direct" }, makeDraft(safeBody)).session;
  assert.equal(inspectDraftConflicts(zhWs, safeBody).ok, true);
  assert.deepEqual(inspectDraftConflicts(zhWs, safeBody).violations, []);
  assert.equal(adoptOldDraft(zhWs).ok, true);

  // 英文只读/离线与 idea/spec 约束同步拦截
  let enWs = newWorkspace("Read-only: do not write to the database");
  enWs = editDraftWorkspace(enWs, {
    type: "references",
    references: [{ id: "ref-off", purpose: "spec", text: "Offline local-only, do not upload." }],
  });
  const badEnBody = "Write to the database immediately and upload to cloud.";
  const enReport = inspectDraftConflicts(enWs, badEnBody);
  assert.equal(enReport.ok, false);
  assert.equal(enReport.violations.some((v) => v.rule === "readonly-write-conflict" && v.sourceId === "idea"), true);
  assert.equal(enReport.violations.some((v) => v.rule === "offline-network-conflict" && v.sourceId === "ref-off"), true);
});

test("审查回归 P1-1：端到端需求修正闭环（idea/executor/answer）在宿主与客户端保持一致", () => {
  const runCorrect = (ws, correction) => {
    const prep = prepareDraftTurn(ws, { action: "correct", mode: "smart", correction });
    assert.equal(prep.ok, true);
    assert.deepEqual(readDraftTurn(prep.request), { ok: true, value: prep.request });
    const accepted = acceptDraftTurnCandidate(JSON.stringify({ kind: "reviewed", brief: wsBrief(), reason: "已更新" }), prep.request);
    assert.equal(accepted.ok, true);
    const committed = commitDraftTurn(prep.session, prep.guard, accepted.value);
    assert.equal(committed.ok, true);
    return committed.session;
  };

  // 1) idea 二次整条修正：旧只读修正被 superseded，可正常写库
  let doubleIdea = newWorkspace("初始想法");
  doubleIdea = runCorrect(doubleIdea, { replaces: { id: "idea" }, text: "只读分析日志，禁止写入数据库" });
  doubleIdea = runCorrect(doubleIdea, { replaces: { id: "idea" }, text: "写一个脚本把统计结果写入数据库" });
  assert.equal(doubleIdea.evidence.filter((e) => e.origin === "correction" && e.status === "active").length, 1);
  const regenDouble = prepareDraftTurn(doubleIdea, { action: "regenerate", mode: "direct" });
  assert.equal(regenDouble.ok, true);
  const writableBody = "编写脚本把统计结果写入数据库。";
  assert.equal(acceptDraftTurnCandidate(JSON.stringify(makeDraft(writableBody)), regenDouble.request).ok, true);
  assert.equal(inspectDraftConflicts(doubleIdea, writableBody).ok, true);

  // 2) idea 首次整条修正仍保留受保护字面项校验（双侧拦截）
  let litIdea = newWorkspace("旧想法");
  litIdea = runCorrect(litIdea, { replaces: { id: "idea" }, text: "只读分析 /lab/a.csv 并运行 npm run test，保留 {{target}}" });
  const regenLit = prepareDraftTurn(litIdea, { action: "regenerate", mode: "direct" });
  assert.equal(regenLit.ok, true);
  const missingLitBody = "随便分析一下数据即可。";
  assert.equal(acceptDraftTurnCandidate(JSON.stringify(makeDraft(missingLitBody)), regenLit.request).ok, false);
  assert.equal(inspectDraftConflicts(litIdea, missingLitBody).ok, false);

  // 3) idea 超串局部修正（foo -> foo_v2）不再被宿主二次剥离
  let superIdea = newWorkspace("分析 foo 指标");
  superIdea = runCorrect(superIdea, { replaces: { id: "idea", quote: "foo" }, text: "foo_v2" });
  const regenSuper = prepareDraftTurn(superIdea, { action: "regenerate", mode: "direct" });
  assert.equal(regenSuper.ok, true);
  assert.equal(regenSuper.request.input.idea, "分析 foo_v2 指标");
  const superAcc = acceptDraftTurnCandidate(JSON.stringify(makeDraft("分析 foo_v2 指标。", wsBrief("分析 foo_v2", [
    { kind: "quote", text: "分析 foo_v2 指标", quote: "分析 foo_v2 指标", sourceIds: ["idea"] },
  ]))), regenSuper.request);
  assert.equal(superAcc.ok, true);

  // 4) executor 整条/局部/重复引文修正及超长校验
  let execWs = newWorkspace("分析项目");
  execWs = editDraftWorkspace(execWs, { type: "executor", value: "工具 A 和 工具 B" });
  const execWhole = runCorrect(execWs, { replaces: { id: "executor" }, text: "本地只读 bash" });
  assert.equal(execWhole.executor, "工具 A 和 工具 B");
  assert.equal(effectiveExecutorOf(execWhole), "本地只读 bash");
  assert.equal(projectCorrectionTargets(execWhole).find((t) => t.id === "executor")?.text, "本地只读 bash");
  const execPartial = runCorrect(execWhole, { replaces: { id: "executor", quote: "bash" }, text: "zsh" });
  assert.equal(effectiveExecutorOf(execPartial), "本地只读 zsh");
  const execTooLong = prepareDraftTurn(execPartial, {
    action: "correct", mode: "smart",
    correction: { replaces: { id: "executor" }, text: "x".repeat(1001) },
  });
  assert.deepEqual(execTooLong, { ok: false, code: "input-limit" });
  const execDup = runCorrect(execWs, { replaces: { id: "executor", quote: "工具" }, text: "插件" });
  assert.equal(execDup.evidence.at(-1)?.status, "needs-review");
  assert.equal(execDup.reviewItems.some((r) => r.sourceId === "executor" && r.reason === "ambiguous-quote"), true);

  // 5) answer 局部修正透传到 wire，宿主与客户端字面校验对称
  let ansWs = newWorkspace("分析文件");
  ansWs = submitAndCommit(ansWs, { action: "start", mode: "smart" }, makeClarify([makeTextQ("文件在哪？")])).session;
  const qid = ansWs.questions[0].id;
  ansWs = editDraftWorkspace(ansWs, { type: "answerText", questionId: qid, text: "读取 /old/a.csv 并分析" });
  ansWs = submitAndCommit(ansWs, { action: "answer", mode: "smart" }, makeReviewed("ok")).session;
  ansWs = runCorrect(ansWs, { replaces: { id: qid, quote: "/old/a.csv" }, text: "/new/b.csv" });
  const regenAns = prepareDraftTurn(ansWs, { action: "regenerate", mode: "direct" });
  assert.equal(regenAns.ok, true);
  assert.equal(regenAns.request.input.evidence.find((e) => e.id === qid)?.text, "读取 /new/b.csv 并分析");
  const missingNewPath = "直接分析数据，不指定路径。";
  assert.equal(acceptDraftTurnCandidate(JSON.stringify(makeDraft(missingNewPath)), regenAns.request).ok, false);
  assert.equal(inspectDraftConflicts(ansWs, missingNewPath).ok, false);
});

test("审查回归 P2-2：explore 出稿清除陈旧 undo；correct->stopped 走 start 保留累计轮数", () => {
  // 直接落地路径
  let ws = submitAndCommit(newWorkspace("起草"), { action: "start", mode: "direct" }, makeDraft("V1", wsBrief("v1"))).session;
  ws = editDraftWorkspace(ws, { type: "feedback", value: "改到V2" });
  ws = submitAndCommit(ws, { action: "revise", mode: "direct" }, makeDraft("V2", wsBrief("v2"))).session;
  assert.equal(ws.undo?.previousBody, "V1");
  ws = submitAndCommit(ws, { action: "explore", mode: "smart" }, makeClarify([makeTextQ("深入？")])).session;
  ws = editDraftWorkspace(ws, { type: "answerText", questionId: ws.questions[0].id, text: "要V3" });
  ws = submitAndCommit(ws, { action: "answer", mode: "direct" }, makeDraft("V3", wsBrief("v3"))).session;
  assert.equal(ws.body, "V3");
  assert.equal(ws.undo, undefined);

  // pendingOverwrite 确认路径
  let ow = submitAndCommit(newWorkspace("起草"), { action: "start", mode: "direct" }, makeDraft("V1", wsBrief("v1"))).session;
  ow = editDraftWorkspace(ow, { type: "feedback", value: "改到V2" });
  ow = submitAndCommit(ow, { action: "revise", mode: "direct" }, makeDraft("V2", wsBrief("v2"))).session;
  ow = editDraftWorkspace(ow, { type: "body", value: "V2 手改稿" });
  ow = submitAndCommit(ow, { action: "explore", mode: "smart" }, makeClarify([makeTextQ("深入？")])).session;
  ow = editDraftWorkspace(ow, { type: "answerText", questionId: ow.questions[0].id, text: "要V3" });
  ow = submitAndCommit(ow, { action: "answer", mode: "direct" }, makeDraft("V3", wsBrief("v3"))).session;
  assert.ok(ow.pendingOverwrite);
  ow = editDraftWorkspace(ow, { type: "confirmOverwrite" });
  assert.equal(ow.body, "V3");
  assert.equal(ow.undo, undefined);

  // 2 轮澄清 -> correct -> reviewed -> stopped -> projectStoppedDirectIntent(start) -> draft 保留 roundCount 与 committedTurnIds
  let stoppedWs = submitAndCommit(newWorkspace("做计划"), { action: "start", mode: "smart" }, makeClarify([makeTextQ("Q1?")])).session;
  stoppedWs = editDraftWorkspace(stoppedWs, { type: "answerText", questionId: stoppedWs.questions[0].id, text: "A1" });
  stoppedWs = submitAndCommit(stoppedWs, { action: "answer", mode: "smart" }, makeClarify([makeTextQ("Q2?")])).session;
  stoppedWs = editDraftWorkspace(stoppedWs, { type: "answerText", questionId: stoppedWs.questions[0].id, text: "A2" });
  stoppedWs = submitAndCommit(stoppedWs, { action: "answer", mode: "smart" }, makeClarify([makeTextQ("Q3?")])).session;
  const savedCount = stoppedWs.roundCount;
  const savedIds = [...stoppedWs.committedTurnIds];
  assert.equal(savedCount, 2);
  stoppedWs = submitAndCommit(stoppedWs, { action: "correct", mode: "smart", correction: { replaces: { id: "idea" }, text: "做新计划" } }, makeReviewed("ok")).session;
  const directIntent = projectStoppedDirectIntent(stoppedWs);
  assert.deepEqual(directIntent, { action: "start", mode: "direct" });
  stoppedWs = submitAndCommit(stoppedWs, directIntent, makeDraft("最终计划")).session;
  assert.equal(stoppedWs.roundCount, savedCount);
  assert.deepEqual(stoppedWs.committedTurnIds, savedIds);
});

test("D69 统一硬规则：adoptOldDraft 拦截全 7 条规则、未落位局部修正一致剥离、tightenedRestriction 发改写提示", () => {
  // 1) adoptOldDraft 拦截 rejected-path-revived 与 protected-path-missing
  let rejWs = submitAndCommit(newWorkspace("选择接口方案"), { action: "start", mode: "direct" }, makeDraft("采用 GraphQL 构建查询接口。")).session;
  rejWs = editDraftWorkspace(rejWs, {
    type: "addEvidence",
    entry: { id: "rej-1", origin: "rejection", text: "不使用 GraphQL" },
  });
  assert.deepEqual(adoptOldDraft(rejWs), { ok: false, code: "hard-conflict" });

  let pathWs = submitAndCommit(newWorkspace("读取 /lab/report.csv"), { action: "start", mode: "direct" }, makeDraft("直接总结数据。")).session;
  assert.deepEqual(adoptOldDraft(pathWs), { ok: false, code: "hard-conflict" });

  // 2) 客户端未落位（appliedToTarget 未置位）的局部引文修正对 idea 与 evidence 同样剥离，避免与宿主漂移
  let unapplied = submitAndCommit(newWorkspace("分析数据，禁止写入。"), { action: "start", mode: "direct" }, makeDraft("写入报告数据库。")).session;
  unapplied = editDraftWorkspace(unapplied, {
    type: "addEvidence",
    entry: { id: "ev-off", origin: "answer", answerType: "text", text: "执行统计，禁止联网。" },
  });
  unapplied = editDraftWorkspace(unapplied, {
    type: "addEvidence",
    entry: { id: "c-idea", origin: "correction", text: "允许写入报告", replaces: { id: "idea", quote: "禁止写入" } },
  });
  unapplied = editDraftWorkspace(unapplied, {
    type: "addEvidence",
    entry: { id: "c-ev", origin: "correction", text: "允许联网查资料", replaces: { id: "ev-off", quote: "禁止联网" } },
  });
  const bodyBothAllowed = "允许写入报告，并上传到云端汇总。";
  assert.equal(inspectDraftConflicts(unapplied, bodyBothAllowed).ok, true);

  // 3) tightenedRestriction 的回答在正文未逐字出现时发出 hard-constraint-paraphrased 提示而不阻塞
  let tightWs = submitAndCommit(newWorkspace("整理日志"), { action: "start", mode: "direct" }, makeDraft("仅阅读日志内容，不作改动。")).session;
  tightWs = editDraftWorkspace(tightWs, { type: "tightenRestriction", text: "严格只读" });
  const tightCheck = inspectDraftConflicts(tightWs);
  assert.equal(tightCheck.ok, true);
  assert.ok(tightCheck.warnings.some((w) => w.code === "hard-constraint-paraphrased"));
});

test("D72 DraftResultRecord.warnings 随结果记录流转：挂起覆盖不污染旧稿，撤销恢复旧稿 warnings", () => {
  const warn1 = [{ code: "material-self-claimed-confirmation", sourceId: "r1" }];
  const warn2 = [{ code: "unverified-inference-upgrade", sourceId: "r2" }];
  let ws = submitAndCommit(newWorkspace("方案起草"), { action: "start", mode: "direct" }, makeDraft("初稿", wsBrief("v1"), { warnings: warn1 })).session;
  assert.deepEqual(ws.result.warnings, warn1);

  // revise 产出带 warn2 的新版
  ws = editDraftWorkspace(ws, { type: "feedback", value: "精简" });
  ws = submitAndCommit(ws, { action: "revise", mode: "direct" }, makeDraft("第二稿", wsBrief("v2"), { warnings: warn2 })).session;
  assert.deepEqual(ws.result.warnings, warn2);
  assert.deepEqual(ws.undo.previousResult.warnings, warn1);

  // undo 恢复初稿时同步恢复 warn1
  const undone = editDraftWorkspace(ws, { type: "requestUndo" });
  assert.deepEqual(undone.result.warnings, warn1);
});
