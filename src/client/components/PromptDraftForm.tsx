import * as React from "react";
import type { TranslateNS } from "@deepseek-ai/dsh-client-ui-slots";
import { type ConstraintWarning, type HardRuleId, type LowConfidenceWarningCode } from "../../draft-constraints.ts";
import type { DraftBrief, PromptDraftSearchResult, PromptDraftSource } from "../../types.ts";
import { DRAFT_FEEDBACK_MAX_LENGTH } from "../../types.ts";
import { DRAFT_LIMITS } from "../../draft-limits.ts";
import { reasonOf } from "../../err-text.ts";
import { PromptCheckReport } from "./PromptCheckReport.tsx";
import { PromptTemplateResult } from "./PromptTemplateResult.tsx";
import { TemplateVariablesDialog } from "./TemplateVariablesDialog.tsx";
import { api, type AiSelectable } from "../utils/api.ts";
import type { DraftConfirmReason } from "../utils/composer-application.ts";
import { actions, button, dialogTitle, muted, primaryButton, select, textArea, textInput } from "../utils/dialog-style.ts";
import {
  previewCorrectionImpact,
  projectBriefSummary,
  projectCorrectionTargets,
  projectHistoryGroups,
  projectOldDraftDiff,
  projectQuestionControls,
  projectRoundBadge,
  projectStoppedDirectIntent,
  type BriefSummaryStatus,
  type HistoryEntry,
} from "../utils/draft-exploration-view.ts";
import {
  addReferenceDraft,
  initialReferenceDrafts,
  projectSendScopeSummary,
  referenceDraftStats,
  removeReferenceDraft,
  sameReferenceList,
  updateReferenceDraft,
  type ChatUnavailableReason,
} from "../utils/draft-chat-context.ts";
import {
  canApplyWorkspaceCheckSuggestion,
  canFillWorkspaceExample,
  isWorkspaceCheckStale,
  needsBodyReauthorization,
  type DraftReferenceRecord,
  type DraftTurnIntent,
  type DraftWorkspaceSession,
  type EvidenceStatus,
  type ShownDraftQuestion,
} from "../utils/draft-session.ts";
import {
  canSubmitDraftTurn,
  draftWorkspaceHost,
  isDraftReceiverReady,
  type DraftChatPreviewState,
  type DraftComposerApplyState,
  type DraftTargetProbeState,
  type DraftWorkspaceHostSnapshot,
} from "../utils/draft-workspace-host.ts";
import type { PromptEnhancerKey } from "../utils/i18n.ts";
import { modelOptions, providerOptions } from "../utils/settings-options.ts";
import { updateSettings, useSettings } from "../utils/settings-store.ts";
import { deriveTemplateRefinement } from "../utils/template-refine-session.ts";
import { TOKEN, TONE, overlayBase } from "../utils/theme.ts";

interface Props {
  t: TranslateNS<"prompt-enhancer">;
  snapshot: DraftWorkspaceHostSnapshot;
  confirmOpen: boolean;
}

interface CorrectionDraft {
  targetId: string;
  quote: string;
  text: string;
}

const REFERENCE_PURPOSES: ReadonlyArray<{ value: DraftReferenceRecord["purpose"]; label: PromptEnhancerKey }> = [
  { value: "background", label: "ai.draft.refPurpose.background" },
  { value: "fact", label: "ai.draft.refPurpose.fact" },
  { value: "style", label: "ai.draft.refPurpose.style" },
  { value: "spec", label: "ai.draft.refPurpose.spec" },
];

const EXAMPLES = [
  { titleKey: "ai.draft.example.writing", ideaKey: "ai.draft.example.writing.idea", tipKey: "ai.draft.example.writing.tip" },
  { titleKey: "ai.draft.example.debugging", ideaKey: "ai.draft.example.debugging.idea", tipKey: "ai.draft.example.debugging.tip" },
  { titleKey: "ai.draft.example.research", ideaKey: "ai.draft.example.research.idea", tipKey: "ai.draft.example.research.tip" },
] as const;

const SEARCH_NOTICES: Partial<Record<PromptDraftSearchResult["status"], PromptEnhancerKey>> = {
  unavailable: "ai.draft.searchUnavailable",
  empty: "ai.draft.searchEmpty",
  failed: "ai.draft.searchFailed",
};

const WARNING_KEYS: Record<LowConfidenceWarningCode, PromptEnhancerKey> = {
  "hard-constraint-paraphrased": "ai.draft.warning.hardConstraintParaphrased",
  "quote-summary-polarity-mismatch": "ai.draft.warning.quoteSummaryPolarityMismatch",
  "material-self-claimed-confirmation": "ai.draft.warning.materialSelfClaimedConfirmation",
  "unverified-inference-upgrade": "ai.draft.warning.unverifiedInferenceUpgrade",
};

const STAGE_KEYS: Record<DraftBrief["stage"], PromptEnhancerKey> = {
  explore: "ai.draft.stage.explore",
  decide: "ai.draft.stage.decide",
  plan: "ai.draft.stage.plan",
  execute: "ai.draft.stage.execute",
};

const ITEM_KIND_KEYS: Record<DraftBrief["items"][number]["kind"], PromptEnhancerKey> = {
  quote: "ai.draft.itemKind.quote",
  preference: "ai.draft.itemKind.preference",
  inference: "ai.draft.itemKind.inference",
  suggestion: "ai.draft.itemKind.suggestion",
  assumption: "ai.draft.itemKind.assumption",
  pending: "ai.draft.itemKind.pending",
  "rejection-proposal": "ai.draft.itemKind.rejectionProposal",
};

const STATUS_KEYS: Partial<Record<BriefSummaryStatus, PromptEnhancerKey>> = {
  "pending-analysis": "ai.draft.status.pendingAnalysis",
  diverged: "ai.draft.status.diverged",
  tainted: "ai.draft.status.tainted",
};

const HISTORY_STATUS_KEYS: Partial<Record<EvidenceStatus, PromptEnhancerKey>> = {
  superseded: "ai.draft.historyStatus.superseded",
  "needs-review": "ai.draft.historyStatus.needsReview",
  undone: "ai.draft.historyStatus.undone",
  revoked: "ai.draft.historyStatus.revoked",
};

const NOTICE_KEYS: Record<"explore" | "revise" | "initial", PromptEnhancerKey> = {
  explore: "ai.draft.exploreNotice",
  revise: "ai.draft.reviseNotice",
  initial: "ai.draft.initialNotice",
};

const APPLY_REASON_KEYS: Record<DraftConfirmReason, PromptEnhancerKey> = {
  "draft-changed": "ai.draft.applyReason.draftChanged",
  "rev-changed": "ai.draft.applyReason.revChanged",
  "entry-remounted": "ai.draft.applyReason.entryRemounted",
  "inline-refs-removed": "ai.draft.applyReason.inlineRefsRemoved",
  "approval-stale": "ai.draft.applyReason.approvalStale",
};

const HARD_RULE_KEYS: Record<HardRuleId, PromptEnhancerKey> = {
  "readonly-write-conflict": "ai.draft.rule.readonlyWrite",
  "offline-network-conflict": "ai.draft.rule.offlineNetwork",
  "rejected-path-revived": "ai.draft.rule.rejectedPath",
  "protected-placeholder-missing": "ai.draft.rule.placeholderMissing",
  "protected-command-missing": "ai.draft.rule.commandMissing",
  "protected-path-missing": "ai.draft.rule.pathMissing",
  "protected-code-missing": "ai.draft.rule.codeMissing",
};

const CHAT_UNAVAILABLE_KEYS: Record<ChatUnavailableReason, PromptEnhancerKey> = {
  "no-service": "ai.draft.chatUnavailable.noService",
  "no-session": "ai.draft.chatUnavailable.noSession",
  "ownership-mismatch": "ai.draft.chatUnavailable.ownershipMismatch",
  "binding-error": "ai.draft.chatUnavailable.bindingError",
  "subscribe-error": "ai.draft.chatUnavailable.subscribeError",
  "unreadable-snapshot": "ai.draft.chatUnavailable.unreadableSnapshot",
};

function receiverSummary(t: TranslateNS<"prompt-enhancer">, probe: DraftTargetProbeState): { text: string; tone?: string } {
  switch (probe.kind) {
    case "ready":
      return { text: `${probe.target.provider} / ${probe.target.model}`, tone: TONE.success };
    case "probing":
      return { text: t("ai.draft.receiverProbing") };
    case "not-configured":
      return { text: t("ai.draft.receiverNotConfigured"), tone: TONE.warn };
    case "unavailable":
      return { text: t(probe.reason === "no-llm" ? "ai.code.noLlm" : "ai.code.route"), tone: TONE.warn };
    case "incompatible":
      return { text: t("ai.draft.error.versionIncompatible"), tone: TONE.warn };
    case "stale":
      return { text: t("ai.draft.error.targetStale"), tone: TONE.warn };
    case "error":
      return { text: t(probe.errorKey), tone: TONE.warn };
    case "idle":
      return { text: t("ai.draft.receiverSelect") };
  }
}

export function PromptDraftForm({ t, snapshot, confirmOpen }: Props): React.ReactElement | null {
  const ws = snapshot.workspace;
  const settings = useSettings();
  const [wide, setWide] = React.useState(false);
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [contextOpen, setContextOpen] = React.useState(false);
  const [examplesOpen, setExamplesOpen] = React.useState(false);
  const [narrowBriefOpen, setNarrowBriefOpen] = React.useState(false);
  const [correctionOpen, setCorrectionOpen] = React.useState(false);
  const [correctionDraft, setCorrectionDraft] = React.useState<CorrectionDraft | null>(null);
  const [compareOpen, setCompareOpen] = React.useState(false);
  const [compareSide, setCompareSide] = React.useState<"before" | "after">("after");
  const [moreOpen, setMoreOpen] = React.useState(false);
  const prevTargetCfg = React.useRef(`${settings.aiProvider}\0${settings.aiModel}`);
  const surfaceRef = React.useRef<HTMLElement | null>(null);
  const primaryRef = React.useRef<HTMLTextAreaElement | HTMLButtonElement | null>(null);
  const correctionInputRef = React.useRef<HTMLTextAreaElement | null>(null);

  React.useEffect(() => {
    const media = window.matchMedia("(min-width: 720px)");
    const sync = (): void => setWide(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  React.useEffect(() => {
    const nextCfg = `${settings.aiProvider}\0${settings.aiModel}`;
    if (prevTargetCfg.current !== nextCfg) {
      prevTargetCfg.current = nextCfg;
      void draftWorkspaceHost.probeTarget();
    }
  }, [settings.aiProvider, settings.aiModel]);

  React.useEffect(() => {
    if (!snapshot.view.waiting) return;
    const id = window.setInterval(() => draftWorkspaceHost.tickElapsed(), 1000);
    return () => window.clearInterval(id);
  }, [snapshot.view.waiting]);

  React.useEffect(() => {
    setNarrowBriefOpen(false);
    setCorrectionOpen(false);
    setCorrectionDraft(null);
    setCompareOpen(false);
    setCompareSide("after");
    setMoreOpen(false);
  }, [ws?.sessionId]);

  React.useEffect(() => {
    if (!ws?.undo) setCompareOpen(false);
  }, [ws?.undo]);

  React.useEffect(() => {
    if (!ws || pickerOpen || confirmOpen) return;
    if (correctionOpen) {
      correctionInputRef.current?.focus({ preventScroll: true });
      return;
    }
    primaryRef.current?.focus({ preventScroll: true });
  }, [ws?.sessionId, ws?.step, correctionOpen]);

  if (!ws) return null;

  const busy = snapshot.view.waiting;
  const saving = snapshot.panel.panel.phase === "saving";
  const viewKind = snapshot.view.kind;
  const busyKey = snapshot.view.busyKey;
  const hasOverwrite = ws.pendingOverwrite !== undefined;
  const hasUndoConfirm = ws.pendingUndoConfirm === true;
  const templateSession = snapshot.panel.template;
  const finalTemplate = templateSession ? deriveTemplateRefinement(templateSession) : null;
  const fillTarget = snapshot.panel.panel.fillTarget;
  const canStartSmart = canSubmitDraftTurn(snapshot, { action: "start", mode: "smart" });
  const canStartDirect = canSubmitDraftTurn(snapshot, { action: "start", mode: "direct" });
  const canAnswerSmart = canSubmitDraftTurn(snapshot, { action: "answer", mode: "smart" });
  const canAnswerDirect = canSubmitDraftTurn(snapshot, { action: "answer", mode: "direct" });
  const questionControls = projectQuestionControls(ws, canAnswerSmart, canAnswerDirect);
  const copyLabel: PromptEnhancerKey =
    (snapshot.copyFeedback?.target === "result" ? snapshot.copyFeedback.label : undefined) ?? "ai.copy";
  const receiver = receiverSummary(t, snapshot.targetProbe);
  const needsReceiver = !isDraftReceiverReady(snapshot);
  const roundBadge = projectRoundBadge(ws);
  const stoppedDirectIntent = projectStoppedDirectIntent(ws);
  const hasPendingCorrectionDraft = correctionOpen && Boolean(correctionDraft && correctionDraft.text.trim().length > 0);
  const stepTitle: PromptEnhancerKey =
    viewKind === "report" ? "ai.checkReport"
    : viewKind === "template" ? "ai.refined"
    : viewKind === "error" ? snapshot.view.headerKey
    : saving ? "ai.saving"
    : ws.step === "questions" ? "ai.draft.stepQuestions"
    : ws.step === "checkpoint" ? "ai.draft.stepCheckpoint"
    : ws.step === "stopped" ? "ai.draft.stepStopped"
    : ws.step === "result" ? "ai.draft.result"
    : "ai.draft.title";

  const openCorrection = (targetId?: string): void => {
    const targets = projectCorrectionTargets(ws);
    if (targets.length === 0) return;
    const chosen = targetId ?? (correctionDraft && targets.some((item) => item.id === correctionDraft.targetId) ? correctionDraft.targetId : targets[0].id);
    setCorrectionDraft((prev) => (prev && prev.targetId === chosen ? prev : { targetId: chosen, quote: "", text: "" }));
    setNarrowBriefOpen(true);
    setCorrectionOpen(true);
  };

  const submitCorrection = (): void => {
    if (!correctionDraft || busy || hasOverwrite) return;
    const trimmedText = correctionDraft.text.trim();
    if (!trimmedText) return;
    const trimmedQuote = correctionDraft.quote.trim();
    const intent: DraftTurnIntent = {
      action: "correct",
      mode: "smart",
      correction: {
        replaces: trimmedQuote ? { id: correctionDraft.targetId, quote: trimmedQuote } : { id: correctionDraft.targetId },
        text: trimmedText,
      },
    };
    void draftWorkspaceHost.submitTurn(intent).then((committed) => {
      if (committed) {
        setCorrectionDraft(null);
        setCorrectionOpen(false);
      }
    });
  };

  const onKeyDown = (ev: React.KeyboardEvent<HTMLElement>): void => {
    if (confirmOpen || ev.nativeEvent.isComposing) return;
    if (ev.key === "Tab") {
      const container = surfaceRef.current;
      if (!container) return;
      const focusable = Array.from(
        container.querySelectorAll<HTMLElement>(
          "button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], summary, [tabindex]:not([tabindex='-1'])",
        ),
      ).filter((el) => el.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (!container.contains(active)) {
        ev.preventDefault();
        (ev.shiftKey ? last : first).focus();
      } else if (ev.shiftKey && active === first) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && active === last) {
        ev.preventDefault();
        first.focus();
      }
      return;
    }
    if (ev.key !== "Escape") return;
    ev.preventDefault();
    ev.stopPropagation();
    if (saving) return;
    if (fillTarget !== null) {
      draftWorkspaceHost.setFillTarget(null);
    } else if (snapshot.composerApply.kind === "confirm") {
      draftWorkspaceHost.cancelComposerApply();
    } else if (hasUndoConfirm) {
      draftWorkspaceHost.cancelUndo();
    } else if (viewKind === "report" || viewKind === "template" || viewKind === "error") {
      draftWorkspaceHost.backToDraft();
    } else if (pickerOpen) {
      setPickerOpen(false);
    } else if (moreOpen) {
      setMoreOpen(false);
    } else if (correctionOpen) {
      setCorrectionOpen(false);
    } else if (examplesOpen) {
      setExamplesOpen(false);
    } else if (snapshot.chatPreview.kind !== "closed") {
      draftWorkspaceHost.cancelChatPreview();
    } else if (snapshot.reauthReview.kind === "pending") {
      draftWorkspaceHost.cancelBodyReauthorization();
    } else if (contextOpen) {
      setContextOpen(false);
    } else {
      draftWorkspaceHost.hideWorkspace();
    }
  };

  const submit = (intent: DraftTurnIntent): void => {
    if (!canSubmitDraftTurn(snapshot, intent)) return;
    void draftWorkspaceHost.submitTurn(intent);
  };

  const renderWithBrief = (mainContent: React.ReactElement): React.ReactElement => {
    const briefNode = (
      <BriefSummaryPanel
        t={t}
        ws={ws}
        warnings={snapshot.warnings}
        busy={busy}
        hasOverwrite={hasOverwrite}
        hasPendingCorrectionDraft={hasPendingCorrectionDraft}
        correctionOpen={correctionOpen}
        correctionDraft={correctionDraft}
        setCorrectionDraft={setCorrectionDraft}
        correctionInputRef={correctionInputRef}
        onOpenCorrection={openCorrection}
        onCloseCorrection={() => setCorrectionOpen(false)}
        onSubmitCorrection={submitCorrection}
        targetReady={isDraftReceiverReady(snapshot)}
        onViewOldDraft={() => { draftWorkspaceHost.viewOldDraft(); }}
        onGenerateFromNew={() => submit({ action: "regenerate", mode: "direct" })}
        onContinueExplore={() => submit({ action: "explore", mode: "smart" })}
        canRegenerate={canSubmitDraftTurn(snapshot, { action: "regenerate", mode: "direct" })}
        canExplore={canSubmitDraftTurn(snapshot, { action: "explore", mode: "smart" })}
      />
    );
    return (
      <div style={wide ? RESULT_GRID : RESULT_STACK}>
        {wide ? (
          <aside style={BRIEF_ASIDE} aria-label={t("ai.draft.currentBrief")}>{briefNode}</aside>
        ) : (
          <details
            style={SUB_PANEL}
            open={narrowBriefOpen}
            onToggle={(ev) => setNarrowBriefOpen(ev.currentTarget.open)}
          >
            <summary>{t("ai.draft.currentBrief")}</summary>
            {briefNode}
          </details>
        )}
        <div style={EDITOR_COL}>{mainContent}</div>
      </div>
    );
  };

  return (
    <section
      ref={surfaceRef}
      data-prompt-enhancer-draft=""
      role="dialog"
      aria-modal="true"
      aria-label={t("ai.draft.title")}
      style={SURFACE}
      onKeyDown={onKeyDown}
    >
      <header style={HEADER}>
        <div style={HEADER_TITLE}>
          <strong style={dialogTitle}>{t(stepTitle)}</strong>
          {roundBadge && (
            <span style={muted}>
              {t(roundBadge.kind === "active" ? "ai.draft.roundLabel" : "ai.draft.roundsCompletedLabel")
                .replace("{round}", String(roundBadge.round))}
            </span>
          )}
        </div>
        <div style={HEADER_ACTIONS}>
          {viewKind === "draft" && ws.step === "result" && !saving && (
            <button type="button" style={button} disabled={busy}
              onClick={() => void draftWorkspaceHost.abandonCurrentWorkspace({ confirm: true })}>
              {t("ai.draft.abandon")}
            </button>
          )}
          {busy && (
            <button type="button" style={button} onClick={() => draftWorkspaceHost.cancelActiveRequest()}>
              {t("ai.cancelRequest")}
            </button>
          )}
          {!saving && (
            <button type="button" style={button} onClick={() => draftWorkspaceHost.hideWorkspace()}>
              {t("ai.close")}
            </button>
          )}
        </div>
      </header>

      <div style={BODY}>
        {busyKey !== null && (
          <div style={STATUS_BAR}>
            <span role="status" style={muted}>{t(busyKey)}</span>
            {snapshot.view.waiting && (
              <span aria-live="off" style={{ ...muted, fontVariantNumeric: "tabular-nums" }}>
                {t("ai.elapsed").replace("{seconds}", String(snapshot.elapsedSeconds))}
              </span>
            )}
          </div>
        )}
        {viewKind !== "error" && snapshot.errorKey !== null && (
          <div role="alert" style={ERROR_BOX}>
            <span>
              {t(snapshot.errorKey)}
              {!snapshot.canRetry && ws.lastFailure ? ` · ${t("ai.draft.reviewBeforeResubmit")}` : ""}
            </span>
            {snapshot.canRetry && (
              <button type="button" style={button} onClick={() => void draftWorkspaceHost.retryLastTurn()}>
                {t("ai.retry")}
              </button>
            )}
          </div>
        )}

        {snapshot.chatRevokedNotice && (
          <div role="status" style={WARN_BOX}>
            <div style={HEADER_TITLE}>
              <span>{t("ai.draft.chatRevokedNotice")}</span>
              <button type="button" style={button} onClick={() => draftWorkspaceHost.dismissChatRevokedNotice()}>
                {t("ai.draft.applyDismiss")}
              </button>
            </div>
          </div>
        )}

        {viewKind === "draft" && snapshot.reauthReview.kind === "pending" && (() => {
          const hasPendingAction = snapshot.reauthReview.pendingAction !== undefined;
          return (
            <ReauthReviewBanner
              t={t}
              ws={ws}
              targetProbe={snapshot.targetProbe}
              hasPendingAction={hasPendingAction}
              busy={busy}
              onCancel={() => draftWorkspaceHost.cancelBodyReauthorization()}
              onConfirm={() => void draftWorkspaceHost.confirmBodyReauthorization({ executePending: hasPendingAction })}
            />
          );
        })()}

        {viewKind === "draft" && snapshot.reauthReview.kind === "idle" && ws.step === "result" && needsBodyReauthorization(ws) && (
          <div role="status" style={WARN_BOX}>
            <div style={HEADER_TITLE}>
              <span>{t("ai.draft.reauthTitle")}</span>
              <button type="button" style={button} disabled={busy} onClick={() => draftWorkspaceHost.openReauthReview()}>
                {t("ai.draft.reauthConfirm")}
              </button>
            </div>
          </div>
        )}

        <ComposerApplyBanner
          t={t}
          state={snapshot.composerApply}
          onEditBody={() => {
            draftWorkspaceHost.cancelComposerApply();
            if (viewKind === "template") draftWorkspaceHost.backToDraft();
          }}
          onCorrectBrief={() => {
            draftWorkspaceHost.cancelComposerApply();
            if (viewKind === "template") draftWorkspaceHost.backToDraft();
            openCorrection();
          }}
          onKeepEditing={() => draftWorkspaceHost.cancelComposerApply()}
          onConfirmReplace={() => void draftWorkspaceHost.confirmComposerApply()}
          onDismiss={() => draftWorkspaceHost.cancelComposerApply()}
        />

        {viewKind === "draft" && ws.pendingOverwrite && (
          <PendingOverwritePanel
            t={t}
            from={ws.pendingOverwrite.from}
            currentBody={ws.body}
            candidateBody={ws.pendingOverwrite.candidate.modelBody}
            busy={busy}
            onKeep={() => { draftWorkspaceHost.cancelOverwrite(); }}
            onConfirm={() => { draftWorkspaceHost.confirmOverwrite(); }}
          />
        )}

        {viewKind === "error" && (
          <div style={SUB_PANEL}>
            <span role="alert">{t(snapshot.errorKey ?? "ai.fail")}</span>
            {!snapshot.canRetryRoundTrip && (
              <span style={muted}>{t("ai.draft.reviewBeforeResubmit")}</span>
            )}
            <div style={actions}>
              <button type="button" style={button} onClick={() => draftWorkspaceHost.backToDraft()}>
                {t("ai.draft.backToResult")}
              </button>
              {snapshot.canRetryRoundTrip && (
                <button type="button" style={primaryButton} onClick={() => void draftWorkspaceHost.retryRoundTripFailure()}>
                  {t("ai.retry")}
                </button>
              )}
            </div>
          </div>
        )}

        {viewKind === "report" && ws.checked && (
          <PromptCheckReport
            t={t}
            report={ws.checked.report}
            stale={isWorkspaceCheckStale(ws)}
            onCheckAgain={
              isDraftReceiverReady(snapshot) && !ws.viewingOldDraft
                ? () => void draftWorkspaceHost.runDraftCheck()
                : undefined
            }
            onBack={() => draftWorkspaceHost.backToDraft()}
            onCopy={(finding) => void draftWorkspaceHost.copyCheckSuggestion(finding)}
            copyLabel={(finding) =>
              (snapshot.copyFeedback?.target === finding ? snapshot.copyFeedback.label : undefined)
              ?? "ai.checkCopySuggestion"
            }
            actions={{
              kind: "draft",
              canUseSuggestion: (finding) => canApplyWorkspaceCheckSuggestion(ws, finding),
              onUseSuggestion: (finding) => { draftWorkspaceHost.useCheckSuggestion(finding); },
            }}
          />
        )}

        {viewKind === "template" && templateSession && finalTemplate && (
          fillTarget !== null ? (
            <TemplateVariablesDialog
              body={finalTemplate.body}
              variables={finalTemplate.variables}
              t={t}
              focusVariable={fillTarget}
              confirmUnfilled
              confirmLabel={t("ai.apply")}
              onFilled={(text, filledNames) => {
                draftWorkspaceHost.requestApplyToComposer({
                  source: "template",
                  text,
                  filledVariables: filledNames,
                });
              }}
              onCancel={() => draftWorkspaceHost.setFillTarget(null)}
            />
          ) : (
            <PromptTemplateResult
              t={t}
              session={templateSession}
              final={finalTemplate}
              saveResult={snapshot.panel.save}
              draftChanged={false}
              copyLabel={copyLabel}
              applyLabel={finalTemplate.names.length > 0 ? "ai.tryTemplate" : "ai.apply"}
              onEdit={(edit) => draftWorkspaceHost.editTemplate(edit)}
              onTry={(variable) => {
                if (finalTemplate.names.length > 0) {
                  draftWorkspaceHost.setFillTarget(variable ?? "");
                } else {
                  draftWorkspaceHost.requestApplyToComposer({ source: "template", text: finalTemplate.body });
                }
              }}
              onCopy={() => void draftWorkspaceHost.copyTemplateBody()}
              onSave={() => void draftWorkspaceHost.saveDraftTemplate()}
              onRetryWriteBack={() => void draftWorkspaceHost.retryDraftTemplateWriteBack()}
              onBackToDraft={() => draftWorkspaceHost.backToDraft()}
              onClose={() => draftWorkspaceHost.backToDraft()}
            />
          )
        )}

        {viewKind === "draft" && ws.step === "idea" && (
          <IdeaScreen
            t={t}
            ws={ws}
            chatPreview={snapshot.chatPreview}
            targetProbe={snapshot.targetProbe}
            busy={busy}
            examplesOpen={examplesOpen}
            setExamplesOpen={setExamplesOpen}
            contextOpen={contextOpen}
            setContextOpen={setContextOpen}
            inputRef={primaryRef as React.MutableRefObject<HTMLTextAreaElement | null>}
          />
        )}

        {viewKind === "draft" && ws.step === "questions" && renderWithBrief(
          <QuestionsScreen
            t={t}
            ws={ws}
            busy={busy || hasOverwrite}
            noticeKey={NOTICE_KEYS[questionControls.mayGenerateNotice]}
            firstRef={primaryRef as React.MutableRefObject<HTMLTextAreaElement | null>}
          />,
        )}

        {viewKind === "draft" && ws.step === "checkpoint" && renderWithBrief(
          <CheckpointScreen
            t={t}
            ws={ws}
            busy={busy || hasOverwrite}
            canDirect={canAnswerDirect}
            onDirect={() => submit({ action: "answer", mode: "direct" })}
            onContinue={() => draftWorkspaceHost.editWorkspace({ type: "continueCheckpoint" })}
            onViewOldDraft={() => { draftWorkspaceHost.viewOldDraft(); }}
            primaryRef={primaryRef as React.MutableRefObject<HTMLButtonElement | null>}
          />,
        )}

        {viewKind === "draft" && ws.step === "stopped" && renderWithBrief(
          <StoppedScreen
            t={t}
            ws={ws}
            busy={busy || hasOverwrite}
            canDirect={canSubmitDraftTurn(snapshot, stoppedDirectIntent)}
            onDirect={() => submit(stoppedDirectIntent)}
            onOpenCorrection={() => openCorrection()}
            onViewOldDraft={() => { draftWorkspaceHost.viewOldDraft(); }}
            primaryRef={primaryRef as React.MutableRefObject<HTMLButtonElement | null>}
          />,
        )}

        {viewKind === "draft" && ws.step === "result" && renderWithBrief(
          <ResultScreen
            t={t}
            ws={ws}
            wide={wide}
            busy={busy || hasOverwrite || hasUndoConfirm}
            hasUndoConfirm={hasUndoConfirm}
            compareOpen={compareOpen}
            setCompareOpen={setCompareOpen}
            compareSide={compareSide}
            setCompareSide={setCompareSide}
            moreOpen={moreOpen}
            setMoreOpen={setMoreOpen}
            canCheck={isDraftReceiverReady(snapshot) && !ws.viewingOldDraft && Boolean(ws.body.trim())}
            canRefine={isDraftReceiverReady(snapshot) && !ws.viewingOldDraft && Boolean(ws.body.trim())}
            canRevise={canSubmitDraftTurn(snapshot, { action: "revise", mode: "smart" })}
            canRegenerate={canSubmitDraftTurn(snapshot, { action: "regenerate", mode: "direct" })}
            onExitOldDraft={() => { draftWorkspaceHost.exitOldDraft(); }}
            onAdoptOldDraft={() => { draftWorkspaceHost.adoptOldDraft(); }}
            onGenerateFromNew={() => submit({ action: "regenerate", mode: "direct" })}
            onRunCheck={() => void draftWorkspaceHost.runDraftCheck()}
            onRunRefine={() => void draftWorkspaceHost.runDraftRefine()}
            onOpenReport={() => { setMoreOpen(false); draftWorkspaceHost.openExistingReport(); }}
            onRegenerate={() => { setMoreOpen(false); submit({ action: "regenerate", mode: "direct" }); }}
            onAbandon={() => { setMoreOpen(false); void draftWorkspaceHost.abandonCurrentWorkspace({ confirm: true }); }}
            onRevise={() => submit({ action: "revise", mode: "smart" })}
            onRequestUndo={() => { draftWorkspaceHost.requestUndo(); }}
            onConfirmUndo={() => { draftWorkspaceHost.confirmUndo(); }}
            onCancelUndo={() => { draftWorkspaceHost.cancelUndo(); }}
            editorRef={primaryRef as React.MutableRefObject<HTMLTextAreaElement | null>}
          />,
        )}
      </div>

      {viewKind === "draft" && (
        <footer style={FOOTER}>
          <div style={RECEIVER_ROW}>
            <div style={RECEIVER_INFO}>
              <span style={muted}>{t("ai.draft.receiverLabel")}</span>
              <span style={{ ...RECEIVER_VALUE, color: receiver.tone ?? TOKEN.fg }}>{receiver.text}</span>
            </div>
            <div style={RECEIVER_ACTIONS}>
              <button type="button" style={button} disabled={busy || snapshot.targetProbe.kind === "probing"}
                onClick={() => void draftWorkspaceHost.probeTarget()}>
                {t("ai.draft.receiverRecheck")}
              </button>
              <button type="button" style={needsReceiver ? primaryButton : button} aria-expanded={pickerOpen}
                onClick={() => setPickerOpen((open) => !open)}>
                {t("ai.draft.receiverSelect")}
              </button>
            </div>
          </div>

          {pickerOpen && (
            <ReceiverPicker
              t={t}
              provider={settings.aiProvider}
              model={settings.aiModel}
              onClose={() => setPickerOpen(false)}
            />
          )}

          <div style={FOOTER_ACTIONS}>
            {ws.step === "idea" && (
              <>
                <button type="button" style={button} disabled={busy}
                  onClick={() => void draftWorkspaceHost.abandonCurrentWorkspace({ confirm: true })}>
                  {t("ai.draft.abandon")}
                </button>
                <button type="button" style={button} disabled={busy || !canStartDirect}
                  onClick={() => submit({ action: "start", mode: "direct" })}>
                  {t("ai.draft.generateDirect")}
                </button>
                <button type="button" style={primaryButton} disabled={busy || !canStartSmart}
                  onClick={() => submit({ action: "start", mode: "smart" })}>
                  {t("ai.draft.generateSmart")}
                </button>
              </>
            )}
            {ws.step === "questions" && (
              <>
                {(ws.pendingRevision || ws.reviseGroup) && (
                  <button type="button" style={button} disabled={busy}
                    onClick={() => { draftWorkspaceHost.abandonRevise(); }}>
                    {t("ai.draft.abandonRevise")}
                  </button>
                )}
                {ws.exploreGroup && (
                  <button type="button" style={button} disabled={busy}
                    onClick={() => { draftWorkspaceHost.abandonExplore(); }}>
                    {t("ai.draft.abandonExplore")}
                  </button>
                )}
                <button type="button" style={button} disabled={busy}
                  onClick={() => void draftWorkspaceHost.abandonCurrentWorkspace({ confirm: true })}>
                  {t("ai.draft.abandon")}
                </button>
                <button type="button" style={button}
                  disabled={busy || !questionControls.canGenerateDirect}
                  onClick={() => submit({ action: "answer", mode: "direct" })}>
                  {t("ai.draft.generateNow")}
                </button>
                <button type="button" style={primaryButton}
                  disabled={busy || !questionControls.canContinue}
                  onClick={() => submit({ action: "answer", mode: "smart" })}>
                  {t("ai.draft.continueClarify")}
                </button>
              </>
            )}
            {(ws.step === "checkpoint" || ws.step === "stopped") && (
              <>
                {(ws.pendingRevision || ws.reviseGroup) && (
                  <button type="button" style={button} disabled={busy}
                    onClick={() => { draftWorkspaceHost.abandonRevise(); }}>
                    {t("ai.draft.abandonRevise")}
                  </button>
                )}
                {ws.exploreGroup && (
                  <button type="button" style={button} disabled={busy}
                    onClick={() => { draftWorkspaceHost.abandonExplore(); }}>
                    {t("ai.draft.abandonExplore")}
                  </button>
                )}
                <button type="button" style={button} disabled={busy}
                  onClick={() => void draftWorkspaceHost.abandonCurrentWorkspace({ confirm: true })}>
                  {t("ai.draft.abandon")}
                </button>
              </>
            )}
            {ws.step === "result" && (
              <>
                <button type="button" style={button}
                  disabled={busy || !(ws.viewingOldDraft && ws.result ? ws.result.modelBody : ws.body).trim()}
                  onClick={() => void draftWorkspaceHost.copyBody()}>
                  <span aria-live="polite">{t(copyLabel)}</span>
                </button>
                {!ws.viewingOldDraft && (
                  <button type="button" style={primaryButton}
                    disabled={busy || hasOverwrite || hasUndoConfirm || snapshot.composerApply.kind === "verifying" || !ws.body.trim()}
                    onClick={() => draftWorkspaceHost.requestApplyToComposer({ source: "draft", text: ws.body })}>
                    {t("ai.apply")}
                  </button>
                )}
              </>
            )}
          </div>
        </footer>
      )}
    </section>
  );
}

function ReauthReviewBanner({
  t, ws, targetProbe, hasPendingAction, busy, onCancel, onConfirm,
}: {
  t: TranslateNS<"prompt-enhancer">;
  ws: DraftWorkspaceSession;
  targetProbe: DraftTargetProbeState;
  hasPendingAction: boolean;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}): React.ReactElement {
  const id = React.useId();
  const scope = projectSendScopeSummary(ws);
  const receiver = receiverSummary(t, targetProbe);
  const canConfirm = !busy && isDraftReceiverReady({ workspace: ws, targetProbe }) && Boolean(ws.body.trim());
  const excludedText = t("ai.draft.reauthExcludedSummary")
    .replace("{chat}", String(scope.revokedChatCount))
    .replace("{evidence}", String(scope.revokedEvidenceCount));

  return (
    <div role="region" aria-label={t("ai.draft.reauthTitle")} style={WARN_BOX}>
      <strong style={LABEL}>{t("ai.draft.reauthTitle")}</strong>
      <span style={muted}>{t("ai.draft.reauthHint")}</span>
      <span style={muted}>
        {t("ai.draft.receiverLabel")}: {receiver.text} · {excludedText}
        {scope.briefExcluded ? ` · ${t("ai.draft.reauthBriefExcluded")}` : ""}
      </span>
      <div style={FIELD}>
        <label htmlFor={`${id}-body`} style={LABEL}>{t("ai.draft.reauthBodyLabel")}</label>
        <textarea
          id={`${id}-body`}
          rows={3}
          readOnly={busy}
          style={textArea}
          value={ws.body}
          onChange={(ev) => draftWorkspaceHost.editWorkspace({ type: "body", value: ev.currentTarget.value })}
        />
      </div>
      <div style={actions}>
        <button type="button" style={button} disabled={busy} onClick={onCancel}>
          {t("ai.draft.reauthCancel")}
        </button>
        <button type="button" style={primaryButton} disabled={!canConfirm} onClick={onConfirm}>
          {t(hasPendingAction ? "ai.draft.reauthConfirmContinue" : "ai.draft.reauthConfirm")}
        </button>
      </div>
    </div>
  );
}

function ComposerApplyBanner({
  t, state, onEditBody, onCorrectBrief, onKeepEditing, onConfirmReplace, onDismiss,
}: {
  t: TranslateNS<"prompt-enhancer">;
  state: DraftComposerApplyState;
  onEditBody: () => void;
  onCorrectBrief: () => void;
  onKeepEditing: () => void;
  onConfirmReplace: () => void;
  onDismiss: () => void;
}): React.ReactElement | null {
  if (state.kind === "idle") return null;
  if (state.kind === "verifying") {
    return (
      <div role="status" style={SUB_PANEL}>
        <span style={muted}>{t("ai.draft.applyVerifying")}</span>
      </div>
    );
  }
  if (state.kind === "unconfirmed") {
    return (
      <div role="status" style={WARN_BOX}>
        <span>{t("ai.draft.applyUnconfirmed")}</span>
        <div style={actions}>
          <button type="button" style={button} onClick={onDismiss}>{t("ai.draft.applyDismiss")}</button>
        </div>
      </div>
    );
  }
  if (state.kind === "rejected") {
    return (
      <div role="alert" style={ERROR_BOX}>
        <span>{t("ai.draft.applyRejected")}</span>
        <button type="button" style={button} onClick={onDismiss}>{t("ai.draft.applyDismiss")}</button>
      </div>
    );
  }
  if (state.kind === "blocked-constraint") {
    return (
      <div role="alert" style={ERROR_BOX}>
        <div style={FIELD}>
          <strong style={LABEL}>{t("ai.draft.applyBlockedTitle")}</strong>
          <ul style={LIST}>
            {state.violations.map((v, i) => (
              <li key={`${v.rule}-${v.sourceId}-${i}`}>{t(HARD_RULE_KEYS[v.rule])}</li>
            ))}
          </ul>
          <div style={actions}>
            <button type="button" style={button} onClick={onCorrectBrief}>{t("ai.draft.correctBrief")}</button>
            <button type="button" style={primaryButton} onClick={onEditBody}>{t("ai.draft.applyEditBody")}</button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div role="region" aria-label={t("ai.draft.replace")} style={WARN_BOX}>
      <ul style={LIST}>
        {state.reasons.map((reason) => (
          <li key={reason}>{t(APPLY_REASON_KEYS[reason])}</li>
        ))}
      </ul>
      <div style={COMPARE_GRID}>
        <div style={FIELD}>
          <span style={muted}>{t("ai.draft.currentComposer")}</span>
          <pre style={PREVIEW_BOX}>{state.approval.snapshot.draft}</pre>
        </div>
        <div style={FIELD}>
          <span style={muted}>{t("ai.draft.overwriteCandidate")}</span>
          <pre style={PREVIEW_BOX}>{state.approval.text}</pre>
        </div>
      </div>
      <div style={actions}>
        <button type="button" style={button} onClick={onKeepEditing}>{t("ai.draft.keepEditing")}</button>
        <button type="button" style={primaryButton} onClick={onConfirmReplace}>{t("ai.draft.replace")}</button>
      </div>
    </div>
  );
}

function PendingOverwritePanel({
  t, from, currentBody, candidateBody, busy, onKeep, onConfirm,
}: {
  t: TranslateNS<"prompt-enhancer">;
  from: "explore" | "regenerate" | "answer";
  currentBody: string;
  candidateBody: string;
  busy: boolean;
  onKeep: () => void;
  onConfirm: () => void;
}): React.ReactElement {
  return (
    <div role="region" aria-label={t("ai.draft.overwriteTitle")} style={WARN_BOX}>
      <strong style={LABEL}>{t("ai.draft.overwriteTitle")}</strong>
      {from === "regenerate" && (
        <span style={muted}>{t("ai.draft.regenerateOverwriteNote")}</span>
      )}
      <div style={COMPARE_GRID}>
        <div style={FIELD}>
          <span style={muted}>{t("ai.draft.overwriteCurrent")}</span>
          <pre style={PREVIEW_BOX}>{currentBody}</pre>
        </div>
        <div style={FIELD}>
          <span style={muted}>{t("ai.draft.overwriteCandidate")}</span>
          <pre style={PREVIEW_BOX}>{candidateBody}</pre>
        </div>
      </div>
      <div style={actions}>
        <button type="button" style={button} disabled={busy} onClick={onKeep}>{t("ai.draft.overwriteKeep")}</button>
        <button type="button" style={primaryButton} disabled={busy} onClick={onConfirm}>{t("ai.draft.overwriteConfirm")}</button>
      </div>
    </div>
  );
}

function BriefSummaryPanel({
  t, ws, warnings, busy, hasOverwrite, hasPendingCorrectionDraft,
  correctionOpen, correctionDraft, setCorrectionDraft, correctionInputRef,
  onOpenCorrection, onCloseCorrection, onSubmitCorrection, targetReady,
  onViewOldDraft, onGenerateFromNew, onContinueExplore, canRegenerate, canExplore,
}: {
  t: TranslateNS<"prompt-enhancer">;
  ws: DraftWorkspaceSession;
  warnings: readonly ConstraintWarning[];
  busy: boolean;
  hasOverwrite: boolean;
  hasPendingCorrectionDraft: boolean;
  correctionOpen: boolean;
  correctionDraft: CorrectionDraft | null;
  setCorrectionDraft: React.Dispatch<React.SetStateAction<CorrectionDraft | null>>;
  correctionInputRef: React.MutableRefObject<HTMLTextAreaElement | null>;
  onOpenCorrection: (targetId?: string) => void;
  onCloseCorrection: () => void;
  onSubmitCorrection: () => void;
  targetReady: boolean;
  onViewOldDraft: () => void;
  onGenerateFromNew: () => void;
  onContinueExplore: () => void;
  canRegenerate: boolean;
  canExplore: boolean;
}): React.ReactElement {
  const summary = projectBriefSummary(ws, warnings, { hasPendingCorrectionDraft });
  const history = projectHistoryGroups(ws);
  const statusKey = STATUS_KEYS[summary.status];
  const understandingLabel: PromptEnhancerKey = summary.understanding?.isGenerationBasis
    ? (summary.status === "body-edited" ? "ai.draft.briefBasisEdited" : "ai.draft.understanding")
    : "ai.draft.briefUnderstanding";

  return (
    <div style={BRIEF_STACK}>
      {statusKey && (
        <div role="status" style={STATUS_BADGE}>{t(statusKey)}</div>
      )}

      {summary.understanding && (
        <div style={FIELD}>
          <div style={HEADER_TITLE}>
            <strong style={LABEL}>{t(understandingLabel)}</strong>
            <span style={muted}>{t(STAGE_KEYS[summary.understanding.stage])}</span>
          </div>
          <div>{summary.understanding.goal}</div>
          <span style={muted}>{summary.understanding.deliverable}</span>
        </div>
      )}

      {summary.attention.hasItems && (
        <div role="status" style={WARN_BOX}>
          <strong style={LABEL}>{t("ai.draft.attention")}</strong>
          {summary.attention.diverged && !ws.viewingOldDraft && (
            <div style={FIELD}>
              <span>{t("ai.draft.status.diverged")}</span>
              <div style={TOGGLE_ROW}>
                <button type="button" style={button} disabled={busy || hasOverwrite} onClick={onViewOldDraft}>
                  {t("ai.draft.viewOldDraft")}
                </button>
                <button type="button" style={button} disabled={busy || hasOverwrite || !canRegenerate} onClick={onGenerateFromNew}>
                  {t("ai.draft.generateFromNewBrief")}
                </button>
              </div>
            </div>
          )}
          <ul style={LIST}>
            {summary.attention.pendingItems.map((item, i) => (
              <li key={`pend-${i}`}>{t(ITEM_KIND_KEYS[item.kind])}: {item.text}</li>
            ))}
            {summary.attention.stagedQuestions.map((q, i) => (
              <li key={`staged-${i}`}>{q.question} — {q.impact}</li>
            ))}
            {summary.attention.reviewItems.map((item, i) => (
              <li key={`rev-${item.sourceId}-${i}`}>{t("ai.draft.reviewNeeded")}: {item.quote ?? item.reason}</li>
            ))}
            {summary.attention.conflicts.hardConflicts.map((c, i) => (
              <li key={`hc-${c.sourceId}-${i}`}>
                {t(c.kind === "readonly-write-conflict" ? "ai.draft.conflictReadonly" : "ai.draft.conflictOffline")}{c.match}
              </li>
            ))}
            {summary.attention.conflicts.reviewNeeded.map((r, i) => (
              <li key={`rn-${r.sourceId}-${i}`}>{t("ai.draft.hardRequirementDeleted")}{r.text}</li>
            ))}
            {summary.attention.warnings.map((w, i) => (
              <li key={`w-${w.code}-${w.sourceId}-${i}`}>{t("ai.draft.warnings")}: {t(WARNING_KEYS[w.code])}</li>
            ))}
          </ul>
        </div>
      )}

      <details style={DETAILS}>
        <summary>{t("ai.draft.confirmed")} ({summary.confirmed.length})</summary>
        {summary.confirmed.length === 0 ? (
          <div style={muted}>{t("ai.draft.confirmedEmpty")}</div>
        ) : (
          <ul style={LIST}>
            {summary.confirmed.map((item) => (
              <li key={item.id}>
                {item.question ? `${item.question}: ` : ""}
                {item.selected.length > 0 ? `${item.selected.join(" / ")} ` : ""}
                {item.text}
              </li>
            ))}
          </ul>
        )}
      </details>

      {ws.auth.chatFragments.length > 0 && (
        <details style={DETAILS}>
          <summary>{t("ai.draft.chatReferenced")} ({ws.auth.chatFragments.length})</summary>
          <div style={BRIEF_STACK}>
            <ul style={LIST}>
              {ws.auth.chatFragments.map((frag) => (
                <li key={frag.id} style={FIELD}>
                  <div style={HEADER_TITLE}>
                    <span style={STATUS_TAG}>{t(frag.role === "user" ? "ai.draft.chatRole.user" : "ai.draft.chatRole.assistant")}</span>
                    <button
                      type="button"
                      style={button}
                      onClick={() => draftWorkspaceHost.revokeChatReferences([frag.id])}
                    >
                      {t("ai.draft.chatRemoveOne")}
                    </button>
                  </div>
                  <div style={PREVIEW_BOX}>{frag.text}</div>
                </li>
              ))}
            </ul>
            <div>
              <button type="button" style={button} onClick={() => draftWorkspaceHost.revokeChatReferences()}>
                {t("ai.draft.chatRevoke")}
              </button>
            </div>
          </div>
        </details>
      )}

      {(summary.assumptionsAndMissing.briefItems.length > 0
        || summary.assumptionsAndMissing.assumptions.length > 0
        || summary.assumptionsAndMissing.missingInputs.length > 0) && (
        <details style={DETAILS}>
          <summary>{t("ai.draft.assumptionsAndMissing")}</summary>
          {summary.assumptionsAndMissing.briefItems.length > 0 && (
            <ul style={LIST}>
              {summary.assumptionsAndMissing.briefItems.map((item, i) => (
                <li key={`bi-${i}`}>[{t(ITEM_KIND_KEYS[item.kind])}] {item.text}</li>
              ))}
            </ul>
          )}
          {summary.assumptionsAndMissing.assumptions.length > 0 && (
            <div style={FIELD}>
              <span style={muted}>{t("ai.draft.assumptions")}</span>
              <ul style={LIST}>
                {summary.assumptionsAndMissing.assumptions.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          )}
          {summary.assumptionsAndMissing.missingInputs.length > 0 && (
            <div style={FIELD}>
              <span style={muted}>{t("ai.draft.missingInputs")}</span>
              <ul style={LIST}>
                {summary.assumptionsAndMissing.missingInputs.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          )}
        </details>
      )}

      {summary.toVerify.length > 0 && (
        <details style={DETAILS}>
          <summary>{t("ai.draft.toVerify")}</summary>
          <ul style={LIST}>{summary.toVerify.map((item) => <li key={item}>{item}</li>)}</ul>
        </details>
      )}

      {summary.sources.length > 0 && <SourceList t={t} sources={summary.sources} />}

      {history.totalCount > 0 && (
        <details style={DETAILS}>
          <summary>{t("ai.draft.history")} ({history.totalCount})</summary>
          <div style={BRIEF_STACK}>
            {history.rounds.map((group) => (
              <details key={`round-${group.round}`} style={DETAILS}>
                <summary>{t("ai.draft.roundLabel").replace("{round}", String(group.round))}</summary>
                <ul style={LIST}>
                  {group.items.map((entry) => (
                    <HistoryItem
                      key={entry.id}
                      t={t}
                      entry={entry}
                      busy={busy || hasOverwrite}
                      onEdit={onOpenCorrection}
                    />
                  ))}
                </ul>
              </details>
            ))}
            {history.otherEntries.length > 0 && (
              <details style={DETAILS}>
                <summary>{t("ai.draft.historyOther")}</summary>
                <ul style={LIST}>
                  {history.otherEntries.map((entry) => (
                    <HistoryItem
                      key={entry.id}
                      t={t}
                      entry={entry}
                      busy={busy || hasOverwrite}
                      onEdit={onOpenCorrection}
                    />
                  ))}
                </ul>
              </details>
            )}
          </div>
        </details>
      )}

      <div style={TOGGLE_ROW}>
        <button
          type="button"
          style={button}
          disabled={busy || hasOverwrite || projectCorrectionTargets(ws).length === 0}
          onClick={() => onOpenCorrection()}
        >
          {t("ai.draft.correctBrief")}
        </button>
        {ws.step === "result" && !ws.viewingOldDraft && (
          <button
            type="button"
            style={button}
            disabled={busy || hasOverwrite || !canExplore}
            onClick={onContinueExplore}
          >
            {t("ai.draft.continueExplore")}
          </button>
        )}
      </div>

      {correctionOpen && correctionDraft && (
        <CorrectionEditor
          t={t}
          ws={ws}
          draft={correctionDraft}
          busy={busy || hasOverwrite}
          targetReady={targetReady}
          inputRef={correctionInputRef}
          onChange={setCorrectionDraft}
          onCancel={onCloseCorrection}
          onSubmit={onSubmitCorrection}
        />
      )}
    </div>
  );
}

function HistoryItem({
  t, entry, busy, onEdit,
}: {
  t: TranslateNS<"prompt-enhancer">;
  entry: HistoryEntry;
  busy: boolean;
  onEdit: (targetId: string) => void;
}): React.ReactElement {
  const statusKey = HISTORY_STATUS_KEYS[entry.status];
  return (
    <li style={FIELD}>
      <div style={TOGGLE_ROW}>
        <span>
          {entry.question ? `${entry.question}: ` : ""}
          {entry.selected.length > 0 ? `${entry.selected.join(" / ")} ` : ""}
          {entry.effectiveText ?? entry.originalText}
        </span>
        {statusKey && <span style={STATUS_TAG}>{t(statusKey)}</span>}
        {entry.canEdit && (
          <button type="button" style={button} disabled={busy} onClick={() => onEdit(entry.id)}>
            {t("ai.draft.editAnswer")}
          </button>
        )}
      </div>
      {entry.effectiveText !== undefined && entry.effectiveText !== entry.originalText && (
        <span style={muted}>{t("ai.draft.historyOriginal")}: {entry.originalText}</span>
      )}
    </li>
  );
}

function CorrectionEditor({
  t, ws, draft, busy, targetReady, inputRef, onChange, onCancel, onSubmit,
}: {
  t: TranslateNS<"prompt-enhancer">;
  ws: DraftWorkspaceSession;
  draft: CorrectionDraft;
  busy: boolean;
  targetReady: boolean;
  inputRef: React.MutableRefObject<HTMLTextAreaElement | null>;
  onChange: React.Dispatch<React.SetStateAction<CorrectionDraft | null>>;
  onCancel: () => void;
  onSubmit: () => void;
}): React.ReactElement {
  const id = React.useId();
  const targets = projectCorrectionTargets(ws);
  const impact = previewCorrectionImpact(ws, draft.targetId);
  return (
    <div style={SUB_PANEL}>
      <div style={FIELD}>
        <label htmlFor={`${id}-target`} style={LABEL}>{t("ai.draft.correctTarget")}</label>
        <select
          id={`${id}-target`}
          style={select}
          value={draft.targetId}
          disabled={busy}
          onChange={(ev) => onChange({ ...draft, targetId: ev.currentTarget.value, quote: "" })}
        >
          {targets.map((item) => (
            <option key={item.id} value={item.id}>{item.label.slice(0, 60)}</option>
          ))}
        </select>
        {impact.target && <span style={muted}>{t("ai.draft.historyOriginal")}: {impact.target.text || impact.target.selected.join(" / ")}</span>}
      </div>
      <div style={FIELD}>
        <label htmlFor={`${id}-quote`} style={LABEL}>{t("ai.draft.correctQuote")}</label>
        <input
          id={`${id}-quote`}
          type="text"
          style={textInput}
          value={draft.quote}
          disabled={busy}
          onChange={(ev) => onChange({ ...draft, quote: ev.currentTarget.value })}
        />
      </div>
      <div style={FIELD}>
        <label htmlFor={`${id}-text`} style={LABEL}>{t("ai.draft.correctText")}</label>
        <textarea
          id={`${id}-text`}
          ref={inputRef}
          rows={2}
          maxLength={DRAFT_LIMITS.answer}
          style={textArea}
          value={draft.text}
          readOnly={busy}
          onChange={(ev) => onChange({ ...draft, text: ev.currentTarget.value })}
        />
      </div>
      {(impact.directlyAffected.length > 0 || impact.subsequentAnswers.length > 0 || impact.willDivergeFromDraft) && (
        <div style={muted}>
          <strong>{t("ai.draft.correctImpactTitle")}</strong>
          <ul style={LIST}>
            {impact.directlyAffected.length > 0 && (
              <li>{t("ai.draft.correctImpactAffected")} ({impact.directlyAffected.length})</li>
            )}
            {impact.subsequentAnswers.length > 0 && (
              <li>{t("ai.draft.correctImpactSubsequent")} ({impact.subsequentAnswers.length})</li>
            )}
            {impact.willDivergeFromDraft && (
              <li>{t("ai.draft.correctImpactDiverge")}</li>
            )}
          </ul>
        </div>
      )}
      <div style={actions}>
        <button type="button" style={button} disabled={busy} onClick={onCancel}>{t("ai.draft.correctCancel")}</button>
        <button type="button" style={primaryButton} disabled={busy || !targetReady || !draft.text.trim()} onClick={onSubmit}>
          {t("ai.draft.correctSubmit")}
        </button>
      </div>
    </div>
  );
}

function ChatContextSection({
  t, ws, chatPreview, targetProbe, busy,
}: {
  t: TranslateNS<"prompt-enhancer">;
  ws: DraftWorkspaceSession;
  chatPreview: DraftChatPreviewState;
  targetProbe: DraftTargetProbeState;
  busy: boolean;
}): React.ReactElement {
  const receiver = receiverSummary(t, targetProbe);
  const authorizedCount = ws.auth.chatFragments.length;
  const receiverReady = isDraftReceiverReady({ workspace: ws, targetProbe });

  return (
    <div style={CHAT_SECTION_DIVIDER}>
      <div style={HEADER_TITLE}>
        <strong style={LABEL}>{t("ai.draft.chatTitle")}</strong>
        {authorizedCount > 0 && <span style={STATUS_TAG}>{authorizedCount}</span>}
      </div>
      <span style={muted}>{t("ai.draft.chatHint")}</span>

      <div style={TOGGLE_ROW}>
        {chatPreview.kind === "closed" && (
          <button type="button" style={button} disabled={busy} onClick={() => draftWorkspaceHost.openChatPreview()}>
            {t(authorizedCount > 0 ? "ai.draft.chatChange" : "ai.draft.chatPreviewOpen")}
          </button>
        )}
        {authorizedCount > 0 && (
          <button type="button" style={button} onClick={() => draftWorkspaceHost.revokeChatReferences()}>
            {t("ai.draft.chatRevoke")}
          </button>
        )}
      </div>

      {chatPreview.kind === "unavailable" && (
        <div role="status" style={WARN_BOX}>
          <span>{t(CHAT_UNAVAILABLE_KEYS[chatPreview.reason])}</span>
          <div style={actions}>
            <button type="button" style={button} onClick={() => draftWorkspaceHost.refreshChatPreview()}>
              {t("ai.draft.chatRefresh")}
            </button>
            <button type="button" style={button} onClick={() => draftWorkspaceHost.cancelChatPreview()}>
              {t("ai.close")}
            </button>
          </div>
        </div>
      )}

      {chatPreview.kind === "empty" && (
        <div role="status" style={CHAT_NOTICE_ROW}>
          <span style={muted}>{t("ai.draft.chatEmpty")}</span>
          <div style={actions}>
            <button type="button" style={button} onClick={() => draftWorkspaceHost.refreshChatPreview()}>
              {t("ai.draft.chatRefresh")}
            </button>
            <button type="button" style={button} onClick={() => draftWorkspaceHost.cancelChatPreview()}>
              {t("ai.close")}
            </button>
          </div>
        </div>
      )}

      {chatPreview.kind === "ready" && (
        <div role="region" aria-label={t("ai.draft.chatTitle")} style={SUB_PANEL}>
          <div style={muted}>
            {t("ai.draft.receiverLabel")}: {receiver.text}
          </div>
          <div style={muted}>
            {t("ai.draft.chatScopeNote")
              .replace("{total}", String(chatPreview.meta.totalNodes))
              .replace("{excluded}", String(chatPreview.meta.excludedNodes))}
            {chatPreview.meta.nonTextBlocksSkipped ? t("ai.draft.chatNonTextSkipped") : ""}
          </div>
          {chatPreview.hasNewerMessages && (
            <div role="status" style={WARN_BOX}>
              <span>{t("ai.draft.chatNewerNotice")}</span>
            </div>
          )}
          {chatPreview.meta.overLimitCount > 0 && (
            <div role="status" style={WARN_BOX}>
              <span>
                {t("ai.draft.chatOverLimitCount").replace("{count}", String(chatPreview.meta.overLimitCount))}
              </span>
            </div>
          )}
          <div style={CHAT_LIST}>
            {chatPreview.items.map((item) => {
              const checked = chatPreview.selectedIds.includes(item.fragmentId);
              return (
                <div key={item.fragmentId} style={CHAT_ITEM}>
                  <label style={CHAT_ITEM_HEADER}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={busy || item.exceedsLimit}
                      onChange={() => draftWorkspaceHost.toggleChatPreviewItem(item.fragmentId)}
                    />
                    <span style={STATUS_TAG}>
                      {t(item.role === "user" ? "ai.draft.chatRole.user" : "ai.draft.chatRole.assistant")}
                    </span>
                    <span style={muted}>
                      {t("ai.draft.chatCharCount").replace("{count}", String(item.charCount))}
                    </span>
                  </label>
                  <pre style={CHAT_PREVIEW_TEXT}>{item.text}</pre>
                  {item.exceedsLimit && (
                    <span style={{ ...muted, color: TONE.warn }}>
                      {t("ai.draft.chatOverLimitItem").replace("{limit}", String(DRAFT_LIMITS.fragment))}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          {!receiverReady && (
            <div role="status" style={WARN_BOX}>
              <span>{t("ai.draft.chatNeedReceiver")}</span>
            </div>
          )}
          {receiverReady && chatPreview.selectedIds.length === 0 && (
            <span style={{ ...muted, color: TONE.warn }}>{t("ai.draft.chatNeedSelection")}</span>
          )}
          <div style={actions}>
            <button type="button" style={button} disabled={busy} onClick={() => draftWorkspaceHost.refreshChatPreview()}>
              {t("ai.draft.chatRefresh")}
            </button>
            <button type="button" style={button} onClick={() => draftWorkspaceHost.cancelChatPreview()}>
              {t("ai.draft.chatCancel")}
            </button>
            {(() => {
              const confirmDisabled = busy || !receiverReady || chatPreview.selectedIds.length === 0;
              const confirmTitle = !receiverReady
                ? t("ai.draft.chatNeedReceiver")
                : chatPreview.selectedIds.length === 0
                  ? t("ai.draft.chatNeedSelection")
                  : undefined;
              return (
                <button
                  type="button"
                  style={confirmDisabled ? DISABLED_PRIMARY_BUTTON : primaryButton}
                  disabled={confirmDisabled}
                  title={confirmTitle}
                  onClick={() => draftWorkspaceHost.confirmChatPreview()}
                >
                  {t("ai.draft.chatConfirm")}
                </button>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}

function IdeaScreen({
  t, ws, chatPreview, targetProbe, busy, examplesOpen, setExamplesOpen, contextOpen, setContextOpen, inputRef,
}: {
  t: TranslateNS<"prompt-enhancer">;
  ws: DraftWorkspaceSession;
  chatPreview: DraftChatPreviewState;
  targetProbe: DraftTargetProbeState;
  busy: boolean;
  examplesOpen: boolean;
  setExamplesOpen: (open: boolean) => void;
  contextOpen: boolean;
  setContextOpen: (open: boolean) => void;
  inputRef: React.MutableRefObject<HTMLTextAreaElement | null>;
}): React.ReactElement {
  const id = React.useId();
  const [refDrafts, setRefDrafts] = React.useState<DraftReferenceRecord[]>(() => initialReferenceDrafts(ws.references));
  const lastRefSessionRef = React.useRef(ws.sessionId);
  const lastSyncedRefsRef = React.useRef<readonly DraftReferenceRecord[]>(ws.references);
  React.useEffect(() => {
    const sessionChanged = lastRefSessionRef.current !== ws.sessionId;
    lastRefSessionRef.current = ws.sessionId;
    if (sessionChanged || !sameReferenceList(ws.references, lastSyncedRefsRef.current)) {
      lastSyncedRefsRef.current = ws.references;
      setRefDrafts(initialReferenceDrafts(ws.references));
    }
  }, [ws.sessionId, ws.references]);

  const canFill = canFillWorkspaceExample(ws);
  const searchNotice = ws.search && SEARCH_NOTICES[ws.search.status];
  const syncReferences = (nextDrafts: DraftReferenceRecord[]): void => {
    const { nonEmpty } = referenceDraftStats(nextDrafts);
    lastSyncedRefsRef.current = nonEmpty;
    setRefDrafts(nextDrafts);
    draftWorkspaceHost.editWorkspace({ type: "references", references: nonEmpty });
  };
  const { totalChars: totalRefChars, exceedsLimit: refExceedsLimit } = referenceDraftStats(refDrafts);
  const hasChips = !!ws.executor.trim() || ws.references.length > 0 || ws.sources.length > 0 || ws.auth.chatFragments.length > 0;

  return (
    <div style={CENTER_BLOCK}>
      <label htmlFor={`${id}-idea`} style={PROMPT_TEXT}>{t("ai.draft.promptHeading")}</label>
      <span id={`${id}-hint`} style={muted}>{t("ai.draft.ideaHint")}</span>
      <textarea
        id={`${id}-idea`}
        ref={inputRef}
        aria-describedby={`${id}-hint`}
        value={ws.idea}
        readOnly={busy}
        style={IDEA_EDITOR}
        onChange={(ev) => draftWorkspaceHost.editWorkspace({ type: "idea", value: ev.currentTarget.value })}
      />

      <div style={TOGGLE_ROW}>
        <button type="button" style={button} aria-expanded={examplesOpen} aria-controls={`${id}-examples`}
          onClick={() => setExamplesOpen(!examplesOpen)}>
          {t(examplesOpen ? "ai.draft.hideExamples" : "ai.draft.examples")}
        </button>
        <button type="button" style={button} aria-expanded={contextOpen} aria-controls={`${id}-context`}
          onClick={() => setContextOpen(!contextOpen)}>
          {t("ai.draft.contextToggle")}
        </button>
      </div>

      {!contextOpen && hasChips && (
        <div style={CHIPS}>
          {ws.executor.trim() && (
            <button type="button" style={CHIP} disabled={busy}
              onClick={() => draftWorkspaceHost.editWorkspace({ type: "executor", value: "" })}>
              {t("ai.draft.executorChip")} ×
            </button>
          )}
          {ws.auth.chatFragments.length > 0 && (
            <button type="button" style={CHIP}
              onClick={() => draftWorkspaceHost.revokeChatReferences()}>
              {t("ai.draft.chatChip")} ({ws.auth.chatFragments.length}) ×
            </button>
          )}
          {ws.references.length > 0 && (
            <button type="button" style={CHIP} disabled={busy}
              onClick={() => syncReferences(initialReferenceDrafts([]))}>
              {t("ai.draft.referencesChip")} ({ws.references.length}) ×
            </button>
          )}
          {ws.sources.length > 0 && (
            <button type="button" style={CHIP} disabled={busy}
              onClick={() => draftWorkspaceHost.editWorkspace({ type: "query", value: "" })}>
              {t("ai.draft.sources")} ({ws.sources.length}) ×
            </button>
          )}
        </div>
      )}

      {examplesOpen && (
        <div id={`${id}-examples`} style={SUB_PANEL}>
          {EXAMPLES.map(({ titleKey, ideaKey, tipKey }) => {
            const title = t(titleKey);
            const value = t(ideaKey);
            return (
              <div key={titleKey} style={EXAMPLE}>
                <div style={HEADER_TITLE}>
                  <strong>{title}</strong>
                  {canFill && (
                    <button type="button" style={button} disabled={busy}
                      aria-label={`${t("ai.draft.useExample")}: ${title}`}
                      onClick={() => {
                        draftWorkspaceHost.editWorkspace({ type: "fillExample", value });
                        setExamplesOpen(false);
                        inputRef.current?.focus({ preventScroll: true });
                      }}>
                      {t("ai.draft.useExample")}
                    </button>
                  )}
                </div>
                <div>{value}</div>
                <span style={muted}>{t(tipKey)}</span>
              </div>
            );
          })}
          <span style={muted}>{t("ai.draft.reuseTip").replace("{action}", t("ai.refine"))}</span>
        </div>
      )}

      {contextOpen && (
        <div id={`${id}-context`} style={SUB_PANEL}>
          <span style={muted}>{t("ai.draft.contextIntro")}</span>

          <div style={FIELD}>
            <label htmlFor={`${id}-executor`} style={LABEL}>{t("ai.draft.executorField")}</label>
            <textarea
              id={`${id}-executor`}
              value={ws.executor}
              maxLength={DRAFT_LIMITS.executor}
              rows={2}
              readOnly={busy}
              placeholder={t("ai.draft.executorExample")}
              style={textArea}
              onChange={(ev) => draftWorkspaceHost.editWorkspace({ type: "executor", value: ev.currentTarget.value })}
            />
            <span style={muted}>{t("ai.draft.executorHelp")}</span>
          </div>

          <div style={FIELD}>
            <div style={HEADER_TITLE}>
              <label htmlFor={`${id}-ref-0`} style={LABEL}>{t("ai.draft.references")}</label>
              <span style={muted}>
                {t("ai.draft.refCount")
                  .replace("{used}", String(totalRefChars))
                  .replace("{limit}", String(DRAFT_LIMITS.references))}
              </span>
            </div>
            {refDrafts.map((refItem, idx) => (
              <div key={refItem.id} style={FIELD}>
                <div style={HEADER_TITLE}>
                  <select
                    aria-label={t("ai.draft.refPurposeLabel")}
                    style={select}
                    value={refItem.purpose}
                    disabled={busy}
                    onChange={(ev) => {
                      const nextPurpose = ev.currentTarget.value as DraftReferenceRecord["purpose"];
                      syncReferences(updateReferenceDraft(refDrafts, idx, { purpose: nextPurpose }));
                    }}
                  >
                    {REFERENCE_PURPOSES.map(({ value, label }) => (
                      <option key={value} value={value}>{t(label)}</option>
                    ))}
                  </select>
                  {refDrafts.length > 1 && (
                    <button
                      type="button"
                      style={button}
                      disabled={busy}
                      onClick={() => syncReferences(removeReferenceDraft(refDrafts, idx))}
                    >
                      {t("ai.draft.refRemove")}
                    </button>
                  )}
                </div>
                <textarea
                  id={`${id}-ref-${idx}`}
                  value={refItem.text}
                  rows={2}
                  readOnly={busy}
                  placeholder={t("ai.draft.refPlaceholder")}
                  style={textArea}
                  onChange={(ev) => {
                    const nextText = ev.currentTarget.value;
                    syncReferences(updateReferenceDraft(refDrafts, idx, { text: nextText }));
                  }}
                />
              </div>
            ))}
            {refExceedsLimit && (
              <div role="alert" style={ERROR_BOX}>
                <span>{t("ai.draft.error.inputLimit")}</span>
              </div>
            )}
            <div>
              <button
                type="button"
                style={button}
                disabled={busy || refExceedsLimit || totalRefChars >= DRAFT_LIMITS.references}
                onClick={() => setRefDrafts(addReferenceDraft(refDrafts))}
              >
                {t("ai.draft.refAdd")}
              </button>
            </div>
            <span style={muted}>{t("ai.draft.referencesHelp")}</span>
          </div>

          <div style={FIELD}>
            <label htmlFor={`${id}-query`} style={LABEL}>{t("ai.draft.query")}</label>
            <div style={TOGGLE_ROW}>
              <input
                id={`${id}-query`}
                type="text"
                maxLength={240}
                value={ws.query}
                disabled={busy}
                placeholder={t("ai.draft.queryPlaceholder")}
                style={{ ...textInput, flex: "1 1 180px" }}
                onChange={(ev) => draftWorkspaceHost.editWorkspace({ type: "query", value: ev.currentTarget.value })}
              />
              <button type="button" style={button} disabled={busy || !ws.query.trim()}
                onClick={() => void draftWorkspaceHost.searchSources()}>
                {t("ai.draft.search")}
              </button>
            </div>
            <span style={muted}>{t("ai.draft.queryHint")}</span>
            {searchNotice && <span role="status" style={muted}>{t(searchNotice)}</span>}
            {ws.sources.length > 0 && <SourceList t={t} sources={ws.sources} />}
          </div>

          <ChatContextSection t={t} ws={ws} chatPreview={chatPreview} targetProbe={targetProbe} busy={busy} />
        </div>
      )}
    </div>
  );
}

function QuestionsScreen({
  t, ws, busy, noticeKey, firstRef,
}: {
  t: TranslateNS<"prompt-enhancer">;
  ws: DraftWorkspaceSession;
  busy: boolean;
  noticeKey: PromptEnhancerKey;
  firstRef: React.MutableRefObject<HTMLTextAreaElement | null>;
}): React.ReactElement {
  return (
    <div style={BRIEF_STACK}>
      <div role="status" style={SUB_PANEL}>
        <span style={muted}>{t(noticeKey)}</span>
      </div>
      {ws.questions.map((q: ShownDraftQuestion, idx: number) => {
        const draft = ws.answerDrafts[q.id] ?? { selected: [], text: "" };
        return (
          <fieldset key={q.id} style={QUESTION} disabled={busy}>
            <legend style={LABEL}>{q.question}</legend>
            <span style={muted}>{q.impact}</span>
            {q.type !== "text" && (
              <div style={TOGGLE_ROW} role={q.type === "single" ? "radiogroup" : "group"} aria-label={q.question}>
                {q.options.map((opt) => {
                  const selected = draft.selected.includes(opt);
                  const recommended = q.recommendation?.option === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      role={q.type === "single" ? "radio" : undefined}
                      style={selected ? primaryButton : button}
                      aria-checked={q.type === "single" ? selected : undefined}
                      aria-pressed={q.type === "multiple" ? selected : undefined}
                      onClick={() => draftWorkspaceHost.editWorkspace({ type: "toggleOption", questionId: q.id, option: opt })}
                    >
                      {opt}
                      {recommended ? ` · ${t("ai.draft.recommended")}` : ""}
                    </button>
                  );
                })}
              </div>
            )}
            {q.type !== "text" && q.recommendation && (
              <span style={muted}>{t("ai.draft.recommended")}: {q.recommendation.option} — {q.recommendation.reason}</span>
            )}
            <textarea
              ref={idx === 0 ? firstRef : undefined}
              aria-label={q.question}
              placeholder={t("ai.draft.answer")}
              value={draft.text}
              rows={2}
              style={textArea}
              onChange={(ev) => draftWorkspaceHost.editWorkspace({ type: "answerText", questionId: q.id, text: ev.currentTarget.value })}
            />
          </fieldset>
        );
      })}
    </div>
  );
}

function CheckpointScreen({
  t, ws, busy, canDirect, onDirect, onContinue, onViewOldDraft, primaryRef,
}: {
  t: TranslateNS<"prompt-enhancer">;
  ws: DraftWorkspaceSession;
  busy: boolean;
  canDirect: boolean;
  onDirect: () => void;
  onContinue: () => void;
  onViewOldDraft: () => void;
  primaryRef: React.MutableRefObject<HTMLButtonElement | null>;
}): React.ReactElement {
  const staged = ws.checkpoint?.stagedQuestions ?? [];
  return (
    <div style={BRIEF_STACK}>
      <p style={PROMPT_TEXT}>
        {t("ai.draft.checkpointMessage").replace("{round}", String(ws.checkpoint?.afterRound ?? ws.roundCount))}
      </p>
      <span style={muted}>{t("ai.draft.checkpointHint")}</span>
      {staged.length > 0 && (
        <div style={SUB_PANEL}>
          <span style={LABEL}>{t("ai.draft.checkpointOpenQuestions")}</span>
          <ul style={LIST}>
            {staged.map((q, i) => (
              <li key={`${i}-${q.question}`}>
                <strong>{q.question}</strong>
                {q.impact ? ` — ${q.impact}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div style={actions}>
        {ws.result && (
          <button type="button" style={button} disabled={busy} onClick={onViewOldDraft}>
            {t("ai.draft.viewOldDraft")}
          </button>
        )}
        <button type="button" style={button} disabled={busy || !canDirect} onClick={onDirect}>
          {t("ai.draft.generateNow")}
        </button>
        <button ref={primaryRef} type="button" style={primaryButton} disabled={busy} onClick={onContinue}>
          {t("ai.draft.continueClarify")}
        </button>
      </div>
    </div>
  );
}

function StoppedScreen({
  t, ws, busy, canDirect, onDirect, onOpenCorrection, onViewOldDraft, primaryRef,
}: {
  t: TranslateNS<"prompt-enhancer">;
  ws: DraftWorkspaceSession;
  busy: boolean;
  canDirect: boolean;
  onDirect: () => void;
  onOpenCorrection: () => void;
  onViewOldDraft: () => void;
  primaryRef: React.MutableRefObject<HTMLButtonElement | null>;
}): React.ReactElement {
  return (
    <div style={BRIEF_STACK}>
      <p style={PROMPT_TEXT}>{ws.stopped?.reason || t("ai.draft.stoppedHint")}</p>
      <div style={actions}>
        {ws.result && (
          <button type="button" style={button} disabled={busy} onClick={onViewOldDraft}>
            {t("ai.draft.viewOldDraft")}
          </button>
        )}
        <button type="button" style={button} disabled={busy || projectCorrectionTargets(ws).length === 0} onClick={onOpenCorrection}>
          {t("ai.draft.correctBrief")}
        </button>
        <button ref={primaryRef} type="button" style={primaryButton} disabled={busy || !canDirect} onClick={onDirect}>
          {t("ai.draft.generateNow")}
        </button>
      </div>
    </div>
  );
}

function ResultScreen({
  t, ws, wide, busy, hasUndoConfirm, compareOpen, setCompareOpen, compareSide, setCompareSide,
  moreOpen, setMoreOpen, canCheck, canRefine, canRevise, canRegenerate,
  onExitOldDraft, onAdoptOldDraft, onGenerateFromNew, onRunCheck, onRunRefine,
  onOpenReport, onRegenerate, onAbandon, onRevise, onRequestUndo, onConfirmUndo, onCancelUndo, editorRef,
}: {
  t: TranslateNS<"prompt-enhancer">;
  ws: DraftWorkspaceSession;
  wide: boolean;
  busy: boolean;
  hasUndoConfirm: boolean;
  compareOpen: boolean;
  setCompareOpen: (open: boolean) => void;
  compareSide: "before" | "after";
  setCompareSide: (side: "before" | "after") => void;
  moreOpen: boolean;
  setMoreOpen: (open: boolean) => void;
  canCheck: boolean;
  canRefine: boolean;
  canRevise: boolean;
  canRegenerate: boolean;
  onExitOldDraft: () => void;
  onAdoptOldDraft: () => void;
  onGenerateFromNew: () => void;
  onRunCheck: () => void;
  onRunRefine: () => void;
  onOpenReport: () => void;
  onRegenerate: () => void;
  onAbandon: () => void;
  onRevise: () => void;
  onRequestUndo: () => void;
  onConfirmUndo: () => void;
  onCancelUndo: () => void;
  editorRef: React.MutableRefObject<HTMLTextAreaElement | null>;
}): React.ReactElement {
  const editorId = React.useId();
  const feedbackId = React.useId();
  const diff = projectOldDraftDiff(ws);
  const displayBody = ws.viewingOldDraft && ws.result ? ws.result.modelBody : ws.body;

  return (
    <div style={EDITOR_COL}>
      {ws.viewingOldDraft && (
        <div role="status" style={WARN_BOX}>
          <strong style={LABEL}>{t("ai.draft.oldDraftBanner")}</strong>
          {(diff.oldGoal || diff.currentGoal || diff.oldDeliverable || diff.currentDeliverable) && (
            <div style={FIELD}>
              {diff.oldGoal && <span style={muted}>{t("ai.draft.oldDraftGoal")}: {diff.oldGoal}{diff.oldDeliverable ? ` · ${diff.oldDeliverable}` : ""}</span>}
              {diff.currentGoal && <span style={muted}>{t("ai.draft.currentGoal")}: {diff.currentGoal}{diff.currentDeliverable ? ` · ${diff.currentDeliverable}` : ""}</span>}
            </div>
          )}
          {diff.conflicts.hardConflicts.length > 0 && (
            <span style={muted}>{t("ai.draft.error.hardConflict")}</span>
          )}
          {diff.reauthRequired && (
            <span style={muted}>{t("ai.draft.error.reauthRequired")}</span>
          )}
          <div style={TOGGLE_ROW}>
            <button type="button" style={button} disabled={busy} onClick={onExitOldDraft}>
              {t("ai.draft.exitOldDraft")}
            </button>
            <button type="button" style={button} disabled={busy || !canRegenerate} onClick={onGenerateFromNew}>
              {t("ai.draft.generateFromNewBrief")}
            </button>
            <button type="button" style={primaryButton} disabled={busy || !diff.canAdopt} onClick={onAdoptOldDraft}>
              {t("ai.draft.adoptOldDraft")}
            </button>
          </div>
        </div>
      )}
      {!ws.viewingOldDraft && diff.diverged && (
        <div role="status" style={SUB_PANEL}>
          <div style={HEADER_TITLE}>
            <span style={muted}>{t("ai.draft.status.diverged")}</span>
            <button type="button" style={button} disabled={busy || !canRegenerate} onClick={onGenerateFromNew}>
              {t("ai.draft.generateFromNewBrief")}
            </button>
          </div>
        </div>
      )}
      {!ws.viewingOldDraft && (
        <div style={RECEIVER_ROW}>
          <label htmlFor={editorId} style={LABEL}>{t("ai.draft.result")}</label>
          <div style={TOGGLE_ROW}>
            <button type="button" style={button} disabled={busy || !canCheck} onClick={onRunCheck}>
              {t("ai.check")}
            </button>
            <button type="button" style={button} disabled={busy || !canRefine} onClick={onRunRefine}>
              {t("ai.refine")}
            </button>
            <button type="button" style={button} disabled={busy} aria-expanded={moreOpen} onClick={() => setMoreOpen(!moreOpen)}>
              {t("ai.draft.moreActions")} ▾
            </button>
          </div>
        </div>
      )}
      {!ws.viewingOldDraft && moreOpen && (
        <div style={TOGGLE_ROW}>
          <button type="button" style={button} disabled={busy || !canRegenerate} onClick={onRegenerate}>
            {t("ai.draft.regenerate")}
          </button>
          {ws.checked && (
            <button type="button" style={button} disabled={busy} onClick={onOpenReport}>
              {t("ai.draft.viewReport")}
            </button>
          )}
          <button type="button" style={button} disabled={busy} onClick={onAbandon}>
            {t("ai.draft.abandon")}
          </button>
        </div>
      )}
      {ws.viewingOldDraft && <label htmlFor={editorId} style={LABEL}>{t("ai.draft.result")}</label>}
      {hasUndoConfirm && ws.undo && (
        <div role="region" aria-label={t("ai.draft.undoConfirmTitle")} style={WARN_BOX}>
          <strong style={LABEL}>{t("ai.draft.undoConfirmTitle")}</strong>
          <span style={muted}>{t("ai.draft.undoConfirmMessage")}</span>
          <div style={actions}>
            <button type="button" style={button} onClick={onCancelUndo}>{t("manager.confirm.cancel")}</button>
            <button type="button" style={primaryButton} onClick={onConfirmUndo}>{t("ai.draft.undoConfirmOk")}</button>
          </div>
        </div>
      )}
      {!ws.viewingOldDraft && ws.undo && (
        <div style={TOGGLE_ROW}>
          <button type="button" style={button} disabled={busy} aria-expanded={compareOpen} onClick={() => setCompareOpen(!compareOpen)}>
            {t("ai.draft.compareToggle")}
          </button>
          <button type="button" style={button} disabled={busy} onClick={onRequestUndo}>
            {t("ai.draft.undoRevision")}
          </button>
        </div>
      )}
      {!ws.viewingOldDraft && ws.undo && compareOpen && (
        <div style={SUB_PANEL}>
          {wide ? (
            <div style={COMPARE_GRID}>
              <div style={FIELD}>
                <span style={muted}>{t("ai.draft.compareBefore")}</span>
                <pre style={PREVIEW_BOX}>{ws.undo.previousBody}</pre>
              </div>
              <div style={FIELD}>
                <span style={muted}>{t("ai.draft.compareAfter")}</span>
                <pre style={PREVIEW_BOX}>{ws.body}</pre>
              </div>
            </div>
          ) : (
            <div style={FIELD}>
              <div style={TOGGLE_ROW}>
                <button type="button" style={compareSide === "before" ? primaryButton : button} aria-pressed={compareSide === "before"} onClick={() => setCompareSide("before")}>
                  {t("ai.draft.compareBefore")}
                </button>
                <button type="button" style={compareSide === "after" ? primaryButton : button} aria-pressed={compareSide === "after"} onClick={() => setCompareSide("after")}>
                  {t("ai.draft.compareAfter")}
                </button>
              </div>
              <pre style={PREVIEW_BOX}>{compareSide === "before" ? ws.undo.previousBody : ws.body}</pre>
            </div>
          )}
        </div>
      )}
      <textarea
        id={editorId}
        ref={editorRef}
        value={displayBody}
        readOnly={busy || ws.viewingOldDraft}
        style={RESULT_EDITOR}
        onChange={(ev) => draftWorkspaceHost.editWorkspace({ type: "body", value: ev.currentTarget.value })}
      />
      {!ws.viewingOldDraft && (
        <div style={TOGGLE_ROW}>
          <textarea
            id={feedbackId}
            aria-label={t("ai.draft.feedbackPlaceholder")}
            placeholder={t("ai.draft.feedbackPlaceholder")}
            value={ws.feedback}
            maxLength={DRAFT_FEEDBACK_MAX_LENGTH}
            rows={2}
            readOnly={busy}
            style={{ ...textArea, flex: "1 1 240px" }}
            onChange={(ev) => draftWorkspaceHost.editWorkspace({ type: "feedback", value: ev.currentTarget.value })}
          />
          <button type="button" style={button} disabled={busy || !canRevise} onClick={onRevise}>
            {t("ai.draft.reviseAction")}
          </button>
        </div>
      )}
    </div>
  );
}

function ReceiverPicker({
  t, provider, model, onClose,
}: {
  t: TranslateNS<"prompt-enhancer">;
  provider: string;
  model: string;
  onClose: () => void;
}): React.ReactElement {
  const [list, setList] = React.useState<AiSelectable[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    let alive = true;
    api.listAiProviders().then(
      (items) => { if (alive) setList(items); },
      (err: unknown) => {
        if (!alive) return;
        setList([]);
        setError(reasonOf(err));
      },
    );
    return () => { alive = false; };
  }, []);

  const known = list ?? [];
  const providers = providerOptions(known, provider, t("settings.ai.auto"));
  const models = modelOptions(known, provider, model, t("settings.ai.auto"));

  const applyPatches = async (patches: Array<{ aiProvider?: string; aiModel?: string }>): Promise<void> => {
    setSaving(true);
    setError(null);
    try {
      for (const patch of patches) await updateSettings(patch);
    } catch (err) {
      setError(reasonOf(err));
    } finally {
      setSaving(false);
    }
  };

  const changeProvider = (next: string): void => {
    const owned = known.find((item) => item.provider === next)?.models.some((m) => m.id === model) === true;
    const nextModel = owned ? model : "";
    const patches = nextModel === model ? [{ aiProvider: next }] : [{ aiModel: nextModel }, { aiProvider: next }];
    void applyPatches(patches);
  };

  return (
    <div style={SUB_PANEL}>
      <div style={HEADER_TITLE}>
        <strong style={LABEL}>{t("ai.draft.receiverSelect")}</strong>
        <button type="button" style={button} onClick={onClose}>{t("ai.close")}</button>
      </div>
      <div style={TOGGLE_ROW}>
        <select
          aria-label={t("settings.ai.provider")}
          style={select}
          value={provider}
          disabled={saving}
          onChange={(ev) => changeProvider(ev.currentTarget.value)}
        >
          {providers.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
        </select>
        <select
          aria-label={t("settings.ai.model")}
          style={select}
          value={model}
          disabled={saving || provider === ""}
          onChange={(ev) => void applyPatches([{ aiModel: ev.currentTarget.value }])}
        >
          {models.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
        </select>
      </div>
      {list === null && <span style={muted}>{t("settings.ai.loading")}</span>}
      {error && <span role="alert" style={muted}>{error}</span>}
      <span style={muted}>{t("ai.draft.receiverSettingsHint")}</span>
    </div>
  );
}

function SourceList({ t, sources }: { t: TranslateNS<"prompt-enhancer">; sources: readonly PromptDraftSource[] }): React.ReactElement {
  return (
    <details style={DETAILS}>
      <summary>{t("ai.draft.sources")} · {t("ai.draft.sourceLead")}</summary>
      <ul style={LIST}>
        {sources.map(({ url, title, snippet }) => (
          <li key={url}>
            <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: TOKEN.accent }}>{title || url}</a>
            {snippet && <div style={muted}>{snippet}</div>}
          </li>
        ))}
      </ul>
    </details>
  );
}

const SURFACE: React.CSSProperties = {
  ...overlayBase,
  display: "flex",
  flexDirection: "column",
  width: "min(920px, calc(100vw - 32px))",
  height: "min(680px, calc(100dvh - 32px))",
  maxWidth: "calc(100vw - 24px)",
  maxHeight: "calc(100dvh - 24px)",
  overflow: "hidden",
  fontSize: 12,
};

const HEADER: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  flexWrap: "wrap",
  padding: "10px 14px",
  borderBottom: `1px solid ${TOKEN.border}`,
  flex: "0 0 auto",
};

const HEADER_TITLE: React.CSSProperties = { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" };
const HEADER_ACTIONS: React.CSSProperties = { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" };
const BODY: React.CSSProperties = {
  flex: "1 1 auto",
  minHeight: 0,
  overflowY: "auto",
  padding: 14,
  display: "flex",
  flexDirection: "column",
  gap: 10,
};

const FOOTER: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 8,
  padding: "10px 14px",
  borderTop: `1px solid ${TOKEN.border}`,
  flex: "0 0 auto",
};

const CENTER_BLOCK: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 10,
  width: "min(680px, 100%)",
  margin: "0 auto",
  flexShrink: 0,
};

const PROMPT_TEXT: React.CSSProperties = { fontSize: 15, fontWeight: 600, color: TOKEN.fg, margin: 0 };
const IDEA_EDITOR: React.CSSProperties = { ...textArea, minHeight: "clamp(120px, 26dvh, 220px)", fontSize: 13, padding: 10 };
const TOGGLE_ROW: React.CSSProperties = { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" };
const CHIPS: React.CSSProperties = { display: "flex", gap: 6, flexWrap: "wrap" };
const CHIP: React.CSSProperties = { ...button, borderRadius: 999, padding: "2px 10px" };
const SUB_PANEL: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 8,
  padding: 10,
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 8,
  background: TOKEN.hover,
  flexShrink: 0,
};
const EXAMPLE: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 4, paddingInlineStart: 8, borderInlineStart: `2px solid ${TOKEN.border}` };
const FIELD: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 4, flexShrink: 0 };
const LABEL: React.CSSProperties = { fontWeight: 600, color: TOKEN.fg };
const QUESTION: React.CSSProperties = { margin: 0, padding: "6px 0", border: 0, display: "flex", flexDirection: "column", gap: 6 };
const STATUS_BAR: React.CSSProperties = { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" };
const STATUS_BADGE: React.CSSProperties = {
  alignSelf: "flex-start",
  padding: "2px 8px",
  borderRadius: 999,
  border: `1px solid ${TONE.warn}`,
  color: TONE.warn,
  fontSize: 11,
  fontWeight: 600,
};
const STATUS_TAG: React.CSSProperties = {
  padding: "1px 6px",
  borderRadius: 4,
  border: `1px solid ${TOKEN.border}`,
  color: TOKEN.muted,
  fontSize: 11,
};
const ERROR_BOX: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  flexWrap: "wrap",
  padding: "8px 10px",
  borderRadius: 8,
  border: `1px solid ${TONE.warn}`,
  color: TOKEN.fg,
};
const WARN_BOX: React.CSSProperties = { ...SUB_PANEL, borderColor: TONE.warn };
const COMPARE_GRID: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 8 };
const PREVIEW_BOX: React.CSSProperties = {
  margin: 0,
  padding: 8,
  maxHeight: 160,
  overflow: "auto",
  whiteSpace: "pre-wrap",
  overflowWrap: "anywhere",
  borderRadius: 6,
  border: `1px solid ${TOKEN.border}`,
  background: TOKEN.bg,
  color: TOKEN.fg,
  fontFamily: "inherit",
  fontSize: 12,
  lineHeight: 1.5,
  flexShrink: 0,
  userSelect: "text",
  cursor: "text",
};
const DETAILS: React.CSSProperties = { color: TOKEN.muted, overflowWrap: "anywhere" };
const LIST: React.CSSProperties = { margin: "4px 0 0", paddingInlineStart: 18, display: "grid", gap: 2 };
const RESULT_GRID: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(200px, 1fr) minmax(0, 2fr)",
  gap: 12,
  flex: "1 1 auto",
  minHeight: 0,
};
const RESULT_STACK: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 10, flex: "1 1 auto", minHeight: 0 };
const BRIEF_ASIDE: React.CSSProperties = {
  overflowY: "auto",
  minHeight: 0,
  paddingInlineEnd: 8,
  borderInlineEnd: `1px solid ${TOKEN.border}`,
};
const BRIEF_STACK: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 8 };
const EDITOR_COL: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 6, minHeight: 0, flex: "1 1 auto" };
const RESULT_EDITOR: React.CSSProperties = {
  ...textArea,
  flex: "1 1 auto",
  minHeight: "clamp(200px, 42dvh, 460px)",
  fontSize: 13,
  padding: 10,
  resize: "vertical",
};
const RECEIVER_ROW: React.CSSProperties = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" };
const RECEIVER_INFO: React.CSSProperties = { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" };
const RECEIVER_VALUE: React.CSSProperties = { fontWeight: 600, fontSize: 11 };
const RECEIVER_ACTIONS: React.CSSProperties = { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" };
const FOOTER_ACTIONS: React.CSSProperties = { ...actions, justifyContent: "flex-end" };
const CHAT_LIST: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 8, maxHeight: 260, overflowY: "auto", flexShrink: 0 };
const CHAT_ITEM: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
  padding: 6,
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 6,
  background: TOKEN.bg,
  flexShrink: 0,
};
const CHAT_ITEM_HEADER: React.CSSProperties = { ...HEADER_TITLE, cursor: "pointer" };
const CHAT_PREVIEW_TEXT: React.CSSProperties = {
  margin: 0,
  padding: "4px 8px",
  flexShrink: 0,
  minHeight: 24,
  maxHeight: 160,
  overflowY: "auto",
  whiteSpace: "pre-wrap",
  overflowWrap: "anywhere",
  borderInlineStart: `2px solid ${TOKEN.border}`,
  background: TOKEN.hover,
  borderRadius: 4,
  color: TOKEN.fg,
  fontFamily: "inherit",
  fontSize: 12,
  lineHeight: 1.5,
  userSelect: "text",
  cursor: "text",
};
const DISABLED_PRIMARY_BUTTON: React.CSSProperties = { ...primaryButton, opacity: 0.45, cursor: "not-allowed" };
const CHAT_SECTION_DIVIDER: React.CSSProperties = {
  ...FIELD,
  paddingTop: 8,
  borderTop: `1px solid ${TOKEN.border}`,
};
const CHAT_NOTICE_ROW: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  flexWrap: "wrap",
  padding: "6px 8px",
  borderInlineStart: `2px solid ${TOKEN.border}`,
  flexShrink: 0,
};
