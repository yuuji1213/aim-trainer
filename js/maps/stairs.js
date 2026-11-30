// 계단식 모드 방: 연습 방 + 거리·높이가 다른 단 2개 (사용자 스케치 기반)
// 표적은 바닥(10m 앞) · 1단(1.2m 높이) · 2단(2.4m 높이) 중 한 곳에 섬
import * as THREE from 'three';
import { buildPracticeMap } from './practice.js';

export const STAIR_TIERS = [
  { z: -8, y: 0 },      // 바닥
  { z: -13, y: 1.2 },   // 1단
  { z: -17.5, y: 2.4 }, // 2단
];

export function buildStairsMap(scene) {
  const base = buildPracticeMap(scene);
  const mat = new THREE.MeshStandardMaterial({ color: 0x4a5060, roughness: 0.9 });
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0x00c98a });

  // [z 시작, z 끝, 높이] — 폭은 좌우 표적 범위(±5m)보다 넉넉하게
  const slabs = [
    [-11, -15, 1.2],
    [-15, -19.9, 2.4],
  ];
  for (const [z1, z2, h] of slabs) {
    const minZ = Math.min(z1, z2);
    const maxZ = Math.max(z1, z2);
    const m = new THREE.Mesh(new THREE.BoxGeometry(13, h, maxZ - minZ), mat);
    m.position.set(0, h / 2, (minZ + maxZ) / 2);
    base.group.add(m);
    base.surfaces.push(m);
    base.colliders.push({ minX: -6.5, maxX: 6.5, minZ, maxZ });

    // 단 앞 모서리에 얇은 선 (높이 구분용)
    const edge = new THREE.Mesh(new THREE.BoxGeometry(13, 0.04, 0.04), edgeMat);
    edge.position.set(0, h, maxZ);
    base.group.add(edge);
  }

  base.group.visible = false;
  base.group.updateMatrixWorld(true);
  return base;
}
