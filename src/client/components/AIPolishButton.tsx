/** Composer 的 AI 优化入口。每种模式都基于发起时的草稿快照。 */
import * as React from "react";
import type { PropsLocale, PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots";
import { canRender } from "../../overlay-claim.ts";
import type { PromptCheckFinding } from "../../types.ts";
import { PromptCheckReport } from "./PromptCheckReport.tsx";
import { PromptCheckRevisionPanel } from "./PromptCheckRevisionPanel.tsx";
import { PromptTemplateResult } from "./PromptTemplateResult.tsx";
import {
  ACTIONS, DISABLED_MODE, HEADER, MENU_BUTTON, MUTED, PANEL_BUTTON, pill, PILLS, PRIMARY, TEXTAREA,
} from "./ai-panel-styles.ts";
import {
  allocateDraftEntryGeneration,
  bindDraftEntry,
  draftExcerpt,
  hideDraftWorkspace,
  resumeDraftWorkspace,
  startNewDraftWorkspace,
  unbindDraftEntry,
  useChatDraftWorkspace,
} from "../utils/draft-workspace-host.ts";
import {
  applyCheckRevision, canUseCheckRevision, requestComposerApplication, snapshotComposerInput,
  type ComposerApplication, type ComposerApplicationSource,
} from "../utils/composer-application.ts";
import { aiErrorKey, keepVariablesFor, missingVariables } from "../utils/ai-flow.ts";
import { createAIRequestLifecycle } from "../utils/ai-request-lifecycle.ts";
import { recheckRoundTrip, type RoundTripSource } from "../utils/ai-round-trip.ts";
import { showsLabel } from "../utils/icon-only.ts";
import { TemplateVariablesDialog } from "./TemplateVariablesDialog.tsx";
import { api } from "../utils/api.ts";
import { notifyDataChanged } from "../utils/data-sync.ts";
import { useSettings } from "../utils/settings-store.ts";
import { createFromCapture } from "../utils/capture.ts";
import { retryTemplateWriteBack, saveTemplate } from "../utils/template-save.ts";
import { createTemplateRefinement, deriveTemplateRefinement } from "../utils/template-refine-session.ts";
import type { PromptEnhancerKey } from "../utils/i18n.ts";
import { seedRefinedDirection } from "../utils/refined-direction.ts";
import { TOKEN, overlayBase } from "../utils/theme.ts";
import { claimOverlayIfFree, getOverlayClaimSnapshot, releaseOverlay, useOverlayClaim } from "../utils/ui-state.ts";
import { useDismissOnOutside } from "../utils/dismiss-outside.ts";
import { beginCheckRevision, canCheckAgain, startCheck } from "../utils/check-revision.ts";
import {
  initialPanelState, panelWanted, reducePanel, selectPanelView,
  type CopyFeedback, type CopyTarget, type OptimizeMode,
} from "../utils/ai-panel-session.ts";
import { needsInsertionConfirmation } from "../utils/insert.ts";

/** 输入框旁「AI 优化」按钮。 */
export type AIPolishButtonProps =
  PropsRuntime<"conversation.input.left"> & PropsLocale<"prompt-enhancer">;

/**
 * 面板接线层：相位、转移、重置与视图都在 `utils/ai-panel-session.ts`（面板会话）；
 * 这里只做渲染与异步命令（HTTP、存库、Composer 写入），不再手写状态清单。
 * 注意面板里的 pill 对比（`done` 态）只是**同一份结果的两种样子**，不是库侧的版本切换：
 * 规格 §13.8 决定二把「原文 ↔ 优化稿」的并排对比与 `rollbackPrompt` swap 迁到管理面板详情页
 * （`PromptManagerModal`），故 `saved` 态只剩「已存入词库」+ **指向详情页的提示**，不再有切换按钮。
 */
/** 「已复制」的回退时长（与 P4 notice 同款：自动消失，不打断输入）。 */
const COPIED_MS = 2000;

/** 润色星标：内联四角星，不引任何图标依赖（不引 ui-primitives）。 */
function SparkleIcon(): React.ReactElement {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" style={ICON}>
      <path
        d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AIPolishButton({ t, sessionId, useInput, inputActions }: AIPolishButtonProps): React.ReactElement | null {
  const input = useInput((s) => s);
  const { draft, draftRev } = input;
  /**
   * 设置改读**共享响应式 store**（P8 T1）：宿主 scope 每次已提交变更都推一次快照，按钮的显隐与
   * 形状随之即时生效——不再是「mount 时读一次」。无 scope 时 store 给默认值，且无未就绪的 null 态。
   */
  const settings = useSettings();
  const [state, dispatch] = React.useReducer(reducePanel, undefined, initialPanelState);
  const view = selectPanelView(state);
  const original = state.request?.original ?? "";
  const keepVars = state.request?.keepVars ?? false;
  const { errorKey, headerAction, waiting } = view;
  const polished = state.result?.polished ?? "";
  const showOriginal = state.result?.showOriginal ?? false;
  const checkOwner = state.check?.owner as Parameters<typeof applyCheckRevision>[0] | undefined;
  const reportedCheck = checkOwner === inputActions ? view.reportedCheck : undefined;
  const comparedCheck = checkOwner === inputActions ? view.comparedCheck : undefined;
  const checkApproval = view.checkApproval;
  const templateSession = state.template;
  const saveResult = state.save;
  const fillTarget = state.panel.fillTarget;
  const draftChanged = state.panel.draftChanged;
  const copyFeedback = state.panel.copy;
  const finalTemplate = templateSession ? deriveTemplateRefinement(templateSession) : null;
  const resultBody = finalTemplate?.body ?? polished;
  const missing = missingVariables(original, polished);
  const copyLabel = (target: CopyTarget): PromptEnhancerKey =>
    (copyFeedback?.target === target ? copyFeedback.label : undefined) ??
    (target === "result" ? "ai.copy" : "ai.checkCopySuggestion");
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const entryGenRef = React.useRef(0);
  const latestInputRef = React.useRef(input);
  latestInputRef.current = input;
  const [requests] = React.useState(() => createAIRequestLifecycle());
  const [elapsedSeconds, setElapsedSeconds] = React.useState(0);
  const aliveRef = React.useRef(true);
  const chatDraft = useChatDraftWorkspace(sessionId);
  const hasChatIdentity = Boolean(sessionId?.trim());

  React.useLayoutEffect(() => {
    const gen = allocateDraftEntryGeneration();
    entryGenRef.current = gen;
    if (settings.showAIPolishButton === false) {
      hideDraftWorkspace({ restoreFocus: false });
      return;
    }
    bindDraftEntry(sessionId, gen, {
      readState: () => latestInputRef.current,
      actions: inputActions,
    });
    return () => {
      unbindDraftEntry(sessionId, gen);
    };
  }, [sessionId, inputActions, settings.showAIPolishButton]);

  React.useLayoutEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      requests.invalidate();
    };
  }, [requests]);

  React.useEffect(() => {
    if (!waiting) return;
    const id = window.setInterval(() => {
      const seconds = requests.elapsedSeconds();
      if (seconds !== undefined) setElapsedSeconds(seconds);
    }, 1000);
    return () => window.clearInterval(id);
  }, [requests, waiting]);

  const startRequest: typeof requests.start = (operation) => requests.start({
    ...operation,
    onStart: () => {
      setElapsedSeconds(0);
      operation.onStart();
    },
  });

  const claimed = useOverlayClaim();
  const aiWanted = panelWanted(settings.showAIPolishButton !== false, view);
  const aiVisible = aiWanted && canRender("ai", claimed);

  // 其他浮层可临时接管，AI 结果保留到用户关闭或应用。
  React.useEffect(() => {
    if (aiWanted) claimOverlayIfFree("ai");
    else releaseOverlay("ai");
  }, [aiWanted, claimed]);

  React.useEffect(() => () => releaseOverlay("ai"), []);

  const close = (): void => dispatch({ type: "close" });

  React.useLayoutEffect(() => {
    if (checkOwner && checkOwner !== inputActions) {
      requests.cancel();
      dispatch({ type: "close" });
    }
  }, [checkOwner, inputActions, requests]);

  useDismissOnOutside(rootRef, aiVisible && view.settled, close);

  // 已复制提示自动消失。
  React.useEffect(() => {
    if (copyFeedback?.label !== "ai.copied") return;
    const id = window.setTimeout(() => dispatch({ type: "copyExpired", pending: copyFeedback }), COPIED_MS);
    return () => window.clearTimeout(id);
  }, [copyFeedback]);

  const run = (mode: OptimizeMode, source: RoundTripSource): void => {
    if (source !== "composer") return;
    const snapshot = draft;
    if (!snapshot.trim()) return;
    const check = mode === "check" ? startCheck({ draft: snapshot, draftRev }) : undefined;
    // 授权算一次，调用和结果提示共用。
    const keepVariables = keepVariablesFor(snapshot);
    const callbacks = {
      onStart: () => dispatch({
        type: "requestStart", mode, source, snapshot, keepVars: keepVariables,
        check: check ? { session: check, owner: inputActions } : undefined,
      }),
      onError: (err: unknown) => {
        console.warn("[prompt-enhancer] AI 优化失败", err);
        dispatch({ type: "requestFail", errorKey: aiErrorKey(err) });
      },
      onCancel: () => dispatch({ type: "requestCancel" }),
    };
    if (mode === "template") {
      void startRequest({
        ...callbacks,
        request: (signal) => api.refinePrompt(snapshot, signal),
        onSuccess: (result) => dispatch({ type: "templateCreated", session: createTemplateRefinement(snapshot, result) }),
      });
    } else if (mode === "check") {
      void startRequest({
        ...callbacks,
        request: (signal) => api.checkPrompt(snapshot, signal),
        onSuccess: (report) => dispatch({ type: "checkEdited", edit: { type: "reported", report } }),
      });
    } else {
      void startRequest({
        ...callbacks,
        request: (signal) => api.polishPrompt(snapshot, { keepVariables }, signal),
        onSuccess: (result) => dispatch({ type: "polishDone", text: result.polished }),
      });
    }
  };

  const generateCheckRevision = (): void => {
    if (!reportedCheck) return;
    const generation = beginCheckRevision(reportedCheck);
    if (!generation) return;
    const returnToReport = (): void => { dispatch({ type: "checkEdited", edit: { type: "returnToReport" } }); };
    void startRequest({
      onStart: () => dispatch({ type: "checkReplaced", session: generation.session }),
      request: (signal) => api.reviseCheckedPrompt(generation.request, signal),
      onSuccess: (revision) => dispatch({ type: "checkEdited", edit: { type: "revised", revision } }),
      onError: (err) => {
        console.warn("[prompt-enhancer] 检查改稿失败", err);
        dispatch({ type: "error", errorKey: aiErrorKey(err) });
        returnToReport();
      },
      onCancel: returnToReport,
    });
  };

  const returnFocus = (): void => { triggerRef.current?.focus({ preventScroll: true }); };

  const openNewDraft = (): void => {
    if (!hasChatIdentity) return;
    close();
    returnFocus();
    void startNewDraftWorkspace({
      chatId: sessionId,
      entryGeneration: entryGenRef.current,
      composerDraft: draft,
      composerSnapshot: snapshotComposerInput(sessionId!, entryGenRef.current, latestInputRef.current),
      returnFocus,
    }).then((result) => {
      if (!result.ok && result.reason === "budget" && aliveRef.current) {
        dispatch({ type: "requestFail", errorKey: "ai.draft.pageBudgetExceeded" });
      }
    });
  };

  const resumeDraft = (): void => {
    if (!hasChatIdentity) return;
    close();
    resumeDraftWorkspace({
      chatId: sessionId,
      entryGeneration: entryGenRef.current,
      returnFocus,
    });
  };

  const saveDependencies = {
    create: createFromCapture,
    update: api.updatePrompt,
    seed: seedRefinedDirection,
    notify: notifyDataChanged,
    isAlive: () => aliveRef.current,
  };

  const runSave = (operation: () => ReturnType<typeof saveTemplate>): Promise<void> =>
    requests.runSave(async () => {
      dispatch({ type: "saveStart" });
      const result = await operation();
      if (!result || !aliveRef.current) return;
      dispatch({ type: "saveSettled", result: result.kind === "cancelled" ? undefined : result });
    });

  const save = (): void => {
    if (!templateSession || !finalTemplate?.canUse) return;
    const { original, metadata } = templateSession;
    const { body, variables } = finalTemplate;
    void runSave(() => saveTemplate({ original, metadata, body, variables }, saveDependencies));
  };

  const retryWriteBack = (): void => {
    if (saveResult?.kind !== "writeBackFailed") return;
    void runSave(() => retryTemplateWriteBack(saveResult.pending, saveDependencies));
  };

  const copy = (text: string, target: CopyTarget = "result"): void => {
    const pending: CopyFeedback = { target };
    dispatch({ type: "copy", feedback: pending });
    void (async () => {
      let label: "ai.copied" | "ai.copyFail" = "ai.copied";
      try {
        await navigator.clipboard.writeText(text);
      } catch (err) {
        console.warn("[prompt-enhancer] 复制失败", err);
        label = "ai.copyFail";
      }
      if (!aliveRef.current) return;
      // A late clipboard result must not change feedback for a newer click or a cleared panel.
      dispatch({ type: "copySettled", pending, label });
    })();
  };

  const copySuggestion = (finding: PromptCheckFinding): void => copy(finding.suggestion, finding);

  const writeComposer = (text: string): void => {
    inputActions.setDraft(text);
    dispatch({ type: "close" });
  };

  const handleApplication = (application: ComposerApplication, variable = ""): void => {
    switch (application.kind) {
      case "fill": dispatch({ type: "fillTarget", value: variable }); break;
      case "blocked": dispatch({ type: "draftChanged", value: true }); dispatch({ type: "fillTarget", value: null }); break;
      case "apply": writeComposer(application.text); break;
    }
  };

  const resultSource: ComposerApplicationSource = templateSession
    ? { kind: "template", original: templateSession.original }
    : { kind: "polish", original };
  const resultApplication = requestComposerApplication(resultSource, draft, { kind: "try", text: resultBody });
  const applyLabel = resultApplication.kind === "fill" ? "ai.tryTemplate" : "ai.apply";
  const tryResult = (variable = ""): void => handleApplication(resultApplication, variable);
  const applyFilled = (text: string): void => {
    handleApplication(requestComposerApplication(resultSource, draft, { kind: "submit", text }));
  };

  const applyReviewedCheck = (): void => {
    if (!comparedCheck || !checkOwner) return;
    const result = applyCheckRevision(inputActions, {
      owner: checkOwner,
      visible: aiVisible,
      liveClaim: getOverlayClaimSnapshot(),
      baseline: comparedCheck.baseline,
      reviewed: checkApproval,
      body: comparedCheck.revision.body,
    }, input);
    if (result.kind === "ignored") return;
    if (result.kind === "rejected") dispatch({ type: "error", errorKey: "error.insert" });
    else dispatch({ type: "clearError" });
    if (result.kind === "confirm") dispatch({ type: "checkEdited", edit: { type: "confirm", reviewed: result.reviewed } });
    else if (result.kind === "applied") dispatch({ type: "close" });
  };

  if (settings.showAIPolishButton === false) return null;

  // 调用/完善/存库三态同属「忙」：按钮置灰、aria-busy、状态行可见，重入由请求生命周期同步拦截。
  // 提示文案按阶段取值：refining 是另一次 AI 调用、saving 是本地写库，都不该沿用
  // polishing 那句「正在调用 AI…（最长约 2 分钟）」。
  const empty = draft.trim() === "";
  const busyKey = view.busyKey;
  const triggerDisabled = busyKey !== null;
  const hint = busyKey !== null ? t(busyKey) : t("ai.tip");
  const showRefined = view.showRefined;
  const showTemplateResult = view.showTemplateResult;
  const showCheckReport = view.showCheckReport;
  const showCheckRevision = view.showCheckRevision;
  const showMenu = view.showMenu;
  const reportOwner = view.reportOwner;
  const failureRetry = view.failureRetry;
  const checkStale = !!reportedCheck && needsInsertionConfirmation("overwrite", reportedCheck.baseline, input);
  const recheckTrip = recheckRoundTrip(reportOwner);
  const checkAgain = recheckTrip && recheckTrip.source === "composer" && canCheckAgain(checkStale, draft)
    ? () => run("check", "composer")
    : undefined;
  const dialogLabel = t(view.dialogLabelKey);
  const excerpt = chatDraft ? draftExcerpt(chatDraft, 20) : "";

  return (
    <div ref={rootRef} style={WRAP}>
      <button
        ref={triggerRef}
        type="button"
        style={{ ...BUTTON, cursor: triggerDisabled ? "default" : "pointer", opacity: triggerDisabled ? 0.6 : 1 }}
        title={hint}
        aria-label={t("ai.button")}
        aria-busy={busyKey !== null}
        aria-haspopup="dialog"
        aria-expanded={aiVisible}
        disabled={triggerDisabled}
        onClick={() => {
          if (aiVisible) close();
          else if (view.kind === "closed") dispatch({ type: "open" });
        }}
      >
        <SparkleIcon />
        {showsLabel(settings.aiPolishButtonIconOnly) && <span>{t("ai.button")}</span>}
      </button>
      {aiVisible && (
        <div style={ANCHOR}>
          {fillTarget !== null ? (
            <TemplateVariablesDialog
              body={resultBody}
              variables={finalTemplate?.variables}
              t={t}
              panelSize={finalTemplate ? TEMPLATE_PANEL : { width: PANEL.width }}
              focusVariable={fillTarget}
              confirmUnfilled
              confirmLabel={t("ai.apply")}
              onFilled={applyFilled}
              onCancel={() => dispatch({ type: "fillTarget", value: null })}
            />
          ) : (
            <div
              role="dialog"
              aria-label={dialogLabel}
              style={showCheckRevision ? CHECK_COMPARE_PANEL : showRefined ? TEMPLATE_PANEL : showCheckReport ? CHECK_PANEL : showMenu ? MENU_PANEL : PANEL}
            >
              <span style={showCheckReport ? { ...PANEL_HEADER, flexShrink: 0 } : PANEL_HEADER}>
                <strong>{t(view.headerKey)}</strong>
                {headerAction && (
                  <button type="button" style={PANEL_BUTTON} onClick={headerAction === "cancel" ? requests.cancel : close}>
                    {t(headerAction === "cancel" ? "ai.cancelRequest" : "ai.close")}
                  </button>
                )}
              </span>
              {showMenu && (
                <>
                  <div style={MENU_ACTIONS}>
                    <button type="button" style={empty ? DISABLED_MODE : PRIMARY_MODE} disabled={empty} onClick={() => run("polish", "composer")}>{t("ai.lightPolish")}</button>
                    <button type="button" style={empty ? DISABLED_MODE : MENU_BUTTON} disabled={empty} onClick={() => run("check", "composer")}>{t("ai.check")}</button>
                    <button type="button" style={empty ? DISABLED_MODE : MENU_BUTTON} disabled={empty} onClick={() => run("template", "composer")}>{t("ai.refine")}</button>
                    {!hasChatIdentity ? (
                      <button type="button" style={DISABLED_MODE} disabled>{t("ai.draft.title")}</button>
                    ) : chatDraft ? (
                      <>
                        <button type="button" style={empty ? PRIMARY_MODE : MENU_BUTTON} onClick={resumeDraft}>
                          <span>{t("ai.draft.resumeLast")}</span>
                          {excerpt && <span style={EXCERPT}>{excerpt}</span>}
                        </button>
                        <button type="button" style={MENU_BUTTON} onClick={openNewDraft}>{t("ai.draft.startNew")}</button>
                      </>
                    ) : (
                      <button type="button" style={empty ? PRIMARY_MODE : MENU_BUTTON} onClick={openNewDraft}>{t("ai.draft.title")}</button>
                    )}
                  </div>
                  {!hasChatIdentity && <span style={MUTED}>{t("ai.draft.noChatIdentity")}</span>}
                  {empty && <span style={MUTED}>{t("ai.empty")}</span>}
                </>
              )}
              {view.showDraftChanged && <span role="alert" style={MUTED}>{t("ai.draftChanged")}</span>}
              {view.kind === "done" && missing.length > 0 && (
                <span role="alert" style={MUTED}>{t("ai.missingVariables")} {missing.join(", ")}</span>
              )}
              {busyKey !== null && (
                <div style={WAIT_STATUS}>
                  <span role="status" style={MUTED}>{t(busyKey)}</span>
                  {waiting && <span style={WAIT_ELAPSED}>{t("ai.elapsed").replace("{seconds}", String(elapsedSeconds))}</span>}
                </div>
              )}
              {view.kind === "error" && (
                <>
                  <span role="alert" style={MUTED}>{t(errorKey ?? "ai.fail")}</span>
                  {failureRetry && (
                    <div style={ACTIONS}>
                      <button type="button" style={PRIMARY} onClick={() => run(failureRetry.operation, failureRetry.source)}>{t("ai.retry")}</button>
                    </div>
                  )}
                </>
              )}
              {reportedCheck && (
                <PromptCheckReport t={t} report={reportedCheck.report} stale={checkStale} onCheckAgain={checkAgain}
                  onBack={() => dispatch({ type: "checkAbandoned" })}
                  onCopy={copySuggestion} copyLabel={copyLabel}
                  actions={{ kind: "composer", selected: reportedCheck.selected, error: errorKey,
                    onSelect: (index, selected) => dispatch({ type: "checkEdited", edit: { type: "select", index, selected } }), onGenerate: generateCheckRevision }} />
              )}
              {comparedCheck && (
                <PromptCheckRevisionPanel t={t} original={comparedCheck.baseline.draft} revision={comparedCheck.revision}
                  confirmation={checkApproval ? {
                    draft: checkApproval.draft, stale: needsInsertionConfirmation("overwrite", checkApproval, input),
                    onKeepEditing: () => { dispatch({ type: "checkEdited", edit: { type: "keepEditing" } }); dispatch({ type: "clearError" }); },
                  } : undefined}
                  error={errorKey} copyLabel={copyLabel("result")} canUseRevision={canUseCheckRevision(comparedCheck.revision.body)}
                  onEdit={(body) => { dispatch({ type: "checkEdited", edit: { type: "editRevision", body } }); dispatch({ type: "copy", feedback: null }); }}
                  onCopy={() => copy(comparedCheck.revision.body)} onApply={applyReviewedCheck} />
              )}
              {view.kind === "done" && (
                <>
                  <span style={HEADER}>{t("ai.result")}</span>
                  <span style={PILLS}>
                    <button
                      type="button"
                      style={pill(!showOriginal)}
                      aria-pressed={!showOriginal}
                      onClick={() => dispatch({ type: "showOriginal", value: false })}
                    >
                      {t("ai.polished")}
                    </button>
                    <button
                      type="button"
                      style={pill(showOriginal)}
                      aria-pressed={showOriginal}
                      onClick={() => dispatch({ type: "showOriginal", value: true })}
                    >
                      {t("ai.original")}
                    </button>
                  </span>
                  <textarea
                    value={showOriginal ? original : polished}
                    readOnly={showOriginal}
                    rows={7}
                    aria-label={t(showOriginal ? "ai.original" : "ai.polished")}
                    onChange={(ev) => dispatch({ type: "polishEdited", text: ev.target.value })}
                    style={{ ...TEXTAREA, opacity: showOriginal ? 0.75 : 1 }}
                  />
                  {/*
                   * ④（2026-09-30 裁定）：润色被授权**新增 {{变量}} 占位符**（system prompt 里那条
                   * 「长度约束的例外」）。这件事必须在产物旁边说清——否则用户看到正文里凭空多出
                   * 变量，无法判断是能力如此还是模型跑偏。
                   *
                   * 仅在本次请求真的带上该授权时出现：`keepVariablesFor(original)` 就是调用侧
                   * 传给 `api.polishPrompt` 的同一判定，故提示与授权同生共死（不含变量的草稿
                   * 收不到那条授权，也就不该看到这句话）。
                   */}
                  {keepVars && <span style={MUTED}>{t("ai.mayAddVars")}</span>}
                  <span style={ACTIONS}>
                    <button type="button" style={PANEL_BUTTON} onClick={() => copy(polished)}>
                      {t(copyLabel("result"))}
                    </button>
                    <button type="button" style={PRIMARY} disabled={!resultBody.trim()} onClick={() => tryResult()}>
                      {t(applyLabel)}
                    </button>
                  </span>
                </>
              )}
              {showTemplateResult && templateSession && finalTemplate && (
                <PromptTemplateResult
                  t={t}
                  session={templateSession}
                  final={finalTemplate}
                  saveResult={saveResult}
                  draftChanged={draftChanged}
                  copyLabel={copyLabel("result")}
                  onEdit={(edit) => dispatch({ type: "templateEdited", edit })}
                  applyLabel={applyLabel}
                  onTry={tryResult}
                  onCopy={() => copy(finalTemplate.body)}
                  onSave={save}
                  onRetryWriteBack={retryWriteBack}
                  onClose={close}
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const WRAP: React.CSSProperties = {
  position: "relative",
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
};

const ICON: React.CSSProperties = { display: "block", flex: "0 0 auto" };

const BUTTON: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  height: 24,
  padding: "0 8px",
  fontSize: 12,
  color: TOKEN.fg,
  background: "transparent",
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 6,
  cursor: "pointer",
};

/** 浮层落点：贴按钮上沿（同 P4 词库面板）；zIndex 31 压在词库面板（30）之上。 */
const ANCHOR: React.CSSProperties = {
  position: "absolute",
  bottom: "calc(100% + 6px)",
  left: 0,
  zIndex: 31,
  maxWidth: "calc(100vw - 24px)",
};

/** 面板容器：设计上限 380，超出在卡内滚动。 */
const PANEL: React.CSSProperties = {
  ...overlayBase,
  display: "flex",
  flexDirection: "column",
  gap: 6,
  width: "min(390px, calc(100vw - 120px))",
  boxSizing: "border-box",
  maxHeight: "min(460px, calc(100dvh - 130px))",
  overflowY: "auto",
  padding: 12,
  fontSize: 12,
};

const WAIT_STATUS: React.CSSProperties = { display: "flex", flexWrap: "wrap", gap: "2px 8px", flexShrink: 0 };
const WAIT_ELAPSED: React.CSSProperties = { ...MUTED, fontVariantNumeric: "tabular-nums" };

const MENU_PANEL: React.CSSProperties = { ...PANEL, width: "min(260px, calc(100vw - 120px))", gap: 10 };
const MENU_ACTIONS: React.CSSProperties = { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 4, flexShrink: 0 };
const EXCERPT: React.CSSProperties = { display: "block", fontSize: 11, fontWeight: 400, color: TOKEN.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
const PRIMARY_MODE: React.CSSProperties = { ...MENU_BUTTON, color: TOKEN.accent, background: TOKEN.hover, fontWeight: 600 };
const PANEL_HEADER: React.CSSProperties = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 };

const TEMPLATE_PANEL: React.CSSProperties = {
  ...PANEL,
  width: "min(520px, calc(100vw - 120px))",
  height: "min(510px, calc(100dvh - 130px))",
  maxHeight: undefined,
  overflow: "hidden",
  gap: 8,
};

const CHECK_PANEL: React.CSSProperties = {
  ...PANEL,
  width: TEMPLATE_PANEL.width,
  maxHeight: TEMPLATE_PANEL.height,
  overflow: "hidden",
  gap: 8,
};

const CHECK_COMPARE_PANEL: React.CSSProperties = {
  ...TEMPLATE_PANEL, width: "min(760px, calc(100vw - 120px))",
};
