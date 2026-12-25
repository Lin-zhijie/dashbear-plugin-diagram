#!/usr/bin/env node
/**
 * 构建绘图台三维样板库（patterns/<scene>/<category>/<style>/）的生成与自检脚本。
 * - 覆盖 5 大写作场景 × 24 个功能小类 × 8 种表现风格，共 47 个高价值交织样板；
 * - 每个样板单元独立输出：
 *   1. meta.json（含可执行 constraints 覆盖规则、推荐原语、构图原型与 tone 示例）
 *   2. prompt.md（场景专属视觉叙事提示词 + 空间比例 + 减字清单 + 反照抄原创指引）
 *   3. template.drawio 或 template.py（可编辑真骨架，且 draw.io 样板逐一通过 checkXml 严格校验）
 *   4. preview.svg（清晰矢量化微缩结构预览图，内嵌/独立双模通用）
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderTemplate } from "../dist/core/templates.js";
import { checkXml } from "../dist/core/diagram-check.js";
import { getTheme } from "../dist/core/palettes.js";
import {
  buildBlockArrow,
  buildDomainZone,
  buildFloatingTag,
  buildPhotoSlot,
  buildSemanticFeatureRail,
  buildStepBadge,
  buildVerticalSpineBanner,
  escapeXml,
  wrapMxGraphModel,
} from "../dist/core/primitives.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PATTERNS_DIR = path.join(ROOT, "patterns");

const SCENES = {
  "sci-paper": { label: "SCI / 国际顶会论文", targetWidthMm: 183, minFontPt: 6.0 },
  "key-rd-grant": { label: "重点研发 / 重大专项申报", targetWidthMm: 160, minFontPt: 8.0 },
  "nsfc-grant": { label: "国自然 / 基金申请书", targetWidthMm: 160, minFontPt: 7.5 },
  "thesis-ppt": { label: "学位论文与答辩 PPT", targetWidthMm: 220, minFontPt: 11.0 },
  "tech-survey": { label: "综述 / 白皮书 / 架构文档", targetWidthMm: 170, minFontPt: 7.0 },
};

const STYLES = {
  "topconf-mono": {
    label: "顶会极简黑白点睛风",
    theme: "topconf-mono-accent",
    track: "paper-arch",
    recipe: "90% 纯白底 + 细黑硬框（#0F172A），仅对 1 处核心创新差量或主通道施以高识别单色点睛（深蓝或深红）。",
    forbidCandyColors: true,
    accentHex: "#1D4ED8",
    bgHex: "#FFFFFF",
    tintHex: "#F1F5F9",
  },
  "journal-layered": {
    label: "顶刊克制分层色风",
    theme: "paper-arch",
    track: "journal-mechanism",
    recipe: "中性极浅灰外框承载层级，内部按功能域采用 3–4 种低饱和色块且跨层色槽严格守恒，支持递归局部放大。",
    forbidCandyColors: true,
    accentHex: "#0F766E",
    bgHex: "#F8FAFC",
    tintHex: "#EFF6FF",
  },
  "solemn-blueprint": {
    label: "严肃工程蓝图风",
    theme: "proposal-solemn",
    track: "proposal-clean",
    recipe: "锐角硬框、冷灰蓝/藏青/铁灰低饱和工程色系，杜绝粉底/嫩绿/亮橙/气泡风；160mm 通栏字号严格 ≥8.0pt。",
    forbidCandyColors: true,
    accentHex: "#1E3A5F",
    bgHex: "#FFFFFF",
    tintHex: "#EEF3F8",
  },
  "exhibition-real": {
    label: "展厅实物 / 3D 混排风",
    theme: "proposal-solemn",
    track: "proposal-clean",
    recipe: "左侧深色竖脊总标题条 + 中央多层次实物/3D概念底图槽位 + 右侧特征护航栏，3 秒呈现宏大工程意象。",
    forbidCandyColors: true,
    accentHex: "#1E3A5F",
    bgHex: "#F8FAFC",
    tintHex: "#E2E8F0",
  },
  "survey-mosaic": {
    label: "现状多宫格拼盘风",
    theme: "proposal-solemn",
    track: "proposal-clean",
    recipe: "2×3 或 3+2 规整细黑框网格承载顶会原图/商用官图（注明出处），底部用高对比瓶颈收束条直指核心代差。",
    forbidCandyColors: true,
    accentHex: "#7C2D12",
    bgHex: "#FFFFFF",
    tintHex: "#F1F5F9",
  },
  "anchor-hybrid": {
    label: "图中有图锚点风",
    theme: "proposal-clean",
    track: "proposal-clean",
    recipe: "外层为清晰宏观逻辑/课题关系骨架，核心节点内部嵌入 60–120px 微缩实物或顶会关键图作为视觉锚点。",
    forbidCandyColors: true,
    accentHex: "#1D4ED8",
    bgHex: "#FFFFFF",
    tintHex: "#EFF6FF",
  },
  "clean-flow": {
    label: "清爽流程与路线风",
    theme: "flow-minimal",
    track: "proposal-clean",
    recipe: "极简白底黑框 + 粗空心主流程箭头或问题→方法→验证三明治层次，高留白（40–55%）确保 3 秒扫读无负担。",
    forbidCandyColors: true,
    accentHex: "#2563EB",
    bgHex: "#FFFFFF",
    tintHex: "#EFF6FF",
  },
  "pub-chart": {
    label: "顶会定量数据图风",
    theme: "okabe-ito-academic",
    track: "paper-arch",
    recipe: "Python matplotlib 300 DPI 出版级矢量/位图，去顶右边框、清晰误差棒/对数刻度/基线标注、与正文图示同色系。",
    forbidCandyColors: true,
    accentHex: "#0072B2",
    bgHex: "#FFFFFF",
    tintHex: "#E6F2FA",
  },
};

/** 全部 47 组（5 场景 × 24 小类 × 8 风格）完整定义 */
const SPECS = [
  // ==================== 1. SCI / 国际顶会论文 (13) ====================
  {
    scene: "sci-paper",
    category: "motivation",
    categoryLabel: "背景与动机图",
    style: "topconf-mono",
    title: "SCI 痛点动机对照图（极简黑白点睛）",
    summary: "左右对照呈现现有方案的结构性瓶颈与本文核心切入点，单点亮色直击增益。",
    profile: "comparison",
    diagramType: "comparison",
    baseTemplate: "baseline-vs-delta",
    layoutArchetype: "split-comparison",
    recommendedPrimitives: ["floatingTag", "blockArrow", "stepBadge"],
    whenToUse: ["论文 Introduction / Motivation 首图（Figure 1）", "需要 3 秒讲清现有方法为何失效、本文差量在哪里"],
    avoidWhen: ["需要展示完整系统内部 10+ 细节模块", "纯实验数值对比（请用 quantitative-chart）"],
    keywords: ["动机", "痛点", "对比", "Figure1", "瓶颈", "SCI", "顶会"],
    tones: [
      "冷峻黑白对比，左侧灰线揭示传统架构尾延迟阻塞点，右侧唯一深蓝高光直指本文旁路卸载切入点。",
      "双栏紧致镜面对照，白底炭黑线框保持零视觉噪音，仅用深红虚线框锚定现有瓶颈与差量突破。",
    ],
    spatialRecipe: "左右 46% : 46% 对称分栏，中间留 8% 粗箭头过渡；单栏（89mm）可改上下 48% : 48% 堆叠。",
    highlightTrim: "只保留 1 处核心瓶颈红框与 1 处本文差量高光；删掉所有背景科普文字与超过 10 字的节点说明。",
    svgKind: "split-compare",
  },
  {
    scene: "sci-paper",
    category: "motivation",
    categoryLabel: "背景与动机图",
    style: "clean-flow",
    title: "SCI 问题驱动演进动机图（清爽流程风）",
    summary: "三段式因果演进（趋势变化 → 暴露瓶颈 → 本文破局），适合跨学科读者速懂。",
    profile: "flowchart",
    diagramType: "pipeline",
    baseTemplate: "problem-driven-roadmap",
    layoutArchetype: "linear-stage-flow",
    recommendedPrimitives: ["blockArrow", "stepBadge", "floatingTag"],
    whenToUse: ["背景需要按因果链递进（场景扩张 → 旧范式崩溃 → 新范式提出）", "面向非细分小同行审稿人"],
    avoidWhen: ["前后方案同构、只需局部差量对比时"],
    keywords: ["问题驱动", "因果", "演进", "动机", "流程", "SCI"],
    tones: [
      "清爽白底三段递进，粗空心箭头驱动视线从左侧负载激增滑向右侧新架构闭环，留白超过 45%。",
      "极简黑线因果流，用序号圆标串联三个逻辑拐点，底部一条收束线交代本文核心洞察。",
    ],
    spatialRecipe: "自左向右 3 阶段等宽递进（各占 28%，间距 8%），每阶段内限 2–3 个短词叶节点。",
    highlightTrim: "突出阶段间粗箭头上的因果转折词（如 3–6 字）；删去冗余外层嵌套大框。",
    svgKind: "three-stage-flow",
  },
  {
    scene: "sci-paper",
    category: "system-arch",
    categoryLabel: "系统总体架构图",
    style: "journal-layered",
    title: "SCI 系统总体分层架构图（顶刊分层色）",
    summary: "控制面/数据面/硬件层三层清朗嵌套，功能域低饱和色跨层守恒，对标顶刊系统总图。",
    profile: "architecture",
    diagramType: "architecture",
    baseTemplate: "layered-system-stack",
    layoutArchetype: "layered-stack",
    recommendedPrimitives: ["domainZone", "systemBus", "blockArrow", "floatingTag"],
    whenToUse: ["论文 System Overview（Figure 2/3）", "系统同时包含上层编排、核心引擎与底层基础设施"],
    avoidWhen: ["纯串行算法步骤（请用 mechanism-protocol）", "单芯片寄存器级细节（请用 hardware-microarch）"],
    keywords: ["系统架构", "分层", "Overview", "控制面", "数据面", "顶刊"],
    tones: [
      "顶刊克制分层建筑感，极浅冷灰托底，蓝/青/琥珀三低饱和功能域从上至下垂直对齐，聚焦中层调度引擎。",
      "端到端系统全览，外框真嵌套区分控制面与数据面，底部宽灰色硬件总线承托全图重心。",
    ],
    spatialRecipe: "自上而下 3–4 层水平栈（层高按重要度 22% / 38% / 26% 分配），右侧或左侧可留窄纵栏放跨层监控。",
    highlightTrim: "最核心的本文创新层占最高视觉面积与最深描边；成熟依赖层压缩为窄浅灰基座。",
    svgKind: "layered-stack",
  },
  {
    scene: "sci-paper",
    category: "system-arch",
    categoryLabel: "系统总体架构图",
    style: "topconf-mono",
    title: "SCI 系统总体架构图（顶会黑白点睛）",
    summary: "纯白细黑线框勾勒系统拓扑，唯一强调色标出本文新增组件与数据快路径。",
    profile: "architecture",
    diagramType: "architecture",
    baseTemplate: "data-plane-pipeline",
    layoutArchetype: "fast-slow-path",
    recommendedPrimitives: ["domainZone", "blockArrow", "lockBadge"],
    whenToUse: ["OSDI/SOSP/SIGCOMM/NSDI 等偏好极简硬核黑白线的系统顶会", "需要黑白打印 100% 无损可读"],
    avoidWhen: ["需要用 4 种颜色区分复杂异构功能域时"],
    keywords: ["系统总图", "黑白", "顶会", "快慢路径", "极简"],
    tones: [
      "SIGCOMM 硬核黑白骨架，全图细黑正交折线刻画原有协议栈，仅以深蓝色粗箭标明本文新增快路径。",
      "纯白底建筑线稿风，虚线区分已有组件与本文实线创新模块，无任何彩色背景块干扰。",
    ],
    spatialRecipe: "上慢路径（30% 虚线弱化）+ 下快路径（55% 实线加粗），所有连线强制正交 90° 拐角。",
    highlightTrim: "保留端口/队列/关键通道名称；删掉与本文贡献无关的操作系统常规子模块。",
    svgKind: "fast-slow-path",
  },
  {
    scene: "sci-paper",
    category: "hardware-microarch",
    categoryLabel: "硬件与芯片微架构",
    style: "journal-layered",
    title: "芯片与硬件微架构数据通路图（顶刊分层色）",
    summary: "标准芯片总线、片上存储矩阵、MUX 梯形与微流水阵列，功能域四色跨层守恒。",
    profile: "microarch",
    diagramType: "architecture",
    baseTemplate: "hardware-bus-microarch",
    layoutArchetype: "bus-microarch",
    recommendedPrimitives: ["systemBus", "microGrid", "muxTrapezoid", "ringBuffer", "bitmapGrid"],
    whenToUse: ["ISCA/MICRO/HPCA/ISSCC/JSSC 芯片、FPGA、SmartNIC 微架构图", "需表达带宽位宽、SRAM 阵列与流水线级"],
    avoidWhen: ["宏观业务逻辑或软件服务调用链"],
    keywords: ["微架构", "芯片", "ASIC", "FPGA", "总线", "流水线", "SRAM"],
    tones: [
      "对标 Occamy 芯片手册感，横贯中央宽灰系统总线串联计算/存储/互连/控制四域，四色极浅底色严守功能语义。",
      "硬核微结构剖面图，用微网格阵列与梯形 MUX 替代普通方框，聚焦片上无阻塞交叉开关数据通路。",
    ],
    spatialRecipe: "中央宽总线占 14% 高度，上下对称挂接处理单元阵列（42%）与存储/IO 控制器（34%），标清位宽/时钟域。",
    highlightTrim: "必须使用真实硬件原语（总线、阵列、MUX、环形缓冲区），严禁把 SRAM/FIFO 画成普通圆角卡片。",
    svgKind: "bus-microarch",
  },
  {
    scene: "sci-paper",
    category: "hardware-microarch",
    categoryLabel: "硬件与芯片微架构",
    style: "topconf-mono",
    title: "硬件关键数据通路剖面图（顶会黑白点睛）",
    summary: "精炼黑白硬件流水线，高光标注本文新增算子、旁路缓存或压缩单元。",
    profile: "microarch",
    diagramType: "architecture",
    baseTemplate: "hardware-bus-microarch",
    layoutArchetype: "pipeline-datapath",
    recommendedPrimitives: ["systemBus", "muxTrapezoid", "slotQueue", "stepBadge"],
    whenToUse: ["单栏或半宽展示局部硬件创新模块", "强调硬件开销低、仅在原有流水线插入 1–2 个轻模块"],
    avoidWhen: ["全芯片 SoC 顶层框图（建议用 journal-layered 四色分域）"],
    keywords: ["硬件通路", "流水线", "黑白", "MUX", "微架构"],
    tones: [
      "单色工业图纸风格，既有流水线级以浅灰细框淡出，本文新增的重排序队列与旁路 MUX 用深蓝实框加粗锁定。",
      "极简黑白寄存器传输级视图，严正水平流向配位宽标注，让审稿人一眼看清新增电路的插入位置。",
    ],
    spatialRecipe: "自左向右 4–5 级流水线排布，上方放控制信号虚线，下方为粗实线数据主通路。",
    highlightTrim: "节点名称用硬件缩写（如 ROB/CAM/SRAM/MUX）+ 位宽，绝不写中文解释性长句。",
    svgKind: "bus-microarch",
  },
  {
    scene: "sci-paper",
    category: "mechanism-protocol",
    categoryLabel: "算法与协议机理图",
    style: "topconf-mono",
    title: "协议交互与编号分镜机理图（顶会黑白点睛）",
    summary: "用编号徽章 ①–⑥ 串联状态流转与报文反馈闭环，唯一强调色标示核心创新动作。",
    profile: "mechanism",
    diagramType: "mechanism",
    baseTemplate: "protocol-feedback-loop",
    layoutArchetype: "numbered-feedback-loop",
    recommendedPrimitives: ["stepBadge", "slotQueue", "lockBadge", "blockArrow"],
    whenToUse: ["网络协议、拥塞控制、分布式一致性、并发锁/调度算法机理", "需要按时间因果顺序讲清 4–8 步交互"],
    avoidWhen: ["无状态静态模块清单"],
    keywords: ["协议", "机理", "状态机", "闭环", "编号分镜", "拥塞控制"],
    tones: [
      "顶会协议分镜白板风，纯白细黑线刻画发端-网络-收端闭环，用深蓝色 ①–⑥ 序号圆标精确引导阅读顺序。",
      "克制黑白因果机理图，正常报文走细黑实线，唯一深红虚线反馈环突出本文快速拥塞通知路径。",
    ],
    spatialRecipe: "左侧发送端（28%）— 中间传输介质/交换节点（34%）— 右侧接收端（28%），上下双环分清正向流与反馈流。",
    highlightTrim: "每一步用 ① + 3–6 字动词短语标注在连线上；严禁把整段算法伪代码塞进节点框。",
    svgKind: "feedback-loop",
  },
  {
    scene: "sci-paper",
    category: "mechanism-protocol",
    categoryLabel: "算法与协议机理图",
    style: "clean-flow",
    title: "算法执行机制流程图（清爽流程风）",
    summary: "决策分支清晰、输入输出明确的无噪音算法流程图，适合方法章节核心步骤拆解。",
    profile: "flowchart",
    diagramType: "pipeline",
    baseTemplate: "algorithm-flowchart",
    layoutArchetype: "branching-flowchart",
    recommendedPrimitives: ["stepBadge", "blockArrow", "floatingTag"],
    whenToUse: ["算法存在清晰条件分支、迭代收敛或双阶段求解", "与正文 Algorithm 伪代码形成可视化互补"],
    avoidWhen: ["线性无分支的 3 步常规流水（太简单不值得单独画图）"],
    keywords: ["算法", "流程图", "分支", "迭代", "机理"],
    tones: [
      "清爽极简白底流程，标准菱形判定与锐角算子框严格居中对齐，粗箭头凸显主收敛路径。",
      "留白充裕的算法推演图，左侧轻量灰底锚定离线预处理，右侧深蓝实框突出在线迭代求解核。",
    ],
    spatialRecipe: "主流程单轴推进（横向或纵向），分支回环统一走单侧外绕线，避免交叉穿梭。",
    highlightTrim: "每个框只写一个核心操作或数学符号；判定菱形出口必须清晰标 Yes / No 或条件式。",
    svgKind: "three-stage-flow",
  },
  {
    scene: "sci-paper",
    category: "model-tensor",
    categoryLabel: "模型与张量流图",
    style: "journal-layered",
    title: "神经网络与张量变换架构图（顶刊分层色）",
    summary: "按算子类别着色（注意力/归一化/投影/损失），沿连线标注张量维度 [B,H,N,d]。",
    profile: "model",
    diagramType: "architecture",
    baseTemplate: "neural-tensor-model",
    layoutArchetype: "tensor-backbone",
    recommendedPrimitives: ["domainZone", "ratioBar", "blockArrow", "floatingTag"],
    whenToUse: ["AI/ML 顶会（NeurIPS/ICML/ICLR/CVPR）模型总图与模块放大图", "需要显式表达特征融合、残差连接与维度变化"],
    avoidWhen: ["传统系统或硬件电路架构"],
    keywords: ["神经网络", "Transformer", "张量", "模型", "AI", "算子"],
    tones: [
      "顶会精致模型图，低饱和蓝/青/暖琥珀三色区分编码、注意力与解码算子，残差跳连以利落圆弧绕行，主焦在核心创新块。",
      "模块递归放大构图，左侧主干紧凑表达整体数据流，右侧放大框细致拆解核心算子的张量维度变换。",
    ],
    spatialRecipe: "左侧主干（45%）+ 右侧核心块虚线拉出放大视图（45%），张量形状标签紧贴连线中段。",
    highlightTrim: "节点只写算子名（Linear / RMSNorm / RoPE / Attn）；长公式留在正文，图上仅保留核心符号与维度。",
    svgKind: "model-tensor",
  },
  {
    scene: "sci-paper",
    category: "model-tensor",
    categoryLabel: "模型与张量流图",
    style: "clean-flow",
    title: "轻量级模型数据流图（清爽流程风）",
    summary: "白底细框配合残差汇合点与简洁特征条，适合单栏展示紧凑算法框架。",
    profile: "model",
    diagramType: "pipeline",
    baseTemplate: "neural-tensor-model",
    layoutArchetype: "compact-tensor-flow",
    recommendedPrimitives: ["blockArrow", "stepBadge", "ratioBar"],
    whenToUse: ["论文空间紧张、需放在单栏（89mm）的方法示意图", "端到端训练/推理两阶段轻量管线"],
    avoidWhen: ["多分支超大型多模态骨干网络"],
    keywords: ["单栏", "模型流", "轻量化", "训练管线", "AI"],
    tones: [
      "紧凑清朗单栏张量流，纯白算子框配细灰特征条，仅用一种深蓝色填充锁定本文可学习适配器模块。",
      "高留白数学管线，清晰分离冻结主干（浅灰虚框）与可训练分支（深蓝实框），3 秒看清参数更新范围。",
    ],
    spatialRecipe: "自左向右或自下而上紧凑线性布局，模块宽度 ≤ 120px，保持高度一致以适配 89mm 单栏。",
    highlightTrim: "用雪花/锁形或虚线明确标出 Frozen 模块，不要用大段文字说明“此处梯度停止”。",
    svgKind: "model-tensor",
  },
  {
    scene: "sci-paper",
    category: "pipeline-timeline",
    categoryLabel: "流水甘特与时序图",
    style: "journal-layered",
    title: "多核异步重叠流水甘特图（顶刊分层色）",
    summary: "真实时间轴刻度 + 多通道泳道并排对比（串行阻塞 vs 异步掩盖），直观呈现气泡消除。",
    profile: "timeline",
    diagramType: "hardware-timeline",
    baseTemplate: "concurrent-timeline-gantt",
    layoutArchetype: "swimlane-timeline",
    recommendedPrimitives: ["driverBand", "ratioBar", "blockArrow", "floatingTag"],
    whenToUse: ["GPU/AI 编译器、通信计算重叠、FlashAttention/流水调度论文", "对比基线等待空泡与本文重叠加速"],
    avoidWhen: ["不存在时间先后或并发重叠关系的静态模块图"],
    keywords: ["时序", "甘特", "重叠", "流水", "气泡", "GPU", "异步"],
    tones: [
      "顶会性能解剖时序图，上下对照泳道在统一时间标尺下展开，蓝/青/琥珀区分计算、通信与访存阶段，直观露出加速节余。",
      "精密周期级泳道排布，严格左对齐零时刻基线，用斜纹或淡灰显式标出基线气泡与本文消除区域。",
    ],
    spatialRecipe: "上方基线泳道（38%）+ 下方本文重叠泳道（42%）+ 底部统一时间刻度尺（12%），右侧双向标尺标出 Speedup。",
    highlightTrim: "时间块宽必须严格与实际耗时成比例；块内只写短代号（如 F0 / B0 / Comm），图例统一放在顶部一行。",
    svgKind: "timeline-gantt",
  },
  {
    scene: "sci-paper",
    category: "pipeline-timeline",
    categoryLabel: "流水甘特与时序图",
    style: "topconf-mono",
    title: "协议交互与纳秒级时序图（顶会黑白点睛）",
    summary: "竖向生命线或双轨时序刻度，黑白线稿刻画消息往返，单色高亮省去的 RTT 延迟。",
    profile: "timeline",
    diagramType: "hardware-timeline",
    baseTemplate: "concurrent-timeline-gantt",
    layoutArchetype: "protocol-sequence",
    recommendedPrimitives: ["stepBadge", "floatingTag", "blockArrow"],
    whenToUse: ["网络 RTT 缩减、零拷贝握手、硬件原子操作时序论证", "强调节省的具体周期数或微秒级路径"],
    avoidWhen: ["超过 6 条并发线程的大规模调度甘特（请用 journal-layered）"],
    keywords: ["RTT", "握手", "时序", "延迟", "黑白", "协议"],
    tones: [
      "干净利落黑白时序剖面，水平时间轴标清微秒刻度，斜向报文箭线配单色深蓝括弧醒目标出 1-RTT 缩减收益。",
      "极简双线对比时序，上轨灰色展示传统多次往返，下轨黑色实线呈现本文单程直达。",
    ],
    spatialRecipe: "左侧固定泳道标签栏（15%），右侧统一时间刻度区（80%），关键延迟差量用垂直虚线对齐标注。",
    highlightTrim: "只画决定关键路径的报文与事件；省略次要心跳与初始化报文。",
    svgKind: "timeline-gantt",
  },
  {
    scene: "sci-paper",
    category: "quantitative-chart",
    categoryLabel: "定量实验对比图",
    style: "pub-chart",
    title: "SCI 多子图定量性能对比脚本（matplotlib 300 DPI）",
    summary: "出版级双子图对比（吞吐扩展曲线 + 延迟分位柱状图），去顶右边框、含误差棒与统一学术色板。",
    engine: "matplotlib",
    profile: "comparison",
    diagramType: "comparison",
    layoutArchetype: "multi-panel-chart",
    recommendedPrimitives: [],
    whenToUse: ["论文 Evaluation 实验章节：吞吐/延迟/消融/扩展性曲线、柱状图、CDF", "要求从 JSON/CSV 数据可复现生成 300 DPI PDF/SVG/PNG"],
    avoidWhen: ["概念架构或拓扑示意图（请用 draw.io 引擎）"],
    keywords: ["实验图", "曲线", "柱状图", "matplotlib", "定量", "性能", "消融"],
    tones: [
      "出版级定量双子图，Okabe-Ito 色盲友好学术配色配差异化点型线型，去顶右边框并直标 Ours 加速倍数。",
      "紧凑清晰双栏实验图，浅灰细水平网格托底，误差棒与直接数值标注让审稿人无需查表即可读数。",
    ],
    spatialRecipe: "1×2 或 1×3 横向子图阵列（总宽 7.1 in 对应 180mm 双栏），顶置共享图例，子图标注 (a)/(b)。",
    highlightTrim: "禁用 3D 效果、禁用渐变阴影、禁塞冗余标题（图题放正文 Caption）；必须把真实数据分离到 sources/data.json。",
    svgKind: "pub-chart",
    chartKind: "sci-eval",
  },

  // ==================== 2. 重点研发 / 重大专项申报 (14) ====================
  {
    scene: "key-rd-grant",
    category: "survey-landscape",
    categoryLabel: "国内外现状与代差",
    style: "survey-mosaic",
    title: "国内外代表成果 2×3 现状拼盘（多宫格证据墙）",
    summary: "规整 2×3 细黑框原图/官图槽位（标出处）+ 底部红灰瓶颈收束条，10 秒确立国内外代差。",
    profile: "survey-mosaic",
    diagramType: "comparison",
    baseTemplate: "survey-6grid-mosaic",
    layoutArchetype: "mosaic-evidence-wall",
    recommendedPrimitives: ["photoSlot", "imageEmbedFrame", "floatingTag"],
    whenToUse: ["重点研发「国内外研究现状及发展趋势」核心图", "需要集中展示 NVIDIA/Broadcom/顶会原图证据并收束到四大共性瓶颈"],
    avoidWhen: ["手里没有任何合法公开原图或官图素材（可先改用 solemn-blueprint 代差对照图）"],
    keywords: ["国内外现状", "拼盘", "多宫格", "实物证据", "代差", "重点研发"],
    tones: [
      "严谨学术证据墙，6 枚等比细黑框按「国际商用/顶会前沿/国内现状」分区排布并标出处，底部深色收束条点出四大瓶颈。",
      "高密度低噪音 2×3 拼盘，纯白间隙留出清晰网格呼吸感，每格仅留 1 行短题 + 出处，绝不写长段综述文字。",
    ],
    spatialRecipe: "顶部极简分区眉签（8%）+ 中央 2×3 均分原图拼盘（74%，每格嵌入等比原图）+ 底部瓶颈收束条（14%）。",
    highlightTrim: "严格守科技部令第 24 号：全部嵌图用无分号 data-URI 且强制 aspect=fixed，每格注明公开来源或留 photo-slot。",
    svgKind: "survey-mosaic",
  },
  {
    scene: "key-rd-grant",
    category: "survey-landscape",
    categoryLabel: "国内外现状与代差",
    style: "solemn-blueprint",
    title: "国内外技术路线与瓶颈代差蓝图（严肃工程风）",
    summary: "无依赖原图的结构化代差矩阵，以深藏青与冷灰对比国际领跑路线与国内卡脖子缺口。",
    profile: "comparison",
    diagramType: "comparison",
    baseTemplate: "baseline-vs-delta",
    layoutArchetype: "gap-matrix-blueprint",
    recommendedPrimitives: ["domainZone", "floatingTag", "blockArrow"],
    whenToUse: ["需要将国外闭源生态、国内现状与本项目突破点做结构化三列对比", "不需要堆叠实拍素材时"],
    avoidWhen: ["评审更期待直观硬件/实测对比证据墙时（建议用 survey-mosaic）"],
    keywords: ["代差", "瓶颈", "国内外对比", "蓝图", "重点研发"],
    tones: [
      "国家级申报书庄重冷峻蓝图，左侧冷灰框解构现有国际垄断与国内短板，右侧深藏青粗箭锚定本项目自主替代路径。",
      "纯白底锐角硬框三列对照，零糖果色，以深绛红细边精准圈出 3 项卡脖子指标缺口。",
    ],
    spatialRecipe: "左「国外前沿」（30%）— 中「国内现状与瓶颈」（32%）— 右「本项目破局目标」（32%），画布宽 860px 保 ≥8.0pt。",
    highlightTrim: "每格限 2 条硬核量化短词（如“800G / 400ns”），禁止整段背景描述。",
    svgKind: "split-compare",
  },
  {
    scene: "key-rd-grant",
    category: "overall-panorama",
    categoryLabel: "总体架构与示范全景",
    style: "exhibition-real",
    title: "重点研发四层展厅实景全景总图（镇馆之宝）",
    summary: "左竖脊总题 + 四层宏观意象（重大应用→系统平台→核心装备→基础器件）+ 右特征护航栏。",
    profile: "exhibition-board",
    diagramType: "architecture",
    baseTemplate: "exhibition-four-tier",
    layoutArchetype: "exhibition-four-tier",
    recommendedPrimitives: ["verticalSpineBanner", "photoSlot", "imageEmbedFrame", "semanticFeatureRail"],
    whenToUse: ["重点研发/重大专项「总体架构图 / 总体思路与示范全景图」（全书第一核心大图）", "需要同时展示“顶天（国家重大应用）+ 立地（核心硬装备）”的宏大叙事"],
    avoidWhen: ["局部微架构或纯协议状态机（切勿滥用展厅风）"],
    keywords: ["总体架构", "全景", "展厅", "四层", "示范应用", "镇馆之宝", "重点研发"],
    tones: [
      "国家级科技成果展厅混排风，左竖深藏青脊柱统领全图，中区四层实景/概念图由应用向下贯通至芯片，右侧特征护航栏提炼核心指标。",
      "宏大克制工程全景，白底浅灰隔层承载四大层级，3D 概念图显式标注「概念示意」，自有实拍区留标准 photo-slot。",
    ],
    spatialRecipe: "左竖脊总题条（9%）+ 中央四层全景展区（68%，自上而下按应用/平台/装备/基础铺展）+ 右侧语义护航栏（21%）。",
    highlightTrim: "每层视觉以实景/概念图为主角、文字仅作短标题与指标锚点；严禁每层都堆满小方框变成传统框图。",
    svgKind: "exhibition-four-tier",
  },
  {
    scene: "key-rd-grant",
    category: "overall-panorama",
    categoryLabel: "总体架构与示范全景",
    style: "solemn-blueprint",
    title: "重点研发全栈总体技术架构蓝图（严肃工程风）",
    summary: "锐角硬框、全栈分层、横向贯通标准/安全/测试双侧保障栏的经典工程总架构图。",
    profile: "architecture",
    diagramType: "architecture",
    baseTemplate: "layered-system-stack",
    layoutArchetype: "blueprint-full-stack",
    recommendedPrimitives: ["domainZone", "verticalSpineBanner", "systemBus", "floatingTag"],
    whenToUse: ["偏软件/体系/标准类重点研发总体架构图", "评审偏好清晰模块边界与接口层次的严谨蓝图"],
    avoidWhen: ["同一申报书已连续 3 张纯框图（请与 exhibition-real / anchor-hybrid 交替节奏）"],
    keywords: ["全栈架构", "总体技术", "蓝图", "工程", "重点研发"],
    tones: [
      "严肃工信部/科技部工程蓝图风，深藏青与冷灰构筑四层全栈体系，左右双侧窄竖条承载标准规范与测试验证支撑。",
      "锐角白底厚重架构图，粗实线勾勒核心自研层，其余配套层用浅灰细边退居背景，大字号保证 A4 打印一目了然。",
    ],
    spatialRecipe: "左/右竖向支撑栏各占 10%，中央 76% 纵向 4 层堆叠，画布 880×560px，正文字号 14–16px。",
    highlightTrim: "严控总字数 ≤ 240 字，模块名用名词短语（≤10字），不用任何大圆角彩色胶囊。",
    svgKind: "layered-stack",
  },
  {
    scene: "key-rd-grant",
    category: "research-roadmap",
    categoryLabel: "研究思路与技术路线",
    style: "clean-flow",
    title: "问题→内容→产出三明治技术路线图（清爽流程风）",
    summary: "顶部科学问题与目标、中段分课题核心研究路径、底部考核指标与示范产出的经典三明治构图。",
    profile: "roadmap",
    diagramType: "pipeline",
    baseTemplate: "sandwich-problem-content-output",
    layoutArchetype: "sandwich-roadmap",
    recommendedPrimitives: ["domainZone", "blockArrow", "stepBadge", "floatingTag"],
    whenToUse: ["重点研发「总体研究思路与技术路线图」", "需要一眼交代“问题牵引 → 研究内容 → 指标与示范闭环”"],
    avoidWhen: ["单一底层算法的微结构细节"],
    keywords: ["技术路线", "三明治", "研究思路", "闭环", "重点研发"],
    tones: [
      "清爽庄重三明治分层，顶层暖灰/藏青标定科学问题，中层三列并行展开关键技术攻关，底层宽幅粗箭汇总量化考核指标。",
      "白底黑框高留白路线图，自上而下大箭头清晰传递问题牵引到示范验证的闭环因果，绝无多余装饰气泡。",
    ],
    spatialRecipe: "上层问题牵引（20%）→ 粗向下箭头 → 中层研究攻关（48%）→ 粗向下箭头 → 下层验证与产出（22%）。",
    highlightTrim: "中层每条攻关主线只保留 3–4 个关键动作节点，右侧可放一条反馈闭环箭回指顶层优化。",
    svgKind: "sandwich-roadmap",
  },
  {
    scene: "key-rd-grant",
    category: "research-roadmap",
    categoryLabel: "研究思路与技术路线",
    style: "solemn-blueprint",
    title: "双轨汇聚工程技术路线蓝图（严肃工程风）",
    summary: "软硬件双轨并行演进、关键节点交叉协同、最终汇聚到系统集成与示范验收的工程路线图。",
    profile: "roadmap",
    diagramType: "pipeline",
    baseTemplate: "problem-driven-roadmap",
    layoutArchetype: "dual-track-convergence",
    recommendedPrimitives: ["blockArrow", "stepBadge", "domainZone", "floatingTag"],
    whenToUse: ["软硬件协同攻关项目（如芯片+协议栈+系统集成）", "避免所有技术路线都长成同一种三明治模板"],
    avoidWhen: ["单条线性无协同的纯理论研究"],
    keywords: ["双轨汇聚", "软硬协同", "技术路线", "蓝图", "重点研发"],
    tones: [
      "深墨青与深藏青双轨平行蓝图，上轨推进核心硬件研制，下轨推进软件协议栈攻关，在右侧系统联调节点强力汇流。",
      "硬朗工程推进图，横向四阶段里程碑贯穿全图，以粗实线双向箭头标示软硬协同接口反馈。",
    ],
    spatialRecipe: "自左向右 4 阶段（需求分解 18% → 双轨并行攻关 44% → 集成联调 20% → 示范验收 18%），上下双轨留白均衡。",
    highlightTrim: "用阶段竖向虚线切分年度/里程碑，节点写清交付物名词（如“工程样片”“协议栈 v1”）。",
    svgKind: "three-stage-flow",
  },
  {
    scene: "key-rd-grant",
    category: "task-decomposition",
    categoryLabel: "课题分解与接口契约",
    style: "anchor-hybrid",
    title: "多课题分解与接口契约锚点图（图中有图风）",
    summary: "宏观五课题协同骨架 + 核心课题节点内嵌微缩实景/硬件锚点，兼顾逻辑接口与视觉记忆。",
    profile: "roadmap",
    diagramType: "architecture",
    baseTemplate: "task-decomposition-graph",
    layoutArchetype: "task-anchor-network",
    recommendedPrimitives: ["domainZone", "photoSlot", "blockArrow", "floatingTag"],
    whenToUse: ["重点研发「课题设置与相互关系图」「多课题接口契约图」", "希望课题关系图既交代清楚 I1–I12 接口流向，又避免干瘪纯文字方块"],
    avoidWhen: ["课题之间只有简单 1→2→3 串联时"],
    keywords: ["课题分解", "课题关系", "接口契约", "图中有图", "重点研发"],
    tones: [
      "图中有图协同关系图，外层以锐角冷灰框标定五个课题职责与接口编号，核心硬件与示范课题内嵌微缩实景锚点破除单调。",
      "中心辐射式课题联接蓝图，中央总体集成课题承接四周攻关课题，接口箭线标注清晰数据/样机交付契约。",
    ],
    spatialRecipe: "围绕总体目标/集成核心布置 4–5 个课题域，每个课题框内预留 60–90px 微缩图锚点位，箭线上标注接口编号。",
    highlightTrim: "每条接口线只标 1 个接口代号+核心交付物（≤8字）；微缩锚点与文字左右分离不重叠。",
    svgKind: "anchor-hybrid",
  },
  {
    scene: "key-rd-grant",
    category: "task-decomposition",
    categoryLabel: "课题分解与接口契约",
    style: "solemn-blueprint",
    title: "课题目标分解与参研协同蓝图（严肃工程风）",
    summary: "清晰刻画总项目目标到各课题、各参研单位的纵向拆解与横向接口闭环。",
    profile: "roadmap",
    diagramType: "architecture",
    baseTemplate: "task-decomposition-graph",
    layoutArchetype: "hierarchy-interface-map",
    recommendedPrimitives: ["domainZone", "blockArrow", "floatingTag", "stepBadge"],
    whenToUse: ["课题内部子任务分工、单位协同矩阵、WBS 分解图", "要求严肃清晰、信息密度均衡"],
    avoidWhen: ["需要强视觉冲击的封面级总体架构图"],
    keywords: ["课题分解", "参研单位", "协同", "WBS", "重点研发"],
    tones: [
      "严谨项目工程 WBS 蓝图，顶部深藏青横梁锚定项目总目标，下方分列五个独立课题柱并以底部横向集成总线串联。",
      "冷峻黑白灰课题协同图，实线箭头表征硬件/软件交付流，虚线箭头表征指标验收反馈流。",
    ],
    spatialRecipe: "顶栏总目标（16%）+ 中区多课题并列柱（58%）+ 底栏集成验证总线（18%），柱间标横向接口。",
    highlightTrim: "每个课题框限 1 行标题 + 2–3 条核心产出短词，禁止把课题考核指标全文抄进图里。",
    svgKind: "layered-stack",
  },
  {
    scene: "key-rd-grant",
    category: "core-tech-design",
    categoryLabel: "关键技术与微架构方案",
    style: "solemn-blueprint",
    title: "关键技术攻关方案蓝图（严肃工程风 · ≥8pt）",
    summary: "专为申报书正文关键技术章节打造，兼顾硬核工程模块细节与 Word 160mm 排版 ≥8.0pt 大字号。",
    profile: "mechanism",
    diagramType: "mechanism",
    baseTemplate: "protocol-feedback-loop",
    layoutArchetype: "core-mechanism-blueprint",
    recommendedPrimitives: ["domainZone", "stepBadge", "systemBus", "blockArrow"],
    whenToUse: ["重点研发「研究内容」中各关键技术点的原理与方案图", "既要体现技术深度，又不能缩小成论文蚂蚁字"],
    avoidWhen: ["宏观示范应用图（请用 exhibition-real）"],
    keywords: ["关键技术", "核心机理", "技术方案", "申报书", "大字号"],
    tones: [
      "严肃工科机理蓝图，画布宽控制在 860px 内保 Word 排版 ≥8.5pt，以深墨青标示本文自研机制与关键参数阈值。",
      "去繁就简的硬核原理剖面，炭黑硬线刻画系统主流程，仅用深绛红虚框与序号圆标突出三大技术突破点。",
    ],
    spatialRecipe: "画布严格控制在 820–920px 宽，核心机理由左向右 3–4 步展开，正文节点字号 14–16px。",
    highlightTrim: "相比 SCI 论文图主动做 30% 信息减法，保留最能打动评审专家的 2–3 个技术亮点与量化指标。",
    svgKind: "feedback-loop",
  },
  {
    scene: "key-rd-grant",
    category: "core-tech-design",
    categoryLabel: "关键技术与微架构方案",
    style: "journal-layered",
    title: "硬核芯片/系统分层微架构方案（顶刊分层色）",
    summary: "面向硬件芯片、高速互连、底层内核等关键技术点，以功能域守恒色清晰展示内部结构。",
    profile: "microarch",
    diagramType: "architecture",
    baseTemplate: "hardware-bus-microarch",
    layoutArchetype: "domain-microarch",
    recommendedPrimitives: ["systemBus", "microGrid", "muxTrapezoid", "ringBuffer"],
    whenToUse: ["申报书硬件/芯片/协议卸载卡核心架构设计图", "需要用专业硬件原语展现团队工程功底"],
    avoidWhen: ["纯管理/组织/商业模式说明"],
    keywords: ["微架构", "芯片方案", "硬件设计", "关键技术", "重点研发"],
    tones: [
      "顶刊级硬核工程微架构，中央宽灰总线连接四类功能域浅色块，字号放大至 14px 兼顾评审打印可读性与专业深度。",
      "精密硬件框图美学，以真实阵列网格与环形队列呈现吞吐瓶颈突破，杜绝空泛的软件圆角框。",
    ],
    spatialRecipe: "画布宽 880–960px，中央总线贯通，上下分置控制与高速数据通路，所有缩写附简洁中文短名。",
    highlightTrim: "每子块仅列 1 项核心规格（如 800Gbps / 64 通道），拒绝把芯片 Datasheet 抄进图框。",
    svgKind: "bus-microarch",
  },
  {
    scene: "key-rd-grant",
    category: "demo-validation",
    categoryLabel: "集群拓扑与示范测试",
    style: "exhibition-real",
    title: "工程示范应用与测试验证实景展板（展厅实物风）",
    summary: "上方物理集群/设备拓扑 + 下方三大行业示范场景与测试台架实拍替换槽，凸显落地可信度。",
    profile: "exhibition-board",
    diagramType: "architecture",
    baseTemplate: "exhibition-four-tier",
    layoutArchetype: "demo-showcase-board",
    recommendedPrimitives: ["verticalSpineBanner", "photoSlot", "imageEmbedFrame", "semanticFeatureRail"],
    whenToUse: ["重点研发「应用示范方案」「测试验证与示范部署图」", "需要体现真实集群机柜、仪表台架与典型行业落地场景"],
    avoidWhen: ["纯基础理论无工程示范项目"],
    keywords: ["示范应用", "测试验证", "集群拓扑", "实拍槽", "展厅", "重点研发"],
    tones: [
      "落地感拉满的示范验证展板，上方冷灰蓝拓扑交代千卡集群互连结构，下方三联实景/替换槽展示测试仪表与示范机房。",
      "工程验收视角混排图，右侧语义护航栏对齐三类权威第三方测试指标，自有设备区严守 photo-slot 诚信规范。",
    ],
    spatialRecipe: "上层集群/平台拓扑（42%）+ 下层 3 联示范与测试实景槽（44%）+ 右侧验收指标护航栏（18%）。",
    highlightTrim: "严禁 AI 生成伪造的真实测试示波器波形或机房实拍！自有实拍必须使用 photo-slot 标明拍摄清单。",
    svgKind: "exhibition-four-tier",
  },
  {
    scene: "key-rd-grant",
    category: "demo-validation",
    categoryLabel: "集群拓扑与示范测试",
    style: "solemn-blueprint",
    title: "集群物理组网与测试闭环蓝图（严肃工程风）",
    summary: "精准呈现 Leaf-Spine/Clos 物理组网层级、流量发生器、抓包分析仪与验收指标映射。",
    profile: "architecture",
    diagramType: "architecture",
    baseTemplate: "layered-system-stack",
    layoutArchetype: "topology-testbed",
    recommendedPrimitives: ["domainZone", "microGrid", "systemBus", "floatingTag"],
    whenToUse: ["网络/集群/系统测试床（Testbed）拓扑与第三方测评方案图", "强调端口规模、收敛比与测试闭环"],
    avoidWhen: ["不需要细节拓扑、侧重宏观行业应用展示时"],
    keywords: ["Clos", "组网", "测试床", "拓扑", "验收", "重点研发"],
    tones: [
      "硬朗工程组网蓝图，自上而下整齐排布 Core/Spine/Leaf 交换阵与计算节点阵列，右侧独立深灰框挂接权威测试仪表。",
      "清晰网络拓扑规范图，以不同线宽与虚实线区分 800G 业务光链与带外管理/测试监控链路。",
    ],
    spatialRecipe: "左侧 70% 分层物理拓扑（对称排布端口阵列）+ 右侧 26% 仪表测试与验收指标映射栏。",
    highlightTrim: "节点阵列用紧凑重复微单元表达规模（如“×64”标注），切勿画几十个密密麻麻小方块。",
    svgKind: "layered-stack",
  },
  {
    scene: "key-rd-grant",
    category: "schedule-governance",
    categoryLabel: "进度 TRL 与组织风控",
    style: "solemn-blueprint",
    title: "36 个月 TRL 跃升甘特与里程碑蓝图（严肃工程风）",
    summary: "按 3 年/6 半年刻度展开各课题研发进度、技术就绪度（TRL 4→8）跃升点与中期/结题考核闸门。",
    profile: "timeline",
    diagramType: "hardware-timeline",
    baseTemplate: "concurrent-timeline-gantt",
    layoutArchetype: "trl-gantt-blueprint",
    recommendedPrimitives: ["driverBand", "stepBadge", "floatingTag"],
    whenToUse: ["重点研发「年度计划与里程碑」「技术就绪度演进图」", "评审核查各课题进度衔接与中期节点合理性"],
    avoidWhen: ["组织管理架构或人员分工（请用 clean-flow 治理架构）"],
    keywords: ["进度", "甘特图", "TRL", "里程碑", "36个月", "重点研发"],
    tones: [
      "庄重工程进度甘特蓝图，顶部 36 个月时间标尺配深绛红中期/结题竖向闸门线，阶梯式色条凸显 TRL 逐级跃升。",
      "清晰可审计项目排期表，每条课题泳道只标关键交付里程碑菱形点，杜绝密密麻麻日历文字。",
    ],
    spatialRecipe: "顶部年度/季度刻度尺（12%）+ 5 条课题横向泳道（72%）+ 底部 TRL 跃升阶梯与闸门标注（14%）。",
    highlightTrim: "每个时间条仅写 1 个阶段成果短词；中期检查与结题验收用贯穿全高的红灰虚线标明。",
    svgKind: "timeline-gantt",
  },
  {
    scene: "key-rd-grant",
    category: "schedule-governance",
    categoryLabel: "进度 TRL 与组织风控",
    style: "clean-flow",
    title: "项目组织治理与风险防控图（清爽流程风）",
    summary: "决策层—咨询层—执行层三层组织架构配风险预警反馈环，简洁明了无官僚堆砌。",
    profile: "architecture",
    diagramType: "architecture",
    baseTemplate: "sandwich-problem-content-output",
    layoutArchetype: "governance-tree",
    recommendedPrimitives: ["domainZone", "blockArrow", "floatingTag"],
    whenToUse: ["重点研发「组织实施机制与保障措施」「质量与风险管控架构」", "需要快速交代牵头单位、专家组与各课题协同治理"],
    avoidWhen: ["时间维度排期（请用 solemn-blueprint 甘特图）"],
    keywords: ["组织管理", "治理架构", "风险防控", "保障机制", "重点研发"],
    tones: [
      "清朗现代项目管理图，三层锐角白底框清晰界定牵头总体组、咨询专家委与五大课题执行层，侧边细线构成质量闭环。",
      "极简治理架构，低饱和冷灰蓝区分行政协调与技术把关双线，字号宽裕不显拥挤。",
    ],
    spatialRecipe: "顶层项目管理与咨询双核（24%）→ 中层 5 课题执行阵（42%）→ 底层经费/知识产权/风控三大保障条（24%）。",
    highlightTrim: "每框只写机构职责短词（≤10字），把规章细则留在正文叙述。",
    svgKind: "sandwich-roadmap",
  },

  // ==================== 3. 国自然 / 基金申请书 (8) ====================
  {
    scene: "nsfc-grant",
    category: "scientific-problem",
    categoryLabel: "科学问题与瓶颈图",
    style: "clean-flow",
    title: "国自然科学问题凝练图（清爽流程风）",
    summary: "帮助函评专家 3 分钟看懂“国家/学科痛点 → 核心物理/数学矛盾 → 拟解决关键科学问题”。",
    profile: "mechanism",
    diagramType: "mechanism",
    baseTemplate: "problem-driven-roadmap",
    layoutArchetype: "problem-distillation",
    recommendedPrimitives: ["blockArrow", "stepBadge", "floatingTag"],
    whenToUse: ["国自然「立项依据」收尾图，承上启下引出科学问题与科学假说", "面上/青年/重点基金通用"],
    avoidWhen: ["技术路线总图（请用 overall-roadmap）"],
    keywords: ["国自然", "科学问题", "立项依据", "科学假说", "瓶颈"],
    tones: [
      "清澈思辨科学叙事，白底黑线由宏观现象逐层漏斗收束至核心科学矛盾，唯一深蓝锚框点亮本文科学假说。",
      "留白宽裕的基金立项总括图，左列两项对立约束形成张力碰撞，右列粗箭引出拟突破的关键科学问题。",
    ],
    spatialRecipe: "左「工程/现象挑战」（28%）→ 中「深层科学矛盾」（34%，醒目描边）→ 右「核心科学假说」（30%）。",
    highlightTrim: "切忌把整段“本研究拟……”抄进图框，每节点精炼为 6–12 字概念词。",
    svgKind: "three-stage-flow",
  },
  {
    scene: "nsfc-grant",
    category: "scientific-problem",
    categoryLabel: "科学问题与瓶颈图",
    style: "topconf-mono",
    title: "物理矛盾与极限权衡机理图（极简黑白点睛）",
    summary: "用极简黑白张力模型揭示现有理论的帕累托边界与本文打破权衡的物理机制。",
    profile: "comparison",
    diagramType: "comparison",
    baseTemplate: "baseline-vs-delta",
    layoutArchetype: "tradeoff-tension",
    recommendedPrimitives: ["floatingTag", "blockArrow", "stepBadge"],
    whenToUse: ["强调基础理论/物理机制中的二元权衡（如精度 vs 开销、吞吐 vs 尾延迟）", "偏理论/基础研究型国自然申请书"],
    avoidWhen: ["偏多模块工程集成方案"],
    keywords: ["帕累托", "权衡", "理论瓶颈", "国自然", "黑白"],
    tones: [
      "极简学术黑白机制图，细黑线刻画传统不可兼得的二元权衡边界，唯一深蓝/深红突破箭直指本文新自由度。",
      "克制纯粹的科学原理草图，零花哨色块，靠空间对称与关键符号公式直达本质。",
    ],
    spatialRecipe: "左右对比或上下因果对照，保留 ≥45% 纯白留白，核心突破点以单强调色框定。",
    highlightTrim: "用清晰的物理量或符号对立表达矛盾，避免堆叠形容词。",
    svgKind: "split-compare",
  },
  {
    scene: "nsfc-grant",
    category: "overall-roadmap",
    categoryLabel: "申请书总技术路线图",
    style: "clean-flow",
    title: "国自然四维咬合总技术路线图（清爽流程风）",
    summary: "科学问题 → 研究内容（1/2/3）→ 关键方法 → 实验验证四层严丝合缝，是基金评审最看重的路线总图。",
    profile: "roadmap",
    diagramType: "pipeline",
    baseTemplate: "sandwich-problem-content-output",
    layoutArchetype: "nsfc-four-layer-roadmap",
    recommendedPrimitives: ["domainZone", "blockArrow", "stepBadge", "floatingTag"],
    whenToUse: ["国自然「研究方案及可行性分析」核心总技术路线图", "需要一眼看清研究内容 1/2/3 之间的递进关系"],
    avoidWhen: ["单篇顶会论文（顶会不需要基金式总技术路线图）"],
    keywords: ["国自然", "技术路线", "研究内容", "研究方案", "基金"],
    tones: [
      "清朗利落基金路线图，自上而下串联科学假说、三项递进研究内容与闭环验证，浅冷灰底区隔层级，蓝箭指向核心目标。",
      "白底细框高可读性构图，用右侧反馈闭环线连接实验验证与理论模型修正，体现研究内在逻辑自洽。",
    ],
    spatialRecipe: "自上而下 4 层（假说 16% → 三大研究内容并行/递进 40% → 关键方法 22% → 验证产出 16%），右置闭环反馈箭。",
    highlightTrim: "研究内容 1/2/3 之间必须画出明确的数据或理论输入输出关系，切忌画成互不相连的三个孤岛！",
    svgKind: "sandwich-roadmap",
  },
  {
    scene: "nsfc-grant",
    category: "overall-roadmap",
    categoryLabel: "申请书总技术路线图",
    style: "solemn-blueprint",
    title: "重点基金立体技术路线蓝图（严肃工程风）",
    summary: "面向国自然重点/重大/杰青项目，以深藏青与冷灰蓝构建兼具理论深度与平台支撑的立体路线图。",
    profile: "roadmap",
    diagramType: "architecture",
    baseTemplate: "layered-system-stack",
    layoutArchetype: "nsfc-key-blueprint",
    recommendedPrimitives: ["domainZone", "verticalSpineBanner", "blockArrow", "floatingTag"],
    whenToUse: ["国自然重点/优青/杰青/联合基金等体量较大的基金申请书", "同时包含基础理论、关键算法与原型平台验证"],
    avoidWhen: ["体量精巧的青年基金（建议用 clean-flow 更显轻灵）"],
    keywords: ["重点基金", "杰青", "技术路线", "蓝图", "国自然"],
    tones: [
      "厚重克制重点基金蓝图，左竖栏锚定核心科学问题，主区三层由理论建模向下贯通至原型系统验证，深藏青与灰蓝层次分明。",
      "严肃工科基金路线图，锐角硬框无冗余装饰，字号严格 ≥8.0pt 保障评审电脑/纸质双端舒适阅读。",
    ],
    spatialRecipe: "左竖科学问题牵引条（12%）+ 中央三层递进主区（72%）+ 右侧可行性/已有基础呼应条（14%）。",
    highlightTrim: "总字数控制在 220 字以内，突出理论→方法→验证的层间耦合关系。",
    svgKind: "layered-stack",
  },
  {
    scene: "nsfc-grant",
    category: "method-framework",
    categoryLabel: "核心方法框架图",
    style: "journal-layered",
    title: "递进式核心研究方法框架图（顶刊分层色）",
    summary: "用于国自然「研究内容一/二/三」各自的具体方案配图，以低饱和功能域色彩讲透方法创新。",
    profile: "architecture",
    diagramType: "architecture",
    baseTemplate: "data-plane-pipeline",
    layoutArchetype: "method-module-framework",
    recommendedPrimitives: ["domainZone", "stepBadge", "blockArrow", "floatingTag"],
    whenToUse: ["基金正文分研究内容的方法原理配图", "展示清晰的数据输入、核心求解算子与输出表征"],
    avoidWhen: ["宏观总技术路线图"],
    keywords: ["研究方案", "方法框架", "研究内容", "国自然", "分层色"],
    tones: [
      "兼具学术精致与基金清晰度的方法框架，冷蓝/青绿/浅灰三色区分特征提取、创新求解与反馈优化，聚焦中段核心机理。",
      "层次分明的研究内容配图，编号圆标 ①–④ 串起算法推进顺序，让非极细分小同行也能迅速看懂创新所在。",
    ],
    spatialRecipe: "自左向右 3–4 个核心方法模块，上方标创新点浮签，下方附简明数据流或数学符号演变。",
    highlightTrim: "每个研究内容配图只聚焦该内容自身的 1 个核心创新机制，不要重复画全书总架构。",
    svgKind: "fast-slow-path",
  },
  {
    scene: "nsfc-grant",
    category: "method-framework",
    categoryLabel: "核心方法框架图",
    style: "anchor-hybrid",
    title: "理论方法与微缩实证锚点图（图中有图风）",
    summary: "方法框架中直接嵌入关键机制示意图或预实验特征切片，直观论证方案可行性。",
    profile: "mechanism",
    diagramType: "mechanism",
    baseTemplate: "task-decomposition-graph",
    layoutArchetype: "method-with-micro-visual",
    recommendedPrimitives: ["domainZone", "photoSlot", "blockArrow", "floatingTag"],
    whenToUse: ["方法涉及直观几何形态、特征图、网络拓扑或器件物理现象", "用微缩视觉锚点增强可行性说服力"],
    avoidWhen: ["纯符号推导无直观视觉载体"],
    keywords: ["图中有图", "方法", "可行性", "锚点", "国自然"],
    tones: [
      "图中有图基金方案图，外层清爽黑线框勾勒三步求解流程，关键步骤内嵌 90px 微缩特征/物理示意锚点，一眼见真章。",
      "理性框架配直观微缩视觉，文字极简短词，让视觉锚点替长段可行性文字说话。",
    ],
    spatialRecipe: "横向 3 阶段骨架（各占 28%），其中 1–2 个核心阶段内嵌等比微缩锚点槽（60–110px）。",
    highlightTrim: "微缩锚点保持清晰简洁，切忌把一整张密密麻麻论文原图硬缩进 60px 框里。",
    svgKind: "anchor-hybrid",
  },
  {
    scene: "nsfc-grant",
    category: "preliminary-proof",
    categoryLabel: "前期基础与预实验墙",
    style: "survey-mosaic",
    title: "前期代表成果与预实验证据墙（多宫格拼盘风）",
    summary: "规整拼排团队已发表代表性论文主图与前期原型照片，底部标注论文出处与性能实测亮点。",
    profile: "survey-mosaic",
    diagramType: "comparison",
    baseTemplate: "survey-6grid-mosaic",
    layoutArchetype: "preliminary-mosaic",
    recommendedPrimitives: ["photoSlot", "imageEmbedFrame", "floatingTag"],
    whenToUse: ["国自然「工作基础」展示团队前期积累、已发表成果与自有原型系统", "3 秒建立“团队完全干得成”的信任感"],
    avoidWhen: ["仅有 1 组预实验数值曲线（请用 pub-chart）"],
    keywords: ["研究基础", "前期工作", "预实验", "证据墙", "国自然"],
    tones: [
      "扎实可信的前期成果证据墙，4–6 格规整原图/原型槽各附发表期刊与核心指标，底部收束条直连本项目切入基础。",
      "克制学术展板布局，高对比网格衬托真实论文图表与实验样机，零花哨装饰彰显硬实力。",
    ],
    spatialRecipe: "2×2 或 2×3 等比网格（占 80% 高度），每格含原图/photo-slot + 底部 1 行出处指标签，最底收束条连接本项目。",
    highlightTrim: "每格必标本人/团队真实发表出处或自有原型实拍，严禁使用他人未署名图冒充前期基础。",
    svgKind: "survey-mosaic",
  },
  {
    scene: "nsfc-grant",
    category: "preliminary-proof",
    categoryLabel: "前期基础与预实验墙",
    style: "pub-chart",
    title: "预实验定量可行性验证图（matplotlib 300 DPI）",
    summary: "紧凑直观的预实验曲线/柱状对比脚本，用实测数据直接证明核心科学假说初步成立。",
    engine: "matplotlib",
    profile: "comparison",
    diagramType: "comparison",
    layoutArchetype: "preliminary-chart",
    recommendedPrimitives: [],
    whenToUse: ["国自然「可行性分析 / 预实验结果」", "用早期小规模实测数据展示趋势拐点与初步收益"],
    avoidWhen: ["多成果拼盘展示（请用 survey-mosaic）"],
    keywords: ["预实验", "可行性", "定量", "曲线", "matplotlib", "国自然"],
    tones: [
      "清晰直白的预实验双图，基线以中性灰虚线呈现，本文初步原型以深藏青实线醒目突出关键趋势拐点。",
      "高可读基金数据图，放大坐标轴与注释字号至 10–11pt，直接箭头标注初步实测提升幅度。",
    ],
    spatialRecipe: "单图或 1×2 紧凑双子图（宽 6.2 in 对应 158mm Word 通栏），大字号 + 直接关键点文字标注。",
    highlightTrim: "确保与正文预实验文字中的每一个数值严格一致，保留数据文件 sources/data.json 备查。",
    svgKind: "pub-chart",
    chartKind: "nsfc-prelim",
  },

  // ==================== 4. 学位论文与答辩 PPT (6) ====================
  {
    scene: "thesis-ppt",
    category: "hero-overview",
    categoryLabel: "答辩核心贡献总览",
    style: "exhibition-real",
    title: "16:9 答辩核心贡献全景展板（展厅实物风）",
    summary: "面向开题/中期/毕业答辩 PPT 首页总览，16:9 宽屏大字号（≥12pt）融合研究背景、核心系统与实物成果。",
    profile: "exhibition-board",
    diagramType: "architecture",
    baseTemplate: "exhibition-four-tier",
    layoutArchetype: "widescreen-hero",
    recommendedPrimitives: ["verticalSpineBanner", "photoSlot", "semanticFeatureRail"],
    whenToUse: ["硕博答辩 PPT 第 3–5 页核心贡献总览", "大屏投影远距离观看，需要极强视觉聚焦与大字号"],
    avoidWhen: ["双栏小字号 SCI 论文（字号与宽高比完全不同）"],
    keywords: ["答辩", "PPT", "16:9", "核心贡献", "展厅", "学位论文"],
    tones: [
      "16:9 宽屏大屏演说展板，左竖深蓝标题条锚定论文主题，中央三层实物与核心框架递进，右侧大字提炼三大创新贡献。",
      "高对比远距可读答辩图，字号全面拉大至 16–20px，精简文字至每处 ≤6 字关键词，一眼锁住评委注意力。",
    ],
    spatialRecipe: "16:9 宽画布（960×540px），左侧竖脊（10%）+ 中央三层宽屏展区（64%）+ 右侧创新亮点栏（24%）。",
    highlightTrim: "答辩图比论文图再减 40% 字数！每个区块仅保留口头讲述时的视觉提示词。",
    svgKind: "exhibition-four-tier",
  },
  {
    scene: "thesis-ppt",
    category: "hero-overview",
    categoryLabel: "答辩核心贡献总览",
    style: "anchor-hybrid",
    title: "核心创新点关联锚点总图（图中有图风）",
    summary: "以三大创新点为骨架，每个创新节点内嵌该章节代表性微缩图，助力评委快速建立全局记忆。",
    profile: "roadmap",
    diagramType: "architecture",
    baseTemplate: "task-decomposition-graph",
    layoutArchetype: "innovation-anchor-triptych",
    recommendedPrimitives: ["domainZone", "photoSlot", "blockArrow", "stepBadge"],
    whenToUse: ["学位论文「第一章 绪论 · 主要研究工作」或答辩 PPT「创新点总结页」", "希望把三个工作串成一个有机整体而非孤立拼接"],
    avoidWhen: ["单一小节内部机理详图"],
    keywords: ["创新点", "图中有图", "答辩", "学位论文", "锚点"],
    tones: [
      "三联画创新锚点总图，顶部一条科学问题总纲串联下方三座带微缩主图的创新支柱，底部收束至统一性能收益。",
      "宽屏清爽叙事图，用序号 ①②③ 与大箭头体现递进逻辑，每项创新内嵌清晰微缩图锚点增强视觉辨识。",
    ],
    spatialRecipe: "顶栏总目标（16%）+ 中区三联创新卡片（各带微缩锚点槽，64%）+ 底栏统一验证平台（16%）。",
    highlightTrim: "每项创新点只留 1 个短标题 + 1 枚量化增益徽章（如“延迟 -62%”）。",
    svgKind: "anchor-hybrid",
  },
  {
    scene: "thesis-ppt",
    category: "chapter-map",
    categoryLabel: "学位论文全篇脉络图",
    style: "clean-flow",
    title: "学位论文全篇组织结构脉络图（清爽流程风）",
    summary: "串联绪论、核心研究章（第 3–5 章）与总结展望的清晰逻辑主线，标明章间递进支撑关系。",
    profile: "roadmap",
    diagramType: "pipeline",
    baseTemplate: "sandwich-problem-content-output",
    layoutArchetype: "thesis-chapter-spine",
    recommendedPrimitives: ["stepBadge", "blockArrow", "domainZone", "floatingTag"],
    whenToUse: ["硕博学位论文第一章「论文组织结构图」", "答辩 PPT 目录页后的全篇逻辑导图"],
    avoidWhen: ["不要画成毫无逻辑连线的纯目录文字清单"],
    keywords: ["章节脉络", "论文结构", "组织结构", "学位论文", "答辩"],
    tones: [
      "干净雅致的论文导览图，左侧竖向章号脊柱配右侧清爽白底内容卡，粗实线箭头交代第 3→4→5 章逐层深化关系。",
      "高留白学术结构图，绪论与总结采用极浅灰框弱化，中间三章核心工作用深蓝边框提亮为视觉中心。",
    ],
    spatialRecipe: "自上而下或自左向右串联第 1–6 章，第 3–5 核心章占 60% 视觉权重并用逻辑箭线串联输入输出。",
    highlightTrim: "绝不直接复制三级标题进图！每章只凝练 1 句 ≤10 字的核心任务短语。",
    svgKind: "sandwich-roadmap",
  },
  {
    scene: "thesis-ppt",
    category: "chapter-map",
    categoryLabel: "学位论文全篇脉络图",
    style: "solemn-blueprint",
    title: "博士学位论文体系化架构脉络（严肃工程风）",
    summary: "面向体系庞大、软硬跨层的博士学位论文，以严肃工程蓝图清晰映射“科学问题↔论文各章↔系统层次”。",
    profile: "architecture",
    diagramType: "architecture",
    baseTemplate: "layered-system-stack",
    layoutArchetype: "thesis-layered-map",
    recommendedPrimitives: ["domainZone", "verticalSpineBanner", "floatingTag", "blockArrow"],
    whenToUse: ["博士学位论文多层级系统工作组织图", "需要呈现各章分别落在系统栈的哪一层"],
    avoidWhen: ["章节之间仅为简单时间顺序时"],
    keywords: ["博士论文", "体系映射", "蓝图", "章节结构"],
    tones: [
      "严谨博士论文体系蓝图，左侧标注各章编号，右侧一一对应至硬件层、协议层与调度层，深藏青色阶体现系统纵深。",
      "锐角灰蓝层次图，清晰呈现“自底向上支撑、自顶向下牵引”的整篇论文方法论闭环。",
    ],
    spatialRecipe: "左侧章节索引栏（20%）+ 右侧系统层次映射图（76%），横线一一精准对齐。",
    highlightTrim: "每章对应系统栈里明确的一层或一块，确保评委一眼明白博士工作的完整性与边界。",
    svgKind: "layered-stack",
  },
  {
    scene: "thesis-ppt",
    category: "result-highlight",
    categoryLabel: "实物与实测亮点展板",
    style: "survey-mosaic",
    title: "答辩样机实物与实测亮点拼盘（多宫格展板风）",
    summary: "展示硬件样机/系统界面实拍 + 关键实测亮点徽章，答辩尾声快速强化工程含金量。",
    profile: "survey-mosaic",
    diagramType: "comparison",
    baseTemplate: "survey-6grid-mosaic",
    layoutArchetype: "result-showcase-mosaic",
    recommendedPrimitives: ["photoSlot", "imageEmbedFrame", "floatingTag"],
    whenToUse: ["答辩 PPT 实验验证与成果展示页", "学位论文实物系统/开源生态落地展示"],
    avoidWhen: ["纯统计柱状对比（请用 pub-chart）"],
    keywords: ["实物样机", "成果展板", "答辩", "多宫格", "亮点"],
    tones: [
      "高质感答辩成果展板，2×2 大格实拍/界面替换槽配醒目指标角标，底部一行总览发表论文、专利与开源实绩。",
      "极简宽屏实证拼盘，大留白衬托真实硬件样机与测试台架，杜绝文字墙干扰听众。",
    ],
    spatialRecipe: "16:9 宽屏 2×2 或 3×1 大图网格（76% 高度），底部宽幅核心指标汇总条（18%）。",
    highlightTrim: "每张实拍图只配 1 行 ≤8 字标签 + 1 个硬指标数字。",
    svgKind: "survey-mosaic",
  },
  {
    scene: "thesis-ppt",
    category: "result-highlight",
    categoryLabel: "实物与实测亮点展板",
    style: "pub-chart",
    title: "答辩大屏高对比亮点加速比图（matplotlib 300 DPI）",
    summary: "专为投影大屏优化的高对比、超大字号（13–15pt）核心加速比与收益瀑布/柱状图。",
    engine: "matplotlib",
    profile: "comparison",
    diagramType: "comparison",
    layoutArchetype: "ppt-hero-chart",
    recommendedPrimitives: [],
    whenToUse: ["答辩 PPT 实验总结页：一图讲清核心加速比/能耗降幅/精度跃升", "远距离投影需大字号直读"],
    avoidWhen: ["论文正文紧凑双栏图（字号过大）"],
    keywords: ["答辩图", "加速比", "大字号", "matplotlib", "PPT"],
    tones: [
      "答辩大屏一击必杀柱状图，基线全部淡灰后退，本文方案以深藏青/高对比蓝突出，顶部超大字直标 3.4× 加速。",
      "零噪音宽屏定量图，去边框去冗余图例，把数字和结论直接印在柱顶让评委远距秒懂。",
    ],
    spatialRecipe: "16:9 单主图或宽屏双子图（8.5×4.2 in），坐标与柱顶标注字体 ≥12pt。",
    highlightTrim: "每张 PPT 数据图只传递 1 个核心结论，把次要消融留到 Backup Slide。",
    svgKind: "pub-chart",
    chartKind: "ppt-highlight",
  },

  // ==================== 5. 综述 / 白皮书 / 架构文档 (6) ====================
  {
    scene: "tech-survey",
    category: "taxonomy-tree",
    categoryLabel: "领域分类谱系树",
    style: "clean-flow",
    title: "领域技术分类谱系树（清爽流程风）",
    summary: "自左向右展开三级分类谱系树，叶节点挂载代表性顶会/系统工作，适合综述核心 Taxonomy 图。",
    profile: "architecture",
    diagramType: "architecture",
    baseTemplate: "task-decomposition-graph",
    layoutArchetype: "horizontal-taxonomy-tree",
    recommendedPrimitives: ["domainZone", "blockArrow", "floatingTag"],
    whenToUse: ["ACM CSUR / IEEE ComST 综述论文分类总图（Taxonomy）", "技术调研报告中梳理主流流派"],
    avoidWhen: ["强调年代先后顺序的演进图（请用 generation-evolution）"],
    keywords: ["综述", "分类树", "Taxonomy", "谱系", "调研"],
    tones: [
      "清朗树状分类谱系，根→一级流派→二级技术→代表系统由左向右工整正交分支，纯白底细框保高密度下依然清爽。",
      "结构严谨的学术分类图，一级分支施以极浅中性灰底，叶节点整齐列举代表工作及年份（如 FlowTurbo'25）。",
    ],
    spatialRecipe: "自左向右 4 级正交树（根节点 14% → 一级 22% → 二级 26% → 代表工作叶列 34%）。",
    highlightTrim: "同一层级保持相同高度与对齐基准；叶节点仅列代表工作短名+年份，不写摘要句子。",
    svgKind: "taxonomy-tree",
  },
  {
    scene: "tech-survey",
    category: "taxonomy-tree",
    categoryLabel: "领域分类谱系树",
    style: "journal-layered",
    title: "多维特征分类矩阵谱系（顶刊分层色）",
    summary: "按技术维度分色编码的层级分类图，便于读者跨流派横向比较共同技术底座。",
    profile: "architecture",
    diagramType: "architecture",
    baseTemplate: "layered-system-stack",
    layoutArchetype: "colored-taxonomy-matrix",
    recommendedPrimitives: ["domainZone", "floatingTag", "ratioBar"],
    whenToUse: ["分类存在交叉维度（如软件机制 × 硬件卸载维度）", "期刊综述希望用克制色彩区分 3–4 大技术阵营"],
    avoidWhen: ["单维纯树状层级（用 clean-flow 更简洁）"],
    keywords: ["分类矩阵", "综述", "顶刊", "技术流派", "多维"],
    tones: [
      "顶刊多维谱系图，蓝/青/琥珀/灰四色清晰标识四大流派，横向维度槽对齐便于读者跨流派直视优劣差异。",
      "低饱和克制矩阵布局，外框统一细灰线，仅以顶部细色条标识流派归属，保证整体素雅耐看。",
    ],
    spatialRecipe: "顶部流派色带（12%）+ 3–4 列并排分类域（82%），每列内按抽象层次整齐对齐。",
    highlightTrim: "色系严守 ≤4 种低饱和学术色；每格限 2–3 个代表方法标签。",
    svgKind: "taxonomy-tree",
  },
  {
    scene: "tech-survey",
    category: "generation-evolution",
    categoryLabel: "代际与标准演进图",
    style: "solemn-blueprint",
    title: "代际标准与架构演进时间轴（严肃工程风）",
    summary: "贯穿全宽的主时间轴 + 上下交替排布代际里程碑与关键速率/架构跃升指标，适合白皮书与综述。",
    profile: "timeline",
    diagramType: "hardware-timeline",
    baseTemplate: "concurrent-timeline-gantt",
    layoutArchetype: "milestone-evolution-axis",
    recommendedPrimitives: ["driverBand", "stepBadge", "blockArrow", "floatingTag"],
    whenToUse: ["产业白皮书、标准演进（如 100G→200G→400G→800G→1.6T）、芯片代际更迭", "交代技术范式跃迁节点"],
    avoidWhen: ["短期月度项目进度甘特（请用 key-rd-grant/schedule-governance）"],
    keywords: ["代际演进", "时间轴", "标准", "路线图", "白皮书", "综述"],
    tones: [
      "厚重产业演进时间轴，中央深藏青粗箭自左向右贯通五代标准，上下交替挂载关键技术拐点与量化速率跨越。",
      "冷峻工程演进蓝图，以阶梯式底纹深度体现从早期探索到下一代前沿的代差跃迁。",
    ],
    spatialRecipe: "中央主时间轴（16%）+ 上方标准/速率里程碑（38%）+ 下方核心架构范式变化（38%）。",
    highlightTrim: "每代只保留 1 个年代 + 1 个核心标准代号 + 1 个标志性指标变化。",
    svgKind: "timeline-gantt",
  },
  {
    scene: "tech-survey",
    category: "generation-evolution",
    categoryLabel: "代际与标准演进图",
    style: "survey-mosaic",
    title: "代际代表系统图文演进墙（现状多宫格风）",
    summary: "时间轴串联每一代最具代表性的真实硬件/架构原图卡片，兼具视觉冲击与历史纵深感。",
    profile: "survey-mosaic",
    diagramType: "comparison",
    baseTemplate: "survey-6grid-mosaic",
    layoutArchetype: "visual-evolution-strip",
    recommendedPrimitives: ["photoSlot", "imageEmbedFrame", "blockArrow", "floatingTag"],
    whenToUse: ["技术史综述、行业白皮书硬件演进展页", "手头有各代官方产品图或经典论文架构图"],
    avoidWhen: ["无公开图示素材时（请用 solemn-blueprint）"],
    keywords: ["演进墙", "硬件史", "多宫格", "白皮书", "综述"],
    tones: [
      "博物馆展陈式代际演进墙，横向时间轴贯穿 4–6 枚规整代表图卡，清晰标明出处年份与代际性能飞跃。",
      "规整细黑框图文带，视觉聚焦硬件形态与架构代差演变，底部一条趋势线总结演进规律。",
    ],
    spatialRecipe: "横向 1×4 或 2×3 按年代递增排布卡片（74%），中间或底部贯通演进箭头与趋势结论（18%）。",
    highlightTrim: "每张卡强制注明公开来源与年份，遵守 aspect=fixed 与无分号 data-URI 规范。",
    svgKind: "survey-mosaic",
  },
  {
    scene: "tech-survey",
    category: "ecosystem-map",
    categoryLabel: "生态栈与基准总览",
    style: "solemn-blueprint",
    title: "全栈软硬件生态全景图（严肃工程风）",
    summary: "从底层芯片/互连到系统软件、框架与行业应用的完整产业生态分层图，清晰标示开源/闭源边界。",
    profile: "architecture",
    diagramType: "architecture",
    baseTemplate: "layered-system-stack",
    layoutArchetype: "ecosystem-stack",
    recommendedPrimitives: ["domainZone", "verticalSpineBanner", "floatingTag"],
    whenToUse: ["行业白皮书「产业生态全景图」、架构文档「技术栈总览」", "呈现上下游厂商/开源项目定位与缺口"],
    avoidWhen: ["单一论文核心算法细节"],
    keywords: ["生态栈", "产业全景", "白皮书", "架构文档", "分层"],
    tones: [
      "权威白皮书全栈生态蓝图，五层冷灰与深藏青横条清晰界定芯片至应用各环节，虚线框出当前国产/开源薄弱环节。",
      "规整建筑层级视图，左侧标层名、中央分列代表产品/开源协议徽章，右侧纵栏标定标准组织与基准评测。",
    ],
    spatialRecipe: "左层标题条（14%）+ 中央 4–5 层生态横带（72%）+ 右侧跨层标准与基准栏（14%）。",
    highlightTrim: "每层代表项目/标准控制在 4–6 个短名，避免塞满上百个微缩 Logo 变成乱麻。",
    svgKind: "layered-stack",
  },
  {
    scene: "tech-survey",
    category: "ecosystem-map",
    categoryLabel: "生态栈与基准总览",
    style: "pub-chart",
    title: "跨代/跨产品定量基准帕累托图（matplotlib 300 DPI）",
    summary: "出版级跨产品基准散点/气泡/分组柱状对比脚本，直观呈现帕累托前沿与代际性能趋势。",
    engine: "matplotlib",
    profile: "comparison",
    diagramType: "comparison",
    layoutArchetype: "benchmark-pareto-chart",
    recommendedPrimitives: [],
    whenToUse: ["综述/白皮书「主流系统定量基准对比」「性能-功耗帕累托前沿」", "展示多代或多个公开系统的实测坐标分布"],
    avoidWhen: ["非定量概念层次（请用 solemn-blueprint）"],
    keywords: ["基准对比", "帕累托", "白皮书", "综述", "matplotlib", "定量"],
    tones: [
      "白皮书权威帕累托散点基准图，对数坐标清晰拉开代际跨度，虚线勾勒帕累托前沿并直标各代表系统名称与年份。",
      "克制多系列定量评测图，Okabe-Ito 学术配色区分架构阵营，无顶右边框并附完整数据来源注脚。",
    ],
    spatialRecipe: "单幅宽比例帕累托图或 1×2 基准对比图（宽 6.8 in），直接标签防重叠偏移，右下角注明基准口径。",
    highlightTrim: "每个数据点来源必须记录在 sources/data.json 中，严禁估算虚构第三方产品实测值。",
    svgKind: "pub-chart",
    chartKind: "survey-pareto",
  },
];

/** 生成风格契合的清晰矢量化微缩结构预览图（preview.svg） */
function buildPreviewSvg(spec, styleMeta) {
  const accent = styleMeta.accentHex;
  const tint = styleMeta.tintHex;
  const dark = "#1E293B";
  const muted = "#64748B";
  const light = "#E2E8F0";

  let body = "";
  switch (spec.svgKind) {
    case "split-compare":
      body = `
        <rect x="14" y="24" width="112" height="114" rx="4" fill="#F8FAFC" stroke="${muted}" stroke-width="1.2" stroke-dasharray="4 2"/>
        <rect x="24" y="42" width="92" height="22" rx="2" fill="#FFFFFF" stroke="${muted}" stroke-width="1"/>
        <rect x="24" y="74" width="92" height="22" rx="2" fill="#FEE2E2" stroke="#B91C1C" stroke-width="1.2"/>
        <rect x="24" y="106" width="92" height="20" rx="2" fill="#FFFFFF" stroke="${muted}" stroke-width="1"/>
        <path d="M134 81 L154 81 L154 74 L166 85 L154 96 L154 89 L134 89 Z" fill="${accent}"/>
        <rect x="174" y="24" width="112" height="114" rx="4" fill="${tint}" stroke="${accent}" stroke-width="1.6"/>
        <rect x="184" y="42" width="92" height="22" rx="2" fill="#FFFFFF" stroke="${dark}" stroke-width="1"/>
        <rect x="184" y="74" width="92" height="24" rx="2" fill="${accent}" opacity="0.18" stroke="${accent}" stroke-width="1.5"/>
        <rect x="184" y="108" width="92" height="18" rx="2" fill="#FFFFFF" stroke="${dark}" stroke-width="1"/>`;
      break;
    case "three-stage-flow":
      body = `
        <rect x="14" y="34" width="76" height="94" rx="4" fill="#FFFFFF" stroke="${dark}" stroke-width="1.2"/>
        <rect x="22" y="52" width="60" height="18" rx="2" fill="${light}"/>
        <rect x="22" y="78" width="60" height="18" rx="2" fill="${light}"/>
        <rect x="22" y="104" width="60" height="14" rx="2" fill="${tint}"/>
        <path d="M94 78 L108 78 L108 73 L116 81 L108 89 L108 84 L94 84 Z" fill="${accent}"/>
        <rect x="118" y="34" width="76" height="94" rx="4" fill="${tint}" stroke="${accent}" stroke-width="1.6"/>
        <rect x="126" y="52" width="60" height="20" rx="2" fill="#FFFFFF" stroke="${accent}" stroke-width="1"/>
        <rect x="126" y="80" width="60" height="20" rx="2" fill="#FFFFFF" stroke="${accent}" stroke-width="1"/>
        <path d="M198 78 L212 78 L212 73 L220 81 L212 89 L212 84 L198 84 Z" fill="${accent}"/>
        <rect x="222" y="34" width="64" height="94" rx="4" fill="#FFFFFF" stroke="${dark}" stroke-width="1.2"/>
        <rect x="230" y="56" width="48" height="46" rx="3" fill="${accent}" opacity="0.16" stroke="${accent}" stroke-width="1.2"/>`;
      break;
    case "layered-stack":
      body = `
        <rect x="16" y="22" width="268" height="28" rx="3" fill="${tint}" stroke="${accent}" stroke-width="1.4"/>
        <rect x="26" y="29" width="74" height="14" rx="2" fill="#FFFFFF" stroke="${dark}" stroke-width="0.9"/>
        <rect x="112" y="29" width="76" height="14" rx="2" fill="#FFFFFF" stroke="${dark}" stroke-width="0.9"/>
        <rect x="200" y="29" width="74" height="14" rx="2" fill="#FFFFFF" stroke="${dark}" stroke-width="0.9"/>
        <rect x="16" y="60" width="268" height="38" rx="3" fill="#FFFFFF" stroke="${dark}" stroke-width="1.4"/>
        <rect x="26" y="69" width="114" height="20" rx="2" fill="${accent}" opacity="0.16" stroke="${accent}" stroke-width="1.2"/>
        <rect x="150" y="69" width="124" height="20" rx="2" fill="${light}" stroke="${dark}" stroke-width="1"/>
        <rect x="16" y="108" width="268" height="28" rx="3" fill="#F1F5F9" stroke="${muted}" stroke-width="1.2"/>
        <line x1="150" y1="50" x2="150" y2="60" stroke="${accent}" stroke-width="1.8"/>
        <line x1="150" y1="98" x2="150" y2="108" stroke="${dark}" stroke-width="1.6"/>`;
      break;
    case "fast-slow-path":
      body = `
        <rect x="16" y="24" width="268" height="42" rx="3" fill="#F8FAFC" stroke="${muted}" stroke-width="1" stroke-dasharray="4 2"/>
        <rect x="28" y="35" width="66" height="20" rx="2" fill="#FFFFFF" stroke="${muted}" stroke-width="1"/>
        <rect x="116" y="35" width="68" height="20" rx="2" fill="#FFFFFF" stroke="${muted}" stroke-width="1"/>
        <rect x="206" y="35" width="66" height="20" rx="2" fill="#FFFFFF" stroke="${muted}" stroke-width="1"/>
        <rect x="16" y="80" width="268" height="54" rx="3" fill="#FFFFFF" stroke="${dark}" stroke-width="1.5"/>
        <rect x="28" y="95" width="66" height="24" rx="2" fill="${tint}" stroke="${accent}" stroke-width="1.4"/>
        <rect x="116" y="95" width="68" height="24" rx="2" fill="${accent}" opacity="0.2" stroke="${accent}" stroke-width="1.6"/>
        <rect x="206" y="95" width="66" height="24" rx="2" fill="${tint}" stroke="${accent}" stroke-width="1.4"/>
        <line x1="94" y1="107" x2="116" y2="107" stroke="${accent}" stroke-width="2.2"/>
        <line x1="184" y1="107" x2="206" y2="107" stroke="${accent}" stroke-width="2.2"/>`;
      break;
    case "bus-microarch":
      body = `
        <rect x="18" y="22" width="54" height="36" rx="2" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="1.2"/>
        <rect x="82" y="22" width="54" height="36" rx="2" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="1.2"/>
        <rect x="146" y="22" width="62" height="36" rx="2" fill="#F0FDFA" stroke="#0F766E" stroke-width="1.2"/>
        <rect x="218" y="22" width="64" height="36" rx="2" fill="#FFFBEB" stroke="#B45309" stroke-width="1.2"/>
        <rect x="14" y="70" width="272" height="18" rx="2" fill="#CBD5E1" stroke="${dark}" stroke-width="1.4"/>
        <line x1="45" y1="58" x2="45" y2="70" stroke="${dark}" stroke-width="1.4"/>
        <line x1="109" y1="58" x2="109" y2="70" stroke="${dark}" stroke-width="1.4"/>
        <line x1="177" y1="58" x2="177" y2="70" stroke="${dark}" stroke-width="1.4"/>
        <line x1="250" y1="58" x2="250" y2="70" stroke="${dark}" stroke-width="1.4"/>
        <rect x="18" y="100" width="122" height="36" rx="2" fill="#F8FAFC" stroke="${dark}" stroke-width="1.2"/>
        <polygon points="154,104 202,104 194,132 162,132" fill="${tint}" stroke="${accent}" stroke-width="1.3"/>
        <rect x="214" y="100" width="68" height="36" rx="2" fill="#F1F5F9" stroke="${dark}" stroke-width="1.2"/>`;
      break;
    case "feedback-loop":
      body = `
        <rect x="16" y="34" width="68" height="72" rx="3" fill="#FFFFFF" stroke="${dark}" stroke-width="1.3"/>
        <rect x="116" y="34" width="68" height="72" rx="3" fill="${tint}" stroke="${accent}" stroke-width="1.6"/>
        <rect x="216" y="34" width="68" height="72" rx="3" fill="#FFFFFF" stroke="${dark}" stroke-width="1.3"/>
        <line x1="84" y1="58" x2="116" y2="58" stroke="${accent}" stroke-width="2"/>
        <line x1="184" y1="58" x2="216" y2="58" stroke="${accent}" stroke-width="2"/>
        <path d="M250 106 L250 128 L50 128 L50 106" fill="none" stroke="#B91C1C" stroke-width="1.5" stroke-dasharray="4 2"/>
        <circle cx="100" cy="48" r="7" fill="${accent}"/>
        <circle cx="200" cy="48" r="7" fill="${accent}"/>
        <circle cx="150" cy="128" r="7" fill="#B91C1C"/>`;
      break;
    case "model-tensor":
      body = `
        <rect x="16" y="30" width="22" height="96" rx="3" fill="${light}" stroke="${dark}" stroke-width="1.1"/>
        <rect x="52" y="42" width="38" height="72" rx="3" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="1.3"/>
        <rect x="104" y="34" width="46" height="88" rx="3" fill="#F0FDFA" stroke="#0F766E" stroke-width="1.4"/>
        <path d="M90 78 L104 78" stroke="${dark}" stroke-width="1.5"/>
        <path d="M71 42 C71 20, 175 20, 175 42" fill="none" stroke="${accent}" stroke-width="1.4"/>
        <rect x="164" y="28" width="120" height="100" rx="4" fill="#F8FAFC" stroke="${accent}" stroke-width="1.3" stroke-dasharray="4 2"/>
        <rect x="176" y="42" width="96" height="20" rx="2" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="1"/>
        <rect x="176" y="70" width="96" height="20" rx="2" fill="#FFFBEB" stroke="#B45309" stroke-width="1"/>
        <rect x="176" y="98" width="96" height="20" rx="2" fill="#F0FDFA" stroke="#0F766E" stroke-width="1"/>`;
      break;
    case "timeline-gantt":
      body = `
        <line x1="18" y1="128" x2="284" y2="128" stroke="${dark}" stroke-width="1.4"/>
        <line x1="172" y1="22" x2="172" y2="128" stroke="#B91C1C" stroke-width="1.2" stroke-dasharray="3 2"/>
        <rect x="24" y="28" width="76" height="16" rx="2" fill="#CBD5E1" stroke="${dark}" stroke-width="0.9"/>
        <rect x="104" y="28" width="84" height="16" rx="2" fill="${light}" stroke="${muted}" stroke-width="0.9"/>
        <rect x="24" y="54" width="66" height="16" rx="2" fill="${accent}" opacity="0.85"/>
        <rect x="94" y="54" width="92" height="16" rx="2" fill="#0F766E" opacity="0.8"/>
        <rect x="64" y="80" width="108" height="16" rx="2" fill="${tint}" stroke="${accent}" stroke-width="1.2"/>
        <rect x="176" y="80" width="86" height="16" rx="2" fill="${accent}" opacity="0.24" stroke="${accent}" stroke-width="1.2"/>
        <rect x="130" y="104" width="132" height="16" rx="2" fill="#F1F5F9" stroke="${dark}" stroke-width="1"/>`;
      break;
    case "exhibition-four-tier":
      body = `
        <rect x="12" y="18" width="24" height="124" rx="2" fill="${accent}"/>
        <rect x="44" y="18" width="184" height="26" rx="2" fill="${tint}" stroke="${accent}" stroke-width="1.1"/>
        <rect x="44" y="50" width="184" height="28" rx="2" fill="#FFFFFF" stroke="${dark}" stroke-width="1.1"/>
        <rect x="52" y="55" width="44" height="18" rx="2" fill="${light}" stroke="${muted}" stroke-width="0.8"/>
        <rect x="104" y="55" width="54" height="18" rx="2" fill="${light}" stroke="${muted}" stroke-width="0.8"/>
        <rect x="166" y="55" width="54" height="18" rx="2" fill="${light}" stroke="${muted}" stroke-width="0.8"/>
        <rect x="44" y="84" width="184" height="26" rx="2" fill="#F8FAFC" stroke="${dark}" stroke-width="1.1"/>
        <rect x="44" y="116" width="184" height="26" rx="2" fill="#F1F5F9" stroke="${muted}" stroke-width="1.1"/>
        <rect x="236" y="18" width="52" height="124" rx="2" fill="${tint}" stroke="${accent}" stroke-width="1.2"/>
        <rect x="242" y="28" width="40" height="18" rx="2" fill="#FFFFFF"/>
        <rect x="242" y="56" width="40" height="18" rx="2" fill="#FFFFFF"/>
        <rect x="242" y="84" width="40" height="18" rx="2" fill="#FFFFFF"/>
        <rect x="242" y="112" width="40" height="18" rx="2" fill="#FFFFFF"/>`;
      break;
    case "survey-mosaic":
      body = `
        <rect x="16" y="20" width="84" height="44" rx="2" fill="#F8FAFC" stroke="${dark}" stroke-width="1.1"/>
        <rect x="108" y="20" width="84" height="44" rx="2" fill="#F8FAFC" stroke="${dark}" stroke-width="1.1"/>
        <rect x="200" y="20" width="84" height="44" rx="2" fill="#F8FAFC" stroke="${dark}" stroke-width="1.1"/>
        <rect x="16" y="70" width="84" height="44" rx="2" fill="#F8FAFC" stroke="${dark}" stroke-width="1.1"/>
        <rect x="108" y="70" width="84" height="44" rx="2" fill="#F8FAFC" stroke="${dark}" stroke-width="1.1"/>
        <rect x="200" y="70" width="84" height="44" rx="2" fill="#F8FAFC" stroke="${dark}" stroke-width="1.1"/>
        <line x1="26" y1="54" x2="90" y2="54" stroke="${muted}" stroke-width="1"/>
        <line x1="118" y1="54" x2="182" y2="54" stroke="${muted}" stroke-width="1"/>
        <line x1="210" y1="54" x2="274" y2="54" stroke="${muted}" stroke-width="1"/>
        <rect x="16" y="122" width="268" height="20" rx="2" fill="${accent}" opacity="0.16" stroke="${accent}" stroke-width="1.3"/>`;
      break;
    case "sandwich-roadmap":
      body = `
        <rect x="20" y="18" width="260" height="24" rx="3" fill="#FFFBEB" stroke="#B45309" stroke-width="1.2"/>
        <path d="M146 44 L154 44 L150 53 Z" fill="${accent}"/>
        <rect x="20" y="56" width="80" height="48" rx="3" fill="${tint}" stroke="${accent}" stroke-width="1.3"/>
        <rect x="110" y="56" width="80" height="48" rx="3" fill="${tint}" stroke="${accent}" stroke-width="1.3"/>
        <rect x="200" y="56" width="80" height="48" rx="3" fill="${tint}" stroke="${accent}" stroke-width="1.3"/>
        <path d="M146 106 L154 106 L150 115 Z" fill="${accent}"/>
        <rect x="20" y="118" width="260" height="24" rx="3" fill="#F0FDF4" stroke="#15803D" stroke-width="1.2"/>`;
      break;
    case "anchor-hybrid":
      body = `
        <rect x="22" y="20" width="256" height="22" rx="2" fill="${tint}" stroke="${accent}" stroke-width="1.3"/>
        <rect x="22" y="54" width="78" height="62" rx="3" fill="#FFFFFF" stroke="${dark}" stroke-width="1.2"/>
        <rect x="30" y="82" width="62" height="26" rx="2" fill="${light}" stroke="${accent}" stroke-width="1" stroke-dasharray="3 2"/>
        <rect x="111" y="54" width="78" height="62" rx="3" fill="${tint}" stroke="${accent}" stroke-width="1.5"/>
        <rect x="119" y="82" width="62" height="26" rx="2" fill="#FFFFFF" stroke="${accent}" stroke-width="1"/>
        <rect x="200" y="54" width="78" height="62" rx="3" fill="#FFFFFF" stroke="${dark}" stroke-width="1.2"/>
        <rect x="208" y="82" width="62" height="26" rx="2" fill="${light}" stroke="${muted}" stroke-width="1" stroke-dasharray="3 2"/>
        <rect x="22" y="124" width="256" height="18" rx="2" fill="#F1F5F9" stroke="${dark}" stroke-width="1"/>`;
      break;
    case "taxonomy-tree":
      body = `
        <rect x="14" y="64" width="46" height="32" rx="3" fill="${accent}" opacity="0.2" stroke="${accent}" stroke-width="1.5"/>
        <path d="M60 80 L76 80 L76 36 L92 36 M76 80 L92 80 M76 80 L76 124 L92 124" fill="none" stroke="${dark}" stroke-width="1.3"/>
        <rect x="92" y="24" width="62" height="24" rx="2" fill="${tint}" stroke="${accent}" stroke-width="1.2"/>
        <rect x="92" y="68" width="62" height="24" rx="2" fill="#F0FDFA" stroke="#0F766E" stroke-width="1.2"/>
        <rect x="92" y="112" width="62" height="24" rx="2" fill="#FFFBEB" stroke="#B45309" stroke-width="1.2"/>
        <path d="M154 36 L176 36 M154 80 L176 80 M154 124 L176 124" stroke="${muted}" stroke-width="1.2"/>
        <rect x="176" y="20" width="108" height="14" rx="2" fill="#FFFFFF" stroke="${muted}" stroke-width="1"/>
        <rect x="176" y="38" width="108" height="14" rx="2" fill="#FFFFFF" stroke="${muted}" stroke-width="1"/>
        <rect x="176" y="72" width="108" height="16" rx="2" fill="#FFFFFF" stroke="${muted}" stroke-width="1"/>
        <rect x="176" y="110" width="108" height="14" rx="2" fill="#FFFFFF" stroke="${muted}" stroke-width="1"/>
        <rect x="176" y="128" width="108" height="14" rx="2" fill="#FFFFFF" stroke="${muted}" stroke-width="1"/>`;
      break;
    case "pub-chart":
    default:
      body = `
        <line x1="28" y1="24" x2="28" y2="128" stroke="${dark}" stroke-width="1.4"/>
        <line x1="28" y1="128" x2="140" y2="128" stroke="${dark}" stroke-width="1.4"/>
        <polyline points="38,112 66,94 96,70 130,38" fill="none" stroke="${accent}" stroke-width="2.2"/>
        <polyline points="38,118 66,110 96,102 130,90" fill="none" stroke="${muted}" stroke-width="1.6" stroke-dasharray="4 2"/>
        <circle cx="130" cy="38" r="3.5" fill="${accent}"/>
        <line x1="168" y1="24" x2="168" y2="128" stroke="${dark}" stroke-width="1.4"/>
        <line x1="168" y1="128" x2="282" y2="128" stroke="${dark}" stroke-width="1.4"/>
        <rect x="182" y="84" width="22" height="44" fill="#CBD5E1"/>
        <rect x="212" y="64" width="22" height="64" fill="#94A3B8"/>
        <rect x="242" y="36" width="24" height="92" fill="${accent}"/>`;
      break;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 160" width="300" height="160">
  <rect width="300" height="160" rx="8" fill="#FFFFFF"/>
  ${body}
  <text x="14" y="154" font-family="Microsoft YaHei, Arial, sans-serif" font-size="9" fill="#64748B">${escapeXml(spec.scene)} / ${escapeXml(spec.style)}</text>
</svg>\n`;
}

/** 生成 4 套出版级 matplotlib Python 样板脚本 */
function buildChartTemplatePy(spec) {
  const title = "{{TITLE}}";
  if (spec.chartKind === "survey-pareto") {
    return `#!/usr/bin/env python3
"""
DashBear 定量数据图样板：${spec.title}
样板 ID：${spec.scene}/${spec.category}/${spec.style}
说明：请将真实实验/调研数据写入同目录 sources/data.json，脚本自动输出 300 DPI PNG/SVG/PDF。
"""
import json
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

plt.rcParams.update({
    "font.sans-serif": ["Microsoft YaHei", "SimHei", "DejaVu Sans"],
    "axes.unicode_minus": False,
    "font.size": 10,
    "axes.spines.top": False,
    "axes.spines.right": False,
})

DEFAULT_DATA = {
    "title": "${title}",
    "x_label": "链路速率 / 算力规模 (Gbps)",
    "y_label": "端到端有效吞吐率 (%)",
    "points": [
        {"name": "Gen-1 (2020)", "x": 100, "y": 54, "group": "Legacy"},
        {"name": "Gen-2 (2022)", "x": 200, "y": 66, "group": "Legacy"},
        {"name": "Gen-3 (2024)", "x": 400, "y": 78, "group": "Commercial"},
        {"name": "Target (Ours)", "x": 800, "y": 93, "group": "Ours"},
    ],
}

def main():
    base = Path(__file__).resolve().parent
    data_path = base / "data.json"
    data = json.loads(data_path.read_text("utf-8")) if data_path.exists() else DEFAULT_DATA
    fig, ax = plt.subplots(figsize=(6.8, 3.8), dpi=300)
    colors = {"Legacy": "#64748B", "Commercial": "#0072B2", "Ours": "#D55E00"}
    markers = {"Legacy": "o", "Commercial": "s", "Ours": "*"}

    xs, ys = [], []
    for pt in data["points"]:
        g = pt.get("group", "Legacy")
        ax.scatter(pt["x"], pt["y"], s=140 if g == "Ours" else 70, c=colors.get(g, "#334155"),
                   marker=markers.get(g, "o"), zorder=4, edgecolors="#0F172A", linewidths=0.8)
        ax.annotate(pt["name"], (pt["x"], pt["y"]), xytext=(6, 6), textcoords="offset points",
                    fontsize=9, fontweight="bold" if g == "Ours" else "normal")
        xs.append(pt["x"])
        ys.append(pt["y"])

    ax.plot(xs, ys, linestyle="--", color="#94A3B8", linewidth=1.2, zorder=2, label="演进前沿")
    ax.set_xscale("log", base=2)
    ax.set_xlabel(data["x_label"])
    ax.set_ylabel(data["y_label"])
    ax.grid(axis="y", linestyle=":", alpha=0.5)
    ax.legend(frameon=False, loc="lower right")
    fig.tight_layout()

    item_dir = base.parent
    (item_dir / "exports").mkdir(parents=True, exist_ok=True)
    fig.savefig(item_dir / "thumb.png", dpi=300)
    fig.savefig(item_dir / "exports" / "figure.svg")
    fig.savefig(item_dir / "exports" / "figure.pdf")

if __name__ == "__main__":
    main()
`;
  }
  const figsize = spec.chartKind === "ppt-highlight" ? "(8.2, 4.2)" : "(7.1, 3.1)";
  const fontSize = spec.chartKind === "ppt-highlight" ? 12 : 9.5;
  return `#!/usr/bin/env python3
"""
DashBear 定量数据图样板：${spec.title}
样板 ID：${spec.scene}/${spec.category}/${spec.style}
说明：数据与绘图分离——请将真实实验数据填入同目录 sources/data.json 后运行。
"""
import json
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

plt.rcParams.update({
    "font.sans-serif": ["Microsoft YaHei", "SimHei", "DejaVu Sans"],
    "axes.unicode_minus": False,
    "font.size": ${fontSize},
    "axes.spines.top": False,
    "axes.spines.right": False,
})

DEFAULT_DATA = {
    "title": "${title}",
    "x": [1, 2, 4, 8, 16],
    "x_label": "并发规模 (×)",
    "series": [
        {"label": "Baseline-A", "y": [1.0, 1.7, 2.6, 3.4, 3.9], "color": "#64748B", "ls": "--", "marker": "o"},
        {"label": "Baseline-B", "y": [1.0, 1.9, 3.1, 4.4, 5.2], "color": "#0072B2", "ls": "-.", "marker": "s"},
        {"label": "Ours", "y": [1.0, 2.0, 3.8, 7.2, 13.6], "color": "#D55E00", "ls": "-", "marker": "^"},
    ],
    "bars": {
        "labels": ["Baseline-A", "Baseline-B", "Ours"],
        "values": [48.2, 31.6, 12.4],
        "errors": [3.1, 2.2, 0.8],
        "y_label": "P99 尾延迟 (μs)",
    },
}

def main():
    base = Path(__file__).resolve().parent
    data_path = base / "data.json"
    data = json.loads(data_path.read_text("utf-8")) if data_path.exists() else DEFAULT_DATA

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=${figsize}, dpi=300)
    for s in data["series"]:
        ax1.plot(data["x"], s["y"], label=s["label"], color=s["color"],
                 linestyle=s["ls"], marker=s["marker"], linewidth=2.0, markersize=5.5)
    ax1.set_xlabel(data["x_label"])
    ax1.set_ylabel("相对吞吐加速比 (×)")
    ax1.set_title("(a) 扩展性对比", pad=8)
    ax1.grid(axis="y", linestyle=":", alpha=0.5)
    ax1.legend(frameon=False, loc="upper left")

    bars = data["bars"]
    idx = np.arange(len(bars["labels"]))
    bar_colors = ["#CBD5E1", "#64748B", "#0072B2"]
    rects = ax2.bar(idx, bars["values"], yerr=bars["errors"], capsize=3.5,
                    color=bar_colors[:len(idx)], edgecolor="#0F172A", linewidth=0.8, width=0.56)
    for rect, val in zip(rects, bars["values"]):
        ax2.text(rect.get_x() + rect.get_width() / 2, val + max(bars["errors"]) + 1.2,
                 f"{val:.1f}", ha="center", va="bottom", fontweight="bold")
    ax2.set_xticks(idx)
    ax2.set_xticklabels(bars["labels"])
    ax2.set_ylabel(bars["y_label"])
    ax2.set_title("(b) 尾延迟对比", pad=8)
    ax2.grid(axis="y", linestyle=":", alpha=0.5)

    fig.tight_layout()
    item_dir = base.parent
    (item_dir / "exports").mkdir(parents=True, exist_ok=True)
    fig.savefig(item_dir / "thumb.png", dpi=300)
    fig.savefig(item_dir / "exports" / "figure.svg")
    fig.savefig(item_dir / "exports" / "figure.pdf")

if __name__ == "__main__":
    main()
`;
}

/** 构造专属图中有图锚点骨架或复用并定制标准骨架，确保 100% 通过 checkXml 严格门禁 */
function buildDrawioTemplate(spec, styleMeta) {
  if (spec.style === "anchor-hybrid") {
    const theme = getTheme(styleMeta.theme);
    const cells = [
      ...buildFloatingTag("top_goal", theme, {
        parent: "1",
        x: 40,
        y: 22,
        width: 800,
        height: 36,
        label: spec.title,
      }).cells,
      ...buildDomainZone("node_1", theme, {
        parent: "1",
        x: 40,
        y: 86,
        width: 244,
        height: 224,
        label: "模块一：基础底座",
        tone: "neutral",
      }).cells,
      ...buildPhotoSlot("anchor_1", theme, {
        parent: "node_1",
        x: 18,
        y: 78,
        width: 208,
        height: 122,
        label: "微缩锚点槽 A（替换图）",
      }).cells,
      ...buildDomainZone("node_2", theme, {
        parent: "1",
        x: 318,
        y: 86,
        width: 244,
        height: 224,
        label: "模块二：核心创新",
        tone: "primary",
      }).cells,
      ...buildPhotoSlot("anchor_2", theme, {
        parent: "node_2",
        x: 18,
        y: 78,
        width: 208,
        height: 122,
        label: "微缩锚点槽 B（替换图）",
      }).cells,
      ...buildDomainZone("node_3", theme, {
        parent: "1",
        x: 596,
        y: 86,
        width: 244,
        height: 224,
        label: "模块三：验证示范",
        tone: "neutral",
      }).cells,
      ...buildPhotoSlot("anchor_3", theme, {
        parent: "node_3",
        x: 18,
        y: 78,
        width: 208,
        height: 122,
        label: "微缩锚点槽 C（替换图）",
      }).cells,
      ...buildBlockArrow("arr_12", theme, {
        parent: "1",
        x: 288,
        y: 184,
        length: 26,
        thickness: 20,
        direction: "right",
        label: "",
      }).cells,
      ...buildBlockArrow("arr_23", theme, {
        parent: "1",
        x: 566,
        y: 184,
        length: 26,
        thickness: 20,
        direction: "right",
        label: "",
      }).cells,
      ...buildDomainZone("bottom_bus", theme, {
        parent: "1",
        x: 40,
        y: 340,
        width: 800,
        height: 64,
        label: "统一接口契约与验证总线",
        tone: "secondary",
      }).cells,
      ...buildStepBadge("st_1", theme, { parent: "node_1", x: 18, y: 42, step: 1, size: 22 }).cells,
      ...buildStepBadge("st_2", theme, { parent: "node_2", x: 18, y: 42, step: 2, size: 22, accent: true }).cells,
      ...buildStepBadge("st_3", theme, { parent: "node_3", x: 18, y: 42, step: 3, size: 22 }).cells,
    ];
    return wrapMxGraphModel(cells, 880, 440);
  }

  const effectiveTheme =
    spec.baseTemplate === "sandwich-problem-content-output" && styleMeta.theme === "flow-minimal"
      ? "proposal-clean"
      : styleMeta.theme;
  const rendered = renderTemplate({
    template: spec.baseTemplate,
    theme: effectiveTheme,
    tone: spec.tones[0],
    profile: spec.profile,
    title: spec.categoryLabel,
  });
  return rendered.xml;
}

function buildPromptMd(spec, sceneMeta, styleMeta, constraints) {
  return [
    `# ${spec.title}`,
    "",
    `- **样板 ID**：\`${spec.scene}/${spec.category}/${spec.style}\``,
    `- **写作场景**：${sceneMeta.label}（目标排版栏宽约 ${constraints.targetWidthMm} mm，最小印刷字号 ≥ ${constraints.minRenderedFontPt} pt）`,
    `- **功能小类**：${spec.categoryLabel}`,
    `- **表现风格**：${styleMeta.label}（推荐主题 \`${styleMeta.theme}\`，引擎 \`${spec.engine || "drawio"}\`）`,
    "",
    "## 一、视觉气质与空间配方",
    "",
    `- **风格技法**：${styleMeta.recipe}`,
    `- **空间比例**：${spec.spatialRecipe}`,
    `- **突出与删减**：${spec.highlightTrim}`,
    "",
    "## 二、适用与反适用边界",
    "",
    "**推荐在以下情况参考本样板**：",
    ...spec.whenToUse.map((x) => `- ${x}`),
    "",
    "**以下情况请换用其他样板或自由设计**：",
    ...spec.avoidWhen.map((x) => `- ${x}`),
    "",
    "## 三、「一图一精灵」Tone 示范句（动笔前请结合真实内容原创改写）",
    "",
    ...spec.tones.map((t, i) => `${i + 1}. 「${t}」`),
    "",
    "## 四、反照抄原创宪法（重要）",
    "",
    "- **严禁照搬骨架外壳**：本样板提供的 `template` 仅是空间比例、字号与色槽基准参考，不是填空题。",
    "- **按真实内容重构拓扑**：请先提炼本文真正要证明的 1 句核心图注结论，据实增删层级、泳道、连接方向与焦点位置；若内容天然更适合其他构图，可仅吸收本样板的约束与配色气质，完全自由创作。",
    "- **守住本类硬约束**：无论如何自由重构，均须遵守 `meta.json` 中的栏宽字号红线、配色克制与学术诚信底线。",
    "",
  ].join("\n");
}

async function main() {
  await fs.rm(PATTERNS_DIR, { recursive: true, force: true });
  await fs.mkdir(PATTERNS_DIR, { recursive: true });

  let drawioChecked = 0;
  let pyCount = 0;
  const failures = [];

  for (const spec of SPECS) {
    const sceneMeta = SCENES[spec.scene];
    const styleMeta = STYLES[spec.style];
    const engine = spec.engine ?? "drawio";
    const id = `${spec.scene}/${spec.category}/${spec.style}`;
    const dir = path.join(PATTERNS_DIR, spec.scene, spec.category, spec.style);
    await fs.mkdir(dir, { recursive: true });

    const constraints = {
      targetWidthMm: sceneMeta.targetWidthMm,
      minRenderedFontPt: sceneMeta.minFontPt,
      forbidCandyColors: styleMeta.forbidCandyColors,
      ...(spec.style === "exhibition-real" || spec.style === "survey-mosaic"
        ? { requireSourceAttribution: true, requireAspectFixed: true }
        : {}),
      ...(spec.scene === "key-rd-grant" && spec.style === "solemn-blueprint"
        ? { allowedPaletteFamilies: ["proposal-solemn", "proposal-solemn-family", "proposal-clean"] }
        : {}),
    };

    const effectiveTheme =
      spec.baseTemplate === "sandwich-problem-content-output" && styleMeta.theme === "flow-minimal"
        ? "proposal-clean"
        : styleMeta.theme;
    const templateFile = engine === "matplotlib" ? "template.py" : "template.drawio";
    const meta = {
      schemaVersion: 1,
      id,
      scene: spec.scene,
      sceneLabel: sceneMeta.label,
      category: spec.category,
      categoryLabel: spec.categoryLabel,
      style: spec.style,
      styleLabel: styleMeta.label,
      title: spec.title,
      summary: spec.summary,
      engine,
      profile: spec.profile,
      track: styleMeta.track,
      diagramType: spec.diagramType,
      recommendedTheme: effectiveTheme,
      layoutArchetype: spec.layoutArchetype,
      recommendedPrimitives: spec.recommendedPrimitives,
      whenToUse: spec.whenToUse,
      avoidWhen: spec.avoidWhen,
      keywords: spec.keywords,
      defaultToneExamples: spec.tones,
      templateFile,
      previewFile: "preview.svg",
      constraints,
    };

    const promptMd = buildPromptMd(spec, sceneMeta, styleMeta, constraints);
    const previewSvg = buildPreviewSvg(spec, styleMeta);

    await fs.writeFile(path.join(dir, "meta.json"), JSON.stringify(meta, null, 2) + "\n", "utf8");
    await fs.writeFile(path.join(dir, "prompt.md"), promptMd, "utf8");
    await fs.writeFile(path.join(dir, "preview.svg"), previewSvg, "utf8");

    if (engine === "matplotlib") {
      await fs.writeFile(path.join(dir, templateFile), buildChartTemplatePy(spec), "utf8");
      pyCount++;
    } else {
      const xml = buildDrawioTemplate(spec, styleMeta);
      const check = checkXml(xml, effectiveTheme, {
        profile: spec.profile,
        track: styleMeta.track,
        targetWidthMm: sceneMeta.targetWidthMm,
      });
      if (!check.valid || check.gate === "fail") {
        failures.push({
          id,
          gate: check.gate,
          errors: check.issues.filter((i) => i.severity === "error"),
        });
      }
      await fs.writeFile(path.join(dir, templateFile), xml, "utf8");
      drawioChecked++;
    }
  }

  if (failures.length) {
    console.error("以下样板未通过 checkXml 门禁：", JSON.stringify(failures, null, 2));
    process.exit(1);
  }
  console.log(
    `成功生成并自检全部 ${SPECS.length} 个三维样板（draw.io=${drawioChecked} 全部通过 checkXml，matplotlib=${pyCount}）`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
