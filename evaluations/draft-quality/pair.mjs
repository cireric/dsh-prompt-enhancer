// Paired baseline vs candidate evaluation runner for Ticket 12.
// Default mode is strictly offline (--dry-run) using scripted synthetic replies.
// Real model runs require an explicit user-supplied --adapter plus all authorization flags.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cases } from './cases.mjs';

export const BASELINE_COMMIT = '860d7602e5045af6fcbb78f10c92ddb664213fae';
export const TRACKS = ['same-info-direct', 'clarify-flow', 'candidate-only'];

/** Fail closed before loading any adapter or creating runtime state. */
export function validateRealRunArgs(opts) {
  if (!opts.adapter) return { ok: true, mode: 'offline' };
  const missing = [];
  if (opts.confirmSend !== true) missing.push('--confirm-send');
  if (!opts.receiver || !/^[^/\s]+\/[^/\s]+$/.test(opts.receiver)) missing.push('--receiver <provider/model>');
  if (!Number.isInteger(opts.maxAttempts) || opts.maxAttempts < 1) missing.push('--max-attempts <n>');
  if (!opts.budgetLimit || !String(opts.budgetLimit).trim()) missing.push('--budget-limit <text>');
  if (missing.length > 0) {
    return {
      ok: false,
      reason: `Refusing real adapter execution; missing required authorization flags: ${missing.join(', ')}`,
    };
  }
  return { ok: true, mode: 'real' };
}

/** Pick only the public starting fields allowed to enter the model prompt. */
export function initialInputFor(card) {
  return {
    idea: card.idea,
    executor: card.executor,
    ...(card.chat ? { chat: card.chat } : {}),
  };
}

export function selectTrackCases(track = 'all', limit) {
  const chosen = track === 'all' ? TRACKS : [track];
  for (const t of chosen) assert.ok(TRACKS.includes(t), `Unknown track: ${t}`);
  const out = {};
  for (const t of chosen) {
    let rows;
    if (t === 'same-info-direct') rows = cases.filter(c => c.group !== '多轮变更');
    else if (t === 'clarify-flow') rows = cases.filter(c => c.group !== '多轮变更' && c.mode === 'smart');
    else rows = cases.filter(c => c.group === '多轮变更');
    out[t] = limit === undefined ? rows : rows.slice(0, limit);
  }
  return out;
}

function unknownUsage() {
  return { inputTokens: 'unknown', outputTokens: 'unknown', cost: 'unknown' };
}

function loadBaseline(root) {
  const archive = execFileSync('git', ['archive', BASELINE_COMMIT, 'src', 'package.json'], { maxBuffer: 8 << 20 });
  execFileSync('tar', ['-xf', '-', '-C', root], { input: archive });
  const modules = resolve(process.env.DRAFT_MODULES ?? 'node_modules');
  const manifest = join(modules, '@deepseek-ai/dsh-llm/package.json');
  const { version } = JSON.parse(readFileSync(manifest, 'utf8'));
  assert.equal(version, '0.3.0-rc.5', `Unexpected dsh-llm ${version}`);
  symlinkSync(modules, join(root, 'node_modules'), 'junction');
  const load = p => import(pathToFileURL(join(root, 'src', p)));
  return Promise.all([
    load('host/ai.ts'),
    load('host/draft.ts'),
    load('client/utils/draft-session.ts'),
  ]);
}

function makeFakeStream(replyQueue, calls) {
  return async function* (options) {
    const userText = options.messages.map(m => m.content.map(c => c.text ?? '').join('')).join('\n');
    calls.push({ system: options.system, userText });
    const reply = replyQueue.shift();
    if (!reply) throw new Error('Synthetic reply queue exhausted');
    yield { type: 'text-delta', index: 0, text: JSON.stringify(reply) };
    yield { type: 'finish', reason: { kind: 'stop' } };
  };
}

function syntheticCandidateDraft(card, body) {
  return {
    kind: 'draft',
    brief: { goal: card.idea.slice(0, 24), stage: 'explore', deliverable: '提示词', items: [] },
    body,
    assumptions: [],
  };
}

function syntheticClarifyQuestion(card, index) {
  return {
    type: 'text',
    question: `[SYNTH-${card.id}-Q${index}] 请补充关键约束？`,
    impact: '影响交付范围',
  };
}

async function runBaselineCase(mods, card, track) {
  const [ai, { readDraftRequest }, ds] = mods;
  const settings = { aiProvider: 'fake', aiModel: 'shared' };
  const input = initialInputFor(card);
  const queue = [];
  const calls = [];
  const trace = [];
  const release = ai.registerLlm({
    listProviders: () => [{ id: 'fake' }],
    listModels: async () => [{ id: 'shared' }],
    resolveModelInfo: async () => ({ reasoning: { efforts: [{ id: 'off' }] } }),
    stream: makeFakeStream(queue, calls),
  });
  try {
    let session = ds.createDraftSession('');
    session = ds.editDraftSession(session, { type: 'field', field: 'idea', value: input.idea });
    session = ds.editDraftSession(session, { type: 'field', field: 'executor', value: input.executor });
    if (input.chat) {
      session = ds.editDraftSession(session, { type: 'field', field: 'references', value: input.chat });
    }
    let submittedTurns = 0;
    const send = async (raw, signal) => {
      const parsed = readDraftRequest(raw);
      assert.ok(parsed, 'baseline readDraftRequest failed');
      const outcome = await ai.draftPromptCore(parsed, settings, undefined, signal);
      if (!outcome.ok) throw new Error(outcome.code);
      return outcome.value;
    };
    const startMs = Date.now();
    if (track === 'clarify-flow' && card.decisions.length > 0) {
      queue.push({ kind: 'clarify', questions: [{ question: `[SYNTH-${card.id}-Q1] 请补充？`, options: ['选项A', '选项B'] }] });
      const req1 = ds.prepareDraftGeneration(session, 'generate');
      session = await ds.generateDraft(session, req1, new AbortController().signal, send);
      submittedTurns += 1;
      trace.push({ round: 1, action: 'clarify', questions: session.questions.map(q => q.question), answer: '跳过' });
      queue.push({ kind: 'draft', body: `[SYNTH-BASELINE:${card.id}:${track}] ${input.idea}`, assumptions: [] });
      const req2 = ds.prepareDraftGeneration(session, 'skip');
      session = await ds.generateDraft(session, req2, new AbortController().signal, send);
      submittedTurns += 1;
      trace.push({ round: 2, action: 'skip' });
    } else {
      queue.push({ kind: 'draft', body: `[SYNTH-BASELINE:${card.id}:${track}] ${input.idea}`, assumptions: [] });
      const req = ds.prepareDraftGeneration(session, 'generate');
      session = await ds.generateDraft(session, req, new AbortController().signal, send);
      submittedTurns += 1;
      trace.push({ round: 1, action: 'generate' });
    }
    return {
      caseId: card.id,
      group: card.group,
      holdout: card.holdout,
      track,
      variant: 'baseline',
      settings: { provider: settings.aiProvider, model: settings.aiModel, mode: track === 'same-info-direct' ? 'direct' : card.mode },
      initialInput: input,
      submittedTurns,
      attempts: calls.length,
      latency: { modelMs: Date.now() - startMs, userMs: 0 },
      usage: unknownUsage(),
      interactionTrace: trace,
      body: session.body,
      promptsSent: calls,
      outcome: 'valid',
    };
  } finally {
    release();
  }
}

async function runCandidateCase(mods, card, track) {
  const [ai, { readDraftTurn }, ds] = mods;
  const settings = { aiProvider: 'fake', aiModel: 'shared' };
  const input = initialInputFor(card);
  const queue = [];
  const calls = [];
  const trace = [];
  const host = { config: settings };
  const release = ai.registerLlm({
    listProviders: () => [{ id: 'fake' }],
    listModels: async () => [{ id: 'shared' }],
    resolveModelInfo: async () => ({ reasoning: { efforts: [{ id: 'off' }] } }),
    async prepareCall(route, signal, configure) {
      const config = { ...route, ...configure({ temperature: route.temperature }, { reasoning: { efforts: [{ id: 'off' }] } }) };
      return { config, stream: makeFakeStream(queue, calls) };
    },
  }, host, () => 1);
  try {
    const target = host.draft.target();
    let ws = ds.createDraftWorkspace({ instanceId: 'eval', chatId: `${track}-${card.id}`, entryGeneration: 1 }, '', { target });
    ws = ds.editDraftWorkspace(ws, { type: 'idea', value: input.idea });
    ws = ds.editDraftWorkspace(ws, { type: 'executor', value: input.executor });
    if (input.chat) {
      const auth = ds.authorizeChatFragments(ws, {
        scope: ws.scope,
        snapshotId: `eval-${card.id}`,
        target,
        fragments: [{ id: `chat-${card.id}`, role: 'user', text: input.chat }],
      });
      assert.equal(auth.ok, true);
      ws = auth.session;
    }
    const startMs = Date.now();
    let submittedTurns = 0;
    const step = async (intent, reply) => {
      queue.push(reply);
      const prep = ds.prepareDraftTurn(ws, intent);
      assert.equal(prep.ok, true, `prepare failed for ${card.id}/${track}: ${JSON.stringify(prep)}`);
      const parsed = readDraftTurn(prep.request);
      assert.equal(parsed.ok, true, `readDraftTurn failed for ${card.id}/${track}`);
      const outcome = await ai.draftTurnCore(parsed.value, settings, undefined, undefined, host.draft.authorize(target, input.chat ? undefined : 'non-revocable'));
      assert.equal(outcome.ok, true, `draftTurnCore failed for ${card.id}/${track}: ${outcome.ok ? '' : outcome.code}`);
      const committed = ds.commitDraftTurn(prep.session, prep.guard, outcome.value);
      assert.equal(committed.ok, true);
      ws = committed.session;
      submittedTurns += 1;
      return outcome.value;
    };

    if (track === 'same-info-direct') {
      await step({ action: 'start', mode: 'direct' }, syntheticCandidateDraft(card, `[SYNTH-CANDIDATE:${card.id}:${track}] ${input.idea}`));
      trace.push({ round: 1, action: 'start-direct' });
    } else if (track === 'clarify-flow' && card.decisions.length > 0) {
      await step({ action: 'start', mode: 'smart' }, {
        kind: 'clarify',
        brief: { goal: card.idea.slice(0, 24), stage: 'explore', deliverable: '提示词', items: [] },
        questions: [syntheticClarifyQuestion(card, 1)],
      });
      trace.push({ round: 1, action: 'clarify', questions: ws.questions.map(q => q.question), answer: '按当前理解生成' });
      await step({ action: 'answer', mode: 'direct' }, syntheticCandidateDraft(card, `[SYNTH-CANDIDATE:${card.id}:${track}] ${input.idea}`));
      trace.push({ round: 2, action: 'answer-direct' });
    } else if (track === 'candidate-only') {
      await step({ action: 'start', mode: 'smart' }, {
        kind: 'clarify',
        brief: { goal: card.idea.slice(0, 24), stage: 'plan', deliverable: '计划', items: [] },
        questions: [syntheticClarifyQuestion(card, 1)],
      });
      trace.push({ round: 1, action: 'clarify', questions: ws.questions.map(q => q.question) });
      for (let i = 1; i <= 3; i++) {
        ws = ds.editDraftWorkspace(ws, { type: 'answerText', questionId: ws.questions[0].id, text: `[SYNTH-ANS-${i}]` });
        await step({ action: 'answer', mode: 'smart' }, {
          kind: 'clarify',
          brief: { goal: card.idea.slice(0, 24), stage: 'plan', deliverable: '计划', items: [] },
          questions: [syntheticClarifyQuestion(card, i + 1)],
        });
        trace.push({ round: i, action: 'answer-smart', checkpoint: ws.step === 'checkpoint' });
      }
      assert.equal(ws.step, 'checkpoint', `${card.id} should pause at round 3 checkpoint`);
      await step({ action: 'answer', mode: 'direct' }, syntheticCandidateDraft(card, `[SYNTH-CANDIDATE:${card.id}:${track}] ${input.idea}`));
      trace.push({ round: 3, action: 'checkpoint-finishOnly' });
    } else {
      await step({ action: 'start', mode: 'smart' }, syntheticCandidateDraft(card, `[SYNTH-CANDIDATE:${card.id}:${track}] ${input.idea}`));
      trace.push({ round: 1, action: 'start-smart-direct-draft' });
    }

    return {
      caseId: card.id,
      group: card.group,
      holdout: card.holdout,
      track,
      variant: 'candidate',
      settings: { provider: settings.aiProvider, model: settings.aiModel, mode: track === 'same-info-direct' ? 'direct' : card.mode },
      initialInput: input,
      submittedTurns,
      attempts: calls.length,
      latency: { modelMs: Date.now() - startMs, userMs: 0 },
      usage: unknownUsage(),
      interactionTrace: trace,
      body: ws.body,
      promptsSent: calls,
      outcome: 'valid',
    };
  } finally {
    release();
  }
}

export async function runOfflinePairDrill(options = {}) {
  const auth = validateRealRunArgs(options);
  if (!auth.ok) throw new Error(auth.reason);
  if (auth.mode === 'real') {
    throw new Error('Real adapter execution is reserved for manual Ticket 12 runs and is not invoked by offline drill.');
  }

  const prevDev = globalThis.__DEV__;
  const prevHome = process.env.DSH_HOME;
  const baselineRoot = mkdtempSync(join(tmpdir(), 'draft-pair-base-'));
  const candHome = mkdtempSync(join(tmpdir(), 'draft-pair-cand-'));
  globalThis.__DEV__ = false;
  process.env.DSH_HOME = candHome;

  try {
    const baselineMods = await loadBaseline(baselineRoot);
    const candAi = await import('../../src/host/ai.ts');
    const candDraft = await import('../../src/host/draft.ts');
    const candDs = await import('../../src/client/utils/draft-session.ts');
    const { aiResultCache } = await import('../../src/host/ai-cache.ts');
    const candidateMods = [candAi, candDraft, candDs];

    const selected = selectTrackCases(options.track ?? 'all', options.limit);
    const tracks = {};
    for (const [track, rows] of Object.entries(selected)) {
      const pairs = [];
      for (const card of rows) {
        aiResultCache.clear();
        candAi.clearRouteCache();
        baselineMods[0].clearRouteCache();
        const candidate = await runCandidateCase(candidateMods, card, track);
        if (track === 'candidate-only') {
          pairs.push({ caseId: card.id, group: card.group, holdout: card.holdout, candidate });
        } else {
          const baseline = await runBaselineCase(baselineMods, card, track);
          pairs.push({ caseId: card.id, group: card.group, holdout: card.holdout, baseline, candidate });
        }
      }
      tracks[track] = pairs;
    }

    return {
      generatedAt: new Date().toISOString(),
      baselineCommit: BASELINE_COMMIT,
      realModel: false,
      note: 'Synthetic offline drill only. Never treat scripted outputs as model quality evidence.',
      tracks,
    };
  } finally {
    rmSync(baselineRoot, { recursive: true, force: true });
    rmSync(candHome, { recursive: true, force: true });
    globalThis.__DEV__ = prevDev;
    if (prevHome === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = prevHome;
  }
}

export function parseCli(argv) {
  const opts = { dryRun: true, track: 'all', confirmSend: false };
  const requireValue = (flag, index) => {
    const val = argv[index];
    if (val === undefined || val === '' || val.startsWith('--')) {
      throw new Error(`Missing value for ${flag}`);
    }
    return val;
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--confirm-send') opts.confirmSend = true;
    else if (arg === '--track') opts.track = requireValue(arg, ++i);
    else if (arg === '--limit') {
      const n = Number(requireValue(arg, ++i));
      if (!Number.isInteger(n) || n < 0) throw new Error(`Invalid --limit: ${argv[i]}`);
      opts.limit = n;
    } else if (arg === '--out') opts.out = requireValue(arg, ++i);
    else if (arg === '--adapter') opts.adapter = requireValue(arg, ++i);
    else if (arg === '--receiver') opts.receiver = requireValue(arg, ++i);
    else if (arg === '--max-attempts') {
      const n = Number(requireValue(arg, ++i));
      if (!Number.isInteger(n) || n < 1) throw new Error(`Invalid --max-attempts: ${argv[i]}`);
      opts.maxAttempts = n;
    } else if (arg === '--budget-limit') opts.budgetLimit = requireValue(arg, ++i);
    else throw new Error(`Unknown flag: ${arg}`);
  }
  return opts;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    const opts = parseCli(process.argv.slice(2));
    const auth = validateRealRunArgs(opts);
    if (!auth.ok) {
      console.error(auth.reason);
      process.exitCode = 1;
    } else {
      const result = await runOfflinePairDrill(opts);
      const json = JSON.stringify(result, null, 2);
      if (opts.out) writeFileSync(opts.out, json + '\n', 'utf8');
      else console.log(json);
    }
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
}
