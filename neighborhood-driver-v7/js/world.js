/* ==========================================================================
 * 우리동네 드라이버 v3 — world.js
 *  · 위성사진 바닥 전면 폐기 → 절차적 다크 아스팔트 PBR 벡터 도로
 *  · 도로 타입별 실제 폭(OSM w) + 입체 연석(0.15m) + 보도블록 인도(2.0m+)
 *  · 차선(흰/황)·정지선·횡단보도(폭 4m)·어린이보호구역(암적색 포장 + "30" + 지그재그선 + 문구)
 *  · 건물 5종 입면(근린상가·아파트·단독/빌라·학교·산업) — 실제 창문/발코니/어닝/파라펫/옥탑/물탱크/동번호
 *  · 한국형 LED 간판 아틀라스(가로 1F 상단 y≈3.9m 밀착 + 돌출 세로 간판) — 밤·노을 발광
 *  · 중산초: 본관 교명판·정문 아치·기둥 현판·모래 운동장·트랙·농구골대·깃발
 *  · 하늘 셰이더·구름·안개·긴 그림자·가로등 빛 원뿔/바닥빛·낮/노을/밤 테마
 * ========================================================================== */
(function (global) {
  'use strict';
  const THREE = global.THREE;

  // ------------------------------------------------------------------ v7.2 지하차도 리본 컷아웃 훅
  //  world.js 가 평면 도로·차선·인도 리본을 붙이기 전에, 지하차도 절개장(V7Underpass.isInCorridor) 안쪽
  //  세그먼트는 건너뛴다(seowon_pkg README §4-3 권장 훅 — 0.5m 여유).
  //  V7Underpass.build() 가 World.build() 보다 먼저 실행돼 built=true 인 상태에서만 동작한다.
  function inUnderpassCut(x, z) {
    try {
      if (window.V7Corridor && window.V7Corridor.hit) return !!window.V7Corridor.hit(x, z, 0.5);
      // 폴백: V7Corridor 미로드 시 (모듈 isInCorridor 는 램프 끝 너머 누수 있음)
      const U = (typeof window !== 'undefined') ? window.V7Underpass : null;
      if (!U || !U.getInfo || !U.isInCorridor) return false;
      const info = U.getInfo();
      if (!info || !info.built) return false;
      return !!U.isInCorridor(x, z, 0.5);
    } catch (e) { return false; }
  }
  // 절개장 중심선(실제 램프 곡선 샘플)을 따라 s 위치의 점/접선 구하기
  function corridorSampleAt(sm, s) {
    var n = sm.length;
    if (s <= sm[0].s) {
      var a0 = sm[0], b0 = sm[1]; var l0 = Math.hypot(b0.x - a0.x, b0.z - a0.z) || 1;
      var u0x = (b0.x - a0.x) / l0, u0z = (b0.z - a0.z) / l0;
      return { x: a0.x + u0x * (s - a0.s), z: a0.z + u0z * (s - a0.s), ux: u0x, uz: u0z };
    }
    if (s >= sm[n - 1].s) {
      var a1 = sm[n - 2], b1 = sm[n - 1]; var l1 = Math.hypot(b1.x - a1.x, b1.z - a1.z) || 1;
      var u1x = (b1.x - a1.x) / l1, u1z = (b1.z - a1.z) / l1;
      return { x: b1.x + u1x * (s - b1.s), z: b1.z + u1z * (s - b1.s), ux: u1x, uz: u1z };
    }
    for (var i = 0; i < n - 1; i++) {
      var a = sm[i], b = sm[i + 1];
      if (s >= a.s && s <= b.s) {
        var l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        var t = (s - a.s) / Math.max(1e-9, b.s - a.s);
        return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, ux: (b.x - a.x) / l, uz: (b.z - a.z) / l };
      }
    }
    return null;
  }
  function corridorHolePolygon(c) {
    var sm = c.samples; if (!sm || sm.length < 2) return null;
    var half = c.outerHalf + 4.75;                 // 절개 지면 커버(apron) 바깥 = 15m
    var sA = -c.rampRun - 4, sB = c.length + c.rampRun + 4;
    var dA = c.deckStart - 2.6, dB = c.deckEnd + 2.6;
    var pt = (s, t) => {
      var p = corridorSampleAt(sm, s); if (!p) return null;
      return [p.x + (-p.uz) * t, p.z + p.ux * t];
    };
    var seg1 = [], seg2 = [];
    for (var i = 0; i < sm.length; i++) {
      if (sm[i].s > sA + 0.01 && sm[i].s < dA - 0.01) seg1.push(sm[i].s);
      if (sm[i].s > dB + 0.01 && sm[i].s < sB - 0.01) seg2.push(sm[i].s);
    }
    var left = [];
    [sA].concat(seg1).forEach((s) => left.push(pt(s, half)));
    left.push(pt(dA, half)); left.push(pt(dA, c.outerHalf));
    left.push(pt(dB, c.outerHalf)); left.push(pt(dB, half));
    seg2.concat([sB]).forEach((s) => left.push(pt(s, half)));
    var right = [];
    [sA].concat(seg1).forEach((s) => right.push(pt(s, -half)));
    right.push(pt(dA, -half)); right.push(pt(dA, -c.outerHalf));
    right.push(pt(dB, -c.outerHalf)); right.push(pt(dB, -half));
    seg2.concat([sB]).forEach((s) => right.push(pt(s, -half)));
    return left.filter(Boolean).concat(right.reverse().filter(Boolean));
  }

  // ------------------------------------------------------------------ Builder
  function Builder() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.idx = []; }
  Builder.prototype.vert = function (x, y, z, nx, ny, nz, u, v, c) {
    const i = this.pos.length / 3;
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.uv.push(u, v);
    const r = c.r === undefined ? 1 : c.r, g = c.g === undefined ? 1 : c.g, b = c.b === undefined ? 1 : c.b;
    this.col.push(r, g, b);
    return i;
  };
  Builder.prototype.tri = function (i1, i2, i3) { this.idx.push(i1, i2, i3); };
  // p0→p1 = +u, p0→p3 = +v 가정. normal n 쪽이 앞면이 되도록 winding 자동 보정.
  Builder.prototype.quad = function (p0, p1, p2, p3, n, uv, col) {
    const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2];
    const bx = p2[0] - p0[0], by = p2[1] - p0[1], bz = p2[2] - p0[2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    let P = [p0, p1, p2, p3];
    let U = uv || [[0, 0], [1, 0], [1, 1], [0, 1]];
    if (cx * n[0] + cy * n[1] + cz * n[2] < 0) { P = [p0, p3, p2, p1]; U = [U[0], U[3], U[2], U[1]]; }
    const i0 = this.vert(P[0][0], P[0][1], P[0][2], n[0], n[1], n[2], U[0][0], U[0][1], col);
    const i1 = this.vert(P[1][0], P[1][1], P[1][2], n[0], n[1], n[2], U[1][0], U[1][1], col);
    const i2 = this.vert(P[2][0], P[2][1], P[2][2], n[0], n[1], n[2], U[2][0], U[2][1], col);
    const i3 = this.vert(P[3][0], P[3][1], P[3][2], n[0], n[1], n[2], U[3][0], U[3][1], col);
    this.idx.push(i0, i1, i2, i0, i2, i3);
  };
  Builder.prototype.triFace = function (p0, p1, p2, n, uv, col) {
    const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2];
    const bx = p2[0] - p0[0], by = p2[1] - p0[1], bz = p2[2] - p0[2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    let A = p0, B = p1, D = p2, UA = uv ? uv[0] : [0, 0], UB = uv ? uv[1] : [1, 0], UD = uv ? uv[2] : [1, 1];
    if (cx * n[0] + cy * n[1] + cz * n[2] < 0) { B = p2; D = p1; UB = uv ? uv[2] : [1, 0]; UD = uv ? uv[1] : [1, 1]; }
    const i0 = this.vert(A[0], A[1], A[2], n[0], n[1], n[2], UA[0], UA[1], col);
    const i1 = this.vert(B[0], B[1], B[2], n[0], n[1], n[2], UB[0], UB[1], col);
    const i2 = this.vert(D[0], D[1], D[2], n[0], n[1], n[2], UD[0], UD[1], col);
    this.idx.push(i0, i1, i2);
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
  const lerp = (a, b, t) => a + (b - a) * t;
  function hashF(n) { const x = Math.sin(n * 12.9898 + 4.1414) * 43758.5453; return x - Math.floor(x); }
  function mulberry(seed) {
    let a = (seed >>> 0) || 1;
    return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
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
  function bboxOf(pts) {
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const p of pts) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minZ = Math.min(minZ, p[1]); maxZ = Math.max(maxZ, p[1]); }
    return [minX, maxX, minZ, maxZ];
  }
  function polyEdges(pts) {
    const cen = polyCentroid(pts); const edges = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i], c = pts[(i + 1) % n];
      const dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz);
      if (len < 0.35) continue;
      const tx = dx / len, tz = dz / len;
      let nx = tz, nz = -tx;
      const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
      // 바깥 방향 판정: 노멀 쪽으로 살짝 나간 점이 폴리곤 안이면 반전
      if (pointInPoly(mx + nx * 0.35, mz + nz * 0.35, pts) && !pointInPoly(mx - nx * 0.35, mz - nz * 0.35, pts)) { nx = -nx; nz = -nz; }
      edges.push({ a, c, len, tx, tz, nx, nz, mx, mz });
    }
    return { edges, cen, h: 0 };
  }

  // 폴리라인 좌우 오프셋 (좌측 = 진행 방향 +90° → [dz,-dx])
  function ribbonSections(pts, halfW) {
    const n = pts.length, sec = [];
    for (let i = 0; i < n; i++) {
      let dx = 0, dz = 0; const p = pts[i];
      if (i > 0) { const q = pts[i - 1]; dx += p[0] - q[0]; dz += p[1] - q[1]; }
      if (i < n - 1) { const q = pts[i + 1]; dx += q[0] - p[0]; dz += q[1] - p[1]; }
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      let nx = dz, nz = -dx, scale = 1;
      if (i > 0 && i < n - 1) {
        const q0 = pts[i - 1], q1 = pts[i + 1];
        const d1x = p[0] - q0[0], d1z = p[1] - q0[1], l1 = Math.hypot(d1x, d1z) || 1;
        const d2x = q1[0] - p[0], d2z = q1[1] - p[1], l2 = Math.hypot(d2x, d2z) || 1;
        const n1x = d1z / l1, n1z = -d1x / l1, n2x = d2z / l2, n2z = -d2x / l2;
        nx = n1x + n2x; nz = n1z + n2z; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
        const cosHalf = Math.max(0.35, nx * n1x + nz * n1z);
        scale = Math.min(2.0, 1 / cosHalf);
      }
      sec.push({ L: [p[0] + nx * halfW * scale, p[1] + nz * halfW * scale], R: [p[0] - nx * halfW * scale, p[1] - nz * halfW * scale] });
    }
    return sec;
  }
  // 리본 평면 추가 — opt.uAcross: u=0..1(차로 폭), opt.tile: 월드 미터 타일
  function addRibbonPlanar(b, pts, halfW, y, col, opt) {
    opt = opt || {};
    if (pts.length < 2) return;
    const sec = ribbonSections(pts, halfW);
    let acc = 0; const dist = [0];
    for (let i = 1; i < pts.length; i++) { acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); dist.push(acc); }
    const base = b.pos.length / 3;
    const tile = opt.tile || 2.4, vScale = opt.vScale || 9;
    for (let i = 0; i < pts.length; i++) {
      const s = sec[i]; let ul, ur, v;
      if (opt.uAcross) { ul = 0; ur = 1; v = dist[i] / vScale + (opt.v0 || 0); }
      else { ul = 0; ur = (halfW * 2) / tile; v = dist[i] / tile; }
      b.vert(s.L[0], y, s.L[1], 0, 1, 0, ul, v, col);
      b.vert(s.R[0], y, s.R[1], 0, 1, 0, ur, v, col);
    }
    for (let i = 0; i < pts.length - 1; i++) {
      if (inUnderpassCut((pts[i][0] + pts[i + 1][0]) * 0.5, (pts[i][1] + pts[i + 1][1]) * 0.5)) continue;
      const a = base + i * 2, bb = a + 1, c = a + 2, d = a + 3;
      const ny = (b.pos[bb * 3 + 2] - b.pos[a * 3 + 2]) * (b.pos[c * 3] - b.pos[a * 3]) - (b.pos[bb * 3] - b.pos[a * 3]) * (b.pos[c * 3 + 2] - b.pos[a * 3 + 2]);
      if (ny < 0) { b.tri(a, c, bb); b.tri(bb, c, d); } else { b.tri(a, bb, c); b.tri(bb, d, c); }
    }
  }
  function addQuadFlat(b, p1, p2, p3, p4, y, color) {
    // p1..p4: [x,z] 순환
    const q0 = [p1[0], y, p1[1]], q1 = [p2[0], y, p2[1]], q2 = [p3[0], y, p3[1]], q3 = [p4[0], y, p4[1]];
    b.quad(q0, q1, q2, q3, [0, 1, 0], null, color);
  }
  function addPolygonFlat(b, pts, y, uvScale, color) {
    const contour = pts.map(p => new THREE.Vector2(p[0], p[1]));
    let faces;
    try { faces = THREE.ShapeUtils.triangulateShape(contour, []); } catch (e) { return; }
    for (const f of faces) {
      const p1 = [pts[f[0]][0], y, pts[f[0]][1]], p2 = [pts[f[1]][0], y, pts[f[1]][1]], p3 = [pts[f[2]][0], y, pts[f[2]][1]];
      b.triFace(p1, p2, p3, [0, 1, 0], [[p1[0] / uvScale, p1[2] / uvScale], [p2[0] / uvScale, p2[2] / uvScale], [p3[0] / uvScale, p3[2] / uvScale]], color);
    }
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
  // 실선/점선 (폴리라인 따라)
  function addDashedLine(b, pts, offset, dashLen, gapLen, width, y, color) {
    if (pts.length < 2) return;
    const nrm = [];
    for (let i = 0; i < pts.length; i++) {
      let dx = 0, dz = 0; const p = pts[i];
      if (i > 0) { const q = pts[i - 1]; dx += p[0] - q[0]; dz += p[1] - q[1]; }
      if (i < pts.length - 1) { const q = pts[i + 1]; dx += q[0] - p[0]; dz += q[1] - p[1]; }
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      nrm.push([dz, -dx]);
    }
    const shifted = pts.map((p, i) => [p[0] + nrm[i][0] * offset, p[1] + nrm[i][1] * offset]);
    if (gapLen <= 0) {
      for (let i = 0; i < shifted.length - 1; i++) {
        const a = shifted[i], c = shifted[i + 1];
        if (inUnderpassCut((a[0] + c[0]) * 0.5, (a[1] + c[1]) * 0.5)) continue;
        const ddx = c[0] - a[0], ddz = c[1] - a[1], dl = Math.hypot(ddx, ddz) || 1;
        const nx = ddz / dl * width / 2, nz = -ddx / dl * width / 2;
        addQuadFlat(b, [a[0] + nx, a[1] + nz], [c[0] + nx, c[1] + nz], [c[0] - nx, c[1] - nz], [a[0] - nx, a[1] - nz], y, color);
      }
      return;
    }
    // 점선: 커서를 mm 정수로 추적해 부동소수점 0스텝 무한루프를 원천 차단
    const dm = Math.max(1, Math.round(dashLen * 1000)), gm = Math.max(1, Math.round(gapLen * 1000)), pm = dm + gm;
    let cursor = 0; // mm
    for (let i = 0; i < shifted.length - 1; i++) {
      const a = shifted[i], c = shifted[i + 1];
      const segLen = Math.hypot(c[0] - a[0], c[1] - a[1]); if (!(segLen > 0.01)) continue;
      let t = 0; let guard = 0;
      while (t < segLen - 1e-4 && guard++ < 100000) {
        const posInPeriod = cursor % pm;
        let step = (posInPeriod < dm ? (dm - posInPeriod) : (pm - posInPeriod)) / 1000;
        if (step < 0.002) step = 0.002;
        step = Math.min(step, segLen - t);
        if (posInPeriod < dm) {
          const x0 = a[0] + (c[0] - a[0]) * (t / segLen), z0 = a[1] + (c[1] - a[1]) * (t / segLen);
          const x1 = a[0] + (c[0] - a[0]) * ((t + step) / segLen), z1 = a[1] + (c[1] - a[1]) * ((t + step) / segLen);
          if (inUnderpassCut((x0 + x1) * 0.5, (z0 + z1) * 0.5)) { t += step; cursor += Math.max(1, Math.round(step * 1000)); continue; }
          const ddx = x1 - x0, ddz = z1 - z0, dl = Math.hypot(ddx, ddz) || 1;
          const nx = ddz / dl * width / 2, nz = -ddx / dl * width / 2;
          addQuadFlat(b, [x0 + nx, z0 + nz], [x1 + nx, z1 + nz], [x1 - nx, z1 - nz], [x0 - nx, z0 - nz], y, color);
        }
        t += step; cursor += Math.max(1, Math.round(step * 1000));
      }
    }
  }
  // 지그재그선 (어린이보호구역 가장자리)
  function addZigzag(b, pts, offset, amplitude, period, width, y, color) {
    if (pts.length < 2) return;
    const nrm = [];
    for (let i = 0; i < pts.length; i++) {
      let dx = 0, dz = 0; const p = pts[i];
      if (i > 0) { const q = pts[i - 1]; dx += p[0] - q[0]; dz += p[1] - q[1]; }
      if (i < pts.length - 1) { const q = pts[i + 1]; dx += q[0] - p[0]; dz += q[1] - p[1]; }
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      nrm.push([dz, -dx]);
    }
    let cursor = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], c = pts[i + 1];
      const dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz); if (len < 0.01) continue;
      const tx = dx / len, tz = dz / len, nx = nrm[i][0], nz = nrm[i][1];
      let t = 0; let guard = 0;
      while (t < len - 1e-4 && guard++ < 100000) {
        const step = Math.min(len - t, Math.max(0.01, period * 0.5));
        const sgn = (Math.floor((cursor + t) / (period * 0.5)) % 2 === 0) ? 1 : -1;
        const off0 = offset + sgn * amplitude, off1 = offset - sgn * amplitude;
        const x0 = a[0] + tx * t + nx * off0, z0 = a[1] + tz * t + nz * off0;
        const x1 = a[0] + tx * (t + step) + nx * off1, z1 = a[1] + tz * (t + step) + nz * off1;
        if (inUnderpassCut((x0 + x1) * 0.5, (z0 + z1) * 0.5)) { t += step; continue; }
        const dl = Math.hypot(x1 - x0, z1 - z0) || 1;
        const wx = (z1 - z0) / dl * width / 2, wz = -(x1 - x0) / dl * width / 2;
        addQuadFlat(b, [x0 + wx, z0 + wz], [x1 + wx, z1 + wz], [x1 - wx, z1 - wz], [x0 - wx, z0 - wz], y, color);
        t += step;
      }
      cursor += len;
    }
  }
  // 3D 박스 (t = 수평 축 벡터, n = 바깥 축 벡터)
  function addBoxTN(b, cx, cy, cz, t, n, w, h, d, col, opts) {
    opts = opts || {};
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const P = (st, y, sn) => [cx + t[0] * st + n[0] * sn, cy + y, cz + t[1] * st + n[1] * sn];
    const Nn = [n[0], 0, n[1]], Nt = [t[0], 0, t[1]], Nn_ = [-n[0], 0, -n[1]], Nt_ = [-t[0], 0, -t[1]];
    // +n
    b.quad(P(-hw, -hh, hd), P(hw, -hh, hd), P(hw, hh, hd), P(-hw, hh, hd), Nn, null, col);
    // -n
    b.quad(P(hw, -hh, -hd), P(-hw, -hh, -hd), P(-hw, hh, -hd), P(hw, hh, -hd), Nn_, null, col);
    // +t
    b.quad(P(hw, -hh, -hd), P(hw, -hh, hd), P(hw, hh, hd), P(hw, hh, -hd), Nt, null, col);
    // -t
    b.quad(P(-hw, -hh, hd), P(-hw, -hh, -hd), P(-hw, hh, -hd), P(-hw, hh, hd), Nt_, null, col);
    // top
    b.quad(P(-hw, hh, hd), P(hw, hh, hd), P(hw, hh, -hd), P(-hw, hh, -hd), [0, 1, 0], null, col);
    if (opts.bottom) b.quad(P(-hw, -hh, -hd), P(hw, -hh, -hd), P(hw, -hh, hd), P(-hw, -hh, hd), [0, -1, 0], null, col);
  }
  function addCyl(b, cx, y0, cz, rTop, rBot, h, seg, col) {
    const top = [], bot = [];
    for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2; top.push([cx + Math.cos(a) * rTop, y0 + h, cz + Math.sin(a) * rTop]); bot.push([cx + Math.cos(a) * rBot, y0, cz + Math.sin(a) * rBot]); }
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      const mx = (bot[i][0] + bot[j][0]) / 2 - cx, mz = (bot[i][2] + bot[j][2]) / 2 - cz, ml = Math.hypot(mx, mz) || 1;
      b.quad(bot[i], bot[j], top[j], top[i], [mx / ml, 0, mz / ml], null, col);
      b.triFace([cx, y0 + h, cz], top[i], top[j], [0, 1, 0], null, col);
    }
  }
  // 벽면 좌표계: s(모서리 시작에서 거리), y, off(벽 바깥으로 밀기)
  function wallPoint(edge, s, y, off) {
    return [edge.a[0] + edge.tx * s + edge.nx * off, y, edge.a[1] + edge.tz * s + edge.nz * off];
  }
  function wallQuad(b, edge, s0, s1, y0, y1, off, col, uvScale, uShift) {
    const us = uvScale || 3;
    const u0 = (s0 + (uShift || 0)) / us, u1 = (s1 + (uShift || 0)) / us, v0 = y0 / us, v1 = y1 / us;
    b.quad(wallPoint(edge, s0, y0, off), wallPoint(edge, s1, y0, off), wallPoint(edge, s1, y1, off), wallPoint(edge, s0, y1, off),
      [edge.nx, 0, edge.nz], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], col);
  }
  // 수평 면(창 상단 선반 등) — 월드 좌표 uv
  function flatQuad(b, edge, s0, s1, off0, off1, y, col, tile) {
    const t = tile || 3;
    const P = (s, off) => wallPoint(edge, s, y, off);
    b.quad(P(s0, off0), P(s1, off0), P(s1, off1), P(s0, off1), [0, 1, 0],
      [[(edge.a[0] + edge.tx * s0 + edge.nx * off0) / t, (edge.a[1] + edge.tz * s0 + edge.nz * off0) / t],
      [(edge.a[0] + edge.tx * s1 + edge.nx * off0) / t, (edge.a[1] + edge.tz * s1 + edge.nz * off0) / t],
      [(edge.a[0] + edge.tx * s1 + edge.nx * off1) / t, (edge.a[1] + edge.tz * s1 + edge.nz * off1) / t],
      [(edge.a[0] + edge.tx * s0 + edge.nx * off1) / t, (edge.a[1] + edge.tz * s0 + edge.nz * off1) / t]], col);
  }

  // ------------------------------------------------------------ 환경맵(경량 RoomEnvironment)
  function makeEnvironment(renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = new THREE.Scene();
    const room = new THREE.Mesh(new THREE.BoxGeometry(24, 16, 24), new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: new THREE.Color(0.13, 0.15, 0.2) }));
    env.add(room);
    function panel(color, w, h, pos, rot) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      m.position.set(pos[0], pos[1], pos[2]); if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
      env.add(m); return m;
    }
    const c = (r, g, b) => new THREE.Color(r, g, b);
    panel(c(6.2, 7.2, 8.5), 12, 12, [0, 7.9, 0], [Math.PI / 2, 0, 0]);
    panel(c(10.5, 7.4, 4.4), 4, 4, [0, 7.85, 4.5], [Math.PI / 2, 0, 0]);
    panel(c(2.6, 4.2, 7.8), 11, 6, [-11.9, 2.5, 0], [0, Math.PI / 2, 0]);
    panel(c(3.4, 5.6, 8.8), 9, 6, [11.9, 2.5, 0], [0, -Math.PI / 2, 0]);
    panel(c(9.2, 5.4, 2.6), 8, 4, [0, 3.0, -11.9], [0, 0, 0]);
    panel(c(0.5, 0.48, 0.45), 14, 4, [0, -4, 0], [-Math.PI / 2, 0, 0]);
    panel(c(6.4, 6.6, 7.0), 3, 3, [5, 6, 3], [Math.PI / 2, 0, 0]);
    const rt = pmrem.fromScene(env, 0.035);
    pmrem.dispose();
    env.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    return rt.texture;
  }

  // ------------------------------------------------------------ 테마
  const THEMES = {
    day: {
      label: '낮', skyTop: '#2a6cc8', skyMid: '#7db8ea', skyHorizon: '#ddeefb',
      sunColor: '#fff4e0', sunIntensity: 3.3, sunDir: [0.42, 0.78, 0.42],
      hemiSky: '#d4e9ff', hemiGround: '#8f8574', hemiIntensity: 1.55,
      fog: '#cfe4f3', fogDensity: 0.00050, exposure: 0.96,
      env: 0.85, lamp: 0.0, glow: 0.0, lampCone: 0.0, cloud: '#ffffff', cloudOpacity: 0.88, night: 0,
      headlight: 0.0, signEmissive: 0.12, windowColor: '#22303e', glassEnv: 0.16,
      lampGlow: '#ffe2b0', fillColor: '#e6f0ff', fillIntensity: 0.55, water: '#2e7aa8',
    },
    sunset: {
      label: '노을', skyTop: '#211a56', skyMid: '#8b3f78', skyHorizon: '#ffb05c',
      sunColor: '#ffb068', sunIntensity: 2.95, sunDir: [-0.62, 0.21, 0.55],
      hemiSky: '#ffc39a', hemiGround: '#5d5072', hemiIntensity: 1.12,
      fog: '#e39478', fogDensity: 0.00080, exposure: 1.03,
      env: 0.9, lamp: 0.55, glow: 0.5, lampCone: 0.07, cloud: '#ffb49c', cloudOpacity: 0.8, night: 0.22,
      headlight: 0.5, signEmissive: 0.66, windowColor: '#b97a3e', glassEnv: 0.07,
      lampGlow: '#ffb46a', fillColor: '#ffd2b0', fillIntensity: 0.8, water: '#7a5f86',
    },
    night: {
      label: '밤', skyTop: '#050a1a', skyMid: '#0f1d42', skyHorizon: '#263a6b',
      sunColor: '#a4b8ff', sunIntensity: 0.86, sunDir: [0.32, 0.55, -0.45],
      hemiSky: '#445c9c', hemiGround: '#1b2338', hemiIntensity: 1.1,
      fog: '#0d1730', fogDensity: 0.0011, exposure: 1.22,
      env: 0.38, lamp: 1.0, glow: 1.0, lampCone: 0.22, cloud: '#1b2646', cloudOpacity: 0.25, night: 1,
      headlight: 1.0, signEmissive: 1.75, windowColor: '#ffd489', glassEnv: 0.035,
      lampGlow: '#ffd28a', fillColor: '#5a6fb0', fillIntensity: 0.35, water: '#13263f',
    },
  };

  // ------------------------------------------------------------ 색 팔레트
  const PAL = {
    commercial: ['#efe7da', '#e7e0d4', '#f3eee4', '#dad7d0', '#ece2d2', '#d3dce2', '#f4eadb', '#e2d6c6', '#e9e4dc', '#d9cfc0'],
    apartment: ['#efece4', '#e8e6e1', '#e2ded5', '#dcdcde', '#f2efe9', '#dcd6ca', '#e9e2d6', '#e4e0d8'],
    accent: ['#9b7662', '#55747b', '#956b63', '#60758b', '#a08b62', '#6b806d', '#82758a'],
    house: ['#a98775', '#b69a85', '#987a6d', '#c2ad9a', '#d2c7b8', '#8d766d', '#ad907b', '#c4b5a3'],
    houseRoof: ['#474d57', '#3b4048', '#6b4a3f', '#7a4a3a', '#555b63', '#4e433c', '#5d3f34'],
    school: ['#f1e4cc', '#eedec2', '#ecd8ba', '#f3e8d3'],
    industrial: ['#dfe3e6', '#cfd8dc', '#d8d3c8', '#c9d1d6', '#d5d9d4'],
    roofFlat: ['#9c9d9b', '#909394', '#a5a29b', '#8d9093', '#98958e', '#a8a59d'],
  };

  // ------------------------------------------------------------ 간판 생성 규칙
  // 절차 생성(가짜) 상호 목록은 2026-12-28 제거 — 실제 상호 데이터(data/jungsan_real_signs.js)만 사용
  const KIND_STYLE = {
    cafe: 'cafe', bakery: 'bakery', restaurant: 'restaurant', fast_food: 'fastfood', convenience: 'convenience',
    pharmacy: 'pharmacy', dentist: 'clinic', doctors: 'clinic', bank: 'bank', post_office: 'post', books: 'books',
    library: 'books', sauna: 'sauna', golf_course: 'golf', kindergarten: 'academy', school: 'public', playground: 'cafe',
    place_of_worship: 'public', apartment: 'building', apartments: 'building', commercial: 'building', public: 'public',
    house: 'building', park: 'public', pitch: 'public',
  };
  const KIND_SUB = {
    cafe: 'COFFEE', bakery: 'BAKERY', restaurant: '맛집', fast_food: 'BURGER', convenience: '24시간', pharmacy: '조제·상담',
    dentist: '치과', doctors: '의원', bank: '은행', post_office: '우체국', books: '서점', library: '도서관', sauna: '사우나',
    golf_course: '골프', kindergarten: '유치원', school: '학교', playground: '키즈', place_of_worship: '교회', commercial: '상가',
    public: '공공', apartment: '아파트', apartments: '아파트', house: '주택',
  };
  const KIND_SHORT = {
    cafe: '카페', bakery: '베이커리', restaurant: '식당', fast_food: '버거', convenience: '편의점', pharmacy: '약국',
    dentist: '치과', doctors: '의원', bank: '은행', post_office: '우체국', books: '서점', library: '도서관', sauna: '사우나',
    golf_course: '골프', kindergarten: '유치원', school: '학교', playground: '키즈카페', place_of_worship: '교회',
  };
  function styleFromName(name) {
    if (/치킨|통닭|정육/.test(name)) return 'chicken';
    if (/피자|버거/.test(name)) return 'fastfood';
    if (/카페|커피|꽈배기/.test(name)) return 'cafe';
    if (/베이커리|빵/.test(name)) return 'bakery';
    if (/약국/.test(name)) return 'pharmacy';
    if (/치과|의원|한의원/.test(name)) return 'clinic';
    if (/학원|교습|태권도|피아노/.test(name)) return 'academy';
    if (/은행|금고|신협/.test(name)) return 'bank';
    if (/우편|우체국/.test(name)) return 'post';
    if (/도서관|서점|책/.test(name)) return 'books';
    if (/마트|슈퍼/.test(name)) return 'mart';
    if (/편의점|24/.test(name)) return 'convenience';
    if (/사우나|탕|찜질/.test(name)) return 'sauna';
    if (/골프|당구/.test(name)) return 'golf';
    if (/미용|헤어|네일/.test(name)) return 'hair';
    if (/호프|맥주|포차/.test(name)) return 'restaurant2';
    if (/갈비|고기|숯불|돈|족발|국밥|분식|김밥|짬뽕|중국|탕|백숙|식당|반찬|집/.test(name)) return 'restaurant';
    if (/빌딩|프라자|상가|타워|센터/.test(name)) return 'building';
    if (/경로당|안전|파출|소방|보건/.test(name)) return 'public';
    return 'general';
  }

  // ============================================================ World build
  // ------------------------------------------------------------ v7: 실측 간판 데이터 정규화 / 층수 파싱 (순수 헬퍼)
  // 지원 입력: { places, apartments, meta } (v7 통합 / v4 원본 동일 구조) · { signs:[...] } · 배열
  function normalizeRealSigns(data) {
    if (!data || typeof data !== 'object') return { places: [], apartments: [], kind: 'none', version: '' };
    if (Array.isArray(data)) return { places: data, apartments: [], kind: 'custom', version: '' };
    var places = Array.isArray(data.places) ? data.places : (Array.isArray(data.signs) ? data.signs : (Array.isArray(data.real_signs) ? data.real_signs : []));
    var apartments = Array.isArray(data.apartments) ? data.apartments : [];
    var version = (data.meta && (data.meta.version || data.meta.generated_at)) || '';
    var v7Like = !!(data.meta && data.meta.version === 'v7') || (places.length > 0 && places[0] && (places[0].gov_id !== undefined || places[0].gov_flr !== undefined || places[0].gov_lcls !== undefined || places[0].gov_bld_nm !== undefined || (places[0].pet && typeof places[0].pet === 'object' && places[0].pet.is_pet !== undefined)));
    return { places: places, apartments: apartments, kind: v7Like ? 'v7' : 'v4', version: String(version || '') };
  }
  // gov_flr / floor 안전 파싱: 숫자·'2'·'2층'·'B1'·'지하' 등 → 정수 층 (미상 0, 지하 1)
  function parseFloorNumber(place) {
    if (place == null) return 0;
    var raw;
    if (typeof place === 'number' || typeof place === 'string') raw = place;
    else {
      var gf = place.gov_flr;
      var fl = place.floor;
      raw = (gf !== undefined && gf !== null && String(gf).trim() !== '') ? gf : fl;
    }
    if (raw === undefined || raw === null) return 0;
    if (typeof raw === 'number') return isFinite(raw) && raw >= 1 ? Math.floor(raw) : (raw < 0 ? 1 : 0);
    var s = String(raw).trim().toUpperCase();
    if (!s) return 0;
    if (/^B/.test(s) || s.indexOf('지하') >= 0) return 1; // 지하층은 기본(1층) 높이 유지
    var m = s.match(/(\d+)/);
    if (!m) return 0;
    var n = parseInt(m[1], 10);
    if (!isFinite(n) || n < 1) return 1;
    return n;
  }
  // 층수 기반 가로 간판 높이(yC): 1층/미상 = 3.95m(기존), 2~4층+ = +3.0m/층 상향, 건물 높이에 맞춰 상한 클램프
  var SIGN_BASE_Y = 3.95, SIGN_FLOOR_STEP = 3.0, SIGN_MAX_FLOOR = 4;
  function signHeightForFloor(floor, buildingH, signH) {
    var sh = signH || 0.92;
    var yMax = (buildingH == null ? 99 : buildingH) + 0.05 - sh / 2;
    if (yMax < SIGN_BASE_Y) return null; // 건물이 너무 낮아 기존 조건에서도 간판이 불가한 경우
    var f = Math.max(1, Math.min(SIGN_MAX_FLOOR, Math.round(Number(floor) || 1)));
    var target = SIGN_BASE_Y + (f - 1) * SIGN_FLOOR_STEP;
    var y = Math.min(target, yMax);
    if (y < SIGN_BASE_Y) y = SIGN_BASE_Y;
    return Math.round(y * 1000) / 1000;
  }
  function resolveSignSource() {
    var g = typeof window !== 'undefined' ? window : globalThis;
    var cands = [
      ['v7-hook', g.V7_REAL_SIGNS_DATA],
      ['v4-global', g.__JUNGSAN_REAL_SIGNS__ || g.JUNGSAN_REAL_SIGNS]
    ];
    for (var i = 0; i < cands.length; i++) {
      var n = normalizeRealSigns(cands[i][1]);
      if (n.places.length) { if (cands[i][0] === 'v7-hook') n.kind = 'v7'; return n; }
    }
    return { places: [], apartments: [], kind: 'none', version: '' };
  }

  function build(scene, renderer, DATA) {
    const W = {};
    const uniforms = { uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4) }, uTime: { value: 0 }, uNight: { value: 0 } };
    W.uniforms = uniforms;
    const envTex = makeEnvironment(renderer);
    W.envTex = envTex;

    // ---------- 재질 ----------
    const surf = { grass: Tex.SURFACES.grass(), sand: Tex.SURFACES.sand(), roof: Tex.SURFACES.roof(), water: Tex.SURFACES.water() };
    const asph = Tex.asphaltRoad(), swk = Tex.sidewalk(), plaster = Tex.wallPlaster(), brickT = Tex.brick();
    const stdMat = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 1, metalness: 0 }, o));
    const mats = {
      ground: stdMat({ map: surf.grass.map, normalMap: surf.grass.normalMap, roughnessMap: surf.grass.roughnessMap, color: C('#8ba173') }),
      asphalt: stdMat({ map: asph.map, normalMap: asph.normalMap, roughnessMap: asph.roughnessMap, vertexColors: true }),
      sidewalk: stdMat({ map: swk.map, normalMap: swk.normalMap, roughnessMap: swk.roughnessMap, vertexColors: true }),
      curb: stdMat({ map: plaster.map, normalMap: plaster.normalMap, roughnessMap: plaster.roughnessMap, vertexColors: true }),
      lines: stdMat({ vertexColors: true, roughness: 0.62, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
      cross: stdMat({ vertexColors: true, roughness: 0.42, metalness: 0, emissive: new THREE.Color('#5a5a55'), emissiveIntensity: 1.0, polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -10, depthWrite: false }),
      areaGrass: stdMat({ map: surf.grass.map, normalMap: surf.grass.normalMap, roughnessMap: surf.grass.roughnessMap, vertexColors: true }),
      areaSand: stdMat({ map: surf.sand.map, normalMap: surf.sand.normalMap, roughnessMap: surf.sand.roughnessMap, vertexColors: true }),
      areaUrban: stdMat({ map: swk.map, normalMap: swk.normalMap, roughnessMap: swk.roughnessMap, vertexColors: true }),
      water: stdMat({ map: surf.water.map, normalMap: surf.water.normalMap, roughnessMap: surf.water.roughnessMap, vertexColors: true, metalness: 0.25, envMap: envTex, envMapIntensity: 1.4 }),
      roof: stdMat({ map: surf.roof.map, normalMap: surf.roof.normalMap, roughnessMap: surf.roof.roughnessMap, vertexColors: true }),
      wall: stdMat({ map: plaster.map, normalMap: plaster.normalMap, roughnessMap: plaster.roughnessMap, vertexColors: true }),
      brick: stdMat({ map: brickT.map, normalMap: brickT.normalMap, roughnessMap: brickT.roughnessMap, vertexColors: true }),
      glass: stdMat({ color: C('#1e374f'), roughness: 0.26, metalness: 0.08, envMap: envTex, envMapIntensity: 0.1, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      lit: (() => { const m = new THREE.MeshBasicMaterial({ color: C('#22303e'), vertexColors: true, fog: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); return m; })(),
      frame: stdMat({ vertexColors: true, roughness: 0.6, metalness: 0.35, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }),
      awning: stdMat({ vertexColors: true, roughness: 0.85, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
      detail: stdMat({ vertexColors: true, roughness: 0.55, metalness: 0.45, envMap: envTex, envMapIntensity: 0.6 }),
    };
    W.mats = mats;
    // ---------- 그룹 ----------
    const gStatic = new THREE.Group(); gStatic.name = 'static'; scene.add(gStatic);
    const gGround = new THREE.Group(); gGround.name = 'ground'; gStatic.add(gGround);
    const gRoads = new THREE.Group(); gRoads.name = 'roads'; gStatic.add(gRoads);
    const gBld = new THREE.Group(); gBld.name = 'buildings'; gStatic.add(gBld);
    const gSigns = new THREE.Group(); gSigns.name = 'signs'; gStatic.add(gSigns);
    const gDecor = new THREE.Group(); gDecor.name = 'decor'; gStatic.add(gDecor);

    // ---------- 도로 공간 그리드(먼저) ----------
    const driveRoads = DATA.roads.filter(r => r.drive);
    W.driveRoads = driveRoads;
    {
      const RG = new Map(); const RC = 40;
      for (const r of driveRoads) {
        for (let i = 0; i < r.pts.length - 1; i++) {
          const a = r.pts[i], c = r.pts[i + 1];
          const seg = { ax: a[0], az: a[1], bx: c[0], bz: c[1], w: r.w, id: r.id, hw: r.hw, name: r.name };
          const x0 = Math.floor((Math.min(a[0], c[0]) - r.w) / RC), x1 = Math.floor((Math.max(a[0], c[0]) + r.w) / RC);
          const z0 = Math.floor((Math.min(a[1], c[1]) - r.w) / RC), z1 = Math.floor((Math.max(a[1], c[1]) + r.w) / RC);
          for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
            const k = ix + ',' + iz; if (!RG.has(k)) RG.set(k, []); RG.get(k).push(seg);
          }
        }
      }
      W.roadGrid = RG; W.roadCell = RC;
    }
    function roadGapAt(x, z, skipId, maxCells) {
      // 도로 가장자리까지 거리(중심선 거리 - 폭/2). 가장 가까운 것 반환.
      const RC = 40; const ix = Math.floor(x / RC), iz = Math.floor(z / RC);
      let best = { gap: 1e9, id: -1, hw: '', name: '', w: 0, side: 1, px: 0, pz: 0, tx: 0, tz: 0, seg: null };
      const R = maxCells || 1;
      for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) {
        const list = W.roadGrid.get((ix + a) + ',' + (iz + b)); if (!list) continue;
        for (const s of list) {
          if (skipId !== undefined && s.id === skipId) continue;
          const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz; if (l2 < 1e-6) continue;
          let t = ((x - s.ax) * dx + (z - s.az) * dz) / l2; t = clamp(t, 0, 1);
          const px = s.ax + dx * t, pz = s.az + dz * t;
          const d = Math.hypot(x - px, z - pz);
          const gap = d - s.w / 2;
          if (gap < best.gap) {
            const l = Math.sqrt(l2);
            best = { gap, id: s.id, hw: s.hw, name: s.name, w: s.w, px, pz, tx: dx / l, tz: dz / l, seg: s, side: ((x - px) * (dz / l) - (z - pz) * (dx / l)) >= 0 ? 1 : -1 };
          }
        }
      }
      return best;
    }
    W.roadGapAt = roadGapAt;
    function nearRoadGrid(x, z, dist, skipId) {
      const g = roadGapAt(x, z, skipId !== undefined ? skipId : -2, 1);
      const skip = skipId === undefined ? -1 : skipId;
      if (skipId === undefined) { /* 모든 도로 */ }
      return g.gap < dist;
    }
    function nearestRoadAny(x, z, skipId) {
      return roadGapAt(x, z, skipId, 1);
    }

    // 건물 충돌 폴리곤 + 그리드 (배치 판정에도 사용)
    W.collisionPolys = [];
    for (const b of DATA.buildings) {
      const pts = b.pts; if (!pts || pts.length < 3) continue;
      const [minX, maxX, minZ, maxZ] = bboxOf(pts);
      const cen = polyCentroid(pts);
      W.collisionPolys.push({ pts, minX, maxX, minZ, maxZ, cx: cen[0], cz: cen[1], h: b.h || 8, school: !!b.school });
    }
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
    }
    W.inBuilding = function (x, z, pad) {
      const cx = Math.floor(x / W.CELL), cz = Math.floor(z / W.CELL);
      const list = W.grid.get(cx + ',' + cz); if (!list) return false;
      for (const p of list) {
        if (x < p.minX - pad || x > p.maxX + pad || z < p.minZ - pad || z > p.maxZ + pad) continue;
        if (pointInPoly(x, z, p.pts)) return true;
      }
      return false;
    };
    const inBuilding = W.inBuilding;
    // ---------- 1) 지면 (v7.2: 지하차도 절개장(램프+터널) 구멍 뚫린 ShapeGeometry) ----------
    {
      let g = null;
      const cutHoles = [];
      try {
        if (window.V7Underpass && V7Underpass.getInfo && V7Underpass.getInfo().built && V7Underpass.getCorridors) {
          window.V7Underpass.getCorridors().forEach((c) => {
            const poly = corridorHolePolygon(c);
            if (poly && poly.length >= 8) cutHoles.push(poly);
          });
        }
      } catch (e) { cutHoles.length = 0; }
      if (cutHoles.length) {
        const EXT = 1300;
        const shape = new THREE.Shape();
        shape.moveTo(-EXT, -EXT); shape.lineTo(EXT, -EXT); shape.lineTo(EXT, EXT); shape.lineTo(-EXT, EXT); shape.lineTo(-EXT, -EXT);
        for (const hp of cutHoles) {
          const path = new THREE.Path();
          path.moveTo(hp[0][0], -hp[0][1]);
          for (let i = 1; i < hp.length; i++) path.lineTo(hp[i][0], -hp[i][1]);
          path.closePath();
          shape.holes.push(path);
        }
        g = new THREE.ShapeGeometry(shape);
        g.rotateX(-Math.PI / 2); // (x, y, 0) → (x, 0, -y) : shape y = -worldZ
        const uv = g.attributes.uv; const k = 420 / 2600;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k);
      } else {
        g = new THREE.PlaneGeometry(2600, 2600, 1, 1);
        g.rotateX(-Math.PI / 2);
        const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 420, uv.getY(i) * 420);
      }
      const m = new THREE.Mesh(g, mats.ground);
      m.position.y = -0.03; m.receiveShadow = true; gGround.add(m);
      W.groundMesh = m;
    }

    // ---------- 2) 구역(면) ----------
    {
      const B = { grass: new Builder(), sand: new Builder(), urban: new Builder(), water: new Builder() };
      const colFor = {
        park: C('#d2dfbd'), grass: C('#cfdcbe'), wood: C('#b8cfa8'), farmland: C('#d4cf98'),
        residential: C('#c9c7c0'), industrial: C('#b9b9b6'), parking: C('#8c8f93'),
        school: C('#c9d9a4'), pitch: C('#ffffff'), playground: C('#f3dcb0'), water: C('#ffffff'),
      };
      const yFor = { residential: 0.016, industrial: 0.014, farmland: 0.018, parking: 0.02, grass: 0.022, wood: 0.024, park: 0.026, school: 0.03, playground: 0.036, pitch: 0.04, water: 0.046 };
      for (const a of DATA.areas) {
        if (a.id === 1064223326) continue; // 중산초 부지는 아래 따로
        const c = colFor[a.kind]; if (!c) continue;
        const b = (a.kind === 'pitch' || a.kind === 'playground') ? B.sand : a.kind === 'water' ? B.water :
          (a.kind === 'park' || a.kind === 'grass' || a.kind === 'wood' || a.kind === 'farmland' || a.kind === 'school') ? B.grass : B.urban;
        addPolygonFlat(b, a.pts, yFor[a.kind] || 0.02, a.kind === 'park' || a.kind === 'grass' || a.kind === 'wood' ? 10 : 8, c);
      }
      // 하천
      const streamB = new Builder();
      for (const wl of DATA.water_lines) addRibbonPlanar(streamB, wl.pts, wl.kind === 'stream' ? 4.4 : 8, 0.05, C('#4a8ab0'), { tile: 10 });
      // 중산초 부지(잔디 밝은 톤)
      const sb = new Builder();
      addPolygonFlat(sb, DATA.school.polygon, 0.03, 10, C('#cfe0a8'));
      // 학교 운동장 트랙(흙 적갈색 링) — 운동장 폴리곤 확장
      const fpts = DATA.school.field;
      if (fpts && fpts.length >= 4) {
        const fcen = polyCentroid(fpts);
        const outer = fpts.map(p => [fcen[0] + (p[0] - fcen[0]) * 1.145, fcen[1] + (p[1] - fcen[1]) * 1.145]);
        const tb = new Builder();
        addPolygonFlat(tb, outer, 0.036, 8, C('#a55a44'));
        const tm = new THREE.Mesh(tb.toGeometry(), mats.areaSand); tm.receiveShadow = true; gGround.add(tm);
        W.trackOuter = outer;
      }
      const mk = (b, mat) => { if (!b.pos.length) return null; const m = new THREE.Mesh(b.toGeometry(), mat); m.receiveShadow = true; gGround.add(m); return m; };
      mk(B.grass, mats.areaGrass); mk(B.sand, mats.areaSand); mk(B.urban, mats.areaUrban);
      mk(B.water, mats.water); mk(streamB, mats.water); mk(sb, mats.areaGrass);
    }
    // ---------- 3) 도로 ----------
    const roadB = new Builder(), lineB = new Builder(), crossB = new Builder(), swTopB = new Builder(), curbB = new Builder();
    const yOf = { trunk: 0.076, trunk_link: 0.072, primary: 0.07, secondary: 0.069, tertiary: 0.067, tertiary_link: 0.065, residential: 0.062, unclassified: 0.061, living_street: 0.06, road: 0.06, service: 0.056 };
    const roadYOf = (r) => (yOf[r.hw] || 0.06) + (r.bridge ? 0.4 : 0);
    const COL = {
      white: C('#f4f4ef'), yellow: C('#f5c33b'), red: C('#e2553f'), roadW: C('#ffffff'),
      curb: C('#c9c5bd'), sw: C('#ffffff'), curbside: C('#b9b5ad'),
    };
    const CURB_W = 0.22, CURB_H = 0.15;

    function sideWidthOf(hw) {
      if (hw === 'trunk' || hw === 'primary') return 2.8;
      if (hw === 'trunk_link' || hw === 'secondary') return 2.2;
      if (hw === 'tertiary' || hw === 'tertiary_link') return 2.0;
      if (hw === 'residential' || hw === 'unclassified' || hw === 'living_street' || hw === 'road') return 2.0;
      return 0; // service: 좁은 골목 — 인도 없음
    }

    // 도로 표면
    for (const r of driveRoads) {
      const y = roadYOf(r);
      addRibbonPlanar(roadB, r.pts, r.w / 2, y, COL.roadW, { uAcross: true, vScale: 9 + (r.id % 5) * 0.7 });
      // 엔드 캡
      const p0 = r.pts[0], p1 = r.pts[r.pts.length - 1];
      for (const [end, nb] of [[p0, r.pts[1]], [p1, r.pts[r.pts.length - 2]]]) {
        const dx = end[0] - nb[0], dz = end[1] - nb[1], l = Math.hypot(dx, dz) || 1;
        const ux = dx / l, uz = dz / l, nx = -uz * r.w / 2, nz = ux * r.w / 2;
        const q0 = [end[0] + nx, y, end[1] + nz], q1 = [end[0] - nx, y, end[1] - nz];
        const q2 = [end[0] - nx + ux * 0.5, y, end[1] - nz + uz * 0.5], q3 = [end[0] + nx + ux * 0.5, y, end[1] + nz + uz * 0.5];
        roadB.quad(q0, q1, q2, q3, [0, 1, 0], [[0, 0], [1, 0], [1, 0.05], [0, 0.05]], COL.roadW);
      }
    }
    // 차선·중앙선·정지선
    for (const r of driveRoads) {
      const y = roadYOf(r) + 0.012;
      const hw = r.hw, w = r.w;
      if (hw === 'trunk' || hw === 'primary') {
        addDashedLine(lineB, r.pts, 0.2, 999, 0, 0.15, y, COL.yellow);
        addDashedLine(lineB, r.pts, -0.2, 999, 0, 0.15, y, COL.yellow);
        if (w >= 16) {
          for (const off of [3.4, 6.8, -3.4, -6.8]) addDashedLine(lineB, r.pts, off, 3.2, 5.0, 0.15, y, COL.white);
        } else { addDashedLine(lineB, r.pts, 3.2, 3.2, 5.0, 0.15, y, COL.white); addDashedLine(lineB, r.pts, -3.2, 3.2, 5.0, 0.15, y, COL.white); }
        addDashedLine(lineB, r.pts, w / 2 - 0.45, 999, 0, 0.15, y, COL.white);
        addDashedLine(lineB, r.pts, -(w / 2 - 0.45), 999, 0, 0.15, y, COL.white);
      } else if (hw === 'secondary' || hw === 'tertiary' || hw === 'tertiary_link') {
        if (w >= 8.2) addDashedLine(lineB, r.pts, 0, 999, 0, 0.15, y, COL.yellow);
        else addDashedLine(lineB, r.pts, 0, 2.6, 3.4, 0.13, y, COL.yellow);
        addDashedLine(lineB, r.pts, w / 2 - 0.38, 999, 0, 0.13, y, COL.white);
        addDashedLine(lineB, r.pts, -(w / 2 - 0.38), 999, 0, 0.13, y, COL.white);
      } else if (hw === 'residential' || hw === 'unclassified' || hw === 'living_street' || hw === 'road') {
        if (w >= 6.0) addDashedLine(lineB, r.pts, 0, 2.6, 3.6, 0.11, y, COL.yellow);
        addDashedLine(lineB, r.pts, w / 2 - 0.30, 999, 0, 0.11, y, COL.white);
        addDashedLine(lineB, r.pts, -(w / 2 - 0.30), 999, 0, 0.11, y, COL.white);
      } else if (hw === 'trunk_link') {
        addDashedLine(lineB, r.pts, w / 2 - 0.35, 999, 0, 0.12, y, COL.white);
        addDashedLine(lineB, r.pts, -(w / 2 - 0.35), 999, 0, 0.12, y, COL.white);
      }
    }
    // 횡단보도(폭 4.0m) + 정지선
    {
      const seen = [];
      for (const cr of DATA.crossings) {
        let best = null;
        for (const r of driveRoads) {
          if (r.w < 5 || r.bridge) continue;
          for (let i = 0; i < r.pts.length - 1; i++) {
            const a = r.pts[i], b = r.pts[i + 1];
            const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz; if (l2 < 1) continue;
            let t = ((cr[0] - a[0]) * dx + (cr[1] - a[1]) * dz) / l2; t = clamp(t, 0, 1);
            const px = a[0] + dx * t, pz = a[1] + dz * t;
            const d = Math.hypot(cr[0] - px, cr[1] - pz);
            if (d < 9 && (!best || d < best.d)) best = { d, dx, dz, r, px, pz, y: roadYOf(r) };
          }
        }
        if (!best) continue;
        if (inUnderpassCut(best.px, best.pz)) continue; // v7.2 지하차도 절개장 위 평면 횡단보도 스킵
        // 중복(같은 자리) 건너뛰기
        if (seen.some(s => Math.hypot(s[0] - cr[0], s[1] - cr[1]) < 5)) continue;
        seen.push([cr[0], cr[1]]);
        const dl = Math.hypot(best.dx, best.dz) || 1; const tx = best.dx / dl, tz = best.dz / dl, nx = tz, nz = -tx;
        const rw = best.r.w, across = Math.min(rw - 1.0, 20);
        const barLen = 4.0, barW = 0.55;                      // 횡단보도 폭 4.0m · 줄무늬 0.55m
        const bars = Math.max(3, Math.round(across / 1.0));
        const y = best.y + 0.07;                              // 도로 위 +0.07m (z-fighting 방지) · 전용 횡단보도 메시
        for (let bI = 0; bI < bars; bI++) {
          const off = (bI / (bars - 1) - 0.5) * (across - barW);
          const cx = best.px + nx * off, cz = best.pz + nz * off;
          const hx1 = cx - tx * barLen / 2 + nx * barW / 2, hz1 = cz - tz * barLen / 2 + nz * barW / 2;
          const hx2 = cx + tx * barLen / 2 + nx * barW / 2, hz2 = cz + tz * barLen / 2 + nz * barW / 2;
          const hx3 = cx + tx * barLen / 2 - nx * barW / 2, hz3 = cz + tz * barLen / 2 - nz * barW / 2;
          const hx4 = cx - tx * barLen / 2 - nx * barW / 2, hz4 = cz - tz * barLen / 2 - nz * barW / 2;
          addQuadFlat(crossB, [hx1, hz1], [hx2, hz2], [hx3, hz3], [hx4, hz4], y, COL.white);
        }
        // 횡단보도 양끝 경계선(흰색 0.12m) — 어느 각도에서도 선명하게
        for (const e of [-1, 1]) {
          const ex = best.px + tx * e * (barLen / 2), ez = best.pz + tz * e * (barLen / 2);
          const w0 = across / 2;
          addQuadFlat(crossB,
            [ex - tx * 0.06 + nx * w0, ez - tz * 0.06 + nz * w0], [ex + tx * 0.06 + nx * w0, ez + tz * 0.06 + nz * w0],
            [ex + tx * 0.06 - nx * w0, ez + tz * 0.06 - nz * w0], [ex - tx * 0.06 - nx * w0, ez - tz * 0.06 - nz * w0], y + 0.002, COL.white);
        }
        // 정지선(양방향): 횡단보도 앞 3.2m, 차로 절반 폭
        for (const dir of [1, -1]) {
          const sx = best.px + tx * dir * (barLen / 2 + 1.4), sz = best.pz + tz * dir * (barLen / 2 + 1.4);
          const half = across / 2 - 0.25;
          const c0x = sx, c0z = sz;
          const a1 = [c0x - nx * (dir > 0 ? 0.25 : -half) + tx * 0.22, c0z - nz * (dir > 0 ? 0.25 : -half) + tz * 0.22];
          const oA = dir > 0 ? 0.25 : half, oB = dir > 0 ? half : 0.25;
          const p1 = [c0x + nx * oA - tx * 0.22, c0z + nz * oA - tz * 0.22];
          const p2 = [c0x + nx * oB - tx * 0.22, c0z + nz * oB - tz * 0.22];
          const p3 = [c0x + nx * oB + tx * 0.22, c0z + nz * oB + tz * 0.22];
          const p4 = [c0x + nx * oA + tx * 0.22, c0z + nz * oA + tz * 0.22];
          addQuadFlat(lineB, p1, p2, p3, p4, y, COL.white);
        }
      }
    }
    // ---------- 어린이보호구역 (중산초 정문 앞 도로) ----------
    const schoolZone = { roadId: null, marks: [], length: 0 };
    {
      const gate = DATA.school.gate;
      // 정문에서 가장 가까운 주행 도로 = 스쿨존 대상 도로
      let zr = null, zBest = 1e9;
      for (const r of driveRoads) {
        if (r.bridge) continue;
        for (let i = 0; i < r.pts.length - 1; i++) {
          const a = r.pts[i], b = r.pts[i + 1];
          const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz; if (l2 < 1) continue;
          let t = ((gate[0] - a[0]) * dx + (gate[1] - a[1]) * dz) / l2; t = clamp(t, 0, 1);
          const d = Math.hypot(gate[0] - (a[0] + dx * t), gate[1] - (a[1] + dz * t));
          if (d < zBest) { zBest = d; zr = r; }
        }
      }
      if (zr) {
        schoolZone.roadId = zr.id;
        const zy = roadYOf(zr);
        // 정문 최근접점까지의 누적거리
        let acc = 0; const dist = [0];
        for (let i = 1; i < zr.pts.length; i++) { acc += Math.hypot(zr.pts[i][0] - zr.pts[i - 1][0], zr.pts[i][1] - zr.pts[i - 1][1]); dist.push(acc); }
        let gT = 0, gBest = 1e9;
        for (let i = 0; i < zr.pts.length - 1; i++) {
          const a = zr.pts[i], b = zr.pts[i + 1];
          const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
          let t = ((gate[0] - a[0]) * dx + (gate[1] - a[1]) * dz) / l2; t = clamp(t, 0, 1);
          const d = Math.hypot(gate[0] - (a[0] + dx * t), gate[1] - (a[1] + dz * t));
          if (d < gBest) { gBest = d; gT = dist[i] + t * Math.sqrt(l2); }
        }
        // 스쿨존 구간(정문 기준 ±80m) 서브폴리라인 추출
        const ZONE = 78;
        const sub = []; const subDist = [];
        function ptAt(d0) {
          for (let i = 0; i < zr.pts.length - 1; i++) {
            if (d0 >= dist[i] && d0 <= dist[i + 1]) {
              const t = (d0 - dist[i]) / Math.max(1e-6, dist[i + 1] - dist[i]);
              return [lerp(zr.pts[i][0], zr.pts[i + 1][0], t), lerp(zr.pts[i][1], zr.pts[i + 1][1], t)];
            }
          }
          return zr.pts[zr.pts.length - 1].slice();
        }
        const dA = Math.max(0, gT - ZONE), dB = Math.min(acc, gT + ZONE);
        const N = Math.max(2, Math.ceil((dB - dA) / 4));
        for (let i = 0; i <= N; i++) { const dd = dA + (dB - dA) * i / N; sub.push(ptAt(dd)); subDist.push(dd); }
        schoolZone.length = +(dB - dA).toFixed(1);
        // 암적색 미끄럼방지 포장 (도로 상판 바로 위)
        addRibbonPlanar(roadB, sub, zr.w / 2 - 0.04, zy + 0.006, new THREE.Color(2.15, 0.72, 0.58), { uAcross: true, vScale: 9 });
        // 지그재그선 (양쪽 가장자리, 노란색)
        for (const sgn of [1, -1]) addZigzag(lineB, sub, sgn * (zr.w / 2 - 0.40), 0.2, 1.6, 0.12, zy + 0.02, COL.yellow);
        // "30" 원형 + "어린이보호구역" 문구 데칼
        const d30 = [gT - 26, gT + 22]; // 정문 양방향
        const dec = Tex.schoolZoneDecal('30'), dsz = Tex.schoolZoneDecal('schoolzone'), dslow = Tex.schoolZoneDecal('slow');
        const decTex30 = Tex.tex(dec.canvas, { srgb: true, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 8 });
        const decTexSZ = Tex.tex(dsz.canvas, { srgb: true, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 8 });
        const decTexSlow = Tex.tex(dslow.canvas, { srgb: true, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 8 });
        const decMat = new THREE.MeshStandardMaterial({ map: decTex30, transparent: true, roughness: 0.8, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
        const decMatSZ = decMat.clone(); decMatSZ.map = decTexSZ;
        const decMatSlow = decMat.clone(); decMatSlow.map = decTexSlow;
        const decGroup = new THREE.Group(); decGroup.name = 'schoolzoneDecals'; gRoads.add(decGroup);
        function localFrame(distAlong) {
          const p = ptAt(distAlong);
          // 진행 방향(정문→앞쪽) = +s 방향
          const p2 = ptAt(Math.min(acc, distAlong + 1.5)), p1 = ptAt(Math.max(0, distAlong - 1.5));
          let tx = p2[0] - p1[0], tz = p2[1] - p1[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
          return { p, tx, tz, nx: tz, nz: -tx };
        }
        // flip=false: +s 방향으로 달리는 운전자가 바로 읽도록(글자 위쪽 = +s), flip=true: 반대 방향
        function addDecal(texKind, mat, distAlong, len, wid, offAcross, flip) {
          const f = localFrame(distAlong);
          const cx = f.p[0] + f.nx * offAcross, cz = f.p[1] + f.nz * offAcross;
          const g = new THREE.PlaneGeometry(wid, len);
          g.rotateX(-Math.PI / 2);
          const m = new THREE.Mesh(g, mat);
          m.position.set(cx, zy + 0.022, cz);
          const dir = flip ? -1 : 1;
          m.rotation.y = Math.atan2(-f.tx * dir, -f.tz * dir);
          m.renderOrder = 2;
          decGroup.add(m);
          return [cx, cz];
        }
        // 횡단보도(정지선 포함)와 겹치지 않는 위치를 찾아 노면 표시를 배치
        const crossD = [];
        for (const cr of DATA.crossings) {
          for (let i = 0; i < zr.pts.length - 1; i++) {
            const a = zr.pts[i], b = zr.pts[i + 1];
            const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz; if (l2 < 1) continue;
            let t = ((cr[0] - a[0]) * dx + (cr[1] - a[1]) * dz) / l2; t = clamp(t, 0, 1);
            const dd = Math.hypot(cr[0] - (a[0] + dx * t), cr[1] - (a[1] + dz * t));
            if (dd < 5.5) { crossD.push(dist[i] + t * Math.sqrt(l2)); break; }
          }
        }
        function freeSpot(d0, margin) {
          const mg = margin || 6.2;
          const tries = [0, 4, -4, 8, -8, 12, -12, 16, -16, 20, -20, 26, -26, 32, -32];
          for (const o of tries) {
            const dd = d0 + o;
            if (dd < 5 || dd > acc - 5) continue;
            if (crossD.every(cd => Math.abs(cd - dd) > mg)) return dd;
          }
          return clamp(d0, 5, acc - 5);
        }
        // "30" — 정문 양방향 진입로, 각 진행 방향 차로(오른쪽)에 지름 2.7m 원형
        const d30a = freeSpot(gT - 23, 6.0), d30b = freeSpot(gT + 14, 6.0);
        for (const d30p of [d30a, d30b]) {
          addDecal('30', decMat, d30p, 2.7, 2.7, -1.6, false);
          addDecal('30', decMat, d30p, 2.7, 2.7, 1.6, true);
          schoolZone.marks.push({ type: '30', d: +d30p.toFixed(1) });
        }
        // "어린이보호구역" 문구 — 진행 방향별 1개씩 (가로 6.2m × 세로 1.3m)
        for (const [dS0, flip] of [[gT - 16, false], [gT + 40, true]]) {
          const dS = freeSpot(dS0, 7.0);
          addDecal('sz', decMatSZ, dS, 1.3, 6.2, 0, flip);
          schoolZone.marks.push({ type: '어린이보호구역', d: +dS.toFixed(1) });
        }
        // "천천히" — 정문 바로 앞, 진행 방향별 차로에
        for (const [dS0, off, flip] of [[gT - 6, -1.55, false], [gT + 6, 1.55, true]]) {
          const dS = freeSpot(dS0, 5.0);
          addDecal('slow', decMatSlow, dS, 3.0, 1.5, off, flip);
          schoolZone.marks.push({ type: '천천히', d: +dS.toFixed(1) });
        }
        W.schoolZoneMat = decMat;
      }
    }
    W.schoolZone = schoolZone;
    // ---------- 연석 + 보도블록 인도 ----------
    {
      // 도로 세그먼트별 인도/연석 쿼드 (교차로·건물에 겹치는 구간은 건너뜀)
      for (const r of driveRoads) {
        if (r.bridge) continue;
        const swW = sideWidthOf(r.hw); if (swW <= 0) continue;
        const ry = roadYOf(r), topY = ry + CURB_H;
        const edgeOff = r.w / 2 + CURB_W;      // 연석 상면 안쪽(차도 쪽)
        const swOuter = edgeOff + swW;
        for (const sgn of [1, -1]) {
          // offsetPolyline(off) → +off 는 좌측( [dz,-dx] ). sgn=1: 좌측, -1: 우측
          const line = offsetPolyline(r.pts, sgn * edgeOff);
          // 외곽 법선 방향: 진행 방향 기준 좌측 offset이면 바깥은 +L 노멀
          for (let i = 0; i < r.pts.length - 1; i++) {
            const a = line[i], b = line[i + 1];
            const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]); if (segLen < 0.4) continue;
            const ux = (b[0] - a[0]) / segLen, uz = (b[1] - a[1]) / segLen;
            const nx = uz * sgn, nz = -ux * sgn; // 바깥(인도 쪽) 법선
            // 2m 간격 상태 샘플 → free 런(run) 추출
            const step = 2.0, n = Math.max(1, Math.ceil(segLen / step));
            let runStart = -1;
            const flush = (t0, t1) => {
              if (t1 - t0 < 0.3) return;
              const A = [a[0] + ux * t0, a[1] + uz * t0], B = [a[0] + ux * t1, a[1] + uz * t1];
              const A1 = [A[0] + nx * CURB_W, A[1] + nz * CURB_W], B1 = [B[0] + nx * CURB_W, B[1] + nz * CURB_W];
              const A2 = [A[0] + nx * (CURB_W + swW), A[1] + nz * (CURB_W + swW)], B2 = [B[0] + nx * (CURB_W + swW), B[1] + nz * (CURB_W + swW)];
              // 연석 차도 쪽 면 (법선 = -바깥)
              curbB.quad([A[0], ry - 0.02, A[1]], [B[0], ry - 0.02, B[1]], [B[0], topY, B[1]], [A[0], topY, A[1]], [-nx, 0, -nz],
                [[0, 0], [t1 - t0, 0], [t1 - t0, 0.2], [0, 0.2]], COL.curb);
              // 연석 상면
              curbB.quad([A[0], topY, A[1]], [B[0], topY, B[1]], [B1[0], topY, B1[1]], [A1[0], topY, A1[1]], [0, 1, 0],
                [[0, 0], [t1 - t0, 0], [t1 - t0, 0.2], [0, 0.2]], COL.curb);
              // 보도블록 상면
              const t2 = 2.4;
              swTopB.quad([A1[0], topY, A1[1]], [B1[0], topY, B1[1]], [B2[0], topY, B2[1]], [A2[0], topY, A2[1]], [0, 1, 0],
                [[0, t0 / t2], [0, t1 / t2], [swW / t2, t1 / t2], [swW / t2, t0 / t2]], C('#ffffff'));
              // 인도 바깥 쪽면(지면→상면)
              curbB.quad([B2[0], 0.02, B2[1]], [A2[0], 0.02, A2[1]], [A2[0], topY, A2[1]], [B2[0], topY, B2[1]], [nx, 0, nz],
                [[0, 0], [t1 - t0, 0], [t1 - t0, 0.15], [0, 0.15]], COL.sw);
            };
            for (let k = 0; k < n; k++) {
              const t0 = k * step, t1 = Math.min(segLen, (k + 1) * step), tm = (t0 + t1) / 2;
              const mx = a[0] + ux * tm + nx * (CURB_W + swW * 0.5), mz = a[1] + uz * tm + nz * (CURB_W + swW * 0.5);
              const otherRoad = roadGapAt(mx, mz, r.id, 1).gap < 0.6;
              const insideBld = inBuilding(mx, mz, 0.2);
              const blocked = otherRoad || insideBld || inUnderpassCut(mx, mz);
              if (!blocked && runStart < 0) runStart = t0;
              if (blocked && runStart >= 0) { flush(runStart, t0); runStart = -1; }
            }
            if (runStart >= 0) flush(runStart, segLen);
          }
        }
      }
    }
    // 도로/차선/인도/연석 메시
    {
      const rm = new THREE.Mesh(roadB.toGeometry(), mats.asphalt); rm.receiveShadow = true; gRoads.add(rm); W.roadMesh = rm;
      const lm = new THREE.Mesh(lineB.toGeometry(), mats.lines); lm.receiveShadow = false; lm.renderOrder = 1; gRoads.add(lm); W.lineMesh = lm;
      if (crossB.pos.length) { const xm = new THREE.Mesh(crossB.toGeometry(), mats.cross); xm.receiveShadow = false; xm.renderOrder = 2; xm.name = 'crosswalks'; gRoads.add(xm); W.crossMesh = xm; W.crosswalkCount = crossB.pos.length / 4; }
      const cm = new THREE.Mesh(curbB.toGeometry(), mats.curb); cm.receiveShadow = true; cm.castShadow = true; gRoads.add(cm);
      const sm = new THREE.Mesh(swTopB.toGeometry(), mats.sidewalk); sm.receiveShadow = true; gRoads.add(sm);
    }
    // ---------- 4) 건물 + 간판 ----------
    const B = {
      wall: new Builder(), brick: new Builder(), window: new Builder(), lit: new Builder(), frame: new Builder(),
      awning: new Builder(), roof: new Builder(), detail: new Builder(), signFrame: new Builder(), ledge: new Builder(),
    };
    const signList = [];          // 검증용: 모든 간판(가로/세로/라벨)
    const hSignReqs = [], vSignReqs = [], labelReqs = [];
    W.buildingInfo = { styles: {}, audited: 0 };

    // (절차적 POI 매핑 제거 → 실제 상호는 data/jungsan_real_signs.js의 좌표를 건물 폴리곤에 직접 배정)

    // 건물별 정의(스타일·정면 모서리·간판 텍스트)
    // 미션 경로(정문→CP1..CP5→정문)까지 거리 — 간판 밀집 우선순위용
    const routeLine = [];
    routeLine.push([DATA.route.start.x, DATA.route.start.z]);
    for (const c of DATA.route.checkpoints) routeLine.push([c.x, c.z]);
    routeLine.push([DATA.route.finish.x, DATA.route.finish.z]);
    function distToSeg2D(x, z, ax, az, bx, bz) {
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1);
      return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    }
    function distToRoute(x, z) {
      let best = 1e9;
      for (let i = 0; i < routeLine.length - 1; i++) best = Math.min(best, distToSeg2D(x, z, routeLine[i][0], routeLine[i][1], routeLine[i + 1][0], routeLine[i + 1][1]));
      return best;
    }
    const gatePos = DATA.school.gate;
    const defs = DATA.buildings.map((b, bi) => {
      const pts = b.pts; if (!pts || pts.length < 3) return null;
      const E = polyEdges(pts);
      const rng = mulberry((b.id % 2147483647) + 17);
      const name = (b.name || '').trim();
      const isDong = /\d+\s*동$/.test(name);
      const h = b.h || 8;
      // 스타일 분류
      let style;
      if (b.school) style = 'school';
      else if (b.kind === 'apartments') style = 'apartment';
      else if (b.kind === 'kindergarten' || b.kind === 'school') style = 'school';
      else if (b.kind === 'commercial' || b.kind === 'public') style = 'commercial';
      else if (b.kind === 'house') style = 'house';
      else if (b.kind === 'industrial' || b.kind === 'greenhouse') style = 'industrial';
      else if (b.kind === 'yes') {
        if (/빌라|주택|맨션|타운|하이츠/.test(name) || isDong) style = h >= 20 ? 'apartment' : 'house';
        else if (h >= 28) style = 'apartment';
        else if (h >= 12 || name) style = 'commercial';
        else style = 'house';
      } else style = h >= 20 ? 'apartment' : 'house';
      // 정면(도로 최근접) 모서리
      let front = null, gap = 1e9, frontRoad = null;
      for (const e of E.edges) {
        if (e.len < 2.2) continue;
        for (const t of [0.18, 0.5, 0.82]) {
          const px = e.a[0] + e.tx * e.len * t + e.nx * 0.4, pz = e.a[1] + e.tz * e.len * t + e.nz * 0.4;
          const g = roadGapAt(px, pz, undefined, 1);
          if (g.gap < gap) { gap = g.gap; front = e; frontRoad = g; }
        }
      }
      const cen = E.cen;
      const distC = Math.hypot(cen[0], cen[1]);
      const routeDist = distToRoute(cen[0], cen[1]);
      const gateDist = Math.hypot(cen[0] - gatePos[0], cen[1] - gatePos[1]);
      const prio = Math.min(routeDist, gateDist * 0.85) + Math.max(0, gap) * 3;
      return { b, bi, pts, E, style, h, name, isDong, rng, front, gap, road: frontRoad, cen, distC, routeDist, gateDist, prio };
    });

    // ---------- 실제 상호(간판) 배정 — 절차 생성 상호 없음 ----------
    // 소스 우선순위: window.V7_REAL_SIGNS_DATA(v7 통합 실측) → window.__JUNGSAN_REAL_SIGNS__(v4/v5 원본)
    const signSrc0 = resolveSignSource();
    let REAL_SIGN_DATA = signSrc0.places;
    let REAL_APT_DATA = signSrc0.apartments;
    const realSignMeta = { source: REAL_SIGN_DATA.length, attached: 0, skipped: 0, buildings: 0, floorSigns: 0, petPlaces: 0, sourceKind: signSrc0.kind, dataVersion: signSrc0.version || '' };
    W.realSignMeta = realSignMeta;
    W.petSpots = [];

    function polyDistInside(x, z, pts) {
      let inside = pointInPoly(x, z, pts), best = 1e9;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const ax = pts[j][0], az = pts[j][1], bx = pts[i][0], bz = pts[i][1];
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9;
        const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1);
        const dd = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
        if (dd < best) best = dd;
      }
      return { d: inside ? 0 : best, inside };
    }
    function segDistT(x, z, e) {
      const dx = e.c[0] - e.a[0], dz = e.c[1] - e.a[1], l2 = dx * dx + dz * dz || 1e-9;
      const t = clamp(((x - e.a[0]) * dx + (z - e.a[1]) * dz) / l2, 0, 1);
      return { d: Math.hypot(x - (e.a[0] + dx * t), z - (e.a[1] + dz * t)), t };
    }
    const bldBoxes = defs.map(D => D ? bboxOf(D.pts) : null);

    // 건물별 간판 슬롯 배치 (가로형: 도로를 바라보는 실제 입면, 층수 미상/1층 y=3.95, 2~4층+는 층수 높이로 상향)
    function layoutSigns(places, apts) {
      realSignMeta.source = places.length; realSignMeta.attached = 0; realSignMeta.skipped = 0; realSignMeta.buildings = 0; realSignMeta.floorSigns = 0; realSignMeta.petPlaces = 0;
      const attached = new Map();
      for (const p of places) {
        if (!p || !p.name || !isFinite(p.x) || !isFinite(p.z)) { realSignMeta.skipped++; continue; }
        let best = null, bestNonSchool = null;
        for (let bi = 0; bi < defs.length; bi++) {
          const D = defs[bi]; if (!D) continue;
          const bb = bldBoxes[bi];
          if (p.x < bb[0] - 85 || p.x > bb[1] + 85 || p.z < bb[2] - 85 || p.z > bb[3] + 85) continue;
          const r = polyDistInside(p.x, p.z, D.pts);
          if (!best || r.d < best.d) best = { bi, d: r.d, inside: r.inside };
          if (D.style !== 'school' && (!bestNonSchool || r.d < bestNonSchool.d)) bestNonSchool = { bi, d: r.d, inside: r.inside };
        }
        const pick = (bestNonSchool && bestNonSchool.d <= 80) ? bestNonSchool : null;
        if (pick) {
          if (!attached.has(pick.bi)) attached.set(pick.bi, []);
          const fl = parseFloorNumber(p);
          const isPet = !!((p.pet && p.pet.is_pet === true) || p.is_pet === true);
          attached.get(pick.bi).push({ name: p.name, style: p.style || styleFromName(p.name), sub: p.sub || '', kind: p.kind, short: p.short || '', x: p.x, z: p.z, id: p.id, real: true, floor: fl, pet: isPet, petSubtype: (p.pet && p.pet.subtype) || '' });
          if (isPet) realSignMeta.petPlaces++;
        } else realSignMeta.skipped++;
      }
      // 펫숍 실측 좌표(펫 스팟/스폰서 슬롯/말풍선 강조용 메타데이터)
      W.petSpots = places.filter(p => p && p.pet && p.pet.is_pet === true && isFinite(p.x) && isFinite(p.z)).map(p => ({ id: p.id, name: p.name, x: p.x, z: p.z, subtype: (p.pet && p.pet.subtype) || '', floor: parseFloorNumber(p) }));

      // 건물별 간판 슬롯 배치 (가로형: 도로를 바라보는 실제 입면, 겹침 없음)
      for (const D of defs) {
        if (!D) continue;
        D.signSlots = []; D.vsign = null; D.dongLabel = null; D.complexLabel = null;
        // 동 번호 라벨 (아파트 — OSM 실제 동번호만)
        if (D.isDong && D.front && D.h >= 8 && D.front.len >= 4) D.dongLabel = { text: D.name.replace(/\s+/g, ''), style: 'dong' };
        if (D.style === 'industrial' || D.style === 'school') continue; // 학교·공장은 간판 별도
        if (D.h < 5.0) continue;
        const items = [];
        if (D.name && !D.isDong) {
          const st = /빌라|주택|맨션|타운|하이츠/.test(D.name) ? 'building' : styleFromName(D.name);
          items.push({ name: D.name, style: st, sub: '', kind: 'named', short: '' });
        }
        for (const p of (attached.get(D.bi) || [])) {
          if (p.name === D.name) continue;
          if (items.some(it => it.name === p.name)) continue;
          items.push(p);
        }
        if (!items.length) continue;
        // 입면 후보: 도로 경계까지 12m 이내(도로를 바라보는 면) 우선, 길이 2.6m 이상
        const fac = [];
        for (const e of D.E.edges) {
          if (e.len < 2.0) continue;
          const g = roadGapAt(e.mx + e.nx * 0.6, e.mz + e.nz * 0.6, undefined, 1);
          fac.push({ e, gap: g.gap });
        }
        fac.sort((a, b) => a.gap - b.gap);
        let usable = fac.filter(f => f.e.len >= 2.6 && f.gap <= 12.0).slice(0, 4);
        let minW = 2.0;
        const capOf = (list, mw) => list.reduce((s, f) => s + Math.max(1, Math.floor((f.e.len - 0.4) / (mw + 0.15))), 0);
        if (capOf(usable, minW) < items.length) { minW = 1.5; if (capOf(usable, minW) < items.length) usable = fac.slice(0, 6); }
        if (!usable.length) continue;
        const capEach = usable.map(f => Math.max(1, Math.floor((f.e.len - 0.4) / (minW + 0.15))));
        const buckets = usable.map(() => []);
        for (const it of items) {
          const ord = usable.map((f, i) => { const st = segDistT(it.x, it.z, f.e); return { i, d: st.d, t: st.t }; }).sort((a, b) => a.d - b.d);
          let placed = false;
          for (const o of ord) {
            if (buckets[o.i].length < capEach[o.i]) { buckets[o.i].push({ it, t: o.t }); placed = true; break; }
          }
          if (!placed) buckets[ord[0].i].push({ it, t: ord[0].t }); // 용량 초과 시 가장 가까운 입면에 추가(폭을 줄여 겹침 방지)
        }
        for (let i = 0; i < usable.length; i++) {
          const list = buckets[i]; if (!list.length) continue;
          const e = usable[i].e;
          list.sort((a, b) => a.t - b.t);
          const n = list.length;
          const segW = (e.len - 0.4) / n;
          const w = clamp(segW - 0.18, 1.25, 6.2);
          for (let k = 0; k < n; k++) {
            const sC = 0.2 + segW * (k + 0.5);
            D.signSlots.push({ item: list[k].it, edge: e, sC, w });
          }
          realSignMeta.attached += list.filter(x => x.it.real === true).length;
        }
        realSignMeta.buildings++;
        // 돌출 세로 간판 후보: 실제 상호의 업종 라벨(또는 이름 앞 3글자)
        if (D.gap <= 7.0 && D.h >= 8 && D.signSlots.length) {
          const first = D.signSlots[0].item;
          let vt = first.short || '';
          if (!vt) vt = Array.from(first.name).slice(0, 3).join('');
          vt = Array.from(vt).slice(0, 4).join('');
          if (vt.length >= 1) {
            const ve = D.signSlots[0].edge;
            const vsC = (hashF(D.b.id * 0.37) < 0.5) ? Math.min(0.55, ve.len * 0.18) : Math.max(ve.len - 0.55, ve.len * 0.82);
            D.vsign = { text: vt, style: first.style, edge: ve, sC: vsC };
          }
        }
      }
      // 세로 돌출 간판: 우선순위 상위 96개만 유지 / 동 번호 라벨: 반경 430m 내만
      {
        const vc = defs.filter(D => D && D.vsign);
        vc.sort((a, b) => a.prio - b.prio);
        vc.forEach((D, i) => { if (i >= 96) D.vsign = null; });
        for (const D of defs) { if (D && D.dongLabel && D.distC > 430) D.dongLabel = null; }
      }
      // 아파트 단지명(실측: OSM landuse + Kakao/Google) → 단지 내 아파트 동 하나에 단지명 라벨
      {
        const taken = new Set();
        for (const a of apts) {
          if (!a || !isFinite(a.x) || !isFinite(a.z)) continue;
          let best = null;
          for (const D of defs) {
            if (!D || taken.has(D.bi)) continue;
            if (D.style !== 'apartment' && !D.isDong) continue;
            if (!D.front || D.front.len < 4 || D.h < 10) continue;
            const d = Math.hypot(D.cen[0] - a.x, D.cen[1] - a.z);
            if (d < 150 && (!best || d < best.d)) best = { D, d };
          }
          if (best) { best.D.complexLabel = { text: a.name, style: 'building' }; taken.add(best.D.bi); }
        }
      }
    }
    layoutSigns(REAL_SIGN_DATA, REAL_APT_DATA);
    // 건물 지오메트리 + 간판 요청 생성
    const colorVariants = {};
    function pick(pal, rng) { return C(pal[Math.floor(rng() * pal.length)]); }
    function shade(col, f) { return new THREE.Color(col.r * f, col.g * f, col.b * f); }

    function addWindow(Bk, e, s0, s1, y0, y1, frameCol, lit, litBright, isStore, rng) {
      // 창틀(바깥) 쿼드 + 유리/불 쿼드
      wallQuad(Bk.frame, e, s0 - 0.11, s1 + 0.11, y0 - 0.11, y1 + 0.11, 0.018, frameCol, 2);
      if (lit) {
        const b = litBright;
        wallQuad(Bk.lit, e, s0, s1, y0, y1, 0.05, new THREE.Color(b, b * (0.88 + rng() * 0.08), b * (0.66 + rng() * 0.14)), 1);
      } else {
        const v = 0.74 + rng() * 0.3;
        wallQuad(Bk.window, e, s0, s1, y0, y1, 0.05, new THREE.Color(v * (0.92 + rng() * 0.1), v * (0.96 + rng() * 0.08), v), 1);
      }
      // 창살(가로 중간) — 넓은 창만
      if (s1 - s0 > 1.5) wallQuad(Bk.frame, e, s0, s1, (y0 + y1) / 2 - 0.035, (y0 + y1) / 2 + 0.035, 0.045, frameCol, 1);
    }
    function addParapet(wallB, roofB, e, h, colWall, colRoof, ph) {
      const phh = ph || 0.75;
      wallQuad(wallB, e, 0, e.len, h, h + phh, 0.02, shade(colWall, 0.94), 3, (e.a[0] + e.a[1]) % 3);
      flatQuad(roofB, e, 0, e.len, 0.02, -0.22, h + phh, shade(colRoof, 0.82), 3);
    }
    function addFloorBand(wallB, e, y, colB) { wallQuad(wallB, e, 0, e.len, y - 0.075, y + 0.075, 0.018, colB, 3, (e.a[0] + e.a[1]) % 3); }
    function addAwning(Bk, e, s0, s1, yTop, out, th, col) {
      // 깔끔한 직사각형 차양: 납작한 박스(윗면·아랫면·앞면·양끝면 모두 사각형 — 삼각형/꺾인 면 없음)
      const P = (s, y, off) => wallPoint(e, s, y, off);
      const inOff = 0.04, yBot = yTop - th;
      const nTop = [0, 1, 0], nBot = [0, -1, 0], nFront = [e.nx, 0, e.nz];
      // 윗면
      Bk.quad(P(s0, yTop, inOff), P(s1, yTop, inOff), P(s1, yTop, out), P(s0, yTop, out), nTop, null, col);
      // 아랫면(그늘)
      Bk.quad(P(s0, yBot, inOff), P(s1, yBot, inOff), P(s1, yBot, out), P(s0, yBot, out), nBot, null, shade(col, 0.62));
      // 앞면(파사드 밴드)
      Bk.quad(P(s0, yBot, out), P(s1, yBot, out), P(s1, yTop, out), P(s0, yTop, out), nFront, null, shade(col, 0.92));
      // 양 끝면(사각 캡)
      Bk.quad(P(s0, yBot, inOff), P(s0, yTop, inOff), P(s0, yTop, out), P(s0, yBot, out), [-e.tx, 0, -e.tz], null, shade(col, 0.78));
      Bk.quad(P(s1, yBot, inOff), P(s1, yTop, inOff), P(s1, yTop, out), P(s1, yBot, out), [e.tx, 0, e.tz], null, shade(col, 0.78));
    }
    function addBoxItem(center, t, n, w, h, d, col) { addBoxTN(B.detail, center[0], center[1], center[2], t, n, w, h, d, col); }

    for (const D of defs) {
      if (!D) continue;
      const { b, bi, pts, E, style, h, rng, front, gap, cen, distC } = D;
      const edges = E.edges;
      W.buildingInfo.styles[style] = (W.buildingInfo.styles[style] || 0) + 1;
      W.buildingInfo.audited++;

      // ----- 공통 벽체
      let wallCol, brickCol = null, roofCol, accentCol = null;
      if (style === 'commercial') { wallCol = pick(PAL.commercial, rng); roofCol = pick(PAL.roofFlat, rng); }
      else if (style === 'apartment') { wallCol = pick(PAL.apartment, rng); roofCol = pick(PAL.roofFlat, rng); accentCol = pick(PAL.accent, rng); }
      else if (style === 'house') { wallCol = pick(PAL.house, rng); roofCol = pick(PAL.houseRoof, rng); }
      else if (style === 'school') { wallCol = pick(PAL.school, rng); roofCol = pick(PAL.roofFlat, rng); accentCol = C('#e07a3f'); }
      else { wallCol = pick(PAL.industrial, rng); roofCol = pick(PAL.roofFlat, rng); }
      const useBrick = style === 'house' && rng() < 0.62;
      const wallB = useBrick ? B.brick : B.wall;
      const uvS = useBrick ? 2.0 : 3.0;
      for (const e of edges) wallQuad(wallB, e, 0, e.len, 0, h, 0, wallCol, uvS, 0);

      // ----- 지붕판 (평지붕)
      const flatRoof = style === 'commercial' || style === 'apartment' || style === 'school' || style === 'industrial';
      if (flatRoof) {
        const contour = pts.map(p => new THREE.Vector2(p[0], p[1]));
        let faces = []; try { faces = THREE.ShapeUtils.triangulateShape(contour, []); } catch (e) { faces = []; }
        for (const f of faces) {
          const p1 = [pts[f[0]][0], h + 0.02, pts[f[0]][1]], p2 = [pts[f[1]][0], h + 0.02, pts[f[1]][1]], p3 = [pts[f[2]][0], h + 0.02, pts[f[2]][1]];
          B.roof.triFace(p1, p2, p3, [0, 1, 0], [[p1[0] / 4, p1[2] / 4], [p2[0] / 4, p2[2] / 4], [p3[0] / 4, p3[2] / 4]], roofCol);
        }
        for (const e of edges) addParapet(B.wall, B.roof, e, h, wallCol, roofCol, style === 'apartment' ? 0.95 : 0.72);
      }

      if (style === 'commercial') {
        // ---------- 근린 상가: 1층 통유리 쇼윈도 + 어닝 + 2~4층 창문 + 옥탑
        if (front && front.len >= 3.0) {
          const fe = front;
          const bays = Math.max(1, Math.min(4, Math.floor(fe.len / 4.4)));
          const bw = fe.len / bays;
          for (let k = 0; k < bays; k++) {
            const s0 = k * bw + 0.32, s1 = (k + 1) * bw - 0.32; if (s1 - s0 < 1.1) continue;
            const darkBase = shade(wallCol, 0.62);
            wallQuad(B.wall, fe, k * bw + 0.12, (k + 1) * bw - 0.12, 0.02, 0.42, 0.03, darkBase, 3);
            const open = rng() < 0.84;
            const frameCol = C(rng() < 0.55 ? '#383d44' : '#e8e5de');
            const nm = Math.max(2, Math.round((s1 - s0) / 1.3));
            for (let m = 0; m < nm; m++) {
              const ps0 = s0 + (s1 - s0) * m / nm + 0.015, ps1 = s0 + (s1 - s0) * (m + 1) / nm - 0.015;
              // 유리 패널마다 밝기 변주: 열린 가게는 밝은 온기, 닫힌 칸/창고 칸은 어둡게
              const paneOpen = open && (m === 0 || rng() < 0.82);
              const bright = paneOpen ? (0.58 + rng() * 0.42) : (0.2 + rng() * 0.12);
              const pc = new THREE.Color(bright, bright * (0.84 + rng() * 0.12), bright * (0.58 + rng() * 0.18));
              wallQuad(B.lit, fe, ps0, ps1, 0.42, 2.70, 0.035 + m * 0.0015, pc, 1);
            }
            wallQuad(B.frame, fe, s0 - 0.06, s1 + 0.06, 2.70, 2.84, 0.046, frameCol, 1);
            wallQuad(B.frame, fe, s0 - 0.06, s1 + 0.06, 0.36, 0.44, 0.046, frameCol, 1);
            for (let m = 0; m <= nm; m++) { const sm = s0 + (s1 - s0) * m / nm; wallQuad(B.frame, fe, sm - 0.045, sm + 0.045, 0.42, 2.70, 0.048, frameCol, 1); }
            // 어닝(차양)
            if (rng() < 0.74) {
              const awnCol = C(['#b23a3a', '#2f6b4f', '#26456e', '#7a3b2e', '#c79a3a', '#3d3f44', '#a85a7a', '#2e5f7a'][Math.floor(rng() * 8)]);
              addAwning(B.awning, fe, k * bw + 0.15, (k + 1) * bw - 0.15, 3.08, 1.02, 0.22, awnCol);
            }
          }
        }
        // 2층~ 창문 + 층간 띠
        const floorH = 3.1, startF = 4.5;
        const nF = Math.max(0, Math.floor((h - startF - 0.6) / floorH));
        for (let f = 0; f < nF; f++) {
          const yb = startF + f * floorH, wy0 = yb + 0.95, wy1 = wy0 + 1.45;
          for (const e of edges) {
            addFloorBand(B.wall, e, yb + 0.06, shade(wallCol, 0.86));
            const sp = 2.7, margin = 0.9, b0 = Math.max(0, (e.len - 2 * margin) / sp);
            const nb = Math.floor((e.len - 2 * margin) / sp);
            for (let k = 0; k < nb; k++) {
              const cs = margin + (e.len - 2 * margin) * (k + 0.5) / nb;
              const wW = Math.min(1.5, (e.len - 2 * margin) / nb - 0.55); if (wW < 0.7) continue;
              const lit = rng() < 0.26;
              addWindow(B, e, cs - wW / 2, cs + wW / 2, wy0, wy1, C(rng() < 0.6 ? '#e6e2d9' : '#3d4249'), lit, 0.62 + rng() * 0.38, false, rng);
              if (rng() < 0.14) { // 실외기
                const acT = [e.tx, e.tz], acN = [e.nx, e.nz];
                const pc = wallPoint(e, cs + wW / 2 + 0.35, wy0 + 0.1, 0.24);
                addBoxItem([pc[0], pc[1], pc[2]], acT, acN, 0.72, 0.5, 0.3, C('#cfd2d4'));
              }
            }
          }
        }
        // 옥상: HVAC / 물탱크
        if (h < 40) {
          const dummyE = { a: [cen[0], cen[1]], tx: [1, 0], tz: [0, 1], nx: [0, 0], nz: [0, 0] };
          // 지붕 위 장비(건물 로컬 축: 첫 모서리 방향)
          const baseE = edges[0]; const t = [baseE.tx, baseE.tz], n = [baseE.nx, baseE.nz];
          const nItem = 1 + Math.floor(rng() * 2);
          for (let k = 0; k < nItem; k++) {
            const ox = (rng() - 0.5) * Math.min(3, (bboxOf(pts)[1] - bboxOf(pts)[0]) * 0.3);
            const oz = (rng() - 0.5) * Math.min(3, (bboxOf(pts)[3] - bboxOf(pts)[2]) * 0.3);
            if (rng() < 0.45) addCyl(B.detail, cen[0] + ox, h + 0.02, cen[1] + oz, 0.95, 0.95, 1.8, 10, C(rng() < 0.5 ? '#d9bc55' : '#cdd3d8'));
            else addBoxItem([cen[0] + ox, h + 0.5, cen[1] + oz], t, n, 1.7, 1.0, 1.1, C('#b7bcc0'));
          }
        }
      } else if (style === 'apartment') {
        // ---------- 아파트/공동주택: 발코니 창 리듬 + 층별 라인 + 포인트 색 + 옥탑/물탱크 + 동 번호
        const floorH = h / Math.max(1, Math.round(h / 2.95));
        const nF = Math.max(1, Math.round(h / 2.95));
        const detailed = distC < 330;
        // 세로 포인트 색 띠 (정면 모서리 양끝)
        if (front && accentCol && front.len > 5) {
          for (const s0 of [0.7, front.len - 1.55]) wallQuad(B.wall, front, s0, s0 + 0.85, 0.3, h, 0.03, accentCol, 3, 0);
        }
        for (let f = 0; f < nF; f++) {
          const yb = f * floorH;
          const wy0 = yb + 1.02, wy1 = wy0 + 1.62;
          for (const e of edges) {
            addFloorBand(B.wall, e, yb, shade(wallCol, 0.86));
            if (detailed) {
              const sp = 3.75, margin = 1.0;
              const nb = Math.floor((e.len - 2 * margin) / sp);
              for (let k = 0; k < nb; k++) {
                const cs = margin + (e.len - 2 * margin) * (k + 0.5) / nb;
                const wW = Math.min(2.6, (e.len - 2 * margin) / nb - 0.8); if (wW < 1.0) continue;
                const lit = rng() < 0.34;
                addWindow(B, e, cs - wW / 2, cs + wW / 2, wy0, wy1, C('#eceae4'), lit, 0.62 + rng() * 0.38, false, rng);
                // 발코니 난간(창 아래 밝은 띠)
                wallQuad(B.wall, e, cs - wW / 2 - 0.12, cs + wW / 2 + 0.12, wy0 - 0.42, wy0 - 0.06, 0.05, shade(wallCol, 1.06), 3, 0);
              }
            } else {
              // 원거리: 가로 띠창 + 일부 점등
              const s0 = 0.8, s1 = e.len - 0.8; if (s1 - s0 < 1.5) continue;
              const v = 0.8;
              wallQuad(B.window, e, s0, s1, wy0, wy0 + 1.25, 0.036, new THREE.Color(v, v, v), 1);
              const seg = Math.max(1, Math.floor((s1 - s0) / 3.2));
              for (let k = 0; k < seg; k++) {
                if (rng() < 0.34) {
                  const a0 = s0 + (s1 - s0) * k / seg + 0.2, a1 = s0 + (s1 - s0) * (k + 1) / seg - 0.2;
                  const b = 0.62 + rng() * 0.38;
                  wallQuad(B.lit, e, a0, a1, wy0, wy0 + 1.25, 0.04, new THREE.Color(b, b * 0.9, b * 0.7), 1);
                }
              }
            }
          }
        }
        // 옥탑(계단실) + 물탱크
        {
          const baseE = edges[0]; const t = [baseE.tx, baseE.tz], n = [baseE.nx, baseE.nz];
          const [minX, maxX, minZ, maxZ] = bboxOf(pts);
          const bw = Math.min(3.6, (maxX - minX) * 0.32), bd = Math.min(2.8, (maxZ - minZ) * 0.32);
          addBoxItem([cen[0], h + 1.25, cen[1]], t, n, bw, 2.5, bd, shade(wallCol, 0.96));
          addCyl(B.detail, cen[0] + bw * 0.7, h + 0.02, cen[1] + bd * 0.6, 1.05, 1.05, 2.1, 10, C(rng() < 0.5 ? '#d9bc55' : '#cfd5da'));
        }
      } else if (style === 'house') {
        // ---------- 단독/빌라: 벽돌 외벽 + 작은 창 + 경사 지붕(힙 루프) + 현관문
        const nF = Math.max(1, Math.min(3, Math.floor(h / 3.0)));
        const fH = h / nF;
        for (let f = 0; f < nF; f++) {
          const yb = f * fH, wy0 = yb + 0.95, wy1 = wy0 + 1.25;
          if (f > 0) for (const e of edges) addFloorBand(B.wall, e, yb, shade(wallCol, 0.85));
          for (const e of edges) {
            const sp = 3.0, margin = 0.9;
            const nb = Math.floor((e.len - 2 * margin) / sp);
            for (let k = 0; k < nb; k++) {
              const cs = margin + (e.len - 2 * margin) * (k + 0.5) / nb;
              const wW = Math.min(1.3, (e.len - 2 * margin) / nb - 0.7); if (wW < 0.7) continue;
              const lit = rng() < 0.3;
              addWindow(B, e, cs - wW / 2, cs + wW / 2, wy0, wy1, C('#efede8'), lit, 0.55 + rng() * 0.4, false, rng);
            }
          }
        }
        // 1층: 간판이 있으면 작은 동네 상가(쇼윈도+어닝), 없으면 현관문
        {
          const sf = (D.signSlots && D.signSlots.length) ? D.signSlots[0].edge : front;
          if (sf && sf.len > 2.5) {
            if (D.signSlots && D.signSlots.length) {
              const s0 = Math.max(0.45, sf.len * 0.15), s1 = Math.min(sf.len - 0.45, sf.len * 0.85);
              if (s1 - s0 > 1.6) {
                const b1 = 0.66 + rng() * 0.3;
                wallQuad(B.lit, sf, s0, s1, 0.42, 2.6, 0.035, new THREE.Color(b1, b1 * 0.88, b1 * 0.66), 1);
                const fc = C('#e8e5de');
                wallQuad(B.frame, sf, s0 - 0.06, s1 + 0.06, 2.6, 2.72, 0.046, fc, 1);
                wallQuad(B.frame, sf, s0 - 0.06, s1 + 0.06, 0.36, 0.44, 0.046, fc, 1);
                const nm = Math.max(1, Math.round((s1 - s0) / 1.5));
                for (let m = 0; m <= nm; m++) { const sm = s0 + (s1 - s0) * m / nm; wallQuad(B.frame, sf, sm - 0.04, sm + 0.04, 0.42, 2.6, 0.046, fc, 1); }
                const awCol = C(['#b23a3a', '#2f6b4f', '#26456e', '#7a3b2e', '#c79a3a', '#3d3f44'][Math.floor(rng() * 6)]);
                addAwning(B.awning, sf, s0 - 0.1, s1 + 0.1, 3.04, 0.95, 0.20, awCol);
              }
            } else {
              const s0 = Math.min(sf.len * 0.35, 1.2), s1 = s0 + 1.0;
              wallQuad(B.frame, sf, s0 - 0.08, s1 + 0.08, 0.0, 2.25, 0.03, C('#d8d4cc'), 1);
              wallQuad(B.frame, sf, s0, s1, 0.06, 2.15, 0.042, C(rng() < 0.5 ? '#4a3326' : '#33424e'), 1);
            }
          }
        }
        // 힙 루프
        {
          const [minX, maxX, minZ, maxZ] = bboxOf(pts);
          const small = Math.min(maxX - minX, maxZ - minZ);
          const rh = clamp(1.1 + small * 0.14, 1.2, 3.4);
          const apex = [cen[0], h + rh, cen[1]];
          for (const e of edges) {
            const o0 = [e.a[0] + e.nx * 0.38, h, e.a[1] + e.nz * 0.38], o1 = [e.c[0] + e.nx * 0.38, h, e.c[1] + e.nz * 0.38];
            const ax = o1[0] - o0[0], ay = o1[1] - o0[1], az = o1[2] - o0[2];
            const bx = apex[0] - o0[0], by = apex[1] - o0[1], bz = apex[2] - o0[2];
            let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
            if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
            const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
            B.roof.triFace(o0, o1, apex, [nx, ny, nz], [[o0[0] / 4, o0[2] / 4 + o0[1] / 4], [o1[0] / 4, o1[2] / 4 + o1[1] / 4], [apex[0] / 4, apex[2] / 4 + apex[1] / 4]], roofCol);
          }
          // 처마 밑면(간단히 어두운 띠)
        }
      } else if (style === 'school') {
        // ---------- 학교/유치원: 크림·벽돌 + 넓은 교실 창 리듬 + 포인트 밴드
        const floorH = 3.3, nF = Math.max(1, Math.round(h / floorH)), fH = h / nF;
        for (let f = 0; f < nF; f++) {
          const yb = f * fH, wy0 = yb + 1.0, wy1 = wy0 + 1.7;
          for (const e of edges) {
            addFloorBand(B.wall, e, yb + 0.02, shade(wallCol, 0.84));
            if (f === 0) continue;
            const sp = 3.6, margin = 1.1;
            const nb = Math.floor((e.len - 2 * margin) / sp);
            for (let k = 0; k < nb; k++) {
              const cs = margin + (e.len - 2 * margin) * (k + 0.5) / nb;
              const wW = Math.min(2.6, (e.len - 2 * margin) / nb - 0.9); if (wW < 1.2) continue;
              addWindow(B, e, cs - wW / 2, cs + wW / 2, wy0, wy1, C('#f2efe8'), rng() < 0.25, 0.6 + rng() * 0.35, false, rng);
            }
          }
          // 주황 포인트 밴드(지면 1층 상단)
          if (f === 0 && accentCol) for (const e of edges) wallQuad(B.wall, e, 0, e.len, fH - 0.38, fH - 0.16, 0.03, accentCol, 3, 0);
        }
      } else {
        // ---------- 산업/창고: 골판지 줄무늬 + 상단 띠창 + 큰 롤러 도어
        for (const e of edges) {
          for (let s = 0; s < e.len; s += 1.4) wallQuad(B.wall, e, s, s + 0.14, 0, h, 0.012, shade(wallCol, 0.82), 3, 0);
          if (h > 5) wallQuad(B.window, e, 0.6, Math.max(1.4, e.len - 0.6), h - 2.0, h - 1.2, 0.035, C('#b8c6d2'), 1);
        }
        if (front && front.len > 4) {
          const s0 = front.len * 0.3, s1 = Math.min(front.len - 0.4, s0 + 3.2);
          wallQuad(B.frame, front, s0, s1, 0.02, 3.4, 0.035, C('#8d959c'), 1);
        }
      }

      // ----- 동 번호 라벨 (아파트)
      if (D.dongLabel && front) {
        const lw = Math.min(Math.max(2.6, front.len * 0.42), 4.6), lh = 1.3;
        const yC = h - (style === 'apartment' ? 2.1 : 1.6);
        if (yC - lh / 2 > 3.0) {
          const sC = front.len * 0.5;
          const off = 0.055;
          const p = wallPoint(front, sC, yC, off);
          labelReqs.push({
            text: D.dongLabel.text, style: 'dong', sub: '', w: lw, h: lh,
            cx: p[0], cy: yC, cz: p[2], n: [front.nx, front.nz], t: [front.tx, front.tz],
            kind: 'label', labelType: 'dong', buildingId: b.id, anchored: true, wallGap: off,
          });
        }
      }

      // ----- 아파트 단지명 라벨 (실측 단지명만)
      if (D.complexLabel && front && front.len >= 4 && h >= 10) {
        const lw = Math.min(Math.max(3.2, front.len * 0.46), 6.0), lh = 1.15;
        const yC = Math.min(6.2, h - 3.6);
        if (yC - lh / 2 > 4.65 && yC + lh / 2 < h - 1.0) {
          const off = 0.058, p = wallPoint(front, front.len * 0.5, yC, off);
          labelReqs.push({
            text: D.complexLabel.text, style: 'building', sub: '', w: lw, h: lh,
            cx: p[0], cy: yC, cz: p[2], n: [front.nx, front.nz], t: [front.tx, front.tz],
            kind: 'label', labelType: 'complex', buildingId: b.id, anchored: true, wallGap: off,
          });
        }
      }

      // ----- 가로형 간판: 실제 상호 1:1 (1층/미상 y=3.95m, 2~4층+는 층수만큼 상향·건물 높이 클램프, 입면 밀착·겹침 없음)
      if (D.signSlots && D.signSlots.length) {
        const signH = 0.92, off = 0.085;
        for (const sl of D.signSlots) {
          const fl = sl.item.floor || 0;
          const yC = signHeightForFloor(fl, h, signH);
          if (yC === null) continue;
          const e = sl.edge;
          const p = wallPoint(e, sl.sC, yC, off);
          const req = {
            text: sl.item.name, sub: sl.item.sub || '', style: sl.item.style || 'general',
            w: sl.w, h: signH, cx: p[0], cy: yC, cz: p[2], n: [e.nx, e.nz], t: [e.tx, e.tz],
            kind: 'horizontal', buildingId: b.id, anchored: true, wallGap: off, buildingName: D.name || '',
            real: sl.item.real === true, floor: fl, floorBand: Math.max(1, Math.min(SIGN_MAX_FLOOR, fl || 1)),
            pet: sl.item.pet === true, petSubtype: sl.item.petSubtype || '',
          };
          hSignReqs.push(req);
          if (fl >= 2) realSignMeta.floorSigns++;
          // 간판 프레임(어두운 박스)
          addBoxTN(B.signFrame, p[0] - e.nx * 0.052, yC, p[2] - e.nz * 0.052, [e.tx, e.tz], [e.nx, e.nz], sl.w + 0.12, signH + 0.1, 0.07, C('#20242a'));
        }
      }

      // ----- 돌출형 세로 간판 (실제 상호 업종 라벨)
      if (D.vsign && D.vsign.edge) {
        const fe = D.vsign.edge;
        const vh = 2.05, faceW = 0.62, thick = 0.14;
        const sC = D.vsign.sC;
        const yC = clamp(Math.min(h - 1.2, 6.35), 4.75, 7.0);
        const distOut = 0.13 + faceW / 2;
        const p = wallPoint(fe, sC, yC, distOut);
        const req = {
          text: D.vsign.text, style: D.vsign.style, sub: '', w: faceW, h: vh,
          cx: p[0], cy: yC, cz: p[2], n: [fe.nx, fe.nz], t: [fe.tx, fe.tz],
          kind: 'vertical', buildingId: b.id, anchored: true, wallGap: distOut - faceW / 2, thick,
        };
        vSignReqs.push(req);
        // 프레임 박스(간판 본체: t 방향 두께, n 방향 깊이) + 벽 브래킷
        addBoxTN(B.signFrame, p[0], yC, p[2], [fe.tx, fe.tz], [fe.nx, fe.nz], thick + 0.03, vh + 0.05, faceW + 0.04, C('#23262b'));
        const bp = wallPoint(fe, sC, yC + vh / 2 - 0.15, 0.08);
        addBoxTN(B.signFrame, bp[0], bp[1], bp[2], [fe.tx, fe.tz], [fe.nx, fe.nz], 0.06, 0.1, 0.22, C('#2c3036'));
      }
    }
    // ---------- 간판 아틀라스 → 메시 ----------
    let signMatShop = [], signMatLabel = [], signMatVert = [];
    function buildAtlasMeshes(reqs, opts, groupMat) {
      if (!reqs.length) return;
      const CHUNK = opts.chunk || 64;
      for (let start = 0; start < reqs.length; start += CHUNK) {
        const chunk = reqs.slice(start, start + CHUNK);
        const atlas = Tex.bakeSignAtlas(chunk.map(r => ({ text: r.text, sub: r.sub || '', style: r.style })), opts);
        const tex = Tex.tex(atlas.canvas, { srgb: true, aniso: 8, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
        const mat = new THREE.MeshStandardMaterial({
          map: tex, emissiveMap: tex, emissive: C('#ffffff'), emissiveIntensity: 1.0, roughness: 0.42, metalness: 0.0,
          transparent: false, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
        });
        groupMat.push(mat);
        const bld = new Builder();
        for (let i = 0; i < chunk.length; i++) {
          const r = chunk[i]; const uv = atlas.uv[i];
          const n = r.n, t = r.t;
          if (r.kind === 'vertical') {
            // 세로 돌출: 법선 ±t 인 두 면
            const thick = r.thick || 0.14;
            for (const sgn of [1, -1]) {
              const fn = [t[0] * sgn, 0, t[1] * sgn];
              // 면 중심: +t 방향으로 thick/2, 법선은 ±t ; 면의 수평축(p0→p1)은 R = (fn.z, -fn.x) (시청자 오른쪽)
              const cx = r.cx + t[0] * sgn * (thick / 2 + 0.03), cz = r.cz + t[1] * sgn * (thick / 2 + 0.03);
              const rx = fn[2], rz = -fn[0];
              const hw = r.w / 2, hh = r.h / 2;
              const BL = [cx - rx * hw, r.cy - hh, cz - rz * hw], BR = [cx + rx * hw, r.cy - hh, cz + rz * hw];
              const TR = [cx + rx * hw, r.cy + hh, cz + rz * hw], TL = [cx - rx * hw, r.cy + hh, cz - rz * hw];
              bld.quad(BL, BR, TR, TL, fn, [[uv.u0, uv.v0], [uv.u1, uv.v0], [uv.u1, uv.v1], [uv.u0, uv.v1]], C('#ffffff'));
            }
          } else {
            const fn = [n[0], 0, n[1]];
            const rx = fn[2], rz = -fn[0]; // 시청자 오른쪽
            const hw = r.w / 2, hh = r.h / 2;
            const BL = [r.cx - rx * hw, r.cy - hh, r.cz - rz * hw], BR = [r.cx + rx * hw, r.cy - hh, r.cz + rz * hw];
            const TR = [r.cx + rx * hw, r.cy + hh, r.cz + rz * hw], TL = [r.cx - rx * hw, r.cy + hh, r.cz - rz * hw];
            bld.quad(BL, BR, TR, TL, fn, [[uv.u0, uv.v0], [uv.u1, uv.v0], [uv.u1, uv.v1], [uv.u0, uv.v1]], C('#ffffff'));
          }
        }
        const mesh = new THREE.Mesh(bld.toGeometry(), mat);
        mesh.name = 'signAtlas';
        gSigns.add(mesh);
      }
    }
    buildAtlasMeshes(hSignReqs, { cellW: 320, cellH: 80, cols: 4, rows: 16, chunk: 64 }, signMatShop);
    const labelBuiltCount = labelReqs.length;
    buildAtlasMeshes(labelReqs.slice(0, labelBuiltCount), { cellW: 320, cellH: 80, cols: 4, rows: 16, chunk: 64 }, signMatLabel);
    buildAtlasMeshes(vSignReqs, { cellW: 80, cellH: 256, cols: 8, rows: 6, chunk: 48, vertical: true }, signMatVert);

    function pushSignRecord(r) {
      signList.push({ text: r.text, style: r.style, sub: r.sub || '', kind: r.kind, labelType: r.labelType || null, x: +r.cx.toFixed(2), y: +r.cy.toFixed(2), z: +r.cz.toFixed(2), yMin: +(r.cy - r.h / 2).toFixed(2), yMax: +(r.cy + r.h / 2).toFixed(2), w: +r.w.toFixed(2), h: r.h, nx: r.n[0], nz: r.n[1], wallGap: +(r.wallGap || 0).toFixed(3), buildingId: r.buildingId, anchored: true, real: r.real === true, floor: r.floor || 0, floorBand: r.floorBand || 0, pet: r.pet === true, petSubtype: r.petSubtype || '' });
    }
    for (const r of hSignReqs) pushSignRecord(r);
    for (const r of vSignReqs) pushSignRecord(r);
    for (const r of labelReqs.slice(0, labelBuiltCount)) pushSignRecord(r);
    W.signs = signList;
    W._refreshSignInfo = function () {
      const labels = signList.filter(s => s.kind === 'label').length;
      W.signInfo = {
        horizontal: hSignReqs.length, vertical: vSignReqs.length, labels,
        total: signList.length, atlases: { shop: signMatShop.length, label: signMatLabel.length, vertical: signMatVert.length },
        generated: 0, real: hSignReqs.filter(r => r.real === true).length,
        realSource: REAL_SIGN_DATA.length, realAttached: realSignMeta.attached, realSkipped: realSignMeta.skipped,
        realBuildings: realSignMeta.buildings, apartments: REAL_APT_DATA.length,
        floorSigns: signList.filter(s => s.kind === 'horizontal' && (s.floor || 0) >= 2).length,
        petPlaces: signList.filter(s => s.pet === true).length, petSpots: (W.petSpots || []).length,
        sourceKind: realSignMeta.sourceKind, dataVersion: realSignMeta.dataVersion,
      };
    };
    W._refreshSignInfo();
    W.signMats = { shop: signMatShop, label: signMatLabel, vertical: signMatVert };
    // ---------- 건물 메시 ----------
    function mkMesh(builder, mat, cast, recv, parent) {
      if (!builder.pos.length) return null;
      const m = new THREE.Mesh(builder.toGeometry(), mat);
      m.castShadow = cast !== false; m.receiveShadow = recv !== false;
      (parent || gBld).add(m); return m;
    }
    mkMesh(B.wall, mats.wall, true, true);
    mkMesh(B.brick, mats.brick, true, true);
    mkMesh(B.window, mats.glass, false, false);
    mkMesh(B.lit, mats.lit, false, false);
    mkMesh(B.frame, mats.frame, false, true);
    mkMesh(B.awning, mats.awning, true, true);
    mkMesh(B.roof, mats.roof, true, true);
    mkMesh(B.detail, mats.detail, true, true);
    mkMesh(B.signFrame, mats.frame, true, false, gSigns);
    // ---------- 5) 중산초등학교 포인트 연출 ----------
    const schoolGroup = new THREE.Group(); schoolGroup.name = 'school'; scene.add(schoolGroup);
    const schoolSignMats = [];
    {
      const sbld = DATA.school.building, gate = DATA.school.gate;
      // 교문에서 가장 가까운 '외벽 모서리'를 찾아 그 모서리 좌표계(외향 노멀·진행 방향) 기준으로 교명판·캐노피를 밀착
      const sEdges = polyEdges(sbld).edges;
      let fEdge = null, sBest = 1e9, sAlong = 0;
      for (const e of sEdges) {
        const tt = clamp((gate[0] - e.a[0]) * e.tx + (gate[1] - e.a[1]) * e.tz, 0, e.len);
        const qx = e.a[0] + e.tx * tt, qz = e.a[1] + e.tz * tt;
        const d = Math.hypot(gate[0] - qx, gate[1] - qz);
        if (d < sBest) { sBest = d; fEdge = e; sAlong = tt; }
      }
      const snx = fEdge.nx, snz = fEdge.nz;
      const plateW = Math.max(4.5, Math.min(10.5, fEdge.len - 0.8));
      const plateH = 1.75;
      const sC = clamp(sAlong, plateW / 2 + 0.35, Math.max(plateW / 2 + 0.35, fEdge.len - plateW / 2 - 0.35));
      const sPt = wallPoint(fEdge, sC, 0, 0);
      const sWallH = 13.2;
      const signC = Tex.signTexture('중산초등학교', { w: 1024, h: 192, bg: '#1d3557', bg2: '#0f2038', fg: '#ffffff', border: '#ffb347', size: 112 });
      const signTex = Tex.tex(signC, { srgb: true, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
      const navy = new THREE.MeshStandardMaterial({ color: C('#142445'), roughness: 0.55, metalness: 0.2 });
      const signFront = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55, metalness: 0, emissive: C('#ffffff'), emissiveIntensity: 0, emissiveMap: signTex });
      const bSign = new THREE.Mesh(new THREE.BoxGeometry(plateW, plateH, 0.28), [navy, navy, navy, navy, signFront, navy]);
      bSign.position.set(sPt[0] + snx * 0.2, sWallH - 1.15, sPt[1] + snz * 0.2);
      bSign.rotation.y = Math.atan2(snx, snz);
      bSign.castShadow = true; schoolGroup.add(bSign);
      schoolSignMats.push(signFront);
      W.schoolSignMat = signFront;

      // 현관 캐노피 (정문 쪽 외벽에 부착)
      {
        const ex = fEdge.tx, ez = fEdge.tz;
        const sMid = clamp(sAlong, 3.0, Math.max(3.0, fEdge.len - 3.0));
        const cp = [fEdge.a[0] + ex * sMid + snx * 1.15, 3.75, fEdge.a[1] + ez * sMid + snz * 1.15];
        const canopyMat = new THREE.MeshStandardMaterial({ color: C('#f6efe0'), roughness: 0.6 });
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.28, 2.6), canopyMat);
        canopy.position.set(cp[0], cp[1], cp[2]); canopy.rotation.y = Math.atan2(snx, snz); canopy.castShadow = true; schoolGroup.add(canopy);
        const trim = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.22, 0.2), new THREE.MeshStandardMaterial({ color: C('#e07a3f'), roughness: 0.6 }));
        trim.position.set(cp[0] + snx * 1.26, cp[1] + 0.02, cp[2] + snz * 1.26); trim.rotation.y = Math.atan2(snx, snz); schoolGroup.add(trim);
        const postMat = new THREE.MeshStandardMaterial({ color: C('#d8d2c6'), roughness: 0.5, metalness: 0.3 });
        for (const sgn of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.6, 0.16), postMat);
          post.position.set(cp[0] + ex * 2.5 * sgn + snx * 1.05, 1.8, cp[2] + ez * 2.5 * sgn + snz * 1.05); post.castShadow = true; schoolGroup.add(post);
        }
      }

      // 교문 아치 + 기둥 + 기둥 현판
      const edx = -0.565, edz = 0.825, gnx = 0.825, gnz = 0.565;
      const gateRot = Math.atan2(gnx, gnz);
      const gateSignC = Tex.signTexture('중산초등학교', { w: 1024, h: 160, bg: '#ff9f1c', bg2: '#e57a0a', fg: '#ffffff', border: '#fff3dc', size: 100 });
      const gateTex = Tex.tex(gateSignC, { srgb: true, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
      const gateSide = new THREE.MeshStandardMaterial({ color: C('#d97706'), roughness: 0.55, metalness: 0.1 });
      const gateFace = new THREE.MeshStandardMaterial({ map: gateTex, roughness: 0.55, metalness: 0.1, emissive: C('#ff9f1c'), emissiveIntensity: 0.25, emissiveMap: gateTex });
      const gateM = new THREE.Mesh(new THREE.BoxGeometry(10.4, 1.5, 0.26), [gateSide, gateSide, gateSide, gateSide, gateFace, gateFace]);
      gateM.position.set(gate[0], 4.85, gate[1]); gateM.rotation.y = gateRot; gateM.castShadow = true; schoolGroup.add(gateM);
      schoolSignMats.push(gateFace); W.gateSignMat = gateFace;
      const pillarMat = new THREE.MeshStandardMaterial({ color: C('#eae6de'), roughness: 0.7 });
      const capMat = new THREE.MeshStandardMaterial({ color: C('#c9c2b6'), roughness: 0.6 });
      for (const s of [-1, 1]) {
        const px = gate[0] + edx * 5.2 * s, pz = gate[1] + edz * 5.2 * s;
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.8, 5.6, 0.8), pillarMat);
        p.position.set(px, 2.8, pz); p.rotation.y = gateRot; p.castShadow = true; schoolGroup.add(p);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.22, 1.0), capMat);
        cap.position.set(px, 5.7, pz); cap.rotation.y = gateRot; schoolGroup.add(cap);
        // 기둥 현판 (세로형 청동 현판) — 라벨 아틀라스에 추가
        labelReqs.push({
          text: '중산초등학교', style: 'plaque', sub: '', w: 0.62, h: 2.1, cx: px + gnx * 0.42, cy: 2.15, cz: pz + gnz * 0.42,
          n: [gnx, gnz], t: [gnz, -gnx], kind: 'label', labelType: 'plaque', anchored: true, wallGap: 0.02, verticalFixed: true,
        });
      }
      const fenceMat = new THREE.MeshStandardMaterial({ color: C('#aab3b8'), roughness: 0.65, metalness: 0.25 });
      const gateL = [gate[0] + edx * 5.6, gate[1] + edz * 5.6], gateR = [gate[0] - edx * 5.6, gate[1] - edz * 5.6];
      for (const [x1, z1, x2, z2] of [[61.5, 20.9, gateL[0], gateL[1]], [gateR[0], gateR[1], 19.2, 82.4]]) {
        const len = Math.hypot(x2 - x1, z2 - z1); if (len < 2) continue;
        const f = new THREE.Mesh(new THREE.BoxGeometry(len, 0.95, 0.1), fenceMat);
        f.position.set((x1 + x2) / 2, 0.52, (z1 + z2) / 2); f.rotation.y = Math.atan2(-(z2 - z1), x2 - x1); f.castShadow = true; schoolGroup.add(f);
        // 난간 상단 레일 + 기둥
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.14), new THREE.MeshStandardMaterial({ color: C('#5f6a72'), roughness: 0.5, metalness: 0.4 }));
        rail.position.set((x1 + x2) / 2, 1.16, (z1 + z2) / 2); rail.rotation.y = Math.atan2(-(z2 - z1), x2 - x1); schoolGroup.add(rail);
        const nPost = Math.max(2, Math.round(len / 4.2));
        const postG = new THREE.BoxGeometry(0.18, 1.35, 0.18);
        for (let k = 0; k <= nPost; k++) {
          const tt = k / nPost; const p = new THREE.Mesh(postG, new THREE.MeshStandardMaterial({ color: C('#5f6a72'), roughness: 0.5, metalness: 0.4 }));
          p.position.set(x1 + (x2 - x1) * tt, 0.72, z1 + (z2 - z1) * tt); p.castShadow = true; schoolGroup.add(p);
        }
      }
    }
    // 교문 기둥 현판(세로) — 라벨 아틀라스 추가 빌드
    {
      const extra = labelReqs.slice(labelBuiltCount);
      const vExtra = extra.filter(r => r.verticalFixed), hExtra = extra.filter(r => !r.verticalFixed);
      const beforePlaqueMats = signMatLabel.length;
      if (vExtra.length) buildAtlasMeshes(vExtra, { cellW: 80, cellH: 256, cols: 8, rows: 6, chunk: 48, vertical: true }, signMatLabel);
      if (hExtra.length) buildAtlasMeshes(hExtra, { cellW: 320, cellH: 80, cols: 4, rows: 16, chunk: 64 }, signMatLabel);
      for (let mi = beforePlaqueMats; mi < signMatLabel.length; mi++) { if (signMatLabel[mi] && signMatLabel[mi].userData) signMatLabel[mi].userData.schoolPlaque = true; }
      for (const r of extra) pushSignRecord(r);
      W._refreshSignInfo();
    }

    // ---------- 운동장: 트랙 라인·축구 라인·농구골대 ----------
    {
      const fpts = DATA.school.field;
      if (fpts && fpts.length >= 4) {
        const fcen = polyCentroid(fpts);
        const outer = fpts.map(p => [fcen[0] + (p[0] - fcen[0]) * 1.145, fcen[1] + (p[1] - fcen[1]) * 1.145]);
        const mid = fpts.map(p => [fcen[0] + (p[0] - fcen[0]) * 1.073, fcen[1] + (p[1] - fcen[1]) * 1.073]);
        const fieldB = new Builder();
        // 트랙 레인 라인 2개
        for (const poly of [outer, mid]) {
          const ring = poly.concat([poly[0]]);
          addRibbonPlanar(fieldB, ring, 0.07, 0.046, C('#f3efe6'), { tile: 4 });
        }
        // 운동장 외곽 라인
        const ring = fpts.concat([fpts[0]]);
        addRibbonPlanar(fieldB, ring, 0.14, 0.088, C('#fbfbf8'), { tile: 4 });
        // 센터서클
        const R = 6.5, N = 40;
        for (let i = 0; i < N; i++) {
          const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2;
          addQuadFlat(fieldB,
            [fcen[0] + Math.cos(a0) * (R - 0.14), fcen[1] + Math.sin(a0) * (R - 0.14)],
            [fcen[0] + Math.cos(a1) * (R - 0.14), fcen[1] + Math.sin(a1) * (R - 0.14)],
            [fcen[0] + Math.cos(a1) * (R + 0.14), fcen[1] + Math.sin(a1) * (R + 0.14)],
            [fcen[0] + Math.cos(a0) * (R + 0.14), fcen[1] + Math.sin(a0) * (R + 0.14)], 0.088, C('#fbfbf8'));
        }
        // 하프라인
        const p0 = fpts[0], p1 = fpts[1], p2 = fpts[2], p3 = fpts[3];
        const mA = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2], mB = [(p3[0] + p0[0]) / 2, (p3[1] + p0[1]) / 2];
        addDashedLine(fieldB, [mA, mB], 0, 999, 0, 0.26, 0.088, C('#fbfbf8'));
        const flm = new THREE.Mesh(fieldB.toGeometry(), mats.lines); flm.renderOrder = 1; schoolGroup.add(flm);
        // 골대
        const goalMat = new THREE.MeshStandardMaterial({ color: C('#f8f8f6'), roughness: 0.5, metalness: 0.2 });
        const netMat = new THREE.MeshStandardMaterial({ color: C('#ffffff'), roughness: 0.9, transparent: true, opacity: 0.28, side: THREE.DoubleSide });
        function goal(a, c) {
          const gx = (a[0] + c[0]) / 2, gz = (a[1] + c[1]) / 2;
          let tx = c[0] - a[0], tz = c[1] - a[1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
          let ox = gx - fcen[0], oz = gz - fcen[1]; const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
          const grp = new THREE.Group();
          for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.44, 0.14), goalMat); p.position.set(gx + tx * 2.2 * s, 1.22, gz + tz * 2.2 * s); p.castShadow = true; grp.add(p); }
          const bar = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(tx) > Math.abs(tz) ? 4.4 : 0.14, 0.14, Math.abs(tx) > Math.abs(tz) ? 0.14 : 4.4), goalMat);
          bar.position.set(gx, 2.5, gz); grp.add(bar);
          const net = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.44), netMat);
          net.position.set(gx + ox * 1.1, 1.22, gz + oz * 1.1); net.rotation.y = Math.atan2(ox, oz) + Math.PI / 2; grp.add(net);
          schoolGroup.add(grp);
        }
        goal(p0, p1); goal(p2, p3);
        // 농구골대 2대 (긴 변 중앙 바깥)
        const poleMat = new THREE.MeshStandardMaterial({ color: C('#3b4e63'), roughness: 0.5, metalness: 0.5 });
        const boardMat = new THREE.MeshStandardMaterial({ color: C('#f7f7f5'), roughness: 0.5 });
        const rimMat = new THREE.MeshStandardMaterial({ color: C('#e2552a'), roughness: 0.4, metalness: 0.5 });
        function hoop(edgeMid, outX, outZ) {
          const bx = edgeMid[0] + outX * 1.1, bz = edgeMid[1] + outZ * 1.1;
          const grp = new THREE.Group();
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.5, 8), poleMat);
          pole.position.set(edgeMid[0] + outX * 1.7, 1.75, edgeMid[1] + outZ * 1.7); pole.castShadow = true; grp.add(pole);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(outX) > Math.abs(outZ) ? 0.7 : 0.08, 0.08, Math.abs(outX) > Math.abs(outZ) ? 0.08 : 0.7), poleMat);
          arm.position.set(edgeMid[0] + outX * 1.35, 3.35, edgeMid[1] + outZ * 1.35); grp.add(arm);
          const board = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(outZ) > Math.abs(outX) ? 1.5 : 0.06, 0.95, Math.abs(outZ) > Math.abs(outX) ? 0.06 : 1.5), boardMat);
          board.position.set(bx, 3.5, bz); board.castShadow = true; grp.add(board);
          const rim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.032, 6, 16), rimMat);
          rim.rotation.x = Math.PI / 2; rim.position.set(bx - outX * 0.3, 3.05, bz - outZ * 0.3); grp.add(rim);
          schoolGroup.add(grp);
        }
        {
          // p0→p3 변 중점 (긴 변), p1→p2 변 중점
          const m1 = [(p0[0] + p3[0]) / 2, (p0[1] + p3[1]) / 2], m2 = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
          let o1x = m1[0] - fcen[0], o1z = m1[1] - fcen[1]; const l1 = Math.hypot(o1x, o1z) || 1; o1x /= l1; o1z /= l1;
          let o2x = m2[0] - fcen[0], o2z = m2[1] - fcen[1]; const l2 = Math.hypot(o2x, o2z) || 1; o2x /= l2; o2z /= l2;
          hoop(m1, o1x, o1z); hoop(m2, o2x, o2z);
        }
      }
    }

    // ---------- 깃발 (SSS) ----------
    {
      const flagC = Tex.flagTexture();
      const flagTex = Tex.tex(flagC, { srgb: true, aniso: 4, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
      const flagMat = new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.75, metalness: 0 });
      flagMat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = uniforms.uTime; shader.uniforms.uSunDir = uniforms.uSunDir;
        shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>',
          `#include <begin_vertex>
           float wv = uv.x;
           transformed.z += sin(wv * 7.0 - uTime * 6.0) * 0.28 * wv;
           transformed.y += sin(wv * 5.0 - uTime * 5.0) * 0.1 * wv;`);
        shader.fragmentShader = 'uniform vec3 uSunDir;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           float back = clamp(dot(normalize(-normal), normalize(uSunDir)), 0.0, 1.0);
           totalEmissiveRadiance += diffuseColor.rgb * (0.06 + back * 0.38);`);
      };
      const flagGeo = new THREE.PlaneGeometry(3.4, 2.1, 18, 6); flagGeo.translate(1.7, 0, 0);
      const flag = new THREE.Mesh(flagGeo, flagMat);
      flag.position.set(39.6, 8.3, 49.4); flag.rotation.y = 0.97 + 0.35; schoolGroup.add(flag);
      const poleMat = new THREE.MeshStandardMaterial({ color: C('#dfe3e8'), roughness: 0.35, metalness: 0.8 });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 9.6, 8), poleMat);
      pole.position.set(39.6, 4.8, 49.4); pole.castShadow = true; schoolGroup.add(pole);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), new THREE.MeshStandardMaterial({ color: C('#ffd166'), roughness: 0.25, metalness: 0.9 }));
      knob.position.set(39.6, 9.7, 49.4); schoolGroup.add(knob);
      W.flag = flag;
    }
    // ---------- 6) 나무 (Instanced + SSS 림) ----------
    function makeCrownGeometry() {
      const parts = [
        { r: 1.0, s: [1.75, 1.5, 1.75], p: [0, 3.5, 0] },
        { r: 0.8, s: [1.3, 1.1, 1.3], p: [0.95, 2.9, 0.35] },
        { r: 0.85, s: [1.35, 1.15, 1.35], p: [-0.8, 3.1, -0.45] },
        { r: 0.7, s: [1.1, 0.95, 1.1], p: [0.1, 2.7, -0.85] },
      ];
      const poses = [], nors = []; const m4 = new THREE.Matrix4();
      for (const pt of parts) {
        const g = new THREE.IcosahedronGeometry(pt.r, 1);
        m4.compose(new THREE.Vector3(pt.p[0], pt.p[1], pt.p[2]), new THREE.Quaternion(), new THREE.Vector3(pt.s[0], pt.s[1], pt.s[2]));
        g.applyMatrix4(m4); g.computeVertexNormals();
        poses.push(g.attributes.position.array); nors.push(g.attributes.normal.array); g.dispose();
      }
      let total = 0; for (const a of poses) total += a.length;
      const P = new Float32Array(total), N = new Float32Array(total); let o = 0;
      for (let i = 0; i < poses.length; i++) { P.set(poses[i], o); N.set(nors[i], o); o += poses[i].length; }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      return geo;
    }
    const treeSpots = [];
    {
      // 숲·공원·잔디
      for (const a of DATA.areas) {
        if (a.kind !== 'wood' && a.kind !== 'park' && a.kind !== 'grass') continue;
        const isWood = a.kind === 'wood', isPark = a.kind === 'park';
        const step = isWood ? 8.5 : (isPark ? 14 : 22);
        const [minX, maxX, minZ, maxZ] = bboxOf(a.pts);
        let cnt = 0; const lim = isWood ? 80 : (isPark ? 22 : 6);
        for (let x = minX; x <= maxX; x += step) for (let z = minZ; z <= maxZ; z += step) {
          if (cnt >= lim) break;
          const px = x + (hashF(x * 3.1 + z) - 0.5) * step * 0.8, pz = z + (hashF(z * 2.3 + x) - 0.5) * step * 0.8;
          if (!pointInPoly(px, pz, a.pts)) continue;
          if (Math.hypot(px, pz) > 520) continue;
          if (inBuilding(px, pz, 2.5)) continue;
          if (roadGapAt(px, pz, undefined, 1).gap < 1.5) continue;
          treeSpots.push([px, pz, 0.8 + hashF(px + pz * 1.7) * 0.7]); cnt++;
        }
      }
      // 가로수: tertiary/trunk 인도 안쪽
      for (const r of driveRoads) {
        if (!['tertiary', 'trunk', 'secondary', 'primary'].includes(r.hw)) continue;
        let acc = 10;
        for (let i = 0; i < r.pts.length - 1; i++) {
          const a = r.pts[i], c = r.pts[i + 1]; const len = Math.hypot(c[0] - a[0], c[1] - a[1]); if (len < 1) continue;
          const ux = (c[0] - a[0]) / len, uz = (c[1] - a[1]) / len, nx = uz, nz = -ux;
          while (acc < len) {
            const t = acc; acc += 23;
            const side = ((i + Math.round(acc / 23)) % 2) ? 1 : -1;
            const off = r.w / 2 + CURB_W + 0.7;
            const px = a[0] + ux * t + nx * off * side, pz = a[1] + uz * t + nz * off * side;
            if (Math.hypot(px, pz) > 520) continue;
            if (inBuilding(px, pz, 1.6)) continue;
            if (roadGapAt(px, pz, r.id, 1).gap < 0.8) continue;
            treeSpots.push([px, pz, 0.85 + hashF(px * 1.3 + pz) * 0.5]);
          }
          acc -= len;
        }
      }
      // 학교 운동장 둘레
      for (const t of [[-32, 12], [-36, 22], [16, 86], [52, 26], [24, 16], [-8, 84], [36, 12], [-24, 92]]) treeSpots.push([t[0], t[1], 1.05]);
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
        const rs = 0.6 + hashF(i * 2.7) * 0.34;
        dummy.scale.set(s * rs, s * rs * (0.9 + hashF(i * 1.3) * 0.3), s * rs); dummy.rotation.y = hashF(i * 9.1) * 6.28; dummy.updateMatrix();
        foliage.setMatrixAt(i, dummy.matrix);
        const t = hashF(i * 5.3);
        col.setHSL(0.26 + t * 0.05, 0.36 + t * 0.1, 0.12 + hashF(i * 4.7) * 0.06);
        foliage.setColorAt(i, col);
      }
      trunks.castShadow = true; trunks.receiveShadow = true; foliage.castShadow = true; foliage.receiveShadow = true;
      trunks.instanceMatrix.needsUpdate = true; foliage.instanceMatrix.needsUpdate = true; if (foliage.instanceColor) foliage.instanceColor.needsUpdate = true;
      gDecor.add(trunks); gDecor.add(foliage);
    }

    // ---------- 7) 가로등 + 빛 원뿔 + 바닥 빛 ----------
    const lampPts = [];
    {
      for (const r of driveRoads) {
        const major = ['tertiary', 'trunk', 'secondary', 'primary'].includes(r.hw);
        const minor = ['residential', 'unclassified', 'living_street', 'road'].includes(r.hw);
        if (!major && !minor) continue;
        let acc = minor ? 22 : 14;
        for (let i = 0; i < r.pts.length - 1; i++) {
          const a = r.pts[i], c = r.pts[i + 1]; const len = Math.hypot(c[0] - a[0], c[1] - a[1]); if (len < 1) continue;
          const ux = (c[0] - a[0]) / len, uz = (c[1] - a[1]) / len, nx = uz, nz = -ux;
          while (acc < len) {
            const t = acc; acc += major ? 34 : 50;
            const side = (i % 2 === 0) ? 1 : -1;
            const off = r.w / 2 + CURB_W + (major ? 0.55 : 0.42);
            const px = a[0] + ux * t + nx * off * side, pz = a[1] + uz * t + nz * off * side;
            if (Math.hypot(px, pz) > 540) continue;
            if (inBuilding(px, pz, 1.0)) continue;
            if (minor) {
              if (Math.hypot(px, pz) > 260 && distToRoute(px, pz) > 65) continue; // 학교·미션 경로 주변 소로만
              if (roadGapAt(px, pz, r.id, 1).gap < 1.2) continue;
            }
            lampPts.push({ x: px, z: pz, dx: -nx * side, dz: -nz * side });
          }
          acc -= len;
        }
      }
      const poleMat = new THREE.MeshStandardMaterial({ color: C('#3b4450'), roughness: 0.5, metalness: 0.55 });
      const poles = new Builder(); const headB = new Builder();
      function geoToBuilder(bld, geo, color) {
        const g2 = geo.index ? geo.toNonIndexed() : geo;
        const p = g2.attributes.position, n = g2.attributes.normal, uv = g2.attributes.uv;
        const base = bld.pos.length / 3;
        for (let i = 0; i < p.count; i++) { bld.pos.push(p.getX(i), p.getY(i), p.getZ(i)); bld.nor.push(n.getX(i), n.getY(i), n.getZ(i)); bld.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0); bld.col.push(color.r, color.g, color.b); }
        for (let i = 0; i < p.count; i++) bld.idx.push(base + i);
      }
      for (const lp of lampPts) {
        const H = 7.4;
        const p = new THREE.BoxGeometry(0.18, H, 0.18); p.translate(lp.x, H / 2, lp.z); geoToBuilder(poles, p, C('#3b4450'));
        const base = new THREE.BoxGeometry(0.4, 0.5, 0.4); base.translate(lp.x, 0.25, lp.z); geoToBuilder(poles, base, C('#333b45'));
        const arm = new THREE.BoxGeometry(0.11, 0.11, 2.0); arm.rotateY(Math.atan2(lp.dx, lp.dz)); arm.translate(lp.x + lp.dx * 1.0, H - 0.04, lp.z + lp.dz * 1.0);
        geoToBuilder(poles, arm, C('#3b4450'));
        const head = new THREE.BoxGeometry(0.44, 0.14, 0.86); head.rotateY(Math.atan2(lp.dx, lp.dz)); head.translate(lp.x + lp.dx * 1.85, H - 0.16, lp.z + lp.dz * 1.85);
        geoToBuilder(headB, head, C('#fff0cf'));
      }
      if (poles.pos.length) {
        const pm = new THREE.Mesh(poles.toGeometry(), poleMat); pm.name = 'lampPoles'; gDecor.add(pm);
        const headMat = new THREE.MeshStandardMaterial({ color: C('#fff0cf'), emissive: C('#ffd28a'), emissiveIntensity: 0.1, roughness: 0.4 });
        const hm = new THREE.Mesh(headB.toGeometry(), headMat); gDecor.add(hm);
        W.lampHeadMat = headMat;
      } else {
        W.lampHeadMat = new THREE.MeshStandardMaterial({ color: C('#fff0cf'), emissive: C('#ffd28a'), emissiveIntensity: 0.1, roughness: 0.4 });
      }
      // 글로우 포인트
      const glowTex = new THREE.CanvasTexture(Tex.radialTexture(128, [[0, 'rgba(255,235,190,1)'], [0.25, 'rgba(255,210,140,0.55)'], [0.6, 'rgba(255,170,90,0.12)'], [1, 'rgba(255,150,60,0)']]));
      const gpos = new Float32Array(Math.max(1, lampPts.length) * 3);
      lampPts.forEach((lp, i) => { gpos[i * 3] = lp.x + lp.dx * 1.85; gpos[i * 3 + 1] = 7.05; gpos[i * 3 + 2] = lp.z + lp.dz * 1.85; });
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(gpos, 3));
      const gm = new THREE.PointsMaterial({ map: glowTex, color: C('#ffcf95'), size: 7.0, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
      const glow = new THREE.Points(gg, gm); glow.frustumCulled = false; gDecor.add(glow);
      W.lampGlow = gm; W.lampCount = lampPts.length;

      // 가로등 빛 원뿔(아래로 퍼지는 빛기둥) — 아틀라스 1메시
      const coneTexC = Tex.makeCanvas(16, 64); { const cx = coneTexC.getContext('2d'); const gr = cx.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(255,220,160,0.95)'); gr.addColorStop(0.35, 'rgba(255,200,120,0.4)'); gr.addColorStop(1, 'rgba(255,190,100,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 16, 64); }
      const coneTex = new THREE.CanvasTexture(coneTexC);
      const coneMat = new THREE.MeshBasicMaterial({ map: coneTex, color: C('#ffcf95'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true });
      {
        const cb = new Builder(); const CB = C('#ffffff');
        const seg = 10;
        for (const lp of lampPts) {
          const hx = lp.x + lp.dx * 1.85, hz = lp.z + lp.dz * 1.85, topY = 6.95, botY = 0.05, rt = 0.22, rb = 3.1;
          for (let i = 0; i < seg; i++) {
            const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
            const p0 = [hx + Math.cos(a0) * rt, topY, hz + Math.sin(a0) * rt], p1 = [hx + Math.cos(a1) * rt, topY, hz + Math.sin(a1) * rt];
            const p2 = [hx + Math.cos(a1) * rb, botY, hz + Math.sin(a1) * rb], p3 = [hx + Math.cos(a0) * rb, botY, hz + Math.sin(a0) * rb];
            const mx = Math.cos((a0 + a1) / 2), mz = Math.sin((a0 + a1) / 2);
            cb.quad(p0, p1, p2, p3, [mx, 0.25, mz], [[0.5, 0], [0.5, 0], [0.5, 1], [0.5, 1]], CB);
          }
        }
        if (cb.pos.length) { const cm2 = new THREE.Mesh(cb.toGeometry(), coneMat); cm2.name = 'lampCones'; cm2.renderOrder = 3; gDecor.add(cm2); }
      }
      // 가로등 바닥 빛 웅덩이
      const poolTex = new THREE.CanvasTexture(Tex.radialTexture(128, [[0, 'rgba(255,225,170,0.55)'], [0.45, 'rgba(255,205,130,0.22)'], [1, 'rgba(255,190,110,0)']]));
      const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, color: C('#ffcf95'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: true });
      {
        const pb = new Builder(); const wc = C('#ffffff');
        for (const lp of lampPts) {
          const hx = lp.x + lp.dx * 1.85, hz = lp.z + lp.dz * 1.85, R = 4.6;
          pb.quad([hx - R, 0.095, hz - R], [hx + R, 0.095, hz - R], [hx + R, 0.095, hz + R], [hx - R, 0.095, hz + R], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], wc);
        }
        if (pb.pos.length) { const pm2 = new THREE.Mesh(pb.toGeometry(), poolMat); pm2.name = 'lampPools'; pm2.renderOrder = 2; gDecor.add(pm2); }
      }
      W.lampConeMat = coneMat; W.lampPoolMat = poolMat;
    }

    // ---------- 8) 신호등 ----------
    {
      const hb = new Builder(), lb = new Builder();
      for (let idx = 0; idx < DATA.signals.length; idx++) {
        const s = DATA.signals[idx];
        const pole = new THREE.BoxGeometry(0.16, 4.8, 0.16); pole.translate(s[0], 2.4, s[1]); geoToBuilderSig(hb, pole, C('#222831'));
        const head = new THREE.BoxGeometry(1.5, 0.5, 0.32); head.translate(s[0] + 0.7, 4.7, s[1]); geoToBuilderSig(hb, head, C('#1e232b'));
        const cols2 = [C('#ff3b30'), C('#ffb020'), C('#2ee06a')];
        for (let k = 0; k < 3; k++) {
          const lamp = new THREE.BoxGeometry(0.3, 0.3, 0.34); lamp.translate(s[0] + 0.25 + k * 0.44, 4.7, s[1]);
          geoToBuilderSig(lb, lamp, k === 2 ? cols2[2] : C('#3a2320'));
        }
      }
      function geoToBuilderSig(bld, geo, color) {
        const g2 = geo.index ? geo.toNonIndexed() : geo;
        const p = g2.attributes.position, n = g2.attributes.normal;
        const base = bld.pos.length / 3;
        for (let i = 0; i < p.count; i++) { bld.pos.push(p.getX(i), p.getY(i), p.getZ(i)); bld.nor.push(n.getX(i), n.getY(i), n.getZ(i)); bld.uv.push(0, 0); bld.col.push(color.r, color.g, color.b); }
        for (let i = 0; i < p.count; i++) bld.idx.push(base + i);
      }
      if (hb.pos.length) {
        const m = new THREE.MeshStandardMaterial({ color: C('#222831'), roughness: 0.6, metalness: 0.3, vertexColors: true });
        const mesh = new THREE.Mesh(hb.toGeometry(), m); gDecor.add(mesh);
        const terminal = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true }));
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(lb.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(lb.nor, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(lb.uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(lb.col, 3)); geo.setIndex(lb.idx);
        const lm2 = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true })); gDecor.add(lm2);
      }
    }
    // ---------- 9) 하늘 돔 / 구름 / 조명 ----------
    const skyGeo = new THREE.SphereGeometry(1750, 32, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uTop: { value: new THREE.Color('#231a55') }, uMid: { value: new THREE.Color('#8f3d7c') }, uHor: { value: new THREE.Color('#ffb45c') },
        uSunColor: { value: new THREE.Color('#ffae63') }, uSunDir: { value: new THREE.Vector3(-0.58, 0.25, 0.58).normalize() }, uNight: uniforms.uNight,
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

    const cloudTex = new THREE.CanvasTexture(Tex.cloudTexture());
    const clouds = [];
    for (let i = 0; i < 10; i++) {
      const ang = i / 10 * Math.PI * 2 + hashF(i * 1.7) * 0.4, rad = 650 + hashF(i * 2.9) * 500;
      const m = new THREE.SpriteMaterial({ map: cloudTex, color: C('#ffb49c'), transparent: true, opacity: 0.8, depthWrite: false, fog: false });
      const sp = new THREE.Sprite(m); const sc = 170 + hashF(i * 5.1) * 190;
      sp.scale.set(sc, sc * 0.45, 1); sp.position.set(Math.cos(ang) * rad, 170 + hashF(i * 3.3) * 150, Math.sin(ang) * rad);
      scene.add(sp); clouds.push(sp);
    }
    W.clouds = clouds;

    const hemi = new THREE.HemisphereLight(C('#ffb88c'), C('#4c3c60'), 0.62); scene.add(hemi);
    const fill = new THREE.DirectionalLight(C('#ffd2b0'), 0.45); fill.castShadow = false; scene.add(fill); scene.add(fill.target);
    W.fill = fill;
    const sun = new THREE.DirectionalLight(C('#ffae63'), 2.9);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const sc2 = sun.shadow.camera; sc2.near = 10; sc2.far = 520; sc2.left = -62; sc2.right = 62; sc2.top = 62; sc2.bottom = -62;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.08;
    scene.add(sun); scene.add(sun.target);
    W.hemi = hemi; W.sun = sun;
    scene.fog = new THREE.FogExp2(C('#d98a74'), 0.0013);

    // ---------- 테마 적용 ----------
    let curTheme = 'sunset';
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
      mats.water.color.set(t.water);
      if (mats.water.envMap) mats.water.envMapIntensity = 1.0 + t.env * 0.6;
      mats.glass.envMapIntensity = t.glassEnv;
      mats.lit.color.set(t.windowColor);
      for (const m of signMatShop) m.emissiveIntensity = t.signEmissive;
      for (const m of signMatVert) m.emissiveIntensity = t.signEmissive * 0.95;
      for (const m of signMatLabel) m.emissiveIntensity = 0.05 + t.signEmissive * 0.10;
      if (W.lampHeadMat) { W.lampHeadMat.emissiveIntensity = 0.15 + t.lamp * 4.4; W.lampHeadMat.color.set(t.lamp > 0.5 ? '#ffe3ad' : '#d8d5cf'); }
      if (W.lampGlow) { W.lampGlow.opacity = t.glow * 0.9; W.lampGlow.color.set(t.lampGlow); }
      if (W.lampConeMat) { W.lampConeMat.opacity = t.lampCone; W.lampConeMat.color.set(t.lampGlow); }
      if (W.lampPoolMat) { W.lampPoolMat.opacity = t.lampCone * 1.9; W.lampPoolMat.color.set(t.lampGlow); }
      if (W.schoolSignMat) W.schoolSignMat.emissiveIntensity = t.night * 1.1 + (name === 'sunset' ? 0.25 : 0);
      if (W.gateSignMat) W.gateSignMat.emissiveIntensity = 0.2 + t.night * 1.2;
      clouds.forEach(c => { c.material.color.set(t.cloud); c.material.opacity = t.cloudOpacity; });
      W.themeData = t;
    };
    W.THEMES = THEMES;
    W.photoMode = false; // v3: 위성사진 바닥 없음(호환용)
    W.setPhotoMode = function () {};
    W.setSatellite = function () {};

    // ---------- update ----------
    let camera = null;
    W.update = function (dt, time, focus) {
      uniforms.uTime.value = time;
      sky.position.copy(camera.position);
      const sd = skyMat.uniforms.uSunDir.value;
      sun.position.set(focus.x + sd.x * 260, sd.y * 260 + 20, focus.z + sd.z * 260);
      sun.target.position.set(focus.x, 0, focus.z); sun.target.updateMatrixWorld();
      fill.position.set(focus.x - sd.x * 120, 90, focus.z - sd.z * 120);
      fill.target.position.set(focus.x, 0, focus.z); fill.target.updateMatrixWorld();
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i]; c.position.x += dt * (2 + (i % 3)); if (c.position.x > 1250) c.position.x = -1250;
      }
      surf.water.map.offset.x = time * 0.012; surf.water.normalMap.offset.y = time * 0.02;
      if (W.flag) W.flag.rotation.z = Math.sin(time * 1.3) * 0.04;
    };
    W.setCamera = (cam) => { camera = cam; };
    W.rebuildEnv = function () {
      const t = makeEnvironment(renderer); W.envTex = t;
      mats.water.envMap = t; mats.water.needsUpdate = true;
      mats.glass.envMap = t; mats.glass.needsUpdate = true;
      mats.detail.envMap = t; mats.detail.needsUpdate = true;
      return t;
    };
    // ---------- v7: 실측 간판 런타임 교체(reloadSigns) — v4/v5 구조 100% 호환 + v7 구조(층수·펫) ----------
    function collectSignRequests() {
      const H = [], V = [], L = [];
      for (const D of defs) {
        if (!D) continue;
        const b = D.b, front = D.front, h = D.h;
        if (D.dongLabel && front) {
          const lw = Math.min(Math.max(2.6, front.len * 0.42), 4.6), lh = 1.3;
          const yC = h - (D.style === 'apartment' ? 2.1 : 1.6);
          if (yC - lh / 2 > 3.0) {
            const sC = front.len * 0.5, off = 0.055, p = wallPoint(front, sC, yC, off);
            L.push({ text: D.dongLabel.text, style: 'dong', sub: '', w: lw, h: lh, cx: p[0], cy: yC, cz: p[2], n: [front.nx, front.nz], t: [front.tx, front.tz], kind: 'label', labelType: 'dong', buildingId: b.id, anchored: true, wallGap: off });
          }
        }
        if (D.complexLabel && front && front.len >= 4 && h >= 10) {
          const lw = Math.min(Math.max(3.2, front.len * 0.46), 6.0), lh = 1.15;
          const yC = Math.min(6.2, h - 3.6);
          if (yC - lh / 2 > 4.65 && yC + lh / 2 < h - 1.0) {
            const off = 0.058, p = wallPoint(front, front.len * 0.5, yC, off);
            L.push({ text: D.complexLabel.text, style: 'building', sub: '', w: lw, h: lh, cx: p[0], cy: yC, cz: p[2], n: [front.nx, front.nz], t: [front.tx, front.tz], kind: 'label', labelType: 'complex', buildingId: b.id, anchored: true, wallGap: off });
          }
        }
        if (D.signSlots && D.signSlots.length) {
          const signH = 0.92, off = 0.085;
          for (const sl of D.signSlots) {
            const fl = sl.item.floor || 0;
            const yC = signHeightForFloor(fl, h, signH);
            if (yC === null) continue;
            const e = sl.edge, p = wallPoint(e, sl.sC, yC, off);
            H.push({ text: sl.item.name, sub: sl.item.sub || '', style: sl.item.style || 'general', w: sl.w, h: signH, cx: p[0], cy: yC, cz: p[2], n: [e.nx, e.nz], t: [e.tx, e.tz], kind: 'horizontal', buildingId: b.id, anchored: true, wallGap: off, buildingName: D.name || '', real: sl.item.real === true, floor: fl, floorBand: Math.max(1, Math.min(SIGN_MAX_FLOOR, fl || 1)), pet: sl.item.pet === true, petSubtype: sl.item.petSubtype || '' });
          }
        }
        if (D.vsign && D.vsign.edge) {
          const fe = D.vsign.edge, vh = 2.05, faceW = 0.62, thick = 0.14, sC = D.vsign.sC;
          const yC = clamp(Math.min(h - 1.2, 6.35), 4.75, 7.0);
          const distOut = 0.13 + faceW / 2;
          const p = wallPoint(fe, sC, yC, distOut);
          const bp = wallPoint(fe, sC, yC + vh / 2 - 0.15, 0.08);
          V.push({ text: D.vsign.text, style: D.vsign.style, sub: '', w: faceW, h: vh, cx: p[0], cy: yC, cz: p[2], n: [fe.nx, fe.nz], t: [fe.tx, fe.tz], kind: 'vertical', buildingId: b.id, anchored: true, wallGap: distOut - faceW / 2, thick, _bracket: bp });
        }
      }
      return { H, V, L };
    }
    function rebuildSignMeshes(reqs) {
      const frameB = new Builder();
      for (const r of reqs.H) addBoxTN(frameB, r.cx - r.n[0] * 0.052, r.cy, r.cz - r.n[1] * 0.052, r.t, r.n, r.w + 0.12, r.h + 0.1, 0.07, C('#20242a'));
      for (const r of reqs.V) {
        addBoxTN(frameB, r.cx, r.cy, r.cz, r.t, r.n, (r.thick || 0.14) + 0.03, r.h + 0.05, r.w + 0.04, C('#23262b'));
        if (r._bracket) addBoxTN(frameB, r._bracket[0], r._bracket[1], r._bracket[2], r.t, r.n, 0.06, 0.1, 0.22, C('#2c3036'));
      }
      if (frameB.pos.length) {
        const fm = new THREE.Mesh(frameB.toGeometry(), mats.frame); fm.name = 'signFrames'; fm.castShadow = true; fm.receiveShadow = false; gSigns.add(fm);
      }
      hSignReqs.length = 0; vSignReqs.length = 0; labelReqs.length = 0;
      for (const r of reqs.H) hSignReqs.push(r);
      for (const r of reqs.V) vSignReqs.push(r);
      for (const r of reqs.L) labelReqs.push(r);
      buildAtlasMeshes(hSignReqs, { cellW: 320, cellH: 80, cols: 4, rows: 16, chunk: 64 }, signMatShop);
      buildAtlasMeshes(labelReqs, { cellW: 320, cellH: 80, cols: 4, rows: 16, chunk: 64 }, signMatLabel);
      buildAtlasMeshes(vSignReqs, { cellW: 80, cellH: 256, cols: 8, rows: 6, chunk: 48, vertical: true }, signMatVert);
      signList.length = 0;
      for (const r of hSignReqs) pushSignRecord(r);
      for (const r of vSignReqs) pushSignRecord(r);
      for (const r of labelReqs) pushSignRecord(r);
      W.signs = signList;
      W.signMats = { shop: signMatShop, label: signMatLabel, vertical: signMatVert };
      W._refreshSignInfo();
    }
    W.reloadSigns = function (data) {
      try {
        const norm = normalizeRealSigns(data);
        if (!norm.places.length) return { ok: false, reason: 'no_places', signInfo: W.signInfo || null, meta: realSignMeta };
        REAL_SIGN_DATA = norm.places; REAL_APT_DATA = norm.apartments;
        realSignMeta.sourceKind = norm.kind; realSignMeta.dataVersion = norm.version || '';
        layoutSigns(REAL_SIGN_DATA, REAL_APT_DATA);
        const plaqueMats = signMatLabel.filter(m => m && m.userData && m.userData.schoolPlaque);
        for (let i = gSigns.children.length - 1; i >= 0; i--) {
          const c = gSigns.children[i]; gSigns.remove(c);
          if (c.geometry && c.geometry.dispose) { try { c.geometry.dispose(); } catch (e) {} }
          if (c.material) { const ms = Array.isArray(c.material) ? c.material : [c.material]; for (const m of ms) { if (m.map && m.map.dispose) { try { m.map.dispose(); } catch (e) {} } if (m.dispose) { try { m.dispose(); } catch (e) {} } } }
        }
        signMatShop.length = 0; signMatLabel.length = 0; signMatVert.length = 0;
        for (const m of plaqueMats) signMatLabel.push(m);
        rebuildSignMeshes(collectSignRequests());
        W.applyTheme(curTheme);
        return { ok: true, signInfo: W.signInfo, meta: realSignMeta, signs: signList.length, petSpots: (W.petSpots || []).length };
      } catch (err) { return { ok: false, reason: String((err && err.message) || err), meta: realSignMeta }; }
    };
    W.getSignSource = function () { return { kind: realSignMeta.sourceKind, version: realSignMeta.dataVersion, places: REAL_SIGN_DATA.length, apartments: REAL_APT_DATA.length }; };
    window.V7World = Object.assign(window.V7World || {}, {
      world: W, reloadSigns: W.reloadSigns, getSignInfo: function () { return W.signInfo; }, getSignMeta: function () { return realSignMeta; },
      getPetSpots: function () { return (W.petSpots || []).slice(); }, getSignSource: W.getSignSource,
      parseFloorNumber: parseFloorNumber, signHeightForFloor: signHeightForFloor, normalizeRealSigns: normalizeRealSigns,
    });
    W.applyTheme('day'); // v5: 실제 동네 형태·색을 왜곡하지 않는 자연광을 기본값으로 사용
    return W;
  }

  global.World = { build, THEMES, Builder, pointInPoly, polyCentroid, normalizeRealSigns, parseFloorNumber, signHeightForFloor };
})(window);
