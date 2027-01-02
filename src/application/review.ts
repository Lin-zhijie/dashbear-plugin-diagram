import { cliPrefix } from "../cli/prefix.js";
import { z } from "zod";
import { atomic, hash, json, locked, read, segment, within } from "../core/storage.js";

const score = z.number().min(1).max(5);

export const visualReviewEntrySchema = z.object({
  schemaVersion: z.literal(1).default(1),
  round: z.number().int().min(1).max(10),
  reviewedAt: z.string(),
  contentSha256: z.string().length(64),
  reviewer: z.enum(["agent-self", "vlm-critic", "human"]).default("agent-self"),
  scores: z.object({
    faithfulness: score,
    conciseness: score,
    readability: score,
    aesthetics: score,
  }),
  averageScore: z.number(),
  threeSecondScan: z.boolean(),
  textStripTest: z.boolean(),
  grayscaleCheck: z.boolean(),
  verdict: z.enum(["approve", "revise"]),
  notes: z.string().optional(),
  actionItems: z.array(z.string()).default([]),
});

export type VisualReviewEntry = z.infer<typeof visualReviewEntrySchema>;

export interface VisualReviewFile {
  schemaVersion: 1;
  key: string;
  latestRound: number;
  readyToDeliver: boolean;
  stopAdvisory: string;
  latest: VisualReviewEntry;
  rounds: VisualReviewEntry[];
}

export interface RecordReviewInput {
  key: string;
  faithfulness: number;
  conciseness: number;
  readability: number;
  aesthetics: number;
  threeSecondScan?: boolean;
  textStripTest?: boolean;
  grayscaleCheck?: boolean;
  round?: number;
  reviewer?: "agent-self" | "vlm-critic" | "human";
  verdict?: "approve" | "revise";
  notes?: string;
  actionItems?: string | string[];
}

function parseActionItems(raw?: string | string[]): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map((s) => String(s).trim()).filter(Boolean);
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) return parsed.map((s) => String(s).trim()).filter(Boolean);
  }
  return trimmed
    .split(/[;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function recordReview(
  root: string,
  input: RecordReviewInput,
): Promise<VisualReviewFile> {
  const key = segment(input.key);
  return locked(await within(root, "diagrams", ".diagram.lock"), async () => {
    const xmlPath = await within(root, "diagrams", "items", key, "diagram.drawio");
    const xml = await read(xmlPath);
    if (xml === null) throw Error("图示不存在 " + key);
    const contentSha256 = hash(xml);

    const reviewPath = await within(
      root,
      "diagrams",
      "items",
      key,
      "reviews",
      "visual-review.json",
    );
    const existingRaw = await read(reviewPath);
    const existing: VisualReviewFile | null = existingRaw
      ? (JSON.parse(existingRaw) as VisualReviewFile)
      : null;

    const round = input.round ?? (existing ? existing.rounds.length + 1 : 1);
    const f = score.parse(input.faithfulness);
    const c = score.parse(input.conciseness);
    const r = score.parse(input.readability);
    const a = score.parse(input.aesthetics);
    const avg = Math.round(((f + c + r + a) / 4) * 100) / 100;
    const threeSecondScan = input.threeSecondScan ?? true;
    const textStripTest = input.textStripTest ?? true;
    const grayscaleCheck = input.grayscaleCheck ?? true;
    const allHigh =
      f >= 4 && c >= 4 && r >= 4 && a >= 4 && threeSecondScan && textStripTest && grayscaleCheck;
    const verdict = input.verdict ?? (allHigh ? "approve" : "revise");
    const actionItems = parseActionItems(input.actionItems);

    const entry: VisualReviewEntry = visualReviewEntrySchema.parse({
      schemaVersion: 1,
      round,
      reviewedAt: new Date().toISOString(),
      contentSha256,
      reviewer: input.reviewer ?? "agent-self",
      scores: {
        faithfulness: f,
        conciseness: c,
        readability: r,
        aesthetics: a,
      },
      averageScore: avg,
      threeSecondScan,
      textStripTest,
      grayscaleCheck,
      verdict,
      notes: input.notes?.trim() || undefined,
      actionItems,
    });

    const rounds = [...(existing?.rounds ?? []), entry];
    const readyToDeliver = verdict === "approve" && allHigh;
    const stopAdvisory = readyToDeliver
      ? "四维均达标且目视双测/灰度核验通过，可收口交付。"
      : round >= 3
        ? `已达 PaperBanana 推荐止停轮次上限（T=${round}≥3），建议停止发散改图，从既有变体中择优晋级或交由人工微调。`
        : `第 ${round}/3 轮评审完成（均值 ${avg}/5），请按 actionItems 做局部 patch 后复审。`;

    const payload: VisualReviewFile = {
      schemaVersion: 1,
      key,
      latestRound: round,
      readyToDeliver,
      stopAdvisory,
      latest: entry,
      rounds,
    };

    await atomic(reviewPath, json(payload), existingRaw);

    // 若 README.md 存在，追加一条评审记录
    const readmePath = await within(root, "diagrams", "items", key, "README.md");
    const readme = await read(readmePath);
    if (readme !== null) {
      const line = `${entry.reviewedAt.slice(0, 10)} 目视评审 R${round}（${entry.reviewer}）：F=${f}/C=${c}/R=${r}/A=${a}（均 ${avg}），结论 ${verdict}${entry.notes ? ` · ${entry.notes.replace(/[\r\n]+/g, " ")}` : ""}`;
      const heading = "## 演进与改版记录";
      const trimmed = readme.replace(/\s+$/, "");
      const nextReadme = trimmed.includes(heading)
        ? `${trimmed}\n- ${line}\n`
        : `${trimmed}\n\n${heading}\n\n- ${line}\n`;
      await atomic(readmePath, nextReadme, readme);
    }

    return payload;
  });
}

export async function showReview(root: string, keyRaw: string) {
  const key = segment(keyRaw);
  const reviewPath = await within(
    root,
    "diagrams",
    "items",
    key,
    "reviews",
    "visual-review.json",
  );
  const raw = await read(reviewPath);
  if (raw === null) {
    return {
      key,
      exists: false,
      message: `尚无视觉评审记录，请渲染后执行 ${cliPrefix} review record`,
    };
  }
  return {
    exists: true,
    ...(JSON.parse(raw) as VisualReviewFile),
  };
}
