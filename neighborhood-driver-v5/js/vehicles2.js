/* ==========================================================================
 * 우리동네 드라이버 v4 — vehicles2.js (고급 8종 모델)
 *  · 리어커(cart) / 탱크(tank) / 장갑차(apc) / 비행기(plane) / 헬기(helicopter)
 *  · 브랜드풍 오리지널 3종: 그랜드 세단(H) / 쏘렌 SUV(K) / 모델Z EV(T)
 *    — 실제 로고·상표명 없이 실루엣·램프 감성만 살린 패러디 네이밍/디자인
 * ========================================================================== */
(function (global) {
  'use strict';
  const V = global.Vehicles;
  const H = V.h;
  const { mesh, box, cyl, sph, cap, bar, barBox, placeSeg, extrude, extrudeRing, stadiumPts, makeWheel } = H;
  const THREE = global.THREE;
  const PI = Math.PI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ==========================================================================
  // 6) 리어커 (cart)
  // ==========================================================================
  V.builders.cart = function (k) {
    const g = new THREE.Group();
    const steel = k.std('#4d535b', { roughness: 0.48, metalness: 0.75, envMapIntensity: 0.9 });
    const steelDark = k.std('#2d3238', { roughness: 0.55, metalness: 0.65 });
    const wood = k.std('#b88752', { roughness: 0.82, metalness: 0.0, env: false });
    const woodD = k.std('#9a6f40', { roughness: 0.85, metalness: 0.0, env: false });
    const woodL = k.std('#c79a63', { roughness: 0.82, metalness: 0.0, env: false });
    const rubber = k.std('#15171b', { roughness: 0.95, env: false });
    const tailM = k.tail(k.glow('#5e1010', '#ff2a1a', 0.8, { roughness: 0.35 }));
    const wheels = [];
    for (const sd of [-1, 1]) {
      const w = makeWheel(k, { r: 0.42, w: 0.065, rimRatio: 0.78, spokes: 8, rim: '#d6dbe2', rimDark: '#3a3f47', tireMat: rubber, spokeLen: 0.92 });
      w.pivot.position.set(sd * 0.76, 0.42, 0.68); g.add(w.pivot); wheels.push(w);
    }
    cyl(g, steelDark, 0.035, 0.035, 1.55, 0, 0.42, 0.68, 0, 0, PI / 2, 10);
    // bed planks
    const bedY = 0.66, plankX = [-0.51, -0.17, 0.17, 0.51];
    plankX.forEach((px, i) => box(g, i % 2 ? wood : woodL, 0.305, 0.065, 1.72, px, bedY, 0.72));
    for (const sd of [-1, 1]) {
      box(g, steel, 0.07, 0.085, 1.86, sd * 0.72, 0.60, 0.72);
      box(g, steel, 0.055, 0.24, 0.055, sd * 0.72, 0.76, 1.60);
      box(g, steel, 0.055, 0.22, 0.055, sd * 0.72, 0.75, -0.14);
    }
    box(g, steel, 1.50, 0.06, 0.07, 0, 0.60, 0.0);
    box(g, steel, 1.50, 0.06, 0.07, 0, 0.60, 0.68);
    box(g, steel, 1.50, 0.06, 0.07, 0, 0.60, 1.60);
    box(g, woodD, 1.42, 0.10, 0.045, 0, 0.86, 1.62);
    box(g, woodD, 1.42, 0.10, 0.045, 0, 0.80, -0.16);
    for (const sd of [-1, 1]) {
      bar(g, steel, [sd * 0.52, 0.66, -0.14], [sd * 0.27, 0.93, -1.14], 0.032, 8);
      bar(g, woodD, [sd * 0.32, 0.905, -0.99], [sd * 0.25, 0.955, -1.28], 0.042, 10);
      // rear tail light small
      box(g, steelDark, 0.07, 0.045, 0.03, sd * 0.55, 0.56, 1.67);
    }
    box(g, tailM, 0.05, 0.025, 0.012, 0.55, 0.56, 1.688);
    // cargo
    const cargo = new THREE.Group(); g.add(cargo); const cy = bedY + 0.033;
    const cardboard = k.std('#c4955d', { roughness: 0.9, env: false });
    const cardboard2 = k.std('#b78752', { roughness: 0.9, env: false });
    const tape = k.std('#e2c38f', { roughness: 0.85, env: false });
    box(cargo, cardboard, 0.58, 0.46, 0.52, -0.30, cy + 0.23, 0.36);
    box(cargo, tape, 0.585, 0.02, 0.10, -0.30, cy + 0.465, 0.36);
    box(cargo, k.std('#efe9dc', { roughness: 0.8, env: false }), 0.15, 0.10, 0.012, -0.30, cy + 0.27, 0.095);
    box(cargo, cardboard2, 0.44, 0.34, 0.40, -0.28, cy + 0.46 + 0.17, 0.40, 0, 0.14, 0);
    box(cargo, tape, 0.445, 0.02, 0.08, -0.28, cy + 0.46 + 0.345, 0.40, 0, 0.14, 0);
    // newspapers stack
    const paper = k.std('#e8e4d8', { roughness: 0.85, env: false });
    const paper2 = k.std('#d8d3c6', { roughness: 0.85, env: false });
    for (let i = 0; i < 4; i++) box(cargo, i % 2 ? paper : paper2, 0.36, 0.045, 0.46, 0.38 + (i % 2 ? 0.01 : -0.01), cy + 0.025 + i * 0.048, 0.26, 0, 0, (i % 2 ? 0.02 : -0.02));
    box(cargo, k.std('#b04a3a', { roughness: 0.7, env: false }), 0.025, 0.21, 0.47, 0.38, cy + 0.095, 0.26);
    // flower pots
    const terra = k.std('#b9653c', { roughness: 0.8, env: false });
    const soil = k.std('#3e2c20', { roughness: 0.95, env: false });
    const leaf1 = k.std('#3f8d4d', { roughness: 0.85, env: false });
    const leaf2 = k.std('#64ad5a', { roughness: 0.85, env: false });
    function pot(x, z, sc, flower) {
      const pg = new THREE.Group(); pg.position.set(x, cy, z); cargo.add(pg);
      cyl(pg, terra, 0.135 * sc, 0.095 * sc, 0.24 * sc, 0, 0.12 * sc, 0, 0, 0, 0, 14);
      cyl(pg, terra, 0.15 * sc, 0.15 * sc, 0.04 * sc, 0, 0.235 * sc, 0, 0, 0, 0, 14);
      cyl(pg, soil, 0.125 * sc, 0.125 * sc, 0.02 * sc, 0, 0.25 * sc, 0, 0, 0, 0, 12);
      for (let i = 0; i < 4; i++) {
        const a = i * 1.57 + 0.4;
        bar(pg, leaf1, [0, 0.25 * sc, 0], [Math.cos(a) * 0.12 * sc, (0.45 + (i % 2) * 0.08) * sc, Math.sin(a) * 0.12 * sc], 0.012 * sc, 6);
        sph(pg, i % 2 ? leaf2 : leaf1, 0.055 * sc, Math.cos(a) * 0.13 * sc, (0.48 + (i % 2) * 0.08) * sc, Math.sin(a) * 0.13 * sc, 1.2, 0.55, 0.85, 10);
      }
      if (flower) {
        const fm = k.std(flower, { roughness: 0.6, env: false });
        sph(pg, fm, 0.035 * sc, 0.03 * sc, 0.56 * sc, 0.02 * sc, 1, 1, 1, 8);
        sph(pg, fm, 0.03 * sc, -0.06 * sc, 0.50 * sc, 0.06 * sc, 1, 1, 1, 8);
      }
    }
    pot(0.38, 0.92, 1.0, '#f06a8a');
    pot(0.12, 1.10, 0.85, '#f6c445');
    // blue tarp bundle & burlap sack
    const tarp = k.std('#3e6fa3', { roughness: 0.8, env: false });
    sph(cargo, tarp, 0.24, -0.30, cy + 0.14, 1.18, 1.15, 0.62, 0.95, 12);
    sph(cargo, k.std('#a9895e', { roughness: 0.95, env: false }), 0.20, 0.02, cy + 0.13, 1.30, 1.05, 0.68, 0.85, 12);
    // puller
    const human = V.buildHuman(k, { height: 1.70, jacket: '#3c7d5a', pants: '#3b4250', shoes: '#2a2622', hair: '#231a14', cap: { crown: '#7a5a37' } });
    human.group.position.set(0, 0, -0.72); g.add(human.group);
    function update(dt, S) {
      for (const w of wheels) w.spin.rotation.x = -S.wheelSpin / 0.42;
      const phase = S.wheelSpin * 3.8;
      const amp = clamp(Math.abs(S.vF || 0) / 1.0, 0, 1);
      human.update(phase, amp, { armL: 0.58, elbowL: 0.34, swingL: 0.04, armR: 0.58, elbowR: 0.34, swingR: 0.04 });
      cargo.rotation.z = Math.sin(phase * 2) * 0.006 * amp;
    }
    return { group: g, update };
  };

  // ==========================================================================
  // 7) 탱크 (tank)
  // ==========================================================================
  V.builders.tank = function (k) {
    const g = new THREE.Group();
    const tilt = new THREE.Group(); g.add(tilt);
    const olive = k.phys('#5b6b3a', { roughness: 0.72, metalness: 0.35, clearcoat: 0.2, clearcoatRoughness: 0.5, envMapIntensity: 0.8 });
    const oliveD = k.std('#45532e', { roughness: 0.8, metalness: 0.3 });
    const oliveL = k.std('#6c7d47', { roughness: 0.78, metalness: 0.28 });
    const steel = k.std('#2b3029', { roughness: 0.55, metalness: 0.75 });
    const rubber = k.std('#1b1e1a', { roughness: 0.95, env: false });
    const gun = k.std('#343a2c', { roughness: 0.45, metalness: 0.75 });
    const headM = k.head(k.glow('#fff2cc', '#ffe7a8', 1.0, { roughness: 0.3 }));
    const tailM = k.tail(k.glow('#6e1010', '#ff2a1a', 0.9, { roughness: 0.35 }));
    const TR = { y0: 0.04, y1: 0.84, z0: -2.08, z1: 2.08, x: 1.10, w: 0.52 };
    const outer = stadiumPts(TR.z0, TR.z1, TR.y0, TR.y1, 8);
    const inner = stadiumPts(TR.z0 + 0.24, TR.z1 - 0.24, TR.y0 + 0.16, TR.y1 - 0.16, 8);
    const spins = [];
    for (const sd of [-1, 1]) {
      const tx = sd * TR.x;
      const belt = extrudeRing(tilt, rubber, outer, inner, TR.w, 0.012, 0.006);
      belt.position.x = tx;
      // track lugs top & bottom
      for (let z = -1.80; z <= 1.81; z += 0.45) {
        box(tilt, steel, 0.54, 0.055, 0.26, tx, TR.y1 + 0.012, z);
        box(tilt, steel, 0.54, 0.055, 0.26, tx, TR.y0 - 0.012, z);
      }
      // front & rear curved lugs (approx)
      for (const ez of [TR.z1 + 0.005, TR.z0 - 0.005]) box(tilt, steel, 0.54, 0.30, 0.055, tx, (TR.y0 + TR.y1) / 2, ez);
      // road wheels (visible through the track opening)
      const zs = [-1.50, -0.90, -0.30, 0.30, 0.90, 1.50];
      for (const z of zs) {
        const w = makeWheel(k, { r: 0.27, w: 0.46, rimRatio: 0.52, spokes: 5, rim: '#6a7550', rimDark: '#1f231c', tire: '#1b1e1a', spokeLen: 0.95 });
        w.pivot.position.set(tx, 0.44, z); tilt.add(w.pivot); spins.push({ w, r: 0.27 });
      }
      for (const z of [-1.86, 1.86]) {
        const w = makeWheel(k, { r: 0.30, w: 0.46, rimRatio: 0.5, spokes: 6, rim: '#7a855d', rimDark: '#1f231c', tire: '#222620' });
        w.pivot.position.set(tx, 0.44, z); tilt.add(w.pivot); spins.push({ w, r: 0.30 });
      }
      // side skirts + ERA bricks
      box(tilt, oliveD, 0.055, 0.44, 3.5, sd * 1.385, 0.86, 0.0);
      for (let i = 0; i < 5; i++) box(tilt, i % 2 ? oliveL : olive, 0.085, 0.30, 0.50, sd * 1.41, 0.86, -1.15 + i * 0.58);
    }
    // hull
    const hullPts = [[2.02, 0.52], [1.48, 1.10], [0.55, 1.22], [-1.82, 1.22], [-2.04, 1.02], [-2.04, 0.52]];
    extrude(tilt, olive, hullPts, 2.06, 0.045, 0.04, 2);
    // front glacis add-on armor + spare links
    box(tilt, oliveL, 1.90, 0.07, 0.80, 0, 0.825, -1.75, -0.82, 0, 0);
    for (const dx of [-0.42, 0, 0.42]) box(tilt, steel, 0.24, 0.14, 0.05, dx, 0.86, -1.80, -0.82, 0, 0);
    // fender stowage
    for (const sd of [-1, 1]) {
      box(tilt, oliveD, 0.36, 0.18, 0.82, sd * 0.84, 1.32, -1.20);
      box(tilt, oliveD, 0.36, 0.18, 0.72, sd * 0.84, 1.32, 1.28);
      box(tilt, steel, 0.06, 0.08, 3.2, sd * 0.88, 1.26, 0.05);
      // tow cable
      bar(tilt, steel, [sd * 0.98, 1.02, -1.4], [sd * 0.98, 1.02, 1.3], 0.025, 6);
    }
    // headlights / tail lights
    for (const sd of [-1, 1]) {
      box(tilt, steel, 0.20, 0.16, 0.12, sd * 0.86, 1.06, -2.02);
      cyl(tilt, headM, 0.075, 0.075, 0.03, sd * 0.86, 1.06, -2.085, PI / 2, 0, 0, 12);
      box(tilt, tailM, 0.14, 0.08, 0.03, sd * 0.82, 1.10, 2.055);
      bar(tilt, steel, [sd * 0.62, 0.68, -2.05], [sd * 0.62, 0.86, -2.11], 0.03, 6); // tow hook
    }
    // rear exhaust box
    box(tilt, steel, 0.85, 0.22, 0.14, 0, 0.98, 2.07);
    for (let i = -2; i <= 2; i++) box(tilt, k.std('#171a16', { roughness: 0.8, env: false }), 0.09, 0.16, 0.03, i * 0.16, 0.98, 2.15);
    // turret
    const turret = new THREE.Group(); turret.position.set(0, 1.22, -0.08); tilt.add(turret);
    cyl(turret, oliveD, 0.92, 0.98, 0.08, 0, 0.04, 0, 0, 0, 0, 24);
    extrude(turret, olive, [[0.95, 0.08], [0.82, 0.42], [0.36, 0.62], [-0.62, 0.60], [-1.0, 0.36], [-1.05, 0.08]], 1.50, 0.09, 0.08, 2);
    // turret side cheeks
    for (const sd of [-1, 1]) {
      box(turret, oliveD, 0.10, 0.34, 1.05, sd * 0.77, 0.33, -0.18, 0, 0, sd * -0.10);
      box(turret, oliveL, 0.34, 0.06, 0.42, sd * 0.58, 0.60, 0.08);
    }
    // bustle rack
    box(turret, gun, 0.98, 0.20, 0.34, 0, 0.36, 1.10);
    box(turret, steel, 1.02, 0.03, 0.03, 0, 0.47, 1.26);
    // cupola + loader hatch
    cyl(turret, oliveD, 0.27, 0.29, 0.16, 0.34, 0.68, 0.16, 0, 0, 0, 16);
    cyl(turret, oliveL, 0.24, 0.24, 0.035, 0.34, 0.78, 0.16, 0, 0, 0, 16);
    box(turret, gun, 0.10, 0.05, 0.16, 0.44, 0.72, -0.02);
    box(turret, oliveD, 0.42, 0.06, 0.42, -0.34, 0.65, 0.12);
    // mantlet + barrel
    box(turret, gun, 0.56, 0.34, 0.36, 0, 0.36, -0.88);
    cyl(turret, gun, 0.085, 0.078, 2.90, 0, 0.36, -2.25, PI / 2, 0, 0, 14);
    cyl(turret, gun, 0.115, 0.115, 0.50, 0, 0.36, -2.10, PI / 2, 0, 0, 14);
    cyl(turret, gun, 0.125, 0.12, 0.34, 0, 0.36, -3.60, PI / 2, 0, 0, 14);
    box(turret, steel, 0.28, 0.18, 0.06, 0, 0.36, -3.80);
    // antenna
    bar(turret, steel, [-0.55, 0.58, 0.45], [-0.64, 2.42, 0.58], 0.012, 6);
    cyl(turret, oliveD, 0.05, 0.06, 0.10, -0.55, 0.61, 0.45, 0, 0, 0, 8);
    let tYaw = 0;
    function update(dt, S) {
      for (const { w, r } of spins) w.spin.rotation.x = -S.wheelSpin / r;
      const target = clamp(S.steer * 0.95, -0.95, 0.95);
      tYaw += (target - tYaw) * Math.min(1, dt * 3.2);
      turret.rotation.y = -tYaw;
      tilt.rotation.z = (tilt.rotation.z || 0) + ((-S.steer * 0.025) - (tilt.rotation.z || 0)) * Math.min(1, dt * 5);
      tilt.rotation.x = (S.pitch || 0) * 0.6;
    }
    return { group: g, update };
  };

  // ==========================================================================
  // 8) 장갑차 (apc, 8륜)
  // ==========================================================================
  V.builders.apc = function (k) {
    const g = new THREE.Group();
    const tilt = new THREE.Group(); g.add(tilt);
    const body = k.phys('#6d7551', { roughness: 0.78, metalness: 0.3, clearcoat: 0.15, clearcoatRoughness: 0.5, envMapIntensity: 0.8 });
    const dark = k.std('#4e563b', { roughness: 0.85, metalness: 0.25 });
    const light = k.std('#858c67', { roughness: 0.8, metalness: 0.25 });
    const sand = k.std('#b1a06f', { roughness: 0.85, metalness: 0.1 });
    const steel = k.std('#2c312d', { roughness: 0.55, metalness: 0.7 });
    const glass = k.std('#0f1a22', { roughness: 0.15, metalness: 0.5, envMapIntensity: 1.0 });
    const headM = k.head(k.glow('#fff2cc', '#ffe7a8', 1.0, { roughness: 0.3 }));
    const tailM = k.tail(k.glow('#6e1010', '#ff2a1a', 0.9, { roughness: 0.35 }));
    const revM = k.rev(k.glow('#cfd4dc', '#ffffff', 0.0, { roughness: 0.3 }));
    const R_W = 0.47;
    const wheels = [], steerWheels = [];
    const zs = [-1.72, -0.60, 0.52, 1.64];
    for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) {
      const w = makeWheel(k, { r: R_W, w: 0.34, rimRatio: 0.56, spokes: 5, rim: '#8b8f78', rimDark: '#30342c', tire: '#171915' });
      w.pivot.position.set(sd * 1.14, R_W, zs[i]); tilt.add(w.pivot);
      wheels.push({ w, r: R_W });
      if (i < 2) steerWheels.push(w.pivot);
    }
    // angular sloped hull
    const hullPts = [[2.18, 0.56], [2.02, 1.12], [1.30, 1.52], [0.32, 1.68], [-1.55, 1.68], [-2.08, 1.42], [-2.22, 0.72], [-2.05, 0.50]];
    extrude(tilt, body, hullPts, 1.74, 0.08, 0.07, 2);
    for (const sd of [-1, 1]) {
      box(tilt, dark, 0.36, 0.20, 4.1, sd * 1.04, 1.02, 0.02); // fender over wheels
      box(tilt, dark, 0.06, 0.16, 3.9, sd * 0.99, 0.74, 0.0); // lower side sill
      box(tilt, sand, 0.015, 0.34, 0.76, sd * 0.962, 1.24, 0.15); // camo patch
      box(tilt, dark, 0.10, 0.24, 0.82, sd * 1.0, 1.36, -0.55); // stowage box
      box(tilt, sand, 0.10, 0.20, 0.58, sd * 1.0, 1.36, 0.62);
      // side vision slits
      box(tilt, glass, 0.025, 0.085, 0.26, sd * 0.965, 1.36, -1.05);
      box(tilt, glass, 0.025, 0.085, 0.20, sd * 0.965, 1.36, 0.30);
    }
    // sloped frontal add-on armor
    box(tilt, light, 1.80, 0.07, 0.86, 0, 1.33, -1.66, -0.507, 0, 0);
    box(tilt, steel, 0.72, 0.18, 0.18, 0, 0.98, -2.17); // winch
    for (let i = 0; i < 3; i++) box(tilt, steel, 0.045, 0.045, 0.18, -0.22 + i * 0.22, 0.99, -2.27);
    // ram bumper
    for (const y of [0.74, 0.90]) cyl(tilt, dark, 0.035, 0.035, 1.76, 0, y, -2.28, 0, 0, PI / 2, 8);
    for (const sd of [-1, 1]) cyl(tilt, dark, 0.04, 0.04, 0.30, sd * 0.80, 0.82, -2.28, 0, 0, 0, 8);
    // headlights
    for (const sd of [-1, 1]) {
      box(tilt, steel, 0.24, 0.18, 0.12, sd * 0.68, 1.17, -2.03);
      box(tilt, headM, 0.17, 0.10, 0.02, sd * 0.68, 1.17, -2.098);
    }
    // rear ramp + lights
    box(tilt, dark, 1.18, 0.94, 0.06, 0, 1.06, 2.19);
    box(tilt, light, 1.02, 0.78, 0.02, 0, 1.06, 2.225);
    box(tilt, steel, 0.06, 0.34, 0.05, 0.34, 1.10, 2.25);
    for (const hy of [0.68, 1.44]) box(tilt, steel, 0.10, 0.08, 0.05, -0.48, hy, 2.235);
    for (const sd of [-1, 1]) {
      box(tilt, steel, 0.16, 0.11, 0.05, sd * 0.82, 1.22, 2.215);
      box(tilt, tailM, 0.12, 0.07, 0.02, sd * 0.82, 1.22, 2.247);
      box(tilt, revM, 0.08, 0.05, 0.02, sd * 0.58, 1.15, 2.247);
    }
    // roof details: hatches, periscopes, camo
    box(tilt, body, 0.58, 0.07, 0.62, 0.34, 1.73, -0.32);
    box(tilt, body, 0.56, 0.07, 0.58, -0.32, 1.73, 0.48);
    box(tilt, steel, 0.30, 0.05, 0.05, 0.34, 1.76, -0.66);
    box(tilt, steel, 0.30, 0.05, 0.05, -0.32, 1.76, 0.16);
    for (const [dx, dz] of [[-0.40, -1.10], [0.40, -1.10], [-0.44, -0.55], [0.44, -0.55]]) box(tilt, glass, 0.22, 0.075, 0.07, dx, 1.68, dz);
    box(tilt, sand, 0.46, 0.025, 0.52, 0.25, 1.72, 1.10);
    box(tilt, dark, 0.38, 0.025, 0.46, -0.32, 1.71, -1.05);
    // remote weapon station
    const rws = new THREE.Group(); rws.position.set(0, 1.73, -0.78); tilt.add(rws);
    cyl(rws, dark, 0.36, 0.38, 0.24, 0, 0.12, 0, 0, 0, 0, 16);
    box(rws, dark, 0.36, 0.22, 0.32, 0, 0.30, -0.16);
    box(rws, steel, 0.20, 0.10, 0.10, 0.18, 0.34, -0.22);
    cyl(rws, glass, 0.045, 0.045, 0.03, 0.18, 0.34, -0.275, PI / 2, 0, 0, 10);
    cyl(rws, steel, 0.035, 0.032, 1.35, 0.05, 0.30, -0.95, PI / 2, 0, 0, 10);
    box(rws, steel, 0.12, 0.09, 0.16, 0.05, 0.30, -1.62);
    box(rws, sand, 0.16, 0.18, 0.30, -0.22, 0.30, -0.05);
    // whip antennas
    for (const sd of [-1, 1]) {
      cyl(tilt, steel, 0.035, 0.045, 0.10, sd * 0.72, 1.73, 1.50, 0, 0, 0, 8);
      bar(tilt, steel, [sd * 0.72, 1.76, 1.50], [sd * 0.80, 3.65, 1.66], 0.011, 6);
    }
    // exhaust
    cyl(tilt, steel, 0.055, 0.055, 0.75, 0.985, 1.34, 1.05, PI / 2, 0, 0, 8);
    let roll = 0;
    function update(dt, S) {
      for (const { w, r } of wheels) w.spin.rotation.x = -S.wheelSpin / r;
      for (const p of steerWheels) p.rotation.y = -S.steer * 0.42;
      const target = -S.steer * clamp(Math.abs(S.vF) / 10, 0, 1) * 0.035;
      roll += (target - roll) * Math.min(1, dt * 6);
      tilt.rotation.z = roll;
      tilt.rotation.x = (S.pitch || 0) * 0.5;
    }
    return { group: g, update };
  };

  // ==========================================================================
  // 9) 비행기 (plane) — 프로펠러 경비행기
  // ==========================================================================
  V.builders.plane = function (k) {
    const g = new THREE.Group();
    const tilt = new THREE.Group(); tilt.position.set(0, 1.22, 0); g.add(tilt);
    const white = k.phys('#f3f1e8', { roughness: 0.35, metalness: 0.2, clearcoat: 0.9, clearcoatRoughness: 0.1, envMapIntensity: 1.1 });
    const teal = k.phys('#157b8a', { roughness: 0.35, metalness: 0.3, clearcoat: 0.8 });
    const orange = k.phys('#f28a24', { roughness: 0.4, metalness: 0.2, clearcoat: 0.7 });
    const dark = k.std('#1e232b', { roughness: 0.55, metalness: 0.4 });
    const metal = k.std('#c9d0d8', { roughness: 0.25, metalness: 0.9, envMapIntensity: 1.4 });
    const rubber = k.std('#15171b', { roughness: 0.95, env: false });
    const glass = k.phys('#0b1a26', { roughness: 0.06, metalness: 0.4, transparent: true, opacity: 0.86, envMapIntensity: 1.0 });
    const propDiscMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#dfe6ee'), transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide });
    const headM = k.head(k.glow('#fff6d8', '#fff1c4', 1.2, { roughness: 0.25 }));
    const tailM = k.tail(k.glow('#6e1010', '#ff2a1a', 1.0, { roughness: 0.3 }));
    // fuselage
    cap(tilt, white, 0.46, 2.36, 0, 0, -0.40, PI / 2, 0, 0, 16);
    cyl(tilt, teal, 0.42, 0.40, 0.95, 0, 0, -2.45, PI / 2, 0, 0, 18);
    cyl(tilt, orange, 0.435, 0.435, 0.16, 0, 0, -2.12, PI / 2, 0, 0, 18);
    cyl(tilt, teal, 0.468, 0.468, 0.20, 0, 0, -1.15, PI / 2, 0, 0, 18);
    cyl(tilt, orange, 0.468, 0.468, 0.10, 0, 0, -0.93, PI / 2, 0, 0, 18);
    cyl(tilt, white, 0.10, 0.30, 2.20, 0, 0.06, 2.22, PI / 2, 0, 0, 16);
    cyl(tilt, orange, 0.21, 0.25, 0.25, 0, 0.06, 2.60, PI / 2, 0, 0, 14);
    // canopy
    sph(tilt, glass, 0.42, 0, 0.40, -0.78, 0.92, 0.82, 1.78, 18);
    box(tilt, white, 0.06, 0.05, 1.35, 0, 0.735, -0.78);
    for (const sd of [-1, 1]) bar(tilt, white, [sd * 0.36, 0.30, -1.25], [sd * 0.36, 0.45, -0.15], 0.028, 6);
    // spinner + prop
    const spinner = mesh(tilt, new THREE.ConeGeometry(0.17, 0.42, 14), dark);
    spinner.rotation.x = -PI / 2; spinner.position.set(0, 0, -3.18);
    const prop = new THREE.Group(); prop.position.set(0, 0, -3.02); tilt.add(prop);
    for (let i = 0; i < 3; i++) {
      const bg = new THREE.BoxGeometry(0.13, 1.28, 0.035); bg.translate(0, 0.64, 0);
      const blade = mesh(prop, bg, dark); blade.rotation.z = i * PI * 2 / 3;
      const tip = mesh(blade, new THREE.BoxGeometry(0.135, 0.16, 0.04), orange); tip.position.set(0, 1.20, 0);
    }
    const pDisc = mesh(tilt, new THREE.CircleGeometry(1.32, 28), propDiscMat); pDisc.position.set(0, 0, -3.03);
    // wings + struts
    for (const sd of [-1, 1]) {
      const wg = new THREE.Group(); wg.position.set(sd * 2.10, -0.18, -0.25); wg.rotation.z = sd * 0.055; tilt.add(wg);
      box(wg, white, 4.15, 0.13, 1.24, 0, 0, 0);
      box(wg, teal, 0.38, 0.14, 1.26, sd * 1.95, 0, 0);
      box(wg, orange, 0.22, 0.145, 1.10, sd * 1.72, 0, 0);
      box(wg, dark, 2.2, 0.02, 0.07, sd * 0.85, 0.075, 0.45);
      sph(wg, k.glow(sd < 0 ? '#ff3b30' : '#2ee06a', sd < 0 ? '#ff3b30' : '#2ee06a', 2.5), 0.06, sd * 2.1, 0, -0.25);
      bar(tilt, metal, [sd * 0.35, -0.42, -0.35], [sd * 1.8, -0.18 + 0.055 * 1.8, -0.25], 0.045, 8);
    }
    // tailplane + elevator
    box(tilt, white, 3.0, 0.09, 0.72, 0, 0.12, 2.86);
    box(tilt, teal, 0.34, 0.095, 0.74, -1.48, 0.12, 2.86);
    box(tilt, teal, 0.34, 0.095, 0.74, 1.48, 0.12, 2.86);
    const elevator = new THREE.Group(); elevator.position.set(0, 0.12, 3.20); tilt.add(elevator);
    for (const sd of [-1, 1]) box(elevator, orange, 1.34, 0.06, 0.28, sd * 0.76, 0, 0.02);
    // vertical fin
    extrude(tilt, white, [[-2.35, 0.18], [-2.72, 1.02], [-3.22, 1.16], [-3.30, 0.82], [-2.95, 0.18]], 0.11, 0.03, 0.025, 2);
    box(tilt, orange, 0.13, 0.22, 0.34, 0, 1.26, 3.08, 0.45, 0, 0);
    box(tilt, teal, 0.115, 0.52, 0.20, 0, 0.82, 2.98, 0.32, 0, 0);
    sph(tilt, k.glow('#ff3b30', '#ff3b30', 2.2), 0.055, 0, 1.36, 3.14);
    // landing gear
    const wheels = [];
    const noseG = new THREE.Group(); noseG.position.set(0, -1.00, -1.55); tilt.add(noseG);
    const nw = makeWheel(k, { r: 0.22, w: 0.12, rimRatio: 0.55, spokes: 4, rim: '#d2d8e0', rimDark: '#2a2e36', tireMat: rubber });
    noseG.add(nw.pivot); wheels.push({ w: nw, r: 0.22 });
    sph(noseG, white, 0.19, 0, 0.04, 0, 0.85, 0.7, 1.9, 12);
    bar(tilt, metal, [0, -0.43, -1.48], [0, -0.96, -1.55], 0.045, 8);
    for (const sd of [-1, 1]) {
      const mw = makeWheel(k, { r: 0.30, w: 0.16, rimRatio: 0.55, spokes: 4, rim: '#d2d8e0', rimDark: '#2a2e36', tireMat: rubber });
      mw.pivot.position.set(sd * 1.25, -0.92, 0.10); tilt.add(mw.pivot); wheels.push({ w: mw, r: 0.30 });
      sph(tilt, white, 0.23, sd * 1.25, -0.86, 0.10, 0.62, 0.68, 2.0, 12);
      bar(tilt, metal, [sd * 0.42, -0.36, -0.05], [sd * 1.22, -0.90, 0.10], 0.05, 8);
    }
    // landing light
    cyl(tilt, headM, 0.07, 0.07, 0.03, 0, -0.34, -1.40, PI / 2, 0, 0, 10);
    box(tilt, tailM, 0.12, 0.05, 0.03, 0, 0.06, 3.34);
    let pt = 0, bank = 0, pitch = 0;
    function update(dt, S, env) {
      pt += dt * (S.throttle ? 46 : 14);
      prop.rotation.z = pt;
      propDiscMat.opacity = S.throttle ? 0.15 : 0.05;
      for (const { w, r } of wheels) w.spin.rotation.x = -S.wheelSpin / r;
      noseG.rotation.y = -S.steer * 0.6;
      const spd = Math.abs(S.vF || 0);
      const targetBank = -S.steer * clamp(spd / 14, 0, 1) * (S.airborne ? 0.42 : 0.02) * (S.vF < 0 ? -1 : 1);
      const targetPitch = S.airborne ? clamp((S.vy || 0) * 0.055, -0.22, 0.24) : 0;
      bank += (targetBank - bank) * Math.min(1, dt * 3.5);
      pitch += (targetPitch - pitch) * Math.min(1, dt * 4.0);
      tilt.rotation.z = bank; tilt.rotation.x = pitch;
      elevator.rotation.x = -pitch * 0.9;
    }
    return { group: g, update };
  };

  // ==========================================================================
  // 10) 헬기 (helicopter) — 메인/테일 로터, 스키드, 유리 캐노피
  // ==========================================================================
  V.builders.helicopter = function (k) {
    const g = new THREE.Group();
    const tilt = new THREE.Group(); tilt.position.set(0, 1.20, 0); g.add(tilt);
    const orange = k.phys('#f26f21', { roughness: 0.32, metalness: 0.25, clearcoat: 0.95, clearcoatRoughness: 0.08, envMapIntensity: 1.25 });
    const white = k.phys('#f4f2ec', { roughness: 0.38, metalness: 0.15, clearcoat: 0.7 });
    const dark = k.std('#1d2126', { roughness: 0.55, metalness: 0.45 });
    const charcoal = k.std('#24282e', { roughness: 0.6, metalness: 0.4 });
    const metal = k.std('#c8cfd8', { roughness: 0.25, metalness: 0.9, envMapIntensity: 1.4 });
    const glass = k.phys('#0c1d2b', { roughness: 0.05, metalness: 0.45, transparent: true, opacity: 0.86, envMapIntensity: 1.1 });
    const pilotM = k.std('#1b2a34', { roughness: 0.6, env: false });
    const headM = k.head(k.glow('#fff6d8', '#fff1c4', 1.2, { roughness: 0.25 }));
    const tailM = k.tail(k.glow('#6e1010', '#ff2a1a', 1.0, { roughness: 0.3 }));
    const blurMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#dfe6ee'), transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide });
    // fuselage
    sph(tilt, orange, 1.0, 0, 0.08, 0.12, 0.86, 0.86, 1.58, 20);
    sph(tilt, white, 0.9, 0, -0.18, 0.05, 0.80, 0.62, 1.45, 18);
    // canopy glass + frames
    sph(tilt, glass, 0.78, 0, 0.12, -1.12, 0.90, 0.85, 1.05, 18);
    bar(tilt, white, [0, -0.45, -1.20], [0, 0.65, -1.15], 0.04, 6);
    bar(tilt, white, [-0.68, 0.10, -1.10], [0.68, 0.10, -1.10], 0.035, 6);
    // pilots
    sph(tilt, pilotM, 0.17, -0.28, 0.15, -1.02, 0.9, 1.05, 0.9, 12);
    sph(tilt, pilotM, 0.17, 0.28, 0.15, -1.02, 0.9, 1.05, 0.9, 12);
    // doors/windows + skids
    for (const sd of [-1, 1]) {
      box(tilt, glass, 0.03, 0.44, 0.66, sd * 0.84, 0.22, -0.30);
      box(tilt, white, 0.025, 0.05, 0.72, sd * 0.845, 0.47, -0.30);
      box(tilt, white, 0.025, 0.05, 0.72, sd * 0.845, -0.02, -0.30);
      box(tilt, dark, 0.04, 0.06, 0.16, sd * 0.85, 0.25, 0.18);
      cyl(tilt, charcoal, 0.055, 0.055, 2.9, sd * 0.78, -1.145, 0.05, PI / 2, 0, 0, 12);
      bar(tilt, charcoal, [sd * 0.78, -1.145, -1.40], [sd * 0.78, -1.00, -1.72], 0.052, 10);
      bar(tilt, charcoal, [sd * 0.45, -0.62, -0.60], [sd * 0.78, -1.12, -0.55], 0.045, 8);
      bar(tilt, charcoal, [sd * 0.45, -0.62, 0.55], [sd * 0.78, -1.12, 0.55], 0.045, 8);
      // skid step
      box(tilt, charcoal, 0.09, 0.025, 0.36, sd * 0.68, -1.09, -0.35);
    }
    cyl(tilt, charcoal, 0.04, 0.04, 1.56, 0, -1.12, -0.55, 0, 0, PI / 2, 8);
    cyl(tilt, charcoal, 0.04, 0.04, 1.56, 0, -1.12, 0.55, 0, 0, PI / 2, 8);
    // tail boom
    cyl(tilt, orange, 0.085, 0.24, 3.0, 0, 0.30, 2.95, PI / 2, 0, 0, 14);
    cyl(tilt, white, 0.11, 0.13, 0.60, 0, 0.30, 3.55, PI / 2, 0, 0, 12);
    box(tilt, orange, 1.25, 0.055, 0.38, 0, 0.36, 3.95);
    box(tilt, orange, 0.08, 0.95, 0.55, 0, 0.78, 4.32, -0.35, 0, 0);
    box(tilt, white, 0.085, 0.20, 0.50, 0, 1.18, 4.46, -0.35, 0, 0);
    // tail rotor
    const tailRotor = new THREE.Group(); tailRotor.position.set(0.15, 0.80, 4.42); tilt.add(tailRotor);
    for (let i = 0; i < 2; i++) { const bl = box(tailRotor, charcoal, 0.03, 1.05, 0.10, 0, 0, 0); bl.rotation.x = i * PI / 2; }
    cyl(tailRotor, metal, 0.07, 0.07, 0.08, 0, 0, 0, 0, 0, PI / 2, 10);
    const tDisc = mesh(tilt, new THREE.CircleGeometry(0.62, 20), blurMat.clone()); tDisc.position.set(0.15, 0.80, 4.42); tDisc.rotation.y = PI / 2;
    bar(tilt, charcoal, [0, 0.14, 4.15], [0, -0.05, 4.35], 0.025, 6);
    // engine cowling + exhaust
    sph(tilt, orange, 0.42, 0, 0.78, 0.30, 0.95, 0.72, 1.55, 14);
    for (const dz of [0.0, 0.26]) bar(tilt, dark, [0.34, 0.72, 0.25 + dz], [0.58, 0.80, 0.75 + dz], 0.055, 8);
    // mast + main rotor
    cyl(tilt, metal, 0.07, 0.085, 0.42, 0, 1.05, 0.05, 0, 0, 0, 12);
    const rotor = new THREE.Group(); rotor.position.set(0, 1.30, 0.05); tilt.add(rotor);
    cyl(rotor, charcoal, 0.17, 0.19, 0.10, 0, 0, 0, 0, 0, 0, 14);
    const tipM = k.std('#f6c445', { roughness: 0.5, env: false });
    for (let i = 0; i < 4; i++) {
      const bg = new THREE.BoxGeometry(3.35, 0.035, 0.26); bg.translate(1.70, 0, 0);
      const blade = mesh(rotor, bg, charcoal); blade.rotation.y = i * PI / 2;
      const tip = mesh(blade, new THREE.BoxGeometry(0.32, 0.04, 0.27), tipM); tip.position.set(1.55, 0, 0);
    }
    const rDisc = mesh(tilt, new THREE.CircleGeometry(3.38, 36), blurMat); rDisc.position.set(0, 1.31, 0.05); rDisc.rotation.x = -PI / 2;
    // searchlight + nav lights
    cyl(tilt, dark, 0.10, 0.11, 0.12, 0, -0.48, -1.25, PI / 2, 0, 0, 12);
    cyl(tilt, headM, 0.085, 0.085, 0.03, 0, -0.48, -1.325, PI / 2, 0, 0, 12);
    sph(tilt, k.glow('#ff3b30', '#ff3b30', 2.2), 0.055, -0.24, 0.36, 2.20);
    sph(tilt, k.glow('#2ee06a', '#2ee06a', 2.2), 0.055, 0.24, 0.36, 2.20);
    sph(tilt, k.glow('#ffffff', '#ffffff', 1.8), 0.045, 0, 1.22, 4.46);
    box(tilt, tailM, 0.12, 0.05, 0.03, 0, 0.30, 4.48);
    let rt = 0, trt = 0, bank = 0, pitch = 0, tt = 0;
    function update(dt, S, env) {
      tt += dt;
      rt += dt * (S.throttle || S.airborne ? 44 : 28);
      rotor.rotation.y = rt;
      trt += dt * 85; tailRotor.rotation.x = trt;
      const spd = Math.abs(S.vF || 0);
      const targetBank = -S.steer * clamp(spd / 12, 0, 1) * (S.airborne ? 0.22 : 0.02) * (S.vF < 0 ? -1 : 1);
      const targetPitch = S.airborne ? clamp(-S.vF * 0.012, -0.22, 0.14) + clamp((S.vy || 0) * 0.012, -0.06, 0.08) : 0;
      bank += (targetBank - bank) * Math.min(1, dt * 3.5);
      pitch += (targetPitch - pitch) * Math.min(1, dt * 3.5);
      tilt.rotation.z = bank; tilt.rotation.x = pitch;
      tilt.position.y = 1.20 + (S.airborne ? Math.sin(tt * 2.2) * 0.025 : 0);
    }
    return { group: g, update };
  };

  // ==========================================================================
  // 11) 그랜드 세단 (H-스타일) — 5.0m 롱 세단 · 수평 심리스 DRL
  // ==========================================================================
  V.builders.brand_sedan = function (k) {
    const g = new THREE.Group();
    const body = new THREE.Group(); g.add(body);
    const paint = k.phys('#16263f', { roughness: 0.22, metalness: 0.55, clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.45 });
    const paintD = k.phys('#0f1a2c', { roughness: 0.3, metalness: 0.5, clearcoat: 0.8 });
    const glass = k.phys('#060f18', { roughness: 0.05, metalness: 0.45, clearcoat: 1.0, clearcoatRoughness: 0.03, envMapIntensity: 1.0, transparent: true, opacity: 0.94 });
    const trim = k.std('#171b22', { roughness: 0.5, metalness: 0.35 });
    const chrome = k.std('#d3d9e0', { roughness: 0.14, metalness: 1.0, envMapIntensity: 1.9 });
    const tire = k.std('#111317', { roughness: 0.96, env: false });
    const rim = k.std('#b9c1cc', { roughness: 0.22, metalness: 0.95, envMapIntensity: 1.7 });
    const rimD = k.std('#252a33', { roughness: 0.4, metalness: 0.75 });
    const headM = k.head(k.glow('#eef6ff', '#d8e9ff', 1.4, { roughness: 0.18 }));
    const drl = k.head(k.glow('#f4f9ff', '#e6f2ff', 1.3, { roughness: 0.2 }));
    const tailM = k.tail(k.glow('#7a0c0c', '#ff2020', 1.2, { roughness: 0.3 }));
    const revM = k.rev(k.glow('#cfd4dc', '#ffffff', 0.0, { roughness: 0.3 }));
    const hullPts = [[2.32, 0.30], [2.40, 0.52], [2.36, 0.74], [2.14, 0.90], [1.66, 0.97], [1.08, 1.01], [0.30, 1.03], [-0.80, 1.04], [-1.72, 1.01], [-2.20, 0.92], [-2.38, 0.74], [-2.34, 0.48], [-2.20, 0.28], [-1.74, 0.22], [1.74, 0.22]];
    extrude(body, paint, hullPts, 1.62, 0.11, 0.09, 3);
    extrude(body, glass, [[1.14, 1.02], [0.52, 1.42], [-0.36, 1.48], [-1.12, 1.42], [-1.84, 1.02]], 1.42, 0.08, 0.07, 3);
    extrude(body, paint, [[0.50, 1.455], [-0.36, 1.515], [-1.12, 1.455], [-1.10, 1.40], [-0.36, 1.455], [0.46, 1.40]], 1.49, 0.045, 0.04, 2);
    for (const sd of [-1, 1]) {
      box(body, paintD, 0.05, 0.46, 0.085, sd * 0.785, 1.22, 0.18);
      box(body, paint, 0.05, 0.075, 0.98, sd * 0.78, 1.22, -0.78, -0.78, 0, 0);
      box(body, paint, 0.05, 0.08, 0.84, sd * 0.78, 1.20, 1.30, 0.72, 0, 0);
      box(body, chrome, 0.025, 0.03, 2.25, sd * 0.825, 1.035, 0.03);
      box(body, chrome, 0.025, 0.03, 0.86, sd * 0.80, 1.01, -0.82, -0.78, 0, 0);
      box(body, chrome, 0.025, 0.035, 0.22, sd * 0.945, 0.93, -0.28);
      box(body, chrome, 0.025, 0.035, 0.22, sd * 0.945, 0.93, 0.75);
      box(body, paint, 0.20, 0.10, 0.10, sd * 1.0, 1.06, -0.62);
      box(body, trim, 0.10, 0.03, 0.04, sd * 0.88, 1.04, -0.62);
      box(body, trim, 0.05, 0.14, 2.25, sd * 0.915, 0.30, 0.02);
      const arch = mesh(body, new THREE.TorusGeometry(0.46, 0.055, 6, 20, PI), trim); arch.position.set(sd * 0.925, 0.37, -1.50); arch.rotation.y = PI / 2;
      const arch2 = mesh(body, new THREE.TorusGeometry(0.46, 0.055, 6, 20, PI), trim); arch2.position.set(sd * 0.925, 0.37, 1.48); arch2.rotation.y = PI / 2;
    }
    // front: horizontal seamless DRL + parametric dark grille
    box(body, trim, 1.64, 0.13, 0.04, 0, 0.82, -2.50);
    box(body, drl, 1.56, 0.034, 0.035, 0, 0.825, -2.525);
    for (const sd of [-1, 1]) box(body, headM, 0.26, 0.072, 0.04, sd * 0.64, 0.82, -2.525);
    box(body, trim, 1.06, 0.24, 0.045, 0, 0.60, -2.50);
    for (const gy of [0.53, 0.60, 0.67]) box(body, chrome, 1.02, 0.016, 0.025, 0, gy, -2.53);
    box(body, chrome, 1.66, 0.05, 0.06, 0, 0.36, -2.47);
    box(body, k.std('#e9e3d3', { roughness: 0.55, env: false }), 0.50, 0.12, 0.025, 0, 0.50, -2.54);
    // rear: full-width light bar + chrome + dual exhaust
    box(body, trim, 1.66, 0.12, 0.04, 0, 0.90, 2.485);
    box(body, tailM, 1.56, 0.038, 0.035, 0, 0.90, 2.51);
    for (const sd of [-1, 1]) {
      box(body, revM, 0.14, 0.05, 0.025, sd * 0.48, 0.82, 2.512);
      cyl(body, chrome, 0.045, 0.045, 0.12, sd * 0.55, 0.30, 2.45, PI / 2, 0, 0, 12);
    }
    box(body, chrome, 1.64, 0.045, 0.06, 0, 0.52, 2.47);
    box(body, k.std('#e9e3d3', { roughness: 0.55, env: false }), 0.50, 0.12, 0.025, 0, 0.68, 2.51);
    box(body, paintD, 0.05, 0.07, 0.28, 0, 1.52, 0.95); // shark fin
    // wheels
    const wheels = [];
    for (const [wx, wz, front] of [[-0.86, -1.50, 1], [0.86, -1.50, 1], [-0.86, 1.48, 0], [0.86, 1.48, 0]]) {
      const w = makeWheel(k, { r: 0.36, w: 0.25, rimRatio: 0.64, spokes: 5, rimMat: rim, rimDarkMat: rimD, tireMat: tire, spokeLen: 1.02 });
      w.pivot.position.set(wx, 0.36, wz); g.add(w.pivot);
      wheels.push({ w, front });
    }
    function update(dt, S) {
      body.rotation.z = S.roll; body.rotation.x = S.pitch;
      for (const { w, front } of wheels) { w.spin.rotation.x = -S.wheelSpin / 0.36; if (front) w.pivot.rotation.y = -S.steer * 1.0; }
    }
    return { group: g, update };
  };

  // ==========================================================================
  // 12) 쏘렌 SUV (K-스타일) — 박스 SUV · 세로형 램프
  // ==========================================================================
  V.builders.brand_suv = function (k) {
    const g = new THREE.Group();
    const body = new THREE.Group(); g.add(body);
    const paint = k.phys('#59684f', { roughness: 0.42, metalness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.16, envMapIntensity: 1.1 });
    const paintD = k.phys('#46523e', { roughness: 0.5, metalness: 0.35, clearcoat: 0.5 });
    const glass = k.phys('#071018', { roughness: 0.05, metalness: 0.45, clearcoat: 1.0, clearcoatRoughness: 0.03, envMapIntensity: 1.0, transparent: true, opacity: 0.95 });
    const trim = k.std('#15181c', { roughness: 0.7, metalness: 0.2 });
    const chrome = k.std('#c7ccd2', { roughness: 0.2, metalness: 0.95, envMapIntensity: 1.6 });
    const silver = k.std('#b7bcc2', { roughness: 0.35, metalness: 0.8 });
    const tire = k.std('#111317', { roughness: 0.96, env: false });
    const headM = k.head(k.glow('#fff3d6', '#ffe8b8', 1.3, { roughness: 0.22 }));
    const tailM = k.tail(k.glow('#7a0c0c', '#ff2020', 1.2, { roughness: 0.3 }));
    const revM = k.rev(k.glow('#cfd4dc', '#ffffff', 0.0, { roughness: 0.3 }));
    // lower body
    extrude(body, paint, [[2.22, 0.44], [2.32, 0.68], [2.30, 1.14], [2.06, 1.24], [-2.18, 1.24], [-2.34, 1.12], [-2.34, 0.64], [-2.22, 0.42], [-1.78, 0.34], [1.78, 0.34]], 1.70, 0.09, 0.085, 2);
    // boxy greenhouse + roof
    extrude(body, glass, [[1.08, 1.22], [0.48, 1.72], [0.05, 1.79], [-1.55, 1.80], [-1.98, 1.76], [-2.08, 1.22]], 1.56, 0.06, 0.05, 2);
    extrude(body, paint, [[0.46, 1.755], [0.04, 1.825], [-1.55, 1.835], [-1.99, 1.795], [-1.97, 1.735], [-1.55, 1.775], [0.04, 1.765], [0.42, 1.70]], 1.62, 0.04, 0.035, 2);
    for (const sd of [-1, 1]) {
      // pillars
      box(body, paint, 0.055, 0.07, 0.90, sd * 0.80, 1.47, -0.84, -0.72, 0, 0); // A
      box(body, paintD, 0.055, 0.56, 0.085, sd * 0.825, 1.49, -0.25); // B
      box(body, paintD, 0.055, 0.56, 0.085, sd * 0.825, 1.49, 0.88); // C
      box(body, paint, 0.075, 0.58, 0.34, sd * 0.79, 1.50, 1.96, 0.10, 0, 0); // D
      box(body, trim, 0.03, 0.04, 2.75, sd * 0.83, 1.245, 0.38); // beltline frame
      // black cladding & arches
      box(body, trim, 0.055, 0.20, 2.9, sd * 0.945, 0.39, 0.0);
      box(body, trim, 0.055, 0.08, 2.9, sd * 0.955, 0.55, 0.0);
      const arch = mesh(body, new THREE.TorusGeometry(0.54, 0.07, 6, 20, PI), trim); arch.position.set(sd * 0.935, 0.44, -1.48); arch.rotation.y = PI / 2;
      const arch2 = mesh(body, new THREE.TorusGeometry(0.54, 0.07, 6, 20, PI), trim); arch2.position.set(sd * 0.935, 0.44, 1.42); arch2.rotation.y = PI / 2;
      // side step + handle + mirror
      box(body, silver, 0.15, 0.055, 1.75, sd * 0.985, 0.30, 0.0);
      box(body, chrome, 0.025, 0.035, 0.22, sd * 0.955, 1.10, -0.10);
      box(body, chrome, 0.025, 0.035, 0.22, sd * 0.955, 1.10, 0.88);
      box(body, trim, 0.22, 0.12, 0.11, sd * 1.02, 1.22, -0.86);
      // roof rails
      bar(body, trim, [sd * 0.66, 1.86, -1.25], [sd * 0.66, 1.86, 1.55], 0.026, 8);
      for (const rz of [-0.95, 0.20, 1.25]) cyl(body, trim, 0.022, 0.022, 0.10, sd * 0.66, 1.81, rz, 0, 0, 0, 8);
    }
    for (const rz of [-0.85, 0.55]) bar(body, trim, [-0.66, 1.88, rz], [0.66, 1.88, rz], 0.02, 8);
    // front vertical LED lamps
    for (const sd of [-1, 1]) {
      box(body, trim, 0.17, 0.52, 0.045, sd * 0.76, 0.91, -2.405);
      box(body, headM, 0.105, 0.38, 0.035, sd * 0.76, 0.91, -2.435);
      box(body, headM, 0.085, 0.055, 0.035, sd * 0.76, 1.15, -2.435);
      box(body, headM, 0.085, 0.045, 0.035, sd * 0.76, 0.70, -2.435);
    }
    // grille + skid
    box(body, trim, 1.04, 0.30, 0.05, 0, 0.66, -2.42);
    box(body, chrome, 1.00, 0.022, 0.025, 0, 0.82, -2.445);
    box(body, chrome, 1.00, 0.022, 0.025, 0, 0.50, -2.445);
    for (let i = -2; i <= 2; i++) box(body, trim, 0.03, 0.26, 0.03, i * 0.18, 0.66, -2.45);
    box(body, trim, 1.84, 0.18, 0.10, 0, 0.44, -2.40);
    box(body, silver, 1.20, 0.10, 0.08, 0, 0.37, -2.41);
    box(body, k.std('#e9e3d3', { roughness: 0.55, env: false }), 0.50, 0.12, 0.025, 0, 0.58, -2.465);
    // rear vertical tail lamps + bumper + spoiler
    for (const sd of [-1, 1]) {
      box(body, trim, 0.16, 0.56, 0.045, sd * 0.78, 1.02, 2.40);
      box(body, tailM, 0.095, 0.42, 0.035, sd * 0.78, 1.02, 2.43);
      box(body, tailM, 0.03, 0.36, 0.18, sd * 0.955, 1.02, 2.27);
      box(body, revM, 0.12, 0.05, 0.025, sd * 0.44, 0.72, 2.445);
    }
    box(body, trim, 1.86, 0.24, 0.10, 0, 0.46, 2.39);
    box(body, silver, 1.20, 0.10, 0.08, 0, 0.36, 2.40);
    box(body, k.std('#e9e3d3', { roughness: 0.55, env: false }), 0.50, 0.12, 0.025, 0, 0.86, 2.445);
    box(body, paint, 1.50, 0.055, 0.26, 0, 1.84, 1.98, -0.10, 0, 0);
    box(body, paintD, 0.05, 0.08, 0.30, 0, 1.88, 1.50);
    // wheels
    const wheels = [];
    for (const [wx, wz, front] of [[-0.90, -1.48, 1], [0.90, -1.48, 1], [-0.90, 1.42, 0], [0.90, 1.42, 0]]) {
      const w = makeWheel(k, { r: 0.43, w: 0.28, rimRatio: 0.60, spokes: 5, rim: '#9aa2ac', rimDark: '#1f2329', tireMat: tire });
      w.pivot.position.set(wx, 0.43, wz); g.add(w.pivot);
      wheels.push({ w, front });
    }
    function update(dt, S) {
      body.rotation.z = S.roll; body.rotation.x = S.pitch;
      for (const { w, front } of wheels) { w.spin.rotation.x = -S.wheelSpin / 0.43; if (front) w.pivot.rotation.y = -S.steer * 1.0; }
    }
    return { group: g, update };
  };

  // ==========================================================================
  // 13) 모델Z EV (T-스타일) — 미니멀 EV · 파노라마 글라스 · 에어로 휠
  // ==========================================================================
  V.builders.brand_ev = function (k) {
    const g = new THREE.Group();
    const body = new THREE.Group(); g.add(body);
    const paint = k.phys('#f0f2ef', { roughness: 0.2, metalness: 0.35, clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.6 });
    const paintD = k.phys('#dfe3e2', { roughness: 0.28, metalness: 0.35, clearcoat: 0.8 });
    const glass = k.phys('#071019', { roughness: 0.04, metalness: 0.48, clearcoat: 1.0, clearcoatRoughness: 0.02, envMapIntensity: 1.1, transparent: true, opacity: 0.95 });
    const trim = k.std('#16191e', { roughness: 0.55, metalness: 0.3 });
    const tire = k.std('#111317', { roughness: 0.96, env: false });
    const aeroM = k.std('#d8dce2', { roughness: 0.25, metalness: 0.9, envMapIntensity: 1.5 });
    const aeroD = k.std('#2a2e35', { roughness: 0.42, metalness: 0.7 });
    const headM = k.head(k.glow('#f4f9ff', '#e6f2ff', 1.5, { roughness: 0.18 }));
    const tailM = k.tail(k.glow('#7a0c0c', '#ff2020', 1.3, { roughness: 0.28 }));
    const revM = k.rev(k.glow('#cfd4dc', '#ffffff', 0.0, { roughness: 0.3 }));
    extrude(body, paint, [[2.18, 0.32], [2.28, 0.52], [2.24, 0.78], [2.00, 0.96], [1.55, 1.02], [0.85, 1.05], [0.10, 1.05], [-0.90, 1.03], [-1.72, 1.00], [-2.12, 0.94], [-2.26, 0.74], [-2.22, 0.46], [-2.06, 0.28], [-1.65, 0.24], [1.65, 0.24]], 1.60, 0.105, 0.095, 3);
    // panoramic glass fastback
    extrude(body, glass, [[1.20, 1.02], [0.40, 1.48], [-0.30, 1.57], [-1.12, 1.52], [-2.02, 1.10], [-1.92, 1.00], [-1.12, 1.40], [-0.30, 1.45], [0.34, 1.38]], 1.42, 0.075, 0.07, 3);
    // roof side rails / pillars
    for (const sd of [-1, 1]) {
      bar(body, paint, [sd * 0.73, 1.02, -1.02], [sd * 0.73, 1.46, -0.30], 0.045, 8);
      bar(body, paint, [sd * 0.73, 1.46, -0.30], [sd * 0.73, 1.50, 0.40], 0.04, 8);
      bar(body, paint, [sd * 0.73, 1.50, 0.40], [sd * 0.73, 1.08, 1.88], 0.05, 8);
      box(body, paintD, 0.045, 0.43, 0.09, sd * 0.75, 1.24, 0.30);
      box(body, paintD, 0.045, 0.42, 0.08, sd * 0.75, 1.25, -0.52);
      // flush handles + camera mirrors + lower skirt
      box(body, paintD, 0.028, 0.032, 0.22, sd * 0.935, 0.95, -0.15);
      box(body, paintD, 0.028, 0.032, 0.22, sd * 0.935, 0.95, 0.75);
      box(body, trim, 0.04, 0.03, 0.06, sd * 0.90, 1.06, -0.68);
      box(body, trim, 0.15, 0.075, 0.08, sd * 0.985, 1.07, -0.72);
      box(body, trim, 0.05, 0.12, 2.4, sd * 0.915, 0.28, 0.02);
      const arch = mesh(body, new THREE.TorusGeometry(0.47, 0.05, 6, 20, PI), trim); arch.position.set(sd * 0.92, 0.39, -1.48); arch.rotation.y = PI / 2;
      const arch2 = mesh(body, new THREE.TorusGeometry(0.47, 0.05, 6, 20, PI), trim); arch2.position.set(sd * 0.92, 0.39, 1.42); arch2.rotation.y = PI / 2;
    }
    // minimal EV lamps: thin full-width blade
    box(body, trim, 1.62, 0.075, 0.035, 0, 0.83, -2.385);
    box(body, headM, 1.54, 0.028, 0.035, 0, 0.83, -2.405);
    for (const sd of [-1, 1]) box(body, headM, 0.03, 0.11, 0.04, sd * 0.765, 0.79, -2.40);
    box(body, trim, 1.02, 0.07, 0.045, 0, 0.47, -2.36);
    box(body, k.std('#e9e3d3', { roughness: 0.55, env: false }), 0.46, 0.11, 0.025, 0, 0.57, -2.40);
    // rear light blade + diffuser
    box(body, trim, 1.66, 0.11, 0.035, 0, 0.95, 2.34);
    box(body, tailM, 1.58, 0.032, 0.035, 0, 0.95, 2.36);
    for (const sd of [-1, 1]) box(body, revM, 0.16, 0.045, 0.03, sd * 0.42, 0.86, 2.365);
    box(body, trim, 1.50, 0.18, 0.08, 0, 0.36, 2.31);
    for (let i = -2; i <= 2; i++) box(body, trim, 0.04, 0.15, 0.11, i * 0.25, 0.36, 2.335);
    box(body, k.std('#e9e3d3', { roughness: 0.55, env: false }), 0.46, 0.11, 0.025, 0, 0.72, 2.36);
    box(body, paint, 1.44, 0.04, 0.17, 0, 1.215, 1.86, 0.16, 0, 0); // ducktail lip
    box(body, trim, 0.16, 0.09, 0.025, -0.935, 0.80, 1.70); // charge port
    // wheels (aero)
    const wheels = [];
    for (const [wx, wz, front] of [[-0.86, -1.48, 1], [0.86, -1.48, 1], [-0.86, 1.42, 0], [0.86, 1.42, 0]]) {
      const w = makeWheel(k, { r: 0.38, w: 0.26, rimRatio: 0.62, aero: true, aeroMat: aeroM, rimDarkMat: aeroD, tireMat: tire });
      w.pivot.position.set(wx, 0.38, wz); g.add(w.pivot);
      wheels.push({ w, front });
    }
    function update(dt, S) {
      body.rotation.z = S.roll; body.rotation.x = S.pitch;
      for (const { w, front } of wheels) { w.spin.rotation.x = -S.wheelSpin / 0.38; if (front) w.pivot.rotation.y = -S.steer * 1.0; }
    }
    return { group: g, update };
  };
})(window);
