"use client";

import { useEffect } from 'react';
import { useGameStore } from '@/store/gameStore';
import { useSoundStore } from '@/store/soundStore';
import { useAuthStore } from '@/store/authStore';
// 引入logger以在生产环境禁用console.log
import '@/lib/logger';

/**
 * 初始化全局store，使Phaser场景可以访问
 */
export default function StoreInitializer() {
  useEffect(() => {
    // 将store暴露到window对象，供Phaser场景使用
    if (typeof window !== 'undefined') {
      (window as any).__gameStore = useGameStore;
      (window as any).__soundStore = useSoundStore;
      // 生产环境不输出日志
      if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
        console.log('[StoreInitializer] Stores initialized on window object');
      }
    }
  }, []);

  // 刷新页面恢复会话时也要重新拉一次云端进度。
  // authStore 只在 login() 里调用 loadFromCloud()，而刷新页面不会走 login，
  // 于是 gameStore 会停在初始值（技能/等级/金币/战役进度全是空的）。
  const { token, isAuthenticated } = useAuthStore();
  const loadFromCloud = useGameStore((state) => state.loadFromCloud);
  const lastSyncTime = useGameStore((state) => state.lastSyncTime);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      return;
    }
    if (lastSyncTime) {
      return; // 已经加载过了（登录流程里会先加载一次）
    }
    void loadFromCloud().catch(() => {
      // 失败已在 gameStore 内部处理，这里不要打断页面
    });
  }, [isAuthenticated, token, lastSyncTime, loadFromCloud]);

  return null; // 不渲染任何内容
}
