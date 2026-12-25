import {
  getTheme,
  type ThemeSpec,
  type VisualTrack,
} from "./palettes.js";
import {
  normalizeProfile,
  type DiagramProfile,
} from "./diagram-check.js";
import {
  buildBitmapGrid,
  buildBlockArrow,
  buildDomainZone,
  buildDriverBand,
  buildFloatingTag,
  buildImageEmbedFrame,
  buildLockBadge,
  buildMicroGrid,
  buildMuxTrapezoid,
  buildPhotoSlot,
  buildRatioBar,
  buildRingBuffer,
  buildSemanticFeatureRail,
  buildSlotQueue,
  buildStepBadge,
  buildSystemBus,
  buildVerticalSpineBanner,
  escapeXml,
  wrapMxGraphModel,
} from "./primitives.js";

export type TemplateId =
  | "algorithm-flowchart"
  | "data-plane-pipeline"
  | "problem-driven-roadmap"
  | "task-decomposition-graph"
  | "hardware-bus-microarch"
  | "layered-system-stack"
  | "protocol-feedback-loop"
  | "baseline-vs-delta"
  | "concurrent-timeline-gantt"
  | "neural-tensor-model"
  | "exhibition-four-tier"
  | "survey-6grid-mosaic"
  | "sandwich-problem-content-output";

export interface TemplateDescriptor {
  id: TemplateId;
  name: string;
  profile: DiagramProfile;
  diagramType:
    | "architecture"
    | "pipeline"
    | "comparison"
    | "mechanism"
    | "hardware-timeline"
    | "other";
  track: VisualTrack;
  theme: string;
  defaultTone: string;
  description: string;
}

function box(
  id: string,
  parent: string,
  label: string,
  x: number,
  y: number,
  w: number,
  h: number,
  theme: ThemeSpec,
  opts: {
    fill?: string;
    stroke?: string;
    bold?: boolean;
    shape?: "rect" | "rhombus" | "ellipse";
    fontSize?: number;
    dashed?: boolean;
    rounded?: 0 | 1;
  } = {},
): string {
  const fill = opts.fill ?? theme.tokens.surface;
  const stroke = opts.stroke ?? theme.tokens.border;
  const rounded = opts.rounded ?? theme.defaults.rounded;
  const shapePart =
    opts.shape === "rhombus"
      ? "rhombus"
      : opts.shape === "ellipse"
        ? "ellipse"
        : `rounded=${rounded}${rounded ? `;arcSize=${theme.defaults.arcSize}` : ""}`;
  const style = [
    shapePart,
    "whiteSpace=wrap",
    opts.dashed ? "dashed=1;dashPattern=5 3" : "",
    `fillColor=${fill}`,
    `strokeColor=${stroke}`,
    `strokeWidth=${theme.defaults.strokeWidth}`,
    `fontColor=${theme.tokens.text}`,
    `fontFamily=${theme.defaults.fontFamily}`,
    `fontSize=${opts.fontSize ?? theme.defaults.nodeFontSize}`,
    opts.bold ? "fontStyle=1" : "",
  ]
    .filter(Boolean)
    .join(";");
  return `<mxCell id="${escapeXml(id)}" value="${escapeXml(label)}" style="${escapeXml(style)}" vertex="1" parent="${escapeXml(parent)}"><mxGeometry x="${Math.round(x)}" y="${Math.round(y)}" width="${Math.round(w)}" height="${Math.round(h)}" as="geometry"/></mxCell>`;
}

function textLabel(
  id: string,
  parent: string,
  label: string,
  x: number,
  y: number,
  w: number,
  h: number,
  theme: ThemeSpec,
  bold = false,
  fontSize?: number,
): string {
  const style = [
    "text",
    "strokeColor=none",
    "fillColor=none",
    "align=center",
    "verticalAlign=middle",
    `fontColor=${theme.tokens.text}`,
    `fontFamily=${theme.defaults.fontFamily}`,
    `fontSize=${fontSize ?? theme.defaults.subFontSize}`,
    bold ? "fontStyle=1" : "",
  ]
    .filter(Boolean)
    .join(";");
  return `<mxCell id="${escapeXml(id)}" value="${escapeXml(label)}" style="${escapeXml(style)}" vertex="1" parent="${escapeXml(parent)}"><mxGeometry x="${Math.round(x)}" y="${Math.round(y)}" width="${Math.round(w)}" height="${Math.round(h)}" as="geometry"/></mxCell>`;
}

function edge(
  id: string,
  source: string,
  target: string,
  theme: ThemeSpec,
  opts: {
    label?: string;
    stroke?: string;
    width?: number;
    dashed?: boolean;
    dashPattern?: string;
    points?: Array<[number, number]>;
    bidirectional?: boolean;
  } = {},
): string {
  const style = [
    "edgeStyle=orthogonalEdgeStyle",
    "orthogonalLoop=1",
    "jettySize=auto",
    "rounded=0",
    opts.bidirectional
      ? "startArrow=classic;endArrow=classic;startFill=1;endFill=1"
      : "endArrow=classic;endFill=1",
    `strokeColor=${opts.stroke ?? theme.tokens.primary}`,
    `strokeWidth=${opts.width ?? 2.2}`,
    opts.dashed ? `dashed=1;dashPattern=${opts.dashPattern ?? "6 4"}` : "",
    `fontColor=${theme.tokens.text}`,
    `fontFamily=${theme.defaults.fontFamily}`,
    `fontSize=${theme.defaults.subFontSize}`,
    "labelBackgroundColor=#FFFFFF",
  ]
    .filter(Boolean)
    .join(";");
  const pts = opts.points?.length
    ? `<Array as="points">${opts.points.map(([px, py]) => `<mxPoint x="${px}" y="${py}"/>`).join("")}</Array>`
    : "";
  return `<mxCell id="${escapeXml(id)}" value="${escapeXml(opts.label ?? "")}" style="${escapeXml(style)}" edge="1" parent="1" source="${escapeXml(source)}" target="${escapeXml(target)}"><mxGeometry relative="1" as="geometry">${pts}</mxGeometry></mxCell>`;
}

function freeLine(
  id: string,
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  theme: ThemeSpec,
  dashed = false,
): string {
  const style = [
    "endArrow=classic",
    "endFill=1",
    `strokeColor=${theme.tokens.border}`,
    "strokeWidth=1.4",
    dashed ? "dashed=1;dashPattern=4 3" : "",
  ]
    .filter(Boolean)
    .join(";");
  return `<mxCell id="${escapeXml(id)}" value="" style="${escapeXml(style)}" edge="1" parent="1"><mxGeometry relative="1" as="geometry"><mxPoint x="${sx}" y="${sy}" as="sourcePoint"/><mxPoint x="${tx}" y="${ty}" as="targetPoint"/></mxGeometry></mxCell>`;
}

export const TEMPLATES: TemplateDescriptor[] = [
  {
    id: "algorithm-flowchart",
    name: "极简算法决策与回环流程图",
    profile: "flowchart",
    diagramType: "pipeline",
    track: "journal-mechanism",
    theme: "flow-minimal",
    defaultTone: "极简白底单主轴流程，深蓝主路径加暖橙收敛回环。",
    description: "覆盖 flowchart 图类：单主轴、极短动词节点、菱形判别与虚线迭代回环。",
  },
  {
    id: "data-plane-pipeline",
    name: "多阶段硬件数据面流水线",
    profile: "microarch",
    diagramType: "pipeline",
    track: "paper-arch",
    theme: "paper-arch",
    defaultTone: "顶会硬件数据面三段流水线，梯形汇合与编号分镜并置。",
    description: "覆盖 microarch 流水线：三阶段真嵌套域、槽位 FIFO、梯形 MUX、编号球与延迟比例条。",
  },
  {
    id: "problem-driven-roadmap",
    name: "左驱右展问题驱动技术路线图",
    profile: "roadmap",
    diagramType: "architecture",
    track: "proposal-clean",
    theme: "proposal-clean",
    defaultTone: "申报书白底黑框朴素路线，左侧淡黄问题驱动带直指右侧分层架构。",
    description: "覆盖 roadmap 图类：左侧竖向问题驱动带 + 粗空心右向箭头 + 右侧上下真嵌套技术层。",
  },
  {
    id: "task-decomposition-graph",
    name: "课题分解与耦合关系图",
    profile: "roadmap",
    diagramType: "architecture",
    track: "proposal-clean",
    theme: "proposal-clean",
    defaultTone: "申报书白底黑框课题分解，左上荧光浮签配多色粗空心耦合箭头。",
    description: "覆盖 roadmap 图类：白底黑框课题节点、左上高亮浮签、多色粗空心语义箭头与右侧集成验证栏。",
  },
  {
    id: "hardware-bus-microarch",
    name: "芯片与双向总线微架构图",
    profile: "microarch",
    diagramType: "architecture",
    track: "paper-arch",
    theme: "paper-arch",
    defaultTone: "顶会芯片微架构，宽双向片上总线居中串联控制核与底部硬件阵列。",
    description: "覆盖 microarch 图类：芯片实线域、宽双向系统总线、SRAM 微阵列、槽位队列与 ACK 位图。",
  },
  {
    id: "layered-system-stack",
    name: "全栈分层系统架构图",
    profile: "architecture",
    diagramType: "architecture",
    track: "paper-arch",
    theme: "paper-arch",
    defaultTone: "顶会三层全栈架构，container=1 真嵌套分层配合数据与控制双轨通道。",
    description: "覆盖 architecture 图类：三层标准嵌套域、整齐模块矩阵与清晰层间数据/控制双轨箭头。",
  },
  {
    id: "protocol-feedback-loop",
    name: "对称协议交互与反馈闭环图",
    profile: "mechanism",
    diagramType: "mechanism",
    track: "journal-mechanism",
    theme: "topconf-mono-accent",
    defaultTone: "极简黑白双端协议闭环，实线前向数据流与珊瑚红虚线拥塞反馈形成鲜明差量。",
    description: "覆盖 mechanism 图类：左右对称端域、环形缓冲/位图微结构、编号徽章与双线型前向反馈闭环。",
  },
  {
    id: "baseline-vs-delta",
    name: "基线对照与创新差量图",
    profile: "comparison",
    diagramType: "comparison",
    track: "paper-arch",
    theme: "topconf-mono-accent",
    defaultTone: "左右镜像基线对照，全灰基线衬托单一珊瑚红创新差量模块。",
    description: "覆盖 comparison 图类：对称基线/本文双区、单一高亮创新差量模块与粗空心演进箭头。",
  },
  {
    id: "concurrent-timeline-gantt",
    name: "并发硬件流水与进度甘特图",
    profile: "timeline",
    diagramType: "hardware-timeline",
    track: "paper-arch",
    theme: "paper-arch",
    defaultTone: "顶会并行泳道流水甘特，顶部周期标尺配多轨错峰执行条与原子同步栅栏。",
    description: "覆盖 timeline 图类：周期标尺、三条真嵌套并发泳道、错峰执行条与并发锁同步带。",
  },
  {
    id: "neural-tensor-model",
    name: "神经网络张量流与算子图",
    profile: "model",
    diagramType: "mechanism",
    track: "journal-mechanism",
    theme: "flow-minimal",
    defaultTone: "顶会极简张量流模型图，符号维度标注加微阵列注意力矩阵零散文。",
    description: "覆盖 model 图类：极短维度符号节点、注意力微网格矩阵、残差加号算子与清晰主路径。",
  },
  {
    id: "exhibition-four-tier",
    name: "展厅级四层实景与硬件混排总图",
    profile: "exhibition-board",
    diagramType: "architecture",
    track: "proposal-clean",
    theme: "proposal-solemn",
    defaultTone: "重点研发严肃展厅展板，左深蓝通高竖标配右护航竖签，逻辑/硬件/3D全景四层混排。",
    description: "对标真实重点研发 most-ref-07/11：左通高竖标题 + 右语义护航竖标 + 逻辑层 + 硬件实体槽 + 3D 概念全景示意。",
  },
  {
    id: "survey-6grid-mosaic",
    name: "国内外现状 2×3 多宫格拼盘图",
    profile: "survey-mosaic",
    diagramType: "comparison",
    track: "proposal-clean",
    theme: "proposal-solemn",
    defaultTone: "规整细黑框 2×3 现状拼盘，混排顶会原图框与实拍替换槽，底部收束共性瓶颈。",
    description: "对标真实重点研发 most-ref-01/02/12：规整 2×3 原图拼盘（含无分号内嵌图框与实拍替换槽）+ 底部瓶颈收束栏。",
  },
  {
    id: "sandwich-problem-content-output",
    name: "难点→研究内容互馈→成果产出三明治图",
    profile: "roadmap",
    diagramType: "architecture",
    track: "proposal-clean",
    theme: "proposal-solemn",
    defaultTone: "档案级三明治分层关系图，暖金难点驱动深蓝研究内容双向互馈，收束淡绿成果产出。",
    description: "复刻真实重点研发 most-ref-03：顶暖金难点层 + 中官方深蓝研究内容双向互馈 + 底淡绿成果产出。",
  },
];

export function listTemplates(): TemplateDescriptor[] {
  return TEMPLATES;
}

export function getTemplate(id: string): TemplateDescriptor {
  const found = TEMPLATES.find((t) => t.id === id);
  if (!found) throw Error("未知骨架模板 " + id);
  return found;
}

function buildTemplateCells(
  id: TemplateId,
  theme: ThemeSpec,
  title?: string,
): { cells: string[]; width: number; height: number } {
  const cells: string[] = [];

  switch (id) {
    case "algorithm-flowchart": {
      const zMain = buildDomainZone("z-flow", theme, {
        x: 24,
        y: 24,
        width: 712,
        height: 280,
        label: title || "迭代求解算法流程",
        dashed: true,
      });
      cells.push(...zMain.cells);
      cells.push(
        box("n-in", "z-flow", "状态输入", 24, 96, 108, 48, theme, {
          fill: theme.tokens.surface,
          bold: true,
        }),
        box("n-est", "z-flow", "梯度估计", 172, 96, 112, 48, theme, {
          fill: theme.tokens.primaryTint,
          stroke: theme.tokens.primary,
          bold: true,
        }),
        box("n-upd", "z-flow", "参数更新", 324, 96, 112, 48, theme, {
          fill: theme.tokens.primaryTint,
          stroke: theme.tokens.primary,
          bold: true,
        }),
        box("n-chk", "z-flow", "收敛?", 472, 86, 92, 68, theme, {
          shape: "rhombus",
          fill: theme.tokens.accentTint,
          stroke: theme.tokens.accent,
          bold: true,
        }),
        box("n-out", "z-flow", "最优输出", 600, 96, 92, 48, theme, {
          fill: theme.tokens.surface,
          bold: true,
        }),
      );
      cells.push(
        edge("e1", "n-in", "n-est", theme, { width: 2.4 }),
        edge("e2", "n-est", "n-upd", theme, { width: 2.4 }),
        edge("e3", "n-upd", "n-chk", theme, { width: 2.4 }),
        edge("e4", "n-chk", "n-out", theme, { label: "是", width: 2.4 }),
        edge("e5", "n-chk", "n-est", theme, {
          label: "否 / 步长衰减",
          stroke: theme.tokens.accent,
          width: 1.5,
          dashed: true,
          points: [
            [542, 240],
            [252, 240],
          ],
        }),
      );
      return { cells, width: 760, height: 340 };
    }

    case "data-plane-pipeline": {
      const z1 = buildDomainZone("z-s1", theme, {
        x: 24,
        y: 28,
        width: 212,
        height: 224,
        label: "阶段一 · 报文解析",
        dashed: true,
      });
      const z2 = buildDomainZone("z-s2", theme, {
        x: 268,
        y: 28,
        width: 220,
        height: 224,
        label: "阶段二 · 调度汇聚",
        dashed: true,
      });
      const z3 = buildDomainZone("z-s3", theme, {
        x: 520,
        y: 28,
        width: 216,
        height: 224,
        label: "阶段三 · 线速发射",
        dashed: true,
      });
      cells.push(...z1.cells, ...z2.cells, ...z3.cells);

      cells.push(
        ...buildStepBadge("st-1", theme, { parent: "z-s1", x: 178, y: 6, step: 1 }).cells,
        ...buildStepBadge("st-2", theme, { parent: "z-s2", x: 186, y: 6, step: 2 }).cells,
        ...buildStepBadge("st-3", theme, { parent: "z-s3", x: 182, y: 6, step: 3 }).cells,
      );

      cells.push(
        box("n-rx", "z-s1", "头部提取", 24, 52, 164, 44, theme, {
          fill: theme.tokens.primaryTint,
          stroke: theme.tokens.primary,
          bold: true,
        }),
        ...buildSlotQueue("q-rx", theme, {
          parent: "z-s1",
          x: 24,
          y: 126,
          slots: 6,
          occupied: 4,
          slotWidth: 26,
          slotHeight: 24,
          label: "RX FIFO",
        }).cells,
      );

      cells.push(
        box("n-sch", "z-s2", "优先级仲裁", 20, 52, 112, 44, theme, {
          fill: theme.tokens.secondaryTint,
          stroke: theme.tokens.secondary,
          bold: true,
        }),
        ...buildMuxTrapezoid("mux-1", theme, {
          parent: "z-s2",
          x: 152,
          y: 78,
          width: 44,
          height: 84,
          label: "MUX",
          orientation: "east",
        }).cells,
        box("n-ctl", "z-s2", "流控配额", 20, 144, 112, 44, theme, {
          fill: theme.tokens.accentTint,
          stroke: theme.tokens.accent,
        }),
      );

      cells.push(
        box("n-tx", "z-s3", "MAC 封装", 26, 52, 164, 44, theme, {
          fill: theme.tokens.primaryTint,
          stroke: theme.tokens.primary,
          bold: true,
        }),
        box("n-phy", "z-s3", "800G PHY", 26, 140, 164, 44, theme, {
          fill: theme.tokens.surface,
          bold: true,
        }),
      );

      cells.push(
        ...buildRatioBar("rb-lat", theme, {
          x: 24,
          y: 274,
          width: 712,
          height: 28,
          title: title || "端到端流水延迟预算（< 500 ns）",
          segments: [
            { label: "解析 90ns", value: 90, colorRole: "primary" },
            { label: "仲裁 140ns", value: 140, colorRole: "secondary" },
            { label: "发射 120ns", value: 120, colorRole: "accent" },
          ],
        }).cells,
      );

      cells.push(
        edge("e-1", "n-rx", "n-sch", theme, { width: 2.4 }),
        edge("e-2", "n-sch", "mux-1", theme, { width: 2.4 }),
        edge("e-3", "n-ctl", "mux-1", theme, {
          stroke: theme.tokens.accent,
          width: 1.5,
          dashed: true,
        }),
        edge("e-4", "mux-1", "n-tx", theme, { width: 2.4 }),
        edge("e-5", "n-tx", "n-phy", theme, { width: 2.4 }),
      );
      return { cells, width: 760, height: 356 };
    }

    case "problem-driven-roadmap": {
      cells.push(
        ...buildDriverBand("drv-1", theme, {
          x: 24,
          y: 44,
          width: 132,
          height: 108,
          label: "瓶颈一\n容量与延迟",
          arrowLength: 56,
          arrowRole: "primary",
        }).cells,
        ...buildDriverBand("drv-2", theme, {
          x: 24,
          y: 196,
          width: 132,
          height: 108,
          label: "瓶颈二\n并发与扩展",
          arrowLength: 56,
          arrowRole: "secondary",
        }).cells,
      );

      const zTop = buildDomainZone("z-layer1", theme, {
        x: 224,
        y: 28,
        width: 512,
        height: 136,
        label: title ? `${title} · 机理层` : "基础理论与架构层",
        dashed: false,
        fillColor: theme.tokens.surface,
        strokeColor: theme.tokens.border,
      });
      const zBot = buildDomainZone("z-layer2", theme, {
        x: 224,
        y: 192,
        width: 512,
        height: 136,
        label: "系统集成与验证层",
        dashed: false,
        fillColor: theme.tokens.surface,
        strokeColor: theme.tokens.border,
      });
      cells.push(...zTop.cells, ...zBot.cells);

      cells.push(
        box("m-1", "z-layer1", "紧凑状态编码", 24, 54, 136, 56, theme, { bold: true }),
        box("m-2", "z-layer1", "硬件加速通路", 188, 54, 136, 56, theme, { bold: true }),
        box("m-3", "z-layer1", "轻量化协议栈", 352, 54, 136, 56, theme, { bold: true }),
        box("m-4", "z-layer2", "原型芯片流片", 24, 54, 136, 56, theme, { bold: true }),
        box("m-5", "z-layer2", "集群协同调度", 188, 54, 136, 56, theme, { bold: true }),
        box("m-6", "z-layer2", "千卡实测验证", 352, 54, 136, 56, theme, { bold: true }),
      );

      cells.push(
        ...buildBlockArrow("ba-1", theme, {
          x: 316,
          y: 164,
          length: 28,
          direction: "down",
          colorRole: "primary",
          hollow: true,
        }).cells,
        ...buildBlockArrow("ba-2", theme, {
          x: 480,
          y: 164,
          length: 28,
          direction: "down",
          colorRole: "secondary",
          hollow: true,
        }).cells,
        ...buildBlockArrow("ba-3", theme, {
          x: 644,
          y: 164,
          length: 28,
          direction: "down",
          colorRole: "accent",
          hollow: true,
        }).cells,
      );
      return { cells, width: 760, height: 360 };
    }

    case "task-decomposition-graph": {
      const tasks = [
        { id: "t1", y: 36, tag: "课题一 · 理论", text: "高密状态压缩\n与协议模型", role: "primary" },
        { id: "t2", y: 152, tag: "课题二 · 芯片", text: "线速微架构\n与硬件引擎", role: "secondary" },
        { id: "t3", y: 268, tag: "课题三 · 系统", text: "异构直通栈\n与拥塞协同", role: "accent" },
      ];
      for (const t of tasks) {
        cells.push(
          ...buildFloatingTag(`tag-${t.id}`, theme, {
            x: 32,
            y: t.y,
            width: 112,
            height: 24,
            label: t.tag,
          }).cells,
          box(t.id, "1", t.text, 32, t.y + 24, 240, 64, theme, {
            bold: true,
            fill: theme.tokens.surface,
            stroke: theme.tokens.border,
          }),
          ...buildBlockArrow(`arr-${t.id}`, theme, {
            x: 280,
            y: t.y + 56,
            length: 140,
            direction: "right",
            colorRole: t.role,
            hollow: true,
          }).cells,
        );
      }

      cells.push(
        ...buildFloatingTag("tag-int", theme, {
          x: 432,
          y: 36,
          width: 124,
          height: 24,
          label: "集成验证总成",
        }).cells,
      );
      const zInt = buildDomainZone("z-int", theme, {
        x: 432,
        y: 60,
        width: 296,
        height: 296,
        label: title || "综合示范与评测平台",
        dashed: false,
        fillColor: theme.tokens.surface,
        strokeColor: theme.tokens.border,
      });
      cells.push(...zInt.cells);
      cells.push(
        box("v1", "z-int", "原型板卡联调", 32, 54, 232, 54, theme, { bold: true }),
        box("v2", "z-int", "千节点集群压测", 32, 134, 232, 54, theme, { bold: true }),
        box("v3", "z-int", "基准指标验收", 32, 214, 232, 54, theme, { bold: true }),
      );
      cells.push(
        edge("ev-1", "v1", "v2", theme, { stroke: theme.tokens.primary, width: 2.2 }),
        edge("ev-2", "v2", "v3", theme, { stroke: theme.tokens.primary, width: 2.2 }),
      );
      return { cells, width: 760, height: 388 };
    }

    case "hardware-bus-microarch": {
      const chip = buildDomainZone("z-chip", theme, {
        x: 24,
        y: 24,
        width: 712,
        height: 392,
        label: title || "800G 智能网卡微架构",
        dashed: false,
        fillColor: theme.tokens.surfaceAlt,
        strokeColor: theme.tokens.border,
      });
      cells.push(...chip.cells);

      cells.push(
        box("c-pcie", "z-chip", "PCIe Gen6\n主机接口", 28, 46, 180, 54, theme, {
          fill: theme.tokens.primaryTint,
          stroke: theme.tokens.primary,
          bold: true,
        }),
        box("c-ctrl", "z-chip", "RISC-V\n协同控制核", 266, 46, 180, 54, theme, {
          fill: theme.tokens.secondaryTint,
          stroke: theme.tokens.secondary,
          bold: true,
        }),
        box("c-mac", "z-chip", "2×400G\nMAC/PCS", 504, 46, 180, 54, theme, {
          fill: theme.tokens.accentTint,
          stroke: theme.tokens.accent,
          bold: true,
        }),
      );

      cells.push(
        ...buildSystemBus("bus-main", theme, {
          parent: "z-chip",
          x: 28,
          y: 146,
          width: 656,
          height: 30,
          label: "1024b 双向片上总线",
          taps: [
            { xOffset: 90, direction: "both", length: 40 },
            { xOffset: 328, direction: "both", length: 40 },
            { xOffset: 566, direction: "both", length: 40 },
          ],
        }).cells,
      );

      cells.push(
        ...buildMicroGrid("mg-sram", theme, {
          parent: "z-chip",
          x: 34,
          y: 222,
          rows: 3,
          cols: 4,
          cellWidth: 26,
          cellHeight: 20,
          footerLabel: "多 Bank SRAM",
          colorRole: "primary",
          highlightCells: ["0,1", "1,2"],
        }).cells,
        ...buildSlotQueue("sq-tx", theme, {
          parent: "z-chip",
          x: 264,
          y: 256,
          slots: 6,
          occupied: 4,
          slotWidth: 28,
          slotHeight: 26,
          label: "硬件重传队列",
        }).cells,
        ...buildBitmapGrid("bm-ack", theme, {
          parent: "z-chip",
          x: 492,
          y: 256,
          rows: 2,
          cols: 8,
          cellSize: 22,
          label: "乱序 ACK 位图",
        }).cells,
      );
      return { cells, width: 760, height: 440 };
    }

    case "layered-system-stack": {
      const zApp = buildDomainZone("z-app", theme, {
        x: 24,
        y: 24,
        width: 712,
        height: 108,
        label: title ? `${title} · 应用与集合通信层` : "应用与集合通信层",
        dashed: true,
      });
      const zNet = buildDomainZone("z-net", theme, {
        x: 24,
        y: 162,
        width: 712,
        height: 108,
        label: "传输协议与调度层",
        dashed: true,
      });
      const zHw = buildDomainZone("z-hw", theme, {
        x: 24,
        y: 300,
        width: 712,
        height: 108,
        label: "硬件卸载与物理层",
        dashed: false,
      });
      cells.push(...zApp.cells, ...zNet.cells, ...zHw.cells);

      cells.push(
        box("a1", "z-app", "集合通信库", 32, 42, 180, 48, theme, { bold: true }),
        box("a2", "z-app", "零拷贝 API", 266, 42, 180, 48, theme, {
          fill: theme.tokens.primaryTint,
          stroke: theme.tokens.primary,
          bold: true,
        }),
        box("a3", "z-app", "租户隔离面", 500, 42, 180, 48, theme, { bold: true }),

        box("b1", "z-net", "多路径喷洒", 32, 42, 180, 48, theme, {
          fill: theme.tokens.primaryTint,
          stroke: theme.tokens.primary,
          bold: true,
        }),
        box("b2", "z-net", "可编程拥塞", 266, 42, 180, 48, theme, {
          fill: theme.tokens.secondaryTint,
          stroke: theme.tokens.secondary,
          bold: true,
        }),
        box("b3", "z-net", "快速重传机", 500, 42, 180, 48, theme, { bold: true }),

        box("c1", "z-hw", "DMA 引擎", 32, 42, 180, 48, theme, { bold: true }),
        box("c2", "z-hw", "压缩缓存表", 266, 42, 180, 48, theme, {
          fill: theme.tokens.accentTint,
          stroke: theme.tokens.accent,
          bold: true,
        }),
        box("c3", "z-hw", "800G 光口", 500, 42, 180, 48, theme, { bold: true }),
      );

      cells.push(
        edge("el-1", "a1", "b1", theme, { width: 2.2 }),
        edge("el-2", "a2", "b2", theme, { width: 2.2 }),
        edge("el-3", "a3", "b3", theme, {
          stroke: theme.tokens.secondary,
          width: 1.4,
          dashed: true,
        }),
        edge("el-4", "b1", "c1", theme, { width: 2.2 }),
        edge("el-5", "b2", "c2", theme, { width: 2.2 }),
        edge("el-6", "b3", "c3", theme, {
          stroke: theme.tokens.secondary,
          width: 1.4,
          dashed: true,
        }),
      );
      return { cells, width: 760, height: 432 };
    }

    case "protocol-feedback-loop": {
      const zTx = buildDomainZone("z-tx", theme, {
        x: 24,
        y: 28,
        width: 280,
        height: 292,
        label: title ? `${title} · 发送端` : "发送端 (Sender)",
        dashed: true,
      });
      const zRx = buildDomainZone("z-rx", theme, {
        x: 456,
        y: 28,
        width: 280,
        height: 292,
        label: "接收端 (Receiver)",
        dashed: true,
      });
      cells.push(...zTx.cells, ...zRx.cells);

      cells.push(
        box("s-pace", "z-tx", "速率整形器", 60, 48, 160, 44, theme, {
          fill: theme.tokens.primaryTint,
          stroke: theme.tokens.primary,
          bold: true,
        }),
        ...buildRingBuffer("rb-ev", theme, {
          parent: "z-tx",
          x: 78,
          y: 120,
          size: 124,
          segments: 8,
          occupiedIndices: [0, 1, 2, 3],
          headIndex: 0,
          label: "熵值环表",
        }).cells,
      );

      cells.push(
        box("r-mark", "z-rx", "ECN 标记检出", 60, 48, 160, 44, theme, {
          fill: theme.tokens.accentTint,
          stroke: theme.tokens.accent,
          bold: true,
        }),
        ...buildBitmapGrid("r-bm", theme, {
          parent: "z-rx",
          x: 52,
          y: 140,
          rows: 2,
          cols: 8,
          cellSize: 22,
          label: "选择确认位图",
        }).cells,
        ...buildLockBadge("r-lock", theme, {
          parent: "z-rx",
          x: 68,
          y: 240,
          width: 144,
          height: 26,
          lockType: "atomic",
          label: "[CAS] 窗口原子更新",
        }).cells,
      );

      cells.push(
        ...buildStepBadge("p-s1", theme, { x: 369, y: 66, step: 1 }).cells,
        ...buildStepBadge("p-s2", theme, { x: 369, y: 204, step: 2, accent: true }).cells,
      );

      cells.push(
        edge("ep-fwd", "s-pace", "r-mark", theme, {
          label: "前向数据帧",
          stroke: theme.tokens.primary,
          width: 2.5,
        }),
        edge("ep-fb", "r-bm", "rb-ev", theme, {
          label: "拥塞反馈 EV",
          stroke: theme.tokens.accent,
          width: 1.8,
          dashed: true,
        }),
      );
      return { cells, width: 760, height: 348 };
    }

    case "baseline-vs-delta": {
      const zBase = buildDomainZone("z-base", theme, {
        x: 24,
        y: 28,
        width: 296,
        height: 292,
        label: "基线方案 (Baseline)",
        dashed: true,
        fillColor: theme.tokens.surfaceAlt,
      });
      const zOurs = buildDomainZone("z-ours", theme, {
        x: 440,
        y: 28,
        width: 296,
        height: 292,
        label: title || "本文方案 (Delta)",
        dashed: false,
        fillColor: theme.tokens.surface,
        strokeColor: theme.tokens.border,
      });
      cells.push(...zBase.cells, ...zOurs.cells);

      cells.push(
        box("bs-1", "z-base", "全量上下文表", 48, 52, 200, 48, theme, {
          fill: theme.tokens.surface,
        }),
        box("bs-2", "z-base", "片外 DRAM 访存", 48, 132, 200, 48, theme, {
          fill: theme.tokens.surface,
        }),
        box("bs-3", "z-base", "高尾延迟瓶颈", 48, 212, 200, 48, theme, {
          fill: theme.tokens.surface,
        }),
        edge("eb-1", "bs-1", "bs-2", theme, {
          stroke: theme.tokens.borderMuted,
          width: 1.5,
        }),
        edge("eb-2", "bs-2", "bs-3", theme, {
          stroke: theme.tokens.borderMuted,
          width: 1.5,
        }),
      );

      cells.push(
        box("ou-1", "z-ours", "热态紧凑索引", 48, 52, 200, 48, theme, {
          fill: theme.tokens.surface,
          bold: true,
        }),
        box("ou-2", "z-ours", "片上压缩缓存", 48, 132, 200, 48, theme, {
          fill: theme.tokens.accentTint,
          stroke: theme.tokens.accent,
          bold: true,
        }),
        box("ou-3", "z-ours", "亚微秒稳定尾延", 48, 212, 200, 48, theme, {
          fill: theme.tokens.primaryTint,
          stroke: theme.tokens.primary,
          bold: true,
        }),
        edge("eo-1", "ou-1", "ou-2", theme, {
          stroke: theme.tokens.primary,
          width: 2.2,
        }),
        edge("eo-2", "ou-2", "ou-3", theme, {
          stroke: theme.tokens.primary,
          width: 2.2,
        }),
      );

      cells.push(
        ...buildBlockArrow("cmp-arr", theme, {
          x: 332,
          y: 174,
          length: 96,
          direction: "right",
          colorRole: "accent",
          hollow: false,
          label: "创新差量",
        }).cells,
      );
      return { cells, width: 760, height: 348 };
    }

    case "concurrent-timeline-gantt": {
      cells.push(
        textLabel("tl-title", "1", title || "并行硬件流水时序（周期 T0–T4）", 24, 8, 320, 22, theme, true, 13),
        freeLine("tl-axis", 132, 60, 728, 60, theme, false),
        textLabel("tl-t0", "1", "T0", 132, 36, 40, 20, theme, true),
        textLabel("tl-t1", "1", "T1", 272, 36, 40, 20, theme, true),
        textLabel("tl-t2", "1", "T2", 412, 36, 40, 20, theme, true),
        textLabel("tl-t3", "1", "T3", 552, 36, 40, 20, theme, true),
        textLabel("tl-t4", "1", "T4", 688, 36, 40, 20, theme, true),
      );

      const lanes = [
        { id: "lane-dma", y: 78, label: "DMA 引擎", bars: [{ id: "g-d1", x: 112, w: 140, text: "取数 B0", role: "primary" }, { id: "g-d2", x: 268, w: 140, text: "取数 B1", role: "primary" }, { id: "g-d3", x: 424, w: 140, text: "取数 B2", role: "primary" }] },
        { id: "lane-pe", y: 170, label: "计算阵列", bars: [{ id: "g-p1", x: 252, w: 148, text: "矩阵核 B0", role: "secondary" }, { id: "g-p2", x: 416, w: 148, text: "矩阵核 B1", role: "secondary" }] },
        { id: "lane-net", y: 262, label: "800G 通信", bars: [{ id: "g-n1", x: 400, w: 152, text: "规约回写 B0", role: "accent" }, { id: "g-n2", x: 560, w: 136, text: "规约回写 B1", role: "accent" }] },
      ];

      for (const lane of lanes) {
        const z = buildDomainZone(lane.id, theme, {
          x: 24,
          y: lane.y,
          width: 712,
          height: 76,
          label: lane.label,
          dashed: true,
        });
        cells.push(...z.cells);
        for (const b of lane.bars) {
          const fill =
            b.role === "primary"
              ? theme.tokens.primaryTint
              : b.role === "secondary"
                ? theme.tokens.secondaryTint
                : theme.tokens.accentTint;
          const stroke =
            b.role === "primary"
              ? theme.tokens.primary
              : b.role === "secondary"
                ? theme.tokens.secondary
                : theme.tokens.accent;
          cells.push(
            box(b.id, lane.id, b.text, b.x, 30, b.w, 34, theme, {
              fill,
              stroke,
              bold: true,
            }),
          );
        }
      }

      cells.push(
        ...buildLockBadge("tl-sync", theme, {
          x: 568,
          y: 354,
          width: 168,
          height: 26,
          lockType: "barrier",
          label: "[SYNC] 异步栅栏对齐",
        }).cells,
      );
      return { cells, width: 760, height: 404 };
    }

    case "neural-tensor-model": {
      const zMod = buildDomainZone("z-mod", theme, {
        x: 24,
        y: 24,
        width: 712,
        height: 260,
        label: title || "稀疏注意力张量流",
        dashed: true,
      });
      cells.push(...zMod.cells);

      cells.push(
        box("t-in", "z-mod", "X [B,N,d]", 20, 102, 92, 46, theme, {
          fill: theme.tokens.surface,
          bold: true,
        }),
        box("t-qkv", "z-mod", "QKV 投影", 140, 102, 92, 46, theme, {
          fill: theme.tokens.primaryTint,
          stroke: theme.tokens.primary,
          bold: true,
        }),
        ...buildMicroGrid("t-attn", theme, {
          parent: "z-mod",
          x: 262,
          y: 62,
          rows: 3,
          cols: 3,
          cellWidth: 24,
          cellHeight: 20,
          footerLabel: "Attn [H,N,N]",
          colorRole: "accent",
          highlightCells: ["0,0", "1,1", "2,2"],
        }).cells,
        box("t-add", "z-mod", "⊕", 412, 106, 38, 38, theme, {
          shape: "ellipse",
          fill: theme.tokens.surface,
          bold: true,
          fontSize: 15,
        }),
        box("t-ffn", "z-mod", "FFN", 478, 102, 82, 46, theme, {
          fill: theme.tokens.primaryTint,
          stroke: theme.tokens.primary,
          bold: true,
        }),
        box("t-out", "z-mod", "Y [B,N,d]", 590, 102, 94, 46, theme, {
          fill: theme.tokens.surface,
          bold: true,
        }),
      );

      cells.push(
        edge("em-1", "t-in", "t-qkv", theme, { width: 2.2 }),
        edge("em-2", "t-qkv", "t-attn", theme, { width: 2.2 }),
        edge("em-3", "t-attn", "t-add", theme, { width: 2.2 }),
        edge("em-4", "t-add", "t-ffn", theme, { width: 2.2 }),
        edge("em-5", "t-ffn", "t-out", theme, { width: 2.2 }),
        edge("em-res", "t-in", "t-add", theme, {
          label: "残差直连",
          stroke: theme.tokens.accent,
          width: 1.5,
          dashed: true,
          points: [
            [90, 240],
            [455, 240],
          ],
        }),
      );
      return { cells, width: 760, height: 312 };
    }

    case "exhibition-four-tier": {
      cells.push(
        ...buildVerticalSpineBanner("ex-spine", theme, {
          x: 16,
          y: 20,
          width: 44,
          height: 440,
          label: title || "总体技术架构",
        }).cells,
      );

      const zApp = buildDomainZone("ex-l1", theme, {
        x: 72,
        y: 20,
        width: 580,
        height: 92,
        label: "应用与协同调度层",
        dashed: false,
        fillColor: theme.tokens.surfaceAlt,
        strokeColor: theme.tokens.border,
      });
      const zCtl = buildDomainZone("ex-l2", theme, {
        x: 72,
        y: 124,
        width: 580,
        height: 92,
        label: "协议与控制逻辑层",
        dashed: false,
        fillColor: theme.tokens.surfaceAlt,
        strokeColor: theme.tokens.border,
      });
      const zHw = buildDomainZone("ex-l3", theme, {
        x: 72,
        y: 228,
        width: 580,
        height: 118,
        label: "硬件实体与测试带",
        dashed: true,
        fillColor: theme.tokens.surface,
        strokeColor: theme.tokens.borderMuted,
      });
      const zScene = buildDomainZone("ex-l4", theme, {
        x: 72,
        y: 358,
        width: 580,
        height: 102,
        label: "系统全景底座（3D 概念示意）",
        dashed: true,
        fillColor: theme.tokens.surface,
        strokeColor: theme.tokens.borderMuted,
      });
      cells.push(...zApp.cells, ...zCtl.cells, ...zHw.cells, ...zScene.cells);

      cells.push(
        box("ex-a1", "ex-l1", "集合通信调度", 20, 38, 168, 40, theme, { bold: true }),
        box("ex-a2", "ex-l1", "多租户隔离面", 206, 38, 168, 40, theme, { bold: true }),
        box("ex-a3", "ex-l1", "故障快速恢复", 392, 38, 168, 40, theme, { bold: true }),
        box("ex-c1", "ex-l2", "轻量化传输栈", 20, 38, 168, 40, theme, {
          fill: theme.tokens.secondaryTint,
          stroke: theme.tokens.secondary,
          bold: true,
        }),
        box("ex-c2", "ex-l2", "拥塞控制闭环", 206, 38, 168, 40, theme, {
          fill: theme.tokens.secondaryTint,
          stroke: theme.tokens.secondary,
          bold: true,
        }),
        box("ex-c3", "ex-l2", "多路径动态喷洒", 392, 38, 168, 40, theme, {
          fill: theme.tokens.secondaryTint,
          stroke: theme.tokens.secondary,
          bold: true,
        }),
        ...buildImageEmbedFrame("ex-img-hw", theme, {
          parent: "ex-l3",
          x: 20,
          y: 32,
          width: 262,
          height: 76,
          label: "公开硬件参考 · 来源注明",
        }).cells,
        ...buildPhotoSlot("ex-slot-hw", theme, {
          parent: "ex-l3",
          x: 298,
          y: 32,
          width: 262,
          height: 76,
          label: "【待替换实拍】\n参研板卡实物",
        }).cells,
        ...buildImageEmbedFrame("ex-img-scene", theme, {
          parent: "ex-l4",
          x: 20,
          y: 30,
          width: 540,
          height: 62,
          label: "集群互连全景 · 概念示意（非实拍）",
        }).cells,
      );

      cells.push(
        ...buildSemanticFeatureRail("ex-rail", theme, {
          x: 664,
          y: 20,
          width: 80,
          height: 440,
          gap: 12,
          items: ["高吞吐", "低尾延", "强隔离", "可演进"],
        }).cells,
      );
      return { cells, width: 760, height: 484 };
    }

    case "survey-6grid-mosaic": {
      const cols = 3;
      const tileW = 228;
      const tileH = 152;
      const gapX = 14;
      const gapY = 14;
      const startX = 24;
      const startY = 20;
      const labels = [
        "(a) 代表方案 A · 论文原图",
        "(b) 代表方案 B · 论文原图",
        "(c) 公开产品 C · 官图注明",
        "(d) 代表协议 D · 架构裁剪",
        "(e) 评测基准 E · 数据示意",
      ];
      for (let i = 0; i < 6; i++) {
        const r = Math.floor(i / cols);
        const c = i % cols;
        const tx = startX + c * (tileW + gapX);
        const ty = startY + r * (tileH + gapY);
        if (i < 5) {
          cells.push(
            ...buildImageEmbedFrame(`sv-f-${i}`, theme, {
              x: tx,
              y: ty,
              width: tileW,
              height: tileH,
              label: labels[i],
            }).cells,
          );
        } else {
          cells.push(
            ...buildPhotoSlot("sv-slot-5", theme, {
              x: tx,
              y: ty,
              width: tileW,
              height: tileH,
              label: "(f) 【待替换实拍】\n自有测试平台证据",
            }).cells,
          );
        }
      }
      const totalW = cols * tileW + (cols - 1) * gapX;
      cells.push(
        box(
          "sv-summary",
          "1",
          title || "共性瓶颈：状态墙 · 尾延抖动 · 缺协同",
          startX,
          startY + 2 * tileH + gapY + 18,
          totalW,
          44,
          theme,
          {
            fill: theme.tokens.surfaceAlt,
            stroke: theme.tokens.border,
            bold: true,
            fontSize: theme.defaults.nodeFontSize,
            rounded: 0,
          },
        ),
      );
      return { cells, width: 760, height: 424 };
    }

    case "sandwich-problem-content-output": {
      const zProb = buildDomainZone("sw-prob", theme, {
        x: 24,
        y: 20,
        width: 712,
        height: 100,
        label: "核心问题与技术难点",
        dashed: false,
        fillColor: "#FEF3C7",
        strokeColor: "#B45309",
      });
      const zCont = buildDomainZone("sw-cont", theme, {
        x: 24,
        y: 158,
        width: 712,
        height: 112,
        label: title ? `${title} · 研究内容互馈` : "核心研究内容（双向互馈闭环）",
        dashed: false,
        fillColor: "#EFF6FF",
        strokeColor: "#1D4ED8",
      });
      const zOut = buildDomainZone("sw-out", theme, {
        x: 24,
        y: 308,
        width: 712,
        height: 96,
        label: "预期成果与工程产出",
        dashed: false,
        fillColor: "#ECFDF5",
        strokeColor: "#166534",
      });
      cells.push(...zProb.cells, ...zCont.cells, ...zOut.cells);

      cells.push(
        box("sp-1", "sw-prob", "高密状态墙", 24, 40, 196, 44, theme, {
          fill: "#FFFFFF",
          stroke: "#B45309",
          bold: true,
          rounded: 0,
        }),
        box("sp-2", "sw-prob", "微突发拥塞", 258, 40, 196, 44, theme, {
          fill: "#FFFFFF",
          stroke: "#B45309",
          bold: true,
          rounded: 0,
        }),
        box("sp-3", "sw-prob", "长距抖动大", 492, 40, 196, 44, theme, {
          fill: "#FFFFFF",
          stroke: "#B45309",
          bold: true,
          rounded: 0,
        }),
        box("sc-1", "sw-cont", "紧凑状态模型", 24, 46, 188, 48, theme, {
          fill: "#FFFFFF",
          stroke: "#1D4ED8",
          bold: true,
          rounded: 0,
        }),
        box("sc-2", "sw-cont", "硬件加速流水", 262, 46, 188, 48, theme, {
          fill: "#FFFFFF",
          stroke: "#1D4ED8",
          bold: true,
          rounded: 0,
        }),
        box("sc-3", "sw-cont", "协同拥塞控制", 500, 46, 188, 48, theme, {
          fill: "#FFFFFF",
          stroke: "#1D4ED8",
          bold: true,
          rounded: 0,
        }),
        box("so-1", "sw-out", "原型板卡芯片", 24, 38, 196, 44, theme, {
          fill: "#FFFFFF",
          stroke: "#166534",
          bold: true,
          rounded: 0,
        }),
        box("so-2", "sw-out", "开源协议栈", 258, 38, 196, 44, theme, {
          fill: "#FFFFFF",
          stroke: "#166534",
          bold: true,
          rounded: 0,
        }),
        box("so-3", "sw-out", "集群实测报告", 492, 38, 196, 44, theme, {
          fill: "#FFFFFF",
          stroke: "#166534",
          bold: true,
          rounded: 0,
        }),
      );

      cells.push(
        edge("sw-bi-1", "sc-1", "sc-2", theme, {
          stroke: "#1D4ED8",
          width: 2,
          bidirectional: true,
          label: "互馈",
        }),
        edge("sw-bi-2", "sc-2", "sc-3", theme, {
          stroke: "#1D4ED8",
          width: 2,
          bidirectional: true,
          label: "支撑",
        }),
      );

      for (const [idx, ax] of [146, 380, 614].entries()) {
        cells.push(
          ...buildBlockArrow(`sw-dn1-${idx}`, theme, {
            x: ax,
            y: 122,
            length: 34,
            direction: "down",
            hollow: true,
            strokeColor: "#B45309",
            fillColor: "#FFFFFF",
          }).cells,
          ...buildBlockArrow(`sw-dn2-${idx}`, theme, {
            x: ax,
            y: 272,
            length: 34,
            direction: "down",
            hollow: true,
            strokeColor: "#166534",
            fillColor: "#FFFFFF",
          }).cells,
        );
      }
      return { cells, width: 760, height: 428 };
    }
  }
}

export function renderTemplate(options: {
  template: string;
  theme?: string;
  tone?: string;
  profile?: string;
  title?: string;
}) {
  const desc = getTemplate(options.template);
  const theme = getTheme(options.theme ?? desc.theme);
  const profile = options.profile ? normalizeProfile(options.profile) : desc.profile;
  const tone = options.tone?.trim() || desc.defaultTone;
  const { cells, width, height } = buildTemplateCells(
    desc.id,
    theme,
    options.title,
  );
  const xml = wrapMxGraphModel(cells, width, height);
  return {
    template: desc.id,
    name: desc.name,
    profile,
    diagramType: desc.diagramType,
    track: desc.track,
    theme: theme.id,
    tone,
    title: options.title ?? desc.name,
    xml,
  };
}
