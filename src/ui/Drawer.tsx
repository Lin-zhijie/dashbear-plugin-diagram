import React, { useState, useEffect } from "react";
import { diagramPath } from "../core/diagram-link";
import {
  Pencil,
  FolderOpen,
  FileText,
  Check,
  Copy,
  Download,
  Activity,
  GitBranch,
  Sparkles,
  ChevronDown,
  ChevronRight,
  Eye,
  ShieldCheck,
  AlertTriangle,
  ShieldAlert,
  Archive,
  ArchiveRestore,
  ExternalLink,
  History,
  Link2,
} from "lucide-react";
import {
  embedded,
  invoke,
  labels,
  profileLabels,
  profileShortLabels,
  trackLabels,
  openFile,
  openFolder,
  openPluginLink,
  reportPage,
  variantLocation,
  type ArtifactWorkspace,
  type BacklinkItem,
  type CheckGate,
  type CheckIssue,
  type CheckResult,
  type Palette,
  type Row,
  type VisualReviewResponse,
} from "./bridge";
import {
  Preview,
  PalettePicker,
  gateMeta,
  type Group,
  type RunAction,
} from "./Figure";
import { CompareDialog } from "./CompareDialog";

function GateBadge({ gate }: { gate: CheckGate }) {
  const info = gateMeta[gate];
  const Icon =
    gate === "pass"
      ? ShieldCheck
      : gate === "warn"
        ? AlertTriangle
        : ShieldAlert;
  return (
    <span className={`gate-badge ${info.tone}`}>
      <Icon />
      {info.label}
    </span>
  );
}

function CheckV2Card({
  check,
  review,
}: {
  check: CheckResult;
  review: VisualReviewResponse | null;
}) {
  const [expanded, setExpanded] = useState(false);

  if (check.error || check.valid === false) {
    return (
      <div className="check-card">
        <div className="rail">
          <GateBadge gate="fail" />
          <small>XML 校验失败</small>
        </div>
        <p style={{ marginTop: 8 }}>{check.error || "源图 XML 格式无效"}</p>
      </div>
    );
  }

  const gate: CheckGate = check.gate ?? "pass";
  const page = check.pages?.[0];
  const summary = check.summary;
  const wsRatio =
    summary?.whitespaceRatio ?? page?.whitespaceRatio ?? null;
  const textDensity =
    summary?.textDensityPer100kPx ?? page?.textDensityPer100kPx ?? null;
  const maxNodeChars =
    summary?.maxNodeEffChars ?? page?.maxNodeEffChars ?? null;
  const trueOverlaps =
    summary?.trueOverlapCount ?? page?.overlapCount ?? 0;
  const semanticFills =
    summary?.semanticFillCount ?? page?.semanticFillCount ?? page?.fillCount ?? 0;
  const primaryFlow = page?.primaryFlowCount ?? 0;
  const minPt =
    summary?.effectiveMinFontPt ?? page?.effectiveMinFontPt ?? null;
  const issues: CheckIssue[] = check.issues ?? [];
  const topIssues = issues.slice(0, 5);

  return (
    <div className="check-card">
      <div className="rail" style={{ marginBottom: 10 }}>
        <GateBadge gate={gate} />
        <small>
          {check.profile ? profileShortLabels[check.profile] ?? check.profile : "架构"}
          {minPt != null ? ` · 缩印 ${minPt}pt` : ""}
        </small>
      </div>
      <div className="facts check-facts">
        <span title="理想留白区间 35%–60%">
          留白比 <b>{wsRatio == null ? "—" : Math.round(wsRatio * 100) + "%"}</b>
        </span>
        <span title="每 10 万像素平方等效汉字数">
          字密度 <b>{textDensity == null ? "—" : textDensity}</b>
        </span>
        <span title="单框最大等效汉字数">
          单框最重 <b>{maxNodeChars == null ? "—" : Math.round(maxNodeChars) + "字"}</b>
        </span>
        <span title="真实节点碰撞数（已排除真嵌套与背景）">
          真实重叠 <b>{trueOverlaps}</b>
        </span>
        <span title="有彩实义填充色数量">
          实色填充 <b>{semanticFills}</b>
        </span>
        <span title="粗箭头、总线或加粗主干流数量">
          主视觉动线 <b>{primaryFlow}</b>
        </span>
      </div>
      {topIssues.length > 0 && (
        <div className="issue-wrap">
          <button
            type="button"
            className="issue-toggle"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? <ChevronDown /> : <ChevronRight />}
            诊断项（展示前 {topIssues.length} / {issues.length} 条）
          </button>
          {expanded && (
            <ul className="issue-list">
              {topIssues.map((it, idx) => (
                <li key={`${it.code}-${idx}`} className={`issue-item ${it.severity}`}>
                  <div className="issue-head">
                    <span className={`sev-dot ${it.severity}`}>
                      {it.severity === "error"
                        ? "拦截"
                        : it.severity === "warn"
                          ? "建议"
                          : "提示"}
                    </span>
                    <b>{it.message}</b>
                  </div>
                  <p>{it.suggestion}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {review?.exists && review.latest && (
        <div className="review-summary">
          <div className="rail">
            <span className="review-title">
              <Eye />
              四维目视评审 R{review.latest.round}
            </span>
            <span
              className={`gate-badge ${review.readyToDeliver ? "pass" : "warn"}`}
            >
              均 {review.latest.averageScore}/5
            </span>
          </div>
          <div className="facts" style={{ marginTop: 6 }}>
            <span>
              忠实 <b>{review.latest.scores.faithfulness}</b>
            </span>
            <span>
              简洁 <b>{review.latest.scores.conciseness}</b>
            </span>
            <span>
              可读 <b>{review.latest.scores.readability}</b>
            </span>
            <span>
              美学 <b>{review.latest.scores.aesthetics}</b>
            </span>
            <span>
              3秒扫读 <b>{review.latest.threeSecondScan ? "✓" : "✗"}</b>
            </span>
            <span>
              灰度/剥离{" "}
              <b>
                {review.latest.grayscaleCheck && review.latest.textStripTest
                  ? "✓"
                  : "✗"}
              </b>
            </span>
          </div>
          {review.stopAdvisory && (
            <p className="review-advisory">{review.stopAdvisory}</p>
          )}
        </div>
      )}
    </div>
  );
}

function formatVariantLabel(name: string): string {
  const m = /^backup-(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})-(\d{2})/i.exec(name);
  if (m) return `自动备份 ${m[2]}-${m[3]} ${m[4]}:${m[5]}`;
  return name;
}

export function Drawer({
  row: r,
  locked,
  version,
  visible = true,
  edit,
  onExport,
  run,
  busy,
  groups,
  palettes,
  allRows = [],
  backlinks = [],
  onSelectKey,
  docked = false,
  onDirtyChange,
  opening,
  onLocated,
}: {
  row: Row;
  locked: React.RefObject<boolean>;
  version: number;
  visible?: boolean;
  edit: () => void;
  onExport: (variant?: string) => void;
  run: RunAction;
  busy: boolean;
  groups: Group[];
  palettes: Palette[];
  allRows?: Row[];
  backlinks?: BacklinkItem[];
  onSelectKey?: (key: string) => void;
  docked?: boolean;
  onDirtyChange?: (dirty: boolean, variant?: string, comparing?: boolean) => void;
  opening?: { variant: string; variants?: string[] };
  onLocated?: () => void;
}) {
  const { key } = r;
  const [compare, setCompare] = useState(false);
  const selectedInput = React.useRef<HTMLInputElement>(null);
  const listVersion = React.useRef(0);
  const [variants, setVariants] = useState<string[]>([]),
    [variant, setVariant] = useState(""),
    [failure, setFailure] = useState("");
  const [workspace, setWorkspace] = useState<ArtifactWorkspace | null>(null);
  const [review, setReview] = useState<VisualReviewResponse | null>(null);
  const [title, setTitle] = useState(r.title),
    [tone, setTone] = useState(r.tone || ""),
    [profile, setProfile] = useState(r.profile || r.check.profile || "architecture"),
    [track, setTrack] = useState(r.track || r.check.track || "paper-arch"),
    [chapter, setChapter] = useState(r.chapter || ""),
    [supersedes, setSupersedes] = useState(r.supersedes || ""),
    [note, setNote] = useState(r.note),
    [diagramType, setType] = useState(r.diagramType),
    [palette, setPalette] = useState(r.palette);
  const initialProfile = r.profile || r.check.profile || "architecture";
  const initialTrack = r.track || r.check.track || "paper-arch";
  const dirty =
    title !== r.title ||
    tone !== (r.tone || "") ||
    profile !== initialProfile ||
    track !== initialTrack ||
    chapter !== (r.chapter || "") ||
    supersedes !== (r.supersedes || "") ||
    note !== r.note ||
    diagramType !== r.diagramType ||
    palette !== r.palette;
  const latex =
    "\\includegraphics[width=\\linewidth]{diagrams/items/" +
    key +
    "/exports/figure.pdf}";
  useEffect(() => {
    if (docked) {
      onDirtyChange?.(dirty, variant, compare);
      return () => onDirtyChange?.(false);
    }
    if (!visible) return;
    reportPage(r, dirty ? "信息尚未保存，仅引用已保存版本" : undefined, dirty, undefined,
      variant ? variantLocation(variant, compare) : "图示详情", variant);
  }, [r, dirty, compare, variant, docked, visible, onDirtyChange]);
  useEffect(() => {
    if (!opening || !visible || dirty || compare) return;
    // 定位时重新核对过变体目录，较早发出的列表请求不能撤销这次选择。
    if (opening.variants) listVersion.current++;
    if (variant !== opening.variant || (variant && !selectedInput.current?.checked)) {
      if (opening.variants) {
        setVariants(opening.variants);
        setFailure("");
      }
      setVariant(opening.variant);
      return;
    }
    // 先提交勾选、上报位置，再确认本次请求。
    selectedInput.current?.scrollIntoView({ block: "nearest" });
    onLocated?.();
  }, [opening, visible, dirty, compare, variant, variants, onLocated]);
  useEffect(() => {
    locked.current = dirty || compare;
    return () => {
      locked.current = false;
    };
  }, [dirty, compare, locked]);
  useEffect(() => {
    const seq = ++listVersion.current;
    invoke<{ variants: string[] }>("variant.list", { key })
      .then((d) => {
        if (seq === listVersion.current) {
          setVariants(d.variants);
          setFailure("");
          setVariant((prev) => (d.variants.includes(prev) ? prev : ""));
        }
      })
      .catch((e) => {
        if (seq === listVersion.current) setFailure(String(e));
      });
    return () => {
      listVersion.current++;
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
    invoke<VisualReviewResponse>("review.show", { key })
      .then((d) => {
        if (active) setReview(d);
      })
      .catch(() => {
        if (active) setReview(null);
      });
    return () => {
      active = false;
    };
  }, [key, version]);
  const manual = groups.filter((g) => !g.diagramType);
  const rowByKey = new Map(allRows.map((it) => [it.key, it]));
  const lineageKeys = r.lineage && r.lineage.length > 0 ? r.lineage : [r.key];
  const candidateParents = allRows.filter(
    (it) => it.key !== r.key && !(it.lineage?.includes(r.key) && (it.versionIndex ?? 0) > (r.versionIndex ?? 0)),
  );
  return (
    <aside className={`drawer${docked ? " is-docked" : ""}`} aria-label="图示详情">
      <div className="rail drawer-head">
        <strong title={r.title}>{r.title}</strong>
        <div className="space" />
        <button disabled={busy} onClick={edit}>
          <Pencil />
          编辑
        </button>
        <button
          className="icon"
          disabled={busy}
          title={r.archived ? "取消归档，恢复到主画廊" : "归档此图（移出主画廊，不删文件）"}
          aria-label={r.archived ? "取消归档" : "归档此图"}
          onClick={() =>
            run(
              () => invoke(r.archived ? "diagram.unarchive" : "diagram.archive", { key }),
              r.archived ? "已恢复到主画廊" : "已归档移出主画廊",
            )
          }
        >
          {r.archived ? <ArchiveRestore /> : <Archive />}
        </button>
        {embedded && r.actualSha256 && (
          <button
            className="icon"
            title="复制图示链接"
            aria-label="复制图示链接"
            onClick={() =>
              run(async () => {
                const path = encodeURIComponent(
                  diagramPath(key, variant),
                );
                await navigator.clipboard.writeText(
                  `dashbear://plugin/diagram/diagram/${encodeURIComponent(key)}?path=${path}`,
                );
              })
            }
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
      </div>
      <div className="drawer-scroll">
        <fieldset disabled={busy}>
          <Preview row={r} />
          {backlinks.length > 0 && (() => {
            const activeRefs = backlinks.filter((bl) => bl.sourceIsLatest !== false && !bl.sourceArchived);
            const historicalRefs = backlinks.filter((bl) => bl.sourceIsLatest === false || !!bl.sourceArchived);
            return (
              <section className={`backlink-card${activeRefs.length === 0 ? " is-historical-only" : ""}`}>
                <h3>
                  <Link2 />
                  {activeRefs.length > 0 ? "文稿引用（当前在用）" : "文稿引用（仅历史旧稿）"}
                  <div className="space" />
                  <small>
                    {activeRefs.length > 0
                      ? `${activeRefs.length} 篇在用${historicalRefs.length ? ` · ${historicalRefs.length} 历史` : ""}`
                      : `${historicalRefs.length} 篇旧稿`}
                  </small>
                </h3>
                <div className="backlink-list">
                  {[...activeRefs, ...historicalRefs].map((bl) => {
                    const isOld = bl.sourceIsLatest === false || !!bl.sourceArchived;
                    return (
                      <div key={`${bl.sourcePluginId}:${bl.sourceKey}`} className={`backlink-item${isOld ? " is-old" : ""}`}>
                        <div className="backlink-info">
                          <strong title={bl.sourceTitle}>{bl.sourceTitle}</strong>
                          <small>
                            {bl.sourcePluginName || bl.sourcePluginId}
                            {bl.sourceVersionTotal && bl.sourceVersionTotal > 1
                              ? ` · v${bl.sourceVersionIndex ?? 1}`
                              : ""}
                            {bl.sourceArchived ? " · 已归档" : bl.sourceIsLatest === false ? " · 历史旧版" : ""}
                          </small>
                        </div>
                        {embedded && (
                          <button
                            type="button"
                            className="mini-link-btn"
                            title={`打开 ${bl.sourceTitle}`}
                            onClick={() =>
                              run(() =>
                                openPluginLink(bl.sourceUri, {
                                  label: r.title,
                                  uri: `dashbear://plugin/diagram/diagram/${encodeURIComponent(r.key)}`,
                                }),
                              )
                            }
                          >
                            <ExternalLink />
                            跳转
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })()}
          {lineageKeys.length > 1 && (
            <section className="lineage-card">
              <h3>
                <History />
                版本演进链
                <div className="space" />
                <small>
                  第 {r.versionIndex ?? 1} / {lineageKeys.length} 代
                </small>
              </h3>
              <ol className="lineage-timeline">
                {lineageKeys.map((lk, idx) => {
                  const item = rowByKey.get(lk);
                  const isCurrent = lk === r.key;
                  const isNewest = idx === lineageKeys.length - 1;
                  return (
                    <li
                      key={lk}
                      className={`lineage-node${isCurrent ? " is-current" : ""}${item?.archived ? " is-archived" : ""}`}
                    >
                      <button
                        type="button"
                        disabled={isCurrent || !onSelectKey}
                        onClick={() => onSelectKey?.(lk)}
                      >
                        <span className="lineage-ver">v{idx + 1}</span>
                        <span className="lineage-name" title={item?.title || lk}>
                          {item?.title || lk}
                        </span>
                        {isCurrent && <span className="badge lineage-tag">当前</span>}
                        {!isCurrent && isNewest && <span className="badge">最新</span>}
                        {item?.archived && <span className="badge">已归档</span>}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}
          <section className="tone-card">
            <div className="rail" style={{ marginBottom: 6 }}>
              <span className="tone-label">
                <Sparkles />
                绘图基调（Tone）
              </span>
              <div className="tag-row">
                <span className="badge" title="图类 Profile">
                  {profileShortLabels[profile] ?? profile}
                </span>
                <span className="badge track-pill" title="发表赛道 Track">
                  {trackLabels[track] ?? track}
                </span>
              </div>
            </div>
            <textarea
              className="tone-input"
              aria-label="一句话绘图基调"
              rows={2}
              placeholder="一句 20–50 字专属基调：配色基调 + 结构隐喻 + 动线 + 唯一焦点"
              value={tone}
              onChange={(e) => setTone(e.target.value)}
            />
          </section>
          <section className="metadata">
            <label>
              标题
              <input value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label>
              图类 Profile
              <select
                aria-label="图类 Profile"
                value={profile}
                onChange={(e) => setProfile(e.target.value)}
              >
                {Object.entries(profileLabels).map(([id, v]) => (
                  <option key={id} value={id}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              发表赛道
              <select
                aria-label="发表赛道"
                value={track}
                onChange={(e) => setTrack(e.target.value)}
              >
                {Object.entries(trackLabels).map(([id, v]) => (
                  <option key={id} value={id}>
                    {v}
                  </option>
                ))}
              </select>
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
              升级自
              <select
                aria-label="前置版本（supersedes）"
                value={supersedes}
                onChange={(e) => setSupersedes(e.target.value)}
              >
                <option value="">无（独立主线）</option>
                {candidateParents.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.title} ({p.key})
                  </option>
                ))}
              </select>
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
                      tone: tone.trim(),
                      profile,
                      track,
                      chapter,
                      supersedes,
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
              <Activity />
              Check v2 门禁诊断
            </h3>
            <CheckV2Card check={r.check} review={review} />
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
                {variants.map((v) => {
                  const src =
                    r.variantSources?.[v] ??
                    r.variantSources?.[v.toLowerCase()];
                  return (
                    <label key={v} className="group variant-item">
                      <input
                        type="radio"
                        name="variant"
                        ref={variant === v ? selectedInput : undefined}
                        checked={variant === v}
                        onChange={() => setVariant(v)}
                      />
                      <span className="variant-meta">
                        <span title={v}>{formatVariantLabel(v)}</span>
                        {src?.rationale && <small>{src.rationale}</small>}
                      </span>
                    </label>
                  );
                })}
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
