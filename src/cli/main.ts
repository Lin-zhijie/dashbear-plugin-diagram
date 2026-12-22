#!/usr/bin/env node
import { z } from "zod";
import fs from "node:fs/promises";
import path from "node:path";
import { within } from "../core/storage.js";
import { library } from "../application/library.js";
import { checkXml, MAX_XML } from "../core/diagram-check.js";
import { Guidance } from "../application/guidance.js";
import { render } from "../application/render.js";
import { doctor } from "../application/runtime.js";
import { parseArgs, scopedCatalog, schemaFor } from "./catalog.js";

function inside(parent: string, file: string) {
  const rel = path.relative(parent, file);
  return !!rel && !path.isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + path.sep);
}

async function main(argv: string[]) {
  const { command, flags } = parseArgs(argv);
  const {
    DASHBEAR_EXPERT_ROOT: session,
    DASHBEAR_EXPERT_PLUGIN: plugin,
    DASHBEAR_EXPERT_TOPIC_ROOT: topic,
    DASHBEAR_EXPERT_RESIDENT_ROOT: resident,
    DASHBEAR_EXPERT_RUN_ROOTS: linked,
  } = process.env;
  const direct = topic !== undefined || resident !== undefined;
  const expert = direct || session !== undefined || plugin !== undefined;
  let root = path.resolve(String(flags.root ?? "."));
  if (expert) {
    if (!session || !path.isAbsolute(session) || plugin !== "diagram" ||
        !(await fs.lstat(session)).isDirectory())
      throw Error("缺少有效的绘图工作区");
    if (direct) {
      if (!topic || !path.isAbsolute(topic) || !resident || !path.isAbsolute(resident) ||
          path.relative(path.join(topic, "diagrams"), resident))
        throw Error("绘图目录与课题不匹配");
      root = topic;
      await within(root, "diagrams");
    } else {
      root = await within(session, "work");
    }
    if (!(await fs.lstat(root)).isDirectory() ||
        (flags.root && path.relative(root, path.resolve(session, String(flags.root)))))
      throw Error("不能切换绘图工作区");
    if (typeof flags.file === "string") {
      const file = path.resolve(session, flags.file);
      let parts = path.relative(session, file).split(path.sep);
      if (!direct && !["input", "work", "output"].includes(parts[0]))
        throw Error("仅可读取本次材料");
      if (direct && !inside(session, file)) {
        const runs = z.array(z.string()).parse(JSON.parse(linked ?? "[]"));
        if (![resident!, ...runs].some(dir =>
          path.isAbsolute(dir) && inside(root, dir) && inside(dir, file)))
          throw Error("请使用会话目录、课题图示目录或关联 Run 内的文件");
        parts = path.relative(root, file).split(path.sep);
        flags.file = await within(root, ...parts);
      } else {
        flags.file = await within(session, ...parts);
      }
    }
    if (!scopedCatalog(true).commands.some(row => row.command === (command === "schema" && flags.command ? flags.command : command)))
      throw Error("会话中请使用 guide bootstrap 核对方法");
  }
  if (flags.help) {
    const table = scopedCatalog(expert);
    const rows =
      argv[0]?.startsWith("--") || !argv.length
        ? table.commands
        : table.commands.filter((c) => c.command === command);
    const help = rows
      .map((c) => c.command + "  " + c.title + "\n  " + c.examples[0])
      .join("\n");
    if (!flags.json) {
      console.log(help);
      return;
    }
    return { help, catalog: table };
  }
  const provider = new Guidance("standalone", undefined, expert);
  if (command === "schema") return schemaFor(String(flags.command));
  if (command === "doctor") {
    const result = await doctor(provider);
    if (!result.ok) process.exitCode = 1;
    return result;
  }
  if (command === "guide")
    return provider.query({
      category: flags.category as string,
      entryId: flags.entryId as string,
    });
  if (command === "render") return render(root, flags);
  if (typeof flags.file === "string") {
    const stat = await fs.lstat(flags.file);
    if (!stat.isFile() || stat.size > MAX_XML)
      throw Error("需要不超过 8 MiB 的普通 XML 文件");
    flags.xml = new TextDecoder("utf-8", { fatal: true }).decode(
      await fs.readFile(flags.file),
    );
  }
  // 候选图可在入库前体检，不在磁盘生成任何记录。
  if (command === "check" && typeof flags.xml === "string") {
    if (flags.key) throw Error("请在 --file 和 --key 中选择一项");
    return checkXml(flags.xml, flags.palette as string | undefined);
  }
  if (command === "check" && flags.palette)
    throw Error("--palette 用于 --file，已收录图使用记录中的色板");
  return library(root, command, flags);
}
const argv = process.argv.slice(2);
try {
  const result = await main(argv);
  if (result !== undefined)
    console.log(JSON.stringify(result, null, argv.includes("--json") ? 0 : 2));
} catch (error) {
  console.error(
    JSON.stringify({
      ok: false,
      error: (error as Error).message,
      next: (error as { next?: string }).next,
    }),
  );
  process.exitCode = 1;
}
