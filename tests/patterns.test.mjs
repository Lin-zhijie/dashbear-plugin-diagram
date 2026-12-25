import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { setup } from "./fixtures.mjs";
import {
  listPatterns,
  getPattern,
  PATTERN_SCENES,
  PATTERN_STYLES,
} from "../dist/core/patterns.js";
import { checkXml } from "../dist/core/diagram-check.js";
import { Guidance } from "../dist/application/guidance.js";

test("三维样板库完整覆盖 5 大场景 × 8 种风格 × 47 个交织样板且全部 draw.io 通过严格体检", async () => {
  const catalog = await listPatterns({ includePreview: true });
  assert.equal(catalog.catalogTotal, 47);
  assert.equal(catalog.scenes.length, PATTERN_SCENES.length);
  assert.equal(catalog.styles.length, PATTERN_STYLES.length);
  for (const s of catalog.scenes) {
    assert.ok(s.count >= 6, `场景 ${s.id} 样板数应 ≥ 6，实际 ${s.count}`);
  }
  for (const st of catalog.styles) {
    assert.ok(st.count >= 3, `风格 ${st.id} 样板数应 ≥ 3，实际 ${st.count}`);
  }

  let drawioCount = 0;
  let pyCount = 0;
  for (const item of catalog.patterns) {
    assert.ok(item.previewDataUri?.startsWith("data:image/svg+xml;base64,"), `${item.id} 缺少预览图`);
    const detail = await getPattern(item.id);
    assert.ok(detail.prompt.includes("反照抄"), `${item.id} prompt.md 缺少反照抄原创宪法`);
    assert.ok(detail.template.length > 100, `${item.id} 模板内容过短`);
    if (item.engine === "drawio") {
      const check = checkXml(detail.template, item.recommendedTheme, {
        profile: item.profile,
        track: item.track,
        targetWidthMm: item.constraints.targetWidthMm,
      });
      assert.equal(check.valid, true, `${item.id} XML 非法`);
      assert.notEqual(
        check.gate,
        "fail",
        `${item.id} 未通过 checkXml 门禁：${JSON.stringify(check.issues.filter((i) => i.severity === "error"))}`,
      );
      drawioCount++;
    } else {
      assert.match(detail.template, /matplotlib/);
      assert.match(detail.template, /data\.json/);
      pyCount++;
    }
  }
  assert.equal(drawioCount, 43);
  assert.equal(pyCount, 4);
});

test("样板库支持多维筛选、课题目录覆写以及 CLI + 桥接一键初始化（draw.io 与 matplotlib）", async (t) => {
  const { root, call } = await setup(t);

  // 1. 按场景、风格、关键词检索
  const keyRd = await call("pattern.list", { scene: "key-rd-grant" });
  assert.equal(keyRd.total, 14);
  const searched = await call("pattern.search", { query: "重点研发 展厅" });
  assert.ok(searched.total >= 2);
  assert.ok(searched.patterns.some((p) => p.id === "key-rd-grant/overall-panorama/exhibition-real"));

  // 2. 课题自定义 .dashbear/diagram-patterns/ 覆写支持
  const customDir = path.join(root, ".dashbear", "diagram-patterns", "sci-paper", "custom-exp", "topconf-mono");
  await fs.mkdir(customDir, { recursive: true });
  await fs.writeFile(
    path.join(customDir, "meta.json"),
    JSON.stringify({
      schemaVersion: 1,
      id: "sci-paper/custom-exp/topconf-mono",
      scene: "sci-paper",
      sceneLabel: "SCI / 国际顶会论文",
      category: "custom-exp",
      categoryLabel: "课题自定义样板",
      style: "topconf-mono",
      styleLabel: "顶会极简黑白点睛风",
      title: "课题专属黑白实验结构图",
      summary: "课题级自定义扩充样板",
      engine: "drawio",
      profile: "architecture",
      track: "paper-arch",
      diagramType: "architecture",
      recommendedTheme: "topconf-mono-accent",
      layoutArchetype: "custom-arch",
      recommendedPrimitives: ["blockArrow"],
      whenToUse: ["本课题定制结构"],
      avoidWhen: [],
      keywords: ["自定义", "课题专属"],
      defaultToneExamples: ["极简黑白架构，单色锁定本课题核心引擎。"],
      templateFile: "template.drawio",
      constraints: { targetWidthMm: 183, minRenderedFontPt: 6 },
    }),
  );
  await fs.writeFile(path.join(customDir, "prompt.md"), "# 课题定制提示词\n\n请勿照抄。\n");
  await fs.writeFile(
    path.join(customDir, "template.drawio"),
    '<mxfile host="dashbear" compressed="false"><diagram id="p1" name="Page-1"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="a" value="核心引擎" style="rounded=0;fillColor=#FFFFFF;strokeColor=#0F172A;fontSize=14;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="140" height="50" as="geometry"/></mxCell></root></mxGraphModel></diagram></mxfile>',
  );
  const withCustom = await listPatterns({ workspaceRoot: root });
  assert.equal(withCustom.catalogTotal, 48);
  assert.equal(
    withCustom.patterns.find((p) => p.id === "sci-paper/custom-exp/topconf-mono")?.source,
    "workspace",
  );

  // 3. 桥接初始化 draw.io 样板入库
  const initDrawio = await call("pattern.init", {
    id: "key-rd-grant/overall-panorama/exhibition-real",
    key: "fig-overall-1",
    title: "800G 总体架构全景",
    chapter: "第一部分",
  });
  assert.equal(initDrawio.created.record.patternId, "key-rd-grant/overall-panorama/exhibition-real");
  assert.equal(initDrawio.created.record.layoutArchetype, "exhibition-four-tier");

  // 4. 桥接初始化 matplotlib 定量图样板入库
  const initPy = await call("pattern.init", {
    id: "sci-paper/quantitative-chart/pub-chart",
    key: "fig-eval-throughput",
    title: "800G 扩展性吞吐对比",
  });
  assert.equal(initPy.created.engine, "matplotlib");
  const scriptContent = await fs.readFile(
    path.join(root, "diagrams", "items", "fig-eval-throughput", "sources", "chart.py"),
    "utf8",
  );
  assert.match(scriptContent, /800G 扩展性吞吐对比/);

  // 5. CLI pattern list / show 端到端冒烟
  const cliRaw = execFileSync(
    process.execPath,
    ["dist/cli/main.js", "pattern", "show", "--id", "nsfc-grant/overall-roadmap/clean-flow", "--root", root, "--json"],
    { encoding: "utf8" },
  );
  const cliJson = JSON.parse(cliRaw);
  assert.equal(cliJson.id, "nsfc-grant/overall-roadmap/clean-flow");
  assert.ok(cliJson.prompt.length > 80);
});

test("指导中心瘦身为 6 篇通用经验并兼容旧条目 ID 别名", async (t) => {
  const { overridePath } = await setup(t);
  const g = new Guidance("embedded", overridePath);
  const boot = await g.query({ category: "bootstrap" });
  assert.equal(boot.entryIndex.length, 6);
  assert.ok(boot.philosophy.length <= 2500);
  assert.ok(JSON.stringify(boot.entryIndex).length <= 2000);
  assert.match(boot.philosophy, /三维绘图样板库/);
  assert.match(boot.philosophy, /pattern list/);

  // 兼容旧条目 ID 查询不报错
  const legacy = await g.query({ entryId: "drawio-xml-craft" });
  assert.equal(legacy.entry.id, "general-primitives-and-craft");
});
