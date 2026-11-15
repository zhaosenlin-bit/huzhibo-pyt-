/**
 * 宠物 3D 模型映射表。
 *
 * 模型来自 polyfork.dev 的免费低多边形库：授权允许免费商用、无需署名，
 * 唯一限制是不得把模型本身当作素材再分发（所以模型文件不入库，
 * 见 scripts/fetch-pet-models.mjs 与 .gitignore）。
 *
 * 这些模型不是「网格」而是「配置」：createAsset() 接收 palette（毛色分区）
 * 和体型旋钮，同一份代码就能生成外观各异的多个宠物。因此 19 种可选宠物
 * 只需要 7 个基础模型 + 配色/体型参数。
 *
 * 每个模型的真实尺寸差异很大（猫约 0.4m，龙摆件约 0.09m），展示时统一
 * 由 Pet3DViewer 按包围盒归一化，这里只关心「长得像不像」。
 */

import type { PetType } from '@/types/pet';
import { migratePetType } from '@/lib/pet/migration';

export type Pet3DBaseId =
  | 'cat-base'
  | 'dog-base'
  | 'lion-base'
  | 'rabbit-base'
  | 'wolf-base'
  | 'chicken-base'
  | 'green-dragon-miniature-d9e7d4';

export interface Pet3DAsset {
  /** 基础模型 id，对应 lib/models/pets/{id}.mjs */
  base: Pet3DBaseId;
  /** 传给 createAsset() 的参数 */
  options: {
    colorway?: string;
    palette?: Record<string, string>;
    [knob: string]: unknown;
  };
}

export const PET_3D_ASSETS: Partial<Record<PetType, Pet3DAsset>> = {
  // ===== cute =====
  code_kitty: {
    base: 'cat-base',
    options: {
      colorway: 'grey',
      palette: { coat: '#7C96D6', belly: '#DDE5F2', inner: '#E8B4A8', nose: '#5A4A6A', eye: '#8FB8D8' },
    },
  },
  shiba_debugger: {
    base: 'dog-base',
    options: {
      palette: { coat: '#F28B39', white: '#F8F2E6', tan: '#E9A96B', inner: '#F6D9C0', dark: '#4A3226' },
    },
  },
  silver_lynx: {
    base: 'cat-base',
    options: {
      colorway: 'grey',
      palette: { coat: '#A8B3C2', belly: '#F0F3F7', eye: '#9FD2E8' },
      build: 0.8,
    },
  },
  forest_maine: {
    base: 'cat-base',
    options: {
      colorway: 'ginger',
      palette: { coat: '#8B5E3C', belly: '#D9C4A6' },
      build: 0.9,
    },
  },
  coffee_shadow: {
    base: 'cat-base',
    options: {
      colorway: 'black',
      palette: { coat: '#8C5A3C', belly: '#6B4429' },
      build: 0.85,
    },
  },
  husky_rider: {
    base: 'dog-base',
    options: {
      palette: { coat: '#7DD3FC', white: '#F2F8FF', tan: '#C9DEEC', dark: '#33475B' },
      build: 0.95,
    },
  },
  pom_angel: {
    base: 'rabbit-base',
    options: {
      palette: { coat: '#FBBF24', pale: '#FFF4D6', ring: '#E0A93B', inner: '#F7C9B8' },
      build: 0.95,
      ears: 0.9,
    },
  },
  mini_civet: {
    base: 'cat-base',
    options: {
      colorway: 'grey',
      palette: { coat: '#64748B', belly: '#CBD3DD' },
      build: 0.32,
      legs: 0.8,
    },
  },
  dutch_whisker: {
    base: 'rabbit-base',
    options: {
      palette: { coat: '#EFB08C', pale: '#FBE8DC', ring: '#D79A78', inner: '#F6C6B4' },
      build: 0.9,
      cheeks: 0.85,
    },
  },

  // ===== tech =====
  bit_bot: {
    base: 'cat-base',
    options: {
      colorway: 'ginger',
      palette: { coat: '#F6B341', belly: '#FDEBC8', eye: '#FFD98A' },
    },
  },
  data_sprite: {
    base: 'dog-base',
    options: {
      palette: { coat: '#4F6DFF', white: '#EFF3FF', tan: '#A9BCFF', dark: '#24304F' },
      build: 0.9,
    },
  },
  ava_ai: {
    base: 'cat-base',
    options: {
      colorway: 'grey',
      palette: { coat: '#8AA0FF', belly: '#E6ECFF', eye: '#9FE8FF', dark: '#41548C' },
      build: 0.95,
      tail: 1,
    },
  },
  neon_hound: {
    base: 'wolf-base',
    options: {
      palette: {
        coat: '#22D3EE',
        cream: '#CFFAFE',
        saddle: '#0E7490',
        tailtip: '#FDE047',
        dark: '#0B3D4A',
        eye: '#FDE047',
      },
      build: 0.85,
    },
  },

  // ===== mythic =====
  // 这只龙模型是特例：它读扁平的色键（scales/membrane/...），不像其它动物那样吃 palette 对象。
  code_dragon: {
    base: 'green-dragon-miniature-d9e7d4',
    options: {
      colorway: 'emerald',
      scales: '#F95D4E',
      membrane: '#FF9A80',
      belly: '#FFD9C2',
      gold: '#FFC94D',
    },
  },
  giraffe_oracle: {
    base: 'green-dragon-miniature-d9e7d4',
    options: {
      colorway: 'amethyst',
      scales: '#13A39B',
      membrane: '#6FE3D6',
      belly: '#E7FBF7',
      gold: '#F5D06A',
      wingSpread: 1,
    },
  },
  snow_cat: {
    base: 'cat-base',
    options: {
      colorway: 'grey',
      palette: { coat: '#F6F9FC', belly: '#FFFFFF', eye: '#D4A62A', dark: '#B9C6D4' },
      build: 0.85,
    },
  },
  qiongqi_howl: {
    base: 'lion-base',
    options: {
      palette: {
        coat: '#B45309',
        belly: '#E4B36B',
        muzzle: '#F2D9A8',
        ruff: '#C97A1E',
        hair: '#8A3B06',
        hairDeep: '#5C2403',
      },
      mane: 1,
    },
  },
  taowu_flare: {
    base: 'lion-base',
    options: {
      palette: {
        coat: '#DC2626',
        belly: '#F59E0B',
        muzzle: '#FDE68A',
        ruff: '#B91C1C',
        hair: '#7F1D1D',
        hairDeep: '#450A0A',
      },
      mane: 0.9,
      build: 1,
    },
  },
  golden_roc: {
    base: 'chicken-base',
    options: {
      palette: {
        plumage: '#FACC15',
        wing: '#FDE047',
        tail: '#EAB308',
        red: '#F97316',
        bill: '#FCD34D',
        feet: '#E0A80D',
      },
      combSize: 1,
      tailLength: 1,
      hackle: 1,
      build: 0.95,
    },
  },
};

/**
 * 取宠物的 3D 资产描述。旧版宠物类型先做迁移，保证历史数据也能出模型。
 */
export function getPet3DAsset(petType: string): Pet3DAsset | null {
  const migrated = migratePetType(petType);
  return PET_3D_ASSETS[migrated] ?? null;
}

export function hasPet3DAsset(petType: string): boolean {
  return getPet3DAsset(petType) !== null;
}
