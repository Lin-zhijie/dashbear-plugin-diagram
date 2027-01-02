import path from "node:path";
import { guidancePath } from "@dashbear/user-data";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { atomic, read, json, locked, within } from "../core/storage.js";
import { hostCommands, hostPrefix } from "../cli/prefix.js";
import { scopedCatalog } from "../cli/catalog.js";
import type { PluginGuidanceSnapshot, PluginMode } from "@dashbear/plugin-sdk";

const method = [
  "绘图插件提供 6 篇跨场景通用绘图经验，并内置独立「三维绘图样板库（5 大写作场景 × 功能小类 × 8 种风格）」；全部建图、查样板、原语、编译、补丁、门禁、评审与渲染统一走 dashbear-diagram CLI（首次使用或版本变化先跑 cli.help，参数查 schema <命令> --json）。",
  "自主判断与样板路由（严禁照抄外壳）：动笔前先自行判断「写作场景（sci-paper / key-rd-grant / nsfc-grant / thesis-ppt / tech-survey）× 功能小类 × 表现风格」，按需运行 dashbear-diagram pattern list / search / show 读取该类的专属提示词、可执行约束（字号/栏宽/色系/诚信）与构图启发；随后立 1 句独一无二的「一图一精灵」tone（20–50 字），优先吸收神韵独立创作，若用 pattern init 起步也必须按真实内容深度重构，绝不做填空题。",
  "通用审美宪法：反文字墙（叶节点短词 ≤8–14 字，禁整句与大段铺贴，用图元代替文字）、三层视觉层级（唯一焦点 10–20%、主骨架 40–50%、背景退后）、保 35%–60% 呼吸留白、素底少色与灰度无损可读、按目标栏宽严防蚂蚁字（论文 89/183mm ≥6pt，Word 申报书 160mm ≥8pt，答辩 PPT ≥12pt）。",
  "通用双引擎工艺与诚信三轨：概念架构图输出可编辑未压缩 draw.io XML（真嵌套 container=1、含 <br/> 必开 html=1、嵌图无分号 image=data:image/png,<base64> + aspect=fixed、善用 primitive emit / compile --ir / patch）；定量实验图走 matplotlib 统一纳入 diagrams/items/<key>/。公开原图注明出处，3D 概念图显式标注「概念示意」，自有实拍留 photo-slot 绝不造假。",
  "门禁验收与版本治理：入库前必过 check --strict（自动叠加样板约束）+ render --grayscale --target-width-mm <mm> 双态目视 + review record（硬止停 ≤3 轮）；改已有图先核对 actualSha256 走 variant add，不静默覆盖人工精修或已验收主图；另建新 key 用 --supersedes 串版本链，废弃图用 archive 收纳。按 entryIndex 选读 6 篇通用专题。",
].join("\n\n");
const philosophy =
  method +
  "\n\n产物工作区：单图绘制与改版直接围绕 diagrams/items/<key>/ 展开（sources/ 放 IR/数据/脚本，reviews/ 放体检与目视记录，variants/ 放变体，exports/ 放导出件，收口更新 README.md），无需仅为此单图新建通用 Run。";
const expertMethod =
  method +
  "\n\n专家工作区：可直接读写本课题 diagrams/，省略 --root；单图直接以 diagrams/items/<key>/ 为产物工作区，临时草稿放会话私有目录，收口更新 README.md。交付时写明选用样板/原创思路、tone、实际路径与验收依据。";
const instructions = [
  "仅写入工作区内 diagrams/ 受控路径；人工精修、外部修改或已通过目视验收的主图不得静默覆盖，必须先核对 actualSha256 并另存变体；新版本另建 key 时必用 --supersedes 串联版本链并填 --group / --chapter，废弃草图用 dashbear-diagram archive 归档。",
  "每张图动笔前先自主判断场景/小类/风格并按需查 pattern list/show，立专属 tone 后独立创作或深度重构；须过 check --strict 并完成目标栏宽与灰度双态目视复核（自动精修硬止停 ≤3 轮），未渲染不得声称已目视验收。",
  "多页源图不适用自动单页导出，需要单页成品时先拆分再导出。",
];
const topicLinkInstruction =
  "交付或引用某张科研图示时，优先通过主干 research_get_topic(topicId, link={type:\"plugin\", pluginId:\"diagram\", kind:\"diagram\", key:\"<key>\"}) 生成可点击产物链接，便于研究者在侧栏预览或一键打开「绘图」继续编辑。";
const topics = [
  [
    "general-anti-text-wall",
    "反文字墙与图文分工",
    "避免大量字数铺贴、减字三步法与文字剥离测试",
    "文字墙",
    "字数",
    "精炼",
  ],
  [
    "general-visual-hierarchy",
    "视觉层级留白与栏宽",
    "3秒扫读、三层焦点、35-60%留白、灰度与缩印字号",
    "留白",
    "层级",
    "字号",
  ],
  [
    "general-tone-and-originality",
    "自主样板路由与原创",
    "场景×小类×风格判断、查样板库、一图一精灵tone与反照抄",
    "样板",
    "tone",
    "原创",
  ],
  [
    "general-primitives-and-craft",
    "双引擎工艺与软装原语",
    "draw.io真嵌套/html=1/无分号dataURI、17原语与matplotlib",
    "原语",
    "XML",
    "工艺",
  ],
  [
    "general-academic-integrity",
    "学术诚信与实物三轨",
    "公开图注明出处、3D标概念示意、自有实拍留photo-slot",
    "诚信",
    "实拍",
    "出处",
  ],
  [
    "general-review-workflow",
    "门禁目视验收与版本",
    "check门禁、双态渲染、3轮止停、变体保护与版本链",
    "验收",
    "变体",
    "门禁",
  ],
];
const LEGACY_ENTRY_ALIASES: Record<string, string> = {
  "anti-text-wall": "general-anti-text-wall",
  "layout-and-density": "general-visual-hierarchy",
  "palette-and-semantics": "general-visual-hierarchy",
  "profile-constraints": "general-tone-and-originality",
  "visual-tracks-and-tone": "general-tone-and-originality",
  "diagram-archetypes": "general-tone-and-originality",
  "visual-hierarchy-and-primitives": "general-primitives-and-craft",
  "drawio-xml-craft": "general-primitives-and-craft",
  "exhibition-and-real-assets": "general-academic-integrity",
  "workflow-paper-figure": "general-review-workflow",
};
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
  help: mode === "embedded"
    ? hostPrefix + " --help --json"
    : cliHelp(expert && !!process.env.DASHBEAR_EXPERT_CLI),
  hint: mode === "embedded"
    ? '用 dashbear tool diagram_get_guidance - 读专题，标准输入传入 {"entryId":"<ID>"}。' +
      "首次使用或版本变化时，运行 cli.help（--help --json）核对配套命令目录与示例。用 " + hostPrefix + " schema variant add --json 查参数。"
    : cliHint,
});
const ids = topics.map((t) => t[0]);
// 管理端拿到完整快照，Agent 只拿启用项。预算在覆写落盘前验证，不截断用户内容。
export class Guidance {
  constructor(
    private mode: PluginMode = "embedded",
    private overridePath = guidancePath("diagram"),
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
    const render = this.mode === "embedded" ? hostCommands : (text: string) => text;
    const builtinPhilosophy = render(this.expert ? expertMethod : philosophy);
    const entries = await Promise.all(
      [...new Set([...ids, ...Object.keys(data.overrides)])].map(async (id) => {
        const topic = topics.find((t) => t[0] === id),
          builtin = !!topic;
        const custom: Edit = Object.hasOwn(data.overrides, id)
          ? data.overrides[id]
          : {};
        const builtinContent = builtin
          ? render(await readFile(
              new URL("../../guidance/" + id + ".md", import.meta.url),
              "utf8",
            ))
          : "";
        return {
          id,
          slug: id,
          fileName: id + ".md",
          categoryId:
            custom.categoryId ??
            (id.startsWith("workflow") || id === "general-review-workflow"
              ? "workflow"
              : "method"),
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
      pluginTitle: "绘图",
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
            topicLinkInstruction,
          ]
        : this.mode === "embedded" ? [...instructions.map(render), topicLinkInstruction] : instructions,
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
    const requested = entryId ?? category;
    const resolvedId = requested
      ? (LEGACY_ENTRY_ALIASES[requested] ?? requested)
      : requested;
    const entry = entries.find((e) => e.id === resolvedId);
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
