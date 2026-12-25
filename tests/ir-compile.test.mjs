import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { compileDiagramIr } from "../dist/core/layout/index.js";
import { validateIr } from "../dist/core/ir.js";
import { setup } from "./fixtures.mjs";

test("DiagramIR v1 经 elkjs 自动布局引擎编译为可编辑嵌套 .drawio 并通过 strict 门禁", async () => {
  const ir = {
    schemaVersion: 1,
    title: "RDMA 快速路径流水",
    tone: "顶会硬件数据面，左右正交流水线加微结构队列",
    captionClaim: "压缩热态缓存将 800G 网卡查表延迟压至亚微秒级",
    profile: "microarch",
    track: "paper-arch",
    theme: "paper-arch",
    direction: "LR",
    layout: "elk-layered",
    zones: [
      { id: "z-in", label: "解析域", role: "group", style: "dashed" },
      { id: "z-core", label: "执行域", role: "group", style: "dashed" },
    ],
    nodes: [
      { id: "n-rx", zoneId: "z-in", label: "报文解析", role: "primary" },
      {
        id: "n-q",
        zoneId: "z-in",
        label: "RX FIFO",
        kind: "slotQueue",
        micro: { slots: 5, occupied: 3 },
      },
      {
        id: "n-lut",
        zoneId: "z-core",
        label: "SRAM 缓存",
        kind: "microGrid",
        role: "secondary",
        micro: { rows: 2, cols: 4, footerLabel: "8-Bank" },
      },
      { id: "n-tx", zoneId: "z-core", label: "线速发射", role: "accent" },
    ],
    flows: [
      { id: "f1", from: "n-rx", to: "n-q", level: "main" },
      { id: "f2", from: "n-q", to: "n-lut", level: "main" },
      { id: "f3", from: "n-lut", to: "n-tx", level: "main" },
    ],
  };

  const out = await compileDiagramIr(ir);
  assert.equal(out.engine, "elk-layered");
  assert.equal(
    out.check.gate,
    "pass",
    `ELK 编译结果未过 strict: ${JSON.stringify(out.check.issues)}`,
  );
  assert.match(out.xml, /container=1/);
  assert.equal(out.check.summary.trueOverlapCount, 0);
});

test("专用布局引擎 band-stack / bus-microarch / mirror-compare 均产出通过 strict 的 .drawio", async () => {
  const bandIr = {
    schemaVersion: 1,
    title: "问题驱动技术路线",
    profile: "roadmap",
    track: "proposal-clean",
    theme: "proposal-clean",
    layout: "band-stack",
    zones: [
      { id: "drv", label: "核心瓶颈", role: "driver", style: "solid" },
      { id: "l1", label: "架构机理层", role: "layer", style: "solid" },
      { id: "l2", label: "系统验证层", role: "layer", style: "solid" },
    ],
    nodes: [
      { id: "d1", zoneId: "drv", label: "高密状态墙", role: "neutral" },
      { id: "a1", zoneId: "l1", label: "热态索引", role: "neutral" },
      { id: "a2", zoneId: "l1", label: "硬件流水", role: "neutral" },
      { id: "b1", zoneId: "l2", label: "原型流片", role: "neutral" },
      { id: "b2", zoneId: "l2", label: "千卡实测", role: "neutral" },
    ],
    flows: [
      { id: "f1", from: "d1", to: "a1", level: "main", style: "blockArrow" },
      { id: "f2", from: "a1", to: "b1", level: "main", style: "blockArrow" },
      { id: "f3", from: "a2", to: "b2", level: "main", style: "blockArrow" },
    ],
  };
  const bandOut = await compileDiagramIr(bandIr);
  assert.equal(bandOut.engine, "band-stack");
  assert.equal(bandOut.check.gate, "pass", JSON.stringify(bandOut.check.issues));

  const busIr = {
    schemaVersion: 1,
    title: "片上总线微架构",
    profile: "microarch",
    theme: "paper-arch",
    layout: "bus-microarch",
    zones: [
      { id: "z-top", label: "控制平面", style: "dashed" },
      { id: "z-bot", label: "片上存储阵列", style: "dashed" },
    ],
    nodes: [
      { id: "c1", zoneId: "z-top", label: "PCIe 主机", role: "primary" },
      { id: "c2", zoneId: "z-top", label: "控制核", role: "secondary" },
      {
        id: "m1",
        zoneId: "z-bot",
        label: "SRAM",
        kind: "microGrid",
        role: "primary",
        micro: { rows: 2, cols: 4, footerLabel: "SRAM" },
      },
      {
        id: "m2",
        zoneId: "z-bot",
        label: "TX FIFO",
        kind: "slotQueue",
        micro: { slots: 5, occupied: 3 },
      },
    ],
    bus: { id: "b-main", label: "片上高速总线" },
    flows: [],
  };
  const busOut = await compileDiagramIr(busIr);
  assert.equal(busOut.engine, "bus-microarch");
  assert.equal(busOut.check.gate, "pass", JSON.stringify(busOut.check.issues));

  const mirrorIr = {
    schemaVersion: 1,
    title: "基线与本文方案对照",
    profile: "comparison",
    theme: "topconf-mono-accent",
    layout: "mirror-compare",
    zones: [
      { id: "z-b", label: "基线方案", style: "dashed" },
      { id: "z-o", label: "本文方案", style: "solid" },
    ],
    nodes: [
      { id: "b1", zoneId: "z-b", label: "全量上下文", role: "neutral" },
      { id: "b2", zoneId: "z-b", label: "片外访存", role: "neutral" },
      { id: "o1", zoneId: "z-o", label: "热态索引", role: "neutral" },
      { id: "o2", zoneId: "z-o", label: "片上压缩缓存", role: "accent" },
    ],
    flows: [
      { id: "fb", from: "b1", to: "b2", level: "secondary" },
      { id: "fo", from: "o1", to: "o2", level: "main" },
    ],
  };
  const mirrorOut = await compileDiagramIr(mirrorIr);
  assert.equal(mirrorOut.engine, "mirror-compare");
  assert.equal(
    mirrorOut.check.gate,
    "pass",
    JSON.stringify(mirrorOut.check.issues),
  );
});

test("IR 拓扑与字数预算校验，及 CLI compile + check --strict 退出码 0/2 验证", async (t) => {
  assert.throws(() =>
    validateIr({
      schemaVersion: 1,
      title: "bad",
      nodes: [{ id: "a", label: "节点A" }],
      flows: [{ id: "e1", from: "a", to: "missing" }],
    }),
  );

  const proseIr = {
    schemaVersion: 1,
    title: "散文超标测试",
    profile: "model",
    nodes: [{ id: "a", label: "这是一个包含句号的超长散文描述节点。" }],
    flows: [],
  };
  await assert.rejects(
    compileDiagramIr(proseIr, { strictBudget: true }),
    /字数预算/,
  );

  const { root } = await setup(t);
  const irPath = path.join(root, "spec.ir.json");
  const outPath = path.join(root, "compiled.drawio");
  await fs.writeFile(
    irPath,
    JSON.stringify({
      schemaVersion: 1,
      title: "极简流程",
      profile: "flow",
      theme: "flow-minimal",
      layout: "elk-layered",
      zones: [{ id: "z1", label: "主流程" }],
      nodes: [
        { id: "n1", zoneId: "z1", label: "输入" },
        { id: "n2", zoneId: "z1", label: "计算", role: "primary" },
        { id: "n3", zoneId: "z1", label: "输出" },
      ],
      flows: [
        { id: "e1", from: "n1", to: "n2", level: "main" },
        { id: "e2", from: "n2", to: "n3", level: "main" },
      ],
    }),
  );

  const comp = spawnSync(
    process.execPath,
    ["dist/cli/main.js", "compile", "--ir", irPath, "--out", outPath, "--json"],
    { encoding: "utf8" },
  );
  assert.equal(comp.status, 0, comp.stderr);
  const okCheck = spawnSync(
    process.execPath,
    ["dist/cli/main.js", "check", "--file", outPath, "--profile", "flow", "--palette", "flow-minimal", "--strict", "--json"],
    { encoding: "utf8" },
  );
  assert.equal(okCheck.status, 0, okCheck.stdout + okCheck.stderr);

  // 制造必挂文件验证 --strict 退出码 2
  const badPath = path.join(root, "bad.drawio");
  await fs.writeFile(
    badPath,
    '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="x" value="这是一段超长带句号的散文卡片墙内容。• 项一 • 项二 • 项三" style="rounded=1;fontSize=8;fillColor=#FFFFFF;fontColor=#111827" vertex="1" parent="1"><mxGeometry x="0" y="0" width="2000" height="50" as="geometry"/></mxCell></root></mxGraphModel>',
  );
  const failCheck = spawnSync(
    process.execPath,
    ["dist/cli/main.js", "check", "--file", badPath, "--strict", "--json"],
    { encoding: "utf8" },
  );
  assert.equal(failCheck.status, 2);
  assert.equal(JSON.parse(failCheck.stdout).gate, "fail");
});
