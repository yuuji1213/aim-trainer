// 실전 모드 맵 (오리지널 디자인): 긴 메인 통로 → 엄폐물 있는 사이트
// 좌표: x = 오른쪽(m), d = 시작점에서 앞쪽으로의 거리(m). 월드 z = -d
// 배치도: 실전모드_맵_배치도.png
import * as THREE from 'three';

export const RAID_LAYOUT = {
  wallHeight: 4.5,
  wallThickness: 0.4,
  // 바닥 구역 [x1, d1, x2, d2]
  floors: [
    [-2, 0, 2, 34],      // 메인 통로 (폭 4m, 길이 34m)
    [-14, 34, 14, 54],   // 사이트 (28 × 20m)
    [-17, 41, -14, 46],  // 왼쪽 옆 공간
  ],
  // 벽 선분 [x1, d1, x2, d2]
  walls: [
    [-2, 0, 2, 0], [-2, 0, -2, 34], [2, 0, 2, 34],
    [-14, 34, -2, 34], [2, 34, 14, 34],
    [14, 34, 14, 54], [-14, 54, 14, 54],
    [-14, 34, -14, 41], [-14, 46, -14, 54],
    [-14, 41, -17, 41], [-17, 41, -17, 46], [-17, 46, -14, 46],
  ],
  // 상자·엄폐물 [x1, d1, x2, d2, 높이]
  boxes: [
    [-6, 37, -3.5, 39.5, 1.2], // 입구 앞 상자
    [0.8, 43, 3.3, 45, 2.2],   // 가운데 큰 상자
    [7, 38, 10, 40.5, 1.2],    // 오른쪽 상자
    [-9, 48, -6.5, 50, 1.2],   // 왼쪽 안쪽 상자
  ],
  // 높은 단 [x1, d1, x2, d2, 높이]
  platforms: [[9, 49, 14, 54, 2.5]],
  // 표적 [x, d, 발 높이, 설명]
  targets: [
    [-3.3, 35.2, 0, '입구 왼쪽 사각'],
    [3.3, 35.4, 0, '입구 오른쪽 사각'],
    [-4.75, 40.4, 0, '입구 앞 상자 뒤'],
    [2.0, 46.0, 0, '큰 상자 뒤'],
    [10.9, 39.3, 0, '오른쪽 상자 옆'],
    [11.5, 51.5, 2.5, '높은 단 위'],
    [-15.7, 43.5, 0, '왼쪽 옆 공간'],
    [-0.6, 53.0, 0, '통로 끝 정면 (롱 각)'],
  ],
  spawn: { x: 0, d: 2, yaw: 0 },
};

const box3 = (x1, d1, x2, d2) => ({
  minX: Math.min(x1, x2), maxX: Math.max(x1, x2),
  minZ: -Math.max(d1, d2), maxZ: -Math.min(d1, d2),
});

export function buildRaidMap(scene) {
  const L = RAID_LAYOUT;
  const group = new THREE.Group();
  const surfaces = [];
  const colliders = [];

  const floorMat = new THREE.MeshStandardMaterial({ color: 0x8a8272, roughness: 0.95 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xc9bea6, roughness: 0.9 });
  const boxMat = new THREE.MeshStandardMaterial({ color: 0x7b6243, roughness: 0.8 });
  const platMat = new THREE.MeshStandardMaterial({ color: 0x8e8a7e, roughness: 0.9 });

  for (const [x1, d1, x2, d2] of L.floors) {
    const b = box3(x1, d1, x2, d2);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(b.maxX - b.minX, b.maxZ - b.minZ), floorMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
    group.add(m);
    surfaces.push(m);
  }

  // 벽: 선분을 두께 있는 상자로
  const t = L.wallThickness / 2;
  for (const [x1, d1, x2, d2] of L.walls) {
    const b = box3(x1, d1, x2, d2);
    b.minX -= t; b.maxX += t; b.minZ -= t; b.maxZ += t;
    addSolid(b, L.wallHeight, wallMat);
  }
  for (const [x1, d1, x2, d2, h] of L.boxes) addSolid(box3(x1, d1, x2, d2), h, boxMat);
  for (const [x1, d1, x2, d2, h] of L.platforms) addSolid(box3(x1, d1, x2, d2), h, platMat);

  function addSolid(b, h, mat) {
    const w = b.maxX - b.minX;
    const d = b.maxZ - b.minZ;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set((b.minX + b.maxX) / 2, h / 2, (b.minZ + b.maxZ) / 2);
    group.add(m);
    surfaces.push(m);
    colliders.push(b);
  }

  group.visible = false;
  scene.add(group);
  group.updateMatrixWorld(true);

  const targetSpots = L.targets.map(([x, d, y, label]) => ({ x, z: -d, y, label }));
  return {
    group, surfaces, colliders, targetSpots,
    spawn: { x: L.spawn.x, z: -L.spawn.d, yaw: L.spawn.yaw },
    background: 0x8fa6bf,
  };
}
