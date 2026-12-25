# 八大科研图类（Profile）× 三大赛道差异化约束矩阵

流程图、芯片微架构、协议机理图、甘特时序图与神经网络图的视觉灵魂截然不同——**绝不能用一套“一刀切”的字数、配色或密度尺子去裁切所有图**。每次构图与体检都必须显式声明 `--profile <8类之一>` 与 `--track <3赛道之一>`，让软装选型与 `dashbear-diagram check` 门禁按该图类的规律精准生效。

---

## 一、8 大图类 Profile 差异化硬约束总表

| `--profile` | 典型科研题材 | 对标典范 | 叶节点字数建议 / 门禁硬上限 | 嵌套上限 | 配色与焦点特规 | 必用/首选软装原语 | 首轮防撞墙核心提醒 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **`flowchart`** | 算法步骤、决策流程、软件工作流 | 顶会算法流程 | **≤10 字**（硬上限 16） | **≤2 层** | 素白为主 + 单主色主路径 + 警示色异常分支 | `blockArrow`、菱形判断、虚线反馈边 | 严格**单主轴（LR 或 TB）无回折**；动词短语写节点、条件写边旁；严禁深嵌套套娃。 |
| **`architecture`** | 系统全栈、软件框架、软硬分层协同 | Taurus / Mooncake | ≤14 字（硬上限 20） | **≤3 层** | 浅灰/素白域底 + ≤3 语义色；跨层镜像色呼应 | `domainZone`（真嵌套）、`driverBand`、`ringBuffer` | 必须用 `container=1` 真嵌套；层间专留**数据/控制双轨通道**；左右竖向层签对齐。 |
| **`microarch`** | 芯片 SoC、FPGA 流水、NIC/交换机数据通路 | Occamy / FlowTurbo / SRNIC / Tonic | ≤10 字（硬上限 16）+ 带宽/位宽短值 | **≤3 层**（支持递归放大） | **允许功能域四色跨层守恒**（计算/存储/互连/控制） | `systemBus`、`microGrid`、`muxTrapezoid`、`slotQueue`、`bitmapGrid` | 绝不用文字形容阵列/总线/MUX；带宽与位宽（`512 GiB/s`、`32B`）紧贴物理链路；复杂芯片用多尺度放大而非硬塞单框。 |
| **`mechanism`** | 协议交互、拥塞控制、算法创新机理 | OBM / REPS / Dorado / CEIO | ≤12 字（硬上限 18）+ 具体实例值 | ≤3 层 | **90% 去色基线 + 唯一高对比强调色只标本文创新差量** | `stepBadge`（①–⑨）、`ringBuffer`、`bitmapGrid`、`lockBadge` | 善用具体示例值（`EV: 55`、`#hits: 63`）取代抽象符号；实线前向 + 虚线反馈；1 秒能指认“哪一块是本文新增”。 |
| **`timeline`** | 多 SM 异步流水、协议时序生命线、项目甘特图 | FlashAttention-4 / 进度甘特 | ≤14 字（硬上限 20） | ≤3 层 | 同色系深浅分阶段 + 唯一红/金里程碑标 | `ratioBar`、时间轴标尺、竖虚线里程碑、泳道 | **门禁豁免普通卡片墙误判**，重点检**时间轴严格对齐**与泳道清晰；严禁 15–20 种彩虹进度条，时间刻度必须等距或按比例。 |
| **`roadmap`** | 申报书技术路线、课题分解、组织治理 | `ref-1` / `ref-2` | **≤12 字**（硬上限 18） | ≤3 层 | 90% 纯白锐角黑框 + 淡黄浮签 + 2–3 色粗空心箭头 | `driverBand`、`floatingTag`、`blockArrow`、`domainZone` | 严禁把 KPI 考核表、法规文号、攻关细则塞进课题盒！框内只留编号/短名/单位，其余归正文与表格。 |
| **`comparison`** | 基线 vs 本文、代际演进、双范式对照 | NSDI / SIGCOMM 对比图 | ≤12 字（硬上限 18） | ≤3 层 | 基线全素灰/白；仅本文**差异区段**上唯一高亮色 | `domainZone`（双区镜像）、`blockArrow`、`ratioBar` | 严格**上下或左右镜像对称**，同位元素坐标对齐、共享输入/输出，仅在变化处标定量差值锚点（如 `7.2×`、`-83%`）。 |
| **`model`** | 神经网络、Transformer、张量流与数学概念 | NeurIPS / ICLR 方法图 | **≤8 字**（硬上限 14） | ≤3 层 | 低饱和莫兰迪浅底 + 算子高对比符号 | `microGrid`（张量/矩阵块）、`muxTrapezoid`（漏斗/融合）、`ratioBar` | 用矩阵/张量叠层、`⊕/⊗` 算子与维度短标 `[B,H,N,d]` 说话；严禁把数学推导写成盒内散文。 |
| **`exhibition-board`** | 国家重大工程四层实景/硬件混排展板 | `most-ref-07/11` | ≤14 字（硬上限 22） | ≤3 层 | `proposal-solemn` 深蓝主轴 + 最多 4 类语义槽 | `vertical-spine-banner`、`semantic-feature-rail`、`image-embed-frame`、`photo-slot` | 宏观意义与关系优先；3D 底图标“概念示意”，自有实拍留 `photo-slot`，严禁碎参数堆砌。 |
| **`survey-mosaic`** | 国内外现状原图多宫格拼盘、研究基础证据墙 | `most-ref-01/02/12` | ≤16 字（硬上限 24） | ≤3 层 | 极简细黑框 + 纯白/冷灰底签（零糖果色） | `image-embed-frame`、`photo-slot` | 宫格内原图必须高清裁剪核心局部并注明来源；外框标签守 `160 mm ≥ 8.0 pt`。 |

---

## 二、Profile × Track 组合避坑指南

同一个 `profile` 落到不同 `track` 时，**结构规律听 `profile`，表面样式与字号/边框听 `track`**：

1. **`roadmap` × `proposal-clean`（申报书黄金搭档）**：
   - 纯白底 + `rounded=0` 锐角黑框 + `floatingTag`（淡黄底红字 4 字定位签）+ `blockArrow`（空心白填、蓝/紫/橙粗边箭头）；
   - 目标栏宽按 A4 通栏 **`--target-width-mm 160`** 校验，缩印等效字号 ≥ 7 pt。
2. **`microarch` × `paper-arch`（顶会芯片/系统黄金搭档）**：
   - 若画全芯片/多级层次（对标 `Occamy`），可选功能域四色跨层守恒（如暖橙计算、钴蓝存储、翠绿互连、梅紫控制/接口），配浅灰底槽与宽 `systemBus`；
   - 若画局部单模块（对标 `SRNIC`），切 `topconf-mono-accent` 纯黑白线框 + 单一亮蓝控制流，极简硬核。
3. **`mechanism` × `paper-arch` / `journal-mechanism`**：
   - 切记**一图一差量**：把既有基线全部压成白底黑框/浅灰，只用唯一珊瑚红或深蓝粗框标注本文新增/可编程模块（对标 `OBM` / `Tonic`），再用 `stepBadge` `①–⑨` 串起闭环。
4. **`timeline` × 任意赛道**：
   - 协议时序图优先用“极简纵轴标签 + 浅灰水平生命线 + 竖虚线时间标尺 + 斜向短标报文箭头”，不要给每条泳道套厚重圆角大卡片；
   - 项目甘特图全图最多 2 阶进度条色（如深蓝研制 + 浅蓝测试），严禁一泳道一色、一条目再换一色。
5. **`flowchart` / `model` × 单栏 89mm 论文**：
   - 优先单列纵向（TB）或紧凑三段横向（LR），单图总字数压在 **≤ 80–120 字**，确保 89mm 单栏缩印后不出现 4pt 蚂蚁字。

---

## 三、体检门禁命令对齐

运行硬门禁时，务必同时传入本图的 `--profile`、`--track` 与目标印刷宽度 `--target-width-mm`（单栏 `89` / A4 通栏 `160` / 顶会双栏 `183`）：

```bash
dashbear-diagram check --file draft.drawio --profile microarch --track paper-arch --target-width-mm 183 --strict --json
```

> 若不确定参数选项，先运行 `dashbear-diagram schema check --json` 核对当前版本字段。
