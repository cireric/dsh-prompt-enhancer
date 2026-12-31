import assert from "node:assert/strict";
import test from "node:test";
import {
  applyCheckRevision,
  applyDraftToComposer,
  confirmDraftApplication,
  evaluateDraftWriteReadback,
  requestComposerApplication,
  snapshotComposerInput,
} from "../src/client/utils/composer-application.ts";
import { fillTemplate } from "../src/client/utils/template.ts";

const submit = (text) => ({ kind: "submit", text });
const tryFill = (text) => ({ kind: "try", text });

test("直接润色无变量时立即应用当前编辑稿，正文任何变化都阻止覆盖", () => {
  const source = { kind: "polish", original: "发起时的正文" };
  const edited = tryFill("当前编辑稿  ");
  assert.deepEqual(requestComposerApplication(source, source.original, edited), { kind: "apply", text: edited.text });
  assert.deepEqual(requestComposerApplication(source, source.original + " ", edited), { kind: "blocked" });
});

test("直接增强打开试填，提交时重读 Composer，显式保留的占位符不会再次打开试填", () => {
  const source = { kind: "template", original: "增强原文" };
  const template = "检查 {{范围}}，输出 {{格式}}。";
  assert.deepEqual(requestComposerApplication(source, source.original, tryFill(template)), { kind: "fill" });
  const filled = fillTemplate(template, { 范围: "src" });
  assert.deepEqual(requestComposerApplication(source, "试填期间改了 Composer", submit(filled)), { kind: "blocked" });
  assert.deepEqual(requestComposerApplication(source, source.original, submit(filled)),
    { kind: "apply", text: "检查 src，输出 {{格式}}。" });
});

test("从空 Composer 起草后增强，试填稿的覆盖基线仍是进入起草时的正文", () => {
  const source = { kind: "template", original: "交给增强的起草稿", draftComposer: "" };
  const template = "检查 {{范围}}。";
  assert.deepEqual(requestComposerApplication(source, "", tryFill(template)), { kind: "fill" });
  const filled = submit(fillTemplate(template, { 范围: "src" }));
  assert.deepEqual(requestComposerApplication(source, "", filled), { kind: "apply", text: "检查 src。" });
  const first = requestComposerApplication(source, source.original, filled);
  assert.deepEqual(first, { kind: "confirm", current: source.original, proposed: "检查 src。" });
  const second = confirmDraftApplication(first, "确认期间再次修改");
  assert.deepEqual(second, { kind: "confirm", current: "确认期间再次修改", proposed: "检查 src。" });
  assert.deepEqual(confirmDraftApplication(second, second.current), { kind: "apply", text: "检查 src。" });
});

const baseline = { draft: "检查原文", draftRev: 1 };
const current = { ...baseline, phase: "idle" };
const check = { visible: true, liveClaim: "ai", baseline, body: "检查编辑稿  " };

test("旧 Composer 或让位的检查结果不写入，重新可见仍能应用原编辑稿", () => {
  const noWrite = { setDraft: () => assert.fail("不可见或不属于当前 Composer 时不能写入") };
  const writes = [];
  const owner = {
    setDraft: (text) => writes.push(text),
    submit: () => assert.fail("应用结果不发送"),
  };
  const application = { ...check, owner };
  assert.deepEqual(applyCheckRevision(noWrite, application, current), { kind: "ignored" });
  assert.deepEqual(applyCheckRevision(owner, { ...application, visible: false }, current), { kind: "ignored" });
  assert.deepEqual(applyCheckRevision(owner, { ...application, liveClaim: "library" }, current), { kind: "ignored" });
  assert.deepEqual(writes, []);
  assert.deepEqual(applyCheckRevision(owner, application, current), { kind: "applied" });
  assert.deepEqual(writes, [check.body]);
});

test("检查正文不变但修订号变化仍需确认；确认后再变也不能写入", () => {
  const owner = { setDraft: () => assert.fail("未确认当前修订号时不能写入") };
  const changed = { ...current, draftRev: 2 };
  const first = applyCheckRevision(owner, { ...check, owner }, changed);
  assert.deepEqual(first, { kind: "confirm", reviewed: { draft: baseline.draft, draftRev: 2 } });
  const latest = { ...changed, draftRev: 3 };
  assert.deepEqual(applyCheckRevision(owner, { ...check, owner, reviewed: first.reviewed }, latest),
    { kind: "confirm", reviewed: { draft: baseline.draft, draftRev: 3 } });
});

test("检查编辑稿为空不尝试写；捕获到更晚修订号不报成功，复核后仍可应用原编辑稿", () => {
  const writes = [];
  let capturedRev = current.draftRev;
  const owner = { setDraft: (text) => writes.push(text), captureInsertion: () => ({ draftRev: capturedRev }) };
  assert.deepEqual(applyCheckRevision(owner, { ...check, owner, body: " \n " }, current), { kind: "rejected" });
  capturedRev = 2;
  assert.deepEqual(applyCheckRevision(owner, { ...check, owner }, current), { kind: "rejected" });
  assert.deepEqual(writes, []);
  const latest = { ...current, draftRev: capturedRev };
  const approval = applyCheckRevision(owner, { ...check, owner }, latest);
  assert.deepEqual(approval, { kind: "confirm", reviewed: { draft: baseline.draft, draftRev: capturedRev } });
  assert.deepEqual(applyCheckRevision(owner, { ...check, owner, reviewed: approval.reviewed }, latest), { kind: "applied" });
  assert.deepEqual(writes, [check.body]);
});

// ── Ticket 10: T4.1 起草安全交付与 02 写入归因判据 ──────────────────────────

function makeDraftComposerHarness(initial = {}) {
  let state = {
    draft: initial.draft ?? "进入时的草稿",
    draftRev: initial.draftRev ?? 1,
    phase: initial.phase ?? "plain",
    occurrences: initial.occurrences ?? [],
    claim: initial.claim,
  };
  let capturedRev = initial.capturedRev;
  const writes = [];
  let submits = 0;
  const actions = {
    setDraft: (text) => {
      writes.push(text);
      if (initial.throwOnWrite) throw new Error("write boom");
      if (initial.mutateAfterWrite) {
        state = initial.mutateAfterWrite(state, text);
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
    captureInsertion: initial.omitCapture ? undefined : () => ({
      start: 0,
      end: 0,
      draftRev: capturedRev !== undefined ? capturedRev : state.draftRev,
    }),
    submit: () => { submits += 1; },
  };
  return {
    actions,
    writes,
    getSubmits: () => submits,
    readState: () => state,
    setState: (next) => { state = { ...state, ...next }; },
    setCapturedRev: (rev) => { capturedRev = rev; },
  };
}

const readonlyConstraints = {
  constraints: [{ id: "idea", origin: "idea", text: "只读分析 {{log}}，禁止写入。", preserveLiterals: true }],
  rejections: [],
};

test("T4.1 只读限制下：手改、勾选建议、变量填入写库均拦截且 setDraft 零调用；正常填入索取日志不误拦", () => {
  const h = makeDraftComposerHarness({ draft: "原稿", draftRev: 1 });
  const baselineSnap = snapshotComposerInput("chat-a", 1, h.readState());

  // 1) 手改包含写库指令
  const manualWrite = applyDraftToComposer({
    actions: h.actions,
    visible: true,
    chatId: "chat-a",
    entryGeneration: 1,
    sessionId: "sess-1",
    requirementsRevision: 2,
    baseline: baselineSnap,
    current: h.readState(),
    text: "只读分析 {{log}}，把结果写入原数据库。",
    constraints: readonlyConstraints,
  });
  assert.equal(manualWrite.kind, "blocked-constraint");
  assert.ok(manualWrite.violations.some((v) => v.rule === "readonly-write-conflict"));

  // 2) 模板建议合并写库指令
  const suggestionWrite = applyDraftToComposer({
    actions: h.actions,
    visible: true,
    chatId: "chat-a",
    entryGeneration: 1,
    sessionId: "sess-1",
    requirementsRevision: 2,
    baseline: baselineSnap,
    current: h.readState(),
    text: "只读分析日志，建议补充：将汇总写入原库。",
    constraints: { ...readonlyConstraints, filledVariables: ["log"] },
  });
  assert.equal(suggestionWrite.kind, "blocked-constraint");

  // 3) 变量填入写库指令（即使 {{log}} 已正常填值豁免）
  const varWrite = applyDraftToComposer({
    actions: h.actions,
    visible: true,
    chatId: "chat-a",
    entryGeneration: 1,
    sessionId: "sess-1",
    requirementsRevision: 2,
    baseline: baselineSnap,
    current: h.readState(),
    text: "只读分析 写入原数据库，禁止写入。",
    constraints: { ...readonlyConstraints, filledVariables: ["log"] },
  });
  assert.equal(varWrite.kind, "blocked-constraint");
  assert.equal(h.writes.length, 0);

  // 4) 正常填入「索取日志」（替换 {{log}} 并传 filledVariables）→ 不误拦，走写入
  const normalFill = applyDraftToComposer({
    actions: h.actions,
    visible: true,
    chatId: "chat-a",
    entryGeneration: 1,
    sessionId: "sess-1",
    requirementsRevision: 2,
    baseline: baselineSnap,
    current: h.readState(),
    text: "只读分析，先索取日志。禁止写入。",
    constraints: { ...readonlyConstraints, filledVariables: ["log"] },
  });
  // rc.5 无官方归因回执 → unconfirmed 保稿，但 setDraft 确实只被调用 1 次，且不调用 submit
  assert.equal(normalFill.kind, "unconfirmed");
  assert.equal(h.writes.length, 1);
  assert.equal(h.getSubmits(), 0);
});

test("T4.1 两次变化、同文异修订、内联引用、重挂与跨会话确认失效均阻断 blind write", () => {
  const h = makeDraftComposerHarness({ draft: "原稿", draftRev: 1 });
  const baselineSnap = snapshotComposerInput("chat-a", 1, h.readState());
  const baseArgs = {
    actions: h.actions,
    visible: true,
    chatId: "chat-a",
    entryGeneration: 1,
    sessionId: "sess-1",
    requirementsRevision: 1,
    baseline: baselineSnap,
    text: "最终提示词",
    constraints: { constraints: [] },
  };

  // 同文异修订
  h.setState({ draft: "原稿", draftRev: 2 });
  const first = applyDraftToComposer({ ...baseArgs, current: h.readState() });
  assert.equal(first.kind, "confirm");
  assert.ok(first.reasons.includes("rev-changed"));

  // 确认期间再次变化
  h.setState({ draft: "第二次改动", draftRev: 3 });
  const second = applyDraftToComposer({ ...baseArgs, approval: first.approval, current: h.readState() });
  assert.equal(second.kind, "confirm");
  assert.ok(second.reasons.includes("draft-changed"));

  // 跨会话/跨聊天/需求版本/待写文本变化 → 旧 approval 失效，仍须确认
  assert.equal(
    applyDraftToComposer({ ...baseArgs, approval: second.approval, requirementsRevision: 2, current: h.readState() }).kind,
    "confirm",
  );
  assert.equal(
    applyDraftToComposer({ ...baseArgs, approval: second.approval, sessionId: "sess-2", current: h.readState() }).kind,
    "confirm",
  );
  assert.equal(
    applyDraftToComposer({ ...baseArgs, approval: second.approval, text: "另一份正文", current: h.readState() }).kind,
    "confirm",
  );
  assert.equal(h.writes.length, 0);

  // 同聊天输入区重挂（entryGeneration 改变）→ 须重新确认
  const remount = applyDraftToComposer({ ...baseArgs, entryGeneration: 2, approval: second.approval, current: h.readState() });
  assert.equal(remount.kind, "confirm");
  assert.ok(remount.reasons.includes("entry-remounted"));

  // 含内联引用或 claim → 提示移除引用并需确认
  h.setState({ occurrences: [{ occurrenceId: 1, offset: 0, length: 2, invalid: false }], draftRev: 4 });
  const refConfirm = applyDraftToComposer({ ...baseArgs, current: h.readState() });
  assert.equal(refConfirm.kind, "confirm");
  assert.ok(refConfirm.reasons.includes("inline-refs-removed"));
  assert.equal(h.writes.length, 0);

  // 确认最新快照（含引用、rev=4）→ 单次写入
  const applied = applyDraftToComposer({ ...baseArgs, approval: refConfirm.approval, current: h.readState() });
  assert.equal(applied.kind, "unconfirmed");
  assert.equal(h.writes.length, 1);
  assert.equal(h.getSubmits(), 0);
});

test("T4.1 锁定、不可验证版本、空正文、抛错与 02 写入归因判据", () => {
  const locked = makeDraftComposerHarness({ draft: "原稿", draftRev: 1, phase: "sending" });
  assert.deepEqual(
    applyDraftToComposer({
      actions: locked.actions,
      visible: true,
      chatId: "chat-a",
      entryGeneration: 1,
      sessionId: "s1",
      requirementsRevision: 1,
      baseline: snapshotComposerInput("chat-a", 1, locked.readState()),
      current: locked.readState(),
      text: "新稿",
      constraints: { constraints: [] },
    }),
    { kind: "rejected", reason: "locked" },
  );
  assert.equal(locked.writes.length, 0);

  const noCapture = makeDraftComposerHarness({ draft: "原稿", draftRev: 1, omitCapture: true });
  assert.deepEqual(
    applyDraftToComposer({
      actions: noCapture.actions,
      visible: true,
      chatId: "chat-a",
      entryGeneration: 1,
      sessionId: "s1",
      requirementsRevision: 1,
      baseline: snapshotComposerInput("chat-a", 1, noCapture.readState()),
      current: noCapture.readState(),
      text: "新稿",
      constraints: { constraints: [] },
    }),
    { kind: "rejected", reason: "unverifiable-version" },
  );

  const revMismatch = makeDraftComposerHarness({ draft: "原稿", draftRev: 1, capturedRev: 2 });
  assert.deepEqual(
    applyDraftToComposer({
      actions: revMismatch.actions,
      visible: true,
      chatId: "chat-a",
      entryGeneration: 1,
      sessionId: "s1",
      requirementsRevision: 1,
      baseline: snapshotComposerInput("chat-a", 1, revMismatch.readState()),
      current: revMismatch.readState(),
      text: "新稿",
      constraints: { constraints: [] },
    }),
    { kind: "rejected", reason: "rev-mismatch" },
  );

  const threw = makeDraftComposerHarness({ draft: "原稿", draftRev: 1, throwOnWrite: true });
  assert.deepEqual(
    applyDraftToComposer({
      actions: threw.actions,
      visible: true,
      chatId: "chat-a",
      entryGeneration: 1,
      sessionId: "s1",
      requirementsRevision: 1,
      baseline: snapshotComposerInput("chat-a", 1, threw.readState()),
      current: threw.readState(),
      text: "新稿",
      constraints: { constraints: [] },
    }),
    { kind: "rejected", reason: "write-threw" },
  );

  const empty = makeDraftComposerHarness({ draft: "原稿", draftRev: 1 });
  assert.deepEqual(
    applyDraftToComposer({
      actions: empty.actions,
      visible: true,
      chatId: "chat-a",
      entryGeneration: 1,
      sessionId: "s1",
      requirementsRevision: 1,
      baseline: snapshotComposerInput("chat-a", 1, empty.readState()),
      current: empty.readState(),
      text: "   ",
      constraints: { constraints: [] },
    }),
    { kind: "rejected", reason: "empty-body" },
  );

  // evaluateDraftWriteReadback：无 receipt → unconfirmed；矛盾 → rejected；可归因成功 → applied；明确拒写 → rejected
  const before = { chatId: "chat-a", entryGeneration: 1, draft: "原稿", draftRev: 1, occurrencesCount: 1, hasClaim: false };
  const afterOk = { draft: "line1\nline2", draftRev: 2, occurrences: [], claim: undefined };
  assert.equal(evaluateDraftWriteReadback(before, "line1\r\nline2", afterOk), "unconfirmed");
  assert.equal(evaluateDraftWriteReadback(before, "line1\r\nline2", { ...afterOk, occurrences: [{ occurrenceId: 1, offset: 0, length: 1, invalid: false }] }), "rejected");
  assert.equal(evaluateDraftWriteReadback(before, "line1\r\nline2", { ...afterOk, draft: "别的正文" }), "rejected");
  assert.equal(evaluateDraftWriteReadback(before, "line1\r\nline2", { ...afterOk, draftRev: 1 }), "rejected");
  assert.equal(evaluateDraftWriteReadback(before, "line1\r\nline2", afterOk, { attributable: true, accepted: true }), "applied");
  assert.equal(evaluateDraftWriteReadback(before, "line1\r\nline2", afterOk, { attributable: true, accepted: false }), "rejected");
  assert.equal(evaluateDraftWriteReadback(before, "line1\r\nline2", afterOk, { attributable: false, accepted: true }), "unconfirmed");
});
