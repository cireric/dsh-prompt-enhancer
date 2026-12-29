import assert from 'node:assert/strict';

// One review surface per call. Rows: [baseline, candidate, human preference].
export function tally(ids, rows) {
  const N = ids.length;
  assert.equal(new Set(ids).size, N);
  const counts = { W: 0, L: 0, T: 0, F: 0, U: 0 };
  const unknown = {};
  for (const id of ids) {
    const [old, next, preference] = rows[id] ?? [];
    const reason = [old, next].map(s => s ?? 'not-run').find(s => !['valid', 'failed', 'veto'].includes(s));
    if (reason) unknown[id] = reason;
    else if (old !== 'valid') counts[next === 'valid' ? 'W' : 'F']++;
    else if (next !== 'valid') counts.L++;
    else if (['W', 'L', 'T'].includes(preference)) counts[preference]++;
    else unknown[id] = 'insufficient';
  }
  counts.U = Object.keys(unknown).length;
  const { W, L } = counts;
  const D = W + L;
  const ratio = (n, d) => d ? n / d : '不可判定';
  return { N, ...counts, D, improvement: ratio(W, N), regression: ratio(L, N), net: ratio(W - L, N), preference: ratio(W, D), unknown };
}
