#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/.."
for spec in '0 front' '90 side' '-90 left' '180 back'; do
    set -- $spec
    yaw=$1
    angle=$2
    for stage in base snow; do
        if [ "$stage" = base ]; then stem=qi; else stem=gold; fi
        size=500
        if [ "$angle" = front ]; then filename=$stem; size=800; else filename="$stem-$angle"; fi
        "${BLENDER:-blender}" -b --python-exit-code 1 -t 5 -P portrait-check/portrait.py -- "render/$stage-shared.glb" "portrait-check/$filename.png" --yaw "$yaw" --size "$size" --samples 20 --target .077 -.017 1.538 --height 1.8 --transform 'Khronos PBR Neutral' --exposure -1.55 --world .10 > "portrait-check/$filename.log" 2>&1
    done
    if [ "$angle" = front ]; then "${PYTHON:-python3}" portrait-check/pair.py; fi
done
"${PYTHON:-python3}" portrait-check/pair.py side
