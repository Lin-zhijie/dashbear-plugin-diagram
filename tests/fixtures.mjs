import fs from "node:fs/promises";
import path from "node:path";
import { createDashBearPlugin } from "../dist/plugin.js";
export const node = (
  id,
  x,
  y = 0,
  label = "Input",
  style = "fillColor=#FFFFFF;fontColor=#111827",
  parent = "1",
) =>
  '<mxCell id="' +
  id +
  '" vertex="1" parent="' +
  parent +
  '" value="' +
  label +
  '" style="' +
  style +
  '"><mxGeometry x="' +
  x +
  '" y="' +
  y +
  '" width="100" height="50" as="geometry"/></mxCell>';
export const model = (body) =>
  '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>' +
  body +
  "</root></mxGraphModel>";
export const xml = model(node("a", 0) + node("b", 160));
export const alt = xml.replace("Input", "Output");
// 每次测试独占工作区和个人配置，清理只触及刚创建的目录。
export async function setup(t) {
  const root = await fs.mkdtemp(path.join(process.cwd(), ".test-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const overridePath = path.join(root, "user", "diagram.json");
  const plugin = createDashBearPlugin({ overridePath });
  const call = (action, payload) =>
    plugin.handleBridgeAction(
      { workspaceRoot: root, scopeId: "t", displayName: "test" },
      action,
      payload,
    );
  const item = path.join(root, "diagrams", "items", "fig1");
  return {
    root,
    overridePath,
    plugin,
    call,
    item,
    source: path.join(item, "diagram.drawio"),
    create: () => call("diagram.create", { key: "fig1", xml }),
  };
}
