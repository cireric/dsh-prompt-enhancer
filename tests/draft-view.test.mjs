import assert from "node:assert/strict";
import test from "node:test";
import { DRAFT_LIMITS } from "../src/draft-limits.ts";
import {
  previewCorrectionImpact,
  projectBriefSummary,
  projectCorrectionTargets,
  projectDraftStepTitle,
  projectHistoryGroups,
  projectOldDraftDiff,
  projectQuestionControls,
  projectReauthScopeSummary,
  projectReceiverStatus,
  projectReferenceEditor,
  projectResultActions,
  projectRoundBadge,
  projectStoppedDirectIntent,
  resolveDraftEscapeAction,
} from "../src/client/utils/draft-view.ts";
import {
  authorizeChatFragments,
  commitDraftTurn,
  createDraftWorkspace,
  editDraftWorkspace,
  prepareDraftTurn,
  revokeDraftAuthorization,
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
  assert.equal(ws.step, "checkpoint");
  assert.deepEqual(projectRoundBadge(ws), { kind: "completed", round: 3 });
  assert.equal("total" in projectRoundBadge(ws), false);

  ws = editDraftWorkspace(ws, { type: "continueCheckpoint" });
  assert.deepEqual(projectRoundBadge(ws), { kind: "active", round: 4 });

  ws = editDraftWorkspace(ws, { type: "toggleOption", questionId: ws.questions[0].id, option: "本地" });
  ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeReviewed("足够"));
  assert.deepEqual(projectRoundBadge(ws), { kind: "completed", round: 4 });

  ws = submitAndCommit(ws, { action: "answer", mode: "direct" }, makeDraft("完成稿"));
  assert.deepEqual(projectRoundBadge(ws), { kind: "completed", round: 4 });
});

test("projectStoppedDirectIntent: 按 T3 严格映射 answer / revise / regenerate / start", () => {
  let ws = newWs();
  ws = submitAndCommit(ws, { action: "start", mode: "smart" }, makeClarify([makeChoice("Q1")]));
  ws = editDraftWorkspace(ws, { type: "toggleOption", questionId: ws.questions[0].id, option: "本地" });
  ws = submitAndCommit(ws, { action: "answer", mode: "smart" }, makeReviewed());
  assert.deepEqual(projectStoppedDirectIntent(ws), { action: "answer", mode: "direct" });

  let noDraft = newWs();
  noDraft = submitAndCommit(noDraft, { action: "correct", mode: "smart", correction: { replaces: { id: "idea" }, text: "新想法" } }, makeReviewed());
  assert.deepEqual(projectStoppedDirectIntent(noDraft), { action: "start", mode: "direct" });

  let withDraft = submitAndCommit(newWs(), { action: "start", mode: "direct" }, makeDraft());
  withDraft = submitAndCommit(withDraft, { action: "correct", mode: "smart", correction: { replaces: { id: "idea" }, text: "新想法" } }, makeReviewed());
  assert.deepEqual(projectStoppedDirectIntent(withDraft), { action: "regenerate", mode: "direct" });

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

  const initial = projectQuestionControls(ws, true, true);
  assert.deepEqual(initial, { canContinue: false, canGenerateDirect: true, mayGenerateNotice: "initial" });

  ws = editDraftWorkspace(ws, { type: "answerText", questionId: ws.questions[1].id, text: "只看入口" });
  const partial = projectQuestionControls(ws, true, true);
  assert.deepEqual(partial, { canContinue: true, canGenerateDirect: true, mayGenerateNotice: "initial" });

  let exp = submitAndCommit(newWs(), { action: "start", mode: "direct" }, makeDraft());
  exp = submitAndCommit(exp, { action: "explore", mode: "smart" }, makeClarify([makeChoice("深化？")]));
  assert.equal(projectQuestionControls(exp, false, true).mayGenerateNotice, "explore");

  let rev = submitAndCommit(newWs(), { action: "start", mode: "direct" }, makeDraft());
  rev = editDraftWorkspace(rev, { type: "feedback", value: "精简" });
  rev = submitAndCommit(rev, { action: "revise", mode: "smart" }, makeClarify([makeChoice("删哪部分？")]));
  assert.equal(projectQuestionControls(rev, false, true).mayGenerateNotice, "revise");
});

test("projectBriefSummary: 严格分离模型理解与用户确认、内建读取 result.warnings、状态清晰", () => {
  const ideaOnly = newWs("帮我写周报");
  assert.equal(projectBriefSummary(ideaOnly).status, "pending-analysis");

  let ws = submitAndCommit(newWs(), { action: "start", mode: "smart" }, makeClarify(
    [makeChoice("语言？", ["中文", "英文"])],
    makeBrief("写仓库分析提示词", [
      { text: "模型猜你需要 UML 图", kind: "inference", sourceIds: ["idea"] },
      { text: "建议补充目录深度", kind: "suggestion", sourceIds: ["idea"] },
      { text: "未决：是否需要英文版", kind: "pending", sourceIds: ["idea"] },
    ]),
  ));
  const s1 = projectBriefSummary(ws);
  assert.equal(s1.status, "current");
  assert.equal(s1.understanding?.isGenerationBasis, false);
  assert.equal(s1.confirmed.length, 0, "model brief items must never appear in confirmed");
  assert.equal(s1.attention.pendingItems.length, 1);
  assert.equal(s1.assumptionsAndMissing.briefItems.length, 2);

  assert.equal(projectBriefSummary(ws, { hasPendingCorrectionDraft: true }).status, "pending-analysis");
  const withAnswerDraft = editDraftWorkspace(ws, { type: "toggleOption", questionId: ws.questions[0].id, option: "中文" });
  assert.equal(projectBriefSummary(withAnswerDraft).status, "pending-analysis");

  ws = submitAndCommit(withAnswerDraft, { action: "answer", mode: "smart" }, makeDraft("正文", makeBrief("写仓库分析提示词"), {
    assumptions: ["默认按中文"],
    missingInputs: ["仓库地址"],
    toVerify: ["确认分支"],
    warnings: [{ code: "unverified-inference-upgrade", sourceId: "idea" }],
  }));
  const s2 = projectBriefSummary(ws);
  assert.equal(s2.confirmed.length, 1);
  assert.equal(s2.confirmed[0].origin, "answer");
  assert.deepEqual(s2.confirmed[0].selected, ["中文"]);
  assert.equal(s2.understanding?.isGenerationBasis, true);
  assert.equal(s2.attention.warnings.length, 1);
  assert.equal(s2.assumptionsAndMissing.assumptions[0], "默认按中文");
  assert.equal(s2.assumptionsAndMissing.missingInputs[0], "仓库地址");
  assert.equal(s2.toVerify[0], "确认分支");

  const withFeedback = editDraftWorkspace(ws, { type: "addEvidence", entry: { id: "fb1", origin: "feedback", text: "精简一点" } });
  const sWithFb = projectBriefSummary(withFeedback);
  assert.equal(sWithFb.confirmed.length, 1);
  assert.equal(sWithFb.confirmed.some((e) => e.id === "fb1"), false);
  assert.equal(sWithFb.status, "diverged");

  const corr = submitAndCommit(ws, { action: "correct", mode: "smart", correction: { replaces: { id: "idea" }, text: "只读审计" } }, makeReviewed("已更新"));
  assert.equal(projectBriefSummary(corr).status, "diverged");

  const viewing = editDraftWorkspace(corr, { type: "viewOldDraft" });
  assert.equal(projectBriefSummary(viewing).understanding?.isGenerationBasis, true);

  const bodyEdited = editDraftWorkspace(ws, { type: "body", value: "手改正文" });
  assert.equal(projectBriefSummary(bodyEdited).status, "body-edited");

  let tainted = submitAndCommit(newWs(), { action: "start", mode: "direct" }, makeDraft());
  tainted = authorizeChatFragments(tainted, {
    scope: SCOPE,
    snapshotId: "snap-1",
    fragments: [{ id: "chat-1", role: "user", text: "敏感信息" }],
  }).session;
  tainted = submitAndCommit(tainted, { action: "explore", mode: "smart" }, makeClarify([makeChoice("Q1")], makeBrief("敏感目标")));
  tainted = revokeDraftAuthorization(tainted, { removeSourceIds: ["chat-1"] }).session;
  const sTainted = projectBriefSummary(tainted);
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

  const diffConflict = projectOldDraftDiff(ws);
  assert.ok(diffConflict.violations.some((v) => v.rule === "readonly-write-conflict" && v.sourceId === "ev-ro"));
  assert.equal(diffConflict.canAdopt, false);

  let clean = newWs("分析仓库");
  clean = submitAndCommit(clean, { action: "start", mode: "direct" }, makeDraft("旧稿正文", makeBrief("旧目标")));
  clean = submitAndCommit(clean, { action: "correct", mode: "smart", correction: { replaces: { id: "idea" }, text: "只读审计" } }, makeReviewed("ok", makeBrief("新目标")));
  const diffClean = projectOldDraftDiff(clean);
  assert.equal(diffClean.diverged, true);
  assert.equal(diffClean.oldGoal, "旧目标");
  assert.equal(diffClean.currentGoal, "新目标");
  assert.equal(diffClean.canAdopt, true);

  // viewingOldDraft=true 且 ws.body !== ws.result.modelBody 时，summary 冲突检查针对 modelBody
  let oldConflict = newWs("只读分析");
  oldConflict = editDraftWorkspace(oldConflict, { type: "addEvidence", entry: { id: "ev-ro-view", origin: "requirement", text: "只读分析，禁止写入。", hard: true } });
  oldConflict = submitAndCommit(oldConflict, { action: "start", mode: "direct" }, makeDraft("执行写入数据库。", makeBrief(), {
    warnings: [{ code: "hard-constraint-paraphrased", sourceId: "ev-ro-view" }],
  }));
  oldConflict = editDraftWorkspace(oldConflict, { type: "body", value: "仅查看日志。" });
  assert.equal(projectBriefSummary(oldConflict).attention.violations.length, 0);
  const viewingConflict = editDraftWorkspace(oldConflict, { type: "viewOldDraft" });
  assert.ok(projectBriefSummary(viewingConflict).attention.violations.some((v) => v.rule === "readonly-write-conflict" && v.sourceId === "ev-ro-view"));

  // D69：Brief 摘要合并去重 hard-constraint-paraphrased 并透传 rejected-path-revived 违规
  let rejSummary = editDraftWorkspace(oldConflict, { type: "addEvidence", entry: { id: "rej-gql", origin: "rejection", text: "不使用 GraphQL" } });
  rejSummary = editDraftWorkspace(rejSummary, { type: "body", value: "采用 GraphQL，仅查看日志。" });
  const summary = projectBriefSummary(rejSummary);
  assert.ok(summary.attention.violations.some((v) => v.rule === "rejected-path-revived" && v.sourceId === "rej-gql"));
  assert.equal(summary.attention.warnings.filter((w) => w.code === "hard-constraint-paraphrased" && w.sourceId === "ev-ro-view").length, 1);

  // explore 组第 3 轮检查点仍展示累计轮次而不跳回 3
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
  assert.equal(expBadge.step, "checkpoint");
  assert.deepEqual(projectRoundBadge(expBadge), { kind: "completed", round: 6 });

  // 授权撤回后的旧稿在 projectOldDraftDiff 标记 reauthRequired 且 canAdopt=false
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

test("projectReauthScopeSummary: 准确反映已撤回聊天、已撤销证据与摘要排除状态", () => {
  let ws = newWs("原始想法");
  ws = authorizeChatFragments(ws, {
    scope: ws.scope,
    snapshotId: "snap-1",
    fragments: [{ id: "chat-1", role: "user", text: "SENSITIVE_CTX" }],
  }).session;
  ws = submitAndCommit(ws, { action: "start", mode: "direct" }, makeDraft("手改前", makeBrief("总结", [
    { kind: "quote", quote: "SENSITIVE_CTX", text: "引用", sourceIds: ["chat-1"] },
  ])));
  ws = editDraftWorkspace(ws, { type: "addEvidence", entry: { id: "ev-derived", origin: "answer", answerType: "text", text: "派生回答", derivedFromSourceIds: ["chat-1"] } });
  ws = revokeDraftAuthorization(ws, { removeSourceIds: ["chat-1"] }).session;

  assert.deepEqual(projectReauthScopeSummary(ws), {
    revokedChatCount: 1,
    revokedEvidenceCount: 1,
    briefExcluded: true,
  });
});

test("projectReferenceEditor + editDraftWorkspace: 单一事实源支持空草稿行且不泄露空行到请求或约束", () => {
  let ws = newWs("整理报告");
  assert.deepEqual(projectReferenceEditor(ws), {
    rows: [{ id: "ref1", purpose: "background", text: "" }],
    nonEmptyCount: 0,
    totalChars: 0,
    exceedsLimit: false,
    canAdd: true,
  });

  // 空列表更新用途保留单行；再点添加扩为 2 行
  ws = editDraftWorkspace(ws, { type: "updateReference", index: 0, patch: { purpose: "spec" } });
  assert.deepEqual(ws.references, [{ id: "ref1", purpose: "spec", text: "" }]);
  ws = editDraftWorkspace(ws, { type: "addReference" });
  assert.deepEqual(ws.references.map((r) => r.id), ["ref1", "ref2"]);
  ws = editDraftWorkspace(ws, { type: "updateReference", index: 0, patch: { text: "A", purpose: "fact" } });
  ws = editDraftWorkspace(ws, { type: "updateReference", index: 1, patch: { text: "B" } });
  ws = editDraftWorkspace(ws, { type: "addReference" });
  ws = editDraftWorkspace(ws, { type: "updateReference", index: 2, patch: { purpose: "spec" } });
  // 清空中间行保留该行与空 spec 行，不撞 ID
  ws = editDraftWorkspace(ws, { type: "updateReference", index: 1, patch: { text: "" } });
  assert.equal(ws.references.length, 3);
  assert.equal(projectReferenceEditor(ws).nonEmptyCount, 1);
  ws = editDraftWorkspace(ws, { type: "removeReference", index: 1 });
  assert.deepEqual(ws.references.map((r) => r.id), ["ref1", "ref3"]);
  ws = editDraftWorkspace(ws, { type: "addReference" });
  assert.equal(new Set(ws.references.map((r) => r.id)).size, ws.references.length);

  // 负样本：仅含空草稿行（含 spec）不得进入 prepareDraftTurn 请求载荷
  let blankSpecWs = editDraftWorkspace(newWs("写周报"), { type: "updateReference", index: 0, patch: { purpose: "spec", text: "   " } });
  const prep = prepareDraftTurn(blankSpecWs, { action: "start", mode: "direct" });
  assert.equal(prep.ok, true);
  assert.equal(prep.request.input.references, undefined);
  assert.equal(projectReferenceEditor(blankSpecWs).nonEmptyCount, 0);

  // 边界：恰好等于上限时不标超限，但禁止继续新增
  const exactWs = editDraftWorkspace(newWs("边界"), {
    type: "references",
    references: [{ id: "ref1", purpose: "background", text: "x".repeat(DRAFT_LIMITS.references) }],
  });
  assert.equal(projectReferenceEditor(exactWs).exceedsLimit, false);
  assert.equal(projectReferenceEditor(exactWs).canAdd, false);

  // 超限标记
  const overWs = editDraftWorkspace(newWs("超限"), {
    type: "references",
    references: [{ id: "ref1", purpose: "background", text: "x".repeat(DRAFT_LIMITS.references + 1) }],
  });
  assert.equal(projectReferenceEditor(overWs).exceedsLimit, true);
  assert.equal(projectReferenceEditor(overWs).canAdd, false);
});

test("projectReceiverStatus / projectDraftStepTitle / projectResultActions 覆盖全状态分支", () => {
  assert.deepEqual(projectReceiverStatus({ kind: "ready", target: TARGET }), { kind: "target", text: "demo / chat", tone: "success" });
  assert.deepEqual(projectReceiverStatus({ kind: "probing" }), { kind: "key", key: "ai.draft.receiverProbing" });
  assert.deepEqual(projectReceiverStatus({ kind: "not-configured" }), { kind: "key", key: "ai.draft.receiverNotConfigured", tone: "warn" });
  assert.deepEqual(projectReceiverStatus({ kind: "unavailable", reason: "no-llm" }), { kind: "key", key: "ai.code.noLlm", tone: "warn" });
  assert.deepEqual(projectReceiverStatus({ kind: "unavailable", reason: "route" }), { kind: "key", key: "ai.code.route", tone: "warn" });
  assert.deepEqual(projectReceiverStatus({ kind: "incompatible" }), { kind: "key", key: "ai.draft.error.versionIncompatible", tone: "warn" });
  assert.deepEqual(projectReceiverStatus({ kind: "stale" }), { kind: "key", key: "ai.draft.error.targetStale", tone: "warn" });
  assert.deepEqual(projectReceiverStatus({ kind: "error", errorKey: "ai.code.timeout" }), { kind: "key", key: "ai.code.timeout", tone: "warn" });
  assert.deepEqual(projectReceiverStatus({ kind: "idle" }), { kind: "key", key: "ai.draft.receiverSelect" });

  const baseView = { kind: "draft", waiting: false, saving: false, busyKey: null, failedOperation: null };
  assert.equal(projectDraftStepTitle({ view: { ...baseView, kind: "report" }, workspace: newWs() }), "ai.checkReport");
  assert.equal(projectDraftStepTitle({ view: { ...baseView, kind: "template" }, workspace: newWs() }), "ai.refined");
  assert.equal(projectDraftStepTitle({ view: { ...baseView, kind: "error", failedOperation: "check" }, workspace: newWs() }), "ai.check");
  assert.equal(projectDraftStepTitle({ view: { ...baseView, kind: "error", failedOperation: "template" }, workspace: newWs() }), "ai.refine");
  assert.equal(projectDraftStepTitle({ view: { ...baseView, saving: true }, workspace: newWs() }), "ai.saving");
  assert.equal(projectDraftStepTitle({ view: baseView, workspace: null }), "ai.draft.title");
  assert.equal(projectDraftStepTitle({ view: baseView, workspace: newWs() }), "ai.draft.title");
  assert.equal(projectDraftStepTitle({ view: baseView, workspace: { ...newWs(), step: "questions" } }), "ai.draft.stepQuestions");
  assert.equal(projectDraftStepTitle({ view: baseView, workspace: { ...newWs(), step: "checkpoint" } }), "ai.draft.stepCheckpoint");
  assert.equal(projectDraftStepTitle({ view: baseView, workspace: { ...newWs(), step: "stopped" } }), "ai.draft.stepStopped");
  assert.equal(projectDraftStepTitle({ view: baseView, workspace: { ...newWs(), step: "result" } }), "ai.draft.result");

  assert.deepEqual(projectResultActions({ view: baseView, workspace: null, targetProbe: { kind: "ready", target: TARGET } }), {
    displayBody: "",
    canCheck: false,
    canRefine: false,
    canCopyBody: false,
    canApplyBody: false,
  });

  let resultWs = submitAndCommit(newWs("起草"), { action: "start", mode: "direct" }, makeDraft("模型稿"));
  resultWs = editDraftWorkspace(resultWs, { type: "body", value: "手改稿" });
  const readySnap = { view: baseView, workspace: resultWs, targetProbe: { kind: "ready", target: TARGET } };
  assert.deepEqual(projectResultActions(readySnap), {
    displayBody: "手改稿",
    canCheck: true,
    canRefine: true,
    canCopyBody: true,
    canApplyBody: true,
  });

  // 负样本：waiting / pendingOverwrite / pendingUndoConfirm / 空白正文 / 未就绪接收方
  assert.deepEqual(projectResultActions({ ...readySnap, view: { ...baseView, waiting: true } }), {
    displayBody: "手改稿",
    canCheck: false,
    canRefine: false,
    canCopyBody: false,
    canApplyBody: false,
  });
  assert.deepEqual(projectResultActions({ ...readySnap, workspace: { ...resultWs, pendingOverwrite: { from: "explore", candidate: resultWs.result } } }), {
    displayBody: "手改稿",
    canCheck: false,
    canRefine: false,
    canCopyBody: true,
    canApplyBody: false,
  });
  assert.deepEqual(projectResultActions({ ...readySnap, workspace: { ...resultWs, pendingUndoConfirm: true } }), {
    displayBody: "手改稿",
    canCheck: false,
    canRefine: false,
    canCopyBody: true,
    canApplyBody: false,
  });
  assert.deepEqual(projectResultActions({ ...readySnap, workspace: editDraftWorkspace(resultWs, { type: "body", value: "   " }) }), {
    displayBody: "   ",
    canCheck: false,
    canRefine: false,
    canCopyBody: false,
    canApplyBody: false,
  });
  assert.deepEqual(projectResultActions({ ...readySnap, targetProbe: { kind: "not-configured" } }), {
    displayBody: "手改稿",
    canCheck: false,
    canRefine: false,
    canCopyBody: true,
    canApplyBody: true,
  });

  const viewingSnap = {
    view: baseView,
    workspace: editDraftWorkspace(resultWs, { type: "viewOldDraft" }),
    targetProbe: { kind: "ready", target: TARGET },
  };
  assert.deepEqual(projectResultActions(viewingSnap), {
    displayBody: "模型稿",
    canCheck: false,
    canRefine: false,
    canCopyBody: true,
    canApplyBody: false,
  });
});

test("resolveDraftEscapeAction: 严格遵循 saving 禁关、步骤/视图可见性门控及全部 12 层优先级", () => {
  const clear = {
    saving: false,
    fillTargetOpen: false,
    composerApplyConfirm: false,
    hasUndoConfirm: false,
    viewKind: "draft",
    step: "idea",
    viewingOldDraft: false,
    pickerOpen: false,
    moreOpen: false,
    correctionOpen: false,
    examplesOpen: false,
    chatPreviewOpen: false,
    reauthPending: false,
    contextOpen: false,
  };
  const allOn = {
    saving: false,
    fillTargetOpen: true,
    composerApplyConfirm: true,
    hasUndoConfirm: true,
    viewKind: "report",
    step: "result",
    viewingOldDraft: false,
    pickerOpen: true,
    moreOpen: true,
    correctionOpen: true,
    examplesOpen: true,
    chatPreviewOpen: true,
    reauthPending: true,
    contextOpen: true,
  };

  // D52: 存库期间无条件忽略 Escape
  assert.equal(resolveDraftEscapeAction({ ...allOn, saving: true }), "ignore");

  assert.equal(resolveDraftEscapeAction(allOn), "closeFillTarget");
  assert.equal(resolveDraftEscapeAction({ ...allOn, fillTargetOpen: false }), "cancelComposerApply");
  assert.equal(resolveDraftEscapeAction({ ...allOn, fillTargetOpen: false, composerApplyConfirm: false }), "cancelUndo");
  assert.equal(resolveDraftEscapeAction({ ...clear, viewKind: "report", pickerOpen: true }), "backToDraft");
  assert.equal(resolveDraftEscapeAction({ ...clear, viewKind: "template", pickerOpen: true }), "backToDraft");
  assert.equal(resolveDraftEscapeAction({ ...clear, viewKind: "error", pickerOpen: true }), "backToDraft");
  assert.equal(resolveDraftEscapeAction({ ...clear, viewKind: "working" }), "hideWorkspace");
  assert.equal(resolveDraftEscapeAction({ ...clear, step: "result", pickerOpen: true, moreOpen: true }), "closePicker");
  assert.equal(resolveDraftEscapeAction({ ...clear, step: "result", moreOpen: true, correctionOpen: true }), "closeMore");
  assert.equal(resolveDraftEscapeAction({ ...clear, step: "result", correctionOpen: true, examplesOpen: true }), "closeCorrection");
  assert.equal(resolveDraftEscapeAction({ ...clear, step: "idea", examplesOpen: true, contextOpen: true, chatPreviewOpen: true }), "closeExamples");
  assert.equal(resolveDraftEscapeAction({ ...clear, step: "idea", contextOpen: true, chatPreviewOpen: true, reauthPending: true }), "cancelChatPreview");
  assert.equal(resolveDraftEscapeAction({ ...clear, step: "idea", reauthPending: true, contextOpen: true }), "cancelReauth");
  assert.equal(resolveDraftEscapeAction({ ...clear, step: "idea", contextOpen: true }), "closeContext");
  assert.equal(resolveDraftEscapeAction(clear), "hideWorkspace");

  // 负样本：不可见步骤/视图残留的局部开关不得吞 Escape
  assert.equal(resolveDraftEscapeAction({ ...clear, step: "result", contextOpen: true, examplesOpen: true, chatPreviewOpen: true }), "hideWorkspace");
  assert.equal(resolveDraftEscapeAction({ ...clear, step: "questions", moreOpen: true }), "hideWorkspace");
  assert.equal(resolveDraftEscapeAction({ ...clear, step: "result", viewingOldDraft: true, moreOpen: true }), "hideWorkspace");
  assert.equal(resolveDraftEscapeAction({ ...clear, step: "idea", correctionOpen: true }), "hideWorkspace");
  assert.equal(resolveDraftEscapeAction({ ...clear, viewKind: "working", step: "result", pickerOpen: true, moreOpen: true, correctionOpen: true, reauthPending: true }), "hideWorkspace");
});
