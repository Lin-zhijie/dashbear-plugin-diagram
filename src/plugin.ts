import { readFileSync } from "node:fs";
import { z } from "zod";
import type {
  DashBearPlugin,
  PluginMode,
  PluginRegistrationManifest,
} from "@dashbear/plugin-sdk";
import {
  Guidance,
  guideOutputSchema,
  guideSchema,
} from "./application/guidance.js";
import { library } from "./application/library.js";
import {
  render,
  saveEditorExports,
  savePreview,
} from "./application/render.js";
import { runtime } from "./application/runtime.js";
import { commands, hasCommand } from "./cli/catalog.js";
const registration = JSON.parse(
  readFileSync(new URL("../dashbear-plugin.json", import.meta.url), "utf8"),
) as PluginRegistrationManifest;
const manifest = {
  ...registration,
  standaloneCommand: "node dist/standalone/cli.js --root <工作区>",
};

// 仅服务端构造时指定覆写文件，桥接消息不得重定向用户配置或读入任意本机文件。
export function createDashBearPlugin(
  options: { overridePath?: string; mode?: PluginMode } = {},
): DashBearPlugin {
  const guide = (mode = options.mode ?? "embedded") =>
    new Guidance(mode, options.overridePath);
  const expert = () => new Guidance("embedded", options.overridePath, true);
  function register(
    server: Parameters<DashBearPlugin["registerMcpTools"]>[0],
    provider: Guidance,
  ) {
    server.registerTool(
      "diagram_get_guidance",
      {
        title: "绘图台指导",
        description:
          "论文配图先用 category=bootstrap 读取绘图原则，entryId 阅读专题。cli.commands 列出当前身份的全部命令，首次使用或版本变化时按 cli.help 核对配套目录。",
        inputSchema: guideSchema,
        outputSchema: guideOutputSchema,
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      async (input) => {
        const data = await provider.query(input);
        return {
          content: [{ type: "text", text: JSON.stringify(data) }],
          structuredContent: data,
        };
      },
    );
  }
  return {
    manifest,
    checkRuntime: runtime,
    registerMcpTools(server, context) {
      register(server, guide(context.mode));
    },
    registerExpertTools(server) {
      register(server, expert());
    },
    getExpertGuidanceSnapshot() {
      return expert().snapshot();
    },
    getGuidanceSnapshot(mode) {
      return guide(mode).snapshot();
    },
    async handleBridgeAction(scope, action, payload) {
      const guidance = () =>
        (payload as { expert?: unknown } | null)?.expert === true
          ? expert()
          : guide();
      switch (action) {
        case "guidance.snapshot":
        case "guidance.getSnapshot":
          return guidance().snapshot();
        case "guidance.saveEntry":
        case "guidance.resetEntry":
          return guidance().edit(payload, action === "guidance.resetEntry");
        case "runtime.check":
          return runtime();
        case "diagram.saveExports":
          return saveEditorExports(scope.workspaceRoot, payload);
        case "diagram.savePreview":
          return savePreview(scope.workspaceRoot, payload);
        case "diagram.gallery":
          z.strictObject({}).parse(payload ?? {});
          return library(scope.workspaceRoot, "gallery");
        case "diagram.compare":
          return library(
            scope.workspaceRoot,
            "compare",
            z
              .strictObject({ key: z.string(), name: z.string() })
              .parse(payload),
          );
        case "diagram.adopt": {
          const { key, name, expectSha256, variantSha256 } = z
            .strictObject({
              key: z.string(),
              name: z.string(),
              expectSha256: z.string().length(64),
              variantSha256: z.string().length(64).optional(),
            })
            .parse(payload);
          return library(scope.workspaceRoot, "adopt", {
            key,
            name,
            expect: expectSha256,
            variantSha256,
          });
        }
        case "object.workspace": {
          const parsed = z
            .strictObject({
              kind: z.literal("diagram").optional(),
              key: z.string().trim().min(1).optional(),
              path: z.string().trim().min(1).optional(),
            })
            .parse(payload ?? {});
          return library(scope.workspaceRoot, "object.workspace", parsed);
        }
        case "object.workspaces": {
          const parsed = z
            .strictObject({
              query: z.string().optional(),
              limit: z.number().int().min(1).max(500).optional(),
            })
            .parse(payload ?? {});
          return library(scope.workspaceRoot, "object.workspaces", parsed);
        }
        case "object.asset": {
          const parsed = z
            .strictObject({
              kind: z.literal("diagram").optional(),
              key: z.string().trim().min(1).optional(),
              path: z.string().trim().min(1).optional(),
            })
            .parse(payload ?? {});
          return library(scope.workspaceRoot, "object.asset", parsed);
        }
        case "overview.summary":
          return library(scope.workspaceRoot, action);
      }
      const op = action.replace(/^diagram[s]?\./, "").replaceAll(".", " ");

      const command = op === "save" ? "update" : op === "new" ? "create" : op;
      if (
        !hasCommand(command) ||
        ["guide", "schema", "doctor"].includes(command)
      )
        throw Error("未知桥接动作 " + action);
      const { xml, ...raw } = z
        .object({ xml: z.string().optional() })
        .passthrough()
        .parse(payload ?? {});
      if (
        ["root", "file", "force", "editedBy"].some((k) => Object.hasOwn(raw, k))
      )
        throw Error("桥接不接受路径、强制覆盖或身份参数");
      const needsXml = [
        "create",
        "add",
        "import",
        "update",
        "variant add",
      ].includes(command);
      if (op === "save" && raw.expectSha256 !== undefined) {
        raw.expect = raw.expectSha256;
        delete raw.expectSha256;
      }
      const args = commands[command].schema.parse({
        ...raw,
        ...(needsXml ? { file: "inline" } : {}),
      });
      if (op === "render")
        return render(scope.workspaceRoot, { ...args } as Parameters<
          typeof render
        >[1]);
      if (needsXml && !xml) throw Error("缺少 XML");
      return library(scope.workspaceRoot, op, { ...args, xml });
    },
  };
}
export default createDashBearPlugin;
