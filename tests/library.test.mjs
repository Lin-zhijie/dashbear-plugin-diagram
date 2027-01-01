import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs/promises";
import { SaxesParser } from "saxes";
import { setup, xml, alt } from "./fixtures.mjs";
import { atomic, hash } from "../dist/core/storage.js";

test("图示链接只交付对应版本的有效预览，缺失和过期导出交由工作台定位", async (t) => {
  const { create, item, call } = await setup(t);
  await create();
  await call("variant.add", { key: "fig1", name: "v2", xml: alt });
  const pathOf = "diagrams/items/fig1/";
  const branch = pathOf + "variants/v2.drawio";
  const preview = async (payload) => (await call("object.preview", { kind: "diagram", ...payload })).preview;
  const record = path.join(item, "record.json");
  const data = JSON.parse(await fs.readFile(record, "utf8"));
  data.renderedFormats = { png: hash(xml), svg: hash(alt) };
  data.variantRenders = { v2: { renderedFormats: { svg: hash(alt) } } };
  await fs.writeFile(record, JSON.stringify(data));
  await fs.writeFile(path.join(item, "thumb.png"), "main");
  for (const folder of ["exports", "variants/v2/exports"]) {
    await fs.mkdir(path.join(item, folder), { recursive: true });
    await fs.writeFile(path.join(item, folder, "figure.svg"), "<svg/>");
  }
  assert.equal((await preview({ key: "fig1" })).path, pathOf + "thumb.png");
  assert.equal((await preview({ path: branch })).path, pathOf + "variants/v2/exports/figure.svg");
  assert.equal((await preview({ key: "fig1", path: branch })).path, pathOf + "variants/v2/exports/figure.svg");
  for (const request of [{ key: "fig2", path: branch }, { key: "fig1", page: 2 },
    { key: "fig1", anchor: "a" }, { path: pathOf + "variants/lost.drawio" }])
    assert.equal(await preview(request), null);
  await fs.writeFile(path.join(item, "variants/v2.drawio"), xml);
  assert.equal(await preview({ key: "fig1", path: branch }), null);
});

test("排他发布、陈旧快照与临时文件回收", async (t) => {
  const { source, item } = await setup(t);
  await atomic(source, xml, null);
  await assert.rejects(atomic(source, alt, null));
  await assert.rejects(atomic(source, alt, "wrong"));
  assert.deepEqual(await fs.readdir(item), ["diagram.drawio"]);
  assert.equal(await fs.readFile(source, "utf8"), xml);
});
test("并发创建只有一个成功，锁释放，目录可重建", async (t) => {
  const { create, root, call } = await setup(t);
  const results = await Promise.allSettled([create(), create()]);
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  const dir = path.join(root, "diagrams");
  await assert.rejects(fs.stat(path.join(dir, ".diagram.lock")));
  await fs.unlink(path.join(dir, "README.md"));
  await call("diagram.sync");
  assert.match(await fs.readFile(path.join(dir, "README.md"), "utf8"), /fig1/);
  assert.equal(
    (await call("diagram.check", { key: "fig1" })).missing.length,
    3,
  );
});
test("禁止路径穿越、软链接和超限 XML", async (t) => {
  const { root, call, create } = await setup(t);
  await assert.rejects(call("diagram.create", { key: "../escape", xml }));
  await assert.rejects(
    call("diagram.create", { key: "a", xml: "a".repeat(8388609) }),
    /8 MiB/,
  );
  await assert.rejects(call("diagram.create", { key: "a", file: "raw", xml }));
  const target = path.join(root, "outside");
  await fs.mkdir(target);
  await fs.mkdir(path.join(root, "diagrams", "items"), { recursive: true });
  await fs.symlink(
    target,
    path.join(root, "diagrams", "items", "fig1"),
    "junction",
  );
  await assert.rejects(create(), /符号链接/);
  assert.deepEqual(await fs.readdir(target), []);
});
test("人工精修按读取摘要保存，拒绝 AI 覆写及变体复写", async (t) => {
  const { create, source, call } = await setup(t);
  await create();
  const key = "fig1";
  await assert.rejects(call("diagram.save", { key, xml: alt, expect: "old" }));
  await call("diagram.save", { key, xml: alt, expect: hash(xml) });
  await assert.rejects(call("diagram.update", { key, xml }), /--variant/);
  await assert.rejects(create(), /--variant/);
  await call("variant.add", { key, name: "v2", xml });
  await assert.rejects(call("variant.add", { key, name: "v2", xml: alt }));
  await assert.rejects(
    call("variant.promote", { key, name: "v2" }),
    /--variant/,
  );
  assert.ok((await call("variant.list", { key })).variants.includes("v2"));
  assert.equal(await fs.readFile(source, "utf8"), alt);
  const s = await call("diagram.show", { key });
  assert.equal(s.editedBy, "human");
  assert.equal(s.contentSha256, hash(alt));
});
test("候选保留来源版本，采用时重读文件并核对主图和候选摘要", async (t) => {
  const { create, source, call, item } = await setup(t);
  await create();
  const key = "fig1",
    name = "other";
  const params = { key, name, xml: alt, baseSha256: hash(xml) };
  await assert.rejects(call("variant.add", { ...params, baseSha256: "bad" }));
  const proposal = await call("variant.add", params);
  assert.equal(proposal.variantSha256, hash(alt));
  const compared = await call("diagram.compare", { key, name });
  assert.equal(compared.sourceXml, xml);
  assert.equal(compared.xml, alt);
  assert.equal(compared.baseSha256, hash(xml));
  const apply = {
    key,
    name,
    expectSha256: compared.sourceSha256,
    variantSha256: compared.variantSha256,
  };
  const updated = xml.replace("Input", "Manual");
  await call("diagram.save", { key, xml: updated, expectSha256: hash(xml) });
  await assert.rejects(call("diagram.adopt", apply), /源图已变化/);
  await assert.rejects(
    call("diagram.adopt", { ...apply, expectSha256: hash(updated) }),
    /旧版/,
  );
  await call("variant.add", { ...params, name: "late" });
  await assert.rejects(
    call("diagram.adopt", {
      ...apply,
      name: "late",
      expectSha256: hash(updated),
    }),
    /旧版/,
  );
  assert.equal(await fs.readFile(source, "utf8"), updated);
  await call("variant.add", {
    ...params,
    name: "fresh",
    baseSha256: hash(updated),
  });
  await fs.writeFile(path.join(item, "variants/fresh.drawio"), xml);
  assert.equal(
    (await call("diagram.compare", { key, name: "fresh" })).changed,
    true,
  );
  await assert.rejects(
    call("diagram.adopt", {
      ...apply,
      name: "fresh",
      expectSha256: hash(updated),
    }),
    /候选已变化/,
  );
  await call("variant.add", {
    ...params,
    name: "last",
    baseSha256: hash(updated),
  });
  const { record } = await call("diagram.adopt", {
    ...apply,
    name: "last",
    expectSha256: hash(updated),
  });
  assert.equal(await fs.readFile(source, "utf8"), alt);
  const history = record.history.at(-1);
  assert.equal(history.adoptedVariant, "last");
  assert.equal(history.adoptedSha256, hash(alt));
  assert.equal(
    await fs.readFile(path.join(item, history.backup), "utf8"),
    updated,
  );
});
test("外部改动不能被标注和同步洗掉，强制替换先保留前版及摘要", async (t) => {
  const { create, source, call, item, root } = await setup(t);
  const { library } = await import("../dist/application/library.js");
  const key = "fig1";
  await create();
  await fs.writeFile(source, alt);
  await call("diagram.annotate", { key, note: "reviewed" });
  await call("diagram.sync");
  await assert.rejects(call("diagram.update", { key, xml }), /--variant/);
  await assert.rejects(call("diagram.update", { key, xml, force: true }));
  await library(root, "update", { key, xml, force: true });
  const s = await call("diagram.show", { key });
  assert.equal(s.history[0].contentSha256, hash(alt));
  assert.equal(
    await fs.readFile(path.join(item, s.history[0].backup), "utf8"),
    alt,
  );
  assert.equal(s.xml, xml);
});
test("外改压缩图报告格式事实，保留其他图示的可读性", async (t) => {
  const { create, call, source } = await setup(t);
  await create();
  await fs.writeFile(source, "<mxfile><diagram>compressed</diagram></mxfile>");
  await call("diagram.create", { key: "fig2", xml });
  const { items } = await call("diagram.check");
  const broken = items.find((r) => r.key === "fig1");
  assert.equal(broken.check.valid, false);
  assert.equal(broken.protected, true);
  assert.match(broken.next, /general-primitives-and-craft/);
  assert.equal(items.find((r) => r.key === "fig2").check.valid, true);
});
test("画廊每图只读一次，按实测源图和色板复用体检，实时更新分组、变体和保护状态", async (t) => {
  const { create, call, item, source } = await setup(t);
  await create();
  await call("diagram.create", { key: "fig2", xml: alt, diagramType: "pipeline" });
  await call("group.create", { group: "自动", diagramType: "pipeline" });
  await call("group.create", { group: "空组" });
  await call("palette.set", { palette: "paul-tol-bright" });
  const { items } = await call("diagram.check");
  const { groups } = await call("group.list");
  const colors = await call("palette.list");
  const read = t.mock.method(fs, "readFile").mock;
  const dirs = t.mock.method(fs, "readdir").mock;
  const parse = t.mock.method(SaxesParser.prototype, "write").mock;
  const parsed = () => parse.calls.filter((c) => typeof c.arguments[0] === "string").length;
  const gallery = () => call("diagram.gallery");
  const first = await gallery();
  assert.equal(dirs.calls.filter((c) => c.arguments[0] === path.dirname(item)).length, 1);
  for (const file of ["diagram.drawio", "record.json"])
    assert.equal(read.calls.filter((c) => path.basename(c.arguments[0]) === file).length, 2);
  assert.equal(parsed(), 2);
  assert.deepEqual(first.groups, groups);
  assert.deepEqual(first.palettes, colors.palettes);
  assert.equal(first.active, colors.active);
  assert.deepEqual(first.items.map(({ previewVersion, ...row }) => row), items);
  first.items[0].check.pages.length = 0;
  const again = await gallery();
  assert.deepEqual(again.items[0].check, items[0].check);
  assert.equal(parsed(), 2);
  const key = "fig1";
  await call("group.add", { group: "空组", key });
  await call("variant.add", { key, name: "fresh", xml: alt });
  await call("diagram.annotate", { key, palette: colors.active });
  parse.resetCalls();
  const changed = await gallery();
  const row = changed.items.find((r) => r.key === key);
  assert.equal(row.check.palette, colors.active);
  assert.equal(row.variantCount, 1);
  assert.deepEqual(changed.groups.find((g) => g.name === "空组").keys, [key]);
  assert.equal(parsed(), 1);
  const bad = "<mxfile><diagram>compressed</diagram></mxfile>";
  await fs.writeFile(source, bad);
  const broken = (await gallery()).items.find((r) => r.key === key);
  assert.equal(broken.actualSha256, hash(bad));
  assert.equal(broken.protected, true);
  assert.equal(broken.check.valid, false);
  assert.match(broken.next, /general-primitives-and-craft/);
  await assert.rejects(call("diagram.save", { key, xml, expectSha256: hash(xml) }), /已变化/);
  await assert.rejects(call("diagram.gallery", { root: ".." }));
});
test("多对多普通组、动态类型组、课题分布、色板和概览", async (t) => {
  const { call } = await setup(t);
  const key = "fig1";
  await call("palette.set", { palette: "paul-tol-bright" });
  await call("diagram.create", { key, xml, diagramType: "pipeline" });
  for (const group of ["甲", "乙"]) {
    await call("group.create", { group });
    await call("group.add", { key, group });
  }
  await call("group.create", { group: "自动", diagramType: "pipeline" });
  const s = await call("diagram.show", { key });
  assert.deepEqual(s.groups, ["甲", "乙", "自动"]);
  assert.equal(s.distribution.pipeline, 1);
  assert.equal(s.palette, "paul-tol-bright");
  await call("group.remove", { key, group: "甲" });
  await call("diagram.annotate", { key, diagramType: "other" });
  assert.deepEqual((await call("diagram.show", { key })).groups, ["乙"]);
  assert.equal((await call("overview.summary")).metrics[0].value, 1);
});
test("产物工作区：清单声明、README 温和冷启动、--rationale、check 落盘与桥接动作", async (t) => {
  const { call, item, plugin, root } = await setup(t);
  assert.deepEqual(plugin.manifest.artifactWorkspace, {
    action: "object.workspace",
    listAction: "object.workspaces",
    assetAction: "object.asset",
  });
  await call("diagram.create", {
    key: "fig1",
    xml,
    title: "总架构图",
    note: "核心机制",
  });
  const readmePath = path.join(item, "README.md");
  const initialReadme = await fs.readFile(readmePath, "utf8");
  assert.match(initialReadme, /总架构图/);
  assert.match(initialReadme, /sources\//);
  assert.match(initialReadme, /reviews\//);
  assert.match(initialReadme, /## 演进与改版记录/);

  // 确认未预建空的 sources/ 与 reviews/ 目录
  await assert.rejects(fs.stat(path.join(item, "sources")));
  await assert.rejects(fs.stat(path.join(item, "reviews")));

  // check 自动落盘 reviews/check-latest.json 并更新 lastCheckAt
  const checked = await call("diagram.check", { key: "fig1" });
  assert.ok(checked.lastCheckAt);
  const report = JSON.parse(
    await fs.readFile(path.join(item, "reviews", "check-latest.json"), "utf8"),
  );
  assert.equal(report.key, "fig1");
  assert.equal(report.checkedAt, checked.lastCheckAt);
  assert.equal(report.check.valid, true);

  // sources/ 存在文件后 show 应列出
  await fs.mkdir(path.join(item, "sources"), { recursive: true });
  await fs.writeFile(path.join(item, "sources", "plot.py"), "# script\n");
  const shown = await call("diagram.show", { key: "fig1" });
  assert.equal(shown.workspaceDir, "diagrams/items/fig1");
  assert.equal(shown.readmePath, "diagrams/items/fig1/README.md");
  assert.equal(shown.readmeExists, true);
  assert.deepEqual(shown.sources, ["plot.py"]);
  assert.deepEqual(shown.reviews, ["check-latest.json"]);

  // variant add --rationale 写入 variantSources 并追加 README.md
  const v = await call("variant.add", {
    key: "fig1",
    name: "compact",
    xml: alt,
    baseSha256: hash(xml),
    rationale: "收紧双栏留白以提升信息密度",
  });
  assert.equal(v.rationale, "收紧双栏留白以提升信息密度");
  const rec = JSON.parse(
    await fs.readFile(path.join(item, "record.json"), "utf8"),
  );
  assert.equal(
    rec.variantSources.compact.rationale,
    "收紧双栏留白以提升信息密度",
  );
  const evolved = await fs.readFile(readmePath, "utf8");
  assert.match(evolved, /收紧双栏留白以提升信息密度/);

  // 写入 linkedRuns 并验证 object.workspace
  rec.linkedRuns = [{ runId: "run-123", note: "实验主图" }];
  await fs.writeFile(path.join(item, "record.json"), JSON.stringify(rec, null, 2));
  const ws = await call("object.workspace", { key: "fig1" });
  assert.equal(ws.pluginId, "diagram");
  assert.equal(ws.kind, "diagram");
  assert.equal(ws.key, "fig1");
  assert.equal(ws.title, "总架构图");
  assert.equal(ws.relativeDir, "diagrams/items/fig1");
  assert.equal(ws.absoluteDir, item);
  assert.equal(ws.readmePath, "diagrams/items/fig1/README.md");
  assert.equal(ws.readmeExists, true);
  assert.equal(ws.recordPath, "diagrams/items/fig1/record.json");
  assert.deepEqual(ws.linkedRunIds, ["run-123"]);
  assert.equal(ws.subdirs.find((d) => d.name === "sources").exists, true);
  assert.equal(ws.subdirs.find((d) => d.name === "reviews").exists, true);
  assert.equal(ws.subdirs.find((d) => d.name === "tmp").exists, false);

  // 通过 path 推导 key，拒绝越界与不匹配
  const wsByPath = await call("object.workspace", {
    path: "diagrams/items/fig1/diagram.drawio",
  });
  assert.equal(wsByPath.key, "fig1");
  await assert.rejects(call("object.workspace", { path: "other/fig1/a.drawio" }));
  await assert.rejects(
    call("object.workspace", { key: "fig2", path: "diagrams/items/fig1/diagram.drawio" }),
  );

  // 旧图无 README.md 读取零报错，variant add --rationale 温和冷启动
  await call("diagram.create", { key: "fig2", xml: alt, title: "旧图", note: "消融实验" });
  const fig2Readme = path.join(root, "diagrams", "items", "fig2", "README.md");
  await fs.unlink(fig2Readme);
  const oldShow = await call("diagram.show", { key: "fig2" });
  assert.equal(oldShow.readmeExists, false);
  const oldWs = await call("object.workspace", { key: "fig2" });
  assert.equal(oldWs.readmeExists, false);
  const listAll = await call("object.workspaces", {});
  assert.equal(listAll.items.length, 2);
  assert.equal(listAll.items[0].key, "fig2");
  const filtered = await call("object.workspaces", { query: "消融", limit: 1 });
  assert.equal(filtered.items.length, 1);
  assert.equal(filtered.items[0].key, "fig2");
  await call("variant.add", {
    key: "fig2",
    name: "rev1",
    xml,
    rationale: "补全图例说明",
  });
  const coldStarted = await fs.readFile(fig2Readme, "utf8");
  assert.match(coldStarted, /旧图/);
  assert.match(coldStarted, /补全图例说明/);
});
test("object.asset：返回标准快照、优先新鲜 thumb.png、回退 preview.png、路径推导与改图热同步", async (t) => {
  const { call, item, plugin } = await setup(t);
  assert.equal(plugin.manifest.artifactWorkspace.assetAction, "object.asset");
  await call("diagram.create", {
    key: "fig1",
    xml,
    title: "可嵌入图",
  });
  const makePng = (w, h, marker) => {
    const header = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);
    const dims = Buffer.alloc(8);
    dims.writeUInt32BE(w, 0);
    dims.writeUInt32BE(h, 4);
    return Buffer.concat([header, dims, Buffer.from(marker)]);
  };

  // 1. 无渲染图时省略 embed，revisionSha256 为源图 actualSha256
  const noImg = await call("object.asset", { key: "fig1" });
  assert.equal(noImg.uri, "dashbear://plugin/diagram/diagram/fig1");
  assert.equal(noImg.pluginId, "diagram");
  assert.equal(noImg.kind, "diagram");
  assert.equal(noImg.key, "fig1");
  assert.equal(noImg.title, "可嵌入图");
  assert.equal(noImg.revisionSha256, hash(xml));
  assert.equal(noImg.workspaceDir, "diagrams/items/fig1");
  assert.equal(noImg.readmePath, "diagrams/items/fig1/README.md");
  assert.equal(Object.hasOwn(noImg, "embed"), false);

  // 2. 通过 path 推导 key，拒绝越界与不匹配
  const byPath = await call("object.asset", {
    path: "diagrams/items/fig1/diagram.drawio",
  });
  assert.equal(byPath.key, "fig1");
  await assert.rejects(call("object.asset", { path: "other/fig1/a.drawio" }));
  await assert.rejects(
    call("object.asset", { key: "fig2", path: "diagrams/items/fig1/diagram.drawio" }),
  );
  await assert.rejects(call("object.asset", {}));

  // 3. 仅有 preview.png 时回退 preview.png
  const preview1 = makePng(800, 500, "p1");
  const previewPath = path.join(item, "preview.png");
  await fs.writeFile(previewPath, preview1);
  const onlyPreview = await call("object.asset", { key: "fig1" });
  assert.equal(onlyPreview.embed.mime, "image/png");
  assert.equal(onlyPreview.embed.relativePath, "diagrams/items/fig1/preview.png");
  assert.equal(onlyPreview.embed.widthPx, 800);
  assert.equal(onlyPreview.embed.heightPx, 500);
  assert.equal(onlyPreview.embed.stale, true);
  assert.notEqual(onlyPreview.revisionSha256, hash(xml));

  // 4. 修改 preview.png 后 revisionSha256 必然变化
  const preview2 = makePng(820, 520, "p2");
  await fs.writeFile(previewPath, preview2);
  const recPath = path.join(item, "record.json");
  const rec = JSON.parse(await fs.readFile(recPath, "utf8"));
  rec.previewFromSha256 = hash(xml);
  await fs.writeFile(recPath, JSON.stringify(rec, null, 2));
  const updatedPreview = await call("object.asset", { key: "fig1" });
  assert.notEqual(updatedPreview.revisionSha256, onlyPreview.revisionSha256);
  assert.equal(updatedPreview.embed.widthPx, 820);
  assert.equal(updatedPreview.embed.heightPx, 520);
  assert.equal(updatedPreview.embed.stale, false);

  // 5. 同时存在过期 thumb.png 和 preview.png 时优先 preview.png；新鲜 thumb.png 时优先 thumb.png
  const thumb1 = makePng(1200, 700, "t1");
  const thumbPath = path.join(item, "thumb.png");
  await fs.writeFile(thumbPath, thumb1);
  const staleThumb = await call("object.asset", { key: "fig1" });
  assert.equal(staleThumb.embed.relativePath, "diagrams/items/fig1/preview.png");

  rec.renderedFormats = { png: hash(xml) };
  await fs.writeFile(recPath, JSON.stringify(rec, null, 2));
  const freshThumb = await call("object.asset", { key: "fig1" });
  assert.equal(freshThumb.embed.relativePath, "diagrams/items/fig1/thumb.png");
  assert.equal(freshThumb.embed.widthPx, 1200);
  assert.equal(freshThumb.embed.heightPx, 700);
  assert.equal(freshThumb.embed.stale, false);
  assert.notEqual(freshThumb.revisionSha256, updatedPreview.revisionSha256);
});
