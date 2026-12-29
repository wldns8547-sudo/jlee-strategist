/* ==========================================================================
 * 멍멍골목 v7 — game.js (보행 코어 · 주인 + 강아지 산책)
 *  · 중산초등학교 정문(실제 OSM gate 좌표)에서 주인 + 대표 강아지가 바로 등장
 *  · 데스크톱: 방향키 / WASD 이동 + Shift(뛰기) · 모바일: ◀ ▶ 회전 + 걷기 + 뛰기 버튼(홀드/멀티터치)
 *    (카메라 기준 이동: 화면 위 = 앞, 캐릭터는 이동 방향으로 부드럽게 회전)
 *  · 카메라: 평상시 캐릭터 추적(체이스) / V 로 탑뷰 전환, 메뉴(온보딩) 중에는 정문 앞 선회
 *  · 월드: World.build(scene, renderer, DATA) — 실제 OSM 도로·건물·실측 간판
 *  · 미니맵 · 랜드마크/도로명 토스트 · 가벼운 WebAudio(앰비언트 효과음)
 *  · window.V6.init(hooks) / V6.tick(dt) / V6.onThemeChanged(name) 훅 연결
 *  · window.V7Game: getWalker / getState / startWalk / restart / setPose / step / advance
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
    const PI = Math.PI;

    // ------------------------------------------------------------ 렌더러 (ACESFilmic · 파스텔 톤)
    const canvas = $('game');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.3, 4200);

    // ------------------------------------------------------------ 월드 (실제 OSM 동네 + 실측 간판)
    const world = World.build(scene, renderer, DATA);
    world.setCamera(camera);
    // 타요풍 화사한 조명: 하늘 #E8F6FF / 지면 #F3E2C7 반구광 + 따뜻한 방향광
    function tunePastelLighting() {
      try {
        if (world.hemi && world.hemi.color) { world.hemi.color.set('#E8F6FF'); if (world.hemi.groundColor) world.hemi.groundColor.set('#F3E2C7'); }
        if (world.sun && world.sun.color) world.sun.color.set('#FFF3DD');
      } catch (e) {}
    }
    tunePastelLighting();

    let attribStr = '';
    function updateAttribution() {
      const el = $('attribution'); if (!el) return;
      const txt = '© OpenStreetMap contributors · 벡터 도로·건물 · 실측 상호 데이터';
      if (txt === attribStr) return;
      attribStr = txt; el.textContent = txt;
      el.title = '절차적 벡터 도로·건물 — © OpenStreetMap contributors (ODbL 1.0)';
    }

    // ------------------------------------------------------------ 보행 스폰: 중산초등학교 정문 앞 (차도 아님)
    const SPAWN = {
      x: (DATA.school && DATA.school.gate) ? DATA.school.gate[0] : DATA.route.start.x,
      z: (DATA.school && DATA.school.gate) ? DATA.school.gate[1] : DATA.route.start.z,
      yaw: PI / 2 // 동쪽(도로·마을 방향)을 바라봄
    };
    const WALK_SPEED = 2.6;   // m/s
    const RUN_SPEED = 4.6;    // m/s
    const turnSpeed = 9.5;
    const walker = { x: SPAWN.x, z: SPAWN.z, yaw: SPAWN.yaw, speed: 0, targetSpeed: 0, running: false, moving: false, walkPhase: 0, strideAcc: 0 };

    // ------------------------------------------------------------ 상태
    const G = {
      mode: 'menu', // menu(온보딩) | walk
      view: 'chase', themeIdx: 0, themeOrder: ['day', 'sunset', 'night'],
      clock: 0, frame: 0, hudTick: 0, lmTick: 0, roadTick: 0,
      lmCooldown: new Map(), roadCooldown: new Map(), curLm: '', curRoad: '',
      lastLmToast: '', lastRoadToast: ''
    };
    G.themeIdx = G.themeOrder.indexOf(world.getTheme ? world.getTheme() : 'day');
    if (G.themeIdx < 0) G.themeIdx = 0;

    // ------------------------------------------------------------ 입력 (키보드 + 모바일 ◀▶/걷기/뛰기 버튼)
    const input = { kx: 0, kz: 0, run: false, joyX: 0, joyY: 0, joyActive: false };
    const BTN_TURN_SPEED = 2.5; // rad/s — ◀ ▶ 버튼 회전 속도
    const btnHeld = { left: 0, right: 0, walk: 0, run: 0 }; // 누르고 있는 포인터 수(멀티터치)
    const btnPtrs = new Map(); // pointerId → action
    const keys = new Set();
    function refreshKeys() {
      const up = keys.has('ArrowUp') || keys.has('KeyW');
      const down = keys.has('ArrowDown') || keys.has('KeyS');
      const left = keys.has('ArrowLeft') || keys.has('KeyA');
      const right = keys.has('ArrowRight') || keys.has('KeyD');
      input.kz = (up ? 1 : 0) - (down ? 1 : 0);
      input.kx = (right ? 1 : 0) - (left ? 1 : 0);
      input.run = keys.has('ShiftLeft') || keys.has('ShiftRight') || !!input.runHold;
    }
    let kickAudio = false;
    function onFirstInput() { if (!kickAudio) { kickAudio = true; } Sound.init(); Sound.resume(); }
    const MOVE_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight'];
    window.addEventListener('keydown', (e) => {
      const tg = e.target && e.target.tagName;
      if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || (e.target && e.target.isContentEditable)) return;
      onFirstInput();
      if (MOVE_KEYS.indexOf(e.code) >= 0) { keys.add(e.code); refreshKeys(); e.preventDefault(); return; }
      if (e.repeat) return;
      if (e.code === 'Escape') { if (window.V6 && window.V6.closePanel) window.V6.closePanel(); }
      else if (e.code === 'Backspace') { e.preventDefault(); restartWalk(); }
      else if (e.code === 'KeyV') toggleView();
      else if (e.code === 'KeyT') cycleTheme();
      else if (e.code === 'KeyM') toggleSound();
      else if (e.code === 'KeyE') { if (window.V6 && window.V6.quickAction) window.V6.quickAction('poop'); }
      else if (e.code === 'KeyF') { if (window.V6 && window.V6.quickAction) window.V6.quickAction('pet'); }
      else if (e.code === 'Enter' && G.mode === 'menu') { const b = $('btnStartWalk'); if (b && b.click) b.click(); else startWalk(); }
    });
    window.addEventListener('keyup', (e) => {
      if (MOVE_KEYS.indexOf(e.code) >= 0) { keys.delete(e.code); refreshKeys(); e.preventDefault(); }
    });
    function releaseAllMoveButtons() {
      btnPtrs.clear();
      btnHeld.left = 0; btnHeld.right = 0; btnHeld.walk = 0; btnHeld.run = 0;
      document.querySelectorAll('#v7MovePad .v7move-btn.on').forEach((b) => b.classList.remove('on'));
    }
    window.addEventListener('blur', () => { keys.clear(); input.runHold = false; refreshKeys(); input.joyActive = false; input.joyX = 0; input.joyY = 0; releaseAllMoveButtons(); });

    // 터치 기기 판별
    if (window.matchMedia && (window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0)) document.body.classList.add('touch');

    // 모바일 이동 버튼: ◀(왼쪽 회전) · ▶(오른쪽 회전) · 걷기(전진) · 뛰기(빠른 전진)
    //  · 누르고 있는 동안만 동작(pointerdown→true, pointerup/cancel→false) · 버튼별 독립 추적 = 멀티터치(예: ▶ + 걷기 동시)
    const moveBtnEls = document.querySelectorAll('#v7MovePad .v7move-btn[data-move]');
    function syncBtnClass(action) {
      const el = document.querySelector('#v7MovePad .v7move-btn[data-move="' + action + '"]');
      if (el) el.classList.toggle('on', btnHeld[action] > 0);
    }
    function moveBtnDown(action, e) {
      if (btnPtrs.has(e.pointerId)) return;
      e.preventDefault(); onFirstInput();
      btnPtrs.set(e.pointerId, action);
      btnHeld[action] = (btnHeld[action] || 0) + 1;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}
      syncBtnClass(action);
    }
    function moveBtnUp(e) {
      const action = btnPtrs.get(e.pointerId);
      if (!action) return;
      btnPtrs.delete(e.pointerId);
      btnHeld[action] = Math.max(0, (btnHeld[action] || 1) - 1);
      syncBtnClass(action);
    }
    moveBtnEls.forEach((el) => {
      const action = el.getAttribute('data-move');
      el.addEventListener('pointerdown', (e) => moveBtnDown(action, e));
      el.addEventListener('pointerup', moveBtnUp);
      el.addEventListener('pointercancel', moveBtnUp);
      el.addEventListener('lostpointercapture', moveBtnUp);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    });

    // ------------------------------------------------------------ 오디오 (WebAudio · 가벼운 효과음)
    const Sound = (function () {
      let ctx = null, master = null, muted = false;
      function init() {
        if (ctx) return;
        try {
          const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
          ctx = new AC();
          master = ctx.createGain(); master.gain.value = muted ? 0 : 0.45; master.connect(ctx.destination);
        } catch (e) { ctx = null; }
      }
      function resume() { try { if (ctx && ctx.state === 'suspended') ctx.resume(); } catch (e) {} }
      function beep(freq, t0, dur, type, vol) {
        if (!ctx) return;
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type || 'sine'; o.frequency.value = freq;
        const t = ctx.currentTime + t0;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol || 0.14, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
      }
      function chime() { beep(880, 0, 0.15); beep(1174.7, 0.07, 0.18); beep(1568, 0.14, 0.3); }
      function bark() { beep(420, 0, 0.07, 'triangle', 0.12); beep(330, 0.08, 0.1, 'triangle', 0.1); }
      function pop() { beep(660, 0, 0.08, 'sine', 0.1); }
      function toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.45; return muted; }
      return { init, resume, chime, bark, pop, toggleMute, isMuted: () => muted, get ready() { return !!ctx; } };
    })();

    // ------------------------------------------------------------ 미니맵
    const MAP_R = 720, MAP_S = 1024, MAP_K = MAP_S / (2 * MAP_R);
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
      c.fillStyle = 'rgba(255,159,28,0.22)'; c.strokeStyle = '#ffb347'; c.lineWidth = 2.5;
      c.beginPath(); DATA.school.polygon.forEach((p, i) => { const q = T(p[0], p[1]); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.closePath(); c.fill(); c.stroke();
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
      // 횡단보도 점 (실제 OSM crossings) — 안전 횡단 위치 안내
      c.fillStyle = 'rgba(255,255,255,0.72)';
      for (const cr of DATA.crossings) { const q = T(cr[0], cr[1]); c.fillRect(q[0] - 1.5, q[1] - 1.5, 3, 3); }
      c.fillStyle = 'rgba(255,255,255,0.55)';
      for (const s of DATA.signals) { const q = T(s[0], s[1]); c.beginPath(); c.arc(q[0], q[1], 2.4, 0, 6.283); c.fill(); }
    })();
    const mm = $('minimap');
    const mmx = mm ? mm.getContext('2d') : null;
    const MM_SIZE = mm ? mm.width : 392;
    const stateForHud = { nextSpot: null, score: 0, combo: 0 };
    function drawMinimap() {
      if (!mmx) return;
      const halfM = 150;
      const srcHalf = halfM * MAP_K;
      const sx = (walker.x + MAP_R) * MAP_K - srcHalf, sy = (walker.z + MAP_R) * MAP_K - srcHalf;
      mmx.clearRect(0, 0, MM_SIZE, MM_SIZE);
      try { mmx.drawImage(mapBase, sx, sy, srcHalf * 2, srcHalf * 2, 0, 0, MM_SIZE, MM_SIZE); } catch (e) {}
      const px = MM_SIZE / (2 * halfM);
      const W2M = (x, z) => [(x - walker.x) * px + MM_SIZE / 2, (z - walker.z) * px + MM_SIZE / 2];
      // 다음 산책 스팟
      const sp = stateForHud.nextSpot;
      if (sp) {
        const q = W2M(sp.x, sp.z);
        if (q[0] > -20 && q[0] < MM_SIZE + 20 && q[1] > -20 && q[1] < MM_SIZE + 20) {
          mmx.beginPath(); mmx.arc(q[0], q[1], 10 + Math.sin(G.clock * 5) * 2.5, 0, 6.283);
          mmx.fillStyle = '#ffd166'; mmx.fill();
          mmx.lineWidth = 3; mmx.strokeStyle = 'rgba(255,209,102,0.5)'; mmx.stroke();
        }
      }
      // 횡단보도(실제 OSM 122곳) — 미니맵에 시안/흰색 줄무늬 표시
      const cws = window.V7_CROSSWALKS;
      if (cws && cws.length) {
        for (let i = 0; i < cws.length; i++) {
          const cw = cws[i];
          const q = W2M(cw.x, cw.z);
          const rr = Math.max(cw.halfLen, cw.halfAcross) * px + 4;
          if (q[0] < -rr || q[0] > MM_SIZE + rr || q[1] < -rr || q[1] > MM_SIZE + rr) continue;
          mmx.save();
          mmx.translate(q[0], q[1]);
          mmx.transform(cw.tx, cw.tz, cw.nx, cw.nz, 0, 0); // 로컬 (u=진행방향, v=도로폭) → 미니맵(x,z)
          const hx = Math.max(4.5, cw.halfLen * px), hy = Math.max(4.5, cw.halfAcross * px);
          mmx.fillStyle = '#0a2c3c'; mmx.fillRect(-hx - 1.5, -hy - 1.5, hx * 2 + 3, hy * 2 + 3);
          mmx.fillStyle = '#7df9ff'; mmx.fillRect(-hx, -hy, hx * 2, hy * 2);
          mmx.fillStyle = '#ffffff';
          const bars = 3, bh = Math.max(1.6, (hy * 2) / (bars * 2.2));
          for (let s = 0; s < bars; s++) {
            const yy = -hy + ((s + 0.5) / bars) * hy * 2;
            mmx.fillRect(-hx, yy - bh / 2, hx * 2, bh);
          }
          mmx.lineWidth = 1.4; mmx.strokeStyle = '#ffffff'; mmx.strokeRect(-hx - 1.5, -hy - 1.5, hx * 2 + 3, hy * 2 + 3);
          mmx.restore();
        }
      }
      // 주인 화살표
      mmx.save(); mmx.translate(MM_SIZE / 2, MM_SIZE / 2); mmx.rotate(walker.yaw);
      mmx.beginPath(); mmx.moveTo(0, -17); mmx.lineTo(12, 13); mmx.lineTo(0, 7); mmx.lineTo(-12, 13); mmx.closePath();
      mmx.fillStyle = '#ff8a3d'; mmx.fill(); mmx.lineWidth = 3; mmx.strokeStyle = '#fff'; mmx.stroke();
      mmx.restore();
      mmx.fillStyle = 'rgba(255,255,255,0.6)'; mmx.font = 'bold 16px Pretendard, sans-serif'; mmx.textAlign = 'center'; mmx.fillText('N', MM_SIZE - 22, 24);
    }

    // ------------------------------------------------------------ 토스트
    const toastTimers = {};
    function showToast(el, html, ms) {
      if (!el) return;
      el.innerHTML = html; el.classList.add('show');
      clearTimeout(toastTimers[el.id]); toastTimers[el.id] = setTimeout(() => el.classList.remove('show'), ms || 2600);
    }
    const KIND_ICON = { school: '🏫', park: '🌳', playground: '🛝', pitch: '⚽', wood: '🌲', library: '📚', convenience: '🏪', cafe: '☕', restaurant: '🍽', bank: '🏦', bakery: '🥐', fast_food: '🍔', place_of_worship: '⛪', pharmacy: '💊', post_office: '📮', kindergarten: '🧸', apartments: '🏢', commercial: '🏬', public: '🏛', dentist: '🦷', doctors: '🩺', fuel: '⛽', books: '📖', sauna: '🧖', golf_course: '⛳' };
    const landmarks = DATA.landmarks || [];
    function checkLandmarks() {
      let best = null, bestR = 1e9;
      for (const lm of landmarks) {
        const d = Math.hypot(walker.x - lm.x, walker.z - lm.z);
        if (d <= lm.r && lm.r < bestR) { best = lm; bestR = lm.r; }
      }
      if (!best) { G.curLm = ''; return; }
      if (best.name === G.curLm) return;
      G.curLm = best.name;
      const last = G.lmCooldown.get(best.name) || -1e9;
      if (G.clock - last < 35) return;
      G.lmCooldown.set(best.name, G.clock);
      G.lastLmToast = best.name;
      showToast($('lmToast'), (KIND_ICON[best.kind] || '📍') + ' ' + best.name, 2800);
    }
    function nearestRoadName() {
      let best = null, bestD = 1e9;
      for (const r of world.driveRoads) {
        if (!r.name) continue;
        for (let i = 0; i < r.pts.length - 1; i++) {
          const a = r.pts[i], b = r.pts[i + 1];
          const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz; if (l2 < 1) continue;
          let t = ((walker.x - a[0]) * dx + (walker.z - a[1]) * dz) / l2; t = clamp(t, 0, 1);
          const d = Math.hypot(walker.x - (a[0] + dx * t), walker.z - (a[1] + dz * t));
          if (d < r.w / 2 + 3 && d < bestD) { bestD = d; best = r.name; }
        }
      }
      return best;
    }
    function checkRoadName() {
      if (walker.speed < 1.1) return;
      const name = nearestRoadName(); if (!name) return;
      if (name === G.curRoad) return;
      G.curRoad = name;
      const last = G.roadCooldown.get(name) || -1e9;
      if (G.clock - last < 22) return;
      G.roadCooldown.set(name, G.clock);
      G.lastRoadToast = name;
      showToast($('roadToast'), name, 2200);
    }

    // ------------------------------------------------------------ 카메라
    const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmpPos = new THREE.Vector3(), tmpLook = new THREE.Vector3();
    let camYaw = walker.yaw;
    const introPos = new THREE.Vector3(), introLook = new THREE.Vector3();
    function lerpAngle(a, b, t) {
      let d = b - a;
      while (d > PI) d -= PI * 2;
      while (d < -PI) d += PI * 2;
      return a + d * t;
    }
    function chaseTarget(outPos, outLook) {
      const fx = Math.sin(camYaw), fz = -Math.cos(camYaw);
      const dist = 6.4 + (walker.running ? 0.9 : 0) + Math.min(0.6, walker.speed * 0.1);
      const h = 3.05 + (G.view === 'top' ? 12 : 0);
      outPos.set(walker.x - fx * dist, h, walker.z - fz * dist);
      outLook.set(walker.x + fx * 2.2, 1.15, walker.z + fz * 2.2);
    }
    function updateCamera(dt) {
      if (G.mode === 'menu') {
        // 온보딩: 정문에 서 있는 주인 + 강아지를 3/4 각도로 천천히 선회하며 보여준다
        const a = 0.55 + Math.sin(G.clock * 0.18) * 0.5;
        introPos.set(walker.x + Math.sin(a) * 6.8, 3.15 + Math.sin(G.clock * 0.4) * 0.2, walker.z + Math.cos(a) * 6.8);
        introLook.set(walker.x, 1.05, walker.z);
        camPos.lerp(introPos, 1 - Math.exp(-dt * 2.2));
        camLook.lerp(introLook, 1 - Math.exp(-dt * 3.0));
        camera.position.copy(camPos); camera.lookAt(camLook);
        if (Math.abs(camera.fov - 46) > 0.2) { camera.fov = 46; camera.updateProjectionMatrix(); }
        return;
      }
      if (G.view === 'top') {
        tmpPos.set(walker.x, 62, walker.z + 26); tmpLook.set(walker.x, 0, walker.z);
        const k = 1 - Math.exp(-dt * 5);
        camPos.lerp(tmpPos, k); camLook.lerp(tmpLook, k);
        camera.fov += (40 - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix();
      } else {
        chaseTarget(tmpPos, tmpLook);
        const kp = 1 - Math.exp(-dt * 6.0), kl = 1 - Math.exp(-dt * 8.5);
        camPos.lerp(tmpPos, kp); camLook.lerp(tmpLook, kl);
        const targetFov = 52 + (walker.running ? 5 : 0);
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix();
      }
      camera.position.copy(camPos);
      camera.lookAt(camLook);
    }

    // ------------------------------------------------------------ 시작 / 재시작 / 테마 / 시점 / 소리
    const startOverlay = $('startOverlay'), hud = $('hud');
    function hideOverlay(el) { if (el) el.classList.add('hidden'); }
    function startWalk() {
      hideOverlay(startOverlay);
      if (hud) hud.classList.remove('hidden');
      G.mode = 'walk';
      camYaw = walker.yaw;
      chaseTarget(camPos, camLook); camera.position.copy(camPos); camera.lookAt(camLook);
      onFirstInput();
    }
    function restartWalk() {
      if (G.mode === 'menu') return;
      walker.x = SPAWN.x; walker.z = SPAWN.z; walker.yaw = SPAWN.yaw; walker.speed = 0; walker.targetSpeed = 0;
      camYaw = walker.yaw; chaseTarget(camPos, camLook);
      if (window.V6 && window.V6.onRespawn) { try { window.V6.onRespawn(); } catch (e) {} }
      showToast($('sysToast'), '↻ 중산초 정문으로 돌아왔어요', 1600);
    }
    function cycleTheme() {
      G.themeIdx = (G.themeIdx + 1) % G.themeOrder.length;
      const name = G.themeOrder[G.themeIdx];
      if (window.V6 && window.V6.onThemeChanged) window.V6.onThemeChanged(name);
      else { world.applyTheme(name); const b = $('btnTheme'); if (b) b.textContent = (world.THEMES[name] || {}).label || name; }
      tunePastelLighting();
    }
    function setTheme(name) {
      const i = G.themeOrder.indexOf(name); if (i < 0) return;
      G.themeIdx = i;
      if (window.V6 && window.V6.onThemeChanged) window.V6.onThemeChanged(name);
      else { world.applyTheme(name); const b = $('btnTheme'); if (b) b.textContent = (world.THEMES[name] || {}).label || name; }
      tunePastelLighting();
    }
    function toggleView() {
      G.view = G.view === 'chase' ? 'top' : 'chase';
      const b = $('btnView'); if (b) b.textContent = G.view === 'chase' ? '추적' : '탑뷰';
    }
    function toggleSound() {
      onFirstInput();
      const m = Sound.toggleMute();
      const b = $('btnSound'); if (b) b.textContent = m ? '🔇' : '🔊';
    }
    const bind = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
    bind('btnTheme', cycleTheme);
    bind('btnView', toggleView);
    bind('btnSound', toggleSound);
    bind('btnRestart', restartWalk);
    window.addEventListener('resize', () => {
      renderer.setSize(window.innerWidth, window.innerHeight);
      camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
    });

    // ------------------------------------------------------------ 상태 스냅샷 (검수/디버그)
    const STATE = {
      ready: false, mode: 'menu', theme: 'day', view: 'chase',
      x: SPAWN.x, z: SPAWN.z, yaw: SPAWN.yaw, speed: 0, running: false, moving: false, walkPhase: 0,
      walkSeconds: 0, distance: 0, landmarks: landmarks.length, frame: 0, clock: 0,
      lastLandmarkToast: '', lastRoadToast: '', audioReady: false, muted: false,
      world: { roads: DATA.meta.counts.roads, buildings: DATA.meta.counts.buildings, landmarks: DATA.meta.counts.landmarks, trees: world.treeCount, lamps: world.lampCount }
    };
    window.__ALLEY_STATE__ = STATE;
    function syncState() {
      STATE.mode = G.mode; STATE.theme = world.getTheme(); STATE.view = G.view;
      STATE.x = +walker.x.toFixed(2); STATE.z = +walker.z.toFixed(2); STATE.yaw = +walker.yaw.toFixed(4);
      STATE.speed = +walker.speed.toFixed(2); STATE.running = !!walker.running; STATE.moving = !!walker.moving; STATE.walkPhase = +walker.walkPhase.toFixed(2);
      STATE.frame = G.frame; STATE.clock = +G.clock.toFixed(2);
      STATE.lastLandmarkToast = G.lastLmToast; STATE.lastRoadToast = G.lastRoadToast;
      STATE.audioReady = Sound.ready; STATE.muted = Sound.isMuted();
      if (window.V6 && window.V6.getState) STATE.v6 = window.V6.getState();
    }

    // ------------------------------------------------------------ STEP
    function step(dt) {
      dt = Math.min(dt, 0.05);
      G.clock += dt; G.frame++;
      const inGame = G.mode === 'walk';

      // 이동 입력: 모바일 ◀▶/걷기/뛰기 버튼(홀드) 우선, 없으면 키보드(방향키/WASD)
      const btnTurn = inGame ? (btnHeld.right > 0 ? 1 : 0) - (btnHeld.left > 0 ? 1 : 0) : 0;
      const btnRunHold = inGame && btnHeld.run > 0;
      const btnWalkHold = inGame && btnHeld.walk > 0;
      const btnForward = btnRunHold || btnWalkHold;
      const btnMode = btnTurn !== 0 || btnForward;
      let running = false;
      let turningBtn = false;
      if (btnMode) {
        // 버튼식 조작: 제자리 회전(◀/▶) + 바라보는 방향으로 전진(걷기/뛰기)
        if (btnTurn !== 0) {
          walker.yaw += btnTurn * BTN_TURN_SPEED * dt;
          while (walker.yaw > PI) { walker.yaw -= PI * 2; }
          while (walker.yaw < -PI) { walker.yaw += PI * 2; }
          turningBtn = true;
        }
        if (btnForward) {
          running = btnRunHold;
          walker.targetSpeed = running ? RUN_SPEED : WALK_SPEED;
          walker.moving = true;
        } else {
          walker.targetSpeed = 0; walker.moving = false;
        }
      } else {
        let mx = input.kx, mz = input.kz;
        const mag = Math.hypot(mx, mz);
        if (mag > 1) { mx /= mag; mz /= mag; }
        running = !!input.run && mag > 0.1;
        if (inGame && mag > 0.08) {
          // 카메라 기준 이동: 화면 위 = 카메라 정면
          const fx = Math.sin(camYaw), fz = -Math.cos(camYaw);
          const rx = Math.cos(camYaw), rz = Math.sin(camYaw);
          const wx = fx * mz + rx * mx, wz = fz * mz + rz * mx;
          const wl = Math.hypot(wx, wz) || 1;
          const targetYaw = Math.atan2(wx / wl, -wz / wl);
          walker.yaw = lerpAngle(walker.yaw, targetYaw, 1 - Math.exp(-dt * turnSpeed));
          walker.targetSpeed = (running ? RUN_SPEED : WALK_SPEED) * Math.min(1, mag * 1.15);
          walker.moving = true;
        } else {
          walker.targetSpeed = 0; walker.moving = false;
        }
      }
      walker.running = running && walker.moving;
      walker.turning = turningBtn;
      const accel = walker.targetSpeed > walker.speed ? 11 : 14;
      if (walker.speed < walker.targetSpeed) walker.speed = Math.min(walker.targetSpeed, walker.speed + accel * dt);
      else walker.speed = Math.max(walker.targetSpeed, walker.speed - accel * dt);

      if (walker.speed > 0.001 && inGame) {
        const fx = Math.sin(walker.yaw), fz = -Math.cos(walker.yaw);
        const stepLen = walker.speed * dt;
        let nx = walker.x + fx * stepLen, nz = walker.z + fz * stepLen;
        const blocked = (x, z) => world.inBuilding ? world.inBuilding(x, z, 0.35) : false;
        if (!blocked(nx, nz)) { walker.x = nx; walker.z = nz; }
        else if (!blocked(nx, walker.z)) { walker.x = nx; }
        else if (!blocked(walker.x, nz)) { walker.z = nz; }
        else { walker.speed = 0; }
        // 동네 경계(반경 800m) 소프트 클램프
        const rr = Math.hypot(walker.x, walker.z);
        if (rr > 800) { walker.x *= 800 / rr; walker.z *= 800 / rr; }
        walker.walkPhase += stepLen * 1.02;
        walker.strideAcc += stepLen;
        // 카메라는 캐릭터 뒤를 천천히 따라 돈다
        if (G.view === 'chase') camYaw = lerpAngle(camYaw, walker.yaw, 1 - Math.exp(-dt * 2.8));
      } else if (turningBtn && inGame) {
        // 제자리 회전(◀/▶) 중에도 추적 카메라가 함께 돈다
        if (G.view === 'chase') camYaw = lerpAngle(camYaw, walker.yaw, 1 - Math.exp(-dt * 4.2));
      }
      // 온보딩(메뉴) 중에도 정문에 서 있는 주인·강아지가 보이도록 추적 카메라 유지
      if (G.mode === 'menu') camYaw = lerpAngle(camYaw, SPAWN.yaw + 0.6, 1 - Math.exp(-dt * 1.5));

      updateCamera(dt);
      world.update(dt, G.clock, { x: walker.x, z: walker.z });

      // 랜드마크/도로명 토스트
      G.lmTick -= dt; if (G.lmTick <= 0) { G.lmTick = 0.25; checkLandmarks(); }
      G.roadTick -= dt; if (G.roadTick <= 0) { G.roadTick = 0.4; checkRoadName(); }

      syncState();
      if (window.V6 && window.V6.tick) {
        try { window.V6.tick(dt); } catch (err) { if (!step._v6err) { step._v6err = true; console.error('v7 tick failed', err); } }
      }
    }

    function draw() {
      renderer.render(scene, camera);
      updateHud();
      if (G.mode === 'walk') drawMinimap();
    }
    function updateHud() {
      const elDist = $('v7SpotDist'), elArrow = document.querySelector ? null : null;
      if (elDist) {
        const sp = stateForHud.nextSpot;
        if (sp && G.mode === 'walk') {
          const d = Math.hypot(sp.x - walker.x, sp.z - walker.z);
          elDist.textContent = d > 1000 ? (d / 1000).toFixed(1) + 'km' : Math.round(d) + 'm';
        } else elDist.textContent = '--';
      }
    }

    // ------------------------------------------------------------ 메인 루프
    let last = performance.now(), paused = false;
    function loop(now) {
      requestAnimationFrame(loop);
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
      if (paused) return;
      step(dt);
      draw();
    }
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
        if (world.sun && world.sun.shadow && world.sun.shadow.map) { world.sun.shadow.map.dispose(); world.sun.shadow.map = null; }
        world.rebuildEnv();
        world.applyTheme(world.getTheme());
        last = performance.now();
      } catch (err) {}
    }, false);

    // 초기 배치: 정문 스폰 + 메뉴 카메라
    updateAttribution();
    syncState();
    updateCamera(0.016);
    camera.position.copy(camPos); camera.lookAt(camLook);

    // ------------------------------------------------------------ 실제 3D GLB 모델 프리로드 대기 (실패 시 프로시저럴 자동 폴백)
    try {
      if (window.V7_MODELS && window.V7_MODELS.ready) await window.V7_MODELS.ready;
    } catch (err) { console.warn('V7_MODELS preload', err); }
    if (window.V7_MODELS) window.__V7_MODELS_STATUS__ = window.V7_MODELS.status;

    // ------------------------------------------------------------ v6/v7 통합 훅
    try {
      if (window.V6 && window.V6.init) {
        window.V6.init({
          walker, world, scene, camera, renderer, THREE, DATA, G, Sound: Sound,
          startWalk, restartWalk, cycleTheme, setTheme, toggleView, toggleSound,
          syncThemeUi: (name) => {
            const i = G.themeOrder.indexOf(name); if (i >= 0) G.themeIdx = i;
            const b = $('btnTheme'); if (b) b.textContent = (world.THEMES[name] || {}).label || name;
            tunePastelLighting();
          },
          setNextSpot: (sp) => { stateForHud.nextSpot = sp || null; },
          setHudScore: (score, combo) => { stateForHud.score = score; stateForHud.combo = combo; },
          showToast: (html, ms) => showToast($('sysToast'), html, ms || 2000),
        });
      }
    } catch (err) { console.error('v7 init failed', err); }
    STATE.ready = true;
    requestAnimationFrame(loop);

    // ------------------------------------------------------------ 디버그/검수 훅
    window.__ALLEY_DEBUG__ = {
      step: (dt) => step(dt),
      advance: (seconds, render) => { let left = Math.max(0, seconds), n = 0; while (left > 1e-6 && n < 20000) { const d = Math.min(1 / 60, left); step(d); left -= d; n++; } if (render !== false) draw(); syncState(); return JSON.parse(JSON.stringify(STATE)); },
      draw: () => draw(),
      setPaused: (v) => { paused = !!v; last = performance.now(); },
      setPose: (x, z, yawDeg) => { walker.x = x; walker.z = z; walker.yaw = (yawDeg || 0) * Math.PI / 180; walker.speed = 0; camYaw = walker.yaw; chaseTarget(camPos, camLook); syncState(); },
      setInput: (obj) => { if ('kx' in obj) input.kx = +obj.kx || 0; if ('kz' in obj) input.kz = +obj.kz || 0; if ('run' in obj) input.run = !!obj.run; if ('joyX' in obj) { input.joyX = +obj.joyX || 0; input.joyActive = true; } if ('joyY' in obj) input.joyY = +obj.joyY || 0; },
      clearInput: () => { input.kx = 0; input.kz = 0; input.run = false; input.joyX = 0; input.joyY = 0; input.joyActive = false; keys.clear(); },
      startWalk, restartWalk, cycleTheme, setTheme, toggleView, toggleSound,
      renderer: () => renderer, scene: () => scene, camera: () => camera, world: () => world, walker: () => walker
    };
    window.V7Game = {
      getWalker: () => walker, getState: () => STATE, getG: () => G, SPAWN,
      startWalk, restartWalk, setPose: window.__ALLEY_DEBUG__.setPose, step, advance: window.__ALLEY_DEBUG__.advance
    };
  } // __boot
  __boot().catch((err) => { console.error('boot failed', err); try { window.__ALLEY_STATE__ = window.__ALLEY_STATE__ || {}; window.__ALLEY_BOOT_ERROR__ = String((err && err.stack) || err); } catch (e) {} });
})();
