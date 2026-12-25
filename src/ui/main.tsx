import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  FolderOpen,
  FolderPlus,
  Layers,
  LayoutGrid,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Workflow,
  X,
  List,
  ArrowDownAZ,
  Upload,
  Download,
  PanelLeft,
  PanelRight,
  Boxes,
  Network,
  GitCompare,
  Route,
  ChartGantt,
  Shapes,
  Clock,
  ImageOff,
  GitBranch,
  HardDrive,
  Images,
} from "lucide-react";
import {
  embedded,
  firstInspectorSync,
  firstObject,
  hasHostInspector,
  isInspectorPanel,
  objectKey,
  reportOpen,
  type InspectorActionPayload,
  type InspectorSyncPayload,
  type OpenObject,
  reportPage,
  ready,
  invoke,
  sendInspectorAction,
  sendInspectorSync,
  switchRoot,
  labels,
  profileLabels,
  profileToDiagramType,
  type Palette,
  type Row,
  type TemplateDescriptor,
} from "./bridge";
import { Editor } from "./Editor";
import { Drawer } from "./Drawer";
import { ExportDialog, type ExportTarget } from "./ExportDialog";
import {
  Preview,
  previewFile,
  Swatch,
  PalettePicker,
  paletteTitle,
  gateMeta,
  resolveGate,
  example,
  type Group,
} from "./Figure";
import "./style.css";

type Draft = React.ComponentProps<typeof Editor>["draft"];
const conditions: Record<string, (r: Row) => boolean> = {
  缺少缩略图: (r) => !previewFile(r),
  导出过期: (r) => !!r.stale.length,
  人工精修: (r) => r.editedBy === "human",
  含变体: (r) => r.variantCount > 0,
};

const icons = [Network, Workflow, GitCompare, Route, ChartGantt, Shapes];
function TreeSection({
  label,
  children,
  action,
}: {
  label: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  const [open, toggle] = useState(true);
  return (
    <section>
      <div className="rail">
        <button aria-expanded={open} onClick={() => toggle(!open)}>
          {open ? <ChevronDown /> : <ChevronRight />}
          {label}
        </button>
        {action}
      </div>
      {open && children}
    </section>
  );
}
function App() {
  // 数据与视图状态分开保留，退出全屏编辑后恢复原筛选及滚动位置。
  const [loadFailed, setLoadFailed] = useState(false);
  const [root, setRoot] = useState(""),
    [version, setVersion] = useState(0);
  const [rows, setRows] = useState<Row[]>([]),
    [groups, setGroups] = useState<Group[]>([]),
    [palettes, setPalettes] = useState<Palette[]>([]),
    [active, setActive] = useState("");
  const [group, setGroup] = useState(""),
    [type, setType] = useState(""),
    [palette, setPalette] = useState(""),
    [state, setState] = useState(""),
    [query, setQuery] = useState("");
  const [key, setKey] = useState(""),
    [operation, setOperation] = useState<"refresh" | "action">(),
    [message, setMessage] = useState(""),
    [draft, setDraft] = useState<Draft>();
  const busy = !!operation;
  const [modal, setModal] = useState(""),
    [templates, setTemplates] = useState<TemplateDescriptor[]>([]),
    [newProfile, setNewProfile] = useState("architecture"),
    [newTemplate, setNewTemplate] = useState(""),
    [newTone, setNewTone] = useState(""),
    [showFilters, setShowFilters] = useState(() => window.innerWidth >= 920),
    [list, setList] = useState(false),
    [sort, setSort] = useState("title");
  const file = useRef<HTMLInputElement>(null);
  const [exportTarget, setExportTarget] = useState<ExportTarget>();
  const [editorVersion, setEditorVersion] = useState(0);
  const [dockedInspector, setDockedInspector] = useState(false);
  const [inspectorDirty, setInspectorDirty] = useState(false);
  const detailLocked = useRef(false);
  const focusInspectorNext = useRef(false);
  const running = useRef(false);
  const refreshPending = useRef(false);
  const gallery = useRef<HTMLElement>(null);
  const pendingDetail = useRef<number>(undefined);
  const cancelDetail = () => window.clearTimeout(pendingDetail.current);
  useEffect(() => cancelDetail, []);
  const lastScroll = useRef(0);
  useEffect(() => {
    if (!draft && gallery.current)
      gallery.current.scrollTop = lastScroll.current;
  }, [draft]);
  useEffect(() => {
    if (modal !== "新建图示" || templates.length) return;
    let live = true;
    invoke<{ templates: TemplateDescriptor[] }>("template.list")
      .then((res) => {
        if (live && Array.isArray(res.templates)) setTemplates(res.templates);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [modal, templates.length]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 5000);
    return () => clearTimeout(t);
  }, [message]);
  async function refresh() {
    refreshPending.current = false;
    const [workspace, snapshot] = await Promise.all([
      ready,
      invoke<{
        items: Row[];
        groups: Group[];
        palettes: Palette[];
        active: string;
      }>("diagram.gallery"),
    ]);
    if (refreshPending.current) return;
    setDockedInspector(hasHostInspector());
    setLoadFailed(false);
    setRoot(workspace);
    setRows(snapshot.items);
    setGroups(snapshot.groups);
    setPalettes(snapshot.palettes);
    setActive(snapshot.active);
    setVersion((v) => v + 1);
  }
  async function run(fn: () => Promise<unknown>, msg?: string) {
    if (running.current) return;
    running.current = true;
    setOperation(fn === refresh ? "refresh" : "action");
    setMessage("");
    let completed = false;
    try {
      await fn();
      completed = true;
      if (msg) {
        await refresh();
        setMessage(msg);
      }
    } catch (e) {
      if (!version) setLoadFailed(true);
      if (msg && !completed) await refresh().catch(() => {});
      setMessage(String(e));
    } finally {
      running.current = false;
      setOperation(undefined);
    }
  }
  const [request, setRequest] = useState<OpenObject>();
  const [verifiedVariant, setVerifiedVariant] = useState<OpenObject>();
  useEffect(() => {
    setRequest(firstObject());
    void run(refresh);
  }, []);
  useEffect(() => {
    const open = (e: Event) => {
      cancelDetail();
      setRequest((e as CustomEvent<OpenObject>).detail);
    };
    window.addEventListener("gallery-open", open);
    return () => window.removeEventListener("gallery-open", open);
  }, []);
  useEffect(() => {
    if (draft || modal || exportTarget) return;
    const update = () => {
      if (detailLocked.current) return;
      // React 提交 busy 之前也可能收到连续通知。已有读取期间的变更合并到下一次刷新。
      if (running.current) refreshPending.current = true;
      else void run(refresh);
    };
    if (!busy && refreshPending.current) update();
    window.addEventListener("gallery-refresh", update);
    return () => window.removeEventListener("gallery-refresh", update);
  }, [draft, modal, exportTarget, busy, version]);
  const available = rows.filter(
    (r) =>
      (!group || r.groups.includes(group)) &&
      (!type || r.diagramType === type) &&
      (!palette || r.palette === palette) &&
      (!state || conditions[state](r)) &&
      [r.key, r.title, r.chapter, r.note]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  available.sort((a, b) =>
    sort === "recent"
      ? b.updatedAt.localeCompare(a.updatedAt)
      : (sort === "type"
          ? labels[a.diagramType].localeCompare(labels[b.diagramType], "zh-CN")
          : 0) || a.title.localeCompare(b.title, "zh-CN", { numeric: true }),
  );
  const current = available.find((r) => r.key === key);
  useEffect(() => {
    // 同一张图在编辑器和检视栏之间切换时保持聊天，不短暂跳回空画廊。
    if (!request && !draft && !current && version) reportPage(null);
  }, [request, current, draft, version]);
  // 宿主挂靠检视器模式：主画廊负责发布 page-context 并实时向右侧栏检视器同步选中图键。
  useEffect(() => {
    if (!dockedInspector || draft || !version) return;
    if (current) {
      reportPage(
        current,
        inspectorDirty ? "信息尚未保存，仅引用已保存版本" : undefined,
        inspectorDirty,
      );
    }
    const focus = focusInspectorNext.current;
    focusInspectorNext.current = false;
    sendInspectorSync({
      key: current?.key ?? "",
      version,
      ...(focus ? { focus: true } : {}),
    });
  }, [dockedInspector, draft, current, version, inspectorDirty]);
  // 接收宿主右侧栏检视器发回的编辑、导出、刷新、关闭与未保存状态。
  useEffect(() => {
    if (!dockedInspector) return;
    const onAction = (e: Event) => {
      const action = (e as CustomEvent<InspectorActionPayload>).detail;
      if (!action || typeof action !== "object") return;
      if (action.type === "edit" && action.key) {
        edit(action.key);
      } else if (action.type === "export" && action.key) {
        const target = rows.find((r) => r.key === action.key);
        if (target) setExportTarget({ row: target, variant: action.variant });
      } else if (action.type === "select" && action.key) {
        setKey(action.key);
      } else if (action.type === "close") {
        setKey("");
      } else if (action.type === "refresh") {
        if (running.current) refreshPending.current = true;
        else void run(refresh);
      } else if (action.type === "dirty") {
        const nextDirty = Boolean(action.dirty);
        detailLocked.current = nextDirty;
        setInspectorDirty(nextDirty);
      }
    };
    window.addEventListener("inspector-action", onAction);
    return () => window.removeEventListener("inspector-action", onAction);
  }, [dockedInspector, rows]);
  // Wait for the drawer to commit and report its context before acknowledging.
  useEffect(() => {
    if (!request) return;
    const fail = (message: string) => {
      reportOpen(request, undefined, message);
      setRequest(undefined);
    };
    if (draft || modal || exportTarget || detailLocked.current)
      return fail("请先完成当前编辑或关闭对话框，再打开图示");
    if (running.current || refreshPending.current) return;
    if (loadFailed) return fail("画廊加载失败");
    if (!version || busy) return;
    const id = objectKey(request);
    const matches = rows.filter(r => r.key === id);
    if (!id || matches.length !== 1 || !matches[0].actualSha256)
      return fail("找不到唯一的已保存图示，请检查图键和路径");
    const variant = request.path?.replaceAll("\\", "/").match(/\/variants\/([^/]+)\.drawio$/)?.[1];
    if (variant && request !== verifiedVariant) {
      let live = true;
      void invoke<{ variants: string[] }>("variant.list", { key: id })
        .then(({ variants }) => {
          if (!live) return;
          if (variants.includes(variant)) setVerifiedVariant(request);
          else fail("图示变体不存在");
        })
        .catch(() => { if (live) fail("无法读取图示变体"); });
      return () => { live = false; };
    }
    if (current?.key !== id) {
      clear();
      setKey(id);
      return;
    }
    reportOpen(request, current.key);
    setRequest(undefined);
  }, [request, verifiedVariant, current, draft, modal, exportTarget, rows, version, busy, loadFailed]);
  const get = (id: string) => palettes.find((p) => p.id === id) ?? palettes[0];
  function clear() {
    setGroup("");
    setType("");
    setState("");
    setPalette("");
    setQuery("");
  }
  function edit(k: string) {
    cancelDetail();
    lastScroll.current = gallery.current?.scrollTop ?? 0;
    void run(async () =>
      setDraft(await invoke<Row>("diagram.show", { key: k })),
    );
  }
  // 首次展开详情会改变列数。等双击结束再重排，避免第二击落在另一张图上。
  function selectCard(event: React.MouseEvent<HTMLElement>, id: string) {
    if ((event.target as Element).closest(".actions")) return;
    if (dockedInspector) {
      // 挂靠到宿主右侧栏后画廊列数不变，单击直接同步并聚焦图示详情标签（已分栏则原地刷新）。
      focusInspectorNext.current = true;
      if (key === id) {
        sendInspectorSync({ key: id, version, focus: true });
      } else {
        setKey(id);
      }
      return;
    }
    if (!event.detail || current) setKey(id);
    else pendingDetail.current = window.setTimeout(() => setKey(id), 300);
  }
  if (draft)
    return (
      <Editor
        key={editorVersion}
        draft={draft}
        palettes={palettes}
        change={(next) => {
          setDraft(next);
          setEditorVersion((v) => v + 1);
        }}
        palette={get(draft.palette)}
        close={(saved) => {
          if (saved) {
            const created = !rows.some((r) => r.key === draft.key);
            if (created) clear();
            if (created || current) setKey(draft.key);
            if (!created)
              setRows((rows) =>
                rows.map((r) =>
                  r.key === draft.key ? { ...r, actualSha256: saved } : r,
                ),
              );
          }
          setDraft(undefined);
          void run(refresh);
        }}
      />
    );

  // 使用新标识创建独立副本，不把用户本地路径或覆盖选项交给桥接层。
  function add(source?: File) {
    void run(
      async () => {
        if (
          source &&
          (!/\.drawio$/i.test(source.name) || source.size > 8 * 1024 * 1024)
        )
          throw Error("请选择 8 MiB 以内的 .drawio 文件");
        const targetPalette = get(active);
        const xml = source
          ? new TextDecoder("utf-8", { fatal: true }).decode(
              await source.arrayBuffer(),
            )
          : example(targetPalette);
        const key = "fig-" + crypto.randomUUID().slice(0, 12);
        await invoke(source ? "diagram.new" : "diagram.create", {
          key,
          title: source?.name.replace(/\.drawio$/i, "") || "跨尺度特征协同架构",
          diagramType: source ? "other" : "architecture",
          palette: active,
          ...(source
            ? {}
            : {
                profile: "architecture",
                track: targetPalette?.track || "paper-arch",
                tone: "素白三域真嵌套架构，宽特征总线串联张量阵列与稀疏门控焦点。",
              }),
          xml,
        });
        clear();
        setKey(key);
      },
      source ? "已导入源图副本" : "已创建示例架构图",
    );
  }
  const filters = [
    group,
    labels[type],
    palette ? paletteTitle(get(palette), palette) : "",
    state,
    query,
  ].filter(Boolean);
  const pending = rows.filter((r) => r.missing.length || r.stale.length).length;
  return (
    <div className="app" onClickCapture={() => {
      cancelDetail();
      if (request) {
        reportOpen(request, undefined, "已取消图示定位");
        setRequest(undefined);
      }
    }}>
      {!embedded && (
        <div className="topbar" inert={!!modal}>
          <strong>
            <Workflow />
            绘图台
          </strong>
          <ChevronRight />
          <button
            className="workspace"
            title={root}
            onClick={() => setModal("切换工作区")}
          >
            <FolderOpen />
            <span>{root.split(/[\\/]/).pop() || "工作区"}</span>
            <ChevronDown />
          </button>
          <div className="space" />
          <small>
            <HardDrive />
            本地工作区
          </small>
        </div>
      )}
      <header className="toolbar" inert={!!modal}>
        <button
          className="icon"
          title="筛选栏"
          aria-label="筛选栏"
          aria-expanded={showFilters}
          onClick={() => {
            if (current && innerWidth <= 940) {
              setKey("");
              setShowFilters(true);
            } else setShowFilters(!showFilters);
          }}
        >
          <PanelLeft />
        </button>
        <label className="search">
          <Search />
          <input
            type="search"
            aria-label="搜索图示"
            placeholder="搜索标题、章节或备注"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="seg">
          {[LayoutGrid, List].map((Icon, i) => (
            <button
              className="icon"
              key={i}
              title={i ? "列表" : "画廊"}
              aria-label={i ? "列表视图" : "画廊视图"}
              aria-pressed={list === !!i}
              onClick={() => setList(!!i)}
            >
              <Icon />
            </button>
          ))}
        </div>
        <span className="picker sort">
          <ArrowDownAZ />
          <span>
            {{ title: "标题", type: "图类型", recent: "最近更新" }[sort]}
          </span>
          <ChevronDown />
          <select
            aria-label="排序"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="title">标题</option>
            <option value="recent">最近更新</option>
            <option value="type">图类型</option>
          </select>
        </span>
        <div className="space" />
        {active && (
          <PalettePicker
            label="新图默认色板"
            value={active}
            palettes={palettes}
            disabled={busy}
            change={(id) =>
              run(
                () => invoke("palette.set", { palette: id }),
                "已更新新图默认色板",
              )
            }
          />
        )}
        <button
          className="icon"
          aria-label="刷新"
          title="刷新画廊"
          disabled={busy}
          onClick={() => run(refresh)}
        >
          <RefreshCw className={busy ? "spin" : ""} />
        </button>
        <span className="divider" />
        <input
          type="file"
          hidden
          ref={file}
          accept=".drawio"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) add(f);
          }}
        />
        <button
          className="icon"
          title="导入 .drawio"
          aria-label="导入图示"
          disabled={!active || busy}
          onClick={() => file.current?.click()}
        >
          <Upload />
        </button>
        <button
          title="按格式补齐工作区内缺失或过期的导出件"
          disabled={busy || !pending}
          onClick={() => setExportTarget({ batch: rows })}
        >
          <Download />
          批量导出{pending > 0 && <span>{pending}</span>}
        </button>
        <button
          className="primary"
          disabled={!active || busy}
          onClick={() => {
            setNewProfile("architecture");
            setNewTemplate("");
            setNewTone("");
            setModal("新建图示");
          }}
        >
          <Plus />
          新建图示
        </button>
        <button
          className="icon"
          aria-label="图示详情"
          title={dockedInspector ? "在右侧栏查看图示详情" : "图示详情"}
          aria-expanded={!!current}
          disabled={!available.length}
          onClick={() => {
            if (dockedInspector) {
              const targetKey = current?.key || available[0]?.key || "";
              if (!targetKey) return;
              focusInspectorNext.current = true;
              if (key === targetKey) {
                sendInspectorSync({ key: targetKey, version, focus: true });
              } else {
                setKey(targetKey);
              }
              return;
            }
            setKey(current ? "" : available[0].key);
          }}
        >
          <PanelRight />
        </button>
      </header>
      <div inert={!!modal} className={"body " + (current && !dockedInspector ? "detail" : "")}>
        {showFilters && (
          <nav
            aria-label="筛选图示"
            onClick={(e) => {
              if (
                innerWidth <= 620 &&
                (e.target as HTMLElement).closest(
                  "nav>button,nav section>button",
                )
              )
                setShowFilters(false);
            }}
          >
            <button className={!filters.length ? "sel" : ""} onClick={clear}>
              <Images />
              全部图示<span>{rows.length}</span>
            </button>
            <TreeSection
              label="分组"
              action={
                <button
                  className="icon"
                  title="新建分组"
                  aria-label="新建分组"
                  onClick={() => setModal("新建分组")}
                >
                  <FolderPlus />
                </button>
              }
            >
              {groups.map((g) => (
                <button
                  key={g.name}
                  className={group === g.name ? "sel" : ""}
                  onClick={() => setGroup(group === g.name ? "" : g.name)}
                >
                  {g.diagramType ? <Layers /> : <FolderOpen />}
                  {g.name}
                  <span>{g.keys.length}</span>
                </button>
              ))}
              {!groups.length && (
                <button onClick={() => setModal("新建分组")}>
                  <Plus />
                  新建分组
                </button>
              )}
            </TreeSection>
            <TreeSection label="图类型">
              {Object.entries(labels).map(([id, v], i) => {
                const Icon = icons[i] ?? Shapes;
                return (
                  <button
                    key={id}
                    className={type === id ? "sel" : ""}
                    onClick={() => setType(type === id ? "" : id)}
                  >
                    <Icon />
                    {v}
                    <span>
                      {rows.filter((r) => r.diagramType === id).length}
                    </span>
                  </button>
                );
              })}
            </TreeSection>
            <TreeSection label="色板">
              {palettes.map((p) => (
                <button
                  key={p.id}
                  className={palette === p.id ? "sel" : ""}
                  onClick={() => setPalette(palette === p.id ? "" : p.id)}
                >
                  <Swatch palette={p} />
                  {paletteTitle(p)}
                  <span>{rows.filter((r) => r.palette === p.id).length}</span>
                </button>
              ))}
            </TreeSection>
            <TreeSection label="状态">
              {Object.keys(conditions).map((name, i) => {
                const Icon = [ImageOff, Clock, Pencil, GitBranch][i];
                return (
                  <button
                    key={name}
                    className={state === name ? "sel" : ""}
                    onClick={() => setState(state === name ? "" : name)}
                  >
                    <Icon />
                    {name}
                    <span>{rows.filter(conditions[name]).length}</span>
                  </button>
                );
              })}
            </TreeSection>
          </nav>
        )}
        <main ref={gallery}>
          {rows.length > 0 && (
            <div className="rail gallery-title">
              <h1>
                {list ? "图示列表" : "图示画廊"}{" "}
                <small>{available.length}</small>
              </h1>
              {!!filters.length && (
                <button onClick={clear}>
                  {filters.join(" / ")} <X />
                </button>
              )}
            </div>
          )}
          {!version && (busy || !loadFailed) ? (
            <div role="status" className="empty">
              <LoaderCircle className="spin" />
              正在读取工作区…
            </div>
          ) : !version ? (
            <div className="empty">
              工作区读取失败<button onClick={() => run(refresh)}>重试</button>
            </div>
          ) : (
            !available.length && (
              <div className="empty">
                {rows.length ? (
                  <>
                    <Search />
                    <h2>没有匹配的图示</h2>
                    <button onClick={clear}>清除筛选</button>
                  </>
                ) : (
                  <>
                    <div className="art">
                      <Boxes />
                      <span>
                        <Network />
                        <Layers />
                      </span>
                      <Workflow />
                    </div>
                    <h2>从第一张图开始</h2>
                    <p>在本地 draw.io 中编辑源图，随时导出 SVG、PDF 和 PNG。</p>
                    <div className="actions">
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() => add()}
                      >
                        <Plus />
                        创建示例架构图
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => file.current?.click()}
                      >
                        <Upload />
                        导入 .drawio
                      </button>
                    </div>
                    <small>支持 UTF-8 未压缩 XML，最大 8 MiB</small>
                  </>
                )}
              </div>
            )
          )}
          <div className={list ? "grid list" : "grid"}>
            {available.map((r) => (
              <article
                key={r.key}
                className={r.key === key ? "selected" : ""}
                title={list ? undefined : r.title}
                onClick={(e) => selectCard(e, r.key)}
                onDoubleClick={(e) => {
                  if (!(e.target as Element).closest(".actions")) edit(r.key);
                }}
              >
                <button
                  className="visual"
                  aria-label={"查看 " + r.title}
                  aria-description="单击查看详情，双击编辑"
                >
                  <Preview row={r} />
                </button>
                <section>
                  <button className="heading">
                    <span>{r.title}</span>
                  </button>
                  <div className="info">
                    <span className="badge">{labels[r.diagramType]}</span>
                    <Swatch palette={get(r.palette)} />
                    <div className="space" />
                    {r.protected ? (
                      <small>
                        <Pencil />
                        {r.editedBy === "human" ? "人工精修" : "外部修改"}
                      </small>
                    ) : (
                      (() => {
                        const g = gateMeta[resolveGate(r)];
                        return (
                          <span className={`gate-badge compact ${g.tone}`}>
                            {r.check.error ? "XML错误" : g.label}
                          </span>
                        );
                      })()
                    )}
                    {!!r.variantCount && (
                      <small title="变体数量">
                        <GitBranch />
                        {r.variantCount}
                      </small>
                    )}
                  </div>
                </section>
                <div className="actions">
                  <button
                    title="编辑"
                    disabled={busy}
                    onClick={() => edit(r.key)}
                  >
                    <Pencil />
                    编辑
                  </button>
                  <button
                    title="导出"
                    disabled={busy}
                    onClick={() => setExportTarget({ row: r })}
                  >
                    <Download />
                    导出
                  </button>
                </div>
              </article>
            ))}
          </div>
        </main>
        {current && !dockedInspector && (
          <Drawer
            key={[
              current.key,
              current.title,
              current.tone || "",
              current.profile || "",
              current.track || "",
              current.chapter,
              current.note,
              current.diagramType,
              current.palette,
            ].join("\n")}
            row={current}
            locked={detailLocked}
            version={version}
            close={() => setKey("")}
            run={run}
            edit={() => edit(current.key)}
            onExport={(variant) => setExportTarget({ row: current, variant })}
            busy={busy}
            groups={groups}
            palettes={palettes}
          />
        )}
      </div>
      {exportTarget && (
        <ExportDialog
          target={exportTarget}
          close={() => setExportTarget(undefined)}
          refresh={refresh}
        />
      )}
      {modal && (
        <div className="shade">
          <form
            className={modal === "新建图示" ? "create-modal" : ""}
            aria-label={modal}
            onKeyDown={(e) => {
              if (e.key === "Escape") setModal("");
            }}
            role="dialog"
            aria-modal="true"
            onSubmit={(e) => {
              e.preventDefault();
              const values = Object.fromEntries(
                new FormData(e.currentTarget),
              ) as Record<string, string>;
              if (modal === "切换工作区")
                void run(() => switchRoot(values.root));
              else if (modal === "新建分组")
                void run(
                  () => invoke("group.create", { group: values.group }),
                  "已创建分组",
                );
              else {
                if (
                  rows.some(
                    (r) => r.key.toLowerCase() === values.key.toLowerCase(),
                  )
                ) {
                  setMessage("标识已存在");
                  return;
                }
                const chosenProfile = values.profile || "architecture";
                const chosenPalette = values.palette || active;
                const chosenTone = (values.tone || "").trim();
                const chosenTemplate = values.template || "";
                const chosenDiagramType =
                  values.diagramType ||
                  profileToDiagramType[chosenProfile] ||
                  "architecture";
                const themeTrack = get(chosenPalette)?.track || "paper-arch";
                if (chosenTemplate) {
                  setModal("");
                  void run(async () => {
                    const rendered = await invoke<{
                      xml: string;
                      title: string;
                      diagramType: string;
                      theme: string;
                      profile: string;
                      track: string;
                      tone: string;
                    }>("template.init", {
                      template: chosenTemplate,
                      theme: chosenPalette,
                      profile: chosenProfile,
                      title: values.title,
                      ...(chosenTone ? { tone: chosenTone } : {}),
                    });
                    setDraft({
                      key: values.key,
                      title: values.title || rendered.title,
                      diagramType: rendered.diagramType || chosenDiagramType,
                      palette: rendered.theme || chosenPalette,
                      profile: rendered.profile || chosenProfile,
                      track: rendered.track || themeTrack,
                      tone: chosenTone || rendered.tone,
                      xml: rendered.xml,
                    });
                  });
                  return;
                }
                setDraft({
                  key: values.key,
                  title: values.title,
                  diagramType: chosenDiagramType,
                  palette: chosenPalette,
                  profile: chosenProfile,
                  track: themeTrack,
                  ...(chosenTone ? { tone: chosenTone } : {}),
                });
              }
              setModal("");
            }}
          >
            <div className="rail">
              <h2>{modal}</h2>
              <button
                aria-label="取消"
                type="button"
                onClick={() => setModal("")}
              >
                <X />
              </button>
            </div>
            {modal === "切换工作区" ? (
              <label>
                已有文件夹的绝对路径
                <input name="root" autoFocus required defaultValue={root} />
              </label>
            ) : modal === "新建分组" ? (
              <label>
                分组名
                <input name="group" required autoFocus />
              </label>
            ) : (
              <>
                <label>
                  标题
                  <input
                    name="title"
                    autoFocus
                    required
                    placeholder="例如 800G 智能网卡微架构"
                  />
                </label>
                <label>
                  图示标识
                  <input
                    name="key"
                    required
                    defaultValue={"fig-" + Date.now().toString(36)}
                    pattern={String.raw`[\p{L}\p{N}_\-][\p{L}\p{N}_.\-]{0,119}`}
                  />
                </label>
                <div className="form-row">
                  <label>
                    图类 Profile（8 类）
                    <select
                      name="profile"
                      value={newProfile}
                      onChange={(e) => setNewProfile(e.target.value)}
                    >
                      {Object.entries(profileLabels).map(([id, v]) => (
                        <option key={id} value={id}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Theme v2 主题
                    <select name="palette" defaultValue={active}>
                      {palettes.map((p) => (
                        <option key={p.id} value={p.id}>
                          {paletteTitle(p)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  科研骨架模板（10 套 + 空白）
                  <select
                    name="template"
                    value={newTemplate}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setNewTemplate(nextId);
                      const tpl = templates.find((t) => t.id === nextId);
                      if (tpl) {
                        setNewProfile(tpl.profile);
                        if (!newTone.trim()) setNewTone(tpl.defaultTone);
                      }
                    }}
                  >
                    <option value="">空白画布（从零绘制）</option>
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} [{t.profile}]
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  一句话绘图基调（Tone · 一图一精灵）
                  <textarea
                    name="tone"
                    rows={2}
                    value={newTone}
                    onChange={(e) => setNewTone(e.target.value)}
                    placeholder="20–50 字：配色基调 + 结构隐喻 + 主视觉动线 + 唯一焦点"
                  />
                </label>
                <input
                  type="hidden"
                  name="diagramType"
                  value={profileToDiagramType[newProfile] || "architecture"}
                />
              </>
            )}
            <button className="primary" type="submit">
              {modal === "新建图示" ? "开始绘制" : "确定"}
              <ArrowRight />
            </button>
          </form>
        </div>
      )}
      {(operation === "action" || message) && (
        <div className="toast" role="status">
          {busy ? (
            <>
              <LoaderCircle className="spin" />
              正在处理…
            </>
          ) : (
            <>
              {message}
              <button aria-label="关闭提示" onClick={() => setMessage("")}>
                <X />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
function InspectorApp() {
  const [version, setVersion] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [palettes, setPalettes] = useState<Palette[]>([]);
  const [selectedKey, setSelectedKey] = useState(() => firstInspectorSync()?.key ?? "");
  const [operation, setOperation] = useState<"refresh" | "action">();
  const [message, setMessage] = useState("");
  const busy = !!operation;
  const detailLocked = useRef(false);
  const running = useRef(false);
  const refreshPending = useRef(false);
  const lastMainVersion = useRef<number | undefined>(firstInspectorSync()?.version);

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 4000);
    return () => clearTimeout(t);
  }, [message]);

  async function refresh() {
    refreshPending.current = false;
    const [, snapshot] = await Promise.all([
      ready,
      invoke<{
        items: Row[];
        groups: Group[];
        palettes: Palette[];
        active: string;
      }>("diagram.gallery"),
    ]);
    if (refreshPending.current) return;
    setRows(snapshot.items);
    setGroups(snapshot.groups);
    setPalettes(snapshot.palettes);
    setVersion((v) => v + 1);
  }

  async function run(fn: () => Promise<unknown>, msg?: string) {
    if (running.current) return;
    running.current = true;
    setOperation(fn === refresh ? "refresh" : "action");
    setMessage("");
    let completed = false;
    try {
      await fn();
      completed = true;
      if (msg) {
        await refresh();
        sendInspectorAction({ type: "refresh", key: selectedKey });
        setMessage(msg);
      }
    } catch (e) {
      if (msg && !completed) await refresh().catch(() => {});
      setMessage(String(e));
    } finally {
      running.current = false;
      setOperation(undefined);
    }
  }

  useEffect(() => {
    void run(refresh);
  }, []);

  useEffect(() => {
    const onRefresh = () => {
      if (detailLocked.current) return;
      if (running.current) refreshPending.current = true;
      else void run(refresh);
    };
    const onSync = (e: Event) => {
      const payload = (e as CustomEvent<InspectorSyncPayload>).detail;
      if (!payload || typeof payload !== "object") return;
      if (typeof payload.key === "string") setSelectedKey(payload.key);
      const versionChanged =
        payload.version !== undefined && payload.version !== lastMainVersion.current;
      if (payload.version !== undefined) lastMainVersion.current = payload.version;
      if (versionChanged && !detailLocked.current) {
        if (running.current) refreshPending.current = true;
        else void run(refresh);
      }
    };
    window.addEventListener("gallery-refresh", onRefresh);
    window.addEventListener("inspector-sync", onSync);
    return () => {
      window.removeEventListener("gallery-refresh", onRefresh);
      window.removeEventListener("inspector-sync", onSync);
    };
  }, []);

  const current = rows.find((r) => r.key === selectedKey);

  return (
    <div className="app inspector-shell">
      {!version && busy ? (
        <div role="status" className="inspector-empty">
          <LoaderCircle className="spin" />
          <span>正在读取图示详情…</span>
        </div>
      ) : current ? (
        <Drawer
          key={[
            current.key,
            current.title,
            current.tone || "",
            current.profile || "",
            current.track || "",
            current.chapter,
            current.note,
            current.diagramType,
            current.palette,
          ].join("\n")}
          row={current}
          locked={detailLocked}
          version={version}
          docked
          onDirtyChange={(dirty) =>
            sendInspectorAction({ type: "dirty", key: current.key, dirty })
          }
          close={() => {
            setSelectedKey("");
            sendInspectorAction({ type: "close" });
          }}
          run={run}
          edit={() => sendInspectorAction({ type: "edit", key: current.key })}
          onExport={(variant) =>
            sendInspectorAction({ type: "export", key: current.key, variant })
          }
          busy={busy}
          groups={groups}
          palettes={palettes}
        />
      ) : (
        <div className="inspector-empty">
          <Images />
          <strong>未选中图示</strong>
          <p>单击左侧画廊中的任意图示，即可在此查看基调、门禁诊断、变体与档案。</p>
          {rows.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectedKey(rows[0].key);
                sendInspectorAction({ type: "select", key: rows[0].key });
              }}
            >
              查看第一张图示
            </button>
          )}
        </div>
      )}
      {(operation === "action" || message) && (
        <div className="toast" role="status">
          {busy ? (
            <>
              <LoaderCircle className="spin" />
              正在处理…
            </>
          ) : (
            <>
              {message}
              <button aria-label="关闭提示" onClick={() => setMessage("")}>
                <X />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  isInspectorPanel ? <InspectorApp /> : <App />,
);
