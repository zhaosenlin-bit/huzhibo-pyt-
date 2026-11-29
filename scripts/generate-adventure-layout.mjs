/**
 * 生成「3D探险」的场景布局。
 *
 * 地面用 Nature & Forest Kit 的程序化地形（nature-forest-terrain-0e61f0），
 * 所以每件摆件都必须落在真实地形高度上，不能简单放在 y=0。
 * 本脚本把摆位坐标一次性送去地形 API 批量查询，再把高度写回布局文件。
 *
 *   node scripts/generate-adventure-layout.mjs
 *
 * 地形 API 支持一次问多个点：?at=x,z;x,z;x,z
 */

import fs from 'node:fs';
import path from 'node:path';

const TERRAIN_ID = 'nature-forest-terrain-0e61f0';
const TERRAIN_API = `https://polyfork.dev/api/terrain/${TERRAIN_ID}`;
const OUT_FILE = path.resolve('lib/adventure3d/sceneLayout.ts');
const OUT_SPOTS_FILE = path.resolve('lib/adventure3d/variantSpots.ts');

/** 摆位清单：[模型 id, x, z, rotY?, scale?] */
const PLACEMENTS = [
  // 地形与小路
  ['grass-terrain-blob-c4f709', -14, 11, 0, 3.2],
  ['grass-terrain-blob-c4f709', 9, -18, 0, 2.6],
  ['grass-terrain-blob-c4f709', 19, 8, 0, 2.1],
  ['round-path-stone-4130f3', 0, 0],
  ['round-path-stone-4130f3', 3, 4],
  ['round-path-stone-4130f3', -3, 4],
  ['round-path-stone-4130f3', 0, 8],
  ['round-path-stone-4130f3', -12, 4],
  ['round-path-stone-4130f3', 12, 4],

  // 树
  ['tall-pine-tree-ab4108', -8, -20, 0.4],
  ['tall-pine-tree-ab4108', -13, -24, 1.1],
  ['tall-pine-tree-ab4108', 12, -22, 2.2],
  ['tall-pine-tree-ab4108', 18, -16, 0.8],
  ['tall-pine-tree-ab4108', 26, 2, 1.6],
  ['tall-pine-tree-ab4108', -28, -4, 0.2],
  ['tall-pine-tree-ab4108', 27, 22, 2.7],
  ['tall-pine-tree-ab4108', -25, 25, 1.3],
  ['tall-pine-tree-ab4108', 30, -12, 0.6],
  ['young-pine-0d7695', -5, -16, 0.7],
  ['young-pine-0d7695', 16, -12, 1.9],
  ['young-pine-0d7695', -17, -10, 0.5],
  ['young-pine-0d7695', 8, -28, 2.4],
  ['broadleaf-oak-997c22', 6, -10, 2.4],
  ['broadleaf-oak-997c22', -11, 8, 0.9],
  ['broadleaf-oak-997c22', 20, 4, 1.7],
  ['broadleaf-oak-997c22', -22, 18, 2.8],
  ['birch-tree-181b33', 11, 10, 0.3],
  ['birch-tree-181b33', -7, 18, 2.1],
  ['birch-tree-181b33', 24, -18, 1.2],
  ['maple-tree-65fa12', 3, 16, 1.4],
  ['maple-tree-65fa12', -19, -16, 2.8],
  ['maple-tree-65fa12', 14, 26, 0.5],
  ['dead-tree-6795fa', 23, -4, 0.6],
  ['dead-tree-6795fa', -15, 22, 2.3],
  ['tree-stump-ec3f48', 7, 6, 0.9],
  ['tree-stump-ec3f48', -9, -3, 2.0],
  ['tree-stump-ec3f48', 21, 14, 1.1],

  // 石头
  ['large-boulder-a29b99', 15, 18, 0.5],
  ['large-boulder-a29b99', -20, -8, 1.8],
  ['medium-rock-e08405', 8, 21, 2.6],
  ['medium-rock-e08405', -12, 2, 1.1],
  ['small-rock-db33a7', 2, -8, 0.3],
  ['small-rock-db33a7', 24, 12, 2.2],

  // 植被
  ['round-bush-cd2ac0', -4, 12, 0.4],
  ['round-bush-cd2ac0', 14, 2, 1.5],
  ['round-bush-cd2ac0', -13, -6, 2.7],
  ['round-bush-cd2ac0', 10, -8, 0.8],
  ['round-bush-cd2ac0', 25, 8, 1.9],
  ['fern-plant-1559b8', 5, 10, 1.2],
  ['fern-plant-1559b8', -6, -10, 2.4],
  ['grass-tuft-a40a08', -2, 6],
  ['grass-tuft-a40a08', 6, 14],
  ['grass-tuft-a40a08', -10, 14],
  ['grass-tuft-a40a08', 17, -3],
  ['wildflower-68d3a1', -1, 15],
  ['wildflower-68d3a1', 12, 7],
  ['wildflower-68d3a1', -8, 5],
  ['cattail-reed-6abbb3', -20, 13],

  // 建筑
  ['log-cabin-4fac3b', -16, 2, 0.6],
  ['camp-tent-3c5c89', 6, 20, 1.4],
  ['lean-to-shelter-f0709f', -10, -16, 2.1],
  ['ranger-station-ef6407', 18, 20, 0.3],
  ['open-woodshed-050a0a', 24, 16, 2.5],
  ['fire-lookout-tower-75a129', -24, -18, 0.9],

  // 营地杂物
  ['campfire-cook-tripod-d95a1e', 3, 6, 0.4],
  ['stone-fire-pit-4136b0', -3, 2, 1.7],
  ['firewood-stack-8a2899', 5, 3, 0.2],
  ['wooden-bench-02e2c8', -13, 5, 1.9],
  ['wooden-barrel-ab50ca', 4, 4],
  ['chopping-block-073b5e', 6, 2, 2.7],
  ['stone-well-2b4717', -18, 6, 0.5],
  ['lantern-post-f47665', 2, 9],
  ['trail-signpost-bd29a7', 8, 6, 1.3],
  ['trail-map-kiosk-be8618', -6, 4, 2.6],

];

/** 会走动的动物：[模型 id, x, z, rotY, 游荡半径] */
const ANIMALS = [
  ['forest-deer-fe648d', 12, 24, 2.4, 7],
  ['red-fox-5c3bc0', -18, 18, 0.8, 5],
  ['forest-rabbit-ea2da0', 9, 9, 1.6, 4],
];

/**
 * 障碍物（玩家不能穿过去）：[x, z, 半径]。
 * 建筑和护林员都在里面，避免人物穿模。
 */
const BLOCKERS = [
  [-16, 2, 3.4],    // log-cabin
  [6, 20, 2.8],     // camp-tent
  [-10, -16, 2.6],  // lean-to-shelter
  [18, 20, 3.2],    // ranger-station
  [24, 16, 2.8],    // open-woodshed
  [-24, -18, 3.0],  // fire-lookout-tower
  [21, 19, 1.8],    // 护林员阿岚（护林站外）
  [-18, 6, 1.5],    // stone-well
  [3, 6, 1.4],      // 篝火
];

/** 代码碎片（练习本堆）位置 */
const FRAGMENTS = [
  ['frag_1', -9, -12],
  ['frag_2', 14, -6],
  ['frag_3', -20, 9],
  ['frag_4', 22, 14],
  ['frag_5', 4, 24],
  ['frag_6', -16, -22],
];

/** 护林员（剧情 NPC）站位 —— 用地形 API 给出的平坦区 */
// 护林员阿岚站在护林站外（离营火 20m，保证第三章「回到营火」真有一段路）
const NPC = { id: 'forest-ranger-6906b0', x: 21, z: 19, rotY: -2.4 };

const BATCH_SIZE = 20;

/**
 * 「3D探索」要能重复玩：每次重玩林子里的东西位置都不一样。
 * 但摆件必须稳稳落在地形上 —— 靠插值算高度最大能差 1.16 米，模型会浮空。
 * 所以这里给每个散件多查几个「精确高度」的候选点，运行时只在候选点里挑。
 */

/** 可以挪动的散件（灌木、蕨类、草丛、小花……）。大型地标和地形不动 —— 它们是地图的锚点。 */
const MOVABLE_PROP_IDS = new Set([
  'round-bush-cd2ac0',
  'fern-plant-1559b8',
  'grass-tuft-a40a08',
  'wildflower-68d3a1',
  'cattail-reed-6abbb3',
  'small-rock-db33a7',
  'medium-rock-e08405',
  'tree-stump-ec3f48',
  'dead-tree-6795fa',
  'young-pine-0d7695',
  // 第四章、第五章的目标点 —— 位置每轮变，得重新找
  'fire-lookout-tower-75a129',
  'stone-well-2b4717',
]);

/** 确定性伪随机：候选点必须每次跑脚本都一样，否则 git diff 会一直变。 */
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 在 (x,z) 周围生成 count 个候选点 */
function candidatesFor(x, z, count, minR, maxR, seed) {
  const rng = makeRng(seed);
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + rng() * 0.9;
    const r = minR + rng() * (maxR - minR);
    out.push({
      x: Math.round(x + Math.cos(angle) * r),
      z: Math.round(z + Math.sin(angle) * r),
    });
  }
  return out;
}

/** 玩家可行走范围（米），高度网格覆盖这个范围 */
const GRID_MIN = -32;
const GRID_MAX = 32;
const GRID_STEP = 4;

function buildGridPoints() {
  const points = [];
  for (let x = GRID_MIN; x <= GRID_MAX; x += GRID_STEP) {
    for (let z = GRID_MIN; z <= GRID_MAX; z += GRID_STEP) {
      points.push({ x, z });
    }
  }
  return points;
}

async function fetchHeights(points) {
  // 一次问太多点服务端会返回空，分批问更稳。
  const byKey = new Map();

  for (let i = 0; i < points.length; i += BATCH_SIZE) {
    const batch = points.slice(i, i + BATCH_SIZE);
    // 分号不能编码 —— 服务端靠它切分多个点。
    const query = batch.map((p) => `${p.x},${p.z}`).join(';');
    const response = await fetch(`${TERRAIN_API}?at=${query}`);
    if (!response.ok) {
      throw new Error(`地形 API HTTP ${response.status}`);
    }
    const data = await response.json();
    for (const point of data.points ?? []) {
      byKey.set(`${point.x},${point.z}`, point);
    }
    process.stdout.write(`  批次 ${Math.floor(i / BATCH_SIZE) + 1}: ${data.points?.length ?? 0}/${batch.length} 点\n`);
  }

  return byKey;
}

function buildFile(heights, gridHeights) {
  const placementLines = PLACEMENTS.map(([id, x, z, rotY, scale]) => {
    const point = heights.get(`${x},${z}`);
    const y = point ? point.y : 0;
    const flags = [];
    if (rotY !== undefined) flags.push(`rotY: ${rotY}`);
    if (scale !== undefined) flags.push(`scale: ${scale}`);
    return `  { id: '${id}', x: ${x}, z: ${z}, y: ${y}${flags.length ? ', ' + flags.join(', ') : ''} },`;
  }).join('\n');

  const fragmentLines = FRAGMENTS.map(([id, x, z]) => {
    const point = heights.get(`${x},${z}`);
    const y = point ? point.y : 0;
    return `  { id: '${id}', x: ${x}, z: ${z}, y: ${y} },`;
  }).join('\n');

  const npcPoint = heights.get(`${NPC.x},${NPC.z}`);
  const npcY = npcPoint ? npcPoint.y : 0;

  const animalLines = ANIMALS.map(([id, x, z, rotY, roam]) => {
    const point = heights.get(`${x},${z}`);
    const y = point ? point.y : 0;
    return `  { id: '${id}', x: ${x}, z: ${z}, y: ${y}, rotY: ${rotY}, roam: ${roam} },`;
  }).join('\n');

  const blockerLines = BLOCKERS.map(([x, z, radius]) => `  { x: ${x}, z: ${z}, radius: ${radius} },`).join('\n');

  const gridValues = [];
  for (let x = GRID_MIN; x <= GRID_MAX; x += GRID_STEP) {
    const row = [];
    for (let z = GRID_MIN; z <= GRID_MAX; z += GRID_STEP) {
      const point = gridHeights.get(`${x},${z}`);
      row.push(point ? Math.round(point.y * 100) / 100 : 0);
    }
    gridValues.push(row);
  }

  return `/**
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
export const RANGER = { id: '${NPC.id}', x: ${NPC.x}, z: ${NPC.z}, y: ${npcY}, rotY: ${NPC.rotY} };

/** 代码碎片（练习本堆）散落点 */
export const FRAGMENT_SPOTS: AdventureFragmentSpot[] = [
${fragmentLines}
];

/** 地形高度网格 —— 玩家行走时贴着地形走，不会浮空或陷进地里 */
export const TERRAIN_GRID = {
  min: ${GRID_MIN},
  max: ${GRID_MAX},
  step: ${GRID_STEP},
  /** values[xIndex][zIndex] */
  values: [
${gridValues.map((row) => '    [' + row.join(', ') + '],').join('\n')}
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
${animalLines}
];

/** 玩家走不过去的地方，避免人物穿模 */
export const BLOCKERS: AdventureBlocker[] = [
${blockerLines}
];

/** 场景里所有静态摆件 */
export const PLACEMENTS: AdventurePlacement[] = [
${placementLines}
];

/** 玩家模型 */
export const PLAYER_MODEL_ID = 'hiker-3d1a41';

/** 代码碎片道具模型 —— 练习本堆 */
export const FRAGMENT_MODEL_ID = 'exercise-book-stack-266d9d';

/** 地面地形模型 */
export const TERRAIN_MODEL_ID = 'nature-forest-terrain-0e61f0';
`;
}

async function main() {
/** 把候选点写成 lib/adventure3d/variantSpots.ts */
function buildSpotsFile(candidateHeights, groups) {
  const resolve = (list) =>
    list
      .map((p) => {
        const point = candidateHeights.get(`${p.x},${p.z}`);
        // 不在地形网格上的点直接丢开 —— 那种点高度是假的，模型会悬空或者埋进地里
        if (!point || point.on_mesh === false) return null;
        return { x: p.x, z: p.z, y: Math.round(point.y * 100) / 100 };
      })
      .filter(Boolean);

  const block = (list) =>
    list
      .map((cands) => {
        const items = resolve(cands);
        if (!items.length) return '  [],';
        return (
          '  [\n' +
          items.map((c) => `    { x: ${c.x}, z: ${c.z}, y: ${c.y} },`).join('\n') +
          '\n  ],'
        );
      })
      .join('\n');

  const rangerItems = resolve(groups.rangerCandidates);
  const rangerBlock =
    rangerItems.length > 0
      ? '[\n' +
          rangerItems.map((c) => `  { x: ${c.x}, z: ${c.z}, y: ${c.y} },`).join('\n') +
          '\n]'
      : '[]';

  return `/**
 * 「3D探险」的候选摆位 —— 由 scripts/generate-adventure-layout.mjs 生成，请勿手改。
 *
 * 用途：让 3D 探索能重复玩。每次重玩，散件/碎片/动物/护林员都换一个位置，
 * 林子看起来就变了。
 *
 * 这里的 y 全部来自地形 API 的精确高度（不是插值），所以模型不会浮空。
 * 不在地形网格上的候选点已经被剔除。
 *
 * 重新生成：node scripts/generate-adventure-layout.mjs
 */

export interface SpotCandidate {
  x: number;
  z: number;
  y: number;
}

/** 与 sceneLayout.PLACEMENTS 一一对应；只有散件有候选点 */
export const PROP_SPOT_CANDIDATES: SpotCandidate[][] = [
${block(groups.propCandidates)}
];

/** 与 sceneLayout.FRAGMENT_SPOTS 一一对应 */
export const FRAGMENT_SPOT_CANDIDATES: SpotCandidate[][] = [
${block(groups.fragmentCandidates)}
];

/** 与 sceneLayout.ANIMALS 一一对应 */
export const ANIMAL_SPOT_CANDIDATES: SpotCandidate[][] = [
${block(groups.animalCandidates)}
];

/** 护林员阿岚的备选站位（始终在护林站附近） */
export const RANGER_SPOT_CANDIDATES: SpotCandidate[] = ${rangerBlock};
`;
}

  // 候选点：让「3D探索」能重复玩 —— 散件、碎片、动物、护林员各自有几个精确高度的备选位置
  const propCandidates = PLACEMENTS.map(([id, x, z], index) =>
    MOVABLE_PROP_IDS.has(id) ? candidatesFor(x, z, 3, 2.5, 4.5, 1000 + index) : []
  );
  const fragmentCandidates = FRAGMENTS.map(([, x, z], index) =>
    candidatesFor(x, z, 4, 4, 9, 2000 + index)
  );
  const animalCandidates = ANIMALS.map(([, x, z], index) =>
    candidatesFor(x, z, 3, 3.5, 7, 3000 + index)
  );
  const rangerCandidates = candidatesFor(NPC.x, NPC.z, 3, 1.2, 2.6, 4000);

  const candidatePoints = [
    ...propCandidates.flat(),
    ...fragmentCandidates.flat(),
    ...animalCandidates.flat(),
    ...rangerCandidates,
  ];
  const points = [
    ...PLACEMENTS.map(([, x, z]) => ({ x, z })),
    ...ANIMALS.map(([, x, z]) => ({ x, z })),
    ...FRAGMENTS.map(([, x, z]) => ({ x, z })),
    { x: NPC.x, z: NPC.z },
  ];
  console.log(`查询 ${points.length} 个地形高度…`);
  const heights = await fetchHeights(points);

  const gridPoints = buildGridPoints();
  console.log(`查询 ${gridPoints.length} 个地形网格点…`);
  const gridHeights = await fetchHeights(gridPoints);

  const offMesh = points.filter((p) => heights.get(`${p.x},${p.z}`)?.on_mesh === false);
  if (offMesh.length) {
    console.warn(`⚠ 这些点不在地形网格上（会被抬到 y=0）：`, offMesh.map((p) => `${p.x},${p.z}`).join(' '));
  }

  fs.writeFileSync(OUT_FILE, buildFile(heights, gridHeights), 'utf8');
  console.log(`已写入 ${path.relative(process.cwd(), OUT_FILE)}`);

  console.log(`查询 ${candidatePoints.length} 个候选点…`);
  const candidateHeights = await fetchHeights(candidatePoints);
  fs.writeFileSync(
    OUT_SPOTS_FILE,
    buildSpotsFile(candidateHeights, {
      propCandidates,
      fragmentCandidates,
      animalCandidates,
      rangerCandidates,
    }),
    'utf8',
  );
  console.log(`已写入 ${path.relative(process.cwd(), OUT_SPOTS_FILE)}`);
}

main().catch((error) => {
  console.error('[generate-adventure-layout] failed:', error);
  process.exitCode = 1;
});
