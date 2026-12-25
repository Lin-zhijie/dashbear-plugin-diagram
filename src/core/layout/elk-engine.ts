import ELKModule from "elkjs/lib/elk.bundled.js";
import type { ELK as ELKInstance, ElkExtendedEdge, ElkNode } from "elkjs/lib/elk-api.js";
import type { DiagramIR, IRZone } from "../ir.js";
import type { ThemeSpec } from "../palettes.js";
import {
  estimateNodeSize,
  type LayoutEngine,
  type PlacedNode,
  type PlacedZone,
  type PositionedGraph,
  type RoutedFlow,
} from "./types.js";

const ELKCtor = ELKModule as unknown as new () => ELKInstance;

export class ElkLayeredEngine implements LayoutEngine {
  readonly id = "elk-layered";

  async layout(ir: DiagramIR, theme: ThemeSpec): Promise<PositionedGraph> {
    const elk = new ELKCtor();
    const zoneMap = new Map(ir.zones.map((z) => [z.id, z]));
    const nodeMap = new Map(ir.nodes.map((n) => [n.id, n]));
    const isLR = ir.direction === "LR";

    const elkZoneMap = new Map<string, ElkNode>();
    for (const z of ir.zones) {
      elkZoneMap.set(z.id, {
        id: z.id,
        layoutOptions: {
          "elk.padding": "[top=40,left=18,bottom=18,right=18]",
          "elk.spacing.nodeNode": "24",
          "elk.layered.spacing.nodeNodeBetweenLayers": "42",
          "elk.direction": isLR ? "RIGHT" : "DOWN",
        },
        children: [],
        edges: [],
      });
    }

    const rootChildren: ElkNode[] = [];
    for (const z of ir.zones) {
      const ez = elkZoneMap.get(z.id)!;
      if (z.parentZoneId && elkZoneMap.has(z.parentZoneId)) {
        elkZoneMap.get(z.parentZoneId)!.children!.push(ez);
      } else {
        rootChildren.push(ez);
      }
    }

    for (const n of ir.nodes) {
      const { width, height } = estimateNodeSize(n, theme);
      const en: ElkNode = {
        id: n.id,
        width,
        height,
        layoutOptions: {
          "elk.portConstraints": "FREE",
        },
      };
      if (n.zoneId && elkZoneMap.has(n.zoneId)) {
        elkZoneMap.get(n.zoneId)!.children!.push(en);
      } else {
        rootChildren.push(en);
      }
    }

    const elkEdges: ElkExtendedEdge[] = ir.flows.map((f) => ({
      id: f.id,
      sources: [f.from],
      targets: [f.to],
    }));

    const rootGraph: ElkNode = {
      id: "root",
      layoutOptions: {
        "elk.algorithm": "layered",
        "elk.direction": isLR ? "RIGHT" : "DOWN",
        "elk.edgeRouting": "ORTHOGONAL",
        "elk.hierarchyHandling": "INCLUDE_CHILDREN",
        "elk.layered.spacing.nodeNodeBetweenLayers": "48",
        "elk.spacing.nodeNode": "28",
        "elk.spacing.edgeNode": "18",
        "elk.layered.crossingMinimization.strategy": "LAYER_SWEEP",
        "elk.layered.nodePlacement.strategy": "BRANDES_KOEPF",
        "elk.padding": "[top=24,left=24,bottom=24,right=24]",
      },
      children: rootChildren,
      edges: elkEdges,
    };

    const laid = await elk.layout(rootGraph);

    const zones: PlacedZone[] = [];
    const nodes: PlacedNode[] = [];
    const absOffsetById = new Map<string, { x: number; y: number }>();
    absOffsetById.set("root", { x: 0, y: 0 });

    function walk(parent: ElkNode, parentCellId: string, ox: number, oy: number) {
      for (const ch of parent.children ?? []) {
        const x = Math.round(ch.x ?? 0);
        const y = Math.round(ch.y ?? 0);
        const width = Math.round(ch.width ?? 120);
        const height = Math.round(ch.height ?? 48);
        const absX = ox + x;
        const absY = oy + y;
        absOffsetById.set(ch.id, { x: absX, y: absY });

        const zObj: IRZone | undefined = zoneMap.get(ch.id);
        if (zObj) {
          zones.push({
            zone: zObj,
            parentId: parentCellId,
            x,
            y,
            width,
            height,
            absX,
            absY,
          });
          walk(ch, zObj.id, absX, absY);
        } else {
          const nObj = nodeMap.get(ch.id);
          if (nObj) {
            nodes.push({
              node: nObj,
              parentId: parentCellId,
              x,
              y,
              width,
              height,
              absX,
              absY,
            });
          }
        }
      }
    }

    walk(laid, "1", 0, 0);

    const flowMap = new Map(ir.flows.map((f) => [f.id, f]));
    const flows: RoutedFlow[] = [];
    function collectEdges(container: ElkNode, ox: number, oy: number) {
      for (const e of container.edges ?? []) {
        const f = flowMap.get(e.id);
        if (!f) continue;
        const waypoints: Array<{ x: number; y: number }> = [];
        for (const sec of e.sections ?? []) {
          for (const bp of sec.bendPoints ?? []) {
            waypoints.push({
              x: Math.round(ox + bp.x),
              y: Math.round(oy + bp.y),
            });
          }
        }
        flows.push({ flow: f, parentId: "1", waypoints });
      }
      for (const ch of container.children ?? []) {
        const off = absOffsetById.get(ch.id) ?? { x: ox, y: oy };
        collectEdges(ch, off.x, off.y);
      }
    }
    collectEdges(laid, 0, 0);

    return {
      engine: this.id,
      width: Math.max(480, Math.round((laid.width ?? 680) + 24)),
      height: Math.max(320, Math.round((laid.height ?? 420) + 24)),
      zones,
      nodes,
      flows,
    };
  }
}
