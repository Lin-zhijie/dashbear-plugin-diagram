import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Guidance } from "../dist/application/guidance.js";
import { listPatterns } from "../dist/core/patterns.js";

test("个人指导沿用原文件，隔离自定义目录和开发环境并尊重显式覆盖", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "diagram-home-"));
  const before = process.env;
  t.after(async () => {
    process.env = before;
    await fs.rm(root, { recursive: true, force: true });
  });
  process.env = { ...before, HOME: root, USERPROFILE: root, LOCALAPPDATA: root, APPDATA: root };
  delete process.env.DASHBEAR_HOME;
  delete process.env.DASHBEAR_DEV_PROFILE;
  delete process.env.DASHBEAR_DIAGRAM_GUIDANCE_OVERRIDES_PATH;
  const name = "guidance-overrides/diagram.json";
  const original = path.join(root, ".dashbear", name);
  await fs.mkdir(path.dirname(original), { recursive: true });
  const data = JSON.stringify({ customPhilosophy: "原规则", overrides: {} });
  await fs.writeFile(original, data);
  const read = async () => (await new Guidance("standalone").snapshot()).philosophy;
  const write = (content) => new Guidance("embedded").edit({ isBootstrapPhilosophy: true, content });
  assert.equal(await read(), "原规则");

  process.env.DASHBEAR_HOME = path.join(root, "自定义");
  assert.notEqual(await read(), "原规则");
  await write("个人规则");
  assert.equal(await read(), "个人规则");
  assert.match(await fs.readFile(path.join(process.env.DASHBEAR_HOME, name), "utf8"), /个人规则/);
  delete process.env.DASHBEAR_DIAGRAM_PATTERNS_DIR;
  const id = "key-rd-grant/overall-panorama/exhibition-real";
  await fs.cp(path.resolve("patterns", id), path.join(process.env.DASHBEAR_HOME, "diagram-patterns", id), { recursive: true });
  const source = async () => (await listPatterns()).patterns.find((p) => p.id === id).source;
  assert.equal(await source(), "user");
  await new Guidance("embedded", undefined, true).edit({ isBootstrapPhilosophy: true, content: "专家规则" });
  assert.equal(await read(), "个人规则");
  assert.match(await fs.readFile(path.join(process.env.DASHBEAR_HOME, name + ".expert.json"), "utf8"), /专家规则/);

  process.env.DASHBEAR_DEV_PROFILE = path.join(root, "dev");
  assert.equal(await source(), "builtin");
  assert.ok(!["原规则", "个人规则"].includes(await read()));
  await write("开发规则");
  assert.match(await fs.readFile(path.join(root, "dev", "DashBear", name), "utf8"), /开发规则/);
  process.env.DASHBEAR_DIAGRAM_GUIDANCE_OVERRIDES_PATH = path.join(root, "explicit.json");
  await write("显式规则");
  assert.match(await fs.readFile(path.join(root, "explicit.json"), "utf8"), /显式规则/);
  assert.equal(await fs.readFile(original, "utf8"), data);
});
