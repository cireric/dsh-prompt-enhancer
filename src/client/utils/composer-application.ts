import type { InputActions, InputState } from "@deepseek-ai/dsh-client-ui-conversation/client";
import {
  checkEffectiveHardConstraints,
  type ConstraintViolation,
  type ConstraintWarning,
  type EffectiveConstraintSet,
} from "../../draft-constraints.ts";
import { canRender, type OverlayKind } from "../../overlay-claim.ts";
import type { DraftComposerSnapshot } from "./draft-session.ts";
import { insertPromptDraft, needsInsertionConfirmation, type DraftVersion } from "./insert.ts";
import { needsValues } from "./template.ts";

export type ComposerApplicationSource =
  | { kind: "polish"; original: string }
  | { kind: "template"; original: string; draftComposer?: string }
  | { kind: "draft"; composer: string };

export type DraftReplacement = { kind: "confirm"; current: string; proposed: string };
type DraftApplication = DraftReplacement | { kind: "apply"; text: string };
export type ComposerApplication = DraftApplication | { kind: "blocked" } | { kind: "fill" };

export function requestComposerApplication(
  source: ComposerApplicationSource, current: string, { kind, text }: { kind: "try" | "submit"; text: string },
): ComposerApplication {
  if (kind === "try" && source.kind !== "draft" && needsValues(text)) return { kind: "fill" };

  if (source.kind !== "draft" && (source.kind !== "template" || source.draftComposer === undefined)) {
    return current === source.original ? { kind: "apply", text } : { kind: "blocked" };
  }
  const baseline = source.kind === "draft" ? source.composer : source.draftComposer;
  return current === baseline ? { kind: "apply", text } : { kind: "confirm", current, proposed: text };
}

export function confirmDraftApplication(replacement: DraftReplacement, current: string): DraftApplication {
  return current === replacement.current ? { kind: "apply", text: replacement.proposed } : { ...replacement, current };
}

type CheckActions = Pick<InputActions, "setDraft"> & Partial<Pick<InputActions, "captureInsertion">>;
type CheckApplication = {
  owner: CheckActions;
  visible: boolean;
  liveClaim: OverlayKind;
  baseline: DraftVersion;
  reviewed?: DraftVersion;
  body: string;
};
type CheckResult = { kind: "applied" | "rejected" | "ignored" } | { kind: "confirm"; reviewed: DraftVersion };

export function canUseCheckRevision(body: string): boolean {
  return !!body.trim();
}

export function applyCheckRevision(
  actions: CheckActions,
  { owner, visible, liveClaim, baseline, reviewed, body }: CheckApplication,
  current: DraftVersion & Pick<InputState, "phase">,
): CheckResult {
  if (!visible || !canRender("ai", liveClaim) || actions !== owner) return { kind: "ignored" };
  if (!canUseCheckRevision(body)) return { kind: "rejected" };
  if (needsInsertionConfirmation("overwrite", reviewed ?? baseline, current)) {
    return { kind: "confirm", reviewed: { draft: current.draft, draftRev: current.draftRev } };
  }
  if (current.phase === "adjudicating" || current.phase === "submitting" || current.phase === "sending") {
    return { kind: "rejected" };
  }
  return { kind: insertPromptDraft(actions, current, body, "overwrite") ? "applied" : "rejected" };
}

// ── T4.1 起草安全交付与 02 写入归因判据 ─────────────────────────────────────

const REFERENCE_PLACEHOLDER_RE = /[\uE100-\uE11D\uFFFC]/gu;

export type DraftComposerInputView = Pick<InputState, "draft" | "draftRev" | "phase"> &
  Partial<Pick<InputState, "occurrences" | "claim">>;

export type DraftConfirmReason =
  | "draft-changed"
  | "rev-changed"
  | "entry-remounted"
  | "inline-refs-removed"
  | "approval-stale";

export interface DraftComposerApproval {
  readonly sessionId: string;
  readonly requirementsRevision: number;
  readonly text: string;
  readonly snapshot: DraftComposerSnapshot;
}

export type DraftApplyRejectReason =
  | "empty-body"
  | "no-entry"
  | "chat-mismatch"
  | "unverifiable-version"
  | "rev-mismatch"
  | "locked"
  | "write-threw"
  | "write-rejected";

export interface DraftWriteReceipt {
  readonly attributable: boolean;
  readonly accepted: boolean;
}

export type DraftApplyResult =
  | { readonly kind: "ignored" }
  | { readonly kind: "blocked-constraint"; readonly violations: readonly ConstraintViolation[]; readonly warnings: readonly ConstraintWarning[] }
  | { readonly kind: "confirm"; readonly reasons: readonly DraftConfirmReason[]; readonly approval: DraftComposerApproval; readonly warnings: readonly ConstraintWarning[] }
  | { readonly kind: "rejected"; readonly reason: DraftApplyRejectReason }
  | { readonly kind: "unconfirmed"; readonly before: DraftComposerSnapshot; readonly text: string; readonly warnings: readonly ConstraintWarning[] }
  | { readonly kind: "applied"; readonly before: DraftComposerSnapshot; readonly text: string; readonly warnings: readonly ConstraintWarning[] };

function isLockedPhase(phase: InputState["phase"]): boolean {
  return phase === "adjudicating" || phase === "submitting" || phase === "sending";
}

function normalizeDraftText(text: string): string {
  return text.replace(REFERENCE_PLACEHOLDER_RE, "").replace(/\r\n?/gu, "\n");
}

export function snapshotComposerInput(
  chatId: string,
  entryGeneration: number,
  input: DraftComposerInputView,
): DraftComposerSnapshot {
  return {
    chatId,
    entryGeneration,
    draft: input.draft,
    draftRev: input.draftRev,
    occurrencesCount: input.occurrences?.length ?? 0,
    hasClaim: input.claim !== undefined,
  };
}

/**
 * 02 写入结果判据：rc.5 `InputActions.setDraft` 返回 void 且无官方写入回执。
 * 无可归因回执时只返回 `unconfirmed`（保稿不自动清稿）；读回与预期矛盾则判 `rejected`。
 */
export function evaluateDraftWriteReadback(
  before: DraftComposerSnapshot,
  proposedText: string,
  after: Pick<DraftComposerInputView, "draft" | "draftRev" | "occurrences" | "claim">,
  receipt?: DraftWriteReceipt,
): "applied" | "unconfirmed" | "rejected" {
  const expected = normalizeDraftText(proposedText);
  const actual = normalizeDraftText(after.draft);
  if (actual !== expected) return "rejected";
  if ((after.occurrences?.length ?? 0) > 0 || after.claim !== undefined) return "rejected";
  const expectedMutation = expected !== normalizeDraftText(before.draft)
    || before.occurrencesCount > 0
    || before.hasClaim;
  if (expectedMutation && before.draftRev !== undefined && after.draftRev !== undefined && after.draftRev <= before.draftRev) {
    return "rejected";
  }
  if (receipt?.attributable) {
    return receipt.accepted ? "applied" : "rejected";
  }
  return "unconfirmed";
}

export interface ApplyDraftToComposerParams {
  readonly actions: Pick<InputActions, "setDraft"> & Partial<Pick<InputActions, "captureInsertion">>;
  readonly visible: boolean;
  readonly chatId: string;
  readonly currentChatId?: string;
  readonly entryGeneration: number;
  readonly sessionId: string;
  readonly requirementsRevision: number;
  readonly baseline: DraftComposerSnapshot | undefined;
  readonly approval?: DraftComposerApproval;
  readonly current: DraftComposerInputView | undefined;
  readonly text: string;
  readonly constraints: EffectiveConstraintSet;
  readonly readAfter?: () => DraftComposerInputView | undefined;
  readonly receipt?: DraftWriteReceipt;
}

export function applyDraftToComposer(params: ApplyDraftToComposerParams): DraftApplyResult {
  const {
    actions, visible, chatId, currentChatId, entryGeneration, sessionId,
    requirementsRevision, baseline, approval, current, text, constraints, readAfter, receipt,
  } = params;

  if (!visible) return { kind: "ignored" };
  if (!text.trim()) return { kind: "rejected", reason: "empty-body" };

  // T4.1 #2: 实际待写文本（含手改/模板建议/变量填入）先过有效硬限制。
  const checked = checkEffectiveHardConstraints(text, constraints);
  if (!checked.ok) {
    return { kind: "blocked-constraint", violations: checked.violations, warnings: checked.warnings };
  }

  if (!current) return { kind: "rejected", reason: "no-entry" };
  if (currentChatId !== undefined && currentChatId !== chatId) {
    return { kind: "rejected", reason: "chat-mismatch" };
  }
  if (isLockedPhase(current.phase)) return { kind: "rejected", reason: "locked" };

  // 版本不可验证时不盲写。
  if (current.draftRev === undefined || typeof actions.captureInsertion !== "function") {
    return { kind: "rejected", reason: "unverifiable-version" };
  }
  const captured = actions.captureInsertion();
  if (!captured || captured.draftRev !== current.draftRev) {
    return { kind: "rejected", reason: "rev-mismatch" };
  }

  const currentSnap = snapshotComposerInput(chatId, entryGeneration, current);
  const reasons: DraftConfirmReason[] = [];
  const pushReason = (reason: DraftConfirmReason): void => {
    if (!reasons.includes(reason)) reasons.push(reason);
  };

  if (!approval) {
    if (!baseline) {
      pushReason("approval-stale");
    } else {
      if (baseline.chatId !== chatId || baseline.entryGeneration !== entryGeneration) {
        pushReason("entry-remounted");
      }
      if (baseline.draft !== currentSnap.draft) pushReason("draft-changed");
      if (baseline.draftRev !== currentSnap.draftRev) pushReason("rev-changed");
    }
    if (currentSnap.occurrencesCount > 0 || currentSnap.hasClaim) {
      pushReason("inline-refs-removed");
    }
  } else {
    if (
      approval.sessionId !== sessionId
      || approval.requirementsRevision !== requirementsRevision
      || approval.text !== text
      || approval.snapshot.chatId !== chatId
    ) {
      pushReason("approval-stale");
    }
    if (approval.snapshot.entryGeneration !== entryGeneration) pushReason("entry-remounted");
    if (approval.snapshot.draft !== currentSnap.draft) pushReason("draft-changed");
    if (approval.snapshot.draftRev !== currentSnap.draftRev) pushReason("rev-changed");
    if (
      approval.snapshot.occurrencesCount !== currentSnap.occurrencesCount
      || approval.snapshot.hasClaim !== currentSnap.hasClaim
    ) {
      pushReason("inline-refs-removed");
    }
  }

  if (reasons.length > 0) {
    return {
      kind: "confirm",
      reasons,
      approval: { sessionId, requirementsRevision, text, snapshot: currentSnap },
      warnings: checked.warnings,
    };
  }

  // 单次整体覆盖，绝不重试覆盖、绝不调 submit()。
  try {
    actions.setDraft(text);
  } catch {
    return { kind: "rejected", reason: "write-threw" };
  }

  if (readAfter) {
    const after = readAfter();
    if (!after) return { kind: "unconfirmed", before: currentSnap, text, warnings: checked.warnings };
    const verdict = evaluateDraftWriteReadback(currentSnap, text, after, receipt);
    if (verdict === "rejected") return { kind: "rejected", reason: "write-rejected" };
    return { kind: verdict, before: currentSnap, text, warnings: checked.warnings };
  }

  if (receipt?.attributable) {
    return receipt.accepted
      ? { kind: "applied", before: currentSnap, text, warnings: checked.warnings }
      : { kind: "rejected", reason: "write-rejected" };
  }
  return { kind: "unconfirmed", before: currentSnap, text, warnings: checked.warnings };
}
