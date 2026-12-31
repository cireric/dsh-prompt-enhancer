/**
 * Centered draft workspace host: bridges pure `draft-session.ts` state and
 * `ai-panel-session.ts` view projection to the `shell.overlay` host and
 * `AIPolishButton` entries.
 *
 * No top-level React, DOM, or DSH service imports; React hooks resolve lazily
 * through `./react-hooks.ts` so this module runs directly under `node --test`.
 */
import type { InputActions } from "@deepseek-ai/dsh-client-ui-conversation/client";
import type { ConstraintViolation, ConstraintWarning } from "../../draft-constraints.ts";
import type {
  DraftCheckRequest,
  DraftRefineRequest,
  DraftTarget,
  DraftTargetStatus,
  DraftTurnRequest,
  DraftTurnResult,
  PromptCheckFinding,
  PromptCheckResult,
  PromptDraftSearchResult,
} from "../../types.ts";
import { aiErrorKey } from "./ai-flow.ts";
import {
  initialPanelState,
  reducePanel,
  selectPanelView,
  type CopyFeedback,
  type CopyTarget,
  type PanelState,
  type PanelView,
} from "./ai-panel-session.ts";
import { createAIRequestLifecycle } from "./ai-request-lifecycle.ts";
import { api, ApiError, type AiRefineResult } from "./api.ts";
import { createFromCapture } from "./capture.ts";
import {
  applyDraftToComposer,
  evaluateDraftWriteReadback,
  type DraftApplyRejectReason,
  type DraftApplyResult,
  type DraftComposerApproval,
  type DraftComposerInputView,
  type DraftConfirmReason,
  type DraftWriteReceipt,
} from "./composer-application.ts";
import { requestConfirm, type ConfirmRequest } from "./confirm.ts";
import { notifyDataChanged } from "./data-sync.ts";
import {
  abandonExplore as abandonExploreSession,
  abandonRevise as abandonReviseSession,
  abandonWorkspace,
  adoptOldDraft as adoptOldDraftSession,
  applyWorkspaceCheckSuggestion,
  authorizeDraftTarget,
  canApplyWorkspaceCheckSuggestion,
  cancelDraftTurn,
  cancelWorkspaceOverwrite,
  cancelWorkspaceUndo,
  clearDraftTarget,
  commitDraftTurn,
  confirmWorkspaceOverwrite,
  confirmWorkspaceUndo,
  createDraftWorkspace,
  createDraftWorkspaceStore,
  deriveWorkspaceEffectiveConstraints,
  disposeInstanceWorkspaces,
  editDraftWorkspace,
  exitOldDraft as exitOldDraftSession,
  failDraftTurn,
  getWorkspace,
  prepareDraftRetry,
  prepareDraftTurn,
  projectDraftCheckPayload,
  projectDraftRefinePayload,
  putWorkspace,
  rebindWorkspaceEntry,
  recordDraftCheck,
  requestWorkspaceUndo,
  viewOldDraft as viewOldDraftSession,
  type DraftCommitGuard,
  type DraftComposerSnapshot,
  type DraftTurnIntent,
  type DraftWorkspaceEdit,
  type DraftWorkspaceSession,
  type DraftWorkspaceStore,
} from "./draft-session.ts";
import type { PromptEnhancerKey } from "./i18n.ts";
import { hooks } from "./react-hooks.ts";
import { seedRefinedDirection } from "./refined-direction.ts";
import { createTemplateRefinement, deriveTemplateRefinement, type TemplateRefineEdit } from "./template-refine-session.ts";
import { retryTemplateWriteBack, saveTemplate } from "./template-save.ts";
import { closeManager, getSnapshot as getManagerSnapshot, subscribe as subscribeManager } from "./ui-state.ts";

const COPIED_MS = 2000;

export type DraftTargetProbeState =
  | { readonly kind: "idle" }
  | { readonly kind: "probing" }
  | { readonly kind: "ready"; readonly target: DraftTarget }
  | { readonly kind: "not-configured" }
  | { readonly kind: "unavailable"; readonly reason: "no-llm" | "route" }
  | { readonly kind: "incompatible" }
  | { readonly kind: "error"; readonly errorKey: PromptEnhancerKey }
  | { readonly kind: "stale" };

export interface DraftComposerEntry {
  readonly readState: () => DraftComposerInputView;
  /** 可选同步读回（生产 React ref 依赖重渲染，默认不传以避免写后同步读回旧快照误判 rejected）。 */
  readonly readAfter?: () => DraftComposerInputView | undefined;
  readonly actions: Pick<InputActions, "setDraft"> & Partial<Pick<InputActions, "captureInsertion">>;
  readonly verifyWrite?: (params: {
    readonly before: DraftComposerSnapshot;
    readonly text: string;
    readonly after: DraftComposerInputView | undefined;
  }) => DraftWriteReceipt | Promise<DraftWriteReceipt>;
}

export type DraftComposerApplyState =
  | { readonly kind: "idle" }
  | {
      readonly kind: "confirm";
      readonly source: "draft" | "template";
      readonly reasons: readonly DraftConfirmReason[];
      readonly approval: DraftComposerApproval;
      readonly filledVariables?: readonly string[];
      readonly warnings: readonly ConstraintWarning[];
    }
  | {
      readonly kind: "blocked-constraint";
      readonly source: "draft" | "template";
      readonly violations: readonly ConstraintViolation[];
      readonly warnings: readonly ConstraintWarning[];
    }
  | { readonly kind: "rejected"; readonly reason: DraftApplyRejectReason }
  | { readonly kind: "unconfirmed"; readonly text: string; readonly warnings: readonly ConstraintWarning[] }
  | { readonly kind: "verifying"; readonly text: string };

type SaveTemplateDeps = Parameters<typeof saveTemplate>[1];

export interface DraftWorkspaceHostDeps {
  getDraftTarget: (signal?: AbortSignal) => Promise<DraftTargetStatus>;
  draftTurn: (payload: DraftTurnRequest, signal?: AbortSignal) => Promise<DraftTurnResult>;
  draftCheck?: (payload: DraftCheckRequest, signal?: AbortSignal) => Promise<PromptCheckResult>;
  draftRefine?: (payload: DraftRefineRequest, signal?: AbortSignal) => Promise<AiRefineResult>;
  searchDraft: (query: string, signal?: AbortSignal) => Promise<PromptDraftSearchResult>;
  saveTemplateDeps?: Omit<SaveTemplateDeps, "isAlive"> & { isAlive?: () => boolean };
  confirm: (input: Omit<ConfirmRequest, "id">) => Promise<boolean>;
  writeClipboard: (text: string) => Promise<void>;
  closeManager: () => void;
  subscribeManagerOpen: (listener: (open: boolean) => void) => () => void;
  isManagerOpen: () => boolean;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => () => void;
}

export interface DraftWorkspaceHostSnapshot {
  readonly instanceId: string | null;
  readonly panel: PanelState;
  readonly view: PanelView;
  readonly workspace: DraftWorkspaceSession | null;
  readonly targetProbe: DraftTargetProbeState;
  readonly canRetry: boolean;
  readonly canRetryRoundTrip: boolean;
  readonly composerApply: DraftComposerApplyState;
  readonly copyFeedback: CopyFeedback | null;
  readonly warnings: readonly ConstraintWarning[];
  readonly errorKey: PromptEnhancerKey | null;
  readonly elapsedSeconds: number;
}

type StartWorkspaceResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "missing-chat" | "cancelled" | "stale" | "budget" };

type ResumeWorkspaceResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "missing-chat" | "not-found" };

type ActiveRequestToken = {
  readonly kind: "turn" | "search" | "check" | "refine";
  readonly instanceId: string;
  readonly chatId: string;
  readonly entryGeneration: number;
  readonly sessionId: string;
  readonly guard?: DraftCommitGuard;
  readonly seq: number;
};

type WriteToken = {
  readonly instanceId: string;
  readonly chatId: string;
  readonly entryGeneration: number;
  readonly sessionId: string;
  readonly writeSeq: number;
};

function normalizeChatId(chatId: string | undefined): string | undefined {
  const trimmed = chatId?.trim();
  return trimmed ? trimmed : undefined;
}

export function draftExcerpt(ws: Pick<DraftWorkspaceSession, "idea" | "body">, maxLen = 24): string {
  const raw = (ws.body.trim() ? ws.body : ws.idea).replace(/\s+/g, " ").trim();
  if (!raw) return "";
  return raw.length > maxLen ? `${raw.slice(0, maxLen)}…` : raw;
}

export function draftErrorKey(errOrCode: unknown): PromptEnhancerKey {
  if (errOrCode instanceof ApiError) {
    if (errOrCode.probe) return "ai.probeTimeout";
    if (errOrCode.code === "not-configured") return "ai.draft.error.notConfigured";
    if (errOrCode.code === "target-stale") return "ai.draft.error.targetStale";
    if (errOrCode.code === "version-incompatible" || errOrCode.status === 404) {
      return "ai.draft.error.versionIncompatible";
    }
    if (errOrCode.code === "input-limit") return "ai.draft.error.inputLimit";
    if (errOrCode.code === "invalid-input") return "ai.draft.error.invalidInput";
    return aiErrorKey(errOrCode);
  }
  if (typeof errOrCode === "string") {
    switch (errOrCode) {
      case "not-configured": return "ai.draft.error.notConfigured";
      case "target-stale": return "ai.draft.error.targetStale";
      case "version-incompatible": return "ai.draft.error.versionIncompatible";
      case "input-limit": return "ai.draft.error.inputLimit";
      case "invalid-input": return "ai.draft.error.invalidInput";
      case "quote-not-found": return "ai.draft.error.quoteNotFound";
      case "hard-conflict": return "ai.draft.error.hardConflict";
      case "reauth-required": return "ai.draft.error.reauthRequired";
      case "busy": return "ai.draft.error.busy";
      case "page-budget-exceeded": return "ai.draft.pageBudgetExceeded";
      case "no-llm": return "ai.code.noLlm";
      case "route": return "ai.code.route";
      case "timeout": return "ai.code.timeout";
      case "empty-output": return "ai.code.emptyOutput";
      case "parse": return "ai.code.parse";
      case "schema-mismatch": return "ai.code.schemaMismatch";
      default: return "ai.fail";
    }
  }
  return aiErrorKey(errOrCode);
}

export function canSubmitDraftTurn(
  snapshot: Pick<DraftWorkspaceHostSnapshot, "workspace" | "view" | "targetProbe">,
  intent: DraftTurnIntent,
): boolean {
  const { workspace, view, targetProbe } = snapshot;
  if (!workspace || view.waiting || workspace.inFlight || workspace.pendingOverwrite || workspace.pendingUndoConfirm) return false;
  if (targetProbe.kind !== "ready" || !workspace.auth.target) return false;
  const check = prepareDraftTurn(workspace, intent);
  return check.ok;
}

function defaultSetTimer(fn: () => void, ms: number): () => void {
  const id = globalThis.setTimeout(fn, ms);
  return () => globalThis.clearTimeout(id);
}

export function createDraftWorkspaceHost(deps: DraftWorkspaceHostDeps) {
  const requests = createAIRequestLifecycle(deps.now);
  const setTimer = deps.setTimer ?? defaultSetTimer;
  const listeners = new Set<() => void>();

  let instanceSeq = 0;
  let currentInstanceId: string | null = null;
  let boundChatId: string | undefined;
  let boundEntryGeneration = 0;
  let boundEntry: DraftComposerEntry | undefined;
  let store: DraftWorkspaceStore = createDraftWorkspaceStore();
  let panel: PanelState = initialPanelState();
  let targetProbe: DraftTargetProbeState = { kind: "idle" };
  let composerApply: DraftComposerApplyState = { kind: "idle" };
  let activeRequest: ActiveRequestToken | undefined;
  let requestSeq = 0;
  let writeSeq = 0;
  let probeSeq = 0;
  let probeController: AbortController | undefined;
  let returnFocus: (() => void) | undefined;
  let elapsedSeconds = 0;
  let cancelCopyTimer: (() => void) | undefined;
  const warningsByResult = new Map<string, readonly ConstraintWarning[]>();
  let snapshotCache: DraftWorkspaceHostSnapshot | undefined;

  const warningKey = (ws: DraftWorkspaceSession | null): string | undefined =>
    ws?.result ? `${ws.sessionId}:${ws.result.generationId}` : undefined;

  function buildSnapshot(): DraftWorkspaceHostSnapshot {
    const view = selectPanelView(panel);
    const workspace = panel.draftWorkspace;
    const wk = warningKey(workspace);
    const canRetry = !!workspace
      && !view.waiting
      && !workspace.inFlight
      && !workspace.pendingOverwrite
      && !workspace.pendingUndoConfirm
      && targetProbe.kind === "ready"
      && !!workspace.auth.target
      && prepareDraftRetry(workspace).ok;
    const canRetryRoundTrip = !!workspace
      && !view.waiting
      && !workspace.inFlight
      && targetProbe.kind === "ready"
      && !!workspace.auth.target
      && view.failureRetry?.source === "draft";
    return {
      instanceId: currentInstanceId,
      panel,
      view,
      workspace,
      targetProbe,
      canRetry,
      canRetryRoundTrip,
      composerApply,
      copyFeedback: panel.panel.copy,
      warnings: wk ? (warningsByResult.get(wk) ?? []) : [],
      errorKey: view.errorKey,
      elapsedSeconds,
    };
  }

  function resetComposerApply(): void {
    writeSeq += 1;
    composerApply = { kind: "idle" };
  }

  function emit(): void {
    snapshotCache = buildSnapshot();
    for (const listener of [...listeners]) listener();
  }

  function getSnapshot(): DraftWorkspaceHostSnapshot {
    snapshotCache ??= buildSnapshot();
    return snapshotCache;
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function isVisible(): boolean {
    return panel.panel.phase !== "closed" && panel.draftWorkspace !== null;
  }

  function cancelProbe(): void {
    probeSeq += 1;
    probeController?.abort();
    probeController = undefined;
  }

  function persistWorkspace(ws: DraftWorkspaceSession, opts: { syncPanel?: boolean } = {}): boolean {
    const res = putWorkspace(store, ws);
    if (!res.ok) {
      if (res.reason === "page-budget-exceeded") {
        panel = reducePanel(panel, { type: "error", errorKey: "ai.draft.pageBudgetExceeded" });
        emit();
      }
      return false;
    }
    store = res.store;
    if (opts.syncPanel !== false && panel.draftWorkspace?.sessionId === ws.sessionId) {
      panel = reducePanel(panel, { type: "draftWorkspaceSync", workspace: ws });
    }
    return true;
  }

  function clearWarningsForSession(sessionId: string): void {
    const prefix = `${sessionId}:`;
    for (const key of [...warningsByResult.keys()]) {
      if (key.startsWith(prefix)) warningsByResult.delete(key);
    }
  }

  function cancelActiveRequest(opts: { silent?: boolean } = {}): void {
    const token = activeRequest;
    activeRequest = undefined;
    if (token) {
      const ws = panel.draftWorkspace;
      if (ws && ws.sessionId === token.sessionId) {
        if (token.kind === "turn" && token.guard) {
          const cancelled = cancelDraftTurn(ws, token.guard.requestId);
          persistWorkspace(cancelled);
          panel = reducePanel(panel, { type: "draftSettled" });
        } else if (token.kind === "check" || token.kind === "refine") {
          panel = reducePanel(panel, { type: "requestCancel" });
        } else {
          panel = reducePanel(panel, { type: "draftSettled" });
        }
      }
    }
    elapsedSeconds = 0;
    snapshotCache = undefined;
    requests.invalidate();
    if (token && !opts.silent) emit();
  }

  function hideWorkspace(opts: { restoreFocus?: boolean } = {}): void {
    // D52: 存库和写回重试期间不伪装可取消或关闭。
    if (panel.panel.phase === "saving") return;
    const hadVisible = isVisible();
    const focusCb = returnFocus;
    returnFocus = undefined;
    resetComposerApply();
    cancelProbe();
    cancelActiveRequest({ silent: true });
    if (hadVisible) {
      panel = reducePanel(panel, { type: "draftWorkspaceHide" });
      emit();
    }
    if (opts.restoreFocus !== false && hadVisible && focusCb) {
      focusCb();
    }
  }

  const offManager = deps.subscribeManagerOpen((open) => {
    if (open && isVisible()) hideWorkspace({ restoreFocus: false });
  });

  function activateInstance(): string {
    instanceSeq += 1;
    const id = `draft-inst-${instanceSeq}`;
    currentInstanceId = id;
    emit();
    return id;
  }

  function disposeInstance(instanceId: string): void {
    const activeOwned = panel.draftWorkspace?.scope.instanceId === instanceId;
    if (activeOwned) {
      cancelProbe();
      cancelActiveRequest({ silent: true });
      returnFocus = undefined;
      panel = initialPanelState();
      targetProbe = { kind: "idle" };
    }
    for (const ws of Object.values(store.byKey)) {
      if (ws.scope.instanceId === instanceId) {
        clearWarningsForSession(ws.sessionId);
      }
    }
    store = disposeInstanceWorkspaces(store, instanceId);
    if (currentInstanceId === instanceId) {
      resetComposerApply();
      boundEntry = undefined;
      currentInstanceId = null;
      boundChatId = undefined;
      boundEntryGeneration = 0;
    }
    emit();
  }

  function getChatWorkspace(chatId: string | undefined): DraftWorkspaceSession | undefined {
    const normalized = normalizeChatId(chatId);
    if (!currentInstanceId || !normalized) return undefined;
    return getWorkspace(store, { instanceId: currentInstanceId, chatId: normalized });
  }

  function bindEntry(chatId: string | undefined, entryGeneration: number, entry?: DraftComposerEntry): void {
    const normalized = normalizeChatId(chatId);
    const sameChat = normalized !== undefined && normalized === boundChatId;
    if (sameChat && entryGeneration === boundEntryGeneration) {
      boundEntry = entry;
      return;
    }

    resetComposerApply();
    if (!sameChat && isVisible()) {
      hideWorkspace({ restoreFocus: false });
    } else if (sameChat && entryGeneration !== boundEntryGeneration) {
      if (activeRequest?.chatId === normalized) cancelActiveRequest();
      if (currentInstanceId && normalized) {
        const existing = getWorkspace(store, { instanceId: currentInstanceId, chatId: normalized });
        if (existing) {
          const rebound = rebindWorkspaceEntry(existing, entryGeneration);
          if (rebound !== existing) {
            persistWorkspace(rebound);
            emit();
          }
        }
      }
    }
    boundChatId = normalized;
    boundEntryGeneration = entryGeneration;
    boundEntry = entry;
  }

  function unbindEntry(chatId: string | undefined, entryGeneration: number): void {
    const normalized = normalizeChatId(chatId);
    if (boundChatId !== normalized || boundEntryGeneration !== entryGeneration) return;
    resetComposerApply();
    boundEntry = undefined;
    if (isVisible() && panel.draftWorkspace?.scope.chatId === normalized) {
      hideWorkspace({ restoreFocus: false });
    }
    boundChatId = undefined;
    boundEntryGeneration = 0;
  }

  function isRequestAlive(token: ActiveRequestToken): boolean {
    if (activeRequest !== token) return false;
    const ws = panel.draftWorkspace;
    return currentInstanceId === token.instanceId
      && isVisible()
      && ws !== null
      && ws.sessionId === token.sessionId
      && ws.scope.chatId === token.chatId
      && ws.scope.entryGeneration === token.entryGeneration;
  }

  async function probeTarget(): Promise<void> {
    const ws = panel.draftWorkspace;
    if (!currentInstanceId || !ws || !isVisible()) return;
    const instanceId = currentInstanceId;
    const sessionId = ws.sessionId;
    cancelProbe();
    const seq = probeSeq;
    const controller = new AbortController();
    probeController = controller;
    targetProbe = { kind: "probing" };
    emit();

    const stillCurrent = (): boolean =>
      seq === probeSeq
      && currentInstanceId === instanceId
      && isVisible()
      && panel.draftWorkspace?.sessionId === sessionId;

    try {
      const result = await deps.getDraftTarget(controller.signal);
      if (!stillCurrent()) return;
      const latest = panel.draftWorkspace!;
      probeController = undefined;
      if (result.status === "ready") {
        const next = authorizeDraftTarget(latest, result.target);
        if (!persistWorkspace(next)) return;
        targetProbe = { kind: "ready", target: { ...result.target } };
      } else if (result.status === "not-configured") {
        if (!persistWorkspace(clearDraftTarget(latest))) return;
        targetProbe = { kind: "not-configured" };
      } else {
        if (!persistWorkspace(clearDraftTarget(latest))) return;
        targetProbe = { kind: "unavailable", reason: result.reason };
      }
      emit();
    } catch (err) {
      if (!stillCurrent()) return;
      probeController = undefined;
      const latest = panel.draftWorkspace!;
      if (!persistWorkspace(clearDraftTarget(latest))) return;
      if (err instanceof ApiError && (err.status === 404 || err.code === "version-incompatible")) {
        targetProbe = { kind: "incompatible" };
      } else {
        targetProbe = { kind: "error", errorKey: draftErrorKey(err) };
      }
      emit();
    }
  }

  async function startNewWorkspace(input: {
    chatId: string | undefined;
    entryGeneration: number;
    composerDraft: string;
    composerSnapshot?: DraftComposerSnapshot;
    returnFocus?: () => void;
  }): Promise<StartWorkspaceResult> {
    const chatId = normalizeChatId(input.chatId);
    if (!currentInstanceId || !chatId) return { ok: false, reason: "missing-chat" };
    const instanceId = currentInstanceId;
    const existing = getWorkspace(store, { instanceId, chatId });
    if (existing) {
      const approved = await deps.confirm({
        title: "ai.draft.newConfirmTitle",
        message: "ai.draft.newConfirmMessage",
        detail: [],
        confirmLabel: "ai.draft.newConfirmOk",
        cancelLabel: "manager.confirm.cancel",
      });
      if (!approved) return { ok: false, reason: "cancelled" };
      if (currentInstanceId !== instanceId || boundChatId !== chatId || boundEntryGeneration !== input.entryGeneration) {
        return { ok: false, reason: "stale" };
      }
    }

    const session = createDraftWorkspace(
      { instanceId, chatId, entryGeneration: input.entryGeneration },
      input.composerDraft,
      input.composerSnapshot ? { composerSnapshot: input.composerSnapshot } : {},
    );
    const saved = putWorkspace(store, session);
    if (!saved.ok) {
      panel = reducePanel(panel, { type: "error", errorKey: "ai.draft.pageBudgetExceeded" });
      emit();
      return { ok: false, reason: "budget" };
    }
    if (existing) clearWarningsForSession(existing.sessionId);
    resetComposerApply();
    cancelProbe();
    cancelActiveRequest({ silent: true });
    if (deps.isManagerOpen()) deps.closeManager();
    store = saved.store;
    returnFocus = input.returnFocus;
    targetProbe = { kind: "idle" };
    panel = reducePanel(panel, { type: "draftWorkspaceOpen", workspace: session });
    emit();
    void probeTarget();
    return { ok: true };
  }

  function resumeWorkspace(input: {
    chatId: string | undefined;
    entryGeneration: number;
    returnFocus?: () => void;
  }): ResumeWorkspaceResult {
    const chatId = normalizeChatId(input.chatId);
    if (!currentInstanceId || !chatId) return { ok: false, reason: "missing-chat" };
    const existing = getWorkspace(store, { instanceId: currentInstanceId, chatId });
    if (!existing) return { ok: false, reason: "not-found" };

    resetComposerApply();
    cancelProbe();
    cancelActiveRequest();
    if (deps.isManagerOpen()) deps.closeManager();

    const rebound = rebindWorkspaceEntry(existing, input.entryGeneration);
    if (!persistWorkspace(rebound, { syncPanel: false })) return { ok: false, reason: "not-found" };
    returnFocus = input.returnFocus;
    targetProbe = { kind: "idle" };
    panel = reducePanel(panel, { type: "draftWorkspaceOpen", workspace: rebound });
    emit();
    void probeTarget();
    return { ok: true };
  }

  function editWorkspace(edit: DraftWorkspaceEdit): void {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest?.kind === "turn" || ws.pendingOverwrite || ws.pendingUndoConfirm) return;
    const next = editDraftWorkspace(ws, edit);
    if (next === ws) return;
    if (persistWorkspace(next)) {
      if (composerApply.kind !== "idle") resetComposerApply();
      emit();
    }
  }

  async function executePreparedTurn(
    ws: DraftWorkspaceSession,
    prepared: Extract<ReturnType<typeof prepareDraftTurn>, { ok: true }>,
  ): Promise<boolean> {
    if (!currentInstanceId || !isVisible()) return false;
    const instanceId = currentInstanceId;
    if (!persistWorkspace(prepared.session)) return false;
    const token: ActiveRequestToken = {
      kind: "turn",
      instanceId,
      chatId: ws.scope.chatId,
      entryGeneration: ws.scope.entryGeneration,
      sessionId: ws.sessionId,
      guard: prepared.guard,
      seq: ++requestSeq,
    };
    activeRequest = token;
    elapsedSeconds = 0;
    let committedOk = false;

    await requests.start({
      onStart: () => {
        panel = reducePanel(panel, { type: "draftGenerating" });
        emit();
      },
      request: (signal) => deps.draftTurn(prepared.request, signal),
      onSuccess: (result) => {
        if (!isRequestAlive(token)) return;
        const latest = panel.draftWorkspace!;
        const committed = commitDraftTurn(latest, prepared.guard, result);
        if (!committed.ok) {
          const failed = failDraftTurn(latest, prepared.guard, committed.code);
          persistWorkspace(failed);
          panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey(committed.code) });
          emit();
          return;
        }
        const warningGenId = committed.session.pendingOverwrite?.candidate.generationId
          ?? committed.session.result?.generationId;
        if (warningGenId && result.warnings?.length) {
          warningsByResult.set(`${committed.session.sessionId}:${warningGenId}`, result.warnings);
        }
        committedOk = true;
        persistWorkspace(committed.session);
        panel = reducePanel(panel, { type: "clearError" });
        emit();
      },
      onError: (err) => {
        if (!isRequestAlive(token)) return;
        const latest = panel.draftWorkspace!;
        const code = err instanceof ApiError && err.code ? err.code : "unknown";
        const failed = syncTargetFailure(err, failDraftTurn(latest, prepared.guard, code));
        persistWorkspace(failed);
        panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey(err) });
        emit();
      },
      onFinish: () => {
        if (activeRequest !== token) return;
        activeRequest = undefined;
        elapsedSeconds = 0;
        panel = reducePanel(panel, { type: "draftSettled" });
        emit();
      },
      onCancel: () => {
        // cancelActiveRequest already invalidated and updated workspace state before abort.
      },
    });
    return committedOk;
  }

  async function submitTurn(intent: DraftTurnIntent): Promise<boolean> {
    const ws = panel.draftWorkspace;
    if (!ws || !isVisible() || activeRequest) return false;
    if (targetProbe.kind !== "ready" || !ws.auth.target) return false;
    const prepared = prepareDraftTurn(ws, intent);
    if (!prepared.ok) {
      panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey(prepared.code) });
      emit();
      return false;
    }
    return executePreparedTurn(ws, prepared);
  }

  async function retryLastTurn(): Promise<boolean> {
    const ws = panel.draftWorkspace;
    if (!ws || !isVisible() || activeRequest) return false;
    if (targetProbe.kind !== "ready" || !ws.auth.target) return false;
    const prepared = prepareDraftRetry(ws);
    if (!prepared.ok) {
      panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey(prepared.code) });
      emit();
      return false;
    }
    return executePreparedTurn(ws, prepared);
  }

  function confirmOverwrite(): boolean {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest || !ws.pendingOverwrite) return false;
    const next = confirmWorkspaceOverwrite(ws);
    if (next === ws) return false;
    if (!persistWorkspace(next)) return false;
    panel = reducePanel(panel, { type: "clearError" });
    emit();
    return true;
  }

  function cancelOverwrite(): boolean {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest || !ws.pendingOverwrite) return false;
    const candidateGenId = ws.pendingOverwrite.candidate.generationId;
    const next = cancelWorkspaceOverwrite(ws);
    if (next === ws) return false;
    if (!persistWorkspace(next)) return false;
    warningsByResult.delete(`${ws.sessionId}:${candidateGenId}`);
    panel = reducePanel(panel, { type: "clearError" });
    emit();
    return true;
  }

  function abandonExplore(): boolean {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest || !ws.exploreGroup) return false;
    const candidateGenId = ws.pendingOverwrite?.from === "explore"
      ? ws.pendingOverwrite.candidate.generationId
      : undefined;
    const next = abandonExploreSession(ws);
    if (next === ws) return false;
    if (!persistWorkspace(next)) return false;
    if (candidateGenId) warningsByResult.delete(`${ws.sessionId}:${candidateGenId}`);
    panel = reducePanel(panel, { type: "clearError" });
    emit();
    return true;
  }

  function viewOldDraft(): boolean {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest) return false;
    const next = viewOldDraftSession(ws);
    if (next === ws) return false;
    if (!persistWorkspace(next)) return false;
    panel = reducePanel(panel, { type: "clearError" });
    emit();
    return true;
  }

  function exitOldDraft(): boolean {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest) return false;
    const next = exitOldDraftSession(ws);
    if (next === ws) return false;
    if (!persistWorkspace(next)) return false;
    panel = reducePanel(panel, { type: "clearError" });
    emit();
    return true;
  }

  function adoptOldDraft(): { ok: true } | { ok: false; code: "hard-conflict" | "no-draft" | "reauth-required" | "busy" } {
    const ws = panel.draftWorkspace;
    if (!ws) return { ok: false, code: "no-draft" };
    if (activeRequest) return { ok: false, code: "busy" };
    const result = adoptOldDraftSession(ws);
    if (!result.ok) {
      panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey(result.code) });
      emit();
      return result;
    }
    if (!persistWorkspace(result.session)) return { ok: false, code: "busy" };
    panel = reducePanel(panel, { type: "clearError" });
    emit();
    return { ok: true };
  }

  async function searchSources(queryOverride?: string): Promise<void> {
    const ws = panel.draftWorkspace;
    if (!ws || !currentInstanceId || !isVisible() || activeRequest) return;
    const query = (queryOverride ?? ws.query).trim();
    if (!query) return;
    const token: ActiveRequestToken = {
      kind: "search",
      instanceId: currentInstanceId,
      chatId: ws.scope.chatId,
      entryGeneration: ws.scope.entryGeneration,
      sessionId: ws.sessionId,
      seq: ++requestSeq,
    };
    activeRequest = token;
    elapsedSeconds = 0;

    await requests.start({
      onStart: () => {
        panel = reducePanel(panel, { type: "draftSearching" });
        emit();
      },
      request: (signal) => deps.searchDraft(query, signal),
      onSuccess: (search) => {
        if (!isRequestAlive(token)) return;
        const latest = panel.draftWorkspace!;
        persistWorkspace(editDraftWorkspace(latest, { type: "searched", search }));
        emit();
      },
      onError: () => {
        if (!isRequestAlive(token)) return;
        const latest = panel.draftWorkspace!;
        persistWorkspace(editDraftWorkspace(latest, { type: "searched", search: { status: "failed" } }));
        emit();
      },
      onFinish: () => {
        if (activeRequest !== token) return;
        activeRequest = undefined;
        elapsedSeconds = 0;
        panel = reducePanel(panel, { type: "draftSettled" });
        emit();
      },
      onCancel: () => {},
    });
  }

  function syncTargetFailure(err: unknown, ws: DraftWorkspaceSession): DraftWorkspaceSession {
    if (err instanceof ApiError) {
      if (err.code === "target-stale") {
        targetProbe = { kind: "stale" };
        return clearDraftTarget(ws);
      }
      if (err.code === "not-configured") {
        targetProbe = { kind: "not-configured" };
        return clearDraftTarget(ws);
      }
      if (err.code === "no-llm" || err.code === "route") {
        targetProbe = { kind: "unavailable", reason: err.code };
        return clearDraftTarget(ws);
      }
      if (err.code === "version-incompatible" || err.status === 404) {
        targetProbe = { kind: "incompatible" };
        return clearDraftTarget(ws);
      }
    }
    return ws;
  }

  function requestUndo(): boolean {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest || !ws.undo || ws.pendingOverwrite || ws.viewingOldDraft) return false;
    const next = requestWorkspaceUndo(ws);
    if (next === ws) return false;
    resetComposerApply();
    if (!persistWorkspace(next)) return false;
    panel = reducePanel(panel, { type: "clearError" });
    emit();
    return true;
  }

  function confirmUndo(): boolean {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest || !ws.undo) return false;
    const next = confirmWorkspaceUndo(ws);
    if (next === ws) return false;
    resetComposerApply();
    if (!persistWorkspace(next)) return false;
    panel = reducePanel(panel, { type: "clearError" });
    emit();
    return true;
  }

  function cancelUndo(): boolean {
    const ws = panel.draftWorkspace;
    if (!ws || !ws.pendingUndoConfirm) return false;
    const next = cancelWorkspaceUndo(ws);
    if (next === ws) return false;
    if (!persistWorkspace(next)) return false;
    emit();
    return true;
  }

  function abandonRevise(): boolean {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest || (!ws.pendingRevision && !ws.reviseGroup)) return false;
    const next = abandonReviseSession(ws);
    if (next === ws) return false;
    resetComposerApply();
    if (!persistWorkspace(next)) return false;
    panel = reducePanel(panel, { type: "clearError" });
    emit();
    return true;
  }

  async function runDraftCheck(): Promise<boolean> {
    const ws = panel.draftWorkspace;
    if (!ws || !currentInstanceId || !isVisible() || activeRequest || ws.pendingOverwrite || ws.pendingUndoConfirm || ws.viewingOldDraft) {
      return false;
    }
    if (targetProbe.kind !== "ready" || !ws.auth.target) return false;
    const prep = projectDraftCheckPayload(ws);
    if (!prep.ok) {
      panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey(prep.code) });
      emit();
      return false;
    }
    const snapshot = { generationId: ws.result!.generationId, body: ws.body, authVersion: ws.auth.version };
    const token: ActiveRequestToken = {
      kind: "check",
      instanceId: currentInstanceId,
      chatId: ws.scope.chatId,
      entryGeneration: ws.scope.entryGeneration,
      sessionId: ws.sessionId,
      seq: ++requestSeq,
    };
    activeRequest = token;
    elapsedSeconds = 0;
    let ok = false;

    await requests.start({
      onStart: () => {
        resetComposerApply();
        panel = reducePanel(panel, { type: "requestStart", mode: "check", source: "draft", snapshot: snapshot.body, keepVars: false });
        emit();
      },
      request: (signal) => (deps.draftCheck ?? api.draftCheck)(prep.request, signal),
      onSuccess: (report) => {
        if (!isRequestAlive(token)) return;
        const latest = panel.draftWorkspace!;
        if (latest.result?.generationId !== snapshot.generationId
          || latest.body !== snapshot.body
          || latest.auth.version !== snapshot.authVersion) {
          panel = reducePanel(panel, { type: "backToDraft" });
          emit();
          return;
        }
        const next = recordDraftCheck(latest, snapshot, report);
        if (!persistWorkspace(next, { syncPanel: false })) return;
        ok = true;
        panel = reducePanel(panel, { type: "draftWorkspaceChecked", workspace: next });
        emit();
      },
      onError: (err) => {
        if (!isRequestAlive(token)) return;
        const latest = panel.draftWorkspace!;
        const synced = syncTargetFailure(err, latest);
        if (synced !== latest) persistWorkspace(synced);
        panel = reducePanel(panel, { type: "requestFail", errorKey: draftErrorKey(err) });
        emit();
      },
      onFinish: () => {
        if (activeRequest !== token) return;
        activeRequest = undefined;
        elapsedSeconds = 0;
        emit();
      },
      onCancel: () => {},
    });
    return ok;
  }

  async function runDraftRefine(): Promise<boolean> {
    const ws = panel.draftWorkspace;
    if (!ws || !currentInstanceId || !isVisible() || activeRequest || ws.pendingOverwrite || ws.pendingUndoConfirm || ws.viewingOldDraft) {
      return false;
    }
    if (targetProbe.kind !== "ready" || !ws.auth.target) return false;
    const prep = projectDraftRefinePayload(ws);
    if (!prep.ok) {
      panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey(prep.code) });
      emit();
      return false;
    }
    const original = ws.body;
    const authVersion = ws.auth.version;
    const token: ActiveRequestToken = {
      kind: "refine",
      instanceId: currentInstanceId,
      chatId: ws.scope.chatId,
      entryGeneration: ws.scope.entryGeneration,
      sessionId: ws.sessionId,
      seq: ++requestSeq,
    };
    activeRequest = token;
    elapsedSeconds = 0;
    let ok = false;

    await requests.start({
      onStart: () => {
        resetComposerApply();
        panel = reducePanel(panel, { type: "requestStart", mode: "template", source: "draft", snapshot: original, keepVars: false });
        emit();
      },
      request: (signal) => (deps.draftRefine ?? api.draftRefine)(prep.request, signal),
      onSuccess: (result) => {
        if (!isRequestAlive(token)) return;
        const latest = panel.draftWorkspace!;
        if (latest.auth.version !== authVersion) {
          panel = reducePanel(panel, { type: "backToDraft" });
          emit();
          return;
        }
        ok = true;
        panel = reducePanel(panel, { type: "templateCreated", session: createTemplateRefinement(original, result) });
        emit();
      },
      onError: (err) => {
        if (!isRequestAlive(token)) return;
        const latest = panel.draftWorkspace!;
        const synced = syncTargetFailure(err, latest);
        if (synced !== latest) persistWorkspace(synced);
        panel = reducePanel(panel, { type: "requestFail", errorKey: draftErrorKey(err) });
        emit();
      },
      onFinish: () => {
        if (activeRequest !== token) return;
        activeRequest = undefined;
        elapsedSeconds = 0;
        emit();
      },
      onCancel: () => {},
    });
    return ok;
  }

  async function retryRoundTripFailure(): Promise<boolean> {
    const view = selectPanelView(panel);
    const retry = view.failureRetry;
    if (!retry || retry.source !== "draft" || activeRequest) return false;
    return retry.operation === "check" ? runDraftCheck() : runDraftRefine();
  }

  function openExistingReport(): boolean {
    const ws = panel.draftWorkspace;
    if (!ws?.checked || activeRequest || panel.panel.phase === "saving") return false;
    resetComposerApply();
    panel = reducePanel(panel, { type: "draftReport" });
    emit();
    return true;
  }

  function useCheckSuggestion(finding: PromptCheckFinding): boolean {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest || panel.panel.phase === "saving") return false;
    if (!canApplyWorkspaceCheckSuggestion(ws, finding)) return false;
    const next = applyWorkspaceCheckSuggestion(ws, finding);
    if (next === ws || !persistWorkspace(next)) return false;
    resetComposerApply();
    panel = reducePanel(panel, { type: "backToDraft" });
    emit();
    return true;
  }

  function editTemplate(edit: TemplateRefineEdit): void {
    if (!panel.template || panel.panel.phase === "saving") return;
    resetComposerApply();
    panel = reducePanel(panel, { type: "templateEdited", edit });
    emit();
  }

  function setFillTarget(value: string | null): void {
    if (panel.panel.phase === "saving") return;
    panel = reducePanel(panel, { type: "fillTarget", value });
    emit();
  }

  function backToDraft(): void {
    if (activeRequest || panel.panel.phase === "saving") return;
    resetComposerApply();
    panel = reducePanel(panel, { type: "backToDraft" });
    emit();
  }

  function buildSaveDeps(instanceId: string, sessionId: string): SaveTemplateDeps {
    const base = deps.saveTemplateDeps ?? {
      create: createFromCapture,
      update: api.updatePrompt,
      seed: seedRefinedDirection,
      notify: notifyDataChanged,
    };
    const isCallerAlive = deps.saveTemplateDeps?.isAlive;
    return {
      ...base,
      isAlive: () => (isCallerAlive?.() ?? true)
        && currentInstanceId === instanceId
        && panel.draftWorkspace?.sessionId === sessionId,
    };
  }

  async function saveDraftTemplate(): Promise<void> {
    const ws = panel.draftWorkspace;
    const templateSession = panel.template;
    if (!ws || !currentInstanceId || !templateSession || activeRequest) return;
    const finalTemplate = deriveTemplateRefinement(templateSession);
    if (!finalTemplate.canUse) return;
    const instanceId = currentInstanceId;
    const sessionId = ws.sessionId;
    const saveDeps = buildSaveDeps(instanceId, sessionId);
    await requests.runSave(async () => {
      panel = reducePanel(panel, { type: "saveStart" });
      emit();
      const result = await saveTemplate({
        original: templateSession.original,
        metadata: templateSession.metadata,
        body: finalTemplate.body,
        variables: finalTemplate.variables,
      }, saveDeps);
      if (!result || currentInstanceId !== instanceId || panel.draftWorkspace?.sessionId !== sessionId) return;
      panel = reducePanel(panel, { type: "saveSettled", result: result.kind === "cancelled" ? undefined : result });
      emit();
    });
  }

  async function retryDraftTemplateWriteBack(): Promise<void> {
    const ws = panel.draftWorkspace;
    if (!ws || !currentInstanceId || panel.save?.kind !== "writeBackFailed" || activeRequest) return;
    const instanceId = currentInstanceId;
    const sessionId = ws.sessionId;
    const pending = panel.save.pending;
    const saveDeps = buildSaveDeps(instanceId, sessionId);
    await requests.runSave(async () => {
      panel = reducePanel(panel, { type: "saveStart" });
      emit();
      const result = await retryTemplateWriteBack(pending, saveDeps);
      if (!result || currentInstanceId !== instanceId || panel.draftWorkspace?.sessionId !== sessionId) return;
      panel = reducePanel(panel, { type: "saveSettled", result });
      emit();
    });
  }

  function isWriteTokenAlive(token: WriteToken): boolean {
    return currentInstanceId === token.instanceId
      && boundChatId === token.chatId
      && boundEntryGeneration === token.entryGeneration
      && panel.draftWorkspace?.sessionId === token.sessionId
      && writeSeq === token.writeSeq;
  }

  function clearAppliedSession(token: WriteToken): void {
    if (!isWriteTokenAlive(token)) return;
    resetComposerApply();
    cancelProbe();
    cancelActiveRequest({ silent: true });
    clearWarningsForSession(token.sessionId);
    store = abandonWorkspace(store, { instanceId: token.instanceId, chatId: token.chatId });
    const focusCb = returnFocus;
    returnFocus = undefined;
    targetProbe = { kind: "idle" };
    panel = reducePanel(panel, { type: "draftWorkspaceClear" });
    panel = reducePanel(panel, { type: "draftWorkspaceHide" });
    emit();
    focusCb?.();
  }

  function clearFillTargetForBanner(): void {
    if (panel.panel.fillTarget !== null) {
      panel = reducePanel(panel, { type: "fillTarget", value: null });
    }
  }

  function runApplySync(input: {
    source: "draft" | "template";
    text: string;
    filledVariables?: readonly string[];
    approval?: DraftComposerApproval;
  }): { result: DraftApplyResult; token?: WriteToken; asyncReceipt?: Promise<DraftWriteReceipt> } {
    const ws = panel.draftWorkspace;
    if (!ws || !currentInstanceId || !isVisible() || activeRequest || panel.panel.phase === "saving"
      || composerApply.kind === "verifying"
      || ws.viewingOldDraft || ws.pendingOverwrite || ws.pendingUndoConfirm) {
      return { result: { kind: "ignored" } };
    }
    const entry = boundEntry;
    const liveEntryGeneration = boundEntryGeneration || ws.scope.entryGeneration;
    const currentState = entry?.readState();
    const constraints = deriveWorkspaceEffectiveConstraints(ws, input.filledVariables);
    const result = applyDraftToComposer({
      actions: entry?.actions ?? { setDraft: () => {} },
      visible: isVisible(),
      chatId: ws.scope.chatId,
      currentChatId: boundChatId,
      entryGeneration: liveEntryGeneration,
      sessionId: ws.sessionId,
      requirementsRevision: ws.requirementsRevision,
      baseline: ws.composerBaselineSnapshot,
      approval: input.approval,
      current: currentState,
      text: input.text,
      constraints,
      ...(entry?.readAfter ? { readAfter: entry.readAfter } : {}),
    });

    if (result.kind === "confirm") {
      clearFillTargetForBanner();
      composerApply = {
        kind: "confirm",
        source: input.source,
        reasons: result.reasons,
        approval: result.approval,
        ...(input.filledVariables?.length ? { filledVariables: input.filledVariables } : {}),
        warnings: result.warnings,
      };
      emit();
      return { result };
    }
    if (result.kind === "blocked-constraint") {
      clearFillTargetForBanner();
      composerApply = {
        kind: "blocked-constraint",
        source: input.source,
        violations: result.violations,
        warnings: result.warnings,
      };
      emit();
      return { result };
    }
    if (result.kind === "rejected") {
      clearFillTargetForBanner();
      composerApply = { kind: "rejected", reason: result.reason };
      emit();
      return { result };
    }
    if (result.kind === "unconfirmed") {
      clearFillTargetForBanner();
      const token: WriteToken = {
        instanceId: currentInstanceId,
        chatId: ws.scope.chatId,
        entryGeneration: liveEntryGeneration,
        sessionId: ws.sessionId,
        writeSeq: ++writeSeq,
      };
      if (entry?.verifyWrite) {
        const after = entry.readAfter ? entry.readAfter() : undefined;
        const raw = entry.verifyWrite({ before: result.before, text: input.text, after });
        if (raw && typeof (raw as Promise<DraftWriteReceipt>).then === "function") {
          composerApply = { kind: "verifying", text: input.text };
          emit();
          return { result, token, asyncReceipt: raw as Promise<DraftWriteReceipt> };
        }
        const syncVerdict = after ? evaluateDraftWriteReadback(result.before, input.text, after, raw as DraftWriteReceipt) : "unconfirmed";
        if (syncVerdict === "applied") {
          clearAppliedSession(token);
          return { result: { ...result, kind: "applied" } };
        }
        if (syncVerdict === "rejected") {
          composerApply = { kind: "rejected", reason: "write-rejected" };
          emit();
          return { result: { kind: "rejected", reason: "write-rejected" } };
        }
      }
      composerApply = { kind: "unconfirmed", text: input.text, warnings: result.warnings };
      emit();
      return { result };
    }
    return { result };
  }

  function settleAsyncWrite(
    token: WriteToken,
    base: Extract<DraftApplyResult, { kind: "unconfirmed" }>,
    promise: Promise<DraftWriteReceipt>,
  ): Promise<DraftApplyResult> {
    return promise.then(
      (receipt) => {
        if (!isWriteTokenAlive(token)) return { kind: "ignored" as const };
        const after = boundEntry?.readAfter ? boundEntry.readAfter() : boundEntry?.readState();
        const verdict = after ? evaluateDraftWriteReadback(base.before, base.text, after, receipt) : "unconfirmed";
        if (verdict === "applied") {
          clearAppliedSession(token);
          return { ...base, kind: "applied" as const };
        }
        if (verdict === "rejected") {
          composerApply = { kind: "rejected", reason: "write-rejected" };
          emit();
          return { kind: "rejected" as const, reason: "write-rejected" as const };
        }
        composerApply = { kind: "unconfirmed", text: base.text, warnings: base.warnings };
        emit();
        return base;
      },
      () => {
        if (!isWriteTokenAlive(token)) return { kind: "ignored" as const };
        composerApply = { kind: "unconfirmed", text: base.text, warnings: base.warnings };
        emit();
        return base;
      },
    );
  }

  function requestApplyToComposer(input: {
    source: "draft" | "template";
    text: string;
    filledVariables?: readonly string[];
  }): DraftApplyResult {
    const out = runApplySync(input);
    if (out.asyncReceipt && out.token && out.result.kind === "unconfirmed") {
      void settleAsyncWrite(out.token, out.result, out.asyncReceipt);
    }
    return out.result;
  }

  async function confirmComposerApply(): Promise<DraftApplyResult> {
    if (composerApply.kind !== "confirm") return { kind: "ignored" };
    const { source, approval, filledVariables } = composerApply;
    const out = runApplySync({ source, text: approval.text, filledVariables, approval });
    if (out.asyncReceipt && out.token && out.result.kind === "unconfirmed") {
      return settleAsyncWrite(out.token, out.result, out.asyncReceipt);
    }
    return out.result;
  }

  function cancelComposerApply(): void {
    if (composerApply.kind === "idle" || composerApply.kind === "verifying") return;
    resetComposerApply();
    emit();
  }

  async function copyText(text: string, target: CopyTarget = "result"): Promise<void> {
    const ws = panel.draftWorkspace;
    if (!ws || !text.trim()) return;
    const sessionId = ws.sessionId;
    const pending: CopyFeedback = { target };
    cancelCopyTimer?.();
    cancelCopyTimer = undefined;
    panel = reducePanel(panel, { type: "copy", feedback: pending });
    emit();

    let label: "ai.copied" | "ai.copyFail" = "ai.copied";
    try {
      await deps.writeClipboard(text);
    } catch {
      label = "ai.copyFail";
    }
    if (panel.draftWorkspace?.sessionId !== sessionId) return;
    panel = reducePanel(panel, { type: "copySettled", pending, label });
    const settled = panel.panel.copy;
    emit();
    if (label === "ai.copied" && settled) {
      cancelCopyTimer = setTimer(() => {
        if (panel.panel.copy !== settled) return;
        panel = reducePanel(panel, { type: "copyExpired", pending: settled });
        emit();
      }, COPIED_MS);
    }
  }

  async function copyBody(): Promise<void> {
    const ws = panel.draftWorkspace;
    if (!ws) return;
    const text = ws.viewingOldDraft && ws.result ? ws.result.modelBody : ws.body;
    await copyText(text, "result");
  }

  async function copyCheckSuggestion(finding: PromptCheckFinding): Promise<void> {
    await copyText(finding.suggestion, finding);
  }

  async function copyTemplateBody(): Promise<void> {
    if (!panel.template) return;
    const finalTemplate = deriveTemplateRefinement(panel.template);
    await copyText(finalTemplate.body, "result");
  }

  async function abandonCurrentWorkspace(opts: { confirm?: boolean } = {}): Promise<boolean> {
    const ws = panel.draftWorkspace;
    if (!ws) return false;
    const { instanceId, chatId, entryGeneration } = ws.scope;
    const sessionId = ws.sessionId;
    if (opts.confirm !== false) {
      const approved = await deps.confirm({
        title: "ai.draft.abandonTitle",
        message: "ai.draft.abandonMessage",
        detail: [],
        confirmLabel: "ai.draft.abandonConfirm",
        cancelLabel: "manager.confirm.cancel",
      });
      if (!approved) return false;
      if (panel.draftWorkspace?.sessionId !== sessionId || currentInstanceId !== instanceId || boundEntryGeneration !== entryGeneration) {
        return false;
      }
    }
    cancelProbe();
    cancelActiveRequest({ silent: true });
    resetComposerApply();
    clearWarningsForSession(sessionId);
    store = abandonWorkspace(store, { instanceId, chatId });
    const focusCb = returnFocus;
    returnFocus = undefined;
    targetProbe = { kind: "idle" };
    panel = reducePanel(panel, { type: "draftWorkspaceClear" });
    panel = reducePanel(panel, { type: "draftWorkspaceHide" });
    emit();
    focusCb?.();
    return true;
  }

  function tickElapsed(): void {
    const next = requests.elapsedSeconds();
    if (next === undefined || next === elapsedSeconds) return;
    elapsedSeconds = next;
    emit();
  }

  function dispose(): void {
    cancelCopyTimer?.();
    cancelCopyTimer = undefined;
    cancelProbe();
    cancelActiveRequest();
    offManager();
  }

  return {
    subscribe,
    getSnapshot,
    getChatWorkspace,
    activateInstance,
    disposeInstance,
    bindEntry,
    unbindEntry,
    startNewWorkspace,
    resumeWorkspace,
    hideWorkspace,
    editWorkspace,
    probeTarget,
    submitTurn,
    retryLastTurn,
    confirmOverwrite,
    cancelOverwrite,
    abandonExplore,
    viewOldDraft,
    exitOldDraft,
    adoptOldDraft,
    requestUndo,
    confirmUndo,
    cancelUndo,
    abandonRevise,
    runDraftCheck,
    runDraftRefine,
    retryRoundTripFailure,
    openExistingReport,
    useCheckSuggestion,
    editTemplate,
    setFillTarget,
    backToDraft,
    saveDraftTemplate,
    retryDraftTemplateWriteBack,
    requestApplyToComposer,
    confirmComposerApply,
    cancelComposerApply,
    searchSources,
    cancelActiveRequest,
    copyBody,
    copyCheckSuggestion,
    copyTemplateBody,
    abandonCurrentWorkspace,
    tickElapsed,
    dispose,
  };
}

export const draftWorkspaceHost = createDraftWorkspaceHost({
  getDraftTarget: (signal) => api.getDraftTarget(signal),
  draftTurn: (payload, signal) => api.draftTurn(payload, signal),
  draftCheck: (payload, signal) => api.draftCheck(payload, signal),
  draftRefine: (payload, signal) => api.draftRefine(payload, signal),
  searchDraft: (query, signal) => api.searchDraft(query, signal),
  confirm: requestConfirm,
  writeClipboard: (text) => navigator.clipboard.writeText(text),
  closeManager,
  subscribeManagerOpen: (listener) => {
    let lastManagerOpen = getManagerSnapshot().open;
    return subscribeManager(() => {
      const open = getManagerSnapshot().open;
      if (open !== lastManagerOpen) {
        lastManagerOpen = open;
        listener(open);
      }
    });
  },
  isManagerOpen: () => getManagerSnapshot().open,
});

let entryGenerationSeq = 0;

export const allocateDraftEntryGeneration = (): number => {
  entryGenerationSeq += 1;
  return entryGenerationSeq;
};

export const activateDraftInstance = (): string => draftWorkspaceHost.activateInstance();
export const disposeDraftInstance = (instanceId: string): void => draftWorkspaceHost.disposeInstance(instanceId);
export const bindDraftEntry = (chatId: string | undefined, entryGeneration: number, entry?: DraftComposerEntry): void =>
  draftWorkspaceHost.bindEntry(chatId, entryGeneration, entry);
export const unbindDraftEntry = (chatId: string | undefined, entryGeneration: number): void =>
  draftWorkspaceHost.unbindEntry(chatId, entryGeneration);
export const startNewDraftWorkspace = draftWorkspaceHost.startNewWorkspace;
export const resumeDraftWorkspace = draftWorkspaceHost.resumeWorkspace;
export const hideDraftWorkspace = draftWorkspaceHost.hideWorkspace;

export function useDraftWorkspaceHost(): DraftWorkspaceHostSnapshot {
  const { useState, useEffect } = hooks();
  const [snapshot, setSnapshot] = useState<DraftWorkspaceHostSnapshot>(() => draftWorkspaceHost.getSnapshot());
  useEffect(() => draftWorkspaceHost.subscribe(() => setSnapshot(draftWorkspaceHost.getSnapshot())), []);
  return snapshot;
}

export function useChatDraftWorkspace(chatId: string | undefined): DraftWorkspaceSession | undefined {
  const { useState, useEffect } = hooks();
  const [ws, setWs] = useState<DraftWorkspaceSession | undefined>(() => draftWorkspaceHost.getChatWorkspace(chatId));
  useEffect(() => {
    setWs(draftWorkspaceHost.getChatWorkspace(chatId));
    return draftWorkspaceHost.subscribe(() => setWs(draftWorkspaceHost.getChatWorkspace(chatId)));
  }, [chatId]);
  return ws;
}
