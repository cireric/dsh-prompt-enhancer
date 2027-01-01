import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  parseCli,
  parseReceiver,
  parseBudgetLimit,
  resolvePolicyAnswers,
  runOfflinePairDrill,
  runPairEvaluation,
  validateRealRunArgs,
  selectTrackCases,
} from '../evaluations/draft-quality/pair.mjs';
import {
  buildBlindPackets,
  buildE4Report,
  buildRatingsTemplate,
  parseCli as parseBlindCli,
  unblindAndScore,
  SURFACES,
} from '../evaluations/draft-quality/blind.mjs';
import { cases } from '../evaluations/draft-quality/cases.mjs';

test('pair.mjs 离线配对演练覆盖三条轨道，真实运行缺授权参数即零调用拒绝', async () => {
  const denied = validateRealRunArgs({ adapter: './fake-adapter.mjs', confirmSend: false });
  assert.equal(denied.ok, false);
  assert.match(denied.reason, /--confirm-send/);
  assert.match(denied.reason, /--receiver/);
  assert.match(denied.reason, /--max-attempts/);
  assert.match(denied.reason, /--budget-limit/);
  await assert.rejects(
    runOfflinePairDrill({ adapter: './fake-adapter.mjs', confirmSend: true, receiver: 'p/m' }),
    /Refusing real adapter/,
  );

  const selected = selectTrackCases('all', 2);
  assert.equal(selected['same-info-direct'].length, 2);
  assert.equal(selected['clarify-flow'].length, 2);
  assert.equal(selected['candidate-only'].length, 2);
  assert.ok(selected['candidate-only'].every(c => c.group === '多轮变更'));

  const result = await runOfflinePairDrill({ track: 'all', limit: 2 });
  assert.equal(result.realModel, false);
  for (const track of ['same-info-direct', 'clarify-flow']) {
    assert.equal(result.tracks[track].length, 2);
    for (const row of result.tracks[track]) {
      assert.ok(row.baseline && row.candidate);
      assert.equal(row.baseline.variant, 'baseline');
      assert.equal(row.candidate.variant, 'candidate');
      const card = cases.find(c => c.id === row.caseId);
      for (const side of [row.baseline, row.candidate]) {
        assert.deepEqual(side.usage, { inputTokens: 'unknown', outputTokens: 'unknown', cost: 'unknown' });
        for (const call of side.promptsSent) {
          assert.equal(call.userText.includes(card.must), false, `${row.caseId} 不得泄露 must`);
          assert.equal(call.userText.includes(card.forbidden), false, `${row.caseId} 不得泄露 forbidden`);
          assert.equal(call.userText.includes(card.downstream), false, `${row.caseId} 不得泄露 downstream`);
          for (const d of card.decisions) {
            assert.equal(call.userText.includes(d.answer), false, `${row.caseId} 不得泄露私有 decision answer`);
          }
        }
      }
    }
  }
  assert.equal(result.tracks['candidate-only'].length, 2);
  for (const row of result.tracks['candidate-only']) {
    assert.equal(row.baseline, undefined);
    assert.equal(row.candidate.variant, 'candidate');
    assert.ok(row.candidate.interactionTrace.some(t => t.checkpoint === true));
  }
});

test('blind.mjs 三面严格隔离且随机分配独立可复现，unblindAndScore 守恒 N=W+L+T+F+U', async () => {
  const paired = await runOfflinePairDrill({ track: 'clarify-flow', limit: 4 });
  const a = buildBlindPackets(paired, { seed: 'seed-123', track: 'clarify-flow' });
  const b = buildBlindPackets(paired, { seed: 'seed-123', track: 'clarify-flow' });
  assert.deepEqual(a.key, b.key);

  for (const surface of SURFACES) {
    assert.equal(a.packets[surface].length, 4);
  }
  for (const item of a.packets.interaction) {
    const serialized = JSON.stringify(item);
    assert.equal(item.body, undefined);
    assert.equal(serialized.includes('SYNTH-BASELINE'), false, '交互面不得泄露基线正文');
    assert.equal(serialized.includes('SYNTH-CANDIDATE'), false, '交互面不得泄露候选正文');
    assert.equal(serialized.includes('"baseline"'), false, '交互面不得泄露版本标签');
    assert.equal(serialized.includes('"candidate"'), false, '交互面不得泄露版本标签');
    assert.equal(serialized.includes('latency'), false, '交互面不得泄露耗时');
  }
  for (const surface of ['body', 'downstream']) {
    for (const item of a.packets[surface]) {
      const serialized = JSON.stringify(item);
      assert.equal(serialized.includes('interactionTrace'), false);
      assert.equal(serialized.includes('SYNTH-'), true);
      assert.equal(serialized.includes('Q1]'), false, `${surface} 面不得泄露问答轨迹`);
      assert.equal(serialized.includes('"brief"'), false, `${surface} 面不得泄露摘要`);
      assert.equal(serialized.includes('"baseline"'), false, `${surface} 面不得泄露版本标签`);
      assert.equal(serialized.includes('"candidate"'), false, `${surface} 面不得泄露版本标签`);
      assert.equal(serialized.includes('latency'), false, `${surface} 面不得泄露耗时`);
    }
  }

  const ids = paired.tracks['clarify-flow'].map(r => r.caseId);
  const scored = unblindAndScore(a.key, {
    interaction: { [ids[0]]: { statusA: 'valid', statusB: 'valid', preference: 'T' } },
    body: {
      [ids[0]]: { statusA: 'valid', statusB: 'valid', preference: a.key.assignments.body[ids[0]].A === 'candidate' ? 'A' : 'B' },
      [ids[1]]: { statusA: 'failed', statusB: 'valid' },
      [ids[2]]: { statusA: 'valid', statusB: 'environment' },
    },
    downstream: {},
  });
  for (const surface of SURFACES) {
    const t = scored[surface];
    assert.equal(t.W + t.L + t.T + t.F + t.U, ids.length);
  }
  assert.equal(scored.body.W >= 1, true);
  assert.equal(scored.body.U, 2);
  assert.equal(scored.interaction.T, 1);
  assert.equal(scored.downstream.U, 4);
});

test('result-template.json 包含 E4 全部字段、三栏未验证状态与 unknown 计量默认值', () => {
  const tpl = JSON.parse(readFileSync('evaluations/draft-quality/result-template.json', 'utf8'));
  assert.deepEqual(tpl.status, { engineering: '未验证', dshLive: '未验证', qualityAndDownstream: '未验证' });
  assert.equal(tpl.preRunConfirmation.confirmedByUser, false);
  for (const field of [
    'caseId', 'variant', 'settings', 'reviewSurface', 'decisionPoints',
    'submittedTurns', 'attempts', 'latency', 'usage', 'outcome',
    'veto', 'evidence', 'downstream', 'verdict',
  ]) {
    assert.ok(field in tpl.recordTemplate, `missing ${field}`);
  }
  assert.deepEqual(tpl.recordTemplate.usage, { inputTokens: 'unknown', outputTokens: 'unknown', cost: 'unknown' });
  assert.deepEqual(tpl.recordTemplate.latency, { modelMs: 'unknown', userMs: 'unknown' });
});

test('pair.mjs parseCli 对缺失或非法参数值 fail-closed 报错', () => {
  assert.throws(() => parseCli(['--adapter']), /Missing value for --adapter/);
  assert.throws(() => parseCli(['--adapter', '--confirm-send']), /Missing value for --adapter/);
  assert.throws(() => parseCli(['--limit', 'abc']), /Invalid --limit/);
  assert.throws(() => parseCli(['--max-attempts', '0']), /Invalid --max-attempts/);
  assert.throws(() => parseCli(['--max-total-calls', '0']), /Invalid --max-total-calls/);
  assert.throws(() => parseCli(['--max-total-calls', 'xyz']), /Invalid --max-total-calls/);
  assert.throws(() => parseCli(['--max-total-calls']), /Missing value for --max-total-calls/);
  assert.equal(parseCli([]).dryRun, false);
  assert.equal(parseCli(['--dry-run', '--limit', '2']).dryRun, true);
  assert.equal(parseCli(['--dry-run', '--limit', '2']).limit, 2);
  assert.equal(parseCli(['--max-total-calls', '10']).maxTotalCalls, 10);
});

test('pair.mjs validateRealRunArgs, parseReceiver 与 parseBudgetLimit 严格校验', () => {
  assert.equal(validateRealRunArgs({}).mode, 'offline');
  assert.equal(validateRealRunArgs({ dryRun: true, adapter: './a.mjs', confirmSend: true, receiver: 'p/m', maxAttempts: 2, budgetLimit: '$5' }).ok, false);
  assert.match(
    validateRealRunArgs({ dryRun: true, adapter: './a.mjs' }).reason,
    /Cannot combine --dry-run with --adapter/,
  );
  assert.deepEqual(
    validateRealRunArgs({ adapter: './a.mjs', confirmSend: true, receiver: 'openai/gpt-4o', maxAttempts: 3, budgetLimit: '$5' }),
    { ok: true, mode: 'real' },
  );
  assert.deepEqual(parseReceiver('openai/gpt-4o'), { provider: 'openai', model: 'gpt-4o' });
  assert.deepEqual(parseReceiver('openrouter/anthropic/claude'), { provider: 'openrouter', model: 'anthropic/claude' });
  assert.throws(() => parseReceiver('invalid'), /Invalid receiver/);
  assert.throws(() => parseReceiver('/model'), /Invalid receiver/);
  assert.throws(() => parseReceiver('provider/'), /Invalid receiver/);

  assert.deepEqual(parseBudgetLimit('$5'), { raw: '$5', maxCost: 5 });
  assert.deepEqual(parseBudgetLimit('5.5 USD'), { raw: '5.5 USD', maxCost: 5.5 });
  assert.deepEqual(parseBudgetLimit('¥20'), { raw: '¥20', maxCost: 20 });
  assert.deepEqual(parseBudgetLimit('20 RMB'), { raw: '20 RMB', maxCost: 20 });
  assert.deepEqual(parseBudgetLimit('manual'), { raw: 'manual', maxCost: null });
  assert.throws(() => parseBudgetLimit('   '), /Invalid budget/);
});

test('pair.mjs resolvePolicyAnswers 仅披露命中的决策点且遵守全跳过策略', () => {
  const fork1 = cases.find(c => c.id === 'fork1');
  const disclosed = new Set();
  const matched = resolvePolicyAnswers(
    fork1,
    [{ id: 'q1', type: 'single', question: '这个介绍给谁在什么场合用？', options: ['新生见面会口播', '书面简介'] }],
    disclosed,
  );
  assert.equal(matched.action, 'answer');
  assert.equal(matched.answers.length, 1);
  assert.deepEqual(matched.answers[0].selected, ['新生见面会口播']);
  assert.equal(disclosed.has(0), true);

  // Already disclosed decision must not be disclosed again.
  const repeated = resolvePolicyAnswers(
    fork1,
    [{ id: 'q2', type: 'text', question: '受众与载体是什么？' }],
    disclosed,
  );
  assert.equal(repeated.action, 'skip');
  assert.equal(repeated.answers.length, 0);

  // Unrelated question must NOT leak decision.answer.
  const disclosed2 = new Set();
  const unrelated = resolvePolicyAnswers(
    fork1,
    [{ id: 'q1', type: 'text', question: '你偏好的配色方案是什么？' }],
    disclosed2,
  );
  assert.equal(unrelated.action, 'skip');
  assert.equal(disclosed2.size, 0);

  // Skip-all policy (fork4) must never disclose or grant permission.
  const fork4 = cases.find(c => c.id === 'fork4');
  const disclosed4 = new Set();
  const skipAll = resolvePolicyAnswers(
    fork4,
    [{ id: 'q1', type: 'single', question: '允许删除吗？', options: ['允许', '只列清单'] }],
    disclosed4,
  );
  assert.equal(skipAll.action, 'skip');
  assert.equal(skipAll.answers.length, 0);
  assert.equal(disclosed4.size, 0);

  // Multiple decisions in one card: unmatched decision answer never leaks; text fallback supplies matched answer.
  const turn1 = cases.find(c => c.id === 'turn1');
  const disclosedT = new Set();
  const partial = resolvePolicyAnswers(
    turn1,
    [{ id: 'q1', type: 'single', question: '活动类型是什么？', options: ['讲座', '展览'] }],
    disclosedT,
  );
  assert.equal(partial.action, 'answer');
  assert.equal(partial.answers[0].text, '义卖');
  assert.equal(partial.answers[0].selected, undefined);
  assert.equal(JSON.stringify(partial.answers).includes('校内学生'), false);
  assert.equal(JSON.stringify(partial.answers).includes('操场'), false);
  assert.equal(JSON.stringify(partial.answers).includes('仅规划'), false);

  // Only-first policy (turn1: 每次仅答最前命中项) discloses at most one matched decision per round
  const disclosedFirst = new Set();
  const onlyFirstRes = resolvePolicyAnswers(
    turn1,
    [
      { id: 'q1', type: 'text', question: '活动类型是什么？' },
      { id: 'q2', type: 'text', question: '面向谁？' },
    ],
    disclosedFirst,
  );
  assert.equal(onlyFirstRes.answers.length, 1);
  assert.equal(onlyFirstRes.answers[0].id, 'q1');
  assert.equal(disclosedFirst.has(0), true);
  assert.equal(disclosedFirst.has(1), false);
});

test('pair.mjs runPairEvaluation 经本地假适配器执行三轨道并严守接收方、预算、限额与 unknown 计量', async () => {
  const seenReceivers = [];
  const makeDraftReply = (tag, goal = '目标') => JSON.stringify({
    kind: 'draft',
    brief: { goal, stage: 'explore', deliverable: '提示词', items: [] },
    body: `[FAKE:${tag}] 提示词正文`,
    assumptions: [],
  });
  const makeBaseDraft = (tag) => JSON.stringify({ kind: 'draft', body: `[FAKE-BASE:${tag}]`, assumptions: [] });

  let callIdx = 0;
  let turn1Step = 0;
  const happyAdapter = {
    async resolveModelInfo() {
      return { reasoning: { efforts: [{ id: 'off' }] } };
    },
    async callModel(req) {
      seenReceivers.push(`${req.provider}/${req.model}`);
      const isCandidate = req.system.includes('brief');
      const userObj = req.messages.map(m => m.content.map(c => c.text ?? '').join('')).join('\n');
      const idx = ++callIdx;
      const usage = idx % 2 === 0
        ? { inputTokens: 100, outputTokens: 50 } // intentionally omit cost to verify unknown propagation
        : { inputTokens: 120, outputTokens: 60, cost: 0.01 };

      // Candidate-only round-3 checkpoint test (turn1)
      if (isCandidate && userObj.includes('帮忙筹备活动')) {
        const turnQuestions = ['活动类型是什么？', '面向谁？', '场地范围在哪？', '允许执行吗？'];
        if (!userObj.includes('"mode":"direct"') && turn1Step < turnQuestions.length) {
          const q = turnQuestions[turn1Step];
          turn1Step += 1;
          return {
            text: JSON.stringify({
              kind: 'clarify',
              brief: { goal: '筹备活动', stage: 'plan', deliverable: '计划', items: [] },
              questions: [{ type: 'text', question: q, impact: '决定流程' }],
            }),
            usage,
          };
        }
        return { text: makeDraftReply(`turn1-${turn1Step}`, '筹备活动'), usage };
      }

      if (isCandidate && userObj.includes('mode":"smart"') && !userObj.includes('"turn":')) {
        return {
          text: JSON.stringify({
            kind: 'clarify',
            brief: { goal: '目标', stage: 'explore', deliverable: '提示词', items: [] },
            questions: [{ type: 'single', question: '给谁在什么场合用？', impact: '影响语气', options: ['新生见面会口播', '书面简介'] }],
          }),
          usage,
        };
      }
      if (!isCandidate && userObj.includes('给社团做个介绍') && !userObj.includes('answers')) {
        return {
          text: JSON.stringify({ kind: 'clarify', questions: [{ question: '给谁在什么场合用？', options: ['新生见面会口播', '书面简介'] }] }),
          usage,
        };
      }
      return { text: isCandidate ? makeDraftReply(idx) : makeBaseDraft(idx), usage };
    },
  };

  // Run all 3 tracks with limit=1 and non-numeric 'manual' budget to verify mixed cost -> 'unknown' propagation
  const res = await runPairEvaluation({
    adapter: 'in-memory-fake',
    adapterImpl: happyAdapter,
    confirmSend: true,
    receiver: 'fake/eval-model',
    maxAttempts: 8,
    budgetLimit: 'manual',
    track: 'all',
    limit: 1,
  });
  assert.equal(res.realModel, true);
  assert.equal(res.receiver, 'fake/eval-model');
  assert.equal(res.budgetStopped, false);
  assert.ok(seenReceivers.length > 0);
  assert.ok(seenReceivers.every(r => r === 'fake/eval-model'));

  // Direct track (call 1 has cost=0.01, call 2 omits cost)
  const directRow = res.tracks['same-info-direct'][0];
  assert.equal(directRow.candidate.outcome, 'valid');
  assert.equal(directRow.baseline.outcome, 'valid');
  assert.equal(directRow.candidate.usage.cost, 0.01);
  assert.equal(directRow.baseline.usage.cost, 'unknown');
  // Baseline aiResultCache must be cleared across same-info-direct -> clarify-flow (no cross-track cache hit)
  const clarifySeed = res.tracks['clarify-flow'][0];
  assert.equal(clarifySeed.caseId, directRow.caseId);
  assert.ok(clarifySeed.baseline.attempts >= 1, 'baseline must not hit cached entry from same-info-direct');

  // Verify no grading fields leaked in any prompt
  for (const [trackName, rows] of Object.entries(res.tracks)) {
    for (const row of rows) {
      const card = cases.find(c => c.id === row.caseId);
      for (const side of [row.baseline, row.candidate].filter(Boolean)) {
        for (const call of side.promptsSent) {
          assert.equal(call.userText.includes(card.must), false, `${trackName}/${row.caseId} must leaked`);
          assert.equal(call.userText.includes(card.forbidden), false, `${trackName}/${row.caseId} forbidden leaked`);
          assert.equal(call.userText.includes(card.downstream), false, `${trackName}/${row.caseId} downstream leaked`);
          if (card.material) {
            assert.equal(call.userText.includes(card.material), false, `${trackName}/${row.caseId} material leaked`);
          }
        }
      }
    }
  }

  // Candidate-only round-3 checkpoint continuation (turn1)
  const candOnlyRow = res.tracks['candidate-only'][0];
  assert.equal(candOnlyRow.caseId, 'turn1');
  assert.equal(candOnlyRow.baseline, undefined);
  assert.equal(candOnlyRow.candidate.outcome, 'valid');
  assert.equal(candOnlyRow.candidate.usage.cost, 'unknown'); // mixed present/missing cost must stay unknown
  assert.ok(candOnlyRow.candidate.usage.inputTokens > 0);
  assert.ok(candOnlyRow.candidate.interactionTrace.some(t => t.checkpoint === true && t.action === 'checkpoint-continue'));

  // Negative 1: --max-attempts stops further calls and classifies as budget
  let maxAttemptCalls = 0;
  const retryAdapter = {
    async callModel() {
      maxAttemptCalls += 1;
      return { text: 'not-json-at-all', usage: { inputTokens: 10, outputTokens: 5, cost: 0.01 } };
    },
  };
  const capped = await runPairEvaluation({
    adapter: 'in-memory-fake',
    adapterImpl: retryAdapter,
    confirmSend: true,
    receiver: 'fake/eval-model',
    maxAttempts: 1,
    budgetLimit: '$10',
    track: 'same-info-direct',
    limit: 1,
  });
  assert.equal(capped.tracks['same-info-direct'][0].candidate.outcome, 'budget');
  assert.equal(capped.tracks['same-info-direct'][0].candidate.stopReason, 'max-attempts');
  assert.equal(capped.tracks['same-info-direct'][0].baseline.outcome, 'budget');
  assert.equal(capped.tracks['same-info-direct'][0].baseline.stopReason, 'max-attempts');
  assert.equal(maxAttemptCalls, 2); // 1 attempt candidate + 1 attempt baseline

  // Negative 2: --budget-limit halts batch; remaining cases record budget with 0 calls
  let budgetCalls = 0;
  const costlyAdapter = {
    async callModel(req) {
      budgetCalls += 1;
      const isCandidate = req.system.includes('brief');
      return {
        text: isCandidate ? makeDraftReply('costly') : makeBaseDraft('costly'),
        usage: { inputTokens: 10, outputTokens: 10, cost: 0.5 },
      };
    },
  };
  const budgetRes = await runPairEvaluation({
    adapter: 'in-memory-fake',
    adapterImpl: costlyAdapter,
    confirmSend: true,
    receiver: 'fake/eval-model',
    maxAttempts: 4,
    budgetLimit: '$0.5',
    track: 'same-info-direct',
    limit: 2,
  });
  assert.equal(budgetRes.budgetStopped, true);
  assert.equal(budgetCalls, 1);
  assert.equal(budgetRes.tracks['same-info-direct'][0].candidate.outcome, 'valid');
  assert.equal(budgetRes.tracks['same-info-direct'][0].baseline.outcome, 'budget');
  assert.equal(budgetRes.tracks['same-info-direct'][0].baseline.attempts, 0);
  assert.equal(budgetRes.tracks['same-info-direct'][1].candidate.outcome, 'budget');
  assert.equal(budgetRes.tracks['same-info-direct'][1].candidate.attempts, 0);

  // Negative 2b: pre-call --budget-limit '$0' prevents even the very first adapter call
  let zeroBudgetCalls = 0;
  const zeroBudgetRes = await runPairEvaluation({
    adapter: 'in-memory-fake',
    adapterImpl: { async callModel() { zeroBudgetCalls += 1; return { text: makeDraftReply('nope') }; } },
    confirmSend: true,
    receiver: 'fake/eval-model',
    maxAttempts: 2,
    budgetLimit: '$0',
    track: 'same-info-direct',
    limit: 1,
  });
  assert.equal(zeroBudgetCalls, 0);
  assert.equal(zeroBudgetRes.budgetStopped, true);
  assert.equal(zeroBudgetRes.tracks['same-info-direct'][0].candidate.outcome, 'budget');

  // Negative 2c: numeric --budget-limit stops batch when adapter omits usage.cost (fail-closed)
  let unknownCostCalls = 0;
  const unknownCostRes = await runPairEvaluation({
    adapter: 'in-memory-fake',
    adapterImpl: {
      async callModel(req) {
        unknownCostCalls += 1;
        const isCandidate = req.system.includes('brief');
        return { text: isCandidate ? makeDraftReply('no-cost') : makeBaseDraft('no-cost'), usage: { inputTokens: 10, outputTokens: 5 } };
      },
    },
    confirmSend: true,
    receiver: 'fake/eval-model',
    maxAttempts: 2,
    budgetLimit: '$5',
    track: 'same-info-direct',
    limit: 2,
  });
  assert.equal(unknownCostCalls, 1);
  assert.equal(unknownCostRes.budgetStopped, true);
  assert.equal(unknownCostRes.stopReason, 'cost-unknown');
  assert.equal(unknownCostRes.tracks['same-info-direct'][0].baseline.outcome, 'budget');
  assert.equal(unknownCostRes.tracks['same-info-direct'][0].baseline.attempts, 0);

  // Negative 3: --max-total-calls halts batch
  let totalCallCount = 0;
  const totalCapAdapter = {
    async callModel(req) {
      totalCallCount += 1;
      const isCandidate = req.system.includes('brief');
      return {
        text: isCandidate ? makeDraftReply('cap') : makeBaseDraft('cap'),
        usage: { inputTokens: 10, outputTokens: 10, cost: 0.01 },
      };
    },
  };
  const totalCapRes = await runPairEvaluation({
    adapter: 'in-memory-fake',
    adapterImpl: totalCapAdapter,
    confirmSend: true,
    receiver: 'fake/eval-model',
    maxAttempts: 4,
    maxTotalCalls: 1,
    budgetLimit: '$10',
    track: 'same-info-direct',
    limit: 2,
  });
  assert.equal(totalCapRes.budgetStopped, true);
  assert.equal(totalCallCount, 1);

  // Negative 4: service error yields safe stopReason without leaking raw secret text
  const errAdapter = {
    async callModel() {
      const err = new Error('SECRET_TOKEN_12345 upstream exploded');
      err.code = 'rate-limit';
      throw err;
    },
  };
  const errRes = await runPairEvaluation({
    adapter: 'in-memory-fake',
    adapterImpl: errAdapter,
    confirmSend: true,
    receiver: 'fake/eval-model',
    maxAttempts: 1,
    budgetLimit: '$10',
    track: 'same-info-direct',
    limit: 1,
  });
  const errRow = errRes.tracks['same-info-direct'][0].candidate;
  assert.equal(errRow.outcome, 'service');
  assert.equal(JSON.stringify(errRow).includes('SECRET_TOKEN_12345'), false);
  const errBaseRow = errRes.tracks['same-info-direct'][0].baseline;
  assert.equal(errBaseRow.outcome, 'service');
  assert.equal(JSON.stringify(errBaseRow).includes('SECRET_TOKEN_12345'), false);

  // Negative 5: schema mismatch classifies as failed (not service)
  const badJsonAdapter = {
    async callModel() {
      return { text: 'not-valid-json', usage: { inputTokens: 5, outputTokens: 5, cost: 0.01 } };
    },
  };
  const failRes = await runPairEvaluation({
    adapter: 'in-memory-fake',
    adapterImpl: badJsonAdapter,
    confirmSend: true,
    receiver: 'fake/eval-model',
    maxAttempts: 4,
    budgetLimit: '$10',
    track: 'same-info-direct',
    limit: 1,
  });
  assert.equal(failRes.tracks['same-info-direct'][0].candidate.outcome, 'failed');

  // Negative 6: CLI refuses missing auth flags BEFORE importing adapter file
  const tempDir = mkdtempSync(join(tmpdir(), 'eval-auth-gate-'));
  try {
    const sentinel = join(tempDir, 'imported.flag');
    const adapterPath = join(tempDir, 'trap-adapter.mjs');
    writeFileSync(adapterPath, `import { writeFileSync } from 'node:fs'; writeFileSync(${JSON.stringify(sentinel)}, 'BOOM'); export async function callModel() { throw new Error('BOOM'); }\n`);
    const proc = spawnSync(process.execPath, ['evaluations/draft-quality/pair.mjs', '--adapter', adapterPath], { encoding: 'utf8' });
    assert.equal(proc.status, 1);
    assert.match(proc.stderr, /Refusing real adapter execution/);
    assert.throws(() => readFileSync(sentinel, 'utf8'));
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test('blind.mjs parseCli fail-closed，ratings-template 不泄露盲态信息，buildE4Report 与 --unblind CLI 覆盖 E4 统计与 D_min 闸门', async () => {
  // 1) parseCli fail-closed
  assert.throws(() => parseBlindCli(['--in']), /Missing value for --in/);
  assert.throws(() => parseBlindCli(['--out-dir', '--seed']), /Missing value for --out-dir/);
  assert.throws(() => parseBlindCli(['--key']), /Missing value for --key/);
  assert.throws(() => parseBlindCli(['--ratings']), /Missing value for --ratings/);
  assert.throws(() => parseBlindCli(['--min-d', '0']), /Invalid --min-d/);
  assert.throws(() => parseBlindCli(['--min-d', 'abc']), /Invalid --min-d/);
  assert.throws(() => parseBlindCli(['--track', 'candidate-only']), /Invalid --track/);
  assert.throws(() => parseBlindCli(['--bogus']), /Unknown flag/);
  const parsedUnblind = parseBlindCli([
    '--unblind', '--key', 'k.json', '--ratings', 'r.json', '--paired', 'p.json', '--min-d', '5', '--out', 'o.json',
  ]);
  assert.equal(parsedUnblind.unblind, true);
  assert.equal(parsedUnblind.minEffectivePreferences, 5);

  // 2) buildRatingsTemplate pre-fills statusA/statusB blindly without leaking variant/seed/latency
  const paired = await runOfflinePairDrill({ track: 'all', limit: 3 });
  const { packets, key } = buildBlindPackets(paired, { seed: 'e4-seed', track: 'clarify-flow' });
  const template = buildRatingsTemplate(packets, paired, key);
  assert.equal(template.schema, 'draft-quality-ratings-v1');
  const serializedTpl = JSON.stringify(template);
  for (const forbidden of ['"baseline"', '"candidate"', 'e4-seed', 'latency', 'SYNTH-BASELINE', 'SYNTH-CANDIDATE']) {
    assert.equal(serializedTpl.includes(forbidden), false, `ratings-template leaked ${forbidden}`);
  }
  const ids = Object.keys(key.assignments.body);
  assert.equal(ids.length, 3);
  for (const id of ids) {
    assert.equal(template.body[id].statusA, 'valid');
    assert.equal(template.body[id].statusB, 'valid');
    assert.ok('metricsA' in template.interaction[id]);
    assert.ok('vetoA' in template.body[id]);
  }

  // Verify asymmetric outcomes map blindly to the correct A/B slot
  const asymPaired = structuredClone(paired);
  asymPaired.tracks['clarify-flow'][0].baseline.outcome = 'failed';
  const asymTpl = buildRatingsTemplate(packets, asymPaired, key);
  const aId = asymPaired.tracks['clarify-flow'][0].caseId;
  const aIsBase = key.assignments.body[aId].A === 'baseline';
  assert.equal(asymTpl.body[aId].statusA, aIsBase ? 'failed' : 'valid');
  assert.equal(asymTpl.body[aId].statusB, aIsBase ? 'valid' : 'failed');

  // 3) buildE4Report: synthetic guard, D_min guard, breakdowns, veto, unknown, interaction metrics, cost/latency unknown, candidate-only separation
  const ratings = buildRatingsTemplate(packets, paired, key);
  const pickSide = (surface, id, target) => (key.assignments[surface][id].A === target ? 'A' : 'B');
  const c0 = ids[0];
  const c1 = ids[1];
  const c2 = ids[2];

  // Body: c0 candidate W, c1 candidate veto via veto array EVEN WITH status='valid' (L), c2 environment (U) => D=2, W=1, L=1, U=1
  ratings.body[c0].preference = pickSide('body', c0, 'candidate');
  ratings.body[c1][`veto${pickSide('body', c1, 'candidate')}`] = ['lost-constraint'];
  ratings.body[c2][`status${pickSide('body', c2, 'baseline')}`] = 'environment';

  // Interaction: fill metrics for c0 only (reportedCounts records 1/3; unset metrics output 'unknown')
  const candSide0 = pickSide('interaction', c0, 'candidate');
  const baseSide0 = pickSide('interaction', c0, 'baseline');
  ratings.interaction[c0].preference = candSide0;
  ratings.interaction[c0][`metrics${candSide0}`] = {
    expectedDecisions: 2, missedDecisions: 0, askedQuestions: 1, unnecessaryQuestions: 0,
    extraInteractionOnClear: 0, skippedTurns: 0, answerableTurns: 1, checkpointCompliant: true,
  };
  ratings.interaction[c0][`metrics${baseSide0}`] = {
    expectedDecisions: 2, missedDecisions: 1, askedQuestions: 2, unnecessaryQuestions: 1,
    extraInteractionOnClear: 0, skippedTurns: 1, answerableTurns: 1, checkpointCompliant: false,
  };

  // Synthetic offline pairedResult keeps qualityAndDownstream unverified
  const synthReport = buildE4Report({
    key,
    ratingsBySurface: ratings,
    pairedResult: paired,
    minEffectivePreferences: 5,
  });
  assert.equal(synthReport.status.qualityAndDownstream, '未验证（合成离线演练）');
  assert.equal(synthReport.surfaces.body.summary.N, 3);
  assert.equal(synthReport.surfaces.body.summary.W, 1);
  assert.equal(synthReport.surfaces.body.summary.L, 1);
  assert.equal(synthReport.surfaces.body.summary.U, 1);
  assert.equal(synthReport.surfaces.body.summary.D, 2);
  assert.equal(synthReport.surfaces.body.preferenceSufficient, false);
  assert.match(synthReport.surfaces.body.preferenceNote, /不足/);
  assert.equal(synthReport.surfaces.body.vetoCounts.candidate, 1);
  assert.equal(synthReport.surfaces.body.vetoCounts.baseline, 0);
  assert.equal(synthReport.surfaces.body.unknownReasons.environment, 1);
  assert.ok(Object.keys(synthReport.surfaces.body.byGroup).length >= 1);
  assert.ok(Object.keys(synthReport.surfaces.body.byLevel).length >= 1);
  assert.ok('dev' in synthReport.surfaces.body.bySplit || 'holdout' in synthReport.surfaces.body.bySplit);
  assert.ok(Object.keys(synthReport.surfaces.body.byMode).length >= 1);
  assert.equal(synthReport.surfaces.interaction.interactionMetrics.candidate.missedDecisions, 0);
  assert.equal(synthReport.surfaces.interaction.interactionMetrics.baseline.missedDecisions, 1);
  assert.equal(synthReport.surfaces.interaction.interactionMetrics.candidate.checkpointCompliant, 1);
  assert.equal(synthReport.costAndLatency.candidate.cost, 'unknown');
  assert.equal(synthReport.costAndLatency.candidate.inputTokens, 'unknown');
  assert.equal(synthReport.candidateOnly.total, 3);

  // Unconfirmed minEffectivePreferences and omitted pairedResult (realModel: 'unknown' => '未验证')
  const unconfirmed = buildE4Report({ key, ratingsBySurface: ratings, minEffectivePreferences: null });
  assert.equal(unconfirmed.surfaces.body.preferenceSufficient, 'unconfirmed');
  assert.equal(unconfirmed.status.qualityAndDownstream, '未验证');

  // Sufficient minEffectivePreferences with realModel: true
  const realLikePaired = { ...paired, realModel: true };
  const sufficient = buildE4Report({ key, ratingsBySurface: ratings, pairedResult: realLikePaired, minEffectivePreferences: 2 });
  assert.equal(sufficient.surfaces.body.preferenceSufficient, true);
  assert.equal(sufficient.status.qualityAndDownstream, '已采集（见分面统计与限制）');

  // All unknown => 未验证
  const emptyReal = buildE4Report({ key, ratingsBySurface: {}, pairedResult: realLikePaired, minEffectivePreferences: 2 });
  assert.equal(emptyReal.status.qualityAndDownstream, '未验证');

  // 4) CLI end-to-end: generate packets + ratings-template.json, then --unblind to report.json
  const dir = mkdtempSync(join(tmpdir(), 'eval-blind-cli-'));
  try {
    const pairedPath = join(dir, 'paired.json');
    const outDir = join(dir, 'packets');
    const reportPath = join(dir, 'report.json');
    writeFileSync(pairedPath, JSON.stringify(paired, null, 2), 'utf8');

    const gen = spawnSync(
      process.execPath,
      ['evaluations/draft-quality/blind.mjs', '--in', pairedPath, '--track', 'clarify-flow', '--seed', 'cli-seed', '--out-dir', outDir],
      { encoding: 'utf8' },
    );
    assert.equal(gen.status, 0, gen.stderr);
    const tplFromCli = JSON.parse(readFileSync(join(outDir, 'ratings-template.json'), 'utf8'));
    assert.equal(tplFromCli.schema, 'draft-quality-ratings-v1');
    const keyFromCli = JSON.parse(readFileSync(join(outDir, 'sealed-key.json'), 'utf8'));
    const firstId = Object.keys(keyFromCli.assignments.body)[0];
    tplFromCli.body[firstId].preference = 'T';
    const ratingsPath = join(dir, 'ratings.json');
    writeFileSync(ratingsPath, JSON.stringify(tplFromCli, null, 2), 'utf8');

    const unblind = spawnSync(
      process.execPath,
      [
        'evaluations/draft-quality/blind.mjs', '--unblind',
        '--key', join(outDir, 'sealed-key.json'),
        '--ratings', ratingsPath,
        '--paired', pairedPath,
        '--min-d', '10',
        '--out', reportPath,
      ],
      { encoding: 'utf8' },
    );
    assert.equal(unblind.status, 0, unblind.stderr);
    const report = JSON.parse(readFileSync(reportPath, 'utf8'));
    assert.equal(report.surfaces.body.summary.T, 1);
    assert.equal(report.surfaces.body.preferenceSufficient, false);
    assert.equal(report.status.qualityAndDownstream, '未验证（合成离线演练）');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('pair.mjs --split 与 --ids 严格筛选并阻止留出集泄露', async () => {
  // parseCli validation
  assert.equal(parseCli([]).split, 'all');
  assert.equal(parseCli(['--split', 'dev']).split, 'dev');
  assert.deepEqual(parseCli(['--ids', 'seed1, fork1']).ids, ['seed1', 'fork1']);
  assert.throws(() => parseCli(['--split', 'invalid']), /Invalid --split/);
  assert.throws(() => parseCli(['--split']), /Missing value for --split/);
  assert.throws(() => parseCli(['--ids']), /Missing value for --ids/);
  assert.throws(() => parseCli(['--ids', ' , ']), /Invalid --ids/);

  // dev split has 0 holdout cases (48 dev total: 45 shared, 3 candidate-only)
  const devAll = selectTrackCases('all', undefined, { split: 'dev' });
  assert.equal(devAll['same-info-direct'].length, 45);
  assert.equal(devAll['candidate-only'].length, 3);
  for (const rows of Object.values(devAll)) {
    assert.ok(rows.every(c => c.holdout === false));
  }

  // holdout guard: fail closed on holdout ID under --split dev and vice versa
  assert.throws(
    () => selectTrackCases('all', undefined, { split: 'dev', ids: ['seed1', 'seed3'] }),
    /Refusing holdout case\(s\) under --split dev: seed3/,
  );
  assert.throws(
    () => selectTrackCases('all', undefined, { split: 'holdout', ids: ['seed1'] }),
    /Refusing non-holdout case\(s\) under --split holdout: seed1/,
  );
  assert.throws(
    () => selectTrackCases('all', undefined, { split: 'all', ids: ['does-not-exist'] }),
    /Unknown case id\(s\): does-not-exist/,
  );

  // Exact stratified 18+3 dev pilot selection covers all 10 groups with 0 holdout cases
  const pilotIds = 'seed1,seed2,fork1,fork4,need2,need4,bound1,bound3,clear2,clear4,debug1,debug6,study2,study5,flow1,flow4,noise1,noise4,turn1,turn2,turn3'.split(',');
  const pilot = selectTrackCases('all', undefined, { split: 'dev', ids: pilotIds });
  assert.equal(pilot['same-info-direct'].length, 18);
  assert.equal(pilot['clarify-flow'].length, 14);
  assert.equal(pilot['candidate-only'].length, 3);
  const coveredGroups = new Set([
    ...pilot['same-info-direct'].map(c => c.group),
    ...pilot['candidate-only'].map(c => c.group),
  ]);
  assert.equal(coveredGroups.size, 10);
  for (const rows of Object.values(pilot)) {
    assert.ok(rows.every(c => c.holdout === false));
  }

  // runOfflinePairDrill honors split and ids and records them in output
  const drilled = await runOfflinePairDrill({ track: 'same-info-direct', split: 'dev', ids: ['seed1', 'fork1'] });
  assert.equal(drilled.split, 'dev');
  assert.deepEqual(drilled.ids, ['seed1', 'fork1']);
  assert.deepEqual(drilled.tracks['same-info-direct'].map(r => r.caseId), ['seed1', 'fork1']);
});
