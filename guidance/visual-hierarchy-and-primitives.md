# 视觉动线、微结构符号化与 13 种软装原语主动使用菜单

科研图之所以惊艳，核心在于**用几何与符号论证（Visual Argumentation）**——把原本要写 40 字解释的结构，压缩成一眼即懂的硬件/算法微结构原语。本绘图台已内置 **13 种标准可编辑软装原语**，**严禁置之不用、退回手拼清一色圆角矩形！**

---

## 一、三层视觉层级与三级箭头动线

### 1. 三层视觉层级（L0 / L1 / L2）
- **L0 · 背景与域边界层（Ground & Zones）**：纯白画布打底；物理域/逻辑层（如 *Host* / *RNIC* / *Software* / *Hardware*）用 `domainZone` 细线框（0.75–1 pt 实线或虚线）+ 极浅中性底色或透明底 + 角落标签界定，绝不抢戏。
- **L1 · 骨架与微结构层（Skeleton & Microstructures）**：常规模块用素白底或极浅 `tint` + 深灰/炭黑细边（1–1.5 pt）；能用总线、阵列、槽位、环缓、位图、梯形表达的，一律调用对应原语。
- **L2 · 唯一视觉焦点层（Focal Innovation & Signal）**：仅占画面 **10%–20%** 墨水面积，用来钉死“本文新增/可编程模块”或“核心闭环信号路径”。

### 2. 三级箭头视觉层级（绝不把所有线画成同款 1.5px 细线）
1. **主干流（Main Flow）**：`blockArrow` 粗空心彩边块箭头或 `2–2.5 pt` 粗实线，一眼锁定主数据面或主因果轴；
2. **次级/控制流（Control / Config）**：`1.25–1.5 pt` 中虚线（`dashed=1`），清晰区隔控制面下发与数据面高速流；
3. **反馈/异常/遥测环（Feedback / Recirculate）**：`1 pt` 细点划线或柔和外环弧线（对标 `Dorado` 顶部回环与 `Taurus` 遥测环），并可让动词关键词与对应箭头同色共振（对标 `CEIO` 的 `update/increase/reduce`）。

---

## 二、13 种标准软装原语主动使用菜单

动笔前先用 `dashbear-diagram primitive list --json` 查看当前可用原语与完整参数；凡命中下方“何时必用”场景，**直接调用 `dashbear-diagram primitive emit` 生成标准可编辑 XML 片段，或写入 `spec.ir.json` 由编译器自动装配**，禁止手写替代性纯矩形文字块：

| # | 原语名（`--name`） | 视觉基因与对标范例 | 何时必用（替代哪种文字墙） | 典型适用 Profile |
| --- | --- | --- | --- | --- |
| 1 | **`systemBus`** | 灰底深边宽双向总线 + 垂直接口支路（`ref-3` / `Occamy`） | 片上互连、PCIe/AXI/Crossbar 总线、共享交换背板（替代“模块相连”文字） | `microarch`, `architecture` |
| 2 | **`microGrid`** | `rows×cols` 规整小方格阵 + 底部短签（`ref-3` / `Occamy`） | SRAM 多 Bank、PE 脉动阵列、张量/矩阵分块、异构计算单元（替代“多 Bank/矩阵”文字） | `microarch`, `model` |
| 3 | **`blockArrow`** | 粗空心白填彩边或浅填语义大箭头（`ref-1` / `ref-2`） | 问题→方案主驱、课题耦合、阶段跃迁、核心数据主干（替代细如发丝的 1px 折线） | `roadmap`, `flowchart`, `comparison`, `architecture` |
| 4 | **`slotQueue`** | 紧凑横向/纵向分格队列条，含占用/空闲色阶（`SRNIC` / `Tonic`） | FIFO、Send/Recv Queue、流水槽位、调度队列（替代“队列缓冲”空盒） | `microarch`, `mechanism` |
| 5 | **`ringBuffer`** | 带刻度扇区与 `Head`/`Tail` 指针的环形缓冲（`REPS` / `CEIO` / `Taurus`） | 环形回收队列、NIC-CPU 跨界 Ring、流式队列对比（替代文字描述环缓） | `mechanism`, `architecture`, `microarch` |
| 6 | **`bitmapGrid`** | 位域切分格栅或 2D Cell 共享缓存网格（`OBM` / `OpenRDMA`） | 32B 紧凑位域、OOO Bitmap、共享包缓存 Cell 映射（替代字段说明列表） | `microarch`, `mechanism` |
| 7 | **`muxTrapezoid`** | 标准等腰梯形多路选择/汇聚/漏斗符（`FlowTurbo` / `Tonic`） | 硬件 MUX、Merge 仲裁、RCU 切换、神经网络编解码漏斗（替代普通矩形） | `microarch`, `model`, `mechanism` |
| 8 | **`driverBand`** | 左侧竖排浅底锐角驱动带（`ref-1`） | 科学问题驱动、输入约束列、分层架构左侧竖向层签（替代顶栏大 Banner） | `roadmap`, `architecture` |
| 9 | **`floatingTag`** | 紧贴主框左上沿的高亮无边/细边小浮签（`ref-2`） | 课题角色定位签（4 字内）、模块分类角标、版本锚点（替代深色重标题栏） | `roadmap`, `architecture`, `comparison` |
| 10 | **`domainZone`** | `container=1` 真嵌套容器框（虚线/实线，子元素相对坐标） | Host/RNIC 物理域、软件/硬件分层、芯片 Die 边界、镜像对比区（**彻底替代伪平铺底框**） | 全 8 类（嵌套 ≤3 层） |
| 11 | **`stepBadge`** | 高对比实心/粗边编号圆徽章 `①–⑨`（`REPS` / `Tonic` / `Occamy`） | 静态图演绎多步协议事件流、多尺度放大编号、关键步骤顺序引导 | `mechanism`, `microarch`, `flowchart` |
| 12 | **`ratioBar`** | 无缝拼接的比例分段条 + 刻度短签（`FlashAttention-4`） | 延迟周期标尺、SRAM 容量切片、甘特阶段条、吞吐占比拆解 | `timeline`, `microarch`, `comparison` |
| 13 | **`lockBadge`** | 极简锁/钥匙并发标记与区间括弧（`Dorado`） | 加锁/解锁粒度区间、原子操作边界、安全沙箱与访问控制语义 | `mechanism`, `architecture`, `flowchart` |

---

## 三、3 个高频 `primitive emit` 速查示例

运行前可用 `dashbear-diagram schema primitive emit --json` 核对全部可选参数，以下为最常用的 3 类一键生成示例：

```bash
# 1. 生成 8-Bank 交叉编址 SRAM 硬件微阵列（替代文字描述）
dashbear-diagram primitive emit --name microGrid --theme paper-arch --label "8-Bank SRAM (10 MB)" --params '{"rows":2,"cols":4}' --json

# 2. 生成片上宽双向互连总线（用于芯片微架构中央主干）
dashbear-diagram primitive emit --name systemBus --theme paper-arch --label "On-Chip Crossbar (512 GiB/s)" --params '{"width":520}' --json

# 3. 生成申报书/路线图专用的粗空心语义大箭头
dashbear-diagram primitive emit --name blockArrow --theme proposal-clean --label "硬件注入" --params '{"direction":"right"}' --json
```

> **零浪费自查**：如果一张 `microarch` 或 `mechanism` 图里连 1 个硬件/机制原语（`systemBus`/`microGrid`/`slotQueue`/`ringBuffer`/`bitmapGrid`/`muxTrapezoid`/`stepBadge`/`lockBadge`）都没用上，或者一张 `roadmap` 图连 `blockArrow`/`floatingTag`/`driverBand` 都没用上，**立刻停下反思**——大概率又退化成纯矩形文字卡片了。
