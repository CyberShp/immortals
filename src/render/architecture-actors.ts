import {
  Geometry,
  GlProgram,
  Matrix,
  Mesh,
  Shader,
  Sprite,
  State,
  Texture,
  UniformGroup,
} from 'pixi.js';
import { uv } from './world-v4';

const origin = uv(0, 0);
const axis = uv(1, 0);
export const architecturalProjection = {
  origin,
  dx: axis[0] - origin[0],
  dy: axis[1] - origin[1],
  height: 106,
};

// Both the actor's vertical billboard and the meshes write this camera depth.
export const cameraDepthGl =
  'float cameraDepth(float distance){ return 0.52 - 0.014 * distance; }';

const vertex = `
precision highp float;
attribute vec2 aPosition;
uniform mat3 uProjectionMatrix, uWorldTransformMatrix, uTransformMatrix, uTextureMatrix;
uniform vec2 uActorDepth;
varying vec2 vUV;
${cameraDepthGl}
void main(){
  vec3 clip=uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(aPosition,1.0);
  gl_Position=vec4(clip.xy,cameraDepth(uActorDepth.x+uActorDepth.y*aPosition.y),1.0);
  vUV=(uTextureMatrix*vec3(aPosition,1.0)).xy;
}`;
const fragment = `
precision highp float;
uniform sampler2D uActorTexture;
uniform vec4 uColor;
varying vec2 vUV;
void main(){
  vec4 c=texture2D(uActorTexture,vUV)*uColor;
  // Clear parts of the old sprite frame must never hide a pillar behind it.
  if(c.a<0.035)discard;
  gl_FragColor=c;
}`;

export function createArchitectureActors() {
  const geometry = new Geometry({
    attributes: {
      aPosition: {
        buffer: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
        format: 'float32x2',
      },
    },
    indexBuffer: new Uint16Array([0, 1, 2, 0, 2, 3]),
  });
  const state = new State();
  state.depthTest = true;
  state.depthMask = true;
  const program = GlProgram.from({
    name: 'xianfu-disciple-depth',
    vertex,
    fragment,
  });
  function createActor() {
    const uniforms = new UniformGroup({
      uActorDepth: { value: new Float32Array(2), type: 'vec2<f32>' },
      uTextureMatrix: { value: new Matrix(), type: 'mat3x3<f32>' },
    });
    const shader = new Shader({
      glProgram: program,
      resources: { uniforms, uActorTexture: Texture.WHITE.source },
    });
    const mesh = new Mesh({ geometry, shader, state });
    mesh.eventMode = 'none';
    return { mesh, uniforms, shader };
  }
  const pool = new Map<string, ReturnType<typeof createActor>>();
  return {
    detach() {
      for (const { mesh } of pool.values()) mesh.removeFromParent();
    },
    draw(id: string, sprite: Sprite, footY: number) {
      let actor = pool.get(id);
      if (!actor) {
        actor = createActor();
        pool.set(id, actor);
      }
      const { mesh, uniforms, shader } = actor,
        image = sprite.texture;
      const width = image.orig.width * sprite.scale.x,
        height = image.orig.height * sprite.scale.y;
      mesh.scale.set(width, height);
      mesh.position.copyFrom(sprite.position);
      mesh.pivot.copyFrom(sprite.anchor);
      mesh.alpha = sprite.alpha;
      shader.resources.uActorTexture = image.source;
      uniforms.uniforms.uTextureMatrix = image.textureMatrix.mapCoord;
      const p = architecturalProjection;
      const perPixel = (2 * p.dy) / (p.height * p.height);
      uniforms.uniforms.uActorDepth.set([
        (footY - p.origin[1]) / p.dy +
          (sprite.anchor.y * height - sprite.y) * perPixel +
          0.002,
        -height * perPixel,
      ]);
      uniforms.update();
      return mesh;
    },
    destroy() {
      for (const { mesh, shader } of pool.values()) {
        mesh.destroy();
        shader.destroy(false);
      }
      geometry.destroy(true);
      pool.clear();
    },
  };
}
