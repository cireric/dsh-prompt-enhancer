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

/** Unblind human ratings per surface and score via score.mjs#tally. */
export function unblindAndScore(key, ratingsBySurface = {}) {
  const results = {};
  for (const surface of SURFACES) {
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
      const baseStatus = rating[`status${baseKey}`];
      const candStatus = rating[`status${candKey}`];
      let pref;
      if (rating.preference === 'T') pref = 'T';
      else if (rating.preference === 'A') pref = map.A === 'candidate' ? 'W' : 'L';
      else if (rating.preference === 'B') pref = map.B === 'candidate' ? 'W' : 'L';
      rows[id] = [baseStatus, candStatus, pref];
    }
    results[surface] = tally(ids, rows);
  }
  return results;
}

function parseCli(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--in') opts.inFile = argv[++i];
    else if (arg === '--out-dir') opts.outDir = argv[++i];
    else if (arg === '--seed') opts.seed = argv[++i];
    else if (arg === '--track') opts.track = argv[++i];
    else throw new Error(`Unknown flag: ${arg}`);
  }
  return opts;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const opts = parseCli(process.argv.slice(2));
  if (!opts.inFile || !opts.outDir) {
    console.error('Usage: node evaluations/draft-quality/blind.mjs --in <paired.json> --out-dir <dir> [--seed <str>] [--track <name>]');
    process.exitCode = 1;
  } else {
    const paired = JSON.parse(readFileSync(opts.inFile, 'utf8'));
    const { packets, key } = buildBlindPackets(paired, { seed: opts.seed, track: opts.track });
    mkdirSync(opts.outDir, { recursive: true });
    for (const surface of SURFACES) {
      writeFileSync(join(opts.outDir, `${surface}.json`), JSON.stringify(packets[surface], null, 2) + '\n', 'utf8');
    }
    writeFileSync(join(opts.outDir, 'sealed-key.json'), JSON.stringify(key, null, 2) + '\n', 'utf8');
  }
}
