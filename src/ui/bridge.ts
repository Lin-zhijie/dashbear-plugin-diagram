import { connectSideRail } from "@dashbear/ui-tokens/side-rail";

// 桌面父窗口是唯一的宿主 RPC 对端。内层编辑器只走自己的 JSON 消息通道。
const params = new URLSearchParams(location.search);
const instanceId = params.get("instanceId");
export const embedded =
  params.get("mode") === "embedded" && !!instanceId && parent !== window;
export const isInspectorPanel = embedded && params.get("panel") === "inspector";
let hostInspectorEnabled = false;
export function hasHostInspector() {
  return hostInspectorEnabled;
}
export type InspectorSyncPayload = {
  key: string;
  version?: number;
  focus?: boolean;
};
export type InspectorActionPayload =
  | { type: "edit"; key: string }
  | { type: "export"; key: string; variant?: string }
  | { type: "select"; key: string }
  | { type: "close" }
  | { type: "refresh"; key?: string }
  | { type: "dirty"; key: string; dirty: boolean; variant?: string; comparing?: boolean };
let latestInspectorSync: InspectorSyncPayload | undefined;
export function firstInspectorSync() {
  return latestInspectorSync;
}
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
export function sendInspectorSync(payload: InspectorSyncPayload) {
  if (!embedded || !hostOrigin) return;
  post({ type: "event", event: "inspector-sync", payload });
}
export function sendInspectorAction(payload: InspectorActionPayload) {
  if (!embedded || !hostOrigin) return;
  post({ type: "event", event: "inspector-action", payload });
}
export function variantLocation(variant?: string, comparing = false) {
  const label = comparing ? "对照变体" : "变体";
  return variant && /^[\p{L}\p{N}._-]{1,64}$/u.test(variant) ? `${label} ${variant}` : label;
}
let previousContext: string | undefined;
export function reportPage(
  row: (Pick<Row, "title" | "key"> & Partial<Row>) | null,
  detail = "仅引用已保存版本",
  dirty = false,
  selection?: string,
  location = "图示详情",
) {
  if (!embedded || !hostOrigin) return;
  const payload = row
    ? {
        key: row.key,
        title: !row.actualSha256 ? "未保存图示" : /(:\/\/|www\.|@|\\|[\x00-\x1f])/i.test(row.title) ? "图示" : row.title.slice(0, 160),
        location: location.slice(0, 80),
        path: row.actualSha256
          ? `diagrams/items/${row.key}/diagram.drawio`
          : undefined,
        revision: row.actualSha256,
        dirty,
        detail,
        selection: dirty ? undefined : selection,
      }
    : { key: "diagram:view:gallery", title: location };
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
          connectSideRail(d.payload?.sideRailWidth, (width) =>
            post({ type: "event", event: "side-rail-width", payload: { width } }),
          );
          hostInspectorEnabled = Boolean(d.payload?.hostInspector);
          base = d.payload.assetUrlBase + "items/";
          title = d.payload.scope.displayName;
          resolve(title);
        } else if (hostOrigin && d.type === "event" && d.event === "side-rail-width") {
          connectSideRail(d.payload?.width);
        } else if (d.type === "res") {
          const task = pending.get(d.reqId);
          pending.delete(d.reqId);
          if (d.ok) task?.ok(d.result);
          else task?.fail(Error(d.error?.message ?? "宿主调用失败"));
        } else if (d.type === "event" && d.event === "refresh")
          window.dispatchEvent(new Event("gallery-refresh"));
        else if (d.type === "event" && d.event === "inspector-sync") {
          const syncPayload = (d.payload ?? { key: "" }) as InspectorSyncPayload;
          latestInspectorSync = syncPayload;
          window.dispatchEvent(
            new CustomEvent("inspector-sync", { detail: syncPayload }),
          );
        } else if (d.type === "event" && d.event === "inspector-action") {
          window.dispatchEvent(
            new CustomEvent("inspector-action", { detail: d.payload ?? {} }),
          );
        } else if (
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
export function openPluginLink(
  uri: string,
  returnTo?: { label: string; uri: string },
) {
  if (!embedded) return Promise.resolve();
  return request("host.openPluginLink", {
    uri,
    ...(returnTo ? { returnTo } : {}),
  });
}
export async function listBacklinks(): Promise<BacklinkItem[]> {
  if (!embedded) return [];
  await ready;
  try {
    const res = await request<{ items?: BacklinkItem[] }>(
      "host.listPluginBacklinks",
      { targetPluginId: "diagram", targetKind: "diagram" },
    );
    return Array.isArray(res?.items) ? res.items : [];
  } catch {
    return [];
  }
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
export const profileLabels: Record<string, string> = {
  flowchart: "算法流程图 (flowchart)",
  architecture: "系统分层架构 (architecture)",
  microarch: "芯片微架构 (microarch)",
  mechanism: "科研机理与协议 (mechanism)",
  timeline: "并行时序与甘特 (timeline)",
  roadmap: "技术路线与分解 (roadmap)",
  comparison: "基线对照与差量 (comparison)",
  model: "神经网络模型 (model)",
  "exhibition-board": "展厅实景混排展板 (exhibition-board)",
  "survey-mosaic": "现状原图多宫格拼盘 (survey-mosaic)",
};
export const profileShortLabels: Record<string, string> = {
  flowchart: "流程图",
  architecture: "系统架构",
  microarch: "芯片微架构",
  mechanism: "科研机理",
  timeline: "时序甘特",
  roadmap: "技术路线",
  comparison: "基线对照",
  model: "模型张量",
  "exhibition-board": "展厅展板",
  "survey-mosaic": "现状拼盘",
};
export const trackLabels: Record<string, string> = {
  "proposal-clean": "申报书朴素",
  "paper-arch": "顶会架构",
  "journal-mechanism": "顶刊机理",
};
export const profileToDiagramType: Record<string, string> = {
  flowchart: "pipeline",
  architecture: "architecture",
  microarch: "architecture",
  mechanism: "mechanism",
  timeline: "hardware-timeline",
  roadmap: "architecture",
  comparison: "comparison",
  model: "mechanism",
  "exhibition-board": "architecture",
  "survey-mosaic": "comparison",
};
export type ThemeTokens = {
  canvas: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  borderMuted: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryTint: string;
  secondary: string;
  secondaryTint: string;
  accent: string;
  accentTint: string;
  warning: string;
  warningTint: string;
  tagFill: string;
  tagText: string;
  busFill: string;
  busStroke: string;
};
export type Palette = {
  id: string;
  name?: string;
  track?: string;
  description?: string;
  colors: Record<string, string>;
  tokens?: ThemeTokens;
};
export type CheckGate = "pass" | "warn" | "fail";
export type CheckIssue = {
  code: string;
  severity: "error" | "warn" | "info";
  category: string;
  page: number;
  cellIds: string[];
  metric?: number | string;
  threshold?: number | string;
  message: string;
  suggestion: string;
};
export type CheckSummary = {
  errors: number;
  warnings: number;
  infos: number;
  totalEffChars: number;
  maxNodeEffChars: number;
  textDensityPer100kPx: number;
  semanticFillCount: number;
  trueOverlapCount: number;
  flatContainerCount: number;
  whitespaceRatio: number;
  effectiveMinFontPt: number | null;
};
export type Page = {
  density: number | null;
  whitespaceRatio?: number;
  overlapCount: number;
  flatContainerCount?: number;
  dangling: string[];
  longText: string[];
  lowContrast: string[];
  offPalette: string[];
  nodes: number;
  fillCount: number;
  semanticFillCount?: number;
  totalEffChars?: number;
  maxNodeEffChars?: number;
  textDensityPer100kPx?: number;
  primaryFlowCount?: number;
  effectiveMinFontPt?: number | null;
  cardWallRisk?: boolean;
};
export type CheckResult = {
  valid?: boolean;
  gate?: CheckGate;
  profile?: string;
  track?: string;
  targetWidthMm?: number;
  summary?: CheckSummary;
  issues?: CheckIssue[];
  pages?: Page[];
  error?: string;
};
export type TemplateDescriptor = {
  id: string;
  name: string;
  profile: string;
  diagramType: string;
  track: string;
  theme: string;
  defaultTone: string;
  description: string;
};
export type VisualReviewEntry = {
  round: number;
  reviewedAt: string;
  reviewer: string;
  scores: {
    faithfulness: number;
    conciseness: number;
    readability: number;
    aesthetics: number;
  };
  averageScore: number;
  threeSecondScan: boolean;
  textStripTest: boolean;
  grayscaleCheck: boolean;
  verdict: "approve" | "revise";
  notes?: string;
  actionItems?: string[];
};
export type VisualReviewResponse = {
  key: string;
  exists: boolean;
  latestRound?: number;
  readyToDeliver?: boolean;
  stopAdvisory?: string;
  latest?: VisualReviewEntry;
  rounds?: VisualReviewEntry[];
};
export type BacklinkItem = {
  sourcePluginId: string;
  sourcePluginName?: string;
  sourceKind: string;
  sourceKey: string;
  sourceTitle: string;
  sourceUri: string;
  sourceIsLatest?: boolean;
  sourceArchived?: boolean;
  sourceLineageRoot?: string;
  sourceVersionIndex?: number;
  sourceVersionTotal?: number;
  targetPluginId: string;
  targetKind: string;
  targetKey: string;
  targetUri: string;
  role?: string;
  label?: string;
  updatedAt?: string;
};

const CN_DIGIT: Record<string, number> = {
  零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
};
function parseChineseInt(token: string): number | null {
  if (!token) return null;
  if (/^\d+$/.test(token)) return Number(token);
  let total = 0, current = 0, matched = false;
  for (const ch of token) {
    if (Object.hasOwn(CN_DIGIT, ch)) {
      current = CN_DIGIT[ch]!;
      matched = true;
    } else if (ch === "十") {
      total += (current || 1) * 10;
      current = 0;
      matched = true;
    } else if (ch === "百") {
      total += (current || 1) * 100;
      current = 0;
      matched = true;
    } else {
      return null;
    }
  }
  return matched ? total + current : null;
}
export function compareChaptersZh(a: string, b: string): number {
  const norm = (s: string) => {
    const t = (s || "").trim();
    if (!t) return "\uffff";
    return t
      .replace(/第([零〇一二两三四五六七八九十百\d]+)/g, (_, n: string) => {
        const v = parseChineseInt(n);
        return v === null ? `第${n}` : `第${String(v).padStart(4, "0")}`;
      })
      .replace(/(^|[\s·、，,])([零〇一二两三四五六七八九十百]+)([、.\s])/g, (_, pre: string, n: string, post: string) => {
        const v = parseChineseInt(n);
        return v === null ? `${pre}${n}${post}` : `${pre}${String(v).padStart(4, "0")}${post}`;
      })
      .replace(/([课题章节部分篇节表图])([零〇一二两三四五六七八九十百\d]+)/g, (_, head: string, n: string) => {
        const v = parseChineseInt(n);
        return v === null ? `${head}${n}` : `${head}${String(v).padStart(4, "0")}`;
      });
  };
  return norm(a).localeCompare(norm(b), "zh-CN", { numeric: true });
}
export type SuggestedLineage = {
  slot: string;
  label: string;
  keys: string[];
  titles: string[];
};
export type Row = {
  key: string;
  title: string;
  note: string;
  tone?: string;
  profile?: string;
  track?: string;
  chapter: string;
  series?: string;
  supersedes?: string;
  archived?: boolean;
  archivedAt?: string;
  supersededBy?: string[];
  lineage?: string[];
  versionIndex?: number;
  versionTotal?: number;
  isLatest?: boolean;
  variantSources?: Record<
    string,
    { baseSha256?: string; variantSha256: string; rationale?: string }
  >;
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
  check: CheckResult;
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
export type PatternConstraints = {
  targetWidthMm?: number;
  minRenderedFontPt?: number;
  nodeWarn?: number;
  nodeFail?: number;
  totalWarn?: number;
  totalFail?: number;
  fillWarn?: number;
  fillFail?: number;
  maxNesting?: number;
  requirePrimaryFlow?: boolean;
  exemptCardWall?: boolean;
  requirePhotoSlots?: boolean;
  requireSourceAttribution?: boolean;
  requireAspectFixed?: boolean;
  forbidCandyColors?: boolean;
  allowedPaletteFamilies?: string[];
};
export type PatternSummary = {
  id: string;
  scene: string;
  sceneLabel: string;
  category: string;
  categoryLabel: string;
  style: string;
  styleLabel: string;
  title: string;
  summary: string;
  engine: "drawio" | "matplotlib";
  profile: string;
  track: string;
  diagramType: string;
  recommendedTheme: string;
  layoutArchetype: string;
  recommendedPrimitives: string[];
  whenToUse: string[];
  avoidWhen: string[];
  keywords: string[];
  defaultToneExamples: string[];
  templateFile: string;
  previewDataUri?: string;
  source: "builtin" | "user" | "workspace";
  constraints: PatternConstraints;
};
export type PatternDetail = PatternSummary & {
  prompt: string;
  template?: string;
  previewSvg?: string;
  creativeReminder: string;
};
export type PatternSceneMeta = {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  count: number;
};
export type PatternStyleMeta = {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  count: number;
};
export type PatternListResponse = {
  total: number;
  catalogTotal: number;
  scenes: PatternSceneMeta[];
  styles: PatternStyleMeta[];
  categories: Array<{ scene: string; category: string; label: string; styles: string[] }>;
  patterns: PatternSummary[];
  creativeReminder: string;
};
