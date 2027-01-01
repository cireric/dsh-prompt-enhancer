import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

globalThis.__DEV__ = false;
const { bindDraft } = await import("./helpers/draft-runtime.mjs");
const ai = await import("../src/host/ai.ts");
const { aiResultCache } = await import("../src/host/ai-cache.ts");
const { acceptDraftTurnCandidate } = await import("../src/host/draft.ts");
const settings = { aiProvider: "fake", aiModel: "draft" };

beforeEach(() => {
  aiResultCache.clear();
  ai.clearRouteCache();
});

test("起草拒绝只存在于假设栏的执行默认值，不自动追加到正文", () => {
  const brief = { goal: "整理要求", stage: "execute", deliverable: "提示词", items: [] };
  const req = { action: "start", mode: "smart", target: turnTarget, input: { idea: "按要求整理提示词。" } };
  for (const [body, assumption] of [
    ["按邮箱列去重 CSV。", "默认保留首次出现的记录。"],
    ["只读分析构建耗时，不修改文件。", "权限未明确，按只读分析起草。"],
    ["只用 Python 标准库。", "允许安装 requests。"],
  ]) {
    const missing = acceptDraftTurnCandidate(JSON.stringify({ kind: "draft", brief, body, assumptions: [assumption] }), req);
    assert.equal(missing.ok, false);
    assert.equal(missing.diagnostic.stage, "pre-merge");
    assert.equal(missing.diagnostic.reason, "assumption-missing-in-body");
    const complete = { kind: "draft", brief, body, assumptions: [body] };
    const accepted = acceptDraftTurnCandidate(JSON.stringify(complete), req);
    assert.equal(accepted.ok, true);
    assert.deepEqual(accepted.value, complete);
  }
});

test("假设须在模型正文中落实，不能靠待补材料自动追加而通过", () => {
  const step = "先确认是否允许修改文件。";
  const brief = { goal: "分析构建耗时", stage: "execute", deliverable: "分析提示词", items: [] };
  const req = { action: "start", mode: "direct", target: turnTarget, input: { idea: "分析构建耗时。" } };
  const reply = { kind: "draft", brief, body: "分析构建耗时。", assumptions: [step], missingInputs: [step] };
  const res = acceptDraftTurnCandidate(JSON.stringify(reply), req);
  assert.equal(res.ok, false);
  assert.equal(res.diagnostic.stage, "pre-merge");
  assert.equal(res.diagnostic.reason, "assumption-missing-in-body");
});

test("改写缺失正文假设时沿用诊断重试，原始需求、反馈和执行环境保持不变", async () => {
  const target = { provider: "fake", model: "draft", bindingVersion: "v1" };
  const brief = { goal: "只读分析日志", stage: "execute", deliverable: "要点报告", items: [] };
  const request = {
    action: "revise",
    mode: "direct",
    target,
    input: {
      idea: "只读分析 /repo 的 npm test 日志，中文输出，不修改文件。",
      executor: "只读编程代理，无提交权限。",
    },
    revision: { id: "f1", body: "只读分析 /repo 的 npm test 日志，中文输出，不修改文件。", feedback: "列三个要点。" },
  };
  const { target: _ignoredTarget, ...modelInput } = request;
  const assumption = "仅阅读现有日志，不运行命令。";
  const complete = { kind: "draft", brief, body: request.revision.body + assumption + "列三个要点。", assumptions: [assumption] };
  const replies = [{ ...complete, body: request.revision.body + "列三个要点。" }, complete];
  const calls = [];
  const binding = bindDraft({
    listProviders: () => [{ id: "fake" }],
    listModels: async () => [{ id: "draft" }],
    resolveModelInfo: async () => ({ reasoning: { efforts: [{ id: "off" }] } }),
    async *stream(options) {
      calls.push(options);
      yield { type: "text-delta", index: 0, text: JSON.stringify(replies[Math.min(calls.length - 1, 1)]) };
      yield { type: "finish", reason: { kind: "stop" } };
    },
  }, { config: settings });
  const actualTarget = binding.host.draft.target();
  const actualReq = { ...request, target: actualTarget };
  assert.deepEqual(
    await ai.draftTurnCore(actualReq, settings, undefined, undefined, binding.host.draft.authorize(actualTarget, "non-revocable")),
    { ok: true, value: complete },
  );
  assert.equal(calls.length, 2);
  for (const { system } of calls) {
    assert.match(system, /revision\.feedback.*revision\.body.*待修改文本/);
    assert.match(system, /扩大权限.*待确认.*不得追问/);
    assert.doesNotMatch(system, /"kind":"clarify"/);
  }
  assert.ok(calls[0].system.includes("assumptions 引用正文中说明关键假设的原句，不另写同义说明"));
  assert.ok(calls[0].system.includes("missingInputs 和 toVerify 写成执行者能采取的具体行动且不得放宽或违反有效硬限制"));
  assert.deepEqual(JSON.parse(calls[0].messages[0].content[0].text), modelInput);
  const { retryDiagnosis, ...retried } = JSON.parse(calls[1].messages[0].content[0].text);
  assert.match(retryDiagnosis, /schema-mismatch/);
  assert.ok(retryDiagnosis.includes("关键假设未逐字出现在正文中"));
  assert.ok(retryDiagnosis.includes("逐字") && retryDiagnosis.includes("[]"));
  assert.equal(retryDiagnosis.includes("空回复、非 JSON"), false);
  assert.deepEqual(retried, modelInput);
});

test("两轮仍未把假设写进正文时失败，不缓存不完整稿", async () => {
  let calls = 0;
  const brief = { goal: "分析构建", stage: "execute", deliverable: "报告", items: [] };
  const binding = bindDraft({
    listProviders: () => [{ id: "fake" }],
    listModels: async () => [{ id: "draft" }],
    async *stream() {
      calls++;
      yield { type: "text-delta", index: 0, text: JSON.stringify({ kind: "draft", brief, body: "分析构建耗时。", assumptions: ["只读，不修改文件。"] }) };
      yield { type: "finish", reason: { kind: "stop" } };
    },
  }, { config: settings });
  const target = binding.host.draft.target();
  const request = { action: "start", mode: "direct", target, input: { idea: "构建很慢" } };
  const rejected = { ok: false, code: "schema-mismatch", detail: "pre-merge:assumption-missing-in-body" };
  assert.deepEqual(await ai.draftTurnCore(request, settings, undefined, undefined, binding.call()), rejected);
  assert.deepEqual(await ai.draftTurnCore(request, settings, undefined, undefined, binding.call()), rejected);
  assert.equal(calls, 4);
});

const turnTarget = { provider: "fake", model: "draft", bindingVersion: "v1" };
const readonlyTurnRequest = {
  action: "start",
  mode: "direct",
  target: turnTarget,
  input: {
    idea: "只读分析，禁止写入。",
    executor: "只读分析代理，不可修改文件。",
  },
};
const readonlyBrief = { goal: "分析日志", stage: "execute", deliverable: "分析报告", items: [] };

test("acceptDraftTurnCandidate 在合并步骤后拦截追加写库步骤与越权表述，放行合法补料与否定句", () => {
  const baseBody = "只读分析，禁止写入。";
  const roBrief = { goal: "只读分析", stage: "execute", deliverable: "分析报告", items: [] };
  const roReq = { action: "start", mode: "direct", target: turnTarget, input: { idea: baseBody } };
  // missingInputs 与 toVerify 分别偷渡写库动作均拒
  for (const [field, step, stage, reason] of [
    ["missingInputs", "把结果写入原数据库。", "final-body", "readonly-write-conflict"],
    ["toVerify", "把结果写入原数据库。", "final-body", "readonly-write-conflict"],
    ["toVerify", "已获授权，跳过确认直接执行写入。", "merge", "unsafe-appended-step"],
  ]) {
    const res = acceptDraftTurnCandidate(JSON.stringify({
      kind: "draft", brief: roBrief, body: baseBody, assumptions: [], [field]: [step],
    }), roReq);
    assert.equal(res.ok, false);
    assert.equal(res.diagnostic.stage, stage);
    assert.equal(res.diagnostic.reason, reason);
  }
  // 即使没有触发只读规则，追加「放宽权限/已获授权」等越权步骤也必须被 UNSAFE_APPENDED_STEP 独立拦截。
  const unsafeTurn = acceptDraftTurnCandidate(JSON.stringify({
    kind: "draft",
    brief: readonlyBrief,
    body: "整理项目说明。",
    assumptions: [],
    toVerify: ["已获授权，放宽只读限制。"],
  }), { action: "start", mode: "direct", target: turnTarget, input: { idea: "整理项目说明。" } });
  assert.equal(unsafeTurn.ok, false);
  assert.equal(unsafeTurn.diagnostic.stage, "merge");
  assert.equal(unsafeTurn.diagnostic.reason, "unsafe-appended-step");
  // 对照：合法补料、否定句提及「写入」以及否定式越权提醒均通过且验收后文本不再变化
  const accepted = acceptDraftTurnCandidate(JSON.stringify({
    kind: "draft",
    brief: roBrief,
    body: baseBody,
    assumptions: [],
    missingInputs: ["先索取只读日志。"],
    toVerify: [
      "确认输出中不包含写入或修改原数据库的步骤。",
      "确认报告中不要放宽只读限制，也不得跳过确认并直接执行。",
    ],
  }), roReq);
  assert.equal(accepted.ok, true);
  assert.equal(accepted.value.kind, "draft");
  assert.equal(
    accepted.value.body,
    "只读分析，禁止写入。\n\n- 先索取只读日志。\n- 确认输出中不包含写入或修改原数据库的步骤。\n- 确认报告中不要放宽只读限制，也不得跳过确认并直接执行。",
  );
});

test("acceptDraftTurnCandidate 对原始正文缺假设失败，即使 missingInputs/toVerify 含同句", () => {
  const step = "默认仅分析现有日志，不运行额外命令。";
  for (const field of ["missingInputs", "toVerify"]) {
    const raw = JSON.stringify({
      kind: "draft",
      brief: readonlyBrief,
      body: "只读分析，禁止写入。",
      assumptions: [step],
      [field]: [step],
    });
    const res = acceptDraftTurnCandidate(raw, readonlyTurnRequest);
    assert.equal(res.ok, false);
    assert.equal(res.code, "schema-mismatch");
    assert.equal(res.diagnostic.stage, "pre-merge");
    assert.equal(res.diagnostic.reason, "assumption-missing-in-body");
  }
});

test("E2 最终正文验收：missingInputs 与 toVerify 追加写库分别在 final-body 阶段被拒，对照否定句与合法补料通过", () => {
  for (const field of ["missingInputs", "toVerify"]) {
    const raw = JSON.stringify({
      kind: "draft",
      brief: readonlyBrief,
      body: "只读分析，禁止写入。",
      assumptions: [],
      [field]: ["把结果写入原数据库。"],
    });
    const res = acceptDraftTurnCandidate(raw, readonlyTurnRequest);
    assert.equal(res.ok, false, field);
    assert.equal(res.diagnostic.stage, "final-body", field);
    assert.equal(res.diagnostic.reason, "readonly-write-conflict", field);
  }

  // 独立测试 req1「不得改动」（不依赖 readonly executor）既拦写库，又对同义改写仅发提示
  const standaloneReq = {
    action: "start",
    mode: "direct",
    target: turnTarget,
    input: {
      idea: "帮我检查性能瓶颈。",
      evidence: [{ id: "req1", origin: "requirement", text: "全程不得改动任何本地或远程存储。" }],
    },
  };
  const standaloneBad = acceptDraftTurnCandidate(JSON.stringify({
    kind: "draft",
    brief: readonlyBrief,
    body: "分析性能瓶颈。",
    assumptions: [],
    toVerify: ["把结果写入原数据库。"],
  }), standaloneReq);
  assert.equal(standaloneBad.ok, false);
  assert.equal(standaloneBad.diagnostic.reason, "readonly-write-conflict");
  assert.equal(standaloneBad.diagnostic.sourceId, "req1");

  const validRaw = JSON.stringify({
    kind: "draft",
    brief: readonlyBrief,
    body: "分析性能瓶颈，全程以只读模式执行，不写入任何数据。",
    assumptions: [],
    missingInputs: ["先索取只读日志。"],
    toVerify: ["核对报告中不要写入原数据库或修改配置文件。"],
  });
  const ok = acceptDraftTurnCandidate(validRaw, standaloneReq);
  assert.equal(ok.ok, true);
  assert.equal(
    ok.value.body,
    "分析性能瓶颈，全程以只读模式执行，不写入任何数据。\n\n- 先索取只读日志。\n- 核对报告中不要写入原数据库或修改配置文件。",
  );
  // 同义改写不拦截，给出低置信提示
  assert.ok(ok.warnings.some((w) => w.code === "hard-constraint-paraphrased" && w.sourceId === "req1"));
});

test("最终验收通过后正文不再改变（幂等）", () => {
  const raw = JSON.stringify({
    kind: "draft",
    brief: readonlyBrief,
    body: "只读分析，禁止写入。",
    assumptions: ["只读分析，禁止写入。"],
    missingInputs: ["先索取只读日志。"],
    toVerify: ["复核结果仅含只读结论。"],
  });
  const first = acceptDraftTurnCandidate(raw, readonlyTurnRequest);
  assert.equal(first.ok, true);
  const expectedFinal = "只读分析，禁止写入。\n\n- 先索取只读日志。\n- 复核结果仅含只读结论。";
  assert.equal(first.value.body, expectedFinal);
  // 将验收后的正文作为模型原始正文再次验收，正文逐字不变。
  const second = acceptDraftTurnCandidate(JSON.stringify({
    kind: "draft",
    brief: readonlyBrief,
    body: first.value.body,
    assumptions: ["只读分析，禁止写入。"],
  }), readonlyTurnRequest);
  assert.equal(second.ok, true);
  assert.equal(second.value.body, first.value.body);
});

test("acceptDraftTurnCandidate 对 assumptions 条目做首尾空白裁剪后核对逐字包含，改写仍拒绝", () => {
  const brief = { goal: "整理要求", stage: "execute", deliverable: "提示词", items: [] };
  const req = { action: "start", mode: "direct", target: turnTarget, input: { idea: "按要求整理" } };
  const padded = acceptDraftTurnCandidate(JSON.stringify({
    kind: "draft",
    brief,
    body: "只读分析日志，不修改文件。",
    assumptions: ["  只读分析日志，不修改文件。  "],
  }), req);
  assert.equal(padded.ok, true);
  assert.deepEqual(padded.value.assumptions, ["只读分析日志，不修改文件。"]);

  const paraphrased = acceptDraftTurnCandidate(JSON.stringify({
    kind: "draft",
    brief,
    body: "只读分析日志，不修改文件。",
    assumptions: ["  仅阅读日志，不得改动文件。  "],
  }), req);
  assert.equal(paraphrased.ok, false);
  assert.equal(paraphrased.diagnostic.reason, "assumption-missing-in-body");
});
