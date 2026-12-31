import * as React from "react";
import type { TranslateNS } from "@deepseek-ai/dsh-client-ui-slots";
import type { ConstraintWarning, LowConfidenceWarningCode } from "../../draft-constraints.ts";
import type { PromptDraftSearchResult, PromptDraftSource } from "../../types.ts";
import { DRAFT_LIMITS } from "../../draft-limits.ts";
import { reasonOf } from "../../err-text.ts";
import { api, type AiSelectable } from "../utils/api.ts";
import { actions, button, dialogTitle, muted, primaryButton, select, textArea, textInput } from "../utils/dialog-style.ts";
import {
  canFillWorkspaceExample,
  type DraftReferenceRecord,
  type DraftTurnIntent,
  type DraftWorkspaceSession,
  type ShownDraftQuestion,
} from "../utils/draft-session.ts";
import {
  canSubmitDraftTurn,
  draftWorkspaceHost,
  type DraftTargetProbeState,
  type DraftWorkspaceHostSnapshot,
} from "../utils/draft-workspace-host.ts";
import type { PromptEnhancerKey } from "../utils/i18n.ts";
import { modelOptions, providerOptions } from "../utils/settings-options.ts";
import { updateSettings, useSettings } from "../utils/settings-store.ts";
import { TOKEN, TONE, overlayBase } from "../utils/theme.ts";

interface Props {
  t: TranslateNS<"prompt-enhancer">;
  snapshot: DraftWorkspaceHostSnapshot;
  confirmOpen: boolean;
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
  const prevTargetCfg = React.useRef(`${settings.aiProvider}\0${settings.aiModel}`);
  const surfaceRef = React.useRef<HTMLElement | null>(null);
  const primaryRef = React.useRef<HTMLTextAreaElement | HTMLButtonElement | null>(null);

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
    if (!ws || pickerOpen || confirmOpen) return;
    primaryRef.current?.focus({ preventScroll: true });
  }, [ws?.sessionId, ws?.step]);

  if (!ws) return null;

  const busy = snapshot.view.waiting;
  const busyKey = snapshot.view.busyKey;
  const canStartSmart = canSubmitDraftTurn(snapshot, { action: "start", mode: "smart" });
  const canStartDirect = canSubmitDraftTurn(snapshot, { action: "start", mode: "direct" });
  const copyLabel: PromptEnhancerKey = snapshot.copyFeedback?.label ?? "ai.copy";
  const receiver = receiverSummary(t, snapshot.targetProbe);
  const needsReceiver = snapshot.targetProbe.kind !== "ready";
  const stepTitle: PromptEnhancerKey =
    ws.step === "questions" ? "ai.draft.stepQuestions"
    : ws.step === "checkpoint" ? "ai.draft.stepCheckpoint"
    : ws.step === "stopped" ? "ai.draft.stepStopped"
    : ws.step === "result" ? "ai.draft.result"
    : "ai.draft.title";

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
    if (pickerOpen) {
      setPickerOpen(false);
    } else if (examplesOpen) {
      setExamplesOpen(false);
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

  const stoppedDirectIntent = (): DraftTurnIntent =>
    ws.stopped?.origin === "answer"
      ? { action: "answer", mode: "direct" }
      : ws.result
        ? { action: "regenerate", mode: "direct" }
        : { action: "start", mode: "direct" };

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
          {ws.roundCount > 0 && (
            <span style={muted}>{t("ai.draft.roundLabel").replace("{round}", String(ws.roundCount))}</span>
          )}
        </div>
        <div style={HEADER_ACTIONS}>
          {ws.step === "result" && (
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
          <button type="button" style={button} onClick={() => draftWorkspaceHost.hideWorkspace()}>
            {t("ai.close")}
          </button>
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
        {snapshot.errorKey !== null && (
          <div role="alert" style={ERROR_BOX}>
            <span>{t(snapshot.errorKey)}</span>
            {snapshot.canRetry && (
              <button type="button" style={button} onClick={() => void draftWorkspaceHost.retryLastTurn()}>
                {t("ai.retry")}
              </button>
            )}
          </div>
        )}

        {ws.step === "idea" && (
          <IdeaScreen
            t={t}
            ws={ws}
            busy={busy}
            examplesOpen={examplesOpen}
            setExamplesOpen={setExamplesOpen}
            contextOpen={contextOpen}
            setContextOpen={setContextOpen}
            inputRef={primaryRef as React.MutableRefObject<HTMLTextAreaElement | null>}
          />
        )}

        {ws.step === "questions" && (
          <QuestionsScreen
            t={t}
            ws={ws}
            busy={busy}
            firstRef={primaryRef as React.MutableRefObject<HTMLTextAreaElement | null>}
          />
        )}

        {ws.step === "checkpoint" && (
          <div style={CENTER_BLOCK}>
            <p style={PROMPT_TEXT}>
              {t("ai.draft.checkpointMessage").replace("{round}", String(ws.checkpoint?.afterRound ?? ws.roundCount))}
            </p>
            <span style={muted}>{t("ai.draft.checkpointHint")}</span>
            <div style={actions}>
              <button type="button" style={button} disabled={busy || !canSubmitDraftTurn(snapshot, { action: "answer", mode: "direct" })}
                onClick={() => submit({ action: "answer", mode: "direct" })}>
                {t("ai.draft.generateNow")}
              </button>
              <button
                ref={(el) => { primaryRef.current = el; }}
                type="button"
                style={primaryButton}
                disabled={busy}
                onClick={() => draftWorkspaceHost.editWorkspace({ type: "continueCheckpoint" })}
              >
                {t("ai.draft.continueClarify")}
              </button>
            </div>
          </div>
        )}

        {ws.step === "stopped" && (
          <div style={CENTER_BLOCK}>
            <p style={PROMPT_TEXT}>{ws.stopped?.reason || t("ai.draft.stoppedHint")}</p>
            <div style={actions}>
              <button
                ref={(el) => { primaryRef.current = el; }}
                type="button"
                style={primaryButton}
                disabled={busy || !canSubmitDraftTurn(snapshot, stoppedDirectIntent())}
                onClick={() => submit(stoppedDirectIntent())}
              >
                {t("ai.draft.generateNow")}
              </button>
            </div>
          </div>
        )}

        {ws.step === "result" && (
          <ResultScreen
            t={t}
            ws={ws}
            warnings={snapshot.warnings}
            wide={wide}
            busy={busy}
            editorRef={primaryRef as React.MutableRefObject<HTMLTextAreaElement | null>}
          />
        )}
      </div>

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
              <button type="button" style={button} disabled={busy}
                onClick={() => void draftWorkspaceHost.abandonCurrentWorkspace({ confirm: true })}>
                {t("ai.draft.abandon")}
              </button>
              <button type="button" style={button}
                disabled={busy || !canSubmitDraftTurn(snapshot, { action: "answer", mode: "direct" })}
                onClick={() => submit({ action: "answer", mode: "direct" })}>
                {t("ai.draft.generateNow")}
              </button>
              <button type="button" style={primaryButton}
                disabled={busy || !canSubmitDraftTurn(snapshot, { action: "answer", mode: "smart" })}
                onClick={() => submit({ action: "answer", mode: "smart" })}>
                {t("ai.draft.continueClarify")}
              </button>
            </>
          )}
          {(ws.step === "checkpoint" || ws.step === "stopped") && (
            <button type="button" style={button} disabled={busy}
              onClick={() => void draftWorkspaceHost.abandonCurrentWorkspace({ confirm: true })}>
              {t("ai.draft.abandon")}
            </button>
          )}
          {ws.step === "result" && (
            <>
              <button type="button" style={button} disabled={busy || !ws.body.trim()}
                onClick={() => void draftWorkspaceHost.copyBody()}>
                <span aria-live="polite">{t(copyLabel)}</span>
              </button>
            </>
          )}
        </div>
      </footer>
    </section>
  );
}

function IdeaScreen({
  t, ws, busy, examplesOpen, setExamplesOpen, contextOpen, setContextOpen, inputRef,
}: {
  t: TranslateNS<"prompt-enhancer">;
  ws: DraftWorkspaceSession;
  busy: boolean;
  examplesOpen: boolean;
  setExamplesOpen: (open: boolean) => void;
  contextOpen: boolean;
  setContextOpen: (open: boolean) => void;
  inputRef: React.MutableRefObject<HTMLTextAreaElement | null>;
}): React.ReactElement {
  const id = React.useId();
  const canFill = canFillWorkspaceExample(ws);
  const currentRef = ws.references[0];
  const refPurpose = currentRef?.purpose ?? "background";
  const refText = currentRef?.text ?? "";
  const searchNotice = ws.search && SEARCH_NOTICES[ws.search.status];
  const setReference = (purpose: DraftReferenceRecord["purpose"], text: string): void => {
    const references: DraftReferenceRecord[] = text.trim() ? [{ id: "ref1", purpose, text }] : [];
    draftWorkspaceHost.editWorkspace({ type: "references", references });
  };
  const hasChips = !!ws.executor.trim() || ws.references.length > 0 || ws.sources.length > 0;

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
          {ws.references.length > 0 && (
            <button type="button" style={CHIP} disabled={busy}
              onClick={() => draftWorkspaceHost.editWorkspace({ type: "references", references: [] })}>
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
              <label htmlFor={`${id}-references`} style={LABEL}>{t("ai.draft.references")}</label>
              <select
                aria-label={t("ai.draft.refPurposeLabel")}
                style={select}
                value={refPurpose}
                disabled={busy}
                onChange={(ev) => setReference(ev.currentTarget.value as DraftReferenceRecord["purpose"], refText)}
              >
                {REFERENCE_PURPOSES.map(({ value, label }) => (
                  <option key={value} value={value}>{t(label)}</option>
                ))}
              </select>
            </div>
            <textarea
              id={`${id}-references`}
              value={refText}
              maxLength={DRAFT_LIMITS.references}
              rows={2}
              readOnly={busy}
              style={textArea}
              onChange={(ev) => setReference(refPurpose, ev.currentTarget.value)}
            />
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
        </div>
      )}
    </div>
  );
}

function QuestionsScreen({
  t, ws, busy, firstRef,
}: {
  t: TranslateNS<"prompt-enhancer">;
  ws: DraftWorkspaceSession;
  busy: boolean;
  firstRef: React.MutableRefObject<HTMLTextAreaElement | null>;
}): React.ReactElement {
  return (
    <div style={CENTER_BLOCK}>
      {ws.brief && (
        <div style={SUB_PANEL}>
          <strong style={LABEL}>{t("ai.draft.currentBrief")}</strong>
          <div>{ws.brief.goal}</div>
          <span style={muted}>{ws.brief.deliverable}</span>
        </div>
      )}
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

function ResultScreen({
  t, ws, warnings, wide, busy, editorRef,
}: {
  t: TranslateNS<"prompt-enhancer">;
  ws: DraftWorkspaceSession;
  warnings: DraftWorkspaceHostSnapshot["warnings"];
  wide: boolean;
  busy: boolean;
  editorRef: React.MutableRefObject<HTMLTextAreaElement | null>;
}): React.ReactElement {
  const editorId = React.useId();
  const result = ws.result;
  const briefContent = (
    <div style={BRIEF_STACK}>
      {result?.brief && (
        <div style={FIELD}>
          <strong style={LABEL}>{t("ai.draft.understanding")}</strong>
          <div>{result.brief.goal}</div>
          <span style={muted}>{result.brief.deliverable}</span>
        </div>
      )}
      {warnings.length > 0 && (
        <div role="status" style={WARN_BOX}>
          <strong style={LABEL}>{t("ai.draft.warnings")}</strong>
          <ul style={LIST}>
            {warnings.map((w: ConstraintWarning, i) => (
              <li key={`${w.code}-${w.sourceId}-${i}`}>{t(WARNING_KEYS[w.code])}</li>
            ))}
          </ul>
        </div>
      )}
      {result && result.assumptions.length > 0 && (
        <details open style={DETAILS}>
          <summary>{t("ai.draft.assumptions")}</summary>
          <ul style={LIST}>{result.assumptions.map((item) => <li key={item}>{item}</li>)}</ul>
        </details>
      )}
      {result && result.missingInputs.length > 0 && (
        <details open style={DETAILS}>
          <summary>{t("ai.draft.missingInputs")}</summary>
          <ul style={LIST}>{result.missingInputs.map((item) => <li key={item}>{item}</li>)}</ul>
        </details>
      )}
      {result && result.toVerify.length > 0 && (
        <details open style={DETAILS}>
          <summary>{t("ai.draft.toVerify")}</summary>
          <ul style={LIST}>{result.toVerify.map((item) => <li key={item}>{item}</li>)}</ul>
        </details>
      )}
      {ws.sources.length > 0 && <SourceList t={t} sources={ws.sources} />}
    </div>
  );

  return (
    <div style={wide ? RESULT_GRID : RESULT_STACK}>
      {wide ? (
        <aside style={BRIEF_ASIDE} aria-label={t("ai.draft.currentBrief")}>{briefContent}</aside>
      ) : (
        <details style={SUB_PANEL}>
          <summary>{t("ai.draft.currentBrief")}</summary>
          {briefContent}
        </details>
      )}
      <div style={EDITOR_COL}>
        <label htmlFor={editorId} style={LABEL}>{t("ai.draft.result")}</label>
        <textarea
          id={editorId}
          ref={editorRef}
          value={ws.body}
          readOnly={busy}
          style={RESULT_EDITOR}
          onChange={(ev) => draftWorkspaceHost.editWorkspace({ type: "body", value: ev.currentTarget.value })}
        />
      </div>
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
    <details open style={DETAILS}>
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
};
const EXAMPLE: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 4, paddingInlineStart: 8, borderInlineStart: `2px solid ${TOKEN.border}` };
const FIELD: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 4 };
const LABEL: React.CSSProperties = { fontWeight: 600, color: TOKEN.fg };
const QUESTION: React.CSSProperties = { margin: 0, padding: "6px 0", border: 0, display: "flex", flexDirection: "column", gap: 6 };
const STATUS_BAR: React.CSSProperties = { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" };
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
