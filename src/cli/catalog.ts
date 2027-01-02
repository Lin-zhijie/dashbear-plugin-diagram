import { z } from "zod";
import { kind } from "../application/library.js";
import { PROFILES } from "../core/diagram-check.js";
import { TRACKS } from "../core/palettes.js";
import { segment } from "../core/storage.js";
import type { CliCatalog } from "@dashbear/plugin-sdk";

const text = z.string().trim().min(1),
  key = text.describe("稳定图示标识"),
  file = text.describe("UTF-8 未压缩 XML 文件");
const group = text.describe("分组名"),
  name = text.describe("变体名"),
  palette = text.describe("主题 / 色板 ID");
const profileEnum = z
  .enum([...PROFILES, "flow", "structure"])
  .describe("科研图类 profile（8 精细分型 + flow/structure 兼容别名）");
const trackEnum = z
  .enum(TRACKS)
  .describe("发表视觉赛道（proposal-clean | paper-arch | journal-mechanism）");
const edit = {
  chapter: z.string().optional(),
  title: text.optional(),
  diagramType: kind.optional(),
  palette: palette.optional(),
  note: z.string().optional(),
  tone: z.string().optional().describe("一句话绘图基调（一图一精灵）"),
  profile: profileEnum.optional(),
  track: trackEnum.optional(),
  patternId: z
    .string()
    .optional()
    .describe("参考三维样板 ID（如 sci-paper/hardware-microarch/journal-layered）"),
  layoutArchetype: z.string().optional().describe("构图原型标签（供 audit-deck 跨图防撞）"),
  series: z.string().optional().describe("批次或版本系列名（如 v4-展厅定稿）"),
  supersedes: z
    .string()
    .optional()
    .describe("替代/升级自哪张旧图的 key（画廊自动折叠旧代形成版本演进链；空串解除关联）"),
  archived: z.boolean().optional().describe("是否归档移出主画廊（不删文件、不断引用）"),
};
const force = z.boolean().optional().describe("先备份并记录历史再替换");
const save = {
  key,
  file,
  ...edit,
  group: group.optional(),
  expect: text.optional(),
  baseSha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional()
    .describe("乐观锁：覆写已验收主图时必须匹配当前 actualSha256"),
  fallbackVariant: name
    .optional()
    .describe("若主图已验收保护，自动降级保存为该名称的候选变体而不报错"),
  force,
};
const filter = {
  group: group.optional(),
  diagramType: kind.optional(),
  query: text.optional(),
};
const common = {
  root: text
    .optional()
    .describe("工作区，专家默认使用当前课题，独立使用默认当前目录"),
  json: z.boolean().optional().describe("机器可读输出"),
  help: z.boolean().optional(),
};
function cmd(title: string, shape: z.ZodRawShape, example = "") {
  return { title, schema: z.strictObject({ ...common, ...shape }), example };
}
// 操作参数在这里定义一次，目录、帮助、运行时解析与 UI 动作复用。
export const commands: Record<string, ReturnType<typeof cmd>> = {
  guide: cmd(
    "读取绘图指导",
    { category: text.optional(), entryId: text.optional() },
    "bootstrap",
  ),
  doctor: cmd("检查引导命令与浏览器依赖", {}),
  schema: cmd("查看命令参数", { command: text }, "variant add"),
  create: cmd("新建源图", save, "--key fig1 --file main.drawio"),
  add: cmd("收录已有图", save, "--key fig1 --file main.drawio"),
  import: cmd("以副本导入图", save, "--key fig1 --file main.drawio"),
  update: cmd(
    "更新或写入备选",
    { ...save, variant: name.optional() },
    "--key fig1 --file main.drawio",
  ),
  patch: cmd(
    "按 cellId 增量局部修图",
    {
      key,
      ops: text.describe("PatchOp JSON 数组字符串或 JSON 文件路径"),
      baseSha256: z
        .string()
        .regex(/^[a-f0-9]{64}$/)
        .optional()
        .describe("乐观锁：源图 actualSha256"),
      variant: name.optional().describe("写入变体而非覆盖主图"),
      force,
    },
    "--key fig1 --ops patch.json",
  ),
  check: cmd(
    "按图类差异化硬门禁体检并统计课题分布",
    {
      key: key.optional(),
      file: file.optional(),
      palette: palette.optional(),
      profile: profileEnum.optional(),
      track: trackEnum.optional(),
      targetWidthMm: z
        .number()
        .positive()
        .optional()
        .describe("目标排版栏宽 mm（89 单栏 / 160 A4 通栏 / 183 双栏）"),
      strict: z
        .boolean()
        .optional()
        .describe("严格门禁模式：gate=fail 时退出码为 2"),
    },
    "--key fig1 --strict",
  ),
  "audit-deck": cmd(
    "跨图系列防撞体检（检测连续构图原型或主题色板同质化）",
    {
      group: group.optional().describe("按分组过滤"),
      chapter: z.string().optional().describe("按章节关键字过滤"),
      maxConsecutive: z
        .number()
        .int()
        .min(2)
        .max(10)
        .optional()
        .describe("触发连续同质告警的阈值（默认 3）"),
    },
    "--max-consecutive 3",
  ),
  "asset crop-pdf": cmd(
    "从公开论文/白皮书 PDF 裁剪 300 DPI 高清 PNG 并登记溯源清单",
    {
      pdf: text.describe("源 PDF 文件路径"),
      page: z.number().int().min(1).optional().describe("1-based 页码（默认 1）"),
      rect: text
        .optional()
        .describe("裁剪区域 x0,y0,x1,y1（0-1 归一化比例或 PDF pt 坐标）"),
      dpi: z.number().int().min(72).max(600).optional().describe("输出 DPI（默认 300）"),
      out: text.optional().describe("输出 PNG 路径（提供 --key 时可省略）"),
      key: key.optional().describe("关联图示标识，自动写入 sources/assets-manifest.json"),
      sourceNote: z.string().optional().describe("公开出处/论文年份说明"),
    },
    "--pdf paper.pdf --page 1 --dpi 300 --out fig.png",
  ),
  "asset embed-pack": cmd(
    "将位图优化压缩为 <1.8 MB 的无分号 draw.io data-URI 样式串（自动锁 aspect=fixed）",
    {
      image: text.describe("源图片文件路径（PNG/JPG/WEBP）"),
      maxWidth: z.number().int().min(200).max(4000).optional().describe("最大像素宽（默认 1800）"),
      key: key.optional().describe("关联图示标识，自动登记 sources/assets-manifest.json"),
      sourceNote: z.string().optional().describe("出处或说明"),
      outStyleFile: text.optional().describe("可选：将 draw.io style 串写出到文件"),
    },
    "--image figure.png",
  ),
  list: cmd("列出图示", filter),
  find: cmd("按关键词搜索", { ...filter, query: text }, "--query fig"),
  show: cmd("读取源图和体检", { key }, "--key fig1"),
  sync: cmd("按磁盘重建索引", {}),
  annotate: cmd("修改图示元数据（支持章节、版本链与归档）", { key, ...edit, group: group.optional() }, "--key fig1 --note draft"),
  archive: cmd("归档图示移出主画廊（不删文件、不断文稿引用）", { key }, "--key old-fig1"),
  unarchive: cmd("取消归档，恢复图示至主画廊", { key }, "--key old-fig1"),
  "pattern list": cmd(
    "浏览三维绘图样板库（写作场景 × 功能小类 × 表现风格）",
    {
      scene: text
        .optional()
        .describe("写作场景：sci-paper | key-rd-grant | nsfc-grant | thesis-ppt | tech-survey"),
      category: text.optional().describe("功能小类 ID（如 overall-panorama / system-arch）"),
      style: text
        .optional()
        .describe("表现风格：topconf-mono | journal-layered | solemn-blueprint | exhibition-real | survey-mosaic | anchor-hybrid | clean-flow | pub-chart"),
      engine: z.enum(["drawio", "matplotlib"]).optional().describe("引擎类型过滤"),
      profile: profileEnum.optional(),
    },
    "--scene key-rd-grant",
  ),
  "pattern search": cmd(
    "按关键词检索三维绘图样板库",
    {
      query: text.describe("关键词（如 重点研发 展厅 / 芯片 微架构 / 国自然 路线）"),
      scene: text.optional(),
      style: text.optional(),
      engine: z.enum(["drawio", "matplotlib"]).optional(),
    },
    '--query 展厅',
  ),
  "pattern show": cmd(
    "读取指定样板的专属提示词、可执行约束与骨架详情",
    {
      id: text.describe("样板 ID（<scene>/<category>/<style>）"),
      includeTemplate: z.boolean().optional().describe("是否一并返回完整模板源码"),
    },
    "--id key-rd-grant/overall-panorama/exhibition-real",
  ),
  "pattern init": cmd(
    "基于样板初始化可编辑图示或定量图表脚本（请按真实内容深度重构，勿照抄）",
    {
      id: text.describe("样板 ID（<scene>/<category>/<style>）"),
      key: key.optional().describe("直接入库建图时的稳定图示标识"),
      title: text.optional().describe("图示标题"),
      tone: z.string().optional().describe("一句话绘图基调（一图一精灵）"),
      theme: palette.optional().describe("覆盖推荐主题 ID"),
      profile: profileEnum.optional(),
      track: trackEnum.optional(),
      chapter: z.string().optional().describe("所属章节"),
      group: group.optional().describe("所属集合/分组名"),
      supersedes: z.string().optional().describe("替代/升级自哪张旧图的 key"),
      out: text.optional().describe("写出到指定文件路径（.drawio 或 .py）"),
    },
    "--id sci-paper/system-arch/journal-layered --key fig-arch",
  ),
  "template list": cmd("列出科研骨架模板", {
    profile: profileEnum.optional(),
  }),
  "template init": cmd(
    "从科研骨架模板初始化可编辑 draw.io",
    {
      template: text.describe("模板 ID"),
      theme: palette.optional().describe("ThemeSpec v2 主题 ID"),
      tone: z.string().optional().describe("一句话绘图基调"),
      profile: profileEnum.optional(),
      track: trackEnum.optional(),
      out: text.optional().describe("写出到指定 .drawio 文件路径"),
      key: key.optional().describe("直接入库建图时的稳定图示标识"),
      title: text.optional().describe("图示标题"),
      chapter: z.string().optional().describe("所属论文章节"),
      group: group.optional().describe("所属集合/分组名（不存在时自动创建）"),
      supersedes: z.string().optional().describe("替代/升级自哪张旧图的 key"),
    },
    "--template hardware-bus-microarch --theme paper-arch",
  ),
  "primitive list": cmd("列出可编辑科研软装原语", {
    category: text.optional().describe("按类别过滤：flow|hardware|structure|mechanism|annotation"),
  }),
  "primitive emit": cmd(
    "生成单个科研软装原语 XML",
    {
      name: text.describe("原语名称（如 blockArrow / systemBus / microGrid）"),
      theme: palette.optional().describe("主题 ID"),
      label: z.string().optional().describe("主标签文字"),
      params: z.string().optional().describe("JSON 格式扩展参数"),
      out: text.optional().describe("可选输出文件路径"),
      fragment: z.boolean().optional().describe("仅输出 mxCell 片段而非完整 mxfile"),
    },
    "--name blockArrow --theme proposal-clean",
  ),
  compile: cmd(
    "将 DiagramIR v1 经 ELK/专用布局引擎编译为可编辑 draw.io",
    {
      ir: text.describe("DiagramIR v1 JSON 文件路径或内联 JSON"),
      out: text.optional().describe("输出 .drawio 文件路径"),
      engine: z
        .enum([
          "auto",
          "elk",
          "elk-layered",
          "band-stack",
          "bus-microarch",
          "mirror-compare",
        ])
        .optional()
        .describe("布局引擎选择"),
      strictBudget: z.boolean().optional().describe("字数超预算时直接中止编译"),
    },
    "--ir spec.ir.json --out draft.drawio",
  ),
  "variant list": cmd("列出变体", { key }, "--key fig1"),
  "variant add": cmd(
    "排他保存变体",
    {
      key,
      file,
      name,
      baseSha256: z
        .string()
        .regex(/^[a-f0-9]{64}$/)
        .optional()
        .describe("候选所依据的源图 actualSha256，主图变化后只供对照"),
      rationale: text
        .optional()
        .describe("本次改版原因，记录到 variantSources 并追加至 README.md"),
    },
    "--key fig1 --name v2 --file alt.drawio",
  ),
  "variant promote": cmd(
    "从变体恢复主图",
    { key, name, force, expect: text.optional() },
    "--key fig1 --name v2",
  ),
  "group list": cmd("列出分组/集合", {}),
  "group create": cmd(
    "新增集合或按类型的智能组",
    { group, diagramType: kind.optional() },
    "--group paper",
  ),
  "group delete": cmd("删除空或手动集合（不删图示）", { group }, "--group paper"),
  "group add": cmd("加入集合（不存在时自动创建）", { group, key }, "--group paper --key fig1"),
  "group remove": cmd(
    "移除组内关联",
    { group, key },
    "--group paper --key fig1",
  ),
  "palette list": cmd("列出学术配色与 Theme v2 主题", {}),
  "palette show": cmd("查看色位与语义 Token", { palette: palette.optional() }),
  "palette set": cmd(
    "设置新图默认色板",
    { palette },
    "--palette paper-arch",
  ),
  render: cmd(
    "离线生成 PNG、SVG、PDF 及灰度/栏宽评审图",
    {
      key: key.optional(),
      formats: text.optional().describe("png,svg,pdf 的逗号分隔子集"),
      variant: name.optional(),
      allStale: z.boolean().optional().describe("批量补齐缺失和过期导出"),
      grayscale: z.boolean().optional().describe("同步输出灰度核验 PNG 至 reviews/"),
      targetWidthMm: z
        .number()
        .positive()
        .optional()
        .describe("按目标栏宽 mm 300 DPI 缩印核验图至 reviews/"),
    },
    "fig1 --formats png,svg,pdf",
  ),
  "review record": cmd(
    "记录 PaperBanana 四维目视评审与双测结论",
    {
      key,
      faithfulness: z.number().min(1).max(5).describe("忠实度 1-5"),
      conciseness: z.number().min(1).max(5).describe("简洁度 1-5"),
      readability: z.number().min(1).max(5).describe("可读性 1-5"),
      aesthetics: z.number().min(1).max(5).describe("美学一致性 1-5"),
      threeSecondScan: z.boolean().optional().describe("3 秒扫读测试通过"),
      textStripTest: z.boolean().optional().describe("文字剥离测试通过"),
      grayscaleCheck: z.boolean().optional().describe("灰度可读核验通过"),
      round: z.number().int().min(1).max(10).optional().describe("当前评审轮次（建议 T<=3）"),
      reviewer: z.enum(["agent-self", "vlm-critic", "human"]).optional(),
      verdict: z.enum(["approve", "revise"]).optional(),
      notes: z.string().optional(),
      actionItems: z.string().optional().describe("待修项 JSON 数组或分号分隔列表"),
    },
    "--key fig1 --faithfulness 5 --conciseness 4 --readability 5 --aesthetics 4",
  ),
  "review show": cmd("查看图示视觉评审记录", { key }, "--key fig1"),
};
export const hasCommand = (name: string) => Object.hasOwn(commands, name);
export function schemaFor(name: string) {
  if (!hasCommand(name)) throw Error("未知命令 " + name);
  return z.toJSONSchema(commands[name].schema, { io: "input" });
}
export const catalog: CliCatalog = {
  schemaVersion: 1,
  commands: Object.entries(commands).map(([command, { title, example }]) => {
    const schema = schemaFor(command);
    const flags = Object.entries(schema.properties!).map(([field, prop]) => {
      const p = prop as z.core.JSONSchema.BaseSchema;
      return {
        name: "--" + field.replace(/[A-Z]/g, (s) => "-" + s.toLowerCase()),
        type: String(p.type),
        required: schema.required?.includes(field) ?? false,
        description: p.description ?? (p.enum?.join(" | ") || field),
      };
    });
    return {
      command,
      title,
      description: title,
      examples: [
        ["dashbear-diagram", command, example, "--json"]
          .filter(Boolean)
          .join(" "),
      ],
      flags,
    };
  }),
};
// 专家模式沿用同一目录，仅隐藏明确禁止执行的命令。
const expertBlocked = new Set(["doctor"]);
export function scopedCatalog(expert = false): CliCatalog {
  return expert
    ? {
        ...catalog,
        commands: catalog.commands.filter(
          (c) => !expertBlocked.has(c.command),
        ),
      }
    : catalog;
}
export function parseArgs(argv: string[]) {
  // 第一段只选命令，第二段按该命令的 JSON Schema 解析选项。
  const args = argv.slice();
  if (!args.length) args.push("--help");
  if (args[0].startsWith("--")) {
    if (!args.includes("--help")) throw Error("请先指定命令");
    args.unshift("list");
  }
  let command = args.shift()!;
  if (hasCommand(command + " " + args[0])) command += " " + args.shift();
  const spec = catalog.commands.find((c) => c.command === command);
  if (!spec) throw Error("未知命令 " + command);
  const out: Record<string, unknown> = {},
    pos: string[] = [];
  while (args.length) {
    const token = args.shift()!;
    if (!token.startsWith("--")) {
      pos.push(token);
      continue;
    }
    const [raw, ...tail] = token.split("="),
      neg = raw.startsWith("--no-");
    const flag = spec.flags.find(
      (f) => f.name === (neg ? "--" + raw.slice(5) : raw),
    );
    if (!flag) throw Error("未知参数 " + raw);
    const field = flag.name
      .slice(2)
      .replace(/-([a-z])/g, (_, s) => s.toUpperCase());
    if (Object.hasOwn(out, field)) throw Error("参数重复 " + raw);
    if (flag.type === "boolean") {
      const value = tail.length ? tail.join("=") : neg ? "false" : "true";
      if ((neg && tail.length) || !["true", "false"].includes(value))
        throw Error("布尔参数错误 " + raw);
      out[field] = value === "true";
    } else {
      if (neg || (!tail.length && args[0]?.startsWith("--")))
        throw Error("参数缺值 " + raw);
      const v = tail.length ? tail.join("=") : args.shift();
      out[field] =
        flag.type === "number" || flag.type === "integer" ? Number(v) : v;
    }
  }
  if (out.help) return { command, flags: out };
  if (command === "render" && pos.length) {
    if (out.key) throw Error("重复的 key");
    out.key = pos.shift();
  }
  if (command === "schema" && pos.length) out.command = pos.splice(0).join(" ");
  if (command === "guide" && pos.length) {
    if (pos[0] === "entry") {
      pos.shift();
      out.entryId = segment(pos.shift() ?? "");
    } else out.category = pos.shift();
  }
  if (pos.length) throw Error("多余位置参数 " + pos.join(" "));
  return {
    command,
    flags: commands[command].schema.parse(out) as Record<string, unknown>,
  };
}
export function checkGuidance(texts: string[], table = catalog) {
  const names = new Set(table.commands.map((c) => c.command));
  const groups = new Set(
    [...names].filter((n) => n.includes(" ")).map((n) => n.split(" ")[0]),
  );
  const found = new Set<string>();
  for (const text of texts)
    for (const m of text.matchAll(
      /\b(?:dashbear-diagram|dashbear plugin diagram)[ \t]+([a-z][\w-]*)(?:[ \t]+([a-z][\w-]*))?/g,
    )) {
      found.add(groups.has(m[1]) && m[2] ? m[1] + " " + m[2] : m[1]);
    }
  return {
    checked: found.size,
    missing: [...found].filter((n) => !names.has(n)),
  };
}
