import path from "node:path";
import { build } from "vite";
import { extractEditor } from "./editor.mjs";
import { writeResearchStencils } from "../dist/core/stencils.js";
// 相对 URL 同时适配桌面自定义协议与独立服务。
await build({
  root: "src/ui",
  base: "./",
  build: { outDir: "../../dist-ui", emptyOutDir: true, target: "es2022" },
});
await extractEditor();
await writeResearchStencils(
  path.resolve("dist-ui/stencils/dashbear-research.xml"),
);
