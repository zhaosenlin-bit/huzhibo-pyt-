/**
 * 自制 3D 模型的加载器。
 *
 * 为什么有「自制模型」这回事：
 *   场景里的树、石头、动物都来自 polyfork.dev。授权允许免费商用、无需署名，
 *   但**禁止再分发模型本身** —— 所以那些文件只能在 .gitignore 里，
 *   换台机器就得重新下载，也没法改造造型。
 *
 *   自制模型是我们自己的：可以进仓库、可以版本化、可以随时升级。
 *   用 Blender 生成（scripts/blender/build-own-models.py），导出 glb，
 *   这里用 three 的 GLTFLoader 读回来。
 *
 * 走 public/ 用 URL 加载（glb 是数据不是代码），跟 /assets/bosses/*.png 一个路子。
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const OWN_MODEL_URLS = {
    /** 数据石碑：底座 + 符文环 + 顶端数据晶体 */
    dataMonolith: '/assets/models/data_monolith.glb',
    /** 老式终端机：复古绿屏 */
    retroTerminal: '/assets/models/retro_terminal.glb',
    /** 二叉树灯：分枝本身就是一棵二叉树 */
    binaryLamp: '/assets/models/binary_lamp.glb',
} as const;

export type OwnModelKey = keyof typeof OWN_MODEL_URLS;

const loader = new GLTFLoader();
const cache = new Map<OwnModelKey, Promise<THREE.Group>>();

/**
 * 加载一个自制模型。
 * 同一个 key 只加载一次，之后直接给缓存里的克隆。
 */
export function loadOwnModel(key: OwnModelKey): Promise<THREE.Group> {
    const cached = cache.get(key);
    if (cached) return cached;

    const promise = new Promise<THREE.Group>((resolve, reject) => {
        loader.load(
            OWN_MODEL_URLS[key],
            (gltf) => {
                const root = gltf.scene;
                root.traverse((child) => {
                    const mesh = child as THREE.Mesh;
                    if (!mesh.isMesh) return;
                    mesh.castShadow = true;
                    mesh.receiveShadow = true;
                    // 低多边形平面着色，别让法线插值把棱角抹平
                    const geometry = mesh.geometry as THREE.BufferGeometry;
                    if (geometry && 'toNonIndexed' in geometry) {
                        const flat = (geometry as THREE.BufferGeometry).toNonIndexed();
                        flat.computeVertexNormals();
                        mesh.geometry = flat;
                    }
                });
                resolve(root);
            },
            undefined,
            (error) => reject(error)
        );
    });

    cache.set(key, promise);
    return promise;
}

/** 拿一个可独立摆放的副本（同一个模型要放多个位置时用） */
export async function loadOwnModelInstance(key: OwnModelKey): Promise<THREE.Group> {
    const source = await loadOwnModel(key);
    return source.clone(true);
}
