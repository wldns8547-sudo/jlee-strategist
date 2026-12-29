/* ==========================================================================
 * 멍멍골목 v7.2 — v7_underpass.js
 *  · 울산 북구 중산동 쌍둥이 지하차도 입체 절개 3D 생성 모듈 (Three.js r159)
 *      - 중산지하차도        (OSM way 814147669, 연장 69.32m, 4차로, 오토밸리로 하부 통과)
 *      - 중산지구지하차도    (OSM way 724532690, 연장 39.83m, 총폭 20.5m, 높이 4.5m, 보도 2m)
 *  · 데이터 우선순위:
 *      opts.data → window.V7_UNDERPASS_DATA → window.__JUNGSAN_UNDERPASSES__ (확정본 JSON)
 *      → window.__JUNGSAN_OSM__ (실제 OSM way/오토밸리로 교차 실측) → 내장 폴백 좌표
 *    확정본 JSON 스키마(meta, underpasses[axis/vertical_profile/cross_section/overhead/
 *    lighting/portals/ramps/mesh_hints/dem_elev_m])를 그대로 읽는다.
 *  · 수직 기준(확정본): y=0 = 오토밸리로 데크 노면 · 슬래브 0.7m · 천장 -0.7 · 클리어런스 4.5 ·
 *      바닥 -5.2 · 램프 7% × 74.29m. 월드 정합을 위해 opts.yOffset(기본 0.06) 만큼 루트를 올려
 *      getHeight() 는 월드 y(데크 0.06)를 반환한다. (getSurfaceInfo().datumY = datum 값)
 *  · 구성: 남·북 램프(확정본 polyline_xy 또는 OSM 연결 도로 추적) · 절개 옹벽(0.5m)+상단 난간 ·
 *          오토밸리로 box deck(차선·측면 방호벽·가드레일) · 터널 천장 발광 스트립+바닥 광원 ·
 *          진입 안내 표지판(CanvasTexture 한글 아틀라스: 이름/제한높이 4.5m/서행)
 *  · 공개 API (window.V7Underpass):
 *      build(scene, opts), getHeight(x,z), isInside(x,z),
 *      getInfo(), reload(scene, data, opts), dispose()
 *      + 확장: isUnderDeck(x,z), isOnDeck(x,z), isInCorridor(x,z,margin),
 *              getSurfaceInfo(x,z), getCorridors(), VERSION
 * ========================================================================== */
(function (root) {
  'use strict';

  var VERSION = '7.2.0';

  var DEFAULTS = {
    // 수직 기준: y=0 = 오토밸리로 데크 노면 (확정본 JSON vertical_datum)
    groundY: 0,
    deckTopY: 0,
    deckThickness: 0.7,
    clearance: 4.5,
    rampGrade: 0.07,
    wallThickness: 0.5,
    wallParapet: 0.85,
    railingHeight: 1.0,
    abut: 1.0,
    apronWidth: 4.75,
    apronY: 0.012,
    yOffset: 0.06,
    rampStep: 4.0,
    laneWidthFallback: 3.875,
    // 내장 폴백 — 확정본 JSON(jungsan_underpasses.json) 실측값 요약
    fallback: {
      underpasses: [
        {
          id: 'jungsan_underpass', name: '중산지하차도', nameEn: 'Jungsan Underpass', osmWay: 814147669,
          start: [75.4, -85.24], end: [87.83, -153.43],
          lanes: 4, laneWidth: 3.875, roadwayWidth: 15.5, sidewalk: 2.0, wallThickness: 0.5,
          deckStart: 7.83, deckEnd: 63.59, rampRun: 74.29,
          demElev: { deck_center: 71.34, south_portal: 69.73, north_portal: 74.37, south_ramp_start: 67.63, north_ramp_start: 76.44 }
        },
        {
          id: 'jungsan_district_underpass', name: '중산지구지하차도', nameEn: 'Jungsan District Underpass', osmWay: 724532690,
          start: [-86.04, -128.37], end: [-86.17, -168.21],
          lanes: 4, laneWidth: 3.875, roadwayWidth: 15.5, sidewalk: 2.0, wallThickness: 0.5,
          deckStart: 10.25, deckEnd: 33.16, rampRun: 74.29,
          demElev: { deck_center: 64.07, south_portal: 63.43, north_portal: 64.58, south_ramp_start: 61.9, north_ramp_start: 67.98 }
        }
      ]
    }
  };

  var STATE = {
    scene: null, root: null, built: false, dataSource: 'none',
    underpasses: [], geoms: [], mats: [], texs: [], lights: [],
    info: null, opts: {}, rawData: null, yOffset: DEFAULTS.yOffset
  };

  /* -------------------------------------------------------------- 유틸 */
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function num(v, d) { return isNum(+v) && v !== null && v !== '' ? +v : d; }
  function firstDef() { for (var i = 0; i < arguments.length; i++) if (arguments[i] !== undefined && arguments[i] !== null) return arguments[i]; return undefined; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function dist2(ax, az, bx, bz) { return Math.hypot(bx - ax, bz - az); }
  function cross3(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm3(a) { var l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function mix(a, b, t) { return a + (b - a) * t; }
  function fmtM(v) { var s = (Math.round(v * 100) / 100).toString(); return s; }

  function parseColor(hex) {
    if (Array.isArray(hex)) return hex;
    if (typeof THREE !== 'undefined' && THREE && THREE.Color) {
      try { var c = new THREE.Color(hex); return [c.r, c.g, c.b]; } catch (e) {}
    }
    var h = String(hex || '#ffffff').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.substr(0, 2), 16) / 255, g = parseInt(h.substr(2, 2), 16) / 255, b = parseInt(h.substr(4, 2), 16) / 255;
    function s2l(u) { return u <= 0.04045 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4); }
    return [s2l(r), s2l(g), s2l(b)];
  }

  /* -------------------------------------------------------------- 지오메트리 빌더 */
  function Builder(name) { this.name = name; this.p = []; this.n = []; this.c = []; this.uv = []; this.tris = 0; }
  Builder.prototype.vertex = function (v, n, col, uv) {
    this.p.push(v[0], v[1], v[2]); this.n.push(n[0], n[1], n[2]); this.c.push(col[0], col[1], col[2]);
    if (uv) this.uv.push(uv[0], uv[1]); else this.uv.push(0, 0);
  };
  Builder.prototype.quadF = function (a, b, c, d, color, want, uvs) {
    var e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    var n = cross3(e1, e2);
    var col = parseColor(color);
    var vv = [a, b, c, d], uu = uvs ? [uvs[0], uvs[1], uvs[2], uvs[3]] : null;
    if (want) {
      var dot = n[0] * want[0] + n[1] * want[1] + n[2] * want[2];
      if (dot < 0) { vv = [a, d, c, b]; if (uu) uu = [uu[0], uu[3], uu[2], uu[1]]; n = [-n[0], -n[1], -n[2]]; dot = -dot; }
      if (dot < 1e-9) { var dl = Math.sqrt(want[0] * want[0] + want[1] * want[1] + want[2] * want[2]) || 1; n = [want[0] / dl, want[1] / dl, want[2] / dl]; }
    }
    var nl = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
    if (!(nl > 1e-12)) { n = [0, 1, 0]; nl = 1; }
    n = [n[0] / nl, n[1] / nl, n[2] / nl];
    this.vertex(vv[0], n, col, uu ? uu[0] : null);
    this.vertex(vv[1], n, col, uu ? uu[1] : null);
    this.vertex(vv[2], n, col, uu ? uu[2] : null);
    this.vertex(vv[0], n, col, uu ? uu[0] : null);
    this.vertex(vv[2], n, col, uu ? uu[2] : null);
    this.vertex(vv[3], n, col, uu ? uu[3] : null);
    this.tris += 2;
  };
  /* boxAt(B, c, ax, ay, az, hx, hy, hz, color) — 임의 직교축 중심 상자 */
  function boxAt(B, c, ax, ay, az, hx, hy, hz, color) {
    var corners = [];
    for (var i = 0; i < 8; i++) {
      var sx = (i & 1) ? 1 : -1, sy = (i & 2) ? 1 : -1, sz = (i & 4) ? 1 : -1;
      corners.push([
        c[0] + ax[0] * sx * hx + ay[0] * sy * hy + az[0] * sz * hz,
        c[1] + ax[1] * sx * hx + ay[1] * sy * hy + az[1] * sz * hz,
        c[2] + ax[2] * sx * hx + ay[2] * sy * hy + az[2] * sz * hz
      ]);
    }
    var f = function (a, b, cc, d, want) { B.quadF(corners[a], corners[b], corners[cc], corners[d], color, want); };
    f(1, 3, 7, 5, ax); f(0, 2, 6, 4, [-ax[0], -ax[1], -ax[2]]);
    f(2, 3, 7, 6, ay); f(0, 1, 5, 4, [-ay[0], -ay[1], -ay[2]]);
    f(4, 5, 7, 6, az); f(0, 1, 3, 2, [-az[0], -az[1], -az[2]]);
  }
  Builder.prototype.toGeometry = function (THREE) {
    if (!this.p.length) return null;
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  };

  /* -------------------------------------------------------------- 확정본 JSON → 평탄 필드 */
  function fromJsonItem(item) {
    if (!item || typeof item !== 'object') return null;
    if (!(item.axis || item.vertical_profile || item.cross_section)) return null;
    var flat = { _json: true };
    flat.id = item.id; flat.name = item.name_ko || item.name; flat.nameEn = item.name_en || item.nameEn;
    flat.osmWay = firstDef(item.osm_way, item.osmWay);
    // 축 (south → north 순서)
    var ax = item.axis || {};
    var poly = Array.isArray(ax.polyline) && ax.polyline.length >= 2 ? ax.polyline : null;
    if (poly) { flat.start = [poly[0][0], poly[0][1]]; flat.end = [poly[poly.length - 1][0], poly[poly.length - 1][1]]; }
    else if (ax.south_portal && ax.north_portal) {
      flat.start = [ax.south_portal.x, ax.south_portal.z]; flat.end = [ax.north_portal.x, ax.north_portal.z];
    }
    if (isNum(ax.length_m)) flat.lengthOverride = ax.length_m;
    // 수직 프로파일
    var vp = item.vertical_profile || {};
    var deckY = num(vp.deck_y, 0);
    flat.groundY = deckY; flat.deckTopY = deckY;
    if (vp.slab_thickness_m != null) flat.deckThickness = num(vp.slab_thickness_m, DEFAULTS.deckThickness);
    if (vp.clearance_m != null) flat.clearance = num(vp.clearance_m, DEFAULTS.clearance);
    if (vp.ceiling_y != null) flat.underside = num(vp.ceiling_y, deckY - flat.deckThickness);
    if (vp.floor_y != null) flat.floorY = num(vp.floor_y, null);
    if (vp.ramp_grade_pct != null) flat.rampGrade = num(vp.ramp_grade_pct, 7) / 100;
    if (vp.ramp_length_m != null) flat.rampRun = num(vp.ramp_length_m, null);
    // 단면
    var cs = item.cross_section || {};
    var lanes = num(firstDef(cs.lanes, item.specs && item.specs.lanes && item.specs.lanes.value), 4);
    var sw = cs.sidewalk && cs.sidewalk.width_m != null ? num(cs.sidewalk.width_m, 2) : num(item.specs && item.specs.sidewalk_width_m && item.specs.sidewalk_width_m.value, 2);
    var laneW = num(cs.lane_width_m, null);
    var half = num(cs.half_width_m, null);
    var wallT = null;
    if (Array.isArray(cs.bands)) {
      for (var b = 0; b < cs.bands.length; b++) {
        var bd = cs.bands[b];
        if (bd && bd.kind === 'wall' && isNum(bd.u0) && isNum(bd.u1)) { var wt = Math.abs(bd.u1 - bd.u0); if (wt > 0.05) { wallT = wt; break; } }
      }
      if (laneW === null) {
        for (var b2 = 0; b2 < cs.bands.length; b2++) {
          var lb = cs.bands[b2];
          if (lb && lb.kind === 'lane' && isNum(lb.u1) && isNum(lb.u0)) { laneW = Math.abs(lb.u1 - lb.u0); break; }
        }
      }
    }
    if (laneW === null) laneW = DEFAULTS.laneWidthFallback;
    var rw = lanes * laneW;
    if (half === null) half = rw / 2 + sw + (wallT === null ? 0.5 : wallT);
    if (wallT === null) wallT = Math.max(0.2, half - (rw / 2 + sw));
    flat.lanes = lanes; flat.laneWidth = laneW; flat.roadwayWidth = rw; flat.sidewalk = sw; flat.wallThickness = wallT;
    flat.halfWidth = half;
    if (cs.sidewalk && cs.sidewalk.y != null) flat.sidewalkY = num(cs.sidewalk.y, null);
    // 상부 데크
    var oh = item.overhead || {};
    if (Array.isArray(oh.deck_covered_span_m) && oh.deck_covered_span_m.length === 2) {
      flat.deckStart = num(oh.deck_covered_span_m[0], 0); flat.deckEnd = num(oh.deck_covered_span_m[1], 0);
    }
    if (isNum(oh.road_total_width_m)) flat.roadTotalWidth = oh.road_total_width_m;
    if (Array.isArray(oh.ways)) flat.overheadWays = oh.ways;
    flat.overheadRoad = oh.road || null;
    // 램프 폴리라인
    if (Array.isArray(vp.ramps)) {
      flat.rampPolylines = {};
      for (var r = 0; r < vp.ramps.length; r++) {
        var rp = vp.ramps[r];
        if (rp && rp.side && Array.isArray(rp.polyline_xy) && rp.polyline_xy.length >= 2) flat.rampPolylines[rp.side] = rp.polyline_xy;
      }
    }
    // 조명
    if (Array.isArray(item.lighting) && item.lighting.length) flat.lighting = item.lighting;
    // 지형 절개
    var tc = item.mesh_hints && item.mesh_hints.terrain_cut;
    if (tc && isNum(tc.half_width_m)) flat.apronWidth = Math.max(1.5, tc.half_width_m - half);
    if (tc && isNum(tc.blend_width_m)) flat.apronBlend = tc.blend_width_m;
    flat.demElev = item.dem_elev_m || null;
    flat.portals = item.portals || null;
    flat.specs = item.specs || null;
    flat.aliases = item.aliases || null;
    return flat;
  }

  /* -------------------------------------------------------------- OSM 보조 */
  function findOsmWays(osm) {
    var out = { a: null, b: null, trunk: [] };
    if (!osm || !Array.isArray(osm.roads)) return out;
    for (var i = 0; i < osm.roads.length; i++) {
      var r = osm.roads[i];
      if (!out.a && r.id === 814147669) out.a = r;
      if (!out.b && r.id === 724532690) out.b = r;
      if (r.name === '오토밸리로' || r.hw === 'trunk' || r.hw === 'trunk_link') out.trunk.push(r);
    }
    return out;
  }
  /* 터널 중심선(A→B)과 오토밸리로(본선 추정폭 11m·램프 8m) 교차 → 덮개(deck) s 구간 */
  function computeDeckSpan(A, B, osm) {
    var dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz);
    if (!(L > 0.1)) return null;
    var ux = dx / L, uz = dz / L;
    var w = findOsmWays(osm);
    if (!w.trunk.length) return null;
    var hits = [];
    for (var k = 0; k < w.trunk.length; k++) {
      var r = w.trunk[k];
      var effW = r.hw === 'trunk_link' ? Math.min(r.w, 8) : Math.min(r.w, 11);
      for (var i = 1; i < r.pts.length; i++) {
        var p = r.pts[i - 1], q = r.pts[i];
        var sx = q[0] - p[0], sz = q[1] - p[1];
        var den = ux * sz - uz * sx;
        if (Math.abs(den) < 1e-9) continue;
        var t1 = ((p[0] - A[0]) * sz - (p[1] - A[1]) * sx) / den;
        var t2 = ((p[0] - A[0]) * uz - (p[1] - A[1]) * ux) / den;
        if (t1 >= -1 && t1 <= L + 1 && t2 >= -0.03 && t2 <= 1.03) {
          var sl = Math.hypot(sx, sz) || 1;
          var sinA = Math.abs(ux * (sz / sl) - uz * (sx / sl));
          if (sinA < 0.2) continue;
          hits.push({ s: t1, half: (effW / sinA) / 2, w: effW, hw: r.hw });
        }
      }
    }
    if (!hits.length) return null;
    var s0 = Infinity, s1 = -Infinity;
    for (var h = 0; h < hits.length; h++) { s0 = Math.min(s0, hits[h].s - hits[h].half); s1 = Math.max(s1, hits[h].s + hits[h].half); }
    return { deckStart: clamp(s0, 0, L), deckEnd: clamp(s1, 0, L), hits: hits.length, found: true };
  }

  function normalizeUnderpass(item, idx, osm, defaults, srcTag) {
    var defList = (defaults.underpasses) || (defaults.fallback && defaults.fallback.underpasses) || [];
    var def = defList[idx] || {};
    var json = fromJsonItem(item);
    var o = Object.assign({}, DEFAULTS, item || {}, json || {});
    var id = o.id || def.id || ('underpass-' + idx);
    var name = o.name || def.name || ('지하차도 ' + (idx + 1));
    var osmWay = firstDef(o.osmWay, def.osmWay);
    var start = (json && json.start) || o.start || (o.pts && o.pts[0]) || def.start;
    var end = (json && json.end) || o.end || (o.pts && o.pts[o.pts.length - 1]) || def.end;
    if (osm && osmWay != null) {
      var way = null;
      for (var i = 0; i < (osm.roads || []).length; i++) if (osm.roads[i].id === osmWay) { way = osm.roads[i]; break; }
      if (way && way.pts && way.pts.length >= 2) {
        if (!start && !def.start) start = way.pts[0];
        if (!end && !def.end) end = way.pts[way.pts.length - 1];
      }
    }
    if (!start || !end) return null;
    start = [num(start[0], 0), num(start[1], 0)]; end = [num(end[0], 0), num(end[1], 0)];
    // 확정본 s 관례: 남단(z 큼) → 북단(z 작음). 주입/OSM 좌표 순서가 반대면 남→북으로 정렬
    if (start[1] < end[1] && !(json && json.start)) { var tp = start; start = end; end = tp; }
    var dx = end[0] - start[0], dz = end[1] - start[1], L = Math.hypot(dx, dz);
    if (!(L > 1)) return null;
    var ux = dx / L, uz = dz / L;

    var lanes = Math.max(2, Math.round(num(o.lanes, 4)));
    var laneWidth = num(o.laneWidth, num(o.roadwayWidth, lanes * DEFAULTS.laneWidthFallback) / lanes);
    var rw = num(o.roadwayWidth, lanes * laneWidth);
    var sw = Math.max(0, num(o.sidewalk, 2));
    var wallT = Math.max(0.2, num(o.wallThickness, DEFAULTS.wallThickness));
    var innerHalf = rw / 2 + sw;
    var outerHalf = json && isNum(json.halfWidth) ? json.halfWidth : innerHalf + wallT;
    if (json && isNum(json.halfWidth) && outerHalf - innerHalf > 0.05) wallT = outerHalf - innerHalf;

    var groundY = num(o.groundY, DEFAULTS.groundY);
    var deckTopY = num(o.deckTopY, DEFAULTS.deckTopY);
    var deckThickness = Math.max(0.1, num(o.deckThickness, DEFAULTS.deckThickness));
    var underside = isNum(o.underside) ? num(o.underside, deckTopY - deckThickness) : deckTopY - deckThickness;
    var clearance = num(o.clearance, DEFAULTS.clearance);
    var floorY = isNum(o.floorY) && o._json ? num(o.floorY, underside - clearance) : underside - clearance;
    var drop = groundY - floorY;
    var rampGrade = clamp(num(o.rampGrade, DEFAULTS.rampGrade), 0.02, 0.15);
    var rampRun = o.rampRun > 0 ? num(o.rampRun, drop / rampGrade) : drop / rampGrade;
    var actualGrade = rampRun > 0 ? drop / rampRun : rampGrade;
    var sidewalkRise = isNum(o.sidewalkY) && isNum(o.floorY) ? Math.max(0, num(o.sidewalkY, floorY + 0.15) - floorY) : 0.15;
    var wallParapet = Math.max(0.2, num(o.wallParapet, DEFAULTS.wallParapet));
    var wallTop = groundY + wallParapet;
    var railingHeight = Math.max(0.3, num(o.railingHeight, DEFAULTS.railingHeight));
    var abut = Math.max(0.4, num(o.abut, DEFAULTS.abut));
    var deckHalfSpan = outerHalf + abut;

    // 덮개 구간: 확정본/주입 데이터 명시값 → OSM 오토밸리로 교차 실측 → 내장 폴백
    var ds0, ds1, deckSrc = 'plan';
    var exS = json && isNum(json.deckStart) ? json.deckStart : (item && item.deckStart != null ? num(item.deckStart, NaN) : NaN);
    var exE = json && isNum(json.deckEnd) ? json.deckEnd : (item && item.deckEnd != null ? num(item.deckEnd, NaN) : NaN);
    if (isNum(exS) && isNum(exE)) { ds0 = clamp(exS, 0, L); ds1 = clamp(exE, 0, L); deckSrc = json ? 'json' : 'data'; }
    else {
      var csd = computeDeckSpan(start, end, osm);
      if (csd) { ds0 = clamp(csd.deckStart, 0, L); ds1 = clamp(csd.deckEnd, 0, L); deckSrc = 'osm'; }
    }
    if (ds0 === undefined || ds1 === undefined || !(ds1 - ds0 > 2)) {
      var d = def.deckStart, e = def.deckEnd;
      if (isNum(d) && isNum(e)) { ds0 = clamp(d, 0, L); ds1 = clamp(e, 0, L); deckSrc = 'fallback'; }
      else { ds0 = L * 0.3; ds1 = L * 0.7; deckSrc = 'plan'; }
    }
    if (ds1 < ds0) { var t2 = ds0; ds0 = ds1; ds1 = t2; }
    if (ds1 - ds0 < 2) { ds0 = Math.max(0, ds0 - 1); ds1 = Math.min(L, ds1 + 1); }

    return {
      id: id, name: name, nameEn: o.nameEn || def.nameEn || 'Underpass', osmWay: osmWay,
      start: start, end: end, L: L, ux: ux, uz: uz, ax: start[0], az: start[1],
      lanes: lanes, laneWidth: laneWidth, roadwayWidth: rw, sidewalk: sw, wallThickness: wallT,
      innerHalf: innerHalf, outerHalf: outerHalf,
      groundY: groundY, deckTopY: deckTopY, deckThickness: deckThickness, clearance: clearance,
      underside: underside, floorY: floorY, drop: drop,
      rampGrade: actualGrade, rampTargetGrade: rampGrade, rampRun: rampRun,
      sidewalkRise: sidewalkRise, wallParapet: wallParapet, wallTop: wallTop, railingHeight: railingHeight,
      abut: abut, deckHalfSpan: deckHalfSpan, deckStart: ds0, deckEnd: ds1, deckSpan: ds1 - ds0,
      deckSrc: deckSrc, apronWidth: num(o.apronWidth, DEFAULTS.apronWidth), apronBlend: num(o.apronBlend, 0), apronY: num(o.apronY, DEFAULTS.apronY),
      rampPolylines: o.rampPolylines || null, lighting: Array.isArray(o.lighting) ? o.lighting : null,
      overheadWays: Array.isArray(o.overheadWays) ? o.overheadWays : null, overheadRoad: o.overheadRoad || null,
      roadTotalWidth: num(o.roadTotalWidth, 30), demElev: o.demElev || def.demElev || null, portals: o.portals || null,
      aliases: o.aliases || null, source: json ? (srcTag === 'osm' ? 'osm' : srcTag) : (srcTag || 'injected'),
      fromJson: !!json,
      wallHeightMax: Math.round((wallTop - (floorY - 0.3)) * 100) / 100,
      floorDepth: Math.round((groundY - floorY) * 100) / 100
    };
  }

  /* 확정본 ramp polyline 이 있으면 우선 사용, 없으면 OSM 연결 도로 추적 */
  function traceRampPath(start, outDir, maxLen, osm, excludeIds) {
    var pts = [[start[0], start[1]]];
    var cur = pts[0];
    var visited = {};
    if (excludeIds) for (var e in excludeIds) visited[e] = true;
    var roads = (osm && osm.roads) ? osm.roads.filter(function (r) { return r.drive && r.pts && r.pts.length >= 2 && !r.tunnel; }) : [];
    var acc = 0, guard = 0;
    while (acc < maxLen && guard++ < 40) {
      var best = null;
      for (var i = 0; i < roads.length; i++) {
        var r = roads[i]; if (visited[r.id]) continue;
        var p0 = r.pts[0], p1 = r.pts[r.pts.length - 1];
        for (var endI = 0; endI < 2; endI++) {
          var ep = endI === 0 ? p0 : p1;
          var d = dist2(cur[0], cur[1], ep[0], ep[1]);
          if (d > 3.0) continue;
          var nxt = endI === 0 ? r.pts[1] : r.pts[r.pts.length - 2];
          var vx = nxt[0] - ep[0], vz = nxt[1] - ep[1]; var vl = Math.hypot(vx, vz) || 1;
          var dot = (vx / vl) * outDir[0] + (vz / vl) * outDir[1];
          var score = dot - d * 0.08;
          if (!best || score > best.score) best = { r: r, endI: endI, score: score, dot: dot };
        }
      }
      if (!best || best.dot < -0.3) break;
      visited[best.r.id] = true;
      var seq = best.endI === 0 ? best.r.pts : best.r.pts.slice().reverse();
      for (var k = 1; k < seq.length; k++) {
        var q = seq[k];
        var seg = dist2(cur[0], cur[1], q[0], q[1]); if (seg < 1e-6) continue;
        acc += seg;
        if (acc >= maxLen) {
          var t = 1 - (acc - maxLen) / seg;
          var cut = [cur[0] + (q[0] - cur[0]) * t, cur[1] + (q[1] - cur[1]) * t];
          pts.push(cut); cur = cut; acc = maxLen; break;
        }
        pts.push([q[0], q[1]]); cur = [q[0], q[1]];
      }
      if (best.r && best.dot < 0.2 && acc >= maxLen) break;
    }
    if (acc < maxLen - 0.01) {
      var rem = maxLen - acc;
      pts.push([cur[0] + outDir[0] * rem, cur[1] + outDir[1] * rem]);
    }
    return pts;
  }
  /* 주어진 polyline(포털→외향)을 정확히 rampRun 길이로 자르고 등간격 재샘플 */
  function resamplePolyline(pts, maxLen, step) {
    var out = [{ d: 0, x: pts[0][0], z: pts[0][1], ux: 1, uz: 0 }];
    var acc = 0;
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i];
      var seg = dist2(a[0], a[1], b[0], b[1]); if (seg < 1e-6) continue;
      var ux = (b[0] - a[0]) / seg, uz = (b[1] - a[1]) / seg;
      if (acc + seg > maxLen) {
        var cutT = (maxLen - acc) / seg;
        var cx = a[0] + (b[0] - a[0]) * cutT, cz = a[1] + (b[1] - a[1]) * cutT;
        out.push({ d: maxLen, x: cx, z: cz, ux: ux, uz: uz });
        acc = maxLen; break;
      }
      var nSub = Math.max(1, Math.ceil(seg / step));
      for (var k = 1; k <= nSub; k++) {
        var t = k / nSub;
        out.push({ d: acc + seg * t, x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, ux: ux, uz: uz });
      }
      acc += seg;
    }
    if (acc < maxLen - 0.05) {
      var last = out[out.length - 1], pv = out[out.length - 2] || last;
      var ux2 = pv.d !== last.d ? (last.x - pv.x) / (last.d - pv.d) : 1, uz2 = pv.d !== last.d ? (last.z - pv.z) / (last.d - pv.d) : 0;
      out.push({ d: maxLen, x: last.x + ux2 * (maxLen - acc), z: last.z + uz2 * (maxLen - acc), ux: ux2, uz: uz2 });
    }
    // tangent 보정
    for (var q = 0; q < out.length; q++) {
      var n1 = out[Math.min(out.length - 1, q + 1)], n0 = out[Math.max(0, q - 1)];
      var ddx = n1.x - n0.x, ddz = n1.z - n0.z, dl = Math.hypot(ddx, ddz);
      if (dl > 1e-6) { out[q].ux = ddx / dl; out[q].uz = ddz / dl; }
    }
    return out;
  }
  function orientPolyline(pts, portal) {
    // 첫 점이 포털에서 먼 쪽이면 역순
    if (!pts || pts.length < 2) return pts;
    var d0 = dist2(pts[0][0], pts[0][1], portal[0], portal[1]);
    var d1 = dist2(pts[pts.length - 1][0], pts[pts.length - 1][1], portal[0], portal[1]);
    return d1 < d0 ? pts.slice().reverse() : pts.slice();
  }

  function buildSamples(U, osm, excludeIds, step) {
    var A = U.start, B = U.end, ux = U.ux, uz = U.uz, L = U.L;
    var rp = U.rampPolylines || {};
    var southPath, northPath, southSrc = 'osm-trace', northSrc = 'osm-trace';
    if (Array.isArray(rp.south) && rp.south.length >= 2) { southPath = orientPolyline(rp.south, A); southSrc = 'data'; }
    else southPath = traceRampPath(A, [-ux, -uz], U.rampRun, osm, excludeIds);
    if (Array.isArray(rp.north) && rp.north.length >= 2) { northPath = orientPolyline(rp.north, B); northSrc = 'data'; }
    else northPath = traceRampPath(B, [ux, uz], U.rampRun, osm, excludeIds);
    var sOut = resamplePolyline(southPath, U.rampRun, step);
    var nOut = resamplePolyline(northPath, U.rampRun, step);
    var samples = [];
    for (var i = sOut.length - 1; i >= 1; i--) {
      var o = sOut[i];
      samples.push({ s: -o.d, x: o.x, z: o.z, ux: -o.ux, uz: -o.uz });
    }
    samples.push({ s: 0, x: A[0], z: A[1], ux: ux, uz: uz });
    samples.push({ s: L, x: B[0], z: B[1], ux: ux, uz: uz });
    for (var j = 1; j < nOut.length; j++) {
      var q = nOut[j];
      samples.push({ s: L + q.d, x: q.x, z: q.z, ux: q.ux, uz: q.uz });
    }
    for (var k = 0; k < samples.length; k++) {
      var sm = samples[k]; var l = Math.hypot(sm.ux, sm.uz) || 1; sm.ux /= l; sm.uz /= l;
      sm.nx = -sm.uz; sm.nz = sm.ux;
    }
    return { samples: samples, southPts: southPath.length, northPts: northPath.length, southSrc: southSrc, northSrc: northSrc, sampleCount: samples.length };
  }

  /* -------------------------------------------------------------- 프레임/표면 */
  function frameAtLinear(U, s) { return { x: U.ax + U.ux * s, z: U.az + U.uz * s, ux: U.ux, uz: U.uz, nx: -U.uz, nz: U.ux }; }
  function floorYAt(U, s) {
    if (s <= 0) return U.groundY + (U.floorY - U.groundY) * clamp((s + U.rampRun) / U.rampRun, 0, 1);
    if (s >= U.L) return U.groundY + (U.floorY - U.groundY) * clamp(1 - (s - U.L) / U.rampRun, 0, 1);
    return U.floorY;
  }
  function frameAtSample(U, s) {
    var sm = U.samples;
    if (!sm || sm.length < 2) return frameAtLinear(U, s);
    if (s <= sm[0].s) { var f0 = sm[0], ex = s - f0.s; return { x: f0.x + f0.ux * ex, z: f0.z + f0.uz * ex, ux: f0.ux, uz: f0.uz, nx: f0.nx, nz: f0.nz }; }
    var last = sm[sm.length - 1];
    if (s >= last.s) { var ex2 = s - last.s; return { x: last.x + last.ux * ex2, z: last.z + last.uz * ex2, ux: last.ux, uz: last.uz, nx: last.nx, nz: last.nz }; }
    for (var i = 0; i < sm.length - 1; i++) {
      var a = sm[i], b = sm[i + 1];
      if (s >= a.s && s <= b.s) {
        var t = (b.s - a.s) > 1e-9 ? (s - a.s) / (b.s - a.s) : 0;
        var ux = mix(a.ux, b.ux, t), uz = mix(a.uz, b.uz, t); var l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
        return { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), ux: ux, uz: uz, nx: -uz, nz: ux };
      }
    }
    return frameAtLinear(U, s);
  }
  function ptAt(fr, t, y) { return [fr.x + fr.nx * t, y, fr.z + fr.nz * t]; }

  function projectToUnderpass(U, x, z) {
    var sm = U.samples;
    if (!sm || sm.length < 2) return null;
    var best = null;
    for (var i = 0; i < sm.length - 1; i++) {
      var a = sm[i], b = sm[i + 1];
      var dx = b.x - a.x, dz = b.z - a.z; var l2 = dx * dx + dz * dz; if (l2 < 1e-9) continue;
      var tt = clamp(((x - a.x) * dx + (z - a.z) * dz) / l2, 0, 1);
      var px = a.x + dx * tt, pz = a.z + dz * tt;
      var d = Math.hypot(x - px, z - pz);
      if (!best || d < best.d) {
        var s = a.s + (b.s - a.s) * tt;
        var ux = a.ux + (b.ux - a.ux) * tt, uz = a.uz + (b.uz - a.uz) * tt; var ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
        var nx = -uz, nz = ux;
        var t = (x - px) * nx + (z - pz) * nz;
        best = { d: d, s: s, t: t, px: px, pz: pz, ux: ux, uz: uz, nx: nx, nz: nz };
      }
    }
    return best;
  }
  function surfaceAt(U, x, z) {
    var pr = projectToUnderpass(U, x, z); if (!pr) return null;
    var s = pr.s, t = pr.t, at = Math.abs(t);
    if (s < -U.rampRun - 0.01 || s > U.L + U.rampRun + 0.01) return null;
    if (at <= U.innerHalf + 0.001) {
      var y = floorYAt(U, s);
      if (at > U.roadwayWidth / 2) { y += U.sidewalkRise; return { y: y, zone: 'sidewalk', s: s, t: t, underpass: U }; }
      var zone = (s >= U.deckStart && s <= U.deckEnd) ? 'tunnel' : ((s < 0 || s > U.L) ? 'ramp' : 'open-cut');
      return { y: y, zone: zone, s: s, t: t, underpass: U };
    }
    if (at <= U.outerHalf + 0.001) return { y: U.wallTop, zone: 'wall', s: s, t: t, underpass: U };
    if (s >= U.deckStart - 0.001 && s <= U.deckEnd + 0.001 && at <= U.deckHalfSpan + 0.001) {
      return { y: U.deckTopY, zone: 'deck', s: s, t: t, underpass: U };
    }
    return null;
  }

  /* -------------------------------------------------------------- 표지 아틀라스 */
  var ATLAS = { W: 1024, H: 768 };
  function tileUV(px, py, pw, ph) { return [px / ATLAS.W, 1 - (py + ph) / ATLAS.H, (px + pw) / ATLAS.W, 1 - py / ATLAS.H]; }
  var TILES = {
    nameA: tileUV(0, 0, 512, 256), nameB: tileUV(512, 0, 512, 256),
    guide: tileUV(0, 256, 512, 256), height: tileUV(512, 256, 512, 256), gray: tileUV(0, 512, 256, 256)
  };
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function fitText(ctx, text, maxW, startPx, weight, family) {
    var px = startPx;
    for (var i = 0; i < 24; i++) {
      ctx.font = weight + ' ' + px + 'px ' + family;
      var w = ctx.measureText(text).width;
      if (w <= maxW || px <= 18) break;
      px = Math.max(18, Math.floor(px * Math.min(0.96, maxW / Math.max(1, w))));
    }
    return px;
  }
  function createAtlas(U_list) {
    var W = ATLAS.W, H = ATLAS.H;
    var canvas = null;
    if (typeof document !== 'undefined' && document.createElement) { try { canvas = document.createElement('canvas'); } catch (e) { canvas = null; } }
    if (!canvas) return { texture: null, canvas: null, available: false };
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    if (!ctx) return { texture: null, canvas: null, available: false };
    var FAM = '"Pretendard","Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    var uA = U_list[0] || {}, uB = U_list[1] || U_list[0] || {};
    var clrTxt = fmtM(uA.clearance != null ? uA.clearance : 4.5);

    ctx.fillStyle = '#9ba1a7'; ctx.fillRect(0, 512, 256, 256); // 회색 판(뒷면/가장자리)

    function drawName(tx, ty, name, nameEn) {
      ctx.save(); ctx.beginPath(); ctx.rect(tx, ty, 512, 256); ctx.clip();
      var g = ctx.createLinearGradient(0, ty, 0, ty + 256); g.addColorStop(0, '#2470c4'); g.addColorStop(1, '#174d8f');
      ctx.fillStyle = g; ctx.fillRect(tx, ty, 512, 256);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8; roundRect(ctx, tx + 12, ty + 12, 488, 232, 22); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath(); ctx.arc(tx + 70, ty + 104, 30, Math.PI, 0); ctx.lineTo(tx + 100, ty + 132); ctx.lineTo(tx + 40, ty + 132); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#174d8f'; ctx.beginPath(); ctx.arc(tx + 70, ty + 104, 17, Math.PI, 0); ctx.lineTo(tx + 87, ty + 132); ctx.lineTo(tx + 53, ty + 132); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      fitText(ctx, name, 360, 84, '800', FAM); ctx.fillText(name, tx + 300, ty + 92);
      ctx.font = '600 25px ' + FAM; ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fillText(nameEn || '', tx + 300, ty + 148);
      ctx.font = '500 22px ' + FAM; ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillText('울산광역시 북구 중산동', tx + 300, ty + 196);
      ctx.restore();
    }
    drawName(0, 0, String(uA.name || '중산지하차도'), uA.nameEn || 'Jungsan Underpass');
    drawName(512, 0, String(uB.name || '중산지구지하차도'), uB.nameEn || 'Jungsan District Underpass');

    (function () {
      var tx = 0, ty = 256;
      ctx.save(); ctx.beginPath(); ctx.rect(tx, ty, 512, 256); ctx.clip();
      var g = ctx.createLinearGradient(0, ty, 0, ty + 256); g.addColorStop(0, '#22a05f'); g.addColorStop(1, '#167a45');
      ctx.fillStyle = g; ctx.fillRect(tx, ty, 512, 256);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8; roundRect(ctx, tx + 12, ty + 12, 488, 232, 22); ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff';
      ctx.font = '800 62px ' + FAM; ctx.fillText('지하차도 진입', tx + 256, ty + 64);
      ctx.fillStyle = '#ffe36e'; ctx.font = '800 56px ' + FAM; ctx.fillText('제한높이 ' + clrTxt + 'm', tx + 256, ty + 132);
      ctx.fillStyle = '#ffffff'; ctx.font = '600 34px ' + FAM; ctx.fillText('서행 · 전조등 켜기', tx + 256, ty + 200);
      ctx.restore();
    })();

    (function () {
      var tx = 512, ty = 256;
      ctx.save(); ctx.beginPath(); ctx.rect(tx, ty, 512, 256); ctx.clip();
      ctx.fillStyle = '#f6c62e'; ctx.fillRect(tx, ty, 512, 256);
      ctx.fillStyle = '#1c1c1c';
      for (var s = -1; s <= 1; s += 2) {
        ctx.save(); ctx.beginPath();
        if (s < 0) ctx.rect(tx, ty, 140, 256); else ctx.rect(tx + 372, ty, 140, 256);
        ctx.clip();
        for (var k = -6; k < 14; k++) {
          ctx.beginPath();
          var x0 = tx + (s < 0 ? 0 : 372) + k * 44;
          ctx.moveTo(x0, ty + 256); ctx.lineTo(x0 + 22, ty + 256); ctx.lineTo(x0 + 22 + 120, ty); ctx.lineTo(x0 + 120, ty); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      }
      ctx.fillStyle = '#ffffff'; roundRect(ctx, tx + 150, ty + 52, 212, 152, 18); ctx.fill();
      ctx.strokeStyle = '#1c1c1c'; ctx.lineWidth = 8; roundRect(ctx, tx + 150, ty + 52, 212, 152, 18); ctx.stroke();
      ctx.fillStyle = '#1c1c1c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 30px ' + FAM; ctx.fillText('제한높이', tx + 256, ty + 88);
      ctx.font = '900 86px ' + FAM; ctx.fillText(clrTxt + 'm', tx + 256, ty + 156);
      ctx.restore();
    })();

    var tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace !== undefined) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4; tex.needsUpdate = true;
    return { texture: tex, canvas: canvas, available: true };
  }

  /* -------------------------------------------------------------- 지하차도 1개 생성 */
  function buildOne(U, B, atlas, opts, THREE) {
    var up = [0, 1, 0];
    var rw = U.roadwayWidth, sw = U.sidewalk, innerHalf = U.innerHalf, outerHalf = U.outerHalf;
    var wallTop = U.wallTop, railingH = U.railingHeight, floorY = U.floorY, groundY = U.groundY;
    var ds0 = U.deckStart, ds1 = U.deckEnd, L = U.L, rampRun = U.rampRun, swRise = U.sidewalkRise;

    var sList = [-rampRun];
    for (var i = 0; i < U.samples.length; i++) sList.push(U.samples[i].s);
    sList.push(0, ds0, ds1, L, L + rampRun);
    sList = sList.filter(function (v) { return isNum(v) && v >= -rampRun - 0.01 && v <= L + rampRun + 0.01; }).sort(function (a, b) { return a - b; });
    var sb = [];
    for (var q = 0; q < sList.length; q++) { if (!sb.length || sList[q] - sb[sb.length - 1] > 0.35) sb.push(sList[q]); }
    if (sb[0] > -rampRun + 0.01) sb.unshift(-rampRun);
    if (sb[sb.length - 1] < L + rampRun - 0.01) sb.push(L + rampRun);
    var frames = sb.map(function (s) { return { s: s, y: floorYAt(U, s), f: frameAtSample(U, s) }; });

    var COL = {
      asphaltRamp: '#4d545c', asphaltTunnel: '#3a4047', asphaltDeck: '#474e57',
      sidewalk: '#c9c4b8', curb: '#e0dcd2',
      wallLow: '#8b939b', wallHigh: '#b8bec5', wallCap: '#dde0e2', wallOuter: '#a3a9af',
      concrete: '#c4c8cc', concreteLight: '#d9dcde', soffit: '#aeb4ba',
      metal: '#cdd3d8', metalDark: '#8f989f',
      lineWhite: '#f2f4f5', lineYellow: '#f0c84a',
      lamp: '#fff0cc', apron: '#8ba173', apronSkirt: '#8d8776', signEdge: '#c9cdd1'
    };

    // ---- 1) 차도·보도 리본 ----
    for (var k = 0; k < frames.length - 1; k++) {
      var a = frames[k], b = frames[k + 1];
      if (b.s - a.s < 1e-4) continue;
      var inTun = a.s >= ds0 - 0.01 && b.s <= ds1 + 0.01;
      var gSlope = (b.y - a.y) / Math.max(1e-4, b.s - a.s);
      var nrm = norm3([-gSlope * a.f.ux, 1, -gSlope * a.f.uz]);
      B.asphalt.quadF(ptAt(a.f, -rw / 2, a.y), ptAt(a.f, rw / 2, a.y), ptAt(b.f, rw / 2, b.y), ptAt(b.f, -rw / 2, b.y), inTun ? COL.asphaltTunnel : COL.asphaltRamp, nrm);
      if (sw > 0.01) {
        for (var sd = -1; sd <= 1; sd += 2) {
          var x0 = sd * rw / 2, x1 = sd * innerHalf;
          var swY0a = a.y + swRise, swY0b = b.y + swRise;
          B.concrete.quadF(ptAt(a.f, x0, swY0a), ptAt(a.f, x1, swY0a), ptAt(b.f, x1, swY0b), ptAt(b.f, x0, swY0b), COL.sidewalk, nrm);
          var wantCurb = [-sd * a.f.nx, 0, -sd * a.f.nz];
          B.concrete.quadF(ptAt(a.f, x0, a.y), ptAt(b.f, x0, b.y), ptAt(b.f, x0, swY0b), ptAt(a.f, x0, swY0a), COL.curb, wantCurb);
        }
      }
    }

    // ---- 2) 차선 (램프·터널 바닥) ----
    function addFloorMarking(t0, t1, sStart, sEnd, color, dashed, yOff) {
      var step = 1.0;
      var s = sStart;
      while (s < sEnd - 1e-4) {
        var segEnd = dashed ? Math.min(s + 3.0, sEnd) : sEnd;
        var nSeg = Math.max(1, Math.ceil((segEnd - s) / step));
        for (var i = 0; i < nSeg; i++) {
          var sa = s + (segEnd - s) * (i / nSeg), sEnd2 = s + (segEnd - s) * ((i + 1) / nSeg);
          var ya = floorYAt(U, sa) + (yOff || 0.02), yb = floorYAt(U, sEnd2) + (yOff || 0.02);
          var fa = frameAtSample(U, sa), fb = frameAtSample(U, sEnd2);
          var g = (yb - ya) / Math.max(1e-4, sEnd2 - sa);
          var nn = norm3([-g * fa.ux, 1, -g * fa.uz]);
          B.lines.quadF(ptAt(fa, t0, ya), ptAt(fa, t1, ya), ptAt(fb, t1, yb), ptAt(fb, t0, yb), color, nn);
        }
        s = dashed ? s + 7.0 : sEnd;
      }
    }
    var laneW = rw / U.lanes;
    addFloorMarking(-0.22, -0.10, -rampRun + 0.5, L + rampRun - 0.5, COL.lineYellow, false);
    addFloorMarking(0.10, 0.22, -rampRun + 0.5, L + rampRun - 0.5, COL.lineYellow, false);
    for (var li = 1; li < U.lanes; li++) {
      if (li * 2 === U.lanes) continue;
      var tb = -rw / 2 + li * laneW;
      addFloorMarking(tb - 0.07, tb + 0.07, -rampRun + 0.5, L + rampRun - 0.5, COL.lineWhite, true);
    }
    addFloorMarking(-rw / 2 + 0.28, -rw / 2 + 0.42, -rampRun + 0.5, L + rampRun - 0.5, COL.lineWhite, false);
    addFloorMarking(rw / 2 - 0.42, rw / 2 - 0.28, -rampRun + 0.5, L + rampRun - 0.5, COL.lineWhite, false);

    // ---- 3) 옹벽 + 상단 캡 + 난간 ----
    var railS = [];
    for (var w = 0; w < frames.length - 1; w++) {
      var fa2 = frames[w], fb2 = frames[w + 1];
      if (fb2.s - fa2.s < 1e-4) continue;
      var covered = fa2.s >= ds0 - 0.01 && fb2.s <= ds1 + 0.01;
      var topA = covered ? U.underside - 0.004 : wallTop;
      var topB = covered ? U.underside - 0.004 : wallTop;
      for (var side = -1; side <= 1; side += 2) {
        var xi = side * innerHalf, xo = side * outerHalf;
        var wantIn = [-side * fa2.f.nx, 0, -side * fa2.f.nz];
        var wantOut = [side * fa2.f.nx, 0, side * fa2.f.nz];
        var botA = fa2.y - 0.3, botB = fb2.y - 0.3;
        if (!covered) {
          var dadoA = Math.min(topA - 0.05, fa2.y + 0.85), dadoB = Math.min(topB - 0.05, fb2.y + 0.85);
          B.concrete.quadF(ptAt(fa2.f, xi, botA), ptAt(fb2.f, xi, botB), ptAt(fb2.f, xi, dadoB), ptAt(fa2.f, xi, dadoA), COL.wallLow, wantIn);
          if (topA - dadoA > 0.02) B.concrete.quadF(ptAt(fa2.f, xi, dadoA), ptAt(fb2.f, xi, dadoB), ptAt(fb2.f, xi, topB), ptAt(fa2.f, xi, topA), COL.wallHigh, wantIn);
          B.concrete.quadF(ptAt(fa2.f, xi, topA), ptAt(fa2.f, xo, topA), ptAt(fb2.f, xo, topB), ptAt(fb2.f, xi, topB), COL.wallCap, [0, 1, 0]);
          B.concrete.quadF(ptAt(fa2.f, xo, groundY - 0.4), ptAt(fb2.f, xo, groundY - 0.4), ptAt(fb2.f, xo, topB), ptAt(fa2.f, xo, topA), COL.wallOuter, wantOut);
        } else {
          B.concrete.quadF(ptAt(fa2.f, xi, botA), ptAt(fb2.f, xi, botB), ptAt(fb2.f, xi, topB), ptAt(fa2.f, xi, topA), COL.wallHigh, wantIn);
        }
      }
      if (!covered) railS.push([fa2.s, fb2.s, fa2.f, fb2.f]);
    }
    var postEvery = 4.0;
    for (var rs = 0; rs < railS.length; rs++) {
      var rfa = railS[rs][2], rfb = railS[rs][3];
      for (var sd2 = -1; sd2 <= 1; sd2 += 2) {
        var tx = sd2 * (innerHalf + U.wallThickness * 0.5);
        for (var rl = 0; rl < 2; rl++) {
          var ry = wallTop + railingH * (rl === 0 ? 0.55 : 0.95);
          var pA = [rfa.x + rfa.nx * tx, ry, rfa.z + rfa.nz * tx];
          var pB = [rfb.x + rfb.nx * tx, ry, rfb.z + rfb.nz * tx];
          var mid = [(pA[0] + pB[0]) / 2, ry, (pA[2] + pB[2]) / 2];
          var len = dist2(pA[0], pA[2], pB[0], pB[2]);
          var chx = pB[0] - pA[0], chz = pB[2] - pA[2]; var chl = Math.hypot(chx, chz) || 1;
          boxAt(B.metal, mid, up, [chx / chl, 0, chz / chl], [rfa.nx, 0, rfa.nz], 0.045, len / 2 + 0.02, 0.045, COL.metal);
        }
      }
    }
    for (var sd3 = -1; sd3 <= 1; sd3 += 2) {
      var txp = sd3 * (innerHalf + U.wallThickness * 0.5);
      var lastPost = -1e9;
      for (var rp = 0; rp < railS.length; rp++) {
        var sPost = railS[rp][0];
        if (sPost - lastPost < postEvery - 0.1) continue;
        lastPost = sPost;
        var fr = railS[rp][2];
        var pc = [fr.x + fr.nx * txp, wallTop + railingH / 2, fr.z + fr.nz * txp];
        boxAt(B.metal, pc, [fr.ux, 0, fr.uz], up, [fr.nx, 0, fr.nz], 0.06, railingH / 2, 0.06, COL.metalDark);
      }
    }

    // ---- 4) 오토밸리로 상부 데크 (box deck) ----
    var dSpan = U.deckHalfSpan, dZ0 = ds0, dZ1 = ds1;
    var P = function (s, t, y) { return [U.ax + U.ux * s + (-U.uz) * t, y, U.az + U.uz * s + U.ux * t]; };
    var axN = [U.uz, 0, -U.ux], axU = [U.ux, 0, U.uz], axUp = up;
    (function () {
      var y0 = U.underside, y1 = U.deckTopY;
      B.concrete.quadF(P(dZ0, -dSpan, y0), P(dZ1, -dSpan, y0), P(dZ1, dSpan, y0), P(dZ0, dSpan, y0), COL.soffit, [0, -1, 0]);
      B.concrete.quadF(P(dZ0, -dSpan, y0), P(dZ0, dSpan, y0), P(dZ0, dSpan, y1), P(dZ0, -dSpan, y1), COL.concrete, [-U.ux, 0, -U.uz]);
      B.concrete.quadF(P(dZ1, -dSpan, y0), P(dZ1, dSpan, y0), P(dZ1, dSpan, y1), P(dZ1, -dSpan, y1), COL.concrete, [U.ux, 0, U.uz]);
      B.concrete.quadF(P(dZ0, -dSpan, y0), P(dZ1, -dSpan, y0), P(dZ1, -dSpan, y1), P(dZ0, -dSpan, y1), COL.concreteLight, [U.uz, 0, -U.ux]);
      B.concrete.quadF(P(dZ0, dSpan, y0), P(dZ1, dSpan, y0), P(dZ1, dSpan, y1), P(dZ0, dSpan, y1), COL.concreteLight, [-U.uz, 0, U.ux]);
      B.asphalt.quadF(P(dZ0, -dSpan, U.deckTopY + 0.012), P(dZ1, -dSpan, U.deckTopY + 0.012), P(dZ1, dSpan, U.deckTopY + 0.012), P(dZ0, dSpan, U.deckTopY + 0.012), COL.asphaltDeck, [0, 1, 0]);
    })();
    // 데크 차선 — 오토밸리로 진행 방향 = 데크 t(가로) 방향
    (function () {
      var y = U.deckTopY + 0.032;
      var tA = -dSpan + 0.45, tB = dSpan - 0.45;
      function lineS(s0, s1, color, dashed) {
        if (dashed) {
          for (var t = tA + 0.5; t < tB - 2.6; t += 7.0) {
            B.lines.quadF(P(s0, t, y), P(s1, t, y), P(s1, t + 3.0, y), P(s0, t + 3.0, y), color, [0, 1, 0]);
          }
        } else {
          B.lines.quadF(P(s0, tA, y), P(s1, tA, y), P(s1, tB, y), P(s0, tB, y), color, [0, 1, 0]);
        }
      }
      if (U.overheadWays && U.overheadWays.length) {
        // 확정본 overhead.ways: way 별로 s_extent_from_width_m 구간 + 차로 구분
        for (var wi = 0; wi < U.overheadWays.length; wi++) {
          var ow = U.overheadWays[wi];
          var ext = ow && ow.s_extent_from_width_m;
          if (!Array.isArray(ext) || ext.length !== 2) continue;
          var sLo = clamp(Math.min(ext[0], ext[1]), dZ0 + 0.2, dZ1 - 0.2), sHi = clamp(Math.max(ext[0], ext[1]), dZ0 + 0.2, dZ1 - 0.2);
          if (sHi - sLo < 2) continue;
          lineS(sLo + 0.02, sLo + 0.16, COL.lineWhite, false);
          lineS(sHi - 0.16, sHi - 0.02, COL.lineWhite, false);
          var wEst = num(ow.est_width_m, num(ow.game_width_m, 8));
          if (wEst >= 10) {
            lineS(sLo + (sHi - sLo) / 3 - 0.07, sLo + (sHi - sLo) / 3 + 0.07, COL.lineWhite, true);
            lineS(sLo + (sHi - sLo) * 2 / 3 - 0.07, sLo + (sHi - sLo) * 2 / 3 + 0.07, COL.lineWhite, true);
          }
        }
        // 본선 2줄(중앙분리 여유) 사이에 황색 중앙선
        var trunks = U.overheadWays.filter(function (o2) { return o2 && o2.highway === 'trunk' && Array.isArray(o2.s_extent_from_width_m); });
        if (trunks.length >= 2) {
          var a0 = Math.max(trunks[0].s_extent_from_width_m[0], trunks[0].s_extent_from_width_m[1]);
          var a1 = Math.min(trunks[1].s_extent_from_width_m[0], trunks[1].s_extent_from_width_m[1]);
          if (trunks[1].s_cross_m < trunks[0].s_cross_m) { a0 = Math.max(trunks[1].s_extent_from_width_m[0], trunks[1].s_extent_from_width_m[1]); a1 = Math.min(trunks[0].s_extent_from_width_m[0], trunks[0].s_extent_from_width_m[1]); }
          var sm = (a0 + a1) / 2;
          if (isNum(sm) && a1 > a0 && sm > dZ0 && sm < dZ1) {
            lineS(sm - 0.24, sm - 0.10, COL.lineYellow, false);
            lineS(sm + 0.10, sm + 0.24, COL.lineYellow, false);
          }
        }
      } else {
        // 폴백: 대칭 2개 편도 × 3차로
        var sMid = (dZ0 + dZ1) / 2;
        var halfW = (dZ1 - dZ0) / 2 - 0.45;
        for (var dir = -1; dir <= 1; dir += 2) {
          var sEdgeIn = sMid + dir * 0.55, sEdgeOut = sMid + dir * (halfW - 0.02);
          var sLo2 = Math.min(sEdgeIn, sEdgeOut), sHi2 = Math.max(sEdgeIn, sEdgeOut);
          lineS(sLo2, sLo2 + 0.14, COL.lineWhite, false);
          lineS(sHi2 - 0.14, sHi2, COL.lineWhite, false);
          for (var lane = 1; lane <= 2; lane++) {
            var sl = sEdgeIn + (sEdgeOut - sEdgeIn) * (lane / 3);
            lineS(sl - 0.07, sl + 0.07, COL.lineWhite, true);
          }
        }
        lineS(sMid - 0.24, sMid - 0.10, COL.lineYellow, false);
        lineS(sMid + 0.10, sMid + 0.24, COL.lineYellow, false);
      }
    })();
    // 데크 측면 방호벽 + 가드레일
    for (var edge = 0; edge < 2; edge++) {
      var se = edge === 0 ? dZ0 + 0.16 : dZ1 - 0.16;
      boxAt(B.concrete, P(se, 0, U.deckTopY + 0.42), axN, axUp, axU, dSpan - 0.1, 0.46, 0.17, COL.concreteLight);
      for (var t2 = -dSpan + 0.5; t2 <= dSpan - 0.4; t2 += 3.2) {
        boxAt(B.metal, P(se, t2, U.deckTopY + 1.18), axN, axUp, axU, 0.09, 0.34, 0.055, COL.metalDark);
      }
      for (var rl2 = 0; rl2 < 2; rl2++) {
        var ry2 = U.deckTopY + 1.06 + rl2 * 0.26;
        boxAt(B.metal, P(se, 0, ry2), axN, axUp, axU, dSpan - 0.25, 0.035, 0.045, COL.metal);
      }
    }
    // 접속 슬래브 (데크 끝 → 지면)
    for (var ab = -1; ab <= 1; ab += 2) {
      var tIn = ab * dSpan, tOut = ab * (dSpan + 2.4);
      var yLo = groundY - 0.045;
      B.asphalt.quadF(P(dZ0, tIn, U.deckTopY + 0.012), P(dZ1, tIn, U.deckTopY + 0.012), P(dZ1, tOut, yLo), P(dZ0, tOut, yLo), COL.asphaltDeck, [0, 1, 0]);
    }

    // ---- 5) 터널 천장 발광 스트립 + 바닥 광원 ----
    var lamps = [];
    if (U.lighting && U.lighting.length) {
      for (var lti = 0; lti < U.lighting.length; lti++) {
        var le = U.lighting[lti]; if (!le || !isNum(le.s_m) || !isNum(le.u_m)) continue;
        lamps.push({ s: le.s_m, t: le.u_m, color: le.color || COL.lamp, y: isNum(le.y) ? le.y : U.underside - 0.12 });
      }
    } else {
      var lampRowT = [-rw * 0.25, rw * 0.25];
      for (var lr = 0; lr < lampRowT.length; lr++) for (var sl = ds0 + 1.6; sl <= ds1 - 2.4; sl += 8) lamps.push({ s: sl + 1.2, t: lampRowT[lr], color: COL.lamp, y: U.underside - 0.10 });
    }
    for (var li2 = 0; li2 < lamps.length; li2++) {
      var Lp = lamps[li2];
      var sC = clamp(Lp.s, ds0 + 0.3, ds1 - 0.3), tC = clamp(Lp.t, -innerHalf + 0.5, innerHalf - 0.5);
      var yStrip = Math.min(Lp.y, U.underside - 0.03);
      var halfT = clamp((U.underside - 0.7 - yStrip), 0, 0.4); // 대략 스트립 두께
      boxAt(B.emissive, P(sC, tC, yStrip), axN, axUp, axU, 1.25, 0.045, 0.14, Lp.color);
      boxAt(B.metal, P(sC, tC, Math.min(U.underside - 0.01, yStrip + 0.07)), axN, axUp, axU, 1.34, 0.02, 0.18, COL.metalDark);
      // 바닥 광원(가산 혼합 글로우 쿼드)
      var gy = floorY + 0.045;
      B.glow.quadF(P(sC - 2.6, tC - 2.1, gy), P(sC + 2.6, tC - 2.1, gy), P(sC + 2.6, tC + 2.1, gy), P(sC - 2.6, tC + 2.1, gy), Lp.color, [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }

    // ---- 6) 표지판 ----
    var grayUV = [[TILES.gray[0], TILES.gray[1]], [TILES.gray[2], TILES.gray[1]], [TILES.gray[2], TILES.gray[3]], [TILES.gray[0], TILES.gray[3]]];
    function tileUVs(tl) { return [[tl[0], tl[1]], [tl[2], tl[1]], [tl[2], tl[3]], [tl[0], tl[3]]]; }
    function addPlate(center, frontNormal, width, height, thickness, rightAxis, tileUVs4, edgeColor) {
      var F = norm3(frontNormal);
      var Yv = [0, 1, 0];
      var A = rightAxis ? norm3(rightAxis) : norm3(cross3([-F[0], -F[1], -F[2]], Yv));
      var hw = width / 2, hh = height / 2, hd = thickness / 2;
      var cF = [center[0] + F[0] * hd, center[1] + F[1] * hd, center[2] + F[2] * hd];
      var cB = [center[0] - F[0] * hd, center[1] - F[1] * hd, center[2] - F[2] * hd];
      var corner = function (c0, sx, sy) { return [c0[0] - A[0] * hw * sx + Yv[0] * hh * sy, c0[1] - A[1] * hw * sx + Yv[1] * hh * sy, c0[2] - A[2] * hw * sx + Yv[2] * hh * sy]; };
      B.sign.quadF(corner(cF, 1, -1), corner(cF, -1, -1), corner(cF, -1, 1), corner(cF, 1, 1), '#ffffff', F, [tileUVs4[0], tileUVs4[1], tileUVs4[2], tileUVs4[3]]);
      B.sign.quadF(corner(cB, 1, -1), corner(cB, -1, -1), corner(cB, -1, 1), corner(cB, 1, 1), edgeColor || COL.signEdge, [-F[0], -F[1], -F[2]], [grayUV[0], grayUV[1], grayUV[2], grayUV[3]]);
      B.sign.quadF(corner(cF, 1, 1), corner(cF, -1, 1), corner(cB, -1, 1), corner(cB, 1, 1), edgeColor || COL.signEdge, Yv, [grayUV[0], grayUV[1], grayUV[2], grayUV[3]]);
      B.sign.quadF(corner(cF, 1, -1), corner(cF, -1, -1), corner(cB, -1, -1), corner(cB, 1, -1), edgeColor || COL.signEdge, [-Yv[0], -Yv[1], -Yv[2]], [grayUV[0], grayUV[1], grayUV[2], grayUV[3]]);
      B.sign.quadF(corner(cF, 1, -1), corner(cF, 1, 1), corner(cB, 1, 1), corner(cB, 1, -1), edgeColor || COL.signEdge, A, [grayUV[0], grayUV[1], grayUV[2], grayUV[3]]);
      B.sign.quadF(corner(cF, -1, -1), corner(cF, -1, 1), corner(cB, -1, 1), corner(cB, -1, -1), edgeColor || COL.signEdge, [-A[0], -A[1], -A[2]], [grayUV[0], grayUV[1], grayUV[2], grayUV[3]]);
    }
    var nameTile = U._tileIndex === 1 ? TILES.nameB : TILES.nameA;
    var negU = [-U.ux, 0, -U.uz], posU = [U.ux, 0, U.uz];
    var bandH = U.deckTopY - U.underside; // 0.7m 파사드 띠
    var plateH = Math.min(0.60, bandH - 0.10);
    var midY = U.underside + bandH * 0.5;
    // 포털 명판(덮개 양 끝 파사드에 부착) + 제한높이 바
    addPlate(P(ds0 - 0.06, -3.4, midY), negU, 6.4, plateH, 0.10, axN, tileUVs(nameTile));
    addPlate(P(ds1 + 0.06, -3.4, midY), posU, 6.4, plateH, 0.10, axN, tileUVs(nameTile));
    var barH = Math.min(0.46, bandH - 0.16), barY = U.underside + 0.08 + barH / 2 + 0.02;
    addPlate(P(ds0 - 0.07, 4.6, barY), negU, 4.0, barH, 0.10, axN, tileUVs(TILES.height));
    addPlate(P(ds1 + 0.07, 4.6, barY), posU, 4.0, barH, 0.10, axN, tileUVs(TILES.height));

    // 진입 안내 표지판 (램프 시작점 옆, 운전자 진행방향 오른쪽)
    function addGuideSign(sAt, sideSign, facing) {
      var fr = frameAtSample(U, sAt);
      var tPos = sideSign * (outerHalf + 1.7);
      var base = [fr.x + fr.nx * tPos, U.apronY, fr.z + fr.nz * tPos];
      var bw = 3.4, bh = 1.7, cy = 3.55;
      var F = norm3(facing);
      var A = norm3(cross3([-F[0], -F[1], -F[2]], [0, 1, 0]));
      var center = [base[0] + F[0] * 0.09, cy, base[2] + F[2] * 0.09];
      addPlate(center, F, bw, bh, 0.12, A, tileUVs(TILES.guide));
      for (var ps = -1; ps <= 1; ps += 2) {
        var px = base[0] + A[0] * (bw / 2 - 0.35) * ps, pz = base[2] + A[2] * (bw / 2 - 0.35) * ps;
        var pTop = cy + bh / 2 - 0.1;
        boxAt(B.metal, [px, (base[1] + pTop) / 2, pz], axN, axUp, axU, 0.07, (pTop - base[1]) / 2, 0.07, COL.metalDark);
      }
    }
    addGuideSign(-rampRun + 5.0, 1, negU);
    addGuideSign(L + rampRun - 5.0, -1, posU);

    // ---- 7) 절개 지면 커버(apron) — 교량 횡단 구간은 비움 ----
    var apW = U.apronWidth;
    var skipA = ds0 - 2.6, skipB = ds1 + 2.6;
    var s0A = -rampRun - 4, s1A = L + rampRun + 4;
    var apronRanges = [[s0A, Math.max(s0A, Math.min(skipA, s1A))], [Math.min(s1A, Math.max(skipB, s0A)), s1A]].filter(function (r) { return r[1] - r[0] > 0.5; });
    for (var ar = 0; ar < apronRanges.length; ar++) {
      var ra0 = apronRanges[ar][0], ra1 = apronRanges[ar][1];
      var nSegA = Math.max(1, Math.ceil((ra1 - ra0) / 12));
      for (var sg = 0; sg < nSegA; sg++) {
        var sA = ra0 + (ra1 - ra0) * (sg / nSegA), sB = ra0 + (ra1 - ra0) * ((sg + 1) / nSegA);
        var fA = frameAtSample(U, sA), fB = frameAtSample(U, sB);
        for (var sdA = -1; sdA <= 1; sdA += 2) {
          var ti = sdA * outerHalf, to = sdA * (outerHalf + apW);
          B.concrete.quadF(ptAt(fA, ti, U.apronY), ptAt(fA, to, U.apronY), ptAt(fB, to, U.apronY), ptAt(fB, ti, U.apronY), COL.apron, [0, 1, 0]);
          var skFace = [sdA * fA.nx, 0, sdA * fA.nz];
          B.concrete.quadF(ptAt(fA, to, U.groundY - 0.28), ptAt(fB, to, U.groundY - 0.28), ptAt(fB, to, U.apronY), ptAt(fA, to, U.apronY), COL.apronSkirt, skFace);
        }
      }
    }

    // ---- 8) 실광원 (지하차도당 PointLight 1개) ----
    var lightCount = 0;
    if (!opts || opts.pointLights !== false) {
      try {
        var cMid = P((ds0 + ds1) / 2, 0, U.underside - 0.5);
        var pl = new THREE.PointLight(0xffe1b0, 24, Math.max(20, (ds1 - ds0) * 0.85), 2);
        pl.position.set(cMid[0], cMid[1], cMid[2]);
        pl.name = 'underpassLight-' + U.id;
        pl.userData.v7underpass = U.id;
        STATE.root.add(pl); STATE.lights.push(pl); lightCount = 1;
      } catch (e) {}
    }
    return lightCount;
  }

  /* -------------------------------------------------------------- 빌드/정리 */
  function dispose() {
    var i;
    if (STATE.root) {
      if (STATE.root.parent && STATE.root.parent.remove) STATE.root.parent.remove(STATE.root);
      else if (STATE.scene && STATE.scene.remove) STATE.scene.remove(STATE.root);
    }
    for (i = 0; i < STATE.geoms.length; i++) { try { STATE.geoms[i].dispose(); } catch (e) {} }
    for (i = 0; i < STATE.mats.length; i++) { try { STATE.mats[i].dispose(); } catch (e) {} }
    for (i = 0; i < STATE.texs.length; i++) { try { STATE.texs[i].dispose(); } catch (e) {} }
    if (STATE.root && STATE.root.clear) { try { STATE.root.clear(); } catch (e) {} }
    STATE.root = null; STATE.built = false; STATE.underpasses = []; STATE.geoms = []; STATE.mats = []; STATE.texs = []; STATE.lights = []; STATE.info = null; STATE.dataSource = 'none';
  }

  function resolveRaw(data, opts) {
    if (data && typeof data === 'object') return { raw: data, source: 'injected' };
    if (opts && opts.data && typeof opts.data === 'object') return { raw: opts.data, source: 'injected' };
    if (root.V7_UNDERPASS_DATA && typeof root.V7_UNDERPASS_DATA === 'object') return { raw: root.V7_UNDERPASS_DATA, source: 'V7_UNDERPASS_DATA' };
    if (root.__JUNGSAN_UNDERPASSES__ && typeof root.__JUNGSAN_UNDERPASSES__ === 'object') return { raw: root.__JUNGSAN_UNDERPASSES__, source: '__JUNGSAN_UNDERPASSES__' };
    if (root.__JUNGSAN_OSM__ && root.__JUNGSAN_OSM__.roads) return { raw: null, source: 'osm' };
    return { raw: null, source: 'fallback' };
  }

  function extractItems(raw) {
    if (!raw) return null;
    if (Array.isArray(raw)) return raw;
    if (Array.isArray(raw.underpasses)) return raw.underpasses;
    if (Array.isArray(raw.items)) return raw.items;
    if (raw.start || raw.pts || raw.axis) return [raw];
    return null;
  }

  function buildFromData(scene, data, opts) {
    opts = opts || {};
    if (typeof THREE === 'undefined' || !THREE) throw new Error('V7Underpass: THREE 가 필요합니다');
    if (!scene || !scene.add) throw new Error('V7Underpass: scene 이 필요합니다');
    dispose();
    STATE.scene = scene; STATE.opts = opts;
    var res = resolveRaw(data, opts);
    var osm = (opts.osmData && opts.osmData.roads) ? opts.osmData : (root.__JUNGSAN_OSM__ || null);
    var srcTag = res.source;
    var items = extractItems(res.raw);
    if (!items || !items.length) {
      items = DEFAULTS.fallback.underpasses.map(function (d) { return Object.assign({}, d); });
      if (srcTag === 'fallback') {
        // 내장 폴백: deckStart/deckEnd·램프 길이까지 그대로
      } else if (!osm || !osm.roads) {
        srcTag = 'fallback';
      } else {
        // OSM 기반: 좌표만 남기고 덮개 구간은 OSM 오토밸리로 교차 실측으로
        for (var it = 0; it < items.length; it++) { delete items[it].deckStart; delete items[it].deckEnd; }
      }
    }
    STATE.yOffset = num(opts.yOffset, DEFAULTS.yOffset);

    var list = [];
    for (var i = 0; i < items.length && i < 4; i++) {
      var U = normalizeUnderpass(items[i], i, osm, DEFAULTS, srcTag);
      if (!U) continue;
      U._tileIndex = i;
      var ex = {};
      for (var j = 0; j < items.length; j++) {
        var wj = items[j] && firstDef(items[j].osm_way, items[j].osmWay);
        if (wj != null) ex[wj] = true;
      }
      var extraEx = (opts.excludeWayIds || []);
      for (var x = 0; x < extraEx.length; x++) ex[extraEx[x]] = true;
      var step = isNum(opts.rampStep) && opts.rampStep > 0.5 ? opts.rampStep : DEFAULTS.rampStep;
      var built = buildSamples(U, osm, ex, step);
      U.samples = built.samples;
      U.rampPathInfo = { southPts: built.southPts, northPts: built.northPts, sampleCount: built.sampleCount, southSrc: built.southSrc, northSrc: built.northSrc };
      list.push(U);
    }
    if (!list.length) { STATE.built = false; return false; }

    STATE.root = new THREE.Group();
    STATE.root.name = 'v7-underpass';
    STATE.root.userData = { v7underpass: true, version: VERSION };
    STATE.root.position.y = STATE.yOffset;

    var B = {
      asphalt: new Builder('asphalt'), concrete: new Builder('concrete'), metal: new Builder('metal'),
      lines: new Builder('lines'), emissive: new Builder('emissive'), glow: new Builder('glow'), sign: new Builder('sign')
    };
    var atlas = createAtlas(list);
    if (atlas.texture) STATE.texs.push(atlas.texture);

    var glowTex = null;
    if (typeof document !== 'undefined' && document.createElement) {
      try {
        var cv = document.createElement('canvas'); cv.width = 128; cv.height = 128;
        var g2 = cv.getContext('2d');
        if (g2) {
          g2.clearRect(0, 0, 128, 128);
          var rg = g2.createRadialGradient(64, 64, 2, 64, 64, 64);
          rg.addColorStop(0, 'rgba(255,245,220,0.95)'); rg.addColorStop(0.35, 'rgba(255,225,170,0.55)');
          rg.addColorStop(0.7, 'rgba(255,200,120,0.16)'); rg.addColorStop(1, 'rgba(255,190,100,0)');
          g2.fillStyle = rg; g2.fillRect(0, 0, 128, 128);
          glowTex = new THREE.CanvasTexture(cv);
          if (THREE.SRGBColorSpace !== undefined) glowTex.colorSpace = THREE.SRGBColorSpace;
          STATE.texs.push(glowTex);
        }
      } catch (e) { glowTex = null; }
    }

    var mats = {
      asphalt: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.0 }),
      concrete: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.0 }),
      metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.45 }),
      lines: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      emissive: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }),
      glow: new THREE.MeshBasicMaterial({
        map: glowTex || null, color: glowTex ? 0xffffff : 0xffd9a0, transparent: true, opacity: 0.62,
        blending: THREE.AdditiveBlending, depthWrite: false, vertexColors: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
      }),
      sign: new THREE.MeshStandardMaterial({ map: atlas.texture || null, vertexColors: true, roughness: 0.72, metalness: 0.05 })
    };
    if (atlas.texture) mats.sign.color.setRGB(1, 1, 1);
    STATE.mats = [mats.asphalt, mats.concrete, mats.metal, mats.lines, mats.emissive, mats.glow, mats.sign];

    var totalLights = 0;
    for (var u = 0; u < list.length; u++) totalLights += buildOne(list[u], B, atlas, opts, THREE);

    var meshNames = Object.keys(B);
    var meshes = {}, totalTris = 0, drawCalls = 0;
    for (var m = 0; m < meshNames.length; m++) {
      var nm = meshNames[m], builder = B[nm];
      if (!builder.p.length) continue;
      var geo = builder.toGeometry(THREE);
      if (!geo) continue;
      var mesh = new THREE.Mesh(geo, mats[nm]);
      mesh.name = 'underpass-' + nm;
      mesh.frustumCulled = nm !== 'glow';
      if (opts.shadows !== false) {
        mesh.castShadow = (nm === 'concrete' || nm === 'metal');
        mesh.receiveShadow = (nm === 'asphalt' || nm === 'concrete' || nm === 'lines');
      }
      if (nm === 'glow') mesh.renderOrder = 3;
      if (nm === 'lines') mesh.renderOrder = 1;
      STATE.root.add(mesh);
      STATE.geoms.push(geo);
      meshes[nm] = { tris: builder.tris, vertices: builder.p.length / 3 };
      totalTris += builder.tris; drawCalls++;
    }

    if (scene.add) scene.add(STATE.root);
    STATE.underpasses = list;
    STATE.built = true;
    STATE.dataSource = srcTag;
    STATE.rawData = res.raw || null;

    var infoU = list.map(function (U) {
      return {
        id: U.id, name: U.name, nameEn: U.nameEn, osmWay: U.osmWay,
        start: U.start.slice(), end: U.end.slice(), length: +U.L.toFixed(2),
        lanes: U.lanes, laneWidth: +U.laneWidth.toFixed(3), roadwayWidth: U.roadwayWidth, sidewalk: U.sidewalk, innerWidth: +(U.innerHalf * 2).toFixed(2), outerWidth: +(U.outerHalf * 2).toFixed(2),
        clearance: U.clearance, deckThickness: U.deckThickness, deckTopY: U.deckTopY, underside: +U.underside.toFixed(3),
        groundY: U.groundY, floorY: +U.floorY.toFixed(3), depth: +U.floorDepth.toFixed(2),
        rampGrade: +U.rampGrade.toFixed(5), rampGradePct: +(U.rampGrade * 100).toFixed(3), rampRun: +U.rampRun.toFixed(2), rampTargetGrade: U.rampTargetGrade,
        totalLength: +(U.L + 2 * U.rampRun).toFixed(2),
        wallTop: +U.wallTop.toFixed(2), wallHeightMax: U.wallHeightMax, railingHeight: U.railingHeight,
        deckStart: +U.deckStart.toFixed(2), deckEnd: +U.deckEnd.toFixed(2), deckSpan: +U.deckSpan.toFixed(2), deckHalfSpan: +U.deckHalfSpan.toFixed(2),
        deckSrc: U.deckSrc, source: U.fromJson ? (U.source + '+json') : U.source, fromJson: U.fromJson,
        rampSamples: U.rampPathInfo, lamps: U.lighting ? U.lighting.length : null, demElev: U.demElev || null,
        overheadWays: U.overheadWays ? U.overheadWays.length : 0, apronWidth: +U.apronWidth.toFixed(2)
      };
    });
    STATE.info = {
      version: VERSION, built: true, count: list.length, dataSource: srcTag, yOffset: STATE.yOffset, worldDeckY: +(STATE.yOffset + list[0].deckTopY).toFixed(3),
      underpasses: infoU,
      meshes: meshes, triangles: totalTris, drawCalls: drawCalls,
      lights: totalLights, textures: { atlas: !!atlas.texture, glow: !!glowTex },
      rampGradeRange: { min: +Math.min.apply(null, infoU.map(function (q) { return q.rampGradePct; })).toFixed(3), max: +Math.max.apply(null, infoU.map(function (q) { return q.rampGradePct; })).toFixed(3) }
    };
    return true;
  }

  function build(scene, opts) {
    opts = opts || {};
    var data = opts.data !== undefined ? opts.data : null;
    return buildFromData(scene, data, opts);
  }
  function reload(scene, data, opts) {
    opts = opts || {};
    var d = data !== undefined && data !== null ? data : (opts.data !== undefined ? opts.data : null);
    return buildFromData(scene, d, opts);
  }

  function getHeight(x, z) {
    if (!STATE.built || !isNum(x) || !isNum(z)) return 0;
    var found = null;
    for (var i = 0; i < STATE.underpasses.length; i++) {
      var r = surfaceAt(STATE.underpasses[i], x, z);
      if (r && (!found || r.y < found.y)) found = r;
    }
    return found ? found.y + STATE.yOffset : 0;
  }
  function isInside(x, z) {
    if (!STATE.built || !isNum(x) || !isNum(z)) return false;
    for (var i = 0; i < STATE.underpasses.length; i++) {
      var U = STATE.underpasses[i];
      var pr = projectToUnderpass(U, x, z); if (!pr) continue;
      if (Math.abs(pr.t) <= U.innerHalf + 0.001 && pr.s >= -U.rampRun - 0.01 && pr.s <= U.L + U.rampRun + 0.01) return true;
    }
    return false;
  }
  function isUnderDeck(x, z) {
    if (!STATE.built || !isNum(x) || !isNum(z)) return false;
    for (var i = 0; i < STATE.underpasses.length; i++) {
      var U = STATE.underpasses[i];
      var pr = projectToUnderpass(U, x, z); if (!pr) continue;
      if (Math.abs(pr.t) <= U.innerHalf + 0.001 && pr.s >= U.deckStart && pr.s <= U.deckEnd) return true;
    }
    return false;
  }
  function isOnDeck(x, z) {
    if (!STATE.built || !isNum(x) || !isNum(z)) return false;
    for (var i = 0; i < STATE.underpasses.length; i++) {
      var U = STATE.underpasses[i];
      var pr = projectToUnderpass(U, x, z); if (!pr) continue;
      var at = Math.abs(pr.t);
      if (at > U.innerHalf && at <= U.deckHalfSpan + 0.001 && pr.s >= U.deckStart - 0.001 && pr.s <= U.deckEnd + 0.001) return true;
    }
    return false;
  }
  function isInCorridor(x, z, margin) {
    if (!STATE.built || !isNum(x) || !isNum(z)) return false;
    var mg = isNum(margin) ? margin : 0;
    for (var i = 0; i < STATE.underpasses.length; i++) {
      var U = STATE.underpasses[i];
      var pr = projectToUnderpass(U, x, z); if (!pr) continue;
      if (Math.abs(pr.t) <= U.outerHalf + mg && pr.s >= -U.rampRun - mg && pr.s <= U.L + U.rampRun + mg) return true;
    }
    return false;
  }
  function getSurfaceInfo(x, z) {
    if (!STATE.built || !isNum(x) || !isNum(z)) return null;
    for (var i = 0; i < STATE.underpasses.length; i++) {
      var r = surfaceAt(STATE.underpasses[i], x, z);
      if (r) return {
        y: r.y + STATE.yOffset, datumY: r.y, zone: r.zone, s: +r.s.toFixed(3), t: +r.t.toFixed(3),
        id: r.underpass.id, name: r.underpass.name, onDeck: r.zone === 'deck',
        inside: r.zone === 'tunnel' || r.zone === 'ramp' || r.zone === 'open-cut' || r.zone === 'sidewalk',
        underDeck: r.zone === 'tunnel'
      };
    }
    return null;
  }
  function getInfo() {
    if (!STATE.info) return { version: VERSION, built: false, count: 0, underpasses: [] };
    return JSON.parse(JSON.stringify(STATE.info));
  }
  function getCorridors() {
    return STATE.underpasses.map(function (U) {
      return {
        id: U.id, name: U.name, start: U.start.slice(), end: U.end.slice(), length: U.L, outerHalf: U.outerHalf, innerHalf: U.innerHalf,
        rampRun: U.rampRun, deckStart: U.deckStart, deckEnd: U.deckEnd, floorY: U.floorY, deckTopY: U.deckTopY, clearance: U.clearance,
        samples: U.samples.map(function (s) { return { s: +s.s.toFixed(2), x: +s.x.toFixed(2), z: +s.z.toFixed(2) }; })
      };
    });
  }

  root.V7Underpass = {
    VERSION: VERSION,
    build: build, reload: reload, dispose: dispose,
    getHeight: getHeight, isInside: isInside, isUnderDeck: isUnderDeck, isOnDeck: isOnDeck, isInCorridor: isInCorridor,
    getSurfaceInfo: getSurfaceInfo, getInfo: getInfo, getCorridors: getCorridors,
    DEFAULTS: DEFAULTS
  };
})(typeof window !== 'undefined' ? window : globalThis);
