import React, { useState, useEffect } from "react";
import {
  Pencil,
  PanelRightClose,
  FolderOpen,
  FileText,
  Check,
  Copy,
  Download,
  Activity,
  GitBranch,
} from "lucide-react";
import {
  embedded,
  invoke,
  labels,
  openFile,
  openFolder,
  reportPage,
  type ArtifactWorkspace,
  type Palette,
  type Row,
  type Page,
} from "./bridge";
import { Preview, PalettePicker, type Group, type RunAction } from "./Figure";
import { CompareDialog } from "./CompareDialog";

// 密度为每页几何估计。参考线只标示位置，原值与其余计数保留，不做综合打分。
function Metrics({ page: p }: { page: Page }) {
  const ratio = p.density == null ? null : Math.round(p.density * 100);
  return (
    <>
      <div className="rail">
        <span>
          密度 <b>{ratio == null ? "—" : ratio + "%"}</b>
        </span>
        <small>参考 75%</small>
      </div>
      <div className="meter">
        <i style={{ width: Math.min(100, ratio ?? 0) + "%" }} />
      </div>
      <div className="facts">
        {[
          ["重叠", p.overlapCount],
          ["悬空连线", p.dangling.length],
          ["色板外", p.offPalette.length],
          ["长文本", p.longText.length],
          ["低对比", p.lowContrast.length],
        ].map(([k, v]) => (
          <span key={k}>
            {k} <b>{v}</b>
          </span>
        ))}
      </div>
    </>
  );
}

export function Drawer({
  row: r,
  locked,
  version,
  close,
  edit,
  onExport,
  run,
  busy,
  groups,
  palettes,
}: {
  row: Row;
  locked: React.RefObject<boolean>;
  version: number;
  close: () => void;
  edit: () => void;
  onExport: (variant?: string) => void;
  run: RunAction;
  busy: boolean;
  groups: Group[];
  palettes: Palette[];
}) {
  const { key } = r;
  const [compare, setCompare] = useState(false);
  const [variants, setVariants] = useState<string[]>([]),
    [variant, setVariant] = useState(""),
    [failure, setFailure] = useState("");
  const [workspace, setWorkspace] = useState<ArtifactWorkspace | null>(null);
  const [title, setTitle] = useState(r.title),
    [chapter, setChapter] = useState(r.chapter || ""),
    [note, setNote] = useState(r.note),
    [diagramType, setType] = useState(r.diagramType),
    [palette, setPalette] = useState(r.palette);
  const dirty =
    title !== r.title ||
    chapter !== r.chapter ||
    note !== r.note ||
    diagramType !== r.diagramType ||
    palette !== r.palette;
  const latex =
    "\\includegraphics[width=\\linewidth]{diagrams/items/" +
    key +
    "/exports/figure.pdf}";
  useEffect(() => {
    reportPage(r, dirty ? "信息尚未保存，仅引用已保存版本" : undefined, dirty);
  }, [r, dirty]);
  useEffect(() => {
    locked.current = dirty || compare;
    return () => {
      locked.current = false;
    };
  }, [dirty, compare, locked]);
  useEffect(() => {
    let active = true;
    invoke<{ variants: string[] }>("variant.list", { key })
      .then((d) => {
        if (active) {
          setVariants(d.variants);
          setFailure("");
          setVariant((prev) => (d.variants.includes(prev) ? prev : ""));
        }
      })
      .catch((e) => {
        if (active) setFailure(String(e));
      });
    return () => {
      active = false;
    };
  }, [key, version]);
  useEffect(() => {
    let active = true;
    invoke<ArtifactWorkspace>("object.workspace", { kind: "diagram", key })
      .then((d) => {
        if (active) setWorkspace(d);
      })
      .catch(() => {
        if (active) setWorkspace(null);
      });
    return () => {
      active = false;
    };
  }, [key, version]);
  const manual = groups.filter((g) => !g.diagramType);
  return (
    <aside className="drawer" aria-label="图示详情">
      <div className="rail drawer-head">
        <strong>图示详情</strong>
        <div className="space" />
        <button disabled={busy} onClick={edit}>
          <Pencil />
          编辑
        </button>
        {embedded && r.actualSha256 && (
          <button
            className="icon"
            title="复制图示链接"
            aria-label="复制图示链接"
            onClick={() => run(async () => {
              const path = encodeURIComponent(`diagrams/items/${key}/diagram.drawio`);
              await navigator.clipboard.writeText(`dashbear://plugin/diagram/diagram/${encodeURIComponent(key)}?path=${path}`);
            })}
          >
            <Copy />
          </button>
        )}
        <button
          className="icon"
          disabled={busy}
          title="打开目录"
          aria-label="打开目录"
          onClick={() => run(() => openFolder(key))}
        >
          <FolderOpen />
        </button>
        <button
          className="icon"
          aria-label="关闭详情"
          title="关闭详情"
          onClick={close}
        >
          <PanelRightClose />
        </button>
      </div>
      <div className="drawer-scroll">
        <fieldset disabled={busy}>
          <Preview row={r} />
          <section className="metadata">
            <label>
              标题
              <input value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label>
              论文章节
              <input
                placeholder="添加章节"
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
              />
            </label>
            <label>
              图类型
              <select
                value={diagramType}
                onChange={(e) => setType(e.target.value)}
              >
                {Object.entries(labels).map(([id, v]) => (
                  <option key={id} value={id}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <div>
              色板
              <PalettePicker
                label="图示色板"
                value={palette}
                palettes={palettes}
                change={setPalette}
              />
            </div>
            <label>
              备注
              <textarea
                rows={1}
                placeholder="添加图注或修改意见"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            {dirty && (
              <button
                className="primary"
                disabled={!title.trim()}
                onClick={() =>
                  run(async () => {
                    await invoke("diagram.annotate", {
                      key,
                      title: title.trim(),
                      chapter,
                      note,
                      diagramType,
                      palette,
                    });
                    setTitle(title.trim());
                  }, "信息已保存")
                }
              >
                <Check />
                保存信息
              </button>
            )}
          </section>
          <section>
            <h3>
              <FileText />
              档案与素材
              <div className="space" />
              {workspace && (
                <small>{workspace.readmeExists ? "已建档" : "待建档"}</small>
              )}
            </h3>
            {!workspace ? (
              <p>正在读取工作区档案…</p>
            ) : (
              <>
                <div className="facts">
                  <span>
                    README.md <b>{workspace.readmeExists ? "已存在" : "未建"}</b>
                  </span>
                  {workspace.subdirs
                    .filter((d) => d.name === "sources" || d.name === "reviews")
                    .map((d) => (
                      <span key={d.name} title={d.purpose}>
                        {d.name}/ <b>{d.exists ? "已有" : "无"}</b>
                      </span>
                    ))}
                </div>
                {embedded && workspace.readmeExists && (
                  <div className="actions" style={{ marginTop: 8 }}>
                    <button
                      onClick={() => run(() => openFile(workspace.readmePath))}
                    >
                      <FileText />
                      打开 README.md
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
          <section>
            <h3>
              <Activity />
              XML 体检
            </h3>
            {r.check.error ? (
              <p>{r.check.error}</p>
            ) : (
              r.check.pages?.map((p, i) => (
                <div key={i} className="page">
                  {r.check.pages!.length > 1 && <b>第 {i + 1} 页</b>}
                  <Metrics page={p} />
                </div>
              ))
            )}
          </section>
          <section>
            <h3>
              <Download />
              导出主图
              <div className="space" />
              {!!(r.missing.length + r.stale.length) && (
                <small>
                  {r.missing.length} 缺失 · {r.stale.length} 过期
                </small>
              )}
            </h3>
            <div className="exports">
              <button onClick={() => onExport()}>
                <Download />
                导出
              </button>
              <button
                title={latex}
                onClick={() =>
                  run(
                    () => navigator.clipboard.writeText(latex),
                    "已复制 LaTeX",
                  )
                }
              >
                <Copy />
                复制 LaTeX
              </button>
            </div>
          </section>
          <section>
            <h3>
              <GitBranch />
              变体与备份 <small>{variants.length}</small>
            </h3>
            {failure ? (
              <p>{failure}</p>
            ) : !variants.length ? (
              <p>另存的候选图和历史备份将显示在这里。</p>
            ) : (
              <>
                {variants.map((v) => (
                  <label key={v} className="group">
                    <input
                      type="radio"
                      name="variant"
                      checked={variant === v}
                      onChange={() => setVariant(v)}
                    />
                    {v}
                  </label>
                ))}
                {variant && (
                  <div className="actions">
                    <button onClick={() => onExport(variant)}>
                      导出此变体
                    </button>
                    <button onClick={() => setCompare(true)}>对照变体</button>
                  </div>
                )}
              </>
            )}
          </section>
          <section>
            <h3>
              <FolderOpen />
              分组
            </h3>
            {manual.map((g) => (
              <label className="group" key={g.name}>
                <input
                  type="checkbox"
                  checked={r.groups.includes(g.name)}
                  onChange={(e) =>
                    run(
                      () =>
                        invoke(
                          e.target.checked ? "group.add" : "group.remove",
                          { group: g.name, key },
                        ),
                      "已更新分组",
                    )
                  }
                />
                {g.name}
              </label>
            ))}
            {!manual.length && <p>在左侧新建分组，再关联到此图。</p>}
          </section>
        </fieldset>
      </div>
      {compare && variant && (
        <CompareDialog
          id={key}
          name={variant}
          revision={r.actualSha256}
          blocked={dirty || busy}
          close={() => setCompare(false)}
          adopted={() => {
            setCompare(false);
            setVariant("");
            void run(async () => {}, "已备份旧版并采用变体");
          }}
        />
      )}
    </aside>
  );
}
