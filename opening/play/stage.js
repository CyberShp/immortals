import {
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  Texture,
  WebGLRenderer,
} from 'three';
import { drawWalker } from '../portrait.js';
import { clamp } from '../ground.js';
import { visit } from './visits.js';
import maps from './paths.json';
import {
  doorwayLayer,
  fittedPad,
  householdKeepsakes,
  stitchedCuff,
  waveSticks,
} from './keepsakes.js';

const art = import.meta.glob('./*.webp', {
  query: '?url',
  import: 'default',
  eager: true,
});
const pictures = new Map();
const W = 1672,
  H = 941;
const atlas = (actor) =>
  ['counter', 'pier', 'crossing', null, 'river', 'village'][
    Math.floor(actor / 4)
  ] + '-cast';

async function decode(key) {
  if (!pictures.has(key)) {
    const img = new Image();
    img.src = art['./' + key + '.webp'];
    const ready = img
      .decode()
      .then(() => img)
      .catch((error) => {
        pictures.delete(key);
        throw error;
      });
    pictures.set(key, { img, ready });
  }
  return pictures.get(key).ready;
}
export async function decodePlayAssets(keys) {
  await Promise.all(keys.map(decode));
}
export function getPlayImage(key) {
  return pictures.get(key)?.img || null;
}
export async function preparePlay(save) {
  const { local, away } = visit(save);
  const ids = [local.map, away.map, atlas(local.npc[2]), atlas(away.npc[2])];
  if (save.family === 6) ids.push('crossing-cast', 'pier-cast');
  await decodePlayAssets(ids);
}
const canvas = (w, h) =>
  Object.assign(document.createElement('canvas'), { width: w, height: h });
const clipCache = new Map();
function clipped(key, points) {
  const cacheKey = key + ':' + points.join(',');
  const cached = clipCache.get(cacheKey);
  if (cached) return cached;
  const x = [],
    y = [];
  for (let i = 0; i < points.length; i += 2) {
    x.push(points[i]);
    y.push(points[i + 1]);
  }
  const left = Math.min(...x),
    top = Math.min(...y);
  const mask = canvas(Math.max(...x) - left, Math.max(...y) - top),
    c = mask.getContext('2d');
  c.translate(-left, -top);
  c.beginPath();
  x.forEach((a, i) => c.lineTo(a, y[i]));
  c.closePath();
  c.clip();
  c.drawImage(pictures.get(key).img, 0, 0, W, H);
  const entry = [mask, left, top];
  clipCache.set(cacheKey, entry);
  return entry;
}

// Same ordered planes in both paths. Only the small moving sprites are uploaded
// each frame. The camera and the ground share the original 1672 × 941 foot grid.
export function createStage(screen, save) {
  let gl;
  try {
    gl = screen.getContext('webgl2', { alpha: false, antialias: false });
  } catch {
    gl = null;
  }
  const web = gl
    ? new WebGLRenderer({ canvas: screen, context: gl, alpha: false })
    : null;
  const flat = web ? null : screen.getContext('2d');
  const scene = new Scene();
  const camera = new OrthographicCamera(0, W, 0, -H, 0.1, 10);
  camera.position.z = 5;
  const planes = [];
  let sortedPlanes = [];
  let width,
    height,
    zoom,
    ox = 0,
    oy = 0,
    place,
    dirty = true,
    needsSort = true,
    lastOx = NaN,
    lastOy = NaN,
    lastHeroKey = '',
    lastFitted = null,
    lastDone = null,
    placeAway = false,
    keepsakePlanes = [];
  function add(image, x, y, w = image.width, h = image.height) {
    const p = { image, x, y, w, h, order: planes.length, ctx: null };
    if (web) {
      const tex = new Texture(image);
      tex.colorSpace = SRGBColorSpace;
      tex.magFilter =
        image instanceof HTMLCanvasElement ? NearestFilter : LinearFilter;
      tex.minFilter = LinearFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      const mat = new MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      const mesh = new Mesh(new PlaneGeometry(w, h), mat);
      scene.add(mesh);
      Object.assign(p, { mesh, tex });
    }
    planes.push(p);
    return p;
  }
  function clear() {
    for (const p of planes)
      if (p.mesh) {
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        p.tex.dispose();
        scene.remove(p.mesh);
      }
    planes.length = 0;
    sortedPlanes = [];
    keepsakePlanes = [];
    customPlanes = [];
    dirty = true;
    needsSort = true;
  }
  function fit() {
    const w = screen.clientWidth || W,
      h = screen.clientHeight || H;
    if (width === w && height === h) return false;
    width = w;
    height = h;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.65);
    if (web) {
      web.setPixelRatio(ratio);
      web.setSize(w, h, false);
    } else {
      screen.width = Math.round(w * ratio);
      screen.height = Math.round(h * ratio);
    }
    zoom = Math.max(w / W, h / H);
    return true;
  }
  let hero, staff, doorway, focusXs;
  function set(loc, away) {
    clear();
    place = loc;
    placeAway = !!away;
    add(pictures.get(loc.map).img, 0, 0, W, H);
    const atHome = !away && save.family === 0;
    doorway = atHome ? add(...doorwayLayer(save)) : null;
    keepsakePlanes =
      !away && save.family !== 0
        ? householdKeepsakes(save).map((item) => {
            const p = add(item.canvas, item.x, item.y);
            p.fixedOrder = item.order;
            return p;
          })
        : [];
    const cast = [loc.npc];
    if (!away && save.family === 6) {
      // 鱼贩和船娘由雾夜的决定带回来，不受眼前手法影响。
      cast.push([loc.x - 122, Math.max(498, loc.y - 15), save.b ? 6 : 10]);
    }
    // Frame the conversation at the bridge. Granny waves from the doorway
    // when the player can see it, without pulling the camera away from the porter.
    focusXs = cast.map(([x]) => x);
    if (atHome && save.a === 1 && save.b === 0)
      cast.push([1140, 302, 20, true]);
    staff = cast.map(([x, y, id, waving = false]) =>
      Object.assign(add(canvas(224, 205), x - 112, y - 181), {
        id,
        foot: y,
        waving,
      }),
    );
    hero = add(canvas(224, 205), 0, 0);
    for (const pts of maps[loc.map].front) add(...clipped(loc.map, pts));
    for (let i = 0; i < planes.length; i++) {
      const p = planes[i];
      if (p === hero || staff.includes(p)) continue;
      p.order = p.fixedOrder ?? (i === 0 ? 0 : p.y + p.h);
      if (p.mesh) {
        p.mesh.position.set(p.x + p.w / 2, -p.y - p.h / 2, 0);
        p.mesh.renderOrder = p.order;
      }
    }
    for (const p of staff) {
      p.order = p.foot;
      if (p.mesh) {
        p.mesh.position.set(p.x + p.w / 2, -p.y - p.h / 2, 0);
        p.mesh.renderOrder = p.order;
      }
    }
    lastOx = NaN;
    lastOy = NaN;
    lastHeroKey = '';
    lastFitted = null;
    lastDone = !!save.state.done;
    dirty = true;
    needsSort = true;
  }
  function sprite(p, x, y, frame, fn) {
    const nextX = x - 112,
      nextY = y - 181;
    const moved = p.x !== nextX || p.y !== nextY;
    p.x = nextX;
    p.y = nextY;
    if (p.order !== y) {
      p.order = y;
      needsSort = true;
    }
    if (p.frame === frame) return moved;
    p.frame = frame;
    const c = (p.ctx ??= p.image.getContext('2d'));
    c.clearRect(0, 0, 224, 205);
    c.imageSmoothingEnabled = false;
    c.fillStyle = '#32162265';
    c.beginPath();
    c.ellipse(112, 179, 36, 9, 0, 0, Math.PI * 2);
    c.fill();
    c.save();
    c.translate(112, 180);
    fn(c);
    c.restore();
    if (p.tex) p.tex.needsUpdate = true;
    return true;
  }
  function render(player, phase, facing, impact) {
    const resized = fit();
    const x = Math.round(player.x),
      y = Math.round(player.y);
    // Frame both participants in portrait mode. Ease the camera back onto the
    // player once they walk away. For the tide house include the third person.
    const half = width / zoom / 2;
    const mid = (Math.min(x, ...focusXs) + Math.max(x, ...focusXs)) / 2;
    const reach = Math.max(0, half - 75);
    const nearby = clamp((410 - Math.abs(x - place.npc[0])) / 140, 0, 1);
    const focus = x + clamp(mid - x, -reach, reach) * nearby;
    ox = clamp(Math.round(focus - half), 0, W - width / zoom);
    oy = clamp(y - (height / zoom) * 0.58, 0, H - height / zoom);
    const stature =
      place.map === 'kitchen' || place.map === 'depot' ? 166 : 150;
    const step = phase === 0 ? -1 : Math.round((phase * 8) / Math.PI) % 16;
    const heroKey = `${x},${y},${facing}${step}`;
    let changed =
      dirty ||
      resized ||
      ox !== lastOx ||
      oy !== lastOy ||
      heroKey !== lastHeroKey;
    if (heroKey !== lastHeroKey) {
      sprite(hero, x, y, facing + step, (c) => {
        drawWalker(c, save.look, 0, 0, stature, phase, facing);
        if (save.family === 0 && save.b === 1)
          stitchedCuff(c, step, facing, stature);
      });
      if (hero.mesh) {
        hero.mesh.position.set(hero.x + hero.w / 2, -hero.y - hero.h / 2, 0);
        hero.mesh.renderOrder = hero.order;
      }
      lastHeroKey = heroKey;
    }
    const fitted = !!doorway && save.a === 1 && save.b === 1 && save.state.done;
    if (fitted !== lastFitted) {
      if (doorway?.mesh) doorway.mesh.visible = !fitted;
      lastFitted = fitted;
      changed = true;
    }
    const doneNow = !!save.state.done;
    if (
      !placeAway &&
      keepsakePlanes.length &&
      doneNow !== lastDone
    ) {
      const updated = householdKeepsakes(save);
      keepsakePlanes.forEach((p, idx) => {
        const next = updated[idx];
        if (!next) return;
        const c = p.image.getContext('2d');
        c.clearRect(0, 0, p.image.width, p.image.height);
        c.drawImage(next.canvas, 0, 0);
        p.x = next.x;
        p.y = next.y;
        p.order = next.order;
        if (p.mesh) {
          p.mesh.position.set(p.x + p.w / 2, -p.y - p.h / 2, 0);
          p.mesh.renderOrder = p.order;
        }
        if (p.tex) p.tex.needsUpdate = true;
      });
      lastDone = doneNow;
      needsSort = true;
      changed = true;
    }
    const pose = clamp(Math.floor(impact * 6), 0, 4);
    for (const p of staff) {
      const frame = p.waving ? 4 : pose;
      const flip = p.waving || p.x + 112 > x;
      const t = impact % 4;
      const swing = p.waving
        ? Math.round(4 * Math.sin(t * 11) * Math.max(0, 1 - t / 2))
        : 0;
      const key = `${frame}:${flip}:${swing}:${fitted}`;
      if (
        sprite(p, p.x + 112, p.foot, key, (c) => {
          if (flip) c.scale(-1, 1);
          c.drawImage(
            pictures.get(atlas(p.id)).img,
            frame * 224,
            (p.id % 4) * 192,
            224,
            192,
            -112,
            -166,
            224,
            192,
          );
          if (p.waving) waveSticks(c, swing);
          if (fitted) fittedPad(c, frame);
        })
      ) {
        changed = true;
      }
    }
    if (!changed) return;
    lastOx = ox;
    lastOy = oy;
    dirty = false;
    if (web) {
      Object.assign(camera, {
        left: ox,
        right: ox + width / zoom,
        top: -oy,
        bottom: -oy - height / zoom,
      });
      camera.updateProjectionMatrix();
      web.render(scene, camera);
    } else {
      if (needsSort) {
        sortedPlanes = [...planes].sort((a, b) => a.order - b.order);
        needsSort = false;
      }
      const scale = (zoom * screen.width) / width;
      flat.setTransform(scale, 0, 0, scale, -ox * scale, -oy * scale);
      for (const p of sortedPlanes) {
        if (p === doorway && fitted) continue;
        flat.imageSmoothingEnabled = p.image instanceof HTMLImageElement;
        flat.drawImage(p.image, p.x, p.y, p.w, p.h);
      }
    }
  }
  let customPlanes = [];
  function setCustomLayers(items = []) {
    for (const p of customPlanes) {
      if (p.mesh) {
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        p.tex.dispose();
        scene.remove(p.mesh);
      }
      const idx = planes.indexOf(p);
      if (idx >= 0) planes.splice(idx, 1);
    }
    customPlanes = items.map((item) => {
      const p = add(item.canvas, item.x, item.y);
      p.order = item.order ?? item.y + item.canvas.height;
      p.fixedOrder = p.order;
      if (p.mesh) {
        p.mesh.position.set(p.x + p.w / 2, -p.y - p.h / 2, 0);
        p.mesh.renderOrder = p.order;
      }
      return p;
    });
    needsSort = true;
    dirty = true;
  }
  return {
    set,
    render,
    setCustomLayers,
    project: (x, y) => [(x - ox) * zoom, (y - oy) * zoom],
    unproject: (x, y) => [x / zoom + ox, y / zoom + oy],
    destroy() {
      clear();
      web?.dispose();
      web?.forceContextLoss();
    },
  };
}
