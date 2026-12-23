#!/usr/bin/env python3
"""Manuscript data figures (Fig 4: KB corpus by category; Fig 5: steward campaign).
Reads verified metrics from scripts/manuscript-data.json. English-only labels."""
import json
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.dates as mdates
from matplotlib.ticker import FuncFormatter
import os
from datetime import datetime

R = "/home/z/my-project"
OUT = os.path.join(R, "docs", "research", "figures")
os.makedirs(OUT, exist_ok=True)

with open(os.path.join(R, "scripts", "manuscript-data.json")) as fh:
    D = json.load(fh)

# Global style (charts skill: matplotlib.md init block, English document)
plt.rcParams.update({
    "font.sans-serif": ["DejaVu Sans"],
    "axes.unicode_minus": False,
    "figure.facecolor": "#FFFFFF",
    "axes.facecolor": "#FFFFFF",
    "axes.edgecolor": "#E5E7EB",
    "axes.linewidth": 0.8,
    "axes.spines.top": False,
    "axes.spines.right": False,
    "axes.grid": False,
    "xtick.major.size": 0,
    "ytick.major.size": 0,
    "xtick.labelsize": 9,
    "ytick.labelsize": 9,
    "axes.labelsize": 10,
    "legend.frameon": False,
    "legend.fontsize": 9,
    "figure.dpi": 300,
    "savefig.dpi": 300,
    "savefig.bbox": "tight",
    "savefig.facecolor": "#FFFFFF",
    "savefig.pad_inches": 0.3,
})
G900, G700, G500, G400, G200 = "#111827", "#374151", "#6B7280", "#9CA3AF", "#E5E7EB"
ACC = "#0077BB"   # colorblind-safe blue
ACC2 = "#009988"  # colorblind-safe teal

# ── Fig 4: Knowledge corpus by category (horizontal ranking bar) ──
cats = {k: v for k, v in D["kb"]["categories"].items() if k not in ("(root)", "_reports")}
pairs = sorted(cats.items(), key=lambda kv: kv[1])  # ascending for barh
labels = [k.replace("-", " ").title() for k, _ in pairs]
values = [v for _, v in pairs]
n = len(labels)

fig, ax = plt.subplots(figsize=(6.4, max(4.2, n * 0.30)))
top_n = 3
colors = [G200] * n
for i in range(n - top_n, n):
    colors[i] = ACC
bars = ax.barh(range(n), values, color=colors, height=0.62, zorder=3,
               edgecolor="white", linewidth=0.4)
for i, (bar, val) in enumerate(zip(bars, values)):
    is_top = i >= n - top_n
    ax.text(bar.get_width() + max(values) * 0.012, bar.get_y() + bar.get_height() / 2,
            f"{val}", va="center", fontsize=7.5,
            color=G900 if is_top else G400,
            fontweight="bold" if is_top else "normal")
ax.set_yticks(range(n))
ax.set_yticklabels(labels, fontsize=8)
ax.set_xlim(0, max(values) * 1.12)
ax.spines["bottom"].set_visible(False)
ax.xaxis.set_visible(False)
ax.set_title("Documents per knowledge category (n = %d markdown files)" % D["kb"]["total_md"],
             loc="left", fontsize=9.5, fontweight="bold", color=G900, pad=10)
fig.savefig(os.path.join(OUT, "fig4-corpus-distribution.png"), dpi=300,
            facecolor="white", bbox_inches="tight")
plt.close(fig)
print("fig4 saved")

# ── Fig 5: Steward campaign — cumulative words & sources over time ──
series = D["run_series"]
dates = [datetime.fromisoformat(s["startedAt"].replace("Z", "+00:00")) for s in series]
cum_words = [s["cumWords"] for s in series]
cum_sources = [s["cumSources"] for s in series]

fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(6.3, 2.9), sharex=True,
                               constrained_layout=True)

ax1.plot(dates, cum_words, color=ACC, linewidth=2.2, marker="o", markersize=3.5,
         markerfacecolor="white", markeredgewidth=1.4, markeredgecolor=ACC, zorder=3)
ax1.fill_between(dates, 0, cum_words, alpha=0.06, color=ACC)
ax1.set_ylabel("Cumulative net words added", fontsize=8, color=G700)
ax1.yaxis.set_major_formatter(FuncFormatter(lambda v, p: f"{v:,.0f}"))
ax1.set_title("Corpus growth (net words, +{:,} total)".format(cum_words[-1]),
              loc="left", fontsize=9, fontweight="bold", color=G900)
ax1.spines["top"].set_visible(False)
ax1.spines["right"].set_visible(False)
ax1.yaxis.grid(True, alpha=0.08, color="#D1D5DB")
ax1.set_axisbelow(True)

ax2.plot(dates, cum_sources, color=ACC2, linewidth=2.2, marker="s", markersize=3.5,
         markerfacecolor="white", markeredgewidth=1.4, markeredgecolor=ACC2, zorder=3)
ax2.fill_between(dates, 0, cum_sources, alpha=0.06, color=ACC2)
ax2.set_ylabel("Cumulative sources cited", fontsize=8, color=G700)
ax2.set_title("Fresh evidence intake ({:,} sources total)".format(cum_sources[-1]),
              loc="left", fontsize=9, fontweight="bold", color=G900)
ax2.spines["top"].set_visible(False)
ax2.spines["right"].set_visible(False)
ax2.yaxis.grid(True, alpha=0.08, color="#D1D5DB")
ax2.set_axisbelow(True)

for ax in (ax1, ax2):
    ax.xaxis.set_major_locator(mdates.DayLocator(interval=2))
    ax.xaxis.set_major_formatter(mdates.DateFormatter("%b %d"))
    ax.tick_params(axis="x", labelrotation=0, labelsize=7)
    ax.tick_params(axis="y", labelsize=7.5)

fig.savefig(os.path.join(OUT, "fig5-steward-campaign.png"), dpi=300,
            facecolor="white", bbox_inches="tight")
plt.close(fig)
print("fig5 saved")
