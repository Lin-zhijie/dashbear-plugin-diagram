import fs from "node:fs/promises";
import { homeDir } from "@dashbear/user-data";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import {
  PROFILES,
  normalizeProfile,
  type DiagramProfile,
} from "./diagram-check.js";
import { TRACKS, type VisualTrack } from "./palettes.js";

export const PATTERN_SCENES = [
  {
    id: "sci-paper",
    label: "SCI / 国际顶会论文",
    shortLabel: "SCI 论文",
    description:
      "面向 Nature/Science/IEEE/ACM/NeurIPS/SIGCOMM/ISCA 等双栏（89mm）或通栏（183mm）国际学术论文配图。",
  },
  {
    id: "key-rd-grant",
    label: "重点研发 / 重大专项申报",
    shortLabel: "重点研发",
    description:
      "面向国家重点研发计划、重大专项等 A4 通栏（160mm）严肃工程申报书，强调大字号（≥8.0pt）与展厅/蓝图/机理三层节奏。",
  },
  {
    id: "nsfc-grant",
    label: "国自然 / 基金申请书",
    shortLabel: "国自然基金",
    description:
      "面向国家自然科学基金面上/青年/重点项目，服务函评专家 5 分钟快速抓住科学问题、研究思路与前期基础。",
  },
  {
    id: "thesis-ppt",
    label: "学位论文与答辩 PPT",
    shortLabel: "学位与 PPT",
    description:
      "面向硕博学位论文主脉络图与 16:9 答辩/评审汇报宽屏展示，强调远距大字号（≥12pt）与视觉冲击力。",
  },
  {
    id: "tech-survey",
    label: "综述 / 白皮书 / 架构文档",
    shortLabel: "综述白皮书",
    description:
      "面向领域综述（Survey）、产业技术白皮书与系统架构设计书，强调谱系归类、代际演进与生态全景。",
  },
] as const;

export type PatternSceneId = (typeof PATTERN_SCENES)[number]["id"];

export const PATTERN_STYLES = [
  {
    id: "topconf-mono",
    label: "顶会极简黑白点睛风",
    shortLabel: "极简黑白点睛",
    description: "90% 纯白细黑框 + 唯一高识别强调色，对标 SRNIC / Dorado / OBM。",
  },
  {
    id: "journal-layered",
    label: "顶刊克制分层色风",
    shortLabel: "顶刊分层色",
    description: "功能域 3–4 低饱和色跨层守恒 + 递归缩放，对标 Occamy / FlowTurbo / FA4。",
  },
  {
    id: "solemn-blueprint",
    label: "严肃工程蓝图风",
    shortLabel: "严肃工程蓝图",
    description: "锐角硬框 + 国家级严肃多色系族 + 160mm ≥8.0pt 大字号，杜绝糖果气泡风。",
  },
  {
    id: "exhibition-real",
    label: "展厅实物 / 3D 混排风",
    shortLabel: "展厅实物混排",
    description: "左竖脊总标题 + 真实实物/3D 概念底图 + 右护航标签，凸显宏观意义与工程实感。",
  },
  {
    id: "survey-mosaic",
    label: "现状多宫格拼盘风",
    shortLabel: "现状多宫格",
    description: "2×3 / 3+2 规整细黑框裁剪顶会原图或商用官图 + 底部瓶颈收束条。",
  },
  {
    id: "anchor-hybrid",
    label: "图中有图锚点风",
    shortLabel: "图中有图锚点",
    description: "宏观因果关系骨架 + 关键节点内嵌 60–120px 实物或顶会微缩锚点。",
  },
  {
    id: "clean-flow",
    label: "清爽流程与路线风",
    shortLabel: "清爽流程路线",
    description: "白底黑框 + 粗空心方向箭头/三明治层级，3 秒扫读无视觉负担。",
  },
  {
    id: "pub-chart",
    label: "顶会定量数据图风",
    shortLabel: "定量数据图",
    description: "matplotlib 300 DPI、去顶右边框、误差棒/瀑布/对数对比、与全文统一样板色。",
  },
] as const;

export type PatternStyleId = (typeof PATTERN_STYLES)[number]["id"];

export const patternConstraintsSchema = z
  .object({
    targetWidthMm: z.number().positive().optional(),
    minRenderedFontPt: z.number().positive().optional(),
    nodeWarn: z.number().int().positive().optional(),
    nodeFail: z.number().int().positive().optional(),
    totalWarn: z.number().int().positive().optional(),
    totalFail: z.number().int().positive().optional(),
    fillWarn: z.number().int().positive().optional(),
    fillFail: z.number().int().positive().optional(),
    maxNesting: z.number().int().min(1).max(5).optional(),
    requirePrimaryFlow: z.boolean().optional(),
    exemptCardWall: z.boolean().optional(),
    requirePhotoSlots: z.boolean().optional(),
    requireSourceAttribution: z.boolean().optional(),
    requireAspectFixed: z.boolean().optional(),
    forbidCandyColors: z.boolean().optional(),
    allowedPaletteFamilies: z.array(z.string()).optional(),
  })
  .strict();

export type PatternConstraints = z.infer<typeof patternConstraintsSchema>;

export const patternMetaSchema = z
  .object({
    schemaVersion: z.literal(1).default(1),
    id: z.string().regex(/^[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+$/),
    scene: z.string().min(1),
    sceneLabel: z.string().min(1),
    category: z.string().min(1),
    categoryLabel: z.string().min(1),
    style: z.string().min(1),
    styleLabel: z.string().min(1),
    title: z.string().min(1),
    summary: z.string().min(1),
    engine: z.enum(["drawio", "matplotlib"]).default("drawio"),
    profile: z.enum(PROFILES),
    track: z.enum(TRACKS),
    diagramType: z.enum([
      "architecture",
      "pipeline",
      "comparison",
      "mechanism",
      "hardware-timeline",
      "other",
    ]),
    recommendedTheme: z.string().min(1),
    layoutArchetype: z.string().min(1),
    recommendedPrimitives: z.array(z.string()).default([]),
    whenToUse: z.array(z.string()).min(1),
    avoidWhen: z.array(z.string()).default([]),
    keywords: z.array(z.string()).default([]),
    defaultToneExamples: z.array(z.string()).min(1),
    templateFile: z.string().min(1),
    previewFile: z.string().optional(),
    constraints: patternConstraintsSchema.default({}),
  })
  .strict();

export type PatternMeta = z.infer<typeof patternMetaSchema>;

export type PatternSource = "builtin" | "user" | "workspace";

export interface PatternSummary extends PatternMeta {
  source: PatternSource;
  dir: string;
  previewDataUri?: string;
}

export interface PatternDetail extends PatternSummary {
  prompt: string;
  template: string;
  previewSvg?: string;
  creativeReminder: string;
}

export const CREATIVE_REMINDER =
  "样板提供的是场景约束、视觉气质与构图启发，而非照搬外壳：请先依据真实内容确立专属「一图一精灵」tone，保留该类的硬约束（字号/配色/留白/诚信），自由重组模块数量、拓扑结构与信息层次。";

function builtinPatternsRoot(): string {
  return fileURLToPath(new URL("../../patterns", import.meta.url));
}

function defaultUserPatternsRoot(): string {
  return (
    process.env.DASHBEAR_DIAGRAM_PATTERNS_DIR ||
    path.join(homeDir(), "diagram-patterns")
  );
}

async function readTextIfExists(filePath: string): Promise<string | null> {
  try {
    return await fs.readFile(filePath, "utf8");
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") return null;
    throw err;
  }
}

async function readPreviewDataUri(
  dir: string,
  previewFile?: string,
): Promise<{ dataUri?: string; svg?: string }> {
  const candidates = [
    ...(previewFile ? [previewFile] : []),
    "preview.svg",
    "preview.png",
  ];
  for (const name of candidates) {
    const full = path.join(dir, name);
    try {
      const buf = await fs.readFile(full);
      if (name.endsWith(".svg")) {
        const svg = buf.toString("utf8");
        return {
          svg,
          dataUri: `data:image/svg+xml;base64,${buf.toString("base64")}`,
        };
      }
      if (name.endsWith(".png")) {
        return {
          dataUri: `data:image/png;base64,${buf.toString("base64")}`,
        };
      }
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException)?.code === "ENOENT") continue;
      throw err;
    }
  }
  return {};
}

async function scanPatternsDir(
  rootDir: string,
  source: PatternSource,
  includePreview: boolean,
): Promise<PatternSummary[]> {
  const results: PatternSummary[] = [];
  const exists = await fs
    .stat(rootDir)
    .then((s) => s.isDirectory())
    .catch(() => false);
  if (!exists) return results;

  async function walk(dir: string, depth: number): Promise<void> {
    if (depth > 4) return;
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
    const hasMeta = entries.some((e) => e.isFile() && e.name === "meta.json");
    if (hasMeta) {
      const raw = await fs.readFile(path.join(dir, "meta.json"), "utf8");
      const meta = patternMetaSchema.parse(JSON.parse(raw));
      const preview = includePreview
        ? await readPreviewDataUri(dir, meta.previewFile)
        : {};
      results.push({
        ...meta,
        source,
        dir,
        ...(preview.dataUri ? { previewDataUri: preview.dataUri } : {}),
      });
      return;
    }
    for (const entry of entries) {
      if (entry.isDirectory() && !entry.name.startsWith(".")) {
        await walk(path.join(dir, entry.name), depth + 1);
      }
    }
  }

  await walk(rootDir, 0);
  return results;
}

export interface ListPatternsOptions {
  workspaceRoot?: string;
  userPatternsDir?: string;
  scene?: string;
  category?: string;
  style?: string;
  engine?: "drawio" | "matplotlib";
  profile?: string;
  query?: string;
  includePreview?: boolean;
}

export async function listPatterns(opts: ListPatternsOptions = {}) {
  const includePreview = opts.includePreview === true;
  const roots: Array<{ dir: string; source: PatternSource }> = [
    { dir: builtinPatternsRoot(), source: "builtin" },
    {
      dir: opts.userPatternsDir ?? defaultUserPatternsRoot(),
      source: "user",
    },
  ];
  if (opts.workspaceRoot) {
    roots.push({
      dir: path.join(opts.workspaceRoot, ".dashbear", "diagram-patterns"),
      source: "workspace",
    });
  }

  const byId = new Map<string, PatternSummary>();
  for (const r of roots) {
    const items = await scanPatternsDir(r.dir, r.source, includePreview);
    for (const item of items) {
      byId.set(item.id, item);
    }
  }

  const sceneOrder = new Map<string, number>(
    PATTERN_SCENES.map((s, idx) => [s.id, idx]),
  );
  const styleOrder = new Map<string, number>(
    PATTERN_STYLES.map((s, idx) => [s.id, idx]),
  );

  let items = [...byId.values()].sort((a, b) => {
    const sa = sceneOrder.get(a.scene) ?? 99;
    const sb = sceneOrder.get(b.scene) ?? 99;
    if (sa !== sb) return sa - sb;
    if (a.category !== b.category) return a.category.localeCompare(b.category);
    const ta = styleOrder.get(a.style) ?? 99;
    const tb = styleOrder.get(b.style) ?? 99;
    if (ta !== tb) return ta - tb;
    return a.id.localeCompare(b.id);
  });

  if (opts.scene) {
    const target = opts.scene.trim().toLowerCase();
    items = items.filter((p) => p.scene.toLowerCase() === target);
  }
  if (opts.category) {
    const target = opts.category.trim().toLowerCase();
    items = items.filter((p) => p.category.toLowerCase() === target);
  }
  if (opts.style) {
    const target = opts.style.trim().toLowerCase();
    items = items.filter((p) => p.style.toLowerCase() === target);
  }
  if (opts.engine) {
    items = items.filter((p) => p.engine === opts.engine);
  }
  if (opts.profile) {
    const norm = normalizeProfile(opts.profile);
    items = items.filter((p) => p.profile === norm);
  }
  if (opts.query && opts.query.trim()) {
    const terms = opts.query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    items = items.filter((p) => {
      const hay = [
        p.id,
        p.scene,
        p.sceneLabel,
        p.category,
        p.categoryLabel,
        p.style,
        p.styleLabel,
        p.title,
        p.summary,
        p.profile,
        p.layoutArchetype,
        ...p.keywords,
        ...p.whenToUse,
      ]
        .join(" ")
        .toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }

  const categoriesMap = new Map<
    string,
    { scene: string; category: string; label: string; styles: string[] }
  >();
  for (const item of byId.values()) {
    const key = `${item.scene}/${item.category}`;
    const existing = categoriesMap.get(key);
    if (existing) {
      if (!existing.styles.includes(item.style)) existing.styles.push(item.style);
    } else {
      categoriesMap.set(key, {
        scene: item.scene,
        category: item.category,
        label: item.categoryLabel,
        styles: [item.style],
      });
    }
  }

  return {
    total: items.length,
    catalogTotal: byId.size,
    scenes: PATTERN_SCENES.map((s) => ({
      ...s,
      count: [...byId.values()].filter((p) => p.scene === s.id).length,
    })),
    styles: PATTERN_STYLES.map((s) => ({
      ...s,
      count: [...byId.values()].filter((p) => p.style === s.id).length,
    })),
    categories: [...categoriesMap.values()],
    patterns: items,
    creativeReminder: CREATIVE_REMINDER,
  };
}

export async function getPattern(
  id: string,
  opts: { workspaceRoot?: string; userPatternsDir?: string } = {},
): Promise<PatternDetail> {
  const cleanId = id.trim().replaceAll("\\", "/").replace(/^\/+|\/+$/g, "");
  const catalog = await listPatterns({
    workspaceRoot: opts.workspaceRoot,
    userPatternsDir: opts.userPatternsDir,
    includePreview: false,
  });
  const found = catalog.patterns.find((p) => p.id === cleanId);
  if (!found) {
    throw Error(
      `未找到样板 ${cleanId}。请先运行 dashbear-diagram pattern list --json 查看可用样板 ID。`,
    );
  }
  const prompt =
    (await readTextIfExists(path.join(found.dir, "prompt.md"))) ?? "";
  const template =
    (await readTextIfExists(path.join(found.dir, found.templateFile))) ?? "";
  const preview = await readPreviewDataUri(found.dir, found.previewFile);
  return {
    ...found,
    prompt,
    template,
    ...(preview.svg ? { previewSvg: preview.svg } : {}),
    ...(preview.dataUri ? { previewDataUri: preview.dataUri } : {}),
    creativeReminder: CREATIVE_REMINDER,
  };
}

export async function resolvePatternConstraints(
  patternId?: string,
  workspaceRoot?: string,
): Promise<{
  patternId?: string;
  constraints?: PatternConstraints;
  layoutArchetype?: string;
}> {
  if (!patternId || !patternId.trim()) return {};
  try {
    const detail = await getPattern(patternId, { workspaceRoot });
    return {
      patternId: detail.id,
      constraints: detail.constraints,
      layoutArchetype: detail.layoutArchetype,
    };
  } catch {
    return { patternId };
  }
}

export function customizePatternTemplate(
  detail: PatternDetail,
  opts: { title?: string } = {},
): string {
  if (!opts.title?.trim()) return detail.template;
  const safeTitle = opts.title.trim();
  if (detail.engine === "drawio") {
    const escaped = safeTitle
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
    return detail.template.replace(/\{\{TITLE\}\}/g, escaped);
  }
  return detail.template.replace(/\{\{TITLE\}\}/g, safeTitle.replaceAll('"', '\\"'));
}

export function resolvePatternInitSpec(
  detail: PatternDetail,
  overrides: {
    title?: string;
    tone?: string;
    theme?: string;
    profile?: string;
    track?: VisualTrack;
  } = {},
) {
  const title = overrides.title?.trim() || detail.title;
  const tone = overrides.tone?.trim() || detail.defaultToneExamples[0] || "";
  const theme = overrides.theme?.trim() || detail.recommendedTheme;
  const profile: DiagramProfile = overrides.profile
    ? normalizeProfile(overrides.profile, detail.diagramType)
    : detail.profile;
  const track: VisualTrack = overrides.track ?? detail.track;
  const content = customizePatternTemplate(detail, { title });
  return {
    patternId: detail.id,
    engine: detail.engine,
    title,
    tone,
    theme,
    profile,
    track,
    diagramType: detail.diagramType,
    layoutArchetype: detail.layoutArchetype,
    constraints: detail.constraints,
    templateFile: detail.templateFile,
    content,
    prompt: detail.prompt,
    creativeReminder: CREATIVE_REMINDER,
  };
}
