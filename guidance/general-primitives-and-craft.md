# 通用图形工艺、软装原语与双引擎规范

## 一、双引擎分工

1. **概念/架构/机理/展板类（`engine: "drawio"`）**：始终输出**未压缩 UTF-8 可编辑 `.drawio` XML（标准 `<mxGraphModel>` 结构）**，便于研究者随时在「绘图」中拖拽精修。
2. **定量实验数据图（`engine: "matplotlib"`）**：曲线、柱状图、CDF、误差棒、帕累托散点等数值图应使用 Python `matplotlib` 脚本（`sources/chart.py` + `sources/data.json`），300 DPI 输出 `thumb.png` 与 `exports/figure.svg|pdf`，同样纳入 `diagrams/items/<key>/` 统一管理，供「中文写作」追溯引用来源。

## 二、draw.io 工程硬红线

1. **真嵌套容器（`container=1`）**：父子模块必须通过 `parent="<容器ID>"` 建立真实嵌套（≤ 3 层），严禁用独立浮动矩形硬叠伪装分组。
2. **HTML 换行必须配 `html=1`**：只要节点 `value` 中出现 `<br/>`、`<b>`、`<i>`、`<font>` 等标签，其 `style` **必须显式包含 `html=1`**；否则 draw.io 会把字面 `<br/>` 原样印在成品图上（门禁直接报错拦截）。
3. **内嵌高清位图必须无分号 data-URI**：draw.io `style` 用 `;` 分隔键值，嵌入 PNG 必须写成 **`image=data:image/png,<base64>`**（严禁 `;base64,`），且必须配 `aspect=fixed` 防拉伸，单图体积 < 1.8 MB。
4. **零悬空断线**：每条边必须有明确 `source`/`target` 或显式坐标点，优先正交折线（`edgeStyle=orthogonalEdgeStyle`）减少交叉。

## 三、善用软装原语与局部补丁

- 先查 `dashbear-diagram primitive list --json` / `primitive emit`：用 `systemBus`、`microGrid`、`muxTrapezoid`、`ringBuffer`、`blockArrow`、`stepBadge`、`photoSlot`、`verticalSpineBanner`、`semanticFeatureRail` 等专业原语替代千篇一律的圆角框。
- 复杂拓扑可用 `compile --ir` 借助 ELK 自动布局避免手工算坐标碰撞。
- 已有图的局部微调优先走 `dashbear-diagram patch --key <k> --ops <ops.json> --base-sha256 <sha>`，避免整份重写引入新错位。
