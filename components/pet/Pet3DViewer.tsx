'use client';

/**
 * 宠物的 3D 展示视图。
 *
 * 模型是 polyfork.dev 的免费低多边形库（见 lib/pet3d/petModelMap.ts）。
 * 渲染用 React Three Fiber：createAsset() 返回的 THREE.Group 直接用
 * <primitive> 挂进场景，不需要 GLTFLoader，也就不需要 Suspense 之外的
 * 任何加载状态。
 *
 * 模型真实尺寸差很多（猫约 0.4m，龙摆件约 0.09m），所以加载后按包围盒
 * 归一化到统一大小，并让脚底贴 y=0。
 */

import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';

import { getPet3DAsset } from '@/lib/pet3d/petModelMap';
import { loadPetAssetModule } from '@/lib/pet3d/loadPetAsset';

const TARGET_SIZE = 1.3;

/**
 * 把模型缩放到统一尺寸：脚底贴 y=0，水平居中。
 */
function normalizeGroup(group: THREE.Group, targetSize = TARGET_SIZE) {
  const box = new THREE.Box3().setFromObject(group);
  if (box.isEmpty()) {
    return;
  }

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDimension = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(maxDimension) || maxDimension <= 0) {
    return;
  }

  const scale = targetSize / maxDimension;
  group.scale.setScalar(scale);
  group.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
}

function disposeGroup(group: THREE.Group) {
  group.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(material)) {
      material.forEach((entry) => entry.dispose());
    } else if (material) {
      material.dispose();
    }
  });
}

interface PetModelProps {
  petType: string;
  spin: boolean;
}

function PetModel({ petType, spin }: PetModelProps) {
  const asset = getPet3DAsset(petType);
  const [group, setGroup] = useState<THREE.Group | null>(null);
  const [failed, setFailed] = useState(false);
  const pivotRef = useRef<THREE.Group>(null);

  const optionsKey = useMemo(
    () => (asset ? JSON.stringify(asset.options) : ''),
    [asset]
  );

  useEffect(() => {
    if (!asset) {
      setFailed(true);
      return;
    }

    let cancelled = false;
    let created: THREE.Group | null = null;

    loadPetAssetModule(asset.base)
      .then((module) => {
        if (cancelled) return;
        created = module.createAsset(asset.options);
        normalizeGroup(created);
        setGroup(created);
      })
      .catch((error) => {
        console.error('[Pet3DViewer] 模型加载失败:', error);
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      setGroup(null);
      if (created) {
        disposeGroup(created);
      }
    };
    // optionsKey 覆盖了 options 的深比较，避免每次渲染都重建模型。
  }, [asset?.base, optionsKey]);

  useFrame((state, delta) => {
    if (pivotRef.current && spin) {
      pivotRef.current.rotation.y += delta * 0.4;
    }
    if (group) {
      const tick = group.userData?.tick;
      if (typeof tick === 'function') {
        tick(state.clock.elapsedTime);
      }
    }
  });

  if (failed || !group) {
    return null;
  }

  return (
    <group ref={pivotRef}>
      <primitive object={group} />
    </group>
  );
}

export interface Pet3DViewerProps {
  petType: string;
  /** 画布高度（像素） */
  height?: number;
  /** 是否自动旋转 */
  spin?: boolean;
  className?: string;
}

export default function Pet3DViewer({
  petType,
  height = 380,
  spin = true,
  className,
}: Pet3DViewerProps) {
  const hasAsset = getPet3DAsset(petType) !== null;

  if (!hasAsset) {
    return (
      <div
        className={`flex items-center justify-center rounded-2xl border border-white/10 bg-slate-900/60 text-sm text-slate-400 ${className ?? ''}`}
        style={{ height }}
      >
        这只宠物暂时没有 3D 模型
      </div>
    );
  }

  return (
    <div
      className={`overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-[#0a0e27] to-[#141a38] ${className ?? ''}`}
      style={{ height }}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 0.85, 2.3], fov: 38 }}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
      >
        <color attach="background" args={['#0d1330']} />
        <ambientLight intensity={1.15} />
        <hemisphereLight args={['#cfe3ff', '#3b2a1e', 1.0]} />
        <directionalLight
          position={[3, 5, 4]}
          intensity={2.1}
          castShadow
          shadow-mapSize={[1024, 1024]}
        />
        <directionalLight position={[-4, 2.5, -3]} intensity={0.65} color="#7dd3fc" />
        <pointLight position={[0, 1.4, 2]} intensity={0.5} color="#ffd9a8" />

        <PetModel petType={petType} spin={spin} />

        <mesh rotation-x={-Math.PI / 2} position-y={-0.001} receiveShadow>
          <circleGeometry args={[2.4, 48]} />
          <meshStandardMaterial color="#131a36" roughness={0.92} metalness={0.05} />
        </mesh>
        <ContactShadows
          position={[0, 0.002, 0]}
          opacity={0.45}
          scale={5}
          blur={2.6}
          far={2.2}
          resolution={512}
        />

        <OrbitControls
          enablePan={false}
          enableDamping
          dampingFactor={0.08}
          minDistance={1.1}
          maxDistance={4.2}
          minPolarAngle={0.25}
          maxPolarAngle={Math.PI / 2.05}
          target={[0, 0.45, 0]}
        />
      </Canvas>
    </div>
  );
}
