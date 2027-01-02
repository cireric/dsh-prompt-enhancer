/**
 * 面板会话（panel session）：Composer AI 面板的相位、转移、重置与视图。
 *
 * 一个 interface：`reducePanel(state, intent)` → 新 state；`selectPanelView(state)` → 唯一视图。
 * 不触达 React、fetch、DOM，也不认识宿主对象（owner 只作不透明 token 比较）。
 * 独立的起草工作区由 `draft-workspace-host.ts` 自持极简子视图状态（D71）。
 *
 * 设计约束：
 * - **状态按生命周期切片**（request / result / check / template / save），转移只操作切片。
 * - **视图是联合类型**：`report` / `revision` / `template` / `done` / `error` 各自带自己的数据。
 * - **异步命令留在组件**：本模块只处理「已经开始 / 成功 / 失败 / 取消」这些事实。
 */
import type { PromptEnhancerKey } from "./i18n.ts";
import {
  editCheckSession, type CheckEdit, type CheckSession,
} from "./check-revision.ts";
import {
  editTemplateRefinement, type TemplateRefineEdit, type TemplateRefineSession,
} from "./template-refine-session.ts";
import type { TemplateSaveResult } from "./template-save.ts";
import type { PromptCheckFinding } from "../../types.ts";

export type OptimizeMode = "polish" | "check" | "template";
export type CopyTarget = "result" | PromptCheckFinding;
export type CopyFeedback = { readonly target: CopyTarget; readonly label?: "ai.copied" | "ai.copyFail" };

/** 面板相位：只描述「现在在哪」，不描述「有哪些数据」——数据在各自切片里。 */
export type PanelPhase =
  | "closed"
  | "menu"
  | "polishing"
  | "checking"
  | "refining"
  | "check"
  | "refined"
  | "saving"
  | "done"
  | "error";

export interface PanelState {
  readonly panel: {
    readonly phase: PanelPhase;
    readonly copy: CopyFeedback | null;
    readonly fillTarget: string | null;
    readonly draftChanged: boolean;
  };
  /** 一次 AI 请求的发起事实；关闭或重新发起时整片替换。 */
  readonly request: {
    readonly original: string;
    readonly keepVars: boolean;
    readonly errorKey: PromptEnhancerKey | null;
  } | null;
  readonly result: { readonly polished: string; readonly showOriginal: boolean } | null;
  readonly check: { readonly session: CheckSession; readonly owner: unknown } | null;
  readonly template: TemplateRefineSession | null;
  readonly save: TemplateSaveResult | undefined;
}

export type PanelIntent =
  | { readonly type: "open" }
  | { readonly type: "close" }
  | {
      readonly type: "requestStart";
      readonly mode: OptimizeMode;
      readonly snapshot: string;
      readonly keepVars: boolean;
      readonly check?: { readonly session: CheckSession; readonly owner: unknown };
    }
  | { readonly type: "requestFail"; readonly errorKey: PromptEnhancerKey }
  | { readonly type: "requestCancel" }
  | { readonly type: "polishDone"; readonly text: string }
  | { readonly type: "polishEdited"; readonly text: string }
  | { readonly type: "checkAbandoned" }
  | { readonly type: "checkReplaced"; readonly session: CheckSession }
  | { readonly type: "checkEdited"; readonly edit: CheckEdit }
  | { readonly type: "templateCreated"; readonly session: TemplateRefineSession }
  | { readonly type: "templateEdited"; readonly edit: TemplateRefineEdit }
  | { readonly type: "saveStart" }
  | { readonly type: "saveSettled"; readonly result: TemplateSaveResult | undefined }
  | { readonly type: "showOriginal"; readonly value: boolean }
  | { readonly type: "copy"; readonly feedback: CopyFeedback | null }
  | { readonly type: "copyExpired"; readonly pending: CopyFeedback }
  | { readonly type: "copySettled"; readonly pending: CopyFeedback; readonly label: "ai.copied" | "ai.copyFail" }
  | { readonly type: "fillTarget"; readonly value: string | null }
  | { readonly type: "draftChanged"; readonly value: boolean }
  | { readonly type: "error"; readonly errorKey: PromptEnhancerKey }
  | { readonly type: "clearError" };

export function initialPanelState(): PanelState {
  return {
    panel: { phase: "closed", copy: null, fillTarget: null, draftChanged: false },
    request: null,
    result: null,
    check: null,
    template: null,
    save: undefined,
  };
}

function withPhase(state: PanelState, phase: PanelPhase): PanelState {
  return { ...state, panel: { ...state.panel, phase } };
}

function editCheck(state: PanelState, edit: CheckEdit): PanelState {
  if (!state.check) return state;
  return {
    ...state,
    panel: { ...state.panel, phase: "check" },
    check: { ...state.check, session: editCheckSession(state.check.session, edit) },
  };
}

export function reducePanel(state: PanelState, intent: PanelIntent): PanelState {
  switch (intent.type) {
    case "open":
      return state.panel.phase === "closed" ? withPhase(state, "menu") : state;

    case "close":
      return initialPanelState();

    case "requestStart":
      return {
        panel: { phase: intent.mode === "polish" ? "polishing" : intent.mode === "check" ? "checking" : "refining", copy: null, fillTarget: null, draftChanged: false },
        request: { original: intent.mode === "polish" ? intent.snapshot : "", keepVars: intent.keepVars, errorKey: null },
        result: null,
        check: intent.check ?? null,
        template: null,
        save: undefined,
      };

    case "requestFail":
      return {
        ...state,
        panel: { ...state.panel, phase: "error" },
        request: { ...(state.request ?? { original: "", keepVars: false }), errorKey: intent.errorKey },
        check: null,
      };

    case "requestCancel":
      return {
        ...state,
        panel: { ...state.panel, phase: "menu" },
        check: null,
      };

    case "polishDone":
      return {
        ...state,
        panel: { ...state.panel, phase: "done" },
        result: { polished: intent.text, showOriginal: false },
      };

    case "polishEdited":
      return state.result ? { ...state, result: { ...state.result, polished: intent.text } } : state;

    case "checkReplaced":
      return state.check
        ? {
            ...withPhase(state, "check"),
            request: state.request ? { ...state.request, errorKey: null } : null,
            check: { ...state.check, session: intent.session },
          }
        : state;

    case "checkEdited":
      return editCheck(state, intent.edit);

    case "checkAbandoned":
      return { ...withPhase(state, "menu"), check: null };

    case "templateCreated":
      return { ...withPhase(state, "refined"), template: intent.session, save: undefined };

    case "templateEdited":
      return state.template
        ? { ...state, template: editTemplateRefinement(state.template, intent.edit) }
        : state;

    case "saveStart":
      return { ...withPhase(state, "saving"), save: undefined };

    case "saveSettled":
      return { ...withPhase(state, "refined"), save: intent.result ?? undefined };

    case "showOriginal":
      return state.result ? { ...state, result: { ...state.result, showOriginal: intent.value } } : state;

    case "copy":
      return { ...state, panel: { ...state.panel, copy: intent.feedback } };

    case "copyExpired":
      return state.panel.copy === intent.pending
        ? { ...state, panel: { ...state.panel, copy: null } }
        : state;

    case "copySettled":
      return state.panel.copy === intent.pending
        ? { ...state, panel: { ...state.panel, copy: { target: intent.pending.target, label: intent.label } } }
        : state;

    case "fillTarget":
      return { ...state, panel: { ...state.panel, fillTarget: intent.value } };

    case "draftChanged":
      return { ...state, panel: { ...state.panel, draftChanged: intent.value } };

    case "error":
      // 局部错误留在所属视图；只有 requestFail 切到独立错误页。
      return {
        ...state,
        request: { ...(state.request ?? { original: "", keepVars: false }), errorKey: intent.errorKey },
      };

    case "clearError":
      return state.request?.errorKey
        ? { ...state, request: { ...state.request, errorKey: null } }
        : state;
  }
}

export type PanelViewKind = "closed" | "menu" | "working" | "report" | "revision" | "template" | "done" | "error";

export interface PanelView {
  readonly kind: PanelViewKind;
  readonly busyKey: PromptEnhancerKey | null;
  readonly headerAction: "cancel" | "close" | null;
  readonly waiting: boolean;
  readonly reportedCheck?: Extract<CheckSession, { phase: "report" | "generating" }>;
  readonly comparedCheck?: Extract<CheckSession, { phase: "revision" | "confirming" }>;
  readonly checkApproval?: Extract<CheckSession, { phase: "confirming" }>["reviewed"];
  readonly settled: boolean;
  readonly headerKey: PromptEnhancerKey;
  readonly dialogLabelKey: PromptEnhancerKey;
  readonly errorKey: PromptEnhancerKey | null;
  readonly showMenu: boolean;
  readonly showCheck: boolean;
  readonly showCheckReport: boolean;
  readonly showCheckRevision: boolean;
  readonly showRefined: boolean;
  readonly showDraftChanged: boolean;
  readonly showTemplateResult: boolean;
}

/** 视图唯一出口：相位 + 切片 → 屏幕与派生开关。组件不再自己拼集合。 */
export function selectPanelView(state: PanelState): PanelView {
  const phase = state.panel.phase;
  const check = phase === "check" ? state.check?.session : undefined;
  const busyKey: PromptEnhancerKey | null =
    phase === "polishing" ? "ai.polishing"
    : phase === "checking" ? "ai.checking"
    : phase === "refining" ? "ai.refining"
    : phase === "saving" ? "ai.saving"
    : check?.phase === "checking" ? "ai.checking"
    : check?.phase === "generating" ? "ai.checkGenerating"
    : null;

  const headerAction = phase === "saving" || phase === "closed" ? null : busyKey ? "cancel" : "close";
  const reportedCheck = check?.phase === "report" ? check : undefined;
  const comparedCheck = check?.phase === "revision" || check?.phase === "confirming" ? check : undefined;
  const showCheckReport = !!reportedCheck;
  const showCheckRevision = !!comparedCheck;
  const showRefined = phase === "refined" && (state.save === undefined || state.save.kind === "saveFailed");
  const showTemplateResult = phase === "refined";
  const showCheck = busyKey === "ai.checking" || busyKey === "ai.checkGenerating" || showCheckReport;

  const kind: PanelViewKind =
    phase === "closed" ? "closed"
    : phase === "menu" ? "menu"
    : phase === "done" ? "done"
    : phase === "error" ? "error"
    : showCheckReport ? "report"
    : showCheckRevision ? "revision"
    : showTemplateResult ? "template"
    : "working";

  const headerKey: PromptEnhancerKey =
    showCheckRevision ? "ai.checkRevised"
    : showCheck ? "ai.check"
    : phase === "saving" || showRefined ? "ai.refine"
    : "ai.button";

  const dialogLabelKey: PromptEnhancerKey =
    kind === "done" ? "ai.result"
    : phase === "saving" || kind === "template" ? (state.save?.kind === "saved" ? "ai.saved" : "ai.refined")
    : headerKey;

  return {
    kind,
    busyKey,
    headerAction,
    waiting: headerAction === "cancel",
    reportedCheck,
    comparedCheck,
    checkApproval: comparedCheck?.phase === "confirming" ? comparedCheck.reviewed : undefined,
    settled: headerAction === "close",
    headerKey,
    dialogLabelKey,
    errorKey: state.request?.errorKey ?? null,
    showMenu: kind === "menu" || kind === "error",
    showCheck,
    showCheckReport,
    showCheckRevision,
    showRefined,
    showDraftChanged: !busyKey && !showRefined && state.panel.draftChanged,
    showTemplateResult,
  };
}

/** 任意非关闭的屏幕都让浮层显隐跟随设置；关掉按钮后不再占用浮层。 */
export function panelWanted(showButton: boolean, view: PanelView): boolean {
  return showButton && view.kind !== "closed";
}
