import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Archive,
  ArchiveRestore,
  ArrowDownAZ,
  ArrowRight,
  BookOpen,
  Boxes,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  FileText,
  FolderOpen,
  FolderPlus,
  GitBranch,
  HardDrive,
  History,
  Images,
  Layers,
  LayoutGrid,
  Link2,
  List,
  LoaderCircle,
  Network,
  PanelLeft,
  PanelRight,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Workflow,
  X,
} from "lucide-react";
import {
  compareChaptersZh,
  embedded,
  firstInspectorSync,
  firstObject,
  hasHostInspector,
  invoke,
  isInspectorPanel,
  labels,
  listBacklinks,
  objectKey,
  profileLabels,
  profileToDiagramType,
  ready,
  reportOpen,
  reportPage,
  sendInspectorAction,
  sendInspectorSync,
  switchRoot,
  type BacklinkItem,
  type CheckGate,
  type InspectorActionPayload,
  type InspectorSyncPayload,
  type OpenObject,
  type Palette,
  type Row,
  type SuggestedLineage,
  type TemplateDescriptor,
} from "./bridge";
import { Editor } from "./Editor";
import { Drawer } from "./Drawer";
import { ExportDialog, type ExportTarget } from "./ExportDialog";
import { PatternLibraryModal } from "./PatternLibraryModal";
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
type ViewScope = "active" | "in-use" | "unreferenced" | "recent" | "archived";
type GroupByMode = "none" | "chapter" | "collection";

const conditions: Record<string, (r: Row) => boolean> = {
  缺少缩略图: (r) => !previewFile(r),
  导出过期: (r) => !!r.stale.length,
  人工精修: (r) => r.editedBy === "human",
  含变体: (r) => r.variantCount > 0,
};

const gateLabels: Record<CheckGate, string> = {
  pass: "门禁通过",
  warn: "需改进",
  fail: "门禁拦截",
};

const UNCLASSIFIED_CHAPTER = "__unclassified__";

function normalizeChapterLabel(ch?: string): string {
  return (ch || "").trim();
}

function TreeSection({
  label,
  children,
  action,
  defaultOpen = true,
}: {
  label: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, toggle] = useState(defaultOpen);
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
    [suggestedLineages, setSuggestedLineages] = useState<SuggestedLineage[]>([]),
    [backlinks, setBacklinks] = useState<BacklinkItem[]>([]),
    [active, setActive] = useState("");

  // 顶层视图切面与结构化分类状态
  const [viewScope, setViewScope] = useState<ViewScope>("active");
  const [sourceDocFilter, setSourceDocFilter] = useState("");
  const [group, setGroup] = useState(""),
    [chapterFilter, setChapterFilter] = useState(""),
    [type, setType] = useState(""),
    [gateFilter, setGateFilter] = useState<CheckGate | "">(""),
    [palette, setPalette] = useState(""),
    [state, setState] = useState(""),
    [query, setQuery] = useState("");
  const [collapseOld, setCollapseOld] = useState(true);
  const [groupBy, setGroupBy] = useState<GroupByMode>("none");
  const [filterOpen, setFilterOpen] = useState(false);
  const [patternOpen, setPatternOpen] = useState(false);

  // 多选批量整理 & 存量版本链整理弹窗
  const [selectMode, setSelectMode] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [cleanupDismissed, setCleanupDismissed] = useState(false);
  const [cleanupSelected, setCleanupSelected] = useState<Set<string>>(() => new Set());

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
  const filterWrapRef = useRef<HTMLDivElement>(null);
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

  // 点击外部收起筛选浮层
  useEffect(() => {
    if (!filterOpen) return;
    const onPointer = (e: PointerEvent) => {
      if (filterWrapRef.current && !filterWrapRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointer);
    return () => window.removeEventListener("pointerdown", onPointer);
  }, [filterOpen]);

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
    const [workspace, snapshot, refs] = await Promise.all([
      ready,
      invoke<{
        items: Row[];
        groups: Group[];
        palettes: Palette[];
        active: string;
        suggestedLineages?: SuggestedLineage[];
      }>("diagram.gallery"),
      listBacklinks(),
    ]);
    if (refreshPending.current) return;
    setDockedInspector(hasHostInspector());
    setLoadFailed(false);
    setRoot(workspace);
    setRows(snapshot.items);
    setGroups(snapshot.groups);
    setPalettes(snapshot.palettes);
    setActive(snapshot.active);
    setSuggestedLineages(snapshot.suggestedLineages ?? []);
    setBacklinks(refs);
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
      if (running.current) refreshPending.current = true;
      else void run(refresh);
    };
    if (!busy && refreshPending.current) update();
    window.addEventListener("gallery-refresh", update);
    return () => window.removeEventListener("gallery-refresh", update);
  }, [draft, modal, exportTarget, busy, version]);

  // ── 派生索引：跨插件文稿反链（区分最新代有效引用 vs 历史旧稿引用）、多文稿主线与二级章节 ──
  const activeBacklinks = useMemo(
    () => backlinks.filter((b) => b.sourceIsLatest !== false && !b.sourceArchived),
    [backlinks],
  );

  const activeBacklinksByKey = useMemo(() => {
    const map = new Map<string, BacklinkItem[]>();
    for (const item of activeBacklinks) {
      const list = map.get(item.targetKey) ?? [];
      list.push(item);
      map.set(item.targetKey, list);
    }
    return map;
  }, [activeBacklinks]);

  const allBacklinksByKey = useMemo(() => {
    const map = new Map<string, BacklinkItem[]>();
    for (const item of backlinks) {
      const list = map.get(item.targetKey) ?? [];
      list.push(item);
      map.set(item.targetKey, list);
    }
    return map;
  }, [backlinks]);

  const activeRows = useMemo(() => rows.filter((r) => !r.archived), [rows]);
  const archivedRows = useMemo(() => rows.filter((r) => !!r.archived), [rows]);
  const activeRowMap = useMemo(() => new Map(activeRows.map((r) => [r.key, r])), [activeRows]);

  // 按最新代文稿聚合为多文章一级树，每篇文稿下自动挂载该文稿专属的二级章节列表（中文序数自然排序）
  const documentTree = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        title: string;
        versionIndex?: number;
        versionTotal?: number;
        diagramKeys: Set<string>;
      }
    >();
    for (const bl of activeBacklinks) {
      const id = `${bl.sourcePluginId}:${bl.sourceKey}`;
      let entry = map.get(id);
      if (!entry) {
        entry = {
          id,
          title: bl.sourceTitle,
          versionIndex: bl.sourceVersionIndex,
          versionTotal: bl.sourceVersionTotal,
          diagramKeys: new Set(),
        };
        map.set(id, entry);
      }
      if (activeRowMap.has(bl.targetKey)) {
        entry.diagramKeys.add(bl.targetKey);
      }
    }
    return [...map.values()]
      .map((doc) => {
        const chCounts = new Map<string, number>();
        let unclassed = 0;
        for (const dk of doc.diagramKeys) {
          const row = activeRowMap.get(dk);
          if (!row) continue;
          const ch = normalizeChapterLabel(row.chapter);
          if (!ch) unclassed += 1;
          else chCounts.set(ch, (chCounts.get(ch) ?? 0) + 1);
        }
        const chapters = [...chCounts.entries()]
          .sort(([a], [b]) => compareChaptersZh(a, b))
          .map(([name, count]) => ({ id: name, label: name, count }));
        if (unclassed > 0) {
          chapters.push({ id: UNCLASSIFIED_CHAPTER, label: "未分章节", count: unclassed });
        }
        return {
          ...doc,
          count: doc.diagramKeys.size,
          chapters,
        };
      })
      .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title, "zh-CN"));
  }, [activeBacklinks, activeRowMap]);

  const hasLineages = useMemo(
    () => activeRows.some((r) => (r.versionTotal ?? 1) > 1),
    [activeRows],
  );
  const hiddenOldCount = useMemo(
    () => activeRows.filter((r) => r.isLatest === false).length,
    [activeRows],
  );
  const inUseActiveCount = useMemo(
    () => activeRows.filter((r) => (activeBacklinksByKey.get(r.key)?.length ?? 0) > 0).length,
    [activeRows, activeBacklinksByKey],
  );
  const unreferencedActiveCount = useMemo(
    () =>
      activeRows.filter(
        (r) =>
          (activeBacklinksByKey.get(r.key)?.length ?? 0) === 0 &&
          (!collapseOld || r.isLatest !== false),
      ).length,
    [activeRows, activeBacklinksByKey, collapseOld],
  );

  // 当前上下文（选中集合或全部）的章节清单，供批量设置章节提示与单集合筛选使用
  const contextChapters = useMemo(() => {
    const counts = new Map<string, number>();
    let emptyCount = 0;
    const pool = sourceDocFilter
      ? activeRows.filter((r) =>
          (activeBacklinksByKey.get(r.key) ?? []).some(
            (bl) => `${bl.sourcePluginId}:${bl.sourceKey}` === sourceDocFilter,
          ),
        )
      : group
        ? activeRows.filter((r) => r.groups.includes(group) && (!collapseOld || r.isLatest !== false))
        : activeRows.filter((r) => !collapseOld || r.isLatest !== false);
    for (const r of pool) {
      const ch = normalizeChapterLabel(r.chapter);
      if (!ch) emptyCount += 1;
      else counts.set(ch, (counts.get(ch) ?? 0) + 1);
    }
    const items = [...counts.entries()]
      .sort(([a], [b]) => compareChaptersZh(a, b))
      .map(([name, count]) => ({ id: name, label: name, count }));
    if (emptyCount > 0) {
      items.push({ id: UNCLASSIFIED_CHAPTER, label: "未分章节", count: emptyCount });
    }
    return items;
  }, [activeRows, activeBacklinksByKey, sourceDocFilter, group, collapseOld]);

  const manualGroups = useMemo(() => groups.filter((g) => !g.diagramType), [groups]);

  // ── 过滤与排序 ──
  const available = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rows.filter((r) => {
      // 1. 顶层视图切面
      if (viewScope === "archived") {
        if (!r.archived) return false;
      } else {
        if (r.archived) return false;
        // 选中具体文稿或「当前在用」时直接展示该文稿实际引用的全部图，不被版本折叠误隐
        if (collapseOld && !q && viewScope !== "in-use" && !sourceDocFilter && r.isLatest === false) {
          return false;
        }
        if (viewScope === "in-use" || sourceDocFilter) {
          const refs = activeBacklinksByKey.get(r.key) ?? [];
          if (!refs.length) return false;
          if (
            sourceDocFilter &&
            !refs.some((bl) => `${bl.sourcePluginId}:${bl.sourceKey}` === sourceDocFilter)
          ) {
            return false;
          }
        }
        if (viewScope === "unreferenced") {
          if ((activeBacklinksByKey.get(r.key)?.length ?? 0) > 0) return false;
        }
      }
      // 2. 集合 / 章节
      if (group && !r.groups.includes(group)) return false;
      if (chapterFilter) {
        const ch = normalizeChapterLabel(r.chapter);
        if (chapterFilter === UNCLASSIFIED_CHAPTER) {
          if (ch) return false;
        } else if (ch !== chapterFilter) {
          return false;
        }
      }
      // 3. 顶栏高级筛选
      if (type && r.diagramType !== type) return false;
      if (gateFilter && resolveGate(r) !== gateFilter) return false;
      if (palette && r.palette !== palette) return false;
      if (state && !conditions[state](r)) return false;
      // 4. 关键词搜索
      if (
        q &&
        ![r.key, r.title, r.chapter, r.note, r.tone || "", r.series || ""]
          .join(" ")
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });

    const effectiveSort = viewScope === "recent" ? "recent" : sort;
    list.sort((a, b) =>
      effectiveSort === "recent"
        ? b.updatedAt.localeCompare(a.updatedAt)
        : (effectiveSort === "type"
            ? (labels[a.diagramType] ?? "").localeCompare(labels[b.diagramType] ?? "", "zh-CN")
            : 0) || a.title.localeCompare(b.title, "zh-CN", { numeric: true }),
    );
    return list;
  }, [
    rows,
    viewScope,
    collapseOld,
    sourceDocFilter,
    activeBacklinksByKey,
    group,
    chapterFilter,
    type,
    gateFilter,
    palette,
    state,
    query,
    sort,
  ]);

  // ── 分组展示切片（中文序数自然排序；跨多文稿按章节时自动带出所属文稿前缀） ──
  const groupedSections = useMemo(() => {
    if (groupBy === "none") return [{ id: "all", label: "", items: available }];
    const multiDocContext = !sourceDocFilter && !group && documentTree.length > 1;
    const map = new Map<string, Row[]>();
    for (const r of available) {
      if (groupBy === "chapter") {
        const ch = normalizeChapterLabel(r.chapter) || "未分章节";
        if (multiDocContext) {
          const docRefs = activeBacklinksByKey.get(r.key) ?? [];
          const prefix = docRefs[0]?.sourceTitle ? `${docRefs[0].sourceTitle} · ` : "未关联文稿 · ";
          const bucket = `${prefix}${ch}`;
          const arr = map.get(bucket) ?? [];
          arr.push(r);
          map.set(bucket, arr);
        } else {
          const arr = map.get(ch) ?? [];
          arr.push(r);
          map.set(ch, arr);
        }
      } else {
        const cols = r.groups.filter((gName) => manualGroups.some((mg) => mg.name === gName));
        const buckets = cols.length ? cols : ["未归入集合"];
        for (const b of buckets) {
          const arr = map.get(b) ?? [];
          arr.push(r);
          map.set(b, arr);
        }
      }
    }
    return [...map.entries()]
      .sort(([a], [b]) => {
        if (a === "未分章节" || a === "未归入集合") return 1;
        if (b === "未分章节" || b === "未归入集合") return -1;
        return groupBy === "chapter"
          ? compareChaptersZh(a, b)
          : a.localeCompare(b, "zh-CN", { numeric: true });
      })
      .map(([label, items]) => ({ id: label, label, items }));
  }, [available, groupBy, manualGroups, sourceDocFilter, group, documentTree.length, activeBacklinksByKey]);

  // 当前选中用于检视的图示（允许查看已归档/历史代，不因折叠而丢失）
  const current = rows.find((r) => r.key === key);

  useEffect(() => {
    if (!request && !draft && !current && version) reportPage(null);
  }, [request, current, draft, version]);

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
    const fail = (msg: string) => {
      reportOpen(request, undefined, msg);
      setRequest(undefined);
    };
    if (draft || modal || exportTarget || detailLocked.current)
      return fail("请先完成当前编辑或关闭对话框，再打开图示");
    if (running.current || refreshPending.current) return;
    if (loadFailed) return fail("画廊加载失败");
    if (!version || busy) return;
    const id = objectKey(request);
    const matches = rows.filter((r) => r.key === id);
    if (!id || matches.length !== 1 || !matches[0].actualSha256)
      return fail("找不到唯一的已保存图示，请检查图键和路径");
    const variant = request.path
      ?.replaceAll("\\", "/")
      .match(/\/variants\/([^/]+)\.drawio$/)?.[1];
    if (variant && request !== verifiedVariant) {
      let live = true;
      void invoke<{ variants: string[] }>("variant.list", { key: id })
        .then(({ variants }) => {
          if (!live) return;
          if (variants.includes(variant)) setVerifiedVariant(request);
          else fail("图示变体不存在");
        })
        .catch(() => {
          if (live) fail("无法读取图示变体");
        });
      return () => {
        live = false;
      };
    }
    if (current?.key !== id) {
      clearAllFilters();
      if (matches[0].archived) setViewScope("archived");
      setKey(id);
      return;
    }
    reportOpen(request, current.key);
    setRequest(undefined);
  }, [
    request,
    verifiedVariant,
    current,
    draft,
    modal,
    exportTarget,
    rows,
    version,
    busy,
    loadFailed,
  ]);

  const get = (id: string) => palettes.find((p) => p.id === id) ?? palettes[0];

  function clearAllFilters() {
    setViewScope("active");
    setSourceDocFilter("");
    setGroup("");
    setChapterFilter("");
    setType("");
    setGateFilter("");
    setPalette("");
    setState("");
    setQuery("");
  }

  function clearPopoverFilters() {
    setType("");
    setGateFilter("");
    setPalette("");
    setState("");
  }

  function toggleSelectKey(k: string) {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      if (next.size > 0) setSelectMode(true);
      return next;
    });
  }

  function exitSelectMode() {
    setSelectMode(false);
    setSelectedKeys(new Set());
  }

  function edit(k: string) {
    cancelDetail();
    lastScroll.current = gallery.current?.scrollTop ?? 0;
    void run(async () =>
      setDraft(await invoke<Row>("diagram.show", { key: k })),
    );
  }

  function selectCard(event: React.MouseEvent<HTMLElement>, id: string) {
    if ((event.target as Element).closest(".actions, .card-check")) return;
    if (selectMode || event.ctrlKey || event.metaKey) {
      toggleSelectKey(id);
      return;
    }
    if (dockedInspector) {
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
            if (created) clearAllFilters();
            if (created || current) setKey(draft.key);
            if (!created)
              setRows((prev) =>
                prev.map((r) =>
                  r.key === draft.key ? { ...r, actualSha256: saved } : r,
                ),
              );
          }
          setDraft(undefined);
          void run(refresh);
        }}
      />
    );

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
        const newKey = "fig-" + crypto.randomUUID().slice(0, 12);
        await invoke(source ? "diagram.new" : "diagram.create", {
          key: newKey,
          title: source?.name.replace(/\.drawio$/i, "") || "跨尺度特征协同架构",
          diagramType: source ? "other" : "architecture",
          palette: active,
          ...(group ? { group } : {}),
          ...(chapterFilter && chapterFilter !== UNCLASSIFIED_CHAPTER
            ? { chapter: chapterFilter }
            : {}),
          ...(source
            ? {}
            : {
                profile: "architecture",
                track: targetPalette?.track || "paper-arch",
                tone: "素白三域真嵌套架构，宽特征总线串联张量阵列与稀疏门控焦点。",
              }),
          xml,
        });
        clearAllFilters();
        setKey(newKey);
      },
      source ? "已导入源图副本" : "已创建示例架构图",
    );
  }

  const popoverFilterCount = [type, gateFilter, palette, state].filter(Boolean).length;
  const selectedDocObj = documentTree.find((d) => d.id === sourceDocFilter);
  const activeFilterPills = [
    selectedDocObj
      ? `文稿：${selectedDocObj.title}`
      : viewScope === "in-use"
        ? "当前在用"
        : viewScope === "unreferenced"
          ? "未被引用"
          : viewScope === "archived"
            ? "已归档"
            : "",
    group ? `集合：${group}` : "",
    chapterFilter
      ? `章节：${chapterFilter === UNCLASSIFIED_CHAPTER ? "未分章节" : chapterFilter}`
      : "",
    labels[type],
    gateFilter ? gateLabels[gateFilter] : "",
    palette ? paletteTitle(get(palette), palette) : "",
    state,
    query,
  ].filter(Boolean);

  const pending = activeRows.filter((r) => r.missing.length || r.stale.length).length;
  const suggestedOldTotal = suggestedLineages.reduce((acc, c) => acc + c.keys.length - 1, 0);

  const headingTitle =
    viewScope === "archived"
      ? "已归档图示"
      : selectedDocObj
        ? selectedDocObj.title
        : viewScope === "in-use"
          ? "当前在用图示"
          : viewScope === "unreferenced"
            ? "未被当前稿引用"
            : viewScope === "recent"
              ? "最近更新"
              : group
                ? group
                : chapterFilter
                  ? chapterFilter === UNCLASSIFIED_CHAPTER
                    ? "未分章节"
                    : chapterFilter
                  : list
                    ? "图示列表"
                    : "图示画廊";

  const renderCard = (r: Row) => {
    const activeRefs = activeBacklinksByKey.get(r.key) ?? [];
    const allRefs = allBacklinksByKey.get(r.key) ?? [];
    const oldOnlyRefs = activeRefs.length === 0 ? allRefs : [];
    const isChecked = selectedKeys.has(r.key);
    const hasLineage = (r.versionTotal ?? 1) > 1;
    const g = gateMeta[resolveGate(r)];
    return (
      <article
        key={r.key}
        className={[
          r.key === key ? "selected" : "",
          isChecked ? "is-checked" : "",
          r.archived ? "is-archived-card" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        title={list ? undefined : r.title}
        onClick={(e) => selectCard(e, r.key)}
        onDoubleClick={(e) => {
          if (!(e.target as Element).closest(".actions, .card-check") && !selectMode)
            edit(r.key);
        }}
      >
        <button
          type="button"
          className="visual"
          aria-label={"查看 " + r.title}
          aria-description="单击查看详情，双击编辑"
        >
          <Preview row={r} />
        </button>

        <div className="card-top-left">
          <label
            className={`card-check${selectMode || isChecked ? " is-visible" : ""}`}
            title="选择此图以批量整理"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              type="checkbox"
              checked={isChecked}
              onChange={() => toggleSelectKey(r.key)}
              aria-label={`选择 ${r.title}`}
            />
          </label>
          {activeRefs.length > 0 && (
            <span
              className="card-pill is-in-use"
              title={`当前最新文稿在用：${activeRefs.map((x) => x.sourceTitle).join("、")}`}
            >
              <Link2 />
              {activeRefs.length === 1 ? "在用" : `在用·${activeRefs.length}`}
            </span>
          )}
          {oldOnlyRefs.length > 0 && (
            <span
              className="card-pill is-old-ref"
              title={`仅历史/已归档文稿引用：${oldOnlyRefs.map((x) => x.sourceTitle).join("、")}`}
            >
              旧稿引用
            </span>
          )}
          {hasLineage && (
            <span
              className="card-pill is-version"
              title={`版本演进链：第 ${r.versionIndex ?? 1} / ${r.versionTotal} 代`}
            >
              v{r.versionIndex ?? 1}
              {r.isLatest ? ` · ${r.versionTotal}代` : ""}
            </span>
          )}
          {r.archived && <span className="card-pill is-archived">已归档</span>}
        </div>

        <section>
          <button type="button" className="heading">
            <span>{r.title}</span>
          </button>
          <div className="info">
            <span className="badge">{labels[r.diagramType] ?? "其他"}</span>
            {r.chapter && <span className="chapter-tag" title={r.chapter}>{r.chapter}</span>}
            <div className="space" />
            {r.protected ? (
              <small>
                <Pencil />
                {r.editedBy === "human" ? "人工精修" : "外部修改"}
              </small>
            ) : (
              <span className={`gate-badge compact ${g.tone}`}>
                {r.check.error ? "XML错误" : g.label}
              </span>
            )}
            {!!r.variantCount && (
              <small title="单图变体/备份数">
                <GitBranch />
                {r.variantCount}
              </small>
            )}
          </div>
        </section>

        <div className="actions">
          <button type="button" title="编辑" disabled={busy} onClick={() => edit(r.key)}>
            <Pencil />
            编辑
          </button>
          <button
            type="button"
            title="导出"
            disabled={busy}
            onClick={() => setExportTarget({ row: r })}
          >
            <Download />
            导出
          </button>
        </div>
      </article>
    );
  };

  return (
    <div
      className="app"
      onClickCapture={() => {
        cancelDetail();
        if (request) {
          reportOpen(request, undefined, "已取消图示定位");
          setRequest(undefined);
        }
      }}
    >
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
          title="分类导航栏"
          aria-label="分类导航栏"
          aria-expanded={showFilters}
          onClick={() => {
            if (current && !dockedInspector && innerWidth <= 940) {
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
            placeholder="搜索标题、章节、标识或备注"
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

        <span className="picker" title="画廊分组展示方式">
          <Layers />
          <span>
            {{ none: "平铺", chapter: "按章节", collection: "按集合" }[groupBy]}
          </span>
          <ChevronDown />
          <select
            aria-label="分组方式"
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value as GroupByMode)}
          >
            <option value="none">平铺展示</option>
            <option value="chapter">按章节分组</option>
            <option value="collection">按集合分组</option>
          </select>
        </span>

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

        {hasLineages && viewScope !== "archived" && (
          <button
            type="button"
            className={`pill-toggle${collapseOld ? " is-on" : ""}`}
            aria-pressed={collapseOld}
            title={
              collapseOld
                ? `已折叠 ${hiddenOldCount} 张历史旧代，仅显示每条版本链最新版（点击展开全部代次）`
                : "当前展开全部历史代次（点击折叠旧代）"
            }
            onClick={() => setCollapseOld((v) => !v)}
          >
            <History />
            {collapseOld ? `仅最新代` : "全部代次"}
            {collapseOld && hiddenOldCount > 0 && <small>-{hiddenOldCount}</small>}
          </button>
        )}

        <div className="filter-pop-wrap" ref={filterWrapRef}>
          <button
            type="button"
            className={`pill-toggle${popoverFilterCount > 0 ? " is-on" : ""}`}
            aria-expanded={filterOpen}
            title="按图类型、门禁状态、色板与资产状态筛选"
            onClick={() => setFilterOpen((v) => !v)}
          >
            <SlidersHorizontal />
            筛选
            {popoverFilterCount > 0 && <span className="filter-dot">{popoverFilterCount}</span>}
          </button>
          {filterOpen && (
            <div className="filter-popover" role="dialog" aria-label="高级筛选">
              <div className="fp-head">
                <strong>细粒度筛选</strong>
                {popoverFilterCount > 0 && (
                  <button type="button" className="fp-reset" onClick={clearPopoverFilters}>
                    重置
                  </button>
                )}
              </div>
              <div className="fp-section">
                <span className="fp-label">图类型</span>
                <div className="fp-chips">
                  {Object.entries(labels).map(([id, text]) => (
                    <button
                      type="button"
                      key={id}
                      className={type === id ? "is-active" : ""}
                      onClick={() => setType(type === id ? "" : id)}
                    >
                      {text}
                    </button>
                  ))}
                </div>
              </div>
              <div className="fp-section">
                <span className="fp-label">Check v2 门禁</span>
                <div className="fp-chips">
                  {(["pass", "warn", "fail"] as const).map((g) => (
                    <button
                      type="button"
                      key={g}
                      className={gateFilter === g ? "is-active" : ""}
                      onClick={() => setGateFilter(gateFilter === g ? "" : g)}
                    >
                      {gateLabels[g]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="fp-section">
                <span className="fp-label">资产状态</span>
                <div className="fp-chips">
                  {Object.keys(conditions).map((name) => (
                    <button
                      type="button"
                      key={name}
                      className={state === name ? "is-active" : ""}
                      onClick={() => setState(state === name ? "" : name)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="fp-section">
                <span className="fp-label">主题色板</span>
                <div className="fp-chips">
                  {palettes.map((p) => (
                    <button
                      type="button"
                      key={p.id}
                      className={palette === p.id ? "is-active" : ""}
                      onClick={() => setPalette(palette === p.id ? "" : p.id)}
                    >
                      <Swatch palette={p} />
                      {paletteTitle(p)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="space" />

        <button
          type="button"
          className={`pill-toggle${selectMode ? " is-on" : ""}`}
          aria-pressed={selectMode}
          title="批量多选：归档、归入集合、设章节或串联版本链"
          onClick={() => {
            if (selectMode) exitSelectMode();
            else setSelectMode(true);
          }}
        >
          <CheckSquare />
          {selectMode ? `退出多选` : "批量整理"}
        </button>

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
          onClick={() => setExportTarget({ batch: activeRows })}
        >
          <Download />
          批量导出{pending > 0 && <span>{pending}</span>}
        </button>
        <button
          type="button"
          className={`pill-toggle${patternOpen ? " is-on" : ""}`}
          title="浏览三维科研绘图样板库（写作场景 × 功能小类 × 表现风格）"
          disabled={!active || busy}
          onClick={() => setPatternOpen(true)}
        >
          <BookOpen />
          样板库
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

      <div
        inert={!!modal}
        className={"body " + (current && !dockedInspector ? "detail" : "")}
      >
        {showFilters && (
          <nav
            aria-label="分类与视图导航"
            onClick={(e) => {
              if (
                innerWidth <= 620 &&
                (e.target as HTMLElement).closest("nav>button,nav section>button")
              )
                setShowFilters(false);
            }}
          >
            <div className="nav-views">
              <button
                className={
                  viewScope === "active" && !sourceDocFilter && !group && !chapterFilter ? "sel" : ""
                }
                onClick={() => {
                  setViewScope("active");
                  setSourceDocFilter("");
                  setGroup("");
                  setChapterFilter("");
                }}
              >
                <Images />
                全部活跃
                <span>
                  {collapseOld
                    ? activeRows.length - hiddenOldCount
                    : activeRows.length}
                </span>
              </button>

              {embedded && (
                <button
                  className={viewScope === "in-use" && !sourceDocFilter ? "sel" : ""}
                  onClick={() => {
                    setViewScope("in-use");
                    setSourceDocFilter("");
                    setGroup("");
                    setChapterFilter("");
                  }}
                >
                  <Link2 />
                  当前在用
                  <span>{inUseActiveCount}</span>
                </button>
              )}

              {embedded && activeBacklinks.length > 0 && (
                <button
                  className={viewScope === "unreferenced" ? "sel" : ""}
                  onClick={() => {
                    setViewScope("unreferenced");
                    setSourceDocFilter("");
                    setGroup("");
                    setChapterFilter("");
                  }}
                >
                  <Layers />
                  未被当前稿引用
                  <span>{unreferencedActiveCount}</span>
                </button>
              )}

              <button
                className={viewScope === "recent" ? "sel" : ""}
                onClick={() => {
                  setViewScope("recent");
                  setSourceDocFilter("");
                  setGroup("");
                  setChapterFilter("");
                }}
              >
                <Clock />
                最近更新
                <span>
                  {collapseOld
                    ? activeRows.length - hiddenOldCount
                    : activeRows.length}
                </span>
              </button>

              <button
                className={viewScope === "archived" ? "sel" : ""}
                onClick={() => {
                  setViewScope("archived");
                  setSourceDocFilter("");
                  setGroup("");
                  setChapterFilter("");
                }}
              >
                <Archive />
                已归档
                <span>{archivedRows.length}</span>
              </button>
            </div>

            {embedded && documentTree.length > 0 && (
              <TreeSection label={`按文稿（${documentTree.length}）`}>
                {documentTree.map((doc) => {
                  const isDocActive = sourceDocFilter === doc.id;
                  return (
                    <div key={doc.id} className="nav-doc-branch">
                      <button
                        className={isDocActive && !chapterFilter ? "sel" : ""}
                        title={doc.title}
                        onClick={() => {
                          setViewScope("in-use");
                          setGroup("");
                          if (isDocActive) {
                            setSourceDocFilter("");
                            setChapterFilter("");
                          } else {
                            setSourceDocFilter(doc.id);
                            setChapterFilter("");
                          }
                        }}
                      >
                        <FileText />
                        <em className="nav-clip">{doc.title}</em>
                        {doc.versionTotal && doc.versionTotal > 1 && (
                          <small className="nav-ver-tag">v{doc.versionIndex ?? doc.versionTotal}</small>
                        )}
                        <span>{doc.count}</span>
                      </button>
                      {isDocActive && doc.chapters.length > 0 && (
                        <div className="nav-sub-list">
                          {doc.chapters.map((ch) => (
                            <button
                              key={ch.id}
                              className={chapterFilter === ch.id ? "sel" : ""}
                              title={ch.label}
                              onClick={() =>
                                setChapterFilter(chapterFilter === ch.id ? "" : ch.id)
                              }
                            >
                              <BookOpen />
                              <em className="nav-clip">{ch.label}</em>
                              <span>{ch.count}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </TreeSection>
            )}

            <TreeSection
              label="集合 / 批次"
              action={
                <button
                  className="icon"
                  title="新建集合"
                  aria-label="新建集合"
                  onClick={() => setModal("新建集合")}
                >
                  <FolderPlus />
                </button>
              }
            >
              {manualGroups.map((g) => (
                <div key={g.name} className="nav-group-row">
                  <button
                    className={group === g.name ? "sel" : ""}
                    onClick={() => {
                      if (viewScope === "archived") setViewScope("active");
                      setSourceDocFilter("");
                      setChapterFilter("");
                      setGroup(group === g.name ? "" : g.name);
                    }}
                  >
                    <FolderOpen />
                    <em className="nav-clip">{g.name}</em>
                    <span>
                      {
                        activeRows.filter(
                          (r) =>
                            r.groups.includes(g.name) &&
                            (!collapseOld || r.isLatest !== false),
                        ).length
                      }
                    </span>
                  </button>
                  <button
                    type="button"
                    className="nav-del-btn"
                    title={`删除集合「${g.name}」（不删图示）`}
                    aria-label={`删除集合 ${g.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (group === g.name) setGroup("");
                      void run(
                        () => invoke("group.delete", { group: g.name }),
                        `已移除集合「${g.name}」`,
                      );
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
              {!manualGroups.length && (
                <button onClick={() => setModal("新建集合")}>
                  <Plus />
                  新建集合
                </button>
              )}
            </TreeSection>
          </nav>
        )}

        <main ref={gallery}>
          {rows.length > 0 && (
            <div className="rail gallery-title">
              <h1>
                {headingTitle} <small>{available.length}</small>
              </h1>
              {!!activeFilterPills.length && (
                <button onClick={clearAllFilters}>
                  {activeFilterPills.join(" / ")} <X />
                </button>
              )}
            </div>
          )}

          {/* 当选中具体文稿或集合且含多章节时，在画廊顶部提供宽敞可读的横向章节药丸条（支持中文自然序） */}
          {(selectedDocObj || group) && contextChapters.length > 1 && viewScope !== "archived" && (
            <div className="chapter-bar" role="tablist" aria-label="按当前载体章节筛选">
              <button
                type="button"
                className={!chapterFilter ? "is-active" : ""}
                onClick={() => setChapterFilter("")}
              >
                全部章节
              </button>
              {contextChapters.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  className={chapterFilter === ch.id ? "is-active" : ""}
                  title={ch.label}
                  onClick={() => setChapterFilter(chapterFilter === ch.id ? "" : ch.id)}
                >
                  <span>{ch.label}</span>
                  <small>{ch.count}</small>
                </button>
              ))}
            </div>
          )}

          {suggestedLineages.length > 0 &&
            !cleanupDismissed &&
            viewScope !== "archived" && (
              <div className="cleanup-banner" role="region" aria-label="多代图示整理建议">
                <Sparkles />
                <div className="cleanup-banner-text">
                  <strong>
                    发现 {suggestedLineages.length} 组多代同号图示（含 {suggestedOldTotal} 张历史旧代）
                  </strong>
                  <span>
                    串联版本演进链后画廊自动折叠旧版、保留全部历史链接与文件零删除
                  </span>
                </div>
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    setCleanupSelected(new Set(suggestedLineages.map((c) => c.slot)));
                    setModal("一键整理版本链");
                  }}
                >
                  预览并整理
                </button>
                <button
                  type="button"
                  className="icon"
                  aria-label="暂时忽略"
                  title="暂时隐藏提示"
                  onClick={() => setCleanupDismissed(true)}
                >
                  <X />
                </button>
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
          ) : !available.length ? (
            <div className="empty">
              {rows.length ? (
                <>
                  {viewScope === "archived" ? <Archive /> : <Search />}
                  <h2>
                    {viewScope === "archived"
                      ? "暂无已归档图示"
                      : viewScope === "in-use"
                        ? "暂未检测到文稿引用的图示"
                        : "没有匹配的图示"}
                  </h2>
                  {viewScope !== "archived" && (
                    <button onClick={clearAllFilters}>返回全部活跃</button>
                  )}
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
          ) : (
            <div className="gallery-sections">
              {groupedSections.map((sec) => (
                <div key={sec.id} className="group-section">
                  {sec.label && (
                    <div className="group-heading">
                      <strong>{sec.label}</strong>
                      <span>{sec.items.length}</span>
                    </div>
                  )}
                  <div className={list ? "grid list" : "grid"}>
                    {sec.items.map(renderCard)}
                  </div>
                </div>
              ))}
            </div>
          )}

          {selectedKeys.size > 0 && (
            <div className="batch-bar" role="region" aria-label="批量操作栏">
              <strong>已选 {selectedKeys.size} 项</strong>
              <button
                type="button"
                onClick={() => {
                  const allIds = available.map((r) => r.key);
                  if (allIds.every((id) => selectedKeys.has(id))) {
                    setSelectedKeys(new Set());
                  } else {
                    setSelectedKeys(new Set(allIds));
                  }
                }}
              >
                {available.every((r) => selectedKeys.has(r.key)) ? "取消全选" : "全选当前"}
              </button>
              <span className="divider" />
              {viewScope === "archived" ? (
                <button
                  type="button"
                  className="primary"
                  disabled={busy}
                  onClick={() => {
                    const keys = [...selectedKeys];
                    exitSelectMode();
                    void run(
                      () =>
                        invoke("diagram.batch", {
                          batchOp: "unarchive",
                          keys,
                        }),
                      `已恢复 ${keys.length} 张图示到主画廊`,
                    );
                  }}
                >
                  <ArchiveRestore />
                  恢复至主画廊
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const keys = [...selectedKeys];
                    exitSelectMode();
                    void run(
                      () =>
                        invoke("diagram.batch", {
                          batchOp: "archive",
                          keys,
                        }),
                      `已归档 ${keys.length} 张图示（不删文件）`,
                    );
                  }}
                >
                  <Archive />
                  归档
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => setModal("批量加入集合")}
              >
                <FolderPlus />
                加入集合
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setModal("批量设置章节")}
              >
                <BookOpen />
                设章节
              </button>
              {selectedKeys.size >= 2 && viewScope !== "archived" && (
                <button
                  type="button"
                  disabled={busy}
                  title="按时间从旧到新将所选图示串联成一条版本演进链"
                  onClick={() => {
                    const keys = [...selectedKeys];
                    exitSelectMode();
                    void run(
                      () =>
                        invoke("diagram.batch", {
                          batchOp: "linkLineage",
                          keys,
                        }),
                      `已将 ${keys.length} 张图示串联为版本演进链`,
                    );
                  }}
                >
                  <History />
                  串联版本链
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const chosen = rows.filter((r) => selectedKeys.has(r.key));
                  if (chosen.length) setExportTarget({ batch: chosen });
                }}
              >
                <Download />
                批量导出
              </button>
              <button
                type="button"
                className="icon"
                aria-label="关闭批量选择"
                onClick={exitSelectMode}
              >
                <X />
              </button>
            </div>
          )}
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
              current.supersedes || "",
              current.note,
              current.diagramType,
              current.palette,
              String(!!current.archived),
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
            allRows={rows}
            backlinks={allBacklinksByKey.get(current.key) ?? []}
            onSelectKey={(nextKey) => setKey(nextKey)}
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
            className={
              modal === "新建图示"
                ? "create-modal"
                : modal === "一键整理版本链"
                  ? "cleanup-modal"
                  : ""
            }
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
              if (modal === "切换工作区") {
                void run(() => switchRoot(values.root));
              } else if (modal === "新建集合") {
                void run(
                  () => invoke("group.create", { group: values.group }),
                  "已创建集合",
                );
              } else if (modal === "批量加入集合") {
                const targetGroup = (values.newGroup || values.existingGroup || "").trim();
                if (!targetGroup) {
                  setMessage("请选择或输入集合名");
                  return;
                }
                const keys = [...selectedKeys];
                exitSelectMode();
                void run(
                  () =>
                    invoke("diagram.batch", {
                      batchOp: "setGroup",
                      keys,
                      group: targetGroup,
                    }),
                  `已将 ${keys.length} 张图示加入「${targetGroup}」`,
                );
              } else if (modal === "批量设置章节") {
                const keys = [...selectedKeys];
                exitSelectMode();
                void run(
                  () =>
                    invoke("diagram.batch", {
                      batchOp: "setChapter",
                      keys,
                      chapter: values.chapter || "",
                    }),
                  `已更新 ${keys.length} 张图示的章节`,
                );
              } else if (modal === "一键整理版本链") {
                const chains = suggestedLineages
                  .filter((c) => cleanupSelected.has(c.slot))
                  .map((c) => c.keys);
                if (!chains.length) {
                  setModal("");
                  return;
                }
                void run(
                  () =>
                    invoke("diagram.batch", {
                      batchOp: "applySuggestedLineages",
                      chains,
                    }),
                  `已整理 ${chains.length} 组版本演进链，旧代已自动折叠`,
                );
              } else {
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
                const chosenChapter = (values.chapter || "").trim();
                const chosenGroup = (values.group || "").trim();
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
                      chapter: chosenChapter,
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
                  chapter: chosenChapter,
                  ...(chosenGroup ? { groups: [chosenGroup] } : {}),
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
            ) : modal === "新建集合" ? (
              <label>
                集合 / 批次名称
                <input
                  name="group"
                  required
                  autoFocus
                  placeholder="例如：v4 展厅定稿、申报书最终版"
                />
              </label>
            ) : modal === "批量加入集合" ? (
              <>
                {manualGroups.length > 0 && (
                  <label>
                    选择已有集合
                    <select name="existingGroup" defaultValue={manualGroups[0]?.name}>
                      {manualGroups.map((g) => (
                        <option key={g.name} value={g.name}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  或新建集合名（填写则优先新建并加入）
                  <input
                    name="newGroup"
                    autoFocus
                    placeholder="例如：v4 展厅定稿"
                  />
                </label>
              </>
            ) : modal === "批量设置章节" ? (
              <label>
                章节名称（留空则清除章节）
                <input
                  name="chapter"
                  autoFocus
                  placeholder="例如：二、研究目标与内容"
                  list="diagram-chapter-datalist"
                />
                <datalist id="diagram-chapter-datalist">
                  {contextChapters
                    .filter((c) => c.id !== UNCLASSIFIED_CHAPTER)
                    .map((c) => (
                      <option key={c.id} value={c.label} />
                    ))}
                </datalist>
              </label>
            ) : modal === "一键整理版本链" ? (
              <div className="cleanup-list">
                <p>
                  勾选要建立版本演进链的图组。每组按从旧到新串联 <code>supersedes</code>
                  ，<strong>不删除任何源文件、不破坏旧版文稿引用</strong>，画廊将默认仅展示每组最新代：
                </p>
                <div className="cleanup-scroll">
                  {suggestedLineages.map((cluster) => (
                    <label key={cluster.slot} className="cleanup-item">
                      <input
                        type="checkbox"
                        checked={cleanupSelected.has(cluster.slot)}
                        onChange={(e) => {
                          setCleanupSelected((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(cluster.slot);
                            else next.delete(cluster.slot);
                            return next;
                          });
                        }}
                      />
                      <div className="cleanup-chain">
                        <strong>
                          {cluster.label}
                          <small>{cluster.keys.length} 代</small>
                        </strong>
                        <div className="cleanup-steps">
                          {cluster.keys.map((k, idx) => (
                            <span
                              key={k}
                              className={
                                idx === cluster.keys.length - 1
                                  ? "cleanup-step is-latest"
                                  : "cleanup-step"
                              }
                            >
                              {idx > 0 && "→ "}
                              {k}
                            </span>
                          ))}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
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
                <div className="form-row">
                  <label>
                    图示标识
                    <input
                      name="key"
                      required
                      defaultValue={"fig-" + Date.now().toString(36)}
                      pattern={String.raw`[\p{L}\p{N}_\-][\p{L}\p{N}_.\-]{0,119}`}
                    />
                  </label>
                  <label>
                    所属章节（可选）
                    <input
                      name="chapter"
                      defaultValue={
                        chapterFilter && chapterFilter !== UNCLASSIFIED_CHAPTER
                          ? chapterFilter
                          : ""
                      }
                      placeholder="例如：二、研究目标与内容"
                    />
                  </label>
                </div>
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
                  科研骨架模板（13 套 + 空白）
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
              {modal === "新建图示"
                ? "开始绘制"
                : modal === "一键整理版本链"
                  ? `确认建立 ${cleanupSelected.size} 组版本链`
                  : "确定"}
              <ArrowRight />
            </button>
          </form>
        </div>
      )}

      <PatternLibraryModal
        open={patternOpen}
        onClose={() => setPatternOpen(false)}
        onCreated={async (created) => {
          await run(refresh, `已基于样板创建「${created.title}」`);
          if (created.key) {
            setKey(created.key);
            if (created.engine === "drawio") {
              void edit(created.key);
            }
          }
        }}
      />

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
  const [backlinks, setBacklinks] = useState<BacklinkItem[]>([]);
  const [selectedKey, setSelectedKey] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [operation, setOperation] = useState<"refresh" | "action">();
  const [message, setMessage] = useState("");
  const busy = !!operation;
  const detailLocked = useRef(false);
  const running = useRef(false);
  const refreshPending = useRef(false);
  const lastMainVersion = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 4000);
    return () => clearTimeout(t);
  }, [message]);

  async function refresh() {
    refreshPending.current = false;
    const [, snapshot, refs] = await Promise.all([
      ready,
      invoke<{
        items: Row[];
        groups: Group[];
        palettes: Palette[];
        active: string;
      }>("diagram.gallery"),
      listBacklinks(),
    ]);
    if (refreshPending.current) return;
    setLoadFailed(false);
    setRows(snapshot.items);
    setGroups(snapshot.groups);
    setPalettes(snapshot.palettes);
    setBacklinks(refs);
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
      if (fn === refresh || completed) setLoadFailed(true);
      if (msg && !completed) await refresh().catch(() => {});
      setMessage(String(e));
    } finally {
      running.current = false;
      setOperation(undefined);
      // 读取期间有更新时，旧快照已被舍弃。无论本次成功或失败，都要消费排队的刷新。
      if (refreshPending.current && !detailLocked.current) void run(refresh);
    }
  }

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
      if (versionChanged) onRefresh();
    };
    window.addEventListener("gallery-refresh", onRefresh);
    window.addEventListener("inspector-sync", onSync);
    // 宿主可能在组件订阅之前就已重放了画廊选中项。
    const initial = firstInspectorSync();
    lastMainVersion.current = initial?.version;
    setSelectedKey(initial?.key ?? "");
    void run(refresh);
    return () => {
      window.removeEventListener("gallery-refresh", onRefresh);
      window.removeEventListener("inspector-sync", onSync);
    };
  }, []);

  const current = rows.find((r) => r.key === selectedKey);
  const currentBacklinks = useMemo(
    () => (current ? backlinks.filter((b) => b.targetKey === current.key) : []),
    [backlinks, current],
  );

  return (
    <div className="app inspector-shell">
      {!current && busy ? (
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
            current.supersedes || "",
            current.note,
            current.diagramType,
            current.palette,
            String(!!current.archived),
          ].join("\n")}
          row={current}
          locked={detailLocked}
          version={version}
          docked
          allRows={rows}
          backlinks={currentBacklinks}
          onSelectKey={(nextKey) => {
            setSelectedKey(nextKey);
            sendInspectorAction({ type: "select", key: nextKey });
          }}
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
      ) : loadFailed || selectedKey ? (
        <div className="inspector-empty" role="status">
          <Images />
          <strong>{loadFailed ? "图示详情读取失败" : "未找到选中的图示"}</strong>
          <button type="button" onClick={() => void run(refresh)}>
            重新读取
          </button>
        </div>
      ) : (
        <div className="inspector-empty">
          <Images />
          <strong>未选中图示</strong>
          <p>单击左侧画廊中的任意图示，即可在此查看基调、版本演进、文稿引用、门禁诊断与档案。</p>
          {rows.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const first = rows.find((r) => !r.archived && r.isLatest !== false) ?? rows[0];
                setSelectedKey(first.key);
                sendInspectorAction({ type: "select", key: first.key });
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
