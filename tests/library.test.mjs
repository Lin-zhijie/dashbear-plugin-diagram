import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs/promises";
import { SaxesParser } from "saxes";
import { setup, xml, alt } from "./fixtures.mjs";
import { atomic, hash } from "../dist/core/storage.js";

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
  assert.match(broken.next, /drawio-xml-craft/);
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
  assert.match(broken.next, /drawio-xml-craft/);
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
