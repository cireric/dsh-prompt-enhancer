/**
 * HTTP 传输层的 interface 测试：请求描述 → fetch 调用 → 信封 / 错误。
 * 只测传输语义，不测任何业务端点。
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { request, ApiError } from "../src/client/utils/http.ts";
import { API_PREFIX } from "../src/types.ts";

function stubFetch(handler) {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return handler(url, init);
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

function jsonRes(body, status = 200) {
  return { status, ok: status >= 200 && status < 300, json: async () => body };
}

test("成功信封：返回 data，路径带 API_PREFIX，body 序列化并带 Content-Type", async () => {
  const stub = stubFetch(() => jsonRes({ ok: true, data: { value: 1 } }));
  try {
    const data = await request({ method: "POST", path: "/x", body: { a: 1 } });
    assert.deepEqual(data, { value: 1 });
    assert.equal(stub.calls[0].url, API_PREFIX + "/x");
    assert.equal(stub.calls[0].init.method, "POST");
    assert.equal(stub.calls[0].init.body, '{"a":1}');
    assert.deepEqual(stub.calls[0].init.headers, { "Content-Type": "application/json" });
  } finally {
    stub.restore();
  }
});

test("无 body：不设 body / headers；cache 选项原样传给 fetch", async () => {
  const stub = stubFetch(() => jsonRes({ ok: true, data: [] }));
  try {
    await request({ method: "GET", path: "/x", cache: "no-store" });
    assert.equal(stub.calls[0].init.body, undefined);
    assert.equal(stub.calls[0].init.headers, undefined);
    assert.equal(stub.calls[0].init.cache, "no-store");
  } finally {
    stub.restore();
  }
});

test("旧形字符串错误：ApiError 带 status 与服务端文案", async () => {
  const stub = stubFetch(() => jsonRes({ ok: false, error: "提示词不存在" }, 404));
  try {
    await assert.rejects(request({ method: "GET", path: "/x" }), (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 404);
      assert.equal(error.message, "提示词不存在");
      assert.equal(error.code, undefined);
      return true;
    });
  } finally {
    stub.restore();
  }
});

test("AI 结构化错误：code / message 进入 ApiError；409 冲突凭据被保留", async () => {
  const stub = stubFetch(() => jsonRes({
    ok: false,
    error: { code: "timeout", message: "collect abort", conflict: { name: "skill-a", token: "t" } },
  }, 409));
  try {
    await assert.rejects(request({ method: "POST", path: "/x" }), (error) => {
      assert.equal(error.code, "timeout");
      assert.equal(error.message, "collect abort");
      assert.deepEqual(error.skillConflict, { name: "skill-a", token: "t" });
      return true;
    });
  } finally {
    stub.restore();
  }
});

test("响应不是 JSON：ApiError 带 HTTP status", async () => {
  const stub = stubFetch(() => ({ status: 502, ok: false, json: async () => { throw new SyntaxError("boom"); } }));
  try {
    await assert.rejects(request({ method: "GET", path: "/x" }), (error) => {
      assert.equal(error.status, 502);
      assert.match(error.message, /响应不是合法 JSON/);
      return true;
    });
  } finally {
    stub.restore();
  }
});

test("探测超时：TimeoutError 被换成带 probe 标记的 ApiError；非探测路径原样上抛", async () => {
  const timeout = () => new DOMException("The operation timed out.", "TimeoutError");
  let stub = stubFetch(() => { throw timeout(); });
  try {
    await assert.rejects(
      request({ method: "GET", path: "/ai/providers", timeoutMs: 15_000, probe: true }),
      (error) => {
        assert.ok(error instanceof ApiError);
        assert.equal(error.probe, true);
        assert.equal(error.status, 0);
        return true;
      },
    );
  } finally {
    stub.restore();
  }

  stub = stubFetch(() => { throw timeout(); });
  try {
    await assert.rejects(request({ method: "GET", path: "/x", timeoutMs: 15_000 }), (error) => {
      assert.equal(error instanceof ApiError, false, "非探测路径不得换壳");
      assert.equal(error.name, "TimeoutError");
      return true;
    });
  } finally {
    stub.restore();
  }
});

test("探测路径主动取消：callerSignal.abort() 抛出 AbortError，不误报探测超时", async () => {
  const controller = new AbortController();
  const stub = stubFetch((_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  }));
  try {
    const pending = request({ method: "GET", path: "/ai/draft/target", timeoutMs: 15_000, probe: true, signal: controller.signal });
    controller.abort();
    await assert.rejects(pending, (error) => {
      assert.equal(error instanceof ApiError, false, "主动取消不得转换成探测超时 ApiError");
      assert.equal(error.name, "AbortError");
      return true;
    });
  } finally {
    stub.restore();
  }
});

test("timeoutMs 与调用方 signal 合并成同一个 signal", async () => {
  const stub = stubFetch(() => jsonRes({ ok: true, data: null }));
  const controller = new AbortController();
  try {
    await request({ method: "POST", path: "/x", signal: controller.signal, timeoutMs: 10_000 });
    const signal = stub.calls[0].init.signal;
    assert.ok(signal instanceof AbortSignal);
    assert.equal(signal.aborted, false);
  } finally {
    stub.restore();
  }
});
