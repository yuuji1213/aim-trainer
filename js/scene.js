// 렌더러, 장면, 조명, 카메라 생성 (맵은 js/maps/에서 만듦)
import * as THREE from 'three';
import { VERTICAL_FOV, EYE_HEIGHT } from './config.js';

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1d24);

  const camera = new THREE.PerspectiveCamera(
    VERTICAL_FOV,
    window.innerWidth / window.innerHeight,
    0.05,
    200
  );
  camera.rotation.order = 'YXZ'; // 좌우(yaw) 먼저, 그다음 위아래(pitch)
  camera.position.set(0, EYE_HEIGHT, 0);

  // 조명
  scene.add(new THREE.HemisphereLight(0xffffff, 0x444455, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.0);
  sun.position.set(5, 10, 3);
  scene.add(sun);

  return { renderer, scene, camera };
}

export function handleResize(renderer, camera) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
