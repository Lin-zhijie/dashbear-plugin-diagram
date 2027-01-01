import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import { tempDir } from "@dashbear/user-data";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { atomic, json, read, segment, within } from "../core/storage.js";

const MAX_EMBED_BYTES = Math.round(1.8 * 1024 * 1024);

function helperScriptPath(): string {
  return fileURLToPath(new URL("../../scripts/asset_helper.py", import.meta.url));
}

function readPngDimensions(buf: Buffer): { widthPx: number; heightPx: number } | null {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(sig)) return null;
  if (buf.toString("ascii", 12, 16) !== "IHDR") return null;
  const widthPx = buf.readUInt32BE(16);
  const heightPx = buf.readUInt32BE(20);
  if (!widthPx || !heightPx) return null;
  return { widthPx, heightPx };
}

async function runPythonHelper(args: string[]): Promise<Record<string, unknown>> {
  const script = helperScriptPath();
  const candidates = process.platform === "win32" ? ["python", "py"] : ["python3", "python"];
  let lastErr: Error | null = null;
  for (const bin of candidates) {
    const argv = bin === "py" ? ["-3", "-B", "-X", "utf8", script, ...args] : ["-B", "-X", "utf8", script, ...args];
    try {
      const stdout = await new Promise<string>((resolve, reject) => {
        execFile(bin, argv, { windowsHide: true, maxBuffer: 16 * 1024 * 1024 }, (err, out, errOut) => {
          if (err) {
            const combined = (out || errOut || err.message || "").trim();
            try {
              const parsed = JSON.parse(out.trim());
              if (parsed?.error) return reject(new Error(String(parsed.error)));
            } catch {}
            return reject(new Error(combined || err.message));
          }
          resolve(out);
        });
      });
      const parsed = JSON.parse(stdout.trim()) as Record<string, unknown>;
      if (parsed.ok === false) throw new Error(String(parsed.error || "素材处理失败"));
      return parsed;
    } catch (e) {
      lastErr = e as Error;
      if ((e as NodeJS.ErrnoException)?.code === "ENOENT") continue;
      break;
    }
  }
  throw lastErr ?? new Error("未找到可用的 Python 运行环境");
}

async function recordAssetManifest(
  workspaceRoot: string,
  key: string,
  entry: Record<string, unknown>,
) {
  const safeKey = segment(key);
  const manifestPath = await within(
    workspaceRoot,
    "diagrams",
    "items",
    safeKey,
    "sources",
    "assets-manifest.json",
  );
  await fs.mkdir(path.dirname(manifestPath), { recursive: true });
  const prevRaw = await read(manifestPath);
  const prev = prevRaw
    ? (JSON.parse(prevRaw) as { schemaVersion?: number; key?: string; assets?: Record<string, unknown>[] })
    : { schemaVersion: 1, key: safeKey, assets: [] };
  const assets = Array.isArray(prev.assets) ? prev.assets : [];
  assets.push({
    ...entry,
    recordedAt: new Date().toISOString(),
  });
  await atomic(
    manifestPath,
    json({ schemaVersion: 1, key: safeKey, assets }),
    prevRaw,
  );
  return `diagrams/items/${safeKey}/sources/assets-manifest.json`;
}

export async function cropPdfAsset(
  workspaceRoot: string,
  opts: {
    pdf: string;
    page?: number;
    rect?: string;
    dpi?: number;
    out?: string;
    key?: string;
    sourceNote?: string;
  },
) {
  const pdfAbs = path.resolve(opts.pdf);
  const page = opts.page ?? 1;
  const dpi = opts.dpi ?? 300;
  let outAbs: string;
  if (opts.out) {
    outAbs = path.resolve(opts.out);
  } else if (opts.key) {
    const safeKey = segment(opts.key);
    const stem = path.basename(pdfAbs, path.extname(pdfAbs)).replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 32);
    outAbs = await within(
      workspaceRoot,
      "diagrams",
      "items",
      safeKey,
      "sources",
      `${stem}-p${page}.png`,
    );
  } else {
    throw Error("请指定 --out 输出路径或 --key 目标图示标识");
  }

  const res = await runPythonHelper([
    "crop-pdf",
    "--pdf",
    pdfAbs,
    "--page",
    String(page),
    "--dpi",
    String(dpi),
    "--out",
    outAbs,
    ...(opts.rect ? ["--rect", opts.rect] : []),
  ]);
  const buf = await fs.readFile(outAbs);
  const sha256 = createHash("sha256").update(buf).digest("hex");
  let manifestPath: string | undefined;
  if (opts.key) {
    manifestPath = await recordAssetManifest(workspaceRoot, opts.key, {
      kind: "pdf-crop",
      sourcePdf: path.basename(pdfAbs),
      page,
      rect: opts.rect ?? "full-page",
      dpi,
      outputFile: path.relative(workspaceRoot, outAbs).replaceAll("\\", "/"),
      widthPx: res.widthPx,
      heightPx: res.heightPx,
      sizeBytes: buf.length,
      sha256,
      sourceNote: opts.sourceNote ?? "",
    });
  }
  return {
    ok: true,
    out: outAbs,
    widthPx: res.widthPx,
    heightPx: res.heightPx,
    dpi,
    page,
    sizeBytes: buf.length,
    sha256,
    ...(manifestPath ? { manifestPath } : {}),
  };
}

export async function packEmbedImage(
  workspaceRoot: string,
  opts: {
    image: string;
    maxWidth?: number;
    maxBytes?: number;
    key?: string;
    sourceNote?: string;
    outStyleFile?: string;
  },
) {
  const srcAbs = path.resolve(opts.image);
  const maxBytes = opts.maxBytes ?? MAX_EMBED_BYTES;
  const maxWidth = opts.maxWidth ?? 1800;
  let pngBuf = await fs.readFile(srcAbs);
  let dims = readPngDimensions(pngBuf);
  let converted = false;

  if (!dims || pngBuf.length > maxBytes || (maxWidth > 0 && dims.widthPx > maxWidth)) {
    const tmpDir = await fs.mkdtemp(path.join(tempDir(), "dashbear-pack-"));
    const tmpOut = path.join(tmpDir, "packed.png");
    try {
      await runPythonHelper([
        "pack-png",
        "--image",
        srcAbs,
        "--out",
        tmpOut,
        "--max-width",
        String(maxWidth),
        "--max-bytes",
        String(maxBytes),
      ]);
      pngBuf = await fs.readFile(tmpOut);
      dims = readPngDimensions(pngBuf);
      converted = true;
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  if (!dims) throw Error("无法解析 PNG 像素尺寸，请提供有效位图文件");
  if (pngBuf.length > maxBytes) {
    throw Error(`打包后图片仍超过上限（${Math.round(pngBuf.length / 1024)} KB > ${Math.round(maxBytes / 1024)} KB）`);
  }

  const b64 = pngBuf.toString("base64");
  // draw.io 严禁 data-URI 中出现分号（;base64,），必须采用无分号写法并锁定 aspect=fixed
  const dataUri = `data:image/png,${b64}`;
  const drawioStyle = `shape=image;html=1;verticalLabelPosition=bottom;verticalAlign=top;imageAspect=1;aspect=fixed;image=${dataUri};`;
  const sha256 = createHash("sha256").update(pngBuf).digest("hex");

  if (opts.outStyleFile) {
    const outAbs = path.resolve(opts.outStyleFile);
    await fs.mkdir(path.dirname(outAbs), { recursive: true });
    await fs.writeFile(outAbs, drawioStyle, "utf8");
  }

  let manifestPath: string | undefined;
  if (opts.key) {
    manifestPath = await recordAssetManifest(workspaceRoot, opts.key, {
      kind: "embed-pack",
      sourceImage: path.basename(srcAbs),
      converted,
      widthPx: dims.widthPx,
      heightPx: dims.heightPx,
      sizeBytes: pngBuf.length,
      sha256,
      sourceNote: opts.sourceNote ?? "",
    });
  }

  return {
    ok: true,
    widthPx: dims.widthPx,
    heightPx: dims.heightPx,
    sizeBytes: pngBuf.length,
    sha256,
    converted,
    dataUri,
    drawioStyle,
    ...(manifestPath ? { manifestPath } : {}),
  };
}
