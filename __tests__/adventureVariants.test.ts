import { buildForestVariant } from '@/lib/adventure3d/variants';
import {
    ANIMAL_SPOT_CANDIDATES,
    FRAGMENT_SPOT_CANDIDATES,
    PROP_SPOT_CANDIDATES,
    RANGER_SPOT_CANDIDATES,
} from '@/lib/adventure3d/variantSpots';
import {
    ANIMALS,
    BLOCKERS,
    FRAGMENT_SPOTS,
    PLACEMENTS,
    RANGER,
    getTerrainHeight,
} from '@/lib/adventure3d/sceneLayout';

describe('3D探索 · 森林变体', () => {
    test('同一个种子得到同一片林子', () => {
        const a = buildForestVariant('seed-a');
        const b = buildForestVariant('seed-a');
        expect(a.fragments).toEqual(b.fragments);
        expect(a.animals).toEqual(b.animals);
        expect(a.props).toEqual(b.props);
        expect(a.targets).toEqual(b.targets);
    });

    test('换个种子，林子就变了', () => {
        const a = buildForestVariant('seed-a');
        const b = buildForestVariant('seed-b');
        expect(a.fragments).not.toEqual(b.fragments);
        expect(a.props).not.toEqual(b.props);
    });

    test('碎片位置来自候选点池 —— 高度是查出来的精确值，不是插值', () => {
        const variant = buildForestVariant('seed-c');
        const pool = FRAGMENT_SPOT_CANDIDATES.flat();
        variant.fragments.forEach((spot) => {
            const match = pool.find((p) => p.x === spot.x && p.z === spot.z);
            expect(match).toBeDefined();
            expect(match!.y).toBe(spot.y);
        });
    });

    test('散件的高度也是候选点里的精确值（不会浮空）', () => {
        const variant = buildForestVariant('seed-d');
        variant.props.forEach((prop, index) => {
            const pool = PROP_SPOT_CANDIDATES[index] ?? [];
            if (!pool.length) return;
            const match = pool.find((p) => p.x === prop.x && p.z === prop.z);
            expect(match).toBeDefined();
            expect(match!.y).toBe(prop.y);
        });
    });

    test('六个碎片不会挤在一起', () => {
        for (const seed of ['s1', 's2', 's3', 's4', 's5']) {
            const variant = buildForestVariant(seed);
            for (let i = 0; i < variant.fragments.length; i += 1) {
                for (let j = i + 1; j < variant.fragments.length; j += 1) {
                    const a = variant.fragments[i];
                    const b = variant.fragments[j];
                    const distance = Math.hypot(a.x - b.x, a.z - b.z);
                    expect(distance).toBeGreaterThan(2.5);
                }
            }
        }
    });

    test('瞭望塔和石井是目标点，位置跟着道具一起变', () => {
        const variant = buildForestVariant('seed-e');
        const towerIndex = PLACEMENTS.findIndex((p) => p.id === 'fire-lookout-tower-75a129');
        const wellIndex = PLACEMENTS.findIndex((p) => p.id === 'stone-well-2b4717');
        expect(variant.targets.tower.x).toBe(variant.props[towerIndex].x);
        expect(variant.targets.tower.z).toBe(variant.props[towerIndex].z);
        expect(variant.targets.well.x).toBe(variant.props[wellIndex].x);
        expect(variant.targets.well.z).toBe(variant.props[wellIndex].z);
    });

    test('瞭望塔和石井的碰撞体跟着一起搬', () => {
        const variant = buildForestVariant('seed-f');
        const towerBlocker = variant.blockers.find(
            (b) => Math.abs(b.x - variant.targets.tower.x) < 0.01 && Math.abs(b.z - variant.targets.tower.z) < 0.01
        );
        const wellBlocker = variant.blockers.find(
            (b) => Math.abs(b.x - variant.targets.well.x) < 0.01 && Math.abs(b.z - variant.targets.well.z) < 0.01
        );
        expect(towerBlocker).toBeDefined();
        expect(wellBlocker).toBeDefined();
        // 其他碰撞体不动
        expect(variant.blockers.length).toBe(BLOCKERS.length);
    });

    test('护林员始终在护林站附近', () => {
        for (const seed of ['g1', 'g2', 'g3']) {
            const variant = buildForestVariant(seed);
            const distance = Math.hypot(variant.ranger.x - RANGER.x, variant.ranger.z - RANGER.z);
            expect(distance).toBeLessThanOrEqual(4);
        }
    });

    test('动物还是三只，只是换了位置', () => {
        const variant = buildForestVariant('seed-g');
        expect(variant.animals).toHaveLength(ANIMALS.length);
        const pool = ANIMAL_SPOT_CANDIDATES.flat();
        variant.animals.forEach((animal) => {
            const match = pool.find((p) => p.x === animal.x && p.z === animal.z);
            expect(match).toBeDefined();
        });
    });

    test('护林员的候选点是查过高度的，不会浮空', () => {
        expect(RANGER_SPOT_CANDIDATES.length).toBeGreaterThan(0);
        RANGER_SPOT_CANDIDATES.forEach((candidate) => {
            expect(Number.isFinite(candidate.y)).toBe(true);
        });
    });

    test('营火是地图的锚点 —— 不动', () => {
        const a = buildForestVariant('seed-h');
        const b = buildForestVariant('seed-i');
        expect(a.targets.camp.x).toBe(b.targets.camp.x);
        expect(a.targets.camp.z).toBe(b.targets.camp.z);
    });

    test('碎片 id 保持稳定（收集进度才认得出来）', () => {
        const variant = buildForestVariant('seed-j');
        expect(variant.fragments.map((f) => f.id)).toEqual(FRAGMENT_SPOTS.map((f) => f.id));
    });

    test('地形高度插值仍然可用（玩家走路贴地）', () => {
        expect(Number.isFinite(getTerrainHeight(0, 0))).toBe(true);
    });
});
