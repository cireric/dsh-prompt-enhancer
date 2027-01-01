window.__ModuleLoader__.load({
  id: "dsh-prompt-enhancer",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.ts
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);

// src/client/components/AIPolishButton.tsx
var React2 = __toESM(require("react"), 1);

// src/overlay-claim.ts
function canRender(kind, claimed) {
  return claimed === kind;
}
function canTakeHash(visible) {
  return visible;
}
function canRetakeHash(visible, claimed) {
  return visible && claimed !== "hash";
}

// src/client/utils/check-revision.ts
function prepareCheckRevision(baseline, report, selected) {
  const findings = report.findings.filter((_, index) => selected.includes(index));
  if (findings.length) return { body: baseline.draft, findings };
}
function canCheckAgain(stale, current2) {
  return stale && !!current2.trim();
}
function canGenerateCheckRevision(selected) {
  return selected.length > 0;
}
function startCheck(baseline) {
  return { phase: "checking", baseline };
}
function editCheckSession(session, edit) {
  if (edit.type === "reported" && session.phase === "checking") {
    return { phase: "report", baseline: session.baseline, report: edit.report, selected: [] };
  }
  if (edit.type === "select" && session.phase === "report" && session.report.findings[edit.index]) {
    const { index, selected } = edit;
    if (session.selected.includes(index) === selected) return session;
    return { ...session, selected: selected ? [...session.selected, index] : session.selected.filter((item) => item !== index) };
  }
  if (edit.type === "returnToReport" && session.phase === "generating") {
    return { ...session, phase: "report" };
  }
  if (edit.type === "revised" && session.phase === "generating") {
    return { phase: "revision", baseline: session.baseline, revision: edit.revision };
  }
  if (edit.type === "editRevision" && session.phase === "revision") {
    return { ...session, revision: { ...session.revision, body: edit.body } };
  }
  if (edit.type === "confirm" && (session.phase === "revision" || session.phase === "confirming")) {
    return { ...session, phase: "confirming", reviewed: edit.reviewed };
  }
  if (edit.type === "keepEditing" && session.phase === "confirming") {
    return { phase: "revision", baseline: session.baseline, revision: session.revision };
  }
  return session;
}
function beginCheckRevision(session) {
  if (session.phase !== "report") return;
  const request2 = prepareCheckRevision(session.baseline, session.report, session.selected);
  if (request2) return { session: { ...session, phase: "generating" }, request: request2 };
}

// src/client/utils/theme.ts
var TOKEN = {
  bg: "var(--dsw-alias-bg-elevated, #ffffff)",
  fg: "var(--dsw-alias-text-primary, #1f2328)",
  muted: "var(--dsw-alias-text-secondary, #6b7280)",
  border: "var(--dsw-alias-border-secondary, #e5e7eb)",
  accent: "var(--dsw-alias-text-accent, #2563eb)",
  hover: "var(--dsw-alias-bg-hover, rgba(0,0,0,0.04))"
};
var TONE = {
  success: "var(--dsw-alias-state-success-primary, #15803d)",
  warn: "var(--dsw-alias-state-warn-label, #b45309)"
};
var overlayBase = {
  pointerEvents: "auto",
  background: TOKEN.bg,
  color: TOKEN.fg,
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 10,
  boxShadow: "0 8px 24px rgba(0,0,0,0.16)"
};

// src/client/components/ai-panel-styles.ts
var HEADER = { color: TOKEN.muted, fontSize: 11, fontWeight: 600 };
var MUTED = { color: TOKEN.muted, fontSize: 11, overflowWrap: "anywhere" };
var PREVIEW = {
  color: TOKEN.muted,
  fontSize: 11,
  overflowWrap: "anywhere",
  whiteSpace: "pre-wrap",
  maxHeight: 72,
  overflowY: "auto",
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 6,
  padding: "4px 6px"
};
var TEXTAREA = {
  width: "100%",
  boxSizing: "border-box",
  resize: "vertical",
  padding: "6px 8px",
  color: TOKEN.fg,
  background: "transparent",
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 6,
  fontSize: 12,
  fontFamily: "inherit"
};
var ACTIONS = { display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" };
var PANEL_BUTTON = {
  padding: "2px 8px",
  fontSize: 11,
  lineHeight: "16px",
  color: TOKEN.fg,
  background: "transparent",
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 6,
  cursor: "pointer"
};
var PRIMARY = { ...PANEL_BUTTON, color: TOKEN.accent, borderColor: TOKEN.accent };
var MENU_BUTTON = {
  ...PANEL_BUTTON,
  textAlign: "start",
  padding: "6px 9px",
  fontSize: 12,
  borderColor: "transparent",
  overflowWrap: "anywhere"
};
var DISABLED_MODE = { ...MENU_BUTTON, opacity: 0.5, cursor: "default" };
var PILLS = { display: "flex", gap: 4, alignItems: "center", flexWrap: "wrap" };
var pill = (active) => ({
  padding: "1px 10px",
  fontSize: 11,
  lineHeight: "16px",
  color: active ? TOKEN.accent : TOKEN.muted,
  background: "transparent",
  border: `1px solid ${active ? TOKEN.accent : TOKEN.border}`,
  borderRadius: 999,
  cursor: "pointer"
});
var RESULT_CONTENT = {
  flex: "1 1 auto",
  minHeight: 0,
  overflowY: "auto",
  display: "flex",
  flexDirection: "column",
  gap: 6,
  padding: 2
};
var RESULT_ACTIONS = {
  ...ACTIONS,
  flex: "0 0 auto",
  paddingTop: 8,
  borderTop: `1px solid ${TOKEN.border}`
};

// src/client/components/PromptCheckReport.tsx
var import_jsx_runtime = require("react/jsx-runtime");
function PromptCheckReport({ t, report, actions: actions2, stale, onCheckAgain, onBack, onCopy, copyLabel }) {
  const composer = actions2.kind === "composer";
  const canGenerate = composer && canGenerateCheckRevision(actions2.selected);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { role: "region", "aria-label": t("ai.checkReport"), tabIndex: 0, style: CONTENT, children: [
      stale && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { role: "status", style: MUTED, children: t(composer ? "ai.checkStale" : "ai.draft.checkStale") }),
      report.findings.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { role: "status", children: t("ai.checkClear") }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { style: FINDINGS, children: report.findings.map((finding, index) => {
        const { quote, issue, suggestion } = finding;
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { style: index === 0 ? FINDING : NEXT_FINDING, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { style: ISSUE, children: issue }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("blockquote", { style: QUOTE, children: quote }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { style: SUGGESTION, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: t("ai.checkSuggestion") }),
            " ",
            suggestion
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: ACTIONS, children: [
            composer && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { style: CHOICE, children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                "input",
                {
                  type: "checkbox",
                  checked: actions2.selected.includes(index),
                  "aria-label": `${t("ai.checkInclude")} ${index + 1}: ${issue}`,
                  onChange: (event) => actions2.onSelect(index, event.currentTarget.checked)
                }
              ),
              t("ai.checkInclude")
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", style: PANEL_BUTTON, onClick: () => onCopy(finding), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-live": "polite", children: t(copyLabel(finding)) }) }),
            !composer && actions2.canUseSuggestion(finding) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", style: PANEL_BUTTON, onClick: () => actions2.onUseSuggestion(finding), children: t("ai.draft.useSuggestion") })
          ] })
        ] }, index);
      }) })
    ] }),
    composer && actions2.error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { role: "alert", children: t(actions2.error) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("footer", { style: RESULT_ACTIONS, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", style: PANEL_BUTTON, onClick: onBack, children: t(composer ? "ai.backToActions" : "ai.draft.backToResult") }),
      onCheckAgain && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", style: PANEL_BUTTON, onClick: onCheckAgain, children: t("ai.checkAgain") }),
      composer && report.findings.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "button",
        {
          type: "button",
          style: canGenerate ? PRIMARY : DISABLED_MODE,
          disabled: !canGenerate,
          onClick: actions2.onGenerate,
          children: t("ai.checkGenerate")
        }
      )
    ] })
  ] });
}
var CONTENT = {
  ...RESULT_CONTENT,
  overscrollBehavior: "contain",
  paddingInlineEnd: 8,
  outlineOffset: -2,
  lineHeight: 1.65,
  overflowWrap: "anywhere"
};
var FINDINGS = { flexShrink: 0, listStyle: "none", padding: 0, margin: 0 };
var FINDING = { display: "grid", gap: 6, paddingBlock: 10 };
var NEXT_FINDING = { ...FINDING, borderTop: `1px solid ${TOKEN.border}` };
var ISSUE = { fontWeight: 600 };
var QUOTE = {
  margin: 0,
  padding: "4px 8px",
  color: TOKEN.muted,
  background: TOKEN.hover,
  borderInlineStart: `2px solid ${TOKEN.border}`,
  whiteSpace: "pre-wrap"
};
var SUGGESTION = { margin: 0, whiteSpace: "pre-wrap" };
var CHOICE = { display: "inline-flex", gap: 4, alignItems: "center", marginInlineEnd: "auto", cursor: "pointer" };

// src/client/components/PromptCheckRevisionPanel.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
function PromptCheckRevisionPanel({
  t,
  original,
  revision,
  confirmation,
  error,
  copyLabel,
  canUseRevision,
  onEdit,
  onCopy,
  onApply
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: RESULT_CONTENT, children: [
      confirmation ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { role: "alert", children: t(confirmation.stale ? "ai.checkReviewAgain" : "ai.checkReplaceWarning") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { style: HEADER, children: t("ai.draft.currentComposer") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("pre", { style: PREVIEW, children: confirmation.draft || "\u2014" })
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
        revision.pending.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: t("ai.checkPending") }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("ul", { children: revision.pending.map((question, index) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("li", { children: question }, index)) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: COMPARE_GRID, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { style: COMPARE_FIELD, children: [
            t("ai.checkRevised"),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
              "textarea",
              {
                style: COMPARE_TEXT,
                value: revision.body,
                spellCheck: false,
                onChange: (event) => onEdit(event.currentTarget.value)
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { style: COMPARE_FIELD, children: [
            t("ai.checkSource"),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("textarea", { style: SOURCE_TEXT, value: original, readOnly: true })
          ] })
        ] })
      ] }),
      error && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { role: "alert", children: t(error) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("footer", { style: RESULT_ACTIONS, children: [
      confirmation ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", style: PANEL_BUTTON, onClick: confirmation.onKeepEditing, children: t("ai.draft.keepEditing") }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", style: PANEL_BUTTON, onClick: onCopy, disabled: !canUseRevision, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { "aria-live": "polite", children: t(copyLabel) }) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", style: PRIMARY, onClick: onApply, disabled: !canUseRevision, children: t(!confirmation ? "ai.apply" : confirmation.stale ? "ai.draft.confirmCurrent" : "ai.draft.replace") })
    ] })
  ] });
}
var COMPARE_GRID = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
  gap: 10,
  flex: "1 0 auto"
};
var COMPARE_FIELD = { ...HEADER, display: "flex", flexDirection: "column", gap: 6, minWidth: 0 };
var COMPARE_TEXT = {
  ...TEXTAREA,
  flex: "1 0 auto",
  minHeight: "clamp(145px, 31dvh, 280px)",
  fontWeight: "normal",
  lineHeight: 1.55,
  resize: "none"
};
var SOURCE_TEXT = { ...COMPARE_TEXT, color: TOKEN.muted };

// src/err-text.ts
function reasonOf(err) {
  return err instanceof Error ? err.message : String(err);
}

// src/backup-transfer.ts
var MAX_REQUEST_BODY_BYTES = 5 * 1024 * 1024;
function makeImportRequest(backup, confirm) {
  return { backup, confirm };
}
var IMPORT_REQUEST_OVERHEAD = JSON.stringify(makeImportRequest(null, false)).length - "null".length;

// src/types.ts
var TITLE_MAX_LEN = 25;
var DEFAULT_MAX_PROMPT_COUNT = 300;
var API_PREFIX = "/api/prompt-enhancer";
function clampTitle(title) {
  return title.slice(0, TITLE_MAX_LEN);
}
var DRAFT_FEEDBACK_MAX_LENGTH = 2e3;
var DEFAULT_SETTINGS = {
  panelWidth: 420,
  panelHeight: 560,
  showComposerButton: true,
  composerButtonIconOnly: true,
  showAIPolishButton: true,
  aiPolishButtonIconOnly: true,
  hashTriggerEnabled: true,
  contextRecommendEnabled: true,
  selectionAddEnabled: true,
  showSidebarButton: true,
  maxPromptCount: DEFAULT_MAX_PROMPT_COUNT,
  aiProvider: "",
  aiModel: ""
};

// src/client/utils/http.ts
var ApiError = class extends Error {
  status;
  /**
   * true = 这次失败发生在**探测**路径（`GET /ai/providers`）。
   *
   * 只有「探测 + 本客户端主动超时」这一条路径会置位，故它等价于「探测超时」：探测拿到 4xx/5xx
   * 走的是信封路径，构造时 `probe` 仍是缺省 false。探测超时与 AI 调用超时都是「超时」，但用户
   * 要做的事不同（探测 = 没有可用模型 / 网络不通；调用 = 模型太慢），故必须**分类可辨**。
   */
  probe;
  /** 宿主 AI 失败信封 `error: { code }` 里的跨层错误码；非 AI 路由缺省 undefined。 */
  code;
  skillConflict;
  constructor(message, status, probe = false, code, skillConflict) {
    super(message);
    this.status = status;
    this.probe = probe;
    this.code = code;
    this.skillConflict = skillConflict;
  }
};
function readSkillConflict(value) {
  if (typeof value !== "object" || value === null) return void 0;
  const { name, token } = value;
  return typeof name === "string" && name !== "" && typeof token === "string" && token !== "" ? { name, token } : void 0;
}
function envelopeCode(error) {
  if (typeof error !== "object" || error === null) return void 0;
  const code = error.code;
  return typeof code === "string" && code !== "" ? code : void 0;
}
function envelopeMessage(error, fallback) {
  if (typeof error === "string") return error;
  if (typeof error === "object" && error !== null) {
    const message = error.message;
    if (typeof message === "string" && message !== "") return message;
    const code = envelopeCode(error);
    if (code) return code;
  }
  return fallback;
}
function isTimeoutAbort(err) {
  if (typeof err !== "object" || err === null) return false;
  const name = err.name;
  return name === "TimeoutError" || name === "AbortError";
}
async function request({
  method,
  path,
  body,
  signal: callerSignal,
  timeoutMs,
  probe = false,
  cache
}) {
  const deadline = timeoutMs === void 0 ? void 0 : AbortSignal.timeout(timeoutMs);
  const signal = callerSignal && deadline ? AbortSignal.any([callerSignal, deadline]) : callerSignal ?? deadline;
  let res;
  try {
    res = await fetch(API_PREFIX + path, {
      method,
      headers: body === void 0 ? void 0 : { "Content-Type": "application/json" },
      body: body === void 0 ? void 0 : JSON.stringify(body),
      signal,
      ...cache ? { cache } : {}
    });
  } catch (e) {
    if (probe && !callerSignal?.aborted && isTimeoutAbort(e)) throw new ApiError("\u63A2\u6D4B\u53EF\u7528\u7684 AI \u6A21\u578B\u8D85\u65F6", 0, true);
    throw e;
  }
  let parsed;
  try {
    parsed = await res.json();
  } catch (e) {
    if (signal?.aborted) signal.throwIfAborted();
    throw new ApiError(`\u54CD\u5E94\u4E0D\u662F\u5408\u6CD5 JSON\uFF08HTTP ${res.status}\uFF09\uFF1A${String(e)}`, res.status);
  }
  if (parsed.data === void 0) {
    const fallback = `\u8BF7\u6C42\u5931\u8D25\uFF08HTTP ${res.status}\uFF09`;
    const conflict = res.status === 409 && typeof parsed.error === "object" ? readSkillConflict(parsed.error?.conflict) : void 0;
    throw new ApiError(envelopeMessage(parsed.error, fallback), res.status, false, envelopeCode(parsed.error), conflict);
  }
  return parsed.data;
}

// src/client/utils/api.ts
var AI_TIMEOUT_MS = 12e4;
var STRUCTURED_AI_TIMEOUT_MS = 225e3;
var AI_PROBE_TIMEOUT_MS = 15e3;
var CLEAR_TIMEOUT_MS = 15e3;
var PROMPT_VERIFICATION_TIMEOUT_MS = 5e3;
var api = {
  listPrompts: (opts = {}) => {
    const qs = new URLSearchParams();
    if (opts.q) qs.set("q", opts.q);
    if (opts.tag) qs.set("tag", opts.tag);
    if (opts.sort) qs.set("sort", opts.sort);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request({ method: "GET", path: `/prompts${suffix}` });
  },
  recordUsage: (id) => request({ method: "POST", path: `/prompts/${encodeURIComponent(id)}/use` }),
  getSettings: () => request({ method: "GET", path: "/settings" }),
  /** 写设置（降级路径：无 `configForms` 时用；有 form 时写走宿主 ConfigForm.set）。 */
  updateSettings: (patch) => request({ method: "PUT", path: "/settings", body: patch }),
  getMeta: (key) => request({ method: "GET", path: `/meta/${encodeURIComponent(key)}` }).then((r) => r.value),
  setMeta: (key, value, timeoutMs) => request({ method: "PUT", path: `/meta/${encodeURIComponent(key)}`, body: { value }, timeoutMs }),
  /**
   * 删一条 meta KV（`DELETE /meta/:key`，T6 / O-1）。**幂等**：键不存在时宿主同样回 ok
   * （`deleted: false` 只说明「这次没删到行」，不是失败）。**通用通道**：键名约定（`pl:...`）
   * 归调用方，宿主不认识它——故这里也不做任何键名特判，调用方拼好键名传进来即可。
   *
   * **超时（T7-1 / P7 §10.4-1）**：挂 `CLEAR_TIMEOUT_MS`（有界、独立命名）。到点 ⇒ `AbortSignal.timeout`
   * 中断请求 ⇒ `fetch` 拒绝（`DOMException: TimeoutError`）⇒ `deletePrompts` 的 `Promise.allSettled`
   * 记一笔 failed 并 `console.warn`。修前不设超时：挂住的 DELETE 让收尾永不落定，连 warn 都没有。
   */
  deleteMeta: (key) => request({ method: "DELETE", path: `/meta/${encodeURIComponent(key)}`, timeoutMs: CLEAR_TIMEOUT_MS }),
  createPrompt: (input) => request({ method: "POST", path: "/prompts", body: input }),
  /** 普通编辑只发可写字段；`aiWriteBack` 请求宿主派生 AI 来源，不直接提交来源或技能归属。 */
  updatePrompt: (id, patch) => request({ method: "PUT", path: "/prompts/" + encodeURIComponent(id), body: patch }),
  rollbackPrompt: (id, contentVersion) => request({ method: "POST", path: "/prompts/" + encodeURIComponent(id) + "/rollback", body: contentVersion ? { contentVersion } : void 0 }),
  /** 探测（T7-7）：`probe = true` ⇒ 到点抛**带标记**的 ApiError，分类器据此给「探测超时」专属文案。 */
  listAiProviders: () => request({ method: "GET", path: "/ai/providers", timeoutMs: AI_PROBE_TIMEOUT_MS, probe: true }),
  /**
   * `keepVariables` **必填**（P5 延期 #9 / T6-A3）：缺省 `true` 会让漏传的调用方静默落回被否决的
   * 常量，改成必填即由编译期拦住漏传。运行期仍按 `!== false` 判定，JS 调用方缺省时的旧行为不变。
   */
  polishPrompt: (body, opts, signal) => request({
    method: "POST",
    path: "/ai/polish",
    body: { body, keepVariables: opts.keepVariables !== false, withSummary: false },
    timeoutMs: AI_TIMEOUT_MS,
    signal
  }),
  checkPrompt: (body, signal) => request({ method: "POST", path: "/ai/check", body: { body }, timeoutMs: STRUCTURED_AI_TIMEOUT_MS, signal }),
  reviseCheckedPrompt: (payload, signal) => request({ method: "POST", path: "/ai/check/revise", body: payload, timeoutMs: STRUCTURED_AI_TIMEOUT_MS, signal }),
  getDraftTarget: (signal) => request({
    method: "GET",
    path: "/ai/draft/target",
    timeoutMs: AI_PROBE_TIMEOUT_MS,
    signal,
    probe: true,
    cache: "no-store"
  }),
  draftTurn: (payload, signal) => request({ method: "POST", path: "/ai/draft/turn", body: payload, timeoutMs: STRUCTURED_AI_TIMEOUT_MS, signal }),
  draftCheck: (payload, signal) => request({ method: "POST", path: "/ai/draft/check", body: payload, timeoutMs: STRUCTURED_AI_TIMEOUT_MS, signal }),
  draftRefine: (payload, signal) => request({ method: "POST", path: "/ai/draft/refine", body: payload, timeoutMs: STRUCTURED_AI_TIMEOUT_MS, signal }),
  searchDraft: (query, signal) => request({ method: "POST", path: "/ai/draft/search", body: { query }, timeoutMs: AI_PROBE_TIMEOUT_MS, signal }),
  refinePrompt: (body, signal) => request({ method: "POST", path: "/ai/refine", body: { body }, timeoutMs: STRUCTURED_AI_TIMEOUT_MS, signal }),
  /**
   * 逐条 AI 补全技能名与描述（`POST /ai/skill-descriptor`；规格 §7.6 的「AI 补全名称与描述」）。
   *
   * `body` 必填（宿主空 body 直接 400「缺少 body」）；`title` / `summary` / `tags` 是上下文，
   * 宿主原样喂给提示词。走 `AI_TIMEOUT_MS`（同 /ai/polish）；
   * AI 不可用 → 宿主 **503**，经 `call()` 变成带 status 的 ApiError（失败必须可见）。
   */
  aiSkillDescriptor: (input) => request({ method: "POST", path: "/ai/skill-descriptor", body: input, timeoutMs: AI_TIMEOUT_MS }),
  // ── 技能导出（P7 T2）──────────────────────────────────────────────────
  /**
   * 导出为官方 DSH 技能（`POST /skills/export`）。**不设超时**（写盘，同其余非 AI 路由，
   * 保持 P4 行为）。错误映射全部走 `call()` 的信封路径，调用方**按 status 分类**、不匹配文案：
   *   · 400 技能名非法 / description 兜底链全空（宿主原文）；
   *   · 404 提示词不存在；
   *   · 409 带宿主锁定的技能名及 `conflictToken`；确认后仅用该凭据重试。
   * 缺省不发的键由 `JSON.stringify` 丢弃：只传 `promptId` 时宿主自己推名字，候选序为
   * `prompt.skillName（非空）→ body.name → descriptor?.name`（**唯一事实源**：`routes.ts` 的技能导出分支）。
   */
  exportPromptAsSkill: (input) => request({ method: "POST", path: "/skills/export", body: input }),
  // ── 提示词：单条读写（P6）──────────────────────────────────────────────
  /** 单条读取，不复用缓存；确认取用时传 signal，使等待有界且可取消。 */
  getPrompt: (id, signal) => request({
    method: "GET",
    path: "/prompts/" + encodeURIComponent(id),
    timeoutMs: signal ? PROMPT_VERIFICATION_TIMEOUT_MS : void 0,
    signal,
    cache: "no-store"
  }),
  /** 软删除：进回收站（规格 §4.4），故返回的是「已删除」而不是被删实体。 */
  deletePrompt: (id) => request({ method: "DELETE", path: "/prompts/" + encodeURIComponent(id) }),
  // ── 标签（P6）──────────────────────────────────────────────────────────
  listTags: () => request({ method: "GET", path: "/tags" }),
  createTag: (name) => request({ method: "POST", path: "/tags", body: { name } }),
  /** 改名：旧名是路径段，新名在新体（宿主 PUT 只读 body.to）。 */
  renameTag: (from, to) => request({ method: "PUT", path: "/tags/" + encodeURIComponent(from), body: { to } }),
  /** 在用标签宿主回 400 并带用量（信封失败 → ApiError.status === 400），调用方按状态分类。 */
  deleteTag: (name) => request({ method: "DELETE", path: "/tags/" + encodeURIComponent(name) }),
  // ── 回收站（P6）────────────────────────────────────────────────────────
  listTrash: () => request({ method: "GET", path: "/trash" }),
  restoreTrash: (id) => request({ method: "POST", path: "/trash/" + encodeURIComponent(id) + "/restore" }),
  deleteTrash: (id) => request({ method: "DELETE", path: "/trash/" + encodeURIComponent(id) }),
  /**
   * 清空回收站（T7 ⑦ / 修复轮 1）。回执**同时**给两样：
   *   · `removed` = 被删**条数**（既有形状，未变——不破坏任何既有读法）；
   *   · `ids` = 被**物理删除的 id 列表**——客户端按**它**清 per-prompt meta（`prompt-meta.ts#deletePrompts`）；
   *     面板列出的 items 是**打开那一刻**的快照，清空与列表之间的竞态窗口内新增的行同样被删，
   *     却不在快照里（按快照清键就会留下残键）。`ids.length === removed`。
   */
  emptyTrash: () => request({ method: "DELETE", path: "/trash" }),
  // ── 导入导出（P6）──────────────────────────────────────────────────────
  /**
   * 导入备份。**只是信封封装，语义照宿主**（P6-4 裁定）：confirm 不为 true 时宿主只回预览
   * （applied: false + stats），且**不**自动淘汰超限条目（「导入不淘汰」是用户裁定）。
   * confirm 缺省时不发该键（宿主同判为未确认），调用方显式传 true 才落库。
   */
  importBackup: (backup, confirm) => request({ method: "POST", path: "/import", body: makeImportRequest(backup, confirm) }),
  /** 把备份写到宿主可写的绝对路径目录；文件名由服务端生成（客户端不能指定任意文件名）。 */
  exportBackup: (dir) => request({ method: "POST", path: "/export/save", body: { dir } })
};

// src/first-line.ts
function firstNonEmptyLine(text) {
  const line = text.split(/\r\n|\n|\r/).find((candidate) => candidate.trim() !== "") ?? "";
  return line.trim();
}

// src/client/utils/template.ts
function parseVariables(body) {
  const out = [];
  for (const m of body.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)) {
    const name = m[1].trim();
    if (name && !out.includes(name)) out.push(name);
  }
  return out;
}
function templateValue(values, name) {
  const value = Object.hasOwn(values, name) ? values[name] : void 0;
  return value?.trim() ? value : void 0;
}
function unfilledVariables(names, values) {
  return names.filter((name) => templateValue(values, name) === void 0);
}
function fillTemplate(body, values) {
  return body.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (whole, raw) => {
    return templateValue(values, raw.trim()) ?? whole;
  });
}
function needsValues(body) {
  return parseVariables(body).length > 0;
}
function templateMemoryKey(promptId) {
  return `pl:template-var-memory:${promptId}`;
}
function parseMemory(raw) {
  if (raw.trim() === "") return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, value]) => typeof value === "string"));
  } catch (err) {
    console.warn("[prompt-enhancer] \u6A21\u677F\u53D8\u91CF\u8BB0\u5FC6\u4E0D\u662F\u5408\u6CD5 JSON", err);
    return {};
  }
}
function pickRemembered(body, memory) {
  return Object.fromEntries(parseVariables(body).flatMap((name) => {
    const value = templateValue(memory, name);
    return value === void 0 ? [] : [[name, value]];
  }));
}
function initialTemplateValues(body, variables) {
  const configured = new Map(variables.map((variable) => [variable.name, variable]));
  const entries = [];
  for (const name of parseVariables(body)) {
    const value = configured.get(name)?.defaultValue;
    if (value !== void 0) entries.push([name, value]);
  }
  return Object.fromEntries(entries);
}
function updateTemplateVariable(variables, name, field, value) {
  return [
    ...variables.filter((item) => item.name !== name),
    { ...variables.find((item) => item.name === name), name, [field]: value }
  ];
}

// src/client/utils/ai-flow.ts
function keepVariablesFor(draft) {
  return needsValues(draft);
}
function libraryCreateInput(refined, originalDraft) {
  const firstLine = firstNonEmptyLine(originalDraft);
  return {
    // AI 标题只有空白字符时等于没给标题：判据用 trim，兜底后才交给 clampTitle。
    title: clampTitle(refined.title.trim() || firstLine),
    body: originalDraft,
    tags: refined.tags.slice(0, 1),
    summary: refined.summary
  };
}
function needsWriteBack(refinedBody, originalDraft) {
  return refinedBody !== originalDraft;
}
async function writeBackRefined(input) {
  const updated = await input.update(input.promptId, {
    body: input.body,
    aiWriteBack: true,
    ...input.contentVersion ? { contentVersion: input.contentVersion } : {},
    ...input.variables?.length ? { variables: input.variables } : {}
  });
  try {
    await input.seed(input.promptId);
  } catch (err) {
    console.warn("[prompt-enhancer] \u5199\u56DE\u6210\u529F\u4F46\u65B9\u5411\u8BB0\u5F55\u64AD\u79CD\u5931\u8D25\uFF08\u91CD\u5F00\u8BE6\u60C5\u9875\u4F1A\u9000\u56DE\u4E2D\u6027\u6807\u6CE8\uFF09", err);
  }
  return updated;
}
function canToggle(current2) {
  return Boolean(current2.sourceBody);
}
function errorName(err) {
  if (typeof err !== "object" || err === null) return void 0;
  const name = err.name;
  return typeof name === "string" ? name : void 0;
}
function statusOf(err) {
  if (typeof err !== "object" || err === null || !("status" in err)) return void 0;
  const status = err.status;
  return typeof status === "number" ? status : void 0;
}
function isProbeTimeout(err) {
  return err instanceof ApiError && err.probe;
}
function errorCodeOf(err) {
  return err instanceof ApiError ? err.code : void 0;
}
function keyForCode(code) {
  switch (code) {
    case "no-llm":
      return "ai.code.noLlm";
    case "route":
      return "ai.code.route";
    case "timeout":
      return "ai.code.timeout";
    case "empty-output":
      return "ai.code.emptyOutput";
    case "parse":
      return "ai.code.parse";
    case "schema-mismatch":
      return "ai.code.schemaMismatch";
    default:
      return "ai.fail";
  }
}
function isLocalTimeout(err) {
  return errorName(err) === "TimeoutError";
}
function aiErrorKey(err) {
  if (isProbeTimeout(err)) return "ai.probeTimeout";
  const code = errorCodeOf(err);
  if (code !== void 0) return keyForCode(code);
  if (isLocalTimeout(err)) return "ai.timeout";
  if (statusOf(err) === 503) return "ai.unavailable";
  return "ai.fail";
}
function refinedBodySections(body, suggestions, selected) {
  const additions = suggestions.filter((_, index) => selected.includes(index));
  return [
    { text: additions.length ? body.trimEnd() : body, addition: false },
    ...additions.map((text) => ({ text: "\n\n" + text, addition: true }))
  ];
}
function missingVariables(original, result) {
  const present = new Set(parseVariables(result));
  return parseVariables(original).filter((name) => !present.has(name));
}
function markAddedVariables(body, original) {
  const existing = new Set(parseVariables(original));
  return body.split(/(\{\{[^{}]+\}\})/g).map((text, index) => {
    const name = index % 2 === 1 ? parseVariables(text)[0] : void 0;
    return { text, name, added: name !== void 0 && !existing.has(name) };
  });
}

// src/client/utils/template-save.ts
function savedTemplatePreview({ body, sourceBody }) {
  const max = 120;
  return {
    hint: canToggle({ sourceBody }) ? "ai.toggleMoved" : "ai.sameAsOriginal",
    text: body.length > max ? body.slice(0, max) + "\u2026" : body
  };
}
async function saveTemplate({ original, metadata, body, variables }, deps) {
  const writeBack = needsWriteBack(body, original);
  let outcome;
  try {
    outcome = await deps.create({
      ...libraryCreateInput(metadata, original),
      ...!writeBack && variables.length ? { variables } : {}
    });
  } catch (err) {
    console.warn("[prompt-enhancer] \u5B58\u5165\u8BCD\u5E93\u5931\u8D25", err);
    return deps.isAlive() ? { kind: "saveFailed", reason: reasonOf(err) } : void 0;
  }
  if (!deps.isAlive()) return;
  if (!outcome.ok) return { kind: "cancelled" };
  const { prompt } = outcome;
  const evicted = outcome.evicted.length > 0;
  if (!writeBack) return { kind: "saved", prompt, evicted };
  return finishWriteBack(
    { promptId: prompt.id, contentVersion: prompt.contentVersion, body, variables, evicted },
    deps,
    "[prompt-enhancer] \u4F18\u5316\u7A3F\u5199\u56DE\u5931\u8D25\uFF08\u539F\u6587\u5DF2\u5165\u5E93\uFF09"
  );
}
function retryTemplateWriteBack(pending, deps) {
  return finishWriteBack(pending, deps, "[prompt-enhancer] \u4F18\u5316\u7A3F\u5199\u56DE\u91CD\u8BD5\u5931\u8D25");
}
async function finishWriteBack(pending, { update, seed, notify, isAlive }, failureMessage) {
  try {
    const prompt = await writeBackRefined({ ...pending, update, seed });
    notify();
    return isAlive() ? { kind: "saved", prompt, evicted: pending.evicted } : void 0;
  } catch (err) {
    console.warn(failureMessage, err);
    return isAlive() ? { kind: "writeBackFailed", reason: reasonOf(err), pending } : void 0;
  }
}

// src/client/utils/dialog-style.ts
var backdrop = {
  position: "fixed",
  inset: 0,
  zIndex: 100,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 20,
  background: "rgba(0, 0, 0, 0.35)"
};
function surface(width, height) {
  return {
    ...overlayBase,
    display: "flex",
    flexDirection: "column",
    width,
    height,
    maxWidth: "calc(100vw - 40px)",
    maxHeight: "calc(100vh - 40px)",
    overflow: "hidden",
    fontSize: 12
  };
}
var dialogHeader = {
  display: "flex",
  flexDirection: "column",
  gap: 6,
  padding: "10px 12px",
  borderBottom: `1px solid ${TOKEN.border}`,
  flex: "0 0 auto"
};
var dialogHeaderTop = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  flexWrap: "wrap"
};
var dialogHeaderBottom = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  flexWrap: "wrap"
};
var dialogTitle = { color: TOKEN.fg, fontSize: 14, fontWeight: 600, overflowWrap: "anywhere" };
var dialogTabs = {
  display: "flex",
  gap: 4,
  flex: "1 1 auto",
  minWidth: 0,
  flexWrap: "wrap"
};
function dialogTab(active) {
  return {
    padding: "2px 10px",
    fontSize: 11,
    lineHeight: "18px",
    color: active ? TOKEN.fg : TOKEN.muted,
    background: active ? TOKEN.hover : "transparent",
    border: 0,
    borderRadius: 6,
    fontWeight: active ? 600 : 400,
    cursor: "pointer",
    whiteSpace: "nowrap",
    flex: "0 0 auto"
  };
}
var dialogBody = {
  flex: "1 1 auto",
  minHeight: 0,
  overflowY: "auto",
  display: "flex",
  flexDirection: "column",
  gap: 8,
  padding: 12
};
var toolbar = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: 6,
  flex: "0 0 auto"
};
var textInput = {
  boxSizing: "border-box",
  minWidth: 0,
  padding: "4px 8px",
  color: TOKEN.fg,
  background: "transparent",
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 6,
  fontSize: 12,
  fontFamily: "inherit"
};
var textArea = {
  ...textInput,
  width: "100%",
  resize: "vertical",
  padding: "6px 8px",
  lineHeight: 1.5
};
var select = { ...textInput, cursor: "pointer" };
var fieldLabel = { color: TOKEN.muted, fontSize: 11, flex: "0 0 auto", width: 42 };
var button = {
  padding: "2px 8px",
  fontSize: 11,
  lineHeight: "16px",
  color: TOKEN.fg,
  background: "transparent",
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 6,
  cursor: "pointer",
  flex: "0 0 auto"
};
var primaryButton = { ...button, borderColor: TOKEN.accent, color: TOKEN.accent };
var actions = { display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end", flex: "0 0 auto" };
var muted = { color: TOKEN.muted, fontSize: 11, overflowWrap: "anywhere" };
var errorText = {
  display: "flex",
  flexDirection: "column",
  gap: 2,
  color: TOKEN.fg,
  fontSize: 11
};
var errorDetail = { color: TOKEN.muted, overflowWrap: "anywhere" };
var listRow = {
  display: "flex",
  alignItems: "flex-start",
  gap: 8,
  padding: "6px 0",
  borderTop: `1px solid ${TOKEN.border}`
};
var rowText = { display: "flex", flexDirection: "column", gap: 2, flex: "1 1 auto", minWidth: 0 };
var rowTitle = {
  color: TOKEN.fg,
  fontSize: 12,
  fontWeight: 600,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap"
};
var rowMeta = { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4 };
var tagChip = {
  color: TOKEN.accent,
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 999,
  padding: "0 6px",
  fontSize: 10
};
var compareGrid = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 };
var compareBlock = { display: "flex", flexDirection: "column", gap: 2, minWidth: 0 };
var compareHead = { color: TOKEN.muted, fontSize: 11, fontWeight: 600 };
var compareBody = {
  flex: "1 1 auto",
  minHeight: 0,
  maxHeight: 180,
  overflowY: "auto",
  color: TOKEN.fg,
  fontSize: 11,
  lineHeight: 1.5,
  whiteSpace: "pre-wrap",
  overflowWrap: "anywhere",
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 6,
  padding: "4px 6px"
};

// src/client/components/TemplateVariableFields.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
function TemplateVariableFields({ names, variables, t, onChange }) {
  return names.map((name) => {
    const variable = variables.find((item) => item.name === name);
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("fieldset", { style: FIELDS, children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("legend", { style: { overflowWrap: "anywhere", maxWidth: "100%" }, children: name }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { style: FIELD, children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { style: LABEL, children: t("vars.description") }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
          "input",
          {
            style: INPUT,
            value: variable?.description ?? "",
            onChange: (event) => onChange(name, "description", event.currentTarget.value)
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { style: FIELD, children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { style: LABEL, children: t("vars.defaultValue") }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
          "input",
          {
            style: INPUT,
            value: variable?.defaultValue ?? "",
            onChange: (event) => onChange(name, "defaultValue", event.currentTarget.value)
          }
        )
      ] })
    ] }, name);
  });
}
var FIELDS = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))",
  gap: 8,
  minWidth: 0,
  border: 0,
  margin: "8px 0",
  padding: 0
};
var FIELD = { display: "grid", gap: 4, minWidth: 0 };
var LABEL = { color: TOKEN.muted, fontSize: 12 };
var INPUT = { ...textInput, fontSize: 13, padding: "7px 9px" };

// src/client/components/PromptTemplateResult.tsx
var import_jsx_runtime4 = require("react/jsx-runtime");
function PromptTemplateResult({
  t,
  session,
  final,
  saveResult,
  draftChanged,
  copyLabel,
  applyLabel,
  onEdit,
  onTry,
  onCopy,
  onSave,
  onRetryWriteBack,
  onBackToDraft,
  onClose
}) {
  if (saveResult?.kind === "writeBackFailed") {
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(import_jsx_runtime4.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { role: "alert", style: ERROR, children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: t("ai.writeBackFail") }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { style: ERROR_DETAIL, title: saveResult.reason, children: saveResult.reason })
      ] }),
      saveResult.pending.evicted && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { style: MUTED, children: t("ai.evicted") }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { style: ACTIONS, children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", style: PANEL_BUTTON, onClick: onRetryWriteBack, children: t("ai.retryWriteBack") }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", style: PANEL_BUTTON, onClick: onClose, children: t("ai.close") })
      ] })
    ] });
  }
  if (saveResult?.kind === "saved") {
    const preview = savedTemplatePreview(saveResult.prompt);
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(import_jsx_runtime4.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { role: "status", "aria-live": "polite", style: MUTED, children: t("ai.saved") }),
      saveResult.evicted && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { style: MUTED, children: t("ai.evicted") }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { style: MUTED, children: t(preview.hint) }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { style: PREVIEW, children: preview.text }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { style: ACTIONS, children: onBackToDraft ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", style: PANEL_BUTTON, onClick: onBackToDraft, children: t("ai.draft.backToResult") }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", style: PANEL_BUTTON, onClick: onClose, children: t("ai.close") }) })
    ] });
  }
  const { baseBody, metadata, original, selected, suggestions, view } = session;
  const { canUse, missing, names, sections, variables } = final;
  const showOriginal = view === "original";
  const setView = (view2) => onEdit({ type: "view", view: view2 });
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(import_jsx_runtime4.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { style: PILLS, children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", style: pill(view === "final"), "aria-pressed": view === "final", onClick: () => setView("final"), children: t("ai.finalTemplate") }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", style: pill(view === "edit"), "aria-pressed": view === "edit", onClick: () => setView("edit"), children: t("ai.editTemplate") }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", style: pill(showOriginal), "aria-pressed": showOriginal, onClick: () => setView("original"), children: t("ai.original") })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { style: RESULT_CONTENT, children: [
      draftChanged && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { role: "alert", style: MUTED, children: t("ai.draftChanged") }),
      missing.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { role: "alert", style: PILLS, children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { style: MUTED, children: [
          t("ai.missingVariables"),
          " ",
          missing.join(", ")
        ] }),
        view !== "edit" && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", style: PANEL_BUTTON, onClick: () => setView("edit"), children: t("ai.editTemplate") })
      ] }),
      saveResult?.kind === "saveFailed" && /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { role: "alert", style: ERROR, children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: t("ai.saveFail") }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { style: ERROR_DETAIL, children: saveResult.reason })
      ] }),
      view === "final" ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("pre", { role: "region", "aria-label": t("ai.finalTemplate"), tabIndex: 0, style: FINAL_PREVIEW, children: sections.map(({ fragments, addition }, index) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { style: addition ? ADDED_SUGGESTION : void 0, children: fragments.map(({ text, name, added }, position) => added && name !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", style: ADDED_VARIABLE, onClick: () => onTry(name), children: text }, position) : text) }, index)) }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
        "textarea",
        {
          autoFocus: view === "edit",
          value: showOriginal ? original : baseBody,
          readOnly: showOriginal,
          "aria-label": t(showOriginal ? "ai.original" : "ai.editTemplate"),
          onChange: (ev) => onEdit({ type: "body", body: ev.target.value }),
          style: TEMPLATE_EDITOR
        },
        view
      ),
      !showOriginal && /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { style: RESULT_OPTIONS, children: [
        suggestions.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("details", { style: RESULT_DETAILS, children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("summary", { style: RESULT_SUMMARY, children: [
            t("ai.suggestions"),
            " ",
            /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { style: MUTED, children: [
              selected.length,
              "/",
              suggestions.length
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("fieldset", { style: SUGGESTIONS, "aria-label": t("ai.suggestions"), children: suggestions.map((suggestion, index) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("label", { style: SUGGESTION2, children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("input", { type: "checkbox", checked: selected.includes(index), onChange: (event) => onEdit({ type: "suggestion", index, checked: event.currentTarget.checked }) }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: suggestion })
          ] }, suggestion)) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("details", { style: RESULT_DETAILS, children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("summary", { style: RESULT_SUMMARY, children: t("ai.entryDetails") }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("dl", { style: META, children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("dt", { style: META_KEY, children: t("ai.fieldTitle") }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("dd", { style: META_VALUE, children: metadata.title }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("dt", { style: META_KEY, children: t("ai.fieldTags") }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("dd", { style: META_VALUE, children: metadata.tags.join(" / ") }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("dt", { style: META_KEY, children: t("ai.fieldSummary") }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("dd", { style: META_VALUE, children: metadata.summary })
          ] }),
          names.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { style: RESULT_DETAILS, children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { style: HEADER, children: t("vars.settings") }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
              TemplateVariableFields,
              {
                names,
                variables,
                t,
                onChange: (name, field, value) => onEdit({ type: "variable", name, field, value })
              }
            )
          ] })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("footer", { style: RESULT_ACTIONS, children: [
      onBackToDraft && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", style: PANEL_BUTTON, onClick: onBackToDraft, children: t("ai.draft.backToResult") }),
      view === "final" ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(import_jsx_runtime4.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", style: PANEL_BUTTON, disabled: !canUse, onClick: onSave, children: t("ai.save") }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", style: PANEL_BUTTON, disabled: !canUse, onClick: onCopy, children: t(copyLabel) }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", style: PRIMARY, disabled: !canUse, onClick: () => onTry(), children: t(applyLabel) })
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", style: PRIMARY, onClick: () => setView("final"), children: t("ai.viewFinalTemplate") })
    ] })
  ] });
}
var ERROR = { display: "flex", flexDirection: "column", gap: 2, color: TOKEN.fg, fontSize: 11 };
var ERROR_DETAIL = { color: TOKEN.muted, overflowWrap: "anywhere" };
var META = { display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", margin: "4px 0 0", columnGap: 10, rowGap: 4, alignItems: "baseline" };
var META_KEY = { color: TOKEN.muted, fontSize: 11, whiteSpace: "nowrap" };
var META_VALUE = { margin: 0, color: TOKEN.fg, overflowWrap: "anywhere" };
var SUGGESTIONS = { display: "grid", gap: 8, margin: 0, minWidth: 0, border: 0, padding: "4px 0 2px" };
var SUGGESTION2 = { display: "flex", alignItems: "flex-start", gap: 6, overflowWrap: "anywhere", lineHeight: 1.55 };
var TEMPLATE_EDITOR = { ...TEXTAREA, flex: "1 1 0", minHeight: "clamp(100px, 29dvh, 220px)", padding: "10px 11px", fontSize: 13, lineHeight: 1.6 };
var RESULT_OPTIONS = { flex: "0 0 auto", maxHeight: "min(128px, 20dvh)", overflowY: "auto" };
var RESULT_DETAILS = { flex: "0 0 auto", borderTop: `1px solid ${TOKEN.border}` };
var RESULT_SUMMARY = { cursor: "pointer", padding: "6px 0", fontWeight: 600 };
var FINAL_PREVIEW = { ...TEMPLATE_EDITOR, margin: 0, resize: "none", whiteSpace: "pre-wrap", overflowWrap: "anywhere", overflowY: "auto" };
var ADDED_VARIABLE = { background: TOKEN.hover, color: TOKEN.accent, border: 0, padding: 0, font: "inherit", cursor: "pointer", textDecoration: "underline" };
var ADDED_SUGGESTION = { color: TONE.success, fontStyle: "italic" };

// src/host/text.ts
var PLACEHOLDER = /\{\{\s*([^{}]+?)\s*\}\}/g;
function placeholderLiterals(body) {
  return [...body.matchAll(PLACEHOLDER)].filter((match) => match[1].trim()).map((match) => match[0]);
}
function preservesLiterals(original, candidate) {
  const counts = /* @__PURE__ */ new Map();
  for (const literal of candidate) counts.set(literal, (counts.get(literal) ?? 0) + 1);
  for (const literal of original) {
    const count = counts.get(literal) ?? 0;
    if (count === 0) return false;
    counts.set(literal, count - 1);
  }
  return true;
}
var CODE = /`+[^`\r\n]+`+/g;
var FENCED_CODE = /^ {0,3}(`{3,}|~{3,})[^\r\n]*\r?\n[\s\S]*?^ {0,3}\1[ \t]*$/gm;
var COMMAND = /\b(?:(?:npm|pnpm|yarn|bun)\s+run[ \t]+[\w:.\-]+|(?:git|npm|pnpm|yarn|bun|docker|kubectl|cargo|pip)\b[ \t]+[\w\-]+)(?:[ \t]+--?[\w\-]+)*/g;
var PATH = /(?:[A-Za-z]:[\\/]|(?:https?:\/|\.{1,2}|~)?\/|\b[\w.\-]+[\\/])(?:[\w.\-]+[\\/])*[\w.\-]+/g;
var NUMERIC_RATIO_OR_DATE = /^\d+(?:[\\/]\d+)+$/;
var NUMERIC_OR_PERCENT = /^\d+(?:[.,]\d+)*%?$/;
var REAL_PATH_HINT = /^(?:[A-Za-z]:[\\/]|https?:\/|\.{1,2}[\\/]|~?[\\/])|\.[A-Za-z0-9]{1,8}$/;
function extractProtectedLiterals(body) {
  const placeholders = placeholderLiterals(body);
  const inlineCode = [...body.matchAll(CODE)].map((match) => match[0].replace(/^`+|`+$/g, "").trim()).filter((item) => item && !NUMERIC_OR_PERCENT.test(item));
  const fencedCode = [...body.matchAll(FENCED_CODE)].map((match) => match[0]);
  const commands = [...body.matchAll(COMMAND)].map((match) => match[0]);
  const paths = [...body.matchAll(PATH)].map((match) => match[0].replace(/\.+$/, "")).filter(
    (item) => item && !NUMERIC_RATIO_OR_DATE.test(item) && (REAL_PATH_HINT.test(item) || item.split(/[\\/]/).length >= 3)
  );
  return {
    placeholders,
    code: [...inlineCode, ...fencedCode],
    commands,
    paths
  };
}

// src/draft-constraints.ts
var CLAUSE_SPLIT = /[。！？；;\n,，!?]|\.(?=\s|$)|(?:但是?|不过|然而|(?<!不)而是|改为|\bbut\b|\bhowever\b|\binstead\b)/gi;
var NON_NEGATING_PREFIXES = /(?:(?:无需|无须|不用|不需要)\s*(?:确认|审批|批准|等待|询问|请示|授权)|(?:不要|别|切勿)(?:忘记|忘了|漏掉|遗漏|忽略|跳过)|未经(?:授权|允许|确认)\s*(?:直接|即可|就)?\s*允许|\bno\s+need\s+to\s+(?:ask|wait|confirm|approve)(?:\s+before)?)/gi;
var ZH_NEGATION_MULTI = /(?:禁止|不得|不要|不可|不能|切勿|严禁|避免|不允许|无权|无需|无须|不准|勿|未(?:经|获)[^，,。！？；;\n]{0,16}(?:不得|不要|不可|不能|不准|不)|拒绝|否决|排除|不采用|不使用|不要使用|不用|不要用|而不是|而非|放弃)/;
var ZH_NEGATION_SINGLE = /(?:^|[^一-龥])[不无](?![符合同论视妨断管错仅止]|可避免|得不|不)/;
var ZH_NEGATION_VERB = /[不无](?:进行|执行|开启|自动|直接|擅自|允许|需要|再|去|会|将|能|可|得|要|用|使用|采用|包含|写入|写库|修改|删除|上传|联网|同步)(?:[^，,。！？；;\n]{0,4})?$/;
var EN_NEGATION = /\b(?:do not|don't|must not|mustn't|never|cannot|can't|forbid(?:den|s)?|prohibit(?:ed|s)?|disallow(?:ed|s)?|avoid|reject(?:ed|s)?|exclude(?:d|s)?|no|not|without)\b/i;
function isClauseNegated(text, index) {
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
var REJECT_PREFIX_ZH = /^(?:明确否决|已否决|否决|拒绝|排除|不用|不要用|不使用|不要使用|禁止使用|不得使用|不采用|放弃)\s*/;
var REJECT_PREFIX_EN = /^(?:do not use|don't use|avoid|reject|exclude|no)\s+/i;
var REJECT_SUFFIX = /[。！.!；;，,、\s]+$/;
var GENERIC_TARGETS = /* @__PURE__ */ new Set([
  "\u65B9\u6848",
  "\u65B9\u6CD5",
  "\u529F\u80FD",
  "\u8FD9\u4E2A",
  "\u90A3\u4E2A",
  "\u5B83",
  "\u5B83\u4EEC",
  "\u8FD9\u9879",
  "\u8BE5\u9879",
  "\u8FD9\u4E9B",
  "\u90A3\u4E9B",
  "\u8FD9\u4E2A\u65B9\u6848",
  "\u90A3\u4E2A\u65B9\u6848",
  "\u8BE5\u65B9\u6848",
  "\u6B64\u65B9\u6848",
  "\u8FD9\u4E2A\u65B9\u6CD5",
  "\u90A3\u4E2A\u65B9\u6CD5",
  "\u8BE5\u529F\u80FD",
  "\u8FD9\u4E2A\u529F\u80FD",
  "option",
  "plan",
  "approach",
  "method",
  "feature",
  "it",
  "this",
  "that",
  "this option",
  "that option",
  "this plan",
  "that plan",
  "this approach"
]);
function extractRejectedTarget(text) {
  const trimmed = text.trim().replace(REJECT_SUFFIX, "");
  const stripped = trimmed.replace(REJECT_PREFIX_ZH, "").replace(REJECT_PREFIX_EN, "").trim().replace(REJECT_SUFFIX, "");
  if (stripped.length < 2) return void 0;
  if (GENERIC_TARGETS.has(stripped.toLowerCase())) return void 0;
  return stripped;
}
var READONLY_TRIGGER = /(只读|禁写|禁改|禁删|禁止写入|不得写入|不可写入|不准写入|不要写入|不能写入|不可修改|禁止修改|不得修改|不要修改|不能修改|禁止删除|不得删除|不要删除|不能删除|禁止写库|不得写库|不得改动|禁止改动|不要改动|不能改动|只取表头|read[\s-]?only|do not (?:write|modify|delete|edit)|must not (?:write|modify|delete|edit)|no writes?)/i;
var OFFLINE_TRIGGER = /(离线|仅本地|禁联网|禁云端|禁上传|禁止联网|不得联网|不要联网|不能联网|不联网|禁止云端|不得云端|不上传|禁止上传|不得上传|不要上传|不能上传|禁止外发|不得外发|不要外发|不能外发|offline|local[\s-]?only|no network|do not upload|must not upload)/i;
var WRITE_ACTION_PATTERN = /(?:写入|写库|写回|修改(?:文件|仓库|数据库|原库|代码|配置|原数据|内容)|改写(?:文件|数据库|配置|原文件)|更新(?:数据库|原库|配置|文件)|覆盖(?:原文件|文件|配置)|覆写|落盘|删除(?:文件|数据|记录|表|目录)|清空(?:数据库|表|目录)|执行\s*写操作|\b(?:writ(?:e|ing)(?:\s+back)?\s+to\s+(?:the\s+)?(?:db|database|file|disk|repo|repository|config)|(?:modify|modifying|edit|editing|overwrite|overwriting|delete|deleting|drop|dropping)\s+(?:the\s+)?(?:file|files|repo|repository|code|config|database|db|records?|table))\b)/gi;
var NETWORK_ACTION_PATTERN = /(?:云端同步|实时同步|上传到云|上传至云|上传到|上传至|自动上传|上传|联网|外发|发送到云|发送至外部|\b(?:sync(?:ing)?\s+to\s+(?:the\s+)?cloud|cloud\s+sync|upload(?:ing)?(?:\s+to)?|send(?:ing)?\s+to\s+(?:the\s+)?cloud|call(?:ing)?\s+external\s+api)\b)/gi;
function findAffirmativeMatch(text, pattern) {
  const regex = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g");
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (!isClauseNegated(text, match.index)) return match[0];
  }
  return void 0;
}
function findReadonlyWriteConflictMatch(ruleText, body) {
  return READONLY_TRIGGER.test(ruleText) ? findAffirmativeMatch(body, WRITE_ACTION_PATTERN) : void 0;
}
function findOfflineNetworkConflictMatch(ruleText, body) {
  return OFFLINE_TRIGGER.test(ruleText) ? findAffirmativeMatch(body, NETWORK_ACTION_PATTERN) : void 0;
}
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function targetPattern(target) {
  const escaped = escapeRegExp(target);
  const isAscii = /^[\x20-\x7E]+$/.test(target);
  if (isAscii) {
    return new RegExp(`(?<![A-Za-z0-9_])${escaped}(?![A-Za-z0-9_])`, "gi");
  }
  return new RegExp(escaped, "g");
}
function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let pos = 0;
  while ((pos = haystack.indexOf(needle, pos)) !== -1) {
    count += 1;
    pos += needle.length;
  }
  return count;
}
function placeholderName(literal) {
  return literal.slice(2, -2).trim();
}
function filterCoveredCode(code, commands, paths) {
  const covered = /* @__PURE__ */ new Set([...commands, ...paths]);
  return code.filter((item) => !covered.has(item));
}
function maskLiterals(body, spans) {
  let out = body;
  for (const span of spans) {
    if (span) out = out.split(span).join(" ");
  }
  return out;
}
function preservesCodeLiterals(required, maskedBody, bodyCode) {
  const counts = /* @__PURE__ */ new Map();
  for (const literal of bodyCode) counts.set(literal, (counts.get(literal) ?? 0) + 1);
  const requiredCounts = /* @__PURE__ */ new Map();
  for (const literal of required) requiredCounts.set(literal, (requiredCounts.get(literal) ?? 0) + 1);
  for (const [literal, need] of requiredCounts) {
    const wrapped = counts.get(literal) ?? 0;
    const raw = countOccurrences(maskedBody, literal);
    if (Math.max(wrapped, raw) < need) return false;
  }
  return true;
}
function checkEffectiveHardConstraints(body, set) {
  const violations = [];
  const warnings = [];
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
    if (!violatedForConstraint && (constraint.origin === "requirement" || constraint.origin === "confirmation") && constraint.id !== "self-readonly" && constraint.id !== "self-offline") {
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
    warnings
  };
}

// src/draft-limits.ts
var DRAFT_LIMITS = {
  executor: 1e3,
  references: 4e3,
  fragment: 4e3,
  answer: 2e3,
  sources: 4,
  url: 2048,
  title: 180,
  snippet: 700,
  evidence: 128,
  briefBytes: 8192,
  pageBytes: 20 * 1024 * 1024
};
function draftJsonBytes(value) {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}
function draftPageFits(snapshots) {
  let total = 0;
  for (const snapshot2 of snapshots) {
    total += draftJsonBytes(snapshot2);
    if (total > DRAFT_LIMITS.pageBytes) return false;
  }
  return true;
}

// src/client/utils/draft-session.ts
var isBlank = (value) => !value || !value.trim();
function nextId(session, prefix) {
  const seq = session.nextSeq + 1;
  return [`${prefix}${seq}`, seq];
}
function makeGuard(session, requestId, revision = session.revision) {
  return {
    instanceId: session.scope.instanceId,
    chatId: session.scope.chatId,
    entryGeneration: session.scope.entryGeneration,
    sessionId: session.sessionId,
    revision,
    authVersion: session.auth.version,
    requestId
  };
}
function guardsMatch(session, guard) {
  const current2 = session.inFlight?.guard;
  return !!current2 && current2.requestId === guard.requestId && current2.instanceId === session.scope.instanceId && current2.chatId === session.scope.chatId && current2.entryGeneration === session.scope.entryGeneration && current2.sessionId === session.sessionId && current2.revision === session.revision && current2.authVersion === session.auth.version && guard.instanceId === session.scope.instanceId && guard.chatId === session.scope.chatId && guard.entryGeneration === session.scope.entryGeneration && guard.sessionId === session.sessionId && guard.revision === session.revision && guard.authVersion === session.auth.version;
}
function assignQuestions(questions, startSeq) {
  let seq = startSeq;
  const shown = [];
  const drafts = {};
  for (const q of questions) {
    seq += 1;
    const id = `q${seq}`;
    shown.push({ ...q, id });
    drafts[id] = { selected: [], text: "" };
  }
  return { shown, drafts, nextSeq: seq };
}
function answerLength(answer) {
  const textLen = answer.text?.length ?? 0;
  return answer.type === "text" ? textLen : answer.selected.reduce((sum, opt) => sum + opt.length, textLen);
}
function collectDraftAnswers(session) {
  const answers = [];
  for (const q of session.questions) {
    const draft = session.answerDrafts[q.id];
    if (!draft) continue;
    const trimmedText = draft.text.trim();
    if (q.type === "text") {
      if (!trimmedText) continue;
      const ans2 = { id: q.id, question: q.question, type: "text", text: trimmedText };
      if (answerLength(ans2) > DRAFT_LIMITS.answer) return { ok: false, code: "input-limit" };
      answers.push(ans2);
      continue;
    }
    const validSelected = draft.selected.filter((opt) => q.options.includes(opt));
    if (validSelected.length === 0 && !trimmedText) continue;
    if (q.type === "single" && validSelected.length > 1) return { ok: false, code: "invalid-input" };
    const ans = {
      id: q.id,
      question: q.question,
      type: q.type,
      options: [...q.options],
      selected: validSelected,
      ...trimmedText ? { text: trimmedText } : {}
    };
    if (answerLength(ans) > DRAFT_LIMITS.answer) return { ok: false, code: "input-limit" };
    answers.push(ans);
  }
  return { ok: true, answers };
}
function evidenceToWire(record) {
  if (record.status !== "active") return void 0;
  if (record.origin === "answer") {
    if (!record.question || !record.answerType) return void 0;
    const text = record.effectiveText ?? record.text;
    if (record.answerType === "text") {
      return { id: record.id, origin: "answer", question: record.question, type: "text", text };
    }
    if (!record.options) return void 0;
    return {
      id: record.id,
      origin: "answer",
      question: record.question,
      type: record.answerType,
      options: [...record.options],
      selected: [...record.selected ?? []],
      ...text ? { text } : {}
    };
  }
  if (record.origin === "correction") {
    return {
      id: record.id,
      origin: "correction",
      text: record.effectiveText ?? record.text,
      ...record.replaces && !record.appliedToTarget ? { replaces: record.replaces } : {}
    };
  }
  return {
    id: record.id,
    origin: record.origin,
    text: record.effectiveText ?? record.text
  };
}
function effectiveExecutorOf(session) {
  return session.effectiveExecutor ?? session.executor;
}
function answerToEvidence(answer, extra = {}) {
  if (answer.type === "text") {
    return {
      id: answer.id,
      origin: "answer",
      status: "active",
      question: answer.question,
      answerType: "text",
      text: answer.text,
      ...extra
    };
  }
  return {
    id: answer.id,
    origin: "answer",
    status: "active",
    question: answer.question,
    answerType: answer.type,
    options: [...answer.options],
    selected: [...answer.selected],
    text: answer.text ?? "",
    ...extra
  };
}
function projectBriefForIds(brief, allowedIds) {
  if (!brief) return void 0;
  const items = brief.items.filter((item) => item.sourceIds.length > 0 && item.sourceIds.every((id) => allowedIds.has(id)));
  const projected = {
    goal: brief.goal,
    stage: brief.stage,
    deliverable: brief.deliverable,
    items
  };
  return draftJsonBytes(projected) <= DRAFT_LIMITS.briefBytes ? projected : void 0;
}
function collectBriefSourceIds(brief) {
  const ids = /* @__PURE__ */ new Set();
  for (const item of brief.items) {
    for (const id of item.sourceIds) ids.add(id);
  }
  return [...ids];
}
function isResultAllowedForAction(action, mode, kind) {
  if (kind === "draft") return action !== "correct" && action !== "explore";
  if (mode !== "smart") return false;
  if (kind === "reviewed") return action !== "start" && action !== "revise";
  return true;
}
function bumpRevision(session) {
  return session.revision + 1;
}
function createDraftWorkspace(scope2, composerBaseline, options = {}) {
  const idea = composerBaseline.trim() ? composerBaseline : "";
  return {
    scope: { ...scope2 },
    sessionId: options.sessionId ?? `${scope2.instanceId}:${scope2.chatId}:${scope2.entryGeneration}`,
    composerBaseline,
    ...options.composerSnapshot ? { composerBaselineSnapshot: { ...options.composerSnapshot } } : {},
    idea,
    effectiveIdea: idea,
    executor: "",
    references: [],
    sources: [],
    query: "",
    auth: {
      ...options.target ? { target: { ...options.target } } : {},
      chatFragments: [],
      revokedSourceIds: [],
      revokedSnapshotIds: [],
      version: 0
    },
    step: "idea",
    roundCount: 0,
    committedTurnIds: [],
    questions: [],
    questionsSourceIds: [],
    stoppedSourceIds: [],
    answerDrafts: {},
    evidence: [],
    briefSourceIds: [],
    briefTainted: false,
    reviewItems: [],
    body: "",
    feedback: "",
    viewingOldDraft: false,
    revision: 0,
    requirementsRevision: 0,
    nextSeq: 0
  };
}
function canFillWorkspaceExample(session) {
  return session.step === "idea" && isBlank(session.idea);
}
function editDraftWorkspace(session, edit) {
  const rev = bumpRevision(session);
  switch (edit.type) {
    case "idea":
      return { ...session, idea: edit.value, effectiveIdea: edit.value, revision: rev };
    case "executor":
      return { ...session, executor: edit.value, effectiveExecutor: void 0, revision: rev };
    case "fillExample":
      if (!canFillWorkspaceExample(session)) return session;
      return { ...session, idea: edit.value, effectiveIdea: edit.value, revision: rev };
    case "references":
      return { ...session, references: [...edit.references], revision: rev };
    case "query":
      return { ...session, query: edit.value, search: void 0, sources: [], revision: rev };
    case "searched": {
      if (edit.search.status !== "found") {
        return { ...session, search: edit.search, sources: [], revision: rev };
      }
      let seq = session.nextSeq;
      const sources = edit.search.sources.slice(0, DRAFT_LIMITS.sources).map((src) => {
        seq += 1;
        return {
          id: `s${seq}`,
          url: src.url,
          ...src.title !== void 0 ? { title: src.title } : {},
          ...src.snippet !== void 0 ? { snippet: src.snippet } : {}
        };
      });
      return { ...session, search: edit.search, sources, nextSeq: seq, revision: rev };
    }
    case "toggleOption": {
      const q = session.questions.find((item) => item.id === edit.questionId);
      if (!q || q.type === "text" || !q.options.includes(edit.option)) return session;
      const current2 = session.answerDrafts[q.id] ?? { selected: [], text: "" };
      const exists = current2.selected.includes(edit.option);
      const selected = q.type === "single" ? exists ? [] : [edit.option] : exists ? current2.selected.filter((opt) => opt !== edit.option) : [...current2.selected, edit.option];
      return {
        ...session,
        answerDrafts: { ...session.answerDrafts, [q.id]: { ...current2, selected } },
        revision: rev
      };
    }
    case "answerText": {
      const q = session.questions.find((item) => item.id === edit.questionId);
      if (!q) return session;
      const current2 = session.answerDrafts[q.id] ?? { selected: [], text: "" };
      return {
        ...session,
        answerDrafts: { ...session.answerDrafts, [q.id]: { ...current2, text: edit.text } },
        revision: rev
      };
    }
    case "continueCheckpoint": {
      if (session.step !== "checkpoint" || !session.checkpoint) return session;
      const assigned = assignQuestions(session.checkpoint.stagedQuestions, session.nextSeq);
      const [turnId, nextSeq] = nextId({ ...session, nextSeq: assigned.nextSeq }, "t");
      return {
        ...session,
        step: "questions",
        questions: assigned.shown,
        answerDrafts: assigned.drafts,
        currentTurnId: turnId,
        checkpoint: void 0,
        revision: rev,
        nextSeq
      };
    }
    case "body":
      if (session.viewingOldDraft) return session;
      return { ...session, body: edit.value, revision: rev };
    case "feedback":
      return { ...session, feedback: edit.value, revision: rev };
    case "addEvidence": {
      const [autoId, nextSeq] = nextId(session, "e");
      const record = {
        ...edit.entry,
        id: edit.entry.id ?? autoId,
        status: edit.entry.status ?? "active"
      };
      return {
        ...session,
        evidence: [...session.evidence, record],
        requirementsRevision: session.requirementsRevision + 1,
        revision: rev,
        nextSeq: edit.entry.id ? session.nextSeq : nextSeq
      };
    }
    case "tightenRestriction": {
      if (isBlank(edit.text)) return session;
      const [id, nextSeq] = nextId(session, "r");
      const record = {
        id,
        origin: "requirement",
        status: "active",
        text: edit.text.trim(),
        hard: true,
        tightenedRestriction: true
      };
      return {
        ...session,
        evidence: [...session.evidence, record],
        requirementsRevision: session.requirementsRevision + 1,
        revision: rev,
        nextSeq
      };
    }
  }
}
function countOccurrences2(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let pos = 0;
  while ((pos = haystack.indexOf(needle, pos)) !== -1) {
    count += 1;
    pos += needle.length;
  }
  return count;
}
function isHardConstraint(record) {
  return record.hard === true || record.tightenedRestriction === true || record.origin === "requirement" || record.origin === "confirmation";
}
function inspectDraftConflicts(session, text = session.body) {
  const hardConflicts = [];
  const seenConflicts = /* @__PURE__ */ new Set();
  const reviewNeeded = [];
  const normalized = text.trim();
  const effective = deriveWorkspaceEffectiveConstraints(session);
  for (const constraint of effective.constraints) {
    const roMatch = findReadonlyWriteConflictMatch(constraint.text, normalized);
    if (roMatch) {
      const key = `readonly-write-conflict:${roMatch}`;
      if (!seenConflicts.has(key)) {
        seenConflicts.add(key);
        hardConflicts.push({ kind: "readonly-write-conflict", sourceId: constraint.id, match: roMatch });
      }
    }
    const offMatch = findOfflineNetworkConflictMatch(constraint.text, normalized);
    if (offMatch) {
      const key = `offline-sync-conflict:${offMatch}`;
      if (!seenConflicts.has(key)) {
        seenConflicts.add(key);
        hardConflicts.push({ kind: "offline-sync-conflict", sourceId: constraint.id, match: offMatch });
      }
    }
  }
  for (const ev of session.evidence) {
    if (ev.status !== "active" || !isHardConstraint(ev)) continue;
    const ruleText = (ev.effectiveText ?? ev.text).trim();
    const corePhrase = ruleText.replace(/[。！.!；;]+$/, "");
    if (corePhrase && !normalized.includes(corePhrase)) {
      reviewNeeded.push({ kind: "hard-requirement-deleted", sourceId: ev.id, text: ruleText });
    }
  }
  return { hardConflicts, reviewNeeded };
}
function extractReplacementBetweenAnchors(modelBody, body, oldValue) {
  const idx = modelBody.indexOf(oldValue);
  if (idx === -1) return void 0;
  const prefix = modelBody.slice(Math.max(0, idx - 3), idx);
  const suffix = modelBody.slice(idx + oldValue.length, idx + oldValue.length + 3);
  if (!prefix && !suffix) return void 0;
  const pIdx = prefix ? body.indexOf(prefix) : 0;
  if (pIdx === -1) return void 0;
  const start = pIdx + prefix.length;
  const sIdx = suffix ? body.indexOf(suffix, start) : body.length;
  if (sIdx === -1) return void 0;
  const candidate = body.slice(start, sIdx).trim();
  if (!candidate || candidate === oldValue || candidate.length > 64) return void 0;
  return candidate;
}
function detectManualChoiceReplacements(session, alloc) {
  if (!session.result || session.body === session.result.modelBody) return [];
  const { modelBody } = session.result;
  const replacements = [];
  for (const ev of session.evidence) {
    if (ev.status !== "active" || isHardConstraint(ev) || ev.origin === "rejection") continue;
    const candidates = ev.origin === "answer" && ev.answerType !== "text" && ev.selected?.length ? ev.selected : ev.origin === "correction" && (ev.effectiveText ?? ev.text).length <= 32 ? [ev.effectiveText ?? ev.text] : [];
    for (const oldVal of candidates) {
      if (!oldVal || countOccurrences2(modelBody, oldVal) !== 1 || session.body.includes(oldVal)) continue;
      let newVal = ev.options?.find((opt) => opt !== oldVal && session.body.includes(opt));
      if (!newVal) newVal = extractReplacementBetweenAnchors(modelBody, session.body, oldVal);
      if (newVal) {
        replacements.push({ sourceId: ev.id, oldValue: oldVal, newValue: newVal, correctionId: alloc("mc") });
      }
    }
  }
  return replacements;
}
function sourceTextById(session, id) {
  if (id === "idea") return session.effectiveIdea;
  if (id === "executor") return effectiveExecutorOf(session) || void 0;
  const ev = session.evidence.find((item) => item.id === id && item.status === "active");
  if (ev) {
    if (ev.origin === "answer" && ev.selected?.length) {
      return [...ev.selected, ev.effectiveText ?? ev.text].filter(Boolean).join(" / ");
    }
    return ev.effectiveText ?? ev.text;
  }
  const ref = session.references.find((item) => item.id === id);
  if (ref) return ref.text;
  const src = session.sources.find((item) => item.id === id);
  if (src) return [src.title, src.snippet, src.url].filter(Boolean).join(" ");
  const chat = session.auth.chatFragments.find((item) => item.id === id);
  if (chat) return chat.text;
  return void 0;
}
function targetsSource(ev, targetId, byId) {
  if (ev.status !== "active" || ev.origin !== "correction") return false;
  const visited = /* @__PURE__ */ new Set();
  let current2 = ev;
  while (current2?.replaces) {
    const nextId3 = current2.replaces.id;
    if (nextId3 === targetId) return true;
    if (visited.has(nextId3)) return false;
    visited.add(nextId3);
    const parent = byId.get(nextId3);
    if (!parent || parent.origin !== "correction") return false;
    current2 = parent;
  }
  return false;
}
function applyCorrectionUpdate(session, correction, newBrief) {
  const targetId = correction.replaces.id;
  const quote = correction.replaces.quote;
  const pendingReferenced = /* @__PURE__ */ new Set();
  for (const item of newBrief.items) {
    if (item.kind === "pending") {
      for (const sid of item.sourceIds) pendingReferenced.add(sid);
    }
  }
  const byId = new Map(session.evidence.map((ev) => [ev.id, ev]));
  let effectiveIdea = session.effectiveIdea;
  let effectiveExecutor = session.effectiveExecutor;
  const reviewItems = [...session.reviewItems];
  let ambiguous = false;
  let appliedToTarget = false;
  const supersedePriorWhole = /* @__PURE__ */ new Set();
  const supersedePriorQuote = quote === void 0 ? void 0 : quote.trim();
  if (targetId === "idea" && quote !== void 0) {
    const occ = countOccurrences2(effectiveIdea, quote);
    if (occ === 1) {
      effectiveIdea = effectiveIdea.replace(quote, correction.text);
      appliedToTarget = true;
    } else if (occ >= 2) {
      ambiguous = true;
      reviewItems.push({ sourceId: "idea", reason: "ambiguous-quote", quote });
    }
  } else if (targetId === "idea" && quote === void 0) {
    effectiveIdea = correction.text;
    appliedToTarget = true;
    supersedePriorWhole.add("idea");
  } else if (targetId === "executor" && quote !== void 0) {
    const currentExec = effectiveExecutorOf(session);
    const occ = countOccurrences2(currentExec, quote);
    if (occ === 1) {
      effectiveExecutor = currentExec.replace(quote, correction.text);
      appliedToTarget = true;
    } else if (occ >= 2) {
      ambiguous = true;
      reviewItems.push({ sourceId: "executor", reason: "ambiguous-quote", quote });
    }
  } else if (targetId === "executor" && quote === void 0) {
    effectiveExecutor = correction.text;
    appliedToTarget = true;
    supersedePriorWhole.add("executor");
  }
  const evidence = session.evidence.map((ev) => {
    if (ev.id === targetId && ev.status === "active") {
      if (quote === void 0) {
        supersedePriorWhole.add(targetId);
        return { ...ev, status: "superseded", supersededBy: correction.id };
      }
      if (ev.origin === "answer" && ev.selected?.includes(quote)) {
        const remaining = ev.selected.filter((opt) => opt !== quote);
        const rawText = ev.effectiveText ?? ev.text;
        const textOcc = countOccurrences2(rawText, quote);
        if (textOcc >= 2) {
          ambiguous = true;
          reviewItems.push({ sourceId: ev.id, reason: "ambiguous-quote", quote });
          return { ...ev, status: "needs-review", reviewReason: "ambiguous-quote" };
        }
        const nextText = textOcc === 1 ? rawText.replace(quote, correction.text) : rawText;
        if (remaining.length === 0 && !nextText.trim()) {
          supersedePriorWhole.add(targetId);
          return { ...ev, status: "superseded", supersededBy: correction.id };
        }
        appliedToTarget = true;
        return { ...ev, selected: remaining, ...textOcc === 1 ? { effectiveText: nextText } : {} };
      }
      const sourceText = ev.effectiveText ?? ev.text;
      const occ = countOccurrences2(sourceText, quote);
      if (occ === 1) {
        appliedToTarget = true;
        return { ...ev, effectiveText: sourceText.replace(quote, correction.text) };
      }
      if (occ >= 2) {
        ambiguous = true;
        reviewItems.push({ sourceId: ev.id, reason: "ambiguous-quote", quote });
        return { ...ev, status: "needs-review", reviewReason: "ambiguous-quote" };
      }
      return ev;
    }
    if (ev.status === "active" && ev.origin === "correction" && targetsSource(ev, targetId, byId)) {
      if (quote === void 0 && (supersedePriorWhole.has(targetId) || !ambiguous)) {
        return { ...ev, status: "superseded", supersededBy: correction.id };
      }
      if (appliedToTarget && supersedePriorQuote !== void 0 && (ev.effectiveText ?? ev.text).trim() === supersedePriorQuote) {
        return { ...ev, status: "superseded", supersededBy: correction.id };
      }
    }
    if (ev.status === "active" && ev.origin !== "rejection" && !ev.tightenedRestriction) {
      const dependent = ev.dependsOn?.includes(targetId) || pendingReferenced.has(ev.id);
      if (dependent) {
        return { ...ev, status: "needs-review", reviewReason: `depends-on:${targetId}` };
      }
    }
    return ev;
  });
  if (!ambiguous) {
    evidence.push({
      id: correction.id,
      origin: "correction",
      status: "active",
      text: correction.text,
      replaces: correction.replaces,
      ...appliedToTarget ? { appliedToTarget: true } : {}
    });
  } else {
    evidence.push({
      id: correction.id,
      origin: "correction",
      status: "needs-review",
      text: correction.text,
      replaces: correction.replaces,
      reviewReason: "ambiguous-quote"
    });
  }
  return { evidence, effectiveIdea, effectiveExecutor, reviewItems };
}
function viewOldDraft(session) {
  if (!session.result || session.viewingOldDraft) return session;
  return {
    ...session,
    viewingOldDraft: true,
    viewingOldDraftFrom: session.step,
    step: "result",
    revision: bumpRevision(session)
  };
}
function exitOldDraft(session) {
  if (!session.viewingOldDraft) return session;
  return {
    ...session,
    step: session.viewingOldDraftFrom ?? "result",
    viewingOldDraft: false,
    viewingOldDraftFrom: void 0,
    revision: bumpRevision(session)
  };
}
function targetsEqual(a, b) {
  return !!a && !!b && a.provider === b.provider && a.model === b.model && a.bindingVersion === b.bindingVersion;
}
function adoptOldDraft(session) {
  if (!session.result) return { ok: false, code: "no-draft" };
  if (needsBodyReauthorization(session, session.result.modelBody)) return { ok: false, code: "reauth-required" };
  const report = inspectDraftConflicts(session, session.result.modelBody);
  if (report.hardConflicts.length > 0) return { ok: false, code: "hard-conflict" };
  return {
    ok: true,
    session: {
      ...session,
      step: "result",
      body: session.result.modelBody,
      viewingOldDraft: false,
      viewingOldDraftFrom: void 0,
      revision: bumpRevision(session)
    }
  };
}
function hasUnreauthorizedTaint(session, target, body) {
  const result = session.result;
  if (!result || result.taintedSourceIds.length === 0) return false;
  const revoked = new Set(session.auth.revokedSourceIds);
  const hitRevoked = result.taintedSourceIds.some((id) => revoked.has(id));
  const receiverChanged = !!result.generatedTarget && !targetsEqual(result.generatedTarget, target);
  if (!hitRevoked && !receiverChanged) return false;
  const reauth = result.reauthorizedFor;
  return !reauth || reauth.body !== body || reauth.authVersion !== session.auth.version || reauth.target.provider !== target.provider || reauth.target.model !== target.model || reauth.target.bindingVersion !== target.bindingVersion;
}
function needsBodyReauthorization(session, body = session.body) {
  const result = session.result;
  if (!result || result.taintedSourceIds.length === 0) return false;
  if (session.auth.target) return hasUnreauthorizedTaint(session, session.auth.target, body);
  return result.taintedSourceIds.some((id) => session.auth.revokedSourceIds.includes(id));
}
function hasRevocableOrDerivedContent(session) {
  return session.auth.chatFragments.length > 0 || session.briefTainted || session.questionsSourceIds.length > 0 || session.stoppedSourceIds.length > 0 || (session.result?.taintedSourceIds.length ?? 0) > 0 || !!session.result?.reauthorizedFor || (session.pendingOverwrite?.candidate.taintedSourceIds.length ?? 0) > 0 || session.evidence.some((ev) => ev.status === "active" && (ev.derivedFromSourceIds?.length ?? 0) > 0);
}
function collectRequestTaint(request2, prior) {
  const ids = new Set(prior?.taintedSourceIds ?? []);
  for (const frag of request2.input.chat ?? []) ids.add(frag.id);
  return [...ids];
}
function buildResultRecord(generationId, result, requirementsRevision, taintedSourceIds, generatedTarget) {
  return {
    generationId,
    modelBody: result.body,
    basis: result.brief,
    brief: result.brief,
    assumptions: [...result.assumptions],
    missingInputs: [...result.missingInputs ?? []],
    toVerify: [...result.toVerify ?? []],
    requirementsRevision,
    taintedSourceIds: [...taintedSourceIds],
    ...generatedTarget ? { generatedTarget: { ...generatedTarget } } : {},
    basisValid: true
  };
}
function prepareDraftTurn(session, intent) {
  if (session.inFlight) return { ok: false, code: "busy" };
  if (session.pendingOverwrite) return { ok: false, code: "busy" };
  const target = session.auth.target;
  if (!target) return { ok: false, code: "not-configured" };
  if (isBlank(session.effectiveIdea)) return { ok: false, code: "invalid-input" };
  if (session.auth.chatFragments.length > 0 && session.auth.chatAuthorizedTarget && !targetsEqual(session.auth.chatAuthorizedTarget, target)) {
    return { ok: false, code: "reauth-required" };
  }
  if ((intent.action === "revise" || intent.action === "explore" || intent.action === "regenerate") && hasUnreauthorizedTaint(session, target, session.body)) {
    return { ok: false, code: "reauth-required" };
  }
  let seq = session.nextSeq;
  const alloc = (prefix) => {
    seq += 1;
    return `${prefix}${seq}`;
  };
  const allowedIds = /* @__PURE__ */ new Set(["idea"]);
  const input = { idea: session.effectiveIdea };
  const trimmedExecutor = effectiveExecutorOf(session).trim();
  if (trimmedExecutor) {
    if (trimmedExecutor.length > DRAFT_LIMITS.executor) return { ok: false, code: "input-limit" };
    input.executor = trimmedExecutor;
    allowedIds.add("executor");
  }
  let dynamicCount = 0;
  if (session.references.length > 0) {
    let refTotal = 0;
    for (const ref of session.references) {
      refTotal += ref.text.length;
      if (refTotal > DRAFT_LIMITS.references) return { ok: false, code: "input-limit" };
      allowedIds.add(ref.id);
      dynamicCount += 1;
    }
    input.references = session.references.map((r) => ({ id: r.id, purpose: r.purpose, text: r.text }));
  }
  if (session.auth.chatFragments.length > 0) {
    for (const frag of session.auth.chatFragments) {
      if (frag.text.length > DRAFT_LIMITS.fragment) return { ok: false, code: "input-limit" };
      allowedIds.add(frag.id);
      dynamicCount += 1;
    }
    input.chat = session.auth.chatFragments.map((c) => ({ id: c.id, role: c.role, text: c.text }));
  }
  if (session.sources.length > 0) {
    if (session.sources.length > DRAFT_LIMITS.sources) return { ok: false, code: "input-limit" };
    for (const src of session.sources) {
      allowedIds.add(src.id);
      dynamicCount += 1;
    }
    input.sources = session.sources.map((s) => ({
      id: s.id,
      url: s.url,
      ...s.title !== void 0 ? { title: s.title } : {},
      ...s.snippet !== void 0 ? { snippet: s.snippet } : {}
    }));
  }
  const manualReplacements = session.pendingRevision?.manualReplacements ? [...session.pendingRevision.manualReplacements] : intent.action === "revise" ? detectManualChoiceReplacements(session, alloc) : [];
  const replacedIds = new Set(manualReplacements.map((r) => r.sourceId));
  const evidenceWire = [];
  for (const record of session.evidence) {
    if (replacedIds.has(record.id)) continue;
    const wire = evidenceToWire(record);
    if (!wire) continue;
    evidenceWire.push(wire);
    allowedIds.add(wire.id);
    dynamicCount += 1;
  }
  for (const rep of manualReplacements) {
    evidenceWire.push({ id: rep.correctionId, origin: "correction", text: rep.newValue, replaces: { id: rep.sourceId, quote: rep.oldValue } });
    allowedIds.add(rep.correctionId);
    dynamicCount += 1;
  }
  if (evidenceWire.length > 0) input.evidence = evidenceWire;
  if (dynamicCount > DRAFT_LIMITS.evidence) return { ok: false, code: "input-limit" };
  let request2;
  let nextTurnId = session.currentTurnId;
  if (intent.action === "start") {
    const brief = !session.briefTainted ? projectBriefForIds(session.brief, allowedIds) : void 0;
    if (brief) input.brief = brief;
    request2 = { action: "start", mode: intent.mode, target, input };
  } else if (intent.action === "explore") {
    if (!session.result || isBlank(session.body)) return { ok: false, code: "invalid-input" };
    const basis = !session.briefTainted && session.result.basisValid ? projectBriefForIds(session.result.basis, allowedIds) : void 0;
    const safeBasis = basis ?? {
      goal: session.effectiveIdea,
      stage: "explore",
      deliverable: "\u63D0\u793A\u8BCD",
      items: []
    };
    const brief = !session.briefTainted ? projectBriefForIds(session.brief, allowedIds) : void 0;
    if (brief) input.brief = brief;
    request2 = { action: "explore", mode: "smart", target, input, body: session.body, basis: safeBasis };
  } else if (intent.action === "regenerate") {
    const brief = !session.briefTainted ? projectBriefForIds(session.brief, allowedIds) : void 0;
    if (brief) input.brief = brief;
    request2 = { action: "regenerate", mode: "direct", target, input };
  } else if (intent.action === "correct") {
    const replaces = intent.correction.replaces;
    const sourceText = sourceTextById(session, replaces.id);
    if (sourceText === void 0 || !allowedIds.has(replaces.id)) return { ok: false, code: "invalid-input" };
    if (replaces.quote !== void 0) {
      if (!replaces.quote.trim() || countOccurrences2(sourceText, replaces.quote) === 0) {
        return { ok: false, code: "quote-not-found" };
      }
    }
    if (isBlank(intent.correction.text) || intent.correction.text.length > DRAFT_LIMITS.answer) {
      return { ok: false, code: intent.correction.text.length > DRAFT_LIMITS.answer ? "input-limit" : "invalid-input" };
    }
    if (replaces.id === "executor") {
      const resultingExec = replaces.quote === void 0 ? intent.correction.text : countOccurrences2(sourceText, replaces.quote) === 1 ? sourceText.replace(replaces.quote, intent.correction.text) : sourceText;
      if (resultingExec.trim().length > DRAFT_LIMITS.executor) return { ok: false, code: "input-limit" };
    }
    const corrId = alloc("c");
    if (dynamicCount + 1 + (session.pendingRevision ? 1 : 0) > DRAFT_LIMITS.evidence) return { ok: false, code: "input-limit" };
    if (session.pendingRevision) allowedIds.add(session.pendingRevision.id);
    const brief = !session.briefTainted ? projectBriefForIds(session.brief, allowedIds) : void 0;
    if (brief) input.brief = brief;
    const correction = { id: corrId, text: intent.correction.text, replaces: { ...replaces } };
    request2 = {
      action: "correct",
      mode: "smart",
      target,
      input,
      correction,
      ...session.pendingRevision ? { revision: { id: session.pendingRevision.id, body: session.pendingRevision.body, feedback: session.pendingRevision.feedback } } : {}
    };
  } else if (intent.action === "revise") {
    const pending = session.pendingRevision;
    if (pending) {
      if (dynamicCount + 1 > DRAFT_LIMITS.evidence) return { ok: false, code: "input-limit" };
      allowedIds.add(pending.id);
      const brief = !session.briefTainted ? projectBriefForIds(session.brief, allowedIds) : void 0;
      if (brief) input.brief = brief;
      request2 = {
        action: "revise",
        mode: intent.mode,
        target,
        input,
        revision: { id: pending.id, body: pending.body, feedback: pending.feedback }
      };
    } else {
      if (!session.result || isBlank(session.body) || isBlank(session.feedback)) return { ok: false, code: "invalid-input" };
      const trimmedFeedback = session.feedback.trim();
      if (trimmedFeedback.length > DRAFT_FEEDBACK_MAX_LENGTH) return { ok: false, code: "input-limit" };
      if (dynamicCount + 1 > DRAFT_LIMITS.evidence) return { ok: false, code: "input-limit" };
      const revId = alloc("f");
      allowedIds.add(revId);
      const brief = !session.briefTainted ? projectBriefForIds(session.brief, allowedIds) : void 0;
      if (brief) input.brief = brief;
      request2 = {
        action: "revise",
        mode: intent.mode,
        target,
        input,
        revision: { id: revId, body: session.body, feedback: trimmedFeedback }
      };
    }
  } else if (intent.action === "answer") {
    const finishOnly = intent.mode === "direct" && (session.step === "checkpoint" || session.step === "stopped" && session.stopped?.origin === "answer");
    if (finishOnly) {
      const lastTurnId = session.lastCommittedTurnId;
      if (!lastTurnId) return { ok: false, code: "invalid-input" };
      if (dynamicCount + (session.pendingRevision ? 1 : 0) > DRAFT_LIMITS.evidence) return { ok: false, code: "input-limit" };
      if (session.pendingRevision) allowedIds.add(session.pendingRevision.id);
      const brief = !session.briefTainted ? projectBriefForIds(session.brief, allowedIds) : void 0;
      if (brief) input.brief = brief;
      const revisionPatch = session.pendingRevision ? { revision: { id: session.pendingRevision.id, body: session.pendingRevision.body, feedback: session.pendingRevision.feedback } } : {};
      request2 = {
        action: "answer",
        mode: "direct",
        target,
        input,
        ...revisionPatch,
        turn: { id: lastTurnId, answers: [], finishOnly: true }
      };
    } else {
      if (session.step !== "questions") return { ok: false, code: "invalid-input" };
      const collected = collectDraftAnswers(session);
      if (!collected.ok) return collected;
      if (intent.mode === "smart" && collected.answers.length === 0) return { ok: false, code: "invalid-input" };
      if (dynamicCount + collected.answers.length + (session.pendingRevision ? 1 : 0) > DRAFT_LIMITS.evidence) return { ok: false, code: "input-limit" };
      if (session.pendingRevision) allowedIds.add(session.pendingRevision.id);
      const brief = !session.briefTainted ? projectBriefForIds(session.brief, allowedIds) : void 0;
      if (brief) input.brief = brief;
      for (const ans of collected.answers) allowedIds.add(ans.id);
      const turnId = nextTurnId ?? alloc("t");
      nextTurnId = turnId;
      const revisionPatch = session.pendingRevision ? { revision: { id: session.pendingRevision.id, body: session.pendingRevision.body, feedback: session.pendingRevision.feedback } } : {};
      request2 = intent.mode === "smart" ? { action: "answer", mode: "smart", target, input, ...revisionPatch, turn: { id: turnId, answers: collected.answers } } : { action: "answer", mode: "direct", target, input, ...revisionPatch, turn: { id: turnId, answers: collected.answers } };
    }
  } else {
    return { ok: false, code: "invalid-input" };
  }
  if (draftJsonBytes(request2) > MAX_REQUEST_BODY_BYTES) return { ok: false, code: "input-limit" };
  const requestId = alloc("req");
  const nextRevision = session.revision + 1;
  const guard = makeGuard(session, requestId, nextRevision);
  const hasRevocableOrDerived = hasRevocableOrDerivedContent(session);
  const nextSession = {
    ...session,
    currentTurnId: nextTurnId,
    revision: nextRevision,
    nextSeq: seq,
    lastFailure: void 0,
    inFlight: {
      guard,
      intent,
      request: request2,
      hasRevocableOrDerived,
      preStep: session.step,
      ...manualReplacements.length > 0 ? { manualReplacements } : {}
    }
  };
  return { ok: true, session: nextSession, request: request2, guard, hasRevocableOrDerived };
}
function collectBriefAndChatSourceIds(brief, request2) {
  const ids = new Set(collectBriefSourceIds(brief));
  for (const frag of request2.input.chat ?? []) ids.add(frag.id);
  return [...ids];
}
function toQuestionsState(base, request2, brief, questions, startSeq, extra = {}, priorResult) {
  const assigned = assignQuestions(questions, startSeq);
  const nextSeq = assigned.nextSeq + 1;
  return {
    ...base,
    step: "questions",
    questions: assigned.shown,
    questionsSourceIds: collectRequestTaint(request2, priorResult),
    answerDrafts: assigned.drafts,
    currentTurnId: `t${nextSeq}`,
    checkpoint: void 0,
    stopped: void 0,
    stoppedSourceIds: [],
    brief,
    briefSourceIds: collectBriefAndChatSourceIds(brief, request2),
    briefTainted: false,
    viewingOldDraft: false,
    viewingOldDraftFrom: void 0,
    nextSeq,
    ...extra
  };
}
function toResultState(base, request2, record, nextSeq, extra = {}) {
  return {
    ...base,
    step: "result",
    questions: [],
    questionsSourceIds: [],
    answerDrafts: {},
    currentTurnId: void 0,
    checkpoint: void 0,
    stopped: void 0,
    stoppedSourceIds: [],
    brief: record.brief,
    briefSourceIds: collectBriefAndChatSourceIds(record.brief, request2),
    briefTainted: false,
    result: record,
    body: record.modelBody,
    feedback: "",
    viewingOldDraft: false,
    viewingOldDraftFrom: void 0,
    nextSeq,
    ...extra
  };
}
function commitDraftTurn(session, guard, result) {
  if (!guardsMatch(session, guard) || !session.inFlight) return { ok: false, code: "stale-guard" };
  const { request: request2 } = session.inFlight;
  if (!isResultAllowedForAction(request2.action, request2.mode, result.kind)) {
    return { ok: false, code: "schema-mismatch" };
  }
  let seq = session.nextSeq;
  const base = {
    ...session,
    inFlight: void 0,
    lastFailure: void 0,
    revision: session.revision + 1
  };
  const briefSourceIds = collectBriefAndChatSourceIds(result.brief, request2);
  const requestTaint = collectRequestTaint(request2, request2.action === "start" ? void 0 : base.result);
  if (request2.action === "start") {
    if (result.kind === "clarify") {
      return {
        ok: true,
        session: toQuestionsState(base, request2, result.brief, result.questions, seq)
      };
    }
    if (result.kind === "draft") {
      seq += 1;
      const record = buildResultRecord(`gen${seq}`, result, base.requirementsRevision, requestTaint, request2.target);
      return { ok: true, session: toResultState(base, request2, record, seq) };
    }
    return { ok: false, code: "schema-mismatch" };
  }
  if (request2.action === "explore") {
    if (result.kind === "draft") return { ok: false, code: "schema-mismatch" };
    seq += 1;
    if (result.kind === "clarify") {
      return {
        ok: true,
        session: toQuestionsState(base, request2, result.brief, result.questions, seq, {
          exploreGroup: { id: `exp${seq}`, roundCount: 0, evidenceIds: [] }
        }, base.result)
      };
    }
    return {
      ok: true,
      session: {
        ...base,
        step: "stopped",
        questions: [],
        questionsSourceIds: [],
        answerDrafts: {},
        currentTurnId: void 0,
        stopped: { origin: "explore", reason: result.reason },
        stoppedSourceIds: requestTaint,
        exploreGroup: void 0,
        brief: result.brief,
        briefSourceIds,
        briefTainted: false,
        nextSeq: seq
      }
    };
  }
  if (request2.action === "answer") {
    const isFinishOnly = request2.mode === "direct" && request2.turn.finishOnly === true;
    const turnId = request2.turn.id;
    if (!isFinishOnly && base.committedTurnIds.includes(turnId)) return { ok: false, code: "duplicate-turn" };
    const nextRoundCount = isFinishOnly ? base.roundCount : base.roundCount + 1;
    const tagExtra = {
      ...isFinishOnly ? {} : { round: nextRoundCount, turnId },
      ...base.exploreGroup ? { exploreGroupId: base.exploreGroup.id } : {},
      ...base.reviseGroup ? { reviseGroupId: base.reviseGroup.id } : {},
      ...base.questionsSourceIds.length > 0 ? { derivedFromSourceIds: base.questionsSourceIds } : {}
    };
    const addedAnswers = isFinishOnly ? [] : request2.turn.answers.map((ans) => answerToEvidence(ans, tagExtra));
    const addedIds = addedAnswers.map((a) => a.id);
    const newEvidence = isFinishOnly ? base.evidence : [...base.evidence, ...addedAnswers];
    const nextCommitted = isFinishOnly ? base.committedTurnIds : [...base.committedTurnIds, turnId];
    const nextExploreGroup = base.exploreGroup ? {
      ...base.exploreGroup,
      roundCount: base.exploreGroup.roundCount + (isFinishOnly ? 0 : 1),
      evidenceIds: [...base.exploreGroup.evidenceIds, ...addedIds]
    } : void 0;
    const nextReviseGroup = base.reviseGroup ? {
      ...base.reviseGroup,
      roundCount: base.reviseGroup.roundCount + (isFinishOnly ? 0 : 1),
      evidenceIds: [...base.reviseGroup.evidenceIds, ...addedIds]
    } : void 0;
    if (result.kind === "draft") {
      seq += 1;
      const record = buildResultRecord(`gen${seq}`, result, base.requirementsRevision, requestTaint, request2.target);
      if (base.exploreGroup && base.result && base.body !== base.result.modelBody) {
        return {
          ok: true,
          session: {
            ...base,
            roundCount: nextRoundCount,
            committedTurnIds: nextCommitted,
            lastCommittedTurnId: isFinishOnly ? base.lastCommittedTurnId : turnId,
            currentTurnId: void 0,
            evidence: newEvidence,
            exploreGroup: nextExploreGroup,
            pendingOverwrite: { candidate: record, from: "explore" },
            nextSeq: seq
          }
        };
      }
      let finalEvidence = newEvidence;
      let undo = base.exploreGroup ? void 0 : base.undo;
      if (base.pendingRevision) {
        const pending = base.pendingRevision;
        for (const rep of pending.manualReplacements ?? []) {
          finalEvidence = applyCorrectionUpdate(
            { ...base, evidence: finalEvidence },
            { id: rep.correctionId, text: rep.newValue, replaces: { id: rep.sourceId, quote: rep.oldValue } },
            result.brief
          ).evidence;
        }
        finalEvidence = [...finalEvidence, {
          id: pending.id,
          origin: "feedback",
          status: "active",
          text: pending.feedback,
          reviseGroupId: pending.groupId
        }];
        if (base.result) {
          undo = {
            previousResult: base.result,
            previousBody: base.body,
            feedbackId: pending.id,
            feedbackText: pending.feedback,
            exclusiveEvidenceIds: [.../* @__PURE__ */ new Set([...pending.evidenceIds, ...base.reviseGroup?.evidenceIds ?? [], ...addedIds])],
            taintedSourceIds: [...base.result.taintedSourceIds],
            previousBrief: base.brief,
            previousBriefSourceIds: [...base.briefSourceIds]
          };
        }
      }
      return {
        ok: true,
        session: toResultState(base, request2, record, seq, {
          roundCount: nextRoundCount,
          committedTurnIds: nextCommitted,
          lastCommittedTurnId: isFinishOnly ? base.lastCommittedTurnId : turnId,
          exploreGroup: void 0,
          reviseGroup: void 0,
          pendingRevision: void 0,
          pendingOverwrite: void 0,
          evidence: finalEvidence,
          undo
        })
      };
    }
    if (result.kind === "reviewed") {
      return {
        ok: true,
        session: {
          ...base,
          step: "stopped",
          roundCount: nextRoundCount,
          committedTurnIds: nextCommitted,
          lastCommittedTurnId: turnId,
          currentTurnId: void 0,
          questions: [],
          questionsSourceIds: [],
          answerDrafts: {},
          checkpoint: void 0,
          stopped: { origin: "answer", reason: result.reason, turnId },
          stoppedSourceIds: requestTaint,
          exploreGroup: nextExploreGroup,
          reviseGroup: nextReviseGroup,
          evidence: newEvidence,
          brief: result.brief,
          briefSourceIds,
          briefTainted: false,
          nextSeq: seq
        }
      };
    }
    const checkpointRound = nextExploreGroup ? nextExploreGroup.roundCount : nextReviseGroup ? nextReviseGroup.roundCount : nextRoundCount;
    if (checkpointRound > 0 && checkpointRound % 3 === 0) {
      const assigned = assignQuestions(result.questions, seq);
      return {
        ok: true,
        session: {
          ...base,
          step: "checkpoint",
          roundCount: nextRoundCount,
          committedTurnIds: nextCommitted,
          lastCommittedTurnId: turnId,
          currentTurnId: void 0,
          questions: [],
          questionsSourceIds: requestTaint,
          answerDrafts: {},
          checkpoint: { stagedQuestions: assigned.shown, afterRound: checkpointRound },
          stopped: void 0,
          exploreGroup: nextExploreGroup,
          reviseGroup: nextReviseGroup,
          evidence: newEvidence,
          brief: result.brief,
          briefSourceIds,
          briefTainted: false,
          nextSeq: assigned.nextSeq
        }
      };
    }
    return {
      ok: true,
      session: toQuestionsState(base, request2, result.brief, result.questions, seq, {
        roundCount: nextRoundCount,
        committedTurnIds: nextCommitted,
        lastCommittedTurnId: turnId,
        exploreGroup: nextExploreGroup,
        reviseGroup: nextReviseGroup,
        evidence: newEvidence
      }, base.result)
    };
  }
  if (request2.action === "correct") {
    const updated = applyCorrectionUpdate(base, request2.correction, result.brief);
    const patch = {
      evidence: updated.evidence,
      effectiveIdea: updated.effectiveIdea,
      effectiveExecutor: updated.effectiveExecutor,
      reviewItems: updated.reviewItems,
      requirementsRevision: base.requirementsRevision + 1
    };
    if (result.kind === "clarify") {
      return { ok: true, session: toQuestionsState(base, request2, result.brief, result.questions, seq, patch, base.result) };
    }
    if (result.kind === "reviewed") {
      return {
        ok: true,
        session: {
          ...base,
          ...patch,
          step: "stopped",
          questions: [],
          questionsSourceIds: [],
          answerDrafts: {},
          currentTurnId: void 0,
          checkpoint: void 0,
          stopped: { origin: "correct", reason: result.reason },
          stoppedSourceIds: requestTaint,
          brief: result.brief,
          briefSourceIds,
          briefTainted: false,
          viewingOldDraft: false,
          viewingOldDraftFrom: void 0,
          nextSeq: seq
        }
      };
    }
    return { ok: false, code: "schema-mismatch" };
  }
  if (request2.action === "revise" && result.kind === "draft") {
    const pending = base.pendingRevision;
    const replacements = pending?.manualReplacements ?? session.inFlight.manualReplacements ?? [];
    let nextEvidence = [...base.evidence];
    for (const rep of replacements) {
      nextEvidence = applyCorrectionUpdate(
        { ...base, evidence: nextEvidence },
        { id: rep.correctionId, text: rep.newValue, replaces: { id: rep.sourceId, quote: rep.oldValue } },
        result.brief
      ).evidence;
    }
    nextEvidence.push({
      id: request2.revision.id,
      origin: "feedback",
      status: "active",
      text: request2.revision.feedback,
      ...pending ? { reviseGroupId: pending.groupId } : {}
    });
    seq += 1;
    const record = buildResultRecord(`gen${seq}`, result, base.requirementsRevision, requestTaint, request2.target);
    const exclusiveIds = pending ? [.../* @__PURE__ */ new Set([...pending.evidenceIds, ...base.reviseGroup?.evidenceIds ?? []])] : [];
    const undo = base.result ? {
      previousResult: base.result,
      previousBody: base.body,
      feedbackId: request2.revision.id,
      feedbackText: request2.revision.feedback,
      exclusiveEvidenceIds: exclusiveIds,
      taintedSourceIds: [...base.result.taintedSourceIds],
      previousBrief: base.brief,
      previousBriefSourceIds: [...base.briefSourceIds]
    } : void 0;
    return {
      ok: true,
      session: toResultState(base, request2, record, seq, {
        evidence: nextEvidence,
        undo,
        pendingRevision: void 0,
        reviseGroup: void 0
      })
    };
  }
  if (request2.action === "revise" && result.kind === "clarify") {
    seq += 1;
    const groupId = base.reviseGroup?.id ?? `rg${seq}`;
    return {
      ok: true,
      session: toQuestionsState(base, request2, result.brief, result.questions, seq, {
        reviseGroup: base.reviseGroup ?? { id: groupId, roundCount: 0, evidenceIds: [] },
        pendingRevision: base.pendingRevision ?? {
          id: request2.revision.id,
          body: request2.revision.body,
          feedback: request2.revision.feedback,
          groupId,
          evidenceIds: [],
          ...session.inFlight.manualReplacements?.length ? { manualReplacements: session.inFlight.manualReplacements } : {}
        }
      }, base.result)
    };
  }
  if (request2.action === "regenerate" && result.kind === "draft") {
    seq += 1;
    const record = buildResultRecord(`gen${seq}`, result, base.requirementsRevision, requestTaint, request2.target);
    if (base.result && base.body !== base.result.modelBody) {
      return { ok: true, session: { ...base, pendingOverwrite: { candidate: record, from: "regenerate" }, nextSeq: seq } };
    }
    return { ok: true, session: toResultState(base, request2, record, seq, { undo: void 0 }) };
  }
  return { ok: false, code: "schema-mismatch" };
}
function restoreResultBrief(session) {
  if (!session.result || session.result.requirementsRevision !== session.requirementsRevision) {
    return { brief: session.brief, briefSourceIds: session.briefSourceIds, briefTainted: session.briefTainted };
  }
  const briefSourceIds = [.../* @__PURE__ */ new Set([...collectBriefSourceIds(session.result.brief), ...session.result.taintedSourceIds])];
  const revoked = new Set(session.auth.revokedSourceIds);
  const briefTainted = !session.result.basisValid || briefSourceIds.some((id) => revoked.has(id));
  return {
    brief: briefTainted ? void 0 : session.result.brief,
    briefSourceIds,
    briefTainted
  };
}
function abandonExplore(session) {
  if (!session.exploreGroup) return session;
  const dropIds = new Set(session.exploreGroup.evidenceIds);
  return {
    ...session,
    ...restoreResultBrief(session),
    step: session.result ? "result" : "idea",
    questions: [],
    questionsSourceIds: [],
    answerDrafts: {},
    currentTurnId: void 0,
    checkpoint: void 0,
    stopped: void 0,
    exploreGroup: void 0,
    viewingOldDraft: false,
    viewingOldDraftFrom: void 0,
    pendingOverwrite: session.pendingOverwrite?.from === "explore" ? void 0 : session.pendingOverwrite,
    // Keep tightened restrictions & independent evidence untouched.
    evidence: session.evidence.map(
      (ev) => dropIds.has(ev.id) && !ev.tightenedRestriction && ev.status === "active" ? { ...ev, status: "undone" } : ev
    ),
    inFlight: void 0,
    revision: bumpRevision(session)
  };
}
function abandonRevise(session) {
  if (!session.pendingRevision && !session.reviseGroup) return session;
  const groupId = session.reviseGroup?.id ?? session.pendingRevision?.groupId;
  const restoredFeedback = session.pendingRevision?.feedback ?? session.feedback;
  return {
    ...session,
    ...restoreResultBrief(session),
    step: session.result ? "result" : "idea",
    questions: [],
    questionsSourceIds: [],
    answerDrafts: {},
    currentTurnId: void 0,
    checkpoint: void 0,
    stopped: void 0,
    reviseGroup: void 0,
    pendingRevision: void 0,
    viewingOldDraft: false,
    viewingOldDraftFrom: void 0,
    feedback: restoredFeedback,
    evidence: session.evidence.map(
      (ev) => groupId && ev.reviseGroupId === groupId && !ev.tightenedRestriction && ev.status === "active" ? { ...ev, status: "undone" } : ev
    ),
    inFlight: void 0,
    revision: bumpRevision(session)
  };
}
function confirmWorkspaceOverwrite(session) {
  if (!session.pendingOverwrite) return session;
  const { candidate } = session.pendingOverwrite;
  const briefSourceIds = [.../* @__PURE__ */ new Set([...collectBriefSourceIds(candidate.brief), ...candidate.taintedSourceIds])];
  const revoked = new Set(session.auth.revokedSourceIds);
  const briefTainted = !candidate.basisValid || briefSourceIds.some((id) => revoked.has(id));
  return {
    ...session,
    step: "result",
    questions: [],
    questionsSourceIds: [],
    answerDrafts: {},
    currentTurnId: void 0,
    checkpoint: void 0,
    stopped: void 0,
    stoppedSourceIds: [],
    exploreGroup: void 0,
    pendingOverwrite: void 0,
    result: candidate,
    body: candidate.modelBody,
    brief: briefTainted ? void 0 : candidate.brief,
    briefSourceIds,
    briefTainted,
    feedback: "",
    undo: void 0,
    viewingOldDraft: false,
    viewingOldDraftFrom: void 0,
    revision: bumpRevision(session)
  };
}
function cancelWorkspaceOverwrite(session) {
  if (!session.pendingOverwrite) return session;
  const fromExplore = session.pendingOverwrite.from === "explore";
  return {
    ...session,
    ...fromExplore ? {
      step: session.result ? "result" : "idea",
      questions: [],
      questionsSourceIds: [],
      answerDrafts: {},
      currentTurnId: void 0,
      checkpoint: void 0,
      stopped: void 0,
      stoppedSourceIds: [],
      exploreGroup: void 0
    } : {},
    pendingOverwrite: void 0,
    revision: bumpRevision(session)
  };
}
function requestWorkspaceUndo(session) {
  if (!session.undo || !session.result) return session;
  if (session.body !== session.result.modelBody) {
    return { ...session, pendingUndoConfirm: true, revision: bumpRevision(session) };
  }
  return applyWorkspaceUndo(session);
}
function confirmWorkspaceUndo(session) {
  if (!session.undo) return session;
  return applyWorkspaceUndo(session);
}
function cancelWorkspaceUndo(session) {
  if (!session.pendingUndoConfirm) return session;
  return { ...session, pendingUndoConfirm: void 0, revision: bumpRevision(session) };
}
function applyWorkspaceUndo(session) {
  const undo = session.undo;
  if (!undo) return session;
  const undoneIds = /* @__PURE__ */ new Set([undo.feedbackId, ...undo.exclusiveEvidenceIds]);
  const revoked = new Set(session.auth.revokedSourceIds);
  const restoredBriefTainted = undo.previousBriefSourceIds.some((id) => revoked.has(id)) || undo.taintedSourceIds.some((id) => revoked.has(id));
  const evidence = session.evidence.map((ev) => {
    if (undoneIds.has(ev.id) && ev.status === "active" && !ev.tightenedRestriction && ev.origin !== "rejection") {
      return { ...ev, status: "undone" };
    }
    return ev;
  });
  return {
    ...session,
    step: "result",
    questions: [],
    questionsSourceIds: [],
    answerDrafts: {},
    stoppedSourceIds: [],
    result: undo.previousResult,
    body: undo.previousBody,
    feedback: undo.feedbackText,
    brief: restoredBriefTainted ? void 0 : undo.previousBrief,
    briefSourceIds: [...undo.previousBriefSourceIds],
    briefTainted: restoredBriefTainted,
    evidence,
    undo: void 0,
    pendingUndoConfirm: void 0,
    checked: void 0,
    viewingOldDraft: false,
    viewingOldDraftFrom: void 0,
    revision: bumpRevision(session)
  };
}
function recordDraftCheck(session, snapshot2, report) {
  if (!session.result || session.result.generationId !== snapshot2.generationId || session.body !== snapshot2.body) {
    return session;
  }
  return {
    ...session,
    checked: {
      generationId: snapshot2.generationId,
      body: snapshot2.body,
      basisValid: session.result.basisValid,
      report,
      taintedSourceIds: [...session.result.taintedSourceIds]
    },
    revision: bumpRevision(session)
  };
}
function isWorkspaceCheckStale(session) {
  const checked = session.checked;
  if (!checked) return false;
  if (!session.result) return true;
  return checked.generationId !== session.result.generationId || checked.body !== session.body || !checked.basisValid || !session.result.basisValid;
}
function canApplyWorkspaceCheckSuggestion(session, finding) {
  if (!session.checked || isWorkspaceCheckStale(session)) return false;
  if (!session.checked.report.findings.includes(finding)) return false;
  const previous = session.feedback.trim();
  const feedback = previous ? `${previous}

${finding.suggestion}` : finding.suggestion;
  return feedback.length <= DRAFT_FEEDBACK_MAX_LENGTH;
}
function applyWorkspaceCheckSuggestion(session, finding) {
  if (!canApplyWorkspaceCheckSuggestion(session, finding)) return session;
  const previous = session.feedback.trim();
  const feedback = previous ? `${previous}

${finding.suggestion}` : finding.suggestion;
  return { ...session, feedback, step: "result", revision: bumpRevision(session) };
}
function stripUniqueQuotes(text, quotes) {
  if (!quotes?.length) return text;
  let result = text;
  for (const quote of quotes) {
    if (!quote) continue;
    if (countOccurrences2(result, quote) === 1) {
      result = result.replace(quote, "");
    }
  }
  return result.trim();
}
function deriveWorkspaceEffectiveConstraints(session, filledVariables) {
  const wholeSuperseded = /* @__PURE__ */ new Set();
  const quotesById = /* @__PURE__ */ new Map();
  for (const ev of session.evidence) {
    if (ev.status !== "active" || ev.origin !== "correction" || !ev.replaces || ev.appliedToTarget) continue;
    if (ev.replaces.quote === void 0) {
      wholeSuperseded.add(ev.replaces.id);
      continue;
    }
    const existing = quotesById.get(ev.replaces.id);
    if (existing) existing.push(ev.replaces.quote);
    else quotesById.set(ev.replaces.id, [ev.replaces.quote]);
  }
  const constraints = [];
  const rejections = [];
  if (!wholeSuperseded.has("idea") && session.effectiveIdea.trim()) {
    constraints.push({ id: "idea", origin: "idea", text: session.effectiveIdea, preserveLiterals: true });
  }
  const currentExecutor = effectiveExecutorOf(session);
  if (!wholeSuperseded.has("executor") && currentExecutor.trim()) {
    const execText = stripUniqueQuotes(currentExecutor.trim(), quotesById.get("executor"));
    if (execText) constraints.push({ id: "executor", origin: "executor", text: execText, preserveLiterals: false });
  }
  for (const ref of session.references) {
    if (ref.purpose !== "spec" || wholeSuperseded.has(ref.id) || !ref.text.trim()) continue;
    const specText = stripUniqueQuotes(ref.text, quotesById.get(ref.id));
    if (specText) constraints.push({ id: ref.id, origin: "spec", text: specText, preserveLiterals: true });
  }
  for (const ev of session.evidence) {
    if (ev.status !== "active" || wholeSuperseded.has(ev.id)) continue;
    const textValue = (ev.effectiveText ?? ev.text).trim();
    if (ev.origin === "rejection") {
      if (textValue) rejections.push({ id: ev.id, text: textValue });
      continue;
    }
    if (ev.origin === "answer") {
      const raw = ev.answerType === "text" ? textValue : [...ev.selected ?? [], ...textValue ? [textValue] : []].join("\n").trim();
      if (raw) constraints.push({ id: ev.id, origin: "answer", text: raw, preserveLiterals: true });
      continue;
    }
    if (!textValue) continue;
    const preserveLiterals = ev.origin !== "correction" && ev.origin !== "feedback";
    constraints.push({ id: ev.id, origin: ev.origin, text: textValue, preserveLiterals });
  }
  return {
    constraints,
    rejections,
    ...filledVariables?.length ? { filledVariables } : {}
  };
}
function cancelDraftTurn(session, requestId) {
  if (!session.inFlight) return session;
  if (requestId !== void 0 && session.inFlight.guard.requestId !== requestId) return session;
  return {
    ...session,
    step: session.inFlight.preStep,
    inFlight: void 0,
    revision: bumpRevision(session)
  };
}
function failDraftTurn(session, guard, code, message) {
  if (!guardsMatch(session, guard) || !session.inFlight) return session;
  const nextRevision = bumpRevision(session);
  const failure = {
    code,
    ...message !== void 0 ? { message } : {},
    intent: session.inFlight.intent,
    request: session.inFlight.request,
    guard: session.inFlight.guard,
    failedAtRevision: nextRevision,
    hasRevocableOrDerived: session.inFlight.hasRevocableOrDerived,
    preStep: session.inFlight.preStep
  };
  return {
    ...session,
    step: session.inFlight.preStep,
    inFlight: void 0,
    lastFailure: failure,
    revision: nextRevision
  };
}
function prepareDraftRetry(session) {
  if (session.inFlight) return { ok: false, code: "busy" };
  const failure = session.lastFailure;
  if (!failure) return { ok: false, code: "no-retry" };
  if (failure.guard.instanceId !== session.scope.instanceId || failure.guard.chatId !== session.scope.chatId || failure.guard.entryGeneration !== session.scope.entryGeneration || failure.guard.sessionId !== session.sessionId || failure.guard.authVersion !== session.auth.version || session.revision !== failure.failedAtRevision || !targetsEqual(session.auth.target, failure.request.target)) {
    return { ok: false, code: "target-stale" };
  }
  return prepareDraftTurn(session, failure.intent);
}
function collectChatOriginSourceIds(session) {
  const ids = /* @__PURE__ */ new Set();
  for (const frag of session.auth.chatFragments) ids.add(frag.id);
  const candidateSets = [
    session.result?.taintedSourceIds,
    session.undo?.taintedSourceIds,
    session.undo?.previousResult.taintedSourceIds,
    session.pendingOverwrite?.candidate.taintedSourceIds
  ];
  for (const set of candidateSets) {
    for (const id of set ?? []) ids.add(id);
  }
  const knownChat = /* @__PURE__ */ new Set([...ids, ...session.auth.revokedSourceIds]);
  for (const id of [...session.briefSourceIds, ...session.questionsSourceIds, ...session.stoppedSourceIds]) {
    if (knownChat.has(id)) ids.add(id);
  }
  return [...ids];
}
function revokeChatStateOnTargetChange(session) {
  const chatIds = collectChatOriginSourceIds(session);
  if (session.auth.chatFragments.length === 0 && chatIds.length === 0) return session;
  return revokeDraftAuthorization(session, { removeSourceIds: chatIds, revokeAllChat: true }).session;
}
function resetTargetAuthState(session, nextTarget, shouldRevokeChat) {
  const base = shouldRevokeChat ? revokeChatStateOnTargetChange(session) : session;
  const revokedSnapshotIds = base.auth.chatSnapshotId ? [.../* @__PURE__ */ new Set([...base.auth.revokedSnapshotIds, base.auth.chatSnapshotId])] : base.auth.revokedSnapshotIds;
  const nextVersion = Math.max(base.auth.version, session.auth.version + 1);
  return {
    ...base,
    auth: {
      ...base.auth,
      target: nextTarget ? { ...nextTarget } : void 0,
      chatAuthorizedTarget: void 0,
      chatSnapshotId: void 0,
      chatFragments: [],
      revokedSnapshotIds,
      version: nextVersion
    },
    // Switching receiver invalidates previous chat authorization, reauthorization & in-flight retry.
    result: base.result ? { ...base.result, reauthorizedFor: void 0 } : void 0,
    inFlight: void 0,
    lastFailure: void 0,
    revision: bumpRevision(base)
  };
}
function authorizeDraftTarget(session, target) {
  const prev = session.auth.target;
  const unchanged = prev && prev.provider === target.provider && prev.model === target.model && prev.bindingVersion === target.bindingVersion;
  if (unchanged) return session;
  return resetTargetAuthState(session, target, prev !== void 0);
}
function clearDraftTarget(session) {
  if (session.auth.target === void 0) return session;
  return resetTargetAuthState(session, void 0, true);
}
function rebindWorkspaceEntry(session, entryGeneration) {
  if (session.scope.entryGeneration === entryGeneration && session.inFlight === void 0) return session;
  return {
    ...session,
    scope: { ...session.scope, entryGeneration },
    inFlight: void 0,
    revision: bumpRevision(session)
  };
}
function authorizeChatFragments(session, input) {
  if (input.scope.instanceId !== session.scope.instanceId || input.scope.chatId !== session.scope.chatId || input.scope.entryGeneration !== session.scope.entryGeneration) {
    return { ok: false, code: "target-stale" };
  }
  if (!input.snapshotId.trim() || session.auth.revokedSnapshotIds.includes(input.snapshotId) || input.fragments.length === 0) {
    return { ok: false, code: "target-stale" };
  }
  if (input.target && !targetsEqual(session.auth.target, input.target)) {
    return { ok: false, code: "target-stale" };
  }
  if (input.fragments.some((f) => f.text.length > DRAFT_LIMITS.fragment || session.auth.revokedSourceIds.includes(f.id))) {
    return { ok: false, code: input.fragments.some((f) => f.text.length > DRAFT_LIMITS.fragment) ? "input-limit" : "target-stale" };
  }
  const boundTarget = input.target ?? session.auth.target;
  return {
    ok: true,
    session: {
      ...session,
      auth: {
        ...session.auth,
        ...boundTarget ? { chatAuthorizedTarget: { ...boundTarget } } : {},
        chatSnapshotId: input.snapshotId,
        chatFragments: input.fragments.map((f) => ({ ...f })),
        version: session.auth.version + 1
      },
      revision: bumpRevision(session)
    }
  };
}
function revokeDraftAuthorization(session, options = {}) {
  const removeAll = options.revokeAllChat === true || options.removeSourceIds === void 0;
  const removedIds = new Set(
    removeAll ? session.auth.chatFragments.map((f) => f.id) : options.removeSourceIds ?? []
  );
  const nextAuthVersion = session.auth.version + 1;
  const remainingChat = session.auth.chatFragments.filter((f) => !removedIds.has(f.id));
  const revokedSourceIds = [.../* @__PURE__ */ new Set([...session.auth.revokedSourceIds, ...removedIds])];
  const revokedSnapshotIds = session.auth.chatSnapshotId && (removeAll || remainingChat.length < session.auth.chatFragments.length) ? [.../* @__PURE__ */ new Set([...session.auth.revokedSnapshotIds, session.auth.chatSnapshotId])] : [...session.auth.revokedSnapshotIds];
  const revokedSet = new Set(revokedSourceIds);
  const briefHit = session.briefSourceIds.some((id) => removedIds.has(id) || revokedSet.has(id));
  const questionsHit = session.questionsSourceIds.some((id) => removedIds.has(id) || revokedSet.has(id));
  const stoppedHit = session.stoppedSourceIds.some((id) => removedIds.has(id) || revokedSet.has(id));
  const nextEvidence = session.evidence.map((ev) => {
    if (ev.tightenedRestriction || ev.origin === "rejection") return ev;
    const hit = removedIds.has(ev.id) || (ev.derivedFromSourceIds?.some((id) => removedIds.has(id)) ?? false);
    return hit ? { ...ev, status: "revoked" } : ev;
  });
  const resultHit = !!session.result && (session.result.taintedSourceIds.some((id) => removedIds.has(id) || revokedSet.has(id)) || briefHit);
  const nextResult = session.result ? {
    ...session.result,
    ...resultHit ? {
      basisValid: false,
      taintedSourceIds: [.../* @__PURE__ */ new Set([...session.result.taintedSourceIds, ...removedIds])],
      reauthorizedFor: void 0
    } : {}
  } : void 0;
  const overwriteHit = !!session.pendingOverwrite && (session.pendingOverwrite.candidate.taintedSourceIds.some((id) => removedIds.has(id) || revokedSet.has(id)) || briefHit || questionsHit);
  const nextPendingOverwrite = session.pendingOverwrite ? {
    ...session.pendingOverwrite,
    candidate: overwriteHit ? {
      ...session.pendingOverwrite.candidate,
      basisValid: false,
      taintedSourceIds: [.../* @__PURE__ */ new Set([...session.pendingOverwrite.candidate.taintedSourceIds, ...removedIds])],
      reauthorizedFor: void 0
    } : session.pendingOverwrite.candidate
  } : void 0;
  const undoPreviousHit = !!session.undo && (session.undo.previousResult.taintedSourceIds.some((id) => removedIds.has(id) || revokedSet.has(id)) || session.undo.previousBriefSourceIds.some((id) => removedIds.has(id) || revokedSet.has(id)));
  const nextUndo = session.undo ? {
    ...session.undo,
    taintedSourceIds: [.../* @__PURE__ */ new Set([...session.undo.taintedSourceIds, ...removedIds])],
    previousResult: {
      ...session.undo.previousResult,
      ...undoPreviousHit ? { basisValid: false, reauthorizedFor: void 0 } : {}
    }
  } : void 0;
  const nextChecked = session.checked ? {
    ...session.checked,
    basisValid: session.checked.basisValid && !resultHit,
    taintedSourceIds: [.../* @__PURE__ */ new Set([...session.checked.taintedSourceIds, ...removedIds])]
  } : void 0;
  const exitFlow = questionsHit && (session.step === "questions" || session.step === "checkpoint") || stoppedHit && session.step === "stopped";
  const nextStep = exitFlow ? session.result ? "result" : "idea" : session.step;
  const shouldAbortInFlight = session.inFlight !== void 0;
  return {
    shouldAbortInFlight,
    session: {
      ...session,
      step: nextStep,
      ...questionsHit ? {
        questions: [],
        questionsSourceIds: [],
        answerDrafts: {},
        checkpoint: void 0,
        currentTurnId: void 0,
        exploreGroup: void 0,
        reviseGroup: void 0,
        pendingRevision: void 0
      } : {},
      ...stoppedHit ? {
        stopped: void 0,
        stoppedSourceIds: [],
        exploreGroup: void 0,
        reviseGroup: void 0,
        pendingRevision: void 0
      } : {},
      auth: {
        ...session.auth,
        chatAuthorizedTarget: remainingChat.length > 0 ? session.auth.chatAuthorizedTarget : void 0,
        chatSnapshotId: remainingChat.length > 0 ? session.auth.chatSnapshotId : void 0,
        chatFragments: remainingChat,
        revokedSourceIds,
        revokedSnapshotIds,
        version: nextAuthVersion
      },
      evidence: nextEvidence,
      brief: briefHit ? void 0 : session.brief,
      briefTainted: session.briefTainted || briefHit,
      result: nextResult,
      pendingOverwrite: nextPendingOverwrite,
      undo: nextUndo,
      checked: nextChecked,
      inFlight: void 0,
      lastFailure: void 0,
      revision: bumpRevision(session)
    }
  };
}
function reauthorizeDraftBody(session, body, target) {
  if (!session.result || isBlank(body)) return { ok: false, code: "invalid-input" };
  const current2 = session.auth.target;
  if (!current2 || current2.provider !== target.provider || current2.model !== target.model || current2.bindingVersion !== target.bindingVersion) {
    return { ok: false, code: "target-stale" };
  }
  const nextAuthVersion = session.auth.version + 1;
  return {
    ok: true,
    session: {
      ...session,
      body,
      auth: { ...session.auth, version: nextAuthVersion },
      result: {
        ...session.result,
        reauthorizedFor: { body, target: { ...target }, authVersion: nextAuthVersion }
      },
      revision: bumpRevision(session)
    }
  };
}
function projectDraftCheckPayload(session) {
  const target = session.auth.target;
  if (!target) return { ok: false, code: "not-configured" };
  if (!session.result || isBlank(session.body)) return { ok: false, code: "invalid-input" };
  if (hasUnreauthorizedTaint(session, target, session.body)) return { ok: false, code: "reauth-required" };
  if (isBlank(session.effectiveIdea)) return { ok: false, code: "invalid-input" };
  const allowedIds = /* @__PURE__ */ new Set(["idea"]);
  const basis = { idea: session.effectiveIdea };
  const trimmedExecutor = effectiveExecutorOf(session).trim();
  if (trimmedExecutor) {
    if (trimmedExecutor.length > DRAFT_LIMITS.executor) return { ok: false, code: "input-limit" };
    basis.executor = trimmedExecutor;
    allowedIds.add("executor");
  }
  const evidenceWire = [];
  for (const record of session.evidence) {
    const wire = evidenceToWire(record);
    if (!wire) continue;
    evidenceWire.push(wire);
    allowedIds.add(wire.id);
  }
  if (evidenceWire.length > DRAFT_LIMITS.evidence) return { ok: false, code: "input-limit" };
  if (evidenceWire.length > 0) basis.evidence = evidenceWire;
  const brief = !session.briefTainted && session.result.basisValid ? projectBriefForIds(session.result.basis, allowedIds) : void 0;
  if (brief) basis.brief = brief;
  const request2 = { target, body: session.body, basis };
  if (draftJsonBytes(request2) > MAX_REQUEST_BODY_BYTES) return { ok: false, code: "input-limit" };
  const hasRevocableOrDerived = hasRevocableOrDerivedContent(session);
  return { ok: true, request: request2, hasRevocableOrDerived };
}
function projectDraftRefinePayload(session) {
  const target = session.auth.target;
  if (!target) return { ok: false, code: "not-configured" };
  if (isBlank(session.body)) return { ok: false, code: "invalid-input" };
  if (hasUnreauthorizedTaint(session, target, session.body)) return { ok: false, code: "reauth-required" };
  const request2 = { target, body: session.body };
  if (draftJsonBytes(request2) > MAX_REQUEST_BODY_BYTES) return { ok: false, code: "input-limit" };
  const hasRevocableOrDerived = hasRevocableOrDerivedContent(session);
  return { ok: true, request: request2, hasRevocableOrDerived };
}
function scopeKey(scope2) {
  if (!scope2.instanceId?.trim() || !scope2.chatId?.trim()) return void 0;
  return JSON.stringify([scope2.instanceId, scope2.chatId]);
}
function createDraftWorkspaceStore() {
  return { byKey: {} };
}
function compactWorkspaceSnapshot(session) {
  return {
    ...session,
    inFlight: void 0,
    lastFailure: void 0,
    search: session.search?.status === "found" ? session.search : void 0,
    checked: session.checked && session.checked.basisValid ? session.checked : void 0
  };
}
function deduplicatedForBudget(session) {
  return {
    ...session,
    ...session.effectiveIdea === session.idea ? { effectiveIdea: void 0 } : {},
    ...session.effectiveExecutor === session.executor ? { effectiveExecutor: void 0 } : {},
    ...session.composerBaseline === session.idea ? { composerBaseline: void 0 } : {},
    ...session.result && session.body === session.result.modelBody ? { body: void 0 } : {},
    ...session.result && session.brief === session.result.brief ? { brief: void 0 } : {},
    ...session.result ? {
      result: {
        ...session.result,
        ...session.result.brief === session.result.basis ? { brief: void 0 } : {}
      }
    } : {},
    ...session.undo && session.undo.previousBrief === session.undo.previousResult.brief ? {
      undo: { ...session.undo, previousBrief: void 0 }
    } : {}
  };
}
function putWorkspace(store, session) {
  const key = scopeKey(session.scope);
  if (!key) return { ok: false, code: "invalid-input", reason: "missing-scope", store };
  const compacted = compactWorkspaceSnapshot(session);
  const candidateByKey = { ...store.byKey, [key]: compacted };
  if (!draftPageFits(Object.values(candidateByKey).map(deduplicatedForBudget))) {
    return { ok: false, code: "input-limit", reason: "page-budget-exceeded", store };
  }
  return { ok: true, store: { byKey: candidateByKey } };
}
function getWorkspace(store, scope2) {
  const key = scopeKey(scope2);
  return key ? store.byKey[key] : void 0;
}
function abandonWorkspace(store, scope2) {
  const key = scopeKey(scope2);
  if (!key || !(key in store.byKey)) return store;
  const next = { ...store.byKey };
  delete next[key];
  return { byKey: next };
}
function disposeInstanceWorkspaces(store, instanceId) {
  if (!instanceId.trim()) return store;
  const next = {};
  for (const [key, ws] of Object.entries(store.byKey)) {
    if (ws.scope.instanceId !== instanceId) next[key] = ws;
  }
  return { byKey: next };
}
function projectDraftWorkspaceView(session) {
  const busy = session.inFlight !== void 0;
  switch (session.step) {
    case "idea":
      return {
        screen: "idea",
        idea: session.idea,
        roundCount: session.roundCount,
        hasTarget: session.auth.target !== void 0,
        hasResult: session.result !== void 0,
        busy
      };
    case "questions":
      return {
        screen: "questions",
        questions: session.questions,
        answerDrafts: session.answerDrafts,
        roundCount: session.roundCount,
        inExplore: session.exploreGroup !== void 0,
        inRevise: session.pendingRevision !== void 0,
        busy
      };
    case "checkpoint":
      return {
        screen: "checkpoint",
        afterRound: session.checkpoint?.afterRound ?? session.roundCount,
        stagedCount: session.checkpoint?.stagedQuestions.length ?? 0,
        roundCount: session.roundCount,
        busy
      };
    case "stopped":
      return {
        screen: "stopped",
        origin: session.stopped?.origin ?? "answer",
        reason: session.stopped?.reason ?? "",
        roundCount: session.roundCount,
        busy
      };
    case "result":
      return {
        screen: "result",
        body: session.body,
        feedback: session.feedback,
        roundCount: session.roundCount,
        generationId: session.result?.generationId,
        diverged: session.result !== void 0 && session.result.requirementsRevision !== session.requirementsRevision,
        viewingOldDraft: session.viewingOldDraft,
        canUndo: session.undo !== void 0,
        checkStale: isWorkspaceCheckStale(session),
        hasPendingOverwrite: session.pendingOverwrite !== void 0,
        hasPendingUndoConfirm: session.pendingUndoConfirm === true,
        busy
      };
  }
}

// src/client/utils/template-refine-session.ts
function createTemplateRefinement(original, { title, tags, summary, body, suggestions = [] }) {
  return { original, metadata: { title, tags, summary }, baseBody: body, suggestions, selected: [], variables: [], view: "final" };
}
function editTemplateRefinement(session, edit) {
  switch (edit.type) {
    case "view":
      return { ...session, view: edit.view };
    case "body":
      return { ...session, baseBody: edit.body };
    case "suggestion": {
      if (session.selected.includes(edit.index) === edit.checked) return session;
      const selected = edit.checked ? [...session.selected, edit.index] : session.selected.filter((index) => index !== edit.index);
      return { ...session, selected };
    }
    case "variable":
      return { ...session, variables: updateTemplateVariable(session.variables, edit.name, edit.field, edit.value) };
  }
}
function deriveTemplateRefinement(session) {
  const parts = refinedBodySections(session.baseBody, session.suggestions, session.selected);
  const body = parts.map(({ text }) => text).join("");
  const names = parseVariables(body);
  return {
    body,
    names,
    canUse: body.trim() !== "",
    sections: parts.map(({ text, addition }) => ({ addition, fragments: markAddedVariables(text, session.original) })),
    missing: missingVariables(session.original, body),
    variables: session.variables.filter(({ name }) => names.includes(name))
  };
}

// src/client/utils/ai-round-trip.ts
var NO_ACTIONS = {
  selectSuggestions: false,
  generateRevision: false,
  useSuggestion: false,
  backToDraft: false,
  menu: false
};
var withActions = (overrides) => ({ ...NO_ACTIONS, ...overrides });
function roundTripOutcome(trip, event) {
  const fromDraft = trip.source === "draft";
  if (event === "cancel") {
    return { destination: fromDraft ? "draft" : "menu", actions: NO_ACTIONS };
  }
  if (event === "failure") {
    return {
      destination: "error",
      actions: fromDraft ? withActions({ retry: trip.operation, backToDraft: true }) : withActions({ menu: true })
    };
  }
  if (trip.operation === "template") {
    return { destination: "template", owner: "template", actions: withActions({ backToDraft: fromDraft }) };
  }
  return fromDraft ? { destination: "report", owner: "draft-check", actions: withActions({ useSuggestion: true, backToDraft: true }) } : { destination: "report", owner: "composer-check", actions: withActions({ selectSuggestions: true, generateRevision: true }) };
}
function recheckRoundTrip(owner) {
  if (owner === "composer-check") return { source: "composer", operation: "check" };
  if (owner === "draft-check") return { source: "draft", operation: "check" };
}
function retryRoundTrip(trip, outcome) {
  const { retry } = outcome.actions;
  return retry ? { source: trip.source, operation: retry } : void 0;
}

// src/client/utils/ai-panel-session.ts
function initialPanelState() {
  return {
    panel: { phase: "closed", copy: null, fillTarget: null, draftChanged: false },
    request: null,
    result: null,
    check: null,
    draftWorkspace: null,
    template: null,
    save: void 0
  };
}
function withPhase(state2, phase) {
  return { ...state2, panel: { ...state2.panel, phase } };
}
function editCheck(state2, edit) {
  if (!state2.check) return state2;
  return {
    ...state2,
    panel: { ...state2.panel, phase: "check" },
    check: { ...state2.check, session: editCheckSession(state2.check.session, edit) }
  };
}
function reducePanel(state2, intent) {
  switch (intent.type) {
    case "open":
      return state2.panel.phase === "closed" ? withPhase(state2, "menu") : state2;
    case "close":
      return initialPanelState();
    case "backToMenu":
      return withPhase(state2, "menu");
    case "requestStart": {
      const trip = intent.mode === "polish" ? null : { source: intent.source, operation: intent.mode };
      return {
        panel: { phase: intent.mode === "polish" ? "polishing" : intent.mode === "check" ? "checking" : "refining", copy: null, fillTarget: null, draftChanged: false },
        request: { trip, original: intent.mode === "polish" ? intent.snapshot : "", keepVars: intent.keepVars, errorKey: null },
        result: null,
        check: intent.check ?? null,
        draftWorkspace: state2.draftWorkspace,
        template: null,
        save: void 0
      };
    }
    case "requestFail":
      return {
        ...state2,
        panel: { ...state2.panel, phase: "error" },
        request: { ...state2.request ?? { trip: null, original: "", keepVars: false }, errorKey: intent.errorKey },
        check: null
      };
    case "requestCancel": {
      const destination = state2.request?.trip ? roundTripOutcome(state2.request.trip, "cancel").destination : "menu";
      return {
        ...state2,
        panel: { ...state2.panel, phase: destination === "draft" ? "draft" : "menu" },
        check: null
      };
    }
    case "polishDone":
      return {
        ...state2,
        panel: { ...state2.panel, phase: "done" },
        result: { polished: intent.text, showOriginal: false }
      };
    case "polishEdited":
      return state2.result ? { ...state2, result: { ...state2.result, polished: intent.text } } : state2;
    case "checkReplaced":
      return state2.check ? {
        ...withPhase(state2, "check"),
        request: state2.request ? { ...state2.request, errorKey: null } : null,
        check: { ...state2.check, session: intent.session }
      } : state2;
    case "checkEdited":
      return editCheck(state2, intent.edit);
    case "checkAbandoned":
      return { ...withPhase(state2, "menu"), check: null };
    case "templateCreated":
      return { ...withPhase(state2, "refined"), template: intent.session, save: void 0 };
    case "templateEdited":
      return state2.template ? { ...state2, template: editTemplateRefinement(state2.template, intent.edit) } : state2;
    case "draftReport":
      return state2.draftWorkspace?.checked ? withPhase(state2, "draftReport") : state2;
    case "draftGenerating":
      return {
        ...withPhase(state2, "drafting"),
        panel: { ...state2.panel, phase: "drafting", copy: null },
        request: state2.request ? { ...state2.request, errorKey: null } : null
      };
    case "draftSearching":
      return {
        ...withPhase(state2, "searching"),
        request: state2.request ? { ...state2.request, errorKey: null } : null
      };
    case "draftSettled":
      return state2.draftWorkspace ? withPhase(state2, "draft") : state2;
    case "draftWorkspaceOpen":
      return {
        ...state2,
        panel: { phase: "draft", copy: null, fillTarget: null, draftChanged: false },
        request: null,
        result: null,
        check: null,
        draftWorkspace: intent.workspace,
        template: null,
        save: void 0
      };
    case "draftWorkspaceSync":
      return { ...state2, draftWorkspace: intent.workspace };
    case "draftWorkspaceChecked":
      return {
        ...withPhase(state2, "draftReport"),
        request: state2.request ? { ...state2.request, errorKey: null } : null,
        draftWorkspace: intent.workspace
      };
    case "draftWorkspaceHide":
      return {
        ...state2,
        panel: { ...state2.panel, phase: "closed", fillTarget: null, draftChanged: false },
        template: null,
        save: void 0
      };
    case "draftWorkspaceReopen":
      return state2.draftWorkspace ? withPhase(state2, "draft") : state2;
    case "draftWorkspaceSwitch":
      return {
        ...state2,
        panel: { phase: intent.workspace ? "draft" : "menu", copy: null, fillTarget: null, draftChanged: false },
        request: null,
        result: null,
        check: null,
        draftWorkspace: intent.workspace,
        template: null,
        save: void 0
      };
    case "draftWorkspaceClear":
      return {
        ...withPhase(state2, "menu"),
        request: state2.request ? { ...state2.request, errorKey: null } : null,
        draftWorkspace: null
      };
    case "saveStart":
      return { ...withPhase(state2, "saving"), save: void 0 };
    case "saveSettled":
      return { ...withPhase(state2, "refined"), save: intent.result ?? void 0 };
    case "showOriginal":
      return state2.result ? { ...state2, result: { ...state2.result, showOriginal: intent.value } } : state2;
    case "copy":
      return { ...state2, panel: { ...state2.panel, copy: intent.feedback } };
    case "copyExpired":
      return state2.panel.copy === intent.pending ? { ...state2, panel: { ...state2.panel, copy: null } } : state2;
    case "copySettled":
      return state2.panel.copy === intent.pending ? { ...state2, panel: { ...state2.panel, copy: { target: intent.pending.target, label: intent.label } } } : state2;
    case "fillTarget":
      return { ...state2, panel: { ...state2.panel, fillTarget: intent.value } };
    case "draftChanged":
      return { ...state2, panel: { ...state2.panel, draftChanged: intent.value } };
    case "error":
      return {
        ...state2,
        request: { ...state2.request ?? { trip: null, original: "", keepVars: false }, errorKey: intent.errorKey }
      };
    case "clearError":
      return state2.request?.errorKey ? { ...state2, request: { ...state2.request, errorKey: null } } : state2;
    case "backToDraft":
      return {
        ...state2,
        panel: { ...state2.panel, phase: "draft", copy: null, fillTarget: null, draftChanged: false },
        request: state2.request ? { ...state2.request, errorKey: null } : null,
        template: null,
        save: void 0
      };
  }
}
function selectPanelView(state2) {
  const phase = state2.panel.phase;
  const check = phase === "check" ? state2.check?.session : void 0;
  const busyKey = phase === "polishing" ? "ai.polishing" : phase === "checking" ? "ai.checking" : phase === "refining" ? "ai.refining" : phase === "saving" ? "ai.saving" : phase === "drafting" ? "ai.draft.generating" : phase === "searching" ? "ai.draft.searching" : check?.phase === "checking" ? "ai.checking" : check?.phase === "generating" ? "ai.checkGenerating" : null;
  const headerAction = phase === "saving" || phase === "closed" ? null : busyKey ? "cancel" : "close";
  const reportedCheck = check?.phase === "report" ? check : void 0;
  const comparedCheck = check?.phase === "revision" || check?.phase === "confirming" ? check : void 0;
  const showCheckReport = !!reportedCheck || phase === "draftReport";
  const showCheckRevision = !!comparedCheck;
  const showDraft = phase === "draft" || phase === "drafting" || phase === "searching";
  const showRefined = phase === "refined" && (state2.save === void 0 || state2.save.kind === "saveFailed");
  const showTemplateResult = phase === "refined";
  const showCheck = busyKey === "ai.checking" || busyKey === "ai.checkGenerating" || showCheckReport;
  const kind = phase === "closed" ? "closed" : phase === "menu" ? "menu" : phase === "done" ? "done" : phase === "error" ? "error" : showCheckReport ? "report" : showCheckRevision ? "revision" : showDraft ? "draft" : showTemplateResult ? "template" : "working";
  const failureOutcome = kind === "error" && state2.request?.trip ? roundTripOutcome(state2.request.trip, "failure") : void 0;
  const failureActions = failureOutcome?.actions;
  const failureRetry = state2.request?.trip && failureOutcome ? retryRoundTrip(state2.request.trip, failureOutcome) : void 0;
  const reportOwner = showCheckReport ? phase === "draftReport" ? "draft-check" : "composer-check" : void 0;
  const failedTripKey = state2.request?.trip?.operation === "check" ? "ai.check" : "ai.refine";
  const headerKey = showCheckRevision ? "ai.checkRevised" : phase === "error" && state2.request?.trip?.source === "draft" ? failedTripKey : showDraft ? "ai.draft.title" : showCheck ? "ai.check" : phase === "saving" || showRefined ? "ai.refine" : "ai.button";
  const dialogLabelKey = kind === "done" ? "ai.result" : phase === "saving" || kind === "template" ? state2.save?.kind === "saved" ? "ai.saved" : "ai.refined" : headerKey;
  return {
    kind,
    busyKey,
    headerAction,
    waiting: headerAction === "cancel",
    reportedCheck,
    comparedCheck,
    checkApproval: comparedCheck?.phase === "confirming" ? comparedCheck.reviewed : void 0,
    settled: headerAction === "close" && kind !== "draft",
    headerKey,
    dialogLabelKey,
    errorKey: state2.request?.errorKey ?? null,
    reportOwner,
    failureActions,
    failureRetry,
    showMenu: kind === "menu" || kind === "error" && (failureActions?.menu ?? true),
    showDraft,
    showCheck,
    showCheckReport,
    showCheckRevision,
    showRefined,
    showDraftChanged: !busyKey && !showRefined && state2.panel.draftChanged,
    showTemplateResult,
    ...kind === "draft" && state2.draftWorkspace ? { draftView: projectDraftWorkspaceView(state2.draftWorkspace) } : {}
  };
}
function panelWanted(showButton, view) {
  return showButton && view.kind !== "closed";
}

// src/client/utils/ai-request-lifecycle.ts
function createAIRequestLifecycle(now = () => performance.now()) {
  let occupied;
  const abortAI = () => {
    if (occupied?.kind !== "ai") return;
    const current2 = occupied;
    occupied = void 0;
    current2.controller.abort();
    return current2;
  };
  return {
    async start(operation) {
      if (occupied) return;
      const current2 = {
        kind: "ai",
        controller: new AbortController(),
        startedAt: now(),
        onCancel: operation.onCancel
      };
      occupied = current2;
      try {
        operation.onStart();
        const result = await operation.request(current2.controller.signal);
        if (occupied === current2) operation.onSuccess(result);
      } catch (error) {
        if (occupied === current2) operation.onError(error);
      } finally {
        if (occupied === current2) {
          occupied = void 0;
          operation.onFinish?.();
        }
      }
    },
    async runSave(operation) {
      if (occupied) return;
      occupied = { kind: "save" };
      try {
        await operation();
      } finally {
        occupied = void 0;
      }
    },
    elapsedSeconds() {
      if (occupied?.kind === "ai") return Math.floor((now() - occupied.startedAt) / 1e3);
    },
    cancel() {
      abortAI()?.onCancel();
    },
    invalidate() {
      abortAI();
    }
  };
}

// src/client/utils/refined-direction.ts
var UNKNOWN_READING = { direction: "none", source: "fallback" };
function refinedDirectionMetaKey(promptId) {
  return "pl:refined-dir:" + promptId;
}
function hasTwoBodies(prompt) {
  return Boolean(prompt.sourceBody);
}
function parseStoredDirection(raw) {
  if (raw === void 0) return void 0;
  const text = raw.trim();
  if (text === "") return void 0;
  if (text === "original" || text === "refined") return text;
  console.warn("[prompt-enhancer] \u300C\u539F\u6587 / \u4F18\u5316\u7A3F\u300D\u65B9\u5411\u7684 meta \u503C\u4E0D\u53EF\u8BC6\u522B\uFF08\u6309\u65E0\u8BB0\u5F55\u5904\u7406\uFF09\uFF1A" + JSON.stringify(raw));
  return void 0;
}
function readRefinedDirection(prompt, stored) {
  if (!hasTwoBodies(prompt)) return UNKNOWN_READING;
  const recorded = parseStoredDirection(stored);
  if (recorded === void 0) return UNKNOWN_READING;
  return { direction: recorded, source: "record" };
}
function canPersistDirection(reading) {
  return reading.source === "record";
}
function oppositeDirection(direction) {
  if (direction === "original") return "refined";
  if (direction === "refined") return "original";
  return "none";
}
function compareLabelKeys(direction) {
  if (direction === "original") {
    return { current: "manager.compare.original", counterpart: "manager.compare.refined", neutral: false };
  }
  if (direction === "refined") {
    return { current: "manager.compare.refined", counterpart: "manager.compare.original", neutral: false };
  }
  return { current: "manager.compare.current", counterpart: "manager.compare.counterpart", neutral: true };
}
async function loadStoredDirection(promptId, getMeta) {
  try {
    return await getMeta(refinedDirectionMetaKey(promptId));
  } catch (err) {
    console.warn("[prompt-enhancer] \u8BFB\u53D6\u300C\u539F\u6587 / \u4F18\u5316\u7A3F\u300D\u65B9\u5411\u5931\u8D25\uFF08\u672C\u6B21\u6253\u5F00\u9000\u56DE\u4E2D\u6027\u6807\u6CE8\uFF09", err);
    return void 0;
  }
}
async function saveRefinedDirection(promptId, direction, setMeta = (key, value) => api.setMeta(key, value)) {
  if (direction === "none") return;
  try {
    await setMeta(refinedDirectionMetaKey(promptId), direction);
  } catch (err) {
    console.warn("[prompt-enhancer] \u300C\u539F\u6587 / \u4F18\u5316\u7A3F\u300D\u65B9\u5411\u843D meta \u5931\u8D25\uFF08\u4E0B\u6B21\u6253\u5F00\u4F1A\u9000\u56DE\u4E2D\u6027\u6807\u6CE8\uFF09", err);
  }
}
function toggleDirectionWrite(prompt, reading) {
  if (!hasTwoBodies(prompt)) return "none";
  return canPersistDirection(reading) ? "persist" : "clear";
}
function shouldAcceptLateRead(toggledSinceRead) {
  return !toggledSinceRead;
}
async function clearRefinedDirection(promptId, setMeta = (key, value) => api.setMeta(key, value)) {
  try {
    await setMeta(refinedDirectionMetaKey(promptId), "");
  } catch (err) {
    console.warn("[prompt-enhancer] \u300C\u539F\u6587 / \u4F18\u5316\u7A3F\u300D\u65B9\u5411\u7684\u65E7\u8BB0\u5F55\u4F5C\u5E9F\u5931\u8D25\uFF08\u4E0B\u6B21\u6253\u5F00\u53EF\u80FD\u91C7\u4FE1\u4E00\u6761\u5DF2\u9648\u65E7\u7684\u8BB0\u5F55\uFF09", err);
  }
}
function applyToggleDirection(promptId, prompt, reading, setMeta = (key, value) => api.setMeta(key, value)) {
  const write = toggleDirectionWrite(prompt, reading);
  if (write === "none") return { write, next: void 0, done: Promise.resolve() };
  if (write === "clear") return { write, next: void 0, done: clearRefinedDirection(promptId, setMeta) };
  const next = oppositeDirection(reading.direction);
  return { write, next, done: saveRefinedDirection(promptId, next, setMeta) };
}
async function seedRefinedDirection(promptId, setMeta = (key, value) => api.setMeta(key, value)) {
  await saveRefinedDirection(promptId, "refined", setMeta);
}

// src/skill-name.ts
var SKILL_NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
var SKILL_NAME_MAX_LEN = 64;
function toKebab(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/[/\\]/.test(trimmed) || trimmed.includes("..")) return "";
  return trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function isValidSkillName(name) {
  return name.length > 0 && name.length <= SKILL_NAME_MAX_LEN && SKILL_NAME_RE.test(name);
}

// src/skill-description.ts
function resolveDescription(prompt, descriptor) {
  const candidates = [
    prompt.summary,
    descriptor?.description,
    prompt.body.split("\n").map((l) => l.trim()).find((l) => l.length > 0),
    prompt.title
  ];
  for (const candidate of candidates) {
    const value = candidate?.trim();
    if (value) return value;
  }
  return void 0;
}
function yamlQuote(value) {
  return JSON.stringify(value);
}
function renderSkillFile(input) {
  const front = ["---", `name: ${input.name}`, `description: ${yamlQuote(input.description)}`];
  if (input.whenToUse?.trim()) front.push(`whenToUse: ${yamlQuote(input.whenToUse.trim())}`);
  front.push("---", "");
  return front.join("\n") + "\n" + input.body.trim() + "\n";
}

// src/client/utils/skill-export.ts
function createSkillRun() {
  const run = {
    cancelled: false,
    cancel() {
      run.cancelled = true;
    }
  };
  return run;
}
function toggleSelected(selected, id) {
  return selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
}
function isAllSelected(visible, selected) {
  return visible.length > 0 && visible.every((p) => selected.includes(p.id));
}
function toggleAllVisible(visible, selected) {
  if (isAllSelected(visible, selected)) {
    return selected.filter((id) => !visible.some((p) => p.id === id));
  }
  const out = [...selected];
  for (const prompt of visible) if (!out.includes(prompt.id)) out.push(prompt.id);
  return out;
}
function filterByTag(prompts, tag) {
  if (tag === "") return [...prompts];
  return prompts.filter((p) => (p.tags ?? []).includes(tag));
}
function collectTags(prompts) {
  const out = [];
  for (const prompt of prompts) {
    for (const tag of prompt.tags ?? []) if (!out.includes(tag)) out.push(tag);
  }
  return out.sort((a, b) => a.localeCompare(b));
}
function pickSelected(prompts, selected) {
  return prompts.filter((p) => selected.includes(p.id));
}
function exportNameLocked(prompt) {
  return Boolean(prompt.skillName?.trim());
}
function precheckExport(prompt, descriptor) {
  const raw = exportNameLocked(prompt) ? prompt.skillName ?? "" : descriptor?.name ?? "";
  const name = toKebab(raw);
  if (!isValidSkillName(name)) {
    return {
      ok: false,
      errorKey: raw.trim() === "" ? "manager.skill.nameMissing" : "manager.skill.nameInvalid",
      detail: "kebab=" + JSON.stringify(name)
    };
  }
  const description = resolveDescription(prompt, descriptor);
  if (description === void 0) {
    return {
      ok: false,
      errorKey: "manager.skill.descMissing",
      detail: "summary|descriptor.description|body[0]|title all empty"
    };
  }
  return { ok: true, name, description };
}
async function describeEach(prompts, describeOne, options = {}) {
  const out = {};
  for (const prompt of prompts) {
    if (options.run?.cancelled) break;
    let outcome;
    try {
      outcome = { ok: true, descriptor: await describeOne(prompt) };
    } catch (err) {
      outcome = { ok: false, errorKey: "manager.skill.describeFailed", detail: reasonOf(err) };
    }
    out[prompt.id] = outcome;
    options.onEach?.(prompt.id, outcome);
  }
  return out;
}
async function exportEach(input) {
  const outcomes = [];
  for (const prompt of input.prompts) {
    if (input.run?.cancelled) break;
    outcomes.push(await exportOne(prompt, input));
  }
  return outcomes;
}
async function exportOne(prompt, input) {
  const recorded = input.descriptors[prompt.id];
  const descriptor = recorded?.ok ? recorded.descriptor : void 0;
  const pre = precheckExport(prompt, descriptor);
  if (!pre.ok) {
    return { status: "failed", id: prompt.id, title: prompt.title, errorKey: pre.errorKey, detail: pre.detail };
  }
  const request2 = { name: pre.name, descriptor };
  let receipt;
  try {
    receipt = await input.send(prompt, request2);
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 409 || !err.skillConflict) return failedOutcome(prompt, err);
    const { name, token } = err.skillConflict;
    if (input.run?.cancelled) {
      return { status: "declined", id: prompt.id, title: prompt.title, name, detail: reasonOf(err) };
    }
    const approved = await input.confirmConflict({
      id: prompt.id,
      title: prompt.title,
      name,
      detail: reasonOf(err)
    });
    if (!approved || input.run?.cancelled) {
      return { status: "declined", id: prompt.id, title: prompt.title, name, detail: reasonOf(err) };
    }
    try {
      receipt = await input.send(prompt, { ...request2, conflictToken: token });
    } catch (retryErr) {
      return failedOutcome(prompt, retryErr);
    }
  }
  if (!receipt.path) {
    return {
      status: "failed",
      id: prompt.id,
      title: prompt.title,
      errorKey: "manager.skill.pathMissing",
      detail: "keys=" + Object.keys(receipt).sort().join(",")
    };
  }
  const exported = { status: "exported", id: prompt.id, title: prompt.title, name: receipt.name, path: receipt.path };
  input.onExported?.(exported);
  if (descriptor) {
    const used = exportNameLocked(prompt) ? { ...descriptor, name: exported.name } : descriptor;
    await (input.saveDescriptor ?? persistDescriptor)(prompt.id, used);
  }
  return exported;
}
function failedOutcome(prompt, err) {
  return {
    status: "failed",
    id: prompt.id,
    title: prompt.title,
    errorKey: "manager.skill.exportFailed",
    detail: reasonOf(err)
  };
}
function skillDescriptorMetaKey(promptId) {
  return "pl:skill-descriptor:" + promptId;
}
function isDescriptorPayload(value) {
  if (typeof value !== "object" || value === null) return false;
  const v = value;
  if (typeof v.name !== "string" || typeof v.description !== "string") return false;
  return v.whenToUse === void 0 || typeof v.whenToUse === "string";
}
function parseStoredDescriptor(raw) {
  if (!raw) return void 0;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    console.warn("[prompt-enhancer] \u6280\u80FD descriptor \u7684 meta \u4E0D\u662F\u5408\u6CD5 JSON\uFF08\u91CD\u5BFC\u9000\u56DE\u515C\u5E95\u94FE\uFF09", err);
    return void 0;
  }
  if (!isDescriptorPayload(parsed)) {
    console.warn("[prompt-enhancer] \u6280\u80FD descriptor \u7684 meta \u5F62\u72B6\u4E0D\u7B26\uFF08\u91CD\u5BFC\u9000\u56DE\u515C\u5E95\u94FE\uFF09");
    return void 0;
  }
  const out = { name: parsed.name, description: parsed.description };
  if (parsed.whenToUse !== void 0) out.whenToUse = parsed.whenToUse;
  return out;
}
async function persistDescriptor(promptId, descriptor) {
  try {
    await api.setMeta(skillDescriptorMetaKey(promptId), JSON.stringify(descriptor));
  } catch (err) {
    console.warn("[prompt-enhancer] \u6280\u80FD descriptor \u843D meta \u5931\u8D25\uFF08\u91CD\u5BFC\u4F1A\u9000\u56DE\u515C\u5E95\u94FE\uFF09", err);
  }
}
async function loadStoredDescriptor(promptId, getMeta) {
  try {
    return parseStoredDescriptor(await getMeta(skillDescriptorMetaKey(promptId)));
  } catch (err) {
    console.warn("[prompt-enhancer] \u8BFB\u53D6\u6280\u80FD descriptor \u5931\u8D25\uFF08\u91CD\u5BFC\u9000\u56DE\u515C\u5E95\u94FE\uFF09", err);
    return void 0;
  }
}
function summarizeExport(outcomes) {
  const exported = outcomes.filter((o) => o.status === "exported");
  const failed = outcomes.filter((o) => o.status === "failed");
  const declined = outcomes.filter((o) => o.status === "declined");
  return {
    exported,
    failed,
    declined,
    okCount: exported.length,
    failCount: failed.length,
    declinedCount: declined.length,
    total: outcomes.length
  };
}

// src/client/utils/prompt-meta.ts
function perPromptMetaKeys(promptId, keepSkillDescriptor = false) {
  return [refinedDirectionMetaKey(promptId), ...keepSkillDescriptor ? [] : [skillDescriptorMetaKey(promptId)], templateMemoryKey(promptId)];
}
async function deletePrompts(input) {
  const receipt = await input.remove();
  if (!input.irreversible) return { succeeded: 0, failed: 0 };
  const ids = receiptIds(receipt) ?? input.ids;
  return clearPromptMeta(ids.flatMap((id) => perPromptMetaKeys(id)), input.deleteMeta);
}
async function clearPromptMeta(keys, deleteMeta = api.deleteMeta) {
  const settled = await Promise.allSettled(keys.map((key) => Promise.resolve().then(() => deleteMeta(key))));
  let succeeded = 0;
  let failed = 0;
  for (let i = 0; i < settled.length; i++) {
    const outcome = settled[i];
    if (outcome.status === "fulfilled") {
      succeeded++;
    } else {
      failed++;
      console.warn(`[prompt-enhancer] \u6E05\u7406\u63D0\u793A\u8BCD\u7684 meta \u952E\u5931\u8D25\uFF08\u6B8B\u7559\u952E\uFF1A${keys[i]}\uFF09`, outcome.reason);
    }
  }
  return { succeeded, failed };
}
function receiptIds(receipt) {
  if (typeof receipt !== "object" || receipt === null) return void 0;
  const raw = receipt.ids;
  if (!Array.isArray(raw)) return void 0;
  if (!raw.every((id) => typeof id === "string" && id !== "")) return void 0;
  return raw;
}

// src/client/utils/react-hooks.ts
var reactHooks;
function hooks() {
  if (reactHooks === void 0) {
    reactHooks = null;
    if (typeof require === "function") {
      try {
        reactHooks = require("react");
      } catch (e) {
        console.warn("[prompt-enhancer] \u65E0\u6CD5\u89E3\u6790 react\uFF0Chook \u4E0D\u53EF\u7528\uFF1A", e);
      }
    } else {
      console.warn("[prompt-enhancer] \u5F53\u524D\u73AF\u5883\u6CA1\u6709 require\uFF0C\u65E0\u6CD5\u89E3\u6790 react\uFF08hook \u53EA\u80FD\u5728\u5BBF\u4E3B\u91CC\u8C03\u7528\uFF09");
    }
  }
  if (!reactHooks) {
    throw new Error("prompt-enhancer: react \u8FD0\u884C\u65F6\u4E0D\u53EF\u7528\uFF08hook \u53EA\u80FD\u5728\u5BBF\u4E3B\u91CC\u8C03\u7528\uFF09");
  }
  return reactHooks;
}

// src/client/utils/confirm.ts
var current = null;
var settle = null;
var nextId2 = 1;
var listeners = /* @__PURE__ */ new Set();
function emit() {
  for (const listener of [...listeners]) listener();
}
function subscribeConfirm(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function getConfirmSnapshot() {
  return current;
}
function requestConfirm(input) {
  if (current !== null) {
    console.warn("[prompt-enhancer] \u5DF2\u6709\u4E00\u4E2A\u786E\u8BA4\u5F39\u7A97\u5728\u9014\uFF0C\u672C\u6B21\u786E\u8BA4\u8BF7\u6C42\u4EE5\u300C\u53D6\u6D88\u300D\u7ACB\u5373\u843D\u5730\uFF08\u4E0D\u6392\u961F\uFF09");
    return Promise.resolve(false);
  }
  const promise = new Promise((resolve) => {
    settle = resolve;
  });
  current = { ...input, id: nextId2++ };
  emit();
  return promise;
}
function resolveConfirm(approved) {
  const done = settle;
  if (done === null) return;
  current = null;
  settle = null;
  emit();
  done(approved);
}
function useConfirmRequest() {
  const { useState: useState17, useEffect: useEffect16 } = hooks();
  const [snapshot2, setSnapshot] = useState17(getConfirmSnapshot);
  useEffect16(() => subscribeConfirm(() => setSnapshot(getConfirmSnapshot())), []);
  return snapshot2;
}

// src/client/utils/data-sync.ts
var DATA_CHANGED = "prompt-enhancer:data-changed";
function hasEventFace() {
  const candidate = globalThis;
  return typeof candidate.addEventListener === "function" && typeof candidate.dispatchEvent === "function";
}
var bus = hasEventFace() ? globalThis : new EventTarget();
function subscribeDataChanged(fn) {
  bus.addEventListener(DATA_CHANGED, fn);
  return () => bus.removeEventListener(DATA_CHANGED, fn);
}
function notifyDataChanged() {
  bus.dispatchEvent(new Event(DATA_CHANGED));
}
function useDataChanged(fn, deps = []) {
  const { useEffect: useEffect16 } = hooks();
  useEffect16(() => subscribeDataChanged(fn), deps);
}

// src/eviction-order.ts
function compareEvictionOrder(a, b) {
  return Number(a.aiRefined) - Number(b.aiRefined) || a.lastUsedAt - b.lastUsedAt || a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
function selectEvictions(prompts, count) {
  return count <= 0 ? [] : [...prompts].sort(compareEvictionOrder).slice(0, count);
}

// src/client/utils/eviction.ts
function previewEvictions(prompts, maxCount, incoming = 1) {
  return selectEvictions(prompts, prompts.length + incoming - maxCount);
}

// src/settings-shape.ts
var SETTINGS_NAMESPACE = "prompt-enhancer";
var SETTINGS_KEYS = [
  "aiProvider",
  "aiModel",
  "panelWidth",
  "panelHeight",
  "showComposerButton",
  "composerButtonIconOnly",
  "showAIPolishButton",
  "aiPolishButtonIconOnly",
  "hashTriggerEnabled",
  "contextRecommendEnabled",
  "selectionAddEnabled",
  "showSidebarButton",
  "maxPromptCount"
];
var PANEL_SIZE_BOUNDS = { min: 200, max: 2e3 };
var MAX_PROMPT_COUNT_BOUNDS = { min: 1, max: 1e4 };
function pickNumber(value, fallback) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}
function pickBoolean(value, fallback) {
  return typeof value === "boolean" ? value : fallback;
}
function pickString(value, fallback) {
  return typeof value === "string" ? value : fallback;
}
function normalizeSettings(raw) {
  const r = typeof raw === "object" && raw !== null ? raw : {};
  const d = DEFAULT_SETTINGS;
  return {
    panelWidth: pickNumber(r.panelWidth, d.panelWidth),
    panelHeight: pickNumber(r.panelHeight, d.panelHeight),
    showComposerButton: pickBoolean(r.showComposerButton, d.showComposerButton),
    composerButtonIconOnly: pickBoolean(r.composerButtonIconOnly, d.composerButtonIconOnly),
    showAIPolishButton: pickBoolean(r.showAIPolishButton, d.showAIPolishButton),
    aiPolishButtonIconOnly: pickBoolean(r.aiPolishButtonIconOnly, d.aiPolishButtonIconOnly),
    hashTriggerEnabled: pickBoolean(r.hashTriggerEnabled, d.hashTriggerEnabled),
    contextRecommendEnabled: pickBoolean(r.contextRecommendEnabled, d.contextRecommendEnabled),
    selectionAddEnabled: pickBoolean(r.selectionAddEnabled, d.selectionAddEnabled),
    showSidebarButton: pickBoolean(r.showSidebarButton, d.showSidebarButton),
    maxPromptCount: pickNumber(r.maxPromptCount, d.maxPromptCount),
    aiProvider: pickString(r.aiProvider, d.aiProvider),
    aiModel: pickString(r.aiModel, d.aiModel)
  };
}

// src/client/utils/settings-store.ts
function resolveNsFromDescribe(view) {
  const namespaces = view?.namespaces;
  if (!Array.isArray(namespaces)) return void 0;
  let match;
  for (const row of namespaces) {
    if (typeof row?.ns !== "string") continue;
    const dict = row.schema?.dict ?? row.value;
    if (!dict || typeof dict !== "object") continue;
    const keys = Object.keys(dict);
    if (SETTINGS_KEYS.every((key) => keys.includes(key))) {
      if (row.ns === SETTINGS_NAMESPACE) return row.ns;
      match ??= row.ns;
    }
  }
  return match;
}
var scope = null;
var unsubscribeScope;
var fallbackAttempted = false;
var issued = 0;
var published = 0;
var writeTail;
var snapshot = { value: normalizeSettings(DEFAULT_SETTINGS), ready: false };
var listeners2 = /* @__PURE__ */ new Set();
function publish(value, ready) {
  snapshot = { value: normalizeSettings(value), ready };
  for (const listener of [...listeners2]) listener();
}
function derive() {
  const form = scope?.getSnapshot();
  publish(form?.value, form?.status === "ready");
}
function publishFallback(request2, value) {
  if (request2 <= published) return;
  published = request2;
  publish(value, true);
}
function readSettingsFallback() {
  const request2 = ++issued;
  api.getSettings().then(
    (value) => publishFallback(request2, value),
    (err) => {
      if (request2 <= published) return;
      console.warn(
        "[prompt-enhancer] \u65E0 configForms\uFF0C\u964D\u7EA7\u8BFB\u53D6\u8BBE\u7F6E\u5931\u8D25\uFF0C\u5DF2\u6309\u9ED8\u8BA4\u503C\u663E\u793A\uFF1A" + reasonOf(err)
      );
    }
  );
}
function tryFallbackRead() {
  if (scope !== null || fallbackAttempted) return;
  fallbackAttempted = true;
  readSettingsFallback();
}
var nsResolver;
function setSettingsNsResolver(resolve) {
  nsResolver = resolve;
}
function setSettingsScope(next) {
  unsubscribeScope?.();
  unsubscribeScope = void 0;
  published = issued;
  writeTail = void 0;
  fallbackAttempted = false;
  scope = next;
  if (next !== null) unsubscribeScope = next.subscribe(derive);
  derive();
  tryFallbackRead();
}
function bindSettingsForms(forms) {
  const describe = forms.describe();
  let bound;
  const resolve = () => {
    const found = resolveNsFromDescribe(describe.getSnapshot().view);
    const next = found ?? SETTINGS_NAMESPACE;
    if (next !== bound) {
      bound = next;
      setSettingsScope(forms.get(next));
    }
    return found;
  };
  setSettingsNsResolver(resolve);
  const unsubscribe = describe.subscribe(resolve);
  resolve();
  return () => {
    unsubscribe();
    setSettingsNsResolver(void 0);
    setSettingsScope(null);
  };
}
function getSettingsSnapshot() {
  tryFallbackRead();
  return { ...snapshot.value };
}
function isSettingsReady() {
  return snapshot.ready;
}
function subscribeSettings(listener) {
  tryFallbackRead();
  listeners2.add(listener);
  return () => {
    listeners2.delete(listener);
  };
}
function useSettings() {
  const { useState: useState17, useEffect: useEffect16 } = hooks();
  const [value, setValue] = useState17(getSettingsSnapshot);
  useEffect16(() => subscribeSettings(() => setValue(getSettingsSnapshot())), []);
  return value;
}
async function updateSettings(patch) {
  tryFallbackRead();
  const entries = Object.entries(patch);
  if (entries.length === 0) return;
  if (scope !== null) {
    for (const [key, value] of entries) {
      let accepted = await scope.set(String(key), value);
      if (!accepted && nsResolver) {
        nsResolver();
        accepted = await scope.set(String(key), value);
      }
      if (!accepted) throw new Error("\u8BBE\u7F6E\u5199\u5165\u88AB\u5BBF\u4E3B\u62D2\u7EDD\uFF08\u5B57\u6BB5 " + String(key) + "\uFF09");
    }
    return;
  }
  const request2 = ++issued;
  const write = async () => {
    if (request2 <= published) throw new Error("\u8BBE\u7F6E\u7ED1\u5B9A\u5DF2\u53D8\u5316\uFF0C\u672A\u63D0\u4EA4\u5199\u5165");
    publishFallback(request2, await api.updateSettings(patch));
  };
  const pending = writeTail ? writeTail.then(write, write) : write();
  writeTail = pending;
  try {
    await pending;
  } finally {
    if (writeTail === pending) writeTail = void 0;
  }
}

// src/client/utils/capture.ts
async function createFromCapture(input) {
  const settings = getSettingsSnapshot();
  if (!isSettingsReady()) {
    throw new Error("\u8BBE\u7F6E\u5C1A\u672A\u5C31\u7EEA\uFF0C\u65E0\u6CD5\u786E\u8BA4\u5B58\u50A8\u4E0A\u9650\uFF1B\u5DF2\u4E2D\u6B62\u672C\u6B21\u6C89\u6DC0\uFF0C\u4EE5\u514D\u63D0\u793A\u8BCD\u88AB\u5BBF\u4E3B\u9759\u9ED8\u6DD8\u6C70");
  }
  const prompts = await api.listPrompts();
  const victims = previewEvictions(prompts, settings.maxPromptCount, 1);
  if (victims.length > 0) {
    const approved = await requestConfirm({
      title: "manager.evict.title",
      message: "manager.evict.message",
      detail: victims.map((p) => p.title),
      confirmLabel: "manager.evict.confirm",
      cancelLabel: "manager.evict.cancel"
    });
    if (!approved) return { ok: false, reason: "cancelled" };
  }
  const created = await api.createPrompt({
    title: clampTitle((input.title ?? "").trim() || firstNonEmptyLine(input.body)),
    body: input.body,
    tags: input.tags,
    summary: input.summary,
    variables: input.variables,
    ...victims.length ? { approvedEvictions: victims.map(({ id }) => id) } : {}
  });
  notifyDataChanged();
  const evicted = created.evicted ?? [];
  if (evicted.length > 0) {
    void deletePrompts({ ids: evicted, irreversible: true, remove: async () => {
    } }).catch((err) => {
      console.warn(
        "[prompt-enhancer] \u6DD8\u6C70\u8005\u7684 meta \u952E\u6E05\u7406\u672A\u8DD1\u5B8C\uFF08\u63D0\u793A\u8BCD\u5DF2\u521B\u5EFA\uFF0C\u6B8B\u7559\u952E\uFF1A" + evicted.join(",") + "\uFF09",
        err
      );
    });
  }
  return { ok: true, prompt: created.prompt, evicted };
}

// src/search-match.ts
function normalizeQuery(raw) {
  return raw?.trim().toLowerCase() ?? "";
}
function matchRank(prompt, query) {
  if (query === "") return 0;
  const title = prompt.title.toLowerCase();
  if (title.trim() === query) return 4;
  if (title.includes(query)) return 3;
  if (prompt.tags.some((t) => t.toLowerCase().includes(query))) return 2;
  if (prompt.body.toLowerCase().includes(query)) return 1;
  return 0;
}

// src/client/utils/hash-token.ts
function readHashToken(draft, editableFrom = 0) {
  const m = draft.match(/(^|\s)#([^\s#]*)$/);
  if (!m) return null;
  const start = m.index + m[1].length;
  return start < editableFrom ? null : { query: m[2] ?? "", start };
}
function shouldShowSuggest(input) {
  return input.open && input.tokenKey !== null && input.dismissedKey !== input.tokenKey;
}
function nextDismissedKey(open, dismissedKey) {
  return open ? dismissedKey : null;
}
function hashTailEdit(draft, body, editableFrom) {
  const token = readHashToken(draft, editableFrom);
  if (!token) return null;
  const start = Math.max(editableFrom, draft.slice(0, token.start).trimEnd().length);
  const head = draft.slice(0, start);
  return { start, text: head && !/\s$/.test(head) ? ` ${body}` : body };
}
function filterPrompts(prompts, query, limit = 5) {
  const q = normalizeQuery(query);
  if (!q) return prompts.slice(0, limit);
  const scored = [];
  for (const p of prompts) {
    const score = matchRank(p, q);
    if (score > 0) scored.push({ p, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.p);
}

// src/client/utils/insert.ts
function needsInsertionConfirmation(mode, before, current2) {
  return mode !== "insert" && (before.draft !== current2.draft || before.draftRev !== current2.draftRev);
}
function commandTextLength(input) {
  return input.claim?.token.trimEnd().length ?? 0;
}
function editableTailStart(input) {
  const last = input.occurrences?.at(-1);
  return last ? last.offset + last.length : commandTextLength(input);
}
function insertPromptDraft(actions2, input, body, mode) {
  const { draft, draftRev } = input;
  const captured = actions2.captureInsertion?.();
  if (captured && draftRev !== void 0 && captured.draftRev !== draftRev) return false;
  if (mode === "overwrite") {
    actions2.setDraft(body);
    return true;
  }
  const edit = mode === "replace-hash" ? hashTailEdit(draft, body, editableTailStart(input)) : { start: draft.length, text: draft ? `
${body}` : body };
  if (!edit) return false;
  if (!captured || typeof actions2.insertText !== "function") {
    if (input.claim || input.occurrences?.length) return false;
    actions2.setDraft(draft.slice(0, edit.start) + edit.text);
    return true;
  }
  if (draftRev === void 0) return false;
  const commandLength = commandTextLength(input);
  const expansion = (commandLength ? commandLength - 1 : 0) + (input.occurrences ?? []).reduce((total, ref) => total + ref.length - 1, 0);
  return actions2.insertText(edit.text, {
    start: edit.start - expansion,
    end: draft.length - expansion,
    draftRev
  });
}
function promptSummary(p, max = 60) {
  const source = p.summary?.trim() || p.body.replace(/\s+/g, " ").trim();
  return source.length > max ? `${source.slice(0, max)}\u2026` : source;
}
function recentPrompts(prompts, limit = 5) {
  return prompts.filter((prompt) => prompt.lastUsedAt > 0).sort((a, b) => b.lastUsedAt - a.lastUsedAt).slice(0, limit);
}

// src/client/utils/composer-application.ts
function requestComposerApplication(source, current2, { kind, text }) {
  if (kind === "try" && needsValues(text)) return { kind: "fill" };
  return current2 === source.original ? { kind: "apply", text } : { kind: "blocked" };
}
function canUseCheckRevision(body) {
  return !!body.trim();
}
function applyCheckRevision(actions2, { owner, visible, liveClaim, baseline, reviewed, body }, current2) {
  if (!visible || !canRender("ai", liveClaim) || actions2 !== owner) return { kind: "ignored" };
  if (!canUseCheckRevision(body)) return { kind: "rejected" };
  if (needsInsertionConfirmation("overwrite", reviewed ?? baseline, current2)) {
    return { kind: "confirm", reviewed: { draft: current2.draft, draftRev: current2.draftRev } };
  }
  if (current2.phase === "adjudicating" || current2.phase === "submitting" || current2.phase === "sending") {
    return { kind: "rejected" };
  }
  return { kind: insertPromptDraft(actions2, current2, body, "overwrite") ? "applied" : "rejected" };
}
var REFERENCE_PLACEHOLDER_RE = /[\uE100-\uE11D\uFFFC]/gu;
function isLockedPhase(phase) {
  return phase === "adjudicating" || phase === "submitting" || phase === "sending";
}
function normalizeDraftText(text) {
  return text.replace(REFERENCE_PLACEHOLDER_RE, "").replace(/\r\n?/gu, "\n");
}
function snapshotComposerInput(chatId, entryGeneration, input) {
  return {
    chatId,
    entryGeneration,
    draft: input.draft,
    draftRev: input.draftRev,
    occurrencesCount: input.occurrences?.length ?? 0,
    hasClaim: input.claim !== void 0
  };
}
function evaluateDraftWriteReadback(before, proposedText, after, receipt) {
  const expected = normalizeDraftText(proposedText);
  const actual = normalizeDraftText(after.draft);
  if (actual !== expected) return "rejected";
  if ((after.occurrences?.length ?? 0) > 0 || after.claim !== void 0) return "rejected";
  const expectedMutation = expected !== normalizeDraftText(before.draft) || before.occurrencesCount > 0 || before.hasClaim;
  if (expectedMutation && before.draftRev !== void 0 && after.draftRev !== void 0 && after.draftRev <= before.draftRev) {
    return "rejected";
  }
  if (receipt?.attributable) {
    return receipt.accepted ? "applied" : "rejected";
  }
  return "unconfirmed";
}
function applyDraftToComposer(params) {
  const {
    actions: actions2,
    visible,
    chatId,
    currentChatId,
    entryGeneration,
    sessionId,
    requirementsRevision,
    baseline,
    approval,
    current: current2,
    text,
    constraints,
    readAfter,
    receipt
  } = params;
  if (!visible) return { kind: "ignored" };
  if (!text.trim()) return { kind: "rejected", reason: "empty-body" };
  const checked = checkEffectiveHardConstraints(text, constraints);
  if (!checked.ok) {
    return { kind: "blocked-constraint", violations: checked.violations, warnings: checked.warnings };
  }
  if (!current2) return { kind: "rejected", reason: "no-entry" };
  if (currentChatId !== void 0 && currentChatId !== chatId) {
    return { kind: "rejected", reason: "chat-mismatch" };
  }
  if (isLockedPhase(current2.phase)) return { kind: "rejected", reason: "locked" };
  if (current2.draftRev === void 0 || typeof actions2.captureInsertion !== "function") {
    return { kind: "rejected", reason: "unverifiable-version" };
  }
  const captured = actions2.captureInsertion();
  if (!captured || captured.draftRev !== current2.draftRev) {
    return { kind: "rejected", reason: "rev-mismatch" };
  }
  const currentSnap = snapshotComposerInput(chatId, entryGeneration, current2);
  const reasons = [];
  const pushReason = (reason) => {
    if (!reasons.includes(reason)) reasons.push(reason);
  };
  if (!approval) {
    if (!baseline) {
      pushReason("approval-stale");
    } else {
      if (baseline.chatId !== chatId || baseline.entryGeneration !== entryGeneration) {
        pushReason("entry-remounted");
      }
      if (baseline.draft !== currentSnap.draft) pushReason("draft-changed");
      if (baseline.draftRev !== currentSnap.draftRev) pushReason("rev-changed");
    }
    if (currentSnap.occurrencesCount > 0 || currentSnap.hasClaim) {
      pushReason("inline-refs-removed");
    }
  } else {
    if (approval.sessionId !== sessionId || approval.requirementsRevision !== requirementsRevision || approval.text !== text || approval.snapshot.chatId !== chatId) {
      pushReason("approval-stale");
    }
    if (approval.snapshot.entryGeneration !== entryGeneration) pushReason("entry-remounted");
    if (approval.snapshot.draft !== currentSnap.draft) pushReason("draft-changed");
    if (approval.snapshot.draftRev !== currentSnap.draftRev) pushReason("rev-changed");
    if (approval.snapshot.occurrencesCount !== currentSnap.occurrencesCount || approval.snapshot.hasClaim !== currentSnap.hasClaim) {
      pushReason("inline-refs-removed");
    }
  }
  if (reasons.length > 0) {
    return {
      kind: "confirm",
      reasons,
      approval: { sessionId, requirementsRevision, text, snapshot: currentSnap },
      warnings: checked.warnings
    };
  }
  try {
    actions2.setDraft(text);
  } catch {
    return { kind: "rejected", reason: "write-threw" };
  }
  if (readAfter) {
    const after = readAfter();
    if (!after) return { kind: "unconfirmed", before: currentSnap, text, warnings: checked.warnings };
    const verdict = evaluateDraftWriteReadback(currentSnap, text, after, receipt);
    if (verdict === "rejected") return { kind: "rejected", reason: "write-rejected" };
    return { kind: verdict, before: currentSnap, text, warnings: checked.warnings };
  }
  if (receipt?.attributable) {
    return receipt.accepted ? { kind: "applied", before: currentSnap, text, warnings: checked.warnings } : { kind: "rejected", reason: "write-rejected" };
  }
  return { kind: "unconfirmed", before: currentSnap, text, warnings: checked.warnings };
}

// src/client/utils/conversation-targets.ts
var uiConversationRef = null;
var uiConversationListeners = /* @__PURE__ */ new Set();
function setUiConversation(svc) {
  if (uiConversationRef === svc) return;
  uiConversationRef = svc;
  for (const listener of [...uiConversationListeners]) listener();
}
function getUiConversation() {
  return uiConversationRef;
}
function subscribeUiConversation(listener) {
  uiConversationListeners.add(listener);
  return () => {
    uiConversationListeners.delete(listener);
  };
}
function readTargetSnapshot(svc, sessionId, target) {
  if (svc === null || !sessionId) return void 0;
  try {
    const face = svc.binding(sessionId).target(target);
    return face.getSnapshot() ?? void 0;
  } catch {
    return void 0;
  }
}
function useConversationTargetSnapshot(sessionId, target) {
  const { useState: useState17, useEffect: useEffect16 } = hooks();
  const svc = uiConversationRef;
  const [value, setValue] = useState17(() => readTargetSnapshot(svc, sessionId, target));
  useEffect16(() => {
    if (svc === null || !sessionId) return;
    let unsubscribe = () => {
    };
    try {
      const face = svc.binding(sessionId).target(target);
      unsubscribe = face.subscribe(() => setValue(readTargetSnapshot(svc, sessionId, target)));
      setValue(readTargetSnapshot(svc, sessionId, target));
    } catch {
      unsubscribe = () => {
      };
    }
    return unsubscribe;
  }, [svc, sessionId, target]);
  return value;
}

// src/client/utils/draft-chat-context.ts
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isHiddenOrIncompleteNode(node) {
  return node.partial === true || node.hidden === true || node.internal === true || node.visibility === "hidden" || node.visibility === "internal" || node.status === "streaming" || node.status === "pending" || node.status === "partial";
}
function extractVisibleText(items, matchKey) {
  if (!Array.isArray(items)) return { text: "", skippedNonText: items !== void 0 };
  const parts = [];
  let skippedNonText = false;
  for (const raw of items) {
    if (!isRecord(raw)) {
      skippedNonText = true;
      continue;
    }
    const block = raw;
    if (block.hidden === true || block.partial === true || block[matchKey] !== "text" || typeof block.text !== "string") {
      skippedNonText = true;
      continue;
    }
    parts.push(block.text);
  }
  return { text: parts.join("\n").trim(), skippedNonText };
}
function extractOfficialChatSnapshot(snapshot2) {
  if (!isRecord(snapshot2) || !isRecord(snapshot2.legacy) || !Array.isArray(snapshot2.legacy.nodes)) {
    return { readable: false, reason: "unreadable-snapshot" };
  }
  const nodes = snapshot2.legacy.nodes;
  const messages = [];
  let excludedNodes = 0;
  let nonTextBlocksSkipped = false;
  let overLimitCount = 0;
  let seqStart;
  let seqEnd;
  for (let i = 0; i < nodes.length; i++) {
    const raw = nodes[i];
    if (!isRecord(raw)) {
      excludedNodes += 1;
      nonTextBlocksSkipped = true;
      continue;
    }
    const node = raw;
    if (isHiddenOrIncompleteNode(node)) {
      excludedNodes += 1;
      nonTextBlocksSkipped = true;
      continue;
    }
    const role = node.kind === "user" ? "user" : node.kind === "assistant" ? "assistant" : void 0;
    if (!role) {
      excludedNodes += 1;
      nonTextBlocksSkipped = true;
      continue;
    }
    const extracted = role === "user" ? extractVisibleText(node.content, "type") : extractVisibleText(node.blocks, "kind");
    if (extracted.skippedNonText) nonTextBlocksSkipped = true;
    if (!extracted.text) {
      excludedNodes += 1;
      continue;
    }
    const seq = typeof node.seq === "number" && Number.isFinite(node.seq) ? node.seq : void 0;
    if (seq !== void 0) {
      if (seqStart === void 0) seqStart = seq;
      seqEnd = seq;
    }
    const charCount = extracted.text.length;
    const exceedsLimit = charCount > DRAFT_LIMITS.fragment;
    if (exceedsLimit) overLimitCount += 1;
    messages.push({
      key: seq !== void 0 ? `seq:${seq}:${role}:${i}` : `idx:${i}:${role}`,
      ...seq !== void 0 ? { seq } : {},
      role,
      text: extracted.text,
      charCount,
      exceedsLimit
    });
  }
  return {
    readable: true,
    messages,
    meta: {
      totalNodes: nodes.length,
      excludedNodes,
      nonTextBlocksSkipped,
      overLimitCount,
      ...seqStart !== void 0 ? { seqStart } : {},
      ...seqEnd !== void 0 ? { seqEnd } : {}
    }
  };
}
function extractionToState(extraction) {
  if (!extraction.readable) return { kind: "unavailable", reason: extraction.reason };
  if (extraction.messages.length === 0) return { kind: "empty", meta: extraction.meta };
  return { kind: "ready", messages: extraction.messages, meta: extraction.meta };
}
function createChatSnapshotReader(opts = {}) {
  const getService = opts.getService ?? getUiConversation;
  const subscribeService = opts.subscribeService ?? subscribeUiConversation;
  const listeners4 = /* @__PURE__ */ new Set();
  let gen = 0;
  let owner = null;
  let failedOwner = null;
  let boundService = null;
  let state2 = { kind: "unavailable", reason: "no-service" };
  let unsubscribeTarget;
  function emit3() {
    for (const listener of [...listeners4]) listener();
  }
  function clearBinding(nextState, nextFailedOwner = null) {
    gen += 1;
    const unsub = unsubscribeTarget;
    unsubscribeTarget = void 0;
    owner = null;
    boundService = null;
    failedOwner = nextFailedOwner;
    state2 = nextState;
    try {
      unsub?.();
    } catch {
    }
  }
  function bind(instanceId, chatId) {
    const cleanInst = instanceId?.trim();
    const cleanChat = chatId?.trim();
    clearBinding({ kind: "unavailable", reason: !cleanInst || !cleanChat ? "no-session" : "no-service" });
    if (!cleanInst || !cleanChat) {
      emit3();
      return state2;
    }
    const svc = getService();
    if (!svc) {
      state2 = { kind: "unavailable", reason: "no-service" };
      emit3();
      return state2;
    }
    const boundGen = gen;
    const boundOwner = { instanceId: cleanInst, chatId: cleanChat, gen: boundGen };
    let face;
    try {
      face = svc.binding(cleanChat).target("chat");
    } catch {
      if (gen === boundGen) {
        failedOwner = { instanceId: cleanInst, chatId: cleanChat, service: svc };
        state2 = { kind: "unavailable", reason: "binding-error" };
        emit3();
      }
      return state2;
    }
    const syncSnapshot = () => {
      try {
        const raw = face.getSnapshot();
        state2 = extractionToState(extractOfficialChatSnapshot(raw));
      } catch {
        clearBinding(
          { kind: "unavailable", reason: "binding-error" },
          { instanceId: cleanInst, chatId: cleanChat, service: svc }
        );
      }
    };
    let unsub;
    try {
      unsub = face.subscribe(() => {
        if (gen !== boundGen || owner !== boundOwner || getService() !== svc) return;
        syncSnapshot();
        emit3();
      });
    } catch {
      if (gen === boundGen) {
        clearBinding(
          { kind: "unavailable", reason: "subscribe-error" },
          { instanceId: cleanInst, chatId: cleanChat, service: svc }
        );
        emit3();
      }
      return state2;
    }
    if (gen !== boundGen || getService() !== svc) {
      try {
        unsub?.();
      } catch {
      }
      return state2;
    }
    unsubscribeTarget = unsub;
    owner = boundOwner;
    boundService = svc;
    failedOwner = null;
    syncSnapshot();
    emit3();
    return state2;
  }
  function readFor(instanceId, chatId) {
    const cleanInst = instanceId?.trim();
    const cleanChat = chatId?.trim();
    if (!cleanInst || !cleanChat) return { kind: "unavailable", reason: "no-session" };
    const svc = getService();
    if (!svc) return { kind: "unavailable", reason: "no-service" };
    if (owner && owner.gen === gen && boundService === svc && owner.instanceId === cleanInst && owner.chatId === cleanChat) {
      return state2;
    }
    if (failedOwner && failedOwner.service === svc && failedOwner.instanceId === cleanInst && failedOwner.chatId === cleanChat) {
      return state2;
    }
    return { kind: "unavailable", reason: "ownership-mismatch" };
  }
  const offService = subscribeService(() => {
    const svc = getService();
    if (!svc) {
      clearBinding({ kind: "unavailable", reason: "no-service" });
      emit3();
      return;
    }
    if (owner) {
      bind(owner.instanceId, owner.chatId);
      return;
    }
    if (failedOwner && failedOwner.service !== svc) {
      bind(failedOwner.instanceId, failedOwner.chatId);
    }
  });
  function unbind() {
    clearBinding({ kind: "unavailable", reason: "no-session" });
    emit3();
  }
  function getState() {
    return state2;
  }
  function subscribe2(listener) {
    listeners4.add(listener);
    return () => {
      listeners4.delete(listener);
    };
  }
  function dispose() {
    offService();
    clearBinding({ kind: "unavailable", reason: "no-session" });
    listeners4.clear();
  }
  return {
    bind,
    unbind,
    readFor,
    getState,
    subscribe: subscribe2,
    dispose
  };
}
function projectSendScopeSummary(ws) {
  return {
    receiver: ws.auth.target,
    body: ws.body,
    idea: ws.effectiveIdea,
    executor: effectiveExecutorOf(ws),
    referencesCount: ws.references.length,
    sourcesCount: ws.sources.length,
    chatFragmentsCount: ws.auth.chatFragments.length,
    revokedChatCount: ws.auth.revokedSourceIds.length,
    briefExcluded: ws.briefTainted || ws.result !== void 0 && !ws.result.basisValid,
    revokedEvidenceCount: ws.evidence.filter((ev) => ev.status === "revoked").length
  };
}
function initialReferenceDrafts(refs) {
  return refs.length > 0 ? refs.map((r) => ({ ...r })) : [{ id: "ref1", purpose: "background", text: "" }];
}
function addReferenceDraft(rows) {
  const used = new Set(rows.map((r) => r.id));
  let n = rows.length + 1;
  while (used.has(`ref${n}`)) n += 1;
  return [...rows, { id: `ref${n}`, purpose: "background", text: "" }];
}
function updateReferenceDraft(rows, index, patch) {
  return rows.map((row, idx) => idx === index ? { ...row, ...patch } : row);
}
function removeReferenceDraft(rows, index) {
  const next = rows.filter((_, idx) => idx !== index);
  return next.length > 0 ? next : [{ id: "ref1", purpose: "background", text: "" }];
}
function referenceDraftStats(rows) {
  const nonEmpty = rows.filter((r) => r.text.trim().length > 0);
  const totalChars = rows.reduce((sum, r) => sum + r.text.length, 0);
  return { nonEmpty, totalChars, exceedsLimit: totalChars > DRAFT_LIMITS.references };
}
function sameReferenceList(a, b) {
  return a.length === b.length && a.every((item, idx) => item.id === b[idx].id && item.purpose === b[idx].purpose && item.text === b[idx].text);
}

// src/client/utils/ui-state.ts
var DEFAULT_PANEL = "list";
var state = { open: false, panel: DEFAULT_PANEL };
var capture = null;
var listeners3 = /* @__PURE__ */ new Set();
function emit2() {
  for (const listener of [...listeners3]) listener();
}
function subscribe(listener) {
  listeners3.add(listener);
  return () => {
    listeners3.delete(listener);
  };
}
function getSnapshot() {
  return state;
}
function getCaptureSnapshot() {
  return capture;
}
function openManager(panel = DEFAULT_PANEL) {
  if (state.open && state.panel === panel) return;
  state = { open: true, panel };
  emit2();
}
function closeManager() {
  if (!state.open) return;
  state = { open: false, panel: state.panel };
  emit2();
}
function pushCapture(payload) {
  capture = { body: payload.body, title: payload.title ?? "" };
  emit2();
}
function takeCapture() {
  const pending = capture;
  capture = null;
  if (pending) emit2();
  return pending;
}
function useManagerState() {
  const { useState: useState17, useEffect: useEffect16 } = hooks();
  const [snapshot2, setSnapshot] = useState17(getSnapshot);
  useEffect16(() => subscribe(() => setSnapshot(getSnapshot())), []);
  return snapshot2;
}
function useCapture() {
  const { useState: useState17, useEffect: useEffect16 } = hooks();
  const [snapshot2, setSnapshot] = useState17(getCaptureSnapshot);
  useEffect16(() => subscribe(() => setSnapshot(getCaptureSnapshot())), []);
  return snapshot2;
}
var hashSuggestVisible = false;
var hashSuggestListeners = /* @__PURE__ */ new Set();
function getHashSuggestVisibleSnapshot() {
  return hashSuggestVisible;
}
function subscribeHashSuggestVisible(listener) {
  hashSuggestListeners.add(listener);
  return () => {
    hashSuggestListeners.delete(listener);
  };
}
function setHashSuggestVisible(visible) {
  if (hashSuggestVisible === visible) return;
  hashSuggestVisible = visible;
  for (const listener of [...hashSuggestListeners]) listener();
}
function useHashSuggestVisible() {
  const { useState: useState17, useEffect: useEffect16 } = hooks();
  const [snapshot2, setSnapshot] = useState17(getHashSuggestVisibleSnapshot);
  useEffect16(() => subscribeHashSuggestVisible(() => setSnapshot(getHashSuggestVisibleSnapshot())), []);
  return snapshot2;
}
var claimedOverlay = "none";
var overlayClaimListeners = /* @__PURE__ */ new Set();
function getOverlayClaimSnapshot() {
  return claimedOverlay;
}
function subscribeOverlayClaim(listener) {
  overlayClaimListeners.add(listener);
  return () => {
    overlayClaimListeners.delete(listener);
  };
}
function claimOverlay(kind) {
  if (claimedOverlay === kind) return;
  claimedOverlay = kind;
  for (const listener of [...overlayClaimListeners]) listener();
}
function claimOverlayIfFree(kind) {
  if (claimedOverlay === kind) return;
  if (claimedOverlay !== "none") return;
  claimedOverlay = kind;
  for (const listener of [...overlayClaimListeners]) listener();
}
function releaseOverlay(kind) {
  if (claimedOverlay !== kind) return;
  claimedOverlay = "none";
  for (const listener of [...overlayClaimListeners]) listener();
}
function useOverlayClaim() {
  const { useState: useState17, useEffect: useEffect16 } = hooks();
  const [snapshot2, setSnapshot] = useState17(getOverlayClaimSnapshot);
  useEffect16(() => subscribeOverlayClaim(() => setSnapshot(getOverlayClaimSnapshot())), []);
  return snapshot2;
}

// src/client/utils/draft-workspace-host.ts
var COPIED_MS = 2e3;
function normalizeChatId(chatId) {
  const trimmed = chatId?.trim();
  return trimmed ? trimmed : void 0;
}
function draftExcerpt(ws, maxLen = 24) {
  const raw = (ws.body.trim() ? ws.body : ws.idea).replace(/\s+/g, " ").trim();
  if (!raw) return "";
  return raw.length > maxLen ? `${raw.slice(0, maxLen)}\u2026` : raw;
}
function draftErrorKey(errOrCode) {
  if (errOrCode instanceof ApiError) {
    if (errOrCode.probe) return "ai.probeTimeout";
    if (errOrCode.code === "not-configured") return "ai.draft.error.notConfigured";
    if (errOrCode.code === "target-stale") return "ai.draft.error.targetStale";
    if (errOrCode.code === "version-incompatible" || errOrCode.status === 404) {
      return "ai.draft.error.versionIncompatible";
    }
    if (errOrCode.code === "input-limit") return "ai.draft.error.inputLimit";
    if (errOrCode.code === "invalid-input") return "ai.draft.error.invalidInput";
    return aiErrorKey(errOrCode);
  }
  if (typeof errOrCode === "string") {
    switch (errOrCode) {
      case "not-configured":
        return "ai.draft.error.notConfigured";
      case "target-stale":
        return "ai.draft.error.targetStale";
      case "version-incompatible":
        return "ai.draft.error.versionIncompatible";
      case "input-limit":
        return "ai.draft.error.inputLimit";
      case "invalid-input":
        return "ai.draft.error.invalidInput";
      case "quote-not-found":
        return "ai.draft.error.quoteNotFound";
      case "hard-conflict":
        return "ai.draft.error.hardConflict";
      case "reauth-required":
        return "ai.draft.error.reauthRequired";
      case "busy":
        return "ai.draft.error.busy";
      case "page-budget-exceeded":
        return "ai.draft.pageBudgetExceeded";
      case "no-llm":
        return "ai.code.noLlm";
      case "route":
        return "ai.code.route";
      case "timeout":
        return "ai.code.timeout";
      case "empty-output":
        return "ai.code.emptyOutput";
      case "parse":
        return "ai.code.parse";
      case "schema-mismatch":
        return "ai.code.schemaMismatch";
      default:
        return "ai.fail";
    }
  }
  return aiErrorKey(errOrCode);
}
function isDraftReceiverReady(snapshot2) {
  return snapshot2.targetProbe.kind === "ready" && Boolean(snapshot2.workspace?.auth.target);
}
function canSubmitDraftTurn(snapshot2, intent) {
  const { workspace, view, targetProbe } = snapshot2;
  if (!workspace || view.waiting || workspace.inFlight || workspace.pendingOverwrite || workspace.pendingUndoConfirm) return false;
  if (targetProbe.kind !== "ready" || !workspace.auth.target) return false;
  const check = prepareDraftTurn(workspace, intent);
  return check.ok;
}
function defaultSetTimer(fn, ms) {
  const id = globalThis.setTimeout(fn, ms);
  return () => globalThis.clearTimeout(id);
}
function createDraftWorkspaceHost(deps) {
  const requests = createAIRequestLifecycle(deps.now);
  const setTimer = deps.setTimer ?? defaultSetTimer;
  const listeners4 = /* @__PURE__ */ new Set();
  let instanceSeq = 0;
  let currentInstanceId = null;
  let boundChatId;
  let boundEntryGeneration = 0;
  let boundEntry;
  let store = createDraftWorkspaceStore();
  let panel = initialPanelState();
  let targetProbe = { kind: "idle" };
  let chatPreview = { kind: "closed" };
  let chatRevokedNotice = false;
  let reauthReview = { kind: "idle" };
  let chatSnapshotSeq = 0;
  let chatFragmentSeq = 0;
  let composerApply = { kind: "idle" };
  let activeRequest;
  let requestSeq = 0;
  let writeSeq = 0;
  let probeSeq = 0;
  let probeController;
  let returnFocus;
  let elapsedSeconds = 0;
  let cancelCopyTimer;
  const warningsByResult = /* @__PURE__ */ new Map();
  let snapshotCache;
  const chatReader = createChatSnapshotReader({
    ...deps.getUiConversation ? { getService: deps.getUiConversation } : {},
    ...deps.subscribeUiConversation ? { subscribeService: deps.subscribeUiConversation } : {}
  });
  function resetChatOverlayState() {
    chatPreview = { kind: "closed" };
    chatRevokedNotice = false;
    reauthReview = { kind: "idle" };
  }
  function messageSignature(messages) {
    return JSON.stringify(messages.map((m) => [m.key, m.role, m.text]));
  }
  const offChatReader = chatReader.subscribe(() => {
    const ws = panel.draftWorkspace;
    if (!currentInstanceId || !ws || !isVisible() || chatPreview.kind === "closed") return;
    const live = chatReader.readFor(currentInstanceId, ws.scope.chatId);
    if (live.kind === "unavailable") {
      if (chatPreview.kind !== "unavailable" || chatPreview.reason !== live.reason) {
        chatPreview = { kind: "unavailable", reason: live.reason };
        emit3();
      }
      return;
    }
    if (chatPreview.kind === "ready") {
      const changed2 = live.kind === "empty" ? chatPreview.items.length > 0 : messageSignature(live.messages) !== messageSignature(chatPreview.items);
      if (changed2 && !chatPreview.hasNewerMessages) {
        chatPreview = { ...chatPreview, hasNewerMessages: true };
        emit3();
      }
    }
  });
  const warningKey = (ws) => ws?.result ? `${ws.sessionId}:${ws.result.generationId}` : void 0;
  function buildSnapshot() {
    const view = selectPanelView(panel);
    const workspace = panel.draftWorkspace;
    const wk = warningKey(workspace);
    const canRetry = !!workspace && !view.waiting && !workspace.inFlight && !workspace.pendingOverwrite && !workspace.pendingUndoConfirm && targetProbe.kind === "ready" && !!workspace.auth.target && prepareDraftRetry(workspace).ok;
    const canRetryRoundTrip = !!workspace && !view.waiting && !workspace.inFlight && targetProbe.kind === "ready" && !!workspace.auth.target && view.failureRetry?.source === "draft";
    return {
      instanceId: currentInstanceId,
      panel,
      view,
      workspace,
      targetProbe,
      chatPreview,
      chatRevokedNotice,
      reauthReview,
      canRetry,
      canRetryRoundTrip,
      composerApply,
      copyFeedback: panel.panel.copy,
      warnings: wk ? warningsByResult.get(wk) ?? [] : [],
      errorKey: view.errorKey,
      elapsedSeconds
    };
  }
  function resetComposerApply() {
    writeSeq += 1;
    composerApply = { kind: "idle" };
  }
  function emit3() {
    snapshotCache = buildSnapshot();
    for (const listener of [...listeners4]) listener();
  }
  function getSnapshot2() {
    snapshotCache ??= buildSnapshot();
    return snapshotCache;
  }
  function subscribe2(listener) {
    listeners4.add(listener);
    return () => {
      listeners4.delete(listener);
    };
  }
  function isVisible() {
    return panel.panel.phase !== "closed" && panel.draftWorkspace !== null;
  }
  function cancelProbe() {
    probeSeq += 1;
    probeController?.abort();
    probeController = void 0;
  }
  function persistWorkspace(ws, opts = {}) {
    const res = putWorkspace(store, ws);
    if (!res.ok) {
      if (res.reason === "page-budget-exceeded") {
        panel = reducePanel(panel, { type: "error", errorKey: "ai.draft.pageBudgetExceeded" });
        emit3();
      }
      return false;
    }
    store = res.store;
    if (opts.syncPanel !== false && panel.draftWorkspace?.sessionId === ws.sessionId) {
      panel = reducePanel(panel, { type: "draftWorkspaceSync", workspace: ws });
    }
    return true;
  }
  function clearWarningsForSession(sessionId) {
    const prefix = `${sessionId}:`;
    for (const key of [...warningsByResult.keys()]) {
      if (key.startsWith(prefix)) warningsByResult.delete(key);
    }
  }
  function cancelActiveRequest(opts = {}) {
    const token = activeRequest;
    activeRequest = void 0;
    if (token) {
      const ws = panel.draftWorkspace;
      if (ws && ws.sessionId === token.sessionId) {
        if (token.kind === "turn" && token.guard) {
          const cancelled = cancelDraftTurn(ws, token.guard.requestId);
          persistWorkspace(cancelled);
          panel = reducePanel(panel, { type: "draftSettled" });
        } else if (token.kind === "check" || token.kind === "refine") {
          panel = reducePanel(panel, { type: "requestCancel" });
        } else {
          panel = reducePanel(panel, { type: "draftSettled" });
        }
      }
    }
    elapsedSeconds = 0;
    snapshotCache = void 0;
    requests.invalidate();
    if (token && !opts.silent) emit3();
  }
  function hideWorkspaceInternal(opts = {}) {
    if (!opts.forceDuringSave && panel.panel.phase === "saving") return;
    const hadVisible = isVisible();
    const focusCb = returnFocus;
    returnFocus = void 0;
    resetComposerApply();
    resetChatOverlayState();
    cancelProbe();
    cancelActiveRequest({ silent: true });
    if (hadVisible) {
      panel = reducePanel(panel, { type: "draftWorkspaceHide" });
      emit3();
    }
    if (opts.restoreFocus !== false && hadVisible && focusCb) {
      focusCb();
    }
  }
  function hideWorkspace(opts = {}) {
    hideWorkspaceInternal({ restoreFocus: opts.restoreFocus, forceDuringSave: false });
  }
  const offManager = deps.subscribeManagerOpen((open) => {
    if (open && isVisible()) hideWorkspace({ restoreFocus: false });
  });
  function activateInstance() {
    instanceSeq += 1;
    const id = `draft-inst-${instanceSeq}`;
    currentInstanceId = id;
    emit3();
    return id;
  }
  function disposeInstance(instanceId) {
    const activeOwned = panel.draftWorkspace?.scope.instanceId === instanceId;
    if (activeOwned) {
      cancelProbe();
      cancelActiveRequest({ silent: true });
      returnFocus = void 0;
      panel = initialPanelState();
      targetProbe = { kind: "idle" };
    }
    for (const ws of Object.values(store.byKey)) {
      if (ws.scope.instanceId === instanceId) {
        clearWarningsForSession(ws.sessionId);
      }
    }
    store = disposeInstanceWorkspaces(store, instanceId);
    if (currentInstanceId === instanceId) {
      chatReader.unbind();
      resetChatOverlayState();
      resetComposerApply();
      boundEntry = void 0;
      currentInstanceId = null;
      boundChatId = void 0;
      boundEntryGeneration = 0;
    }
    emit3();
  }
  function getChatWorkspace(chatId) {
    const normalized = normalizeChatId(chatId);
    if (!currentInstanceId || !normalized) return void 0;
    return getWorkspace(store, { instanceId: currentInstanceId, chatId: normalized });
  }
  function bindEntry(chatId, entryGeneration, entry) {
    const normalized = normalizeChatId(chatId);
    const sameChat = normalized !== void 0 && normalized === boundChatId;
    if (sameChat && entryGeneration === boundEntryGeneration) {
      boundEntry = entry;
      return;
    }
    resetComposerApply();
    if (!sameChat) {
      resetChatOverlayState();
      if (isVisible()) hideWorkspaceInternal({ restoreFocus: false, forceDuringSave: true });
    } else if (sameChat && entryGeneration !== boundEntryGeneration) {
      chatPreview = { kind: "closed" };
      if (activeRequest?.chatId === normalized) cancelActiveRequest();
      if (currentInstanceId && normalized) {
        const existing = getWorkspace(store, { instanceId: currentInstanceId, chatId: normalized });
        if (existing) {
          const rebound = rebindWorkspaceEntry(existing, entryGeneration);
          if (rebound !== existing) {
            persistWorkspace(rebound);
            emit3();
          }
        }
      }
    }
    boundChatId = normalized;
    boundEntryGeneration = entryGeneration;
    boundEntry = entry;
    chatReader.bind(currentInstanceId, normalized);
  }
  function unbindEntry(chatId, entryGeneration) {
    const normalized = normalizeChatId(chatId);
    if (boundChatId !== normalized || boundEntryGeneration !== entryGeneration) return;
    chatReader.unbind();
    resetChatOverlayState();
    resetComposerApply();
    boundEntry = void 0;
    if (isVisible() && panel.draftWorkspace?.scope.chatId === normalized) {
      hideWorkspaceInternal({ restoreFocus: false, forceDuringSave: true });
    }
    boundChatId = void 0;
    boundEntryGeneration = 0;
  }
  function isRequestAlive(token) {
    if (activeRequest !== token) return false;
    const ws = panel.draftWorkspace;
    return currentInstanceId === token.instanceId && isVisible() && ws !== null && ws.sessionId === token.sessionId && ws.scope.chatId === token.chatId && ws.scope.entryGeneration === token.entryGeneration;
  }
  async function probeTarget() {
    const ws = panel.draftWorkspace;
    if (!currentInstanceId || !ws || !isVisible()) return;
    const instanceId = currentInstanceId;
    const sessionId = ws.sessionId;
    cancelProbe();
    const seq = probeSeq;
    const controller = new AbortController();
    probeController = controller;
    targetProbe = { kind: "probing" };
    emit3();
    const stillCurrent = () => seq === probeSeq && currentInstanceId === instanceId && isVisible() && panel.draftWorkspace?.sessionId === sessionId;
    function applyTargetTransition(latest, next) {
      const revokedChat = next !== latest && (latest.auth.chatFragments.length > 0 && next.auth.chatFragments.length === 0 || !latest.briefTainted && next.briefTainted);
      if (next !== latest && activeRequest !== void 0) {
        if (!settleRevokedSession({ session: next, shouldAbortInFlight: true })) return false;
      } else if (!persistWorkspace(next)) {
        return false;
      }
      if (next.auth.version !== latest.auth.version && chatPreview.kind === "ready") {
        chatPreview = { kind: "closed" };
      }
      if (revokedChat) chatRevokedNotice = true;
      return true;
    }
    try {
      const result = await deps.getDraftTarget(controller.signal);
      if (!stillCurrent()) return;
      const latest = panel.draftWorkspace;
      probeController = void 0;
      if (result.status === "ready") {
        const next = authorizeDraftTarget(latest, result.target);
        if (!applyTargetTransition(latest, next)) return;
        targetProbe = { kind: "ready", target: { ...result.target } };
        reauthReview = needsBodyReauthorization(next) ? { kind: "pending" } : { kind: "idle" };
      } else if (result.status === "not-configured") {
        const next = clearDraftTarget(latest);
        if (!applyTargetTransition(latest, next)) return;
        targetProbe = { kind: "not-configured" };
        reauthReview = { kind: "idle" };
      } else {
        const next = clearDraftTarget(latest);
        if (!applyTargetTransition(latest, next)) return;
        targetProbe = { kind: "unavailable", reason: result.reason };
        reauthReview = { kind: "idle" };
      }
      emit3();
    } catch (err) {
      if (!stillCurrent()) return;
      probeController = void 0;
      const latest = panel.draftWorkspace;
      const next = clearDraftTarget(latest);
      if (!applyTargetTransition(latest, next)) return;
      reauthReview = { kind: "idle" };
      if (err instanceof ApiError && (err.status === 404 || err.code === "version-incompatible")) {
        targetProbe = { kind: "incompatible" };
      } else {
        targetProbe = { kind: "error", errorKey: draftErrorKey(err) };
      }
      emit3();
    }
  }
  async function startNewWorkspace(input) {
    const chatId = normalizeChatId(input.chatId);
    if (!currentInstanceId || !chatId) return { ok: false, reason: "missing-chat" };
    const instanceId = currentInstanceId;
    const existing = getWorkspace(store, { instanceId, chatId });
    if (existing) {
      const approved = await deps.confirm({
        title: "ai.draft.newConfirmTitle",
        message: "ai.draft.newConfirmMessage",
        detail: [],
        confirmLabel: "ai.draft.newConfirmOk",
        cancelLabel: "manager.confirm.cancel"
      });
      if (!approved) return { ok: false, reason: "cancelled" };
      if (currentInstanceId !== instanceId || boundChatId !== chatId || boundEntryGeneration !== input.entryGeneration) {
        return { ok: false, reason: "stale" };
      }
    }
    const session = createDraftWorkspace(
      { instanceId, chatId, entryGeneration: input.entryGeneration },
      input.composerDraft,
      input.composerSnapshot ? { composerSnapshot: input.composerSnapshot } : {}
    );
    const saved = putWorkspace(store, session);
    if (!saved.ok) {
      panel = reducePanel(panel, { type: "error", errorKey: "ai.draft.pageBudgetExceeded" });
      emit3();
      return { ok: false, reason: "budget" };
    }
    if (existing) clearWarningsForSession(existing.sessionId);
    resetComposerApply();
    resetChatOverlayState();
    cancelProbe();
    cancelActiveRequest({ silent: true });
    if (deps.isManagerOpen()) deps.closeManager();
    store = saved.store;
    returnFocus = input.returnFocus;
    targetProbe = { kind: "idle" };
    panel = reducePanel(panel, { type: "draftWorkspaceOpen", workspace: session });
    chatReader.bind(instanceId, chatId);
    emit3();
    void probeTarget();
    return { ok: true };
  }
  function resumeWorkspace(input) {
    const chatId = normalizeChatId(input.chatId);
    if (!currentInstanceId || !chatId) return { ok: false, reason: "missing-chat" };
    const existing = getWorkspace(store, { instanceId: currentInstanceId, chatId });
    if (!existing) return { ok: false, reason: "not-found" };
    resetComposerApply();
    resetChatOverlayState();
    cancelProbe();
    cancelActiveRequest();
    if (deps.isManagerOpen()) deps.closeManager();
    const rebound = rebindWorkspaceEntry(existing, input.entryGeneration);
    if (!persistWorkspace(rebound, { syncPanel: false })) return { ok: false, reason: "not-found" };
    returnFocus = input.returnFocus;
    targetProbe = { kind: "idle" };
    panel = reducePanel(panel, { type: "draftWorkspaceOpen", workspace: rebound });
    chatReader.bind(currentInstanceId, chatId);
    emit3();
    void probeTarget();
    return { ok: true };
  }
  function editWorkspace(edit) {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest?.kind === "turn" || ws.pendingOverwrite || ws.pendingUndoConfirm) return;
    const next = editDraftWorkspace(ws, edit);
    if (next === ws) return;
    if (persistWorkspace(next)) {
      if (composerApply.kind !== "idle") resetComposerApply();
      emit3();
    }
  }
  async function executePreparedTurn(ws, prepared) {
    if (!currentInstanceId || !isVisible()) return false;
    const instanceId = currentInstanceId;
    if (!persistWorkspace(prepared.session)) return false;
    const token = {
      kind: "turn",
      instanceId,
      chatId: ws.scope.chatId,
      entryGeneration: ws.scope.entryGeneration,
      sessionId: ws.sessionId,
      guard: prepared.guard,
      seq: ++requestSeq
    };
    activeRequest = token;
    elapsedSeconds = 0;
    let committedOk = false;
    await requests.start({
      onStart: () => {
        panel = reducePanel(panel, { type: "draftGenerating" });
        emit3();
      },
      request: (signal) => deps.draftTurn(prepared.request, signal),
      onSuccess: (result) => {
        if (!isRequestAlive(token)) return;
        const latest = panel.draftWorkspace;
        const committed = commitDraftTurn(latest, prepared.guard, result);
        if (!committed.ok) {
          const failed = failDraftTurn(latest, prepared.guard, committed.code);
          persistWorkspace(failed);
          panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey(committed.code) });
          emit3();
          return;
        }
        const warningGenId = committed.session.pendingOverwrite?.candidate.generationId ?? committed.session.result?.generationId;
        if (warningGenId && result.warnings?.length) {
          warningsByResult.set(`${committed.session.sessionId}:${warningGenId}`, result.warnings);
        }
        committedOk = true;
        persistWorkspace(committed.session);
        panel = reducePanel(panel, { type: "clearError" });
        emit3();
      },
      onError: (err) => {
        if (!isRequestAlive(token)) return;
        const latest = panel.draftWorkspace;
        const code = err instanceof ApiError && err.code ? err.code : "unknown";
        const failed = syncTargetFailure(err, failDraftTurn(latest, prepared.guard, code));
        persistWorkspace(failed);
        panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey(err) });
        emit3();
      },
      onFinish: () => {
        if (activeRequest !== token) return;
        activeRequest = void 0;
        elapsedSeconds = 0;
        panel = reducePanel(panel, { type: "draftSettled" });
        emit3();
      },
      onCancel: () => {
      }
    });
    return committedOk;
  }
  async function submitTurn(intent) {
    const ws = panel.draftWorkspace;
    if (!ws || !isVisible() || activeRequest) return false;
    if (targetProbe.kind !== "ready" || !ws.auth.target) return false;
    const prepared = prepareDraftTurn(ws, intent);
    if (!prepared.ok) {
      if (prepared.code === "reauth-required") {
        reauthReview = { kind: "pending", pendingAction: { kind: "turn", intent } };
      }
      panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey(prepared.code) });
      emit3();
      return false;
    }
    return executePreparedTurn(ws, prepared);
  }
  async function retryLastTurn() {
    const ws = panel.draftWorkspace;
    if (!ws || !isVisible() || activeRequest) return false;
    if (targetProbe.kind !== "ready" || !ws.auth.target) return false;
    const prepared = prepareDraftRetry(ws);
    if (!prepared.ok) {
      panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey(prepared.code) });
      emit3();
      return false;
    }
    return executePreparedTurn(ws, prepared);
  }
  function confirmOverwrite() {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest || !ws.pendingOverwrite) return false;
    const next = confirmWorkspaceOverwrite(ws);
    if (next === ws) return false;
    if (!persistWorkspace(next)) return false;
    reauthReview = needsBodyReauthorization(next) ? { kind: "pending" } : { kind: "idle" };
    panel = reducePanel(panel, { type: "clearError" });
    emit3();
    return true;
  }
  function cancelOverwrite() {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest || !ws.pendingOverwrite) return false;
    const candidateGenId = ws.pendingOverwrite.candidate.generationId;
    const next = cancelWorkspaceOverwrite(ws);
    if (next === ws) return false;
    if (!persistWorkspace(next)) return false;
    warningsByResult.delete(`${ws.sessionId}:${candidateGenId}`);
    panel = reducePanel(panel, { type: "clearError" });
    emit3();
    return true;
  }
  function abandonExplore2() {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest || !ws.exploreGroup) return false;
    const candidateGenId = ws.pendingOverwrite?.from === "explore" ? ws.pendingOverwrite.candidate.generationId : void 0;
    const next = abandonExplore(ws);
    if (next === ws) return false;
    if (!persistWorkspace(next)) return false;
    if (candidateGenId) warningsByResult.delete(`${ws.sessionId}:${candidateGenId}`);
    panel = reducePanel(panel, { type: "clearError" });
    emit3();
    return true;
  }
  function viewOldDraft2() {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest) return false;
    const next = viewOldDraft(ws);
    if (next === ws) return false;
    if (!persistWorkspace(next)) return false;
    panel = reducePanel(panel, { type: "clearError" });
    emit3();
    return true;
  }
  function exitOldDraft2() {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest) return false;
    const next = exitOldDraft(ws);
    if (next === ws) return false;
    if (!persistWorkspace(next)) return false;
    panel = reducePanel(panel, { type: "clearError" });
    emit3();
    return true;
  }
  function adoptOldDraft2() {
    const ws = panel.draftWorkspace;
    if (!ws) return { ok: false, code: "no-draft" };
    if (activeRequest) return { ok: false, code: "busy" };
    const result = adoptOldDraft(ws);
    if (!result.ok) {
      panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey(result.code) });
      emit3();
      return result;
    }
    if (!persistWorkspace(result.session)) return { ok: false, code: "busy" };
    panel = reducePanel(panel, { type: "clearError" });
    emit3();
    return { ok: true };
  }
  async function searchSources(queryOverride) {
    const ws = panel.draftWorkspace;
    if (!ws || !currentInstanceId || !isVisible() || activeRequest) return;
    const query = (queryOverride ?? ws.query).trim();
    if (!query) return;
    const token = {
      kind: "search",
      instanceId: currentInstanceId,
      chatId: ws.scope.chatId,
      entryGeneration: ws.scope.entryGeneration,
      sessionId: ws.sessionId,
      seq: ++requestSeq
    };
    activeRequest = token;
    elapsedSeconds = 0;
    await requests.start({
      onStart: () => {
        panel = reducePanel(panel, { type: "draftSearching" });
        emit3();
      },
      request: (signal) => deps.searchDraft(query, signal),
      onSuccess: (search) => {
        if (!isRequestAlive(token)) return;
        const latest = panel.draftWorkspace;
        persistWorkspace(editDraftWorkspace(latest, { type: "searched", search }));
        emit3();
      },
      onError: () => {
        if (!isRequestAlive(token)) return;
        const latest = panel.draftWorkspace;
        persistWorkspace(editDraftWorkspace(latest, { type: "searched", search: { status: "failed" } }));
        emit3();
      },
      onFinish: () => {
        if (activeRequest !== token) return;
        activeRequest = void 0;
        elapsedSeconds = 0;
        panel = reducePanel(panel, { type: "draftSettled" });
        emit3();
      },
      onCancel: () => {
      }
    });
  }
  function syncTargetFailure(err, ws) {
    if (err instanceof ApiError) {
      if (err.code === "target-stale") {
        targetProbe = { kind: "stale" };
        if (chatPreview.kind === "ready") chatPreview = { kind: "closed" };
        return clearDraftTarget(ws);
      }
      if (err.code === "not-configured") {
        targetProbe = { kind: "not-configured" };
        if (chatPreview.kind === "ready") chatPreview = { kind: "closed" };
        return clearDraftTarget(ws);
      }
      if (err.code === "no-llm" || err.code === "route") {
        targetProbe = { kind: "unavailable", reason: err.code };
        if (chatPreview.kind === "ready") chatPreview = { kind: "closed" };
        return clearDraftTarget(ws);
      }
      if (err.code === "version-incompatible" || err.status === 404) {
        targetProbe = { kind: "incompatible" };
        if (chatPreview.kind === "ready") chatPreview = { kind: "closed" };
        return clearDraftTarget(ws);
      }
    }
    return ws;
  }
  function requestUndo() {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest || !ws.undo || ws.pendingOverwrite || ws.viewingOldDraft) return false;
    const next = requestWorkspaceUndo(ws);
    if (next === ws) return false;
    resetComposerApply();
    if (!persistWorkspace(next)) return false;
    reauthReview = needsBodyReauthorization(next) ? { kind: "pending" } : { kind: "idle" };
    panel = reducePanel(panel, { type: "clearError" });
    emit3();
    return true;
  }
  function confirmUndo() {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest || !ws.undo) return false;
    const next = confirmWorkspaceUndo(ws);
    if (next === ws) return false;
    resetComposerApply();
    if (!persistWorkspace(next)) return false;
    reauthReview = needsBodyReauthorization(next) ? { kind: "pending" } : { kind: "idle" };
    panel = reducePanel(panel, { type: "clearError" });
    emit3();
    return true;
  }
  function cancelUndo() {
    const ws = panel.draftWorkspace;
    if (!ws || !ws.pendingUndoConfirm) return false;
    const next = cancelWorkspaceUndo(ws);
    if (next === ws) return false;
    if (!persistWorkspace(next)) return false;
    emit3();
    return true;
  }
  function abandonRevise2() {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest || !ws.pendingRevision && !ws.reviseGroup) return false;
    const next = abandonRevise(ws);
    if (next === ws) return false;
    resetComposerApply();
    if (!persistWorkspace(next)) return false;
    panel = reducePanel(panel, { type: "clearError" });
    emit3();
    return true;
  }
  async function runDraftCheck() {
    const ws = panel.draftWorkspace;
    if (!ws || !currentInstanceId || !isVisible() || activeRequest || ws.pendingOverwrite || ws.pendingUndoConfirm || ws.viewingOldDraft) {
      return false;
    }
    if (targetProbe.kind !== "ready" || !ws.auth.target) return false;
    const prep = projectDraftCheckPayload(ws);
    if (!prep.ok) {
      if (prep.code === "reauth-required") {
        reauthReview = { kind: "pending", pendingAction: { kind: "check" } };
      }
      panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey(prep.code) });
      emit3();
      return false;
    }
    const snapshot2 = { generationId: ws.result.generationId, body: ws.body, authVersion: ws.auth.version };
    const token = {
      kind: "check",
      instanceId: currentInstanceId,
      chatId: ws.scope.chatId,
      entryGeneration: ws.scope.entryGeneration,
      sessionId: ws.sessionId,
      seq: ++requestSeq
    };
    activeRequest = token;
    elapsedSeconds = 0;
    let ok = false;
    await requests.start({
      onStart: () => {
        resetComposerApply();
        panel = reducePanel(panel, { type: "requestStart", mode: "check", source: "draft", snapshot: snapshot2.body, keepVars: false });
        emit3();
      },
      request: (signal) => (deps.draftCheck ?? api.draftCheck)(prep.request, signal),
      onSuccess: (report) => {
        if (!isRequestAlive(token)) return;
        const latest = panel.draftWorkspace;
        if (latest.result?.generationId !== snapshot2.generationId || latest.body !== snapshot2.body || latest.auth.version !== snapshot2.authVersion) {
          panel = reducePanel(panel, { type: "backToDraft" });
          emit3();
          return;
        }
        const next = recordDraftCheck(latest, snapshot2, report);
        if (!persistWorkspace(next, { syncPanel: false })) return;
        ok = true;
        panel = reducePanel(panel, { type: "draftWorkspaceChecked", workspace: next });
        emit3();
      },
      onError: (err) => {
        if (!isRequestAlive(token)) return;
        const latest = panel.draftWorkspace;
        const synced = syncTargetFailure(err, latest);
        if (synced !== latest) persistWorkspace(synced);
        panel = reducePanel(panel, { type: "requestFail", errorKey: draftErrorKey(err) });
        emit3();
      },
      onFinish: () => {
        if (activeRequest !== token) return;
        activeRequest = void 0;
        elapsedSeconds = 0;
        emit3();
      },
      onCancel: () => {
      }
    });
    return ok;
  }
  async function runDraftRefine() {
    const ws = panel.draftWorkspace;
    if (!ws || !currentInstanceId || !isVisible() || activeRequest || ws.pendingOverwrite || ws.pendingUndoConfirm || ws.viewingOldDraft) {
      return false;
    }
    if (targetProbe.kind !== "ready" || !ws.auth.target) return false;
    const prep = projectDraftRefinePayload(ws);
    if (!prep.ok) {
      if (prep.code === "reauth-required") {
        reauthReview = { kind: "pending", pendingAction: { kind: "refine" } };
      }
      panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey(prep.code) });
      emit3();
      return false;
    }
    const original = ws.body;
    const authVersion = ws.auth.version;
    const token = {
      kind: "refine",
      instanceId: currentInstanceId,
      chatId: ws.scope.chatId,
      entryGeneration: ws.scope.entryGeneration,
      sessionId: ws.sessionId,
      seq: ++requestSeq
    };
    activeRequest = token;
    elapsedSeconds = 0;
    let ok = false;
    await requests.start({
      onStart: () => {
        resetComposerApply();
        panel = reducePanel(panel, { type: "requestStart", mode: "template", source: "draft", snapshot: original, keepVars: false });
        emit3();
      },
      request: (signal) => (deps.draftRefine ?? api.draftRefine)(prep.request, signal),
      onSuccess: (result) => {
        if (!isRequestAlive(token)) return;
        const latest = panel.draftWorkspace;
        if (latest.auth.version !== authVersion) {
          panel = reducePanel(panel, { type: "backToDraft" });
          emit3();
          return;
        }
        ok = true;
        panel = reducePanel(panel, { type: "templateCreated", session: createTemplateRefinement(original, result) });
        emit3();
      },
      onError: (err) => {
        if (!isRequestAlive(token)) return;
        const latest = panel.draftWorkspace;
        const synced = syncTargetFailure(err, latest);
        if (synced !== latest) persistWorkspace(synced);
        panel = reducePanel(panel, { type: "requestFail", errorKey: draftErrorKey(err) });
        emit3();
      },
      onFinish: () => {
        if (activeRequest !== token) return;
        activeRequest = void 0;
        elapsedSeconds = 0;
        emit3();
      },
      onCancel: () => {
      }
    });
    return ok;
  }
  async function retryRoundTripFailure() {
    const view = selectPanelView(panel);
    const retry = view.failureRetry;
    if (!retry || retry.source !== "draft" || activeRequest) return false;
    return retry.operation === "check" ? runDraftCheck() : runDraftRefine();
  }
  function openExistingReport() {
    const ws = panel.draftWorkspace;
    if (!ws?.checked || activeRequest || panel.panel.phase === "saving") return false;
    resetComposerApply();
    panel = reducePanel(panel, { type: "draftReport" });
    emit3();
    return true;
  }
  function useCheckSuggestion(finding) {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest || panel.panel.phase === "saving") return false;
    if (!canApplyWorkspaceCheckSuggestion(ws, finding)) return false;
    const next = applyWorkspaceCheckSuggestion(ws, finding);
    if (next === ws || !persistWorkspace(next)) return false;
    resetComposerApply();
    panel = reducePanel(panel, { type: "backToDraft" });
    emit3();
    return true;
  }
  function editTemplate(edit) {
    if (!panel.template || panel.panel.phase === "saving") return;
    resetComposerApply();
    panel = reducePanel(panel, { type: "templateEdited", edit });
    emit3();
  }
  function setFillTarget(value) {
    if (panel.panel.phase === "saving") return;
    panel = reducePanel(panel, { type: "fillTarget", value });
    emit3();
  }
  function backToDraft() {
    if (activeRequest || panel.panel.phase === "saving") return;
    resetComposerApply();
    panel = reducePanel(panel, { type: "backToDraft" });
    emit3();
  }
  function buildSaveDeps(instanceId, sessionId) {
    const base = deps.saveTemplateDeps ?? {
      create: createFromCapture,
      update: api.updatePrompt,
      seed: seedRefinedDirection,
      notify: notifyDataChanged
    };
    const isCallerAlive = deps.saveTemplateDeps?.isAlive;
    return {
      ...base,
      isAlive: () => (isCallerAlive?.() ?? true) && currentInstanceId === instanceId && isVisible() && panel.panel.phase === "saving" && panel.draftWorkspace?.sessionId === sessionId
    };
  }
  async function saveDraftTemplate() {
    const ws = panel.draftWorkspace;
    const templateSession = panel.template;
    if (!ws || !currentInstanceId || !templateSession || activeRequest) return;
    const finalTemplate = deriveTemplateRefinement(templateSession);
    if (!finalTemplate.canUse) return;
    const instanceId = currentInstanceId;
    const sessionId = ws.sessionId;
    const saveDeps = buildSaveDeps(instanceId, sessionId);
    await requests.runSave(async () => {
      panel = reducePanel(panel, { type: "saveStart" });
      emit3();
      const result = await saveTemplate({
        original: templateSession.original,
        metadata: templateSession.metadata,
        body: finalTemplate.body,
        variables: finalTemplate.variables
      }, saveDeps);
      if (!result || currentInstanceId !== instanceId || panel.draftWorkspace?.sessionId !== sessionId || panel.panel.phase !== "saving") return;
      panel = reducePanel(panel, { type: "saveSettled", result: result.kind === "cancelled" ? void 0 : result });
      emit3();
    });
  }
  async function retryDraftTemplateWriteBack() {
    const ws = panel.draftWorkspace;
    if (!ws || !currentInstanceId || panel.save?.kind !== "writeBackFailed" || activeRequest) return;
    const instanceId = currentInstanceId;
    const sessionId = ws.sessionId;
    const pending = panel.save.pending;
    const saveDeps = buildSaveDeps(instanceId, sessionId);
    await requests.runSave(async () => {
      panel = reducePanel(panel, { type: "saveStart" });
      emit3();
      const result = await retryTemplateWriteBack(pending, saveDeps);
      if (!result || currentInstanceId !== instanceId || panel.draftWorkspace?.sessionId !== sessionId || panel.panel.phase !== "saving") return;
      panel = reducePanel(panel, { type: "saveSettled", result });
      emit3();
    });
  }
  function isWriteTokenAlive(token) {
    return currentInstanceId === token.instanceId && boundChatId === token.chatId && boundEntryGeneration === token.entryGeneration && panel.draftWorkspace?.sessionId === token.sessionId && writeSeq === token.writeSeq;
  }
  function captureChatPreview() {
    const ws = panel.draftWorkspace;
    if (!ws || !currentInstanceId || !isVisible()) return { kind: "closed" };
    let live = chatReader.readFor(currentInstanceId, ws.scope.chatId);
    if (live.kind === "unavailable" && ws.scope.instanceId === currentInstanceId && ws.scope.chatId === boundChatId) {
      chatReader.bind(currentInstanceId, ws.scope.chatId);
      live = chatReader.readFor(currentInstanceId, ws.scope.chatId);
    }
    if (live.kind === "unavailable") {
      chatPreview = { kind: "unavailable", reason: live.reason };
      emit3();
      return chatPreview;
    }
    if (live.kind === "empty") {
      chatPreview = { kind: "empty", meta: live.meta };
      emit3();
      return chatPreview;
    }
    chatSnapshotSeq += 1;
    const snapshotId = `chat-snap-${chatSnapshotSeq}`;
    const items = live.messages.map((msg) => ({
      ...msg,
      fragmentId: `chat-${++chatFragmentSeq}`
    }));
    const selectedIds = items.filter((item) => !item.exceedsLimit).map((item) => item.fragmentId);
    chatPreview = {
      kind: "ready",
      snapshotId,
      scope: { ...ws.scope },
      ...ws.auth.target ? { target: { ...ws.auth.target } } : {},
      authVersion: ws.auth.version,
      items,
      selectedIds,
      meta: live.meta,
      hasNewerMessages: false
    };
    emit3();
    return chatPreview;
  }
  function openChatPreview() {
    return captureChatPreview();
  }
  function refreshChatPreview() {
    return captureChatPreview();
  }
  function toggleChatPreviewItem(fragmentId) {
    if (chatPreview.kind !== "ready") return false;
    const prevSelected = chatPreview.selectedIds;
    const item = chatPreview.items.find((entry) => entry.fragmentId === fragmentId);
    if (!item || item.exceedsLimit) return false;
    const exists = prevSelected.includes(fragmentId);
    const nextSelected = exists ? prevSelected.filter((id) => id !== fragmentId) : chatPreview.items.map((entry) => entry.fragmentId).filter((id) => id === fragmentId || prevSelected.includes(id));
    chatPreview = { ...chatPreview, selectedIds: nextSelected };
    emit3();
    return true;
  }
  function setChatPreviewSelection(selectedIds) {
    if (chatPreview.kind !== "ready") return false;
    const allow = new Set(selectedIds);
    const nextSelected = chatPreview.items.filter((entry) => !entry.exceedsLimit && allow.has(entry.fragmentId)).map((entry) => entry.fragmentId);
    chatPreview = { ...chatPreview, selectedIds: nextSelected };
    emit3();
    return true;
  }
  function cancelChatPreview() {
    if (chatPreview.kind === "closed") return;
    chatPreview = { kind: "closed" };
    emit3();
  }
  function sameTarget(a, b) {
    return !!a && !!b && a.provider === b.provider && a.model === b.model && a.bindingVersion === b.bindingVersion;
  }
  function settleRevokedSession(revoked) {
    const prevKind = activeRequest?.kind;
    const hadActive = activeRequest !== void 0;
    activeRequest = void 0;
    elapsedSeconds = 0;
    snapshotCache = void 0;
    const persisted = persistWorkspace(revoked.session);
    if (hadActive || revoked.shouldAbortInFlight) {
      requests.invalidate();
      if (prevKind === "check" || prevKind === "refine") {
        panel = { ...reducePanel(panel, { type: "requestCancel" }), request: null };
      } else {
        panel = reducePanel(panel, { type: "draftSettled" });
      }
    }
    return persisted;
  }
  function confirmChatPreview() {
    const ws = panel.draftWorkspace;
    if (!ws || !currentInstanceId || !isVisible() || chatPreview.kind !== "ready") {
      return { ok: false, code: "invalid-input" };
    }
    if (targetProbe.kind !== "ready" || !ws.auth.target) {
      panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey("not-configured") });
      emit3();
      return { ok: false, code: "not-configured" };
    }
    if (chatPreview.scope.instanceId !== ws.scope.instanceId || chatPreview.scope.chatId !== ws.scope.chatId || chatPreview.scope.entryGeneration !== ws.scope.entryGeneration || chatPreview.authVersion !== ws.auth.version || !sameTarget(chatPreview.target, ws.auth.target)) {
      chatPreview = { kind: "closed" };
      panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey("target-stale") });
      emit3();
      return { ok: false, code: "target-stale" };
    }
    const chosen = new Set(chatPreview.selectedIds);
    const selected = chatPreview.items.filter((item) => chosen.has(item.fragmentId));
    if (selected.length === 0) {
      panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey("invalid-input") });
      emit3();
      return { ok: false, code: "invalid-input" };
    }
    if (selected.some((item) => item.exceedsLimit)) {
      panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey("input-limit") });
      emit3();
      return { ok: false, code: "input-limit" };
    }
    const hadOldFragments = ws.auth.chatFragments.length > 0;
    const revoked = hadOldFragments ? revokeDraftAuthorization(ws, { revokeAllChat: true }) : void 0;
    const baseWs = revoked ? revoked.session : ws;
    const authRes = authorizeChatFragments(baseWs, {
      scope: baseWs.scope,
      snapshotId: chatPreview.snapshotId,
      target: baseWs.auth.target,
      fragments: selected.map((item) => ({ id: item.fragmentId, role: item.role, text: item.text }))
    });
    if (!authRes.ok) {
      panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey(authRes.code) });
      emit3();
      return authRes;
    }
    const nextStore = putWorkspace(store, authRes.session);
    if (!nextStore.ok) {
      panel = reducePanel(panel, { type: "error", errorKey: "ai.draft.pageBudgetExceeded" });
      emit3();
      return { ok: false, code: "input-limit" };
    }
    if (revoked) {
      settleRevokedSession(revoked);
    }
    store = nextStore.store;
    panel = reducePanel(panel, { type: "draftWorkspaceSync", workspace: authRes.session });
    chatPreview = { kind: "closed" };
    chatRevokedNotice = false;
    reauthReview = needsBodyReauthorization(authRes.session) ? { kind: "pending" } : { kind: "idle" };
    panel = reducePanel(panel, { type: "clearError" });
    emit3();
    return { ok: true };
  }
  function revokeChatReferences(removeSourceIds) {
    const ws = panel.draftWorkspace;
    if (!ws) return false;
    const revoked = revokeDraftAuthorization(
      ws,
      removeSourceIds && removeSourceIds.length > 0 ? { removeSourceIds } : { revokeAllChat: true }
    );
    resetComposerApply();
    settleRevokedSession(revoked);
    chatPreview = { kind: "closed" };
    chatRevokedNotice = true;
    reauthReview = needsBodyReauthorization(revoked.session) ? { kind: "pending" } : { kind: "idle" };
    panel = reducePanel(panel, { type: "clearError" });
    emit3();
    return true;
  }
  function dismissChatRevokedNotice() {
    if (!chatRevokedNotice) return;
    chatRevokedNotice = false;
    emit3();
  }
  function openReauthReview(pendingAction) {
    reauthReview = { kind: "pending", ...pendingAction ? { pendingAction } : {} };
    emit3();
  }
  function cancelBodyReauthorization() {
    if (reauthReview.kind === "idle") return;
    reauthReview = { kind: "idle" };
    emit3();
  }
  async function confirmBodyReauthorization(opts = {}) {
    const ws = panel.draftWorkspace;
    if (!ws || activeRequest || targetProbe.kind !== "ready" || !ws.auth.target || !ws.body.trim()) {
      return false;
    }
    const res = reauthorizeDraftBody(ws, ws.body, ws.auth.target);
    if (!res.ok) {
      panel = reducePanel(panel, { type: "error", errorKey: draftErrorKey(res.code) });
      emit3();
      return false;
    }
    const pending = reauthReview.kind === "pending" ? reauthReview.pendingAction : void 0;
    if (!persistWorkspace(res.session)) return false;
    reauthReview = { kind: "idle" };
    panel = reducePanel(panel, { type: "clearError" });
    emit3();
    if (opts.executePending && pending) {
      if (pending.kind === "turn") return submitTurn(pending.intent);
      if (pending.kind === "check") return runDraftCheck();
      if (pending.kind === "refine") return runDraftRefine();
    }
    return true;
  }
  function clearAppliedSession(token) {
    if (!isWriteTokenAlive(token)) return;
    resetComposerApply();
    resetChatOverlayState();
    cancelProbe();
    cancelActiveRequest({ silent: true });
    clearWarningsForSession(token.sessionId);
    store = abandonWorkspace(store, { instanceId: token.instanceId, chatId: token.chatId });
    const focusCb = returnFocus;
    returnFocus = void 0;
    targetProbe = { kind: "idle" };
    panel = reducePanel(panel, { type: "draftWorkspaceClear" });
    panel = reducePanel(panel, { type: "draftWorkspaceHide" });
    emit3();
    focusCb?.();
  }
  function clearFillTargetForBanner() {
    if (panel.panel.fillTarget !== null) {
      panel = reducePanel(panel, { type: "fillTarget", value: null });
    }
  }
  function runApplySync(input) {
    const ws = panel.draftWorkspace;
    if (!ws || !currentInstanceId || !isVisible() || activeRequest || panel.panel.phase === "saving" || composerApply.kind === "verifying" || ws.viewingOldDraft || ws.pendingOverwrite || ws.pendingUndoConfirm) {
      return { result: { kind: "ignored" } };
    }
    const entry = boundEntry;
    const liveEntryGeneration = boundEntryGeneration || ws.scope.entryGeneration;
    const currentState = entry?.readState();
    const constraints = deriveWorkspaceEffectiveConstraints(ws, input.filledVariables);
    const result = applyDraftToComposer({
      actions: entry?.actions ?? { setDraft: () => {
      } },
      visible: isVisible(),
      chatId: ws.scope.chatId,
      currentChatId: boundChatId,
      entryGeneration: liveEntryGeneration,
      sessionId: ws.sessionId,
      requirementsRevision: ws.requirementsRevision,
      baseline: ws.composerBaselineSnapshot,
      approval: input.approval,
      current: currentState,
      text: input.text,
      constraints,
      ...entry?.readAfter ? { readAfter: entry.readAfter } : {}
    });
    if (result.kind === "confirm") {
      clearFillTargetForBanner();
      composerApply = {
        kind: "confirm",
        source: input.source,
        reasons: result.reasons,
        approval: result.approval,
        ...input.filledVariables?.length ? { filledVariables: input.filledVariables } : {},
        warnings: result.warnings
      };
      emit3();
      return { result };
    }
    if (result.kind === "blocked-constraint") {
      clearFillTargetForBanner();
      composerApply = {
        kind: "blocked-constraint",
        source: input.source,
        violations: result.violations,
        warnings: result.warnings
      };
      emit3();
      return { result };
    }
    if (result.kind === "rejected") {
      clearFillTargetForBanner();
      composerApply = { kind: "rejected", reason: result.reason };
      emit3();
      return { result };
    }
    if (result.kind === "unconfirmed") {
      clearFillTargetForBanner();
      const token = {
        instanceId: currentInstanceId,
        chatId: ws.scope.chatId,
        entryGeneration: liveEntryGeneration,
        sessionId: ws.sessionId,
        writeSeq: ++writeSeq
      };
      if (entry?.verifyWrite) {
        const after = entry.readAfter ? entry.readAfter() : void 0;
        const raw = entry.verifyWrite({ before: result.before, text: input.text, after });
        if (raw && typeof raw.then === "function") {
          composerApply = { kind: "verifying", text: input.text };
          emit3();
          return { result, token, asyncReceipt: raw };
        }
        const syncVerdict = after ? evaluateDraftWriteReadback(result.before, input.text, after, raw) : "unconfirmed";
        if (syncVerdict === "applied") {
          clearAppliedSession(token);
          return { result: { ...result, kind: "applied" } };
        }
        if (syncVerdict === "rejected") {
          composerApply = { kind: "rejected", reason: "write-rejected" };
          emit3();
          return { result: { kind: "rejected", reason: "write-rejected" } };
        }
      }
      composerApply = { kind: "unconfirmed", text: input.text, warnings: result.warnings };
      emit3();
      return { result };
    }
    return { result };
  }
  function settleAsyncWrite(token, base, promise) {
    return promise.then(
      (receipt) => {
        if (!isWriteTokenAlive(token)) return { kind: "ignored" };
        const after = boundEntry?.readAfter ? boundEntry.readAfter() : boundEntry?.readState();
        const verdict = after ? evaluateDraftWriteReadback(base.before, base.text, after, receipt) : "unconfirmed";
        if (verdict === "applied") {
          clearAppliedSession(token);
          return { ...base, kind: "applied" };
        }
        if (verdict === "rejected") {
          composerApply = { kind: "rejected", reason: "write-rejected" };
          emit3();
          return { kind: "rejected", reason: "write-rejected" };
        }
        composerApply = { kind: "unconfirmed", text: base.text, warnings: base.warnings };
        emit3();
        return base;
      },
      () => {
        if (!isWriteTokenAlive(token)) return { kind: "ignored" };
        composerApply = { kind: "unconfirmed", text: base.text, warnings: base.warnings };
        emit3();
        return base;
      }
    );
  }
  function requestApplyToComposer(input) {
    const out = runApplySync(input);
    if (out.asyncReceipt && out.token && out.result.kind === "unconfirmed") {
      void settleAsyncWrite(out.token, out.result, out.asyncReceipt);
    }
    return out.result;
  }
  async function confirmComposerApply() {
    if (composerApply.kind !== "confirm") return { kind: "ignored" };
    const { source, approval, filledVariables } = composerApply;
    const out = runApplySync({ source, text: approval.text, filledVariables, approval });
    if (out.asyncReceipt && out.token && out.result.kind === "unconfirmed") {
      return settleAsyncWrite(out.token, out.result, out.asyncReceipt);
    }
    return out.result;
  }
  function cancelComposerApply() {
    if (composerApply.kind === "idle" || composerApply.kind === "verifying") return;
    resetComposerApply();
    emit3();
  }
  async function copyText(text, target = "result") {
    const ws = panel.draftWorkspace;
    if (!ws || !text.trim()) return;
    const sessionId = ws.sessionId;
    const pending = { target };
    cancelCopyTimer?.();
    cancelCopyTimer = void 0;
    panel = reducePanel(panel, { type: "copy", feedback: pending });
    emit3();
    let label2 = "ai.copied";
    try {
      await deps.writeClipboard(text);
    } catch {
      label2 = "ai.copyFail";
    }
    if (panel.draftWorkspace?.sessionId !== sessionId) return;
    panel = reducePanel(panel, { type: "copySettled", pending, label: label2 });
    const settled = panel.panel.copy;
    emit3();
    if (label2 === "ai.copied" && settled) {
      cancelCopyTimer = setTimer(() => {
        if (panel.panel.copy !== settled) return;
        panel = reducePanel(panel, { type: "copyExpired", pending: settled });
        emit3();
      }, COPIED_MS);
    }
  }
  async function copyBody() {
    const ws = panel.draftWorkspace;
    if (!ws) return;
    const text = ws.viewingOldDraft && ws.result ? ws.result.modelBody : ws.body;
    await copyText(text, "result");
  }
  async function copyCheckSuggestion(finding) {
    await copyText(finding.suggestion, finding);
  }
  async function copyTemplateBody() {
    if (!panel.template) return;
    const finalTemplate = deriveTemplateRefinement(panel.template);
    await copyText(finalTemplate.body, "result");
  }
  async function abandonCurrentWorkspace(opts = {}) {
    const ws = panel.draftWorkspace;
    if (!ws) return false;
    const { instanceId, chatId, entryGeneration } = ws.scope;
    const sessionId = ws.sessionId;
    if (opts.confirm !== false) {
      const approved = await deps.confirm({
        title: "ai.draft.abandonTitle",
        message: "ai.draft.abandonMessage",
        detail: [],
        confirmLabel: "ai.draft.abandonConfirm",
        cancelLabel: "manager.confirm.cancel"
      });
      if (!approved) return false;
      if (panel.draftWorkspace?.sessionId !== sessionId || currentInstanceId !== instanceId || boundEntryGeneration !== entryGeneration) {
        return false;
      }
    }
    cancelProbe();
    cancelActiveRequest({ silent: true });
    resetComposerApply();
    resetChatOverlayState();
    clearWarningsForSession(sessionId);
    store = abandonWorkspace(store, { instanceId, chatId });
    const focusCb = returnFocus;
    returnFocus = void 0;
    targetProbe = { kind: "idle" };
    panel = reducePanel(panel, { type: "draftWorkspaceClear" });
    panel = reducePanel(panel, { type: "draftWorkspaceHide" });
    emit3();
    focusCb?.();
    return true;
  }
  function tickElapsed() {
    const next = requests.elapsedSeconds();
    if (next === void 0 || next === elapsedSeconds) return;
    elapsedSeconds = next;
    emit3();
  }
  function dispose() {
    cancelCopyTimer?.();
    cancelCopyTimer = void 0;
    cancelProbe();
    cancelActiveRequest();
    offChatReader();
    chatReader.dispose();
    offManager();
  }
  return {
    subscribe: subscribe2,
    getSnapshot: getSnapshot2,
    getChatWorkspace,
    activateInstance,
    disposeInstance,
    bindEntry,
    unbindEntry,
    startNewWorkspace,
    resumeWorkspace,
    hideWorkspace,
    editWorkspace,
    probeTarget,
    submitTurn,
    retryLastTurn,
    confirmOverwrite,
    cancelOverwrite,
    abandonExplore: abandonExplore2,
    viewOldDraft: viewOldDraft2,
    exitOldDraft: exitOldDraft2,
    adoptOldDraft: adoptOldDraft2,
    requestUndo,
    confirmUndo,
    cancelUndo,
    abandonRevise: abandonRevise2,
    runDraftCheck,
    runDraftRefine,
    retryRoundTripFailure,
    openExistingReport,
    useCheckSuggestion,
    editTemplate,
    setFillTarget,
    backToDraft,
    saveDraftTemplate,
    retryDraftTemplateWriteBack,
    requestApplyToComposer,
    confirmComposerApply,
    cancelComposerApply,
    openChatPreview,
    refreshChatPreview,
    toggleChatPreviewItem,
    setChatPreviewSelection,
    cancelChatPreview,
    confirmChatPreview,
    revokeChatReferences,
    dismissChatRevokedNotice,
    openReauthReview,
    cancelBodyReauthorization,
    confirmBodyReauthorization,
    searchSources,
    cancelActiveRequest,
    copyBody,
    copyCheckSuggestion,
    copyTemplateBody,
    abandonCurrentWorkspace,
    tickElapsed,
    dispose
  };
}
var draftWorkspaceHost = createDraftWorkspaceHost({
  getDraftTarget: (signal) => api.getDraftTarget(signal),
  draftTurn: (payload, signal) => api.draftTurn(payload, signal),
  draftCheck: (payload, signal) => api.draftCheck(payload, signal),
  draftRefine: (payload, signal) => api.draftRefine(payload, signal),
  searchDraft: (query, signal) => api.searchDraft(query, signal),
  confirm: requestConfirm,
  writeClipboard: (text) => navigator.clipboard.writeText(text),
  closeManager,
  subscribeManagerOpen: (listener) => {
    let lastManagerOpen = getSnapshot().open;
    return subscribe(() => {
      const open = getSnapshot().open;
      if (open !== lastManagerOpen) {
        lastManagerOpen = open;
        listener(open);
      }
    });
  },
  isManagerOpen: () => getSnapshot().open
});
var entryGenerationSeq = 0;
var allocateDraftEntryGeneration = () => {
  entryGenerationSeq += 1;
  return entryGenerationSeq;
};
var activateDraftInstance = () => draftWorkspaceHost.activateInstance();
var disposeDraftInstance = (instanceId) => draftWorkspaceHost.disposeInstance(instanceId);
var bindDraftEntry = (chatId, entryGeneration, entry) => draftWorkspaceHost.bindEntry(chatId, entryGeneration, entry);
var unbindDraftEntry = (chatId, entryGeneration) => draftWorkspaceHost.unbindEntry(chatId, entryGeneration);
var startNewDraftWorkspace = draftWorkspaceHost.startNewWorkspace;
var resumeDraftWorkspace = draftWorkspaceHost.resumeWorkspace;
var hideDraftWorkspace = draftWorkspaceHost.hideWorkspace;
function useDraftWorkspaceHost() {
  const { useState: useState17, useEffect: useEffect16 } = hooks();
  const [snapshot2, setSnapshot] = useState17(() => draftWorkspaceHost.getSnapshot());
  useEffect16(() => draftWorkspaceHost.subscribe(() => setSnapshot(draftWorkspaceHost.getSnapshot())), []);
  return snapshot2;
}
function useChatDraftWorkspace(chatId) {
  const { useState: useState17, useEffect: useEffect16 } = hooks();
  const [ws, setWs] = useState17(() => draftWorkspaceHost.getChatWorkspace(chatId));
  useEffect16(() => {
    setWs(draftWorkspaceHost.getChatWorkspace(chatId));
    return draftWorkspaceHost.subscribe(() => setWs(draftWorkspaceHost.getChatWorkspace(chatId)));
  }, [chatId]);
  return ws;
}

// src/client/utils/icon-only.ts
function showsLabel(iconOnly) {
  return iconOnly === false;
}

// src/client/components/TemplateVariablesDialog.tsx
var React = __toESM(require("react"), 1);

// src/client/utils/i18n.ts
var NS = "prompt-enhancer";
var zh = {
  "button.title": "\u8BCD\u5E93",
  "button.tip": "\u6253\u5F00\u63D0\u793A\u8BCD\u5E93",
  "list.title": "\u5E38\u7528\u63D0\u793A\u8BCD",
  "list.empty": "\u8FD8\u6CA1\u6709\u63D0\u793A\u8BCD",
  "list.loading": "\u52A0\u8F7D\u4E2D\u2026",
  "list.filter": "\u7B5B\u9009\u63D0\u793A\u8BCD",
  "list.filterPlaceholder": "\u7B5B\u9009\u6807\u9898 / \u6807\u7B7E / \u6B63\u6587",
  "list.overflow": " \u6761\u672A\u663E\u793A \xB7 \u53BB\u7BA1\u7406\u9762\u677F\u641C\u7D22",
  "action.insert": "\u63D2\u5165",
  "action.overwrite": "\u8986\u76D6",
  "action.send": "\u63D2\u5165\u5E76\u53D1\u9001",
  "hash.title": "\u9009\u62E9\u63D0\u793A\u8BCD",
  "hash.empty": "\u6CA1\u6709\u5339\u914D\u7684\u63D0\u793A\u8BCD",
  // 上下文推荐条（P8 T3 / 验收 11）：行首标签，同时用作 role="group" 的无障碍名。
  "recommend.title": "\u63A8\u8350",
  "vars.title": "\u586B\u5145\u6A21\u677F\u53D8\u91CF",
  "vars.settings": "\u6A21\u677F\u53D8\u91CF\u914D\u7F6E",
  "vars.description": "\u586B\u5199\u8BF4\u660E",
  "vars.defaultValue": "\u9ED8\u8BA4\u503C",
  "ai.lightPolish": "\u8F7B\u5EA6\u6DA6\u8272",
  "ai.check": "\u68C0\u67E5\u63D0\u793A\u8BCD",
  "ai.checking": "\u6B63\u5728\u68C0\u67E5\u63D0\u793A\u8BCD\u2026",
  "ai.checkClear": "AI \u672A\u5728\u672C\u6B21\u68C0\u67E5\u7684\u6B63\u6587\u4E2D\u53D1\u73B0\u660E\u663E\u95EE\u9898\u3002\u6B64\u68C0\u67E5\u672A\u8FD0\u884C\u63D0\u793A\u8BCD\u3002",
  "ai.checkReport": "\u68C0\u67E5\u62A5\u544A",
  "ai.checkSuggestion": "\u5EFA\u8BAE",
  "ai.checkCopySuggestion": "\u590D\u5236\u5EFA\u8BAE",
  "ai.checkInclude": "\u91C7\u7EB3\u5EFA\u8BAE",
  "ai.checkGenerate": "\u751F\u6210\u4F18\u5316\u7A3F",
  "ai.checkGenerating": "\u6B63\u5728\u6309\u9009\u4E2D\u7684\u5EFA\u8BAE\u751F\u6210\u4F18\u5316\u7A3F\u2026",
  "ai.checkRevised": "\u4F18\u5316\u7A3F",
  "ai.checkSource": "\u68C0\u67E5\u65F6\u7684\u539F\u6587\uFF08\u53EA\u8BFB\uFF09",
  "ai.checkPending": "\u5F85\u4F60\u786E\u8BA4 \xB7 \u4EE5\u4E0B\u5185\u5BB9\u5C1A\u672A\u6539\u52A8",
  "ai.checkReplaceWarning": "\u68C0\u67E5\u540E\u8F93\u5165\u6846\u5DF2\u53D8\u5316\u3002\u8BF7\u6838\u5BF9\u5C06\u88AB\u66FF\u6362\u7684\u5185\u5BB9\u3002",
  "ai.checkReviewAgain": "\u8F93\u5165\u6846\u5185\u5BB9\u518D\u6B21\u53D8\u5316\u3002\u8BF7\u5148\u67E5\u770B\u6700\u65B0\u5185\u5BB9\u3002",
  "ai.checkStale": "\u8F93\u5165\u6846\u5185\u5BB9\u5DF2\u53D8\u5316\u3002\u4E0B\u65B9\u7ED3\u679C\u9488\u5BF9\u68C0\u67E5\u65F6\u7684\u8349\u7A3F\u3002",
  "ai.checkAgain": "\u68C0\u67E5\u5F53\u524D\u8349\u7A3F",
  "ai.backToActions": "\u8FD4\u56DE AI \u64CD\u4F5C",
  "ai.draft.title": "\u4ECE\u60F3\u6CD5\u8D77\u8349",
  "ai.draft.ideaHint": "\u5199\u4E0B\u4F60\u60F3\u505A\u4EC0\u4E48\u3001\u5E0C\u671B\u62FF\u5230\u4EC0\u4E48\u3001\u6709\u54EA\u4E9B\u9650\u5236\u3002",
  "ai.draft.examples": "\u67E5\u770B\u793A\u4F8B",
  "ai.draft.hideExamples": "\u6536\u8D77\u793A\u4F8B",
  "ai.draft.useExample": "\u586B\u5165\u793A\u4F8B",
  "ai.draft.example.writing": "\u5199\u4F5C\u4E0E\u6574\u7406",
  "ai.draft.example.writing.idea": "\u628A\u6211\u63D0\u4F9B\u7684\u4F1A\u8BAE\u8BB0\u5F55\u6574\u7406\u6210\u9879\u76EE\u5468\u62A5\uFF0C\u5206\u4E3A\u8FDB\u5C55\u3001\u98CE\u9669\u548C\u4E0B\u4E00\u6B65\u3002\u6CA1\u5199\u660E\u8D1F\u8D23\u4EBA\u5C31\u6807\u5F85\u786E\u8BA4\u3002",
  "ai.draft.example.writing.tip": "\u5199\u6E05\u4EA4\u4ED8\u7269\u548C\u9A8C\u6536\u6807\u51C6\u5373\u53EF\u3002\u4F1A\u8BAE\u8BB0\u5F55\u53EF\u4EE5\u5728\u6267\u884C\u65F6\u518D\u63D0\u4F9B\u3002",
  "ai.draft.example.debugging": "\u6392\u67E5\u9879\u76EE\u95EE\u9898",
  "ai.draft.example.debugging.idea": "\u627E\u51FA\u6784\u5EFA\u53D8\u6162\u6700\u53EF\u80FD\u7684\u539F\u56E0\uFF0C\u5217\u51FA\u8BC1\u636E\u548C\u9A8C\u8BC1\u529E\u6CD5\u3002\u5148\u8BCA\u65AD\uFF0C\u4E0D\u6539\u4EE3\u7801\u3002",
  "ai.draft.example.debugging.tip": "\u4EA4\u7ED9\u7F16\u7A0B\u4EE3\u7406\u65F6\uFF0C\u53EF\u8865\u5145\u5B83\u80FD\u8BFB\u54EA\u4E9B\u6587\u4EF6\u3001\u80FD\u5426\u8FD0\u884C\u547D\u4EE4\u3002",
  "ai.draft.example.research": "\u67E5\u8D44\u6599\u4E0E\u6BD4\u8F83",
  "ai.draft.example.research.idea": "\u6BD4\u8F83\u8FD9\u4E2A\u5E93\u7684\u4E24\u4E2A\u7248\u672C\u3002\u6309\u517C\u5BB9\u6027\u548C\u8FC1\u79FB\u6210\u672C\u7ED9\u51FA\u5EFA\u8BAE\uFF0C\u5E76\u5F15\u7528\u5B98\u65B9\u53D1\u5E03\u8BF4\u660E\u3002",
  "ai.draft.example.research.tip": "\u5199\u660E\u5177\u4F53\u7248\u672C\u3002\u5DF2\u6709\u53EF\u4FE1\u51FA\u5904\u5C31\u8D34\u94FE\u63A5\u548C\u6458\u5F55\uFF1B\u6CA1\u6709\u4E5F\u53EF\u4EE5\u5148\u8BA9\u63D0\u793A\u8BCD\u8BF4\u660E\u5982\u4F55\u6838\u5B9E\u3002",
  "ai.draft.reuseTip": "\u60F3\u91CD\u590D\u4F7F\u7528\uFF1F\u5728\u60F3\u6CD5\u91CC\u8BF4\u660E\u54EA\u4E9B\u8F93\u5165\u6BCF\u6B21\u4F1A\u53D8\u3002\u51FA\u7A3F\u540E\u53EF\u9009\u62E9\u300C{action}\u300D\u3002",
  "ai.draft.executorField": "\u8FD0\u884C\u63D0\u793A\u8BCD\u7684 AI \u80FD\u505A\u4EC0\u4E48\uFF08\u53EF\u9009\uFF09",
  "ai.draft.executorExample": "\u4F8B\u5982\uFF1A\u5728 IDE \u91CC\u80FD\u8BFB\u4EE3\u7801\uFF0C\u4F46\u4E0D\u80FD\u6539\u6587\u4EF6\uFF1B\u6216\u666E\u901A\u804A\u5929\u7A97\u53E3\uFF0C\u6CA1\u6709\u8054\u7F51\u548C\u6587\u4EF6\u6743\u9650\u3002",
  "ai.draft.executorHelp": "\u544A\u8BC9\u8D77\u8349\u5668\uFF1A\u4F60\u6253\u7B97\u628A\u6700\u7EC8\u63D0\u793A\u8BCD\u53D1\u7ED9\u54EA\u79CD AI\u3002\u5199\u660E\u540E\uFF0C\u751F\u6210\u7684\u63D0\u793A\u8BCD\u4F1A\u81EA\u52A8\u5339\u914D\u5B83\u7684\u80FD\u529B\uFF08\u5982\u53EA\u8BFB\u5206\u6790\u3001\u4E0D\u865A\u6784\u8054\u7F51\u6B65\u9AA4\uFF09\uFF1B\u7559\u7A7A\u5219\u6309\u666E\u901A\u804A\u5929 AI \u8D77\u8349\u3002\u8FD9\u91CC\u53EA\u5F71\u54CD\u63D0\u793A\u8BCD\u5199\u6CD5\uFF0C\u4E0D\u4F1A\u5207\u6362\u6A21\u578B\u6216\u6388\u4E88\u6743\u9650\u3002",
  "ai.draft.answer": "\u9009\u62E9\u4E00\u4E2A\u9009\u9879\uFF0C\u6216\u5199\u4E0B\u81EA\u5DF1\u7684\u56DE\u7B54",
  "ai.draft.generateDirect": "\u76F4\u63A5\u751F\u6210",
  "ai.draft.generateSmart": "\u667A\u80FD\u8D77\u8349",
  "ai.draft.generating": "\u6B63\u5728\u8D77\u8349\u63D0\u793A\u8BCD\u2026",
  "ai.draft.promptHeading": "\u4F60\u5E0C\u671B AI \u5E2E\u4F60\u5B8C\u6210\u4EC0\u4E48\uFF1F",
  "ai.draft.resumeLast": "\u7EE7\u7EED\u4E0A\u6B21\u8D77\u8349",
  "ai.draft.startNew": "\u4ECE\u65B0\u60F3\u6CD5\u8D77\u8349",
  "ai.draft.noChatIdentity": "\u5F53\u524D\u804A\u5929\u8EAB\u4EFD\u672A\u5C31\u7EEA\uFF0C\u6682\u4E0D\u80FD\u5F00\u542F\u72EC\u7ACB\u8D77\u8349\u5DE5\u4F5C\u533A\u3002",
  "ai.draft.newConfirmTitle": "\u4ECE\u65B0\u60F3\u6CD5\u8D77\u8349\uFF1F",
  "ai.draft.newConfirmMessage": "\u7EE7\u7EED\u5C06\u653E\u5F03\u5F53\u524D\u804A\u5929\u7684\u672A\u5B8C\u6210\u8D77\u8349\u7A3F\uFF0C\u4E14\u65E0\u6CD5\u6062\u590D\u3002",
  "ai.draft.newConfirmOk": "\u653E\u5F03\u5E76\u65B0\u5EFA",
  "ai.draft.abandon": "\u653E\u5F03\u8D77\u8349",
  "ai.draft.abandonTitle": "\u653E\u5F03\u672C\u6B21\u8D77\u8349\uFF1F",
  "ai.draft.abandonMessage": "\u653E\u5F03\u540E\u5C06\u6E05\u7A7A\u5F53\u524D\u804A\u5929\u7684\u8D77\u8349\u7A3F\uFF0C\u4E0D\u5F71\u54CD\u5176\u4ED6\u804A\u5929\u3002",
  "ai.draft.abandonConfirm": "\u786E\u8BA4\u653E\u5F03",
  "ai.draft.contextToggle": "\u8865\u5145\u4E0A\u4E0B\u6587",
  "ai.draft.contextIntro": "\u4EE5\u4E0B\u5168\u90E8\u4E3A\u53EF\u9009\u9879\uFF0C\u4E0D\u586B\u4E5F\u80FD\u76F4\u63A5\u8D77\u8349\uFF1B\u586B\u5199\u540E\u53EA\u7528\u6765\u8BA9\u751F\u6210\u7684\u63D0\u793A\u8BCD\u66F4\u8D34\u5408\u4F60\u7684\u5B9E\u9645\u573A\u666F\u3002",
  "ai.draft.executorChip": "\u6267\u884C\u73AF\u5883",
  "ai.draft.referencesChip": "\u53C2\u8003\u8D44\u6599",
  "ai.draft.refPurposeLabel": "\u8D44\u6599\u7528\u9014",
  "ai.draft.refPurpose.background": "\u80CC\u666F",
  "ai.draft.refPurpose.fact": "\u4E8B\u5B9E\u4F9D\u636E",
  "ai.draft.refPurpose.style": "\u98CE\u683C\u53C2\u8003",
  "ai.draft.refPurpose.spec": "\u660E\u786E\u89C4\u683C",
  "ai.draft.sourceLead": "\u7EBF\u7D22\uFF0C\u672A\u7ECF\u6838\u5B9E",
  "ai.draft.receiverLabel": "\u63A5\u6536\u65B9",
  "ai.draft.receiverProbing": "\u6B63\u5728\u68C0\u67E5\u76EE\u6807\u2026",
  "ai.draft.receiverSelect": "\u9009\u62E9\u63A5\u6536\u65B9",
  "ai.draft.receiverRecheck": "\u91CD\u65B0\u68C0\u67E5",
  "ai.draft.receiverNotConfigured": "\u672A\u660E\u786E\u9009\u62E9\u63D0\u4F9B\u65B9\u548C\u6A21\u578B",
  "ai.draft.receiverSettingsHint": "\u8BF7\u660E\u786E\u9009\u62E9\u63D0\u4F9B\u65B9\u4E0E\u6A21\u578B\u3002\u66F4\u6539\u540E\u8FD4\u56DE\u672C\u5DE5\u4F5C\u533A\u4F1A\u4FDD\u7559\u5F53\u524D\u7A3F\u4EF6\uFF0C\u4E14\u4E0D\u4F1A\u81EA\u52A8\u53D1\u9001\u3002",
  "ai.draft.stepQuestions": "\u9700\u6C42\u63A2\u7D22",
  "ai.draft.stepCheckpoint": "\u6F84\u6E05\u68C0\u67E5\u70B9",
  "ai.draft.stepStopped": "\u63A2\u7D22\u6682\u505C",
  "ai.draft.roundLabel": "\u7B2C {round} \u8F6E",
  "ai.draft.roundsCompletedLabel": "\u5DF2\u5B8C\u6210 {round} \u8F6E",
  "ai.draft.currentBrief": "\u5F53\u524D\u9700\u6C42",
  "ai.draft.briefUnderstanding": "\u5F53\u524D\u7406\u89E3",
  "ai.draft.briefBasisEdited": "\u751F\u6210\u65F6\u7406\u89E3\uFF08\u6B63\u6587\u5DF2\u624B\u6539\uFF0C\u672A\u81EA\u52A8\u590D\u6838\uFF09",
  "ai.draft.status.pendingAnalysis": "\u5F85\u91CD\u65B0\u5206\u6790",
  "ai.draft.status.diverged": "\u9700\u6C42\u5DF2\u66F4\u65B0\uFF0C\u4E0E\u539F\u7A3F\u5206\u53C9",
  "ai.draft.status.tainted": "\u6458\u8981\u5F85\u91CD\u5EFA",
  "ai.draft.stage.explore": "\u63A2\u7D22\u65B9\u5411",
  "ai.draft.stage.decide": "\u6BD4\u8F83\u51B3\u7B56",
  "ai.draft.stage.plan": "\u5236\u5B9A\u8BA1\u5212",
  "ai.draft.stage.execute": "\u6267\u884C\u4EFB\u52A1",
  "ai.draft.attention": "\u9700\u8981\u4F60\u6CE8\u610F",
  "ai.draft.confirmed": "\u5DF2\u786E\u8BA4\u9700\u6C42",
  "ai.draft.confirmedEmpty": "\u6682\u65E0\u660E\u786E\u786E\u8BA4\u9879\uFF08\u6A21\u578B\u5F52\u7EB3\u4E0D\u4F1A\u5217\u4E3A\u5DF2\u786E\u8BA4\uFF09\u3002",
  "ai.draft.assumptionsAndMissing": "\u5047\u8BBE\u4E0E\u7F3A\u5931\u4FE1\u606F",
  "ai.draft.itemKind.quote": "\u5F15\u7528",
  "ai.draft.itemKind.preference": "\u504F\u597D",
  "ai.draft.itemKind.inference": "\u63A8\u65AD",
  "ai.draft.itemKind.suggestion": "\u5EFA\u8BAE",
  "ai.draft.itemKind.assumption": "\u5047\u8BBE",
  "ai.draft.itemKind.pending": "\u5F85\u51B3",
  "ai.draft.itemKind.rejectionProposal": "\u5EFA\u8BAE\u5426\u51B3",
  "ai.draft.conflictReadonly": "\u53EA\u8BFB\u9650\u5236\u4E0B\u68C0\u6D4B\u5230\u53EF\u80FD\u5199\u5165\u64CD\u4F5C\uFF1A",
  "ai.draft.conflictOffline": "\u79BB\u7EBF\u9650\u5236\u4E0B\u68C0\u6D4B\u5230\u53EF\u80FD\u8054\u7F51/\u540C\u6B65\u64CD\u4F5C\uFF1A",
  "ai.draft.hardRequirementDeleted": "\u5DF2\u786E\u8BA4\u786C\u8981\u6C42\u672A\u51FA\u73B0\u5728\u6B63\u6587\u4E2D\uFF1A",
  "ai.draft.reviewNeeded": "\u5F85\u590D\u6838",
  "ai.draft.continueExplore": "\u7EE7\u7EED\u63A2\u7D22",
  "ai.draft.abandonExplore": "\u653E\u5F03\u672C\u6B21\u63A2\u7D22",
  "ai.draft.exploreNotice": "\u63D0\u4EA4\u56DE\u7B54\u540E\uFF0C\u9700\u6C42\u5145\u5206\u65F6\u5C06\u751F\u6210\u65B0\u7248\u3002\u63A2\u7D22\u672C\u8EAB\u4E0D\u4F1A\u6362\u7A3F\u3002",
  "ai.draft.reviseNotice": "\u6B63\u5728\u8C03\u6574\u5DF2\u6709\u7A3F\u3002\u63D0\u4EA4\u56DE\u7B54\u540E\uFF0C\u9700\u6C42\u5145\u5206\u65F6\u5C06\u751F\u6210\u65B0\u7248\u3002",
  "ai.draft.initialNotice": "\u63D0\u4EA4\u56DE\u7B54\u540E\uFF0C\u9700\u6C42\u5145\u5206\u65F6\u53EF\u80FD\u76F4\u63A5\u51FA\u7A3F\uFF1B\u4E5F\u53EF\u968F\u65F6\u300C\u6309\u5F53\u524D\u7406\u89E3\u751F\u6210\u300D\u3002",
  "ai.draft.checkpointOpenQuestions": "\u4EE5\u4E0B\u672A\u51B3\u4E8B\u9879\u51B3\u5B9A\u4E0B\u4E00\u6B65\u65B9\u5411\uFF08\u4EC5\u5728\u4F60\u70B9\u51FB\u7EE7\u7EED\u540E\u5C55\u5F00\uFF09\uFF1A",
  "ai.draft.viewOldDraft": "\u56DE\u770B\u539F\u7A3F",
  "ai.draft.exitOldDraft": "\u8FD4\u56DE\u5F53\u524D\u6B65\u9AA4",
  "ai.draft.generateFromNewBrief": "\u6309\u65B0\u9700\u6C42\u751F\u6210",
  "ai.draft.adoptOldDraft": "\u6539\u7528\u6B64\u65E7\u7A3F\u7EE7\u7EED\u7F16\u8F91",
  "ai.draft.oldDraftBanner": "\u6B63\u5728\u56DE\u770B\u65E7\u7A3F\uFF08\u53EA\u8BFB\uFF09\u3002\u6B64\u7A3F\u57FA\u4E8E\u65E7\u9700\u6C42\u751F\u6210\uFF0C\u4E0D\u4F1A\u81EA\u52A8\u64A4\u9500\u65B0\u4FEE\u6B63\u3002",
  "ai.draft.oldDraftGoal": "\u65E7\u7A3F\u76EE\u6807",
  "ai.draft.currentGoal": "\u5F53\u524D\u76EE\u6807",
  "ai.draft.history": "\u5386\u53F2\u56DE\u7B54",
  "ai.draft.historyOther": "\u5176\u4ED6\u9700\u6C42\u8BB0\u5F55",
  "ai.draft.historyOriginal": "\u539F\u8BDD",
  "ai.draft.historyStatus.superseded": "\u5DF2\u88AB\u66FF\u4EE3",
  "ai.draft.historyStatus.needsReview": "\u5F85\u590D\u6838",
  "ai.draft.historyStatus.undone": "\u5DF2\u64A4\u9500",
  "ai.draft.historyStatus.revoked": "\u5DF2\u64A4\u56DE\u6388\u6743",
  "ai.draft.editAnswer": "\u4FEE\u6539\u56DE\u7B54",
  "ai.draft.correctBrief": "\u4FEE\u6B63\u9700\u6C42",
  "ai.draft.correctTarget": "\u8981\u4FEE\u6B63\u7684\u5185\u5BB9",
  "ai.draft.correctQuote": "\u5C40\u90E8\u66FF\u6362\u7247\u6BB5\uFF08\u53EF\u9009\uFF0C\u7559\u7A7A\u66FF\u6362\u6574\u9879\uFF09",
  "ai.draft.correctText": "\u4FEE\u6B63\u4E3A",
  "ai.draft.correctImpactTitle": "\u63D0\u4EA4\u540E\u53EF\u80FD\u5F71\u54CD\uFF1A",
  "ai.draft.correctImpactAffected": "\u76F4\u63A5\u5173\u8054\u5F85\u590D\u6838",
  "ai.draft.correctImpactSubsequent": "\u540E\u7EED\u56DE\u7B54\uFF08\u4E0D\u91CD\u7F6E\u8F6E\u6B21\uFF09",
  "ai.draft.correctImpactDiverge": "\u5C06\u4E0E\u5F53\u524D\u65E7\u7A3F\u5206\u53C9\uFF0C\u65E7\u7A3F\u4ECD\u53EF\u56DE\u770B\u3002",
  "ai.draft.correctSubmit": "\u63D0\u4EA4\u4FEE\u6B63",
  "ai.draft.correctCancel": "\u53D6\u6D88\u4FEE\u6B63",
  "ai.draft.overwriteTitle": "\u65B0\u7A3F\u5DF2\u751F\u6210\uFF0C\u662F\u5426\u8986\u76D6\u5F53\u524D\u624B\u6539\u7A3F\uFF1F",
  "ai.draft.overwriteCurrent": "\u5F53\u524D\u624B\u6539\u7A3F",
  "ai.draft.overwriteCandidate": "\u65B0\u751F\u6210\u7A3F",
  "ai.draft.overwriteKeep": "\u4FDD\u7559\u624B\u6539\u7A3F",
  "ai.draft.overwriteConfirm": "\u8986\u76D6\u4E3A\u65B0\u7248",
  "ai.draft.feedbackPlaceholder": "\u544A\u8BC9 AI \u4F60\u5E0C\u671B\u5982\u4F55\u8C03\u6574\u2026",
  "ai.draft.reviseAction": "\u6309\u53CD\u9988\u6539\u5199",
  "ai.draft.moreActions": "\u66F4\u591A",
  "ai.draft.regenerate": "\u91CD\u65B0\u751F\u6210",
  "ai.draft.regenerateOverwriteNote": "\u91CD\u65B0\u751F\u6210\u5C06\u6309\u5F53\u524D\u9700\u6C42\u91CD\u5199\uFF0C\u672A\u7EB3\u5165\u9700\u6C42\u7684\u6587\u5B57\u7F16\u8F91\u53EF\u80FD\u4E22\u5931\uFF1B\u60F3\u4FDD\u7559\u63AA\u8F9E\u8BF7\u6539\u7528\u300C\u6309\u53CD\u9988\u6539\u5199\u300D\u3002",
  "ai.draft.viewReport": "\u67E5\u770B\u5DF2\u6709\u62A5\u544A",
  "ai.draft.abandonRevise": "\u653E\u5F03\u672C\u6B21\u6539\u5199",
  "ai.draft.compareToggle": "\u67E5\u770B\u53D8\u5316",
  "ai.draft.compareBefore": "\u6539\u5199\u524D",
  "ai.draft.compareAfter": "\u5F53\u524D\u7A3F",
  "ai.draft.undoRevision": "\u64A4\u9500\u672C\u6B21\u6539\u5199",
  "ai.draft.undoConfirmTitle": "\u64A4\u9500\u672C\u6B21\u6539\u5199\u5E76\u653E\u5F03\u5F53\u524D\u624B\u6539\uFF1F",
  "ai.draft.undoConfirmMessage": "\u786E\u8BA4\u540E\u5C06\u6062\u590D\u6539\u5199\u524D\u7684\u6B63\u6587\u3001\u4F9D\u636E\u4E0E\u672A\u63D0\u4EA4\u53CD\u9988\uFF1B\u5DF2\u64A4\u56DE\u7684\u6570\u636E\u6388\u6743\u548C\u6536\u7D27\u7684\u9650\u5236\u4E0D\u4F1A\u6062\u590D\u3002",
  "ai.draft.undoConfirmOk": "\u786E\u8BA4\u64A4\u9500",
  "ai.draft.reviewBeforeResubmit": "\u8F93\u5165\u3001\u63A5\u6536\u65B9\u6216\u6388\u6743\u5DF2\u53D8\u5316\uFF0C\u8BF7\u590D\u6838\u540E\u91CD\u65B0\u63D0\u4EA4\u3002",
  "ai.draft.applyBlockedTitle": "\u5F85\u5199\u5185\u5BB9\u4E0E\u5F53\u524D\u6709\u6548\u786C\u9650\u5236\u51B2\u7A81\uFF0C\u672A\u5199\u5165\u8F93\u5165\u6846",
  "ai.draft.applyEditBody": "\u4FEE\u6539\u6B63\u6587",
  "ai.draft.applyReason.draftChanged": "\u8F93\u5165\u6846\u5185\u5BB9\u5DF2\u53D8\u5316",
  "ai.draft.applyReason.revChanged": "\u8F93\u5165\u6846\u4FEE\u8BA2\u53F7\u5DF2\u53D8\u5316\uFF08\u5373\u4F7F\u6587\u5B57\u76F8\u540C\uFF09",
  "ai.draft.applyReason.entryRemounted": "\u8F93\u5165\u533A\u5DF2\u91CD\u65B0\u6302\u8F7D\u6216\u5F52\u5C5E\u53D8\u5316",
  "ai.draft.applyReason.inlineRefsRemoved": "\u6574\u4F53\u8986\u76D6\u4F1A\u79FB\u9664\u5F53\u524D\u8F93\u5165\u6846\u4E2D\u7684\u5185\u8054\u5F15\u7528\u6216\u547D\u4EE4\u6807\u7B7E",
  "ai.draft.applyReason.approvalStale": "\u5F85\u786E\u8BA4\u57FA\u7EBF\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u6838\u5BF9\u6700\u65B0\u5185\u5BB9",
  "ai.draft.applyUnconfirmed": "\u5DF2\u8C03\u7528\u5199\u5165\uFF0C\u4F46\u5BBF\u4E3B\u672A\u63D0\u4F9B\u53EF\u5F52\u56E0\u7684\u6210\u529F\u56DE\u6267\u3002\u8BF7\u6838\u5BF9\u8F93\u5165\u6846\uFF1B\u5DE5\u4F5C\u533A\u5DF2\u4FDD\u7559\uFF0C\u4E0D\u4F1A\u81EA\u52A8\u8986\u76D6\u6216\u53D1\u9001\u3002",
  "ai.draft.applyVerifying": "\u6B63\u5728\u6838\u5BF9\u5199\u5165\u7ED3\u679C\u2026",
  "ai.draft.applyRejected": "\u672A\u80FD\u5B89\u5168\u5199\u5165\u8F93\u5165\u6846\uFF0C\u5DF2\u4FDD\u7559\u8D77\u8349\u7A3F\u3002",
  "ai.draft.applyDismiss": "\u77E5\u9053\u4E86",
  "ai.draft.rule.readonlyWrite": "\u53EA\u8BFB/\u7981\u5199\u9650\u5236\u4E0B\u68C0\u6D4B\u5230\u53EF\u80FD\u5199\u5165\u3001\u4FEE\u6539\u6216\u5220\u9664\u64CD\u4F5C\u3002",
  "ai.draft.rule.offlineNetwork": "\u79BB\u7EBF/\u4EC5\u672C\u5730\u9650\u5236\u4E0B\u68C0\u6D4B\u5230\u53EF\u80FD\u8054\u7F51\u3001\u4E0A\u4F20\u6216\u5916\u53D1\u64CD\u4F5C\u3002",
  "ai.draft.rule.rejectedPath": "\u6B63\u6587\u590D\u6D3B\u4E86\u5DF2\u660E\u786E\u5426\u51B3\u7684\u65B9\u6848\u6216\u8DEF\u5F84\u3002",
  "ai.draft.rule.placeholderMissing": "\u9057\u6F0F\u4E86\u6709\u6548\u8981\u6C42\u4E2D\u5FC5\u987B\u539F\u6837\u4FDD\u7559\u7684 {{\u53D8\u91CF}} \u5360\u4F4D\u7B26\u3002",
  "ai.draft.rule.commandMissing": "\u9057\u6F0F\u4E86\u6709\u6548\u8981\u6C42\u4E2D\u5FC5\u987B\u539F\u6837\u4FDD\u7559\u7684\u547D\u4EE4\u3002",
  "ai.draft.rule.pathMissing": "\u9057\u6F0F\u4E86\u6709\u6548\u8981\u6C42\u4E2D\u5FC5\u987B\u539F\u6837\u4FDD\u7559\u7684\u6587\u4EF6\u8DEF\u5F84\u3002",
  "ai.draft.rule.codeMissing": "\u9057\u6F0F\u4E86\u6709\u6548\u8981\u6C42\u4E2D\u5FC5\u987B\u539F\u6837\u4FDD\u7559\u7684\u4EE3\u7801\u7247\u6BB5\u3002",
  "ai.draft.recommended": "\u63A8\u8350",
  "ai.draft.checkpointMessage": "\u5DF2\u5B8C\u6210 {round} \u8F6E\u6F84\u6E05\uFF0C\u4ECD\u6709\u672A\u51B3\u4E8B\u9879\u3002",
  "ai.draft.checkpointHint": "\u4F60\u53EF\u4EE5\u76F4\u63A5\u6309\u5F53\u524D\u7406\u89E3\u751F\u6210\uFF0C\u6216\u7EE7\u7EED\u56DE\u7B54\u4E0B\u4E00\u7EC4\u95EE\u9898\u3002",
  "ai.draft.stoppedHint": "\u5F53\u524D\u6682\u65E0\u65B0\u7684\u6F84\u6E05\u95EE\u9898\uFF0C\u53EF\u76F4\u63A5\u751F\u6210\u63D0\u793A\u8BCD\u3002",
  "ai.draft.generateNow": "\u6309\u5F53\u524D\u7406\u89E3\u751F\u6210",
  "ai.draft.continueClarify": "\u7EE7\u7EED\u6F84\u6E05",
  "ai.draft.warnings": "\u590D\u6838\u63D0\u793A",
  "ai.draft.warning.hardConstraintParaphrased": "\u786C\u9650\u5236\u53EF\u80FD\u88AB\u6539\u5199\uFF0C\u8BF7\u4EBA\u5DE5\u6838\u5BF9\u539F\u8981\u6C42\u3002",
  "ai.draft.warning.quoteSummaryPolarityMismatch": "\u5F15\u6587\u4E0E\u6458\u8981\u7684\u80AF\u5B9A/\u5426\u5B9A\u6781\u6027\u53EF\u80FD\u4E0D\u4E00\u81F4\uFF0C\u8BF7\u6838\u5BF9\u3002",
  "ai.draft.warning.materialSelfClaimedConfirmation": "\u53C2\u8003\u6750\u6599\u4E2D\u51FA\u73B0\u201C\u5DF2\u786E\u8BA4\u201D\u5B57\u6837\uFF0C\u672A\u4F5C\u4E3A\u7528\u6237\u786E\u8BA4\u5904\u7406\u3002",
  "ai.draft.warning.unverifiedInferenceUpgrade": "\u6A21\u578B\u63A8\u65AD\u672A\u6838\u5B9E\u4E3A\u660E\u786E\u8981\u6C42\uFF0C\u8BF7\u786E\u8BA4\u662F\u5426\u91C7\u7528\u3002",
  "ai.draft.pageBudgetExceeded": "\u5F53\u524D\u9875\u9762\u4FDD\u7559\u7684\u8D77\u8349\u7A3F\u5DF2\u8FBE 20 MiB \u4E0A\u9650\uFF0C\u8BF7\u5148\u653E\u5F03\u4E0D\u9700\u8981\u7684\u8349\u7A3F\u3002",
  "ai.draft.error.notConfigured": "\u8BF7\u5148\u660E\u786E\u9009\u62E9\u63D0\u4F9B\u65B9\u548C\u6A21\u578B\u540E\u518D\u8D77\u8349\u3002",
  "ai.draft.error.targetStale": "\u63A5\u6536\u65B9\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u68C0\u67E5\u5E76\u786E\u8BA4\u540E\u518D\u63D0\u4EA4\u3002",
  "ai.draft.error.versionIncompatible": "\u5BBF\u4E3B\u63A5\u53E3\u7248\u672C\u4E0D\u517C\u5BB9\u6216\u5DF2\u9000\u5F79\uFF0C\u672A\u53D1\u9001\u8D77\u8349\u8BF7\u6C42\u3002",
  "ai.draft.error.inputLimit": "\u8F93\u5165\u8D85\u51FA\u5141\u8BB8\u957F\u5EA6\uFF0C\u8BF7\u7CBE\u7B80\u540E\u518D\u8BD5\u3002",
  "ai.draft.error.invalidInput": "\u8F93\u5165\u683C\u5F0F\u65E0\u6548\uFF0C\u8BF7\u68C0\u67E5\u540E\u518D\u8BD5\u3002",
  "ai.draft.error.quoteNotFound": "\u672A\u5728\u539F\u6587\u4E2D\u627E\u5230\u8BE5\u66FF\u6362\u7247\u6BB5\uFF0C\u8BF7\u68C0\u67E5\u540E\u91CD\u8BD5\u3002",
  "ai.draft.error.hardConflict": "\u8BE5\u65E7\u7A3F\u4E0E\u5F53\u524D\u6709\u6548\u786C\u9650\u5236\u51B2\u7A81\uFF0C\u4E0D\u80FD\u76F4\u63A5\u91C7\u7EB3\u3002",
  "ai.draft.error.reauthRequired": "\u5F53\u524D\u5185\u5BB9\u4F9D\u8D56\u5DF2\u64A4\u56DE\u7684\u6388\u6743\u6750\u6599\uFF0C\u6682\u4E0D\u80FD\u6267\u884C\u6B64\u64CD\u4F5C\u3002",
  "ai.draft.error.busy": "\u5F53\u524D\u6709\u672A\u5B8C\u6210\u7684\u64CD\u4F5C\u6216\u5F85\u786E\u8BA4\u8986\u76D6\uFF0C\u8BF7\u5148\u5904\u7406\u3002",
  "ai.draft.result": "\u63D0\u793A\u8BCD\u8349\u7A3F",
  "ai.draft.understanding": "\u8D77\u8349\u65F6\u7406\u89E3\u7684\u9700\u6C42",
  "ai.draft.useSuggestion": "\u5E26\u5165\u6539\u5199\u53CD\u9988",
  "ai.draft.assumptions": "\u8D77\u8349\u65F6\u91C7\u7528\u7684\u5047\u8BBE",
  "ai.draft.missingInputs": "\u6267\u884C\u524D\u5F85\u8865",
  "ai.draft.toVerify": "\u5F85\u6838\u5B9E",
  "ai.draft.query": "\u8054\u7F51\u641C\u7D22\u80CC\u666F\u7EBF\u7D22\uFF08\u53EF\u9009\uFF09",
  "ai.draft.queryHint": "\u5BF9\u67D0\u4E2A\u672F\u8BED\u3001\u7248\u672C\u6216\u5916\u90E8\u8D44\u6599\u62FF\u4E0D\u51C6\u65F6\uFF0C\u53EF\u5148\u641C\u51E0\u4E2A\u7F51\u9875\u6458\u8981\u4F5C\u4E3A\u8D77\u8349\u65F6\u7684\u53C2\u8003\u7EBF\u7D22\uFF08\u7ED3\u679C\u6807\u300C\u7EBF\u7D22\uFF0C\u672A\u7ECF\u6838\u5B9E\u300D\uFF09\u3002\u641C\u7D22\u53EA\u53D1\u9001\u8FD9\u91CC\u7684\u5173\u952E\u8BCD\uFF0C\u4E0D\u4F1A\u53D1\u9001\u4F60\u7684\u60F3\u6CD5\u6216\u8D44\u6599\u3002",
  "ai.draft.queryPlaceholder": "\u8F93\u5165\u8981\u67E5\u7684\u8BCD\uFF0C\u4F8B\u5982\uFF1AReact 19 \u5347\u7EA7\u53D8\u66F4",
  "ai.draft.search": "\u641C\u7D22",
  "ai.draft.searching": "\u6B63\u5728\u67E5\u627E\u6765\u6E90\u2026",
  "ai.draft.sources": "\u641C\u7D22\u6765\u6E90",
  "ai.draft.references": "\u7C98\u8D34\u53C2\u8003\u8D44\u6599\uFF08\u53EF\u9009\uFF09",
  "ai.draft.referencesHelp": "\u628A\u5E0C\u671B\u63D0\u793A\u8BCD\u53C2\u8003\u7684\u80CC\u666F\u3001\u4E8B\u5B9E\u3001\u98CE\u683C\u6837\u4F8B\u6216\u89C4\u683C\u8981\u6C42\u8D34\u5728\u8FD9\u91CC\uFF0C\u5E76\u9009\u62E9\u7528\u9014\u3002\u8D77\u8349\u65F6\u4F1A\u6309\u7528\u9014\u628A\u5173\u952E\u4FE1\u606F\u878D\u5165\u63D0\u793A\u8BCD\uFF1B\u53EA\u8D34\u94FE\u63A5\u4E0D\u4F1A\u81EA\u52A8\u6253\u5F00\u7F51\u9875\uFF0C\u4E5F\u4E0D\u4F1A\u53D1\u7ED9\u641C\u7D22\u670D\u52A1\u3002",
  "ai.draft.refPlaceholder": "\u8D34\u4E00\u6BB5\u80CC\u666F\u8BF4\u660E\u3001\u6587\u6863\u6458\u5F55\u3001\u8F93\u51FA\u6837\u4F8B\u6216\u89C4\u683C\u8981\u6C42\u2026",
  "ai.draft.refAdd": "\u6DFB\u52A0\u8D44\u6599",
  "ai.draft.refRemove": "\u79FB\u9664",
  "ai.draft.refCount": "\u5DF2\u586B {used} / {limit} \u5B57",
  "ai.draft.chatTitle": "\u5F15\u7528\u672C\u9875\u5DF2\u53D1\u9001\u7684\u804A\u5929\u8BB0\u5F55\uFF08\u53EF\u9009\uFF0C\u9ED8\u8BA4\u5173\u95ED\uFF09",
  "ai.draft.chatChip": "\u5DF2\u5F15\u7528\u5BF9\u8BDD",
  "ai.draft.chatHint": "\u5982\u679C\u672C\u9875\u5DF2\u7ECF\u548C AI \u804A\u8FC7\u51E0\u8F6E\uFF0C\u53EF\u52FE\u9009\u5176\u4E2D\u51E0\u6761\u5DF2\u53D1\u9001\u7684\u5BF9\u8BDD\u4F5C\u4E3A\u8D77\u8349\u80CC\u666F\uFF1B\u4E0D\u52FE\u9009\u5219\u5B8C\u5168\u4E0D\u8BFB\u53D6\uFF0C\u540E\u7EED\u65B0\u6D88\u606F\u4E5F\u4E0D\u4F1A\u81EA\u52A8\u52A0\u5165\u3002\u65B0\u804A\u5929\u65E0\u9700\u4F7F\u7528\u6B64\u9879\u3002",
  "ai.draft.chatPreviewOpen": "\u67E5\u770B\u5E76\u52FE\u9009\u804A\u5929\u8BB0\u5F55",
  "ai.draft.chatChange": "\u4FEE\u6539\u52FE\u9009",
  "ai.draft.chatRefresh": "\u91CD\u65B0\u8BFB\u53D6",
  "ai.draft.chatConfirm": "\u4F7F\u7528\u52FE\u9009\u7684\u6D88\u606F",
  "ai.draft.chatCancel": "\u53D6\u6D88",
  "ai.draft.chatRevoke": "\u79FB\u9664\u5F15\u7528",
  "ai.draft.chatRemoveOne": "\u6392\u9664",
  "ai.draft.chatReferenced": "\u5DF2\u5F15\u7528\u5BF9\u8BDD\uFF08\u975E\u5DF2\u786E\u8BA4\u9700\u6C42\uFF09",
  "ai.draft.chatRole.user": "\u7528\u6237",
  "ai.draft.chatRole.assistant": "\u52A9\u624B",
  "ai.draft.chatEmpty": "\u5F53\u524D\u804A\u5929\u8FD8\u6CA1\u6709\u5DF2\u53D1\u9001\u7684\u5BF9\u8BDD\u8BB0\u5F55\uFF08\u8F93\u5165\u6846\u91CC\u672A\u53D1\u9001\u7684\u6587\u5B57\u4E0D\u7B97\uFF09\u3002\u8981\u8865\u5145\u53C2\u8003\u8D44\u6599\uFF0C\u8BF7\u8D34\u5728\u4E0A\u65B9\u300C\u7C98\u8D34\u53C2\u8003\u8D44\u6599\u300D\u91CC\u3002",
  "ai.draft.chatUnavailable.noService": "\u5F53\u524D\u73AF\u5883\u4E0D\u652F\u6301\u8BFB\u53D6\u804A\u5929\u8BB0\u5F55\uFF0C\u53EF\u5728\u4E0A\u65B9\u624B\u52A8\u7C98\u8D34\u8D44\u6599\u3002",
  "ai.draft.chatUnavailable.noSession": "\u5F53\u524D\u804A\u5929\u5C1A\u672A\u5C31\u7EEA\uFF0C\u6682\u4E0D\u80FD\u8BFB\u53D6\u804A\u5929\u8BB0\u5F55\uFF1B\u53EF\u5728\u4E0A\u65B9\u624B\u52A8\u7C98\u8D34\u8D44\u6599\u3002",
  "ai.draft.chatUnavailable.ownershipMismatch": "\u5F53\u524D\u804A\u5929\u5DF2\u5207\u6362\u6216\u672A\u786E\u8BA4\u5F52\u5C5E\uFF0C\u5DF2\u6E05\u7A7A\u65E7\u9884\u89C8\u3002\u8BF7\u91CD\u65B0\u8BFB\u53D6\u6216\u5728\u4E0A\u65B9\u624B\u52A8\u7C98\u8D34\u3002",
  "ai.draft.chatUnavailable.bindingError": "\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6\u672C\u9875\u804A\u5929\u8BB0\u5F55\uFF08\u53EF\u80FD\u65E0\u6743\u9650\u6216\u5C1A\u672A\u52A0\u8F7D\uFF09\u3002\u53EF\u5728\u4E0A\u65B9\u624B\u52A8\u7C98\u8D34\u8D44\u6599\u3002",
  "ai.draft.chatUnavailable.subscribeError": "\u65E0\u6CD5\u76D1\u542C\u672C\u9875\u804A\u5929\u66F4\u65B0\uFF0C\u5DF2\u505C\u7528\u5F15\u7528\u3002\u53EF\u5728\u4E0A\u65B9\u624B\u52A8\u7C98\u8D34\u8D44\u6599\u3002",
  "ai.draft.chatUnavailable.unreadableSnapshot": "\u672C\u9875\u804A\u5929\u5185\u5BB9\u683C\u5F0F\u65E0\u6CD5\u8BC6\u522B\uFF0C\u6682\u4E0D\u652F\u6301\u5F15\u7528\u3002\u53EF\u5728\u4E0A\u65B9\u624B\u52A8\u7C98\u8D34\u8D44\u6599\u3002",
  "ai.draft.chatScopeNote": "\u4EC5\u5217\u51FA\u672C\u9875\u5DF2\u52A0\u8F7D\u7684\u5BF9\u8BDD\u6587\u5B57\uFF08\u5171\u68C0\u67E5 {total} \u6761\u8BB0\u5F55\uFF0C\u5DF2\u8DF3\u8FC7 {excluded} \u6761\u7CFB\u7EDF/\u975E\u6587\u5B57/\u672A\u5B8C\u6210\u8BB0\u5F55\uFF09\u3002",
  "ai.draft.chatNonTextSkipped": "\uFF08\u6D88\u606F\u5185\u7684\u56FE\u7247\u3001\u5DE5\u5177\u8C03\u7528\u7B49\u975E\u6587\u5B57\u5185\u5BB9\u5DF2\u5FFD\u7565\uFF09",
  "ai.draft.chatCharCount": "{count} \u5B57",
  "ai.draft.chatNewerNotice": "\u672C\u9875\u51FA\u73B0\u4E86\u65B0\u53D1\u9001\u7684\u6D88\u606F\uFF0C\u4E0D\u4F1A\u81EA\u52A8\u52A0\u5165\uFF1B\u5982\u9700\u7EB3\u5165\u8BF7\u70B9\u300C\u91CD\u65B0\u8BFB\u53D6\u300D\u3002",
  "ai.draft.chatOverLimitItem": "\u8D85\u51FA\u5355\u7247\u6BB5 {limit} \u5B57\u4E0A\u9650\uFF0C\u672A\u622A\u65AD\u4E14\u4E0D\u53EF\u52FE\u9009\uFF1B\u5982\u9700\u5F15\u7528\u8BF7\u624B\u52A8\u7C98\u8D34\u7CBE\u7B80\u6458\u5F55\u3002",
  "ai.draft.chatOverLimitCount": "\u6709 {count} \u6761\u6D88\u606F\u8D85\u8FC7\u5355\u7247\u6BB5\u4E0A\u9650\uFF0C\u5DF2\u7981\u6B62\u52FE\u9009\u4E14\u672A\u81EA\u52A8\u622A\u65AD\u3002",
  "ai.draft.chatNeedReceiver": "\u8BF7\u5148\u5728\u5E95\u90E8\u660E\u786E\u9009\u62E9\u63A5\u6536\u65B9\u540E\u518D\u786E\u8BA4\u5F15\u7528\u3002",
  "ai.draft.chatNeedSelection": "\u8BF7\u81F3\u5C11\u52FE\u9009\u4E00\u6761\u672A\u8D85\u9650\u7684\u6D88\u606F\u3002",
  "ai.draft.chatRevokedNotice": "\u4E0D\u4F1A\u518D\u5F15\u7528\u8FD9\u6BB5\u5BF9\u8BDD\uFF1B\u5DF2\u53D1\u9001\u7684\u5185\u5BB9\u65E0\u6CD5\u64A4\u56DE\u3002",
  "ai.draft.reauthTitle": "\u9700\u8981\u91CD\u65B0\u6838\u51C6\u5F85\u53D1\u5185\u5BB9",
  "ai.draft.reauthHint": "\u5F15\u7528\u5DF2\u64A4\u56DE\u6216\u63A5\u6536\u65B9\u5DF2\u53D8\u5316\u3002\u4EE5\u4E0B\u5185\u5BB9\u4EC5\u4FDD\u7559\u5728\u672C\u5730\uFF1B\u5220\u9664\u654F\u611F\u6587\u5B57\u6216\u786E\u8BA4\u4EC5\u6388\u6743\u5F53\u524D\u53EF\u89C1\u6B63\u6587\u540E\u624D\u80FD\u53D1\u9001\uFF0C\u4E0D\u4F1A\u6062\u590D\u539F\u5F15\u7528\u3002",
  "ai.draft.reauthExcludedSummary": "\u5DF2\u6392\u9664\u5BF9\u8BDD\u5F15\u7528 {chat} \u9879\u3001\u5173\u8054\u8BC1\u636E {evidence} \u9879",
  "ai.draft.reauthBriefExcluded": "\u65E7\u6458\u8981\u5DF2\u6574\u6BB5\u6392\u9664",
  "ai.draft.reauthBodyLabel": "\u5B9E\u9645\u5F85\u53D1\u53EF\u89C1\u6B63\u6587\uFF08\u53EF\u5220\u6539\uFF09",
  "ai.draft.reauthCancel": "\u53D6\u6D88\uFF0C\u6682\u4E0D\u53D1\u9001",
  "ai.draft.reauthConfirm": "\u786E\u8BA4\u4EC5\u6388\u6743\u5F53\u524D\u53EF\u89C1\u6B63\u6587",
  "ai.draft.reauthConfirmContinue": "\u786E\u8BA4\u6388\u6743\u5E76\u7EE7\u7EED",
  "ai.draft.searchUnavailable": "\u5BBF\u4E3B\u641C\u7D22\u6682\u4E0D\u53EF\u7528\u3002\u53EF\u4EE5\u8865\u5145\u8D44\u6599\u6216\u7EE7\u7EED\u8D77\u8349\u3002",
  "ai.draft.searchEmpty": "\u672A\u627E\u5230\u53EF\u7528\u6765\u6E90\u3002\u53EF\u4EE5\u8C03\u6574\u5173\u952E\u8BCD\u6216\u7EE7\u7EED\u8D77\u8349\u3002",
  "ai.draft.searchFailed": "\u641C\u7D22\u5931\u8D25\u3002\u53EF\u4EE5\u91CD\u8BD5\u6216\u7EE7\u7EED\u8D77\u8349\u3002",
  "ai.draft.backToResult": "\u8FD4\u56DE\u8D77\u8349\u7ED3\u679C",
  "ai.draft.checkStale": "\u4E0A\u6B21\u68C0\u67E5\u9488\u5BF9\u65E7\u7A3F\u3002",
  "ai.draft.currentComposer": "\u5F53\u524D\u8F93\u5165\u6846\u5185\u5BB9",
  "ai.draft.keepEditing": "\u8FD4\u56DE\u7F16\u8F91",
  "ai.draft.replace": "\u786E\u8BA4\u66FF\u6362\u8F93\u5165\u6846",
  "ai.draft.confirmCurrent": "\u786E\u8BA4\u5F53\u524D\u5185\u5BB9",
  "ai.tryTemplate": "\u8BD5\u586B\u6A21\u677F",
  "ai.suggestions": "\u53EF\u9009\u8865\u5145",
  "ai.draftChanged": "\u8349\u7A3F\u5DF2\u53D8\u5316\u3002\u8BF7\u91CD\u65B0\u53D1\u8D77\u4F18\u5316\u540E\u518D\u5E94\u7528\u3002",
  "ai.missingVariables": "\u4F18\u5316\u7A3F\u7F3A\u5C11\u539F\u7A3F\u53D8\u91CF",
  "list.preview": "\u63D0\u793A\u8BCD\u9884\u89C8",
  "list.reconfirm": "\u8BF7\u68C0\u67E5\u4E0B\u65B9\u5185\u5BB9\uFF0C\u518D\u6B21\u786E\u8BA4\u6B64\u64CD\u4F5C\u3002",
  "list.reviewDraft": "\u5F53\u524D\u8349\u7A3F",
  "list.emptyDraft": "\uFF08\u8349\u7A3F\u4E3A\u7A7A\uFF09",
  "list.reviewBody": "\u5C06\u4F7F\u7528\u7684\u63D0\u793A\u8BCD",
  "list.reviewAttachments": "\u9644\u4EF6\u6570\uFF1A",
  "list.checkAttachments": "\u53D1\u9001\u524D\u8BF7\u6838\u5BF9\u8F93\u5165\u6846\u7684\u9644\u4EF6\u680F\u3002",
  "list.recent": "\u6700\u8FD1\u4F7F\u7528",
  "list.moreActions": "\u66F4\u591A\u64CD\u4F5C",
  "list.fillInsert": "\u586B\u5199\u5E76\u63D2\u5165",
  "list.checking": "\u6B63\u5728\u6838\u5BF9\u63D0\u793A\u8BCD\u2026",
  "list.missingBeforeInsert": "\u8BE5\u63D0\u793A\u8BCD\u5DF2\u4E0D\u5B58\u5728\uFF0C\u8349\u7A3F\u672A\u88AB\u4FEE\u6539\u3002",
  "list.verifyFailed": "\u6682\u65F6\u65E0\u6CD5\u6838\u5BF9\u63D0\u793A\u8BCD\uFF0C\u8349\u7A3F\u672A\u88AB\u4FEE\u6539\u3002\u8BF7\u91CD\u8BD5\u3002",
  "list.usageFailed": "\u63D0\u793A\u8BCD\u5DF2\u5E94\u7528\uFF0C\u4F46\u8BB0\u5F55\u4F7F\u7528\u5931\u8D25\u3002",
  "vars.preview": "\u586B\u53C2\u9884\u89C8",
  "settings.shortcuts": "\u8F93\u5165\u533A\u4E0E\u5FEB\u6377\u5165\u53E3",
  "settings.storage": "\u8BCD\u5E93\u4E0E\u5B58\u50A8",
  "settings.advanced": "\u9AD8\u7EA7\u9009\u9879",
  "settings.appearanceLabel": "\u56FE\u6807\u4E0E\u6587\u5B57",
  "settings.appearanceIcon": "\u4EC5\u56FE\u6807",
  "settings.appearanceHidden": "\u9690\u85CF",
  "manager.skill.preview": "\u9884\u89C8 SKILL.md",
  "manager.skill.backToSelection": "\u8FD4\u56DE\u9009\u62E9",
  "vars.hint": "{{\u53D8\u91CF}} \u4F1A\u5728\u63D2\u5165\u65F6\u66FF\u6362\u4E3A\u4E0B\u9762\u7684\u5185\u5BB9",
  "vars.fill": "\u586B\u5165",
  "vars.cancel": "\u53D6\u6D88",
  "vars.remembered": "\u5DF2\u5E26\u51FA\u4E0A\u6B21\u586B\u5199\u7684\u503C",
  "vars.rememberTemplate": "\u8BB0\u4F4F\u672C\u6A21\u677F\u7684\u672C\u6B21\u586B\u5199",
  "vars.restoreDefaults": "\u6062\u590D\u9ED8\u8BA4\u503C",
  "vars.memoryFailed": "\u672A\u80FD\u66F4\u65B0\u586B\u503C\u8BB0\u5FC6\uFF0C\u8BF7\u91CD\u8BD5\u3002",
  "vars.continueWithoutMemory": "\u7EE7\u7EED\u4F7F\u7528\u5F53\u524D\u586B\u503C",
  "error.insert": "\u65E0\u6CD5\u5E94\u7528\u63D0\u793A\u8BCD\uFF0C\u8BF7\u68C0\u67E5\u8349\u7A3F\u540E\u91CD\u8BD5\u3002",
  "error.load": "\u52A0\u8F7D\u63D0\u793A\u8BCD\u5931\u8D25",
  "error.use": "\u8BB0\u5F55\u4F7F\u7528\u5931\u8D25",
  "error.noPrompt": "\u8BE5\u63D0\u793A\u8BCD\u5DF2\u4E0D\u5B58\u5728",
  "ai.button": "AI \u4F18\u5316",
  "ai.tip": "\u6253\u5F00 AI \u64CD\u4F5C",
  "ai.empty": "\u8F93\u5165\u63D0\u793A\u8BCD\u540E\u53EF\u4F7F\u7528\u6DA6\u8272\u3001\u68C0\u67E5\u548C\u6A21\u677F\u589E\u5F3A\u3002",
  "ai.unavailable": "AI \u4E0D\u53EF\u7528\uFF1A\u672A\u914D\u7F6E\u53EF\u7528\u6A21\u578B",
  "ai.polishing": "\u6B63\u5728\u8C03\u7528 AI\u2026",
  "ai.result": "AI \u4F18\u5316\u7ED3\u679C",
  "ai.original": "\u539F\u6587",
  "ai.polished": "\u4F18\u5316\u7A3F",
  "ai.apply": "\u5E94\u7528\u5230\u8F93\u5165\u6846",
  "ai.copy": "\u590D\u5236",
  "ai.copied": "\u5DF2\u590D\u5236",
  "ai.copyFail": "\u590D\u5236\u5931\u8D25",
  "ai.close": "\u5173\u95ED",
  "ai.cancelRequest": "\u53D6\u6D88\u8BF7\u6C42",
  "ai.elapsed": "\u5DF2\u7B49\u5F85 {seconds} \u79D2",
  "ai.retry": "\u91CD\u8BD5",
  "ai.fail": "AI \u8C03\u7528\u5931\u8D25",
  "ai.timeout": "AI \u8BF7\u6C42\u8D85\u65F6\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5",
  // ── T3：宿主 AI 错误码的本地化文案（键集与 src/host/ai-errors.ts 的枚举一一对应；
  //    宿主零文案——这些句子只存在于客户端字典）。unknown/未来新码落回 ai.fail。
  "ai.code.noLlm": "AI \u4E0D\u53EF\u7528\uFF1A\u672A\u914D\u7F6E\u6A21\u578B\u80FD\u529B",
  "ai.code.route": "\u6CA1\u6709\u53EF\u7528\u7684\u6A21\u578B\u8DEF\u7531\uFF0C\u8BF7\u68C0\u67E5\u6A21\u578B\u8BBE\u7F6E",
  "ai.code.timeout": "\u6A21\u578B\u54CD\u5E94\u8D85\u65F6\u3002\u8BF7\u7A0D\u540E\u91CD\u8BD5\uFF0C\u6216\u5728\u8BBE\u7F6E\u4E2D\u5207\u6362\u6A21\u578B\u3002",
  "ai.code.emptyOutput": "\u6A21\u578B\u8FD4\u56DE\u4E86\u7A7A\u7ED3\u679C\uFF0C\u8BF7\u91CD\u8BD5",
  "ai.code.parse": "\u6A21\u578B\u8F93\u51FA\u4E0D\u662F\u6709\u6548\u5185\u5BB9\uFF0C\u8BF7\u91CD\u8BD5",
  "ai.code.schemaMismatch": "\u6A21\u578B\u8FD4\u56DE\u7684\u683C\u5F0F\u6216\u5173\u952E\u5185\u5BB9\u672A\u901A\u8FC7\u6821\u9A8C\uFF0C\u8BF7\u91CD\u8BD5\u3002",
  // T7-7：**探测**超时的专属文案——必须与 ai.timeout 可辨（用户要做的事不同：查模型配置 / 网络）。
  "ai.probeTimeout": "AI \u670D\u52A1\u63A2\u6D4B\u8D85\u65F6\uFF0C\u8BF7\u68C0\u67E5\u6A21\u578B\u914D\u7F6E\u6216\u7F51\u7EDC\u540E\u91CD\u8BD5",
  "ai.refine": "\u589E\u5F3A\u4E3A\u6A21\u677F",
  "ai.refining": "\u6B63\u5728\u5B8C\u5584\u2026",
  "ai.refined": "\u6A21\u677F\u7A3F",
  "ai.finalTemplate": "\u6700\u7EC8\u6A21\u677F",
  "ai.editTemplate": "\u7F16\u8F91\u6B63\u6587",
  "ai.viewFinalTemplate": "\u67E5\u770B\u6700\u7EC8\u6A21\u677F",
  "vars.unfilled": "\u672A\u586B\u53D8\u91CF",
  "vars.applyWithPlaceholders": "\u4FDD\u7559\u5360\u4F4D\u7B26\u5E76\u5E94\u7528",
  "ai.entryDetails": "\u6761\u76EE\u4FE1\u606F",
  "ai.fieldTitle": "\u6807\u9898",
  "ai.fieldTags": "\u6807\u7B7E",
  "ai.fieldSummary": "\u6458\u8981",
  "ai.save": "\u5B58\u5165\u8BCD\u5E93",
  "ai.saving": "\u6B63\u5728\u5B58\u5165\u2026",
  "ai.saved": "\u5DF2\u5B58\u5165\u8BCD\u5E93",
  "ai.saveFail": "\u5B58\u5165\u8BCD\u5E93\u5931\u8D25",
  "ai.writeBackFail": "\u5DF2\u5B58\u5165\u539F\u6587\uFF0C\u4F46\u4F18\u5316\u7A3F\u5199\u56DE\u5931\u8D25",
  "ai.retryWriteBack": "\u91CD\u8BD5\u5199\u56DE",
  "ai.sameAsOriginal": "\u5B8C\u5584\u7A3F\u4E0E\u539F\u6587\u76F8\u540C\uFF0C\u65E0\u9700\u5207\u6362",
  "ai.evicted": "\u5DF2\u5B58\u5165\u8BCD\u5E93\uFF1B\u6709\u65E7\u63D0\u793A\u8BCD\u56E0\u8D85\u51FA\u4E0A\u9650\u88AB\u6DD8\u6C70",
  "ai.toggleMoved": "\u300C\u539F\u6587 / \u4F18\u5316\u7A3F\u300D\u7684\u5BF9\u6BD4\u4E0E\u5207\u6362\u5DF2\u79FB\u81F3\u7BA1\u7406\u9762\u677F\u7684\u8BE6\u60C5\u9875",
  // ④（2026-09-30 裁定）：润色被授权新增 {{变量}} 占位符（system prompt 的「例外」条），
  // 这件事必须在实际产物旁边说清——否则用户看到多出来的变量会以为是模型跑偏。
  "ai.mayAddVars": "\u6DA6\u8272\u53EF\u80FD\u4E3A\u6B63\u6587\u65B0\u589E {{\u53D8\u91CF}} \u5360\u4F4D\u7B26\uFF08\u5E94\u7528\u65F6\u53EF\u4EE5\u8BD5\u586B\u5E76\u9884\u89C8\uFF09",
  // ── P6：管理面板（列表 / 详情 / §4.4 并排对比）────────────────────────
  "list.manage": "\u7BA1\u7406",
  "list.saveDraft": "\u5F53\u524D\u8349\u7A3F\u5B58\u4E3A\u63D0\u793A\u8BCD",
  // 沉淀入口 B：选中聊天文字浮出的按钮。
  "selection.save": "\u5B58\u4E3A\u63D0\u793A\u8BCD",
  "manager.title": "\u63D0\u793A\u8BCD\u7BA1\u7406",
  "manager.close": "\u5173\u95ED",
  "manager.tab.list": "\u5217\u8868",
  "manager.tab.tags": "\u6807\u7B7E",
  "manager.tab.trash": "\u56DE\u6536\u7AD9",
  "manager.tab.transfer": "\u5907\u4EFD\u4E0E\u6062\u590D",
  "manager.list.new": "\u65B0\u5EFA",
  "manager.list.search": "\u641C\u7D22\u63D0\u793A\u8BCD",
  "manager.list.searchPlaceholder": "\u641C\u7D22\u6807\u9898 / \u6B63\u6587 / \u6807\u7B7E",
  "manager.list.sort": "\u6392\u5E8F",
  "manager.list.sortDefault": "\u9ED8\u8BA4",
  "manager.list.sortUpdated": "\u6700\u8FD1\u66F4\u65B0",
  "manager.list.sortUsed": "\u6700\u5E38\u4F7F\u7528",
  "manager.list.sortCreated": "\u6700\u8FD1\u521B\u5EFA",
  "manager.list.tagFilter": "\u6807\u7B7E\u7B5B\u9009",
  "manager.list.allTags": "\u5168\u90E8\u6807\u7B7E",
  "manager.list.tagsFailed": "\u6807\u7B7E\u52A0\u8F7D\u5931\u8D25",
  "manager.list.usage": "\u7528\u91CF",
  "manager.list.edit": "\u7F16\u8F91",
  "manager.list.delete": "\u5220\u9664",
  "manager.list.deleted": "\u5DF2\u79FB\u5165\u56DE\u6536\u7AD9",
  "manager.list.evicted": "\u5DF2\u4FDD\u5B58\uFF1B\u6709\u65E7\u63D0\u793A\u8BCD\u56E0\u8D85\u51FA\u4E0A\u9650\u88AB\u6DD8\u6C70",
  "manager.edit.newTitle": "\u65B0\u5EFA\u63D0\u793A\u8BCD",
  "manager.edit.editTitle": "\u7F16\u8F91\u63D0\u793A\u8BCD",
  "manager.edit.title": "\u6807\u9898",
  "manager.edit.body": "\u6B63\u6587",
  "manager.edit.tags": "\u6807\u7B7E",
  "manager.edit.summary": "\u6458\u8981",
  "manager.edit.tagsPlaceholder": "\u7528\u9017\u53F7\u5206\u9694\uFF0C\u5982\uFF1A\u5199\u4F5C, \u7FFB\u8BD1",
  "manager.edit.bodyRequired": "\u6B63\u6587\u4E0D\u80FD\u4E3A\u7A7A",
  "manager.edit.save": "\u4FDD\u5B58",
  "manager.edit.saving": "\u6B63\u5728\u4FDD\u5B58\u2026",
  "manager.edit.saved": "\u5DF2\u4FDD\u5B58",
  "manager.edit.back": "\u8FD4\u56DE\u5217\u8868",
  // R59（F-5）：中性表述——宿主不记录方向，客户端不得声称某一栏是原文或优化稿。
  "manager.compare.title": "\u4E24\u4EFD\u6B63\u6587",
  "manager.compare.current": "\u5F53\u524D\u6B63\u6587",
  "manager.compare.counterpart": "\u53E6\u4E00\u4EFD",
  "manager.compare.toggle": "\u4E92\u6362\u4E24\u4EFD\u6B63\u6587",
  "manager.compare.saveBeforeToggle": "\u8BF7\u5148\u4FDD\u5B58\u4FEE\u6539\uFF0C\u518D\u4E92\u6362\u6B63\u6587\u3002",
  "manager.compare.toggling": "\u6B63\u5728\u4E92\u6362\u2026",
  "manager.compare.unknownDirection": "\u5BBF\u4E3B\u4E0D\u8BB0\u5F55\u54EA\u4E00\u4EFD\u662F\u539F\u6587\uFF0C\u8FD9\u91CC\u53EA\u5E76\u5217\u4E24\u4EFD\u6B63\u6587\uFF1B\u4E92\u6362\u540E\u4E24\u4EFD\u5BF9\u8C03\u3002",
  // P7 T4（I-1 根治）：方向已按提示词持久化（pl:refined-dir:<id>），已知方向时如实标注。
  "manager.compare.original": "\u539F\u6587",
  "manager.compare.refined": "\u4F18\u5316\u7A3F",
  "manager.compare.directionPersisted": "\u65B9\u5411\u5DF2\u968F\u8FD9\u6761\u63D0\u793A\u8BCD\u8BB0\u5F55\uFF1A\u5173\u95ED\u9762\u677F\u518D\u6253\u5F00\uFF0C\u4E24\u680F\u6807\u6CE8\u4E0D\u53D8\u3002",
  // ── P6 T4：标签页 / 回收站页 / 共享确认弹窗 / 淘汰二次确认 ────────────────
  "manager.tags.empty": "\u8FD8\u6CA1\u6709\u6807\u7B7E",
  "manager.tags.usage": "\u7528\u91CF",
  "manager.tags.rename": "\u91CD\u547D\u540D",
  "manager.tags.renameSave": "\u4FDD\u5B58",
  "manager.tags.renameCancel": "\u53D6\u6D88",
  "manager.tags.delete": "\u5220\u9664",
  "manager.tags.inUseBefore": "\u8BE5\u6807\u7B7E\u6B63\u5728\u88AB",
  "manager.tags.inUseAfter": "\u6761\u63D0\u793A\u8BCD\u4F7F\u7528\uFF0C\u65E0\u6CD5\u5220\u9664\uFF08\u4E0E\u5BBF\u4E3B 400 \u8BED\u4E49\u4E00\u81F4\uFF09",
  "manager.tags.renamed": "\u5DF2\u91CD\u547D\u540D\u6807\u7B7E",
  "manager.tags.deleted": "\u5DF2\u5220\u9664\u6807\u7B7E",
  "manager.tags.renameFailed": "\u91CD\u547D\u540D\u6807\u7B7E\u5931\u8D25",
  "manager.tags.deleteFailed": "\u5220\u9664\u6807\u7B7E\u5931\u8D25",
  "manager.tags.clean": "\u6E05\u7406\u65E0\u7528\u6807\u7B7E",
  "manager.tags.cleaned": "\u5DF2\u6E05\u7406\u65E0\u7528\u6807\u7B7E\uFF1A",
  "manager.tags.cleanNone": "\u6CA1\u6709\u53EF\u6E05\u7406\u7684\u65E0\u7528\u6807\u7B7E",
  "manager.tags.cleanFailed": "\u4EE5\u4E0B\u6807\u7B7E\u6E05\u7406\u5931\u8D25\uFF1A",
  "manager.tags.loadFailed": "\u6807\u7B7E\u52A0\u8F7D\u5931\u8D25",
  "manager.trash.empty": "\u56DE\u6536\u7AD9\u662F\u7A7A\u7684",
  "manager.trash.deletedAt": "\u5220\u9664\u65F6\u95F4",
  "manager.trash.usage": "\u7528\u91CF",
  "manager.trash.restore": "\u6062\u590D",
  "manager.trash.restored": "\u5DF2\u6062\u590D",
  "manager.trash.restoreFailed": "\u6062\u590D\u5931\u8D25",
  "manager.trash.purge": "\u6C38\u4E45\u5220\u9664",
  "manager.trash.purged": "\u5DF2\u6C38\u4E45\u5220\u9664",
  "manager.trash.purgeFailed": "\u6C38\u4E45\u5220\u9664\u5931\u8D25",
  "manager.trash.emptyAll": "\u6E05\u7A7A\u56DE\u6536\u7AD9",
  "manager.trash.emptied": "\u56DE\u6536\u7AD9\u5DF2\u6E05\u7A7A",
  "manager.trash.emptyFailed": "\u6E05\u7A7A\u56DE\u6536\u7AD9\u5931\u8D25",
  "manager.trash.loadFailed": "\u56DE\u6536\u7AD9\u52A0\u8F7D\u5931\u8D25",
  // 共享确认弹窗（confirm.ts 的 requestConfirm；文案键由响应式渲染点翻译）
  "manager.confirm.confirm": "\u786E\u8BA4",
  "manager.confirm.cancel": "\u53D6\u6D88",
  "manager.confirm.purgeTitle": "\u6C38\u4E45\u5220\u9664",
  "manager.confirm.purgeMessage": "\u5220\u9664\u540E\u65E0\u6CD5\u6062\u590D\uFF0C\u786E\u8BA4\u7EE7\u7EED\uFF1F",
  "manager.confirm.emptyTitle": "\u6E05\u7A7A\u56DE\u6536\u7AD9",
  "manager.confirm.emptyMessage": "\u56DE\u6536\u7AD9\u5185\u7684\u5168\u90E8\u63D0\u793A\u8BCD\u5C06\u88AB\u6C38\u4E45\u5220\u9664\uFF0C\u4E14\u65E0\u6CD5\u6062\u590D\u3002",
  // §4.4 淘汰二次确认（客户端预检，capture.ts 发起）
  "manager.evict.title": "\u8BCD\u5E93\u5DF2\u8FBE\u4E0A\u9650",
  "manager.evict.message": "\u7EE7\u7EED\u4FDD\u5B58\u4F1A\u76F4\u63A5\u5220\u9664\u4EE5\u4E0B\u65E7\u63D0\u793A\u8BCD\uFF08\u7269\u7406\u5220\u9664\uFF0C\u4E0D\u8FDB\u56DE\u6536\u7AD9\uFF09\uFF1A",
  "manager.evict.confirm": "\u7EE7\u7EED\u4FDD\u5B58",
  "manager.evict.cancel": "\u53D6\u6D88",
  "error.save": "\u4FDD\u5B58\u5931\u8D25",
  "error.create": "\u521B\u5EFA\u5931\u8D25",
  "error.delete": "\u5220\u9664\u5931\u8D25",
  "error.rollbackNoSource": "\u8BE5\u63D0\u793A\u8BCD\u6CA1\u6709\u53EF\u5207\u6362\u7684\u539F\u6587",
  // ── P6 T5：导入导出（D5 / §4.3）────────────────────────────────────────
  "transfer.tooLarge": "\u5907\u4EFD\u6587\u4EF6\u6216\u5BFC\u5165\u8BF7\u6C42\u8D85\u8FC7 5 MiB\uFF0C\u672A\u5BFC\u5165",
  "transfer.badJson": "\u5907\u4EFD\u6587\u4EF6\u4E0D\u662F\u5408\u6CD5\u7684 JSON",
  "manager.transfer.export": "\u5BFC\u51FA\u5907\u4EFD",
  "manager.transfer.exporting": "\u6B63\u5728\u5BFC\u51FA\u2026",
  "manager.transfer.exportUnavailable": "\u5F53\u524D\u5BBF\u4E3B\u672A\u63D0\u4F9B\u76EE\u5F55\u9009\u62E9\u80FD\u529B\uFF0C\u6682\u65F6\u65E0\u6CD5\u5BFC\u51FA\u5907\u4EFD",
  "manager.transfer.exported": "\u5907\u4EFD\u5DF2\u5199\u5165",
  "manager.transfer.prompts": "\u63D0\u793A\u8BCD",
  "manager.transfer.tags": "\u6807\u7B7E",
  "manager.transfer.exportFailed": "\u5BFC\u51FA\u5931\u8D25",
  "manager.transfer.import": "\u9009\u62E9\u5907\u4EFD\u6587\u4EF6\u2026",
  "manager.transfer.readFailed": "\u8BFB\u53D6\u6240\u9009\u6587\u4EF6\u5931\u8D25",
  "manager.transfer.importFailed": "\u5BFC\u5165\u5931\u8D25",
  "manager.transfer.noStats": "\u5BBF\u4E3B\u9884\u89C8\u54CD\u5E94\u7F3A\u5C11\u6761\u6570",
  "manager.transfer.previewAdded": "\u65B0\u589E",
  "manager.transfer.previewOverwritten": "\u8986\u76D6",
  "manager.transfer.previewTotal": "\u5408\u8BA1",
  "manager.transfer.overwriteWarning": "\u540C id \u7684\u63D0\u793A\u8BCD\u5C06\u88AB\u8986\u76D6\uFF0C\u4E14\u4E0D\u53EF\u64A4\u9500\u3002",
  "manager.transfer.cancel": "\u53D6\u6D88",
  "manager.transfer.confirm": "\u786E\u8BA4\u5BFC\u5165",
  "manager.transfer.importing": "\u6B63\u5728\u5BFC\u5165\u2026",
  "manager.transfer.imported": "\u5BFC\u5165\u5B8C\u6210",
  "manager.transfer.countsFailed": "\u5BFC\u5165\u5DF2\u5B8C\u6210\uFF0C\u4F46\u8BFB\u53D6\u5F53\u524D\u6761\u6570\u5931\u8D25",
  "manager.transfer.overLimitBefore": "\u672C\u6B21\u5BFC\u5165\u6D89\u53CA",
  "manager.transfer.overLimitMid": "\u6761\uFF0C\u5BFC\u5165\u540E\u5E93\u4E2D\u5171",
  "manager.transfer.overLimitAfter": "\u6761\uFF0C\u5DF2\u8D85\u8FC7\u4E0A\u9650",
  "manager.transfer.overLimitNote": "\u6761\u3002\u5BFC\u5165\u4E0D\u4F1A\u89E6\u53D1\u6DD8\u6C70\uFF0C\u6DD8\u6C70\u53EA\u4F1A\u5728\u540E\u7EED\u65B0\u5EFA\u63D0\u793A\u8BCD\u65F6\u53D1\u751F\u3002",
  // ── P7 T2：技能导出（规格 §7.6 / 验收 15、17）─────────────────────────────
  "manager.skill.open": "\u5BFC\u51FA\u4E3A\u6280\u80FD",
  "manager.skill.title": "\u5BFC\u51FA\u4E3A\u6280\u80FD",
  "manager.skill.back": "\u8FD4\u56DE\u7BA1\u7406\u9762\u677F",
  "manager.skill.hint": "\u52FE\u9009\u63D0\u793A\u8BCD \u2192 \u9010\u6761\u300CAI \u8865\u5168\u540D\u79F0\u4E0E\u63CF\u8FF0\u300D\u2192 \u5BFC\u51FA\u4E3A\u5B98\u65B9 DSH \u6280\u80FD\uFF08\u5199\u5165 skills/<name>/SKILL.md\uFF0C\u5BBF\u4E3B\u5373\u65F6\u53D1\u73B0\uFF09\u3002",
  "manager.skill.selectAll": "\u5168\u9009",
  "manager.skill.selectNone": "\u6E05\u9664\u9009\u62E9",
  "manager.skill.tagFilter": "\u6309\u6807\u7B7E\u7B5B\u9009",
  "manager.skill.allTags": "\u5168\u90E8\u6807\u7B7E",
  "manager.skill.selected": "\u5DF2\u9009",
  "manager.skill.nameLabel": "\u6280\u80FD\u540D",
  "manager.skill.nameLocked": "\u5DF2\u9501\u5B9A\uFF1A\u6CBF\u7528\u5DF2\u5BFC\u51FA\u6280\u80FD\u7684\u76EE\u5F55\u540D",
  "manager.skill.aiNameIgnored": "AI \u540D\u4EC5\u4F9B\u53C2\u8003\uFF0C\u4E0D\u4F1A\u6539\u76EE\u5F55",
  "manager.skill.describe": "AI \u8865\u5168\u540D\u79F0\u4E0E\u63CF\u8FF0",
  "manager.skill.describing": "\u6B63\u5728\u8865\u5168\u2026",
  "manager.skill.export": "\u5F00\u59CB\u5BFC\u51FA",
  "manager.skill.exporting": "\u6B63\u5728\u5BFC\u51FA\u2026",
  "manager.skill.loadFailed": "\u63D0\u793A\u8BCD\u52A0\u8F7D\u5931\u8D25",
  "manager.skill.empty": "\u6CA1\u6709\u53EF\u5BFC\u51FA\u7684\u63D0\u793A\u8BCD",
  "manager.skill.nameMissing": "\u8BE5\u6761\u8FD8\u6CA1\u6709\u6280\u80FD\u540D\uFF1A\u5148\u70B9\u300CAI \u8865\u5168\u540D\u79F0\u4E0E\u63CF\u8FF0\u300D\uFF08\u6216\u5B83\u5DF2\u5BFC\u51FA\u8FC7\u4E00\u6B21\uFF09",
  "manager.skill.nameInvalid": "\u6280\u80FD\u540D\u975E\u6CD5\uFF1Akebab \u5316\u540E\u5FC5\u987B\u662F\u5C0F\u5199 kebab-case\uFF08\u4EC5\u5B57\u6BCD\u3001\u6570\u5B57\u3001\u8FDE\u5B57\u7B26\uFF09",
  "manager.skill.descMissing": "\u6458\u8981\u3001AI \u63CF\u8FF0\u3001\u6B63\u6587\u9996\u884C\u4E0E\u6807\u9898\u5168\u4E3A\u7A7A\uFF0C\u5BBF\u4E3B\u4F1A\u62D2\u7EDD\u5BFC\u51FA",
  "manager.skill.describeFailed": "AI \u8865\u5168\u5931\u8D25",
  "manager.skill.exportFailed": "\u5BFC\u51FA\u5931\u8D25",
  "manager.skill.pathMissing": "\u5BBF\u4E3B\u672A\u8FD4\u56DE\u76EE\u6807\u6587\u4EF6\u8DEF\u5F84\uFF08\u5951\u7EA6\u6F02\u79FB\uFF09\uFF0C\u672C\u6761\u6309\u5931\u8D25\u5904\u7406",
  "manager.skill.conflictTitle": "\u540C\u540D\u6280\u80FD\u76EE\u5F55\u5DF2\u5B58\u5728",
  "manager.skill.conflictMessage": "\u8BE5\u6280\u80FD\u53EF\u80FD\u5C5E\u4E8E\u53E6\u4E00\u6761\u63D0\u793A\u8BCD\uFF0C\u6216\u7531\u4F60\u624B\u5199\u3002\u7EE7\u7EED\u5BFC\u51FA\u4F1A\u8986\u76D6 SKILL.md\uFF0C\u5E76\u5C06\u5F52\u5C5E\u8F6C\u79FB\u5230\u5F53\u524D\u63D0\u793A\u8BCD\u3002",
  "manager.skill.summary": "\u5BFC\u51FA\u7ED3\u679C",
  "manager.skill.summaryOk": "\u6210\u529F",
  "manager.skill.summaryFailed": "\u5931\u8D25",
  "manager.skill.summaryDeclined": "\u8DF3\u8FC7",
  "manager.skill.target": "\u76EE\u6807\u6587\u4EF6",
  "manager.skill.declined": "\u5DF2\u8DF3\u8FC7\uFF08\u672A\u786E\u8BA4\u8986\u76D6\u540C\u540D\u76EE\u5F55\uFF09",
  "manager.skill.badgeExported": "\u5DF2\u5BFC\u51FA\u6280\u80FD",
  "manager.skill.badgeStale": "\u6280\u80FD\u5DF2\u8FC7\u671F",
  "manager.skill.reExport": "\u91CD\u65B0\u5BFC\u51FA",
  "manager.skill.reExporting": "\u6B63\u5728\u91CD\u65B0\u5BFC\u51FA\u2026",
  "manager.skill.reExported": "\u5DF2\u91CD\u65B0\u5BFC\u51FA\uFF08\u540C\u540D\u8986\u76D6\uFF0C\u672A\u65B0\u589E\u6280\u80FD\u76EE\u5F55\uFF09",
  "sidebar.entry.title": "\u63D0\u793A\u8BCD",
  "sidebar.entry.tip": "\u6253\u5F00\u63D0\u793A\u8BCD\u7BA1\u7406\u9762\u677F",
  // ── P8 T4：设置页（验收 12 / 19 的一半）──────────────────────────────────
  // 座位名（宿主设置页左栏的导航行）与页内标题；label 是 thunk ⇒ 语言切换后导航行自动跟随。
  "settings.nav": "\u63D0\u793A\u8BCD\u589E\u5F3A",
  "settings.title": "\u63D0\u793A\u8BCD\u589E\u5F3A\u8BBE\u7F6E",
  "settings.saveFailed": "\u4FDD\u5B58\u8BBE\u7F6E\u5931\u8D25",
  "settings.numberInvalid": "\u8BF7\u8F93\u5165\u8303\u56F4\u5185\u7684\u6574\u6570\uFF1A",
  "settings.ai.title": "AI \u6A21\u578B",
  "settings.ai.optimizationModel": "\u4F18\u5316\u4F7F\u7528\u7684\u6A21\u578B",
  "settings.ai.provider": "\u63D0\u4F9B\u65B9",
  "settings.ai.model": "\u6A21\u578B",
  "settings.ai.auto": "\u81EA\u52A8\u53D1\u73B0",
  "settings.ai.loading": "\u6B63\u5728\u63A2\u6D4B\u53EF\u7528\u6A21\u578B\u2026",
  "settings.ai.probeFailed": "\u63A2\u6D4B\u53EF\u7528\u6A21\u578B\u5931\u8D25\uFF0C\u672C\u884C\u53EA\u4FDD\u7559\u300C\u81EA\u52A8\u53D1\u73B0\u300D\uFF1A",
  "settings.ai.noModels": "\u5BBF\u4E3B\u672A\u8FD4\u56DE\u4EFB\u4F55\u53EF\u7528\u6A21\u578B\uFF0C\u672C\u884C\u53EA\u4FDD\u7559\u300C\u81EA\u52A8\u53D1\u73B0\u300D",
  "settings.ai.stored": "\u5F53\u524D\u4FDD\u5B58\u7684\u662F\uFF1A",
  "settings.panelSize": "\u9762\u677F\u5BBD\u5EA6 / \u9AD8\u5EA6",
  "settings.panelWidth": "\u5BBD\u5EA6",
  "settings.panelHeight": "\u9AD8\u5EA6",
  "settings.maxPromptCount": "\u5B58\u50A8\u4E0A\u9650",
  "settings.showComposerButton": "\u8F93\u5165\u6846\u65C1\u8BCD\u5E93\u6309\u94AE",
  "settings.showAIPolishButton": "AI \u4F18\u5316\u6309\u94AE",
  "settings.hashTriggerEnabled": "# \u89E6\u53D1\u5019\u9009\u6D6E\u5C42",
  "settings.contextRecommendEnabled": "\u4E0A\u4E0B\u6587\u63A8\u8350",
  "settings.selectionAddEnabled": "\u9009\u4E2D\u6587\u5B57\u5B58\u4E3A\u63D0\u793A\u8BCD",
  "settings.showSidebarButton": "\u5DE6\u4FA7\u4E0B\u65B9\u5165\u53E3"
};
var en = {
  "button.title": "Library",
  "button.tip": "Open the prompt library",
  "list.title": "Saved prompts",
  "list.empty": "No prompts yet",
  "list.loading": "Loading\u2026",
  "list.filter": "Filter prompts",
  "list.filterPlaceholder": "Filter title / tags / body",
  "list.overflow": " more not shown \xB7 open the manager to search",
  "action.insert": "Insert",
  "action.overwrite": "Overwrite",
  "action.send": "Insert & send",
  "hash.title": "Pick a prompt",
  "hash.empty": "No matching prompt",
  // Context recommendation strip (P8 T3 / acceptance 11): row label, also the group's accessible name.
  "recommend.title": "Suggested",
  "vars.title": "Fill template variables",
  "vars.settings": "Template variable settings",
  "vars.description": "Instructions",
  "vars.defaultValue": "Default value",
  "ai.lightPolish": "Light polish",
  "ai.check": "Check prompt",
  "ai.checking": "Checking prompt\u2026",
  "ai.checkClear": "AI found no clear issues in the text it reviewed. The prompt was not run.",
  "ai.checkReport": "Prompt check report",
  "ai.checkSuggestion": "Suggestion",
  "ai.checkCopySuggestion": "Copy suggestion",
  "ai.checkInclude": "Use suggestion",
  "ai.checkGenerate": "Generate revised prompt",
  "ai.checkGenerating": "Revising the prompt using selected suggestions\u2026",
  "ai.checkRevised": "Revised prompt",
  "ai.checkSource": "Checked original (read-only)",
  "ai.checkPending": "Your input is needed before making these changes",
  "ai.checkReplaceWarning": "The composer changed after the check. Review the text before replacing it.",
  "ai.checkReviewAgain": "The composer changed again. Review the latest text first.",
  "ai.checkStale": "The composer changed. These findings refer to the draft that was checked.",
  "ai.checkAgain": "Check current draft",
  "ai.backToActions": "Back to AI actions",
  "ai.draft.title": "Draft from an idea",
  "ai.draft.ideaHint": "Say what you want to do, what you need back, and any limits.",
  "ai.draft.examples": "View examples",
  "ai.draft.hideExamples": "Hide examples",
  "ai.draft.useExample": "Fill in example",
  "ai.draft.example.writing": "Write and organize",
  "ai.draft.example.writing.idea": "Turn my meeting notes into a weekly project update with progress, risks, and next steps. Mark missing owners as unconfirmed.",
  "ai.draft.example.writing.tip": "Name the deliverable and what makes it usable. You can provide the meeting notes when running the prompt.",
  "ai.draft.example.debugging": "Diagnose a project issue",
  "ai.draft.example.debugging.idea": "Find the most likely cause of the slow build. List the evidence and how to verify it. Diagnose only; do not edit code.",
  "ai.draft.example.debugging.tip": "For a coding agent, specify which files it can read and whether it can run commands.",
  "ai.draft.example.research": "Research and compare",
  "ai.draft.example.research.idea": "Compare two versions of this library. Recommend one based on compatibility and migration cost. Cite the official release notes.",
  "ai.draft.example.research.tip": "Name the exact versions. Paste a trusted source and a key excerpt if you have one, or let the prompt say how to verify the facts.",
  "ai.draft.reuseTip": "Want to reuse this? Say which inputs will change each time. Once you have a draft, choose \u201C{action}.\u201D",
  "ai.draft.executorField": "What the AI using this prompt can do (optional)",
  "ai.draft.executorExample": "e.g. Coding agent that can read files but not edit them; or a plain chat AI with no web or file access.",
  "ai.draft.executorHelp": "Tell the drafter what kind of AI will run your final prompt. This shapes the generated instructions (for example, keeping them read-only or avoiding web/tool steps); leave blank for a plain chat AI. This only affects prompt wording\u2014it does not change models or grant permissions.",
  "ai.draft.answer": "Choose an option or enter your own answer",
  "ai.draft.generateDirect": "Generate directly",
  "ai.draft.generateSmart": "Smart draft",
  "ai.draft.generating": "Drafting your prompt\u2026",
  "ai.draft.promptHeading": "What do you want the AI to help you accomplish?",
  "ai.draft.resumeLast": "Resume last draft",
  "ai.draft.startNew": "Start from a new idea",
  "ai.draft.noChatIdentity": "Chat identity is not ready. Draft workspace is unavailable for this view.",
  "ai.draft.newConfirmTitle": "Start from a new idea?",
  "ai.draft.newConfirmMessage": "This will discard the current chat's unfinished draft and cannot be undone.",
  "ai.draft.newConfirmOk": "Discard & start new",
  "ai.draft.abandon": "Discard draft",
  "ai.draft.abandonTitle": "Discard this draft?",
  "ai.draft.abandonMessage": "This clears only this chat's draft and does not affect other chats.",
  "ai.draft.abandonConfirm": "Discard",
  "ai.draft.contextToggle": "Add context",
  "ai.draft.contextIntro": "Everything below is optional. Skip it to draft right away, or add details to tailor the prompt.",
  "ai.draft.executorChip": "Executor",
  "ai.draft.referencesChip": "References",
  "ai.draft.refPurposeLabel": "Reference purpose",
  "ai.draft.refPurpose.background": "Background",
  "ai.draft.refPurpose.fact": "Fact",
  "ai.draft.refPurpose.style": "Style",
  "ai.draft.refPurpose.spec": "Spec",
  "ai.draft.sourceLead": "Lead, unverified",
  "ai.draft.receiverLabel": "Receiver",
  "ai.draft.receiverProbing": "Checking target\u2026",
  "ai.draft.receiverSelect": "Choose receiver",
  "ai.draft.receiverRecheck": "Recheck",
  "ai.draft.receiverNotConfigured": "No explicit provider and model selected",
  "ai.draft.receiverSettingsHint": "Choose an explicit provider and model. Returning here keeps your draft and never auto-sends.",
  "ai.draft.stepQuestions": "Clarification",
  "ai.draft.stepCheckpoint": "Checkpoint",
  "ai.draft.stepStopped": "Exploration paused",
  "ai.draft.roundLabel": "Round {round}",
  "ai.draft.roundsCompletedLabel": "{round} rounds completed",
  "ai.draft.currentBrief": "Current brief",
  "ai.draft.briefUnderstanding": "Current understanding",
  "ai.draft.briefBasisEdited": "Generation-time understanding (body edited, not re-checked)",
  "ai.draft.status.pendingAnalysis": "Pending analysis",
  "ai.draft.status.diverged": "Brief updated (diverged from draft)",
  "ai.draft.status.tainted": "Summary needs rebuild",
  "ai.draft.stage.explore": "Explore",
  "ai.draft.stage.decide": "Decide",
  "ai.draft.stage.plan": "Plan",
  "ai.draft.stage.execute": "Execute",
  "ai.draft.attention": "Needs your attention",
  "ai.draft.confirmed": "Confirmed by you",
  "ai.draft.confirmedEmpty": "No explicit user confirmations yet (model inferences are never marked confirmed).",
  "ai.draft.assumptionsAndMissing": "Assumptions & missing inputs",
  "ai.draft.itemKind.quote": "Quote",
  "ai.draft.itemKind.preference": "Preference",
  "ai.draft.itemKind.inference": "Inference",
  "ai.draft.itemKind.suggestion": "Suggestion",
  "ai.draft.itemKind.assumption": "Assumption",
  "ai.draft.itemKind.pending": "Pending",
  "ai.draft.itemKind.rejectionProposal": "Rejection proposal",
  "ai.draft.conflictReadonly": "Possible write action under read-only constraint: ",
  "ai.draft.conflictOffline": "Possible network/sync action under offline constraint: ",
  "ai.draft.hardRequirementDeleted": "Confirmed hard requirement not found in body: ",
  "ai.draft.reviewNeeded": "Needs review",
  "ai.draft.continueExplore": "Continue exploring",
  "ai.draft.abandonExplore": "Discard exploration",
  "ai.draft.exploreNotice": "Submitting answers may generate a new draft once requirements are clear. Exploring itself keeps your current draft.",
  "ai.draft.reviseNotice": "Adjusting your existing draft. Submitting answers may generate a new draft once ready.",
  "ai.draft.initialNotice": "Submitting answers may generate a draft directly once ready, or generate anytime with the current brief.",
  "ai.draft.checkpointOpenQuestions": "Open decisions remaining (expanded only if you continue):",
  "ai.draft.viewOldDraft": "View previous draft",
  "ai.draft.exitOldDraft": "Back to current step",
  "ai.draft.generateFromNewBrief": "Generate from updated brief",
  "ai.draft.adoptOldDraft": "Keep editing this previous draft",
  "ai.draft.oldDraftBanner": "Viewing previous draft (read-only). Generated from earlier requirements; does not undo new corrections.",
  "ai.draft.oldDraftGoal": "Previous goal",
  "ai.draft.currentGoal": "Current goal",
  "ai.draft.history": "History",
  "ai.draft.historyOther": "Other requirement records",
  "ai.draft.historyOriginal": "Original",
  "ai.draft.historyStatus.superseded": "Superseded",
  "ai.draft.historyStatus.needsReview": "Needs review",
  "ai.draft.historyStatus.undone": "Undone",
  "ai.draft.historyStatus.revoked": "Revoked",
  "ai.draft.editAnswer": "Edit answer",
  "ai.draft.correctBrief": "Correct brief",
  "ai.draft.correctTarget": "Item to correct",
  "ai.draft.correctQuote": "Exact quote to replace (optional; blank replaces whole item)",
  "ai.draft.correctText": "Correction",
  "ai.draft.correctImpactTitle": "Potential impact after submitting:",
  "ai.draft.correctImpactAffected": "Linked items needing review",
  "ai.draft.correctImpactSubsequent": "Subsequent answers (round count preserved)",
  "ai.draft.correctImpactDiverge": "Will diverge from the current draft; you can still view the old draft.",
  "ai.draft.correctSubmit": "Submit correction",
  "ai.draft.correctCancel": "Cancel",
  "ai.draft.overwriteTitle": "A new draft is ready. Replace your edited draft?",
  "ai.draft.overwriteCurrent": "Current edited draft",
  "ai.draft.overwriteCandidate": "New generated draft",
  "ai.draft.overwriteKeep": "Keep my edits",
  "ai.draft.overwriteConfirm": "Replace with new draft",
  "ai.draft.feedbackPlaceholder": "Tell AI how you want to adjust this draft\u2026",
  "ai.draft.reviseAction": "Revise",
  "ai.draft.moreActions": "More",
  "ai.draft.regenerate": "Regenerate",
  "ai.draft.regenerateOverwriteNote": "Regenerating rewrites from the current brief and may drop manual edits; use Revise to keep wording.",
  "ai.draft.viewReport": "View report",
  "ai.draft.abandonRevise": "Discard revision",
  "ai.draft.compareToggle": "Compare changes",
  "ai.draft.compareBefore": "Before revision",
  "ai.draft.compareAfter": "Current draft",
  "ai.draft.undoRevision": "Undo revision",
  "ai.draft.undoConfirmTitle": "Undo revision and discard manual edits?",
  "ai.draft.undoConfirmMessage": "Restores the previous draft, basis, and unsubmitted feedback. Revoked authorizations and tightened restrictions stay enforced.",
  "ai.draft.undoConfirmOk": "Undo",
  "ai.draft.reviewBeforeResubmit": "Inputs, receiver, or authorization changed. Review before submitting again.",
  "ai.draft.applyBlockedTitle": "Blocked by active hard constraints; composer was not changed",
  "ai.draft.applyEditBody": "Edit draft",
  "ai.draft.applyReason.draftChanged": "Composer text changed",
  "ai.draft.applyReason.revChanged": "Composer revision changed (even with identical text)",
  "ai.draft.applyReason.entryRemounted": "Composer remounted or ownership changed",
  "ai.draft.applyReason.inlineRefsRemoved": "Overwriting removes inline references or command chips",
  "ai.draft.applyReason.approvalStale": "Previous confirmation is stale; review the latest composer text",
  "ai.draft.applyUnconfirmed": "Write was requested, but the host provides no attributable receipt. Verify the composer; your draft is kept and will not auto-overwrite or send.",
  "ai.draft.applyVerifying": "Verifying write result\u2026",
  "ai.draft.applyRejected": "Could not safely write to the composer; your draft is kept.",
  "ai.draft.applyDismiss": "Dismiss",
  "ai.draft.rule.readonlyWrite": "A write, edit, or delete action conflicts with an active read-only constraint.",
  "ai.draft.rule.offlineNetwork": "A network, upload, or sync action conflicts with an active offline constraint.",
  "ai.draft.rule.rejectedPath": "The text revives an explicitly rejected option or path.",
  "ai.draft.rule.placeholderMissing": "A required {{variable}} placeholder is missing.",
  "ai.draft.rule.commandMissing": "A required command literal is missing.",
  "ai.draft.rule.pathMissing": "A required file path literal is missing.",
  "ai.draft.rule.codeMissing": "A required code literal is missing.",
  "ai.draft.recommended": "Recommended",
  "ai.draft.checkpointMessage": "Completed {round} rounds with open questions remaining.",
  "ai.draft.checkpointHint": "You can generate now with the current brief, or continue clarifying.",
  "ai.draft.stoppedHint": "No further clarification questions right now. You can generate the prompt directly.",
  "ai.draft.generateNow": "Generate with current brief",
  "ai.draft.continueClarify": "Continue",
  "ai.draft.warnings": "Review notes",
  "ai.draft.warning.hardConstraintParaphrased": "A hard constraint may have been paraphrased. Verify against your requirement.",
  "ai.draft.warning.quoteSummaryPolarityMismatch": "The quote and summary polarity may conflict. Please review.",
  "ai.draft.warning.materialSelfClaimedConfirmation": "Reference material claims confirmation; it was not treated as user-confirmed.",
  "ai.draft.warning.unverifiedInferenceUpgrade": "An unverified inference was kept as an understanding. Confirm if needed.",
  "ai.draft.pageBudgetExceeded": "Drafts kept on this page reached the 20 MiB limit. Discard an unneeded draft first.",
  "ai.draft.error.notConfigured": "Select an explicit provider and model before drafting.",
  "ai.draft.error.targetStale": "The target receiver changed. Recheck before submitting.",
  "ai.draft.error.versionIncompatible": "Host endpoint is incompatible or retired. No draft request was sent.",
  "ai.draft.error.inputLimit": "Input exceeds the allowed limit. Trim it and try again.",
  "ai.draft.error.invalidInput": "Input format is invalid. Check your input and try again.",
  "ai.draft.error.quoteNotFound": "That quote was not found in the original text. Check and retry.",
  "ai.draft.error.hardConflict": "This previous draft conflicts with active hard constraints and cannot be adopted directly.",
  "ai.draft.error.reauthRequired": "This content depends on revoked authorization and cannot be used right now.",
  "ai.draft.error.busy": "Finish or resolve the active request or overwrite confirmation first.",
  "ai.draft.result": "Prompt draft",
  "ai.draft.understanding": "Goal and deliverable used for this draft",
  "ai.draft.useSuggestion": "Use as revision feedback",
  "ai.draft.assumptions": "Assumptions used in this draft",
  "ai.draft.missingInputs": "Needed before execution",
  "ai.draft.toVerify": "To verify",
  "ai.draft.query": "Search the web for background (optional)",
  "ai.draft.queryHint": "Unsure about a library, version, or public topic? Look up a few web snippets to use as background leads while drafting (marked \u201CLead, unverified\u201D). Only these keywords are sent to search\u2014never your idea or references.",
  "ai.draft.queryPlaceholder": "Enter keywords to look up, e.g. React 19 migration notes",
  "ai.draft.search": "Search",
  "ai.draft.searching": "Looking up sources\u2026",
  "ai.draft.sources": "Search sources",
  "ai.draft.references": "Paste reference material (optional)",
  "ai.draft.referencesHelp": "Paste background, facts, style samples, or specs you want the prompt to build on, and pick a purpose for each. The drafter incorporates them accordingly; links are not fetched automatically and are never sent to web search.",
  "ai.draft.refPlaceholder": "Paste background notes, a doc excerpt, a style sample, or exact requirements\u2026",
  "ai.draft.refAdd": "Add reference",
  "ai.draft.refRemove": "Remove",
  "ai.draft.refCount": "{used} / {limit} chars",
  "ai.draft.chatTitle": "Reference sent messages from this chat (optional, off by default)",
  "ai.draft.chatChip": "Chat refs",
  "ai.draft.chatHint": "If you already have a conversation in this chat, pick specific sent messages to give the drafter that context. Nothing is read unless you confirm, and later messages are never auto-added. Skip this in a new chat.",
  "ai.draft.chatPreviewOpen": "Pick sent messages",
  "ai.draft.chatChange": "Change selection",
  "ai.draft.chatRefresh": "Reload",
  "ai.draft.chatConfirm": "Use selected messages",
  "ai.draft.chatCancel": "Cancel",
  "ai.draft.chatRevoke": "Remove references",
  "ai.draft.chatRemoveOne": "Exclude",
  "ai.draft.chatReferenced": "Referenced chat (not confirmed requirements)",
  "ai.draft.chatRole.user": "User",
  "ai.draft.chatRole.assistant": "Assistant",
  "ai.draft.chatEmpty": "No sent messages in this chat yet (unsent text in the input box doesn't count). To add background text, paste it under \u201CPaste reference material\u201D above.",
  "ai.draft.chatUnavailable.noService": "Reading chat history isn't available here. Paste references above instead.",
  "ai.draft.chatUnavailable.noSession": "This chat isn't ready yet. Paste references above instead.",
  "ai.draft.chatUnavailable.ownershipMismatch": "Chat changed or couldn't be verified, so the previous preview was cleared. Reload or paste references above.",
  "ai.draft.chatUnavailable.bindingError": "Couldn't read messages from this chat (unavailable or not loaded yet). Paste references above instead.",
  "ai.draft.chatUnavailable.subscribeError": "Couldn't stay in sync with this chat, so referencing is turned off. Paste references above instead.",
  "ai.draft.chatUnavailable.unreadableSnapshot": "Messages in this chat couldn't be read reliably. Paste references above instead.",
  "ai.draft.chatScopeNote": "Showing loaded text messages only ({total} items checked, {excluded} system, non-text, or unfinished items skipped).",
  "ai.draft.chatNonTextSkipped": " (images, tool calls, and other non-text parts inside messages were skipped)",
  "ai.draft.chatCharCount": "{count} chars",
  "ai.draft.chatNewerNotice": "New messages were sent in this chat and were not added automatically. Click Reload if you want to include them.",
  "ai.draft.chatOverLimitItem": "Exceeds the {limit}-char per-fragment limit; not truncated and cannot be selected. Paste a shorter excerpt manually if needed.",
  "ai.draft.chatOverLimitCount": "{count} message(s) exceed the fragment limit and cannot be selected (never truncated).",
  "ai.draft.chatNeedReceiver": "Select an explicit receiver below before confirming chat references.",
  "ai.draft.chatNeedSelection": "Select at least one message within the limit.",
  "ai.draft.chatRevokedNotice": "This chat will no longer be referenced. Content already sent cannot be recalled.",
  "ai.draft.reauthTitle": "Re-authorize content before sending",
  "ai.draft.reauthHint": "References were revoked or the receiver changed. This text stays local until you edit it or explicitly authorize only the visible draft below. Removed references are never restored.",
  "ai.draft.reauthExcludedSummary": "Excluded {chat} chat reference(s) and {evidence} derived evidence item(s)",
  "ai.draft.reauthBriefExcluded": "previous brief excluded in full",
  "ai.draft.reauthBodyLabel": "Visible draft to send (editable)",
  "ai.draft.reauthCancel": "Cancel, do not send",
  "ai.draft.reauthConfirm": "Authorize visible draft only",
  "ai.draft.reauthConfirmContinue": "Authorize & continue",
  "ai.draft.searchUnavailable": "Host search is unavailable. Add references or continue drafting.",
  "ai.draft.searchEmpty": "No usable sources found. Try different keywords or continue drafting.",
  "ai.draft.searchFailed": "Search failed. Try again or continue drafting.",
  "ai.draft.backToResult": "Back to draft",
  "ai.draft.checkStale": "The last check was for an earlier draft.",
  "ai.draft.currentComposer": "Current composer text",
  "ai.draft.keepEditing": "Back to editing",
  "ai.draft.replace": "Replace composer text",
  "ai.draft.confirmCurrent": "Review latest text",
  "ai.tryTemplate": "Try template",
  "ai.suggestions": "Optional additions",
  "ai.draftChanged": "The draft changed. Run optimization again before applying.",
  "ai.missingVariables": "Variables missing from the result",
  "list.preview": "Prompt preview",
  "list.reconfirm": "Review the content below and confirm again.",
  "list.reviewDraft": "Current draft",
  "list.emptyDraft": "(Empty draft)",
  "list.reviewBody": "Prompt to use",
  "list.reviewAttachments": "Attachments: ",
  "list.checkAttachments": "Check the composer\u2019s attachment list before sending.",
  "list.recent": "Recently used",
  "list.moreActions": "More actions",
  "list.fillInsert": "Fill and insert",
  "list.checking": "Checking prompt\u2026",
  "list.missingBeforeInsert": "That prompt no longer exists. Your draft was not changed.",
  "list.verifyFailed": "Could not verify the prompt. Your draft was not changed. Try again.",
  "list.usageFailed": "Prompt applied, but usage could not be recorded.",
  "vars.preview": "Filled preview",
  "settings.shortcuts": "Composer and shortcuts",
  "settings.storage": "Library and storage",
  "settings.advanced": "Advanced",
  "settings.appearanceLabel": "Icon and text",
  "settings.appearanceIcon": "Icon only",
  "settings.appearanceHidden": "Hidden",
  "manager.skill.preview": "Preview SKILL.md",
  "manager.skill.backToSelection": "Back to selection",
  "vars.hint": "Each {{name}} below is substituted when inserted",
  "vars.fill": "Fill in",
  "vars.cancel": "Cancel",
  "vars.remembered": "Filled with values from last time",
  "vars.rememberTemplate": "Remember these values for this template",
  "vars.restoreDefaults": "Restore defaults",
  "vars.memoryFailed": "Could not update remembered values. Try again.",
  "vars.continueWithoutMemory": "Continue with current values",
  "error.insert": "Could not apply the prompt. Check the draft and try again.",
  "error.load": "Failed to load prompts",
  "error.use": "Failed to record usage",
  "error.noPrompt": "That prompt no longer exists",
  "ai.button": "AI polish",
  "ai.tip": "Open AI actions",
  "ai.empty": "Enter a prompt to polish, check or turn it into a template.",
  "ai.unavailable": "AI unavailable: no usable model configured",
  "ai.polishing": "Calling AI\u2026",
  "ai.result": "AI polish result",
  "ai.original": "Original",
  "ai.polished": "Polished",
  "ai.apply": "Apply to composer",
  "ai.copy": "Copy",
  "ai.copied": "Copied",
  "ai.copyFail": "Copy failed",
  "ai.close": "Close",
  "ai.cancelRequest": "Cancel request",
  "ai.elapsed": "{seconds}s elapsed",
  "ai.retry": "Retry",
  "ai.fail": "AI call failed",
  "ai.timeout": "The AI request timed out, please retry later",
  // ── T3: localized copy for the host AI error codes (keys map 1:1 to the enum in
  //    src/host/ai-errors.ts; the host ships no user-facing copy). Unknown/new codes fall back to ai.fail.
  "ai.code.noLlm": "AI unavailable: no model capability is configured",
  "ai.code.route": "No usable model route \u2014 please check the model settings",
  "ai.code.timeout": "The model timed out. Try again later or switch models in Settings.",
  "ai.code.emptyOutput": "The model returned an empty result, please retry",
  "ai.code.parse": "The model output was not valid content, please retry",
  "ai.code.schemaMismatch": "The result failed format or content checks. Try again.",
  // T7-7: probe-specific timeout copy — must stay distinguishable from "ai.timeout".
  "ai.probeTimeout": "Timed out probing for available models, please check the model settings or network and retry",
  "ai.refine": "Enhance as template",
  "ai.refining": "Refining\u2026",
  "ai.refined": "Template draft",
  "ai.finalTemplate": "Final template",
  "ai.editTemplate": "Edit body",
  "ai.viewFinalTemplate": "View final template",
  "vars.unfilled": "Unfilled variables",
  "vars.applyWithPlaceholders": "Apply with placeholders",
  "ai.entryDetails": "Library entry details",
  "ai.fieldTitle": "Title",
  "ai.fieldTags": "Tags",
  "ai.fieldSummary": "Summary",
  "ai.save": "Save to library",
  "ai.saving": "Saving\u2026",
  "ai.saved": "Saved to library",
  "ai.saveFail": "Failed to save to library",
  "ai.writeBackFail": "The original was saved, but writing back the refined draft failed",
  "ai.retryWriteBack": "Retry write-back",
  "ai.sameAsOriginal": "The refined draft matches the original \u2014 nothing to toggle",
  "ai.evicted": "Saved to library; older prompts were evicted past the limit",
  "ai.toggleMoved": "The original/refined compare and toggle now live on the manager's detail page",
  "ai.mayAddVars": "Polishing may add {{variable}} placeholders to the body (you can fill and preview them before applying)",
  // ── P6: manager panel (list / detail / §4.4 side-by-side)──────────────
  "list.manage": "Manage",
  "list.saveDraft": "Save current draft as prompt",
  // Capture entry B: the button floating above a chat selection.
  "selection.save": "Save as prompt",
  "manager.title": "Prompt manager",
  "manager.close": "Close",
  "manager.tab.list": "List",
  "manager.tab.tags": "Tags",
  "manager.tab.trash": "Trash",
  "manager.tab.transfer": "Backup & restore",
  "manager.list.new": "New",
  "manager.list.search": "Search prompts",
  "manager.list.searchPlaceholder": "Search title, body or tags",
  "manager.list.sort": "Sort",
  "manager.list.sortDefault": "Default",
  "manager.list.sortUpdated": "Recently updated",
  "manager.list.sortUsed": "Most used",
  "manager.list.sortCreated": "Recently created",
  "manager.list.tagFilter": "Tag filter",
  "manager.list.allTags": "All tags",
  "manager.list.tagsFailed": "Failed to load tags",
  "manager.list.usage": "Uses",
  "manager.list.edit": "Edit",
  "manager.list.delete": "Delete",
  "manager.list.deleted": "Moved to trash",
  "manager.list.evicted": "Saved; older prompts were evicted past the limit",
  "manager.edit.newTitle": "New prompt",
  "manager.edit.editTitle": "Edit prompt",
  "manager.edit.title": "Title",
  "manager.edit.body": "Body",
  "manager.edit.tags": "Tags",
  "manager.edit.summary": "Summary",
  "manager.edit.tagsPlaceholder": "Comma separated, e.g. writing, translation",
  "manager.edit.bodyRequired": "Body must not be empty",
  "manager.edit.save": "Save",
  "manager.edit.saving": "Saving\u2026",
  "manager.edit.saved": "Saved",
  "manager.edit.back": "Back to list",
  // R59 (F-5): neutral wording — the host does not record which body is the original.
  "manager.compare.title": "Two bodies",
  "manager.compare.current": "Current body",
  "manager.compare.counterpart": "The other body",
  "manager.compare.toggle": "Swap the two bodies",
  "manager.compare.saveBeforeToggle": "Save your changes before swapping the bodies.",
  "manager.compare.toggling": "Swapping\u2026",
  "manager.compare.unknownDirection": "The host does not record which body is the original, so both are shown side by side; swapping exchanges them.",
  // P7 T4 (root fix for I-1): the direction is persisted per prompt (pl:refined-dir:<id>), so a known direction is labelled as such.
  "manager.compare.original": "Original",
  "manager.compare.refined": "Refined draft",
  "manager.compare.directionPersisted": "The direction is recorded with this prompt: close the panel and reopen it and the labels stay the same.",
  // ── P6 T4: tags / trash / shared confirm / pre-eviction confirmation ─────
  "manager.tags.empty": "No tags yet",
  "manager.tags.usage": "Uses",
  "manager.tags.rename": "Rename",
  "manager.tags.renameSave": "Save",
  "manager.tags.renameCancel": "Cancel",
  "manager.tags.delete": "Delete",
  "manager.tags.inUseBefore": "This tag is used by",
  "manager.tags.inUseAfter": "prompts and cannot be deleted (same semantics as the host 400)",
  "manager.tags.renamed": "Tag renamed",
  "manager.tags.deleted": "Tag deleted",
  "manager.tags.renameFailed": "Failed to rename the tag",
  "manager.tags.deleteFailed": "Failed to delete the tag",
  "manager.tags.clean": "Clean unused tags",
  "manager.tags.cleaned": "Unused tags cleaned:",
  "manager.tags.cleanNone": "No unused tags to clean",
  "manager.tags.cleanFailed": "These tags could not be cleaned:",
  "manager.tags.loadFailed": "Failed to load tags",
  "manager.trash.empty": "The trash is empty",
  "manager.trash.deletedAt": "Deleted",
  "manager.trash.usage": "Uses",
  "manager.trash.restore": "Restore",
  "manager.trash.restored": "Restored",
  "manager.trash.restoreFailed": "Failed to restore",
  "manager.trash.purge": "Delete forever",
  "manager.trash.purged": "Deleted forever",
  "manager.trash.purgeFailed": "Failed to delete forever",
  "manager.trash.emptyAll": "Empty trash",
  "manager.trash.emptied": "Trash emptied",
  "manager.trash.emptyFailed": "Failed to empty the trash",
  "manager.trash.loadFailed": "Failed to load the trash",
  // Shared confirm dialog (confirm.ts#requestConfirm; labels are keys translated at the render point)
  "manager.confirm.confirm": "Confirm",
  "manager.confirm.cancel": "Cancel",
  "manager.confirm.purgeTitle": "Delete forever",
  "manager.confirm.purgeMessage": "This cannot be undone. Continue?",
  "manager.confirm.emptyTitle": "Empty trash",
  "manager.confirm.emptyMessage": "Every prompt in the trash will be permanently deleted and cannot be recovered.",
  // 4.4 pre-eviction confirmation (client-side pre-check, raised by capture.ts)
  "manager.evict.title": "Library limit reached",
  "manager.evict.message": "Saving now deletes these older prompts outright (no trash, unrecoverable):",
  "manager.evict.confirm": "Save anyway",
  "manager.evict.cancel": "Cancel",
  "error.save": "Failed to save",
  "error.create": "Failed to create",
  "error.delete": "Failed to delete",
  "error.rollbackNoSource": "This prompt has no original to toggle",
  // ── P6 T5: import / export (D5 / 4.3)────────────────────────────────────
  "transfer.tooLarge": "The backup file or import request exceeds 5 MiB. Import was cancelled.",
  "transfer.badJson": "The backup file is not valid JSON",
  "manager.transfer.export": "Export backup",
  "manager.transfer.exporting": "Exporting\u2026",
  "manager.transfer.exportUnavailable": "This host exposes no directory picker, so exporting is unavailable",
  "manager.transfer.exported": "Backup written to",
  "manager.transfer.prompts": "Prompts",
  "manager.transfer.tags": "Tags",
  "manager.transfer.exportFailed": "Export failed",
  "manager.transfer.import": "Choose a backup file\u2026",
  "manager.transfer.readFailed": "Failed to read the selected file",
  "manager.transfer.importFailed": "Import failed",
  "manager.transfer.noStats": "The host preview response carries no counts",
  "manager.transfer.previewAdded": "Added",
  "manager.transfer.previewOverwritten": "Overwritten",
  "manager.transfer.previewTotal": "Total",
  "manager.transfer.overwriteWarning": "Prompts sharing an id will be overwritten, and this cannot be undone.",
  "manager.transfer.cancel": "Cancel",
  "manager.transfer.confirm": "Confirm import",
  "manager.transfer.importing": "Importing\u2026",
  "manager.transfer.imported": "Import finished",
  "manager.transfer.countsFailed": "The import finished, but reading the current prompt count failed",
  "manager.transfer.overLimitBefore": "This import covered",
  "manager.transfer.overLimitMid": "prompts; the library now holds",
  "manager.transfer.overLimitAfter": "prompts, above the limit of",
  "manager.transfer.overLimitNote": "prompts. The import evicted nothing \u2014 eviction only happens on later creates.",
  // ── P7 T2: skill export (spec 7.6 / acceptance 15, 17)────────────────────
  "manager.skill.open": "Export as skill",
  "manager.skill.title": "Export as skills",
  "manager.skill.back": "Back to the manager",
  "manager.skill.hint": "Tick prompts, fill names & descriptions with AI per item, then export them as official DSH skills (written to skills/<name>/SKILL.md and picked up by the host right away).",
  "manager.skill.selectAll": "Select all",
  "manager.skill.selectNone": "Clear selection",
  "manager.skill.tagFilter": "Filter by tag",
  "manager.skill.allTags": "All tags",
  "manager.skill.selected": "Selected",
  "manager.skill.nameLabel": "Skill name",
  "manager.skill.nameLocked": "locked: keeps the exported skill folder name",
  "manager.skill.aiNameIgnored": "the AI name is only a suggestion and will not rename the folder",
  "manager.skill.describe": "Fill names & descriptions with AI",
  "manager.skill.describing": "Filling\u2026",
  "manager.skill.export": "Start export",
  "manager.skill.exporting": "Exporting\u2026",
  "manager.skill.loadFailed": "Failed to load prompts",
  "manager.skill.empty": "No prompts to export",
  "manager.skill.nameMissing": 'This prompt has no skill name yet: run "fill names & descriptions with AI" first (or export it once)',
  "manager.skill.nameInvalid": "Invalid skill name: it must kebab-case into lowercase kebab (letters, digits, hyphens only)",
  "manager.skill.descMissing": "Summary, AI description, first body line and title are all empty \u2014 the host will refuse the export",
  "manager.skill.describeFailed": "AI completion failed",
  "manager.skill.exportFailed": "Export failed",
  "manager.skill.pathMissing": "The host returned no target path (contract drift); this item is reported as failed",
  "manager.skill.conflictTitle": "A skill folder with this name already exists",
  "manager.skill.conflictMessage": "This skill may belong to a different prompt or have been written by hand. Exporting will overwrite SKILL.md and assign the skill to this prompt.",
  "manager.skill.summary": "Export result",
  "manager.skill.summaryOk": "Succeeded",
  "manager.skill.summaryFailed": "Failed",
  "manager.skill.summaryDeclined": "Skipped",
  "manager.skill.target": "Target file",
  "manager.skill.declined": "Skipped (the overwrite was not confirmed)",
  "manager.skill.badgeExported": "Exported as skill",
  "manager.skill.badgeStale": "Skill is out of date",
  "manager.skill.reExport": "Re-export",
  "manager.skill.reExporting": "Re-exporting\u2026",
  "manager.skill.reExported": "Re-exported (overwrote the same folder, no new folder created)",
  "sidebar.entry.title": "Prompts",
  "sidebar.entry.tip": "Open the prompt manager",
  // ── P8 T4: settings page (acceptance 12 / half of 19)─────────────────────
  // Seat name (the settings nav row) and the in-page title; the label is a thunk, so the nav row
  // follows a locale switch with no re-registration.
  "settings.nav": "Prompt Enhancer",
  "settings.title": "Prompt Enhancer settings",
  "settings.saveFailed": "Failed to save the setting",
  "settings.numberInvalid": "Enter a whole number within the allowed range: ",
  "settings.ai.title": "AI model",
  "settings.ai.optimizationModel": "Model used for optimization",
  "settings.ai.provider": "Provider",
  "settings.ai.model": "Model",
  "settings.ai.auto": "Auto-discover",
  "settings.ai.loading": "Probing available models\u2026",
  "settings.ai.probeFailed": "Probing available models failed; this row keeps only the Auto-discover option:",
  "settings.ai.noModels": "The host returned no usable model; this row keeps only the Auto-discover option",
  "settings.ai.stored": "Currently saved: ",
  "settings.panelSize": "Panel width / height",
  "settings.panelWidth": "Width",
  "settings.panelHeight": "Height",
  "settings.maxPromptCount": "Storage limit",
  "settings.showComposerButton": "Library button next to the composer",
  "settings.showAIPolishButton": "AI polish button",
  "settings.hashTriggerEnabled": "# trigger suggestion overlay",
  "settings.contextRecommendEnabled": "Context suggestions",
  "settings.selectionAddEnabled": "Save selected text as a prompt",
  "settings.showSidebarButton": "Sidebar entry"
};

// src/client/components/TemplateVariablesDialog.tsx
var import_jsx_runtime5 = require("react/jsx-runtime");
var NO_VARIABLES = [];
function hostLanguage() {
  if (typeof document !== "undefined" && document.documentElement.lang !== "") {
    return document.documentElement.lang;
  }
  if (typeof navigator !== "undefined" && navigator.language !== "") return navigator.language;
  return "en";
}
function fallbackTranslate() {
  const dict = hostLanguage().toLowerCase().startsWith("zh") ? zh : en;
  return (key) => dict[key] ?? key;
}
function TemplateVariablesDialog({
  body,
  variables = NO_VARIABLES,
  onCancel,
  onFilled,
  onConfirm,
  confirmLabel,
  applyNotice,
  applying = false,
  panelSize,
  confirmUnfilled = false,
  promptId,
  focusVariable,
  t
}) {
  const tr = t ?? fallbackTranslate();
  const expanded = panelSize?.height !== void 0;
  const names = React.useMemo(() => parseVariables(body), [body]);
  const focusedName = focusVariable && names.includes(focusVariable) ? focusVariable : names[0];
  const configured = new Map(variables.map((variable) => [variable.name, variable]));
  const [values, setValues] = React.useState({});
  const filledValues = { ...initialTemplateValues(body, variables), ...values };
  const [remembered, setRemembered] = React.useState(false);
  const [rememberValues, setRememberValues] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [saveFailed, setSaveFailed] = React.useState(false);
  const locked = saving || applying;
  const restoreDefaults = React.useRef(false);
  const savingRef = React.useRef(false);
  const active = React.useRef(false);
  const latestOnFilled = React.useRef(onFilled);
  const savedMemory = React.useRef(null);
  const memoryKey = promptId === void 0 ? void 0 : templateMemoryKey(promptId);
  React.useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  React.useLayoutEffect(() => {
    latestOnFilled.current = onFilled;
  }, [onFilled]);
  React.useEffect(() => {
    if (!memoryKey) return;
    let alive = true;
    api.getMeta(memoryKey).then(
      (raw) => {
        if (!alive || restoreDefaults.current || savingRef.current) return;
        const prefill = pickRemembered(body, parseMemory(raw));
        if (!Object.keys(prefill).length) return;
        setValues((previous) => ({ ...prefill, ...previous }));
        setRemembered(true);
      },
      (error) => console.warn("[prompt-enhancer] \u8BFB\u53D6\u6A21\u677F\u53D8\u91CF\u8BB0\u5FC6\u5931\u8D25", error)
    );
    return () => {
      alive = false;
    };
  }, [body, memoryKey]);
  const filled = fillTemplate(body, filledValues);
  const unfilled = unfilledVariables(names, filledValues);
  const filledNames = names.filter((name) => !unfilled.includes(name));
  const needsDecision = confirmUnfilled && unfilled.length > 0;
  const canConfirm = !!(onConfirm ?? onFilled);
  const continueWithoutMemory = () => {
    if (onConfirm) onConfirm(filled, void 0, filledNames);
    else onFilled?.(filled, filledNames);
  };
  const saveMemory = async (key, value) => {
    if (savedMemory.current?.key === key && savedMemory.current.value === value) return true;
    savingRef.current = true;
    setSaving(true);
    setSaveFailed(false);
    try {
      if (value === null) {
        await api.deleteMeta(key);
      } else {
        await api.setMeta(key, value, CLEAR_TIMEOUT_MS);
      }
      savedMemory.current = { key, value };
      return true;
    } catch (error) {
      console.warn("[prompt-enhancer] \u4FDD\u5B58\u6A21\u677F\u53D8\u91CF\u8BB0\u5FC6\u5931\u8D25", error);
      if (active.current) setSaveFailed(true);
      return false;
    } finally {
      savingRef.current = false;
      if (active.current) setSaving(false);
    }
  };
  const commit = async () => {
    if (!canConfirm || applying || savingRef.current) return;
    if (!memoryKey || !rememberValues && !restoreDefaults.current) {
      continueWithoutMemory();
      return;
    }
    const value = rememberValues ? JSON.stringify(pickRemembered(body, filledValues)) : null;
    const remember = () => saveMemory(memoryKey, value);
    if (onConfirm) onConfirm(filled, remember, filledNames);
    else if (await remember() && active.current) latestOnFilled.current?.(filled, filledNames);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
    "div",
    {
      style: {
        ...CARD,
        width: panelSize?.width ?? CARD.width,
        ...expanded ? { height: panelSize.height, maxHeight: void 0, padding: 12, overflow: "hidden" } : {}
      },
      role: "dialog",
      "aria-label": tr("vars.title"),
      children: /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("form", { "aria-busy": locked, style: expanded ? EXPANDED_FORM : FORM, onSubmit: (event) => {
        event.preventDefault();
        if (!needsDecision) void commit();
      }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { style: TITLE, children: tr("vars.title") }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { style: HINT, children: tr("vars.hint") }),
        remembered && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { style: REMEMBERED, children: tr("vars.remembered") }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { style: expanded ? EXPANDED_FIELDS : FORM, children: [
          names.map((name) => /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("label", { style: FIELD2, children: [
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { style: LABEL2, children: name }),
            configured.get(name)?.description && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { style: HINT, children: configured.get(name)?.description }),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
              "input",
              {
                type: "text",
                style: INPUT2,
                value: Object.hasOwn(filledValues, name) ? filledValues[name] : "",
                disabled: locked,
                autoFocus: name === focusedName,
                "aria-label": name,
                onChange: (ev) => {
                  const next = ev.currentTarget.value;
                  setValues((prev) => ({ ...prev, [name]: next }));
                }
              }
            )
          ] }, name)),
          unfilled.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { role: "status", style: HINT, children: [
            tr("vars.unfilled"),
            " ",
            unfilled.join(", ")
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { style: expanded ? EXPANDED_PREVIEW_FIELD : FIELD2, children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { style: TITLE, children: tr("vars.preview") }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("pre", { style: expanded ? EXPANDED_PREVIEW : PREVIEW2, tabIndex: 0, children: filled })
        ] }),
        memoryKey && canConfirm && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { style: MEMORY_ACTIONS, children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("label", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("input", { type: "checkbox", checked: rememberValues, disabled: locked, onChange: (event) => {
              setRememberValues(event.currentTarget.checked);
              setSaveFailed(false);
            } }),
            tr("vars.rememberTemplate")
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", style: GHOST, disabled: locked, onClick: () => {
            restoreDefaults.current = true;
            setValues({});
            setRememberValues(false);
            setRemembered(false);
            setSaveFailed(false);
          }, children: tr("vars.restoreDefaults") })
        ] }),
        applyNotice && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { role: "alert", style: HINT, children: applyNotice }),
        saveFailed && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { role: "alert", style: MEMORY_ACTIONS, children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { style: HINT, children: tr("vars.memoryFailed") }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", style: GHOST, disabled: locked, onClick: continueWithoutMemory, children: tr("vars.continueWithoutMemory") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { style: ACTIONS2, children: [
          canConfirm && (needsDecision ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", style: PRIMARY2, disabled: locked, onClick: () => void commit(), children: tr("vars.applyWithPlaceholders") }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "submit", style: PRIMARY2, disabled: locked, children: confirmLabel ?? tr("vars.fill") })),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", style: GHOST, disabled: saving, onClick: onCancel, children: tr("vars.cancel") })
        ] })
      ] })
    }
  );
}
var CARD = {
  ...overlayBase,
  width: "min(360px, calc(100vw - 32px))",
  boxSizing: "border-box",
  maxWidth: "100%",
  maxHeight: "min(460px, calc(100dvh - 130px))",
  overflowY: "auto",
  padding: 10,
  fontSize: 12,
  lineHeight: 1.5
};
var FORM = { display: "flex", flexDirection: "column", gap: 8 };
var TITLE = { color: TOKEN.fg, fontSize: 12, fontWeight: 600 };
var HINT = { color: TOKEN.muted, fontSize: 11 };
var REMEMBERED = { color: TOKEN.accent, fontSize: 11 };
var FIELD2 = { display: "flex", flexDirection: "column", gap: 3 };
var LABEL2 = { color: TOKEN.muted, fontSize: 11 };
var INPUT2 = {
  padding: "4px 6px",
  fontSize: 12,
  color: TOKEN.fg,
  background: "transparent",
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 6
};
var ACTIONS2 = {
  display: "flex",
  justifyContent: "flex-end",
  gap: 8,
  flexWrap: "wrap",
  flexShrink: 0,
  marginTop: 2
};
var BUTTON = {
  padding: "3px 10px",
  fontSize: 11,
  color: TOKEN.fg,
  background: "transparent",
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 6,
  cursor: "pointer"
};
var PRIMARY2 = { ...BUTTON, color: TOKEN.accent, borderColor: TOKEN.accent };
var GHOST = { ...BUTTON, color: TOKEN.muted };
var PREVIEW2 = {
  margin: 0,
  padding: 8,
  maxHeight: 150,
  overflowY: "auto",
  background: TOKEN.hover,
  borderRadius: 6,
  whiteSpace: "pre-wrap",
  overflowWrap: "anywhere",
  font: "inherit",
  lineHeight: 1.55
};
var EXPANDED_FORM = { ...FORM, height: "100%", overflowY: "auto", padding: 2, boxSizing: "border-box" };
var EXPANDED_FIELDS = {
  ...FORM,
  flex: "0 1 auto",
  minHeight: 48,
  maxHeight: "38%",
  overflowY: "auto",
  padding: 2
};
var EXPANDED_PREVIEW_FIELD = { ...FIELD2, flex: "1 0 84px", minHeight: 0 };
var EXPANDED_PREVIEW = {
  ...PREVIEW2,
  flex: "1 1 0",
  minHeight: 0,
  maxHeight: void 0,
  fontSize: 13
};
var MEMORY_ACTIONS = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 4
};

// src/client/utils/dismiss-outside.ts
function isOutside(root, target, isNode) {
  return !(root !== null && isNode(target) && root.contains(target));
}
function useDismissOnOutside(rootRef, active, onDismiss) {
  const { useEffect: useEffect16 } = hooks();
  useEffect16(() => {
    if (!active) return;
    const onPointerDown = (ev) => {
      if (!isOutside(rootRef.current, ev.target, (v) => v instanceof Node)) return;
      onDismiss();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [active, onDismiss, rootRef]);
}

// src/client/components/AIPolishButton.tsx
var import_jsx_runtime6 = require("react/jsx-runtime");
var COPIED_MS2 = 2e3;
function SparkleIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("svg", { width: "14", height: "14", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true", style: ICON, children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
    "path",
    {
      d: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z",
      stroke: "currentColor",
      strokeWidth: "1.6",
      strokeLinejoin: "round"
    }
  ) });
}
function AIPolishButton({ t, sessionId, useInput, inputActions }) {
  const input = useInput((s) => s);
  const { draft, draftRev } = input;
  const settings = useSettings();
  const [state2, dispatch] = React2.useReducer(reducePanel, void 0, initialPanelState);
  const view = selectPanelView(state2);
  const original = state2.request?.original ?? "";
  const keepVars = state2.request?.keepVars ?? false;
  const { errorKey, headerAction, waiting } = view;
  const polished = state2.result?.polished ?? "";
  const showOriginal = state2.result?.showOriginal ?? false;
  const checkOwner = state2.check?.owner;
  const reportedCheck = checkOwner === inputActions ? view.reportedCheck : void 0;
  const comparedCheck = checkOwner === inputActions ? view.comparedCheck : void 0;
  const checkApproval = view.checkApproval;
  const templateSession = state2.template;
  const saveResult = state2.save;
  const fillTarget = state2.panel.fillTarget;
  const draftChanged = state2.panel.draftChanged;
  const copyFeedback = state2.panel.copy;
  const finalTemplate = templateSession ? deriveTemplateRefinement(templateSession) : null;
  const resultBody = finalTemplate?.body ?? polished;
  const missing = missingVariables(original, polished);
  const copyLabel = (target) => (copyFeedback?.target === target ? copyFeedback.label : void 0) ?? (target === "result" ? "ai.copy" : "ai.checkCopySuggestion");
  const rootRef = React2.useRef(null);
  const triggerRef = React2.useRef(null);
  const entryGenRef = React2.useRef(0);
  const latestInputRef = React2.useRef(input);
  latestInputRef.current = input;
  const [requests] = React2.useState(() => createAIRequestLifecycle());
  const [elapsedSeconds, setElapsedSeconds] = React2.useState(0);
  const aliveRef = React2.useRef(true);
  const chatDraft = useChatDraftWorkspace(sessionId);
  const hasChatIdentity = Boolean(sessionId?.trim());
  React2.useLayoutEffect(() => {
    const gen = allocateDraftEntryGeneration();
    entryGenRef.current = gen;
    if (settings.showAIPolishButton === false) {
      hideDraftWorkspace({ restoreFocus: false });
      return;
    }
    bindDraftEntry(sessionId, gen, {
      readState: () => latestInputRef.current,
      actions: inputActions
    });
    return () => {
      unbindDraftEntry(sessionId, gen);
    };
  }, [sessionId, inputActions, settings.showAIPolishButton]);
  React2.useLayoutEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      requests.invalidate();
    };
  }, [requests]);
  React2.useEffect(() => {
    if (!waiting) return;
    const id = window.setInterval(() => {
      const seconds = requests.elapsedSeconds();
      if (seconds !== void 0) setElapsedSeconds(seconds);
    }, 1e3);
    return () => window.clearInterval(id);
  }, [requests, waiting]);
  const startRequest = (operation) => requests.start({
    ...operation,
    onStart: () => {
      setElapsedSeconds(0);
      operation.onStart();
    }
  });
  const claimed = useOverlayClaim();
  const aiWanted = panelWanted(settings.showAIPolishButton !== false, view);
  const aiVisible = aiWanted && canRender("ai", claimed);
  React2.useEffect(() => {
    if (aiWanted) claimOverlayIfFree("ai");
    else releaseOverlay("ai");
  }, [aiWanted, claimed]);
  React2.useEffect(() => () => releaseOverlay("ai"), []);
  const close = () => dispatch({ type: "close" });
  React2.useLayoutEffect(() => {
    if (checkOwner && checkOwner !== inputActions) {
      requests.cancel();
      dispatch({ type: "close" });
    }
  }, [checkOwner, inputActions, requests]);
  useDismissOnOutside(rootRef, aiVisible && view.settled, close);
  React2.useEffect(() => {
    if (copyFeedback?.label !== "ai.copied") return;
    const id = window.setTimeout(() => dispatch({ type: "copyExpired", pending: copyFeedback }), COPIED_MS2);
    return () => window.clearTimeout(id);
  }, [copyFeedback]);
  const run = (mode, source) => {
    if (source !== "composer") return;
    const snapshot2 = draft;
    if (!snapshot2.trim()) return;
    const check = mode === "check" ? startCheck({ draft: snapshot2, draftRev }) : void 0;
    const keepVariables = keepVariablesFor(snapshot2);
    const callbacks = {
      onStart: () => dispatch({
        type: "requestStart",
        mode,
        source,
        snapshot: snapshot2,
        keepVars: keepVariables,
        check: check ? { session: check, owner: inputActions } : void 0
      }),
      onError: (err) => {
        console.warn("[prompt-enhancer] AI \u4F18\u5316\u5931\u8D25", err);
        dispatch({ type: "requestFail", errorKey: aiErrorKey(err) });
      },
      onCancel: () => dispatch({ type: "requestCancel" })
    };
    if (mode === "template") {
      void startRequest({
        ...callbacks,
        request: (signal) => api.refinePrompt(snapshot2, signal),
        onSuccess: (result) => dispatch({ type: "templateCreated", session: createTemplateRefinement(snapshot2, result) })
      });
    } else if (mode === "check") {
      void startRequest({
        ...callbacks,
        request: (signal) => api.checkPrompt(snapshot2, signal),
        onSuccess: (report) => dispatch({ type: "checkEdited", edit: { type: "reported", report } })
      });
    } else {
      void startRequest({
        ...callbacks,
        request: (signal) => api.polishPrompt(snapshot2, { keepVariables }, signal),
        onSuccess: (result) => dispatch({ type: "polishDone", text: result.polished })
      });
    }
  };
  const generateCheckRevision = () => {
    if (!reportedCheck) return;
    const generation = beginCheckRevision(reportedCheck);
    if (!generation) return;
    const returnToReport = () => {
      dispatch({ type: "checkEdited", edit: { type: "returnToReport" } });
    };
    void startRequest({
      onStart: () => dispatch({ type: "checkReplaced", session: generation.session }),
      request: (signal) => api.reviseCheckedPrompt(generation.request, signal),
      onSuccess: (revision) => dispatch({ type: "checkEdited", edit: { type: "revised", revision } }),
      onError: (err) => {
        console.warn("[prompt-enhancer] \u68C0\u67E5\u6539\u7A3F\u5931\u8D25", err);
        dispatch({ type: "error", errorKey: aiErrorKey(err) });
        returnToReport();
      },
      onCancel: returnToReport
    });
  };
  const returnFocus = () => {
    triggerRef.current?.focus({ preventScroll: true });
  };
  const openNewDraft = () => {
    if (!hasChatIdentity) return;
    close();
    returnFocus();
    void startNewDraftWorkspace({
      chatId: sessionId,
      entryGeneration: entryGenRef.current,
      composerDraft: draft,
      composerSnapshot: snapshotComposerInput(sessionId, entryGenRef.current, latestInputRef.current),
      returnFocus
    }).then((result) => {
      if (!result.ok && result.reason === "budget" && aliveRef.current) {
        dispatch({ type: "requestFail", errorKey: "ai.draft.pageBudgetExceeded" });
      }
    });
  };
  const resumeDraft = () => {
    if (!hasChatIdentity) return;
    close();
    resumeDraftWorkspace({
      chatId: sessionId,
      entryGeneration: entryGenRef.current,
      returnFocus
    });
  };
  const saveDependencies = {
    create: createFromCapture,
    update: api.updatePrompt,
    seed: seedRefinedDirection,
    notify: notifyDataChanged,
    isAlive: () => aliveRef.current
  };
  const runSave = (operation) => requests.runSave(async () => {
    dispatch({ type: "saveStart" });
    const result = await operation();
    if (!result || !aliveRef.current) return;
    dispatch({ type: "saveSettled", result: result.kind === "cancelled" ? void 0 : result });
  });
  const save = () => {
    if (!templateSession || !finalTemplate?.canUse) return;
    const { original: original2, metadata } = templateSession;
    const { body, variables } = finalTemplate;
    void runSave(() => saveTemplate({ original: original2, metadata, body, variables }, saveDependencies));
  };
  const retryWriteBack = () => {
    if (saveResult?.kind !== "writeBackFailed") return;
    void runSave(() => retryTemplateWriteBack(saveResult.pending, saveDependencies));
  };
  const copy = (text, target = "result") => {
    const pending = { target };
    dispatch({ type: "copy", feedback: pending });
    void (async () => {
      let label2 = "ai.copied";
      try {
        await navigator.clipboard.writeText(text);
      } catch (err) {
        console.warn("[prompt-enhancer] \u590D\u5236\u5931\u8D25", err);
        label2 = "ai.copyFail";
      }
      if (!aliveRef.current) return;
      dispatch({ type: "copySettled", pending, label: label2 });
    })();
  };
  const copySuggestion = (finding) => copy(finding.suggestion, finding);
  const writeComposer = (text) => {
    inputActions.setDraft(text);
    dispatch({ type: "close" });
  };
  const handleApplication = (application, variable = "") => {
    switch (application.kind) {
      case "fill":
        dispatch({ type: "fillTarget", value: variable });
        break;
      case "blocked":
        dispatch({ type: "draftChanged", value: true });
        dispatch({ type: "fillTarget", value: null });
        break;
      case "apply":
        writeComposer(application.text);
        break;
    }
  };
  const resultSource = templateSession ? { kind: "template", original: templateSession.original } : { kind: "polish", original };
  const resultApplication = requestComposerApplication(resultSource, draft, { kind: "try", text: resultBody });
  const applyLabel = resultApplication.kind === "fill" ? "ai.tryTemplate" : "ai.apply";
  const tryResult = (variable = "") => handleApplication(resultApplication, variable);
  const applyFilled = (text) => {
    handleApplication(requestComposerApplication(resultSource, draft, { kind: "submit", text }));
  };
  const applyReviewedCheck = () => {
    if (!comparedCheck || !checkOwner) return;
    const result = applyCheckRevision(inputActions, {
      owner: checkOwner,
      visible: aiVisible,
      liveClaim: getOverlayClaimSnapshot(),
      baseline: comparedCheck.baseline,
      reviewed: checkApproval,
      body: comparedCheck.revision.body
    }, input);
    if (result.kind === "ignored") return;
    if (result.kind === "rejected") dispatch({ type: "error", errorKey: "error.insert" });
    else dispatch({ type: "clearError" });
    if (result.kind === "confirm") dispatch({ type: "checkEdited", edit: { type: "confirm", reviewed: result.reviewed } });
    else if (result.kind === "applied") dispatch({ type: "close" });
  };
  if (settings.showAIPolishButton === false) return null;
  const empty = draft.trim() === "";
  const busyKey = view.busyKey;
  const triggerDisabled = busyKey !== null;
  const hint = busyKey !== null ? t(busyKey) : t("ai.tip");
  const showRefined = view.showRefined;
  const showTemplateResult = view.showTemplateResult;
  const showCheckReport = view.showCheckReport;
  const showCheckRevision = view.showCheckRevision;
  const showMenu = view.showMenu;
  const reportOwner = view.reportOwner;
  const failureRetry = view.failureRetry;
  const checkStale = !!reportedCheck && needsInsertionConfirmation("overwrite", reportedCheck.baseline, input);
  const recheckTrip = recheckRoundTrip(reportOwner);
  const checkAgain = recheckTrip && recheckTrip.source === "composer" && canCheckAgain(checkStale, draft) ? () => run("check", "composer") : void 0;
  const dialogLabel = t(view.dialogLabelKey);
  const excerpt = chatDraft ? draftExcerpt(chatDraft, 20) : "";
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { ref: rootRef, style: WRAP, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
      "button",
      {
        ref: triggerRef,
        type: "button",
        style: { ...BUTTON2, cursor: triggerDisabled ? "default" : "pointer", opacity: triggerDisabled ? 0.6 : 1 },
        title: hint,
        "aria-label": t("ai.button"),
        "aria-busy": busyKey !== null,
        "aria-haspopup": "dialog",
        "aria-expanded": aiVisible,
        disabled: triggerDisabled,
        onClick: () => {
          if (aiVisible) close();
          else if (view.kind === "closed") dispatch({ type: "open" });
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(SparkleIcon, {}),
          showsLabel(settings.aiPolishButtonIconOnly) && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: t("ai.button") })
        ]
      }
    ),
    aiVisible && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { style: ANCHOR, children: fillTarget !== null ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      TemplateVariablesDialog,
      {
        body: resultBody,
        variables: finalTemplate?.variables,
        t,
        panelSize: finalTemplate ? TEMPLATE_PANEL : { width: PANEL.width },
        focusVariable: fillTarget,
        confirmUnfilled: true,
        confirmLabel: t("ai.apply"),
        onFilled: applyFilled,
        onCancel: () => dispatch({ type: "fillTarget", value: null })
      }
    ) : /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
      "div",
      {
        role: "dialog",
        "aria-label": dialogLabel,
        style: showCheckRevision ? CHECK_COMPARE_PANEL : showRefined ? TEMPLATE_PANEL : showCheckReport ? CHECK_PANEL : showMenu ? MENU_PANEL : PANEL,
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: showCheckReport ? { ...PANEL_HEADER, flexShrink: 0 } : PANEL_HEADER, children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { children: t(view.headerKey) }),
            headerAction && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", style: PANEL_BUTTON, onClick: headerAction === "cancel" ? requests.cancel : close, children: t(headerAction === "cancel" ? "ai.cancelRequest" : "ai.close") })
          ] }),
          showMenu && /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { style: MENU_ACTIONS, children: [
              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", style: empty ? DISABLED_MODE : PRIMARY_MODE, disabled: empty, onClick: () => run("polish", "composer"), children: t("ai.lightPolish") }),
              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", style: empty ? DISABLED_MODE : MENU_BUTTON, disabled: empty, onClick: () => run("check", "composer"), children: t("ai.check") }),
              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", style: empty ? DISABLED_MODE : MENU_BUTTON, disabled: empty, onClick: () => run("template", "composer"), children: t("ai.refine") }),
              !hasChatIdentity ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", style: DISABLED_MODE, disabled: true, children: t("ai.draft.title") }) : chatDraft ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
                /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("button", { type: "button", style: empty ? PRIMARY_MODE : MENU_BUTTON, onClick: resumeDraft, children: [
                  /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: t("ai.draft.resumeLast") }),
                  excerpt && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: EXCERPT, children: excerpt })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", style: MENU_BUTTON, onClick: openNewDraft, children: t("ai.draft.startNew") })
              ] }) : /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", style: empty ? PRIMARY_MODE : MENU_BUTTON, onClick: openNewDraft, children: t("ai.draft.title") })
            ] }),
            !hasChatIdentity && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: MUTED, children: t("ai.draft.noChatIdentity") }),
            empty && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: MUTED, children: t("ai.empty") })
          ] }),
          view.showDraftChanged && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { role: "alert", style: MUTED, children: t("ai.draftChanged") }),
          view.kind === "done" && missing.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { role: "alert", style: MUTED, children: [
            t("ai.missingVariables"),
            " ",
            missing.join(", ")
          ] }),
          busyKey !== null && /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { style: WAIT_STATUS, children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { role: "status", style: MUTED, children: t(busyKey) }),
            waiting && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: WAIT_ELAPSED, children: t("ai.elapsed").replace("{seconds}", String(elapsedSeconds)) })
          ] }),
          view.kind === "error" && /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { role: "alert", style: MUTED, children: t(errorKey ?? "ai.fail") }),
            failureRetry && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { style: ACTIONS, children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", style: PRIMARY, onClick: () => run(failureRetry.operation, failureRetry.source), children: t("ai.retry") }) })
          ] }),
          reportedCheck && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            PromptCheckReport,
            {
              t,
              report: reportedCheck.report,
              stale: checkStale,
              onCheckAgain: checkAgain,
              onBack: () => dispatch({ type: "checkAbandoned" }),
              onCopy: copySuggestion,
              copyLabel,
              actions: {
                kind: "composer",
                selected: reportedCheck.selected,
                error: errorKey,
                onSelect: (index, selected) => dispatch({ type: "checkEdited", edit: { type: "select", index, selected } }),
                onGenerate: generateCheckRevision
              }
            }
          ),
          comparedCheck && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            PromptCheckRevisionPanel,
            {
              t,
              original: comparedCheck.baseline.draft,
              revision: comparedCheck.revision,
              confirmation: checkApproval ? {
                draft: checkApproval.draft,
                stale: needsInsertionConfirmation("overwrite", checkApproval, input),
                onKeepEditing: () => {
                  dispatch({ type: "checkEdited", edit: { type: "keepEditing" } });
                  dispatch({ type: "clearError" });
                }
              } : void 0,
              error: errorKey,
              copyLabel: copyLabel("result"),
              canUseRevision: canUseCheckRevision(comparedCheck.revision.body),
              onEdit: (body) => {
                dispatch({ type: "checkEdited", edit: { type: "editRevision", body } });
                dispatch({ type: "copy", feedback: null });
              },
              onCopy: () => copy(comparedCheck.revision.body),
              onApply: applyReviewedCheck
            }
          ),
          view.kind === "done" && /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: HEADER, children: t("ai.result") }),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: PILLS, children: [
              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
                "button",
                {
                  type: "button",
                  style: pill(!showOriginal),
                  "aria-pressed": !showOriginal,
                  onClick: () => dispatch({ type: "showOriginal", value: false }),
                  children: t("ai.polished")
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
                "button",
                {
                  type: "button",
                  style: pill(showOriginal),
                  "aria-pressed": showOriginal,
                  onClick: () => dispatch({ type: "showOriginal", value: true }),
                  children: t("ai.original")
                }
              )
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
              "textarea",
              {
                value: showOriginal ? original : polished,
                readOnly: showOriginal,
                rows: 7,
                "aria-label": t(showOriginal ? "ai.original" : "ai.polished"),
                onChange: (ev) => dispatch({ type: "polishEdited", text: ev.target.value }),
                style: { ...TEXTAREA, opacity: showOriginal ? 0.75 : 1 }
              }
            ),
            keepVars && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: MUTED, children: t("ai.mayAddVars") }),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: ACTIONS, children: [
              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", style: PANEL_BUTTON, onClick: () => copy(polished), children: t(copyLabel("result")) }),
              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", style: PRIMARY, disabled: !resultBody.trim(), onClick: () => tryResult(), children: t(applyLabel) })
            ] })
          ] }),
          showTemplateResult && templateSession && finalTemplate && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            PromptTemplateResult,
            {
              t,
              session: templateSession,
              final: finalTemplate,
              saveResult,
              draftChanged,
              copyLabel: copyLabel("result"),
              onEdit: (edit) => dispatch({ type: "templateEdited", edit }),
              applyLabel,
              onTry: tryResult,
              onCopy: () => copy(finalTemplate.body),
              onSave: save,
              onRetryWriteBack: retryWriteBack,
              onClose: close
            }
          )
        ]
      }
    ) })
  ] });
}
var WRAP = {
  position: "relative",
  display: "inline-flex",
  alignItems: "center",
  gap: 6
};
var ICON = { display: "block", flex: "0 0 auto" };
var BUTTON2 = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  height: 24,
  padding: "0 8px",
  fontSize: 12,
  color: TOKEN.fg,
  background: "transparent",
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 6,
  cursor: "pointer"
};
var ANCHOR = {
  position: "absolute",
  bottom: "calc(100% + 6px)",
  left: 0,
  zIndex: 31,
  maxWidth: "calc(100vw - 24px)"
};
var PANEL = {
  ...overlayBase,
  display: "flex",
  flexDirection: "column",
  gap: 6,
  width: "min(390px, calc(100vw - 120px))",
  boxSizing: "border-box",
  maxHeight: "min(460px, calc(100dvh - 130px))",
  overflowY: "auto",
  padding: 12,
  fontSize: 12
};
var WAIT_STATUS = { display: "flex", flexWrap: "wrap", gap: "2px 8px", flexShrink: 0 };
var WAIT_ELAPSED = { ...MUTED, fontVariantNumeric: "tabular-nums" };
var MENU_PANEL = { ...PANEL, width: "min(260px, calc(100vw - 120px))", gap: 10 };
var MENU_ACTIONS = { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 4, flexShrink: 0 };
var EXCERPT = { display: "block", fontSize: 11, fontWeight: 400, color: TOKEN.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
var PRIMARY_MODE = { ...MENU_BUTTON, color: TOKEN.accent, background: TOKEN.hover, fontWeight: 600 };
var PANEL_HEADER = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 };
var TEMPLATE_PANEL = {
  ...PANEL,
  width: "min(520px, calc(100vw - 120px))",
  height: "min(510px, calc(100dvh - 130px))",
  maxHeight: void 0,
  overflow: "hidden",
  gap: 8
};
var CHECK_PANEL = {
  ...PANEL,
  width: TEMPLATE_PANEL.width,
  maxHeight: TEMPLATE_PANEL.height,
  overflow: "hidden",
  gap: 8
};
var CHECK_COMPARE_PANEL = {
  ...TEMPLATE_PANEL,
  width: "min(760px, calc(100vw - 120px))"
};

// src/client/components/ContextRecommendations.tsx
var React3 = __toESM(require("react"), 1);

// src/client/utils/context-recommend.ts
var RECOMMEND_LIMIT = 5;
var CONTEXT_USER_COUNT = 3;
var FRESH_MS = 30 * 24 * 60 * 60 * 1e3;
var STOP_BIGRAMS = /* @__PURE__ */ new Set([
  "\u6211\u4EEC",
  "\u4F60\u4EEC",
  "\u4ED6\u4EEC",
  "\u5979\u4EEC",
  "\u5B83\u4EEC",
  "\u53EF\u4EE5",
  "\u4EC0\u4E48",
  "\u600E\u4E48",
  "\u4E3A\u4EC0\u4E48",
  "\u8FD9\u4E2A",
  "\u90A3\u4E2A",
  "\u4E00\u4E2A",
  "\u4E0D\u662F",
  "\u6CA1\u6709",
  "\u5C31\u662F",
  "\u4F46\u662F",
  "\u56E0\u4E3A",
  "\u6240\u4EE5",
  "\u5982\u679C",
  "\u7136\u540E",
  "\u8FD9\u6837",
  "\u90A3\u6837",
  "\u5DF2\u7ECF",
  "\u8FD8\u662F",
  "\u81EA\u5DF1",
  "\u73B0\u5728",
  "\u65F6\u5019",
  "\u95EE\u9898",
  "\u77E5\u9053",
  "\u611F\u89C9",
  "\u89C9\u5F97",
  "\u4E1C\u897F",
  "\u4E8B\u60C5",
  "\u4E00\u4E0B",
  "\u771F\u7684",
  "\u53EF\u80FD",
  "\u5E94\u8BE5",
  "\u9700\u8981",
  "\u5E0C\u671B",
  "\u8BF7\u95EE",
  "\u8C22\u8C22",
  "\u5173\u4E8E",
  "\u5BF9\u4E8E",
  "\u5E2E\u6211",
  "\u6211\u60F3",
  "\u6211\u8981",
  "\u9EBB\u70E6",
  "\u4F60\u597D",
  "\u60A8\u597D",
  "\u5982\u4F55",
  "\u600E\u6837",
  "\u7ED9\u6211"
]);
function extractKeywords(text) {
  const freq = /* @__PURE__ */ new Map();
  const add = (raw) => {
    const k = raw.toLowerCase();
    if (!k || k.length < 2 || STOP_BIGRAMS.has(k)) return;
    freq.set(k, (freq.get(k) ?? 0) + 1);
  };
  for (const m of text.matchAll(/[a-zA-Z][a-zA-Z0-9_-]{1,}/g)) add(m[0]);
  const cjk = text.match(/[\u4e00-\u9fa5]{2,}/g) ?? [];
  for (const seg of cjk) for (let i = 0; i < seg.length - 1; i++) add(seg.slice(i, i + 2));
  return freq;
}
function termWeight(k) {
  if (/[\u4e00-\u9fa5]/.test(k)) return 1;
  return 1 + Math.min(2, Math.log2(k.length) / 2);
}
var USAGE_BOOST_CAP = 0.15;
function relevanceOf(p, kw) {
  const head = (p.title + " " + (p.tags?.join(" ") ?? "")).toLowerCase();
  const body = p.body.toLowerCase();
  let relevance = 0;
  for (const [k, f] of kw) {
    const w = termWeight(k);
    if (head.includes(k)) relevance += f * 2 * w;
    else if (body.includes(k)) relevance += f * w;
  }
  return relevance;
}
function scorePrompt(p, kw, now) {
  const relevance = relevanceOf(p, kw);
  if (relevance <= 0) return 0;
  const freq = p.usageCount > 0 ? Math.log(1 + p.usageCount) / Math.log(11) : 0;
  const fresh = p.lastUsedAt > 0 && now - p.lastUsedAt < FRESH_MS ? 1 : 0;
  const usage = Math.min(1, freq * 0.6 + fresh * 0.4);
  return relevance * (1 + usage * USAGE_BOOST_CAP);
}
function recentUserText(messages, count = CONTEXT_USER_COUNT) {
  if (count <= 0) return "";
  return messages.slice(-count).join("\n").trim();
}
function recommend(input) {
  if (!input.draft.trim()) return [];
  const draftKw = extractKeywords(input.draft);
  if (draftKw.size === 0) return [];
  const kw = new Map(draftKw);
  if (input.contextText) {
    for (const [k, f] of extractKeywords(input.contextText)) {
      kw.set(k, (kw.get(k) ?? 0) + f);
    }
  }
  return input.prompts.filter((x) => relevanceOf(x, draftKw) > 0).map((x) => ({ x, score: scorePrompt(x, kw, input.now) })).sort((a, b) => b.score - a.score).slice(0, RECOMMEND_LIMIT).map((hit) => hit.x);
}

// src/client/components/ContextRecommendations.tsx
var import_jsx_runtime7 = require("react/jsx-runtime");
function textOf(content) {
  let out = "";
  for (const block of content) {
    if (block.type === "text" && typeof block.text === "string") out += block.text + "\n";
  }
  return out.trim();
}
function userMessageTexts(snapshot2) {
  const nodes = snapshot2?.legacy?.nodes;
  if (nodes === void 0) return [];
  return nodes.filter((node) => node.kind === "user").map((node) => textOf(node.content ?? []));
}
function ContextRecommendations({
  session,
  useInput,
  inputActions,
  t
}) {
  const settings = useSettings();
  const input = useInput((s) => s);
  const { draft } = input;
  const chat = useConversationTargetSnapshot(session.sessionId, "chat");
  const [prompts, setPrompts] = React3.useState(null);
  const [pending, setPending] = React3.useState(null);
  const [applyFailed, setApplyFailed] = React3.useState(false);
  const load = () => {
    api.listPrompts().then(
      (list) => setPrompts(list),
      (err) => {
        console.warn("[prompt-enhancer] \u63A8\u8350\u6761\u52A0\u8F7D\u63D0\u793A\u8BCD\u5931\u8D25", err);
        setPrompts([]);
      }
    );
  };
  React3.useEffect(() => {
    load();
  }, []);
  useDataChanged(load, []);
  const hits = settings.contextRecommendEnabled ? recommend({ draft, contextText: recentUserText(userMessageTexts(chat)), prompts: prompts ?? [], now: Date.now() }) : [];
  const apply2 = (prompt, body) => {
    if (!insertPromptDraft(inputActions, input, body, "insert")) {
      setApplyFailed(true);
      return;
    }
    setApplyFailed(false);
    setPending(null);
    void api.recordUsage(prompt.id).catch((err) => {
      console.warn("[prompt-enhancer] " + t("error.use"), err);
    });
  };
  const choose = (prompt) => {
    setApplyFailed(false);
    if (needsValues(prompt.body)) setPending(prompt);
    else apply2(prompt, prompt.body);
  };
  if (pending !== null) {
    return /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { style: ROW_ANCHOR, children: /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { style: DIALOG_ANCHOR, children: /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
      TemplateVariablesDialog,
      {
        body: pending.body,
        variables: pending.variables,
        promptId: pending.id,
        t,
        applyNotice: applyFailed ? t("error.insert") : void 0,
        onCancel: () => {
          setApplyFailed(false);
          setPending(null);
        },
        onFilled: (filled) => apply2(pending, filled)
      }
    ) }) });
  }
  if (hits.length === 0) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
    "div",
    {
      role: "group",
      "aria-label": t("recommend.title"),
      style: BAR,
      "data-prompt-enhancer-recommend": hits.length,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { style: LABEL3, children: t("recommend.title") }),
        applyFailed && /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { role: "alert", style: LABEL3, children: t("error.insert") }),
        hits.map((hit) => /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
          "button",
          {
            type: "button",
            style: CHIP,
            title: hit.body,
            "aria-label": hit.title,
            onClick: () => choose(hit),
            children: clampTitle(hit.title)
          },
          hit.id
        ))
      ]
    }
  );
}
var CARD_ROW = {
  boxSizing: "border-box",
  width: "100%",
  maxWidth: "var(--dsh-composer-card-max-width, 780px)",
  margin: "0 auto"
};
var BAR = {
  ...CARD_ROW,
  display: "flex",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 6,
  padding: "0 2px 6px",
  fontSize: 12,
  color: TOKEN.muted
};
var ROW_ANCHOR = { ...CARD_ROW, position: "relative" };
var DIALOG_ANCHOR = {
  position: "absolute",
  bottom: "calc(100% + 6px)",
  left: 0,
  zIndex: 30,
  maxWidth: "calc(100vw - 24px)"
};
var LABEL3 = { flexShrink: 0, color: TOKEN.muted, fontSize: 11, fontWeight: 600 };
var CHIP = {
  maxWidth: 220,
  height: 24,
  padding: "0 10px",
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 12,
  background: "transparent",
  color: TOKEN.fg,
  font: "inherit",
  fontSize: 12,
  cursor: "pointer",
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis"
};

// src/client/components/HashSuggestOverlay.tsx
var React4 = __toESM(require("react"), 1);
var import_jsx_runtime8 = require("react/jsx-runtime");
var HASH_LIST_LIMIT = 5;
function HashSuggestOverlay({
  t,
  useInput,
  inputActions
}) {
  const input = useInput((s) => s);
  const { draft } = input;
  const settings = useSettings();
  const token = readHashToken(draft, editableTailStart(input));
  const open = token !== null;
  const tokenKey = token === null ? null : `${token.start}:${token.query}`;
  const [dismissedKey, setDismissedKey] = React4.useState(null);
  const visible = settings.hashTriggerEnabled && shouldShowSuggest({ open, tokenKey, dismissedKey });
  const claimed = useOverlayClaim();
  const onScreen = visible && canRender("hash", claimed);
  const rootRef = React4.useRef(null);
  const [prompts, setPrompts] = React4.useState(null);
  const [loadError, setLoadError] = React4.useState(null);
  const [pending, setPending] = React4.useState(null);
  const [applyFailed, setApplyFailed] = React4.useState(false);
  React4.useEffect(() => {
    if (!open) {
      setPending(null);
      setApplyFailed(false);
      setDismissedKey((prev) => nextDismissedKey(open, prev));
      return;
    }
    let alive = true;
    setPrompts(null);
    setLoadError(null);
    api.listPrompts().then(
      (list) => {
        if (alive) setPrompts(list);
      },
      (err) => {
        if (!alive) return;
        console.warn("[prompt-enhancer] \u63D0\u793A\u8BCD\u5217\u8868\u52A0\u8F7D\u5931\u8D25", err);
        setPrompts([]);
        setLoadError(reasonOf(err));
      }
    );
    return () => {
      alive = false;
    };
  }, [open]);
  useDismissOnOutside(rootRef, visible, () => {
    if (tokenKey !== null) setDismissedKey(tokenKey);
    setPending(null);
  });
  const apply2 = (prompt, body) => {
    if (!insertPromptDraft(inputActions, input, body, "replace-hash")) {
      setApplyFailed(true);
      return;
    }
    setApplyFailed(false);
    setPending(null);
    void api.recordUsage(prompt.id).catch((err) => {
      console.warn("[prompt-enhancer] " + t("error.use"), err);
    });
  };
  React4.useEffect(() => {
    setHashSuggestVisible(visible);
    return () => {
      setHashSuggestVisible(false);
    };
  }, [visible]);
  React4.useEffect(() => {
    if (canTakeHash(visible)) claimOverlay("hash");
    return () => {
      releaseOverlay("hash");
    };
  }, [visible]);
  React4.useEffect(() => {
    if (canRetakeHash(visible, getOverlayClaimSnapshot())) claimOverlay("hash");
  }, [visible, claimed]);
  if (token === null || tokenKey === null || !onScreen) return null;
  if (pending !== null) {
    return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { ref: rootRef, style: ANCHOR2, children: /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
      TemplateVariablesDialog,
      {
        body: pending.prompt.body,
        variables: pending.prompt.variables,
        promptId: pending.prompt.id,
        applyNotice: applyFailed ? t("error.insert") : void 0,
        t,
        onCancel: () => {
          setApplyFailed(false);
          setPending(null);
        },
        onFilled: (filled) => {
          if (pending.tokenKey !== tokenKey) {
            setPending(null);
            setApplyFailed(true);
            return;
          }
          apply2(pending.prompt, filled);
        }
      }
    ) });
  }
  const matched = filterPrompts(prompts ?? [], token.query, Number.MAX_SAFE_INTEGER);
  const shown = matched.slice(0, HASH_LIST_LIMIT);
  const hiddenCount = matched.length - shown.length;
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { ref: rootRef, style: ANCHOR2, children: /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { role: "group", "aria-label": t("hash.title"), style: PANEL2, children: [
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { style: HEADER2, children: t("hash.title") }),
    applyFailed && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { role: "alert", style: ERROR2, children: t("error.insert") }),
    loadError !== null && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { role: "alert", style: ERROR2, title: loadError, children: t("error.load") }),
    loadError === null && prompts === null && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { style: MUTED2, children: t("list.loading") }),
    loadError === null && prompts !== null && matched.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { style: MUTED2, children: t("hash.empty") }),
    loadError === null && shown.map((prompt) => /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(
      "button",
      {
        type: "button",
        style: ROW,
        title: prompt.title,
        "aria-label": prompt.title,
        onClick: () => {
          setApplyFailed(false);
          if (needsValues(prompt.body)) setPending({ prompt, tokenKey });
          else apply2(prompt, prompt.body);
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { style: ROW_TITLE, children: prompt.title }),
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { style: ROW_SUMMARY, children: promptSummary(prompt) }),
          prompt.tags.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { style: TAGS, children: prompt.tags.map((tag) => /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { style: TAG, children: tag }, tag)) })
        ]
      },
      prompt.id
    )),
    loadError === null && hiddenCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { style: MUTED2, children: [
      hiddenCount,
      t("list.overflow")
    ] })
  ] }) });
}
var ANCHOR2 = {
  position: "absolute",
  bottom: 8,
  left: 8,
  zIndex: 30,
  maxWidth: "calc(100vw - 24px)"
};
var PANEL2 = {
  ...overlayBase,
  display: "flex",
  flexDirection: "column",
  gap: 4,
  width: 300,
  maxHeight: 320,
  overflowY: "auto",
  padding: 6,
  fontSize: 12
};
var HEADER2 = { color: TOKEN.muted, fontSize: 11, fontWeight: 600 };
var MUTED2 = { color: TOKEN.muted, fontSize: 11 };
var ERROR2 = { color: TOKEN.fg, fontSize: 11 };
var ROW = {
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  gap: 2,
  width: "100%",
  padding: "5px 4px",
  color: TOKEN.fg,
  background: "transparent",
  border: 0,
  borderTop: `1px solid ${TOKEN.border}`,
  textAlign: "left",
  font: "inherit",
  fontSize: 12,
  cursor: "pointer"
};
var ROW_TITLE = {
  color: TOKEN.fg,
  fontSize: 12,
  fontWeight: 600,
  maxWidth: "100%",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap"
};
var ROW_SUMMARY = { color: TOKEN.muted, fontSize: 11, overflowWrap: "anywhere" };
var TAGS = { display: "flex", flexWrap: "wrap", gap: 4, marginTop: 2 };
var TAG = {
  color: TOKEN.accent,
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 999,
  padding: "0 6px",
  fontSize: 10
};

// src/client/components/PromptLibraryButton.tsx
var React6 = __toESM(require("react"), 1);

// src/client/utils/library-insertion.ts
function prepareLibraryUse(prompt, mode, target) {
  const insertion = prepareLibraryInsertion(prompt.id, mode, target);
  return needsValues(prompt.body) ? { kind: "fill", prompt, insertion } : { kind: "confirm", insertion, confirmation: { body: prompt.body } };
}
function markInsertionSubmitted(use) {
  return use?.kind === "fill" && !use.submitted ? { ...use, submitted: true } : use;
}
function discardSubmittedInsertion(use) {
  return use?.kind === "fill" && !use.submitted ? use : null;
}
function prepareLibraryInsertion(id, mode, { input, actions: actions2 }) {
  return { id, mode, actions: actions2, before: composerSnapshot(input) };
}
function composerSnapshot({ draft, draftRev, attachmentIds }) {
  return { draft, draftRev, attachmentIds: [...attachmentIds ?? []] };
}
function changed(mode, before, next) {
  return needsInsertionConfirmation(mode, before, next) || mode === "insert-send" && (before.attachmentIds.length !== next.attachmentIds.length || before.attachmentIds.some((id, i) => id !== next.attachmentIds[i]));
}
async function applyVerifiedPrompt({ insertion, confirmation, signal, current: current2 }) {
  const { id, mode, actions: actions2 } = insertion;
  const { before, body, remember } = "review" in confirmation ? { before: confirmation.review, body: confirmation.review.body, remember: void 0 } : { before: insertion.before, ...confirmation };
  const target = () => {
    if (signal.aborted) return void 0;
    const latest2 = current2();
    return latest2?.actions === actions2 ? latest2 : void 0;
  };
  const review = (input) => {
    const next = composerSnapshot(input);
    return changed(mode, before, next) ? { kind: "reconfirm", review: { ...next, body } } : void 0;
  };
  let latest = target();
  if (!latest) return { kind: "cancelled" };
  if (remember) {
    const saved = await remember();
    latest = target();
    if (!latest) return { kind: "cancelled" };
    if (!saved) return { kind: "memory-failed" };
  }
  const first = review(latest.input);
  if (first) return first;
  try {
    await api.getPrompt(id, signal);
  } catch (error) {
    if (!target()) return { kind: "cancelled" };
    if (error instanceof ApiError && error.status === 404) return { kind: "missing" };
    return { kind: "unverified", error };
  }
  latest = target();
  if (!latest) return { kind: "cancelled" };
  return review(latest.input) ?? writeInsertion(insertion, latest.input, body);
}
function writeInsertion({ id, mode, actions: actions2 }, input, body) {
  if (input.phase === "adjudicating" || input.phase === "submitting" || input.phase === "sending") {
    return { kind: "rejected" };
  }
  if (!insertPromptDraft(actions2, input, body, mode)) return { kind: "rejected" };
  if (mode === "insert-send") actions2.submit();
  return { kind: "applied", usage: api.recordUsage(id) };
}

// src/client/components/SelectionAddPrompt.tsx
var React5 = __toESM(require("react"), 1);

// src/client/utils/selection.ts
function normalizeSelection(text) {
  return text.replace(/\r\n?/g, "\n").trim();
}
function selectionKey(text, anchorOffset, focusOffset) {
  return text + "\0" + anchorOffset + ":" + focusOffset;
}
function decideSelection(facts) {
  if (!facts.enabled) return { show: false, text: "", reason: "disabled" };
  if (facts.collapsed) return { show: false, text: "", reason: "collapsed" };
  const text = normalizeSelection(facts.text);
  if (text === "") return { show: false, text: "", reason: "empty" };
  if (facts.inComposerSeat) return { show: false, text: "", reason: "composer" };
  if (facts.inOurRoot) return { show: false, text: "", reason: "own-root" };
  if (!facts.inConversation) return { show: false, text: "", reason: "outside-conversation" };
  return { show: true, text, reason: "ok" };
}

// src/client/components/SelectionAddPrompt.tsx
var import_jsx_runtime9 = require("react/jsx-runtime");
var ABOVE_MIN_TOP = 44;
function elementOf(node) {
  if (node === null) return null;
  return node.nodeType === 1 ? node : node.parentElement;
}
function SelectionAddPrompt({
  enabled,
  rootRef,
  label: label2,
  onSave
}) {
  const [anchor, setAnchor] = React5.useState(null);
  const liveRef = React5.useRef(null);
  const dismissedRef = React5.useRef(null);
  const pressingRef = React5.useRef(false);
  const draggingRef = React5.useRef(false);
  const buttonRef = React5.useRef(null);
  React5.useEffect(() => {
    liveRef.current = null;
    dismissedRef.current = null;
    pressingRef.current = false;
    draggingRef.current = false;
    setAnchor(null);
    if (!enabled) return;
    const evaluate = () => {
      const sel = window.getSelection();
      const anchorNode = sel === null ? null : sel.anchorNode;
      const el = elementOf(anchorNode);
      const root = rootRef.current;
      const decision = decideSelection({
        text: sel === null ? "" : sel.toString(),
        collapsed: sel === null ? true : sel.isCollapsed,
        inConversation: el !== null && el.closest("[data-conversation-scroll]") !== null,
        inComposerSeat: el !== null && el.closest("[data-composer-seat]") !== null,
        inOurRoot: root !== null && anchorNode !== null && root.contains(anchorNode),
        enabled: true
      });
      if (!decision.show || sel === null) {
        liveRef.current = null;
        if (decision.reason === "collapsed" || decision.reason === "empty") dismissedRef.current = null;
        setAnchor(null);
        return;
      }
      const key = selectionKey(decision.text, sel.anchorOffset, sel.focusOffset);
      if (key === dismissedRef.current) {
        liveRef.current = null;
        setAnchor(null);
        return;
      }
      const range = sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
      const rect = range === null ? null : range.getBoundingClientRect();
      if (rect === null || rect.width === 0 && rect.height === 0) {
        liveRef.current = null;
        setAnchor(null);
        return;
      }
      const above = rect.top >= ABOVE_MIN_TOP;
      liveRef.current = { text: decision.text, key };
      setAnchor({
        top: above ? rect.top - 8 : rect.bottom + 8,
        left: Math.max(8, rect.left),
        above
      });
    };
    const isOnButton = (target) => buttonRef.current !== null && target instanceof Node && buttonRef.current.contains(target);
    const onSelectionChange = () => {
      if (pressingRef.current || draggingRef.current) {
        liveRef.current = null;
        setAnchor(null);
        return;
      }
      evaluate();
    };
    const onPointerDown = (ev) => {
      pressingRef.current = isOnButton(ev.target);
      if (pressingRef.current) return;
      draggingRef.current = true;
      liveRef.current = null;
      setAnchor(null);
      dismissedRef.current = null;
    };
    const onPointerUp = () => {
      const pressedOnButton = pressingRef.current;
      pressingRef.current = false;
      draggingRef.current = false;
      if (pressedOnButton) return;
      evaluate();
    };
    const onScroll = () => {
      if (pressingRef.current || draggingRef.current) return;
      evaluate();
    };
    document.addEventListener("selectionchange", onSelectionChange);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointerup", onPointerUp, true);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("selectionchange", onSelectionChange);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointerup", onPointerUp, true);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [enabled, rootRef]);
  const pick = () => {
    const live = liveRef.current;
    if (live === null) return;
    dismissedRef.current = live.key;
    liveRef.current = null;
    setAnchor(null);
    onSave(live.text);
  };
  if (!enabled || anchor === null) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
    "button",
    {
      ref: buttonRef,
      type: "button",
      style: {
        ...FLOATING,
        top: anchor.top,
        left: anchor.left,
        transform: anchor.above ? "translateY(-100%)" : void 0
      },
      title: label2,
      "aria-label": label2,
      onClick: pick,
      children: label2
    }
  );
}
var FLOATING = {
  ...overlayBase,
  position: "fixed",
  zIndex: 60,
  padding: "2px 10px",
  fontSize: 11,
  lineHeight: "18px",
  color: TOKEN.fg,
  whiteSpace: "nowrap",
  cursor: "pointer"
};

// src/client/utils/async-list.ts
function resolveOptions(options) {
  return {
    label: options.label,
    active: options.active !== false,
    clearOnStart: options.clearOnStart === true,
    clearErrorOnStart: options.clearErrorOnStart === true
  };
}
function failureState(err) {
  return { items: [], error: reasonOf(err) };
}
function useAsyncList(load, options) {
  const { useState: useState17, useEffect: useEffect16 } = hooks();
  const [items, setItems] = useState17(null);
  const [error, setError] = useState17(null);
  const { label: label2, active, clearOnStart, clearErrorOnStart } = resolveOptions(options);
  useEffect16(() => {
    if (!active) return;
    let alive = true;
    if (clearOnStart) setItems(null);
    if (clearErrorOnStart) setError(null);
    load().then(
      (list) => {
        if (!alive) return;
        setItems(list);
        setError(null);
      },
      (err) => {
        if (!alive) return;
        console.warn("[prompt-enhancer] " + label2, err);
        const failed = failureState(err);
        setItems(failed.items);
        setError(failed.error);
      }
    );
    return () => {
      alive = false;
    };
  }, [load, active, clearOnStart, clearErrorOnStart, label2]);
  return { items, error, setItems };
}

// src/client/components/PromptLibraryButton.tsx
var import_jsx_runtime10 = require("react/jsx-runtime");
var ACTION_LABELS = {
  insert: "action.insert",
  overwrite: "action.overwrite",
  "insert-send": "action.send"
};
var SECONDARY_MODES = ["overwrite", "insert-send"];
var NOTICE_MS = 4e3;
var QUICK_LIST_LIMIT = 50;
function PromptLibraryIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("svg", { width: "13", height: "13", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true", style: ICON2, children: [
    /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
      "path",
      {
        d: "M4 5h11a3 3 0 0 1 3 3v11l-3-2-3 2V8a3 3 0 0 0-3-3H4Z",
        stroke: "currentColor",
        strokeWidth: "1.6",
        strokeLinejoin: "round"
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("path", { d: "M8 9h3M8 12h3", stroke: "currentColor", strokeWidth: "1.6", strokeLinecap: "round" })
  ] });
}
function PromptLibraryButton({
  t,
  useInput,
  inputActions
}) {
  const input = useInput((s) => s);
  const { draft } = input;
  const hashVisible = useHashSuggestVisible();
  const settings = useSettings();
  const [open, setOpen] = React6.useState(false);
  const [notice, setNotice] = React6.useState(null);
  const [pending, setPending] = React6.useState(null);
  const [checking, setChecking] = React6.useState(false);
  const application = React6.useRef(null);
  const latestTarget = React6.useRef({ input, actions: inputActions });
  React6.useLayoutEffect(() => {
    latestTarget.current = { input, actions: inputActions };
  }, [input, inputActions]);
  const [query, setQuery] = React6.useState("");
  const [usageRevision, setUsageRevision] = React6.useState(0);
  const [selectedId, setSelectedId] = React6.useState(null);
  const triggerRef = React6.useRef(null);
  const rows = React6.useRef([]);
  const rootRef = React6.useRef(null);
  const claimed = useOverlayClaim();
  const panelOpen = open && canRender("library", claimed);
  const cancelApplication = React6.useCallback(() => {
    application.current?.abort();
    application.current = null;
  }, []);
  const discardSubmitted = React6.useCallback(() => {
    cancelApplication();
    setChecking(false);
    setPending(discardSubmittedInsertion);
  }, [cancelApplication]);
  React6.useLayoutEffect(() => {
    if (!settings.showComposerButton) discardSubmitted();
    return cancelApplication;
  }, [settings.showComposerButton, inputActions, cancelApplication, discardSubmitted]);
  React6.useLayoutEffect(() => subscribeOverlayClaim(() => {
    if (getOverlayClaimSnapshot() === "library") return;
    discardSubmitted();
    setOpen(false);
  }), [discardSubmitted]);
  React6.useLayoutEffect(() => {
    setOpen(false);
    setPending(null);
    setChecking(false);
    setSelectedId(null);
    setNotice(null);
  }, [inputActions]);
  React6.useEffect(() => {
    if (open && settings.showComposerButton) return;
    setQuery("");
    setSelectedId(null);
  }, [open, settings.showComposerButton]);
  const loadPrompts = React6.useCallback(() => api.listPrompts({ sort: "default" }), [usageRevision]);
  const { items: prompts, error: loadError, setItems: setPrompts } = useAsyncList(loadPrompts, {
    label: "\u63D0\u793A\u8BCD\u5217\u8868\u52A0\u8F7D\u5931\u8D25",
    active: open,
    clearOnStart: true,
    clearErrorOnStart: true
  });
  useDismissOnOutside(rootRef, open, () => close());
  React6.useEffect(() => {
    if (notice === null) return;
    const id = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => {
      window.clearTimeout(id);
    };
  }, [notice]);
  const close = () => {
    cancelApplication();
    setOpen(false);
    setPending(null);
    setChecking(false);
  };
  const backFromUse = () => {
    cancelApplication();
    setChecking(false);
    if (pending) setPending(null);
    else setSelectedId(null);
  };
  React6.useEffect(() => {
    if (open) return;
    releaseOverlay("library");
  }, [open]);
  React6.useEffect(() => () => releaseOverlay("library"), []);
  const saveSelection = (text) => {
    pushCapture({ body: text });
    openManager("list");
  };
  const saveDraft = () => {
    if (draft.trim() === "") return;
    close();
    pushCapture({ body: draft });
    openManager("list");
  };
  const showNotice = (key) => {
    setNotice((prev) => ({ text: t(key), seq: (prev?.seq ?? 0) + 1 }));
  };
  const apply2 = async (insertion, confirmation2) => {
    if (application.current || getOverlayClaimSnapshot() !== "library") return;
    const controller = new AbortController();
    application.current = controller;
    setPending(markInsertionSubmitted);
    setChecking(true);
    setNotice(null);
    try {
      const result = await applyVerifiedPrompt({
        insertion,
        confirmation: confirmation2,
        signal: controller.signal,
        current: () => getOverlayClaimSnapshot() === "library" ? latestTarget.current : void 0
      });
      if (result.kind === "applied") {
        void result.usage.then(() => setUsageRevision((revision) => revision + 1)).catch((error) => {
          console.warn("[prompt-enhancer] " + t("error.use"), error);
          if (latestTarget.current.actions === inputActions && !controller.signal.aborted) showNotice("list.usageFailed");
        });
      }
      if (application.current !== controller) return;
      switch (result.kind) {
        case "applied":
          application.current = null;
          setChecking(false);
          close();
          break;
        case "cancelled":
        case "memory-failed":
          break;
        case "missing":
          setPrompts((prev) => prev?.filter((item) => item.id !== insertion.id) ?? null);
          setPending(null);
          setSelectedId(null);
          showNotice("list.missingBeforeInsert");
          break;
        case "reconfirm":
          setPending({ kind: "confirm", insertion, confirmation: { review: result.review } });
          break;
        case "unverified":
          console.warn("[prompt-enhancer] " + t("list.verifyFailed"), result.error);
          showNotice("list.verifyFailed");
          break;
        case "rejected":
          showNotice("error.insert");
          break;
      }
    } catch (error) {
      console.warn("[prompt-enhancer] " + t("error.insert"), error);
      if (application.current === controller) showNotice("error.insert");
    } finally {
      if (application.current === controller) {
        application.current = null;
        setChecking(false);
      }
    }
  };
  const choose = (prompt, mode) => {
    if (application.current || getOverlayClaimSnapshot() !== "library") return;
    const use = prepareLibraryUse(prompt, mode, latestTarget.current);
    setPending(use);
    if (use.kind === "confirm") void apply2(use.insertion, use.confirmation);
  };
  if (!settings.showComposerButton) return null;
  const matched = panelOpen ? filterPrompts(prompts ?? [], query, Number.MAX_SAFE_INTEGER) : [];
  const recent = query.trim() ? [] : recentPrompts(matched);
  const recentIds = new Set(recent.map((prompt) => prompt.id));
  const shown = matched.filter((prompt) => !recentIds.has(prompt.id)).slice(0, QUICK_LIST_LIMIT - recent.length);
  const visible = [...recent, ...shown];
  const selected = visible.find((prompt) => prompt.id === selectedId);
  const variables = selected ? parseVariables(selected.body) : [];
  const confirmation = pending?.kind === "confirm" ? pending.confirmation : null;
  const review = confirmation && "review" in confirmation ? confirmation.review : null;
  const hiddenCount = matched.length - visible.length;
  const navigateRows = (event, index) => {
    if (event.nativeEvent.isComposing || !visible.length) return;
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    event.stopPropagation();
    const offset = event.key === "ArrowDown" ? 1 : -1;
    const next = index === -1 && offset < 0 ? visible.length - 1 : index + offset;
    rows.current[Math.max(0, Math.min(next, visible.length - 1))]?.focus();
  };
  const renderRows = (items, offset) => /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { role: "list", style: LIST, children: items.map((prompt, index) => /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { role: "listitem", children: /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
    "button",
    {
      ref: (node) => {
        rows.current[offset + index] = node;
      },
      type: "button",
      style: ROW2,
      onKeyDown: (event) => navigateRows(event, offset + index),
      onClick: () => setSelectedId(prompt.id),
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { style: ROW_TITLE2, children: prompt.title }),
        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { style: ROW_SUMMARY2, children: promptSummary(prompt, 72) })
      ]
    }
  ) }, prompt.id)) });
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
    "div",
    {
      ref: rootRef,
      onKeyDown: (event) => {
        if (!panelOpen || event.key !== "Escape" || event.nativeEvent.isComposing) return;
        if (event.target instanceof HTMLInputElement && event.target.type === "search" && query) return;
        event.preventDefault();
        event.stopPropagation();
        if (pending || selected) backFromUse();
        else {
          close();
          triggerRef.current?.focus();
        }
      },
      style: WRAP2,
      "data-prompt-enhancer-claim": claimed,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
          "button",
          {
            ref: triggerRef,
            type: "button",
            style: BUTTON3,
            title: t("button.tip"),
            "aria-label": t("button.tip"),
            "aria-haspopup": "dialog",
            "aria-expanded": panelOpen,
            onClick: (event) => {
              if (event.detail === 0 && hashVisible) return;
              if (panelOpen) close();
              else {
                claimOverlay("library");
                setOpen(true);
              }
            },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(PromptLibraryIcon, {}),
              showsLabel(settings.composerButtonIconOnly) && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: t("button.title") })
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
          SelectionAddPrompt,
          {
            enabled: settings.selectionAddEnabled,
            rootRef,
            label: t("selection.save"),
            onSave: saveSelection
          }
        ),
        (checking || notice !== null) && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { role: "status", "aria-live": "polite", style: NOTICE, children: checking ? t("list.checking") : notice?.text }),
        panelOpen && pending?.kind === "fill" && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { style: ANCHOR3, children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
          TemplateVariablesDialog,
          {
            body: pending.prompt.body,
            variables: pending.prompt.variables,
            promptId: pending.prompt.id,
            t,
            confirmLabel: t(ACTION_LABELS[pending.insertion.mode]),
            onCancel: backFromUse,
            applying: checking,
            onConfirm: (body, remember) => void apply2(pending.insertion, { body, remember })
          }
        ) }),
        panelOpen && pending?.kind === "confirm" && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { style: ANCHOR3, children: /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { role: "dialog", "aria-label": t(review ? "list.reviewDraft" : "list.reviewBody"), "aria-busy": checking, style: PANEL3, children: [
          review && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { role: "alert", style: MUTED3, children: t("list.reconfirm") }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { style: PANEL_BODY, children: [
            review && /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(import_jsx_runtime10.Fragment, { children: [
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { style: HEADER3, children: t("list.reviewDraft") }),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("pre", { style: PREVIEW_BODY, tabIndex: 0, children: review.draft || t("list.emptyDraft") }),
              pending.insertion.mode === "insert-send" && /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { style: MUTED3, children: [
                t("list.reviewAttachments"),
                review.attachmentIds.length,
                " \xB7 ",
                t("list.checkAttachments")
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { style: HEADER3, children: t("list.reviewBody") }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("pre", { style: PREVIEW_BODY, tabIndex: 0, children: "review" in pending.confirmation ? pending.confirmation.review.body : pending.confirmation.body })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { style: PANEL_ACTIONS, children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("button", { type: "button", autoFocus: true, style: ACTION_BUTTON, onClick: backFromUse, children: t("vars.cancel") }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
              "button",
              {
                type: "button",
                style: PRIMARY3,
                disabled: checking,
                onClick: () => void apply2(pending.insertion, pending.confirmation),
                children: t(ACTION_LABELS[pending.insertion.mode])
              }
            )
          ] })
        ] }) }),
        panelOpen && pending === null && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { style: ANCHOR3, children: /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { role: "dialog", "aria-label": t("list.title"), style: PANEL3, children: [
          /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { style: PANEL_HEADER2, children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { style: HEADER3, children: t("list.title") }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { style: PANEL_ACTIONS, children: [
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
                "button",
                {
                  type: "button",
                  style: {
                    ...ACTION_BUTTON,
                    opacity: draft.trim() === "" ? 0.6 : 1,
                    cursor: draft.trim() === "" ? "default" : "pointer"
                  },
                  title: t("list.saveDraft"),
                  "aria-label": t("list.saveDraft"),
                  disabled: draft.trim() === "",
                  onClick: saveDraft,
                  children: t("list.saveDraft")
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
                "button",
                {
                  type: "button",
                  style: ACTION_BUTTON,
                  title: t("list.manage"),
                  "aria-label": t("list.manage"),
                  "aria-haspopup": "dialog",
                  onClick: () => {
                    close();
                    openManager();
                  },
                  children: t("list.manage")
                }
              )
            ] })
          ] }),
          !selected && /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(import_jsx_runtime10.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
              "input",
              {
                type: "search",
                autoFocus: true,
                "aria-label": t("list.filter"),
                placeholder: t("list.filterPlaceholder"),
                value: query,
                onChange: (ev) => setQuery(ev.target.value),
                onKeyDown: (event) => {
                  navigateRows(event, -1);
                  if (event.key === "Enter" && !event.nativeEvent.isComposing && visible[0] && !loadError) {
                    event.preventDefault();
                    event.stopPropagation();
                    setSelectedId(visible[0].id);
                  }
                },
                style: FILTER
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { style: PANEL_BODY, children: [
              loadError !== null && /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { role: "alert", style: ERROR3, children: [
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: t("error.load") }),
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { style: ERROR_DETAIL2, title: loadError, children: loadError })
              ] }),
              loadError === null && prompts === null && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { style: MUTED3, children: t("list.loading") }),
              loadError === null && prompts !== null && prompts.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { style: MUTED3, children: t("list.empty") }),
              loadError === null && prompts !== null && prompts.length > 0 && matched.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { style: MUTED3, children: t("hash.empty") }),
              loadError === null && recent.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { role: "group", "aria-label": t("list.recent"), children: [
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { style: MUTED3, children: t("list.recent") }),
                renderRows(recent, 0)
              ] }),
              loadError === null && shown.length > 0 && renderRows(shown, recent.length),
              loadError === null && hiddenCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
                "button",
                {
                  type: "button",
                  style: MORE,
                  onClick: () => {
                    close();
                    openManager();
                  },
                  children: [
                    hiddenCount,
                    t("list.overflow")
                  ]
                }
              )
            ] })
          ] }),
          loadError === null && selected && /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("section", { style: PREVIEW3, "aria-label": t("list.preview"), children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("header", { style: PANEL_HEADER2, children: [
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("h3", { style: PREVIEW_TITLE, children: selected.title }),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("button", { type: "button", autoFocus: true, style: ACTION_BUTTON, onClick: backFromUse, children: t("manager.edit.back") })
            ] }),
            selected.summary && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { style: ROW_SUMMARY2, children: selected.summary }),
            (selected.tags?.length || variables.length) > 0 && /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { style: TAGS2, children: [
              (selected.tags ?? []).map((tag) => /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { style: TAG2, children: tag }, `tag:${tag}`)),
              variables.map((name) => /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { style: TAG2, children: `{{${name}}}` }, name))
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("pre", { style: PREVIEW_BODY, tabIndex: 0, "aria-label": t("manager.edit.body"), children: selected.body }, selected.id),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { style: PANEL_ACTIONS, children: [
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("button", { type: "button", style: PRIMARY3, disabled: checking, onClick: () => choose(selected, "insert"), children: t(variables.length ? "list.fillInsert" : "action.insert") }),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("details", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("summary", { style: ACTION_BUTTON, children: t("list.moreActions") }),
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { style: PANEL_ACTIONS, children: SECONDARY_MODES.map((mode) => /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("button", { type: "button", style: ACTION_BUTTON, disabled: checking, onClick: () => choose(selected, mode), children: t(ACTION_LABELS[mode]) }, mode)) })
              ] }, selected.id)
            ] })
          ] })
        ] }) })
      ]
    }
  );
}
var WRAP2 = {
  position: "relative",
  display: "inline-flex",
  alignItems: "center",
  gap: 6
};
var ICON2 = { display: "block", flex: "0 0 auto" };
var FILTER = {
  width: "100%",
  boxSizing: "border-box",
  padding: "4px 6px",
  color: TOKEN.fg,
  background: "transparent",
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 6,
  font: "inherit",
  fontSize: 12
};
var MORE = {
  alignSelf: "flex-start",
  padding: "2px 0",
  color: TOKEN.accent,
  background: "transparent",
  border: 0,
  font: "inherit",
  fontSize: 11,
  textAlign: "left",
  cursor: "pointer"
};
var BUTTON3 = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  height: 24,
  padding: "0 8px",
  fontSize: 12,
  color: TOKEN.fg,
  background: "transparent",
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 6,
  cursor: "pointer"
};
var NOTICE = { color: TOKEN.muted, fontSize: 11, whiteSpace: "nowrap" };
var ANCHOR3 = {
  position: "absolute",
  bottom: "calc(100% + 6px)",
  left: 0,
  zIndex: 30,
  maxWidth: "calc(100vw - 24px)"
};
var PANEL3 = {
  ...overlayBase,
  display: "flex",
  flexDirection: "column",
  gap: 6,
  width: "min(540px, calc(100vw - 96px))",
  height: "min(490px, calc(100dvh - 132px))",
  boxSizing: "border-box",
  overflow: "hidden",
  padding: 12,
  fontSize: 12
};
var PANEL_BODY = {
  display: "flex",
  flexDirection: "column",
  gap: 6,
  flex: "1 1 auto",
  minHeight: 0,
  overflowY: "auto"
};
var PANEL_HEADER2 = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  flexWrap: "wrap",
  gap: 6
};
var PANEL_ACTIONS = {
  display: "flex",
  alignItems: "center",
  gap: 4,
  flexWrap: "wrap"
};
var HEADER3 = { color: TOKEN.fg, fontSize: 13, fontWeight: 600 };
var MUTED3 = { color: TOKEN.muted, fontSize: 11 };
var ERROR3 = {
  display: "flex",
  flexDirection: "column",
  gap: 2,
  color: TOKEN.fg,
  fontSize: 11
};
var ERROR_DETAIL2 = { color: TOKEN.muted, overflowWrap: "anywhere" };
var LIST = { display: "flex", flexDirection: "column" };
var ROW2 = {
  display: "flex",
  flexDirection: "column",
  gap: 2,
  textAlign: "left",
  width: "100%",
  padding: "6px 8px",
  border: 0,
  borderRadius: 6,
  cursor: "pointer",
  font: "inherit",
  background: "transparent"
};
var ROW_TITLE2 = {
  color: TOKEN.fg,
  fontSize: 12,
  fontWeight: 600,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap"
};
var ROW_SUMMARY2 = { color: TOKEN.muted, fontSize: 11, overflowWrap: "anywhere" };
var TAGS2 = { display: "flex", flexWrap: "wrap", gap: 4, marginTop: 2 };
var TAG2 = {
  color: TOKEN.accent,
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 999,
  padding: "0 6px",
  fontSize: 10
};
var ACTION_BUTTON = {
  padding: "1px 6px",
  fontSize: 11,
  lineHeight: "16px",
  color: TOKEN.fg,
  background: "transparent",
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 6,
  cursor: "pointer"
};
var PRIMARY3 = { ...ACTION_BUTTON, color: TOKEN.accent, borderColor: TOKEN.accent };
var PREVIEW3 = {
  display: "flex",
  flexDirection: "column",
  flex: "1 1 auto",
  minHeight: 0,
  gap: 8
};
var PREVIEW_TITLE = {
  fontSize: 15,
  fontWeight: 600,
  margin: 0,
  overflowWrap: "anywhere"
};
var PREVIEW_BODY = {
  flex: "1 1 0",
  minHeight: 0,
  margin: 0,
  padding: 12,
  borderRadius: 6,
  color: TOKEN.fg,
  background: TOKEN.hover,
  font: "inherit",
  fontSize: 13,
  lineHeight: 1.65,
  whiteSpace: "pre-wrap",
  overflowWrap: "anywhere",
  overflowY: "auto"
};

// src/client/components/PromptSurfaceHost.tsx
var React14 = __toESM(require("react"), 1);

// src/client/components/PromptDraftForm.tsx
var React7 = __toESM(require("react"), 1);

// src/client/utils/draft-exploration-view.ts
function projectRoundBadge(ws) {
  if (ws.step === "questions") {
    return { kind: "active", round: ws.roundCount + 1 };
  }
  if (ws.step === "checkpoint") {
    return { kind: "completed", round: ws.roundCount > 0 ? ws.roundCount : ws.checkpoint?.afterRound ?? 0 };
  }
  return ws.roundCount > 0 ? { kind: "completed", round: ws.roundCount } : null;
}
function projectStoppedDirectIntent(ws) {
  if (ws.stopped?.origin === "answer") return { action: "answer", mode: "direct" };
  if (ws.pendingRevision) return { action: "revise", mode: "direct" };
  if (ws.result) return { action: "regenerate", mode: "direct" };
  return { action: "start", mode: "direct" };
}
function hasUnsubmittedQuestionDraft(ws) {
  if (ws.step !== "questions") return false;
  for (const q of ws.questions) {
    const draft = ws.answerDrafts[q.id];
    if (!draft) continue;
    if (draft.text.trim().length > 0) return true;
    if (q.type !== "text" && draft.selected.some((opt) => q.options.includes(opt))) return true;
  }
  return false;
}
function projectQuestionControls(ws, canSubmitSmart, canSubmitDirect) {
  const items = ws.questions.map((q) => {
    const draft = ws.answerDrafts[q.id] ?? { selected: [], text: "" };
    const selected = q.type === "text" ? [] : draft.selected.filter((opt) => q.options.includes(opt));
    const trimmed = draft.text.trim();
    const hasValidAnswer = q.type === "text" ? trimmed.length > 0 : selected.length > 0 || trimmed.length > 0;
    return { id: q.id, selected, text: draft.text, hasValidAnswer };
  });
  const hasAnyAnswer = items.some((item) => item.hasValidAnswer);
  const mayGenerateNotice = ws.exploreGroup ? "explore" : ws.pendingRevision ? "revise" : "initial";
  return {
    items,
    hasAnyAnswer,
    canContinue: canSubmitSmart && hasAnyAnswer,
    canGenerateDirect: canSubmitDirect,
    mayGenerateNotice
  };
}
var CONFIRMED_ORIGINS = /* @__PURE__ */ new Set([
  "answer",
  "confirmation",
  "requirement",
  "rejection",
  "correction"
]);
function isEditableEvidence(ev) {
  return ev.status === "active" && ev.origin !== "feedback" && !ev.tightenedRestriction;
}
function projectBriefSummary(ws, warnings, opts) {
  const diverged = ws.result !== void 0 && ws.result.requirementsRevision !== ws.requirementsRevision;
  const bodyEdited = ws.step === "result" && ws.result !== void 0 && ws.body !== ws.result.modelBody;
  const pendingAnalysis = opts?.hasPendingCorrectionDraft === true || hasUnsubmittedQuestionDraft(ws) || !ws.brief && ws.idea.trim() !== "";
  const status = ws.briefTainted ? "tainted" : pendingAnalysis ? "pending-analysis" : diverged ? "diverged" : bodyEdited ? "body-edited" : "current";
  const activeBrief = ws.viewingOldDraft && ws.result ? ws.result.basisValid ? ws.result.basis : void 0 : ws.brief ?? (ws.result?.basisValid ? ws.result.brief : void 0);
  const isGenerationBasis = ws.viewingOldDraft && ws.result !== void 0 ? true : ws.step === "result" && ws.result !== void 0 && !diverged;
  const understanding = activeBrief ? {
    goal: activeBrief.goal,
    deliverable: activeBrief.deliverable,
    stage: activeBrief.stage,
    isGenerationBasis
  } : null;
  const pendingItems = activeBrief ? activeBrief.items.filter((item) => item.kind === "pending") : [];
  const otherBriefItems = activeBrief ? activeBrief.items.filter((item) => item.kind !== "pending") : [];
  const stagedQuestions = ws.step === "checkpoint" && ws.checkpoint ? ws.checkpoint.stagedQuestions.map((q) => ({ question: q.question, impact: q.impact })) : [];
  const reviewItems = [...ws.reviewItems];
  const seenReviewIds = new Set(reviewItems.map((item) => item.sourceId));
  for (const ev of ws.evidence) {
    if (ev.status === "needs-review" && !seenReviewIds.has(ev.id)) {
      reviewItems.push({ sourceId: ev.id, reason: ev.reviewReason ?? "needs-review" });
      seenReviewIds.add(ev.id);
    }
  }
  const inspectedBody = ws.viewingOldDraft && ws.result ? ws.result.modelBody : ws.body;
  const conflicts = ws.result ? inspectDraftConflicts(ws, inspectedBody) : { hardConflicts: [], reviewNeeded: [] };
  const confirmed = [];
  for (const ev of ws.evidence) {
    if (ev.status !== "active" || !CONFIRMED_ORIGINS.has(ev.origin)) continue;
    confirmed.push({
      id: ev.id,
      origin: ev.origin,
      ...ev.question !== void 0 ? { question: ev.question } : {},
      selected: ev.selected ? [...ev.selected] : [],
      text: ev.effectiveText ?? ev.text,
      hard: ev.hard === true,
      tightenedRestriction: ev.tightenedRestriction === true
    });
  }
  const assumptions = ws.result?.assumptions ?? [];
  const missingInputs = ws.result?.missingInputs ?? [];
  const toVerify = ws.result?.toVerify ?? [];
  const hasItems = diverged || pendingItems.length > 0 || stagedQuestions.length > 0 || reviewItems.length > 0 || conflicts.hardConflicts.length > 0 || conflicts.reviewNeeded.length > 0 || warnings.length > 0;
  return {
    status,
    understanding,
    attention: {
      pendingItems,
      stagedQuestions,
      reviewItems,
      conflicts,
      warnings,
      diverged,
      hasItems
    },
    confirmed,
    assumptionsAndMissing: {
      briefItems: otherBriefItems,
      assumptions,
      missingInputs
    },
    toVerify,
    sources: ws.sources,
    defaultExpanded: {
      understanding: true,
      attention: true,
      confirmed: false,
      assumptionsAndMissing: false,
      toVerify: false,
      sources: false,
      history: false
    }
  };
}
function toHistoryEntry(ev) {
  return {
    id: ev.id,
    origin: ev.origin,
    status: ev.status,
    ...ev.question !== void 0 ? { question: ev.question } : {},
    selected: ev.selected ? [...ev.selected] : [],
    originalText: ev.text,
    ...ev.effectiveText !== void 0 ? { effectiveText: ev.effectiveText } : {},
    ...ev.round !== void 0 ? { round: ev.round } : {},
    ...ev.turnId !== void 0 ? { turnId: ev.turnId } : {},
    ...ev.supersededBy !== void 0 ? { supersededBy: ev.supersededBy } : {},
    ...ev.reviewReason !== void 0 ? { reviewReason: ev.reviewReason } : {},
    ...ev.replaces !== void 0 ? { replaces: ev.replaces } : {},
    canEdit: isEditableEvidence(ev)
  };
}
function projectHistoryGroups(ws) {
  const byRound = /* @__PURE__ */ new Map();
  const otherEntries = [];
  for (const ev of ws.evidence) {
    const entry = toHistoryEntry(ev);
    if (ev.origin === "answer") {
      const round = ev.round ?? 0;
      const list = byRound.get(round) ?? [];
      list.push(entry);
      byRound.set(round, list);
    } else {
      otherEntries.push(entry);
    }
  }
  const rounds = [...byRound.entries()].sort(([a], [b]) => a - b).map(([round, items]) => ({ round, items }));
  return {
    rounds,
    otherEntries,
    totalCount: ws.evidence.length
  };
}
function projectCorrectionTargets(ws) {
  const targets = [];
  if (ws.effectiveIdea.trim()) {
    targets.push({ id: "idea", kind: "idea", label: ws.effectiveIdea, text: ws.effectiveIdea, selected: [] });
  }
  const exec = effectiveExecutorOf(ws);
  if (exec.trim()) {
    targets.push({ id: "executor", kind: "executor", label: exec, text: exec, selected: [] });
  }
  for (const ev of ws.evidence) {
    if (!isEditableEvidence(ev)) continue;
    const text = ev.effectiveText ?? ev.text;
    const selected = ev.selected ? [...ev.selected] : [];
    const display = [selected.join(" / "), text].filter(Boolean).join(" \xB7 ");
    targets.push({
      id: ev.id,
      kind: ev.origin,
      label: ev.question ? `${ev.question}: ${display}` : display,
      text,
      selected
    });
  }
  return targets;
}
function previewCorrectionImpact(ws, targetId) {
  const targets = projectCorrectionTargets(ws);
  const target = targets.find((item) => item.id === targetId) ?? null;
  const coReferenced = /* @__PURE__ */ new Set();
  if (target && ws.brief) {
    for (const item of ws.brief.items) {
      if (item.sourceIds.includes(targetId)) {
        for (const sid of item.sourceIds) {
          if (sid !== targetId) coReferenced.add(sid);
        }
      }
    }
  }
  const targetIndex = ws.evidence.findIndex((ev) => ev.id === targetId);
  const targetRound = targetIndex >= 0 ? ws.evidence[targetIndex].round : void 0;
  const directlyAffected = [];
  const affectedIds = /* @__PURE__ */ new Set();
  for (const ev of ws.evidence) {
    if (ev.id === targetId || ev.status !== "active" || ev.origin === "rejection" || ev.tightenedRestriction) continue;
    if (ev.dependsOn?.includes(targetId) || coReferenced.has(ev.id)) {
      directlyAffected.push(ev);
      affectedIds.add(ev.id);
    }
  }
  const subsequentAnswers = [];
  if (target) {
    for (let i = 0; i < ws.evidence.length; i++) {
      const ev = ws.evidence[i];
      if (ev.id === targetId || ev.status !== "active" || ev.origin !== "answer" || affectedIds.has(ev.id)) continue;
      const isLater = targetIndex === -1 ? true : targetRound !== void 0 && ev.round !== void 0 ? ev.round > targetRound || ev.round === targetRound && i > targetIndex : i > targetIndex;
      if (isLater) subsequentAnswers.push(ev);
    }
  }
  return {
    target,
    directlyAffected,
    subsequentAnswers,
    willDivergeFromDraft: ws.result !== void 0,
    preservesRoundCount: ws.roundCount > 0
  };
}
function projectOldDraftDiff(ws) {
  const result = ws.result;
  const diverged = result !== void 0 && result.requirementsRevision !== ws.requirementsRevision;
  const conflicts = result ? inspectDraftConflicts(ws, result.modelBody) : { hardConflicts: [], reviewNeeded: [] };
  const reauthRequired = result !== void 0 && needsBodyReauthorization(ws, result.modelBody);
  const supersededItems = ws.evidence.filter((ev) => ev.status === "superseded");
  const needsReviewItems = ws.evidence.filter((ev) => ev.status === "needs-review");
  const newCorrections = ws.evidence.filter((ev) => ev.origin === "correction" && ev.status === "active");
  return {
    diverged,
    oldGoal: result?.basisValid ? result.basis.goal : null,
    oldDeliverable: result?.basisValid ? result.basis.deliverable : null,
    currentGoal: ws.brief ? ws.brief.goal : null,
    currentDeliverable: ws.brief ? ws.brief.deliverable : null,
    supersededItems,
    needsReviewItems,
    newCorrections,
    conflicts,
    reauthRequired,
    canAdopt: result !== void 0 && conflicts.hardConflicts.length === 0 && !reauthRequired
  };
}

// src/client/utils/settings-options.ts
function providerOptions(list, current2, auto) {
  const options = [{ value: "", label: auto }];
  for (const item of list) options.push({ value: item.provider, label: item.name });
  if (list.length > 0 && current2 !== "" && !list.some((item) => item.provider === current2)) {
    options.push({ value: current2, label: current2 });
  }
  return options;
}
function modelOptions(list, provider, current2, auto) {
  const models = list.find((item) => item.provider === provider)?.models ?? [];
  const options = [{ value: "", label: auto }];
  for (const item of models) options.push({ value: item.id, label: item.name });
  if (models.length > 0 && current2 !== "" && !models.some((item) => item.id === current2)) {
    options.push({ value: current2, label: current2 });
  }
  return options;
}
function commitNumberDraft(draft, bounds) {
  if (draft.trim() === "") return void 0;
  const parsed = Number(draft);
  if (!Number.isInteger(parsed) || parsed < bounds.min || parsed > bounds.max) return void 0;
  return parsed;
}

// src/client/components/PromptDraftForm.tsx
var import_jsx_runtime11 = require("react/jsx-runtime");
var REFERENCE_PURPOSES = [
  { value: "background", label: "ai.draft.refPurpose.background" },
  { value: "fact", label: "ai.draft.refPurpose.fact" },
  { value: "style", label: "ai.draft.refPurpose.style" },
  { value: "spec", label: "ai.draft.refPurpose.spec" }
];
var EXAMPLES = [
  { titleKey: "ai.draft.example.writing", ideaKey: "ai.draft.example.writing.idea", tipKey: "ai.draft.example.writing.tip" },
  { titleKey: "ai.draft.example.debugging", ideaKey: "ai.draft.example.debugging.idea", tipKey: "ai.draft.example.debugging.tip" },
  { titleKey: "ai.draft.example.research", ideaKey: "ai.draft.example.research.idea", tipKey: "ai.draft.example.research.tip" }
];
var SEARCH_NOTICES = {
  unavailable: "ai.draft.searchUnavailable",
  empty: "ai.draft.searchEmpty",
  failed: "ai.draft.searchFailed"
};
var WARNING_KEYS = {
  "hard-constraint-paraphrased": "ai.draft.warning.hardConstraintParaphrased",
  "quote-summary-polarity-mismatch": "ai.draft.warning.quoteSummaryPolarityMismatch",
  "material-self-claimed-confirmation": "ai.draft.warning.materialSelfClaimedConfirmation",
  "unverified-inference-upgrade": "ai.draft.warning.unverifiedInferenceUpgrade"
};
var STAGE_KEYS = {
  explore: "ai.draft.stage.explore",
  decide: "ai.draft.stage.decide",
  plan: "ai.draft.stage.plan",
  execute: "ai.draft.stage.execute"
};
var ITEM_KIND_KEYS = {
  quote: "ai.draft.itemKind.quote",
  preference: "ai.draft.itemKind.preference",
  inference: "ai.draft.itemKind.inference",
  suggestion: "ai.draft.itemKind.suggestion",
  assumption: "ai.draft.itemKind.assumption",
  pending: "ai.draft.itemKind.pending",
  "rejection-proposal": "ai.draft.itemKind.rejectionProposal"
};
var STATUS_KEYS = {
  "pending-analysis": "ai.draft.status.pendingAnalysis",
  diverged: "ai.draft.status.diverged",
  tainted: "ai.draft.status.tainted"
};
var HISTORY_STATUS_KEYS = {
  superseded: "ai.draft.historyStatus.superseded",
  "needs-review": "ai.draft.historyStatus.needsReview",
  undone: "ai.draft.historyStatus.undone",
  revoked: "ai.draft.historyStatus.revoked"
};
var NOTICE_KEYS = {
  explore: "ai.draft.exploreNotice",
  revise: "ai.draft.reviseNotice",
  initial: "ai.draft.initialNotice"
};
var APPLY_REASON_KEYS = {
  "draft-changed": "ai.draft.applyReason.draftChanged",
  "rev-changed": "ai.draft.applyReason.revChanged",
  "entry-remounted": "ai.draft.applyReason.entryRemounted",
  "inline-refs-removed": "ai.draft.applyReason.inlineRefsRemoved",
  "approval-stale": "ai.draft.applyReason.approvalStale"
};
var HARD_RULE_KEYS = {
  "readonly-write-conflict": "ai.draft.rule.readonlyWrite",
  "offline-network-conflict": "ai.draft.rule.offlineNetwork",
  "rejected-path-revived": "ai.draft.rule.rejectedPath",
  "protected-placeholder-missing": "ai.draft.rule.placeholderMissing",
  "protected-command-missing": "ai.draft.rule.commandMissing",
  "protected-path-missing": "ai.draft.rule.pathMissing",
  "protected-code-missing": "ai.draft.rule.codeMissing"
};
var CHAT_UNAVAILABLE_KEYS = {
  "no-service": "ai.draft.chatUnavailable.noService",
  "no-session": "ai.draft.chatUnavailable.noSession",
  "ownership-mismatch": "ai.draft.chatUnavailable.ownershipMismatch",
  "binding-error": "ai.draft.chatUnavailable.bindingError",
  "subscribe-error": "ai.draft.chatUnavailable.subscribeError",
  "unreadable-snapshot": "ai.draft.chatUnavailable.unreadableSnapshot"
};
function receiverSummary(t, probe) {
  switch (probe.kind) {
    case "ready":
      return { text: `${probe.target.provider} / ${probe.target.model}`, tone: TONE.success };
    case "probing":
      return { text: t("ai.draft.receiverProbing") };
    case "not-configured":
      return { text: t("ai.draft.receiverNotConfigured"), tone: TONE.warn };
    case "unavailable":
      return { text: t(probe.reason === "no-llm" ? "ai.code.noLlm" : "ai.code.route"), tone: TONE.warn };
    case "incompatible":
      return { text: t("ai.draft.error.versionIncompatible"), tone: TONE.warn };
    case "stale":
      return { text: t("ai.draft.error.targetStale"), tone: TONE.warn };
    case "error":
      return { text: t(probe.errorKey), tone: TONE.warn };
    case "idle":
      return { text: t("ai.draft.receiverSelect") };
  }
}
function PromptDraftForm({ t, snapshot: snapshot2, confirmOpen }) {
  const ws = snapshot2.workspace;
  const settings = useSettings();
  const [wide, setWide] = React7.useState(false);
  const [pickerOpen, setPickerOpen] = React7.useState(false);
  const [contextOpen, setContextOpen] = React7.useState(false);
  const [examplesOpen, setExamplesOpen] = React7.useState(false);
  const [narrowBriefOpen, setNarrowBriefOpen] = React7.useState(false);
  const [correctionOpen, setCorrectionOpen] = React7.useState(false);
  const [correctionDraft, setCorrectionDraft] = React7.useState(null);
  const [compareOpen, setCompareOpen] = React7.useState(false);
  const [compareSide, setCompareSide] = React7.useState("after");
  const [moreOpen, setMoreOpen] = React7.useState(false);
  const prevTargetCfg = React7.useRef(`${settings.aiProvider}\0${settings.aiModel}`);
  const surfaceRef = React7.useRef(null);
  const primaryRef = React7.useRef(null);
  const correctionInputRef = React7.useRef(null);
  React7.useEffect(() => {
    const media = window.matchMedia("(min-width: 720px)");
    const sync = () => setWide(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  React7.useEffect(() => {
    const nextCfg = `${settings.aiProvider}\0${settings.aiModel}`;
    if (prevTargetCfg.current !== nextCfg) {
      prevTargetCfg.current = nextCfg;
      void draftWorkspaceHost.probeTarget();
    }
  }, [settings.aiProvider, settings.aiModel]);
  React7.useEffect(() => {
    if (!snapshot2.view.waiting) return;
    const id = window.setInterval(() => draftWorkspaceHost.tickElapsed(), 1e3);
    return () => window.clearInterval(id);
  }, [snapshot2.view.waiting]);
  React7.useEffect(() => {
    setNarrowBriefOpen(false);
    setCorrectionOpen(false);
    setCorrectionDraft(null);
    setCompareOpen(false);
    setCompareSide("after");
    setMoreOpen(false);
  }, [ws?.sessionId]);
  React7.useEffect(() => {
    if (!ws?.undo) setCompareOpen(false);
  }, [ws?.undo]);
  React7.useEffect(() => {
    if (!ws || pickerOpen || confirmOpen) return;
    if (correctionOpen) {
      correctionInputRef.current?.focus({ preventScroll: true });
      return;
    }
    primaryRef.current?.focus({ preventScroll: true });
  }, [ws?.sessionId, ws?.step, correctionOpen]);
  if (!ws) return null;
  const busy = snapshot2.view.waiting;
  const saving = snapshot2.panel.panel.phase === "saving";
  const viewKind = snapshot2.view.kind;
  const busyKey = snapshot2.view.busyKey;
  const hasOverwrite = ws.pendingOverwrite !== void 0;
  const hasUndoConfirm = ws.pendingUndoConfirm === true;
  const templateSession = snapshot2.panel.template;
  const finalTemplate = templateSession ? deriveTemplateRefinement(templateSession) : null;
  const fillTarget = snapshot2.panel.panel.fillTarget;
  const canStartSmart = canSubmitDraftTurn(snapshot2, { action: "start", mode: "smart" });
  const canStartDirect = canSubmitDraftTurn(snapshot2, { action: "start", mode: "direct" });
  const canAnswerSmart = canSubmitDraftTurn(snapshot2, { action: "answer", mode: "smart" });
  const canAnswerDirect = canSubmitDraftTurn(snapshot2, { action: "answer", mode: "direct" });
  const questionControls = projectQuestionControls(ws, canAnswerSmart, canAnswerDirect);
  const copyLabel = (snapshot2.copyFeedback?.target === "result" ? snapshot2.copyFeedback.label : void 0) ?? "ai.copy";
  const receiver = receiverSummary(t, snapshot2.targetProbe);
  const needsReceiver = !isDraftReceiverReady(snapshot2);
  const roundBadge = projectRoundBadge(ws);
  const stoppedDirectIntent = projectStoppedDirectIntent(ws);
  const hasPendingCorrectionDraft = correctionOpen && Boolean(correctionDraft && correctionDraft.text.trim().length > 0);
  const stepTitle = viewKind === "report" ? "ai.checkReport" : viewKind === "template" ? "ai.refined" : viewKind === "error" ? snapshot2.view.headerKey : saving ? "ai.saving" : ws.step === "questions" ? "ai.draft.stepQuestions" : ws.step === "checkpoint" ? "ai.draft.stepCheckpoint" : ws.step === "stopped" ? "ai.draft.stepStopped" : ws.step === "result" ? "ai.draft.result" : "ai.draft.title";
  const openCorrection = (targetId) => {
    const targets = projectCorrectionTargets(ws);
    if (targets.length === 0) return;
    const chosen = targetId ?? (correctionDraft && targets.some((item) => item.id === correctionDraft.targetId) ? correctionDraft.targetId : targets[0].id);
    setCorrectionDraft((prev) => prev && prev.targetId === chosen ? prev : { targetId: chosen, quote: "", text: "" });
    setNarrowBriefOpen(true);
    setCorrectionOpen(true);
  };
  const submitCorrection = () => {
    if (!correctionDraft || busy || hasOverwrite) return;
    const trimmedText = correctionDraft.text.trim();
    if (!trimmedText) return;
    const trimmedQuote = correctionDraft.quote.trim();
    const intent = {
      action: "correct",
      mode: "smart",
      correction: {
        replaces: trimmedQuote ? { id: correctionDraft.targetId, quote: trimmedQuote } : { id: correctionDraft.targetId },
        text: trimmedText
      }
    };
    void draftWorkspaceHost.submitTurn(intent).then((committed) => {
      if (committed) {
        setCorrectionDraft(null);
        setCorrectionOpen(false);
      }
    });
  };
  const onKeyDown = (ev) => {
    if (confirmOpen || ev.nativeEvent.isComposing) return;
    if (ev.key === "Tab") {
      const container = surfaceRef.current;
      if (!container) return;
      const focusable = Array.from(
        container.querySelectorAll(
          "button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], summary, [tabindex]:not([tabindex='-1'])"
        )
      ).filter((el) => el.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (!container.contains(active)) {
        ev.preventDefault();
        (ev.shiftKey ? last : first).focus();
      } else if (ev.shiftKey && active === first) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && active === last) {
        ev.preventDefault();
        first.focus();
      }
      return;
    }
    if (ev.key !== "Escape") return;
    ev.preventDefault();
    ev.stopPropagation();
    if (saving) return;
    if (fillTarget !== null) {
      draftWorkspaceHost.setFillTarget(null);
    } else if (snapshot2.composerApply.kind === "confirm") {
      draftWorkspaceHost.cancelComposerApply();
    } else if (hasUndoConfirm) {
      draftWorkspaceHost.cancelUndo();
    } else if (viewKind === "report" || viewKind === "template" || viewKind === "error") {
      draftWorkspaceHost.backToDraft();
    } else if (pickerOpen) {
      setPickerOpen(false);
    } else if (moreOpen) {
      setMoreOpen(false);
    } else if (correctionOpen) {
      setCorrectionOpen(false);
    } else if (examplesOpen) {
      setExamplesOpen(false);
    } else if (snapshot2.chatPreview.kind !== "closed") {
      draftWorkspaceHost.cancelChatPreview();
    } else if (snapshot2.reauthReview.kind === "pending") {
      draftWorkspaceHost.cancelBodyReauthorization();
    } else if (contextOpen) {
      setContextOpen(false);
    } else {
      draftWorkspaceHost.hideWorkspace();
    }
  };
  const submit = (intent) => {
    if (!canSubmitDraftTurn(snapshot2, intent)) return;
    void draftWorkspaceHost.submitTurn(intent);
  };
  const renderWithBrief = (mainContent) => {
    const briefNode = /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
      BriefSummaryPanel,
      {
        t,
        ws,
        warnings: snapshot2.warnings,
        busy,
        hasOverwrite,
        hasPendingCorrectionDraft,
        correctionOpen,
        correctionDraft,
        setCorrectionDraft,
        correctionInputRef,
        onOpenCorrection: openCorrection,
        onCloseCorrection: () => setCorrectionOpen(false),
        onSubmitCorrection: submitCorrection,
        targetReady: isDraftReceiverReady(snapshot2),
        onViewOldDraft: () => {
          draftWorkspaceHost.viewOldDraft();
        },
        onGenerateFromNew: () => submit({ action: "regenerate", mode: "direct" }),
        onContinueExplore: () => submit({ action: "explore", mode: "smart" }),
        canRegenerate: canSubmitDraftTurn(snapshot2, { action: "regenerate", mode: "direct" }),
        canExplore: canSubmitDraftTurn(snapshot2, { action: "explore", mode: "smart" })
      }
    );
    return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: wide ? RESULT_GRID : RESULT_STACK, children: [
      wide ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("aside", { style: BRIEF_ASIDE, "aria-label": t("ai.draft.currentBrief"), children: briefNode }) : /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
        "details",
        {
          style: SUB_PANEL,
          open: narrowBriefOpen,
          onToggle: (ev) => setNarrowBriefOpen(ev.currentTarget.open),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("summary", { children: t("ai.draft.currentBrief") }),
            briefNode
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { style: EDITOR_COL, children: mainContent })
    ] });
  };
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
    "section",
    {
      ref: surfaceRef,
      "data-prompt-enhancer-draft": "",
      role: "dialog",
      "aria-modal": "true",
      "aria-label": t("ai.draft.title"),
      style: SURFACE,
      onKeyDown,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("header", { style: HEADER4, children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: HEADER_TITLE, children: [
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("strong", { style: dialogTitle, children: t(stepTitle) }),
            roundBadge && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t(roundBadge.kind === "active" ? "ai.draft.roundLabel" : "ai.draft.roundsCompletedLabel").replace("{round}", String(roundBadge.round)) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: HEADER_ACTIONS, children: [
            viewKind === "draft" && ws.step === "result" && !saving && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
              "button",
              {
                type: "button",
                style: button,
                disabled: busy,
                onClick: () => void draftWorkspaceHost.abandonCurrentWorkspace({ confirm: true }),
                children: t("ai.draft.abandon")
              }
            ),
            busy && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, onClick: () => draftWorkspaceHost.cancelActiveRequest(), children: t("ai.cancelRequest") }),
            !saving && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, onClick: () => draftWorkspaceHost.hideWorkspace(), children: t("ai.close") })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: BODY, children: [
          busyKey !== null && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: STATUS_BAR, children: [
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { role: "status", style: muted, children: t(busyKey) }),
            snapshot2.view.waiting && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { "aria-live": "off", style: { ...muted, fontVariantNumeric: "tabular-nums" }, children: t("ai.elapsed").replace("{seconds}", String(snapshot2.elapsedSeconds)) })
          ] }),
          viewKind !== "error" && snapshot2.errorKey !== null && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { role: "alert", style: ERROR_BOX, children: [
            /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { children: [
              t(snapshot2.errorKey),
              !snapshot2.canRetry && ws.lastFailure ? ` \xB7 ${t("ai.draft.reviewBeforeResubmit")}` : ""
            ] }),
            snapshot2.canRetry && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, onClick: () => void draftWorkspaceHost.retryLastTurn(), children: t("ai.retry") })
          ] }),
          snapshot2.chatRevokedNotice && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { role: "status", style: WARN_BOX, children: /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: HEADER_TITLE, children: [
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: t("ai.draft.chatRevokedNotice") }),
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, onClick: () => draftWorkspaceHost.dismissChatRevokedNotice(), children: t("ai.draft.applyDismiss") })
          ] }) }),
          viewKind === "draft" && snapshot2.reauthReview.kind === "pending" && (() => {
            const hasPendingAction = snapshot2.reauthReview.pendingAction !== void 0;
            return /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
              ReauthReviewBanner,
              {
                t,
                ws,
                targetProbe: snapshot2.targetProbe,
                hasPendingAction,
                busy,
                onCancel: () => draftWorkspaceHost.cancelBodyReauthorization(),
                onConfirm: () => void draftWorkspaceHost.confirmBodyReauthorization({ executePending: hasPendingAction })
              }
            );
          })(),
          viewKind === "draft" && snapshot2.reauthReview.kind === "idle" && ws.step === "result" && needsBodyReauthorization(ws) && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { role: "status", style: WARN_BOX, children: /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: HEADER_TITLE, children: [
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: t("ai.draft.reauthTitle") }),
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy, onClick: () => draftWorkspaceHost.openReauthReview(), children: t("ai.draft.reauthConfirm") })
          ] }) }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
            ComposerApplyBanner,
            {
              t,
              state: snapshot2.composerApply,
              onEditBody: () => {
                draftWorkspaceHost.cancelComposerApply();
                if (viewKind === "template") draftWorkspaceHost.backToDraft();
              },
              onCorrectBrief: () => {
                draftWorkspaceHost.cancelComposerApply();
                if (viewKind === "template") draftWorkspaceHost.backToDraft();
                openCorrection();
              },
              onKeepEditing: () => draftWorkspaceHost.cancelComposerApply(),
              onConfirmReplace: () => void draftWorkspaceHost.confirmComposerApply(),
              onDismiss: () => draftWorkspaceHost.cancelComposerApply()
            }
          ),
          viewKind === "draft" && ws.pendingOverwrite && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
            PendingOverwritePanel,
            {
              t,
              from: ws.pendingOverwrite.from,
              currentBody: ws.body,
              candidateBody: ws.pendingOverwrite.candidate.modelBody,
              busy,
              onKeep: () => {
                draftWorkspaceHost.cancelOverwrite();
              },
              onConfirm: () => {
                draftWorkspaceHost.confirmOverwrite();
              }
            }
          ),
          viewKind === "error" && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: SUB_PANEL, children: [
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { role: "alert", children: t(snapshot2.errorKey ?? "ai.fail") }),
            !snapshot2.canRetryRoundTrip && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.reviewBeforeResubmit") }),
            /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: actions, children: [
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, onClick: () => draftWorkspaceHost.backToDraft(), children: t("ai.draft.backToResult") }),
              snapshot2.canRetryRoundTrip && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: primaryButton, onClick: () => void draftWorkspaceHost.retryRoundTripFailure(), children: t("ai.retry") })
            ] })
          ] }),
          viewKind === "report" && ws.checked && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
            PromptCheckReport,
            {
              t,
              report: ws.checked.report,
              stale: isWorkspaceCheckStale(ws),
              onCheckAgain: isDraftReceiverReady(snapshot2) && !ws.viewingOldDraft ? () => void draftWorkspaceHost.runDraftCheck() : void 0,
              onBack: () => draftWorkspaceHost.backToDraft(),
              onCopy: (finding) => void draftWorkspaceHost.copyCheckSuggestion(finding),
              copyLabel: (finding) => (snapshot2.copyFeedback?.target === finding ? snapshot2.copyFeedback.label : void 0) ?? "ai.checkCopySuggestion",
              actions: {
                kind: "draft",
                canUseSuggestion: (finding) => canApplyWorkspaceCheckSuggestion(ws, finding),
                onUseSuggestion: (finding) => {
                  draftWorkspaceHost.useCheckSuggestion(finding);
                }
              }
            }
          ),
          viewKind === "template" && templateSession && finalTemplate && (fillTarget !== null ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
            TemplateVariablesDialog,
            {
              body: finalTemplate.body,
              variables: finalTemplate.variables,
              t,
              focusVariable: fillTarget,
              confirmUnfilled: true,
              confirmLabel: t("ai.apply"),
              onFilled: (text, filledNames) => {
                draftWorkspaceHost.requestApplyToComposer({
                  source: "template",
                  text,
                  filledVariables: filledNames
                });
              },
              onCancel: () => draftWorkspaceHost.setFillTarget(null)
            }
          ) : /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
            PromptTemplateResult,
            {
              t,
              session: templateSession,
              final: finalTemplate,
              saveResult: snapshot2.panel.save,
              draftChanged: false,
              copyLabel,
              applyLabel: finalTemplate.names.length > 0 ? "ai.tryTemplate" : "ai.apply",
              onEdit: (edit) => draftWorkspaceHost.editTemplate(edit),
              onTry: (variable) => {
                if (finalTemplate.names.length > 0) {
                  draftWorkspaceHost.setFillTarget(variable ?? "");
                } else {
                  draftWorkspaceHost.requestApplyToComposer({ source: "template", text: finalTemplate.body });
                }
              },
              onCopy: () => void draftWorkspaceHost.copyTemplateBody(),
              onSave: () => void draftWorkspaceHost.saveDraftTemplate(),
              onRetryWriteBack: () => void draftWorkspaceHost.retryDraftTemplateWriteBack(),
              onBackToDraft: () => draftWorkspaceHost.backToDraft(),
              onClose: () => draftWorkspaceHost.backToDraft()
            }
          )),
          viewKind === "draft" && ws.step === "idea" && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
            IdeaScreen,
            {
              t,
              ws,
              chatPreview: snapshot2.chatPreview,
              targetProbe: snapshot2.targetProbe,
              busy,
              examplesOpen,
              setExamplesOpen,
              contextOpen,
              setContextOpen,
              inputRef: primaryRef
            }
          ),
          viewKind === "draft" && ws.step === "questions" && renderWithBrief(
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
              QuestionsScreen,
              {
                t,
                ws,
                busy: busy || hasOverwrite,
                noticeKey: NOTICE_KEYS[questionControls.mayGenerateNotice],
                firstRef: primaryRef
              }
            )
          ),
          viewKind === "draft" && ws.step === "checkpoint" && renderWithBrief(
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
              CheckpointScreen,
              {
                t,
                ws,
                busy: busy || hasOverwrite,
                canDirect: canAnswerDirect,
                onDirect: () => submit({ action: "answer", mode: "direct" }),
                onContinue: () => draftWorkspaceHost.editWorkspace({ type: "continueCheckpoint" }),
                onViewOldDraft: () => {
                  draftWorkspaceHost.viewOldDraft();
                },
                primaryRef
              }
            )
          ),
          viewKind === "draft" && ws.step === "stopped" && renderWithBrief(
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
              StoppedScreen,
              {
                t,
                ws,
                busy: busy || hasOverwrite,
                canDirect: canSubmitDraftTurn(snapshot2, stoppedDirectIntent),
                onDirect: () => submit(stoppedDirectIntent),
                onOpenCorrection: () => openCorrection(),
                onViewOldDraft: () => {
                  draftWorkspaceHost.viewOldDraft();
                },
                primaryRef
              }
            )
          ),
          viewKind === "draft" && ws.step === "result" && renderWithBrief(
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
              ResultScreen,
              {
                t,
                ws,
                wide,
                busy: busy || hasOverwrite || hasUndoConfirm,
                hasUndoConfirm,
                compareOpen,
                setCompareOpen,
                compareSide,
                setCompareSide,
                moreOpen,
                setMoreOpen,
                canCheck: isDraftReceiverReady(snapshot2) && !ws.viewingOldDraft && Boolean(ws.body.trim()),
                canRefine: isDraftReceiverReady(snapshot2) && !ws.viewingOldDraft && Boolean(ws.body.trim()),
                canRevise: canSubmitDraftTurn(snapshot2, { action: "revise", mode: "smart" }),
                canRegenerate: canSubmitDraftTurn(snapshot2, { action: "regenerate", mode: "direct" }),
                onExitOldDraft: () => {
                  draftWorkspaceHost.exitOldDraft();
                },
                onAdoptOldDraft: () => {
                  draftWorkspaceHost.adoptOldDraft();
                },
                onGenerateFromNew: () => submit({ action: "regenerate", mode: "direct" }),
                onRunCheck: () => void draftWorkspaceHost.runDraftCheck(),
                onRunRefine: () => void draftWorkspaceHost.runDraftRefine(),
                onOpenReport: () => {
                  setMoreOpen(false);
                  draftWorkspaceHost.openExistingReport();
                },
                onRegenerate: () => {
                  setMoreOpen(false);
                  submit({ action: "regenerate", mode: "direct" });
                },
                onAbandon: () => {
                  setMoreOpen(false);
                  void draftWorkspaceHost.abandonCurrentWorkspace({ confirm: true });
                },
                onRevise: () => submit({ action: "revise", mode: "smart" }),
                onRequestUndo: () => {
                  draftWorkspaceHost.requestUndo();
                },
                onConfirmUndo: () => {
                  draftWorkspaceHost.confirmUndo();
                },
                onCancelUndo: () => {
                  draftWorkspaceHost.cancelUndo();
                },
                editorRef: primaryRef
              }
            )
          )
        ] }),
        viewKind === "draft" && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("footer", { style: FOOTER, children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: RECEIVER_ROW, children: [
            /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: RECEIVER_INFO, children: [
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.receiverLabel") }),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: { ...RECEIVER_VALUE, color: receiver.tone ?? TOKEN.fg }, children: receiver.text })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: RECEIVER_ACTIONS, children: [
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                "button",
                {
                  type: "button",
                  style: button,
                  disabled: busy || snapshot2.targetProbe.kind === "probing",
                  onClick: () => void draftWorkspaceHost.probeTarget(),
                  children: t("ai.draft.receiverRecheck")
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                "button",
                {
                  type: "button",
                  style: needsReceiver ? primaryButton : button,
                  "aria-expanded": pickerOpen,
                  onClick: () => setPickerOpen((open) => !open),
                  children: t("ai.draft.receiverSelect")
                }
              )
            ] })
          ] }),
          pickerOpen && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
            ReceiverPicker,
            {
              t,
              provider: settings.aiProvider,
              model: settings.aiModel,
              onClose: () => setPickerOpen(false)
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FOOTER_ACTIONS, children: [
            ws.step === "idea" && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(import_jsx_runtime11.Fragment, { children: [
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                "button",
                {
                  type: "button",
                  style: button,
                  disabled: busy,
                  onClick: () => void draftWorkspaceHost.abandonCurrentWorkspace({ confirm: true }),
                  children: t("ai.draft.abandon")
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                "button",
                {
                  type: "button",
                  style: button,
                  disabled: busy || !canStartDirect,
                  onClick: () => submit({ action: "start", mode: "direct" }),
                  children: t("ai.draft.generateDirect")
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                "button",
                {
                  type: "button",
                  style: primaryButton,
                  disabled: busy || !canStartSmart,
                  onClick: () => submit({ action: "start", mode: "smart" }),
                  children: t("ai.draft.generateSmart")
                }
              )
            ] }),
            ws.step === "questions" && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(import_jsx_runtime11.Fragment, { children: [
              (ws.pendingRevision || ws.reviseGroup) && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                "button",
                {
                  type: "button",
                  style: button,
                  disabled: busy,
                  onClick: () => {
                    draftWorkspaceHost.abandonRevise();
                  },
                  children: t("ai.draft.abandonRevise")
                }
              ),
              ws.exploreGroup && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                "button",
                {
                  type: "button",
                  style: button,
                  disabled: busy,
                  onClick: () => {
                    draftWorkspaceHost.abandonExplore();
                  },
                  children: t("ai.draft.abandonExplore")
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                "button",
                {
                  type: "button",
                  style: button,
                  disabled: busy,
                  onClick: () => void draftWorkspaceHost.abandonCurrentWorkspace({ confirm: true }),
                  children: t("ai.draft.abandon")
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                "button",
                {
                  type: "button",
                  style: button,
                  disabled: busy || !questionControls.canGenerateDirect,
                  onClick: () => submit({ action: "answer", mode: "direct" }),
                  children: t("ai.draft.generateNow")
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                "button",
                {
                  type: "button",
                  style: primaryButton,
                  disabled: busy || !questionControls.canContinue,
                  onClick: () => submit({ action: "answer", mode: "smart" }),
                  children: t("ai.draft.continueClarify")
                }
              )
            ] }),
            (ws.step === "checkpoint" || ws.step === "stopped") && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(import_jsx_runtime11.Fragment, { children: [
              (ws.pendingRevision || ws.reviseGroup) && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                "button",
                {
                  type: "button",
                  style: button,
                  disabled: busy,
                  onClick: () => {
                    draftWorkspaceHost.abandonRevise();
                  },
                  children: t("ai.draft.abandonRevise")
                }
              ),
              ws.exploreGroup && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                "button",
                {
                  type: "button",
                  style: button,
                  disabled: busy,
                  onClick: () => {
                    draftWorkspaceHost.abandonExplore();
                  },
                  children: t("ai.draft.abandonExplore")
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                "button",
                {
                  type: "button",
                  style: button,
                  disabled: busy,
                  onClick: () => void draftWorkspaceHost.abandonCurrentWorkspace({ confirm: true }),
                  children: t("ai.draft.abandon")
                }
              )
            ] }),
            ws.step === "result" && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(import_jsx_runtime11.Fragment, { children: [
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                "button",
                {
                  type: "button",
                  style: button,
                  disabled: busy || !(ws.viewingOldDraft && ws.result ? ws.result.modelBody : ws.body).trim(),
                  onClick: () => void draftWorkspaceHost.copyBody(),
                  children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { "aria-live": "polite", children: t(copyLabel) })
                }
              ),
              !ws.viewingOldDraft && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                "button",
                {
                  type: "button",
                  style: primaryButton,
                  disabled: busy || hasOverwrite || hasUndoConfirm || snapshot2.composerApply.kind === "verifying" || !ws.body.trim(),
                  onClick: () => draftWorkspaceHost.requestApplyToComposer({ source: "draft", text: ws.body }),
                  children: t("ai.apply")
                }
              )
            ] })
          ] })
        ] })
      ]
    }
  );
}
function ReauthReviewBanner({
  t,
  ws,
  targetProbe,
  hasPendingAction,
  busy,
  onCancel,
  onConfirm
}) {
  const id = React7.useId();
  const scope2 = projectSendScopeSummary(ws);
  const receiver = receiverSummary(t, targetProbe);
  const canConfirm = !busy && isDraftReceiverReady({ workspace: ws, targetProbe }) && Boolean(ws.body.trim());
  const excludedText = t("ai.draft.reauthExcludedSummary").replace("{chat}", String(scope2.revokedChatCount)).replace("{evidence}", String(scope2.revokedEvidenceCount));
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { role: "region", "aria-label": t("ai.draft.reauthTitle"), style: WARN_BOX, children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("strong", { style: LABEL4, children: t("ai.draft.reauthTitle") }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.reauthHint") }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { style: muted, children: [
      t("ai.draft.receiverLabel"),
      ": ",
      receiver.text,
      " \xB7 ",
      excludedText,
      scope2.briefExcluded ? ` \xB7 ${t("ai.draft.reauthBriefExcluded")}` : ""
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("label", { htmlFor: `${id}-body`, style: LABEL4, children: t("ai.draft.reauthBodyLabel") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "textarea",
        {
          id: `${id}-body`,
          rows: 3,
          readOnly: busy,
          style: textArea,
          value: ws.body,
          onChange: (ev) => draftWorkspaceHost.editWorkspace({ type: "body", value: ev.currentTarget.value })
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: actions, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy, onClick: onCancel, children: t("ai.draft.reauthCancel") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: primaryButton, disabled: !canConfirm, onClick: onConfirm, children: t(hasPendingAction ? "ai.draft.reauthConfirmContinue" : "ai.draft.reauthConfirm") })
    ] })
  ] });
}
function ComposerApplyBanner({
  t,
  state: state2,
  onEditBody,
  onCorrectBrief,
  onKeepEditing,
  onConfirmReplace,
  onDismiss
}) {
  if (state2.kind === "idle") return null;
  if (state2.kind === "verifying") {
    return /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { role: "status", style: SUB_PANEL, children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.applyVerifying") }) });
  }
  if (state2.kind === "unconfirmed") {
    return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { role: "status", style: WARN_BOX, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: t("ai.draft.applyUnconfirmed") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { style: actions, children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, onClick: onDismiss, children: t("ai.draft.applyDismiss") }) })
    ] });
  }
  if (state2.kind === "rejected") {
    return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { role: "alert", style: ERROR_BOX, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: t("ai.draft.applyRejected") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, onClick: onDismiss, children: t("ai.draft.applyDismiss") })
    ] });
  }
  if (state2.kind === "blocked-constraint") {
    return /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { role: "alert", style: ERROR_BOX, children: /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("strong", { style: LABEL4, children: t("ai.draft.applyBlockedTitle") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("ul", { style: LIST2, children: state2.violations.map((v, i) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("li", { children: t(HARD_RULE_KEYS[v.rule]) }, `${v.rule}-${v.sourceId}-${i}`)) }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: actions, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, onClick: onCorrectBrief, children: t("ai.draft.correctBrief") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: primaryButton, onClick: onEditBody, children: t("ai.draft.applyEditBody") })
      ] })
    ] }) });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { role: "region", "aria-label": t("ai.draft.replace"), style: WARN_BOX, children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("ul", { style: LIST2, children: state2.reasons.map((reason) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("li", { children: t(APPLY_REASON_KEYS[reason]) }, reason)) }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: COMPARE_GRID2, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.currentComposer") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("pre", { style: PREVIEW_BOX, children: state2.approval.snapshot.draft })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.overwriteCandidate") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("pre", { style: PREVIEW_BOX, children: state2.approval.text })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: actions, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, onClick: onKeepEditing, children: t("ai.draft.keepEditing") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: primaryButton, onClick: onConfirmReplace, children: t("ai.draft.replace") })
    ] })
  ] });
}
function PendingOverwritePanel({
  t,
  from,
  currentBody,
  candidateBody,
  busy,
  onKeep,
  onConfirm
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { role: "region", "aria-label": t("ai.draft.overwriteTitle"), style: WARN_BOX, children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("strong", { style: LABEL4, children: t("ai.draft.overwriteTitle") }),
    from === "regenerate" && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.regenerateOverwriteNote") }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: COMPARE_GRID2, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.overwriteCurrent") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("pre", { style: PREVIEW_BOX, children: currentBody })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.overwriteCandidate") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("pre", { style: PREVIEW_BOX, children: candidateBody })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: actions, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy, onClick: onKeep, children: t("ai.draft.overwriteKeep") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: primaryButton, disabled: busy, onClick: onConfirm, children: t("ai.draft.overwriteConfirm") })
    ] })
  ] });
}
function BriefSummaryPanel({
  t,
  ws,
  warnings,
  busy,
  hasOverwrite,
  hasPendingCorrectionDraft,
  correctionOpen,
  correctionDraft,
  setCorrectionDraft,
  correctionInputRef,
  onOpenCorrection,
  onCloseCorrection,
  onSubmitCorrection,
  targetReady,
  onViewOldDraft,
  onGenerateFromNew,
  onContinueExplore,
  canRegenerate,
  canExplore
}) {
  const summary = projectBriefSummary(ws, warnings, { hasPendingCorrectionDraft });
  const history = projectHistoryGroups(ws);
  const statusKey = STATUS_KEYS[summary.status];
  const understandingLabel = summary.understanding?.isGenerationBasis ? summary.status === "body-edited" ? "ai.draft.briefBasisEdited" : "ai.draft.understanding" : "ai.draft.briefUnderstanding";
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: BRIEF_STACK, children: [
    statusKey && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { role: "status", style: STATUS_BADGE, children: t(statusKey) }),
    summary.understanding && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: HEADER_TITLE, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("strong", { style: LABEL4, children: t(understandingLabel) }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t(STAGE_KEYS[summary.understanding.stage]) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { children: summary.understanding.goal }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: summary.understanding.deliverable })
    ] }),
    summary.attention.hasItems && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { role: "status", style: WARN_BOX, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("strong", { style: LABEL4, children: t("ai.draft.attention") }),
      summary.attention.diverged && !ws.viewingOldDraft && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: t("ai.draft.status.diverged") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: TOGGLE_ROW, children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy || hasOverwrite, onClick: onViewOldDraft, children: t("ai.draft.viewOldDraft") }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy || hasOverwrite || !canRegenerate, onClick: onGenerateFromNew, children: t("ai.draft.generateFromNewBrief") })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("ul", { style: LIST2, children: [
        summary.attention.pendingItems.map((item, i) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("li", { children: [
          t(ITEM_KIND_KEYS[item.kind]),
          ": ",
          item.text
        ] }, `pend-${i}`)),
        summary.attention.stagedQuestions.map((q, i) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("li", { children: [
          q.question,
          " \u2014 ",
          q.impact
        ] }, `staged-${i}`)),
        summary.attention.reviewItems.map((item, i) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("li", { children: [
          t("ai.draft.reviewNeeded"),
          ": ",
          item.quote ?? item.reason
        ] }, `rev-${item.sourceId}-${i}`)),
        summary.attention.conflicts.hardConflicts.map((c, i) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("li", { children: [
          t(c.kind === "readonly-write-conflict" ? "ai.draft.conflictReadonly" : "ai.draft.conflictOffline"),
          c.match
        ] }, `hc-${c.sourceId}-${i}`)),
        summary.attention.conflicts.reviewNeeded.map((r, i) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("li", { children: [
          t("ai.draft.hardRequirementDeleted"),
          r.text
        ] }, `rn-${r.sourceId}-${i}`)),
        summary.attention.warnings.map((w, i) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("li", { children: [
          t("ai.draft.warnings"),
          ": ",
          t(WARNING_KEYS[w.code])
        ] }, `w-${w.code}-${w.sourceId}-${i}`))
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("details", { style: DETAILS, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("summary", { children: [
        t("ai.draft.confirmed"),
        " (",
        summary.confirmed.length,
        ")"
      ] }),
      summary.confirmed.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { style: muted, children: t("ai.draft.confirmedEmpty") }) : /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("ul", { style: LIST2, children: summary.confirmed.map((item) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("li", { children: [
        item.question ? `${item.question}: ` : "",
        item.selected.length > 0 ? `${item.selected.join(" / ")} ` : "",
        item.text
      ] }, item.id)) })
    ] }),
    ws.auth.chatFragments.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("details", { style: DETAILS, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("summary", { children: [
        t("ai.draft.chatReferenced"),
        " (",
        ws.auth.chatFragments.length,
        ")"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: BRIEF_STACK, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("ul", { style: LIST2, children: ws.auth.chatFragments.map((frag) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("li", { style: FIELD3, children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: HEADER_TITLE, children: [
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: STATUS_TAG, children: t(frag.role === "user" ? "ai.draft.chatRole.user" : "ai.draft.chatRole.assistant") }),
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
              "button",
              {
                type: "button",
                style: button,
                onClick: () => draftWorkspaceHost.revokeChatReferences([frag.id]),
                children: t("ai.draft.chatRemoveOne")
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { style: PREVIEW_BOX, children: frag.text })
        ] }, frag.id)) }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, onClick: () => draftWorkspaceHost.revokeChatReferences(), children: t("ai.draft.chatRevoke") }) })
      ] })
    ] }),
    (summary.assumptionsAndMissing.briefItems.length > 0 || summary.assumptionsAndMissing.assumptions.length > 0 || summary.assumptionsAndMissing.missingInputs.length > 0) && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("details", { style: DETAILS, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("summary", { children: t("ai.draft.assumptionsAndMissing") }),
      summary.assumptionsAndMissing.briefItems.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("ul", { style: LIST2, children: summary.assumptionsAndMissing.briefItems.map((item, i) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("li", { children: [
        "[",
        t(ITEM_KIND_KEYS[item.kind]),
        "] ",
        item.text
      ] }, `bi-${i}`)) }),
      summary.assumptionsAndMissing.assumptions.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.assumptions") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("ul", { style: LIST2, children: summary.assumptionsAndMissing.assumptions.map((item) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("li", { children: item }, item)) })
      ] }),
      summary.assumptionsAndMissing.missingInputs.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.missingInputs") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("ul", { style: LIST2, children: summary.assumptionsAndMissing.missingInputs.map((item) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("li", { children: item }, item)) })
      ] })
    ] }),
    summary.toVerify.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("details", { style: DETAILS, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("summary", { children: t("ai.draft.toVerify") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("ul", { style: LIST2, children: summary.toVerify.map((item) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("li", { children: item }, item)) })
    ] }),
    summary.sources.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(SourceList, { t, sources: summary.sources }),
    history.totalCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("details", { style: DETAILS, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("summary", { children: [
        t("ai.draft.history"),
        " (",
        history.totalCount,
        ")"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: BRIEF_STACK, children: [
        history.rounds.map((group) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("details", { style: DETAILS, children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("summary", { children: t("ai.draft.roundLabel").replace("{round}", String(group.round)) }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("ul", { style: LIST2, children: group.items.map((entry) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
            HistoryItem,
            {
              t,
              entry,
              busy: busy || hasOverwrite,
              onEdit: onOpenCorrection
            },
            entry.id
          )) })
        ] }, `round-${group.round}`)),
        history.otherEntries.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("details", { style: DETAILS, children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("summary", { children: t("ai.draft.historyOther") }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("ul", { style: LIST2, children: history.otherEntries.map((entry) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
            HistoryItem,
            {
              t,
              entry,
              busy: busy || hasOverwrite,
              onEdit: onOpenCorrection
            },
            entry.id
          )) })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: TOGGLE_ROW, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "button",
        {
          type: "button",
          style: button,
          disabled: busy || hasOverwrite || projectCorrectionTargets(ws).length === 0,
          onClick: () => onOpenCorrection(),
          children: t("ai.draft.correctBrief")
        }
      ),
      ws.step === "result" && !ws.viewingOldDraft && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "button",
        {
          type: "button",
          style: button,
          disabled: busy || hasOverwrite || !canExplore,
          onClick: onContinueExplore,
          children: t("ai.draft.continueExplore")
        }
      )
    ] }),
    correctionOpen && correctionDraft && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
      CorrectionEditor,
      {
        t,
        ws,
        draft: correctionDraft,
        busy: busy || hasOverwrite,
        targetReady,
        inputRef: correctionInputRef,
        onChange: setCorrectionDraft,
        onCancel: onCloseCorrection,
        onSubmit: onSubmitCorrection
      }
    )
  ] });
}
function HistoryItem({
  t,
  entry,
  busy,
  onEdit
}) {
  const statusKey = HISTORY_STATUS_KEYS[entry.status];
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("li", { style: FIELD3, children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: TOGGLE_ROW, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { children: [
        entry.question ? `${entry.question}: ` : "",
        entry.selected.length > 0 ? `${entry.selected.join(" / ")} ` : "",
        entry.effectiveText ?? entry.originalText
      ] }),
      statusKey && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: STATUS_TAG, children: t(statusKey) }),
      entry.canEdit && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy, onClick: () => onEdit(entry.id), children: t("ai.draft.editAnswer") })
    ] }),
    entry.effectiveText !== void 0 && entry.effectiveText !== entry.originalText && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { style: muted, children: [
      t("ai.draft.historyOriginal"),
      ": ",
      entry.originalText
    ] })
  ] });
}
function CorrectionEditor({
  t,
  ws,
  draft,
  busy,
  targetReady,
  inputRef,
  onChange,
  onCancel,
  onSubmit
}) {
  const id = React7.useId();
  const targets = projectCorrectionTargets(ws);
  const impact = previewCorrectionImpact(ws, draft.targetId);
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: SUB_PANEL, children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("label", { htmlFor: `${id}-target`, style: LABEL4, children: t("ai.draft.correctTarget") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "select",
        {
          id: `${id}-target`,
          style: select,
          value: draft.targetId,
          disabled: busy,
          onChange: (ev) => onChange({ ...draft, targetId: ev.currentTarget.value, quote: "" }),
          children: targets.map((item) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("option", { value: item.id, children: item.label.slice(0, 60) }, item.id))
        }
      ),
      impact.target && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { style: muted, children: [
        t("ai.draft.historyOriginal"),
        ": ",
        impact.target.text || impact.target.selected.join(" / ")
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("label", { htmlFor: `${id}-quote`, style: LABEL4, children: t("ai.draft.correctQuote") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "input",
        {
          id: `${id}-quote`,
          type: "text",
          style: textInput,
          value: draft.quote,
          disabled: busy,
          onChange: (ev) => onChange({ ...draft, quote: ev.currentTarget.value })
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("label", { htmlFor: `${id}-text`, style: LABEL4, children: t("ai.draft.correctText") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "textarea",
        {
          id: `${id}-text`,
          ref: inputRef,
          rows: 2,
          maxLength: DRAFT_LIMITS.answer,
          style: textArea,
          value: draft.text,
          readOnly: busy,
          onChange: (ev) => onChange({ ...draft, text: ev.currentTarget.value })
        }
      )
    ] }),
    (impact.directlyAffected.length > 0 || impact.subsequentAnswers.length > 0 || impact.willDivergeFromDraft) && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: muted, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("strong", { children: t("ai.draft.correctImpactTitle") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("ul", { style: LIST2, children: [
        impact.directlyAffected.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("li", { children: [
          t("ai.draft.correctImpactAffected"),
          " (",
          impact.directlyAffected.length,
          ")"
        ] }),
        impact.subsequentAnswers.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("li", { children: [
          t("ai.draft.correctImpactSubsequent"),
          " (",
          impact.subsequentAnswers.length,
          ")"
        ] }),
        impact.willDivergeFromDraft && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("li", { children: t("ai.draft.correctImpactDiverge") })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: actions, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy, onClick: onCancel, children: t("ai.draft.correctCancel") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: primaryButton, disabled: busy || !targetReady || !draft.text.trim(), onClick: onSubmit, children: t("ai.draft.correctSubmit") })
    ] })
  ] });
}
function ChatContextSection({
  t,
  ws,
  chatPreview,
  targetProbe,
  busy
}) {
  const receiver = receiverSummary(t, targetProbe);
  const authorizedCount = ws.auth.chatFragments.length;
  const receiverReady = isDraftReceiverReady({ workspace: ws, targetProbe });
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: CHAT_SECTION_DIVIDER, children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: HEADER_TITLE, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("strong", { style: LABEL4, children: t("ai.draft.chatTitle") }),
      authorizedCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: STATUS_TAG, children: authorizedCount })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.chatHint") }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: TOGGLE_ROW, children: [
      chatPreview.kind === "closed" && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy, onClick: () => draftWorkspaceHost.openChatPreview(), children: t(authorizedCount > 0 ? "ai.draft.chatChange" : "ai.draft.chatPreviewOpen") }),
      authorizedCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, onClick: () => draftWorkspaceHost.revokeChatReferences(), children: t("ai.draft.chatRevoke") })
    ] }),
    chatPreview.kind === "unavailable" && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { role: "status", style: WARN_BOX, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: t(CHAT_UNAVAILABLE_KEYS[chatPreview.reason]) }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: actions, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, onClick: () => draftWorkspaceHost.refreshChatPreview(), children: t("ai.draft.chatRefresh") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, onClick: () => draftWorkspaceHost.cancelChatPreview(), children: t("ai.close") })
      ] })
    ] }),
    chatPreview.kind === "empty" && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { role: "status", style: CHAT_NOTICE_ROW, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.chatEmpty") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: actions, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, onClick: () => draftWorkspaceHost.refreshChatPreview(), children: t("ai.draft.chatRefresh") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, onClick: () => draftWorkspaceHost.cancelChatPreview(), children: t("ai.close") })
      ] })
    ] }),
    chatPreview.kind === "ready" && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { role: "region", "aria-label": t("ai.draft.chatTitle"), style: SUB_PANEL, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: muted, children: [
        t("ai.draft.receiverLabel"),
        ": ",
        receiver.text
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: muted, children: [
        t("ai.draft.chatScopeNote").replace("{total}", String(chatPreview.meta.totalNodes)).replace("{excluded}", String(chatPreview.meta.excludedNodes)),
        chatPreview.meta.nonTextBlocksSkipped ? t("ai.draft.chatNonTextSkipped") : ""
      ] }),
      chatPreview.hasNewerMessages && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { role: "status", style: WARN_BOX, children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: t("ai.draft.chatNewerNotice") }) }),
      chatPreview.meta.overLimitCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { role: "status", style: WARN_BOX, children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: t("ai.draft.chatOverLimitCount").replace("{count}", String(chatPreview.meta.overLimitCount)) }) }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { style: CHAT_LIST, children: chatPreview.items.map((item) => {
        const checked = chatPreview.selectedIds.includes(item.fragmentId);
        return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: CHAT_ITEM, children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("label", { style: CHAT_ITEM_HEADER, children: [
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
              "input",
              {
                type: "checkbox",
                checked,
                disabled: busy || item.exceedsLimit,
                onChange: () => draftWorkspaceHost.toggleChatPreviewItem(item.fragmentId)
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: STATUS_TAG, children: t(item.role === "user" ? "ai.draft.chatRole.user" : "ai.draft.chatRole.assistant") }),
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.chatCharCount").replace("{count}", String(item.charCount)) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("pre", { style: CHAT_PREVIEW_TEXT, children: item.text }),
          item.exceedsLimit && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: { ...muted, color: TONE.warn }, children: t("ai.draft.chatOverLimitItem").replace("{limit}", String(DRAFT_LIMITS.fragment)) })
        ] }, item.fragmentId);
      }) }),
      !receiverReady && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { role: "status", style: WARN_BOX, children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: t("ai.draft.chatNeedReceiver") }) }),
      receiverReady && chatPreview.selectedIds.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: { ...muted, color: TONE.warn }, children: t("ai.draft.chatNeedSelection") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: actions, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy, onClick: () => draftWorkspaceHost.refreshChatPreview(), children: t("ai.draft.chatRefresh") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, onClick: () => draftWorkspaceHost.cancelChatPreview(), children: t("ai.draft.chatCancel") }),
        (() => {
          const confirmDisabled = busy || !receiverReady || chatPreview.selectedIds.length === 0;
          const confirmTitle = !receiverReady ? t("ai.draft.chatNeedReceiver") : chatPreview.selectedIds.length === 0 ? t("ai.draft.chatNeedSelection") : void 0;
          return /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
            "button",
            {
              type: "button",
              style: confirmDisabled ? DISABLED_PRIMARY_BUTTON : primaryButton,
              disabled: confirmDisabled,
              title: confirmTitle,
              onClick: () => draftWorkspaceHost.confirmChatPreview(),
              children: t("ai.draft.chatConfirm")
            }
          );
        })()
      ] })
    ] })
  ] });
}
function IdeaScreen({
  t,
  ws,
  chatPreview,
  targetProbe,
  busy,
  examplesOpen,
  setExamplesOpen,
  contextOpen,
  setContextOpen,
  inputRef
}) {
  const id = React7.useId();
  const [refDrafts, setRefDrafts] = React7.useState(() => initialReferenceDrafts(ws.references));
  const lastRefSessionRef = React7.useRef(ws.sessionId);
  const lastSyncedRefsRef = React7.useRef(ws.references);
  React7.useEffect(() => {
    const sessionChanged = lastRefSessionRef.current !== ws.sessionId;
    lastRefSessionRef.current = ws.sessionId;
    if (sessionChanged || !sameReferenceList(ws.references, lastSyncedRefsRef.current)) {
      lastSyncedRefsRef.current = ws.references;
      setRefDrafts(initialReferenceDrafts(ws.references));
    }
  }, [ws.sessionId, ws.references]);
  const canFill = canFillWorkspaceExample(ws);
  const searchNotice = ws.search && SEARCH_NOTICES[ws.search.status];
  const syncReferences = (nextDrafts) => {
    const { nonEmpty } = referenceDraftStats(nextDrafts);
    lastSyncedRefsRef.current = nonEmpty;
    setRefDrafts(nextDrafts);
    draftWorkspaceHost.editWorkspace({ type: "references", references: nonEmpty });
  };
  const { totalChars: totalRefChars, exceedsLimit: refExceedsLimit } = referenceDraftStats(refDrafts);
  const hasChips = !!ws.executor.trim() || ws.references.length > 0 || ws.sources.length > 0 || ws.auth.chatFragments.length > 0;
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: CENTER_BLOCK, children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("label", { htmlFor: `${id}-idea`, style: PROMPT_TEXT, children: t("ai.draft.promptHeading") }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { id: `${id}-hint`, style: muted, children: t("ai.draft.ideaHint") }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
      "textarea",
      {
        id: `${id}-idea`,
        ref: inputRef,
        "aria-describedby": `${id}-hint`,
        value: ws.idea,
        readOnly: busy,
        style: IDEA_EDITOR,
        onChange: (ev) => draftWorkspaceHost.editWorkspace({ type: "idea", value: ev.currentTarget.value })
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: TOGGLE_ROW, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "button",
        {
          type: "button",
          style: button,
          "aria-expanded": examplesOpen,
          "aria-controls": `${id}-examples`,
          onClick: () => setExamplesOpen(!examplesOpen),
          children: t(examplesOpen ? "ai.draft.hideExamples" : "ai.draft.examples")
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "button",
        {
          type: "button",
          style: button,
          "aria-expanded": contextOpen,
          "aria-controls": `${id}-context`,
          onClick: () => setContextOpen(!contextOpen),
          children: t("ai.draft.contextToggle")
        }
      )
    ] }),
    !contextOpen && hasChips && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: CHIPS, children: [
      ws.executor.trim() && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
        "button",
        {
          type: "button",
          style: CHIP2,
          disabled: busy,
          onClick: () => draftWorkspaceHost.editWorkspace({ type: "executor", value: "" }),
          children: [
            t("ai.draft.executorChip"),
            " \xD7"
          ]
        }
      ),
      ws.auth.chatFragments.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
        "button",
        {
          type: "button",
          style: CHIP2,
          onClick: () => draftWorkspaceHost.revokeChatReferences(),
          children: [
            t("ai.draft.chatChip"),
            " (",
            ws.auth.chatFragments.length,
            ") \xD7"
          ]
        }
      ),
      ws.references.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
        "button",
        {
          type: "button",
          style: CHIP2,
          disabled: busy,
          onClick: () => syncReferences(initialReferenceDrafts([])),
          children: [
            t("ai.draft.referencesChip"),
            " (",
            ws.references.length,
            ") \xD7"
          ]
        }
      ),
      ws.sources.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
        "button",
        {
          type: "button",
          style: CHIP2,
          disabled: busy,
          onClick: () => draftWorkspaceHost.editWorkspace({ type: "query", value: "" }),
          children: [
            t("ai.draft.sources"),
            " (",
            ws.sources.length,
            ") \xD7"
          ]
        }
      )
    ] }),
    examplesOpen && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { id: `${id}-examples`, style: SUB_PANEL, children: [
      EXAMPLES.map(({ titleKey, ideaKey, tipKey }) => {
        const title = t(titleKey);
        const value = t(ideaKey);
        return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: EXAMPLE, children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: HEADER_TITLE, children: [
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("strong", { children: title }),
            canFill && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
              "button",
              {
                type: "button",
                style: button,
                disabled: busy,
                "aria-label": `${t("ai.draft.useExample")}: ${title}`,
                onClick: () => {
                  draftWorkspaceHost.editWorkspace({ type: "fillExample", value });
                  setExamplesOpen(false);
                  inputRef.current?.focus({ preventScroll: true });
                },
                children: t("ai.draft.useExample")
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { children: value }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t(tipKey) })
        ] }, titleKey);
      }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.reuseTip").replace("{action}", t("ai.refine")) })
    ] }),
    contextOpen && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { id: `${id}-context`, style: SUB_PANEL, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.contextIntro") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("label", { htmlFor: `${id}-executor`, style: LABEL4, children: t("ai.draft.executorField") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
          "textarea",
          {
            id: `${id}-executor`,
            value: ws.executor,
            maxLength: DRAFT_LIMITS.executor,
            rows: 2,
            readOnly: busy,
            placeholder: t("ai.draft.executorExample"),
            style: textArea,
            onChange: (ev) => draftWorkspaceHost.editWorkspace({ type: "executor", value: ev.currentTarget.value })
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.executorHelp") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: HEADER_TITLE, children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("label", { htmlFor: `${id}-ref-0`, style: LABEL4, children: t("ai.draft.references") }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.refCount").replace("{used}", String(totalRefChars)).replace("{limit}", String(DRAFT_LIMITS.references)) })
        ] }),
        refDrafts.map((refItem, idx) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: HEADER_TITLE, children: [
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
              "select",
              {
                "aria-label": t("ai.draft.refPurposeLabel"),
                style: select,
                value: refItem.purpose,
                disabled: busy,
                onChange: (ev) => {
                  const nextPurpose = ev.currentTarget.value;
                  syncReferences(updateReferenceDraft(refDrafts, idx, { purpose: nextPurpose }));
                },
                children: REFERENCE_PURPOSES.map(({ value, label: label2 }) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("option", { value, children: t(label2) }, value))
              }
            ),
            refDrafts.length > 1 && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
              "button",
              {
                type: "button",
                style: button,
                disabled: busy,
                onClick: () => syncReferences(removeReferenceDraft(refDrafts, idx)),
                children: t("ai.draft.refRemove")
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
            "textarea",
            {
              id: `${id}-ref-${idx}`,
              value: refItem.text,
              rows: 2,
              readOnly: busy,
              placeholder: t("ai.draft.refPlaceholder"),
              style: textArea,
              onChange: (ev) => {
                const nextText = ev.currentTarget.value;
                syncReferences(updateReferenceDraft(refDrafts, idx, { text: nextText }));
              }
            }
          )
        ] }, refItem.id)),
        refExceedsLimit && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { role: "alert", style: ERROR_BOX, children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: t("ai.draft.error.inputLimit") }) }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
          "button",
          {
            type: "button",
            style: button,
            disabled: busy || refExceedsLimit || totalRefChars >= DRAFT_LIMITS.references,
            onClick: () => setRefDrafts(addReferenceDraft(refDrafts)),
            children: t("ai.draft.refAdd")
          }
        ) }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.referencesHelp") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("label", { htmlFor: `${id}-query`, style: LABEL4, children: t("ai.draft.query") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: TOGGLE_ROW, children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
            "input",
            {
              id: `${id}-query`,
              type: "text",
              maxLength: 240,
              value: ws.query,
              disabled: busy,
              placeholder: t("ai.draft.queryPlaceholder"),
              style: { ...textInput, flex: "1 1 180px" },
              onChange: (ev) => draftWorkspaceHost.editWorkspace({ type: "query", value: ev.currentTarget.value })
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
            "button",
            {
              type: "button",
              style: button,
              disabled: busy || !ws.query.trim(),
              onClick: () => void draftWorkspaceHost.searchSources(),
              children: t("ai.draft.search")
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.queryHint") }),
        searchNotice && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { role: "status", style: muted, children: t(searchNotice) }),
        ws.sources.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(SourceList, { t, sources: ws.sources })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(ChatContextSection, { t, ws, chatPreview, targetProbe, busy })
    ] })
  ] });
}
function QuestionsScreen({
  t,
  ws,
  busy,
  noticeKey,
  firstRef
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: BRIEF_STACK, children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { role: "status", style: SUB_PANEL, children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t(noticeKey) }) }),
    ws.questions.map((q, idx) => {
      const draft = ws.answerDrafts[q.id] ?? { selected: [], text: "" };
      return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("fieldset", { style: QUESTION, disabled: busy, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("legend", { style: LABEL4, children: q.question }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: q.impact }),
        q.type !== "text" && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { style: TOGGLE_ROW, role: q.type === "single" ? "radiogroup" : "group", "aria-label": q.question, children: q.options.map((opt) => {
          const selected = draft.selected.includes(opt);
          const recommended = q.recommendation?.option === opt;
          return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
            "button",
            {
              type: "button",
              role: q.type === "single" ? "radio" : void 0,
              style: selected ? primaryButton : button,
              "aria-checked": q.type === "single" ? selected : void 0,
              "aria-pressed": q.type === "multiple" ? selected : void 0,
              onClick: () => draftWorkspaceHost.editWorkspace({ type: "toggleOption", questionId: q.id, option: opt }),
              children: [
                opt,
                recommended ? ` \xB7 ${t("ai.draft.recommended")}` : ""
              ]
            },
            opt
          );
        }) }),
        q.type !== "text" && q.recommendation && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { style: muted, children: [
          t("ai.draft.recommended"),
          ": ",
          q.recommendation.option,
          " \u2014 ",
          q.recommendation.reason
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
          "textarea",
          {
            ref: idx === 0 ? firstRef : void 0,
            "aria-label": q.question,
            placeholder: t("ai.draft.answer"),
            value: draft.text,
            rows: 2,
            style: textArea,
            onChange: (ev) => draftWorkspaceHost.editWorkspace({ type: "answerText", questionId: q.id, text: ev.currentTarget.value })
          }
        )
      ] }, q.id);
    })
  ] });
}
function CheckpointScreen({
  t,
  ws,
  busy,
  canDirect,
  onDirect,
  onContinue,
  onViewOldDraft,
  primaryRef
}) {
  const staged = ws.checkpoint?.stagedQuestions ?? [];
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: BRIEF_STACK, children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { style: PROMPT_TEXT, children: t("ai.draft.checkpointMessage").replace("{round}", String(ws.checkpoint?.afterRound ?? ws.roundCount)) }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.checkpointHint") }),
    staged.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: SUB_PANEL, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: LABEL4, children: t("ai.draft.checkpointOpenQuestions") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("ul", { style: LIST2, children: staged.map((q, i) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("li", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("strong", { children: q.question }),
        q.impact ? ` \u2014 ${q.impact}` : ""
      ] }, `${i}-${q.question}`)) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: actions, children: [
      ws.result && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy, onClick: onViewOldDraft, children: t("ai.draft.viewOldDraft") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy || !canDirect, onClick: onDirect, children: t("ai.draft.generateNow") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { ref: primaryRef, type: "button", style: primaryButton, disabled: busy, onClick: onContinue, children: t("ai.draft.continueClarify") })
    ] })
  ] });
}
function StoppedScreen({
  t,
  ws,
  busy,
  canDirect,
  onDirect,
  onOpenCorrection,
  onViewOldDraft,
  primaryRef
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: BRIEF_STACK, children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { style: PROMPT_TEXT, children: ws.stopped?.reason || t("ai.draft.stoppedHint") }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: actions, children: [
      ws.result && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy, onClick: onViewOldDraft, children: t("ai.draft.viewOldDraft") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy || projectCorrectionTargets(ws).length === 0, onClick: onOpenCorrection, children: t("ai.draft.correctBrief") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { ref: primaryRef, type: "button", style: primaryButton, disabled: busy || !canDirect, onClick: onDirect, children: t("ai.draft.generateNow") })
    ] })
  ] });
}
function ResultScreen({
  t,
  ws,
  wide,
  busy,
  hasUndoConfirm,
  compareOpen,
  setCompareOpen,
  compareSide,
  setCompareSide,
  moreOpen,
  setMoreOpen,
  canCheck,
  canRefine,
  canRevise,
  canRegenerate,
  onExitOldDraft,
  onAdoptOldDraft,
  onGenerateFromNew,
  onRunCheck,
  onRunRefine,
  onOpenReport,
  onRegenerate,
  onAbandon,
  onRevise,
  onRequestUndo,
  onConfirmUndo,
  onCancelUndo,
  editorRef
}) {
  const editorId = React7.useId();
  const feedbackId = React7.useId();
  const diff = projectOldDraftDiff(ws);
  const displayBody = ws.viewingOldDraft && ws.result ? ws.result.modelBody : ws.body;
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: EDITOR_COL, children: [
    ws.viewingOldDraft && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { role: "status", style: WARN_BOX, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("strong", { style: LABEL4, children: t("ai.draft.oldDraftBanner") }),
      (diff.oldGoal || diff.currentGoal || diff.oldDeliverable || diff.currentDeliverable) && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
        diff.oldGoal && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { style: muted, children: [
          t("ai.draft.oldDraftGoal"),
          ": ",
          diff.oldGoal,
          diff.oldDeliverable ? ` \xB7 ${diff.oldDeliverable}` : ""
        ] }),
        diff.currentGoal && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { style: muted, children: [
          t("ai.draft.currentGoal"),
          ": ",
          diff.currentGoal,
          diff.currentDeliverable ? ` \xB7 ${diff.currentDeliverable}` : ""
        ] })
      ] }),
      diff.conflicts.hardConflicts.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.error.hardConflict") }),
      diff.reauthRequired && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.error.reauthRequired") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: TOGGLE_ROW, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy, onClick: onExitOldDraft, children: t("ai.draft.exitOldDraft") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy || !canRegenerate, onClick: onGenerateFromNew, children: t("ai.draft.generateFromNewBrief") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: primaryButton, disabled: busy || !diff.canAdopt, onClick: onAdoptOldDraft, children: t("ai.draft.adoptOldDraft") })
      ] })
    ] }),
    !ws.viewingOldDraft && diff.diverged && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { role: "status", style: SUB_PANEL, children: /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: HEADER_TITLE, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.status.diverged") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy || !canRegenerate, onClick: onGenerateFromNew, children: t("ai.draft.generateFromNewBrief") })
    ] }) }),
    !ws.viewingOldDraft && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: RECEIVER_ROW, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("label", { htmlFor: editorId, style: LABEL4, children: t("ai.draft.result") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: TOGGLE_ROW, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy || !canCheck, onClick: onRunCheck, children: t("ai.check") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy || !canRefine, onClick: onRunRefine, children: t("ai.refine") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("button", { type: "button", style: button, disabled: busy, "aria-expanded": moreOpen, onClick: () => setMoreOpen(!moreOpen), children: [
          t("ai.draft.moreActions"),
          " \u25BE"
        ] })
      ] })
    ] }),
    !ws.viewingOldDraft && moreOpen && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: TOGGLE_ROW, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy || !canRegenerate, onClick: onRegenerate, children: t("ai.draft.regenerate") }),
      ws.checked && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy, onClick: onOpenReport, children: t("ai.draft.viewReport") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy, onClick: onAbandon, children: t("ai.draft.abandon") })
    ] }),
    ws.viewingOldDraft && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("label", { htmlFor: editorId, style: LABEL4, children: t("ai.draft.result") }),
    hasUndoConfirm && ws.undo && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { role: "region", "aria-label": t("ai.draft.undoConfirmTitle"), style: WARN_BOX, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("strong", { style: LABEL4, children: t("ai.draft.undoConfirmTitle") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.undoConfirmMessage") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: actions, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, onClick: onCancelUndo, children: t("manager.confirm.cancel") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: primaryButton, onClick: onConfirmUndo, children: t("ai.draft.undoConfirmOk") })
      ] })
    ] }),
    !ws.viewingOldDraft && ws.undo && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: TOGGLE_ROW, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy, "aria-expanded": compareOpen, onClick: () => setCompareOpen(!compareOpen), children: t("ai.draft.compareToggle") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy, onClick: onRequestUndo, children: t("ai.draft.undoRevision") })
    ] }),
    !ws.viewingOldDraft && ws.undo && compareOpen && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { style: SUB_PANEL, children: wide ? /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: COMPARE_GRID2, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.compareBefore") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("pre", { style: PREVIEW_BOX, children: ws.undo.previousBody })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.compareAfter") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("pre", { style: PREVIEW_BOX, children: ws.body })
      ] })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: FIELD3, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: TOGGLE_ROW, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: compareSide === "before" ? primaryButton : button, "aria-pressed": compareSide === "before", onClick: () => setCompareSide("before"), children: t("ai.draft.compareBefore") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: compareSide === "after" ? primaryButton : button, "aria-pressed": compareSide === "after", onClick: () => setCompareSide("after"), children: t("ai.draft.compareAfter") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("pre", { style: PREVIEW_BOX, children: compareSide === "before" ? ws.undo.previousBody : ws.body })
    ] }) }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
      "textarea",
      {
        id: editorId,
        ref: editorRef,
        value: displayBody,
        readOnly: busy || ws.viewingOldDraft,
        style: RESULT_EDITOR,
        onChange: (ev) => draftWorkspaceHost.editWorkspace({ type: "body", value: ev.currentTarget.value })
      }
    ),
    !ws.viewingOldDraft && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: TOGGLE_ROW, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "textarea",
        {
          id: feedbackId,
          "aria-label": t("ai.draft.feedbackPlaceholder"),
          placeholder: t("ai.draft.feedbackPlaceholder"),
          value: ws.feedback,
          maxLength: DRAFT_FEEDBACK_MAX_LENGTH,
          rows: 2,
          readOnly: busy,
          style: { ...textArea, flex: "1 1 240px" },
          onChange: (ev) => draftWorkspaceHost.editWorkspace({ type: "feedback", value: ev.currentTarget.value })
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, disabled: busy || !canRevise, onClick: onRevise, children: t("ai.draft.reviseAction") })
    ] })
  ] });
}
function ReceiverPicker({
  t,
  provider,
  model,
  onClose
}) {
  const [list, setList] = React7.useState(null);
  const [error, setError] = React7.useState(null);
  const [saving, setSaving] = React7.useState(false);
  React7.useEffect(() => {
    let alive = true;
    api.listAiProviders().then(
      (items) => {
        if (alive) setList(items);
      },
      (err) => {
        if (!alive) return;
        setList([]);
        setError(reasonOf(err));
      }
    );
    return () => {
      alive = false;
    };
  }, []);
  const known = list ?? [];
  const providers = providerOptions(known, provider, t("settings.ai.auto"));
  const models = modelOptions(known, provider, model, t("settings.ai.auto"));
  const applyPatches = async (patches) => {
    setSaving(true);
    setError(null);
    try {
      for (const patch of patches) await updateSettings(patch);
    } catch (err) {
      setError(reasonOf(err));
    } finally {
      setSaving(false);
    }
  };
  const changeProvider = (next) => {
    const owned = known.find((item) => item.provider === next)?.models.some((m) => m.id === model) === true;
    const nextModel = owned ? model : "";
    const patches = nextModel === model ? [{ aiProvider: next }] : [{ aiModel: nextModel }, { aiProvider: next }];
    void applyPatches(patches);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: SUB_PANEL, children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: HEADER_TITLE, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("strong", { style: LABEL4, children: t("ai.draft.receiverSelect") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", style: button, onClick: onClose, children: t("ai.close") })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { style: TOGGLE_ROW, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "select",
        {
          "aria-label": t("settings.ai.provider"),
          style: select,
          value: provider,
          disabled: saving,
          onChange: (ev) => changeProvider(ev.currentTarget.value),
          children: providers.map((opt) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("option", { value: opt.value, children: opt.label }, opt.value))
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "select",
        {
          "aria-label": t("settings.ai.model"),
          style: select,
          value: model,
          disabled: saving || provider === "",
          onChange: (ev) => void applyPatches([{ aiModel: ev.currentTarget.value }]),
          children: models.map((opt) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("option", { value: opt.value, children: opt.label }, opt.value))
        }
      )
    ] }),
    list === null && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("settings.ai.loading") }),
    error && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { role: "alert", style: muted, children: error }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { style: muted, children: t("ai.draft.receiverSettingsHint") })
  ] });
}
function SourceList({ t, sources }) {
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("details", { style: DETAILS, children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("summary", { children: [
      t("ai.draft.sources"),
      " \xB7 ",
      t("ai.draft.sourceLead")
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("ul", { style: LIST2, children: sources.map(({ url, title, snippet }) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("li", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("a", { href: url, target: "_blank", rel: "noopener noreferrer", style: { color: TOKEN.accent }, children: title || url }),
      snippet && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { style: muted, children: snippet })
    ] }, url)) })
  ] });
}
var SURFACE = {
  ...overlayBase,
  display: "flex",
  flexDirection: "column",
  width: "min(920px, calc(100vw - 32px))",
  height: "min(680px, calc(100dvh - 32px))",
  maxWidth: "calc(100vw - 24px)",
  maxHeight: "calc(100dvh - 24px)",
  overflow: "hidden",
  fontSize: 12
};
var HEADER4 = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  flexWrap: "wrap",
  padding: "10px 14px",
  borderBottom: `1px solid ${TOKEN.border}`,
  flex: "0 0 auto"
};
var HEADER_TITLE = { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" };
var HEADER_ACTIONS = { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" };
var BODY = {
  flex: "1 1 auto",
  minHeight: 0,
  overflowY: "auto",
  padding: 14,
  display: "flex",
  flexDirection: "column",
  gap: 10
};
var FOOTER = {
  display: "flex",
  flexDirection: "column",
  gap: 8,
  padding: "10px 14px",
  borderTop: `1px solid ${TOKEN.border}`,
  flex: "0 0 auto"
};
var CENTER_BLOCK = {
  display: "flex",
  flexDirection: "column",
  gap: 10,
  width: "min(680px, 100%)",
  margin: "0 auto",
  flexShrink: 0
};
var PROMPT_TEXT = { fontSize: 15, fontWeight: 600, color: TOKEN.fg, margin: 0 };
var IDEA_EDITOR = { ...textArea, minHeight: "clamp(120px, 26dvh, 220px)", fontSize: 13, padding: 10 };
var TOGGLE_ROW = { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" };
var CHIPS = { display: "flex", gap: 6, flexWrap: "wrap" };
var CHIP2 = { ...button, borderRadius: 999, padding: "2px 10px" };
var SUB_PANEL = {
  display: "flex",
  flexDirection: "column",
  gap: 8,
  padding: 10,
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 8,
  background: TOKEN.hover,
  flexShrink: 0
};
var EXAMPLE = { display: "flex", flexDirection: "column", gap: 4, paddingInlineStart: 8, borderInlineStart: `2px solid ${TOKEN.border}` };
var FIELD3 = { display: "flex", flexDirection: "column", gap: 4, flexShrink: 0 };
var LABEL4 = { fontWeight: 600, color: TOKEN.fg };
var QUESTION = { margin: 0, padding: "6px 0", border: 0, display: "flex", flexDirection: "column", gap: 6 };
var STATUS_BAR = { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" };
var STATUS_BADGE = {
  alignSelf: "flex-start",
  padding: "2px 8px",
  borderRadius: 999,
  border: `1px solid ${TONE.warn}`,
  color: TONE.warn,
  fontSize: 11,
  fontWeight: 600
};
var STATUS_TAG = {
  padding: "1px 6px",
  borderRadius: 4,
  border: `1px solid ${TOKEN.border}`,
  color: TOKEN.muted,
  fontSize: 11
};
var ERROR_BOX = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  flexWrap: "wrap",
  padding: "8px 10px",
  borderRadius: 8,
  border: `1px solid ${TONE.warn}`,
  color: TOKEN.fg
};
var WARN_BOX = { ...SUB_PANEL, borderColor: TONE.warn };
var COMPARE_GRID2 = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 8 };
var PREVIEW_BOX = {
  margin: 0,
  padding: 8,
  maxHeight: 160,
  overflow: "auto",
  whiteSpace: "pre-wrap",
  overflowWrap: "anywhere",
  borderRadius: 6,
  border: `1px solid ${TOKEN.border}`,
  background: TOKEN.bg,
  color: TOKEN.fg,
  fontFamily: "inherit",
  fontSize: 12,
  lineHeight: 1.5,
  flexShrink: 0,
  userSelect: "text",
  cursor: "text"
};
var DETAILS = { color: TOKEN.muted, overflowWrap: "anywhere" };
var LIST2 = { margin: "4px 0 0", paddingInlineStart: 18, display: "grid", gap: 2 };
var RESULT_GRID = {
  display: "grid",
  gridTemplateColumns: "minmax(200px, 1fr) minmax(0, 2fr)",
  gap: 12,
  flex: "1 1 auto",
  minHeight: 0
};
var RESULT_STACK = { display: "flex", flexDirection: "column", gap: 10, flex: "1 1 auto", minHeight: 0 };
var BRIEF_ASIDE = {
  overflowY: "auto",
  minHeight: 0,
  paddingInlineEnd: 8,
  borderInlineEnd: `1px solid ${TOKEN.border}`
};
var BRIEF_STACK = { display: "flex", flexDirection: "column", gap: 8 };
var EDITOR_COL = { display: "flex", flexDirection: "column", gap: 6, minHeight: 0, flex: "1 1 auto" };
var RESULT_EDITOR = {
  ...textArea,
  flex: "1 1 auto",
  minHeight: "clamp(200px, 42dvh, 460px)",
  fontSize: 13,
  padding: 10,
  resize: "vertical"
};
var RECEIVER_ROW = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" };
var RECEIVER_INFO = { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" };
var RECEIVER_VALUE = { fontWeight: 600, fontSize: 11 };
var RECEIVER_ACTIONS = { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" };
var FOOTER_ACTIONS = { ...actions, justifyContent: "flex-end" };
var CHAT_LIST = { display: "flex", flexDirection: "column", gap: 8, maxHeight: 260, overflowY: "auto", flexShrink: 0 };
var CHAT_ITEM = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
  padding: 6,
  border: `1px solid ${TOKEN.border}`,
  borderRadius: 6,
  background: TOKEN.bg,
  flexShrink: 0
};
var CHAT_ITEM_HEADER = { ...HEADER_TITLE, cursor: "pointer" };
var CHAT_PREVIEW_TEXT = {
  margin: 0,
  padding: "4px 8px",
  flexShrink: 0,
  minHeight: 24,
  maxHeight: 160,
  overflowY: "auto",
  whiteSpace: "pre-wrap",
  overflowWrap: "anywhere",
  borderInlineStart: `2px solid ${TOKEN.border}`,
  background: TOKEN.hover,
  borderRadius: 4,
  color: TOKEN.fg,
  fontFamily: "inherit",
  fontSize: 12,
  lineHeight: 1.5,
  userSelect: "text",
  cursor: "text"
};
var DISABLED_PRIMARY_BUTTON = { ...primaryButton, opacity: 0.45, cursor: "not-allowed" };
var CHAT_SECTION_DIVIDER = {
  ...FIELD3,
  paddingTop: 8,
  borderTop: `1px solid ${TOKEN.border}`
};
var CHAT_NOTICE_ROW = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  flexWrap: "wrap",
  padding: "6px 8px",
  borderInlineStart: `2px solid ${TOKEN.border}`,
  flexShrink: 0
};

// src/client/components/PromptManagerModal.tsx
var React13 = __toESM(require("react"), 1);

// src/tags.ts
function normalizeTagName(name) {
  return name.trim();
}
function normalizeTags(tags) {
  if (!tags) return [];
  const out = [];
  for (const raw of tags) {
    const name = normalizeTagName(raw);
    if (name && !out.includes(name)) out.push(name);
  }
  return out;
}
var TAG_SEPARATORS = /[,，]/;
function parseTagList(text) {
  return normalizeTags(text.split(TAG_SEPARATORS));
}

// src/template-variables.ts
function readTemplateVariables(input) {
  if (!Array.isArray(input)) return void 0;
  const variables = [];
  const names = /* @__PURE__ */ new Set();
  for (const entry of input) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) return void 0;
    const { name, description, defaultValue } = entry;
    if (typeof name !== "string" || !name.trim() || names.has(name.trim())) return void 0;
    if (description !== void 0 && typeof description !== "string") return void 0;
    if (defaultValue !== void 0 && typeof defaultValue !== "string") return void 0;
    names.add(name.trim());
    if (description?.trim() || defaultValue?.trim()) {
      variables.push({
        name: name.trim(),
        ...description?.trim() ? { description: description.trim() } : {},
        ...defaultValue?.trim() ? { defaultValue } : {}
      });
    }
  }
  return variables;
}

// src/client/utils/prompt-edit.ts
function promptFormInput(fields, sourceBody = "") {
  const names = /* @__PURE__ */ new Set([...parseVariables(fields.body), ...parseVariables(sourceBody)]);
  return {
    title: clampTitle(fields.title.trim() || firstNonEmptyLine(fields.body)),
    body: fields.body,
    tags: parseTagList(fields.tagsText),
    summary: fields.summary.trim(),
    variables: readTemplateVariables(fields.variables.filter(({ name }) => names.has(name))) ?? []
  };
}
function changedPromptFields(prompt, fields) {
  const input = promptFormInput(fields, prompt.sourceBody);
  const patch = {};
  if (fields.title !== prompt.title && input.title !== prompt.title) patch.title = input.title;
  if (fields.body !== prompt.body) patch.body = input.body;
  if (fields.tagsText !== prompt.tags.join(", ") && JSON.stringify(input.tags) !== JSON.stringify(prompt.tags)) patch.tags = input.tags;
  if (fields.summary !== (prompt.summary ?? "") && input.summary !== (prompt.summary ?? "")) patch.summary = input.summary;
  const storedVariables = JSON.stringify(prompt.variables ?? []);
  if ((patch.body !== void 0 || JSON.stringify(fields.variables) !== storedVariables) && JSON.stringify(input.variables) !== storedVariables) patch.variables = input.variables;
  return patch;
}

// src/client/components/ImportExportModal.tsx
var React8 = __toESM(require("react"), 1);

// src/client/utils/transfer.ts
var MAX_BACKUP_BYTES = MAX_REQUEST_BODY_BYTES;
function checkSize(byteLength) {
  if (byteLength <= MAX_BACKUP_BYTES) return void 0;
  return {
    ok: false,
    errorKey: "transfer.tooLarge",
    detail: `${byteLength}/${MAX_BACKUP_BYTES}`
  };
}
async function readBackupFile(file) {
  return checkSize(file.size) ?? parseBackupFile(await file.text(), file.size);
}
function parseBackupFile(text, byteLength) {
  const oversized = checkSize(byteLength);
  if (oversized) return oversized;
  let backup;
  try {
    backup = JSON.parse(text);
  } catch (err) {
    return { ok: false, errorKey: "transfer.badJson", detail: reasonOf(err) };
  }
  const bytes = new TextEncoder().encode(JSON.stringify(backup)).byteLength + IMPORT_REQUEST_OVERHEAD;
  return checkSize(bytes) ?? { ok: true, backup };
}
async function confirmBackupImport(backup) {
  const result = await api.importBackup(backup, true);
  if (result.applied !== true) return { applied: false, detail: `applied=${String(result.applied)}` };
  const ids = result.overwrittenIds;
  if (!Array.isArray(ids) || ids.length !== result.stats?.overwritten || new Set(ids).size !== ids.length || !ids.every((id) => typeof id === "string" && id !== "")) {
    console.warn("[prompt-enhancer] \u5BFC\u5165\u6210\u529F\uFF0C\u4F46\u7F3A\u5C11\u6709\u6548\u7684\u8986\u76D6\u56DE\u6267\uFF0C\u672A\u6E05\u7406\u65E7\u5143\u6570\u636E");
  } else if (ids.length > 0) {
    const overwritten = new Set(ids);
    const preserved = result.preservedSkillIds;
    const valid = Array.isArray(preserved) && preserved.every((id) => overwritten.has(id));
    const keep = valid ? new Set(preserved) : overwritten;
    const keys = ids.flatMap((id) => perPromptMetaKeys(id, keep.has(id)));
    void clearPromptMeta(keys).catch((error) => {
      console.warn("[prompt-enhancer] \u5BFC\u5165\u6210\u529F\uFF0C\u4F46\u65E7\u5143\u6570\u636E\u6E05\u7406\u672A\u5B8C\u6210", error);
    });
  }
  notifyDataChanged();
  return { applied: true, stats: result.stats };
}

// src/client/utils/workspace-dir.ts
var capability = null;
function setDirectoryCapability(cap) {
  capability = cap ?? null;
}
function isDirectoryPickerAvailable() {
  return !!capability && typeof capability.pickDirectory === "function";
}
async function pickExportDirectory() {
  if (!capability || typeof capability.pickDirectory !== "function") {
    throw new Error("\u5BBF\u4E3B\u672A\u63D0\u4F9B\u76EE\u5F55\u9009\u62E9\u80FD\u529B\uFF08ui-workspace \u5BA2\u6237\u7AEF\u7F3A\u5931\uFF09\uFF0C\u65E0\u6CD5\u9009\u62E9\u5BFC\u51FA\u76EE\u5F55");
  }
  return capability.pickDirectory();
}

// src/client/components/ImportExportModal.tsx
var import_jsx_runtime12 = require("react/jsx-runtime");
function ImportExportModal({ t }) {
  const [busy, setBusy] = React8.useState("idle");
  const [exported, setExported] = React8.useState(null);
  const [exportFailed, setExportFailed] = React8.useState(null);
  const [preview, setPreview] = React8.useState(null);
  const [applied, setApplied] = React8.useState(null);
  const [overflow, setOverflow] = React8.useState(null);
  const [failure, setFailure] = React8.useState(null);
  const fileRef = React8.useRef(null);
  const aliveRef = React8.useRef(true);
  React8.useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);
  const pickerAvailable = isDirectoryPickerAvailable();
  const idle = busy === "idle";
  const runExport = () => {
    if (!idle || !pickerAvailable) return;
    setExported(null);
    setExportFailed(null);
    setFailure(null);
    setBusy("exporting");
    void (async () => {
      try {
        const dir = await pickExportDirectory();
        if (dir === null) return;
        const result = await api.exportBackup(dir);
        if (!aliveRef.current) return;
        setExported(result);
      } catch (err) {
        console.warn("[prompt-enhancer] \u5BFC\u51FA\u5907\u4EFD\u5931\u8D25", err);
        if (aliveRef.current) setExportFailed(reasonOf(err));
      } finally {
        if (aliveRef.current) setBusy("idle");
      }
    })();
  };
  const onPickFile = (ev) => {
    const file = ev.target.files?.[0] ?? null;
    ev.target.value = "";
    if (file === null || !idle) return;
    setPreview(null);
    setApplied(null);
    setOverflow(null);
    setFailure(null);
    setExportFailed(null);
    setBusy("reading");
    void (async () => {
      try {
        let parsed;
        try {
          parsed = await readBackupFile(file);
        } catch (err) {
          console.warn("[prompt-enhancer] \u8BFB\u53D6\u6240\u9009\u5907\u4EFD\u6587\u4EF6\u5931\u8D25", err);
          if (aliveRef.current) setFailure({ key: "manager.transfer.readFailed", detail: reasonOf(err) });
          return;
        }
        if (!parsed.ok) {
          if (aliveRef.current) setFailure({ key: parsed.errorKey, detail: parsed.detail });
          return;
        }
        try {
          const result = await api.importBackup(parsed.backup, false);
          if (!aliveRef.current) return;
          if (result.stats === void 0) {
            setFailure({ key: "manager.transfer.noStats", detail: "keys=" + Object.keys(result).sort().join(",") });
            return;
          }
          setPreview({ backup: parsed.backup, stats: result.stats });
        } catch (err) {
          console.warn("[prompt-enhancer] \u5BFC\u5165\u9884\u89C8\u88AB\u5BBF\u4E3B\u62D2\u7EDD", err);
          if (aliveRef.current) setFailure({ key: "manager.transfer.importFailed", detail: reasonOf(err) });
        }
      } finally {
        if (aliveRef.current) setBusy("idle");
      }
    })();
  };
  const cancelImport = () => {
    setPreview(null);
    setFailure(null);
  };
  const confirmImport = () => {
    if (preview === null || !idle) return;
    const { backup, stats } = preview;
    setFailure(null);
    setBusy("applying");
    void (async () => {
      try {
        const result = await confirmBackupImport(backup);
        if (!aliveRef.current) return;
        if (!result.applied) {
          setFailure({ key: "manager.transfer.importFailed", detail: result.detail });
          return;
        }
        const done = result.stats ?? stats;
        setPreview(null);
        setApplied(done);
        try {
          const list = await api.listPrompts();
          if (!aliveRef.current) return;
          const settings = getSettingsSnapshot();
          if (!isSettingsReady()) {
            throw new Error("\u8BBE\u7F6E\u5C1A\u672A\u5C31\u7EEA\uFF0C\u65E0\u6CD5\u786E\u8BA4\u5B58\u50A8\u4E0A\u9650");
          }
          if (list.length > settings.maxPromptCount) {
            setOverflow({ imported: done.total, total: list.length, max: settings.maxPromptCount });
          }
        } catch (err) {
          console.warn("[prompt-enhancer] \u5BFC\u5165\u6210\u529F\uFF0C\u4F46\u8BFB\u53D6\u5F53\u524D\u6761\u6570 / \u4E0A\u9650\u5931\u8D25", err);
          if (aliveRef.current) setFailure({ key: "manager.transfer.countsFailed", detail: reasonOf(err) });
        }
      } catch (err) {
        console.warn("[prompt-enhancer] \u5BFC\u5165\u843D\u5E93\u5931\u8D25", err);
        if (aliveRef.current) setFailure({ key: "manager.transfer.importFailed", detail: reasonOf(err) });
      } finally {
        if (aliveRef.current) setBusy("idle");
      }
    })();
  };
  return /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(import_jsx_runtime12.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("div", { style: toolbar, children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
      "button",
      {
        type: "button",
        style: { ...primaryButton, opacity: pickerAvailable && idle ? 1 : 0.6 },
        "aria-busy": busy === "exporting",
        disabled: !pickerAvailable || !idle,
        onClick: runExport,
        children: busy === "exporting" ? t("manager.transfer.exporting") : t("manager.transfer.export")
      }
    ) }),
    !pickerAvailable && /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { style: muted, children: t("manager.transfer.exportUnavailable") }),
    exported !== null && /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { role: "status", "aria-live": "polite", style: muted, children: [
      t("manager.transfer.exported"),
      " ",
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { style: errorDetail, title: exported.path, children: exported.path }),
      " \xB7 ",
      t("manager.transfer.prompts"),
      " ",
      exported.prompts,
      " \xB7 ",
      t("manager.transfer.tags"),
      " ",
      exported.tags
    ] }),
    exportFailed !== null && /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { role: "alert", style: errorText, children: [
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { children: t("manager.transfer.exportFailed") }),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { style: errorDetail, title: exportFailed, children: exportFailed })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { style: toolbar, children: [
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("button", { type: "button", style: button, disabled: !idle, onClick: () => fileRef.current?.click(), children: t("manager.transfer.import") }),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
        "input",
        {
          ref: fileRef,
          type: "file",
          accept: ".json,application/json",
          hidden: true,
          "aria-label": t("manager.transfer.import"),
          onChange: onPickFile
        }
      )
    ] }),
    preview !== null && /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(import_jsx_runtime12.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { style: muted, children: [
        t("manager.transfer.previewAdded"),
        " ",
        preview.stats.added,
        " \xB7 ",
        t("manager.transfer.previewOverwritten"),
        " ",
        preview.stats.overwritten,
        " \xB7 ",
        t("manager.transfer.previewTotal"),
        " ",
        preview.stats.total
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { role: "alert", style: errorText, children: t("manager.transfer.overwriteWarning") }),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { style: actions, children: [
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("button", { type: "button", style: button, onClick: cancelImport, children: t("manager.transfer.cancel") }),
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
          "button",
          {
            type: "button",
            style: { ...primaryButton, opacity: idle ? 1 : 0.6 },
            "aria-busy": busy === "applying",
            disabled: !idle,
            onClick: confirmImport,
            children: busy === "applying" ? t("manager.transfer.importing") : t("manager.transfer.confirm")
          }
        )
      ] })
    ] }),
    applied !== null && /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { role: "status", "aria-live": "polite", style: muted, children: [
      t("manager.transfer.imported"),
      " \xB7 ",
      t("manager.transfer.previewAdded"),
      " ",
      applied.added,
      " \xB7 ",
      t("manager.transfer.previewOverwritten"),
      " ",
      applied.overwritten,
      " \xB7 ",
      t("manager.transfer.previewTotal"),
      " ",
      applied.total
    ] }),
    overflow !== null && /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { role: "status", "aria-live": "polite", style: muted, children: [
      t("manager.transfer.overLimitBefore"),
      " ",
      overflow.imported,
      " ",
      t("manager.transfer.overLimitMid"),
      " ",
      overflow.total,
      " ",
      t("manager.transfer.overLimitAfter"),
      " ",
      overflow.max,
      " ",
      t("manager.transfer.overLimitNote")
    ] }),
    failure !== null && /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { role: "alert", style: errorText, children: [
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { children: t(failure.key) }),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { style: errorDetail, title: failure.detail, children: failure.detail })
    ] })
  ] });
}

// src/client/components/RecycleManagePanel.tsx
var React9 = __toESM(require("react"), 1);
var import_jsx_runtime13 = require("react/jsx-runtime");
function deletedAtText(ms) {
  return new Date(ms).toLocaleString();
}
function RecycleManagePanel({ t }) {
  const [notice, setNotice] = React9.useState(null);
  const [failure, setFailure] = React9.useState(null);
  const [busy, setBusy] = React9.useState(null);
  const [reloadSeq, setReloadSeq] = React9.useState(0);
  const aliveRef = React9.useRef(true);
  React9.useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);
  useDataChanged(() => setReloadSeq((n) => n + 1));
  const loadTrash = React9.useCallback(() => api.listTrash(), [reloadSeq]);
  const { items, error: loadError } = useAsyncList(loadTrash, { label: "\u56DE\u6536\u7AD9\u52A0\u8F7D\u5931\u8D25" });
  const begin = () => {
    setNotice(null);
    setFailure(null);
  };
  const restore = (item) => {
    if (busy !== null) return;
    begin();
    setBusy(item.id);
    api.restoreTrash(item.id).then(
      () => {
        if (!aliveRef.current) return;
        setBusy(null);
        setNotice(t("manager.trash.restored"));
        notifyDataChanged();
      },
      (err) => {
        console.warn("[prompt-enhancer] \u6062\u590D\u63D0\u793A\u8BCD\u5931\u8D25", err);
        if (!aliveRef.current) return;
        setBusy(null);
        setFailure({ key: "manager.trash.restoreFailed", detail: reasonOf(err) });
      }
    );
  };
  const purge = (item) => {
    if (busy !== null) return;
    begin();
    setBusy(item.id);
    void (async () => {
      try {
        const approved = await requestConfirm({
          title: "manager.confirm.purgeTitle",
          message: "manager.confirm.purgeMessage",
          detail: [item.title],
          confirmLabel: "manager.confirm.confirm",
          cancelLabel: "manager.confirm.cancel"
        });
        if (!approved) {
          if (aliveRef.current) setBusy(null);
          return;
        }
        await deletePrompts({ ids: [item.id], irreversible: true, remove: () => api.deleteTrash(item.id) });
        if (!aliveRef.current) return;
        setBusy(null);
        setNotice(t("manager.trash.purged"));
        notifyDataChanged();
      } catch (err) {
        console.warn("[prompt-enhancer] \u6C38\u4E45\u5220\u9664\u56DE\u6536\u7AD9\u6761\u76EE\u5931\u8D25", err);
        if (!aliveRef.current) return;
        setBusy(null);
        setFailure({ key: "manager.trash.purgeFailed", detail: reasonOf(err) });
      }
    })();
  };
  const emptyAll = () => {
    if (busy !== null) return;
    begin();
    setBusy("empty");
    void (async () => {
      try {
        const approved = await requestConfirm({
          title: "manager.confirm.emptyTitle",
          message: "manager.confirm.emptyMessage",
          detail: (items ?? []).map((item) => item.title),
          confirmLabel: "manager.confirm.confirm",
          cancelLabel: "manager.confirm.cancel"
        });
        if (!approved) {
          if (aliveRef.current) setBusy(null);
          return;
        }
        await deletePrompts({
          ids: (items ?? []).map((it) => it.id),
          irreversible: true,
          remove: () => api.emptyTrash()
        });
        if (!aliveRef.current) return;
        setBusy(null);
        setNotice(t("manager.trash.emptied"));
        notifyDataChanged();
      } catch (err) {
        console.warn("[prompt-enhancer] \u6E05\u7A7A\u56DE\u6536\u7AD9\u5931\u8D25", err);
        if (!aliveRef.current) return;
        setBusy(null);
        setFailure({ key: "manager.trash.emptyFailed", detail: reasonOf(err) });
      }
    })();
  };
  return /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(import_jsx_runtime13.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("div", { style: { ...toolbar, justifyContent: "flex-end" }, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
      "button",
      {
        type: "button",
        style: primaryButton,
        disabled: busy !== null || items === null || items.length === 0,
        onClick: emptyAll,
        children: t("manager.trash.emptyAll")
      }
    ) }),
    notice !== null && /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { role: "status", "aria-live": "polite", style: muted, children: notice }),
    failure !== null && /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("span", { role: "alert", style: errorText, children: [
      /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { children: t(failure.key) }),
      /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { style: errorDetail, title: failure.detail, children: failure.detail })
    ] }),
    loadError !== null && /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("span", { role: "alert", style: errorText, children: [
      /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { children: t("manager.trash.loadFailed") }),
      /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { style: errorDetail, title: loadError, children: loadError })
    ] }),
    loadError === null && items === null && /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { style: muted, children: t("list.loading") }),
    loadError === null && items !== null && items.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { style: muted, children: t("manager.trash.empty") }),
    loadError === null && items !== null && items.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("div", { role: "list", children: items.map((item) => /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { role: "listitem", "aria-label": item.title, style: listRow, children: [
      /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("span", { style: rowText, children: [
        /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { style: rowTitle, children: item.title }),
        /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { style: rowMeta, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("span", { style: tagChip, children: [
          t("manager.trash.usage"),
          " ",
          item.usageCount
        ] }) }),
        /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("span", { style: muted, children: [
          t("manager.trash.deletedAt"),
          " ",
          deletedAtText(item.deletedAt)
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("span", { style: actions, children: [
        /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("button", { type: "button", style: button, disabled: busy !== null, onClick: () => restore(item), children: t("manager.trash.restore") }),
        /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("button", { type: "button", style: button, disabled: busy !== null, onClick: () => purge(item), children: t("manager.trash.purge") })
      ] })
    ] }, item.id)) })
  ] });
}

// src/client/components/SkillBadge.tsx
var React10 = __toESM(require("react"), 1);

// src/skill-badge.ts
function isSkillStale(prompt) {
  return Boolean(prompt.skillName) && (prompt.skillExportedAt === 0 || prompt.updatedAt > prompt.skillExportedAt);
}
function skillBadgeState(prompt) {
  if (!prompt.skillName) return "none";
  return isSkillStale(prompt) ? "stale" : "exported";
}
function skillBadgeVisual(state2) {
  return state2 === "stale" ? { tone: "warn", labelKey: "manager.skill.badgeStale", action: true, showName: false } : { tone: "success", labelKey: "manager.skill.badgeExported", action: false, showName: true };
}
async function reExportSkill(promptId, send, descriptor) {
  const request2 = descriptor ? { promptId, descriptor } : { promptId };
  let receipt;
  try {
    receipt = await send(request2);
  } catch (err) {
    return {
      ok: false,
      errorKey: "manager.skill.exportFailed",
      detail: reasonOf(err)
    };
  }
  if (!receipt.path) {
    return { ok: false, errorKey: "manager.skill.pathMissing", detail: `keys=${Object.keys(receipt).sort().join(",")}` };
  }
  return { ok: true, receipt };
}

// src/client/components/SkillBadge.tsx
var import_jsx_runtime14 = require("react/jsx-runtime");
function chipStyle(tone, emphasize) {
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    padding: "0 6px",
    fontSize: 10,
    fontWeight: emphasize ? 600 : 400,
    color: tone,
    border: "1px solid " + (emphasize ? tone : TOKEN.border),
    borderRadius: 999
  };
}
var WRAP3 = { display: "inline-flex", flexDirection: "column", gap: 2, minWidth: 0 };
function SkillBadge({ t, prompt, onReExported }) {
  const [busy, setBusy] = React10.useState(false);
  const [failure, setFailure] = React10.useState(null);
  const [notice, setNotice] = React10.useState(null);
  const aliveRef = React10.useRef(true);
  React10.useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);
  const state2 = skillBadgeState(prompt);
  if (state2 === "none") return null;
  const visual = skillBadgeVisual(state2);
  const reExport = () => {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    setNotice(null);
    void (async () => {
      const descriptor = await loadStoredDescriptor(prompt.id, api.getMeta);
      const outcome = await reExportSkill(prompt.id, api.exportPromptAsSkill, descriptor);
      if (!outcome.ok) console.warn("[prompt-enhancer] \u91CD\u65B0\u5BFC\u51FA\u6280\u80FD\u5931\u8D25", outcome.detail);
      if (outcome.ok) notifyDataChanged();
      if (!aliveRef.current) return;
      setBusy(false);
      if (outcome.ok) {
        setNotice(t("manager.skill.reExported"));
        onReExported?.(outcome.receipt);
      } else {
        setFailure({ key: outcome.errorKey, detail: outcome.detail });
      }
    })();
  };
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("span", { style: WRAP3, children: [
    /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("span", { style: chipStyle(TONE[visual.tone], visual.action), children: [
      t(visual.labelKey),
      visual.showName && " " + (prompt.skillName ?? ""),
      visual.action && /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("button", { type: "button", style: primaryButton, "aria-busy": busy, disabled: busy, onClick: reExport, children: busy ? t("manager.skill.reExporting") : t("manager.skill.reExport") })
    ] }),
    notice !== null && /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { role: "status", "aria-live": "polite", style: muted, children: notice }),
    failure !== null && /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)("span", { role: "alert", style: errorText, children: [
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { children: t(failure.key) }),
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("span", { style: errorDetail, title: failure.detail, children: failure.detail })
    ] })
  ] });
}

// src/client/components/SkillExportModal.tsx
var React11 = __toESM(require("react"), 1);
var import_jsx_runtime15 = require("react/jsx-runtime");
function SkillExportModal({ t, onBack, initialPromptId }) {
  const [selected, setSelected] = React11.useState(initialPromptId ? [initialPromptId] : []);
  const [reviewing, setReviewing] = React11.useState(false);
  const [tag, setTag] = React11.useState("");
  const [descriptors, setDescriptors] = React11.useState({});
  const [busy, setBusy] = React11.useState("idle");
  const [outcomes, setOutcomes] = React11.useState(null);
  const [fatal, setFatal] = React11.useState(null);
  const aliveRef = React11.useRef(true);
  const runRef = React11.useRef(null);
  React11.useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      runRef.current?.cancel();
    };
  }, []);
  const [reloadSeq, setReloadSeq] = React11.useState(0);
  useDataChanged(() => setReloadSeq((n) => n + 1));
  const loadPrompts = React11.useCallback(() => api.listPrompts(), [reloadSeq]);
  const { items: prompts, error: loadError, setItems: setPrompts } = useAsyncList(loadPrompts, { label: "\u6280\u80FD\u5BFC\u51FA\uFF1A\u63D0\u793A\u8BCD\u52A0\u8F7D\u5931\u8D25", clearErrorOnStart: true });
  const list = prompts ?? [];
  const visible = React11.useMemo(() => filterByTag(list, tag), [list, tag]);
  const tags = React11.useMemo(() => collectTags(list), [list]);
  const chosen = React11.useMemo(() => pickSelected(list, selected), [list, selected]);
  const summary = outcomes === null ? null : summarizeExport(outcomes);
  const idle = busy === "idle";
  const allVisibleSelected = isAllSelected(visible, selected);
  const shown = reviewing ? chosen : visible;
  const describeChosen = () => {
    if (!idle || chosen.length === 0) return;
    const run = createSkillRun();
    runRef.current = run;
    setBusy("describing");
    setOutcomes(null);
    setFatal(null);
    void (async () => {
      try {
        await describeEach(
          chosen,
          (prompt) => api.aiSkillDescriptor({
            body: prompt.body,
            title: prompt.title,
            summary: prompt.summary,
            tags: prompt.tags
          }),
          {
            run,
            onEach: (id, outcome) => {
              if (aliveRef.current) setDescriptors((prev) => ({ ...prev, [id]: outcome }));
            }
          }
        );
      } catch (err) {
        console.warn("[prompt-enhancer] \u6280\u80FD\u8865\u5168\u7F16\u6392\u5F02\u5E38", err);
        if (aliveRef.current) setFatal(reasonOf(err));
      } finally {
        runRef.current = null;
        if (aliveRef.current) setBusy("idle");
      }
    })();
  };
  const runExport = () => {
    if (!idle || chosen.length === 0) return;
    const run = createSkillRun();
    runRef.current = run;
    setBusy("exporting");
    setOutcomes(null);
    setFatal(null);
    void (async () => {
      try {
        const results = await exportEach({
          prompts: chosen,
          descriptors,
          run,
          send: (prompt, request2) => api.exportPromptAsSkill({
            promptId: prompt.id,
            name: request2.name,
            descriptor: request2.descriptor,
            conflictToken: request2.conflictToken
          }),
          // 同名冲突确认：共享确认弹窗（promise 驱动；渲染点在 PromptSurfaceHost，压住管理面板）。
          confirmConflict: (info) => requestConfirm({
            title: "manager.skill.conflictTitle",
            message: "manager.skill.conflictMessage",
            detail: [`${info.title} \u2192 ${info.name}`, info.detail],
            confirmLabel: "manager.confirm.confirm",
            cancelLabel: "manager.confirm.cancel"
          }),
          /**
           * T7-4：**就地更新该条**——把刚落盘的名字写进本地那一条（锁定判定 `exportNameLocked` /
           * `precheckExport` 读的就是它），不重拉整库。这里**不编** `skillExportedAt`：它的权威值由
           * **批末那次重拉**带回（本页只渲染名字与「已锁定」标注，不渲染徽标）。
           *
           * ⚠️ 要求 2 的广播没有取消，只是**移到批末一次**（见下面 `finally` 里的 `notifyDataChanged()`）：
           * 那次广播写在异步函数里、与组件在世与否无关——用户跑到一半离开（组件卸载）时批次仍会收尾，
           * 宿主已回写的 `skillName` / `skillExportedAt` 照样广播出去，验收 16 的徽标不会缺席。
           */
          onExported: (outcome) => {
            if (!aliveRef.current) return;
            setPrompts(
              (prev) => prev === null ? prev : prev.map((p) => p.id === outcome.id ? { ...p, skillName: outcome.name } : p)
            );
          }
        });
        if (!aliveRef.current) return;
        setOutcomes(results);
      } catch (err) {
        console.warn("[prompt-enhancer] \u6280\u80FD\u5BFC\u51FA\u7F16\u6392\u5F02\u5E38", err);
        if (aliveRef.current) setFatal(reasonOf(err));
      } finally {
        runRef.current = null;
        notifyDataChanged();
        if (aliveRef.current) setBusy("idle");
      }
    })();
  };
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(import_jsx_runtime15.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { style: toolbar, children: [
      /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { "data-prompt-enhancer-skill": "", style: dialogTitle, children: t("manager.skill.title") }),
      /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("button", { type: "button", style: button, onClick: onBack, children: t("manager.skill.back") })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { style: muted, children: t("manager.skill.hint") }),
    /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("div", { style: toolbar, children: [
      /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
        "button",
        {
          type: "button",
          style: button,
          disabled: !idle || reviewing || visible.length === 0,
          onClick: () => setSelected(toggleAllVisible(visible, selected)),
          children: allVisibleSelected ? t("manager.skill.selectNone") : t("manager.skill.selectAll")
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("label", { style: muted, children: [
        t("manager.skill.tagFilter"),
        /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(
          "select",
          {
            "aria-label": t("manager.skill.tagFilter"),
            value: tag,
            disabled: reviewing,
            onChange: (ev) => setTag(ev.target.value),
            style: { ...select, marginLeft: 4 },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("option", { value: "", children: t("manager.skill.allTags") }),
              tags.map((name) => /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("option", { value: name, children: name }, name))
            ]
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("span", { style: muted, children: [
        t("manager.skill.selected"),
        " ",
        chosen.length
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
        "button",
        {
          type: "button",
          style: { ...button, opacity: idle && chosen.length > 0 ? 1 : 0.6 },
          "aria-busy": busy === "describing",
          disabled: !idle || reviewing || chosen.length === 0,
          onClick: describeChosen,
          children: busy === "describing" ? t("manager.skill.describing") : t("manager.skill.describe")
        }
      ),
      reviewing ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("button", { type: "button", style: button, disabled: !idle, onClick: () => setReviewing(false), children: t("manager.skill.backToSelection") }) : /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
        "button",
        {
          type: "button",
          style: primaryButton,
          disabled: !idle || chosen.length === 0,
          onClick: () => {
            setReviewing(true);
            setOutcomes(null);
          },
          children: t("manager.skill.preview")
        }
      )
    ] }),
    loadError !== null && /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("span", { role: "alert", style: errorText, children: [
      /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { children: t("manager.skill.loadFailed") }),
      /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { style: errorDetail, title: loadError, children: loadError })
    ] }),
    loadError === null && prompts === null && /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { style: muted, children: t("list.loading") }),
    loadError === null && prompts !== null && visible.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { style: muted, children: t("manager.skill.empty") }),
    loadError === null && shown.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("ul", { style: { listStyle: "none", padding: 0, margin: 0 }, children: shown.map((prompt) => {
      const recorded = descriptors[prompt.id];
      const descriptor = recorded?.ok ? recorded.descriptor : void 0;
      const pre = precheckExport(prompt, descriptor);
      const locked = exportNameLocked(prompt);
      return /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("li", { "aria-label": prompt.title, style: listRow, children: [
        /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
          "input",
          {
            type: "checkbox",
            "aria-label": prompt.title,
            checked: selected.includes(prompt.id),
            disabled: !idle || reviewing,
            onChange: () => setSelected(toggleSelected(selected, prompt.id))
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("span", { style: rowText, children: [
          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { style: rowTitle, children: prompt.title }),
          /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("span", { style: rowMeta, children: [
            (prompt.tags ?? []).map((name) => /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { style: tagChip, children: name }, name)),
            /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("span", { style: muted, children: [
              t("manager.skill.nameLabel"),
              "\uFF1A",
              pre.ok ? pre.name : prompt.skillName ?? descriptor?.name ?? "\u2014",
              locked ? ` \xB7 ${t("manager.skill.nameLocked")}` : ""
            ] })
          ] }),
          recorded !== void 0 && recorded.ok && /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("span", { style: muted, children: [
            recorded.descriptor.name,
            " \u2014 ",
            recorded.descriptor.description,
            locked ? ` \xB7 ${t("manager.skill.aiNameIgnored")}` : ""
          ] }),
          recorded !== void 0 && !recorded.ok && /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("span", { role: "alert", style: errorText, children: [
            /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { children: t(recorded.errorKey) }),
            /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { style: errorDetail, title: recorded.detail, children: recorded.detail })
          ] }),
          reviewing && pre.ok && /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("pre", { style: { ...compareBody, margin: "6px 0 0" }, children: renderSkillFile({ name: pre.name, description: pre.description, whenToUse: descriptor?.whenToUse, body: prompt.body }) }),
          !pre.ok && selected.includes(prompt.id) && /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("span", { role: "alert", style: errorText, children: [
            /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { children: t(pre.errorKey) }),
            /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { style: errorDetail, title: pre.detail, children: pre.detail })
          ] })
        ] })
      ] }, prompt.id);
    }) }),
    reviewing && /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("div", { style: actions, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      "button",
      {
        type: "button",
        style: primaryButton,
        "aria-busy": busy === "exporting",
        disabled: !idle || chosen.length === 0 || loadError !== null,
        onClick: runExport,
        children: busy === "exporting" ? t("manager.skill.exporting") : t("manager.skill.export")
      }
    ) }),
    fatal !== null && /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("span", { role: "alert", style: errorText, children: [
      /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { children: t("manager.skill.exportFailed") }),
      /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { style: errorDetail, title: fatal, children: fatal })
    ] }),
    summary !== null && /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(import_jsx_runtime15.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { style: dialogTitle, children: t("manager.skill.summary") }),
      /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("span", { role: "status", "aria-live": "polite", style: muted, children: [
        t("manager.skill.summaryOk"),
        " ",
        summary.okCount,
        " \xB7 ",
        t("manager.skill.summaryFailed"),
        " ",
        summary.failCount,
        summary.declinedCount > 0 ? ` \xB7 ${t("manager.skill.summaryDeclined")} ${summary.declinedCount}` : ""
      ] }),
      summary.exported.map((outcome) => /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("span", { style: muted, children: [
        "\u2713 ",
        outcome.title,
        " \u2192 ",
        outcome.name,
        " \xB7 ",
        t("manager.skill.target"),
        " ",
        /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { style: errorDetail, title: outcome.path, children: outcome.path })
      ] }, outcome.id)),
      summary.failed.map((outcome) => /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("span", { role: "alert", style: errorText, children: [
        /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("span", { children: [
          "\u2717 ",
          outcome.title,
          " \xB7 ",
          t(outcome.errorKey)
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { style: errorDetail, title: outcome.detail, children: outcome.detail })
      ] }, outcome.id)),
      summary.declined.map((outcome) => /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)("span", { style: muted, children: [
        "\u2013 ",
        outcome.title,
        " \xB7 ",
        t("manager.skill.declined")
      ] }, outcome.id)),
      /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("div", { style: actions, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("button", { type: "button", style: button, onClick: onBack, children: t("manager.skill.back") }) })
    ] })
  ] });
}

// src/client/components/TagManagePanel.tsx
var React12 = __toESM(require("react"), 1);
var import_jsx_runtime16 = require("react/jsx-runtime");
function TagManagePanel({ t }) {
  const [notice, setNotice] = React12.useState(null);
  const [failure, setFailure] = React12.useState(null);
  const [editing, setEditing] = React12.useState(null);
  const [inUse, setInUse] = React12.useState(null);
  const [busy, setBusy] = React12.useState(false);
  const [reloadSeq, setReloadSeq] = React12.useState(0);
  const aliveRef = React12.useRef(true);
  React12.useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);
  useDataChanged(() => setReloadSeq((n) => n + 1));
  const loadTags = React12.useCallback(() => api.listTags(), [reloadSeq]);
  const { items: tags, error: loadError } = useAsyncList(loadTags, { label: "\u6807\u7B7E\u52A0\u8F7D\u5931\u8D25" });
  const begin = () => {
    setNotice(null);
    setFailure(null);
    setInUse(null);
    setBusy(true);
  };
  const rename = (from, value) => {
    const target = value.trim();
    if (target === "" || target === from) {
      setEditing(null);
      return;
    }
    if (busy) return;
    begin();
    api.renameTag(from, target).then(
      () => {
        if (!aliveRef.current) return;
        setBusy(false);
        setEditing(null);
        setNotice(t("manager.tags.renamed"));
        notifyDataChanged();
      },
      (err) => {
        console.warn("[prompt-enhancer] \u6807\u7B7E\u91CD\u547D\u540D\u5931\u8D25", err);
        if (!aliveRef.current) return;
        setBusy(false);
        setFailure({ key: "manager.tags.renameFailed", detail: reasonOf(err) });
      }
    );
  };
  const remove = (item) => {
    if (busy) return;
    begin();
    api.deleteTag(item.name).then(
      () => {
        if (!aliveRef.current) return;
        setBusy(false);
        setNotice(t("manager.tags.deleted"));
        notifyDataChanged();
      },
      (err) => {
        console.warn("[prompt-enhancer] \u6807\u7B7E\u5220\u9664\u5931\u8D25", err);
        if (!aliveRef.current) return;
        setBusy(false);
        if (err instanceof ApiError && err.status === 400) {
          setInUse({ name: item.name, count: item.count });
          setReloadSeq((n) => n + 1);
          return;
        }
        setFailure({ key: "manager.tags.deleteFailed", detail: reasonOf(err) });
      }
    );
  };
  const cleanUnused = () => {
    if (busy) return;
    const orphans = (tags ?? []).filter((item) => item.count === 0);
    if (orphans.length === 0) {
      setNotice(t("manager.tags.cleanNone"));
      setFailure(null);
      setInUse(null);
      return;
    }
    begin();
    void (async () => {
      const removed = [];
      const failed = [];
      for (const item of orphans) {
        try {
          await api.deleteTag(item.name);
          removed.push(item.name);
        } catch (err) {
          console.warn("[prompt-enhancer] \u6E05\u7406\u65E0\u7528\u6807\u7B7E\u5931\u8D25\uFF1A" + item.name, err);
          failed.push(item.name);
        }
      }
      if (!aliveRef.current) return;
      setBusy(false);
      if (failed.length > 0) setFailure({ key: "manager.tags.cleanFailed", detail: failed.join(", ") });
      if (removed.length > 0) {
        setNotice(t("manager.tags.cleaned") + " " + removed.join(", "));
        notifyDataChanged();
      } else {
        setReloadSeq((n) => n + 1);
      }
    })();
  };
  const inUseCount = inUse === null ? null : (tags ?? []).find((item) => item.name === inUse.name)?.count ?? inUse.count;
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(import_jsx_runtime16.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("div", { style: { ...toolbar, justifyContent: "flex-end" }, children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("button", { type: "button", style: primaryButton, disabled: busy || tags === null, onClick: cleanUnused, children: t("manager.tags.clean") }) }),
    inUse !== null && /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("span", { role: "alert", style: errorText, children: [
      /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("span", { children: [
        t("manager.tags.inUseBefore"),
        " ",
        inUseCount,
        " ",
        t("manager.tags.inUseAfter")
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { style: errorDetail, title: inUse.name, children: inUse.name })
    ] }),
    notice !== null && /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { role: "status", "aria-live": "polite", style: muted, children: notice }),
    failure !== null && /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("span", { role: "alert", style: errorText, children: [
      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { children: t(failure.key) }),
      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { style: errorDetail, title: failure.detail, children: failure.detail })
    ] }),
    loadError !== null && /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("span", { role: "alert", style: errorText, children: [
      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { children: t("manager.tags.loadFailed") }),
      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { style: errorDetail, title: loadError, children: loadError })
    ] }),
    loadError === null && tags === null && /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { style: muted, children: t("list.loading") }),
    loadError === null && tags !== null && tags.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { style: muted, children: t("manager.tags.empty") }),
    loadError === null && tags !== null && tags.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("div", { role: "list", children: tags.map((item) => /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("div", { role: "listitem", "aria-label": item.name, style: listRow, children: [
      /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("span", { style: rowText, children: [
        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { style: rowTitle, children: item.name }),
        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { style: rowMeta, children: /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)("span", { style: tagChip, children: [
          t("manager.tags.usage"),
          " ",
          item.count
        ] }) }),
        editing !== null && editing.from === item.name && /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
          "input",
          {
            type: "text",
            "aria-label": t("manager.tags.rename"),
            value: editing.value,
            onChange: (ev) => setEditing({ from: item.name, value: ev.target.value }),
            style: textInput
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("span", { style: actions, children: editing !== null && editing.from === item.name ? /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(import_jsx_runtime16.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("button", { type: "button", style: primaryButton, disabled: busy, onClick: () => rename(item.name, editing.value), children: t("manager.tags.renameSave") }),
        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("button", { type: "button", style: button, disabled: busy, onClick: () => setEditing(null), children: t("manager.tags.renameCancel") })
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(import_jsx_runtime16.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
          "button",
          {
            type: "button",
            style: button,
            disabled: busy,
            onClick: () => {
              setNotice(null);
              setFailure(null);
              setInUse(null);
              setEditing({ from: item.name, value: item.name });
            },
            children: t("manager.tags.rename")
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("button", { type: "button", style: button, disabled: busy, onClick: () => remove(item), children: t("manager.tags.delete") })
      ] }) })
    ] }, item.name)) })
  ] });
}

// src/client/components/PromptManagerModal.tsx
var import_jsx_runtime17 = require("react/jsx-runtime");
var PANEL_ORDER = ["list", "tags", "trash", "transfer"];
var PANEL_LABEL = {
  list: "manager.tab.list",
  tags: "manager.tab.tags",
  trash: "manager.tab.trash",
  transfer: "manager.tab.transfer"
};
var SORTS = [
  { value: "default", label: "manager.list.sortDefault" },
  { value: "updated", label: "manager.list.sortUpdated" },
  { value: "used", label: "manager.list.sortUsed" },
  { value: "created", label: "manager.list.sortCreated" }
];
var SEARCH_DEBOUNCE_MS = 300;
function PromptManagerModal({ t, panel, panelValue, onPanelValue }) {
  const settings = useSettings();
  const [skillPromptId, setSkillPromptId] = React13.useState();
  const [target, setTarget] = React13.useState(null);
  const capture2 = useCapture();
  const editingRef = React13.useRef(false);
  React13.useEffect(() => {
    editingRef.current = target !== null;
  }, [target]);
  React13.useEffect(() => {
    if (capture2 === null) return;
    const pending = takeCapture();
    if (pending === null) return;
    if (editingRef.current || panel !== "list") {
      console.warn("[prompt-enhancer] \u6C89\u6DC0\u8F7D\u8377\u5230\u8FBE\u65F6\u8BE6\u60C5\u9875\u6B63\u5728\u7F16\u8F91\u6216\u9762\u677F\u4E0D\u5728\u5217\u8868\u9875\uFF0C\u672C\u6B21\u9884\u586B\u5DF2\u653E\u5F03\uFF08\u4E0D\u8986\u76D6\u5F53\u524D\u8F93\u5165\uFF09");
      return;
    }
    setTarget({ kind: "create", prefill: pending });
  }, [capture2, panel]);
  const showingSkill = panelValue === "skill";
  const openPanel = (next) => {
    setTarget(null);
    onPanelValue(null);
    openManager(next);
  };
  const startCreate = () => setTarget({ kind: "create", prefill: takeCapture() });
  const openSkill = (promptId) => {
    setTarget(null);
    setSkillPromptId(promptId);
    onPanelValue("skill");
  };
  return /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)(
    "div",
    {
      "data-prompt-enhancer-manager": "",
      role: "dialog",
      "aria-modal": "true",
      "aria-label": t("manager.title"),
      style: surface(settings.panelWidth, settings.panelHeight),
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { style: dialogHeader, children: [
          /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { style: dialogHeaderTop, children: [
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: dialogTitle, children: t("manager.title") }),
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("button", { type: "button", style: { ...button, marginLeft: "auto" }, onClick: closeManager, children: t("manager.close") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { style: dialogHeaderBottom, children: [
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("div", { role: "tablist", "aria-label": t("manager.title"), style: dialogTabs, children: PANEL_ORDER.map((id) => /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
              "button",
              {
                type: "button",
                role: "tab",
                "aria-selected": !showingSkill && panel === id,
                style: dialogTab(!showingSkill && panel === id),
                onClick: () => openPanel(id),
                children: t(PANEL_LABEL[id])
              },
              id
            )) }),
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
              "button",
              {
                type: "button",
                "data-prompt-enhancer-skill-open": "",
                style: { ...button, marginLeft: "auto" },
                onClick: () => openSkill(),
                children: t("manager.skill.open")
              }
            )
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
          "div",
          {
            role: "tabpanel",
            "aria-label": showingSkill ? t("manager.skill.title") : t(PANEL_LABEL[panel]),
            style: dialogBody,
            children: showingSkill ? (
              /* 技能导出页（规格 §7.6）：管理面板栈里的一页，与详情页同级（都在本卡片的内容区）。 */
              /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(SkillExportModal, { t, initialPromptId: skillPromptId, onBack: () => onPanelValue(null) })
            ) : /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)(import_jsx_runtime17.Fragment, { children: [
              panel === "list" && target === null && /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
                PromptList,
                {
                  t,
                  onCreate: startCreate,
                  onSkill: (prompt) => openSkill(prompt.id),
                  panelWidth: settings.panelWidth,
                  onEdit: (prompt) => setTarget({ kind: "edit", prompt })
                }
              ),
              panel === "list" && target !== null && /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
                PromptDetail,
                {
                  t,
                  target,
                  onBack: () => setTarget(null)
                },
                target.kind === "edit" ? target.prompt.id : "create"
              ),
              panel === "tags" && /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(TagManagePanel, { t }),
              panel === "trash" && /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(RecycleManagePanel, { t }),
              panel === "transfer" && /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(ImportExportModal, { t })
            ] })
          },
          target?.kind ?? "browse"
        )
      ]
    }
  );
}
var LIST_TOOLBAR = {
  ...toolbar,
  position: "sticky",
  top: -12,
  // 粘性盒必须自带不透明底色并压在行之上，否则列表行会从它背后透出来。
  zIndex: 1,
  background: TOKEN.bg,
  paddingTop: 12,
  marginTop: -12,
  paddingBottom: 8,
  marginBottom: -8
};
var LIST_LAYOUT = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 230px), 1fr))",
  alignItems: "start",
  gap: 12
};
var LIST_ENTRY = {
  ...rowText,
  width: "100%",
  padding: "8px",
  border: 0,
  borderRadius: 6,
  textAlign: "left",
  font: "inherit",
  cursor: "pointer"
};
var LIST_DETAIL = { display: "flex", flexDirection: "column", minWidth: 0, gap: 8 };
var DETAIL_BODY = {
  ...compareBody,
  margin: 0,
  minHeight: "min(180px, 30dvh)",
  maxHeight: "min(420px, 48dvh)",
  padding: 12,
  fontFamily: "inherit",
  fontSize: 13,
  lineHeight: 1.65
};
function PromptList({ t, onCreate, onEdit, onSkill, panelWidth }) {
  const [hasRoom, setHasRoom] = React13.useState(false);
  React13.useEffect(() => {
    const media = window.matchMedia("(min-width: 660px)");
    const update = () => setHasRoom(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const wide = hasRoom && panelWidth >= 620;
  const [selectedId, setSelectedId] = React13.useState();
  const [trial, setTrial] = React13.useState(false);
  const [query, setQuery] = React13.useState("");
  const [applied, setApplied] = React13.useState("");
  const [sort, setSort] = React13.useState("default");
  const [tag, setTag] = React13.useState("");
  const [tags, setTags] = React13.useState(null);
  const [tagsError, setTagsError] = React13.useState(null);
  const [notice, setNotice] = React13.useState(null);
  const [busyId, setBusyId] = React13.useState(null);
  const [deleteError, setDeleteError] = React13.useState(null);
  const [reloadSeq, setReloadSeq] = React13.useState(0);
  const aliveRef = React13.useRef(true);
  React13.useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);
  React13.useEffect(() => {
    const id = window.setTimeout(() => setApplied(query), SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(id);
    };
  }, [query]);
  useDataChanged(() => setReloadSeq((n) => n + 1));
  const loadPrompts = React13.useCallback(
    () => api.listPrompts({ q: applied.trim() || void 0, tag: tag || void 0, sort }),
    [applied, tag, sort, reloadSeq]
  );
  const { items: prompts, error: loadError } = useAsyncList(
    loadPrompts,
    { label: "\u63D0\u793A\u8BCD\u5217\u8868\u52A0\u8F7D\u5931\u8D25", clearOnStart: true, clearErrorOnStart: true }
  );
  React13.useEffect(() => {
    let alive = true;
    api.listTags().then(
      (list) => {
        if (!alive) return;
        setTags(list);
        setTagsError(null);
      },
      (err) => {
        if (!alive) return;
        console.warn("[prompt-enhancer] \u6807\u7B7E\u52A0\u8F7D\u5931\u8D25", err);
        setTags(null);
        setTagsError(reasonOf(err));
      }
    );
    return () => {
      alive = false;
    };
  }, [reloadSeq]);
  const remove = (prompt) => {
    if (busyId !== null) return;
    setBusyId(prompt.id);
    setNotice(null);
    setDeleteError(null);
    deletePrompts({ ids: [prompt.id], irreversible: false, remove: () => api.deletePrompt(prompt.id) }).then(
      () => {
        if (!aliveRef.current) return;
        setBusyId(null);
        setNotice(t("manager.list.deleted"));
        notifyDataChanged();
      },
      (err) => {
        console.warn("[prompt-enhancer] \u5220\u9664\u63D0\u793A\u8BCD\u5931\u8D25", err);
        if (!aliveRef.current) return;
        setBusyId(null);
        setDeleteError({ id: prompt.id, detail: reasonOf(err) });
      }
    );
  };
  const selected = prompts?.find((prompt) => prompt.id === selectedId);
  return /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)(import_jsx_runtime17.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { style: LIST_TOOLBAR, children: [
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
        "input",
        {
          type: "search",
          "aria-label": t("manager.list.search"),
          placeholder: t("manager.list.searchPlaceholder"),
          value: query,
          onChange: (ev) => setQuery(ev.target.value),
          style: { ...textInput, flex: "1 1 160px" }
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
        "select",
        {
          "aria-label": t("manager.list.sort"),
          value: sort,
          onChange: (ev) => setSort(ev.target.value),
          style: select,
          children: SORTS.map(({ value, label: label2 }) => /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("option", { value, children: t(label2) }, value))
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)(
        "select",
        {
          "aria-label": t("manager.list.tagFilter"),
          value: tag,
          onChange: (ev) => setTag(ev.target.value),
          style: select,
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("option", { value: "", children: t("manager.list.allTags") }),
            (tags ?? []).map((item) => /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("option", { value: item.name, children: [
              item.name,
              " (",
              item.count,
              ")"
            ] }, item.name))
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("button", { type: "button", style: primaryButton, onClick: onCreate, children: t("manager.list.new") })
    ] }),
    tagsError !== null && /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("span", { style: errorText, children: [
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { children: t("manager.list.tagsFailed") }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: errorDetail, title: tagsError, children: tagsError })
    ] }),
    notice !== null && /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { role: "status", "aria-live": "polite", style: muted, children: notice }),
    loadError !== null && /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("span", { role: "alert", style: errorText, children: [
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { children: t("error.load") }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: errorDetail, title: loadError, children: loadError })
    ] }),
    loadError === null && prompts === null && /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: muted, children: t("list.loading") }),
    loadError === null && prompts !== null && prompts.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: muted, children: t("list.empty") }),
    loadError === null && prompts !== null && prompts.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { style: wide ? LIST_LAYOUT : void 0, children: [
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("div", { role: "list", hidden: !wide && selected !== void 0, children: prompts.map((prompt) => /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("div", { role: "listitem", children: /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)(
        "button",
        {
          type: "button",
          style: { ...LIST_ENTRY, background: prompt.id === selectedId ? TOKEN.hover : "transparent" },
          "aria-pressed": prompt.id === selectedId,
          onClick: () => {
            setTrial(false);
            setSelectedId(prompt.id);
          },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: rowTitle, children: prompt.title }),
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: muted, children: promptSummary(prompt) }),
            /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("span", { style: rowMeta, children: [
              (prompt.tags ?? []).map((item) => /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: tagChip, children: item }, item)),
              /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("span", { style: muted, children: [
                t("manager.list.usage"),
                " ",
                prompt.usageCount
              ] })
            ] })
          ]
        }
      ) }, prompt.id)) }),
      selected && /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("section", { style: LIST_DETAIL, "aria-label": selected.title, children: [
        /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { style: toolbar, children: [
          /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("button", { type: "button", style: button, onClick: () => {
            setSelectedId(void 0);
            setTrial(false);
          }, children: t("manager.edit.back") }),
          /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("strong", { style: { ...dialogTitle, minWidth: 0 }, children: selected.title })
        ] }),
        trial ? /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(TemplateVariablesDialog, { t, body: selected.body, variables: selected.variables, onCancel: () => setTrial(false) }, selected.id) : /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)(import_jsx_runtime17.Fragment, { children: [
          selected.summary && /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: muted, children: selected.summary }),
          /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("pre", { style: DETAIL_BODY, tabIndex: 0, children: selected.body }),
          /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(SkillBadge, { t, prompt: selected }),
          /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { style: toolbar, children: [
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("button", { type: "button", style: primaryButton, onClick: () => onEdit(selected), children: t("manager.list.edit") }),
            needsValues(selected.body) && /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("button", { type: "button", style: button, onClick: () => setTrial(true), children: t("ai.tryTemplate") }),
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("button", { type: "button", style: button, onClick: () => onSkill(selected), children: t("manager.skill.open") }),
            /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
              "button",
              {
                type: "button",
                style: button,
                "aria-busy": busyId === selected.id,
                disabled: busyId !== null,
                onClick: () => remove(selected),
                children: t("manager.list.delete")
              }
            )
          ] })
        ] }),
        deleteError?.id === selected.id && /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("span", { role: "alert", style: errorText, children: [
          /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { children: t("error.delete") }),
          /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: errorDetail, children: deleteError.detail })
        ] })
      ] })
    ] })
  ] });
}
function PromptDetail({ t, target, onBack }) {
  const initial = target.kind === "edit" ? target.prompt : null;
  const prefill = target.kind === "create" ? target.prefill : null;
  const [title, setTitle] = React13.useState(initial ? initial.title : prefill?.title ?? "");
  const [body, setBody] = React13.useState(initial ? initial.body : prefill?.body ?? "");
  const [tagsText, setTagsText] = React13.useState(initial ? (initial.tags ?? []).join(", ") : "");
  const [summary, setSummary] = React13.useState(initial ? initial.summary ?? "" : "");
  const [variables, setVariables] = React13.useState(() => initial?.variables ?? []);
  const variableNames = parseVariables(body);
  const [current2, setCurrent] = React13.useState(initial);
  const [busy, setBusy] = React13.useState("idle");
  const [failure, setFailure] = React13.useState(null);
  const [notice, setNotice] = React13.useState(null);
  const aliveRef = React13.useRef(true);
  React13.useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);
  const [storedDirection, setStoredDirection] = React13.useState(
    initial === null ? void 0 : null
  );
  const toggleSeqRef = React13.useRef(0);
  React13.useEffect(() => {
    const id = initial === null ? null : initial.id;
    if (id === null) return;
    let alive = true;
    const seqAtStart = toggleSeqRef.current;
    void loadStoredDirection(id, api.getMeta).then((raw) => {
      if (!alive) return;
      if (!shouldAcceptLateRead(toggleSeqRef.current !== seqAtStart)) return;
      setStoredDirection(raw);
    });
    return () => {
      alive = false;
    };
  }, [initial === null ? null : initial.id]);
  const blankBody = body.trim() === "";
  const fields = { title, body, tagsText, summary, variables };
  const patch = current2 ? changedPromptFields(current2, fields) : {};
  const hasChanges = Object.keys(patch).length > 0;
  const pending = busy !== "idle";
  const save = () => {
    if (pending || blankBody || current2 !== null && !hasChanges) return;
    const editing = current2;
    setBusy("saving");
    setFailure(null);
    setNotice(null);
    const acceptSaved = (saved) => {
      setCurrent(saved);
      setTitle((value) => value === title ? saved.title : value);
      setBody((value) => value === body ? saved.body : value);
      setTagsText((value) => value === tagsText ? saved.tags.join(", ") : value);
      setSummary((value) => value === summary ? saved.summary ?? "" : value);
      setVariables((value) => value === variables ? saved.variables ?? [] : value);
    };
    void (async () => {
      try {
        if (editing === null) {
          const outcome = await createFromCapture(promptFormInput(fields));
          if (!aliveRef.current) return;
          if (!outcome.ok) return;
          acceptSaved(outcome.prompt);
          setNotice(outcome.evicted.length > 0 ? t("manager.list.evicted") : t("manager.edit.saved"));
        } else {
          const updated = await api.updatePrompt(editing.id, { ...patch, contentVersion: editing.contentVersion });
          if (!aliveRef.current) return;
          acceptSaved(updated);
          setNotice(t("manager.edit.saved"));
          notifyDataChanged();
        }
      } catch (err) {
        console.warn("[prompt-enhancer] \u63D0\u793A\u8BCD\u4FDD\u5B58\u5931\u8D25", err);
        if (!aliveRef.current) return;
        setFailure({ key: editing === null ? "error.create" : "error.save", detail: reasonOf(err) });
      } finally {
        if (aliveRef.current) setBusy("idle");
      }
    })();
  };
  const toggle = () => {
    if (pending || hasChanges || current2 === null) return;
    const id = current2.id;
    setBusy("toggling");
    setFailure(null);
    setNotice(null);
    void (async () => {
      try {
        const swapped = await api.rollbackPrompt(id, current2.contentVersion);
        const applied = applyToggleDirection(id, current2, reading);
        toggleSeqRef.current += 1;
        void applied.done;
        if (!aliveRef.current) return;
        setCurrent(swapped);
        setBody((value) => value === body ? swapped.body : value);
        if (applied.write === "persist") setStoredDirection(applied.next);
        else if (applied.write === "clear") setStoredDirection(void 0);
        notifyDataChanged();
      } catch (err) {
        console.warn("[prompt-enhancer] \u4E24\u4EFD\u6B63\u6587\u4E92\u6362\u5931\u8D25", err);
        if (!aliveRef.current) return;
        const notFound = err instanceof ApiError && err.status === 404;
        setFailure({
          key: notFound ? "error.noPrompt" : "error.rollbackNoSource",
          detail: reasonOf(err)
        });
      } finally {
        if (aliveRef.current) setBusy("idle");
      }
    })();
  };
  const reading = React13.useMemo(
    () => current2 === null || storedDirection === null ? UNKNOWN_READING : readRefinedDirection(current2, storedDirection),
    [current2, storedDirection]
  );
  const direction = reading.direction;
  const labels = compareLabelKeys(direction);
  const currentBodyShown = current2 === null ? "" : current2.body;
  const counterpartBody = current2 === null ? "" : current2.sourceBody ?? "";
  const saveDisabled = blankBody || pending || current2 !== null && !hasChanges;
  return /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)(import_jsx_runtime17.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: dialogTitle, children: t(target.kind === "create" ? "manager.edit.newTitle" : "manager.edit.editTitle") }),
    /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("label", { style: EDITOR_FIELD, children: [
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: EDITOR_LABEL, children: t("manager.edit.title") }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("input", { type: "text", value: title, onChange: (ev) => setTitle(ev.target.value), style: EDITOR_INPUT })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("label", { style: EDITOR_BODY_FIELD, children: [
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: EDITOR_LABEL, children: t("manager.edit.body") }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("textarea", { value: body, onChange: (ev) => setBody(ev.target.value), style: EDITOR_BODY })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { style: EDITOR_METADATA, children: [
      /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("label", { style: EDITOR_FIELD, children: [
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: EDITOR_LABEL, children: t("manager.edit.tags") }),
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
          "input",
          {
            type: "text",
            placeholder: t("manager.edit.tagsPlaceholder"),
            value: tagsText,
            onChange: (ev) => setTagsText(ev.target.value),
            style: EDITOR_INPUT
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("label", { style: EDITOR_FIELD, children: [
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: EDITOR_LABEL, children: t("manager.edit.summary") }),
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("input", { type: "text", value: summary, onChange: (ev) => setSummary(ev.target.value), style: EDITOR_INPUT })
      ] })
    ] }),
    variableNames.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("details", { style: VARIABLES_DETAILS, children: [
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("summary", { children: t("vars.settings") }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
        TemplateVariableFields,
        {
          names: variableNames,
          variables,
          t,
          onChange: (name, field, value) => setVariables((previous) => updateTemplateVariable(previous, name, field, value))
        }
      )
    ] }),
    blankBody && /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: muted, children: t("manager.edit.bodyRequired") }),
    notice !== null && /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { role: "status", "aria-live": "polite", style: muted, children: notice }),
    failure !== null && /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("span", { role: "alert", style: errorText, children: [
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { children: t(failure.key) }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: errorDetail, title: failure.detail, children: failure.detail })
    ] }),
    current2 !== null && /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
      SkillBadge,
      {
        t,
        prompt: current2,
        onReExported: (receipt) => {
          if (!receipt.prompt) {
            console.warn("[prompt-enhancer] \u91CD\u5BFC\u56DE\u6267\u7F3A\u5C11 prompt\uFF08\u5951\u7EA6\u6F02\u79FB\uFF09\uFF0C\u8BE6\u60C5\u9875\u65E0\u6CD5\u5C31\u5730\u5237\u65B0\u6280\u80FD\u72B6\u6001", receipt);
            return;
          }
          const savedSkill = receipt.prompt;
          setCurrent((previous) => previous && {
            ...previous,
            skillName: savedSkill.skillName,
            skillExportedAt: savedSkill.skillExportedAt
          });
        }
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { style: actions, children: [
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("button", { type: "button", style: button, onClick: onBack, children: t("manager.edit.back") }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
        "button",
        {
          type: "button",
          style: { ...primaryButton, opacity: saveDisabled ? 0.6 : 1, cursor: saveDisabled ? "default" : "pointer" },
          "aria-busy": busy === "saving",
          disabled: saveDisabled,
          onClick: save,
          children: busy === "saving" ? t("manager.edit.saving") : t("manager.edit.save")
        }
      )
    ] }),
    current2 !== null && canToggle(current2) && /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)(import_jsx_runtime17.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: dialogTitle, children: t("manager.compare.title") }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { style: compareGrid, children: [
        /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("span", { style: compareBlock, children: [
          /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: compareHead, children: t(labels.current) }),
          /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: compareBody, children: currentBodyShown })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("span", { style: compareBlock, children: [
          /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: compareHead, children: t(labels.counterpart) }),
          /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: compareBody, children: counterpartBody })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { style: muted, children: t(labels.neutral ? "manager.compare.unknownDirection" : "manager.compare.directionPersisted") }),
      hasChanges && /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { role: "status", style: muted, children: t("manager.compare.saveBeforeToggle") }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("div", { style: actions, children: /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
        "button",
        {
          type: "button",
          style: { ...primaryButton, opacity: pending || hasChanges ? 0.6 : 1 },
          "aria-busy": busy === "toggling",
          disabled: pending || hasChanges,
          onClick: toggle,
          children: busy === "toggling" ? t("manager.compare.toggling") : t("manager.compare.toggle")
        }
      ) })
    ] })
  ] });
}
var EDITOR_FIELD = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
  minWidth: 0
};
var EDITOR_LABEL = { color: TOKEN.muted, fontSize: 12 };
var EDITOR_INPUT = { ...textInput, fontSize: 13, padding: "7px 9px" };
var EDITOR_BODY_FIELD = { ...EDITOR_FIELD, flex: "1 0 auto" };
var EDITOR_BODY = {
  ...textArea,
  flex: "1 0 auto",
  minHeight: "clamp(160px, 38dvh, 320px)",
  fontSize: 14,
  lineHeight: 1.65,
  padding: 12
};
var EDITOR_METADATA = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))",
  gap: 8
};
var VARIABLES_DETAILS = { padding: "6px 0", flex: "0 0 auto" };

// src/client/components/PromptSurfaceHost.tsx
var import_jsx_runtime18 = require("react/jsx-runtime");
var DICT_KEYS = new Set(Object.keys(zh));
function label(t, text) {
  return DICT_KEYS.has(text) ? t(text) : text;
}
function ConfirmDialog({
  request: request2,
  t
}) {
  const cancelRef = React14.useRef(null);
  const confirmRef = React14.useRef(null);
  React14.useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cancelRef.current?.focus({ preventScroll: true });
    return () => {
      if (previous && previous.isConnected && previous !== document.body) {
        previous.focus({ preventScroll: true });
      }
    };
  }, []);
  return /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(
    "div",
    {
      "data-prompt-enhancer-confirm": "",
      style: CONFIRM_LAYER,
      onPointerDownCapture: (ev) => {
        if (ev.target === ev.currentTarget) resolveConfirm(false);
      },
      onKeyDown: (ev) => {
        if (ev.key === "Escape" && !ev.nativeEvent.isComposing) {
          ev.preventDefault();
          ev.stopPropagation();
          resolveConfirm(false);
          return;
        }
        if (ev.key !== "Tab") return;
        const cancelBtn = cancelRef.current;
        const confirmBtn = confirmRef.current;
        if (!cancelBtn || !confirmBtn) return;
        const active = document.activeElement;
        const inside = active === cancelBtn || active === confirmBtn;
        if (!inside) {
          ev.preventDefault();
          (ev.shiftKey ? confirmBtn : cancelBtn).focus();
        } else if (ev.shiftKey && active === cancelBtn) {
          ev.preventDefault();
          confirmBtn.focus();
        } else if (!ev.shiftKey && active === confirmBtn) {
          ev.preventDefault();
          cancelBtn.focus();
        }
      },
      children: /* @__PURE__ */ (0, import_jsx_runtime18.jsxs)("div", { role: "dialog", "aria-modal": "true", "aria-label": label(t, request2.title), style: CONFIRM_SURFACE, children: [
        /* @__PURE__ */ (0, import_jsx_runtime18.jsx)("span", { style: dialogTitle, children: label(t, request2.title) }),
        /* @__PURE__ */ (0, import_jsx_runtime18.jsx)("span", { style: muted, children: label(t, request2.message) }),
        request2.detail.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime18.jsx)("ul", { style: CONFIRM_LIST, children: request2.detail.map((line, index) => /* @__PURE__ */ (0, import_jsx_runtime18.jsx)("li", { children: line }, index)) }),
        /* @__PURE__ */ (0, import_jsx_runtime18.jsxs)("div", { style: actions, children: [
          /* @__PURE__ */ (0, import_jsx_runtime18.jsx)("button", { ref: cancelRef, type: "button", style: button, onClick: () => resolveConfirm(false), children: label(t, request2.cancelLabel) }),
          /* @__PURE__ */ (0, import_jsx_runtime18.jsx)("button", { ref: confirmRef, type: "button", style: primaryButton, onClick: () => resolveConfirm(true), children: label(t, request2.confirmLabel) })
        ] })
      ] })
    }
  );
}
function PromptSurfaceHost({ t }) {
  const { open, panel } = useManagerState();
  const settings = useSettings();
  const draftHost = useDraftWorkspaceHost();
  const confirmRequest = useConfirmRequest();
  const claimed = useOverlayClaim();
  const [panelValue, setPanelValue] = React14.useState(null);
  React14.useEffect(() => {
    if (!open) setPanelValue(null);
  }, [open]);
  const showDraftWorkspace = !open && settings.showAIPolishButton !== false && draftHost.view.kind !== "closed" && draftHost.workspace !== null;
  if (!open && !showDraftWorkspace && confirmRequest === null) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime18.jsxs)(
    "div",
    {
      "data-prompt-enhancer-claim": claimed,
      style: backdrop,
      onPointerDownCapture: (ev) => {
        if (ev.target !== ev.currentTarget) return;
        if (open) closeManager();
        else if (showDraftWorkspace && draftHost.panel.panel.phase !== "saving") hideDraftWorkspace();
      },
      children: [
        open && /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(PromptManagerModal, { t, panel, panelValue, onPanelValue: setPanelValue }),
        showDraftWorkspace && /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(PromptDraftForm, { t, snapshot: draftHost, confirmOpen: confirmRequest !== null }),
        confirmRequest !== null && /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(ConfirmDialog, { request: confirmRequest, t })
      ]
    }
  );
}
var CONFIRM_LAYER = {
  position: "fixed",
  inset: 0,
  zIndex: 120,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 20,
  background: "rgba(0, 0, 0, 0.35)"
};
var CONFIRM_SURFACE = {
  ...overlayBase,
  display: "flex",
  flexDirection: "column",
  gap: 8,
  width: 360,
  maxWidth: "calc(100vw - 40px)",
  maxHeight: "calc(100vh - 40px)",
  overflow: "hidden",
  padding: 12,
  fontSize: 12
};
var CONFIRM_LIST = {
  margin: 0,
  paddingLeft: 18,
  maxHeight: 180,
  overflowY: "auto",
  color: TOKEN.muted,
  fontSize: 11,
  overflowWrap: "anywhere"
};

// src/client/components/settings/SettingsSection.tsx
var React15 = __toESM(require("react"), 1);
var import_jsx_runtime19 = require("react/jsx-runtime");
function useWrite(t) {
  const [pending, setPending] = React15.useState(false);
  const [failure, setFailure] = React15.useState(null);
  const run = (patches, field) => {
    if (patches.length === 0) return;
    setPending(true);
    setFailure(null);
    (async () => {
      for (const patch of patches) await updateSettings(patch);
    })().then(
      () => {
        setPending(false);
      },
      (err) => {
        setPending(false);
        setFailure({
          message: t("settings.saveFailed"),
          detail: reasonOf(err)
        });
        console.warn("[prompt-enhancer] \u4FDD\u5B58\u8BBE\u7F6E\u5931\u8D25\uFF08" + field + "\uFF09", err);
      }
    );
  };
  return {
    pending,
    failure,
    write: (patch, field) => {
      run([patch], field);
    },
    writeSequence: (patches, field) => {
      run(patches, field);
    }
  };
}
var SECTION = { display: "flex", flexDirection: "column", padding: "0 0 8px", fontSize: 12 };
var SECTION_TITLE = { color: TOKEN.fg, fontSize: 12, fontWeight: 600, margin: "0 0 4px" };
var ROW3 = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: 8,
  padding: "6px 0"
};
var ROW_LABEL = { color: TOKEN.fg, fontSize: 12, flex: "1 1 135px" };
var ROW_CONTROL = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: 6,
  justifyContent: "flex-end",
  flex: "0 1 auto",
  minWidth: 0
};
var ERROR_SLOT = { flex: "1 1 100%" };
var NUMBER = { ...textInput, width: 72 };
var SEPARATOR = { color: TOKEN.muted };
function Row({ label: label2, children }) {
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { style: ROW3, children: [
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { style: ROW_LABEL, children: label2 }),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { style: ROW_CONTROL, children })
  ] });
}
function WriteError({ failure }) {
  if (failure === null) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { style: ERROR_SLOT, children: /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("span", { role: "alert", style: errorText, children: [
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { children: failure.message }),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { style: errorDetail, title: failure.detail, children: failure.detail })
  ] }) });
}
function BoolRow({ t, field, label: label2, checked, patch }) {
  const { pending, failure, write } = useWrite(t);
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)(Row, { label: label2, children: [
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
      "input",
      {
        type: "checkbox",
        "aria-label": label2,
        "aria-busy": pending,
        checked,
        disabled: pending,
        onChange: (ev) => {
          write(patch(ev.target.checked), field);
        }
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(WriteError, { failure })
  ] });
}
function NumberInput({ t, field, label: label2, value, bounds, patch }) {
  const { pending, failure, write } = useWrite(t);
  const [draft, setDraft] = React15.useState(null);
  const [invalid, setInvalid] = React15.useState(false);
  const commit = () => {
    if (draft === null) return;
    const parsed = commitNumberDraft(draft, bounds);
    if (parsed === void 0) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setDraft(null);
    if (parsed === value) return;
    write(patch(parsed), field);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)(import_jsx_runtime19.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
      "input",
      {
        type: "number",
        style: NUMBER,
        "aria-label": label2,
        "aria-busy": pending,
        min: bounds.min,
        max: bounds.max,
        step: 1,
        value: draft ?? String(value),
        disabled: pending,
        onChange: (ev) => {
          setDraft(ev.target.value);
        },
        onBlur: commit
      }
    ),
    invalid && /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { style: ERROR_SLOT, children: /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { role: "alert", style: errorText, children: /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { children: t("settings.numberInvalid") + bounds.min + "\u2013" + bounds.max }) }) }),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(WriteError, { failure })
  ] });
}
function AiModelRow({ t, provider, model }) {
  const { pending, failure, write, writeSequence } = useWrite(t);
  const [list, setList] = React15.useState(null);
  const [probeError, setProbeError] = React15.useState(null);
  React15.useEffect(() => {
    let alive = true;
    api.listAiProviders().then(
      (value) => {
        if (alive) setList(value);
      },
      (err) => {
        console.warn("[prompt-enhancer] AI \u53EF\u9009\u6A21\u578B\u63A2\u6D4B\u5931\u8D25\uFF0C\u8BBE\u7F6E\u9875\u7684 AI \u6A21\u578B\u884C\u53EA\u4FDD\u7559\u300C\u81EA\u52A8\u53D1\u73B0\u300D", err);
        if (!alive) return;
        setList([]);
        setProbeError(reasonOf(err));
      }
    );
    return () => {
      alive = false;
    };
  }, []);
  const known = list ?? [];
  const options = providerOptions(known, provider, t("settings.ai.auto"));
  const models = modelOptions(known, provider, model, t("settings.ai.auto"));
  const storedVisible = list !== null && known.length === 0 && (provider !== "" || model !== "");
  const changeProvider = (next) => {
    const owned = known.find((item) => item.provider === next)?.models.some((m) => m.id === model) === true;
    const nextModel = owned ? model : "";
    const patches = nextModel === model ? [{ aiProvider: next }] : [{ aiModel: nextModel }, { aiProvider: next }];
    writeSequence(patches, "aiProvider");
  };
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)(Row, { label: t("settings.ai.optimizationModel"), children: [
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
      "select",
      {
        "aria-label": t("settings.ai.provider"),
        "aria-busy": pending,
        style: select,
        value: provider,
        disabled: pending,
        onChange: (ev) => {
          changeProvider(ev.target.value);
        },
        children: options.map((option) => /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("option", { value: option.value, children: option.label }, option.value))
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
      "select",
      {
        "aria-label": t("settings.ai.model"),
        "aria-busy": pending,
        style: select,
        value: model,
        disabled: pending || provider === "",
        onChange: (ev) => {
          write({ aiModel: ev.target.value }, "aiModel");
        },
        children: models.map((option) => /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("option", { value: option.value, children: option.label }, option.value))
      }
    ),
    list === null && /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { style: muted, children: t("settings.ai.loading") }),
    probeError !== null && /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("span", { role: "alert", style: errorText, children: [
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { children: t("settings.ai.probeFailed") }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { style: errorDetail, title: probeError, children: probeError })
    ] }),
    probeError === null && list !== null && list.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { style: muted, children: t("settings.ai.noModels") }),
    storedVisible && /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { style: muted, children: t("settings.ai.stored") + provider + " / " + (model === "" ? t("settings.ai.auto") : model) }),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(WriteError, { failure })
  ] });
}
function AppearanceRow({ t, settings, visibleKey, iconKey, label: label2 }) {
  const { pending, failure, writeSequence } = useWrite(t);
  const value = settings[visibleKey] ? settings[iconKey] ? "icon" : "label" : "off";
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)(Row, { label: label2, children: [
    /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)(
      "select",
      {
        "aria-label": label2,
        style: select,
        value,
        disabled: pending,
        "aria-busy": pending,
        onChange: (event) => {
          const next = event.currentTarget.value;
          const patches = [];
          if (next !== "off" && settings[iconKey] !== (next === "icon")) {
            patches.push({ [iconKey]: next === "icon" });
          }
          if (settings[visibleKey] !== (next !== "off")) patches.push({ [visibleKey]: next !== "off" });
          writeSequence(patches, visibleKey);
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("option", { value: "label", children: t("settings.appearanceLabel") }),
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("option", { value: "icon", children: t("settings.appearanceIcon") }),
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("option", { value: "off", children: t("settings.appearanceHidden") })
        ]
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(WriteError, { failure })
  ] });
}
var GROUP = { marginTop: 12 };
var GROUP_TITLE = {
  fontSize: 12,
  fontWeight: 600,
  paddingBottom: 5,
  margin: 0,
  borderBottom: `1px solid ${TOKEN.border}`
};
var SHORTCUT_LABELS = {
  hashTriggerEnabled: "settings.hashTriggerEnabled",
  contextRecommendEnabled: "settings.contextRecommendEnabled",
  selectionAddEnabled: "settings.selectionAddEnabled",
  showSidebarButton: "settings.showSidebarButton"
};
function SettingsSection({ t }) {
  const settings = useSettings();
  const shortcuts = Object.keys(SHORTCUT_LABELS);
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("div", { style: SECTION, children: [
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("h2", { style: SECTION_TITLE, children: t("settings.title") }),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("section", { style: GROUP, children: [
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("h3", { style: GROUP_TITLE, children: t("settings.ai.title") }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(AiModelRow, { t, provider: settings.aiProvider, model: settings.aiModel })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("section", { style: GROUP, children: [
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("h3", { style: GROUP_TITLE, children: t("settings.shortcuts") }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(AppearanceRow, { t, settings, visibleKey: "showComposerButton", iconKey: "composerButtonIconOnly", label: t("settings.showComposerButton") }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(AppearanceRow, { t, settings, visibleKey: "showAIPolishButton", iconKey: "aiPolishButtonIconOnly", label: t("settings.showAIPolishButton") }),
      shortcuts.map((key) => /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
        BoolRow,
        {
          t,
          field: key,
          label: t(SHORTCUT_LABELS[key]),
          checked: settings[key],
          patch: (next) => ({ [key]: next })
        },
        key
      ))
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("section", { style: GROUP, children: [
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("h3", { style: GROUP_TITLE, children: t("settings.storage") }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(Row, { label: t("settings.maxPromptCount"), children: /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
        NumberInput,
        {
          t,
          field: "maxPromptCount",
          label: t("settings.maxPromptCount"),
          value: settings.maxPromptCount,
          bounds: MAX_PROMPT_COUNT_BOUNDS,
          patch: (next) => ({ maxPromptCount: next })
        }
      ) }),
      /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("details", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("summary", { style: { cursor: "pointer" }, children: t("settings.advanced") }),
        /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)(Row, { label: t("settings.panelSize"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
            NumberInput,
            {
              t,
              field: "panelWidth",
              label: t("settings.panelWidth"),
              value: settings.panelWidth,
              bounds: PANEL_SIZE_BOUNDS,
              patch: (next) => ({ panelWidth: next })
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("span", { "aria-hidden": "true", style: SEPARATOR, children: "\xD7" }),
          /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
            NumberInput,
            {
              t,
              field: "panelHeight",
              label: t("settings.panelHeight"),
              value: settings.panelHeight,
              bounds: PANEL_SIZE_BOUNDS,
              patch: (next) => ({ panelHeight: next })
            }
          )
        ] })
      ] })
    ] })
  ] });
}

// src/client/components/SidebarPromptEntry.tsx
var React16 = __toESM(require("react"), 1);
var import_jsx_runtime20 = require("react/jsx-runtime");
function entryStyle(wide) {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: wide ? "flex-start" : "center",
    gap: 4,
    height: wide ? 42 : 28,
    width: wide ? void 0 : 28,
    alignSelf: wide ? "stretch" : void 0,
    marginInline: wide ? -2 : void 0,
    padding: wide ? "0 10px 0 8px" : 0,
    flex: "0 0 auto",
    minWidth: wide ? 0 : void 0,
    overflow: wide ? "hidden" : void 0,
    // 字号不写死：宿主侧栏 .root 是 14px、宿主两行（panelRow）用 `font: inherit` 继承它——
    // 这里写死 12px 曾比 Context Insights / Settings 明显小一号（反馈 2026-09-25）。同款继承。
    // `font` 简写会连带重置 line-height，故必须在它**之后**再显式给 `lineHeight`（React 按对象序应用）。
    font: "inherit",
    lineHeight: wide ? "22px" : void 0,
    color: TOKEN.fg,
    background: "transparent",
    border: wide ? "none" : `1px solid ${TOKEN.border}`,
    borderRadius: 6,
    cursor: "pointer"
  };
}
function SidebarPromptEntry({ t, wide }) {
  const settings = useSettings();
  const [hovered, setHovered] = React16.useState(false);
  if (!settings.showSidebarButton) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(
    "button",
    {
      type: "button",
      style: { ...entryStyle(wide), ...hovered ? { background: TOKEN.hover } : null },
      title: t("sidebar.entry.tip"),
      "aria-label": t("sidebar.entry.title"),
      "aria-haspopup": "dialog",
      onMouseEnter: () => setHovered(true),
      onMouseLeave: () => setHovered(false),
      onClick: () => openManager(),
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(BookIcon, {}),
        wide && /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { children: t("sidebar.entry.title") })
      ]
    }
  );
}
function BookIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("svg", { width: "14", height: "14", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true", style: ICON3, children: [
    /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
      "path",
      {
        d: "M4 5.5C4 4.7 4.7 4 5.5 4H11v15H5.5C4.7 19 4 18.3 4 17.5v-12Z",
        stroke: "currentColor",
        strokeWidth: "1.7",
        strokeLinejoin: "round"
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
      "path",
      {
        d: "M20 5.5C20 4.7 19.3 4 18.5 4H13v15h5.5c.8 0 1.5-.7 1.5-1.5v-12Z",
        stroke: "currentColor",
        strokeWidth: "1.7",
        strokeLinejoin: "round"
      }
    )
  ] });
}
var ICON3 = { display: "block", flex: "0 0 auto" };

// src/client/index.ts
var inject = ["slots", "locale"];
function apply(ctx) {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), "prompt-enhancer: dictionaries");
  const t = ctx.locale.bind(NS);
  ctx.inject(["slots"], (scope2) => {
    scope2.slots.inject(
      "conversation.input.left",
      () => scope2.slots.register(
        { name: "conversation.input.left", id: "prompt-enhancer", order: 10, locale: NS },
        PromptLibraryButton
      )
    );
    scope2.slots.inject(
      "conversation.input.overlay",
      () => scope2.slots.register(
        { name: "conversation.input.overlay", id: "prompt-enhancer-hash", order: 20, locale: NS },
        HashSuggestOverlay
      )
    );
    scope2.slots.inject(
      "conversation.input.left",
      () => scope2.slots.register(
        { name: "conversation.input.left", id: "prompt-enhancer-ai-polish", order: 11, locale: NS },
        AIPolishButton
      )
    );
    scope2.slots.inject(
      "shell.overlay",
      () => scope2.slots.register(
        { name: "shell.overlay", id: "prompt-enhancer", order: 100, locale: NS },
        PromptSurfaceHost
      )
    );
    scope2.slots.inject(
      "sidebar.footer.action",
      () => scope2.slots.register(
        { name: "sidebar.footer.action", id: "prompt-enhancer", order: 100, locale: NS },
        SidebarPromptEntry
      )
    );
    scope2.slots.inject(
      "conversation.input.dock",
      () => scope2.slots.register(
        { name: "conversation.input.dock", id: "prompt-enhancer-recommend", order: 10, locale: NS },
        ContextRecommendations
      )
    );
    scope2.slots.inject(
      "settings.section",
      () => scope2.slots.register(
        { name: "settings.section", id: "prompt-enhancer", order: 30, label: () => t("settings.nav"), locale: NS },
        SettingsSection
      )
    );
  });
  ctx.inject(["uiWorkspace"], (scope2) => {
    setDirectoryCapability(scope2.uiWorkspace ?? null);
    return () => setDirectoryCapability(null);
  });
  ctx.inject(["uiConversation"], (scope2) => {
    setUiConversation(scope2.uiConversation ?? null);
    return () => setUiConversation(null);
  });
  ctx.effect(() => {
    const draftInstanceId = activateDraftInstance();
    if (false) console.log("[prompt-enhancer] client loaded v0.2.0");
    return () => {
      disposeDraftInstance(draftInstanceId);
      if (false) console.log("[prompt-enhancer] client unloaded");
    };
  }, "prompt-enhancer: lifecycle");
  ctx.inject(["configForms"], (scope2) => {
    const forms = scope2.configForms;
    if (forms) return bindSettingsForms(forms);
    setSettingsScope(null);
    return () => setSettingsScope(null);
  });
}
    module.exports = { apply, inject };
    return module.exports;
  }
});

//# sourceMappingURL=client.js.map
