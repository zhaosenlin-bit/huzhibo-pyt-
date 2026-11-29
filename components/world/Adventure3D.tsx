'use client';

/**
 * 「3D探险」——开放世界里的 3D 探索模式。
 *
 * 设计目标：让探索和学习长在一起。
 *   - 探索森林捡回「练习本」→ 即时回馈（金币 / 钻石 / 经验）
 *   - 护林员阿岚出题 → 答对解锁一个真能用的技能
 *   - 把答案带回营火 → 收尾奖励
 *
 * 场景模型来自 polyfork.dev 的 Nature & Forest Kit（免费可商用、无需署名）：
 * 地面是套件自带的程序化地形，每件摆件的高度都取自地形 API，所以都稳稳落在
 * 地面上；玩家行走时也会贴着地形起伏。
 */

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
// 角色/动物是 SkinnedMesh：普通 Object3D.clone() 不会复制骨骼绑定，
// 旋转克隆出来的骨骼对网格无效（会一直是 T-pose），必须用 SkeletonUtils.clone。
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';

import { useAuthStore } from '@/store/authStore';
import { useGameStore } from '@/store/gameStore';
import { addCoinsToServer } from '@/lib/api/coinAPI';
import type { Question } from '@/lib/campaigns';
import QuestionModal from '@/components/game/QuestionModal';
import { loadAdventureScene } from '@/lib/adventure3d/loadAdventureModels';
import { loadOwnModelInstance } from '@/lib/adventure3d/ownModels';
import { OWN_PROPS } from '@/lib/adventure3d/ownProps';
import {
  FRAGMENT_MODEL_ID,
  getTerrainHeight,
  PLAYER_MODEL_ID,
  SPAWN,
  TERRAIN_MODEL_ID,
  WORLD_RADIUS,
  type AdventureAnimal,
  type AdventureFragmentSpot,
  type AdventurePlacement,
} from '@/lib/adventure3d/sceneLayout';
import { buildForestVariant, RANGER_MODEL_ID, type ForestVariant } from '@/lib/adventure3d/variants';
import {
  EMPTY_EXPLORE_PROGRESS,
  EXPLORE_QUESTS,
  EXPLORE_SKILL_NAMES,
  getQuest,
  getObjectiveCount,
  pickChallenge,
  getObjectiveTarget,
  isObjectiveMet,
  TOTAL_FRAGMENTS,
  NOTEBOOK_REWARD,
  type ExploreProgress,
  type ExploreQuest,
} from '@/lib/adventure3d/questChain';

const PLAYER_SPEED = 8;

/**
 * 焦点在输入框里时，游戏按键必须让位。
 *
 * 答题弹窗是自动聚焦的：
 *   - 不让位的话，w/a/s/d 会让角色在答题时乱走；
 *   - 而且移动键会 preventDefault()，字母根本打不进答题框；
 *   - 按 E 跟护林员说话时，这个 e 也会被弹窗自动聚焦的输入框吃掉。
 */
function isTypingTarget(target: EventTarget | null): boolean {
    const el = target as HTMLElement | null;
    if (!el) return false;
    return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable === true;
}
const COLLECT_DISTANCE = 2.8;
const TALK_DISTANCE = 4;
const CAMERA_OFFSET = new THREE.Vector3(0, 15, 19);

interface PlayerState {
  x: number;
  z: number;
  facing: number;
}

/**
 * 把角色的 T-pose 摆成站姿。
 * 角色模型是一套命名关节（LeftArm / RightArm / LeftUpLeg ...），可以直接旋转。
 */
function poseCharacter(group: THREE.Group) {
  const leftArm = group.getObjectByName('LeftArm');
  const rightArm = group.getObjectByName('RightArm');
  if (leftArm) leftArm.rotation.z = -1.25;
  if (rightArm) rightArm.rotation.z = 1.25;

  const leftLeg = group.getObjectByName('LeftUpLeg');
  const rightLeg = group.getObjectByName('RightUpLeg');
  if (leftLeg) leftLeg.rotation.z = -0.04;
  if (rightLeg) rightLeg.rotation.z = 0.04;
}

/** 场景里的所有静态摆件。同一模型的多个实例共享几何体，只克隆节点。 */
function AdventureProps({
    models,
    placements,
}: {
    models: Map<string, THREE.Group>;
    placements: AdventurePlacement[];
}) {
    const items = useMemo(() => {
        return placements.map((placement, index) => {
      const prototype = models.get(placement.id);
      if (!prototype) {
        return null;
      }
      const instance = skeletonClone(prototype);
      instance.position.set(placement.x, placement.y, placement.z);
      if (placement.rotY !== undefined) {
        instance.rotation.y = placement.rotY;
      }
      if (placement.scale !== undefined) {
        instance.scale.multiplyScalar(placement.scale);
      }
      return <primitive key={`${placement.id}-${index}`} object={instance} />;
    });
  }, [models]);

  return <>{items}</>;
}

/** 地面：套件自带的程序化地形 + 海面。 */
function Terrain({ models }: { models: Map<string, THREE.Group> }) {
  const terrain = models.get(TERRAIN_MODEL_ID);
  const terrainInstance = useMemo(() => (terrain ? skeletonClone(terrain) : null), [terrain]);
  if (!terrainInstance) return null;
  return <primitive object={terrainInstance} />;
}

/** 代码碎片（练习本堆）：各自旋转，走近就收集。 */
function CodeFragments({
    collected,
    onCollect,
    spots,
}: {
    collected: string[];
    onCollect: (id: string) => void;
    spots: AdventureFragmentSpot[];
}) {
  const itemRefs = useRef<Record<string, THREE.Group | null>>({});
  const onCollectRef = useRef(onCollect);
  onCollectRef.current = onCollect;
  const models = useCodeFragmentModels();

  const items = useMemo(
    () =>
        spots.map((spot) => {
        const prototype = models.get(FRAGMENT_MODEL_ID);
        if (!prototype) return null;
        const instance = skeletonClone(prototype);
        instance.position.set(spot.x, spot.y, spot.z);
        instance.rotation.y = spot.x * 0.7;
        return (
          <group
            key={spot.id}
            ref={(node) => {
              itemRefs.current[spot.id] = node;
            }}
            position={[spot.x, spot.y, spot.z]}
            visible={!collected.includes(spot.id)}
          >
            <primitive object={instance} />
            <mesh rotation-x={-Math.PI / 2} position-y={0.06}>
              <ringGeometry args={[0.7, 1.05, 28]} />
              <meshBasicMaterial color="#ffd166" transparent opacity={0.7} side={THREE.DoubleSide} />
            </mesh>
            <pointLight color="#ffb703" intensity={5} distance={8} decay={2} position-y={1.4} />
          </group>
        );
      }),
    [models, collected]
  );

  useFrame((state) => {
    const player = (window as unknown as { __adventurePlayer?: PlayerState }).__adventurePlayer;
    const time = state.clock.elapsedTime;

    for (const spot of spots) {
      const node = itemRefs.current[spot.id];
      if (!node) continue;
      if (node.userData.taken) {
        node.visible = false;
        continue;
      }
      node.rotation.y = time * 0.9 + spot.x;
      node.position.y = spot.y + 0.12 + Math.sin(time * 2 + spot.x) * 0.08;

      // 调试钩子：记录碎片状态，方便自动化测试确认数量与拾取。
      if (typeof window !== 'undefined') {
        const registry = ((window as unknown as { __adventureFragments?: Record<string, { x: number; y: number; z: number; taken: boolean }> }).__adventureFragments ??= {});
        registry[spot.id] = {
          x: +node.position.x.toFixed(2),
          y: +node.position.y.toFixed(2),
          z: +node.position.z.toFixed(2),
          taken: Boolean(node.userData.taken),
        };
      }

      if (!player) continue;
      const dx = player.x - spot.x;
      const dz = player.z - spot.z;
      if (dx * dx + dz * dz < COLLECT_DISTANCE * COLLECT_DISTANCE) {
        node.userData.taken = true;
        node.visible = false;
        onCollectRef.current(spot.id);
      }
    }
  });

  return <>{items}</>;
}

/** 碎片道具模型单独加载（只有 6 个实例，但要能独立收集）。 */
function useCodeFragmentModels() {
  const [models, setModels] = useState<Map<string, THREE.Group>>(new Map());
  useEffect(() => {
    let cancelled = false;
    import('@/lib/adventure3d/loadAdventureModels')
      .then(({ loadAdventureScene }) => loadAdventureScene([FRAGMENT_MODEL_ID]))
      .then((loaded) => {
        if (!cancelled) setModels(loaded);
      })
      .catch((error) => console.error('[Adventure3D] 碎片模型加载失败', error));
    return () => {
      cancelled = true;
    };
  }, []);
  return models;
}

/** 护林员阿岚 —— 第二章出题的人。 */
function Ranger({
    models,
    ranger,
}: {
    models: Map<string, THREE.Group>;
    ranger: ForestVariant['ranger'];
}) {
    const prototype = models.get(RANGER_MODEL_ID);
    // 调试钩子：护林员每轮位置会变，自动化验收要知道去哪儿找他
    useEffect(() => {
        (window as unknown as { __adventureRanger?: { x: number; z: number } }).__adventureRanger = {
            x: ranger.x,
            z: ranger.z,
        };
    }, [ranger]);

  const instance = useMemo(() => (prototype ? skeletonClone(prototype) : null), [prototype]);
  if (!instance) return null;
  return (
        <group position={[ranger.x, ranger.y, ranger.z]} rotation-y={ranger.rotY}>
      <primitive object={instance} />
      <mesh rotation-x={-Math.PI / 2} position-y={0.05}>
        <ringGeometry args={[0.9, 1.2, 28]} />
        <meshBasicMaterial color="#67e8f9" transparent opacity={0.6} side={THREE.DoubleSide} />
      </mesh>
      <pointLight color="#67e8f9" intensity={4} distance={7} decay={2} position-y={1.8} />
    </group>
  );
}

/**
 * 会走动的动物：在栖息点周围慢慢游荡，并自带待机小动作（迈腿、摆尾、点头、抖耳）。
 * 模型的骨骼是命名节点（Head / Tail / LeftFrontLeg ...），可以直接旋转。
 */
function Animal({ model, home }: { model?: THREE.Group; home: AdventureAnimal }) {
  const groupRef = useRef<THREE.Group>(null);
  const motion = useRef({
    t: Math.random() * 10,
    dir: Math.random() * Math.PI * 2,
    nextTurn: 1,
    phase: Math.random() * Math.PI * 2,
  });

  const instance = useMemo(() => (model ? skeletonClone(model) : null), [model]);

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;

    const m = motion.current;
    m.t += delta;
    m.nextTurn -= delta;
    if (m.nextTurn <= 0) {
      m.nextTurn = 2.5 + Math.random() * 4;
      m.dir = Math.random() * Math.PI * 2;
    }

    // 绕栖息点慢速游荡（椭圆轨迹，转向时稍微停顿）
    const angle = m.dir + m.t * 0.22;
    const x = home.x + Math.cos(angle) * home.roam * 0.65;
    const z = home.z + Math.sin(angle) * home.roam * 0.65;
    group.position.set(x, getTerrainHeight(x, z), z);

    // 调试钩子：挂到 window，方便自动化测试观察动物有没有在动。
    if (typeof window !== 'undefined') {
      const registry = ((window as unknown as { __adventureAnimals?: Record<string, { x: number; z: number }> }).__adventureAnimals ??= {});
      registry[home.id] = { x: +x.toFixed(2), z: +z.toFixed(2) };
    }
    group.rotation.y = angle + Math.PI / 2;

    // 待机动作：迈腿 + 摆尾 + 点头 + 抖耳
    const stride = Math.sin(m.t * 3.4 + m.phase) * 0.42;
    const legNames = [
      'LeftFrontLeg',
      'RightFrontLeg',
      'LeftHindLeg',
      'RightHindLeg',
    ];
    legNames.forEach((name, index) => {
      const bone = group.getObjectByName(name);
      if (bone) {
        bone.rotation.x = stride * (index % 2 === 0 ? 1 : -1);
      }
    });
    const tail = group.getObjectByName('Tail');
    if (tail) {
      tail.rotation.y = Math.sin(m.t * 2.1 + m.phase) * 0.32;
    }
    const head = group.getObjectByName('Head');
    if (head) {
      head.rotation.z = Math.sin(m.t * 1.1 + m.phase) * 0.07;
    }
    const earL = group.getObjectByName('LeftEar');
    if (earL) {
      earL.rotation.z = Math.sin(m.t * 3.7 + m.phase) * 0.16;
    }
  });

  if (!instance) return null;

  return (
    <group ref={groupRef} userData={{ animalId: home.id }} name={home.id}>
      <primitive object={instance} />
    </group>
  );
}
/**
 * 目标指引光标：悬在目标点上方，depthTest 关掉所以隔着地形也能看见。
 */
function ObjectiveBeacon({ x, z }: { x: number; z: number }) {
  const groupRef = useRef<THREE.Group>(null);
  const groundY = getTerrainHeight(x, z);

  useFrame((state) => {
    const g = groupRef.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    g.position.y = groundY + 3.4 + Math.sin(t * 2) * 0.3;
    g.rotation.y = t * 1.4;
  });

  return (
    <group ref={groupRef} position={[x, groundY + 3.4, z]} renderOrder={999}>
      <mesh rotation={[Math.PI, 0, 0]} renderOrder={999}>
        <coneGeometry args={[0.75, 1.8, 4]} />
        <meshBasicMaterial color="#ffd166" depthTest={false} transparent opacity={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -3.3, 0]} renderOrder={998}>
        <ringGeometry args={[1.3, 1.8, 36]} />
        <meshBasicMaterial
          color="#ffd166"
          depthTest={false}
          transparent
          opacity={0.75}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

function Player({
    model,
    onMove,
    blockers,
}: {
    model?: THREE.Group;
    onMove: (p: PlayerState) => void;
    blockers: ForestVariant['blockers'];
}) {
  const { camera } = useThree();
  const keys = useRef<Record<string, boolean>>({});
  const state = useRef<PlayerState>({ x: SPAWN.x, z: SPAWN.z, facing: 0 });
  const modelRef = useRef<THREE.Group>(null);
  const walkPhase = useRef(0);
  const moving = useRef(false);
  // 初始值必须是出生点：用 NaN 的话第一次比较恒为 false，位置就永远上报不了。
  const lastReported = useRef({ x: SPAWN.x, z: SPAWN.z });
  const cameraTarget = useRef(new THREE.Vector3(SPAWN.x, CAMERA_OFFSET.y, SPAWN.z + CAMERA_OFFSET.z));
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  // 玩家模型全场景只有一个实例，直接用原对象 —— 克隆会丢掉骨骼绑定。
  const instance = useMemo(() => {
    if (!model) return null;
    poseCharacter(model);
    return model;
  }, [model]);

  useEffect(() => {
    (window as unknown as { __adventurePlayer?: PlayerState }).__adventurePlayer = state.current;

    const down = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        // 在答题框里打字时不要移动角色（也不要把字母吃掉）
        if (isTypingTarget(e.target)) return;
        keys.current[key] = true;
        if (e.preventDefault) e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => {
      keys.current[e.key.toLowerCase()] = false;
    };
    const blur = () => {
      keys.current = {};
    };

    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  useFrame((_, delta) => {
    const k = keys.current;
    let dx = 0;
    let dz = 0;
    if (k['w'] || k['arrowup']) dz -= 1;
    if (k['s'] || k['arrowdown']) dz += 1;
    if (k['a'] || k['arrowleft']) dx -= 1;
    if (k['d'] || k['arrowright']) dx += 1;

    const current = state.current;
    if (dx !== 0 || dz !== 0) {
      const length = Math.hypot(dx, dz);
      dx /= length;
      dz /= length;
      current.x += dx * PLAYER_SPEED * delta;
      current.z += dz * PLAYER_SPEED * delta;

      // 限制在场景范围内
      const distance = Math.hypot(current.x, current.z);
      if (distance > WORLD_RADIUS) {
        current.x = (current.x / distance) * WORLD_RADIUS;
        current.z = (current.z / distance) * WORLD_RADIUS;
      }

      const targetFacing = Math.atan2(dx, dz);
      let diff = targetFacing - current.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      current.facing += diff * Math.min(1, delta * 10);

      moving.current = true;
      walkPhase.current += delta * 9;
    } else {
      moving.current = false;
    }

    // 位置真的变了才上报（碰撞推挤也会改位置），否则 HUD 会拿到旧坐标。
    if (
      Math.abs(current.x - lastReported.current.x) > 0.02 ||
      Math.abs(current.z - lastReported.current.z) > 0.02
    ) {
      lastReported.current = { x: current.x, z: current.z };
      onMoveRef.current({ x: current.x, z: current.z, facing: current.facing });
    }

    // 建筑与护林员碰撞 —— 无论是否在移动都要解算，避免人物卡在帐篷里或穿模。
    for (const blocker of blockers) {
      const bx = current.x - blocker.x;
      const bz = current.z - blocker.z;
      const bDistance = Math.hypot(bx, bz);
      if (bDistance < blocker.radius && bDistance > 0.0001) {
        current.x = blocker.x + (bx / bDistance) * blocker.radius;
        current.z = blocker.z + (bz / bDistance) * blocker.radius;
      }
    }

    if (modelRef.current) {
      // 贴着地形走，不会浮空也不会陷进地里
      modelRef.current.position.set(current.x, getTerrainHeight(current.x, current.z), current.z);
      modelRef.current.rotation.y = current.facing;

      // 走路时摆臂摆腿
      const swing = moving.current ? Math.sin(walkPhase.current) * 0.5 : 0;
      const leftArm = modelRef.current.getObjectByName('LeftArm');
      const rightArm = modelRef.current.getObjectByName('RightArm');
      const leftLeg = modelRef.current.getObjectByName('LeftUpLeg');
      const rightLeg = modelRef.current.getObjectByName('RightUpLeg');
      if (leftArm) leftArm.rotation.z = -1.25 + swing;
      if (rightArm) rightArm.rotation.z = 1.25 - swing;
      if (leftLeg) leftLeg.rotation.x = swing * 0.7;
      if (rightLeg) rightLeg.rotation.x = -swing * 0.7;
    }

    // 第三人称固定角度跟随
    const groundY = getTerrainHeight(current.x, current.z);
    cameraTarget.current.set(current.x + CAMERA_OFFSET.x, groundY + CAMERA_OFFSET.y, current.z + CAMERA_OFFSET.z);
    camera.position.lerp(cameraTarget.current, Math.min(1, delta * 4));
    camera.lookAt(current.x, groundY + 1.2, current.z);
  });

  if (!instance) return null;

  return (
    <group ref={modelRef}>
      <primitive object={instance} />
    </group>
  );
}

/**
 * 靠近护林员时通知外层。
 * 注意：useFrame 只能在 <Canvas> 内部使用，所以这个组件必须放在场景里。
 */
function RangerProximityWatcher({
    onNear,
    ranger,
}: {
    onNear: (near: boolean) => void;
    ranger: ForestVariant['ranger'];
}) {
  const last = useRef(false);
  const onNearRef = useRef(onNear);
  onNearRef.current = onNear;

  useFrame(() => {
    const player = (window as unknown as { __adventurePlayer?: PlayerState }).__adventurePlayer;
    if (!player) return;
    const dx = player.x - ranger.x;
    const dz = player.z - ranger.z;
    const near = dx * dx + dz * dz < TALK_DISTANCE * TALK_DISTANCE;
    if (near !== last.current) {
      last.current = near;
      onNearRef.current(near);
    }
  });

  return null;
}

/** 场景根：地形、光照、道具、碎片、NPC、玩家。 */
function AdventureScene({
    models,
    variant,
    collected,
    onCollect,
    onPlayerMove,
    onNearRanger,
    objectiveTarget,
}: {
    models: Map<string, THREE.Group>;
    variant: ForestVariant;
    collected: string[];
    onCollect: (id: string) => void;
    onPlayerMove: (p: PlayerState) => void;
    onNearRanger: (near: boolean) => void;
    objectiveTarget: { x: number; z: number } | null;
}) {
  return (
    <>
      <color attach="background" args={['#a9cfe4']} />
      <fog attach="fog" args={['#bcd8e8', 52, 118]} />

      <hemisphereLight args={['#dff1ff', '#4a6b3a', 1.05]} />
      <directionalLight
        position={[22, 32, 16]}
        intensity={2.3}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-50}
        shadow-camera-right={50}
        shadow-camera-top={50}
        shadow-camera-bottom={-50}
        shadow-camera-far={130}
      />
      <directionalLight position={[-18, 14, -20]} intensity={0.5} color="#b8d8ff" />

      {/* 海面（地形是座岛，边缘要看到海） */}
      <mesh rotation-x={-Math.PI / 2} position-y={-8.3}>
        <circleGeometry args={[150, 48]} />
        <meshStandardMaterial color="#3f8fa8" roughness={0.35} metalness={0.1} />
      </mesh>

      <Terrain models={models} />
      <OwnProps />
      <AdventureProps models={models} placements={variant.props} />
      {variant.animals.map((animal) => (
        <Animal key={animal.id} model={models.get(animal.id)} home={animal} />
      ))}
      <CodeFragments collected={collected} onCollect={onCollect} spots={variant.fragments} />
      <Ranger models={models} ranger={variant.ranger} />
      <Player
        model={models.get(PLAYER_MODEL_ID)}
        onMove={onPlayerMove}
        blockers={variant.blockers}
      />
      <RangerProximityWatcher onNear={onNearRanger} ranger={variant.ranger} />
      {objectiveTarget ? <ObjectiveBeacon x={objectiveTarget.x} z={objectiveTarget.z} /> : null}
    </>
  );
}

export interface Adventure3DProps {
  onExit: () => void;
  /** 退出按钮的文案（从开放世界进来 / 从探索页进来，说的不是一回事） */
  exitLabel?: string;
}

export default function Adventure3D({ onExit, exitLabel }: Adventure3DProps) {
  const [models, setModels] = useState<Map<string, THREE.Group> | null>(null);
  const [loadProgress, setLoadProgress] = useState({ done: 0, total: 1 });
  const [progress, setProgress] = useState<ExploreProgress>(EMPTY_EXPLORE_PROGRESS);
  const [playerPos, setPlayerPos] = useState<PlayerState>({ x: SPAWN.x, z: SPAWN.z, facing: 0 });
  const [storyQuest, setStoryQuest] = useState<ExploreQuest | null>(null);
  const [storyLine, setStoryLine] = useState(0);
  const [reward, setReward] = useState<{ title: string; lines: string[] } | null>(null);
  // 答题弹窗：章节 + 这一轮挑中的那道题
  const [challengeQuest, setChallengeQuest] = useState<{
    quest: ExploreQuest;
    question: Question;
  } | null>(null);
  const [nearRanger, setNearRanger] = useState(false);
  const [finished, setFinished] = useState(false);
  // 当前这片林子的种子 —— 同 seed 一定得到同一片林子，换 seed 就换一片
  const [seed, setSeed] = useState<string | null>(null);
  // 结算中的章：防同一帧被两条路径各触发一次
  const completingRef = useRef(false);

  const { token } = useAuthStore();
  const exploreProgress = useGameStore((state) => state.exploreProgress);
  const setExploreProgress = useGameStore((state) => state.setExploreProgress);
  const addXp = useGameStore((state) => state.addXp);
  const addDiamonds = useGameStore((state) => state.addCoins);
  const unlockSkill = useGameStore((state) => state.unlockSkill);

  // 种子：云端存着（换设备也认得同一片林子），没有就生成一片新的。
  // 云端进度是异步回来的，所以要等它 —— 不然会把云端的种子覆盖成本地生成的。
  const cloudSeed = exploreProgress?.seed;
  const lastSyncTime = useGameStore((state) => state.lastSyncTime);

  useEffect(() => {
    if (seed) return;
    if (cloudSeed) {
      setSeed(cloudSeed);
      return;
    }
    if (lastSyncTime) {
      // 云端加载完了但没有种子 —— 第一次玩，生成一片新林子并存回去
      const next = `forest-${Date.now().toString(36)}`;
      setSeed(next);
      setExploreProgress({
        ...(exploreProgress ?? EMPTY_EXPLORE_PROGRESS),
        seed: next,
      });
      return;
    }
    // 云端还没回来（或者后端挂了）：最多等 5 秒，别把玩家卡在加载页
    const timer = setTimeout(() => {
      setSeed((prev) => prev ?? `forest-${Date.now().toString(36)}`);
    }, 5000);
    return () => clearTimeout(timer);
  }, [seed, cloudSeed, lastSyncTime]);

  // 云端进度回来得晚：如果玩家还没捡到东西，就以云端的种子为准
  useEffect(() => {
    if (!cloudSeed || !seed || seed === cloudSeed) return;
    if ((exploreProgress?.notebooks?.length ?? 0) > 0) return;
    setSeed(cloudSeed);
  }, [cloudSeed, seed, exploreProgress?.notebooks?.length]);

  /** 这一轮的林子：地形、碎片、动物、目标点全由种子决定 */
  const variant = useMemo(() => (seed ? buildForestVariant(seed) : null), [seed]);

  // 调试钩子：本轮三个目标点在哪（营火固定，瞭望塔和石井每轮变）
  useEffect(() => {
    if (!variant) return;
    (window as unknown as { __adventureTargets?: ForestVariant['targets'] }).__adventureTargets =
      variant.targets;
  }, [variant]);

  const requiredIds = useMemo(
    () =>
      Array.from(
        new Set([
          ...(variant?.props ?? []).map((p) => p.id),
          ...(variant?.animals ?? []).map((a) => a.id),
          PLAYER_MODEL_ID,
          RANGER_MODEL_ID,
          TERRAIN_MODEL_ID,
        ])
      ),
    [variant]
  );

  useEffect(() => {
    setProgress(exploreProgress ?? EMPTY_EXPLORE_PROGRESS);
  }, [exploreProgress]);

  useEffect(() => {
    let cancelled = false;
    loadAdventureScene(requiredIds, (done, total) => {
      if (!cancelled) setLoadProgress({ done, total });
    }).then((loaded) => {
      if (!cancelled) setModels(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [requiredIds]);

  const currentQuest = useMemo(() => getQuest(progress.current), [progress.current]);

  // 进入场景先播当前任务的剧情
  useEffect(() => {
    if (!currentQuest) return;
    setStoryQuest(currentQuest);
    setStoryLine(0);
  }, [currentQuest?.id]);

  /** 发奖：金币（后端账户）、钻石（训练册）、经验、技能 */
  const grantRewards = useCallback(
    async (quest: ExploreQuest) => {
      const { coins, diamonds, xp, skill } = quest.rewards;
      if (coins > 0) {
        try {
          if (token) {
            await addCoinsToServer(coins, 'explore_chapter', `3D探索 · ${quest.title}`, token);
          }
        } catch (error) {
          console.error('[Adventure3D] 金币发放失败', error);
        }
      }
      if (diamonds > 0) addDiamonds(diamonds);
      if (xp > 0) addXp(xp);
      if (skill) unlockSkill(skill);

      const lines = [
        `金币 +${coins}`,
        `钻石 +${diamonds}`,
        `经验 +${xp}`,
      ];
      if (skill) lines.push(`解锁技能「${EXPLORE_SKILL_NAMES[skill] ?? skill}」`);
      return lines;
    },
    [token, addDiamonds, addXp, unlockSkill]
  );

  /** 完成一个任务，弹奖励，再推进到下一个 */
  const completeQuest = useCallback(
    async (quest: ExploreQuest, source?: ExploreProgress) => {
      const base = source ?? progress;
      // 防重复结算：同一章可能被 collect / reach 两条路径各触发一次。
      // 注意不能用「done 里已经有这一章」来判 —— 章节就是要能重玩的。
      // 判据是「本轮（roundDone）有没有通关」，换林子才会清零。
      if (completingRef.current) return;
      if ((base.roundDone ?? []).includes(quest.id)) return;

      completingRef.current = true;
      try {
        const lines = await grantRewards(quest);
        const nextIndex = EXPLORE_QUESTS.findIndex((q) => q.id === quest.id);
        const nextQuest = EXPLORE_QUESTS[nextIndex + 1];
        const done = Array.from(new Set([...base.done, quest.id]));
        const roundDone = Array.from(new Set([...(base.roundDone ?? []), quest.id]));
        const clears = {
          ...(base.clears ?? {}),
          [quest.id]: (base.clears?.[quest.id] ?? 0) + 1,
        };

        setReward({ title: quest.title, lines });
        setExploreProgress({
          current: nextQuest ? nextQuest.id : quest.id,
          done,
          notebooks: base.notebooks,
          roundDone,
          clears,
          seed: base.seed,
        });
        if (!nextQuest) {
          setFinished(true);
        }
      } finally {
        completingRef.current = false;
      }
    },
    [grantRewards, progress, setExploreProgress]
  );

  /** 捡到一本练习本 */
  const handleCollectNotebook = useCallback(
    (id: string) => {
      // 用 store 里的最新状态，避免同一帧内捡到两本时互相覆盖。
      const current = useGameStore.getState().exploreProgress ?? EMPTY_EXPLORE_PROGRESS;
      if (current.notebooks.includes(id)) return;
      const notebooks = [...current.notebooks, id];
      const next = { ...current, notebooks };
      setExploreProgress(next);
      addDiamonds(NOTEBOOK_REWARD.diamonds);
      addXp(NOTEBOOK_REWARD.xp);
      if (token) {
        addCoinsToServer(NOTEBOOK_REWARD.coins, 'explore_notebook', '3D探索 · 找回练习本', token).catch(
          (error) => console.error('[Adventure3D] 金币发放失败', error)
        );
      }

      // 目标达成就立刻推进到下一章（第一章「找回 3 本练习本」靠这条路径完成）
      const quest = getQuest(next.current);
      if (
        quest &&
        quest.objective.kind === 'collect' &&
        notebooks.length >= getObjectiveCount(quest, next)
      ) {
        void completeQuest(quest, next);
      }
    },
    [setExploreProgress, addDiamonds, addXp, token, completeQuest]
  );

  /** 与护林员交谈 */
  const handleTalk = useCallback(() => {
    if (!currentQuest) return;

    // 目标已经达成就先结算（比如第一章捡满 3 本但还没触发自动推进）
    if (variant && isObjectiveMet(currentQuest, progress, playerPos, variant.targets)) {
      void completeQuest(currentQuest);
      return;
    }

    if (currentQuest.objective.kind === 'answer') {
      const question = pickChallenge(currentQuest, seed ?? undefined);
      if (question) {
        setChallengeQuest({ quest: currentQuest, question });
      }
      return;
    }
    setStoryQuest(currentQuest);
    setStoryLine(0);
  }, [currentQuest, progress, playerPos, variant, completeQuest]);

  // E / F 键交互
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((key === 'e' || key === 'f') && nearRanger) {
        // 答题框里正在打字时，e/f 就是普通字符，不能拿去触发对话
        if (isTypingTarget(e.target)) return;
        // 必须阻止默认行为：弹窗会自动聚焦答题框，不拦的话这个 e 会被打进答案里
        e.preventDefault();
        handleTalk();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nearRanger, handleTalk]);


  // 目标达成就结算：走到某个地方（营火 / 瞭望塔 / 石井）、或者捡够练习本
  useEffect(() => {
    if (!currentQuest || !variant) return;
    // 答题章要跟护林员对话触发，不走这条
    if (currentQuest.objective.kind === 'answer') return;
    if (!isObjectiveMet(currentQuest, progress, playerPos, variant.targets)) return;
    void completeQuest(currentQuest);
  }, [currentQuest, progress, playerPos, variant, completeQuest]);

  const loaded = models !== null && variant !== null;
  const notebookCount = progress.notebooks.length;
  // 「走到某处」类目标：算出方向与距离，HUD 提示 + 场景里发光标
  const allQuestsDone = progress.done.length >= EXPLORE_QUESTS.length;
  const objectiveTarget = useMemo(() => {
    if (!currentQuest || !variant) return null;
    // 全做完了就别再指路了：否则光标一直戳在营火上，像个没做完的任务。
    if (allQuestsDone) return null;
    const target = getObjectiveTarget(currentQuest, variant.targets);
    return target ? { x: target.x, z: target.z, label: target.label } : null;
  }, [currentQuest, variant, allQuestsDone]);

  const objectiveHint = useMemo(() => {
    if (!objectiveTarget) return null;
    const dx = objectiveTarget.x - playerPos.x;
    const dz = objectiveTarget.z - playerPos.z;
    const distance = Math.hypot(dx, dz);
    // 摄像机固定在 +Z 侧俯视：+x 是右，+z 是屏幕下方
    const arrow = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? '→' : '←') : dz > 0 ? '↓' : '↑';
    return { arrow, distance: Math.round(distance) };
  }, [objectiveTarget, playerPos]);

  const questObjectiveText = useMemo(() => {
    if (allQuestsDone) return '探险完成';
    if (!currentQuest) return '探险完成';
    if (currentQuest.objective.kind === 'collect') {
      const need = getObjectiveCount(currentQuest, progress);
      return `找回练习本 ${Math.min(notebookCount, need)}/${need}`;
    }
    if (currentQuest.objective.kind === 'answer') {
      return '回答护林员的问题';
    }
    const target = variant ? variant.targets[currentQuest.objective.target] : null;
    if (currentQuest.objective.kind === 'collect_and_reach') {
      const need = getObjectiveCount(currentQuest, progress);
      return `捡齐 ${need} 本，再前往${target?.label ?? '目标'}`;
    }
    return `前往${target?.label ?? '目标'}`;
  }, [allQuestsDone, currentQuest, notebookCount, progress, variant]);

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-[#0a0e27]">
      {/* 顶部 HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between p-4">
        <div className="pointer-events-auto max-w-sm rounded-2xl border border-white/15 bg-slate-900/70 px-4 py-3 backdrop-blur">
          <div className="flex items-center gap-2 text-white">
            <span className="text-xl">🧭</span>
            <span className="font-semibold">3D探险</span>
            {currentQuest ? (
              <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-xs text-cyan-300">
                {currentQuest.title}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-[11px] text-slate-300">目标：{questObjectiveText}</p>
          {objectiveHint ? (
            <p className="mt-0.5 text-[11px] font-medium text-amber-200">
              <span className="mr-1">{objectiveHint.arrow}</span>
              {objectiveTarget?.label ?? '目标'}在那边 · 还有 {objectiveHint.distance} 米
            </p>
          ) : null}
          <p className="mt-0.5 text-[11px] text-slate-500">
            练习本 {notebookCount}/{TOTAL_FRAGMENTS} · 方向键 / WASD 移动
            {nearRanger ? ' · 按 E 与护林员交谈' : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={onExit}
          className="pointer-events-auto rounded-xl border border-white/15 bg-slate-900/70 px-4 py-2 text-sm text-slate-200 backdrop-blur transition hover:bg-slate-800/80"
        >
          ← {exitLabel ?? '返回开放世界'}
        </button>
      </div>

      {/* 画面 */}
      <div className="relative flex-1">
        {loaded ? (
          <Canvas
            shadows
            dpr={[1, 1.75]}
            camera={{ position: [SPAWN.x, CAMERA_OFFSET.y, SPAWN.z + CAMERA_OFFSET.z], fov: 45 }}
            gl={{ antialias: true, preserveDrawingBuffer: true }}
          >
            <AdventureScene
              models={models}
              variant={variant!}
              collected={progress.notebooks}
              onCollect={handleCollectNotebook}
              onPlayerMove={setPlayerPos}
              onNearRanger={setNearRanger}
              objectiveTarget={objectiveTarget}
            />
          </Canvas>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-4 text-slate-300">
            <div className="text-4xl">🧭</div>
            <p className="font-pixel text-lg text-white">正在装载森林…</p>
            <div className="h-2 w-56 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-cyan-400 transition-all"
                style={{
                  width: `${Math.round((loadProgress.done / Math.max(1, loadProgress.total)) * 100)}%`,
                }}
              />
            </div>
            <p className="text-xs text-slate-500">
              正在加载模型 {loadProgress.done} / {loadProgress.total}（首次进入需要下载资源）
            </p>
          </div>
        )}
      </div>

      {/* 剧情对话 */}
      {storyQuest ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-16 z-20 flex justify-center px-4">
          <div className="pointer-events-auto w-full max-w-2xl rounded-2xl border border-cyan-400/30 bg-slate-900/95 p-4 shadow-2xl backdrop-blur">
            <div className="flex items-start gap-3">
              <span className="text-3xl">🧑‍🌾</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-cyan-300">护林员 阿岚</p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-100">
                  {storyQuest.story[Math.min(storyLine, storyQuest.story.length - 1)]}
                </p>
                <p className="mt-2 text-[11px] text-slate-400">
                  目标提示：{storyQuest.objective.hint}
                </p>
              </div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStoryQuest(null)}
                className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-300 transition hover:bg-white/10"
              >
                关闭
              </button>
              {storyLine < storyQuest.story.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setStoryLine((v) => v + 1)}
                  className="rounded-lg bg-cyan-500 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-cyan-400"
                >
                  继续
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* 奖励结算 */}
      {reward ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/70 px-4">
          <div className="w-full max-w-sm rounded-2xl border border-amber-400/40 bg-slate-900/95 p-5 text-center shadow-2xl">
            <div className="text-3xl">🎉</div>
            <h3 className="mt-2 text-base font-semibold text-amber-200">{reward.title}</h3>
            <p className="text-xs text-slate-400">任务完成</p>
            <ul className="mt-3 space-y-1 text-sm text-slate-100">
              {reward.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setReward(null)}
              className="mt-4 w-full rounded-lg bg-amber-500 py-2 text-sm font-medium text-white transition hover:bg-amber-400"
            >
              继续探索
            </button>
          </div>
        </div>
      ) : null}

      {/* 挑战答题 */}
      {challengeQuest ? (
        <QuestionModal
          isOpen
          question={challengeQuest.question}
          onClose={() => setChallengeQuest(null)}
          onCorrect={() => {
            setChallengeQuest(null);
            void completeQuest(challengeQuest.quest);
          }}
          onWrong={() => {
            /* 答错留在原地，可以重试 */
          }}
        />
      ) : null}

      {/* 全部完成 */}
      {finished ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-24 z-10 flex justify-center">
          <div className="rounded-2xl border border-amber-400/50 bg-amber-500/15 px-6 py-3 text-center backdrop-blur">
            <p className="text-lg font-semibold text-amber-200">🏆 探险完成！</p>
            <p className="mt-1 text-xs text-amber-100/80">三章任务全部达成，继续在森林里捡练习本赚额外奖励吧</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
/**
 * 自制模型（Blender 生成，见 scripts/blender/build-own-models.py）。
 * 和 polyfork 那套混排 —— 那些模型不能再分发，自制的可以。
 */
function OwnProps() {
    const { scene } = useThree();

    useEffect(() => {
        // 调试钩子：自动化验收要能查场景里的物体
        (window as unknown as { __adventureScene?: THREE.Scene }).__adventureScene = scene;
        return () => {
            delete (window as unknown as { __adventureScene?: THREE.Scene }).__adventureScene;
        };
    }, [scene]);

    const [groups, setGroups] = useState<Map<number, THREE.Group>>(new Map());

    useEffect(() => {
        let cancelled = false;
        Promise.all(
            OWN_PROPS.map(async (prop, index) => {
                const group = await loadOwnModelInstance(prop.key);
                // 摆位靠外层的 <group>（见下面的渲染），不用改模型自己的变换。
                return { index, group };
            })
        )
            .then((loaded) => {
                if (cancelled) return;
                setGroups(new Map(loaded.map((item) => [item.index, item.group])));
            })
            .catch((error) => console.error('[Adventure3D] 自制模型加载失败', error));
        return () => {
            cancelled = true;
        };
    }, []);

    return (
        <>
            {OWN_PROPS.map((prop, index) => {
                const group = groups.get(index);
                if (!group) return null;
                return (
                    <group
                        key={index}
                        position={[prop.x, getTerrainHeight(prop.x, prop.z), prop.z]}
                        rotation={[0, prop.rotY, 0]}
                        scale={prop.scale}
                    >
                        <primitive object={group} />
                    </group>
                );
            })}
        </>
    );
}

