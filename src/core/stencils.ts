import fs from "node:fs/promises";
import path from "node:path";
import { getTheme } from "./palettes.js";
import { buildPrimitive, listPrimitives } from "./primitives.js";

export interface DrawioStencilEntry {
  xml: string;
  w: number;
  h: number;
  aspect: "fixed" | "variable";
  title: string;
}

function modelFragment(cells: string[]): string {
  return (
    `<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>` +
    cells.join("") +
    `</root></mxGraphModel>`
  );
}

/** 生成 draw.io 左侧边栏可加载的自定义科研元件库 XML (<mxlibrary>[...]</mxlibrary>) */
export function buildResearchStencilEntries(
  themeId = "paper-arch",
): DrawioStencilEntry[] {
  const theme = getTheme(themeId);
  return listPrimitives().map((desc) => {
    const out = buildPrimitive(desc.name, `st-${desc.name}`, theme, {
      ...desc.defaultParams,
      x: 0,
      y: 0,
    });
    return {
      xml: modelFragment(out.cells),
      w: Math.max(24, Math.ceil(out.bounds.width)),
      h: Math.max(24, Math.ceil(out.bounds.height)),
      aspect: "fixed",
      title: `${desc.title} (${desc.name})`,
    };
  });
}

export function buildResearchLibraryXml(themeId = "paper-arch"): string {
  const entries = buildResearchStencilEntries(themeId);
  return `<mxlibrary>${JSON.stringify(entries)}</mxlibrary>\n`;
}

export async function writeResearchStencils(
  outFile: string,
  themeId = "paper-arch",
): Promise<{ outFile: string; count: number }> {
  const entries = buildResearchStencilEntries(themeId);
  await fs.mkdir(path.dirname(outFile), { recursive: true });
  await fs.writeFile(
    outFile,
    `<mxlibrary>${JSON.stringify(entries)}</mxlibrary>\n`,
    "utf8",
  );
  return { outFile, count: entries.length };
}
