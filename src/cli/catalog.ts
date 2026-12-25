import { z } from "zod";
import { kind } from "../application/library.js";
import { segment } from "../core/storage.js";
import type { CliCatalog } from "@dashbear/plugin-sdk";

const text = z.string().trim().min(1),
  key = text.describe("稳定图示标识"),
  file = text.describe("UTF-8 未压缩 XML 文件");
const group = text.describe("分组名"),
  name = text.describe("变体名"),
  palette = text.describe("色板 ID");
const edit = {
  chapter: z.string().optional(),
  title: text.optional(),
  diagramType: kind.optional(),
  palette: palette.optional(),
  note: z.string().optional(),
};
const force = z.boolean().optional().describe("先备份并记录历史再替换");
const save = {
  key,
  file,
  ...edit,
  group: group.optional(),
  expect: text.optional(),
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
  check: cmd("按页体检并统计课题分布", {
    key: key.optional(),
    file: file.optional(),
    palette: palette.optional(),
  }),
  list: cmd("列出图示", filter),
  find: cmd("按关键词搜索", { ...filter, query: text }, "--query fig"),
  show: cmd("读取源图和体检", { key }, "--key fig1"),
  sync: cmd("按磁盘重建索引", {}),
  annotate: cmd("修改图示元数据", { key, ...edit }, "--key fig1 --note draft"),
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
  "group list": cmd("列出分组", {}),
  "group create": cmd(
    "新增普通组或按类型的智能组",
    { group, diagramType: kind.optional() },
    "--group paper",
  ),
  "group add": cmd("加入普通组", { group, key }, "--group paper --key fig1"),
  "group remove": cmd(
    "移除组内关联",
    { group, key },
    "--group paper --key fig1",
  ),
  "palette list": cmd("列出学术配色", {}),
  "palette show": cmd("查看色位", { palette: palette.optional() }),
  "palette set": cmd(
    "设置新图默认色板",
    { palette },
    "--palette paul-tol-bright",
  ),
  render: cmd(
    "离线生成 PNG、SVG、PDF",
    {
      key: key.optional(),
      formats: text.optional().describe("png,svg,pdf 的逗号分隔子集"),
      variant: name.optional(),
      allStale: z.boolean().optional().describe("批量补齐缺失和过期导出"),
    },
    "fig1 --formats png,svg,pdf",
  ),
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
      /\bdashbear-diagram[ \t]+([a-z][\w-]*)(?:[ \t]+([a-z][\w-]*))?/g,
    )) {
      found.add(groups.has(m[1]) && m[2] ? m[1] + " " + m[2] : m[1]);
    }
  return {
    checked: found.size,
    missing: [...found].filter((n) => !names.has(n)),
  };
}
