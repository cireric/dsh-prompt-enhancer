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
import type { TemplateSaveResult } from "./template-save.ts";
import { createAIRequestLifecycle } from "./ai-request-lifecycle.ts";
import { api, ApiError, type AiRefineResult } from "./api.ts";
import { createFromCapture } from "./capture.ts";
import {
  applyDraftToComposer,
  type DraftApplyRejectReason,
  type DraftApplyResult,
  type DraftComposerApproval,
  type DraftComposerInputView,
  type DraftConfirmReason,
} from "./composer-application.ts";
import { requestConfirm, type ConfirmRequest } from "./confirm.ts";
import type { UiConversationService } from "./conversation-targets.ts";
import { notifyDataChanged } from "./data-sync.ts";
import {
  createChatSnapshotReader,
  type ChatUnavailableReason,
  type OfficialChatMessage,
  type OfficialChatMeta,
} from "./draft-chat-context.ts";
import {
  abandonExplore as abandonExploreSession,
  abandonRevise as abandonReviseSession,
  abandonWorkspace,
  adoptOldDraft as adoptOldDraftSession,
  applyWorkspaceCheckSuggestion,
  authorizeChatFragments,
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
  needsBodyReauthorization,
  prepareDraftRetry,
  prepareDraftTurn,
  projectDraftCheckPayload,
  projectDraftRefinePayload,
  putWorkspace,
  reauthorizeDraftBody,
  rebindWorkspaceEntry,
  recordDraftCheck,
  requestWorkspaceUndo,
  revokeDraftAuthorization,
  viewOldDraft as viewOldDraftSession,
  type DraftCommitGuard,
  type DraftComposerSnapshot,
  type DraftScope,
  type DraftTurnIntent,
  type DraftWorkspaceEdit,
  type DraftWorkspaceSession,
  type DraftWorkspaceStore,
} from "./draft-session.ts";
import type { PromptEnhancerKey } from "./i18n.ts";
import { hooks } from "./react-hooks.ts";
import { seedRefinedDirection } from "./refined-direction.ts";
import { createTemplateRefinement, deriveTemplateRefinement, editTemplateRefinement, type TemplateRefineEdit, type TemplateRefineSession } from "./template-refine-session.ts";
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
  readonly actions: Pick<InputActions, "setDraft"> & Partial<Pick<InputActions, "captureInsertion">>;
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
  | { readonly kind: "unconfirmed"; readonly text: string; readonly warnings: readonly ConstraintWarning[] };

type SaveTemplateDeps = Parameters<typeof saveTemplate>[1];

export interface DraftChatPreviewItem extends OfficialChatMessage {
  readonly fragmentId: string;
}

export type DraftChatPreviewState =
  | { readonly kind: "closed" }
  | { readonly kind: "unavailable"; readonly reason: ChatUnavailableReason }
  | { readonly kind: "empty"; readonly meta: OfficialChatMeta }
  | {
      readonly kind: "ready";
      readonly snapshotId: string;
      readonly scope: DraftScope;
      readonly target?: DraftTarget;
      readonly authVersion: number;
      readonly items: readonly DraftChatPreviewItem[];
      readonly selectedIds: readonly string[];
      readonly meta: OfficialChatMeta;
      readonly hasNewerMessages: boolean;
    };

export type DraftReauthPendingAction =
  | { readonly kind: "turn"; readonly intent: DraftTurnIntent }
  | { readonly kind: "check" }
  | { readonly kind: "refine" };

export type DraftReauthReviewState =
  | { readonly kind: "idle" }
  | { readonly kind: "pending"; readonly pendingAction?: DraftReauthPendingAction };

export interface DraftWorkspaceHostDeps {
  getDraftTarget: (signal?: AbortSignal) => Promise<DraftTargetStatus>;
  draftTurn: (payload: DraftTurnRequest, signal?: AbortSignal) => Promise<DraftTurnResult>;
  draftCheck?: (payload: DraftCheckRequest, signal?: AbortSignal) => Promise<PromptCheckResult>;
  draftRefine?: (payload: DraftRefineRequest, signal?: AbortSignal) => Promise<AiRefineResult>;
  searchDraft: (query: string, signal?: AbortSignal) => Promise<PromptDraftSearchResult>;
  getUiConversation?: () => UiConversationService | null;
  subscribeUiConversation?: (listener: () => void) => () => void;
  saveTemplateDeps?: Omit<SaveTemplateDeps, "isAlive"> & { isAlive?: () => boolean };
  confirm: (input: Omit<ConfirmRequest, "id">) => Promise<boolean>;
  writeClipboard: (text: string) => Promise<void>;
  closeManager: () => void;
  subscribeManagerOpen: (listener: (open: boolean) => void) => () => void;
  isManagerOpen: () => boolean;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => () => void;
}

export type DraftCopyTarget = "result" | PromptCheckFinding;
export type DraftCopyFeedback = { readonly target: DraftCopyTarget; readonly label?: "ai.copied" | "ai.copyFail" };
export type DraftHostPhase =
  | "closed"
  | "draft"
  | "drafting"
  | "searching"
  | "checking"
  | "refining"
  | "report"
  | "template"
  | "saving"
  | "error";
export type DraftHostViewKind = "closed" | "draft" | "working" | "report" | "template" | "error";

export interface DraftHostView {
  readonly kind: DraftHostViewKind;
  readonly waiting: boolean;
  readonly saving: boolean;
  readonly busyKey: PromptEnhancerKey | null;
  readonly failedOperation: "check" | "template" | null;
}

export interface DraftWorkspaceHostSnapshot {
  readonly instanceId: string | null;
  readonly view: DraftHostView;
  readonly workspace: DraftWorkspaceSession | null;
  readonly template: TemplateRefineSession | null;
  readonly save: TemplateSaveResult | undefined;
  readonly fillTarget: string | null;
  readonly targetProbe: DraftTargetProbeState;
  readonly chatPreview: DraftChatPreviewState;
  readonly chatRevokedNotice: boolean;
  readonly reauthReview: DraftReauthReviewState;
  readonly canRetry: boolean;
  readonly canRetryRoundTrip: boolean;
  readonly composerApply: DraftComposerApplyState;
  readonly copyFeedback: DraftCopyFeedback | null;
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

export function isDraftReceiverReady(
  snapshot: Pick<DraftWorkspaceHostSnapshot, "workspace" | "targetProbe">,
): boolean {
  return snapshot.targetProbe.kind === "ready" && Boolean(snapshot.workspace?.auth.target);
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
  let phase: DraftHostPhase = "closed";
  let currentWorkspace: DraftWorkspaceSession | null = null;
  let template: TemplateRefineSession | null = null;
  let save: TemplateSaveResult | undefined;
  let fillTarget: string | null = null;
  let copyFeedback: DraftCopyFeedback | null = null;
  let errorKey: PromptEnhancerKey | null = null;
  let failedOperation: "check" | "template" | null = null;

  function selectView(): DraftHostView {
    const busyKey: PromptEnhancerKey | null =
      phase === "drafting" ? "ai.draft.generating"
      : phase === "searching" ? "ai.draft.searching"
      : phase === "checking" ? "ai.checking"
      : phase === "refining" ? "ai.refining"
      : phase === "saving" ? "ai.saving"
      : null;
    const waiting = phase === "drafting" || phase === "searching" || phase === "checking" || phase === "refining";
    const saving = phase === "saving";
    const kind: DraftHostViewKind =
      phase === "closed" ? "closed"
      : phase === "error" ? "error"
      : phase === "report" ? "report"
      : phase === "template" ? "template"
      : phase === "draft" || phase === "drafting" || phase === "searching" ? "draft"
      : "working";
    return {
      kind,
      waiting,
      saving,
      busyKey,
      failedOperation: phase === "error" ? failedOperation : null,
    };
  }

  function resetSubView(nextPhase: DraftHostPhase): void {
    phase = nextPhase;
    template = null;
    save = undefined;
    fillTarget = null;
    copyFeedback = null;
    errorKey = null;
    failedOperation = null;
  }
  let targetProbe: DraftTargetProbeState = { kind: "idle" };
  let chatPreview: DraftChatPreviewState = { kind: "closed" };
  let chatRevokedNotice = false;
  let reauthReview: DraftReauthReviewState = { kind: "idle" };
  let chatSnapshotSeq = 0;
  let chatFragmentSeq = 0;
  let composerApply: DraftComposerApplyState = { kind: "idle" };
  let activeRequest: ActiveRequestToken | undefined;
  let requestSeq = 0;
  let probeSeq = 0;
  let probeController: AbortController | undefined;
  let returnFocus: (() => void) | undefined;
  let elapsedSeconds = 0;
  let cancelCopyTimer: (() => void) | undefined;
  const warningsByResult = new Map<string, readonly ConstraintWarning[]>();
  let snapshotCache: DraftWorkspaceHostSnapshot | undefined;

  const chatReader = createChatSnapshotReader({
    ...(deps.getUiConversation ? { getService: deps.getUiConversation } : {}),
    ...(deps.subscribeUiConversation ? { subscribeService: deps.subscribeUiConversation } : {}),
  });

  function resetChatOverlayState(): void {
    chatPreview = { kind: "closed" };
    chatRevokedNotice = false;
    reauthReview = { kind: "idle" };
  }

  function messageSignature(messages: readonly OfficialChatMessage[]): string {
    return JSON.stringify(messages.map((m) => [m.key, m.role, m.text]));
  }

  const offChatReader = chatReader.subscribe(() => {
    const ws = currentWorkspace;
    if (!currentInstanceId || !ws || !isVisible() || chatPreview.kind === "closed") return;
    const live = chatReader.readFor(currentInstanceId, ws.scope.chatId);
    if (live.kind === "unavailable") {
      if (chatPreview.kind !== "unavailable" || chatPreview.reason !== live.reason) {
        chatPreview = { kind: "unavailable", reason: live.reason };
        emit();
      }
      return;
    }
    if (chatPreview.kind === "ready") {
      const changed = live.kind === "empty"
        ? chatPreview.items.length > 0
        : messageSignature(live.messages) !== messageSignature(chatPreview.items);
      if (changed && !chatPreview.hasNewerMessages) {
        chatPreview = { ...chatPreview, hasNewerMessages: true };
        emit();
      }
    }
  });

  const warningKey = (ws: DraftWorkspaceSession | null): string | undefined =>
    ws?.result ? `${ws.sessionId}:${ws.result.generationId}` : undefined;

  function buildSnapshot(): DraftWorkspaceHostSnapshot {
    const view = selectView();
    const workspace = currentWorkspace;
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
      && view.failedOperation !== null;
    return {
      instanceId: currentInstanceId,
      view,
      workspace,
      template,
      save,
      fillTarget,
      targetProbe,
      chatPreview,
      chatRevokedNotice,
      reauthReview,
      canRetry,
      canRetryRoundTrip,
      composerApply,
      copyFeedback,
      warnings: wk ? (warningsByResult.get(wk) ?? []) : [],
      errorKey,
      elapsedSeconds,
    };
  }

  function resetComposerApply(): void {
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
    return phase !== "closed" && currentWorkspace !== null;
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
        errorKey = "ai.draft.pageBudgetExceeded";
        emit();
      }
      return false;
    }
    store = res.store;
    if (opts.syncPanel !== false && currentWorkspace?.sessionId === ws.sessionId) {
      currentWorkspace = ws;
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
      const ws = currentWorkspace;
      if (ws && ws.sessionId === token.sessionId) {
        if (token.kind === "turn" && token.guard) {
          const cancelled = cancelDraftTurn(ws, token.guard.requestId);
          persistWorkspace(cancelled);
          if (currentWorkspace) phase = "draft";
        } else if (token.kind === "check" || token.kind === "refine") {
          failedOperation = null;
          if (currentWorkspace) phase = "draft";
        } else if (currentWorkspace) {
          phase = "draft";
        }
      }
    }
    elapsedSeconds = 0;
    snapshotCache = undefined;
    requests.invalidate();
    if (token && !opts.silent) emit();
  }

  function hideWorkspaceInternal(opts: { restoreFocus?: boolean; forceDuringSave?: boolean } = {}): void {
    // D52: 存库和写回重试期间不伪装可取消或关闭。
    if (!opts.forceDuringSave && phase === "saving") return;
    const hadVisible = isVisible();
    const focusCb = returnFocus;
    returnFocus = undefined;
    resetComposerApply();
    resetChatOverlayState();
    cancelProbe();
    cancelActiveRequest({ silent: true });
    if (hadVisible) {
      phase = "closed";
      template = null;
      save = undefined;
      fillTarget = null;
      failedOperation = null;
      emit();
    }
    if (opts.restoreFocus !== false && hadVisible && focusCb) {
      focusCb();
    }
  }

  function hideWorkspace(opts: { restoreFocus?: boolean } = {}): void {
    hideWorkspaceInternal({ restoreFocus: opts.restoreFocus, forceDuringSave: false });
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
    const activeOwned = currentWorkspace?.scope.instanceId === instanceId;
    if (activeOwned) {
      cancelProbe();
      cancelActiveRequest({ silent: true });
      returnFocus = undefined;
      currentWorkspace = null;
      resetSubView("closed");
      targetProbe = { kind: "idle" };
    }
    for (const ws of Object.values(store.byKey)) {
      if (ws.scope.instanceId === instanceId) {
        clearWarningsForSession(ws.sessionId);
      }
    }
    store = disposeInstanceWorkspaces(store, instanceId);
    if (currentInstanceId === instanceId) {
      chatReader.unbind();
      resetChatOverlayState();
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
    if (!sameChat) {
      resetChatOverlayState();
      if (isVisible()) hideWorkspaceInternal({ restoreFocus: false, forceDuringSave: true });
    } else if (sameChat && entryGeneration !== boundEntryGeneration) {
      chatPreview = { kind: "closed" };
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
    chatReader.bind(currentInstanceId, normalized);
  }

  function unbindEntry(chatId: string | undefined, entryGeneration: number): void {
    const normalized = normalizeChatId(chatId);
    if (boundChatId !== normalized || boundEntryGeneration !== entryGeneration) return;
    chatReader.unbind();
    resetChatOverlayState();
    resetComposerApply();
    boundEntry = undefined;
    if (isVisible() && currentWorkspace?.scope.chatId === normalized) {
      hideWorkspaceInternal({ restoreFocus: false, forceDuringSave: true });
    }
    boundChatId = undefined;
    boundEntryGeneration = 0;
  }

  function isRequestAlive(token: ActiveRequestToken): boolean {
    if (activeRequest !== token) return false;
    const ws = currentWorkspace;
    return currentInstanceId === token.instanceId
      && isVisible()
      && ws !== null
      && ws.sessionId === token.sessionId
      && ws.scope.chatId === token.chatId
      && ws.scope.entryGeneration === token.entryGeneration;
  }

  async function probeTarget(): Promise<void> {
    const ws = currentWorkspace;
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
      && currentWorkspace?.sessionId === sessionId;

    function applyTargetTransition(latest: DraftWorkspaceSession, next: DraftWorkspaceSession): boolean {
      const revokedChat = next !== latest && (
        (latest.auth.chatFragments.length > 0 && next.auth.chatFragments.length === 0)
        || (!latest.briefTainted && next.briefTainted)
      );
      if (next !== latest && activeRequest !== undefined) {
        if (!settleRevokedSession({ session: next, shouldAbortInFlight: true })) return false;
      } else if (!persistWorkspace(next)) {
        return false;
      }
      if (next.auth.version !== latest.auth.version && chatPreview.kind === "ready") {
        chatPreview = { kind: "closed" };
      }
      if (revokedChat) chatRevokedNotice = true;
      return true;
    }

    try {
      const result = await deps.getDraftTarget(controller.signal);
      if (!stillCurrent()) return;
      const latest = currentWorkspace!;
      probeController = undefined;
      if (result.status === "ready") {
        const next = authorizeDraftTarget(latest, result.target);
        if (!applyTargetTransition(latest, next)) return;
        targetProbe = { kind: "ready", target: { ...result.target } };
        reauthReview = needsBodyReauthorization(next) ? { kind: "pending" } : { kind: "idle" };
      } else if (result.status === "not-configured") {
        const next = clearDraftTarget(latest);
        if (!applyTargetTransition(latest, next)) return;
        targetProbe = { kind: "not-configured" };
        reauthReview = { kind: "idle" };
      } else {
        const next = clearDraftTarget(latest);
        if (!applyTargetTransition(latest, next)) return;
        targetProbe = { kind: "unavailable", reason: result.reason };
        reauthReview = { kind: "idle" };
      }
      emit();
    } catch (err) {
      if (!stillCurrent()) return;
      probeController = undefined;
      const latest = currentWorkspace!;
      const next = clearDraftTarget(latest);
      if (!applyTargetTransition(latest, next)) return;
      reauthReview = { kind: "idle" };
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
      errorKey = "ai.draft.pageBudgetExceeded";
      emit();
      return { ok: false, reason: "budget" };
    }
    if (existing) clearWarningsForSession(existing.sessionId);
    resetComposerApply();
    resetChatOverlayState();
    cancelProbe();
    cancelActiveRequest({ silent: true });
    if (deps.isManagerOpen()) deps.closeManager();
    store = saved.store;
    returnFocus = input.returnFocus;
    targetProbe = { kind: "idle" };
    currentWorkspace = session;
    resetSubView("draft");
    chatReader.bind(instanceId, chatId);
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
    resetChatOverlayState();
    cancelProbe();
    cancelActiveRequest();
    if (deps.isManagerOpen()) deps.closeManager();

    const rebound = rebindWorkspaceEntry(existing, input.entryGeneration);
    if (!persistWorkspace(rebound, { syncPanel: false })) return { ok: false, reason: "not-found" };
    returnFocus = input.returnFocus;
    targetProbe = { kind: "idle" };
    currentWorkspace = rebound;
    resetSubView("draft");
    chatReader.bind(currentInstanceId, chatId);
    emit();
    void probeTarget();
    return { ok: true };
  }

  function editWorkspace(edit: DraftWorkspaceEdit): void {
    const ws = currentWorkspace;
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
        phase = "drafting";
        copyFeedback = null;
        errorKey = null;
        failedOperation = null;
        emit();
      },
      request: (signal) => deps.draftTurn(prepared.request, signal),
      onSuccess: (result) => {
        if (!isRequestAlive(token)) return;
        const latest = currentWorkspace!;
        const committed = commitDraftTurn(latest, prepared.guard, result);
        if (!committed.ok) {
          const failed = failDraftTurn(latest, prepared.guard, committed.code);
          persistWorkspace(failed);
          errorKey = draftErrorKey(committed.code);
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
        errorKey = null;
        emit();
      },
      onError: (err) => {
        if (!isRequestAlive(token)) return;
        const latest = currentWorkspace!;
        const code = err instanceof ApiError && err.code ? err.code : "unknown";
        const failed = syncTargetFailure(err, failDraftTurn(latest, prepared.guard, code));
        persistWorkspace(failed);
        errorKey = draftErrorKey(err);
        emit();
      },
      onFinish: () => {
        if (activeRequest !== token) return;
        activeRequest = undefined;
        elapsedSeconds = 0;
        if (currentWorkspace) phase = "draft";
        emit();
      },
      onCancel: () => {
        // cancelActiveRequest already invalidated and updated workspace state before abort.
      },
    });
    return committedOk;
  }

  async function submitTurn(intent: DraftTurnIntent): Promise<boolean> {
    const ws = currentWorkspace;
    if (!ws || !isVisible() || activeRequest) return false;
    if (targetProbe.kind !== "ready" || !ws.auth.target) return false;
    const prepared = prepareDraftTurn(ws, intent);
    if (!prepared.ok) {
      if (prepared.code === "reauth-required") {
        reauthReview = { kind: "pending", pendingAction: { kind: "turn", intent } };
      }
      errorKey = draftErrorKey(prepared.code);
      emit();
      return false;
    }
    return executePreparedTurn(ws, prepared);
  }

  async function retryLastTurn(): Promise<boolean> {
    const ws = currentWorkspace;
    if (!ws || !isVisible() || activeRequest) return false;
    if (targetProbe.kind !== "ready" || !ws.auth.target) return false;
    const prepared = prepareDraftRetry(ws);
    if (!prepared.ok) {
      errorKey = draftErrorKey(prepared.code);
      emit();
      return false;
    }
    return executePreparedTurn(ws, prepared);
  }

  function confirmOverwrite(): boolean {
    const ws = currentWorkspace;
    if (!ws || activeRequest || !ws.pendingOverwrite) return false;
    const next = confirmWorkspaceOverwrite(ws);
    if (next === ws) return false;
    if (!persistWorkspace(next)) return false;
    reauthReview = needsBodyReauthorization(next) ? { kind: "pending" } : { kind: "idle" };
    errorKey = null;
    emit();
    return true;
  }

  function cancelOverwrite(): boolean {
    const ws = currentWorkspace;
    if (!ws || activeRequest || !ws.pendingOverwrite) return false;
    const candidateGenId = ws.pendingOverwrite.candidate.generationId;
    const next = cancelWorkspaceOverwrite(ws);
    if (next === ws) return false;
    if (!persistWorkspace(next)) return false;
    warningsByResult.delete(`${ws.sessionId}:${candidateGenId}`);
    errorKey = null;
    emit();
    return true;
  }

  function abandonExplore(): boolean {
    const ws = currentWorkspace;
    if (!ws || activeRequest || !ws.exploreGroup) return false;
    const candidateGenId = ws.pendingOverwrite?.from === "explore"
      ? ws.pendingOverwrite.candidate.generationId
      : undefined;
    const next = abandonExploreSession(ws);
    if (next === ws) return false;
    if (!persistWorkspace(next)) return false;
    if (candidateGenId) warningsByResult.delete(`${ws.sessionId}:${candidateGenId}`);
    errorKey = null;
    emit();
    return true;
  }

  function viewOldDraft(): boolean {
    const ws = currentWorkspace;
    if (!ws || activeRequest) return false;
    const next = viewOldDraftSession(ws);
    if (next === ws) return false;
    if (!persistWorkspace(next)) return false;
    errorKey = null;
    emit();
    return true;
  }

  function exitOldDraft(): boolean {
    const ws = currentWorkspace;
    if (!ws || activeRequest) return false;
    const next = exitOldDraftSession(ws);
    if (next === ws) return false;
    if (!persistWorkspace(next)) return false;
    errorKey = null;
    emit();
    return true;
  }

  function adoptOldDraft(): { ok: true } | { ok: false; code: "hard-conflict" | "no-draft" | "reauth-required" | "busy" } {
    const ws = currentWorkspace;
    if (!ws) return { ok: false, code: "no-draft" };
    if (activeRequest) return { ok: false, code: "busy" };
    const result = adoptOldDraftSession(ws);
    if (!result.ok) {
      errorKey = draftErrorKey(result.code);
      emit();
      return result;
    }
    if (!persistWorkspace(result.session)) return { ok: false, code: "busy" };
    errorKey = null;
    emit();
    return { ok: true };
  }

  async function searchSources(queryOverride?: string): Promise<void> {
    const ws = currentWorkspace;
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
        phase = "searching";
        errorKey = null;
        failedOperation = null;
        emit();
      },
      request: (signal) => deps.searchDraft(query, signal),
      onSuccess: (search) => {
        if (!isRequestAlive(token)) return;
        const latest = currentWorkspace!;
        persistWorkspace(editDraftWorkspace(latest, { type: "searched", search }));
        emit();
      },
      onError: () => {
        if (!isRequestAlive(token)) return;
        const latest = currentWorkspace!;
        persistWorkspace(editDraftWorkspace(latest, { type: "searched", search: { status: "failed" } }));
        emit();
      },
      onFinish: () => {
        if (activeRequest !== token) return;
        activeRequest = undefined;
        elapsedSeconds = 0;
        if (currentWorkspace) phase = "draft";
        emit();
      },
      onCancel: () => {},
    });
  }

  function syncTargetFailure(err: unknown, ws: DraftWorkspaceSession): DraftWorkspaceSession {
    if (err instanceof ApiError) {
      if (err.code === "target-stale") {
        targetProbe = { kind: "stale" };
        if (chatPreview.kind === "ready") chatPreview = { kind: "closed" };
        return clearDraftTarget(ws);
      }
      if (err.code === "not-configured") {
        targetProbe = { kind: "not-configured" };
        if (chatPreview.kind === "ready") chatPreview = { kind: "closed" };
        return clearDraftTarget(ws);
      }
      if (err.code === "no-llm" || err.code === "route") {
        targetProbe = { kind: "unavailable", reason: err.code };
        if (chatPreview.kind === "ready") chatPreview = { kind: "closed" };
        return clearDraftTarget(ws);
      }
      if (err.code === "version-incompatible" || err.status === 404) {
        targetProbe = { kind: "incompatible" };
        if (chatPreview.kind === "ready") chatPreview = { kind: "closed" };
        return clearDraftTarget(ws);
      }
    }
    return ws;
  }

  function requestUndo(): boolean {
    const ws = currentWorkspace;
    if (!ws || activeRequest || !ws.undo || ws.pendingOverwrite || ws.viewingOldDraft) return false;
    const next = requestWorkspaceUndo(ws);
    if (next === ws) return false;
    resetComposerApply();
    if (!persistWorkspace(next)) return false;
    reauthReview = needsBodyReauthorization(next) ? { kind: "pending" } : { kind: "idle" };
    errorKey = null;
    emit();
    return true;
  }

  function confirmUndo(): boolean {
    const ws = currentWorkspace;
    if (!ws || activeRequest || !ws.undo) return false;
    const next = confirmWorkspaceUndo(ws);
    if (next === ws) return false;
    resetComposerApply();
    if (!persistWorkspace(next)) return false;
    reauthReview = needsBodyReauthorization(next) ? { kind: "pending" } : { kind: "idle" };
    errorKey = null;
    emit();
    return true;
  }

  function cancelUndo(): boolean {
    const ws = currentWorkspace;
    if (!ws || !ws.pendingUndoConfirm) return false;
    const next = cancelWorkspaceUndo(ws);
    if (next === ws) return false;
    if (!persistWorkspace(next)) return false;
    emit();
    return true;
  }

  function abandonRevise(): boolean {
    const ws = currentWorkspace;
    if (!ws || activeRequest || (!ws.pendingRevision && !ws.reviseGroup)) return false;
    const next = abandonReviseSession(ws);
    if (next === ws) return false;
    resetComposerApply();
    if (!persistWorkspace(next)) return false;
    errorKey = null;
    emit();
    return true;
  }

  async function runDraftCheck(): Promise<boolean> {
    const ws = currentWorkspace;
    if (!ws || !currentInstanceId || !isVisible() || activeRequest || ws.pendingOverwrite || ws.pendingUndoConfirm || ws.viewingOldDraft) {
      return false;
    }
    if (targetProbe.kind !== "ready" || !ws.auth.target) return false;
    const prep = projectDraftCheckPayload(ws);
    if (!prep.ok) {
      if (prep.code === "reauth-required") {
        reauthReview = { kind: "pending", pendingAction: { kind: "check" } };
      }
      errorKey = draftErrorKey(prep.code);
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
        resetSubView("checking");
        emit();
      },
      request: (signal) => (deps.draftCheck ?? api.draftCheck)(prep.request, signal),
      onSuccess: (report) => {
        if (!isRequestAlive(token)) return;
        const latest = currentWorkspace!;
        if (latest.result?.generationId !== snapshot.generationId
          || latest.body !== snapshot.body
          || latest.auth.version !== snapshot.authVersion) {
          resetSubView("draft");
          emit();
          return;
        }
        const next = recordDraftCheck(latest, snapshot, report);
        if (!persistWorkspace(next, { syncPanel: false })) return;
        ok = true;
        currentWorkspace = next;
        phase = "report";
        errorKey = null;
        failedOperation = null;
        emit();
      },
      onError: (err) => {
        if (!isRequestAlive(token)) return;
        const latest = currentWorkspace!;
        const synced = syncTargetFailure(err, latest);
        if (synced !== latest) persistWorkspace(synced);
        phase = "error";
        failedOperation = "check";
        errorKey = draftErrorKey(err);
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
    const ws = currentWorkspace;
    if (!ws || !currentInstanceId || !isVisible() || activeRequest || ws.pendingOverwrite || ws.pendingUndoConfirm || ws.viewingOldDraft) {
      return false;
    }
    if (targetProbe.kind !== "ready" || !ws.auth.target) return false;
    const prep = projectDraftRefinePayload(ws);
    if (!prep.ok) {
      if (prep.code === "reauth-required") {
        reauthReview = { kind: "pending", pendingAction: { kind: "refine" } };
      }
      errorKey = draftErrorKey(prep.code);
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
        resetSubView("refining");
        emit();
      },
      request: (signal) => (deps.draftRefine ?? api.draftRefine)(prep.request, signal),
      onSuccess: (result) => {
        if (!isRequestAlive(token)) return;
        const latest = currentWorkspace!;
        if (latest.auth.version !== authVersion) {
          resetSubView("draft");
          emit();
          return;
        }
        ok = true;
        phase = "template";
        template = createTemplateRefinement(original, result);
        save = undefined;
        errorKey = null;
        failedOperation = null;
        emit();
      },
      onError: (err) => {
        if (!isRequestAlive(token)) return;
        const latest = currentWorkspace!;
        const synced = syncTargetFailure(err, latest);
        if (synced !== latest) persistWorkspace(synced);
        phase = "error";
        failedOperation = "template";
        errorKey = draftErrorKey(err);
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
    if (phase !== "error" || !failedOperation || activeRequest) return false;
    return failedOperation === "check" ? runDraftCheck() : runDraftRefine();
  }

  function openExistingReport(): boolean {
    const ws = currentWorkspace;
    if (!ws?.checked || activeRequest || phase === "saving") return false;
    resetComposerApply();
    phase = "report";
    errorKey = null;
    failedOperation = null;
    emit();
    return true;
  }

  function useCheckSuggestion(finding: PromptCheckFinding): boolean {
    const ws = currentWorkspace;
    if (!ws || activeRequest || phase === "saving") return false;
    if (!canApplyWorkspaceCheckSuggestion(ws, finding)) return false;
    const next = applyWorkspaceCheckSuggestion(ws, finding);
    if (next === ws || !persistWorkspace(next)) return false;
    resetComposerApply();
    resetSubView("draft");
    emit();
    return true;
  }

  function editTemplate(edit: TemplateRefineEdit): void {
    if (!template || phase === "saving") return;
    resetComposerApply();
    template = editTemplateRefinement(template, edit);
    emit();
  }

  function setFillTarget(value: string | null): void {
    if (phase === "saving") return;
    fillTarget = value;
    emit();
  }

  function backToDraft(): void {
    if (activeRequest || phase === "saving") return;
    resetComposerApply();
    resetSubView("draft");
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
        && isVisible()
        && phase === "saving"
        && currentWorkspace?.sessionId === sessionId,
    };
  }

  async function saveDraftTemplate(): Promise<void> {
    const ws = currentWorkspace;
    const templateSession = template;
    if (!ws || !currentInstanceId || !templateSession || activeRequest) return;
    const finalTemplate = deriveTemplateRefinement(templateSession);
    if (!finalTemplate.canUse) return;
    const instanceId = currentInstanceId;
    const sessionId = ws.sessionId;
    const saveDeps = buildSaveDeps(instanceId, sessionId);
    await requests.runSave(async () => {
      phase = "saving";
      save = undefined;
      emit();
      const result = await saveTemplate({
        original: templateSession.original,
        metadata: templateSession.metadata,
        body: finalTemplate.body,
        variables: finalTemplate.variables,
      }, saveDeps);
      if (!result || currentInstanceId !== instanceId || currentWorkspace?.sessionId !== sessionId || phase !== "saving") return;
      phase = "template";
      save = result.kind === "cancelled" ? undefined : result;
      emit();
    });
  }

  async function retryDraftTemplateWriteBack(): Promise<void> {
    const ws = currentWorkspace;
    if (!ws || !currentInstanceId || save?.kind !== "writeBackFailed" || activeRequest) return;
    const instanceId = currentInstanceId;
    const sessionId = ws.sessionId;
    const pending = save.pending;
    const saveDeps = buildSaveDeps(instanceId, sessionId);
    await requests.runSave(async () => {
      phase = "saving";
      save = undefined;
      emit();
      const result = await retryTemplateWriteBack(pending, saveDeps);
      if (!result || currentInstanceId !== instanceId || currentWorkspace?.sessionId !== sessionId || phase !== "saving") return;
      phase = "template";
      save = result;
      emit();
    });
  }

  function captureChatPreview(): DraftChatPreviewState {
    const ws = currentWorkspace;
    if (!ws || !currentInstanceId || !isVisible()) return { kind: "closed" };
    let live = chatReader.readFor(currentInstanceId, ws.scope.chatId);
    if (live.kind === "unavailable" && ws.scope.instanceId === currentInstanceId && ws.scope.chatId === boundChatId) {
      chatReader.bind(currentInstanceId, ws.scope.chatId);
      live = chatReader.readFor(currentInstanceId, ws.scope.chatId);
    }
    if (live.kind === "unavailable") {
      chatPreview = { kind: "unavailable", reason: live.reason };
      emit();
      return chatPreview;
    }
    if (live.kind === "empty") {
      chatPreview = { kind: "empty", meta: live.meta };
      emit();
      return chatPreview;
    }
    chatSnapshotSeq += 1;
    const snapshotId = `chat-snap-${chatSnapshotSeq}`;
    const items: DraftChatPreviewItem[] = live.messages.map((msg) => ({
      ...msg,
      fragmentId: `chat-${++chatFragmentSeq}`,
    }));
    const selectedIds = items.filter((item) => !item.exceedsLimit).map((item) => item.fragmentId);
    chatPreview = {
      kind: "ready",
      snapshotId,
      scope: { ...ws.scope },
      ...(ws.auth.target ? { target: { ...ws.auth.target } } : {}),
      authVersion: ws.auth.version,
      items,
      selectedIds,
      meta: live.meta,
      hasNewerMessages: false,
    };
    emit();
    return chatPreview;
  }

  function openChatPreview(): DraftChatPreviewState {
    return captureChatPreview();
  }

  function refreshChatPreview(): DraftChatPreviewState {
    return captureChatPreview();
  }

  function toggleChatPreviewItem(fragmentId: string): boolean {
    if (chatPreview.kind !== "ready") return false;
    const prevSelected = chatPreview.selectedIds;
    const item = chatPreview.items.find((entry) => entry.fragmentId === fragmentId);
    if (!item || item.exceedsLimit) return false;
    const exists = prevSelected.includes(fragmentId);
    const nextSelected = exists
      ? prevSelected.filter((id) => id !== fragmentId)
      : chatPreview.items
          .map((entry) => entry.fragmentId)
          .filter((id) => id === fragmentId || prevSelected.includes(id));
    chatPreview = { ...chatPreview, selectedIds: nextSelected };
    emit();
    return true;
  }

  function setChatPreviewSelection(selectedIds: readonly string[]): boolean {
    if (chatPreview.kind !== "ready") return false;
    const allow = new Set(selectedIds);
    const nextSelected = chatPreview.items
      .filter((entry) => !entry.exceedsLimit && allow.has(entry.fragmentId))
      .map((entry) => entry.fragmentId);
    chatPreview = { ...chatPreview, selectedIds: nextSelected };
    emit();
    return true;
  }

  function cancelChatPreview(): void {
    if (chatPreview.kind === "closed") return;
    chatPreview = { kind: "closed" };
    emit();
  }

  function sameTarget(a: DraftTarget | undefined, b: DraftTarget | undefined): boolean {
    return !!a && !!b
      && a.provider === b.provider
      && a.model === b.model
      && a.bindingVersion === b.bindingVersion;
  }

  function settleRevokedSession(revoked: { readonly session: DraftWorkspaceSession; readonly shouldAbortInFlight: boolean }): boolean {
    const prevKind = activeRequest?.kind;
    const hadActive = activeRequest !== undefined;
    // Persist incremented authVersion and clear activeRequest BEFORE calling requests.invalidate() / abort.
    activeRequest = undefined;
    elapsedSeconds = 0;
    snapshotCache = undefined;
    const persisted = persistWorkspace(revoked.session);
    if (hadActive || revoked.shouldAbortInFlight) {
      requests.invalidate();
      if (prevKind === "check" || prevKind === "refine") failedOperation = null;
      if (currentWorkspace) phase = "draft";
    }
    return persisted;
  }

  function confirmChatPreview(): { readonly ok: true } | { readonly ok: false; readonly code: "invalid-input" | "input-limit" | "not-configured" | "target-stale" } {
    const ws = currentWorkspace;
    if (!ws || !currentInstanceId || !isVisible() || chatPreview.kind !== "ready") {
      return { ok: false, code: "invalid-input" };
    }
    if (targetProbe.kind !== "ready" || !ws.auth.target) {
      errorKey = draftErrorKey("not-configured");
      emit();
      return { ok: false, code: "not-configured" };
    }
    if (chatPreview.scope.instanceId !== ws.scope.instanceId
      || chatPreview.scope.chatId !== ws.scope.chatId
      || chatPreview.scope.entryGeneration !== ws.scope.entryGeneration
      || chatPreview.authVersion !== ws.auth.version
      || !sameTarget(chatPreview.target, ws.auth.target)) {
      chatPreview = { kind: "closed" };
      errorKey = draftErrorKey("target-stale");
      emit();
      return { ok: false, code: "target-stale" };
    }
    const chosen = new Set(chatPreview.selectedIds);
    const selected = chatPreview.items.filter((item) => chosen.has(item.fragmentId));
    if (selected.length === 0) {
      errorKey = draftErrorKey("invalid-input");
      emit();
      return { ok: false, code: "invalid-input" };
    }
    if (selected.some((item) => item.exceedsLimit)) {
      errorKey = draftErrorKey("input-limit");
      emit();
      return { ok: false, code: "input-limit" };
    }

    const hadOldFragments = ws.auth.chatFragments.length > 0;
    const revoked = hadOldFragments ? revokeDraftAuthorization(ws, { revokeAllChat: true }) : undefined;
    const baseWs = revoked ? revoked.session : ws;
    const authRes = authorizeChatFragments(baseWs, {
      scope: baseWs.scope,
      snapshotId: chatPreview.snapshotId,
      target: baseWs.auth.target,
      fragments: selected.map((item) => ({ id: item.fragmentId, role: item.role, text: item.text })),
    });
    if (!authRes.ok) {
      errorKey = draftErrorKey(authRes.code);
      emit();
      return authRes;
    }
    // Validate budget fit before revoking old references or aborting in-flight.
    const nextStore = putWorkspace(store, authRes.session);
    if (!nextStore.ok) {
      errorKey = "ai.draft.pageBudgetExceeded";
      emit();
      return { ok: false, code: "input-limit" };
    }
    if (revoked) {
      settleRevokedSession(revoked);
    }
    store = nextStore.store;
    currentWorkspace = authRes.session;
    chatPreview = { kind: "closed" };
    chatRevokedNotice = false;
    reauthReview = needsBodyReauthorization(authRes.session) ? { kind: "pending" } : { kind: "idle" };
    errorKey = null;
    emit();
    return { ok: true };
  }

  function revokeChatReferences(removeSourceIds?: readonly string[]): boolean {
    const ws = currentWorkspace;
    if (!ws) return false;
    const revoked = revokeDraftAuthorization(
      ws,
      removeSourceIds && removeSourceIds.length > 0 ? { removeSourceIds } : { revokeAllChat: true },
    );
    resetComposerApply();
    settleRevokedSession(revoked);
    chatPreview = { kind: "closed" };
    chatRevokedNotice = true;
    reauthReview = needsBodyReauthorization(revoked.session) ? { kind: "pending" } : { kind: "idle" };
    errorKey = null;
    emit();
    return true;
  }

  function dismissChatRevokedNotice(): void {
    if (!chatRevokedNotice) return;
    chatRevokedNotice = false;
    emit();
  }

  function openReauthReview(pendingAction?: DraftReauthPendingAction): void {
    reauthReview = { kind: "pending", ...(pendingAction ? { pendingAction } : {}) };
    emit();
  }

  function cancelBodyReauthorization(): void {
    if (reauthReview.kind === "idle") return;
    reauthReview = { kind: "idle" };
    emit();
  }

  async function confirmBodyReauthorization(opts: { executePending?: boolean } = {}): Promise<boolean> {
    const ws = currentWorkspace;
    if (!ws || activeRequest || targetProbe.kind !== "ready" || !ws.auth.target || !ws.body.trim()) {
      return false;
    }
    const res = reauthorizeDraftBody(ws, ws.body, ws.auth.target);
    if (!res.ok) {
      errorKey = draftErrorKey(res.code);
      emit();
      return false;
    }
    const pending = reauthReview.kind === "pending" ? reauthReview.pendingAction : undefined;
    if (!persistWorkspace(res.session)) return false;
    reauthReview = { kind: "idle" };
    errorKey = null;
    emit();
    if (opts.executePending && pending) {
      if (pending.kind === "turn") return submitTurn(pending.intent);
      if (pending.kind === "check") return runDraftCheck();
      if (pending.kind === "refine") return runDraftRefine();
    }
    return true;
  }

  function clearFillTargetForBanner(): void {
    if (fillTarget !== null) {
      fillTarget = null;
    }
  }

  function runApply(input: {
    source: "draft" | "template";
    text: string;
    filledVariables?: readonly string[];
    approval?: DraftComposerApproval;
  }): DraftApplyResult {
    const ws = currentWorkspace;
    if (!ws || !currentInstanceId || !isVisible() || activeRequest || phase === "saving"
      || ws.viewingOldDraft || ws.pendingOverwrite || ws.pendingUndoConfirm) {
      return { kind: "ignored" };
    }
    const entry = boundEntry;
    const liveEntryGeneration = boundEntryGeneration || ws.scope.entryGeneration;
    const currentState = entry?.readState();
    const constraints = deriveWorkspaceEffectiveConstraints(ws, input.filledVariables);
    const result = applyDraftToComposer({
      ...(entry ? { actions: entry.actions } : {}),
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
      return result;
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
      return result;
    }
    if (result.kind === "rejected") {
      clearFillTargetForBanner();
      composerApply = { kind: "rejected", reason: result.reason };
      emit();
      return result;
    }
    if (result.kind === "unconfirmed") {
      clearFillTargetForBanner();
      composerApply = { kind: "unconfirmed", text: input.text, warnings: result.warnings };
      emit();
      return result;
    }
    return result;
  }

  function requestApplyToComposer(input: {
    source: "draft" | "template";
    text: string;
    filledVariables?: readonly string[];
  }): DraftApplyResult {
    return runApply(input);
  }

  function confirmComposerApply(): DraftApplyResult {
    if (composerApply.kind !== "confirm") return { kind: "ignored" };
    const { source, approval, filledVariables } = composerApply;
    return runApply({ source, text: approval.text, filledVariables, approval });
  }

  function cancelComposerApply(): void {
    if (composerApply.kind === "idle") return;
    resetComposerApply();
    emit();
  }

  async function copyText(text: string, target: DraftCopyTarget = "result"): Promise<void> {
    const ws = currentWorkspace;
    if (!ws || !text.trim()) return;
    const sessionId = ws.sessionId;
    const pending: DraftCopyFeedback = { target };
    cancelCopyTimer?.();
    cancelCopyTimer = undefined;
    copyFeedback = pending;
    emit();

    let label: "ai.copied" | "ai.copyFail" = "ai.copied";
    try {
      await deps.writeClipboard(text);
    } catch {
      label = "ai.copyFail";
    }
    if (currentWorkspace?.sessionId !== sessionId || copyFeedback !== pending) return;
    const settled: DraftCopyFeedback = { target: pending.target, label };
    copyFeedback = settled;
    emit();
    if (label === "ai.copied") {
      cancelCopyTimer = setTimer(() => {
        if (copyFeedback !== settled) return;
        copyFeedback = null;
        emit();
      }, COPIED_MS);
    }
  }

  async function copyBody(): Promise<void> {
    const ws = currentWorkspace;
    if (!ws) return;
    const text = ws.viewingOldDraft && ws.result ? ws.result.modelBody : ws.body;
    await copyText(text, "result");
  }

  async function copyCheckSuggestion(finding: PromptCheckFinding): Promise<void> {
    await copyText(finding.suggestion, finding);
  }

  async function copyTemplateBody(): Promise<void> {
    if (!template) return;
    const finalTemplate = deriveTemplateRefinement(template);
    await copyText(finalTemplate.body, "result");
  }

  async function abandonCurrentWorkspace(opts: { confirm?: boolean } = {}): Promise<boolean> {
    const ws = currentWorkspace;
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
      if (currentWorkspace?.sessionId !== sessionId || currentInstanceId !== instanceId || boundEntryGeneration !== entryGeneration) {
        return false;
      }
    }
    cancelProbe();
    cancelActiveRequest({ silent: true });
    resetComposerApply();
    resetChatOverlayState();
    clearWarningsForSession(sessionId);
    store = abandonWorkspace(store, { instanceId, chatId });
    const focusCb = returnFocus;
    returnFocus = undefined;
    targetProbe = { kind: "idle" };
    currentWorkspace = null;
    resetSubView("closed");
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
    offChatReader();
    chatReader.dispose();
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
    openChatPreview,
    refreshChatPreview,
    toggleChatPreviewItem,
    setChatPreviewSelection,
    cancelChatPreview,
    confirmChatPreview,
    revokeChatReferences,
    dismissChatRevokedNotice,
    openReauthReview,
    cancelBodyReauthorization,
    confirmBodyReauthorization,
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
