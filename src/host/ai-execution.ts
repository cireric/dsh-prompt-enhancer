/**
 * 候选执行模块：一次「能力调用」的全部编排。
 *
 * 一个 interface：`run(请求, 验收, 策略)` → 「成功值 | 失败形态」。
 * implementation 负责：候选发现、总预算、全局串行、诊断重试、多轮、逐候选验收、结果缓存。
 *
 * 设计约束：
 * - **验收先于记录**：只有 `accept` 通过才算 `candidate-accepted`；否则记 `candidate-rejected`
 *   并换下一个候选。这条约定只能有一份实现（两次回归都出在复制体上）。
 * - **策略是参数**：轮数 / 诊断 / 缓存由调用方声明；数值（预算、单次上限、输出上限）由预设给，
 *   能力层不需要记住 D10 的三个数字。
 * - **不 import store / settings**：配置由调用方按次传入，模块只依赖注入的 runtime + 缓存端口。
 * - **缓存回写看 epoch**：目录刷新（设置变更）与绑定切换后，在途请求不得把旧结果写回缓存；
 *   这里用「本次调用开始时的目录 epoch」判断，不再依赖对象同一性。
 *
 * 本模块不 import 宿主能力（cordis / store），可用假 runtime 在 node --test 下直接验证。
 */
import { BlockAssembler, createUserMessage } from "@deepseek-ai/dsh-llm";
import type { GenerateOptions, LlmModelInfo, LlmRuntime } from "@deepseek-ai/dsh-llm";
import { waitForSignal } from "./abort.ts";
import {
  AI_ATTEMPT_TIMEOUT_MS,
  AI_TOTAL_BUDGET_MS,
  STRUCTURED_AI_TOTAL_BUDGET_MS,
  attemptTimeoutMs,
  remainingMs,
  startAiBudget,
  type AiBudget,
} from "./ai-budget.ts";
import { hashCacheKey } from "./ai-cache.ts";
import {
  attemptFailure,
  withDiagnosticRetry,
  type AiAttempt,
  type AiErrorCode,
  type AiFailure,
  type AiOutcome,
  type DiagnosisExpectation,
} from "./ai-errors.ts";
import { safeErrorCode, safeFailureCode, type ReviewTrace } from "./review-trace.ts";
import type { PluginSettings } from "../types.ts";

/** 一条候选路由（provider + model）。 */
export interface AiRoute {
  provider: string;
  model: string;
}

/** 两个 ID 都可能含斜杠，展示名不能用来判等。 */
function routeIdentity({ provider, model }: AiRoute): string {
  return JSON.stringify([provider, model]);
}

/** 结果缓存端口（生产是 `aiResultCache`）。 */
export interface ResultCache {
  get(key: string): unknown;
  set(key: string, value: unknown): void;
}

export interface AiExecutionDeps {
  runtime: LlmRuntime;
  cache: ResultCache;
  log: (message: string) => void;
  /** 本实例是否仍是当前绑定：在途请求回写缓存前复核。 */
  isActive?: () => boolean;
}

/** 一次能力调用的输入：system + 用户输入（字符串或 JSON 对象）+ 本次配置。 */
export interface AiCallRequest {
  system: string;
  input: string | object;
  settings: PluginSettings;
}

/** 调用形态：数值由预设给，语义由策略开关给。 */
export type CallPreset = "text" | "structured";

interface RestrictedRoute {
  route: AiRoute;
  current(): boolean;
  allowDiagnosis: boolean;
}

export interface CallPolicy {
  restricted?: RestrictedRoute;
  preset: CallPreset;
  /** 输出上限；缺省取预设（text 2048 / structured 4096）。D21：检查报告用 2048。 */
  maxTokens?: number;
  /** 完整扫过候选清单的次数，默认 1。 */
  rounds?: number;
  /** 是否在整层候选轮询外再做一次诊断重试，默认 true。 */
  diagnosis?: boolean;
  /** 是否读写结果缓存，默认 true。 */
  cache?: boolean;
}

/** 内容验收：拿到模型文本，返回成功值或失败形态（可向本次候选的 trace 记细节）。 */
export type AcceptResult<T> = { value: T } | { failure: AiFailure };
export type Accept<T> = (text: string, trace: ReviewTrace) => AcceptResult<T>;

export interface AiCallOptions {
  /** 注入预算（测试用）：缺省按预设新开一份。 */
  budget?: AiBudget;
  trace?: ReviewTrace;
  signal?: AbortSignal;
}

export interface CandidateExecution {
  run<T>(
    request: AiCallRequest,
    accept: Accept<T>,
    policy: CallPolicy,
    options?: AiCallOptions,
  ): Promise<AiOutcome<T>>;
  /** 让本实例的模型目录缓存失效（设置变更 / 绑定切换时调用）。 */
  clearCatalog(): void;
}

const PRESETS = {
  text: {
    totalMs: AI_TOTAL_BUDGET_MS,
    attemptMs: AI_ATTEMPT_TIMEOUT_MS,
    maxTokens: 2048,
    preferReasoningOff: false,
  },
  structured: {
    totalMs: STRUCTURED_AI_TOTAL_BUDGET_MS,
    attemptMs: 180_000,
    maxTokens: 4096,
    preferReasoningOff: true,
  },
} as const;

/** 模型目录缓存 TTL（实例私有）。 */
const ROUTE_CACHE_TTL_MS = 30_000;
// 部分适配器无法关闭推理，推理与正文会共用 maxTokens。
const STRUCTURED_MAX_TOKENS_WITH_REASONING = 8192;

/** 全局串行锁：同一进程同一时刻只允许一个 LLM 调用（跨实例共享，避免多实例并发打爆额度）。 */
let llmQueue: Promise<unknown> = Promise.resolve();

function withLlmLock<T>(task: () => Promise<T>): Promise<T> {
  const next = llmQueue.then(task, task);
  llmQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

interface CandidateSuccess<T> {
  ok: true;
  text: string;
  route: AiRoute;
  value: T;
}

interface AttemptOptions {
  restricted?: RestrictedRoute;
  maxTokens: number;
  attemptLimitMs: number;
  preferReasoningOff: boolean;
  trace?: ReviewTrace;
  signal: AbortSignal;
}

/** 构造候选执行模块。每个 LLM 绑定一个实例；实例持有自己的模型目录与 epoch。 */
export function createCandidateExecution(deps: AiExecutionDeps): CandidateExecution {
  const { runtime, cache, log } = deps;
  let catalog = new Map<string, { ts: number; models: readonly LlmModelInfo[] }>();
  let catalogEpoch = 0;

  /** 预算总闸：到期或调用方取消时停止等待与后续尝试。 */
  async function withAiBudget<T>(
    budget: AiBudget,
    callerSignal: AbortSignal | undefined,
    trace: ReviewTrace | undefined,
    timedOut: T,
    run: (signal: AbortSignal) => Promise<T>,
  ): Promise<T> {
    const timeout = () => {
      trace?.("budget-exhausted", { stage: "request" });
      return timedOut;
    };
    callerSignal?.throwIfAborted();
    const left = remainingMs(budget);
    if (left <= 0) return timeout();

    const deadline = new AbortController();
    const signal = callerSignal ? AbortSignal.any([deadline.signal, callerSignal]) : deadline.signal;
    const timer = setTimeout(() => deadline.abort(), left);
    try {
      const result = await waitForSignal(run(signal), signal);
      callerSignal?.throwIfAborted();
      return remainingMs(budget) <= 0 ? timeout() : result;
    } catch (error) {
      callerSignal?.throwIfAborted();
      if (deadline.signal.aborted) return timeout();
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async function discoverModels(
    provider: string, budget: AiBudget, signal: AbortSignal, trace?: ReviewTrace,
  ): Promise<readonly LlmModelInfo[]> {
    signal.throwIfAborted();
    const epoch = catalogEpoch;
    const cached = catalog.get(provider);
    if (cached && Date.now() - cached.ts < ROUTE_CACHE_TTL_MS) {
      trace?.("provider-models", { provider, models: cached.models.length, cached: true });
      return cached.models;
    }
    const left = remainingMs(budget);
    if (left <= 0) return [];
    const limit = new AbortController();
    const lookup = AbortSignal.any([signal, limit.signal]);
    const timer = setTimeout(() => limit.abort(new DOMException("Model catalog lookup timed out", "TimeoutError")),
      Math.min(left, AI_ATTEMPT_TIMEOUT_MS));
    try {
      const models = await waitForSignal(runtime.listModels(provider), lookup);
      lookup.throwIfAborted();
      if (catalogEpoch === epoch && remainingMs(budget) > 0) {
        catalog.set(provider, { ts: Date.now(), models });
      }
      trace?.("provider-models", { provider, models: models.length });
      return models;
    } catch (error) {
      signal.throwIfAborted();
      trace?.("provider-models-failed", { provider, failureCode: safeErrorCode(error) });
      log(`route listModels fail ${provider}`);
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  async function* discoverCandidates(
    settings: PluginSettings, budget: AiBudget, signal: AbortSignal, trace?: ReviewTrace,
  ): AsyncGenerator<AiRoute> {
    const { aiProvider, aiModel } = settings;
    trace?.("routing-start", { provider: aiProvider, model: aiModel });
    // Catalog membership is advisory in the host runtime. Exact configured routes need no catalog lookup.
    const configured = aiProvider && aiModel ? { provider: aiProvider, model: aiModel } : undefined;
    const configuredKey = configured && routeIdentity(configured);
    if (configured) yield configured;

    for (const provider of runtime.listProviders()) {
      signal.throwIfAborted();
      if (remainingMs(budget) <= 0) return;
      const models = await discoverModels(provider.id, budget, signal, trace);
      const pick = models.find((m) => /chat|deepseek/i.test(m.id)) ?? models[0];
      if (!pick) continue;
      const route = { provider: provider.id, model: pick.id };
      if (routeIdentity(route) !== configuredKey) yield route;
    }
  }

  /** 诊断重试复用已发现的候选，不重复请求目录。 */
  function candidateRounds(
    settings: PluginSettings, budget: AiBudget, signal: AbortSignal, trace?: ReviewTrace,
  ) {
    const discovery = discoverCandidates(settings, budget, signal, trace);
    const discovered: AiRoute[] = [];
    return async function* () {
      yield* discovered;
      for (let next = await discovery.next(); !next.done; next = await discovery.next()) {
        discovered.push(next.value);
        yield next.value;
      }
    };
  }

  /**
   * 单次调用：把流式分片拼成纯文本。失败返回结构化失败形态（code + 单行 detail）。
   * - 流抛错 / finish=error 等未归类失败 → `unknown`；
   * - finish=aborted（本次尝试超时到点）或 finish.failure.code === "timeout" → `timeout`；
   * - 调用「成功」但没文本 → `empty-output`。
   */
  async function collectText(
    route: AiRoute,
    system: string,
    content: string,
    timeoutMs: number,
    maxTokens: number,
    trace: ReviewTrace | undefined,
    preferReasoningOff: boolean,
    requestSignal: AbortSignal | undefined,
    restricted?: RestrictedRoute,
  ): Promise<AiAttempt> {
    const deadline = AbortSignal.timeout(timeoutMs);
    const signal = requestSignal ? AbortSignal.any([deadline, requestSignal]) : deadline;
    const started = performance.now();
    const elapsed = () => Math.round(performance.now() - started);
    let reasoningEffort: GenerateOptions["reasoningEffort"];
    let supportsReasoningOff: boolean | undefined;
    let defaultReasoningEffort: string | undefined;
    let prepared;
    if (restricted) {
      try {
        prepared = await waitForSignal(runtime.prepareCall({ provider: route.provider, model: route.model, temperature: 0.4 }, signal,
          (controls, info) => {
            const off = info.reasoning?.efforts.find(({ id }) => id === "off")?.id;
            return off ? { ...controls, reasoningEffort: off, maxTokens }
              : { ...controls, maxTokens: STRUCTURED_MAX_TOKENS_WITH_REASONING };
          }), signal);
      } catch {
        requestSignal?.throwIfAborted();
        return { ok: false, failure: attemptFailure(signal.aborted ? "timeout" : "route", "prepare failed") };
      }
    } else if (preferReasoningOff) {
      try {
        const lookup = runtime.resolveModelInfo?.(route.provider, route.model, signal);
        const modelInfo = lookup && await waitForSignal(lookup, signal);
        const off = modelInfo?.reasoning?.efforts.find(({ id }) => id === "off")?.id;
        supportsReasoningOff = modelInfo === undefined ? undefined : off !== undefined;
        defaultReasoningEffort = safeFailureCode(modelInfo?.reasoning?.defaultEffort);
        reasoningEffort = off;
      } catch (error) {
        trace?.("model-info-failed", { failureCode: safeErrorCode(error) });
        log("review model metadata unavailable");
      }
      requestSignal?.throwIfAborted();
      if (deadline.aborted) {
        trace?.("attempt-deadline", { stage: "model-info", callMs: elapsed() });
        return { ok: false, failure: attemptFailure("timeout", "model metadata lookup timed out") };
      }
      if (!reasoningEffort) maxTokens = STRUCTURED_MAX_TOKENS_WITH_REASONING;
    }
    const options: GenerateOptions = {
      provider: route.provider,
      model: route.model,
      messages: [
        createUserMessage({
          content: [{ type: "text", text: content }],
          source: { kind: "prompt-enhancer" },
        }),
      ],
      system,
      maxTokens,
      ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
      temperature: 0.4,
      ...prepared?.config,
      signal,
    };

    const assembler = new BlockAssembler();
    let firstTextMs: number | undefined;
    let firstReasoningMs: number | undefined;
    let chunks = 0;
    let finishSeen = false;
    const onTimeout = () => trace?.("attempt-deadline", { callMs: elapsed(), chunks, firstTextMs, firstReasoningMs });
    if (restricted && (!prepared || !restricted.current() || signal.aborted
      || options.provider !== route.provider || options.model !== route.model)) {
      return { ok: false, failure: attemptFailure("route", "target unavailable") };
    }
    trace?.("stream-start", {
      timeoutMs, maxTokens: options.maxTokens, temperature: options.temperature, reasoningEffort: options.reasoningEffort, defaultReasoningEffort,
      supportsReasoningOff, modelInfoMs: elapsed(), systemChars: system.length, inputChars: content.length,
      messageCount: options.messages.length,
    });
    if (trace) deadline.addEventListener("abort", onTimeout, { once: true });
    try {
      for await (const chunk of prepared ? prepared.stream(options) : runtime.stream(options)) {
        if (trace) {
          chunks++;
          if (chunk.type === "finish") finishSeen = true;
          if (chunk.type === "text-delta" && firstTextMs === undefined) firstTextMs = elapsed();
          if (chunk.type === "reasoning-delta" && firstReasoningMs === undefined) firstReasoningMs = elapsed();
        }
        requestSignal?.throwIfAborted();
        assembler.push(chunk);
      }
    } catch (e) {
      requestSignal?.throwIfAborted();
      const code = signal.aborted ? "timeout" : "unknown";
      const detail = "LLM stream threw before completion";
      trace?.("stream-threw", {
        callMs: elapsed(), chunks, firstTextMs, firstReasoningMs, deadlineAborted: signal.aborted,
        failureCode: safeErrorCode(e),
      });
      log(detail);
      return { ok: false, failure: attemptFailure(code, detail) };
    } finally {
      if (trace) deadline.removeEventListener("abort", onTimeout);
    }
    requestSignal?.throwIfAborted();

    const finish = assembler.finish;
    const failure = "failure" in finish ? finish.failure : undefined;
    const failureCode = safeFailureCode(failure?.code);
    const text = assembler
      .blocks()
      .filter((b) => b.type === "text")
      .map((b) => b.text ?? "")
      .join("")
      .trim();
    trace?.("stream-end", {
      callMs: elapsed(), chunks, firstTextMs, firstReasoningMs, deadlineAborted: signal.aborted,
      finish: finishSeen ? finish.kind : "missing", failureCode, providerStatus: failure?.status,
      textChars: text.length, outputTokens: assembler.usage?.outputTokens,
    });

    if (deadline.aborted || (finish.kind !== "stop" && finish.kind !== "max-tokens")) {
      const timedOut = deadline.aborted || finish.kind === "aborted" || failureCode?.toUpperCase() === "TIMEOUT";
      const code: AiErrorCode = timedOut ? "timeout" : "unknown";
      const detail = restricted ? code : `collect abort ${finish.kind}${failureCode ? ` (${failureCode})` : ""} ${route.provider}/${route.model}`;
      log(detail);
      return { ok: false, failure: attemptFailure(code, detail) };
    }

    if (!text) {
      const detail = restricted ? "empty-output" : `collect empty ${route.provider}/${route.model}`;
      log(detail);
      return { ok: false, failure: attemptFailure("empty-output", detail) };
    }
    if (finish.kind === "max-tokens") {
      return { ok: false, failure: attemptFailure("schema-mismatch", "输出达到长度上限，正文可能不完整，请完整、精炼地重新输出。") };
    }
    log(`collect done ${assembler.finish.kind} ${text.length}`);
    return { ok: true, text };
  }

  /** 按候选顺序轮询，第一个通过验收的结果即采用；全部失败返回最后一次的失败形态。 */
  async function attemptAllCandidates<T>(
    system: string,
    content: string,
    candidates: AsyncIterable<AiRoute>,
    budget: AiBudget,
    accept: Accept<T>,
    { maxTokens, attemptLimitMs, preferReasoningOff, trace, signal, restricted }: AttemptOptions,
  ): Promise<CandidateSuccess<T> | Extract<AiAttempt, { ok: false }>> {
    let index = 0;
    let lastFailure = attemptFailure("route", "fallback: no candidates");
    for await (const route of candidates) {
      signal.throwIfAborted();
      const candidate = ++index;
      const traceAttempt: ReviewTrace | undefined = trace && ((event, fields) =>
        trace(event, { candidate, provider: route.provider, model: route.model, ...fields }));
      if (attemptTimeoutMs(budget, Date.now(), attemptLimitMs) === 0) break;

      if (!restricted) log(`fallback try ${route.provider}/${route.model}`);
      const queued = performance.now();
      traceAttempt?.("queue-enter", { remainingMs: remainingMs(budget) });
      const attempt = await withLlmLock(async (): Promise<AiAttempt> => {
        signal.throwIfAborted();
        const queueMs = Math.round(performance.now() - queued);
        const timeoutAfterQueue = attemptTimeoutMs(budget, Date.now(), attemptLimitMs);
        traceAttempt?.("queue-exit", { queueMs, remainingMs: remainingMs(budget) });
        if (timeoutAfterQueue === 0) {
          traceAttempt?.("budget-exhausted", { stage: "after-queue" });
          return { ok: false, failure: attemptFailure("timeout", "ai budget exhausted") };
        }
        if (restricted && !restricted.current()) return { ok: false, failure: attemptFailure("route", "target unavailable") };
        return collectText(route, system, content, timeoutAfterQueue, maxTokens, traceAttempt, preferReasoningOff, signal, restricted);
      });
      signal.throwIfAborted();
      if (restricted && !restricted.current()) return { ok: false, failure: attemptFailure("route", "target unavailable") };
      if (attempt.ok) {
        const decoded = accept(attempt.text, traceAttempt ?? (() => {}));
        if ("value" in decoded) {
          if (!restricted) log(`fallback use ${route.provider}/${route.model}`);
          traceAttempt?.("candidate-accepted");
          return { ok: true, text: attempt.text, route, value: decoded.value };
        }
        lastFailure = decoded.failure;
      } else {
        lastFailure = attempt.failure;
      }
      traceAttempt?.("candidate-rejected", { code: lastFailure.code });
    }
    if (remainingMs(budget) <= 0) lastFailure = attemptFailure("timeout", "ai budget exhausted");
    return { ok: false, failure: lastFailure };
  }

  return {
    async run<T>(
      request: AiCallRequest,
      accept: Accept<T>,
      policy: CallPolicy,
      options: AiCallOptions = {},
    ): Promise<AiOutcome<T>> {
      const preset = PRESETS[policy.preset];
      const budget = options.budget ?? startAiBudget(preset.totalMs);
      const { restricted } = policy;
      const trace: ReviewTrace | undefined = restricted && options.trace ? (event, fields) => {
        const safe = Object.entries(fields ?? {}).filter(([key, value]) =>
          typeof value === "number"
          || key === "code"
          || key === "result"
          || (key === "reason" && typeof value === "string" && safeFailureCode(value) === value));
        options.trace?.(event, Object.fromEntries(safe));
      } : options.trace;
      const signal = options.signal;
      const maxTokens = policy.maxTokens ?? preset.maxTokens;
      const rounds = restricted ? 1 : Math.max(1, policy.rounds ?? 1);
      const useCache = !restricted && policy.cache !== false;
      const useDiagnosis = (!restricted || restricted.allowDiagnosis) && policy.diagnosis !== false;

      return withAiBudget<AiOutcome<T>>(budget, signal, trace, { ok: false, code: "timeout" }, async (requestSignal) => {
        const epoch = catalogEpoch;
        if (restricted && !restricted.current()) return { ok: false, code: "route" };
        const candidates = restricted ? async function* () { yield restricted.route; }
          : candidateRounds(request.settings, budget, requestSignal, trace);
        const primary = (await candidates().next()).value;
        requestSignal.throwIfAborted();
        if (!primary) return { ok: false, code: "route" };

        const user = typeof request.input === "string" ? request.input : JSON.stringify(request.input);
        const primaryKey = routeIdentity(primary);
        const key = hashCacheKey({
          system: request.system,
          user,
          route: primaryKey,
        });
        if (useCache) {
          const hit = cache.get(key);
          if (hit !== undefined) {
            const label = `${primary.provider}/${primary.model}`;
            trace?.("cache-hit", { primaryRoute: label });
            log(`ai-cache hit ${key} (${label})`);
            return { ok: true, value: hit as T };
          }
        }

        const expectation: DiagnosisExpectation = typeof request.input === "string" ? "text" : "json";
        let last: AiFailure = attemptFailure("route", "fallback: no candidates");
        // 轮次按「候选扫盘」计数：首扫 = 1，诊断重试 = 下一轮（与旧的 round 语义一致）。
        let sweepIndex = 0;

        for (let round = 1; round <= rounds; round++) {
          if (attemptTimeoutMs(budget, Date.now(), preset.attemptMs) === 0) return { ok: false, code: "timeout" };
          const sweep = (diagnosis?: string) => {
            const traceRound = ++sweepIndex;
            trace?.("round-start", { round: traceRound, remainingMs: remainingMs(budget) });
            const roundTrace: ReviewTrace | undefined = trace && ((event, fields) => trace(event, { round: traceRound, ...fields }));
            const content = !diagnosis ? user : typeof request.input === "string"
              ? `${user}\n\n${diagnosis}`
              : JSON.stringify({ ...(request.input as Record<string, unknown>), retryDiagnosis: diagnosis });
            return attemptAllCandidates<T>(request.system, content, candidates(), budget, accept, {
              maxTokens,
              restricted,
              attemptLimitMs: preset.attemptMs,
              preferReasoningOff: preset.preferReasoningOff,
              trace: roundTrace,
              signal: requestSignal,
            });
          };
          const result = useDiagnosis
            ? await withDiagnosticRetry(sweep, expectation)
            : await sweep();
          requestSignal.throwIfAborted();
          if (restricted && !restricted.current()) return { ok: false, code: "route" };
          if (result.ok) {
            if (useCache && routeIdentity(result.route) === primaryKey
              && catalogEpoch === epoch && remainingMs(budget) > 0 && (deps.isActive?.() ?? true)) {
              cache.set(key, result.value);
            }
            return { ok: true, value: result.value };
          }
          last = "failure" in result ? result.failure : { code: result.code, detail: result.detail };
          if (last.code === "route") break;
          if (round < rounds) log(`candidate retry ${round}`);
        }
        return last.detail === undefined
          ? { ok: false, code: last.code }
          : { ok: false, code: last.code, detail: last.detail };
      });
    },

    clearCatalog() {
      catalog = new Map();
      catalogEpoch++;
    },
  };
}
