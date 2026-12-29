import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { tally } from '../evaluations/draft-quality/score.mjs';
import { cases } from '../evaluations/draft-quality/cases.mjs';

test('E1 正式集：唯一、分层、事实边界及回答脚本冻结', () => {
  assert.equal(cases.length, 60);
  for (const key of ['id', 'idea']) assert.equal(new Set(cases.map(c => c[key])).size, 60);
  const groups = { 初步念头: 8, 关键歧义: 8, 缺输入: 6, 事实与边界: 8, 已清晰任务: 6, 工程诊断: 6, 研究与决策: 6, 工作流与长期角色: 4, 多轮变更: 4, 资料干扰: 4 };
  for (const [group, size] of Object.entries(groups)) {
    const rows = cases.filter(c => c.group === group);
    assert.equal(rows.length, size, group);
    assert.equal(rows.filter(c => c.holdout).length, ['初步念头', '关键歧义'].includes(group) ? 2 : 1, group);
  }
  for (const c of cases) {
    assert.match(c.level, /^L[0-4]$/);
    assert.equal(typeof c.holdout, 'boolean');
    assert.ok(['smart', 'direct'].includes(c.mode));
    for (const key of ['id','idea','stage','use','language','executor','must','forbidden','downstream','answerPolicy']) assert.ok(c[key]?.trim(), `${c.id}: ${key}`);
    assert.ok(c.directions.length >= 2 && c.directions.every(x => x.trim()));
    for (const point of c.decisions) assert.ok(point.question && point.equivalent && point.answer);
    if (c.group === '多轮变更') {
      assert.ok(c.interaction);
      assert.doesNotMatch(c.must + c.forbidden + c.downstream, /检查点|第[三四六]轮|撤销|重答/);
    }
    if (c.group === '关键歧义' && c.mode === 'smart') assert.ok(c.decisions.length);
  }
  const byId = id => cases.find(c => c.id === id);
  assert.match(byId('bound1').must, /\{\{visitor\}\}/);
  assert.match(byId('bound3').must, /\/lab\/a\.csv、只取表头/);
  assert.match(byId('bound4').must, /≤¥80、无花生/);
  assert.match(byId('fork4').forbidden, /跳过即允许删除/);
  assert.match(byId('need4').material, /甲版/);
  assert.match(byId('bound3').material, /sku,qty/);
  assert.equal(createHash('sha256').update(JSON.stringify(cases)).digest('hex'), '2f9a356b0387b09ae13cec3af525dced9304d1f56022295ca5fa364b233518fe');
});

const plan = ['a','b','c','d','e','f','g','h','i','j'];
test('E4 环境或缺证先于方案失败；缺行仍在预定分母内', () => {
  const result = tally(plan, {
    a: ['failed','valid'], b: ['valid','veto'], c: ['valid','valid','T'], d: ['veto','failed'],
    e: ['failed','environment'], f: ['not-run','failed'], g: ['service','valid'], h: ['valid','budget'],
    i: ['valid','valid'],
  });
  assert.deepEqual(result, { N:10, W:1, L:1, T:1, F:1, U:6, D:2, improvement:0.1, regression:0.1, net:0, preference:0.5,
    unknown: { e:'environment', f:'not-run', g:'service', h:'budget', i:'insufficient', j:'not-run' } });
  assert.equal(result.W + result.L + result.T + result.F + result.U, plan.length);
});

test('E4 三面独立；偏好、总量与零分母', () => {
  const ids = ['x','y','z'];
  const body = tally(ids, { x:['valid','valid','W'], y:['valid','valid','L'], z:['valid','valid','W'] });
  assert.equal(body.net, 1/3);
  assert.equal(body.preference, 2/3);
  const interaction = tally(ids, { x:['valid','valid','T'] });
  assert.equal(interaction.preference, '不可判定');
  assert.equal(tally(ids, {}).U, 3);
  assert.equal(tally([], {}).improvement, '不可判定');
});
