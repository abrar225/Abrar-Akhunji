#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OUT_DIR="${SCRIPT_DIR}/out"
DEST_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)/public/assets/desk-room"

mkdir -p "${DEST_DIR}"

for img in projA projB unlit; do
  if [[ -f "${OUT_DIR}/${img}.png" ]]; then
    cwebp -quiet -q 92 "${OUT_DIR}/${img}.png" -o "${DEST_DIR}/${img}.webp"
  fi
done

if [[ -f "${OUT_DIR}/room.glb" ]]; then
  cp "${OUT_DIR}/room.glb" "${DEST_DIR}/room.glb"
fi

if [[ -f "${OUT_DIR}/room.json" ]]; then
  cp "${OUT_DIR}/room.json" "${DEST_DIR}/room.json"
fi

if [[ -d "${OUT_DIR}/frames" ]]; then
  ffmpeg -y -framerate 24 -i "${OUT_DIR}/frames/frame_%03d.png" \
    -frames:v 48 -c:v libx264 -pix_fmt yuv420p -movflags +faststart -crf 17 -an \
    "${DEST_DIR}/push-in.mp4"
  ffmpeg -y -framerate 24 -i "${OUT_DIR}/frames/frame_%03d.png" \
    -vf reverse -frames:v 48 -c:v libx264 -pix_fmt yuv420p -movflags +faststart -crf 17 -an \
    "${DEST_DIR}/pull-back.mp4"
fi

ls -lh "${DEST_DIR}"
