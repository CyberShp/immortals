#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/.."
for stage in base snow; do
    if [ "$stage" = base ]; then stem=qi; else stem=gold; fi
    "${BLENDER:-blender}" -b --python-exit-code 1 -t 5 -P portrait-check/portrait.py -- "render/$stage-shared.glb" "portrait-check/$stem-full.png" --yaw 0 --size 1080 --samples 20 --target .077 -.017 .905 --height 1.8 --transform 'Khronos PBR Neutral' --exposure -1.55 --world .10 --full > "portrait-check/$stem-full.log" 2>&1
done
"${PYTHON:-python3}" portrait-check/pair.py full
