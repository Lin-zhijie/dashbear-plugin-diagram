import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Save,
  CheckCircle2,
  AlertCircle,
  GitCompare,
} from "lucide-react";
import { embedded, invoke, reportPage, type Palette, type Row } from "./bridge";
import { observeEditor, registerEditor } from "./selection";
import { CompareDialog } from "./CompareDialog";
import { PalettePicker } from "./Figure";
const url =
  "./editor/index.html?embed=1&proto=json&configure=1&offline=1&spin=1&ui=min&lang=zh&plugins=0&noSaveBtn=0&noExitBtn=1";
const blank =
  '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel>';
type Draft = Pick<Row, "key" | "title" | "diagramType" | "palette"> &
  Partial<Row>;
export function Editor({
  draft,
  palette,
  palettes,
  change,
  close,
}: {
  draft: Draft;
  palette: Palette;
  palettes: Palette[];
  change: (next: Draft) => void;
  close: (saved?: string) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState("正在启动离线编辑器"),
    [busy, setBusy] = useState(true),
    [error, setError] = useState(false);
  const [stage, setStage] = useState("");
  const [compare, setCompare] = useState(false);
  const [revision, setRevision] = useState(draft.actualSha256);
  const [unsaved, setUnsaved] = useState(false);
  const [candidates, setCandidates] = useState<number>();
  const inspector = useRef<ReturnType<typeof observeEditor>>(undefined);
  const save = useRef(() => {});
  const dirty = useRef(false);
  const latest = useRef(draft);
  const canApply = () => !dirty.current && !inspector.current?.editing();
  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (revision)
        invoke<{ variants: string[] }>("variant.list", { key: draft.key })
          .then(({ variants }) => {
            if (active)
              setCandidates(
                variants.filter((v) => !/^backup-/i.test(v)).length,
              );
          })
          .catch(() => {
            if (active) setCandidates(undefined);
          });
    };
    if (embedded) refresh();
    window.addEventListener("gallery-refresh", refresh);
    return () => {
      active = false;
      window.removeEventListener("gallery-refresh", refresh);
    };
  }, [revision]);
  // configure 仅在初始化时注入。切换前只使用已持久化的快照，未保存时禁止重载。
  async function changePalette(id: string) {
    if (!canApply()) {
      setStatus("请先保存更改，再切换色板");
      return;
    }
    const snapshot = latest.current;
    setBusy(true);
    try {
      if (snapshot.actualSha256)
        await invoke("diagram.annotate", { key: snapshot.key, palette: id });
      if (!canApply()) {
        setStatus("有新更改，请保存后再切换");
        return;
      }
      change({ ...snapshot, palette: id });
    } catch (e) {
      setStatus(String(e));
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  function leave() {
    if (canApply() || confirm("尚有未保存更改，确认离开？"))
      close(latest.current.actualSha256);
  }
  useEffect(() => {
    // 同时校验窗口身份和精确来源。桌面协议的 origin 取浏览器实际注册值。
    const origin = location.origin;
    if (origin === "null") {
      setError(true);
      setStatus("当前来源不能安全连接编辑器");
      setBusy(false);
      return;
    }
    let expect = draft.actualSha256,
      queued = false,
      running = false,
      disposed = false,
      sequence = 0,
      capturedSequence = 0;
    let timer: number | undefined, watch: number | undefined;
    let observe: (() => ReturnType<typeof observeEditor>) | undefined;
    function report() {
      if (disposed) return;
      const unsaved = !expect || !canApply();
      setUnsaved(unsaved);
      if (!embedded) return;
      const detail = !expect
        ? "新图尚未保存，未引用画布"
        : unsaved
          ? `草稿修订 ${sequence}，仅引用已保存版本`
          : inspector.current
            ? "已保存版本"
            : "无法获取选区，仅引用已保存版本";
      reportPage(
        latest.current,
        detail,
        unsaved,
        unsaved ? undefined : inspector.current?.selection(latest.current.xml),
      );
    }
    report();
    let receivePreview: ((png?: string) => void) | undefined;
    const post = (v: object) =>
      frame.current?.contentWindow?.postMessage(JSON.stringify(v), origin);
    function problem(e: unknown) {
      if (disposed) return;
      clearTimeout(watch);
      running = false;
      setError(true);
      setBusy(false);
      setStatus(String(e));
    }
    function timeout() {
      clearTimeout(watch);
      watch = window.setTimeout(
        () => problem("等待编辑器超时，请检查构建资源"),
        30000,
      );
    }
    // 先保存 XML。预览使用当前编辑器，不启动命令行渲染器，也不更新导出记录。
    async function refreshPreview(digest: string) {
      const png = await new Promise<string | undefined>((resolve) => {
        receivePreview = resolve;
        watch = window.setTimeout(resolve, 6000);
        post({
          action: "export",
          format: "png",
          scale: 1,
          border: 6,
          background: "#ffffff",
          embedImages: true,
        });
      });
      clearTimeout(watch);
      receivePreview = undefined;
      if (!png || disposed || dirty.current) return false;
      await invoke("diagram.savePreview", {
        key: draft.key,
        expectSha256: digest,
        png,
      });
      return true;
    }
    function capture() {
      if (disposed) return;
      clearTimeout(timer);
      dirty.current = true;
      report();
      if (running) {
        queued = true;
        return;
      }
      running = true;
      capturedSequence = sequence;
      setBusy(true);
      setError(false);
      setStatus("正在保存…");
      timeout();
      post({ action: "export", format: "xml" });
    }
    save.current = capture;
    async function persist(d: { xml: string }) {
      clearTimeout(watch);
      const { key, title, diagramType } = draft;
      const seq = capturedSequence;
      const doc = new DOMParser().parseFromString(d.xml, "application/xml");
      if (
        doc.querySelector("parsererror") ||
        !doc.querySelector("mxGraphModel")
      )
        throw Error("编辑器未返回未压缩 XML");
      const result = await invoke<{ record: { contentSha256: string } }>(
        expect ? "diagram.save" : "diagram.new",
        expect
          ? { key, xml: d.xml, expectSha256: expect }
          : { key, title, diagramType, palette: palette.id, xml: d.xml },
      );
      expect = result.record.contentSha256;
      latest.current = { ...draft, actualSha256: expect, xml: d.xml };
      if (disposed) return;
      dirty.current = sequence !== seq || queued;
      setRevision(expect);
      report();
      let status = "已保存源图";
      if (!dirty.current) {
        post({ action: "status", message: "已保存", modified: false });
        setStatus("正在更新预览…");
        const updated = await refreshPreview(expect).catch(() => false);
        if (disposed) return;
        status = updated ? "已保存 · 预览已更新" : "已保存源图，预览未更新";
      }
      running = false;
      setBusy(false);
      setStatus(dirty.current ? "正在保存…" : status);
      if (queued) {
        queued = false;
        capture();
      }
    }
    function message(e: MessageEvent) {
      if (
        e.source !== frame.current?.contentWindow ||
        e.origin !== origin ||
        typeof e.data !== "string"
      )
        return;
      let d;
      try {
        d = JSON.parse(e.data);
      } catch {
        return;
      }
      if (d?.error) {
        if (receivePreview) {
          receivePreview();
          return;
        }
        problem(d.error);
        return;
      }
      switch (d?.event) {
        case "configure": {
          try {
            registerEditor(frame.current!.contentWindow!, (ui) => {
              observe = () => observeEditor(ui, report);
            });
          } catch {
            // 不支持本地插件回调的编辑器仍可使用保存与导出协议。
          }
          const colors = Object.values(palette.colors);
          const config = {
            compressXml: false,
            presetColors: colors.map((c) => c.slice(1)),
            defaultColorSchemes: [
              colors.map((fill, i) => ({
                fill,
                stroke: palette.colors.border,
                font: [0, 1, 3, 4, 6, 7].includes(i)
                  ? "#ffffff"
                  : palette.colors.text,
              })),
            ],
          };
          post({ action: "configure", config });
          setStage("configure");
          break;
        }
        case "init":
          post({
            action: "load",
            xml: draft.xml || blank,
            autosave: 1,
            title: draft.title,
          });
          setStage("init");
          break;
        case "load":
          clearTimeout(watch);
          inspector.current?.dispose();
          try {
            inspector.current = observe?.();
          } catch {
            inspector.current = undefined;
          }
          report();
          setStage("load");
          setStatus("离线编辑 · 自动保存");
          setBusy(false);
          break;
        case "autosave":
          sequence++;
          dirty.current = true;
          report();
          clearTimeout(timer);
          timer = window.setTimeout(capture, 750);
          break;
        case "save":
          capture();
          break;
        case "export":
          if (d.format === "png" && receivePreview) {
            receivePreview(d.xml === latest.current.xml ? d.data : undefined);
            break;
          }
          if (d.format === "xml" && running) void persist(d).catch(problem);
          break;
        case "exit":
          if (!running) leave();
      }
    }
    function before(e: BeforeUnloadEvent) {
      if (!canApply()) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    addEventListener("message", message);
    addEventListener("beforeunload", before);
    timeout();

    // min 主题在 1000px 起自动铺开两个悬浮面板，紧凑窗默认收起，保留工具栏开关。
    frame.current!.src =
      url + (frame.current!.clientWidth < 1300 ? "&sidebar=0&format=0" : "");
    return () => {
      disposed = true;
      inspector.current?.dispose();
      receivePreview?.();
      clearTimeout(timer);
      clearTimeout(watch);
      removeEventListener("message", message);
      removeEventListener("beforeunload", before);
    };
  }, []);
  return (
    <section className="editor">
      <header>
        <button
          aria-label="返回画廊"
          onClick={leave}
          disabled={busy && stage === "load"}
        >
          <ArrowLeft />
          <span>返回</span>
          <span>画廊</span>
        </button>
        <strong title={draft.title}>{draft.title}</strong>
        <span className={error ? "error" : "save-status"} role="status">
          {error ? <AlertCircle /> : <CheckCircle2 />}
          {status}
        </span>
        <PalettePicker
          label="编辑器色板"
          palettes={palettes}
          value={palette.id}
          change={changePalette}
          disabled={busy || stage !== "load"}
        />
        {revision && (
          <button onClick={() => setCompare(true)} disabled={stage !== "load"}>
            <GitCompare />
            对照变体{candidates ? ` · ${candidates}` : ""}
          </button>
        )}
        <button
          className="primary"
          onClick={() => save.current()}
          disabled={busy || stage !== "load"}
        >
          <Save />
          保存图示
        </button>
      </header>
      <iframe
        ref={frame}
        data-stage={stage}
        title="本地 draw.io 编辑器"
        allow="clipboard-read; clipboard-write"
      />
      {compare && (
        <CompareDialog
          id={draft.key}
          revision={revision}
          blocked={busy || unsaved}
          inspectionUnavailable={!inspector.current}
          canApply={canApply}
          close={() => setCompare(false)}
          adopted={(pair) => {
            setCompare(false);
            if (!canApply()) {
              setError(true);
              setStatus("主图已更新，画布有新更改，已保留当前草稿。");
              return;
            }
            change({
              ...latest.current,
              actualSha256: pair.variantSha256,
              xml: pair.xml,
            });
          }}
        />
      )}
    </section>
  );
}
