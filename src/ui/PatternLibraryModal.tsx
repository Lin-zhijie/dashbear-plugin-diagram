import React, { useEffect, useMemo, useState } from "react";
import { SideRailHandle } from "@dashbear/ui-tokens/side-rail";
import {
  BookOpen,
  Check,
  Code2,
  Copy,
  Layers,
  LoaderCircle,
  Search,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import {
  invoke,
  type PatternDetail,
  type PatternListResponse,
  type PatternSummary,
} from "./bridge";

export function PatternLibraryModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (created: { key?: string; engine: string; title: string }) => void;
}) {
  const [catalog, setCatalog] = useState<PatternListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [scene, setScene] = useState("");
  const [style, setStyle] = useState("");
  const [engine, setEngine] = useState<"" | "drawio" | "matplotlib">("");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState<PatternDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // 新建表单
  const [newKey, setNewKey] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newTone, setNewTone] = useState("");
  const [newChapter, setNewChapter] = useState("");
  const [creating, setCreating] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    setError("");
    invoke<PatternListResponse>("pattern.list", { includePreview: true })
      .then((res) => {
        if (!alive) return;
        setCatalog(res);
        if (res.patterns.length && !selectedId) {
          setSelectedId(res.patterns[0]!.id);
        }
      })
      .catch((e: Error) => {
        if (alive) setError(e.message || "加载样板库失败");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open]);

  const filtered = useMemo(() => {
    if (!catalog) return [] as PatternSummary[];
    const q = query.trim().toLowerCase();
    const terms = q ? q.split(/\s+/).filter(Boolean) : [];
    return catalog.patterns.filter((p) => {
      if (scene && p.scene !== scene) return false;
      if (style && p.style !== style) return false;
      if (engine && p.engine !== engine) return false;
      if (terms.length) {
        const hay = [
          p.id,
          p.sceneLabel,
          p.categoryLabel,
          p.styleLabel,
          p.title,
          p.summary,
          p.layoutArchetype,
          ...p.keywords,
          ...p.whenToUse,
        ]
          .join(" ")
          .toLowerCase();
        if (!terms.every((t) => hay.includes(t))) return false;
      }
      return true;
    });
  }, [catalog, scene, style, engine, query]);

  useEffect(() => {
    if (!open || !selectedId) {
      setDetail(null);
      return;
    }
    let alive = true;
    setDetailLoading(true);
    invoke<PatternDetail>("pattern.show", { id: selectedId, includeTemplate: false })
      .then((res) => {
        if (!alive) return;
        setDetail(res);
        const slug = `${res.category}-${res.style}`.replace(/[^a-z0-9-]+/gi, "-").slice(0, 32);
        setNewKey(`fig-${slug}`);
        setNewTitle(res.title);
        setNewTone(res.defaultToneExamples[0] ?? "");
      })
      .catch((e: Error) => {
        if (alive) setError(e.message || "读取样板详情失败");
      })
      .finally(() => {
        if (alive) setDetailLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, selectedId]);

  if (!open) return null;

  async function handleCopyPrompt() {
    if (!detail) return;
    try {
      await navigator.clipboard.writeText(detail.prompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {}
  }

  async function handleInit(e: React.FormEvent) {
    e.preventDefault();
    if (!detail || !newKey.trim()) return;
    setCreating(true);
    setError("");
    try {
      await invoke("pattern.init", {
        id: detail.id,
        key: newKey.trim(),
        title: newTitle.trim() || detail.title,
        tone: newTone.trim() || detail.defaultToneExamples[0],
        ...(newChapter.trim() ? { chapter: newChapter.trim() } : {}),
      });
      onCreated({
        key: newKey.trim(),
        engine: detail.engine,
        title: newTitle.trim() || detail.title,
      });
      onClose();
    } catch (err: unknown) {
      setError((err as Error).message || "基于样板初始化失败");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div
      className="modal-backdrop pattern-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="三维科研绘图样板库"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pattern-modal">
        <header className="pattern-head">
          <div className="pattern-head-title">
            <BookOpen />
            <div>
              <h2>三维科研绘图样板库</h2>
              <p>
                写作场景 × 功能小类 × 表现风格 · 共 {catalog?.catalogTotal ?? 0} 组（提示词约束 + 可编辑骨架，吸收神韵自由创作）
              </p>
            </div>
          </div>
          <label className="search pattern-search">
            <Search />
            <input
              type="search"
              placeholder="搜场景、小类、风格或关键词（如：重点研发 展厅 / 芯片 微架构）"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <button type="button" className="icon" onClick={onClose} aria-label="关闭样板库">
            <X />
          </button>
        </header>

        <div className="pattern-filters">
          <div className="pattern-scene-tabs">
            <button
              type="button"
              className={!scene ? "is-active" : ""}
              onClick={() => setScene("")}
            >
              全部场景 ({catalog?.catalogTotal ?? 0})
            </button>
            {(catalog?.scenes ?? []).map((s) => (
              <button
                type="button"
                key={s.id}
                className={scene === s.id ? "is-active" : ""}
                title={s.description}
                onClick={() => setScene(scene === s.id ? "" : s.id)}
              >
                {s.shortLabel} ({s.count})
              </button>
            ))}
          </div>
          <div className="pattern-style-chips">
            <span className="pattern-chip-label">表现风格：</span>
            <button
              type="button"
              className={!style ? "is-active" : ""}
              onClick={() => setStyle("")}
            >
              全部
            </button>
            {(catalog?.styles ?? []).map((st) => (
              <button
                type="button"
                key={st.id}
                className={style === st.id ? "is-active" : ""}
                title={st.description}
                onClick={() => setStyle(style === st.id ? "" : st.id)}
              >
                {st.shortLabel}
              </button>
            ))}
            <span className="pattern-chip-sep" />
            <button
              type="button"
              className={engine === "drawio" ? "is-active" : ""}
              onClick={() => setEngine(engine === "drawio" ? "" : "drawio")}
            >
              <Layers />
              draw.io
            </button>
            <button
              type="button"
              className={engine === "matplotlib" ? "is-active" : ""}
              onClick={() => setEngine(engine === "matplotlib" ? "" : "matplotlib")}
            >
              <Code2 />
              matplotlib
            </button>
          </div>
        </div>

        {error && <div className="pattern-error">{error}</div>}

        <div className="pattern-body">
          <div className="pattern-grid-pane">
            {loading ? (
              <div className="pattern-empty">
                <LoaderCircle className="spin" />
                正在加载样板库...
              </div>
            ) : !filtered.length ? (
              <div className="pattern-empty">未匹配到样板，请放宽场景/风格或搜索关键词。</div>
            ) : (
              <div className="pattern-grid">
                {filtered.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    className={`pattern-card${selectedId === p.id ? " is-selected" : ""}`}
                    onClick={() => setSelectedId(p.id)}
                  >
                    <div className="pattern-thumb">
                      {p.previewDataUri ? (
                        <img src={p.previewDataUri} alt={p.title} />
                      ) : (
                        <div className="pattern-thumb-fallback">{p.styleLabel}</div>
                      )}
                      <span className={`pattern-engine-tag is-${p.engine}`}>
                        {p.engine === "matplotlib" ? "Python 图表" : "draw.io"}
                      </span>
                    </div>
                    <div className="pattern-card-meta">
                      <strong>{p.title}</strong>
                      <div className="pattern-pills">
                        <span>{p.categoryLabel}</span>
                        <span>{p.styleLabel}</span>
                      </div>
                      <p>{p.summary}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <aside className="pattern-detail-pane">
            <SideRailHandle />
            <div className="pattern-detail-scroll">
              {detailLoading ? (
                <div className="pattern-empty">
                  <LoaderCircle className="spin" />
                  读取样板约束与提示词...
                </div>
              ) : !detail ? (
                <div className="pattern-empty">点击左侧任意样板查看提示词、硬约束并一键派生。</div>
              ) : (
                <>
                  <div className="pattern-detail-head">
                    <span className="pattern-id-code">{detail.id}</span>
                    <h3>{detail.title}</h3>
                    <p>{detail.summary}</p>
                  </div>

                  <div className="pattern-reminder">
                    <Sparkles />
                    <span>{detail.creativeReminder}</span>
                  </div>

                  <div className="pattern-constraints-box">
                    <strong>可执行硬约束（自动叠加至 Check 门禁）</strong>
                    <div className="pattern-kv-grid">
                      <span>栏宽：{detail.constraints.targetWidthMm ?? 160} mm</span>
                      <span>最小字号：≥{detail.constraints.minRenderedFontPt ?? 7.5} pt</span>
                      <span>推荐主题：{detail.recommendedTheme}</span>
                      <span>图类：{detail.profile}</span>
                      <span>构图原型：{detail.layoutArchetype}</span>
                      <span>引擎：{detail.engine}</span>
                    </div>
                    {detail.recommendedPrimitives.length > 0 && (
                      <div className="pattern-prim-list">
                        推荐原语：{detail.recommendedPrimitives.join(" · ")}
                      </div>
                    )}
                  </div>

                  <div className="pattern-prompt-box">
                    <div className="pattern-prompt-head">
                      <strong>场景提示词与设计配方（prompt.md）</strong>
                      <button type="button" onClick={handleCopyPrompt}>
                        {copiedPrompt ? <Check /> : <Copy />}
                        {copiedPrompt ? "已复制提示词" : "复制提示词自由原创"}
                      </button>
                    </div>
                    <pre>{detail.prompt}</pre>
                  </div>

                  <form className="pattern-init-form" onSubmit={handleInit}>
                    <strong>基于此样板起步（起步后请按实际内容重构）</strong>
                    <label>
                      <span>图示标识（key）</span>
                      <input
                        required
                        value={newKey}
                        onChange={(e) => setNewKey(e.target.value)}
                        placeholder="例如 fig-2-1-overall"
                      />
                    </label>
                    <label>
                      <span>图示标题</span>
                      <input
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                      />
                    </label>
                    <label>
                      <span>一图一精灵基调（Tone）</span>
                      <textarea
                        rows={2}
                        value={newTone}
                        onChange={(e) => setNewTone(e.target.value)}
                      />
                    </label>
                    <label>
                      <span>所属章节（可选）</span>
                      <input
                        value={newChapter}
                        onChange={(e) => setNewChapter(e.target.value)}
                        placeholder="例如 第一部分·研究现状 / Ch.3 Method"
                      />
                    </label>
                    <button type="submit" className="primary" disabled={creating || !newKey.trim()}>
                      {creating ? <LoaderCircle className="spin" /> : <Wand2 />}
                      {detail.engine === "matplotlib"
                        ? "初始化 Python 定量图表工作区"
                        : "基于样板新建可编辑图示"}
                    </button>
                  </form>
                </>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
