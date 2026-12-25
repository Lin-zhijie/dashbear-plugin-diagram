// 桌面父窗口是唯一的宿主 RPC 对端。内层编辑器只走自己的 JSON 消息通道。
const params = new URLSearchParams(location.search);
const instanceId = params.get("instanceId");
export const embedded =
  params.get("mode") === "embedded" && !!instanceId && parent !== window;
// iframe 不继承父页 CSS 变量，首帧使用 URL 主题，之后跟随已校验宿主的事件。
function applyTheme({ theme, accent }: { theme?: string; accent?: string }) {
  if (theme === "light" || theme === "dark")
    document.documentElement.dataset.theme = theme;
  if (accent) document.documentElement.dataset.accent = accent;
}
if (embedded) applyTheme(Object.fromEntries(params));
const protocol = "dashbear-plugin-bridge/v1";
const pending = new Map<
  string,
  { ok: (v: unknown) => void; fail: (e: Error) => void }
>();
let hostOrigin = "";
export type OpenObject = {
  requestId?: string;
  key?: string;
  path?: string;
  kind?: string;
  page?: number;
};
let initialObject: OpenObject | undefined;
let mounted = false;
export function firstObject() {
  mounted = true;
  return initialObject;
}
export function objectKey(payload: OpenObject) {
  if (payload.kind !== undefined && payload.kind !== "diagram") return;
  if (payload.page !== undefined) return;
  if (payload.path !== undefined) {
    if (typeof payload.path !== "string") return;
    const asset = payload.path.replaceAll("\\", "/");
    const key = /^diagrams\/items\/([^/]+)\/(?:diagram\.drawio|variants\/[^/]+\.drawio)$/.exec(asset)?.[1];
    if (!key || (payload.key !== undefined && payload.key !== key)) return;
    return key;
  }
  return typeof payload.key === "string" ? payload.key : undefined;
}
export function reportOpen(request: OpenObject, key?: string, error?: string) {
  if (!embedded || !request.requestId) return;
  const payload = key
    ? { requestId: request.requestId, ok: true, key }
    : { requestId: request.requestId, ok: false, error };
  post({ type: "event", event: "open-object-result", payload });
}
let base = "",
  root = "",
  title = "";
const post = (msg: object) =>
  parent.postMessage(
    { protocol, instanceId, ...msg },
    hostOrigin && hostOrigin !== "null" ? hostOrigin : "*",
  );
let previousContext: string | undefined;
export function reportPage(
  row: (Pick<Row, "title" | "key"> & Partial<Row>) | null,
  detail = "仅引用已保存版本",
  dirty = false,
  selection?: string,
) {
  if (!embedded || !hostOrigin) return;
  const payload = row
    ? {
        key: row.key,
        title: row.actualSha256 ? row.title : "未保存图示",
        path: row.actualSha256
          ? `diagrams/items/${row.key}/diagram.drawio`
          : undefined,
        revision: row.actualSha256,
        dirty,
        detail,
        selection: dirty ? undefined : selection,
      }
    : null;
  const serialized = JSON.stringify(payload);
  if (serialized === previousContext) return;
  previousContext = serialized;
  post({ type: "event", event: "page-context", payload });
}
async function api(path: string, body?: object) {
  const res = await fetch(
    path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}
export const ready = embedded
  ? new Promise<string>((resolve) => {
      window.addEventListener("message", (e) => {
        const d = e.data;
        if (
          e.source !== parent ||
          (hostOrigin && e.origin !== hostOrigin) ||
          d?.protocol !== protocol ||
          d.instanceId !== instanceId
        )
          return;
        if (d.type === "init" || (d.type === "event" && d.event === "theme"))
          applyTheme(d.payload ?? {});
        if (d.type === "init") {
          hostOrigin = e.origin;
          base = d.payload.assetUrlBase + "items/";
          title = d.payload.scope.displayName;
          resolve(title);
        } else if (d.type === "res") {
          const task = pending.get(d.reqId);
          pending.delete(d.reqId);
          if (d.ok) task?.ok(d.result);
          else task?.fail(Error(d.error?.message ?? "宿主调用失败"));
        } else if (d.type === "event" && d.event === "refresh")
          window.dispatchEvent(new Event("gallery-refresh"));
        else if (
          hostOrigin &&
          d.type === "event" &&
          d.event === "open-object"
        ) {
          const request = d.payload ?? {};
          if (!mounted) initialObject = request;
          else window.dispatchEvent(new CustomEvent("gallery-open", { detail: request }));
        }
      });
      post({ type: "ready" });
    })
  : api("/api/state").then((d) => {
      base = d.previewBase;
      root = d.workspaceRoot;
      return root;
    });
function request<T>(method: string, params: object) {
  return new Promise<T>((ok, fail) => {
    const reqId = crypto.randomUUID();
    const timer = setTimeout(() => {
      pending.delete(reqId);
      fail(Error("宿主响应超时，请刷新核对结果"));
    }, 180000);
    pending.set(reqId, {
      ok: (v) => {
        clearTimeout(timer);
        ok(v as T);
      },
      fail: (e) => {
        clearTimeout(timer);
        fail(e);
      },
    });
    post({ type: "req", method, params, reqId });
  });
}
export async function invoke<T = unknown>(
  action: string,
  payload: object = {},
): Promise<T> {
  await ready;
  return embedded
    ? request("invoke", { action, payload })
    : api("/api/bridge/invoke", { workspaceRoot: root, action, payload });
}
export function thumbnail(
  key: string,
  file: "thumb.png" | "preview.png",
  version: string,
) {
  return (
    base +
    encodeURIComponent(key) +
    "/" +
    file +
    "?v=" +
    encodeURIComponent(version)
  );
}
export function openFolder(key: string) {
  return embedded
    ? request("fs.openInOs", { relativePath: "items/" + key })
    : invoke("diagram.openFolder", { key });
}
export function openFile(relativePath: string) {
  if (!embedded) return Promise.resolve();
  return request("host.openFile", { relativePath });
}
export async function switchRoot(dir: string) {
  await api("/api/workspace", { workspaceRoot: dir });
  location.reload();
}

export const labels: Record<string, string> = {
  architecture: "系统架构",
  pipeline: "流程图",
  comparison: "对比分析",
  mechanism: "机制图",
  "hardware-timeline": "硬件时序",
  other: "其他",
};
export type Palette = { id: string; colors: Record<string, string> };
export type Page = {
  density: number | null;
  overlapCount: number;
  dangling: string[];
  longText: string[];
  lowContrast: string[];
  offPalette: string[];
  nodes: number;
  fillCount: number;
};
export type Row = {
  key: string;
  title: string;
  note: string;
  chapter: string;
  updatedAt: string;
  diagramType: string;
  palette: string;
  protected: boolean;
  editedBy: string;
  groups: string[];
  actualSha256: string;
  previewFile?: "thumb.png" | "preview.png" | null;
  previewVersion?: string;
  missing: string[];
  stale: string[];
  variantCount: number;
  check: { pages?: Page[]; error?: string };
  xml?: string;
};
export type WorkspaceSubdir = {
  name: string;
  purpose: string;
  exists: boolean;
};
export type ArtifactWorkspace = {
  pluginId: string;
  kind: string;
  key: string;
  title: string;
  relativeDir: string;
  absoluteDir: string;
  readmePath: string;
  readmeExists: boolean;
  recordPath: string;
  subdirs: WorkspaceSubdir[];
  linkedRunIds: string[];
  recentSummary: string;
  updatedAt: string;
};
