"use client";

import { useEffect, useRef, useState } from 'react';
import * as Phaser from 'phaser';
import { gameConfig } from '@/lib/game/config';
import { installPhaserAudioGuard } from '@/lib/game/phaserAudioGuard';
import { destroyPhaserGameSafely } from '@/lib/game/phaserLifecycle';

/**
 * 开放世界的 Phaser 容器。
 *
 * 两个坑：
 *
 * 1. Phaser 是**异步**把 canvas 插进父节点的（要等 boot）。React StrictMode
 *    会双调用 effect：第一次 effect 建完游戏还没插入 canvas 就被 cleanup 了，
 *    于是旧实例的 canvas 事后才插进来，把新实例的 canvas 挤到屏幕外——
 *    表现就是「HUD 都在，但画面全黑」。所以这里给每次 effect 运行建一个
 *    专属容器 div，卸载时连容器一起移除，旧实例的 canvas 就无处可去。
 *
 * 2. 渲染失败时原本只留一块纯黑，什么线索都没有。这里加上自检：初始化抛错、
 *    或主场景 15 秒内没就绪，都会把原因显示出来。
 */

function detectWebGLSupport(): string {
  try {
    const canvas = document.createElement('canvas');
    if (canvas.getContext('webgl2')) return 'WebGL 2 可用';
    if (canvas.getContext('webgl')) return 'WebGL 1 可用（无 WebGL 2）';
    return '不可用（浏览器拒绝了 WebGL 上下文）';
  } catch (error) {
    return `检测时抛出异常：${error instanceof Error ? error.message : String(error)}`;
  }
}

export default function PhaserGame() {
  const gameRef = useRef<Phaser.Game | null>(null);
  const parentRef = useRef<HTMLDivElement>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);
  const [rendererLabel, setRendererLabel] = useState<string>('');
  const [webglSupport, setWebglSupport] = useState<string>('');

  useEffect(() => {
    if (typeof window === 'undefined' || gameRef.current || !parentRef.current) {
      return;
    }

    setWebglSupport(detectWebGLSupport());

    // 每次挂载都用自己的容器，卸载时整体移除。
    const mount = document.createElement('div');
    mount.className = 'h-full w-full';
    parentRef.current.appendChild(mount);

    try {
      installPhaserAudioGuard();
      const shouldExposeDebugHandle =
        typeof window !== 'undefined' &&
        Boolean((window as Window & { __enableWorldDebug?: boolean }).__enableWorldDebug);
      const config = {
        ...gameConfig,
        parent: mount,
      };

      gameRef.current = new Phaser.Game(config);
      if (process.env.NODE_ENV === 'development' || shouldExposeDebugHandle) {
        (window as Window & { __worldPhaserGame?: Phaser.Game | null }).__worldPhaserGame = gameRef.current;
      }

      setRendererLabel(
        gameRef.current.renderer?.type === Phaser.WEBGL
          ? 'Phaser 渲染器：WebGL'
          : 'Phaser 渲染器：Canvas 2D（WebGL 不可用时的回退）'
      );

      window.setTimeout(() => {
        const canvas = mount.querySelector('canvas');
        if (canvas instanceof HTMLCanvasElement) {
          canvas.focus();
        }
      }, 100);

      setIsLoading(false);
    } catch (error) {
      console.error('[PhaserGame] Failed to initialize:', error);
      setInitError(error instanceof Error ? error.message : String(error));
      setIsLoading(false);
    }

    return () => {
      const game = gameRef.current;
      gameRef.current = null;
      destroyPhaserGameSafely(game, mount);
      // 整个专属容器一起带走：即使 Phaser 的 boot 迟到、把 canvas 插了进来，
      // 它也只存在于这个已经被移除的容器里，不会盖住新实例。
      if (mount.parentNode) {
        mount.parentNode.removeChild(mount);
      }
      if (
        process.env.NODE_ENV === 'development' ||
        (typeof window !== 'undefined' &&
          Boolean((window as Window & { __enableWorldDebug?: boolean }).__enableWorldDebug))
      ) {
        (window as Window & { __worldPhaserGame?: Phaser.Game | null }).__worldPhaserGame = null;
      }
    };
  }, []);

  // 看门狗：主场景迟迟不就绪时给出提示，而不是留一块无解释的黑屏。
  useEffect(() => {
    if (initError) {
      return;
    }
    const timeout = window.setTimeout(() => {
      const game = gameRef.current;
      const mainActive = game ? game.scene.isActive('MainScene') : false;
      if (!mainActive) {
        setInitError(
          '15 秒内主场景没有就绪。可能是资源没加载完，也可能是这台浏览器/设备无法正常渲染 3D 画面。'
        );
      }
    }, 15000);

    return () => window.clearTimeout(timeout);
  }, [initError]);

  return (
    <div className="relative h-screen w-full bg-black">
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="font-pixel text-xl text-white">开放世界加载中...</div>
        </div>
      )}

      {initError && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-[#0a0e27]/95 px-6 text-center">
          <div className="text-3xl">🎮</div>
          <h2 className="text-lg font-semibold text-white">开放世界没能启动</h2>
          <p className="max-w-md text-sm leading-relaxed text-slate-300">{initError}</p>
          <ul className="max-w-md space-y-1 text-left text-xs leading-relaxed text-slate-400">
            <li>· {webglSupport || 'WebGL 状态未知'}</li>
            <li>· {rendererLabel || 'Phaser 渲染器：尚未创建'}</li>
            <li>· 内置浏览器（WebView）常常关掉了硬件加速，换 Chrome / Edge 桌面版通常就能正常显示。</li>
          </ul>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-2 rounded-lg bg-cyan-500 px-5 py-2 text-sm font-medium text-white transition hover:bg-cyan-400"
          >
            重新加载
          </button>
        </div>
      )}

      <div ref={parentRef} id="phaser-game" className="h-full w-full" style={{ width: '100%', height: '100vh' }} />
    </div>
  );
}
