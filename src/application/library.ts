import { cliPrefix } from "../cli/prefix.js";
import { createHash } from "node:crypto";
import { diagramTarget } from "../core/diagram-link.js";
import fs from "node:fs/promises";
import { z } from "zod";
import {
  atomic,
  hash,
  json,
  locked,
  read,
  segment,
  within,
} from "../core/storage.js";
import { checkXml, normalizeProfile, type TopicFactsOverlay } from "../core/diagram-check.js";
import { resolvePatternConstraints } from "../core/patterns.js";
import {
  assertNoLineageCycle,
  computeLineageGraph,
  detectSuggestedLineages,
  profileToDiagramType,
} from "../core/lineage.js";
import { getPalette, palettes, TRACKS, type VisualTrack } from "../core/palettes.js";
import { applyXmlPatch, type PatchOp } from "../core/patch.js";
import { nextFor, protectedNext } from "./next.js";
import { diagramIndex, diagramIssues } from "./background.js";

export const kind = z.enum([
  "architecture",
  "pipeline",
  "comparison",
  "mechanism",
  "hardware-timeline",
  "other",
]);
const variantId = (name: string) =>
  process.platform === "win32" ? name.toLowerCase() : name;
export const WORKSPACE_SUBDIRS = [
  { name: "sources", purpose: "原始数据、绘图/生成脚本、参考素材" },
  { name: "reviews", purpose: "体检报告（check-latest.json）与栏宽目视评审截图" },
  { name: "variants", purpose: "候选变体与历史备份" },
  { name: "exports", purpose: "渲染导出件（SVG/PDF）" },
  { name: "tmp", purpose: "临时中间产物（可安全清理）" },
] as const;
const meta = z
  .object({
    key: z.string(),
    title: z.string(),
    diagramType: kind,
    palette: z.string(),
    note: z.string(),
    tone: z.string().optional(),
    profile: z.string().optional(),
    track: z.enum(TRACKS).optional(),
    patternId: z.string().optional(),
    layoutArchetype: z.string().optional(),
    engine: z.enum(["drawio", "matplotlib"]).optional(),
    chapter: z.string().optional(),
    series: z.string().optional(),
    supersedes: z.string().optional(),
    archived: z.boolean().optional(),
    archivedAt: z.string().optional(),
    renderedFormats: z.record(z.string(), z.string()).optional(),
    variantSources: z
      .record(
        z.string(),
        z.object({
          baseSha256: z.string().optional(),
          variantSha256: z.string(),
          rationale: z.string().optional(),
        }),
      )
      .optional(),
    linkedRuns: z
      .array(
        z.object({
          runId: z.string().min(1),
          note: z.string().optional(),
          linkedAt: z.string().optional(),
        }),
      )
      .optional(),
    lastCheckAt: z.string().optional(),
    previewFromSha256: z.string().optional(),
    editedBy: z.enum(["human", "ai"]),
    contentSha256: z.string(),
    history: z.array(z.record(z.string(), z.unknown())),
    updatedAt: z.string(),
  })
  .passthrough();
const groupsSchema = z.array(
  z.object({
    name: z.string(),
    keys: z.array(z.string()),
    diagramType: kind.optional(),
  }),
);
type Args = {
  ids?: string[];
  file?: string;
  key?: string;
  title?: string;
  diagramType?: z.infer<typeof kind>;
  note?: string;
  tone?: string;
  profile?: string;
  track?: VisualTrack;
  patternId?: string;
  layoutArchetype?: string;
  engine?: "drawio" | "matplotlib";
  targetWidthMm?: number;
  strict?: boolean;
  chapter?: string;
  series?: string;
  supersedes?: string;
  archived?: boolean;
  group?: string;
  palette?: string;
  query?: string;
  name?: string;
  variant?: string;
  xml?: string;
  ops?: PatchOp[];
  force?: boolean;
  expect?: string;
  baseSha256?: string;
  variantSha256?: string;
  fallbackVariant?: string;
  maxConsecutive?: number;
  rationale?: string;
  path?: string;
  limit?: number;
  keys?: string[];
  batchOp?: "archive" | "unarchive" | "setGroup" | "removeGroup" | "setChapter" | "linkLineage" | "applySuggestedLineages";
  chains?: string[][];
};
const cleanText = (v: string) => v.replace(/[\r\n]+/g, " ").trim();
function buildInitialReadme(record: z.infer<typeof meta>, created = true) {
  const date = record.updatedAt.slice(0, 10);
  return [
    `# ${cleanText(record.title || record.key)}（${record.key}）`,
    "",
    `> **绘图基调（Tone）**：${record.tone ? cleanText(record.tone) : "待补充一句绘图基调。"}`,
    "",
    `- **图类型**：${record.diagramType}`,
    ...(record.profile ? [`- **图类（Profile）**：${record.profile}`] : []),
    ...(record.track ? [`- **赛道（Track）**：${record.track}`] : []),
    ...(record.patternId ? [`- **参考样板（Pattern）**：\`${record.patternId}\``] : []),
    ...(record.engine ? [`- **渲染引擎（Engine）**：${record.engine}`] : []),
    `- **色板**：${record.palette}`,
    ...(record.chapter ? [`- **章节**：${cleanText(record.chapter)}`] : []),
    `- **图注 / 定位**：${record.note ? cleanText(record.note) : "待补充一句读者要看懂的核心结论。"}`,
    "",
    "## 工作区目录",
    "",
    ...WORKSPACE_SUBDIRS.map((d) => `- \`${d.name}/\`：${d.purpose}`),
    "",
    "## 演进与改版记录",
    "",
    `- ${date} ${created ? "创建/收录初始源图" : "补建档案记录"}（${record.editedBy}）`,
    "",
  ].join("\n");
}
function appendEvolutionEntry(currentReadme: string, entry: string) {
  const heading = "## 演进与改版记录";
  const trimmed = currentReadme.replace(/\s+$/, "");
  if (!trimmed.includes(heading))
    return `${trimmed}\n\n${heading}\n\n- ${entry}\n`;
  return `${trimmed}\n- ${entry}\n`;
}
function recentSummaryFor(r: z.infer<typeof meta>, variantCount?: number) {
  const parts: string[] = [];
  if (r.note) parts.push(cleanText(r.note));
  if (variantCount) parts.push(`${variantCount} 个变体`);
  if (r.lastCheckAt) parts.push(`最近体检 ${r.lastCheckAt.slice(0, 10)}`);
  return parts.join(" · ") || r.diagramType;
}
function keyFromWorkspacePath(rawPath: string) {
  const normalized = rawPath.replaceAll("\\", "/").replace(/^\.\//, "");
  const m = /^diagrams\/items\/([^/]+)(?:\/.*)?$/.exec(normalized);
  if (!m) throw Error("路径必须位于 diagrams/items/<key>/ 内");
  return segment(m[1]);
}
async function listDirFiles(dir: string) {
  const entries = await optionalDir(dir);
  return entries
    .filter((e) => !e.isSymbolicLink() && e.isFile())
    .map((e) => e.name)
    .sort();
}
async function dirExists(dir: string) {
  const st = await fs.lstat(dir).catch((e) => {
    if (e.code === "ENOENT") return null;
    throw e;
  });
  if (st?.isSymbolicLink()) throw Error("拒绝符号链接 " + dir);
  return !!st?.isDirectory();
}
async function fileExists(p: string) {
  const st = await fs.lstat(p).catch((e) => {
    if (e.code === "ENOENT") return null;
    throw e;
  });
  if (st?.isSymbolicLink()) throw Error("拒绝符号链接 " + p);
  return !!st?.isFile();
}
function readPngSize(buf: Buffer): { widthPx: number; heightPx: number } | null {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(sig)) return null;
  if (buf.toString("ascii", 12, 16) !== "IHDR") return null;
  const widthPx = buf.readUInt32BE(16);
  const heightPx = buf.readUInt32BE(20);
  if (!widthPx || !heightPx) return null;
  return { widthPx, heightPx };
}
const required = (s: string | undefined) => {
  if (!s) throw Error("缺少必需参数");
  return s;
};
const optionalDir = async (file: string) =>
  fs.readdir(file, { withFileTypes: true }).catch((e) => {
    if (e.code === "ENOENT") return [];
    throw e;
  });
const products = ["thumb.png", "exports/figure.svg", "exports/figure.pdf"];
// 只复用画廊的纯 XML 体检，不留源图、路径或记录。摘要始终来自本次磁盘读取。
const galleryChecks = new Map<string, ReturnType<typeof checkXml>>();
function galleryCheck(
  xml: string,
  digest: string,
  palette: string,
  profile?: string,
  diagramType?: string,
  track?: VisualTrack,
) {
  const id = [digest, palette, profile ?? "", diagramType ?? "", track ?? ""].join(":");
  const cached = galleryChecks.get(id);
  if (cached) return structuredClone(cached);
  const check = checkXml(xml, palette, { profile, diagramType, track });
  if (JSON.stringify(check).length <= 64 * 1024) {
    if (galleryChecks.size >= 256)
      galleryChecks.delete(galleryChecks.keys().next().value!);
    galleryChecks.set(id, structuredClone(check));
  }
  return check;
}

const mutations = new Set([
  "background.repair",
  "create",
  "add",
  "import",
  "update",
  "patch",
  "save",
  "new",
  "adopt",
  "check",
  "sync",
  "annotate",
  "archive",
  "unarchive",
  "batch",
  "variant add",
  "variant promote",
  "group create",
  "group delete",
  "group add",
  "group remove",
  "palette set",
]);

// CLI 和两种 UI 只在输入层分流。工作区始终来自调用范围，不采用桥接载荷中的路径。
export async function library(
  root: string,
  action: string,
  input: Args = {},
  reportIssues = false,
): Promise<unknown> {
  const file = (...p: string[]) => within(root, "diagrams", ...p);
  const item = (key: string, ...p: string[]) =>
    file("items", segment(key), ...p);
  const key = input.key ? segment(input.key) : "";
  if (action === "background.repair" &&
      (!input.ids?.length || !await dirExists(await file("items")))) {
    return library(root, "background.inspect");
  }
  const write = mutations.has(action);
  async function execute() {
    const groupFile = await file("groups.json"),
      paletteFile = await file("palettes.json");
    const groupRaw = await read(groupFile),
      paletteRaw = await read(paletteFile);
    const background = action === "background.inspect" || action === "background.repair";
    const invalidSettings: string[] = [];
    let groups: z.infer<typeof groupsSchema> = [];
    let current = palettes[0].id;
    try {
      groups = groupsSchema.parse(JSON.parse(groupRaw ?? "[]"));
    } catch (error) {
      if (!background) throw error;
      invalidSettings.push(hash(groupRaw ?? ""));
    }
    try {
      if (paletteRaw) current = JSON.parse(paletteRaw).active;
      getPalette(current);
    } catch (error) {
      if (!background) throw error;
      invalidSettings.push(hash(paletteRaw ?? ""));
    }
    const members = (r: z.infer<typeof meta>) =>
      groups
        .filter((g) =>
          g.diagramType
            ? g.diagramType === r.diagramType
            : g.keys.includes(r.key),
        )
        .map((g) => g.name);
    async function readApprovedReview(k: string): Promise<{ approved: boolean; latestRound?: number }> {
      const reviewRaw = await read(await item(k, "reviews", "visual-review.json"));
      if (!reviewRaw) return { approved: false };
      try {
        const parsed = JSON.parse(reviewRaw) as {
          rounds?: Array<{ verdict?: string; round?: number }>;
        };
        const latest = Array.isArray(parsed.rounds) ? parsed.rounds.at(-1) : undefined;
        return {
          approved: latest?.verdict === "approve",
          latestRound: latest?.round,
        };
      } catch {
        return { approved: false };
      }
    }
    async function state(k: string) {
      const rf = await item(k, "record.json"),
        xf = await item(k, "diagram.drawio"),
        sf = await item(k, "sources", "chart.py");
      const raw = await read(rf);
      const record = raw === null ? null : meta.parse(JSON.parse(raw));
      if (record && record.key !== k) throw Error("目录与记录 key 不符 " + k);
      const isMatplotlib = record?.engine === "matplotlib";
      if (isMatplotlib) {
        const script = await read(sf);
        if (script === null) throw Error("定量图表脚本 sources/chart.py 缺失 " + k);
        const actual = hash(script);
        return {
          rf,
          xf,
          sf,
          raw,
          record,
          engine: "matplotlib" as const,
          xml: null as string | null,
          script,
          actual,
          protected:
            record.editedBy === "human" || record.contentSha256 !== actual,
        };
      }
      const xml = await read(xf);
      if (!record && xml === null && await fileExists(sf))
        throw Error("定量图表脚本缺少记录，拒绝覆盖 " + k);
      if ((xml === null) !== (record === null))
        throw Error("源图与记录不完整，拒绝覆盖 " + k);
      const actual = xml === null ? null : hash(xml);
      return {
        rf,
        xf,
        sf,
        raw,
        record,
        engine: "drawio" as const,
        xml,
        script: null as string | null,
        actual,
        protected:
          !!record &&
          (record.editedBy === "human" || record.contentSha256 !== actual),
      };
    }
    async function list(incomplete?: string[]) {
      const result = [];
      const checking = ["check", "show", "gallery"].includes(action);
      const manual = groups.filter((g) => !g.diagramType).map((g) => g.name);
      for (const d of await optionalDir(await file("items"))) {
        if (d.isSymbolicLink()) throw Error("拒绝符号链接 " + d.name);
        if (!d.isDirectory()) continue;
        let s;
        try {
          s = await state(d.name);
        } catch (error) {
          if (!incomplete) throw error;
          incomplete.push(d.name);
          continue;
        }
        if (!s.record || s.actual === null) continue;
        if (s.engine === "drawio" && s.xml === null) continue;
        const missing: string[] = [],
          stale: string[] = [];
        let previewVersion: string | undefined;
        for (const rel of products) {
          const st = await fs
            .stat(await item(d.name, ...rel.split("/")))
            .catch((e) => {
              if (e.code !== "ENOENT") throw e;
            });
          if (!st?.isFile()) missing.push(rel);
          else if (
            s.engine === "drawio" &&
            s.record.renderedFormats?.[rel.split(".").at(-1)!] !== s.actual
          )
            stale.push(rel);
          else if (rel === "thumb.png")
            previewVersion = st.mtimeMs + "-" + st.size;
        }
        // 已导出的高清 PNG 仍可直接使用。保存预览与正式导出分别判断是否过期。
        let previewFile: "thumb.png" | "preview.png" | null = null;
        if (!missing.includes("thumb.png") && !stale.includes("thumb.png")) {
          previewFile = "thumb.png";
        } else if (s.record.previewFromSha256 === s.actual) {
          const preview = await fs
            .stat(await item(d.name, "preview.png"))
            .catch((e) => {
              if (e.code !== "ENOENT") throw e;
            });
          if (preview?.isFile()) {
            previewFile = "preview.png";
            previewVersion = preview.mtimeMs + "-" + preview.size;
          }
        }
        const row = {
          ...s.record,
          engine: s.engine,
          previewFile,
          ...(action === "gallery" && { previewVersion }),
          actualSha256: s.actual,
          protected: s.protected,
          groups: members(s.record),
          missing,
          stale,
          variantCount: (
            await optionalDir(await item(d.name, "variants"))
          ).filter((v) => v.isFile() && v.name.endsWith(".drawio")).length,
        };
        if (!checking || (key && key !== row.key)) {
          result.push(row);
          continue;
        }
        // 体检、保护标志、展示内容和摘要来自同一份源文件。外部损坏只影响该图。
        let topicFacts: TopicFactsOverlay | undefined;
        if (action === "check") {
          try {
            const factsRaw = await read(await within(root, ".dashbear", "facts.json"));
            if (factsRaw) topicFacts = JSON.parse(factsRaw) as TopicFactsOverlay;
          } catch {}
        }
        let check: Record<string, unknown>, tip: Record<string, unknown>;
        if (s.engine === "matplotlib") {
          const issues: Array<Record<string, unknown>> = [];
          const hasDataJson = await fileExists(await item(d.name, "sources", "data.json"));
          if (missing.includes("thumb.png")) {
            issues.push({
              code: "matplotlib-thumb-missing",
              severity: "warn",
              category: "layout",
              page: 0,
              cellIds: [],
              message: "定量图尚未生成 thumb.png，请运行 python -X utf8 sources/chart.py 导出 300 DPI 图片。",
              suggestion: "执行 sources/chart.py 生成 thumb.png 与 exports/figure.svg|pdf。",
            });
          }
          if (!hasDataJson) {
            issues.push({
              code: "matplotlib-data-file-missing",
              severity: "info",
              category: "xml",
              page: 0,
              cellIds: [],
              message: "未检测到 sources/data.json，建议将真实实验数据与绘图脚本分离存放以便溯源复现。",
              suggestion: "将实验数值写入 sources/data.json 并在 chart.py 中读取。",
            });
          }
          const warnCount = issues.filter((x) => x.severity === "warn").length;
          check = {
            valid: true,
            engine: "matplotlib",
            gate: warnCount > 0 ? "warn" : "pass",
            palette: row.palette,
            profile: row.profile ?? "comparison",
            track: row.track ?? "paper-arch",
            summary: {
              errors: 0,
              warnings: warnCount,
              infos: issues.filter((x) => x.severity === "info").length,
            },
            issues,
          };
          tip = missing.includes("thumb.png")
            ? { next: `python -X utf8 diagrams/items/${row.key}/sources/chart.py` }
            : {};
        } else {
          try {
            const patternOverlay =
              action === "check" && row.patternId
                ? await resolvePatternConstraints(row.patternId, root)
                : {};
            const checkOpts = {
              profile: input.profile ?? row.profile,
              diagramType: row.diagramType,
              track: input.track ?? row.track,
              targetWidthMm: input.targetWidthMm,
              ...(patternOverlay.constraints
                ? { patternConstraints: patternOverlay.constraints }
                : {}),
              ...(topicFacts ? { topicFacts } : {}),
            };
            const xmlCheck =
              action === "gallery"
                ? galleryCheck(
                    s.xml!,
                    s.actual,
                    row.palette,
                    row.profile,
                    row.diagramType,
                    row.track,
                  )
                : checkXml(s.xml!, row.palette, checkOpts);
            check = xmlCheck as unknown as Record<string, unknown>;
            tip = nextFor(root, row.key, xmlCheck, [...missing, ...stale], row.groups, manual);
          } catch (e) {
            check = { valid: false, gate: "fail" as const, error: (e as Error).message };
            tip = { next: cliPrefix + " guide entry general-primitives-and-craft" };
          }
        }
        let lastCheckAt = row.lastCheckAt;
        if (action === "check") {
          const checkedAt = new Date().toISOString();
          const checkFile = await item(d.name, "reviews", "check-latest.json");
          const report = {
            key: row.key,
            checkedAt,
            palette: row.palette,
            engine: s.engine,
            ...(row.patternId ? { patternId: row.patternId } : {}),
            contentSha256: s.actual,
            protected: s.protected,
            check,
          };
          await atomic(checkFile, json(report), await read(checkFile));
          await atomic(s.rf, json({ ...s.record, lastCheckAt: checkedAt }), s.raw);
          lastCheckAt = checkedAt;
        }
        const workspaceExtras =
          action === "show"
            ? {
                workspaceDir: `diagrams/items/${row.key}`,
                readmePath: `diagrams/items/${row.key}/README.md`,
                readmeExists: await fileExists(await item(d.name, "README.md")),
                sources: await listDirFiles(await item(d.name, "sources")),
                reviews: await listDirFiles(await item(d.name, "reviews")),
              }
            : {};
        result.push({
          ...row,
          ...(lastCheckAt !== undefined ? { lastCheckAt } : {}),
          ...(action === "show" && s.xml !== null ? { xml: s.xml } : {}),
          ...(action === "show" && s.script !== null ? { script: s.script } : {}),
          ...workspaceExtras,
          check,
          ...tip,
        });
      }
      const lineageMap = computeLineageGraph(
        result.map((r) => ({
          key: r.key,
          title: r.title,
          updatedAt: r.updatedAt,
          supersedes: r.supersedes,
          archived: r.archived,
        })),
      );
      return result.map((r) => ({
        ...r,
        ...(lineageMap.get(r.key) ?? {
          supersededBy: [],
          lineage: [r.key],
          versionIndex: 1,
          versionTotal: 1,
          isLatest: true,
        }),
      }));
    }
    async function sync() {
      const rows = await list();
      const index = await file("README.md");
      const content = diagramIndex(rows);
      await atomic(index, content, await read(index));
      return { count: rows.length, changed: rows.find((r) => r.key === key) };
    }
    if (background) {
      const incomplete: string[] = [];
      const rows = await list(incomplete);
      if (action === "background.repair") {
        await diagramIssues(root, rows, incomplete, invalidSettings, input.ids);
        return library(root, "background.inspect");
      }
      return { backgroundIssues: await diagramIssues(root, rows, incomplete, invalidSettings) };
    }
    async function report(rows: Awaited<ReturnType<typeof list>>) {
      if (!reportIssues) return {};
      try {
        return { backgroundIssues: await diagramIssues(root, rows) };
      } catch {
        // 索引不可读时保留正常画廊，不能以空报告清除宿主的已有异常。
        return { backgroundIssues: undefined };
      }
    }
    if (action === "palette list") return { active: current, palettes };
    if (action === "palette show") return getPalette(input.palette ?? current);
    if (action === "palette set") getPalette(required(input.palette));
    if (action === "group list" || action === "gallery") {
      const rows = await list();
      const suggestedLineages =
        action === "gallery" ? detectSuggestedLineages(rows) : undefined;
      return {
        ...await report(rows),
        ...(action === "gallery" && {
          items: rows,
          active: current,
          palettes,
          suggestedLineages,
        }),
        groups: groups.map((g) => ({
          ...g,
          keys: rows.filter((r) => r.groups.includes(g.name)).map((r) => r.key),
        })),
      };
    }
    if (action === "group create") {
      const name = segment(required(input.group));
      if (groups.some((g) => g.name === name)) throw Error("分组已存在");
      groups.push({ name, keys: [], diagramType: input.diagramType });
    }
    if (action === "group delete") {
      const name = required(input.group);
      const idx = groups.findIndex((g) => g.name === name);
      if (idx < 0) throw Error("分组不存在 " + name);
      groups.splice(idx, 1);
    }
    if (action === "object.preview") {
      const target = diagramTarget(input);
      if (!target) return { preview: null };
      const { key, variant } = target;
      const { record, actual, engine } = await state(key);
      if (!record || !actual || engine !== "drawio") return { preview: null };
      // 变体和主图分别记账，只读取目标图的导出记录。
      const folder = variant ? ["variants", segment(variant)] : [];
      const xml = variant ? await read(await item(key, "variants", variant + ".drawio")) : null;
      if (variant && !xml) return { preview: null };
      const digest = xml ? hash(xml) : actual;
      const formats = variant
        ? z.object({ renderedFormats: z.record(z.string(), z.string()) })
            .safeParse((record.variantRenders as Record<string, unknown> | undefined)?.[variant]).data?.renderedFormats
        : record.renderedFormats;
      for (const [file, stamp] of [
        ["exports/figure.svg", formats?.svg],
        ["thumb.png", formats?.png],
        ["preview.png", variant ? undefined : record.previewFromSha256],
      ] as const) {
        if (stamp !== digest || !await fileExists(await item(key, ...folder, ...file.split("/")))) continue;
        return { preview: {
          kind: "image",
          title: [record.title || key, variant && "变体 " + variant].filter(Boolean).join(" · "),
          path: ["diagrams/items", key, ...folder, file].join("/"),
        } };
      }
      return { preview: null };
    }
    if (action === "object.workspace") {
      const fromPath = input.path ? keyFromWorkspacePath(input.path) : undefined;
      if (fromPath && key && fromPath !== key)
        throw Error("路径与 key 不匹配");
      const targetKey = fromPath ?? key;
      if (!targetKey) throw Error("缺少 key 或 path 参数");
      const s = await state(targetKey);
      if (!s.record || s.actual === null) throw Error("图示不存在 " + targetKey);
      const relativeDir = `diagrams/items/${targetKey}`;
      const absoluteDir = await item(targetKey);
      const readmePath = `${relativeDir}/README.md`;
      const readmeExists = await fileExists(await item(targetKey, "README.md"));
      const subdirs = await Promise.all(
        WORKSPACE_SUBDIRS.map(async (d) => ({
          name: d.name,
          purpose: d.purpose,
          exists: await dirExists(await item(targetKey, d.name)),
        })),
      );
      const variantFiles = await optionalDir(await item(targetKey, "variants"));
      const variantCount = variantFiles.filter(
        (v) => v.isFile() && v.name.endsWith(".drawio"),
      ).length;
      return {
        pluginId: "diagram",
        kind: "diagram",
        key: targetKey,
        title: s.record.title,
        relativeDir,
        absoluteDir,
        readmePath,
        readmeExists,
        recordPath: `${relativeDir}/record.json`,
        subdirs,
        linkedRunIds: (s.record.linkedRuns ?? []).map((r) => r.runId),
        recentSummary: recentSummaryFor(s.record, variantCount),
        updatedAt: s.record.updatedAt,
      };
    }
    if (action === "object.workspaces") {
      const limit = Math.min(Math.max(input.limit ?? 50, 1), 500);
      const query = input.query?.trim().toLowerCase();
      const entries = [];
      for (const d of await optionalDir(await file("items"))) {
        if (d.isSymbolicLink()) throw Error("拒绝符号链接 " + d.name);
        if (!d.isDirectory()) continue;
        const raw = await read(await item(d.name, "record.json"));
        if (raw === null) continue;
        const record = meta.parse(JSON.parse(raw));
        if (record.key !== d.name) throw Error("目录与记录 key 不符 " + d.name);
        if (
          query &&
          ![record.key, record.title, record.note]
            .join(" ")
            .toLowerCase()
            .includes(query)
        )
          continue;
        const readmeExists = await fileExists(await item(d.name, "README.md"));
        entries.push({
          pluginId: "diagram",
          kind: "diagram",
          key: record.key,
          title: record.title,
          relativeDir: `diagrams/items/${record.key}`,
          readmePath: `diagrams/items/${record.key}/README.md`,
          readmeExists,
          updatedAt: record.updatedAt,
          recentSummary: recentSummaryFor(record),
        });
      }
      entries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return { items: entries.slice(0, limit) };
    }
    if (action === "object.asset") {
      const fromPath = input.path ? keyFromWorkspacePath(input.path) : undefined;
      if (fromPath && key && fromPath !== key)
        throw Error("路径与 key 不匹配");
      const targetKey = fromPath ?? key;
      if (!targetKey) throw Error("缺少 key 或 path 参数");
      const s = await state(targetKey);
      if (!s.record || s.actual === null)
        throw Error("图示不存在 " + targetKey);
      const workspaceDir = `diagrams/items/${targetKey}`;
      const thumbAbs = await item(targetKey, "thumb.png");
      const previewAbs = await item(targetKey, "preview.png");
      const thumbExists = await fileExists(thumbAbs);
      const previewExists = await fileExists(previewAbs);
      const thumbStale =
        s.engine === "drawio" && s.record.renderedFormats?.png !== s.actual;
      let chosenName: "thumb.png" | "preview.png" | null = null;
      let chosenAbs: string | null = null;
      if (thumbExists && (!thumbStale || !previewExists)) {
        chosenName = "thumb.png";
        chosenAbs = thumbAbs;
      } else if (previewExists) {
        chosenName = "preview.png";
        chosenAbs = previewAbs;
      }
      let revisionSha256 = s.actual;
      let embed:
        | {
            mime: "image/png";
            relativePath: string;
            widthPx?: number;
            heightPx?: number;
            stale: boolean;
          }
        | undefined;
      if (chosenName && chosenAbs) {
        const buf = await fs.readFile(chosenAbs);
        revisionSha256 = createHash("sha256").update(buf).digest("hex");
        const size = readPngSize(buf);
        const stale =
          s.engine === "drawio" &&
          s.record.renderedFormats?.png !== s.actual &&
          s.record.previewFromSha256 !== s.actual;
        embed = {
          mime: "image/png",
          relativePath: `${workspaceDir}/${chosenName}`,
          ...(size ? { widthPx: size.widthPx, heightPx: size.heightPx } : {}),
          stale,
        };
      }
      return {
        uri: `dashbear://plugin/diagram/diagram/${targetKey}`,
        pluginId: "diagram",
        kind: "diagram",
        key: targetKey,
        title: s.record.title,
        revisionSha256,
        updatedAt: s.record.updatedAt,
        workspaceDir,
        readmePath: `${workspaceDir}/README.md`,
        ...(embed ? { embed } : {}),
      };
    }
    if (action === "audit-deck") {
      const maxConsecutive = Math.max(2, input.maxConsecutive ?? 3);
      const allRows = await list();
      const activeRows = allRows
        .filter((r) => !r.archived && r.isLatest !== false)
        .filter((r) => !input.group || r.groups.includes(input.group))
        .filter(
          (r) =>
            !input.chapter ||
            (r.chapter || "").toLowerCase().includes(input.chapter.toLowerCase()),
        )
        .sort((a, b) => {
          const ca = (a.chapter || "").localeCompare(b.chapter || "");
          return ca !== 0 ? ca : a.key.localeCompare(b.key);
        });
      const sequence = activeRows.map((r) => ({
        key: r.key,
        title: r.title,
        chapter: r.chapter || "",
        engine: r.engine ?? "drawio",
        patternId: r.patternId ?? null,
        layoutArchetype: r.layoutArchetype || r.profile || r.diagramType,
        palette: r.palette,
      }));
      const issues: Array<{
        code: "series-homogeneity-warn";
        severity: "warn";
        dimension: "layout" | "palette";
        value: string;
        count: number;
        keys: string[];
        message: string;
        suggestion: string;
      }> = [];
      const scanRuns = (
        dim: "layout" | "palette",
        getter: (x: (typeof sequence)[number]) => string,
        labelText: string,
      ) => {
        let i = 0;
        while (i < sequence.length) {
          const val = getter(sequence[i]!);
          let j = i + 1;
          while (j < sequence.length && getter(sequence[j]!) === val) j++;
          const runLen = j - i;
          if (runLen >= maxConsecutive) {
            const runKeys = sequence.slice(i, j).map((x) => x.key);
            issues.push({
              code: "series-homogeneity-warn",
              severity: "warn",
              dimension: dim,
              value: val,
              count: runLen,
              keys: runKeys,
              message: `检测到连续 ${runLen} 张图示（${runKeys.join(" → ")}）使用相同${labelText}「${val}」，存在视觉撞型/单调风险。`,
              suggestion:
                dim === "layout"
                  ? "按「展厅/拼盘 × 宏观锚点 × 硬核机理」交替切换构图原型，参考 pattern list 混搭不同风格。"
                  : "从 proposal-solemn-family（深藏青/深墨青/炭黑深绛红/暗赭古铜/深靛紫炭）或对应赛道色板中轮换主色系。",
            });
          }
          i = j;
        }
      };
      scanRuns("layout", (x) => x.layoutArchetype, "构图原型");
      scanRuns("palette", (x) => x.palette, "主题色板");
      const uniqueArchetypes = [...new Set(sequence.map((x) => x.layoutArchetype))];
      const uniquePalettes = [...new Set(sequence.map((x) => x.palette))];
      return {
        total: sequence.length,
        maxConsecutive,
        gate: issues.length > 0 ? "warn" : "pass",
        uniqueArchetypeCount: uniqueArchetypes.length,
        uniquePaletteCount: uniquePalettes.length,
        archetypes: uniqueArchetypes,
        palettes: uniquePalettes,
        items: sequence,
        issues,
      };
    }
    if (
      ["list", "find", "overview.summary", "check", "show"].includes(action)
    ) {
      const rows = await list();
      const distribution = Object.fromEntries(
        kind.options.map((t) => [
          t,
          rows.filter((r) => r.diagramType === t).length,
        ]),
      );
      if (action === "overview.summary")
        return {
          ...await report(rows),
          title: "绘图",
          metrics: [
            { label: "图示", value: rows.length },
            { label: "受保护", value: rows.filter((r) => r.protected).length },
            {
              label: "待补导出",
              value: rows.filter((r) => r.missing.length || r.stale.length)
                .length,
            },
          ],
        };
      const items = rows.filter(
        (r) =>
          (!key || key === r.key) &&
          (!input.group || r.groups.includes(input.group)) &&
          (!input.diagramType || r.diagramType === input.diagramType) &&
          (!input.query ||
            [r.key, r.title, r.note]
              .join(" ")
              .toLowerCase()
              .includes(input.query.toLowerCase())),
      );
      if (key && !items.length) throw Error("图示不存在 " + key);
      const diagnostics = await report(rows);
      if (action === "list" || action === "find")
        return { items, distribution, ...diagnostics };
      return key
        ? { ...items[0], distribution, ...diagnostics }
        : { items, distribution, ...diagnostics };
    }
    if (action === "variant list") {
      const files = await optionalDir(await item(key, "variants"));
      return {
        variants: files
          .filter((f) => f.isFile() && f.name.endsWith(".drawio"))
          .map((f) => f.name.slice(0, -7)),
      };
    }
    // 对照与采用共用同一读取路径。采用在写锁内重新核对两个文件。
    const variantPath = (name: string) =>
      item(key, "variants", segment(name) + ".drawio");
    async function compare(s: Awaited<ReturnType<typeof state>>) {
      const name = required(input.name);
      if (!s.record || s.xml === null) throw Error("图示不存在 " + key);
      const xml = await read(await variantPath(name));
      if (!xml) throw Error("变体不存在 " + name);
      if (action === "compare") checkXml(xml, s.record.palette);
      const sources = s.record.variantSources;
      const id = variantId(name);
      const stored =
        sources && Object.hasOwn(sources, id) ? sources[id] : undefined;
      const variantSha256 = hash(xml);
      const checkOpts = {
        profile: s.record.profile,
        diagramType: s.record.diagramType,
        track: s.record.track,
      };
      const sourceCheck =
        action === "compare"
          ? checkXml(s.xml, s.record.palette, checkOpts)
          : undefined;
      const variantCheck =
        action === "compare"
          ? checkXml(xml, s.record.palette, checkOpts)
          : undefined;
      return {
        xml,
        variantSha256,
        baseSha256: stored?.baseSha256,
        changed: !!stored && stored.variantSha256 !== variantSha256,
        sourceXml: s.xml,
        sourceSha256: s.actual,
        ...(sourceCheck ? { sourceCheck: { gate: sourceCheck.gate, summary: sourceCheck.summary } } : {}),
        ...(variantCheck ? { variantCheck: { gate: variantCheck.gate, summary: variantCheck.summary } } : {}),
      };
    }
    if (action === "compare") return compare(await state(required(key)));
    if (!write) throw Error("不支持的操作 " + action);
    const setGroup = (name: string, k: string, remove = false, autoCreate = false) => {
      let g = groups.find((x) => x.name === name);
      if (!g && autoCreate && !remove) {
        const safe = segment(name);
        g = { name: safe, keys: [] };
        groups.push(g);
      }
      if (!g || g.diagramType) throw Error("需要已存在的普通组 " + name);
      g.keys = g.keys.filter((v) => v !== k);
      if (!remove) g.keys.push(k);
    };
    const loadSupersedesMap = async () => {
      const map = new Map<string, string | undefined>();
      for (const d of await optionalDir(await file("items"))) {
        if (d.isSymbolicLink() || !d.isDirectory()) continue;
        const raw = await read(await item(d.name, "record.json"));
        if (!raw) continue;
        try {
          const parsed = meta.parse(JSON.parse(raw));
          map.set(parsed.key, parsed.supersedes);
        } catch {}
      }
      return map;
    };
    let receipt: Record<string, unknown> = {};
    let quality: ReturnType<typeof checkXml> | undefined;
    if (action === "batch") {
      const op = required(input.batchOp);
      const now = new Date().toISOString();
      const updatedKeys: string[] = [];
      if (op === "applySuggestedLineages") {
        const chains = Array.isArray(input.chains) ? input.chains : [];
        const map = await loadSupersedesMap();
        for (const chain of chains) {
          if (!Array.isArray(chain) || chain.length < 2) continue;
          const safeChain = chain.map((k) => segment(k));
          for (let i = 1; i < safeChain.length; i++) {
            const childKey = safeChain[i]!;
            const parentKey = safeChain[i - 1]!;
            if (!map.has(childKey) || !map.has(parentKey)) continue;
            assertNoLineageCycle(childKey, parentKey, map);
            const s = await state(childKey);
            if (!s.record) continue;
            if (s.record.supersedes === parentKey) continue;
            const updated = { ...s.record, supersedes: parentKey, updatedAt: now };
            await atomic(s.rf, json(updated), s.raw);
            map.set(childKey, parentKey);
            updatedKeys.push(childKey);
          }
        }
        receipt = { op, updatedKeys, count: updatedKeys.length };
      } else {
        const targetKeys = [...new Set((input.keys ?? []).map((k) => segment(k)))];
        if (!targetKeys.length) throw Error("批量操作缺少目标图示 keys");
        if (op === "linkLineage") {
          if (targetKeys.length < 2) throw Error("建立版本链至少需要 2 张图示");
          const map = await loadSupersedesMap();
          // 按现有更新时间从旧到新排列，依次串联 supersedes
          const states = await Promise.all(targetKeys.map((k) => state(k)));
          const ordered = states
            .filter((s): s is typeof s & { record: NonNullable<typeof s.record> } => !!s.record)
            .sort((a, b) => a.record.updatedAt.localeCompare(b.record.updatedAt));
          for (let i = 1; i < ordered.length; i++) {
            const child = ordered[i]!;
            const parent = ordered[i - 1]!;
            assertNoLineageCycle(child.record.key, parent.record.key, map);
            const updated = { ...child.record, supersedes: parent.record.key, updatedAt: now };
            await atomic(child.rf, json(updated), child.raw);
            map.set(child.record.key, parent.record.key);
            updatedKeys.push(child.record.key);
          }
          receipt = { op, orderedKeys: ordered.map((s) => s.record.key), updatedKeys };
        } else {
          for (const k of targetKeys) {
            const s = await state(k);
            if (!s.record) continue;
            if (op === "archive") {
              const updated = { ...s.record, archived: true, archivedAt: now, updatedAt: now };
              await atomic(s.rf, json(updated), s.raw);
              updatedKeys.push(k);
            } else if (op === "unarchive") {
              const { archived: _a, archivedAt: _at, ...rest } = s.record;
              await atomic(s.rf, json({ ...rest, updatedAt: now }), s.raw);
              updatedKeys.push(k);
            } else if (op === "setGroup") {
              setGroup(required(input.group), k, false, true);
              updatedKeys.push(k);
            } else if (op === "removeGroup") {
              setGroup(required(input.group), k, true, false);
              updatedKeys.push(k);
            } else if (op === "setChapter") {
              const updated = { ...s.record, chapter: input.chapter ?? "", updatedAt: now };
              await atomic(s.rf, json(updated), s.raw);
              updatedKeys.push(k);
            } else {
              throw Error("不支持的批量操作 " + op);
            }
          }
          receipt = { op, updatedKeys };
        }
      }
    } else if (!["group create", "group delete", "sync", "palette set"].includes(action)) {
      const s = await state(required(key));
      const creating = ["create", "add", "import", "new"].includes(action);
      if (action === "new" && s.record) throw Error("图示标识已存在");
      if (!s.record && !creating) throw Error("图示不存在 " + key);
      if (input.expect !== undefined && input.expect !== s.actual)
        throw Error("源图已变化，请重新加载");
      if (action === "group add" || action === "group remove")
        setGroup(required(input.group), key, action === "group remove", action === "group add");
      else if (action === "archive" || action === "unarchive") {
        const now = new Date().toISOString();
        const { archived: _a, archivedAt: _at, ...rest } = s.record!;
        const updated =
          action === "archive"
            ? { ...rest, archived: true, archivedAt: now, updatedAt: now }
            : { ...rest, updatedAt: now };
        await atomic(s.rf, json(updated), s.raw);
        const readmeFile = await item(key, "README.md");
        const existingReadme = await read(readmeFile);
        if (existingReadme !== null) {
          const entry = `${now.slice(0, 10)} ${action === "archive" ? "归档移出主画廊" : "从归档恢复至主画廊"}`;
          await atomic(readmeFile, appendEvolutionEntry(existingReadme, entry), existingReadme);
        }
        receipt = { key, archived: action === "archive", record: updated };
      } else if (action === "annotate") {
        const normalizedProfile =
          input.profile !== undefined ? normalizeProfile(input.profile) : undefined;
        let nextSupersedes = s.record!.supersedes;
        if (input.supersedes !== undefined) {
          const cleanSup = input.supersedes.trim();
          if (!cleanSup) {
            nextSupersedes = undefined;
          } else {
            const supKey = segment(cleanSup);
            const map = await loadSupersedesMap();
            if (!map.has(supKey)) throw Error("前置版本图示不存在 " + supKey);
            assertNoLineageCycle(key, supKey, map);
            nextSupersedes = supKey;
          }
        }
        const resolvedDiagramType =
          input.diagramType !== undefined
            ? input.diagramType
            : normalizedProfile && s.record!.diagramType === "other"
              ? profileToDiagramType(normalizedProfile)
              : s.record!.diagramType;
        const { supersedes: _oldSup, archived: _oldArch, archivedAt: _oldArchAt, ...baseRecord } = s.record!;
        const now = new Date().toISOString();
        const nextArchived = input.archived !== undefined ? input.archived : s.record!.archived;
        const updated = {
          ...baseRecord,
          ...Object.fromEntries(
            Object.entries(input).filter(
              ([k, v]) =>
                [
                  "title",
                  "note",
                  "tone",
                  "track",
                  "patternId",
                  "layoutArchetype",
                  "chapter",
                  "series",
                  "palette",
                ].includes(k) && v !== undefined,
            ),
          ),
          diagramType: resolvedDiagramType,
          ...(normalizedProfile !== undefined ? { profile: normalizedProfile } : {}),
          ...(nextSupersedes !== undefined ? { supersedes: nextSupersedes } : {}),
          ...(nextArchived ? { archived: true, archivedAt: s.record!.archivedAt ?? now } : {}),
          updatedAt: now,
        };
        getPalette(updated.palette);
        await atomic(s.rf, json(updated), s.raw);
        if (input.group) setGroup(input.group, key, false, true);
      } else if (action === "patch") {
        if (!s.record || s.xml === null || s.actual === null)
          throw Error("图示不存在 " + key);
        if (input.baseSha256 && input.baseSha256 !== s.actual)
          throw Error("源图已变化，baseSha256 不匹配，请重新核对 actualSha256");
        if (!input.ops || !Array.isArray(input.ops) || !input.ops.length)
          throw Error("缺少局部修图操作 ops");
        const patched = applyXmlPatch(s.xml, input.ops);
        quality = checkXml(patched.xml, s.record.palette, {
          profile: s.record.profile,
          diagramType: s.record.diagramType,
          track: s.record.track,
        });
        if (input.variant) {
          if (/^backup-/i.test(input.variant))
            throw Error("backup- 为系统保留前缀");
          await atomic(await variantPath(input.variant), patched.xml, null);
          const variantSha256 = hash(patched.xml);
          const variantSources = {
            ...s.record.variantSources,
            [variantId(input.variant)]: {
              baseSha256: s.actual,
              variantSha256,
              rationale: `局部 patch（${patched.applied} 项修改）`,
            },
          };
          await atomic(s.rf, json({ ...s.record, variantSources }), s.raw);
          return {
            key,
            variant: input.variant,
            variantSha256,
            baseSha256: s.actual,
            applied: patched.applied,
            touchedCellIds: patched.touchedCellIds,
            check: quality,
            path: "diagrams/items/" + key + "/variants/" + input.variant + ".drawio",
          };
        }
        if (s.protected && !input.force) {
          const next = protectedNext(root, key);
          throw Object.assign(
            Error("源图受人工精修或外部修改保护，拒绝直接 patch 覆盖。请另存变体 " + next),
            { next },
          );
        }
        const now = new Date().toISOString();
        const history = s.record.history.slice();
        if (input.force) {
          const backup = "backup-" + now.replace(/[:.]/g, "-");
          await atomic(await variantPath(backup), s.xml, null);
          history.push({
            at: now,
            backup: "variants/" + backup + ".drawio",
            contentSha256: s.actual,
            editedBy: s.record.editedBy,
          });
          const saved = json({ ...s.record, history });
          await atomic(s.rf, saved, s.raw);
          s.raw = saved;
        }
        const nextSha = hash(patched.xml);
        const record = meta.parse({
          ...s.record,
          editedBy: "ai",
          contentSha256: nextSha,
          updatedAt: now,
          history,
        });
        await atomic(s.xf, patched.xml, s.xml);
        await atomic(s.rf, json(record), s.raw);
        const readmeFile = await item(key, "README.md");
        const existingReadme = await read(readmeFile);
        if (existingReadme !== null) {
          const entry = `${now.slice(0, 10)} 局部 patch ${patched.applied} 处（${patched.touchedCellIds.slice(0, 6).join(", ")}）`;
          await atomic(readmeFile, appendEvolutionEntry(existingReadme, entry), existingReadme);
        }
        receipt = {
          key,
          applied: patched.applied,
          touchedCellIds: patched.touchedCellIds,
          actualSha256: nextSha,
          record,
          check: quality,
          path: "diagrams/items/" + key + "/diagram.drawio",
        };
      } else {
        const proposal =
          action === "variant promote" || action === "adopt"
            ? await compare(s)
            : undefined;
        if (proposal && !input.force) {
          if (
            proposal.changed ||
            (input.variantSha256 &&
              input.variantSha256 !== proposal.variantSha256)
          )
            throw Error("候选已变化，请重新核对");
          if (proposal.baseSha256 && proposal.baseSha256 !== s.actual)
            throw Error("候选基于旧版，仅供对照，请根据最新主图重做");
        }
        const xml = proposal?.xml ?? required(input.xml);
        const resolvedPalette = input.palette ?? s.record?.palette ?? current;
        const resolvedProfile =
          input.profile !== undefined
            ? normalizeProfile(input.profile)
            : s.record?.profile;
        const resolvedTrack = input.track ?? s.record?.track;
        quality = checkXml(xml, resolvedPalette, {
          profile: resolvedProfile,
          diagramType: input.diagramType ?? s.record?.diagramType,
          track: resolvedTrack,
        });
        const variant =
          action === "variant add" ? required(input.name) : input.variant;
        if (variant) {
          if (!s.record) throw Error("请先创建源图");
          if (/^backup-/i.test(variant)) throw Error("backup- 为系统保留前缀");
          await atomic(await variantPath(variant), xml, null);
          const variantSha256 = hash(xml);
          const rationale = input.rationale ? cleanText(input.rationale) : undefined;
          if (input.baseSha256 || rationale) {
            const variantSources = {
              ...s.record.variantSources,
              [variantId(variant)]: {
                ...(input.baseSha256 ? { baseSha256: input.baseSha256 } : {}),
                variantSha256,
                ...(rationale ? { rationale } : {}),
              },
            };
            await atomic(s.rf, json({ ...s.record, variantSources }), s.raw);
          }
          if (rationale) {
            const readmeFile = await item(key, "README.md");
            const existingReadme = await read(readmeFile);
            const date = new Date().toISOString().slice(0, 10);
            const baseReadme = existingReadme ?? buildInitialReadme(s.record, false);
            const nextReadme = appendEvolutionEntry(
              baseReadme,
              `${date} 变体 \`${variant}\`：${rationale}`,
            );
            await atomic(readmeFile, nextReadme, existingReadme);
          }
          return {
            key,
            variant,
            variantSha256,
            baseSha256: input.baseSha256,
            ...(rationale ? { rationale } : {}),
            path: "diagrams/items/" + key + "/variants/" + variant + ".drawio",
          };
        }
        // 只有编辑器专用动作可标为人工保存，要求携带读取时的实际哈希。
        const human = ["save", "new", "adopt"].includes(action);
        if (human && action !== "new" && !input.expect)
          throw Error("人工保存必须提供 expect 哈希");
        if (!human && s.record && (creating || s.protected) && !input.force) {
          const next = protectedNext(
            root,
            key,
            input.file === "inline" ? undefined : input.file,
          );
          throw Object.assign(
            Error(
              "源图已存在、人工精修或磁盘已变，拒绝覆盖。请另存变体 " + next,
            ),
            { next },
          );
        }
        // 已通过目视评审（verdict=approve）的主图严禁无 baseSha256 的裸 --force 静默覆写
        if (!human && s.record && input.force && s.actual) {
          const rev = await readApprovedReview(key);
          if (rev.approved && input.baseSha256 !== s.actual) {
            if (input.fallbackVariant) {
              const fbName = segment(input.fallbackVariant);
              if (/^backup-/i.test(fbName))
                throw Error("backup- 为系统保留前缀");
              await atomic(await variantPath(fbName), xml, null);
              const variantSha256 = hash(xml);
              const variantSources = {
                ...s.record.variantSources,
                [variantId(fbName)]: {
                  baseSha256: s.actual,
                  variantSha256,
                  rationale: "原主图已验收保护，自动降级保存为候选变体",
                },
              };
              await atomic(s.rf, json({ ...s.record, variantSources }), s.raw);
              return {
                key,
                fallbackSavedAsVariant: true,
                variant: fbName,
                variantSha256,
                baseSha256: s.actual,
                path: "diagrams/items/" + key + "/variants/" + fbName + ".drawio",
                notice: "原主图已通过视觉验收且未提供匹配 baseSha256，已安全降级保存至 variants/。",
              };
            }
            throw Object.assign(
              Error(
                `图示 ${key} 已通过视觉评审验收（第 ${rev.latestRound ?? 1} 轮 verdict=approve），禁止无乐观锁 --force 静默覆写。请传 --base-sha256 ${s.actual} 显式确认，或改用 --variant / --fallback-variant 保存候选变体。`,
              ),
              { next: protectedNext(root, key, input.file === "inline" ? undefined : input.file) },
            );
          }
        }
        const now = new Date().toISOString(),
          history = s.record?.history.slice() ?? [];
        let resolvedSupersedes = s.record?.supersedes;
        if (input.supersedes !== undefined) {
          const cleanSup = input.supersedes.trim();
          if (!cleanSup) {
            resolvedSupersedes = undefined;
          } else {
            const supKey = segment(cleanSup);
            const map = await loadSupersedesMap();
            if (!map.has(supKey)) throw Error("前置版本图示不存在 " + supKey);
            assertNoLineageCycle(key, supKey, map);
            resolvedSupersedes = supKey;
          }
        }
        const resolvedDiagramType =
          input.diagramType && input.diagramType !== "other"
            ? input.diagramType
            : resolvedProfile
              ? profileToDiagramType(resolvedProfile)
              : input.diagramType ?? s.record?.diagramType ?? "other";
        const record = meta.parse({
          ...(s.record ?? {}),
          key,
          title: input.title ?? s.record?.title ?? key,
          diagramType: resolvedDiagramType,
          note: input.note ?? s.record?.note ?? "",
          ...(input.tone !== undefined
            ? { tone: input.tone }
            : s.record?.tone !== undefined
              ? { tone: s.record.tone }
              : {}),
          ...(resolvedProfile !== undefined ? { profile: resolvedProfile } : {}),
          ...(resolvedTrack !== undefined ? { track: resolvedTrack } : {}),
          ...(input.patternId !== undefined
            ? { patternId: input.patternId }
            : s.record?.patternId !== undefined
              ? { patternId: s.record.patternId }
              : {}),
          ...(input.layoutArchetype !== undefined
            ? { layoutArchetype: input.layoutArchetype }
            : s.record?.layoutArchetype !== undefined
              ? { layoutArchetype: s.record.layoutArchetype }
              : {}),
          ...(input.engine !== undefined
            ? { engine: input.engine }
            : s.record?.engine !== undefined
              ? { engine: s.record.engine }
              : {}),
          ...(input.series !== undefined
            ? { series: input.series }
            : s.record?.series !== undefined
              ? { series: s.record.series }
              : {}),
          ...(resolvedSupersedes !== undefined ? { supersedes: resolvedSupersedes } : {}),
          chapter: input.chapter ?? s.record?.chapter ?? "",
          palette: getPalette(resolvedPalette).id,
          editedBy: human ? "human" : "ai",
          contentSha256: hash(xml),
          updatedAt: now,
          history,
        });
        if (input.group) setGroup(input.group, key, false, true);
        await fs.mkdir(await item(key, "variants"), { recursive: true });
        await fs.mkdir(await item(key, "exports"), { recursive: true });
        if (s.xml !== null && (input.force || human)) {
          const backup = "backup-" + now.replace(/[:.]/g, "-");
          await atomic(await variantPath(backup), s.xml, null);
          record.history.push({
            at: now,
            backup: "variants/" + backup + ".drawio",
            contentSha256: s.actual,
            editedBy: s.record?.editedBy,
            ...(proposal && {
              adoptedVariant: input.name,
              adoptedSha256: proposal.variantSha256,
            }),
          });
          // 先持久化备份指针，主文件若在两次写入间中断，哈希不符会触发保护。
          const saved = json({ ...s.record, history: record.history });
          await atomic(s.rf, saved, s.raw);
          s.raw = saved;
        }
        await atomic(s.xf, xml, s.xml);
        await atomic(s.rf, json(record), s.raw);
        if (!s.record) {
          const readmeFile = await item(key, "README.md");
          if ((await read(readmeFile)) === null) {
            await atomic(readmeFile, buildInitialReadme(record, true), null);
          }
        }
        receipt = {
          key,
          record,
          path: "diagrams/items/" + key + "/diagram.drawio",
        };
      }
    }
    if (
      groupRaw === null ||
      action.startsWith("group ") ||
      input.group ||
      (action === "batch" && (input.batchOp === "setGroup" || input.batchOp === "removeGroup"))
    )
      await atomic(groupFile, json(groups), groupRaw);
    if (paletteRaw === null || action === "palette set")
      await atomic(
        paletteFile,
        json({
          active: action === "palette set" ? input.palette : current,
          palettes,
        }),
        paletteRaw,
      );
    const { count, changed } = await sync();
    const tip =
      quality && changed
        ? nextFor(
            root,
            key,
            quality,
            [...changed.missing, ...changed.stale],
            changed.groups,
            groups.filter((g) => !g.diagramType).map((g) => g.name),
          )
        : {};
    return {
      ...receipt,
      count,
      ...tip,
      ...(action.startsWith("group ") ? { groups } : {}),
      ...(action === "palette set" ? { active: input.palette } : {}),
    };
  }
  return write ? locked(await file(".diagram.lock"), execute) : execute();
}
