import { writeFile } from "node:fs/promises";
import { catalog } from "../dist/cli/catalog.js";
import { createDashBearPlugin } from "../dist/plugin.js";
// 生成管理台静态目录，防止清单与构建路径漂移。
const { manifest } = createDashBearPlugin();
if (manifest.cli.executable !== "dashbear-" + manifest.id)
  throw Error("可执行名与插件不一致");
await writeFile(manifest.cli.catalog, JSON.stringify(catalog, null, 2) + "\n");
console.log("生成 CLI 目录，命令数", catalog.commands.length);
