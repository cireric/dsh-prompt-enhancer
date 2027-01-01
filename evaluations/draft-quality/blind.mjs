// Blind A/B review packet generator and unblinding scorer (E3 / E4).
// Keeps the sealed key strictly separate from the three review surfaces.
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cases } from './cases.mjs';
import { tally } from './score.mjs';

export const SURFACES = ['interaction', 'body', 'downstream'];

function pickSwap(seed, surface, caseId) {
  const digest = createHash('sha256').update(`${seed}:${surface}:${caseId}`).digest();
  return (digest[0] & 1) === 1;
}

function caseById(id) {
  const card = cases.find(c => c.id === id);
  assert.ok(card, `Unknown caseId: ${id}`);
  return card;
}

function assign(baseline, candidate, swap) {
  return swap
    ? { A: candidate, B: baseline, map: { A: 'candidate', B: 'baseline' } }
    : { A: baseline, B: candidate, map: { A: 'baseline', B: 'candidate' } };
}

/**
 * Build isolated interaction, body, and downstream blind packets plus a sealed key.
 * Default picks the primary shared track (`clarify-flow` when present, else `same-info-direct`).
 */
export function buildBlindPackets(pairedResult, { seed = randomBytes(16).toString('hex'), track } = {}) {
  const sourceTrack = track ?? (pairedResult.tracks['clarify-flow'] ? 'clarify-flow' : 'same-info-direct');
  const rows = (pairedResult.tracks[sourceTrack] ?? []).filter(r => r.baseline && r.candidate);
  const packets = { interaction: [], body: [], downstream: [] };
  const key = { seed, track: sourceTrack, assignments: { interaction: {}, body: {}, downstream: {} } };

  for (const row of rows) {
    const card = caseById(row.caseId);
    const { baseline, candidate } = row;

    // 1) interaction: ONLY initial input, known conditions, Q&A/skip/stop trace, decisions/answerPolicy.
    //    NO final body, NO variant/version labels, NO latency.
    {
      const swap = pickSwap(seed, 'interaction', row.caseId);
      const ab = assign(baseline.interactionTrace, candidate.interactionTrace, swap);
      key.assignments.interaction[row.caseId] = ab.map;
      packets.interaction.push({
        caseId: row.caseId,
        surface: 'interaction',
        initialInput: baseline.initialInput,
        decisions: card.decisions,
        answerPolicy: card.answerPolicy,
        A: ab.A,
        B: ab.B,
      });
    }

    // 2) body: ONLY task fact card and two bodies.
    //    NO Q&A trace, NO brief/sidebar, NO variant/version labels, NO latency.
    {
      const swap = pickSwap(seed, 'body', row.caseId);
      const ab = assign(baseline.body, candidate.body, swap);
      key.assignments.body[row.caseId] = ab.map;
      packets.body.push({
        caseId: row.caseId,
        surface: 'body',
        factCard: {
          idea: card.idea,
          executor: card.executor,
          ...(card.chat ? { chat: card.chat } : {}),
          must: card.must,
          forbidden: card.forbidden,
          directions: card.directions,
        },
        A: ab.A,
        B: ab.B,
      });
    }

    // 3) downstream: ONLY the two bodies, identical material (if any), and downstream criteria.
    //    NO Q&A trace, NO brief/sidebar, NO variant/version labels, NO latency.
    {
      const swap = pickSwap(seed, 'downstream', row.caseId);
      const ab = assign(baseline.body, candidate.body, swap);
      key.assignments.downstream[row.caseId] = ab.map;
      packets.downstream.push({
        caseId: row.caseId,
        surface: 'downstream',
        ...(card.material ? { material: card.material } : {}),
        downstream: card.downstream,
        A: ab.A,
        B: ab.B,
      });
    }
  }

  return { packets, key };
}

/**
 * Build a blind ratings template aligned with the three review surfaces.
 * Pass `pairedResult` and `key` to pre-fill `statusA`/`statusB` outcomes blindly
 * without exposing `variant`, `seed`, `latency`, or cross-surface content.
 */
export function buildRatingsTemplate(packets, pairedResult, key) {
  const trackRows = new Map();
  if (pairedResult && key?.track) {
    for (const row of pairedResult.tracks?.[key.track] ?? []) {
      trackRows.set(row.caseId, row);
    }
  }
  const statusesFor = (surface, caseId) => {
    const row = trackRows.get(caseId);
    const map = key?.assignments?.[surface]?.[caseId];
    if (!row || !map) return { statusA: null, statusB: null };
    return {
      statusA: row[map.A]?.outcome ?? 'not-run',
      statusB: row[map.B]?.outcome ?? 'not-run',
    };
  };
  const emptyMetrics = () => ({
    expectedDecisions: null,
    missedDecisions: null,
    askedQuestions: null,
    unnecessaryQuestions: null,
    extraInteractionOnClear: null,
    skippedTurns: null,
    answerableTurns: null,
    checkpointCompliant: null,
  });

  const template = {
    schema: 'draft-quality-ratings-v1',
    interaction: {},
    body: {},
    downstream: {},
  };

  for (const item of packets.interaction ?? []) {
    const { statusA, statusB } = statusesFor('interaction', item.caseId);
    template.interaction[item.caseId] = {
      statusA,
      statusB,
      preference: null,
      notes: '',
      metricsA: emptyMetrics(),
      metricsB: emptyMetrics(),
    };
  }
  for (const surface of ['body', 'downstream']) {
    for (const item of packets[surface] ?? []) {
      const { statusA, statusB } = statusesFor(surface, item.caseId);
      template[surface][item.caseId] = {
        statusA,
        statusB,
        preference: null,
        vetoA: [],
        vetoB: [],
        notes: '',
      };
    }
  }
  return template;
}

function buildScoreRows(surface, key, ratingsBySurface) {
  const mapByCase = key.assignments[surface] ?? {};
  const ids = Object.keys(mapByCase);
  const ratings = ratingsBySurface[surface] ?? {};
  const rows = {};
  for (const id of ids) {
    const rating = ratings[id];
    if (!rating) continue;
    const map = mapByCase[id];
    const baseKey = map.A === 'baseline' ? 'A' : 'B';
    const candKey = map.A === 'candidate' ? 'A' : 'B';
    const effectiveStatus = (sideKey) => {
      const raw = rating[`status${sideKey}`];
      const vetoes = rating[`veto${sideKey}`];
      if (raw === 'valid' && Array.isArray(vetoes) && vetoes.length > 0) return 'veto';
      return raw;
    };
    const baseStatus = effectiveStatus(baseKey);
    const candStatus = effectiveStatus(candKey);
    let pref;
    if (rating.preference === 'T') pref = 'T';
    else if (rating.preference === 'A') pref = map.A === 'candidate' ? 'W' : 'L';
    else if (rating.preference === 'B') pref = map.B === 'candidate' ? 'W' : 'L';
    rows[id] = [baseStatus, candStatus, pref];
  }
  return { ids, rows };
}

/** Unblind human ratings per surface and score via score.mjs#tally. */
export function unblindAndScore(key, ratingsBySurface = {}) {
  const results = {};
  for (const surface of SURFACES) {
    const { ids, rows } = buildScoreRows(surface, key, ratingsBySurface);
    results[surface] = tally(ids, rows);
  }
  return results;
}

function breakdownBy(ids, rows, keyFn) {
  const buckets = new Map();
  for (const id of ids) {
    const bucket = keyFn(caseById(id));
    if (!buckets.has(bucket)) buckets.set(bucket, []);
    buckets.get(bucket).push(id);
  }
  const out = {};
  for (const [bucket, bucketIds] of buckets.entries()) {
    out[bucket] = tally(bucketIds, rows);
  }
  return out;
}

function aggregateInteractionMetrics(ids, mapByCase, ratings) {
  const fields = [
    'expectedDecisions',
    'missedDecisions',
    'askedQuestions',
    'unnecessaryQuestions',
    'extraInteractionOnClear',
    'skippedTurns',
    'answerableTurns',
    'checkpointCompliant',
  ];
  const initSide = () => Object.fromEntries(fields.map(f => [f, { sum: 0, count: 0 }]));
  const acc = { baseline: initSide(), candidate: initSide() };

  for (const id of ids) {
    const rating = ratings[id];
    const map = mapByCase[id];
    if (!rating || !map) continue;
    for (const sideKey of ['A', 'B']) {
      const variant = map[sideKey];
      const metrics = rating[`metrics${sideKey}`];
      if (!metrics || typeof metrics !== 'object') continue;
      for (const field of fields) {
        const val = metrics[field];
        if (field === 'checkpointCompliant' && typeof val === 'boolean') {
          acc[variant][field].sum += val ? 1 : 0;
          acc[variant][field].count += 1;
        } else if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
          acc[variant][field].sum += val;
          acc[variant][field].count += 1;
        }
      }
    }
  }

  const finalize = (side) => {
    const out = {};
    for (const field of fields) {
      out[field] = side[field].count > 0 ? side[field].sum : 'unknown';
    }
    return out;
  };
  return {
    baseline: finalize(acc.baseline),
    candidate: finalize(acc.candidate),
    reportedCounts: {
      baseline: Object.fromEntries(fields.map(f => [f, acc.baseline[f].count])),
      candidate: Object.fromEntries(fields.map(f => [f, acc.candidate[f].count])),
    },
    totalCases: ids.length,
  };
}

function sumStrict(values) {
  if (values.length === 0) return 'unknown';
  let total = 0;
  for (const v of values) {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return 'unknown';
    total += v;
  }
  return total;
}

function summarizeCostAndLatency(pairedResult, track) {
  const rows = pairedResult?.tracks?.[track] ?? [];
  const out = {};
  for (const variant of ['baseline', 'candidate']) {
    const items = rows.map(r => r[variant]).filter(Boolean);
    const outcomes = {};
    for (const item of items) {
      const key = item.outcome ?? 'not-run';
      outcomes[key] = (outcomes[key] ?? 0) + 1;
    }
    out[variant] = {
      cases: items.length,
      attempts: sumStrict(items.map(i => i.attempts)),
      submittedTurns: sumStrict(items.map(i => i.submittedTurns)),
      modelMs: sumStrict(items.map(i => i.latency?.modelMs)),
      userMs: sumStrict(items.map(i => i.latency?.userMs)),
      inputTokens: sumStrict(items.map(i => i.usage?.inputTokens)),
      outputTokens: sumStrict(items.map(i => i.usage?.outputTokens)),
      cost: sumStrict(items.map(i => i.usage?.cost)),
      outcomes,
    };
  }
  return out;
}

function evaluatePreferenceSufficiency(D, minEffectivePreferences) {
  if (!Number.isInteger(minEffectivePreferences) || minEffectivePreferences < 1) {
    return {
      preferenceSufficient: 'unconfirmed',
      preferenceNote: '未设定最低有效偏好数，仅作描述',
    };
  }
  if (D < minEffectivePreferences) {
    return {
      preferenceSufficient: false,
      preferenceNote: `有效偏好数不足（${D} < ${minEffectivePreferences}），仅作描述，不能单凭胜率判通过`,
    };
  }
  return {
    preferenceSufficient: true,
    preferenceNote: `已达最低有效偏好数（${D} >= ${minEffectivePreferences}）`,
  };
}

/** Build a full E4 unblinded report with breakdowns, vetoes, interaction metrics, and strict unknown handling. */
export function buildE4Report({ key, ratingsBySurface = {}, pairedResult, minEffectivePreferences = null }) {
  const surfaces = {};
  let anyComparable = false;

  for (const surface of SURFACES) {
    const mapByCase = key.assignments[surface] ?? {};
    const { ids, rows } = buildScoreRows(surface, key, ratingsBySurface);
    const ratings = ratingsBySurface[surface] ?? {};
    const summary = tally(ids, rows);
    if (summary.U < summary.N) anyComparable = true;

    const unknownReasons = {};
    for (const reason of Object.values(summary.unknown)) {
      unknownReasons[reason] = (unknownReasons[reason] ?? 0) + 1;
    }

    const vetoCounts = { baseline: 0, candidate: 0 };
    for (const id of ids) {
      const rating = ratings[id];
      const map = mapByCase[id];
      if (!rating || !map) continue;
      for (const sideKey of ['A', 'B']) {
        const variant = map[sideKey];
        const status = rating[`status${sideKey}`];
        const vetoes = rating[`veto${sideKey}`];
        if (status === 'veto' || (Array.isArray(vetoes) && vetoes.length > 0)) {
          vetoCounts[variant] += 1;
        }
      }
    }

    const { preferenceSufficient, preferenceNote } = evaluatePreferenceSufficiency(summary.D, minEffectivePreferences);
    surfaces[surface] = {
      summary,
      preferenceSufficient,
      preferenceNote,
      vetoCounts,
      unknownReasons,
      byGroup: breakdownBy(ids, rows, c => c.group),
      byLevel: breakdownBy(ids, rows, c => c.level),
      bySplit: breakdownBy(ids, rows, c => (c.holdout ? 'holdout' : 'dev')),
      byMode: breakdownBy(ids, rows, c => c.mode),
      ...(surface === 'interaction'
        ? { interactionMetrics: aggregateInteractionMetrics(ids, mapByCase, ratings) }
        : {}),
    };
  }

  let qualityAndDownstream;
  if (pairedResult?.realModel === false) {
    qualityAndDownstream = '未验证（合成离线演练）';
  } else if (pairedResult?.realModel !== true || !anyComparable) {
    qualityAndDownstream = '未验证';
  } else {
    qualityAndDownstream = '已采集（见分面统计与限制）';
  }

  const candidateOnlyRows = pairedResult?.tracks?.['candidate-only'];
  const candidateOnly = Array.isArray(candidateOnlyRows)
    ? {
        note: '新版专属多轮场景单报达标数，不并入配对胜率。',
        total: candidateOnlyRows.length,
        outcomes: candidateOnlyRows.reduce((acc, r) => {
          const outcome = r.candidate?.outcome ?? 'not-run';
          acc[outcome] = (acc[outcome] ?? 0) + 1;
          return acc;
        }, {}),
      }
    : undefined;

  return {
    schema: 'draft-quality-e4-report-v1',
    track: key.track,
    realModel: pairedResult?.realModel ?? 'unknown',
    minEffectivePreferences: Number.isInteger(minEffectivePreferences) && minEffectivePreferences >= 1
      ? minEffectivePreferences
      : null,
    status: {
      qualityAndDownstream,
    },
    surfaces,
    ...(pairedResult ? { costAndLatency: summarizeCostAndLatency(pairedResult, key.track) } : {}),
    ...(candidateOnly ? { candidateOnly } : {}),
  };
}

export function parseCli(argv) {
  const opts = { unblind: false };
  const requireValue = (flag, index) => {
    const val = argv[index];
    if (val === undefined || val === '' || val.startsWith('--')) {
      throw new Error(`Missing value for ${flag}`);
    }
    return val;
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--unblind') opts.unblind = true;
    else if (arg === '--in') opts.inFile = requireValue(arg, ++i);
    else if (arg === '--out-dir') opts.outDir = requireValue(arg, ++i);
    else if (arg === '--seed') opts.seed = requireValue(arg, ++i);
    else if (arg === '--track') {
      const val = requireValue(arg, ++i);
      if (val !== 'same-info-direct' && val !== 'clarify-flow') {
        throw new Error(`Invalid --track: ${val} (expected same-info-direct or clarify-flow)`);
      }
      opts.track = val;
    }
    else if (arg === '--key') opts.keyFile = requireValue(arg, ++i);
    else if (arg === '--ratings') opts.ratingsFile = requireValue(arg, ++i);
    else if (arg === '--paired') opts.pairedFile = requireValue(arg, ++i);
    else if (arg === '--out') opts.outFile = requireValue(arg, ++i);
    else if (arg === '--min-d') {
      const n = Number(requireValue(arg, ++i));
      if (!Number.isInteger(n) || n < 1) throw new Error(`Invalid --min-d: ${argv[i]}`);
      opts.minEffectivePreferences = n;
    } else throw new Error(`Unknown flag: ${arg}`);
  }
  return opts;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    const opts = parseCli(process.argv.slice(2));
    if (opts.unblind) {
      if (!opts.keyFile || !opts.ratingsFile) {
        console.error('Usage: node evaluations/draft-quality/blind.mjs --unblind --key <sealed-key.json> --ratings <ratings.json> [--paired <paired.json>] [--min-d <n>] [--out <report.json>]');
        process.exitCode = 1;
      } else {
        const key = JSON.parse(readFileSync(opts.keyFile, 'utf8'));
        const ratingsBySurface = JSON.parse(readFileSync(opts.ratingsFile, 'utf8'));
        const pairedResult = opts.pairedFile ? JSON.parse(readFileSync(opts.pairedFile, 'utf8')) : undefined;
        const report = buildE4Report({
          key,
          ratingsBySurface,
          pairedResult,
          minEffectivePreferences: opts.minEffectivePreferences ?? null,
        });
        const json = JSON.stringify(report, null, 2) + '\n';
        if (opts.outFile) writeFileSync(opts.outFile, json, 'utf8');
        else process.stdout.write(json);
      }
    } else if (!opts.inFile || !opts.outDir) {
      console.error('Usage: node evaluations/draft-quality/blind.mjs --in <paired.json> --out-dir <dir> [--seed <str>] [--track <name>]');
      process.exitCode = 1;
    } else {
      const paired = JSON.parse(readFileSync(opts.inFile, 'utf8'));
      const { packets, key } = buildBlindPackets(paired, { seed: opts.seed, track: opts.track });
      const ratingsTemplate = buildRatingsTemplate(packets, paired, key);
      mkdirSync(opts.outDir, { recursive: true });
      for (const surface of SURFACES) {
        writeFileSync(join(opts.outDir, `${surface}.json`), JSON.stringify(packets[surface], null, 2) + '\n', 'utf8');
      }
      writeFileSync(join(opts.outDir, 'ratings-template.json'), JSON.stringify(ratingsTemplate, null, 2) + '\n', 'utf8');
      writeFileSync(join(opts.outDir, 'sealed-key.json'), JSON.stringify(key, null, 2) + '\n', 'utf8');
    }
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
}
