import { SaxesParser } from "saxes";
import { getPalette, palettes } from "./palettes.js";

export const MAX_XML = 8 * 1024 * 1024;
type Attr = Record<string, string>;
type Cell = { a: Attr; g?: Attr };
type Box = {
  id: string;
  parent: string;
  x: number;
  y: number;
  right: number;
  bottom: number;
};

// 仅接收未压缩的 draw.io 文件或单页模型，拒绝 DTD。保留对象包装器上的 id 与 label。
export function parseXml(xml: string) {
  if (Buffer.byteLength(xml) > MAX_XML)
    throw Error("XML 超过 8 MiB，请拆分页面或移除内嵌位图");
  const pages: Cell[][] = [],
    stack: string[] = [],
    wrap: Attr[] = [];
  let cell: Cell | undefined,
    page: Cell[] | undefined,
    count = 0,
    models = 0;
  const parser = new SaxesParser();
  parser.on("doctype", () => {
    throw Error("禁止 XML DTD");
  });
  parser.on("opentag", ({ name, attributes: a }) => {
    const parent = stack.at(-1);
    if (stack.length > 100) throw Error("XML 层级过深");
    if (!parent && !["mxfile", "mxGraphModel"].includes(name))
      throw Error("需要 mxfile 或 mxGraphModel");
    if (
      (parent === "mxfile" && name !== "diagram") ||
      (parent === "diagram" && name !== "mxGraphModel")
    )
      throw Error("需要未压缩 diagram / mxGraphModel");
    if (name === "diagram") {
      count++;
      models = 0;
      if (parent !== "mxfile") throw Error("diagram 层级错误");
    }
    if (name === "mxGraphModel") {
      if (parent && parent !== "diagram") throw Error("模型层级错误");
      if (++models !== 1) throw Error("每页只能包含一个 mxGraphModel");
      page = [];
      pages.push(page);
    }
    if (name === "mxCell" && page) {
      if (parent !== "root" && stack.at(-2) !== "root")
        throw Error("单元必须位于 root 或其对象内");
      const owner = parent === "root" ? {} : wrap.at(-1);
      cell = {
        a: {
          ...a,
          id: owner?.id ?? a.id,
          value: owner?.label ?? a.value ?? "",
        },
      };
      if (!cell.a.id) throw Error("mxCell 缺少 id");
      if (page.length >= 5000) throw Error("单页超过 5000 个单元，请拆页");
      page.push(cell);
    }
    if (name === "mxGeometry" && cell) cell.g = a;
    stack.push(name);
    wrap.push(a);
  });
  parser.on("text", (s) => {
    if (stack.at(-1) === "diagram" && s.trim())
      throw Error("需要未压缩 XML，请关闭 draw.io 压缩");
  });
  parser.on("closetag", ({ name }) => {
    if (name === "diagram" && models !== 1)
      throw Error("每页需要一个未压缩 mxGraphModel");
    if (name === "mxCell") cell = undefined;
    if (name === "mxGraphModel") {
      if (
        !page?.length ||
        !page.some((c) => c.a.id === "0") ||
        new Set(page.map((c) => c.a.id)).size !== page.length
      )
        throw Error("模型缺少根单元或存在重复 ID");
      page = undefined;
    }
    stack.pop();
    wrap.pop();
  });
  parser.write(xml).close();
  if (!pages.length || (count && count !== pages.length))
    throw Error("每页需要一个未压缩 mxGraphModel");
  return pages;
}

// x 扫描线对每条竖带合并 y 区间，重叠只计一次。
function geometry(boxes: Box[]) {
  if (!boxes.length)
    return { density: null, area: 0, canvas: 0, densityFlag: "unknown" };
  const xs = [...new Set(boxes.flatMap((b) => [b.x, b.right]))].sort(
    (a, b) => a - b,
  );
  const sorted = boxes.slice().sort((a, b) => a.y - b.y);
  const canvas =
    (xs.at(-1)! - xs[0]) *
    (Math.max(...boxes.map((b) => b.bottom)) - sorted[0].y);
  let area = 0;
  for (let i = 1; i < xs.length; i++) {
    let last = -Infinity;
    for (const b of sorted)
      if (b.x < xs[i] && b.right >= xs[i] && b.bottom > last) {
        area += (xs[i] - xs[i - 1]) * (b.bottom - Math.max(last, b.y));
        last = b.bottom;
      }
  }
  const density = area / canvas;
  return {
    area,
    canvas,
    density,
    densityFlag:
      density < 0.55 ? "sparse" : density > 0.9 ? "dense" : "target-range",
  };
}
// WCAG 相对亮度，透明色和命名色不猜测背景。
export function contrast(a: string, b: string) {
  function lum(hex: string) {
    return [1, 3, 5].reduce((sum, i, k) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return (
        sum +
        [0.2126, 0.7152, 0.0722][k] *
          (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
      );
    }, 0);
  }
  const x = lum(a),
    y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function inspect(page: Cell[], colors: Record<string, string>) {
  const byId = new Map(page.map((c) => [c.a.id, c]));
  const boxes: Box[] = [],
    dangling: string[] = [],
    longText: string[] = [],
    missingGeometry: string[] = [];
  const fills = new Set<string>(),
    used = new Set<string>(),
    allowed = new Set(Object.values(colors));
  const overlaps: string[][] = [],
    textStats: {
      id: string;
      words: number;
      han: number;
      contrast: number | null;
    }[] = [];
  let overlapCount = 0;
  // 按父链折算组内坐标；容器与子图不互判重叠，隐藏、折叠的后代不统计。
  function position(c: Cell) {
    let x = 0,
      y = 0,
      current: Cell | undefined = c;
    const seen = new Set<string>();
    while (current) {
      const { a, g } = current;
      if (seen.has(a.id) || seen.size > 100)
        throw Error("父链循环或过深 " + a.id);
      seen.add(a.id);
      if (a.visible === "0" || (current !== c && a.collapsed === "1"))
        return null;
      const parent: Cell | undefined = byId.get(a.parent);
      x +=
        Number(g?.x ?? 0) *
        (g?.relative === "1" ? Number(parent?.g?.width ?? 1) : 1);
      y +=
        Number(g?.y ?? 0) *
        (g?.relative === "1" ? Number(parent?.g?.height ?? 1) : 1);
      current = parent;
    }
    return { x, y };
  }
  for (const c of page) {
    const { a, g } = c,
      p = position(c);
    if (!p) continue;
    if (
      a.edge === "1" &&
      [a.source, a.target].some((id) => !id || !byId.has(id))
    )
      dangling.push(a.id);
    if (a.vertex !== "1" && a.edge !== "1") continue;
    const style = Object.fromEntries(
      (a.style ?? "").split(";").map((s) => s.split("=")),
    );
    const hex = (key: string) => {
      const v = style[key]?.toUpperCase();
      if (/^#[0-9A-F]{6}$/.test(v)) {
        used.add(v);
        return v;
      }
    };
    const fill = hex("fillColor"),
      font = hex("fontColor");
    hex("strokeColor");
    if (
      fill &&
      fill !== colors.surface &&
      fill !== "#FFFFFF" &&
      a.vertex === "1"
    )
      fills.add(fill);
    const label = a.value.replace(/<[^>]*>|&nbsp;/g, " ").trim();
    if (label) {
      const han = label.match(/\p{Script=Han}/gu)?.length ?? 0,
        words = label.match(/[a-z]+(?:[-'][a-z]+)*/gi)?.length ?? 0;
      if (han > 25 || words > 18) longText.push(a.id);
      textStats.push({
        id: a.id,
        words,
        han,
        contrast: fill && font ? contrast(fill, font) : null,
      });
    }
    if (a.vertex !== "1") continue;
    const right = p.x + Number(g?.width),
      bottom = p.y + Number(g?.height);
    if (
      ![p.x, p.y, right, bottom].every(Number.isFinite) ||
      right <= p.x ||
      bottom <= p.y
    ) {
      missingGeometry.push(a.id);
      continue;
    }
    for (const other of boxes)
      if (
        a.parent === other.parent &&
        p.x < other.right &&
        right > other.x &&
        p.y < other.bottom &&
        bottom > other.y
      ) {
        overlapCount++;
        if (overlaps.length < 100) overlaps.push([other.id, a.id]);
      }
    boxes.push({ ...p, right, bottom, id: a.id, parent: a.parent });
  }
  return {
    ...geometry(boxes),
    nodes: boxes.length,
    missingGeometry,
    overlapCount,
    overlaps,
    dangling,
    fillCount: fills.size,
    tooManyFills: fills.size > 4,
    colors: [...used],
    offPalette: [...used].filter((c) => !allowed.has(c)),
    textStats,
    longText,
    lowContrast: textStats
      .filter((t) => t.contrast !== null && t.contrast < 4.5)
      .map((t) => t.id),
  };
}
export function checkXml(xml: string, palette = palettes[0].id) {
  const colors = getPalette(palette).colors;
  return {
    valid: true,
    palette,
    targetDensity: 0.75,
    pages: parseXml(xml).map((page) => inspect(page, colors)),
  };
}
