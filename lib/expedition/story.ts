/**
 * 远征模式的剧情线。
 *
 * 「无尽远征」不是随机地图堆砌，而是一条有始有终的线：
 * 宜昌猇亭被「数据潮」侵蚀，主角带着老程序员陈叔留下的城市蓝图，
 * 一层一层往里走，每深入一层就还原这座城的一段记忆。
 *
 * 五幕对应五个真实地名（古老背、长江大桥、猇亭古镇、猇亭工业园、零号机房），
 * 每一幕有自己的地点、氛围、敌人代号和关卡素材。
 */

import type { Rng } from '@/lib/utils/rng';
import { pick } from '@/lib/utils/rng';

export interface ExpeditionAct {
    id: string;
    /** 第几幕，从 1 开始 */
    index: number;
    title: string;
    /** 宜昌猇亭的地名 */
    location: string;
    /** 一句话氛围描述 */
    atmosphere: string;
    /** 进入这一幕时播一次的旁白 */
    intro: string;
    /** 关卡名素材，和 themes 拼成「古老背 · 乱码路灯」 */
    placeNames: string[];
    /** 关卡主题词 */
    themes: string[];
    /** 敌人代号 */
    enemies: string[];
    /** 这一幕的目标提示 */
    objective: string;
    depthFrom: number;
    depthTo: number;
}

export const EXPEDITION_ACTS: ExpeditionAct[] = [
    {
        id: 'act-1',
        index: 1,
        title: '城南旧码',
        location: '古老背街道',
        atmosphere: '霓虹开始乱码，整条街像一段没写完的程序。',
        intro:
            '数据潮是从古老背街区的第一盏路灯开始的。那天夜里，整条街的霓虹同时变成了乱码，' +
            '连早餐铺的价目表都只剩下括号和分号。陈叔说，这不是鬼神，是有人在改这座城的源代码。',
        placeNames: ['古老背', '第一盏路灯', '断电的报刊亭', '面馆的价目表', '棋摊', '老式电话亭'],
        themes: ['乱码', '括号', '分号', '光标', '缩进', '变量'],
        enemies: ['乱码虫', '未捕获异常', '语法错误体'],
        objective: '让路灯重新读懂这座城 —— 先从最简单的开始。',
        depthFrom: 1,
        depthTo: 3,
    },
    {
        id: 'act-2',
        index: 2,
        title: '断桥',
        location: '长江大桥',
        atmosphere: '桥断在第七码，断口整齐得像被人用剪刀剪开。',
        intro:
            '桥断在第七码。断口整齐得像被人用剪刀剪开，' +
            '陈叔的声音从碎成光点的数据里传出来：「往下走，别回头看水。」',
        placeNames: ['长江大桥', '第七码断口', '风中的缆索', '倒流的雨', '桥塔', '信号灯', '引桥'],
        themes: ['指针', '引用', '栈', '队列', '断口', '索引'],
        enemies: ['指针幽灵', '空引用', '栈溢出体'],
        objective: '过桥。桥那头有陈叔留下的第一段注释。',
        depthFrom: 4,
        depthTo: 6,
    },
    {
        id: 'act-3',
        index: 3,
        title: '风蚀回廊',
        location: '猇亭古镇',
        atmosphere: '风里带着老式机器的噪音，石头缝里长出没写完的函数。',
        intro:
            '古镇的风里带着老式机器的噪音。墙缝里长出的不是青苔，是一行行没写完的函数，' +
            '写到最后一行就断了，像谁在这里改了半夜也没改完。',
        placeNames: ['猇亭古镇', '未完函数墙', '递归井', '祠堂前的回声', '青石巷', '老钟楼', '石板路'],
        themes: ['递归', '回声', '函数', '参数', '返回', '循环'],
        enemies: ['死循环', '内存泄漏', '分不清的引用'],
        objective: '穿回廊，找出让古镇的钟重新走动的那个函数。',
        depthFrom: 7,
        depthTo: 9,
    },
    {
        id: 'act-4',
        index: 4,
        title: '机械腹地',
        location: '猇亭工业园',
        atmosphere: '流水线还在跑，只是没人操作 —— 它已经自己运行了三千天。',
        intro:
            '流水线还在跑，只是没人操作。它已经自己运行了三千天，' +
            '造出来的东西全是要提交的代码：没人读过，也没人合并过。',
        placeNames: ['猇亭工业园', '三号流水线', '自我复制的工单', '无人值守车间', '机械臂', '传送带', '质检台'],
        themes: ['流水线', '工单', '批次', '缓存', '并发', '调度'],
        enemies: ['并发工人', '竞态条件', '编译器残骸'],
        objective: '关掉流水线。但先得看懂它写的代码。',
        depthFrom: 10,
        depthTo: 12,
    },
    {
        id: 'act-5',
        index: 5,
        title: '零号机房',
        location: '零号机房',
        atmosphere: '所有乱码的源头都在这里。第一行代码署名只有一个字母：T。',
        intro:
            '所有乱码的源头都在这里。机房的门是开着的，像一直等着有人来。' +
            '第一行代码写于很多年前，署名只有一个字母：T。',
        placeNames: ['零号机房', '母带', '未命名的函数', '冷通道', '写给下一个人的信', '主时钟'],
        themes: ['零号', '母带', '冷启动', '中断', '时钟', '源代码'],
        enemies: ['零号错误', '陈叔的旧版本', '未命名的进程'],
        objective: '直面零号机房。那里有这座城真正的源代码。',
        depthFrom: 13,
        depthTo: Number.MAX_SAFE_INTEGER,
    },
];

/** 每一幕的「层间旁白」，同一幕里每层随机取一句，避免每次读起来一样 */
const ACT_FLAVOR: Record<string, string[]> = {
    'act-1': [
        '你踩进一个还没加载完的街区，脚下的地面短暂地闪了一下。',
        '路灯的光开始有节奏地闪 —— 那是数据潮在呼吸。',
        '有一扇卷帘门上写着「请勿使用未定义变量」，陈叔的字迹。',
    ],
    'act-2': [
        '缆绳在风里摆荡，摆动的节奏像某段代码在重试。',
        '桥面的雨往上飘 —— 这是个 bug，但暂时没人修得动。',
        '信号灯开始按某种顺序闪：一个红，两个黄，三个绿。',
    ],
    'act-3': [
        '墙上的函数每读一遍就多写一行，读得越多越完整。',
        '钟楼敲了一声，但没人知道现在是几点。',
        '回廊尽头有张纸条：「别用递归，你会迷路的。」',
    ],
    'act-4': [
        '工单从打印机里自己吐出来，每一张都在申请同一个权限。',
        '机械臂重复着同一个动作已经三千天了，误差不到一毫米。',
        '质检台的灯亮了又灭，像一句没人回答的问题。',
    ],
    'act-5': [
        '冷通道的灯一盏盏亮起，像有人在给你让路。',
        '主时钟走得比别处快。或者说，是别处走得太慢。',
        '那封信被人读过很多遍，纸都软了。',
    ],
};

export interface ExpeditionNarration {
    /** 当前幕 */
    act: ExpeditionAct;
    /** 本层关卡名，例如「古老背 · 乱码路灯」 */
    title: string;
    /** 本层进入时的旁白 */
    line: string;
    /** 本层目标提示 */
    objective: string;
    /** 本层难度档 1-5 */
    tier: number;
    /** 本层是第几层 */
    depth: number;
}

/** 深度 → 幕 */
export function getActForDepth(depth: number): ExpeditionAct {
    const safeDepth = Math.max(1, Math.floor(depth));
    return (
        EXPEDITION_ACTS.find((act) => safeDepth >= act.depthFrom && safeDepth <= act.depthTo) ??
        EXPEDITION_ACTS[EXPEDITION_ACTS.length - 1]
    );
}

/** 难度档：每 3 层升一档，封顶 5 */
export function getTierForDepth(depth: number): number {
    return Math.max(1, Math.min(5, 1 + Math.floor((Math.max(1, depth) - 1) / 3)));
}

/**
 * 为某一层生成旁白。
 * 关卡名 = 地名 + 主题词，两边都随机，所以同一层重玩也会换个名字。
 */
export function buildNarration(depth: number, rng: Rng): ExpeditionNarration {
    const act = getActForDepth(depth);

    // 用深度做轮转偏移：随机起点 + 逐层递增，保证同一幕里相邻层不会撞名。
    // （纯粹随机的话，「棋摊」这种会连着两层重复，看着像 bug。）
    const step = depth - act.depthFrom;
    const place = act.placeNames[(Math.floor(rng() * act.placeNames.length) + step) % act.placeNames.length];
    const theme = act.themes[(Math.floor(rng() * act.themes.length) + step) % act.themes.length];
    const flavorPool = ACT_FLAVOR[act.id] ?? [act.atmosphere];
    const line = flavorPool[(Math.floor(rng() * flavorPool.length) + step) % flavorPool.length];

    return {
        act,
        title: `${place} · ${theme}`,
        line: pick(rng, flavorPool),
        objective: act.objective,
        tier: getTierForDepth(depth),
        depth,
    };
}

/** 这一幕的敌人代号 */
export function pickEnemyName(act: ExpeditionAct, rng: Rng): string {
    return pick(rng, act.enemies);
}
