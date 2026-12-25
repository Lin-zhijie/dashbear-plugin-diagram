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
import { parseXml } from "../core/diagram-check.js";
import { draw } from "./worker.js";
import { library } from "./library.js";

const formats = ["png", "svg", "pdf"] as const;
type Format = (typeof formats)[number];
const names = {
  png: "thumb.png",
  svg: "exports/figure.svg",
  pdf: "exports/figure.pdf",
};
const fileTypes = {
  png: "image/png",
  svg: "image/svg+xml",
  pdf: "application/pdf",
};
const schema = z.strictObject({
  key: z.string().min(1),
  expectSha256: z.string().regex(/^[a-f0-9]{64}$/),
  files: z.strictObject({
    png: z.string().optional(),
    svg: z.string().optional(),
  }),
});
export function saveEditorExports(root: string, payload: unknown) {
  const { key, expectSha256, files } = schema.parse(payload);
  if (JSON.stringify(files).length > 16 * 1024 * 1024)
    throw Error("导出请求超过 16 MiB，请使用本地渲染");
  return publish(root, key, expectSha256, files);
}
const previewSchema = schema.omit({ files: true }).extend({
  png: z.string().max(12 * 1024 * 1024),
});
export async function savePreview(root: string, payload: unknown) {
  const { key, expectSha256, png } = previewSchema.parse(payload);
  const bytes = decode("png", png);
  return withSnapshot(
    root,
    key,
    expectSha256,
    undefined,
    async (dir, record) => {
      await writeImage(await within(root, ...dir, "preview.png"), bytes);
      record.previewFromSha256 = expectSha256;
      return { key, previewFromSha256: expectSha256 };
    },
  );
}
function decode(format: Format, data: string) {
  const prefix = "data:" + fileTypes[format] + ";base64,";
  if (!data.startsWith(prefix)) throw Error("导出格式不符 " + format);
  const bytes = Buffer.from(data.slice(prefix.length), "base64");
  if (!bytes.length || bytes.length > 32 * 1024 * 1024)
    throw Error("导出文件为空或超过 32 MiB");
  if (
    (format === "png" &&
      (!bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) ||
        bytes.length < 32)) ||
    (format === "pdf" && !bytes.toString("ascii", 0, 5).startsWith("%PDF-")) ||
    (format === "svg" && !/^\s*<svg[\s>]/i.test(bytes.toString("utf8", 0, 100)))
  )
    throw Error("无效导出数据 " + format);
  return bytes;
}
async function source(root: string, key: string, variant?: string) {
  const location = await within(
    root,
    "diagrams",
    "items",
    segment(key),
    ...(variant
      ? ["variants", segment(variant) + ".drawio"]
      : ["diagram.drawio"]),
  );
  const xml = await read(location);
  if (!xml) throw Error("源图不存在 " + key);
  return xml;
}
async function writeImage(file: string, bytes: Buffer) {
  const previous = await fs.readFile(file).catch((e) => {
    if (e.code !== "ENOENT") throw e;
    return null;
  });
  await atomic(file, bytes, previous);
}
type RenderInfo = {
  renderedFromSha256?: string;
  renderedFormats?: Record<string, string>;
};
type ImageRecord = RenderInfo & {
  previewFromSha256?: string;
  variantRenders?: Record<string, RenderInfo>;
};
// 预览和导出都要与源图匹配。只在落盘时持锁，二者独立记账。
async function withSnapshot<T>(
  root: string,
  key: string,
  digest: string,
  variant: string | undefined,
  write: (dir: string[], record: ImageRecord) => Promise<T>,
) {
  const dir = ["diagrams", "items", segment(key)];
  return locked(await within(root, "diagrams", ".diagram.lock"), async () => {
    if (hash(await source(root, key, variant)) !== digest)
      throw Error("源图在渲染期间已变化，拒绝写入过期图片");
    const target = await within(root, ...dir, "record.json");
    const before = await read(target);
    if (!before) throw Error("缺少图示记录");
    const record = JSON.parse(before);
    if (record.key !== key) throw Error("记录与目录不一致");
    const result = await write(dir, record);
    await atomic(target, json(record), before);
    return result;
  });
}
async function publish(
  root: string,
  key: string,
  digest: string,
  files: Record<string, string>,
  variant?: string,
  reviewFiles?: Record<string, string>,
  targetWidthMm?: number,
) {
  const entries = Object.entries(files).map(([type, value]) => {
    const fmt = z.enum(formats).parse(type);
    return { fmt, bytes: decode(fmt, value) };
  });
  if (!entries.length && !reviewFiles) throw Error("没有导出件");
  return withSnapshot(root, key, digest, variant, async (dir, record) => {
    const folder = variant ? [...dir, "variants", segment(variant)] : dir;
    const info: RenderInfo = variant
      ? ((record.variantRenders ??= {})[variant] = {
          ...(Object.hasOwn(record.variantRenders, variant)
            ? record.variantRenders[variant]
            : {}),
        })
      : record;
    info.renderedFromSha256 = digest;
    info.renderedFormats ??= {};
    const outputs = [];
    for (const { fmt, bytes } of entries) {
      const file = await within(root, ...folder, ...names[fmt].split("/"));
      await writeImage(file, bytes);
      info.renderedFormats[fmt] = digest;
      outputs.push({
        format: fmt,
        bytes: bytes.length,
        path: [...folder, names[fmt]].join("/"),
      });
    }
    const reviewOutputs: Array<{ kind: string; bytes: number; path: string }> = [];
    if (reviewFiles?.grayscale) {
      const bytes = decode("png", reviewFiles.grayscale);
      const name = variant ? `${segment(variant)}-grayscale.png` : "grayscale.png";
      const file = await within(root, ...dir, "reviews", name);
      await writeImage(file, bytes);
      reviewOutputs.push({
        kind: "grayscale",
        bytes: bytes.length,
        path: [...dir, "reviews", name].join("/"),
      });
    }
    if (reviewFiles?.printScale && targetWidthMm) {
      const bytes = decode("png", reviewFiles.printScale);
      const mmTag = `${Math.round(targetWidthMm)}mm`;
      const name = variant
        ? `${segment(variant)}-print-${mmTag}.png`
        : `print-${mmTag}.png`;
      const file = await within(root, ...dir, "reviews", name);
      await writeImage(file, bytes);
      reviewOutputs.push({
        kind: `print-${mmTag}`,
        bytes: bytes.length,
        path: [...dir, "reviews", name].join("/"),
      });
    }
    return {
      key,
      variant,
      renderedFromSha256: digest,
      outputs,
      ...(reviewOutputs.length ? { reviewOutputs } : {}),
    };
  });
}
type RenderArgs = {
  key?: string;
  formats?: string;
  allStale?: boolean;
  variant?: string;
  grayscale?: boolean;
  targetWidthMm?: number;
};
export async function render(root: string, args: RenderArgs) {
  const selected = args.formats
    ? [
        ...new Set(
          args.formats.split(",").map((s) => z.enum(formats).parse(s.trim())),
        ),
      ]
    : [...formats];
  if (args.allStale && (args.key || args.variant))
    throw Error("--all-stale 不能与 key 或变体合用");
  async function one(key: string, types: Format[]) {
    const xml = await source(root, key, args.variant);
    if (parseXml(xml).length !== 1)
      throw Error("单图导出仅支持一页，请拆分多页文件");
    const { files, reviewFiles, blocked } = await draw(xml, types, {
      grayscale: args.grayscale,
      targetWidthMm: args.targetWidthMm,
    });
    if (types.some((t) => !files[t])) throw Error("缺少请求的导出格式");
    return {
      ...(await publish(
        root,
        key,
        hash(xml),
        files,
        args.variant,
        reviewFiles,
        args.targetWidthMm,
      )),
      blocked,
    };
  }
  if (!args.allStale) {
    if (!args.key) throw Error("需要图示 key 或 --all-stale");
    return one(args.key, selected);
  }
  const { items } = (await library(root, "list")) as {
    items: { key: string; stale: string[]; missing: string[] }[];
  };
  const results = [];
  for (const row of items) {
    const due = selected.filter(
      (f) => row.stale.includes(names[f]) || row.missing.includes(names[f]),
    );
    if (due.length) results.push(await one(row.key, due));
  }
  return { count: results.length, results };
}
