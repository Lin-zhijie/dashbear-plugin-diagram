import { z } from "zod";
import { parseXml } from "./diagram-check.js";
import { escapeXml } from "./primitives.js";

export const patchOpSchema = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("setValue"),
    cellId: z.string().trim().min(1),
    value: z.string(),
  }),
  z.strictObject({
    op: z.literal("setStyle"),
    cellId: z.string().trim().min(1),
    style: z.string().optional(),
    patch: z.record(z.string(), z.string().nullable()).optional(),
  }),
  z.strictObject({
    op: z.literal("setGeometry"),
    cellId: z.string().trim().min(1),
    x: z.number().optional(),
    y: z.number().optional(),
    width: z.number().positive().optional(),
    height: z.number().positive().optional(),
  }),
  z.strictObject({
    op: z.literal("setAttr"),
    cellId: z.string().trim().min(1),
    attr: z.enum(["parent", "source", "target", "visible", "collapsed"]),
    value: z.string().nullable(),
  }),
  z.strictObject({
    op: z.literal("addCell"),
    xml: z.string().trim().min(1),
  }),
  z.strictObject({
    op: z.literal("removeCell"),
    cellId: z.string().trim().min(1),
  }),
]);

export const patchOpsSchema = z.array(patchOpSchema).min(1);
export type PatchOp = z.infer<typeof patchOpSchema>;

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findCellSpan(xml: string, cellId: string): {
  start: number;
  end: number;
  openTagEnd: number;
  selfClosing: boolean;
} {
  const re = new RegExp(
    `<mxCell\\b[^>]*\\bid="${escapeRegex(cellId)}"[^>]*>`,
    "g",
  );
  const m = re.exec(xml);
  if (!m) throw Error(`未找到目标单元 cellId=${cellId}`);
  const start = m.index;
  const openTag = m[0];
  const openTagEnd = start + openTag.length;
  if (openTag.endsWith("/>")) {
    return { start, end: openTagEnd, openTagEnd, selfClosing: true };
  }
  const closeIdx = xml.indexOf("</mxCell>", openTagEnd);
  if (closeIdx === -1) throw Error(`单元 ${cellId} 缺少闭合 </mxCell>`);
  return {
    start,
    end: closeIdx + "</mxCell>".length,
    openTagEnd,
    selfClosing: false,
  };
}

function setTagAttr(tag: string, attr: string, value: string | null): string {
  const re = new RegExp(`\\s+${escapeRegex(attr)}="[^"]*"`);
  if (value === null) {
    return tag.replace(re, "");
  }
  const encoded = `${attr}="${escapeXml(value)}"`;
  if (re.test(tag)) {
    return tag.replace(re, " " + encoded);
  }
  if (tag.endsWith("/>")) {
    return tag.slice(0, -2) + " " + encoded + "/>";
  }
  return tag.slice(0, -1) + " " + encoded + ">";
}

function getTagAttr(tag: string, attr: string): string {
  const re = new RegExp(`\\b${escapeRegex(attr)}="([^"]*)"`);
  const m = re.exec(tag);
  return m ? m[1] : "";
}

function mergeStyleString(
  current: string,
  patch: Record<string, string | null>,
): string {
  const entries: Array<[string, string | null]> = [];
  const indexByKey = new Map<string, number>();
  for (const seg of current.split(";")) {
    if (!seg) continue;
    const eq = seg.indexOf("=");
    const k = eq === -1 ? seg : seg.slice(0, eq);
    const v = eq === -1 ? null : seg.slice(eq + 1);
    indexByKey.set(k, entries.length);
    entries.push([k, v]);
  }
  for (const [k, v] of Object.entries(patch)) {
    const idx = indexByKey.get(k);
    if (v === null) {
      if (idx !== undefined) entries[idx] = ["", null];
    } else if (idx !== undefined) {
      entries[idx] = [k, v];
    } else {
      indexByKey.set(k, entries.length);
      entries.push([k, v]);
    }
  }
  return entries
    .filter(([k]) => k.length > 0)
    .map(([k, v]) => (v === null ? k : `${k}=${v}`))
    .join(";");
}

/** 对未压缩 draw.io XML 执行按 cellId 的增量局部修图，并在返回前通过 parseXml 校验完整性。 */
export function applyXmlPatch(xml: string, rawOps: unknown): {
  xml: string;
  applied: number;
  touchedCellIds: string[];
} {
  const ops = patchOpsSchema.parse(rawOps);
  parseXml(xml);
  let out = xml;
  const touched = new Set<string>();

  for (const op of ops) {
    if (op.op === "addCell") {
      const rootClose = out.lastIndexOf("</root>");
      if (rootClose === -1) throw Error("XML 缺少 </root> 容器");
      out = out.slice(0, rootClose) + "\n        " + op.xml + "\n      " + out.slice(rootClose);
      const idMatch = op.xml.match(/\bid="([^"]+)"/);
      if (idMatch) touched.add(idMatch[1]);
      continue;
    }

    if (op.op === "removeCell") {
      if (op.cellId === "0" || op.cellId === "1")
        throw Error("禁止删除根单元 0 或 1");
      const span = findCellSpan(out, op.cellId);
      out = out.slice(0, span.start) + out.slice(span.end);
      touched.add(op.cellId);
      continue;
    }

    const span = findCellSpan(out, op.cellId);
    const openTag = out.slice(span.start, span.openTagEnd);
    const inner = out.slice(span.openTagEnd, span.end);

    if (op.op === "setValue") {
      const nextTag = setTagAttr(openTag, "value", op.value);
      out = out.slice(0, span.start) + nextTag + inner + out.slice(span.end);
      touched.add(op.cellId);
    } else if (op.op === "setStyle") {
      const curStyle = getTagAttr(openTag, "style");
      const nextStyle =
        op.style !== undefined
          ? op.patch
            ? mergeStyleString(op.style, op.patch)
            : op.style
          : op.patch
            ? mergeStyleString(curStyle, op.patch)
            : curStyle;
      const nextTag = setTagAttr(openTag, "style", nextStyle);
      out = out.slice(0, span.start) + nextTag + inner + out.slice(span.end);
      touched.add(op.cellId);
    } else if (op.op === "setAttr") {
      const nextTag = setTagAttr(openTag, op.attr, op.value);
      out = out.slice(0, span.start) + nextTag + inner + out.slice(span.end);
      touched.add(op.cellId);
    } else if (op.op === "setGeometry") {
      if (span.selfClosing) {
        const gAttrs = [
          op.x !== undefined ? `x="${Math.round(op.x)}"` : "",
          op.y !== undefined ? `y="${Math.round(op.y)}"` : "",
          op.width !== undefined ? `width="${Math.round(op.width)}"` : "",
          op.height !== undefined ? `height="${Math.round(op.height)}"` : "",
          `as="geometry"`,
        ]
          .filter(Boolean)
          .join(" ");
        const reopened = openTag.slice(0, -2) + `><mxGeometry ${gAttrs}/></mxCell>`;
        out = out.slice(0, span.start) + reopened + out.slice(span.end);
      } else {
        const gRe = /<mxGeometry\b[^>]*>/;
        const gm = gRe.exec(inner);
        if (!gm) throw Error(`单元 ${op.cellId} 缺少 <mxGeometry>`);
        let gTag = gm[0];
        if (op.x !== undefined) gTag = setTagAttr(gTag, "x", String(Math.round(op.x)));
        if (op.y !== undefined) gTag = setTagAttr(gTag, "y", String(Math.round(op.y)));
        if (op.width !== undefined)
          gTag = setTagAttr(gTag, "width", String(Math.round(op.width)));
        if (op.height !== undefined)
          gTag = setTagAttr(gTag, "height", String(Math.round(op.height)));
        const nextInner =
          inner.slice(0, gm.index) + gTag + inner.slice(gm.index + gm[0].length);
        out = out.slice(0, span.start) + openTag + nextInner + out.slice(span.end);
      }
      touched.add(op.cellId);
    }
  }

  // 最终完整性校验
  parseXml(out);
  return { xml: out, applied: ops.length, touchedCellIds: [...touched] };
}
