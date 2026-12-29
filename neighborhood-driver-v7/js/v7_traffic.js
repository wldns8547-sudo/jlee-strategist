/* ==========================================================================
 * 멍멍골목 v7.2 — v7_traffic.js
 *  · AI 도로 배경 통행 차량 시스템 (플레이어 탑승 차량 아님 · Three.js r159)
 *      - data/jungsan_osm.js 의 roads(drive) 로 주행 그래프(교차점 분할·T자 분할) 생성
 *      - crossings(횡단보도)를 그래프 엣지에 투영해 정지선 위치로 사용
 *      - 우측통행 레인 오프셋(교차점 부근 taper), 둥근 3D 카툰(파스텔) 차량 12~20대
 *      - 차종 5종: compact(경차) · sedan(세단) · suv(SUV) · bus(시내버스) · shuttle(스쿨존 셔틀)
 *      - MeshToonMaterial + 3단 DataTexture(NearestFilter) 툰 쉐이딩 — 재질 1종 공유,
 *        바퀴 지오메트리 공유, 차체는 차량별 병합 지오메트리 1개 → 차량당 드로우콜 5
 *      - AI: 횡단보도 앞 감속·정차(보행자/플레이어/강아지 근접 시) · 스쿨존 30km/h(8.33m/s) ·
 *            플레이어·강아지 근접 급정거 + 경적(onHonk) · 무단횡단 긴장 이벤트(onDanger/onNearMiss) ·
 *            차간거리 유지(앞차 추종 감속/정차)
 *  · 공개 API (window.V7Traffic):
 *      init(scene, osmData, opts), update(dt, playerCtx), setCount(n), setSchoolZone(zone),
 *      getVehicles(), getStats(), pause(), resume(), dispose()
 *      + 확장: setHooks(hooks), getGraph(), VERSION
 *    playerCtx = { x, z, onRoad, onCrosswalk, dogX, dogZ, terrainHeightFn } (일부/전체 생략 가능)
 *    opts = { count:16, onHonk, onNearMiss, onDanger, hooks:{...}, schoolZone, schoolSpeed:8.33,
 *             crosswalkSpeed:3.2, seed:1234, avoid:[x,z], terrainHeightFn, groundY:0.02, ... }
 * ========================================================================== */
(function (root) {
  'use strict';

  var VERSION = '7.2.0';
  var KMH = 3.6;

  var TYPE_ORDER = ['compact', 'sedan', 'suv', 'compact', 'shuttle', 'sedan', 'bus', 'suv', 'compact', 'shuttle', 'sedan', 'suv', 'compact', 'bus', 'shuttle', 'sedan', 'suv', 'compact', 'shuttle', 'sedan'];

  var TYPE_SPECS = {
    compact: { id: 'compact', label: '경차', len: 3.25, wid: 1.58, bodyH: 0.92, roofH: 0.62, wheelR: 0.29, wheelBase: 2.0, track: 1.30, cruise: 8.4, accel: 2.6, decel: 3.9, brake: 8.2, weight: 1,
      palette: ['#ffd6a5', '#bde0fe', '#cdb4db', '#a8e6cf', '#ffe0e9'] },
    sedan: { id: 'sedan', label: '세단', len: 4.45, wid: 1.78, bodyH: 0.84, roofH: 0.62, wheelR: 0.34, wheelBase: 2.72, track: 1.50, cruise: 10.4, accel: 2.4, decel: 3.6, brake: 7.8, weight: 1,
      palette: ['#a9c7ff', '#ffe5b4', '#ffc9c9', '#d0f4de', '#e4d6ff'] },
    suv: { id: 'suv', label: 'SUV', len: 4.65, wid: 1.94, bodyH: 1.04, roofH: 0.78, wheelR: 0.39, wheelBase: 2.82, track: 1.62, cruise: 9.6, accel: 2.2, decel: 3.5, brake: 7.4, weight: 1,
      palette: ['#b7cf9a', '#f3d5a5', '#a5b4fc', '#f7b2ad', '#bfe3dc'] },
    bus: { id: 'bus', label: '시내버스', len: 9.4, wid: 2.46, bodyH: 2.05, roofH: 0.55, wheelR: 0.47, wheelBase: 5.5, track: 2.06, cruise: 8.8, accel: 1.6, decel: 2.8, brake: 6.2, weight: 1,
      palette: ['#6ec6d9', '#7fb3e8', '#8fd3b6'] },
    shuttle: { id: 'shuttle', label: '스쿨존 셔틀', len: 5.95, wid: 2.12, bodyH: 1.68, roofH: 0.5, wheelR: 0.41, wheelBase: 3.6, track: 1.80, cruise: 7.8, accel: 1.9, decel: 3.0, brake: 6.8, weight: 1,
      palette: ['#ffd23f', '#ffcf4a', '#ffd95e'] }
  };

  var DEFAULTS = {
    count: 16, minCount: 12, maxCount: 20, seed: 1234,
    schoolSpeed: 30 / 3.6,      // 30km/h = 8.333 m/s
    crosswalkSpeed: 3.2,        // 횡단보도 접근/통과 서행(m/s, 약 11.5km/h)
    schoolZoneRadius: 130,      // 중산초 중심 반경(m) — opts.schoolZone 로 대체 가능
    crosswalkStopMargin: 2.0,   // 정지선(횡단보도 가장자리) + 차량 앞범퍼 여유
    crosswalkLook: 40,          // 횡단보도 감속 판단 전방 거리(m)
    pedestrianLook: 3.5,        // 횡단보도 보행자 영향 반경(진행방향 여유)
    pedestrianAcrossPad: 2.5,   // 횡단보도 보행자 영향 반경(폭 방향 여유)
    proximityPad: 0.85,         // 플레이어/강아지 근접 급정거 폭 여유(m)
    honkCooldown: 4.0,          // 차량별 경적 쿨다운(s)
    honkMinGap: 0.35,           // 전역 경적 최소 간격(s)
    dangerCooldown: 3.0,        // 차량별 위험 이벤트 쿨다운(s)
    nearMissCooldown: 3.0,
    minGap: 2.2,                // 차간 최소 거리(m)
    laneBlend: 5.0,             // 교차점 레인 오프셋 taper 거리(m)
    groundY: 0.02,
    maxDt: 0.1
  };

  var STATE = {
    inited: false, paused: false, scene: null, root: null, osmData: null,
    opts: {}, hooks: {}, assets: null,
    graph: null, crosswalks: [], vehicles: [], nextId: 1,
    clock: 0, updates: 0,
    schoolZone: null, schoolSpeed: 30 / 3.6, crosswalkSpeed: 3.2,
    stats: null, eventCounts: { honk: 0, danger: 0, nearMiss: 0 }, honkGate: 0,
    rand: null, lastEvents: [], avoid: null, terrainHeightFn: null, groundY: 0.02,
    targetCount: 16
  };

  /* -------------------------------------------------------------- 유틸 */
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function num(v, d) { return isNum(+v) ? +v : d; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function smoothstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function angDiff(a, b) { var d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function parseHex(hex) {
    var h = String(hex || '#ffffff').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.substr(0, 2), 16) / 255, g = parseInt(h.substr(2, 2), 16) / 255, b = parseInt(h.substr(4, 2), 16) / 255;
    function s2l(u) { return u <= 0.04045 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4); }
    return [s2l(r), s2l(g), s2l(b)];
  }
  function shade(hex, k) {
    // k>0 밝게, k<0 어둡게 (간단 색조)
    var h = String(hex).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.substr(0, 2), 16), g = parseInt(h.substr(2, 2), 16), b = parseInt(h.substr(4, 2), 16);
    var f = function (v) { return clamp(Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)), 0, 255); };
    var to = function (v) { return ('0' + v.toString(16)).slice(-2); };
    return '#' + to(f(r)) + to(f(g)) + to(f(b));
  }
  function dist2(ax, az, bx, bz) { return Math.hypot(bx - ax, bz - az); }

  /* -------------------------------------------------------------- 지오메트리 병합 빌더 */
  function Merger() { this.p = []; this.n = []; this.c = []; this.tris = 0; }
  Merger.prototype.addGeom = function (geom, matrix, color) {
    var g = geom.index ? geom.toNonIndexed() : geom;
    var pos = g.attributes.position, nrm = g.attributes.normal;
    var col = parseHex(color);
    var e = matrix.elements;
    var nm = new THREE.Matrix3().getNormalMatrix(matrix).elements;
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      this.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      var nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i);
      var tx = nm[0] * nx + nm[3] * ny + nm[6] * nz, ty = nm[1] * nx + nm[4] * ny + nm[7] * nz, tz = nm[2] * nx + nm[5] * ny + nm[8] * nz;
      var tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
      this.n.push(tx / tl, ty / tl, tz / tl);
      this.c.push(col[0], col[1], col[2]);
    }
    this.tris += pos.count / 3;
    if (g !== geom) { try { g.dispose(); } catch (e2) {} }
  };
  Merger.prototype.addPrim = function (primKey, px, py, pz, sx, sy, sz, color, rotX, rotY, rotZ) {
    var A = STATE.assets;
    var geo = A.prims[primKey];
    var m = new THREE.Matrix4();
    var q = new THREE.Quaternion();
    if (rotX || rotY || rotZ) q.setFromEuler(new THREE.Euler(rotX || 0, rotY || 0, rotZ || 0));
    m.compose(new THREE.Vector3(px, py, pz), q, new THREE.Vector3(sx, sy, sz));
    this.addGeom(geo, m, color);
  };
  Merger.prototype.toGeometry = function () {
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  };

  /* -------------------------------------------------------------- 공유 자산 */
  function createAssets() {
    if (STATE.assets) return STATE.assets;
    // 3단 툰 그라데이션 (NearestFilter)
    var tex = null;
    try {
      var data = new Uint8Array([86, 172, 255]);
      tex = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
      tex.minFilter = THREE.NearestFilter; tex.magFilter = THREE.NearestFilter;
      tex.generateMipmaps = false; tex.needsUpdate = true;
    } catch (e) { tex = null; }
    var matOpts = { vertexColors: true };
    if (tex) matOpts.gradientMap = tex;
    var toonMat = new THREE.MeshToonMaterial(matOpts);

    var prims = {
      sphere: new THREE.SphereGeometry(1, 12, 8),
      capsule: new THREE.CapsuleGeometry(1, 1, 4, 12),
      box: new THREE.BoxGeometry(1, 1, 1),
      cyl: new THREE.CylinderGeometry(1, 1, 1, 14)
    };
    // 휠 단위 지오메트리 (반지름 1, 축 X, 폭 1) — 타이어 + 허브 병합
    var wm = new Merger();
    var mTire = new THREE.Matrix4().compose(new THREE.Vector3(0, 0, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)), new THREE.Vector3(1, 1, 1));
    wm.addGeom(prims.cyl, mTire, '#30353b');
    var mHub = new THREE.Matrix4().compose(new THREE.Vector3(0, 0, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)), new THREE.Vector3(1.04, 0.56, 0.56));
    wm.addGeom(prims.cyl, mHub, '#e3e7ea');
    var mCap = new THREE.Matrix4().compose(new THREE.Vector3(0, 0, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)), new THREE.Vector3(1.06, 0.2, 0.2));
    wm.addGeom(prims.cyl, mCap, '#b9c0c6');
    var wheelGeo = wm.toGeometry();

    STATE.assets = { gradientTex: tex, toonMat: toonMat, prims: prims, wheelGeo: wheelGeo, trisPerWheel: wm.tris };
    return STATE.assets;
  }

  /* -------------------------------------------------------------- 그래프 구축 */
  function buildGraph(DATA, opt) {
    var tol = opt.tol != null ? opt.tol : 3.0;
    var clusterTol = opt.clusterTol != null ? opt.clusterTol : 2.4;
    var minW = opt.minW != null ? opt.minW : 6.0;
    var roads = (DATA.roads || []).filter(function (r) { return r.drive && !r.tunnel && !r.bridge && r.w >= minW && r.hw !== 'service' && r.pts && r.pts.length >= 2; });
    var polys = roads.map(function (r) {
      var cum = [0];
      for (var i = 1; i < r.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]));
      return { road: r, pts: r.pts.map(function (p) { return [p[0], p[1]]; }), cum: cum, len: cum[cum.length - 1] };
    });
    function projectToPoly(poly, x, z) {
      var best = { d: 1e9 }; var pts = poly.pts, cum = poly.cum;
      for (var i = 1; i < pts.length; i++) {
        var a = pts[i - 1], b = pts[i]; var dx = b[0] - a[0], dz = b[1] - a[1]; var l2 = dx * dx + dz * dz; if (l2 < 1e-9) continue;
        var t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1);
        var px = a[0] + dx * t, pz = a[1] + dz * t; var d = Math.hypot(x - px, z - pz);
        if (d < best.d) { best = { d: d, s: cum[i - 1] + Math.sqrt(l2) * t, px: px, pz: pz, seg: i - 1 }; }
      }
      return best;
    }
    var splits = polys.map(function (p) { return [0, p.len]; });
    var a, b, end;
    for (a = 0; a < polys.length; a++) {
      var P = polys[a];
      for (var ei = 0; ei < 2; ei++) {
        end = ei === 0 ? P.pts[0] : P.pts[P.pts.length - 1];
        for (b = 0; b < polys.length; b++) {
          if (a === b) continue;
          var pr = projectToPoly(polys[b], end[0], end[1]);
          if (pr.d <= tol) splits[b].push(pr.s);
        }
      }
    }
    for (a = 0; a < polys.length; a++) for (b = a + 1; b < polys.length; b++) {
      var A = polys[a], B = polys[b];
      for (var i = 1; i < A.pts.length; i++) for (var j = 1; j < B.pts.length; j++) {
        var p = A.pts[i - 1], p2 = A.pts[i], q = B.pts[j - 1], q2 = B.pts[j];
        var rx = p2[0] - p[0], rz = p2[1] - p[1], sx = q2[0] - q[0], sz = q2[1] - q[1];
        var den = rx * sz - rz * sx; if (Math.abs(den) < 1e-9) continue;
        var t1 = ((q[0] - p[0]) * sz - (q[1] - p[1]) * sx) / den;
        var t2 = ((q[0] - p[0]) * rz - (q[1] - p[1]) * rx) / den;
        if (t1 >= -0.02 && t1 <= 1.02 && t2 >= -0.02 && t2 <= 1.02) {
          var ix = p[0] + rx * t1, iz = p[1] + rz * t1;
          var pa = projectToPoly(A, ix, iz), pb = projectToPoly(B, ix, iz);
          if (pa.d <= 1.0 && pb.d <= 1.0) { splits[a].push(pa.s); splits[b].push(pb.s); }
        }
      }
    }
    function pointAt(poly, s) {
      var pts = poly.pts, cum = poly.cum;
      for (var i = 1; i < pts.length; i++) {
        if (s <= cum[i] + 1e-6) {
          var seg = cum[i] - cum[i - 1] || 1e-9; var t = clamp((s - cum[i - 1]) / seg, 0, 1);
          return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
        }
      }
      return pts[pts.length - 1].slice();
    }
    var subEdges = [];
    for (a = 0; a < polys.length; a++) {
      var pp = polys[a];
      var sp = splits[a].filter(function (s) { return s >= -0.01 && s <= pp.len + 0.01; }).sort(function (x, y) { return x - y; });
      var merged = [];
      for (var q1 = 0; q1 < sp.length; q1++) if (!merged.length || Math.abs(sp[q1] - merged[merged.length - 1]) > 0.6) merged.push(sp[q1]);
      if (merged[0] > 0.3) merged.unshift(0);
      if (merged[merged.length - 1] < pp.len - 0.3) merged.push(pp.len);
      for (var k = 0; k < merged.length - 1; k++) {
        var s0 = merged[k], s1 = merged[k + 1]; if (s1 - s0 < 0.5) continue;
        var pts = [pointAt(pp, s0)];
        for (var vi = 1; vi < pp.pts.length - 1; vi++) { var cs = pp.cum[vi]; if (cs > s0 + 0.05 && cs < s1 - 0.05) pts.push(pp.pts[vi].slice()); }
        pts.push(pointAt(pp, s1));
        var L = 0; for (var pi = 1; pi < pts.length; pi++) L += Math.hypot(pts[pi][0] - pts[pi - 1][0], pts[pi][1] - pts[pi - 1][1]);
        subEdges.push({ roadId: pp.road.id, name: pp.road.name || '', hw: pp.road.hw || '', w: pp.road.w, oneway: !!pp.road.oneway, pts: pts, len: L, aPt: pts[0], bPt: pts[pts.length - 1] });
      }
    }
    // 노드 클러스터 (union-find)
    var cands = [];
    for (var se = 0; se < subEdges.length; se++) { cands.push({ e: se, end: 0 }); cands.push({ e: se, end: 1 }); }
    var uf = cands.map(function (_, i) { return i; });
    function find(i) { while (uf[i] !== i) { uf[i] = uf[uf[i]]; i = uf[i]; } return i; }
    function union(i, j) { var ra = find(i), rb = find(j); if (ra !== rb) uf[ra] = rb; }
    function candPt(c) { return c.end === 0 ? subEdges[c.e].aPt : subEdges[c.e].bPt; }
    for (var ci = 0; ci < cands.length; ci++) for (var cj = ci + 1; cj < cands.length; cj++) {
      var pc = candPt(cands[ci]), qc = candPt(cands[cj]);
      if (Math.hypot(pc[0] - qc[0], pc[1] - qc[1]) <= clusterTol) union(ci, cj);
    }
    var clusters = new Map();
    for (var ck = 0; ck < cands.length; ck++) { var rt = find(ck); if (!clusters.has(rt)) clusters.set(rt, { pts: [], items: [] }); var cl = clusters.get(rt); cl.pts.push(candPt(cands[ck])); cl.items.push(ck); }
    var nodes = [], nodeOfCluster = new Map(), nid = 0;
    clusters.forEach(function (cl, key) {
      var sx = 0, sz = 0; for (var i2 = 0; i2 < cl.pts.length; i2++) { sx += cl.pts[i2][0]; sz += cl.pts[i2][1]; }
      nodes.push({ id: nid, x: sx / cl.pts.length, z: sz / cl.pts.length, edges: [] });
      nodeOfCluster.set(key, nid); nid++;
    });
    for (var cc = 0; cc < cands.length; cc++) {
      var n = nodeOfCluster.get(find(cc));
      var ed = subEdges[cands[cc].e];
      if (cands[cc].end === 0) ed.a = n; else ed.b = n;
    }
    for (var e3 = 0; e3 < subEdges.length; e3++) {
      var E = subEdges[e3]; E.id = e3;
      // 누적길이·세그먼트
      var cum2 = [0];
      for (var pv = 1; pv < E.pts.length; pv++) cum2.push(cum2[pv - 1] + Math.hypot(E.pts[pv][0] - E.pts[pv - 1][0], E.pts[pv][1] - E.pts[pv - 1][1]));
      E.cum = cum2; E.len = cum2[cum2.length - 1];
      // 차로 수/오프셋 (우측통행)
      var laneCount = E.w >= 15 ? 2 : 1;
      E.laneCount = laneCount;
      E.laneOffsets = laneCount === 1 ? [clamp(E.w * 0.24, 1.15, 2.3)] : [clamp(E.w * 0.14, 1.6, 2.8), clamp(E.w * 0.30, 3.4, 5.4)];
      E.crosswalks = [];
      nodes[E.a].edges.push({ edgeId: e3, end: 0 });
      nodes[E.b].edges.push({ edgeId: e3, end: 1 });
    }
    // 컴포넌트
    var comp = new Array(nodes.length).fill(-1), cid = 0;
    for (var cn = 0; cn < nodes.length; cn++) {
      if (comp[cn] >= 0) continue;
      var stack = [cn]; comp[cn] = cid;
      while (stack.length) {
        var cur = nodes[stack.pop()];
        for (var ae = 0; ae < cur.edges.length; ae++) {
          var ee = subEdges[cur.edges[ae].edgeId];
          var other = ee.a === cur.id ? ee.b : ee.a;
          if (comp[other] < 0) { comp[other] = cid; stack.push(other); }
        }
      }
      cid++;
    }
    // 최대 컴포넌트
    var compSize = new Array(cid).fill(0);
    for (var q2 = 0; q2 < nodes.length; q2++) compSize[comp[q2]]++;
    var mainComp = 0; for (var c3 = 1; c3 < cid; c3++) if (compSize[c3] > compSize[mainComp]) mainComp = c3;
    for (var q3 = 0; q3 < nodes.length; q3++) nodes[q3].comp = comp[q3];
    for (var e4 = 0; e4 < subEdges.length; e4++) subEdges[e4].comp = comp[subEdges[e4].a];
    return { nodes: nodes, edges: subEdges, mainComp: mainComp, roadCount: roads.length };
  }

  /* -------------------------------------------------------------- 횡단보도 매핑 */
  function mapCrosswalks(graph, DATA) {
    var out = [];
    var crossings = DATA.crossings || [];
    function projectEdge(e, x, z) {
      var best = { d: 1e9 }; var pts = e.pts, cum = e.cum;
      for (var i = 1; i < pts.length; i++) {
        var a = pts[i - 1], b = pts[i]; var dx = b[0] - a[0], dz = b[1] - a[1]; var l2 = dx * dx + dz * dz; if (l2 < 1e-9) continue;
        var t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1);
        var px = a[0] + dx * t, pz = a[1] + dz * t; var d = Math.hypot(x - px, z - pz);
        if (d < best.d) { var l = Math.sqrt(l2); best = { d: d, s: cum[i - 1] + l * t, px: px, pz: pz, tx: dx / l, tz: dz / l }; }
      }
      return best;
    }
    for (var i = 0; i < crossings.length; i++) {
      var cr = crossings[i]; if (!cr || !isNum(cr[0]) || !isNum(cr[1])) continue;
      var best = null;
      for (var ei = 0; ei < graph.edges.length; ei++) {
        var e = graph.edges[ei];
        if (e.comp !== graph.mainComp) continue;
        var pr = projectEdge(e, cr[0], cr[1]);
        if (pr.d <= e.w / 2 + 1.0 && (!best || pr.d < best.d)) best = { e: e, pr: pr, d: pr.d };
      }
      if (!best) continue;
      var e2 = best.e, pr2 = best.pr;
      var across = Math.min(e2.w - 1.0, 20);
      var cw = {
        id: 'tcw-' + i, srcIndex: i, edgeId: e2.id, s: pr2.s, x: cr[0], z: cr[1],
        tx: pr2.tx, tz: pr2.tz, nx: pr2.tz, nz: -pr2.tx,
        across: across, halfAcross: across / 2, halfLen: 2.0, roadId: e2.roadId, roadName: e2.name || '', roadW: e2.w
      };
      e2.crosswalks.push(cw);
      out.push(cw);
    }
    // 같은 엣지 내 s 정렬
    for (var e5 = 0; e5 < graph.edges.length; e5++) graph.edges[e5].crosswalks.sort(function (a, b) { return a.s - b.s; });
    return out;
  }

  /* -------------------------------------------------------------- 스쿨존 */
  function defaultSchoolZone(DATA, radius) {
    if (!DATA || !DATA.school) return null;
    var poly = DATA.school.polygon;
    if (Array.isArray(poly) && poly.length >= 3) {
      var cx = 0, cz = 0, i;
      for (i = 0; i < poly.length; i++) { cx += poly[i][0]; cz += poly[i][1]; }
      cx /= poly.length; cz /= poly.length;
      var maxD = 0; for (i = 0; i < poly.length; i++) maxD = Math.max(maxD, Math.hypot(poly[i][0] - cx, poly[i][1] - cz));
      return { x: cx, z: cz, radius: Math.max(radius || DEFAULTS.schoolZoneRadius, maxD * 1.6), source: 'school.polygon', name: DATA.school.name || '중산초등학교' };
    }
    if (DATA.school.gate) return { x: DATA.school.gate[0], z: DATA.school.gate[1], radius: radius || DEFAULTS.schoolZoneRadius, source: 'school.gate', name: DATA.school.name || '중산초등학교' };
    return null;
  }
  function normZone(zone) {
    if (zone === null || zone === false) return null;
    if (typeof zone !== 'object') return null;
    var x, z, r, name;
    if (Array.isArray(zone.center)) { x = zone.center[0]; z = zone.center[1]; }
    else if (zone.center && typeof zone.center === 'object') { x = zone.center.x; z = zone.center.z; }
    else if (Array.isArray(zone.polygon) && zone.polygon.length >= 3) {
      var sx = 0, sz = 0, md = 0; for (var i = 0; i < zone.polygon.length; i++) { sx += zone.polygon[i][0]; sz += zone.polygon[i][1]; }
      x = sx / zone.polygon.length; z = sz / zone.polygon.length;
      for (var j = 0; j < zone.polygon.length; j++) md = Math.max(md, Math.hypot(zone.polygon[j][0] - x, zone.polygon[j][1] - z));
      r = zone.radius != null ? zone.radius : md * 1.4;
    } else { x = zone.x; z = zone.z; r = zone.radius != null ? zone.radius : zone.r; }
    if (!isNum(+x) || !isNum(+z)) return null;
    r = num(r, DEFAULTS.schoolZoneRadius);
    return { x: +x, z: +z, radius: Math.max(5, r), name: zone.name || '스쿨존', source: 'custom' };
  }

  /* -------------------------------------------------------------- 차량 3D 모델 */
  function buildVehicleMesh(type, colorIdx, assets) {
    var S = TYPE_SPECS[type] || TYPE_SPECS.sedan;
    var body = S.palette[colorIdx % S.palette.length];
    var accent = S.id === 'shuttle' ? '#2e9e5b' : shade(body, -0.30);
    var roofCol = S.id === 'bus' ? '#f4f7f8' : (S.id === 'shuttle' ? '#ffe07a' : shade(body, 0.34));
    var glass = '#2f4660', glassLight = '#86aecb';
    var white = '#ffffff', dark = '#1d2126';
    var M = new Merger();
    var L = S.len, W = S.wid, bH = S.bodyH, rH = S.roofH, wR = S.wheelR, wb = S.wheelBase;
    var isBig = S.id === 'bus' || S.id === 'shuttle';
    var bodyCY = wR + bH * 0.5 - 0.10;
    var bodyL = L * (isBig ? 0.985 : 0.94);

    // ---- 차체 메인 (Z축 캡슐 — CapsuleGeometry(1,1) 은 Y축 길이 3·반지름 1 → rotX 90° 후 Z 길이 3·sy) ----
    M.addPrim('capsule', 0, bodyCY, 0, W / 2, bodyL / 3, bH / 2, body, Math.PI / 2, 0, 0);
    // 하부 섀시 스커트(어두운 하단)
    M.addPrim('box', 0, wR + 0.01, 0, W * 0.86, 0.16, L * 0.78, shade(body, -0.45));

    // ---- 유리 띠 (차체를 살짝 감싸는 타원 밴드) ----
    M.addPrim('sphere', 0, bodyCY + bH * 0.17, isBig ? L * 0.02 : -L * 0.03, W * 0.508, bH * 0.30, isBig ? L * 0.40 : L * 0.34, glass);

    // ---- 도색 액센트 띠 ----
    M.addPrim('box', 0, bodyCY - bH * 0.12, 0, W + 0.03, bH * 0.15, L * 0.64, accent);

    // ---- 캐빈/루프 ----
    var roofY, cabinCY, cabHalfH = rH * 0.46, eyeX, eyeY, eyeZ, eyeR = 0.105;
    var hlY = bodyCY - bH * 0.08, hlX, hlZ, noseZ;
    if (isBig) {
      roofY = bodyCY + bH * 0.5;
      M.addPrim('sphere', 0, roofY - 0.05, 0, W * 0.46, rH * 0.55, L * 0.44, roofCol);
      M.addPrim('box', 0, roofY + rH * 0.24, L * 0.10, W * 0.40, 0.14, L * 0.16, '#d7dde1');   // 지붕 설비
      // 앞 유리 (버스 대형)
      M.addPrim('sphere', 0, bodyCY + bH * 0.18, L * 0.36, W * 0.44, bH * 0.38, L * 0.10, glass);
      eyeX = W * 0.155; eyeY = bodyCY + bH * 0.24; eyeZ = L * 0.45; eyeR = 0.135;
      hlX = W * 0.19; hlZ = L * 0.48; noseZ = L * 0.49;
      if (S.id === 'shuttle') {
        M.addPrim('sphere', -W * 0.16, roofY + rH * 0.42, -L * 0.16, 0.10, 0.10, 0.10, '#ff8b3d');
        M.addPrim('sphere', W * 0.16, roofY + rH * 0.42, -L * 0.16, 0.10, 0.10, 0.10, '#ff8b3d');
        M.addPrim('box', 0, roofY + rH * 0.30, -L * 0.16, W * 0.52, 0.10, 0.12, '#2e9e5b');
      }
    } else {
      cabinCY = bodyCY + bH * 0.36;
      // 승용차 캐빈(둥근 돔 캡슐)
      M.addPrim('capsule', 0, cabinCY + rH * 0.24, -L * 0.04, W * 0.42, L * 0.21, cabHalfH, roofCol, Math.PI / 2, 0, 0);
      roofY = cabinCY + rH * 0.24 + cabHalfH;
      // 앞 유리 / 뒤 유리 (캐빈 경사면에 얹은 타원)
      M.addPrim('sphere', 0, cabinCY + rH * 0.30, L * 0.195, W * 0.37, cabHalfH * 0.86, L * 0.12, glass);
      M.addPrim('sphere', 0, cabinCY + rH * 0.30, -L * 0.265, W * 0.35, cabHalfH * 0.80, L * 0.10, glass);
      // 창 하이라이트
      M.addPrim('sphere', 0, cabinCY + rH * 0.48, L * 0.20, W * 0.28, 0.03, L * 0.05, glassLight);
      if (S.id === 'suv') {
        M.addPrim('box', -W * 0.29, roofY + 0.03, -L * 0.05, 0.06, 0.05, L * 0.36, '#5b636b');
        M.addPrim('box', W * 0.29, roofY + 0.03, -L * 0.05, 0.06, 0.05, L * 0.36, '#5b636b');
      }
      if (S.id === 'compact') M.addPrim('sphere', 0, roofY + 0.07, -L * 0.26, 0.07, 0.07, 0.07, accent);
      eyeX = W * 0.155; eyeY = cabinCY + rH * 0.36; eyeZ = L * 0.30; eyeR = 0.10;
      hlX = W * 0.18; hlZ = L * 0.47; noseZ = L * 0.48;
    }

    // ---- 눈 (캐릭터 얼굴: 흰자 + 검은 동공 + 흰 하이라이트) ----
    for (var es = -1; es <= 1; es += 2) {
      var ex = es * eyeX, ez = eyeZ + (isBig ? 0.0 : 0.012);
      M.addPrim('sphere', ex, eyeY, ez, eyeR, eyeR * 1.06, eyeR * 0.62, white);
      M.addPrim('sphere', ex + es * 0.012, eyeY - 0.006, ez + eyeR * 0.42, eyeR * 0.50, eyeR * 0.54, eyeR * 0.34, dark);
      M.addPrim('sphere', ex - eyeR * 0.18, eyeY + eyeR * 0.22, ez + eyeR * 0.58, eyeR * 0.17, eyeR * 0.17, eyeR * 0.12, white);
    }

    // ---- 헤드라이트 / 테일라이트 / 범퍼 / 번호판 자리 ----
    for (var ls = -1; ls <= 1; ls += 2) {
      M.addPrim('sphere', ls * hlX, hlY, hlZ, 0.10, 0.09, 0.06, '#fff3b8');
      M.addPrim('sphere', ls * hlX, hlY, -hlZ, 0.085, 0.08, 0.055, '#ff6b6b');
    }
    M.addPrim('box', 0, wR + 0.02, L * 0.44, W * 0.74, 0.15, 0.16, '#4a5057');
    M.addPrim('box', 0, wR + 0.02, -L * 0.44, W * 0.74, 0.15, 0.16, '#4a5057');
    // 번호판 자리(빈 흰 판 — 텍스트·브랜드 없음)
    M.addPrim('box', 0, wR + 0.17, L * 0.462, W * 0.20, 0.11, 0.03, '#eef1f3');
    M.addPrim('box', 0, wR + 0.17, -L * 0.462, W * 0.20, 0.11, 0.03, '#eef1f3');

    var geo = M.toGeometry();
    var bodyMesh = new THREE.Mesh(geo, assets.toonMat);
    bodyMesh.name = 'vehicle-body-' + S.id;
    var group = new THREE.Group();
    group.add(bodyMesh);

    // ---- 바퀴 4개 (공유 지오메트리) ----
    var wheels = [];
    var tireW = Math.max(0.16, wR * 0.62);
    var wx = S.track / 2, wz = wb / 2;
    var wPos = [[-wx, wz], [wx, wz], [-wx, -wz], [wx, -wz]];
    for (var wi = 0; wi < 4; wi++) {
      var wm = new THREE.Mesh(assets.wheelGeo, assets.toonMat);
      wm.position.set(wPos[wi][0], wR, wPos[wi][1]);
      wm.scale.set(tireW, wR, wR);
      wm.name = 'wheel-' + wi;
      group.add(wm); wheels.push(wm);
    }
    return { group: group, bodyMesh: bodyMesh, wheels: wheels, geom: geo };
  }

  /* -------------------------------------------------------------- 엣지 샘플링 */
  function edgeFrameAt(e, s) {
    // s: 0..e.len (a→b 기준). 반환: {x,z,ux,uz} (a→b 방향 접선)
    var pts = e.pts, cum = e.cum;
    if (s <= 0) { var dx0 = pts[1][0] - pts[0][0], dz0 = pts[1][1] - pts[0][1], l0 = Math.hypot(dx0, dz0) || 1; return { x: pts[0][0], z: pts[0][1], ux: dx0 / l0, uz: dz0 / l0 }; }
    var last = pts.length - 1;
    if (s >= e.len) { var dx1 = pts[last][0] - pts[last - 1][0], dz1 = pts[last][1] - pts[last - 1][1], l1 = Math.hypot(dx1, dz1) || 1; return { x: pts[last][0], z: pts[last][1], ux: dx1 / l1, uz: dz1 / l1 }; }
    for (var i = 1; i < pts.length; i++) {
      if (s <= cum[i] + 1e-6) {
        var seg = cum[i] - cum[i - 1] || 1e-9; var t = clamp((s - cum[i - 1]) / seg, 0, 1);
        var dx = pts[i][0] - pts[i - 1][0], dz = pts[i][1] - pts[i - 1][1]; var l = Math.hypot(dx, dz) || 1;
        return { x: pts[i - 1][0] + dx * t, z: pts[i - 1][1] + dz * t, ux: dx / l, uz: dz / l };
      }
    }
    return { x: pts[last][0], z: pts[last][1], ux: 1, uz: 0 };
  }
  function traverseFrame(e, dir, s) {
    // 진행방향 기준: dir=+1 이면 a→b 그대로, -1 이면 역방향
    var sf = dir > 0 ? s : e.len - s;
    var f = edgeFrameAt(e, sf);
    if (dir < 0) { f = { x: f.x, z: f.z, ux: -f.ux, uz: -f.uz }; }
    return f;
  }
  function lanePoint(v, out) {
    var e = v.edge, s = v.s;
    var f = traverseFrame(e, v.dir, s);
    var off = e.laneOffsets[Math.min(v.lane, e.laneOffsets.length - 1)] || 1.8;
    var blend = Math.min(STATE.opts.laneBlend || DEFAULTS.laneBlend, e.len * 0.3);
    var tp = blend > 0.1 ? smoothstep(0, blend, s) * smoothstep(0, blend, e.len - s) : 1;
    var rx = -f.uz, rz = f.ux; // 우측 법선
    out = out || {};
    out.x = f.x + rx * off * tp; out.z = f.z + rz * off * tp;
    out.ux = f.ux; out.uz = f.uz; out.tx = rx; out.tz = rz;
    return out;
  }
  function projectOntoEdge(e, x, z) {
    var pts = e.pts, cum = e.cum, best = { d: 1e9 };
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i]; var dx = b[0] - a[0], dz = b[1] - a[1]; var l2 = dx * dx + dz * dz; if (l2 < 1e-9) continue;
      var t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1);
      var px = a[0] + dx * t, pz = a[1] + dz * t; var d = Math.hypot(x - px, z - pz);
      if (d < best.d) { var l = Math.sqrt(l2); best = { d: d, s: cum[i - 1] + l * t, ux: dx / l, uz: dz / l, px: px, pz: pz }; }
    }
    return best;
  }

  /* -------------------------------------------------------------- 차량 스폰/초기화 */
  function typeForIndex(i) { return TYPE_ORDER[i % TYPE_ORDER.length]; }

  function spawnVehicle(index, placeHint) {
    var graph = STATE.graph, assets = STATE.assets, rand = STATE.rand;
    var opts = STATE.opts;
    var type = typeForIndex(index);
    var S = TYPE_SPECS[type];
    // 후보 엣지: 메인 컴포넌트 + 폭 6.8 이상 선호, school 근처 가중
    var school = STATE.schoolZone;
    var cands = [];
    for (var i = 0; i < graph.edges.length; i++) {
      var e = graph.edges[i];
      if (e.comp !== graph.mainComp) continue;
      if (e.len < 8) continue;
      var mid = edgeFrameAt(e, e.len * 0.5);
      var wgt = 1;
      if (school) {
        var dS = Math.hypot(mid.x - school.x, mid.z - school.z);
        if (dS < 300) wgt = 5; else if (dS < 520) wgt = 2.5;
      }
      if (e.w >= 9.5) wgt *= 1.3;
      if (e.w >= 15) wgt *= 0.8;
      cands.push({ e: e, w: wgt });
    }
    if (!cands.length) return null;
    var model = buildVehicleMesh(type, index, assets);
    var v = null;
    for (var attempt = 0; attempt < 140; attempt++) {
      var pick = placeHint && attempt === 0 ? placeHint.edge : null, dir = placeHint && attempt === 0 ? placeHint.dir : null, sTry = placeHint && attempt === 0 ? placeHint.s : null;
      if (!pick) {
        var tot = 0; for (var c = 0; c < cands.length; c++) tot += cands[c].w;
        var r = rand() * tot, acc = 0, chosen = cands[0];
        for (var c2 = 0; c2 < cands.length; c2++) { acc += cands[c2].w; if (r <= acc) { chosen = cands[c2]; break; } }
        pick = chosen.e;
      }
      if (dir === null) dir = pick.oneway ? 1 : (rand() < 0.5 ? 1 : -1);
      if (sTry === null) sTry = 4 + rand() * Math.max(1, pick.len - 8);
      var lane = pick.laneCount > 1 ? Math.floor(rand() * pick.laneCount) : 0;
      var f = traverseFrame(pick, dir, sTry);
      var rx = -f.uz, rz = f.ux; var off = pick.laneOffsets[lane];
      var px = f.x + rx * off, pz = f.z + rz * off;
      // 겹침/근접 스폰 금지
      var ok = true;
      for (var q = 0; q < STATE.vehicles.length; q++) {
        var ov = STATE.vehicles[q];
        if (Math.hypot(ov.x - px, ov.z - pz) < Math.max(11, (S.len + ov.len) * 0.5 + 6)) { ok = false; break; }
      }
      if (ok && STATE.avoid && Math.hypot(STATE.avoid[0] - px, STATE.avoid[1] - pz) < 14) ok = false;
      if (!ok) { placeHint = null; continue; }
      v = {
        id: STATE.nextId++, type: S.id, label: S.label, spec: S,
        edge: pick, dir: dir, s: sTry, lane: lane, x: px, z: pz, y: STATE.groundY,
        heading: Math.atan2(f.ux, f.uz), headingTarget: Math.atan2(f.ux, f.uz),
        speed: 0, cruise: S.cruise * (0.9 + rand() * 0.2), prevSpeed: 0,
        halfLen: S.len / 2, halfWid: S.wid / 2, len: S.len, wid: S.wid, wheelR: S.wheelR,
        group: model.group, bodyMesh: model.bodyMesh, wheels: model.wheels, geom: model.geom,
        wheelSpin: 0, phase: rand() * Math.PI * 2, tilt: 0,
        state: 'drive', stopReason: '', speedLimit: Infinity, targetSpeed: S.cruise,
        honkCd: 0, dangerCd: 0, nearMissCd: 0, blockedTime: 0,
        stoppedTime: 0, events: 0, distTravelled: 0
      };
      break;
    }
    if (!v) { // 최후 폴백: 첫 엣지 시작점
      var e0 = graph.edges.find(function (e) { return e.comp === graph.mainComp && e.len >= 8; }) || graph.edges[0];
      var f0 = traverseFrame(e0, 1, Math.min(4, e0.len / 2));
      v = {
        id: STATE.nextId++, type: S.id, label: S.label, spec: S, edge: e0, dir: 1, s: Math.min(4, e0.len / 2), lane: 0,
        x: f0.x, z: f0.z, y: STATE.groundY, heading: Math.atan2(f0.ux, f0.uz), headingTarget: Math.atan2(f0.ux, f0.uz),
        speed: 0, cruise: S.cruise, prevSpeed: 0, halfLen: S.len / 2, halfWid: S.wid / 2, len: S.len, wid: S.wid, wheelR: S.wheelR,
        group: model.group, bodyMesh: model.bodyMesh, wheels: model.wheels, geom: model.geom,
        wheelSpin: 0, phase: 0, tilt: 0, state: 'drive', stopReason: '', speedLimit: Infinity, targetSpeed: S.cruise,
        honkCd: 0, dangerCd: 0, nearMissCd: 0, blockedTime: 0, stoppedTime: 0, events: 0, distTravelled: 0
      };
    }
    var gy = terrainY(v.x, v.z);
    v.y = gy; v.group.position.set(v.x, v.y, v.z); v.group.rotation.y = v.heading;
    v.group.name = 'vehicle-' + v.id + '-' + v.type;
    v.group.userData = { v7traffic: true, vehicleId: v.id, type: v.type };
    STATE.root.add(v.group);
    STATE.vehicles.push(v);
    v.nextChoice = chooseNextEdge(v);
    return v;
  }

  function terrainY(x, z) {
    var fn = STATE.terrainHeightFn;
    if (typeof fn === 'function') {
      try { var y = fn(x, z); if (isNum(y)) return y; } catch (e) {}
    }
    return STATE.groundY;
  }

  /* -------------------------------------------------------------- 다음 엣지 선택 */
  function chooseNextEdge(v) {
    var graph = STATE.graph, e = v.edge;
    var node = v.dir > 0 ? graph.nodes[e.b] : graph.nodes[e.a];
    var fEnd = traverseFrame(e, v.dir, v.dir > 0 ? e.len - 0.01 : e.len - 0.01); // 진행 방향 접선
    var inUx = fEnd.ux, inUz = fEnd.uz;
    var best = null;
    for (var i = 0; i < node.edges.length; i++) {
      var ref = node.edges[i];
      var ne = graph.edges[ref.edgeId];
      var ndir = ref.end === 0 ? 1 : -1;
      if (ne.id === e.id) continue; // 즉시 유턴 금지(막다른길이면 아래에서 허용)
      var nf = traverseFrame(ne, ndir, 0.01);
      var dot = inUx * nf.ux + inUz * nf.uz;
      if (dot < -0.55) continue; // 급유턴 배제
      var w = (0.18 + Math.max(0, dot + 0.15)) * (ne.w >= 9.5 ? 1.25 : 1) * (0.65 + STATE.rand() * 0.7);
      if (!best || w > best.w) best = { w: w, edge: ne, dir: ndir };
    }
    if (!best) {
      // 막다른길(일방통행 끝 포함): 같은 엣지 유턴 — 배경 차량이 영구 정지하지 않도록
      best = { w: 1, edge: e, dir: -v.dir };
    }
    return best;
  }

  /* -------------------------------------------------------------- 위험 이벤트 */
  function emitEvent(kind, payload) {
    var ev = payload; ev.type = kind; ev.t = +STATE.clock.toFixed(3);
    STATE.eventCounts[kind] = (STATE.eventCounts[kind] || 0) + 1;
    STATE.lastEvents.push(ev);
    var hook = STATE.hooks[kind === 'honk' ? 'onHonk' : kind === 'danger' ? 'onDanger' : 'onNearMiss'];
    if (typeof hook === 'function') { try { hook(ev); } catch (e) {} }
    return ev;
  }

  function crosswalkPedNear(cw, ctx) {
    // 보행자(플레이어/강아지)가 횡단보도 위 또는 근처인가
    if (!ctx) return false;
    var pts = [];
    if (ctx.has) pts.push([ctx.x, ctx.z]);
    if (ctx.dog) pts.push([ctx.dogX, ctx.dogZ]);
    for (var i = 0; i < pts.length; i++) {
      var dx = pts[i][0] - cw.x, dz = pts[i][1] - cw.z;
      var u = dx * cw.tx + dz * cw.tz, v = dx * cw.nx + dz * cw.nz;
      if (Math.abs(u) <= cw.halfLen + STATE.opts.pedestrianLook && Math.abs(v) <= cw.halfAcross + STATE.opts.pedestrianAcrossPad) return true;
      if (Math.hypot(dx, dz) <= Math.max(cw.halfAcross, 3.5) + 2.8) return true;
    }
    if (ctx.onCrosswalk && ctx.has && Math.hypot(ctx.x - cw.x, ctx.z - cw.z) <= Math.max(cw.halfAcross, 4) + 8) return true;
    return false;
  }

  /* 같은 (엣지·방향·레인)에서 sPos 앞뒤로 겹칠 위치에 다른 차량이 있는지 */
  function laneAheadOccupied(edge, dir, lane, sPos, excludeId, halfLen) {
    var vs = STATE.vehicles;
    for (var i = 0; i < vs.length; i++) {
      var b = vs[i];
      if (b.id === excludeId) continue;
      if (b.edge !== edge || b.dir !== dir || b.lane !== lane) continue;
      var ds = b.s - sPos;
      if (ds > -(b.halfLen + halfLen + 1.1) && ds < b.halfLen + halfLen + 2.4) return b;
    }
    return null;
  }

  /* -------------------------------------------------------------- 메인 업데이트 */
  function update(dt, playerCtx) {
    if (!STATE.inited) return [];
    if (STATE.paused) return [];
    dt = Math.min(STATE.opts.maxDt || DEFAULTS.maxDt, Math.max(0, +dt || 0));
    if (!(dt > 0)) return [];
    STATE.clock += dt; STATE.updates++;
    STATE.lastEvents = [];
    var graph = STATE.graph, opts = STATE.opts, vehicles = STATE.vehicles;
    var school = STATE.schoolZone, schoolSpeed = STATE.schoolSpeed, cwSpeed = STATE.crosswalkSpeed;
    if (STATE.honkGate > 0) STATE.honkGate = Math.max(0, STATE.honkGate - dt);

    // ---- playerCtx 정규화 ----
    var ctx = null;
    if (playerCtx && typeof playerCtx === 'object') {
      var hasP = isNum(+playerCtx.x) && isNum(+playerCtx.z);
      var hasD = isNum(+playerCtx.dogX) && isNum(+playerCtx.dogZ);
      if (hasP || hasD) {
        ctx = { has: hasP, x: hasP ? +playerCtx.x : 0, z: hasP ? +playerCtx.z : 0, dog: hasD, dogX: hasD ? +playerCtx.dogX : 0, dogZ: hasD ? +playerCtx.dogZ : 0, onRoad: playerCtx.onRoad, onCrosswalk: playerCtx.onCrosswalk };
        if (hasP) {
          var guess = guessRoadState(ctx.x, ctx.z);
          ctx.pOnRoad = ctx.onRoad === true || (ctx.onRoad === undefined && guess.onRoad);
          ctx.pOnCross = ctx.onCrosswalk === true || (ctx.onCrosswalk === undefined && guess.onCrosswalk);
          ctx.jaywalk = ctx.pOnRoad && !ctx.pOnCross;
        }
      }
      if (typeof playerCtx.terrainHeightFn === 'function' && STATE.terrainHeightFn !== playerCtx.terrainHeightFn) STATE.terrainHeightFn = playerCtx.terrainHeightFn;
    }

    var i, j, v;
    // ---- 1) 차량별 목표 속도 산정 ----
    for (i = 0; i < vehicles.length; i++) {
      v = vehicles[i];
      if (v.honkCd > 0) v.honkCd = Math.max(0, v.honkCd - dt);
      if (v.dangerCd > 0) v.dangerCd = Math.max(0, v.dangerCd - dt);
      if (v.nearMissCd > 0) v.nearMissCd = Math.max(0, v.nearMissCd - dt);
      var target = v.cruise;
      v.stopReason = '';

      // ---- (a) 스쿨존 30km/h 이하 서행 ----
      if (school) {
        var dS = Math.hypot(v.x - school.x, v.z - school.z);
        if (dS <= school.radius + v.speed * 1.1 + 3) target = Math.min(target, schoolSpeed);
      }

      // ---- (b) 횡단보도: 보행자 근접 시 정지선 정차 / 평소 서행 (다음 엣지 횡단보도까지 전방 예측) ----
      var e = v.edge;
      var cwCands = [];
      var cws = e.crosswalks;
      for (j = 0; j < cws.length; j++) {
        var cw = cws[j];
        var cwS = v.dir > 0 ? cw.s : e.len - cw.s;
        cwCands.push({ cw: cw, dFront: cwS - (v.s + v.halfLen), dStop: cwS - (v.halfLen + cw.halfLen + (opts.crosswalkStopMargin || DEFAULTS.crosswalkStopMargin)) - v.s });
      }
      if (v.nextChoice && v.nextChoice.edge && v.nextChoice.edge !== e) {
        var ne2 = v.nextChoice.edge, nd2 = v.nextChoice.dir;
        var rem2 = e.len - v.s;
        for (j = 0; j < ne2.crosswalks.length; j++) {
          var cw2 = ne2.crosswalks[j];
          var cwS2 = nd2 > 0 ? cw2.s : ne2.len - cw2.s;
          cwCands.push({ cw: cw2, dFront: rem2 + cwS2 - v.halfLen, dStop: rem2 + cwS2 - (v.halfLen + cw2.halfLen + (opts.crosswalkStopMargin || DEFAULTS.crosswalkStopMargin)) });
        }
      }
      for (j = 0; j < cwCands.length; j++) {
        var cc = cwCands[j], cwX = cc.cw;
        var dFront = cc.dFront;
        if (dFront < -(cwX.halfLen + 3) || dFront > (opts.crosswalkLook || DEFAULTS.crosswalkLook)) continue;
        var pedNear = crosswalkPedNear(cwX, ctx);
        if (pedNear) {
          var dStop = cc.dStop; // 정지선까지 남은 거리
          if (dStop >= -0.2) {
            if (dStop <= 0.45) { target = 0; v.stopReason = 'crosswalk'; }
            else {
              var vStop = Math.sqrt(2 * (v.spec.decel * 0.92) * Math.max(0, dStop));
              if (vStop < target) { target = vStop; if (vStop < 0.6) v.stopReason = 'crosswalk'; }
            }
          } else {
            // 이미 횡단보도 진입 — 위 정차 금지, 서행 통과
            target = Math.min(target, Math.max(v.speed, cwSpeed));
          }
        } else {
          // 보행자 없음: 접근·통과 서행 (남은 거리로 감속 가능한 속도까지만)
          var slowRange = 12 + v.speed * 0.9;
          if (dFront > -(cwX.halfLen + 1.5) && dFront < slowRange) {
            var vSlowMax = cwSpeed + Math.max(0, dFront) * 0.24;
            target = Math.min(target, Math.max(cwSpeed, vSlowMax));
          }
        }
      }

      // ---- (c) 앞차 추종(최소 차간거리) ----
      var fx = Math.sin(v.heading), fz = Math.cos(v.heading);
      var rxv = -fz, rzv = fx; // 우측
      var followLimit = Infinity, lead = null, leadGap = Infinity, leadSpeed = 0;
      for (j = 0; j < vehicles.length; j++) {
        if (j === i) continue;
        var b = vehicles[j];
        if (b.edge === v.edge && b.dir === v.dir) {
          // 같은 엣지·같은 방향: 곡선에서도 정확한 호길이(s) 순서로 앞차 판정
          if (b.lane !== v.lane) continue; // 옆 차로(2차로 도로)는 추종 대상 아님
          var dsS = b.s - v.s;
          if (!(dsS > 0.01 || (Math.abs(dsS) <= 0.01 && b.id < v.id))) continue; // 동일 위치 상호 교착 방지
          var gapS = dsS - v.halfLen - b.halfLen;
          if (gapS < leadGap) { leadGap = gapS; lead = b; leadSpeed = b.speed; }
          continue;
        }
        var dx = b.x - v.x, dz = b.z - v.z;
        if (dx * dx + dz * dz > 900) continue;
        var fwd = dx * fx + dz * fz, lat = dx * rxv + dz * rzv;
        if (fwd <= 0 || fwd > 3 + v.speed * 2.4 + b.len) continue;
        if (Math.abs(lat) > Math.max(v.wid, b.wid) * 0.56 + 0.42) continue;
        var bhx = Math.sin(b.heading), bhz = Math.cos(b.heading);
        if (fx * bhx + fz * bhz < 0.5) continue;
        var gapG = fwd - v.halfLen - b.halfLen;
        if (gapG < leadGap) { leadGap = gapG; lead = b; leadSpeed = b.speed; }
      }
      if (lead) {
        var minGap = opts.minGap || DEFAULTS.minGap;
        var desired = minGap + v.speed * 1.05 + 0.9;
        var vFollow;
        if (leadGap <= minGap * 0.5) vFollow = 0;
        else if (leadGap < desired) {
          var linear = leadSpeed + (leadGap - minGap) * 0.85;
          var kinematic = leadSpeed + Math.sqrt(2 * v.spec.decel * 0.85 * Math.max(0, leadGap - minGap));
          vFollow = Math.max(0, Math.min(linear, kinematic));
        } else vFollow = Infinity;
        if (vFollow < followLimit) followLimit = vFollow;
        if (vFollow < target) { target = vFollow; if (target < 0.3) v.stopReason = v.stopReason || 'follow'; }
        if (leadGap <= 0.25) { v.speed = Math.min(v.speed, Math.max(0, leadSpeed)); }
      }

      // ---- (c2) 다음 엣지 진입 차로 점유 시 교차점 앞 대기 ----
      if (v.nextChoice && v.nextChoice.edge) {
        var neJ = v.nextChoice.edge, ndJ = v.nextChoice.dir;
        var nlaneJ = Math.min(v.lane, neJ.laneCount - 1);
        var remJ = e.len - v.s;
        if (remJ < 16) {
          var occJ = laneAheadOccupied(neJ, ndJ, nlaneJ, 0.2, v.id, v.halfLen);
          if (occJ) {
            var vJ = Math.sqrt(2 * v.spec.decel * Math.max(0, remJ - 0.5));
            if (vJ < target) { target = vJ; if (vJ < 0.6) v.stopReason = v.stopReason || 'junction'; }
          }
        }
      }

      // ---- (d) 플레이어·강아지 근접 급정거 + 경적 ----
      var prox = null;
      if (ctx) {
        var look = 2.2 + v.speed * 1.4 + 0.8;
        var checkPt = function (px, pz, who) {
          var dx2 = px - v.x, dz2 = pz - v.z;
          var f2 = dx2 * fx + dz2 * fz, l2 = dx2 * rxv + dz2 * rzv;
          if (f2 > -v.halfLen - 0.5 && f2 < v.halfLen + look && Math.abs(l2) < v.halfWid + (opts.proximityPad || DEFAULTS.proximityPad)) {
            var dd = Math.hypot(dx2, dz2);
            var critical = f2 < v.halfLen + 0.55 && f2 > -v.halfLen - 0.2 && Math.abs(l2) < v.halfWid + 0.45;
            if (!prox || dd < prox.dist) prox = { who: who, fwd: f2, lat: l2, dist: dd, critical: critical };
          }
        };
        if (ctx.has) checkPt(ctx.x, ctx.z, 'player');
        if (ctx.dog) checkPt(ctx.dogX, ctx.dogZ, 'dog');
      }
      if (prox) {
        target = 0; v.stopReason = 'pedestrian';
        if (v.speed < 0.5) v.blockedTime += dt; else v.blockedTime = 0;
        var reason = prox.who === 'dog' ? 'dog' : ((ctx && ctx.jaywalk) ? 'jaywalk' : (v.blockedTime > 1.0 ? 'blocking' : 'pedestrian'));
        // 횡단보도 위 보행자(플레이어)는 법적으로 보호 중 → 경적 울리지 않음 (정지선 정차만)
        var protectedPed = !!(ctx && ctx.pOnCross && prox.who === 'player');
        var wantHonk = !protectedPed && ((v.speed > 1.2 && v.honkCd <= 0 && STATE.honkGate <= 0) || (v.blockedTime > 1.2 && v.honkCd <= 0 && STATE.honkGate <= 0));
        if (wantHonk) {
          v.honkCd = opts.honkCooldown || DEFAULTS.honkCooldown;
          STATE.honkGate = opts.honkMinGap || DEFAULTS.honkMinGap;
          emitEvent('honk', {
            vehicleId: v.id, vehicleType: v.type, x: +v.x.toFixed(2), z: +v.z.toFixed(2), heading: +v.heading.toFixed(3),
            speed: +v.speed.toFixed(2), speedKmh: Math.round(v.speed * KMH), reason: reason, who: prox.who,
            distance: +prox.dist.toFixed(2), cooldown: v.honkCd, urgency: prox.critical ? 'critical' : 'high'
          });
        }
        if (prox.critical && v.speed > 0) v.speed = Math.min(v.speed, 0.0);
        if (prox.critical) v.blockedTime = Math.max(v.blockedTime, 0.01);
      } else {
        v.blockedTime = 0;
      }

      // ---- (e) 차도 무단횡단 긴장 이벤트 (onDanger / onNearMiss) ----
      if (ctx && ctx.has && v.speed > 1.6 && (ctx.pOnRoad || ctx.jaywalk)) {
        var lookD = v.speed * 2.4 + 5.0;
        for (var w = 0; w < 2; w++) {
          var px2 = w === 0 ? (ctx.has ? ctx.x : NaN) : (ctx.dog ? ctx.dogX : NaN);
          var pz2 = w === 0 ? (ctx.has ? ctx.z : NaN) : (ctx.dog ? ctx.dogZ : NaN);
          if (!isNum(px2) || !isNum(pz2)) continue;
          var ddx = px2 - v.x, ddz = pz2 - v.z;
          var pf = ddx * fx + ddz * fz, pl = ddx * rxv + ddz * rzv;
          if (pf > 0 && pf < lookD && Math.abs(pl) < v.halfWid + 1.7 && v.dangerCd <= 0) {
            v.dangerCd = opts.dangerCooldown || DEFAULTS.dangerCooldown;
            emitEvent('danger', {
              vehicleId: v.id, vehicleType: v.type, x: +v.x.toFixed(2), z: +v.z.toFixed(2),
              dx: +(px2 - v.x).toFixed(2), dz: +(pz2 - v.z).toFixed(2), dist: +Math.hypot(ddx, ddz).toFixed(2),
              forwardDist: +pf.toFixed(2), lateral: +pl.toFixed(2), speed: +v.speed.toFixed(2), speedKmh: Math.round(v.speed * KMH),
              playerOnRoad: !!ctx.pOnRoad, onCrosswalk: !!ctx.pOnCross, jaywalking: !!ctx.jaywalk,
              reason: w === 1 ? 'dog-in-road' : (ctx.jaywalk ? 'jaywalk' : 'in-road')
            });
          }
          if (Math.abs(pf) < v.halfLen + 1.7 && Math.abs(pl) < v.halfWid + 1.25 && v.speed > 1.6 && v.nearMissCd <= 0) {
            v.nearMissCd = opts.nearMissCooldown || DEFAULTS.nearMissCooldown;
            emitEvent('nearMiss', {
              vehicleId: v.id, vehicleType: v.type, x: +v.x.toFixed(2), z: +v.z.toFixed(2),
              dist: +Math.hypot(ddx, ddz).toFixed(2), forwardDist: +pf.toFixed(2), lateral: +pl.toFixed(2),
              speed: +v.speed.toFixed(2), speedKmh: Math.round(v.speed * KMH),
              playerOnRoad: !!ctx.pOnRoad, onCrosswalk: !!ctx.pOnCross, jaywalking: !!ctx.jaywalk,
              reason: w === 1 ? 'dog-in-road' : (ctx.jaywalk ? 'jaywalk' : 'in-road')
            });
          }
          if (v.dangerCd <= 0 && v.nearMissCd <= 0) break;
        }
      }

      // ---- 속도 적분 ----
      if (!isNum(target) || target < 0) target = 0;
      v.targetSpeed = target;
      v.prevSpeed = v.speed;
      var accelRate = target > v.speed ? v.spec.accel : (target <= 0.01 ? v.spec.brake : v.spec.decel);
      if (target > v.speed) v.speed = Math.min(target, v.speed + accelRate * dt);
      else v.speed = Math.max(target, v.speed - accelRate * dt);
      if (v.speed < 0.02) v.speed = 0;
      v.state = v.speed < 0.05 ? (v.stopReason === 'crosswalk' ? 'stop-crosswalk' : (v.stopReason === 'pedestrian' ? 'brake-pedestrian' : (v.stopReason === 'follow' ? 'stop-follow' : (v.stopReason === 'junction' ? 'stop-junction' : 'stopped')))) :
        (target < v.speed - 0.2 || v.speed < v.cruise * 0.55 ? (v.stopReason ? 'slowing-' + v.stopReason : 'slowing') : 'drive');
      if (v.speed < 0.05) v.stoppedTime += dt; else v.stoppedTime = 0;

      // ---- 이동 ----
      if (v.speed > 0) {
        v.s += v.speed * dt;
        v.distTravelled += v.speed * dt;
        v.wheelSpin += (v.speed / Math.max(0.1, v.wheelR)) * dt;
      }
      // 엣지 끝 도달 시 다음 엣지로 전이 (정지 중에도 점유 해제 시 재시도)
      var guard = 0;
      while (v.edge && v.s >= v.edge.len - 0.05 && guard++ < 4) {
        var over = Math.max(0, v.s - v.edge.len);
        var nx = v.nextChoice || chooseNextEdge(v);
        if (!nx) { v.s = v.edge.len; v.speed = 0; break; }
        var nextLane = Math.min(v.lane, nx.edge.laneCount - 1);
        if (laneAheadOccupied(nx.edge, nx.dir, nextLane, over, v.id, v.halfLen)) {
          v.s = v.edge.len - 0.03; v.speed = 0; v.state = 'stop-junction'; v.stopReason = 'junction'; break;
        }
        v.edge = nx.edge; v.dir = nx.dir; v.lane = nextLane;
        v.s = clamp(over, 0, v.edge.len);
        v.nextChoice = chooseNextEdge(v);
      }
      // ---- 위치/자세 갱신 ----
      var lp = lanePoint(v, _tmpLP);
      v.x = lp.x; v.z = lp.z;
      var hTarget = Math.atan2(lp.ux, lp.uz);
      v.headingTarget = hTarget;
      var dh = angDiff(hTarget, v.heading);
      var maxTurn = (1 - Math.exp(-dt * (v.speed > 0.5 ? 6.5 : 2.0)));
      v.heading += dh * maxTurn;
    }

    // ---- 2) 3D 반영 (위치·바퀴 회전·몸통 기울기) ----
    for (i = 0; i < vehicles.length; i++) {
      v = vehicles[i];
      var gy = terrainY(v.x, v.z);
      v.y += (gy - v.y) * Math.min(1, dt * 8);
      var bob = v.speed > 0.2 ? Math.sin(v.wheelSpin * 1.9 + v.phase) * 0.012 : 0;
      v.group.position.set(v.x, v.y + bob, v.z);
      v.group.rotation.y = v.heading;
      for (j = 0; j < v.wheels.length; j++) v.wheels[j].rotation.x = v.wheelSpin;
      var accelNow = (v.speed - (v.prevSpeed || v.speed)) / Math.max(dt, 1e-3);
      var tiltTarget = clamp(accelNow * 0.006, -0.045, 0.045);
      v.tilt += (tiltTarget - v.tilt) * Math.min(1, dt * 5);
      v.bodyMesh.rotation.x = -v.tilt;
    }
    return STATE.lastEvents;
  }
  var _tmpLP = {};

  function guessRoadState(x, z) {
    var graph = STATE.graph, edges = graph.edges;
    var onRoad = false, bestGap = 99;
    for (var i = 0; i < edges.length; i++) {
      var e = edges[i]; if (e.comp !== graph.mainComp) continue;
      var pr = projectOntoEdge(e, x, z);
      var gap = pr.d - e.w / 2;
      if (gap < bestGap) bestGap = gap;
    }
    onRoad = bestGap <= 0.25;
    var onCross = false;
    var list = STATE.crosswalkList || [];
    for (var k = 0; k < list.length; k++) {
      var cw = list[k];
      var dx = x - cw.x, dz = z - cw.z;
      var u = dx * cw.tx + dz * cw.tz, v = dx * cw.nx + dz * cw.nz;
      if (Math.abs(u) <= cw.halfLen + 0.55 && Math.abs(v) <= cw.halfAcross + 0.4) { onCross = true; break; }
    }
    return { onRoad: onRoad, onCrosswalk: onCross, gap: bestGap };
  }

  /* -------------------------------------------------------------- 공개 API */
  function init(scene, osmData, opts) {
    if (typeof THREE === 'undefined' || !THREE) throw new Error('V7Traffic: THREE 가 필요합니다');
    if (!scene || !scene.add) throw new Error('V7Traffic: scene 이 필요합니다');
    if (STATE.inited) dispose();
    opts = opts || {};
    var DATA = osmData || root.__JUNGSAN_OSM__ || null;
    if (!DATA || !DATA.roads) throw new Error('V7Traffic.init: osmData(roads) 가 필요합니다');
    STATE.scene = scene; STATE.osmData = DATA; STATE.opts = Object.assign({}, DEFAULTS, opts);
    STATE.hooks = {
      onHonk: opts.onHonk || (opts.hooks && opts.hooks.onHonk) || null,
      onNearMiss: opts.onNearMiss || (opts.hooks && opts.hooks.onNearMiss) || null,
      onDanger: opts.onDanger || (opts.hooks && opts.hooks.onDanger) || null
    };
    STATE.rand = mulberry32(opts.seed || DEFAULTS.seed);
    STATE.schoolSpeed = num(opts.schoolSpeed, DEFAULTS.schoolSpeed);
    STATE.crosswalkSpeed = num(opts.crosswalkSpeed, DEFAULTS.crosswalkSpeed);
    STATE.groundY = num(opts.groundY, DEFAULTS.groundY);
    STATE.terrainHeightFn = typeof opts.terrainHeightFn === 'function' ? opts.terrainHeightFn : null;
    STATE.avoid = Array.isArray(opts.avoid) && opts.avoid.length >= 2 ? [+opts.avoid[0], +opts.avoid[1]] : null;
    STATE.clock = 0; STATE.updates = 0; STATE.eventCounts = { honk: 0, danger: 0, nearMiss: 0 }; STATE.honkGate = 0; STATE.lastEvents = [];
    STATE.vehicles = []; STATE.nextId = 1; STATE.paused = false; STATE.targetCount = 0;

    STATE.assets = null; createAssets();

    STATE.graph = buildGraph(DATA, opts);
    STATE.crosswalkList = mapCrosswalks(STATE.graph, DATA);

    // 스쿨존
    if (opts.schoolZone !== undefined) STATE.schoolZone = normZone(opts.schoolZone);
    else STATE.schoolZone = defaultSchoolZone(DATA, opts.schoolZoneRadius);
    if (!STATE.schoolZone && opts.school !== false) STATE.schoolZone = defaultSchoolZone(DATA, opts.schoolZoneRadius);

    STATE.root = new THREE.Group();
    STATE.root.name = 'v7-traffic';
    STATE.root.userData = { v7traffic: true, version: VERSION };
    scene.add(STATE.root);
    STATE.inited = true;

    var want = clamp(Math.round(num(opts.count, DEFAULTS.count)), DEFAULTS.minCount, DEFAULTS.maxCount);
    STATE.targetCount = want;
    for (var i = 0; i < want; i++) spawnVehicle(i, null);
    return STATE.inited;
  }

  function setCount(n) {
    if (!STATE.inited) return 0;
    n = Math.round(num(n, STATE.vehicles.length));
    n = clamp(n, DEFAULTS.minCount, DEFAULTS.maxCount);
    STATE.targetCount = n;
    while (STATE.vehicles.length < n) {
      var v = spawnVehicle(STATE.vehicles.length, null);
      if (!v) break;
    }
    while (STATE.vehicles.length > n) {
      var rm = STATE.vehicles.pop();
      if (rm) {
        if (rm.group && STATE.root) STATE.root.remove(rm.group);
        if (rm.geom) { try { rm.geom.dispose(); } catch (e) {} }
      }
    }
    return STATE.vehicles.length;
  }

  function setSchoolZone(zone) {
    STATE.schoolZone = normZone(zone);
    return STATE.schoolZone ? Object.assign({}, STATE.schoolZone) : null;
  }

  function setHooks(hooks) {
    hooks = hooks || {};
    if (hooks.onHonk !== undefined) STATE.hooks.onHonk = hooks.onHonk;
    if (hooks.onNearMiss !== undefined) STATE.hooks.onNearMiss = hooks.onNearMiss;
    if (hooks.onDanger !== undefined) STATE.hooks.onDanger = hooks.onDanger;
    return Object.assign({}, STATE.hooks);
  }

  function getVehicles() {
    return STATE.vehicles.map(function (v) {
      return {
        id: v.id, type: v.type, label: v.label, x: +v.x.toFixed(2), z: +v.z.toFixed(2), y: +v.y.toFixed(3),
        heading: +v.heading.toFixed(3), speed: +v.speed.toFixed(2), speedKmh: Math.round(v.speed * KMH),
        targetSpeed: +v.targetSpeed.toFixed(2), cruise: +v.cruise.toFixed(2), state: v.state, stopReason: v.stopReason || '',
        edgeId: v.edge ? v.edge.id : -1, edgeName: v.edge ? v.edge.name : '', dir: v.dir, s: +v.s.toFixed(2), lane: v.lane,
        len: v.len, wid: v.wid, halfLen: v.halfLen, stoppedTime: +v.stoppedTime.toFixed(2), distTravelled: +v.distTravelled.toFixed(1)
      };
    });
  }

  function getStats() {
    var vehicles = STATE.vehicles, counts = { compact: 0, sedan: 0, suv: 0, bus: 0, shuttle: 0 };
    var moving = 0, stopped = 0, braking = 0, sumSpeed = 0, maxSpeed = 0, stoppedAtCrosswalk = 0;
    for (var i = 0; i < vehicles.length; i++) {
      var v = vehicles[i];
      counts[v.type] = (counts[v.type] || 0) + 1;
      if (v.speed > 0.15) moving++; else stopped++;
      if (v.state.indexOf('slowing') === 0 || v.state.indexOf('brake') === 0 || v.state.indexOf('stop') === 0) braking++;
      if (v.state === 'stop-crosswalk') stoppedAtCrosswalk++;
      sumSpeed += v.speed; if (v.speed > maxSpeed) maxSpeed = v.speed;
    }
    var g = STATE.graph;
    return {
      inited: STATE.inited, paused: STATE.paused, clock: +STATE.clock.toFixed(2), updates: STATE.updates,
      count: vehicles.length, targetCount: STATE.targetCount, moving: moving, stopped: stopped, braking: braking, stoppedAtCrosswalk: stoppedAtCrosswalk,
      avgSpeed: vehicles.length ? +(sumSpeed / vehicles.length).toFixed(2) : 0,
      avgSpeedKmh: vehicles.length ? Math.round((sumSpeed / vehicles.length) * KMH) : 0,
      maxSpeedKmh: Math.round(maxSpeed * KMH),
      types: counts,
      schoolZone: STATE.schoolZone ? { active: true, x: +STATE.schoolZone.x.toFixed(2), z: +STATE.schoolZone.z.toFixed(2), radius: +STATE.schoolZone.radius.toFixed(1), name: STATE.schoolZone.name, speedLimit: +STATE.schoolSpeed.toFixed(3), speedLimitKmh: Math.round(STATE.schoolSpeed * KMH) } : { active: false },
      schoolSpeedMs: +STATE.schoolSpeed.toFixed(3), crosswalkSpeedMs: STATE.crosswalkSpeed,
      events: { honk: STATE.eventCounts.honk || 0, danger: STATE.eventCounts.danger || 0, nearMiss: STATE.eventCounts.nearMiss || 0 },
      graph: g ? {
        nodes: g.nodes.length, edges: g.edges.length, roadCount: g.roadCount, mainComp: g.mainComp,
        mainCompEdges: g.edges.filter(function (e) { return e.comp === g.mainComp; }).length,
        crosswalksMapped: STATE.crosswalkList.length,
        totalLength: Math.round(g.edges.reduce(function (s, e) { return s + e.len; }, 0))
      } : null,
      meshes: { perVehicle: 5, totalDrawCalls: vehicles.length * 5, sharedMaterials: 1, sharedGradients: STATE.assets && STATE.assets.gradientTex ? 1 : 0, sharedWheelGeometry: 1 }
    };
  }

  function getCrosswalks() {
    return (STATE.crosswalkList || []).map(function (c) {
      return { id: c.id, edgeId: c.edgeId, s: +c.s.toFixed(2), x: c.x, z: c.z, tx: +c.tx.toFixed(4), tz: +c.tz.toFixed(4), nx: +c.nx.toFixed(4), nz: +c.nz.toFixed(4), across: +c.across.toFixed(2), halfLen: c.halfLen, halfAcross: +c.halfAcross.toFixed(2), roadName: c.roadName || '' };
    });
  }

  function getGraph() {
    var g = STATE.graph; if (!g) return null;
    return {
      nodes: g.nodes.map(function (n) { return { id: n.id, x: +n.x.toFixed(2), z: +n.z.toFixed(2), deg: n.edges.length, comp: n.comp }; }),
      edges: g.edges.map(function (e) { return { id: e.id, a: e.a, b: e.b, len: +e.len.toFixed(2), w: e.w, lanes: e.laneCount, oneway: e.oneway, name: e.name, hw: e.hw, comp: e.comp, crosswalks: e.crosswalks.length }; }),
      mainComp: g.mainComp, crosswalks: STATE.crosswalkList.length
    };
  }

  function pause() { STATE.paused = true; return true; }
  function resume() { STATE.paused = false; return true; }

  function dispose() {
    var i;
    if (STATE.root) {
      for (i = 0; i < STATE.vehicles.length; i++) { var v = STATE.vehicles[i]; if (v.geom) { try { v.geom.dispose(); } catch (e) {} } }
      if (STATE.root.parent && STATE.root.parent.remove) STATE.root.parent.remove(STATE.root);
      else if (STATE.scene && STATE.scene.remove) STATE.scene.remove(STATE.root);
      if (STATE.root.clear) { try { STATE.root.clear(); } catch (e) {} }
    }
    if (STATE.assets) {
      try { STATE.assets.toonMat.dispose(); } catch (e) {}
      try { STATE.assets.wheelGeo.dispose(); } catch (e) {}
      if (STATE.assets.gradientTex) { try { STATE.assets.gradientTex.dispose(); } catch (e) {} }
      var prims = STATE.assets.prims;
      for (var k in prims) { try { prims[k].dispose(); } catch (e) {} }
    }
    STATE.assets = null; STATE.root = null; STATE.vehicles = []; STATE.graph = null; STATE.crosswalkList = [];
    STATE.inited = false; STATE.paused = false; STATE.targetCount = 0; STATE.lastEvents = [];
  }

  root.V7Traffic = {
    VERSION: VERSION,
    init: init, update: update, setCount: setCount, setSchoolZone: setSchoolZone,
    getVehicles: getVehicles, getStats: getStats, getGraph: getGraph, getCrosswalks: getCrosswalks,
    pause: pause, resume: resume, dispose: dispose, setHooks: setHooks,
    TYPE_SPECS: TYPE_SPECS, DEFAULTS: DEFAULTS
  };
})(typeof window !== 'undefined' ? window : globalThis);
