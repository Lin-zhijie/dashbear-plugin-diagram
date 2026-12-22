# 可继续编辑的源图

供生成 draw.io 文件的 Agent 使用。目标是交给作者后仍可单独移动模块与连接线，布局见 entryId layout-and-density。

用 UTF-8 保存 mxfile → diagram → mxGraphModel → root，或直接保存单页 mxGraphModel。每页从 id=0 根与 id=1、parent=0 图层起步。节点与边使用不同的稳定 ID。

```xml
<mxGraphModel><root>
<mxCell id="0"/><mxCell id="1" parent="0"/>
<mxCell id="a" parent="1" vertex="1" value="输入" style="fillColor=#FFFFFF;fontColor=#111827;strokeColor=#334155;"><mxGeometry x="0" y="0" width="96" height="48" as="geometry"/></mxCell>
</root></mxGraphModel>
```

边用 edge="1"、source 与 target 引用已有节点，子元素 mxGeometry 设 relative="1" 和 as="geometry"。属性中的 & 与尖括号必须转义，避免外链和不可编辑的整图位图。不要使用 DTD 或压缩文本。导回编辑器移动节点，连线跟随且标签未被遮挡才算通过目视复核。
