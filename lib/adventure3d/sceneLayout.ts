/**
 * 「3D探险」场景布局 —— 由 scripts/generate-adventure-layout.mjs 生成，请勿手改。
 *
 * 地面是 Nature & Forest Kit 的程序化地形（nature-forest-terrain-0e61f0），
 * 每件摆件的 y 都来自地形 API 的批量高度查询，所以它们都稳稳落在地面上。
 *
 * 重新生成：node scripts/generate-adventure-layout.mjs
 */

export interface AdventurePlacement {
  /** polyfork asset id（对应 lib/models/adventure/{id}.mjs） */
  id: string;
  x: number;
  z: number;
  /** 地形高度 */
  y: number;
  /** 绕 Y 轴旋转（弧度） */
  rotY?: number;
  scale?: number;
}

export interface AdventureFragmentSpot {
  id: string;
  x: number;
  z: number;
  y: number;
}

/** 玩家可活动的范围（半径，米） */
export const WORLD_RADIUS = 32;

/** 玩家出生点（营火旁） */
export const SPAWN = { x: 1, z: 15 };

/** 营火位置 —— 第三章「回到营地」的目标点 */
export const CAMP = { x: 3, z: 6 };

/** 护林员站位 —— 第二章答题挑战的交互点 */
export const RANGER = { id: 'forest-ranger-6906b0', x: 21, z: 19, y: -1.83, rotY: -2.4 };

/** 代码碎片（练习本堆）散落点 */
export const FRAGMENT_SPOTS: AdventureFragmentSpot[] = [
  { id: 'frag_1', x: -9, z: -12, y: -0.99 },
  { id: 'frag_2', x: 14, z: -6, y: 1.88 },
  { id: 'frag_3', x: -20, z: 9, y: 3.39 },
  { id: 'frag_4', x: 22, z: 14, y: -0.88 },
  { id: 'frag_5', x: 4, z: 24, y: -3.79 },
  { id: 'frag_6', x: -16, z: -22, y: -2.45 },
];

/** 地形高度网格 —— 玩家行走时贴着地形走，不会浮空或陷进地里 */
export const TERRAIN_GRID = {
  min: -32,
  max: 32,
  step: 4,
  /** values[xIndex][zIndex] */
  values: [
    [-3.75, -3.59, -3.48, -3.41, -3.35, -3.22, -3.09, -3.03, -2.85, 2.16, 1.57, 2.84, 2.76, 2.67, 2.55, 2.39, 1.77],
    [-4.01, -3.74, -3.51, -3.35, -3.25, -3.17, -3.1, -3.03, 1.42, 2.8, 3, 2.91, 2.82, 2.73, 2.6, 0.26, -1.27],
    [-3.98, -3.65, -3.36, -3.14, -3.05, -2.97, -2.9, -2.82, 1.29, 3, 3.17, 3.08, 2.95, 2.82, 2.65, 1.48, -1.33],
    [-3.71, -3.36, -3.05, -2.81, -2.7, -2.6, -2.51, -0.88, 1.12, 2.78, 3.44, 3.24, 3.03, 2.81, 2.55, 2.23, 0.52],
    [-3.23, -2.93, -2.6, -2.35, -2.22, -1.44, 0.35, 2.96, 3.6, 3.87, 3.64, 3.34, 3, 2.66, 2.27, 1.84, -0.76],
    [-2.7, -2.42, -2.06, -1.82, -1.66, -0.26, 1.6, 3.03, 4.23, 4.17, 3.79, 2.66, 2.18, 1.64, 1.03, 0.53, -2.17],
    [-2.1, -1.78, -1.49, -1.25, -1.05, -0.87, -0.72, -0.69, 2.65, 4.5, 3.42, 2.93, 2.35, 1.56, 0.73, -2.75, -6.27],
    [0.07, 0.44, -0.95, -0.68, -0.44, -0.23, -0.05, -0.11, 0.12, 1.79, 3.58, 3.4, 2.64, 1.52, -3.26, -5.81, -6.74],
    [1.45, 1.51, -0.47, -0.15, 0.13, 0.38, 0.58, 0.54, 0, -0.37, 0.98, -0.04, -2.18, -2.8, -4.05, -5.03, -7.21],
    [2.81, 1.69, 0.23, 0.3, 0.62, 0.9, 1.13, 1.12, 0.5, 0.15, -0.08, 0.28, -1.77, -2.75, -3.79, -4.83, -5.84],
    [4.14, 1.68, 0.24, 0.64, 1, 1.3, 1.55, 1.33, 1.04, 0.96, 0.48, -0.47, -1.37, -2.35, -3.41, -4.52, -5.63],
    [4.99, 2.92, 0.38, 0.82, 1.21, 1.54, 1.79, 1.75, 1.43, 1.29, 1.05, -0.19, -1.07, -2.02, -3.07, -4.22, -5.41],
    [3.97, 2.03, 0.34, 0.8, 1.22, 1.57, 1.8, 1.88, 1.78, 1.35, 0.65, -0.12, -0.95, -1.86, -2.89, -4.04, -5.28],
    [1.14, 1, 0.07, 0.57, 0.95, 1.31, 1.56, 1.66, 1.56, 1.14, 0.44, -0.31, -1.1, -1.98, -2.97, -4.11, -5.36],
    [-1.15, -0.59, 0.85, 0.05, 0.44, 0.82, 1.07, 1.17, 1.08, 0.68, 0.01, -0.72, -1.5, -2.36, -3.34, -4.45, -5.67],
    [-2.18, -1.57, -1.09, -0.7, -0.29, 0.1, 0.37, 0.48, 0.39, 0.03, -0.58, -1.28, -2.05, -2.91, -3.87, -4.79, -5.74],
    [-2.99, -2.48, -2.04, -1.62, -1.18, -0.78, -0.51, -0.38, -0.45, -0.76, -1.28, -1.93, -2.68, -3.52, -3.5, -1.76, -3.5],
  ],
};

/** 双线性插值取地形高度 */
export function getTerrainHeight(x: number, z: number): number {
  const { min, step, values } = TERRAIN_GRID;
  const cols = values.length;
  const rows = values[0]?.length ?? 0;
  if (!cols || !rows) return 0;

  const fx = (x - min) / step;
  const fz = (z - min) / step;
  const x0 = Math.max(0, Math.min(cols - 1, Math.floor(fx)));
  const z0 = Math.max(0, Math.min(rows - 1, Math.floor(fz)));
  const x1 = Math.min(cols - 1, x0 + 1);
  const z1 = Math.min(rows - 1, z0 + 1);
  const tx = Math.max(0, Math.min(1, fx - x0));
  const tz = Math.max(0, Math.min(1, fz - z0));

  const h00 = values[x0][z0];
  const h10 = values[x1][z0];
  const h01 = values[x0][z1];
  const h11 = values[x1][z1];
  const top = h00 + (h10 - h00) * tx;
  const bottom = h01 + (h11 - h01) * tx;
  return top + (bottom - top) * tz;
}

export interface AdventureAnimal {
  id: string;
  x: number;
  z: number;
  y: number;
  rotY?: number;
  /** 游荡半径（米） */
  roam: number;
}

export interface AdventureBlocker {
  x: number;
  z: number;
  /** 碰撞半径（米） */
  radius: number;
}

/** 会走动的动物 */
export const ANIMALS: AdventureAnimal[] = [
  { id: 'forest-deer-fe648d', x: 12, z: 24, y: -3.07, rotY: 2.4, roam: 7 },
  { id: 'red-fox-5c3bc0', x: -18, z: 18, y: 2.89, rotY: 0.8, roam: 5 },
  { id: 'forest-rabbit-ea2da0', x: 9, z: 9, y: 0.61, rotY: 1.6, roam: 4 },
];

/** 玩家走不过去的地方，避免人物穿模 */
export const BLOCKERS: AdventureBlocker[] = [
  { x: -16, z: 2, radius: 3.4 },
  { x: 6, z: 20, radius: 2.8 },
  { x: -10, z: -16, radius: 2.6 },
  { x: 18, z: 20, radius: 3.2 },
  { x: 24, z: 16, radius: 2.8 },
  { x: -24, z: -18, radius: 3 },
  { x: 21, z: 19, radius: 1.8 },
  { x: -18, z: 6, radius: 1.5 },
  { x: 3, z: 6, radius: 1.4 },
];

/** 场景里所有静态摆件 */
export const PLACEMENTS: AdventurePlacement[] = [
  { id: 'grass-terrain-blob-c4f709', x: -14, z: 11, y: 3.47, rotY: 0, scale: 3.2 },
  { id: 'grass-terrain-blob-c4f709', x: 9, z: -18, y: 0.89, rotY: 0, scale: 2.6 },
  { id: 'grass-terrain-blob-c4f709', x: 19, z: 8, y: 0.52, rotY: 0, scale: 2.1 },
  { id: 'round-path-stone-4130f3', x: 0, z: 0, y: 0 },
  { id: 'round-path-stone-4130f3', x: 3, z: 4, y: -0.02 },
  { id: 'round-path-stone-4130f3', x: -3, z: 4, y: 1.02 },
  { id: 'round-path-stone-4130f3', x: 0, z: 8, y: 0.98 },
  { id: 'round-path-stone-4130f3', x: -12, z: 4, y: 4.17 },
  { id: 'round-path-stone-4130f3', x: 12, z: 4, y: 1.29 },
  { id: 'tall-pine-tree-ab4108', x: -8, z: -20, y: -1.25, rotY: 0.4 },
  { id: 'tall-pine-tree-ab4108', x: -13, z: -24, y: -2.2, rotY: 1.1 },
  { id: 'tall-pine-tree-ab4108', x: 12, z: -22, y: 0.6, rotY: 2.2 },
  { id: 'tall-pine-tree-ab4108', x: 18, z: -16, y: 1.12, rotY: 0.8 },
  { id: 'tall-pine-tree-ab4108', x: 26, z: 2, y: 0.6, rotY: 1.6 },
  { id: 'tall-pine-tree-ab4108', x: -28, z: -4, y: -3.03, rotY: 0.2 },
  { id: 'tall-pine-tree-ab4108', x: 27, z: 22, y: -3.23, rotY: 2.7 },
  { id: 'tall-pine-tree-ab4108', x: -25, z: 25, y: 2.59, rotY: 1.3 },
  { id: 'tall-pine-tree-ab4108', x: 30, z: -12, y: -0.32, rotY: 0.6 },
  { id: 'young-pine-0d7695', x: -5, z: -16, y: -0.59, rotY: 0.7 },
  { id: 'young-pine-0d7695', x: 16, z: -12, y: 1.57, rotY: 1.9 },
  { id: 'young-pine-0d7695', x: -17, z: -10, y: -1.79, rotY: 0.5 },
  { id: 'young-pine-0d7695', x: 8, z: -28, y: 1.68, rotY: 2.4 },
  { id: 'broadleaf-oak-997c22', x: 6, z: -10, y: 1.25, rotY: 2.4 },
  { id: 'broadleaf-oak-997c22', x: -11, z: 8, y: 3.51, rotY: 0.9 },
  { id: 'broadleaf-oak-997c22', x: 20, z: 4, y: 1.14, rotY: 1.7 },
  { id: 'broadleaf-oak-997c22', x: -22, z: 18, y: 2.93, rotY: 2.8 },
  { id: 'birch-tree-181b33', x: 11, z: 10, y: 0.16, rotY: 0.3 },
  { id: 'birch-tree-181b33', x: -7, z: 18, y: 1.92, rotY: 2.1 },
  { id: 'birch-tree-181b33', x: 24, z: -18, y: 0.24, rotY: 1.2 },
  { id: 'maple-tree-65fa12', x: 3, z: 16, y: -1.87, rotY: 1.4 },
  { id: 'maple-tree-65fa12', x: -19, z: -16, y: -2.59, rotY: 2.8 },
  { id: 'maple-tree-65fa12', x: 14, z: 26, y: -3.51, rotY: 0.5 },
  { id: 'dead-tree-6795fa', x: 23, z: -4, y: 1.32, rotY: 0.6 },
  { id: 'dead-tree-6795fa', x: -15, z: 22, y: 2.19, rotY: 2.3 },
  { id: 'tree-stump-ec3f48', x: 7, z: 6, y: 0.59, rotY: 0.9 },
  { id: 'tree-stump-ec3f48', x: -9, z: -3, y: -0.22, rotY: 2 },
  { id: 'tree-stump-ec3f48', x: 21, z: 14, y: -0.78, rotY: 1.1 },
  { id: 'large-boulder-a29b99', x: 15, z: 18, y: -1.41, rotY: 0.5 },
  { id: 'large-boulder-a29b99', x: -20, z: -8, y: -2.51, rotY: 1.8 },
  { id: 'medium-rock-e08405', x: 8, z: 21, y: -2.61, rotY: 2.6 },
  { id: 'medium-rock-e08405', x: -12, z: 2, y: 4.28, rotY: 1.1 },
  { id: 'small-rock-db33a7', x: 2, z: -8, y: 0.86, rotY: 0.3 },
  { id: 'small-rock-db33a7', x: 24, z: 12, y: -0.72, rotY: 2.2 },
  { id: 'round-bush-cd2ac0', x: -4, z: 12, y: 3.4, rotY: 0.4 },
  { id: 'round-bush-cd2ac0', x: 14, z: 2, y: 1.61, rotY: 1.5 },
  { id: 'round-bush-cd2ac0', x: -13, z: -6, y: 2.78, rotY: 2.7 },
  { id: 'round-bush-cd2ac0', x: 10, z: -8, y: 1.7, rotY: 0.8 },
  { id: 'round-bush-cd2ac0', x: 25, z: 8, y: -0.12, rotY: 1.9 },
  { id: 'fern-plant-1559b8', x: 5, z: 10, y: -0.28, rotY: 1.2 },
  { id: 'fern-plant-1559b8', x: -6, z: -10, y: -0.46, rotY: 2.4 },
  { id: 'grass-tuft-a40a08', x: -2, z: 6, y: 1.37 },
  { id: 'grass-tuft-a40a08', x: 6, z: 14, y: -1.1 },
  { id: 'grass-tuft-a40a08', x: -10, z: 14, y: 2.53 },
  { id: 'grass-tuft-a40a08', x: 17, z: -3, y: 1.85 },
  { id: 'wildflower-68d3a1', x: -1, z: 15, y: -1.49 },
  { id: 'wildflower-68d3a1', x: 12, z: 7, y: 1.11 },
  { id: 'wildflower-68d3a1', x: -8, z: 5, y: 4.16 },
  { id: 'cattail-reed-6abbb3', x: -20, z: 13, y: 3.19 },
  { id: 'log-cabin-4fac3b', x: -16, z: 2, y: 3.72, rotY: 0.6 },
  { id: 'camp-tent-3c5c89', x: 6, z: 20, y: -2.55, rotY: 1.4 },
  { id: 'lean-to-shelter-f0709f', x: -10, z: -16, y: -1.36, rotY: 2.1 },
  { id: 'ranger-station-ef6407', x: 18, z: 20, y: -1.88, rotY: 0.3 },
  { id: 'open-woodshed-050a0a', x: 24, z: 16, y: -1.5, rotY: 2.5 },
  { id: 'fire-lookout-tower-75a129', x: -24, z: -18, y: -3.09, rotY: 0.9 },
  { id: 'campfire-cook-tripod-d95a1e', x: 3, z: 6, y: -0.19, rotY: 0.4 },
  { id: 'stone-fire-pit-4136b0', x: -3, z: 2, y: 0.33, rotY: 1.7 },
  { id: 'firewood-stack-8a2899', x: 5, z: 3, y: 0.41, rotY: 0.2 },
  { id: 'wooden-bench-02e2c8', x: -13, z: 5, y: 4.03, rotY: 1.9 },
  { id: 'wooden-barrel-ab50ca', x: 4, z: 4, y: 0.15 },
  { id: 'chopping-block-073b5e', x: 6, z: 2, y: 0.64, rotY: 2.7 },
  { id: 'stone-well-2b4717', x: -18, z: 6, y: 3.66, rotY: 0.5 },
  { id: 'lantern-post-f47665', x: 2, z: 9, y: -0.14 },
  { id: 'trail-signpost-bd29a7', x: 8, z: 6, y: 0.69, rotY: 1.3 },
  { id: 'trail-map-kiosk-be8618', x: -6, z: 4, y: 3.95, rotY: 2.6 },
];

/** 玩家模型 */
export const PLAYER_MODEL_ID = 'hiker-3d1a41';

/** 代码碎片道具模型 —— 练习本堆 */
export const FRAGMENT_MODEL_ID = 'exercise-book-stack-266d9d';

/** 地面地形模型 */
export const TERRAIN_MODEL_ID = 'nature-forest-terrain-0e61f0';
