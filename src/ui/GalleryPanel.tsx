import React from "react";
import { SideRailHandle } from "@dashbear/ui-tokens/side-rail";
import { X } from "lucide-react";

export type GalleryTab = "categories" | "details";
const labels = { categories: "分类", details: "图示详情" };

export function GalleryPanel({
  open,
  tab,
  onTab,
  onClose,
  categories,
  children,
  hostInspector,
}: {
  open: boolean;
  tab: GalleryTab;
  onTab: (tab: GalleryTab) => void;
  onClose: () => void;
  categories: React.ReactNode;
  children: React.ReactNode;
  hostInspector: boolean;
}) {
  const closeLabel = tab === "details" ? "关闭详情" : "收起分类";
  function navigate(event: React.KeyboardEvent<HTMLButtonElement>) {
    let next: GalleryTab;
    switch (event.key) {
      case "Home":
        next = "categories";
        break;
      case "End":
        next = "details";
        break;
      case "ArrowLeft":
      case "ArrowRight":
        next = tab === "categories" ? "details" : "categories";
        break;
      default:
        return;
    }
    event.preventDefault();
    onTab(next);
    document.getElementById("gallery-tab-" + next)?.focus();
  }

  return (
    <div id="gallery-panel" className="gallery-panel" hidden={!open}>
      <SideRailHandle />
      <div className="gallery-panel-head">
        {hostInspector ? (
          <strong>分类</strong>
        ) : (
          <div role="tablist" aria-label="绘图侧栏">
            {(["categories", "details"] as const).map((id) => (
              <button
                key={id}
                id={"gallery-tab-" + id}
                role="tab"
                aria-controls={"gallery-pane-" + id}
                aria-selected={tab === id}
                tabIndex={tab === id ? 0 : -1}
                onKeyDown={navigate}
                onClick={() => onTab(id)}
              >
                {labels[id]}
              </button>
            ))}
          </div>
        )}
        <button
          className="icon"
          title="收起右栏"
          aria-label={closeLabel}
          onClick={onClose}
        >
          <X />
        </button>
      </div>
      <div
        className="gallery-pane"
        id="gallery-pane-categories"
        role={hostInspector ? undefined : "tabpanel"}
        aria-labelledby={hostInspector ? undefined : "gallery-tab-categories"}
        hidden={tab !== "categories"}
      >
        {categories}
      </div>
      {!hostInspector && (
        <div
          className="gallery-pane"
          id="gallery-pane-details"
          role="tabpanel"
          aria-labelledby="gallery-tab-details"
          hidden={tab !== "details"}
        >
          {children || (
            <div className="inspector-empty">
              <p>当前分类下没有图示</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
