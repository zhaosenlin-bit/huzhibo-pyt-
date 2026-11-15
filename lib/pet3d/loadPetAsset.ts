/**
 * 3D 宠物模型的按需加载器。
 *
 * 模型是独立 ES 模块，各自约 100KB，因此用动态 import 懒加载并缓存，
 * 避免把全部模型塞进首屏 bundle。
 *
 * 注意：这些 .mjs 内部 import 了 'three' 与 'three/addons/...'，必须交给
 * 打包器解析（不能直接放 public/ 用裸 URL 加载），所以模型文件放在
 * lib/models/pets/ 下、由 scripts/fetch-pet-models.mjs 从 CDN 拉取。
 */

import type { Pet3DBaseId } from './petModelMap';

export interface Pet3DModule {
  createAsset: (options?: Record<string, unknown>) => import('three').Group;
}

const ASSET_LOADERS: Record<Pet3DBaseId, () => Promise<Pet3DModule>> = {
  'cat-base': () => import('@/lib/models/pets/cat-base.mjs'),
  'dog-base': () => import('@/lib/models/pets/dog-base.mjs'),
  'lion-base': () => import('@/lib/models/pets/lion-base.mjs'),
  'rabbit-base': () => import('@/lib/models/pets/rabbit-base.mjs'),
  'wolf-base': () => import('@/lib/models/pets/wolf-base.mjs'),
  'chicken-base': () => import('@/lib/models/pets/chicken-base.mjs'),
  'green-dragon-miniature-d9e7d4': () =>
    import('@/lib/models/pets/green-dragon-miniature-d9e7d4.mjs'),
};

const moduleCache = new Map<Pet3DBaseId, Promise<Pet3DModule>>();

export function loadPetAssetModule(base: Pet3DBaseId): Promise<Pet3DModule> {
  const cached = moduleCache.get(base);
  if (cached) {
    return cached;
  }

  const loader = ASSET_LOADERS[base];
  if (!loader) {
    return Promise.reject(new Error(`[Pet3D] 未知的 3D 宠物基础模型: ${base}`));
  }

  const pending = loader().catch((error) => {
    // 失败时不要把坏 promise 留在缓存里，允许重试。
    moduleCache.delete(base);
    throw error;
  });
  moduleCache.set(base, pending);
  return pending;
}
