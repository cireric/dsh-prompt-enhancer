import test from 'node:test';
import assert from 'node:assert/strict';
import * as draft from '../src/host/draft.ts';
import * as wire from '../src/draft-limits.ts';

const withInput = patch => ({ ...base, input: { ...input, ...patch } });
const reference = { id: 'r', purpose: 'background', text: '材料' };
const chat = { id: 'chat', role: 'assistant', text: '摘要' };
const source = { id: 's', url: 'https://example.org/' };
const limit = 'input-limit';

test('字段按 UTF-16，边界保留原话，超一单元拒绝而不是截断', () => {
  for (const [size, make] of [
    [1000, executor => withInput({ executor })],
    [2000, text => reply([{ id: 'q', question: '谁读？', type: 'text', text }])],
    [1998, text => reply([{ ...answer, text }])], // 另有两单元选项「架构」
    [2000, feedback => ({ ...base, action: 'revise', revision: { ...revision, feedback } })],
    [2000, text => ({ ...correct, correction: { ...correction, text } })],
    [2000, text => withInput({ evidence: [{ id: 'e', origin: 'answer', type: 'text', question: '谁？', text }] })],
    [4000, text => withInput({ chat: [{ ...chat, text }] })],
    [4000, text => withInput({ references: [{ ...reference, text }] })],
    [180, title => withInput({ sources: [{ ...source, title }] })],
    [700, snippet => withInput({ sources: [{ ...source, snippet }] })],
    [2048, value => withInput({ sources: [{ ...source, url: source.url + value.slice(source.url.length) }] })],
  ]) {
    const full = '😀'.repeat(size / 2);
    accepts(make(full));
    rejects(make(full + '字'), limit);
  }
  rejects(withInput({ references: [{ ...reference, text: '字'.repeat(4000) }, { ...reference, id: 'r2', text: '字' }] }), limit);
  rejects(withInput({ chat: [{ ...chat, role: 'tool' }] }));
  rejects(withInput({ references: [{ ...reference, purpose: 'command' }] }));
  rejects(withInput({ sources: [{ ...source, url: 'file:///tmp' }] }));
  const sources = Array.from({ length: 5 }, (_, i) => ({ id: `s${i}`, url: source.url + i }));
  accepts(withInput({ sources: sources.slice(0, 4) }));
  rejects(withInput({ sources }), limit);
});

test('128 条动态证据跨材料、回答与待办合计；不限制历史轮号', () => {
  const evidence = Array.from({ length: 125 }, (_, i) => ({ id: `e${i}`, origin: 'requirement', text: '只读' }));
  const request = { ...reply([answer]), revision, turn: { id: 't900', answers: [answer] }, input: { ...input, evidence, chat: [chat] } };
  accepts(request);
  rejects({ ...request, input: { ...request.input, references: [reference] } }, limit);
});

function fillBytes(object, key, bytes) {
  const remaining = bytes - Buffer.byteLength(JSON.stringify(object));
  object[key] += '汉'.repeat(Math.floor(remaining / 3)) + 'x'.repeat(remaining % 3);
  return object;
}
test('摘要两端按紧凑 JSON 的 UTF-8 字节计，超限候选不泄露内容', () => {
  const full = fillBytes({ ...brief }, 'goal', 8192);
  const over = { ...full, goal: full.goal + 'a' };
  accepts(withInput({ brief: full }));
  rejects(withInput({ brief: over }), limit);
  assert.equal(parse(base, { ...candidates.draft, brief: full }).ok, true);
  assert.deepEqual(parse(base, { ...candidates.draft, brief: over }), mismatch);
});

test('5 MiB 含请求封装；页面合计 20 MiB，不按开关次数重复收费', () => {
  const bytes = 5 * 1024 * 1024;
  const request = structuredClone(base);
  const remaining = bytes - Buffer.byteLength(JSON.stringify(request));
  request.input.idea += '汉'.repeat(Math.floor(remaining / 3)) + 'x'.repeat(remaining % 3);
  accepts(request);
  const over = { ...request, input: { ...request.input, idea: request.input.idea + 'x' } };
  rejects(over, limit);
  const retained = [request, request, request, request];
  for (let i = 0; i < 2; i++) assert.equal(wire.draftPageFits(retained), true);
  assert.equal(wire.draftPageFits([...retained.slice(1), over]), false);
});

test('窗口单独预留输出；未知不假造余量。错误分类对应明确的恢复操作', () => {
  assert.equal(wire.draftWindowFit(8192, 4096, 4096), 'fits');
  assert.equal(wire.draftWindowFit(8192, 4097, 4096), 'input-limit');
  assert.equal(wire.draftWindowFit(undefined, 4097, 4096), 'unknown');
  assert.equal(wire.draftWindowFit(8192, undefined, 4096), 'unknown');
  for (const [code, status, recovery] of [
    ['invalid-input', 400, 'edit'], ['input-limit', 400, 'reduce'], ['not-configured', 503, 'configure'],
    ['route', 503, 'check-target'], ['target-stale', 409, 'reauthorize'], ['version-incompatible', 409, 'upgrade'],
    ['cancelled', null, 'resume'], ['schema-mismatch', 503, 'retry'], ['timeout', 503, 'retry'],
  ]) assert.deepEqual(wire.DRAFT_FAILURES[code], { status, recovery });
});

const target = { provider: 'demo', model: 'chat', bindingVersion: 'example-7' };
const input = { idea: '帮我读懂这个项目', executor: '只读仓库' };
const base = { action: 'start', mode: 'smart', target, input };
const brief = { goal: '理解项目', stage: 'explore', deliverable: '讲解', items: [] };
const choice = { question: '先了解什么？', type: 'single', options: ['架构', '开发流程'] };
const answer = { id: 'q1', ...choice, selected: ['架构'], text: '特别关注入口' };
const revision = { id: 'f1', body: '旧稿', feedback: '精简' };
const reply = (answers, mode = 'smart') => ({ ...base, action: 'answer', mode, turn: { id: 't1', answers } });
const correction = { id: 'c1', text: '读懂架构', replaces: { id: 'idea', quote: '读懂这个项目' } };
const correct = { ...base, action: 'correct', correction };
const read = value => draft.readDraftTurn(value);
function accepts(value) {
  assert.deepEqual(read(value), { ok: true, value });
}
function rejects(value, code = 'invalid-input') {
  assert.deepEqual(read(value), { ok: false, code });
}

test('部分回答、问题页空集直出和已提交轮结束是不同增量；待办改写跨轮携带一次', () => {
  accepts(reply([answer], 'direct'));
  accepts(reply([], 'direct'));
  const finish = { ...reply([], 'direct'), turn: { id: 't1', answers: [], finishOnly: true } };
  accepts(finish);
  accepts(correct);
  accepts({ ...correct, revision });
  for (const id of ['t2', 't3']) accepts({ ...reply([answer]), revision, turn: { id, answers: [answer] } });
  rejects(reply([]));
  rejects({ ...finish, mode: 'smart' });
  rejects({ ...finish, turn: { ...finish.turn, answers: [answer] } });
  rejects({ ...base, revision });
  rejects({ ...base, action: 'regenerate', mode: 'direct', revision });
  rejects({ ...base, action: 'revise' });
  rejects({ ...base, action: 'revise', revision: { body: '旧稿', feedback: '精简' } });
  rejects({ ...base, action: 'revise', revision: { ...revision, feedback: ' ' } });
  rejects({ ...base, input: { ...input, history: ['private'] } });
  rejects({ ...base, target: { ...target, bindingVersion: '' } });
  rejects({ ...base, action: 'unknown' });
  rejects({ ...base, mode: 'auto' });
  rejects({ ...correct, correction: { ...correction, replaces: { id: 'absent' } } });
  rejects({ ...correct, correction: { ...correction, replaces: { id: 'idea', quote: '' } } });
});

test('题号和证据 ID 唯一，只有实际回答可引用，单选、多选与文字的值域分离', () => {
  const text = { id: 'q2', type: 'text', question: '谁读？', text: '新同事' };
  accepts(reply([answer, text]));
  accepts(reply([{ ...answer, type: 'multiple', selected: choice.options }]));
  rejects(reply([answer, answer]));
  rejects(reply([answer, { ...text, id: 'q1' }]));
  rejects(reply([answer, text, { ...text, id: 'q3', question: '何时读？' }]));
  for (const bad of [{ ...answer, selected: ['伪造'] }, { ...answer, selected: choice.options },
    { ...answer, selected: [], text: ' ' }, { ...answer, type: 'boolean' }, { ...text, selected: [] },
    { ...text, text: ' ' }, { ...answer, id: 'idea' }]) rejects(reply([bad]));
  const evidence = { id: 'old', origin: 'answer', type: 'text', question: '读者？', text: '同事' };
  const item = { text: '同事', kind: 'quote', quote: '同事', sourceIds: ['old'] };
  const withEvidence = (entries, entry = item) => ({ ...base, input: { ...input, evidence: entries, brief: { ...brief, items: [entry] } } });
  accepts(withEvidence([evidence]));
  rejects(withEvidence([]));
  rejects(withEvidence([evidence, evidence]));
  rejects(withEvidence([{ id: 'old', text: '同事', origin: 'model' }]));
  rejects(withEvidence([evidence], { ...item, kind: 'confirmed' }));
});

const question = { ...choice, impact: '决定讲解顺序', recommendation: { option: '架构', reason: '先看全貌' } };
const candidates = {
  draft: { kind: 'draft', brief, body: '请讲解项目。', assumptions: [] },
  clarify: { kind: 'clarify', brief, questions: [question] },
  reviewed: { kind: 'reviewed', brief, reason: '没有新的分歧' },
};
const parse = (request, value) => draft.parseDraftTurnResult(JSON.stringify(value), request);
const mismatch = { ok: false, code: 'schema-mismatch' };

test('改写澄清的真实摘要可连续回传；采纳后下一次反馈有独立 ID', () => {
  const first = { ...base, action: 'revise', revision };
  const result = { ...candidates.clarify, brief: { ...brief, items: [{ kind: 'preference', text: '精简', sourceIds: ['f1'] }] } };
  const parsed = parse(first, result);
  assert.deepEqual(parsed, { ok: true, value: result });
  const next = { ...reply([answer]), revision, input: { ...input, brief: parsed.value.brief } };
  accepts(next);
  const second = parse(next, { ...result, questions: [{ type: 'text', question: '谁读？', impact: '篇幅' }] });
  assert.equal(second.ok, true);
  accepts({ ...reply([{ id: 'q2', type: 'text', question: '谁读？', text: '同事' }]), revision, input: { ...input, brief: second.value.brief } });
  rejects({ ...next, revision: { ...revision, id: 'f2' } });
  const adopted = { ...first, input: { ...next.input, evidence: [{ id: 'f1', origin: 'feedback', text: '精简' }] } };
  rejects(adopted);
  accepts({ ...adopted, revision: { ...revision, id: 'f2' } });
});

test('修正提交需要被替代来源，生效投影不重发旧值；固定 ID 不可冒用', () => {
  const active = { id: 'c1', origin: 'correction', text: 'Vue' };
  const req = { ...withInput({ evidence: [active] }), action: 'regenerate', mode: 'direct' };
  accepts(req);
  accepts({ ...req, input: { ...req.input, evidence: [{ ...active, replaces: { id: 'old', quote: 'React' } }] } });
  const result = id => ({ ...candidates.draft, brief: { ...brief, items: [{ text: 'Vue', sourceIds: [id], kind: 'preference' }] } });
  assert.equal(parse(req, result('c1')).ok, true);
  assert.deepEqual(parse(req, result('old')), mismatch);
  const evidence = Array.from({ length: 128 }, (_, i) => ({ ...active, id: `e${i}` }));
  const noExecutor = entries => ({ ...base, input: { idea: '项目', evidence: entries } });
  accepts(noExecutor(evidence));
  rejects(noExecutor([...evidence, active]), limit);
  rejects(noExecutor([{ ...active, id: 'executor' }, ...evidence]));
});

test('仅原样重问被拒，展示快照另行比对，不能自报新选项并选中', () => {
  const changed = { ...choice, options: ['部署', '维护'] };
  const candidate = { ...candidates.clarify, questions: [{ ...changed, impact: '范围' }] };
  assert.equal(parse(reply([answer]), candidate).ok, true);
  const shown = [{ ...question, id: 'q1' }];
  assert.equal(draft.matchesDraftQuestions([answer], shown), true);
  assert.equal(draft.matchesDraftQuestions([{ ...answer, ...changed, selected: ['部署'] }], shown), false);
  assert.equal(draft.matchesDraftQuestions([{ ...answer, id: 'q3' }], shown), false);
});
for (const [action, delta, smart, direct] of [
  ['start', {}, ['draft', 'clarify'], ['draft']],
  ['answer', { turn: reply([{ ...answer, question: '谁读？' }]).turn, revision }, ['draft', 'clarify', 'reviewed'], ['draft']],
  ['correct', { correction }, ['clarify', 'reviewed'], null],
  ['explore', { body: '旧稿', basis: brief }, ['clarify', 'reviewed'], null],
  ['revise', { revision }, ['draft', 'clarify'], ['draft']],
  ['regenerate', {}, null, ['draft']],
]) {
  for (const [mode, allowed] of Object.entries({ smart, direct })) test(`${action} + ${mode} → ${allowed ?? '非法请求'}`, () => {
    const request = { ...base, action, mode, ...delta };
    if (!allowed) return rejects(request);
    accepts(request);
    for (const [kind, candidate] of Object.entries(candidates)) {
      assert.deepEqual(parse(request, candidate), allowed.includes(kind) ? { ok: true, value: candidate } : mismatch, kind);
    }
  });
}

test('不交付原样重问、伪造推荐、模型编号、缺字段或夹带正文；错误不回显候选', () => {
  const clarify = questions => ({ ...candidates.clarify, questions });
  const free = { type: 'text', question: '谁读？', impact: '决定术语' };
  const valid = clarify([question, free]);
  assert.deepEqual(parse(base, valid), { ok: true, value: valid });
  assert.deepEqual(parse(reply([answer]), candidates.clarify), mismatch);
  const old = { id: 'q0', origin: 'answer', ...choice, selected: ['架构'], text: '架构' };
  assert.deepEqual(parse({ ...base, input: { ...input, evidence: [old] } }, candidates.clarify), mismatch);
  assert.deepEqual(draft.parseDraftTurnResult('secret', base), mismatch);
  for (const questions of [[], [free, free], [question, free, { ...free, question: '何时读？' }], [{ ...free, id: 'q1' }],
    [{ ...free, options: [] }], [{ ...free, recommendation: question.recommendation }], [{ ...free, impact: '' }],
    [{ ...question, options: ['架构'] }], [{ ...question, options: ['架构', ' 架构'] }],
    [{ ...question, options: ['架构', 'a', 'b', 'c', 'd'] }], [{ ...question, type: 'secret' }],
    [{ ...question, recommendation: { option: 'secret', reason: '推荐' } }],
    [{ ...question, recommendation: { option: '架构' } }]]) assert.deepEqual(parse(base, clarify(questions)), mismatch);
  for (const bad of [{ ...candidates.reviewed, body: 'secret' }, { ...candidates.reviewed, reason: '' },
    { ...candidates.draft, assumptions: null }, { ...candidates.draft, missingInputs: [''] },
    { ...candidates.draft, toVerify: 'secret' }, { ...candidates.draft, body: '' }, { ...candidates.draft, understanding: 'secret' },
    { ...candidates.draft, brief: { ...brief, stage: 'secret' } }, { kind: 'secret' }]) assert.deepEqual(parse(reply([answer]), bad), mismatch);
});

test('候选只可引用本次输入和增量，不能冒充确认或自行创建来源', () => {
  const item = { text: '看入口', kind: 'quote', quote: '特别关注入口', sourceIds: ['q1'] };
  const result = entry => ({ ...candidates.draft, brief: { ...brief, items: [entry] } });
  for (const bad of [{ ...item, sourceIds: ['absent'] }, { ...item, sourceIds: [] }, { ...item, sourceIds: ['q1', 'q1'] },
    { ...item, confirmed: true }, { ...item, kind: 'confirmed' }, { ...item, quote: undefined }]) {
    assert.deepEqual(parse(reply([answer]), result(bad)), mismatch);
  }
  for (const [request, id] of [[reply([answer]), 'q1'], [{ ...base, action: 'revise', revision }, 'f1'], [base, 'idea']]) {
    const candidate = result({ ...item, sourceIds: [id], quote: id === 'q1' ? item.quote : id === 'f1' ? revision.feedback : input.idea });
    assert.deepEqual(parse(request, candidate), { ok: true, value: candidate });
  }
});

test('检查只带最小依据，增强只带目标与正文；请求错误仍不进入模型', () => {
  const check = { target, body: '当前稿', basis: { idea: input.idea, evidence: [{ id: 'e', origin: 'requirement', text: '只读' }], brief } };
  assert.deepEqual(draft.readDraftCheckRequest(check), { ok: true, value: check });
  for (const extra of [{ chat: [chat] }, { references: [reference] }, { sources: [source] }, { history: [] }]) {
    assert.deepEqual(draft.readDraftCheckRequest({ ...check, basis: { ...check.basis, ...extra } }), { ok: false, code: 'invalid-input' });
  }
  assert.deepEqual(draft.readDraftCheckRequest({ ...check, extra: true }), { ok: false, code: 'invalid-input' });
  const refine = { target, body: '当前稿' };
  assert.deepEqual(draft.readDraftRefineRequest(refine), { ok: true, value: refine });
  for (const extra of [{ input }, { history: [] }, { tags: ['x'] }, { body: ' ' }]) {
    assert.deepEqual(draft.readDraftRefineRequest({ ...refine, ...extra }), { ok: false, code: 'invalid-input' });
  }
});
