#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

FF="${FFMPEG_BIN:-}"
if [ -z "$FF" ] && command -v ffmpeg >/dev/null 2>&1; then
  FF="$(command -v ffmpeg)"
fi
if [ -z "$FF" ]; then
  FF="$(node -e "try{console.log(require('ffmpeg-static'))}catch(e){}" 2>/dev/null || true)"
fi
if [ -z "$FF" ] || [ ! -x "$FF" ]; then
  echo "ffmpeg not found; keeping the committed assets/media/demo.mp4"
  exit 0
fi

"$FF" -y -loop 1 -i assets/media/pip-poster.png \
  -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=44100 \
  -t 8 \
  -vf "scale=540:960,zoompan=z='min(1+0.0007*on,1.16)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=540x960:fps=30,fade=t=in:st=0:d=0.5,fade=t=out:st=7.3:d=0.7,format=yuv420p" \
  -c:v libx264 -profile:v baseline -level 3.1 -pix_fmt yuv420p \
  -c:a aac -b:a 48k -shortest -movflags +faststart \
  assets/media/demo.mp4
