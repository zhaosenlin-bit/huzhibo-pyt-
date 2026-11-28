'use client';

/**
 * 「无尽远征」主页。
 *
 * 关卡不是文件，是按种子生成的 —— 所以这里没有「关卡列表」，
 * 只有一条往深处走的路线：每一层都由程序生成，换个种子就换一张图。
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamicImport from 'next/dynamic';
import Link from 'next/link';
import {
    ArrowLeft,
    Compass,
    Layers,
    MapPin,
    RotateCcw,
    Route,
    Sparkles,
    Swords,
    Trophy,
} from 'lucide-react';

import { useGameStore } from '@/store/gameStore';
import { useAuthStore } from '@/store/authStore';
import { AGE_GROUP_INFO, type AgeGroup } from '@/types/ageGroup';
import {
    EXPEDITION_ACTS,
    TIER_LABELS,
    generateExpeditionLevel,
    getActForDepth,
    type ExpeditionNarration,
} from '@/lib/expedition';

const PlatformGame = dynamicImport(() => import('@/components/game/PlatformGame'), {
    ssr: false,
    loading: () => (
        <div className="flex h-screen w-full items-center justify-center bg-[#0a0e27] font-pixel text-cyan-300">
            远征加载中...
        </div>
    ),
});

const STORAGE_KEY = 'expedition-run-v1';

interface RunState {
    /** 决定地形的种子 */
    seed: string;
    /** 下一层要打的层数 */
    depth: number;
    /** 历史最深层 */
    bestDepth: number;
    /** 累计通关层数 */
    totalClears: number;
}

function newSeed(): string {
    return `exp-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}

function loadRun(): RunState {
    const fallback: RunState = { seed: newSeed(), depth: 1, bestDepth: 0, totalClears: 0 };
    if (typeof window === 'undefined') return fallback;
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw) as Partial<RunState>;
        return {
            seed: typeof parsed.seed === 'string' && parsed.seed ? parsed.seed : fallback.seed,
            depth: Math.max(1, Number(parsed.depth) || 1),
            bestDepth: Math.max(0, Number(parsed.bestDepth) || 0),
            totalClears: Math.max(0, Number(parsed.totalClears) || 0),
        };
    } catch {
        return fallback;
    }
}

function saveRun(run: RunState) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(run));
    } catch {
        // 隐私模式下写不进去也无所谓，本次会话照样能玩
    }
}

export default function ExpeditionPage() {
    const { isAuthenticated } = useAuthStore();
    const selectedAgeGroup = useGameStore((state) => state.selectedAgeGroup);

    const [run, setRun] = useState<RunState | null>(null);
    const [playing, setPlaying] = useState(false);
    /** 本次要打的那一层 */
    const [targetDepth, setTargetDepth] = useState(1);
    /** 上一层的通关提示 */
    const [clearedDepth, setClearedDepth] = useState<number | null>(null);

    useEffect(() => {
        const loaded = loadRun();
        setRun(loaded);
        setTargetDepth(loaded.depth);
    }, []);

    const ageGroup = (selectedAgeGroup ?? null) as AgeGroup | null;

    /** 接下来几层的预览：名字、难度档、幕 */
    const preview = useMemo(() => {
        if (!run) return [];
        return Array.from({ length: 5 }, (_, index) => {
            const depth = targetDepth + index;
            const generated = generateExpeditionLevel({
                seed: run.seed,
                depth,
                ageGroup,
            });
            return generated.narration;
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [run?.seed, run?.depth, targetDepth, ageGroup]);

    const currentAct = useMemo(() => (run ? getActForDepth(targetDepth) : null), [run, targetDepth]);

    const persist = useCallback((next: RunState) => {
        setRun(next);
        saveRun(next);
    }, []);

    const handleStart = useCallback(() => {
        setPlaying(true);
    }, []);

    const handleExit = useCallback(() => {
        setPlaying(false);
    }, []);

    /** 本层通关：记录进度并把下一层准备好 */
    const handleClear = useCallback(
        (depth: number) => {
            setRun((prev) => {
                if (!prev) return prev;
                const next: RunState = {
                    ...prev,
                    depth: Math.max(prev.depth, depth + 1),
                    bestDepth: Math.max(prev.bestDepth, depth),
                    totalClears: prev.totalClears + 1,
                };
                saveRun(next);
                return next;
            });
            setClearedDepth(depth);
            setTargetDepth(depth + 1);
        },
        []
    );

    /** 换一条路线：换个种子，整条路都变了 */
    const handleReroll = useCallback(() => {
        if (!run) return;
        const next: RunState = {
            ...run,
            seed: newSeed(),
            depth: 1,
        };
        persist(next);
        setTargetDepth(1);
        setClearedDepth(null);
    }, [run, persist]);

    /** 重玩当前层：同一个层号，换个种子 → 地形全变 */
    const handleReplayLayer = useCallback(() => {
        if (!run) return;
        const next: RunState = { ...run, seed: newSeed() };
        persist(next);
        setClearedDepth(null);
    }, [run, persist]);

    if (!isAuthenticated) {
        return (
            <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0a0e27] px-6 text-center text-slate-300">
                <p>请先登录，再开始远征。</p>
                <Link
                    href="/"
                    className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-cyan-400"
                >
                    返回首页登录
                </Link>
            </main>
        );
    }

    if (playing && run) {
        return (
            <PlatformGame
                expedition={{
                    seed: run.seed,
                    depth: targetDepth,
                    ageGroup,
                    onClear: handleClear,
                }}
                onExit={handleExit}
            />
        );
    }

    if (!run) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-[#0a0e27] font-pixel text-cyan-300">
                远征准备中...
            </main>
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
                        <Compass className="h-5 w-5 text-amber-300" />
                        无尽远征
                    </h1>
                    <span className="text-xs text-slate-500">宜昌猇亭 · 数据潮</span>
                </header>

                {/* 统计 */}
                <section className="mb-6 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                        <p className="text-xs text-slate-400">当前层数</p>
                        <p className="mt-1 font-pixel text-2xl text-cyan-200">第 {targetDepth} 层</p>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                        <p className="text-xs text-slate-400">最深纪录</p>
                        <p className="mt-1 font-pixel text-2xl text-amber-200">{run.bestDepth} 层</p>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                        <p className="text-xs text-slate-400">累计通关</p>
                        <p className="mt-1 font-pixel text-2xl text-emerald-200">{run.totalClears} 次</p>
                    </div>
                </section>

                {/* 上一层通关提示 */}
                {clearedDepth !== null ? (
                    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3">
                        <p className="text-sm text-emerald-100">
                            第 {clearedDepth} 层已通关 —— 继续往下，第 {clearedDepth + 1} 层在等你。
                        </p>
                        <button
                            type="button"
                            onClick={() => setClearedDepth(null)}
                            className="rounded-lg border border-emerald-300/30 px-3 py-1.5 text-xs text-emerald-100 transition hover:bg-emerald-400/10"
                        >
                            知道了
                        </button>
                    </div>
                ) : null}

                {/* 当前幕 */}
                {currentAct ? (
                    <section className="mb-6 rounded-[28px] border border-amber-400/20 bg-slate-950/70 p-5">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-0.5 text-[11px] text-amber-200">
                                        第 {currentAct.index} 幕
                                    </span>
                                    <span className="flex items-center gap-1 text-xs text-slate-400">
                                        <MapPin className="h-3.5 w-3.5" />
                                        {currentAct.location}
                                    </span>
                                </div>
                                <h2 className="mt-2 font-pixel text-2xl text-amber-200">
                                    {currentAct.title}
                                </h2>
                                <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300">
                                    {currentAct.atmosphere}
                                </p>
                            </div>
                            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200/90">
                                <div className="text-[11px] uppercase tracking-[0.18em] text-slate-400">
                                    本幕目标
                                </div>
                                <div className="mt-2 max-w-xs">{currentAct.objective}</div>
                            </div>
                        </div>
                    </section>
                ) : null}

                {/* 开始 */}
                <section className="mb-8 flex flex-wrap gap-3">
                    <button
                        type="button"
                        onClick={handleStart}
                        className="group flex items-center gap-3 rounded-2xl border-2 border-amber-400/50 bg-gradient-to-r from-amber-600/80 to-orange-600/80 px-6 py-4 text-left transition hover:border-amber-300 hover:from-amber-500/80 hover:to-orange-500/80"
                    >
                        <Swords className="h-8 w-8 shrink-0 text-white" />
                        <div>
                            <h2 className="font-pixel text-lg text-white">
                                {run.bestDepth > 0 ? `继续深入 · 第 ${targetDepth} 层` : '开始远征'}
                            </h2>
                            <p className="mt-1 text-xs text-amber-50/90">
                                地形按种子生成 · 每次进入题目都不一样
                            </p>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={handleReplayLayer}
                        className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-5 py-4 text-sm text-slate-200 transition hover:bg-white/10 active:scale-95"
                    >
                        <RotateCcw className="h-4 w-4" />
                        重玩这一层（换张图）
                    </button>

                    <button
                        type="button"
                        onClick={handleReroll}
                        className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-5 py-4 text-sm text-slate-200 transition hover:bg-white/10 active:scale-95"
                    >
                        <Route className="h-4 w-4" />
                        换一条路线
                    </button>
                </section>

                {/* 路线预览 */}
                <section className="mb-8">
                    <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
                        <Layers className="h-4 w-4 text-cyan-300" />
                        前方路线
                    </h3>
                    <ol className="space-y-2">
                        {preview.map((item: ExpeditionNarration, index) => (
                            <li
                                key={item.depth}
                                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                                    index === 0
                                        ? 'border-cyan-400/40 bg-cyan-400/10'
                                        : 'border-white/10 bg-white/[0.03]'
                                }`}
                            >
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-white">
                                        第 {item.depth} 层 · {item.title}
                                    </p>
                                    <p className="mt-1 truncate text-xs text-slate-400">
                                        {item.line}
                                    </p>
                                </div>
                                <span className="shrink-0 rounded-md border border-white/15 px-2 py-0.5 text-[11px] text-slate-300">
                                    {TIER_LABELS[item.tier]}
                                </span>
                            </li>
                        ))}
                    </ol>
                </section>

                {/* 说明 */}
                <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                    <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
                        <Sparkles className="h-4 w-4 text-amber-300" />
                        这个模式怎么玩
                    </h3>
                    <ul className="space-y-1.5 text-xs leading-6 text-slate-400">
                        <li>· 关卡由程序生成，不是固定文件 —— 所以层数是无限的，永远有下一层。</li>
                        <li>· 同一层重玩会换一张完全不同的地形，可以练熟走位、换条路线。</li>
                        <li>· 题目每次进入都从题库重新抽，永远有新题。</li>
                        <li>· 越往下难度越高：第 4 层起有移动平台，第 7 层起有风区和弹跳平台，第 10 层起有陷阱。</li>
                        <li>· 剧情分五幕，从古老背街道一路打到零号机房，每幕有自己的旁白。</li>
                        <li>· 每通一层都有金币和经验奖励，重玩也有 —— 这是给你练手的动力。</li>
                    </ul>
                    <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <Trophy className="h-4 w-4" />
                        {ageGroup
                            ? `当前年龄段：${AGE_GROUP_INFO[ageGroup]?.name ?? ageGroup}（题目按年龄段出）`
                            : '未选择年龄段，按通用题库出题'}
                    </div>
                </section>

                {/* 幕一览 */}
                <section className="mt-8">
                    <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
                        <Compass className="h-4 w-4 text-amber-300" />
                        五幕地图
                    </h3>
                    <ol className="space-y-2">
                        {EXPEDITION_ACTS.map((act) => {
                            const reached = targetDepth >= act.depthFrom;
                            return (
                                <li
                                    key={act.id}
                                    className={`rounded-xl border px-4 py-3 ${
                                        reached
                                            ? 'border-amber-400/25 bg-amber-400/[0.06]'
                                            : 'border-white/10 bg-white/[0.02] opacity-60'
                                    }`}
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p className="text-sm font-medium text-white">
                                            第 {act.index} 幕 · {act.title}
                                        </p>
                                        <span className="text-[11px] text-slate-500">
                                            {act.location} · 第 {act.depthFrom} 层起
                                        </span>
                                    </div>
                                    <p className="mt-1 text-xs text-slate-400">{act.atmosphere}</p>
                                </li>
                            );
                        })}
                    </ol>
                </section>
            </div>
        </main>
    );
}
