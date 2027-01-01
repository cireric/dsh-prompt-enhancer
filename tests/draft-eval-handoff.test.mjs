import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCli, runOfflinePairDrill, validateRealRunArgs, selectTrackCases } from '../evaluations/draft-quality/pair.mjs';
import { buildBlindPackets, unblindAndScore, SURFACES } from '../evaluations/draft-quality/blind.mjs';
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
  assert.deepEqual(parseCli(['--dry-run', '--limit', '2']).limit, 2);
});
