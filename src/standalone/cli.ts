#!/usr/bin/env node
import { parseArgs } from "node:util";
import path from "node:path";
import { startServer } from "./server.js";
// 宿主启动时以 --root 传入当前课题目录。
const { values } = parseArgs({
  options: { root: { type: "string" }, port: { type: "string" } },
});
const { uiUrl } = await startServer(
  path.resolve(values.root ?? "."),
  Number(values.port ?? 46210),
);
console.log(uiUrl);
