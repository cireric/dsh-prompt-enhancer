/**
 * Official chat snapshot reader, visible message extractor, and send-scope
 * summary projection for Ticket 09 (S4, S6 / U1, U6g / T5.2).
 *
 * Reuses `conversation-targets.ts` for the host `uiConversation` service
 * without borrowing the recommendation strip's 3-message truncation assumptions.
 * No React, DOM, or DSH runtime imports.
 */
import { DRAFT_LIMITS } from "../../draft-limits.ts";
import type { DraftTarget } from "../../types.ts";
import {
  getUiConversation,
  subscribeUiConversation,
  type UiConversationService,
} from "./conversation-targets.ts";
import { effectiveExecutorOf, type DraftReferenceRecord, type DraftWorkspaceSession } from "./draft-session.ts";

export type ChatUnavailableReason =
  | "no-service"
  | "no-session"
  | "ownership-mismatch"
  | "binding-error"
  | "subscribe-error"
  | "unreadable-snapshot";

export interface OfficialChatMessage {
  readonly key: string;
  readonly seq?: number;
  readonly role: "user" | "assistant";
  readonly text: string;
  readonly charCount: number;
  readonly exceedsLimit: boolean;
}

export interface OfficialChatMeta {
  readonly totalNodes: number;
  readonly excludedNodes: number;
  readonly nonTextBlocksSkipped: boolean;
  readonly overLimitCount: number;
  readonly seqStart?: number;
  readonly seqEnd?: number;
}

export type OfficialChatExtraction =
  | { readonly readable: false; readonly reason: "unreadable-snapshot" }
  | { readonly readable: true; readonly messages: readonly OfficialChatMessage[]; readonly meta: OfficialChatMeta };

export type ChatReaderState =
  | { readonly kind: "unavailable"; readonly reason: ChatUnavailableReason }
  | { readonly kind: "empty"; readonly meta: OfficialChatMeta }
  | { readonly kind: "ready"; readonly messages: readonly OfficialChatMessage[]; readonly meta: OfficialChatMeta };

export interface SendScopeSummary {
  readonly receiver: DraftTarget | undefined;
  readonly body: string;
  readonly idea: string;
  readonly executor: string;
  readonly referencesCount: number;
  readonly sourcesCount: number;
  readonly chatFragmentsCount: number;
  readonly revokedChatCount: number;
  readonly briefExcluded: boolean;
  readonly revokedEvidenceCount: number;
}

interface RawBlock {
  readonly type?: unknown;
  readonly kind?: unknown;
  readonly text?: unknown;
  readonly hidden?: unknown;
  readonly partial?: unknown;
}

interface RawNode {
  readonly kind?: unknown;
  readonly seq?: unknown;
  readonly partial?: unknown;
  readonly hidden?: unknown;
  readonly internal?: unknown;
  readonly visibility?: unknown;
  readonly status?: unknown;
  readonly content?: unknown;
  readonly blocks?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isHiddenOrIncompleteNode(node: RawNode): boolean {
  return node.partial === true
    || node.hidden === true
    || node.internal === true
    || node.visibility === "hidden"
    || node.visibility === "internal"
    || node.status === "streaming"
    || node.status === "pending"
    || node.status === "partial";
}

function extractVisibleText(
  items: unknown,
  matchKey: "type" | "kind",
): { text: string; skippedNonText: boolean } {
  if (!Array.isArray(items)) return { text: "", skippedNonText: items !== undefined };
  const parts: string[] = [];
  let skippedNonText = false;
  for (const raw of items) {
    if (!isRecord(raw)) {
      skippedNonText = true;
      continue;
    }
    const block = raw as RawBlock;
    if (block.hidden === true || block.partial === true || block[matchKey] !== "text" || typeof block.text !== "string") {
      skippedNonText = true;
      continue;
    }
    parts.push(block.text);
  }
  return { text: parts.join("\n").trim(), skippedNonText };
}

export function extractOfficialChatSnapshot(snapshot: unknown): OfficialChatExtraction {
  if (!isRecord(snapshot) || !isRecord(snapshot.legacy) || !Array.isArray(snapshot.legacy.nodes)) {
    return { readable: false, reason: "unreadable-snapshot" };
  }
  const nodes = snapshot.legacy.nodes as readonly unknown[];
  const messages: OfficialChatMessage[] = [];
  let excludedNodes = 0;
  let nonTextBlocksSkipped = false;
  let overLimitCount = 0;
  let seqStart: number | undefined;
  let seqEnd: number | undefined;

  for (let i = 0; i < nodes.length; i++) {
    const raw = nodes[i];
    if (!isRecord(raw)) {
      excludedNodes += 1;
      nonTextBlocksSkipped = true;
      continue;
    }
    const node = raw as RawNode;
    if (isHiddenOrIncompleteNode(node)) {
      excludedNodes += 1;
      nonTextBlocksSkipped = true;
      continue;
    }
    const role = node.kind === "user" ? "user" : node.kind === "assistant" ? "assistant" : undefined;
    if (!role) {
      excludedNodes += 1;
      nonTextBlocksSkipped = true;
      continue;
    }
    const extracted = role === "user"
      ? extractVisibleText(node.content, "type")
      : extractVisibleText(node.blocks, "kind");
    if (extracted.skippedNonText) nonTextBlocksSkipped = true;
    if (!extracted.text) {
      excludedNodes += 1;
      continue;
    }
    const seq = typeof node.seq === "number" && Number.isFinite(node.seq) ? node.seq : undefined;
    if (seq !== undefined) {
      if (seqStart === undefined) seqStart = seq;
      seqEnd = seq;
    }
    const charCount = extracted.text.length;
    const exceedsLimit = charCount > DRAFT_LIMITS.fragment;
    if (exceedsLimit) overLimitCount += 1;
    messages.push({
      key: seq !== undefined ? `seq:${seq}:${role}:${i}` : `idx:${i}:${role}`,
      ...(seq !== undefined ? { seq } : {}),
      role,
      text: extracted.text,
      charCount,
      exceedsLimit,
    });
  }

  return {
    readable: true,
    messages,
    meta: {
      totalNodes: nodes.length,
      excludedNodes,
      nonTextBlocksSkipped,
      overLimitCount,
      ...(seqStart !== undefined ? { seqStart } : {}),
      ...(seqEnd !== undefined ? { seqEnd } : {}),
    },
  };
}

function extractionToState(extraction: OfficialChatExtraction): ChatReaderState {
  if (!extraction.readable) return { kind: "unavailable", reason: extraction.reason };
  if (extraction.messages.length === 0) return { kind: "empty", meta: extraction.meta };
  return { kind: "ready", messages: extraction.messages, meta: extraction.meta };
}

export interface ChatSnapshotReaderOptions {
  readonly getService?: () => UiConversationService | null;
  readonly subscribeService?: (listener: () => void) => () => void;
}

export function createChatSnapshotReader(opts: ChatSnapshotReaderOptions = {}) {
  const getService = opts.getService ?? getUiConversation;
  const subscribeService = opts.subscribeService ?? subscribeUiConversation;
  const listeners = new Set<() => void>();

  let gen = 0;
  let owner: { instanceId: string; chatId: string; gen: number } | null = null;
  let failedOwner: { instanceId: string; chatId: string; service: UiConversationService } | null = null;
  let boundService: UiConversationService | null = null;
  let state: ChatReaderState = { kind: "unavailable", reason: "no-service" };
  let unsubscribeTarget: (() => void) | undefined;

  function emit(): void {
    for (const listener of [...listeners]) listener();
  }

  function clearBinding(
    nextState: ChatReaderState,
    nextFailedOwner: { instanceId: string; chatId: string; service: UiConversationService } | null = null,
  ): void {
    gen += 1;
    const unsub = unsubscribeTarget;
    unsubscribeTarget = undefined;
    owner = null;
    boundService = null;
    failedOwner = nextFailedOwner;
    state = nextState;
    try {
      unsub?.();
    } catch {
      // Unsubscribe failure must never keep a stale binding alive.
    }
  }

  function bind(instanceId: string | null | undefined, chatId: string | undefined): ChatReaderState {
    const cleanInst = instanceId?.trim();
    const cleanChat = chatId?.trim();
    clearBinding({ kind: "unavailable", reason: !cleanInst || !cleanChat ? "no-session" : "no-service" });
    if (!cleanInst || !cleanChat) {
      emit();
      return state;
    }
    const svc = getService();
    if (!svc) {
      state = { kind: "unavailable", reason: "no-service" };
      emit();
      return state;
    }
    const boundGen = gen;
    const boundOwner = { instanceId: cleanInst, chatId: cleanChat, gen: boundGen };
    let face: ReturnType<ReturnType<UiConversationService["binding"]>["target"]>;
    try {
      face = svc.binding(cleanChat).target("chat");
    } catch {
      if (gen === boundGen) {
        failedOwner = { instanceId: cleanInst, chatId: cleanChat, service: svc };
        state = { kind: "unavailable", reason: "binding-error" };
        emit();
      }
      return state;
    }

    const syncSnapshot = (): void => {
      try {
        const raw = face.getSnapshot();
        state = extractionToState(extractOfficialChatSnapshot(raw));
      } catch {
        clearBinding(
          { kind: "unavailable", reason: "binding-error" },
          { instanceId: cleanInst, chatId: cleanChat, service: svc },
        );
      }
    };

    let unsub: (() => void) | undefined;
    try {
      unsub = face.subscribe(() => {
        if (gen !== boundGen || owner !== boundOwner || getService() !== svc) return;
        syncSnapshot();
        emit();
      });
    } catch {
      if (gen === boundGen) {
        clearBinding(
          { kind: "unavailable", reason: "subscribe-error" },
          { instanceId: cleanInst, chatId: cleanChat, service: svc },
        );
        emit();
      }
      return state;
    }

    if (gen !== boundGen || getService() !== svc) {
      try {
        unsub?.();
      } catch {
        // Ignore cleanup failure for a superseded subscription.
      }
      return state;
    }

    unsubscribeTarget = unsub;
    owner = boundOwner;
    boundService = svc;
    failedOwner = null;
    syncSnapshot();
    emit();
    return state;
  }

  function readFor(instanceId: string | null | undefined, chatId: string | undefined): ChatReaderState {
    const cleanInst = instanceId?.trim();
    const cleanChat = chatId?.trim();
    if (!cleanInst || !cleanChat) return { kind: "unavailable", reason: "no-session" };
    const svc = getService();
    if (!svc) return { kind: "unavailable", reason: "no-service" };
    if (owner && owner.gen === gen && boundService === svc && owner.instanceId === cleanInst && owner.chatId === cleanChat) {
      return state;
    }
    if (failedOwner && failedOwner.service === svc && failedOwner.instanceId === cleanInst && failedOwner.chatId === cleanChat) {
      return state;
    }
    return { kind: "unavailable", reason: "ownership-mismatch" };
  }

  const offService = subscribeService(() => {
    const svc = getService();
    if (!svc) {
      clearBinding({ kind: "unavailable", reason: "no-service" });
      emit();
      return;
    }
    if (owner) {
      bind(owner.instanceId, owner.chatId);
      return;
    }
    if (failedOwner && failedOwner.service !== svc) {
      bind(failedOwner.instanceId, failedOwner.chatId);
    }
  });

  function unbind(): void {
    clearBinding({ kind: "unavailable", reason: "no-session" });
    emit();
  }

  function getState(): ChatReaderState {
    return state;
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function dispose(): void {
    offService();
    clearBinding({ kind: "unavailable", reason: "no-session" });
    listeners.clear();
  }

  return {
    bind,
    unbind,
    readFor,
    getState,
    subscribe,
    dispose,
  };
}

export function projectSendScopeSummary(ws: DraftWorkspaceSession): SendScopeSummary {
  return {
    receiver: ws.auth.target,
    body: ws.body,
    idea: ws.effectiveIdea,
    executor: effectiveExecutorOf(ws),
    referencesCount: ws.references.length,
    sourcesCount: ws.sources.length,
    chatFragmentsCount: ws.auth.chatFragments.length,
    revokedChatCount: ws.auth.revokedSourceIds.length,
    briefExcluded: ws.briefTainted || (ws.result !== undefined && !ws.result.basisValid),
    revokedEvidenceCount: ws.evidence.filter((ev) => ev.status === "revoked").length,
  };
}

// ── 纯多条手动资料编辑辅助（避免在 .tsx 内写归一化与 ID 分配） ──────────────

export function initialReferenceDrafts(refs: readonly DraftReferenceRecord[]): DraftReferenceRecord[] {
  return refs.length > 0 ? refs.map((r) => ({ ...r })) : [{ id: "ref1", purpose: "background", text: "" }];
}

export function addReferenceDraft(rows: readonly DraftReferenceRecord[]): DraftReferenceRecord[] {
  const used = new Set(rows.map((r) => r.id));
  let n = rows.length + 1;
  while (used.has(`ref${n}`)) n += 1;
  return [...rows, { id: `ref${n}`, purpose: "background", text: "" }];
}

export function updateReferenceDraft(
  rows: readonly DraftReferenceRecord[],
  index: number,
  patch: Partial<Pick<DraftReferenceRecord, "purpose" | "text">>,
): DraftReferenceRecord[] {
  return rows.map((row, idx) => (idx === index ? { ...row, ...patch } : row));
}

export function removeReferenceDraft(rows: readonly DraftReferenceRecord[], index: number): DraftReferenceRecord[] {
  const next = rows.filter((_, idx) => idx !== index);
  return next.length > 0 ? next : [{ id: "ref1", purpose: "background", text: "" }];
}

export function referenceDraftStats(rows: readonly DraftReferenceRecord[]): {
  readonly nonEmpty: DraftReferenceRecord[];
  readonly totalChars: number;
  readonly exceedsLimit: boolean;
} {
  const nonEmpty = rows.filter((r) => r.text.trim().length > 0);
  const totalChars = rows.reduce((sum, r) => sum + r.text.length, 0);
  return { nonEmpty, totalChars, exceedsLimit: totalChars > DRAFT_LIMITS.references };
}

export function sameReferenceList(a: readonly DraftReferenceRecord[], b: readonly DraftReferenceRecord[]): boolean {
  return a.length === b.length
    && a.every((item, idx) => item.id === b[idx].id && item.purpose === b[idx].purpose && item.text === b[idx].text);
}
