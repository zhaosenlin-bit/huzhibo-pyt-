'use client';

/**
 * 「3D探索」主页。
 *
 * 重点：**每一章都能反复玩**。
 *   - 「换一片林子」换一个种子 —— 地形、练习本位置、动物、护林员站位、瞭望塔、
 *     石井全都会变，林子看起来是另一片。
 *   - 「重玩这一章」= 换林子 + 从这一章重新开始。
 *   - 通关次数会累计，章节目标也会随通关次数变严（第一章：捡 3 → 4 → 5 → 6 本）。
 */

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import dynamicImport from 'next/dynamic';
import { ArrowLeft, Compass, Map, RefreshCcw, Sparkles, Swords, Trophy } from 'lucide-react';

import { useGameStore } from '@/store/gameStore';
import { useAuthStore } from '@/store/authStore';
import { IS_EXPLORE_ENABLED } from '@/lib/adventure3d/feature';
import {
    EXPLORE_QUESTS,
    EXPLORE_SKILL_NAMES,
    getObjectiveCount,
    getQuest,
    TOTAL_FRAGMENTS,
    type ExploreQuest,
} from '@/lib/adventure3d/questChain';

const Adventure3D = dynamicImport(() => import('@/components/world/Adventure3D'), {
    ssr: false,
    loading: () => (
        <div className="flex h-screen w-full items-center justify-center bg-[#0a0e27] font-pixel text-cyan-300">
            3D探险加载中...
        </div>
    ),
});

/** 目标文案 —— 跟场景里的 HUD 一致 */
function describeObjective(quest: ExploreQuest, progress: { clears?: Record<string, number> }) {
    if (quest.objective.kind === 'collect') {
        const need = getObjectiveCount(quest, progress as never);
        return `找回 ${need} 本练习本（走近就自动捡起来）`;
    }
    if (quest.objective.kind === 'answer') {
        return '找到护林员阿岚，按 E 答对他出的题';
    }
    if (quest.objective.kind === 'collect_and_reach') {
        const need = getObjectiveCount(quest, progress as never);
        const label =
            quest.objective.target === 'tower' ? '瞭望塔' : quest.objective.target === 'well' ? '石井' : '目标';
        return `捡齐 ${need} 本练习本，再前往${label}（位置每回都不一样）`;
    }
    return '回到营火旁';
}

export default function ExplorePage() {
    const { isAuthenticated } = useAuthStore();
    const exploreProgress = useGameStore((state) => state.exploreProgress);
    const setExploreProgress = useGameStore((state) => state.setExploreProgress);
    const [inScene, setInScene] = useState(false);

    const progress = exploreProgress ?? {
        current: 'q1',
        done: [] as string[],
        notebooks: [] as string[],
        roundDone: [] as string[],
        clears: {} as Record<string, number>,
    };

    const currentQuest = useMemo(() => getQuest(progress.current), [progress.current]);
    const doneCount = progress.done.length;
    const totalClears = Object.values(progress.clears ?? {}).reduce((sum, n) => sum + n, 0);

    /**
     * 换一片林子重玩。
     * 换种子 → 地形/碎片/动物/阿岚/瞭望塔/石井全变；本轮的收集清零。
     */
    const startRun = (questId: string) => {
        const seed = `forest-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4).toString(36)}`;
        setExploreProgress({
            ...progress,
            current: questId,
            seed,
            notebooks: [],
            roundDone: [],
        });
        setInScene(true);
    };

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const params = new URLSearchParams(window.location.search);
        if (params.get('play') === '1') {
            setInScene(true);
        }
    }, []);

    // 未开启时整个页面不存在（生产构建里默认关闭）
    if (!IS_EXPLORE_ENABLED) {
        return (
            <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0a0e27] px-6 text-center text-slate-300">
                <div className="text-3xl">🧭</div>
                <p className="text-base font-semibold text-white">3D探索暂未开放</p>
                <Link
                    href="/"
                    className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-cyan-400"
                >
                    返回首页
                </Link>
            </main>
        );
    }

    if (inScene) {
        return (
            <Adventure3D
                exitLabel="返回探索地图"
                onExit={() => {
                    setInScene(false);
                    window.history.replaceState(null, '', '/explore');
                }}
            />
        );
    }

    if (!isAuthenticated) {
        return (
            <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0a0e27] px-6 text-center text-slate-300">
                <p>请先登录，再开始 3D 探索。</p>
                <Link
                    href="/"
                    className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-cyan-400"
                >
                    返回首页登录
                </Link>
            </div>
        );
    }

    return (
        <main className="min-h-screen bg-gradient-to-b from-[#0a0e27] via-[#16233f] to-[#0a0e27] px-4 py-6 text-slate-200 sm:px-8">
            <div className="mx-auto max-w-5xl">
                <header className="mb-6 flex flex-wrap items-center gap-3">
                    <Link
                        href="/"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-slate-300 transition hover:bg-white/10"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        返回冒险岛
                    </Link>
                    <h1 className="flex items-center gap-2 text-xl font-semibold text-white">
                        <Compass className="h-5 w-5 text-cyan-400" />
                        3D探索
                    </h1>
                    <span className="text-xs text-slate-500">边逛森林边学 Python</span>
                </header>

                {/* 进度概览 */}
                <section className="mb-6 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                        <p className="text-xs text-slate-400">当前任务</p>
                        <p className="mt-1 text-sm font-medium text-white">
                            {currentQuest ? currentQuest.title : '探险完成'}
                        </p>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                        <p className="text-xs text-slate-400">通关进度</p>
                        <p className="mt-1 text-sm font-medium text-white">
                            {doneCount} / {EXPLORE_QUESTS.length} 章
                        </p>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                        <p className="text-xs text-slate-400">累计通关</p>
                        <p className="mt-1 text-sm font-medium text-white">
                            {totalClears} 次
                            {progress.notebooks.length > 0 ? (
                                <span className="ml-2 text-xs text-slate-400">
                                    本轮练习本 {progress.notebooks.length}/{TOTAL_FRAGMENTS}
                                </span>
                            ) : null}
                        </p>
                    </div>
                </section>

                {/* 开始 / 换林子 */}
                <section className="mb-8 flex flex-wrap gap-3">
                    <button
                        type="button"
                        onClick={() => startRun(currentQuest?.id ?? 'q1')}
                        className="group flex items-center gap-3 rounded-2xl border-2 border-cyan-400/50 bg-gradient-to-r from-cyan-600/80 to-teal-600/80 px-6 py-4 text-left transition hover:border-cyan-300 hover:from-cyan-500/80 hover:to-teal-500/80"
                    >
                        <Swords className="h-8 w-8 shrink-0 text-white" />
                        <div>
                            <h2 className="font-pixel text-lg text-white">
                                {totalClears > 0 ? '换一片林子 · 再玩一次' : '进入森林'}
                            </h2>
                            <p className="mt-1 text-xs text-cyan-50/90">
                                地形、练习本位置、阿岚站位都会换 —— 换的是整片林子
                            </p>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => startRun('q1')}
                        className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-5 py-4 text-sm text-slate-200 transition hover:bg-white/10 active:scale-95"
                    >
                        <RefreshCcw className="h-4 w-4" />
                        从第一章重玩
                    </button>
                </section>

                {/* 剧情任务 */}
                <section className="mb-8">
                    <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
                        <Sparkles className="h-4 w-4 text-amber-300" />
                        剧情任务
                    </h3>
                    <ol className="space-y-3">
                        {EXPLORE_QUESTS.map((quest) => {
                            const done = progress.done.includes(quest.id);
                            const active = progress.current === quest.id;
                            const clears = progress.clears?.[quest.id] ?? 0;
                            return (
                                <li
                                    key={quest.id}
                                    className={`rounded-2xl border px-4 py-3 transition ${
                                        active
                                            ? 'border-cyan-400/50 bg-cyan-400/10'
                                            : done
                                              ? 'border-emerald-500/40 bg-emerald-500/10'
                                              : 'border-white/10 bg-white/[0.03]'
                                    }`}
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div className="flex min-w-0 items-start gap-3">
                                            <span
                                                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                                    done ? 'bg-emerald-500 text-white' : 'bg-white/10 text-slate-300'
                                                }`}
                                            >
                                                {done ? '✓' : quest.chapter}
                                            </span>
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h4 className="text-sm font-semibold text-white">{quest.title}</h4>
                                                    {active ? (
                                                        <span className="rounded-full bg-cyan-400/20 px-2 py-0.5 text-[10px] text-cyan-200">
                                                            进行中
                                                        </span>
                                                    ) : null}
                                                    {clears > 0 ? (
                                                        <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] text-amber-200">
                                                            通关 {clears} 次
                                                        </span>
                                                    ) : null}
                                                </div>
                                                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                                                    {quest.story[0]}
                                                </p>
                                                <p className="mt-2 text-xs text-slate-300">
                                                    目标：{describeObjective(quest, progress)}
                                                </p>
                                                <p className="mt-1 text-xs text-amber-200/80">
                                                    奖励：金币 {quest.rewards.coins} · 钻石 {quest.rewards.diamonds} · 经验{' '}
                                                    {quest.rewards.xp}
                                                    {quest.rewards.skill
                                                        ? ` · 技能「${EXPLORE_SKILL_NAMES[quest.rewards.skill] ?? quest.rewards.skill}」`
                                                        : ''}
                                                </p>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => startRun(quest.id)}
                                            title="换一片林子，从这一章重新开始"
                                            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-slate-200 transition hover:bg-white/10"
                                        >
                                            <RefreshCcw className="h-3.5 w-3.5" />
                                            重玩这章
                                        </button>
                                    </div>
                                </li>
                            );
                        })}
                    </ol>
                </section>

                {/* 说明 */}
                <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                    <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
                        <Trophy className="h-4 w-4 text-amber-300" />
                        这个模式怎么玩
                    </h3>
                    <ul className="space-y-1.5 text-xs leading-6 text-slate-400">
                        <li>· 五章三幕，从迷路的信使一路到井底的原始代码。</li>
                        <li>
                            · <strong className="text-slate-200">每章都能反复玩</strong>：每次「换一片林子」都会换种子 ——
                            地形重新生成、练习本跑到别处、动物换位置、阿岚换个站位，瞭望塔和石井也搬家。
                        </li>
                        <li>· 通关次数会累计，章节目标也会变严：第一章第一次捡 3 本，第二次要 4 本，第三次 5 本……</li>
                        <li>· 题目每次都从题库重新抽，永远有新题。</li>
                        <li>· 每一章都能单独重玩 —— 不想从头来，就直接跳到那一章。</li>
                        <li>· 每捡一本练习本、每通一章都有金币和经验，重玩也有 —— 这是给你练手的动力。</li>
                    </ul>
                </section>

                <section className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                    <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
                        <Map className="h-4 w-4 text-cyan-300" />
                        森林里有什么
                    </h3>
                    <p className="text-xs leading-6 text-slate-400">
                        模型来自 polyfork.dev 的 Nature & Forest Kit（免费可商用、无需署名）：真实程序化地形、树、建筑、
                        动物和护林员。场景里还有几件我们自己用 Blender 做的道具（数据石碑、老式终端机、二叉树灯）。
                    </p>
                </section>
            </div>
        </main>
    );
}
