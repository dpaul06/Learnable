#!/usr/bin/env bash
# Render a Manim scene into web-ready loop files:
#   public/media/<name>/<name>.mp4   H.264, plays everywhere
#   public/media/<name>/<name>.webm  VP9, usually smaller
#   public/media/<name>/<name>.jpg   poster (a frame ~1.5 s before the end, when most
#                                    scenes show their finished state; override with POSTER_AT=<seconds>)
#
# Usage: scripts/render-animation.sh <scene-file.py> <SceneClass> <output-name> [quality]
#   quality: l (480p, fast drafts), m (720p, default for the site), h (1080p)
#
# Setup (once): python3 -m venv animations/.venv && animations/.venv/bin/pip install manim
set -euo pipefail

file="$1"; scene="$2"; name="$3"; q="${4:-m}"
root="$(cd "$(dirname "$0")/.." && pwd)"
manim="$root/animations/.venv/bin/manim"
out="$root/public/media/$name"
mkdir -p "$out"

# Some machines (e.g. with a conda-based Python) load an old fontconfig that breaks
# ManimPango. Preloading the system library fixes it; harmless elsewhere.
sysfc=/usr/lib/x86_64-linux-gnu/libfontconfig.so.1
if [[ -f "$sysfc" ]]; then export LD_PRELOAD="$sysfc${LD_PRELOAD:+:$LD_PRELOAD}"; fi

"$manim" render -q"$q" --fps 30 --disable_caching \
  --media_dir "$root/animations/media" -o "$name" "$root/$file" "$scene"

src="$(find "$root/animations/media/videos" -name "$name.mp4" -newer "$root/$file" | head -1)"
[[ -n "$src" ]] || src="$(find "$root/animations/media/videos" -name "$name.mp4" | head -1)"

# Web encodes: no audio, fast start, small files
ffmpeg -loglevel error -y -i "$src" -an -c:v libx264 -preset slow -crf 26 -pix_fmt yuv420p -movflags +faststart "$out/$name.mp4"
ffmpeg -loglevel error -y -i "$src" -an -c:v libvpx-vp9 -b:v 0 -crf 40 -row-mt 1 "$out/$name.webm"
if [[ -n "${POSTER_AT:-}" ]]; then seek=(-ss "$POSTER_AT"); else seek=(-sseof -1.5); fi
ffmpeg -loglevel error -y "${seek[@]}" -i "$src" -frames:v 1 -q:v 4 "$out/$name.jpg"

echo "Rendered to public/media/$name/:"
ls -l "$out" | awk 'NR>1 {printf "  %-28s %6.1f KB\n", $9, $5/1024}'
