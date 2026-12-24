import React from "react";
import { Workflow, ChevronDown } from "lucide-react";
import { thumbnail, type Row, type Palette } from "./bridge";
export type Group = { name: string; keys: string[]; diagramType?: string };
export type RunAction = (
  fn: () => Promise<unknown>,
  message?: string,
) => Promise<void>;
export const paletteName: Record<string, string> = {
  "okabe-ito-academic": "Okabe–Ito",
  "paul-tol-bright": "Paul Tol",
  "ieee-nature-contrast": "IEEE / Nature",
};
export const density = (r: Row) => {
  const v = r.check.pages?.[0]?.density;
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
  return (
    <span className="picker" title={label}>
      <Swatch palette={palettes.find((p) => p.id === value)} />
      <span>{paletteName[value]}</span>
      <ChevronDown />
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(e) => change(e.target.value)}
      >
        {palettes.map((p) => (
          <option key={p.id} value={p.id}>
            {paletteName[p.id]}
          </option>
        ))}
      </select>
    </span>
  );
}

// 示例只引用受控色位，连接由源图节点驱动，作者可在编辑器中移动和重排。
export function example({ colors: c }: Palette) {
  const nodes = [
    ["输入", 40, 126, c.surface, c.text],
    ["特征编码", 230, 50, c.primary, "#FFFFFF"],
    ["上下文编码", 230, 202, c.primary, "#FFFFFF"],
    ["特征融合", 435, 126, c.surface, c.text],
    ["预测", 630, 126, c.primary, "#FFFFFF"],
  ];
  return (
    '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>' +
    nodes
      .map(
        ([title, x, y, fill, font], i) =>
          `<mxCell parent="1" vertex="1" id="n${i}" value="${title}" style="rounded=1;arcSize=14;strokeWidth=2;strokeColor=${c.border};fillColor=${fill};fontSize=18;fontStyle=1;fontColor=${font};"><mxGeometry x="${x}" y="${y}" width="130" height="72" as="geometry"/></mxCell>`,
      )
      .join("") +
    [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 3],
      [3, 4],
    ]
      .map(
        ([from, to], i) =>
          `<mxCell id="e${i}" parent="1" edge="1" source="n${from}" target="n${to}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeWidth=2;strokeColor=${c.border};endArrow=block;"><mxGeometry relative="1" as="geometry"/></mxCell>`,
      )
      .join("") +
    "</root></mxGraphModel>"
  );
}
