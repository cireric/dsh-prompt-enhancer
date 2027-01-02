import { registerLlm } from "../../src/host/ai.ts";

export function readyTarget(host) {
  const status = host?.draft?.status();
  return status?.status === "ready" ? status.target : undefined;
}

export function authCall(host, target = readyTarget(host), material) {
  const res = host?.draft?.authorize(target, material);
  return res?.ok ? res.call : undefined;
}

// 仅合成 Adapter：连接由测试控制，代次与实际替换同步递增。rc.5 不提供该保证。
export function bindDraft(runtime, host = {}, revision = () => 1) {
  host.config ??= { aiProvider: "fake", aiModel: "fake-chat" };
  const release = registerLlm({
    async prepareCall(route, signal, configure) {
      const info = await runtime.resolveModelInfo?.(route.provider, route.model, signal);
      const config = { ...route, ...configure({ temperature: route.temperature }, info ?? {}) };
      return { config, stream: runtime.stream.bind(runtime) };
    },
    ...runtime,
  }, host, revision);
  return {
    host,
    release,
    target: () => readyTarget(host),
    call: () => authCall(host, readyTarget(host), "non-revocable"),
  };
}
