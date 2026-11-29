/**
 * 「3D探索」的任务链。
 *
 * 五章、三幕，从迷路的信使一路到井底的原始代码。
 *
 * 关键设计：**每一章都能反复重玩**。
 *   - 练习本、动物、散件、瞭望塔、石井的位置每轮都会变（见 lib/adventure3d/variants.ts）
 *   - 护林员站的位置也变，所以每次都要重新找阿岚
 *   - 章节目标会随通关次数变严（第一章：捡 3 → 4 → 5 → 6 本）
 *   - 题目每轮从题库重新抽
 */

import type { Question } from '@/lib/campaigns';
import { hashSeed } from '@/lib/utils/rng';
import type { ForestTargets } from './variants';

export interface ExploreProgress {
    /** 当前任务 id */
    current: string;
    /** 已完成过的任务 id（去重的集合） */
    done: string[];
    /** 本轮（当前这片林子）已捡到的练习本 id —— 换林子就清零 */
    notebooks: string[];
    /** 本轮已通关的章节（换林子就清零）—— 用来判「这一章本轮是不是已经结算过」 */
    roundDone?: string[];
    /** 每章累计通关次数 */
    clears?: Record<string, number>;
    /** 当前这片林子的种子 */
    seed?: string;
}

export const EMPTY_EXPLORE_PROGRESS: ExploreProgress = {
    current: 'q1',
    done: [],
    notebooks: [],
    roundDone: [],
    clears: {},
};

/** 目标点：营火 / 瞭望塔 / 石井 —— 每轮位置可能不同 */
export type QuestTargetKey = 'camp' | 'tower' | 'well';

export type QuestObjective =
    | { kind: 'collect'; count: number; hint: string }
    | { kind: 'answer'; challengePool: string[]; hint: string }
    | { kind: 'reach'; target: QuestTargetKey; hint: string }
    | {
          kind: 'collect_and_reach';
          count: number;
          target: QuestTargetKey;
          hint: string;
      };

export interface QuestRewards {
    /** 金币 —— 存后端账户，商店/排行榜用 */
    coins: number;
    /** 钻石 —— 训练册的解锁货币 */
    diamonds: number;
    /** 经验 */
    xp: number;
    /** 解锁的技能 id（写进 skills，直接生效） */
    skill?: string;
    /** 奖励说明 */
    note: string;
}

export interface ExploreQuest {
    id: string;
    chapter: number;
    /** 第几幕 */
    act: number;
    title: string;
    /** 剧情台词，按顺序逐条显示 */
    story: string[];
    objective: QuestObjective;
    rewards: QuestRewards;
    /** 重玩时目标是否变严（每通关一次要求 +1，封顶碎片总数） */
    escalating?: boolean;
}

/** 挑战题：护林员阿岚出的题 */
export const EXPLORE_CHALLENGES: Record<string, Question> = {
    q2_notebook_code: {
        id: 'q2_notebook_code',
        type: 'code',
        question:
            '把 1 到 5 打印出来，每行一个数字。请补全这段代码：\n\nfor i in range(1, ___):\n    print(i)',
        answer: '6',
        explanation:
            'range(1, 6) 会依次取到 1、2、3、4、5 —— 右边界不包含，所以要写 6 才能把 5 也打印出来。',
        difficulty: 1,
        subject: 'programming',
        hint: 'range 的第二个参数是「不包含」的上界。',
    },
    q2_notebook_list: {
        id: 'q2_notebook_list',
        type: 'choice',
        question:
            '下面这段代码会打印什么？\n\nfruits = ["苹果", "香蕉"]\nfor f in fruits:\n    print(f)',
        options: ['苹果 香蕉', '苹果\\n香蕉', 'fruits', '会报错'],
        answer: '苹果\\n香蕉',
        explanation:
            'for 循环会把列表里的每一项依次赋给 f，print 一次就输出一行，所以是两行。',
        difficulty: 1,
        subject: 'programming',
        hint: '循环体里有 print，每转一圈就打印一行。',
    },
};

export const EXPLORE_QUESTS: ExploreQuest[] = [
    {
        id: 'q1',
        chapter: 1,
        act: 1,
        title: '第一章 · 迷路的信使',
        story: [
            '营地边蹲着一只瘦弱的信鸽，嘴里衔着一本被雨水打湿的练习本。',
            '护林员阿岚跑过来：「糟了！昨晚的风把信使的练习本吹散了 —— 它们是森林里的代码碎片，每一本里都藏着一段 Python 知识。」',
            '「帮我找回三本。我先去护林站那边等你，捡够了来找我答题。」',
        ],
        objective: {
            kind: 'collect',
            count: 3,
            hint: '在森林里找发着光的练习本堆，走近就会自动捡起来。',
        },
        rewards: {
            coins: 120,
            diamonds: 40,
            xp: 80,
            note: '找回 3 本练习本',
        },
        escalating: true,
    },
    {
        id: 'q2',
        chapter: 2,
        act: 1,
        title: '第二章 · 笔记本里的谜题',
        story: [
            '你在护林站找到阿岚，他接过练习本翻了翻：「这页留了个问题 —— 答对了，这段代码就会变成你的技能。」',
            '「代码题答不紧张，写个大概意思就行，提示会一直在。」',
        ],
        objective: {
            kind: 'answer',
            challengePool: ['q2_notebook_code', 'q2_notebook_list'],
            hint: '走到护林站找到阿岚，按 E 答对他出的题。',
        },
        rewards: {
            coins: 200,
            diamonds: 80,
            xp: 150,
            skill: 'forest_instinct',
            note: '答对护林员的题，解锁技能「森林直觉」',
        },
    },
    {
        id: 'q3',
        chapter: 3,
        act: 1,
        title: '第三章 · 回到营地',
        story: [
            '「快，把答案带回营火那边 —— 学到的东西只有回到营地才算真正收进背包。」',
            '你抱着练习本，沿着小路往营火走。',
        ],
        objective: {
            kind: 'reach',
            target: 'camp',
            hint: '回到营火旁（地图上有篝火和三脚架）。',
        },
        rewards: {
            coins: 300,
            diamonds: 120,
            xp: 250,
            note: '把答案带回营地，完成这次探险',
        },
    },
    {
        id: 'q4',
        chapter: 4,
        act: 2,
        title: '第四章 · 塔上的信',
        story: [
            '阿岚往林子深处指了指：「瞭望塔上有一封信，是陈叔留下的。可塔顶的机关只认得齐全的笔记 —— 六本里的五本，一本都不能少。」',
            '「塔的位置每回都不一样，跟上次不一样才正常。」',
        ],
        objective: {
            kind: 'collect_and_reach',
            count: 5,
            target: 'tower',
            hint: '先把练习本捡到 5 本，再登上瞭望塔读那封信。',
        },
        rewards: {
            coins: 420,
            diamonds: 160,
            xp: 320,
            skill: 'lookout_eye',
            note: '登上瞭望塔，拿到陈叔的信，解锁技能「瞭望之眼」',
        },
    },
    {
        id: 'q5',
        chapter: 5,
        act: 3,
        title: '第五章 · 星落之处',
        story: [
            '井绳在辘轳上晃。陈叔把「原始代码」埋在了井底 —— 据说写这座城的第一行代码就在下面。',
            '「井绳只放完整的笔记上来。六本，一本都不能差。找到了就往下扔，别急。」',
        ],
        objective: {
            kind: 'collect_and_reach',
            count: 6,
            target: 'well',
            hint: '六本练习本全部找齐，再去石井把最后一本捞上来。',
        },
        rewards: {
            coins: 600,
            diamonds: 240,
            xp: 500,
            skill: 'star_reader',
            note: '从井底取回原始代码，解锁技能「读星人」',
        },
    },
];

/** 捡到一本练习本的即时回馈 */
export const NOTEBOOK_REWARD = {
    coins: 30,
    diamonds: 10,
    xp: 20,
};

/** 技能 id → 显示名 */
export const EXPLORE_SKILL_NAMES: Record<string, string> = {
    forest_instinct: '森林直觉',
    lookout_eye: '瞭望之眼',
    star_reader: '读星人',
};

export function getQuest(questId: string): ExploreQuest | undefined {
    return EXPLORE_QUESTS.find((quest) => quest.id === questId);
}

/**
 * 从题库里给这一章挑一道题。
 * 按种子选 —— 同一片林子出同一道题，换片林子就换一道。
 */
export function pickChallenge(quest: ExploreQuest, seed?: string): Question | null {
    if (quest.objective.kind !== 'answer') return null;
    const pool = quest.objective.challengePool.filter((id) => EXPLORE_CHALLENGES[id]);
    if (!pool.length) return null;
    const index = seed ? hashSeed(seed) % pool.length : 0;
    return EXPLORE_CHALLENGES[pool[index]] ?? null;
}

/** 本轮总共能捡到的练习本数量（用于给递增目标封顶） */
export const TOTAL_FRAGMENTS = 6;

/**
 * 本次要捡几本。
 * escalating 的章节每通关一次就多要一本（封顶 TOTAL_FRAGMENTS）。
 */
export function getObjectiveCount(
    quest: ExploreQuest,
    progress: ExploreProgress
): number {
    if (quest.objective.kind === 'collect') {
        const extra = quest.escalating ? progress.clears?.[quest.id] ?? 0 : 0;
        return Math.min(TOTAL_FRAGMENTS, quest.objective.count + extra);
    }
    if (quest.objective.kind === 'collect_and_reach') {
        return Math.min(TOTAL_FRAGMENTS, quest.objective.count);
    }
    return 0;
}

/** 目标点的实际坐标（瞭望塔、石井每轮位置不同） */
export function getObjectiveTarget(
    quest: ExploreQuest,
    targets: ForestTargets
): { x: number; z: number; label: string } | null {
    if (quest.objective.kind === 'reach') {
        return targets[quest.objective.target];
    }
    if (quest.objective.kind === 'collect_and_reach') {
        return targets[quest.objective.target];
    }
    return null;
}

/**
 * 根据当前进度算出任务目标是否达成。
 */
export function isObjectiveMet(
    quest: ExploreQuest,
    progress: ExploreProgress,
    playerPosition?: { x: number; z: number },
    targets?: ForestTargets
): boolean {
    const collected = progress.notebooks.length;

    switch (quest.objective.kind) {
        case 'collect':
            return collected >= getObjectiveCount(quest, progress);
        case 'answer':
            // 用 roundDone 而不是 done —— done 是「通关过」的集合，重玩时也该能再答一次
            return (progress.roundDone ?? []).includes(quest.id);
        case 'reach': {
            if (!playerPosition || !targets) return false;
            const target = targets[quest.objective.target];
            const dx = playerPosition.x - target.x;
            const dz = playerPosition.z - target.z;
            return dx * dx + dz * dz <= 36; // 6 米内
        }
        case 'collect_and_reach': {
            if (!playerPosition || !targets) return false;
            const target = targets[quest.objective.target];
            const dx = playerPosition.x - target.x;
            const dz = playerPosition.z - target.z;
            const reached = dx * dx + dz * dz <= 36;
            return collected >= getObjectiveCount(quest, progress) && reached;
        }
        default:
            return false;
    }
}
