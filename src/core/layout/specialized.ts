import type { DiagramIR, IRNode, IRZone } from "../ir.js";
import type { ThemeSpec } from "../palettes.js";
import {
  estimateNodeSize,
  type LayoutEngine,
  type PlacedBus,
  type PlacedNode,
  type PlacedZone,
  type PositionedGraph,
  type RoutedFlow,
} from "./types.js";

/** 专用于多层架构/技术路线图的 Band-Stack 布局器（支持左侧驱动列 + 右侧水平堆叠层） */
export class BandStackEngine implements LayoutEngine {
  readonly id = "band-stack";

  async layout(ir: DiagramIR, theme: ThemeSpec): Promise<PositionedGraph> {
    const pad = 24;
    const bandGap = 42;
    const nodeGap = 28;
    const headerH = 42;

    const drivers = ir.zones.filter((z) => z.role === "driver");
    const layers = ir.zones.filter((z) => z.role !== "driver" && !z.parentZoneId);
    const unzoned = ir.nodes.filter((n) => !n.zoneId);

    const nodesByZone = new Map<string, IRNode[]>();
    for (const n of ir.nodes) {
      if (!n.zoneId) continue;
      const arr = nodesByZone.get(n.zoneId) ?? [];
      arr.push(n);
      nodesByZone.set(n.zoneId, arr);
    }

    const zones: PlacedZone[] = [];
    const nodes: PlacedNode[] = [];

    const hasDrivers = drivers.length > 0;
    const driverColW = hasDrivers ? 172 : 0;
    const driverArrowGap = hasDrivers ? 72 : 0;
    const mainX = pad + driverColW + driverArrowGap;

    // 统一同列节点宽度，保证跨层垂直严格对齐无锯齿
    const rawLayers = layers.map((z) => {
      const items = nodesByZone.get(z.id) ?? [];
      const sizes = items.map((n) => ({ n, ...estimateNodeSize(n, theme) }));
      return { z, sizes };
    });
    const maxCols = Math.max(0, ...rawLayers.map((l) => l.sizes.length));
    const colWidths: number[] = Array.from({ length: maxCols }, () => 136);
    for (const l of rawLayers) {
      l.sizes.forEach((s, idx) => {
        if (s.width > colWidths[idx]) colWidths[idx] = s.width;
      });
    }

    let maxBandW = 560;
    const layerMeasurements = rawLayers.map(({ z, sizes }) => {
      const aligned = sizes.map((s, idx) => ({
        ...s,
        width: colWidths[idx] ?? s.width,
      }));
      const rowW =
        aligned.reduce((s, x) => s + x.width, 0) +
        Math.max(0, aligned.length - 1) * nodeGap +
        56;
      const maxH = aligned.length ? Math.max(...aligned.map((x) => x.height)) : 48;
      if (rowW > maxBandW) maxBandW = rowW;
      return { z, sizes: aligned, bandH: headerH + maxH + 22 };
    });

    const layerRowCentersY: number[] = [];
    let curY = pad;
    for (const { z, sizes, bandH } of layerMeasurements) {
      zones.push({
        zone: z,
        parentId: "1",
        x: mainX,
        y: curY,
        width: maxBandW,
        height: bandH,
        absX: mainX,
        absY: curY,
      });
      const contentW =
        sizes.reduce((s, x) => s + x.width, 0) +
        Math.max(0, sizes.length - 1) * nodeGap;
      let nx = Math.round((maxBandW - contentW) / 2);
      let rowCenterY = curY + headerH + 24;
      for (const item of sizes) {
        const ny = headerH + Math.round((bandH - headerH - 18 - item.height) / 2);
        rowCenterY = curY + ny + item.height / 2;
        nodes.push({
          node: item.n,
          parentId: z.id,
          x: nx,
          y: ny,
          width: item.width,
          height: item.height,
          absX: mainX + nx,
          absY: curY + ny,
        });
        nx += item.width + nodeGap;
      }
      layerRowCentersY.push(rowCenterY);
      curY += bandH + bandGap;
    }

    // 左侧驱动列垂直对齐右侧各层行中心，确保水平粗箭头笔直无折弯
    const totalMainH = Math.max(120, curY - pad - bandGap);
    if (hasDrivers) {
      const eachH = Math.max(
        96,
        Math.floor((totalMainH - (drivers.length - 1) * bandGap) / drivers.length),
      );
      let dy = pad;
      for (const dz of drivers) {
        zones.push({
          zone: dz,
          parentId: "1",
          x: pad,
          y: dy,
          width: driverColW,
          height: eachH,
          absX: pad,
          absY: dy,
        });
        const items = nodesByZone.get(dz.id) ?? [];
        const matchLayers =
          drivers.length === 1 && items.length === layerRowCentersY.length;
        let iy = headerH;
        items.forEach((n, idx) => {
          const sz = estimateNodeSize(n, theme);
          const w = Math.min(driverColW - 24, Math.max(132, sz.width));
          const targetY = matchLayers
            ? Math.max(headerH, Math.round(layerRowCentersY[idx] - dy - sz.height / 2))
            : iy;
          nodes.push({
            node: n,
            parentId: dz.id,
            x: Math.round((driverColW - w) / 2),
            y: targetY,
            width: w,
            height: sz.height,
            absX: pad + Math.round((driverColW - w) / 2),
            absY: dy + targetY,
          });
          iy = targetY + sz.height + 16;
        });
        dy += eachH + bandGap;
      }
    }

    // 未归属节点放在底部行
    if (unzoned.length) {
      let ux = mainX;
      let maxH = 0;
      for (const n of unzoned) {
        const sz = estimateNodeSize(n, theme);
        nodes.push({
          node: n,
          parentId: "1",
          x: ux,
          y: curY,
          width: sz.width,
          height: sz.height,
          absX: ux,
          absY: curY,
        });
        ux += sz.width + nodeGap;
        maxH = Math.max(maxH, sz.height);
      }
      curY += maxH + bandGap;
    }

    const flows: RoutedFlow[] = ir.flows.map((flow) => ({
      flow,
      parentId: "1",
      waypoints: [],
    }));

    return {
      engine: this.id,
      width: mainX + maxBandW + pad,
      height: Math.max(300, curY + pad),
      zones,
      nodes,
      flows,
    };
  }
}

/** 专用于芯片/硬件总线微架构的 Bus-Microarch 布局器（上区 + 居中宽总线 + 下区微阵列） */
export class BusMicroarchEngine implements LayoutEngine {
  readonly id = "bus-microarch";

  async layout(ir: DiagramIR, theme: ThemeSpec): Promise<PositionedGraph> {
    const pad = 24;
    const gap = 24;
    const headerH = 40;

    const topZones = ir.zones.slice(0, Math.max(1, Math.floor(ir.zones.length / 2)));
    const bottomZones = ir.zones.slice(topZones.length);

    const nodesByZone = new Map<string, IRNode[]>();
    const unzoned: IRNode[] = [];
    for (const n of ir.nodes) {
      if (!n.zoneId) {
        unzoned.push(n);
      } else {
        const arr = nodesByZone.get(n.zoneId) ?? [];
        arr.push(n);
        nodesByZone.set(n.zoneId, arr);
      }
    }

    // 检查是否存在同域内带标签的水平连线，决定最小节点间距
    const labeledFlowPairs = new Map<string, number>();
    for (const f of ir.flows) {
      if (!f.label) continue;
      const est = Math.max(56, f.label.length * 14 + 24);
      labeledFlowPairs.set(`${f.from}->${f.to}`, est);
      labeledFlowPairs.set(`${f.to}->${f.from}`, est);
    }

    function measureRow(rowZones: IRZone[]) {
      const specs = rowZones.map((z) => {
        const items = nodesByZone.get(z.id) ?? [];
        const sizes = items.map((n) => ({ n, ...estimateNodeSize(n, theme) }));
        const gaps: number[] = [];
        for (let i = 0; i < Math.max(0, sizes.length - 1); i++) {
          const pairKey = `${sizes[i].n.id}->${sizes[i + 1].n.id}`;
          gaps.push(Math.max(28, labeledFlowPairs.get(pairKey) ?? 28));
        }
        const minInnerW =
          sizes.reduce((s, i) => s + i.width, 0) +
          gaps.reduce((s, g) => s + g, 0);
        const minW = Math.max(220, minInnerW + 48);
        const h =
          headerH + (sizes.length ? Math.max(...sizes.map((i) => i.height)) : 56) + 22;
        return { z, sizes, gaps, minInnerW, minW, h };
      });
      const totalMinW =
        specs.reduce((s, x) => s + x.minW, 0) +
        Math.max(0, specs.length - 1) * gap;
      const rowH = specs.length ? Math.max(...specs.map((x) => x.h)) : 0;
      return { specs, totalMinW, rowH };
    }

    const topMeasure = measureRow(topZones);
    const botMeasure = measureRow(bottomZones);
    const unifiedW = Math.max(
      topMeasure.totalMinW,
      botMeasure.totalMinW,
      ir.bus?.width ?? 560,
    );

    const zones: PlacedZone[] = [];
    const nodes: PlacedNode[] = [];

    function placeRow(
      measure: ReturnType<typeof measureRow>,
      startY: number,
      targetRowW: number,
    ) {
      let x = pad;
      const tapCenters: number[] = [];
      const extraTotal = Math.max(0, targetRowW - measure.totalMinW);
      const count = measure.specs.length;
      for (const sp of measure.specs) {
        const zW = sp.minW + (count ? Math.floor(extraTotal / count) : 0);
        const zH = measure.rowH;
        zones.push({
          zone: sp.z,
          parentId: "1",
          x,
          y: startY,
          width: zW,
          height: zH,
          absX: x,
          absY: startY,
        });
        const sidePad = 24;
        const availW = zW - sidePad * 2;
        const nodesTotalW = sp.sizes.reduce((s, i) => s + i.width, 0);
        const extraGapPool = Math.max(0, availW - sp.minInnerW);
        const gapCount = sp.gaps.length;
        let nx =
          gapCount > 0
            ? sidePad
            : Math.round((zW - nodesTotalW) / 2);
        const nodeCenters: number[] = [];
        sp.sizes.forEach((it, idx) => {
          const ny = headerH + Math.round((zH - headerH - 20 - it.height) / 2);
          nodes.push({
            node: it.n,
            parentId: sp.z.id,
            x: nx,
            y: ny,
            width: it.width,
            height: it.height,
            absX: x + nx,
            absY: startY + ny,
          });
          nodeCenters.push(x + nx + it.width / 2);
          nx +=
            it.width +
            (idx < gapCount
              ? sp.gaps[idx] + Math.floor(extraGapPool / gapCount)
              : 0);
        });
        // 单大容器含多模块时按模块中心挂载总线支路，多容器时按容器中心挂载
        if (count === 1 && nodeCenters.length > 0) {
          tapCenters.push(...nodeCenters);
        } else {
          tapCenters.push(x + zW / 2);
        }
        x += zW + gap;
      }
      return { totalW: targetRowW, rowH: measure.rowH, centers: tapCenters };
    }

    let topInfo = placeRow(topMeasure, pad, unifiedW);
    if (!topZones.length && unzoned.length) {
      let x = pad;
      let maxH = 0;
      const centers: number[] = [];
      for (const n of unzoned.slice(0, Math.ceil(unzoned.length / 2))) {
        const sz = estimateNodeSize(n, theme);
        nodes.push({
          node: n,
          parentId: "1",
          x,
          y: pad,
          width: sz.width,
          height: sz.height,
          absX: x,
          absY: pad,
        });
        centers.push(x + sz.width / 2);
        x += sz.width + gap;
        maxH = Math.max(maxH, sz.height);
      }
      topInfo = { totalW: Math.max(unifiedW, x - pad - gap), rowH: maxH, centers };
    }

    const busGap = 44;
    const busY = pad + topInfo.rowH + busGap;
    const busH = ir.bus?.height ?? 30;
    const bottomY = busY + busH + busGap;

    let botInfo = placeRow(botMeasure, bottomY, unifiedW);
    if (!bottomZones.length && unzoned.length > 1) {
      const rest = unzoned.slice(Math.ceil(unzoned.length / 2));
      let x = pad;
      let maxH = 0;
      const centers: number[] = [];
      for (const n of rest) {
        const sz = estimateNodeSize(n, theme);
        nodes.push({
          node: n,
          parentId: "1",
          x,
          y: bottomY,
          width: sz.width,
          height: sz.height,
          absX: x,
          absY: bottomY,
        });
        centers.push(x + sz.width / 2);
        x += sz.width + gap;
        maxH = Math.max(maxH, sz.height);
      }
      botInfo = { totalW: Math.max(unifiedW, x - pad - gap), rowH: maxH, centers };
    }

    const busW = Math.max(topInfo.totalW, botInfo.totalW, unifiedW);
    const taps: PlacedBus["taps"] = [
      ...topInfo.centers.map((cx) => ({
        xOffset: Math.round(cx - pad),
        direction: "up" as const,
        length: busGap - 2,
      })),
      ...botInfo.centers.map((cx) => ({
        xOffset: Math.round(cx - pad),
        direction: "down" as const,
        length: busGap - 2,
      })),
    ];

    const bus: PlacedBus = {
      id: ir.bus?.id ?? "system-bus",
      label: ir.bus?.label ?? "片上双向高速总线",
      parentId: "1",
      x: pad,
      y: busY,
      width: busW,
      height: busH,
      taps,
    };

    const flows: RoutedFlow[] = ir.flows.map((flow) => ({
      flow,
      parentId: "1",
      waypoints: [],
    }));

    return {
      engine: this.id,
      width: pad * 2 + busW,
      height: bottomY + Math.max(80, botInfo.rowH) + pad,
      zones,
      nodes,
      bus,
      flows,
    };
  }
}

/** 专用于基线 vs 创新差量对照图的 Mirror-Compare 布局器 */
export class MirrorCompareEngine implements LayoutEngine {
  readonly id = "mirror-compare";

  async layout(ir: DiagramIR, theme: ThemeSpec): Promise<PositionedGraph> {
    const pad = 24;
    const colGap = 36;
    const nodeGap = 20;
    const headerH = 38;

    const panels = ir.zones.filter((z) => !z.parentZoneId);
    const nodesByZone = new Map<string, IRNode[]>();
    for (const n of ir.nodes) {
      if (!n.zoneId) continue;
      const arr = nodesByZone.get(n.zoneId) ?? [];
      arr.push(n);
      nodesByZone.set(n.zoneId, arr);
    }

    const zones: PlacedZone[] = [];
    const nodes: PlacedNode[] = [];
    let curX = pad;
    let maxPanelH = 200;

    const measured = panels.map((z) => {
      const items = nodesByZone.get(z.id) ?? [];
      const sizes = items.map((n) => ({ n, ...estimateNodeSize(n, theme) }));
      const panelW = Math.max(
        260,
        ...(sizes.map((s) => s.width + 40)),
      );
      const panelH =
        headerH +
        sizes.reduce((s, i) => s + i.height, 0) +
        Math.max(0, sizes.length - 1) * nodeGap +
        24;
      maxPanelH = Math.max(maxPanelH, panelH);
      return { z, sizes, panelW };
    });

    for (const { z, sizes, panelW } of measured) {
      zones.push({
        zone: z,
        parentId: "1",
        x: curX,
        y: pad,
        width: panelW,
        height: maxPanelH,
        absX: curX,
        absY: pad,
      });
      let ny = headerH;
      for (const it of sizes) {
        const nx = Math.round((panelW - it.width) / 2);
        nodes.push({
          node: it.n,
          parentId: z.id,
          x: nx,
          y: ny,
          width: it.width,
          height: it.height,
          absX: curX + nx,
          absY: pad + ny,
        });
        ny += it.height + nodeGap;
      }
      curX += panelW + colGap;
    }

    const flows: RoutedFlow[] = ir.flows.map((flow) => ({
      flow,
      parentId: "1",
      waypoints: [],
    }));

    return {
      engine: this.id,
      width: Math.max(540, curX - colGap + pad),
      height: pad * 2 + maxPanelH,
      zones,
      nodes,
      flows,
    };
  }
}
