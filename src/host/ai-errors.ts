/**
 * 统一 AI 错误码 + 诊断注入重试（Issue #4 / T3）。
 *
 * 分层（规格 §6.2 失败面的升级）：
 * - host（本模块 + `ai.ts`）：失败不再只回 `undefined`，一律带**结构化 code**；
 * - 路由：AI 失败信封扩为 `{ ok:false, error:{ code, message? } }`——code 是跨层枚举（本模块定义），
 *   message 仅作开发诊断（宿主**零用户文案**承诺：面向用户的句子只存在于客户端字典）；
 * - client：`api.ts` 解析 code，`ai-flow.ts` 把 code 映射成 i18n 键（zh/en 键集全等）。
 *
 * 本模块零依赖（不 import 宿主包 / node:*），可在 node --test 下直接单测。
 */

/** 跨层 AI 错误码（code 是契约，拼写恒定；文案在客户端字典 `i18n.ts` 的 `ai.code.*` 键）。 */
export type AiErrorCode =
  | "no-llm" // 宿主未注入 LLM runtime（未配置模型能力）
  | "route" // 没有任何可用候选路由
  | "timeout" // 调用超时或总预算耗尽
  | "empty-output" // 模型调用「成功」但没返回任何文本
  | "parse" // 文本拿到了但不是合法 JSON
  | "schema-mismatch" // JSON 合法但缺必要字段（如 refine 的 body / descriptor 的 name）
  | "unknown"; // 未归类失败（流抛错 / finish=error 等），客户端给通用文案

/** 一次 AI 调用的失败形态：code 跨层传递，detail 只进开发日志 / 开发诊断信封。 */
export interface AiFailure {
  code: AiErrorCode;
  /** 开发诊断细节（单行）；仅进日志与 dev 信封，**不得**变成面向用户的文案。 */
  detail?: string;
  /** 仅注入重试请求的自纠提示，不进入对外 AiFailureResult。 */
  retryHint?: string;
}

/** 单次候选调用的结果：拿到文本，或带回失败形态。 */
export type AiAttempt = { ok: true; text: string } | { ok: false; failure: AiFailure };

/**
 * 一次能力调用的失败形态（跨层契约）：code 是用户结果，detail 只进开发诊断。
 * detail 缺席时不落键——空串与「没有」不是一回事。
 */
export type AiFailureResult = { ok: false; code: AiErrorCode; detail?: string };

/** 候选执行模块的 interface：成功值或失败形态。能力层再把它映射成各自的成功字段。 */
export type AiOutcome<T> = { ok: true; value: T } | AiFailureResult;

/** 构造失败形态（detail 统一压成单行，便于日志与信封）。 */
export function attemptFailure(code: AiErrorCode, detail: string, retryHint?: string): AiFailure {
  const hint = retryHint?.replace(/\s+/g, " ").trim().slice(0, 240);
  return {
    code,
    detail: detail.replace(/\s+/g, " ").slice(0, 200),
    ...(hint ? { retryHint: hint } : {}),
  };
}

/**
 * 期望的输出形态（2026-10-03 审查 R1）：
 *   · `json` —— 一键完善 / 用途摘要 / 技能描述符，契约就是「一个 JSON 对象」；
 *   · `text` —— 润色，契约是**纯文本正文**（见 `ai.ts#polishSystemPrompt` 的「直接输出润色后的提示词正文」）。
 *
 * 为什么必须分开：诊断块原先写死「本次请严格输出一个 JSON 对象」，而润色也复用它——于是润色一旦
 * 走到重试，user 消息就在要求 JSON，与 system prompt 的「直接输出正文」正面冲突。实测（假 runtime
 * 捕获重试请求）重试消息含「本次请严格输出一个 JSON 对象」，模型很可能照办，而
 * `stripAiFillerDetailed` 不剥 JSON ⇒ 用户的提示词正文里会落一段 JSON。
 */
export type DiagnosisExpectation = "json" | "text";

/**
 * 失败诊断块（加入**重试请求**，方便模型自纠）。
 * 只依赖 code、detail、可选 retryHint 与期望输出形态，不引用任何宿主文案。
 */
export function failureDiagnosis(failure: AiFailure, expectation: DiagnosisExpectation = "json"): string {
  const hint = failure.retryHint?.trim();
  if (hint) {
    return [
      "上一次尝试失败了，本次请修正：",
      "- 失败类型：" + failure.code,
      ...(failure.detail ? ["- 失败细节：" + failure.detail] : []),
      "- 修正建议：" + hint,
      expectation === "json"
        ? "- 本次请严格输出一个 JSON 对象，不要 Markdown 代码块，不要任何解释或多余文字。"
        : "- 本次请直接输出正文本身——纯文本，不要任何包装、不要 Markdown 代码块、不要任何解释或多余文字。",
    ].join("\n");
  }
  return [
    "上一次尝试失败了，本次请修正：",
    "- 失败类型：" + failure.code,
    ...(failure.detail ? ["- 失败细节：" + failure.detail] : []),
    expectation === "json"
      ? "- 上一次的原始输出很可能是空回复、非 JSON 文本或 JSON 缺字段；本次请严格输出一个 JSON 对象，不要 Markdown 代码块，不要任何解释或多余文字。"
      : "- 上一次的请求很可能是超时或空回复；本次请直接输出正文本身——纯文本，不要任何包装、不要 Markdown 代码块、不要任何解释或多余文字。",
  ].join("\n");
}

/**
 * 诊断注入重试（T3）：包在**整层候选轮询外**，只重试一次。
 *
 * - 首试成功 → 原样返回，绝不发第二次请求；
 * - 首试失败 → 重试一次，重试请求**携带上次失败诊断**（`failureDiagnosis`）；
 * - 仍失败 → 返回**最终那次**的 code / detail（若重试换了一种失败形态，以重试的为准）。
 *
 * 重试与否由调用方按能力决定（`CandidateExecution.run` 的 `diagnosis` 策略）：技能描述符有自己的 3 轮循环，不再叠加本重试。
 * `expectation` 只影响诊断文案（R1：润色是纯文本，其余是 JSON），编排语义两种形态完全一致。
 */
export async function withDiagnosticRetry<T extends Extract<AiAttempt, { ok: true }>>(
  attempt: (diagnosis?: string) => Promise<T | Extract<AiAttempt, { ok: false }>>,
  expectation: DiagnosisExpectation = "json",
): Promise<T | AiFailureResult> {
  const first = await attempt();
  if (first.ok) return first;
  const second = await attempt(failureDiagnosis(first.failure, expectation));
  if (second.ok) return second;
  return second.failure.detail === undefined
    ? { ok: false, code: second.failure.code }
    : { ok: false, code: second.failure.code, detail: second.failure.detail };
}
