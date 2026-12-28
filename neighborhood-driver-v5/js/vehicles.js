/* ==========================================================================
 * 우리동네 드라이버 v4 — vehicles.js (코어 + 기본 5종 모델)
 *  · 탈것 프리셋 13종 메타/물리 + 공용 지오메트리 헬퍼 + 강아지 견종 4종
 *  · 기본: 도보+강아지 산책(walk) / 전동 킥보드(scooter) / 자전거(bicycle)
 *          / 오토바이(motorcycle) / 승용차(car, v3 모델 그대로)
 *  · 고급 8종은 vehicles2.js에서 Vehicles.builders[id] 로 등록
 *  · 좌표 규약: 앞 = -Z, 오른쪽 = +X, 위 = +Y, 원점 = 지면(y=0)
 * ========================================================================== */
(function (global) {
  'use strict';
  const THREE = global.THREE;
  const C = (h) => new THREE.Color(h);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const PI = Math.PI;

  // ------------------------------------------------------------------ 프리셋 메타 + 물리
  const PRESETS = [
    // ---------------- 기본 5종 ----------------
    { id: 'walk', tab: 'basic', icon: '🚶', name: '도보 + 강아지 산책', short: '도보+강아지', desc: '목줄 강아지와 산책 · 견종 4종', defaultDog: 'shiba',
      phys: { kind: 'ground', maxV: 3.4, boostV: 5.0, accel: 5.2, boostAccel: 7.0, revV: -1.8, revAccel: 3.2, brakeDecel: 8.0,
        coast0: 0.45, coastK: 0.08, wheelbase: 1.6, radius: 0.72, steerMax: 0.55, bounce: 0.6,
        camDist: 4.7, camH: 1.85, camLookY: 0.98, lookAhead: 2.5, blob: [1.8, 1.6], skid: false, dust: false } },
    { id: 'scooter', tab: 'basic', icon: '🛴', name: '전동 킥보드', short: '킥보드', desc: '슬림 데크 · 골목도 휙휙',
      phys: { kind: 'ground', maxV: 14, boostV: 18, accel: 9.5, boostAccel: 13, revV: -3.5, revAccel: 4.5, brakeDecel: 18,
        coast0: 0.9, coastK: 0.16, wheelbase: 1.7, radius: 0.62, steerMax: 0.50, bounce: 0.8,
        camDist: 5.8, camH: 2.55, camLookY: 1.38, lookAhead: 3.8, blob: [1.0, 2.1],
        light: { x: 0.16, y: 1.0, z: -0.58, target: -14, power: 110 } } },
    { id: 'bicycle', tab: 'basic', icon: '🚲', name: '자전거', short: '자전거', desc: '페달링 · 부드러운 코너링',
      phys: { kind: 'ground', maxV: 8.8, boostV: 11.5, accel: 4.8, boostAccel: 6.5, revV: -2.5, revAccel: 3.2, brakeDecel: 12,
        coast0: 0.55, coastK: 0.10, wheelbase: 1.5, radius: 0.70, steerMax: 0.55, bounce: 0.7,
        camDist: 6.0, camH: 2.65, camLookY: 1.42, lookAhead: 3.8, blob: [0.9, 2.3],
        light: { x: 0.08, y: 0.95, z: -0.80, target: -13, power: 80 } } },
    { id: 'motorcycle', tab: 'basic', icon: '🏍️', name: '오토바이', short: '오토바이', desc: '코너에서 차체 기울임(린)',
      phys: { kind: 'ground', maxV: 28, boostV: 36, accel: 12.5, boostAccel: 18, revV: -5, revAccel: 5.5, brakeDecel: 24,
        coast0: 1.2, coastK: 0.22, wheelbase: 2.2, radius: 0.85, steerMax: 0.50, bounce: 1.05, drift: true, skid: true,
        rearX: 0.1, rearZ: 1.05, camDist: 7.0, camH: 3.05, camLookY: 1.62, lookAhead: 4.8, blob: [1.2, 2.8],
        light: { x: 0.18, y: 0.90, z: -0.95, target: -18, power: 160 } } },
    { id: 'car', tab: 'basic', icon: '🚗', name: '승용차', short: '승용차', desc: 'v3 4.6m 세단 · 후진 R 유지',
      phys: { kind: 'ground', maxV: 25.5, boostV: 33, accel: 10.5, boostAccel: 16.5, revV: -8.5, revAccel: 6.8, brakeDecel: 26,
        coast0: 1.35, coastK: 0.24, wheelbase: 2.62, radius: 1.45, steerMax: 0.60, bounce: 1.25, drift: true, skid: true,
        rearX: 0.8, rearZ: 1.32, camDist: 8.6, camH: 3.5, camLookY: 2.05, lookAhead: 5.2, blob: [3.9, 5.9],
        light: { x: 0.6, y: 0.80, z: -2.2, target: -17, power: 160 } } },

    // ---------------- 고급 8종 (5 + 브랜드풍 3) ----------------
    { id: 'cart', tab: 'advanced', icon: '🛒', name: '리어커', short: '리어커', desc: '앞 인물이 끄는 짐수레 · 감성 주행',
      phys: { kind: 'ground', maxV: 4.4, boostV: 5.6, accel: 2.9, boostAccel: 3.6, revV: -2.0, revAccel: 2.2, brakeDecel: 7.5,
        coast0: 0.5, coastK: 0.12, wheelbase: 1.9, radius: 1.05, steerMax: 0.48, bounce: 0.85,
        camDist: 7.2, camH: 3.35, camLookY: 1.15, lookAhead: 3.4, blob: [2.2, 3.4], dust: true, dustRate: 10 } },
    { id: 'tank', tab: 'advanced', icon: '🛡️', name: '탱크', short: '탱크', desc: '궤도·회전 포탑·긴 포신 · 묵직한 선회',
      phys: { kind: 'ground', maxV: 7.5, boostV: 9.5, accel: 3.0, boostAccel: 3.8, revV: -3.5, revAccel: 2.4, brakeDecel: 9,
        coast0: 1.6, coastK: 0.12, wheelbase: 3.4, radius: 2.45, steerMax: 0.50, pivotRate: 0.95, bounce: 0.22, hitDamp: 0.9,
        camDist: 10.8, camH: 4.5, camLookY: 1.65, lookAhead: 5.0, blob: [3.6, 5.7], dust: true, dustRate: 16,
        light: { x: 0.86, y: 1.05, z: -2.05, target: -20, power: 180 } } },
    { id: 'apc', tab: 'advanced', icon: '🚐', name: '장갑차', short: '장갑차', desc: '8륜 경사 장갑 · 해치·안테나 · 저중심',
      phys: { kind: 'ground', maxV: 15, boostV: 19, accel: 6.2, boostAccel: 8.0, revV: -5, revAccel: 4.0, brakeDecel: 14,
        coast0: 1.5, coastK: 0.16, wheelbase: 3.0, radius: 2.30, steerMax: 0.50, pivotRate: 0.28, bounce: 0.45, hitDamp: 0.82,
        camDist: 10.6, camH: 4.3, camLookY: 1.7, lookAhead: 5.0, blob: [3.2, 5.5],
        light: { x: 0.66, y: 1.16, z: -2.2, target: -19, power: 170 } } },
    { id: 'plane', tab: 'advanced', icon: '✈️', name: '비행기', short: '비행기', desc: '지상 활주 → 이륙 → 중산초 상공 비행',
      phys: { kind: 'plane', maxV: 34, boostV: 42, accel: 9.5, boostAccel: 12, revV: -4, revAccel: 3.5, brakeDecel: 12,
        coast0: 0.35, coastK: 0.05, wheelbase: 3.6, radius: 2.3, steerMax: 0.50, bounce: 0.6,
        camDist: 14.5, camH: 4.5, camLookY: 2.0, lookAhead: 7.5, blob: [8.2, 6.2],
        ceiling: 120, climb: 6.0, takeoffV: 10.5, stallV: 8.5,
        light: { x: 0.5, y: -0.25, z: -2.5, target: -14, power: 140 } } },
    { id: 'helicopter', tab: 'advanced', icon: '🚁', name: '헬기', short: '헬기', desc: '수직 이착륙 · 공중 호버링 · 상공 투어',
      phys: { kind: 'heli', maxV: 24, boostV: 29, accel: 8.5, boostAccel: 11, revV: -6, revAccel: 6, brakeDecel: 14,
        coast0: 0.5, coastK: 0.08, wheelbase: 2.6, radius: 2.1, steerMax: 0.55, pivotRate: 0.6, bounce: 0.5,
        camDist: 14.0, camH: 4.6, camLookY: 2.0, lookAhead: 7.0, blob: [3.8, 5.8],
        ceiling: 140, climb: 7.0,
        light: { x: 0.45, y: -0.25, z: -1.7, target: -13, power: 130 } } },
    { id: 'brand_sedan', tab: 'advanced', icon: '🚘', name: '그랜드 세단 (H-스타일)', short: '그랜드 세단', desc: '5.0m · 수평 심리스 DRL · 오리지널',
      phys: { kind: 'ground', maxV: 27, boostV: 35, accel: 11.5, boostAccel: 17.5, revV: -8, revAccel: 6.5, brakeDecel: 25,
        coast0: 1.3, coastK: 0.22, wheelbase: 3.05, radius: 1.55, steerMax: 0.55, bounce: 1.2, drift: true, skid: true,
        rearX: 0.82, rearZ: 1.45, camDist: 9.4, camH: 3.65, camLookY: 2.05, lookAhead: 5.6, blob: [4.2, 6.3],
        light: { x: 0.66, y: 0.82, z: -2.35, target: -18, power: 170 } } },
    { id: 'brand_suv', tab: 'advanced', icon: '🚙', name: '쏘렌 SUV (K-스타일)', short: '쏘렌 SUV', desc: '4.9m 박스 SUV · 세로형 램프 · 오리지널',
      phys: { kind: 'ground', maxV: 24, boostV: 31, accel: 9.8, boostAccel: 15, revV: -7.5, revAccel: 6, brakeDecel: 23,
        coast0: 1.4, coastK: 0.23, wheelbase: 2.95, radius: 1.62, steerMax: 0.54, bounce: 1.15, drift: true, skid: true,
        rearX: 0.86, rearZ: 1.42, camDist: 9.6, camH: 3.95, camLookY: 2.2, lookAhead: 5.4, blob: [4.3, 6.1],
        light: { x: 0.76, y: 0.90, z: -2.32, target: -18, power: 170 } } },
    { id: 'brand_ev', tab: 'advanced', icon: '⚡', name: '모델Z EV (T-스타일)', short: '모델Z EV', desc: '4.8m 미니멀 EV · 파노라마 글라스 · 오리지널',
      phys: { kind: 'ground', maxV: 29, boostV: 38, accel: 13.5, boostAccel: 20, revV: -8, revAccel: 7, brakeDecel: 26,
        coast0: 1.25, coastK: 0.22, wheelbase: 2.9, radius: 1.55, steerMax: 0.55, bounce: 1.2, drift: true, skid: true,
        rearX: 0.82, rearZ: 1.40, camDist: 9.3, camH: 3.7, camLookY: 2.1, lookAhead: 5.6, blob: [4.1, 6.1],
        light: { x: 0.70, y: 0.84, z: -2.30, target: -18, power: 180 } } },
  ];
  const PRESET_MAP = {};
  PRESETS.forEach((p) => { PRESET_MAP[p.id] = p; });

  const BREEDS = [
    { id: 'shiba', name: '시바견', icon: '🐕' },
    { id: 'poodle', name: '푸들', icon: '🐩' },
    { id: 'maltese', name: '말티즈', icon: '🐶' },
    { id: 'golden', name: '골든리트리버', icon: '🦮' },
  ];
  const DOG_SPECS = {
    shiba: { s: 1.00, body: '#d98a3d', belly: '#f6e8cb', ear: '#c27a32', collar: '#2f80d1', earType: 'point', tailType: 'curl', snout: 0.100, fluff: 0 },
    poodle: { s: 0.86, body: '#e7c093', belly: '#f8ecd9', ear: '#f0d3ad', collar: '#d7476e', earType: 'drop', tailType: 'pom', snout: 0.088, fluff: 1 },
    maltese: { s: 0.66, body: '#f7f4ec', belly: '#ffffff', ear: '#efeae0', collar: '#ff8fab', earType: 'tiny', tailType: 'plume', snout: 0.062, fluff: 1 },
    golden: { s: 1.28, body: '#d59e45', belly: '#f2d9a4', ear: '#b88235', collar: '#2d9e6b', earType: 'floppy', tailType: 'feather', snout: 0.135, fluff: 0 },
  };

  // ------------------------------------------------------------------ 재질 Kit
  function createKit(envTex) {
    const k = { envTex: envTex || null, envMats: [], headMats: [], tailMats: [], revMats: [] };
    k.phys = function (color, o) {
      o = Object.assign({ roughness: 0.32, metalness: 0.42, clearcoat: 1.0, clearcoatRoughness: 0.08, envMapIntensity: 1.25 }, o || {});
      const envI = o.envMapIntensity === undefined ? 1.25 : o.envMapIntensity; delete o.envMapIntensity;
      const m = new THREE.MeshPhysicalMaterial(Object.assign({ color: C(color) }, o));
      if (k.envTex) { m.envMap = k.envTex; m.envMapIntensity = envI; }
      k.envMats.push(m); return m;
    };
    k.std = function (color, o) {
      o = Object.assign({}, o || {});
      const useEnv = o.env !== false; delete o.env;
      const envI = o.envMapIntensity === undefined ? 0.7 : o.envMapIntensity; delete o.envMapIntensity;
      const m = new THREE.MeshStandardMaterial(Object.assign({ color: C(color), roughness: 0.72, metalness: 0.12 }, o));
      if (useEnv && k.envTex) { m.envMap = k.envTex; m.envMapIntensity = envI; k.envMats.push(m); }
      return m;
    };
    k.glow = function (color, emissive, intensity, o) {
      o = Object.assign({ roughness: 0.3, metalness: 0.0 }, o || {});
      return new THREE.MeshStandardMaterial(Object.assign({ color: C(color), emissive: C(emissive || color), emissiveIntensity: intensity === undefined ? 1 : intensity }, o));
    };
    k.head = function (m) { k.headMats.push(m); return m; };
    k.tail = function (m) { k.tailMats.push(m); return m; };
    k.rev = function (m) { k.revMats.push(m); return m; };
    return k;
  }

  // ------------------------------------------------------------------ 지오메트리 헬퍼
  function mesh(parent, geo, mat) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m); return m;
  }
  function box(parent, mat, w, h, d, x, y, z, rx, ry, rz) {
    const m = mesh(parent, new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.rotation.set(rx || 0, ry || 0, rz || 0);
    return m;
  }
  function cyl(parent, mat, rTop, rBot, h, x, y, z, rx, ry, rz, seg) {
    const m = mesh(parent, new THREE.CylinderGeometry(rTop, rBot, h, seg || 14), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.rotation.set(rx || 0, ry || 0, rz || 0);
    return m;
  }
  function sph(parent, mat, r, x, y, z, sx, sy, sz, seg) {
    const m = mesh(parent, new THREE.SphereGeometry(r, seg || 16, Math.max(8, Math.round((seg || 16) * 0.65))), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.scale.set(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz);
    return m;
  }
  function cap(parent, mat, r, len, x, y, z, rx, ry, rz, seg) {
    const m = mesh(parent, new THREE.CapsuleGeometry(r, Math.max(0.001, len), 5, seg || 12), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.rotation.set(rx || 0, ry || 0, rz || 0);
    return m;
  }
  const _va = new THREE.Vector3(), _vb = new THREE.Vector3(), _vd = new THREE.Vector3(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);
  function bar(parent, mat, a, b, r, seg) {
    _va.set(a[0], a[1], a[2]); _vb.set(b[0], b[1], b[2]); _vd.subVectors(_vb, _va);
    const len = _vd.length() || 0.001;
    const m = mesh(parent, new THREE.CylinderGeometry(r, r, len, seg || 10), mat);
    m.position.copy(_va).addScaledVector(_vd, 0.5);
    _q.setFromUnitVectors(_up, _vd.multiplyScalar(1 / len));
    m.quaternion.copy(_q);
    return m;
  }
  function barBox(parent, mat, a, b, w, d) {
    _va.set(a[0], a[1], a[2]); _vb.set(b[0], b[1], b[2]); _vd.subVectors(_vb, _va);
    const len = _vd.length() || 0.001;
    const m = mesh(parent, new THREE.BoxGeometry(w, len, d), mat);
    m.position.copy(_va).addScaledVector(_vd, 0.5);
    _q.setFromUnitVectors(_up, _vd.multiplyScalar(1 / len));
    m.quaternion.copy(_q);
    return m;
  }
  function placeSeg(m, a, b) {
    _va.set(a[0], a[1], a[2]); _vb.set(b[0], b[1], b[2]); _vd.subVectors(_vb, _va);
    const len = _vd.length() || 0.001;
    m.position.copy(_va).addScaledVector(_vd, 0.5);
    _q.setFromUnitVectors(_up, _vd.multiplyScalar(1 / len));
    m.quaternion.copy(_q);
  }
  function extrude(parent, mat, pts, width, bevelT, bevelS, bevelSeg) {
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: !!(bevelT && bevelT > 0), bevelThickness: bevelT || 0, bevelSize: bevelS || 0, bevelSegments: bevelSeg || 2, steps: 1, curveSegments: 8 });
    g.rotateY(PI / 2);
    g.translate(-width / 2, 0, 0);
    g.computeVertexNormals();
    return mesh(parent, g, mat);
  }
  function stadiumPts(u0, u1, v0, v1, n) {
    const r = (v1 - v0) / 2, cy = (v0 + v1) / 2, cu0 = u0 + r, cu1 = u1 - r, pts = [], N = n || 8;
    for (let i = 0; i <= N; i++) { const a = -PI / 2 + PI * i / N; pts.push([cu1 + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    for (let i = 0; i <= N; i++) { const a = PI / 2 + PI * i / N; pts.push([cu0 + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return pts;
  }
  function extrudeRing(parent, mat, outer, hole, width, bevelT, bevelS) {
    function mk(p) { const s = new THREE.Shape(); s.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) s.lineTo(p[i][0], p[i][1]); s.closePath(); return s; }
    const sh = mk(outer);
    const path = new THREE.Path(); path.moveTo(hole[0][0], hole[0][1]); for (let i = 1; i < hole.length; i++) path.lineTo(hole[i][0], hole[i][1]); path.closePath();
    sh.holes.push(path);
    const g = new THREE.ExtrudeGeometry(sh, { depth: width, bevelEnabled: !!(bevelT && bevelT > 0), bevelThickness: bevelT || 0, bevelSize: bevelS || 0, bevelSegments: 2, steps: 1, curveSegments: 6 });
    g.rotateY(PI / 2); g.translate(-width / 2, 0, 0); g.computeVertexNormals();
    return mesh(parent, g, mat);
  }
  function ik2(hip, foot, L1, L2) {
    const dy = foot[1] - hip[1], dz = foot[2] - hip[2];
    const d = Math.hypot(dy, dz) || 0.001;
    const dc = clamp(d, Math.abs(L1 - L2) + 0.005, L1 + L2 - 0.005);
    const a = (L1 * L1 - L2 * L2 + dc * dc) / (2 * dc);
    const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    const uy = dy / d, uz = dz / d;
    const by = hip[1] + uy * a, bz = hip[2] + uz * a;
    let ny = -uz, nz = uy;
    if (nz > 0) { ny = uz; nz = -uy; }
    return [hip[0], by + ny * h, bz + nz * h];
  }
  function makeWheel(k, o) {
    o = o || {};
    const r = o.r || 0.34, w = o.w || 0.24;
    const pivot = new THREE.Group();
    const spin = new THREE.Group(); pivot.add(spin);
    const tireMat = o.tireMat || k.std(o.tire || '#15181c', { roughness: 0.95, metalness: 0.0, env: false });
    const rimMat = o.rimMat || k.std(o.rim || '#cfd6de', { roughness: 0.25, metalness: 0.9, envMapIntensity: 1.4 });
    const darkMat = o.rimDarkMat || k.std(o.rimDark || '#232830', { roughness: 0.42, metalness: 0.7, envMapIntensity: 0.6 });
    const tg = new THREE.CylinderGeometry(r, r, w, 22); tg.rotateZ(PI / 2);
    mesh(spin, tg, tireMat);
    const rimRatio = o.rimRatio === undefined ? 0.62 : o.rimRatio;
    if (rimRatio > 0) {
      const rg = new THREE.CylinderGeometry(r * rimRatio, r * rimRatio, w + 0.02, 20); rg.rotateZ(PI / 2);
      mesh(spin, rg, o.rimMatOuter || rimMat);
      const hg = new THREE.CylinderGeometry(Math.max(0.03, r * 0.16), Math.max(0.03, r * 0.16), w + 0.05, 10); hg.rotateZ(PI / 2);
      mesh(spin, hg, darkMat);
      if (!o.aero) {
        const n = o.spokes === undefined ? 5 : o.spokes;
        for (let i = 0; i < n; i++) {
          const sg = new THREE.BoxGeometry(w + 0.035, r * 0.085, r * (o.spokeLen || 1.06));
          const sp = mesh(spin, sg, o.spokeMat || rimMat);
          sp.rotation.x = i * PI * 2 / n;
        }
      } else {
        const dg = new THREE.CylinderGeometry(r * (rimRatio + 0.05), r * (rimRatio + 0.05), w + 0.025, 24); dg.rotateZ(PI / 2);
        mesh(spin, dg, o.aeroMat || rimMat);
        for (let i = 0; i < 5; i++) {
          const ang = i * PI * 2 / 5;
          const slot = mesh(spin, new THREE.BoxGeometry(w + 0.035, r * 0.085, r * 0.54), darkMat);
          slot.position.set(0, Math.cos(ang) * r * 0.42, Math.sin(ang) * r * 0.42);
          slot.rotation.x = ang;
        }
      }
    }
    return { pivot, spin, r };
  }

  // ------------------------------------------------------------------ 사람 리그 (도보·리어커 공용)
  function buildHuman(k, opt) {
    opt = Object.assign({ height: 1.74, jacket: '#f0a53a', pants: '#2c3b55', shoes: '#f3f1ea', skin: '#f0c39e', hair: '#2b1d14', cap: null, backpack: null, gloves: null }, opt || {});
    const root = new THREE.Group();
    const hs = opt.height / 1.74;
    root.scale.setScalar(hs);
    const skin = k.std(opt.skin, { roughness: 0.75, metalness: 0, env: false });
    const jacket = k.std(opt.jacket, { roughness: 0.68, metalness: 0.05, envMapIntensity: 0.4 });
    const pants = k.std(opt.pants, { roughness: 0.85, metalness: 0.0, env: false });
    const shoe = k.std(opt.shoes, { roughness: 0.7, metalness: 0.05, env: false });
    const sole = k.std('#e9e7e2', { roughness: 0.8, env: false });
    const hairM = k.std(opt.hair, { roughness: 0.85, env: false });
    const dark = k.std('#181a1e', { roughness: 0.4, metalness: 0.2, env: false });
    const zipper = k.std('#2a313d', { roughness: 0.6, env: false });
    function makeLeg(side) {
      const hip = new THREE.Group(); hip.position.set(side * 0.105, 0.92, 0); root.add(hip);
      box(hip, pants, 0.15, 0.43, 0.17, 0, -0.215, 0);
      const knee = new THREE.Group(); knee.position.set(0, -0.43, 0); hip.add(knee);
      box(knee, pants, 0.125, 0.40, 0.145, 0, -0.20, 0);
      box(knee, shoe, 0.15, 0.10, 0.27, 0, -0.435, -0.06);
      box(knee, sole, 0.157, 0.028, 0.276, 0, -0.478, -0.06);
      return { hip, knee };
    }
    const legL = makeLeg(-1), legR = makeLeg(1);
    box(root, jacket, 0.42, 0.50, 0.25, 0, 1.22, 0);
    box(root, jacket, 0.44, 0.16, 0.27, 0, 0.99, 0);
    box(root, zipper, 0.035, 0.44, 0.015, 0, 1.22, -0.128);
    if (opt.backpack) {
      const bpM = k.std(opt.backpack, { roughness: 0.72, envMapIntensity: 0.3 });
      box(root, bpM, 0.30, 0.36, 0.14, 0, 1.24, 0.185);
      box(root, bpM, 0.24, 0.10, 0.05, 0, 1.11, 0.26);
      box(root, bpM, 0.30, 0.07, 0.06, 0, 1.43, 0.16);
    }
    const head = new THREE.Group(); head.position.set(0, 1.57, 0); root.add(head);
    sph(head, skin, 0.145, 0, 0, 0, 1, 1.03, 0.97);
    sph(head, hairM, 0.153, 0, 0.035, 0.02, 1.0, 0.9, 1.0);
    sph(head, skin, 0.032, -0.147, -0.005, 0, 0.55, 0.85, 0.6);
    sph(head, skin, 0.032, 0.147, -0.005, 0, 0.55, 0.85, 0.6);
    sph(head, dark, 0.016, -0.052, 0.015, -0.132, 1, 1, 0.5);
    sph(head, dark, 0.016, 0.052, 0.015, -0.132, 1, 1, 0.5);
    sph(head, skin, 0.022, 0, -0.028, -0.143, 1, 1, 1.2);
    if (opt.cap) {
      const capM = k.std(opt.cap.crown || '#1c8f9c', { roughness: 0.7, env: false });
      cyl(head, capM, 0.155, 0.162, 0.095, 0, 0.145, 0, 0, 0, 0, 16);
      box(head, capM, 0.20, 0.022, 0.16, 0, 0.105, -0.18);
      sph(head, capM, 0.16, 0, 0.135, 0.01, 1, 0.7, 1);
    }
    function makeArm(side) {
      const sh = new THREE.Group(); sh.position.set(side * 0.255, 1.40, 0); root.add(sh);
      box(sh, jacket, 0.115, 0.32, 0.125, 0, -0.16, 0);
      const el = new THREE.Group(); el.position.set(0, -0.32, 0); sh.add(el);
      box(el, jacket, 0.10, 0.28, 0.105, 0, -0.14, 0);
      box(el, opt.gloves || skin, 0.105, 0.07, 0.11, 0, -0.275, 0);
      sph(el, opt.gloves || skin, 0.055, 0, -0.325, 0, 0.9, 1.05, 0.9);
      return { sh, el };
    }
    const armL = makeArm(-1), armR = makeArm(1);
    function update(phase, amp, o) {
      o = o || {};
      const sw = 0.56 * amp;
      legL.hip.rotation.x = Math.sin(phase) * sw;
      legR.hip.rotation.x = Math.sin(phase + PI) * sw;
      legL.knee.rotation.x = -0.06 - Math.max(0, -Math.sin(phase)) * 0.85 * amp;
      legR.knee.rotation.x = -0.06 - Math.max(0, -Math.sin(phase + PI)) * 0.85 * amp;
      const aL = o.armL !== undefined ? o.armL : 0.04, aR = o.armR !== undefined ? o.armR : 0.04;
      const eL = o.elbowL !== undefined ? o.elbowL : 0.22, eR = o.elbowR !== undefined ? o.elbowR : 0.22;
      const swL = o.swingL === undefined ? 1 : o.swingL, swR = o.swingR === undefined ? 1 : o.swingR;
      armL.sh.rotation.x = aL - Math.sin(phase + PI) * 0.42 * amp * swL;
      armR.sh.rotation.x = aR - Math.sin(phase) * 0.42 * amp * swR;
      armL.el.rotation.x = eL; armR.el.rotation.x = eR;
      head.position.y = 1.57 + Math.abs(Math.sin(phase)) * 0.012 * amp;
    }
    return { group: root, legL, legR, armL, armR, head, hs, update };
  }

  // ------------------------------------------------------------------ 강아지 4견종
  function buildDog(k, id) {
    const sp = DOG_SPECS[id], s = sp.s;
    const g = new THREE.Group();
    const mBody = k.std(sp.body, { roughness: 0.88, metalness: 0.0, env: false });
    const mBelly = k.std(sp.belly, { roughness: 0.9, metalness: 0.0, env: false });
    const mEar = k.std(sp.ear || sp.body, { roughness: 0.88, metalness: 0.0, env: false });
    const mDark = k.std('#161414', { roughness: 0.35, metalness: 0.1, env: false });
    const mCollar = k.std(sp.collar, { roughness: 0.5, metalness: 0.15, env: false });
    const mGold = k.std('#e7b93c', { roughness: 0.3, metalness: 0.8, envMapIntensity: 1.2 });
    const bodyR = 0.125 * s, bodyLenC = 0.30 * s, hipY = 0.225 * s, bodyY = hipY + bodyR * 0.95, legR = 0.037 * s;
    const bodyG = new THREE.Group(); g.add(bodyG);
    cap(bodyG, mBody, bodyR, bodyLenC, 0, bodyY, 0, PI / 2, 0, 0, 14);
    sph(bodyG, mBelly, bodyR * 0.92, 0, bodyY - bodyR * 0.28, -bodyLenC * 0.5 - bodyR * 0.42, 0.92, 0.86, 0.85);
    sph(bodyG, mBelly, bodyR * 0.72, 0, bodyY - bodyR * 0.48, 0, 0.8, 0.62, 1.55);
    const headR = 0.095 * s;
    const headZ = -(bodyLenC / 2 + bodyR * 0.55 + headR * 0.52);
    const headY = bodyY + bodyR * 0.52 + headR * 0.34;
    bar(bodyG, mBody, [0, bodyY + bodyR * 0.15, -bodyLenC / 2 - bodyR * 0.28], [0, headY - headR * 0.25, headZ + headR * 0.35], headR * 0.62, 10);
    const collarZ = headZ + headR * 0.92, collarY = headY - headR * 0.82;
    const collar = mesh(bodyG, new THREE.TorusGeometry(headR * 0.86, headR * 0.17, 6, 14), mCollar);
    collar.position.set(0, collarY, collarZ); collar.rotation.x = PI / 2 - 0.22;
    sph(bodyG, mGold, headR * 0.19, 0, collarY - headR * 0.82, collarZ - 0.01, 0.9, 1.1, 0.5);
    const head = new THREE.Group(); head.position.set(0, headY, headZ); bodyG.add(head);
    sph(head, mBody, headR, 0, 0, 0, 1.0, 0.94, 1.02, 14);
    const sn = sp.snout * s, muzzleY = -headR * 0.28, muzzleZ = -headR * 0.80 - sn * 0.5;
    box(head, (id === 'shiba' || id === 'golden') ? mBelly : mBody, headR * 0.80, headR * 0.58, sn, 0, muzzleY, muzzleZ);
    sph(head, mDark, headR * 0.22, 0, muzzleY + headR * 0.08, -headR * 0.80 - sn, 1.1, 0.85, 0.85);
    sph(head, mDark, headR * 0.155, -headR * 0.37, headR * 0.15, -headR * 0.84, 1, 1, 0.6);
    sph(head, mDark, headR * 0.155, headR * 0.37, headR * 0.15, -headR * 0.84, 1, 1, 0.6);
    if (id === 'shiba') {
      sph(head, mBelly, headR * 0.12, -headR * 0.37, headR * 0.42, -headR * 0.78, 1, 0.8, 0.5);
      sph(head, mBelly, headR * 0.12, headR * 0.37, headR * 0.42, -headR * 0.78, 1, 0.8, 0.5);
      sph(head, mBelly, headR * 0.40, -headR * 0.55, -headR * 0.20, -headR * 0.25, 0.9, 0.9, 0.9);
      sph(head, mBelly, headR * 0.40, headR * 0.55, -headR * 0.20, -headR * 0.25, 0.9, 0.9, 0.9);
    }
    if (sp.earType === 'point') {
      for (const sd of [-1, 1]) {
        const e = mesh(head, new THREE.ConeGeometry(headR * 0.42, headR * 1.02, 4), mEar);
        e.position.set(sd * headR * 0.58, headR * 0.82, headR * 0.08); e.rotation.set(0, PI / 4, -sd * 0.24);
      }
    } else if (sp.earType === 'drop') {
      for (const sd of [-1, 1]) sph(head, mEar, headR * 0.40, sd * headR * 0.84, -headR * 0.05, headR * 0.1, 0.72, 1.7, 0.9, 12);
      sph(head, mEar, headR * 0.62, 0, headR * 0.86, 0.02, 1.05, 0.85, 1);
      sph(bodyG, mEar, bodyR * 0.62, 0, bodyY - bodyR * 0.05, -bodyLenC * 0.5 - bodyR * 0.68, 0.95, 0.9, 0.75);
    } else if (sp.earType === 'tiny') {
      for (const sd of [-1, 1]) sph(head, mEar, headR * 0.34, sd * headR * 0.80, headR * 0.12, headR * 0.08, 0.55, 0.95, 0.62, 12);
      sph(head, mEar, headR * 0.58, 0, headR * 0.62, 0.01, 1.0, 0.72, 1);
      sph(head, mEar, headR * 0.38, -headR * 0.52, -headR * 0.38, -headR * 0.18, 0.9, 0.8, 0.8);
      sph(head, mEar, headR * 0.38, headR * 0.52, -headR * 0.38, -headR * 0.18, 0.9, 0.8, 0.8);
    } else {
      for (const sd of [-1, 1]) sph(head, mEar, headR * 0.42, sd * headR * 0.84, -headR * 0.22, headR * 0.12, 0.50, 1.25, 0.98, 12);
      sph(bodyG, mBelly, bodyR * 0.82, 0, bodyY - bodyR * 0.1, -bodyLenC * 0.5 - bodyR * 0.52, 0.95, 0.95, 0.72);
    }
    const legTotal = hipY, legCylLen = Math.max(0.02, legTotal - legR * 2), legs = [];
    const legDefs = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (const [sd, front] of legDefs) {
      const piv = new THREE.Group();
      piv.position.set(sd * bodyR * 0.60, bodyY - bodyR * 0.38, front * (bodyLenC / 2 + bodyR * 0.30));
      g.add(piv);
      cap(piv, mBody, legR, legCylLen, 0, -legTotal / 2, 0, 0, 0, 0, 10);
      sph(piv, (id === 'maltese' || id === 'poodle') ? mBody : mBelly, legR * 1.22, 0, -legTotal + legR * 0.55, -legR * 0.55, 1.05, 0.72, 1.5, 10);
      if (sp.fluff) sph(piv, mEar, legR * 1.42, 0, -legTotal + legR * 2.5, 0, 1, 0.9, 1, 10);
      legs.push({ piv, phase: front < 0 ? (sd < 0 ? 0 : PI) : (sd < 0 ? PI : 0) });
    }
    const tailPiv = new THREE.Group();
    tailPiv.position.set(0, bodyY + bodyR * 0.42, bodyLenC / 2 + bodyR * 0.62);
    bodyG.add(tailPiv);
    if (sp.tailType === 'curl') {
      const t = mesh(tailPiv, new THREE.TorusGeometry(0.075 * s, 0.032 * s, 6, 16, PI * 1.55), mBody);
      t.rotation.set(0.2, PI / 2, PI * 0.28); t.position.set(0, 0.055 * s, 0.045 * s);
      sph(tailPiv, mBody, bodyR * 0.36, 0, 0.02 * s, 0.02 * s, 1, 1, 1.2);
    } else if (sp.tailType === 'pom') {
      bar(tailPiv, mBody, [0, 0, 0], [0, 0.16 * s, 0.10 * s], 0.032 * s, 8);
      sph(tailPiv, mEar, 0.075 * s, 0, 0.19 * s, 0.12 * s, 1, 1, 1, 12);
    } else if (sp.tailType === 'plume') {
      bar(tailPiv, mBody, [0, 0, 0], [0, 0.10 * s, 0.06 * s], 0.03 * s, 8);
      sph(tailPiv, mEar, 0.058 * s, 0, 0.085 * s, 0.05 * s, 0.9, 1.15, 1.0, 12);
      sph(tailPiv, mEar, 0.050 * s, 0, 0.155 * s, 0.085 * s, 0.85, 1.15, 1.0, 12);
      sph(tailPiv, mEar, 0.036 * s, 0, 0.215 * s, 0.105 * s, 0.8, 1.1, 0.95, 10);
    } else {
      bar(tailPiv, mBody, [0, 0, 0], [0, -0.07 * s, 0.28 * s], 0.048 * s, 10);
      sph(tailPiv, mEar, 0.06 * s, 0, -0.085 * s, 0.285 * s, 0.85, 0.9, 1.7, 12);
      bar(tailPiv, mEar, [0, -0.04 * s, 0.10 * s], [0, -0.070 * s, 0.25 * s], 0.035 * s, 8);
    }
    const size = { height: +(headY + headR + (sp.earType === 'point' ? headR * 0.9 : 0)).toFixed(3), length: +((bodyLenC + 2 * bodyR) * 1.7).toFixed(3), s };
    const api = {
      group: g, size, t: 0,
      collarWorldLocal: [0, collarY, collarZ],
      update(dt, S, phase, amp) {
        api.t += dt;
        const spd = Math.abs(S.vF || 0);
        tailPiv.rotation.y = Math.sin(api.t * (7.5 + spd * 1.5)) * (0.45 + Math.min(0.3, spd * 0.06));
        const bob = Math.abs(Math.sin(phase)) * 0.018 * s * amp;
        bodyG.position.y = bob;
        head.rotation.z = Math.sin(phase) * 0.04 * amp;
        head.rotation.x = Math.sin(phase * 2) * 0.025 * amp;
        for (const L of legs) L.piv.rotation.x = Math.sin(phase + L.phase) * 0.62 * amp;
      },
    };
    return api;
  }

  // ==========================================================================
  // 1) 도보 + 강아지 산책 (walk)
  // ==========================================================================
  function buildWalk(k) {
    const g = new THREE.Group();
    const human = buildHuman(k, { height: 1.72, jacket: '#f2a33c', pants: '#2f4261', shoes: '#f4f2ec', hair: '#2c1e16', cap: { crown: '#1d8c99' }, backpack: '#2b7f92' });
    g.add(human.group);
    const leashMat = k.std('#d63a2f', { roughness: 0.6, env: false });
    const breedWraps = {};
    BREEDS.forEach((b) => {
      const spec = DOG_SPECS[b.id];
      const wrap = new THREE.Group(); g.add(wrap);
      const dog = buildDog(k, b.id);
      const dx = 0.52 + 0.24 * spec.s, dz = -0.16 - 0.24 * spec.s;
      dog.group.position.set(dx, 0, dz);
      wrap.add(dog.group);
      const collar = dog.collarWorldLocal;
      const hand = new THREE.Vector3(0.27, 0.99, -0.48);
      const col = new THREE.Vector3(dx + collar[0], collar[1], dz + collar[2]);
      const mid = hand.clone().add(col).multiplyScalar(0.5); mid.y -= 0.13;
      const curve = new THREE.QuadraticBezierCurve3(hand, mid, col);
      const leash = mesh(g, new THREE.TubeGeometry(curve, 14, 0.014, 5, false), leashMat);
      leash.visible = false;
      breedWraps[b.id] = { wrap, dog, leash, spec };
    });
    const model = {
      group: g, activeDog: 'shiba',
      setDogBreed(id) {
        this.activeDog = breedWraps[id] ? id : 'shiba';
        for (const key in breedWraps) { const on = key === this.activeDog; breedWraps[key].wrap.visible = on; breedWraps[key].leash.visible = on; }
      },
      update(dt, S) {
        const v = S.vF || 0;
        const phase = S.wheelSpin * 3.05;
        const amp = clamp(Math.abs(v) / 1.3, 0, 1);
        human.update(phase, amp, { armL: 0.04, elbowL: 0.25, swingL: 1.0, armR: 0.56, elbowR: 0.58, swingR: 0.10 });
        const bw = breedWraps[this.activeDog] || breedWraps.shiba;
        bw.dog.update(dt, S, phase * 1.22, amp);
      },
      dogInfo() {
        const bw = breedWraps[this.activeDog];
        return { active: this.activeDog, visibleCount: Object.values(breedWraps).filter((x) => x.wrap.visible).length,
          scale: bw.spec.s, color: bw.spec.body, bbox: bw.dog.size };
      },
    };
    model.setDogBreed('shiba');
    return model;
  }

  // ==========================================================================
  // 2) 전동 킥보드 (scooter)
  // ==========================================================================
  function buildScooter(k) {
    const g = new THREE.Group();
    const lean = new THREE.Group(); g.add(lean);
    const deckM = k.std('#2b3038', { roughness: 0.85, env: false });
    const frameM = k.std('#cfd4dc', { roughness: 0.28, metalness: 0.9, envMapIntensity: 1.4 });
    const accent = k.phys('#18a6b8', { roughness: 0.35, metalness: 0.3, clearcoat: 0.7 });
    const rubber = k.std('#141619', { roughness: 0.95, env: false });
    const blackM = k.std('#20242c', { roughness: 0.5, env: false });
    const headM = k.head(k.glow('#fff6d8', '#fff1c4', 1.2, { roughness: 0.25 }));
    const tailM = k.tail(k.glow('#5e1010', '#ff2a1a', 0.9, { roughness: 0.35 }));
    const revM = k.rev(k.glow('#cfd4dc', '#ffffff', 0.0, { roughness: 0.3 }));
    // steering group
    const steerG = new THREE.Group(); steerG.position.set(0, 0.14, -0.56); lean.add(steerG);
    const fw = makeWheel(k, { r: 0.14, w: 0.075, rimRatio: 0.52, spokes: 4, rim: '#3a4048', rimDark: '#d7dde6', tireMat: rubber });
    steerG.add(fw.pivot);
    for (const sd of [-1, 1]) bar(steerG, frameM, [sd * 0.055, 0.02, 0], [sd * 0.045, 0.34, 0.055], 0.018, 8);
    bar(steerG, frameM, [0, 0.30, 0.05], [0, 1.0, 0.11], 0.027, 10);
    cyl(steerG, frameM, 0.021, 0.021, 0.56, 0, 1.00, 0.11, 0, 0, PI / 2, 10);
    for (const sd of [-1, 1]) {
      cyl(steerG, rubber, 0.034, 0.034, 0.115, sd * 0.24, 1.00, 0.11, 0, 0, PI / 2, 10);
      box(steerG, rubber, 0.05, 0.022, 0.07, sd * 0.15, 0.985, 0.06, 0.25, 0, 0);
    }
    box(steerG, frameM, 0.11, 0.055, 0.07, 0, 1.00, 0.11);
    cyl(steerG, blackM, 0.055, 0.062, 0.065, 0, 0.90, 0.02, PI / 2, 0, 0, 14);
    cyl(steerG, headM, 0.043, 0.043, 0.012, 0, 0.90, -0.018, PI / 2, 0, 0, 14);
    // deck & battery
    box(lean, deckM, 0.185, 0.05, 0.94, 0, 0.175, 0.03);
    box(lean, frameM, 0.175, 0.028, 0.90, 0, 0.142, 0.03);
    box(lean, accent, 0.195, 0.04, 0.34, 0, 0.17, -0.30);
    box(lean, accent, 0.195, 0.036, 0.12, 0, 0.17, 0.48);
    box(lean, k.std('#313845', { roughness: 0.65, env: false }), 0.13, 0.06, 0.42, 0, 0.105, 0.10);
    // rear wheel + fender
    const rwP = new THREE.Group(); rwP.position.set(0, 0.135, 0.46); lean.add(rwP);
    const rw = makeWheel(k, { r: 0.135, w: 0.075, rimRatio: 0.5, spokes: 4, rim: '#3a4048', rimDark: '#d7dde6', tireMat: rubber });
    rwP.add(rw.pivot);
    const fender = mesh(lean, new THREE.TorusGeometry(0.155, 0.028, 5, 14, PI * 0.95), accent);
    fender.position.set(0, 0.135, 0.46); fender.rotation.set(0, PI / 2, 0.02); fender.scale.set(1, 1, 1.25);
    box(lean, blackM, 0.07, 0.045, 0.03, 0, 0.30, 0.585);
    box(lean, tailM, 0.05, 0.025, 0.015, 0, 0.30, 0.602);
    box(lean, revM, 0.035, 0.018, 0.012, 0, 0.255, 0.590);
    bar(lean, frameM, [-0.07, 0.16, 0.14], [-0.14, 0.02, 0.24], 0.012, 6);
    // rider
    const rider = new THREE.Group(); lean.add(rider);
    const jacket = k.std('#ef6c4d', { roughness: 0.65, env: false });
    const pants = k.std('#2e3e59', { roughness: 0.85, env: false });
    const skin = k.std('#f0c39e', { roughness: 0.75, env: false });
    const helmet = k.phys('#f2f4f6', { roughness: 0.25, metalness: 0.15, clearcoat: 0.9 });
    const visor = k.phys('#0d1a26', { roughness: 0.08, metalness: 0.5, envMapIntensity: 1.0, transparent: true, opacity: 0.92 });
    const shoe = k.std('#232830', { roughness: 0.7, env: false });
    for (const [sd, footZ] of [[-1, -0.20], [1, 0.20]]) {
      const hip = [sd * 0.10, 1.03, 0.04], foot = [sd * 0.11, 0.255, footZ], knee = [sd * 0.125, 0.66, (footZ - 0.04) * 0.5 - 0.08];
      barBox(rider, pants, hip, knee, 0.145, 0.16);
      barBox(rider, pants, knee, foot, 0.12, 0.135);
      box(rider, shoe, 0.135, 0.085, 0.25, foot[0], 0.245, foot[2] - 0.04);
    }
    barBox(rider, jacket, [0, 1.03, 0.04], [0, 1.44, -0.10], 0.40, 0.24);
    sph(rider, jacket, 0.22, 0, 1.43, -0.10, 1.0, 0.55, 0.62);
    box(rider, k.std('#245e75', { roughness: 0.7, env: false }), 0.28, 0.34, 0.13, 0, 1.27, 0.13, -0.25, 0, 0);
    const headG = new THREE.Group(); headG.position.set(0, 1.57, -0.14); rider.add(headG);
    sph(headG, skin, 0.12, 0, 0, 0, 1, 1.05, 0.95);
    sph(headG, helmet, 0.155, 0, 0.025, 0.005, 1.0, 1.0, 1.05);
    box(headG, visor, 0.21, 0.085, 0.06, 0, 0.015, -0.125);
    for (const sd of [-1, 1]) {
      const sh = [sd * 0.22, 1.41, -0.10], el = [sd * 0.27, 1.26, -0.27], ha = [sd * 0.225, 1.145, -0.44];
      barBox(rider, jacket, sh, el, 0.115, 0.115);
      barBox(rider, jacket, el, ha, 0.10, 0.10);
      sph(rider, skin, 0.05, ha[0], ha[1], ha[2]);
    }
    function update(dt, S) {
      const dist = S.wheelSpin;
      fw.spin.rotation.x = -dist / 0.14; rw.spin.rotation.x = -dist / 0.135;
      steerG.rotation.y = -S.steer * 1.15;
      const targetLean = -S.steer * clamp(Math.abs(S.vF) / 8, 0, 1) * 0.22 * (S.vF < 0 ? -1 : 1);
      lean.rotation.z += (targetLean - lean.rotation.z) * Math.min(1, dt * 6);
      rider.position.y = Math.sin(dist * 9) * 0.006;
    }
    return { group: g, update };
  }

  // ==========================================================================
  // 3) 자전거 (bicycle)
  // ==========================================================================
  function buildBicycle(k) {
    const g = new THREE.Group();
    const lean = new THREE.Group(); g.add(lean);
    const frameM = k.phys('#1d9a8b', { roughness: 0.32, metalness: 0.55, clearcoat: 0.8, clearcoatRoughness: 0.15 });
    const steel = k.std('#cfd4da', { roughness: 0.25, metalness: 0.9, envMapIntensity: 1.3 });
    const dark = k.std('#20242b', { roughness: 0.6, metalness: 0.3, env: false });
    const tire = k.std('#141619', { roughness: 0.95, env: false });
    const leather = k.std('#3a2a20', { roughness: 0.8, env: false });
    const wicker = k.std('#b98a55', { roughness: 0.85, env: false });
    const headM = k.head(k.glow('#fff4d4', '#fff0c2', 1.0, { roughness: 0.25 }));
    const tailM = k.tail(k.glow('#5e1010', '#ff2a1a', 0.9, { roughness: 0.35 }));
    const R_W = 0.345;
    const mkBWheel = () => makeWheel(k, { r: R_W, w: 0.045, rimRatio: 0.80, spokes: 6, rim: '#d4dae2', rimDark: '#2a2e36', tireMat: tire, spokeLen: 0.94 });
    const rw = mkBWheel(); rw.pivot.position.set(0, R_W, 0.52); lean.add(rw.pivot);
    const steerG = new THREE.Group(); steerG.position.set(0, R_W, -0.54); lean.add(steerG);
    const fw = mkBWheel(); steerG.add(fw.pivot);
    for (const sd of [-1, 1]) bar(steerG, frameM, [sd * 0.055, 0, 0], [sd * 0.035, 0.42, 0.10], 0.017, 8);
    bar(steerG, frameM, [0, 0.38, 0.085], [0, 0.47, 0.10], 0.025, 10);
    bar(steerG, steel, [0, 0.45, 0.10], [0, 0.56, 0.12], 0.019, 8);
    cyl(steerG, steel, 0.018, 0.018, 0.52, 0, 0.57, 0.12, 0, 0, PI / 2, 8);
    for (const sd of [-1, 1]) cyl(steerG, dark, 0.033, 0.033, 0.11, sd * 0.22, 0.57, 0.12, 0, 0, PI / 2, 8);
    box(steerG, wicker, 0.34, 0.22, 0.26, 0, 0.36, -0.26);
    box(steerG, k.std('#8d6a3f', { roughness: 0.9, env: false }), 0.30, 0.02, 0.22, 0, 0.475, -0.26);
    cyl(steerG, headM, 0.045, 0.045, 0.03, 0, 0.33, -0.395, PI / 2, 0, 0, 12);
    // frame
    const BB = [0, 0.31, 0.03], headTop = [0, 0.78, -0.44], headBot = [0, 0.62, -0.38];
    bar(lean, frameM, headBot, BB, 0.03, 8);
    bar(lean, frameM, headTop, [0, 0.86, 0.27], 0.028, 8);
    bar(lean, frameM, BB, [0, 0.86, 0.27], 0.028, 8);
    bar(lean, frameM, [0, 0.86, 0.27], [0, 0.98, 0.30], 0.021, 8);
    for (const sd of [-1, 1]) {
      bar(lean, frameM, [sd * 0.05, BB[1], BB[2]], [sd * 0.07, R_W, 0.52], 0.017, 6);
      bar(lean, frameM, [sd * 0.025, 0.80, 0.26], [sd * 0.07, R_W, 0.52], 0.016, 6);
    }
    box(lean, leather, 0.17, 0.065, 0.28, 0, 0.995, 0.30);
    sph(lean, leather, 0.10, 0, 0.99, 0.19, 1.0, 0.45, 1.15);
    box(lean, steel, 0.16, 0.02, 0.32, 0, 0.78, 0.62);
    for (const sd of [-1, 1]) bar(lean, steel, [sd * 0.06, 0.78, 0.62], [sd * 0.07, R_W, 0.54], 0.010, 6);
    box(lean, dark, 0.06, 0.05, 0.03, 0, 0.74, 0.80);
    box(lean, tailM, 0.045, 0.028, 0.015, 0, 0.74, 0.818);
    // crank
    const crank = new THREE.Group(); crank.position.set(BB[0], BB[1], BB[2]); lean.add(crank);
    cyl(crank, dark, 0.105, 0.105, 0.02, 0.055, 0, 0, 0, 0, PI / 2, 18);
    box(crank, steel, 0.03, 0.17, 0.035, 0.075, -0.085, 0);
    box(crank, steel, 0.03, 0.17, 0.035, -0.075, 0.085, 0);
    box(crank, dark, 0.085, 0.028, 0.07, 0.115, -0.17, 0);
    box(crank, dark, 0.085, 0.028, 0.07, -0.115, 0.17, 0);
    // rider
    const rider = new THREE.Group(); lean.add(rider);
    const jacket = k.std('#f07b3f', { roughness: 0.65, env: false });
    const pants = k.std('#313d52', { roughness: 0.85, env: false });
    const skin = k.std('#f0c39e', { roughness: 0.75, env: false });
    const helmet = k.phys('#f1f3f5', { roughness: 0.25, metalness: 0.15, clearcoat: 0.9 });
    const visor = k.phys('#0d1a26', { roughness: 0.08, metalness: 0.5, envMapIntensity: 1.0, transparent: true, opacity: 0.92 });
    const shoe = k.std('#232830', { roughness: 0.7, env: false });
    barBox(rider, jacket, [0, 1.02, 0.24], [0, 1.36, -0.10], 0.38, 0.23);
    sph(rider, jacket, 0.21, 0, 1.35, -0.10, 1.0, 0.55, 0.65);
    box(rider, k.std('#264d62', { roughness: 0.7, env: false }), 0.26, 0.30, 0.12, 0, 1.22, 0.14, -0.38, 0, 0);
    const headG = new THREE.Group(); headG.position.set(0, 1.47, -0.15); rider.add(headG);
    sph(headG, skin, 0.115, 0, 0, 0, 1, 1.05, 0.95);
    sph(headG, helmet, 0.15, 0, 0.025, 0.005, 1.0, 1.0, 1.08);
    box(headG, visor, 0.20, 0.08, 0.06, 0, 0.015, -0.125);
    for (const sd of [-1, 1]) {
      const sh = [sd * 0.20, 1.33, -0.07], el = [sd * 0.23, 1.14, -0.22], ha = [sd * 0.21, 0.93, -0.39];
      barBox(rider, jacket, sh, el, 0.11, 0.11);
      barBox(rider, jacket, el, ha, 0.095, 0.095);
      sph(rider, skin, 0.048, ha[0], ha[1], ha[2]);
    }
    // IK legs
    const L1 = 0.43, L2 = 0.45;
    const thighL = mesh(rider, new THREE.BoxGeometry(0.135, L1, 0.145), pants);
    const thighR = mesh(rider, new THREE.BoxGeometry(0.135, L1, 0.145), pants);
    const shinL = mesh(rider, new THREE.BoxGeometry(0.115, L2, 0.13), pants);
    const shinR = mesh(rider, new THREE.BoxGeometry(0.115, L2, 0.13), pants);
    for (const shin of [shinL, shinR]) {
      const sh = box(shin, shoe, 0.12, 0.085, 0.24, 0, -L2 / 2 - 0.015, -0.04);
      sh.castShadow = true;
    }
    // knee joints
    for (const [x, mat] of [[-0.105, pants], [0.105, pants]]) sph(rider, mat, 0.072, x, 0, 0);
    function update(dt, S) {
      const dist = S.wheelSpin;
      const a = -dist / R_W * 0.52;
      fw.spin.rotation.x = -dist / R_W; rw.spin.rotation.x = -dist / R_W;
      crank.rotation.x = a;
      steerG.rotation.y = -S.steer * 1.0;
      const c = Math.cos(a), s = Math.sin(a);
      const pL = [-0.125, 0.31 + 0.17 * c + 0.055, 0.03 + 0.17 * s];
      const pR = [0.125, 0.31 - 0.17 * c + 0.055, 0.03 - 0.17 * s];
      const hipL = [-0.105, 0.97, 0.29], hipR = [0.105, 0.97, 0.29];
      const kL = ik2(hipL, pL, L1, L2), kR = ik2(hipR, pR, L1, L2);
      placeSeg(thighL, hipL, kL); placeSeg(shinL, kL, pL);
      placeSeg(thighR, hipR, kR); placeSeg(shinR, kR, pR);
      const targetLean = -S.steer * clamp(Math.abs(S.vF) / 6, 0, 1) * 0.20 * (S.vF < 0 ? -1 : 1);
      lean.rotation.z += (targetLean - lean.rotation.z) * Math.min(1, dt * 6);
    }
    return { group: g, update };
  }

  // ==========================================================================
  // 4) 오토바이 (motorcycle) — 코너링 린
  // ==========================================================================
  function buildMotorcycle(k) {
    const g = new THREE.Group();
    const lean = new THREE.Group(); g.add(lean);
    const paint = k.phys('#1f52c9', { roughness: 0.26, metalness: 0.5, clearcoat: 1.0, clearcoatRoughness: 0.05, envMapIntensity: 1.35 });
    const paintW = k.phys('#f2f4f8', { roughness: 0.3, metalness: 0.3, clearcoat: 0.8 });
    const black = k.std('#171b22', { roughness: 0.6, metalness: 0.3, env: false });
    const metal = k.std('#cfd5dd', { roughness: 0.2, metalness: 1.0, envMapIntensity: 1.6 });
    const darkMetal = k.std('#2b3038', { roughness: 0.45, metalness: 0.8 });
    const glassD = k.phys('#0b1620', { roughness: 0.06, metalness: 0.4, transparent: true, opacity: 0.85, envMapIntensity: 1.1 });
    const leather = k.std('#1d2129', { roughness: 0.65, metalness: 0.08, env: false });
    const skin = k.std('#f0c39e', { roughness: 0.75, env: false });
    const headM = k.head(k.glow('#fff6dc', '#fff1c4', 1.2, { roughness: 0.2 }));
    const tailM = k.tail(k.glow('#6e1010', '#ff2a1a', 1.2, { roughness: 0.3 }));
    const revM = k.rev(k.glow('#cfd4dc', '#ffffff', 0.0, { roughness: 0.3 }));
    const R_W = 0.315, R_R = 0.325;
    const rw = makeWheel(k, { r: R_R, w: 0.18, rimRatio: 0.64, spokes: 5, rim: '#cfd6de', rimDark: '#2a2e36' });
    rw.pivot.position.set(0, R_R, 0.72); lean.add(rw.pivot);
    const steerG = new THREE.Group(); steerG.position.set(0, R_W, -0.72); lean.add(steerG);
    const fw = makeWheel(k, { r: R_W, w: 0.13, rimRatio: 0.64, spokes: 5, rim: '#cfd6de', rimDark: '#2a2e36' });
    steerG.add(fw.pivot);
    for (const sd of [-1, 1]) bar(steerG, metal, [sd * 0.085, 0, 0], [sd * 0.085, 0.78, 0.30], 0.026, 10);
    const ff = mesh(steerG, new THREE.TorusGeometry(0.36, 0.035, 5, 16, PI * 0.72), paint);
    ff.position.set(0, 0, 0); ff.rotation.set(0, PI / 2, PI * 0.20);
    for (const sd of [-1, 1]) {
      bar(steerG, darkMetal, [sd * 0.09, 0.70, 0.26], [sd * 0.27, 0.70, 0.31], 0.022, 8);
      cyl(steerG, black, 0.036, 0.036, 0.12, sd * 0.30, 0.70, 0.32, 0, 0, PI / 2, 8);
    }
    cyl(steerG, black, 0.085, 0.10, 0.10, 0, 0.52, -0.20, PI / 2, 0, 0, 14);
    cyl(steerG, headM, 0.07, 0.07, 0.02, 0, 0.52, -0.255, PI / 2, 0, 0, 14);
    // fairing body
    const bodyPts = [[1.03, 0.80], [0.98, 0.62], [0.80, 0.46], [0.45, 0.38], [0.05, 0.36], [-0.40, 0.42], [-0.80, 0.56], [-0.96, 0.78], [-0.92, 0.94], [-0.68, 0.96], [-0.30, 0.86], [0.02, 0.88], [0.22, 1.01], [0.50, 1.03], [0.76, 0.97], [0.94, 0.90]];
    extrude(lean, paint, bodyPts, 0.40, 0.07, 0.07, 2);
    // racing stripes
    for (const sd of [-1, 1]) {
      box(lean, paintW, 0.015, 0.11, 0.58, sd * 0.268, 0.65, -0.18, -0.12, 0, 0);
      box(lean, paintW, 0.015, 0.05, 0.36, sd * 0.24, 0.90, 0.66, 0.05, 0, 0);
    }
    // engine, exhaust, swingarm
    box(lean, darkMetal, 0.34, 0.32, 0.46, 0, 0.44, 0.02);
    box(lean, metal, 0.36, 0.03, 0.30, 0, 0.42, 0.02);
    box(lean, black, 0.30, 0.28, 0.30, 0, 0.62, 0.14); // seat base
    bar(lean, metal, [0.22, 0.36, 0.10], [0.25, 0.55, 0.80], 0.066, 12);
    cyl(lean, darkMetal, 0.052, 0.052, 0.14, 0.252, 0.56, 0.84, 1.05, 0, 0, 12);
    for (const sd of [-1, 1]) bar(lean, darkMetal, [sd * 0.10, 0.42, 0.18], [sd * 0.14, R_R, 0.72], 0.035, 8);
    // seat, windscreen, tail
    box(lean, leather, 0.29, 0.07, 0.46, 0, 0.91, 0.30);
    box(lean, glassD, 0.34, 0.025, 0.34, 0, 1.075, -0.66, -1.05, 0, 0);
    box(lean, black, 0.16, 0.075, 0.03, 0, 0.87, 0.955);
    box(lean, tailM, 0.14, 0.06, 0.02, 0, 0.87, 0.972);
    box(lean, revM, 0.06, 0.035, 0.02, 0, 0.80, 0.955);
    box(lean, black, 0.20, 0.12, 0.03, 0, 0.68, 0.99, 0.25, 0, 0);
    box(lean, k.std('#e9e3d3', { roughness: 0.55, env: false }), 0.16, 0.09, 0.015, 0, 0.68, 1.005, 0.25, 0, 0);
    // rider
    const rider = new THREE.Group(); lean.add(rider);
    barBox(rider, leather, [0, 0.98, 0.28], [0, 1.33, -0.14], 0.38, 0.22);
    sph(rider, leather, 0.21, 0, 1.32, -0.14, 1.0, 0.55, 0.66);
    sph(rider, leather, 0.14, 0, 1.29, 0.02, 0.8, 0.6, 0.8);
    box(rider, paint, 0.06, 0.30, 0.22, 0.18, 1.16, -0.02, 0, 0, 0.3);
    box(rider, paint, 0.06, 0.30, 0.22, -0.18, 1.16, -0.02, 0, 0, -0.3);
    const helmet = new THREE.Group(); helmet.position.set(0, 1.47, -0.22); rider.add(helmet);
    sph(helmet, paintW, 0.15, 0, 0, 0, 1, 1, 1.04);
    box(helmet, visorMat(k), 0.20, 0.08, 0.055, 0, 0.01, -0.128);
    box(helmet, paint, 0.07, 0.02, 0.28, 0, 0.14, 0.0);
    function visorMat(kk) { return kk.phys('#0b1620', { roughness: 0.06, metalness: 0.5, envMapIntensity: 1.0, transparent: true, opacity: 0.94 }); }
    for (const sd of [-1, 1]) {
      const sh = [sd * 0.21, 1.31, -0.12], el = [sd * 0.28, 1.10, -0.24], ha = [sd * 0.30, 1.02, -0.41];
      barBox(rider, leather, sh, el, 0.11, 0.11);
      barBox(rider, leather, el, ha, 0.095, 0.095);
      sph(rider, black, 0.052, ha[0], ha[1], ha[2]);
      const hip = [sd * 0.11, 0.97, 0.24], knee = [sd * 0.25, 0.76, 0.06], foot = [sd * 0.25, 0.42, 0.12];
      barBox(rider, leather, hip, knee, 0.15, 0.16);
      barBox(rider, leather, knee, foot, 0.12, 0.135);
      box(rider, black, 0.13, 0.09, 0.26, sd * 0.25, 0.40, 0.07);
      box(rider, metal, 0.06, 0.02, 0.16, sd * 0.25, 0.34, 0.10);
    }
    function update(dt, S) {
      const dist = S.wheelSpin;
      fw.spin.rotation.x = -dist / R_W; rw.spin.rotation.x = -dist / R_R;
      steerG.rotation.y = -S.steer * 0.85;
      const sp = Math.abs(S.vF || 0);
      const targetLean = -S.steer * clamp(sp / 7, 0, 1) * 0.45 * (S.vF < 0 ? -1 : 1);
      lean.rotation.z += (targetLean - lean.rotation.z) * Math.min(1, dt * 5.5);
      const targetPitch = (S.braking ? 0.02 : 0) + (S.throttle ? -0.025 : 0);
      lean.rotation.x += (targetPitch - lean.rotation.x) * Math.min(1, dt * 5);
    }
    return { group: g, update };
  }

  // ==========================================================================
  // 5) 승용차 (car) — v3 모델 그대로
  // ==========================================================================
  function buildCar(k) {
    const g = new THREE.Group();
    const body = new THREE.Group(); g.add(body);
    const paintMat = k.phys('#e8471c', { roughness: 0.28, metalness: 0.45, clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.35 });
    const paintDark = k.phys('#23272e', { roughness: 0.4, metalness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.15, envMapIntensity: 0.9 });
    const glassMat = k.phys('#060d14', { roughness: 0.05, metalness: 0.42, clearcoat: 1.0, clearcoatRoughness: 0.03, envMapIntensity: 0.95, transparent: true, opacity: 0.94 });
    const blackTrim = k.std('#171a20', { roughness: 0.55, metalness: 0.25 });
    const tireMat = k.std('#121418', { roughness: 0.96, metalness: 0.0, env: false });
    const rimMat = k.std('#d9e0e8', { roughness: 0.2, metalness: 0.95, envMapIntensity: 1.7 });
    const rimDark = k.std('#2a2e36', { roughness: 0.35, metalness: 0.8, envMapIntensity: 1.0 });
    const headMat = k.head(k.glow('#fff6d8', '#fff1c4', 1.2, { roughness: 0.2 }));
    const drlMat = k.glow('#e8f1ff', '#cfe4ff', 0.8, { roughness: 0.3 });
    const tailMat = k.tail(k.glow('#6e1010', '#ff2a1a', 1.2, { roughness: 0.35 }));
    const reverseMat = k.rev(k.glow('#cfd4dc', '#ffffff', 0.0, { roughness: 0.28 }));
    const chromeMat = k.std('#cfd6de', { roughness: 0.16, metalness: 1.0, envMapIntensity: 1.9 });
    const darkGlassMat = k.std('#0d131a', { roughness: 0.15, metalness: 0.6, envMapIntensity: 1.2 });
    const caliperMat = k.std('#f2a11c', { roughness: 0.45, metalness: 0.4 });
    // 차체
    const hullPts = [[2.20, 0.30], [2.32, 0.48], [2.29, 0.68], [2.12, 0.84], [1.72, 0.94], [1.06, 1.00], [0.34, 1.03], [-0.80, 1.04], [-1.74, 1.01], [-2.14, 0.94], [-2.31, 0.74], [-2.27, 0.46], [-2.15, 0.28], [-1.62, 0.22], [1.62, 0.22]];
    extrude(body, paintMat, hullPts, 1.60, 0.125, 0.10, 3);
    extrude(body, glassMat, [[1.06, 1.01], [0.46, 1.44], [-0.34, 1.475], [-0.96, 1.42], [-1.70, 1.01]], 1.42, 0.085, 0.075, 3);
    extrude(body, paintMat, [[0.44, 1.49], [-0.34, 1.525], [-0.96, 1.47], [-0.94, 1.405], [-0.34, 1.455], [0.40, 1.425]], 1.50, 0.05, 0.04, 2);
    for (const side of [-1, 1]) {
      box(body, paintMat, 0.055, 0.075, 1.02, side * 0.765, 1.22, -0.76, -0.77, 0, 0);
      box(body, paintMat, 0.055, 0.085, 0.88, side * 0.765, 1.20, 1.33, 0.74, 0, 0);
      box(body, paintDark, 0.05, 0.52, 0.10, side * 0.775, 1.22, 0.22);
      box(body, chromeMat, 0.03, 0.03, 2.35, side * 0.80, 1.04, 0.05);
      for (const hz of [-0.45, 0.62]) box(body, chromeMat, 0.03, 0.035, 0.22, side * 0.895, 0.93, hz);
      box(body, blackTrim, 0.055, 0.15, 2.15, side * 0.905, 0.31, 0.02);
      for (const wz of [-1.44, 1.46]) {
        const arch = mesh(body, new THREE.TorusGeometry(0.45, 0.06, 6, 20, PI), blackTrim);
        arch.position.set(side * 0.905, 0.37, wz); arch.rotation.y = PI / 2;
      }
      box(body, paintMat, 0.22, 0.115, 0.09, side * 0.985, 1.07, -0.60);
      box(body, paintDark, 0.12, 0.03, 0.04, side * 0.88, 1.05, -0.60);
    }
    box(body, blackTrim, 1.06, 0.17, 0.06, 0, 0.56, -2.40);
    box(body, drlMat, 0.95, 0.035, 0.03, 0, 0.80, -2.42);
    box(body, chromeMat, 1.62, 0.11, 0.1, 0, 0.36, -2.39);
    box(body, chromeMat, 1.62, 0.11, 0.1, 0, 0.36, 2.39);
    const plateMat = k.std('#e9e3d3', { roughness: 0.55, env: false });
    box(body, plateMat, 0.52, 0.13, 0.03, 0, 0.60, 2.405);
    box(body, plateMat, 0.52, 0.13, 0.03, 0, 0.52, -2.415);
    box(body, paintMat, 1.36, 0.05, 0.24, 0, 1.47, 1.62, -0.12, 0, 0);
    for (const side of [-1, 1]) {
      box(body, darkGlassMat, 0.42, 0.15, 0.08, side * 0.60, 0.79, -2.345);
      sph(body, headMat, 0.135, side * 0.60, 0.79, -2.38, 1.3, 0.72, 0.55);
      box(body, darkGlassMat, 0.5, 0.16, 0.07, side * 0.52, 0.90, 2.345);
      box(body, tailMat, 0.40, 0.13, 0.05, side * 0.58, 0.90, 2.385);
      box(body, reverseMat, 0.2, 0.12, 0.05, side * 0.24, 0.90, 2.385);
    }
    box(body, tailMat, 0.62, 0.045, 0.05, 0, 1.15, 2.36);
    // 루프 택시등 "우리동네"
    let signMat = null;
    {
      const c = document.createElement('canvas'); c.width = 256; c.height = 64;
      const x = c.getContext('2d');
      x.fillStyle = '#111827'; x.fillRect(0, 0, 256, 64);
      x.fillStyle = '#ffd166'; x.font = '700 40px Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('우리동네', 128, 34);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      signMat = k.std('#ffffff', { map: t, emissive: C('#ffffff'), emissiveMap: t, emissiveIntensity: 0.9, roughness: 0.5, env: false });
      const dark = k.std('#1f2937', { roughness: 0.6, env: false });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.2, 0.2), [dark, dark, dark, dark, signMat, signMat]);
      sign.position.set(0, 1.63, 0.03); sign.castShadow = true; body.add(sign);
    }
    // wheels (v3 그대로)
    const wheelGeo = new THREE.CylinderGeometry(0.345, 0.345, 0.27, 24); wheelGeo.rotateZ(PI / 2);
    const tireRingGeo = new THREE.TorusGeometry(0.275, 0.07, 8, 22); tireRingGeo.rotateY(PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.215, 0.215, 0.285, 18); rimGeo.rotateZ(PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.30, 10); hubGeo.rotateZ(PI / 2);
    const spokeGeo = new THREE.BoxGeometry(0.30, 0.045, 0.26);
    const caliperGeo = new THREE.BoxGeometry(0.035, 0.14, 0.10);
    const wheels = [];
    const wheelDefs = [[-0.855, 0.345, -1.44, 1], [0.855, 0.345, -1.44, 1], [-0.855, 0.345, 1.46, 0], [0.855, 0.345, 1.46, 0]];
    for (const [wx, wy, wz, isFront] of wheelDefs) {
      const pivot = new THREE.Group(); pivot.position.set(wx, wy, wz); g.add(pivot);
      const spin = new THREE.Group(); pivot.add(spin);
      mesh(spin, wheelGeo, tireMat);
      for (const sx of [-0.09, 0.09]) { const ring = mesh(spin, tireRingGeo, tireMat); ring.position.x = sx; }
      mesh(spin, rimGeo, rimDark);
      mesh(spin, hubGeo, darkGlassMat);
      for (let j = 0; j < 5; j++) for (const da of [-0.13, 0.13]) {
        const sp = mesh(spin, spokeGeo, rimMat); sp.rotation.x = j / 5 * PI * 2 + da;
      }
      const cal = mesh(pivot, caliperGeo, caliperMat); cal.position.set(wx > 0 ? 0.085 : -0.085, 0.06, 0.10);
      wheels.push({ pivot, spin, isFront });
    }
    function update(dt, S, env) {
      body.rotation.z = S.roll; body.rotation.x = S.pitch;
      const ang = S.wheelSpin / 0.345;
      for (const w of wheels) { w.spin.rotation.x = -ang; if (w.isFront) w.pivot.rotation.y = -S.steer * 1.0; }
      const hl = env && env.headlight !== undefined ? env.headlight : 0;
      if (signMat) signMat.emissiveIntensity = 0.5 + hl * 1.4;
    }
    return { group: g, update };
  }

  // ------------------------------------------------------------------ 빌드 레지스트리
  const builders = { walk: buildWalk, scooter: buildScooter, bicycle: buildBicycle, motorcycle: buildMotorcycle, car: buildCar };

  function buildAll(scene, envTex) {
    const list = [], byId = {};
    for (const preset of PRESETS) {
      const k = createKit(envTex);
      const fn = builders[preset.id];
      if (!fn) throw new Error('missing vehicle builder: ' + preset.id);
      const model = fn(k, envTex) || {};
      model.id = preset.id; model.preset = preset; model.phys = preset.phys;
      model.group.name = 'vehicle:' + preset.id;
      model.group.visible = (preset.id === 'car');
      model.lights = { head: k.headMats, tail: k.tailMats, rev: k.revMats };
      model.envMats = k.envMats;
      model.update = model.update || function () {};
      scene.add(model.group);
      list.push(model); byId[preset.id] = model;
    }
    return { list, byId, breeds: BREEDS, presets: PRESETS, dogSpecs: DOG_SPECS };
  }

  global.Vehicles = {
    PRESETS, PRESET_MAP, BREEDS, DOG_SPECS, builders, createKit, buildAll, makeWheel, buildHuman, buildDog,
    h: { mesh, box, cyl, sph, cap, bar, barBox, placeSeg, extrude, extrudeRing, stadiumPts, ik2, makeWheel },
  };
})(window);
