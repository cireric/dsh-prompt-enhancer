// P0：只加载官方 Runtime 与进程内假 Adapter，不加载用户配置或真实提供方。
import assert from 'node:assert/strict';
import test from 'node:test';
import { Context } from '@deepseek-ai/cordis';
import LlmRuntime, { LlmAdapter } from '@deepseek-ai/dsh-llm';

const target = { provider: 'probe', model: 'same' };

test('02：同名注册前后对比预览、准备与实际接收方', async () => {
  const ctx = new Context();
  await ctx.plugin(LlmRuntime);
  const received = [];
  let events = 0;
  ctx.on('llm/adapters-updated', () => { events++; });
  class Probe extends LlmAdapter {
    constructor(connection) { super(); this.connection = connection; }
    async resolveModel() {
      return { provider: target.provider, id: target.model, name: 'Same', context: { contextWindow: 8192 } };
    }
    async *stream() {
      received.push(this.connection);
      yield { type: 'finish', reason: { kind: 'stop' } };
    }
  }
  const preview = async () => [ctx.llm.listProviders(), await ctx.llm.resolveModelInfo(target.provider, target.model)];
  const register = adapter => ctx.llm.registerAdapter([target.provider], adapter);
  const dispatch = async call => {
    const result = await Array.fromAsync(call.stream({ ...call.config, messages: [] }));
    assert.equal(result.at(-1).reason.kind, 'stop');
  };
  const releaseA = register(new Probe('A'));
  const initial = await preview();
  const before = events;
  releaseA();
  const releaseB = register(new Probe('B'));
  assert.equal(events - before, 2);
  assert.deepEqual(await preview(), initial);
  const prepared = await ctx.llm.prepareCall(target);
  assert.equal(prepared.context.contextWindow, 8192);
  releaseB();
  const adapter = new Probe('C');
  const releaseC = register(adapter);
  await dispatch(prepared);
  assert.deepEqual(received, ['B']);
  const current = await ctx.llm.prepareCall(target);
  const count = events;
  adapter.connection = 'D';
  await dispatch(current);
  // 基类只固定注册；故意不捕获连接的反例，不代表内置 Adapter。
  assert.deepEqual(received, ['B', 'D']);
  assert.equal(events, count);
  assert.deepEqual(await preview(), initial);
  releaseC();

  class SnapshotProbe extends Probe {
    async prepareCall() {
      const fixed = new Probe(this.connection);
      return fixed.prepareCall(target.provider, target.model);
    }
  }
  const snapshot = new SnapshotProbe('E');
  const release = register(snapshot);
  const seen = events;
  assert.deepEqual(await preview(), initial);
  snapshot.connection = 'F';
  const fixed = await ctx.llm.prepareCall(target);
  snapshot.connection = 'G';
  await dispatch(fixed);
  await dispatch(await ctx.llm.prepareCall(target));
  assert.deepEqual(received, ['B', 'D', 'F', 'G']);
  assert.equal(events, seen);
  release();
});
