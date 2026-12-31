/**
 * Pure exploration, checkpoint, brief summary, history folding, correction
 * impact preview, and old-draft diff projections for Ticket 08 (U1–U3).
 *
 * No React, DOM, or DSH imports; all logic runs directly under `node --test`.
 */
import type { ConstraintWarning } from "../../draft-constraints.ts";
import type { DraftBrief, DraftCorrection } from "../../types.ts";
import {
  inspectDraftConflicts,
  type DraftConflictReport,
  type DraftReviewItem,
  type DraftSourceRecord,
  type DraftTurnIntent,
  type DraftWorkspaceSession,
  type EvidenceRecord,
  type EvidenceStatus,
} from "./draft-session.ts";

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

export function hasUnsubmittedQuestionDraft(ws: DraftWorkspaceSession): boolean {
  if (ws.step !== "questions") return false;
  for (const q of ws.questions) {
    const draft = ws.answerDrafts[q.id];
    if (!draft) continue;
    if (draft.text.trim().length > 0) return true;
    if (q.type !== "text" && draft.selected.some((opt) => q.options.includes(opt))) return true;
  }
  return false;
}

export interface QuestionControlItem {
  readonly id: string;
  readonly selected: readonly string[];
  readonly text: string;
  readonly hasValidAnswer: boolean;
}

export interface QuestionControlsProjection {
  readonly items: readonly QuestionControlItem[];
  readonly hasAnyAnswer: boolean;
  readonly canContinue: boolean;
  readonly canGenerateDirect: boolean;
  readonly mayGenerateNotice: "explore" | "revise" | "initial";
}

export function projectQuestionControls(
  ws: DraftWorkspaceSession,
  canSubmitSmart: boolean,
  canSubmitDirect: boolean,
): QuestionControlsProjection {
  const items: QuestionControlItem[] = ws.questions.map((q) => {
    const draft = ws.answerDrafts[q.id] ?? { selected: [], text: "" };
    const selected = q.type === "text"
      ? []
      : draft.selected.filter((opt) => q.options.includes(opt));
    const trimmed = draft.text.trim();
    const hasValidAnswer = q.type === "text"
      ? trimmed.length > 0
      : selected.length > 0 || trimmed.length > 0;
    return { id: q.id, selected, text: draft.text, hasValidAnswer };
  });
  const hasAnyAnswer = items.some((item) => item.hasValidAnswer);
  const mayGenerateNotice = ws.exploreGroup
    ? "explore"
    : ws.pendingRevision
      ? "revise"
      : "initial";
  return {
    items,
    hasAnyAnswer,
    canContinue: canSubmitSmart && hasAnyAnswer,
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
    readonly conflicts: DraftConflictReport;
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
  readonly defaultExpanded: {
    readonly understanding: true;
    readonly attention: true;
    readonly confirmed: false;
    readonly assumptionsAndMissing: false;
    readonly toVerify: false;
    readonly sources: false;
    readonly history: false;
  };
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
  warnings: readonly ConstraintWarning[],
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
  const conflicts: DraftConflictReport = ws.result
    ? inspectDraftConflicts(ws, inspectedBody)
    : { hardConflicts: [], reviewNeeded: [] };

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
    || conflicts.hardConflicts.length > 0
    || conflicts.reviewNeeded.length > 0
    || warnings.length > 0;

  return {
    status,
    understanding,
    attention: {
      pendingItems,
      stagedQuestions,
      reviewItems,
      conflicts,
      warnings,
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
    defaultExpanded: {
      understanding: true,
      attention: true,
      confirmed: false,
      assumptionsAndMissing: false,
      toVerify: false,
      sources: false,
      history: false,
    },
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
  if (ws.executor.trim()) {
    targets.push({ id: "executor", kind: "executor", label: ws.executor, text: ws.executor, selected: [] });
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
  readonly preservesRoundCount: boolean;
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
    preservesRoundCount: ws.roundCount > 0,
  };
}

export interface OldDraftDiffProjection {
  readonly diverged: boolean;
  readonly oldGoal: string | null;
  readonly oldDeliverable: string | null;
  readonly currentGoal: string | null;
  readonly currentDeliverable: string | null;
  readonly supersededItems: readonly EvidenceRecord[];
  readonly needsReviewItems: readonly EvidenceRecord[];
  readonly newCorrections: readonly EvidenceRecord[];
  readonly conflicts: DraftConflictReport;
  readonly reauthRequired: boolean;
  readonly canAdopt: boolean;
}

export function projectOldDraftDiff(ws: DraftWorkspaceSession): OldDraftDiffProjection {
  const result = ws.result;
  const diverged = result !== undefined && result.requirementsRevision !== ws.requirementsRevision;
  const conflicts: DraftConflictReport = result
    ? inspectDraftConflicts(ws, result.modelBody)
    : { hardConflicts: [], reviewNeeded: [] };
  const reauthRequired = (() => {
    if (!result || result.taintedSourceIds.length === 0) return false;
    const revoked = new Set(ws.auth.revokedSourceIds);
    if (!result.taintedSourceIds.some((id) => revoked.has(id))) return false;
    const target = ws.auth.target;
    const reauth = result.reauthorizedFor;
    if (!target || !reauth) return true;
    return reauth.body !== result.modelBody
      || reauth.authVersion !== ws.auth.version
      || reauth.target.provider !== target.provider
      || reauth.target.model !== target.model
      || reauth.target.bindingVersion !== target.bindingVersion;
  })();
  const supersededItems = ws.evidence.filter((ev) => ev.status === "superseded");
  const needsReviewItems = ws.evidence.filter((ev) => ev.status === "needs-review");
  const newCorrections = ws.evidence.filter((ev) => ev.origin === "correction" && ev.status === "active");

  return {
    diverged,
    oldGoal: result?.basisValid ? result.basis.goal : null,
    oldDeliverable: result?.basisValid ? result.basis.deliverable : null,
    currentGoal: ws.brief ? ws.brief.goal : null,
    currentDeliverable: ws.brief ? ws.brief.deliverable : null,
    supersededItems,
    needsReviewItems,
    newCorrections,
    conflicts,
    reauthRequired,
    canAdopt: result !== undefined && conflicts.hardConflicts.length === 0 && !reauthRequired,
  };
}
