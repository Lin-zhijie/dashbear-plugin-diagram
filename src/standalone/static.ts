import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ServerResponse } from "node:http";
import { within } from "../core/storage.js";

// 只服务构建目录和固定子树，工作区文件另走经校验的预览接口。
const root = fileURLToPath(new URL("../../dist-ui/", import.meta.url));
const types: Record<string, string> = {
  html: "text/html",
  htm: "text/html",
  js: "text/javascript",
  mjs: "text/javascript",
  css: "text/css",
  svg: "image/svg+xml",
  png: "image/png",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  ico: "image/x-icon",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
  xml: "application/xml",
  json: "application/json",
  txt: "text/plain",
  wasm: "application/wasm",
  map: "application/json",
  pdf: "application/pdf",
  md: "text/markdown",
};
export async function serveStatic(
  url: string,
  res: ServerResponse,
  onlyEditor = false,
) {
  const route = decodeURIComponent(url.split("?")[0]);
  const editor = route.startsWith("/editor/");
  if (
    !editor &&
    (onlyEditor ||
      (!["/", "/index.html", "/THIRD_PARTY_NOTICES.md"].includes(route) &&
        !route.startsWith("/assets/") &&
        !route.startsWith("/stencils/")))
  )
    return false;
  const parts = (route === "/" ? "index.html" : route.slice(1)).split("/");
  const file = await within(root, ...parts);
  const st = await fs.stat(file).catch(() => null);
  if (!st?.isFile()) return false;
  const mime =
    types[path.extname(file).slice(1).toLowerCase()] ||
    "application/octet-stream";
  if (editor)
    res.setHeader(
      "Content-Security-Policy",
      "frame-ancestors 'self'; object-src 'none'",
    );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Type",
    mime + (mime.startsWith("text/") ? "; charset=utf-8" : ""),
  );
  res.end(await fs.readFile(file));
  return true;
}
