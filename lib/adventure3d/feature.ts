/**
 * 「3D探索」功能开关。
 *
 * 目标：这个玩法只在本机/本地开发环境里出现，部署到公开站点（game.codebn.cn）
 * 的构建里完全看不到 —— 首页入口、登录页图标、开放世界站点、独立页面全部隐藏。
 *
 * 规则：
 *   - 生产构建（NODE_ENV=production）→ 一律关闭，没有任何方式能意外打开
 *   - 开发模式 → 默认开启，写 `NEXT_PUBLIC_ENABLE_EXPLORE=0` 可以单独关掉
 *
 * 为什么不靠 .env.local 里的开关：Next.js 在 `next build` 时也会加载
 * `.env.local`，那个值会被内联进正式包。所以生产环境直接按 NODE_ENV 判定，
 * scripts/build.js 里再显式注入 '0' 属于第三道保险。
 */

const IS_PRODUCTION = process.env.NODE_ENV === 'production';

export const IS_EXPLORE_ENABLED =
  IS_PRODUCTION ? false : process.env.NEXT_PUBLIC_ENABLE_EXPLORE !== '0';
