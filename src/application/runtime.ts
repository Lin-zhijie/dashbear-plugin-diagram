import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import type { PluginRuntimeDependencyStatus } from "@dashbear/plugin-sdk";
import { checkGuidance, catalog } from "../cli/catalog.js";
import { Guidance } from "./guidance.js";

// -B 禁止生成 pyc。只查看模块与可执行文件路径，不启动浏览器或下载依赖。
export async function runtime(): Promise<PluginRuntimeDependencyStatus[]> {
  const python = process.platform === "win32" ? "python" : "python3";
  let detail = "",
    module = false;
  try {
    const { stdout } = await promisify(execFile)(
      python,
      [
        "-B",
        "-c",
        "from playwright.sync_api import sync_playwright\nwith sync_playwright() as p: print(p.chromium.executable_path)",
      ],
      { timeout: 6000, windowsHide: true },
    );
    detail = stdout.trim();
    module = true;
  } catch {
    detail = "未探测到 Python Playwright";
  }
  return [
    {
      id: "playwright",
      label: "Python Playwright",
      available: module,
      optional: true,
      detail: module ? python : detail,
    },
    {
      id: "chromium",
      label: "Chromium",
      available: module && existsSync(detail),
      optional: true,
      detail,
    },
  ];
}
export async function doctor(provider: Guidance) {
  const snap = await provider.snapshot();
  const guidance = checkGuidance([
    snap.philosophy,
    snap.builtinPhilosophy,
    ...snap.entries.flatMap((e) => [
      e.builtinContent,
      e.status === "active" ? e.content : "",
    ]),
  ]);
  // 另核对磁盘目录，避免 CLI 与宿主展示来自不同构建。
  let catalogMatches = false;
  try {
    catalogMatches =
      JSON.stringify(
        JSON.parse(
          readFileSync(new URL("../cli/catalog.json", import.meta.url), "utf8"),
        ),
      ) === JSON.stringify(catalog);
  } catch {}
  return {
    ok: catalogMatches && !guidance.missing.length,
    catalogMatches,
    guidance,
    runtime: await runtime(),
    commands: catalog.commands.length,
    renderer: "local-drawio-playwright",
  };
}
