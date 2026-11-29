/**
 * 远征模式的确定性随机源。
 *
 * 为什么不用 Math.random()：
 *   - 同一个种子必须生成同一张地图。「重玩第 7 层」要能复现上一局的地形，
 *     这样玩家才能说「这次换个打法」，而不是每次都在完全陌生的图上重来。
 *   - 自动化测试要能稳定复现某一层。
 *   - 分享一局（种子）就能分享同一张图。
 */

export type Rng = () => number;

/** 把任意字符串（关卡 id、时间戳）压成一个 32 位种子 */
export function hashSeed(input: string | number): number {
    const text = String(input);
    let hash = 2166136261 >>> 0;
    for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash >>> 0;
}

/** mulberry32：小、快、分布够用的确定性伪随机数发生器 */
export function createRng(seed: number | string): Rng {
    let state = (typeof seed === 'number' ? seed : hashSeed(seed)) >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** 闭区间随机整数 */
export function randomInt(rng: Rng, min: number, max: number): number {
    if (max < min) return min;
    return min + Math.floor(rng() * (max - min + 1));
}

/** 闭区间随机小数 */
export function randomFloat(rng: Rng, min: number, max: number): number {
    return min + rng() * (max - min);
}

/** 随机取一个 */
export function pick<T>(rng: Rng, items: readonly T[]): T {
    return items[Math.floor(rng() * items.length)];
}

/** 不重复地随机取 n 个 */
export function pickMany<T>(rng: Rng, items: readonly T[], count: number): T[] {
    const pool = [...items];
    const out: T[] = [];
    while (pool.length > 0 && out.length < count) {
        out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    }
    return out;
}

/** 按概率掷骰子 */
export function chance(rng: Rng, probability: number): boolean {
    return rng() < probability;
}

/** 把数字夹在区间内 */
export function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}
