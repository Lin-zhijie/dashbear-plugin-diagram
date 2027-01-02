#!/usr/bin/env node
import { z } from "zod";
import fs from "node:fs/promises";
import path from "node:path";
import { within } from "../core/storage.js";
import { library } from "../application/library.js";
import {
  checkXml,
  MAX_XML,
  normalizeProfile,
} from "../core/diagram-check.js";
import { type VisualTrack } from "../core/palettes.js";
import {
  emitPrimitive,
  listPrimitives,
  type PrimitiveName,
} from "../core/primitives.js";
import { listTemplates, renderTemplate } from "../core/templates.js";
import {
  initPatternForWorkspace,
  listPatternsForWorkspace,
  showPatternForWorkspace,
} from "../application/pattern-service.js";
import { cropPdfAsset, packEmbedImage } from "../application/assets.js";
import {
  compileDiagramIr,
  type CompilerEngineName,
} from "../core/layout/index.js";
import { Guidance } from "../application/guidance.js";
import { render } from "../application/render.js";
import {
  recordReview,
  showReview,
  type RecordReviewInput,
} from "../application/review.js";
import { doctor } from "../application/runtime.js";
import { cliPrefix, hostCommands, hostPrefix } from "./prefix.js";
import { parseArgs, scopedCatalog, schemaFor } from "./catalog.js";

function inside(parent: string, file: string) {
  const rel = path.relative(parent, file);
  return (
    !!rel &&
    !path.isAbsolute(rel) &&
    rel !== ".." &&
    !rel.startsWith(".." + path.sep)
  );
}

async function resolveExpertFile(
  rawFile: string,
  session: string,
  root: string,
  direct: boolean,
  resident?: string,
  linked?: string,
) {
  const file = path.resolve(session, rawFile);
  let parts = path.relative(session, file).split(path.sep);
  if (!direct && !["input", "work", "output"].includes(parts[0]))
    throw Error("仅可读取本次材料");
  if (direct && !inside(session, file)) {
    const runs = z.array(z.string()).parse(JSON.parse(linked ?? "[]"));
    if (
      ![resident!, ...runs].some(
        (dir) => path.isAbsolute(dir) && inside(root, dir) && inside(dir, file),
      )
    )
      throw Error("请使用会话目录、课题图示目录或关联 Run 内的文件");
    parts = path.relative(root, file).split(path.sep);
    return within(root, ...parts);
  }
  return within(session, ...parts);
}

function hasStrictFailure(res: unknown): boolean {
  if (!res || typeof res !== "object") return false;
  const r = res as Record<string, unknown>;
  if (r.gate === "fail" || r.valid === false) return true;
  if (r.check && hasStrictFailure(r.check)) return true;
  if (Array.isArray(r.items)) return r.items.some((it) => hasStrictFailure(it));
  return false;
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
    if (
      !session ||
      !path.isAbsolute(session) ||
      plugin !== "diagram" ||
      !(await fs.lstat(session)).isDirectory()
    )
      throw Error("缺少有效的绘图工作区");
    if (direct) {
      if (
        !topic ||
        !path.isAbsolute(topic) ||
        !resident ||
        !path.isAbsolute(resident) ||
        path.relative(path.join(topic, "diagrams"), resident)
      )
        throw Error("绘图目录与课题不匹配");
      root = topic;
      await within(root, "diagrams");
    } else {
      root = await within(session, "work");
    }
    if (
      !(await fs.lstat(root)).isDirectory() ||
      (flags.root &&
        path.relative(root, path.resolve(session, String(flags.root))))
    )
      throw Error("不能切换绘图工作区");
    for (const pathKey of ["file", "out", "pdf", "image", "outStyleFile"] as const) {
      if (typeof flags[pathKey] === "string") {
        flags[pathKey] = await resolveExpertFile(
          flags[pathKey] as string,
          session,
          root,
          direct,
          resident,
          linked,
        );
      }
    }
    if (typeof flags.ir === "string" && !flags.ir.trim().startsWith("{")) {
      flags.ir = await resolveExpertFile(
        flags.ir,
        session,
        root,
        direct,
        resident,
        linked,
      );
    }
    if (typeof flags.ops === "string" && !flags.ops.trim().startsWith("[")) {
      flags.ops = await resolveExpertFile(
        flags.ops,
        session,
        root,
        direct,
        resident,
        linked,
      );
    }
    if (
      !scopedCatalog(true).commands.some(
        (row) =>
          row.command ===
          (command === "schema" && flags.command ? flags.command : command),
      )
    )
      throw Error("会话中请使用 guide bootstrap 核对方法");
  }
  if (flags.help) {
    const scoped = scopedCatalog(expert);
    const table = cliPrefix === hostPrefix
      ? { ...scoped, commands: scoped.commands.map((row) => ({ ...row, examples: row.examples.map(hostCommands) })) }
      : scoped;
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
  const provider = new Guidance(cliPrefix === hostPrefix ? "embedded" : "standalone", undefined, expert);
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

  if (command === "asset crop-pdf") {
    return cropPdfAsset(root, {
      pdf: String(flags.pdf),
      page: flags.page as number | undefined,
      rect: flags.rect as string | undefined,
      dpi: flags.dpi as number | undefined,
      out: flags.out as string | undefined,
      key: flags.key as string | undefined,
      sourceNote: flags.sourceNote as string | undefined,
    });
  }
  if (command === "asset embed-pack") {
    return packEmbedImage(root, {
      image: String(flags.image),
      maxWidth: flags.maxWidth as number | undefined,
      key: flags.key as string | undefined,
      sourceNote: flags.sourceNote as string | undefined,
      outStyleFile: flags.outStyleFile as string | undefined,
    });
  }
  if (command === "pattern list") {
    return listPatternsForWorkspace(root, {
      scene: flags.scene as string | undefined,
      category: flags.category as string | undefined,
      style: flags.style as string | undefined,
      engine: flags.engine as "drawio" | "matplotlib" | undefined,
      profile: flags.profile as string | undefined,
    });
  }
  if (command === "pattern search") {
    return listPatternsForWorkspace(root, {
      query: String(flags.query),
      scene: flags.scene as string | undefined,
      style: flags.style as string | undefined,
      engine: flags.engine as "drawio" | "matplotlib" | undefined,
    });
  }
  if (command === "pattern show") {
    return showPatternForWorkspace(
      root,
      String(flags.id),
      flags.includeTemplate === true,
    );
  }
  if (command === "pattern init") {
    return initPatternForWorkspace(root, {
      id: String(flags.id),
      key: flags.key as string | undefined,
      title: flags.title as string | undefined,
      tone: flags.tone as string | undefined,
      theme: flags.theme as string | undefined,
      profile: flags.profile as string | undefined,
      track: flags.track as VisualTrack | undefined,
      chapter: flags.chapter as string | undefined,
      group: flags.group as string | undefined,
      supersedes: flags.supersedes as string | undefined,
      out: flags.out as string | undefined,
    });
  }
  if (command === "template list") {
    const all = listTemplates();
    const filterProfile =
      typeof flags.profile === "string"
        ? normalizeProfile(flags.profile)
        : undefined;
    return {
      templates: filterProfile
        ? all.filter((t) => t.profile === filterProfile)
        : all,
    };
  }
  if (command === "template init") {
    const rendered = renderTemplate({
      template: String(flags.template),
      theme: flags.theme as string | undefined,
      tone: flags.tone as string | undefined,
      profile: flags.profile as string | undefined,
      title: flags.title as string | undefined,
    });
    const check = checkXml(rendered.xml, rendered.theme, {
      profile: rendered.profile,
      track: (flags.track as VisualTrack | undefined) ?? rendered.track,
    });
    if (typeof flags.out === "string") {
      const target = path.resolve(flags.out);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, rendered.xml, "utf8");
    }
    if (typeof flags.key === "string") {
      const created = await library(root, "create", {
        key: flags.key,
        xml: rendered.xml,
        title: rendered.title,
        diagramType: rendered.diagramType,
        palette: rendered.theme,
        tone: rendered.tone,
        profile: rendered.profile,
        track: (flags.track as VisualTrack | undefined) ?? rendered.track,
        ...(typeof flags.chapter === "string" ? { chapter: flags.chapter } : {}),
        ...(typeof flags.group === "string" ? { group: flags.group } : {}),
        ...(typeof flags.supersedes === "string" ? { supersedes: flags.supersedes } : {}),
      });
      return {
        template: rendered.template,
        profile: rendered.profile,
        theme: rendered.theme,
        tone: rendered.tone,
        out: flags.out,
        check,
        created,
      };
    }
    return {
      ...rendered,
      out: flags.out,
      check,
    };
  }
  if (command === "primitive list") {
    const all = listPrimitives();
    return {
      primitives:
        typeof flags.category === "string"
          ? all.filter((p) => p.category === flags.category)
          : all,
    };
  }
  if (command === "primitive emit") {
    const parsedParams =
      typeof flags.params === "string"
        ? (JSON.parse(flags.params) as Record<string, unknown>)
        : {};
    const emitted = emitPrimitive({
      name: String(flags.name) as PrimitiveName,
      theme: flags.theme as string | undefined,
      label: flags.label as string | undefined,
      params: parsedParams,
      wrapDocument: flags.fragment !== true,
    });
    if (typeof flags.out === "string") {
      const target = path.resolve(flags.out);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, emitted.xml, "utf8");
    }
    return { ...emitted, out: flags.out };
  }
  if (command === "compile") {
    const rawIrArg = String(flags.ir);
    const irText = rawIrArg.trim().startsWith("{")
      ? rawIrArg
      : await fs.readFile(path.resolve(rawIrArg), "utf8");
    const compiled = await compileDiagramIr(JSON.parse(irText), {
      engine: flags.engine as CompilerEngineName | undefined,
      strictBudget: flags.strictBudget === true,
    });
    if (typeof flags.out === "string") {
      const target = path.resolve(flags.out);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, compiled.xml, "utf8");
    }
    return { ...compiled, out: flags.out };
  }
  if (command === "review record") {
    return recordReview(root, flags as unknown as RecordReviewInput);
  }
  if (command === "review show") {
    return showReview(root, String(flags.key));
  }
  if (command === "patch") {
    const rawOps = String(flags.ops);
    const opsText = rawOps.trim().startsWith("[")
      ? rawOps
      : await fs.readFile(path.resolve(rawOps), "utf8");
    return library(root, "patch", {
      ...flags,
      ops: JSON.parse(opsText),
    });
  }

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
    const res = checkXml(flags.xml, flags.palette as string | undefined, {
      profile: flags.profile as string | undefined,
      track: flags.track as VisualTrack | undefined,
      targetWidthMm: flags.targetWidthMm as number | undefined,
    });
    if (flags.strict && res.gate === "fail") process.exitCode = 2;
    return res;
  }
  if (command === "check" && flags.palette)
    throw Error("--palette 用于 --file，已收录图使用记录中的色板");
  const out = await library(root, command, flags);
  if (command === "check" && flags.strict && hasStrictFailure(out)) {
    process.exitCode = 2;
  }
  return out;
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
