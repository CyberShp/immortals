(() => {
  'use strict';
  const { style, maps, clips, items, scenes, usage, files } = window.packed;
  const $ = (id) => document.getElementById(id),
    view = $('view'),
    g = view.getContext('2d'),
    [W, H] = style.frame;
  const entries = {
    maps,
    clips,
    items,
    scenes,
    ref: ['D', 'B'].flatMap((k) =>
      ['reference', 'sample'].map((t) => ({
        id: k + '-' + t,
        name: k + ' · ' + (t === 'reference' ? '目标画面' : '实机截图'),
        style: k,
        file: style[k][t],
      })),
    ),
  };
  const tabs = {
    maps: '试走',
    clips: '动作',
    items: '图块',
    scenes: '逐场清单',
    ref: '画风',
  };
  const art = new Map([...clips, ...items].map((c) => [c.id, c]));
  const images = {},
    keys = new Set(),
    navs = new Map(),
    names = (c) => (c.actor ? c.actor + ' · ' + c.action : c.name);
  let lifting = null,
    cleared = false;
  let mode = 'maps',
    sel = maps[0],
    overlay = false,
    lights = false,
    zoom = 1,
    seconds = 0,
    step = null,
    motion = null,
    foot,
    nav,
    route = [],
    ready = false,
    frameTime = 0;
  function el(parent, tag, text, cls) {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    if (cls) e.className = cls;
    parent.append(e);
    return e;
  }
  function btn(parent, text, fn, active = false) {
    const e = el(parent, 'button', text, active ? 'active' : '');
    e.onclick = () => {
      fn();
      e.blur();
    };
    return e;
  }
  function note(title, text) {
    const e = el($('info'), 'p');
    el(e, 'b', title);
    e.append(text);
  }
  function go(tab, id, xy) {
    const changed = mode !== tab;
    mode = tab;
    if (changed) $('search').value = '';
    sel = entries[mode].find((i) => i.id === id) ?? entries[mode][0];
    lifting = null;
    cleared = false;
    step = null;
    seconds = 0;
    zoom = 1;
    route = [];
    keys.clear();
    if (mode === 'maps') {
      if (!navs.has(sel.id)) navs.set(sel.id, mesh(Jiudu.areas(sel)));
      nav = navs.get(sel.id);
      const [x, y] = xy ?? sel.spawn;
      foot = { x, y, dx: 0, dy: -1, phase: 0, walk: false };
    }
    $('name').textContent = names(sel);
    $('code').textContent = sel.id + '　/　' + sel.style;
    $('tabs').replaceChildren();
    for (const [key, name] of Object.entries(tabs))
      btn($('tabs'), name, () => go(key), mode === key);
    bar();
    list();
    updateInfo();
    render();
  }
  function list() {
    const q = $('search').value.toLowerCase().trim(),
      data = entries[mode].filter((a) =>
        [names(a), a.id, a.group, a.role, a.surface, a.placement]
          .join(' ')
          .toLowerCase()
          .includes(q),
      );
    $('count').replaceChildren();
    el(
      $('count'),
      'span',
      tabs[mode] + '　' + data.length + ' / ' + entries[mode].length,
    );
    el(
      $('count'),
      'span',
      mode === 'items'
        ? '点击查看摆放位置'
        : mode === 'clips'
          ? '含朝向与待机'
          : '旧渡 · 壹',
    );
    const parent = $('list'),
      old = parent.scrollTop;
    parent.replaceChildren();
    for (const [i, a] of data.entries()) {
      const b = btn(parent, '', () => go(mode, a.id), a === sel);
      b.dataset.id = a.id;
      b.classList.add('row');
      if (a.anchor) {
        const cv = el(b, 'canvas');
        cv.width = 116;
        cv.height = 112;
        const c = cv.getContext('2d'),
          k = Math.min(114 / a.w, 110 / a.h);
        c.imageSmoothingEnabled = true;
        c.imageSmoothingQuality = 'high';
        c.translate(58, 56);
        if (a.mirror) c.scale(-1, 1);
        c.drawImage(
          images[a.file],
          ...Jiudu.rect(a, Math.floor((a.count ?? 1) / 2)),
          (-a.w * k) / 2,
          (-a.h * k) / 2,
          a.w * k,
          a.h * k,
        );
      } else el(b, 'i', String(i + 1).padStart(2, '0'));
      const n = el(b, 'span', names(a));
      el(
        n,
        'small',
        a.actor
          ? a.style + '　' + a.count + ' 帧　' + a.id
          : a.group
            ? a.group + '　' + a.surface
            : mode === 'maps'
              ? 'D　' + a.targets.length + ' 个落脚点'
              : a.style + '　' + a.id,
      );
    }
    parent.scrollTop = old;
    if (!q) {
      const a = parent.querySelector('.active');
      if (
        a &&
        (a.offsetTop < parent.scrollTop ||
          a.offsetTop > parent.scrollTop + parent.clientHeight)
      )
        parent.scrollTop = a.offsetTop - parent.clientHeight / 2;
    }
  }
  function frame(c, t) {
    if (step !== null && c === sel) return step;
    return Jiudu.frame(c, c.loop ? t : t % (c.count / c.fps + 0.93));
  }
  function canLift() {
    return (
      sel.shift &&
      !cleared &&
      lifting === null &&
      Math.hypot(foot.x - sel.shift.stand[0], foot.y - sel.shift.stand[1]) < 43
    );
  }
  function action() {
    if (!sel.shift || cleared || lifting !== null) return;
    if (!canLift()) {
      route = nav.route(foot.x, foot.y, ...sel.shift.stand) ?? [];
      return;
    }
    lifting = 0;
    route = [];
    keys.clear();
  }
  const entry = () =>
    mode === 'maps'
      ? sel.links.find(([x, y]) => Math.hypot(foot.x - x, foot.y - y) < 59)
      : null;
  function door() {
    if (sel.shift) {
      action();
      return;
    }
    const near = entry();
    if (near) go('maps', near[2], near.slice(3));
  }
  function bar() {
    const b = $('bar');
    b.replaceChildren();
    if (mode === 'maps') {
      btn(
        b,
        '显示通路',
        () => {
          overlay = !overlay;
          bar();
          render();
        },
        overlay,
      );
      btn(b, '回到起点', () => go('maps', sel.id));
      if (sel.shift) btn(b, '走到车把', action).id = 'cart';
      if (sel.links.length) btn(b, '过门 E', door).id = 'door';
      motion = el(b, 'output');
      el(b, 'span', '点击地面或用 WASD、方向键走动');
    } else if (sel.anchor) {
      if (sel.actor) {
        btn(b, step === null ? '暂停' : '播放', () => {
          if (step === null) step = frame(sel, seconds);
          else {
            seconds = 0;
            step = null;
          }
          bar();
        });
        for (const n of [-1, 1])
          btn(b, n < 0 ? '上一帧' : '下一帧', () => {
            step = (frame(sel, seconds) + n + sel.count) % sel.count;
            bar();
          });
      }
      btn(
        b,
        '脚锚与边界',
        () => {
          overlay = !overlay;
          bar();
          render();
        },
        overlay,
      );
      btn(b, lights ? '深底' : '浅底', () => {
        lights = !lights;
        bar();
        render();
      });
      btn(b, zoom === 1 ? '放大' : '还原', () => {
        zoom = zoom === 1 ? 1.42 : 1;
        bar();
        render();
      });
      btn(b, '导出单张', () => {
        const a = document.createElement('a'),
          cv = document.createElement('canvas');
        cv.width = sel.w;
        cv.height = sel.h;
        const c = cv.getContext('2d'),
          i = sel.actor ? frame(sel, seconds) : 0;
        if (sel.mirror) {
          c.translate(sel.w, 0);
          c.scale(-1, 1);
        }
        c.drawImage(
          images[sel.file],
          ...Jiudu.rect(sel, i),
          0,
          0,
          sel.w,
          sel.h,
        );
        a.download = sel.id + '-' + i + '.png';
        a.href = cv.toDataURL();
        a.click();
      });
      motion = el(b, 'output');
    } else if (mode === 'ref') {
      const compare = entries.ref.find(
        (a) => a.style === sel.style && a !== sel,
      );
      btn(b, '切换到 ' + compare.name, () => go('ref', compare.id));
      el(b, 'span', style[sel.style].name);
    } else {
      const m = maps.find((a) => a.scene === sel.id);
      if (m) btn(b, '试走这一景', () => go('maps', m.id));
      el(
        b,
        'span',
        m
          ? '工作底图 · 未接剧情'
          : ['home', 'room', 'backyard', 'bridge'].includes(sel.id)
            ? '山村独立试玩 · 此处为参考'
            : '需求登记 · 此处用风格参考图',
      );
    }
  }
  function links(title, ids) {
    if (!ids.length) return;
    const p = el($('info'), 'p');
    el(p, 'b', title);
    for (const id of ids) {
      const a = art.get(id);
      btn(p, names(a), () => go(a.actor ? 'clips' : 'items', id));
    }
  }
  function updateInfo() {
    const p = $('info');
    p.replaceChildren();
    if (mode === 'maps') {
      const s = scenes.find((a) => a.id === sel.scene);
      note(
        '试走样板',
        s.name +
          '　·　' +
          (sel.shift
            ? '靠近左车把按 E 抬车，腾出栈桥后走到船边。'
            : sel.links.length
              ? '走到门前按 E 可往返上街与室内。'
              : '独立试走，菜单切景。') +
          '人物按样例重播，剧情和计时未接入。',
      );
      btn(p, '查看本景需求', () => go('scenes', s.id));
      links('当前摆放', [...new Set(sel.objects.map((o) => o.asset))]);
    } else if (mode === 'scenes') {
      const u = usage.find((a) => a.id === sel.id);
      note('出现条件', sel.branch);
      note('本场需要', sel.actions.join('。'));
      note('物件', sel.props.join('、'));
      links('可复用动作', u.clips);
      links('可复用图块', u.items);
      note('待补与待接入', u.missing.join('。'));
      note('复测', sel.checks.join('。'));
    } else if (mode === 'ref') {
      note(
        '用法',
        sel.style === 'D'
          ? '全游戏常态。固定斜俯视，门、桌、桥面和屋后都要有可抵达的脚点。'
          : '限定在村南吊桥。脚底贴桥面，栏杆挡在身前，可以向左回村。',
      );
      for (const [name, col] of Object.entries(style.palette)) {
        const a = el(p, 'label');
        el(a, 'span', '', 'swatch').style.background = col;
        a.append(name + ' ' + col);
      }
    } else {
      note(
        sel.actor ? '帧格' : '取样框',
        sel.w +
          ' × ' +
          sel.h +
          '　锚点 ' +
          sel.anchor.join(', ') +
          '　' +
          (sel.actor
            ? sel.fps +
              ' fps　' +
              (sel.timeline
                ? '按搅锅节拍'
                : sel.loop
                  ? '循环'
                  : '单次，工坊停顿后重播')
            : '建议显示 ' + sel.display.join(' × ')),
      );
      if (sel.placement) note('摆放 · ' + sel.surface, sel.placement);
      note(
        '图集',
        sel.file +
          '　左上角 ' +
          sel.x +
          ', ' +
          sel.y +
          (sel.mirror ? '　水平镜像' : ''),
      );
      const a = usage.filter(
        (s) => s.items.includes(sel.id) || s.clips.includes(sel.id),
      );
      if (a.length)
        for (const u of a)
          btn(p, scenes.find((s) => s.id === u.id).name, () =>
            go('scenes', u.id),
          );
    }
  }

  function move(dt) {
    if (lifting !== null) {
      lifting += dt;
      const v = sel.shift,
        [a, b] = v.stand;
      const dx = v.end[0] - sel.objects.find((o) => o.asset === v.asset).at[0];
      const t = smooth((lifting - 0.53) / 1.48);
      foot.x = mix(foot.x, a, smooth(lifting / 0.22));
      foot.y = mix(
        foot.y,
        b + 4 * Math.sin(t * 10 * Math.PI),
        smooth(lifting / 0.22),
      );
      foot.x += dx * t;
      if (lifting >= 2.46) {
        sel = Jiudu.cleared(sel);
        nav = mesh(Jiudu.areas(sel));
        cleared = true;
        lifting = null;
        foot.dx = 1;
        foot.dy = 0;
        foot.walk = false;
      }
      return;
    }
    const k = (a, b) => Number(keys.has(a) || keys.has(b));
    let dx = k('d', 'arrowright') - k('a', 'arrowleft'),
      dy = k('s', 'arrowdown') - k('w', 'arrowup');
    let d = Math.hypot(dx, dy);
    foot.walk = false;
    if (d) route = [];
    else if (route.length) {
      dx = route[0][0] - foot.x;
      dy = route[0][1] - foot.y;
      d = Math.hypot(dx, dy);
    }
    if (!d) {
      if (route.length) route.shift();
      return;
    }
    const stair = nav.at(foot.x, foot.y) === 2;
    const speed = ((stair ? 136 : 234) * dt) / Math.hypot(dx, dy * 1.29);
    const k2 = route.length ? Math.min(1, speed) : speed;
    let u = dx * k2,
      v = dy * k2;
    if (!nav.line(foot.x, foot.y, foot.x + u, foot.y + v)) {
      if (nav.line(foot.x, foot.y, foot.x + u, foot.y)) v = 0;
      else if (nav.line(foot.x, foot.y, foot.x, foot.y + v)) u = 0;
      else {
        route = [];
        return;
      }
    }
    if (!u && !v) {
      route = [];
      return;
    }
    foot.x += u;
    foot.y += v;
    foot.dx = dx;
    foot.dy = dy;
    foot.walk = true;
    foot.phase =
      (foot.phase + Math.hypot(u, v * 1.31) / (stair ? 65 : 118)) % 1;
    if (
      route.length &&
      Math.hypot(foot.x - route[0][0], foot.y - route[0][1]) < 0.01
    )
      route.shift();
  }
  function poly(pts) {
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath();
  }
  function shade(x, y) {
    g.fillStyle = '#24101e68';
    g.beginPath();
    g.ellipse(x, y, 29, 7, 0, 0, Math.PI * 2);
    g.fill();
  }
  function scene() {
    const plate = images[sel.file];
    g.imageSmoothingEnabled = false;
    g.drawImage(plate, 0, 0, W, H);
    const draw = [...sel.objects, { at: [foot.x, foot.y] }];
    // Repaint the foreground at its baseline. An actor closer to the camera may cover it.
    for (const pts of sel.front)
      draw.push({
        front: pts,
        at: [0, Math.max(...pts.filter((n, i) => i % 2))],
      });
    draw.sort((a, b) => a.at[1] - b.at[1]);
    for (const {
      asset,
      at: [x, y],
      scale,
      front,
    } of draw) {
      if (front) {
        g.save();
        poly(front);
        g.clip();
        g.drawImage(plate, 0, 0, W, H);
        g.restore();
        continue;
      }
      const a = art.get(asset);
      if (!a || a.actor) shade(x, y);
      else if (a.surface === '地面' && lifting === null) {
        g.save();
        g.fillStyle = '#3817184a';
        g.beginPath();
        g.ellipse(
          x,
          y - 4,
          a.display[0] * 0.5 * scale,
          8 * scale,
          0,
          0,
          Math.PI * 2,
        );
        g.fill();
        g.restore();
      }
      if (lifting !== null) {
        if (!a) {
          const c = art.get(sel.shift.cue),
            i = Jiudu.frame(c, Math.min(lifting, Math.max(0, 2.56 - lifting)));
          if (lifting >= 0.65 && lifting < 2.01) {
            // Keep the gripping pose above the belt. Ground the steps with the actual eight side cels.
            const belt = Math.round(y) - 61;
            g.save();
            g.beginPath();
            g.rect(x - 116, belt, 232, 96);
            g.clip();
            Hero.draw(
              g,
              { hero: images['demo/assets/hero.webp'] },
              x - 6,
              y,
              150,
              1,
              0,
              (x - sel.shift.stand[0]) / 118,
              true,
              seconds,
            );
            g.restore();
            g.save();
            g.beginPath();
            g.rect(x - 116, belt - 150, 232, 150);
            g.clip();
            Jiudu.draw(g, images[c.file], c, x, y, i);
            g.restore();
          } else Jiudu.draw(g, images[c.file], c, x, y, i);
          continue;
        }
        if (asset === sel.shift.asset) {
          const shift = sel.shift;
          const k = smooth((lifting - 0.53) / 1.48);
          const rise =
            smooth((lifting - 0.43) / 0.28) *
            (1 - smooth((lifting - 1.91) / 0.28));
          const x0 = mix(x, shift.end[0], k);
          shade(x0 + 38, y);
          g.save();
          g.translate(x0 + 38, y - 44);
          g.rotate(-0.165 + 0.177 * rise);
          Jiudu.draw(g, images[a.file], a, -38, 44, 0, a.display[0] / a.w);
          // The tool extends towards the two hands. Keep it out of the character sheet.
          for (const j of [0, 1]) {
            const start = -178 + j * 18;
            g.fillStyle = '#512b19';
            g.fillRect(start, 2 + j * 10, -start - 58, 7);
            g.fillStyle = '#c18849';
            g.fillRect(start, 3 + j * 10, -start - 58, 3);
          }
          g.restore();
          continue;
        }
      }
      if (!a) {
        Hero.draw(
          g,
          { hero: images['demo/assets/hero.webp'] },
          x,
          y,
          150,
          foot.dx,
          foot.dy,
          foot.phase,
          foot.walk,
          seconds,
        );
        continue;
      }
      Jiudu.draw(
        g,
        images[a.file],
        a,
        x,
        y,
        a.actor ? frame(a, seconds) : 0,
        a.display ? (a.display[0] / a.w) * scale : scale,
      );
    }

    if (overlay) {
      for (const [type, p] of Jiudu.areas(sel)) {
        poly(p);
        g.fillStyle = ['#fc4c406e', '#25ebc056', '#ffd3638c'][type];
        g.fill();
        g.lineWidth = 2;
        g.strokeStyle = '#ffe3a4';
        g.stroke();
      }
      for (const [i, [x, y]] of sel.targets.entries()) {
        g.fillStyle = '#14373b';
        g.beginPath();
        g.arc(x, y, 17, 0, 2 * Math.PI);
        g.fill();
        g.fillStyle = '#fff7d5';
        g.font = 'bold 21px system-ui';
        g.textAlign = 'center';
        g.fillText(String(i + 1), x, y + 7);
      }
      for (const [x, y] of sel.blocked) {
        g.fillStyle = '#e94129';
        g.fillRect(x - 6, y - 6, 12, 12);
      }
    }
    for (const [x, y, to] of sel.links) {
      if (overlay || Math.hypot(x - foot.x, y - foot.y) < 85) {
        g.fillStyle = '#182528ee';
        g.fillRect(x - 85, y - 198, 170, 38);
        g.fillStyle = '#ffdb98';
        g.font = 'bold 21px system-ui';
        g.textAlign = 'center';
        g.fillText('E　' + maps.find((m) => m.id === to).name, x, y - 171);
      }
    }
    if (route.length) {
      const [x, y] = route.at(-1);
      g.beginPath();
      g.arc(x, y, 12, 0, 2 * Math.PI);
      g.strokeStyle = '#ffefae';
      g.lineWidth = 4;
      g.stroke();
    }
    if ($('cart')) {
      $('cart').textContent = cleared
        ? '栈桥已通'
        : lifting !== null
          ? '挪车中'
          : canLift()
            ? '抬车 E'
            : '走到车把';
      $('cart').disabled = cleared || lifting !== null;
      view.dataset.cleared = cleared ? 'yes' : 'no';
    }
    if ($('door')) $('door').disabled = !entry();
    const x = Math.round(foot.x),
      y = Math.round(foot.y);
    motion.value =
      x + ' , ' + y + '　' + (nav.at(foot.x, foot.y) === 2 ? '阶面' : '平地');
    view.dataset.foot = x + ',' + y;
  }
  function asset() {
    g.fillStyle = lights ? '#d4c9a8' : '#1c2b30';
    g.fillRect(0, 0, W, H);
    g.fillStyle = lights ? '#e7dfc7' : '#213238';
    for (let y = 0; y < H; y += 52)
      for (let x = ((y / 52) % 2) * 52; x < W; x += 104)
        g.fillRect(x, y, 52, 52);
    const c = sel,
      i = c.actor ? frame(c, seconds) : 0,
      n = c.count ?? 1;
    const factor = Math.min((n > 1 ? 488 : 535) / c.h, 850 / c.w) * zoom;
    const [ax, ay] = c.anchors?.[i] ?? c.anchor;
    const left = (W - c.w * factor) / 2,
      top = (n > 1 ? 363 : 465) - (c.h * factor) / 2;
    const x = left + (c.mirror ? c.w - ax : ax) * factor,
      y = top + ay * factor;
    Jiudu.draw(g, images[c.file], c, x, y, i, factor);
    if (overlay) {
      g.lineWidth = 3;
      g.strokeStyle = '#efa851';
      g.strokeRect(left, top, c.w * factor, c.h * factor);
      g.fillStyle = '#fa6047';
      g.fillRect(x - 23, y - 2, 46, 4);
      g.fillRect(x - 2, y - 23, 4, 46);
    }
    if (n > 1) {
      const w = Math.min((W - 100) / n, 225),
        z = Math.min((w - 10) / c.w, 192 / c.h);
      for (let j = 0; j < n; j++) {
        const u = W / 2 + (j - n / 2) * w;
        g.fillStyle = i === j ? '#f1c982' : '#132326b0';
        g.fillRect(u + 2, 722, w - 4, 211);
        const [a, b] = c.anchors?.[j] ?? c.anchor;
        Jiudu.draw(
          g,
          images[c.file],
          c,
          u + w / 2 + ((c.mirror ? c.w - a : a) - c.w / 2) * z,
          827 + (b - c.h / 2) * z,
          j,
          z,
        );
      }
    }
    view.dataset.frame = i;
    motion.value = c.actor ? '帧号 ' + i + ' / ' + (n - 1) : c.surface;
  }
  function render() {
    if (!ready) return;
    view.dataset.id = sel.id;
    view.dataset.mode = mode;
    if (mode === 'maps') scene();
    else if (sel.anchor) asset();
    else {
      const f =
        sel.file ??
        maps.find((m) => m.scene === sel.id)?.file ??
        style[sel.style].sample;
      g.imageSmoothingEnabled = true;
      g.drawImage(images[f], 0, 0, W, H);
    }
  }
  function tick(now) {
    const dt = Math.min(0.045, (now - frameTime) / 1000);
    frameTime = now;
    seconds += dt;
    if (mode === 'maps') move(dt);
    if (mode === 'maps' || sel.actor) render();
    requestAnimationFrame(tick);
  }
  view.onclick = (e) => {
    const r = view.getBoundingClientRect(),
      x = ((e.clientX - r.left) * W) / r.width,
      y = ((e.clientY - r.top) * H) / r.height;
    if (mode === 'maps') {
      if (lifting !== null) return;
      const p = nav.nearest(x, y, 65);
      route = p ? (nav.route(foot.x, foot.y, ...p) ?? []) : [];
    } else if (sel.count > 1 && y >= 722) {
      const w = Math.min((W - 100) / sel.count, 225),
        i = Math.floor((x - W / 2) / w + sel.count / 2);
      if (i >= 0 && i < sel.count) {
        step = i;
        bar();
        render();
      }
    }
  };
  $('search').oninput = () => {
    list();
    $('list').scrollTop = 0;
  };
  window.addEventListener('keydown', (e) => {
    if (
      !ready ||
      mode !== 'maps' ||
      e.target === $('search') ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey
    )
      return;
    const k = e.key.toLowerCase();
    if (k === 'e' && !e.repeat) door();
    if (
      [
        'a',
        's',
        'w',
        'd',
        'arrowleft',
        'arrowright',
        'arrowup',
        'arrowdown',
      ].includes(k)
    ) {
      e.preventDefault();
      keys.add(k);
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  Promise.all(
    Object.entries(files).map(async ([f, url]) => {
      const a = (images[f] = new Image());
      a.src = url;
      await a.decode();
    }),
  )
    .then(() => {
      ready = true;
      $('load').hidden = true;
      go('maps');
      requestAnimationFrame(tick);
      window.workshopReady = true;
    })
    .catch((e) => {
      $('load').textContent = '读取失败 ' + e.message;
      console.error(e);
    });
})();
