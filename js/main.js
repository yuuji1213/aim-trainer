// 초기화 + 게임 루프
// 모드: 연습 모드(플릭, 60초) / 계단식 모드(높이가 다른 단 위 표적, 60초) / 실전 모드(오리지널 맵 타임어택)
import * as THREE from 'three';
import { createScene, handleResize } from './scene.js';
import { createInput } from './input.js';
import { createGame } from './game.js';
import { createRaidGame } from './raid.js';
import { buildPracticeMap } from './maps/practice.js';
import { buildRaidMap } from './maps/raid.js';
import { buildStairsMap, STAIR_TIERS } from './maps/stairs.js';
import { createWeapon } from './weapon.js';
import { createEffects } from './effects.js';
import { createMovement } from './movement.js';
import { createSound } from './sound.js';
import { applyCrosshair } from './ui.js';
import {
  loadBest, saveIfBest, loadRaidBest, saveRaidIfBest, loadSettings, saveSettings,
} from './storage.js';
import { EFFECTS, SENS_MIN, SENS_MAX, SENS_DEFAULT } from './config.js';

const $ = (id) => document.getElementById(id);
const el = {
  canvas: $('game'),
  overlay: $('overlay'),
  title: $('overlay-title'),
  modeRow: $('mode-row'),
  modePractice: $('mode-practice'),
  modeRaid: $('mode-raid'),
  modeStairs: $('mode-stairs'),
  modeDesc: $('mode-desc'),
  result: $('result'),
  newRecord: $('new-record'),
  resMain: $('res-main'),
  resMainLabel: $('res-main-label'),
  resAcc: $('res-acc'),
  resHead: $('res-head'),
  resThird: $('res-third'),
  resThirdLabel: $('res-third-label'),
  resShots: $('res-shots'),
  bestLine: $('best-line'),
  sens: $('sens-input'),
  volume: $('volume-input'),
  volumeLabel: $('volume-label'),
  startBtn: $('start-btn'),
  lockHint: $('lock-hint'),
  rawStatus: $('raw-status'),
  timer: $('timer'),
  centerMsg: $('center-msg'),
  hudKillsLabel: $('hud-kills-label'),
  hudKills: $('hud-kills'),
  hudAcc: $('hud-acc'),
  hudHead: $('hud-head'),
  hudClick: $('hud-click'),
  hudSpeed: $('hud-speed'),
  hudAcc2: $('hud-accurate'),
};

const { renderer, scene, camera } = createScene(el.canvas);
const input = createInput(el.canvas);
const weapon = createWeapon();
const effects = createEffects(scene);
const movement = createMovement(camera);
const sound = createSound();
weapon.setExtraSpread(() => movement.moveSpread());
weapon.setSpreadMultiplier(() => movement.spreadMultiplier());
applyCrosshair($('crosshair'));

// 화면을 두 번 그림: 맵 → (깊이 초기화) → 총
renderer.autoClear = false;

// ── 모드 ──
const practiceMap = buildPracticeMap(scene);
const raidMap = buildRaidMap(scene);
const stairsMap = buildStairsMap(scene);
// kind: 'flick' = 60초 처치 수 / 'raid' = 타임어택
const MODES = {
  practice: {
    kind: 'flick',
    bestKey: 'flick',
    name: '연습 모드',
    desc: '60초 동안 표적 3개를 최대한 많이 처치하세요.',
    map: practiceMap,
    game: createGame(scene, practiceMap.surfaces),
  },
  stairs: {
    kind: 'flick',
    bestKey: 'stairs',
    name: '계단식 모드',
    desc: '거리와 높이가 다른 단 위에 표적이 나타납니다. 60초 동안 최대한 많이 처치하세요.',
    map: stairsMap,
    game: createGame(scene, stairsMap.surfaces, { tiers: STAIR_TIERS }),
  },
  raid: {
    kind: 'raid',
    name: '실전 모드',
    desc: '긴 통로를 지나 사이트에 숨은 표적 8개를 모두 처치하세요. 클리어 시간이 기록됩니다.',
    map: raidMap,
    game: createRaidGame(scene, raidMap),
  },
};
let mode = 'practice';
const cur = () => MODES[mode];

let lastResult = null;
let lastWasRecord = false;

function placeAtSpawn() {
  const { spawn } = cur().map;
  movement.reset(spawn);
  input.state.yaw = spawn.yaw;
  input.state.pitch = 0;
}

function setMode(next) {
  // 일시정지 중에 바꾸면 진행 중이던 판은 기록 없이 끝냄
  const prevGame = cur().game;
  if (prevGame.state === 'paused' || prevGame.state === 'countdown' || prevGame.state === 'playing') {
    prevGame.abort();
  }
  mode = next;
  for (const [key, m] of Object.entries(MODES)) m.map.group.visible = key === mode;
  scene.background.setHex(cur().map.background);
  movement.setColliders(cur().map.colliders);
  effects.clear();
  placeAtSpawn();
  el.modePractice.classList.toggle('active', mode === 'practice');
  el.modeStairs.classList.toggle('active', mode === 'stairs');
  el.modeRaid.classList.toggle('active', mode === 'raid');
  lastResult = null;
  showOverlay();
}

el.modePractice.addEventListener('click', () => setMode('practice'));
el.modeRaid.addEventListener('click', () => setMode('raid'));
el.modeStairs.addEventListener('click', () => setMode('stairs'));

// ── 설정 (감도) ──
function clampSens(v) {
  if (Number.isNaN(v)) return SENS_DEFAULT;
  return Math.min(SENS_MAX, Math.max(SENS_MIN, v));
}
input.state.sens = clampSens(parseFloat(loadSettings().sens ?? SENS_DEFAULT));
el.sens.value = input.state.sens;

// ── 설정 (총소리 음량, 0~100) ──
const savedVol = Number(loadSettings().volume ?? 60);
el.volume.value = savedVol;
el.volumeLabel.textContent = savedVol;
sound.setVolume(savedVol / 100);
el.volume.addEventListener('input', () => {
  const v = Number(el.volume.value);
  el.volumeLabel.textContent = v;
  sound.setVolume(v / 100);
  saveSettings({ volume: v });
});

// ── 기록 ──
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : null);
const pctText = (v) => (v === null || v === undefined ? '-' : `${v}%`);
const today = () => new Date().toISOString().slice(0, 10);

function summarizePractice(s) {
  const avg = s.killTimes.length
    ? Math.round((s.killTimes.reduce((a, b) => a + b, 0) / s.killTimes.length) * 1000)
    : null;
  return {
    kills: s.kills, shots: s.shots, hits: s.hits,
    accuracy: pct(s.hits, s.shots), headRate: pct(s.heads, s.hits),
    avgKillMs: avg, date: today(),
  };
}

function summarizeRaid(s, time) {
  return {
    time: Math.round(time * 100) / 100, kills: s.kills, shots: s.shots, hits: s.hits,
    accuracy: pct(s.hits, s.shots), headRate: pct(s.heads, s.hits), date: today(),
  };
}

function renderBest() {
  if (cur().kind === 'flick') {
    const b = loadBest(cur().bestKey);
    el.bestLine.textContent = b
      ? `최고 기록: 처치 ${b.kills} · 명중률 ${pctText(b.accuracy)} · 헤드샷률 ${pctText(b.headRate)} (${b.date})`
      : '최고 기록: 없음';
  } else {
    const b = loadRaidBest();
    el.bestLine.textContent = b
      ? `최고 기록: ${b.time.toFixed(2)}초 · 명중률 ${pctText(b.accuracy)} · 헤드샷률 ${pctText(b.headRate)} (${b.date})`
      : '최고 기록: 없음';
  }
}

// ── 시작 / 일시정지 / 결과 화면 ──
function showOverlay() {
  const g = cur().game;
  const ended = g.state === 'ended' && lastResult;
  el.result.classList.toggle('hidden', !ended);
  // 모드는 시작 전·일시정지·결과 화면 어디서든 바꿀 수 있음
  el.modeDesc.textContent = g.state === 'paused'
    ? '다른 모드(또는 지금 모드)를 누르면 진행 중인 판은 기록 없이 끝나고 처음부터 시작합니다.'
    : cur().desc;

  if (g.state === 'paused') {
    el.title.textContent = `${cur().name} · 일시정지`;
    el.startBtn.textContent = '클릭해서 계속';
  } else if (ended) {
    el.title.textContent = `${cur().name} · 결과`;
    el.startBtn.textContent = '다시하기';
    el.newRecord.classList.toggle('hidden', !lastWasRecord);
    const r = lastResult;
    el.resAcc.textContent = pctText(r.accuracy);
    el.resHead.textContent = pctText(r.headRate);
    el.resShots.textContent = `${r.shots} / ${r.hits}`;
    if (cur().kind === 'flick') {
      el.resMain.textContent = r.kills;
      el.resMainLabel.textContent = '처치';
      el.resThirdLabel.textContent = '평균 처치 시간';
      el.resThird.textContent = r.avgKillMs === null ? '-' : `${r.avgKillMs} ms`;
    } else {
      el.resMain.textContent = `${r.time.toFixed(2)}초`;
      el.resMainLabel.textContent = '클리어 시간';
      el.resThirdLabel.textContent = '처치';
      el.resThird.textContent = `${r.kills} / ${cur().game.total}`;
    }
  } else {
    el.title.textContent = cur().name;
    el.startBtn.textContent = '클릭해서 시작';
  }

  renderBest();
  el.lockHint.textContent = '';
  el.overlay.classList.remove('hidden');
}

// 전체화면 + 키보드 잠금: 이 상태에서만 Ctrl+W(탭 닫기) 같은 브라우저 예약 키를 막을 수 있음
// (Keyboard Lock API — 크롬·엣지 지원. 지원 안 하는 브라우저는 그냥 넘어감)
async function enterFullscreenAndLockKeys() {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    }
    if (navigator.keyboard && navigator.keyboard.lock) await navigator.keyboard.lock();
  } catch (err) {
    console.warn('전체화면/키보드 잠금 실패:', err);
  }
}

el.startBtn.addEventListener('click', async () => {
  input.state.sens = clampSens(parseFloat(el.sens.value));
  el.sens.value = input.state.sens;
  saveSettings({ sens: input.state.sens });
  sound.unlock();                     // 브라우저는 클릭 뒤에만 소리를 켤 수 있음
  const lock = input.requestLock();   // 클릭 직후 바로 요청 (사용자 동작이 필요한 기능)
  enterFullscreenAndLockKeys();
  const ok = await lock;
  if (!ok) el.lockHint.textContent = '잠시 후 다시 눌러주세요.';
});

// 키보드 잠금 중에는 Esc가 브라우저 대신 페이지로 들어옴 → 직접 일시정지
// (전체화면 해제는 Esc를 길게 누르기)
document.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && document.pointerLockElement) document.exitPointerLock();
});

// 전체화면이 아닐 때 Ctrl+W를 눌러도 바로 닫히지 않게 확인 창 띄우기
window.addEventListener('beforeunload', (e) => {
  const st = cur().game.state;
  if (st === 'countdown' || st === 'playing' || st === 'paused') {
    e.preventDefault();
    e.returnValue = '';
  }
});

input.onLockChange((locked) => {
  const g = cur().game;
  movement.setEnabled(locked);
  if (locked) {
    el.overlay.classList.add('hidden');
    el.rawStatus.textContent = rawLabel(input.state.raw);
    if (g.state === 'paused') g.resume();
    else if (g.state === 'idle' || g.state === 'ended') {
      weapon.resetRecoil();
      effects.clear();
      placeAtSpawn();
      g.start();
    }
  } else {
    g.pause();
    showOverlay();
  }
});

function handleEnd(result, isRecord) {
  lastResult = result;
  lastWasRecord = isRecord;
  // 마우스 잠금을 풀면 onLockChange에서 결과 화면이 뜸
  if (document.pointerLockElement) document.exitPointerLock();
  else showOverlay();
}
for (const m of [MODES.practice, MODES.stairs]) {
  m.game.onEnd((stats) => {
    const r = summarizePractice(stats);
    handleEnd(r, saveIfBest(r, m.bestKey));
  });
}
MODES.raid.game.onEnd((stats, time) => {
  const r = summarizeRaid(stats, time);
  handleEnd(r, saveRaidIfBest(r));
});

// ── 사격 ──
weapon.setCanFire(() => cur().game.state === 'playing');
// 클릭 진단: 한 번 누를 때 얼마나 눌렸고 몇 발 나갔는지 (터치패드 탭 확인용)
let pressStart = 0;
let pressShots = 0;
input.onTriggerDown(() => {
  pressStart = performance.now();
  pressShots = 0;
  weapon.triggerDown();
});
input.onTriggerUp(() => {
  weapon.triggerUp();
  el.hudClick.textContent = `${Math.round(performance.now() - pressStart)}ms · ${pressShots}발`;
});

const DEG = Math.PI / 180;
const _origin = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _ndc = new THREE.Vector3();
const _muzzleWorld = new THREE.Vector3();
const _farPoint = new THREE.Vector3();

weapon.onFire((shot) => {
  // 발사 순간의 마우스 움직임까지 반영한 시점으로 판정 (화면 갱신을 기다리지 않음)
  input.applyTo(camera);
  camera.updateMatrixWorld();

  // 실제 총알 방향 = 크로스헤어 방향 + 반동 + 퍼짐
  const pitch = input.state.pitch + shot.pitchOffset;
  const yaw = input.state.yaw + shot.yawOffset;
  _euler.set(pitch * DEG, -yaw * DEG, 0);
  _dir.set(0, 0, -1).applyEuler(_euler);
  camera.getWorldPosition(_origin);

  const r = cur().game.shoot(_origin, _dir);
  if (!r) return;
  pressShots += 1;
  sound.playShot();

  // 궤적 시작점: 화면에 보이는 총구 위치에서 카메라 앞 0.6m 지점
  weapon.muzzleNDC(_ndc);
  _muzzleWorld.set(_ndc.x, _ndc.y, 0.5).unproject(camera).sub(_origin).normalize()
    .multiplyScalar(0.6).add(_origin);
  const end = r.point ?? _farPoint.copy(_origin).addScaledVector(_dir, EFFECTS.missDistance);
  effects.spawnTracer(_muzzleWorld, end);

  if (r.point && !r.isTarget && r.normal) effects.spawnDecal(r.point, r.normal);
});

window.addEventListener('resize', () => {
  handleResize(renderer, camera);
  weapon.resize();
});

function rawLabel(raw) {
  if (raw === true) return '사용 중';
  if (raw === false) return '미지원 (마우스 가속이 섞일 수 있음)';
  return '확인 불가';
}

// ── HUD ──
function updateHud() {
  const g = cur().game;
  const s = g.stats;
  if (cur().kind === 'flick') {
    el.hudKillsLabel.textContent = '처치';
    el.hudKills.textContent = s.kills;
    el.timer.textContent = Math.ceil(g.timeLeft);
  } else {
    el.hudKillsLabel.textContent = '남은 표적';
    el.hudKills.textContent = `${g.total - s.kills} / ${g.total}`;
    el.timer.textContent = g.elapsed.toFixed(1);
  }
  el.hudAcc.textContent = pctText(pct(s.hits, s.shots));
  el.hudHead.textContent = pctText(pct(s.heads, s.hits));
  el.hudSpeed.textContent = movement.speed().toFixed(1);
  const ok = movement.accurate();
  el.hudAcc2.textContent = (ok ? '정확' : '부정확') + (movement.crouching ? ' · 앉기' : '');
  el.hudAcc2.className = ok ? 'ok' : 'bad';
  el.centerMsg.textContent = g.state === 'countdown' ? Math.ceil(g.countdownLeft) : '';
}

// ── 게임 루프 ──
let prev = performance.now();
function loop(now) {
  // 탭 전환 등으로 프레임이 크게 밀려도 한 번에 0.1초 이상은 진행하지 않음
  const dt = Math.min((now - prev) / 1000, 0.1);
  prev = now;
  const g = cur().game;

  g.update(dt);
  // 플레이 중에만 이동 (카운트다운·일시정지·결과 화면에서는 제자리. 시점 돌리기는 카운트다운 중에도 가능)
  if (g.state === 'playing') movement.update(dt, input.state.yaw);
  input.applyTo(camera);
  camera.updateMatrixWorld();
  weapon.update(dt); // 연사 중이면 여기서 발사
  effects.update(dt);
  updateHud();

  // 반동에 따른 화면 이동 (비조준은 viewFollow = 0이라 고정)
  camera.rotation.x += weapon.viewPitch * DEG;
  camera.rotation.y -= weapon.viewYaw * DEG;

  renderer.clear();
  renderer.render(scene, camera);
  weapon.render(renderer);
  requestAnimationFrame(loop);
}

setMode('practice');
requestAnimationFrame(loop);
