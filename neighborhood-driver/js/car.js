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

    // ---- 재질 (v3: 짙은 틴팅 유리 + 클리어코트 도장 + RoomEnvironment 반사) ----
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: C('#e8471c'), roughness: 0.28, metalness: 0.45, clearcoat: 1.0, clearcoatRoughness: 0.06,
      envMap: envTex || null, envMapIntensity: 1.35,
    });
    const paintDark = new THREE.MeshPhysicalMaterial({ color: C('#23272e'), roughness: 0.4, metalness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.15, envMap: envTex || null, envMapIntensity: 0.9 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: C('#060d14'), roughness: 0.05, metalness: 0.42, clearcoat: 1.0, clearcoatRoughness: 0.03,
      envMap: envTex || null, envMapIntensity: 0.95, transparent: true, opacity: 0.94,
    });
    const blackTrim = new THREE.MeshStandardMaterial({ color: C('#171a20'), roughness: 0.55, metalness: 0.25 });
    const tireMat = new THREE.MeshStandardMaterial({ color: C('#121418'), roughness: 0.96, metalness: 0.0 });
    const rimMat = new THREE.MeshStandardMaterial({ color: C('#d9e0e8'), roughness: 0.2, metalness: 0.95, envMap: envTex || null, envMapIntensity: 1.7 });
    const rimDark = new THREE.MeshStandardMaterial({ color: C('#2a2e36'), roughness: 0.35, metalness: 0.8, envMap: envTex || null, envMapIntensity: 1.0 });
    const headMat = new THREE.MeshStandardMaterial({ color: C('#fff6d8'), emissive: C('#fff1c4'), emissiveIntensity: 1.2, roughness: 0.2 });
    const drlMat = new THREE.MeshStandardMaterial({ color: C('#e8f1ff'), emissive: C('#cfe4ff'), emissiveIntensity: 0.8, roughness: 0.3 });
    const tailMat = new THREE.MeshStandardMaterial({ color: C('#6e1010'), emissive: C('#ff2a1a'), emissiveIntensity: 1.2, roughness: 0.35 });
    const reverseMat = new THREE.MeshStandardMaterial({ color: C('#cfd4dc'), emissive: C('#ffffff'), emissiveIntensity: 0.0, roughness: 0.28 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: C('#cfd6de'), roughness: 0.16, metalness: 1.0, envMap: envTex || null, envMapIntensity: 1.9 });
    const darkGlassMat = new THREE.MeshStandardMaterial({ color: C('#0d131a'), roughness: 0.15, metalness: 0.6, envMap: envTex || null, envMapIntensity: 1.2 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: C('#f2a11c'), roughness: 0.45, metalness: 0.4 });

    // ---- 1) 차체 프로파일 (4.6m × 1.9m × 1.47m급) ----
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
      g.rotateY(Math.PI / 2);
      g.translate(-depth / 2, 0, 0);
      g.computeVertexNormals();
      return g;
    }
    // 프로파일: u = -z (앞 = +2.32), v = y
    const hullPts = [
      [2.20, 0.30], [2.32, 0.48], [2.29, 0.68], [2.12, 0.84], [1.72, 0.94], [1.06, 1.00], [0.34, 1.03],
      [-0.80, 1.04], [-1.74, 1.01], [-2.14, 0.94], [-2.31, 0.74], [-2.27, 0.46], [-2.15, 0.28],
      [-1.62, 0.22], [1.62, 0.22],
    ];
    const hull = new THREE.Mesh(extrudeProfile(hullPts, 1.60, 0.125, 0.10, 3), paintMat);
    hull.castShadow = true; hull.receiveShadow = true; bodyGroup.add(hull);

    // 그린하우스(짙은 틴팅 유리)
    const cabinPts = [[1.06, 1.01], [0.46, 1.44], [-0.34, 1.475], [-0.96, 1.42], [-1.70, 1.01]];
    const cabin = new THREE.Mesh(extrudeProfile(cabinPts, 1.42, 0.085, 0.075, 3), glassMat);
    cabin.castShadow = true; bodyGroup.add(cabin);
    // 루프 패널(도장)
    const roof = new THREE.Mesh(extrudeProfile([[0.44, 1.49], [-0.34, 1.525], [-0.96, 1.47], [-0.94, 1.405], [-0.34, 1.455], [0.40, 1.425]], 1.50, 0.05, 0.04, 2), paintMat);
    roof.castShadow = true; bodyGroup.add(roof);
    // 기둥 A/B/C · 몰딩 · 손잡이 · 미러 · 스커트 · 휠 아치
    for (const side of [-1, 1]) {
      const aP = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.075, 1.02), paintMat);
      aP.position.set(side * 0.765, 1.22, -0.76); aP.rotation.x = -0.77; aP.castShadow = true; bodyGroup.add(aP);
      const cP = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.085, 0.88), paintMat);
      cP.position.set(side * 0.765, 1.20, 1.33); cP.rotation.x = 0.74; cP.castShadow = true; bodyGroup.add(cP);
      const bP = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 0.10), paintDark);
      bP.position.set(side * 0.775, 1.22, 0.22); bodyGroup.add(bP);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 2.35), chromeMat);
      trim.position.set(side * 0.80, 1.04, 0.05); bodyGroup.add(trim);
      for (const hz of [-0.45, 0.62]) {
        const hd = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.22), chromeMat);
        hd.position.set(side * 0.895, 0.93, hz); bodyGroup.add(hd);
      }
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.15, 2.15), blackTrim);
      skirt.position.set(side * 0.905, 0.31, 0.02); bodyGroup.add(skirt);
      for (const wz of [-1.44, 1.46]) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 6, 20, Math.PI), blackTrim);
        arch.position.set(side * 0.905, 0.37, wz); arch.rotation.y = Math.PI / 2; bodyGroup.add(arch);
      }
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.115, 0.09), paintMat);
      mir.position.set(side * 0.985, 1.07, -0.60); bodyGroup.add(mir);
      const mirArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.04), paintDark);
      mirArm.position.set(side * 0.88, 1.05, -0.60); bodyGroup.add(mirArm);
    }
    // 그릴 · DRL · 범퍼 · 번호판 · 스포일러
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.17, 0.06), blackTrim);
    grille.position.set(0, 0.56, -2.40); bodyGroup.add(grille);
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.035, 0.03), drlMat);
    drl.position.set(0, 0.80, -2.42); bodyGroup.add(drl);
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.11, 0.1), chromeMat);
    bumperF.position.set(0, 0.36, -2.39); bodyGroup.add(bumperF);
    const bumperR = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.11, 0.1), chromeMat);
    bumperR.position.set(0, 0.36, 2.39); bodyGroup.add(bumperR);
    const plateMat = new THREE.MeshStandardMaterial({ color: C('#e9e3d3'), roughness: 0.55 });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.13, 0.03), plateMat);
    plate.position.set(0, 0.60, 2.405); bodyGroup.add(plate);
    const plateF = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.13, 0.03), plateMat);
    plateF.position.set(0, 0.52, -2.415); bodyGroup.add(plateF);
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.05, 0.24), paintMat);
    spoiler.position.set(0, 1.47, 1.62); spoiler.rotation.x = -0.12; bodyGroup.add(spoiler);

    // ---- 2) 라이트 (분리형 하우징 + 발광) ----
    for (const side of [-1, 1]) {
      const hlHouse = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 0.08), darkGlassMat);
      hlHouse.position.set(side * 0.60, 0.79, -2.345); bodyGroup.add(hlHouse);
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 10), headMat);
      hl.scale.set(1.3, 0.72, 0.55); hl.position.set(side * 0.60, 0.79, -2.38); bodyGroup.add(hl);
      const tHouse = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.07), darkGlassMat);
      tHouse.position.set(side * 0.52, 0.90, 2.345); bodyGroup.add(tHouse);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.13, 0.05), tailMat);
      tl.position.set(side * 0.58, 0.90, 2.385); bodyGroup.add(tl);
      // 후진등(흰색) — 기어 R에서 점등
      const rl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.05), reverseMat);
      rl.position.set(side * 0.24, 0.90, 2.385); bodyGroup.add(rl);
    }
    const brakeBar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.045, 0.05), tailMat);
    brakeBar.position.set(0, 1.15, 2.36); bodyGroup.add(brakeBar);

    // 루프 택시등 "우리동네"
    {
      const c = document.createElement('canvas'); c.width = 256; c.height = 64;
      const x = c.getContext('2d');
      x.fillStyle = '#111827'; x.fillRect(0, 0, 256, 64);
      x.fillStyle = '#ffd166'; x.font = '700 40px Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('우리동네', 128, 34);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const signMat = new THREE.MeshStandardMaterial({ map: t, emissive: C('#ffffff'), emissiveMap: t, emissiveIntensity: 0.9, roughness: 0.5 });
      const dark = new THREE.MeshStandardMaterial({ color: C('#1f2937') });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.2, 0.2), [dark, dark, dark, dark, signMat, signMat]);
      sign.position.set(0, 1.63, 0.03); bodyGroup.add(sign);
      car.userData.signMat = signMat;
    }

    // ---- 3) 휠 4개 (앞: 조향 + 회전 / 뒤: 회전) — 타이어·림·스포크·캘리퍼 ----
    const wheelGeo = new THREE.CylinderGeometry(0.345, 0.345, 0.27, 24); wheelGeo.rotateZ(Math.PI / 2);
    const tireRingGeo = new THREE.TorusGeometry(0.275, 0.07, 8, 22); tireRingGeo.rotateY(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.215, 0.215, 0.285, 18); rimGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.30, 10); hubGeo.rotateZ(Math.PI / 2);
    const spokeGeo = new THREE.BoxGeometry(0.30, 0.045, 0.26);
    const caliperGeo = new THREE.BoxGeometry(0.035, 0.14, 0.10);
    const wheels = [];
    const steerPivots = [];
    const wheelDefs = [[-0.855, 0.345, -1.44, 1], [0.855, 0.345, -1.44, 1], [-0.855, 0.345, 1.46, 0], [0.855, 0.345, 1.46, 0]];
    for (const [wx, wy, wz, isFront] of wheelDefs) {
      const pivot = new THREE.Group(); pivot.position.set(wx, wy, wz); car.add(pivot);
      const spin = new THREE.Group(); pivot.add(spin);
      const tire = new THREE.Mesh(wheelGeo, tireMat); tire.castShadow = true; spin.add(tire);
      for (const sx of [-0.09, 0.09]) { const ring = new THREE.Mesh(tireRingGeo, tireMat); ring.position.x = sx; spin.add(ring); }
      const rim = new THREE.Mesh(rimGeo, rimDark); spin.add(rim);
      const hub = new THREE.Mesh(hubGeo, darkGlassMat); spin.add(hub);
      for (let k = 0; k < 5; k++) {
        for (const da of [-0.13, 0.13]) {
          const sp = new THREE.Mesh(spokeGeo, rimMat);
          sp.rotation.x = k / 5 * Math.PI * 2 + da; spin.add(sp);
        }
      }
      // 브레이크 캘리퍼(회전 안 함)
      const cal = new THREE.Mesh(caliperGeo, caliperMat);
      cal.position.set(wx > 0 ? 0.085 : -0.085, 0.06, 0.10); pivot.add(cal);
      wheels.push({ pivot, spin, isFront });
      if (isFront) steerPivots.push(pivot);
    }

    // ---- 4) 차 밑 접지 그림자(블롭) ----
    const blobC = document.createElement('canvas'); blobC.width = blobC.height = 128;
    {
      const g = blobC.getContext('2d'); const gr = g.createRadialGradient(64, 64, 10, 64, 64, 64);
      gr.addColorStop(0, 'rgba(0,0,0,0.82)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    }
    const blobTex = new THREE.CanvasTexture(blobC);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 5.9),
      new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.82, depthWrite: false, color: C('#000000'), polygonOffset: true, polygonOffsetFactor: -1 }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.035; blob.renderOrder = 2; car.add(blob);

    // ---- 5) 헤드라이트 스팟 + 글로우 스프라이트 ----
    const spots = [];
    for (const side of [-1, 1]) {
      const sp = new THREE.SpotLight(C('#fff1cf'), 0, 58, 0.56, 0.66, 1.3);
      sp.position.set(side * 0.6, 0.80, -2.2);
      sp.target.position.set(side * 0.9, 0.0, -17);
      car.add(sp); car.add(sp.target); spots.push(sp);
    }
    const glowTex = new THREE.CanvasTexture(global.Tex.radialTexture(64, [[0, 'rgba(255,244,210,1)'], [0.3, 'rgba(255,230,170,0.5)'], [1, 'rgba(255,220,150,0)']]));
    const headGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: C('#fff2cf'), transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending });
    const glowSprites = [];
    const revGlow = [];
    for (const side of [-1, 1]) {
      const s = new THREE.Sprite(headGlowMat.clone()); s.scale.set(1.5, 1.5, 1); s.position.set(side * 0.60, 0.79, -2.46); car.add(s); glowSprites.push(s);
      const t = new THREE.Sprite(headGlowMat.clone()); t.material.color.set('#ff4a2a'); t.scale.set(1.25, 0.95, 1); t.position.set(side * 0.58, 0.90, 2.46); car.add(t); glowSprites.push(t);
      const rv = new THREE.Sprite(headGlowMat.clone()); rv.material.color.set('#ffffff'); rv.scale.set(0.95, 0.75, 1); rv.position.set(side * 0.24, 0.90, 2.46); rv.material.opacity = 0; car.add(rv); revGlow.push(rv);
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
      gearMode: 'D', autoR: false, gear: 'D', reverseLights: false,
    };
    const WHEELBASE = 2.62, CAR_R = 1.45;
    const MAX_V = 25.5, BOOST_V = 33.0, REV_V = -8.5;

    function reset(x, z, yaw) {
      S.x = x; S.z = z; S.yaw = yaw; S.vx = 0; S.vz = 0; S.steer = 0; S.speed = 0; S.vF = 0; S.vR = 0;
      S.drifting = false; S.boost = false; S.braking = false; S.throttle = false; S.roll = 0; S.pitch = 0;
      S.gearMode = 'D'; S.autoR = false; S.gear = 'D'; S.reverseLights = false;
      skidLast[0] = null; skidLast[1] = null;
      syncTransform();
    }

    // 기어 전환(R키·모바일 후진 버튼): 정지·저속에서만 D ↔ R
    function toggleGear() {
      const vF = S.vx * Math.sin(S.yaw) + S.vz * (-Math.cos(S.yaw));
      if (Math.abs(vF) > 2.5) return false;
      if (S.gearMode === 'R') { S.gearMode = 'D'; S.autoR = false; S.gear = 'D'; }
      else { S.gearMode = 'R'; S.autoR = false; S.gear = 'R'; }
      return true;
    }
    function setGear(mode) {
      S.gearMode = mode === 'R' ? 'R' : 'D'; S.autoR = false; S.gear = S.gearMode;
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
      // ---- 기어/입력 해석 (D: 정상 / R: 후진) ----
      //   · D에서 ↓/S를 정지 상태로 계속 누르면 자연스럽게 후진(R)로 진입
      //   · R키·모바일 [후진 R] 버튼으로 D ↔ R 토글(정지·저속에서)
      //   · 수동 R에서는 ↑(액셀)=후진 가속, ↓/브레이크=제동
      const wantUp = !!inp.up, wantDown = !!inp.down, wantBrake = !!inp.brake;
      let accelInput = false, brakeInput = false;
      if (S.gearMode === 'R') {
        if (!S.autoR) {
          accelInput = wantUp;
          brakeInput = wantDown || wantBrake;
        } else {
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
      const vmax = wantBoost ? BOOST_V : MAX_V;
      if (accelInput) {
        if (!rev) {
          const accel = wantBoost ? 16.5 : 10.5;
          const k = clamp(1 - vF / vmax, 0, 1);
          vF += accel * k * dt;
        } else {
          const k = clamp(1 - vF / REV_V, 0, 1);
          vF -= 6.8 * k * dt;
          if (vF < REV_V) vF = REV_V;
        }
      }
      if (brakeInput) {
        if (vF > 0.3) vF -= 26 * dt; else if (vF < -0.3) vF += 16 * dt; else vF = 0;
      }
      // 저항(코스팅)
      if (!accelInput && !brakeInput) vF -= Math.sign(vF) * Math.min(Math.abs(vF), (1.35 + Math.abs(vF) * 0.24) * dt);
      if (!rev && vF > vmax) vF -= (vF - vmax) * 2.5 * dt;
      // ---- 드리프트 판정 ----
      const wasDrift = S.drifting;
      S.drifting = (!!inp.shift && Math.abs(S.steer) > 0.14 && vF > 8.5) || (S.drifting && Math.abs(vR) > 2.2 && vF > 5.5);
      S.boost = wantBoost && !S.drifting;
      // ---- 요(yaw) — 자전거 모델: yawRate ∝ vF/L · tan(δ). 후진(vF<0)에서는 자연스럽게 조향 방향이 반전된다 ----
      const steerGain = S.drifting ? 1.55 : 1.0;
      const yawRate = (S.steer * steerGain) * (vF / WHEELBASE) * clamp(Math.abs(vF) / 3.0, 0, 1);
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
      tailMat.emissiveIntensity = S.braking ? 5.4 : 1.1;
      const hl = env ? env.headlight : 0;
      headMat.emissiveIntensity = 0.7 + hl * 7.0;
      tailMat.color.set(hl > 0.5 ? '#ff3b2f' : '#6e1010');
      // 후진등(흰색) — 기어 R에서 점등
      const revOn = !!S.reverseLights;
      reverseMat.emissiveIntensity = revOn ? 4.6 : 0.0;
      revGlow[0].material.opacity = revOn ? 0.95 : 0.0; revGlow[1].material.opacity = revOn ? 0.95 : 0.0;
      // 라이트 개수를 항상 일정하게 유지(visible 토글 시 셰이더 재컴파일 폭주 방지) — 낮에는 intensity 0
      for (const sp2 of spots) { sp2.intensity = hl * 160; sp2.visible = true; sp2.target.visible = true; }
      glowSprites[0].material.opacity = 0.15 + hl * 0.85; glowSprites[1].material.opacity = 0.15 + hl * 0.85;
      glowSprites[2].material.opacity = 0.2 + hl * 0.8 + (S.braking ? 0.55 : 0); glowSprites[3].material.opacity = glowSprites[2].material.opacity;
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
    return { group: car, body: bodyGroup, state: S, reset, update, burstAt, headMat, tailMat, reverseMat, paintMat, glassMat, setEnv, toggleGear, setGear };
  }

  global.Car = { makeCar };
})(window);
