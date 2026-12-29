import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { invoke, type CheckGate, type CheckSummary } from "./bridge";
import { gateMeta } from "./Figure";

type CheckBrief = {
  gate: CheckGate;
  summary: CheckSummary;
};

type Pair = {
  xml: string;
  sourceXml: string;
  sourceSha256: string;
  variantSha256: string;
  baseSha256?: string;
  changed: boolean;
  sourceCheck?: CheckBrief;
  variantCheck?: CheckBrief;
};

function deltaText(before: number, after: number, lowerIsBetter = true) {
  const diff = Math.round((after - before) * 10) / 10;
  if (diff === 0) return { text: "±0", cls: "neutral" };
  const improved = lowerIsBetter ? diff < 0 : diff > 0;
  return {
    text: (diff > 0 ? "+" : "") + diff,
    cls: improved ? "better" : "worse",
  };
}

function CompareDiffBar({
  sourceCheck,
  variantCheck,
}: {
  sourceCheck?: CheckBrief;
  variantCheck?: CheckBrief;
}) {
  if (!sourceCheck || !variantCheck) return null;
  const s = sourceCheck.summary;
  const v = variantCheck.summary;
  const charsDiff = deltaText(s.totalEffChars, v.totalEffChars, true);
  const fillsDiff = deltaText(s.semanticFillCount, v.semanticFillCount, true);
  const overlapDiff = deltaText(s.trueOverlapCount, v.trueOverlapCount, true);
  const sGate = gateMeta[sourceCheck.gate];
  const vGate = gateMeta[variantCheck.gate];

  return (
    <div className="compare-diff" aria-label="量化指标对比">
      <span className="diff-item">
        门禁
        <em className={`gate-badge ${sGate.tone}`}>{sGate.label}</em>
        →
        <em className={`gate-badge ${vGate.tone}`}>{vGate.label}</em>
      </span>
      <span className="diff-item">
        总字数 <b>{Math.round(s.totalEffChars)}</b> → <b>{Math.round(v.totalEffChars)}</b>
        <i className={`delta ${charsDiff.cls}`}>({charsDiff.text})</i>
      </span>
      <span className="diff-item">
        实色填色 <b>{s.semanticFillCount}</b> → <b>{v.semanticFillCount}</b>
        <i className={`delta ${fillsDiff.cls}`}>({fillsDiff.text})</i>
      </span>
      <span className="diff-item">
        真实重叠 <b>{s.trueOverlapCount}</b> → <b>{v.trueOverlapCount}</b>
        <i className={`delta ${overlapDiff.cls}`}>({overlapDiff.text})</i>
      </span>
      <span className="diff-item">
        留白比 <b>{Math.round(s.whitespaceRatio * 100)}%</b> →{" "}
        <b>{Math.round(v.whitespaceRatio * 100)}%</b>
      </span>
    </div>
  );
}

// 仅在打开对照时加载两个离线只读视图。避免使用旧导出件或把 XML 插入宿主 DOM。
function View({ label, xml }: { label: string; xml: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState("正在加载…");
  useEffect(() => {
    const fail = () => setStatus("无法预览，请检查源图");
    const timer = setTimeout(fail, 30000);
    function message(e: MessageEvent) {
      const peer = frame.current?.contentWindow;
      if (
        !peer ||
        e.source !== peer ||
        e.origin !== location.origin ||
        typeof e.data !== "string"
      )
        return;
      let data;
      try {
        data = JSON.parse(e.data);
      } catch {
        return;
      }
      if (data?.event === "init")
        peer.postMessage(
          JSON.stringify({ action: "load", xml, autosave: 0 }),
          location.origin,
        );
      if (data?.event === "load" || data?.error) {
        clearTimeout(timer);
        if (data?.error) fail();
        else setStatus("");
      }
    }
    addEventListener("message", message);
    frame.current!.src =
      "./editor/index.html?embed=1&proto=json&offline=1&lang=zh&plugins=0&chrome=0&edit=0&nav=1";
    return () => {
      clearTimeout(timer);
      removeEventListener("message", message);
    };
  }, [xml]);
  return (
    <section>
      <h3>
        {label} <small>{status}</small>
      </h3>
      <iframe title={label} ref={frame} />
    </section>
  );
}

export function CompareDialog({
  id,
  name,
  revision,
  blocked,
  inspectionUnavailable,
  onVariant,
  canApply,
  close,
  adopted,
}: {
  id: string;
  name?: string;
  revision?: string;
  blocked: boolean;
  inspectionUnavailable?: boolean;
  onVariant?: (variant: string) => void;
  canApply?: () => boolean;
  close: () => void;
  adopted: (pair: Pair) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [variants, setVariants] = useState<string[]>(name ? [name] : []);
  const [variant, setVariant] = useState(name ?? "");
  const [pair, setPair] = useState<Pair>();
  useEffect(() => {
    onVariant?.(variant);
    return () => onVariant?.("");
  }, [onVariant, variant]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    let active = true;
    if (!name) {
      invoke<{ variants: string[] }>("variant.list", { key: id })
        .then(({ variants }) => {
          if (!active) return;
          setVariants(variants);
          setVariant(
            variants.find((v) => !/^backup-/i.test(v)) ?? variants[0] ?? "",
          );
          if (!variants.length)
            setError("还没有变体。候选保存后可在这里对照。");
        })
        .catch((e) => {
          if (active) setError(String(e));
        });
    }
    return () => {
      active = false;
      element.close();
    };
  }, [id, name]);
  useEffect(() => {
    if (!variant) return;
    let active = true;
    setError("");
    invoke<Pair>("diagram.compare", { key: id, name: variant })
      .then((result) => {
        if (active) setPair(result);
      })
      .catch((e) => {
        if (active) setError(String(e));
      });
    return () => {
      active = false;
    };
  }, [id, variant]);

  function reason(p: Pair) {
    if (blocked) return "还有更改未保存或正在处理，仅可对照已保存版本。";
    if (inspectionUnavailable)
      return "无法核对画布状态，请保存后从画廊详情采用。";
    if (p.changed) return "变体已被外部修改，无法核实来源。";
    if (revision !== p.sourceSha256)
      return "磁盘上的主图已变化，请重新打开图示。";
    if (p.baseSha256 && p.baseSha256 !== revision)
      return "候选基于旧版，仅供对照。请按最新主图重新生成。";
    if (p.variantSha256 === revision) return "该变体与主图完全相同。";
    if (!name && !p.baseSha256)
      return "请从画廊详情手动恢复备份或未标明来源的变体。";
    return "";
  }
  async function apply() {
    if (!pair || saving || reason(pair)) return;
    if (
      !pair.baseSha256 &&
      !confirm("未记录来源版本，确定要用此变体恢复主图？原主图将先备份。")
    )
      return;
    if (canApply && !canApply()) {
      setError("画布有新更改，请保存后重新对照。");
      return;
    }
    setSaving(true);
    try {
      await invoke("diagram.adopt", {
        key: id,
        name: variant,
        expectSha256: pair.sourceSha256,
        variantSha256: pair.variantSha256,
      });
      adopted(pair);
    } catch (e) {
      setSaving(false);
      setError(String(e));
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-label="对照变体"
      className="compare"
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) close();
      }}
    >
      <div className="rail">
        <h2>对照变体</h2>
        {variant &&
          (name ? (
            <b>{variant}</b>
          ) : (
            <select
              aria-label="选择变体"
              disabled={saving}
              value={variant}
              onChange={(e) => {
                if (e.target.value === variant) return;
                setPair(undefined);
                setVariant(e.target.value);
              }}
            >
              {variants.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          ))}
        <div className="space" />
        <button aria-label="关闭对照" onClick={close} disabled={saving}>
          <X />
        </button>
      </div>
      {pair ? (
        <>
          <div className="pair">
            <View
              label={"已保存主图 · " + pair.sourceSha256.slice(0, 10)}
              xml={pair.sourceXml}
            />
            <View
              label={"变体 · " + pair.variantSha256.slice(0, 10)}
              xml={pair.xml}
            />
          </div>
          <CompareDiffBar
            sourceCheck={pair.sourceCheck}
            variantCheck={pair.variantCheck}
          />
          <div className="actions">
            <p title={pair.baseSha256}>
              来源版本 {pair.baseSha256?.slice(0, 10) ?? "未知"}
            </p>
            <p>{reason(pair) || "采用后会备份当前主图。"}</p>
            <div className="space" />
            <button
              className="primary"
              disabled={saving || !!reason(pair)}
              onClick={apply}
            >
              {saving ? "正在采用…" : "备份并采用"}
            </button>
          </div>
        </>
      ) : (
        !error && <p>正在读取变体…</p>
      )}
      {error && <p role="alert">{error}</p>}
    </dialog>
  );
}
