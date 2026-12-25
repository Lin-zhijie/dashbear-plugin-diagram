# Theme v2 双层语义色槽、9 套色板选型与灰度无损铁律

科研配图的最高级感来自**“80%–90% 素白/极浅灰打底 + 10%–20% 克制语义聚焦”**。彻底抛弃旧版“4 个高饱和糖果色块铺满全图”的陋习——颜色不是用来填满卡片的，而是用来**编码角色、划分层级、钉死唯一创新焦点**的。

---

## 一、Theme v2 双层语义色槽（Dual-Layer Palette）

每一套 Theme v2 主题都把颜色严格拆成三层职责，绝不混用：

1. **L0 中性基底层（Ground & Borders）**：`canvas`（纯白 `#FFFFFF`）、`surface`（纯白 `#FFFFFF`）、`surfaceAlt`（域容器极浅灰 `#F8FAFC`）、`border`（深灰/炭黑 `#111827` / `#334155`）、`borderMuted`（虚线域框 `#94A3B8`）、`busFill`（总线灰 `#CBD5E1`）。
2. **L1 极浅衬底色槽（Tint，明度 > 90%）**：`primaryTint` / `secondaryTint` / `accentTint` / `warningTint`——用于需要温和区分模块的浅底，**直接配深黑字（对比度 ≥ 7:1）**，告别刺眼深底白字块。
3. **L2 语义描边与焦点色槽（Stroke & Focus）**：`primary` / `secondary` / `accent` / `warning` / `tagFill`+`tagText`——用于**粗空心箭头描边、核心控制信号线、唯一创新点高亮边框、编号徽章与浮签**，仅占画面 10%–20% 墨水面积。

> **合规白名单保障**：Theme v2 全部内含 `#FFFFFF` 与对应 `Tint` 合法色槽，遵循当前主题选色即可避免 `off-palette` 噪音；实时色值请跑 `dashbear-diagram palette list --json` 与 `dashbear-diagram palette show --palette <id> --json`。

---

## 二、9 套内置色板选型表（6 套 Theme v2 + 3 套兼容经典）

| Theme / Palette ID | 归属赛道 | 视觉气质与对标范例 | 核心色槽示意（`surface` / `primary` / `secondary` / `accent` / `tag`） | 首选场景 |
| --- | --- | --- | --- | --- |
| **`proposal-clean`** | `proposal-clean` | 申报书朴素结构风（去糖果严肃化） | `#FFFFFF` 锐角炭黑框 / `#1D4ED8` / `#334155` / `#1E3A5F`（空心粗边箭）/ 冷灰蓝 `#E2E8F0` 配炭黑 `#0F172A` | 基金与重点研发申报书、技术路线、课题分解、组织治理 |
| **`proposal-solemn`** | `proposal-clean` | 重点研发严肃工程（推荐旗舰） | 纯白底 + 炭黑/深藏青锐角硬框（`rounded=0`）+ 极浅冷灰 `#F8FAFC`/`#F1F5F9` + 金属总线 `#CBD5E1` + 公务深蓝 `#1E3A5F`/`#1D4ED8` + 深绛红 `#B91C1C` 描边 | 国家重点研发计划、重大专项与工程实施类申报书 |
| **`paper-arch`** | `paper-arch` | 顶会芯片与系统架构（`Occamy` / `FlowTurbo`） | `#FFFFFF` + `#F8FAFC` 域底 / 钴蓝 `#1D4ED8`(`#EFF6FF`) / 青绿 `#0F766E`(`#F0FDFA`) / 暖橙 `#D97706`(`#FFFBEB`) / 总线 `#CBD5E1` | SIGCOMM / NSDI / ISCA / ISSCC 系统栈、芯片与 FPGA 流水线 |
| **`topconf-mono-accent`** | `paper-arch` | 极简黑白 + 唯一焦点色（`SRNIC` / `OBM`） | 90% 纯白 `#FFFFFF` + 深墨 `#1E293B` 线框 / 电光蓝 `#2563EB` 或唯一珊瑚红 `#E11D48` 差量高亮 | 创新差量凸显、精简硬件调度器、协议核心机制 |
| **`flow-minimal`** | `journal-mechanism` | 极简算法与流程（`Dorado`） | 纯白底 + 灰绿/炭灰主骨架 / 主路 `#0F4C81`(`#EEF4FA`) / 反馈回环 `#C2410C`(`#FFF7ED`) | 算法流程图、并发锁机制、基线对比、状态机 |
| **`journal-soft`** | `journal-mechanism` | 顶刊莫兰迪柔雅（`FlashAttention-4` / `Taurus`） | 柔灰浅槽 / 冰雾蓝 `#3B6E8C`(`#F0F5F8`) / 鼠尾草绿 `#4A8B71`(`#F1F7F4`) / 浅杏 `#C48A3A`(`#FBF6EE`) / 陶土红 `#B5534C` | Nature / Science / NeurIPS 协同流水线、模型张量流、软硬分层 |
| `okabe-ito-academic` | `paper-arch`（兼容） | 色盲友好经典四色（已补 Tint） | `#0072B2` / `#009E73` / `#E69F00` / `#D55E00` + `#FFFFFF` | 已有课题兼容、强色盲无障碍场景 |
| `paul-tol-bright` | `paper-arch`（兼容） | 学术高亮四色（已补 Tint） | `#4477AA` / `#228833` / `#AA3377` / `#CCBB44` + `#FFFFFF` | 已有课题兼容、多类别区分 |
| `ieee-nature-contrast` | `paper-arch`（兼容） | 顶刊高对比经典（已修 `#FFFFFF` 白名单） | `#004488` / `#006D77` / `#EEAA33` / `#BB3311` + `#F8FAFC`/`#FFFFFF` | 已有课题兼容、强印刷对比场景 |

设置当前课题新图默认主题：`dashbear-diagram palette set --palette paper-arch`。

---

## 三、国家级重大工程/重点研发严肃配色铁律

针对国家重点研发计划、重大专项与工程技术申报书（`--track proposal-clean`），必须严格执行严肃公务工程审美：

- **严禁互联网糖果风与软萌元素**：禁止出现嫩绿、粉红底、奶油黄、荧光黄（如 `#FEF08A`）、亮紫（如 `#7C3AED`）、亮橙（如 `#D97706`）以及大圆角气泡卡片。
- **主干配色收束**：纯白画布 + 炭黑/深藏青锐角硬框（`rounded=0`）+ 极浅冷灰底槽（`#F8FAFC` / `#F1F5F9` / `#E2E8F0`）与金属冷灰总线（`#CBD5E1`）+ 唯一权威公务深蓝（`#1E3A5F` / `#1D4ED8`）。
- **深红极度克制**：深绛红（`#B91C1C`）**仅用于关键边框、红线或风险警示描边，严禁铺设粉红底色**；浮签统一用冷灰蓝 `#E2E8F0` 配炭黑粗字 `#0F172A`。
- **档案级 `sandwich` 三明治语义槽例外（对标 `most-ref-03`）**：`proposal-clean` / `proposal-solemn` 允许在“难点 → 研究内容互馈 → 成果产出”三层关系图中使用沉稳三色语义槽——**暖金难点 `#FEF3C7`/`#B45309`**、**公务深蓝研究内容 `#EFF6FF`/`#1D4ED8`**、**淡绿成果产出 `#ECFDF5`/`#166534`**（恰为 3 色，白底黑框子卡高对比可读）。

---

## 四、色彩纪律四铁律（过门禁 + 过灰度）

1. **有彩语义填充 ≤ 3 色（唯一特例：`microarch` 功能域四色守恒）**：
   - 常规图（`flowchart` / `architecture` / `mechanism` / `roadmap` / `comparison` / `model`）：除纯白 `#FFFFFF`、极浅灰域底与高亮浮签外，有彩实义填充 **≤ 3 色**（`mechanism` / `comparison` 强烈推荐仅 **1 色** 钉死本文创新差量！）；
   - **`microarch` 多尺度芯片特例**（对标 `Occamy`）：允许最多 **4 个功能域色**（如暖橙=计算、钴蓝=存储、翠绿=互连、梅紫=控制/接口），但必须**跨所有缩放层级严格守恒**——色彩本身就是图例。
2. **双编码原则（色彩之外必有形状/线型/文字）**：
   - 论文审稿人常打印黑白稿，且约 8% 男性读者有红绿色觉差异；
   - 严禁仅靠红/绿区分关键语义，必须叠加**实线 vs 虚线、粗边 vs 细边、编号 `①–⑨` 或短标签**。
3. **文字与箭头色彩共振（对标 `CEIO`）**：
   - 反馈环上的关键动词短语（如 `update` / `increase` / `reduce` / `NACK 回传`）可与对应箭头共用同一强调色，让读者的视线瞬间抓住全图动词骨架。
4. **WCAG 对比度与灰度无损验收**：
   - 正文与底色对比度参考 **≥ 4.5:1**（优先浅 `Tint` 配深字，少用深底白字）；
   - 严禁彩虹渐变、3D 高光与 `shadow=1`；
   - 交付前必须执行 `dashbear-diagram render <key> --formats png,svg,pdf --grayscale --target-width-mm <mm>`，亲眼核验灰度图是否层次分明、不糊成一团。
