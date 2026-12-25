import { SaxesParser } from "saxes";
import {
  getPalette,
  palettes,
  type ThemeSpec,
  type VisualTrack,
} from "./palettes.js";

export const MAX_XML = 8 * 1024 * 1024;

export const PROFILES = [
  "flowchart",
  "architecture",
  "microarch",
  "mechanism",
  "timeline",
  "roadmap",
  "comparison",
  "model",
  "exhibition-board",
  "survey-mosaic",
] as const;

export type DiagramProfile = (typeof PROFILES)[number];

export type ProfileAlias = DiagramProfile | "flow" | "structure";

export interface ProfileRule {
  profile: DiagramProfile;
  label: string;
  nodeWarn: number;
  nodeFail: number;
  totalWarn: number;
  totalFail: number;
  densityWarn: number;
  densityFail: number;
  fillWarn: number;
  fillFail: number;
  wsMinError: number;
  wsMaxWarn: number;
  maxNesting: number;
  requirePrimaryFlow: boolean;
  exemptCardWall: boolean;
  checkTimelineAxis: boolean;
}

export const PROFILE_RULES: Record<DiagramProfile, ProfileRule> = {
  flowchart: {
    profile: "flowchart",
    label: "算法与工作流程图",
    nodeWarn: 10,
    nodeFail: 16,
    totalWarn: 180,
    totalFail: 280,
    densityWarn: 40,
    densityFail: 60,
    fillWarn: 3,
    fillFail: 4,
    wsMinError: 0.2,
    wsMaxWarn: 0.9,
    maxNesting: 2,
    requirePrimaryFlow: true,
    exemptCardWall: false,
    checkTimelineAxis: false,
  },
  architecture: {
    profile: "architecture",
    label: "系统分层与宏观架构图",
    nodeWarn: 14,
    nodeFail: 20,
    totalWarn: 260,
    totalFail: 400,
    densityWarn: 45,
    densityFail: 65,
    fillWarn: 3,
    fillFail: 5,
    wsMinError: 0.18,
    wsMaxWarn: 0.9,
    maxNesting: 3,
    requirePrimaryFlow: true,
    exemptCardWall: false,
    checkTimelineAxis: false,
  },
  microarch: {
    profile: "microarch",
    label: "芯片与硬件微架构/数据通路图",
    nodeWarn: 10,
    nodeFail: 16,
    totalWarn: 220,
    totalFail: 340,
    densityWarn: 48,
    densityFail: 70,
    fillWarn: 4,
    fillFail: 6,
    wsMinError: 0.12,
    wsMaxWarn: 0.85,
    maxNesting: 3,
    requirePrimaryFlow: true,
    exemptCardWall: false,
    checkTimelineAxis: false,
  },
  mechanism: {
    profile: "mechanism",
    label: "协议交互、科研机理与创新差量图",
    nodeWarn: 12,
    nodeFail: 18,
    totalWarn: 220,
    totalFail: 340,
    densityWarn: 42,
    densityFail: 62,
    fillWarn: 2,
    fillFail: 3,
    wsMinError: 0.2,
    wsMaxWarn: 0.9,
    maxNesting: 3,
    requirePrimaryFlow: true,
    exemptCardWall: false,
    checkTimelineAxis: false,
  },
  timeline: {
    profile: "timeline",
    label: "硬件流水甘特、协议时序与进度演化图",
    nodeWarn: 14,
    nodeFail: 20,
    totalWarn: 260,
    totalFail: 400,
    densityWarn: 48,
    densityFail: 68,
    fillWarn: 4,
    fillFail: 5,
    wsMinError: 0.15,
    wsMaxWarn: 0.9,
    maxNesting: 3,
    requirePrimaryFlow: false,
    exemptCardWall: true,
    checkTimelineAxis: true,
  },
  roadmap: {
    profile: "roadmap",
    label: "申报书技术路线、课题分解与治理图",
    nodeWarn: 12,
    nodeFail: 18,
    totalWarn: 240,
    totalFail: 360,
    densityWarn: 42,
    densityFail: 60,
    fillWarn: 2,
    fillFail: 3,
    wsMinError: 0.2,
    wsMaxWarn: 0.9,
    maxNesting: 3,
    requirePrimaryFlow: true,
    exemptCardWall: false,
    checkTimelineAxis: false,
  },
  comparison: {
    profile: "comparison",
    label: "基线对比、代际演进与方案对照图",
    nodeWarn: 12,
    nodeFail: 18,
    totalWarn: 220,
    totalFail: 340,
    densityWarn: 42,
    densityFail: 62,
    fillWarn: 3,
    fillFail: 4,
    wsMinError: 0.2,
    wsMaxWarn: 0.9,
    maxNesting: 3,
    requirePrimaryFlow: false,
    exemptCardWall: false,
    checkTimelineAxis: false,
  },
  model: {
    profile: "model",
    label: "AI 神经网络、张量流与数学概念图",
    nodeWarn: 8,
    nodeFail: 14,
    totalWarn: 160,
    totalFail: 260,
    densityWarn: 38,
    densityFail: 55,
    fillWarn: 4,
    fillFail: 5,
    wsMinError: 0.22,
    wsMaxWarn: 0.9,
    maxNesting: 3,
    requirePrimaryFlow: true,
    exemptCardWall: false,
    checkTimelineAxis: false,
  },
  "exhibition-board": {
    profile: "exhibition-board",
    label: "展厅级四层实景/硬件混排展板",
    nodeWarn: 14,
    nodeFail: 22,
    totalWarn: 280,
    totalFail: 420,
    densityWarn: 45,
    densityFail: 65,
    fillWarn: 4,
    fillFail: 5,
    wsMinError: 0.14,
    wsMaxWarn: 0.9,
    maxNesting: 3,
    requirePrimaryFlow: false,
    exemptCardWall: true,
    checkTimelineAxis: false,
  },
  "survey-mosaic": {
    profile: "survey-mosaic",
    label: "国内外现状原图多宫格拼盘与实物证据墙",
    nodeWarn: 16,
    nodeFail: 24,
    totalWarn: 280,
    totalFail: 420,
    densityWarn: 48,
    densityFail: 68,
    fillWarn: 3,
    fillFail: 4,
    wsMinError: 0.12,
    wsMaxWarn: 0.9,
    maxNesting: 3,
    requirePrimaryFlow: false,
    exemptCardWall: true,
    checkTimelineAxis: false,
  },
};

export function normalizeProfile(
  raw?: string | null,
  diagramType?: string,
): DiagramProfile {
  if (raw) {
    const k = raw.trim().toLowerCase();
    if (k === "flow") return "flowchart";
    if (k === "structure") return "architecture";
    if ((PROFILES as readonly string[]).includes(k)) return k as DiagramProfile;
    throw Error("未知图类 profile " + raw);
  }
  switch (diagramType) {
    case "pipeline":
      return "flowchart";
    case "comparison":
      return "comparison";
    case "mechanism":
      return "mechanism";
    case "hardware-timeline":
      return "timeline";
    case "architecture":
    case "other":
    default:
      return "architecture";
  }
}

export type IssueCode =
  | "xml-invalid"
  | "invalid-data-uri-semicolon"
  | "raw-html-without-flag"
  | "embedded-image-audit"
  | "fact-forbidden-term"
  | "fact-unresolved-placeholder"
  | "dangling-edge"
  | "true-overlap"
  | "missing-geometry"
  | "prose-wall"
  | "node-text-too-long"
  | "text-density-high"
  | "text-overflow-risk"
  | "card-wall-risk"
  | "no-primary-flow"
  | "too-many-fills"
  | "off-palette"
  | "low-contrast"
  | "font-too-small"
  | "flat-container"
  | "crowded-canvas"
  | "sparse-canvas"
  | "shadow-forbidden"
  | "nesting-too-deep"
  | "missing-timeline-axis";

export interface CheckIssue {
  code: IssueCode;
  severity: "error" | "warn" | "info";
  category: "xml" | "text" | "visual-flow" | "color" | "layout";
  page: number;
  cellIds: string[];
  metric?: number | string;
  threshold?: number | string;
  message: string;
  suggestion: string;
}

export interface PatternConstraintOverlay {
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
}

export interface TopicFactsOverlay {
  canonicalTerms?: Record<string, string>;
  forbiddenTerms?: string[];
  numericAnchors?: Record<string, string | number>;
  placeholders?: string[];
}

export interface CheckOptions {
  profile?: string;
  diagramType?: string;
  track?: VisualTrack;
  targetWidthMm?: number;
  patternConstraints?: PatternConstraintOverlay;
  topicFacts?: TopicFactsOverlay;
}

type Attr = Record<string, string>;
type Cell = {
  a: Attr;
  g?: Attr;
  hasSourcePoint?: boolean;
  hasTargetPoint?: boolean;
};
type Box = {
  id: string;
  parent: string;
  x: number;
  y: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  isContainer: boolean;
  dashbearKind?: string;
  plainText: string;
  lineCount: number;
  fillHex?: string;
};

const MICRO_KINDS = new Set([
  "microGrid",
  "microCell",
  "microFooter",
  "ringBuffer",
  "ringOuter",
  "ringSlot",
  "ringCenter",
  "ringLabel",
  "slotQueue",
  "queueSlot",
  "queueLabel",
  "bitmapGrid",
  "bitmapCell",
  "bitmapLabel",
  "muxTrapezoid",
  "systemBus",
  "ratioBar",
  "ratioSegment",
  "ratioTitle",
  "stepBadge",
  "lockBadge",
  "photoSlot",
  "imageEmbedFrame",
  "imageAnchor",
  "imageFrameLabel",
  "verticalSpineBanner",
  "semanticFeatureRail",
  "semanticRailTag",
]);

const MICRO_SUB_CELLS = new Set([
  "microCell",
  "microFooter",
  "ringOuter",
  "ringSlot",
  "ringCenter",
  "ringLabel",
  "queueSlot",
  "queueLabel",
  "bitmapCell",
  "bitmapLabel",
  "ratioSegment",
  "ratioTitle",
  "stepBadge",
  "floatingTag",
  "imageAnchor",
  "imageFrameLabel",
  "semanticRailTag",
]);

const INVALID_DATA_URI_SEMICOLON_RE = /image\s*=\s*data:image\/[^;\s,]+;base64,/i;

// 仅接收未压缩的 draw.io 文件或单页模型，拒绝 DTD。保留对象包装器上的 id 与 label，并捕获自由线端点。
export function parseXml(xml: string) {
  if (Buffer.byteLength(xml) > MAX_XML)
    throw Error("XML 超过 8 MiB，请拆分页面或移除内嵌位图");
  const pages: Cell[][] = [],
    stack: string[] = [],
    wrap: Attr[] = [];
  let cell: Cell | undefined,
    page: Cell[] | undefined,
    inGeometry = false,
    count = 0,
    models = 0;
  const parser = new SaxesParser();
  parser.on("doctype", () => {
    throw Error("禁止 XML DTD");
  });
  parser.on("opentag", ({ name, attributes: a }) => {
    const parent = stack.at(-1);
    if (stack.length > 100) throw Error("XML 层级过深");
    if (!parent && !["mxfile", "mxGraphModel"].includes(name))
      throw Error("需要 mxfile 或 mxGraphModel");
    if (
      (parent === "mxfile" && name !== "diagram") ||
      (parent === "diagram" && name !== "mxGraphModel")
    )
      throw Error("需要未压缩 diagram / mxGraphModel");
    if (name === "diagram") {
      count++;
      models = 0;
      if (parent !== "mxfile") throw Error("diagram 层级错误");
    }
    if (name === "mxGraphModel") {
      if (parent && parent !== "diagram") throw Error("模型层级错误");
      if (++models !== 1) throw Error("每页只能包含一个 mxGraphModel");
      page = [];
      pages.push(page);
    }
    if (name === "mxCell" && page) {
      if (parent !== "root" && stack.at(-2) !== "root")
        throw Error("单元必须位于 root 或其对象内");
      const owner = parent === "root" ? {} : wrap.at(-1);
      cell = {
        a: {
          ...a,
          id: owner?.id ?? a.id,
          value: owner?.label ?? a.value ?? "",
        },
      };
      if (!cell.a.id) throw Error("mxCell 缺少 id");
      if (page.length >= 5000) throw Error("单页超过 5000 个单元，请拆页");
      page.push(cell);
    }
    if (name === "mxGeometry" && cell) {
      cell.g = a;
      inGeometry = true;
    }
    if (name === "mxPoint" && cell && inGeometry) {
      if (a.as === "sourcePoint") cell.hasSourcePoint = true;
      if (a.as === "targetPoint") cell.hasTargetPoint = true;
    }
    stack.push(name);
    wrap.push(a);
  });
  parser.on("text", (s) => {
    if (stack.at(-1) === "diagram" && s.trim())
      throw Error("需要未压缩 XML，请关闭 draw.io 压缩");
  });
  parser.on("closetag", ({ name }) => {
    if (name === "diagram" && models !== 1)
      throw Error("每页需要一个未压缩 mxGraphModel");
    if (name === "mxGeometry") inGeometry = false;
    if (name === "mxCell") {
      cell = undefined;
      inGeometry = false;
    }
    if (name === "mxGraphModel") {
      if (
        !page?.length ||
        !page.some((c) => c.a.id === "0") ||
        new Set(page.map((c) => c.a.id)).size !== page.length
      )
        throw Error("模型缺少根单元或存在重复 ID");
      page = undefined;
    }
    stack.pop();
    wrap.pop();
  });
  parser.write(xml).close();
  if (!pages.length || (count && count !== pages.length))
    throw Error("每页需要一个未压缩 mxGraphModel");
  return pages;
}

// x 扫描线对每条竖带合并 y 区间，重叠只计一次。
function unionArea(boxes: { x: number; y: number; right: number; bottom: number }[]) {
  if (!boxes.length) return { area: 0, canvas: 0, width: 0, height: 0 };
  const xs = [...new Set(boxes.flatMap((b) => [b.x, b.right]))].sort(
    (a, b) => a - b,
  );
  const sorted = boxes.slice().sort((a, b) => a.y - b.y);
  const width = xs.at(-1)! - xs[0];
  const height = Math.max(...boxes.map((b) => b.bottom)) - sorted[0].y;
  const canvas = width * height;
  let area = 0;
  for (let i = 1; i < xs.length; i++) {
    let last = -Infinity;
    for (const b of sorted)
      if (b.x < xs[i] && b.right >= xs[i] && b.bottom > last) {
        area += (xs[i] - xs[i - 1]) * (b.bottom - Math.max(last, b.y));
        last = b.bottom;
      }
  }
  return { area, canvas, width, height };
}

// WCAG 相对亮度
export function contrast(a: string, b: string) {
  function lum(hex: string) {
    return [1, 3, 5].reduce((sum, i, k) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return (
        sum +
        [0.2126, 0.7152, 0.0722][k] *
          (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
      );
    }, 0);
  }
  const x = lum(a),
    y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function normalizeHex(raw?: string): string | undefined {
  if (!raw) return undefined;
  const s = raw.trim().toUpperCase();
  if (s === "WHITE") return "#FFFFFF";
  if (s === "BLACK") return "#000000";
  if (/^#[0-9A-F]{6}$/.test(s)) return s;
  if (/^#[0-9A-F]{3}$/.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  }
  return undefined;
}

function parseStyle(raw?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw) return out;
  for (const seg of raw.split(";")) {
    if (!seg) continue;
    const eq = seg.indexOf("=");
    if (eq === -1) out[seg] = "1";
    else out[seg.slice(0, eq)] = seg.slice(eq + 1);
  }
  return out;
}

function extractInlineFontColor(htmlValue: string): string | undefined {
  const styleMatch = htmlValue.match(
    /(?:^|[;"'\s])color\s*:\s*(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3}|white|black)/i,
  );
  if (styleMatch) return normalizeHex(styleMatch[1]);
  const fontTag = htmlValue.match(
    /<font[^>]*\bcolor\s*=\s*["']?(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3}|white|black)["']?/i,
  );
  if (fontTag) return normalizeHex(fontTag[1]);
  return undefined;
}

function extractInlineFontSizes(htmlValue: string): number[] {
  const sizes: number[] = [];
  for (const m of htmlValue.matchAll(/font-size\s*:\s*(\d+(?:\.\d+)?)\s*(px|pt)?/gi)) {
    const v = Number(m[1]);
    if (Number.isFinite(v) && v > 0) {
      sizes.push(m[2]?.toLowerCase() === "pt" ? v * (4 / 3) : v);
    }
  }
  return sizes;
}

function stripHtmlLines(raw: string): { plain: string; lines: string[] } {
  const withBreaks = raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(div|p|li|tr)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'");
  const lines = withBreaks
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return { plain: lines.join(" ").trim(), lines };
}

function isNeutralLightFill(hex: string): boolean {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const spread = Math.max(r, g, b) - Math.min(r, g, b);
  const avg = (r + g + b) / 3;
  return spread <= 22 && avg >= 215;
}

function semanticFillBucket(hex: string, theme: ThemeSpec): string | null {
  const u = hex.toUpperCase();
  if (
    u === "#FFFFFF" ||
    u === theme.tokens.canvas ||
    u === theme.tokens.surface ||
    u === theme.tokens.surfaceAlt ||
    u === theme.tokens.tagFill ||
    u === theme.tokens.busFill ||
    isNeutralLightFill(u)
  ) {
    return null;
  }
  if (u === theme.tokens.primary || u === theme.tokens.primaryTint) return "theme:primary";
  if (u === theme.tokens.secondary || u === theme.tokens.secondaryTint) return "theme:secondary";
  if (u === theme.tokens.accent || u === theme.tokens.accentTint) return "theme:accent";
  if (u === theme.tokens.warning || u === theme.tokens.warningTint) return "theme:warning";
  return u;
}

function wraps(outer: Box, inner: Box, tol = 2): boolean {
  return (
    outer.x <= inner.x + tol &&
    outer.y <= inner.y + tol &&
    outer.right >= inner.right - tol &&
    outer.bottom >= inner.bottom - tol
  );
}

function inspect(
  page: Cell[],
  pageIndex: number,
  theme: ThemeSpec,
  rule: ProfileRule,
  targetWidthMm: number,
  track: VisualTrack,
  minRenderedFontPt?: number,
) {
  const byId = new Map(page.map((c) => [c.a.id, c]));
  const stylesById = new Map(page.map((c) => [c.a.id, parseStyle(c.a.style)]));
  const childCountById = new Map<string, number>();
  for (const c of page) {
    if (c.a.parent && c.a.visible !== "0") {
      childCountById.set(c.a.parent, (childCountById.get(c.a.parent) ?? 0) + 1);
    }
  }

  const boxes: Box[] = [];
  const boxById = new Map<string, Box>();
  const dangling: string[] = [];
  const freeLines: string[] = [];
  const longText: string[] = [];
  const overlongNodes: { id: string; effChars: number; severity: "warn" | "error" }[] = [];
  const proseWallNodes: string[] = [];
  const textOverflowRisks: string[] = [];
  const missingGeometry: string[] = [];
  const shadowCells: string[] = [];
  const fontTooSmallCells: string[] = [];
  const fontSlightlySmallCells: string[] = [];
  const imageNodes: string[] = [];
  const invalidDataUriCells: string[] = [];
  const fontWarnThresholdPt =
    minRenderedFontPt && minRenderedFontPt > 0
      ? minRenderedFontPt
      : track === "proposal-clean"
        ? 8
        : 6;
  const fontErrThresholdPt =
    minRenderedFontPt && minRenderedFontPt > 0
      ? Math.max(6, Math.round((minRenderedFontPt - 1) * 10) / 10)
      : track === "proposal-clean"
        ? 7
        : 6;
  const used = new Set<string>();
  const rawFills = new Set<string>();
  const semanticFills = new Set<string>();
  const allowed = new Set(theme.allowedColors);
  const fontSizes = new Set<number>();

  let minFontSize: number | null = null;
  let edgeCount = 0;
  let primaryFlowCount = 0;
  let blockOrBusCount = 0;
  let microstructureCount = 0;
  let trueContainerCount = 0;
  let maxNestingDepth = 0;
  let totalEffChars = 0;
  let maxNodeEffChars = 0;
  let contentLeafCount = 0;
  let roundedContentLeafCount = 0;
  let contentLeafEffSum = 0;
  let hasTimelineSignals = false;
  const arrowSignatures = new Set<string>();

  const textStats: {
    id: string;
    words: number;
    han: number;
    effChars: number;
    contrast: number | null;
    fontSize: number | null;
  }[] = [];

  function ancestors(id: string): Set<string> {
    const out = new Set<string>();
    let cur = byId.get(id)?.a.parent;
    while (cur && !out.has(cur) && out.size < 100) {
      out.add(cur);
      cur = byId.get(cur)?.a.parent;
    }
    return out;
  }

  function nestingDepth(cell: Cell): number {
    let depth = 0;
    let cur = byId.get(cell.a.parent);
    const seen = new Set<string>([cell.a.id]);
    while (cur && !seen.has(cur.a.id) && seen.size < 100) {
      seen.add(cur.a.id);
      if (cur.a.vertex === "1") {
        const k = stylesById.get(cur.a.id)?.dashbearKind;
        if (!k || !MICRO_KINDS.has(k)) depth++;
      }
      cur = byId.get(cur.a.parent);
    }
    return depth;
  }

  function position(c: Cell) {
    let x = 0,
      y = 0,
      current: Cell | undefined = c;
    const seen = new Set<string>();
    while (current) {
      const { a, g } = current;
      if (seen.has(a.id) || seen.size > 100)
        throw Error("父链循环或过深 " + a.id);
      seen.add(a.id);
      if (a.visible === "0" || (current !== c && a.collapsed === "1"))
        return null;
      const parent: Cell | undefined = byId.get(a.parent);
      x +=
        Number(g?.x ?? 0) *
        (g?.relative === "1" ? Number(parent?.g?.width ?? 1) : 1);
      y +=
        Number(g?.y ?? 0) *
        (g?.relative === "1" ? Number(parent?.g?.height ?? 1) : 1);
      current = parent;
    }
    return { x, y };
  }

  // 第一遍：收集所有可见节点绝对几何，供背景继承与容器判定使用。
  const visibleCells: { cell: Cell; pos: { x: number; y: number } }[] = [];
  for (const c of page) {
    const p = position(c);
    if (!p) continue;
    visibleCells.push({ cell: c, pos: p });
    const { a, g } = c;
    if (a.vertex !== "1") continue;
    const style = stylesById.get(a.id)!;
    const w = Number(g?.width);
    const h = Number(g?.height);
    if (![p.x, p.y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) {
      missingGeometry.push(a.id);
      continue;
    }
    const { plain, lines } = stripHtmlLines(a.value ?? "");
    const isContainer =
      style.container === "1" || (childCountById.get(a.id) ?? 0) > 0;
    const fillHex = normalizeHex(style.fillColor);
    const box: Box = {
      id: a.id,
      parent: a.parent ?? "1",
      x: p.x,
      y: p.y,
      right: p.x + w,
      bottom: p.y + h,
      width: w,
      height: h,
      isContainer,
      dashbearKind: style.dashbearKind,
      plainText: plain,
      lineCount: lines.length,
      fillHex,
    };
    boxes.push(box);
    boxById.set(a.id, box);
    if (style.container === "1" && !MICRO_KINDS.has(style.dashbearKind ?? "")) {
      trueContainerCount++;
    }
    if (MICRO_KINDS.has(style.dashbearKind ?? "")) {
      microstructureCount++;
    }
  }

  // 全局绝对坐标重叠判定：区分祖先嵌套 / 平铺背景容器 vs 真实破坏性碰撞（含跨容器）。
  const ancestorCache = new Map<string, Set<string>>();
  for (const b of boxes) ancestorCache.set(b.id, ancestors(b.id));

  const flatContainerSet = new Set<string>();
  const flatContainers: string[] = [];
  const trueOverlaps: string[][] = [];
  let trueOverlapCount = 0;

  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    const ancA = ancestorCache.get(a.id)!;
    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j];
      const ancB = ancestorCache.get(b.id)!;
      if (ancA.has(b.id) || ancB.has(a.id)) continue;
      if (
        !(
          a.x < b.right &&
          a.right > b.x &&
          a.y < b.bottom &&
          a.bottom > b.y
        )
      ) {
        continue;
      }
      const areaA = a.width * a.height;
      const areaB = b.width * b.height;
      // 微结构内部合法背景（如 ringOuter 包裹 ringSlot/ringCenter）不报平铺容器也不报重叠
      if (
        a.parent === b.parent &&
        (a.dashbearKind === "ringOuter" || b.dashbearKind === "ringOuter")
      ) {
        continue;
      }
      // 判断是否为非嵌套背景容器包裹
      if (
        !a.isContainer &&
        wraps(a, b) &&
        areaA >= areaB * 1.8 &&
        (a.plainText === "" || a.lineCount <= 1)
      ) {
        if (!flatContainerSet.has(a.id)) {
          flatContainerSet.add(a.id);
          flatContainers.push(a.id);
        }
        continue;
      }
      if (
        !b.isContainer &&
        wraps(b, a) &&
        areaB >= areaA * 1.8 &&
        (b.plainText === "" || b.lineCount <= 1)
      ) {
        if (!flatContainerSet.has(b.id)) {
          flatContainerSet.add(b.id);
          flatContainers.push(b.id);
        }
        continue;
      }
      trueOverlapCount++;
      if (trueOverlaps.length < 100) trueOverlaps.push([a.id, b.id]);
    }
  }

  function resolveEffectiveBackground(cellId: string): string {
    let cur = byId.get(cellId);
    const seen = new Set<string>();
    while (cur && !seen.has(cur.a.id) && seen.size < 100) {
      seen.add(cur.a.id);
      const st = stylesById.get(cur.a.id);
      const hex = normalizeHex(st?.fillColor);
      if (hex && st?.fillColor?.toLowerCase() !== "none") return hex;
      cur = byId.get(cur.a.parent);
    }
    const selfBox = boxById.get(cellId);
    if (selfBox) {
      let bestBg: { area: number; hex: string } | null = null;
      for (const fid of flatContainers) {
        const fb = boxById.get(fid);
        if (fb && fb.fillHex && wraps(fb, selfBox)) {
          const area = fb.width * fb.height;
          if (!bestBg || area < bestBg.area) bestBg = { area, hex: fb.fillHex };
        }
      }
      if (bestBg) return bestBg.hex;
    }
    return theme.tokens.canvas;
  }

  const allGeom = unionArea(boxes);
  const leafBoxes = boxes.filter(
    (b) =>
      !flatContainerSet.has(b.id) &&
      !b.isContainer &&
      b.dashbearKind !== "domainZone",
  );
  const leafGeom = unionArea(leafBoxes);
  const whitespaceRatio =
    allGeom.canvas > 0
      ? Math.max(0, Math.min(1, 1 - leafGeom.area / allGeom.canvas))
      : 1;

  // 目标印刷宽度的像素→物理点换算系数（不放大超过 96dpi 基准 0.75 pt/px）
  const targetPtWidth = (targetWidthMm * 72) / 25.4;
  const ptPerPx =
    allGeom.width > 0
      ? Math.min(0.75, targetPtWidth / allGeom.width)
      : 0.75;

  const rawHtmlWithoutFlagCells: string[] = [];
  const embeddedImgMissingAspect: string[] = [];
  const embeddedImgOversize: Array<{ id: string; bytes: number }> = [];
  const embeddedImgLowDpi: Array<{ id: string; dpi: number }> = [];
  const RAW_HTML_TAG_RE = /<(?:br\s*\/?|\/?(?:b|i|u|font|div|span|p|sub|sup|strong|em)\b[^>]*?)>/i;
  const DATA_IMG_B64_RE = /(?:^|;)image=data:image\/(png|jpe?g|webp),([A-Za-z0-9+/=_-]+)/i;
  const MAX_EMBED_IMAGE_BYTES = Math.round(1.8 * 1024 * 1024);

  // 第二遍：检查连线、颜色、对比度、文字纪律、字号与视觉层级
  for (const { cell } of visibleCells) {
    const { a } = cell;
    const style = stylesById.get(a.id)!;

    if (style.shadow === "1") shadowCells.push(a.id);

    // 硬检查：value 中出现 <br/> / <b> / <font> 等 HTML 标签但 style 缺少 html=1 会把字面标签直接印到成品图上
    if (a.value && RAW_HTML_TAG_RE.test(a.value) && style.html !== "1") {
      rawHtmlWithoutFlagCells.push(a.id);
    }

    // 硬检查：draw.io style 语法以分号分隔，data:image/png;base64, 会被截断导致图片不显示
    if (INVALID_DATA_URI_SEMICOLON_RE.test(a.style ?? "")) {
      invalidDataUriCells.push(a.id);
    }
    const isImageNode = a.vertex === "1" && style.shape === "image";
    if (isImageNode) {
      imageNodes.push(a.id);
      const dataMatch = DATA_IMG_B64_RE.exec(a.style ?? "");
      if (dataMatch) {
        if (style.aspect !== "fixed") {
          embeddedImgMissingAspect.push(a.id);
        }
        try {
          const buf = Buffer.from(dataMatch[2]!, "base64");
          if (buf.length > MAX_EMBED_IMAGE_BYTES) {
            embeddedImgOversize.push({ id: a.id, bytes: buf.length });
          }
          // 读取 PNG IHDR 真实像素宽高，按目标印刷栏宽估算等效印刷 DPI
          if (
            dataMatch[1]!.toLowerCase() === "png" &&
            buf.length >= 24 &&
            buf.toString("ascii", 12, 16) === "IHDR"
          ) {
            const pngW = buf.readUInt32BE(16);
            const box = boxById.get(a.id);
            // 仅对真实内嵌位图（≥64px 宽，排除 1x1 / 16x16 模板占位像素）检查印刷 DPI
            if (pngW >= 64 && box && box.width > 0 && allGeom.width > 0) {
              const renderedInches = (box.width / allGeom.width) * (targetWidthMm / 25.4);
              if (renderedInches > 0.25) {
                const effDpi = Math.round(pngW / renderedInches);
                if (effDpi < 150) {
                  embeddedImgLowDpi.push({ id: a.id, dpi: effDpi });
                }
              }
            }
          }
        } catch {}
      }
    }

    if (a.edge === "1") {
      edgeCount++;
      const hasValidSrc =
        (!!a.source && byId.has(a.source)) || !!cell.hasSourcePoint;
      const hasValidTgt =
        (!!a.target && byId.has(a.target)) || !!cell.hasTargetPoint;
      if (!a.source && !a.target && cell.hasSourcePoint && cell.hasTargetPoint) {
        freeLines.push(a.id);
      } else if (!hasValidSrc || !hasValidTgt) {
        dangling.push(a.id);
      }
      const shape = style.shape ?? "";
      const sw = Number(style.strokeWidth ?? 1);
      if (
        ["flexArrow", "singleArrow", "doubleArrow"].includes(shape) ||
        style.dashbearKind === "blockArrow"
      ) {
        primaryFlowCount++;
        blockOrBusCount++;
      } else if (sw >= 2) {
        primaryFlowCount++;
      }
      arrowSignatures.add(
        `${shape || "line"}|${sw >= 2 ? "thick" : "thin"}|${style.dashed === "1" ? "dashed" : "solid"}`,
      );
    }

    if (a.vertex !== "1" && a.edge !== "1") continue;

    const recordHex = (key: string) => {
      const v = normalizeHex(style[key]);
      if (v) used.add(v);
      return v;
    };
    const fill = recordHex("fillColor");
    const styleFont = recordHex("fontColor");
    recordHex("strokeColor");

    if (a.vertex === "1") {
      if (
        ["flexArrow", "singleArrow", "doubleArrow"].includes(style.shape ?? "") ||
        ["blockArrow", "systemBus", "driverBand"].includes(
          style.dashbearKind ?? "",
        )
      ) {
        primaryFlowCount++;
        blockOrBusCount++;
      }
      if (
        fill &&
        fill !== theme.tokens.surface &&
        fill !== "#FFFFFF"
      ) {
        rawFills.add(fill);
      }
      if (fill) {
        const bucket = semanticFillBucket(fill, theme);
        if (bucket) semanticFills.add(bucket);
      }
      const d = nestingDepth(cell);
      if (d > maxNestingDepth) maxNestingDepth = d;
    }

    const rawVal = a.value ?? "";
    const { plain, lines } = stripHtmlLines(rawVal);

    if (plain) {
      if (
        /^(T\d|M\d|Q\d|Phase|Stage|Cycle|Step|月|周|阶段|周期|\d+\s*(ns|us|μs|ms|s|月|年))/i.test(
          plain,
        ) ||
        /(时间轴|周期|阶段|Milestone|Timeline|Gantt|Stage|Phase|Cycle)/i.test(plain)
      ) {
        hasTimelineSignals = true;
      }

      const han = plain.match(/\p{Script=Han}/gu)?.length ?? 0;
      const words = plain.match(/[a-z]+(?:[-'][a-z]+)*/gi)?.length ?? 0;
      const effChars = Math.round((han + words * 1.5) * 10) / 10;
      totalEffChars += effChars;

      const box = boxById.get(a.id);
      const isZoneWrapper =
        !!box &&
        (box.isContainer || flatContainerSet.has(a.id)) &&
        !MICRO_KINDS.has(style.dashbearKind ?? "");
      const isMicroSub = MICRO_SUB_CELLS.has(style.dashbearKind ?? "");

      if (a.vertex === "1" && !isZoneWrapper && !isMicroSub) {
        if (effChars > maxNodeEffChars) maxNodeEffChars = effChars;
        contentLeafCount++;
        contentLeafEffSum += effChars;
        if (style.rounded === "1") roundedContentLeafCount++;
      }

      // 字号收集（style.fontSize + HTML 内联 font-size）
      const cellFontSizes: number[] = [];
      if (style.fontSize && Number.isFinite(Number(style.fontSize))) {
        cellFontSizes.push(Number(style.fontSize));
      }
      cellFontSizes.push(...extractInlineFontSizes(rawVal));
      const effectiveCellFont = cellFontSizes.length
        ? Math.min(...cellFontSizes)
        : 12;
      fontSizes.add(Math.round(effectiveCellFont));
      if (minFontSize === null || effectiveCellFont < minFontSize) {
        minFontSize = effectiveCellFont;
      }
      const effFontPt = effectiveCellFont * ptPerPx;
      if (effFontPt < fontErrThresholdPt) {
        fontTooSmallCells.push(a.id);
      } else if (effFontPt < fontWarnThresholdPt) {
        fontSlightlySmallCells.push(a.id);
      }

      // 对比度（支持 HTML 内联色 + 父链/背景容器色继承）
      const inlineColor = extractInlineFontColor(rawVal);
      if (inlineColor) used.add(inlineColor);
      const effectiveFont = inlineColor ?? styleFont;
      const effectiveBg =
        a.vertex === "1" ? resolveEffectiveBackground(a.id) : theme.tokens.canvas;
      const cRatio =
        effectiveFont && effectiveBg && (fill || inlineColor || styleFont)
          ? contrast(effectiveBg, effectiveFont)
          : null;

      // 单框超长与散文/清单墙检测
      const nodeFail = isZoneWrapper ? rule.nodeFail + 6 : rule.nodeFail;
      const nodeWarn = isZoneWrapper ? rule.nodeWarn + 4 : rule.nodeWarn;
      if (han > 25 || words > 18 || effChars > nodeFail) {
        longText.push(a.id);
      }
      if (a.vertex === "1" && !isMicroSub) {
        if (effChars > nodeFail) {
          overlongNodes.push({ id: a.id, effChars, severity: "error" });
        } else if (effChars > nodeWarn) {
          overlongNodes.push({ id: a.id, effChars, severity: "warn" });
        }

        // 盒内散文/清单墙：句号/分号长句、>=3 个项目符号、>=4 行
        const bulletMatches =
          rawVal.match(/[•·▪●]|(?:^|[\s>])[-*]\s|[①②③④⑤⑥⑦⑧⑨]/g)?.length ?? 0;
        const hasProsePunct = /[。；]/.test(plain) || (plain.length > 42 && /\.\s+[A-Z]/.test(plain));
        if (hasProsePunct || bulletMatches >= 3 || lines.length >= 4) {
          proseWallNodes.push(a.id);
        }

        // 文本溢出估算
        if (box && !isZoneWrapper && effChars >= 6 && box.height >= 16) {
          const usableW = Math.max(24, box.width - 10);
          const avgCharW = effectiveCellFont * 0.78;
          let estLines = 0;
          for (const ln of lines) {
            const lnHan = ln.match(/\p{Script=Han}/gu)?.length ?? 0;
            const lnOther = Math.max(0, ln.length - lnHan);
            const pxW = lnHan * effectiveCellFont * 1.02 + lnOther * avgCharW * 0.65;
            estLines += Math.max(1, Math.ceil(pxW / usableW));
          }
          const estH = estLines * effectiveCellFont * 1.32 + 6;
          if (estH > box.height * 1.25) {
            textOverflowRisks.push(a.id);
          }
        }
      }

      textStats.push({
        id: a.id,
        words,
        han,
        effChars,
        contrast: cRatio,
        fontSize: effectiveCellFont,
      });
    } else if (a.vertex === "1" && !isImageNode && !MICRO_SUB_CELLS.has(style.dashbearKind ?? "")) {
      const box = boxById.get(a.id);
      if (box && !box.isContainer && !flatContainerSet.has(a.id)) {
        contentLeafCount++;
        if (style.rounded === "1") roundedContentLeafCount++;
      }
    }
  }

  const textDensityPer100kPx =
    allGeom.canvas > 0
      ? Math.round((totalEffChars / (allGeom.canvas / 100000)) * 10) / 10
      : 0;
  const effectiveMinFontPt =
    minFontSize !== null
      ? Math.round(minFontSize * ptPerPx * 100) / 100
      : null;

  const avgContentLeafEff =
    contentLeafCount > 0 ? contentLeafEffSum / contentLeafCount : 0;
  const roundedRatio =
    contentLeafCount > 0 ? roundedContentLeafCount / contentLeafCount : 0;
  const cardWallRisk =
    !rule.exemptCardWall &&
    contentLeafCount >= 8 &&
    ((roundedRatio >= 0.85 &&
      avgContentLeafEff > 15 &&
      blockOrBusCount === 0 &&
      microstructureCount === 0 &&
      trueContainerCount === 0) ||
      (roundedRatio >= 0.7 &&
        avgContentLeafEff > 20 &&
        blockOrBusCount === 0 &&
        microstructureCount === 0 &&
        trueContainerCount === 0));

  const offPalette = [...used].filter((c) => !allowed.has(c));
  const lowContrast = textStats
    .filter((t) => t.contrast !== null && t.contrast < 4.5)
    .map((t) => t.id);
  const density = allGeom.canvas > 0 ? allGeom.area / allGeom.canvas : null;
  const densityFlag =
    density === null
      ? "unknown"
      : whitespaceRatio < rule.wsMinError
        ? "dense"
        : whitespaceRatio > rule.wsMaxWarn
          ? "sparse"
          : "target-range";

  // 汇总分级 CheckIssue[]
  const issues: CheckIssue[] = [];
  const push = (issue: Omit<CheckIssue, "page">) =>
    issues.push({ page: pageIndex, ...issue });

  if (invalidDataUriCells.length > 0) {
    push({
      code: "invalid-data-uri-semicolon",
      severity: "error",
      category: "xml",
      cellIds: invalidDataUriCells,
      metric: invalidDataUriCells.length,
      threshold: 0,
      message: `检测到 ${invalidDataUriCells.length} 个节点在 style 中误写 image=data:image/...;base64,（分号会被 draw.io 截断导致图片无法显示）。`,
      suggestion: "移除 ;base64，统一改为无分号写法 image=data:image/png,<base64>（或使用 image-embed-frame 原语生成）。",
    });
  }
  if (rawHtmlWithoutFlagCells.length) {
    push({
      code: "raw-html-without-flag",
      severity: "error",
      category: "xml",
      cellIds: rawHtmlWithoutFlagCells.slice(0, 30),
      metric: rawHtmlWithoutFlagCells.length,
      threshold: 0,
      message: `发现 ${rawHtmlWithoutFlagCells.length} 个节点在 value 中使用了 <br/> 或 HTML 标签，但 style 缺少 html=1（渲染后会直接露出字面标签）。`,
      suggestion: "为对应单元格的 style 补上 html=1;，或改用纯文本换行符（&#10;）。",
    });
  }
  if (embeddedImgMissingAspect.length) {
    push({
      code: "embedded-image-audit",
      severity: "warn",
      category: "layout",
      cellIds: embeddedImgMissingAspect.slice(0, 20),
      metric: embeddedImgMissingAspect.length,
      threshold: 0,
      message: `${embeddedImgMissingAspect.length} 张内嵌 data-URI 图片缺少 aspect=fixed，存在拉伸变形风险。`,
      suggestion: "为 shape=image 节点补充 aspect=fixed; 锁定纵横比。",
    });
  }
  if (embeddedImgOversize.length) {
    push({
      code: "embedded-image-audit",
      severity: "warn",
      category: "layout",
      cellIds: embeddedImgOversize.map((x) => x.id),
      metric: `${Math.round(Math.max(...embeddedImgOversize.map((x) => x.bytes)) / 1024)}KB`,
      threshold: "≤ 1843KB (1.8MB)",
      message: `${embeddedImgOversize.length} 张内嵌图片超过 1.8 MB 上限，易拖慢编辑器与导出渲染。`,
      suggestion: "使用 dashbear-diagram asset embed-pack 压缩至 < 1.8 MB 后重新嵌入。",
    });
  }
  if (embeddedImgLowDpi.length) {
    push({
      code: "embedded-image-audit",
      severity: "warn",
      category: "layout",
      cellIds: embeddedImgLowDpi.map((x) => x.id),
      metric: `${Math.min(...embeddedImgLowDpi.map((x) => x.dpi))} DPI`,
      threshold: "≥ 150 DPI（建议 300 DPI）",
      message: `${embeddedImgLowDpi.length} 张内嵌图片在 ${targetWidthMm}mm 栏宽下有效印刷分辨率低于 150 DPI，放大后可能发虚。`,
      suggestion: "使用 dashbear-diagram asset crop-pdf --dpi 300 重新提取高分原图。",
    });
  }
  if (dangling.length) {
    push({
      code: "dangling-edge",
      severity: "error",
      category: "xml",
      cellIds: dangling,
      metric: dangling.length,
      threshold: 0,
      message: `发现 ${dangling.length} 条悬空连线（缺少有效端点或坐标点）。`,
      suggestion: "为连线补齐有效的 source/target ID，或为自由参考线提供成对的 sourcePoint 与 targetPoint。",
    });
  }
  if (missingGeometry.length) {
    push({
      code: "missing-geometry",
      severity: "error",
      category: "xml",
      cellIds: missingGeometry,
      metric: missingGeometry.length,
      threshold: 0,
      message: `发现 ${missingGeometry.length} 个节点缺少合法宽高几何信息。`,
      suggestion: "为每个可见 vertex 单元提供正数 width 与 height 的 mxGeometry。",
    });
  }
  if (trueOverlapCount > 0) {
    push({
      code: "true-overlap",
      severity: "error",
      category: "layout",
      cellIds: [...new Set(trueOverlaps.flat())].slice(0, 30),
      metric: trueOverlapCount,
      threshold: 0,
      message: `存在 ${trueOverlapCount} 处真实节点碰撞（含跨容器碰撞）。`,
      suggestion: "拉开重叠节点间距（至少 16–24px），或使用 IR + ELK 自动布局编译器重新排布。",
    });
  }
  if (flatContainers.length > 0) {
    push({
      code: "flat-container",
      severity: "warn",
      category: "layout",
      cellIds: flatContainers,
      metric: flatContainers.length,
      threshold: 0,
      message: `检测到 ${flatContainers.length} 个未启用 container=1 的平铺背景框。`,
      suggestion: "改用 domainZone（container=1;collapsible=0;recursiveResize=0）并将子节点 parent 指向该容器。",
    });
  }
  if (proseWallNodes.length > 0) {
    push({
      code: "prose-wall",
      severity: "error",
      category: "text",
      cellIds: proseWallNodes,
      metric: proseWallNodes.length,
      threshold: 0,
      message: `检测到 ${proseWallNodes.length} 个节点包含整句/多行项目符号墙（盒内散文）。`,
      suggestion: "删除句号/分号长句与多条 bullet 清单，仅保留核心短词与关键数值，详细解释移入正文或图注。",
    });
  }
  const errLong = overlongNodes.filter((n) => n.severity === "error");
  const warnLong = overlongNodes.filter((n) => n.severity === "warn");
  if (errLong.length > 0) {
    push({
      code: "node-text-too-long",
      severity: "error",
      category: "text",
      cellIds: errLong.map((n) => n.id),
      metric: Math.max(...errLong.map((n) => n.effChars)),
      threshold: rule.nodeFail,
      message: `${errLong.length} 个节点字数超过 ${rule.profile} 硬上限（>${rule.nodeFail} 等效汉字）。`,
      suggestion: `将单节点压缩至 ≤${rule.nodeWarn} 等效汉字（短标题 + 极简参数），复杂结构用微结构图元表达。`,
    });
  } else if (warnLong.length > 0) {
    push({
      code: "node-text-too-long",
      severity: "warn",
      category: "text",
      cellIds: warnLong.map((n) => n.id),
      metric: Math.max(...warnLong.map((n) => n.effChars)),
      threshold: rule.nodeWarn,
      message: `${warnLong.length} 个节点字数偏长（>${rule.nodeWarn} 等效汉字）。`,
      suggestion: `精简冗余修饰语与括号注释，保持单框在 ${rule.nodeWarn} 等效汉字以内。`,
    });
  }
  if (
    totalEffChars > rule.totalFail ||
    (totalEffChars >= 40 && textDensityPer100kPx > rule.densityFail)
  ) {
    push({
      code: "text-density-high",
      severity: "error",
      category: "text",
      cellIds: [],
      metric: `${totalEffChars}字 / ${textDensityPer100kPx}/10万px²`,
      threshold: `${rule.totalFail}字 / ${rule.densityFail}/10万px²`,
      message: `整图文字过载（总计 ${Math.round(totalEffChars)} 等效汉字，字密度 ${textDensityPer100kPx}/10万px²）。`,
      suggestion: "做减字预算：拆分子图或将定性阐述下沉至图注，确保整图信息高度凝练。",
    });
  } else if (
    totalEffChars > rule.totalWarn ||
    (totalEffChars >= 40 && textDensityPer100kPx > rule.densityWarn)
  ) {
    push({
      code: "text-density-high",
      severity: "warn",
      category: "text",
      cellIds: [],
      metric: `${totalEffChars}字 / ${textDensityPer100kPx}/10万px²`,
      threshold: `${rule.totalWarn}字 / ${rule.densityWarn}/10万px²`,
      message: `整图字密度偏高（总计 ${Math.round(totalEffChars)} 等效汉字，密度 ${textDensityPer100kPx}/10万px²）。`,
      suggestion: "删减次要副标并拉大模块呼吸留白。",
    });
  }
  if (textOverflowRisks.length > 0) {
    push({
      code: "text-overflow-risk",
      severity: "warn",
      category: "text",
      cellIds: textOverflowRisks,
      metric: textOverflowRisks.length,
      threshold: 0,
      message: `${textOverflowRisks.length} 个节点存在文字高度溢出风险。`,
      suggestion: "精简节点文字或适度增加框高/框宽，避免文字贴边或截断。",
    });
  }
  if (cardWallRisk) {
    push({
      code: "card-wall-risk",
      severity: "error",
      category: "text",
      cellIds: boxes.slice(0, 12).map((b) => b.id),
      metric: `${Math.round(roundedRatio * 100)}%圆角 / 均${Math.round(avgContentLeafEff)}字`,
      threshold: "需结构图元/真嵌套/主视觉动线",
      message: "检测到典型“文字卡片墙”特征（大量同质圆角文字框且缺乏粗箭头、微结构或真嵌套）。",
      suggestion: "改用骨架模板、粗空心语义箭头、硬件微结构阵列或 container=1 嵌套域重构视觉编码。",
    });
  }
  if (rule.requirePrimaryFlow) {
    if (contentLeafCount >= 6 && edgeCount === 0 && primaryFlowCount === 0) {
      push({
        code: "no-primary-flow",
        severity: "error",
        category: "visual-flow",
        cellIds: [],
        metric: 0,
        threshold: 1,
        message: `${rule.profile} 图示包含 ${contentLeafCount} 个模块但完全缺少连线或主视觉动线。`,
        suggestion: "添加清晰的主干流向（blockArrow 粗箭头、systemBus 或 >=2px 主数据流连线）。",
      });
    } else if (contentLeafCount >= 8 && primaryFlowCount === 0) {
      push({
        code: "no-primary-flow",
        severity: rule.profile === "roadmap" ? "error" : "warn",
        category: "visual-flow",
        cellIds: [],
        metric: 0,
        threshold: 1,
        message: `图示缺少醒目的主视觉动线（无粗块箭头、总线或加粗主干流）。`,
        suggestion: "用 blockArrow / systemBus 或 strokeWidth>=2 的主路径箭头建立 3 秒扫读动线。",
      });
    }
  }
  if (rule.checkTimelineAxis && boxes.length >= 6 && !hasTimelineSignals && freeLines.length === 0) {
    push({
      code: "missing-timeline-axis",
      severity: "warn",
      category: "visual-flow",
      cellIds: [],
      message: "时序/甘特图未检测到明显的时间/周期标尺或阶段刻度。",
      suggestion: "补充清晰的时间/周期标尺（如 Cycle/Stage/M1–M36）与泳道标签。",
    });
  }
  if (fontTooSmallCells.length > 0 && effectiveMinFontPt !== null) {
    const isProposal = track === "proposal-clean";
    push({
      code: "font-too-small",
      severity: "error",
      category: "layout",
      cellIds: fontTooSmallCells.slice(0, 30),
      metric: `${effectiveMinFontPt}pt @ ${targetWidthMm}mm`,
      threshold: isProposal ? "≥ 7pt（建议 ≥ 8pt）" : "≥ 6pt",
      message: isProposal
        ? `按目标栏宽 ${targetWidthMm}mm 缩印换算，${fontTooSmallCells.length} 处文字等效字号低至 ${effectiveMinFontPt}pt（申报书赛道 < 7.0pt 不可读）。`
        : `按目标栏宽 ${targetWidthMm}mm 缩印换算，${fontTooSmallCells.length} 处文字等效字号低至 ${effectiveMinFontPt}pt（< 6pt 不可读）。`,
      suggestion: isProposal
        ? "国家级申报书 Word 通栏建议将画布收紧至 760–960 px、字号设为 14–16 px，使 160 mm 缩印 ≥ 8.0 pt。"
        : "缩小画布总宽或增大字号至 ≥12px，确保最终刊印/排版等效字号不低于 6–8pt。",
    });
  } else if (fontSlightlySmallCells.length > 0 && effectiveMinFontPt !== null) {
    push({
      code: "font-too-small",
      severity: "warn",
      category: "layout",
      cellIds: fontSlightlySmallCells.slice(0, 30),
      metric: `${effectiveMinFontPt}pt @ ${targetWidthMm}mm`,
      threshold: "≥ 8pt",
      message: `按目标栏宽 ${targetWidthMm}mm 缩印换算，${fontSlightlySmallCells.length} 处文字等效字号为 ${effectiveMinFontPt}pt（申报书赛道建议 ≥ 8.0pt）。`,
      suggestion:
        "国家级申报书 Word 通栏建议将画布收紧至 760–960 px、字号设为 14–16 px，使 160 mm 缩印 ≥ 8.0 pt。",
    });
  }
  if (contentLeafCount >= 4) {
    if (whitespaceRatio < rule.wsMinError) {
      push({
        code: "crowded-canvas",
        severity: "error",
        category: "layout",
        cellIds: [],
        metric: `${Math.round(whitespaceRatio * 100)}%`,
        threshold: `≥ ${Math.round(rule.wsMinError * 100)}%`,
        message: `画布留白率过低（${Math.round(whitespaceRatio * 100)}%），元素过于拥挤。`,
        suggestion: "增大模块与域间通道留白，保持 25%–60% 呼吸留白感。",
      });
    } else if (whitespaceRatio > rule.wsMaxWarn) {
      push({
        code: "sparse-canvas",
        severity: "warn",
        category: "layout",
        cellIds: [],
        metric: `${Math.round(whitespaceRatio * 100)}%`,
        threshold: `≤ ${Math.round(rule.wsMaxWarn * 100)}%`,
        message: `画布留白率偏高（${Math.round(whitespaceRatio * 100)}%），可能存在多余离群空隙。`,
        suggestion: "收紧过大的跨区空白，使主结构紧凑清晰。",
      });
    }
  }
  if (maxNestingDepth > rule.maxNesting) {
    push({
      code: "nesting-too-deep",
      severity: "warn",
      category: "layout",
      cellIds: [],
      metric: maxNestingDepth,
      threshold: rule.maxNesting,
      message: `容器嵌套深度达 ${maxNestingDepth} 层，超过 ${rule.profile} 建议上限（≤${rule.maxNesting} 层）。`,
      suggestion: "应用 Container Test，用留白与对齐替代冗余外框套娃。",
    });
  }
  if (semanticFills.size > rule.fillFail) {
    push({
      code: "too-many-fills",
      severity: "error",
      category: "color",
      cellIds: [],
      metric: semanticFills.size,
      threshold: rule.fillFail,
      message: `有彩实义填充达 ${semanticFills.size} 类，超过 ${rule.profile} 上限（≤${rule.fillFail}）。`,
      suggestion: "90% 节点改回纯白或极浅中性底，仅保留 ≤2–3 种主题语义色标记关键角色或创新差量。",
    });
  } else if (semanticFills.size > rule.fillWarn) {
    push({
      code: "too-many-fills",
      severity: "warn",
      category: "color",
      cellIds: [],
      metric: semanticFills.size,
      threshold: rule.fillWarn,
      message: `有彩实义填充偏多（${semanticFills.size} 类，建议 ≤${rule.fillWarn}）。`,
      suggestion: "收束非关键模块为白底黑框，聚焦核心语义高亮。",
    });
  }
  if (lowContrast.length > 0) {
    push({
      code: "low-contrast",
      severity: "error",
      category: "color",
      cellIds: lowContrast,
      metric: lowContrast.length,
      threshold: "WCAG ≥ 4.5",
      message: `${lowContrast.length} 个文本单元对比度低于 4.5:1。`,
      suggestion: "浅色/白底配深炭黑字（#0F172A），深色底配纯白字（#FFFFFF）。",
    });
  }
  if (offPalette.length > 3) {
    push({
      code: "off-palette",
      severity: "error",
      category: "color",
      cellIds: [],
      metric: offPalette.length,
      threshold: 0,
      message: `存在 ${offPalette.length} 个色板外颜色（${offPalette.slice(0, 6).join(", ")}）。`,
      suggestion: `统一使用主题 ${theme.id} 的 tokens 色槽（含纯白与合规浅 tint）。`,
    });
  } else if (offPalette.length > 0) {
    push({
      code: "off-palette",
      severity: "warn",
      category: "color",
      cellIds: [],
      metric: offPalette.length,
      threshold: 0,
      message: `存在 ${offPalette.length} 个主题色板外颜色（${offPalette.join(", ")}）。`,
      suggestion: `将自定义色替换为主题 ${theme.id} 预设色槽以保持全稿一致。`,
    });
  }
  if (shadowCells.length > 0) {
    push({
      code: "shadow-forbidden",
      severity: "warn",
      category: "color",
      cellIds: shadowCells,
      metric: shadowCells.length,
      threshold: 0,
      message: `检测到 ${shadowCells.length} 个单元开启了 shadow=1 阴影。`,
      suggestion: "学术科研图应采用扁平矢量风格，关闭 shadow=0。",
    });
  }

  return {
    pageResult: {
      area: allGeom.area,
      canvas: allGeom.canvas,
      canvasWidth: allGeom.width,
      canvasHeight: allGeom.height,
      density,
      densityFlag,
      whitespaceRatio: Math.round(whitespaceRatio * 1000) / 1000,
      nodes: boxes.length,
      contentLeafNodes: contentLeafCount,
      missingGeometry,
      overlapCount: trueOverlapCount,
      overlaps: trueOverlaps,
      trueOverlaps,
      flatContainers,
      flatContainerCount: flatContainers.length,
      dangling,
      freeLines,
      edgeCount,
      primaryFlowCount,
      arrowHierarchyLevels: arrowSignatures.size,
      microstructureCount,
      trueContainerCount,
      maxNestingDepth,
      fillCount: rawFills.size,
      semanticFillCount: semanticFills.size,
      tooManyFills: semanticFills.size > rule.fillFail || rawFills.size > Math.max(4, rule.fillFail),
      colors: [...used],
      offPalette,
      textStats,
      longText,
      overlongNodes,
      proseWallNodes,
      textOverflowRisks,
      totalEffChars: Math.round(totalEffChars * 10) / 10,
      maxNodeEffChars,
      textDensityPer100kPx,
      cardWallRisk,
      minFontSize,
      effectiveMinFontPt,
      fontSizeCount: fontSizes.size,
      shadowCells,
      lowContrast,
      imageNodes,
      imageNodeCount: imageNodes.length,
      invalidDataUriCells,
    },
    issues,
  };
}

const SEV_ORDER = { error: 0, warn: 1, info: 2 } as const;

export function checkXml(
  xml: string,
  palette = palettes[0].id,
  options: CheckOptions = {},
) {
  const theme = getPalette(palette);
  const profile = normalizeProfile(options.profile, options.diagramType);
  const baseRule = PROFILE_RULES[profile];
  const track: VisualTrack = options.track ?? theme.track;
  const pc = options.patternConstraints;
  const trackRule: ProfileRule =
    track === "proposal-clean" &&
    profile !== "microarch" &&
    profile !== "exhibition-board"
      ? {
          ...baseRule,
          fillWarn: Math.min(baseRule.fillWarn, 3),
          fillFail: Math.min(baseRule.fillFail, 4),
        }
      : baseRule;
  const rule: ProfileRule = pc
    ? {
        ...trackRule,
        ...(pc.nodeWarn !== undefined ? { nodeWarn: pc.nodeWarn } : {}),
        ...(pc.nodeFail !== undefined ? { nodeFail: pc.nodeFail } : {}),
        ...(pc.totalWarn !== undefined ? { totalWarn: pc.totalWarn } : {}),
        ...(pc.totalFail !== undefined ? { totalFail: pc.totalFail } : {}),
        ...(pc.fillWarn !== undefined ? { fillWarn: pc.fillWarn } : {}),
        ...(pc.fillFail !== undefined ? { fillFail: pc.fillFail } : {}),
        ...(pc.maxNesting !== undefined ? { maxNesting: pc.maxNesting } : {}),
        ...(pc.requirePrimaryFlow !== undefined ? { requirePrimaryFlow: pc.requirePrimaryFlow } : {}),
        ...(pc.exemptCardWall !== undefined ? { exemptCardWall: pc.exemptCardWall } : {}),
      }
    : trackRule;
  const targetWidthMm =
    options.targetWidthMm && options.targetWidthMm > 0
      ? options.targetWidthMm
      : pc?.targetWidthMm && pc.targetWidthMm > 0
        ? pc.targetWidthMm
        : 160;

  const parsedPages = parseXml(xml);
  const pages = [];
  const allIssues: CheckIssue[] = [];
  for (let i = 0; i < parsedPages.length; i++) {
    const { pageResult, issues } = inspect(
      parsedPages[i],
      i,
      theme,
      rule,
      targetWidthMm,
      track,
      pc?.minRenderedFontPt,
    );
    pages.push(pageResult);
    allIssues.push(...issues);
  }
  if (options.topicFacts) {
    const tf = options.topicFacts;
    const cellValues = parsedPages
      .flatMap((pg) => pg.map((cell) => stripHtmlLines(cell.a.value ?? "").plain))
      .filter(Boolean)
      .join("\n");
    for (const term of tf.forbiddenTerms ?? []) {
      if (term && cellValues.includes(term)) {
        allIssues.push({
          code: "fact-forbidden-term",
          severity: "error",
          category: "text",
          page: 0,
          cellIds: [],
          message: `图示内容命中课题事实账本（.dashbear/facts.json）禁词「${term}」。`,
          suggestion: "按 .dashbear/facts.json 中的 canonicalTerms 统一全课题口径。",
        });
      }
    }
    for (const ph of tf.placeholders ?? []) {
      if (ph && cellValues.includes(ph)) {
        allIssues.push({
          code: "fact-unresolved-placeholder",
          severity: "warn",
          category: "text",
          page: 0,
          cellIds: [],
          message: `图示内容含课题事实账本标记的未替换占位符「${ph}」。`,
          suggestion: "替换为真实指标或权威名称。",
        });
      }
    }
  }
  allIssues.sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity]);

  const errors = allIssues.filter((i) => i.severity === "error").length;
  const warnings = allIssues.filter((i) => i.severity === "warn").length;
  const infos = allIssues.filter((i) => i.severity === "info").length;
  const gate: "pass" | "warn" | "fail" =
    errors > 0 ? "fail" : warnings > 0 ? "warn" : "pass";

  return {
    valid: true,
    gate,
    palette: theme.id,
    profile,
    track,
    targetWidthMm,
    summary: {
      errors,
      warnings,
      infos,
      totalEffChars: pages.reduce((s, p) => s + p.totalEffChars, 0),
      maxNodeEffChars: Math.max(0, ...pages.map((p) => p.maxNodeEffChars)),
      textDensityPer100kPx: Math.max(
        0,
        ...pages.map((p) => p.textDensityPer100kPx),
      ),
      semanticFillCount: Math.max(0, ...pages.map((p) => p.semanticFillCount)),
      trueOverlapCount: pages.reduce((s, p) => s + p.overlapCount, 0),
      flatContainerCount: pages.reduce((s, p) => s + p.flatContainerCount, 0),
      whitespaceRatio: pages[0]?.whitespaceRatio ?? 1,
      effectiveMinFontPt: pages[0]?.effectiveMinFontPt ?? null,
    },
    issues: allIssues,
    pages,
  };
}
