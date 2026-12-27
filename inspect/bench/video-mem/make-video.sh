#!/bin/bash
set -e
out="${1:?usage: make-video.sh <site>/static/clip.mp4}"
tmp="$(mktemp -d)"
ffmpeg -loglevel error -y -f lavfi -i "nullsrc=s=1280x720:r=30,geq=random(1)*255:128:128" -t 2 -c:v libx264 -preset ultrafast -b:v 40M -minrate 40M -maxrate 40M -bufsize 40M -pix_fmt yuv420p "$tmp/seg.mp4"
for i in $(seq 52); do echo "file seg.mp4"; done > "$tmp/list.txt"
ffmpeg -loglevel error -y -f concat -i "$tmp/list.txt" -c copy -movflags +faststart "$out"
rm -r "$tmp"
ls -l "$out"
