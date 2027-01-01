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
import {
  recordReview,
  showReview,
  type RecordReviewInput,
} from "./application/review.js";
import { runtime } from "./application/runtime.js";
import {
  checkXml,
  normalizeProfile,
} from "./core/diagram-check.js";
import {
  emitPrimitive,
  listPrimitives,
  type PrimitiveName,
} from "./core/primitives.js";
import { listTemplates, renderTemplate } from "./core/templates.js";
import {
  initPatternForWorkspace,
  listPatternsForWorkspace,
  showPatternForWorkspace,
} from "./application/pattern-service.js";
import {
  compileDiagramIr,
  type CompilerEngineName,
} from "./core/layout/index.js";
import { type VisualTrack } from "./core/palettes.js";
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
  const embedded = (options.mode ?? "embedded") === "embedded";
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
        title: "绘图指导",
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
        case "background.inspect":
        case "background.repair": {
          if (!embedded) throw Error("独立版不支持后台操作");
          const input = action === "background.inspect"
            ? z.strictObject({}).parse(payload)
            : z.strictObject({ ids: z.array(z.string().regex(/^[a-f0-9]{64}$/)) }).parse(payload);
          return library(scope.workspaceRoot, action, input);
        }
        case "diagram.saveExports":
          return saveEditorExports(scope.workspaceRoot, payload);
        case "diagram.savePreview":
          return savePreview(scope.workspaceRoot, payload);
        case "diagram.gallery":
          z.strictObject({}).parse(payload ?? {});
          return library(scope.workspaceRoot, "gallery", {}, embedded);
        case "diagram.batch": {
          const parsed = z
            .strictObject({
              batchOp: z.enum([
                "archive",
                "unarchive",
                "setGroup",
                "removeGroup",
                "setChapter",
                "linkLineage",
                "applySuggestedLineages",
              ]),
              keys: z.array(z.string().min(1)).optional(),
              group: z.string().trim().min(1).optional(),
              chapter: z.string().optional(),
              chains: z.array(z.array(z.string().min(1)).min(2)).optional(),
            })
            .parse(payload ?? {});
          return library(scope.workspaceRoot, "batch", parsed);
        }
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
        case "diagram.auditDeck":
        case "audit-deck": {
          const parsed = z
            .strictObject({
              group: z.string().optional(),
              chapter: z.string().optional(),
              maxConsecutive: z.number().int().min(2).max(10).optional(),
            })
            .parse(payload ?? {});
          return library(scope.workspaceRoot, "audit-deck", parsed);
        }
        case "pattern.list":
        case "diagram.pattern.list": {
          const parsed = z
            .strictObject({
              scene: z.string().optional(),
              category: z.string().optional(),
              style: z.string().optional(),
              engine: z.enum(["drawio", "matplotlib"]).optional(),
              profile: z.string().optional(),
              query: z.string().optional(),
              includePreview: z.boolean().optional(),
            })
            .parse(payload ?? {});
          return listPatternsForWorkspace(scope.workspaceRoot, {
            ...parsed,
            includePreview: parsed.includePreview ?? true,
          });
        }
        case "pattern.search":
        case "diagram.pattern.search": {
          const parsed = z
            .strictObject({
              query: z.string().trim().min(1),
              scene: z.string().optional(),
              style: z.string().optional(),
              engine: z.enum(["drawio", "matplotlib"]).optional(),
              includePreview: z.boolean().optional(),
            })
            .parse(payload ?? {});
          return listPatternsForWorkspace(scope.workspaceRoot, {
            ...parsed,
            includePreview: parsed.includePreview ?? true,
          });
        }
        case "pattern.show":
        case "diagram.pattern.show": {
          const parsed = z
            .strictObject({
              id: z.string().trim().min(1),
              includeTemplate: z.boolean().optional(),
            })
            .parse(payload ?? {});
          return showPatternForWorkspace(
            scope.workspaceRoot,
            parsed.id,
            parsed.includeTemplate ?? false,
          );
        }
        case "pattern.init":
        case "diagram.pattern.init": {
          const parsed = z
            .strictObject({
              id: z.string().trim().min(1),
              key: z.string().optional(),
              title: z.string().optional(),
              tone: z.string().optional(),
              theme: z.string().optional(),
              profile: z.string().optional(),
              track: z.enum(["proposal-clean", "paper-arch", "journal-mechanism"]).optional(),
              chapter: z.string().optional(),
              group: z.string().optional(),
              supersedes: z.string().optional(),
            })
            .parse(payload ?? {});
          return initPatternForWorkspace(scope.workspaceRoot, parsed);
        }
        case "template.list":
        case "diagram.template.list": {
          const parsed = z
            .strictObject({ profile: z.string().optional() })
            .parse(payload ?? {});
          const all = listTemplates();
          const filter = parsed.profile
            ? normalizeProfile(parsed.profile)
            : undefined;
          return {
            templates: filter ? all.filter((t) => t.profile === filter) : all,
          };
        }
        case "template.init":
        case "diagram.template.init": {
          const parsed = z
            .strictObject({
              template: z.string().min(1),
              theme: z.string().optional(),
              tone: z.string().optional(),
              profile: z.string().optional(),
              track: z.enum(["proposal-clean", "paper-arch", "journal-mechanism"]).optional(),
              key: z.string().optional(),
              title: z.string().optional(),
              chapter: z.string().optional(),
              group: z.string().optional(),
              supersedes: z.string().optional(),
            })
            .parse(payload ?? {});
          const rendered = renderTemplate(parsed);
          const check = checkXml(rendered.xml, rendered.theme, {
            profile: rendered.profile,
            track: (parsed.track as VisualTrack | undefined) ?? rendered.track,
          });
          if (parsed.key) {
            const created = await library(scope.workspaceRoot, "create", {
              key: parsed.key,
              xml: rendered.xml,
              title: rendered.title,
              diagramType: rendered.diagramType,
              palette: rendered.theme,
              tone: rendered.tone,
              profile: rendered.profile,
              track: parsed.track ?? rendered.track,
              ...(parsed.chapter !== undefined ? { chapter: parsed.chapter } : {}),
              ...(parsed.group !== undefined ? { group: parsed.group } : {}),
              ...(parsed.supersedes !== undefined ? { supersedes: parsed.supersedes } : {}),
            });
            return { ...rendered, check, created };
          }
          return { ...rendered, check };
        }
        case "primitive.list":
        case "diagram.primitive.list": {
          const parsed = z
            .strictObject({ category: z.string().optional() })
            .parse(payload ?? {});
          const all = listPrimitives();
          return {
            primitives: parsed.category
              ? all.filter((p) => p.category === parsed.category)
              : all,
          };
        }
        case "primitive.emit":
        case "diagram.primitive.emit": {
          const parsed = z
            .strictObject({
              name: z.string().min(1),
              theme: z.string().optional(),
              label: z.string().optional(),
              params: z.record(z.string(), z.unknown()).optional(),
              fragment: z.boolean().optional(),
            })
            .parse(payload ?? {});
          return emitPrimitive({
            name: parsed.name as PrimitiveName,
            theme: parsed.theme,
            label: parsed.label,
            params: parsed.params,
            wrapDocument: parsed.fragment !== true,
          });
        }
        case "diagram.compile":
        case "compile": {
          const parsed = z
            .strictObject({
              ir: z.record(z.string(), z.unknown()),
              engine: z
                .enum([
                  "auto",
                  "elk",
                  "elk-layered",
                  "band-stack",
                  "bus-microarch",
                  "mirror-compare",
                ])
                .optional(),
              strictBudget: z.boolean().optional(),
            })
            .parse(payload ?? {});
          return compileDiagramIr(parsed.ir, {
            engine: parsed.engine as CompilerEngineName | undefined,
            strictBudget: parsed.strictBudget,
          });
        }
        case "diagram.patch":
        case "patch": {
          const parsed = z
            .strictObject({
              key: z.string().min(1),
              ops: z.array(z.record(z.string(), z.unknown())).min(1),
              baseSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
              variant: z.string().optional(),
            })
            .parse(payload ?? {});
          return library(scope.workspaceRoot, "patch", {
            key: parsed.key,
            ops: parsed.ops as Parameters<typeof library>[2] extends { ops?: infer O } ? O : never,
            baseSha256: parsed.baseSha256,
            variant: parsed.variant,
          });
        }
        case "review.record":
        case "diagram.review.record": {
          const parsed = commands["review record"].schema.parse(payload ?? {});
          return recordReview(
            scope.workspaceRoot,
            parsed as unknown as RecordReviewInput,
          );
        }
        case "review.show":
        case "diagram.review.show": {
          const parsed = z
            .strictObject({ key: z.string().min(1) })
            .parse(payload ?? {});
          return showReview(scope.workspaceRoot, parsed.key);
        }
        case "object.preview":
        case "object.workspace": {
          const parsed = z
            .strictObject({
              kind: z.literal("diagram").optional(),
              key: z.string().trim().min(1).optional(),
              path: z.string().trim().min(1).optional(),
              ...(action === "object.preview" ? {
                page: z.number().optional(), anchor: z.string().optional(),
              } : {}),
            })
            .parse(payload ?? {});
          return library(scope.workspaceRoot, action, parsed);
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
          return library(scope.workspaceRoot, action, {}, embedded);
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
        ["root", "file", "force", "editedBy", "out", "ir"].some((k) =>
          Object.hasOwn(raw, k),
        )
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
      return library(scope.workspaceRoot, op, { ...args, xml }, embedded);
    },
  };
}
export default createDashBearPlugin;
