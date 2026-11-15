'use client';

/**
 * 宠物 3D 图鉴 / 展示页。
 *
 * 左边用现有的 2D 立绘列出宠物（不额外开 WebGL 上下文），右边只给当前
 * 选中的那一只开一个 3D 画布 —— 浏览器同源 WebGL 上下文上限很低，
 * 十几个画布同时存在会直接失败。
 */

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, RotateCw, Sparkles } from 'lucide-react';

import { useAuthStore } from '@/store/authStore';
import { usePetStore } from '@/store/petStore';
import { ALL_SELECTABLE_PETS, PET_CONFIGS, PetType } from '@/types/pet';
import { getPetImageUrl } from '@/lib/config/petAssets';
import { migratePetType } from '@/lib/pet/migration';
import { getPet3DAsset } from '@/lib/pet3d/petModelMap';
import Pet3DViewer from './Pet3DViewer';

type Tab = 'mine' | 'dex';

function PetCard({
  petType,
  label,
  subtitle,
  selected,
  onSelect,
}: {
  petType: PetType;
  label: string;
  subtitle?: string;
  selected: boolean;
  onSelect: (type: PetType) => void;
}) {
  const imageUrl = getPetImageUrl(petType, 'normal');
  const config = PET_CONFIGS[petType];

  return (
    <button
      type="button"
      onClick={() => onSelect(petType)}
      className={`flex flex-col items-center gap-1 rounded-2xl border p-3 text-center transition ${
        selected
          ? 'border-cyan-400 bg-cyan-400/10 ring-1 ring-cyan-400/40'
          : 'border-white/10 bg-slate-900/50 hover:border-cyan-400/40 hover:bg-slate-800/60'
      }`}
    >
      <span
        className="flex h-16 w-16 items-center justify-center rounded-xl text-2xl"
        style={{ backgroundColor: `#${(config?.color ?? 0xffffff).toString(16).padStart(6, '0')}22` }}
      >
        {imageUrl ? (
          <img src={imageUrl} alt={label} className="h-14 w-14 object-contain" />
        ) : (
          <span>{config?.icon ?? '🐾'}</span>
        )}
      </span>
      <span className="text-sm font-medium text-slate-100">{label}</span>
      {subtitle ? <span className="text-[11px] text-slate-400">{subtitle}</span> : null}
    </button>
  );
}

export default function Pet3DGallery() {
  const { isAuthenticated } = useAuthStore();
  const pets = usePetStore((state) => state.pets);
  const loadPets = usePetStore((state) => state.loadPets);

  const [tab, setTab] = useState<Tab>('mine');
  const [selectedType, setSelectedType] = useState<PetType | null>(null);
  const [spin, setSpin] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    void loadPets().finally(() => setLoading(false));
  }, [isAuthenticated, loadPets]);

  const ownedTypes = useMemo(() => {
    const types = pets
      .map((pet) => migratePetType(pet.petType))
      .filter((type) => type !== 'egg');
    return Array.from(new Set(types));
  }, [pets]);

  useEffect(() => {
    if (selectedType) return;
    const first = ownedTypes[0] ?? 'code_kitty';
    setSelectedType(first);
  }, [ownedTypes, selectedType]);

  const selectedPet = useMemo(
    () => pets.find((pet) => migratePetType(pet.petType) === selectedType) ?? null,
    [pets, selectedType]
  );

  const selectedConfig = selectedType ? PET_CONFIGS[selectedType] : null;
  const hasModel = selectedType ? getPet3DAsset(selectedType) !== null : false;

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0a0e27] px-6 text-center text-slate-300">
        <p>请先登录，再查看你的 3D 宠物。</p>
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
    <div className="min-h-screen bg-[#0a0e27] px-4 py-6 text-slate-200 sm:px-8">
      <header className="mx-auto mb-6 flex max-w-6xl flex-wrap items-center gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-slate-300 transition hover:bg-white/10"
        >
          <ArrowLeft className="h-4 w-4" />
          返回冒险岛
        </Link>
        <h1 className="flex items-center gap-2 text-xl font-semibold text-white">
          <Sparkles className="h-5 w-5 text-cyan-400" />
          宠物 3D 图鉴
        </h1>
        <span className="text-xs text-slate-500">
          模型来自 polyfork.dev 免费低多边形库 · 可商用 · 无需署名
        </span>
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <section className="rounded-2xl border border-white/10 bg-slate-900/40 p-4">
          <div className="mb-4 flex gap-2">
            <button
              type="button"
              onClick={() => setTab('mine')}
              className={`rounded-lg px-3 py-1.5 text-sm transition ${
                tab === 'mine'
                  ? 'bg-cyan-500 text-white'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              我的宠物{ownedTypes.length ? `（${ownedTypes.length}）` : ''}
            </button>
            <button
              type="button"
              onClick={() => setTab('dex')}
              className={`rounded-lg px-3 py-1.5 text-sm transition ${
                tab === 'dex'
                  ? 'bg-cyan-500 text-white'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              全部图鉴（{ALL_SELECTABLE_PETS.length}）
            </button>
          </div>

          {loading ? (
            <p className="py-10 text-center text-sm text-slate-400">正在读取宠物档案…</p>
          ) : tab === 'mine' ? (
            ownedTypes.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-400">
                还没有宠物。先去冒险岛通关，让宠物蛋孵化吧。
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {ownedTypes.map((type) => (
                  <PetCard
                    key={type}
                    petType={type}
                    label={PET_CONFIGS[type]?.displayName ?? type}
                    subtitle={selectedPet && migratePetType(selectedPet.petType) === type
                      ? `Lv.${selectedPet.level}`
                      : undefined}
                    selected={selectedType === type}
                    onSelect={setSelectedType}
                  />
                ))}
              </div>
            )
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {ALL_SELECTABLE_PETS.map((type) => (
                <PetCard
                  key={type}
                  petType={type}
                  label={PET_CONFIGS[type]?.displayName ?? type}
                  subtitle={PET_CONFIGS[type]?.style}
                  selected={selectedType === type}
                  onSelect={setSelectedType}
                />
              ))}
            </div>
          )}
        </section>

        <aside className="rounded-2xl border border-white/10 bg-slate-900/40 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-white">
                {selectedConfig?.displayName ?? '未选择'}
              </h2>
              <p className="text-xs text-slate-400">
                {selectedConfig?.style} · {selectedConfig?.icon}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSpin((value) => !value)}
              aria-label={spin ? '停止旋转' : '开始旋转'}
              title={spin ? '停止旋转' : '开始旋转'}
              className={`rounded-lg border px-2.5 py-1.5 transition ${
                spin
                  ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-300'
                  : 'border-white/10 bg-white/5 text-slate-400 hover:bg-white/10'
              }`}
            >
              <RotateCw className="h-4 w-4" />
            </button>
          </div>

          {selectedType ? (
            <Pet3DViewer petType={selectedType} spin={spin} height={380} />
          ) : null}

          {selectedConfig ? (
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              {selectedConfig.description}
            </p>
          ) : null}

          {selectedPet ? (
            <dl className="mt-4 grid grid-cols-2 gap-2 text-xs">
              {[
                ['等级', `Lv.${selectedPet.level}`],
                ['经验', `${selectedPet.exp}`],
                ['战斗力', `${selectedPet.battlePower}`],
                ['智力', `${selectedPet.attributes.intelligence}`],
                ['创造力', `${selectedPet.attributes.creativity}`],
                ['毅力', `${selectedPet.attributes.persistence}`],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-white/5 px-3 py-2">
                  <dt className="text-slate-500">{label}</dt>
                  <dd className="mt-0.5 text-sm text-slate-100">{value}</dd>
                </div>
              ))}
            </dl>
          ) : null}

          {!hasModel && selectedType ? (
            <p className="mt-3 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
              这只宠物暂时没有 3D 模型。
            </p>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
