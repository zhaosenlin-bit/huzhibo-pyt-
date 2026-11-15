/**
 * 「3D探索」任务链：剧情 + 目标 + 挑战 + 奖励。
 *
 * 设计目标是让「探索」和「学习」长在一起：
 *   - 探索森林捡回「练习本」（代码碎片）→ 有即时回馈（金币/钻石/经验）
 *   - 护林员出题考你 → 答对解锁一个真的能用的技能
 *   - 把答案带回营火 → 收尾奖励
 *
 * 任务状态存在云端进度里（explore_progress），换设备也能接着玩。
 */

import type { Question } from '@/lib/campaigns';

export interface ExploreProgress {
  /** 当前任务 id */
  current: string;
  /** 已完成的任务 id */
  done: string[];
  /** 已捡到的练习本 id */
  notebooks: string[];
}

export const EMPTY_EXPLORE_PROGRESS: ExploreProgress = {
  current: 'q1',
  done: [],
  notebooks: [],
};

export type QuestObjective =
  | { kind: 'collect'; count: number; hint: string }
  | { kind: 'answer'; challengeId: string; hint: string }
  | { kind: 'reach'; x: number; z: number; label: string; hint: string };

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
  title: string;
  /** 剧情台词，按顺序逐条显示 */
  story: string[];
  objective: QuestObjective;
  /** kind=answer 时的挑战题 */
  challenge?: Question;
  rewards: QuestRewards;
}

/** 挑战题：护林员阿岚出的题 */
export const EXPLORE_CHALLENGES: Record<string, Question> = {
  q2_notebook_code: {
    id: 'q2_notebook_code',
    type: 'code',
    question: '把 1 到 5 打印出来，每行一个数字。请补全这段代码：\n\nfor i in range(1, ___):\n    print(i)',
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
    question: '下面这段代码会打印什么？\n\nfruits = ["苹果", "香蕉"]\nfor f in fruits:\n    print(f)',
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
  },
  {
    id: 'q2',
    chapter: 2,
    title: '第二章 · 笔记本里的谜题',
    story: [
      '你在护林站找到阿岚，他接过练习本翻了翻：「这页留了个问题 —— 答对了，这段代码就会变成你的技能。」',
      '「代码题答不紧张，写个大概意思就行，提示会一直在。」',
    ],
    objective: {
      kind: 'answer',
      challengeId: 'q2_notebook_code',
      hint: '走到护林站找到阿岚，按 E 答对他出的题。',
    },
    challenge: EXPLORE_CHALLENGES.q2_notebook_code,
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
    title: '第三章 · 回到营地',
    story: [
      '「快，把答案带回营火那边 —— 学到的东西只有回到营地才算真正收进背包。」',
      '你抱着练习本，沿着小路往营火走。',
    ],
    objective: {
      kind: 'reach',
      x: 3,
      z: 6,
      label: '营火',
      hint: '回到营火旁（地图上有篝火和三脚架）。',
    },
    rewards: {
      coins: 300,
      diamonds: 120,
      xp: 250,
      note: '把答案带回营地，完成这次探险',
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
};

export function getQuest(questId: string): ExploreQuest | undefined {
  return EXPLORE_QUESTS.find((quest) => quest.id === questId);
}

/**
 * 根据当前进度算出任务目标是否达成。
 */
export function isObjectiveMet(
  quest: ExploreQuest,
  progress: ExploreProgress,
  playerPosition?: { x: number; z: number }
): boolean {
  switch (quest.objective.kind) {
    case 'collect':
      return progress.notebooks.length >= quest.objective.count;
    case 'answer':
      return progress.done.includes(quest.id);
    case 'reach': {
      if (!playerPosition) return false;
      const dx = playerPosition.x - quest.objective.x;
      const dz = playerPosition.z - quest.objective.z;
      return dx * dx + dz * dz <= 36; // 6 米内
    }
    default:
      return false;
  }
}
