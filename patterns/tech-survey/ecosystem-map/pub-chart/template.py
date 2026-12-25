#!/usr/bin/env python3
"""
DashBear 定量数据图样板：跨代/跨产品定量基准帕累托图（matplotlib 300 DPI）
样板 ID：tech-survey/ecosystem-map/pub-chart
说明：请将真实实验/调研数据写入同目录 sources/data.json，脚本自动输出 300 DPI PNG/SVG/PDF。
"""
import json
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

plt.rcParams.update({
    "font.sans-serif": ["Microsoft YaHei", "SimHei", "DejaVu Sans"],
    "axes.unicode_minus": False,
    "font.size": 10,
    "axes.spines.top": False,
    "axes.spines.right": False,
})

DEFAULT_DATA = {
    "title": "{{TITLE}}",
    "x_label": "链路速率 / 算力规模 (Gbps)",
    "y_label": "端到端有效吞吐率 (%)",
    "points": [
        {"name": "Gen-1 (2020)", "x": 100, "y": 54, "group": "Legacy"},
        {"name": "Gen-2 (2022)", "x": 200, "y": 66, "group": "Legacy"},
        {"name": "Gen-3 (2024)", "x": 400, "y": 78, "group": "Commercial"},
        {"name": "Target (Ours)", "x": 800, "y": 93, "group": "Ours"},
    ],
}

def main():
    base = Path(__file__).resolve().parent
    data_path = base / "data.json"
    data = json.loads(data_path.read_text("utf-8")) if data_path.exists() else DEFAULT_DATA
    fig, ax = plt.subplots(figsize=(6.8, 3.8), dpi=300)
    colors = {"Legacy": "#64748B", "Commercial": "#0072B2", "Ours": "#D55E00"}
    markers = {"Legacy": "o", "Commercial": "s", "Ours": "*"}

    xs, ys = [], []
    for pt in data["points"]:
        g = pt.get("group", "Legacy")
        ax.scatter(pt["x"], pt["y"], s=140 if g == "Ours" else 70, c=colors.get(g, "#334155"),
                   marker=markers.get(g, "o"), zorder=4, edgecolors="#0F172A", linewidths=0.8)
        ax.annotate(pt["name"], (pt["x"], pt["y"]), xytext=(6, 6), textcoords="offset points",
                    fontsize=9, fontweight="bold" if g == "Ours" else "normal")
        xs.append(pt["x"])
        ys.append(pt["y"])

    ax.plot(xs, ys, linestyle="--", color="#94A3B8", linewidth=1.2, zorder=2, label="演进前沿")
    ax.set_xscale("log", base=2)
    ax.set_xlabel(data["x_label"])
    ax.set_ylabel(data["y_label"])
    ax.grid(axis="y", linestyle=":", alpha=0.5)
    ax.legend(frameon=False, loc="lower right")
    fig.tight_layout()

    item_dir = base.parent
    (item_dir / "exports").mkdir(parents=True, exist_ok=True)
    fig.savefig(item_dir / "thumb.png", dpi=300)
    fig.savefig(item_dir / "exports" / "figure.svg")
    fig.savefig(item_dir / "exports" / "figure.pdf")

if __name__ == "__main__":
    main()
