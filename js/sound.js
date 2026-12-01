// 총소리: 음원 파일 없이 Web Audio API로 직접 합성 (오리지널 사운드)
// 구성: 낮은 '쿵'(몸통) + 중간 대역 폭발음(노이즈) + 짧은 고음 '딱'(총성 끝)
// 브라우저 정책상 소리는 사용자가 클릭한 뒤에만 켤 수 있어서 start 버튼에서 unlock() 호출

export function createSound() {
  let ctx = null;
  let master = null;
  let noise = null;
  let volume = 0.6; // 0 ~ 1

  // 1초짜리 흰색 노이즈를 한 번 만들어 두고 재사용
  function makeNoise(c) {
    const buf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = volume;
      // 여러 발이 겹쳐도 소리가 깨지지 않게
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp).connect(ctx.destination);
      noise = makeNoise(ctx);
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  function setVolume(v) {
    volume = Math.min(1, Math.max(0, v));
    if (master) master.gain.value = volume;
  }

  function noiseLayer(t, { type, freq, q = 1, gain, decay, offset }) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    src.connect(f).connect(g).connect(master);
    src.start(t, offset);
    src.stop(t + decay + 0.02);
  }

  function playShot() {
    if (!ctx || ctx.state !== 'running' || volume === 0) return;
    const t = ctx.currentTime;
    const v = 0.92 + Math.random() * 0.16; // 발마다 살짝 다르게
    const offset = Math.random() * 0.5;

    // 1) 몸통: 낮은 음이 빠르게 떨어지는 '쿵'
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140 * v, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.9, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(og).connect(master);
    osc.start(t);
    osc.stop(t + 0.18);

    // 2) 폭발음: 중간 대역 노이즈
    noiseLayer(t, { type: 'bandpass', freq: 1800 * v, q: 0.7, gain: 0.8, decay: 0.11, offset });
    // 3) 총성 끝: 짧고 날카로운 고음
    noiseLayer(t, { type: 'highpass', freq: 4500, gain: 0.35, decay: 0.035, offset: offset + 0.1 });
    // 4) 잔향: 낮은 노이즈가 조금 길게 남음
    noiseLayer(t + 0.01, { type: 'lowpass', freq: 600, gain: 0.25, decay: 0.28, offset: offset + 0.2 });
  }

  return { unlock, setVolume, playShot, get volume() { return volume; } };
}
