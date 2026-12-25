# 规范未压缩 draw.io XML、真嵌套容器与局部增量 `patch`

本绘图台始终交付**100% 可编辑、未压缩 UTF-8 draw.io XML**，确保研究者导回画布后，拖动任何域框或模块时连线自动跟随、文字与微结构均可独立微调。

> **黄金前置提醒**：绝大多数时候**不需要手写完整 XML**！优先走 `dashbear-diagram template init`、`dashbear-diagram compile --ir sources/spec.ir.json` 与 `dashbear-diagram primitive emit` 生成标准骨架与原语；仅在精细拼装或修复门禁报错时使用本卡规范，且**小改优先走 `dashbear-diagram patch` 按 `cellId` 局部精修**，绝不整图重写导致已排好的布局退化！

---

## 一、最小合规骨架与真嵌套容器（`container=1`）示范

必须以 UTF-8 明文保存 `mxfile → diagram → mxGraphModel → root`（或单页 `mxGraphModel`），每页固定从 `id="0"` 根与 `id="1" parent="0"` 图层起步。**所有域容器必须真嵌套（子元素 `parent="<zoneId>"` 且坐标相对于容器左上角）**：

```xml
<mxfile host="dashbear" modified="2026-12-25T00:00:00Z" version="24.0.0">
  <diagram id="page-1" name="Page-1">
    <mxGraphModel dx="980" dy="560" grid="1" gridSize="8" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="980" pageHeight="560">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <!-- 真嵌套域容器：container=1，绝不平铺为普通矩形 -->
        <mxCell id="z_nic" value="800G RNIC Die" style="rounded=0;whiteSpace=wrap;html=1;container=1;collapsible=0;recursiveResize=0;verticalAlign=top;align=left;spacingLeft=10;spacingTop=6;fillColor=#F8FAFC;strokeColor=#334155;strokeWidth=1.5;fontFamily=Microsoft YaHei,Arial,sans-serif;fontSize=13;fontStyle=1;fontColor=#111827;" vertex="1" parent="1">
          <mxGeometry x="40" y="40" width="520" height="240" as="geometry"/>
        </mxCell>
        <!-- 子模块：parent="z_nic"，使用相对坐标 -->
        <mxCell id="n_tx" value="64路熵喷洒" style="rounded=1;arcSize=6;whiteSpace=wrap;html=1;fillColor=#EFF6FF;strokeColor=#1D4ED8;strokeWidth=1.25;fontFamily=Microsoft YaHei,Arial,sans-serif;fontSize=12;fontColor=#111827;" vertex="1" parent="z_nic">
          <mxGeometry x="32" y="64" width="144" height="56" as="geometry"/>
        </mxCell>
        <mxCell id="n_nack" value="硬件即时 NACK" style="rounded=1;arcSize=6;whiteSpace=wrap;html=1;fillColor=#FEF2F2;strokeColor=#DC2626;strokeWidth=1.75;fontFamily=Microsoft YaHei,Arial,sans-serif;fontSize=12;fontStyle=1;fontColor=#991B1B;" vertex="1" parent="z_nic">
          <mxGeometry x="320" y="64" width="160" height="56" as="geometry"/>
        </mxCell>
        <!-- 正交主数据边：edge="1" + source/target + relative="1" -->
        <mxCell id="e_main" value="Burst 流" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;endFill=1;strokeColor=#1D4ED8;strokeWidth=2;fontFamily=Microsoft YaHei,Arial,sans-serif;fontSize=11;fontColor=#1D4ED8;" edge="1" parent="z_nic" source="n_tx" target="n_nack">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
```

---

## 二、高危 XML 陷阱与防错清单

1. **真嵌套 vs 伪平铺**：
   - 背景域框设 `container=1;collapsible=0;recursiveResize=0;`，内部模块设 `parent="<zoneId>"`；
   - 若将域框与内部节点全挂 `parent="1"`，`check` 会报 `flat-container`，且作者在编辑器拖动域框时内部全散架。
2. **合法连线与合法自由线**：
   - 模块间连线必须设 `edge="1"`、合法的 `source`/`target` ID、以及 `<mxGeometry relative="1" as="geometry"/>`；
   - 图例样本线、时间标尺、点划线分隔线若不绑节点，必须同时写齐 `<mxPoint x="..." y="..." as="sourcePoint"/>` 与 `<mxPoint x="..." y="..." as="targetPoint"/>`，否则会被判 `dangling-edge`。
3. **禁用内联 HTML 段落墙与极小字号**：
   - 严禁在 `value` 中塞入 `<div style="font-size:8px">• ...<br/>• ...</div>` 绕过字号与对比度检查（新版 `check` 会穿透解析内联 HTML 色值与字号，直接拦截 `< 9px` 与 `prose-wall`）；
   - 如需两行短标，仅用简洁主名 + `<br/>` + 短参数（如 `8-Bank SRAM<br/>32B×100K QP`），统一由 `style` 控制 `fontSize` 与 `fontColor`。
4. **扁平矢量与安全底线**：
   - 严禁 `shadow=1`、`glass=1`、`gradientColor=...` 等 PPT 装饰特效；
   - 属性中的 `&`、`<`、`>`、`"` 必须正确 XML 转义；严禁 DTD、Base64 压缩内容、外链图片或不可编辑的整图位图；单页单元数 ≤ 5000，文件 ≤ 8 MiB。

---

## 三、微调优先用局部增量 `patch`（防整图重写退化）

完成首版草图后，当 `check` 或目视审查只指出局部 2–5 个问题（如某框字多、某边色浅、某节点略挤）时，**不要重新生成整个 XML**，而是按 `cellId` 局部打补丁：

```bash
# 查看 patch 完整参数契约
dashbear-diagram schema patch --json

# 针对已收录图示按 cellId 局部更新文本、样式或几何坐标并另存候选变体（带乐观锁保护）
dashbear-diagram patch --key <key> --ops patch.json --base-sha256 <actualSha256> --variant v2 --json
```

局部 `patch` 改完后可立即通过返回结果中的 `check` 或重跑 `dashbear-diagram check --key <key> --profile <p> --track <t> --target-width-mm <mm> --strict --json` 验收，并在「对照变体」核验采用。
