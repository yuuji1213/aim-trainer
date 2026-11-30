// 연습 모드 방: 40×40m, 벽 4면 + 방향 색 띠
import * as THREE from 'three';
import { ROOM } from '../config.js';

// 반환값: { group, surfaces(총알이 막히는 면), colliders(이동 충돌 상자), spawn, background }
export function buildPracticeMap(scene) {
  const { width, depth, height } = ROOM;
  const group = new THREE.Group();
  const surfaces = [];

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshStandardMaterial({ color: 0x2a2e38 })
  );
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);
  surfaces.push(floor);

  const grid = new THREE.GridHelper(width, width, 0x4a5262, 0x353b47);
  grid.position.y = 0.01;
  group.add(grid);

  // 벽 4면: [위치, 회전, 길이, 방향 표시 색]. 처음 보는 방향(-Z)이 0°
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x3a3f4b, side: THREE.DoubleSide });
  const walls = [
    [[0, height / 2, -depth / 2], 0, width, 0xe0404c],
    [[width / 2, height / 2, 0], -Math.PI / 2, depth, 0x3fbf6a],
    [[0, height / 2, depth / 2], Math.PI, width, 0x3f7fe0],
    [[-width / 2, height / 2, 0], Math.PI / 2, depth, 0xe0c040],
  ];
  for (const [pos, rotY, len, markColor] of walls) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(len, height), wallMat);
    wall.position.set(...pos);
    wall.rotation.y = rotY;
    group.add(wall);
    surfaces.push(wall);

    const mark = new THREE.Mesh(
      new THREE.PlaneGeometry(0.3, height),
      new THREE.MeshBasicMaterial({ color: markColor })
    );
    mark.position.copy(wall.position);
    mark.rotation.y = rotY;
    mark.translateZ(0.02);
    group.add(mark);
  }

  scene.add(group);
  group.updateMatrixWorld(true);

  // 벽 바깥에 두꺼운 상자를 둬서 이동 충돌 처리
  const hw = width / 2;
  const hd = depth / 2;
  const T = 2;
  const colliders = [
    { minX: -hw - T, maxX: hw + T, minZ: -hd - T, maxZ: -hd },
    { minX: -hw - T, maxX: hw + T, minZ: hd, maxZ: hd + T },
    { minX: -hw - T, maxX: -hw, minZ: -hd, maxZ: hd },
    { minX: hw, maxX: hw + T, minZ: -hd, maxZ: hd },
  ];

  return { group, surfaces, colliders, spawn: { x: 0, z: 0, yaw: 0 }, background: 0x1a1d24 };
}
