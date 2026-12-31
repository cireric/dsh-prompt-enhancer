/**
 * 面板会话（panel session）：AI 面板的相位、转移、重置与视图。
 *
 * 一个 interface：`reducePanel(state, intent)` → 新 state；`selectPanelView(state)` → 唯一视图。
 * 不触达 React、fetch、DOM，也不认识宿主对象（owner 只作不透明 token 比较）。
 *
 * 设计约束：
 * - **状态按生命周期切片**（request / result / check / draft / template / save），转移只操作切片；
 *   关闭、新请求、返回起草各自清自己该清的，不再手抄三份字段清单。
 * - **视图是联合类型**：`report` / `revision` / `draft` / `template` 各自带自己的数据，
 *   不再用 `revisedCheck` 这类压缩字符串再由组件二次判断。
 * - **异步命令留在组件**：本模块只处理「已经开始 / 成功 / 失败 / 取消」这些事实。
 */
import type { PromptEnhancerKey } from "./i18n.ts";
import {
  editCheckSession, type CheckEdit, type CheckSession,
} from "./check-revision.ts";
import {
  editDraftSession, projectDraftWorkspaceView,
  type DraftEdit, type DraftSession, type DraftWorkspaceSession, type DraftWorkspaceView,
} from "./draft-session.ts";
import {
  editTemplateRefinement, type TemplateRefineEdit, type TemplateRefineSession,
} from "./template-refine-session.ts";
import type { TemplateSaveResult } from "./template-save.ts";
import type { DraftReplacement } from "./composer-application.ts";
import {
  retryRoundTrip, roundTripOutcome,
  type RoundTrip, type RoundTripActions, type RoundTripSource,
} from "./ai-round-trip.ts";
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
  | "draft"
  | "drafting"
  | "searching"
  | "draftReport"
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
    readonly trip: RoundTrip | null;
    readonly original: string;
    readonly keepVars: boolean;
    readonly errorKey: PromptEnhancerKey | null;
  } | null;
  readonly result: { readonly polished: string; readonly showOriginal: boolean } | null;
  readonly check: { readonly session: CheckSession; readonly owner: unknown } | null;
  readonly draft: { readonly session: DraftSession; readonly replacement: DraftReplacement | null } | null;
  readonly draftWorkspace: DraftWorkspaceSession | null;
  readonly template: TemplateRefineSession | null;
  readonly save: TemplateSaveResult | undefined;
}

export type PanelIntent =
  | { readonly type: "open" }
  | { readonly type: "close" }
  | { readonly type: "backToMenu" }
  | {
      readonly type: "requestStart";
      readonly mode: OptimizeMode;
      readonly source: RoundTripSource;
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
  | { readonly type: "draftStarted"; readonly session: DraftSession }
  | { readonly type: "draftEdited"; readonly edit: DraftEdit }
  | { readonly type: "draftReplaced"; readonly session: DraftSession }
  | { readonly type: "draftAbandoned" }
  | { readonly type: "draftReport" }
  | { readonly type: "draftChecked"; readonly edit: Extract<DraftEdit, { type: "checked" }> }
  | { readonly type: "draftReplacement"; readonly replacement: DraftReplacement | null }
  | { readonly type: "draftGenerating" }
  | { readonly type: "draftSearching" }
  | { readonly type: "draftSettled" }
  | { readonly type: "draftWorkspaceOpen"; readonly workspace: DraftWorkspaceSession }
  | { readonly type: "draftWorkspaceSync"; readonly workspace: DraftWorkspaceSession }
  | { readonly type: "draftWorkspaceChecked"; readonly workspace: DraftWorkspaceSession }
  | { readonly type: "draftWorkspaceHide" }
  | { readonly type: "draftWorkspaceReopen" }
  | { readonly type: "draftWorkspaceSwitch"; readonly workspace: DraftWorkspaceSession | null }
  | { readonly type: "draftWorkspaceClear" }
  | { readonly type: "saveStart" }
  | { readonly type: "saveSettled"; readonly result: TemplateSaveResult | undefined }
  | { readonly type: "showOriginal"; readonly value: boolean }
  | { readonly type: "copy"; readonly feedback: CopyFeedback | null }
  | { readonly type: "copyExpired"; readonly pending: CopyFeedback }
  | { readonly type: "copySettled"; readonly pending: CopyFeedback; readonly label: "ai.copied" | "ai.copyFail" }
  | { readonly type: "fillTarget"; readonly value: string | null }
  | { readonly type: "draftChanged"; readonly value: boolean }
  | { readonly type: "error"; readonly errorKey: PromptEnhancerKey }
  | { readonly type: "clearError" }
  | { readonly type: "backToDraft" };

export function initialPanelState(): PanelState {
  return {
    panel: { phase: "closed", copy: null, fillTarget: null, draftChanged: false },
    request: null,
    result: null,
    check: null,
    draft: null,
    draftWorkspace: null,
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

    case "backToMenu":
      return withPhase(state, "menu");

    case "requestStart": {
      const trip = intent.mode === "polish" ? null : { source: intent.source, operation: intent.mode };
      return {
        panel: { phase: intent.mode === "polish" ? "polishing" : intent.mode === "check" ? "checking" : "refining", copy: null, fillTarget: null, draftChanged: false },
        request: { trip, original: intent.mode === "polish" ? intent.snapshot : "", keepVars: intent.keepVars, errorKey: null },
        result: null,
        check: intent.check ?? null,
        draft: state.draft,
        draftWorkspace: state.draftWorkspace,
        template: null,
        save: undefined,
      };
    }

    case "requestFail":
      return {
        ...state,
        panel: { ...state.panel, phase: "error" },
        request: { ...(state.request ?? { trip: null, original: "", keepVars: false }), errorKey: intent.errorKey },
        check: null,
      };

    case "requestCancel": {
      const destination = state.request?.trip ? roundTripOutcome(state.request.trip, "cancel").destination : "menu";
      return {
        ...state,
        panel: { ...state.panel, phase: destination === "draft" ? "draft" : "menu" },
        check: null,
      };
    }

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

    case "draftStarted":
      return {
        ...state,
        panel: { phase: "draft", copy: null, fillTarget: null, draftChanged: false },
        request: null,
        result: null,
        check: null,
        draft: { session: intent.session, replacement: null },
        draftWorkspace: null,
        template: null,
        save: undefined,
      };

    case "draftEdited":
      return state.draft
        ? { ...state, draft: { ...state.draft, session: editDraftSession(state.draft.session, intent.edit) } }
        : state;

    case "draftReplaced":
      return state.draft
        ? { ...state, draft: { ...state.draft, session: intent.session } }
        : state;

    case "draftAbandoned":
      return {
        ...withPhase(state, "menu"),
        request: state.request ? { ...state.request, errorKey: null } : null,
        draft: null,
      };

    case "draftReport":
      return state.draft?.session.checked || state.draftWorkspace?.checked
        ? withPhase(state, "draftReport")
        : state;

    case "draftChecked":
      return state.draft
        ? {
            ...withPhase(state, "draftReport"),
            draft: { ...state.draft, session: editDraftSession(state.draft.session, intent.edit) },
          }
        : state;

    case "draftReplacement":
      return state.draft
        ? { ...state, draft: { ...state.draft, replacement: intent.replacement } }
        : state;

    case "draftGenerating":
      return {
        ...withPhase(state, "drafting"),
        panel: { ...state.panel, phase: "drafting", copy: null },
        request: state.request ? { ...state.request, errorKey: null } : null,
      };

    case "draftSearching":
      return {
        ...withPhase(state, "searching"),
        request: state.request ? { ...state.request, errorKey: null } : null,
      };

    case "draftSettled":
      return state.draft || state.draftWorkspace ? withPhase(state, "draft") : state;

    case "draftWorkspaceOpen":
      return {
        ...state,
        panel: { phase: "draft", copy: null, fillTarget: null, draftChanged: false },
        request: null,
        result: null,
        check: null,
        draft: null,
        draftWorkspace: intent.workspace,
        template: null,
        save: undefined,
      };

    case "draftWorkspaceSync":
      return { ...state, draftWorkspace: intent.workspace };

    case "draftWorkspaceChecked":
      return {
        ...withPhase(state, "draftReport"),
        request: state.request ? { ...state.request, errorKey: null } : null,
        draftWorkspace: intent.workspace,
      };

    case "draftWorkspaceHide":
      return {
        ...state,
        panel: { ...state.panel, phase: "closed", fillTarget: null, draftChanged: false },
        template: null,
        save: undefined,
      };

    case "draftWorkspaceReopen":
      return state.draftWorkspace ? withPhase(state, "draft") : state;

    case "draftWorkspaceSwitch":
      return {
        ...state,
        panel: { phase: intent.workspace ? "draft" : "menu", copy: null, fillTarget: null, draftChanged: false },
        request: null,
        result: null,
        check: null,
        draft: null,
        draftWorkspace: intent.workspace,
        template: null,
        save: undefined,
      };

    case "draftWorkspaceClear":
      return {
        ...withPhase(state, "menu"),
        request: state.request ? { ...state.request, errorKey: null } : null,
        draftWorkspace: null,
      };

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
        request: { ...(state.request ?? { trip: null, original: "", keepVars: false }), errorKey: intent.errorKey },
      };

    case "clearError":
      return state.request?.errorKey
        ? { ...state, request: { ...state.request, errorKey: null } }
        : state;

    case "backToDraft":
      return {
        ...state,
        panel: { ...state.panel, phase: "draft", copy: null, fillTarget: null, draftChanged: false },
        request: state.request ? { ...state.request, errorKey: null } : null,
        draft: state.draft ? { ...state.draft, replacement: null } : null,
        template: null,
        save: undefined,
      };
  }
}

export type PanelViewKind = "closed" | "menu" | "working" | "report" | "revision" | "draft" | "template" | "done" | "error";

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
  readonly reportOwner?: "composer-check" | "draft-check";
  readonly failureActions?: RoundTripActions;
  readonly failureRetry?: RoundTrip;
  readonly showMenu: boolean;
  readonly showDraft: boolean;
  readonly showCheck: boolean;
  readonly showCheckReport: boolean;
  readonly showCheckRevision: boolean;
  readonly showRefined: boolean;
  readonly showDraftChanged: boolean;
  readonly showTemplateResult: boolean;
  readonly draftView?: DraftWorkspaceView;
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
    : phase === "drafting" ? "ai.draft.generating"
    : phase === "searching" ? "ai.draft.searching"
    : check?.phase === "checking" ? "ai.checking"
    : check?.phase === "generating" ? "ai.checkGenerating"
    : null;

  const headerAction = phase === "saving" || phase === "closed" ? null : busyKey ? "cancel" : "close";
  const reportedCheck = check?.phase === "report" ? check : undefined;
  const comparedCheck = check?.phase === "revision" || check?.phase === "confirming" ? check : undefined;
  const showCheckReport = !!reportedCheck || phase === "draftReport";
  const showCheckRevision = !!comparedCheck;
  const showDraft = phase === "draft" || phase === "drafting" || phase === "searching";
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
    : showDraft ? "draft"
    : showTemplateResult ? "template"
    : "working";

  const failureOutcome = kind === "error" && state.request?.trip ? roundTripOutcome(state.request.trip, "failure") : undefined;
  const failureActions = failureOutcome?.actions;
  const failureRetry = state.request?.trip && failureOutcome
    ? retryRoundTrip(state.request.trip, failureOutcome)
    : undefined;
  const reportOwner = showCheckReport
    ? (phase === "draftReport" ? "draft-check" : "composer-check")
    : undefined;
  const failedTripKey: PromptEnhancerKey = state.request?.trip?.operation === "check" ? "ai.check" : "ai.refine";

  const headerKey: PromptEnhancerKey =
    showCheckRevision ? "ai.checkRevised"
    : phase === "error" && state.request?.trip?.source === "draft" ? failedTripKey
    : showDraft ? "ai.draft.title"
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
    settled: headerAction === "close" && kind !== "draft",
    headerKey,
    dialogLabelKey,
    errorKey: state.request?.errorKey ?? null,
    reportOwner,
    failureActions,
    failureRetry,
    showMenu: kind === "menu" || (kind === "error" && (failureActions?.menu ?? true)),
    showDraft,
    showCheck,
    showCheckReport,
    showCheckRevision,
    showRefined,
    showDraftChanged: !busyKey && !showRefined && state.panel.draftChanged,
    showTemplateResult,
    ...(kind === "draft" && state.draftWorkspace ? { draftView: projectDraftWorkspaceView(state.draftWorkspace) } : {}),
  };
}

/** 任意非关闭的屏幕都让浮层显隐跟随设置；关掉按钮后不再占用浮层。 */
export function panelWanted(showButton: boolean, view: PanelView): boolean {
  return showButton && view.kind !== "closed";
}
