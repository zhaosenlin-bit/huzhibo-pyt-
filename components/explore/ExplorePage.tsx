'use client';

/**
 * 「3D探索」独立板块页面。
 *
 * 首页点「3D探索」进来：先看剧情任务链与当前进度，再进入 3D 场景。
 * 探索的收获跟主游戏打通 —— 捡练习本、答题、完成任务都会发金币/钻石/经验，
 * 还能解锁技能。
 */

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import dynamicImport from 'next/dynamic';
import { ArrowLeft, Compass, Map, Sparkles, Trophy } from 'lucide-react';

import { useAuthStore } from '@/store/authStore';
import { useGameStore } from '@/store/gameStore';
import { IS_EXPLORE_ENABLED } from '@/lib/adventure3d/feature';
import {
  EXPLORE_QUESTS,
  EXPLORE_SKILL_NAMES,
  getQuest,
} from '@/lib/adventure3d/questChain';
import { FRAGMENT_SPOTS } from '@/lib/adventure3d/sceneLayout';

const Adventure3D = dynamicImport(() => import('@/components/world/Adventure3D'), {
  ssr: false,
  loading: () => (
    <div className="flex h-screen w-full items-center justify-center bg-[#0a0e27] font-pixel text-cyan-300">
      3D探险加载中...
    </div>
  ),
});

export default function ExplorePage() {
  const { isAuthenticated } = useAuthStore();
  const exploreProgress = useGameStore((state) => state.exploreProgress);
  const [inScene, setInScene] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('play') === '1') {
      setInScene(true);
    }
  }, []);

  const progress = exploreProgress ?? { current: 'q1', done: [], notebooks: [] };
  const currentQuest = useMemo(() => getQuest(progress.current), [progress.current]);
  const doneCount = progress.done.length;

  // 未开启时整个页面不存在（生产构建里默认关闭）
  if (!IS_EXPLORE_ENABLED) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0a0e27] px-6 text-center text-slate-300">
        <div className="text-3xl">🧭</div>
        <p className="text-base font-semibold text-white">3D探索暂未开放</p>
        <Link
          href="/"
          className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-400"
        >
          返回首页
        </Link>
      </main>
    );
  }

  if (inScene) {
    return (
      <Adventure3D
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
          className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-400"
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
          <span className="text-xs text-slate-500">
            边逛森林边学 Python · 模型来自 polyfork.dev 免费低多边形库
          </span>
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
            <p className="text-xs text-slate-400">任务进度</p>
            <p className="mt-1 text-sm font-medium text-white">
              {doneCount} / {EXPLORE_QUESTS.length} 章
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-slate-400">练习本</p>
            <p className="mt-1 text-sm font-medium text-white">
              {progress.notebooks.length} / {FRAGMENT_SPOTS.length} 本
            </p>
          </div>
        </section>

        {/* 进入按钮 */}
        <button
          type="button"
          onClick={() => setInScene(true)}
          className="group mb-8 flex w-full items-center justify-between gap-4 rounded-2xl border-2 border-cyan-400/50 bg-gradient-to-r from-cyan-600/80 to-teal-600/80 p-5 text-left transition hover:border-cyan-300 hover:from-cyan-500/80 hover:to-teal-500/80"
        >
          <div>
            <h2 className="font-pixel text-xl text-white">进入森林</h2>
            <p className="mt-1 text-sm text-cyan-50/90">
              方向键 / WASD 走动 · 捡回练习本 · 答对护林员的题 · 把答案带回营火
            </p>
          </div>
          <Map className="h-9 w-9 shrink-0 text-white transition group-hover:scale-110" />
        </button>

        {/* 任务链 */}
        <section className="mb-8">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
            <Sparkles className="h-4 w-4 text-amber-300" />
            剧情任务
          </h3>
          <ol className="space-y-3">
            {EXPLORE_QUESTS.map((quest) => {
              const done = progress.done.includes(quest.id);
              const active = progress.current === quest.id;
              return (
                <li
                  key={quest.id}
                  className={`rounded-2xl border p-4 transition ${
                    done
                      ? 'border-emerald-500/40 bg-emerald-500/10'
                      : active
                        ? 'border-cyan-400/50 bg-cyan-500/10'
                        : 'border-white/10 bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        done ? 'bg-emerald-500 text-white' : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {done ? '✓' : quest.chapter}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-semibold text-white">{quest.title}</h4>
                        {active ? (
                          <span className="rounded-full bg-cyan-400/20 px-2 py-0.5 text-[10px] text-cyan-200">
                            进行中
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">
                        {quest.story[0]}
                      </p>
                      <p className="mt-2 text-xs text-slate-300">目标：{quest.objective.hint}</p>
                      <p className="mt-1 text-xs text-amber-200/80">
                        奖励：金币 {quest.rewards.coins} · 钻石 {quest.rewards.diamonds} · 经验{' '}
                        {quest.rewards.xp}
                        {quest.rewards.skill
                          ? ` · 技能「${EXPLORE_SKILL_NAMES[quest.rewards.skill] ?? quest.rewards.skill}」`
                          : ''}
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {/* 拾取说明 */}
        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
            <Trophy className="h-4 w-4 text-amber-300" />
            探索也有回报
          </h3>
          <ul className="space-y-1.5 text-xs leading-relaxed text-slate-400">
            <li>· 森林里每捡一本练习本：金币 +30 · 钻石 +10 · 经验 +20（不受任务限制，随时可捡）</li>
            <li>· 完成第一章：金币 +120 · 钻石 +40 · 经验 +80</li>
            <li>· 答对护林员的题：金币 +200 · 钻石 +80 · 经验 +150 · 解锁技能</li>
            <li>· 把答案带回营火：金币 +300 · 钻石 +120 · 经验 +250</li>
            <li>· 钻石可以在训练册里解锁二段跳、冲刺、滑翔等技能；金币进你的账户余额</li>
          </ul>
        </section>
      </div>
    </main>
  );
}
