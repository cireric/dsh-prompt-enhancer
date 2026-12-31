import type {
  DraftAnswer, DraftBrief, DraftCheckRequest, DraftCorrection, DraftEvidence, DraftRefineRequest,
  DraftTarget, DraftTurnInput, DraftTurnQuestion, DraftTurnRequest, DraftTurnResult,
  PromptCheckFinding, PromptCheckResult, PromptDraftContext, PromptDraftQuestion, PromptDraftRequest,
  PromptDraftResult, PromptDraftSearchResult, PromptDraftSource,
} from "../../types.ts";
import { DRAFT_FEEDBACK_MAX_LENGTH } from "../../types.ts";
import { MAX_REQUEST_BODY_BYTES } from "../../backup-transfer.ts";
import {
  checkEffectiveHardConstraints,
  type ConstraintCheckResult,
  type EffectiveConstraintSet,
  type EffectiveHardConstraint,
} from "../../draft-constraints.ts";
import { DRAFT_LIMITS, draftJsonBytes, draftPageFits } from "../../draft-limits.ts";

export interface DraftSession {
  readonly composer: string;
  readonly idea: string;
  readonly executor?: string;
  readonly references?: string;
  readonly query?: string;
  readonly search?: PromptDraftSearchResult;
  readonly questions: readonly PromptDraftQuestion[];
  readonly answers: readonly string[];
  readonly step: "idea" | "questions" | "result";
  readonly body: string;
  readonly understanding?: string;
  readonly assumptions: readonly string[];
  readonly missingInputs?: readonly string[];
  readonly toVerify?: readonly string[];
  /** One identity per successfully generated result, retained through manual edits. */
  readonly generatedFrom?: PromptDraftContext;
  readonly feedback: string;
  readonly checked?: { readonly snapshot: DraftHandoff; readonly report: PromptCheckResult };
}

interface DraftHandoff {
  readonly body: string;
  readonly generatedFrom: PromptDraftContext;
}

export type DraftEdit =
  | { type: "field"; field: "idea" | "executor" | "references" | "query" | "body" | "feedback"; value: string }
  | { type: "fillExample"; value: string }
  | { type: "answer"; index: number; value: string }
  | { type: "searched"; search: PromptDraftSearchResult }
  | { type: "checked"; snapshot: DraftHandoff; report: PromptCheckResult }
  | { type: "useSuggestion"; finding: PromptCheckFinding }
  | { type: "editInputs" | "editIdea" | "returnResult" };

export function createDraftSession(composer: string): DraftSession {
  return { composer, idea: composer.trim() ? composer : "", questions: [], answers: [], body: "", assumptions: [], feedback: "", step: "idea" };
}

export function canFillDraftExample({ step, idea }: DraftSession): boolean {
  return step === "idea" && !idea.trim();
}

export function editDraftSession(session: DraftSession, edit: DraftEdit): DraftSession {
  switch (edit.type) {
    case "field": {
      const { field, value } = edit;
      if (field === "idea" || field === "executor") return { ...session, [field]: value, questions: [], answers: [] };
      if (field === "query") return { ...session, query: value, search: undefined };
      return { ...session, [field]: value };
    }
    case "fillExample": return canFillDraftExample(session)
      ? editDraftSession(session, { type: "field", field: "idea", value: edit.value })
      : session;
    case "answer": return { ...session, answers: session.answers.map((answer, index) => index === edit.index ? edit.value : answer) };
    case "searched": return { ...session, search: edit.search };
    case "checked": return { ...session, checked: { snapshot: edit.snapshot, report: edit.report } };
    case "useSuggestion": {
      const feedback = draftSuggestionFeedback(session, edit.finding);
      return feedback === undefined ? session : { ...session, feedback, step: "result" };
    }
    case "editInputs": return { ...session, step: session.questions.length ? "questions" : "idea" };
    case "editIdea": return { ...session, step: "idea" };
    case "returnResult": return session.generatedFrom ? { ...session, step: "result" } : session;
  }
}

export type DraftGeneration = "generate" | "skip" | "revise";

export function prepareDraftGeneration(session: DraftSession, action: DraftGeneration): PromptDraftRequest | undefined {
  const { step, generatedFrom, body, feedback, idea, executor, references, search, questions, answers } = session;
  if (action === "revise") {
    if (step !== "result" || !generatedFrom || !body.trim() || !feedback.trim() || feedback.length > DRAFT_FEEDBACK_MAX_LENGTH) return;
    return { ...generatedFrom, revision: { body, feedback: feedback.trim() } };
  }
  if (!idea.trim() || step === "result" || (action === "skip" && step !== "questions")) return;
  if (step === "questions" && action === "generate" && !answers.some((answer) => answer.trim())) return;
  return {
    idea,
    ...(executor?.trim() ? { executor: executor.trim() } : {}),
    ...(references?.trim() ? { references: references.trim() } : {}),
    ...(search?.status === "found" && search.sources.length ? { sources: search.sources } : {}),
    // The host distinguishes absent answers (may clarify) from present empty answers (skipped).
    ...(step === "questions" ? {
      answers: questions.map(({ question }, index) => ({ question, answer: action === "skip" ? "" : answers[index]?.trim() ?? "" })),
    } : {}),
  };
}

/** Returns a replacement session only on success; an aborted request cannot deliver a replacement. */
export async function generateDraft(
  session: DraftSession,
  request: PromptDraftRequest,
  signal: AbortSignal,
  send: (request: PromptDraftRequest, signal: AbortSignal) => Promise<PromptDraftResult>,
): Promise<DraftSession | undefined> {
  if (signal.aborted) return;
  const result = await send(request, signal);
  if (signal.aborted) return;
  const { revision, ...generatedFrom } = request;
  if (result.kind === "clarify") {
    if (revision || generatedFrom.answers !== undefined) throw new Error("Unexpected second draft clarification");
    return { ...session, step: "questions", questions: result.questions, answers: result.questions.map(() => "") };
  }
  if (revision) generatedFrom.feedbackHistory = [...(generatedFrom.feedbackHistory ?? []), revision.feedback];
  const { body, understanding, assumptions, missingInputs, toVerify } = result;
  return {
    ...session, step: "result", body, understanding, assumptions, missingInputs, toVerify, generatedFrom, feedback: "",
    ...(!revision && generatedFrom.answers === undefined ? { questions: [], answers: [] } : {}),
  };
}

/** Check and enhancement both take the currently edited body, not the original model output. */
export function prepareDraftHandoff(session: DraftSession): DraftHandoff | undefined {
  const { body, generatedFrom } = session;
  return session.step === "result" && generatedFrom && body.trim() ? { body, generatedFrom } : undefined;
}

export function draftCheckIsStale(session: DraftSession): boolean {
  const snapshot = session.checked?.snapshot;
  return snapshot !== undefined && (session.body !== snapshot.body || session.generatedFrom !== snapshot.generatedFrom);
}

export function draftSuggestionFeedback(session: DraftSession, finding: PromptCheckFinding): string | undefined {
  if (!session.checked?.report.findings.includes(finding) || draftCheckIsStale(session)) return;
  const { suggestion } = finding;
  const previous = session.feedback.trim();
  const feedback = previous ? `${previous}\n\n${suggestion}` : suggestion;
  return feedback.length <= DRAFT_FEEDBACK_MAX_LENGTH ? feedback : undefined;
}

// ── 多轮纯起草会话（S3–S5 / T2 / T4 / T5.2） ────────────────────────────────

export interface DraftScope {
  readonly instanceId: string;
  readonly chatId: string;
  readonly entryGeneration: number;
}

export interface DraftCommitGuard {
  readonly instanceId: string;
  readonly chatId: string;
  readonly entryGeneration: number;
  readonly sessionId: string;
  readonly revision: number;
  readonly authVersion: number;
  readonly requestId: string;
}

export type ShownDraftQuestion = DraftTurnQuestion & { readonly id: string };

export interface DraftAnswerDraft {
  readonly selected: readonly string[];
  readonly text: string;
}

export interface DraftReferenceRecord {
  readonly id: string;
  readonly purpose: "background" | "fact" | "style" | "spec";
  readonly text: string;
}

export interface DraftSourceRecord extends PromptDraftSource {
  readonly id: string;
}

export interface DraftChatFragment {
  readonly id: string;
  readonly role: "user" | "assistant";
  readonly text: string;
}

export type EvidenceStatus = "active" | "superseded" | "needs-review" | "undone" | "revoked";

export interface EvidenceRecord {
  readonly id: string;
  readonly origin: "answer" | "feedback" | "confirmation" | "requirement" | "rejection" | "correction";
  readonly status: EvidenceStatus;
  readonly text: string;
  readonly effectiveText?: string;
  readonly question?: string;
  readonly answerType?: "text" | "single" | "multiple";
  readonly options?: readonly string[];
  readonly selected?: readonly string[];
  readonly replaces?: DraftCorrection["replaces"];
  readonly dependsOn?: readonly string[];
  readonly hard?: boolean;
  readonly tightenedRestriction?: boolean;
  readonly round?: number;
  readonly turnId?: string;
  readonly reviseGroupId?: string;
  readonly exploreGroupId?: string;
  readonly derivedFromSourceIds?: readonly string[];
  readonly supersededBy?: string;
  readonly reviewReason?: string;
}

export interface DraftReviewItem {
  readonly sourceId: string;
  readonly reason: string;
  readonly quote?: string;
}

export interface DraftConflict {
  readonly kind: "readonly-write-conflict" | "offline-sync-conflict";
  readonly sourceId: string;
  readonly match: string;
}

export interface DraftReviewFlag {
  readonly kind: "hard-requirement-deleted";
  readonly sourceId: string;
  readonly text: string;
}

export interface DraftConflictReport {
  readonly hardConflicts: readonly DraftConflict[];
  readonly reviewNeeded: readonly DraftReviewFlag[];
}

export interface ManualChoiceReplacement {
  readonly sourceId: string;
  readonly oldValue: string;
  readonly newValue: string;
  readonly correctionId: string;
}

export interface DraftResultRecord {
  readonly generationId: string;
  readonly modelBody: string;
  readonly basis: DraftBrief;
  readonly brief: DraftBrief;
  readonly assumptions: readonly string[];
  readonly missingInputs: readonly string[];
  readonly toVerify: readonly string[];
  readonly requirementsRevision: number;
  readonly taintedSourceIds: readonly string[];
  readonly generatedTarget?: DraftTarget;
  readonly reauthorizedFor?: { readonly body: string; readonly target: DraftTarget; readonly authVersion: number };
  readonly basisValid: boolean;
}

export interface DraftUndoSnapshot {
  readonly previousResult: DraftResultRecord;
  readonly previousBody: string;
  readonly feedbackId: string;
  readonly feedbackText: string;
  readonly exclusiveEvidenceIds: readonly string[];
  readonly taintedSourceIds: readonly string[];
  readonly previousBrief: DraftBrief | undefined;
  readonly previousBriefSourceIds: readonly string[];
}

export type DraftWorkspaceStep = "idea" | "questions" | "checkpoint" | "stopped" | "result";

export type DraftTurnIntent =
  | { readonly action: "start"; readonly mode: "smart" | "direct" }
  | { readonly action: "answer"; readonly mode: "smart" | "direct" }
  | { readonly action: "correct"; readonly mode: "smart"; readonly correction: { readonly replaces: DraftCorrection["replaces"]; readonly text: string } }
  | { readonly action: "explore"; readonly mode: "smart" }
  | { readonly action: "revise"; readonly mode: "smart" | "direct" }
  | { readonly action: "regenerate"; readonly mode: "direct" };

export interface DraftAuthorization {
  readonly target?: DraftTarget;
  readonly chatAuthorizedTarget?: DraftTarget;
  readonly chatSnapshotId?: string;
  readonly chatFragments: readonly DraftChatFragment[];
  readonly revokedSourceIds: readonly string[];
  readonly revokedSnapshotIds: readonly string[];
  readonly version: number;
}

export interface DraftInFlight {
  readonly guard: DraftCommitGuard;
  readonly intent: DraftTurnIntent;
  readonly request: DraftTurnRequest;
  readonly hasRevocableOrDerived: boolean;
  readonly preStep: DraftWorkspaceStep;
  readonly manualReplacements?: readonly ManualChoiceReplacement[];
}

export interface DraftFailureRecord {
  readonly code: string;
  readonly message?: string;
  readonly intent: DraftTurnIntent;
  readonly request: DraftTurnRequest;
  readonly guard: DraftCommitGuard;
  readonly failedAtRevision: number;
  readonly hasRevocableOrDerived: boolean;
  readonly preStep: DraftWorkspaceStep;
}

export interface DraftPendingRevision {
  readonly id: string;
  readonly body: string;
  readonly feedback: string;
  readonly groupId: string;
  readonly evidenceIds: readonly string[];
  readonly manualReplacements?: readonly ManualChoiceReplacement[];
}

export interface DraftComposerSnapshot {
  readonly chatId: string;
  readonly entryGeneration: number;
  readonly draft: string;
  readonly draftRev: number | undefined;
  readonly occurrencesCount: number;
  readonly hasClaim: boolean;
}

export interface DraftWorkspaceSession {
  readonly scope: DraftScope;
  readonly sessionId: string;
  readonly composerBaseline: string;
  readonly composerBaselineSnapshot?: DraftComposerSnapshot;
  readonly idea: string;
  readonly effectiveIdea: string;
  readonly executor: string;
  readonly references: readonly DraftReferenceRecord[];
  readonly sources: readonly DraftSourceRecord[];
  readonly query: string;
  readonly search?: PromptDraftSearchResult;
  readonly auth: DraftAuthorization;
  readonly step: DraftWorkspaceStep;
  readonly roundCount: number;
  readonly committedTurnIds: readonly string[];
  readonly questions: readonly ShownDraftQuestion[];
  readonly questionsSourceIds: readonly string[];
  readonly answerDrafts: Readonly<Record<string, DraftAnswerDraft>>;
  readonly currentTurnId?: string;
  readonly lastCommittedTurnId?: string;
  readonly checkpoint?: { readonly stagedQuestions: readonly ShownDraftQuestion[]; readonly afterRound: number };
  readonly stopped?: { readonly origin: "answer" | "correct" | "explore"; readonly reason: string; readonly turnId?: string };
  readonly stoppedSourceIds: readonly string[];
  readonly exploreGroup?: { readonly id: string; readonly roundCount: number; readonly evidenceIds: readonly string[] };
  readonly reviseGroup?: { readonly id: string; readonly roundCount: number; readonly evidenceIds: readonly string[] };
  readonly pendingRevision?: DraftPendingRevision;
  readonly evidence: readonly EvidenceRecord[];
  readonly brief?: DraftBrief;
  readonly briefSourceIds: readonly string[];
  readonly briefTainted: boolean;
  readonly reviewItems: readonly DraftReviewItem[];
  readonly result?: DraftResultRecord;
  readonly body: string;
  readonly feedback: string;
  readonly undo?: DraftUndoSnapshot;
  readonly pendingOverwrite?: { readonly candidate: DraftResultRecord; readonly from: "explore" | "regenerate" | "answer" };
  readonly pendingUndoConfirm?: boolean;
  readonly viewingOldDraft: boolean;
  readonly viewingOldDraftFrom?: DraftWorkspaceStep;
  readonly checked?: {
    readonly generationId: string;
    readonly body: string;
    readonly basisValid: boolean;
    readonly report: PromptCheckResult;
    readonly taintedSourceIds: readonly string[];
  };
  readonly inFlight?: DraftInFlight;
  readonly lastFailure?: DraftFailureRecord;
  readonly revision: number;
  readonly requirementsRevision: number;
  readonly nextSeq: number;
}

export type DraftWorkspaceEdit =
  | { readonly type: "idea"; readonly value: string }
  | { readonly type: "executor"; readonly value: string }
  | { readonly type: "fillExample"; readonly value: string }
  | { readonly type: "references"; readonly references: readonly DraftReferenceRecord[] }
  | { readonly type: "query"; readonly value: string }
  | { readonly type: "searched"; readonly search: PromptDraftSearchResult }
  | { readonly type: "toggleOption"; readonly questionId: string; readonly option: string }
  | { readonly type: "answerText"; readonly questionId: string; readonly text: string }
  | { readonly type: "continueCheckpoint" }
  | { readonly type: "body"; readonly value: string }
  | { readonly type: "feedback"; readonly value: string }
  | { readonly type: "addEvidence"; readonly entry: Omit<EvidenceRecord, "id" | "status"> & { readonly id?: string; readonly status?: EvidenceStatus } }
  | { readonly type: "tightenRestriction"; readonly text: string };

export type DraftPrepareError =
  | { readonly ok: false; readonly code: "invalid-input" | "input-limit" | "not-configured" | "target-stale" | "reauth-required" | "busy" | "quote-not-found" | "hard-conflict" | "no-retry" };

export type DraftTurnPreparation =
  | { readonly ok: true; readonly session: DraftWorkspaceSession; readonly request: DraftTurnRequest; readonly guard: DraftCommitGuard; readonly hasRevocableOrDerived: boolean }
  | DraftPrepareError;

export type DraftCommitResult =
  | { readonly ok: true; readonly session: DraftWorkspaceSession }
  | { readonly ok: false; readonly code: "stale-guard" | "duplicate-turn" | "schema-mismatch" };

const isBlank = (value: string | undefined): boolean => !value || !value.trim();

function nextId(session: DraftWorkspaceSession, prefix: string): [string, number] {
  const seq = session.nextSeq + 1;
  return [`${prefix}${seq}`, seq];
}

function makeGuard(session: DraftWorkspaceSession, requestId: string, revision = session.revision): DraftCommitGuard {
  return {
    instanceId: session.scope.instanceId,
    chatId: session.scope.chatId,
    entryGeneration: session.scope.entryGeneration,
    sessionId: session.sessionId,
    revision,
    authVersion: session.auth.version,
    requestId,
  };
}

function guardsMatch(session: DraftWorkspaceSession, guard: DraftCommitGuard): boolean {
  const current = session.inFlight?.guard;
  return !!current
    && current.requestId === guard.requestId
    && current.instanceId === session.scope.instanceId
    && current.chatId === session.scope.chatId
    && current.entryGeneration === session.scope.entryGeneration
    && current.sessionId === session.sessionId
    && current.revision === session.revision
    && current.authVersion === session.auth.version
    && guard.instanceId === session.scope.instanceId
    && guard.chatId === session.scope.chatId
    && guard.entryGeneration === session.scope.entryGeneration
    && guard.sessionId === session.sessionId
    && guard.revision === session.revision
    && guard.authVersion === session.auth.version;
}

function assignQuestions(questions: readonly DraftTurnQuestion[], startSeq: number): { shown: ShownDraftQuestion[]; drafts: Record<string, DraftAnswerDraft>; nextSeq: number } {
  let seq = startSeq;
  const shown: ShownDraftQuestion[] = [];
  const drafts: Record<string, DraftAnswerDraft> = {};
  for (const q of questions) {
    seq += 1;
    const id = `q${seq}`;
    shown.push({ ...q, id });
    drafts[id] = { selected: [], text: "" };
  }
  return { shown, drafts, nextSeq: seq };
}

function answerLength(answer: DraftAnswer): number {
  const textLen = answer.text?.length ?? 0;
  return answer.type === "text" ? textLen : answer.selected.reduce((sum, opt) => sum + opt.length, textLen);
}

function collectDraftAnswers(session: DraftWorkspaceSession): { ok: true; answers: DraftAnswer[] } | { ok: false; code: "invalid-input" | "input-limit" } {
  const answers: DraftAnswer[] = [];
  for (const q of session.questions) {
    const draft = session.answerDrafts[q.id];
    if (!draft) continue;
    const trimmedText = draft.text.trim();
    if (q.type === "text") {
      if (!trimmedText) continue;
      const ans: DraftAnswer = { id: q.id, question: q.question, type: "text", text: trimmedText };
      if (answerLength(ans) > DRAFT_LIMITS.answer) return { ok: false, code: "input-limit" };
      answers.push(ans);
      continue;
    }
    const validSelected = draft.selected.filter((opt) => q.options.includes(opt));
    if (validSelected.length === 0 && !trimmedText) continue;
    if (q.type === "single" && validSelected.length > 1) return { ok: false, code: "invalid-input" };
    const ans: DraftAnswer = {
      id: q.id,
      question: q.question,
      type: q.type,
      options: [...q.options],
      selected: validSelected,
      ...(trimmedText ? { text: trimmedText } : {}),
    };
    if (answerLength(ans) > DRAFT_LIMITS.answer) return { ok: false, code: "input-limit" };
    answers.push(ans);
  }
  return { ok: true, answers };
}

function evidenceToWire(record: EvidenceRecord): DraftEvidence | undefined {
  if (record.status !== "active") return undefined;
  if (record.origin === "answer") {
    if (!record.question || !record.answerType) return undefined;
    if (record.answerType === "text") {
      return { id: record.id, origin: "answer", question: record.question, type: "text", text: record.text };
    }
    if (!record.options) return undefined;
    return {
      id: record.id,
      origin: "answer",
      question: record.question,
      type: record.answerType,
      options: [...record.options],
      selected: [...(record.selected ?? [])],
      ...(record.text ? { text: record.text } : {}),
    };
  }
  if (record.origin === "correction") {
    return {
      id: record.id,
      origin: "correction",
      text: record.effectiveText ?? record.text,
      ...(record.replaces ? { replaces: record.replaces } : {}),
    };
  }
  return {
    id: record.id,
    origin: record.origin,
    text: record.effectiveText ?? record.text,
  };
}

function answerToEvidence(answer: DraftAnswer, extra: Partial<EvidenceRecord> = {}): EvidenceRecord {
  if (answer.type === "text") {
    return {
      id: answer.id,
      origin: "answer",
      status: "active",
      question: answer.question,
      answerType: "text",
      text: answer.text,
      ...extra,
    };
  }
  return {
    id: answer.id,
    origin: "answer",
    status: "active",
    question: answer.question,
    answerType: answer.type,
    options: [...answer.options],
    selected: [...answer.selected],
    text: answer.text ?? "",
    ...extra,
  };
}

function projectBriefForIds(brief: DraftBrief | undefined, allowedIds: ReadonlySet<string>): DraftBrief | undefined {
  if (!brief) return undefined;
  const items = brief.items.filter((item) => item.sourceIds.length > 0 && item.sourceIds.every((id) => allowedIds.has(id)));
  const projected: DraftBrief = {
    goal: brief.goal,
    stage: brief.stage,
    deliverable: brief.deliverable,
    items,
  };
  return draftJsonBytes(projected) <= DRAFT_LIMITS.briefBytes ? projected : undefined;
}

function collectBriefSourceIds(brief: DraftBrief): string[] {
  const ids = new Set<string>();
  for (const item of brief.items) {
    for (const id of item.sourceIds) ids.add(id);
  }
  return [...ids];
}

function isResultAllowedForAction(action: DraftTurnRequest["action"], mode: DraftTurnRequest["mode"], kind: DraftTurnResult["kind"]): boolean {
  if (kind === "draft") return action !== "correct" && action !== "explore";
  if (mode !== "smart") return false;
  if (kind === "reviewed") return action !== "start" && action !== "revise";
  return true;
}

function bumpRevision(session: DraftWorkspaceSession): number {
  return session.revision + 1;
}

export function createDraftWorkspace(
  scope: DraftScope,
  composerBaseline: string,
  options: {
    readonly sessionId?: string;
    readonly target?: DraftTarget;
    readonly composerSnapshot?: DraftComposerSnapshot;
  } = {},
): DraftWorkspaceSession {
  const idea = composerBaseline.trim() ? composerBaseline : "";
  return {
    scope: { ...scope },
    sessionId: options.sessionId ?? `${scope.instanceId}:${scope.chatId}:${scope.entryGeneration}`,
    composerBaseline,
    ...(options.composerSnapshot ? { composerBaselineSnapshot: { ...options.composerSnapshot } } : {}),
    idea,
    effectiveIdea: idea,
    executor: "",
    references: [],
    sources: [],
    query: "",
    auth: {
      ...(options.target ? { target: { ...options.target } } : {}),
      chatFragments: [],
      revokedSourceIds: [],
      revokedSnapshotIds: [],
      version: 0,
    },
    step: "idea",
    roundCount: 0,
    committedTurnIds: [],
    questions: [],
    questionsSourceIds: [],
    stoppedSourceIds: [],
    answerDrafts: {},
    evidence: [],
    briefSourceIds: [],
    briefTainted: false,
    reviewItems: [],
    body: "",
    feedback: "",
    viewingOldDraft: false,
    revision: 0,
    requirementsRevision: 0,
    nextSeq: 0,
  };
}

export function canFillWorkspaceExample(session: DraftWorkspaceSession): boolean {
  return session.step === "idea" && isBlank(session.idea);
}

export function editDraftWorkspace(session: DraftWorkspaceSession, edit: DraftWorkspaceEdit): DraftWorkspaceSession {
  const rev = bumpRevision(session);
  switch (edit.type) {
    case "idea":
      return { ...session, idea: edit.value, effectiveIdea: edit.value, revision: rev };
    case "executor":
      return { ...session, executor: edit.value, revision: rev };
    case "fillExample":
      if (!canFillWorkspaceExample(session)) return session;
      return { ...session, idea: edit.value, effectiveIdea: edit.value, revision: rev };
    case "references":
      return { ...session, references: [...edit.references], revision: rev };
    case "query":
      return { ...session, query: edit.value, search: undefined, sources: [], revision: rev };
    case "searched": {
      if (edit.search.status !== "found") {
        return { ...session, search: edit.search, sources: [], revision: rev };
      }
      let seq = session.nextSeq;
      const sources: DraftSourceRecord[] = edit.search.sources.slice(0, DRAFT_LIMITS.sources).map((src) => {
        seq += 1;
        return {
          id: `s${seq}`,
          url: src.url,
          ...(src.title !== undefined ? { title: src.title } : {}),
          ...(src.snippet !== undefined ? { snippet: src.snippet } : {}),
        };
      });
      return { ...session, search: edit.search, sources, nextSeq: seq, revision: rev };
    }
    case "toggleOption": {
      const q = session.questions.find((item) => item.id === edit.questionId);
      if (!q || q.type === "text" || !q.options.includes(edit.option)) return session;
      const current = session.answerDrafts[q.id] ?? { selected: [], text: "" };
      const exists = current.selected.includes(edit.option);
      const selected = q.type === "single"
        ? (exists ? [] : [edit.option])
        : (exists ? current.selected.filter((opt) => opt !== edit.option) : [...current.selected, edit.option]);
      return {
        ...session,
        answerDrafts: { ...session.answerDrafts, [q.id]: { ...current, selected } },
        revision: rev,
      };
    }
    case "answerText": {
      const q = session.questions.find((item) => item.id === edit.questionId);
      if (!q) return session;
      const current = session.answerDrafts[q.id] ?? { selected: [], text: "" };
      return {
        ...session,
        answerDrafts: { ...session.answerDrafts, [q.id]: { ...current, text: edit.text } },
        revision: rev,
      };
    }
    case "continueCheckpoint": {
      if (session.step !== "checkpoint" || !session.checkpoint) return session;
      const assigned = assignQuestions(session.checkpoint.stagedQuestions, session.nextSeq);
      const [turnId, nextSeq] = nextId({ ...session, nextSeq: assigned.nextSeq }, "t");
      return {
        ...session,
        step: "questions",
        questions: assigned.shown,
        answerDrafts: assigned.drafts,
        currentTurnId: turnId,
        checkpoint: undefined,
        revision: rev,
        nextSeq,
      };
    }
    case "body":
      if (session.viewingOldDraft) return session;
      return { ...session, body: edit.value, revision: rev };
    case "feedback":
      return { ...session, feedback: edit.value, revision: rev };
    case "addEvidence": {
      const [autoId, nextSeq] = nextId(session, "e");
      const record: EvidenceRecord = {
        ...edit.entry,
        id: edit.entry.id ?? autoId,
        status: edit.entry.status ?? "active",
      };
      return {
        ...session,
        evidence: [...session.evidence, record],
        requirementsRevision: session.requirementsRevision + 1,
        revision: rev,
        nextSeq: edit.entry.id ? session.nextSeq : nextSeq,
      };
    }
    case "tightenRestriction": {
      if (isBlank(edit.text)) return session;
      const [id, nextSeq] = nextId(session, "r");
      const record: EvidenceRecord = {
        id,
        origin: "requirement",
        status: "active",
        text: edit.text.trim(),
        hard: true,
        tightenedRestriction: true,
      };
      return {
        ...session,
        evidence: [...session.evidence, record],
        requirementsRevision: session.requirementsRevision + 1,
        revision: rev,
        nextSeq,
      };
    }
  }
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let pos = 0;
  while ((pos = haystack.indexOf(needle, pos)) !== -1) {
    count += 1;
    pos += needle.length;
  }
  return count;
}

function isHardConstraint(record: EvidenceRecord): boolean {
  return record.hard === true
    || record.tightenedRestriction === true
    || record.origin === "requirement"
    || record.origin === "confirmation";
}

function isClauseNegated(text: string, index: number): boolean {
  const before = text.slice(Math.max(0, index - 16), index);
  const clause = before.split(/[。！？；;\n,，、]/).pop() ?? "";
  // Explicit multi-char negation cues, or bare 不/无 only when not inside compounds like 不符合/不同/无论/无视.
  return /(禁止|不得|不要|不可|不能|切勿|严禁|避免|不允许|无需|无须)/.test(clause)
    || /(?:^|[^一-龥])[不无](?![符合同论视妨断管错仅止])/.test(clause)
    || /[不无](?:进行|执行|开启|自动|直接|擅自|允许|需要|再|去|会|将|能|可|得|要)(?:[^，,。！？；;\n]{0,4})$/.test(clause);
}

function scanAffirmative(text: string, pattern: RegExp): string | undefined {
  const regex = new RegExp(pattern.source, "g");
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (!isClauseNegated(text, match.index)) return match[0];
  }
  return undefined;
}

export function inspectDraftConflicts(session: DraftWorkspaceSession, text = session.body): DraftConflictReport {
  const hardConflicts: DraftConflict[] = [];
  const reviewNeeded: DraftReviewFlag[] = [];
  const normalized = text.trim();

  for (const ev of session.evidence) {
    if (ev.status !== "active" || !isHardConstraint(ev)) continue;
    const ruleText = (ev.effectiveText ?? ev.text).trim();
    const corePhrase = ruleText.replace(/[。！.!；;]+$/, "");
    if (corePhrase && !normalized.includes(corePhrase)) {
      reviewNeeded.push({ kind: "hard-requirement-deleted", sourceId: ev.id, text: ruleText });
    }
    if (/(只读|禁止写入|不得写入|不可写入|不可修改|禁止修改)/.test(ruleText)) {
      const hit = scanAffirmative(normalized, /(写入|写库|删除|修改|覆写|落盘)/);
      if (hit) hardConflicts.push({ kind: "readonly-write-conflict", sourceId: ev.id, match: hit });
    }
    if (/(离线|仅本地|禁止联网|禁止云端|不联网)/.test(ruleText)) {
      const hit = scanAffirmative(normalized, /(云端同步|实时同步|上传到云|上传|联网|外发)/);
      if (hit) hardConflicts.push({ kind: "offline-sync-conflict", sourceId: ev.id, match: hit });
    }
  }
  return { hardConflicts, reviewNeeded };
}

function extractReplacementBetweenAnchors(modelBody: string, body: string, oldValue: string): string | undefined {
  const idx = modelBody.indexOf(oldValue);
  if (idx === -1) return undefined;
  const prefix = modelBody.slice(Math.max(0, idx - 3), idx);
  const suffix = modelBody.slice(idx + oldValue.length, idx + oldValue.length + 3);
  if (!prefix && !suffix) return undefined;
  const pIdx = prefix ? body.indexOf(prefix) : 0;
  if (pIdx === -1) return undefined;
  const start = pIdx + prefix.length;
  const sIdx = suffix ? body.indexOf(suffix, start) : body.length;
  if (sIdx === -1) return undefined;
  const candidate = body.slice(start, sIdx).trim();
  if (!candidate || candidate === oldValue || candidate.length > 64) return undefined;
  return candidate;
}

function detectManualChoiceReplacements(
  session: DraftWorkspaceSession,
  alloc: (prefix: string) => string,
): ManualChoiceReplacement[] {
  if (!session.result || session.body === session.result.modelBody) return [];
  const { modelBody } = session.result;
  const replacements: ManualChoiceReplacement[] = [];

  for (const ev of session.evidence) {
    if (ev.status !== "active" || isHardConstraint(ev) || ev.origin === "rejection") continue;
    const candidates = ev.origin === "answer" && ev.answerType !== "text" && ev.selected?.length
      ? ev.selected
      : ev.origin === "correction" && (ev.effectiveText ?? ev.text).length <= 32
        ? [ev.effectiveText ?? ev.text]
        : [];
    for (const oldVal of candidates) {
      if (!oldVal || countOccurrences(modelBody, oldVal) !== 1 || session.body.includes(oldVal)) continue;
      let newVal = ev.options?.find((opt) => opt !== oldVal && session.body.includes(opt));
      if (!newVal) newVal = extractReplacementBetweenAnchors(modelBody, session.body, oldVal);
      if (newVal) {
        replacements.push({ sourceId: ev.id, oldValue: oldVal, newValue: newVal, correctionId: alloc("mc") });
      }
    }
  }
  return replacements;
}

function sourceTextById(session: DraftWorkspaceSession, id: string): string | undefined {
  if (id === "idea") return session.effectiveIdea;
  if (id === "executor") return session.executor || undefined;
  const ev = session.evidence.find((item) => item.id === id && item.status === "active");
  if (ev) {
    if (ev.origin === "answer" && ev.selected?.length) {
      return [...ev.selected, ev.effectiveText ?? ev.text].filter(Boolean).join(" / ");
    }
    return ev.effectiveText ?? ev.text;
  }
  const ref = session.references.find((item) => item.id === id);
  if (ref) return ref.text;
  const src = session.sources.find((item) => item.id === id);
  if (src) return [src.title, src.snippet, src.url].filter(Boolean).join(" ");
  const chat = session.auth.chatFragments.find((item) => item.id === id);
  if (chat) return chat.text;
  return undefined;
}

function applyCorrectionUpdate(
  session: DraftWorkspaceSession,
  correction: DraftCorrection,
  newBrief: DraftBrief,
): {
  evidence: EvidenceRecord[];
  effectiveIdea: string;
  reviewItems: DraftReviewItem[];
} {
  const targetId = correction.replaces.id;
  const quote = correction.replaces.quote;
  const pendingReferenced = new Set<string>();
  for (const item of newBrief.items) {
    if (item.kind === "pending") {
      for (const sid of item.sourceIds) pendingReferenced.add(sid);
    }
  }

  let effectiveIdea = session.effectiveIdea;
  const reviewItems = [...session.reviewItems];
  let ambiguous = false;

  if (targetId === "idea" && quote !== undefined) {
    const occ = countOccurrences(effectiveIdea, quote);
    if (occ === 1) {
      effectiveIdea = effectiveIdea.replace(quote, correction.text);
    } else if (occ >= 2) {
      ambiguous = true;
      reviewItems.push({ sourceId: "idea", reason: "ambiguous-quote", quote });
    }
  } else if (targetId === "idea" && quote === undefined) {
    effectiveIdea = correction.text;
  }

  const evidence: EvidenceRecord[] = session.evidence.map((ev) => {
    if (ev.id === targetId && ev.status === "active") {
      if (quote === undefined) {
        return { ...ev, status: "superseded", supersededBy: correction.id };
      }
      if (ev.origin === "answer" && ev.selected?.includes(quote)) {
        const remaining = ev.selected.filter((opt) => opt !== quote);
        const rawText = ev.effectiveText ?? ev.text;
        const textOcc = countOccurrences(rawText, quote);
        if (textOcc >= 2) {
          ambiguous = true;
          reviewItems.push({ sourceId: ev.id, reason: "ambiguous-quote", quote });
          return { ...ev, status: "needs-review", reviewReason: "ambiguous-quote" };
        }
        const nextText = textOcc === 1 ? rawText.replace(quote, correction.text) : rawText;
        if (remaining.length === 0 && !nextText.trim()) {
          return { ...ev, status: "superseded", supersededBy: correction.id };
        }
        return { ...ev, selected: remaining, ...(textOcc === 1 ? { effectiveText: nextText } : {}) };
      }
      const sourceText = ev.effectiveText ?? ev.text;
      const occ = countOccurrences(sourceText, quote);
      if (occ === 1) {
        return { ...ev, effectiveText: sourceText.replace(quote, correction.text) };
      }
      if (occ >= 2) {
        ambiguous = true;
        reviewItems.push({ sourceId: ev.id, reason: "ambiguous-quote", quote });
        return { ...ev, status: "needs-review", reviewReason: "ambiguous-quote" };
      }
      return ev;
    }
    if (ev.status === "active" && ev.origin !== "rejection" && !ev.tightenedRestriction) {
      const dependent = ev.dependsOn?.includes(targetId) || pendingReferenced.has(ev.id);
      if (dependent) {
        return { ...ev, status: "needs-review", reviewReason: `depends-on:${targetId}` };
      }
    }
    return ev;
  });

  if (!ambiguous) {
    evidence.push({
      id: correction.id,
      origin: "correction",
      status: "active",
      text: correction.text,
      replaces: correction.replaces,
    });
  } else {
    evidence.push({
      id: correction.id,
      origin: "correction",
      status: "needs-review",
      text: correction.text,
      replaces: correction.replaces,
      reviewReason: "ambiguous-quote",
    });
  }

  return { evidence, effectiveIdea, reviewItems };
}

export function viewOldDraft(session: DraftWorkspaceSession): DraftWorkspaceSession {
  if (!session.result || session.viewingOldDraft) return session;
  return {
    ...session,
    viewingOldDraft: true,
    viewingOldDraftFrom: session.step,
    step: "result",
    revision: bumpRevision(session),
  };
}

export function exitOldDraft(session: DraftWorkspaceSession): DraftWorkspaceSession {
  if (!session.viewingOldDraft) return session;
  return {
    ...session,
    step: session.viewingOldDraftFrom ?? "result",
    viewingOldDraft: false,
    viewingOldDraftFrom: undefined,
    revision: bumpRevision(session),
  };
}

function targetsEqual(a: DraftTarget | undefined, b: DraftTarget | undefined): boolean {
  return !!a && !!b
    && a.provider === b.provider
    && a.model === b.model
    && a.bindingVersion === b.bindingVersion;
}

export function adoptOldDraft(session: DraftWorkspaceSession): { ok: true; session: DraftWorkspaceSession } | { ok: false; code: "hard-conflict" | "no-draft" | "reauth-required" } {
  if (!session.result) return { ok: false, code: "no-draft" };
  if (needsBodyReauthorization(session, session.result.modelBody)) return { ok: false, code: "reauth-required" };
  const report = inspectDraftConflicts(session, session.result.modelBody);
  if (report.hardConflicts.length > 0) return { ok: false, code: "hard-conflict" };
  return {
    ok: true,
    session: {
      ...session,
      step: "result",
      body: session.result.modelBody,
      viewingOldDraft: false,
      viewingOldDraftFrom: undefined,
      revision: bumpRevision(session),
    },
  };
}

function hasUnreauthorizedTaint(session: DraftWorkspaceSession, target: DraftTarget, body: string): boolean {
  const result = session.result;
  if (!result || result.taintedSourceIds.length === 0) return false;
  const revoked = new Set(session.auth.revokedSourceIds);
  const hitRevoked = result.taintedSourceIds.some((id) => revoked.has(id));
  const receiverChanged = !!result.generatedTarget && !targetsEqual(result.generatedTarget, target);
  if (!hitRevoked && !receiverChanged) return false;
  const reauth = result.reauthorizedFor;
  return !reauth
    || reauth.body !== body
    || reauth.authVersion !== session.auth.version
    || reauth.target.provider !== target.provider
    || reauth.target.model !== target.model
    || reauth.target.bindingVersion !== target.bindingVersion;
}

export function needsBodyReauthorization(session: DraftWorkspaceSession, body = session.body): boolean {
  const result = session.result;
  if (!result || result.taintedSourceIds.length === 0) return false;
  if (session.auth.target) return hasUnreauthorizedTaint(session, session.auth.target, body);
  return result.taintedSourceIds.some((id) => session.auth.revokedSourceIds.includes(id));
}

function hasRevocableOrDerivedContent(session: DraftWorkspaceSession): boolean {
  return session.auth.chatFragments.length > 0
    || session.briefTainted
    || session.questionsSourceIds.length > 0
    || session.stoppedSourceIds.length > 0
    || (session.result?.taintedSourceIds.length ?? 0) > 0
    || !!session.result?.reauthorizedFor
    || (session.pendingOverwrite?.candidate.taintedSourceIds.length ?? 0) > 0
    || session.evidence.some((ev) => ev.status === "active" && (ev.derivedFromSourceIds?.length ?? 0) > 0);
}

function collectRequestTaint(request: DraftTurnRequest, prior: DraftResultRecord | undefined): string[] {
  const ids = new Set<string>(prior?.taintedSourceIds ?? []);
  for (const frag of request.input.chat ?? []) ids.add(frag.id);
  return [...ids];
}

function buildResultRecord(
  generationId: string,
  result: Extract<DraftTurnResult, { kind: "draft" }>,
  requirementsRevision: number,
  taintedSourceIds: readonly string[],
  generatedTarget?: DraftTarget,
): DraftResultRecord {
  return {
    generationId,
    modelBody: result.body,
    basis: result.brief,
    brief: result.brief,
    assumptions: [...result.assumptions],
    missingInputs: [...(result.missingInputs ?? [])],
    toVerify: [...(result.toVerify ?? [])],
    requirementsRevision,
    taintedSourceIds: [...taintedSourceIds],
    ...(generatedTarget ? { generatedTarget: { ...generatedTarget } } : {}),
    basisValid: true,
  };
}

export function prepareDraftTurn(session: DraftWorkspaceSession, intent: DraftTurnIntent): DraftTurnPreparation {
  if (session.inFlight) return { ok: false, code: "busy" };
  if (session.pendingOverwrite) return { ok: false, code: "busy" };
  const target = session.auth.target;
  if (!target) return { ok: false, code: "not-configured" };
  if (isBlank(session.effectiveIdea)) return { ok: false, code: "invalid-input" };
  if (session.auth.chatFragments.length > 0 && session.auth.chatAuthorizedTarget && !targetsEqual(session.auth.chatAuthorizedTarget, target)) {
    return { ok: false, code: "reauth-required" };
  }
  if ((intent.action === "revise" || intent.action === "explore" || intent.action === "regenerate")
    && hasUnreauthorizedTaint(session, target, session.body)) {
    return { ok: false, code: "reauth-required" };
  }

  let seq = session.nextSeq;
  const alloc = (prefix: string): string => {
    seq += 1;
    return `${prefix}${seq}`;
  };

  const allowedIds = new Set<string>(["idea"]);
  const input: DraftTurnInput = { idea: session.effectiveIdea };
  const trimmedExecutor = session.executor.trim();
  if (trimmedExecutor) {
    if (trimmedExecutor.length > DRAFT_LIMITS.executor) return { ok: false, code: "input-limit" };
    input.executor = trimmedExecutor;
    allowedIds.add("executor");
  }

  let dynamicCount = 0;
  if (session.references.length > 0) {
    let refTotal = 0;
    for (const ref of session.references) {
      refTotal += ref.text.length;
      if (refTotal > DRAFT_LIMITS.references) return { ok: false, code: "input-limit" };
      allowedIds.add(ref.id);
      dynamicCount += 1;
    }
    input.references = session.references.map((r) => ({ id: r.id, purpose: r.purpose, text: r.text }));
  }

  if (session.auth.chatFragments.length > 0) {
    for (const frag of session.auth.chatFragments) {
      if (frag.text.length > DRAFT_LIMITS.fragment) return { ok: false, code: "input-limit" };
      allowedIds.add(frag.id);
      dynamicCount += 1;
    }
    input.chat = session.auth.chatFragments.map((c) => ({ id: c.id, role: c.role, text: c.text }));
  }

  if (session.sources.length > 0) {
    if (session.sources.length > DRAFT_LIMITS.sources) return { ok: false, code: "input-limit" };
    for (const src of session.sources) {
      allowedIds.add(src.id);
      dynamicCount += 1;
    }
    input.sources = session.sources.map((s) => ({
      id: s.id,
      url: s.url,
      ...(s.title !== undefined ? { title: s.title } : {}),
      ...(s.snippet !== undefined ? { snippet: s.snippet } : {}),
    }));
  }

  const manualReplacements = session.pendingRevision?.manualReplacements
    ? [...session.pendingRevision.manualReplacements]
    : intent.action === "revise"
      ? detectManualChoiceReplacements(session, alloc)
      : [];
  const replacedIds = new Set(manualReplacements.map((r) => r.sourceId));

  const evidenceWire: DraftEvidence[] = [];
  for (const record of session.evidence) {
    if (replacedIds.has(record.id)) continue;
    const wire = evidenceToWire(record);
    if (!wire) continue;
    evidenceWire.push(wire);
    allowedIds.add(wire.id);
    dynamicCount += 1;
  }
  for (const rep of manualReplacements) {
    evidenceWire.push({ id: rep.correctionId, origin: "correction", text: rep.newValue, replaces: { id: rep.sourceId, quote: rep.oldValue } });
    allowedIds.add(rep.correctionId);
    dynamicCount += 1;
  }
  if (evidenceWire.length > 0) input.evidence = evidenceWire;

  if (dynamicCount > DRAFT_LIMITS.evidence) return { ok: false, code: "input-limit" };

  let request: DraftTurnRequest;
  let nextTurnId = session.currentTurnId;

  if (intent.action === "start") {
    const brief = !session.briefTainted ? projectBriefForIds(session.brief, allowedIds) : undefined;
    if (brief) input.brief = brief;
    request = { action: "start", mode: intent.mode, target, input };
  } else if (intent.action === "explore") {
    if (!session.result || isBlank(session.body)) return { ok: false, code: "invalid-input" };
    const basis = !session.briefTainted && session.result.basisValid
      ? projectBriefForIds(session.result.basis, allowedIds)
      : undefined;
    const safeBasis = basis ?? {
      goal: session.effectiveIdea,
      stage: "explore" as const,
      deliverable: "提示词",
      items: [],
    };
    const brief = !session.briefTainted ? projectBriefForIds(session.brief, allowedIds) : undefined;
    if (brief) input.brief = brief;
    request = { action: "explore", mode: "smart", target, input, body: session.body, basis: safeBasis };
  } else if (intent.action === "regenerate") {
    const brief = !session.briefTainted ? projectBriefForIds(session.brief, allowedIds) : undefined;
    if (brief) input.brief = brief;
    request = { action: "regenerate", mode: "direct", target, input };
  } else if (intent.action === "correct") {
    const replaces = intent.correction.replaces;
    const sourceText = sourceTextById(session, replaces.id);
    if (sourceText === undefined || !allowedIds.has(replaces.id)) return { ok: false, code: "invalid-input" };
    if (replaces.quote !== undefined) {
      if (!replaces.quote.trim() || countOccurrences(sourceText, replaces.quote) === 0) {
        return { ok: false, code: "quote-not-found" };
      }
    }
    if (isBlank(intent.correction.text) || intent.correction.text.length > DRAFT_LIMITS.answer) {
      return { ok: false, code: intent.correction.text.length > DRAFT_LIMITS.answer ? "input-limit" : "invalid-input" };
    }
    const corrId = alloc("c");
    if (dynamicCount + 1 + (session.pendingRevision ? 1 : 0) > DRAFT_LIMITS.evidence) return { ok: false, code: "input-limit" };
    if (session.pendingRevision) allowedIds.add(session.pendingRevision.id);
    const brief = !session.briefTainted ? projectBriefForIds(session.brief, allowedIds) : undefined;
    if (brief) input.brief = brief;
    const correction: DraftCorrection = { id: corrId, text: intent.correction.text, replaces: { ...replaces } };
    request = {
      action: "correct",
      mode: "smart",
      target,
      input,
      correction,
      ...(session.pendingRevision ? { revision: { id: session.pendingRevision.id, body: session.pendingRevision.body, feedback: session.pendingRevision.feedback } } : {}),
    };
  } else if (intent.action === "revise") {
    const pending = session.pendingRevision;
    if (pending) {
      if (dynamicCount + 1 > DRAFT_LIMITS.evidence) return { ok: false, code: "input-limit" };
      allowedIds.add(pending.id);
      const brief = !session.briefTainted ? projectBriefForIds(session.brief, allowedIds) : undefined;
      if (brief) input.brief = brief;
      request = {
        action: "revise",
        mode: intent.mode,
        target,
        input,
        revision: { id: pending.id, body: pending.body, feedback: pending.feedback },
      };
    } else {
      if (!session.result || isBlank(session.body) || isBlank(session.feedback)) return { ok: false, code: "invalid-input" };
      const trimmedFeedback = session.feedback.trim();
      if (trimmedFeedback.length > DRAFT_FEEDBACK_MAX_LENGTH) return { ok: false, code: "input-limit" };
      if (dynamicCount + 1 > DRAFT_LIMITS.evidence) return { ok: false, code: "input-limit" };
      const revId = alloc("f");
      allowedIds.add(revId);
      const brief = !session.briefTainted ? projectBriefForIds(session.brief, allowedIds) : undefined;
      if (brief) input.brief = brief;
      request = {
        action: "revise",
        mode: intent.mode,
        target,
        input,
        revision: { id: revId, body: session.body, feedback: trimmedFeedback },
      };
    }
  } else if (intent.action === "answer") {
    const finishOnly = intent.mode === "direct" && (session.step === "checkpoint" || (session.step === "stopped" && session.stopped?.origin === "answer"));
    if (finishOnly) {
      const lastTurnId = session.lastCommittedTurnId;
      if (!lastTurnId) return { ok: false, code: "invalid-input" };
      if (dynamicCount + (session.pendingRevision ? 1 : 0) > DRAFT_LIMITS.evidence) return { ok: false, code: "input-limit" };
      if (session.pendingRevision) allowedIds.add(session.pendingRevision.id);
      const brief = !session.briefTainted ? projectBriefForIds(session.brief, allowedIds) : undefined;
      if (brief) input.brief = brief;
      const revisionPatch = session.pendingRevision
        ? { revision: { id: session.pendingRevision.id, body: session.pendingRevision.body, feedback: session.pendingRevision.feedback } }
        : {};
      request = {
        action: "answer",
        mode: "direct",
        target,
        input,
        ...revisionPatch,
        turn: { id: lastTurnId, answers: [], finishOnly: true },
      };
    } else {
      if (session.step !== "questions") return { ok: false, code: "invalid-input" };
      const collected = collectDraftAnswers(session);
      if (!collected.ok) return collected;
      if (intent.mode === "smart" && collected.answers.length === 0) return { ok: false, code: "invalid-input" };
      if (dynamicCount + collected.answers.length + (session.pendingRevision ? 1 : 0) > DRAFT_LIMITS.evidence) return { ok: false, code: "input-limit" };
      // Match host validation order: project input.brief before turn.answers IDs are added.
      if (session.pendingRevision) allowedIds.add(session.pendingRevision.id);
      const brief = !session.briefTainted ? projectBriefForIds(session.brief, allowedIds) : undefined;
      if (brief) input.brief = brief;
      for (const ans of collected.answers) allowedIds.add(ans.id);
      const turnId = nextTurnId ?? alloc("t");
      nextTurnId = turnId;
      const revisionPatch = session.pendingRevision
        ? { revision: { id: session.pendingRevision.id, body: session.pendingRevision.body, feedback: session.pendingRevision.feedback } }
        : {};
      request = intent.mode === "smart"
        ? { action: "answer", mode: "smart", target, input, ...revisionPatch, turn: { id: turnId, answers: collected.answers } }
        : { action: "answer", mode: "direct", target, input, ...revisionPatch, turn: { id: turnId, answers: collected.answers } };
    }
  } else {
    return { ok: false, code: "invalid-input" };
  }

  if (draftJsonBytes(request) > MAX_REQUEST_BODY_BYTES) return { ok: false, code: "input-limit" };

  const requestId = alloc("req");
  const nextRevision = session.revision + 1;
  const guard = makeGuard(session, requestId, nextRevision);
  const hasRevocableOrDerived = hasRevocableOrDerivedContent(session);
  const nextSession: DraftWorkspaceSession = {
    ...session,
    currentTurnId: nextTurnId,
    revision: nextRevision,
    nextSeq: seq,
    lastFailure: undefined,
    inFlight: {
      guard,
      intent,
      request,
      hasRevocableOrDerived,
      preStep: session.step,
      ...(manualReplacements.length > 0 ? { manualReplacements } : {}),
    },
  };
  return { ok: true, session: nextSession, request, guard, hasRevocableOrDerived };
}

function collectBriefAndChatSourceIds(brief: DraftBrief, request: DraftTurnRequest): string[] {
  const ids = new Set<string>(collectBriefSourceIds(brief));
  for (const frag of request.input.chat ?? []) ids.add(frag.id);
  return [...ids];
}

function toQuestionsState(
  base: DraftWorkspaceSession,
  request: DraftTurnRequest,
  brief: DraftBrief,
  questions: readonly DraftTurnQuestion[],
  startSeq: number,
  extra: Partial<DraftWorkspaceSession> = {},
  priorResult?: DraftResultRecord,
): DraftWorkspaceSession {
  const assigned = assignQuestions(questions, startSeq);
  const nextSeq = assigned.nextSeq + 1;
  return {
    ...base,
    step: "questions",
    questions: assigned.shown,
    questionsSourceIds: collectRequestTaint(request, priorResult),
    answerDrafts: assigned.drafts,
    currentTurnId: `t${nextSeq}`,
    checkpoint: undefined,
    stopped: undefined,
    stoppedSourceIds: [],
    brief,
    briefSourceIds: collectBriefAndChatSourceIds(brief, request),
    briefTainted: false,
    viewingOldDraft: false,
    viewingOldDraftFrom: undefined,
    nextSeq,
    ...extra,
  };
}

function toResultState(
  base: DraftWorkspaceSession,
  request: DraftTurnRequest,
  record: DraftResultRecord,
  nextSeq: number,
  extra: Partial<DraftWorkspaceSession> = {},
): DraftWorkspaceSession {
  return {
    ...base,
    step: "result",
    questions: [],
    questionsSourceIds: [],
    answerDrafts: {},
    currentTurnId: undefined,
    checkpoint: undefined,
    stopped: undefined,
    stoppedSourceIds: [],
    brief: record.brief,
    briefSourceIds: collectBriefAndChatSourceIds(record.brief, request),
    briefTainted: false,
    result: record,
    body: record.modelBody,
    feedback: "",
    viewingOldDraft: false,
    viewingOldDraftFrom: undefined,
    nextSeq,
    ...extra,
  };
}

export function commitDraftTurn(session: DraftWorkspaceSession, guard: DraftCommitGuard, result: DraftTurnResult): DraftCommitResult {
  if (!guardsMatch(session, guard) || !session.inFlight) return { ok: false, code: "stale-guard" };
  const { request } = session.inFlight;
  if (!isResultAllowedForAction(request.action, request.mode, result.kind)) {
    return { ok: false, code: "schema-mismatch" };
  }

  let seq = session.nextSeq;
  const base: DraftWorkspaceSession = {
    ...session,
    inFlight: undefined,
    lastFailure: undefined,
    revision: session.revision + 1,
  };
  const briefSourceIds = collectBriefAndChatSourceIds(result.brief, request);
  const requestTaint = collectRequestTaint(request, request.action === "start" ? undefined : base.result);

  if (request.action === "start") {
    if (result.kind === "clarify") {
      return {
        ok: true,
        session: toQuestionsState(base, request, result.brief, result.questions, seq, {
          roundCount: 0,
          committedTurnIds: [],
          lastCommittedTurnId: undefined,
        }),
      };
    }
    if (result.kind === "draft") {
      seq += 1;
      const record = buildResultRecord(`gen${seq}`, result, base.requirementsRevision, requestTaint, request.target);
      return { ok: true, session: toResultState(base, request, record, seq, { roundCount: 0, committedTurnIds: [] }) };
    }
    return { ok: false, code: "schema-mismatch" };
  }

  if (request.action === "explore") {
    if (result.kind === "draft") return { ok: false, code: "schema-mismatch" };
    seq += 1;
    if (result.kind === "clarify") {
      return {
        ok: true,
        session: toQuestionsState(base, request, result.brief, result.questions, seq, {
          exploreGroup: { id: `exp${seq}`, roundCount: 0, evidenceIds: [] },
        }, base.result),
      };
    }
    return {
      ok: true,
      session: {
        ...base,
        step: "stopped",
        questions: [],
        questionsSourceIds: [],
        answerDrafts: {},
        currentTurnId: undefined,
        stopped: { origin: "explore", reason: result.reason },
        stoppedSourceIds: requestTaint,
        exploreGroup: undefined,
        brief: result.brief,
        briefSourceIds,
        briefTainted: false,
        nextSeq: seq,
      },
    };
  }

  if (request.action === "answer") {
    const isFinishOnly = request.mode === "direct" && request.turn.finishOnly === true;
    const turnId = request.turn.id;
    if (!isFinishOnly && base.committedTurnIds.includes(turnId)) return { ok: false, code: "duplicate-turn" };
    const nextRoundCount = isFinishOnly ? base.roundCount : base.roundCount + 1;
    const tagExtra: Partial<EvidenceRecord> = {
      ...(isFinishOnly ? {} : { round: nextRoundCount, turnId }),
      ...(base.exploreGroup ? { exploreGroupId: base.exploreGroup.id } : {}),
      ...(base.reviseGroup ? { reviseGroupId: base.reviseGroup.id } : {}),
      ...(base.questionsSourceIds.length > 0 ? { derivedFromSourceIds: base.questionsSourceIds } : {}),
    };
    const addedAnswers = isFinishOnly ? [] : request.turn.answers.map((ans) => answerToEvidence(ans, tagExtra));
    const addedIds = addedAnswers.map((a) => a.id);
    const newEvidence = isFinishOnly ? base.evidence : [...base.evidence, ...addedAnswers];
    const nextCommitted = isFinishOnly ? base.committedTurnIds : [...base.committedTurnIds, turnId];
    const nextExploreGroup = base.exploreGroup ? {
      ...base.exploreGroup,
      roundCount: base.exploreGroup.roundCount + (isFinishOnly ? 0 : 1),
      evidenceIds: [...base.exploreGroup.evidenceIds, ...addedIds],
    } : undefined;
    const nextReviseGroup = base.reviseGroup ? {
      ...base.reviseGroup,
      roundCount: base.reviseGroup.roundCount + (isFinishOnly ? 0 : 1),
      evidenceIds: [...base.reviseGroup.evidenceIds, ...addedIds],
    } : undefined;

    if (result.kind === "draft") {
      seq += 1;
      const record = buildResultRecord(`gen${seq}`, result, base.requirementsRevision, requestTaint, request.target);
      if (base.exploreGroup && base.result && base.body !== base.result.modelBody) {
        return {
          ok: true,
          session: {
            ...base,
            roundCount: nextRoundCount,
            committedTurnIds: nextCommitted,
            lastCommittedTurnId: isFinishOnly ? base.lastCommittedTurnId : turnId,
            currentTurnId: undefined,
            evidence: newEvidence,
            exploreGroup: nextExploreGroup,
            pendingOverwrite: { candidate: record, from: "explore" },
            nextSeq: seq,
          },
        };
      }
      let finalEvidence = newEvidence;
      let undo: DraftUndoSnapshot | undefined = base.undo;
      if (base.pendingRevision) {
        const pending = base.pendingRevision;
        for (const rep of pending.manualReplacements ?? []) {
          finalEvidence = applyCorrectionUpdate(
            { ...base, evidence: finalEvidence },
            { id: rep.correctionId, text: rep.newValue, replaces: { id: rep.sourceId, quote: rep.oldValue } },
            result.brief,
          ).evidence;
        }
        finalEvidence = [...finalEvidence, {
          id: pending.id,
          origin: "feedback",
          status: "active",
          text: pending.feedback,
          reviseGroupId: pending.groupId,
        }];
        if (base.result) {
          undo = {
            previousResult: base.result,
            previousBody: base.body,
            feedbackId: pending.id,
            feedbackText: pending.feedback,
            exclusiveEvidenceIds: [...new Set([...pending.evidenceIds, ...(base.reviseGroup?.evidenceIds ?? []), ...addedIds])],
            taintedSourceIds: [...base.result.taintedSourceIds],
            previousBrief: base.brief,
            previousBriefSourceIds: [...base.briefSourceIds],
          };
        }
      }
      return {
        ok: true,
        session: toResultState(base, request, record, seq, {
          roundCount: nextRoundCount,
          committedTurnIds: nextCommitted,
          lastCommittedTurnId: isFinishOnly ? base.lastCommittedTurnId : turnId,
          exploreGroup: undefined,
          reviseGroup: undefined,
          pendingRevision: undefined,
          pendingOverwrite: undefined,
          evidence: finalEvidence,
          undo,
        }),
      };
    }

    if (result.kind === "reviewed") {
      return {
        ok: true,
        session: {
          ...base,
          step: "stopped",
          roundCount: nextRoundCount,
          committedTurnIds: nextCommitted,
          lastCommittedTurnId: turnId,
          currentTurnId: undefined,
          questions: [],
          questionsSourceIds: [],
          answerDrafts: {},
          checkpoint: undefined,
          stopped: { origin: "answer", reason: result.reason, turnId },
          stoppedSourceIds: requestTaint,
          exploreGroup: nextExploreGroup,
          reviseGroup: nextReviseGroup,
          evidence: newEvidence,
          brief: result.brief,
          briefSourceIds,
          briefTainted: false,
          nextSeq: seq,
        },
      };
    }

    const checkpointRound = nextExploreGroup ? nextExploreGroup.roundCount : nextReviseGroup ? nextReviseGroup.roundCount : nextRoundCount;
    if (checkpointRound > 0 && checkpointRound % 3 === 0) {
      const assigned = assignQuestions(result.questions, seq);
      return {
        ok: true,
        session: {
          ...base,
          step: "checkpoint",
          roundCount: nextRoundCount,
          committedTurnIds: nextCommitted,
          lastCommittedTurnId: turnId,
          currentTurnId: undefined,
          questions: [],
          questionsSourceIds: requestTaint,
          answerDrafts: {},
          checkpoint: { stagedQuestions: assigned.shown, afterRound: checkpointRound },
          stopped: undefined,
          exploreGroup: nextExploreGroup,
          reviseGroup: nextReviseGroup,
          evidence: newEvidence,
          brief: result.brief,
          briefSourceIds,
          briefTainted: false,
          nextSeq: assigned.nextSeq,
        },
      };
    }
    return {
      ok: true,
      session: toQuestionsState(base, request, result.brief, result.questions, seq, {
        roundCount: nextRoundCount,
        committedTurnIds: nextCommitted,
        lastCommittedTurnId: turnId,
        exploreGroup: nextExploreGroup,
        reviseGroup: nextReviseGroup,
        evidence: newEvidence,
      }, base.result),
    };
  }

  if (request.action === "correct") {
    const updated = applyCorrectionUpdate(base, request.correction, result.brief);
    const patch = {
      evidence: updated.evidence,
      effectiveIdea: updated.effectiveIdea,
      reviewItems: updated.reviewItems,
      requirementsRevision: base.requirementsRevision + 1,
    };
    if (result.kind === "clarify") {
      // roundCount is NEVER reset by history edits (T4 row 5).
      return { ok: true, session: toQuestionsState(base, request, result.brief, result.questions, seq, patch, base.result) };
    }
    if (result.kind === "reviewed") {
      return {
        ok: true,
        session: {
          ...base,
          ...patch,
          step: "stopped",
          questions: [],
          questionsSourceIds: [],
          answerDrafts: {},
          currentTurnId: undefined,
          checkpoint: undefined,
          stopped: { origin: "correct", reason: result.reason },
          stoppedSourceIds: requestTaint,
          brief: result.brief,
          briefSourceIds,
          briefTainted: false,
          viewingOldDraft: false,
          viewingOldDraftFrom: undefined,
          nextSeq: seq,
        },
      };
    }
    return { ok: false, code: "schema-mismatch" };
  }

  if (request.action === "revise" && result.kind === "draft") {
    const pending = base.pendingRevision;
    const replacements = pending?.manualReplacements ?? session.inFlight.manualReplacements ?? [];
    let nextEvidence = [...base.evidence];
    for (const rep of replacements) {
      nextEvidence = applyCorrectionUpdate(
        { ...base, evidence: nextEvidence },
        { id: rep.correctionId, text: rep.newValue, replaces: { id: rep.sourceId, quote: rep.oldValue } },
        result.brief,
      ).evidence;
    }
    nextEvidence.push({
      id: request.revision.id,
      origin: "feedback",
      status: "active",
      text: request.revision.feedback,
      ...(pending ? { reviseGroupId: pending.groupId } : {}),
    });
    seq += 1;
    const record = buildResultRecord(`gen${seq}`, result, base.requirementsRevision, requestTaint, request.target);
    const exclusiveIds = pending ? [...new Set([...pending.evidenceIds, ...(base.reviseGroup?.evidenceIds ?? [])])] : [];
    const undo = base.result ? {
      previousResult: base.result,
      previousBody: base.body,
      feedbackId: request.revision.id,
      feedbackText: request.revision.feedback,
      exclusiveEvidenceIds: exclusiveIds,
      taintedSourceIds: [...base.result.taintedSourceIds],
      previousBrief: base.brief,
      previousBriefSourceIds: [...base.briefSourceIds],
    } : undefined;
    return {
      ok: true,
      session: toResultState(base, request, record, seq, {
        evidence: nextEvidence,
        undo,
        pendingRevision: undefined,
        reviseGroup: undefined,
      }),
    };
  }

  if (request.action === "revise" && result.kind === "clarify") {
    seq += 1;
    const groupId = base.reviseGroup?.id ?? `rg${seq}`;
    return {
      ok: true,
      session: toQuestionsState(base, request, result.brief, result.questions, seq, {
        reviseGroup: base.reviseGroup ?? { id: groupId, roundCount: 0, evidenceIds: [] },
        pendingRevision: base.pendingRevision ?? {
          id: request.revision.id,
          body: request.revision.body,
          feedback: request.revision.feedback,
          groupId,
          evidenceIds: [],
          ...(session.inFlight.manualReplacements?.length ? { manualReplacements: session.inFlight.manualReplacements } : {}),
        },
      }, base.result),
    };
  }

  if (request.action === "regenerate" && result.kind === "draft") {
    seq += 1;
    const record = buildResultRecord(`gen${seq}`, result, base.requirementsRevision, requestTaint, request.target);
    if (base.result && base.body !== base.result.modelBody) {
      return { ok: true, session: { ...base, pendingOverwrite: { candidate: record, from: "regenerate" }, nextSeq: seq } };
    }
    return { ok: true, session: toResultState(base, request, record, seq, { undo: undefined }) };
  }

  return { ok: false, code: "schema-mismatch" };
}

function restoreResultBrief(
  session: DraftWorkspaceSession,
): Pick<DraftWorkspaceSession, "brief" | "briefSourceIds" | "briefTainted"> {
  if (!session.result || session.result.requirementsRevision !== session.requirementsRevision) {
    return { brief: session.brief, briefSourceIds: session.briefSourceIds, briefTainted: session.briefTainted };
  }
  const briefSourceIds = [...new Set([...collectBriefSourceIds(session.result.brief), ...session.result.taintedSourceIds])];
  const revoked = new Set(session.auth.revokedSourceIds);
  const briefTainted = !session.result.basisValid || briefSourceIds.some((id) => revoked.has(id));
  return {
    brief: briefTainted ? undefined : session.result.brief,
    briefSourceIds,
    briefTainted,
  };
}

export function abandonExplore(session: DraftWorkspaceSession): DraftWorkspaceSession {
  if (!session.exploreGroup) return session;
  const dropIds = new Set(session.exploreGroup.evidenceIds);
  return {
    ...session,
    ...restoreResultBrief(session),
    step: session.result ? "result" : "idea",
    questions: [],
    questionsSourceIds: [],
    answerDrafts: {},
    currentTurnId: undefined,
    checkpoint: undefined,
    stopped: undefined,
    exploreGroup: undefined,
    viewingOldDraft: false,
    viewingOldDraftFrom: undefined,
    pendingOverwrite: session.pendingOverwrite?.from === "explore" ? undefined : session.pendingOverwrite,
    // Keep tightened restrictions & independent evidence untouched.
    evidence: session.evidence.map((ev) =>
      dropIds.has(ev.id) && !ev.tightenedRestriction && ev.status === "active"
        ? { ...ev, status: "undone" as const }
        : ev,
    ),
    inFlight: undefined,
    revision: bumpRevision(session),
  };
}

export function abandonRevise(session: DraftWorkspaceSession): DraftWorkspaceSession {
  if (!session.pendingRevision && !session.reviseGroup) return session;
  const groupId = session.reviseGroup?.id ?? session.pendingRevision?.groupId;
  const restoredFeedback = session.pendingRevision?.feedback ?? session.feedback;
  return {
    ...session,
    ...restoreResultBrief(session),
    step: session.result ? "result" : "idea",
    questions: [],
    questionsSourceIds: [],
    answerDrafts: {},
    currentTurnId: undefined,
    checkpoint: undefined,
    stopped: undefined,
    reviseGroup: undefined,
    pendingRevision: undefined,
    viewingOldDraft: false,
    viewingOldDraftFrom: undefined,
    feedback: restoredFeedback,
    evidence: session.evidence.map((ev) =>
      groupId && ev.reviseGroupId === groupId && !ev.tightenedRestriction && ev.status === "active"
        ? { ...ev, status: "undone" as const }
        : ev,
    ),
    inFlight: undefined,
    revision: bumpRevision(session),
  };
}

export function confirmWorkspaceOverwrite(session: DraftWorkspaceSession): DraftWorkspaceSession {
  if (!session.pendingOverwrite) return session;
  const { candidate, from } = session.pendingOverwrite;
  const briefSourceIds = [...new Set([...collectBriefSourceIds(candidate.brief), ...candidate.taintedSourceIds])];
  const revoked = new Set(session.auth.revokedSourceIds);
  const briefTainted = !candidate.basisValid || briefSourceIds.some((id) => revoked.has(id));
  return {
    ...session,
    step: "result",
    questions: [],
    questionsSourceIds: [],
    answerDrafts: {},
    currentTurnId: undefined,
    checkpoint: undefined,
    stopped: undefined,
    stoppedSourceIds: [],
    exploreGroup: undefined,
    pendingOverwrite: undefined,
    result: candidate,
    body: candidate.modelBody,
    brief: briefTainted ? undefined : candidate.brief,
    briefSourceIds,
    briefTainted,
    feedback: "",
    ...(from === "regenerate" ? { undo: undefined } : {}),
    viewingOldDraft: false,
    viewingOldDraftFrom: undefined,
    revision: bumpRevision(session),
  };
}

export function cancelWorkspaceOverwrite(session: DraftWorkspaceSession): DraftWorkspaceSession {
  if (!session.pendingOverwrite) return session;
  const fromExplore = session.pendingOverwrite.from === "explore";
  return {
    ...session,
    ...(fromExplore ? {
      step: session.result ? "result" : "idea",
      questions: [],
      questionsSourceIds: [],
      answerDrafts: {},
      currentTurnId: undefined,
      checkpoint: undefined,
      stopped: undefined,
      stoppedSourceIds: [],
      exploreGroup: undefined,
    } : {}),
    pendingOverwrite: undefined,
    revision: bumpRevision(session),
  };
}

export function requestWorkspaceUndo(session: DraftWorkspaceSession): DraftWorkspaceSession {
  if (!session.undo || !session.result) return session;
  if (session.body !== session.result.modelBody) {
    return { ...session, pendingUndoConfirm: true, revision: bumpRevision(session) };
  }
  return applyWorkspaceUndo(session);
}

export function confirmWorkspaceUndo(session: DraftWorkspaceSession): DraftWorkspaceSession {
  if (!session.undo) return session;
  return applyWorkspaceUndo(session);
}

export function cancelWorkspaceUndo(session: DraftWorkspaceSession): DraftWorkspaceSession {
  if (!session.pendingUndoConfirm) return session;
  return { ...session, pendingUndoConfirm: undefined, revision: bumpRevision(session) };
}

function applyWorkspaceUndo(session: DraftWorkspaceSession): DraftWorkspaceSession {
  const undo = session.undo;
  if (!undo) return session;
  const undoneIds = new Set([undo.feedbackId, ...undo.exclusiveEvidenceIds]);
  const revoked = new Set(session.auth.revokedSourceIds);
  const restoredBriefTainted = undo.previousBriefSourceIds.some((id) => revoked.has(id))
    || undo.taintedSourceIds.some((id) => revoked.has(id));
  // Never restore revoked auth, overwrite superseded history, or undo independent corrections / tightened restrictions.
  const evidence = session.evidence.map((ev) => {
    if (undoneIds.has(ev.id) && ev.status === "active" && !ev.tightenedRestriction && ev.origin !== "rejection") {
      return { ...ev, status: "undone" as const };
    }
    return ev;
  });
  return {
    ...session,
    step: "result",
    questions: [],
    questionsSourceIds: [],
    answerDrafts: {},
    stoppedSourceIds: [],
    result: undo.previousResult,
    body: undo.previousBody,
    feedback: undo.feedbackText,
    brief: restoredBriefTainted ? undefined : undo.previousBrief,
    briefSourceIds: [...undo.previousBriefSourceIds],
    briefTainted: restoredBriefTainted,
    evidence,
    undo: undefined,
    pendingUndoConfirm: undefined,
    checked: undefined,
    viewingOldDraft: false,
    viewingOldDraftFrom: undefined,
    revision: bumpRevision(session),
  };
}

export function recordDraftCheck(
  session: DraftWorkspaceSession,
  snapshot: { readonly generationId: string; readonly body: string },
  report: PromptCheckResult,
): DraftWorkspaceSession {
  if (!session.result || session.result.generationId !== snapshot.generationId || session.body !== snapshot.body) {
    return session;
  }
  return {
    ...session,
    checked: {
      generationId: snapshot.generationId,
      body: snapshot.body,
      basisValid: session.result.basisValid,
      report,
      taintedSourceIds: [...session.result.taintedSourceIds],
    },
    revision: bumpRevision(session),
  };
}

export function isWorkspaceCheckStale(session: DraftWorkspaceSession): boolean {
  const checked = session.checked;
  if (!checked) return false;
  if (!session.result) return true;
  return checked.generationId !== session.result.generationId
    || checked.body !== session.body
    || !checked.basisValid
    || !session.result.basisValid;
}

export function canApplyWorkspaceCheckSuggestion(session: DraftWorkspaceSession, finding: PromptCheckFinding): boolean {
  if (!session.checked || isWorkspaceCheckStale(session)) return false;
  if (!session.checked.report.findings.includes(finding)) return false;
  const previous = session.feedback.trim();
  const feedback = previous ? `${previous}\n\n${finding.suggestion}` : finding.suggestion;
  return feedback.length <= DRAFT_FEEDBACK_MAX_LENGTH;
}

export function applyWorkspaceCheckSuggestion(session: DraftWorkspaceSession, finding: PromptCheckFinding): DraftWorkspaceSession {
  if (!canApplyWorkspaceCheckSuggestion(session, finding)) return session;
  const previous = session.feedback.trim();
  const feedback = previous ? `${previous}\n\n${finding.suggestion}` : finding.suggestion;
  return { ...session, feedback, step: "result", revision: bumpRevision(session) };
}

function stripUniqueQuotes(text: string, quotes: readonly string[] | undefined): string {
  if (!quotes?.length) return text;
  let result = text;
  for (const quote of quotes) {
    if (!quote) continue;
    if (countOccurrences(result, quote) === 1) {
      result = result.replace(quote, "");
    }
  }
  return result.trim();
}

/** 从客户端会话派生当前仍有效的硬约束与明确否决集（对齐 host `deriveEffectiveConstraints`，供写前检查复用）。 */
export function deriveWorkspaceEffectiveConstraints(
  session: DraftWorkspaceSession,
  filledVariables?: readonly string[],
): EffectiveConstraintSet {
  const wholeSuperseded = new Set<string>();
  const quotesById = new Map<string, string[]>();
  for (const ev of session.evidence) {
    if (ev.status !== "active" || ev.origin !== "correction" || !ev.replaces) continue;
    if (ev.replaces.quote === undefined) {
      wholeSuperseded.add(ev.replaces.id);
      continue;
    }
    const existing = quotesById.get(ev.replaces.id);
    if (existing) existing.push(ev.replaces.quote);
    else quotesById.set(ev.replaces.id, [ev.replaces.quote]);
  }
  const constraints: EffectiveHardConstraint[] = [];
  const rejections: Array<{ id: string; text: string }> = [];

  if (!wholeSuperseded.has("idea") && session.effectiveIdea.trim()) {
    constraints.push({ id: "idea", origin: "idea", text: session.effectiveIdea, preserveLiterals: true });
  }
  if (!wholeSuperseded.has("executor") && session.executor.trim()) {
    const execText = stripUniqueQuotes(session.executor.trim(), quotesById.get("executor"));
    if (execText) constraints.push({ id: "executor", origin: "executor", text: execText, preserveLiterals: false });
  }
  for (const ref of session.references) {
    if (ref.purpose !== "spec" || wholeSuperseded.has(ref.id) || !ref.text.trim()) continue;
    const specText = stripUniqueQuotes(ref.text, quotesById.get(ref.id));
    if (specText) constraints.push({ id: ref.id, origin: "spec", text: specText, preserveLiterals: true });
  }
  for (const ev of session.evidence) {
    if (ev.status !== "active" || wholeSuperseded.has(ev.id)) continue;
    const textValue = (ev.effectiveText ?? ev.text).trim();
    if (ev.origin === "rejection") {
      if (textValue) rejections.push({ id: ev.id, text: textValue });
      continue;
    }
    if (ev.origin === "answer") {
      const raw = ev.answerType === "text"
        ? textValue
        : [...(ev.selected ?? []), ...(textValue ? [textValue] : [])].join("\n").trim();
      if (raw) constraints.push({ id: ev.id, origin: "answer", text: raw, preserveLiterals: true });
      continue;
    }
    if (!textValue) continue;
    const preserveLiterals = ev.origin !== "correction" && ev.origin !== "feedback";
    constraints.push({ id: ev.id, origin: ev.origin, text: textValue, preserveLiterals });
  }
  return {
    constraints,
    rejections,
    ...(filledVariables?.length ? { filledVariables } : {}),
  };
}

export function checkWorkspacePreWriteConstraints(
  session: DraftWorkspaceSession,
  text: string,
  filledVariables?: readonly string[],
): ConstraintCheckResult {
  return checkEffectiveHardConstraints(text, deriveWorkspaceEffectiveConstraints(session, filledVariables));
}

export function cancelDraftTurn(session: DraftWorkspaceSession, requestId?: string): DraftWorkspaceSession {
  if (!session.inFlight) return session;
  if (requestId !== undefined && session.inFlight.guard.requestId !== requestId) return session;
  return {
    ...session,
    step: session.inFlight.preStep,
    inFlight: undefined,
    revision: bumpRevision(session),
  };
}

export function failDraftTurn(session: DraftWorkspaceSession, guard: DraftCommitGuard, code: string, message?: string): DraftWorkspaceSession {
  if (!guardsMatch(session, guard) || !session.inFlight) return session;
  const nextRevision = bumpRevision(session);
  const failure: DraftFailureRecord = {
    code,
    ...(message !== undefined ? { message } : {}),
    intent: session.inFlight.intent,
    request: session.inFlight.request,
    guard: session.inFlight.guard,
    failedAtRevision: nextRevision,
    hasRevocableOrDerived: session.inFlight.hasRevocableOrDerived,
    preStep: session.inFlight.preStep,
  };
  return {
    ...session,
    step: session.inFlight.preStep,
    inFlight: undefined,
    lastFailure: failure,
    revision: nextRevision,
  };
}

export function prepareDraftRetry(session: DraftWorkspaceSession): DraftTurnPreparation {
  if (session.inFlight) return { ok: false, code: "busy" };
  const failure = session.lastFailure;
  if (!failure) return { ok: false, code: "no-retry" };
  if (failure.guard.instanceId !== session.scope.instanceId
    || failure.guard.chatId !== session.scope.chatId
    || failure.guard.entryGeneration !== session.scope.entryGeneration
    || failure.guard.sessionId !== session.sessionId
    || failure.guard.authVersion !== session.auth.version
    || session.revision !== failure.failedAtRevision
    || !targetsEqual(session.auth.target, failure.request.target)) {
    return { ok: false, code: "target-stale" };
  }
  return prepareDraftTurn(session, failure.intent);
}

// ── T5.2 授权撤回与最小载荷投影（09 / 10 共用） ─────────────────────────────

export function canRetrySubmission(session: DraftWorkspaceSession, guard?: DraftCommitGuard): boolean {
  if (session.inFlight) return false;
  const failure = session.lastFailure;
  const targetGuard = guard ?? failure?.guard;
  if (!targetGuard) return false;
  if (targetGuard.instanceId !== session.scope.instanceId
    || targetGuard.chatId !== session.scope.chatId
    || targetGuard.entryGeneration !== session.scope.entryGeneration
    || targetGuard.sessionId !== session.sessionId
    || targetGuard.authVersion !== session.auth.version) {
    return false;
  }
  if (failure && targetGuard.requestId === failure.guard.requestId) {
    if (session.revision !== failure.failedAtRevision || !targetsEqual(session.auth.target, failure.request.target)) {
      return false;
    }
  }
  if (session.auth.target && hasUnreauthorizedTaint(session, session.auth.target, session.body)) {
    return false;
  }
  return true;
}

export function authorizeDraftTarget(session: DraftWorkspaceSession, target: DraftTarget): DraftWorkspaceSession {
  const prev = session.auth.target;
  const unchanged = prev
    && prev.provider === target.provider
    && prev.model === target.model
    && prev.bindingVersion === target.bindingVersion;
  if (unchanged) return session;
  const revokedSnapshotIds = session.auth.chatSnapshotId
    ? [...new Set([...session.auth.revokedSnapshotIds, session.auth.chatSnapshotId])]
    : session.auth.revokedSnapshotIds;
  return {
    ...session,
    auth: {
      ...session.auth,
      target: { ...target },
      chatAuthorizedTarget: undefined,
      chatSnapshotId: undefined,
      chatFragments: [],
      revokedSnapshotIds,
      version: session.auth.version + 1,
    },
    // Switching receiver invalidates previous chat authorization, reauthorization & in-flight retry.
    result: session.result ? { ...session.result, reauthorizedFor: undefined } : undefined,
    inFlight: undefined,
    lastFailure: undefined,
    revision: bumpRevision(session),
  };
}

export function clearDraftTarget(session: DraftWorkspaceSession): DraftWorkspaceSession {
  if (session.auth.target === undefined) return session;
  const revokedSnapshotIds = session.auth.chatSnapshotId
    ? [...new Set([...session.auth.revokedSnapshotIds, session.auth.chatSnapshotId])]
    : session.auth.revokedSnapshotIds;
  return {
    ...session,
    auth: {
      ...session.auth,
      target: undefined,
      chatAuthorizedTarget: undefined,
      chatSnapshotId: undefined,
      chatFragments: [],
      revokedSnapshotIds,
      version: session.auth.version + 1,
    },
    result: session.result ? { ...session.result, reauthorizedFor: undefined } : undefined,
    inFlight: undefined,
    lastFailure: undefined,
    revision: bumpRevision(session),
  };
}

export function rebindWorkspaceEntry(session: DraftWorkspaceSession, entryGeneration: number): DraftWorkspaceSession {
  if (session.scope.entryGeneration === entryGeneration && session.inFlight === undefined) return session;
  return {
    ...session,
    scope: { ...session.scope, entryGeneration },
    inFlight: undefined,
    revision: bumpRevision(session),
  };
}

export function authorizeChatFragments(
  session: DraftWorkspaceSession,
  input: {
    readonly scope: DraftScope;
    readonly snapshotId: string;
    readonly target?: DraftTarget;
    readonly fragments: readonly DraftChatFragment[];
  },
): { readonly ok: true; readonly session: DraftWorkspaceSession } | { readonly ok: false; readonly code: "target-stale" | "input-limit" } {
  if (input.scope.instanceId !== session.scope.instanceId
    || input.scope.chatId !== session.scope.chatId
    || input.scope.entryGeneration !== session.scope.entryGeneration) {
    return { ok: false, code: "target-stale" };
  }
  if (!input.snapshotId.trim() || session.auth.revokedSnapshotIds.includes(input.snapshotId) || input.fragments.length === 0) {
    return { ok: false, code: "target-stale" };
  }
  if (input.target && !targetsEqual(session.auth.target, input.target)) {
    return { ok: false, code: "target-stale" };
  }
  if (input.fragments.some((f) => f.text.length > DRAFT_LIMITS.fragment || session.auth.revokedSourceIds.includes(f.id))) {
    return { ok: false, code: input.fragments.some((f) => f.text.length > DRAFT_LIMITS.fragment) ? "input-limit" : "target-stale" };
  }
  const boundTarget = input.target ?? session.auth.target;
  return {
    ok: true,
    session: {
      ...session,
      auth: {
        ...session.auth,
        ...(boundTarget ? { chatAuthorizedTarget: { ...boundTarget } } : {}),
        chatSnapshotId: input.snapshotId,
        chatFragments: input.fragments.map((f) => ({ ...f })),
        version: session.auth.version + 1,
      },
      revision: bumpRevision(session),
    },
  };
}

export function revokeDraftAuthorization(
  session: DraftWorkspaceSession,
  options: { readonly removeSourceIds?: readonly string[]; readonly revokeAllChat?: boolean } = {},
): { readonly session: DraftWorkspaceSession; readonly shouldAbortInFlight: boolean } {
  const removeAll = options.revokeAllChat === true || options.removeSourceIds === undefined;
  const removedIds = new Set<string>(
    removeAll
      ? session.auth.chatFragments.map((f) => f.id)
      : (options.removeSourceIds ?? []),
  );
  // Increment authVersion FIRST before abort/cancel so late commits can never land.
  const nextAuthVersion = session.auth.version + 1;
  const remainingChat = session.auth.chatFragments.filter((f) => !removedIds.has(f.id));
  const revokedSourceIds = [...new Set([...session.auth.revokedSourceIds, ...removedIds])];
  const revokedSnapshotIds = session.auth.chatSnapshotId && (removeAll || remainingChat.length < session.auth.chatFragments.length)
    ? [...new Set([...session.auth.revokedSnapshotIds, session.auth.chatSnapshotId])]
    : [...session.auth.revokedSnapshotIds];
  const revokedSet = new Set(revokedSourceIds);

  const briefHit = session.briefSourceIds.some((id) => removedIds.has(id) || revokedSet.has(id));
  const questionsHit = session.questionsSourceIds.some((id) => removedIds.has(id) || revokedSet.has(id));
  const stoppedHit = session.stoppedSourceIds.some((id) => removedIds.has(id) || revokedSet.has(id));
  const nextEvidence = session.evidence.map((ev) => {
    if (ev.tightenedRestriction || ev.origin === "rejection") return ev;
    const hit = removedIds.has(ev.id) || (ev.derivedFromSourceIds?.some((id) => removedIds.has(id)) ?? false);
    return hit ? { ...ev, status: "revoked" as const } : ev;
  });
  const resultHit = !!session.result && (
    session.result.taintedSourceIds.some((id) => removedIds.has(id) || revokedSet.has(id))
    || briefHit
  );
  const nextResult = session.result ? {
    ...session.result,
    ...(resultHit ? {
      basisValid: false,
      taintedSourceIds: [...new Set([...session.result.taintedSourceIds, ...removedIds])],
      reauthorizedFor: undefined,
    } : {}),
  } : undefined;
  const overwriteHit = !!session.pendingOverwrite && (
    session.pendingOverwrite.candidate.taintedSourceIds.some((id) => removedIds.has(id) || revokedSet.has(id))
    || briefHit
    || questionsHit
  );
  const nextPendingOverwrite = session.pendingOverwrite ? {
    ...session.pendingOverwrite,
    candidate: overwriteHit ? {
      ...session.pendingOverwrite.candidate,
      basisValid: false,
      taintedSourceIds: [...new Set([...session.pendingOverwrite.candidate.taintedSourceIds, ...removedIds])],
      reauthorizedFor: undefined,
    } : session.pendingOverwrite.candidate,
  } : undefined;
  const undoPreviousHit = !!session.undo && (
    session.undo.previousResult.taintedSourceIds.some((id) => removedIds.has(id))
    || session.undo.previousBriefSourceIds.some((id) => removedIds.has(id))
  );
  const nextUndo = session.undo ? {
    ...session.undo,
    taintedSourceIds: [...new Set([...session.undo.taintedSourceIds, ...removedIds])],
    previousResult: {
      ...session.undo.previousResult,
      ...(undoPreviousHit ? { basisValid: false, reauthorizedFor: undefined } : {}),
    },
  } : undefined;
  const nextChecked = session.checked ? {
    ...session.checked,
    basisValid: session.checked.basisValid && !resultHit,
    taintedSourceIds: [...new Set([...session.checked.taintedSourceIds, ...removedIds])],
  } : undefined;
  const exitFlow = (questionsHit && (session.step === "questions" || session.step === "checkpoint"))
    || (stoppedHit && session.step === "stopped");
  const nextStep = exitFlow ? (session.result ? "result" : "idea") : session.step;
  const shouldAbortInFlight = session.inFlight !== undefined;
  return {
    shouldAbortInFlight,
    session: {
      ...session,
      step: nextStep,
      ...(questionsHit ? {
        questions: [],
        questionsSourceIds: [],
        answerDrafts: {},
        checkpoint: undefined,
        currentTurnId: undefined,
        exploreGroup: undefined,
        reviseGroup: undefined,
        pendingRevision: undefined,
      } : {}),
      ...(stoppedHit ? {
        stopped: undefined,
        stoppedSourceIds: [],
        exploreGroup: undefined,
        reviseGroup: undefined,
        pendingRevision: undefined,
      } : {}),
      auth: {
        ...session.auth,
        chatAuthorizedTarget: remainingChat.length > 0 ? session.auth.chatAuthorizedTarget : undefined,
        chatSnapshotId: remainingChat.length > 0 ? session.auth.chatSnapshotId : undefined,
        chatFragments: remainingChat,
        revokedSourceIds,
        revokedSnapshotIds,
        version: nextAuthVersion,
      },
      evidence: nextEvidence,
      brief: briefHit ? undefined : session.brief,
      briefTainted: session.briefTainted || briefHit,
      result: nextResult,
      pendingOverwrite: nextPendingOverwrite,
      undo: nextUndo,
      checked: nextChecked,
      inFlight: undefined,
      lastFailure: undefined,
      revision: bumpRevision(session),
    },
  };
}

export function reauthorizeDraftBody(
  session: DraftWorkspaceSession,
  body: string,
  target: DraftTarget,
): { readonly ok: true; readonly session: DraftWorkspaceSession } | { readonly ok: false; readonly code: "invalid-input" | "target-stale" } {
  if (!session.result || isBlank(body)) return { ok: false, code: "invalid-input" };
  const current = session.auth.target;
  if (!current
    || current.provider !== target.provider
    || current.model !== target.model
    || current.bindingVersion !== target.bindingVersion) {
    return { ok: false, code: "target-stale" };
  }
  const nextAuthVersion = session.auth.version + 1;
  return {
    ok: true,
    session: {
      ...session,
      body,
      auth: { ...session.auth, version: nextAuthVersion },
      result: {
        ...session.result,
        reauthorizedFor: { body, target: { ...target }, authVersion: nextAuthVersion },
      },
      revision: bumpRevision(session),
    },
  };
}

export function projectDraftTurnPayload(session: DraftWorkspaceSession, intent: DraftTurnIntent): DraftTurnPreparation {
  return prepareDraftTurn(session, intent);
}

export type DraftCheckPreparation =
  | { readonly ok: true; readonly request: DraftCheckRequest; readonly hasRevocableOrDerived: boolean }
  | DraftPrepareError;

export function projectDraftCheckPayload(session: DraftWorkspaceSession): DraftCheckPreparation {
  const target = session.auth.target;
  if (!target) return { ok: false, code: "not-configured" };
  if (!session.result || isBlank(session.body)) return { ok: false, code: "invalid-input" };
  if (hasUnreauthorizedTaint(session, target, session.body)) return { ok: false, code: "reauth-required" };
  if (isBlank(session.effectiveIdea)) return { ok: false, code: "invalid-input" };

  const allowedIds = new Set<string>(["idea"]);
  const basis: DraftCheckRequest["basis"] = { idea: session.effectiveIdea };
  const trimmedExecutor = session.executor.trim();
  if (trimmedExecutor) {
    if (trimmedExecutor.length > DRAFT_LIMITS.executor) return { ok: false, code: "input-limit" };
    basis.executor = trimmedExecutor;
    allowedIds.add("executor");
  }
  const evidenceWire: DraftEvidence[] = [];
  for (const record of session.evidence) {
    const wire = evidenceToWire(record);
    if (!wire) continue;
    evidenceWire.push(wire);
    allowedIds.add(wire.id);
  }
  if (evidenceWire.length > DRAFT_LIMITS.evidence) return { ok: false, code: "input-limit" };
  if (evidenceWire.length > 0) basis.evidence = evidenceWire;
  const brief = !session.briefTainted && session.result.basisValid
    ? projectBriefForIds(session.result.basis, allowedIds)
    : undefined;
  if (brief) basis.brief = brief;
  const request: DraftCheckRequest = { target, body: session.body, basis };
  if (draftJsonBytes(request) > MAX_REQUEST_BODY_BYTES) return { ok: false, code: "input-limit" };
  const hasRevocableOrDerived = hasRevocableOrDerivedContent(session);
  return { ok: true, request, hasRevocableOrDerived };
}

export type DraftRefinePreparation =
  | { readonly ok: true; readonly request: DraftRefineRequest; readonly hasRevocableOrDerived: boolean }
  | DraftPrepareError;

export function projectDraftRefinePayload(session: DraftWorkspaceSession): DraftRefinePreparation {
  const target = session.auth.target;
  if (!target) return { ok: false, code: "not-configured" };
  if (isBlank(session.body)) return { ok: false, code: "invalid-input" };
  if (hasUnreauthorizedTaint(session, target, session.body)) return { ok: false, code: "reauth-required" };
  const request: DraftRefineRequest = { target, body: session.body };
  if (draftJsonBytes(request) > MAX_REQUEST_BODY_BYTES) return { ok: false, code: "input-limit" };
  const hasRevocableOrDerived = hasRevocableOrDerivedContent(session);
  return { ok: true, request, hasRevocableOrDerived };
}

// ── T2.2 多聊天工作区注册表与 20 MiB 页面预算 ──────────────────────────────

export interface DraftWorkspaceStore {
  readonly byKey: Readonly<Record<string, DraftWorkspaceSession>>;
}

export type DraftWorkspaceStoreResult =
  | { readonly ok: true; readonly store: DraftWorkspaceStore }
  | { readonly ok: false; readonly code: "invalid-input" | "input-limit"; readonly reason: "missing-scope" | "page-budget-exceeded"; readonly store: DraftWorkspaceStore };

function scopeKey(scope: Pick<DraftScope, "instanceId" | "chatId">): string | undefined {
  if (!scope.instanceId?.trim() || !scope.chatId?.trim()) return undefined;
  return JSON.stringify([scope.instanceId, scope.chatId]);
}

export function createDraftWorkspaceStore(): DraftWorkspaceStore {
  return { byKey: {} };
}

export function compactWorkspaceSnapshot(session: DraftWorkspaceSession): DraftWorkspaceSession {
  return {
    ...session,
    inFlight: undefined,
    lastFailure: undefined,
    search: session.search?.status === "found" ? session.search : undefined,
    checked: session.checked && session.checked.basisValid ? session.checked : undefined,
  };
}

function deduplicatedForBudget(session: DraftWorkspaceSession): unknown {
  return {
    ...session,
    ...(session.effectiveIdea === session.idea ? { effectiveIdea: undefined } : {}),
    ...(session.composerBaseline === session.idea ? { composerBaseline: undefined } : {}),
    ...(session.result && session.body === session.result.modelBody ? { body: undefined } : {}),
    ...(session.result && session.brief === session.result.brief ? { brief: undefined } : {}),
    ...(session.result ? {
      result: {
        ...session.result,
        ...(session.result.brief === session.result.basis ? { brief: undefined } : {}),
      },
    } : {}),
    ...(session.undo && session.undo.previousBrief === session.undo.previousResult.brief ? {
      undo: { ...session.undo, previousBrief: undefined },
    } : {}),
  };
}

export function putWorkspace(store: DraftWorkspaceStore, session: DraftWorkspaceSession): DraftWorkspaceStoreResult {
  const key = scopeKey(session.scope);
  if (!key) return { ok: false, code: "invalid-input", reason: "missing-scope", store };
  const compacted = compactWorkspaceSnapshot(session);
  const candidateByKey = { ...store.byKey, [key]: compacted };
  if (!draftPageFits(Object.values(candidateByKey).map(deduplicatedForBudget))) {
    // Never auto-evict other chats' unfinished drafts.
    return { ok: false, code: "input-limit", reason: "page-budget-exceeded", store };
  }
  return { ok: true, store: { byKey: candidateByKey } };
}

export function getWorkspace(store: DraftWorkspaceStore, scope: Pick<DraftScope, "instanceId" | "chatId">): DraftWorkspaceSession | undefined {
  const key = scopeKey(scope);
  return key ? store.byKey[key] : undefined;
}

export function abandonWorkspace(store: DraftWorkspaceStore, scope: Pick<DraftScope, "instanceId" | "chatId">): DraftWorkspaceStore {
  const key = scopeKey(scope);
  if (!key || !(key in store.byKey)) return store;
  const next = { ...store.byKey };
  delete next[key];
  return { byKey: next };
}

export function deleteChatWorkspace(store: DraftWorkspaceStore, scope: Pick<DraftScope, "instanceId" | "chatId">): DraftWorkspaceStore {
  return abandonWorkspace(store, scope);
}

export function disposeInstanceWorkspaces(store: DraftWorkspaceStore, instanceId: string): DraftWorkspaceStore {
  if (!instanceId.trim()) return store;
  const next: Record<string, DraftWorkspaceSession> = {};
  for (const [key, ws] of Object.entries(store.byKey)) {
    if (ws.scope.instanceId !== instanceId) next[key] = ws;
  }
  return { byKey: next };
}

// ── 唯一视图投影（供 ai-panel-session 只读消费） ─────────────────────────────

export type DraftWorkspaceView =
  | { readonly screen: "idea"; readonly idea: string; readonly roundCount: number; readonly hasTarget: boolean; readonly hasResult: boolean; readonly busy: boolean }
  | { readonly screen: "questions"; readonly questions: readonly ShownDraftQuestion[]; readonly answerDrafts: Readonly<Record<string, DraftAnswerDraft>>; readonly roundCount: number; readonly inExplore: boolean; readonly inRevise: boolean; readonly busy: boolean }
  | { readonly screen: "checkpoint"; readonly afterRound: number; readonly stagedCount: number; readonly roundCount: number; readonly busy: boolean }
  | { readonly screen: "stopped"; readonly origin: "answer" | "correct" | "explore"; readonly reason: string; readonly roundCount: number; readonly busy: boolean }
  | {
      readonly screen: "result";
      readonly body: string;
      readonly feedback: string;
      readonly roundCount: number;
      readonly generationId?: string;
      readonly diverged: boolean;
      readonly viewingOldDraft: boolean;
      readonly canUndo: boolean;
      readonly checkStale: boolean;
      readonly hasPendingOverwrite: boolean;
      readonly hasPendingUndoConfirm: boolean;
      readonly busy: boolean;
    };

export function projectDraftWorkspaceView(session: DraftWorkspaceSession): DraftWorkspaceView {
  const busy = session.inFlight !== undefined;
  switch (session.step) {
    case "idea":
      return {
        screen: "idea",
        idea: session.idea,
        roundCount: session.roundCount,
        hasTarget: session.auth.target !== undefined,
        hasResult: session.result !== undefined,
        busy,
      };
    case "questions":
      return {
        screen: "questions",
        questions: session.questions,
        answerDrafts: session.answerDrafts,
        roundCount: session.roundCount,
        inExplore: session.exploreGroup !== undefined,
        inRevise: session.pendingRevision !== undefined,
        busy,
      };
    case "checkpoint":
      return {
        screen: "checkpoint",
        afterRound: session.checkpoint?.afterRound ?? session.roundCount,
        stagedCount: session.checkpoint?.stagedQuestions.length ?? 0,
        roundCount: session.roundCount,
        busy,
      };
    case "stopped":
      return {
        screen: "stopped",
        origin: session.stopped?.origin ?? "answer",
        reason: session.stopped?.reason ?? "",
        roundCount: session.roundCount,
        busy,
      };
    case "result":
      return {
        screen: "result",
        body: session.body,
        feedback: session.feedback,
        roundCount: session.roundCount,
        generationId: session.result?.generationId,
        diverged: session.result !== undefined && session.result.requirementsRevision !== session.requirementsRevision,
        viewingOldDraft: session.viewingOldDraft,
        canUndo: session.undo !== undefined,
        checkStale: isWorkspaceCheckStale(session),
        hasPendingOverwrite: session.pendingOverwrite !== undefined,
        hasPendingUndoConfirm: session.pendingUndoConfirm === true,
        busy,
      };
  }
}
