/**
 * 「无尽远征」的关卡生成器。
 *
 * 核心想法：把关卡当成**可以按种子重新生成的程序化产物**，而不是写死的数据。
 * 这样「无限关卡」不是靠堆文件，而是靠规则；同一层重玩换个种子就换一张图。
 *
 * 坐标约定（跟 PlatformGameScene 对齐）：
 *   - 地图高 600，地面平台顶面在 y=550
 *   - 玩家默认起点 (100, 468)，终点站在平台上、y 比平台低 50
 *   - 敌人站在平台上、y 比平台低 30
 *   - 敌人类型：basic/slime、bat、robot、turret、acid_turret、boss
 *   - 收集物类型：coin、gem（key/clue 依赖别的系统，先不生成）
 */

import type { AgeGroup } from '@/types/ageGroup';
import {
    generateQuestionsForAgeGroup,
    generateQuestionsForLevel,
    type CampaignLevel,
    type Question,
} from '@/lib/campaigns';

import { chance, clamp, createRng, pick, randomInt, type Rng } from '@/lib/utils/rng';
import { buildNarration, getTierForDepth, type ExpeditionNarration } from './story';

const WORLD_HEIGHT = 600;
const GROUND_Y = 550;
/** 玩家出生点，引擎默认就是这个 */
const START_X = 100;
const START_Y = GROUND_Y - 100;

/** 各难度档解锁的敌人类型 */
const TIER_ENEMY_TYPES: string[][] = [
    ['basic'],
    ['basic', 'basic', 'bat'],
    ['basic', 'bat', 'robot', 'basic'],
    ['basic', 'bat', 'robot', 'turret', 'basic'],
    ['basic', 'bat', 'robot', 'turret', 'acid_turret', 'robot', 'bat'],
];

export interface ExpeditionLevelConfig {
    /** 决定地形。同一 seed + 同一 depth 一定得到同一张图。 */
    seed: string | number;
    /** 第几层，从 1 开始 */
    depth: number;
    /** 年龄段（有就用年龄段题库） */
    ageGroup?: AgeGroup | null;
}

export interface GeneratedExpeditionLevel {
    /** 可以直接喂给 PlatformGame 的关卡对象 */
    level: CampaignLevel;
    narration: ExpeditionNarration;
}

/**
 * 生成一层远征关卡。
 *
 * 注意：地形由种子决定（可复现），题目每次调用都从题库重新抽（每次都不一样）。
 * 这正是想要的组合 —— 地图可以练熟，题目永远新鲜。
 */
export function generateExpeditionLevel(
    config: ExpeditionLevelConfig
): GeneratedExpeditionLevel {
    const { seed, depth, ageGroup } = config;
    const safeDepth = Math.max(1, Math.floor(depth));
    const rng = createRng(`${seed}::${safeDepth}`);

    const narration = buildNarration(safeDepth, rng);
    const tier = getTierForDepth(safeDepth);

    const worldWidth = Math.min(2600, 1000 + safeDepth * 70);
    const platforms: any[] = [];
    const enemies: any[] = [];
    const collectibles: any[] = [];
    const traps: any[] = [];
    const windZones: any[] = [];

    // ---------- 地面：留几个缺口，缺口上方永远有浮空平台兜底 ----------
    const segmentCount = clamp(Math.round(worldWidth / 460), 3, 7);
    const groundSegments: { x: number; y: number; width: number }[] = [];
    let cursor = 0;
    for (let i = 0; i < segmentCount; i += 1) {
        const width = randomInt(rng, 200, 320);
        const segment = { x: cursor, y: GROUND_Y, width };
        groundSegments.push(segment);
        platforms.push({ x: segment.x, y: segment.y, width: segment.width, type: 'ground' });
        cursor += width;
        if (i < segmentCount - 1) {
            cursor += randomInt(rng, 70, 110); // 缺口
        }
    }
    const mapEnd = cursor;

    // ---------- 上升台阶：从左侧一路升到终点，终点永远可达 ----------
    const stepCount = clamp(Math.round((worldWidth - 260) / 210), 3, 14);
    let stepX = 150;
    let stepY = GROUND_Y - randomInt(rng, 90, 120);
    const steps: { x: number; y: number; width: number }[] = [];
    for (let i = 0; i < stepCount; i += 1) {
        const width = randomInt(rng, 110, 175);
        const y = Math.max(120, stepY - randomInt(rng, 45, 85));
        const step = { x: stepX, y, width };
        steps.push(step);
        stepX += width + randomInt(rng, 55, 100);
        stepY = y;
    }

    // 台阶之外的浮空平台：抄近路的bonus路线
    const extraPlatforms = randomInt(rng, 2, 4 + Math.min(4, Math.floor(safeDepth / 2)));
    for (let i = 0; i < extraPlatforms; i += 1) {
        const x = randomInt(rng, 260, Math.max(300, worldWidth - 320));
        const y = randomInt(rng, 300, 470);
        steps.push({ x, y, width: randomInt(rng, 90, 150) });
    }

    steps.forEach((step) => {
        const platform: any = { x: step.x, y: step.y, width: step.width };
        // 高难度加入弹跳平台：跳得更高，节奏更快
        if (tier >= 3 && chance(rng, 0.22)) {
            platform.bouncy = true;
            platform.bounceForce = randomInt(rng, 700, 1000);
        }
        platforms.push(platform);
    });

    // 终点：站在最后一级台阶上
    const lastStep = steps[steps.length - 1] ?? {
        x: mapEnd - 200,
        y: GROUND_Y - 200,
        width: 140,
    };
    const goal = { x: lastStep.x + lastStep.width / 2, y: lastStep.y - 50 };

    // ---------- 移动平台（第 2 档解锁）----------
    const movingCount = tier >= 2 ? clamp(Math.floor(safeDepth / 3), 1, 4) : 0;
    for (let i = 0; i < movingCount; i += 1) {
        const x = randomInt(rng, 300, Math.max(400, worldWidth - 400));
        const y = randomInt(rng, 260, 430);
        const span = randomInt(rng, 90, 190);
        const vertical = chance(rng, 0.4);
        platforms.push({
            x,
            y,
            width: randomInt(rng, 90, 140),
            type: 'moving',
            movePath: [
                { x, y },
                vertical ? { x, y: y - span } : { x: x + span, y },
            ],
            moveSpeed: randomInt(rng, 50, 110),
        });
    }

    // ---------- 敌人 ----------
    const enemyCount = clamp(2 + Math.floor(safeDepth / 2), 2, 9);
    const enemyTypes = TIER_ENEMY_TYPES[tier - 1];
    for (let i = 0; i < enemyCount; i += 1) {
        // 一半站地面，一半站台阶上
        const onStep = chance(rng, 0.45) && steps.length > 0;
        const host = onStep
            ? steps[randomInt(rng, 0, steps.length - 1)]
            : groundSegments[randomInt(rng, 0, groundSegments.length - 1)];
        const x = clamp(
            host.x + randomInt(rng, 30, Math.max(40, host.width - 30)),
            220,
            worldWidth - 120,
        );
        if (x < 220) continue; // 别在出生点堵人
        enemies.push({
            x,
            y: host.y - 30,
            type: pick(rng, enemyTypes),
            patrolDistance: randomInt(rng, 30, 70),
            moveSpeed: randomInt(rng, 30, 70),
        });
    }

    // ---------- 收集物 ----------
    const coinCount = clamp(4 + Math.floor(safeDepth / 2), 4, 12);
    for (let i = 0; i < coinCount; i += 1) {
        const onStep = chance(rng, 0.55) && steps.length > 0;
        const host = onStep
            ? steps[randomInt(rng, 0, steps.length - 1)]
            : groundSegments[randomInt(rng, 0, groundSegments.length - 1)];
        collectibles.push({
            x: clamp(host.x + randomInt(rng, 20, Math.max(30, host.width - 20)), 60, worldWidth - 60),
            y: host.y - randomInt(rng, 45, 90),
            type: 'coin',
            value: 1,
        });
    }
    // 终点附近放一颗宝石，作为「这一层拿到底」的奖赏
    collectibles.push({ x: goal.x - 90, y: goal.y + 30, type: 'gem', value: 5 });

    // ---------- 陷阱（第 4 档解锁）----------
    if (tier >= 4) {
        const trapCount = clamp(Math.floor(safeDepth / 3), 1, 5);
        for (let i = 0; i < trapCount; i += 1) {
            const segment = groundSegments[randomInt(rng, 0, groundSegments.length - 1)];
            traps.push({
                x: segment.x + randomInt(rng, 40, Math.max(50, segment.width - 40)),
                y: GROUND_Y - 12,
                type: 'spike',
                damage: 1,
                pattern: 'static',
            });
        }
    }

    // ---------- 风区（第 3 档解锁）----------
    if (tier >= 3) {
        const windCount = clamp(Math.floor(safeDepth / 4), 1, 3);
        for (let i = 0; i < windCount; i += 1) {
            windZones.push({
                x: randomInt(rng, 260, Math.max(300, worldWidth - 500)),
                y: 120,
                width: randomInt(rng, 200, 420),
                height: 300,
                direction: chance(rng, 0.5) ? 'left' : 'right',
                windForce: randomInt(rng, 1, 3),
            });
        }
    }

    // ---------- 题目 ----------
    const questionCount = clamp(1 + Math.floor(safeDepth / 3), 1, 3);
    const questions: Question[] = ageGroup
        ? generateQuestionsForAgeGroup(ageGroup, questionCount)
        : generateQuestionsForLevel(clamp(1 + Math.floor(safeDepth / 2), 1, 10), questionCount);

    const level: CampaignLevel = {
        id: `expedition_${safeDepth}`,
        name: narration.title,
        description: narration.line,
        campaignMapData: {
            startPosition: { x: START_X, y: START_Y },
            width: worldWidth,
            height: WORLD_HEIGHT,
            platforms,
            enemies,
            collectibles,
            traps: traps.length ? traps : undefined,
            windZones: windZones.length ? windZones : undefined,
            goal,
        },
        questions,
        story: narration.line,
        rewards: {
            xp: 40 + safeDepth * 14,
            // 金币单次封顶 250：后端 campaign_level_complete 白名单上限是 300，
            // 深处了奖励也不能超，超了后端会直接拒掉这一笔。
            coins: Math.min(250, 20 + safeDepth * 8),
        },
    };

    return { level, narration };
}

/**
 * 生成一整条远征路线（若干层）。
 * 用来在「远征地图」界面预览接下来几层长什么样。
 */
export function generateExpeditionRoute(
    seed: string | number,
    fromDepth: number,
    count: number,
    ageGroup?: AgeGroup | null
): GeneratedExpeditionLevel[] {
    const out: GeneratedExpeditionLevel[] = [];
    for (let i = 0; i < count; i += 1) {
        out.push(generateExpeditionLevel({ seed, depth: fromDepth + i, ageGroup }));
    }
    return out;
}

/** 难度档的展示名 */
export const TIER_LABELS: Record<number, string> = {
    1: '外围',
    2: '断层',
    3: '风蚀带',
    4: '机械腹地',
    5: '零号核心',
};

/** 把 rng 暴露出去给同文件的其它生成逻辑复用 */
export type { Rng };
