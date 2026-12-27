/* ==========================================================================
 * 우리동네 드라이버 — car.js
 * 차량 모델(곡면 차체·유리·휠 4개(조향/회전)·헤드/브레이크등·드리프트 스키드·먼지)
 * + 아케이드 주행 물리(가속/부스트/드리프트/브레이크/충돌)
 * ========================================================================== */
(function (global) {
  'use strict';
  const THREE = global.THREE;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const C = (h) => new THREE.Color(h);

  function makeCar(scene, envTex) {
    const car = new THREE.Group(); car.name = 'car';
    scene.add(car);
    const bodyGroup = new THREE.Group(); car.add(bodyGroup); // 차체 기울임(피치/롤)

    // ---- 재질 ----
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: C('#f4511e'), roughness: 0.30, metalness: 0.5, clearcoat: 1.0, clearcoatRoughness: 0.07,
      envMap: envTex || null, envMapIntensity: 1.3, // Roughness Map: 차량 도장 = 낮은 거칠기(광택)
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: C('#16222f'), roughness: 0.04, metalness: 0.25, clearcoat: 1.0, clearcoatRoughness: 0.02,
      envMap: envTex || null, envMapIntensity: 2.0, transparent: true, opacity: 0.92,
    });
    const blackTrim = new THREE.MeshStandardMaterial({ color: C('#1b1e24'), roughness: 0.6, metalness: 0.2 });
    const tireMat = new THREE.MeshStandardMaterial({ color: C('#15171b'), roughness: 0.95, metalness: 0.0 });
    const rimMat = new THREE.MeshStandardMaterial({ color: C('#d6dde6'), roughness: 0.22, metalness: 0.95, envMap: envTex || null, envMapIntensity: 1.6 });
    const headMat = new THREE.MeshStandardMaterial({ color: C('#fff6d8'), emissive: C('#fff1c4'), emissiveIntensity: 1.2, roughness: 0.2 });
    const tailMat = new THREE.MeshStandardMaterial({ color: C('#6e1010'), emissive: C('#ff2a1a'), emissiveIntensity: 1.2, roughness: 0.35 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: C('#cfd6de'), roughness: 0.18, metalness: 1.0, envMap: envTex || null, envMapIntensity: 1.8 });
    const darkGlassMat = new THREE.MeshStandardMaterial({ color: C('#0d131a'), roughness: 0.15, metalness: 0.6, envMap: envTex || null, envMapIntensity: 1.2 });

    // ---- 1) 하부 차체 (측면 프로파일 압출 + 베벨 곡면) ----
    // shape (u = -carZ 즉 앞쪽이 +), v = y
    function sideShape(pts) {
      const s = new THREE.Shape();
      s.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
      s.closePath(); return s;
    }
    function extrudeProfile(pts, depth, bevelT, bevelS, bevelSeg) {
      const shape = sideShape(pts);
      const g = new THREE.ExtrudeGeometry(shape, {
        depth: depth, bevelEnabled: bevelT > 0, bevelThickness: bevelT, bevelSize: bevelS, bevelSegments: bevelSeg || 2, steps: 1, curveSegments: 8,
      });
      g.rotateY(Math.PI / 2);            // shape x(=-z) → world z ; depth → x
      g.translate(-depth / 2, 0, 0);
      g.computeVertexNormals();
      return g;
    }
    // 프로파일: u = -z (앞 = +2.05), v = y
    const hullPts = [
      [2.06, 0.26], [2.16, 0.44], [2.14, 0.64], [2.02, 0.80], [1.60, 0.90], [0.95, 0.99], [0.30, 1.02],
      [-0.75, 1.03], [-1.65, 1.00], [-2.04, 0.92], [-2.16, 0.72], [-2.12, 0.44], [-2.02, 0.26],
      [-1.55, 0.22], [1.55, 0.22],
    ];
    const hull = new THREE.Mesh(extrudeProfile(hullPts, 1.52, 0.13, 0.10, 3), paintMat);
    hull.castShadow = true; hull.receiveShadow = true; bodyGroup.add(hull);

    // 캐빈(그린하우스, 유리)
    const cabinPts = [
      [1.00, 1.00], [0.42, 1.50], [-0.28, 1.53], [-0.92, 1.46], [-1.62, 1.00],
    ];
    const cabin = new THREE.Mesh(extrudeProfile(cabinPts, 1.36, 0.085, 0.075, 3), glassMat);
    cabin.castShadow = true; bodyGroup.add(cabin);
    // 루프 패널(도장)
    const roof = new THREE.Mesh(extrudeProfile([[0.40, 1.545], [-0.30, 1.58], [-0.88, 1.50], [-0.86, 1.435], [-0.30, 1.505], [0.36, 1.475]], 1.44, 0.05, 0.04, 2), paintMat);
    roof.castShadow = true; bodyGroup.add(roof);
    // 앞/뒤 기둥(도장) — A필러·C필러 얇게
    for (const side of [-1, 1]) {
      const aP = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 1.02), paintMat);
      aP.position.set(side * 0.735, 1.24, -0.70); aP.rotation.x = -0.86; aP.castShadow = true; bodyGroup.add(aP);
      const cP = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.86), paintMat);
      cP.position.set(side * 0.735, 1.22, 1.24); cP.rotation.x = 0.78; cP.castShadow = true; bodyGroup.add(cP);
      const bP = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.54, 0.10), paintMat);
      bP.position.set(side * 0.75, 1.24, 0.20); bodyGroup.add(bP);
    }
    // 사이드 스커트 & 휠 아치 트림
    for (const side of [-1, 1]) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 2.3), blackTrim);
      skirt.position.set(side * 0.88, 0.3, 0); bodyGroup.add(skirt);
      // 휠 아치(반원형 검은 펜더)
      for (const wz of [-1.28, 1.30]) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.055, 6, 18, Math.PI), blackTrim);
        arch.position.set(side * 0.88, 0.36, wz); arch.rotation.y = Math.PI / 2; bodyGroup.add(arch);
      }
    }
    // 프론트 그릴 + 번호판 자리
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.16, 0.06), blackTrim);
    grille.position.set(0, 0.54, -2.145); bodyGroup.add(grille);
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.1), chromeMat);
    bumperF.position.set(0, 0.34, -2.12); bodyGroup.add(bumperF);
    const bumperR = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.1), chromeMat);
    bumperR.position.set(0, 0.34, 2.12); bodyGroup.add(bumperR);

    // ---- 2) 라이트 ----
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), headMat);
      hl.scale.set(1.3, 0.75, 0.55); hl.position.set(side * 0.6, 0.76, -2.05); bodyGroup.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 0.06), tailMat);
      tl.position.set(side * 0.55, 0.88, 2.09); bodyGroup.add(tl);
      // 룸미러
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.11, 0.08), paintMat);
      mir.position.set(side * 0.93, 1.08, -0.62); bodyGroup.add(mir);
    }
    const brakeBar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.05), tailMat);
    brakeBar.position.set(0, 0.98, 2.1); bodyGroup.add(brakeBar);

    // 루프 택시등 "우리동네"
    {
      const c = document.createElement('canvas'); c.width = 256; c.height = 64;
      const x = c.getContext('2d');
      x.fillStyle = '#111827'; x.fillRect(0, 0, 256, 64);
      x.fillStyle = '#ffd166'; x.font = 'bold 40px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('우리동네', 128, 34);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const signMat = new THREE.MeshStandardMaterial({ map: t, emissive: C('#ffffff'), emissiveMap: t, emissiveIntensity: 0.9, roughness: 0.5 });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.2, 0.2), [new THREE.MeshStandardMaterial({ color: C('#1f2937') }), new THREE.MeshStandardMaterial({ color: C('#1f2937') }), new THREE.MeshStandardMaterial({ color: C('#1f2937') }), new THREE.MeshStandardMaterial({ color: C('#1f2937') }), signMat, signMat]);
      sign.position.set(0, 1.66, 0.02); bodyGroup.add(sign);
      car.userData.signMat = signMat;
    }

    // ---- 3) 휠 4개 (앞: 조향 + 회전 / 뒤: 회전) ----
    const wheelGeo = new THREE.CylinderGeometry(0.335, 0.335, 0.25, 22);
    wheelGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.20, 0.20, 0.265, 10);
    rimGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.28, 8);
    hubGeo.rotateZ(Math.PI / 2);
    const wheels = [];
    const steerPivots = [];
    const wheelDefs = [[-0.80, 0.335, -1.30, 1], [0.80, 0.335, -1.30, 1], [-0.80, 0.335, 1.32, 0], [0.80, 0.335, 1.32, 0]];
    for (const [wx, wy, wz, isFront] of wheelDefs) {
      const pivot = new THREE.Group(); pivot.position.set(wx, wy, wz); car.add(pivot);
      const spin = new THREE.Group(); pivot.add(spin);
      const tire = new THREE.Mesh(wheelGeo, tireMat); tire.castShadow = true; spin.add(tire);
      const rim = new THREE.Mesh(rimGeo, rimMat); spin.add(rim);
      const hub = new THREE.Mesh(hubGeo, hubMatG()); spin.add(hub);
      // 휠 스포크(회전이 보이게)
      for (let k = 0; k < 5; k++) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.3), rimMat);
        sp.rotation.x = k / 5 * Math.PI; spin.add(sp);
      }
      wheels.push({ pivot, spin, isFront });
      if (isFront) steerPivots.push(pivot);
    }
    function hubMatG() { return darkGlassMat; }

    // ---- 4) 바퀴 밑 그림자(블롭) ----
    const blobC = document.createElement('canvas'); blobC.width = blobC.height = 128;
    {
      const g = blobC.getContext('2d'); const gr = g.createRadialGradient(64, 64, 10, 64, 64, 64);
      gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    }
    const blobTex = new THREE.CanvasTexture(blobC);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 5.2),
      new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.75, depthWrite: false, color: C('#000000'), polygonOffset: true, polygonOffsetFactor: -1 }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; blob.renderOrder = 2; car.add(blob);

    // ---- 5) 헤드라이트 스팟 + 글로우 스프라이트 ----
    const spots = [];
    for (const side of [-1, 1]) {
      const sp = new THREE.SpotLight(C('#fff1cf'), 0, 55, 0.55, 0.65, 1.3);
      sp.position.set(side * 0.6, 0.78, -2.0);
      sp.target.position.set(side * 0.9, 0.0, -16);
      car.add(sp); car.add(sp.target); spots.push(sp);
    }
    const glowTex = new THREE.CanvasTexture(global.Tex.radialTexture(64, [[0, 'rgba(255,244,210,1)'], [0.3, 'rgba(255,230,170,0.5)'], [1, 'rgba(255,220,150,0)']]));
    const headGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: C('#fff2cf'), transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending });
    const glowSprites = [];
    for (const side of [-1, 1]) {
      const s = new THREE.Sprite(headGlowMat.clone()); s.scale.set(1.5, 1.5, 1); s.position.set(side * 0.6, 0.76, -2.15); car.add(s); glowSprites.push(s);
      const t = new THREE.Sprite(headGlowMat.clone()); t.material.color.set('#ff4a2a'); t.scale.set(1.2, 0.9, 1); t.position.set(side * 0.55, 0.88, 2.16); car.add(t); glowSprites.push(t);
    }

    // ======================================================= 스키드마크 / 먼지
    // 스키드마크: 링 버퍼 쿼드(뒤바퀴 2개)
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
    // 먼지 파티클
    const DUST_N = 90;
    const dustPos = new Float32Array(DUST_N * 3); const dustVel = new Float32Array(DUST_N * 3); const dustLife = new Float32Array(DUST_N);
    for (let i = 0; i < DUST_N; i++) dustPos[i * 3 + 1] = -100;
    const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustTex = new THREE.CanvasTexture(global.Tex.radialTexture(64, [[0, 'rgba(255,250,240,0.9)'], [0.5, 'rgba(230,215,195,0.45)'], [1, 'rgba(220,200,180,0)']]));
    const dustMat = new THREE.PointsMaterial({ map: dustTex, size: 1.15, transparent: true, opacity: 0.34, depthWrite: false, color: C('#cdbba6'), sizeAttenuation: true });
    const dust = new THREE.Points(dustGeo, dustMat); dust.frustumCulled = false; scene.add(dust);
    let dustPtr = 0;
    function emitDust(x, y, z, sp) {
      const i = dustPtr; dustPtr = (dustPtr + 1) % DUST_N;
      dustPos[i * 3] = x + (Math.random() - 0.5) * 0.5; dustPos[i * 3 + 1] = y + Math.random() * 0.2; dustPos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.5;
      dustVel[i * 3] = (Math.random() - 0.5) * 2.2; dustVel[i * 3 + 1] = 0.8 + Math.random() * 1.4; dustVel[i * 3 + 2] = (Math.random() - 0.5) * 2.2;
      dustLife[i] = 0.6 + Math.random() * 0.5;
    }
    // 체크포인트 통과 버스트(반짝이)
    const BURST_N = 60;
    const burstPos = new Float32Array(BURST_N * 3); const burstVel = new Float32Array(BURST_N * 3); const burstLife = new Float32Array(BURST_N);
    for (let i = 0; i < BURST_N; i++) burstPos[i * 3 + 1] = -100;
    const burstGeo = new THREE.BufferGeometry(); burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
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

    // ======================================================= 물리 상태
    const S = {
      x: 0, z: 0, yaw: 0, vx: 0, vz: 0, steer: 0, speed: 0, vF: 0, vR: 0,
      drifting: false, boost: false, braking: false, throttle: false, roll: 0, pitch: 0,
      collisions: 0, wheelSpin: 0,
    };
    const WHEELBASE = 2.62, CAR_R = 1.45;
    const MAX_V = 25.5, BOOST_V = 33.0, REV_V = -7.5;

    function reset(x, z, yaw) {
      S.x = x; S.z = z; S.yaw = yaw; S.vx = 0; S.vz = 0; S.steer = 0; S.speed = 0; S.vF = 0; S.vR = 0;
      S.drifting = false; S.boost = false; S.braking = false; S.throttle = false; S.roll = 0; S.pitch = 0;
      skidLast[0] = null; skidLast[1] = null;
      syncTransform();
    }

    function syncTransform() {
      car.position.set(S.x, 0, S.z);
      car.rotation.y = -S.yaw;
      bodyGroup.rotation.z = S.roll;
      bodyGroup.rotation.x = S.pitch;
    }

    // 충돌: 근처 건물 폴리곤
    function collide(W) {
      const CX = W.CELL; const ix = Math.floor(S.x / CX), iz = Math.floor(S.z / CX);
      let hit = null;
      for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++) {
        const list = W.grid.get((ix + a) + ',' + (iz + b)); if (!list) continue;
        for (const p of list) {
          if (S.x < p.minX - CAR_R || S.x > p.maxX + CAR_R || S.z < p.minZ - CAR_R || S.z > p.maxZ + CAR_R) continue;
          // 가장 가까운 에지 점
          const pts = p.pts; let best = 1e9, bx = 0, bz = 0;
          for (let i = 0; i < pts.length; i++) {
            const e0 = pts[i], e1 = pts[(i + 1) % pts.length];
            const ex = e1[0] - e0[0], ez = e1[1] - e0[1], l2 = ex * ex + ez * ez || 1e-9;
            let t = ((S.x - e0[0]) * ex + (S.z - e0[1]) * ez) / l2; t = clamp(t, 0, 1);
            const qx = e0[0] + ex * t, qz = e0[1] + ez * t; const d = Math.hypot(S.x - qx, S.z - qz);
            if (d < best) { best = d; bx = qx; bz = qz; }
          }
          const inside = global.World.pointInPoly(S.x, S.z, pts);
          if (!inside && best >= CAR_R) continue;
          let nx, nz, pen;
          if (inside) { nx = bx - S.x; nz = bz - S.z; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; pen = best + CAR_R; }
          else { nx = S.x - bx; nz = S.z - bz; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; pen = CAR_R - best; }
          hit = { nx, nz, pen, poly: p };
          break;
        }
      }
      if (hit) {
        S.x += hit.nx * hit.pen; S.z += hit.nz * hit.pen;
        const vn = S.vx * hit.nx + S.vz * hit.nz;
        if (vn < 0) { S.vx -= vn * hit.nx * 1.25; S.vz -= vn * hit.nz * 1.25; }
        S.vx *= 0.72; S.vz *= 0.72;
        S.collisions++;
        return hit;
      }
      // 월드 경계(반경 800m)
      const r = Math.hypot(S.x, S.z);
      if (r > 800) {
        const nx = -S.x / r, nz = -S.z / r;
        S.x += nx * (r - 800); S.z += nz * (r - 800);
        const vn = S.vx * nx + S.vz * nz; if (vn < 0) { S.vx -= vn * nx * 1.2; S.vz -= vn * nz * 1.2; }
        S.vx *= 0.8; S.vz *= 0.8;
        S.collisions++;
        return { nx, nz, pen: r - 800, boundary: true };
      }
      return null;
    }

    // dt: 초, inp: {up, down, left, right, brake, shift}
    function update(dt, inp, W, env) {
      // ---- 조향 입력 ----
      const steerTarget = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      const sp = Math.hypot(S.vx, S.vz);
      const maxSteer = 0.60 / (1 + sp * 0.05);
      const rate = steerTarget !== 0 ? 6.5 : 8.5;
      S.steer += clamp(steerTarget * maxSteer - S.steer, -rate * dt, rate * dt);
      // ---- 추진 ----
      let fx = Math.sin(S.yaw), fz = -Math.cos(S.yaw);
      let rx = Math.cos(S.yaw), rz = Math.sin(S.yaw);
      let vF = S.vx * fx + S.vz * fz, vR = S.vx * rx + S.vz * rz;
      S.throttle = !!inp.up; S.braking = !!inp.brake || (inp.down && vF > 0.5);
      const wantBoost = !!inp.shift && inp.up && vF > -0.5;
      const vmax = wantBoost ? BOOST_V : MAX_V;
      if (inp.up) {
        const accel = wantBoost ? 16.5 : 10.5;
        const k = clamp(1 - vF / vmax, 0, 1);
        vF += accel * k * dt;
      } else if (inp.down) {
        if (vF > 0.5) vF -= 22 * dt;
        else vF = Math.max(REV_V, vF - 7 * dt);
      }
      if (inp.brake) {
        if (vF > 0.3) vF -= 26 * dt; else if (vF < -0.3) vF += 16 * dt; else vF = 0;
      }
      // 저항
      if (!inp.up && !inp.down) vF -= Math.sign(vF) * Math.min(Math.abs(vF), (1.4 + Math.abs(vF) * 0.22) * dt);
      if (wantBoost && vF > vmax) vF = vmax;
      if (vF > vmax) vF -= (vF - vmax) * 2.5 * dt;
      // ---- 드리프트 판정 ----
      const wasDrift = S.drifting;
      S.drifting = (!!inp.shift && Math.abs(S.steer) > 0.14 && vF > 8.5) || (S.drifting && Math.abs(vR) > 2.2 && vF > 5.5);
      S.boost = wantBoost && !S.drifting;
      // ---- 요(yaw) ----
      const steerGain = S.drifting ? 1.55 : 1.0;
      const yawRate = (S.steer * steerGain) * (vF / WHEELBASE) * clamp(sp / 3.5, -1, 1) * (vF < 0 ? -1 : 1);
      S.yaw += yawRate * dt;
      // ---- 횡방향 그립 ----
      const gripLat = S.drifting ? 1.55 : 8.5;
      vR *= Math.exp(-gripLat * dt);
      if (S.drifting && Math.abs(vR) < 0.4 && Math.abs(S.steer) > 0.14) vR += -S.steer * vF * 0.5 * dt * 3; // 미끄러짐 생성
      // ---- 속도 재구성 + 이동 ----
      fx = Math.sin(S.yaw); fz = -Math.cos(S.yaw); rx = Math.cos(S.yaw); rz = Math.sin(S.yaw);
      S.vx = fx * vF + rx * vR; S.vz = fz * vF + rz * vR;
      S.x += S.vx * dt; S.z += S.vz * dt;
      // ---- 충돌 ----
      let hit = collide(W);
      if (hit) {
        // 충돌 후 재계산
        vF = S.vx * fx + S.vz * fz; vR = S.vx * rx + S.vz * rz;
      }
      S.vF = vF; S.vR = vR; S.speed = Math.hypot(S.vx, S.vz);
      // ---- 시각: 몸체 롤/피치, 휠 ----
      const targetRoll = clamp(-S.steer * vF * 0.012 * (S.drifting ? 1.6 : 1), -0.10, 0.10);
      S.roll += (targetRoll - S.roll) * Math.min(1, dt * 8);
      const accelPitch = (inp.up ? -0.022 : 0) + (S.braking ? 0.045 : 0);
      S.pitch += (accelPitch - S.pitch) * Math.min(1, dt * 6);
      S.wheelSpin += (vF / 0.335) * dt;
      for (const w of wheels) {
        w.spin.rotation.x = S.wheelSpin;
        if (w.isFront) w.pivot.rotation.y = -S.steer * 1.0;
      }
      syncTransform();
      // ---- 라이트 상태 ----
      tailMat.emissiveIntensity = S.braking ? 4.8 : 1.2;
      const hl = env ? env.headlight : 0;
      headMat.emissiveIntensity = 0.7 + hl * 7.0;
      tailMat.color.set(hl > 0.5 ? '#ff3b2f' : '#6e1010');
      for (const sp2 of spots) { sp2.intensity = hl * 160; sp2.visible = hl > 0.05; sp2.target.visible = hl > 0.05; }
      glowSprites[0].material.opacity = 0.15 + hl * 0.85; glowSprites[1].material.opacity = 0.15 + hl * 0.85;
      glowSprites[2].material.opacity = 0.2 + hl * 0.8 + (S.braking ? 0.5 : 0); glowSprites[3].material.opacity = glowSprites[2].material.opacity;
      if (car.userData.signMat) car.userData.signMat.emissiveIntensity = 0.5 + hl * 1.4;
      // ---- 스키드 / 먼지 ----
      const driftingVis = (S.drifting && sp > 5) || (S.braking && sp > 9);
      if (driftingVis) {
        const bx = S.x, bz = S.z;
        for (let k = 0; k < 2; k++) {
          const side = k === 0 ? -1 : 1;
          // 뒤바퀴 접지점(약간 뒤로)
          const wx = bx - fx * 1.32 + rx * side * 0.8, wz = bz - fz * 1.32 + rz * side * 0.8;
          emitSkid(k, wx, wz);
        }
        if (Math.random() < dt * 30) emitDust(S.x - fx * 1.4, 0.25, S.z - fz * 1.4, sp);
      } else { skidLast[0] = null; skidLast[1] = null; }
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

    function setEnv(t) { for (const m of [paintMat, glassMat, rimMat, chromeMat, darkGlassMat]) { m.envMap = t; m.needsUpdate = true; } }
    return { group: car, body: bodyGroup, state: S, reset, update, burstAt, headMat, tailMat, paintMat, glassMat, setEnv };
  }

  global.Car = { makeCar };
})(window);
