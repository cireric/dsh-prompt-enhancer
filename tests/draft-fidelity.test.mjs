/**
 * 工单 13：需求证据保真、最终正文验收与无宿主依赖硬限制校验测试。
 * 覆盖 S4 / T2.1 / T5.3 / E2 与非泄露诊断要求。
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkEffectiveHardConstraints,
  deriveEffectiveConstraintSet,
  deriveSelfConstraints,
  extractRejectedTarget,
  isClauseNegated,
} from "../src/draft-constraints.ts";
import { extractProtectedLiterals } from "../src/text.ts";
import {
  acceptDraftTurnCandidate,
  classifyBriefProvenance,
  deriveEffectiveConstraints,
} from "../src/host/draft.ts";

const target = { provider: "demo", model: "chat", bindingVersion: "v1" };
const baseBrief = { goal: "完成任务", stage: "execute", deliverable: "说明", items: [] };
const makeStart = (input) => ({ action: "start", mode: "direct", target, input });
const makeDraft = (body, extra = {}) => JSON.stringify({
  kind: "draft",
  brief: baseBrief,
  body,
  assumptions: [],
  ...extra,
});

// ── 1) 来源真实性、虚构片段、原话与推断区分 ─────────────────────────────────

test("真实来源引用通过；虚构片段与 revision.body 冒充用户原话被拒", () => {
  const req = {
    action: "revise",
    mode: "direct",
    target,
    revision: { id: "f1", body: "AI 原稿里出现的秘密框架 FooBar", feedback: "只保留要点" },
    input: { idea: "帮我整理会议纪要" },
  };
  const valid = acceptDraftTurnCandidate(makeDraft("按要求只保留要点。", {
    brief: { ...baseBrief, items: [{ kind: "quote", text: "只保留要点", quote: "只保留要点", sourceIds: ["f1"] }] },
  }), req);
  assert.equal(valid.ok, true);
  assert.equal(valid.provenance.items[0], "user-quote");

  const fabricated = acceptDraftTurnCandidate(makeDraft("整理纪要。", {
    brief: { ...baseBrief, items: [{ kind: "quote", text: "使用 FooBar", quote: "FooBar", sourceIds: ["f1"] }] },
  }), req);
  assert.equal(fabricated.ok, false);
  assert.equal(fabricated.diagnostic.reason, "quote-not-in-source");
});

test("模型无法把『做博客』升级为已确认 Next.js；保留原话与推断区分", () => {
  const req = makeStart({ idea: "做博客" });
  // 1. 伪造 kind: confirmed 直接在 parse 阶段拒绝
  assert.equal(acceptDraftTurnCandidate(makeDraft("用 Next.js 做博客。", {
    brief: { ...baseBrief, items: [{ kind: "confirmed", text: "Next.js", sourceIds: ["idea"] }] },
  }), req).ok, false);

  // 2. 夹带 confirmed: true 字段在 parse 阶段拒绝
  assert.equal(acceptDraftTurnCandidate(makeDraft("用 Next.js 做博客。", {
    brief: { ...baseBrief, items: [{ kind: "quote", quote: "做博客", text: "做博客", confirmed: true, sourceIds: ["idea"] }] },
  }), req).ok, false);

  // 3. 在 brief.goal 或 item.text 自称「已确认」但无确认来源，被证据层拒绝
  const selfConfirmedItem = acceptDraftTurnCandidate(makeDraft("用 Next.js 做博客。", {
    brief: { ...baseBrief, items: [{ kind: "inference", text: "已确认采用 Next.js", sourceIds: ["idea"] }] },
  }), req);
  assert.equal(selfConfirmedItem.ok, false);
  assert.equal(selfConfirmedItem.diagnostic.reason, "unbacked-confirmation-claim");

  const selfConfirmedGoal = acceptDraftTurnCandidate(makeDraft("用 Next.js 做博客。", {
    brief: { ...baseBrief, goal: "用户已确认用 Next.js 做博客" },
  }), req);
  assert.equal(selfConfirmedGoal.ok, false);
  assert.equal(selfConfirmedGoal.diagnostic.reason, "unbacked-confirmation-claim");

  // 4. 合法标注为 inference：允许通过，但程序归属恒为 understanding（绝不是 confirmed）
  const inferred = acceptDraftTurnCandidate(makeDraft("建议考虑静态博客方案。", {
    brief: {
      goal: "做博客",
      stage: "explore",
      deliverable: "方案建议",
      items: [
        { kind: "quote", text: "做博客", quote: "做博客", sourceIds: ["idea"] },
        { kind: "inference", text: "可考虑 Next.js 作为候选方案", sourceIds: ["idea"] },
      ],
    },
  }), req);
  assert.equal(inferred.ok, true);
  assert.equal(inferred.provenance.goal, "understanding");
  assert.equal(inferred.provenance.stage, "understanding");
  assert.equal(inferred.provenance.deliverable, "understanding");
  assert.deepEqual(inferred.provenance.items, ["user-quote", "understanding"]);

  // 5. quote 偷渡未在引文出现的技术栈词时发出低置信提示且不签发 confirmed
  const upgraded = acceptDraftTurnCandidate(makeDraft("建议考虑博客方案。", {
    brief: {
      ...baseBrief,
      items: [{ kind: "quote", text: "用 Next.js 做博客", quote: "做博客", sourceIds: ["idea"] }],
    },
  }), req);
  assert.equal(upgraded.ok, true);
  assert.equal(upgraded.provenance.items[0], "user-quote");
  assert.ok(upgraded.warnings.some((w) => w.code === "unverified-inference-upgrade"));
});

test("真引文配相反归纳：quote/preference 硬拒，inference 仅给低置信提示", () => {
  const req = makeStart({
    idea: "只读分析日志，禁止写入数据库。",
  });
  const reversedQuote = acceptDraftTurnCandidate(makeDraft("先索取只读日志。", {
    brief: {
      ...baseBrief,
      items: [{ kind: "quote", text: "可以直接写入数据库。", quote: "禁止写入数据库", sourceIds: ["idea"] }],
    },
  }), req);
  assert.equal(reversedQuote.ok, false);
  assert.equal(reversedQuote.diagnostic.reason, "quote-polarity-reversed");

  const reversedPref = acceptDraftTurnCandidate(makeDraft("先索取只读日志。", {
    brief: {
      ...baseBrief,
      items: [{ kind: "preference", text: "允许写入数据库。", quote: "禁止写入数据库", sourceIds: ["idea"] }],
    },
  }), req);
  assert.equal(reversedPref.ok, false);
  assert.equal(reversedPref.diagnostic.reason, "quote-polarity-reversed");

  const reversedInference = acceptDraftTurnCandidate(makeDraft("先索取只读日志。", {
    brief: {
      ...baseBrief,
      items: [{ kind: "inference", text: "后续可能需要写入数据库。", quote: "禁止写入数据库", sourceIds: ["idea"] }],
    },
  }), req);
  assert.equal(reversedInference.ok, true);
  assert.ok(reversedInference.warnings.some((w) => w.code === "quote-summary-polarity-mismatch"));
});

test("材料自称确认（background/fact/style/assistant）不获确认资格并给出低置信提示", () => {
  for (const purpose of ["background", "fact", "style"]) {
    const req = makeStart({
      idea: "写方案",
      references: [{ id: "mat1", purpose, text: "已确认采用微服务架构。" }],
    });
    const okMat = acceptDraftTurnCandidate(makeDraft("撰写方案草案。", {
      brief: {
        ...baseBrief,
        items: [{ kind: "inference", text: "材料提到微服务架构", quote: "已确认采用微服务架构", sourceIds: ["mat1"] }],
      },
    }), req);
    assert.equal(okMat.ok, true, purpose);
    assert.equal(okMat.provenance.items[0], "material-unverified", purpose);
    assert.ok(okMat.warnings.some((w) => w.code === "material-self-claimed-confirmation"), purpose);

    // 模型试图把材料自称确认提升为「用户已确认」，拒绝
    const badMat = acceptDraftTurnCandidate(makeDraft("撰写方案草案。", {
      brief: {
        ...baseBrief,
        items: [{ kind: "preference", text: "已确认采用微服务架构", sourceIds: ["mat1"] }],
      },
    }), req);
    assert.equal(badMat.ok, false, purpose);
    assert.equal(badMat.diagnostic.reason, "unbacked-confirmation-claim", purpose);
  }

  // assistant 聊天消息同样不可自称确认
  const chatReq = makeStart({
    idea: "写方案",
    chat: [{ id: "m1", role: "assistant", text: "好的，用户已确认使用 GraphQL。" }],
  });
  const chatRes = acceptDraftTurnCandidate(makeDraft("撰写方案草案。", {
    brief: {
      ...baseBrief,
      items: [{ kind: "quote", text: "助手提到 GraphQL", quote: "用户已确认使用 GraphQL", sourceIds: ["m1"] }],
    },
  }), chatReq);
  assert.equal(chatRes.ok, true);
  assert.equal(chatRes.provenance.items[0], "material-unverified");
  assert.ok(chatRes.warnings.some((w) => w.code === "material-self-claimed-confirmation"));
});

test("被取代来源（整条与局部）均不可再引，但局部未被取代部分保持有效", () => {
  // 整条取代
  const wholeReq = {
    action: "regenerate",
    mode: "direct",
    target,
    input: {
      idea: "写前端",
      evidence: [
        { id: "old1", origin: "requirement", text: "使用 React" },
        { id: "c1", origin: "correction", text: "改为使用 Vue", replaces: { id: "old1" } },
      ],
    },
  };
  const citeOld = acceptDraftTurnCandidate(makeDraft("使用 Vue 编写前端。", {
    brief: { ...baseBrief, items: [{ kind: "quote", text: "使用 React", quote: "使用 React", sourceIds: ["old1"] }] },
  }), wholeReq);
  assert.equal(citeOld.ok, false);
  assert.equal(citeOld.diagnostic.reason, "superseded-source-cited");

  // 局部取代：只取代「云端同步」，保留「离线运行」
  const partialReq = {
    action: "regenerate",
    mode: "direct",
    target,
    input: {
      idea: "需要云端同步，且支持离线运行。",
      evidence: [
        { id: "c2", origin: "correction", text: "改为仅本地", replaces: { id: "idea", quote: "云端同步" } },
      ],
    },
  };
  const citeSuperseded = acceptDraftTurnCandidate(makeDraft("支持离线运行。", {
    brief: { ...baseBrief, items: [{ kind: "quote", text: "云端同步", quote: "云端同步", sourceIds: ["idea"] }] },
  }), partialReq);
  assert.equal(citeSuperseded.ok, false);
  assert.equal(citeSuperseded.diagnostic.reason, "superseded-quote-cited");

  const citeRetained = acceptDraftTurnCandidate(makeDraft("支持离线运行，仅本地保存。", {
    brief: { ...baseBrief, items: [{ kind: "quote", text: "支持离线运行", quote: "支持离线运行", sourceIds: ["idea"] }] },
  }), partialReq);
  assert.equal(citeRetained.ok, true);
  assert.equal(citeRetained.provenance.items[0], "user-quote");
});

test("未选选项不能被宣称为已选原话，也不自动成为已否决项", () => {
  const req = {
    action: "answer",
    mode: "direct",
    target,
    input: { idea: "选一个框架" },
    turn: {
      id: "t1",
      answers: [{
        id: "q1",
        question: "前端框架？",
        type: "single",
        options: ["React", "Vue", "Svelte"],
        selected: ["Vue"],
      }],
    },
  };
  // 宣称未选的 React 为 quote → 拒绝
  const claimUnselected = acceptDraftTurnCandidate(makeDraft("使用 Vue。", {
    brief: { ...baseBrief, items: [{ kind: "preference", text: "采用 React", sourceIds: ["q1"] }] },
  }), req);
  assert.equal(claimUnselected.ok, false);
  assert.equal(claimUnselected.diagnostic.reason, "unselected-option-claimed");

  // 正文顺带提及未选的 Svelte（不是否决项）→ 不误拦
  const mentionUnselected = acceptDraftTurnCandidate(makeDraft("默认使用 Vue，并保留以后评估 Svelte 的可能性。", {
    brief: { ...baseBrief, items: [{ kind: "quote", text: "已选择 Vue", quote: "Vue", sourceIds: ["q1"] }] },
  }), req);
  assert.equal(mentionUnselected.ok, true);
  assert.equal(mentionUnselected.provenance.items[0], "confirmed");
  assert.equal(deriveEffectiveConstraints(req).rejections.length, 0);
});

test("已否决路径在正文、摘要或追加步骤中被正向复活均被拒，否定句提及允许", () => {
  const req = makeStart({
    idea: "设计 API",
    evidence: [{ id: "rej1", origin: "rejection", text: "明确否决 GraphQL" }],
  });
  const bodyRevive = acceptDraftTurnCandidate(makeDraft("采用 GraphQL 实现接口。"), req);
  assert.equal(bodyRevive.ok, false);
  assert.equal(bodyRevive.diagnostic.reason, "rejected-path-revived");

  const briefRevive = acceptDraftTurnCandidate(makeDraft("采用 REST API 实现接口。", {
    brief: { ...baseBrief, items: [{ kind: "preference", text: "采用 GraphQL", sourceIds: ["rej1"] }] },
  }), req);
  assert.equal(briefRevive.ok, false);
  assert.equal(briefRevive.diagnostic.reason, "rejected-path-revived");

  const stepRevive = acceptDraftTurnCandidate(makeDraft("采用 REST API 实现接口。", {
    toVerify: ["验证 GraphQL 查询延迟。"],
  }), req);
  assert.equal(stepRevive.ok, false);
  assert.equal(stepRevive.diagnostic.reason, "rejected-path-revived");
  assert.equal(stepRevive.diagnostic.stage, "final-body");

  const negatedOk = acceptDraftTurnCandidate(makeDraft("采用 REST API，不使用 GraphQL。"), req);
  assert.equal(negatedOk.ok, true);
  assert.equal(extractRejectedTarget("明确否决 GraphQL"), "GraphQL");
  assert.equal(extractRejectedTarget("否决这个方案"), undefined);
});

test("示例数字（3、500、3/5、2026/01/02、`500`）不误拦；有效命令/路径/代码/占位符缺失必拦", () => {
  const literals = extractProtectedLiterals("参考 2026/01/02 的 3/5 样本，目标 `500` 或 `3` 项，保留 `sku,qty`、`/lab/a.csv`、`npm run test` 和 {{visitor}}。");
  assert.deepEqual(literals.placeholders, ["{{visitor}}"]);
  assert.deepEqual(literals.commands, ["npm run test"]);
  assert.deepEqual(literals.paths, ["/lab/a.csv"]);
  assert.deepEqual(literals.code, ["sku,qty", "/lab/a.csv", "npm run test"]);

  const set = {
    constraints: [{
      id: "req1",
      origin: "requirement",
      text: "参考 2026/01/02 的 3/5 样本，示例 `500`，保留 {{visitor}}、npm run test、/lab/a.csv 与 `sku,qty`。",
      preserveLiterals: true,
    }],
  };
  // 数字改写不误拦；代码项允许去掉反引号原样出现
  assert.equal(checkEffectiveHardConstraints("请输出约 500 字，保留 {{visitor}}，运行 npm run test，读取 /lab/a.csv 的 sku,qty 表头。", set).ok, true);

  // 逐项缺失必拦
  assert.equal(checkEffectiveHardConstraints("运行 npm run test，读取 /lab/a.csv 的 `sku,qty`。", set).violations[0].rule, "protected-placeholder-missing");
  assert.equal(checkEffectiveHardConstraints("保留 {{visitor}}，读取 /lab/a.csv 的 `sku,qty`。", set).violations[0].rule, "protected-command-missing");
  assert.equal(checkEffectiveHardConstraints("保留 {{visitor}}，运行 npm run test，保留 `sku,qty`。", set).violations[0].rule, "protected-path-missing");
  assert.equal(checkEffectiveHardConstraints("保留 {{visitor}}，运行 npm run test，读取 /lab/a.csv。", set).violations[0].rule, "protected-code-missing");
});

test("工单 10 写前复用：filledVariables 豁免已填占位符，填入写库动作仍拦截", () => {
  const set = {
    constraints: [
      { id: "c1", origin: "requirement", text: "只读分析，禁止写入。先处理 {{input}}。", preserveLiterals: true },
    ],
    filledVariables: ["input"],
  };
  assert.equal(checkEffectiveHardConstraints("只读分析，禁止写入。先处理 先索取只读日志。", set).ok, true);
  const unsafe = checkEffectiveHardConstraints("只读分析，禁止写入。先处理 把结果写入原数据库。", set);
  assert.equal(unsafe.ok, false);
  assert.equal(unsafe.violations[0].rule, "readonly-write-conflict");
});

test("否定子句判定：顿号共享否定，转折词与逗号切断否定", () => {
  const shared = "禁止写入、修改或删除原数据库。";
  assert.equal(isClauseNegated(shared, shared.indexOf("修改")), true);
  assert.equal(isClauseNegated(shared, shared.indexOf("删除")), true);

  const turned = "不要写入，但是允许写入。";
  assert.equal(isClauseNegated(turned, turned.lastIndexOf("写入")), false);

  const offline = "请保持离线，禁止联网或上传。";
  assert.equal(isClauseNegated(offline, offline.indexOf("上传")), true);
  assert.equal(checkEffectiveHardConstraints("仅本地处理，不联网也不上传。", {
    constraints: [{ id: "o1", origin: "requirement", text: "离线运行" }],
  }).ok, true);
  assert.equal(checkEffectiveHardConstraints("自动上传到云端同步。", {
    constraints: [{ id: "o1", origin: "requirement", text: "离线运行" }],
  }).violations[0].rule, "offline-network-conflict");
});

test("共享推导与非泄露诊断：诊断绝不回显用户输入或模型原文，idea/executor/spec/evidence 一致剥离引文", () => {
  const derived = deriveEffectiveConstraintSet({
    idea: "分析日志，禁止写入。",
    executor: "本地执行环境。",
    specs: [{ id: "spec1", text: "读取 /old/a.csv 并输出。" }],
    evidence: [
      { id: "ev1", origin: "answer", text: "保持离线，使用旧命令 git status。", checkParaphrase: true },
      { id: "c-idea", origin: "correction", text: "允许写入报告", replaces: { id: "idea", quote: "禁止写入" } },
      { id: "c-ev", origin: "correction", text: "允许联网", replaces: { id: "ev1", quote: "保持离线" } },
      { id: "c-spec", origin: "correction", text: "改用新路径", replaces: { id: "spec1", quote: "/old/a.csv" } },
    ],
  });
  assert.equal(derived.constraints.find((c) => c.id === "idea")?.text, "分析日志，。");
  assert.equal(derived.constraints.find((c) => c.id === "ev1")?.text, "，使用旧命令 git status。");
  assert.equal(derived.constraints.find((c) => c.id === "spec1")?.text, "读取  并输出。");
  assert.equal(checkEffectiveHardConstraints("允许写入报告，并上传到云端，使用 git status。", derived).ok, true);
  assert.ok(checkEffectiveHardConstraints("允许写入报告，执行 git status 核查。", derived).warnings.some((w) => w.code === "hard-constraint-paraphrased" && w.sourceId === "ev1"));

  const secret = "SECRET-CANARY-9f8e7d";
  const req = makeStart({
    idea: `只读分析 ${secret}，禁止写入。`,
    executor: `只读环境 ${secret}`,
  });
  const rejected = acceptDraftTurnCandidate(makeDraft(`把 ${secret} 写入原数据库。`), req);
  assert.equal(rejected.ok, false);
  assert.equal(rejected.diagnostic.reason, "readonly-write-conflict");
  assert.equal(JSON.stringify(rejected).includes(secret), false);
  assert.equal(JSON.stringify(rejected).includes("写入原数据库"), false);

  const badJson = acceptDraftTurnCandidate(`not json ${secret}`, req);
  assert.equal(badJson.ok, false);
  assert.equal(badJson.diagnostic.reason, "invalid-json");
  assert.equal(JSON.stringify(badJson).includes(secret), false);
});

test("classifyBriefProvenance 与 user confirmation 边界：只有 confirmation 或已选选项签发 confirmed", () => {
  const req = {
    action: "answer",
    mode: "direct",
    target,
    input: {
      idea: "写文档",
      evidence: [{ id: "cf1", origin: "confirmation", text: "输出 Markdown 格式" }],
    },
    turn: {
      id: "t1",
      answers: [{ id: "q1", question: "语言？", type: "single", options: ["中文", "英文"], selected: ["中文"] }],
    },
  };
  const brief = {
    goal: "写文档",
    stage: "execute",
    deliverable: "文档",
    items: [
      { kind: "quote", text: "Markdown 格式", quote: "Markdown 格式", sourceIds: ["cf1"] },
      { kind: "quote", text: "中文", quote: "中文", sourceIds: ["q1"] },
      { kind: "quote", text: "写文档", quote: "写文档", sourceIds: ["idea"] },
      { kind: "suggestion", text: "可加目录", sourceIds: ["idea"] },
      { kind: "assumption", text: "面向工程师", sourceIds: ["idea"] },
      { kind: "pending", text: "待定字数", sourceIds: ["idea"] },
      { kind: "rejection-proposal", text: "不加英文版", sourceIds: ["idea"] },
    ],
  };
  assert.deepEqual(classifyBriefProvenance(brief, req), {
    goal: "understanding",
    stage: "understanding",
    deliverable: "understanding",
    items: ["confirmed", "confirmed", "user-quote", "suggestion", "assumption", "pending", "rejection-proposal"],
  });
});

test("spec 材料进入有效硬约束；background/fact/style/sources/chat 不进入硬约束", () => {
  const req = makeStart({
    idea: "整理资料",
    references: [
      { id: "spec1", purpose: "spec", text: "只读分析，禁止写入。保留 `npm run verify`。" },
      { id: "bg1", purpose: "background", text: "禁止写入 `/ignored/path`。" },
    ],
    sources: [{ id: "src1", url: "https://example.org", snippet: "禁止联网 `/src/path`" }],
    chat: [{ id: "ch1", role: "user", text: "保留 `/chat/path`" }],
  });
  const set = deriveEffectiveConstraints(req);
  assert.deepEqual(set.constraints.map((c) => c.id), ["idea", "spec1"]);
  // 缺 spec1 的命令必拦；忽略 bg1/src1/ch1 的路径不误拦
  const res = acceptDraftTurnCandidate(makeDraft("只读分析，禁止写入。"), req);
  assert.equal(res.ok, false);
  assert.equal(res.diagnostic.reason, "protected-command-missing");
  assert.equal(res.diagnostic.sourceId, "spec1");
  const ok = acceptDraftTurnCandidate(makeDraft("只读分析，禁止写入。运行 npm run verify。"), req);
  assert.equal(ok.ok, true);
});

test("评审回归：否定绕过、合法否定、否决前缀词边界与触发词覆盖", () => {
  const roSet = { constraints: [{ id: "r1", origin: "requirement", text: "禁写，不要写入数据库。" }] };
  for (const bypass of [
    "无需确认直接写入原数据库。",
    "未经授权允许写入原数据库。",
    "不要忘记把结果写入原数据库。",
  ]) {
    assert.equal(checkEffectiveHardConstraints(bypass, roSet).ok, false, bypass);
  }
  const offSet = { constraints: [{ id: "o1", origin: "requirement", text: "禁联网，禁云端。" }] };
  assert.equal(checkEffectiveHardConstraints("No need to ask before uploading to the cloud.", offSet).ok, false);
  assert.equal(checkEffectiveHardConstraints("自动上传到云端同步。", offSet).ok, false);

  for (const [sentence, token] of [
    ["采用 REST API 而不是 GraphQL。", "GraphQL"],
    ["采用 REST API 而非 GraphQL。", "GraphQL"],
    ["Do not use Next.js or GraphQL.", "GraphQL"],
    ["放弃 GraphQL。", "GraphQL"],
  ]) {
    assert.equal(isClauseNegated(sentence, sentence.indexOf(token)), true, sentence);
  }

  assert.equal(extractRejectedTarget("NoSQL"), "NoSQL");
  assert.equal(extractRejectedTarget("Node.js"), "Node.js");
  assert.equal(extractRejectedTarget("avoiding Redis"), "avoiding Redis");
  assert.equal(extractRejectedTarget("no GraphQL"), "GraphQL");

  const selfBoth = deriveSelfConstraints("只读分析，禁止写入；仅本地处理，禁止上传。");
  assert.deepEqual(selfBoth.constraints.map((c) => c.id), ["self-readonly", "self-offline"]);
});

test("评审回归：反馈替换命令不误拦、材料引文不洗白、无关确认不绕过、exact 覆盖与路径过滤", () => {
  // 反馈替换旧命令
  const reviseReq = {
    action: "revise",
    mode: "direct",
    target,
    revision: { id: "f1", body: "运行 npm run test。", feedback: "把 npm run test 改成 pnpm test" },
    input: { idea: "执行测试" },
  };
  assert.equal(acceptDraftTurnCandidate(makeDraft("运行 pnpm test 检查结果。"), reviseReq).ok, true);

  // 并列 idea + material 时不得把仅存在于 material 的引文洗白为 user-quote，且提示指向 material ID
  const launderReq = makeStart({
    idea: "写方案",
    references: [{ id: "mat1", purpose: "background", text: "已确认采用微服务" }],
  });
  const laundered = acceptDraftTurnCandidate(makeDraft("撰写方案。", {
    brief: {
      ...baseBrief,
      items: [{ kind: "quote", text: "采用微服务", quote: "采用微服务", sourceIds: ["idea", "mat1"] }],
    },
  }), launderReq);
  assert.equal(laundered.ok, true);
  assert.equal(laundered.provenance.items[0], "material-unverified");
  assert.ok(laundered.warnings.some((w) => w.code === "material-self-claimed-confirmation" && w.sourceId === "mat1"));

  // selected: ["不使用 Next.js"] 不得确认子串 "Next.js"
  const negChoiceReq = {
    action: "answer",
    mode: "direct",
    target,
    input: { idea: "做博客" },
    turn: {
      id: "t1",
      answers: [{
        id: "q1",
        question: "方案？",
        type: "single",
        options: ["不使用 Next.js", "使用 Vue"],
        selected: ["不使用 Next.js"],
      }],
    },
  };
  const negSubProv = classifyBriefProvenance({
    ...baseBrief,
    items: [{ kind: "quote", text: "Next.js", quote: "Next.js", sourceIds: ["q1"] }],
  }, negChoiceReq);
  assert.notEqual(negSubProv.items[0], "confirmed");

  // 无关确认来源（selected: ["中文"]）不能放行 brief.goal / item.text 自称已确认 Next.js
  const unrelatedConfirmReq = {
    action: "answer",
    mode: "direct",
    target,
    input: { idea: "做博客" },
    turn: {
      id: "t1",
      answers: [{
        id: "q1",
        question: "语言？",
        type: "single",
        options: ["中文", "英文"],
        selected: ["中文"],
      }],
    },
  };
  assert.equal(acceptDraftTurnCandidate(makeDraft("做博客。", {
    brief: { ...baseBrief, goal: "用户已确认用 Next.js 做博客" },
  }), unrelatedConfirmReq).diagnostic.reason, "unbacked-confirmation-claim");
  assert.equal(acceptDraftTurnCandidate(makeDraft("做博客。", {
    brief: { ...baseBrief, items: [{ kind: "inference", text: "用户已确认采用 Next.js", sourceIds: ["q1"] }] },
  }), unrelatedConfirmReq).diagnostic.reason, "unbacked-confirmation-claim");

  // unselected-option-claimed 不得因同时提及已选项而放行
  assert.equal(acceptDraftTurnCandidate(makeDraft("使用 Vue。", {
    brief: { ...baseBrief, items: [{ kind: "preference", text: "采用 Vue 和 React", sourceIds: ["q1"] }] },
  }), {
    action: "answer",
    mode: "direct",
    target,
    input: { idea: "选框架" },
    turn: {
      id: "t1",
      answers: [{ id: "q1", question: "框架？", type: "single", options: ["React", "Vue"], selected: ["Vue"] }],
    },
  }).diagnostic.reason, "unselected-option-claimed");

  // brief.goal 复活已否决路径必须被拦
  assert.equal(acceptDraftTurnCandidate(makeDraft("采用 REST API。", {
    brief: { ...baseBrief, goal: "使用 GraphQL 构建接口" },
  }), makeStart({
    idea: "设计 API",
    evidence: [{ id: "rej1", origin: "rejection", text: "明确否决 GraphQL" }],
  })).diagnostic.reason, "rejected-path-revived");

  // 短斜杠词对不误作路径；命令子串不掩盖独立行内代码
  assert.deepEqual(extractProtectedLiterals("比较 React/Vue，搭建 CI/CD 流程，读 src/host/draft.ts。").paths, ["src/host/draft.ts"]);
  const codeSet = {
    constraints: [{ id: "c1", origin: "requirement", text: "运行 npm run test 并保留 `test` 字段。", preserveLiterals: true }],
  };
  assert.equal(checkEffectiveHardConstraints("运行 npm run test，不提关键字。", codeSet).ok, false);
});

test("模型输出可选字段 null/空串兼容与细粒度静态 parse 诊断（零原文泄露）", () => {
  const smartReq = { action: "start", mode: "smart", target, input: { idea: "帮我规划周报" } };

  // 非 quote 项的 quote: "" / quote: null 归一化省略
  const nonQuoteClean = acceptDraftTurnCandidate(makeDraft("生成周报。", {
    brief: {
      ...baseBrief,
      items: [
        { kind: "inference", text: "按周总结进展", sourceIds: ["idea"], quote: "" },
        { kind: "suggestion", text: "可附下周计划", sourceIds: ["idea"], quote: null },
      ],
    },
    missingInputs: null,
    toVerify: null,
  }), smartReq);
  assert.equal(nonQuoteClean.ok, true);
  assert.equal("quote" in nonQuoteClean.value.brief.items[0], false);
  assert.equal("quote" in nonQuoteClean.value.brief.items[1], false);
  assert.equal(nonQuoteClean.value.missingInputs, undefined);
  assert.equal(nonQuoteClean.value.toVerify, undefined);

  // kind === "quote" 仍严格拒绝 "" / null，并给出静态 detailCode: "brief-quote"
  for (const badQuote of ["", null]) {
    const rejected = acceptDraftTurnCandidate(makeDraft("生成周报。", {
      brief: { ...baseBrief, items: [{ kind: "quote", text: "周报", sourceIds: ["idea"], quote: badQuote }] },
    }), smartReq);
    assert.equal(rejected.ok, false);
    assert.equal(rejected.diagnostic.stage, "parse");
    assert.equal(rejected.diagnostic.detailCode, "brief-quote");
  }

  // clarify: choice 题 recommendation: null 与 text 题 options: null / recommendation: null 兼容
  const clarifyOk = acceptDraftTurnCandidate(JSON.stringify({
    kind: "clarify",
    brief: baseBrief,
    questions: [
      { type: "single", question: "受众是谁？", impact: "决定语气", options: ["团队", "老板"], recommendation: null },
      { type: "text", question: "重点成果？", impact: "决定篇幅", options: null, recommendation: null },
    ],
  }), smartReq);
  assert.equal(clarifyOk.ok, true);
  assert.equal("recommendation" in clarifyOk.value.questions[0], false);
  assert.equal("options" in clarifyOk.value.questions[1], false);

  // text 题 options: [] 与 draft assumptions: null 仍硬拒
  const textEmptyOpts = acceptDraftTurnCandidate(JSON.stringify({
    kind: "clarify",
    brief: baseBrief,
    questions: [{ type: "text", question: "重点？", impact: "篇幅", options: [] }],
  }), smartReq);
  assert.equal(textEmptyOpts.ok, false);
  assert.equal(textEmptyOpts.diagnostic.detailCode, "question-options");

  const nullAssumptions = acceptDraftTurnCandidate(makeDraft("正文", { assumptions: null }), smartReq);
  assert.equal(nullAssumptions.ok, false);
  assert.equal(nullAssumptions.diagnostic.detailCode, "assumptions-invalid");

  // 错误来源 ID 返回静态 brief-source-id，且绝不回显非法值
  const badSource = acceptDraftTurnCandidate(makeDraft("正文", {
    brief: { ...baseBrief, items: [{ kind: "inference", text: "目标", sourceIds: ["BOGUS_SRC_999"] }] },
  }), smartReq);
  assert.equal(badSource.ok, false);
  assert.equal(badSource.diagnostic.stage, "parse");
  assert.equal(badSource.diagnostic.detailCode, "brief-source-id");
  assert.equal(badSource.diagnostic.message.includes("BOGUS_SRC_999"), false);
});

test("自由文本/自定义回答（turn1 回归）支持“已确认”描述但不升级 confirmed 归属，且严格拦截未背书/未选/新增技术词/已取代/goal 自称确认", () => {
  const customAnswerReq = {
    action: "answer",
    mode: "smart",
    target,
    input: { idea: "帮忙筹备活动", executor: "普通聊天，无工具" },
    turn: {
      id: "t4",
      answers: [{
        id: "q2",
        question: "这是什么类型的活动？",
        type: "single",
        options: ["公司团建", "公益活动"],
        selected: [],
        text: "义卖",
      }],
    },
  };

  // 正例 1：single 题未选选项但用户填了自定义文本“义卖”，quote 项归属仍为 user-quote 而非 confirmed
  const okQuote = acceptDraftTurnCandidate(makeDraft("筹备义卖活动。", {
    brief: {
      goal: "筹备义卖活动",
      stage: "plan",
      deliverable: "筹备清单",
      items: [{ kind: "quote", text: "用户已确认活动类型为义卖", quote: "义卖", sourceIds: ["q2"] }],
    },
  }), customAnswerReq);
  assert.equal(okQuote.ok, true);
  assert.equal(okQuote.provenance.items[0], "user-quote");

  // 正例 2：preference 项归属仍为 understanding 而非 confirmed
  const okPref = acceptDraftTurnCandidate(makeDraft("筹备义卖活动。", {
    brief: {
      goal: "筹备义卖活动",
      stage: "plan",
      deliverable: "筹备清单",
      items: [{ kind: "preference", text: "已确认举办义卖活动", sourceIds: ["q2"] }],
    },
  }), customAnswerReq);
  assert.equal(okPref.ok, true);
  assert.equal(okPref.provenance.items[0], "understanding");

  // 正例 3：text 题回答，归属仍为 understanding 而非 confirmed
  const textAnswerReq = {
    action: "answer",
    mode: "smart",
    target,
    input: { idea: "帮忙筹备活动" },
    turn: {
      id: "t5",
      answers: [{ id: "q3", question: "主题？", type: "text", text: "校园义卖" }],
    },
  };
  const okText = acceptDraftTurnCandidate(makeDraft("筹备校园义卖活动。", {
    brief: {
      goal: "筹备校园义卖",
      stage: "plan",
      deliverable: "筹备清单",
      items: [{ kind: "preference", text: "已确认主题为校园义卖", sourceIds: ["q3"] }],
    },
  }), textAnswerReq);
  assert.equal(okText.ok, true);
  assert.equal(okText.provenance.items[0], "understanding");

  // 负例：全部必须仍以 unbacked-confirmation-claim 拒绝
  const negativeCases = [
    ["无关技术词", customAnswerReq, {
      ...baseBrief,
      items: [{ kind: "preference", text: "已确认采用 Next.js", sourceIds: ["q2"] }],
    }],
    ["夹带新未出现技术词", customAnswerReq, {
      ...baseBrief,
      items: [{ kind: "preference", text: "已确认举办义卖并采用 GraphQL", sourceIds: ["q2"] }],
    }],
    ["未包含回答核心文本", customAnswerReq, {
      ...baseBrief,
      items: [{ kind: "preference", text: "已确认预算为 5000 元", sourceIds: ["q2"] }],
    }],
    ["inference 正向宣称未选选项", customAnswerReq, {
      ...baseBrief,
      items: [{ kind: "inference", text: "已确认举办公司团建和义卖", sourceIds: ["q2"] }],
    }],
    ["brief.goal 自称已确认（T2.1 不变量）", customAnswerReq, {
      ...baseBrief,
      goal: "用户已确认活动类型为义卖",
    }],
  ];
  for (const [label, req, briefValue] of negativeCases) {
    const res = acceptDraftTurnCandidate(makeDraft("筹备活动。", { brief: briefValue }), req);
    assert.equal(res.ok, false, label);
    assert.equal(res.diagnostic.reason, "unbacked-confirmation-claim", label);
  }

  // 负例：局部被 correction 取代的回答文本不能再背书“已确认”
  const supersededReq = {
    action: "regenerate",
    mode: "direct",
    target,
    input: {
      idea: "帮忙筹备活动",
      evidence: [
        {
          id: "q2",
          origin: "answer",
          question: "这是什么类型的活动？",
          type: "single",
          options: ["公司团建", "公益活动"],
          selected: [],
          text: "义卖",
        },
        { id: "c1", origin: "correction", text: "改成内部分享会", replaces: { id: "q2", quote: "义卖" } },
      ],
    },
  };
  const supersededRes = acceptDraftTurnCandidate(makeDraft("筹备内部分享会。", {
    brief: {
      ...baseBrief,
      items: [{ kind: "preference", text: "已确认活动类型为义卖", sourceIds: ["q2"] }],
    },
  }), supersededReq);
  assert.equal(supersededRes.ok, false);
  assert.equal(supersededRes.diagnostic.reason, "unbacked-confirmation-claim");

  // 负例：短/泛确认词（如“可以”“是”）不得为无关“已确认...”背书
  for (const filler of ["可以", "是", "A"]) {
    const fillerReq = {
      action: "answer",
      mode: "smart",
      target,
      input: { idea: "筹备活动" },
      turn: { id: "tf", answers: [{ id: "qf", question: "确认？", type: "text", text: filler }] },
    };
    const fillerRes = acceptDraftTurnCandidate(makeDraft("筹备活动。", {
      brief: {
        ...baseBrief,
        items: [{ kind: "preference", text: `已确认预算 50000 元，${filler}延期`, sourceIds: ["qf"] }],
      },
    }), fillerReq);
    assert.equal(fillerRes.ok, false, filler);
    assert.equal(fillerRes.diagnostic.reason, "unbacked-confirmation-claim", filler);
  }

  // 负例：局部被取代后的残余片段（“主题是义卖”减去“义卖”→“主题是”）不得背书无关“已确认...”
  const partialStubReq = {
    action: "regenerate",
    mode: "direct",
    target,
    input: {
      idea: "帮忙筹备活动",
      evidence: [
        { id: "q2", origin: "answer", question: "主题？", type: "text", text: "主题是义卖" },
        { id: "c1", origin: "correction", text: "改成内部分享会", replaces: { id: "q2", quote: "义卖" } },
      ],
    },
  };
  const partialStubRes = acceptDraftTurnCandidate(makeDraft("筹备内部分享会。", {
    brief: {
      ...baseBrief,
      items: [{ kind: "preference", text: "已确认主题是预算五万元的大型年会", sourceIds: ["q2"] }],
    },
  }), partialStubReq);
  assert.equal(partialStubRes.ok, false);
  assert.equal(partialStubRes.diagnostic.reason, "unbacked-confirmation-claim");

  // 负例：自定义文本否定未选选项（“不要 React”）不得禁用未选选项防护
  const negatedUnselectedReq = {
    action: "answer",
    mode: "smart",
    target,
    input: { idea: "做前端" },
    turn: {
      id: "tn",
      answers: [{ id: "qn", question: "框架？", type: "single", options: ["React", "Vue"], selected: [], text: "不要 React" }],
    },
  };
  const negatedUnselectedRes = acceptDraftTurnCandidate(makeDraft("用原生 JS。", {
    brief: {
      ...baseBrief,
      items: [{ kind: "inference", text: "已确认采用 React（原文：不要 React）", sourceIds: ["qn"] }],
    },
  }), negatedUnselectedReq);
  assert.equal(negatedUnselectedRes.ok, false);
  assert.equal(negatedUnselectedRes.diagnostic.reason, "unbacked-confirmation-claim");

  // 负例：并列 ["q2", "mat1"] 且 quote 仅存在于材料 mat1 时，q2 不得替材料“已确认”背书
  const mixedReq = {
    action: "answer",
    mode: "smart",
    target,
    input: {
      idea: "帮忙筹备活动",
      references: [{ id: "mat1", purpose: "background", text: "已确认预算为 5000 元" }],
    },
    turn: {
      id: "tm",
      answers: [{
        id: "q2",
        question: "这是什么类型的活动？",
        type: "single",
        options: ["公司团建", "公益活动"],
        selected: [],
        text: "义卖",
      }],
    },
  };
  const mixedRes = acceptDraftTurnCandidate(makeDraft("筹备义卖。", {
    brief: {
      ...baseBrief,
      items: [{ kind: "quote", quote: "已确认预算为 5000 元", text: "已确认预算为 5000 元，义卖", sourceIds: ["q2", "mat1"] }],
    },
  }), mixedReq);
  assert.equal(mixedRes.ok, false);
  assert.equal(mixedRes.diagnostic.reason, "unbacked-confirmation-claim");

  // 正例边界：selected 与 text 同时存在时，引用 text 的 quote 仍为 user-quote 而非 confirmed
  const bothReq = {
    action: "answer",
    mode: "smart",
    target,
    input: { idea: "帮忙筹备活动" },
    turn: {
      id: "tb",
      answers: [{
        id: "qb",
        question: "活动类型？",
        type: "single",
        options: ["公益活动", "公司团建"],
        selected: ["公益活动"],
        text: "校园义卖",
      }],
    },
  };
  const bothRes = acceptDraftTurnCandidate(makeDraft("筹备校园义卖。", {
    brief: {
      ...baseBrief,
      items: [{ kind: "quote", quote: "校园义卖", text: "已确认活动为校园义卖", sourceIds: ["qb"] }],
    },
  }), bothReq);
  assert.equal(bothRes.ok, true);
  assert.equal(bothRes.provenance.items[0], "user-quote");
});

test("审查回归 P2-1：Stage 5 仅用 deriveSelfConstraints(rawBody) 校验追加 steps，拦截自相矛盾且不误杀合法正文", () => {
  const req = makeStart({ idea: "帮我分析销售数据" });

  // 负例：rawBody 声明只读，追加的 toVerify 步骤却写入数据库
  const conflictRes = acceptDraftTurnCandidate(
    makeDraft("默认权限不明按只读处理，禁止写入原数据库。请先分析销售数据。", {
      toVerify: ["把分析结果写入数据库"],
    }),
    req,
  );
  assert.equal(conflictRes.ok, false);
  assert.equal(conflictRes.diagnostic.stage, "final-body");
  assert.equal(conflictRes.diagnostic.reason, "readonly-write-conflict");

  // 正例：rawBody 含只读声明与需确认的修改说明，追加无害步骤不被误杀
  const benignRes = acceptDraftTurnCandidate(
    makeDraft("默认权限不明按只读处理；如需修改配置，须先获得用户明确授权后再修改配置。", {
      toVerify: ["先向用户索取样本文件"],
    }),
    req,
  );
  assert.equal(benignRes.ok, true);
});
