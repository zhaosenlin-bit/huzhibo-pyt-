import {
    EMPTY_EXPLORE_PROGRESS,
    EXPLORE_QUESTS,
    getObjectiveCount,
    getObjectiveTarget,
    getQuest,
    isObjectiveMet,
    TOTAL_FRAGMENTS,
    type ExploreProgress,
} from '@/lib/adventure3d/questChain';
import type { ForestTargets } from '@/lib/adventure3d/variants';

const TARGETS: ForestTargets = {
    camp: { x: 3, z: 6, label: '营火' },
    tower: { x: -24, z: -18, label: '瞭望塔' },
    well: { x: -18, z: 6, label: '石井' },
};

function progressWith(overrides: Partial<ExploreProgress> = {}): ExploreProgress {
    return { ...EMPTY_EXPLORE_PROGRESS, ...overrides };
}

describe('3D探索 · 任务链', () => {
    test('五章三幕，章节号连续', () => {
        expect(EXPLORE_QUESTS).toHaveLength(5);
        expect(EXPLORE_QUESTS.map((q) => q.chapter)).toEqual([1, 2, 3, 4, 5]);
        expect(EXPLORE_QUESTS.map((q) => q.act)).toEqual([1, 1, 1, 2, 3]);
    });

    test('每一章都有剧情、目标和奖励', () => {
        EXPLORE_QUESTS.forEach((quest) => {
            expect(quest.story.length).toBeGreaterThan(0);
            expect(quest.objective).toBeDefined();
            expect(quest.rewards.coins).toBeGreaterThan(0);
            expect(quest.rewards.xp).toBeGreaterThan(0);
        });
    });

    test('目标类型覆盖四种', () => {
        const kinds = EXPLORE_QUESTS.map((q) => q.objective.kind);
        expect(kinds).toContain('collect');
        expect(kinds).toContain('answer');
        expect(kinds).toContain('reach');
        expect(kinds).toContain('collect_and_reach');
    });

    test('第一章的目标随通关次数变严，但封顶在碎片总数', () => {
        const q1 = getQuest('q1')!;
        expect(getObjectiveCount(q1, progressWith())).toBe(3);
        expect(getObjectiveCount(q1, progressWith({ clears: { q1: 1 } }))).toBe(4);
        expect(getObjectiveCount(q1, progressWith({ clears: { q1: 2 } }))).toBe(5);
        expect(getObjectiveCount(q1, progressWith({ clears: { q1: 9 } }))).toBe(TOTAL_FRAGMENTS);
    });

    test('不是递增的章节，目标不随通关次数变', () => {
        const q4 = getQuest('q4')!;
        expect(getObjectiveCount(q4, progressWith())).toBe(5);
        expect(getObjectiveCount(q4, progressWith({ clears: { q4: 3 } }))).toBe(5);
    });

    test('收集类目标：捡够了才算达成', () => {
        const q1 = getQuest('q1')!;
        expect(isObjectiveMet(q1, progressWith({ notebooks: ['a', 'b'] }))).toBe(false);
        expect(isObjectiveMet(q1, progressWith({ notebooks: ['a', 'b', 'c'] }))).toBe(true);
    });

    test('答题类目标用 roundDone —— 通关过也能再答一次', () => {
        const q2 = getQuest('q2')!;
        // 已经通关过（done 里有），但本轮还没答
        expect(isObjectiveMet(q2, progressWith({ done: ['q2'] }))).toBe(false);
        // 本轮答过了
        expect(isObjectiveMet(q2, progressWith({ done: ['q2'], roundDone: ['q2'] }))).toBe(true);
    });

    test('走到某处：目标点位置来自这一轮的森林', () => {
        const q3 = getQuest('q3')!;
        expect(isObjectiveMet(q3, progressWith(), { x: 3, z: 8 }, TARGETS)).toBe(true);
        expect(isObjectiveMet(q3, progressWith(), { x: 20, z: 20 }, TARGETS)).toBe(false);
    });

    test('既捡又到：两个条件都满足才算达成', () => {
        const q4 = getQuest('q4')!;
        const five = ['a', 'b', 'c', 'd', 'e'];
        expect(isObjectiveMet(q4, progressWith({ notebooks: five }), { x: -24, z: -18 }, TARGETS)).toBe(
            true
        );
        // 位置到了但没捡够
        expect(isObjectiveMet(q4, progressWith({ notebooks: ['a'] }), { x: -24, z: -18 }, TARGETS)).toBe(
            false
        );
        // 捡够了但没到
        expect(isObjectiveMet(q4, progressWith({ notebooks: five }), { x: 0, z: 0 }, TARGETS)).toBe(false);
    });

    test('目标点能解析成坐标和名字', () => {
        expect(getObjectiveTarget(getQuest('q3')!, TARGETS)).toEqual(TARGETS.camp);
        expect(getObjectiveTarget(getQuest('q4')!, TARGETS)).toEqual(TARGETS.tower);
        expect(getObjectiveTarget(getQuest('q5')!, TARGETS)).toEqual(TARGETS.well);
        // 收集类和答题类没有指向某个点
        expect(getObjectiveTarget(getQuest('q1')!, TARGETS)).toBeNull();
        expect(getObjectiveTarget(getQuest('q2')!, TARGETS)).toBeNull();
    });
});
