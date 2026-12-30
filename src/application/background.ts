import { atomic, hash, read, within } from "../core/storage.js";

type Row = {
  key: string;
  title: string;
  diagramType: string;
  engine: string;
  protected: boolean;
  contentSha256: string;
  actualSha256: string;
  renderedFormats?: Record<string, string>;
  missing: string[];
  stale: string[];
};

const messages = {
  "diagram-settings-invalid": "图示分组或色板设置无法解析，保留原始配置，不自动重置。",
  "diagram-index-missing": "图示索引缺失，可从已登记图示重建目录，不修改源图和导出件。",
  "diagram-index-stale": "自动生成的图示索引已过期，可备份原索引后重建，不修改图示。",
  "diagram-index-custom": "图示索引与磁盘内容不符，无法确认是否含人工编辑，保留原文。",
  "diagram-source-changed": "图示源文件与登记版本不一致，保留人工修改和原版本记录。",
  "diagram-exports-missing": "已登记的图示导出件缺失，保留发布记录，不自动重新导出。",
  "diagram-exports-stale": "已登记的图示导出件对应旧源图，保留现有文件，不自动覆盖。",
  "diagram-item-incomplete": "图示源文件或记录缺失、损坏或无法读取，保留现场，暂停索引重建。",
};
type Code = keyof typeof messages;
type Issue = { key: string; id: string; code: Code; mode: "auto" | "observe"; summary: string };

function indexBody(rows: Row[]) {
  return [
    "# 课题图示索引",
    "",
    "供论文作者定位可编辑源图。按 items 目录扫描生成，修改记录后用 dashbear-diagram sync 刷新。",
    "",
    "| 图示 | 类型 | 保护 |",
    "|---|---|---|",
    ...rows.map((row) => {
      const source = row.engine === "matplotlib" ? "sources/chart.py" : "diagram.drawio";
      const title = row.title.replace(/[\r\n\[\]|<>]/g, " ");
      return `| [${title}](items/${encodeURIComponent(row.key)}/${source}) | ${row.diagramType} | ${row.protected ? "已保护" : "AI"} |`;
    }),
    "",
    "本表可重建。源图与记录保存在各自目录，缩略图和导出件可以再生成。",
    "",
  ].join("\n");
}

export function diagramIndex(rows: Row[]) {
  const body = indexBody(rows);
  return body + `<!-- diagram-index:${hash(body)} -->\n`;
}

function generated(before: string) {
  const marker = /<!-- diagram-index:([a-f0-9]{64}) -->\n$/.exec(before);
  return !!marker && hash(before.slice(0, marker.index)) === marker[1];
}

// 复用当前完整列表。只有锁内重读的 repair 请求才能传入 ids。
export async function diagramIssues(
  root: string, rows: Row[], incomplete: string[] = [], invalidSettings: string[] = [], ids?: string[],
) {
  const issues: Issue[] = [];
  function report(code: Code, target: string, revision: unknown, mode: Issue["mode"] = "observe") {
    const key = hash(JSON.stringify([root, code, target]));
    const id = hash(JSON.stringify([key, revision]));
    issues.push({ key, id, code, mode, summary: messages[code] });
    return id;
  }
  if (invalidSettings.length) report("diagram-settings-invalid", "", invalidSettings);
  for (const key of incomplete) report("diagram-item-incomplete", key, null);
  for (const row of rows) {
    if (row.contentSha256 !== row.actualSha256)
      report("diagram-source-changed", row.key, [row.contentSha256, row.actualSha256]);
    // 未曾导出的格式不是异常。已发布的成果可能经过人工加工，不自动重绘。
    for (const field of ["missing", "stale"] as const) {
      const published = row[field].map((path) => path.split(".").at(-1)!)
        .filter((format) => row.renderedFormats?.[format])
        .map((format) => [format, row.renderedFormats![format]]);
      if (published.length)
        report(`diagram-exports-${field}`, row.key, [published, field === "stale" ? row.actualSha256 : null]);
    }
  }
  if (incomplete.length || !rows.length) return issues;
  const path = await within(root, "diagrams", "README.md");
  const before = await read(path);
  const expected = diagramIndex(rows);
  if (before === expected || before === indexBody(rows)) return issues;
  if (before !== null && !generated(before)) {
    report("diagram-index-custom", "", hash(before));
    return issues;
  }
  const code = before === null ? "diagram-index-missing" : "diagram-index-stale";
  const id = report(code, "", [before && hash(before), hash(expected)], "auto");
  if (!ids?.includes(id)) return issues;
  if (before !== null) {
    const backup = await within(root, "diagrams", "history", `index-${hash(before)}.md`);
    const existing = await read(backup);
    if (existing === null) await atomic(backup, before, null);
    else if (existing !== before) throw Error("图示索引备份不一致，保留原索引");
  }
  await atomic(await within(root, "diagrams", "README.md"), expected, before);
  return issues;
}
