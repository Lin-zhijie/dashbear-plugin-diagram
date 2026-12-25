import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { serveStatic } from "../standalone/static.js";

export interface DrawOptions {
  grayscale?: boolean;
  targetWidthMm?: number;
}

// 单次渲染只有编辑器及空白容器，无工作区、文件或桥接 API。
export async function draw(
  xml: string,
  formats: string[],
  options: DrawOptions = {},
) {
  const server = createServer(async (req, res) => {
    try {
      if (
        req.method === "GET" &&
        req.headers.host === "127.0.0.1:" + req.socket.localPort
      ) {
        if (req.url === "/") {
          res.setHeader("Content-Type", "text/html");
          res.end("<!doctype html><body></body>");
          return;
        }
        if (await serveStatic(req.url ?? "", res, true)) return;
      }
      res.writeHead(404).end();
    } catch {
      res.writeHead(400).end();
    }
  });
  await new Promise<void>((ok, fail) => {
    server.once("error", fail);
    server.listen(0, "127.0.0.1", ok);
  });
  try {
    const address = server.address();
    if (!address || typeof address === "string")
      throw Error("无法启动渲染服务");
    const base = "http://127.0.0.1:" + address.port;
    return await new Promise<{
      files: Record<string, string>;
      reviewFiles?: Record<string, string>;
      blocked: number;
    }>((resolve, reject) => {
      const child = spawn(
        process.platform === "win32" ? "python" : "python3",
        [
          "-B",
          "-X",
          "utf8",
          fileURLToPath(new URL("../../scripts/render.py", import.meta.url)),
        ],
        { windowsHide: true, timeout: 60000 },
      );
      let data = "",
        log = "";
      const fail = (msg: string) =>
        reject(
          Error(
            "离线渲染失败，请检查 Python、Playwright、Chromium 与编辑器构建后重试导出。" +
              msg,
          ),
        );
      child.on("error", (err) => fail(err.message));
      child.stdin.on("error", () => {});
      child.stdout.setEncoding("utf8").on("data", (s) => {
        data += s;
        if (data.length > 64 * 1024 * 1024) child.kill();
      });
      child.stderr.setEncoding("utf8").on("data", (s) => {
        log = (log + s).slice(-1800);
      });
      child.on("close", (code) => {
        if (code !== 0) return fail(log || "超时或导出过大");
        try {
          resolve(JSON.parse(data));
        } catch {
          fail("未收到渲染结果");
        }
      });
      child.stdin.end(
        JSON.stringify({
          xml,
          formats,
          base,
          grayscale: !!options.grayscale,
          targetWidthMm: options.targetWidthMm ?? null,
        }),
      );
    });
  } finally {
    server.closeAllConnections();
    server.close();
  }
}
