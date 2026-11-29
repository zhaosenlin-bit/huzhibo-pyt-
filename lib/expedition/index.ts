/**
 * 「无尽远征」模式入口。
 *
 * 一次性把程序化生成的关卡接进现有的平台引擎：
 * 关卡不是写死的文件，而是按种子生成的 —— 所以关卡是无限的，同一层也能反复重玩。
 */

export {
    generateExpeditionLevel,
    generateExpeditionRoute,
    TIER_LABELS,
} from './generator';
export type {
    ExpeditionLevelConfig,
    GeneratedExpeditionLevel,
} from './generator';

export {
    EXPEDITION_ACTS,
    buildNarration,
    getActForDepth,
    getTierForDepth,
    pickEnemyName,
} from './story';
export type { ExpeditionAct, ExpeditionNarration } from './story';

export {
    createRng,
    hashSeed,
    chance,
    clamp,
    pick,
    pickMany,
    randomFloat,
    randomInt,
} from '@/lib/utils/rng';
export type { Rng } from '@/lib/utils/rng';
