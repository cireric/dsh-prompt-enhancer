/** Pure resource budgets shared by the draft contract and source normalization. */
export const DRAFT_LIMITS = {
  executor: 1000, references: 4000, fragment: 4000, answer: 2000,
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

export function draftWindowFit(windowTokens: number | undefined, inputTokens: number | undefined, outputTokens: number) {
  if (!windowTokens || inputTokens === undefined) return "unknown";
  return inputTokens + outputTokens <= windowTokens ? "fits" : "input-limit";
}

const retryDraft = { status: 503, recovery: "retry" } as const;
export const DRAFT_FAILURES = {
  "invalid-input": { status: 400, recovery: "edit" },
  "input-limit": { status: 400, recovery: "reduce" },
  "not-configured": { status: 503, recovery: "configure" },
  "no-llm": { status: 503, recovery: "check-target" },
  route: { status: 503, recovery: "check-target" },
  "target-stale": { status: 409, recovery: "reauthorize" },
  "version-incompatible": { status: 409, recovery: "upgrade" },
  cancelled: { status: null, recovery: "resume" },
  "schema-mismatch": retryDraft, timeout: retryDraft, "empty-output": retryDraft, parse: retryDraft, unknown: retryDraft,
} as const;
export type DraftFailureCode = keyof typeof DRAFT_FAILURES;
