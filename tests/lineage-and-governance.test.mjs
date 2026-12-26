import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { library } from "../dist/application/library.js";
import {
  assertNoLineageCycle,
  compareChaptersZh,
  computeLineageGraph,
  detectSuggestedLineages,
  profileToDiagramType,
} from "../dist/core/lineage.js";

const SAMPLE_XML = `<mxfile><diagram id="p1" name="Page-1"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="n1" value="Core" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#334155;fontSize=14;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="120" height="50" as="geometry"/></mxCell></root></mxGraphModel></diagram></mxfile>`;

test("版本演进链纯逻辑：图类对齐、防环校验、代次计算与存量多代图聚类检测", () => {
  assert.equal(profileToDiagramType("architecture"), "architecture");
  assert.equal(profileToDiagramType("exhibition-board"), "architecture");
  assert.equal(profileToDiagramType("flowchart"), "pipeline");
  assert.equal(profileToDiagramType("microarch"), "hardware-timeline");
  assert.equal(profileToDiagramType("survey-mosaic"), "comparison");
  assert.equal(profileToDiagramType("model"), "mechanism");

  const map = new Map([
    ["v1-fig-2-3", undefined],
    ["v2-fig-2-3", "v1-fig-2-3"],
    ["v3-fig-2-3", "v2-fig-2-3"],
  ]);
  assert.throws(() => assertNoLineageCycle("v1-fig-2-3", "v1-fig-2-3", map));
  assert.throws(() => assertNoLineageCycle("v1-fig-2-3", "v3-fig-2-3", map));
  assert.doesNotThrow(() => assertNoLineageCycle("v4-fig-2-3", "v3-fig-2-3", map));

  const graph = computeLineageGraph([
    { key: "v1-fig-2-3", title: "图 2-3 思路", updatedAt: "2026-12-23T01:00:00Z" },
    { key: "v2-fig-2-3", title: "图 2-3 思路 v2", updatedAt: "2026-12-24T01:00:00Z", supersedes: "v1-fig-2-3" },
    { key: "v3-fig-2-3", title: "图 2-3 思路 v3", updatedAt: "2026-12-25T01:00:00Z", supersedes: "v2-fig-2-3" },
  ]);
  assert.deepEqual(graph.get("v1-fig-2-3"), {
    supersededBy: ["v2-fig-2-3"],
    lineage: ["v1-fig-2-3", "v2-fig-2-3", "v3-fig-2-3"],
    versionIndex: 1,
    versionTotal: 3,
    isLatest: false,
  });
  assert.deepEqual(graph.get("v3-fig-2-3"), {
    supersededBy: [],
    lineage: ["v1-fig-2-3", "v2-fig-2-3", "v3-fig-2-3"],
    versionIndex: 3,
    versionTotal: 3,
    isLatest: true,
  });

  const suggested = detectSuggestedLineages([
    { key: "fig-2-3-old", title: "图 2-3 初版", updatedAt: "2026-12-23T01:00:00Z" },
    { key: "v2-fig-2-3-mid", title: "图 2-3 二版", updatedAt: "2026-12-24T01:00:00Z" },
    { key: "v4-fig-2-3-final", title: "图 2-3 展厅版", updatedAt: "2026-12-25T01:00:00Z" },
    { key: "v2-fig-9-9-solo", title: "图 9-9 单独", updatedAt: "2026-12-25T01:00:00Z" },
  ]);
  assert.equal(suggested.length, 1);
  assert.equal(suggested[0].slot, "fig-2-3");
  assert.deepEqual(suggested[0].keys, ["fig-2-3-old", "v2-fig-2-3-mid", "v4-fig-2-3-final"]);

  // 中文序数章节排序：第一部分 < 第二部分 < 第三部分，一、 < 二、 < 十、，课题1 < 课题2 < 课题10
  const chapters = [
    "第二部分 课题10 验证",
    "第三部分 现有工作",
    "第二部分 课题2 压缩",
    "第一部分 国内外现状",
    "第二部分 课题1 网卡",
    "第二部分 三、课题分解",
    "第二部分 二、总体思路",
  ].sort(compareChaptersZh);
  assert.deepEqual(chapters, [
    "第一部分 国内外现状",
    "第二部分 二、总体思路",
    "第二部分 三、课题分解",
    "第二部分 课题1 网卡",
    "第二部分 课题2 压缩",
    "第二部分 课题10 验证",
    "第三部分 现有工作",
  ]);
});

test("绘图台版本链、归档、自动建集合、图类对齐与批量操作全链路", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "dashbear-diagram-gov-"));
  try {
    // 1. create 自动按 profile 对齐 diagramType，并自动创建不存在的集合
    await library(root, "create", {
      key: "v2-fig-2-3",
      title: "图 2-3 二版",
      profile: "architecture",
      chapter: "二、研究内容",
      group: "第二轮草稿",
      xml: SAMPLE_XML,
    });
    await library(root, "create", {
      key: "v3-fig-2-3",
      title: "图 2-3 三版",
      profile: "exhibition-board",
      chapter: "二、研究内容",
      supersedes: "v2-fig-2-3",
      group: "第三轮定稿",
      xml: SAMPLE_XML,
    });
    await library(root, "create", {
      key: "v4-fig-2-3",
      title: "图 2-3 四版",
      profile: "architecture",
      chapter: "二、研究内容",
      xml: SAMPLE_XML,
    });

    const g1 = await library(root, "gallery");
    const v2 = g1.items.find((x) => x.key === "v2-fig-2-3");
    const v3 = g1.items.find((x) => x.key === "v3-fig-2-3");
    assert.equal(v2?.diagramType, "architecture");
    assert.equal(v3?.diagramType, "architecture");
    assert.equal(v2?.isLatest, false);
    assert.equal(v3?.isLatest, true);
    assert.equal(v3?.versionTotal, 2);
    assert.ok(g1.groups.some((g) => g.name === "第二轮草稿"));
    assert.ok(g1.groups.some((g) => g.name === "第三轮定稿"));
    // v4-fig-2-3 尚未串链，应被检测为建议整理集群
    assert.equal(g1.suggestedLineages.length, 1);
    assert.deepEqual(g1.suggestedLineages[0].keys, ["v2-fig-2-3", "v3-fig-2-3", "v4-fig-2-3"]);

    // 2. 一键应用建议版本链
    await library(root, "batch", {
      batchOp: "applySuggestedLineages",
      chains: g1.suggestedLineages.map((c) => c.keys),
    });
    const g2 = await library(root, "gallery");
    assert.equal(g2.suggestedLineages.length, 0);
    assert.equal(g2.items.find((x) => x.key === "v4-fig-2-3")?.versionTotal, 3);
    assert.equal(g2.items.find((x) => x.key === "v3-fig-2-3")?.isLatest, false);

    // 3. 归档与取消归档（不删文件）
    await library(root, "archive", { key: "v2-fig-2-3" });
    const g3 = await library(root, "gallery");
    assert.equal(g3.items.find((x) => x.key === "v2-fig-2-3")?.archived, true);
    await library(root, "unarchive", { key: "v2-fig-2-3" });
    const g4 = await library(root, "gallery");
    assert.equal(g4.items.find((x) => x.key === "v2-fig-2-3")?.archived, undefined);

    // 4. 批量设章节、批量归入新集合、删除集合（不删图示）
    await library(root, "batch", {
      batchOp: "setChapter",
      keys: ["v3-fig-2-3", "v4-fig-2-3"],
      chapter: "第三章",
    });
    await library(root, "batch", {
      batchOp: "setGroup",
      keys: ["v4-fig-2-3"],
      group: "待提交",
    });
    await library(root, "group delete", { group: "第二轮草稿" });
    const g5 = await library(root, "gallery");
    assert.ok(!g5.groups.some((g) => g.name === "第二轮草稿"));
    assert.ok(g5.groups.some((g) => g.name === "待提交" && g.keys.includes("v4-fig-2-3")));
    assert.equal(g5.items.length, 3);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
