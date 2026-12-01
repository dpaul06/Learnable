#!/usr/bin/env python3
"""Pre-render the pictures of lesson P2.4 (Plotting with Matplotlib).

The source of truth is the lesson itself: this script reads every <PlotRunner> in
src/content/lessons/tools/plotting-with-matplotlib/index.mdx, runs its code with the same setup as the in-browser
runner (src/widgets/tools/PlotRunner.svelte: Agg backend, dpi 110, font size 12), and saves the current figure
as the PNG named in the runner's poster attribute under public/. Run from the repository root:

    python3 scripts/render-p2.4-figures.py
"""
import re
from pathlib import Path

import matplotlib

matplotlib.use("agg")
import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parent.parent
LESSON = ROOT / "src/content/lessons/tools/plotting-with-matplotlib/index.mdx"
text = LESSON.read_text()

pattern = re.compile(r'<PlotRunner[^>]*?poster="([^"]+)"[^>]*?width=\{(\d+)\}\s*height=\{(\d+)\}\s*code=\{`(.*?)`\}', re.S)
runners = pattern.findall(text)
assert len(runners) == len(re.findall(r"<PlotRunner", text)), "a PlotRunner did not match the pattern"

for poster, width, height, code in runners:
    matplotlib.rcParams.update({"figure.dpi": 110, "font.size": 12})
    plt.close("all")
    print("===", poster)
    exec(compile(code, poster, "exec"), {})
    out = ROOT / "public" / poster.lstrip("/")
    out.parent.mkdir(parents=True, exist_ok=True)
    plt.gcf().savefig(out, format="png")
    from matplotlib.image import imread

    h, w = imread(out).shape[:2]
    status = "ok" if (w, h) == (int(width), int(height)) else f"MISMATCH: lesson says {width}x{height}"
    print(f"saved {out.relative_to(ROOT)}: {w}x{h} px, {out.stat().st_size / 1024:.1f} KB ({status})")
