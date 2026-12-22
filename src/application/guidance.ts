import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { atomic, read, json, locked, within } from "../core/storage.js";
import { scopedCatalog } from "../cli/catalog.js";
import type { PluginGuidanceSnapshot, PluginMode } from "@dashbear/plugin-sdk";

const method =
  "先写一句读者要看懂的结论。用未压缩 draw.io XML 保留可编辑结构。用色盲友好、高对比的少量语义色，颜色之外还有形状与标签。约 75% 是信息密度参考，留白要有分组作用。让流程和箭头引导视线，长解释回到图注。同一主题尝试 3–5 类真正不同的构图，保留备选后再取舍。人工图和外改图另存变体。按 entryIndex 选读专题。";
const philosophy =
  method + "长期图归工作区 diagrams/items/<key>/，过程取舍归当前任务。";
const expertMethod =
  method +
  "即使尚未关联 Run，也可直接读写本课题 diagrams/。CLI 自动在 diagrams/items/<key>/ 保存源图和导出件。交付时提供文件路径。";
const instructions = [
  "只写工作区内 diagrams 的受控路径。",
  "人工精修或外改图不得静默覆盖。",
  "未渲染不得声称已目视验收。",
];
const topics = [
  ["palette-and-semantics", "语义配色", "对照色位与文字背景", "配色", "对比度"],
  [
    "layout-and-density",
    "版面与密度",
    "用几何检查定位空白与拥挤",
    "重叠",
    "文字过长",
  ],
  ["diagram-archetypes", "论文图构型", "按论证目标选择构图", "选型", "构图"],
  ["drawio-xml-craft", "可编辑 XML", "节点、连线与格式陷阱", "断线", "XML"],
  [
    "workflow-paper-figure",
    "论文配图流程",
    "从需求拆解到人工接手",
    "交付",
    "变体",
  ],
];
const categories = ["method", "workflow"].map((id, i) => ({
  id,
  slug: id,
  title: i ? "配图流程" : "绘图方法",
  description: i ? "端到端剧本" : "按需使用的绘图经验",
  useWhen: i ? "准备论文插图" : "针对具体问题",
  taskTypes: [],
}));
const fields = z.object({
  entryId: z.string().min(1).optional(),
  isBootstrapPhilosophy: z.boolean().optional(),
  title: z.string().trim().min(1).optional(),
  content: z.string().trim().min(1).optional(),
  summary: z.string().optional(),
  categoryId: z.enum(["method", "workflow"]).optional(),
  triggers: z.array(z.string()).optional(),
  taskTypes: z.array(z.string()).optional(),
  status: z.enum(["active", "disabled", "archived"]).optional(),
});
type Edit = z.infer<typeof fields>;
type Store = { customPhilosophy?: string; overrides: Record<string, Edit> };
export const guideSchema = z.object({
  category: z.string().optional(),
  entryId: z.string().optional(),
});
function cliHelp(session: boolean) {
  const windows = process.platform === "win32";
  if (session) return windows
    ? 'node "$env:DASHBEAR_EXPERT_CLI" --help --json'
    : 'node "$DASHBEAR_EXPERT_CLI" --help --json';
  const file = fileURLToPath(new URL("../cli/main.js", import.meta.url));
  const quoted = file.replaceAll("'", windows ? "''" : "'\\''");
  return "node '" + quoted + "' --help --json";
}
const cliHint =
  "首次使用或版本变化时，运行 cli.help（--help --json）核对完整目录与示例。沿用配套入口，将末尾的 --help --json 换成 schema <命令> 查参数。PATH 同名程序可能来自另一版本。";
const cliGuideSchema = z.object({
  commands: z.array(z.string()),
  help: z.string(),
  hint: z.string(),
});
export const guideOutputSchema = z.looseObject({
  mode: z.enum(["bootstrap", "category", "entry"]),
  philosophy: z.string().optional(),
  entryIndex: z
    .array(
      z.looseObject({
        id: z.string(),
        title: z.string(),
        summary: z.string(),
        triggers: z.array(z.string()),
      }),
    )
    .optional(),
  instructions: z.array(z.string()).optional(),
  cli: cliGuideSchema.optional(),
  entries: z.array(z.looseObject({ id: z.string() })).optional(),
  entry: z.looseObject({ id: z.string() }).optional(),
});
const cliDiscovery = (expert: boolean, mode: PluginMode) => ({
  commands: scopedCatalog(expert).commands.map((c) => c.command),
  help: cliHelp(expert && (mode === "embedded" || !!process.env.DASHBEAR_EXPERT_CLI)),
  hint: cliHint,
});
const ids = topics.map((t) => t[0]);
// 管理端拿到完整快照，Agent 只拿启用项。预算在覆写落盘前验证，不截断用户内容。
export class Guidance {
  constructor(
    private mode: PluginMode = "embedded",
    private overridePath = process.env
      .DASHBEAR_DIAGRAM_GUIDANCE_OVERRIDES_PATH ??
      path.join(
        os.homedir(),
        ".dashbear",
        "guidance-overrides",
        "diagram.json",
      ),
    private expert = false,
  ) {}
  private async file() {
    const target = this.expert ? this.overridePath + ".expert.json" : this.overridePath;
    const { root, dir, base } = path.parse(path.resolve(target));
    return within(
      root,
      ...dir.slice(root.length).split(path.sep).filter(Boolean),
      base,
    );
  }
  private decode(raw: string | null): Store {
    return raw ? JSON.parse(raw) : { overrides: {} };
  }
  async snapshot(store?: Store) {
    const data = store ?? this.decode(await read(await this.file()));
    const builtinPhilosophy = this.expert ? expertMethod : philosophy;
    const entries = await Promise.all(
      [...new Set([...ids, ...Object.keys(data.overrides)])].map(async (id) => {
        const topic = topics.find((t) => t[0] === id),
          builtin = !!topic;
        const custom: Edit = Object.hasOwn(data.overrides, id)
          ? data.overrides[id]
          : {};
        const builtinContent = builtin
          ? await readFile(
              new URL("../../guidance/" + id + ".md", import.meta.url),
              "utf8",
            )
          : "";
        return {
          id,
          slug: id,
          fileName: id + ".md",
          categoryId:
            custom.categoryId ??
            (id.startsWith("workflow") ? "workflow" : "method"),
          title: custom.title ?? topic?.[1] ?? id,
          summary: custom.summary ?? topic?.[2] ?? "",
          triggers: custom.triggers ?? topic?.slice(3) ?? [],
          taskTypes: custom.taskTypes ?? [],
          stages: [],
          artifactTypes: [],
          prerequisites: [],
          acceptanceChecks: [],
          content: custom.content ?? builtinContent,
          builtinContent,
          builtin,
          overridden: builtin && Object.hasOwn(data.overrides, id),
          status: custom.status ?? "active",
        };
      }),
    );
    const snap = {
      pluginId: "diagram",
      pluginTitle: "绘图台",
      bootstrapTool:
        this.mode === "embedded"
          ? 'diagram_get_guidance(category="bootstrap")'
          : "dashbear-diagram guide bootstrap --json",
      philosophy: data.customPhilosophy ?? builtinPhilosophy,
      builtinPhilosophy,
      customPhilosophy: data.customPhilosophy,
      philosophyOverridden: !!data.customPhilosophy,
      instructions: this.expert
        ? [
            "省略 --root。草稿放在会话私有目录。可在多个关联 Run 内直接工作，其余改动优先使用 Patch。",
            ...instructions.slice(1),
          ]
        : instructions,
      categories,
      entries,
    };
    this.index(snap);
    return snap satisfies PluginGuidanceSnapshot;
  }
  private index(s: Awaited<ReturnType<Guidance["snapshot"]>>) {
    const index = s.entries
      .filter((t) => t.status === "active")
      .map(({ id, title, summary, triggers }) => ({
        id,
        title,
        summary,
        triggers,
      }));
    if (s.philosophy.length > 2500 || JSON.stringify(index).length > 2000)
      throw Error(
        "超出指导预算，哲学限 2500 字符，目录限 2000 字符，请精简摘要或触发词",
      );
    return index;
  }
  async query({
    category = "bootstrap",
    entryId,
  }: z.infer<typeof guideSchema>) {
    const s = await this.snapshot();
    if (category === "bootstrap" && !entryId)
      return {
        mode: "bootstrap",
        philosophy: s.philosophy,
        entryIndex: this.index(s),
        instructions: s.instructions,
        cli: cliDiscovery(this.expert, this.mode),
      };
    const entries = s.entries
      .filter((e) => e.status === "active")
      .map(({ builtinContent, ...e }) => e);
    if (
      !entryId &&
      (category === "all" || categories.some((c) => c.id === category))
    )
      return {
        mode: "category",
        entries: entries.filter(
          (e) => category === "all" || e.categoryId === category,
        ),
      };
    const entry = entries.find((e) => e.id === (entryId ?? category));
    if (!entry) throw Error("指导条目不存在或已停用");
    return { mode: "entry", entry };
  }
  async edit(payload: unknown, reset = false) {
    const update = fields.parse(payload),
      file = await this.file();
    return locked(file + ".lock", async () => {
      const raw = await read(file),
        store = this.decode(raw);
      if (update.isBootstrapPhilosophy || update.entryId === "__philosophy__") {
        if (reset) delete store.customPhilosophy;
        else store.customPhilosophy = z.string().min(1).parse(update.content);
      } else {
        const id = update.entryId ?? "personal-" + randomUUID();
        if (
          update.entryId &&
          !ids.includes(id) &&
          !Object.hasOwn(store.overrides, id)
        )
          throw Error("未知指导条目");
        if (reset) {
          if (!update.entryId) throw Error("缺少条目 ID");
          delete store.overrides[id];
        } else {
          if (!update.entryId && (!update.title || !update.content))
            throw Error("新经验需要标题与正文");
          store.overrides[id] = { ...store.overrides[id], ...update };
        }
      }
      const snap = await this.snapshot(store);
      await atomic(file, json(store), raw);
      return snap;
    });
  }
}
