import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { setup, xml, alt } from "./fixtures.mjs";
import { checkXml } from "../dist/core/diagram-check.js";
import { PROPOSAL_SOLEMN_FAMILY_IDS, getPalette } from "../dist/core/palettes.js";
import { library } from "../dist/application/library.js";
import { recordReview } from "../dist/application/review.js";
import { packEmbedImage } from "../dist/application/assets.js";

// 合法 1x1 最小 PNG（含真实 IHDR 头部，width=100, height=50 仅用于测试低 DPI 检测；也提供一个 1200x600 高分 PNG 头）
function makeTinyPng(width = 100, height = 50) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdrLen = Buffer.from([0x00, 0x00, 0x00, 0x0d]);
  const ihdrType = Buffer.from("IHDR", "ascii");
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 2; // RGB
  const crc = Buffer.alloc(4);
  const iend = Buffer.from([0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
  return Buffer.concat([sig, ihdrLen, ihdrType, ihdrData, crc, iend]);
}

test("raw-html-without-flag 100% 拦截未开 html=1 的 <br/> 负样本，补 html=1 后放行", () => {
  const badXml = `<mxfile host="dashbear" compressed="false"><diagram id="p1" name="Page-1"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="n1" value="主标题&lt;br/&gt;副标题" style="rounded=0;whiteSpace=wrap;fillColor=#FFFFFF;strokeColor=#0F172A;fontSize=15;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="220" height="60" as="geometry"/></mxCell></root></mxGraphModel></diagram></mxfile>`;
  const resBad = checkXml(badXml, "proposal-solemn", { profile: "architecture", track: "proposal-clean" });
  assert.equal(resBad.gate, "fail");
  assert.ok(resBad.issues.some((i) => i.code === "raw-html-without-flag" && i.severity === "error"));

  const fixedXml = badXml.replace('style="rounded=0;', 'style="rounded=0;html=1;');
  const resOk = checkXml(fixedXml, "proposal-solemn", { profile: "architecture", track: "proposal-clean" });
  assert.ok(!resOk.issues.some((i) => i.code === "raw-html-without-flag"));
});

test("embedded-image-audit 校验 aspect=fixed 与低印刷 DPI", () => {
  const lowResB64 = makeTinyPng(120, 60).toString("base64");
  const imgXml = `<mxfile host="dashbear" compressed="false"><diagram id="p1" name="Page-1"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="img1" value="" style="shape=image;html=1;image=data:image/png,${lowResB64};" vertex="1" parent="1"><mxGeometry x="40" y="40" width="600" height="300" as="geometry"/></mxCell></root></mxGraphModel></diagram></mxfile>`;
  const res = checkXml(imgXml, "proposal-solemn", {
    profile: "exhibition-board",
    targetWidthMm: 160,
  });
  const audits = res.issues.filter((i) => i.code === "embedded-image-audit");
  assert.ok(audits.some((i) => /aspect=fixed/.test(i.message)));
  assert.ok(audits.some((i) => /DPI/.test(i.message)));
});

test("proposal-solemn-family 五套严肃工程色系零 off-palette 误报", () => {
  assert.equal(PROPOSAL_SOLEMN_FAMILY_IDS.length, 6);
  for (const id of PROPOSAL_SOLEMN_FAMILY_IDS) {
    const theme = getPalette(id);
    const sample = `<mxfile host="dashbear" compressed="false"><diagram id="p1" name="Page-1"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="a" value="核心架构模块" style="rounded=0;whiteSpace=wrap;html=1;fillColor=${theme.tokens.primaryTint};strokeColor=${theme.tokens.primary};fontColor=${theme.tokens.text};fontSize=15;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="220" height="64" as="geometry"/></mxCell></root></mxGraphModel></diagram></mxfile>`;
    const res = checkXml(sample, id, { profile: "architecture", track: "proposal-clean", targetWidthMm: 160 });
    assert.ok(!res.issues.some((i) => i.code === "off-palette"), `主题 ${id} 不应出现 off-palette`);
    assert.notEqual(res.gate, "fail", `主题 ${id} 应放行`);
  }
});

test("样板约束叠加校验：patternConstraints 可收紧节点字数与最小字号", () => {
  const sample = `<mxfile host="dashbear" compressed="false"><diagram id="p1" name="Page-1"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="a" value="核心技术模块名称" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#0F172A;fontSize=12;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="900" height="60" as="geometry"/></mxCell></root></mxGraphModel></diagram></mxfile>`;
  const res = checkXml(sample, "proposal-solemn", {
    profile: "architecture",
    patternConstraints: { targetWidthMm: 160, minRenderedFontPt: 11, nodeFail: 6 },
  });
  assert.equal(res.gate, "fail");
  assert.ok(res.issues.some((i) => i.code === "node-text-too-long"));
  assert.ok(res.issues.some((i) => i.code === "font-too-small"));
});

test("audit-deck 检测连续 3 张同构或同色系图示并给出差异化告警", async (t) => {
  const { root } = await setup(t);
  for (const k of ["fig-1", "fig-2", "fig-3"]) {
    await library(root, "create", {
      key: k,
      xml,
      title: `图 ${k}`,
      palette: "proposal-solemn-navy",
      profile: "architecture",
      layoutArchetype: "layered-stack",
      chapter: "第二章",
    });
  }
  const deck1 = await library(root, "audit-deck", { maxConsecutive: 3 });
  assert.equal(deck1.gate, "warn");
  assert.ok(deck1.issues.some((i) => i.dimension === "layout" && i.count === 3));
  assert.ok(deck1.issues.some((i) => i.dimension === "palette" && i.count === 3));

  // 修改中间图构图与色板打破连续同质
  await library(root, "annotate", {
    key: "fig-2",
    palette: "proposal-solemn-teal",
    layoutArchetype: "exhibition-four-tier",
  });
  const deck2 = await library(root, "audit-deck", { maxConsecutive: 3 });
  assert.equal(deck2.gate, "pass");
  assert.equal(deck2.issues.length, 0);
});

test("create/update --force 保护已通过视觉评审验收的主图，支持 fallbackVariant 与显式 baseSha256", async (t) => {
  const { root } = await setup(t);
  const created = await library(root, "create", {
    key: "fig-approved",
    xml,
    title: "已验收主图",
  });
  const actualSha = created.record.contentSha256;

  await recordReview(root, {
    key: "fig-approved",
    faithfulness: 5,
    conciseness: 5,
    readability: 5,
    aesthetics: 5,
    verdict: "approve",
    round: 1,
  });

  // 1. 裸 --force 无 baseSha256 必须拦截
  await assert.rejects(
    library(root, "create", {
      key: "fig-approved",
      xml: alt,
      force: true,
    }),
    /已通过视觉评审验收/,
  );

  // 2. 提供 fallbackVariant 时自动安全降级至 variants/
  const fb = await library(root, "update", {
    key: "fig-approved",
    xml: alt,
    force: true,
    fallbackVariant: "safe-draft",
  });
  assert.equal(fb.fallbackSavedAsVariant, true);
  assert.equal(fb.variant, "safe-draft");

  // 3. 携带匹配 baseSha256 时显式放行并保留历史备份
  const ok = await library(root, "update", {
    key: "fig-approved",
    xml: alt,
    force: true,
    baseSha256: actualSha,
  });
  assert.equal(ok.key, "fig-approved");
  assert.equal(ok.record.history.length, 1);
});

test("asset embed-pack 输出无分号 data-URI 并登记 assets-manifest.json，matplotlib 图支持 object.asset 活态血缘", async (t) => {
  const { root, call } = await setup(t);

  // 1. 初始化 matplotlib 图表并写入 thumb.png
  await call("pattern.init", {
    id: "sci-paper/quantitative-chart/pub-chart",
    key: "fig-chart-1",
    title: "吞吐扩展对比",
  });
  const thumbPath = path.join(root, "diagrams", "items", "fig-chart-1", "thumb.png");
  const pngBuf = makeTinyPng(1200, 600);
  await fs.writeFile(thumbPath, pngBuf);

  // 2. object.asset 与 list/check 统一兼容 engine: "matplotlib"
  const asset = await call("object.asset", { key: "fig-chart-1" });
  assert.equal(asset.uri, "dashbear://plugin/diagram/diagram/fig-chart-1");
  assert.equal(asset.embed.relativePath, "diagrams/items/fig-chart-1/thumb.png");
  assert.equal(asset.embed.widthPx, 1200);
  assert.equal(asset.embed.heightPx, 600);
  assert.equal(asset.embed.stale, false);

  const checked = await library(root, "check", { key: "fig-chart-1" });
  assert.equal(checked.check.engine, "matplotlib");
  assert.equal(checked.check.gate, "pass");

  // 3. asset embed-pack 纯 Node 打包 PNG -> 无分号 data-URI + assets-manifest.json
  const packed = await packEmbedImage(root, {
    image: thumbPath,
    key: "fig-chart-1",
    sourceNote: "自测实验图",
  });
  assert.ok(!packed.dataUri.includes(";base64,"));
  assert.match(packed.drawioStyle, /aspect=fixed;/);
  assert.equal(packed.widthPx, 1200);
  const manifest = JSON.parse(
    await fs.readFile(
      path.join(root, "diagrams", "items", "fig-chart-1", "sources", "assets-manifest.json"),
      "utf8",
    ),
  );
  assert.equal(manifest.assets.length, 1);
  assert.equal(manifest.assets[0].sourceNote, "自测实验图");
});

test("Stage 5：绘图台 check 自动联动课题 .dashbear/facts.json 拦截跨台口径禁词与占位符", async (t) => {
  const { root } = await setup(t);
  await fs.mkdir(path.join(root, ".dashbear"), { recursive: true });
  await fs.writeFile(
    path.join(root, ".dashbear", "facts.json"),
    JSON.stringify({
      forbiddenTerms: ["废弃旧指标"],
      placeholders: ["TBD_NUM"],
    }),
  );
  const badDiagram = `<mxfile host="dashbear" compressed="false"><diagram id="p1" name="Page-1"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="a" value="采用废弃旧指标与TBD_NUM" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#0F172A;fontSize=15;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="240" height="60" as="geometry"/></mxCell></root></mxGraphModel></diagram></mxfile>`;
  await library(root, "create", { key: "fig-facts", xml: badDiagram, title: "事实核验图" });
  const checked = await library(root, "check", { key: "fig-facts" });
  assert.equal(checked.check.gate, "fail");
  assert.ok(checked.check.issues.some((i) => i.code === "fact-forbidden-term"));
  assert.ok(checked.check.issues.some((i) => i.code === "fact-unresolved-placeholder"));
});
