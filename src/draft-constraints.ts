/**
 * 有效硬约束校验（纯模块：无 React、无 DOM、无 Node/宿主依赖）。
 *
 * 供宿主 `src/host/draft.ts` 的最终正文验收与客户端（工单 10）写前检查复用。
 * 诊断结果仅包含规则 ID、来源 ID 与静态错误码，绝不回显用户输入、材料、引文或模型输出。
 */
import { extractProtectedLiterals, preservesLiterals } from "./text.ts";

export interface EffectiveHardConstraint {
  readonly id: string;
  readonly origin: "idea" | "executor" | "requirement" | "confirmation" | "correction" | "rejection" | "spec" | "answer" | "feedback";
  readonly text: string;
  readonly preserveLiterals?: boolean;
  readonly checkParaphrase?: boolean;
}

export interface ConstraintReplacement {
  readonly id: string;
  readonly quote?: string;
}

export interface ConstraintSourceEvidence {
  readonly id: string;
  readonly origin: EffectiveHardConstraint["origin"];
  readonly text: string;
  readonly replaces?: ConstraintReplacement;
  readonly checkParaphrase?: boolean;
}

export interface ConstraintDerivationInput {
  readonly idea?: string;
  readonly executor?: string;
  readonly specs?: readonly { readonly id: string; readonly text: string }[];
  readonly evidence?: readonly ConstraintSourceEvidence[];
  readonly extraSupersessions?: readonly ConstraintReplacement[];
  readonly extraConstraints?: readonly EffectiveHardConstraint[];
  readonly filledVariables?: readonly string[];
}

export interface EffectiveConstraintSet {
  readonly constraints: readonly EffectiveHardConstraint[];
  readonly rejections?: readonly { readonly id: string; readonly text: string }[];
  readonly filledVariables?: readonly string[];
}

export type HardRuleId =
  | "readonly-write-conflict"
  | "offline-network-conflict"
  | "rejected-path-revived"
  | "protected-placeholder-missing"
  | "protected-command-missing"
  | "protected-path-missing"
  | "protected-code-missing";

export type LowConfidenceWarningCode =
  | "hard-constraint-paraphrased"
  | "quote-summary-polarity-mismatch"
  | "material-self-claimed-confirmation"
  | "unverified-inference-upgrade";

export interface ConstraintViolation {
  readonly rule: HardRuleId;
  readonly sourceId: string;
  readonly code: string;
}

export interface ConstraintWarning {
  readonly code: LowConfidenceWarningCode;
  readonly sourceId: string;
}

export interface ConstraintCheckResult {
  readonly ok: boolean;
  readonly violations: readonly ConstraintViolation[];
  readonly warnings: readonly ConstraintWarning[];
}

// 不按顿号 `、` 切分，使「禁止写入、修改或删除」共享子句否定；`.` 仅在空白/行尾切分以保住 Next.js/文件名；不拆开「而不是」。
const CLAUSE_SPLIT = /[。！？；;\n,，!?]|\.(?=\s|$)|(?:但是?|不过|然而|(?<!不)而是|改为|\bbut\b|\bhowever\b|\binstead\b)/gi;

// 「无需/无须/不用确认…」「不要忘记/漏掉」「未经授权允许…」等不构成对后续动作的否定，预先擦除以免误判。
const NON_NEGATING_PREFIXES =
  /(?:(?:无需|无须|不用|不需要)\s*(?:确认|审批|批准|等待|询问|请示|授权)|(?:不要|别|切勿)(?:忘记|忘了|漏掉|遗漏|忽略|跳过)|未经(?:授权|允许|确认)\s*(?:直接|即可|就)?\s*允许|\bno\s+need\s+to\s+(?:ask|wait|confirm|approve)(?:\s+before)?)/gi;

const ZH_NEGATION_MULTI = /(?:禁止|不得|不要|不可|不能|切勿|严禁|避免|不允许|无权|无需|无须|不准|勿|未(?:经|获)[^，,。！？；;\n]{0,16}(?:不得|不要|不可|不能|不准|不)|拒绝|否决|排除|不采用|不使用|不要使用|不用|不要用|而不是|而非|放弃)/;
const ZH_NEGATION_SINGLE = /(?:^|[^一-龥])[不无](?![符合同论视妨断管错仅止]|可避免|得不|不)/;
const ZH_NEGATION_VERB = /[不无](?:进行|执行|开启|自动|直接|擅自|允许|需要|再|去|会|将|能|可|得|要|用|使用|采用|包含|写入|写库|修改|删除|上传|联网|同步)(?:[^，,。！？；;\n]{0,4})?$/;
const EN_NEGATION = /\b(?:do not|don't|must not|mustn't|never|cannot|can't|forbid(?:den|s)?|prohibit(?:ed|s)?|disallow(?:ed|s)?|avoid|reject(?:ed|s)?|exclude(?:d|s)?|no|not|without)\b/i;

export function isClauseNegated(text: string, index: number): boolean {
  const windowStart = Math.max(0, index - 48);
  const before = text.slice(windowStart, index);
  const parts = before.split(CLAUSE_SPLIT);
  const rawClause = parts[parts.length - 1] ?? "";
  const clause = rawClause.replace(NON_NEGATING_PREFIXES, " ");
  if (ZH_NEGATION_MULTI.test(clause)) return true;
  if (EN_NEGATION.test(clause)) return true;
  if (ZH_NEGATION_SINGLE.test(clause)) return true;
  if (ZH_NEGATION_VERB.test(clause)) return true;
  return false;
}

const REJECT_PREFIX_ZH = /^(?:明确否决|已否决|否决|拒绝|排除|不用|不要用|不使用|不要使用|禁止使用|不得使用|不采用|放弃)\s*/;
const REJECT_PREFIX_EN = /^(?:do not use|don't use|avoid|reject|exclude|no)\s+/i;
const REJECT_SUFFIX = /[。！.!；;，,、\s]+$/;
const GENERIC_TARGETS = new Set([
  "方案", "方法", "功能", "这个", "那个", "它", "它们", "这项", "该项", "这些", "那些",
  "这个方案", "那个方案", "该方案", "此方案", "这个方法", "那个方法", "该功能", "这个功能",
  "option", "plan", "approach", "method", "feature", "it", "this", "that",
  "this option", "that option", "this plan", "that plan", "this approach",
]);

export function extractRejectedTarget(text: string): string | undefined {
  const trimmed = text.trim().replace(REJECT_SUFFIX, "");
  const stripped = trimmed
    .replace(REJECT_PREFIX_ZH, "")
    .replace(REJECT_PREFIX_EN, "")
    .trim()
    .replace(REJECT_SUFFIX, "");
  if (stripped.length < 2) return undefined;
  if (GENERIC_TARGETS.has(stripped.toLowerCase())) return undefined;
  return stripped;
}

const READONLY_TRIGGER = /(只读|禁写|禁改|禁删|禁止写入|不得写入|不可写入|不准写入|不要写入|不能写入|不可修改|禁止修改|不得修改|不要修改|不能修改|禁止删除|不得删除|不要删除|不能删除|禁止写库|不得写库|不得改动|禁止改动|不要改动|不能改动|只取表头|read[\s-]?only|do not (?:write|modify|delete|edit)|must not (?:write|modify|delete|edit)|no writes?)/i;
const OFFLINE_TRIGGER = /(离线|仅本地|禁联网|禁云端|禁上传|禁止联网|不得联网|不要联网|不能联网|不联网|禁止云端|不得云端|不上传|禁止上传|不得上传|不要上传|不能上传|禁止外发|不得外发|不要外发|不能外发|offline|local[\s-]?only|no network|do not upload|must not upload)/i;

const WRITE_ACTION_PATTERN =
  /(?:写入|写库|写回|修改(?:文件|仓库|数据库|原库|代码|配置|原数据|内容)|改写(?:文件|数据库|配置|原文件)|更新(?:数据库|原库|配置|文件)|覆盖(?:原文件|文件|配置)|覆写|落盘|删除(?:文件|数据|记录|表|目录)|清空(?:数据库|表|目录)|执行\s*写操作|\b(?:writ(?:e|ing)(?:\s+back)?\s+to\s+(?:the\s+)?(?:db|database|file|disk|repo|repository|config)|(?:modify|modifying|edit|editing|overwrite|overwriting|delete|deleting|drop|dropping)\s+(?:the\s+)?(?:file|files|repo|repository|code|config|database|db|records?|table))\b)/gi;

const NETWORK_ACTION_PATTERN =
  /(?:云端同步|实时同步|上传到云|上传至云|上传到|上传至|自动上传|上传|联网|外发|发送到云|发送至外部|\b(?:sync(?:ing)?\s+to\s+(?:the\s+)?cloud|cloud\s+sync|upload(?:ing)?(?:\s+to)?|send(?:ing)?\s+to\s+(?:the\s+)?cloud|call(?:ing)?\s+external\s+api)\b)/gi;

export function findAffirmativeMatch(text: string, pattern: RegExp): string | undefined {
  const regex = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g");
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (!isClauseNegated(text, match.index)) return match[0];
  }
  return undefined;
}

export function collectSupersessions(
  replacements: readonly (ConstraintReplacement | undefined)[],
): { readonly wholeIds: ReadonlySet<string>; readonly quotesById: ReadonlyMap<string, readonly string[]> } {
  const wholeIds = new Set<string>();
  const quotesById = new Map<string, string[]>();
  for (const replaces of replacements) {
    if (!replaces) continue;
    if (replaces.quote === undefined) {
      wholeIds.add(replaces.id);
      continue;
    }
    const existing = quotesById.get(replaces.id);
    if (existing) existing.push(replaces.quote);
    else quotesById.set(replaces.id, [replaces.quote]);
  }
  return { wholeIds, quotesById };
}

/** 仅当局部引文唯一命中时才剥离，避免重复片段误删。 */
export function stripUniqueQuotes(text: string, quotes: readonly string[] | undefined): string {
  if (!quotes?.length) return text;
  let result = text;
  for (const quote of quotes) {
    if (!quote) continue;
    const first = result.indexOf(quote);
    if (first !== -1 && result.indexOf(quote, first + quote.length) === -1) {
      result = result.slice(0, first) + result.slice(first + quote.length);
    }
  }
  return result.trim();
}

/** 跨端统一的有效硬约束与明确否决集推导。 */
export function deriveEffectiveConstraintSet(input: ConstraintDerivationInput): EffectiveConstraintSet {
  const replacements: (ConstraintReplacement | undefined)[] = [];
  for (const ev of input.evidence ?? []) {
    if (ev.origin === "correction" && ev.replaces) replacements.push(ev.replaces);
  }
  for (const extra of input.extraSupersessions ?? []) {
    replacements.push(extra);
  }
  const { wholeIds, quotesById } = collectSupersessions(replacements);
  const constraints: EffectiveHardConstraint[] = [];
  const rejections: Array<{ id: string; text: string }> = [];

  if (input.idea !== undefined && !wholeIds.has("idea")) {
    const ideaText = stripUniqueQuotes(input.idea, quotesById.get("idea")).trim();
    if (ideaText) constraints.push({ id: "idea", origin: "idea", text: ideaText, preserveLiterals: true });
  }
  if (input.executor !== undefined && !wholeIds.has("executor")) {
    const execText = stripUniqueQuotes(input.executor, quotesById.get("executor")).trim();
    if (execText) constraints.push({ id: "executor", origin: "executor", text: execText, preserveLiterals: false });
  }
  for (const spec of input.specs ?? []) {
    if (wholeIds.has(spec.id)) continue;
    const specText = stripUniqueQuotes(spec.text, quotesById.get(spec.id)).trim();
    if (specText) constraints.push({ id: spec.id, origin: "spec", text: specText, preserveLiterals: true });
  }
  for (const ev of input.evidence ?? []) {
    if (wholeIds.has(ev.id)) continue;
    const textValue = stripUniqueQuotes(ev.text, quotesById.get(ev.id)).trim();
    if (!textValue) continue;
    if (ev.origin === "rejection") {
      rejections.push({ id: ev.id, text: textValue });
      continue;
    }
    // 修正与反馈常引用要删除/替换的旧命令或路径，不做字面保留校验，但仍守护只读/离线/否决硬规则。
    const preserveLiterals = ev.origin !== "correction" && ev.origin !== "feedback";
    constraints.push({
      id: ev.id,
      origin: ev.origin,
      text: textValue,
      preserveLiterals,
      ...(ev.checkParaphrase !== undefined ? { checkParaphrase: ev.checkParaphrase } : {}),
    });
  }
  for (const extra of input.extraConstraints ?? []) {
    const textValue = extra.text.trim();
    if (textValue) constraints.push({ ...extra, text: textValue });
  }
  return {
    constraints,
    rejections,
    ...(input.filledVariables?.length ? { filledVariables: input.filledVariables } : {}),
  };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function targetPattern(target: string): RegExp {
  const escaped = escapeRegExp(target);
  const isAscii = /^[\x20-\x7E]+$/.test(target);
  if (isAscii) {
    return new RegExp(`(?<![A-Za-z0-9_])${escaped}(?![A-Za-z0-9_])`, "gi");
  }
  return new RegExp(escaped, "g");
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let pos = 0;
  while ((pos = haystack.indexOf(needle, pos)) !== -1) {
    count += 1;
    pos += needle.length;
  }
  return count;
}

function placeholderName(literal: string): string {
  return literal.slice(2, -2).trim();
}

function filterCoveredCode(code: readonly string[], commands: readonly string[], paths: readonly string[]): string[] {
  const covered = new Set([...commands, ...paths]);
  return code.filter((item) => !covered.has(item));
}

function maskLiterals(body: string, spans: readonly string[]): string {
  let out = body;
  for (const span of spans) {
    if (span) out = out.split(span).join(" ");
  }
  return out;
}

function preservesCodeLiterals(
  required: readonly string[],
  maskedBody: string,
  bodyCode: readonly string[],
): boolean {
  const counts = new Map<string, number>();
  for (const literal of bodyCode) counts.set(literal, (counts.get(literal) ?? 0) + 1);
  // 统计每种 required 代码项在屏蔽命令/路径后的正文里的出现次数，允许去掉反引号原样保留，但不让命令子串掩盖独立代码项。
  const requiredCounts = new Map<string, number>();
  for (const literal of required) requiredCounts.set(literal, (requiredCounts.get(literal) ?? 0) + 1);
  for (const [literal, need] of requiredCounts) {
    const wrapped = counts.get(literal) ?? 0;
    const raw = countOccurrences(maskedBody, literal);
    if (Math.max(wrapped, raw) < need) return false;
  }
  return true;
}

/** 从单段正文自身抽取只读/离线限制，供合并步骤后检查自相矛盾。 */
export function deriveSelfConstraints(body: string): EffectiveConstraintSet {
  const constraints: EffectiveHardConstraint[] = [];
  if (READONLY_TRIGGER.test(body)) {
    constraints.push({ id: "self-readonly", origin: "requirement", text: body, preserveLiterals: false });
  }
  if (OFFLINE_TRIGGER.test(body)) {
    constraints.push({ id: "self-offline", origin: "requirement", text: body, preserveLiterals: false });
  }
  return { constraints };
}

export function checkEffectiveHardConstraints(body: string, set: EffectiveConstraintSet): ConstraintCheckResult {
  const violations: ConstraintViolation[] = [];
  const warnings: ConstraintWarning[] = [];
  const bodyLiterals = extractProtectedLiterals(body);
  const filled = new Set((set.filledVariables ?? []).map((name) => name.trim()).filter(Boolean));
  const bodyPlaceholders = bodyLiterals.placeholders;
  const bodyCode = filterCoveredCode(bodyLiterals.code, bodyLiterals.commands, bodyLiterals.paths);

  for (const constraint of set.constraints) {
    const text = constraint.text.trim();
    if (!text) continue;

    let violatedForConstraint = false;

    if (READONLY_TRIGGER.test(text) && findAffirmativeMatch(body, WRITE_ACTION_PATTERN)) {
      violations.push({ rule: "readonly-write-conflict", sourceId: constraint.id, code: "readonly-write-conflict" });
      violatedForConstraint = true;
    }

    if (OFFLINE_TRIGGER.test(text) && findAffirmativeMatch(body, NETWORK_ACTION_PATTERN)) {
      violations.push({ rule: "offline-network-conflict", sourceId: constraint.id, code: "offline-network-conflict" });
      violatedForConstraint = true;
    }

    if (constraint.preserveLiterals !== false) {
      const req = extractProtectedLiterals(text);
      const requiredPlaceholders = req.placeholders.filter((item) => !filled.has(placeholderName(item)));
      if (requiredPlaceholders.length && !preservesLiterals(requiredPlaceholders, bodyPlaceholders)) {
        violations.push({ rule: "protected-placeholder-missing", sourceId: constraint.id, code: "protected-placeholder-missing" });
        violatedForConstraint = true;
      }
      if (req.commands.length && !preservesLiterals(req.commands, bodyLiterals.commands)) {
        violations.push({ rule: "protected-command-missing", sourceId: constraint.id, code: "protected-command-missing" });
        violatedForConstraint = true;
      }
      if (req.paths.length && !preservesLiterals(req.paths, bodyLiterals.paths)) {
        violations.push({ rule: "protected-path-missing", sourceId: constraint.id, code: "protected-path-missing" });
        violatedForConstraint = true;
      }
      const reqCode = filterCoveredCode(req.code, req.commands, req.paths);
      if (reqCode.length && !preservesCodeLiterals(reqCode, maskLiterals(body, [...bodyLiterals.commands, ...bodyLiterals.paths]), bodyCode)) {
        violations.push({ rule: "protected-code-missing", sourceId: constraint.id, code: "protected-code-missing" });
        violatedForConstraint = true;
      }
    }

    if (
      !violatedForConstraint
      && (constraint.checkParaphrase ?? (constraint.origin === "requirement" || constraint.origin === "confirmation"))
      && constraint.id !== "self-readonly"
      && constraint.id !== "self-offline"
    ) {
      const corePhrase = text.replace(/[。！.!；;]+$/, "").trim();
      if (corePhrase && !body.includes(corePhrase)) {
        warnings.push({ code: "hard-constraint-paraphrased", sourceId: constraint.id });
      }
    }
  }

  for (const rejection of set.rejections ?? []) {
    const target = extractRejectedTarget(rejection.text);
    if (!target) continue;
    const hit = findAffirmativeMatch(body, targetPattern(target));
    if (hit) {
      violations.push({ rule: "rejected-path-revived", sourceId: rejection.id, code: "rejected-path-revived" });
    }
  }

  return {
    ok: violations.length === 0,
    violations,
    warnings,
  };
}
