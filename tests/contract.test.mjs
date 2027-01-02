import test from "node:test";
import { McpServer } from "@modelcontextprotocol/server";
import assert from "node:assert/strict";
import { z } from "zod";
import path from "node:path";
import fs from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { renderPluginLayer1Section } from "@dashbear/plugin-sdk";
import {
  checkGuidance,
  catalog,
  parseArgs,
  schemaFor,
  scopedCatalog,
} from "../dist/cli/catalog.js";
import { setup, xml, alt } from "./fixtures.mjs";
import { startServer } from "../dist/standalone/server.js";
import { Guidance } from "../dist/application/guidance.js";
import { doctor } from "../dist/application/runtime.js";

test("SDK 实例、唯一引导工具及 L2 字符上限", async (t) => {
  const { plugin, overridePath } = await setup(t);
  assert.equal(plugin.manifest.displayName, "绘图");
  assert.equal(plugin.manifest.standaloneName, "绘图");
  const server = new McpServer({ name: "diagram-test", version: "0.1.0" });
  plugin.registerMcpTools(server, { mode: "embedded" }, { id: "test" });
  await server.close();
  const registered = [];
  plugin.registerMcpTools(
    { registerTool: (...a) => registered.push(a) },
    { mode: "embedded" },
    { id: "test", kind: "agent" },
  );
  assert.deepEqual(
    registered.map((x) => x[0]),
    ["diagram_get_guidance"],
  );
  assert.match(
    renderPluginLayer1Section([plugin.manifest]),
    /dashbear-diagram --help/,
  );
  const answer = await registered[0][2]({ category: "bootstrap" });
  const cli = answer.structuredContent.cli;
  assert.deepEqual(
    cli.commands,
    catalog.commands.map((row) => row.command),
  );
  assert.equal(cli.help, "dashbear plugin diagram --help --json");
  assert.match(cli.hint, /--help --json/);
  assert.match(cli.hint, /schema/);
  assert.match(cli.hint, /配套/);
  assert.match(cli.hint, /dashbear tool diagram_get_guidance -.*标准输入/);
  assert.deepEqual(Object.keys(cli), ["commands", "help", "hint"]);
  const outputSpec = registered[0][1].outputSchema;
  assert.ok(outputSpec);
  const outputJson = z.toJSONSchema(outputSpec, { io: "output" });
  assert.ok(outputJson.properties.cli);
  assert.notEqual(outputJson.additionalProperties, false);
  const parsed = await outputSpec["~standard"].validate(
    answer.structuredContent,
  );
  assert.ok(!parsed.issues);
  assert.deepEqual(parsed.value.cli, cli);
  for (const mode of ["standalone", "embedded"]) {
    const guide = await new Guidance(mode, overridePath).query({});
    if (mode === "embedded") {
      assert.deepEqual(guide, answer.structuredContent);
    } else {
      assert.match(guide.cli.help, /^node '.+[\\/]cli[\\/]main\.js' --help --json$/);
      assert.deepEqual(guide.cli.commands, cli.commands);
      const asHost = (text) => text.replaceAll("dashbear-diagram ", "dashbear plugin diagram ");
      assert.deepEqual({
        ...guide, cli, philosophy: asHost(guide.philosophy),
        instructions: [...guide.instructions.map(asHost), answer.structuredContent.instructions.at(-1)],
      }, answer.structuredContent);
      assert.match(answer.structuredContent.instructions.at(-1), /research_get_topic/);
      assert.doesNotMatch(JSON.stringify(guide), /diagram_get_guidance|research_get_topic|dashbear tool/);
    }
    t.diagnostic(
      mode +
        " philosophy=" +
        guide.philosophy.length +
        " entryIndex=" +
        JSON.stringify(guide.entryIndex).length,
    );
    assert.ok(guide.philosophy.length <= 2500);
    assert.ok(JSON.stringify(guide.entryIndex).length <= 2000);
    assert.equal(guide.entryIndex.length, 6);
    for (const row of guide.entryIndex)
      assert.deepEqual(Object.keys(row), [
        "id",
        "title",
        "summary",
        "triggers",
      ]);
  }
});
test("DIY 经验、内置覆写、停用、个人哲学与恢复在双模共享", async (t) => {
  const { call, overridePath } = await setup(t);
  const g = new Guidance("standalone", overridePath);
  const entryId = "general-visual-hierarchy";
  const before = await call("guidance.getSnapshot");
  await call("guidance.saveEntry", { entryId, content: "更新" });
  assert.equal((await g.query({ entryId })).entry.content, "更新");
  await call("guidance.saveEntry", { entryId, status: "disabled" });
  await assert.rejects(g.query({ entryId }));
  await call("guidance.resetEntry", { entryId });
  const custom = await call("guidance.saveEntry", {
    title: "个人",
    content: "画图经验",
  });
  const row = custom.entries.at(-1);
  assert.equal(row.builtin, false);
  await call("guidance.resetEntry", { entryId: row.id });
  await call("guidance.saveEntry", {
    isBootstrapPhilosophy: true,
    content: "原则",
  });
  assert.equal((await g.query({})).philosophy, "原则");
  await assert.rejects(
    call("guidance.saveEntry", {
      isBootstrapPhilosophy: true,
      content: "图".repeat(2501),
    }),
  );
  await assert.rejects(
    call("guidance.saveEntry", { entryId, summary: "图".repeat(2001) }),
  );
  await call("guidance.resetEntry", { isBootstrapPhilosophy: true });
  assert.deepEqual(await call("guidance.getSnapshot"), before);
});
test("CLI 目录、参数类型、示例与 JSON Schema 同源", async () => {
  assert.deepEqual(
    JSON.parse(await fs.readFile("dist/cli/catalog.json", "utf8")),
    catalog,
  );
  assert.equal(catalog.commands.length, 42);
  for (const required of [
    "audit-deck",
    "asset crop-pdf",
    "asset embed-pack",
    "pattern list",
    "pattern search",
    "pattern show",
    "pattern init",
    "template list",
    "template init",
    "primitive list",
    "primitive emit",
    "compile",
    "patch",
    "review record",
    "review show",
    "archive",
    "unarchive",
    "group delete",
  ]) {
    assert.ok(
      catalog.commands.some((row) => row.command === required),
      `缺少新版 CLI 命令 ${required}`,
    );
  }
  assert.equal(scopedCatalog(false), catalog);
  assert.deepEqual(
    scopedCatalog(true).commands.map((row) => row.command),
    catalog.commands
      .map((row) => row.command)
      .filter((name) => name !== "doctor"),
  );
  for (const row of catalog.commands) {
    const schema = schemaFor(row.command);
    for (const opt of row.flags) {
      const field = opt.name
        .slice(2)
        .replace(/-([a-z])/g, (_, s) => s.toUpperCase());
      assert.equal(opt.type, schema.properties[field].type);
      assert.equal(opt.required, schema.required?.includes(field) ?? false);
    }
    for (const ex of row.examples)
      assert.equal(parseArgs(ex.split(" ").slice(1)).command, row.command);
  }
  assert.equal(
    parseArgs(["update", "--file=a=b", "--key=test", "--no-force"]).flags.force,
    false,
  );
  assert.equal(
    parseArgs(["update", "--file=a=b", "--key=test", "--force=true"]).flags
      .file,
    "a=b",
  );
  assert.throws(() => parseArgs(["create", "--force=maybe"]));
  assert.throws(() => parseArgs(["check", "--unknown"]));
});
test("doctor 对真实引导自检并识别虚构命令", async (t) => {
  const { overridePath } = await setup(t);
  const g = new Guidance("embedded", overridePath);
  const d = await doctor(g);
  assert.ok(d.ok);
  assert.ok(d.catalogMatches);
  assert.ok(d.guidance.checked >= 5);
  assert.deepEqual(
    checkGuidance(["dashbear plugin diagram variant lost --key hi"]).missing,
    ["variant lost"],
  );
  await g.edit({ title: "不存在", content: "dashbear-diagram bogus" });
  assert.equal((await doctor(g)).ok, false);
});
test("实跑 CLI，强制更新留备份，render 参数校验", async (t) => {
  const { root, overridePath, source } = await setup(t);
  const run = (...args) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        ["dist/cli/main.js", ...args, "--root", root, "--json"],
        {
          encoding: "utf8",
          stdio: "pipe",
          env: {
            ...process.env,
            DASHBEAR_DIAGRAM_GUIDANCE_OVERRIDES_PATH: overridePath,
          },
        },
      ),
    );
  const file = path.join(root, "in.drawio");
  await fs.writeFile(file, xml);
  assert.equal(run("--help").catalog.commands.length, 42);
  assert.ok(
    run("--help").catalog.commands.some((row) => row.command === "doctor"),
  );
  const boot = run("guide", "bootstrap");
  assert.deepEqual(
    boot.cli.commands,
    catalog.commands.map((row) => row.command),
  );
  assert.match(boot.cli.help, /^node '.+[\\/]cli[\\/]main\.js' --help --json$/);
  assert.match(boot.cli.hint, /schema/);
  const checkedFile = run("check", "--file", file);
  assert.equal(checkedFile.pages[0].nodes, 2);
  assert.ok(["pass", "warn", "fail"].includes(checkedFile.gate));
  assert.ok(typeof checkedFile.profile === "string");
  assert.ok(typeof checkedFile.summary?.whitespaceRatio === "number");
  assert.ok(Array.isArray(checkedFile.issues));
  run("import", "--key=fig1", "--file", file);
  const base = run("show", "--key=fig1").actualSha256;
  const proposal = run(
    "variant",
    "add",
    "--name=page",
    "--key=fig1",
    "--file",
    file,
    "--base-sha256",
    base,
  );
  assert.equal(proposal.baseSha256, base);
  await fs.writeFile(source, alt);
  assert.throws(
    () => run("update", "--key=fig1", "--file", file, "--no-force"),
    /--variant/,
  );
  run("update", "--key=fig1", "--file", file, "--variant=try");
  run("variant", "promote", "--key=fig1", "--name=try", "--force");
  assert.equal(run("show", "--key=fig1").history.length, 1);
  assert.match(
    run("guide", "entry", "drawio-xml-craft").entry.content,
    /mxGraphModel/,
  );
  assert.throws(() => run("render", "--key=fig1", "--all-stale"), /all-stale/);
});
test("独立服务健康探测、目录切换、请求隔离、双模共享存储", async (t) => {
  const { root, overridePath, create } = await setup(t);
  await create();
  const { server, uiUrl } = await startServer(root, 0, overridePath);
  t.after(() => server.close());
  const post = (url, body, origin = uiUrl) =>
    fetch(uiUrl + url, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  assert.equal((await fetch(uiUrl + "/health")).status, 200);
  assert.equal((await fetch(uiUrl + "/mcp")).status, 404);
  assert.match(await (await fetch(uiUrl)).text(), /<title>绘图 · DashBear Diagram<\/title>/);
  const payload = { workspaceRoot: root, action: "diagram.list" };
  assert.equal(
    (await post("/api/bridge/invoke", payload, "https://example.org")).status,
    403,
  );
  assert.equal(
    (await (await post("/api/bridge/invoke", payload)).json()).items.length,
    1,
  );
  assert.equal(
    (
      await post("/api/workspace", {
        workspaceRoot: path.join(root, "diagrams"),
      })
    ).status,
    200,
  );
  assert.equal((await post("/api/bridge/invoke", payload)).status, 409);
});
