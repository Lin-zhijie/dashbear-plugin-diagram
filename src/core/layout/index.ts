import { validateIr, type IRFlow, type IRNode } from "../ir.js";
import type { ThemeSpec } from "../palettes.js";
import {
  buildDomainZone,
  buildFloatingTag,
  buildPrimitive,
  buildStepBadge,
  buildSystemBus,
  escapeXml,
  wrapMxGraphModel,
  type PrimitiveName,
} from "../primitives.js";
import { checkXml } from "../diagram-check.js";
import { ElkLayeredEngine } from "./elk-engine.js";
import {
  BandStackEngine,
  BusMicroarchEngine,
  MirrorCompareEngine,
} from "./specialized.js";
import type { LayoutEngine, PositionedGraph } from "./types.js";

export type CompilerEngineName =
  | "auto"
  | "elk"
  | "elk-layered"
  | "band-stack"
  | "bus-microarch"
  | "mirror-compare";

const MICRO_PRIMITIVE_KINDS = new Set<string>([
  "microGrid",
  "slotQueue",
  "ringBuffer",
  "bitmapGrid",
  "muxTrapezoid",
  "ratioBar",
  "lockBadge",
  "stepBadge",
]);

function rolePalette(theme: ThemeSpec, role?: IRNode["role"]) {
  switch (role) {
    case "primary":
      return { fill: theme.tokens.primaryTint, stroke: theme.tokens.primary };
    case "secondary":
      return { fill: theme.tokens.secondaryTint, stroke: theme.tokens.secondary };
    case "accent":
      return { fill: theme.tokens.accentTint, stroke: theme.tokens.accent };
    case "warning":
      return { fill: theme.tokens.warningTint, stroke: theme.tokens.warning };
    case "neutral":
    default:
      return { fill: theme.tokens.surface, stroke: theme.tokens.border };
  }
}

function renderStandardNode(
  node: IRNode,
  parentId: string,
  x: number,
  y: number,
  width: number,
  height: number,
  theme: ThemeSpec,
): string[] {
  if (node.kind && MICRO_PRIMITIVE_KINDS.has(node.kind)) {
    const out = buildPrimitive(node.kind as PrimitiveName, node.id, theme, {
      ...(node.micro ?? {}),
      parent: parentId,
      x,
      y,
      width,
      height,
      label: node.label,
      colorRole: node.role ?? "primary",
    });
    return out.cells;
  }

  const { fill, stroke } = rolePalette(theme, node.role);
  const value = node.sublabel
    ? `${node.label}\n${node.sublabel}`
    : node.label;

  let styleParts: string[];
  if (node.kind === "decision") {
    styleParts = [
      "rhombus",
      "whiteSpace=wrap",
      `fillColor=${fill}`,
      `strokeColor=${stroke}`,
      `strokeWidth=${theme.defaults.strokeWidth}`,
      `fontColor=${theme.tokens.text}`,
      `fontFamily=${theme.defaults.fontFamily}`,
      `fontSize=${theme.defaults.nodeFontSize}`,
      "fontStyle=1",
    ];
  } else if (node.kind === "tag") {
    styleParts = [
      "dashbearKind=floatingTag",
      "rounded=0",
      "whiteSpace=wrap",
      `fillColor=${theme.tokens.tagFill}`,
      `strokeColor=${theme.tokens.border}`,
      "strokeWidth=0.9",
      `fontColor=${theme.tokens.tagText}`,
      `fontFamily=${theme.defaults.fontFamily}`,
      `fontSize=${theme.defaults.subFontSize}`,
      "fontStyle=1",
    ];
  } else {
    styleParts = [
      `rounded=${theme.defaults.rounded}`,
      theme.defaults.rounded ? `arcSize=${theme.defaults.arcSize}` : "",
      "whiteSpace=wrap",
      `fillColor=${fill}`,
      `strokeColor=${stroke}`,
      `strokeWidth=${theme.defaults.strokeWidth}`,
      `fontColor=${theme.tokens.text}`,
      `fontFamily=${theme.defaults.fontFamily}`,
      `fontSize=${theme.defaults.nodeFontSize}`,
      node.sublabel ? "" : "fontStyle=1",
    ].filter(Boolean);
  }

  const cells = [
    `<mxCell id="${escapeXml(node.id)}" value="${escapeXml(value)}" style="${escapeXml(styleParts.join(";"))}" vertex="1" parent="${escapeXml(parentId)}"><mxGeometry x="${Math.round(x)}" y="${Math.round(y)}" width="${Math.round(width)}" height="${Math.round(height)}" as="geometry"/></mxCell>`,
  ];

  if (node.step !== undefined) {
    const badge = buildStepBadge(`${node.id}-step`, theme, {
      parent: parentId,
      x: Math.max(2, x - 24),
      y: y + Math.max(0, Math.round((height - 22) / 2)),
      step: node.step,
      size: 22,
      accent: node.role === "accent",
    });
    cells.push(...badge.cells);
  }

  return cells;
}

type BoxRect = { x: number; y: number; width: number; height: number };

function renderFlowCell(
  flow: IRFlow,
  parentId: string,
  waypoints: Array<{ x: number; y: number }>,
  theme: ThemeSpec,
  rects: Map<string, BoxRect>,
): string {
  const level = flow.level ?? "main";
  const flowStyle = flow.style ?? (level === "main" ? "solid" : level === "feedback" ? "dashDot" : level === "control" ? "dashed" : "solid");
  const isMain = level === "main";
  const strokeColor =
    level === "main"
      ? theme.tokens.primary
      : level === "feedback"
        ? theme.tokens.accent
        : level === "control"
          ? theme.tokens.secondary
          : theme.tokens.secondary;

  const src = rects.get(flow.from);
  const tgt = rects.get(flow.to);

  const parts: string[] = [];

  if (flowStyle === "blockArrow") {
    // 粗空心块箭头不叠加 orthogonalEdgeStyle，避免 1px 偏移产生锯齿台阶；精确绑定端面锚点。
    parts.push(
      "edgeStyle=none",
      "rounded=0",
      "shape=flexArrow",
      "dashbearKind=blockArrow",
      `width=${Math.max(10, Math.round(theme.defaults.mainArrowWidth * 0.72))}`,
      "endSize=6",
      "endWidth=12",
      flow.bidirectional ? "startArrow=block;endArrow=block" : "endArrow=block",
      `fillColor=${theme.track === "proposal-clean" ? theme.tokens.surface : theme.tokens.primaryTint}`,
      `strokeColor=${strokeColor}`,
      "strokeWidth=1.8",
    );
    if (src && tgt) {
      const scx = src.x + src.width / 2;
      const scy = src.y + src.height / 2;
      const tcx = tgt.x + tgt.width / 2;
      const tcy = tgt.y + tgt.height / 2;
      const dx = tcx - scx;
      const dy = tcy - scy;
      if (Math.abs(dy) >= Math.abs(dx)) {
        if (dy >= 0) {
          parts.push("exitX=0.5", "exitY=1", "exitDx=0", "exitDy=0", "entryX=0.5", "entryY=0", "entryDx=0", "entryDy=0");
        } else {
          parts.push("exitX=0.5", "exitY=0", "exitDx=0", "exitDy=0", "entryX=0.5", "entryY=1", "entryDx=0", "entryDy=0");
        }
      } else {
        if (dx >= 0) {
          parts.push("exitX=1", "exitY=0.5", "exitDx=0", "exitDy=0", "entryX=0", "entryY=0.5", "entryDx=0", "entryDy=0");
        } else {
          parts.push("exitX=0", "exitY=0.5", "exitDx=0", "exitDy=0", "entryX=1", "entryY=0.5", "entryDx=0", "entryDy=0");
        }
      }
    }
  } else {
    parts.push(
      "edgeStyle=orthogonalEdgeStyle",
      "orthogonalLoop=1",
      "jettySize=auto",
      "rounded=0",
      flow.bidirectional
        ? "startArrow=classic;endArrow=classic;startFill=1;endFill=1"
        : "endArrow=classic;endFill=1",
      `strokeColor=${strokeColor}`,
      `strokeWidth=${isMain ? 2.2 : 1.3}`,
    );
    if (flowStyle === "dashed") parts.push("dashed=1", "dashPattern=6 4");
    if (flowStyle === "dashDot") parts.push("dashed=1", "dashPattern=6 3 1 3");
  }

  parts.push(
    `fontColor=${theme.tokens.text}`,
    `fontFamily=${theme.defaults.fontFamily}`,
    `fontSize=${theme.defaults.subFontSize}`,
    "labelBackgroundColor=#FFFFFF",
  );

  const wpXml =
    flowStyle !== "blockArrow" && waypoints.length
      ? `<Array as="points">${waypoints.map((pt) => `<mxPoint x="${pt.x}" y="${pt.y}"/>`).join("")}</Array>`
      : "";

  return `<mxCell id="${escapeXml(flow.id)}" value="${escapeXml(flow.label ?? "")}" style="${escapeXml(parts.join(";"))}" edge="1" parent="${escapeXml(parentId)}" source="${escapeXml(flow.from)}" target="${escapeXml(flow.to)}"><mxGeometry relative="1" as="geometry">${wpXml}</mxGeometry></mxCell>`;
}

function emitGraphXml(graph: PositionedGraph, theme: ThemeSpec): string {
  const cells: string[] = [];

  for (const pz of graph.zones) {
    const dashed = pz.zone.style ? pz.zone.style === "dashed" : pz.zone.role !== "chip" && pz.zone.role !== "driver";
    const fill =
      pz.zone.role === "driver"
        ? theme.tokens.tagFill
        : theme.tokens.surfaceAlt;
    const stroke =
      pz.zone.role === "chip" || pz.zone.role === "driver"
        ? theme.tokens.border
        : theme.tokens.borderMuted;

    const zoneOut = buildDomainZone(pz.zone.id, theme, {
      parent: pz.parentId,
      x: pz.x,
      y: pz.y,
      width: pz.width,
      height: pz.height,
      label: pz.zone.label ?? "",
      dashed,
      fillColor: fill,
      strokeColor: stroke,
    });
    cells.push(...zoneOut.cells);

    if (pz.zone.tag) {
      const tagOut = buildFloatingTag(`${pz.zone.id}-tag`, theme, {
        parent: pz.zone.id,
        x: Math.max(8, pz.width - 104),
        y: 6,
        width: 96,
        height: 22,
        label: pz.zone.tag,
      });
      cells.push(...tagOut.cells);
    }
  }

  if (graph.bus) {
    const busOut = buildSystemBus(graph.bus.id, theme, {
      parent: graph.bus.parentId,
      x: graph.bus.x,
      y: graph.bus.y,
      width: graph.bus.width,
      height: graph.bus.height,
      label: graph.bus.label,
      taps: graph.bus.taps,
    });
    cells.push(...busOut.cells);
  }

  for (const pn of graph.nodes) {
    cells.push(
      ...renderStandardNode(
        pn.node,
        pn.parentId,
        pn.x,
        pn.y,
        pn.width,
        pn.height,
        theme,
      ),
    );
  }

  const rects = new Map<string, BoxRect>();
  for (const pz of graph.zones) {
    rects.set(pz.zone.id, {
      x: pz.absX,
      y: pz.absY,
      width: pz.width,
      height: pz.height,
    });
  }
  for (const pn of graph.nodes) {
    rects.set(pn.node.id, {
      x: pn.absX,
      y: pn.absY,
      width: pn.width,
      height: pn.height,
    });
  }
  if (graph.bus) {
    rects.set(graph.bus.id, {
      x: graph.bus.x,
      y: graph.bus.y,
      width: graph.bus.width,
      height: graph.bus.height,
    });
  }

  for (const rf of graph.flows) {
    cells.push(renderFlowCell(rf.flow, rf.parentId, rf.waypoints, theme, rects));
  }

  return wrapMxGraphModel(cells, graph.width, graph.height);
}

function selectEngine(
  layoutKind: string,
  requested?: CompilerEngineName,
): LayoutEngine {
  const effective = !requested || requested === "auto" ? layoutKind : requested;
  switch (effective) {
    case "band-stack":
      return new BandStackEngine();
    case "bus-microarch":
      return new BusMicroarchEngine();
    case "mirror-compare":
      return new MirrorCompareEngine();
    case "elk":
    case "elk-layered":
    default:
      return new ElkLayeredEngine();
  }
}

export async function compileDiagramIr(
  rawIr: unknown,
  options: { engine?: CompilerEngineName; strictBudget?: boolean } = {},
) {
  const { ir, profile, track, theme, budgetWarnings, budgetErrors } =
    validateIr(rawIr);

  if (options.strictBudget && budgetErrors.length > 0) {
    throw Error("IR 字数预算未通过: " + budgetErrors.join("；"));
  }

  const engine = selectEngine(ir.layout, options.engine);
  const graph = await engine.layout(ir, theme);
  const xml = emitGraphXml(graph, theme);
  const check = checkXml(xml, theme.id, { profile, track });

  return {
    title: ir.title,
    tone: ir.tone,
    captionClaim: ir.captionClaim,
    profile,
    track,
    theme: theme.id,
    engine: graph.engine,
    dimensions: { width: graph.width, height: graph.height },
    stats: {
      zones: graph.zones.length,
      nodes: graph.nodes.length,
      flows: graph.flows.length,
      hasBus: !!graph.bus,
    },
    budgetWarnings,
    budgetErrors,
    check,
    xml,
  };
}
