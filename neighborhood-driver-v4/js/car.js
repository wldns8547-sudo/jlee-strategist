/* ==========================================================================
 * 우리동네 드라이버 v4 — car.js (탈것 통합 컨트롤러 + 아케이드 물리)
 *  · 13개 탈것 프리셋(기본 5 + 고급 8)의 선택/전환/물리/조명/파티클
 *  · 지상: 승용차 v3 물리 그대로(가속·부스트·드리프트·브레이크·후진 R·충돌)
 *          탈것별 maxV/accel/조향/후진/충돌반경/피벗 선회 파라미터
 *  · 공중: 비행기(활주→이륙→상승/하강→착륙) · 헬기(수직 이착륙·호버)
 *  · 공중→지상 전환 시 안전하게 y=0 착지, window.__DRIVER_STATE__에 vehicle/dogBreed/altitude 노출
 * ========================================================================== */
(function (global) {
  'use strict';
  const THREE = global.THREE;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const C = (h) => new THREE.Color(h);

  function makeDriver(scene, envTex) {
    const V = global.Vehicles.buildAll(scene, envTex);

    // ------------------------------------------------------------ 공용 조명 리그 (항상 2개 스팟 유지)
    const lightRig = new THREE.Group(); lightRig.name = 'lightRig'; scene.add(lightRig);
    const spots = [];
    for (const side of [-1, 1]) {
      const sp = new THREE.SpotLight(C('#fff1cf'), 0, 58, 0.56, 0.66, 1.3);
      sp.position.set(side * 0.6, 0.80, -2.2);
      sp.target.position.set(side * 0.9, 0.0, -17);
      lightRig.add(sp); lightRig.add(sp.target); spots.push(sp);
    }
    // 접지 블롭 섀도 (탈것별 크기)
    const blobC = document.createElement('canvas'); blobC.width = blobC.height = 128;
    {
      const g = blobC.getContext('2d'); const gr = g.createRadialGradient(64, 64, 10, 64, 64, 64);
      gr.addColorStop(0, 'rgba(0,0,0,0.82)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    }
    const blobTex = new THREE.CanvasTexture(blobC);
    const blobRig = new THREE.Group(); scene.add(blobRig);
    const blobPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 5.9),
      new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.82, depthWrite: false, color: C('#000000'), polygonOffset: true, polygonOffsetFactor: -1 }));
    blobPlane.rotation.x = -Math.PI / 2; blobPlane.position.y = 0.0; blobPlane.renderOrder = 2;
    blobRig.add(blobPlane);

    // ------------------------------------------------------------ 스키드마크 / 먼지 / 버스트 (v3 그대로)
    const SKID_MAX = 900;
    const skidGeo = new THREE.BufferGeometry();
    const skidPos = new Float32Array(SKID_MAX * 6 * 3);
    skidGeo.setAttribute('position', new THREE.BufferAttribute(skidPos, 3));
    skidGeo.setDrawRange(0, 0);
    const skidMat = new THREE.MeshBasicMaterial({ color: C('#0c0c10'), transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const skidMesh = new THREE.Mesh(skidGeo, skidMat); skidMesh.frustumCulled = false; skidMesh.renderOrder = 3; scene.add(skidMesh);
    let skidPtr = 0, skidCount = 0;
    const skidLast = [null, null];
    function emitSkid(wheelIdx, x, z) {
      const last = skidLast[wheelIdx];
      skidLast[wheelIdx] = [x, z];
      if (!last) return;
      const dx = x - last[0], dz = z - last[1]; const len = Math.hypot(dx, dz); if (len < 0.25 || len > 4) return;
      const nx = dz / len * 0.13, nz = -dx / len * 0.13, y = 0.045;
      const v = [
        last[0] + nx, y, last[1] + nz, last[0] - nx, y, last[1] - nz, x + nx, y, z + nz,
        last[0] - nx, y, last[1] - nz, x - nx, y, z - nz, x + nx, y, z + nz,
      ];
      const o = skidPtr * 18; for (let i = 0; i < 18; i++) skidPos[o + i] = v[i];
      skidPtr = (skidPtr + 1) % SKID_MAX; skidCount = Math.min(SKID_MAX, skidCount + 1);
      skidGeo.setDrawRange(0, skidCount * 6); skidGeo.attributes.position.needsUpdate = true;
    }
    const DUST_N = 110;
    const dustPos = new Float32Array(DUST_N * 3); const dustVel = new Float32Array(DUST_N * 3); const dustLife = new Float32Array(DUST_N);
    for (let i = 0; i < DUST_N; i++) dustPos[i * 3 + 1] = -100;
    const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustTex = new THREE.CanvasTexture(global.Tex.radialTexture(64, [[0, 'rgba(255,250,240,0.9)'], [0.5, 'rgba(230,215,195,0.45)'], [1, 'rgba(220,200,180,0)']]));
    const dustMat = new THREE.PointsMaterial({ map: dustTex, size: 1.15, transparent: true, opacity: 0.34, depthWrite: false, color: C('#cdbba6'), sizeAttenuation: true });
    const dust = new THREE.Points(dustGeo, dustMat); dust.frustumCulled = false; scene.add(dust);
    let dustPtr = 0;
    function emitDust(x, y, z) {
      const i = dustPtr; dustPtr = (dustPtr + 1) % DUST_N;
      dustPos[i * 3] = x + (Math.random() - 0.5) * 0.5; dustPos[i * 3 + 1] = y + Math.random() * 0.2; dustPos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.5;
      dustVel[i * 3] = (Math.random() - 0.5) * 2.2; dustVel[i * 3 + 1] = 0.8 + Math.random() * 1.4; dustVel[i * 3 + 2] = (Math.random() - 0.5) * 2.2;
      dustLife[i] = 0.6 + Math.random() * 0.5;
    }
    const BURST_N = 60;
    const burstPos = new Float32Array(BURST_N * 3); const burstVel = new Float32Array(BURST_N * 3); const burstLife = new Float32Array(BURST_N);
    for (let i = 0; i < BURST_N; i++) burstPos[i * 3 + 1] = -100;
    const burstGeo = new THREE.BufferGeometry(); burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
    const glowTex = new THREE.CanvasTexture(global.Tex.radialTexture(64, [[0, 'rgba(255,244,210,1)'], [0.3, 'rgba(255,230,170,0.5)'], [1, 'rgba(255,220,150,0)']]));
    const burstMat = new THREE.PointsMaterial({ map: glowTex, size: 1.4, transparent: true, opacity: 0.9, depthWrite: false, color: C('#7df0ff'), blending: THREE.AdditiveBlending });
    const burst = new THREE.Points(burstGeo, burstMat); burst.frustumCulled = false; scene.add(burst);
    let burstPtr = 0;
    function burstAt(x, y, z) {
      for (let k = 0; k < 18; k++) {
        const i = burstPtr; burstPtr = (burstPtr + 1) % BURST_N;
        const a = Math.random() * 6.283, u = Math.random() * 2 - 1, s = 3 + Math.random() * 5;
        const r = Math.sqrt(1 - u * u);
        burstPos[i * 3] = x; burstPos[i * 3 + 1] = y; burstPos[i * 3 + 2] = z;
        burstVel[i * 3] = Math.cos(a) * r * s; burstVel[i * 3 + 1] = u * s * 0.8 + 2; burstVel[i * 3 + 2] = Math.sin(a) * r * s;
        burstLife[i] = 0.7 + Math.random() * 0.5;
      }
    }

    // ------------------------------------------------------------ 상태
    const S = {
      vehicle: 'car', dogBreed: 'shiba',
      x: 0, z: 0, y: 0, yaw: 0, vx: 0, vz: 0, vy: 0,
      steer: 0, speed: 0, vF: 0, vR: 0,
      drifting: false, boost: false, braking: false, throttle: false, roll: 0, pitch: 0,
      collisions: 0, wheelSpin: 0,
      gearMode: 'D', autoR: false, gear: 'D', reverseLights: false,
      airborne: false, onGround: true, justLanded: false, justTookOff: false, landedAt: 0, tookOffAt: 0,
    };
    let active = V.byId.car;
    let P = active.phys;
    active.group.visible = true;
    for (const m of V.list) m.group.visible = (m.id === 'car');
    if (active.setDogBreed) active.setDogBreed(S.dogBreed);

    function setDogBreed(id) {
      if (!V.dogSpecs || !V.dogSpecs[id]) return false;
      S.dogBreed = id;
      if (active && active.setDogBreed) active.setDogBreed(id);
      return true;
    }

    function syncTransform() {
      if (active) {
        active.group.position.set(S.x, S.y, S.z);
        active.group.rotation.y = -S.yaw;
      }
    }

    function setVehicle(id) {
      if (!V.byId[id]) return false;
      if (S.vehicle === id) return true;
      const prevKind = P.kind;
      S.vehicle = id;
      active = V.byId[id]; P = active.phys;
      for (const m of V.list) m.group.visible = (m.id === id);
      const newKind = P.kind;
      if (newKind === 'ground') {
        // 공중 → 지상: 안전하게 y=0 지표면 착지
        S.y = 0; S.vy = 0; S.airborne = false; S.onGround = true;
      } else {
        // 지상 → 공중: 지표면에서 시작, 공중→공중: 고도 유지(천장 이내)
        S.y = Math.min(S.y, P.ceiling);
        if (prevKind === 'ground') { S.y = 0; S.vy = 0; S.airborne = false; S.onGround = true; }
      }
      // 현재 속도를 새 탈것의 최고속에 맞춰 자연스럽게 클램프
      const sp = Math.hypot(S.vx, S.vz); const lim = P.maxV * 1.05;
      if (sp > lim && sp > 0.001) { const k = lim / sp; S.vx *= k; S.vz *= k; }
      if (P.kind !== 'ground') { S.vx *= 0.85; S.vz *= 0.85; }
      S.gearMode = 'D'; S.autoR = false; S.gear = 'D'; S.reverseLights = false;
      S.drifting = false; S.boost = false; S.braking = false; S.steer = 0;
      S.justLanded = false; S.justTookOff = false;
      if (active.setDogBreed) active.setDogBreed(S.dogBreed);
      syncTransform();
      if (active.update) active.update(0, S, { headlight: 0 });
      updateVisuals(0, { headlight: 0 });
      return true;
    }

    function reset(x, z, yaw) {
      S.x = x; S.z = z; S.yaw = yaw; S.vx = 0; S.vz = 0; S.vy = 0; S.y = 0; S.steer = 0; S.speed = 0; S.vF = 0; S.vR = 0;
      S.drifting = false; S.boost = false; S.braking = false; S.throttle = false; S.roll = 0; S.pitch = 0;
      S.gearMode = 'D'; S.autoR = false; S.gear = 'D'; S.reverseLights = false;
      S.airborne = false; S.onGround = true; S.justLanded = false; S.justTookOff = false; S.wheelSpin = 0;
      skidLast[0] = null; skidLast[1] = null;
      syncTransform();
      if (active && active.update) active.update(0, S, { headlight: 0 });
    }

    function toggleGear() {
      if (S.airborne) return false;
      const vF = S.vx * Math.sin(S.yaw) + S.vz * (-Math.cos(S.yaw));
      if (Math.abs(vF) > 2.5) return false;
      if (S.gearMode === 'R') { S.gearMode = 'D'; S.autoR = false; S.gear = 'D'; }
      else { S.gearMode = 'R'; S.autoR = false; S.gear = 'R'; }
      return true;
    }
    function setGear(mode) { S.gearMode = mode === 'R' ? 'R' : 'D'; S.autoR = false; S.gear = S.gearMode; }

    // ------------------------------------------------------------ 충돌 (건물 폴리곤 + 고도 고려)
    function collide(W) {
      const R = P.radius || 1.45;
      const CX = W.CELL; const ix = Math.floor(S.x / CX), iz = Math.floor(S.z / CX);
      let hit = null;
      for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++) {
        const list = W.grid.get((ix + a) + ',' + (iz + b)); if (!list) continue;
        for (const p of list) {
          if (S.y > (p.h || 8) + 0.4) continue; // 건물 위를 비행 중이면 통과
          if (S.x < p.minX - R || S.x > p.maxX + R || S.z < p.minZ - R || S.z > p.maxZ + R) continue;
          const pts = p.pts; let best = 1e9, bx = 0, bz = 0;
          for (let i = 0; i < pts.length; i++) {
            const e0 = pts[i], e1 = pts[(i + 1) % pts.length];
            const ex = e1[0] - e0[0], ez = e1[1] - e0[1], l2 = ex * ex + ez * ez || 1e-9;
            let t = ((S.x - e0[0]) * ex + (S.z - e0[1]) * ez) / l2; t = clamp(t, 0, 1);
            const qx = e0[0] + ex * t, qz = e0[1] + ez * t; const d = Math.hypot(S.x - qx, S.z - qz);
            if (d < best) { best = d; bx = qx; bz = qz; }
          }
          const inside = global.World.pointInPoly(S.x, S.z, pts);
          if (!inside && best >= R) continue;
          let nx, nz, pen;
          if (inside) { nx = bx - S.x; nz = bz - S.z; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; pen = best + R; }
          else { nx = S.x - bx; nz = S.z - bz; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; pen = R - best; }
          hit = { nx, nz, pen, poly: p }; break;
        }
      }
      if (hit) {
        S.x += hit.nx * hit.pen; S.z += hit.nz * hit.pen;
        const bounce = P.bounce === undefined ? 1.25 : P.bounce;
        const damp = P.hitDamp === undefined ? 0.72 : P.hitDamp;
        const vn = S.vx * hit.nx + S.vz * hit.nz;
        if (vn < 0) { S.vx -= vn * hit.nx * bounce; S.vz -= vn * hit.nz * bounce; }
        S.vx *= damp; S.vz *= damp;
        S.collisions++;
        return hit;
      }
      const r = Math.hypot(S.x, S.z);
      if (r > 800) {
        const nx = -S.x / r, nz = -S.z / r;
        S.x += nx * (r - 800); S.z += nz * (r - 800);
        const vn = S.vx * nx + S.vz * nz; if (vn < 0) { S.vx -= vn * nx * 1.2; S.vz -= vn * nz * 1.2; }
        S.vx *= 0.8; S.vz *= 0.8; S.collisions++;
        return { nx, nz, pen: r - 800, boundary: true };
      }
      return null;
    }

    // ------------------------------------------------------------ 지상 물리 (v3 승용차 물리 일반화)
    function stepGround(dt, inp, W, kind) {
      let fx = Math.sin(S.yaw), fz = -Math.cos(S.yaw), rx = Math.cos(S.yaw), rz = Math.sin(S.yaw);
      let vF = S.vx * fx + S.vz * fz, vR = S.vx * rx + S.vz * rz;
      const wantUp = !!inp.up, wantDown = !!inp.down, wantBrake = !!inp.brake;
      let accelInput = false, brakeInput = false;
      if (S.gearMode === 'R') {
        if (!S.autoR) { accelInput = wantUp; brakeInput = wantDown || wantBrake; }
        else {
          if (wantDown) accelInput = true;
          else if (wantUp) {
            if (vF < -0.15) brakeInput = true;
            else { S.gearMode = 'D'; S.autoR = false; S.gear = 'D'; accelInput = true; }
          }
          brakeInput = brakeInput || wantBrake;
          if (!wantDown && !wantUp && !wantBrake && Math.abs(vF) < 0.08) { S.gearMode = 'D'; S.autoR = false; S.gear = 'D'; }
        }
      } else {
        if (wantUp) accelInput = true;
        else if (wantDown) {
          if (vF > 0.25) brakeInput = true;
          else { S.gearMode = 'R'; S.autoR = true; S.gear = 'R'; accelInput = true; }
        }
        brakeInput = brakeInput || wantBrake;
      }
      const rev = S.gearMode === 'R';
      S.gear = rev ? 'R' : 'D';
      S.reverseLights = rev;
      S.throttle = accelInput && (rev ? (wantUp || wantDown) : wantUp);
      S.braking = brakeInput;
      const wantBoost = !!inp.shift && wantUp && !rev && vF > -0.5;
      const vmax = wantBoost ? P.boostV : P.maxV;
      if (accelInput) {
        if (!rev) {
          const accel = wantBoost ? (P.boostAccel === undefined ? P.accel * 1.55 : P.boostAccel) : P.accel;
          const k = clamp(1 - vF / vmax, 0, 1);
          vF += accel * k * dt;
        } else {
          const k = clamp(1 - vF / P.revV, 0, 1);
          vF -= P.revAccel * k * dt;
          if (vF < P.revV) vF = P.revV;
        }
      }
      if (brakeInput) {
        if (vF > 0.3) vF -= P.brakeDecel * dt; else if (vF < -0.3) vF += P.brakeDecel * 0.62 * dt; else vF = 0;
      }
      if (!accelInput && !brakeInput) vF -= Math.sign(vF) * Math.min(Math.abs(vF), (P.coast0 + Math.abs(vF) * P.coastK) * dt);
      if (!rev && vF > vmax) vF -= (vF - vmax) * 2.5 * dt;
      if (rev && vF < P.revV) vF = P.revV;
      // 드리프트 (자동차/오토바이/브랜드 계열만)
      S.drifting = !!P.drift && ((!!inp.shift && Math.abs(S.steer) > 0.14 && vF > 8.5) || (S.drifting && Math.abs(vR) > 2.2 && vF > 5.5));
      S.boost = wantBoost && !S.drifting;
      // 요
      const steerGain = S.drifting ? 1.55 : 1.0;
      let yawRate = (S.steer * steerGain) * (vF / P.wheelbase) * clamp(Math.abs(vF) / 3.0, 0, 1);
      if (P.pivotRate) yawRate += S.steer * P.pivotRate * (1 - clamp(Math.abs(vF) / 3.0, 0, 1)) * (vF < -0.3 ? -0.7 : 1);
      S.yaw += yawRate * dt;
      // 횡 그립
      const gripLat = S.drifting ? 1.55 : 8.5;
      vR *= Math.exp(-gripLat * dt);
      if (S.drifting && Math.abs(vR) < 0.4 && Math.abs(S.steer) > 0.14) vR += -S.steer * vF * 0.5 * dt * 3;
      fx = Math.sin(S.yaw); fz = -Math.cos(S.yaw); rx = Math.cos(S.yaw); rz = Math.sin(S.yaw);
      S.vx = fx * vF + rx * vR; S.vz = fz * vF + rz * vR;
      S.x += S.vx * dt; S.z += S.vz * dt;
      let hit = collide(W);
      if (hit) { vF = S.vx * fx + S.vz * fz; vR = S.vx * rx + S.vz * rz; }
      S.vF = vF; S.vR = vR; S.speed = Math.hypot(S.vx, S.vz);
      // 시각: 몸체 롤/피치, 주행거리
      const targetRoll = clamp(-S.steer * vF * 0.012 * (S.drifting ? 1.6 : 1), -0.10, 0.10);
      S.roll += (targetRoll - S.roll) * Math.min(1, dt * 8);
      const accelPitch = (accelInput ? -0.022 : 0) + (S.braking ? 0.045 : 0);
      S.pitch += (accelPitch - S.pitch) * Math.min(1, dt * 6);
      S.wheelSpin += vF * dt;
      // ---- 비행기 지상 활주 → 이륙 ----
      if (kind === 'plane' && inp.ascend && S.gearMode === 'D') {
        if (vF < P.takeoffV) {
          vF += P.accel * clamp(1 - vF / (P.takeoffV + 2), 0.1, 1) * dt * 1.15;
          fx = Math.sin(S.yaw); fz = -Math.cos(S.yaw); rx = Math.cos(S.yaw); rz = Math.sin(S.yaw);
          S.vx = fx * vF + rx * vR; S.vz = fz * vF + rz * vR;
          S.vF = vF; S.speed = Math.hypot(S.vx, S.vz);
          S.wheelSpin += vF * dt * 0.9;
          S.throttle = true;
        }
        if (S.vF >= P.takeoffV && !S.airborne) {
          S.airborne = true; S.onGround = false; S.vy = 2.2; S.y = Math.max(S.y, 0.03);
          S.justTookOff = true; S.tookOffAt = performance.now();
        }
      }
      // ---- 헬기: 지상에서 상승 입력 시 즉시 수직 이륙 ----
      if (kind === 'heli' && inp.ascend && !S.airborne) {
        S.airborne = true; S.onGround = false; S.vy = P.climb * 0.65; S.y = Math.max(S.y, 0.03);
        S.justTookOff = true; S.tookOffAt = performance.now();
      }
      return hit;
    }

    // ------------------------------------------------------------ 헬기 공중
    function stepHeliAir(dt, inp, W) {
      let fx = Math.sin(S.yaw), fz = -Math.cos(S.yaw), rx = Math.cos(S.yaw), rz = Math.sin(S.yaw);
      let vF = S.vx * fx + S.vz * fz, vR = S.vx * rx + S.vz * rz;
      const wantUp = !!inp.up, wantDown = !!inp.down;
      if (wantUp && !wantDown) vF += P.accel * clamp(1 - vF / P.maxV, 0.04, 1) * dt;
      else if (wantDown && !wantUp) vF -= P.accel * 0.7 * clamp(1 + vF / (P.maxV * 0.7), 0.04, 1) * dt;
      else vF -= Math.sign(vF) * Math.min(Math.abs(vF), (0.5 + Math.abs(vF) * 0.10) * dt);
      if (inp.brake) vF -= Math.sign(vF) * Math.min(Math.abs(vF), 12 * dt);
      if (vF > P.maxV) vF -= (vF - P.maxV) * 2.0 * dt;
      const yawRate = S.steer * (0.55 + 0.65 * clamp(Math.abs(vF) / 10, 0, 1));
      S.yaw += yawRate * dt;
      vR *= Math.exp(-3.2 * dt);
      fx = Math.sin(S.yaw); fz = -Math.cos(S.yaw); rx = Math.cos(S.yaw); rz = Math.sin(S.yaw);
      S.vx = fx * vF + rx * vR; S.vz = fz * vF + rz * vR;
      S.x += S.vx * dt; S.z += S.vz * dt;
      let vyT = 0;
      if (inp.ascend && !inp.descend) vyT = P.climb; else if (inp.descend && !inp.ascend) vyT = -P.climb;
      S.vy += (vyT - S.vy) * Math.min(1, dt * 3.2);
      S.y += S.vy * dt;
      if (S.y > P.ceiling) { S.y = P.ceiling; S.vy = Math.min(0, S.vy); }
      let hit = collide(W);
      if (hit) { vF = S.vx * fx + S.vz * fz; vR = S.vx * rx + S.vz * rz; }
      S.vF = vF; S.vR = vR; S.speed = Math.hypot(S.vx, S.vz);
      S.wheelSpin += vF * dt;
      S.gear = 'D'; S.reverseLights = false; S.braking = !!inp.brake; S.throttle = wantUp || !!inp.ascend;
      S.boost = !!inp.shift && wantUp; S.drifting = false;
      if (S.y <= 0.02 && S.vy <= 0) {
        S.y = 0; S.vy = 0; S.airborne = false; S.onGround = true;
        S.vx *= 0.55; S.vz *= 0.55;
        S.vF = S.vx * fx + S.vz * fz; S.vR = S.vx * rx + S.vz * rz; S.speed = Math.hypot(S.vx, S.vz);
        S.justLanded = true; S.landedAt = performance.now();
      }
      return hit;
    }

    // ------------------------------------------------------------ 비행기 공중
    function stepPlaneAir(dt, inp, W) {
      let fx = Math.sin(S.yaw), fz = -Math.cos(S.yaw), rx = Math.cos(S.yaw), rz = Math.sin(S.yaw);
      let vF = S.vx * fx + S.vz * fz, vR = S.vx * rx + S.vz * rz;
      const wantUp = !!inp.up, wantDown = !!inp.down;
      if (wantUp) vF += P.accel * clamp(1 - vF / P.boostV, 0.03, 1) * dt;
      else if (wantDown) vF -= 6.0 * dt;
      else vF -= Math.sign(vF) * Math.min(Math.abs(vF), (0.45 + Math.abs(vF) * 0.02) * dt);
      if (inp.shift) vF += P.accel * 0.5 * clamp(1 - vF / P.boostV, 0, 1) * dt;
      vF = clamp(vF, 5.0, P.boostV);
      const turn = S.steer * 0.9 * clamp(vF / 12, 0.35, 1.15);
      S.yaw += turn * dt;
      vR *= Math.exp(-5.0 * dt);
      fx = Math.sin(S.yaw); fz = -Math.cos(S.yaw); rx = Math.cos(S.yaw); rz = Math.sin(S.yaw);
      S.vx = fx * vF + rx * vR; S.vz = fz * vF + rz * vR;
      S.x += S.vx * dt; S.z += S.vz * dt;
      let vyT;
      if (inp.ascend && !inp.descend) vyT = P.climb;
      else if (inp.descend && !inp.ascend) vyT = -P.climb;
      else vyT = (vF < P.stallV) ? -4.0 : -0.35;
      S.vy += (vyT - S.vy) * Math.min(1, dt * 3.0);
      S.y += S.vy * dt;
      if (S.y > P.ceiling) { S.y = P.ceiling; S.vy = Math.min(0, S.vy); }
      let hit = collide(W);
      if (hit) { vF = S.vx * fx + S.vz * fz; vR = S.vx * rx + S.vz * rz; }
      S.vF = vF; S.vR = vR; S.speed = Math.hypot(S.vx, S.vz);
      S.wheelSpin += vF * dt;
      S.gear = 'D'; S.reverseLights = false; S.braking = wantDown && !inp.ascend;
      S.throttle = wantUp || !!inp.ascend; S.boost = !!inp.shift; S.drifting = false;
      if (S.y <= 0.02 && S.vy <= 0) {
        S.y = 0; S.vy = 0; S.airborne = false; S.onGround = true;
        S.vx *= 0.85; S.vz *= 0.85;
        S.vF = S.vx * fx + S.vz * fz; S.vR = S.vx * rx + S.vz * rz; S.speed = Math.hypot(S.vx, S.vz);
        S.justLanded = true; S.landedAt = performance.now();
      }
      return hit;
    }

    // ------------------------------------------------------------ 공용 시각 업데이트 (모델·조명·블롭)
    let dustAcc = 0;
    function updateVisuals(dt, env) {
      const hl = env && env.headlight !== undefined ? env.headlight : 0;
      if (active) {
        active.group.position.set(S.x, S.y, S.z);
        active.group.rotation.y = -S.yaw;
        active.update(dt, S, { headlight: hl });
      }
      // 모델 라이트 이미시브
      const L = (active && active.lights) || {};
      for (const m of L.head || []) m.emissiveIntensity = 0.7 + hl * 7.0;
      for (const m of L.tail || []) m.emissiveIntensity = S.braking ? 5.4 : 1.1;
      const revOn = !!S.reverseLights && !S.airborne;
      for (const m of L.rev || []) m.emissiveIntensity = revOn ? 4.6 : 0.0;
      // 헤드라이트 스팟 (항상 2개 유지)
      const LG = P.light;
      if (LG) {
        for (let i = 0; i < 2; i++) {
          const sgn = i === 0 ? -1 : 1; const sp = spots[i];
          sp.position.set(sgn * LG.x, LG.y, LG.z);
          sp.target.position.set(sgn * LG.x * 1.4, 0, LG.target === undefined ? -17 : LG.target);
          sp.intensity = hl * (LG.power || 160);
          sp.visible = true; sp.target.visible = true;
        }
      } else {
        for (const sp of spots) { sp.intensity = 0; sp.visible = true; sp.target.visible = true; }
      }
      lightRig.position.set(S.x, S.y, S.z);
      lightRig.rotation.y = -S.yaw;
      // 접지 블롭
      const bs = P.blob || [2.4, 3.2];
      blobPlane.scale.set(bs[0] / 3.9, bs[1] / 5.9, 1);
      blobRig.position.set(S.x, 0.035, S.z);
      blobRig.rotation.y = -S.yaw;
      const airFade = P.kind === 'ground' ? 1 : clamp(1 - S.y / 38, 0.0, 1);
      blobPlane.material.opacity = 0.82 * airFade;
      blobPlane.visible = airFade > 0.02;
    }

    // ------------------------------------------------------------ 메인 update
    function update(dt, inp, W, env) {
      if (!inp) inp = {};
      const kind = P.kind;
      // 조향 입력 평활
      const steerTarget = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      const sp0 = Math.hypot(S.vx, S.vz);
      const maxSteer = P.steerMax / (1 + sp0 * 0.05);
      const rate = steerTarget !== 0 ? 6.5 : 8.5;
      S.steer += clamp(steerTarget * maxSteer - S.steer, -rate * dt, rate * dt);

      let hit = null;
      if (kind === 'plane' && (S.airborne || S.y > 0.02)) hit = stepPlaneAir(dt, inp, W);
      else if (kind === 'heli' && (S.airborne || S.y > 0.02)) hit = stepHeliAir(dt, inp, W);
      else hit = stepGround(dt, inp, W, kind);

      // ---- 시각 업데이트
      updateVisuals(dt, env);

      // ---- 스키드마크 / 먼지
      const sp = S.speed || Math.hypot(S.vx, S.vz);
      const fx = Math.sin(S.yaw), fz = -Math.cos(S.yaw), rx = Math.cos(S.yaw), rz = Math.sin(S.yaw);
      const skidVis = !!P.skid && !S.airborne && ((S.drifting && sp > 5) || (S.braking && sp > 9));
      if (skidVis) {
        const rearZ = P.rearZ === undefined ? 1.32 : P.rearZ, rearX = P.rearX === undefined ? 0.8 : P.rearX;
        for (let k = 0; k < 2; k++) {
          const side = k === 0 ? -1 : 1;
          emitSkid(k, S.x - fx * rearZ + rx * side * rearX, S.z - fz * rearZ + rz * side * rearX);
        }
        if (Math.random() < dt * 30) emitDust(S.x - fx * (rearZ + 0.1), 0.25, S.z - fz * (rearZ + 0.1));
      } else { skidLast[0] = null; skidLast[1] = null; }
      if (P.dust && !S.airborne && sp > 1.0) {
        dustAcc += dt * (P.dustRate || 10) * clamp(sp / P.maxV, 0, 1);
        while (dustAcc >= 1) {
          dustAcc -= 1;
          const rz2 = P.rearZ === undefined ? 1.2 : P.rearZ;
          emitDust(S.x - fx * rz2 + (Math.random() - 0.5) * 1.2, 0.12, S.z - fz * rz2 + (Math.random() - 0.5) * 1.2);
        }
      }
      // 먼지 업데이트
      for (let i = 0; i < DUST_N; i++) {
        if (dustLife[i] > 0) {
          dustLife[i] -= dt;
          dustPos[i * 3] += dustVel[i * 3] * dt; dustPos[i * 3 + 1] += dustVel[i * 3 + 1] * dt; dustPos[i * 3 + 2] += dustVel[i * 3 + 2] * dt;
          dustVel[i * 3 + 1] += 0.5 * dt;
          if (dustLife[i] <= 0) dustPos[i * 3 + 1] = -100;
        }
      }
      dustGeo.attributes.position.needsUpdate = true;
      // 버스트 업데이트
      let anyB = false;
      for (let i = 0; i < BURST_N; i++) {
        if (burstLife[i] > 0) {
          anyB = true; burstLife[i] -= dt;
          burstPos[i * 3] += burstVel[i * 3] * dt; burstPos[i * 3 + 1] += burstVel[i * 3 + 1] * dt; burstPos[i * 3 + 2] += burstVel[i * 3 + 2] * dt;
          burstVel[i * 3 + 1] -= 4.5 * dt;
          if (burstLife[i] <= 0) burstPos[i * 3 + 1] = -100;
        }
      }
      if (anyB) burstGeo.attributes.position.needsUpdate = true;
      return hit;
    }

    function setEnv(t) {
      for (const m of V.list) for (const mat of m.envMats || []) { mat.envMap = t; mat.needsUpdate = true; }
    }

    function debugSizes() {
      const out = {};
      const box = new THREE.Box3(), sz = new THREE.Vector3();
      for (const m of V.list) {
        const px = m.group.position.x, py = m.group.position.y, pz = m.group.position.z, ry = m.group.rotation.y;
        m.group.position.set(0, 0, 0); m.group.rotation.set(0, 0, 0); m.group.visible = true; m.group.updateMatrixWorld(true);
        box.setFromObject(m.group); box.getSize(sz);
        out[m.id] = { x: +sz.x.toFixed(2), y: +sz.y.toFixed(2), z: +sz.z.toFixed(2) };
        m.group.position.set(px, py, pz); m.group.rotation.y = ry; m.group.visible = (m.id === S.vehicle); m.group.updateMatrixWorld(true);
      }
      return out;
    }

    function debugInfo() {
      const out = {
        vehicle: S.vehicle, dogBreed: S.dogBreed,
        activeVisible: !!(active && active.group.visible),
        visibleModels: V.list.filter((m) => m.group.visible).map((m) => m.id),
        modelChildren: active ? active.group.children.length : 0,
        kind: P.kind, altitude: +S.y.toFixed(2), airborne: !!S.airborne,
      };
      if (active && active.dogInfo) out.dog = active.dogInfo();
      return out;
    }

    return {
      get group() { return active ? active.group : null; },
      state: S, reset, update, burstAt, toggleGear, setGear, setVehicle, setDogBreed, setEnv,
      isAir: () => P.kind !== 'ground',
      kind: () => P.kind,
      activePreset: () => active.preset,
      activePhys: () => P,
      activeModel: () => active,
      debugInfo, debugSizes,
      presets: V.presets, breeds: V.breeds,
    };
  }

  global.Car = { makeDriver, makeCar: makeDriver };
})(window);
