/**
 * 图示版本演进链（Lineage）、图类自动对齐与存量多代图聚类检测。
 * 纯函数模块，无副作用，方便服务端、前端与单元测试复用。
 */

export type DiagramKind =
  | "architecture"
  | "pipeline"
  | "comparison"
  | "mechanism"
  | "hardware-timeline"
  | "other";

export function profileToDiagramType(profile?: string): DiagramKind {
  switch (profile) {
    case "flowchart":
    case "flow":
      return "pipeline";
    case "architecture":
    case "roadmap":
    case "exhibition-board":
    case "structure":
      return "architecture";
    case "microarch":
    case "timeline":
      return "hardware-timeline";
    case "comparison":
    case "survey-mosaic":
      return "comparison";
    case "mechanism":
    case "model":
      return "mechanism";
    default:
      return "other";
  }
}

export interface LineageInputItem {
  key: string;
  title: string;
  updatedAt: string;
  supersedes?: string;
  archived?: boolean;
}

export interface LineageInfo {
  supersededBy: string[];
  lineage: string[];
  versionIndex: number;
  versionTotal: number;
  isLatest: boolean;
}

export interface SuggestedLineageCluster {
  slot: string;
  label: string;
  keys: string[];
  titles: string[];
}

/** 校验把 key 的 supersedes 设为 target 不会形成自引用或环路。 */
export function assertNoLineageCycle(
  key: string,
  target: string | undefined,
  supersedesMap: Map<string, string | undefined>,
): void {
  if (!target) return;
  if (target === key) {
    throw Error("图示不能将自己设为前置版本：" + key);
  }
  const visited = new Set<string>([key]);
  let cursor: string | undefined = target;
  while (cursor) {
    if (visited.has(cursor)) {
      throw Error("版本演进链不能形成循环引用：" + key + " → " + target);
    }
    visited.add(cursor);
    cursor = supersedesMap.get(cursor);
  }
}

/**
 * 基于每张图的 `supersedes` 指针计算完整版本演进元数据：
 * - `supersededBy`: 直接指向当前图的后继新版列表（按更新时间降序）
 * - `lineage`: 所在演化线的完整有序序列 `[最旧, ..., 最新]`
 * - `versionIndex` / `versionTotal`: 当前图在该演化线中的 1-based 代次与总代次
 * - `isLatest`: 是否有后继版本（无后继即最新代）
 */
export function computeLineageGraph(
  items: readonly LineageInputItem[],
): Map<string, LineageInfo> {
  const byKey = new Map(items.map((it) => [it.key, it]));
  const children = new Map<string, string[]>();
  for (const it of items) {
    if (it.supersedes && it.supersedes !== it.key && byKey.has(it.supersedes)) {
      const list = children.get(it.supersedes) ?? [];
      list.push(it.key);
      children.set(it.supersedes, list);
    }
  }
  for (const [, list] of children) {
    list.sort((a, b) =>
      (byKey.get(b)?.updatedAt ?? "").localeCompare(byKey.get(a)?.updatedAt ?? ""),
    );
  }

  const result = new Map<string, LineageInfo>();

  for (const it of items) {
    // 1. 向前追溯到最早祖先（防环）
    const ancestors: string[] = [];
    const seenBack = new Set<string>([it.key]);
    let cur = it.supersedes;
    while (cur && byKey.has(cur) && !seenBack.has(cur)) {
      seenBack.add(cur);
      ancestors.unshift(cur);
      cur = byKey.get(cur)?.supersedes;
    }

    // 2. 向后沿主分支（最新更新时间优先）走到最新叶子（防环）
    const descendants: string[] = [];
    const seenFwd = new Set<string>([...ancestors, it.key]);
    let fwd = it.key;
    while (true) {
      const nexts = (children.get(fwd) ?? []).filter((k) => !seenFwd.has(k));
      if (!nexts.length) break;
      const pick = nexts[0]!;
      seenFwd.add(pick);
      descendants.push(pick);
      fwd = pick;
    }

    const lineage = [...ancestors, it.key, ...descendants];
    const directChildren = children.get(it.key) ?? [];
    result.set(it.key, {
      supersededBy: directChildren,
      lineage,
      versionIndex: ancestors.length + 1,
      versionTotal: lineage.length,
      isLatest: directChildren.length === 0,
    });
  }

  return result;
}

function extractVersionRank(key: string): number {
  const m = /^(?:v|r|round)[-_]?(\d+)(?:[-_]|$)/i.exec(key);
  return m ? Number(m[1]) : 1;
}

function extractFigureSlot(item: LineageInputItem): { slot: string; label: string } | null {
  // 优先从标题提取中文/英文图号（例如「图 2-3」「图2.3」「Fig. 2-3」）
  const titleMatch = /^(?:图|fig(?:ure)?\.?)\s*(\d+(?:[-.]\d+)?)/i.exec(item.title.trim());
  if (titleMatch) {
    const norm = titleMatch[1]!.replaceAll(".", "-");
    return { slot: "fig-" + norm, label: "图 " + norm };
  }
  // 兜底从 key 提取（去除前导 v2-/v3-/v4-/r2- 版本前缀）
  const stripped = item.key.replace(/^(?:v|r|round)[-_]?\d+[-_]+/i, "");
  const keyMatch = /^fig[-_]?(\d+(?:[-_]\d+)?)/i.exec(stripped);
  if (keyMatch) {
    const norm = keyMatch[1]!.replaceAll("_", "-");
    return { slot: "fig-" + norm, label: "图 " + norm };
  }
  return null;
}

/**
 * 为尚未建立 `supersedes` 链的存量活跃图示自动检测疑似多代重复集群，
 * 供 UI 展示「一键整理版本链」预览建议（零自动静默改写，必须由用户确认）。
 */
export function detectSuggestedLineages(
  items: readonly LineageInputItem[],
): SuggestedLineageCluster[] {
  const active = items.filter((it) => !it.archived);
  const buckets = new Map<string, { label: string; members: LineageInputItem[] }>();

  for (const it of active) {
    const extracted = extractFigureSlot(it);
    if (!extracted) continue;
    const bucket = buckets.get(extracted.slot) ?? { label: extracted.label, members: [] };
    bucket.members.push(it);
    buckets.set(extracted.slot, bucket);
  }

  const clusters: SuggestedLineageCluster[] = [];
  for (const [slot, { label, members }] of buckets) {
    if (members.length < 2) continue;
    const sorted = [...members].sort((a, b) => {
      const rankDiff = extractVersionRank(a.key) - extractVersionRank(b.key);
      if (rankDiff !== 0) return rankDiff;
      return a.updatedAt.localeCompare(b.updatedAt);
    });
    // 如果所有相邻元素已经通过 supersedes 串起来，无需重复提示
    let alreadyLinked = true;
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i]!.supersedes !== sorted[i - 1]!.key) {
        alreadyLinked = false;
        break;
      }
    }
    if (alreadyLinked) continue;
    clusters.push({
      slot,
      label,
      keys: sorted.map((m) => m.key),
      titles: sorted.map((m) => m.title),
    });
  }

  clusters.sort((a, b) => a.slot.localeCompare(b.slot, "zh-CN", { numeric: true }));
  return clusters;
}

const CN_DIGIT: Record<string, number> = {
  零: 0,
  〇: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

function parseChineseInt(token: string): number | null {
  if (!token) return null;
  if (/^\d+$/.test(token)) return Number(token);
  let total = 0;
  let current = 0;
  let matched = false;
  for (const ch of token) {
    if (Object.hasOwn(CN_DIGIT, ch)) {
      current = CN_DIGIT[ch]!;
      matched = true;
    } else if (ch === "十") {
      total += (current || 1) * 10;
      current = 0;
      matched = true;
    } else if (ch === "百") {
      total += (current || 1) * 100;
      current = 0;
      matched = true;
    } else {
      return null;
    }
  }
  return matched ? total + current : null;
}

/**
 * 将中文序数与阿拉伯数字统一转为定宽可比键，确保：
 * 「第一部分」<「第二部分」<「第三部分」，「一、」<「二、」<「十、」，「课题1」<「课题2」<「课题10」。
 */
export function chapterSortKey(chapter: string): string {
  const trimmed = (chapter || "").trim();
  if (!trimmed) return "\uffff";
  return trimmed
    .replace(/第([零〇一二两三四五六七八九十百\d]+)/g, (_, num: string) => {
      const n = parseChineseInt(num);
      return n === null ? `第${num}` : `第${String(n).padStart(4, "0")}`;
    })
    .replace(/(^|[\s·、，,])([零〇一二两三四五六七八九十百]+)([、.\s])/g, (_, pre: string, num: string, post: string) => {
      const n = parseChineseInt(num);
      return n === null ? `${pre}${num}${post}` : `${pre}${String(n).padStart(4, "0")}${post}`;
    })
    .replace(/([课题章节部分篇节表图])([零〇一二两三四五六七八九十百\d]+)/g, (_, head: string, num: string) => {
      const n = parseChineseInt(num);
      return n === null ? `${head}${num}` : `${head}${String(n).padStart(4, "0")}`;
    });
}

export function compareChaptersZh(a: string, b: string): number {
  const ka = chapterSortKey(a);
  const kb = chapterSortKey(b);
  return ka.localeCompare(kb, "zh-CN", { numeric: true });
}
