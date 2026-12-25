import { serveStatic } from "./static.js";
import { within, segment } from "../core/storage.js";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { createDashBearPlugin } from "../plugin.js";
import { MAX_XML } from "../core/diagram-check.js";

// 独立模式只监听回环，拒绝跨站 Origin；浏览器调用必须与当前工作区一致。
export async function startServer(
  root: string,
  port = 46210,
  overridePath?: string,
) {
  async function directory(dir: string) {
    if (!path.isAbsolute(dir) || !(await fs.stat(dir)).isDirectory())
      throw Error("工作区必须为已存在目录的绝对路径");
    return fs.realpath(dir);
  }
  let previewToken = randomUUID();
  let workspaceRoot = await directory(root);
  const plugin = createDashBearPlugin({ mode: "standalone", overridePath });
  const server = createServer(async (req, res) => {
    const send = (code: number, data: unknown) => {
      res.writeHead(code, {
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(JSON.stringify(data));
    };
    try {
      const host = "127.0.0.1:" + port,
        uiUrl = "http://" + host;
      const { origin } = req.headers;
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'",
      );
      res.setHeader("Cache-Control", "no-store");
      if (
        req.headers.host !== host ||
        (origin !== undefined && origin !== uiUrl)
      )
        return send(403, { error: "禁止外部来源" });
      if (req.method === "GET") {
        if (req.url === "/health" || req.url === "/api/state")
          return send(200, {
            name: plugin.manifest.standaloneName,
            uiUrl,
            previewBase: "/workspace-preview/" + previewToken + "/",
            workspaceRoot,
          });
        // 预览只接受本轮工作区的单项缩略图。禁止把任意 SVG、脚本作为同源页面加载。
        const route = (req.url ?? "").split("?")[0];
        const preview = route.match(
          /^\/workspace-preview\/([^/]+)\/([^/]+)\/((?:thumb|preview)\.png)$/,
        );
        if (preview && preview[1] === previewToken) {
          const file = await within(
            workspaceRoot,
            "diagrams",
            "items",
            segment(decodeURIComponent(preview[2])),
            preview[3],
          );
          const data = await fs.readFile(file).catch(() => null);
          if (!data) return send(404, { error: "缺少预览" });
          res.setHeader(
            "Content-Security-Policy",
            "sandbox; default-src 'none'",
          );
          res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
          res.setHeader("Content-Type", "image/png");
          res.end(data);
          return;
        }
        if (await serveStatic(req.url ?? "", res)) return;
      }
      if (
        req.method === "POST" &&
        (req.url === "/api/workspace" || req.url === "/api/bridge/invoke")
      ) {
        if (req.headers["content-type"]?.split(";")[0] !== "application/json")
          return send(415, { error: "需要 JSON" });
        const chunks: Buffer[] = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > MAX_XML * 2)
            return send(413, { error: "JSON 超过 16 MiB，XML 上限为 8 MiB" });
          chunks.push(chunk);
        }
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (req.url === "/api/workspace") {
          workspaceRoot = await directory(body.workspaceRoot);
          previewToken = randomUUID();
          return send(200, { workspaceRoot });
        }
        const reqRoot =
          typeof body.workspaceRoot === "string"
            ? await fs.realpath(body.workspaceRoot).catch(() => path.resolve(body.workspaceRoot))
            : "";
        const sameRoot =
          process.platform === "win32"
            ? reqRoot.toLowerCase() === workspaceRoot.toLowerCase()
            : reqRoot === workspaceRoot;
        if (!sameRoot)
          return send(409, { error: "工作区已切换，请刷新" });
        if (body.action === "diagram.openFolder") {
          const dir = await within(
            workspaceRoot,
            "diagrams",
            "items",
            segment(body.payload.key),
          );
          if (!(await fs.stat(dir)).isDirectory())
            throw Error("图示目录不存在");
          const opener =
            process.platform === "win32"
              ? "explorer.exe"
              : process.platform === "darwin"
                ? "open"
                : "xdg-open";
          await new Promise<void>((ok, fail) => {
            const child = execFile(opener, [dir], { windowsHide: true });
            child.once("error", fail);
            child.once("spawn", ok);
          });
          return send(200, { ok: true });
        }
        return send(
          200,
          await plugin.handleBridgeAction(
            {
              workspaceRoot,
              scopeId: workspaceRoot,
              displayName: path.basename(workspaceRoot),
            },
            body.action,
            body.payload,
          ),
        );
      }
      send(404, { error: "无此路由" });
    } catch (e) {
      send(400, { error: (e as Error).message });
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve());
  });
  const addr = server.address();
  if (addr && typeof addr === "object") port = addr.port;
  return { server, uiUrl: "http://127.0.0.1:" + port };
}
