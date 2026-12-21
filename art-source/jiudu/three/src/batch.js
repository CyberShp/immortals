// Three.js orthographic sprite & effects batch. Positions, clipping polygons,
// the two banks and the player all use the same projected pixel coordinate system.
import {
  WebGLRenderer,
  Scene,
  OrthographicCamera,
  BufferGeometry,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  Texture,
  DataTexture,
  Mesh,
  ShaderMaterial,
  DoubleSide,
  DynamicDrawUsage,
  NearestFilter,
  LinearFilter,
  ShapeUtils,
  Vector2,
  CustomBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  REVISION,
} from '../vendor/three.module.min.js';

const W = 1672,
  H = 941,
  STRIDE = 9;
const vertexShader = `
  attribute vec4 tint;
  varying vec4 vTint;
  varying vec2 vUV;
  void main() {
    vUV = uv;
    vTint = tint;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const fragmentShader = `
  uniform sampler2D atlas;
  varying vec4 vTint;
  varying vec2 vUV;
  void main() {
    // Atlases, interface colors and display use the same authored sRGB bytes.
    // GPU uploads have premultiplied alpha to protect fine transparent edges.
    vec4 texel = texture2D(atlas, vUV);
    gl_FragColor = texel * vec4(vTint.rgb * vTint.a, vTint.a);
  }`;
const white = [1, 1, 1, 1],
  colors = new Map();
function rgba(c) {
  if (typeof c !== 'string') return c;
  if (colors.has(c)) return colors.get(c);
  let s = c.replace('#', '');
  if (s.length === 3)
    s = s
      .split('')
      .map((a) => a + a)
      .join('');
  const v = [0, 2, 4, 6].map((i) =>
    i < s.length ? parseInt(s.slice(i, i + 2), 16) / 255 : 1,
  );
  colors.set(c, v);
  return v;
}
function solid() {
  return new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
}
function mist() {
  const pixels = new Uint8Array(128 * 128 * 4);
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 128; x++) {
      const a = Math.max(0, 1 - Math.hypot(x - 63.5, y - 63.5) / 64);
      pixels.set([255, 255, 255, Math.round(255 * a)], 4 * (128 * y + x));
    }
  return new DataTexture(pixels, 128, 128);
}
export class Batch {
  constructor(canvas, images) {
    this.revision = REVISION;
    this.gpu = new WebGLRenderer({
      canvas,
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.gpu.setSize(W, H, false);
    this.gpu.setClearColor(0x17131b);
    this.scene = new Scene();
    this.camera = new OrthographicCamera(0, W, 0, H, 0.1, 100);
    this.camera.position.z = 10;
    this.shaders = [];
    this.maps = {};
    const register = (key, t, linear = false) => {
      t.flipY = false;
      t.generateMipmaps = false;
      t.premultiplyAlpha = true;
      t.minFilter = t.magFilter = linear ? LinearFilter : NearestFilter;
      t.needsUpdate = true;
      const mat = new ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: { atlas: { value: t } },
        side: DoubleSide,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
      });
      mat.forceSinglePass = true;
      this.maps[key] = {
        slot: this.shaders.length,
        width: t.image.width,
        height: t.image.height,
      };
      this.shaders.push(mat);
    };
    register('_solid', solid());
    register('_mist', mist(), true);
    for (const [key, img] of Object.entries(images)) {
      if (key.startsWith('ui-') || key === 'outer.png' || key === 'shop.png')
        continue;
      register(key, new Texture(img), key.startsWith('bridge-'));
      if (key === 'bundle.png') register('_bag', new Texture(img), true);
    }
    this.geo = new BufferGeometry();
    this.allocate(32768);
    this.mesh = new Mesh(this.geo, this.shaders);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    // Submission order is the authored paint order, including translucent props.
    this.gpu.sortObjects = false;
    this.begin(false);
  }
  allocate(n) {
    const prev = this.array;
    this.array = new Float32Array(n * STRIDE);
    if (prev) this.array.set(prev);
    this.buffer = new InterleavedBuffer(this.array, STRIDE).setUsage(
      DynamicDrawUsage,
    );
    for (const [name, size, offset] of [
      ['position', 3, 0],
      ['uv', 2, 3],
      ['tint', 4, 5],
    ]) {
      this.geo.setAttribute(
        name,
        new InterleavedBufferAttribute(this.buffer, size, offset),
      );
    }
  }
  begin(bridge) {
    this.bridge = bridge;
    this.geo.clearGroups();
    this.active = null;
    this.count = 0;
    this.stack = [];
    this.setTransform(1, 0, 0, 1, 0, 0);
  }
  finish() {
    if (this.stack.length) throw Error('Unbalanced sprite transforms');
    this.buffer.clearUpdateRanges();
    this.buffer.addUpdateRange(0, this.count * STRIDE);
    this.buffer.needsUpdate = true;
    this.geo.setDrawRange(0, this.count);
    this.gpu.render(this.scene, this.camera);
  }
  use(tex) {
    if (!this.active || tex.slot !== this.active.materialIndex) {
      this.geo.addGroup(this.count, 0, tex.slot);
      this.active = this.geo.groups[this.geo.groups.length - 1];
    }
  }
  save() {
    this.stack.push([this.a, this.b, this.c, this.d, this.e, this.f]);
  }
  restore() {
    this.setTransform(...this.stack.pop());
  }
  setTransform(a, b, c, d, e, f) {
    Object.assign(this, { a, b, c, d, e, f });
  }
  transform(a, b, c, d, e, f) {
    this.setTransform(
      this.a * a + this.c * b,
      this.b * a + this.d * b,
      this.a * c + this.c * d,
      this.b * c + this.d * d,
      this.a * e + this.c * f + this.e,
      this.b * e + this.d * f + this.f,
    );
  }
  translate(x, y) {
    this.transform(1, 0, 0, 1, x, y);
  }
  scale(x, y) {
    this.transform(x, 0, 0, y, 0, 0);
  }
  rotate(a) {
    const s = Math.sin(a),
      c = Math.cos(a);
    this.transform(c, s, -s, c, 0, 0);
  }
  vertex(x, y, u, v, color, alpha) {
    if (this.count * STRIDE >= this.array.length) this.allocate(this.count * 2);
    const buf = this.array,
      i = this.count++ * STRIDE;
    this.active.count++;
    buf[i] = this.a * x + this.c * y + this.e;
    buf[i + 1] = this.b * x + this.d * y + this.f;
    buf[i + 2] = 0;
    buf[i + 3] = u;
    buf[i + 4] = v;
    buf[i + 5] = color[0];
    buf[i + 6] = color[1];
    buf[i + 7] = color[2];
    buf[i + 8] = (color[3] ?? 1) * alpha;
  }
  quad(tex, x, y, w, h, c, alpha, u = 0, v = 0, r = 1, b = 1) {
    if (alpha <= 0 || w === 0 || h === 0) return;
    this.use(tex);
    this.vertex(x, y, u, v, c, alpha);
    this.vertex(x + w, y, r, v, c, alpha);
    this.vertex(x + w, y + h, r, b, c, alpha);
    this.vertex(x, y, u, v, c, alpha);
    this.vertex(x + w, y + h, r, b, c, alpha);
    this.vertex(x, y + h, u, b, c, alpha);
  }
  img(name, x, y, w, h, sx = 0, sy = 0, sw, sh, alpha = 1) {
    const tex = this.maps[this.bridge && name === 'bundle.png' ? '_bag' : name];
    if (!tex) throw Error('Missing atlas ' + name);
    const { width: tw, height: th } = tex;
    sw ??= tw;
    sh ??= th;
    this.quad(
      tex,
      x,
      y,
      w ?? sw,
      h ?? sh,
      white,
      alpha,
      sx / tw,
      sy / th,
      (sx + sw) / tw,
      (sy + sh) / th,
    );
  }
  rect(x, y, w, h, color, alpha = 1) {
    this.quad(this.maps._solid, x, y, w, h, rgba(color), alpha);
  }
  fog(x, y, rx, ry, color, alpha = 1) {
    this.quad(
      this.maps._mist,
      x - rx,
      y - ry,
      2 * rx,
      2 * ry,
      rgba(color),
      alpha,
    );
  }
  line(x, y, a, b, color, width = 1, alpha = 1) {
    const dx = a - x,
      dy = b - y,
      len = Math.hypot(dx, dy);
    if (!len) return;
    const u = (dy * 0.5 * width) / len,
      v = (-dx * 0.5 * width) / len,
      c = rgba(color);
    this.use(this.maps._solid);
    this.vertex(x + u, y + v, 0, 0, c, alpha);
    this.vertex(a + u, b + v, 0, 0, c, alpha);
    this.vertex(a - u, b - v, 0, 0, c, alpha);
    this.vertex(x + u, y + v, 0, 0, c, alpha);
    this.vertex(a - u, b - v, 0, 0, c, alpha);
    this.vertex(x - u, y - v, 0, 0, c, alpha);
  }
  ellipse(x, y, rx, ry, color, alpha = 1) {
    const c = rgba(color),
      steps = 24;
    this.use(this.maps._solid);
    for (let i = 0; i < steps; i++) {
      const a = (i * 2 * Math.PI) / steps,
        b = ((i + 1) * 2 * Math.PI) / steps;
      this.vertex(x, y, 0, 0, c, alpha);
      this.vertex(x + Math.cos(a) * rx, y + Math.sin(a) * ry, 0, 0, c, alpha);
      this.vertex(x + Math.cos(b) * rx, y + Math.sin(b) * ry, 0, 0, c, alpha);
    }
  }
  polygon(points, name, tint, uv, alpha, alphas, vertexColors) {
    const tex = this.maps[name];
    const tris = ShapeUtils.triangulateShape(
      points.map(([x, y]) => new Vector2(x, y)),
      [],
    );
    this.use(tex);
    for (const tri of tris)
      for (const i of tri) {
        this.vertex(
          points[i][0],
          points[i][1],
          uv ? uv[i][0] / tex.width : 0,
          uv ? uv[i][1] / tex.height : 0,
          vertexColors ? rgba(vertexColors[i]) : tint,
          alpha * (alphas ? alphas[i] : 1),
        );
      }
  }
  poly(pts, color, a = 1) {
    this.polygon(pts, '_solid', rgba(color), null, a);
  }
  polyColors(pts, cols) {
    this.polygon(pts, '_solid', white, null, 1, null, cols);
  }
  texPoly(name, pts, uv, alpha = 1, alphas = null) {
    this.polygon(pts, name, white, uv, alpha, alphas);
  }
}
