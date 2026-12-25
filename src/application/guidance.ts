import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { atomic, read, json, locked, within } from "../core/storage.js";
import { scopedCatalog } from "../cli/catalog.js";
import type { PluginGuidanceSnapshot, PluginMode } from "@dashbear/plugin-sdk";

const method = [
  "绘图台通过 1 个引导 MCP 工具 diagram_get_guidance 暴露原则与专题，全部建图、改图、变体、体检与渲染操作统一走 dashbear-diagram CLI（首次使用或版本变化先运行 cli.help 核对配套命令入口与完整参数，避免命中 PATH 旧版）。",
  "创作原则：先写一句读者要看懂的核心结论；产出未压缩可编辑 draw.io XML；采用色盲友好、高对比的少量语义色并辅以形状/线型/标签；约 75% 信息密度为试排参考；复杂主题尝试 3–5 种不同构图并保留候选变体。",
  "命令分组速查（精确列表见 cli.commands，参数查 schema <命令> --json）：读写查询 create / add / import / update / list / find / show / annotate / sync；变体 variant list / add / promote；体检与渲染 check / render；分组与色板 group * / palette *；引导 guide / schema。",
  "改已有图流程：先读该图目录 diagrams/items/<key>/README.md 与 record.json，并用 show --key <key> --json 核对已保存主图的 actualSha256、页和选区（页面提问不含画布未保存草稿）；将修改写入草稿后用 variant add --key <key> --name <名称> --file <草稿> --base-sha256 <读取时的actualSha256> --rationale <改动原因> 另存候选（自动记录至 variantSources 并追加 README.md 演进日志），提醒用户在「对照变体」检查并采用。按 entryIndex 选读专题。",
].join("\n\n");
const philosophy =
  method +
  "\n\n双轴产物工作区：单图绘制与改版直接以 diagrams/items/<key>/ 为定制化工作区（无需仅为此单图新建通用 Run）——先读 README.md 与 record.json，原始数据/绘图脚本/参考素材放 sources/，体检报告（check-latest.json）与栏宽目视评审截图放 reviews/，候选变体放 variants/，导出件放 exports/，收口更新 README.md 演进记录。仅在跨产物大实验、代码 Patch 或系统探索时才与通用 Run 联动，并在 record.json 的 linkedRuns 互记引用。";
const expertMethod =
  method +
  "\n\n专家工作区：可直接读写本课题 diagrams/（未关联 Run 也可工作），省略 --root；单图任务直接以 diagrams/items/<key>/ 作为产物工作区，源数据/脚本放 sources/，体检与目视记录放 reviews/，临时草稿放会话私有目录，收口更新 README.md，无需为此新建通用 Run。交付时提供实际路径与候选名。";
const instructions = [
  "仅写入工作区内 diagrams/ 受控路径；人工精修或外部修改过的主图不得静默覆盖或强行转正，必须另存变体。",
  "改图后须重新渲染导出并核对版本；未完成渲染与目视复核不得声称已目视验收。",
  "多页源图不适用自动单页导出，需要单页成品时先拆分再导出。",
  "在嵌入模式交付或引用某张科研图示时，优先通过主干 research_get_topic(topicId, link={type:\"plugin\", pluginId:\"diagram\", kind:\"diagram\", key:\"<key>\"}) 生成可点击产物链接，便于研究者在侧栏预览成品图或一键进绘图台编辑。",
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
            "省略 --root；草稿放会话私有目录，本课题 diagrams/ 与关联 Run 可直接读写，其余课题改动优先走 Patch；专家模式下 doctor 已禁用。",
            "人工精修或外部修改过的主图不得静默覆盖或强行转正，必须先核对 actualSha256 并另存变体。",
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
