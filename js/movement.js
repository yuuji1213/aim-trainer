// 이동: WASD, Shift 걷기, Ctrl/C 앉기, 가속·감속, 벽 충돌, 이동 중 탄 퍼짐 계산
import * as THREE from 'three';
import { MOVE, EYE_HEIGHT } from './config.js';

const DEG = Math.PI / 180;

export function createMovement(camera) {
  const keys = new Set();
  const vel = new THREE.Vector3();       // 현재 속도 (m/s, 수평만)
  const wish = new THREE.Vector3();      // 키 입력 방향
  const desired = new THREE.Vector3();   // 목표 속도
  const dv = new THREE.Vector3();

  // e.code는 한글 입력 상태에서도 'KeyW'처럼 자판 위치로 들어옴
  const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'KeyC', 'ControlLeft', 'ControlRight'];
  let enabled = false;
  let crouch = 0; // 0 = 서 있음, 1 = 완전히 앉음 (부드럽게 변함)

  document.addEventListener('keydown', (e) => {
    if (!enabled) return;
    // 앉은 채로 누르는 Ctrl+S·Ctrl+D 같은 브라우저 단축키 막기
    // (Ctrl+W·Ctrl+T처럼 브라우저가 예약한 키는 전체화면 + 키보드 잠금 상태에서만 막힘)
    if (e.ctrlKey) e.preventDefault();
    if (!MOVE_KEYS.includes(e.code)) return;
    keys.add(e.code);
    e.preventDefault();
  });
  document.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  function setEnabled(on) {
    enabled = on;
    if (!on) keys.clear();
  }

  // 이동을 막는 상자 목록 [{ minX, maxX, minZ, maxZ }] — 맵마다 바뀜
  let colliders = [];
  function setColliders(list) {
    colliders = list;
  }

  function reset(spawn = { x: 0, z: 0 }) {
    keys.clear();
    vel.set(0, 0, 0);
    crouch = 0;
    camera.position.set(spawn.x, EYE_HEIGHT, spawn.z);
  }

  // 원(플레이어)과 상자가 겹치면 밖으로 밀어내고, 그 방향 속도는 0
  function resolveCollisions(p) {
    const R = MOVE.radius;
    for (const b of colliders) {
      const cx = THREE.MathUtils.clamp(p.x, b.minX, b.maxX);
      const cz = THREE.MathUtils.clamp(p.z, b.minZ, b.maxZ);
      let dx = p.x - cx;
      let dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= R * R) continue;
      if (d2 > 1e-9) {
        const d = Math.sqrt(d2);
        dx /= d; dz /= d;
        p.x = cx + dx * R;
        p.z = cz + dz * R;
      } else {
        // 중심이 상자 안: 가장 가까운 면으로
        const pen = [p.x - b.minX, b.maxX - p.x, p.z - b.minZ, b.maxZ - p.z];
        const i = pen.indexOf(Math.min(...pen));
        dx = i === 0 ? -1 : i === 1 ? 1 : 0;
        dz = i === 2 ? -1 : i === 3 ? 1 : 0;
        if (i === 0) p.x = b.minX - R; else if (i === 1) p.x = b.maxX + R;
        else if (i === 2) p.z = b.minZ - R; else p.z = b.maxZ + R;
      }
      const into = vel.x * dx + vel.z * dz;
      if (into < 0) { vel.x -= into * dx; vel.z -= into * dz; }
    }
  }

  function update(dt, yawDeg) {
    // 1) 키 입력 → 바라보는 방향 기준 이동 방향
    const f = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    const r = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    const yaw = yawDeg * DEG;
    // 앞 = (sin, 0, -cos), 오른쪽 = (cos, 0, sin)
    wish.set(Math.sin(yaw) * f + Math.cos(yaw) * r, 0, -Math.cos(yaw) * f + Math.sin(yaw) * r);
    const walking = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const crouching = keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyC');
    crouch = THREE.MathUtils.clamp(crouch + (crouching ? 1 : -1) * dt / MOVE.crouchTime, 0, 1);
    camera.position.y = EYE_HEIGHT + (MOVE.crouchEyeHeight - EYE_HEIGHT) * crouch;
    let ratio = walking ? MOVE.walkRatio : 1;
    if (crouching) ratio = Math.min(ratio, MOVE.crouchRatio);
    const maxSpeed = MOVE.runSpeed * ratio;

    if (wish.lengthSq() > 0) {
      // 대각선도 같은 최대 속도
      desired.copy(wish).normalize().multiplyScalar(maxSpeed);
      dv.subVectors(desired, vel);
      // 느려지거나 방향을 꺾을 때는 감속값, 빨라질 때는 가속값
      const slowing = desired.lengthSq() < vel.lengthSq() || vel.dot(desired) < 0;
      const step = (slowing ? MOVE.decel : MOVE.accel) * dt;
      if (dv.length() <= step) vel.copy(desired);
      else vel.addScaledVector(dv.normalize(), step);
    } else {
      // 키를 떼면 감속해서 멈춤
      const speed = vel.length();
      const next = Math.max(0, speed - MOVE.decel * dt);
      if (speed > 0) vel.multiplyScalar(next / speed);
    }

    // 2) 이동 + 충돌 (빠르게 움직여도 벽을 뚫지 않게 잘게 나눠서)
    const p = camera.position;
    const steps = Math.max(1, Math.ceil((vel.length() * dt) / 0.1));
    for (let i = 0; i < steps; i++) {
      p.x += (vel.x * dt) / steps;
      p.z += (vel.z * dt) / steps;
      resolveCollisions(p);
    }
  }

  function speed() {
    return vel.length();
  }

  // 지금 속도에서 사격하면 더해지는 탄 퍼짐 (도, 지름 기준)
  function moveSpread() {
    const ratio = speed() / MOVE.runSpeed;
    if (ratio < MOVE.accurateBelow) return 0;
    if (ratio <= MOVE.walkRatio) {
      return MOVE.spreadWalk * (ratio - MOVE.accurateBelow) / (MOVE.walkRatio - MOVE.accurateBelow);
    }
    const t = Math.min(1, (ratio - MOVE.walkRatio) / (1 - MOVE.walkRatio));
    return MOVE.spreadWalk + (MOVE.spreadRun - MOVE.spreadWalk) * t;
  }

  // 앉아 있으면 탄 퍼짐 배율 (완전히 앉았을 때 0.85)
  function spreadMultiplier() {
    return 1 + (MOVE.crouchSpread - 1) * crouch;
  }

  function accurate() {
    return speed() / MOVE.runSpeed < MOVE.accurateBelow;
  }

  return {
    update, reset, setEnabled, setColliders, speed, moveSpread, spreadMultiplier, accurate,
    get crouching() { return crouch > 0.5; },
    get keys() { return keys; },
  };
}
