import {
    generateExpeditionLevel,
    generateExpeditionRoute,
} from '@/lib/expedition/generator';
import { EXPEDITION_ACTS, getActForDepth, getTierForDepth } from '@/lib/expedition/story';
import { createRng, hashSeed } from '@/lib/utils/rng';

const WORLD_HEIGHT = 600;

describe('远征 · 确定性随机', () => {
    test('同一个种子得到同一串数字', () => {
        const a = createRng('seed-1');
        const b = createRng('seed-1');
        const c = createRng('seed-2');
        const left = [a(), a(), a(), a()];
        const right = [b(), b(), b(), b()];
        const other = [c(), c(), c(), c()];

        expect(left).toEqual(right);
        expect(left).not.toEqual(other);
    });

    test('hashSeed 对同一输入稳定，对不同输入大概率不同', () => {
        expect(hashSeed('abc')).toBe(hashSeed('abc'));
        expect(hashSeed('abc')).not.toBe(hashSeed('abd'));
    });
});

describe('远征 · 关卡生成', () => {
    test('地形由种子决定：同一 seed + depth 得到同一张图', () => {
        const first = generateExpeditionLevel({ seed: 'run-a', depth: 5 });
        const second = generateExpeditionLevel({ seed: 'run-a', depth: 5 });

        expect(first.level.campaignMapData?.platforms).toEqual(
            second.level.campaignMapData?.platforms
        );
        expect(first.level.campaignMapData?.goal).toEqual(
            second.level.campaignMapData?.goal
        );
    });

    test('换个种子地形就变了', () => {
        const first = generateExpeditionLevel({ seed: 'run-a', depth: 5 });
        const other = generateExpeditionLevel({ seed: 'run-b', depth: 5 });

        expect(first.level.campaignMapData?.platforms).not.toEqual(
            other.level.campaignMapData?.platforms
        );
    });

    test('坐标都是有限数，没有 NaN', () => {
        for (let depth = 1; depth <= 20; depth += 1) {
            const { level } = generateExpeditionLevel({ seed: 'sanity', depth });
            const map = level.campaignMapData!;

            const numbers = [
                ...map.platforms.flatMap((p: any) => [p.x, p.y, p.width]),
                ...(map.enemies ?? []).flatMap((e: any) => [e.x, e.y]),
                ...(map.collectibles ?? []).flatMap((c: any) => [c.x, c.y]),
                map.goal.x,
                map.goal.y,
                map.startPosition!.x,
                map.startPosition!.y,
            ];

            numbers.forEach((value) => {
                expect(Number.isFinite(value)).toBe(true);
            });
        }
    });

    test('终点站在某块平台上，且比平台高 50 像素', () => {
        for (let depth = 1; depth <= 15; depth += 1) {
            const { level } = generateExpeditionLevel({ seed: 'goal', depth });
            const map = level.campaignMapData!;
            const host = map.platforms.find(
                (p: any) =>
                    map.goal.x >= p.x &&
                    map.goal.x <= p.x + p.width &&
                    Math.abs(map.goal.y + 50 - p.y) < 1
            );

            expect(host).toBeDefined();
        }
    });

    test('玩家出生点落在一块平台上，不会一出来就掉下去', () => {
        for (let depth = 1; depth <= 15; depth += 1) {
            const { level } = generateExpeditionLevel({ seed: 'spawn', depth });
            const map = level.campaignMapData!;
            const start = map.startPosition!;
            const standsOnGround = map.platforms.some(
                (p: any) =>
                    start.x >= p.x &&
                    start.x <= p.x + p.width &&
                    p.y > start.y &&
                    p.y - start.y < 160
            );

            expect(standsOnGround).toBe(true);
        }
    });

    test('难度随层数上升：地图更宽、敌人更多、题目更多', () => {
        const shallow = generateExpeditionLevel({ seed: 'diff', depth: 1 });
        const deep = generateExpeditionLevel({ seed: 'diff', depth: 18 });

        expect(deep.level.campaignMapData!.width ?? 0).toBeGreaterThan(
            shallow.level.campaignMapData!.width ?? 0
        );
        expect(deep.level.campaignMapData!.enemies!.length).toBeGreaterThan(
            shallow.level.campaignMapData!.enemies!.length
        );
        expect(deep.level.questions.length).toBeGreaterThanOrEqual(
            shallow.level.questions.length
        );
    });

    test('每层都有题目、收集物和可站立的地面', () => {
        for (let depth = 1; depth <= 12; depth += 1) {
            const { level } = generateExpeditionLevel({ seed: 'content', depth });
            const map = level.campaignMapData!;

            expect(level.questions.length).toBeGreaterThan(0);
            expect(map.collectibles!.length).toBeGreaterThan(0);
            expect(map.platforms.some((p: any) => p.type === 'ground')).toBe(true);
        }
    });

    test('深层关卡解锁机关：移动平台 / 陷阱 / 风区', () => {
        const shallow = generateExpeditionLevel({ seed: 'feat', depth: 2 });
        const deep = generateExpeditionLevel({ seed: 'feat', depth: 15 });
        const deepMap = deep.level.campaignMapData!;

        expect(shallow.level.campaignMapData!.platforms.some((p: any) => p.type === 'moving')).toBe(
            false
        );
        expect(deepMap.platforms.some((p: any) => p.type === 'moving')).toBe(true);
        expect((deepMap.traps ?? []).length).toBeGreaterThan(0);
        expect((deepMap.windZones ?? []).length).toBeGreaterThan(0);
    });

    test('关卡名带地点和主题，每层都有旁白', () => {
        const { level, narration } = generateExpeditionLevel({ seed: 'story', depth: 9 });
        expect(level.name).toContain(' · ');
        expect(narration.line.length).toBeGreaterThan(0);
        expect(narration.objective.length).toBeGreaterThan(0);
    });
});

describe('远征 · 剧情线', () => {
    test('每一幕都覆盖连续且不重叠的深度区间', () => {
        let expectedFrom = 1;
        EXPEDITION_ACTS.forEach((act) => {
            expect(act.depthFrom).toBe(expectedFrom);
            expectedFrom = act.depthTo + 1;
        });
    });

    test('深度落在正确的幕里', () => {
        expect(getActForDepth(1).id).toBe('act-1');
        expect(getActForDepth(3).id).toBe('act-1');
        expect(getActForDepth(4).id).toBe('act-2');
        expect(getActForDepth(9).id).toBe('act-3');
        expect(getActForDepth(12).id).toBe('act-4');
        expect(getActForDepth(13).id).toBe('act-5');
        expect(getActForDepth(99).id).toBe('act-5');
    });

    test('难度档每三层升一档，封顶 5', () => {
        expect(getTierForDepth(1)).toBe(1);
        expect(getTierForDepth(3)).toBe(1);
        expect(getTierForDepth(4)).toBe(2);
        expect(getTierForDepth(12)).toBe(4);
        expect(getTierForDepth(13)).toBe(5);
        expect(getTierForDepth(500)).toBe(5);
    });

    test('路线生成返回连续深度的多层', () => {
        const route = generateExpeditionRoute('seed', 7, 4);
        expect(route).toHaveLength(4);
        expect(route.map((r) => r.narration.depth)).toEqual([7, 8, 9, 10]);
        route.forEach((r) => {
            expect(r.level.campaignMapData!.height).toBe(WORLD_HEIGHT);
        });
    });
});
    test('同一幕里相邻两层的关卡名不会重复', () => {
        for (const seed of ['a', 'b', 'c', 'd', 'e']) {
            for (let depth = 1; depth <= 12; depth += 1) {
                const current = generateExpeditionLevel({ seed, depth });
                const next = generateExpeditionLevel({ seed, depth: depth + 1 });
                if (current.narration.act.id !== next.narration.act.id) continue;
                expect(current.narration.title).not.toBe(next.narration.title);
            }
        }
    });
