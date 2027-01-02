import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { createDashBearPlugin } from "../dist/plugin.js";
import { catalog, scopedCatalog } from "../dist/cli/catalog.js";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

async function setup(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "db-expert-"));
  t.after(() => fs.rm(root, { recursive: true, force: true, maxRetries: 3 }));
  const key = "DASHBEAR_DIAGRAM_GUIDANCE_OVERRIDES_PATH";
  const original = process.env[key];
  process.env[key] = path.join(root, "overrides.json");
  t.after(() => {
    if (original === undefined) delete process.env[key];
    else process.env[key] = original;
  });
  for (const dir of ["input", "work", "output", "other"])
    await fs.mkdir(path.join(root, dir));
  return root;
}

const plugin = createDashBearPlugin();
const retired = /work\/diagrams|工具已绑定 work|向 output\/ 交付/;
function tools(scope) {
  const handlers = {};
  plugin.registerExpertTools({ registerTool(id, spec, execute) {
    assert.doesNotMatch(JSON.stringify(spec), retired);
    handlers[id] = execute;
  } }, scope);
  return handlers;
}

test("专家资料、预览和工具使用相同的领域指导", async t => {
  const root = await setup(t);
  const { expert } = plugin.manifest;
  const icon = await fs.readFile(new URL("../" + expert.icon, import.meta.url));
  assert.ok(icon.length < 256 * 1024 && icon.readUInt32BE(0) === 0x89504e47);
  const md = await fs.readFile(new URL("../" + expert.instructions, import.meta.url), "utf8");
  assert.ok(md.includes(expert.name));
  const snapshot = await plugin.getExpertGuidanceSnapshot();
  const guide = tools({ workspaceRoot: root }).diagram_get_guidance;
  const boot = (await guide({ category: "bootstrap" })).structuredContent;
  assert.equal(boot.philosophy, snapshot.philosophy);
  assert.deepEqual(boot.instructions, snapshot.instructions);
  assert.deepEqual(
    boot.cli.commands,
    scopedCatalog(true).commands.map((row) => row.command),
  );
  assert.ok(!boot.cli.commands.includes("doctor"));
  assert.equal(boot.cli.help, "dashbear plugin diagram --help --json");
  assert.match(boot.cli.hint, /配套/);
  assert.deepEqual(
    JSON.parse(cli(root, ["guide", "bootstrap"], {
      DASHBEAR_CLI_PREFIX: "dashbear plugin diagram",
      DASHBEAR_EXPERT_CLI: fileURLToPath(new URL("../dist/cli/main.js", import.meta.url)),
    }).text).cli,
    boot.cli,
  );
  const all = await guide({ category: "all" });
  assert.doesNotMatch(JSON.stringify({ md, boot, snapshot, all }), retired);
  assert.ok(snapshot.entries.length);
});

function cli(root, args, env = {}) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL("../dist/cli/main.js", import.meta.url)), ...args, "--json"], {
    encoding: "utf8", windowsHide: true,
    env: { ...process.env, DASHBEAR_EXPERT_ROOT: root, DASHBEAR_EXPERT_PLUGIN: "diagram", ...env },
  });
  return { ok: result.status === 0, text: result.stdout + result.stderr };
}

test("会话根与命令行工作目录分离，拒绝串库、错误身份、目录联接", async t => {
  const root = await setup(t);
  const elsewhere = path.join(root, "other");
  const list = ["list"];
  assert.equal(cli(root, [...list, "--root", elsewhere]).ok, false);
  assert.equal(cli(root, list, { DASHBEAR_EXPERT_PLUGIN: "news" }).ok, false);
  const boot = cli(root, ["guide", "bootstrap"]);
  assert.ok(boot.ok, boot.text);
  assert.doesNotMatch(boot.text, retired);
  assert.ok(!JSON.parse(boot.text).cli.commands.includes("doctor"));
  const help = cli(root, ["--help"]);
  assert.ok(help.ok, help.text);
  assert.doesNotMatch(help.text, retired);
  const helpCatalog = JSON.parse(help.text).catalog;
  assert.deepEqual(
    helpCatalog.commands.map((row) => row.command),
    catalog.commands
      .map((row) => row.command)
      .filter((name) => name !== "doctor"),
  );
  assert.doesNotMatch(JSON.parse(help.text).help, /\ndoctor /);
  assert.equal(cli(root, ["doctor"]).ok, false);
  assert.equal(cli(root, ["schema", "doctor"]).ok, false);
  await fs.symlink(elsewhere, path.join(root, "work", "linked"), "junction");
  assert.equal(cli(root, ["check", "--file", "work/linked/a.drawio"]).ok, false);
  assert.deepEqual(await fs.readdir(elsewhere), []);
});

test("旧宿主仍使用 work/ 作为 diagrams 的父目录", async t => {
  const root = await setup(t);
  const { xml } = await import("./fixtures.mjs");
  await fs.writeFile(path.join(root, "input/a.drawio"), xml);
  const result = cli(root, ["create", "--key", "first", "--file", "input/a.drawio"]);
  assert.ok(result.ok, result.text);
  assert.ok(await fs.stat(path.join(root, "work/diagrams/items/first/diagram.drawio")));
  await assert.rejects(fs.stat(path.join(root, "diagrams")));
  assert.equal(cli(root, ["list", "--root", "work/diagrams"]).ok, false);
});

test("从首次会话直接使用课题图示目录，私有草稿与多个关联 Run 可作输入", async t => {
  const base = await setup(t);
  const session = path.join(base, "session");
  const topic = path.join(base, "topic");
  const resident = path.join(topic, "diagrams");
  const runs = ["one", "two"].map(id => path.join(topic, "runs", "change", id));
  for (const dir of [session, ...runs]) await fs.mkdir(dir, { recursive: true });
  const env = { DASHBEAR_EXPERT_TOPIC_ROOT: topic, DASHBEAR_EXPERT_RESIDENT_ROOT: resident };
  const { xml } = await import("./fixtures.mjs");
  await fs.writeFile(path.join(session, "draft.drawio"), xml);
  const created = cli(session, ["create", "--key", "first", "--file", "draft.drawio"], env);
  assert.ok(created.ok, created.text);
  const source = path.join(resident, "items/first/diagram.drawio");
  assert.equal(await fs.readFile(source, "utf8"), xml);
  assert.deepEqual(await fs.readdir(session), ["draft.drawio"]);
  const check = (file, extra) => cli(session, ["check", "--file", file], { ...env, ...extra });
  assert.ok(check(source).ok);
  assert.equal(check(source, { DASHBEAR_EXPERT_RESIDENT_ROOT: topic }).ok, false);
  assert.equal(cli(session, ["list", "--root", session], env).ok, false);
  assert.match(cli(session, ["list", "--root", topic], env).text, /first/);
  for (const dir of runs) {
    const file = path.join(dir, "figure.drawio");
    await fs.writeFile(file, xml);
    assert.equal(check(file).ok, false);
    assert.ok(check(file, { DASHBEAR_EXPERT_RUN_ROOTS: JSON.stringify(runs) }).ok);
  }
  await fs.symlink(runs[0], path.join(resident, "linked"), "junction");
  assert.equal(check(path.join(resident, "linked/figure.drawio")).ok, false);
  const boot = cli(session, ["guide", "bootstrap"], env);
  assert.match(boot.text, /本课题 diagrams/);
  assert.doesNotMatch(boot.text, retired);
});

test("专家指导跨实例持久生效，恢复默认保留外部客户端的覆写", async t => {
  const root = await setup(t);
  const scope = { workspaceRoot: root };
  const bridge = (action, data) => plugin.handleBridgeAction(scope, "guidance." + action, data);
  const philosophy = { isBootstrapPhilosophy: true };
  await bridge("saveEntry", { ...philosophy, content: "外部专用" });
  const file = process.env.DASHBEAR_DIAGRAM_GUIDANCE_OVERRIDES_PATH;
  const external = await fs.readFile(file, "utf8");
  const initial = await plugin.getExpertGuidanceSnapshot();
  const entryId = initial.entries[0].id;
  assert.notEqual(initial.philosophy, "外部专用");
  const guide = tools(scope).diagram_get_guidance;
  const saved = await bridge("saveEntry", { expert: true, ...philosophy, content: "专家专用" });
  assert.equal(saved.philosophy, "专家专用");
  await bridge("saveEntry", { expert: true, entryId, content: "专家方法" });
  assert.equal((await bridge("getSnapshot", { expert: true })).philosophy, "专家专用");
  const snap = await createDashBearPlugin().getExpertGuidanceSnapshot();
  assert.equal(snap.entries.find(e => e.id === entryId).content, "专家方法");
  assert.equal((await guide({ category: "bootstrap" })).structuredContent.philosophy, "专家专用");
  assert.equal((await guide({ entryId })).structuredContent.entry.content, "专家方法");
  assert.match(cli(root, ["guide", "entry", entryId]).text, /专家方法/);
  assert.match(cli(root, ["guide", "bootstrap"]).text, /专家专用/);
  await bridge("resetEntry", { expert: true, entryId });
  await bridge("resetEntry", { expert: true, ...philosophy });
  assert.equal((await guide({ category: "bootstrap" })).structuredContent.philosophy, initial.philosophy);
  assert.equal((await guide({ entryId })).structuredContent.entry.content, initial.entries[0].content);
  assert.equal((await plugin.getGuidanceSnapshot("embedded")).philosophy, "外部专用");
  assert.equal(await fs.readFile(file, "utf8"), external);
});
