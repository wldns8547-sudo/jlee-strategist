/* ==========================================================================
 * 우리동네 드라이버 — game.js
 * 메인 루프 · 3분 체크포인트 미션 · HUD/미니맵 · 오디오 · 카메라 · 랜드마크 토스트
 * ========================================================================== */
(function () {
  'use strict';
  async function __boot() {
  // 한글 간판 아틀라스(Pretendard)를 굽기 전에 웹폰트 로드를 기다린다
  try { await Promise.all([document.fonts.load('700 64px Pretendard', '중산초등학교 카페'), document.fonts.load('600 64px Pretendard', '가나다'), document.fonts.load('500 64px Pretendard', '가나다')]); } catch (e) {}
  const DATA = window.__JUNGSAN_OSM__;
  const THREE = window.THREE;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const C = (h) => new THREE.Color(h);
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  // ------------------------------------------------------------ 렌더러
  const canvas = $('game');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.5, 4200);

  // ------------------------------------------------------------ 월드/차량
  const world = World.build(scene, renderer, DATA);
  world.setCamera(camera);
  const car = Car.makeDriver(scene, world.envTex);

  // ------------------------------------------------------------ 외부 영상 없음(v3: 벡터 도로) — 호환 스텁
  const sat = {
    state: { provider: 'vector', loaded: 0, queued: 0, active: 0 },
    attribution: () => '© OpenStreetMap contributors · 벡터 도로·건물',
    snapshot: () => ({ provider: 'vector', loaded: 0, queued: 0, active: 0, vworld: { requested: 0, loaded: 0, failed: 0 }, esri: { requested: 0, loaded: 0, failed: 0 } }),
    update: () => {}, setTheme: () => {}, setPhotoHandler: () => {}, isPhoto: () => false,
  };
  world.setSatellite(sat);
  let attribStr = '';
  function updateAttribution() {
    const el = $('attribution'); if (!el) return;
    const txt = sat.attribution();
    if (txt === attribStr) return;
    attribStr = txt;
    el.textContent = txt;
    el.title = '절차적 벡터 도로·건물 — © OpenStreetMap contributors (ODbL 1.0)';
    const sa = $('startAttr'), ra = $('resultAttr');
    if (sa) sa.textContent = '© OpenStreetMap contributors · ODbL 1.0 — 도로·건물·POI 데이터';
    if (ra) ra.textContent = '© OpenStreetMap contributors · ODbL 1.0';
  }
  sat.setPhotoHandler(() => {});

  const route = DATA.route;
  const START = route.start, FINISH = route.finish;
  const CP_R = 11.0;
  const MISSION_TIME = 180; // 3분
  const INTRO_DUR = 2.8;

  // ------------------------------------------------------------ 체크포인트 비주얼
  function nearestRoadDir(x, z) {
    let best = null;
    for (const r of world.driveRoads) {
      for (let i = 0; i < r.pts.length - 1; i++) {
        const a = r.pts[i], b = r.pts[i + 1];
        const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz; if (l2 < 1) continue;
        let t = ((x - a[0]) * dx + (z - a[1]) * dz) / l2; t = clamp(t, 0, 1);
        const d = Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t));
        if (!best || d < best.d) best = { d, dx, dz };
      }
    }
    if (!best) return [1, 0];
    const l = Math.hypot(best.dx, best.dz) || 1; return [best.dx / l, best.dz / l];
  }
  function makeLabelSprite(text, color, bg) {
    const c = document.createElement('canvas'); c.width = c.height = 160;
    const x = c.getContext('2d');
    x.fillStyle = bg; x.beginPath(); x.arc(80, 80, 70, 0, 6.283); x.fill();
    x.lineWidth = 8; x.strokeStyle = color; x.stroke();
    x.fillStyle = '#ffffff'; x.font = 'bold 86px Pretendard, "Noto Sans CJK KR", sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 80, 86);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sm = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false });
    const sp = new THREE.Sprite(sm); sp.scale.set(3.6, 3.6, 1);
    return sp;
  }
  const cps = route.checkpoints.map((cp) => {
    const [dx, dz] = nearestRoadDir(cp.x, cp.z);
    const grp = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({ color: C('#59e6ff'), transparent: true, opacity: 0.95, fog: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.36, 10, 48), ringMat);
    ring.position.set(cp.x, 5.6, cp.z); ring.rotation.y = Math.atan2(dx, dz) + Math.PI / 2;
    grp.add(ring);
    const beamMat = new THREE.MeshBasicMaterial({ color: C('#59e6ff'), transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 3.4, 130, 16, 1, true), beamMat);
    beam.position.set(cp.x, 65, cp.z); grp.add(beam);
    const label = makeLabelSprite(String(cp.i), '#59e6ff', 'rgba(10,40,54,0.9)');
    label.position.set(cp.x, 13.2, cp.z); grp.add(label);
    // 빛기둥 두 개(도로 양옆)
    const px = dz, pz = -dx; // 도로 진행 방향의 수직
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 11, 8), ringMat);
      post.position.set(cp.x + px * 6.6 * s, 5.5, cp.z + pz * 6.6 * s); grp.add(post);
    }
    scene.add(grp);
    return { cp, grp, ring, ringMat, beamMat, label };
  });
  // 결승 게이트(정문)
  const finishGrp = new THREE.Group();
  {
    const dir = nearestRoadDir(FINISH.x, FINISH.z);
    const m = new THREE.MeshBasicMaterial({ color: C('#7dff9a'), transparent: true, opacity: 0.95, fog: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.4, 10, 48), m);
    ring.position.set(FINISH.x, 6.4, FINISH.z); ring.rotation.y = Math.atan2(dir[0], dir[1]) + Math.PI / 2; finishGrp.add(ring);
    const bm = new THREE.MeshBasicMaterial({ color: C('#7dff9a'), transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 3.0, 120, 14, 1, true), bm);
    beam.position.set(FINISH.x, 60, FINISH.z); finishGrp.add(beam);
    const lbl = makeLabelSprite('F', '#7dff9a', 'rgba(10,44,26,0.92)');
    lbl.position.set(FINISH.x, 15.5, FINISH.z); finishGrp.add(lbl);
    finishGrp.visible = false; scene.add(finishGrp);
  }

  // 인트로 방향 화살표(3D)
  const introArrow = new THREE.Group();
  {
    const am = new THREE.MeshBasicMaterial({ color: C('#7df0ff'), transparent: true, opacity: 0.95, depthTest: false, fog: false });
    const head = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3.4, 4), am); head.rotation.x = Math.PI / 2; head.position.z = 2.2; introArrow.add(head);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 2.4), am); tail.position.z = -0.6; introArrow.add(tail);
    introArrow.visible = false; introArrow.renderOrder = 999; scene.add(introArrow);
  }

  // ------------------------------------------------------------ 상태
  const G = {
    mode: 'menu', // menu | mission | free | finished | failed
    cpIndex: 0, timeLeft: MISSION_TIME, elapsed: 0, splits: [],
    introActive: false, introT: 0,
    view: 'chase', themeIdx: 1, themeOrder: ['day', 'sunset', 'night'],
    lmCooldown: new Map(), roadCooldown: new Map(), curLm: '', curRoad: '',
    lmTick: 0, roadTick: 0, hudTick: 0, frame: 0, clock: 0,
    best: (function () { const b = parseFloat(localStorage.getItem('nd_best_v1')); return isFinite(b) && b > 0 ? b : null; })(),
    lastCpToast: '', lastLmToast: '', lastRoadToast: '',
    vehicleOpen: false, vehicleTab: 'basic',
  };
  G.themeIdx = G.themeOrder.indexOf('sunset');

  // ------------------------------------------------------------ 입력
  const input = { up: false, down: false, left: false, right: false, brake: false, shift: false, ascend: false, descend: false };
  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right', Space: 'brake', ShiftLeft: 'shift', ShiftRight: 'shift',
  };
  let kickAudio = false;
  function onFirstInput() { if (!kickAudio) { kickAudio = true; } Sound.init(); Sound.resume(); }
  window.addEventListener('keydown', (e) => {
    const tg = e.target && e.target.tagName;
    if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || (e.target && e.target.isContentEditable)) return;
    onFirstInput();
    const air = car.isAir();
    // v4: 공중 탈것(비행기·헬기)은 E/Space=상승, Q/C=하강 (Space 브레이크 대신)
    if (air && (e.code === 'Space' || e.code === 'KeyE')) { input.ascend = true; e.preventDefault(); }
    else if (air && (e.code === 'KeyQ' || e.code === 'KeyC')) { input.descend = true; e.preventDefault(); }
    else {
      const k = KEYMAP[e.code];
      if (k && !(air && k === 'brake')) { input[k] = true; e.preventDefault(); }
    }
    if (e.repeat) return;
    if (G.vehicleOpen) {
      if (e.code === 'Escape' || e.code === 'KeyG') { e.preventDefault(); closeVehiclePanel(); }
      return;
    }
    if (e.code === 'KeyR') toggleGear();
    else if (e.code === 'Backspace') { e.preventDefault(); restartCurrent(); }
    else if (e.code === 'KeyV') toggleView();
    else if (e.code === 'KeyT') cycleTheme();
    else if (e.code === 'KeyM') toggleSound();
    else if (e.code === 'KeyG') { if (G.mode === 'mission' || G.mode === 'free') toggleVehiclePanel(); }
    else if (e.code === 'Enter' && G.mode === 'menu') startMission();
  });
  window.addEventListener('keyup', (e) => {
    const tg = e.target && e.target.tagName;
    if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || (e.target && e.target.isContentEditable)) return;
    if (e.code === 'Space' || e.code === 'KeyE') input.ascend = false;
    if (e.code === 'KeyQ' || e.code === 'KeyC') input.descend = false;
    const k = KEYMAP[e.code]; if (k) { input[k] = false; e.preventDefault(); }
  });
  window.addEventListener('blur', () => { for (const k in input) input[k] = false; });

  // 모바일 터치 버튼
  if (window.matchMedia && (window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0)) document.body.classList.add('touch');
  document.querySelectorAll('#touch button').forEach((b) => {
    if (b.dataset.k === 'rev') {
      // 전용 후진(R) 버튼: 누를 때마다 기어 D ↔ R 토글
      const onRev = (e) => {
        e.preventDefault(); onFirstInput();
        const ok = car.toggleGear();
        b.classList.toggle('revOn', car.state.gear === 'R');
        if (!ok) showToast($('lmToast'), '기어 전환은 정지 또는 저속에서', 1400);
        updateHud(true);
      };
      b.addEventListener('pointerdown', onRev);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      return;
    }
    const k = b.dataset.k === 'boost' ? 'shift' : b.dataset.k;
    const on = (e) => { e.preventDefault(); onFirstInput(); input[k] = true; try { b.setPointerCapture(e.pointerId); } catch (err) {} };
    const off = (e) => { input[k] = false; };
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  });
  // v4: 공중 탈것 전용 상승/하강 버튼 (모바일 터치에서만 노출)
  document.querySelectorAll('#airCtl button').forEach((b) => {
    const k = b.dataset.k;
    const on = (e) => { e.preventDefault(); onFirstInput(); input[k] = true; try { b.setPointerCapture(e.pointerId); } catch (err) {} };
    const off = () => { input[k] = false; };
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  });

  // ------------------------------------------------------------ 오디오 (WebAudio)
  const Sound = (function () {
    let ctx = null, master = null, eng = null, muted = false;
    function init() {
      if (ctx) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        ctx = new AC();
        master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ctx.destination);
        const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 50;
        const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 25;
        const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 380; filt.Q.value = 0.9;
        const g = ctx.createGain(); g.gain.value = 0;
        o1.connect(filt); o2.connect(filt); filt.connect(g); g.connect(master); o1.start(); o2.start();
        eng = { o1, o2, filt, g };
      } catch (e) { ctx = null; }
    }
    function resume() { try { if (ctx && ctx.state === 'suspended') ctx.resume(); } catch (e) {} }
    function setEngine(ratio, throttle, boost, active) {
      if (!ctx || !eng) return;
      const t = ctx.currentTime;
      const target = active ? 0.05 + (throttle ? 0.02 : 0) + (boost ? 0.025 : 0) : 0;
      eng.g.gain.setTargetAtTime(target, t, 0.09);
      const base = 44 + ratio * 150 + (throttle ? 10 : 0) + (boost ? 24 : 0);
      eng.o1.frequency.setTargetAtTime(base, t, 0.05);
      eng.o2.frequency.setTargetAtTime(base * 0.5, t, 0.05);
      eng.filt.frequency.setTargetAtTime(320 + ratio * 1500 + (boost ? 700 : 0), t, 0.07);
    }
    function beep(freq, t0, dur, type, vol) {
      if (!ctx) return;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      const t = ctx.currentTime + t0;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol || 0.16, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
    }
    function chime() { beep(880, 0, 0.16); beep(1174.7, 0.07, 0.18); beep(1568, 0.14, 0.32); }
    function finishSound() { [523.3, 659.3, 784, 1046.5].forEach((f, i) => beep(f, i * 0.09, 0.4)); }
    function failSound() { beep(330, 0, 0.3, 'sawtooth', 0.1); beep(220, 0.2, 0.55, 'sawtooth', 0.1); }
    function thud() {
      if (!ctx) return;
      const len = Math.floor(ctx.sampleRate * 0.2); const buf = ctx.createBuffer(1, len, ctx.sampleRate); const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
      const s = ctx.createBufferSource(); s.buffer = buf;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
      const g = ctx.createGain(); g.gain.value = 0.6;
      s.connect(f); f.connect(g); g.connect(master); s.start();
    }
    function toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; }
    return { init, resume, setEngine, chime, finishSound, failSound, thud, toggleMute, isMuted: () => muted, get ready() { return !!ctx; } };
  })();

  // ------------------------------------------------------------ 미니맵 (정적 베이스 캔버스)
  const MAP_R = 720, MAP_S = 1024, MAP_K = MAP_S / (2 * MAP_R); // px per m
  const mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = MAP_S;
  (function drawMapBase() {
    const c = mapBase.getContext('2d');
    c.fillStyle = '#0d1522'; c.fillRect(0, 0, MAP_S, MAP_S);
    const T = (x, z) => [(x + MAP_R) * MAP_K, (z + MAP_R) * MAP_K];
    c.fillStyle = '#193022';
    for (const a of DATA.areas) {
      if (!['park', 'wood', 'grass', 'farmland'].includes(a.kind)) continue;
      c.beginPath(); a.pts.forEach((p, i) => { const q = T(p[0], p[1]); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.closePath(); c.fill();
    }
    c.fillStyle = '#15344d';
    for (const a of DATA.areas) {
      if (a.kind !== 'water') continue;
      c.beginPath(); a.pts.forEach((p, i) => { const q = T(p[0], p[1]); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.closePath(); c.fill();
    }
    c.strokeStyle = '#1d5b7c'; c.lineWidth = 4; c.lineCap = 'round';
    for (const wl of DATA.water_lines) { c.beginPath(); wl.pts.forEach((p, i) => { const q = T(p[0], p[1]); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.stroke(); }
    // 학교 부지
    c.fillStyle = 'rgba(255,159,28,0.22)'; c.strokeStyle = '#ffb347'; c.lineWidth = 2.5;
    c.beginPath(); DATA.school.polygon.forEach((p, i) => { const q = T(p[0], p[1]); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.closePath(); c.fill(); c.stroke();
    // 도로: service → residential → tertiary → trunk 순
    const order = ['service', 'living_street', 'unclassified', 'residential', 'tertiary_link', 'tertiary', 'secondary', 'trunk_link', 'trunk'];
    const col = { service: '#3c4658', living_street: '#56627a', unclassified: '#6a768c', residential: '#8a97ac', tertiary_link: '#c8d2e2', tertiary: '#c8d2e2', secondary: '#c8d2e2', trunk_link: '#e8b86a', trunk: '#e8b86a' };
    for (const hw of order) {
      c.lineCap = 'round'; c.lineJoin = 'round';
      for (const r of world.driveRoads) {
        if (r.hw !== hw) continue;
        c.strokeStyle = col[hw] || '#9aa6b8'; c.lineWidth = Math.max(1.4, r.w * MAP_K * (r.hw === 'trunk' ? 0.9 : 0.8));
        c.beginPath(); r.pts.forEach((p, i) => { const q = T(p[0], p[1]); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.stroke();
      }
    }
    // 신호등 점
    c.fillStyle = 'rgba(255,255,255,0.55)';
    for (const s of DATA.signals) { const q = T(s[0], s[1]); c.beginPath(); c.arc(q[0], q[1], 2.4, 0, 6.283); c.fill(); }
  })();
  const mm = $('minimap'); const mmx = mm.getContext('2d');
  const MM_SIZE = mm.width; // 392 (2x)
  function drawMinimap() {
    const s = car.state;
    const halfM = 168; // 미니맵에 보이는 반경(m)
    const srcHalf = halfM * MAP_K;
    const sx = (s.x + MAP_R) * MAP_K - srcHalf, sy = (s.z + MAP_R) * MAP_K - srcHalf;
    mmx.clearRect(0, 0, MM_SIZE, MM_SIZE);
    mmx.drawImage(mapBase, sx, sy, srcHalf * 2, srcHalf * 2, 0, 0, MM_SIZE, MM_SIZE);
    const px = MM_SIZE / (2 * halfM); // px per m (미니맵)
    const W2M = (x, z) => [(x - s.x) * px + MM_SIZE / 2, (z - s.z) * px + MM_SIZE / 2];
    // 체크포인트
    if (G.mode === 'mission') {
      for (let i = 0; i < cps.length; i++) {
        const cp = cps[i].cp; const q = W2M(cp.x, cp.z);
        if (q[0] < -30 || q[0] > MM_SIZE + 30 || q[1] < -30 || q[1] > MM_SIZE + 30) continue;
        const active = i === G.cpIndex;
        mmx.beginPath(); mmx.arc(q[0], q[1], active ? 13 : 8, 0, 6.283);
        mmx.fillStyle = active ? '#59e6ff' : (i < G.cpIndex ? 'rgba(125,255,154,0.55)' : 'rgba(255,255,255,0.45)');
        mmx.fill();
        if (active) { mmx.lineWidth = 4; mmx.strokeStyle = 'rgba(89,230,255,0.55)'; mmx.beginPath(); mmx.arc(q[0], q[1], 20 + Math.sin(G.clock * 5) * 4, 0, 6.283); mmx.stroke(); }
        mmx.fillStyle = '#08111f'; mmx.font = 'bold 17px Pretendard, sans-serif'; mmx.textAlign = 'center'; mmx.textBaseline = 'middle';
        mmx.fillText(String(i + 1), q[0], q[1] + 1);
      }
      if (G.cpIndex >= cps.length) {
        const q = W2M(FINISH.x, FINISH.z);
        mmx.beginPath(); mmx.arc(q[0], q[1], 13, 0, 6.283); mmx.fillStyle = '#7dff9a'; mmx.fill();
        mmx.fillStyle = '#06200f'; mmx.font = 'bold 17px Pretendard, sans-serif'; mmx.textAlign = 'center'; mmx.textBaseline = 'middle'; mmx.fillText('F', q[0], q[1] + 1);
      }
    }
    // 차량 화살표
    mmx.save(); mmx.translate(MM_SIZE / 2, MM_SIZE / 2); mmx.rotate(s.yaw);
    mmx.beginPath(); mmx.moveTo(0, -17); mmx.lineTo(12, 13); mmx.lineTo(0, 7); mmx.lineTo(-12, 13); mmx.closePath();
    mmx.fillStyle = '#ff8a3d'; mmx.fill(); mmx.lineWidth = 3; mmx.strokeStyle = '#fff'; mmx.stroke();
    mmx.restore();
    // 북쪽 표시
    mmx.fillStyle = 'rgba(255,255,255,0.6)'; mmx.font = 'bold 16px Pretendard, sans-serif'; mmx.textAlign = 'center'; mmx.fillText('N', MM_SIZE - 22, 24);
  }

  // ------------------------------------------------------------ 토스트
  const toastTimers = {};
  function showToast(el, html, ms) {
    el.innerHTML = html; el.classList.add('show');
    clearTimeout(toastTimers[el.id]); toastTimers[el.id] = setTimeout(() => el.classList.remove('show'), ms || 2600);
  }
  const KIND_ICON = { school: '🏫', park: '🌳', playground: '🛝', pitch: '⚽', wood: '🌲', library: '📚', convenience: '🏪', cafe: '☕', restaurant: '🍽', bank: '🏦', bakery: '🥐', fast_food: '🍔', place_of_worship: '⛪', pharmacy: '💊', post_office: '📮', kindergarten: '🧸', apartments: '🏢', commercial: '🏬', public: '🏛', dentist: '🦷', doctors: '🩺', fuel: '⛽', books: '📖', sauna: '🧖', golf_course: '⛳' };
  // 랜드마크(OSM name 태그가 실제 있는 대상만)
  const landmarks = DATA.landmarks;
  function checkLandmarks() {
    const s = car.state; let best = null, bestR = 1e9;
    for (const lm of landmarks) {
      const d = Math.hypot(s.x - lm.x, s.z - lm.z);
      if (d <= lm.r && lm.r < bestR) { best = lm; bestR = lm.r; }
    }
    if (!best) { G.curLm = ''; return; }
    if (best.name === G.curLm) return;
    G.curLm = best.name;
    const last = G.lmCooldown.get(best.name) || -1e9;
    if (G.clock - last < 35) return;
    G.lmCooldown.set(best.name, G.clock);
    const icon = KIND_ICON[best.kind] || '📍';
    G.lastLmToast = best.name;
    showToast($('lmToast'), `${icon} ${best.name}`, 2800);
  }
  function nearestRoadName() {
    const s = car.state; let best = null, bestD = 1e9;
    for (const r of world.driveRoads) {
      if (!r.name) continue;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const a = r.pts[i], b = r.pts[i + 1];
        const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz; if (l2 < 1) continue;
        let t = ((s.x - a[0]) * dx + (s.z - a[1]) * dz) / l2; t = clamp(t, 0, 1);
        const d = Math.hypot(s.x - (a[0] + dx * t), s.z - (a[1] + dz * t));
        if (d < r.w / 2 + 3 && d < bestD) { bestD = d; best = r.name; }
      }
    }
    return best;
  }
  function checkRoadName() {
    const s = car.state; if (s.speed < 2.5) return; if ((s.y || 0) > 8) return;
    const name = nearestRoadName(); if (!name) return;
    if (name === G.curRoad) return;
    G.curRoad = name;
    const last = G.roadCooldown.get(name) || -1e9;
    if (G.clock - last < 22) return;
    G.roadCooldown.set(name, G.clock);
    G.lastRoadToast = name;
    showToast($('roadToast'), name, 2200);
  }

  // ------------------------------------------------------------ HUD
  function fmtTime(t) {
    if (t < 0) t = 0;
    const m = Math.floor(t / 60), s = Math.floor(t % 60), ds = Math.floor((t - Math.floor(t)) * 10);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${ds}`;
  }
  function fmtClock(t) {
    if (t < 0) t = 0;
    const m = Math.floor(t / 60), s = Math.floor(t % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  const elTimer = $('timer'), elCpNow = $('cpNow'), elSpeed = $('speedVal'), elDist = $('cpDist'), elArrow = document.querySelector('#cpArrow svg'), elGear = $('gearVal'), elAlt = $('altVal');
  $('cpTotal').textContent = String(cps.length);
  function currentTarget() {
    if (G.cpIndex < cps.length) return { x: cps[G.cpIndex].cp.x, z: cps[G.cpIndex].cp.z, label: cps[G.cpIndex].cp.label, i: G.cpIndex + 1, isFinish: false };
    return { x: FINISH.x, z: FINISH.z, label: FINISH.label + ' (FINISH)', i: cps.length + 1, isFinish: true };
  }
  function updateCheckpointVisuals() {
    for (let i = 0; i < cps.length; i++) {
      const v = cps[i]; const active = (G.mode === 'mission') && i === G.cpIndex && !v.passedHidden;
      const passed = G.mode === 'mission' && i < G.cpIndex;
      v.grp.visible = (G.mode === 'mission') && !passed;
      if (active) { v.ringMat.color.set('#59e6ff'); v.beamMat.color.set('#59e6ff'); v.ringMat.opacity = 1; v.beamMat.opacity = 0.12; }
      else { v.ringMat.color.set('#ffd166'); v.beamMat.color.set('#ffd166'); v.ringMat.opacity = 0.5; v.beamMat.opacity = 0.05; }
    }
    finishGrp.visible = (G.mode === 'mission') && G.cpIndex >= cps.length;
  }
  function updateHud(force) {
    const s = car.state;
    elTimer.textContent = G.mode === 'mission' ? fmtClock(Math.ceil(G.timeLeft)) : (G.mode === 'free' ? '∞' : '--:--');
    elTimer.classList.toggle('warn', G.mode === 'mission' && G.timeLeft < 30);
    elCpNow.textContent = String(G.cpIndex);
    elSpeed.textContent = String(Math.round(Math.abs(s.vF || 0) * 3.6));
    const gear = s.gear || 'D';
    if (elGear) {
      if (elGear.textContent !== gear) elGear.textContent = gear;
      elGear.classList.toggle('rev', gear === 'R');
    }
    const rb = document.getElementById('btnRev');
    if (rb) rb.classList.toggle('revOn', gear === 'R');
    if (elAlt) {
      const airV = car.isAir();
      elAlt.classList.toggle('hidden', !airV);
      if (airV) elAlt.textContent = '고도 ' + Math.round(s.y || 0) + 'm';
    }
    updateAttribution();
    // 다음 목표 방향/거리
    if (G.mode === 'mission' || G.mode === 'free') {
      const tg = currentTarget();
      const dx = tg.x - s.x, dz = tg.z - s.z; const d = Math.hypot(dx, dz);
      if (G.mode === 'mission') {
        const bearing = Math.atan2(dx, -dz); let rel = bearing - s.yaw;
        while (rel > Math.PI) rel -= Math.PI * 2; while (rel < -Math.PI) rel += Math.PI * 2;
        elArrow.style.transform = `rotate(${(rel * 180 / Math.PI).toFixed(1)}deg)`;
        elDist.textContent = d > 1000 ? (d / 1000).toFixed(1) + 'km' : Math.round(d) + 'm';
      } else { elDist.textContent = ''; }
    }
  }

  // ------------------------------------------------------------ 카메라
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmpPos = new THREE.Vector3(), tmpLook = new THREE.Vector3();
  const introPos = new THREE.Vector3(-46, 54, -50), introLook = new THREE.Vector3(74, 4, 60);
  let camShake = 0;
  function chaseTarget(outPos, outLook) {
    const s = car.state; const preset = car.activePreset(); const p = preset.phys || {}; const fx = Math.sin(s.yaw), fz = -Math.cos(s.yaw);
    const cd = p.camDist === undefined ? 9.8 : p.camDist, ch = p.camH === undefined ? 3.15 : p.camH;
    const ly = p.camLookY === undefined ? 2.05 : p.camLookY, la = p.lookAhead === undefined ? 5.2 : p.lookAhead;
    const dist = cd + Math.min(1.8, s.speed * 0.06); const h = ch + Math.min(0.7, s.speed * 0.018);
    const sy = s.y || 0; const altBoost = p.kind !== 'ground' ? Math.min(10, sy * 0.12) : 0;
    outPos.set(s.x - fx * dist, sy + h + altBoost, s.z - fz * dist);
    outLook.set(s.x + fx * (la + s.speed * 0.13), sy + ly, s.z + fz * (la + s.speed * 0.13));
  }
  function updateCamera(dt) {
    const s = car.state;
    if (G.mode === 'menu') {
      // 메뉴 배경: 학교 주변을 높은 각도로 천천히 선회
      const a = 0.35 + Math.sin(G.clock * 0.045) * 0.42;
      // v5: 과도한 항공뷰를 낮춰 실제 동네의 거리감과 건물 높이를 읽기 쉽게 조정
      camPos.set(10 + Math.sin(a) * 158, 72 + Math.sin(G.clock * 0.13) * 3, 5 + Math.cos(a) * 158);
      camLook.set(18, 0, 8);
      camera.position.copy(camPos); camera.lookAt(camLook);
      if (Math.abs(camera.fov - 52) > 0.1) { camera.fov = 48; camera.updateProjectionMatrix(); }
      return;
    }
    if (G.view === 'top') {
      const sy = s.y || 0;
      tmpPos.set(s.x, sy + 235, s.z + 70); tmpLook.set(s.x, sy, s.z - 8);
      const k = 1 - Math.exp(-dt * 5.5);
      camPos.lerp(tmpPos, k); camLook.lerp(tmpLook, k);
      camera.fov += (42 - camera.fov) * k; camera.updateProjectionMatrix();
    } else {
      chaseTarget(tmpPos, tmpLook);
      if (G.introActive) {
        const e = smooth(G.introT / INTRO_DUR);
        camPos.lerpVectors(introPos, tmpPos, e); camLook.lerpVectors(introLook, tmpLook, e);
        camera.fov = lerp(50, 58, e); camera.updateProjectionMatrix();
      } else {
        const kp = 1 - Math.exp(-dt * (G.introActive ? 9 : 5.2)), kl = 1 - Math.exp(-dt * 7.5);
        camPos.lerp(tmpPos, kp); camLook.lerp(tmpLook, kl);
        const targetFov = 57 + clamp(s.speed - 9, 0, 22) * 0.5 + (s.boost ? 4 : 0);
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix();
      }
    }
    camera.position.copy(camPos);
    if (camShake > 0.002) {
      camera.position.x += (Math.random() - 0.5) * camShake; camera.position.y += (Math.random() - 0.5) * camShake;
      camShake *= Math.max(0, 1 - dt * 9);
    }
    camera.lookAt(camLook);
  }

  // ------------------------------------------------------------ 미션 흐름
  const startOverlay = $('startOverlay'), resultOverlay = $('resultOverlay'), hud = $('hud');
  function showOverlay(el) { el.classList.remove('hidden'); }
  function hideOverlay(el) { el.classList.add('hidden'); }

  function startMission() {
    closeVehiclePanel();
    hideOverlay(startOverlay); hideOverlay(resultOverlay); hud.classList.remove('hidden');
    input.ascend = false; input.descend = false; input.brake = false;
    document.body.classList.toggle('airVehicle', car.isAir());
    G.mode = 'mission'; G.cpIndex = 0; G.timeLeft = MISSION_TIME; G.elapsed = 0; G.splits = [];
    G.introActive = true; G.introT = 0; G.curLm = ''; G.curRoad = ''; G.lmCooldown.clear(); G.roadCooldown.clear();
    G.lastCpToast = ''; G.lastLmToast = ''; G.lastRoadToast = '';
    car.reset(START.x, START.z, START.heading_deg * Math.PI / 180);
    camPos.copy(introPos); camLook.copy(introLook);
    updateCheckpointVisuals();
    $('introCaption').classList.add('show');
    $('introSmall').textContent = '→ 첫 체크포인트: 매곡2로 · 신천로 교차로 (약 129m)';
    clearTimeout(startMission._t); startMission._t = setTimeout(() => $('introCaption').classList.remove('show'), INTRO_DUR * 1000);
    updateHud(true);
    onFirstInput();
  }
  function startFree() {
    closeVehiclePanel();
    hideOverlay(startOverlay); hideOverlay(resultOverlay); hud.classList.remove('hidden');
    input.ascend = false; input.descend = false; input.brake = false;
    document.body.classList.toggle('airVehicle', car.isAir());
    G.mode = 'free'; G.cpIndex = 0; G.timeLeft = MISSION_TIME; G.elapsed = 0; G.splits = [];
    G.introActive = false; G.curLm = ''; G.curRoad = '';
    car.reset(START.x, START.z, START.heading_deg * Math.PI / 180);
    chaseTarget(camPos, camLook); camera.position.copy(camPos); camera.lookAt(camLook);
    updateCheckpointVisuals();
    updateHud(true);
    onFirstInput();
  }
  function restartCurrent() {
    if (G.mode === 'menu') return;
    closeVehiclePanel();
    input.ascend = false; input.descend = false; input.brake = false;
    if (G.mode === 'free') { car.reset(START.x, START.z, START.heading_deg * Math.PI / 180); return; }
    startMission();
  }
  function passCheckpoint(cp) {
    G.cpIndex++; G.splits.push(G.elapsed);
    Sound.chime(); car.burstAt(cp.x, 4.8, cp.z);
    G.lastCpToast = `CHECKPOINT ${cp.i}/${cps.length} · ${cp.label}`;
    showToast($('cpToast'), `<b>CHECKPOINT ${cp.i}/${cps.length}</b>${cp.label} · ${fmtClock(G.elapsed)}`, 2600);
    updateCheckpointVisuals();
    if (G.cpIndex >= cps.length) showToast($('lmToast'), '🏁 정문으로! 마지막 체크포인트 완료', 3000);
  }
  function finishMission() {
    G.mode = 'finished';
    const t = G.elapsed;
    let isBest = false;
    if (G.best === null || t < G.best) { G.best = t; isBest = true; try { localStorage.setItem('nd_best_v1', String(t)); } catch (e) {} }
    Sound.finishSound();
    $('resultKicker').textContent = 'MISSION COMPLETE';
    $('resultTitle').textContent = isBest ? '🏆 신기록 완주!' : '🏁 완주!';
    $('resultTime').textContent = fmtTime(t);
    $('resultSub').textContent = `베스트 기록 ${fmtTime(G.best)} · 체크포인트 ${cps.length}/${cps.length}`;
    $('resultSplits').innerHTML = G.splits.map((s, i) => `<span>CP${i + 1} ${fmtTime(s)}</span>`).join('');
    showOverlay(resultOverlay);
    updateCheckpointVisuals();
  }
  function failMission() {
    G.mode = 'failed'; Sound.failSound();
    $('resultKicker').textContent = 'TIME UP';
    $('resultTitle').textContent = '⏰ 시간 초과';
    $('resultTime').textContent = '00:00.0';
    $('resultSub').textContent = `체크포인트 ${G.cpIndex}/${cps.length} 통과 · 다시 도전해 보세요!`;
    $('resultSplits').innerHTML = G.splits.map((s, i) => `<span>CP${i + 1} ${fmtTime(s)}</span>`).join('');
    showOverlay(resultOverlay);
    updateCheckpointVisuals();
  }

  // ------------------------------------------------------------ 버튼
  function toggleGear() {
    if (G.mode !== 'mission' && G.mode !== 'free') return;
    if (car.toggleGear()) updateHud(true);
  }
  function cycleTheme() {
    G.themeIdx = (G.themeIdx + 1) % G.themeOrder.length;
    const name = G.themeOrder[G.themeIdx];
    world.applyTheme(name);
    $('btnTheme').textContent = world.THEMES[name].label;
    if (window.V6 && window.V6.onThemeChanged) window.V6.onThemeChanged(name);
  }
  function setTheme(name) { const i = G.themeOrder.indexOf(name); if (i < 0) return; G.themeIdx = i; world.applyTheme(name); $('btnTheme').textContent = world.THEMES[name].label; if (window.V6 && window.V6.onThemeChanged) window.V6.onThemeChanged(name); }
  function toggleView() {
    G.view = G.view === 'chase' ? 'top' : 'chase';
    $('btnView').textContent = G.view === 'chase' ? '추적' : '탑뷰';
  }
  function toggleSound() {
    onFirstInput();
    const m = Sound.toggleMute();
    $('btnSound').textContent = m ? '🔇' : '🔊';
  }
  $('btnStartMission').addEventListener('click', startMission);
  $('btnStartFree').addEventListener('click', startFree);
  $('btnTheme').addEventListener('click', cycleTheme);
  $('btnView').addEventListener('click', toggleView);
  $('btnSound').addEventListener('click', toggleSound);
  $('btnRestart').addEventListener('click', restartCurrent);
  $('btnRetry').addEventListener('click', startMission);
  $('btnFreeFromResult').addEventListener('click', startFree);
  window.addEventListener('resize', () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  });

  // ------------------------------------------------------------ v4: 탈것 선택 패널 (기본 5 / 고급 8 + 강아지 견종 4)
  const vehicleOverlay = $('vehicleOverlay'), vehGrid = $('vehGrid'), breedBox = $('breedBox'), breedChipsEl = $('breedChips'), vehCurrent = $('vehCurrent');
  function setSysToast(html, ms) { showToast($('sysToast'), html, ms || 1800); }
  function buildBreedChips() {
    if (!breedChipsEl) return;
    breedChipsEl.innerHTML = car.breeds.map((b) => `<button class="breedChip" data-breed="${b.id}" type="button"><span>${b.icon}</span>${b.name}</button>`).join('');
    breedChipsEl.querySelectorAll('.breedChip').forEach((btn) => { btn.addEventListener('click', () => selectDogBreed(btn.dataset.breed)); });
  }
  function renderVehGrid() {
    if (!vehGrid) return;
    const list = car.presets.filter((p) => p.tab === G.vehicleTab);
    vehGrid.innerHTML = list.map((p) => `<button class="vcard${car.state.vehicle === p.id ? ' selected' : ''}" data-vehicle="${p.id}" type="button"><span class="v-ico">${p.icon}</span><span class="v-txt"><b class="v-name">${p.name}</b><em class="v-desc">${p.desc}</em></span><i class="v-check">✓</i></button>`).join('');
    vehGrid.querySelectorAll('.vcard').forEach((btn) => { btn.addEventListener('click', () => selectVehicle(btn.dataset.vehicle)); });
    document.querySelectorAll('.vtab').forEach((t) => t.classList.toggle('active', t.dataset.tab === G.vehicleTab));
    const isWalk = car.state.vehicle === 'walk' && G.vehicleTab === 'basic';
    breedBox.classList.toggle('hidden', !isWalk);
    if (isWalk) breedChipsEl.querySelectorAll('.breedChip').forEach((c) => c.classList.toggle('selected', c.dataset.breed === car.state.dogBreed));
    if (vehCurrent) vehCurrent.textContent = car.activePreset().name;
  }
  function openVehiclePanel(tab) {
    if (G.mode !== 'mission' && G.mode !== 'free') return;
    G.vehicleTab = tab || car.activePreset().tab || 'basic';
    G.vehicleOpen = true;
    document.body.classList.add('vehOpen');
    vehicleOverlay.classList.remove('hidden');
    $('btnGarage').classList.add('on');
    renderVehGrid();
    syncState();
  }
  function closeVehiclePanel() {
    if (!G.vehicleOpen) return;
    G.vehicleOpen = false;
    document.body.classList.remove('vehOpen');
    vehicleOverlay.classList.add('hidden');
    $('btnGarage').classList.remove('on');
    syncState();
  }
  function toggleVehiclePanel() { if (G.vehicleOpen) closeVehiclePanel(); else openVehiclePanel(); }
  function selectVehicle(id) {
    if (!car.setVehicle(id)) return;
    input.ascend = false; input.descend = false; input.brake = false; input.shift = false;
    document.body.classList.toggle('airVehicle', car.isAir());
    renderVehGrid();
    const p = car.activePreset();
    setSysToast(`${p.icon} <b>${p.name}</b> 전환!`, 1700);
    updateHud(true);
    syncState();
    // 도보는 견종 칩을 고를 수 있게 패널 유지, 그 외는 선택 즉시 닫기
    if (id !== 'walk') closeVehiclePanel();
  }
  function selectDogBreed(breedId) {
    if (!car.setDogBreed(breedId)) return;
    breedChipsEl.querySelectorAll('.breedChip').forEach((c) => c.classList.toggle('selected', c.dataset.breed === breedId));
    const b = car.breeds.find((x) => x.id === breedId);
    if (b) setSysToast(`${b.icon} <b>${b.name}</b> 선택!`, 1300);
    if (window.V6 && window.V6.onV5DogBreed) window.V6.onV5DogBreed(breedId);
    syncState();
  }
  buildBreedChips();
  document.querySelectorAll('.vtab').forEach((t) => t.addEventListener('click', () => { G.vehicleTab = t.dataset.tab; renderVehGrid(); }));
  $('btnGarage').addEventListener('click', toggleVehiclePanel);
  $('btnCloseGarage').addEventListener('click', closeVehiclePanel);
  vehicleOverlay.addEventListener('click', (e) => { if (e.target === vehicleOverlay) closeVehiclePanel(); });

  // ------------------------------------------------------------ 상태 훅
  const STATE = {
    ready: false, mode: 'menu', theme: 'sunset', view: 'chase',
    gear: 'D', speed: 0, speed_kmh: 0,
    vehicle: 'car', vehicleName: '승용차', vehicleCategory: 'basic', dogBreed: 'shiba',
    altitude: 0, airborne: false, onGround: true, vy: 0, isAir: false, airMode: 'ground', vehiclesTotal: car.presets.length, vehicleOpen: false,
    car: { x: 0, z: 0, y: 0, altitude: 0, yaw: 0, yaw_deg: 0, speed: 0, speed_ms: 0, speed_kmh: 0, gear: 'D', reversing: false, brakeLight: false, reverseLight: false, airborne: false },
    checkpointsPassed: 0, checkpointsTotal: cps.length,
    nextCheckpoint: null, timeLeft: MISSION_TIME, elapsed: 0,
    collisions: 0, intro: false, frame: 0, simulate_time: 0,
    lastCheckpointToast: '', lastLandmarkToast: '', lastRoadToast: '',
    landmarkCount: landmarks.length, audioReady: false, muted: false,
    photoMode: false, attribution: '',
    world: { roads: DATA.meta.counts.roads, buildings: DATA.meta.counts.buildings, landmarks: DATA.meta.counts.landmarks, trees: world.treeCount, lamps: world.lampCount },
  };
  window.__DRIVER_STATE__ = STATE;

  function syncState() {
    const s = car.state;
    const vF = s.vF || 0;
    STATE.mode = G.mode; STATE.theme = world.getTheme(); STATE.view = G.view;
    STATE.gear = s.gear || 'D';
    STATE.speed = +vF.toFixed(2);
    STATE.speed_kmh = +(vF * 3.6).toFixed(1);
    STATE.vehicle = s.vehicle || 'car'; STATE.vehicleName = car.activePreset().name; STATE.vehicleCategory = car.activePreset().tab;
    STATE.dogBreed = s.dogBreed || 'shiba';
    STATE.altitude = +(s.y || 0).toFixed(2); STATE.airborne = !!s.airborne; STATE.onGround = !s.airborne; STATE.vy = +(s.vy || 0).toFixed(2);
    STATE.isAir = car.isAir(); STATE.airMode = car.kind(); STATE.vehicleOpen = !!G.vehicleOpen;
    STATE.car.x = +s.x.toFixed(2); STATE.car.z = +s.z.toFixed(2); STATE.car.y = +(s.y || 0).toFixed(2); STATE.car.altitude = +(s.y || 0).toFixed(2); STATE.car.airborne = !!s.airborne;
    STATE.car.yaw = +s.yaw.toFixed(4); STATE.car.yaw_deg = +((s.yaw * 180 / Math.PI) % 360).toFixed(1);
    STATE.car.speed = +vF.toFixed(2);
    STATE.car.speed_ms = +vF.toFixed(2); STATE.car.speed_kmh = +(vF * 3.6).toFixed(1);
    STATE.car.gear = STATE.gear; STATE.car.reversing = vF < -0.05;
    STATE.car.brakeLight = !!s.braking; STATE.car.reverseLight = !!s.reverseLights;
    STATE.car.drifting = s.drifting; STATE.car.boost = s.boost;
    STATE.checkpointsPassed = G.cpIndex; STATE.timeLeft = +G.timeLeft.toFixed(2); STATE.elapsed = +G.elapsed.toFixed(2);
    STATE.collisions = s.collisions; STATE.intro = G.introActive; STATE.frame = G.frame; STATE.simulate_time = +G.clock.toFixed(2);
    const tg = currentTarget();
    STATE.nextCheckpoint = { i: tg.i, x: tg.x, z: tg.z, label: tg.label, dist: +Math.hypot(tg.x - s.x, tg.z - s.z).toFixed(1), isFinish: tg.isFinish };
    STATE.lastCheckpointToast = G.lastCpToast; STATE.lastLandmarkToast = G.lastLmToast; STATE.lastRoadToast = G.lastRoadToast;
    STATE.audioReady = Sound.ready; STATE.muted = Sound.isMuted();
    STATE.fov = +camera.fov.toFixed(1);
    STATE.photoMode = !!world.photoMode;
    STATE.attribution = sat.attribution();
    STATE.tiles = sat.snapshot();
  }

  // ------------------------------------------------------------ STEP / DRAW
  const menuInput = { up: false, down: false, left: false, right: false, brake: false, shift: false, ascend: false, descend: false };
  function step(dt) {
    dt = Math.min(dt, 0.05);
    G.clock += dt; G.frame++;
    if (G.introActive) { G.introT += dt; if (G.introT >= INTRO_DUR) { G.introActive = false; $('introCaption').classList.remove('show'); } }
    const inGame = G.mode === 'mission' || G.mode === 'free';
    const inp = inGame ? input : menuInput;
    const hit = car.update(dt, inp, world, { headlight: world.themeData.headlight });
    if (hit) { camShake = 0.4; if (inGame) Sound.thud(); }
    // v4: 공중 탈것 이륙/착륙 안내 토스트
    if (car.state.justTookOff) {
      car.state.justTookOff = false;
      setSysToast(car.kind() === 'heli' ? '🚁 이륙! 상승 <b>E/Space</b> · 하강 <b>Q/C</b>' : '🛫 이륙! 상승 <b>E/Space</b> · 하강 <b>Q/C</b>', 2200);
    }
    if (car.state.justLanded) {
      car.state.justLanded = false;
      setSysToast('🛬 착륙 완료!', 1600);
    }
    if (G.mode === 'mission') {
      G.timeLeft -= dt; G.elapsed += dt;
      if (G.cpIndex < cps.length) {
        const cp = cps[G.cpIndex].cp;
        if (Math.hypot(car.state.x - cp.x, car.state.z - cp.z) < CP_R) passCheckpoint(cp);
      } else if (Math.hypot(car.state.x - FINISH.x, car.state.z - FINISH.z) < FINISH.r) {
        finishMission();
      }
      if (G.mode === 'mission' && G.timeLeft <= 0) failMission();
    }
    // 랜드마크/도로 토스트
    G.lmTick -= dt; if (G.lmTick <= 0) { G.lmTick = 0.2; checkLandmarks(); }
    G.roadTick -= dt; if (G.roadTick <= 0) { G.roadTick = 0.4; checkRoadName(); }
    // 체크포인트 링 애니
    if (G.mode === 'mission') {
      for (let i = 0; i < cps.length; i++) {
        const v = cps[i];
        v.ring.rotation.z += dt * (i === G.cpIndex ? 1.6 : 0.4);
        if (i === G.cpIndex) { const k = 1 + Math.sin(G.clock * 4.2) * 0.05; v.ring.scale.set(k, k, 1); }
      }
      finishGrp.children[0].rotation.z += dt * 1.6;
    }
    // 카메라/월드/오디오
    updateCamera(dt);
    world.update(dt, G.clock, { x: car.state.x, z: car.state.z });
    // 실사 위성 타일 스트리밍(초점 주변 LOD)
    sat.update(G.mode === 'menu' ? { x: 18, z: 8 } : { x: car.state.x, z: car.state.z },
      G.mode === 'menu' ? 'menu' : (G.view === 'top' ? 'top' : 'chase'));
    // 인트로: 차 위에 첫 체크포인트 방향을 가리키는 3D 화살표
    if (G.introActive && G.mode === 'mission') {
      const tg = currentTarget();
      const dx = tg.x - car.state.x, dz = tg.z - car.state.z, dl = Math.hypot(dx, dz) || 1;
      introArrow.visible = true;
      introArrow.position.set(car.state.x, 7.2 + Math.sin(G.clock * 5) * 0.5, car.state.z);
      introArrow.rotation.y = Math.atan2(dx / dl, dz / dl);
      const sc = 1 + Math.sin(G.clock * 6) * 0.08; introArrow.scale.set(sc, sc, sc);
    } else introArrow.visible = false;
    Sound.setEngine(clamp(car.state.speed / 33, 0, 1), car.state.throttle, car.state.boost, inGame);
    syncState();
    if (window.V6 && window.V6.tick) {
      try { window.V6.tick(dt); } catch (err) { if (!step._v6err) { step._v6err = true; console.error('v6 tick failed', err); } }
    }
  }

  function draw() {
    renderer.render(scene, camera);
    if (G.mode !== 'menu') drawMinimap();
    updateHud();
  }

  // ------------------------------------------------------------ 메인 루프
  let last = performance.now(), rafId = 0, paused = false;
  function loop(now) {
    rafId = requestAnimationFrame(loop);
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
    if (paused) return;
    step(dt);
    draw();
  }
  // WebGL 컨텍스트 유실(모바일 백그라운드 등) → 복구 시 텍스처·환경맵 재업로드
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); }, false);
  canvas.addEventListener('webglcontextrestored', () => {
    try {
      scene.traverse((o) => {
        const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        for (const m of mats) {
          for (const k in m) { const v = m[k]; if (v && v.isTexture) v.needsUpdate = true; }
          m.needsUpdate = true;
        }
      });
      if (world.sun.shadow.map) { world.sun.shadow.map.dispose(); world.sun.shadow.map = null; }
      const t = world.rebuildEnv();
      car.setEnv(t);
      world.applyTheme(world.getTheme());
      last = performance.now();
    } catch (err) { /* ignore */ }
  }, false);
  // 초기 화면(메뉴): 차량은 정문에 대기
  car.reset(START.x, START.z, START.heading_deg * Math.PI / 180);
  sat.update({ x: 18, z: 8 }, 'menu');
  updateAttribution();
  camPos.set(10 + Math.sin(0.35) * 185, 92, 5 + Math.cos(0.35) * 185); camLook.set(18, 0, 8);
  updateCheckpointVisuals();
  window.addEventListener('resize', () => { /* handled above */ });
  syncState();
  // ------------------------------------------------------------ v6 통합 훅 (최소 연결)
  try {
    if (window.V6 && window.V6.init) {
      window.V6.init({
        car, world, scene, camera, renderer, THREE, DATA, G,
        startFree, startMission,
        setVehicle: (id) => selectVehicle(id),
        closeVehiclePanel: () => closeVehiclePanel(),
        syncThemeUi: (name) => {
          const i = G.themeOrder.indexOf(name); if (i >= 0) G.themeIdx = i;
          const b = $('btnTheme'); if (b) b.textContent = (world.THEMES[name] || {}).label || name;
        },
      });
    }
  } catch (err) { console.error('v6 init failed', err); }
  STATE.ready = true;
  rafId = requestAnimationFrame(loop);

  // ------------------------------------------------------------ 디버그/검수 훅
  window.__DRIVER_DEBUG__ = {
    step: (dt) => step(dt),    setPaused: (v) => { paused = !!v; last = performance.now(); },
    advance: (seconds, render) => { let left = Math.max(0, seconds); let n = 0; while (left > 1e-6 && n < 20000) { const d = Math.min(1 / 60, left); step(d); left -= d; n++; } if (render !== false) draw(); syncState(); return JSON.parse(JSON.stringify(STATE)); },
    draw: () => draw(),
    setPose: (x, z, yawDeg) => { car.reset(x, z, (yawDeg || 0) * Math.PI / 180); G.introActive = false; $('introCaption').classList.remove('show'); chaseTarget(camPos, camLook); syncState(); },
    setInput: (obj) => { for (const k in input) if (k in obj) input[k] = !!obj[k]; },
    clearInput: () => { for (const k in input) input[k] = false; },
    toggleGear: () => car.toggleGear(), setGear: (m) => car.setGear(m), satellite: () => sat,
    startMission, startFree, restartCurrent, cycleTheme, setTheme, toggleView, toggleSound, finishMission, failMission,
    setVehicle: (id) => { selectVehicle(id); return car.state.vehicle; },
    setDogBreed: (id) => { selectDogBreed(id); return car.state.dogBreed; },
    openVehiclePanel: (tab) => openVehiclePanel(tab), closeVehiclePanel: () => closeVehiclePanel(),
    vehicleDebug: () => car.debugInfo(), vehicleSizes: () => car.debugSizes(), activePreset: () => JSON.parse(JSON.stringify(car.activePreset())),
    renderer: () => renderer, scene: () => scene, camera: () => camera, world: () => world, car: () => car,
  };
  } // __boot
  __boot().catch((err) => { console.error('boot failed', err); try { window.__DRIVER_STATE__ = window.__DRIVER_STATE__ || {}; window.__DRIVER_BOOT_ERROR__ = String(err && err.stack || err); } catch (e) {} });
})();
