import { ImageSource, Texture } from 'pixi.js';

export interface GltfTextureCatalog {
  images?: { uri?: string; bufferView?: number; mimeType?: string }[];
  textures?: {
    source?: number;
    sampler?: number;
    extensions?: { EXT_texture_webp?: { source: number } };
  }[];
  samplers?: {
    wrapS?: number;
    wrapT?: number;
    magFilter?: number;
    minFilter?: number;
  }[];
  bufferViews: { byteOffset?: number; byteLength: number }[];
}
export interface BaseColorTexture {
  index: number;
  texCoord?: number;
  extensions?: {
    KHR_texture_transform?: {
      offset?: number[];
      scale?: number[];
      rotation?: number;
      texCoord?: number;
    };
  };
}

export interface TextureRequest {
  limit: number;
  albedo: boolean;
}

type ImageRef = NonNullable<GltfTextureCatalog['images']>[number];
type Sampler = NonNullable<GltfTextureCatalog['samplers']>[number];

function materialTexture(
  bitmap: ImageBitmap,
  sampler: Sampler,
  detail: number,
) {
  const wrap = (mode = 10497) =>
    mode === 33071
      ? 'clamp-to-edge'
      : mode === 33648
        ? 'mirror-repeat'
        : 'repeat';
  const source = new ImageSource({
    resource: bitmap,
    autoGenerateMipmaps: true,
  });
  // Oblique tiles and paving need detail across the short footprint of a pixel
  // without shimmering along the long one. Respect explicitly requested nearest filtering.
  if (
    ![9728, 9984, 9986].includes(sampler.minFilter ?? 9987) &&
    sampler.magFilter !== 9728
  )
    source.maxAnisotropy = detail;
  source.style.addressModeU = wrap(sampler.wrapS);
  source.style.addressModeV = wrap(sampler.wrapT);
  source.style.magFilter = sampler.magFilter === 9728 ? 'nearest' : 'linear';
  source.style.minFilter = [9728, 9984, 9986].includes(
    sampler.minFilter ?? 9987,
  )
    ? 'nearest'
    : 'linear';
  source.mipmapFilter = [9984, 9985].includes(sampler.minFilter ?? 9987)
    ? 'nearest'
    : 'linear';
  return new Texture({ source });
}

async function decodeMaterialImage(blob: Blob, limit: number) {
  const options: ImageBitmapOptions = {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  };
  const image = await createImageBitmap(blob, options);
  const reduction = limit / Math.max(image.width, image.height);
  if (reduction >= 1) return image;
  try {
    return await createImageBitmap(image, {
      ...options,
      resizeWidth: Math.max(1, Math.round(image.width * reduction)),
      resizeHeight: Math.max(1, Math.round(image.height * reduction)),
      resizeQuality: 'high',
    });
  } finally {
    image.close();
  }
}

export async function loadModelTextures(
  doc: GltfTextureCatalog,
  buffer: ArrayBuffer,
  binary: number,
  base: string,
  used: Map<number, TextureRequest>,
  mobile: boolean,
) {
  const textures = new Map<number, Texture>();
  const images: ImageBitmap[] = [];
  const groups = new Map<
    string,
    TextureRequest & {
      ref: ImageRef;
      entries: { index: number; sampler: number }[];
    }
  >();
  for (const [index, request] of used) {
    const entry = doc.textures?.[index];
    const source = entry?.extensions?.EXT_texture_webp?.source ?? entry?.source;
    const ref = source === undefined ? undefined : doc.images?.[source];
    if (!entry || !ref) throw Error('建筑原画材质缺少贴图 ' + index);
    if (ref.uri === undefined && ref.bufferView === undefined)
      throw Error('建筑材质中没有图像');
    // glTF permits different texture indices and samplers to reuse the same image.
    const key =
      ref.uri !== undefined
        ? new URL(ref.uri, base).href
        : 'buffer:' + ref.bufferView;
    const group = groups.get(key) ?? { ...request, ref, entries: [] };
    group.limit = Math.max(group.limit, request.limit);
    group.albedo ||= request.albedo;
    group.entries.push({ index, sampler: entry.sampler ?? -1 });
    groups.set(key, group);
  }
  const destroy = () => {
    for (const texture of new Set(textures.values())) texture.destroy(true);
    for (const bitmap of images) bitmap.close();
  };
  const pending = groups.entries();
  let failed = false;
  const worker = async () => {
    for (const [key, { ref, entries, limit, albedo }] of pending) {
      if (failed) break;
      try {
        let blob: Blob;
        if (ref.bufferView !== undefined) {
          const view = doc.bufferViews[ref.bufferView];
          const from = binary + (view.byteOffset ?? 0);
          blob = new Blob([new Uint8Array(buffer, from, view.byteLength)], {
            type: ref.mimeType,
          });
        } else {
          const response = await fetch(key);
          if (!response.ok) throw Error('建筑纹理加载失败：' + ref.uri);
          blob = await response.blob();
        }
        const bitmap = await decodeMaterialImage(blob, limit);
        images.push(bitmap);
        const samplers = new Map<number, Texture>();
        for (const { index, sampler } of entries) {
          let texture = samplers.get(sampler);
          if (!texture) {
            texture = materialTexture(
              bitmap,
              doc.samplers?.[sampler] ?? {},
              albedo ? (mobile ? 4 : 8) : 2,
            );
            samplers.set(sampler, texture);
          }
          textures.set(index, texture);
        }
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };
  const results = await Promise.allSettled(
    Array.from({ length: Math.min(mobile ? 2 : 4, groups.size) }, worker),
  );
  const failure = results.find((r) => r.status === 'rejected');
  if (failure?.status === 'rejected') {
    destroy();
    throw failure.reason;
  }
  return {
    textures,
    summary: {
      images: images.length,
      maps: [...textures]
        .sort(([a], [b]) => a - b)
        .map(([index, texture]) => ({
          index,
          albedo: used.get(index)!.albedo,
          width: texture.source.pixelWidth,
          height: texture.source.pixelHeight,
        })),
    },
    destroy,
  };
}
