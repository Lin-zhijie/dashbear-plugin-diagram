import fs from "node:fs/promises";
import path from "node:path";
import { checkXml } from "../core/diagram-check.js";
import { getPalette, type VisualTrack } from "../core/palettes.js";
import {
  getPattern,
  listPatterns,
  resolvePatternInitSpec,
  type ListPatternsOptions,
} from "../core/patterns.js";
import { atomic, hash, json, segment, within } from "../core/storage.js";
import { library, WORKSPACE_SUBDIRS } from "./library.js";

export async function listPatternsForWorkspace(
  workspaceRoot: string,
  opts: Omit<ListPatternsOptions, "workspaceRoot"> = {},
) {
  return listPatterns({ ...opts, workspaceRoot });
}

export async function showPatternForWorkspace(
  workspaceRoot: string,
  id: string,
  includeTemplate = false,
) {
  const detail = await getPattern(id, { workspaceRoot });
  if (includeTemplate) return detail;
  const { template: _tpl, ...rest } = detail;
  return {
    ...rest,
    templateLength: detail.template.length,
  };
}

export interface InitPatternParams {
  id: string;
  key?: string;
  title?: string;
  tone?: string;
  theme?: string;
  profile?: string;
  track?: VisualTrack;
  chapter?: string;
  group?: string;
  supersedes?: string;
  out?: string;
}

export async function initPatternForWorkspace(
  workspaceRoot: string,
  params: InitPatternParams,
) {
  const detail = await getPattern(params.id, { workspaceRoot });
  const spec = resolvePatternInitSpec(detail, {
    title: params.title,
    tone: params.tone,
    theme: params.theme,
    profile: params.profile,
    track: params.track,
  });

  if (typeof params.out === "string" && params.out.trim()) {
    const target = path.resolve(params.out);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, spec.content, "utf8");
  }

  if (spec.engine === "matplotlib") {
    let created: Record<string, unknown> | undefined;
    if (params.key) {
      const safeKey = segment(params.key);
      const itemDir = await within(workspaceRoot, "diagrams", "items", safeKey);
      for (const sub of WORKSPACE_SUBDIRS) {
        await fs.mkdir(path.join(itemDir, sub.name), { recursive: true });
      }
      const scriptPath = path.join(itemDir, "sources", "chart.py");
      await atomic(scriptPath, spec.content, null);
      const now = new Date().toISOString();
      const recordPath = path.join(itemDir, "record.json");
      const record = {
        key: safeKey,
        title: spec.title,
        diagramType: spec.diagramType,
        palette: getPalette(spec.theme).id,
        note: detail.summary,
        tone: spec.tone,
        profile: spec.profile,
        track: spec.track,
        patternId: spec.patternId,
        layoutArchetype: spec.layoutArchetype,
        engine: "matplotlib" as const,
        scriptPath: `diagrams/items/${safeKey}/sources/chart.py`,
        chapter: params.chapter ?? "",
        editedBy: "ai" as const,
        contentSha256: hash(spec.content),
        history: [],
        updatedAt: now,
      };
      await atomic(recordPath, json(record), null);
      const readmePath = path.join(itemDir, "README.md");
      const readme = [
        `# ${spec.title}（${safeKey}）`,
        "",
        `> **绘图基调（Tone）**：${spec.tone}`,
        "",
        `- **引擎（Engine）**：\`matplotlib\`（脚本驱动定量图）`,
        `- **参考样板（Pattern）**：\`${spec.patternId}\``,
        `- **脚本入口**：\`sources/chart.py\`（真实数据请写入 \`sources/data.json\`）`,
        `- **运行方式**：\`python -X utf8 sources/chart.py\` 自动生成 \`thumb.png\` 与 \`exports/figure.svg|pdf\``,
        "",
        "## 演进与改版记录",
        "",
        `- ${now.slice(0, 10)} 基于样板 \`${spec.patternId}\` 初始化定量数据图脚本`,
        "",
      ].join("\n");
      await atomic(readmePath, readme, null);
      created = {
        key: safeKey,
        engine: "matplotlib",
        record,
        scriptPath: `diagrams/items/${safeKey}/sources/chart.py`,
      };
    }
    return {
      ...spec,
      out: params.out,
      ...(created ? { created } : {}),
    };
  }

  const check = checkXml(spec.content, spec.theme, {
    profile: spec.profile,
    track: spec.track,
    targetWidthMm: spec.constraints.targetWidthMm,
  });

  if (params.key) {
    const created = await library(workspaceRoot, "create", {
      key: params.key,
      xml: spec.content,
      title: spec.title,
      diagramType: spec.diagramType,
      palette: spec.theme,
      tone: spec.tone,
      profile: spec.profile,
      track: spec.track,
      patternId: spec.patternId,
      layoutArchetype: spec.layoutArchetype,
      engine: "drawio",
      ...(params.chapter !== undefined ? { chapter: params.chapter } : {}),
      ...(params.group !== undefined ? { group: params.group } : {}),
      ...(params.supersedes !== undefined ? { supersedes: params.supersedes } : {}),
    });
    return {
      patternId: spec.patternId,
      engine: spec.engine,
      title: spec.title,
      tone: spec.tone,
      theme: spec.theme,
      profile: spec.profile,
      track: spec.track,
      layoutArchetype: spec.layoutArchetype,
      constraints: spec.constraints,
      creativeReminder: spec.creativeReminder,
      out: params.out,
      check,
      created,
    };
  }

  return {
    ...spec,
    out: params.out,
    check,
  };
}
