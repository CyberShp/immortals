"""Exposed greenstone beds at the northern ridge and the approach's chime stelae."""


def build_shrine_details():
    from math import cos, sin, tau
    from random import Random
    from mathutils import Vector

    rng = Random(812)
    mountain = group("北崖 · 倾玉石脊 | Greenstone ridge")
    marking = group("登云阶 · 磬纹路碑 | Chime stelae")

    def stone_mat(name, color):
        m = mat(name, color, rough=0.86, texture=0.72)
        nodes, links = m.node_tree.nodes, m.node_tree.links
        shader = nodes.get("Principled BSDF")
        # A world-space dipping plane gives differently shaped blocks a common bedding strike.
        pos = nodes.new("ShaderNodeTexCoord")
        scale = nodes.new("ShaderNodeVectorMath")
        scale.operation = "DOT_PRODUCT"
        scale.inputs[1].default_value = (2.22, 0.92, -0.95)
        links.new(pos.outputs["Object"], scale.inputs[0])
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 0.22
        noise.inputs["Detail"].default_value = 2.3
        links.new(pos.outputs["Object"], noise.inputs["Vector"])
        mag = nodes.new("ShaderNodeMath")
        mag.operation = "MULTIPLY"
        mag.inputs[1].default_value = 4.7
        links.new(noise.outputs["Fac"], mag.inputs[0])
        add = nodes.new("ShaderNodeMath")
        add.operation = "ADD"
        links.new(scale.outputs["Value"], add.inputs[0])
        links.new(mag.outputs[0], add.inputs[1])
        sine = nodes.new("ShaderNodeMath")
        sine.operation = "SINE"
        links.new(add.outputs[0], sine.inputs[0])
        ramp = nodes.new("ShaderNodeValToRGB")
        original = linear_rgb(color)
        for el, level, factor in zip(
            ramp.color_ramp.elements, (0.12, 0.80), (0.72, 1.12)
        ):
            el.position = level
            el.color = (*(c * factor for c in original), 1)
        links.new(sine.outputs[0], ramp.inputs[0])
        links.new(ramp.outputs["Color"], shader.inputs["Base Color"])
        return m

    rock = [
        stone_mat("玉脊 · " + n, h)
        for n, h in [
            ("青绀", "#697972"),
            ("石墨", "#536560"),
            ("水云", "#829188"),
            ("暖刃", "#98967f"),
            ("苔沟", "#697766"),
        ]
    ]
    crystal = mat("露玉 · 翠石", "#5ba499", rough=0.42, metal=0.1, texture=0.4)
    mineral = mat("露玉 · 透光脉", "#8bd2bc", rough=0.35, metal=0.09)
    shader = mineral.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Emission Color"].default_value = (*linear_rgb("#8bd2bc"), 1)
    shader.inputs["Emission Strength"].default_value = 0.55

    # Each bed closes around its spine. South-facing fracture lines are projected directly onto triangles.
    def bed(name, base, height, a, b, drift, boost=0, ore=False):
        O = Vector(base)
        D = Vector((drift[0], drift[1], height))
        cross = 10
        rot = rng.uniform(-0.085, 0.085)
        if boost > 0:
            rot *= 0.45
        angles = [
            tau * (i / cross) + rot + rng.uniform(-0.11, 0.11) for i in range(cross)
        ]
        grain = [rng.uniform(0.88, 1.16) for _ in angles]
        layers = [
            (0, 0.87),
            (0.18, 1.0),
            (0.39, 0.94),
            (0.61, 0.79),
            (0.79, 0.63),
            (0.94, 0.34),
            (1, 0.14),
        ]
        vs = []
        fs = []
        face_mats = []
        for j, (t, rad) in enumerate(layers):
            # A sharp break of direction near the crest keeps ribs distinct, while their feet knit together.
            spine = (
                O + t * D + Vector((a * 0.21 * sin(t * 4), b * 0.09 * sin(t * 5), 0))
            )
            for i, theta in enumerate(angles):
                rr = rng.uniform(0.90, 1.07) * rad * grain[i]
                z_jitter = (
                    rng.uniform(-0.028, 0.028) * height
                    if 0 < j < len(layers) - 1
                    else rng.uniform(-0.009, 0.009) * height
                )
                vs.append(
                    spine
                    + Vector(
                        (
                            cos(theta) * rr * a,
                            sin(theta) * rr * b,
                            z_jitter + 0.11 * a * cos(theta) * rad,
                        )
                    )
                )
        for j in range(len(layers) - 1):
            for i in range(cross):
                a0 = j * cross + i
                b0 = j * cross + ((i + 1) % cross)
                c0 = b0 + cross
                d0 = a0 + cross
                fs.extend([(a0, b0, c0), (a0, c0, d0)])
                base_idx = 2 if i in (0, 1, 8) else (1 if i in (3, 4, 5) else 0)
                if j == len(layers) - 2 and rng.random() < 0.50:
                    base_idx = 3
                elif j <= 2 and rng.random() < 0.16:
                    base_idx = 4
                face_mats.extend([base_idx, base_idx if rng.random() < 0.86 else 2])
        fs.extend(
            [tuple(reversed(range(cross))), tuple(range(len(vs) - cross, len(vs)))]
        )
        face_mats.extend([1, 3])
        obj = mesh(name, vs, fs, rock, mountain)
        for poly, idx in zip(obj.data.polygons, face_mats):
            poly.material_index = idx
        if not ore:
            return

        def surface(f, z):
            i = int(f) % cross
            j = min(int(z), len(layers) - 2)
            q = f - int(f)
            s = z - j
            A = vs[j * cross + i]
            B = vs[j * cross + (i + 1) % cross]
            C = vs[(j + 1) * cross + (i + 1) % cross]
            D = vs[(j + 1) * cross + i]
            # Match triangle diagonal of the rock shell.
            return (
                A * (1 - q) + B * (q - s) + C * s
                if q >= s
                else A * (1 - s) + C * q + D * (s - q)
            ) + Vector((cos(angles[i]) * 0.035, sin(angles[i]) * 0.035, 0))

        lines = [
            [
                (7.32, 1.15),
                (7.43, 2.0),
                (7.37, 2.58),
                (7.61, 2.77),
                (7.60, 3.23),
                (7.79, 3.68),
                (7.73, 4.24),
                (7.94, 4.87),
                (7.98, 5.47),
            ],
            [(7.41, 2.5), (7.18, 2.64), (7.12, 3.0), (6.92, 3.45)],
            [(7.71, 3.6), (8.04, 3.85), (8.16, 4.22)],
            [(8.48, 2.58), (8.55, 2.96), (8.44, 3.47), (8.64, 4.09), (8.60, 4.41)],
        ]
        for n, line in enumerate(lines):
            for halo, spec in [(True, crystal), (False, mineral)]:
                vv = []
                ff = []
                for k, (f, z) in enumerate(line):
                    rad = (
                        (0.038 if halo else 0.014)
                        * (0.62 if n else 1)
                        * (0.2 if k in (0, len(line) - 1) else 1)
                    )
                    off = Vector((0, -0.008, 0)) if not halo else Vector((0, 0, 0))
                    vv.extend([surface(f - rad, z) + off, surface(f + rad, z) + off])
                    if k:
                        ff.append((2 * k - 2, 2 * k - 1, 2 * k + 1, 2 * k))
                mesh("玉髓露头 · %s %d" % (name, n + 1), vv, ff, spec, mountain)

    # The highest rock is about 17 m above the northern hermitage floor.
    bed("主脊 · 听磬玉锋", (-2, 76, 5), 37, 10.8, 6.0, (16.2, 2.8), 1, True)
    bed("后脊 · 双峰", (8.5, 81, 5), 32.4, 8.0, 5.0, (12.5, 0.8))
    bed("薄峰 · 云门", (-15, 74, 6), 27.2, 7.2, 4.7, (13, 1.3))
    bed("飞脊 · 外肩", (15.1, 73, 5), 22.4, 6.7, 4.2, (10.3, 2.4))
    # Satellite beds emerge at the base in a consistent strike direction.
    for i, (x, y, h, a, b) in enumerate(
        [
            (-21, 69, 17, 7, 3.5),
            (-15, 67, 18, 6.2, 3.7),
            (-10, 68.4, 23, 5.5, 3.5),
            (-4, 68.2, 24, 6.1, 3.5),
            (4, 69.7, 25, 5.7, 3.2),
            (11.7, 67.8, 19, 6.5, 3.2),
            (18, 68.5, 16, 5.3, 3.2),
            (24, 70, 11.8, 5, 2.7),
            (-24, 78, 15, 4, 3.1),
        ]
    ):
        bed(
            f"顺层岩肋 · {i + 1:02}",
            (x, y, 6),
            h,
            a,
            b,
            (h * 0.43, rng.uniform(0.8, 2.9)),
        )

    ash = mat("磬碑 · 艾青石", "#849185", texture=0.72)
    plinth = mat("磬碑 · 水卵石", "#747a70", texture=0.78)
    patina = mat("磬碑 · 铜绿", "#536f60", rough=0.66, metal=0.2)
    gold = mat("磬碑 · 鎏金刻线", "#c1a263", rough=0.49, metal=0.52)
    glow = mat("磬灯 · 米纸", "#edce87", rough=0.53)
    bs = glow.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Emission Color"].default_value = (*linear_rgb("#f5bc60"), 1)
    bs.inputs["Emission Strength"].default_value = 0.85
    # These stelae have a real stepped stone footing extending below the parapet edge.
    from route_geometry import route_knots, segment_height

    def route_fixture(path, index, t, side, kind):
        knots = route_knots(path)
        u, v, z0 = knots[index]
        uu, vv, z1 = knots[index + 1]
        a2 = Vector((*xy(u, v), 0))
        b2 = Vector((*xy(uu, vv), 0))
        tangent = (b2 - a2).normalized()
        away = Vector((-tangent.y * side, tangent.x * side, 0))
        lateral = Vector((away.y, -away.x, 0))
        up = Vector((0, 0, 1))
        o = (
            a2.lerp(b2, t)
            + away * (path["width"] * 0.025 + 0.63)
            + up * segment_height(z0, z1, t)
        )

        def pt(x, y, z):
            return o + x * lateral + y * away + up * z

        def poly(name, outline, front, rear, material):
            n = len(outline)
            verts = [pt(x, d, z) for d in (front, rear) for x, z in outline]
            fac = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))] + [
                (i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)
            ]
            return mesh(name, verts, fac, material, marking)

        def slab(name, x, z, w, h, d, material):
            return poly(
                name,
                [
                    (x - w / 2, z),
                    (x + w / 2, z),
                    (x + w / 2, z + h),
                    (x - w / 2, z + h),
                ],
                -d / 2,
                d / 2,
                material,
            )

        def rings(name, rs, sides, material):
            vs = [
                pt(r * cos(tau * i / sides), r * sin(tau * i / sides), z)
                for z, r in rs
                for i in range(sides)
            ]
            fs = [tuple(reversed(range(sides))), tuple(range(len(vs) - sides, len(vs)))]
            fs.extend(
                (
                    j * sides + i,
                    j * sides + (i + 1) % sides,
                    (j + 1) * sides + (i + 1) % sides,
                    (j + 1) * sides + i,
                )
                for j in range(len(rs) - 1)
                for i in range(sides)
            )
            return mesh(name, vs, fs, material, marking)

        if kind == "stele":
            slab("阶畔 · 生根勒脚", 0, -2.1, 1.48, 2.12, 1.27, plinth)
            slab("阶畔 · 碑座", 0, 0.02, 1.20, 0.19, 1.04, ash)
            slab("阶畔 · 束腰", 0, 0.21, 1.0, 0.12, 0.79, plinth)
            slab("阶畔 · 承露台", 0, 0.33, 1.10, 0.12, 0.86, ash)
            poly(
                "阶畔 · 云头磬纹碑",
                [
                    (-0.41, 0.45),
                    (0.41, 0.45),
                    (0.39, 1.91),
                    (0.32, 2.03),
                    (0.11, 2.10),
                    (-0.035, 2.19),
                    (-0.25, 2.12),
                    (-0.40, 1.97),
                ],
                -0.235,
                0.235,
                ash,
            )
            # A single bronze chime tile and gilded hanging line in shallow relief.
            poly(
                "磬纹 · 青铜嵌片",
                [
                    (-0.24, 1.27),
                    (-0.02, 1.76),
                    (0.27, 1.43),
                    (0.19, 1.36),
                    (0.015, 1.54),
                    (-0.15, 1.23),
                ],
                -0.249,
                -0.235,
                patina,
            )
            for x, z, X, Z in [
                (-0.046, 1.72, -0.046, 1.84),
                (-0.13, 1.84, 0.05, 1.84),
                (-0.235, 0.77, 0.24, 0.77),
                (-0.17, 0.70, 0.17, 0.70),
            ]:
                beam(
                    "磬纹 · 金石线",
                    pt(x, -0.251, z),
                    pt(X, -0.251, Z),
                    0.011,
                    gold,
                    marking,
                    6,
                )
        else:
            rings(
                "阶灯 · 承石",
                [
                    (-1.8, 0.58),
                    (0.0, 0.58),
                    (0.09, 0.65),
                    (0.17, 0.59),
                    (0.20, 0.44),
                    (0.27, 0.41),
                ],
                8,
                plinth,
            )
            rings(
                "阶灯 · 八棱灯腰",
                [
                    (0.27, 0.37),
                    (0.35, 0.41),
                    (0.44, 0.27),
                    (0.73, 0.245),
                    (0.80, 0.38),
                    (0.87, 0.41),
                ],
                8,
                ash,
            )
            rings("阶灯 · 照心", [(0.87, 0.27), (1.26, 0.27)], 4, glow)
            for i in range(4):
                a = tau * i / 4
                beam(
                    "阶灯 · 灯棂",
                    pt(0.27 * cos(a), 0.27 * sin(a), 0.86),
                    pt(0.27 * cos(a), 0.27 * sin(a), 1.29),
                    0.037,
                    patina,
                    marking,
                    6,
                )
            rings(
                "阶灯 · 攒尖石笠",
                [
                    (1.25, 0.32),
                    (1.30, 0.44),
                    (1.34, 0.51),
                    (1.40, 0.43),
                    (1.51, 0.26),
                    (1.60, 0.10),
                ],
                8,
                ash,
            )
            rings(
                "阶灯 · 宝珠",
                [(1.59, 0.07), (1.64, 0.095), (1.70, 0.06), (1.74, 0.018)],
                8,
                patina,
            )

    import json
    from pathlib import Path

    # Data follows both the installed repository layout and the build script's inputs variable.
    data = globals().get("WORLD") or globals().get("world")
    if not isinstance(data, dict):
        candidates = [
            Path.cwd() / "inputs/navigation/world.json",
            Path.cwd() / "navigation/world.json",
        ]
        if "__file__" in globals():
            candidates.extend(
                x / "navigation/world.json" for x in Path(__file__).resolve().parents
            )
        data = json.loads(next(f for f in candidates if f.exists()).read_text())
    paths = {p["id"]: p for p in data["paths"]}
    for route, seg, t, side, style in [
        ("lower-stair-stair-landing", 0, 0.43, -1, "stele"),
        ("lower-stair-stair-landing", 1, 0.62, 1, "lamp"),
        ("lower-stair-stair-landing", 3, 0.52, -1, "lamp"),
        ("stair-landing-central", 0, 0.72, 1, "stele"),
        ("stair-landing-central", 2, 0.46, -1, "lamp"),
    ]:
        route_fixture(paths[route], seg, t, side, style)


build_shrine_details()
