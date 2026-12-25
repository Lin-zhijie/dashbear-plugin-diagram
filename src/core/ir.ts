import { z } from "zod";
import { TRACKS, getTheme, type ThemeSpec, type VisualTrack } from "./palettes.js";
import {
  PROFILES,
  PROFILE_RULES,
  normalizeProfile,
  type DiagramProfile,
} from "./diagram-check.js";

const profileInput = z.enum([...PROFILES, "flow", "structure"]);

export const irZoneSchema = z.object({
  id: z.string().trim().min(1),
  label: z.string().optional(),
  tag: z.string().optional(),
  parentZoneId: z.string().trim().min(1).optional(),
  role: z.enum(["driver", "layer", "chip", "group", "lane"]).optional(),
  style: z.enum(["solid", "dashed"]).optional(),
});

export const irNodeSchema = z.object({
  id: z.string().trim().min(1),
  zoneId: z.string().trim().min(1).optional(),
  label: z.string().trim().min(1),
  sublabel: z.string().optional(),
  role: z
    .enum(["primary", "secondary", "accent", "warning", "neutral"])
    .optional(),
  kind: z
    .enum([
      "box",
      "decision",
      "tag",
      "microGrid",
      "slotQueue",
      "ringBuffer",
      "bitmapGrid",
      "muxTrapezoid",
      "ratioBar",
      "lockBadge",
      "stepBadge",
    ])
    .optional(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
  step: z.number().int().min(1).max(9).optional(),
  micro: z.record(z.string(), z.unknown()).optional(),
});

export const irFlowSchema = z.object({
  id: z.string().trim().min(1),
  from: z.string().trim().min(1),
  to: z.string().trim().min(1),
  label: z.string().optional(),
  level: z.enum(["main", "secondary", "control", "feedback"]).optional(),
  style: z
    .enum(["blockArrow", "bus", "solid", "dashed", "dashDot"])
    .optional(),
  bidirectional: z.boolean().optional(),
});

export const irBusSchema = z.object({
  id: z.string().trim().min(1),
  label: z.string().trim().min(1),
  zoneId: z.string().trim().min(1).optional(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
});

export const diagramIrSchema = z.object({
  schemaVersion: z.literal(1),
  title: z.string().trim().min(1),
  tone: z.string().trim().min(1).optional(),
  captionClaim: z.string().trim().min(1).optional(),
  profile: profileInput.default("architecture"),
  track: z.enum(TRACKS).optional(),
  theme: z.string().trim().min(1).default("paper-arch"),
  direction: z.enum(["LR", "TB"]).default("LR"),
  layout: z
    .enum(["elk-layered", "band-stack", "bus-microarch", "mirror-compare"])
    .default("elk-layered"),
  zones: z.array(irZoneSchema).default([]),
  nodes: z.array(irNodeSchema).min(1),
  flows: z.array(irFlowSchema).default([]),
  bus: irBusSchema.optional(),
});

export type DiagramIR = z.infer<typeof diagramIrSchema>;
export type IRZone = z.infer<typeof irZoneSchema>;
export type IRNode = z.infer<typeof irNodeSchema>;
export type IRFlow = z.infer<typeof irFlowSchema>;

export interface ValidatedIR {
  ir: DiagramIR;
  profile: DiagramProfile;
  track: VisualTrack;
  theme: ThemeSpec;
  budgetWarnings: string[];
  budgetErrors: string[];
}

function effCharsOf(text: string): number {
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  const words = text.match(/[a-z]+(?:[-'][a-z]+)*/gi)?.length ?? 0;
  return Math.round((han + words * 1.5) * 10) / 10;
}

export function validateIr(raw: unknown): ValidatedIR {
  const ir = diagramIrSchema.parse(raw);
  const profile = normalizeProfile(ir.profile);
  const theme = getTheme(ir.theme);
  const track: VisualTrack = ir.track ?? theme.track;
  const rule = PROFILE_RULES[profile];

  // 1. ID 唯一性与拓扑引用校验
  const allIds = new Set<string>();
  const zoneIds = new Set<string>();
  const nodeIds = new Set<string>();

  for (const zItem of ir.zones) {
    if (allIds.has(zItem.id)) throw Error(`IR 存在重复 ID: ${zItem.id}`);
    allIds.add(zItem.id);
    zoneIds.add(zItem.id);
  }
  for (const n of ir.nodes) {
    if (allIds.has(n.id)) throw Error(`IR 存在重复 ID: ${n.id}`);
    allIds.add(n.id);
    nodeIds.add(n.id);
  }
  if (ir.bus) {
    if (allIds.has(ir.bus.id)) throw Error(`IR 存在重复 ID: ${ir.bus.id}`);
    allIds.add(ir.bus.id);
    nodeIds.add(ir.bus.id);
  }
  for (const f of ir.flows) {
    if (allIds.has(f.id)) throw Error(`IR 存在重复 ID: ${f.id}`);
    allIds.add(f.id);
  }

  for (const zItem of ir.zones) {
    if (zItem.parentZoneId && !zoneIds.has(zItem.parentZoneId)) {
      throw Error(`域 ${zItem.id} 引用了不存在的父域 ${zItem.parentZoneId}`);
    }
  }
  // 检测父域环
  const zoneMap = new Map(ir.zones.map((zItem) => [zItem.id, zItem]));
  for (const zItem of ir.zones) {
    const seen = new Set<string>([zItem.id]);
    let cur = zItem.parentZoneId;
    while (cur) {
      if (seen.has(cur)) throw Error(`域父链存在循环: ${zItem.id}`);
      seen.add(cur);
      cur = zoneMap.get(cur)?.parentZoneId;
    }
  }
  for (const n of ir.nodes) {
    if (n.zoneId && !zoneIds.has(n.zoneId)) {
      throw Error(`节点 ${n.id} 引用了不存在的域 ${n.zoneId}`);
    }
  }
  for (const f of ir.flows) {
    if (!nodeIds.has(f.from) && !zoneIds.has(f.from)) {
      throw Error(`连线 ${f.id} 起点不存在: ${f.from}`);
    }
    if (!nodeIds.has(f.to) && !zoneIds.has(f.to)) {
      throw Error(`连线 ${f.id} 终点不存在: ${f.to}`);
    }
  }

  // 2. 字数预算前置校验
  const budgetWarnings: string[] = [];
  const budgetErrors: string[] = [];
  let totalEff = 0;

  for (const n of ir.nodes) {
    const combined = n.sublabel ? `${n.label} ${n.sublabel}` : n.label;
    const eff = effCharsOf(combined);
    totalEff += eff;
    if (/[。；]/.test(combined)) {
      budgetErrors.push(`节点 ${n.id} 含句号/分号长句，违反反文字墙红线`);
    } else if (eff > rule.nodeFail) {
      budgetErrors.push(
        `节点 ${n.id} 等效字数 ${eff} 超过 ${profile} 上限 ${rule.nodeFail}`,
      );
    } else if (eff > rule.nodeWarn) {
      budgetWarnings.push(
        `节点 ${n.id} 等效字数 ${eff} 超过建议值 ${rule.nodeWarn}`,
      );
    }
  }
  if (totalEff > rule.totalFail) {
    budgetErrors.push(
      `整图节点总等效字数 ${Math.round(totalEff)} 超过 ${profile} 上限 ${rule.totalFail}`,
    );
  } else if (totalEff > rule.totalWarn) {
    budgetWarnings.push(
      `整图节点总等效字数 ${Math.round(totalEff)} 超过建议值 ${rule.totalWarn}`,
    );
  }

  return { ir, profile, track, theme, budgetWarnings, budgetErrors };
}
