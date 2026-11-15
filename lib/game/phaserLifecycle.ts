import type * as Phaser from 'phaser';

type PhaserGameHandle = Pick<Phaser.Game, 'destroy'>;

function clearPhaserContainer(parent: HTMLElement | null | undefined): void {
  if (!parent) {
    return;
  }

  for (const child of Array.from(parent.childNodes)) {
    if (child.parentNode !== parent) {
      continue;
    }

    try {
      parent.removeChild(child);
    } catch (error) {
      if (
        typeof DOMException !== 'undefined' &&
        error instanceof DOMException &&
        error.name === 'NotFoundError'
      ) {
        continue;
      }

      console.warn('[PhaserLifecycle] Failed to clear Phaser container child:', error);
    }
  }
}

export function destroyPhaserGameSafely(
  game: PhaserGameHandle | null | undefined,
  parent?: HTMLElement | null,
): void {
  try {
    // removeCanvas 传 true：让 Phaser 自己在下一帧销毁时摘掉它创建的 canvas。
    // 传 false 时 Phaser 会保留 canvas，而我们的 clearPhaserContainer 跑在
    // Phaser 插入 canvas 之前 —— React StrictMode 双挂载时，旧实例的 canvas 就会
    // 滞留下来，把新实例的画布挤到可视区外（表现是「HUD 都在、画面全黑」）。
    game?.destroy(true);
  } catch (error) {
    console.warn('[PhaserLifecycle] Phaser game destroy failed:', error);
  } finally {
    clearPhaserContainer(parent);
  }
}

export function schedulePhaserDestroy(
  game: PhaserGameHandle,
  onDestroyed: () => void,
  parent?: HTMLElement | null,
): number {
  return window.setTimeout(() => {
    try {
      destroyPhaserGameSafely(game, parent);
    } finally {
      onDestroyed();
    }
  }, 0);
}
