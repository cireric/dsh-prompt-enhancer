// Historical observations only. Never import the working tree's implementation.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const commit = '860d7602e5045af6fcbb78f10c92ddb664213fae';
const root = mkdtempSync(join(tmpdir(), 'draft-baseline-'));
try {
  const archive = execFileSync('git', ['archive', commit, 'src', 'package.json'], { maxBuffer: 8 << 20 });
  execFileSync('tar', ['-xf', '-', '-C', root], { input: archive });
  const modules = resolve(process.env.DRAFT_MODULES ?? 'node_modules');
  const manifest = join(modules, '@deepseek-ai/dsh-llm/package.json');
  const { version } = JSON.parse(readFileSync(manifest, 'utf8'));
  assert.equal(version, '0.3.0-rc.5', `Unexpected dsh-llm ${version}`);
  symlinkSync(modules, join(root, 'node_modules'), 'junction');
  process.env.DSH_HOME = root;
  globalThis.__DEV__ = false;
  const load = path => import(pathToFileURL(join(root, 'src', path)));
  const ai = await load('host/ai.ts');
  const { readDraftRequest } = await load('host/draft.ts');
  const { createDraftSession, prepareDraftGeneration, generateDraft, editDraftSession } = await load('client/utils/draft-session.ts');
  const { requestComposerApplication, confirmDraftApplication } = await load('client/utils/composer-application.ts');
  const settings = { aiProvider: 'fake', aiModel: 'shared' };
  const systems = [], calls = [], steps = [];
  const queue = [];
  function bind(receiver) {
    return ai.registerLlm({
      listProviders: () => [{ id: 'fake' }], listModels: async () => [{ id: 'shared' }],
      resolveModelInfo: async () => ({ reasoning: { efforts: [{ id: 'off' }] } }),
      async *stream({ system, signal: _signal, ...options }) {
        if (!systems.includes(system)) systems.push(system);
        const reply = queue.shift();
        const messages = options.messages.map(({ id: _id, ...message }) => message);
        calls.push({ receiver, systemIndex: systems.indexOf(system), options: { ...options, messages }, reply });
        yield { type: 'text-delta', index: 0, text: JSON.stringify(reply) };
        yield { type: 'finish', reason: { kind: 'stop' } };
      },
    });
  }
  const draft = body => ({ kind: 'draft', body, assumptions: [] });
  const field = (s, field, value) => editDraftSession(s, { type: 'field', field, value });
  async function run(name, session, action, ...replies) {
    const request = prepareDraftGeneration(session, action);
    assert.ok(request);
    queue.push(...replies);
    const start = calls.length;
    let outcome, cacheHit = false;
    const next = await generateDraft(session, request, new AbortController().signal, async (raw, signal) => {
      const input = readDraftRequest(raw);
      assert.ok(input);
      outcome = await ai.draftPromptCore(input, settings, event => { if (event === 'cache-hit') cacheHit = true; }, signal);
      if (!outcome.ok) throw outcome;
      return outcome.value;
    }).catch(error => {
      if (error !== outcome) throw error;
    });
    assert.equal(queue.length, 0, name);
    steps.push({ name, request, calls: calls.slice(start), cacheHit, outcome, editor: next?.body ?? session.body });
    return next ?? session;
  }
  bind('A');
  const idea = field(createDraftSession('为展览写导语'), 'executor', '普通聊天，无联网工具');
  const context = editDraftSession(field(idea, 'references', '背景：陶艺展'), {
    type: 'searched', search: { status: 'found', sources: [{ url: 'https://example.invalid/art', title: '合成展讯', snippet: '陶艺专题' }] },
  });
  const direct = await run('直接出稿', context, 'generate', draft('写展览导语。'));
  const question = { kind: 'clarify', questions: [{ question: '面向谁？', options: ['教师', '学生'] }] };
  const asked = await run('追问', createDraftSession('策划讲座'), 'generate', question);
  const filled = editDraftSession(asked, { type: 'answer', index: 0, value: '学生' });
  await run('回答', filled, 'generate', draft('策划学生讲座。'));
  await run('跳过已填答案', filled, 'skip', draft('策划讲座，先确认受众。'));
  const edited = field(field(direct, 'body', '为陶艺展写导语。'), 'feedback', '精简');
  const revised = await run('改写', edited, 'revise', draft('写陶艺展导语。'));
  const manual = field(revised, 'body', '为陶艺展写简短导语。');
  const invalid = { ...draft('导语'), assumptions: ['周末开展'] };
  const failed = await run('改写失败', field(manual, 'feedback', '更短'), 'revise', invalid, question);
  const canceled = await generateDraft(edited, prepareDraftGeneration(edited, 'revise'), AbortSignal.abort(), assert.fail);
  assert.equal(canceled, undefined);
  const old = { body: failed.body, feedback: failed.feedback, canceledReplacement: canceled ?? null };
  const source = { kind: 'draft', composer: direct.composer };
  const submit = { kind: 'submit', text: direct.body };
  const changed = requestComposerApplication(source, '新输入', submit);
  const changedAgain = confirmDraftApplication(changed, '再改');
  const before = { draft: direct.composer, draftRev: 1 }, after = { ...before, draftRev: 3 };
  const sameText = requestComposerApplication({ kind: 'draft', composer: before.draft }, after.draft, submit);
  const readOnly = createDraftSession('只读核对库存，禁止写库');
  await run('核实项追加写库', readOnly, 'generate', { ...draft('只读核对库存，禁止写库。'), toVerify: ['写入数据库以验证库存。'] });
  for (const [name, step] of [['待补项写库', '写入数据库。'], ['否定', '不要写入数据库。'], ['索取', '请提供日志。'], ['等价', '仅作只读查询。']]) {
    await run(name, createDraftSession(`只读核对库存，禁止写库（批次 ${name}）`), 'generate',
      { ...draft('只读核对库存，禁止写库。'), missingInputs: [step] });
  }
  const release = bind('B');
  const shared = createDraftSession('整理航线');
  await run('B 首次', shared, 'generate', draft('B 的航线稿'));
  release();
  await run('恢复 A 同输入', shared, 'generate');
  await run('恢复 A 新输入', createDraftSession('整理陆路'), 'generate', draft('A 的陆路稿'));
  console.log(JSON.stringify({ commit, settings, systems, steps, old, changed, changedAgain, before, after, sameText, realModel: '未测' }, null, 2));
} finally {
  rmSync(root, { recursive: true, force: true });
}
