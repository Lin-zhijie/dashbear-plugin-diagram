import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { listTemplates, renderTemplate } from "../dist/core/templates.js";
import { listPrimitives, emitPrimitive } from "../dist/core/primitives.js";
import { buildResearchLibraryXml } from "../dist/core/stencils.js";
import { checkXml, parseXml, PROFILES } from "../dist/core/diagram-check.js";
import { setup } from "./fixtures.mjs";

test("13 套科研骨架模板完整覆盖 10 大精细 Profile，且 100% 原生通过新版 check --strict (gate=pass)", () => {
  const templates = listTemplates();
  assert.equal(templates.length, 13);
  const coveredProfiles = new Set(templates.map((t) => t.profile));
  for (const profile of PROFILES) {
    assert.ok(coveredProfiles.has(profile), `缺少覆盖 profile=${profile} 的模板`);
  }

  for (const tpl of templates) {
    const rendered = renderTemplate({ template: tpl.id });
    const res = checkXml(rendered.xml, rendered.theme, {
      profile: rendered.profile,
      track: rendered.track,
      targetWidthMm: 160,
    });
    assert.equal(
      res.gate,
      "pass",
      `模板 ${tpl.id} (${tpl.profile}) 未通过 strict 门禁: ${JSON.stringify(res.issues)}`,
    );
    assert.equal(res.summary.errors, 0);
    assert.equal(res.summary.warnings, 0);
    assert.equal(res.summary.trueOverlapCount, 0);
    assert.equal(res.pages[0].dangling.length, 0);
    assert.equal(res.pages[0].offPalette.length, 0);
    if (
      [
        "exhibition-four-tier",
        "survey-6grid-mosaic",
        "sandwich-problem-content-output",
      ].includes(tpl.id)
    ) {
      assert.ok(
        res.summary.effectiveMinFontPt >= 8,
        `${tpl.id} 缩印字号应 ≥8.0pt，实际 ${res.summary.effectiveMinFontPt}pt`,
      );
    }
  }

  // 重点研发严肃主题回归：两套申报书骨架在 160mm 通栏下 0 error 0 warn (等效字号 ≥8pt)
  for (const tplId of ["problem-driven-roadmap", "task-decomposition-graph"]) {
    const rendered = renderTemplate({ template: tplId, theme: "proposal-solemn" });
    const res = checkXml(rendered.xml, "proposal-solemn", {
      profile: rendered.profile,
      track: "proposal-clean",
      targetWidthMm: 160,
    });
    assert.equal(
      res.gate,
      "pass",
      `模板 ${tplId} + proposal-solemn 未通过 strict 门禁: ${JSON.stringify(res.issues)}`,
    );
    assert.ok(
      res.summary.effectiveMinFontPt >= 8,
      `${tplId} 缩印字号应 ≥8.0pt，实际 ${res.summary.effectiveMinFontPt}pt`,
    );
  }
});

test("17 种科研软装原语与 draw.io 侧栏元件库 XML 均可解析且合规", () => {
  const primitives = listPrimitives();
  assert.equal(primitives.length, 17);
  for (const name of [
    "photo-slot",
    "image-embed-frame",
    "vertical-spine-banner",
    "semantic-feature-rail",
  ]) {
    assert.ok(primitives.some((p) => p.name === name), `缺少新原语 ${name}`);
  }
  for (const prim of primitives) {
    const out = emitPrimitive({ name: prim.name, theme: "proposal-solemn" });
    assert.ok(out.cellCount >= 1);
    const pages = parseXml(out.xml);
    assert.equal(pages.length, 1);
    const res = checkXml(out.xml, "proposal-solemn");
    assert.equal(
      res.summary.errors,
      0,
      `原语 ${prim.name} 体检有错: ${JSON.stringify(res.issues)}`,
    );
    assert.deepEqual(res.pages[0].offPalette, []);
    if (prim.name === "image-embed-frame") {
      assert.match(out.fragment, /image=data:image\/png,[A-Za-z0-9+/=]+/);
      assert.ok(!/;base64,/i.test(out.fragment));
      assert.equal(res.pages[0].imageNodeCount, 1);
    }
  }

  const libXml = buildResearchLibraryXml("paper-arch");
  assert.match(libXml, /^<mxlibrary>\[.*\]<\/mxlibrary>\n?$/s);
  const entries = JSON.parse(libXml.replace(/^<mxlibrary>|<\/mxlibrary>\s*$/g, ""));
  assert.equal(entries.length, 17);
  for (const e of entries) {
    assert.ok(e.w > 0 && e.h > 0 && e.title && e.xml.includes("<mxGraphModel>"));
  }
});

test("CLI template init（含 tone）、局部 patch（乐观锁与变体保护）及 review record/show 全链路", async (t) => {
  const { root, overridePath } = await setup(t);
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

  // 1. template init 直接建图并写入 tone / profile / track
  const initRes = run(
    "template",
    "init",
    "--template",
    "hardware-bus-microarch",
    "--key",
    "nic-arch",
    "--title",
    "800G 网卡微架构",
    "--tone",
    "顶会极简芯片风，总线居中突出硬件微阵列",
  );
  assert.equal(initRes.check.gate, "pass");
  const readme = await fs.readFile(
    path.join(root, "diagrams", "items", "nic-arch", "README.md"),
    "utf8",
  );
  assert.match(readme, /> \*\*绘图基调（Tone）\*\*：顶会极简芯片风，总线居中突出硬件微阵列/);

  const shown = run("show", "--key", "nic-arch");
  assert.equal(shown.profile, "microarch");
  assert.equal(shown.tone, "顶会极简芯片风，总线居中突出硬件微阵列");

  // 2. 局部 patch：按 cellId 修改标题与样式，并验证乐观锁
  const ops = JSON.stringify([
    { op: "setValue", cellId: "c-ctrl", value: "控制核心" },
    { op: "setStyle", cellId: "c-ctrl", patch: { strokeWidth: "2" } },
  ]);
  assert.throws(
    () =>
      run(
        "patch",
        "--key",
        "nic-arch",
        "--ops",
        ops,
        "--base-sha256",
        "0".repeat(64),
      ),
    /baseSha256/,
  );
  const patched = run(
    "patch",
    "--key",
    "nic-arch",
    "--ops",
    ops,
    "--base-sha256",
    shown.actualSha256,
  );
  assert.equal(patched.applied, 2);
  assert.equal(patched.check.gate, "pass");
  assert.match(run("show", "--key", "nic-arch").xml, /控制核心/);

  // 3. review record / show 与 T<=3 止停提醒
  const r1 = run(
    "review",
    "record",
    "--key",
    "nic-arch",
    "--faithfulness",
    "4",
    "--conciseness",
    "3",
    "--readability",
    "4",
    "--aesthetics",
    "4",
    "--verdict",
    "revise",
    "--notes",
    "首轮缩字检查",
  );
  assert.equal(r1.latestRound, 1);
  assert.equal(r1.readyToDeliver, false);

  run(
    "review",
    "record",
    "--key",
    "nic-arch",
    "--faithfulness",
    "4",
    "--conciseness",
    "4",
    "--readability",
    "4",
    "--aesthetics",
    "3",
    "--round",
    "3",
    "--verdict",
    "revise",
  );
  const shownRev = run("review", "show", "--key", "nic-arch");
  assert.equal(shownRev.exists, true);
  assert.equal(shownRev.rounds.length, 2);
  assert.match(shownRev.stopAdvisory, /T=3/);
});
