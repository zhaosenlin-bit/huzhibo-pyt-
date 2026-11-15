/**
 * 「3D探险」场景模型的按需加载器。
 *
 * 模型是独立的 ES 模块，每个 20-30KB，一共约 1.9MB。全部用动态 import，
 * 只有真的进入 3D 模式时才会下载，不占首屏 bundle。
 *
 * 这些 .mjs 内部 import 了 'three' 与 'three/addons/...'，必须交给打包器解析
 * （不能直接放 public/ 用裸 URL 加载），所以模型文件放在 lib/models/adventure/
 * 下、由 scripts/fetch-adventure-models.mjs 从 CDN 拉取。
 */

import type * as THREE from 'three';

export interface AdventureModelModule {
  createAsset: (options?: Record<string, unknown>) => THREE.Group;
}

type Loader = () => Promise<AdventureModelModule>;

const LOADERS: Record<string, Loader> = {
  'grass-terrain-blob-c4f709': () => import('@/lib/models/adventure/grass-terrain-blob-c4f709.mjs'),
  'water-blob-f266b8': () => import('@/lib/models/adventure/water-blob-f266b8.mjs'),
  'round-path-stone-4130f3': () => import('@/lib/models/adventure/round-path-stone-4130f3.mjs'),
  'tall-pine-tree-ab4108': () => import('@/lib/models/adventure/tall-pine-tree-ab4108.mjs'),
  'young-pine-0d7695': () => import('@/lib/models/adventure/young-pine-0d7695.mjs'),
  'broadleaf-oak-997c22': () => import('@/lib/models/adventure/broadleaf-oak-997c22.mjs'),
  'birch-tree-181b33': () => import('@/lib/models/adventure/birch-tree-181b33.mjs'),
  'maple-tree-65fa12': () => import('@/lib/models/adventure/maple-tree-65fa12.mjs'),
  'dead-tree-6795fa': () => import('@/lib/models/adventure/dead-tree-6795fa.mjs'),
  'tree-stump-ec3f48': () => import('@/lib/models/adventure/tree-stump-ec3f48.mjs'),
  'large-boulder-a29b99': () => import('@/lib/models/adventure/large-boulder-a29b99.mjs'),
  'medium-rock-e08405': () => import('@/lib/models/adventure/medium-rock-e08405.mjs'),
  'small-rock-db33a7': () => import('@/lib/models/adventure/small-rock-db33a7.mjs'),
  'round-bush-cd2ac0': () => import('@/lib/models/adventure/round-bush-cd2ac0.mjs'),
  'fern-plant-1559b8': () => import('@/lib/models/adventure/fern-plant-1559b8.mjs'),
  'grass-tuft-a40a08': () => import('@/lib/models/adventure/grass-tuft-a40a08.mjs'),
  'wildflower-68d3a1': () => import('@/lib/models/adventure/wildflower-68d3a1.mjs'),
  'cattail-reed-6abbb3': () => import('@/lib/models/adventure/cattail-reed-6abbb3.mjs'),
  'log-cabin-4fac3b': () => import('@/lib/models/adventure/log-cabin-4fac3b.mjs'),
  'camp-tent-3c5c89': () => import('@/lib/models/adventure/camp-tent-3c5c89.mjs'),
  'lean-to-shelter-f0709f': () => import('@/lib/models/adventure/lean-to-shelter-f0709f.mjs'),
  'ranger-station-ef6407': () => import('@/lib/models/adventure/ranger-station-ef6407.mjs'),
  'open-woodshed-050a0a': () => import('@/lib/models/adventure/open-woodshed-050a0a.mjs'),
  'fire-lookout-tower-75a129': () => import('@/lib/models/adventure/fire-lookout-tower-75a129.mjs'),
  'campfire-cook-tripod-d95a1e': () => import('@/lib/models/adventure/campfire-cook-tripod-d95a1e.mjs'),
  'stone-fire-pit-4136b0': () => import('@/lib/models/adventure/stone-fire-pit-4136b0.mjs'),
  'firewood-stack-8a2899': () => import('@/lib/models/adventure/firewood-stack-8a2899.mjs'),
  'wooden-bench-02e2c8': () => import('@/lib/models/adventure/wooden-bench-02e2c8.mjs'),
  'wooden-barrel-ab50ca': () => import('@/lib/models/adventure/wooden-barrel-ab50ca.mjs'),
  'chopping-block-073b5e': () => import('@/lib/models/adventure/chopping-block-073b5e.mjs'),
  'stone-well-2b4717': () => import('@/lib/models/adventure/stone-well-2b4717.mjs'),
  'lantern-post-f47665': () => import('@/lib/models/adventure/lantern-post-f47665.mjs'),
  'trail-signpost-bd29a7': () => import('@/lib/models/adventure/trail-signpost-bd29a7.mjs'),
  'trail-map-kiosk-be8618': () => import('@/lib/models/adventure/trail-map-kiosk-be8618.mjs'),
  'forest-deer-fe648d': () => import('@/lib/models/adventure/forest-deer-fe648d.mjs'),
  'red-fox-5c3bc0': () => import('@/lib/models/adventure/red-fox-5c3bc0.mjs'),
  'forest-rabbit-ea2da0': () => import('@/lib/models/adventure/forest-rabbit-ea2da0.mjs'),
  'hiker-3d1a41': () => import('@/lib/models/adventure/hiker-3d1a41.mjs'),
  'forest-ranger-6906b0': () => import('@/lib/models/adventure/forest-ranger-6906b0.mjs'),
  'exercise-book-stack-266d9d': () => import('@/lib/models/adventure/exercise-book-stack-266d9d.mjs'),
  'nature-forest-terrain-0e61f0': () => import('@/lib/models/adventure/nature-forest-terrain-0e61f0.mjs'),
};

const moduleCache = new Map<string, Promise<AdventureModelModule>>();

export function loadAdventureModel(id: string): Promise<AdventureModelModule> {
  const cached = moduleCache.get(id);
  if (cached) {
    return cached;
  }

  const loader = LOADERS[id];
  if (!loader) {
    return Promise.reject(new Error(`[Adventure3D] 未知的场景模型: ${id}`));
  }

  const pending = loader().catch((error) => {
    moduleCache.delete(id);
    throw error;
  });
  moduleCache.set(id, pending);
  return pending;
}

/**
 * 批量加载场景模型，返回 { id -> THREE.Group }。
 * 同一个 id 只创建一次几何体（同一个模型在场景里出现多次时复用）。
 */
export async function loadAdventureScene(
  ids: string[],
  onProgress?: (done: number, total: number) => void
): Promise<Map<string, THREE.Group>> {
  const unique = Array.from(new Set(ids));
  const groups = new Map<string, THREE.Group>();
  let done = 0;

  await Promise.all(
    unique.map(async (id) => {
      try {
        const assetModule = await loadAdventureModel(id);
        groups.set(id, assetModule.createAsset());
      } catch (error) {
        console.error(`[Adventure3D] 模型加载失败: ${id}`, error);
      } finally {
        done += 1;
        onProgress?.(done, unique.length);
      }
    })
  );

  return groups;
}
