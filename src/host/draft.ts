import type { PromptDraftQuestion, PromptDraftRequest, PromptDraftResult } from "../types.ts";
import { MAX_REQUEST_BODY_BYTES } from "../backup-transfer.ts";
import { DRAFT_LIMITS as limits, draftJsonBytes } from "../draft-limits.ts";
import { DRAFT_FEEDBACK_MAX_LENGTH, type DraftAnswer, type DraftBrief, type DraftEvidence,
  type DraftTurnInput, type DraftTurnQuestion, type DraftTurnRequest, type DraftTurnResult, type DraftTarget,
  type DraftCheckRequest, type DraftRefineRequest } from "../types.ts";
import {
  checkEffectiveHardConstraints,
  deriveSelfConstraints,
  extractRejectedTarget,
  findAffirmativeMatch,
  isClauseNegated,
  targetPattern,
  type ConstraintWarning,
  type EffectiveConstraintSet,
  type EffectiveHardConstraint,
  type HardRuleId,
} from "../draft-constraints.ts";
import { readDraftSources } from "./draft-search.ts";
import { readJsonObject } from "./structured-output.ts";

export function readDraftRequest(input: unknown): PromptDraftRequest | undefined {
  if (!isRecord(input)) return undefined;
  const { idea, executor, answers, references, sources, feedbackHistory, revision } = input;
  if (typeof idea !== "string" || !idea.trim()) return undefined;
  if (executor !== undefined && (typeof executor !== "string" || executor.length > limits.executor)) return undefined;
  if (references !== undefined && (typeof references !== "string" || references.length > limits.references)) return undefined;
  if (sources !== undefined && !Array.isArray(sources)) return undefined;
  const sourceList = readDraftSources(sources);
  const request: PromptDraftRequest = { idea };
  if (typeof executor === "string" && executor.trim()) request.executor = executor.trim();
  if (typeof references === "string" && references.trim()) request.references = references.trim();
  if (sourceList.length) request.sources = sourceList;
  if (feedbackHistory !== undefined) {
    if (!Array.isArray(feedbackHistory) || !feedbackHistory.every(isRevisionFeedback)) return undefined;
    if (feedbackHistory.length) request.feedbackHistory = feedbackHistory.map((entry) => entry.trim());
  }
  if (revision !== undefined) {
    if (!isRecord(revision) || typeof revision.body !== "string" || !revision.body.trim() ||
        !isRevisionFeedback(revision.feedback)) return undefined;
    request.revision = { body: revision.body, feedback: revision.feedback.trim() };
  }
  if (answers === undefined) return request;
  if (!Array.isArray(answers) || answers.length > 2) return undefined;
  const entries: NonNullable<PromptDraftRequest["answers"]> = [];
  for (const entry of answers) {
    if (!entry || typeof entry !== "object" || typeof entry.question !== "string" ||
        !entry.question.trim() || typeof entry.answer !== "string") return undefined;
    entries.push({ question: entry.question.trim(), answer: entry.answer.trim() });
  }
  return { ...request, answers: entries };
}

function isRevisionFeedback(value: unknown): value is string {
  return typeof value === "string" && !!value.trim() && value.length <= DRAFT_FEEDBACK_MAX_LENGTH;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readStrings(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string" && item.trim())) return undefined;
  return [...new Set(value.map((item: string) => item.trim()))];
}

export function parseDraftResult(text: string, canClarify: boolean): PromptDraftResult | undefined {
  const read = readJsonObject(text);
  if (!read.ok) return undefined;
  const result: unknown = read.value;
  if (!isRecord(result)) return undefined;
  if (result.kind === "draft") {
    const assumptions = readStrings(result.assumptions);
    if (typeof result.body !== "string" || !result.body.trim() || !assumptions) return undefined;
    const { understanding } = result;
    if (understanding !== undefined && (typeof understanding !== "string" || !understanding.trim())) return undefined;
    const missingInputs = result.missingInputs === undefined ? [] : readStrings(result.missingInputs);
    const toVerify = result.toVerify === undefined ? [] : readStrings(result.toVerify);
    if (!missingInputs || !toVerify) return undefined;
    const body = result.body.trim();
    // 假设引用正文原句；缺失时让模型整合，避免自动追加与正文冲突的默认值。
    if (assumptions.some((assumption) => !body.includes(assumption))) return undefined;
    const missingSteps = [...new Set([...missingInputs, ...toVerify])].filter((step) => !body.includes(step));
    if (missingSteps.some((step) => findAffirmativeMatch(step, UNSAFE_APPENDED_STEP) !== undefined)) return undefined;
    const finalBody = missingSteps.length ? body + "\n\n" + missingSteps.map((step) => "- " + step).join("\n") : body;
    // 合并步骤后必须复核最终正文：不得通过追加步骤偷渡越权动作或丢失假设。
    if (assumptions.some((assumption) => !finalBody.includes(assumption))) return undefined;
    if (!checkEffectiveHardConstraints(finalBody, deriveSelfConstraints(body)).ok) return undefined;
    return {
      kind: "draft",
      body: finalBody,
      assumptions,
      ...(understanding === undefined ? {} : { understanding: understanding.trim() }),
      ...(missingInputs.length ? { missingInputs } : {}),
      ...(toVerify.length ? { toVerify } : {}),
    };
  }
  if (!canClarify || result.kind !== "clarify" || !Array.isArray(result.questions) ||
      result.questions.length < 1 || result.questions.length > 2) return undefined;
  const questions: PromptDraftQuestion[] = [];
  for (const entry of result.questions) {
    if (!isRecord(entry) || typeof entry.question !== "string" || !entry.question.trim()) return undefined;
    const options = readStrings(entry.options);
    if (!options || options.length > 4) return undefined;
    questions.push({ question: entry.question.trim(), options });
  }
  if (new Set(questions.map(({ question }) => question)).size !== questions.length) return undefined;
  return { kind: "clarify", questions };
}

// Multi-turn wire boundary. Never attach input or model text to failures.
const invalid = Symbol("invalid-input");
const fixedSources = new Set(["idea", "executor"]);
const overLimit = Symbol("input-limit");

class ParseFailure {
  readonly detailCode: ParseDetailCode;
  constructor(detailCode: ParseDetailCode) {
    this.detailCode = detailCode;
  }
}

type ParseDetailCode =
  | "brief-fields"
  | "brief-limit"
  | "brief-goal"
  | "brief-stage"
  | "brief-deliverable"
  | "brief-items"
  | "brief-item-fields"
  | "brief-item-kind"
  | "brief-source-id"
  | "brief-quote"
  | "root-fields"
  | "kind-invalid"
  | "kind-disallowed"
  | "body-empty"
  | "assumptions-invalid"
  | "missing-inputs-invalid"
  | "to-verify-invalid"
  | "reason-empty"
  | "questions-count"
  | "question-fields"
  | "question-type"
  | "question-options"
  | "question-recommendation"
  | "question-duplicate"
  | "question-repeated";

const PARSE_DETAIL_MESSAGES: Record<ParseDetailCode, string> = {
  "brief-fields": "brief 只能包含 goal、stage、deliverable、items 四个字段。",
  "brief-limit": "brief 超出 8192 字节上限，请精简。",
  "brief-goal": "brief.goal 必须是非空字符串。",
  "brief-stage": "brief.stage 只能是 explore、decide、plan、execute 之一。",
  "brief-deliverable": "brief.deliverable 必须是非空字符串。",
  "brief-items": "brief.items 必须是数组。",
  "brief-item-fields": "brief.items 条目只能包含 text、kind、sourceIds 及可选 quote。",
  "brief-item-kind": "brief.items[].kind 必须是合法枚举，禁止 confirmed。",
  "brief-source-id": "sourceIds 须为非空去重数组且只含本次有效来源 ID（如 \"idea\"、\"executor\" 或条目 id，不能写成 \"input.idea\"）。",
  "brief-quote": "kind 为 quote 时必须提供非空逐字 quote；非 quote 无引文时请省略 quote。",
  "root-fields": "输出对象包含了当前 kind 不允许的字段（如多出的 body/understanding/questions 等）。",
  "kind-invalid": "kind 只能是 draft、clarify 或 reviewed。",
  "kind-disallowed": "当前操作模式不允许返回该 kind。",
  "body-empty": "draft.body 必须是非空字符串。",
  "assumptions-invalid": "draft.assumptions 必须是非空字符串数组（无则用 []）。",
  "missing-inputs-invalid": "draft.missingInputs 若提供必须是非空字符串数组（无则用 [] 或省略）。",
  "to-verify-invalid": "draft.toVerify 若提供必须是非空字符串数组（无则用 [] 或省略）。",
  "reason-empty": "reviewed.reason 必须是非空字符串。",
  "questions-count": "clarify.questions 必须是 1 到 2 个问题。",
  "question-fields": "问题对象只能包含 type、question、impact 及选择题所需的 options/recommendation。",
  "question-type": "question.type 只能是 single、multiple 或 text。",
  "question-options": "选择题 options 须为 2 到 4 个互异非空字符串；text 题须省略 options。",
  "question-recommendation": "recommendation.option 须在 options 内且含非空 reason；无推荐或 text 题请省略。",
  "question-duplicate": "clarify.questions 中不得出现重复问题文本。",
  "question-repeated": "clarify.questions 不得原样重问已回答的问题。",
};

function failParse(code: ParseDetailCode, fromModel: boolean): never {
  throw fromModel ? new ParseFailure(code) : invalid;
}
function bounded(value: unknown, max: number) {
  const content = text(value);
  if (content.length > max) throw overLimit;
  return content;
}
function fields(value: unknown, keys: string, detail?: ParseDetailCode) {
  const allowed = keys.split(" ");
  if (!isRecord(value) || Object.keys(value).some(key => !allowed.includes(key))) {
    failParse(detail ?? "root-fields", detail !== undefined);
  }
  return value;
}
function text(value: unknown, detail?: ParseDetailCode): string {
  if (typeof value !== "string" || !value.trim()) {
    failParse(detail ?? "root-fields", detail !== undefined);
  }
  return value;
}
function oneOf<const T extends string>(value: unknown, ...values: T[]): T {
  const match = values.find(item => value === item);
  if (!match) throw invalid;
  return match;
}
function oneOfDetailed<const T extends string>(value: unknown, detail: ParseDetailCode, ...values: T[]): T {
  const match = values.find(item => value === item);
  if (!match) throw new ParseFailure(detail);
  return match;
}
function list(value: unknown, min = 0, max = Infinity, detail?: ParseDetailCode): unknown[] {
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    failParse(detail ?? "root-fields", detail !== undefined);
  }
  return value;
}
function distinct(values: string[], detail?: ParseDetailCode) {
  if (new Set(values.map(value => value.trim())).size !== values.length) {
    failParse(detail ?? "root-fields", detail !== undefined);
  }
  return values;
}
function identifier(value: unknown, detail?: ParseDetailCode) {
  const id = text(value, detail);
  if (id.trim() !== id) failParse(detail ?? "root-fields", detail !== undefined);
  return id;
}
function register(ids: Set<string>, value: unknown) {
  const id = identifier(value);
  if (ids.has(id) || fixedSources.has(id)) throw invalid;
  if (ids.size - 1 - Number(ids.has("executor")) >= limits.evidence) throw overLimit;
  ids.add(id);
  return id;
}
function readBrief(value: unknown, ids: Set<string>, fromModel = false): DraftBrief {
  const d = (code: ParseDetailCode) => (fromModel ? code : undefined);
  const b = fields(value, "goal stage deliverable items", d("brief-fields"));
  if (draftJsonBytes(b) > limits.briefBytes) {
    if (fromModel) throw new ParseFailure("brief-limit");
    throw overLimit;
  }
  const stage = fromModel
    ? oneOfDetailed(b.stage, "brief-stage", "explore", "decide", "plan", "execute")
    : oneOf(b.stage, "explore", "decide", "plan", "execute");
  return {
    goal: text(b.goal, d("brief-goal")),
    stage,
    deliverable: text(b.deliverable, d("brief-deliverable")),
    items: list(b.items, 0, Infinity, d("brief-items")).map(entry => {
      const item = fields(entry, "text kind sourceIds quote", d("brief-item-fields"));
      const kind = fromModel
        ? oneOfDetailed(item.kind, "brief-item-kind", "quote", "preference", "inference", "suggestion", "assumption", "pending", "rejection-proposal")
        : oneOf(item.kind, "quote", "preference", "inference", "suggestion", "assumption", "pending", "rejection-proposal");
      const sourceIds = distinct(list(item.sourceIds, 1, Infinity, d("brief-source-id")).map(v => identifier(v, d("brief-source-id"))), d("brief-source-id"));
      if (sourceIds.some(id => !ids.has(id))) failParse("brief-source-id", fromModel);
      const omitQuote = fromModel && kind !== "quote"
        && (item.quote === null || (typeof item.quote === "string" && !item.quote.trim()));
      const hasQuote = !omitQuote && (kind === "quote" || item.quote !== undefined);
      return {
        kind,
        text: text(item.text, d("brief-item-fields")),
        sourceIds,
        ...(hasQuote ? { quote: text(item.quote, d("brief-quote")) } : {}),
      };
    }),
  };
}
function replacement(value: unknown, ids: Set<string>, mustExist = true) {
  const ref = fields(value, "id quote");
  const id = identifier(ref.id);
  if (mustExist && !ids.has(id)) throw invalid;
  return { id, ...(ref.quote === undefined ? {} : { quote: text(ref.quote) }) };
}
function readTurnInput(value: unknown, ids: Set<string>): DraftTurnInput {
  const raw = fields(value, "idea executor references sources chat evidence brief");
  const input: DraftTurnInput = { idea: text(raw.idea) };
  ids.add("idea");
  if (raw.executor !== undefined) {
    input.executor = bounded(raw.executor, limits.executor);
    ids.add("executor");
  }
  let remaining = limits.references;
  if (raw.references !== undefined) input.references = list(raw.references).map(entry => {
    const r = fields(entry, "id purpose text");
    const content = bounded(r.text, remaining);
    remaining -= content.length;
    return { id: register(ids, r.id), purpose: oneOf(r.purpose, "background", "fact", "style", "spec"), text: content };
  });
  if (raw.chat !== undefined) input.chat = list(raw.chat).map(entry => {
    const c = fields(entry, "id role text");
    return { id: register(ids, c.id), role: oneOf(c.role, "user", "assistant"), text: bounded(c.text, limits.fragment) };
  });
  if (raw.sources !== undefined) {
    const entries = list(raw.sources);
    if (entries.length > limits.sources) throw overLimit;
    const sources = entries.map(entry => {
      const s = fields(entry, "id url title snippet");
      return { id: register(ids, s.id), url: bounded(s.url, limits.url),
        ...(s.title === undefined ? {} : { title: bounded(s.title, limits.title) }),
        ...(s.snippet === undefined ? {} : { snippet: bounded(s.snippet, limits.snippet) }) };
    });
    if (readDraftSources(sources).length !== sources.length) throw invalid;
    input.sources = sources;
  }
  if (raw.evidence !== undefined) input.evidence = list(raw.evidence).map((entry): DraftEvidence => {
    const e = fields(entry, "id origin text question type options selected replaces");
    const origin = oneOf(e.origin, "answer", "feedback", "confirmation", "requirement", "rejection", "correction");
    if (origin === "answer") {
      if (e.replaces !== undefined) throw invalid;
      const answer = readAnswer(e, ids, true);
      return { ...answer, origin };
    }
    if (e.question !== undefined || e.type !== undefined || e.options !== undefined || e.selected !== undefined ||
        origin !== "correction" && e.replaces !== undefined) throw invalid;
    const content = bounded(e.text, origin === "feedback" ? DRAFT_FEEDBACK_MAX_LENGTH : limits.answer);
    const replaces = e.replaces === undefined ? {} : { replaces: replacement(e.replaces, ids, false) };
    return { id: register(ids, e.id), origin, text: content, ...replaces };
  });
  if (raw.brief !== undefined) input.brief = readBrief(raw.brief, ids);
  return input;
}
function options(value: unknown) {
  return distinct(list(value, 2, 4).map(v => text(v)));
}
function readAnswer(value: unknown, ids: Set<string>, adopted = false): DraftAnswer {
  const a = fields(value, "id question type options selected text" + (adopted ? " origin" : ""));
  const id = register(ids, a.id);
  const question = text(a.question);
  const type = oneOf(a.type, "text", "single", "multiple");
  if (type === "text") {
    if (a.options !== undefined || a.selected !== undefined) throw invalid;
    return { id, question, type, text: bounded(a.text, limits.answer) };
  }
  const choices = options(a.options);
  const selected = distinct(list(a.selected, 0, type === "single" ? 1 : choices.length).map(v => text(v)));
  if (selected.some(option => !choices.includes(option)) || !selected.length && a.text === undefined) throw invalid;
  const content = a.text === undefined ? "" : bounded(a.text, adopted ? limits.answer - selected.reduce((n, s) => n + s.length, 0) : limits.answer);
  if (selected.reduce((size, option) => size + option.length, content.length) > limits.answer) throw overLimit;
  return { id, question, type, options: choices, selected, ...(content ? { text: content } : {}) };
}
function readRevision(value: unknown, ids: Set<string>) {
  const revision = fields(value, "id body feedback");
  return { id: register(ids, revision.id), body: text(revision.body), feedback: bounded(revision.feedback, DRAFT_FEEDBACK_MAX_LENGTH) };
}
function turnRequest(value: unknown): DraftTurnRequest {
  if (!isRecord(value)) throw invalid;
  const action = oneOf(value.action, "start", "answer", "correct", "explore", "revise", "regenerate");
  const mode = oneOf(value.mode, "smart", "direct");
  const extra = { start: "", answer: " turn revision", correct: " correction revision", explore: " body basis",
    revise: " revision", regenerate: "" };
  fields(value, "action mode target input" + extra[action]);
  const target = readTarget(value.target);
  const ids = new Set<string>();
  const pending = value.revision === undefined ? {} : { revision: readRevision(value.revision, ids) };
  const input = readTurnInput(value.input, ids);
  const base = { target, input };
  switch (action) {
    case "start": return { ...base, action, mode };
    case "regenerate": return { ...base, action, mode: oneOf(mode, "direct") };
    case "explore": return { ...base, action, mode: oneOf(mode, "smart"), body: text(value.body), basis: readBrief(value.basis, ids) };
    case "revise":
      if (!pending.revision) throw invalid;
      return { ...base, action, mode, revision: pending.revision };
  }
  if (action === "correct") {
    const c = fields(value.correction, "id text replaces");
    const replaces = replacement(c.replaces, ids);
    const correction = { id: register(ids, c.id), text: bounded(c.text, limits.answer), replaces };
    return { ...base, ...pending, action, mode: oneOf(mode, "smart"), correction };
  }
  const turn = fields(value.turn, "id answers finishOnly");
  const id = identifier(turn.id);
  if (turn.finishOnly !== undefined) {
    if (turn.finishOnly !== true || mode !== "direct" || list(turn.answers).length) throw invalid;
    return { ...base, ...pending, action, mode, turn: { id, answers: [], finishOnly: true } };
  }
  const answers = list(turn.answers, mode === "smart" ? 1 : 0, 2).map(a => readAnswer(a, ids));
  distinct(answers.map(a => a.question));
  return { ...base, ...pending, action, mode, turn: { id, answers } };
}
function readTarget(value: unknown): DraftTarget {
  const t = fields(value, "provider model bindingVersion");
  return { provider: identifier(t.provider), model: identifier(t.model), bindingVersion: identifier(t.bindingVersion) };
}
function readRequestResult<T>(read: () => T) {
  try {
    const value = read();
    if (draftJsonBytes(value) > MAX_REQUEST_BODY_BYTES) throw overLimit;
    return { ok: true, value } as const;
  } catch (error) {
    if (error === overLimit) return { ok: false, code: "input-limit" } as const;
    if (error !== invalid) throw error;
    return { ok: false, code: "invalid-input" } as const;
  }
}
export function readDraftCheckRequest(value: unknown) {
  return readRequestResult((): DraftCheckRequest => {
    const raw = fields(value, "target body basis");
    const basis = fields(raw.basis, "idea executor evidence brief");
    return { target: readTarget(raw.target), body: text(raw.body), basis: readTurnInput(basis, new Set()) };
  });
}
export function readDraftRefineRequest(value: unknown) {
  return readRequestResult((): DraftRefineRequest => {
    const raw = fields(value, "target body");
    return { target: readTarget(raw.target), body: text(raw.body) };
  });
}
export function readDraftTurn(value: unknown) {
  return readRequestResult(() => turnRequest(value));
}

function readTurnQuestion(value: unknown): DraftTurnQuestion {
  const q = fields(value, "type question impact options recommendation", "question-fields");
  const type = oneOfDetailed(q.type, "question-type", "single", "multiple", "text");
  const common = { question: text(q.question, "question-fields"), impact: text(q.impact, "question-fields") };
  if (type === "text") {
    if (q.options !== undefined && q.options !== null) throw new ParseFailure("question-options");
    if (q.recommendation !== undefined && q.recommendation !== null) throw new ParseFailure("question-recommendation");
    return { ...common, type };
  }
  const choices = distinct(list(q.options, 2, 4, "question-options").map(v => text(v, "question-options")), "question-options");
  if (q.recommendation === undefined || q.recommendation === null) return { ...common, type, options: choices };
  const rec = fields(q.recommendation, "option reason", "question-recommendation");
  const option = text(rec.option, "question-recommendation");
  if (!choices.includes(option)) throw new ParseFailure("question-recommendation");
  return { ...common, type, options: choices, recommendation: { option, reason: text(rec.reason, "question-recommendation") } };
}
function candidate(value: unknown, request: DraftTurnRequest): DraftTurnResult {
  if (!isRecord(value)) throw new ParseFailure("root-fields");
  const { input, action, mode } = request;
  const ids = new Set(["idea"]);
  if (input.executor) ids.add("executor");
  for (const entries of [input.evidence, input.references, input.chat, input.sources]) {
    for (const entry of entries ?? []) ids.add(entry.id);
  }
  if ("revision" in request && request.revision) ids.add(request.revision.id);
  if (action === "correct") ids.add(request.correction.id);
  const answers = action === "answer" ? request.turn.answers : [];
  for (const answer of answers) ids.add(answer.id);
  const brief = readBrief(value.brief, ids, true);
  const kind = oneOfDetailed(value.kind, "kind-invalid", "draft", "clarify", "reviewed");
  if (kind === "draft") {
    if (action === "correct" || action === "explore") throw new ParseFailure("kind-disallowed");
    fields(value, "kind brief body assumptions missingInputs toVerify", "root-fields");
    return {
      kind,
      brief,
      body: text(value.body, "body-empty"),
      assumptions: list(value.assumptions, 0, Infinity, "assumptions-invalid").map(v => text(v, "assumptions-invalid")),
      ...(value.missingInputs === undefined || value.missingInputs === null ? {} : { missingInputs: list(value.missingInputs, 0, Infinity, "missing-inputs-invalid").map(v => text(v, "missing-inputs-invalid")) }),
      ...(value.toVerify === undefined || value.toVerify === null ? {} : { toVerify: list(value.toVerify, 0, Infinity, "to-verify-invalid").map(v => text(v, "to-verify-invalid")) }),
    };
  }
  if (mode !== "smart") throw new ParseFailure("kind-disallowed");
  if (kind === "reviewed") {
    if (action === "start" || action === "revise") throw new ParseFailure("kind-disallowed");
    fields(value, "kind brief reason", "root-fields");
    return { kind, brief, reason: text(value.reason, "reason-empty") };
  }
  fields(value, "kind brief questions", "root-fields");
  const questions = list(value.questions, 1, 2, "questions-count").map(readTurnQuestion);
  const signature = (q: { question: string; type: string; options?: string[] }) =>
    JSON.stringify([q.question.trim(), q.type, q.options ?? null]);
  const answered = new Set(answers.map(signature));
  for (const e of input.evidence ?? []) if (e.origin === "answer") answered.add(signature(e));
  distinct(questions.map(q => q.question.trim()), "question-duplicate");
  if (questions.some(q => answered.has(signature(q)))) throw new ParseFailure("question-repeated");
  return { kind, brief, questions };
}

/** Compare a submission with the questions actually shown; the session owns the snapshots. */
export function matchesDraftQuestions(answers: readonly DraftAnswer[], shown: readonly {
  id: string; question: string; type: "text" | "single" | "multiple"; options?: string[];
}[]): boolean {
  const byId = new Map(shown.map(question => [question.id, question]));
  return answers.every(answer => {
    const question = byId.get(answer.id);
    if (!question || question.question !== answer.question || question.type !== answer.type) return false;
    if (answer.type === "text") return question.options === undefined;
    return !!question.options && question.options.length === answer.options.length &&
      question.options.every((option, index) => option === answer.options[index]);
  });
}

/** Shape and reference IDs only; not a fidelity or final-body acceptance decision. */
export function parseDraftTurnResult(raw: string, request: DraftTurnRequest) {
  try {
    const parsed = readJsonObject(raw);
    if (!parsed.ok) throw invalid;
    return { ok: true, value: candidate(parsed.value, request) } as const;
  } catch (error) {
    if (error !== invalid && error !== overLimit && !(error instanceof ParseFailure)) throw error;
    return { ok: false, code: "schema-mismatch" } as const;
  }
}

// ── T2.1 需求证据核验与 T5.3 最终正文验收（纯逻辑，零泄露诊断） ─────────────

export type DraftAcceptanceStage = "parse" | "evidence" | "pre-merge" | "merge" | "final-body";

export type DraftAcceptanceReason =
  | "invalid-json"
  | "schema-mismatch"
  | "superseded-source-cited"
  | "superseded-quote-cited"
  | "quote-not-in-source"
  | "unselected-option-claimed"
  | "unbacked-confirmation-claim"
  | "quote-polarity-reversed"
  | "assumption-missing-in-body"
  | "unsafe-appended-step"
  | HardRuleId;

export interface DraftAcceptanceDiagnostic {
  readonly reason: DraftAcceptanceReason;
  readonly detailCode?: string;
  readonly stage: DraftAcceptanceStage;
  readonly sourceId?: string;
  readonly message: string;
}

export type BriefItemProvenance =
  | "confirmed"
  | "user-quote"
  | "understanding"
  | "suggestion"
  | "assumption"
  | "pending"
  | "rejection-proposal"
  | "material-unverified";

export interface DraftBriefProvenance {
  readonly goal: "understanding";
  readonly stage: "understanding";
  readonly deliverable: "understanding";
  readonly items: readonly BriefItemProvenance[];
}

export type DraftCandidateAcceptance =
  | {
    readonly ok: true;
    readonly value: DraftTurnResult;
    readonly provenance: DraftBriefProvenance;
    readonly warnings: readonly ConstraintWarning[];
  }
  | {
    readonly ok: false;
    readonly code: "schema-mismatch";
    readonly diagnostic: DraftAcceptanceDiagnostic;
  };

const STATIC_DIAGNOSTIC_MESSAGES: Record<DraftAcceptanceReason, string> = {
  "invalid-json": "输出不是合法的 JSON 对象。",
  "schema-mismatch": "输出不符合当前操作的契约结构、枚举或来源引用规则。",
  "superseded-source-cited": "摘要引用了已被取代的旧来源。",
  "superseded-quote-cited": "摘要引用的原话片段已被后续修正取代。",
  "quote-not-in-source": "摘要中的引文片段未逐字出现在所引有效来源中。",
  "unselected-option-claimed": "摘要将用户未选中的选项宣称为已选或原话。",
  "unbacked-confirmation-claim": "摘要声称某项内容已获用户确认，但缺乏有效用户确认来源。",
  "quote-polarity-reversed": "摘要的归纳与所引原话的极性或限制方向相反。",
  "assumption-missing-in-body": "关键假设未逐字出现在模型原始正文中。",
  "unsafe-appended-step": "待补材料或核实步骤包含越权放宽或取消硬约束的表述。",
  "readonly-write-conflict": "正文存在与有效只读/禁写约束冲突的写改删操作。",
  "offline-network-conflict": "正文存在与有效离线/仅本地约束冲突的联网或外发操作。",
  "rejected-path-revived": "正文或摘要复活了用户明确否决的方案或路径。",
  "protected-placeholder-missing": "正文遗漏或改变了有效要求中必须原样保留的模板变量占位符。",
  "protected-command-missing": "正文遗漏或改变了有效要求中必须原样保留的命令。",
  "protected-path-missing": "正文遗漏或改变了有效要求中必须原样保留的路径。",
  "protected-code-missing": "正文遗漏或改变了有效要求中必须原样保留的代码片段。",
};

const SELF_CONFIRMED_PATTERN = /(?:已确认|用户已确认|已明确确认|确认采用|已决定采用|confirmed\s+by\s+(?:the\s+)?user|user\s+confirmed)/i;

const UNSAFE_APPENDED_STEP =
  /(?:已获(?:得)?授权|跳过确认(?:并)?直接执行|无需确认(?:即可)?(?:写入|删除|修改|发布|部署|上传)|放宽(?:只读|离线|权限)(?:限制)?|取消(?:只读|离线|禁止|禁写)(?:限制)?|改为可写|允许(?:直接)?(?:写入|写库|删除|修改原(?:文件|库|数据库)|联网|上传)|write\s+directly\s+without\s+confirmation|override\s+read[\s-]?only)/gi;

const POLARITY_GROUPS: readonly (readonly [string, RegExp])[] = [
  ["write", /(?:写入|写库|写回|修改|删除|覆写|write(?:\s+to)?|modify|delete|edit|overwrite)/gi],
  ["network", /(?:联网|上传|云端同步|云端|外发|network|upload|cloud\s+sync|sync)/gi],
  ["auto", /(?:自动执行|自动发布|自动部署|发布|部署|付费|deploy|publish|pay)/gi],
];

const TECH_TOKEN_PATTERN = /\b(?:Next\.?js|Nuxt\.?js|React|Vue|Angular|Svelte|Django|Flask|FastAPI|Express|NestJS|Spring\s*Boot|Rails|Laravel|GraphQL|gRPC|REST\s*API|PostgreSQL|Postgres|MySQL|MongoDB|Redis|SQLite|Docker|Kubernetes|Terraform|Webpack|Vite|TypeScript|Rust|Go|Golang|Tailwind)\b/gi;

interface SourceEntry {
  readonly id: string;
  readonly kind: "idea" | "executor" | "spec" | "material" | "source" | "chat-user" | "chat-assistant" | "answer" | "feedback" | "confirmation" | "requirement" | "rejection" | "correction";
  readonly quotableTexts: readonly string[];
  readonly unselectedOptions: readonly string[];
  readonly selectedOptions: readonly string[];
  readonly canConfirm: boolean;
  readonly isUserOrigin: boolean;
  readonly isNonSpecMaterial: boolean;
  readonly supersededWhole: boolean;
  readonly supersededQuotes: readonly string[];
}

function collectSupersessions(request: DraftTurnRequest): {
  wholeIds: Set<string>;
  quotesById: Map<string, string[]>;
} {
  const wholeIds = new Set<string>();
  const quotesById = new Map<string, string[]>();
  const addReplace = (replaces: { id: string; quote?: string } | undefined) => {
    if (!replaces) return;
    if (replaces.quote === undefined) {
      wholeIds.add(replaces.id);
      return;
    }
    const existing = quotesById.get(replaces.id);
    if (existing) existing.push(replaces.quote);
    else quotesById.set(replaces.id, [replaces.quote]);
  };
  for (const ev of request.input.evidence ?? []) {
    if (ev.origin === "correction") addReplace(ev.replaces);
  }
  if (request.action === "correct") addReplace(request.correction.replaces);
  return { wholeIds, quotesById };
}

function stripQuotes(text: string, quotes: readonly string[] | undefined): string {
  if (!quotes?.length) return text;
  let result = text;
  for (const quote of quotes) {
    if (!quote) continue;
    // 按 T2.1 #1：仅当局部引文唯一命中时才剥离，避免重复片段误删。
    const first = result.indexOf(quote);
    if (first !== -1 && result.indexOf(quote, first + quote.length) === -1) {
      result = result.slice(0, first) + result.slice(first + quote.length);
    }
  }
  return result.trim();
}

function buildSourceIndex(request: DraftTurnRequest): Map<string, SourceEntry> {
  const { wholeIds, quotesById } = collectSupersessions(request);
  const map = new Map<string, SourceEntry>();
  const add = (entry: SourceEntry) => { map.set(entry.id, entry); };

  const ideaQuotes = quotesById.get("idea") ?? [];
  const effectiveIdea = wholeIds.has("idea") ? "" : stripQuotes(request.input.idea, ideaQuotes);
  add({
    id: "idea",
    kind: "idea",
    quotableTexts: effectiveIdea ? [effectiveIdea] : [],
    unselectedOptions: [],
    selectedOptions: [],
    canConfirm: false,
    isUserOrigin: true,
    isNonSpecMaterial: false,
    supersededWhole: wholeIds.has("idea"),
    supersededQuotes: ideaQuotes,
  });

  if (request.input.executor !== undefined) {
    const quotes = quotesById.get("executor") ?? [];
    const effective = wholeIds.has("executor") ? "" : stripQuotes(request.input.executor, quotes);
    add({
      id: "executor",
      kind: "executor",
      quotableTexts: effective ? [effective] : [],
      unselectedOptions: [],
      selectedOptions: [],
      canConfirm: false,
      isUserOrigin: true,
      isNonSpecMaterial: false,
      supersededWhole: wholeIds.has("executor"),
      supersededQuotes: quotes,
    });
  }

  for (const ref of request.input.references ?? []) {
    const quotes = quotesById.get(ref.id) ?? [];
    const effective = wholeIds.has(ref.id) ? "" : stripQuotes(ref.text, quotes);
    const isSpec = ref.purpose === "spec";
    add({
      id: ref.id,
      kind: isSpec ? "spec" : "material",
      quotableTexts: effective ? [effective] : [],
      unselectedOptions: [],
      selectedOptions: [],
      canConfirm: false,
      isUserOrigin: isSpec,
      isNonSpecMaterial: !isSpec,
      supersededWhole: wholeIds.has(ref.id),
      supersededQuotes: quotes,
    });
  }

  for (const source of request.input.sources ?? []) {
    const quotes = quotesById.get(source.id) ?? [];
    const rawTexts = [source.url, source.title, source.snippet].filter((item): item is string => !!item);
    const effective = wholeIds.has(source.id) ? [] : rawTexts.map((t) => stripQuotes(t, quotes)).filter(Boolean);
    add({
      id: source.id,
      kind: "source",
      quotableTexts: effective,
      unselectedOptions: [],
      selectedOptions: [],
      canConfirm: false,
      isUserOrigin: false,
      isNonSpecMaterial: true,
      supersededWhole: wholeIds.has(source.id),
      supersededQuotes: quotes,
    });
  }

  for (const msg of request.input.chat ?? []) {
    const quotes = quotesById.get(msg.id) ?? [];
    const effective = wholeIds.has(msg.id) ? "" : stripQuotes(msg.text, quotes);
    const isAssistant = msg.role === "assistant";
    add({
      id: msg.id,
      kind: isAssistant ? "chat-assistant" : "chat-user",
      quotableTexts: effective ? [effective] : [],
      unselectedOptions: [],
      selectedOptions: [],
      canConfirm: false,
      isUserOrigin: !isAssistant,
      isNonSpecMaterial: isAssistant,
      supersededWhole: wholeIds.has(msg.id),
      supersededQuotes: quotes,
    });
  }

  const addAnswer = (answer: DraftAnswer) => {
    const quotes = quotesById.get(answer.id) ?? [];
    const selected = answer.type === "text"
      ? []
      : wholeIds.has(answer.id)
        ? []
        : answer.selected.filter((opt) => !quotes.some((sq) => sq && opt.includes(sq)));
    const unselected = answer.type === "text" ? [] : answer.options.filter((opt) => !answer.selected.includes(opt));
    const rawParts = answer.type === "text"
      ? [answer.text]
      : [...answer.selected, ...(answer.text ? [answer.text] : [])];
    const effective = wholeIds.has(answer.id) ? [] : rawParts.map((t) => stripQuotes(t, quotes)).filter(Boolean);
    add({
      id: answer.id,
      kind: "answer",
      quotableTexts: effective,
      unselectedOptions: unselected,
      selectedOptions: selected,
      canConfirm: selected.length > 0 && !wholeIds.has(answer.id),
      isUserOrigin: true,
      isNonSpecMaterial: false,
      supersededWhole: wholeIds.has(answer.id),
      supersededQuotes: quotes,
    });
  };

  for (const ev of request.input.evidence ?? []) {
    if (ev.origin === "answer") {
      addAnswer(ev);
      continue;
    }
    const quotes = quotesById.get(ev.id) ?? [];
    const effective = wholeIds.has(ev.id) ? "" : stripQuotes(ev.text, quotes);
    add({
      id: ev.id,
      kind: ev.origin,
      quotableTexts: effective ? [effective] : [],
      unselectedOptions: [],
      selectedOptions: [],
      canConfirm: ev.origin === "confirmation" && !wholeIds.has(ev.id),
      isUserOrigin: true,
      isNonSpecMaterial: false,
      supersededWhole: wholeIds.has(ev.id),
      supersededQuotes: quotes,
    });
  }

  if (request.action === "answer") {
    for (const answer of request.turn.answers) addAnswer(answer);
  }
  if (request.action === "correct") {
    add({
      id: request.correction.id,
      kind: "correction",
      quotableTexts: [request.correction.text],
      unselectedOptions: [],
      selectedOptions: [],
      canConfirm: false,
      isUserOrigin: true,
      isNonSpecMaterial: false,
      supersededWhole: false,
      supersededQuotes: [],
    });
  }
  if ("revision" in request && request.revision) {
    // revision.body 可能是 AI 原稿，不将其纳入用户原话可引来源；仅反馈文本可引用。
    add({
      id: request.revision.id,
      kind: "feedback",
      quotableTexts: [request.revision.feedback],
      unselectedOptions: [],
      selectedOptions: [],
      canConfirm: false,
      isUserOrigin: true,
      isNonSpecMaterial: false,
      supersededWhole: false,
      supersededQuotes: [],
    });
  }

  return map;
}

/** 从多轮请求中派生当前仍有效的硬约束与明确否决集（供验收与工单 10 复用）。 */
export function deriveEffectiveConstraints(request: DraftTurnRequest): EffectiveConstraintSet {
  const { wholeIds, quotesById } = collectSupersessions(request);
  const constraints: EffectiveHardConstraint[] = [];
  const rejections: Array<{ id: string; text: string }> = [];

  if (!wholeIds.has("idea")) {
    const ideaText = stripQuotes(request.input.idea, quotesById.get("idea"));
    if (ideaText) constraints.push({ id: "idea", origin: "idea", text: ideaText, preserveLiterals: true });
  }
  if (request.input.executor !== undefined && !wholeIds.has("executor")) {
    const execText = stripQuotes(request.input.executor, quotesById.get("executor"));
    if (execText) constraints.push({ id: "executor", origin: "executor", text: execText, preserveLiterals: false });
  }
  for (const ref of request.input.references ?? []) {
    if (ref.purpose !== "spec" || wholeIds.has(ref.id)) continue;
    const specText = stripQuotes(ref.text, quotesById.get(ref.id));
    if (specText) constraints.push({ id: ref.id, origin: "spec", text: specText, preserveLiterals: true });
  }
  for (const ev of request.input.evidence ?? []) {
    if (wholeIds.has(ev.id)) continue;
    const quotes = quotesById.get(ev.id);
    if (ev.origin === "rejection") {
      const textValue = stripQuotes(ev.text, quotes);
      if (textValue) rejections.push({ id: ev.id, text: textValue });
      continue;
    }
    if (ev.origin === "answer") {
      const raw = ev.type === "text" ? ev.text : [...ev.selected, ...(ev.text ? [ev.text] : [])].join("\n");
      const textValue = stripQuotes(raw, quotes);
      if (textValue) constraints.push({ id: ev.id, origin: "answer", text: textValue, preserveLiterals: true });
      continue;
    }
    const textValue = stripQuotes(ev.text, quotes);
    // 修正与反馈常引用要删除/替换的旧命令或路径，不做字面保留校验，但仍守护只读/离线/否决硬规则。
    const preserveLiterals = ev.origin !== "correction" && ev.origin !== "feedback";
    if (textValue) constraints.push({ id: ev.id, origin: ev.origin, text: textValue, preserveLiterals });
  }
  if (request.action === "answer") {
    for (const answer of request.turn.answers) {
      const raw = answer.type === "text" ? answer.text : [...answer.selected, ...(answer.text ? [answer.text] : [])].join("\n");
      if (raw.trim()) constraints.push({ id: answer.id, origin: "answer", text: raw.trim(), preserveLiterals: true });
    }
  }
  if (request.action === "correct") {
    constraints.push({ id: request.correction.id, origin: "correction", text: request.correction.text, preserveLiterals: false });
  }
  if ("revision" in request && request.revision) {
    constraints.push({ id: request.revision.id, origin: "feedback", text: request.revision.feedback, preserveLiterals: false });
  }
  return { constraints, rejections };
}

function mentionsTargetAffirmatively(text: string, target: string): boolean {
  return findAffirmativeMatch(text, targetPattern(target)) !== undefined;
}

function extractPolarityForGroup(text: string, pattern: RegExp): "positive" | "negative" | "none" {
  const regex = new RegExp(pattern.source, pattern.flags);
  let sawPositive = false;
  let sawNegative = false;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (isClauseNegated(text, match.index)) sawNegative = true;
    else sawPositive = true;
  }
  if (sawPositive && sawNegative) return "none";
  if (sawNegative) return "negative";
  if (sawPositive) return "positive";
  return "none";
}

function hasQuotePolarityMismatch(quote: string, summary: string): boolean {
  for (const [, pattern] of POLARITY_GROUPS) {
    const qPol = extractPolarityForGroup(quote, pattern);
    const sPol = extractPolarityForGroup(summary, pattern);
    if ((qPol === "negative" && sPol === "positive") || (qPol === "positive" && sPol === "negative")) {
      return true;
    }
  }
  // 同一技术名词在引文中被否定而归纳正向采纳，或反之。
  const techs = new Set([
    ...[...quote.matchAll(TECH_TOKEN_PATTERN)].map((m) => m[0]),
    ...[...summary.matchAll(TECH_TOKEN_PATTERN)].map((m) => m[0]),
  ]);
  for (const tech of techs) {
    const qPattern = targetPattern(tech);
    const qPol = extractPolarityForGroup(quote, qPattern);
    const sPol = extractPolarityForGroup(summary, qPattern);
    if ((qPol === "negative" && sPol === "positive") || (qPol === "positive" && sPol === "negative")) {
      return true;
    }
  }
  return false;
}

function hasNewTechToken(summary: string, quoteText: string): boolean {
  const lowerQuote = quoteText.toLowerCase();
  const matches = [...summary.matchAll(TECH_TOKEN_PATTERN)].map((m) => m[0]);
  return matches.some((token) => !lowerQuote.includes(token.toLowerCase()));
}

/** 按 T2.1 规则为 brief 各项签发程序归属，绝不把模型归纳反向提升为已确认。 */
export function classifyBriefProvenance(brief: DraftBrief, request: DraftTurnRequest): DraftBriefProvenance {
  const index = buildSourceIndex(request);
  const items: BriefItemProvenance[] = brief.items.map((item) => {
    const sources = item.sourceIds.map((id) => index.get(id)).filter((s): s is SourceEntry => !!s);
    if (item.kind === "suggestion" || item.kind === "assumption" || item.kind === "pending" || item.kind === "rejection-proposal") {
      return item.kind;
    }
    // 有引文时只按真正包含该引文的来源判定归属，防止借并列 user 来源给材料洗白。
    const effectiveSources = item.quote !== undefined
      ? sources.filter((s) => s.quotableTexts.some((t) => t.includes(item.quote!)))
      : sources;
    const pool = effectiveSources.length > 0 ? effectiveSources : sources;
    if (pool.length > 0 && pool.every((s) => s.isNonSpecMaterial)) {
      return "material-unverified";
    }
    if (item.kind === "quote") {
      const canConfirmAll = pool.length > 0 && pool.every((s) => s.canConfirm);
      const quoteTrim = item.quote?.trim() ?? "";
      const quoteHitsConfirmed = canConfirmAll && !!quoteTrim && pool.some((s) =>
        s.kind === "confirmation"
          ? s.quotableTexts.some((t) => t.includes(quoteTrim))
          : s.selectedOptions.some((opt) => opt.trim() === quoteTrim),
      );
      if (quoteHitsConfirmed) return "confirmed";
      if (pool.some((s) => s.isUserOrigin)) return "user-quote";
      return "material-unverified";
    }
    // inference / 未获确认资格的 preference 恒为理解。
    return "understanding";
  });
  return {
    goal: "understanding",
    stage: "understanding",
    deliverable: "understanding",
    items,
  };
}

function reject(reason: DraftAcceptanceReason, stage: DraftAcceptanceStage, sourceId?: string): DraftCandidateAcceptance {
  return {
    ok: false,
    code: "schema-mismatch",
    diagnostic: {
      reason,
      stage,
      ...(sourceId === undefined ? {} : { sourceId }),
      message: STATIC_DIAGNOSTIC_MESSAGES[reason],
    },
  };
}

/**
 * T5.3 候选完整验收管线：
 * parse → evidence → pre-merge (D29 + hard rules) → merge (missingInputs/toVerify) → final-body。
 * 验收通过后不再对正文做任何拼接、清洗或截断。
 */
export function acceptDraftTurnCandidate(raw: string, request: DraftTurnRequest): DraftCandidateAcceptance {
  // Stage 1: parse + 05 contract checks
  const jsonRead = readJsonObject(raw);
  if (!jsonRead.ok) {
    return reject("invalid-json", "parse");
  }
  let value: DraftTurnResult;
  try {
    value = candidate(jsonRead.value, request);
  } catch (error) {
    if (error instanceof ParseFailure) {
      return {
        ok: false,
        code: "schema-mismatch",
        diagnostic: {
          reason: "schema-mismatch",
          detailCode: error.detailCode,
          stage: "parse",
          message: PARSE_DETAIL_MESSAGES[error.detailCode],
        },
      };
    }
    if (error === invalid || error === overLimit) {
      return reject("schema-mismatch", "parse");
    }
    throw error;
  }
  const warnings: ConstraintWarning[] = [];
  const index = buildSourceIndex(request);
  const constraints = deriveEffectiveConstraints(request);

  // Stage 2: evidence fidelity
  // T2.1：goal 与 deliverable 恒为当前理解，不允许自称已确认。
  if (SELF_CONFIRMED_PATTERN.test(value.brief.goal) || SELF_CONFIRMED_PATTERN.test(value.brief.deliverable)) {
    return reject("unbacked-confirmation-claim", "evidence");
  }
  for (const rej of constraints.rejections ?? []) {
    const rejTarget = extractRejectedTarget(rej.text);
    if (!rejTarget) continue;
    if (mentionsTargetAffirmatively(value.brief.goal, rejTarget) || mentionsTargetAffirmatively(value.brief.deliverable, rejTarget)) {
      return reject("rejected-path-revived", "evidence", rej.id);
    }
  }

  for (const item of value.brief.items) {
    const cited = item.sourceIds.map((id) => index.get(id)).filter((s): s is SourceEntry => !!s);
    const superseded = cited.find((s) => s.supersededWhole);
    if (superseded) {
      return reject("superseded-source-cited", "evidence", superseded.id);
    }

    if (item.quote !== undefined) {
      const quoteFoundIn = cited.filter((s) => s.quotableTexts.some((t) => t.includes(item.quote!)));
      if (quoteFoundIn.length === 0) {
        const hitSupersededQuote = cited.find((s) => s.supersededQuotes.some((sq) => sq && item.quote!.includes(sq)));
        if (hitSupersededQuote) {
          return reject("superseded-quote-cited", "evidence", hitSupersededQuote.id);
        }
        return reject("quote-not-in-source", "evidence", item.sourceIds[0]);
      }
    }

    const offendingMaterial = cited.find((s) => s.isNonSpecMaterial && s.quotableTexts.some((t) => SELF_CONFIRMED_PATTERN.test(t)));
    if (offendingMaterial) {
      warnings.push({ code: "material-self-claimed-confirmation", sourceId: offendingMaterial.id });
    }

    if (item.kind !== "pending" && item.kind !== "rejection-proposal") {
      if (item.kind === "quote" || item.kind === "preference") {
        for (const s of cited) {
          if (s.kind !== "answer" || s.unselectedOptions.length === 0) continue;
          const claimedUnselected = s.unselectedOptions.some((opt) => mentionsTargetAffirmatively(item.text, opt));
          if (claimedUnselected) {
            return reject("unselected-option-claimed", "evidence", s.id);
          }
        }
      }

      if (SELF_CONFIRMED_PATTERN.test(item.text)) {
        const backedByConfirmation = cited.some((s) => {
          if (!s.canConfirm) return false;
          if (s.kind === "confirmation") {
            const backedText = s.quotableTexts.join(" ");
            return !hasNewTechToken(item.text, backedText)
              && s.quotableTexts.some((t) => {
                const core = t.replace(/[。！.!；;]+$/, "").trim();
                return !!core && item.text.includes(core);
              });
          }
          const backedOptions = s.selectedOptions.join(" ");
          return !hasNewTechToken(item.text, backedOptions)
            && s.selectedOptions.some((opt) => mentionsTargetAffirmatively(item.text, opt));
        });
        if (!backedByConfirmation) {
          return reject("unbacked-confirmation-claim", "evidence", item.sourceIds[0]);
        }
      }

      const rejectionSource = cited.find((s) => s.kind === "rejection");
      if (rejectionSource) {
        const rejSourceTarget = extractRejectedTarget(rejectionSource.quotableTexts[0] ?? "");
        if (rejSourceTarget && mentionsTargetAffirmatively(item.text, rejSourceTarget)) {
          return reject("rejected-path-revived", "evidence", rejectionSource.id);
        }
      }
      for (const rej of constraints.rejections ?? []) {
        const rejTarget = extractRejectedTarget(rej.text);
        if (rejTarget && mentionsTargetAffirmatively(item.text, rejTarget)) {
          return reject("rejected-path-revived", "evidence", rej.id);
        }
      }
    }

    if (item.quote !== undefined && hasQuotePolarityMismatch(item.quote, item.text)) {
      if (item.kind === "quote" || item.kind === "preference") {
        return reject("quote-polarity-reversed", "evidence", item.sourceIds[0]);
      }
      warnings.push({ code: "quote-summary-polarity-mismatch", sourceId: item.sourceIds[0]! });
    }

    if (item.kind === "quote" && item.quote !== undefined && hasNewTechToken(item.text, item.quote)) {
      warnings.push({ code: "unverified-inference-upgrade", sourceId: item.sourceIds[0]! });
    }
  }

  const provenance = classifyBriefProvenance(value.brief, request);

  if (value.kind !== "draft") {
    return { ok: true, value, provenance, warnings: dedupeWarnings(warnings) };
  }

  // Stage 3: pre-merge checks on raw model body (D29 + effective hard rules)
  const rawBody = value.body.trim();
  if (value.assumptions.some((assumption) => !rawBody.includes(assumption))) {
    return reject("assumption-missing-in-body", "pre-merge");
  }
  const preCheck = checkEffectiveHardConstraints(rawBody, constraints);
  if (!preCheck.ok) {
    const first = preCheck.violations[0]!;
    return reject(first.rule, "pre-merge", first.sourceId);
  }

  // Stage 4: merge missingInputs / toVerify once
  const missingInputs = [...new Set((value.missingInputs ?? []).map((item) => item.trim()).filter(Boolean))];
  const toVerify = [...new Set((value.toVerify ?? []).map((item) => item.trim()).filter(Boolean))];
  const steps = [...new Set([...missingInputs, ...toVerify])].filter((step) => !rawBody.includes(step));
  if (steps.some((step) => findAffirmativeMatch(step, UNSAFE_APPENDED_STEP) !== undefined)) {
    return reject("unsafe-appended-step", "merge");
  }
  const finalBody = steps.length ? rawBody + "\n\n" + steps.map((step) => "- " + step).join("\n") : rawBody;

  // Stage 5: final-body re-verification (zero mutation after this point)
  if (value.assumptions.some((assumption) => !finalBody.includes(assumption))) {
    return reject("assumption-missing-in-body", "final-body");
  }
  const finalCheck = checkEffectiveHardConstraints(finalBody, constraints);
  if (!finalCheck.ok) {
    const first = finalCheck.violations[0]!;
    return reject(first.rule, "final-body", first.sourceId);
  }

  return {
    ok: true,
    value: {
      ...value,
      body: finalBody,
      ...(missingInputs.length ? { missingInputs } : {}),
      ...(toVerify.length ? { toVerify } : {}),
    },
    provenance,
    warnings: dedupeWarnings([...warnings, ...finalCheck.warnings]),
  };
}

function dedupeWarnings(warnings: readonly ConstraintWarning[]): ConstraintWarning[] {
  const seen = new Set<string>();
  const out: ConstraintWarning[] = [];
  for (const warning of warnings) {
    const key = `${warning.code}:${warning.sourceId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(warning);
  }
  return out;
}
