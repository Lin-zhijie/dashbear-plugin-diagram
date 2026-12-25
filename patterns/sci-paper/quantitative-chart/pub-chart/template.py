#!/usr/bin/env python3
"""
DashBear 定量数据图样板：SCI 多子图定量性能对比脚本（matplotlib 300 DPI）
样板 ID：sci-paper/quantitative-chart/pub-chart
说明：数据与绘图分离——请将真实实验数据填入同目录 sources/data.json 后运行。
"""
import json
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

plt.rcParams.update({
    "font.sans-serif": ["Microsoft YaHei", "SimHei", "DejaVu Sans"],
    "axes.unicode_minus": False,
    "font.size": 9.5,
    "axes.spines.top": False,
    "axes.spines.right": False,
})

DEFAULT_DATA = {
    "title": "{{TITLE}}",
    "x": [1, 2, 4, 8, 16],
    "x_label": "并发规模 (×)",
    "series": [
        {"label": "Baseline-A", "y": [1.0, 1.7, 2.6, 3.4, 3.9], "color": "#64748B", "ls": "--", "marker": "o"},
        {"label": "Baseline-B", "y": [1.0, 1.9, 3.1, 4.4, 5.2], "color": "#0072B2", "ls": "-.", "marker": "s"},
        {"label": "Ours", "y": [1.0, 2.0, 3.8, 7.2, 13.6], "color": "#D55E00", "ls": "-", "marker": "^"},
    ],
    "bars": {
        "labels": ["Baseline-A", "Baseline-B", "Ours"],
        "values": [48.2, 31.6, 12.4],
        "errors": [3.1, 2.2, 0.8],
        "y_label": "P99 尾延迟 (μs)",
    },
}

def main():
    base = Path(__file__).resolve().parent
    data_path = base / "data.json"
    data = json.loads(data_path.read_text("utf-8")) if data_path.exists() else DEFAULT_DATA

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(7.1, 3.1), dpi=300)
    for s in data["series"]:
        ax1.plot(data["x"], s["y"], label=s["label"], color=s["color"],
                 linestyle=s["ls"], marker=s["marker"], linewidth=2.0, markersize=5.5)
    ax1.set_xlabel(data["x_label"])
    ax1.set_ylabel("相对吞吐加速比 (×)")
    ax1.set_title("(a) 扩展性对比", pad=8)
    ax1.grid(axis="y", linestyle=":", alpha=0.5)
    ax1.legend(frameon=False, loc="upper left")

    bars = data["bars"]
    idx = np.arange(len(bars["labels"]))
    bar_colors = ["#CBD5E1", "#64748B", "#0072B2"]
    rects = ax2.bar(idx, bars["values"], yerr=bars["errors"], capsize=3.5,
                    color=bar_colors[:len(idx)], edgecolor="#0F172A", linewidth=0.8, width=0.56)
    for rect, val in zip(rects, bars["values"]):
        ax2.text(rect.get_x() + rect.get_width() / 2, val + max(bars["errors"]) + 1.2,
                 f"{val:.1f}", ha="center", va="bottom", fontweight="bold")
    ax2.set_xticks(idx)
    ax2.set_xticklabels(bars["labels"])
    ax2.set_ylabel(bars["y_label"])
    ax2.set_title("(b) 尾延迟对比", pad=8)
    ax2.grid(axis="y", linestyle=":", alpha=0.5)

    fig.tight_layout()
    item_dir = base.parent
    (item_dir / "exports").mkdir(parents=True, exist_ok=True)
    fig.savefig(item_dir / "thumb.png", dpi=300)
    fig.savefig(item_dir / "exports" / "figure.svg")
    fig.savefig(item_dir / "exports" / "figure.pdf")

if __name__ == "__main__":
    main()
