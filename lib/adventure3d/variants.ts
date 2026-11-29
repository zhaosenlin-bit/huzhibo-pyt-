/**
 * 「3D探索」的森林变体。
 *
 * 同一章重玩要像换了一片林子：散件重新撒、练习本跑到别的地方、动物换位置、
 * 护林员挪一步、瞭望塔和石井也换个地方（那是第四、五章的目标）。
 *
 * 但不是随便挪 —— 每个候选点的高度都来自地形 API 的精确查询
 * （见 scripts/generate-adventure-layout.mjs 生成的 variantSpots.ts），
 * 所以模型不会浮空或者埋进地里。地形、草丛主体、大树、营火这些是地图的锚点，不动。
 */

import { createRng, randomInt, type Rng } from '@/lib/utils/rng';
import {
    ANIMALS,
    BLOCKERS,
    CAMP,
    FRAGMENT_SPOTS,
    PLACEMENTS,
    RANGER,
    type AdventureAnimal,
    type AdventureBlocker,
    type AdventureFragmentSpot,
    type AdventurePlacement,
} from './sceneLayout';
import {
    ANIMAL_SPOT_CANDIDATES,
    FRAGMENT_SPOT_CANDIDATES,
    PROP_SPOT_CANDIDATES,
    RANGER_SPOT_CANDIDATES,
    type SpotCandidate,
} from './variantSpots';

/** 瞭望塔 / 石井在 PLACEMENTS 里的下标 —— 这两个是第四、五章的目标，每轮换位置 */
const TOWER_PROP_INDEX = PLACEMENTS.findIndex((p) => p.id === 'fire-lookout-tower-75a129');
const WELL_PROP_INDEX = PLACEMENTS.findIndex((p) => p.id === 'stone-well-2b4717');

/** 瞭望塔、石井的原始位置 —— 用来把跟着它们的碰撞体一起搬走 */
const TOWER_ORIGINAL = { x: -24, z: -18 };
const WELL_ORIGINAL = { x: -18, z: 6 };

export interface ForestTarget {
    x: number;
    z: number;
    label: string;
}

export interface ForestTargets {
    /** 营火 —— 第三章「回到营地」 */
    camp: ForestTarget;
    /** 瞭望塔 —— 第四章「塔上的信」 */
    tower: ForestTarget;
    /** 石井 —— 第五章「星落之处」 */
    well: ForestTarget;
}

export interface ForestVariant {
    /** 这片林子的种子 */
    seed: string;
    /** 练习本的新位置（id 不变，位置变） */
    fragments: AdventureFragmentSpot[];
    /** 动物的新位置 */
    animals: AdventureAnimal[];
    /** 散件的新位置（与 PLACEMENTS 一一对应） */
    props: AdventurePlacement[];
    /** 护林员阿岚的新站位 */
    ranger: { x: number; z: number; y: number; rotY: number };
    /** 本轮的三个目标点 */
    targets: ForestTargets;
    /** 跟着瞭望塔/石井搬走的碰撞体 */
    blockers: AdventureBlocker[];
}

function pickCandidate(
    rng: Rng,
    candidates: SpotCandidate[],
    fallback: SpotCandidate
): SpotCandidate {
    if (!candidates.length) return fallback;
    return candidates[randomInt(rng, 0, candidates.length - 1)];
}

/** 把 [0..n) 洗牌 */
function shuffle(rng: Rng, items: number[]): number[] {
    const pool = [...items];
    const out: number[] = [];
    while (pool.length) {
        out.push(pool.splice(randomInt(rng, 0, pool.length - 1), 1)[0]);
    }
    return out;
}

/** 两个点靠得太近就换一个候选 */
function pickSpaced(
    rng: Rng,
    candidates: SpotCandidate[],
    fallback: SpotCandidate,
    taken: { x: number; z: number }[],
    minDistance: number
): SpotCandidate {
    const minSq = minDistance * minDistance;
    const attempts = candidates.length || 1;
    let chosen = fallback;
    for (let i = 0; i < attempts; i += 1) {
        const candidate = candidates.length
            ? candidates[(randomInt(rng, 0, candidates.length - 1) + i) % candidates.length]
            : fallback;
        const clash = taken.some(
            (t) => (t.x - candidate.x) ** 2 + (t.z - candidate.z) ** 2 < minSq
        );
        chosen = candidate;
        if (!clash) break;
    }
    return chosen;
}

/**
 * 按种子生成一片森林。
 *
 * 同 seed 一定得到同一片林子（可以分享、可以复现）；换 seed 就换一片。
 */
export function buildForestVariant(seed: string): ForestVariant {
    const rng = createRng(`adventure3d::${seed}`);

    // ---------- 练习本：先洗牌，让六本分布到林子不同的地方 ----------
    const permutation = shuffle(
        rng,
        FRAGMENT_SPOTS.map((_, index) => index)
    );
    const takenFragmentSpots: { x: number; z: number }[] = [];
    const fragments: AdventureFragmentSpot[] = FRAGMENT_SPOTS.map((spot, index) => {
        const pool = FRAGMENT_SPOT_CANDIDATES[permutation[index]] ?? [];
        const chosen = pickSpaced(
            rng,
            pool,
            { x: spot.x, z: spot.z, y: spot.y },
            takenFragmentSpots,
            4
        );
        takenFragmentSpots.push({ x: chosen.x, z: chosen.z });
        return { id: spot.id, x: chosen.x, z: chosen.z, y: chosen.y };
    });

    // ---------- 动物 ----------
    const animals: AdventureAnimal[] = ANIMALS.map((animal, index) => {
        const pool = ANIMAL_SPOT_CANDIDATES[index] ?? [];
        const chosen = pickCandidate(rng, pool, { x: animal.x, z: animal.z, y: animal.y });
        return {
            ...animal,
            x: chosen.x,
            z: chosen.z,
            y: chosen.y,
            rotY: animal.rotY !== undefined ? animal.rotY + randomInt(rng, -1, 1) : undefined,
        };
    });

    // ---------- 散件 ----------
    const props: AdventurePlacement[] = PLACEMENTS.map((placement, index) => {
        const pool = PROP_SPOT_CANDIDATES[index] ?? [];
        if (!pool.length) return placement;
        const chosen = pickCandidate(rng, pool, {
            x: placement.x,
            z: placement.z,
            y: placement.y,
        });
        return {
            ...placement,
            x: chosen.x,
            z: chosen.z,
            y: chosen.y,
            rotY:
                placement.rotY !== undefined
                    ? placement.rotY + randomInt(rng, -2, 2) * 0.35
                    : undefined,
        };
    });

    // ---------- 瞭望塔 / 石井：第四章、第五章的目标 ----------
    const towerPlacement = props[TOWER_PROP_INDEX] ?? props[0];
    const wellPlacement = props[WELL_PROP_INDEX] ?? props[0];

    // ---------- 护林员 ----------
    const rangerChoice = pickCandidate(rng, RANGER_SPOT_CANDIDATES, {
        x: RANGER.x,
        z: RANGER.z,
        y: RANGER.y,
    });
    const ranger = {
        x: rangerChoice.x,
        z: rangerChoice.z,
        y: rangerChoice.y,
        rotY: (RANGER.rotY ?? 0) + randomInt(rng, -2, 2) * 0.3,
    };

    // ---------- 碰撞体：跟着瞭望塔和石井搬 ----------
    const blockers: AdventureBlocker[] = BLOCKERS.map((blocker) => {
        if (
            Math.abs(blocker.x - TOWER_ORIGINAL.x) < 2 &&
            Math.abs(blocker.z - TOWER_ORIGINAL.z) < 2
        ) {
            return { ...blocker, x: towerPlacement.x, z: towerPlacement.z };
        }
        if (
            Math.abs(blocker.x - WELL_ORIGINAL.x) < 2 &&
            Math.abs(blocker.z - WELL_ORIGINAL.z) < 2
        ) {
            return { ...blocker, x: wellPlacement.x, z: wellPlacement.z };
        }
        return blocker;
    });

    return {
        seed,
        fragments,
        animals,
        props,
        ranger,
        targets: {
            camp: { x: CAMP.x, z: CAMP.z, label: '营火' },
            tower: { x: towerPlacement.x, z: towerPlacement.z, label: '瞭望塔' },
            well: { x: wellPlacement.x, z: wellPlacement.z, label: '石井' },
        },
        blockers,
    };
}

/** 护林员的模型 id */
export const RANGER_MODEL_ID = RANGER.id;
