import { writeFile } from "node:fs/promises";
import path from "node:path";
import { catalog } from "../dist/cli/catalog.js";
import { createDashBearPlugin } from "../dist/plugin.js";
import { writeResearchStencils } from "../dist/core/stencils.js";
// 生成管理台静态目录与科研元件库，防止清单与构建路径漂移。
const { manifest } = createDashBearPlugin();
if (manifest.cli.executable !== "dashbear-" + manifest.id)
  throw Error("可执行名与插件不一致");
await writeFile(manifest.cli.catalog, JSON.stringify(catalog, null, 2) + "\n");
const stencilRes = await writeResearchStencils(
  path.resolve("dist-ui/stencils/dashbear-research.xml"),
);
console.log(
  "生成 CLI 目录，命令数",
  catalog.commands.length,
  "| 科研元件库",
  stencilRes.count,
  "项",
);
