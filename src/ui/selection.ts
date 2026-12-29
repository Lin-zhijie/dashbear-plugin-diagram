// 固定版本 draw.io 的本地插件回调。离线模式不会自动注册，保持远程插件关闭。
type Events = {
  addListener(event: string, fn: () => void): void;
  removeListener(fn: () => void): void;
};
type Cell = {
  id: string;
  edge?: boolean;
  vertex?: boolean;
};
type EditorUI = {
  editor: Events & {
    graph: Events & {
      getSelectionModel(): Events;
      getSelectionCells(): Cell[];
      isEditing(): boolean;
    };
  };
  currentPage?: { getId(): string };
  pages?: { getId(): string }[];
};
type DrawWindow = Window & {
  App?: { initPluginCallback(): void };
  Draw?: { loadPlugin(fn: (ui: EditorUI) => void): void };
};

export function registerEditor(peer: Window, init: (ui: EditorUI) => void) {
  const win: DrawWindow = peer;
  win.App?.initPluginCallback?.();
  win.Draw?.loadPlugin?.(init);
}

function text(value: string | null) {
  return (value ?? "")
    .slice(0, 512)
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
}

export function observeEditor(ui: EditorUI, update: () => void) {
  const graph = ui.editor.graph;
  const model = graph.getSelectionModel();
  let saved = "";
  let doc: Document;
  // draw.io 结束标签编辑时先触发事件，再更新图模型并发 autosave。
  const stopped = () => setTimeout(update, 0);
  model.addListener("change", update);
  ui.editor.addListener("pageSelected", update);
  graph.addListener("editingStarted", update);
  graph.addListener("editingStopped", stopped);
  return {
    editing: () => graph.isEditing(),
    location(unsaved: boolean) {
      const index = ui.pages?.findIndex(p => p.getId() === ui.currentPage?.getId()) ?? -1;
      const page = index >= 0 ? `画布第 ${index + 1} 页` : "画布";
      if (unsaved) return page;
      const cells = graph.getSelectionCells();
      if (!cells.length) return page;
      const first = cells[0];
      if (cells.length === 1 && first && /^[\w.-]{1,48}$/.test(first.id))
        return `${page} · ${first.edge ? "连线" : "节点"} ${first.id}`;
      return `${page} · 选中 ${cells.length} 项`;
    },
    selection(xml?: string) {
      const cells = graph.getSelectionCells().filter((c) => c.edge || c.vertex);
      if (!cells.length || !xml) return;
      // 画布只提供选中 ID。文字、端点和页名始终来自已保存快照，避免 autosave 消息在途时带出草稿。
      if (xml !== saved) {
        saved = xml;
        doc = new DOMParser().parseFromString(xml, "application/xml");
      }
      const pages = doc.querySelectorAll("diagram");
      const page =
        pages.length === 1
          ? pages[0]
          : Array.from(pages).find((p) => p.id === ui.currentPage?.getId());
      if (pages.length && !page) return;
      const lines: string[] = [];
      for (const c of cells.slice(0, 12)) {
        const entry = (page ?? doc).querySelector(`[id="${CSS.escape(c.id)}"]`);
        const cell =
          entry?.tagName === "mxCell" ? entry : entry?.querySelector("mxCell");
        if (!cell) continue;
        const type =
          cell.getAttribute("edge") === "1"
            ? `连线 ${text(cell.getAttribute("source"))} → ${text(cell.getAttribute("target"))}`
            : "节点";
        const label =
          entry?.getAttribute("label") ?? cell.getAttribute("value");
        lines.push(`${type} [${text(c.id)}] ${text(label)}`.trim());
      }
      if (!lines.length) return;
      if (page)
        lines.unshift(
          `页 ${text(page.getAttribute("name"))} [${text(page.id)}]`,
        );
      if (cells.length > 12)
        lines.push(`仅列出所选 ${cells.length} 项中的前 12 项`);
      return lines.join("\n");
    },
    dispose() {
      model.removeListener(update);
      ui.editor.removeListener(update);
      graph.removeListener(update);
      graph.removeListener(stopped);
    },
  };
}
