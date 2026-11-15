/**
 * 从 polyfork.dev 拉取宠物 3D 模型。
 *
 * 模型文件不入库：polyfork.dev 的授权允许免费商用、无需署名，但不允许把
 * 模型本身当作素材再分发，所以 .gitignore 排除了 lib/models/pets/。
 * 换机器或重新 clone 后跑一次本脚本即可：
 *
 *   node scripts/fetch-pet-models.mjs
 */

import fs from 'node:fs';
import path from 'node:path';

const CDN_BASE = 'https://polyfork.dev/cdn';
const OUT_DIR = path.resolve('lib/models/pets');

const ASSET_IDS = [
  'cat-base',
  'dog-base',
  'lion-base',
  'rabbit-base',
  'wolf-base',
  'chicken-base',
  'green-dragon-miniature-d9e7d4',
];

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  for (const id of ASSET_IDS) {
    const url = `${CDN_BASE}/${id}.mjs`;
    const target = path.join(OUT_DIR, `${id}.mjs`);

    if (fs.existsSync(target)) {
      console.log(`[skip] ${id} (already present)`);
      continue;
    }

    const response = await fetch(url);
    if (!response.ok) {
      console.error(`[fail] ${id}: HTTP ${response.status} ${response.statusText}`);
      process.exitCode = 1;
      continue;
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    fs.writeFileSync(target, buffer);
    console.log(`[ok]   ${id} (${(buffer.length / 1024).toFixed(1)} KB)`);
  }
}

main().catch((error) => {
  console.error('[fetch-pet-models] failed:', error);
  process.exitCode = 1;
});
