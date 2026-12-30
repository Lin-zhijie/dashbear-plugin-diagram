import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { setup, xml, alt } from "./fixtures.mjs";
import { createDashBearPlugin } from "../dist/plugin.js";
import { hash } from "../dist/core/storage.js";
import { startServer } from "../dist/standalone/server.js";

const index = (root) => path.join(root, "diagrams", "README.md");
const inspect = async (call) => (await call("background.inspect", {})).backgroundIssues;
const repair = async (call, ...issues) =>
  (await call("background.repair", { ids: issues.map((issue) => issue.id) })).backgroundIssues;

test("缺索引从画廊直接报告，单图体检返回全库，重启稳定，跨课题与过期选择不能写入", async (t) => {
  const { root, call, create } = await setup(t);
  assert.deepEqual(await inspect(call), []);
  assert.deepEqual(await repair(call, { id: "a".repeat(64) }), []);
  assert.deepEqual(await fs.readdir(root), []);
  await create();
  await call("diagram.new", { key: "secret", title: "不能外传的标题", xml });
  assert.deepEqual(await inspect(call), []);
  await fs.unlink(index(root));
  const issues = (await call("diagram.gallery")).backgroundIssues;
  assert.equal(issues.length, 1);
  assert.equal(issues[0].code, "diagram-index-missing");
  assert.equal(issues[0].mode, "auto");
  assert.doesNotMatch(JSON.stringify(issues), /secret|不能外传|fig1|diagrams/);
  const restarted = createDashBearPlugin();
  assert.deepEqual(await inspect((action, args) => restarted.handleBridgeAction(
    { workspaceRoot: root, scopeId: "t" }, action, args)), issues);
  assert.deepEqual((await call("diagram.list")).backgroundIssues, issues);
  assert.deepEqual((await call("diagram.check", { key: "fig1" })).backgroundIssues, issues);

  const other = await setup(t);
  await other.create();
  await other.call("diagram.new", { key: "secret", title: "不能外传的标题", xml });
  await fs.unlink(index(other.root));
  const otherIssues = await inspect(other.call);
  assert.notEqual(otherIssues[0].id, issues[0].id);
  assert.deepEqual(await repair(other.call, ...issues), otherIssues);
  await assert.rejects(fs.stat(index(other.root)), { code: "ENOENT" });

  const record = path.join(root, "diagrams", "items", "secret", "record.json");
  const saved = JSON.parse(await fs.readFile(record, "utf8"));
  await fs.writeFile(record, JSON.stringify({ ...saved, title: "更新后的标题" }));
  const changed = await repair(call, ...issues);
  assert.equal(changed[0].key, issues[0].key);
  assert.notEqual(changed[0].id, issues[0].id);
  await assert.rejects(fs.stat(index(root)), { code: "ENOENT" });
  assert.deepEqual(await repair(call, ...changed), []);
  assert.match(await fs.readFile(index(root), "utf8"), /更新后的标题/);
  const writes = t.mock.method(fs, "rename").mock;
  assert.deepEqual(await repair(call, ...changed), []);
  assert.equal(writes.callCount(), 0);
});

test("旧的自动索引更新前留存原文，已发布图件丢失、过期与外部改图只诊断", async (t) => {
  const { root, call, create, item, source } = await setup(t);
  await create();
  const previous = await fs.readFile(index(root), "utf8");
  const record = path.join(item, "record.json");
  const raw = JSON.parse(await fs.readFile(record, "utf8"));
  const updated = JSON.stringify({ ...raw, renderedFormats: { png: hash(xml), svg: hash(xml) } });
  await fs.writeFile(record, updated);
  await fs.writeFile(source, alt);
  await fs.writeFile(path.join(item, "thumb.png"), "人工修改过的导出件");
  const issues = await inspect(call);
  assert.deepEqual(issues.map((i) => i.code).sort(), [
    "diagram-exports-missing", "diagram-exports-stale", "diagram-index-stale", "diagram-source-changed",
  ]);
  const observed = issues.filter((i) => i.mode === "observe");
  assert.equal(observed.length, 3);
  assert.deepEqual(await repair(call, ...observed), issues);
  assert.equal(await fs.readFile(index(root), "utf8"), previous);
  const history = path.join(root, "diagrams", "history");
  const backup = path.join(history, "index-" + hash(previous) + ".md");
  await fs.mkdir(history);
  await fs.writeFile(backup, "不同的原文");
  await assert.rejects(repair(call, ...issues), /备份不一致/);
  assert.equal(await fs.readFile(index(root), "utf8"), previous);
  await fs.unlink(backup);
  assert.deepEqual(await repair(call, ...issues), observed);
  assert.deepEqual(await inspect(call), observed);
  assert.equal(await fs.readFile(backup, "utf8"), previous);
  assert.match(await fs.readFile(index(root), "utf8"), /已保护/);
  assert.equal(await fs.readFile(record, "utf8"), updated);
  assert.equal(await fs.readFile(source, "utf8"), alt);
  assert.equal(await fs.readFile(path.join(item, "thumb.png"), "utf8"), "人工修改过的导出件");
  await fs.writeFile(index(root), previous);
  assert.deepEqual(await repair(call, ...issues), observed);
  assert.equal((await fs.readdir(history)).length, 1);
});

test("旧版无摘要索引可读，手改索引、缺失源图和越界链接拒绝后台覆盖", async (t) => {
  const { call, create, root, source } = await setup(t);
  await create();
  const generated = await fs.readFile(index(root), "utf8");
  await fs.writeFile(index(root), generated.split("<!--")[0]);
  assert.deepEqual(await inspect(call), []);
  const manual = generated.replace("fig1", "手改标题");
  await fs.writeFile(index(root), manual);
  const [issue] = await inspect(call);
  assert.equal(issue.mode, "observe");
  assert.equal(issue.code, "diagram-index-custom");
  assert.deepEqual(await repair(call, issue), [issue]);
  assert.equal(await fs.readFile(index(root), "utf8"), manual);
  await call("diagram.new", { key: "fig2", xml });
  await fs.unlink(index(root));
  const pending = await inspect(call);
  await fs.unlink(source);
  await assert.rejects(call("diagram.gallery"), /不完整/);
  const blocked = await repair(call, ...pending);
  assert.deepEqual(blocked.map((i) => i.code), ["diagram-item-incomplete"]);
  await assert.rejects(fs.stat(index(root)), { code: "ENOENT" });
  await fs.writeFile(source, xml);
  const outside = path.join(root, "outside");
  await fs.mkdir(outside);
  await fs.symlink(outside, index(root), "junction");
  assert.equal((await call("diagram.gallery")).backgroundIssues, undefined);
  await assert.rejects(inspect(call), /符号链接/);
  await assert.rejects(repair(call, ...pending), /符号链接/);
  assert.deepEqual(await fs.readdir(outside), []);
});

test("按样板创建的定量图缺少总索引，后台补建脚本入口，不执行脚本，不重置损坏的用户设置", async (t) => {
  const { root, call, item } = await setup(t);
  await call("pattern.init", { id: "sci-paper/quantitative-chart/pub-chart", key: "fig1" });
  const original = await fs.readFile(path.join(item, "sources", "chart.py"));
  const { backgroundIssues } = await call("diagram.gallery");
  assert.deepEqual(backgroundIssues.map((i) => i.code), ["diagram-index-missing"]);
  const groups = path.join(root, "diagrams", "groups.json");
  await fs.writeFile(groups, "损坏的分组记录");
  await assert.rejects(call("diagram.gallery"));
  const fromFailedTool = await inspect(call);
  assert.deepEqual(fromFailedTool.map((i) => i.code), ["diagram-settings-invalid", "diagram-index-missing"]);
  const remaining = await repair(call, ...fromFailedTool);
  assert.deepEqual(remaining, [fromFailedTool[0]]);
  assert.equal(await fs.readFile(groups, "utf8"), "损坏的分组记录");
  assert.match(await fs.readFile(index(root), "utf8"), /items\/fig1\/sources\/chart\.py/);
  assert.deepEqual(await fs.readFile(path.join(item, "sources", "chart.py")), original);
  await assert.rejects(fs.stat(path.join(item, "thumb.png")), { code: "ENOENT" });
});

test("仅嵌入宿主可交付后台选择，拒绝附加路径，独立 HTTP 禁止后台读写", async (t) => {
  const { call, root, create, overridePath } = await setup(t);
  await create();
  await fs.unlink(index(root));
  const [issue] = await inspect(call);
  await assert.rejects(call("background.inspect", { ids: [issue.id] }));
  await assert.rejects(call("background.repair", { ids: [issue.id], root }));
  await assert.rejects(call("background.repair", { ids: ["../file"] }));
  const { server, uiUrl } = await startServer(root, 0, overridePath);
  t.after(() => server.close());
  const post = (action, payload) => fetch(uiUrl + "/api/bridge/invoke", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ workspaceRoot: root, action, payload }),
  });
  for (const action of ["background.inspect", "background.repair"]) {
    const response = await post(action, action.endsWith("repair") ? { ids: [issue.id] } : {});
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /独立版/);
  }
  const gallery = await post("diagram.gallery", {});
  assert.equal(gallery.status, 200);
  assert.equal((await gallery.json()).backgroundIssues, undefined);
  await assert.rejects(fs.stat(index(root)), { code: "ENOENT" });
});
