/**
 * 自制模型在场景里的摆位。
 *
 * 跟 sceneLayout.ts 分开放：那边是脚本生成的（别手改），
 * 这边是自家模型，手改没问题。
 *
 * y 由地形高度网格插值算出来，保证每件摆件都稳稳落在地面上。
 */

import { getTerrainHeight } from './sceneLayout';
import type { OwnModelKey } from './ownModels';

export interface OwnPropPlacement {
    key: OwnModelKey;
    x: number;
    z: number;
    /** 绕 Y 轴旋转（弧度） */
    rotY: number;
    scale: number;
}

export const OWN_PROPS: OwnPropPlacement[] = [
    // 营台北侧的平台上 —— 一进森林就能看见，告诉玩家「这里有东西」
    { key: 'dataMonolith', x: -3, z: 15, rotY: 0.35, scale: 1.0 },
    // 护林站东边的空地 —— 护林员阿岚在用的那台
    { key: 'retroTerminal', x: 21, z: 11, rotY: -0.7, scale: 1.0 },
    // 林间空地的二叉树灯 —— 形状本身就是数据结构
    { key: 'binaryLamp', x: -8, z: 4, rotY: 0.9, scale: 1.55 },
    { key: 'binaryLamp', x: 17, z: -3, rotY: -1.3, scale: 1.25 },
    { key: 'dataMonolith', x: -15, z: -9, rotY: 2.1, scale: 0.9 },
];

/** 摆件在地面上的高度 */
export function getOwnPropY(placement: OwnPropPlacement): number {
    return getTerrainHeight(placement.x, placement.z);
}
