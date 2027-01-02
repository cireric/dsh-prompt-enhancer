import assert from "node:assert/strict";
import test from "node:test";
import {
  hasUnsubmittedQuestionDraft,
  previewCorrectionImpact,
  projectBriefSummary,
  projectCorrectionTargets,
  projectHistoryGroups,
  projectOldDraftDiff,
  projectQuestionControls,
  projectRoundBadge,
  projectStoppedDirectIntent,
} from "../src/client/utils/draft-exploration-view.ts";
import {
  authorizeChatFragments,
  commitDraftTurn,
  createDraftWorkspace,
  editDraftWorkspace,
  prepareDraftTurn,
  revokeDraftAuthorization,
  viewOldDraft,
} from "../src/client/utils/draft-session.ts";

const TARGET = { provider: "demo", model: "chat", bindingVersion: "v1" };
const SCOPE = { instanceId: "inst-1", chatId: "chat-a", entryGeneration: 1 };

const makeBrief = (goal = "理解陌生仓库", items = [], stage = "explore") => ({
  goal,
  stage,
  deliverable: "可执行提示词",
  items,
});

const makeChoice = (question, options = ["本地", "云端"], type = "single", recommendation) => ({
  type,
  question,
  impact: `影响：${question}`,
  options,
  ...(recommendation ? { recommendation } : {}),
});

const makeClarify = (questions, brief = makeBrief()) => ({ kind: "clarify", brief, questions });
const makeDraft = (body = "分析仓库结构。", brief = makeBrief(), extra = {}) => ({
  kind: "draft",
  brief,
  body,
  assumptions: [],
  ...extra,
});
const makeReviewed = (reason = "无进一步信息增益", brief = makeBrief()) => ({
  kind: "reviewed",
  brief,
  reason,
});

function newWs(idea = "帮我理解陌生仓库") {
  return createDraftWorkspace(SCOPE, idea, { target: TARGET });
}

function submitAndCommit(ws, intent, result) {
  const prep = prepareDraftTurn(ws, intent);
  assert.equal(prep.ok, true, `prepareDraftTurn failed: ${JSON.stringify(prep)}`);
  const committed = commitDraftTurn(prep.session, prep.guard, result);
  assert.equal(committed.ok, true, `commitDraftTurn failed: ${JSON.stringify(committed)}`);
  return committed.session;
}

test("projectRoundBadge: 展示真实轮次而不预测总数，检查点绝不展示第 round+1 轮", () => {
  let ws = newWs();
  assert.equal(projectRoundBadge(ws), null);

  ws = submitAndCommit(ws, { action: "start", mode: "smart" }, makeClarify([makeChoice("Q1")]));
  assert.deepEqual(projectRoundBadge(ws), { kind: "active", round: 1 });

  for (let i = 1; i <= 3; i++) {
    ws = editDraftWorkspace(ws, { type: "toggleOption", questionId: ws.questions[0].id, option: "本地" });
    ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeClarify([makeChoice(`Q${i + 1}`)]));
    if (i < 3) {
      assert.deepEqual(projectRoundBadge(ws), { kind: "active", round: i + 1 });
    }
  }
  // 第 3 轮后进入检查点：必须是已完成第 3 轮，不得展示第 4 轮
  assert.equal(ws.step, "checkpoint");
  assert.deepEqual(projectRoundBadge(ws), { kind: "completed", round: 3 });
  assert.equal("total" in projectRoundBadge(ws), false);

  // 点击继续展开后才是 active 第 4 轮
  ws = editDraftWorkspace(ws, { type: "continueCheckpoint" });
  assert.deepEqual(projectRoundBadge(ws), { kind: "active", round: 4 });

  // stopped 与 result 均展示已完成轮次
  ws = editDraftWorkspace(ws, { type: "toggleOption", questionId: ws.questions[0].id, option: "本地" });
  ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeReviewed("足够"));
  assert.deepEqual(projectRoundBadge(ws), { kind: "completed", round: 4 });

  ws = submitAndCommit(ws, { action: "answer", mode: "direct" }, makeDraft("完成稿"));
  assert.deepEqual(projectRoundBadge(ws), { kind: "completed", round: 4 });
});

test("projectStoppedDirectIntent: 按 T3 严格映射 answer / revise / regenerate / start", () => {
  // answer 停止
  let ws = newWs();
  ws = submitAndCommit(ws, { action: "start", mode: "smart" }, makeClarify([makeChoice("Q1")]));
  ws = editDraftWorkspace(ws, { type: "toggleOption", questionId: ws.questions[0].id, option: "本地" });
  ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeReviewed());
  assert.deepEqual(projectStoppedDirectIntent(ws), { action: "answer", mode: "direct" });

  // correct 停止且无稿 → start
  let noDraft = newWs();
  noDraft = submitAndCommit(noDraft, { action: "correct", mode: "smart", correction: { replaces: { id: "idea" }, text: "新想法" } }, makeReviewed());
  assert.deepEqual(projectStoppedDirectIntent(noDraft), { action: "start", mode: "direct" });

  // correct 停止且有稿 → regenerate
  let withDraft = submitAndCommit(newWs(), { action: "start", mode: "direct" }, makeDraft());
  withDraft = submitAndCommit(withDraft, { action: "correct", mode: "smart", correction: { replaces: { id: "idea" }, text: "新想法" } }, makeReviewed());
  assert.deepEqual(projectStoppedDirectIntent(withDraft), { action: "regenerate", mode: "direct" });

  // correct 停止且有 pendingRevision → revise
  let withRev = submitAndCommit(newWs(), { action: "start", mode: "direct" }, makeDraft());
  withRev = editDraftWorkspace(withRev, { type: "feedback", value: "补充测试要求" });
  withRev = submitAndCommit(withRev, { action: "revise", mode: "smart" }, makeClarify([makeChoice("Q1")]));
  withRev = submitAndCommit(withRev, { action: "correct", mode: "smart", correction: { replaces: { id: "idea" }, text: "新想法" } }, makeReviewed());
  assert.deepEqual(projectStoppedDirectIntent(withRev), { action: "revise", mode: "direct" });
});

test("projectQuestionControls: 推荐不预选、空白可直出、部分回答可继续、提示 explore/revise/initial", () => {
  let ws = newWs();
  ws = submitAndCommit(ws, { action: "start", mode: "smart" }, makeClarify([
    makeChoice("部署方式？", ["本地", "云端"], "single", { option: "本地", reason: "更安全" }),
    makeChoice("关注点？", ["架构", "测试", "性能"], "multiple"),
  ]));

  // 初始未预选推荐选项（即使外部传入 canSubmitSmart=true，无有效回答仍禁止继续）
  const initial = projectQuestionControls(ws, true, true);
  assert.equal(initial.hasAnyAnswer, false);
  assert.equal(initial.canContinue, false);
  assert.equal(initial.canGenerateDirect, true);
  assert.equal(initial.mayGenerateNotice, "initial");
  assert.deepEqual(initial.items[0].selected, []);
  assert.equal(hasUnsubmittedQuestionDraft(ws), false);

  // 仅填第二题补充文字即视为有效部分回答
  ws = editDraftWorkspace(ws, { type: "answerText", questionId: ws.questions[1].id, text: "只看入口" });
  const partial = projectQuestionControls(ws, true, true);
  assert.equal(partial.hasAnyAnswer, true);
  assert.equal(partial.canContinue, true);
  assert.equal(partial.items[0].hasValidAnswer, false);
  assert.equal(partial.items[1].hasValidAnswer, true);
  assert.equal(hasUnsubmittedQuestionDraft(ws), true);

  // 探索组提示 explore
  let exp = submitAndCommit(newWs(), { action: "start", mode: "direct" }, makeDraft());
  exp = submitAndCommit(exp, { action: "explore", mode: "smart" }, makeClarify([makeChoice("深化？")]));
  assert.equal(projectQuestionControls(exp, false, true).mayGenerateNotice, "explore");

  // 改写组提示 revise
  let rev = submitAndCommit(newWs(), { action: "start", mode: "direct" }, makeDraft());
  rev = editDraftWorkspace(rev, { type: "feedback", value: "精简" });
  rev = submitAndCommit(rev, { action: "revise", mode: "smart" }, makeClarify([makeChoice("删哪部分？")]));
  assert.equal(projectQuestionControls(rev, false, true).mayGenerateNotice, "revise");
});

test("projectBriefSummary: 默认折叠配置正确、严格分离模型理解与用户确认、状态清晰", () => {
  // 无 brief 但有 idea → pending-analysis
  const ideaOnly = newWs("帮我写周报");
  assert.equal(projectBriefSummary(ideaOnly, []).status, "pending-analysis");

  // clarify 阶段模型归纳 inference/suggestion/assumption 绝不进入 confirmed
  let ws = submitAndCommit(newWs(), { action: "start", mode: "smart" }, makeClarify(
    [makeChoice("语言？", ["中文", "英文"])],
    makeBrief("写仓库分析提示词", [
      { text: "模型猜你需要 UML 图", kind: "inference", sourceIds: ["idea"] },
      { text: "建议补充目录深度", kind: "suggestion", sourceIds: ["idea"] },
      { text: "未决：是否需要英文版", kind: "pending", sourceIds: ["idea"] },
    ]),
  ));
  const s1 = projectBriefSummary(ws, []);
  assert.deepEqual(s1.defaultExpanded, {
    understanding: true,
    attention: true,
    confirmed: false,
    assumptionsAndMissing: false,
    toVerify: false,
    sources: false,
    history: false,
  });
  assert.equal(s1.status, "current");
  assert.equal(s1.understanding?.isGenerationBasis, false);
  assert.equal(s1.confirmed.length, 0, "model brief items must never appear in confirmed");
  assert.equal(s1.attention.pendingItems.length, 1);
  assert.equal(s1.assumptionsAndMissing.briefItems.length, 2);

  // 未提交修正草稿或问题草稿均提示 pending-analysis
  assert.equal(projectBriefSummary(ws, [], { hasPendingCorrectionDraft: true }).status, "pending-analysis");
  const withAnswerDraft = editDraftWorkspace(ws, { type: "toggleOption", questionId: ws.questions[0].id, option: "中文" });
  assert.equal(projectBriefSummary(withAnswerDraft, []).status, "pending-analysis");

  // 提交回答出稿后，只有真实用户 evidence 进入 confirmed；feedback 不进入 confirmed
  ws = submitAndCommit(withAnswerDraft, { action: "answer", mode: "smart" }, makeDraft("正文", makeBrief("写仓库分析提示词"), {
    assumptions: ["默认按中文"],
    missingInputs: ["仓库地址"],
    toVerify: ["确认分支"],
  }));
  const s2 = projectBriefSummary(ws, [{ code: "unverified-inference-upgrade", sourceId: "idea" }]);
  assert.equal(s2.confirmed.length, 1);
  assert.equal(s2.confirmed[0].origin, "answer");
  assert.deepEqual(s2.confirmed[0].selected, ["中文"]);
  assert.equal(s2.understanding?.isGenerationBasis, true);
  assert.equal(s2.attention.warnings.length, 1);
  assert.equal(s2.assumptionsAndMissing.assumptions[0], "默认按中文");
  assert.equal(s2.assumptionsAndMissing.missingInputs[0], "仓库地址");
  assert.equal(s2.toVerify[0], "确认分支");

  // feedback 记录不进入 confirmed
  const withFeedback = editDraftWorkspace(ws, { type: "addEvidence", entry: { id: "fb1", origin: "feedback", text: "精简一点" } });
  const sWithFb = projectBriefSummary(withFeedback, []);
  assert.equal(sWithFb.confirmed.length, 1);
  assert.equal(sWithFb.confirmed.some((e) => e.id === "fb1"), false);
  assert.equal(sWithFb.status, "diverged");

  // 需求修正导致与原稿分叉 → diverged
  const corr = submitAndCommit(ws, { action: "correct", mode: "smart", correction: { replaces: { id: "idea" }, text: "只读审计" } }, makeReviewed("已更新"));
  assert.equal(projectBriefSummary(corr, []).status, "diverged");

  // 回看旧稿展示旧稿生成依据
  const viewing = viewOldDraft(corr);
  assert.equal(projectBriefSummary(viewing, []).understanding?.isGenerationBasis, true);

  // 仅手改正文 → body-edited
  const bodyEdited = editDraftWorkspace(ws, { type: "body", value: "手改正文" });
  assert.equal(projectBriefSummary(bodyEdited, []).status, "body-edited");

  // 授权撤回导致摘要 tainted
  let tainted = submitAndCommit(newWs(), { action: "start", mode: "direct" }, makeDraft());
  tainted = authorizeChatFragments(tainted, {
    scope: SCOPE,
    snapshotId: "snap-1",
    fragments: [{ id: "chat-1", role: "user", text: "敏感信息" }],
  }).session;
  tainted = submitAndCommit(tainted, { action: "explore", mode: "smart" }, makeClarify([makeChoice("Q1")], makeBrief("敏感目标")));
  tainted = revokeDraftAuthorization(tainted, { removeSourceIds: ["chat-1"] }).session;
  const sTainted = projectBriefSummary(tainted, []);
  assert.equal(sTainted.status, "tainted");
  assert.equal(sTainted.understanding, null);
});

test("projectHistoryGroups: 按真实轮次折叠、保留原话与有效状态、正确标记 canEdit", () => {
  let ws = newWs();
  ws = submitAndCommit(ws, { action: "start", mode: "smart" }, makeClarify([makeChoice("部署？", ["云端", "离线"])]));
  const q1 = ws.questions[0].id;
  ws = editDraftWorkspace(ws, { type: "toggleOption", questionId: q1, option: "云端" });
  ws = editDraftWorkspace(ws, { type: "answerText", questionId: q1, text: "优先 AWS" });
  ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeClarify([makeChoice("语言？", ["中文", "英文"])]));
  const q2 = ws.questions[0].id;
  ws = editDraftWorkspace(ws, { type: "toggleOption", questionId: q2, option: "中文" });
  ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeClarify([makeChoice("风格？", ["简洁", "详尽"])]));
  ws = editDraftWorkspace(ws, { type: "tightenRestriction", text: "禁止写入" });

  // 修正第 1 轮为离线，轮数不重置
  ws = submitAndCommit(ws, {
    action: "correct",
    mode: "smart",
    correction: { replaces: { id: q1 }, text: "完全离线" },
  }, makeClarify([makeChoice("离线格式？", ["Markdown", "JSON"])]));

  const history = projectHistoryGroups(ws);
  assert.deepEqual(history.rounds.map((g) => g.round), [1, 2]);
  assert.equal(history.rounds[0].items[0].originalText, "优先 AWS");
  assert.equal(history.rounds[0].items[0].status, "superseded");
  assert.equal(history.rounds[0].items[0].canEdit, false);
  assert.equal(history.rounds[1].items[0].status, "active");
  assert.equal(history.rounds[1].items[0].canEdit, true);

  const tightened = history.otherEntries.find((e) => e.originalText === "禁止写入");
  assert.ok(tightened);
  assert.equal(tightened.canEdit, false);
});

test("projectCorrectionTargets / previewCorrectionImpact / projectOldDraftDiff 完整覆盖关联影响与冲突", () => {
  let ws = newWs("只读分析，禁止写入。");
  ws = editDraftWorkspace(ws, { type: "executor", value: "仅本地 CLI" });
  ws = submitAndCommit(ws, { action: "start", mode: "smart" }, makeClarify([makeChoice("部署？", ["云端", "离线"])]));
  const cloudId = ws.questions[0].id;
  ws = editDraftWorkspace(ws, { type: "toggleOption", questionId: cloudId, option: "云端" });
  ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeClarify([makeChoice("语言？", ["中文", "英文"])]));
  const langId = ws.questions[0].id;
  ws = editDraftWorkspace(ws, { type: "toggleOption", questionId: langId, option: "中文" });
  ws = editDraftWorkspace(ws, {
    type: "addEvidence",
    entry: { id: "ev-s3", origin: "requirement", text: "使用 AWS S3", dependsOn: [cloudId] },
  });
  ws = editDraftWorkspace(ws, {
    type: "addEvidence",
    entry: { id: "ev-ro", origin: "requirement", text: "只读分析，禁止写入。", hard: true },
  });
  ws = submitAndCommit(ws, { action: "answer", mode: "direct" }, makeDraft("执行写入数据库操作。", makeBrief("旧目标")));

  const targets = projectCorrectionTargets(ws);
  assert.ok(targets.some((t) => t.id === "idea"));
  assert.ok(targets.some((t) => t.id === "executor"));
  assert.ok(targets.some((t) => t.id === cloudId));
  assert.ok(targets.some((t) => t.id === langId));

  const impact = previewCorrectionImpact(ws, cloudId);
  assert.equal(impact.target?.id, cloudId);
  assert.equal(impact.directlyAffected.some((e) => e.id === "ev-s3"), true);
  assert.equal(impact.subsequentAnswers.some((e) => e.id === langId), true);
  assert.equal(impact.willDivergeFromDraft, true);
  assert.equal(impact.preservesRoundCount, true);

  // 旧稿存在硬冲突 → canAdopt === false（按来源分别记录违规）
  const diffConflict = projectOldDraftDiff(ws);
  assert.ok(diffConflict.violations.some((v) => v.rule === "readonly-write-conflict" && v.sourceId === "ev-ro"));
  assert.equal(diffConflict.canAdopt, false);

  // 干净旧稿分叉后可采纳并呈现新旧目标差异
  let clean = newWs("分析仓库");
  clean = submitAndCommit(clean, { action: "start", mode: "direct" }, makeDraft("旧稿正文", makeBrief("旧目标")));
  clean = submitAndCommit(clean, { action: "correct", mode: "smart", correction: { replaces: { id: "idea" }, text: "只读审计" } }, makeReviewed("ok", makeBrief("新目标")));
  const diffClean = projectOldDraftDiff(clean);
  assert.equal(diffClean.diverged, true);
  assert.equal(diffClean.oldGoal, "旧目标");
  assert.equal(diffClean.currentGoal, "新目标");
  assert.equal(diffClean.canAdopt, true);
  assert.equal(diffClean.newCorrections.length, 1);

  // 评审回归：viewingOldDraft=true 且 ws.body !== ws.result.modelBody 时，summary 冲突检查必须针对 modelBody
  let oldConflict = newWs("只读分析");
  oldConflict = editDraftWorkspace(oldConflict, { type: "addEvidence", entry: { id: "ev-ro-view", origin: "requirement", text: "只读分析，禁止写入。", hard: true } });
  oldConflict = submitAndCommit(oldConflict, { action: "start", mode: "direct" }, makeDraft("执行写入数据库。"));
  oldConflict = editDraftWorkspace(oldConflict, { type: "body", value: "仅查看日志。" });
  assert.equal(projectBriefSummary(oldConflict, []).attention.violations.length, 0);
  const viewingConflict = viewOldDraft(oldConflict);
  assert.ok(projectBriefSummary(viewingConflict, []).attention.violations.some((v) => v.rule === "readonly-write-conflict" && v.sourceId === "ev-ro-view"));

  // D69：Brief 摘要合并去重 hard-constraint-paraphrased 并透传 rejected-path-revived 违规
  let rejSummary = editDraftWorkspace(oldConflict, { type: "addEvidence", entry: { id: "rej-gql", origin: "rejection", text: "不使用 GraphQL" } });
  rejSummary = editDraftWorkspace(rejSummary, { type: "body", value: "采用 GraphQL，仅查看日志。" });
  const dupWarn = { code: "hard-constraint-paraphrased", sourceId: "ev-ro-view" };
  const summary = projectBriefSummary(rejSummary, [dupWarn]);
  assert.ok(summary.attention.violations.some((v) => v.rule === "rejected-path-revived" && v.sourceId === "rej-gql"));
  assert.equal(summary.attention.warnings.filter((w) => w.code === "hard-constraint-paraphrased" && w.sourceId === "ev-ro-view").length, 1);

  // 评审回归：explore 组第 3 轮检查点仍展示累计轮次而不跳回 3
  let expBadge = submitAndCommit(newWs(), { action: "start", mode: "smart" }, makeClarify([makeChoice("I1")]));
  for (let i = 1; i <= 2; i++) {
    expBadge = editDraftWorkspace(expBadge, { type: "toggleOption", questionId: expBadge.questions[0].id, option: "本地" });
    expBadge = submitAndCommit(expBadge, { action: "answer", mode: "smart" }, makeClarify([makeChoice(`I${i + 1}`)]));
  }
  expBadge = submitAndCommit(expBadge, { action: "answer", mode: "direct" }, makeDraft("初稿"));
  expBadge = submitAndCommit(expBadge, { action: "explore", mode: "smart" }, makeClarify([makeChoice("E1")]));
  for (let i = 1; i <= 3; i++) {
    expBadge = editDraftWorkspace(expBadge, { type: "toggleOption", questionId: expBadge.questions[0].id, option: "本地" });
    expBadge = submitAndCommit(expBadge, { action: "answer", mode: "smart" }, makeClarify([makeChoice(`E${i + 1}`)]));
  }
  // 2 smart + 1 direct = 3 轮初始 + 3 轮探索 = 累计 6 轮（不跳回组内 3 轮）
  assert.equal(expBadge.step, "checkpoint");
  assert.deepEqual(projectRoundBadge(expBadge), { kind: "completed", round: 6 });

  // 评审回归：授权撤回后的旧稿在 projectOldDraftDiff 标记 reauthRequired 且 canAdopt=false
  let taintedOld = submitAndCommit(newWs("基于对话"), { action: "start", mode: "direct" }, makeDraft("含旧对话正文"));
  taintedOld = authorizeChatFragments(taintedOld, {
    scope: SCOPE,
    snapshotId: "snap-old",
    fragments: [{ id: "chat-old", role: "user", text: "秘密" }],
  }).session;
  taintedOld = submitAndCommit(taintedOld, { action: "explore", mode: "smart" }, makeClarify([makeChoice("Q1")]));
  taintedOld = editDraftWorkspace(taintedOld, { type: "toggleOption", questionId: taintedOld.questions[0].id, option: "本地" });
  taintedOld = submitAndCommit(taintedOld, { action: "answer", mode: "smart" }, makeDraft("引用对话的新稿"));
  taintedOld = revokeDraftAuthorization(taintedOld, { removeSourceIds: ["chat-old"] }).session;
  const taintedDiff = projectOldDraftDiff(taintedOld);
  assert.equal(taintedDiff.reauthRequired, true);
  assert.equal(taintedDiff.canAdopt, false);
});
