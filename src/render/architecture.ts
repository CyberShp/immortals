import {
  Assets,
  Container,
  Geometry,
  GlProgram,
  Mesh,
  RenderTarget,
  Shader,
  Sprite,
  State,
  Texture,
  UniformGroup,
  type Renderer,
} from 'pixi.js';
import { uv, V4 } from './world-v4';
import { architecturalProjection, cameraDepthGl } from './architecture-actors';
import { loadCanopies } from './architecture-canopies';
import { surfaceTangents, pbrSurfaceGlsl } from './architecture-lighting';
import { groundSurfaceGlsl } from './architecture-ground';
import {
  loadModelTextures,
  type BaseColorTexture,
  type GltfTextureCatalog,
  type TextureRequest,
} from './architecture-textures';

export const architectureEnvironment = 'architecture/environment.webp';
export const architectureFinishes = 'architecture/finishes.webp';

type Vec = number[];
type Accessor = {
  bufferView: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: string;
  normalized?: boolean;
  min?: Vec;
  max?: Vec;
};
interface ModelNode {
  name?: string;
  children?: number[];
  mesh?: number;
  translation?: Vec;
  rotation?: Vec;
  scale?: Vec;
  matrix?: Vec;
  extras?: {
    asset?: string;
    label?: string;
    depth?: number;
    terrain?: boolean;
    cutaway?: boolean;
    interiorOnly?: boolean;
  };
}
interface Gltf extends GltfTextureCatalog {
  scene?: number;
  scenes: { nodes: number[] }[];
  nodes: ModelNode[];
  meshes: {
    name?: string;
    extras?: { finish?: string };
    primitives: {
      attributes: {
        POSITION: number;
        NORMAL: number;
        COLOR_0?: number;
        TEXCOORD_0?: number;
      };
      indices?: number;
      material?: number;
      mode?: number;
    }[];
  }[];
  bufferViews: {
    byteOffset?: number;
    byteStride?: number;
    byteLength: number;
  }[];
  accessors: Accessor[];
  materials?: {
    doubleSided?: boolean;
    alphaMode?: 'OPAQUE' | 'MASK' | 'BLEND';
    alphaCutoff?: number;
    normalTexture?: BaseColorTexture & { scale?: number };
    pbrMetallicRoughness?: {
      baseColorFactor?: Vec;
      baseColorTexture?: BaseColorTexture;
      metallicRoughnessTexture?: BaseColorTexture;
      metallicFactor?: number;
      roughnessFactor?: number;
    };
  }[];
}
const {
  origin,
  dx: projectionX,
  dy: projectionY,
  height: heightScale,
} = architecturalProjection;
const vertexSource = `
precision highp float;
attribute vec3 aPosition;
attribute vec4 aNormal;
attribute vec4 aBaseColor;
attribute vec2 aModelUV;
#ifdef XF_PBR
attribute vec4 aTangent;
varying vec4 vTangent;
#endif
varying vec2 vModelUV;
uniform mat3 uProjectionMatrix, uWorldTransformMatrix, uTransformMatrix;
varying vec4 vNormal;
varying vec4 vBaseColor;
varying vec3 vPoint;
${cameraDepthGl}
void main() {
  vec2 map = vec2(${origin[0]} + ${projectionX} * (aPosition.x - aPosition.z),
                  ${origin[1]} + ${projectionY} * (aPosition.x + aPosition.z) - 106.0 * aPosition.y);
  vec3 clip = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(map, 1.0);
  // The camera looks along the null space of the map projection.
  float depth = dot(aPosition, vec3(1.0, ${(2 * projectionY) / heightScale}, 1.0));
  gl_Position = vec4(clip.xy, cameraDepth(depth), 1.0);
  vModelUV=aModelUV;
#ifdef XF_PBR
  vTangent=aTangent;
#endif
  vNormal = aNormal;
  vPoint = aPosition;
  vBaseColor = aBaseColor;
}`;
// A single light-space pass serves the static map, including roofs over porches,
// furniture under eaves, and the ground around a building's footprint.
const shadowResolution = 2048;
const contactResolution = 1024;
const sunSlope = { x: -0.22, z: 0.065 };
const lightSpace = `
uniform vec4 uShadowBounds;
uniform vec2 uShadowHeight;
vec3 incidentSun() { return normalize(vec3(${sunSlope.x}, 1.0, ${sunSlope.z})); }
vec2 lightUV(vec3 p) {
  return (p.xz - p.y * vec2(${sunSlope.x}, ${sunSlope.z}) - uShadowBounds.xy) * uShadowBounds.zw;
}
`;
const shadowVertex = `
precision highp float;
attribute vec3 aPosition;
varying float vHeight;
varying float vFootHeight;
${lightSpace}
void main() {
  vHeight = (aPosition.y - uShadowHeight.x) * uShadowHeight.y;
  vFootHeight=aPosition.y;
  gl_Position = vec4(lightUV(aPosition)*2.0-1.0, 0.98-1.96*vHeight, 1.0);
}`;
const shadowFragment = `
precision highp float;
varying float vHeight;
void main() {
  float h = clamp(vHeight,0.0,1.0)*255.0;
  gl_FragColor = vec4(floor(h)/255.0,fract(h),0.0,1.0);
}`;
const contactFragment = `
precision highp float;
varying float vFootHeight;
void main() {
  // Only geometry next to the ground contributes: roofs cannot hide wall feet.
  if(vFootHeight>.28 || vFootHeight<-.08)discard;
  gl_FragColor=vec4(1.0);
}`;
const fragmentSource = `
precision highp float;
varying vec4 vNormal;
varying vec4 vBaseColor;
varying vec3 vPoint;
uniform vec4 uColor;
uniform sampler2D uShadowMap, uContactMap, uFinishAtlas, uFinishMean, uModelTexture;
uniform float uAlphaCutoff;
varying vec2 vModelUV;
uniform vec2 uAtlasInset;
${lightSpace}
${pbrSurfaceGlsl}
float lit(vec2 coord, float h, vec2 offset) {
  vec2 packedHeight = texture2D(uShadowMap, coord + offset/${shadowResolution}.0).rg;
  return step(dot(packedHeight,vec2(1.0,1.0/255.0)),h);
}
float shadowVisibility(vec2 coord,float height,float radius) {
  return 0.25 * (lit(coord,height,radius*vec2(-0.9,-0.4)) + lit(coord,height,radius*vec2(0.4,-0.9))
               + lit(coord,height,radius*vec2(0.9,0.4)) + lit(coord,height,radius*vec2(-0.4,0.9)));
}
vec3 sampleFinish(vec2 uv, vec2 cell) {
  vec2 repeatUV=mix(uAtlasInset,1.0-uAtlasInset,fract(uv));
  return texture2D(uFinishAtlas,(cell+repeatUV)*vec2(.25,.5)).rgb;
}
${groundSurfaceGlsl}
vec3 finishColor(vec3 material, float kind, vec3 normal) {
  if (kind<.5) return material;
  vec2 cell=vec2(mod(kind-1.0,4.0),floor((kind-1.0)/4.0));
  vec3 average=texture2D(uFinishMean,(cell+.5)*vec2(.25,.5)).rgb;
  vec3 w=pow(abs(normal),vec3(6.0));
  w/=max(w.x+w.y+w.z,0.0001);
  vec2 scale=kind==2.0 ? vec2(2.4,.75) : (kind==3.0 ? vec2(1.1,.85) : vec2(1.35));
  vec3 detail=vec3(0.0);
  if(w.x>.001) detail+=w.x*sampleFinish(vPoint.zy*scale,cell);
  if(w.y>.001) detail+=w.y*sampleFinish(vPoint.xz*scale,cell);
  if(w.z>.001) detail+=w.z*sampleFinish(vPoint.xy*scale,cell);
  // Normalise each natural-colour swatch to its mean so the lacquer, stone
  // and bronze keep the artist's glTF palette as well as the source grain.
  vec3 ratio=clamp((detail+.07)/(average+.07),.42,1.8);
  return material*mix(vec3(1.0),ratio*sqrt(ratio),.83);
}
void main() {
  vec3 n = normalize(vNormal.xyz);
  float sun = max(dot(n, incidentSun()), 0.0);
  vec3 sky = mix(vec3(0.42,0.47,0.53), vec3(0.71,0.76,0.81), 0.5 + 0.5*n.y);
  // Slope-dependent bias prevents self-shadow speckles on steep roofs.
  float height=(vPoint.y+0.010+0.035*(1.0-sun)-uShadowHeight.x)*uShadowHeight.y;
  vec2 coord=lightUV(vPoint);
  float finish=vNormal.w;
  if (finish < -0.5) {
    // Broad roof shadows and a tighter near-ground contact band are separate.
    float blocker=dot(texture2D(uShadowMap,coord).rg,vec2(1.,1./255.));
    float gap=max(0.,(blocker-height)/uShadowHeight.y);
    float radius=1.25+2.6*smoothstep(.04,.9,gap);
    float visibility=.5*(shadowVisibility(coord,height,radius)+shadowVisibility(coord,height,radius*.46));
    vec2 texel=vec2(1.25/${contactResolution}.0);
    float contact=.2*(texture2D(uContactMap,coord).r
      +texture2D(uContactMap,coord+texel).r+texture2D(uContactMap,coord-texel).r
      +texture2D(uContactMap,coord+vec2(texel.x,-texel.y)).r
      +texture2D(uContactMap,coord+vec2(-texel.x,texel.y)).r);
    float alpha=clamp(.27*(1.-visibility)+.18*contact,0.,.44);
    vec4 paving=vec4(0.0);
    if(finish < -1.5) {
      vec2 map=vec2(${origin[0]}+${projectionX}*(vPoint.x-vPoint.z),
                    ${origin[1]}+${projectionY}*(vPoint.x+vPoint.z));
      paving=stoneSurface(vPoint,map/vec2(${V4.width}.0,${V4.height}.0));
    }
    float opacity=paving.a+(1.-paving.a)*alpha;
    if(opacity<.001)discard;
    vec3 color=paving.rgb*paving.a*(1.-alpha)+vec3(.19,.21,.23)*alpha;
    gl_FragColor=vec4(color,opacity);
    return;
  }
  float visibility=shadowVisibility(coord,height,1.);
  vec3 baseColor=vBaseColor.rgb;
  float baseAlpha=vBaseColor.a;
  if (finish>7.5) {
    vec4 painted=texture2D(uModelTexture,vModelUV,-.35);
    vec3 linearPaint=mix(painted.rgb/12.92,pow((painted.rgb+.055)/1.055,vec3(2.4)),step(vec3(.04045),painted.rgb));
    baseColor*=linearPaint;
    if(uAlphaCutoff>=0.0) {baseAlpha*=painted.a; if(baseAlpha<uAlphaCutoff)discard;}
  } else baseColor=finishColor(baseColor,finish,n);
  #ifdef XF_PBR
  vec3 linear=sculptLight(baseColor,surfaceNormal(n),visibility);
  #else
  vec3 linear = baseColor * (sky * mix(0.80,1.0,visibility) + vec3(0.52,0.46,0.37) * sun * visibility);
  if (finish==3.0 || finish==4.0) {
    vec3 halfVector=normalize(incidentSun()+normalize(vec3(1.,.76,1.)));
    float ridge=pow(max(dot(n,halfVector),0.),finish<3.5?18.:28.);
    linear+=vec3(.042,.047,.051)*ridge*visibility*(finish<3.5?1.:1.8);
  }
  #endif
  vec3 srgb = mix(12.92 * linear, 1.055 * pow(max(linear, vec3(0.0)), vec3(1.0/2.4)) - 0.055, step(vec3(0.0031308),linear));
  float alpha = baseAlpha * uColor.a;
  gl_FragColor = vec4(srgb * uColor.rgb * alpha, alpha);
}`;

function matrix(node: ModelNode): Vec {
  if (node.matrix) return node.matrix;
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const [a, b, c] = node.scale ?? [1, 1, 1];
  const [u, h, v] = node.translation ?? [0, 0, 0];
  return [
    a * (1 - 2 * (y * y + z * z)),
    a * 2 * (x * y + z * w),
    a * 2 * (x * z - y * w),
    0,
    b * 2 * (x * y - z * w),
    b * (1 - 2 * (x * x + z * z)),
    b * 2 * (y * z + x * w),
    0,
    c * 2 * (x * z + y * w),
    c * 2 * (y * z - x * w),
    c * (1 - 2 * (x * x + y * y)),
    0,
    u,
    h,
    v,
    1,
  ];
}

function multiply(a: Vec, b: Vec) {
  const out = new Array<number>(16);
  for (let col = 0; col < 4; col++)
    for (let row = 0; row < 4; row++)
      out[4 * col + row] =
        a[row] * b[4 * col] +
        a[4 + row] * b[4 * col + 1] +
        a[8 + row] * b[4 * col + 2] +
        a[12 + row] * b[4 * col + 3];
  return out;
}

function readGlb(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  if (
    view.getUint32(0, true) !== 0x46546c67 ||
    view.getUint32(4, true) !== 2 ||
    view.getUint32(8, true) !== buffer.byteLength
  )
    throw Error('地图模型文件不完整');
  let doc: Gltf | undefined,
    binary = 0;
  for (let offset = 12; offset < buffer.byteLength;) {
    const size = view.getUint32(offset, true),
      kind = view.getUint32(offset + 4, true);
    if (kind === 0x4e4f534a)
      doc = JSON.parse(
        new TextDecoder().decode(new Uint8Array(buffer, offset + 8, size)),
      );
    if (kind === 0x004e4942) binary = offset + 8;
    offset += 8 + size;
  }
  if (!doc || !binary) throw Error('地图模型缺少场景或网格');
  const gltf = doc,
    cached = new Map<number, Float32Array | Uint32Array>();
  function accessor(id: number) {
    const previous = cached.get(id);
    if (previous) return previous;
    const a = gltf.accessors[id],
      slice = gltf.bufferViews[a.bufferView];
    const components = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const read = {
      5121: (i: number) => view.getUint8(i),
      5123: (i: number) => view.getUint16(i, true),
      5125: (i: number) => view.getUint32(i, true),
      5126: (i: number) => view.getFloat32(i, true),
    }[a.componentType];
    const bytes = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
    if (!components || !read || !bytes)
      throw Error('地图模型使用了未知的顶点格式');
    const start = binary + (slice.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const stride = slice.byteStride ?? components * bytes;
    const out =
      a.componentType === 5126 || a.normalized
        ? new Float32Array(a.count * components)
        : new Uint32Array(a.count * components);
    for (let i = 0; i < a.count; i++)
      for (let c = 0; c < components; c++)
        out[i * components + c] =
          read(start + i * stride + c * bytes) /
          (a.normalized ? 2 ** (8 * bytes) - 1 : 1);
    cached.set(id, out);
    return out;
  }
  return { gltf, accessor, binary };
}

/** Find the continuous upper face of the paving slab. The island also
 * contains a cliff cap and thousands of separate tile faces at the same
 * location. Alpha-blending a shadow onto every one darkens the stone several times. */
function pavingSurface(
  mesh: Gltf['meshes'][number],
  accessor: ReturnType<typeof readGlb>['accessor'],
) {
  let largest = 0;
  let selected:
    | {
        primitive: Gltf['meshes'][number]['primitives'][number];
        indices: number[];
      }
    | undefined;
  for (const primitive of mesh.primitives) {
    const positions = accessor(primitive.attributes.POSITION),
      normals = accessor(primitive.attributes.NORMAL);
    const indices =
      primitive.indices === undefined ? undefined : accessor(primitive.indices);
    const planes = new Map<number, { area: number; indices: number[] }>();
    for (let i = 0; i < (indices?.length ?? positions.length / 3); i += 3) {
      const a = indices?.[i] ?? i,
        b = indices?.[i + 1] ?? i + 1,
        c = indices?.[i + 2] ?? i + 2;
      if (
        normals[a * 3 + 1] < 0.99 ||
        normals[b * 3 + 1] < 0.99 ||
        normals[c * 3 + 1] < 0.99
      )
        continue;
      const y = positions[a * 3 + 1];
      if (
        Math.abs(positions[b * 3 + 1] - y) > 1e-5 ||
        Math.abs(positions[c * 3 + 1] - y) > 1e-5
      )
        continue;
      const plane = planes.get(y) ?? { area: 0, indices: [] };
      plane.area += Math.abs(
        (positions[b * 3] - positions[a * 3]) *
          (positions[c * 3 + 2] - positions[a * 3 + 2]) -
          (positions[c * 3] - positions[a * 3]) *
            (positions[b * 3 + 2] - positions[a * 3 + 2]),
      );
      plane.indices.push(a, b, c);
      planes.set(y, plane);
    }
    for (const plane of planes.values())
      if (plane.area > largest) {
        largest = plane.area;
        selected = { primitive, indices: plane.indices };
      }
  }
  return selected;
}

function finishAverages(texture: Texture) {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 2;
  const cell = document.createElement('canvas');
  cell.width = cell.height = 32;
  const sample = cell.getContext('2d', { willReadFrequently: true })!;
  const means = canvas.getContext('2d')!;
  const image = texture.source.resource as CanvasImageSource;
  const w = texture.source.pixelWidth / 4,
    h = texture.source.pixelHeight / 2;
  for (let row = 0; row < 2; row++)
    for (let col = 0; col < 4; col++) {
      sample.drawImage(image, col * w, row * h, w, h, 0, 0, 32, 32);
      const values = sample.getImageData(0, 0, 32, 32).data,
        sums = [0, 0, 0];
      for (let i = 0; i < values.length; i += 4)
        for (let k = 0; k < 3; k++) sums[k] += values[i + k];
      means.fillStyle =
        'rgb(' + sums.map((x) => Math.round(x / 1024)).join(',') + ')';
      means.fillRect(col, row, 1, 1);
    }
  const result = Texture.from(canvas);
  result.source.scaleMode = 'nearest';
  return result;
}

/** Maximum projected world-pixel span of an actual placement using each material. */
function projectedMaterialSpans(doc: Gltf) {
  const spans = new Map<number, number>();
  function visit(index: number, parent?: Vec) {
    const node = doc.nodes[index];
    const local = matrix(node);
    const transform = parent ? multiply(parent, local) : local;
    if (node.mesh !== undefined) {
      for (const part of doc.meshes[node.mesh].primitives) {
        if (part.material === undefined) continue;
        const bounds = doc.accessors[part.attributes.POSITION];
        if (!bounds.min || !bounds.max) {
          spans.set(part.material, Infinity);
          continue;
        }
        let width = 0,
          height = 0;
        for (let axis = 0; axis < 3; axis++) {
          const length = bounds.max[axis] - bounds.min[axis];
          const i = axis * 4;
          width +=
            length * Math.abs(projectionX * (transform[i] - transform[i + 2]));
          height +=
            length *
            Math.abs(
              projectionY * (transform[i] + transform[i + 2]) -
                heightScale * transform[i + 1],
            );
        }
        spans.set(
          part.material,
          Math.max(spans.get(part.material) ?? 0, width, height),
        );
      }
    }
    for (const child of node.children ?? []) visit(child, transform);
  }
  for (const root of doc.scenes[doc.scene ?? 0].nodes) visit(root);
  return spans;
}

export async function loadArchitecture(base: string, renderer: Renderer) {
  const path = base + 'assets/architecture/map.glb';
  const [response, atlas, canopies, environment] = await Promise.all([
    fetch(path),
    Assets.load<Texture>({
      src: base + 'assets/' + architectureFinishes,
      data: { resolution: 1 },
    }),
    loadCanopies(base + 'assets/'),
    Assets.load<Texture>({
      src: base + 'assets/' + architectureEnvironment,
      data: { resolution: 1 },
    }),
  ]);
  const means = finishAverages(atlas);
  atlas.source.autoGenerateMipmaps = true;
  atlas.source.mipmapFilter = 'linear';
  if (!response.ok)
    throw Error('无法读取宗门建筑模型（' + response.status + '）');
  const buffer = await response.arrayBuffer();
  const { gltf, accessor, binary } = readGlb(buffer);
  const usedImages = new Map<number, TextureRequest>();
  const mobile =
    window.innerWidth <= 640 ||
    (window.matchMedia('(pointer: coarse)').matches &&
      Math.min(window.innerWidth, window.innerHeight) <= 640);
  const spans = mobile ? projectedMaterialSpans(gltf) : undefined;
  for (const [index, mat] of (gltf.materials ?? []).entries()) {
    const p = mat.pbrMetallicRoughness;
    // A close inspection at 1.5x still gets roughly 4–6 texels per world
    // pixel on a phone. The full hall and long painted scroll keep 2K.
    const span = spans?.get(index) ?? Infinity;
    const size = span >= 320 ? 2048 : span >= 130 ? 1024 : 512;
    for (const [entry, limit, albedo] of [
      [p?.baseColorTexture, mobile ? size : Infinity, true],
      [mat.normalTexture, mobile ? size / 2 : 2048, false],
      [
        p?.metallicRoughnessTexture,
        mobile ? Math.max(256, size / 4) : 1024,
        false,
      ],
    ] as const) {
      if (entry)
        usedImages.set(entry.index, {
          limit: Math.max(usedImages.get(entry.index)?.limit ?? 0, limit),
          albedo: albedo || !!usedImages.get(entry.index)?.albedo,
        });
    }
  }
  const modelTextures = await loadModelTextures(
    gltf,
    buffer,
    binary,
    response.url,
    usedImages,
    mobile,
  );
  const lightUniforms = new UniformGroup({
    uShadowBounds: { value: new Float32Array(4), type: 'vec4<f32>' },
    uShadowHeight: { value: new Float32Array(2), type: 'vec2<f32>' },
  });
  const shadowTarget = new RenderTarget({
    width: shadowResolution,
    height: shadowResolution,
    depth: true,
  });
  shadowTarget.colorTexture.scaleMode = 'nearest';
  const contactTarget = new RenderTarget({
    width: contactResolution,
    height: contactResolution,
    depth: true,
  });
  contactTarget.colorTexture.scaleMode = 'linear';
  const shaders = new Map<string, Shader>();
  function surfaceShader(
    image: number,
    alphaCutoff: number,
    pbrMaterial: number,
  ) {
    const mat = gltf.materials?.[pbrMaterial],
      p = mat?.pbrMetallicRoughness;
    const tone = mat?.normalTexture,
      mr = p?.metallicRoughnessTexture;
    const flags = pbrMaterial >= 0 ? '#define XF_PBR\n' : '';
    const key = image + ':' + alphaCutoff + ':' + pbrMaterial;
    const existing = shaders.get(key);
    if (existing) return existing;
    const shader = new Shader({
      glProgram: GlProgram.from({
        name: 'xianfu-architecture',
        vertex: flags + vertexSource,
        fragment: flags + fragmentSource,
      }),
      resources: {
        lightUniforms,
        ...(pbrMaterial >= 0
          ? {
              uNormalTexture:
                modelTextures.textures.get(tone?.index ?? -1)?.source ??
                Texture.WHITE.source,
              uMetalRoughTexture:
                modelTextures.textures.get(mr?.index ?? -1)?.source ??
                Texture.WHITE.source,
              surfaceUniforms: {
                uSurfaceParameters: {
                  value: new Float32Array([
                    tone ? (tone.scale ?? 1) : 0,
                    p?.roughnessFactor ?? 1,
                    p?.metallicFactor ?? 1,
                    0,
                  ]),
                  type: 'vec4<f32>',
                },
              },
            }
          : {}),
        uShadowMap: shadowTarget.colorTexture,
        uContactMap: contactTarget.colorTexture,
        uGroundTexture: environment.source,
        uFinishAtlas: atlas.source,
        uFinishMean: means.source,
        uModelTexture:
          modelTextures.textures.get(image)?.source ?? Texture.WHITE.source,
        atlasUniforms: {
          uAlphaCutoff: { value: alphaCutoff, type: 'f32' },
          uAtlasInset: {
            value: new Float32Array([
              4.5 / atlas.source.pixelWidth,
              2.25 / atlas.source.pixelHeight,
            ]),
            type: 'vec2<f32>',
          },
        },
      },
    });
    shaders.set(key, shader);
    return shader;
  }
  const state = new State();
  state.depthTest = true;
  state.depthMask = true;
  state.cullMode = 'back';
  const meshes = new Set<Container>(canopies.map((c) => c.sprite));
  let lightMinX = Infinity,
    lightMaxX = -Infinity,
    lightMinZ = Infinity,
    lightMaxZ = -Infinity,
    low = Infinity,
    high = -Infinity;
  const rootIds = gltf.scenes[gltf.scene ?? 0].nodes;
  const nameCounts = new Map<string, number>();
  for (const i of rootIds) {
    const name = gltf.nodes[i].name;
    if (name) nameCounts.set(name, 1 + (nameCounts.get(name) ?? 0));
  }
  const replacedRoots: string[] = [];
  const hasGeometry = (node: ModelNode): boolean =>
    node.mesh !== undefined ||
    !!node.children?.some((i) => hasGeometry(gltf.nodes[i]));
  const roots = rootIds.flatMap((rootId) => {
    let intentionallyHidden = false;
    const root = gltf.nodes[rootId],
      rootMatrix = matrix(root);
    const assetName = root.extras?.asset ?? root.name ?? '';
    const catcher = /^land-(main|east|south)-ground$/.test(assetName);
    const backdrop = assetName.startsWith('land-grove-');
    type Buffers = {
      visibility: number;
      image: number;
      pbrMaterial: number;
      alphaCutoff: number;
      positions: number[];
      normals: number[];
      colors: number[];
      indices: number[];
      uvs: number[];
    };
    const surfaces = new Map<string, Buffers>();
    let xmin = Infinity,
      xmax = -Infinity,
      ymin = Infinity,
      ymax = -Infinity,
      parts = 0;
    // Bit 1 is the normal exterior camera; bit 2 is the cutaway, inherited by children.
    function append(node: ModelNode, m: Vec, parentVisibility = 3) {
      const visibility =
        parentVisibility &
        (node.extras?.cutaway ? 1 : 3) &
        (node.extras?.interiorOnly ? 2 : 3);
      if (!visibility) {
        intentionallyHidden ||= hasGeometry(node);
        return;
      }
      if (
        node.mesh !== undefined &&
        (!catcher ||
          gltf.meshes[node.mesh].name ===
            assetName.replace(/-ground$/, '-paving'))
      ) {
        parts++;
        // Inverse-transpose via cofactors keeps cylinder and roof normals correct under non-uniform scale.
        const co = [
          m[5] * m[10] - m[6] * m[9],
          m[6] * m[8] - m[4] * m[10],
          m[4] * m[9] - m[5] * m[8],
          m[9] * m[2] - m[10] * m[1],
          m[10] * m[0] - m[8] * m[2],
          m[8] * m[1] - m[9] * m[0],
          m[1] * m[6] - m[2] * m[5],
          m[2] * m[4] - m[0] * m[6],
          m[0] * m[5] - m[1] * m[4],
        ];
        const sign = Math.sign(m[0] * co[0] + m[1] * co[1] + m[2] * co[2]) || 1;
        const source = gltf.meshes[node.mesh];
        const receiver = catcher ? pavingSurface(source, accessor) : undefined;
        const finish = catcher
          ? assetName === 'land-main-ground'
            ? -2
            : -1
          : ((
              {
                stone: 1,
                wood: 2,
                tile: 3,
                metal: 4,
                plaster: 5,
                rock: 6,
                foliage: 7,
              } as Record<string, number>
            )[source.extras?.finish ?? ''] ?? 0);
        for (const p of source.primitives) {
          if (catcher && p !== receiver?.primitive) continue;
          if ((p.mode ?? 4) !== 4) throw Error('地图模型需要三角网格');
          const pos = accessor(p.attributes.POSITION),
            nor = accessor(p.attributes.NORMAL);
          const mat = gltf.materials?.[p.material ?? -1],
            color = mat?.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1, 1];
          const rgba =
            p.attributes.COLOR_0 === undefined
              ? undefined
              : accessor(p.attributes.COLOR_0);
          const components = rgba ? rgba.length / (pos.length / 3) : 0;
          const textureInfo = mat?.pbrMetallicRoughness?.baseColorTexture,
            image = textureInfo?.index ?? -1;
          const transform = textureInfo?.extensions?.KHR_texture_transform;
          if ((transform?.texCoord ?? textureInfo?.texCoord ?? 0) !== 0)
            throw Error('建筑原画需要 TEXCOORD_0');
          if (image >= 0 && p.attributes.TEXCOORD_0 === undefined)
            throw Error('建筑原画缺少贴图坐标');
          const uv0 =
            p.attributes.TEXCOORD_0 === undefined
              ? undefined
              : accessor(p.attributes.TEXCOORD_0);
          const alphaCutoff =
            mat?.alphaMode === 'MASK'
              ? (mat.alphaCutoff ?? 0.5)
              : mat?.alphaMode === 'BLEND'
                ? 0
                : -1;
          const pbrMaterial =
            image >= 0 &&
            (mat?.normalTexture ||
              mat?.pbrMetallicRoughness?.metallicRoughnessTexture)
              ? p.material!
              : -1;
          const batchKey =
            visibility + ':' + image + ':' + alphaCutoff + ':' + pbrMaterial;
          let buffers = surfaces.get(batchKey);
          if (!buffers) {
            buffers = {
              visibility,
              image,
              pbrMaterial,
              alphaCutoff,
              positions: [],
              normals: [],
              colors: [],
              indices: [],
              uvs: [],
            };
            surfaces.set(batchKey, buffers);
          }
          const { positions, normals, colors, indices, uvs } = buffers;
          const cos = Math.cos(transform?.rotation ?? 0),
            sin = Math.sin(transform?.rotation ?? 0);
          const first = positions.length / 3;
          for (let i = 0; i < pos.length; i += 3) {
            const px = pos[i],
              py = pos[i + 1],
              pz = pos[i + 2];
            const x = m[0] * px + m[4] * py + m[8] * pz + m[12],
              y = m[1] * px + m[5] * py + m[9] * pz + m[13],
              z = m[2] * px + m[6] * py + m[10] * pz + m[14];
            positions.push(x, y, z);
            lightMinX = Math.min(lightMinX, x - sunSlope.x * y);
            lightMaxX = Math.max(lightMaxX, x - sunSlope.x * y);
            lightMinZ = Math.min(lightMinZ, z - sunSlope.z * y);
            lightMaxZ = Math.max(lightMaxZ, z - sunSlope.z * y);
            low = Math.min(low, y);
            high = Math.max(high, y);
            const sx = origin[0] + projectionX * (x - z),
              sy = origin[1] + projectionY * (x + z) - heightScale * y;
            xmin = Math.min(xmin, sx);
            xmax = Math.max(xmax, sx);
            ymin = Math.min(ymin, sy);
            ymax = Math.max(ymax, sy);
            const nx = nor[i],
              ny = nor[i + 1],
              nz = nor[i + 2];
            const ax = co[0] * nx + co[3] * ny + co[6] * nz,
              ay = co[1] * nx + co[4] * ny + co[7] * nz,
              az = co[2] * nx + co[5] * ny + co[8] * nz;
            const inv = sign / (Math.hypot(ax, ay, az) || 1);
            normals.push(ax * inv, ay * inv, az * inv, image >= 0 ? 8 : finish);
            const u = (uv0?.[(i / 3) * 2] ?? 0) * (transform?.scale?.[0] ?? 1),
              v = (uv0?.[(i / 3) * 2 + 1] ?? 0) * (transform?.scale?.[1] ?? 1);
            uvs.push(
              (transform?.offset?.[0] ?? 0) + cos * u - sin * v,
              (transform?.offset?.[1] ?? 0) + sin * u + cos * v,
            );
            const k = (i / 3) * components;
            colors.push(
              color[0] * (rgba?.[k] ?? 1),
              color[1] * (rgba?.[k + 1] ?? 1),
              color[2] * (rgba?.[k + 2] ?? 1),
              color[3] * (components === 4 ? rgba![k + 3] : 1),
            );
          }
          const order =
            receiver?.indices ??
            (p.indices === undefined ? undefined : accessor(p.indices));
          const count = order?.length ?? pos.length / 3;
          for (let i = 0; i < count; i += 3) {
            const a = first + (order?.[i] ?? i),
              b = first + (order?.[i + 1] ?? i + 1),
              c = first + (order?.[i + 2] ?? i + 2);
            indices.push(a, sign > 0 ? b : c, sign > 0 ? c : b);
            if (mat?.doubleSided)
              indices.push(a, sign > 0 ? c : b, sign > 0 ? b : c);
          }
        }
      }
      for (const child of node.children ?? [])
        append(
          gltf.nodes[child],
          multiply(m, matrix(gltf.nodes[child])),
          visibility,
        );
    }
    append(root, rootMatrix);
    const id =
      root.name && (nameCounts.get(root.name) ?? 0) > 1
        ? root.name + '#' + rootId
        : (root.name ?? String(rootId));
    const mesh = new Container();
    const batches = [...surfaces.values()]
      .filter((s) => s.indices.length)
      .map(
        ({
          visibility,
          image,
          pbrMaterial,
          alphaCutoff,
          positions,
          normals,
          colors,
          indices,
          uvs,
        }) => {
          const geometry = new Geometry({
            label: id,
            attributes: {
              aPosition: {
                buffer: new Float32Array(positions),
                format: 'float32x3',
              },
              ...(pbrMaterial >= 0
                ? {
                    aTangent: {
                      buffer: surfaceTangents(positions, normals, uvs, indices),
                      format: 'float32x4' as const,
                    },
                  }
                : {}),
              aNormal: {
                buffer: new Float32Array(normals),
                format: 'float32x4',
              },
              aModelUV: { buffer: new Float32Array(uvs), format: 'float32x2' },
              aBaseColor: {
                buffer: new Float32Array(colors),
                format: 'float32x4',
              },
            },
            indexBuffer:
              positions.length / 3 < 65536
                ? new Uint16Array(indices)
                : new Uint32Array(indices),
          });
          const surface = new Mesh({
            geometry,
            shader: surfaceShader(image, alphaCutoff, pbrMaterial),
            state,
          });
          surface.eventMode = 'none';
          surface.visible = !!(visibility & 1);
          mesh.addChild(surface);
          return {
            surface,
            visibility,
            image,
            pbrMaterial,
            triangles: indices.length / 3,
          };
        },
      );
    if (!batches.length) {
      if (intentionallyHidden) {
        replacedRoots.push(id);
        return [];
      }
      throw Error('建筑缺少网格：' + id);
    }
    mesh.label = 'architecture:' + id;
    mesh.eventMode = 'none';
    const foot = uv(rootMatrix[12], rootMatrix[14]);
    const terrain = !!root.extras?.terrain || (root.extras?.depth ?? 0) < 0;
    mesh.zIndex = root.extras?.depth ?? (terrain ? -500 : foot[1]);
    meshes.add(mesh);
    const info = {
      id,
      asset: assetName || id,
      label: root.extras?.label ?? id,
      terrain,
      presentation: backdrop
        ? 'environment'
        : catcher
          ? 'shadow-receiver'
          : 'model',
      x: foot[0],
      y: foot[1],
      z: mesh.zIndex,
      parts,
      triangles: batches.reduce((n, b) => n + b.triangles, 0),
      pbrTriangles: batches
        .filter((b) => b.pbrMaterial >= 0)
        .reduce((t, b) => t + b.triangles, 0),
      texturedTriangles: batches
        .filter((b) => b.image >= 0)
        .reduce((n, b) => n + b.triangles, 0),
      interiorTriangles: batches
        .filter((b) => b.visibility === 2)
        .reduce((n, b) => n + b.triangles, 0),
      cutawayTriangles: batches
        .filter((b) => b.visibility === 1)
        .reduce((n, b) => n + b.triangles, 0),
      xmin,
      ymin,
      xmax,
      ymax,
    };
    return [{ ...info, mesh, info, batches }];
  });
  lightUniforms.uniforms.uShadowBounds.set([
    lightMinX - 0.2,
    lightMinZ - 0.2,
    1 / (lightMaxX - lightMinX + 0.4),
    1 / (lightMaxZ - lightMinZ + 0.4),
  ]);
  lightUniforms.uniforms.uShadowHeight.set([low - 0.1, 1 / (high - low + 0.2)]);
  lightUniforms.update();
  const shadowShader = new Shader({
    glProgram: GlProgram.from({
      name: 'xianfu-shadow',
      vertex: shadowVertex,
      fragment: shadowFragment,
    }),
    resources: { lightUniforms },
  });
  const contactShader = new Shader({
    glProgram: GlProgram.from({
      name: 'xianfu-contact',
      vertex: shadowVertex,
      fragment: contactFragment,
    }),
    resources: { lightUniforms },
  });
  const shadowState = new State();
  shadowState.depthTest = true;
  shadowState.blend = false;
  const shadowScene = new Container();
  const switched: { mesh: Mesh<Geometry, Shader>; visibility: number }[] = [];
  for (const root of roots.filter((r) => r.presentation === 'model'))
    for (const { surface, visibility } of root.batches) {
      const caster = new Mesh({
        geometry: surface.geometry,
        shader: shadowShader,
        state: shadowState,
      });
      shadowScene.addChild(caster);
      caster.visible = surface.visible;
      if (visibility !== 3)
        switched.push(
          { mesh: surface, visibility },
          { mesh: caster, visibility },
        );
    }
  function renderShadows() {
    // Both maps are static and refreshed together after cutaway/context restore.
    for (const child of shadowScene.children)
      (child as Mesh<Geometry, Shader>).shader = contactShader;
    renderer.render({
      container: shadowScene,
      target: contactTarget,
      clear: true,
      clearColor: [0, 0, 0, 0],
    });
    for (const child of shadowScene.children)
      (child as Mesh<Geometry, Shader>).shader = shadowShader;
    renderer.render({
      container: shadowScene,
      target: shadowTarget,
      clear: true,
      clearColor: [0, 0, 0, 0],
    });
  }
  renderShadows();
  let miniTarget: RenderTarget | undefined;
  let miniTexture: Texture | undefined;
  let miniScene: Container | undefined;
  function renderMini() {
    if (miniScene && miniTarget)
      renderer.render({
        container: miniScene,
        target: miniTarget,
        clear: true,
      });
  }
  const summary = roots.map((r) => r.info);
  return {
    roots,
    meshes,
    summary,
    textureSummary: modelTextures.summary,
    replacedRoots,
    setCutaway(inside: boolean) {
      for (const part of switched)
        part.mesh.visible = !!(part.visibility & (inside ? 2 : 1));
      renderShadows();
      renderMini();
    },
    restoreCaches() {
      renderShadows();
      renderMini();
    },
    draw(
      scene: Container,
      view: { left: number; right: number; top: number; bottom: number },
    ) {
      for (const r of roots)
        if (
          r.presentation !== 'environment' &&
          r.batches.some((b) => b.surface.visible) &&
          r.xmax >= view.left &&
          r.xmin <= view.right &&
          r.ymax >= view.top &&
          r.ymin <= view.bottom
        )
          scene.addChild(r.mesh);
      for (const { sprite } of canopies) scene.addChild(sprite);
    },
    minimap(sky: Texture | undefined) {
      const group = new Container();
      group.sortableChildren = true;
      group.scale.set(345 / V4.width);
      if (sky) {
        const bg = new Sprite(sky);
        bg.width = V4.width;
        bg.height = V4.height;
        bg.zIndex = -100000;
        group.addChild(bg);
      }
      for (const r of roots.filter((r) => r.presentation !== 'environment'))
        for (const { surface, visibility } of r.batches) {
          const copy = new Mesh({
            geometry: surface.geometry,
            shader: surface.shader,
            state,
          });
          copy.zIndex = r.z;
          group.addChild(copy);
          copy.visible = surface.visible;
          if (visibility !== 3) switched.push({ mesh: copy, visibility });
        }
      for (const { sprite } of canopies) {
        const copy = new Sprite(sprite.texture);
        copy.position.copyFrom(sprite.position);
        copy.zIndex = sprite.zIndex;
        group.addChild(copy);
      }
      miniTarget = new RenderTarget({
        width: 345,
        height: Math.ceil((V4.height * 345) / V4.width),
        depth: true,
        antialias: true,
      });
      miniScene = group;
      renderMini();
      miniTexture = new Texture({ source: miniTarget.colorTexture });
      const sprite = new Sprite(miniTexture);
      sprite.width = 115;
      sprite.height = (115 * V4.height) / V4.width;
      return sprite;
    },
    destroy() {
      miniScene?.destroy({ children: true });
      miniTexture?.destroy(false);
      miniTarget?.destroy();
      shadowScene.destroy({ children: true });
      shadowShader.destroy(false);
      contactShader.destroy(false);
      for (const { mesh, batches } of roots) {
        for (const { surface } of batches) {
          const geometry = surface.geometry;
          surface.destroy();
          geometry.destroy(true);
        }
        mesh.destroy();
      }
      for (const shader of shaders.values()) shader.destroy(false);
      modelTextures.destroy();
      shadowTarget.destroy();
      contactTarget.destroy();
      means.destroy(true);
      for (const { sprite, texture, bitmap } of canopies) {
        sprite.destroy();
        texture.destroy(true);
        bitmap.close();
      }
    },
  };
}
