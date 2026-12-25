import test from "node:test";
import assert from "node:assert/strict";
import {
  checkXml,
  contrast,
  normalizeProfile,
  PROFILES,
  PROFILE_RULES,
} from "../dist/core/diagram-check.js";
import { palettes, getTheme } from "../dist/core/palettes.js";
import { xml, node, model } from "./fixtures.mjs";
import { nextFor } from "../dist/application/next.js";

const inspect = (body, opts = {}) =>
  checkXml(model(body), opts.palette, opts).pages[0];

test("拒绝非图形、压缩文件、重复 id、DTD 与大 XML", () => {
  for (const bad of [
    "<foo/>",
    "<mxfile/>",
    "<mxfile><diagram>abc</diagram></mxfile>",
    xml.slice(1),
    model(node("a", 0) + node("a", 0)),
    "<!DOCTYPE mxGraphModel>" + xml,
    "图".repeat(3e6),
  ])
    assert.throws(() => checkXml(bad));
});

test("ThemeSpec v2 含 6 套新主题与 3 套兼容主题及 5 套严肃多色系族，纯白与合规 tint 不再误报 offPalette", () => {
  assert.equal(palettes.length, 14);
  for (const id of [
    "proposal-clean",
    "proposal-solemn",
    "paper-arch",
    "topconf-mono-accent",
    "flow-minimal",
    "journal-soft",
    "okabe-ito-academic",
    "paul-tol-bright",
    "ieee-nature-contrast",
  ]) {
    const th = getTheme(id);
    assert.ok(th.allowedColors.includes("#FFFFFF"));
    assert.ok(th.tokens.primaryTint.startsWith("#"));
  }
  const clean = getTheme("proposal-clean");
  const solemn = getTheme("proposal-solemn");
  for (const th of [clean, solemn]) {
    assert.equal(th.track, "proposal-clean");
    assert.equal(th.defaults.rounded, 0);
    assert.equal(th.defaults.nodeFontSize, 15);
    assert.equal(th.defaults.titleFontSize, 17);
    assert.equal(th.defaults.subFontSize, 13);
    assert.equal(th.tokens.tagFill, "#E2E8F0");
    assert.equal(th.tokens.tagText, "#0F172A");
    assert.equal(th.tokens.warning, "#B91C1C");
    for (const candy of ["#FEF08A", "#7C3AED", "#D97706", "#FEF2F2"]) {
      assert.ok(!th.allowedColors.includes(candy), `${th.id} 不应含糖果/粉底色 ${candy}`);
    }
  }
  assert.equal(solemn.tokens.busFill, "#CBD5E1");
  const paper = getTheme("paper-arch");
  assert.equal(paper.defaults.nodeFontSize, 14);
  assert.equal(paper.defaults.titleFontSize, 16);
  assert.equal(paper.defaults.subFontSize, 13);
  assert.equal(paper.defaults.arcSize, 2);

  const ieeeCheck = checkXml(
    model(node("w", 0, 0, "白底模块", "fillColor=#FFFFFF;fontColor=#101828")),
    "ieee-nature-contrast",
  );
  assert.deepEqual(ieeeCheck.pages[0].offPalette, []);
});

test("申报书赛道 160mm 缩印字号门禁：≥8pt 放行、7.0–7.99pt warn、<7.0pt error，论文赛道保持 6.0pt", () => {
  // 画布宽 900px，targetWidthMm=160 -> ptPerPx = (160 * 72 / 25.4) / 900 ≈ 0.5039
  const makeSized = (fontSize) =>
    model(
      `<mxCell id="left" value="起" style="fontSize=${fontSize};fillColor=#FFFFFF;fontColor=#0F172A;strokeColor=#0F172A" vertex="1" parent="1"><mxGeometry x="0" y="0" width="120" height="50" as="geometry"/></mxCell>` +
        `<mxCell id="right" value="止" style="fontSize=${fontSize};fillColor=#FFFFFF;fontColor=#0F172A;strokeColor=#0F172A" vertex="1" parent="1"><mxGeometry x="780" y="0" width="120" height="50" as="geometry"/></mxCell>`,
    );

  // 13px * 0.5039 ≈ 6.55pt -> proposal-clean error, paper-arch pass
  const propErr = checkXml(makeSized(13), "proposal-solemn", {
    track: "proposal-clean",
    targetWidthMm: 160,
  });
  const propErrIssue = propErr.issues.find((i) => i.code === "font-too-small");
  assert.ok(propErrIssue);
  assert.equal(propErrIssue.severity, "error");
  assert.match(propErrIssue.suggestion, /760–960 px/);

  const paperOk = checkXml(makeSized(13), "paper-arch", {
    track: "paper-arch",
    targetWidthMm: 160,
  });
  assert.ok(!paperOk.issues.some((i) => i.code === "font-too-small"));

  // 15px * 0.5039 ≈ 7.56pt -> proposal-clean warn
  const propWarn = checkXml(makeSized(15), "proposal-clean", {
    track: "proposal-clean",
    targetWidthMm: 160,
  });
  const propWarnIssue = propWarn.issues.find((i) => i.code === "font-too-small");
  assert.ok(propWarnIssue);
  assert.equal(propWarnIssue.severity, "warn");
  assert.match(propWarnIssue.suggestion, /14–16 px/);

  // 16px * 0.5039 ≈ 8.06pt -> proposal-clean pass
  const propPass = checkXml(makeSized(16), "proposal-solemn", {
    track: "proposal-clean",
    targetWidthMm: 160,
  });
  assert.ok(!propPass.issues.some((i) => i.code === "font-too-small"));
});

test("多页独立、真实碰撞（含跨容器）捕获、边界相接无冲突", () => {
  const pages = checkXml(
    "<mxfile><diagram>" +
      xml +
      "</diagram><diagram>" +
      model(node("a", 0) + node("b", 50)) +
      "</diagram></mxfile>",
  ).pages;
  assert.equal(pages[0].area, 10000);
  assert.equal(pages[0].density, 10000 / 13000);
  assert.equal(pages[1].area, 7500);
  assert.equal(pages[1].overlapCount, 1);
  assert.equal(inspect(node("a", 0) + node("b", 100)).overlapCount, 0);

  // 跨容器真实碰撞捕获
  const cross = inspect(
    '<mxCell id="z1" value="域1" style="container=1;fillColor=#F8FAFC" vertex="1" parent="1"><mxGeometry x="0" y="0" width="200" height="120" as="geometry"/></mxCell>' +
      '<mxCell id="z2" value="域2" style="container=1;fillColor=#F8FAFC" vertex="1" parent="1"><mxGeometry x="220" y="0" width="200" height="120" as="geometry"/></mxCell>' +
      node("n1", 150, 20, "跨界节点", "fillColor=#FFFFFF;fontColor=#0F172A", "z1") +
      node("n2", 0, 20, "碰撞节点", "fillColor=#FFFFFF;fontColor=#0F172A", "z2"),
  );
  assert.ok(cross.overlapCount >= 1);
  assert.ok(
    cross.trueOverlaps.some(
      (pair) => pair.includes("n1") && pair.includes("n2"),
    ),
  );
});

test("三大假阳性彻底清零：平铺背景容器、双端坐标自由线、HTML 内联白字对比度", () => {
  const body =
    // 1. 平铺背景框包裹两个子卡片
    '<mxCell id="bg" value="背景域" style="fillColor=#F8FAFC;strokeColor=#94A3B8" vertex="1" parent="1"><mxGeometry x="0" y="0" width="320" height="140" as="geometry"/></mxCell>' +
    node("c1", 20, 40, "子块一", "fillColor=#FFFFFF;fontColor=#0F172A") +
    node("c2", 160, 40, "子块二", "fillColor=#FFFFFF;fontColor=#0F172A") +
    // 2. 双端显式坐标点的自由参考线（非悬空）
    '<mxCell id="free1" value="" style="strokeColor=#334155" edge="1" parent="1"><mxGeometry relative="1" as="geometry"><mxPoint x="0" y="160" as="sourcePoint"/><mxPoint x="320" y="160" as="targetPoint"/></mxGeometry></mxCell>' +
    // 3. 真正悬空边
    '<mxCell id="badEdge" edge="1" source="c1" target="missing" parent="1"/>' +
    // 4. 深蓝背景 + html=1 内联白字（高对比度，不应误报 lowContrast）
    '<mxCell id="dark" value="&lt;b style=&quot;color:#FFFFFF&quot;&gt;深底白字&lt;/b&gt;" style="html=1;fillColor=#1D4ED8;fontColor=#0F172A" vertex="1" parent="1"><mxGeometry x="360" y="40" width="120" height="50" as="geometry"/></mxCell>';
  const res = checkXml(model(body), "paper-arch");
  const p = res.pages[0];
  assert.equal(p.overlapCount, 0);
  assert.deepEqual(p.flatContainers, ["bg"]);
  assert.deepEqual(p.freeLines, ["free1"]);
  assert.deepEqual(p.dangling, ["badEdge"]);
  assert.deepEqual(p.lowContrast, []);
});

test("8 大精细科研图类 Profile 差异化阈值、别名兼容与反卡片墙/缩印字号硬门禁", () => {
  assert.equal(PROFILES.length, 10);
  assert.ok(PROFILES.includes("exhibition-board"));
  assert.ok(PROFILES.includes("survey-mosaic"));
  assert.equal(normalizeProfile("flow"), "flowchart");
  assert.equal(normalizeProfile("structure"), "architecture");
  assert.equal(normalizeProfile(undefined, "hardware-timeline"), "timeline");
  assert.equal(PROFILE_RULES.microarch.fillWarn, 4);
  assert.equal(PROFILE_RULES.mechanism.fillWarn, 2);
  assert.equal(PROFILE_RULES.model.nodeWarn, 8);
  assert.equal(PROFILE_RULES.timeline.exemptCardWall, true);

  // 同一个 15 字节点：model 报 error，architecture 不报 error
  const fifteen = model(node("n1", 0, 0, "稀疏矩阵投影融合算子模块测试验证", "fillColor=#FFFFFF;fontColor=#0F172A;fontSize=13"));
  const modelRes = checkXml(fifteen, "flow-minimal", { profile: "model" });
  const archRes = checkXml(fifteen, "paper-arch", { profile: "architecture" });
  assert.ok(modelRes.issues.some((i) => i.code === "node-text-too-long" && i.severity === "error"));
  assert.ok(!archRes.issues.some((i) => i.code === "node-text-too-long" && i.severity === "error"));

  // 散文墙 + 多色 + 低对比 + 阴影 + 缩印极小字
  assert.equal(contrast("#FFFFFF", "#000000"), 21);
  const badCards = Array.from({ length: 8 }, (_, i) =>
    `<mxCell id="card${i}" value="这是第${i}个包含句号的完整长句说明。• 要点一 • 要点二 • 要点三" style="rounded=1;shadow=1;fontSize=8;fillColor=#CCCCD${i % 6};fontColor=#CCCCCC;strokeColor=#111111" vertex="1" parent="1"><mxGeometry x="${i * 220}" y="0" width="200" height="60" as="geometry"/></mxCell>`,
  ).join("");
  const badCheck = checkXml(model(badCards), "paper-arch", {
    profile: "architecture",
    targetWidthMm: 160,
  });
  assert.equal(badCheck.gate, "fail");
  const codes = new Set(badCheck.issues.map((i) => i.code));
  for (const expected of [
    "prose-wall",
    "node-text-too-long",
    "card-wall-risk",
    "no-primary-flow",
    "too-many-fills",
    "low-contrast",
    "font-too-small",
    "shadow-forbidden",
  ]) {
    assert.ok(codes.has(expected), `应检出 ${expected}，实际: ${[...codes]}`);
  }
  assert.match(nextFor("W", "a", badCheck, [], []).next, /anti-text-wall/);

  // timeline 豁免卡片墙误判
  const tlCheck = checkXml(model(badCards), "paper-arch", { profile: "timeline" });
  assert.equal(tlCheck.pages[0].cardWallRisk, false);

  // 干净图路由到 render / 无告警
  assert.deepEqual(nextFor("W", "a", checkXml(xml), [], ["g"]), {});
  assert.match(
    nextFor("W", "a", checkXml(xml), ["thumb.png"], []).next,
    /render/,
  );
});

test("invalid-data-uri-semicolon 硬拦截、合法 shape=image 锚点放行与碰撞保留、sandwich 三明治色槽兼容", () => {
  const validPng =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

  // 1. 错误写法（含 ;base64,）必须触发 error 级 invalid-data-uri-semicolon
  const badImg = model(
    `<mxCell id="imgBad" value="" style="shape=image;image=data:image/png;base64,${validPng};strokeColor=none" vertex="1" parent="1"><mxGeometry x="20" y="20" width="200" height="120" as="geometry"/></mxCell>`,
  );
  const badRes = checkXml(badImg, "proposal-solemn", {
    profile: "survey-mosaic",
    track: "proposal-clean",
    targetWidthMm: 160,
  });
  assert.equal(badRes.gate, "fail");
  const badIssue = badRes.issues.find((i) => i.code === "invalid-data-uri-semicolon");
  assert.ok(badIssue);
  assert.equal(badIssue.severity, "error");
  assert.deepEqual(badIssue.cellIds, ["imgBad"]);
  assert.match(badIssue.suggestion, /image=data:image\/png,<base64>/);
  assert.match(
    nextFor("W", "a", badRes, [], []).next,
    /exhibition-and-real-assets/,
  );

  // 2. 正确写法（无分号）放行、不报空盒/卡片墙/offPalette，且正确计数 imageNodeCount
  const okImg = model(
    `<mxCell id="imgOk" value="" style="shape=image;imageAspect=1;aspect=fixed;image=data:image/png,${validPng};strokeColor=none;fillColor=none" vertex="1" parent="1"><mxGeometry x="20" y="20" width="200" height="120" as="geometry"/></mxCell>`,
  );
  const okRes = checkXml(okImg, "proposal-solemn", {
    profile: "exhibition-board",
    track: "proposal-clean",
    targetWidthMm: 160,
  });
  assert.equal(okRes.gate, "pass", JSON.stringify(okRes.issues));
  assert.equal(okRes.pages[0].imageNodeCount, 1);
  assert.equal(okRes.pages[0].contentLeafNodes, 0);

  // 3. 两个 shape=image 节点重叠仍必须触发 true-overlap
  const collideImg = model(
    `<mxCell id="i1" value="" style="shape=image;image=data:image/png,${validPng};strokeColor=none;fillColor=none" vertex="1" parent="1"><mxGeometry x="20" y="20" width="200" height="120" as="geometry"/></mxCell>` +
      `<mxCell id="i2" value="" style="shape=image;image=data:image/png,${validPng};strokeColor=none;fillColor=none" vertex="1" parent="1"><mxGeometry x="100" y="40" width="200" height="120" as="geometry"/></mxCell>`,
  );
  const colRes = checkXml(collideImg, "proposal-solemn", {
    profile: "survey-mosaic",
    track: "proposal-clean",
    targetWidthMm: 160,
  });
  assert.ok(colRes.pages[0].overlapCount >= 1);
  assert.ok(colRes.issues.some((i) => i.code === "true-overlap" && i.severity === "error"));

  // 4. sandwich 暖金/公务蓝/淡绿三色槽在 proposal-solemn 下 0 offPalette、0 too-many-fills
  const sandwich = model(
    `<mxCell id="z1" value="难点" style="container=1;fillColor=#FEF3C7;strokeColor=#B45309;fontSize=15;fontColor=#0F172A" vertex="1" parent="1"><mxGeometry x="20" y="20" width="240" height="80" as="geometry"/></mxCell>` +
      `<mxCell id="z2" value="内容" style="container=1;fillColor=#EFF6FF;strokeColor=#1D4ED8;fontSize=15;fontColor=#0F172A" vertex="1" parent="1"><mxGeometry x="20" y="120" width="240" height="80" as="geometry"/></mxCell>` +
      `<mxCell id="z3" value="产出" style="container=1;fillColor=#ECFDF5;strokeColor=#166534;fontSize=15;fontColor=#0F172A" vertex="1" parent="1"><mxGeometry x="20" y="220" width="240" height="80" as="geometry"/></mxCell>`,
  );
  const swRes = checkXml(sandwich, "proposal-solemn", {
    profile: "roadmap",
    track: "proposal-clean",
    targetWidthMm: 160,
  });
  assert.equal(swRes.gate, "pass", JSON.stringify(swRes.issues));
  assert.deepEqual(swRes.pages[0].offPalette, []);

  // 5. exhibition-board / survey-mosaic 同样受申报书 160mm 缩印字号红线约束（<7pt error）
  const tinyBoard = model(
    `<mxCell id="l" value="左" style="fontSize=12;fillColor=#FFFFFF;fontColor=#0F172A;strokeColor=#0F172A" vertex="1" parent="1"><mxGeometry x="0" y="0" width="120" height="50" as="geometry"/></mxCell>` +
      `<mxCell id="r" value="右" style="fontSize=12;fillColor=#FFFFFF;fontColor=#0F172A;strokeColor=#0F172A" vertex="1" parent="1"><mxGeometry x="800" y="0" width="120" height="50" as="geometry"/></mxCell>`,
  );
  for (const prof of ["exhibition-board", "survey-mosaic"]) {
    const res = checkXml(tinyBoard, "proposal-solemn", {
      profile: prof,
      track: "proposal-clean",
      targetWidthMm: 160,
    });
    assert.ok(res.issues.some((i) => i.code === "font-too-small" && i.severity === "error"));
  }
});
