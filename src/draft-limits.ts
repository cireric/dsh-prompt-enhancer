import type { DraftTurnRequest, DraftTurnResult } from "./types.ts";

/** Pure resource budgets shared by the draft contract and source normalization. */
export const DRAFT_LIMITS = {
  executor: 1000, references: 4000, fragment: 4000, answer: 2000, feedback: 2000,
  sources: 4, url: 2048, title: 180, snippet: 700,
  evidence: 128, briefBytes: 8192, pageBytes: 20 * 1024 * 1024,
} as const;

export function draftJsonBytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

/** One compact, deduplicated retained snapshot per chat; not a JS heap estimate. */
export function draftPageFits(snapshots: readonly unknown[]): boolean {
  let total = 0;
  for (const snapshot of snapshots) {
    total += draftJsonBytes(snapshot);
    if (total > DRAFT_LIMITS.pageBytes) return false;
  }
  return true;
}

export function allowedDraftResultKinds(
  action: DraftTurnRequest["action"],
  mode: DraftTurnRequest["mode"],
): readonly DraftTurnResult["kind"][] {
  if (action === "correct" || action === "explore") return mode === "smart" ? ["clarify", "reviewed"] : [];
  if (action === "regenerate") return mode === "direct" ? ["draft"] : [];
  if (mode === "direct") return ["draft"];
  if (action === "answer") return ["draft", "clarify", "reviewed"];
  return ["draft", "clarify"];
}

export function isDraftResultKindAllowed(
  action: DraftTurnRequest["action"],
  mode: DraftTurnRequest["mode"],
  kind: DraftTurnResult["kind"],
): boolean {
  return allowedDraftResultKinds(action, mode).includes(kind);
}

export const DRAFT_FAILURE_STATUS = {
  "invalid-input": 400,
  "input-limit": 400,
  "not-configured": 503,
  "no-llm": 503,
  route: 503,
  "target-stale": 409,
  "version-incompatible": 409,
  cancelled: null,
  "schema-mismatch": 503,
  timeout: 503,
  "empty-output": 503,
  parse: 503,
  unknown: 503,
} as const;
export type DraftFailureCode = keyof typeof DRAFT_FAILURE_STATUS;
