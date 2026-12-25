import type { DiagramIR, IRFlow, IRNode, IRZone } from "../ir.js";
import type { ThemeSpec } from "../palettes.js";

export interface PlacedZone {
  zone: IRZone;
  parentId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  absX: number;
  absY: number;
}

export interface PlacedNode {
  node: IRNode;
  parentId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  absX: number;
  absY: number;
}

export interface PlacedBus {
  id: string;
  label: string;
  parentId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  taps: Array<{ xOffset: number; direction: "up" | "down" | "both"; length: number }>;
}

export interface RoutedFlow {
  flow: IRFlow;
  parentId: string;
  waypoints: Array<{ x: number; y: number }>;
}

export interface PositionedGraph {
  engine: string;
  width: number;
  height: number;
  zones: PlacedZone[];
  nodes: PlacedNode[];
  bus?: PlacedBus;
  flows: RoutedFlow[];
}

export interface LayoutEngine {
  id: string;
  layout(ir: DiagramIR, theme: ThemeSpec): Promise<PositionedGraph>;
}

/** 估算节点自然宽高（包含微结构原语的固有尺寸） */
export function estimateNodeSize(node: IRNode, theme: ThemeSpec): {
  width: number;
  height: number;
} {
  if (node.width && node.height) {
    return { width: Math.round(node.width), height: Math.round(node.height) };
  }
  const m = node.micro ?? {};
  switch (node.kind) {
    case "microGrid": {
      const rows = Number(m.rows ?? 3);
      const cols = Number(m.cols ?? 4);
      const cw = Number(m.cellWidth ?? 24);
      const ch = Number(m.cellHeight ?? 20);
      const gap = Number(m.gap ?? 4);
      const w = Math.max(cols * cw + (cols - 1) * gap + 20, 118);
      const h = (m.title ? 24 : 10) + rows * ch + (rows - 1) * gap + 36;
      return { width: node.width ?? w, height: node.height ?? h };
    }
    case "slotQueue": {
      const slots = Number(m.slots ?? 6);
      const sw = Number(m.slotWidth ?? 24);
      const sh = Number(m.slotHeight ?? 24);
      const vert = m.orientation === "vertical";
      return {
        width: node.width ?? Math.max(vert ? sw + 24 : slots * sw, 108),
        height: node.height ?? (vert ? slots * sh + 36 : sh + 36),
      };
    }
    case "ringBuffer": {
      const sz = Number(m.size ?? 128);
      return { width: node.width ?? sz, height: node.height ?? sz + 24 };
    }
    case "bitmapGrid": {
      const rows = Number(m.rows ?? 2);
      const cols = Number(m.cols ?? 8);
      const cs = Number(m.cellSize ?? 20);
      return {
        width: node.width ?? Math.max(cols * cs, 112),
        height: node.height ?? rows * cs + 26,
      };
    }
    case "muxTrapezoid":
      return { width: node.width ?? 48, height: node.height ?? 84 };
    case "ratioBar":
      return { width: node.width ?? 320, height: node.height ?? 48 };
    case "lockBadge":
      return { width: node.width ?? 144, height: node.height ?? 28 };
    case "stepBadge":
      return { width: node.width ?? 24, height: node.height ?? 24 };
    case "decision":
      return { width: node.width ?? 112, height: node.height ?? 62 };
    case "tag":
      return { width: node.width ?? 96, height: node.height ?? 26 };
    default: {
      const fs = theme.defaults.nodeFontSize;
      const lines = [node.label, ...(node.sublabel ? [node.sublabel] : [])];
      const maxChars = Math.max(
        ...lines.map((s) => {
          const han = s.match(/\p{Script=Han}/gu)?.length ?? 0;
          return han + (s.length - han) * 0.62;
        }),
      );
      const estW = Math.max(108, Math.min(200, Math.ceil(maxChars * fs + 28)));
      const estH = node.sublabel ? 54 : 42;
      return { width: node.width ?? estW, height: node.height ?? estH };
    }
  }
}
