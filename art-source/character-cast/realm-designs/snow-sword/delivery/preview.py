"""Build a compact chat preview from the captured game frames."""
import json
import subprocess
from pathlib import Path

import os
import platform
from PIL import Image, ImageDraw, ImageFont

here = Path(__file__).resolve().parent
scene = Path(os.environ.get("CAPTURE_OUTPUT", here.parent / "scene" / "final"))
out = Path(os.environ.get("PREVIEW_OUTPUT", here))
out.mkdir(parents=True, exist_ok=True)
traces = json.loads((scene / "trace.json").read_text())
font = ImageFont.truetype(os.getenv('CJK_FONT') or ("STHeiti Medium.ttc" if platform.system() == 'Darwin' else "NotoSansCJK-Regular.ttc"), 18)
detail = ImageFont.truetype(os.getenv('CJK_FONT') or ("STHeiti Light.ttc" if platform.system() == 'Darwin' else "NotoSansCJK-Regular.ttc"), 15)
players = []
for variant in ("base", "snow"):
    players.append(subprocess.Popen([
        "ffmpeg", "-v", "error", "-i", str(scene / (variant + "-walk.mp4")),
        "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"
    ], stdout=subprocess.PIPE))

frames = []
for location, poses in traces["base"].items():
    for number, pose in enumerate(poses):
        pair = Image.new("RGB", (864, 292), "#ecebe5")
        label = ImageDraw.Draw(pair)
        place = "引仙石阶" if location == "stairs" else "入竹桥"
        for index, (player, name) in enumerate(zip(players, ("练气", "金丹"))):
            rgb = player.stdout.read(1280 * 720 * 3)
            screen = Image.frombytes("RGB", (1280, 720), rgb)
            foot = pose["foot"]
            x = round(foot["x"]) - 108
            y = round(foot["y"]) - 85
            crop = screen.crop((x, y, x + 216, y + 128))
            pair.paste(crop.resize((432, 256), Image.Resampling.LANCZOS), (432 * index, 36))
            label.text((432 * index + 12, 7), name, font=font, fill="#262d28")
            label.text((432 * index + 260, 9), place + "  ·  局部 2×", font=detail, fill="#4c574e")
        if number == 16:
            pair.save(out / (location + "-detail.png"))
        frames.append(pair)
for proc in players:
    proc.stdout.close()
    if proc.wait() != 0:
        raise RuntimeError("Video decode failed")

# Keep the original 24 fps timing in integral WebP milliseconds.
durations = [round((i + 1) * 1000 / 24) - round(i * 1000 / 24) for i in range(len(frames))]
frames[0].save(out / "walk-preview.webp", save_all=True, append_images=frames[1:],
               duration=durations, loop=0, quality=83, method=4)
