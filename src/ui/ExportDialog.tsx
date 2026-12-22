import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  FolderOpen,
  LoaderCircle,
  X,
} from "lucide-react";
import { invoke, openFolder, type Row } from "./bridge";

export type ExportTarget = { row: Row; variant?: string } | { batch: Row[] };

const options = [
  { format: "svg", label: "矢量图", path: "exports/figure.svg" },
  { format: "pdf", label: "投稿文档", path: "exports/figure.pdf" },
  { format: "png", label: "高清位图", path: "thumb.png" },
];

export function ExportDialog({
  target,
  close,
  refresh,
}: {
  target: ExportTarget;
  close: () => void;
  refresh: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const batch = "batch" in target;
  const title = batch ? "批量导出" : target.variant ? "导出变体" : "导出图示";
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || result || !selected.length) return;
    setBusy(true);
    setError("");
    try {
      const { count } = await invoke<{ count?: number }>("diagram.render", {
        ...(batch
          ? { allStale: true }
          : { key: target.row.key, variant: target.variant }),
        formats: selected.join(","),
      });
      setResult(
        batch
          ? `已更新 ${count} 张图的导出件`
          : `已导出 ${selected.join("、").toUpperCase()}`,
      );
    } catch (e) {
      setError(String(e));
    } finally {
      // 批量任务中途失败时，也要显示已经写入的文件状态。
      await refresh().catch(() =>
        setError((prev) => prev || "请刷新画廊查看最新状态"),
      );
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="export-dialog"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <div className="rail">
          <h2>{title}</h2>
          <button
            type="button"
            aria-label="关闭导出"
            disabled={busy}
            onClick={close}
          >
            <X />
          </button>
        </div>
        <p>
          {batch
            ? "仅补齐工作区内缺失或过期的文件"
            : target.row.title + (target.variant ? " · " + target.variant : "")}
        </p>
        {result ? (
          <>
            <div role="status" className="actions">
              <CheckCircle2 />
              {result}
            </div>
            {!batch && (
              <p>
                diagrams/items/{target.row.key}/
                {target.variant && `variants/${target.variant}/`}
              </p>
            )}
          </>
        ) : (
          <fieldset aria-label="导出格式" disabled={busy}>
            {options.map(({ format, label, path }) => {
              const due = batch
                ? target.batch.filter(
                    (r) => r.missing.includes(path) || r.stale.includes(path),
                  ).length
                : undefined;
              return (
                <label key={format}>
                  <input
                    type="checkbox"
                    aria-label={format.toUpperCase()}
                    checked={selected.includes(format)}
                    disabled={due === 0}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? [...selected, format]
                          : selected.filter((f) => f !== format),
                      )
                    }
                  />
                  <b>{format.toUpperCase()}</b>
                  <small>{label}</small>
                  {batch && <small>{due} 张</small>}
                </label>
              );
            })}
          </fieldset>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          {result && !batch && (
            <button
              type="button"
              onClick={() =>
                openFolder(target.row.key).catch((e) => setError(String(e)))
              }
            >
              <FolderOpen />
              打开目录
            </button>
          )}
          <div className="space" />
          <button type="button" disabled={busy} onClick={close}>
            {result ? "完成" : "取消"}
          </button>
          {!result && (
            <button
              className="primary"
              type="submit"
              disabled={busy || !selected.length}
            >
              {busy ? <LoaderCircle className="spin" /> : <Download />}
              {busy ? "正在导出…" : "导出"}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
