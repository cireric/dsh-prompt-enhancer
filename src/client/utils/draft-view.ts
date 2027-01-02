/**
 * Pure view projections and testable UI decisions for the draft workspace
 * (`PromptDraftForm.tsx`): round badges, question controls, brief summary,
 * history folding, correction impact preview, old-draft diff, reference editor
 * projection, receiver status, step title, result action gates, and Escape
 * priority chain.
 *
 * No React, DOM, or DSH imports; all logic runs directly under `node --test`.
 */
import type { ConstraintViolation, ConstraintWarning } from "../../draft-constraints.ts";
import { DRAFT_LIMITS } from "../../draft-limits.ts";
import type { DraftBrief, DraftCorrection } from "../../types.ts";
import {
  effectiveExecutorOf,
  inspectDraftConflicts,
  needsBodyReauthorization,
  type DraftReferenceRecord,
  type DraftReviewItem,
  type DraftSourceRecord,
  type DraftTurnIntent,
  type DraftWorkspaceSession,
  type DraftWorkspaceStep,
  type EvidenceRecord,
  type EvidenceStatus,
} from "./draft-session.ts";
import {
  isDraftReceiverReady,
  type DraftHostViewKind,
  type DraftTargetProbeState,
  type DraftWorkspaceHostSnapshot,
} from "./draft-workspace-host.ts";
import type { PromptEnhancerKey } from "./i18n.ts";

export interface RoundBadge {
  readonly kind: "active" | "completed";
  readonly round: number;
}

export function projectRoundBadge(ws: DraftWorkspaceSession): RoundBadge | null {
  if (ws.step === "questions") {
    return { kind: "active", round: ws.roundCount + 1 };
  }
  if (ws.step === "checkpoint") {
    return { kind: "completed", round: ws.roundCount > 0 ? ws.roundCount : (ws.checkpoint?.afterRound ?? 0) };
  }
  return ws.roundCount > 0 ? { kind: "completed", round: ws.roundCount } : null;
}

export function projectStoppedDirectIntent(ws: DraftWorkspaceSession): DraftTurnIntent {
  if (ws.stopped?.origin === "answer") return { action: "answer", mode: "direct" };
  if (ws.pendingRevision) return { action: "revise", mode: "direct" };
  if (ws.result) return { action: "regenerate", mode: "direct" };
  return { action: "start", mode: "direct" };
}

function hasUnsubmittedQuestionDraft(ws: DraftWorkspaceSession): boolean {
  if (ws.step !== "questions") return false;
  for (const q of ws.questions) {
    const draft = ws.answerDrafts[q.id];
    if (!draft) continue;
    if (draft.text.trim().length > 0) return true;
    if (q.type !== "text" && draft.selected.some((opt) => q.options.includes(opt))) return true;
  }
  return false;
}

export interface QuestionControlsProjection {
  readonly canContinue: boolean;
  readonly canGenerateDirect: boolean;
  readonly mayGenerateNotice: "explore" | "revise" | "initial";
}

export function projectQuestionControls(
  ws: DraftWorkspaceSession,
  canSubmitSmart: boolean,
  canSubmitDirect: boolean,
): QuestionControlsProjection {
  const mayGenerateNotice = ws.exploreGroup
    ? "explore"
    : ws.pendingRevision
      ? "revise"
      : "initial";
  return {
    canContinue: canSubmitSmart && hasUnsubmittedQuestionDraft(ws),
    canGenerateDirect: canSubmitDirect,
    mayGenerateNotice,
  };
}

export type BriefSummaryStatus =
  | "tainted"
  | "pending-analysis"
  | "diverged"
  | "body-edited"
  | "current";

export interface BriefUnderstanding {
  readonly goal: string;
  readonly deliverable: string;
  readonly stage: DraftBrief["stage"];
  readonly isGenerationBasis: boolean;
}

export interface ConfirmedEvidenceItem {
  readonly id: string;
  readonly origin: Exclude<EvidenceRecord["origin"], "feedback">;
  readonly question?: string;
  readonly selected: readonly string[];
  readonly text: string;
  readonly hard: boolean;
  readonly tightenedRestriction: boolean;
}

export interface BriefSummaryProjection {
  readonly status: BriefSummaryStatus;
  readonly understanding: BriefUnderstanding | null;
  readonly attention: {
    readonly pendingItems: readonly DraftBrief["items"][number][];
    readonly stagedQuestions: ReadonlyArray<{ readonly question: string; readonly impact: string }>;
    readonly reviewItems: readonly DraftReviewItem[];
    readonly violations: readonly ConstraintViolation[];
    readonly warnings: readonly ConstraintWarning[];
    readonly diverged: boolean;
    readonly hasItems: boolean;
  };
  readonly confirmed: readonly ConfirmedEvidenceItem[];
  readonly assumptionsAndMissing: {
    readonly briefItems: readonly DraftBrief["items"][number][];
    readonly assumptions: readonly string[];
    readonly missingInputs: readonly string[];
  };
  readonly toVerify: readonly string[];
  readonly sources: readonly DraftSourceRecord[];
}

const CONFIRMED_ORIGINS = new Set<EvidenceRecord["origin"]>([
  "answer",
  "confirmation",
  "requirement",
  "rejection",
  "correction",
]);

function isEditableEvidence(ev: EvidenceRecord): boolean {
  return ev.status === "active" && ev.origin !== "feedback" && !ev.tightenedRestriction;
}

export function projectBriefSummary(
  ws: DraftWorkspaceSession,
  opts?: { readonly hasPendingCorrectionDraft?: boolean },
): BriefSummaryProjection {
  const diverged = ws.result !== undefined && ws.result.requirementsRevision !== ws.requirementsRevision;
  const bodyEdited = ws.step === "result" && ws.result !== undefined && ws.body !== ws.result.modelBody;
  const pendingAnalysis = opts?.hasPendingCorrectionDraft === true
    || hasUnsubmittedQuestionDraft(ws)
    || (!ws.brief && ws.idea.trim() !== "");

  const status: BriefSummaryStatus = ws.briefTainted
    ? "tainted"
    : pendingAnalysis
      ? "pending-analysis"
      : diverged
        ? "diverged"
        : bodyEdited
          ? "body-edited"
          : "current";

  const activeBrief: DraftBrief | undefined = ws.viewingOldDraft && ws.result
    ? (ws.result.basisValid ? ws.result.basis : undefined)
    : (ws.brief ?? (ws.result?.basisValid ? ws.result.brief : undefined));

  const isGenerationBasis = ws.viewingOldDraft && ws.result !== undefined
    ? true
    : ws.step === "result" && ws.result !== undefined && !diverged;

  const understanding: BriefUnderstanding | null = activeBrief
    ? {
        goal: activeBrief.goal,
        deliverable: activeBrief.deliverable,
        stage: activeBrief.stage,
        isGenerationBasis,
      }
    : null;

  const pendingItems = activeBrief
    ? activeBrief.items.filter((item) => item.kind === "pending")
    : [];
  const otherBriefItems = activeBrief
    ? activeBrief.items.filter((item) => item.kind !== "pending")
    : [];

  const stagedQuestions = ws.step === "checkpoint" && ws.checkpoint
    ? ws.checkpoint.stagedQuestions.map((q) => ({ question: q.question, impact: q.impact }))
    : [];

  const reviewItems: DraftReviewItem[] = [...ws.reviewItems];
  const seenReviewIds = new Set(reviewItems.map((item) => item.sourceId));
  for (const ev of ws.evidence) {
    if (ev.status === "needs-review" && !seenReviewIds.has(ev.id)) {
      reviewItems.push({ sourceId: ev.id, reason: ev.reviewReason ?? "needs-review" });
      seenReviewIds.add(ev.id);
    }
  }

  const inspectedBody = ws.viewingOldDraft && ws.result ? ws.result.modelBody : ws.body;
  const constraintCheck = ws.result
    ? inspectDraftConflicts(ws, inspectedBody)
    : { ok: true, violations: [] as readonly ConstraintViolation[], warnings: [] as readonly ConstraintWarning[] };
  const resultWarnings = ws.result?.warnings ?? [];
  const mergedWarnings: ConstraintWarning[] = [];
  const seenWarnings = new Set<string>();
  for (const w of [...resultWarnings, ...constraintCheck.warnings]) {
    const key = `${w.code}:${w.sourceId}`;
    if (!seenWarnings.has(key)) {
      seenWarnings.add(key);
      mergedWarnings.push(w);
    }
  }

  const confirmed: ConfirmedEvidenceItem[] = [];
  for (const ev of ws.evidence) {
    if (ev.status !== "active" || !CONFIRMED_ORIGINS.has(ev.origin)) continue;
    confirmed.push({
      id: ev.id,
      origin: ev.origin as Exclude<EvidenceRecord["origin"], "feedback">,
      ...(ev.question !== undefined ? { question: ev.question } : {}),
      selected: ev.selected ? [...ev.selected] : [],
      text: ev.effectiveText ?? ev.text,
      hard: ev.hard === true,
      tightenedRestriction: ev.tightenedRestriction === true,
    });
  }

  const assumptions = ws.result?.assumptions ?? [];
  const missingInputs = ws.result?.missingInputs ?? [];
  const toVerify = ws.result?.toVerify ?? [];

  const hasItems = diverged
    || pendingItems.length > 0
    || stagedQuestions.length > 0
    || reviewItems.length > 0
    || constraintCheck.violations.length > 0
    || mergedWarnings.length > 0;

  return {
    status,
    understanding,
    attention: {
      pendingItems,
      stagedQuestions,
      reviewItems,
      violations: constraintCheck.violations,
      warnings: mergedWarnings,
      diverged,
      hasItems,
    },
    confirmed,
    assumptionsAndMissing: {
      briefItems: otherBriefItems,
      assumptions,
      missingInputs,
    },
    toVerify,
    sources: ws.sources,
  };
}

export interface HistoryEntry {
  readonly id: string;
  readonly origin: EvidenceRecord["origin"];
  readonly status: EvidenceStatus;
  readonly question?: string;
  readonly selected: readonly string[];
  readonly originalText: string;
  readonly effectiveText?: string;
  readonly round?: number;
  readonly turnId?: string;
  readonly supersededBy?: string;
  readonly reviewReason?: string;
  readonly replaces?: DraftCorrection["replaces"];
  readonly canEdit: boolean;
}

export interface HistoryGroupsProjection {
  readonly rounds: ReadonlyArray<{ readonly round: number; readonly items: readonly HistoryEntry[] }>;
  readonly otherEntries: readonly HistoryEntry[];
  readonly totalCount: number;
}

function toHistoryEntry(ev: EvidenceRecord): HistoryEntry {
  return {
    id: ev.id,
    origin: ev.origin,
    status: ev.status,
    ...(ev.question !== undefined ? { question: ev.question } : {}),
    selected: ev.selected ? [...ev.selected] : [],
    originalText: ev.text,
    ...(ev.effectiveText !== undefined ? { effectiveText: ev.effectiveText } : {}),
    ...(ev.round !== undefined ? { round: ev.round } : {}),
    ...(ev.turnId !== undefined ? { turnId: ev.turnId } : {}),
    ...(ev.supersededBy !== undefined ? { supersededBy: ev.supersededBy } : {}),
    ...(ev.reviewReason !== undefined ? { reviewReason: ev.reviewReason } : {}),
    ...(ev.replaces !== undefined ? { replaces: ev.replaces } : {}),
    canEdit: isEditableEvidence(ev),
  };
}

export function projectHistoryGroups(ws: DraftWorkspaceSession): HistoryGroupsProjection {
  const byRound = new Map<number, HistoryEntry[]>();
  const otherEntries: HistoryEntry[] = [];

  for (const ev of ws.evidence) {
    const entry = toHistoryEntry(ev);
    if (ev.origin === "answer") {
      const round = ev.round ?? 0;
      const list = byRound.get(round) ?? [];
      list.push(entry);
      byRound.set(round, list);
    } else {
      otherEntries.push(entry);
    }
  }

  const rounds = [...byRound.entries()]
    .sort(([a], [b]) => a - b)
    .map(([round, items]) => ({ round, items }));

  return {
    rounds,
    otherEntries,
    totalCount: ws.evidence.length,
  };
}

export interface CorrectionTarget {
  readonly id: string;
  readonly kind: "idea" | "executor" | EvidenceRecord["origin"];
  readonly label: string;
  readonly text: string;
  readonly selected: readonly string[];
}

export function projectCorrectionTargets(ws: DraftWorkspaceSession): readonly CorrectionTarget[] {
  const targets: CorrectionTarget[] = [];
  if (ws.effectiveIdea.trim()) {
    targets.push({ id: "idea", kind: "idea", label: ws.effectiveIdea, text: ws.effectiveIdea, selected: [] });
  }
  const exec = effectiveExecutorOf(ws);
  if (exec.trim()) {
    targets.push({ id: "executor", kind: "executor", label: exec, text: exec, selected: [] });
  }
  for (const ev of ws.evidence) {
    if (!isEditableEvidence(ev)) continue;
    const text = ev.effectiveText ?? ev.text;
    const selected = ev.selected ? [...ev.selected] : [];
    const display = [selected.join(" / "), text].filter(Boolean).join(" · ");
    targets.push({
      id: ev.id,
      kind: ev.origin,
      label: ev.question ? `${ev.question}: ${display}` : display,
      text,
      selected,
    });
  }
  return targets;
}

export interface CorrectionImpactPreview {
  readonly target: CorrectionTarget | null;
  readonly directlyAffected: readonly EvidenceRecord[];
  readonly subsequentAnswers: readonly EvidenceRecord[];
  readonly willDivergeFromDraft: boolean;
}

export function previewCorrectionImpact(ws: DraftWorkspaceSession, targetId: string): CorrectionImpactPreview {
  const targets = projectCorrectionTargets(ws);
  const target = targets.find((item) => item.id === targetId) ?? null;

  const coReferenced = new Set<string>();
  if (target && ws.brief) {
    for (const item of ws.brief.items) {
      if (item.sourceIds.includes(targetId)) {
        for (const sid of item.sourceIds) {
          if (sid !== targetId) coReferenced.add(sid);
        }
      }
    }
  }

  const targetIndex = ws.evidence.findIndex((ev) => ev.id === targetId);
  const targetRound = targetIndex >= 0 ? ws.evidence[targetIndex].round : undefined;

  const directlyAffected: EvidenceRecord[] = [];
  const affectedIds = new Set<string>();
  for (const ev of ws.evidence) {
    if (ev.id === targetId || ev.status !== "active" || ev.origin === "rejection" || ev.tightenedRestriction) continue;
    if (ev.dependsOn?.includes(targetId) || coReferenced.has(ev.id)) {
      directlyAffected.push(ev);
      affectedIds.add(ev.id);
    }
  }

  const subsequentAnswers: EvidenceRecord[] = [];
  if (target) {
    for (let i = 0; i < ws.evidence.length; i++) {
      const ev = ws.evidence[i];
      if (ev.id === targetId || ev.status !== "active" || ev.origin !== "answer" || affectedIds.has(ev.id)) continue;
      const isLater = targetIndex === -1
        ? true
        : targetRound !== undefined && ev.round !== undefined
          ? ev.round > targetRound || (ev.round === targetRound && i > targetIndex)
          : i > targetIndex;
      if (isLater) subsequentAnswers.push(ev);
    }
  }

  return {
    target,
    directlyAffected,
    subsequentAnswers,
    willDivergeFromDraft: ws.result !== undefined,
  };
}

export interface OldDraftDiffProjection {
  readonly diverged: boolean;
  readonly oldGoal: string | null;
  readonly oldDeliverable: string | null;
  readonly currentGoal: string | null;
  readonly currentDeliverable: string | null;
  readonly violations: readonly ConstraintViolation[];
  readonly reauthRequired: boolean;
  readonly canAdopt: boolean;
}

export function projectOldDraftDiff(ws: DraftWorkspaceSession): OldDraftDiffProjection {
  const result = ws.result;
  const diverged = result !== undefined && result.requirementsRevision !== ws.requirementsRevision;
  const violations = result ? inspectDraftConflicts(ws, result.modelBody).violations : [];
  const reauthRequired = result !== undefined && needsBodyReauthorization(ws, result.modelBody);

  return {
    diverged,
    oldGoal: result?.basisValid ? result.basis.goal : null,
    oldDeliverable: result?.basisValid ? result.basis.deliverable : null,
    currentGoal: ws.brief ? ws.brief.goal : null,
    currentDeliverable: ws.brief ? ws.brief.deliverable : null,
    violations,
    reauthRequired,
    canAdopt: result !== undefined && violations.length === 0 && !reauthRequired,
  };
}

// ── Reauthorization scope summary ───────────────────────────────────────────

export interface ReauthScopeSummary {
  readonly revokedChatCount: number;
  readonly revokedEvidenceCount: number;
  readonly briefExcluded: boolean;
}

export function projectReauthScopeSummary(ws: DraftWorkspaceSession): ReauthScopeSummary {
  return {
    revokedChatCount: ws.auth.revokedSourceIds.length,
    revokedEvidenceCount: ws.evidence.filter((ev) => ev.status === "revoked").length,
    briefExcluded: ws.briefTainted || (ws.result !== undefined && !ws.result.basisValid),
  };
}

// ── Reference material editor projection ────────────────────────────────────

export interface ReferenceEditorProjection {
  readonly rows: readonly DraftReferenceRecord[];
  readonly nonEmptyCount: number;
  readonly totalChars: number;
  readonly exceedsLimit: boolean;
  readonly canAdd: boolean;
}

export function projectReferenceEditor(ws: Pick<DraftWorkspaceSession, "references">): ReferenceEditorProjection {
  const rows: readonly DraftReferenceRecord[] = ws.references.length > 0
    ? ws.references
    : [{ id: "ref1", purpose: "background", text: "" }];
  const nonEmptyCount = ws.references.filter((r) => r.text.trim().length > 0).length;
  const totalChars = rows.reduce((sum, r) => sum + r.text.length, 0);
  const exceedsLimit = totalChars > DRAFT_LIMITS.references;
  return {
    rows,
    nonEmptyCount,
    totalChars,
    exceedsLimit,
    canAdd: totalChars < DRAFT_LIMITS.references,
  };
}

// ── Receiver status & step title ────────────────────────────────────────────

export type ReceiverStatusProjection =
  | { readonly kind: "target"; readonly text: string; readonly tone: "success" }
  | { readonly kind: "key"; readonly key: PromptEnhancerKey; readonly tone?: "warn" };

export function projectReceiverStatus(probe: DraftTargetProbeState): ReceiverStatusProjection {
  switch (probe.kind) {
    case "ready":
      return { kind: "target", text: `${probe.target.provider} / ${probe.target.model}`, tone: "success" };
    case "probing":
      return { kind: "key", key: "ai.draft.receiverProbing" };
    case "not-configured":
      return { kind: "key", key: "ai.draft.receiverNotConfigured", tone: "warn" };
    case "unavailable":
      return { kind: "key", key: probe.reason === "no-llm" ? "ai.code.noLlm" : "ai.code.route", tone: "warn" };
    case "incompatible":
      return { kind: "key", key: "ai.draft.error.versionIncompatible", tone: "warn" };
    case "stale":
      return { kind: "key", key: "ai.draft.error.targetStale", tone: "warn" };
    case "error":
      return { kind: "key", key: probe.errorKey, tone: "warn" };
    case "idle":
      return { kind: "key", key: "ai.draft.receiverSelect" };
  }
}

export function projectDraftStepTitle(
  snapshot: Pick<DraftWorkspaceHostSnapshot, "view" | "workspace">,
): PromptEnhancerKey {
  const { view, workspace: ws } = snapshot;
  if (view.kind === "report") return "ai.checkReport";
  if (view.kind === "template") return "ai.refined";
  if (view.kind === "error") return view.failedOperation === "check" ? "ai.check" : "ai.refine";
  if (view.saving) return "ai.saving";
  if (!ws) return "ai.draft.title";
  if (ws.step === "questions") return "ai.draft.stepQuestions";
  if (ws.step === "checkpoint") return "ai.draft.stepCheckpoint";
  if (ws.step === "stopped") return "ai.draft.stepStopped";
  if (ws.step === "result") return "ai.draft.result";
  return "ai.draft.title";
}

// ── Result action gates ─────────────────────────────────────────────────────

export interface ResultActionsProjection {
  readonly displayBody: string;
  readonly canCheck: boolean;
  readonly canRefine: boolean;
  readonly canCopyBody: boolean;
  readonly canApplyBody: boolean;
}

export function projectResultActions(
  snapshot: Pick<DraftWorkspaceHostSnapshot, "view" | "workspace" | "targetProbe">,
): ResultActionsProjection {
  const ws = snapshot.workspace;
  if (!ws) {
    return { displayBody: "", canCheck: false, canRefine: false, canCopyBody: false, canApplyBody: false };
  }
  const displayBody = ws.viewingOldDraft && ws.result ? ws.result.modelBody : ws.body;
  const receiverReady = isDraftReceiverReady(snapshot);
  const editableReady = !snapshot.view.waiting
    && !ws.viewingOldDraft
    && !ws.pendingOverwrite
    && !ws.pendingUndoConfirm
    && Boolean(ws.body.trim());
  const canCheck = receiverReady && editableReady;
  return {
    displayBody,
    canCheck,
    canRefine: canCheck,
    canCopyBody: !snapshot.view.waiting && Boolean(displayBody.trim()),
    canApplyBody: editableReady,
  };
}

// ── Escape key priority chain ───────────────────────────────────────────────

export interface DraftEscapeState {
  readonly saving: boolean;
  readonly fillTargetOpen: boolean;
  readonly composerApplyConfirm: boolean;
  readonly hasUndoConfirm: boolean;
  readonly viewKind: DraftHostViewKind;
  readonly step: DraftWorkspaceStep;
  readonly viewingOldDraft: boolean;
  readonly pickerOpen: boolean;
  readonly moreOpen: boolean;
  readonly correctionOpen: boolean;
  readonly examplesOpen: boolean;
  readonly chatPreviewOpen: boolean;
  readonly reauthPending: boolean;
  readonly contextOpen: boolean;
}

export type DraftEscapeAction =
  | "ignore"
  | "closeFillTarget"
  | "cancelComposerApply"
  | "cancelUndo"
  | "backToDraft"
  | "closePicker"
  | "closeMore"
  | "closeCorrection"
  | "closeExamples"
  | "cancelChatPreview"
  | "cancelReauth"
  | "closeContext"
  | "hideWorkspace";

export function resolveDraftEscapeAction(state: DraftEscapeState): DraftEscapeAction {
  if (state.saving) return "ignore";
  if (state.fillTargetOpen) return "closeFillTarget";
  if (state.composerApplyConfirm) return "cancelComposerApply";
  if (state.hasUndoConfirm) return "cancelUndo";
  if (state.viewKind === "report" || state.viewKind === "template" || state.viewKind === "error") {
    return "backToDraft";
  }
  if (state.viewKind !== "draft") return "hideWorkspace";
  if (state.pickerOpen) return "closePicker";
  if (state.step === "result" && !state.viewingOldDraft && state.moreOpen) return "closeMore";
  if (state.step !== "idea" && state.correctionOpen) return "closeCorrection";
  if (state.step === "idea" && state.examplesOpen) return "closeExamples";
  if (state.step === "idea" && state.contextOpen && state.chatPreviewOpen) return "cancelChatPreview";
  if (state.reauthPending) return "cancelReauth";
  if (state.step === "idea" && state.contextOpen) return "closeContext";
  return "hideWorkspace";
}
