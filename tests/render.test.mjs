import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { setup, xml, alt } from "./fixtures.mjs";
import { hash } from "../dist/core/storage.js";
import { parseArgs } from "../dist/cli/catalog.js";
import { startServer } from "../dist/standalone/server.js";

const key = "fig1";
const png =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=";
const svg =
  "data:image/svg+xml;base64," +
  Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>',
  ).toString("base64");
test("渲染参数支持位置标识、变体、格式选择、批量修复", () => {
  const { flags } = parseArgs([
    "render",
    "fig1",
    "--variant",
    "v2",
    "--formats=svg,pdf",
  ]);
  assert.deepEqual(flags, { key, variant: "v2", formats: "svg,pdf" });
  assert.ok(parseArgs(["render", "--all-stale"]).flags.allStale);
  assert.throws(() => parseArgs(["render", "fig1", "--key=fig2"]));
});
test("只发布匹配快照的导出件，单格式刷新不污染其他格式", async (t) => {
  const { create, call, item } = await setup(t);
  await create();
  const publish = (expectSha256, files) =>
    call("diagram.saveExports", { key, expectSha256, files });
  await publish(hash(xml), { png, svg });
  const before = await call("diagram.show", { key });
  assert.equal(before.renderedFromSha256, hash(xml));
  assert.deepEqual(before.missing, ["exports/figure.pdf"]);
  await call("diagram.save", { key, expectSha256: hash(xml), xml: alt });
  await assert.rejects(publish(hash(xml), { png }), /已变化/);
  await publish(hash(alt), { svg });
  const check = await call("diagram.check", { key });
  assert.deepEqual(check.stale, ["thumb.png"]);
  assert.equal(check.editedBy, "human");
  await assert.rejects(publish(hash(alt), { png: "not png" }));
  await assert.rejects(publish(hash(alt), { pdf: "invalid" }));
  assert.equal(
    (await fs.readFile(path.join(item, "thumb.png"))).toString("base64"),
    png.split(",")[1],
  );
});
test("保存预览只更新当前源图的缓存，保留各格式导出状态", async (t) => {
  const { call, item } = await setup(t);
  const preview = path.join(item, "preview.png");
  const save = (content, image = png) =>
    call("diagram.savePreview", {
      key,
      expectSha256: hash(content),
      png: image,
    });
  const show = () => call("diagram.show", { key });
  await call("diagram.new", { key, xml });
  const before = await show();
  await save(xml);
  const current = await show();
  assert.equal(current.previewFile, "preview.png");
  assert.equal(current.previewFromSha256, hash(xml));
  const previewVersion = async () => (await call("diagram.gallery")).items[0].previewVersion;
  const version = await previewVersion();
  assert.ok(version);
  assert.equal(await previewVersion(), version);
  const earlier = new Date(Date.now() - 60_000);
  await fs.utimes(preview, earlier, earlier);
  assert.notEqual(await previewVersion(), version);
  assert.equal(current.renderedFormats, undefined);
  assert.equal(current.renderedFromSha256, undefined);
  assert.deepEqual(current.missing, before.missing);
  assert.deepEqual(current.history, before.history);
  assert.equal(current.updatedAt, before.updatedAt);
  assert.equal(
    (await fs.readFile(preview)).toString("base64"),
    png.split(",")[1],
  );
  await call("diagram.saveExports", {
    key,
    expectSha256: hash(xml),
    files: { png, svg },
  });
  assert.equal((await show()).previewFile, "thumb.png");
  await call("diagram.save", { key, xml: alt, expectSha256: hash(xml) });
  assert.equal((await show()).previewFile, null);
  await assert.rejects(save(alt, svg), /导出格式不符/);
  await save(alt);
  await assert.rejects(save(xml), /已变化/);
  const edited = await show();
  assert.equal(edited.previewFile, "preview.png");
  assert.equal(edited.previewFromSha256, hash(alt));
  assert.deepEqual(edited.stale, ["thumb.png", "exports/figure.svg"]);
  assert.equal(edited.renderedFromSha256, hash(xml));
  await fs.unlink(preview);
  assert.equal((await show()).previewFile, null);
});
test("编辑器新建、保存与变体转正要求实际摘要且保护人工源图", async (t) => {
  const { call, source } = await setup(t);
  await call("diagram.new", { key, xml });
  await assert.rejects(call("diagram.new", { key, xml: alt }));
  await assert.rejects(
    call("diagram.save", { key, xml: alt, expectSha256: hash(alt) }),
  );
  await call("variant.add", { key, name: "v2", xml: alt });
  await assert.rejects(
    call("diagram.adopt", { key, name: "v2", expectSha256: hash(alt) }),
  );
  await call("diagram.adopt", { key, name: "v2", expectSha256: hash(xml) });
  const row = await call("diagram.show", { key });
  assert.equal(row.protected, true);
  assert.equal(row.history.length, 1);
  assert.equal(row.variantCount, 2);
  assert.equal(await fs.readFile(source, "utf8"), alt);
  await assert.rejects(call("diagram.update", { key, xml }), /--variant/);
});
test("缩略图预览与静态根隔离，令牌随工作区失效", async (t) => {
  const { root, create, call } = await setup(t);
  await create();
  await call("diagram.saveExports", {
    key,
    expectSha256: hash(xml),
    files: { png },
  });
  const { server, uiUrl } = await startServer(root, 0);
  t.after(() => server.close());
  const { previewBase } = await (await fetch(uiUrl + "/api/state")).json();
  await call("diagram.savePreview", { key, expectSha256: hash(xml), png });
  const cacheUrl = uiUrl + previewBase + key + "/preview.png";
  const cache = await fetch(cacheUrl);
  assert.equal(cache.headers.get("content-type"), "image/png");
  assert.equal(
    Buffer.from(await cache.arrayBuffer()).toString("base64"),
    png.split(",")[1],
  );
  assert.equal(
    (await fetch(uiUrl + previewBase + key + "/other.png")).status,
    404,
  );
  const url = uiUrl + previewBase + key + "/thumb.png";
  const res = await fetch(url);
  assert.equal(res.headers.get("content-type"), "image/png");
  assert.match(res.headers.get("content-security-policy"), /sandbox/);
  assert.equal(
    (await fetch(uiUrl + previewBase + key + "/diagram.drawio")).status,
    404,
  );
  const editor = await fetch(uiUrl + "/editor/index.html?embed=1");
  assert.equal(editor.status, 200);
  assert.match(await editor.text(), /Content-Security-Policy/);
  assert.equal(
    (await fetch(uiUrl + "/assets/%2e%2e%2fpackage.json")).status,
    400,
  );
  await fetch(uiUrl + "/api/workspace", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ workspaceRoot: path.join(root, "diagrams") }),
  });
  assert.equal((await fetch(url)).status, 404);
  assert.equal((await fetch(cacheUrl)).status, 404);
});
