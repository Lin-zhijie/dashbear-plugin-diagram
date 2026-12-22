import test from "node:test";
import assert from "node:assert/strict";
import { checkXml, contrast } from "../dist/core/diagram-check.js";
import { xml, node, model } from "./fixtures.mjs";
import { nextFor } from "../dist/application/next.js";
const inspect = (body) => checkXml(model(body)).pages[0];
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
test("多页独立、重叠不重复计面积、边界相接无冲突", () => {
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
  assert.equal(pages[1].densityFlag, "dense");
  assert.equal(pages[1].overlapCount, 1);
  assert.equal(inspect(node("a", 0) + node("b", 100)).overlapCount, 0);
  assert.equal(inspect(node("a", 0) + node("b", 400)).densityFlag, "sparse");
});
test("父子与隐藏节点不误报，断头边单列", () => {
  const p = inspect(
    node("a", 0) +
      node("b", 0, 0, "x", "", "a") +
      node("c", 10).replace("vertex", 'visible="0" vertex') +
      '<mxCell id="e" edge="1" source="a" target="missing" parent="1"/>',
  );
  assert.equal(p.overlapCount, 0);
  assert.equal(p.nodes, 2);
  assert.deepEqual(p.dangling, ["e"]);
});
test("语义色、WCAG、双语长文和下一条命令", () => {
  assert.equal(contrast("#FFFFFF", "#000000"), 21);
  const b = Array.from({ length: 5 }, (_, i) =>
    node(
      "a" + i,
      i * 130,
      0,
      i ? "word ".repeat(19) : "图".repeat(26),
      "fillColor=#CCCCD" + i + ";fontColor=#CCCCCC;strokeColor=#111111",
    ),
  ).join("");
  const check = checkXml(model(b)),
    p = check.pages[0];
  assert.equal(p.longText.length, 5);
  assert.ok(p.tooManyFills);
  assert.equal(p.lowContrast.length, 5);
  assert.ok(p.offPalette.includes("#111111"));
  assert.match(nextFor("W", "a", check, [], []).next, /layout-and-density/);
  assert.deepEqual(nextFor("W", "a", checkXml(xml), [], ["g"]), {});
  assert.match(
    nextFor("W", "a", checkXml(xml), ["thumb.png"], []).next,
    /render/,
  );
});
