import React from "react";
import { Workflow, ChevronDown } from "lucide-react";
import { thumbnail, type Row, type Palette, type CheckGate } from "./bridge";
export type Group = { name: string; keys: string[]; diagramType?: string };
export type RunAction = (
  fn: () => Promise<unknown>,
  message?: string,
) => Promise<void>;
export const paletteName: Record<string, string> = {
  "paper-arch": "顶会系统架构",
  "proposal-clean": "申报书朴素",
  "topconf-mono-accent": "极简黑白单强调",
  "flow-minimal": "极简算法流程",
  "journal-soft": "顶刊柔和学术",
  "okabe-ito-academic": "Okabe–Ito",
  "paul-tol-bright": "Paul Tol",
  "ieee-nature-contrast": "IEEE / Nature",
};
export function paletteTitle(p?: Palette, fallbackId = "") {
  const id = p?.id ?? fallbackId;
  return paletteName[id] ?? p?.name ?? id;
}
export const gateMeta: Record<
  CheckGate,
  { label: string; tone: "pass" | "warn" | "fail" }
> = {
  pass: { label: "通过", tone: "pass" },
  warn: { label: "需改进", tone: "warn" },
  fail: { label: "拦截", tone: "fail" },
};
export function resolveGate(r: Row): CheckGate {
  if (r.check.error || r.check.valid === false) return "fail";
  return r.check.gate ?? "pass";
}
export const density = (r: Row) => {
  const v = r.check.pages?.[0]?.whitespaceRatio;
  return v == null ? "—" : Math.round(v * 100) + "%";
};
export function Swatch({ palette }: { palette?: Palette }) {
  return (
    <span className="swatch">
      {Object.values(palette?.colors ?? {})
        .slice(0, 4)
        .map((c) => (
          <i key={c} style={{ background: c }} />
        ))}
    </span>
  );
}
export function previewFile(row: Row) {
  if (row.previewFile === "preview.png") return "preview.png";
  return row.missing.includes("thumb.png") || row.stale.includes("thumb.png")
    ? null
    : "thumb.png";
}
export function Preview({ row }: { row: Row }) {
  const file = previewFile(row);
  return (
    <div className="preview">
      {!file ? (
        <div className="placeholder">
          <Workflow size={34} />
          {row.stale.includes("thumb.png")
            ? "源图已修改，保存后自动更新预览"
            : "保存图示后自动生成预览"}
        </div>
      ) : (
        <img
          alt={row.title + " 缩略图"}
          src={thumbnail(
            row.key,
            file,
            row.actualSha256 + "-" + (row.previewVersion ?? ""),
          )}
        />
      )}
    </div>
  );
}

// 原生选择器覆盖可见的色点和名称，保留键盘操作和读屏标签。
export function PalettePicker({
  value,
  palettes,
  change,
  label,
  disabled,
}: {
  value: string;
  palettes: Palette[];
  change: (id: string) => void;
  label: string;
  disabled?: boolean;
}) {
  const active = palettes.find((p) => p.id === value);
  return (
    <span className="picker" title={label}>
      <Swatch palette={active} />
      <span>{paletteTitle(active, value)}</span>
      <ChevronDown />
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(e) => change(e.target.value)}
      >
        {palettes.map((p) => (
          <option key={p.id} value={p.id}>
            {paletteTitle(p)}
          </option>
        ))}
      </select>
    </span>
  );
}

// 新审美标杆示例：纯白底、真嵌套域、极浅 tint 衬底、微结构阵列与清晰粗主干箭头。
export function example(palette: Palette) {
  const c = palette.colors;
  const t = palette.tokens;
  const surface = t?.surface ?? "#FFFFFF";
  const surfaceAlt = t?.surfaceAlt ?? "#F8FAFC";
  const border = t?.border ?? c.border ?? "#334155";
  const borderMuted = t?.borderMuted ?? "#94A3B8";
  const text = t?.text ?? c.text ?? "#0F172A";
  const primary = t?.primary ?? c.primary ?? "#1D4ED8";
  const primaryTint = t?.primaryTint ?? "#EFF6FF";
  const secondary = t?.secondary ?? c.secondary ?? "#0F766E";
  const secondaryTint = t?.secondaryTint ?? "#F0FDFA";
  const accent = t?.accent ?? c.accent ?? "#D97706";
  const accentTint = t?.accentTint ?? "#FFFBEB";
  const busFill = t?.busFill ?? "#CBD5E1";
  const busStroke = t?.busStroke ?? border;
  const font = "Microsoft YaHei, PingFang SC, Arial, sans-serif";

  const cells = [
    // 左域：数据输入与特征微阵列
    `<mxCell id="z-in" value="特征提取域" style="container=1;collapsible=0;recursiveResize=0;dashbearKind=domainZone;rounded=1;arcSize=6;dashed=1;dashPattern=6 4;whiteSpace=wrap;verticalAlign=top;align=left;spacingTop=6;spacingLeft=10;fillColor=${surfaceAlt};strokeColor=${borderMuted};strokeWidth=1.2;fontColor=${text};fontFamily=${font};fontSize=12;fontStyle=1;" vertex="1" parent="1"><mxGeometry x="24" y="24" width="212" height="248" as="geometry"/></mxCell>`,
    `<mxCell id="n-in" value="多模态输入" style="rounded=1;arcSize=6;whiteSpace=wrap;fillColor=${surface};strokeColor=${border};strokeWidth=1.4;fontColor=${text};fontFamily=${font};fontSize=12;fontStyle=1;" vertex="1" parent="z-in"><mxGeometry x="24" y="44" width="164" height="48" as="geometry"/></mxCell>`,
    `<mxCell id="mg-enc" value="" style="container=1;collapsible=0;recursiveResize=0;dashbearKind=microGrid;rounded=1;arcSize=6;fillColor=${surface};strokeColor=${border};strokeWidth=1.2;" vertex="1" parent="z-in"><mxGeometry x="34" y="120" width="144" height="104" as="geometry"/></mxCell>`,
    `<mxCell id="mg-c0" value="" style="dashbearKind=microCell;rounded=0;fillColor=${primaryTint};strokeColor=${primary};strokeWidth=0.9;" vertex="1" parent="mg-enc"><mxGeometry x="14" y="12" width="26" height="22" as="geometry"/></mxCell>`,
    `<mxCell id="mg-c1" value="" style="dashbearKind=microCell;rounded=0;fillColor=${primaryTint};strokeColor=${primary};strokeWidth=0.9;" vertex="1" parent="mg-enc"><mxGeometry x="44" y="12" width="26" height="22" as="geometry"/></mxCell>`,
    `<mxCell id="mg-c2" value="" style="dashbearKind=microCell;rounded=0;fillColor=${accentTint};strokeColor=${accent};strokeWidth=1.3;" vertex="1" parent="mg-enc"><mxGeometry x="74" y="12" width="26" height="22" as="geometry"/></mxCell>`,
    `<mxCell id="mg-c3" value="" style="dashbearKind=microCell;rounded=0;fillColor=${primaryTint};strokeColor=${primary};strokeWidth=0.9;" vertex="1" parent="mg-enc"><mxGeometry x="104" y="12" width="26" height="22" as="geometry"/></mxCell>`,
    `<mxCell id="mg-c4" value="" style="dashbearKind=microCell;rounded=0;fillColor=${primaryTint};strokeColor=${primary};strokeWidth=0.9;" vertex="1" parent="mg-enc"><mxGeometry x="14" y="38" width="26" height="22" as="geometry"/></mxCell>`,
    `<mxCell id="mg-c5" value="" style="dashbearKind=microCell;rounded=0;fillColor=${accentTint};strokeColor=${accent};strokeWidth=1.3;" vertex="1" parent="mg-enc"><mxGeometry x="44" y="38" width="26" height="22" as="geometry"/></mxCell>`,
    `<mxCell id="mg-c6" value="" style="dashbearKind=microCell;rounded=0;fillColor=${primaryTint};strokeColor=${primary};strokeWidth=0.9;" vertex="1" parent="mg-enc"><mxGeometry x="74" y="38" width="26" height="22" as="geometry"/></mxCell>`,
    `<mxCell id="mg-c7" value="" style="dashbearKind=microCell;rounded=0;fillColor=${primaryTint};strokeColor=${primary};strokeWidth=0.9;" vertex="1" parent="mg-enc"><mxGeometry x="104" y="38" width="26" height="22" as="geometry"/></mxCell>`,
    `<mxCell id="mg-ft" value="张量编码阵列" style="dashbearKind=microFooter;rounded=0;fillColor=${primaryTint};strokeColor=${primary};strokeWidth=1;fontColor=${text};fontFamily=${font};fontSize=11;fontStyle=1;" vertex="1" parent="mg-enc"><mxGeometry x="10" y="70" width="124" height="24" as="geometry"/></mxCell>`,

    // 中域：跨尺度融合核 + 互连总线
    `<mxCell id="z-mid" value="跨尺度协同融合域" style="container=1;collapsible=0;recursiveResize=0;dashbearKind=domainZone;rounded=1;arcSize=6;dashed=0;whiteSpace=wrap;verticalAlign=top;align=left;spacingTop=6;spacingLeft=10;fillColor=${surfaceAlt};strokeColor=${border};strokeWidth=1.4;fontColor=${text};fontFamily=${font};fontSize=12;fontStyle=1;" vertex="1" parent="1"><mxGeometry x="292" y="24" width="248" height="248" as="geometry"/></mxCell>`,
    `<mxCell id="n-loc" value="局部细粒度分支" style="rounded=1;arcSize=6;whiteSpace=wrap;fillColor=${primaryTint};strokeColor=${primary};strokeWidth=1.4;fontColor=${text};fontFamily=${font};fontSize=12;fontStyle=1;" vertex="1" parent="z-mid"><mxGeometry x="28" y="44" width="192" height="46" as="geometry"/></mxCell>`,
    `<mxCell id="bus-f" value="特征交换总线" style="shape=doubleArrow;dashbearKind=systemBus;arrowWidth=0.58;arrowSize=0.08;whiteSpace=wrap;fillColor=${busFill};strokeColor=${busStroke};strokeWidth=1.4;fontColor=${text};fontFamily=${font};fontSize=11;fontStyle=1;" vertex="1" parent="z-mid"><mxGeometry x="28" y="114" width="192" height="28" as="geometry"/></mxCell>`,
    `<mxCell id="n-glb" value="全局稀疏门控" style="rounded=1;arcSize=6;whiteSpace=wrap;fillColor=${accentTint};strokeColor=${accent};strokeWidth=1.5;fontColor=${text};fontFamily=${font};fontSize=12;fontStyle=1;" vertex="1" parent="z-mid"><mxGeometry x="28" y="168" width="192" height="48" as="geometry"/></mxCell>`,

    // 右域：决策与输出
    `<mxCell id="z-out" value="推理输出域" style="container=1;collapsible=0;recursiveResize=0;dashbearKind=domainZone;rounded=1;arcSize=6;dashed=1;dashPattern=6 4;whiteSpace=wrap;verticalAlign=top;align=left;spacingTop=6;spacingLeft=10;fillColor=${surfaceAlt};strokeColor=${borderMuted};strokeWidth=1.2;fontColor=${text};fontFamily=${font};fontSize=12;fontStyle=1;" vertex="1" parent="1"><mxGeometry x="596" y="24" width="160" height="248" as="geometry"/></mxCell>`,
    `<mxCell id="n-head" value="联合解码头" style="rounded=1;arcSize=6;whiteSpace=wrap;fillColor=${secondaryTint};strokeColor=${secondary};strokeWidth=1.4;fontColor=${text};fontFamily=${font};fontSize=12;fontStyle=1;" vertex="1" parent="z-out"><mxGeometry x="20" y="64" width="120" height="48" as="geometry"/></mxCell>`,
    `<mxCell id="n-out" value="结构化预测" style="rounded=1;arcSize=6;whiteSpace=wrap;fillColor=${surface};strokeColor=${border};strokeWidth=1.4;fontColor=${text};fontFamily=${font};fontSize=12;fontStyle=1;" vertex="1" parent="z-out"><mxGeometry x="20" y="156" width="120" height="48" as="geometry"/></mxCell>`,

    // 清晰主视觉动线（粗主干箭头 + 虚线控制流）
    `<mxCell id="e-1" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;endArrow=classic;endFill=1;strokeColor=${primary};strokeWidth=2.4;" edge="1" parent="1" source="n-in" target="mg-enc"><mxGeometry relative="1" as="geometry"/></mxCell>`,
    `<mxCell id="e-2" value="" style="shape=flexArrow;dashbearKind=blockArrow;width=12;endSize=6;endWidth=14;endArrow=block;fillColor=${primaryTint};strokeColor=${primary};strokeWidth=1.6;" edge="1" parent="1" source="z-in" target="z-mid"><mxGeometry relative="1" as="geometry"/></mxCell>`,
    `<mxCell id="e-3" value="" style="shape=flexArrow;dashbearKind=blockArrow;width=12;endSize=6;endWidth=14;endArrow=block;fillColor=${secondaryTint};strokeColor=${secondary};strokeWidth=1.6;" edge="1" parent="1" source="z-mid" target="z-out"><mxGeometry relative="1" as="geometry"/></mxCell>`,
    `<mxCell id="e-4" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;endArrow=classic;endFill=1;strokeColor=${secondary};strokeWidth=2.2;" edge="1" parent="1" source="n-head" target="n-out"><mxGeometry relative="1" as="geometry"/></mxCell>`,
    `<mxCell id="e-fb" value="门控反馈" style="edgeStyle=orthogonalEdgeStyle;rounded=0;dashed=1;dashPattern=5 3;endArrow=classic;endFill=1;strokeColor=${accent};strokeWidth=1.4;fontColor=${text};fontFamily=${font};fontSize=11;labelBackgroundColor=#FFFFFF;" edge="1" parent="1" source="n-glb" target="n-loc"><mxGeometry relative="1" as="geometry"><Array as="points"><mxPoint x="516" y="192"/><mxPoint x="516" y="68"/></Array></mxGeometry></mxCell>`,
  ];

  return [
    `<mxfile host="dashbear-diagram" compressed="false">`,
    `  <diagram id="page-1" name="Page-1">`,
    `    <mxGraphModel dx="1000" dy="500" grid="1" gridSize="8" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="780" pageHeight="300" background="#FFFFFF" math="0" shadow="0">`,
    `      <root>`,
    `        <mxCell id="0"/>`,
    `        <mxCell id="1" parent="0"/>`,
    ...cells.map((line) => "        " + line),
    `      </root>`,
    `    </mxGraphModel>`,
    `  </diagram>`,
    `</mxfile>`,
  ].join("\n");
}
