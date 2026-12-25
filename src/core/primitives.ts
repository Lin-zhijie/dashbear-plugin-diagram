import { getTheme, type ThemeSpec } from "./palettes.js";

export type PrimitiveName =
  | "blockArrow"
  | "systemBus"
  | "microGrid"
  | "driverBand"
  | "floatingTag"
  | "domainZone"
  | "muxTrapezoid"
  | "ringBuffer"
  | "slotQueue"
  | "bitmapGrid"
  | "stepBadge"
  | "ratioBar"
  | "lockBadge"
  | "photo-slot"
  | "image-embed-frame"
  | "vertical-spine-banner"
  | "semantic-feature-rail";

export const DEMO_PLACEHOLDER_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAACAAAAAUCAIAAABj86gYAAAAhklEQVR4nGOYsngHTRHDlMU7Tl99CEcfv/6kECGbhsUCCu1AMwpqAVY5Co2GCKJYQIkduDSiW0CGNfgVY7eASGuIcQc+C/AbQaQvCViA1SySApAoC/DYQVAjsRZgtYMYXYMgiLAaR7wdA5dMiXQjQWVYLCAjJvFooWNhR5USG9MQelU4NEUA2U+Rr8MIx1QAAAAASUVORK5CYII=";

export interface PrimitiveBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PrimitiveOutput {
  id: string;
  primitive: PrimitiveName;
  cells: string[];
  bounds: PrimitiveBounds;
}

export interface PrimitiveDescriptor {
  name: PrimitiveName;
  title: string;
  category: "flow" | "hardware" | "structure" | "mechanism" | "annotation";
  description: string;
  defaultParams: Record<string, unknown>;
}

export function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function num(v: unknown, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function str(v: unknown, fallback: string): string {
  return typeof v === "string" && v.length ? v : fallback;
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === "boolean" ? v : fallback;
}

function roleColor(
  theme: ThemeSpec,
  role: unknown,
  useTint = false,
): string {
  switch (role) {
    case "primary":
      return useTint ? theme.tokens.primaryTint : theme.tokens.primary;
    case "secondary":
      return useTint ? theme.tokens.secondaryTint : theme.tokens.secondary;
    case "accent":
      return useTint ? theme.tokens.accentTint : theme.tokens.accent;
    case "warning":
      return useTint ? theme.tokens.warningTint : theme.tokens.warning;
    case "bus":
      return useTint ? theme.tokens.busFill : theme.tokens.busStroke;
    case "tag":
      return useTint ? theme.tokens.tagFill : theme.tokens.tagText;
    case "neutral":
    default:
      return useTint ? theme.tokens.surfaceAlt : theme.tokens.border;
  }
}

function fontStyle(theme: ThemeSpec, size: number, bold = false): string {
  return `fontFamily=${theme.defaults.fontFamily};fontSize=${size};${bold ? "fontStyle=1;" : ""}`;
}

export function wrapMxGraphModel(
  cells: string[],
  pageWidth = 1100,
  pageHeight = 700,
): string {
  return [
    `<mxfile host="dashbear-diagram" compressed="false">`,
    `  <diagram id="page-1" name="Page-1">`,
    `    <mxGraphModel dx="1200" dy="800" grid="1" gridSize="8" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="${pageWidth}" pageHeight="${pageHeight}" background="#FFFFFF" math="0" shadow="0">`,
    `      <root>`,
    `        <mxCell id="0"/>`,
    `        <mxCell id="1" parent="0"/>`,
    ...cells.map((c) => "        " + c),
    `      </root>`,
    `    </mxGraphModel>`,
    `  </diagram>`,
    `</mxfile>`,
  ].join("\n");
}

function cellVertex(
  id: string,
  parent: string,
  value: string,
  style: string,
  x: number,
  y: number,
  width: number,
  height: number,
): string {
  return `<mxCell id="${escapeXml(id)}" value="${escapeXml(value)}" style="${escapeXml(style)}" vertex="1" parent="${escapeXml(parent)}"><mxGeometry x="${Math.round(x)}" y="${Math.round(y)}" width="${Math.round(width)}" height="${Math.round(height)}" as="geometry"/></mxCell>`;
}

function cellEdgePoints(
  id: string,
  parent: string,
  value: string,
  style: string,
  sx: number,
  sy: number,
  tx: number,
  ty: number,
): string {
  return `<mxCell id="${escapeXml(id)}" value="${escapeXml(value)}" style="${escapeXml(style)}" edge="1" parent="${escapeXml(parent)}"><mxGeometry relative="1" as="geometry"><mxPoint x="${Math.round(sx)}" y="${Math.round(sy)}" as="sourcePoint"/><mxPoint x="${Math.round(tx)}" y="${Math.round(ty)}" as="targetPoint"/></mxGeometry></mxCell>`;
}

/** 1. 粗空心/半填充语义方向块箭头 */
export function buildBlockArrow(
  id: string,
  theme: ThemeSpec,
  params: Record<string, unknown> = {},
): PrimitiveOutput {
  const parent = str(params.parent, "1");
  const direction = str(params.direction, "right");
  const x = num(params.x, 40);
  const y = num(params.y, 40);
  const length = num(params.length, direction === "left" || direction === "right" ? 120 : 88);
  const thickness = num(params.thickness, theme.defaults.mainArrowWidth);
  const label = str(params.label, "");
  const role = str(params.colorRole, "primary");
  const hollow = bool(params.hollow, theme.track === "proposal-clean");
  const stroke = str(params.strokeColor, roleColor(theme, role, false));
  const fill = str(
    params.fillColor,
    hollow ? theme.tokens.surface : roleColor(theme, role, true),
  );
  const bidirectional = bool(params.bidirectional, false);

  let sx = x,
    sy = y,
    tx = x + length,
    ty = y;
  if (direction === "left") {
    sx = x + length;
    tx = x;
  } else if (direction === "down") {
    tx = x;
    ty = y + length;
  } else if (direction === "up") {
    sy = y + length;
    tx = x;
    ty = y;
  }

  const endWidth = Math.max(12, Math.round(thickness * 0.95));
  const style = [
    "shape=flexArrow",
    "dashbearKind=blockArrow",
    `width=${thickness}`,
    `endSize=7`,
    `endWidth=${endWidth}`,
    bidirectional ? "startArrow=block;endArrow=block" : "endArrow=block",
    `fillColor=${fill}`,
    `strokeColor=${stroke}`,
    "strokeWidth=1.8",
    `fontColor=${theme.tokens.text}`,
    fontStyle(theme, theme.defaults.subFontSize, true),
    "labelBackgroundColor=#FFFFFF",
  ].join(";");

  const source = typeof params.source === "string" ? params.source : undefined;
  const target = typeof params.target === "string" ? params.target : undefined;
  const cell =
    source && target
      ? `<mxCell id="${escapeXml(id)}" value="${escapeXml(label)}" style="${escapeXml(style)}" edge="1" parent="${escapeXml(parent)}" source="${escapeXml(source)}" target="${escapeXml(target)}"><mxGeometry relative="1" as="geometry"/></mxCell>`
      : cellEdgePoints(id, parent, label, style, sx, sy, tx, ty);

  const isHoriz = direction === "left" || direction === "right";
  return {
    id,
    primitive: "blockArrow",
    cells: [cell],
    bounds: {
      x: isHoriz ? Math.min(sx, tx) : x - thickness / 2,
      y: isHoriz ? y - thickness / 2 : Math.min(sy, ty),
      width: isHoriz ? length : thickness,
      height: isHoriz ? thickness : length,
    },
  };
}

/** 2. 双向宽硬件系统总线 + 自动吸附接口锚点 */
export function buildSystemBus(
  id: string,
  theme: ThemeSpec,
  params: Record<string, unknown> = {},
): PrimitiveOutput {
  const parent = str(params.parent, "1");
  const x = num(params.x, 40);
  const y = num(params.y, 120);
  const width = num(params.width, 480);
  const height = num(params.height, 28);
  const label = str(params.label, "片上双向高速总线");
  const taps = Array.isArray(params.taps)
    ? (params.taps as Array<{
        xOffset?: number;
        direction?: "up" | "down" | "both";
        length?: number;
        label?: string;
      }>)
    : [
        { xOffset: Math.round(width * 0.2), direction: "up" as const, length: 32 },
        { xOffset: Math.round(width * 0.5), direction: "both" as const, length: 32 },
        { xOffset: Math.round(width * 0.8), direction: "down" as const, length: 32 },
      ];

  const cells: string[] = [];
  const busStyle = [
    "shape=doubleArrow",
    "dashbearKind=systemBus",
    "arrowWidth=0.58",
    "arrowSize=0.06",
    "whiteSpace=wrap",
    "html=1",
    `fillColor=${theme.tokens.busFill}`,
    `strokeColor=${theme.tokens.busStroke}`,
    "strokeWidth=1.5",
    `fontColor=${theme.tokens.text}`,
    fontStyle(theme, theme.defaults.subFontSize + 1, true),
  ].join(";");
  cells.push(cellVertex(id, parent, label, busStyle, x, y, width, height));

  let minY = y;
  let maxY = y + height;
  taps.forEach((tap, idx) => {
    const tx = x + num(tap.xOffset, ((idx + 1) * width) / (taps.length + 1));
    const tapLen = num(tap.length, 38);
    const dir = tap.direction ?? "down";
    const tapStyle = [
      "edgeStyle=none",
      "dashbearKind=busTap",
      "startArrow=block",
      "endArrow=block",
      "startFill=1",
      "endFill=1",
      "startSize=5",
      "endSize=5",
      `strokeColor=${theme.tokens.busStroke}`,
      "strokeWidth=2.2",
      `fontColor=${theme.tokens.textMuted}`,
      fontStyle(theme, theme.defaults.subFontSize, false),
    ].join(";");
    if (dir === "up" || dir === "both") {
      cells.push(
        cellEdgePoints(
          `${id}-tap-u-${idx}`,
          parent,
          tap.label ?? "",
          tapStyle,
          tx,
          y,
          tx,
          y - tapLen,
        ),
      );
      minY = Math.min(minY, y - tapLen);
    }
    if (dir === "down" || dir === "both") {
      cells.push(
        cellEdgePoints(
          `${id}-tap-d-${idx}`,
          parent,
          dir === "both" ? "" : (tap.label ?? ""),
          tapStyle,
          tx,
          y + height,
          tx,
          y + height + tapLen,
        ),
      );
      maxY = Math.max(maxY, y + height + tapLen);
    }
  });

  return {
    id,
    primitive: "systemBus",
    cells,
    bounds: { x, y: minY, width, height: maxY - minY },
  };
}

/** 3. SRAM Bank / PE / 张量微结构阵列网格 + 底部短色标 */
export function buildMicroGrid(
  id: string,
  theme: ThemeSpec,
  params: Record<string, unknown> = {},
): PrimitiveOutput {
  const parent = str(params.parent, "1");
  const x = num(params.x, 40);
  const y = num(params.y, 40);
  const rows = Math.max(1, Math.min(10, Math.round(num(params.rows, 3))));
  const cols = Math.max(1, Math.min(12, Math.round(num(params.cols, 4))));
  const cellWidth = num(params.cellWidth, 24);
  const cellHeight = num(params.cellHeight, 20);
  const gap = num(params.gap, 4);
  const pad = 10;
  const title = str(params.title, "");
  const footerLabel = str(params.footerLabel ?? params.label, "SRAM 阵列");
  const role = str(params.colorRole, "primary");
  const highlightSet = new Set(
    Array.isArray(params.highlightCells)
      ? params.highlightCells.map(String)
      : [],
  );

  const topPad = title ? 24 : pad;
  const gridW = cols * cellWidth + (cols - 1) * gap;
  const gridH = rows * cellHeight + (rows - 1) * gap;
  const footerH = footerLabel ? 22 : 0;
  const totalW = Math.max(gridW + pad * 2, 112);
  const totalH = topPad + gridH + (footerH ? 8 + footerH + 6 : pad);

  const cells: string[] = [];
  const boxStyle = [
    "container=1",
    "collapsible=0",
    "recursiveResize=0",
    "dashbearKind=microGrid",
    `rounded=${theme.defaults.rounded}`,
    theme.defaults.rounded ? `arcSize=${theme.defaults.arcSize}` : "",
    "whiteSpace=wrap",
    "verticalAlign=top",
    "spacingTop=4",
    `fillColor=${theme.tokens.surface}`,
    `strokeColor=${theme.tokens.border}`,
    `strokeWidth=${theme.defaults.strokeWidth}`,
    `fontColor=${theme.tokens.text}`,
    fontStyle(theme, theme.defaults.subFontSize, true),
  ]
    .filter(Boolean)
    .join(";");
  cells.push(cellVertex(id, parent, title, boxStyle, x, y, totalW, totalH));

  const startX = Math.round((totalW - gridW) / 2);
  const baseFill = roleColor(theme, role, true);
  const baseStroke = roleColor(theme, role, false);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const key = `${r},${c}`;
      const isHi = highlightSet.has(key);
      const cStyle = [
        "dashbearKind=microCell",
        "rounded=0",
        `fillColor=${isHi ? theme.tokens.accentTint : baseFill}`,
        `strokeColor=${isHi ? theme.tokens.accent : baseStroke}`,
        `strokeWidth=${isHi ? 1.4 : 0.9}`,
      ].join(";");
      cells.push(
        cellVertex(
          `${id}-c-${r}-${c}`,
          id,
          "",
          cStyle,
          startX + c * (cellWidth + gap),
          topPad + r * (cellHeight + gap),
          cellWidth,
          cellHeight,
        ),
      );
    }
  }

  if (footerLabel) {
    const fStyle = [
      "dashbearKind=microFooter",
      "rounded=0",
      `fillColor=${baseFill}`,
      `strokeColor=${baseStroke}`,
      "strokeWidth=1",
      `fontColor=${theme.tokens.text}`,
      fontStyle(theme, theme.defaults.subFontSize, true),
    ].join(";");
    cells.push(
      cellVertex(
        `${id}-footer`,
        id,
        footerLabel,
        fStyle,
        pad,
        topPad + gridH + 8,
        totalW - pad * 2,
        footerH,
      ),
    );
  }

  return {
    id,
    primitive: "microGrid",
    cells,
    bounds: { x, y, width: totalW, height: totalH },
  };
}

/** 4. 左侧竖向问题/驱动色带 + 紧贴向右粗空心箭头 */
export function buildDriverBand(
  id: string,
  theme: ThemeSpec,
  params: Record<string, unknown> = {},
): PrimitiveOutput {
  const parent = str(params.parent, "1");
  const x = num(params.x, 24);
  const y = num(params.y, 40);
  const width = num(params.width, 136);
  const height = num(params.height, 96);
  const label = str(params.label, "科学问题一");
  const arrowLength = num(params.arrowLength, 56);
  const arrowLabel = str(params.arrowLabel, "");
  const arrowRole = str(params.arrowRole, "primary");

  const bandStyle = [
    "dashbearKind=driverBand",
    `rounded=${theme.defaults.rounded}`,
    "whiteSpace=wrap",
    "html=1",
    `fillColor=${theme.tokens.tagFill}`,
    `strokeColor=${theme.tokens.border}`,
    `strokeWidth=${theme.defaults.strokeWidth}`,
    `fontColor=${theme.tokens.text}`,
    fontStyle(theme, theme.defaults.nodeFontSize, true),
  ].join(";");

  const arrow = buildBlockArrow(`${id}-arrow`, theme, {
    parent,
    x: x + width + 4,
    y: y + height / 2,
    length: arrowLength,
    direction: "right",
    colorRole: arrowRole,
    hollow: true,
    label: arrowLabel,
  });

  return {
    id,
    primitive: "driverBand",
    cells: [
      cellVertex(id, parent, label, bandStyle, x, y, width, height),
      ...arrow.cells,
    ],
    bounds: { x, y, width: width + 4 + arrowLength, height },
  };
}

/** 5. 贴合主框左上角的高亮浮签标签 */
export function buildFloatingTag(
  id: string,
  theme: ThemeSpec,
  params: Record<string, unknown> = {},
): PrimitiveOutput {
  const parent = str(params.parent, "1");
  const x = num(params.x, 40);
  const y = num(params.y, 20);
  const width = num(params.width, 96);
  const height = num(params.height, 24);
  const label = str(params.label, "核心模块");
  const fill = str(params.fillColor, theme.tokens.tagFill);
  const fontColor = str(params.fontColor, theme.tokens.tagText);
  const style = [
    "dashbearKind=floatingTag",
    "rounded=0",
    "whiteSpace=wrap",
    `fillColor=${fill}`,
    `strokeColor=${theme.tokens.border}`,
    "strokeWidth=0.8",
    `fontColor=${fontColor}`,
    fontStyle(theme, theme.defaults.subFontSize, true),
  ].join(";");

  return {
    id,
    primitive: "floatingTag",
    cells: [cellVertex(id, parent, label, style, x, y, width, height)],
    bounds: { x, y, width, height },
  };
}

/** 6. 真正可拖动嵌套的 container=1 域容器 */
export function buildDomainZone(
  id: string,
  theme: ThemeSpec,
  params: Record<string, unknown> = {},
): PrimitiveOutput {
  const parent = str(params.parent, "1");
  const x = num(params.x, 32);
  const y = num(params.y, 32);
  const width = num(params.width, 360);
  const height = num(params.height, 200);
  const label = str(params.label, "系统功能域");
  const dashed = bool(params.dashed, true);
  const fill = str(params.fillColor, theme.tokens.surfaceAlt);
  const stroke = str(
    params.strokeColor,
    dashed ? theme.tokens.borderMuted : theme.tokens.border,
  );
  const align = str(params.titleAlign, "left");
  const style = [
    "container=1",
    "collapsible=0",
    "recursiveResize=0",
    "dashbearKind=domainZone",
    `rounded=${theme.defaults.rounded}`,
    theme.defaults.rounded ? `arcSize=${theme.defaults.arcSize}` : "",
    dashed ? "dashed=1;dashPattern=6 4" : "dashed=0",
    "whiteSpace=wrap",
    "verticalAlign=top",
    `align=${align}`,
    "spacingTop=6",
    "spacingLeft=10",
    `fillColor=${fill}`,
    `strokeColor=${stroke}`,
    `strokeWidth=${dashed ? 1.2 : theme.defaults.strokeWidth}`,
    `fontColor=${theme.tokens.text}`,
    fontStyle(theme, theme.defaults.nodeFontSize, true),
  ]
    .filter(Boolean)
    .join(";");

  return {
    id,
    primitive: "domainZone",
    cells: [cellVertex(id, parent, label, style, x, y, width, height)],
    bounds: { x, y, width, height },
  };
}

/** 7. 梯形硬件 MUX / Merge 汇聚符号 */
export function buildMuxTrapezoid(
  id: string,
  theme: ThemeSpec,
  params: Record<string, unknown> = {},
): PrimitiveOutput {
  const parent = str(params.parent, "1");
  const x = num(params.x, 40);
  const y = num(params.y, 40);
  const width = num(params.width, 44);
  const height = num(params.height, 84);
  const label = str(params.label, "MUX");
  const orientation = str(params.orientation, "east");
  const rotMap: Record<string, number> = {
    south: 0,
    west: 90,
    north: 180,
    east: 270,
  };
  const rotation = rotMap[orientation] ?? 270;
  const role = str(params.colorRole, "secondary");
  const style = [
    "shape=trapezoid",
    "perimeter=trapezoidPerimeter",
    "dashbearKind=muxTrapezoid",
    `rotation=${rotation}`,
    "whiteSpace=wrap",
    `fillColor=${roleColor(theme, role, true)}`,
    `strokeColor=${roleColor(theme, role, false)}`,
    `strokeWidth=${theme.defaults.strokeWidth}`,
    `fontColor=${theme.tokens.text}`,
    fontStyle(theme, theme.defaults.subFontSize, true),
  ].join(";");

  return {
    id,
    primitive: "muxTrapezoid",
    cells: [cellVertex(id, parent, label, style, x, y, width, height)],
    bounds: { x, y, width, height },
  };
}

/** 8. 可视化环形缓冲队列（对标 REPS / CEIO） */
export function buildRingBuffer(
  id: string,
  theme: ThemeSpec,
  params: Record<string, unknown> = {},
): PrimitiveOutput {
  const parent = str(params.parent, "1");
  const x = num(params.x, 40);
  const y = num(params.y, 40);
  const size = num(params.size, 132);
  const segments = Math.max(4, Math.min(12, Math.round(num(params.segments, 8))));
  const occupied = new Set(
    Array.isArray(params.occupiedIndices)
      ? params.occupiedIndices.map((v) => Number(v))
      : [0, 1, 2],
  );
  const headIndex = num(params.headIndex, 0);
  const label = str(params.label, "Ring Buffer");

  const cells: string[] = [];
  const groupStyle = [
    "container=1",
    "collapsible=0",
    "recursiveResize=0",
    "dashbearKind=ringBuffer",
    "fillColor=none",
    "strokeColor=none",
  ].join(";");
  cells.push(cellVertex(id, parent, "", groupStyle, x, y, size, size + 24));

  // 外环与内圆
  const outerStyle = [
    "ellipse",
    "dashbearKind=ringOuter",
    `fillColor=${theme.tokens.surfaceAlt}`,
    `strokeColor=${theme.tokens.border}`,
    "strokeWidth=1.4",
  ].join(";");
  cells.push(cellVertex(`${id}-outer`, id, "", outerStyle, 0, 0, size, size));

  const cx = size / 2;
  const cy = size / 2;
  const ringR = size * 0.39;
  const slotSize = Math.max(14, Math.round(size * 0.13));
  for (let i = 0; i < segments; i++) {
    const angle = (-Math.PI / 2) + (2 * Math.PI * i) / segments;
    const sx = cx + ringR * Math.cos(angle) - slotSize / 2;
    const sy = cy + ringR * Math.sin(angle) - slotSize / 2;
    const isOcc = occupied.has(i);
    const isHead = i === headIndex;
    const sStyle = [
      "rounded=1",
      "arcSize=20",
      "dashbearKind=ringSlot",
      `fillColor=${isHead ? theme.tokens.accentTint : isOcc ? theme.tokens.primaryTint : theme.tokens.surface}`,
      `strokeColor=${isHead ? theme.tokens.accent : isOcc ? theme.tokens.primary : theme.tokens.borderMuted}`,
      `strokeWidth=${isHead ? 1.6 : 1}`,
      `fontColor=${theme.tokens.text}`,
      fontStyle(theme, 11, isHead),
    ].join(";");
    cells.push(
      cellVertex(
        `${id}-s-${i}`,
        id,
        isHead ? "H" : String(i),
        sStyle,
        sx,
        sy,
        slotSize,
        slotSize,
      ),
    );
  }

  const innerSize = Math.round(size * 0.34);
  const innerStyle = [
    "ellipse",
    "dashbearKind=ringCenter",
    `fillColor=${theme.tokens.surface}`,
    `strokeColor=${theme.tokens.borderMuted}`,
    "strokeWidth=1",
    `fontColor=${theme.tokens.text}`,
    fontStyle(theme, theme.defaults.subFontSize, true),
  ].join(";");
  cells.push(
    cellVertex(
      `${id}-inner`,
      id,
      `${occupied.size}/${segments}`,
      innerStyle,
      (size - innerSize) / 2,
      (size - innerSize) / 2,
      innerSize,
      innerSize,
    ),
  );

  if (label) {
    const lStyle = [
      "text",
      "dashbearKind=ringLabel",
      "strokeColor=none",
      "fillColor=none",
      "align=center",
      `fontColor=${theme.tokens.text}`,
      fontStyle(theme, theme.defaults.subFontSize, true),
    ].join(";");
    cells.push(cellVertex(`${id}-label`, id, label, lStyle, 0, size + 2, size, 20));
  }

  return {
    id,
    primitive: "ringBuffer",
    cells,
    bounds: { x, y, width: size, height: size + 24 },
  };
}

/** 9. 可视化槽位队列/FIFO，带占用灰格与指针（对标 SRNIC / Ensō） */
export function buildSlotQueue(
  id: string,
  theme: ThemeSpec,
  params: Record<string, unknown> = {},
): PrimitiveOutput {
  const parent = str(params.parent, "1");
  const x = num(params.x, 40);
  const y = num(params.y, 40);
  const slots = Math.max(2, Math.min(12, Math.round(num(params.slots, 6))));
  const occupied = Math.max(0, Math.min(slots, Math.round(num(params.occupied, 3))));
  const slotWidth = num(params.slotWidth, 24);
  const slotHeight = num(params.slotHeight, 24);
  const orientation = str(params.orientation, "horizontal");
  const label = str(params.label, "TX FIFO");
  const headIndex = num(params.headIndex, 0);
  const tailIndex = num(params.tailIndex, Math.min(slots - 1, occupied));

  const isHoriz = orientation !== "vertical";
  const bodyW = isHoriz ? slots * slotWidth : slotWidth;
  const bodyH = isHoriz ? slotHeight : slots * slotHeight;
  const labelH = label ? 20 : 0;
  const totalW = Math.max(bodyW, 96);
  const totalH = bodyH + labelH + 16;

  const cells: string[] = [];
  const groupStyle = [
    "container=1",
    "collapsible=0",
    "recursiveResize=0",
    "dashbearKind=slotQueue",
    "fillColor=none",
    "strokeColor=none",
  ].join(";");
  cells.push(cellVertex(id, parent, "", groupStyle, x, y, totalW, totalH));

  const offsetX = Math.round((totalW - bodyW) / 2);
  const offsetY = labelH;
  for (let i = 0; i < slots; i++) {
    const sx = isHoriz ? offsetX + i * slotWidth : offsetX;
    const sy = isHoriz ? offsetY : offsetY + i * slotHeight;
    const isOcc = i < occupied;
    const isPtr = i === headIndex || i === tailIndex;
    const sStyle = [
      "dashbearKind=queueSlot",
      "rounded=0",
      `fillColor=${isOcc ? theme.tokens.busFill : theme.tokens.surface}`,
      `strokeColor=${isPtr ? theme.tokens.primary : theme.tokens.border}`,
      `strokeWidth=${isPtr ? 1.5 : 1}`,
      `fontColor=${theme.tokens.text}`,
      fontStyle(theme, 11, isPtr),
    ].join(";");
    const mark = i === headIndex ? "H" : i === tailIndex ? "T" : "";
    cells.push(
      cellVertex(`${id}-slot-${i}`, id, mark, sStyle, sx, sy, slotWidth, slotHeight),
    );
  }

  if (label) {
    const lStyle = [
      "text",
      "dashbearKind=queueLabel",
      "strokeColor=none",
      "fillColor=none",
      "align=center",
      `fontColor=${theme.tokens.text}`,
      fontStyle(theme, theme.defaults.subFontSize, true),
    ].join(";");
    cells.push(cellVertex(`${id}-label`, id, label, lStyle, 0, 0, totalW, labelH));
  }

  return {
    id,
    primitive: "slotQueue",
    cells,
    bounds: { x, y, width: totalW, height: totalH },
  };
}

/** 10. 位图/2D Cell 网格，支持高亮指定创新/占用格（对标 OBM / OpenRDMA） */
export function buildBitmapGrid(
  id: string,
  theme: ThemeSpec,
  params: Record<string, unknown> = {},
): PrimitiveOutput {
  const parent = str(params.parent, "1");
  const x = num(params.x, 40);
  const y = num(params.y, 40);
  const rows = Math.max(1, Math.min(8, Math.round(num(params.rows, 2))));
  const cols = Math.max(2, Math.min(16, Math.round(num(params.cols, 8))));
  const cellSize = num(params.cellSize, 20);
  const label = str(params.label, "ACK Bitmap");
  const activeSet = new Set(
    Array.isArray(params.activeCells)
      ? params.activeCells.map(String)
      : ["0,0", "0,1", "0,2", "0,4", "1,0", "1,3"],
  );
  const highlightSet = new Set(
    Array.isArray(params.highlightCells)
      ? params.highlightCells.map(String)
      : ["0,3"],
  );

  const labelH = label ? 20 : 0;
  const gridW = cols * cellSize;
  const gridH = rows * cellSize;
  const totalW = Math.max(gridW, 108);
  const totalH = labelH + gridH + 4;
  const startX = Math.round((totalW - gridW) / 2);

  const cells: string[] = [];
  const groupStyle = [
    "container=1",
    "collapsible=0",
    "recursiveResize=0",
    "dashbearKind=bitmapGrid",
    "fillColor=none",
    "strokeColor=none",
  ].join(";");
  cells.push(cellVertex(id, parent, "", groupStyle, x, y, totalW, totalH));

  if (label) {
    const lStyle = [
      "text",
      "dashbearKind=bitmapLabel",
      "strokeColor=none",
      "fillColor=none",
      "align=center",
      `fontColor=${theme.tokens.text}`,
      fontStyle(theme, theme.defaults.subFontSize, true),
    ].join(";");
    cells.push(cellVertex(`${id}-label`, id, label, lStyle, 0, 0, totalW, labelH));
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const k = `${r},${c}`;
      const isHi = highlightSet.has(k);
      const isAct = activeSet.has(k);
      const fill = isHi
        ? theme.tokens.accentTint
        : isAct
          ? theme.tokens.primaryTint
          : theme.tokens.surface;
      const stroke = isHi
        ? theme.tokens.accent
        : isAct
          ? theme.tokens.primary
          : theme.tokens.borderMuted;
      const bStyle = [
        "dashbearKind=bitmapCell",
        "rounded=0",
        `fillColor=${fill}`,
        `strokeColor=${stroke}`,
        `strokeWidth=${isHi ? 1.5 : 0.9}`,
        `fontColor=${theme.tokens.text}`,
        fontStyle(theme, 11, isHi),
      ].join(";");
      cells.push(
        cellVertex(
          `${id}-b-${r}-${c}`,
          id,
          isHi ? "!" : isAct ? "1" : "0",
          bStyle,
          startX + c * cellSize,
          labelH + r * cellSize,
          cellSize,
          cellSize,
        ),
      );
    }
  }

  return {
    id,
    primitive: "bitmapGrid",
    cells,
    bounds: { x, y, width: totalW, height: totalH },
  };
}

/** 11. 编号事件圆球徽章 ①–⑨ / 1–9（对标 Tonic / REPS） */
export function buildStepBadge(
  id: string,
  theme: ThemeSpec,
  params: Record<string, unknown> = {},
): PrimitiveOutput {
  const parent = str(params.parent, "1");
  const x = num(params.x, 40);
  const y = num(params.y, 40);
  const step = Math.max(1, Math.min(9, Math.round(num(params.step, 1))));
  const size = num(params.size, 22);
  const accent = bool(params.accent, false);
  const circled = str(params.styleVariant, "number") === "circled";
  const glyphs = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨"];
  const text = str(params.label, circled ? glyphs[step - 1] : String(step));
  const stroke = accent ? theme.tokens.accent : theme.tokens.primary;
  const fill = accent ? theme.tokens.accentTint : theme.tokens.primaryTint;
  const style = [
    "ellipse",
    "dashbearKind=stepBadge",
    `fillColor=${fill}`,
    `strokeColor=${stroke}`,
    "strokeWidth=1.5",
    `fontColor=${theme.tokens.text}`,
    fontStyle(theme, theme.defaults.subFontSize, true),
  ].join(";");

  return {
    id,
    primitive: "stepBadge",
    cells: [cellVertex(id, parent, text, style, x, y, size, size)],
    bounds: { x, y, width: size, height: size },
  };
}

/** 12. 按精确数值比例切分的延迟/容量/位段水平比例条 */
export function buildRatioBar(
  id: string,
  theme: ThemeSpec,
  params: Record<string, unknown> = {},
): PrimitiveOutput {
  const parent = str(params.parent, "1");
  const x = num(params.x, 40);
  const y = num(params.y, 40);
  const width = num(params.width, 360);
  const height = num(params.height, 28);
  const title = str(params.title ?? params.label, "");
  const rawSegments = Array.isArray(params.segments)
    ? (params.segments as Array<{
        label?: string;
        value?: number;
        colorRole?: string;
      }>)
    : [
        { label: "热态 4B", value: 4, colorRole: "primary" },
        { label: "索引 8B", value: 8, colorRole: "secondary" },
        { label: "统计 4B", value: 4, colorRole: "accent" },
      ];
  const totalVal =
    rawSegments.reduce((s, item) => s + Math.max(0.01, num(item.value, 1)), 0) ||
    1;
  const titleH = title ? 20 : 0;
  const totalH = titleH + height;

  const cells: string[] = [];
  const groupStyle = [
    "container=1",
    "collapsible=0",
    "recursiveResize=0",
    "dashbearKind=ratioBar",
    "fillColor=none",
    "strokeColor=none",
  ].join(";");
  cells.push(cellVertex(id, parent, "", groupStyle, x, y, width, totalH));

  if (title) {
    const tStyle = [
      "text",
      "dashbearKind=ratioTitle",
      "strokeColor=none",
      "fillColor=none",
      "align=left",
      `fontColor=${theme.tokens.text}`,
      fontStyle(theme, theme.defaults.subFontSize, true),
    ].join(";");
    cells.push(cellVertex(`${id}-title`, id, title, tStyle, 0, 0, width, titleH));
  }

  let cursor = 0;
  rawSegments.forEach((seg, idx) => {
    const val = Math.max(0.01, num(seg.value, 1));
    const segW =
      idx === rawSegments.length - 1
        ? width - cursor
        : Math.max(24, Math.round((val / totalVal) * width));
    const role = seg.colorRole ?? (idx % 2 === 0 ? "primary" : "secondary");
    const sStyle = [
      "dashbearKind=ratioSegment",
      "rounded=0",
      "whiteSpace=wrap",
      `fillColor=${roleColor(theme, role, true)}`,
      `strokeColor=${roleColor(theme, role, false)}`,
      "strokeWidth=1.1",
      `fontColor=${theme.tokens.text}`,
      fontStyle(theme, theme.defaults.subFontSize, true),
    ].join(";");
    cells.push(
      cellVertex(
        `${id}-seg-${idx}`,
        id,
        seg.label ?? String(val),
        sStyle,
        cursor,
        titleH,
        segW,
        height,
      ),
    );
    cursor += segW;
  });

  return {
    id,
    primitive: "ratioBar",
    cells,
    bounds: { x, y, width, height: totalH },
  };
}

/** 13. 并发锁域/同步边界标注带（对标 Dorado） */
export function buildLockBadge(
  id: string,
  theme: ThemeSpec,
  params: Record<string, unknown> = {},
): PrimitiveOutput {
  const parent = str(params.parent, "1");
  const x = num(params.x, 40);
  const y = num(params.y, 40);
  const width = num(params.width, 144);
  const height = num(params.height, 26);
  const lockType = str(params.lockType, "atomic");
  const prefixMap: Record<string, string> = {
    mutex: "[LOCK]",
    rwlock: "[RW]",
    atomic: "[CAS]",
    barrier: "[SYNC]",
  };
  const prefix = prefixMap[lockType] ?? "[SYNC]";
  const label = str(params.label, `${prefix} 原子同步域`);
  const style = [
    "dashbearKind=lockBadge",
    "rounded=1",
    "arcSize=18",
    "dashed=1",
    "dashPattern=4 3",
    "whiteSpace=wrap",
    `fillColor=${theme.tokens.warningTint}`,
    `strokeColor=${theme.tokens.warning}`,
    "strokeWidth=1.3",
    `fontColor=${theme.tokens.text}`,
    fontStyle(theme, theme.defaults.subFontSize, true),
  ].join(";");

  return {
    id,
    primitive: "lockBadge",
    cells: [cellVertex(id, parent, label, style, x, y, width, height)],
    bounds: { x, y, width, height },
  };
}

/** 14. 规范实物实拍替换槽（虚线冷灰蓝相框，适配科技部令第 24 号不造假原则） */
export function buildPhotoSlot(
  id: string,
  theme: ThemeSpec,
  params: Record<string, unknown> = {},
): PrimitiveOutput {
  const parent = str(params.parent, "1");
  const x = num(params.x, 40);
  const y = num(params.y, 40);
  const width = num(params.width, 220);
  const height = num(params.height, 132);
  const label = str(
    params.label,
    "【待替换实拍】\n参研实物/平台",
  );
  const style = [
    "dashbearKind=photoSlot",
    "rounded=0",
    "dashed=1",
    "dashPattern=6 4",
    "whiteSpace=wrap",
    "align=center",
    "verticalAlign=middle",
    `fillColor=${theme.tokens.surfaceAlt}`,
    `strokeColor=${theme.tokens.borderMuted}`,
    "strokeWidth=1.4",
    `fontColor=${theme.tokens.textMuted}`,
    fontStyle(theme, theme.defaults.subFontSize, true),
  ].join(";");

  return {
    id,
    primitive: "photo-slot",
    cells: [cellVertex(id, parent, label, style, x, y, width, height)],
    bounds: { x, y, width, height },
  };
}

/** 15. 内嵌高清图元画框（示范无分号 image=data:image/png,<base64> 语法） */
export function buildImageEmbedFrame(
  id: string,
  theme: ThemeSpec,
  params: Record<string, unknown> = {},
): PrimitiveOutput {
  const parent = str(params.parent, "1");
  const x = num(params.x, 40);
  const y = num(params.y, 40);
  const width = num(params.width, 220);
  const height = num(params.height, 152);
  const caption = str(params.label ?? params.caption, "(a) 原图示意 · 来源注明");
  const rawImage = str(
    params.image,
    `data:image/png,${DEMO_PLACEHOLDER_PNG_BASE64}`,
  );
  const pad = 8;
  const captionH = caption ? 28 : 0;
  const imgW = Math.max(24, width - pad * 2);
  const imgH = Math.max(24, height - pad * 2 - captionH);

  const cells: string[] = [];
  const frameStyle = [
    "container=1",
    "collapsible=0",
    "recursiveResize=0",
    "dashbearKind=imageEmbedFrame",
    "rounded=0",
    `fillColor=${theme.tokens.surface}`,
    `strokeColor=${theme.tokens.border}`,
    "strokeWidth=1.2",
  ].join(";");
  cells.push(cellVertex(id, parent, "", frameStyle, x, y, width, height));

  const imgStyle = [
    "shape=image",
    "dashbearKind=imageAnchor",
    "imageAspect=1",
    "aspect=fixed",
    "verticalLabelPosition=bottom",
    "verticalAlign=top",
    "strokeColor=none",
    "fillColor=none",
    `image=${rawImage}`,
  ].join(";");
  cells.push(cellVertex(`${id}-img`, id, "", imgStyle, pad, pad, imgW, imgH));

  if (caption) {
    const capStyle = [
      "dashbearKind=imageFrameLabel",
      "rounded=0",
      "whiteSpace=wrap",
      "align=center",
      "verticalAlign=middle",
      `fillColor=${theme.tokens.surfaceAlt}`,
      `strokeColor=${theme.tokens.borderMuted}`,
      "strokeWidth=0.6",
      `fontColor=${theme.tokens.text}`,
      fontStyle(theme, theme.defaults.subFontSize, true),
    ].join(";");
    cells.push(
      cellVertex(
        `${id}-cap`,
        id,
        caption,
        capStyle,
        0,
        height - captionH,
        width,
        captionH,
      ),
    );
  }

  return {
    id,
    primitive: "image-embed-frame",
    cells,
    bounds: { x, y, width, height },
  };
}

/** 16. 左侧通高竖排总标题栏（展厅展板标杆元素） */
export function buildVerticalSpineBanner(
  id: string,
  theme: ThemeSpec,
  params: Record<string, unknown> = {},
): PrimitiveOutput {
  const parent = str(params.parent, "1");
  const x = num(params.x, 16);
  const y = num(params.y, 20);
  const width = num(params.width, 44);
  const height = num(params.height, 360);
  const label = str(params.label, "总体技术架构");
  const role = str(params.colorRole, "primary");
  const fill = str(params.fillColor, roleColor(theme, role, false));
  const style = [
    "dashbearKind=verticalSpineBanner",
    "rounded=0",
    "horizontal=0",
    "whiteSpace=wrap",
    "align=center",
    "verticalAlign=middle",
    `fillColor=${fill}`,
    `strokeColor=${fill}`,
    "strokeWidth=1.5",
    "fontColor=#FFFFFF",
    fontStyle(theme, theme.defaults.titleFontSize, true),
  ].join(";");

  return {
    id,
    primitive: "vertical-spine-banner",
    cells: [cellVertex(id, parent, label, style, x, y, width, height)],
    bounds: { x, y, width, height },
  };
}

/** 17. 右侧对齐各层的语义价值护航标签列 */
export function buildSemanticFeatureRail(
  id: string,
  theme: ThemeSpec,
  params: Record<string, unknown> = {},
): PrimitiveOutput {
  const parent = str(params.parent, "1");
  const x = num(params.x, 660);
  const y = num(params.y, 20);
  const width = num(params.width, 80);
  const items = Array.isArray(params.items)
    ? params.items.map(String).filter(Boolean)
    : ["高吞吐", "低尾延", "强隔离", "可演进"];
  const gap = Math.max(0, num(params.gap, 12));
  const totalHeight = num(params.height, 360);
  const itemHeight =
    params.itemHeight !== undefined
      ? num(params.itemHeight, 60)
      : Math.max(
          28,
          Math.floor((totalHeight - gap * Math.max(0, items.length - 1)) / Math.max(1, items.length)),
        );
  const actualH =
    items.length * itemHeight + Math.max(0, items.length - 1) * gap;

  const cells: string[] = [];
  const groupStyle = [
    "container=1",
    "collapsible=0",
    "recursiveResize=0",
    "dashbearKind=semanticFeatureRail",
    "fillColor=none",
    "strokeColor=none",
  ].join(";");
  cells.push(cellVertex(id, parent, "", groupStyle, x, y, width, actualH));

  items.forEach((text, idx) => {
    const tagStyle = [
      "dashbearKind=semanticRailTag",
      "rounded=0",
      "whiteSpace=wrap",
      "align=center",
      "verticalAlign=middle",
      `fillColor=${theme.tokens.tagFill}`,
      `strokeColor=${theme.tokens.primary}`,
      "strokeWidth=1.2",
      `fontColor=${theme.tokens.tagText}`,
      fontStyle(theme, theme.defaults.subFontSize, true),
    ].join(";");
    cells.push(
      cellVertex(
        `${id}-t-${idx}`,
        id,
        text,
        tagStyle,
        0,
        idx * (itemHeight + gap),
        width,
        itemHeight,
      ),
    );
  });

  return {
    id,
    primitive: "semantic-feature-rail",
    cells,
    bounds: { x, y, width, height: actualH },
  };
}

export const PRIMITIVE_CATALOG: PrimitiveDescriptor[] = [
  {
    name: "blockArrow",
    title: "语义块箭头",
    category: "flow",
    description: "粗空心/半填充语义方向块箭头，支持水平/垂直/带标注，强化主视觉动线。",
    defaultParams: { direction: "right", length: 120, hollow: true, colorRole: "primary" },
  },
  {
    name: "systemBus",
    title: "双向硬件系统总线",
    category: "hardware",
    description: "宽双向片上互连总线，自动附带上下接口吸附短箭头。",
    defaultParams: { width: 480, height: 28, label: "片上双向高速总线" },
  },
  {
    name: "microGrid",
    title: "硬件微结构阵列",
    category: "hardware",
    description: "SRAM Bank / PE / 张量阵列网格（rows×cols）与底部短色标。",
    defaultParams: { rows: 3, cols: 4, footerLabel: "SRAM 阵列", colorRole: "primary" },
  },
  {
    name: "driverBand",
    title: "左侧问题驱动带",
    category: "structure",
    description: "左侧竖向问题/输入色带与紧贴向右粗空心箭头，建立强因果阅读动线。",
    defaultParams: { width: 136, height: 96, label: "科学问题一", arrowLength: 56 },
  },
  {
    name: "floatingTag",
    title: "左上高亮浮签",
    category: "annotation",
    description: "贴合主框左上角的高亮浮签标签，替代厚重深色卡片顶栏。",
    defaultParams: { width: 96, height: 24, label: "核心模块" },
  },
  {
    name: "domainZone",
    title: "可拖动嵌套域容器",
    category: "structure",
    description: "标准 container=1;collapsible=0;recursiveResize=0 嵌套域框，拖曳不散架。",
    defaultParams: { width: 360, height: 200, label: "系统功能域", dashed: true },
  },
  {
    name: "muxTrapezoid",
    title: "梯形 MUX / Merge",
    category: "hardware",
    description: "梯形硬件多路复用器/合流汇聚符号，支持四向旋转。",
    defaultParams: { width: 44, height: 84, label: "MUX", orientation: "east" },
  },
  {
    name: "ringBuffer",
    title: "环形缓冲队列",
    category: "mechanism",
    description: "可视化环形缓冲队列（对标 REPS/CEIO），带占用槽与头指针。",
    defaultParams: { size: 132, segments: 8, label: "Ring Buffer" },
  },
  {
    name: "slotQueue",
    title: "槽位 FIFO 队列",
    category: "hardware",
    description: "可视化槽位队列（对标 SRNIC/Ensō），带占用灰格与 H/T 指针。",
    defaultParams: { slots: 6, occupied: 3, label: "TX FIFO" },
  },
  {
    name: "bitmapGrid",
    title: "2D 位图网格",
    category: "mechanism",
    description: "位图/2D Cell 网格（对标 OBM/OpenRDMA），支持高亮异常/创新格。",
    defaultParams: { rows: 2, cols: 8, label: "ACK Bitmap" },
  },
  {
    name: "stepBadge",
    title: "编号事件圆球徽章",
    category: "mechanism",
    description: "编号事件圆球徽章 ①–⑨ / 1–9（对标 Tonic/REPS），清晰标识时序分镜。",
    defaultParams: { step: 1, size: 22, styleVariant: "number" },
  },
  {
    name: "ratioBar",
    title: "数值比例分段条",
    category: "annotation",
    description: "按精确数值比例切分的延迟/容量/报文位段水平比例条。",
    defaultParams: { width: 360, height: 28, title: "位段分布" },
  },
  {
    name: "lockBadge",
    title: "并发锁域标注带",
    category: "mechanism",
    description: "并发锁域/同步边界标注带（对标 Dorado），标明原子与临界区边界。",
    defaultParams: { width: 144, height: 26, lockType: "atomic" },
  },
  {
    name: "photo-slot",
    title: "实物实拍替换槽",
    category: "annotation",
    description: "虚线冷灰蓝实拍占位框（适配科技部令第 24 号不造假原则）。",
    defaultParams: { width: 220, height: 132, label: "【待替换实拍】\n参研实物/平台" },
  },
  {
    name: "image-embed-frame",
    title: "内嵌高清图元画框",
    category: "annotation",
    description: "示范无分号 image=data:image/png,<base64> 语法与白底无变形图框。",
    defaultParams: { width: 220, height: 152, label: "(a) 原图示意 · 来源注明" },
  },
  {
    name: "vertical-spine-banner",
    title: "左通高竖排总标题栏",
    category: "structure",
    description: "展厅级四层展板左侧通高竖排标题栏（horizontal=0）。",
    defaultParams: { width: 44, height: 360, label: "总体技术架构" },
  },
  {
    name: "semantic-feature-rail",
    title: "右侧语义护航标签列",
    category: "annotation",
    description: "对齐各技术层的右侧竖列价值特性标签。",
    defaultParams: { width: 80, height: 360, items: ["高吞吐", "低尾延", "强隔离", "可演进"] },
  },
];

const BUILDERS: Record<
  PrimitiveName,
  (id: string, theme: ThemeSpec, params?: Record<string, unknown>) => PrimitiveOutput
> = {
  blockArrow: buildBlockArrow,
  systemBus: buildSystemBus,
  microGrid: buildMicroGrid,
  driverBand: buildDriverBand,
  floatingTag: buildFloatingTag,
  domainZone: buildDomainZone,
  muxTrapezoid: buildMuxTrapezoid,
  ringBuffer: buildRingBuffer,
  slotQueue: buildSlotQueue,
  bitmapGrid: buildBitmapGrid,
  stepBadge: buildStepBadge,
  ratioBar: buildRatioBar,
  lockBadge: buildLockBadge,
  "photo-slot": buildPhotoSlot,
  "image-embed-frame": buildImageEmbedFrame,
  "vertical-spine-banner": buildVerticalSpineBanner,
  "semantic-feature-rail": buildSemanticFeatureRail,
};

export function listPrimitives(): PrimitiveDescriptor[] {
  return PRIMITIVE_CATALOG;
}

export function buildPrimitive(
  name: PrimitiveName,
  id: string,
  themeOrId: ThemeSpec | string = "paper-arch",
  params: Record<string, unknown> = {},
): PrimitiveOutput {
  const builder = BUILDERS[name];
  if (!builder) throw Error("未知软装原语 " + name);
  const theme = typeof themeOrId === "string" ? getTheme(themeOrId) : themeOrId;
  return builder(id, theme, params);
}

export function emitPrimitive(options: {
  name: PrimitiveName;
  theme?: string;
  label?: string;
  params?: Record<string, unknown>;
  id?: string;
  wrapDocument?: boolean;
}) {
  const theme = getTheme(options.theme ?? "paper-arch");
  const mergedParams: Record<string, unknown> = {
    ...(options.params ?? {}),
    ...(options.label !== undefined ? { label: options.label } : {}),
  };
  const out = buildPrimitive(
    options.name,
    options.id ?? `prim-${options.name}`,
    theme,
    mergedParams,
  );
  const fragment = out.cells.join("\n");
  const xml =
    options.wrapDocument === false
      ? fragment
      : wrapMxGraphModel(
          out.cells,
          Math.max(400, Math.ceil(out.bounds.x + out.bounds.width + 60)),
          Math.max(240, Math.ceil(out.bounds.y + out.bounds.height + 60)),
        );
  return {
    primitive: options.name,
    theme: theme.id,
    id: out.id,
    bounds: out.bounds,
    cellCount: out.cells.length,
    fragment,
    xml,
  };
}
