// 실전 모드 규칙 (타임어택): 맵에 배치된 표적을 전부 처치하는 데 걸린 시간
// 상태: idle | countdown | playing | paused | ended (연습 모드 game.js와 같은 방식)
import * as THREE from 'three';
import { createTarget, placeTarget, hideTarget, applyHit, aliveMeshes } from './targets.js';
import { FLICK } from './config.js';

function freshStats() {
  return { shots: 0, hits: 0, heads: 0, kills: 0 };
}

// map: buildRaidMap()의 결과 (surfaces, targetSpots)
export function createRaidGame(scene, map) {
  const targets = map.targetSpots.map(() => createTarget(scene));

  const g = {
    state: 'idle',
    resumeTo: null,
    countdownLeft: 0,
    clock: 0,          // 경과 시간 (초). 일시정지 중에는 멈춤
    stats: freshStats(),
    lastHit: null,
  };
  const endListeners = [];

  function start() {
    targets.forEach(hideTarget);
    g.stats = freshStats();
    g.lastHit = null;
    g.clock = 0;
    g.countdownLeft = FLICK.countdown;
    g.state = 'countdown';
  }

  function beginPlay() {
    g.state = 'playing';
    g.clock = 0;
    targets.forEach((t, i) => {
      const s = map.targetSpots[i];
      placeTarget(t, s.x, s.z, s.y);
    });
  }

  function end() {
    g.state = 'ended';
    targets.forEach(hideTarget);
    endListeners.forEach((fn) => fn(g.stats, g.clock));
  }

  // 진행 중인 판을 기록 없이 끝내고 대기 상태로 (일시정지 중 모드 변경용)
  function abort() {
    targets.forEach(hideTarget);
    g.stats = freshStats();
    g.lastHit = null;
    g.clock = 0;
    g.resumeTo = null;
    g.state = 'idle';
  }

  function pause() {
    if (g.state !== 'countdown' && g.state !== 'playing') return;
    g.resumeTo = g.state;
    g.state = 'paused';
  }

  function resume() {
    if (g.state !== 'paused') return;
    g.state = g.resumeTo;
    g.resumeTo = null;
  }

  function update(dt) {
    if (g.state === 'countdown') {
      g.countdownLeft -= dt;
      if (g.countdownLeft <= 0) beginPlay();
    } else if (g.state === 'playing') {
      g.clock += dt;
    }
  }

  const raycaster = new THREE.Raycaster();
  function shoot(origin, direction) {
    if (g.state !== 'playing') return null;
    const s = g.stats;
    s.shots += 1;

    raycaster.set(origin, direction);
    const hits = raycaster.intersectObjects([...aliveMeshes(targets), ...map.surfaces], false);
    const first = hits[0];
    if (!first) {
      g.lastHit = { hit: false };
      return { point: null };
    }
    const normal = first.face
      ? first.face.normal.clone().transformDirection(first.object.matrixWorld)
      : null;
    if (!first.object.userData.part) {
      g.lastHit = { hit: false };
      return { point: first.point, normal, isTarget: false };
    }

    const r = applyHit(first.object, targets);
    g.lastHit = { hit: true, ...r };
    s.hits += 1;
    if (r.part === 'head') s.heads += 1;
    if (r.killed) {
      s.kills += 1;
      // 처치된 표적은 잠깐 맞은 색을 보여준 뒤 사라짐
      setTimeout(() => hideTarget(r.target), 120);
      if (s.kills === targets.length) end();
    }
    return { point: first.point, normal, isTarget: true, ...r };
  }

  return {
    get state() { return g.state; },
    get countdownLeft() { return g.countdownLeft; },
    get elapsed() { return g.clock; },
    get stats() { return g.stats; },
    get lastHit() { return g.lastHit; },
    get total() { return targets.length; },
    targets,
    start, abort, pause, resume, update, shoot,
    onEnd: (fn) => endListeners.push(fn),
  };
}
