import { API_PREFIX } from "../../types.ts";

/**
 * HTTP 传输层：只负责「发一个请求、解一个信封、把失败变成 ApiError」。
 *
 * 端点知道路径与方法；这里不知道任何业务语义。`probe` 与 `timeoutMs` 都是调用方给的显式选项，
 * 不再靠位置参数记忆。
 *
 * 失败一律抛出带可读原因的 ApiError——调用方 catch 后出 toast，不得静默吞掉。
 */

/** 信封失败与响应解析失败统一抛出的错误：带 HTTP status，供调用方按状态分类（不匹配 message 文本）。 */
export class ApiError extends Error {
  readonly status: number;
  /**
   * true = 这次失败发生在**探测**路径（`GET /ai/providers`）。
   *
   * 只有「探测 + 本客户端主动超时」这一条路径会置位，故它等价于「探测超时」：探测拿到 4xx/5xx
   * 走的是信封路径，构造时 `probe` 仍是缺省 false。探测超时与 AI 调用超时都是「超时」，但用户
   * 要做的事不同（探测 = 没有可用模型 / 网络不通；调用 = 模型太慢），故必须**分类可辨**。
   */
  readonly probe: boolean;
  /** 宿主 AI 失败信封 `error: { code }` 里的跨层错误码；非 AI 路由缺省 undefined。 */
  readonly code: string | undefined;
  readonly skillConflict: { name: string; token: string } | undefined;
  constructor(message: string, status: number, probe = false, code?: string, skillConflict?: ApiError["skillConflict"]) {
    super(message);
    this.status = status;
    this.probe = probe;
    this.code = code;
    this.skillConflict = skillConflict;
  }
}

/** 一次传输请求的描述。位置参数换具名选项：相邻的 number / boolean 不再能互换。 */
export interface RequestOptions {
  readonly method: string;
  readonly path: string;
  readonly body?: unknown;
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
  readonly probe?: boolean;
  readonly cache?: RequestCache;
}

/**
 * 响应信封（规格 §5）：客户端以 `data === undefined` 判失败。
 * `error` 双形：旧形字符串（非 AI 路由），或 AI 路由的 `{ code, message?, conflict? }`。
 */
interface Envelope<T> {
  ok: boolean;
  data?: T;
  error?: string | { code?: unknown; message?: unknown; conflict?: unknown };
}

function readSkillConflict(value: unknown): ApiError["skillConflict"] {
  if (typeof value !== "object" || value === null) return undefined;
  const { name, token } = value as Record<string, unknown>;
  return typeof name === "string" && name !== "" && typeof token === "string" && token !== ""
    ? { name, token }
    : undefined;
}

/** 从信封 `error` 读出跨层 code（结构化形态才有；旧形 string / 杂值一律 undefined）。 */
function envelopeCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" && code !== "" ? code : undefined;
}

/** 从信封 `error` 读出可读字符串（双形都兜住：旧形取原文，结构化取 message / code 兜底）。 */
function envelopeMessage(error: unknown, fallback: string): string {
  if (typeof error === "string") return error;
  if (typeof error === "object" && error !== null) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message !== "") return message;
    const code = envelopeCode(error);
    if (code) return code;
  }
  return fallback;
}

/** `AbortSignal.timeout` 到点的形态判定（看名字，不看文案）：浏览器与 Node 都抛 `TimeoutError`。 */
function isTimeoutAbort(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const name = (err as { name?: unknown }).name;
  return name === "TimeoutError" || name === "AbortError";
}

export async function request<T>({
  method, path, body, signal: callerSignal, timeoutMs, probe = false, cache,
}: RequestOptions): Promise<T> {
  const deadline = timeoutMs === undefined ? undefined : AbortSignal.timeout(timeoutMs);
  const signal = callerSignal && deadline ? AbortSignal.any([callerSignal, deadline]) : callerSignal ?? deadline;
  let res: Response;
  try {
    res = await fetch(API_PREFIX + path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
      ...(cache ? { cache } : {}),
    });
  } catch (e) {
    /**
     * `AbortSignal.timeout` 到点抛的是 `DOMException`（名字 `TimeoutError`），它身上**没有**
     * 「这是探测」这条信息 ⇒ 探测路径换成带 `probe` 标记的 ApiError。
     * 其它路径（含清键的 CLEAR_TIMEOUT_MS）保持**原样上抛**：超时不经信封路径是既有契约，
     * 而调用方的 catch 同样会触发（`deletePrompts` 记 failed + `console.warn`）。
     */
    if (probe && !callerSignal?.aborted && isTimeoutAbort(e)) throw new ApiError("探测可用的 AI 模型超时", 0, true);
    throw e;
  }
  let parsed: Envelope<T>;
  try {
    parsed = (await res.json()) as Envelope<T>;
  } catch (e) {
    if (signal?.aborted) signal.throwIfAborted();
    throw new ApiError(`响应不是合法 JSON（HTTP ${res.status}）：${String(e)}`, res.status);
  }
  if (parsed.data === undefined) {
    const fallback = `请求失败（HTTP ${res.status}）`;
    const conflict = res.status === 409 && typeof parsed.error === "object"
      ? readSkillConflict(parsed.error?.conflict)
      : undefined;
    throw new ApiError(envelopeMessage(parsed.error, fallback), res.status, false, envelopeCode(parsed.error), conflict);
  }
  return parsed.data;
}
