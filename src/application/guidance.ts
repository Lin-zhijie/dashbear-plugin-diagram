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
  "绘图台通过唯一引导 MCP 工具 diagram_get_guidance 暴露原则与 9 篇专题，全部建图、模板、编译、原语、补丁、门禁、评审与渲染操作统一走 dashbear-diagram CLI（首次使用或版本变化先跑 cli.help 核对配套入口，参数查 schema <命令> --json）。",
  "一图一精灵（Tone 前置）与 8×3 分型：动笔前必先立 1 句核心图注与 1 句独一无二的「绘图基调（tone，20–50 字，同时钉死①配色基调②结构隐喻③架构/流水动线④唯一视觉焦点）」，经 create --tone / template init --tone / spec.ir.json 落盘，严禁两图共用模板腔。按图类显式选 --profile（flowchart/architecture/microarch/mechanism/timeline/roadmap/comparison/model）与发表赛道 --track（proposal-clean/paper-arch/journal-mechanism），差异化施规绝不一刀切。",
  "反思前置 · 绘前五戒：①戒文字墙（叶节点短词 ≤8–14 字，禁整句、>2 条 bullet 墙与顶栏 Banner/胶囊，解释进图题）；②戒彩虹卡与糖果风（80–90% 素白/极浅灰，有彩填色 ≤3 色；重点研发/重大工程申报书禁嫩绿/粉底/荧光黄/亮紫/亮橙/大圆角气泡，主干用纯白+炭黑冷灰+公务深蓝，深红仅作边框/红线；microarch 允功能域四色守恒）；③戒伪容器与纯圆角矩形堆砌（过 Container Test，域框必用 container=1 真嵌套 ≤3 层）；④戒蚂蚁字（论文 89/183mm 保等效字号 ≥6pt；申报书 Word 160mm 画布收紧 760–960px、字号 14–16px，保 ≥8.0pt，<7pt 报错）；⑤保留 35%–60% 呼吸留白并过 3 秒扫读与文字剥离双测。",
  "软装零浪费黄金链路（别从零手拼 <mxCell>）：①脚手架起步：template list → template init --template <id> --theme <id> --tone \"...\"；复杂拓扑写 sources/spec.ir.json → compile --ir 自动布局；微结构用 primitive list / primitive emit（13 种标准原语）；②严检门禁：check --file <f> --profile <p> --track <t> --target-width-mm <89|160|183> --strict --json 全绿才入库；③双态目视与有界精修：render <key> --formats png,svg,pdf --grayscale --target-width-mm <mm> → 四维打分 + 双测 + review record 留档；微调优先 patch 按 cellId 局部改，自动精修硬止停 ≤3 轮。",
  "改已有图保护：先读 diagrams/items/<key>/README.md 与 record.json，并用 show --key <key> --json 核对磁盘主图 actualSha256（页面提问不含未保存草稿）；修改写草稿后用 variant add --key <key> --name <名> --file <草稿> --base-sha256 <sha> --rationale <原因> 另存候选，提醒研究者在「对照变体」核验采用。按 entryIndex 选读 9 篇专题。",
].join("\n\n");
const philosophy =
  method +
  "\n\n双轴产物工作区：单图绘制与改版直接以 diagrams/items/<key>/ 为定制化工作区（无需仅为此单图新建通用 Run）——先读 README.md 与 record.json，IR 蓝图/数据/脚本放 sources/，体检报告（check-latest.json）与栏宽/灰度目视评审放 reviews/，候选变体放 variants/，导出件放 exports/，收口更新 README.md 演进记录。仅在跨产物综合行动或代码 Patch 时联动通用 Run 并互记 linkedRuns。";
const expertMethod =
  method +
  "\n\n专家工作区：可直接读写本课题 diagrams/（未关联 Run 也可工作），省略 --root；单图任务直接以 diagrams/items/<key>/ 为产物工作区，IR 蓝图/脚本放 sources/，体检与目视记录放 reviews/，临时草稿放会话私有目录，收口更新 README.md，无需新建通用 Run。交付时写明 tone、实际路径、候选名与验收依据。";
const instructions = [
  "仅写入工作区内 diagrams/ 受控路径；人工精修或外部修改过的主图不得静默覆盖或强行转正，必须另存变体。",
  "每张图动笔前必立专属 tone，优先用 template init / compile --ir / primitive emit 起步；须过 check --strict 并完成目标栏宽与灰度双态目视复核（自动精修硬止停 ≤3 轮），未渲染不得声称已目视验收。",
  "多页源图不适用自动单页导出，需要单页成品时先拆分再导出。",
  "在嵌入模式交付或引用某张科研图示时，优先通过主干 research_get_topic(topicId, link={type:\"plugin\", pluginId:\"diagram\", kind:\"diagram\", key:\"<key>\"}) 生成可点击产物链接，便于研究者在侧栏预览成品图或一键进绘图台编辑。",
];
const topics = [
  [
    "visual-tracks-and-tone",
    "基调与视觉赛道",
    "一图一精灵tone仪式与三轨选型",
    "基调",
    "tone",
    "赛道",
  ],
  [
    "profile-constraints",
    "八类图约束矩阵",
    "8图类×3赛道差异化阈值与防撞墙",
    "流程图",
    "微架构",
    "profile",
  ],
  [
    "anti-text-wall",
    "绘前五戒反文字墙",
    "首轮翻车尸检、五戒红线与减字法",
    "文字墙",
    "字数",
    "五戒",
  ],
  [
    "visual-hierarchy-and-primitives",
    "动线与软装原语",
    "三层视觉层级与13种微结构原语",
    "原语",
    "总线",
    "微结构",
  ],
  [
    "diagram-archetypes",
    "构型模板与IR蓝图",
    "10套骨架模板选型与IR编译范例",
    "模板",
    "构图",
    "IR",
  ],
  [
    "palette-and-semantics",
    "主题色槽与灰度",
    "Theme v2双层色槽、9色板与重点研发严肃配色",
    "配色",
    "主题",
    "严肃",
  ],
  [
    "layout-and-density",
    "留白嵌套与字号",
    "35-60%留白、真嵌套与160mm≥8pt字号",
    "留白",
    "重叠",
    "字号",
  ],
  [
    "drawio-xml-craft",
    "可编辑XML与补丁",
    "未压缩XML、container=1与局部patch",
    "XML",
    "断线",
    "patch",
  ],
  [
    "workflow-paper-figure",
    "首轮成图验收剧本",
    "tone→编译→门禁→双态渲染→3轮止停",
    "交付",
    "变体",
    "验收",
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
