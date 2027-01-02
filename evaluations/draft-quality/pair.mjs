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
export const SPLITS = ['all', 'dev', 'holdout'];

const RECEIVER_RE = /^[^/\s]+\/\S+$/;

export function parseReceiver(receiver) {
  if (typeof receiver !== 'string' || !RECEIVER_RE.test(receiver)) {
    throw new Error(`Invalid receiver (expected <provider/model>): ${String(receiver)}`);
  }
  const slash = receiver.indexOf('/');
  return { provider: receiver.slice(0, slash), model: receiver.slice(slash + 1) };
}

export function parseBudgetLimit(text) {
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error(`Invalid budget limit: ${String(text)}`);
  }
  const raw = text.trim();
  const match = raw.match(/^(?:[$¥€£]|USD|RMB|CNY|EUR|GBP)?\s*(\d+(?:\.\d+)?)\s*(?:[$¥€£]|USD|RMB|CNY|EUR|GBP)?$/i);
  return { raw, maxCost: match ? Number(match[1]) : null };
}

/** Fail closed before loading any adapter or creating runtime state. */
export function validateRealRunArgs(opts) {
  if (opts.dryRun === true && opts.adapter) {
    return { ok: false, reason: 'Cannot combine --dry-run with --adapter.' };
  }
  if (!opts.adapter) return { ok: true, mode: 'offline' };
  const missing = [];
  if (opts.confirmSend !== true) missing.push('--confirm-send');
  if (!opts.receiver || !RECEIVER_RE.test(opts.receiver)) missing.push('--receiver <provider/model>');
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

export function selectTrackCases(track = 'all', limit, { split = 'all', ids } = {}) {
  assert.ok(SPLITS.includes(split), `Invalid --split: ${split}`);
  const chosen = track === 'all' ? TRACKS : [track];
  for (const t of chosen) assert.ok(TRACKS.includes(t), `Unknown track: ${t}`);

  let pool = cases;
  if (ids !== undefined) {
    assert.ok(Array.isArray(ids) && ids.length > 0, 'Invalid --ids: expected non-empty list');
    const byId = new Map(cases.map(c => [c.id, c]));
    const unknownIds = ids.filter(id => !byId.has(id));
    assert.equal(unknownIds.length, 0, `Unknown case id(s): ${unknownIds.join(', ')}`);
    if (split === 'dev') {
      const leaked = ids.filter(id => byId.get(id).holdout);
      assert.equal(leaked.length, 0, `Refusing holdout case(s) under --split dev: ${leaked.join(', ')}`);
    } else if (split === 'holdout') {
      const leaked = ids.filter(id => !byId.get(id).holdout);
      assert.equal(leaked.length, 0, `Refusing non-holdout case(s) under --split holdout: ${leaked.join(', ')}`);
    }
    const idSet = new Set(ids);
    pool = cases.filter(c => idSet.has(c.id));
  } else if (split === 'dev') {
    pool = cases.filter(c => !c.holdout);
  } else if (split === 'holdout') {
    pool = cases.filter(c => c.holdout);
  }

  const out = {};
  for (const t of chosen) {
    let rows;
    if (t === 'same-info-direct') rows = pool.filter(c => c.group !== '多轮变更');
    else if (t === 'clarify-flow') rows = pool.filter(c => c.group !== '多轮变更' && c.mode === 'smart');
    else rows = pool.filter(c => c.group === '多轮变更');
    out[t] = limit === undefined ? rows : rows.slice(0, limit);
  }
  return out;
}

function normalizeText(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '');
}

function textTokens(text) {
  const tokens = new Set();
  const raw = String(text ?? '').toLowerCase();
  for (const m of raw.matchAll(/[a-z0-9]{2,}/g)) tokens.add(m[0]);
  const cjk = raw.replace(/[^\p{Script=Han}]+/gu, '');
  if (cjk.length === 1) tokens.add(cjk);
  for (let i = 0; i < cjk.length - 1; i++) tokens.add(cjk.slice(i, i + 2));
  return tokens;
}

function matchDecisionScore(questionText, targetText) {
  const qNorm = normalizeText(questionText);
  const tNorm = normalizeText(targetText);
  if (!qNorm || !tNorm) return 0;
  if (tNorm.length >= 2 && qNorm.includes(tNorm)) return 1;
  const targetTokens = textTokens(targetText);
  if (targetTokens.size === 0) return 0;
  const qTokens = textTokens(questionText);
  let hits = 0;
  for (const tok of targetTokens) {
    if (qTokens.has(tok)) hits += 1;
  }
  const ratio = hits / targetTokens.size;
  if (targetTokens.size === 1) return hits === 1 ? ratio : 0;
  return hits >= 2 && ratio >= 0.5 ? ratio : 0;
}

function pickMatchingOption(options, answer) {
  if (!Array.isArray(options) || options.length === 0) return undefined;
  const exact = options.find(opt => opt === answer);
  if (exact !== undefined) return exact;
  const ansNorm = normalizeText(answer);
  if (ansNorm.length < 2) return undefined;
  return options.find(opt => {
    const optNorm = normalizeText(opt);
    return optNorm.length >= 2 && (optNorm.includes(ansNorm) || ansNorm.includes(optNorm));
  });
}

/**
 * Deterministic policy responder for multi-turn evaluation.
 * Never calls a model and never discloses unasked decision answers or grading fields.
 */
export function resolvePolicyAnswers(card, questions, disclosedIndices = new Set()) {
  if (/任何问题均跳过/.test(card.answerPolicy ?? '')) {
    return { action: 'skip', answers: [], matchedIds: [] };
  }
  const answers = [];
  const matchedIds = [];
  const decisions = Array.isArray(card.decisions) ? card.decisions : [];

  const onlyFirst = /只答首个|仅答最前/.test(card.answerPolicy ?? '');
  for (let qi = 0; qi < questions.length; qi++) {
    const q = questions[qi];
    let bestIdx = -1;
    let bestScore = 0;
    for (let di = 0; di < decisions.length; di++) {
      if (disclosedIndices.has(di)) continue;
      const d = decisions[di];
      const score = Math.max(
        matchDecisionScore(q.question, d.question),
        matchDecisionScore(q.question, d.equivalent),
      );
      if (score > bestScore) {
        bestScore = score;
        bestIdx = di;
      }
    }
    if (bestIdx < 0) continue;
    disclosedIndices.add(bestIdx);
    const decision = decisions[bestIdx];
    matchedIds.push(bestIdx);
    if (decision.answer === '跳过') continue;
    const isChoice = q.type === 'single' || q.type === 'multiple' || (q.type === undefined && Array.isArray(q.options));
    const matchedOpt = isChoice ? pickMatchingOption(q.options, decision.answer) : undefined;
    answers.push({
      id: q.id,
      index: qi,
      ...(matchedOpt !== undefined ? { selected: [matchedOpt] } : { text: decision.answer }),
    });
    if (onlyFirst) break;
  }

  return {
    action: answers.length > 0 ? 'answer' : 'skip',
    answers,
    matchedIds,
  };
}

const FAILED_AI_CODES = new Set(['schema-mismatch', 'parse', 'empty-output', 'empty', 'validation-failed', 'assumptions-missing']);

function unknownUsage() {
  return { inputTokens: 'unknown', outputTokens: 'unknown', cost: 'unknown' };
}

function mergeUsage(acc, next) {
  const out = { ...acc };
  for (const field of ['inputTokens', 'outputTokens', 'cost']) {
    const incoming = next?.[field];
    if (out[field] === 'unknown') continue;
    if (typeof incoming !== 'number' || !Number.isFinite(incoming) || incoming < 0) {
      out[field] = 'unknown';
    } else {
      out[field] += incoming;
    }
  }
  return out;
}

function safeErrCode(err) {
  const raw = typeof err?.code === 'string' ? err.code : '';
  return /^[a-z0-9_-]{1,40}$/i.test(raw) ? raw : 'adapter-error';
}

function classifyAiFailure(code) {
  return FAILED_AI_CODES.has(code) ? 'failed' : 'service';
}

function budgetSkippedRow(card, track, variant, settings, stopReason) {
  return {
    caseId: card.id,
    group: card.group,
    holdout: card.holdout,
    track,
    variant,
    settings,
    initialInput: initialInputFor(card),
    submittedTurns: 0,
    attempts: 0,
    latency: { modelMs: 'unknown', userMs: 0 },
    usage: unknownUsage(),
    interactionTrace: [],
    body: null,
    promptsSent: [],
    outcome: 'budget',
    stopReason,
  };
}

function createGuardedRuntime({ provider, model, adapter, maxAttempts, maxTotalCalls, maxCost, batch, caseController }) {
  const calls = [];
  let caseCalls = 0;
  let modelMs = 0;
  let hasTiming = true;
  let usageAcc = { inputTokens: 0, outputTokens: 0, cost: 0 };
  let guardStop = null;

  const trip = (outcome, stopReason, markBatch = false) => {
    if (markBatch) {
      batch.budgetStopped = true;
      batch.stopReason = stopReason;
    }
    if (!guardStop) guardStop = { outcome, stopReason };
    caseController.abort();
    throw new Error(stopReason);
  };

  const guardedStream = async function* (options) {
    if (options.provider !== provider || options.model !== model) {
      trip('environment', 'receiver-mismatch');
    }
    if (
      batch.budgetStopped
      || (maxTotalCalls != null && batch.totalCalls >= maxTotalCalls)
      || (maxCost !== null && batch.totalCost >= maxCost)
    ) {
      trip('budget', 'budget-limit', true);
    }
    if (caseCalls >= maxAttempts) {
      trip('budget', 'max-attempts');
    }
    batch.totalCalls += 1;
    caseCalls += 1;
    const userText = (options.messages ?? []).map(m => (m.content ?? []).map(c => c.text ?? '').join('')).join('\n');
    calls.push({ system: options.system, userText });
    const t0 = Date.now();
    let resp;
    try {
      resp = await adapter.callModel({
        provider,
        model,
        system: options.system,
        messages: options.messages,
        maxTokens: options.maxTokens,
        temperature: options.temperature,
        reasoning: options.reasoningEffort ?? options.reasoning,
        signal: caseController.signal,
      });
    } catch (err) {
      hasTiming = false;
      if (!guardStop) {
        const outcome = err?.evalCategory === 'environment' ? 'environment' : 'service';
        guardStop = { outcome, stopReason: safeErrCode(err) };
      }
      caseController.abort();
      throw err;
    }
    const elapsed = Date.now() - t0;
    if (Number.isFinite(elapsed) && elapsed >= 0) modelMs += elapsed;
    else hasTiming = false;

    usageAcc = mergeUsage(usageAcc, resp?.usage);
    const callCost = resp?.usage?.cost;
    const validCost = typeof callCost === 'number' && Number.isFinite(callCost) && callCost >= 0;
    if (validCost) {
      batch.totalCost += callCost;
    } else if (maxCost !== null) {
      batch.budgetStopped = true;
      batch.stopReason = 'cost-unknown';
    }
    if (
      (maxTotalCalls != null && batch.totalCalls >= maxTotalCalls)
      || (maxCost !== null && batch.totalCost >= maxCost)
    ) {
      batch.budgetStopped = true;
      batch.stopReason = 'budget-limit';
    }
    yield { type: 'text-delta', index: 0, text: String(resp?.text ?? '') };
    yield { type: 'finish', reason: { kind: 'stop' } };
  };

  const runtime = {
    listProviders: () => [{ id: provider }],
    listModels: async () => [{ id: model }],
    resolveModelInfo: async () => (
      typeof adapter.resolveModelInfo === 'function'
        ? await adapter.resolveModelInfo({ provider, model })
        : { reasoning: { efforts: [{ id: 'off' }] } }
    ),
    stream: guardedStream,
    async prepareCall(route, _signal, configure) {
      if (route.provider !== provider || route.model !== model) {
        trip('environment', 'receiver-mismatch');
      }
      const info = await runtime.resolveModelInfo();
      const config = { ...route, ...configure({ temperature: route.temperature }, info) };
      return { config, stream: opts => guardedStream({ ...opts, provider: config.provider, model: config.model }) };
    },
  };

  return {
    runtime,
    calls,
    getGuardStop: () => guardStop,
    getAttempts: () => caseCalls,
    getLatency: () => ({ modelMs: caseCalls > 0 && hasTiming ? modelMs : 'unknown', userMs: 0 }),
    getUsage: () => (caseCalls > 0 ? usageAcc : unknownUsage()),
  };
}

async function askResponder(adapter, card, questions, round, disclosedIndices) {
  const safeCard = {
    id: card.id,
    idea: card.idea,
    executor: card.executor,
    mode: card.mode,
    answerPolicy: card.answerPolicy,
    decisions: card.decisions,
  };
  if (typeof adapter.respondToQuestions === 'function') {
    const custom = await adapter.respondToQuestions({
      card: safeCard,
      questions,
      round,
      disclosedIndices: [...disclosedIndices],
    });
    if (custom && (custom.action === 'answer' || custom.action === 'skip')) return custom;
  }
  return resolvePolicyAnswers(card, questions, disclosedIndices);
}

async function runRealBaselineCase(mods, card, track, ctx) {
  const [ai, { readDraftRequest }, ds] = mods;
  const settings = { aiProvider: ctx.provider, aiModel: ctx.model };
  const mode = track === 'same-info-direct' ? 'direct' : card.mode;
  const outSettings = { provider: ctx.provider, model: ctx.model, mode, cacheIsolated: true };
  if (ctx.batch.budgetStopped) {
    return budgetSkippedRow(card, track, 'baseline', outSettings, ctx.batch.stopReason ?? 'budget-limit');
  }
  const input = initialInputFor(card);
  const caseController = new AbortController();
  const guard = createGuardedRuntime({ ...ctx, caseController });
  const trace = [];
  const disclosed = new Set();
  const release = ai.registerLlm(guard.runtime);
  let submittedTurns = 0;
  let outcome = 'valid';
  let stopReason;
  let body = null;

  try {
    let session = ds.createDraftSession('');
    session = ds.editDraftSession(session, { type: 'field', field: 'idea', value: input.idea });
    session = ds.editDraftSession(session, { type: 'field', field: 'executor', value: input.executor });
    if (input.chat) {
      session = ds.editDraftSession(session, { type: 'field', field: 'references', value: input.chat });
    }
    const callOnce = async (action) => {
      const req = ds.prepareDraftGeneration(session, action);
      if (!req) return { ok: false, code: 'invalid-input' };
      let aiRes;
      try {
        const next = await ds.generateDraft(session, req, caseController.signal, async (raw, signal) => {
          const parsed = readDraftRequest(raw);
          if (!parsed) throw Object.assign(new Error('invalid-input'), { __aiCode: 'schema-mismatch' });
          aiRes = await ai.draftPromptCore(parsed, settings, undefined, signal);
          if (!aiRes.ok) throw Object.assign(new Error(aiRes.code), { __aiCode: aiRes.code });
          return aiRes.value;
        });
        if (!next || guard.getGuardStop()) return { ok: false, code: 'aborted' };
        session = next;
        submittedTurns += 1;
        return { ok: true };
      } catch (err) {
        return { ok: false, code: err?.__aiCode ?? aiRes?.code ?? (err?.name === 'AbortError' ? 'aborted' : 'unknown') };
      }
    };

    let res = await callOnce('generate');
    if (!res.ok) {
      const gs = guard.getGuardStop();
      outcome = gs ? gs.outcome : classifyAiFailure(res.code);
      stopReason = gs ? gs.stopReason : res.code;
    } else if (track === 'same-info-direct' && session.questions?.length > 0) {
      trace.push({ round: submittedTurns, action: 'clarify', questions: session.questions.map(q => q.question), answer: '跳过' });
      res = await callOnce('skip');
      if (res.ok) trace.push({ round: submittedTurns, action: 'skip' });
      else {
        const gs = guard.getGuardStop();
        outcome = gs ? gs.outcome : classifyAiFailure(res.code);
        stopReason = gs ? gs.stopReason : res.code;
      }
    } else if (track === 'clarify-flow' && session.questions?.length > 0) {
      const maxRounds = 12;
      for (let r = 0; r < maxRounds && session.questions?.length > 0; r++) {
        const qList = session.questions.map((q, i) => ({
          id: `b${submittedTurns}-q${i}`,
          type: Array.isArray(q.options) && q.options.length > 0 ? 'single' : 'text',
          question: q.question,
          options: q.options,
        }));
        const resp = await askResponder(ctx.adapter, card, qList, submittedTurns, disclosed);
        trace.push({ round: submittedTurns, action: 'clarify', questions: session.questions.map(q => q.question), answer: resp.action });
        if (resp.action === 'skip') {
          res = await callOnce('skip');
          if (res.ok) trace.push({ round: submittedTurns, action: 'skip' });
          break;
        }
        for (const ans of resp.answers) {
          const val = ans.selected?.[0] ?? ans.text ?? '';
          session = ds.editDraftSession(session, { type: 'answer', index: ans.index, value: val });
        }
        res = await callOnce('generate');
        if (!res.ok) break;
      }
      if (!res.ok) {
        const gs = guard.getGuardStop();
        outcome = gs ? gs.outcome : classifyAiFailure(res.code);
        stopReason = gs ? gs.stopReason : res.code;
      }
    } else {
      trace.push({ round: submittedTurns, action: 'generate' });
    }
    if (outcome === 'valid') {
      if (!session.body) {
        outcome = 'failed';
        stopReason = 'incomplete-turn';
      } else {
        body = session.body;
      }
    }
  } finally {
    release();
  }

  return {
    caseId: card.id,
    group: card.group,
    holdout: card.holdout,
    track,
    variant: 'baseline',
    settings: outSettings,
    initialInput: input,
    submittedTurns,
    attempts: guard.getAttempts(),
    latency: guard.getLatency(),
    usage: guard.getUsage(),
    interactionTrace: trace,
    body,
    promptsSent: guard.calls,
    outcome,
    ...(stopReason ? { stopReason } : {}),
  };
}

async function runRealCandidateCase(mods, card, track, ctx) {
  const [ai, { readDraftTurn }, ds] = mods;
  const settings = { aiProvider: ctx.provider, aiModel: ctx.model };
  const mode = track === 'same-info-direct' ? 'direct' : card.mode;
  const outSettings = { provider: ctx.provider, model: ctx.model, mode, cacheIsolated: true };
  if (ctx.batch.budgetStopped) {
    return budgetSkippedRow(card, track, 'candidate', outSettings, ctx.batch.stopReason ?? 'budget-limit');
  }
  const input = initialInputFor(card);
  const caseController = new AbortController();
  const guard = createGuardedRuntime({ ...ctx, caseController });
  const trace = [];
  const disclosed = new Set();
  const host = { config: settings };
  const release = ai.registerLlm(guard.runtime, host, () => 1);
  let submittedTurns = 0;
  let outcome = 'valid';
  let stopReason;
  let body = null;

  try {
    const targetStatus = host.draft.status();
    const target = targetStatus.status === 'ready' ? targetStatus.target : undefined;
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
      if (!auth.ok) {
        return {
          ...budgetSkippedRow(card, track, 'candidate', outSettings, 'chat-auth-failed'),
          outcome: 'environment',
        };
      }
      ws = auth.session;
    }

    const step = async (intent) => {
      const prep = ds.prepareDraftTurn(ws, intent);
      if (!prep.ok) return { ok: false, code: prep.code };
      const parsed = readDraftTurn(prep.request);
      if (!parsed.ok) return { ok: false, code: 'schema-mismatch' };
      let aiRes;
      try {
        const authCallRes = host.draft.authorize(target, input.chat ? undefined : 'non-revocable');
        aiRes = await ai.draftTurnCore(
          parsed.value,
          settings,
          undefined,
          caseController.signal,
          authCallRes.ok ? authCallRes.call : undefined,
        );
      } catch (err) {
        return { ok: false, code: err?.name === 'AbortError' ? 'aborted' : 'unknown' };
      }
      if (!aiRes.ok) return { ok: false, code: aiRes.code };
      const committed = ds.commitDraftTurn(prep.session, prep.guard, aiRes.value);
      if (!committed.ok) return { ok: false, code: committed.code };
      ws = committed.session;
      submittedTurns += 1;
      return { ok: true, value: aiRes.value };
    };

    const failFrom = (code) => {
      const gs = guard.getGuardStop();
      outcome = gs ? gs.outcome : classifyAiFailure(code);
      stopReason = gs ? gs.stopReason : code;
    };

    let res = await step({ action: 'start', mode });
    if (!res.ok) {
      failFrom(res.code);
    } else if (track === 'same-info-direct') {
      trace.push({ round: submittedTurns, action: 'start-direct' });
    } else {
      const maxRounds = 12;
      for (let r = 0; r < maxRounds && outcome === 'valid'; r++) {
        if (ws.step === 'checkpoint') {
          const afterRound = ws.checkpoint?.afterRound ?? ws.roundCount;
          const shouldContinue = track === 'candidate-only' && /三轮.*继续/.test(card.answerPolicy ?? '') && afterRound === 3;
          if (shouldContinue) {
            trace.push({ round: afterRound, action: 'checkpoint-continue', checkpoint: true });
            ws = ds.editDraftWorkspace(ws, { type: 'continueCheckpoint' });
            continue;
          }
          trace.push({ round: afterRound, action: 'checkpoint-finishOnly', checkpoint: true });
          res = await step({ action: 'answer', mode: 'direct' });
          if (!res.ok) failFrom(res.code);
          break;
        }
        if (ws.step === 'stopped') {
          trace.push({ round: ws.roundCount, action: 'stopped-finishOnly' });
          res = await step({ action: 'answer', mode: 'direct' });
          if (!res.ok) failFrom(res.code);
          break;
        }
        if (ws.step === 'questions' && ws.questions.length > 0) {
          const resp = await askResponder(ctx.adapter, card, ws.questions, ws.roundCount, disclosed);
          trace.push({ round: ws.roundCount, action: 'clarify', questions: ws.questions.map(q => q.question), answer: resp.action });
          if (resp.action === 'skip') {
            res = await step({ action: 'answer', mode: 'direct' });
            if (res.ok) trace.push({ round: ws.roundCount, action: 'answer-direct' });
            else failFrom(res.code);
            break;
          }
          for (const ans of resp.answers) {
            if (Array.isArray(ans.selected) && ans.selected.length > 0) {
              for (const option of ans.selected) {
                ws = ds.editDraftWorkspace(ws, { type: 'toggleOption', questionId: ans.id, option });
              }
            } else if (ans.text) {
              ws = ds.editDraftWorkspace(ws, { type: 'answerText', questionId: ans.id, text: ans.text });
            }
          }
          res = await step({ action: 'answer', mode: 'smart' });
          if (!res.ok) {
            failFrom(res.code);
            break;
          }
          continue;
        }
        if (submittedTurns === 1) trace.push({ round: 1, action: 'start-smart-direct-draft' });
        break;
      }
    }
    if (outcome === 'valid') {
      if (ws.step !== 'result' || !ws.body) {
        outcome = 'failed';
        stopReason = 'incomplete-turn';
      } else {
        body = ws.body;
      }
    }
  } finally {
    release();
  }

  return {
    caseId: card.id,
    group: card.group,
    holdout: card.holdout,
    track,
    variant: 'candidate',
    settings: outSettings,
    initialInput: input,
    submittedTurns,
    attempts: guard.getAttempts(),
    latency: guard.getLatency(),
    usage: guard.getUsage(),
    interactionTrace: trace,
    body,
    promptsSent: guard.calls,
    outcome,
    ...(stopReason ? { stopReason } : {}),
  };
}

async function loadAdapterModule(adapterPath) {
  const mod = await import(pathToFileURL(resolve(adapterPath)).href);
  return mod.default && typeof mod.default === 'object' ? mod.default : mod;
}

export async function runPairEvaluation(options = {}) {
  const auth = validateRealRunArgs(options);
  if (!auth.ok) throw new Error(auth.reason);
  if (auth.mode === 'offline') return runOfflinePairDrill(options);

  const { provider, model } = parseReceiver(options.receiver);
  const { raw: budgetRaw, maxCost } = parseBudgetLimit(options.budgetLimit);
  const adapter = options.adapterImpl ?? await loadAdapterModule(options.adapter);
  if (typeof adapter.callModel !== 'function') {
    throw new Error('Adapter must provide a callModel({ provider, model, system, messages, ... }) function');
  }

  const prevDev = globalThis.__DEV__;
  const prevHome = process.env.DSH_HOME;
  const baselineRoot = mkdtempSync(join(tmpdir(), 'draft-pair-base-'));
  const candHome = mkdtempSync(join(tmpdir(), 'draft-pair-cand-'));
  globalThis.__DEV__ = false;
  process.env.DSH_HOME = candHome;

  const batch = { totalCalls: 0, totalCost: 0, budgetStopped: false, stopReason: null };
  const ctx = {
    provider,
    model,
    adapter,
    maxAttempts: options.maxAttempts,
    maxTotalCalls: options.maxTotalCalls ?? null,
    maxCost,
    batch,
  };

  try {
    const baselineMods = await loadBaseline(baselineRoot);
    const baselineCache = baselineMods[3].aiResultCache;
    const candAi = await import('../../src/host/ai.ts');
    const candDraft = await import('../../src/host/draft.ts');
    const candDs = await import('../../src/client/utils/draft-session.ts');
    const { aiResultCache } = await import('../../src/host/ai-cache.ts');
    const candidateMods = [candAi, candDraft, candDs];

    const split = options.split ?? 'all';
    const selected = selectTrackCases(options.track ?? 'all', options.limit, { split, ids: options.ids });
    const tracks = {};
    for (const [track, rows] of Object.entries(selected)) {
      const pairs = [];
      for (const card of rows) {
        aiResultCache.clear();
        baselineCache.clear();
        candAi.clearRouteCache();
        baselineMods[0].clearRouteCache();
        const candidate = await runRealCandidateCase(candidateMods, card, track, ctx);
        if (track === 'candidate-only') {
          pairs.push({ caseId: card.id, group: card.group, holdout: card.holdout, candidate });
        } else {
          aiResultCache.clear();
          baselineCache.clear();
          candAi.clearRouteCache();
          baselineMods[0].clearRouteCache();
          const baseline = await runRealBaselineCase(baselineMods, card, track, ctx);
          pairs.push({ caseId: card.id, group: card.group, holdout: card.holdout, baseline, candidate });
        }
      }
      tracks[track] = pairs;
    }

    return {
      generatedAt: new Date().toISOString(),
      baselineCommit: BASELINE_COMMIT,
      realModel: true,
      receiver: options.receiver,
      budgetLimit: budgetRaw,
      maxAttempts: options.maxAttempts,
      ...(options.maxTotalCalls != null ? { maxTotalCalls: options.maxTotalCalls } : {}),
      ...(split !== 'all' ? { split } : {}),
      ...(options.ids ? { ids: options.ids } : {}),
      budgetStopped: batch.budgetStopped,
      ...(batch.stopReason ? { stopReason: batch.stopReason } : {}),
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
    load('host/ai-cache.ts'),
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
    const targetStatus = host.draft.status();
    const target = targetStatus.status === 'ready' ? targetStatus.target : undefined;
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
      const authCallRes = host.draft.authorize(target, input.chat ? undefined : 'non-revocable');
      const outcome = await ai.draftTurnCore(parsed.value, settings, undefined, undefined, authCallRes.ok ? authCallRes.call : undefined);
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
    const baselineCache = baselineMods[3].aiResultCache;
    const candAi = await import('../../src/host/ai.ts');
    const candDraft = await import('../../src/host/draft.ts');
    const candDs = await import('../../src/client/utils/draft-session.ts');
    const { aiResultCache } = await import('../../src/host/ai-cache.ts');
    const candidateMods = [candAi, candDraft, candDs];

    const split = options.split ?? 'all';
    const selected = selectTrackCases(options.track ?? 'all', options.limit, { split, ids: options.ids });
    const tracks = {};
    for (const [track, rows] of Object.entries(selected)) {
      const pairs = [];
      for (const card of rows) {
        aiResultCache.clear();
        baselineCache.clear();
        candAi.clearRouteCache();
        baselineMods[0].clearRouteCache();
        const candidate = await runCandidateCase(candidateMods, card, track);
        if (track === 'candidate-only') {
          pairs.push({ caseId: card.id, group: card.group, holdout: card.holdout, candidate });
        } else {
          aiResultCache.clear();
          baselineCache.clear();
          candAi.clearRouteCache();
          baselineMods[0].clearRouteCache();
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
      ...(split !== 'all' ? { split } : {}),
      ...(options.ids ? { ids: options.ids } : {}),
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
  const opts = { dryRun: false, track: 'all', split: 'all', confirmSend: false };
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
    else if (arg === '--split') {
      const val = requireValue(arg, ++i);
      if (!SPLITS.includes(val)) throw new Error(`Invalid --split: ${val} (expected all, dev, or holdout)`);
      opts.split = val;
    } else if (arg === '--ids') {
      const raw = requireValue(arg, ++i);
      const list = raw.split(',').map(s => s.trim()).filter(Boolean);
      if (list.length === 0) throw new Error(`Invalid --ids: ${raw}`);
      opts.ids = list;
    } else if (arg === '--limit') {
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
    } else if (arg === '--max-total-calls') {
      const n = Number(requireValue(arg, ++i));
      if (!Number.isInteger(n) || n < 1) throw new Error(`Invalid --max-total-calls: ${argv[i]}`);
      opts.maxTotalCalls = n;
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
      const result = await runPairEvaluation(opts);
      const json = JSON.stringify(result, null, 2);
      if (opts.out) writeFileSync(opts.out, json + '\n', 'utf8');
      else console.log(json);
    }
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
}
