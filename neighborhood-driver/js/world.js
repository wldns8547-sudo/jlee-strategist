/* ==========================================================================
 * 우리동네 드라이버 — world.js
 * 실제 OSM(중산초등학교 반경 850m) 데이터를 3D 도시로 변환.
 *  - 도로 리본 + 차선/횡단보도 + 인도(연석)
 *  - 건물 외벽(층·창문 타일 UV) + 지붕 + 정점 색상
 *  - 공원·녹지·운동장(모래)·하천·호수
 *  - 중산초등학교 포인트 연출(본관·운동장·골대·깃발·간판·교문)
 *  - 가로수·가로등·신호등 (Instanced/Merged)
 *  - 하늘 셰이더 돔 + 구름 + 거리 안개 + 3테마(낮/노을/밤)
 * ========================================================================== */
(function (global) {
  'use strict';
  const THREE = global.THREE;

  // ------------------------------------------------------------------ Builder
  function Builder() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.idx = []; }
  Builder.prototype.vert = function (x, y, z, nx, ny, nz, u, v, c) {
    const i = this.pos.length / 3;
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.uv.push(u, v); this.col.push(c.r, c.g, c.b);
    return i;
  };
  Builder.prototype.tri = function (i1, i2, i3) { this.idx.push(i1, i2, i3); };
  // 평면(위쪽) 삼각형: winding 자동 보정
  Builder.prototype.triUp = function (p1, p2, p3, uv1, uv2, uv3, c) {
    const ax = p2[0] - p1[0], az = p2[2] - p1[2], bx = p3[0] - p1[0], bz = p3[2] - p1[2];
    const ny = az * bx - ax * bz; // cross(p2-p1, p3-p1).y
    let o1 = p2, o2 = p3, u2 = uv2, u3 = uv3;
    if (ny < 0) { o1 = p3; o2 = p2; u2 = uv3; u3 = uv2; }
    const a = this.vert(p1[0], p1[1], p1[2], 0, 1, 0, uv1[0], uv1[1], c);
    const b = this.vert(o1[0], o1[1], o1[2], 0, 1, 0, u2[0], u2[1], c);
    const d = this.vert(o2[0], o2[1], o2[2], 0, 1, 0, u3[0], u3[1], c);
    this.tri(a, b, d);
  };
  Builder.prototype.toGeometry = function () {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  };

  // ------------------------------------------------------------------ helpers
  const C = (hex) => new THREE.Color(hex);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function hashF(n) { const x = Math.sin(n * 12.9898 + 4.1414) * 43758.5453; return x - Math.floor(x); }

  function pointInPoly(x, z, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], zi = pts[i][1], xj = pts[j][0], zj = pts[j][1];
      if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi + 1e-12) + xi)) inside = !inside;
    }
    return inside;
  }
  function polyCentroid(pts) {
    let sx = 0, sz = 0; for (const p of pts) { sx += p[0]; sz += p[1]; }
    return [sx / pts.length, sz / pts.length];
  }
  function polyArea(pts) {
    let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
    return Math.abs(a) / 2;
  }

  // 폴리라인 좌표 → 리본(좌우 오프셋) 버텍스 생성
  function ribbonSections(pts, halfW) {
    const n = pts.length, sec = [];
    for (let i = 0; i < n; i++) {
      let dx = 0, dz = 0;
      const p = pts[i];
      if (i > 0) { const q = pts[i - 1]; dx += p[0] - q[0]; dz += p[1] - q[1]; }
      if (i < n - 1) { const q = pts[i + 1]; dx += q[0] - p[0]; dz += q[1] - p[1]; }
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      // 좌측 노멀
      let nx = dz, nz = -dx;
      // 마이터 보정
      let scale = 1;
      if (i > 0 && i < n - 1) {
        const q0 = pts[i - 1], q1 = pts[i + 1];
        const d1x = (p[0] - q0[0]), d1z = (p[1] - q0[1]); const l1 = Math.hypot(d1x, d1z) || 1;
        const d2x = (q1[0] - p[0]), d2z = (q1[1] - p[1]); const l2 = Math.hypot(d2x, d2z) || 1;
        const n1x = d1z / l1, n1z = -d1x / l1, n2x = d2z / l2, n2z = -d2x / l2;
        nx = n1x + n2x; nz = n1z + n2z; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
        const cosHalf = Math.max(0.35, nx * n1x + nz * n1z);
        scale = Math.min(2.0, 1 / cosHalf);
      }
      sec.push({ L: [p[0] + nx * halfW * scale, p[1] + nz * halfW * scale], R: [p[0] - nx * halfW * scale, p[1] - nz * halfW * scale] });
    }
    return sec;
  }

  // 리본을 Builder에 추가 (평면, y 고정)
  function addRibbonPlanar(b, pts, halfW, y, uvScale, color, crossU, capEnds) {
    if (pts.length < 2) return;
    const sec = ribbonSections(pts, halfW);
    // 누적 거리
    let acc = 0; const dist = [0];
    for (let i = 1; i < pts.length; i++) { acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); dist.push(acc); }
    const base = b.pos.length / 3;
    for (let i = 0; i < pts.length; i++) {
      const s = sec[i];
      const ul = crossU != null ? crossU[0] : 0, ur = crossU != null ? crossU[1] : halfW * 2 / uvScale;
      const v = dist[i] / uvScale;
      b.vert(s.L[0], y, s.L[1], 0, 1, 0, ul, v, color);
      b.vert(s.R[0], y, s.R[1], 0, 1, 0, ur, v, color);
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = base + i * 2, bb = a + 1, c = a + 2, d = a + 3;
      // winding 확인: (a=L_i, b=R_i, c=L_{i+1})
      const p0 = [b.pos[a * 3], 0, b.pos[a * 3 + 2]], p1 = [b.pos[bb * 3], 0, b.pos[bb * 3 + 2]], p2 = [b.pos[c * 3], 0, b.pos[c * 3 + 2]];
      const ny = (p1[2] - p0[2]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[2] - p0[2]);
      if (ny < 0) { b.tri(a, c, bb); b.tri(bb, c, d); } else { b.tri(a, bb, c); b.tri(bb, d, c); }
    }
  }

  // 리본을 Builder에 추가 (수직 벽: 인도 가장자리/연석)
  function addRibbonWall(b, pts, halfW, y0, y1, color) {
    const sec = ribbonSections(pts, halfW);
    for (let i = 0; i < pts.length - 1; i++) {
      for (const side of ['L', 'R']) {
        const a = sec[i][side], c = sec[i + 1][side];
        const dx = c[0] - a[0], dz = c[1] - a[1];
        // 세그먼트 진행 방향의 법선(바깥)
        let nx = dz, nz = -dx; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
        if (side === 'L') { nx = -nx; nz = -nz; }
        const p0 = [a[0], y0, a[1]], p1 = [c[0], y0, c[1]], p2 = [c[0], y1, c[1]], p3 = [a[0], y1, a[1]];
        // winding: normal(nx,0,nz) 와 일치하도록
        const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
        const cx = e1[1] * e2[2] - e1[2] * e2[1], cy = e1[2] * e2[0] - e1[0] * e2[2], cz = e1[0] * e2[1] - e1[1] * e2[0];
        const flip = (cx * nx + cy * 0 + cz * nz) < 0;
        const q = [p0, p1, p2, p3], cols = [color, color, color, color];
        const vs = q.map((p) => b.vert(p[0], p[1], p[2], nx, 0, nz, 0, 0, color));
        if (!flip) { b.tri(vs[0], vs[1], vs[2]); b.tri(vs[0], vs[2], vs[3]); }
        else { b.tri(vs[0], vs[2], vs[1]); b.tri(vs[0], vs[3], vs[2]); }
      }
    }
  }

  // 스트리트 라인(점선) 생성: 폴리라인을 따라 일정 간격 대시 리본
  function addDashedLine(b, pts, offset, dashLen, gapLen, width, y, color) {
    // offset: 중심선에서 좌/우로 이동한 거리(+는 좌측)
    if (gapLen <= 0) { // 실선
      const nrm0 = [];
      for (let i = 0; i < pts.length; i++) {
        let dx = 0, dz = 0; const p = pts[i];
        if (i > 0) { const q = pts[i - 1]; dx += p[0] - q[0]; dz += p[1] - q[1]; }
        if (i < pts.length - 1) { const q = pts[i + 1]; dx += q[0] - p[0]; dz += q[1] - p[1]; }
        const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; nrm0.push([dz, -dx]);
      }
      const sh = pts.map((p, i) => [p[0] + nrm0[i][0] * offset, p[1] + nrm0[i][1] * offset]);
      for (let i = 0; i < sh.length - 1; i++) {
        const a = sh[i], c = sh[i + 1]; const ddx = c[0] - a[0], ddz = c[1] - a[1], dl = Math.hypot(ddx, ddz) || 1;
        const nx = ddz / dl * width / 2, nz = -ddx / dl * width / 2;
        addQuadFlat(b, [a[0] + nx, a[1] + nz], [c[0] + nx, c[1] + nz], [c[0] - nx, c[1] - nz], [a[0] - nx, a[1] - nz], y, color);
      }
      return;
    }
    // 각 정점별 좌측 노멀 재계산
    const nrm = [];
    for (let i = 0; i < pts.length; i++) {
      let dx = 0, dz = 0; const p = pts[i];
      if (i > 0) { const q = pts[i - 1]; dx += p[0] - q[0]; dz += p[1] - q[1]; }
      if (i < pts.length - 1) { const q = pts[i + 1]; dx += q[0] - p[0]; dz += q[1] - p[1]; }
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      nrm.push([dz, -dx]);
    }
    const shifted = pts.map((p, i) => [p[0] + nrm[i][0] * offset, p[1] + nrm[i][1] * offset]);
    // 세그먼트별 대시
    let cursor = 0; // 현재 주기 내 위치
    for (let i = 0; i < shifted.length - 1; i++) {
      const a = shifted[i], c = shifted[i + 1];
      const segLen = Math.hypot(c[0] - a[0], c[1] - a[1]); if (segLen < 0.01) continue;
      let t = 0;
      while (t < segLen) {
        const period = dashLen + gapLen;
        const posInPeriod = cursor % period;
        let step = posInPeriod < dashLen ? (dashLen - posInPeriod) : (period - posInPeriod);
        step = Math.min(step, segLen - t);
        if (posInPeriod < dashLen) {
          // 대시 구간 [t, t+step]
          const x0 = a[0] + (c[0] - a[0]) * (t / segLen), z0 = a[1] + (c[1] - a[1]) * (t / segLen);
          const x1 = a[0] + (c[0] - a[0]) * ((t + step) / segLen), z1 = a[1] + (c[1] - a[1]) * ((t + step) / segLen);
          const ddx = x1 - x0, ddz = z1 - z0, dl = Math.hypot(ddx, ddz) || 1;
          const nx = ddz / dl * width / 2, nz = -ddx / dl * width / 2;
          addQuadFlat(b, [x0 + nx, z0 + nz], [x1 + nx, z1 + nz], [x1 - nx, z1 - nz], [x0 - nx, z0 - nz], y, color);
        }
        t += step; cursor += step;
      }
    }
  }
  function addQuadFlat(b, a, c, d, e, y, color) {
    // a,c,d,e: [x,z] (순서: L0, L1, R1, R0)
    const p1 = [a[0], y, a[1]], p2 = [c[0], y, c[1]], p3 = [d[0], y, d[1]], p4 = [e[0], y, e[1]];
    const ax = p2[0] - p1[0], az = p2[2] - p1[2], bx = p3[0] - p1[0], bz = p3[2] - p1[2];
    const ny = az * bx - ax * bz;
    const i1 = b.vert(p1[0], p1[1], p1[2], 0, 1, 0, 0, 0, color);
    const i2 = b.vert(p2[0], p2[1], p2[2], 0, 1, 0, 0, 0, color);
    const i3 = b.vert(p3[0], p3[1], p3[2], 0, 1, 0, 0, 0, color);
    const i4 = b.vert(p4[0], p4[1], p4[2], 0, 1, 0, 0, 0, color);
    if (ny < 0) { b.tri(i1, i3, i2); b.tri(i1, i4, i3); } else { b.tri(i1, i2, i3); b.tri(i1, i3, i4); }
  }

  // 폴리곤(평면)을 Builder에 추가: world UV (uvScale 당 1타일)
  function addPolygonFlat(b, pts, y, uvScale, color) {
    const contour = pts.map(p => new THREE.Vector2(p[0], p[1]));
    let faces;
    try { faces = THREE.ShapeUtils.triangulateShape(contour, []); } catch (e) { return; }
    for (const f of faces) {
      const p1 = [pts[f[0]][0], y, pts[f[0]][1]], p2 = [pts[f[1]][0], y, pts[f[1]][1]], p3 = [pts[f[2]][0], y, pts[f[2]][1]];
      b.triUp(p1, p2, p3,
        [p1[0] / uvScale, p1[2] / uvScale], [p2[0] / uvScale, p2[2] / uvScale], [p3[0] / uvScale, p3[2] / uvScale], color);
    }
  }

  // 건물 1동: 외벽 + 지붕
  function addBuilding(wallB, roofB, pts, h, wallColor, roofColor, uvBay) {
    const n = pts.length; if (n < 3) return;
    const cen = polyCentroid(pts);
    // 외곽 방향 보정(반시계/시계 무관하게 바깥 노멀)
    let perim = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i], c = pts[(i + 1) % n];
      const dx = c[0] - a[0], dz = c[1] - a[1]; const len = Math.hypot(dx, dz); if (len < 0.05) continue;
      let nx = dz / len, nz = -dx / len;
      const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
      // 바깥 방향 판정: 노멀 방향으로 살짝 나간 점이 폴리곤 안이면 반전
      if (pointInPoly(mx + nx * 0.05 + (mx - cen[0]) * 0.001, mz + nz * 0.05, pts)) { nx = -nx; nz = -nz; }
      const bay = uvBay || 3.2, floorH = 3.3;
      const u0 = perim / bay, u1 = (perim + len) / bay, v0 = 0, v1 = Math.max(1, h / floorH);
      const p0 = [a[0], 0, a[1]], p1 = [c[0], 0, c[1]], p2 = [c[0], h, c[1]], p3 = [a[0], h, a[1]];
      // winding 검사
      const e1 = [p1[0] - p0[0], 0, p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1], p2[2] - p0[2]];
      const cx = e1[1] * e2[2] - e1[2] * e2[1], cz = e1[0] * e2[1] - e1[1] * e2[0];
      const flip = (cx * nx + cz * nz) < 0;
      const i0 = wallB.vert(p0[0], p0[1], p0[2], nx, 0, nz, u0, v0, wallColor);
      const i1 = wallB.vert(p1[0], p1[1], p1[2], nx, 0, nz, u1, v0, wallColor);
      const i2 = wallB.vert(p2[0], p2[1], p2[2], nx, 0, nz, u1, v1, wallColor);
      const i3 = wallB.vert(p3[0], p3[1], p3[2], nx, 0, nz, u0, v1, wallColor);
      if (!flip) { wallB.tri(i0, i1, i2); wallB.tri(i0, i2, i3); }
      else { wallB.tri(i0, i2, i1); wallB.tri(i0, i3, i2); }
      perim += len;
    }
    // 지붕
    const contour = pts.map(p => new THREE.Vector2(p[0], p[1]));
    let faces = [];
    try { faces = THREE.ShapeUtils.triangulateShape(contour, []); } catch (e) { faces = []; }
    const ry = h + 0.02;
    for (const f of faces) {
      const p1 = [pts[f[0]][0], ry, pts[f[0]][1]], p2 = [pts[f[1]][0], ry, pts[f[1]][1]], p3 = [pts[f[2]][0], ry, pts[f[2]][1]];
      roofB.triUp(p1, p2, p3, [p1[0] / 7, p1[2] / 7], [p2[0] / 7, p2[2] / 7], [p3[0] / 7, p3[2] / 7], roofColor);
    }
  }

  // ------------------------------------------------------------ 환경맵(경량 RoomEnvironment)
  function makeEnvironment(renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader && pmrem.compileEquirectangularShader();
    const env = new THREE.Scene();
    const room = new THREE.Mesh(new THREE.BoxGeometry(24, 16, 24),
      new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: new THREE.Color(0.16, 0.18, 0.22) }));
    env.add(room);
    function panel(color, w, h, pos, rot) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      m.position.set(pos[0], pos[1], pos[2]); if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
      env.add(m); return m;
    }
    const c = (r, g, b) => new THREE.Color(r, g, b);
    panel(c(9.0, 7.6, 5.6), 9, 9, [0, 7.9, 0], [Math.PI / 2, 0, 0]);       // 천장 따뜻한 메인 라이트
    panel(c(2.6, 4.0, 7.5), 11, 6, [-11.9, 2.5, 0], [0, Math.PI / 2, 0]); // 창(차가운 하늘)
    panel(c(3.4, 5.4, 8.4), 9, 6, [11.9, 2.5, 0], [0, -Math.PI / 2, 0]);
    panel(c(8.5, 5.2, 2.6), 8, 4, [0, 3.0, -11.9], [0, 0, 0]);            // 노을/태양 패치
    panel(c(1.0, 0.9, 0.8), 14, 4, [0, -4, 0], [-Math.PI / 2, 0, 0]);      // 바닥 반사
    panel(c(6.0, 6.2, 6.5), 3, 3, [5, 6, 3], [Math.PI / 2, 0, 0]);         // 작은 스트립
    const rt = pmrem.fromScene(env, 0.035);
    pmrem.dispose();
    env.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    return rt.texture;
  }

  // ------------------------------------------------------------ 테마
  const THEMES = {
    day: {
      label: '낮', skyTop: '#2f6fc4', skyMid: '#7fb5e6', skyHorizon: '#d8eaf6',
      sunColor: '#fff2d8', sunIntensity: 3.0, sunDir: [0.42, 0.80, 0.42],
      hemiSky: '#c4e2ff', hemiGround: '#8b7b61', hemiIntensity: 1.0,
      fog: '#c6dcec', fogDensity: 0.0010, exposure: 0.92,
      env: 0.75, lamp: 0.12, glow: 0.0, cloud: '#ffffff', cloudOpacity: 0.9, night: 0, headlight: 0.0,
      bldEmissive: 0.0, water: '#3f86b0', lampGlow: '#ffd9a8', fillColor: '#dbe9ff', fillIntensity: 0.35,
    },
    sunset: {
      label: '노을', skyTop: '#231a55', skyMid: '#8f3d7c', skyHorizon: '#ffb45c',
      sunColor: '#ffae63', sunIntensity: 3.0, sunDir: [-0.58, 0.25, 0.58],
      hemiSky: '#ffb88c', hemiGround: '#5a4a70', hemiIntensity: 0.78,
      fog: '#dc8f78', fogDensity: 0.00115, exposure: 1.0,
      env: 0.95, lamp: 0.62, glow: 0.3, cloud: '#ffb49c', cloudOpacity: 0.82, night: 0.18, headlight: 0.45,
      bldEmissive: 0.42, water: '#7a5f86', lampGlow: '#ffb46a', fillColor: '#ffd2b0', fillIntensity: 0.55,
    },
    night: {
      label: '밤', skyTop: '#050a18', skyMid: '#12204a', skyHorizon: '#2b4074',
      sunColor: '#a8bcff', sunIntensity: 0.85, sunDir: [0.35, 0.72, -0.5],
      hemiSky: '#3a4f86', hemiGround: '#141a2e', hemiIntensity: 0.7,
      fog: '#101a33', fogDensity: 0.0018, exposure: 1.15,
      env: 0.4, lamp: 1.0, glow: 1.0, cloud: '#1c2848', cloudOpacity: 0.28, night: 1, headlight: 1.0,
      bldEmissive: 1.0, water: '#13263f', lampGlow: '#ffd28a', fillColor: '#5a6fb0', fillIntensity: 0.25,
    },
  };

  // ============================================================ World build
  function build(scene, renderer, DATA) {
    const W = {};
    const uniforms = { uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4) }, uTime: { value: 0 }, uNight: { value: 0 } };
    W.uniforms = uniforms;

    // ---------- 환경맵 ----------
    // 경량 RoomEnvironment → 차량 도장·유리·물 등 광택 재질에만 적용(건물/도로는 태양+하늘광으로 충분)
    const envTex = makeEnvironment(renderer);
    W.envTex = envTex;

    // ---------- 재질 ----------
    const surf = {
      asphalt: Tex.SURFACES.asphalt(), grass: Tex.SURFACES.grass(), sand: Tex.SURFACES.sand(),
      concrete: Tex.SURFACES.concrete(), roof: Tex.SURFACES.roof(), water: Tex.SURFACES.water(),
    };
    W.surf = surf;
    const facadeTex = {
      apartment: Tex.bakeFacade('apartment'), commercial: Tex.bakeFacade('commercial'),
      house: Tex.bakeFacade('house'), industrial: Tex.bakeFacade('industrial'), school: Tex.bakeFacade('school'),
    };
    W.facadeTex = facadeTex;

    function stdMat(o) { return new THREE.MeshStandardMaterial(Object.assign({ roughness: 1, metalness: 0 }, o)); }

    const mats = {
      ground: stdMat({ map: surf.grass.map, normalMap: surf.grass.normalMap, roughnessMap: surf.grass.roughnessMap, color: C('#9fbd86') }),
      asphalt: stdMat({ map: surf.asphalt.map, normalMap: surf.asphalt.normalMap, roughnessMap: surf.asphalt.roughnessMap, vertexColors: true }),
      concrete: stdMat({ map: surf.concrete.map, normalMap: surf.concrete.normalMap, roughnessMap: surf.concrete.roughnessMap, vertexColors: true }),
      lines: stdMat({ vertexColors: true, roughness: 0.72, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      areaGrass: stdMat({ map: surf.grass.map, normalMap: surf.grass.normalMap, roughnessMap: surf.grass.roughnessMap, vertexColors: true }),
      areaSand: stdMat({ map: surf.sand.map, normalMap: surf.sand.normalMap, roughnessMap: surf.sand.roughnessMap, vertexColors: true }),
      areaUrban: stdMat({ map: surf.concrete.map, normalMap: surf.concrete.normalMap, roughnessMap: surf.concrete.roughnessMap, vertexColors: true }),
      water: stdMat({ map: surf.water.map, normalMap: surf.water.normalMap, roughnessMap: surf.water.roughnessMap, vertexColors: true, metalness: 0.25, envMap: envTex, envMapIntensity: 1.4 }),
      roof: stdMat({ map: surf.roof.map, normalMap: surf.roof.normalMap, roughnessMap: surf.roof.roughnessMap, vertexColors: true }),
    };
    W.mats = mats;
    const bldMats = {};
    ['apartment', 'commercial', 'house', 'industrial', 'school'].forEach(k => {
      const ft = facadeTex[k];
      bldMats[k] = stdMat({
        map: ft.map, normalMap: ft.normalMap, roughnessMap: ft.roughnessMap, emissiveMap: ft.emissiveMap,
        vertexColors: true, emissive: C('#ffb45e'), emissiveIntensity: 0,
      });
      bldMats[k].envMapIntensity = 0.9;
    });
    W.bldMats = bldMats;

    // ---------- 그룹 ----------
    const gStatic = new THREE.Group(); gStatic.name = 'static'; scene.add(gStatic);

    // ---------- 1) 지면 ----------
    {
      const g = new THREE.PlaneGeometry(2400, 2400, 1, 1);
      g.rotateX(-Math.PI / 2);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 140, uv.getY(i) * 140);
      const m = new THREE.Mesh(g, mats.ground);
      m.position.y = -0.02; m.receiveShadow = true; gStatic.add(m);
    }

    // ---------- 2) 구역(면) ----------
    {
      const B = { grass: new Builder(), sand: new Builder(), urban: new Builder(), water: new Builder() };
      const colFor = {
        park: C('#f4f2e4'), grass: C('#e8eedc'), wood: C('#a8c79a'), farmland: C('#e8e6a8'),
        residential: C('#f4f1ea'), industrial: C('#e3e0da'), parking: C('#9b9da0'),
        school: C('#f0e2b4'), pitch: C('#fff4dc'), playground: C('#f6dfb0'), water: C('#ffffff'),
      };
      const yFor = { residential: 0.012, industrial: 0.011, farmland: 0.013, parking: 0.014, grass: 0.02, wood: 0.022, park: 0.024, school: 0.03, playground: 0.036, pitch: 0.038, water: 0.041 };
      for (const a of DATA.areas) {
        if (a.id === 1064223326) continue; // 학교 폴리곤은 아래에서 따로(운동장 포함)
        const c = colFor[a.kind]; if (!c) continue;
        const b = (a.kind === 'pitch' || a.kind === 'playground') ? B.sand : a.kind === 'water' ? B.water :
          (a.kind === 'park' || a.kind === 'grass' || a.kind === 'wood' || a.kind === 'farmland') ? B.grass :
            (a.kind === 'school' ? B.sand : B.urban);
        addPolygonFlat(b, a.pts, yFor[a.kind] || 0.02, a.kind === 'park' || a.kind === 'grass' || a.kind === 'wood' ? 9 : 8, c);
      }
      // 하천(스트림) — 물 리본
      W.streamBuilder = new Builder();
      for (const wl of DATA.water_lines) {
        addRibbonPlanar(W.streamBuilder, wl.pts, wl.kind === 'stream' ? 4.2 : 8, 0.045, 10, C('#4a8ab0'), null, false);
      }
      const mk = (b, mat, recv) => { const m = new THREE.Mesh(b.toGeometry(), mat); m.receiveShadow = recv !== false; gStatic.add(m); return m; };
      mk(B.grass, mats.areaGrass); mk(B.sand, mats.areaSand); mk(B.urban, mats.areaUrban);
      mk(B.water, mats.water); mk(W.streamBuilder, mats.water);
      // 학교 부지(잔디+흙): 학교 폴리곤을 school 색으로
      const sb = new Builder();
      const colSchool = C('#e8d9b0');
      addPolygonFlat(sb, DATA.school.polygon, 0.028, 10, colSchool);
      mk(sb, mats.areaGrass);
    }

    // ---------- 3) 도로 ----------
    const roadB = new Builder(), pathB = new Builder(), lineB = new Builder(), sideB = new Builder();
    const driveRoads = [];
    {
      const yOf = { trunk: 0.075, trunk_link: 0.07, primary: 0.07, secondary: 0.068, tertiary: 0.066, tertiary_link: 0.062, residential: 0.06, unclassified: 0.058, living_street: 0.056, road: 0.058, service: 0.054 };
      const colRoad = { trunk: C('#c9ccd2'), trunk_link: C('#c9ccd2'), primary: C('#d0d2d6'), secondary: C('#d4d5d8'), tertiary: C('#dcdde0'), tertiary_link: C('#dcdde0'), residential: C('#e4e4e6'), unclassified: C('#e4e4e6'), living_street: C('#e4e4e6'), road: C('#e4e4e6'), service: C('#e9e9eb') };
      const colPath = C('#e8e6e2');
      let i = 0;
      for (const r of DATA.roads) {
        i++;
        if (r.drive) {
          driveRoads.push(r);
          const y = (yOf[r.hw] || 0.06) + (r.bridge ? 0.45 : 0);
          // 브리지: 도로를 살짝 띄움
          addRibbonPlanar(roadB, r.pts, r.w / 2, y, 7, colRoad[r.hw] || C('#e2e2e4'), null, true);
          // 엔드 캡(교차로 틈새 방지)
          for (const endPt of [r.pts[0], r.pts[r.pts.length - 1]]) {
            if (r.pts.length < 2) continue;
            const nb = r.pts[1] === endPt ? r.pts[0] : r.pts[r.pts.length - 2];
            const dx = endPt[0] - nb[0], dz = endPt[1] - nb[1], l = Math.hypot(dx, dz) || 1;
            const nx = dz / l * r.w / 2, nz = -dx / l * r.w / 2;
            addQuadFlat(roadB, [endPt[0] + nx, endPt[1] + nz], [endPt[0] - nx, endPt[1] - nz], [endPt[0] - nx + dx / l * 0.4, endPt[1] - nz + dz / l * 0.4], [endPt[0] + nx + dx / l * 0.4, endPt[1] + nz + dz / l * 0.4], y, colRoad[r.hw] || C('#e2e2e4'));
          }
          // 차선
          const isMajor = ['trunk', 'primary', 'secondary', 'tertiary'].includes(r.hw);
          if (isMajor && !r.bridge) {
            if (r.hw === 'trunk') {
              addDashedLine(lineB, r.pts, 0.0, 999, 0, 0.22, y + 0.012, C('#f2c14e'));  // 중앙 황색 실선(양방향)
              addDashedLine(lineB, r.pts, 2.1, 3.0, 5.0, 0.14, y + 0.012, C('#f5f5f5'));
              addDashedLine(lineB, r.pts, -2.1, 3.0, 5.0, 0.14, y + 0.012, C('#f5f5f5'));
            } else if (r.hw === 'tertiary' || r.hw === 'secondary' || r.hw === 'primary') {
              addDashedLine(lineB, r.pts, 0.0, 3.0, 4.5, 0.16, y + 0.012, C('#f2c14e'));
            } else {
              addDashedLine(lineB, r.pts, 0.0, 2.2, 4.0, 0.11, y + 0.012, C('#d9d9de'));
            }
          }
          // 인도(연석): 3급 이상 + 왕복 간선
          if (['trunk', 'primary', 'secondary', 'tertiary'].includes(r.hw)) {
            const swW = 2.3, off = r.w / 2 + 0.15;
            for (const sgn of [1, -1]) {
              addRibbonPlanar(sideB, offsetPolyline(r.pts, sgn * (off + swW / 2)), swW / 2, y + 0.075, 3, C('#d6d3cd'), null, true);
              addRibbonWall(sideB, offsetPolyline(r.pts, sgn * off), 0.0, y - 0.01, y + 0.075, C('#b8b5ae'));
            }
          }
        } else {
          // 보도·자전거도로·계단
          if (i % 1 === 0) addRibbonPlanar(pathB, r.pts, r.w / 2, 0.05, 4, colPath, null, true);
        }
      }
      const rm = new THREE.Mesh(roadB.toGeometry(), mats.asphalt); rm.receiveShadow = true; gStatic.add(rm); W.roadMesh = rm;
      const pm = new THREE.Mesh(pathB.toGeometry(), mats.concrete); pm.receiveShadow = true; gStatic.add(pm);
      const sm = new THREE.Mesh(sideB.toGeometry(), mats.concrete); sm.receiveShadow = true; gStatic.add(sm);
    }
    // 횡단보도
    {
      for (const cr of DATA.crossings) {
        let best = null;
        for (let k = 0; k < driveRoads.length; k++) {
          const r = driveRoads[k];
          if (r.w < 5) continue;
          for (let i = 0; i < r.pts.length - 1; i++) {
            const a = r.pts[i], b = r.pts[i + 1];
            const dx = b[0] - a[0], dz = b[1] - a[1]; const l2 = dx * dx + dz * dz; if (l2 < 1) continue;
            let t = ((cr[0] - a[0]) * dx + (cr[1] - a[1]) * dz) / l2; t = clamp(t, 0, 1);
            const px = a[0] + dx * t, pz = a[1] + dz * t;
            const d = Math.hypot(cr[0] - px, cr[1] - pz);
            if (d < 14 && (!best || d < best.d)) best = { d, dx, dz, w: r.w, px, pz };
          }
        }
        if (!best) continue;
        const dl = Math.hypot(best.dx, best.dz) || 1; const tx = best.dx / dl, tz = best.dz / dl; // 도로 방향
        const nx = tz, nz = -tx; // 도로 폭 방향
        const widthAcross = Math.min(best.w - 1.0, 12); const bars = Math.max(3, Math.round(widthAcross / 1.15));
        const barLen = 2.6, barW = 0.55;
        for (let bI = 0; bI < bars; bI++) {
          const off = (bI / (bars - 1) - 0.5) * (widthAcross - barW);
          const cx = cr[0] + nx * off, cz = cr[1] + nz * off;
          // 바: 도로 방향(barLen) × 폭 방향(barW)
          const hx1 = cx - tx * barLen / 2 + nx * barW / 2, hz1 = cz - tz * barLen / 2 + nz * barW / 2;
          const hx2 = cx + tx * barLen / 2 + nx * barW / 2, hz2 = cz + tz * barLen / 2 + nz * barW / 2;
          const hx3 = cx + tx * barLen / 2 - nx * barW / 2, hz3 = cz + tz * barLen / 2 - nz * barW / 2;
          const hx4 = cx - tx * barLen / 2 - nx * barW / 2, hz4 = cz - tz * barLen / 2 - nz * barW / 2;
          addQuadFlat(lineB, [hx1, hz1], [hx2, hz2], [hx3, hz3], [hx4, hz4], 0.086, C('#f3f3f0'));
        }
      }
    }
    {
      const lm = new THREE.Mesh(lineB.toGeometry(), mats.lines); lm.receiveShadow = false; lm.renderOrder = 1; gStatic.add(lm);
      W.lineMesh = lm;
    }
    W.driveRoads = driveRoads;
    // 도로 세그먼트 공간 그리드(나무·가로등 배치 판정용)
    {
      const RG = new Map(); const RC = 40;
      for (const r of driveRoads) {
        for (let i = 0; i < r.pts.length - 1; i++) {
          const a = r.pts[i], c = r.pts[i + 1];
          const seg = { ax: a[0], az: a[1], bx: c[0], bz: c[1], w: r.w, id: r.id };
          const x0 = Math.floor((Math.min(a[0], c[0]) - r.w) / RC), x1 = Math.floor((Math.max(a[0], c[0]) + r.w) / RC);
          const z0 = Math.floor((Math.min(a[1], c[1]) - r.w) / RC), z1 = Math.floor((Math.max(a[1], c[1]) + r.w) / RC);
          for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
            const k = ix + ',' + iz; if (!RG.has(k)) RG.set(k, []); RG.get(k).push(seg);
          }
        }
      }
      W.roadGrid = RG; W.roadCell = RC;
    }

    // ---------- 4) 건물 ----------
    const bldB = { apartment: new Builder(), commercial: new Builder(), house: new Builder(), industrial: new Builder(), school: new Builder() };
    const roofB = new Builder();
    W.collisionPolys = [];   // 충돌용: {pts, minX, maxX, minZ, maxZ, cx, cz}
    {
      for (const b of DATA.buildings) {
        const pts = b.pts; if (!pts || pts.length < 3) continue;
        const h = b.h || 8;
        let variant;
        if (b.school) variant = 'school';
        else if (b.kind === 'apartments') variant = 'apartment';
        else if (b.kind === 'commercial' || b.kind === 'public') variant = 'commercial';
        else if (b.kind === 'house') variant = 'house';
        else if (b.kind === 'industrial' || b.kind === 'greenhouse') variant = 'industrial';
        else if (b.kind === 'kindergarten') variant = 'school';
        else variant = h >= 20 ? 'apartment' : h >= 12 ? 'commercial' : 'house';
        const r = hashF(b.id);
        let wall, roof;
        if (variant === 'apartment') { wall = C('#ffffff').lerp(C('#dfe4ea'), r); roof = C('#8e9299').lerp(C('#b0b4ba'), r); }
        else if (variant === 'commercial') { wall = C('#fff5e8').lerp(C('#d8dee8'), r); roof = C('#9a9a9e'); }
        else if (variant === 'house') { wall = C('#f7e9d8').lerp(C('#e3c6ae'), r); roof = C('#9c6f5a').lerp(C('#7a7f8a'), r); }
        else if (variant === 'industrial') { wall = C('#eef1f4').lerp(C('#c3cfda'), r); roof = C('#8f98a3'); }
        else { wall = b.school ? C('#fff8ec') : C('#fdf3e2'); roof = C('#e07a3f'); }
        if (b.school) wall = C('#ffe9c9');
        addBuilding(bldB[variant], roofB, pts, h, wall, roof, variant === 'school' ? 3.2 : 3.2);
        // 충돌 폴리곤(학교 울타리 포함)
        let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9, sx = 0, sz = 0;
        for (const p of pts) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minZ = Math.min(minZ, p[1]); maxZ = Math.max(maxZ, p[1]); sx += p[0]; sz += p[1]; }
        W.collisionPolys.push({ pts, minX, maxX, minZ, maxZ, cx: sx / pts.length, cz: sz / pts.length, h, school: !!b.school });
      }
    }
    for (const k of Object.keys(bldB)) {
      if (!bldB[k].pos.length) continue;
      const g = bldB[k].toGeometry();
      const m = new THREE.Mesh(g, bldMats[k]); m.castShadow = true; m.receiveShadow = true; gStatic.add(m);
      if (k === 'school') W.schoolMesh = m;
    }
    {
      const m = new THREE.Mesh(roofB.toGeometry(), mats.roof); m.castShadow = true; m.receiveShadow = true; gStatic.add(m);
    }

    // 충돌 공간 해시(40m 셀) — 나무·가로등 배치 전에 준비
    {
      const CELL = 40; const grid = new Map();
      W.collisionPolys.forEach((p, i) => {
        p.idx = i;
        const x0 = Math.floor((p.minX - 2) / CELL), x1 = Math.floor((p.maxX + 2) / CELL);
        const z0 = Math.floor((p.minZ - 2) / CELL), z1 = Math.floor((p.maxZ + 2) / CELL);
        for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
          const k = ix + ',' + iz; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p);
        }
      });
      W.grid = grid; W.CELL = CELL;
      _W = W;
    }

    // ---------- 5) 중산초등학교 포인트 연출 ----------
    const schoolGroup = new THREE.Group(); schoolGroup.name = 'school'; scene.add(schoolGroup);
    {
      const signC = Tex.signTexture('중산초등학교', { w: 768, h: 192, bg: '#1d3557', fg: '#ffffff', border: '#ffb347', size: 104 });
      const signTex = Tex.tex(signC, { srgb: true });
      const postM = new THREE.MeshStandardMaterial({ color: C('#374151'), roughness: 0.6, metalness: 0.4 });
      const postG = new THREE.BoxGeometry(0.25, 3.2, 0.25);
      function roofSign(x, y, z, rotY, w) {
        const h = w * 0.25, d = 0.24;
        const navy = new THREE.MeshStandardMaterial({ color: C('#142445'), roughness: 0.55, metalness: 0.2 });
        const front = new THREE.MeshStandardMaterial({
          map: signTex, roughness: 0.6, metalness: 0, emissive: C('#ffffff'), emissiveIntensity: 0,
          emissiveMap: signTex,
        });
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [navy, navy, navy, navy, front, navy]);
        m.position.set(x, y, z); m.rotation.y = rotY; m.castShadow = true; schoolGroup.add(m);
        const ux = Math.cos(rotY), uz = -Math.sin(rotY); // 간판 폭 방향(로컬 X)
        for (const f of [-0.36, 0, 0.36]) {
          const p = new THREE.Mesh(postG, postM);
          p.position.set(x + ux * w * f, y - 1.55, z + uz * w * f); p.castShadow = true; schoolGroup.add(p);
        }
        return front;
      }
      // (1) 동쪽(매곡2로·출발 도로 쪽) 옥상 간판
      W.roofSignMat = roofSign(52.5, 16.4, 11.0, Math.PI / 2, 15);
      // (2) 북서쪽(인트로 카메라·동네 안쪽) 옥상 간판 — 노멀(-0.45,-0.89)
      W.roofSignMat2 = roofSign(15, 15.9, -29, Math.atan2(-0.45, -0.89), 14);

      // 교문 아치 — 학교 경계 남동 대각선(도로 814147671 쪽)
      const gate = DATA.school.gate;
      const edx = -0.565, edz = 0.825;      // 경계선 방향
      const gnx = 0.825, gnz = 0.565;       // 바깥(도로) 노멀
      const gateRot = Math.atan2(gnx, gnz);
      const gateSignC = Tex.signTexture('중산초등학교', { w: 768, h: 160, bg: '#ff9f1c', fg: '#ffffff', border: '#fff3dc', size: 92 });
      const gateTex = Tex.tex(gateSignC, { srgb: true });
      const gateSide = new THREE.MeshStandardMaterial({ color: C('#d97706'), roughness: 0.55, metalness: 0.1 });
      const gateFace = new THREE.MeshStandardMaterial({
        map: gateTex, roughness: 0.55, metalness: 0.1,
        emissive: C('#ff9f1c'), emissiveIntensity: 0.25, emissiveMap: gateTex,
      });
      const gateM = new THREE.Mesh(new THREE.BoxGeometry(12.5, 2.6, 0.22), [gateSide, gateSide, gateSide, gateSide, gateFace, gateFace]);
      gateM.position.set(gate[0], 6.9, gate[1]); gateM.rotation.y = gateRot; gateM.castShadow = true; schoolGroup.add(gateM); W.gateSignMat = gateFace;
      const pillarG = new THREE.BoxGeometry(0.7, 7.6, 0.7);
      const pillarMat = new THREE.MeshStandardMaterial({ color: C('#e9e5dd'), roughness: 0.7 });
      for (const s of [-1, 1]) {
        const p = new THREE.Mesh(pillarG, pillarMat);
        p.position.set(gate[0] + edx * 6.4 * s, 3.8, gate[1] + edz * 6.4 * s); p.castShadow = true; schoolGroup.add(p);
      }
      // 울타리(경계 남동 대각선, 교문 좌우)
      const fenceMat = new THREE.MeshStandardMaterial({ color: C('#3f6f8f'), roughness: 0.6, metalness: 0.3 });
      const gateL = [gate[0] + edx * 6.8, gate[1] + edz * 6.8], gateR = [gate[0] - edx * 6.8, gate[1] - edz * 6.8];
      for (const [x1, z1, x2, z2] of [[61.5, 20.9, gateL[0], gateL[1]], [gateR[0], gateR[1], 19.2, 82.4]]) {
        const len = Math.hypot(x2 - x1, z2 - z1); if (len < 2) continue;
        const f = new THREE.Mesh(new THREE.BoxGeometry(len, 1.5, 0.16), fenceMat);
        f.position.set((x1 + x2) / 2, 0.78, (z1 + z2) / 2);
        f.rotation.y = Math.atan2(-(z2 - z1), x2 - x1);
        f.castShadow = true; schoolGroup.add(f);
      }
    }
    // 운동장 전용 라인 빌더(이미 lineMesh 구운 뒤라 새로)
    {
      const fieldB = new Builder();
      const fpts = DATA.school.field;
      if (fpts && fpts.length >= 4) {
        // 외곽 라인
        const ring = fpts.concat([fpts[0]]);
        addRibbonPlanar(fieldB, ring, 0.16, 0.085, 4, C('#fbfbf8'), null, false);
        // 센터서클 (중심 = 폴리곤 평균)
        const cen = polyCentroid(fpts);
        let R = 6.5; const N = 40;
        for (let i = 0; i < N; i++) {
          const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2;
          addQuadFlat(fieldB,
            [cen[0] + Math.cos(a0) * (R - 0.16), cen[1] + Math.sin(a0) * (R - 0.16)],
            [cen[0] + Math.cos(a1) * (R - 0.16), cen[1] + Math.sin(a1) * (R - 0.16)],
            [cen[0] + Math.cos(a1) * (R + 0.16), cen[1] + Math.sin(a1) * (R + 0.16)],
            [cen[0] + Math.cos(a0) * (R + 0.16), cen[1] + Math.sin(a0) * (R + 0.16)], 0.085, C('#fbfbf8'));
        }
        // 하프라인: 긴 변(p1→p2, p3→p0)에 수직
        const p0 = fpts[0], p1 = fpts[1], p2 = fpts[2], p3 = fpts[3];
        const mA = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2], mB = [(p3[0] + p0[0]) / 2, (p3[1] + p0[1]) / 2];
        addDashedLine(fieldB, [mA, mB], 0, 1, 0, 0.3, 0.085, C('#fbfbf8'));
        // 골대: 짧은 변(p0-p1, p2-p3) 중점
        const goalMat = new THREE.MeshStandardMaterial({ color: C('#f8f8f6'), roughness: 0.5, metalness: 0.2 });
        const netMat = new THREE.MeshStandardMaterial({ color: C('#ffffff'), roughness: 0.9, transparent: true, opacity: 0.28, side: THREE.DoubleSide });
        function goal(a, c) {
          const gx = (a[0] + c[0]) / 2, gz = (a[1] + c[1]) / 2;
          let tx = c[0] - a[0], tz = c[1] - a[1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
          // 바깥쪽(필드 반대쪽) 방향: 센터 → 골 반대
          const cen2 = polyCentroid(fpts);
          let ox = gx - cen2[0], oz = gz - cen2[1]; const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
          const grp = new THREE.Group();
          const postG2 = new THREE.BoxGeometry(0.14, 2.44, 0.14);
          for (const s of [-1, 1]) {
            const p = new THREE.Mesh(postG2, goalMat); p.position.set(gx + tx * 2.2 * s, 1.22, gz + tz * 2.2 * s); p.castShadow = true; grp.add(p);
          }
          const bar = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(tx) > Math.abs(tz) ? 4.4 : 0.14, 0.14, Math.abs(tx) > Math.abs(tz) ? 0.14 : 4.4), goalMat);
          bar.position.set(gx, 2.5, gz); grp.add(bar);
          // 네트(뒤쪽 패널)
          const net = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.44), netMat);
          net.position.set(gx + ox * 1.1, 1.22, gz + oz * 1.1);
          net.rotation.y = Math.atan2(ox, oz) + Math.PI / 2;
          grp.add(net);
          schoolGroup.add(grp);
        }
        goal(p0, p1); goal(p2, p3);
      }
      const fm = new THREE.Mesh(fieldB.toGeometry(), mats.lines); fm.renderOrder = 1; schoolGroup.add(fm);
    }

    // ---------- 6) 깃발 (SSS: 백라이트·물결 셰이더) ----------
    {
      const flagC = Tex.flagTexture();
      const flagTex = Tex.tex(flagC, { srgb: true, aniso: 4 });
      flagTex.wrapS = flagTex.wrapT = THREE.ClampToEdgeWrapping;
      const flagMat = new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.75, metalness: 0 });
      flagMat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = uniforms.uTime; shader.uniforms.uSunDir = uniforms.uSunDir;
        shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>',
          `#include <begin_vertex>
           float wv = uv.x; // 깃대(0)→끝(1)
           transformed.z += sin(wv * 7.0 - uTime * 6.0) * 0.28 * wv;
           transformed.y += sin(wv * 5.0 - uTime * 5.0) * 0.1 * wv;`);
        shader.fragmentShader = 'uniform vec3 uSunDir;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           // Subsurface Scattering 근사: 뒤에서 비치는 햇빛이 천을 통과해 발광
           float back = clamp(dot(normalize(-normal), normalize(uSunDir)), 0.0, 1.0);
           totalEmissiveRadiance += diffuseColor.rgb * (0.06 + back * 0.38);`);
      };
      const flagGeo = new THREE.PlaneGeometry(3.4, 2.1, 18, 6);
      flagGeo.translate(1.7, 0, 0); // 깃대 기준 왼쪽 고정
      const flag = new THREE.Mesh(flagGeo, flagMat);
      flag.position.set(39.6, 8.3, 49.4); flag.rotation.y = 0.97 + 0.35;
      schoolGroup.add(flag);
      // 깃대
      const poleMat = new THREE.MeshStandardMaterial({ color: C('#dfe3e8'), roughness: 0.35, metalness: 0.8 });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 9.6, 8), poleMat);
      pole.position.set(39.6, 4.8, 49.4); pole.castShadow = true; schoolGroup.add(pole);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), new THREE.MeshStandardMaterial({ color: C('#ffd166'), roughness: 0.25, metalness: 0.9 }));
      knob.position.set(39.6, 9.7, 49.4); schoolGroup.add(knob);
      W.flag = flag;
    }

    // ---------- 7) 나무 (InstancedMesh + SSS 림 셰이더) ----------
    function makeCrownGeometry() {
      const parts = [
        { r: 1.0, s: [1.75, 1.5, 1.75], p: [0, 3.5, 0] },
        { r: 0.8, s: [1.3, 1.1, 1.3], p: [0.95, 2.9, 0.35] },
        { r: 0.85, s: [1.35, 1.15, 1.35], p: [-0.8, 3.1, -0.45] },
        { r: 0.7, s: [1.1, 0.95, 1.1], p: [0.1, 2.7, -0.85] },
      ];
      const poses = [], nors = [];
      const m4 = new THREE.Matrix4();
      for (const pt of parts) {
        const g = new THREE.IcosahedronGeometry(pt.r, 1);
        m4.compose(new THREE.Vector3(pt.p[0], pt.p[1], pt.p[2]), new THREE.Quaternion(), new THREE.Vector3(pt.s[0], pt.s[1], pt.s[2]));
        g.applyMatrix4(m4); g.computeVertexNormals();
        poses.push(g.attributes.position.array); nors.push(g.attributes.normal.array);
        g.dispose();
      }
      let total = 0; for (const a of poses) total += a.length;
      const P = new Float32Array(total), N = new Float32Array(total);
      let o = 0; for (let i = 0; i < poses.length; i++) { P.set(poses[i], o); N.set(nors[i], o); o += poses[i].length; }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      return geo;
    }
    const treeSpots = [];
    {
      // 숲(wood) 내부 샘플링
      for (const a of DATA.areas) {
        if (a.kind !== 'wood' && a.kind !== 'park' && a.kind !== 'grass') continue;
        const isWood = a.kind === 'wood', isPark = a.kind === 'park';
        const area = polyArea(a.pts);
        const step = isWood ? 8.5 : (isPark ? 14 : 22);
        const [minX, maxX, minZ, maxZ] = bboxOf(a.pts);
        let cnt = 0; const lim = isWood ? Math.min(90, area / 55) : (isPark ? Math.min(24, area / 220) : 6);
        for (let x = minX; x <= maxX; x += step) for (let z = minZ; z <= maxZ; z += step) {
          if (cnt >= lim) break;
          const px = x + (hashF(x * 3.1 + z) - 0.5) * step * 0.8, pz = z + (hashF(z * 2.3 + x) - 0.5) * step * 0.8;
          if (!pointInPoly(px, pz, a.pts)) continue;
          if (Math.hypot(px, pz) > 560) continue;
          if (inBuilding(px, pz, 2.5)) continue;
          if (nearRoad(px, pz, 4.5)) continue;
          treeSpots.push([px, pz, 0.8 + hashF(px + pz * 1.7) * 0.7]); cnt++;
        }
      }
      // 가로수: tertiary+ 도로 양쪽
      for (const r of driveRoads) {
        if (!['tertiary', 'trunk'].includes(r.hw)) continue;
        let acc = 0;
        for (let i = 0; i < r.pts.length - 1; i++) {
          const a = r.pts[i], c = r.pts[i + 1]; const len = Math.hypot(c[0] - a[0], c[1] - a[1]); if (len < 1) continue;
          const ux = (c[0] - a[0]) / len, uz = (c[1] - a[1]) / len, nx = uz, nz = -ux;
          while (acc < len) {
            const t = acc; acc += 21;
            const side = (((i + Math.floor(acc / 21)) % 2) ? 1 : -1);
            const off = r.w / 2 + 3.6;
            const px = a[0] + ux * t + nx * off * side + (hashF(acc + i * 7.1) - 0.5) * 2.5;
            const pz = a[1] + uz * t + nz * off * side + (hashF(acc + i * 3.3) - 0.5) * 2.5;
            if (Math.hypot(px, pz) > 520) continue;
            if (inBuilding(px, pz, 2.2)) continue;
            if (nearRoadOther(px, pz, r.id, 3.4)) continue;
            treeSpots.push([px, pz, 0.9 + hashF(px * 1.3 + pz) * 0.5]);
          }
          acc -= len;
        }
      }
      // 학교 운동장 둘레 수동
      for (const t of [[-30, 14], [-33, 20], [16, 83], [47, 48], [22, 18], [-10, 80]]) treeSpots.push([t[0], t[1], 1.05]);
      W.treeCount = treeSpots.length;
    }
    {
      const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.24, 1, 6).translate(0, 0.5, 0),
        new THREE.MeshStandardMaterial({ color: C('#6b5138'), roughness: 0.9 }), treeSpots.length);
      const foliG = makeCrownGeometry();
      const foliMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0 });
      foliMat.onBeforeCompile = (shader) => {
        shader.uniforms.uSunDir = uniforms.uSunDir;
        shader.fragmentShader = 'uniform vec3 uSunDir;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           float backL = clamp(dot(-normal, normalize(uSunDir)), 0.0, 1.0);
           float rim = pow(1.0 - abs(normal.y), 2.0);
           totalEmissiveRadiance += diffuseColor.rgb * (backL * 0.22 + rim * 0.05);`);
      };
      const foliage = new THREE.InstancedMesh(foliG, foliMat, treeSpots.length);
      const dummy = new THREE.Object3D(); const col = new THREE.Color();
      for (let i = 0; i < treeSpots.length; i++) {
        const [x, z, s] = treeSpots[i];
        const trunkH = 2.5 * s;
        dummy.position.set(x, 0, z); dummy.scale.set(s, trunkH, s); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, trunkH * 0.58, z);
        const rs = 0.85 + hashF(i * 2.7) * 0.4;
        dummy.scale.set(s * rs, s * rs * (0.9 + hashF(i * 1.3) * 0.3), s * rs); dummy.rotation.y = hashF(i * 9.1) * 6.28; dummy.updateMatrix();
        foliage.setMatrixAt(i, dummy.matrix);
        const t = hashF(i * 5.3);
        col.setHSL(0.27 + t * 0.07, 0.42 + t * 0.1, 0.12 + hashF(i * 4.7) * 0.07);
        foliage.setColorAt(i, col);
      }
      trunks.castShadow = true; trunks.receiveShadow = true; foliage.castShadow = true; foliage.receiveShadow = true;
      trunks.instanceMatrix.needsUpdate = true; foliage.instanceMatrix.needsUpdate = true; if (foliage.instanceColor) foliage.instanceColor.needsUpdate = true;
      gStatic.add(trunks); gStatic.add(foliage);
    }

    // ---------- 8) 가로등 ----------
    function polesGeoAdd(builder, boxGeo) { geoToBuilder(builder, boxGeo, C('#39424e')); }
    function geoToBuilder(b, geo, color) {
      const g = geo.index ? geo.toNonIndexed() : geo;
      // 위치·노멀은 로컬, 정점색 추가
      const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
      const base = b.pos.length / 3;
      for (let i = 0; i < p.count; i++) {
        b.pos.push(p.getX(i), p.getY(i), p.getZ(i));
        b.nor.push(n.getX(i), n.getY(i), n.getZ(i));
        b.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
        b.col.push(color.r, color.g, color.b);
      }
      for (let i = 0; i < p.count; i++) b.idx.push(base + i);
      if (g !== geo) g.dispose();
    }
    const lampPts = [];
    {
      for (const r of driveRoads) {
        if (!['tertiary', 'trunk'].includes(r.hw)) continue;
        let acc = 12;
        for (let i = 0; i < r.pts.length - 1; i++) {
          const a = r.pts[i], c = r.pts[i + 1]; const len = Math.hypot(c[0] - a[0], c[1] - a[1]); if (len < 1) continue;
          const ux = (c[0] - a[0]) / len, uz = (c[1] - a[1]) / len, nx = uz, nz = -ux;
          while (acc < len) {
            const t = acc; acc += 36;
            const side = (i % 2 === 0) ? 1 : -1;
            const off = r.w / 2 + 1.15;
            const px = a[0] + ux * t + nx * off * side, pz = a[1] + uz * t + nz * off * side;
            if (Math.hypot(px, pz) > 560) continue;
            if (inBuilding(px, pz, 1.2)) continue;
            // 팔(arm)이 도로 쪽(-side*n)을 향하도록 방향 저장
            lampPts.push({ x: px, z: pz, dx: -nx * side, dz: -nz * side });
          }
          acc -= len;
        }
      }
      const poleMat = new THREE.MeshStandardMaterial({ color: C('#39424e'), roughness: 0.55, metalness: 0.5 });
      const poles = new Builder(); const heads = new Builder();
      const poleBox = new THREE.BoxGeometry(0.16, 1, 0.16); poleBox.translate(0, 0.5, 0);
      const armBox = new THREE.BoxGeometry(1, 1, 1);
      const headMat = new THREE.MeshStandardMaterial({ color: C('#fff0cf'), emissive: C('#ffd28a'), emissiveIntensity: 0.1, roughness: 0.4 });
      const headGeoB = new Builder();
      const tower = new THREE.Object3D();
      // 간단히: 각 가로등은 병합된 박스 지오메트리(수직 기둥 + 팔 + 헤드)
      const poleGeoList = [];
      for (const lp of lampPts) {
        const H = 7.2;
        const p = new THREE.BoxGeometry(0.18, H, 0.18); p.translate(lp.x, H / 2, lp.z); polesGeoAdd(poles, p);
        // 팔: 도로 방향으로 1.9m 뻗음
        const arm = new THREE.BoxGeometry(0.12, 0.12, 1.9);
        arm.rotateY(Math.atan2(lp.dx, lp.dz));
        arm.translate(lp.x + lp.dx * 0.95, H - 0.05, lp.z + lp.dz * 0.95); polesGeoAdd(poles, arm);
        // 헤드(발광)
        const head = new THREE.BoxGeometry(0.42, 0.14, 0.85);
        head.rotateY(Math.atan2(lp.dx, lp.dz));
        head.translate(lp.x + lp.dx * 1.75, H - 0.16, lp.z + lp.dz * 1.75);
        geoToBuilder(headGeoB, head, C('#fff0cf'));
      }
      const pm = new THREE.Mesh(poles.toGeometry(), poleMat); pm.castShadow = false; gStatic.add(pm);
      const hm = new THREE.Mesh(headGeoB.toGeometry(), headMat); gStatic.add(hm);
      W.lampHeadMat = headMat;
      // 글로우 포인트(밤/노을에 보이는 후광)
      const glowTex = new THREE.CanvasTexture(Tex.radialTexture(128, [[0, 'rgba(255,235,190,1)'], [0.25, 'rgba(255,210,140,0.55)'], [0.6, 'rgba(255,170,90,0.12)'], [1, 'rgba(255,150,60,0)']]));
      const gpos = new Float32Array(lampPts.length * 3);
      lampPts.forEach((lp, i) => { gpos[i * 3] = lp.x + lp.dx * 1.75; gpos[i * 3 + 1] = 6.95; gpos[i * 3 + 2] = lp.z + lp.dz * 1.75; });
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(gpos, 3));
      const gm = new THREE.PointsMaterial({ map: glowTex, color: C('#ffcf95'), size: 6.2, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
      const glow = new THREE.Points(gg, gm); glow.frustumCulled = false; gStatic.add(glow);
      W.lampGlow = gm; W.lampCount = lampPts.length;
    }

    // ---------- 9) 신호등 ----------
    {
      const housing = new Builder();
      const lightsB = new Builder();
      const hMat = new THREE.MeshStandardMaterial({ color: C('#222831'), roughness: 0.6, metalness: 0.3, vertexColors: true });
      const lMat = new THREE.MeshBasicMaterial({ vertexColors: true });
      DATA.signals.forEach((s, idx) => {
        const pole = new THREE.BoxGeometry(0.16, 4.6, 0.16); pole.translate(s[0], 2.3, s[1]); geoToBuilder(housing, pole, C('#222831'));
        const head = new THREE.BoxGeometry(1.5, 0.5, 0.32); head.translate(s[0] + 0.7, 4.5, s[1]); geoToBuilder(housing, head, C('#222831'));
        const col = (idx % 2 === 0) ? C('#ff4d4d') : C('#33e07a');
        const lamp = new THREE.BoxGeometry(0.32, 0.32, 0.34); lamp.translate(s[0] + (idx % 2 === 0 ? 0.22 : 1.18), 4.5, s[1]);
        geoToBuilder(lightsB, lamp, col);
      });
      gStatic.add(new THREE.Mesh(housing.toGeometry(), hMat));
      gStatic.add(new THREE.Mesh(lightsB.toGeometry(), lMat));
    }

    // ---------- 10) 하늘 돔 / 구름 / 조명 ----------
    const skyGeo = new THREE.SphereGeometry(1700, 32, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uTop: { value: new THREE.Color('#231a55') }, uMid: { value: new THREE.Color('#8f3d7c') }, uHor: { value: new THREE.Color('#ffb45c') },
        uSunColor: { value: new THREE.Color('#ffae63') }, uSunDir: { value: new THREE.Vector3(-0.58, 0.25, 0.58).normalize() },
        uNight: uniforms.uNight,
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 uTop, uMid, uHor, uSunColor, uSunDir; uniform float uNight; varying vec3 vDir;
        float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
        void main(){
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col = mix(uHor, uMid, smoothstep(0.0, 0.16, h));
          col = mix(col, uTop, smoothstep(0.10, 0.62, h));
          float sd = max(dot(d, normalize(uSunDir)), 0.0);
          col += uSunColor * (pow(sd, 1200.0)*4.0 + pow(sd, 40.0)*0.55 + pow(sd, 5.0)*0.16);
          if(uNight > 0.01 && h > 0.03){
            vec3 cell = floor(d * 240.0);
            float st = step(0.9972, hash(cell));
            col += vec3(0.75,0.85,1.0) * st * uNight * (0.45 + 0.55*hash(cell + 7.0)) * smoothstep(0.03, 0.25, h);
          }
          col = mix(uHor, col, smoothstep(-0.10, 0.015, h));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat); sky.frustumCulled = false; scene.add(sky); W.sky = sky; W.skyMat = skyMat;

    // 구름 스프라이트
    const cloudTex = new THREE.CanvasTexture(Tex.cloudTexture());
    const clouds = [];
    for (let i = 0; i < 10; i++) {
      const ang = i / 10 * Math.PI * 2 + hashF(i * 1.7) * 0.4;
      const rad = 650 + hashF(i * 2.9) * 500;
      const m = new THREE.SpriteMaterial({ map: cloudTex, color: C('#ffb49c'), transparent: true, opacity: 0.8, depthWrite: false, fog: false });
      const sp = new THREE.Sprite(m);
      const sc = 170 + hashF(i * 5.1) * 190;
      sp.scale.set(sc, sc * 0.45, 1);
      sp.position.set(Math.cos(ang) * rad, 170 + hashF(i * 3.3) * 150, Math.sin(ang) * rad);
      scene.add(sp); clouds.push(sp);
    }
    W.clouds = clouds;

    const hemi = new THREE.HemisphereLight(C('#ffb88c'), C('#4c3c60'), 0.62); scene.add(hemi);
    const fill = new THREE.DirectionalLight(C('#ffd2b0'), 0.45); fill.castShadow = false; scene.add(fill); scene.add(fill.target);
    W.fill = fill;
    const sun = new THREE.DirectionalLight(C('#ffae63'), 2.9);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera; sc.near = 10; sc.far = 620; sc.left = -85; sc.right = 85; sc.top = 85; sc.bottom = -85;
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.1;
    scene.add(sun); scene.add(sun.target);
    W.hemi = hemi; W.sun = sun;
    scene.fog = new THREE.FogExp2(C('#d98a74'), 0.0013);

    // ---------- 테마 적용 ----------
    let curTheme = 'sunset';
    const tmpColor = new THREE.Color();
    W.getTheme = () => curTheme;
    W.applyTheme = function (name) {
      const t = THEMES[name] || THEMES.sunset; curTheme = name;
      skyMat.uniforms.uTop.value.set(t.skyTop); skyMat.uniforms.uMid.value.set(t.skyMid); skyMat.uniforms.uHor.value.set(t.skyHorizon);
      skyMat.uniforms.uSunColor.value.set(t.sunColor);
      skyMat.uniforms.uSunDir.value.set(t.sunDir[0], t.sunDir[1], t.sunDir[2]).normalize();
      uniforms.uSunDir.value.copy(skyMat.uniforms.uSunDir.value);
      uniforms.uNight.value = t.night;
      sun.color.set(t.sunColor); sun.intensity = t.sunIntensity;
      hemi.color.set(t.hemiSky); hemi.groundColor.set(t.hemiGround); hemi.intensity = t.hemiIntensity;
      fill.color.set(t.fillColor); fill.intensity = t.fillIntensity;
      scene.fog.color.set(t.fog); scene.fog.density = t.fogDensity;
      renderer.toneMappingExposure = t.exposure;
      for (const k in bldMats) { bldMats[k].emissiveIntensity = t.bldEmissive; }
      if (mats.water.envMap) mats.water.envMapIntensity = 1.0 + t.env * 0.6;
      W.lampHeadMat.emissiveIntensity = 0.15 + t.lamp * 4.2;
      W.lampHeadMat.color.set(t.lamp > 0.5 ? '#ffe3ad' : '#d8d5cf');
      W.lampGlow.opacity = t.glow * 0.9; W.lampGlow.color.set(t.lampGlow);
      W.roofSignMat.emissiveIntensity = t.night * 1.1 + (name === 'sunset' ? 0.25 : 0);
      if (W.roofSignMat2) W.roofSignMat2.emissiveIntensity = t.night * 1.1 + (name === 'sunset' ? 0.3 : 0);
      W.gateSignMat.emissiveIntensity = 0.2 + t.night * 1.2;
      clouds.forEach(c => { c.material.color.set(t.cloud); c.material.opacity = t.cloudOpacity; });
      mats.water.color.set(t.water);
      W.themeData = t;
    };
    W.THEMES = THEMES;

    // ---------- update ----------
    let camera = null;
    W.update = function (dt, time, focus) {
      uniforms.uTime.value = time;
      sky.position.copy(camera.position);
      const t = W.themeData;
      // 태양/그림자 카메라를 차량 주변으로 추적
      const sd = skyMat.uniforms.uSunDir.value;
      sun.position.set(focus.x + sd.x * 300, sd.y * 300 + 20, focus.z + sd.z * 300);
      sun.target.position.set(focus.x, 0, focus.z); sun.target.updateMatrixWorld();
      fill.position.set(focus.x - sd.x * 120, 90, focus.z - sd.z * 120);
      fill.target.position.set(focus.x, 0, focus.z); fill.target.updateMatrixWorld();
      // 구름 천천히 이동
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i]; c.position.x += dt * (2 + (i % 3));
        if (c.position.x > 1250) c.position.x = -1250;
      }
      // 물결 텍스처 스크롤
      surf.water.map.offset.x = time * 0.012; surf.water.normalMap.offset.y = time * 0.02;
      // 깃발·간판 미세 애니메이션
      if (W.flag) W.flag.rotation.z = Math.sin(time * 1.3) * 0.04;
    };
    W.setCamera = (cam) => { camera = cam; };
    W.rebuildEnv = function () {
      const t = makeEnvironment(renderer);
      W.envTex = t;
      if (mats.water) { mats.water.envMap = t; mats.water.needsUpdate = true; }
      return t;
    };
    W.applyTheme('sunset');
    return W;
  }

  // ----- bbox/util -----
  function bboxOf(pts) {
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const p of pts) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minZ = Math.min(minZ, p[1]); maxZ = Math.max(maxZ, p[1]); }
    return [minX, maxX, minZ, maxZ];
  }
  function offsetPolyline(pts, off) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      let dx = 0, dz = 0; const p = pts[i];
      if (i > 0) { const q = pts[i - 1]; dx += p[0] - q[0]; dz += p[1] - q[1]; }
      if (i < pts.length - 1) { const q = pts[i + 1]; dx += q[0] - p[0]; dz += q[1] - p[1]; }
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      out.push([p[0] + dz * off, p[1] - dx * off]);
    }
    return out;
  }

  // 전역 참조용(빌드 중 도로/건물 판정) — build 안에서 W 생성 후 연결됨
  let _W = null;
  function inBuilding(x, z, pad) {
    if (!_W) return false;
    const cx = Math.floor(x / 40), cz = Math.floor(z / 40);
    const list = _W.grid.get(cx + ',' + cz); if (!list) return false;
    for (const p of list) {
      if (x < p.minX - pad || x > p.maxX + pad || z < p.minZ - pad || z > p.maxZ + pad) continue;
      if (pointInPoly(x, z, p.pts)) return true;
    }
    return false;
  }
  function nearRoadGrid(x, z, dist, skipId) {
    if (!_W) return false;
    const RC = _W.roadCell; const ix = Math.floor(x / RC), iz = Math.floor(z / RC);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const list = _W.roadGrid.get((ix + a) + ',' + (iz + b)); if (!list) continue;
      for (const s of list) {
        if (s.id === skipId) continue;
        const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz; if (l2 < 1e-6) continue;
        let t = ((x - s.ax) * dx + (z - s.az) * dz) / l2; t = clamp(t, 0, 1);
        if (Math.hypot(x - (s.ax + dx * t), z - (s.az + dz * t)) < s.w / 2 + dist) return true;
      }
    }
    return false;
  }
  function nearRoad(x, z, dist) { return nearRoadGrid(x, z, dist, -1); }
  function nearRoadOther(x, z, skipId, dist) { return nearRoadGrid(x, z, dist, skipId); }

  // build 결과를 헬퍼용 전역 참조에 연결
  function buildWorld(scene, renderer, DATA) {
    const w = build(scene, renderer, DATA);
    _W = w;
    return w;
  }

  global.World = { build: buildWorld, THEMES, Builder, pointInPoly, polyCentroid };
})(window);
