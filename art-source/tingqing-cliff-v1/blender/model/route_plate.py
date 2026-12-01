"""Annotate the rendered north-up Blender camera using its pixel projections.

Run with system Python and Pillow, e.g. python route_plate.py --dir renders.
"""

import argparse
import json
import math
from pathlib import Path
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFont

CREAM = "#f4f0e6"
INK = "#222d29"
MUTED = "#53635a"
RULE = "#c7cab9"
DEEP = "#213c34"
TEXT_OVER_IMAGE = "#fff5df"
ROUTES = {"approach": "#e9c279", "left": "#f29379", "straight": "#81e0d0"}
NAMES = {
    "gate": "玉磬山门",
    "maple": "丹枫前庭",
    "fork": "东桥头石坪",
    "council": "问衡堂",
    "bamboo": "修竹院",
    "north": "北崖静室",
}
FONT_ROOT = Path("/usr/share/fonts/opentype/noto")


@lru_cache(None)
def font(size, kind="sans"):
    serif = kind.startswith("serif")
    bold = kind.endswith("bold")
    style = ("NotoSerifCJK" if serif else "NotoSansCJK") + (
        "-Bold.ttc" if bold else "-Regular.ttc"
    )
    for f, i in [
        (FONT_ROOT / style, 2),
        (Path("/System/Library/Fonts/PingFang.ttc"), 0),
        (
            Path(
                "C:/Windows/Fonts/msyhbd.ttc" if bold else "C:/Windows/Fonts/msyh.ttc"
            ),
            0,
        ),
        (Path("C:/Windows/Fonts/simsun.ttc"), 0),
    ]:
        if f.is_file():
            return ImageFont.truetype(str(f), size, index=i)
    raise RuntimeError(
        "Install Noto CJK or a system Simplified Chinese font to render the route plate."
    )


def label(draw, at, s, size, color=INK, kind="sans", anchor="lm"):
    draw.text(at, s, font=font(size, kind), fill=color, anchor=anchor)


def arrow_route(draw, points, color, scale=1):
    """Colored centreline with a thin casing and occasional small travel arrows."""
    if len(points) < 2:
        return

    def w(n):
        return max(1, round(n * scale))

    draw.line(points, fill=(37, 48, 43, 175), width=w(7.5), joint="curve")
    draw.line(points, fill=color, width=w(3.8), joint="curve")
    lengths = [math.dist(a, b) for a, b in zip(points, points[1:])]
    whole = sum(lengths)
    spacing = max(90 * scale, whole / 5)
    d = 0.56 * spacing
    while d < whole - 14 * scale:
        left = d
        for a, b, seg in zip(points, points[1:], lengths):
            if seg <= 0.01:
                continue
            if left <= seg:
                t = left / seg
                dx = (b[0] - a[0]) / seg
                dy = (b[1] - a[1]) / seg
                x = a[0] + t * (b[0] - a[0])
                y = a[1] + t * (b[1] - a[1])
                tri = [
                    (x + 6 * scale * dx, y + 6 * scale * dy),
                    (
                        x - 6 * scale * dx + 4.6 * scale * dy,
                        y - 6 * scale * dy - 4.6 * scale * dx,
                    ),
                    (
                        x - 6 * scale * dx - 4.6 * scale * dy,
                        y - 6 * scale * dy + 4.6 * scale * dx,
                    ),
                ]
                draw.polygon(tri, fill=color, outline=(36, 52, 47, 200))
                break
            left -= seg
        d += spacing


def schematic_overlay(raw, data, rect, inner_size):
    # For the inset the crop may extend beyond a frame edge. Clamp the box without stretching.
    x0, y0, x1, y1 = rect
    w, h = inner_size
    sx = w / (x1 - x0)
    sy = h / (y1 - y0)
    im = raw.transform(
        (w, h), Image.Transform.EXTENT, rect, Image.Resampling.BICUBIC
    ).convert("RGBA")
    tr = lambda p: ((p[0] - x0) * sx, (p[1] - y0) * sy)
    layers = Image.new("RGBA", im.size, (0, 0, 0, 0))
    ld = ImageDraw.Draw(layers)
    for key, color in ROUTES.items():
        arrow_route(ld, [tr(p) for p in data["routes"][key]], color, 1.14)
    return Image.alpha_composite(im, layers).convert("RGB"), tr


def make_plate(folder):
    raw = Image.open(folder / "top.png").convert("RGB")
    W, H = raw.size
    source = json.loads((folder / "projections.json").read_text(encoding="utf-8"))[
        "top"
    ]
    sw, sh = source["size"]
    # Projections may have been taken at full camera resolution before a render percentage override.
    cv = lambda p: (float(p[0]) * W / sw, float(p[1]) * H / sh)
    data = {
        "points": {k: cv(p) for k, p in source["points"].items()},
        "routes": {k: [cv(p) for p in pts] for k, pts in source["routes"].items()},
    }
    margin = 48
    gap = 32
    rail = 402
    main = 1280
    total_width = 2 * margin + main + rail + gap
    header = 137
    # Preserve source aspect. Surplus frame edges may be removed only well outside all projected landmarks.
    projected = list(data["points"].values()) + [
        p for route in data["routes"].values() for p in route
    ]
    xs, ys = zip(*projected)
    xl, xr = min(xs), max(xs)
    yt, yb = min(ys), max(ys)
    aw = xr - xl
    ah = yb - yt
    ratio = 1.20
    cw = min(W, max(aw * 1.52, ah * 1.25 * ratio))
    ch = cw / ratio
    if ch > H:
        ch = H
        cw = H * ratio
    # With an especially broad study, include the full width of all route nodes and extents.
    cw = max(min(W, aw * 1.35), cw)
    ch = max(min(H, ah * 1.22), ch)
    centre = ((xl + xr) / 2, (yt + yb) / 2)
    x0 = min(max(centre[0] - cw / 2, 0), W - cw)
    y0 = min(max(centre[1] - ch / 2, 0), H - ch)
    rect = (x0, y0, x0 + cw, y0 + ch)
    mh = round(main * ch / cw)
    total_height = header + max(mh, 895) + 79
    canvas = Image.new("RGB", (total_width, total_height), CREAM)
    d = ImageDraw.Draw(canvas)
    d.rectangle((0, 0, total_width, 6), fill=DEEP)
    label(d, (margin, 60), "听磬崖 · 问衡山庭", 50, DEEP, "serif-bold")
    label(d, (margin + 2, 108), "山门至东桥头的三维步行总图", 23, MUTED)
    label(d, (total_width - margin, 59), "首期三维灰盒", 26, DEEP, "serif-bold", "rm")
    label(
        d, (total_width - margin, 106), "正交俯视  /  北向上", 19, MUTED, "sans", "rm"
    )
    mainim, tr = schematic_overlay(raw, data, rect, (main, mh))
    ld = ImageDraw.Draw(mainim, "RGBA")
    points = {k: tr(p) for k, p in data["points"].items()}
    polyline_points = [tr(p) for route in data["routes"].values() for p in route]
    # Minimise label conflicts with built geometry, leaders, previously labelled features, and the coloured routes.
    preferences = {
        "gate": [(-1, 0), (1, 0), (-1, -1)],
        "maple": [(-1, 0), (-1, 1), (-1, -1)],
        "fork": [(1, -1), (-1, 1), (1, 1)],
        "council": [(-1, 0), (-1, -1), (1, -1)],
        "bamboo": [(1, 0), (1, -1), (1, 1)],
        "north": [(-1, 0), (1, 0), (1, -1)],
    }
    occupied = []
    group = list(NAMES)

    def intersects(a, b):
        return a[0] < b[2] and a[2] > b[0] and a[1] < b[3] and a[3] > b[1]

    def inside(p, b, pad=0):
        return b[0] - pad <= p[0] <= b[2] + pad and b[1] - pad <= p[1] <= b[3] + pad

    for key in group:
        if key not in points:
            continue
        px, py = points[key]
        name = NAMES[key]
        width = round(font(24, "sans-bold").getlength(name)) + 24
        hh = 39
        options = []
        for j, (dx, dy) in enumerate(preferences[key]):
            for reach in (36, 68, 99):
                edge_x = px + dx * reach
                cy = py + dy * (0.62 * reach + 10)
                lx = edge_x if dx > 0 else edge_x - width
                lx = max(11, min(lx, main - width - 11))
                cy = max(27, min(cy, mh - 27))
                bb = (lx, cy - hh / 2, lx + width, cy + hh / 2)
                cost = (
                    j * 5
                    + reach * 0.08
                    + 250 * sum(intersects(bb, b) for b in occupied)
                    + 8 * sum(inside(p, bb, 6) for p in polyline_points)
                    + 35 * sum(inside(pt, bb, 15) for pt in points.values())
                )
                options.append((cost, lx, cy, dx, bb))
        _, lx, cy, dx, bb = min(options, key=lambda x: x[0])
        occupied.append(bb)
        tip_x = bb[0] if dx > 0 else bb[2]
        join = (tip_x - 8 * dx, cy)
        ld.line([(px, py), join, (tip_x, cy)], fill=(36, 50, 43, 205), width=4)
        ld.line([(px, py), join, (tip_x, cy)], fill=(243, 236, 211, 245), width=2)
        if key == "fork":
            ld.ellipse((px - 8, py - 8, px + 8, py + 8), outline="#fff2cb", width=3)
            ld.ellipse((px - 2, py - 2, px + 2, py + 2), fill=TEXT_OVER_IMAGE)
        else:
            ld.ellipse(
                (px - 3.5, py - 3.5, px + 3.5, py + 3.5),
                fill=TEXT_OVER_IMAGE,
                outline=DEEP,
                width=1,
            )
        ld.rounded_rectangle(
            bb, radius=4, fill=(28, 47, 40, 226), outline=(190, 200, 177, 220), width=1
        )
        label(ld, (lx + 12, cy - 0.5), name, 24, TEXT_OVER_IMAGE, "sans-bold")
    # Map scale comes from two projected landmarks with known metric separation in world.json.
    if "fork" in points and "gate" in points:
        px10 = (
            10
            * math.dist(points["gate"], points["fork"])
            / (0.05 * math.hypot(2620 - 1950, 1588 - 2840))
        )
        bar_x = main - 25 - px10
        bar_y = mh - 31
        ld.rounded_rectangle(
            (bar_x - 9, bar_y - 26, main - 14, bar_y + 10),
            radius=3,
            fill=(28, 47, 40, 191),
        )
        ld.line((bar_x, bar_y, bar_x + px10, bar_y), fill=TEXT_OVER_IMAGE, width=3)
        for sx in (bar_x, bar_x + px10 / 2, bar_x + px10):
            ld.line((sx, bar_y - 5, sx, bar_y + 2), fill=TEXT_OVER_IMAGE, width=2)
        label(
            ld,
            (bar_x + px10 / 2, bar_y - 14),
            "10 m",
            15,
            TEXT_OVER_IMAGE,
            "sans",
            "mm",
        )
    canvas.paste(mainim, (margin, header))
    rx = margin + main + gap
    ry = header
    d.line((rx - 16, ry, rx - 16, total_height - 66), fill=RULE, width=1)
    label(d, (rx, ry + 15), "入竹桥西端", 32, DEEP, "serif-bold")
    label(d, (rx, ry + 60), "桥头石坪局部", 20, MUTED)
    # Crop encompasses the flat joint, first ascending turn, and start of bridge span, all from the same rendered pixels.
    fork = data["points"]["fork"]
    left = data["routes"]["left"]
    straight = data["routes"]["straight"]
    if not left or not straight:
        raise ValueError("Missing fork branch projections")
    route_w = math.dist(fork, data["points"]["council"])
    crop_w = max(82, min(W * 0.39, route_w * 0.82))
    ih = 285
    crop_h = crop_w * ih / rail
    mx = fork[0] + 0.08 * crop_w
    my = fork[1] - 0.038 * crop_h
    cx = max(0, min(mx - crop_w / 2, W - crop_w))
    cy = max(0, min(my - crop_h / 2, H - crop_h))
    inset, show = schematic_overlay(
        raw, data, (cx, cy, cx + crop_w, cy + crop_h), (rail, ih)
    )
    idraw = ImageDraw.Draw(inset, "RGBA")
    x, y = show(fork)
    idraw.ellipse((x - 9, y - 9, x + 9, y + 9), outline=TEXT_OVER_IMAGE, width=3)
    idraw.ellipse((x - 2, y - 2, x + 2, y + 2), fill=TEXT_OVER_IMAGE)
    canvas.paste(inset, (rx, ry + 84))
    d.rectangle((rx, ry + 84, rx + rail - 1, ry + 84 + ih - 1), outline=RULE, width=1)
    y = ry + 84 + ih + 35
    for key, title, detail in [
        ("approach", "来路", "从丹枫前庭向东走上石坪。"),
        ("left", "左转", "沿共膳堂东厢外弯阶上行，"),
        ("straight", "直行", "过石面木梁桥，进入修竹院。"),
    ]:
        d.rounded_rectangle((rx, y + 1, rx + 34, y + 7), radius=3, fill=DEEP)
        d.line((rx + 2, y + 4, rx + 32, y + 4), fill=ROUTES[key], width=4)
        label(d, (rx + 47, y + 3), title, 24, DEEP, "sans-bold")
        label(d, (rx + 47, y + 40), detail, 21, MUTED)
        if key == "left":
            label(d, (rx + 47, y + 71), "经堂前圆台入问衡堂南门。", 21, MUTED)
            y += 31
        y += 93
    y += 4
    d.line((rx, y, rx + rail, y), fill=RULE, width=1)
    y += 37
    label(d, (rx, y), "台地标高", 26, DEEP, "serif-bold")
    y += 42
    for name, z in [
        ("玉磬山门", "±0.0 m"),
        ("枫庭与桥头", "+8.0 m"),
        ("问衡堂", "+15.0 m"),
        ("北崖静室", "+24.0 m"),
    ]:
        label(d, (rx, y), name, 20, MUTED)
        label(d, (rx + rail, y), z, 20, DEEP, "sans-bold", "rm")
        y += 36
    foot = total_height - 43
    d.line((margin, foot - 16, total_width - margin, foot - 16), fill=RULE, width=1)
    label(
        d,
        (margin, foot + 8),
        "底图取自 Blender 正交相机，彩线沿三维步行中心线投影。",
        18,
        MUTED,
    )
    label(
        d,
        (total_width - margin, foot + 8),
        "模拟仙府  /  听磬崖",
        18,
        MUTED,
        "serif-bold",
        "rm",
    )
    out = folder / "route-plate.jpg"
    canvas.save(out, quality=94, subsampling=0, optimize=True)
    return out


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument(
        "--dir", type=Path, default=Path(__file__).resolve().parents[1] / "renders"
    )
    print(make_plate(args.parse_args().dir))
