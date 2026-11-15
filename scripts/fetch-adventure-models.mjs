/**
 * 从 polyfork.dev 拉取「3D探险」用的 Nature & Forest Kit 模型。
 *
 * 和宠物模型一样：授权允许免费商用、无需署名，但不允许把模型本身当素材
 * 再分发，所以文件不入库（见 .gitignore 里的 /lib/models/）。
 *
 *   node scripts/fetch-adventure-models.mjs
 */

import fs from 'node:fs';
import path from 'node:path';

const CDN_BASE = 'https://polyfork.dev/cdn';
const OUT_DIR = path.resolve('lib/models/adventure');

// Nature & Forest Kit —— 全部 free，palette 与比例统一
const ASSET_IDS = [
  // 地形
  'grass-terrain-blob-c4f709',
  'water-blob-f266b8',
  'round-path-stone-4130f3',
  // 树
  'tall-pine-tree-ab4108',
  'young-pine-0d7695',
  'broadleaf-oak-997c22',
  'birch-tree-181b33',
  'maple-tree-65fa12',
  'dead-tree-6795fa',
  'tree-stump-ec3f48',
  // 石头
  'large-boulder-a29b99',
  'medium-rock-e08405',
  'small-rock-db33a7',
  // 植被
  'round-bush-cd2ac0',
  'fern-plant-1559b8',
  'grass-tuft-a40a08',
  'wildflower-68d3a1',
  'cattail-reed-6abbb3',
  // 建筑
  'log-cabin-4fac3b',
  'camp-tent-3c5c89',
  'lean-to-shelter-f0709f',
  'ranger-station-ef6407',
  'open-woodshed-050a0a',
  'fire-lookout-tower-75a129',
  // 杂物
  'campfire-cook-tripod-d95a1e',
  'stone-fire-pit-4136b0',
  'firewood-stack-8a2899',
  'wooden-bench-02e2c8',
  'wooden-barrel-ab50ca',
  'chopping-block-073b5e',
  'stone-well-2b4717',
  'lantern-post-f47665',
  'trail-signpost-bd29a7',
  'trail-map-kiosk-be8618',
  // 角色与动物
  'hiker-3d1a41',
  'forest-ranger-6906b0',
  'forest-deer-fe648d',
  'red-fox-5c3bc0',
  'forest-rabbit-ea2da0',

  // 地面与拾取物
  'nature-forest-terrain-0e61f0',
  'exercise-book-stack-266d9d',
];

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  let downloaded = 0;
  let skipped = 0;

  for (const id of ASSET_IDS) {
    const target = path.join(OUT_DIR, `${id}.mjs`);
    if (fs.existsSync(target)) {
      skipped++;
      continue;
    }
    try {
      const response = await fetch(`${CDN_BASE}/${id}.mjs`);
      if (!response.ok) {
        console.error(`[fail] ${id}: HTTP ${response.status}`);
        continue;
      }
      const buffer = Buffer.from(await response.arrayBuffer());
      fs.writeFileSync(target, buffer);
      downloaded++;
      console.log(`[ok]   ${id} (${(buffer.length / 1024).toFixed(1)} KB)`);
    } catch (error) {
      console.error(`[fail] ${id}: ${error.message}`);
    }
  }

  const total = fs
    .readdirSync(OUT_DIR)
    .reduce((sum, file) => sum + fs.statSync(path.join(OUT_DIR, file)).size, 0);
  console.log(
    `\n下载 ${downloaded} 个，跳过 ${skipped} 个，共 ${ASSET_IDS.length} 个模型（${(total / 1024 / 1024).toFixed(2)} MB）`
  );
}

main().catch((error) => {
  console.error('[fetch-adventure-models] failed:', error);
  process.exitCode = 1;
});
