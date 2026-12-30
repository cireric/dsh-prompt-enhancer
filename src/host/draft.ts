import type { PromptDraftQuestion, PromptDraftRequest, PromptDraftResult } from "../types.ts";
import { MAX_REQUEST_BODY_BYTES } from "../backup-transfer.ts";
import { DRAFT_LIMITS as limits, draftJsonBytes } from "../draft-limits.ts";
import { DRAFT_FEEDBACK_MAX_LENGTH, type DraftAnswer, type DraftBrief, type DraftEvidence,
  type DraftTurnInput, type DraftTurnQuestion, type DraftTurnRequest, type DraftTurnResult, type DraftTarget,
  type DraftCheckRequest, type DraftRefineRequest } from "../types.ts";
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
    return {
      kind: "draft",
      body: missingSteps.length ? body + "\n\n" + missingSteps.map((step) => "- " + step).join("\n") : body,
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
function bounded(value: unknown, max: number) {
  const content = text(value);
  if (content.length > max) throw overLimit;
  return content;
}
function fields(value: unknown, keys: string) {
  const allowed = keys.split(" ");
  if (!isRecord(value) || Object.keys(value).some(key => !allowed.includes(key))) throw invalid;
  return value;
}
function text(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) throw invalid;
  return value;
}
function oneOf<const T extends string>(value: unknown, ...values: T[]): T {
  const match = values.find(item => value === item);
  if (!match) throw invalid;
  return match;
}
function list(value: unknown, min = 0, max = Infinity): unknown[] {
  if (!Array.isArray(value) || value.length < min || value.length > max) throw invalid;
  return value;
}
function distinct(values: string[]) {
  if (new Set(values.map(value => value.trim())).size !== values.length) throw invalid;
  return values;
}
function identifier(value: unknown) {
  const id = text(value);
  if (id.trim() !== id) throw invalid;
  return id;
}
function register(ids: Set<string>, value: unknown) {
  const id = identifier(value);
  if (ids.has(id) || fixedSources.has(id)) throw invalid;
  if (ids.size - 1 - Number(ids.has("executor")) >= limits.evidence) throw overLimit;
  ids.add(id);
  return id;
}
function readBrief(value: unknown, ids: Set<string>): DraftBrief {
  const b = fields(value, "goal stage deliverable items");
  if (draftJsonBytes(b) > limits.briefBytes) throw overLimit;
  return {
    goal: text(b.goal), stage: oneOf(b.stage, "explore", "decide", "plan", "execute"), deliverable: text(b.deliverable),
    items: list(b.items).map(entry => {
      const item = fields(entry, "text kind sourceIds quote");
      const kind = oneOf(item.kind, "quote", "preference", "inference", "suggestion", "assumption", "pending", "rejection-proposal");
      const sourceIds = distinct(list(item.sourceIds, 1).map(identifier));
      if (sourceIds.some(id => !ids.has(id))) throw invalid;
      return { kind, text: text(item.text), sourceIds,
        ...(kind === "quote" || item.quote !== undefined ? { quote: text(item.quote) } : {}) };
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
  return distinct(list(value, 2, 4).map(text));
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
  const selected = distinct(list(a.selected, 0, type === "single" ? 1 : choices.length).map(text));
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
  const q = fields(value, "type question impact options recommendation");
  const type = oneOf(q.type, "single", "multiple", "text");
  const common = { question: text(q.question), impact: text(q.impact) };
  if (type === "text") {
    if (q.options !== undefined || q.recommendation !== undefined) throw invalid;
    return { ...common, type };
  }
  const choices = options(q.options);
  if (q.recommendation === undefined) return { ...common, type, options: choices };
  const rec = fields(q.recommendation, "option reason");
  const option = text(rec.option);
  if (!choices.includes(option)) throw invalid;
  return { ...common, type, options: choices, recommendation: { option, reason: text(rec.reason) } };
}
function candidate(value: unknown, request: DraftTurnRequest): DraftTurnResult {
  if (!isRecord(value)) throw invalid;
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
  const brief = readBrief(value.brief, ids);
  const kind = oneOf(value.kind, "draft", "clarify", "reviewed");
  if (kind === "draft") {
    if (action === "correct" || action === "explore") throw invalid;
    fields(value, "kind brief body assumptions missingInputs toVerify");
    return { kind, brief, body: text(value.body), assumptions: list(value.assumptions).map(text),
      ...(value.missingInputs === undefined ? {} : { missingInputs: list(value.missingInputs).map(text) }),
      ...(value.toVerify === undefined ? {} : { toVerify: list(value.toVerify).map(text) }) };
  }
  if (mode !== "smart") throw invalid;
  if (kind === "reviewed") {
    if (action === "start" || action === "revise") throw invalid;
    fields(value, "kind brief reason");
    return { kind, brief, reason: text(value.reason) };
  }
  fields(value, "kind brief questions");
  const questions = list(value.questions, 1, 2).map(readTurnQuestion);
  const signature = (q: { question: string; type: string; options?: string[] }) =>
    JSON.stringify([q.question.trim(), q.type, q.options ?? null]);
  const answered = new Set(answers.map(signature));
  for (const e of input.evidence ?? []) if (e.origin === "answer") answered.add(signature(e));
  distinct(questions.map(q => q.question.trim()));
  if (questions.some(q => answered.has(signature(q)))) throw invalid;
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
    if (error !== invalid && error !== overLimit) throw error;
    return { ok: false, code: "schema-mismatch" } as const;
  }
}
