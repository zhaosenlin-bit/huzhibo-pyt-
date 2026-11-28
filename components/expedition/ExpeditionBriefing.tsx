'use client';

/**
 * 远征简报：进入一层之前的剧情卡片。
 *
 * 把「这一层在哪、正在发生什么、你要做什么」讲清楚，
 * 玩家点「进入」之后才开始跑图。
 */

import { MapPin, Swords, Target, ChevronRight, RotateCcw } from 'lucide-react';
import type { ExpeditionNarration } from '@/lib/expedition/story';
import { TIER_LABELS } from '@/lib/expedition/generator';

interface ExpeditionBriefingProps {
    narration: ExpeditionNarration;
    /** 是否是重玩同一层（会换个地形） */
    isReplay?: boolean;
    onStart: () => void;
    onReroll?: () => void;
    onQuit: () => void;
}

export default function ExpeditionBriefing({
    narration,
    isReplay = false,
    onStart,
    onReroll,
    onQuit,
}: ExpeditionBriefingProps) {
    const { act, tier, depth, title, line, objective } = narration;

    return (
        <div className="fixed inset-0 z-[70] flex flex-col items-center justify-center overflow-y-auto bg-[#0a0e27] px-4 py-10">
            <div className="w-full max-w-2xl">
                {/* 幕序号 */}
                <div className="mb-3 flex items-center gap-3">
                    <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 font-pixel text-xs text-amber-200">
                        第 {act.index} 幕
                    </span>
                    <span className="flex items-center gap-1 text-xs text-slate-400">
                        <MapPin className="h-3.5 w-3.5" />
                        {act.location}
                    </span>
                </div>

                {/* 幕标题 */}
                <h1 className="font-pixel text-3xl text-white sm:text-4xl">{act.title}</h1>
                <p className="mt-2 text-sm leading-6 text-slate-400">{act.atmosphere}</p>

                {/* 幕引子 */}
                <div className="mt-6 rounded-2xl border border-cyan-400/20 bg-cyan-400/5 p-4">
                    <p className="text-sm leading-7 text-cyan-100/90">{act.intro}</p>
                </div>

                {/* 本层信息 */}
                <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                            <span className="rounded-md border border-white/15 px-2 py-0.5">
                                第 {depth} 层
                            </span>
                            <span className="rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-0.5 text-cyan-200">
                                {TIER_LABELS[tier] ?? '未知'}
                            </span>
                            {isReplay ? (
                                <span className="rounded-md border border-violet-400/30 bg-violet-400/10 px-2 py-0.5 text-violet-200">
                                    重玩 · 地形已换
                                </span>
                            ) : null}
                        </div>
                    </div>

                    <h2 className="mt-3 font-pixel text-xl text-amber-200">{title}</h2>
                    <p className="mt-2 text-sm leading-6 text-slate-300">{line}</p>

                    <div className="mt-4 space-y-2 text-xs text-slate-400">
                        <p className="flex items-start gap-2">
                            <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-300" />
                            {objective}
                        </p>
                        <p className="flex items-start gap-2">
                            <Swords className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300" />
                            先完成关卡目标，再按本关题数答题过关；答错可以重来。
                        </p>
                    </div>
                </div>

                {/* 操作 */}
                <div className="mt-6 flex flex-wrap gap-3">
                    <button
                        type="button"
                        onClick={onStart}
                        className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-3 font-pixel text-sm text-white transition hover:bg-amber-400 active:scale-95"
                    >
                        进入这一层
                        <ChevronRight className="h-4 w-4" />
                    </button>

                    {onReroll ? (
                        <button
                            type="button"
                            onClick={onReroll}
                            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 font-pixel text-sm text-slate-200 transition hover:bg-white/10 active:scale-95"
                        >
                            <RotateCcw className="h-4 w-4" />
                            换一张图
                        </button>
                    ) : null}

                    <button
                        type="button"
                        onClick={onQuit}
                        className="rounded-xl border border-white/10 px-5 py-3 font-pixel text-sm text-slate-400 transition hover:bg-white/5"
                    >
                        返回远征地图
                    </button>
                </div>
            </div>
        </div>
    );
}
