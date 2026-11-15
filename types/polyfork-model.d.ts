/**
 * polyfork.dev 低多边形模型的类型声明。
 *
 * 模型文件本身是 JS（.mjs），仓库用 allowJs 编译，但为了让 createAsset()
 * 有准确的类型，这里给出显式声明。
 */

declare module '@/lib/models/pets/*' {
  import type { Group } from 'three';

  export function createAsset(options?: Record<string, unknown>): Group;
}

declare module '@/lib/models/adventure/*' {
  import type { Group } from 'three';

  export function createAsset(options?: Record<string, unknown>): Group;
}
