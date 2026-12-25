# 构型选型、13 套骨架模板与声明式 IR 编译蓝图

**核心禁令：不要从零开始心算像素坐标、手拼几百行原始 `<mxCell>`！**
LLM 擅长拓扑语义与审美构思，不擅长二维几何避障。选定 `tone`、`profile` 与 `track` 后，请按以下**路径决策树**选对脚手架，让第一版草图就能干净成型、一次过门禁。

---

## 一、先选路径：三条黄金生成通道

1. **通道 A · 标准原型起步（首选，最快最稳）**：
   - 先跑 `dashbear-diagram template list --json` 核对当前 10 套模板 ID；
   - 用 `dashbear-diagram template init --template <id> --theme <id> --tone "<本图基调>" --out draft.drawio` 一键产出 0 重叠、真嵌套、自带软装原语的合规骨架；
   - 再结合 `dashbear-diagram primitive emit` 与 `dashbear-diagram patch` 替换节点文案与局部微调。
2. **通道 B · 复杂多分支/多容器拓扑（首选自动布局，零穿模）**：
   - 将语义蓝图写为 **30–50 行 `DiagramIR v1` JSON**（存入 `diagrams/items/<key>/sources/spec.ir.json`，便于复现与微调）；
   - 运行 `dashbear-diagram compile --ir sources/spec.ir.json --out draft.drawio`，由内置 `elkjs` / 专用布局引擎自动计算嵌套容器、端口锚点与 90° 正交无交叉布线，输出 100% 可编辑 `.drawio` XML。
3. **通道 C · 高定制微结构组合**：
   - 以通道 A 或 B 产出的骨架为底座，再用 `dashbear-diagram primitive emit` 拼入 `microGrid` / `ringBuffer` / `bitmapGrid` / `lockBadge` 等精细元件，最后用 `dashbear-diagram patch` 精修局部细节。

---

## 二、10 大图类 Profile → 13 套 `template init` 骨架选型表

*(实际调用前建议跑一次 `dashbear-diagram template list --json` 核对当前注册模板 ID)*

| `--profile` | 论证目标（读者要回答的问题） | 推荐骨架模板（`--template`） | 推荐默认 `--theme` | 内置核心结构基因 |
| --- | --- | --- | --- | --- |
| **`flowchart`** | 输入经过哪些判断与回环到达输出？ | `algorithm-flowchart` | `flow-minimal` | 单主轴 LR/TB 骨架 + 菱形分支 + 粗主路 + 虚线异常回环 |
| **`architecture`** | 系统有哪些层次、软硬边界与双轨交互？ | `layered-system-stack` | `paper-arch` / `journal-soft` | 3 层真嵌套 `domainZone` + 清晰模块矩阵 + 数据/控制双轨箭头 |
| **`microarch`** | 芯片/硬件数据通路、总线与片上阵列长什么样？ | `hardware-bus-microarch` / `data-plane-pipeline` | `paper-arch` / `topconf-mono-accent` | 芯片实线域 + 中央宽 `systemBus` + `microGrid`/`slotQueue`/`bitmapGrid`/`muxTrapezoid` |
| **`mechanism`** | 核心协议/机制为什么有效？本文增量在哪？ | `protocol-feedback-loop` | `topconf-mono-accent` / `paper-arch` | 左右对称端域 + `ringBuffer`/`bitmapGrid` + `stepBadge` ①–⑨ + 双线型前向/反馈闭环 |
| **`timeline`** | 多硬件资源如何并行重叠、或阶段如何演进？ | `concurrent-timeline-gantt` | `paper-arch` / `journal-soft` | 顶部周期标尺 + 三条真嵌套并发泳道 + 错峰执行条 + `lockBadge` 原子同步栅栏 |
| **`roadmap`** | 科学问题如何推导到课题分解与技术路线？ | `problem-driven-roadmap` / `task-decomposition-graph` / `sandwich-problem-content-output` | `proposal-solemn` / `proposal-clean` | 左侧 `driverBand` 或左上 `floatingTag` + 白底锐角黑框 + 粗空心箭；或顶暖金难点→中深蓝互馈→底淡绿产出三明治 |
| **`comparison`** | 相对基线改了哪一小块、带来多大定量收益？ | `baseline-vs-delta` | `topconf-mono-accent` / `flow-minimal` | 左右严格镜像双区 + 全灰基线衬托单一珊瑚红创新差量模块与演进箭头 |
| **`model`** | 张量/特征如何经算子变换、维度如何演化？ | `neural-tensor-model` | `flow-minimal` / `journal-soft` | 张量符号维度短标 + 注意力 `microGrid` 矩阵 + 残差加号算子 + 清晰主路径 |
| **`exhibition-board`** | 国家重大工程如何立体展示“逻辑→硬件→实景”展厅总图？ | `exhibition-four-tier` | `proposal-solemn` | `vertical-spine-banner` + `semantic-feature-rail` + 四层逻辑/硬件/实拍槽/3D 概念示意混排 |
| **`survey-mosaic`** | 如何用真实论文原图与官图拼盘扎实地呈现国内外现状或研究基础？ | `survey-6grid-mosaic` | `proposal-solemn` | 细黑框 `2×3` 多宫格（`image-embed-frame` + `photo-slot`）+ 底部瓶颈收束栏 |

> **多方案平行构图原则**：复杂核心图（如全文总架构图）不要用“换套颜色”冒充新方案，而应基于不同论证视角（例如 `layered-system-stack` vs `data-plane-pipeline`）各出一版，用 `dashbear-diagram variant add` 并列对照择优。

---

## 三、`DiagramIR v1` 紧凑完整示例（照猫画虎一次过门禁）

将以下 40 行级 JSON 存为 `diagrams/items/<key>/sources/spec.ir.json`，再执行 `dashbear-diagram compile --ir sources/spec.ir.json --out draft.drawio --json`（可用 `dashbear-diagram schema compile --json` 核对最新字段）：

```json
{
  "schemaVersion": 1,
  "title": "800G RNIC 软硬协同流控微架构",
  "captionClaim": "以片上宽总线与单周期 8-Bank SRAM 替代主机往返，将流控闭环压至 500ns 内。",
  "tone": "90% 素白黑线配功能域双色，中央灰宽总线挂接 8-Bank 阵列，唯以珊瑚红标硬件即时 NACK 回环。",
  "profile": "microarch",
  "track": "paper-arch",
  "theme": "paper-arch",
  "layout": "bus-microarch",
  "zones": [
    { "id": "z_ctrl", "label": "控制与主机面", "role": "layer", "style": "dashed" },
    { "id": "z_hw", "label": "800G RNIC 硬件阵列", "role": "chip", "style": "solid" }
  ],
  "bus": { "id": "bus_main", "label": "片上互连总线 (512 GiB/s)" },
  "nodes": [
    { "id": "n_ring", "zoneId": "z_ctrl", "label": "Streaming Ring", "kind": "ringBuffer", "role": "neutral" },
    { "id": "n_tx", "zoneId": "z_ctrl", "label": "64路熵喷洒", "role": "primary" },
    { "id": "n_sram", "zoneId": "z_hw", "label": "8-Bank SRAM", "kind": "microGrid", "role": "secondary", "micro": { "rows": 2, "cols": 4, "footerLabel": "8-Bank SRAM" } },
    { "id": "n_fifo", "zoneId": "z_hw", "label": "重传队列", "kind": "slotQueue", "role": "neutral", "micro": { "slots": 5, "occupied": 3 } },
    { "id": "n_nack", "zoneId": "z_hw", "label": "即时 NACK", "role": "accent" }
  ],
  "flows": [
    { "id": "e1", "from": "n_ring", "to": "n_tx", "label": "Burst", "level": "main", "style": "solid" },
    { "id": "e2", "from": "n_nack", "to": "n_tx", "label": "快重传反馈", "level": "feedback", "style": "dashed" }
  ]
}
```

**为什么优先走 `compile --ir`？**
- 编译器自动把 `zones` 转成真嵌套 `container=1`、把 `kind` 自动展开成对应软装原语、把 `flows` 用正交端口算法布线；
- 你的 `tone` 与 `captionClaim` 随源码沉淀在 `sources/spec.ir.json`，后续迭代改字或增删模块只需改 2 行 JSON 重编，再做局部 `patch`，绝不散架。
