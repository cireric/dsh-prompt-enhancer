import { DEFAULT_SETTINGS, type PluginSettings } from "../../types.ts";
import { SETTINGS_KEYS, SETTINGS_NAMESPACE, normalizeSettings } from "../../settings-shape.ts";
import { api } from "./api.ts";
import { hooks } from "./react-hooks.ts";
import { reasonOf } from "../../err-text.ts";

/**
 * 宿主设置表单中本插件用到的部分（dsh 0.2.0 `ConfigForm` 的窄面，见
 * ui-settings config-form-types.ts：snapshot.status 为 loading/ready/unavailable，
 * set 返回「宿主是否接受」的 boolean，传输失败才 reject）。
 * 0.1.5 时代的 `SettingsScope.bind` 已随 settings.yaml 机制退役。
 */
export interface ClientSettingsScope {
  getSnapshot(): { status: string; value: unknown };
  subscribe(listener: () => void): () => void;
  set(field: string, value: unknown): Promise<boolean>;
}

/**
 * 条目 id 解析器（注入部署的兜底）：super-injector 的 `loader.create({ name })` 不带 id，
 * loader 给随机 id——而 0.2.0 `SettingsForms` 按 entry.options.id 定位条目，固定用包名短名
 * 当 ns 会写不中（No configurable plugin entry）。解析器经 `configForms.describe()` 遍历
 * 命名空间，按本插件 13 键设置形状（value 的键集 + schema 特征）认出自己，返回真实 ns。
 */
export type SettingsNsResolver = () => string | undefined;

/**
 * 从 describe 视图里找出本插件的 ns：value（或 schema）含全部 13 键的命名空间即本插件。
 * 找不到（settings 页面还没渲染过本条目 / mirror 未就绪）返回 undefined。
 */
export function resolveNsFromDescribe(view: unknown): string | undefined {
  const namespaces = (view as { namespaces?: readonly { ns?: unknown; value?: unknown; schema?: unknown }[] })?.namespaces;
  if (!Array.isArray(namespaces)) return undefined;
  let match: string | undefined;
  for (const row of namespaces) {
    if (typeof row?.ns !== "string") continue;
    const dict = (row.schema as { dict?: Record<string, unknown> } | undefined)?.dict
      ?? (row.value as Record<string, unknown> | undefined);
    if (!dict || typeof dict !== "object") continue;
    const keys = Object.keys(dict);
    if (SETTINGS_KEYS.every((key) => keys.includes(key))) {
      if (row.ns === SETTINGS_NAMESPACE) return row.ns;
      match ??= row.ns;
    }
  }
  return match;
}

let scope: ClientSettingsScope | null = null;
/** 当前 scope 的退订器：换 scope / 注销时释放上一个，不留悬挂观察者。 */
let unsubscribeScope: (() => void) | undefined;
/**
 * 本次「无 scope」缺失期是否已试过降级读。
 *
 * 保证**每期至多一次**：反复消费（`getSettingsSnapshot` / `subscribeSettings` / `updateSettings`）
 * 不会重发，失败也不重试、不轮询。显式的 `setSettingsScope(null)` 是一次状态跃迁（进入新的缺失期），
 * 故它重新武装——否则该触发点在首次尝试之后就永远是死代码。
 */
let fallbackAttempted = false;
/** HTTP 按发起顺序编号；只有成功发布或切换绑定才作废更早的回执。 */
let issued = 0;
let published = 0;
/** 同一缺失期只允许一个在途 PUT，避免宿主提交顺序与调用顺序相反。 */
let writeTail: Promise<void> | undefined;
let snapshot = { value: normalizeSettings(DEFAULT_SETTINGS), ready: false };
const listeners = new Set<() => void>();

function publish(value: unknown, ready: boolean): void {
  snapshot = { value: normalizeSettings(value), ready };
  for (const listener of [...listeners]) listener();
}

function derive(): void {
  const form = scope?.getSnapshot();
  publish(form?.value, form?.status === "ready");
}

function publishFallback(request: number, value: PluginSettings): void {
  if (request <= published) return;
  published = request;
  publish(value, true);
}

/**
 * 无宿主 scope 时的**降级读**（R-P8-1）：发一次尽力而为的 `GET /settings`，成功则经归一化落地并广播。
 *
 * 触发点是**首次消费**与 `setSettingsScope(null)`——**不是模块初始化**：导入期做 I/O 会让任何
 * 只是 import 本模块的进程（单测、smoke 的假 ctx）继承一次网络副作用；而在有 `configForms`
 * 的部署里，表单接管后这次请求的结果也会被丢弃。故改成惰性 + 至多一次。
 *
 * 失败静默回落默认值（只留一条可读 warn），**不重试、不轮询**；且必被 `then` 的拒绝分支接住
 * ——绝不产生未捕获的 rejection。
 */
function readSettingsFallback(): void {
  const request = ++issued;
  api.getSettings().then(
    (value) => publishFallback(request, value),
    (err: unknown) => {
      if (request <= published) return;
      // 只打一行可读原因：这条降级是**预期内**的（smoke 的假 ctx 与无 configForms 的部署都走这里，
      // 计划 §7 要求每次 CI 都走到它），可见后果是界面按默认值显示。倾倒整个 error 对象会让
      // 每次 CI 多出一段堆栈、淹没真正的异常——**不要顺手把 err 整个对象加回来**。
      console.warn(
        "[prompt-enhancer] 无 configForms，降级读取设置失败，已按默认值显示：" +
          (reasonOf(err)),
      );
    },
  );
}

/** 惰性降级读入口：无 scope 且本期尚未试过才发那一次（各消费点与 scope 注销共用）。 */
function tryFallbackRead(): void {
  if (scope !== null || fallbackAttempted) return;
  fallbackAttempted = true;
  readSettingsFallback();
}

/**
 * 条目 id 解析器（`src/client/index.ts` 注入时提供）：set 被拒时用来把「固定 ns 写不中」
 * 换成「describe 里按签名认出的真实 ns」重试一次。
 */
let nsResolver: SettingsNsResolver | undefined;

/** 注入 describe 解析器（与 scope 同生命周期：scope 注销时一并清空）。 */
export function setSettingsNsResolver(resolve: SettingsNsResolver | undefined): void {
  nsResolver = resolve;
}

/**
 * 注入 / 注销宿主设置 scope（由 `src/client/index.ts` 的条件注入调用）。
 *
 * **订阅 scope 是本模块成为「唯一真源」的承重线**（D-P8-2）：宿主镜像每次已提交变更后推一次快照
 * （设置页写、别的标签页写、外部改 settings.yaml 都一样），store 据此换快照并广播给全部消费点。
 * 不订阅就只剩「注入那一刻的一次读」——那正是本任务要消灭的「mount 时读一次」。
 *
 * 注销（`next === null`）时重新武装并补一次降级读。注意**服务缺席**时本回调根本不会被执行
 * （cordis 只在服务就位时调用 `ctx.inject` 的回调），故降级读的真实入口是**首次消费**；这条
 * `null` 跃迁只出现在 inject disposer（服务被运行时撤下 / 插件卸载），保留它是因为服务被撤下后
 * 快照需要重新取一次真值。
 */
export function setSettingsScope(next: ClientSettingsScope | null): void {
  unsubscribeScope?.();
  unsubscribeScope = undefined;
  published = issued;
  writeTail = undefined;
  fallbackAttempted = false;
  scope = next;
  if (next !== null) unsubscribeScope = next.subscribe(derive);
  derive();
  tryFallbackRead();
}

export interface ClientConfigForms {
  get(entryId: string): ClientSettingsScope;
  describe(): {
    getSnapshot(): { view?: unknown };
    subscribe(listener: () => void): () => void;
  };
}

/** Rebind as soon as the host publishes its configurable entries. */
export function bindSettingsForms(forms: ClientConfigForms): () => void {
  const describe = forms.describe();
  let bound: string | undefined;
  const resolve = (): string | undefined => {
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
    setSettingsNsResolver(undefined);
    setSettingsScope(null);
  };
}

/** 当前快照（副本语义：调用方改它不影响 store）。**首次消费**即触发那一次降级读。 */
export function getSettingsSnapshot(): PluginSettings {
  tryFallbackRead();
  return { ...snapshot.value };
}

/**
 * **当前快照是否可信**（P8 二审 I2 的就绪面）：命令式消费者（落库前的淘汰预检、导入后的超限提示）
 * 必须先用它，再决定要不要把快照当成「此刻生效的设置」。
 *
 *   · 有宿主 scope ⇒ 与当前值同一次采样的 `status === "ready"`；
 *   · 无 scope ⇒ 本期已采纳 GET 或 PUT 返回的完整设置。
 *
 * 为什么必须有这一面：淘汰预检此前读到的若是默认值（`maxPromptCount: 300`）而宿主真实上限更低
 * （如 20），`previewEvictions` 会得到空受害者 ⇒ **跳过二次确认** ⇒ 宿主静默淘汰，且不可逆。
 * 改造前那条**宿主设置路由**（`GET /settings`）读失败即抛出（**失败关闭**、可见报错），改造后必须恢复同一
 * 性质——故消费者在不就绪时**抛出**，而不是按默认上限继续。
 *
 * **只服务命令式消费者**：渲染路径**不得**引入「未就绪 null 态」（本里程碑明确移除的设计）。
 *
 * 本函数**不**触发降级读：那一次读由「首次消费」（`getSettingsSnapshot` / `subscribeSettings` /
 * `updateSettings`）触发，否则一个纯粹的就绪查询会变成 I/O 副作用。
 */
export function isSettingsReady(): boolean {
  return snapshot.ready;
}

/** 订阅快照替换（返回退订函数；重复退订安全）。**首次消费**即触发那一次降级读。 */
export function subscribeSettings(listener: () => void): () => void {
  tryFallbackRead();
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** 订阅设置（useState + useEffect(subscribe)，与 ui-state.ts 同形态；本仓库不用 uSES）。 */
export function useSettings(): PluginSettings {
  const { useState, useEffect } = hooks();
  const [value, setValue] = useState<PluginSettings>(getSettingsSnapshot);
  useEffect(() => subscribeSettings(() => setValue(getSettingsSnapshot())), []);
  return value;
}

/**
 * 写设置。有宿主 scope ⇒ 逐字段 `set`（宿主校验 + 广播，写回答折回镜像 ⇒ 本 store 自动换快照）；
 * 无 scope（无 ui-settings 的部署 / smoke 的假 ctx）⇒ 降级为 `PUT /settings` 并本地刷新。
 * 0.2.0 的 `set` 返回「宿主是否接受」：拒绝（false）**抛出**而不是静默返回——设置改了却什么
 * 都没发生，比报错更糟。传输失败本身也 reject，同样抛出（调用方出可读错误）。
 */
export async function updateSettings(patch: Partial<PluginSettings>): Promise<void> {
  tryFallbackRead(); // **首次消费**即触发那一次降级读（与读路径同一入口）
  const entries = Object.entries(patch) as [keyof PluginSettings, unknown][];
  if (entries.length === 0) return;
  if (scope !== null) {
    for (const [key, value] of entries) {
      let accepted = await scope.set(String(key), value);
      if (!accepted && nsResolver) {
        // 首写被拒（典型：注入部署的随机条目 id ⇒ 固定 ns 写不中）⇒ 请代理重新解析 ns
        //（index.ts 侧的 form 代理会调 resolver、换绑到真实条目的 form）后再试一次。
        nsResolver();
        accepted = await scope.set(String(key), value);
      }
      if (!accepted) throw new Error("设置写入被宿主拒绝（字段 " + String(key) + "）");
    }
    return;
  }
  const request = ++issued;
  const write = async () => {
    if (request <= published) throw new Error("设置绑定已变化，未提交写入");
    publishFallback(request, await api.updateSettings(patch));
  };
  // 失败交给原调用方，后续写入仍可继续。换绑后新队列不等待旧请求。
  const pending = writeTail ? writeTail.then(write, write) : write();
  writeTail = pending;
  try {
    await pending;
  } finally {
    if (writeTail === pending) writeTail = undefined;
  }
}
