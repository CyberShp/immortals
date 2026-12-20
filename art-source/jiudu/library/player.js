// Shared in the offline workshop and new D scenes. All positions are in authored screen pixels.
((root) => {
  const frame = (c, s) => {
    if (c.timeline) {
      const t = s % c.timeline.at(-1)[0];
      return c.timeline.find(([end]) => t < end)[1];
    }
    const n = c.sequence?.length ?? c.count ?? 1,
      i = Math.floor(s * (c.fps ?? 1));
    const j = c.loop ? i % n : Math.min(n - 1, i);
    return c.sequence?.[j] ?? j;
  };
  const rect = (c, i = 0) => {
    const cols = c.cols ?? c.count ?? 1;
    return [c.x + (i % cols) * c.w, c.y + Math.floor(i / cols) * c.h, c.w, c.h];
  };
  function draw(ctx, img, c, x, y, i = 0, scale = 1, flip = c.mirror) {
    const [a, b] = c.anchors?.[i] ?? c.anchor;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(flip ? -1 : 1, 1);
    ctx.imageSmoothingEnabled = c.style === 'B';
    ctx.drawImage(
      img,
      ...rect(c, i),
      -Math.round(a * scale),
      -Math.round(b * scale),
      Math.round(c.w * scale),
      Math.round(c.h * scale),
    );
    ctx.restore();
  }
  // The order is important. Subtract the object's ground contact, not its entire sprite.
  const areas = (map) => [
    ...map.zones,
    ...map.objects
      .filter((o) => o.base)
      .map(({ at: [x, y], base: [w, d] }) => [
        0,
        [x - w, y - d, x + w, y - d, x + w, y + 5, x - w, y + 5],
      ]),
  ];
  function cleared(map) {
    const { shift, objects } = map;
    return {
      ...map,
      shift: null,
      objects: objects.map((o) =>
        o.asset === shift.asset ? { ...o, at: shift.end } : o,
      ),
    };
  }
  root.Jiudu = { frame, rect, draw, areas, cleared };
})(globalThis);
