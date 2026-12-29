/* ==========================================================================
 * 멍멍골목 v7 — v7_crosswalk.js
 *  · data/jungsan_osm.js 의 실제 OSM 지오메트리(roads · crossings)로
 *      (1) 횡단보도 영역(사각형) — world.js가 실제로 그리는 횡단보도와 동일한 규칙으로 생성:
 *          crossings[i] 좌표에서 drive 도로(폭 w>=5, 교량 제외) 최근접 세그먼트(9m 이내)에 투영,
 *          5m 이내 중복 제거, 진행방향 길이 4.0m(barLen), 도로 폭 방향 across=min(r.w-1, 20)m
 *      (2) 차도(도로면) 영역 — drive 도로 세그먼트와 폭 r.w (반폭 r.w/2) 기반
 *  · evaluate(x,z) → { onRoad, onCrosswalk, jaywalking, roadName, roadHw, roadW, crosswalkId }
 *  · createJudge(opts) — 짧은 쿨다운(기본 4초) 무단횡단 판정기 + 횡단보도 안전 통과 이벤트
 *  · 노출 API(window.V7Crosswalk): build(DATA) / createJudge(opts) / CROSSWALK_LEN / constants
 * ========================================================================== */
(function (root) {
  'use strict';

  var BAR_LEN = 4.0;           // world.js 횡단보도 바 길이(진행방향) 4.0m
  var BAR_W = 0.5;             // world.js 바 폭(도로 폭 방향)
  var ACROSS_MAX = 20;         // world.js across = min(rw - 1.0, 20)
  var MATCH_DIST = 9;          // world.js: crossings 좌표가 도로 중심선 9m 이내일 때 매핑
  var DEDUPE_DIST = 5;         // world.js: 5m 이내 중복 횡단보도 제거
  var ROAD_MARGIN = 0.15;      // 차도 판정 여유(도로 폭 절반 + 0.15m)
  var CROSS_GRACE_LEN = 0.55;  // 횡단보도 판정 여유(진행방향 ±0.55m)
  var CROSS_GRACE_ACROSS = 0.4; // 횡단보도 판정 여유(폭 방향 ±0.4m)
  var GRID = 32;               // 공간 해시 셀 크기(m)

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function build(DATA) {
    if (!DATA) throw new Error('V7Crosswalk.build: DATA required');
    var roads = DATA.roads || [];
    var driveRoads = roads.filter(function (r) { return !!r.drive; });
    var crossings = DATA.crossings || [];

    /* ---- 1) 횡단보도 영역 생성 (world.js와 동일 규칙) ---- */
    var crossRects = [];
    var seen = [];
    for (var ci = 0; ci < crossings.length; ci++) {
      var cr = crossings[ci];
      var best = null;
      for (var ri = 0; ri < driveRoads.length; ri++) {
        var r = driveRoads[ri];
        if (r.w < 5 || r.bridge) continue;
        for (var pi = 0; pi < r.pts.length - 1; pi++) {
          var a = r.pts[pi], b = r.pts[pi + 1];
          var dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
          if (l2 < 1) continue;
          var t = clamp(((cr[0] - a[0]) * dx + (cr[1] - a[1]) * dz) / l2, 0, 1);
          var px = a[0] + dx * t, pz = a[1] + dz * t;
          var d = Math.hypot(cr[0] - px, cr[1] - pz);
          if (d < MATCH_DIST && (!best || d < best.d)) best = { d: d, dx: dx, dz: dz, r: r, px: px, pz: pz };
        }
      }
      if (!best) continue;
      var dup = false;
      for (var si = 0; si < seen.length; si++) if (Math.hypot(seen[si][0] - cr[0], seen[si][1] - cr[1]) < DEDUPE_DIST) { dup = true; break; }
      if (dup) continue;
      seen.push([cr[0], cr[1]]);
      var dl = Math.hypot(best.dx, best.dz) || 1;
      var tx = best.dx / dl, tz = best.dz / dl;
      var nx = tz, nz = -tx;
      var rw = best.r.w;
      var across = Math.min(rw - 1.0, ACROSS_MAX);
      crossRects.push({
        id: 'cw-' + crossRects.length, srcIndex: ci,
        x: +best.px.toFixed(3), z: +best.pz.toFixed(3),
        tx: tx, tz: tz, nx: nx, nz: nz,
        rw: rw, across: across,
        halfLen: BAR_LEN / 2, halfAcross: across / 2,
        roadId: best.r.id, roadName: best.r.name || '', roadHw: best.r.hw || '', matchDist: +best.d.toFixed(2)
      });
    }

    /* ---- 2) 차도(도로면) 세그먼트 공간 그리드 ---- */
    var roadGrid = new Map();
    var roadSegs = [];
    for (var rd = 0; rd < driveRoads.length; rd++) {
      var r2 = driveRoads[rd];
      for (var pj = 0; pj < r2.pts.length - 1; pj++) {
        var a2 = r2.pts[pj], b2 = r2.pts[pj + 1];
        var seg = {
          ax: a2[0], az: a2[1], bx: b2[0], bz: b2[1],
          dx: b2[0] - a2[0], dz: b2[1] - a2[1],
          len2: Math.pow(b2[0] - a2[0], 2) + Math.pow(b2[1] - a2[1], 2),
          halfW: r2.w / 2, w: r2.w, id: r2.id, name: r2.name || '', hw: r2.hw || '', bridge: !!r2.bridge
        };
        roadSegs.push(seg);
        var pad = seg.halfW + 2;
        var x0 = Math.floor((Math.min(a2[0], b2[0]) - pad) / GRID), x1 = Math.floor((Math.max(a2[0], b2[0]) + pad) / GRID);
        var z0 = Math.floor((Math.min(a2[1], b2[1]) - pad) / GRID), z1 = Math.floor((Math.max(a2[1], b2[1]) + pad) / GRID);
        for (var ix = x0; ix <= x1; ix++) for (var iz = z0; iz <= z1; iz++) {
          var k = ix + ',' + iz;
          if (!roadGrid.has(k)) roadGrid.set(k, []);
          roadGrid.get(k).push(seg);
        }
      }
    }

    /* ---- 3) 횡단보도 공간 그리드 ---- */
    var crossGrid = new Map();
    for (var k2 = 0; k2 < crossRects.length; k2++) {
      var cw = crossRects[k2];
      var c0x = Math.floor((cw.x - 14) / GRID), c1x = Math.floor((cw.x + 14) / GRID);
      var c0z = Math.floor((cw.z - 14) / GRID), c1z = Math.floor((cw.z + 14) / GRID);
      for (var jx = c0x; jx <= c1x; jx++) for (var jz = c0z; jz <= c1z; jz++) {
        var ck = jx + ',' + jz;
        if (!crossGrid.has(ck)) crossGrid.set(ck, []);
        crossGrid.get(ck).push(cw);
      }
    }

    var lastRoad = null;

    /* ---- 4) 판정 ---- */
    function evaluate(x, z) {
      if (!isFinite(x) || !isFinite(z)) return { onRoad: false, onCrosswalk: false, jaywalking: false, roadName: '', roadHw: '', roadW: 0, crosswalkId: null, gap: 99, roadId: null };
      var gx = Math.floor(x / GRID), gz = Math.floor(z / GRID);
      // 차도 판정: 현재 셀 반경 1칸 내 세그먼트에서 '도로면 안'인 가장 가까운 도로
      var bestGap = 99, bestSeg = null;
      for (var ax = -1; ax <= 1; ax++) for (var az = -1; az <= 1; az++) {
        var list = roadGrid.get((gx + ax) + ',' + (gz + az));
        if (!list) continue;
        for (var i = 0; i < list.length; i++) {
          var s = list[i];
          if (s.bridge) continue;
          var t = s.len2 > 1e-6 ? clamp(((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.len2, 0, 1) : 0;
          var px = s.ax + s.dx * t, pz = s.az + s.dz * t;
          var d = Math.hypot(x - px, z - pz);
          var gap = d - s.halfW;
          if (gap < bestGap) { bestGap = gap; bestSeg = s; }
        }
      }
      var onRoad = !!(bestSeg && bestGap <= ROAD_MARGIN);
      if (onRoad) lastRoad = bestSeg;

      // 횡단보도 판정
      var hit = null;
      var clist = crossGrid.get(gx + ',' + gz);
      if (clist) {
        for (var k = 0; k < clist.length; k++) {
          var cw = clist[k];
          var rx = x - cw.x, rz = z - cw.z;
          var u = rx * cw.tx + rz * cw.tz; // 진행방향 성분
          var v = rx * cw.nx + rz * cw.nz; // 도로 폭 방향 성분
          if (Math.abs(u) <= cw.halfLen + CROSS_GRACE_LEN && Math.abs(v) <= cw.halfAcross + CROSS_GRACE_ACROSS) {
            // 같은 도로의 횡단보도 우선
            if (!hit || (bestSeg && cw.roadId === bestSeg.id) || cw.matchDist < hit.matchDist) hit = cw;
          }
        }
      }
      var onCrosswalk = !!hit;
      return {
        onRoad: onRoad, onCrosswalk: onCrosswalk, jaywalking: onRoad && !onCrosswalk,
        roadName: onRoad ? (bestSeg.name || '') : '', roadHw: onRoad ? bestSeg.hw : '', roadW: onRoad ? bestSeg.w : 0,
        roadId: onRoad ? bestSeg.id : null, gap: onRoad ? +bestGap.toFixed(2) : null,
        crosswalkId: hit ? hit.id : null
      };
    }

    return {
      evaluate: evaluate,
      crosswalks: crossRects,
      roadSegCount: roadSegs.length,
      driveRoadCount: driveRoads.length,
      sourceCrossings: crossings.length,
      constants: { BAR_LEN: BAR_LEN, BAR_W: BAR_W, ACROSS_MAX: ACROSS_MAX, MATCH_DIST: MATCH_DIST, DEDUPE_DIST: DEDUPE_DIST, ROAD_MARGIN: ROAD_MARGIN, CROSS_GRACE_LEN: CROSS_GRACE_LEN, CROSS_GRACE_ACROSS: CROSS_GRACE_ACROSS, GRID: GRID }
    };
  }

  /* 무단횡단 판정기: 차도 진입(횡단보도 밖) 시 쿨다운마다 'jaywalk' 이벤트,
   * 횡단보도로 차도를 건너기 시작하면 'crosswalk-enter', 차도를 벗어나면 'crosswalk-complete' 이벤트. */
  function createJudge(api, opts) {
    opts = opts || {};
    var cooldownSec = opts.cooldownSec == null ? 4.0 : opts.cooldownSec;
    var cd = 0;
    var inCrossing = false;
    var crossingRoadName = '';
    var lastEval = { onRoad: false, onCrosswalk: false, jaywalking: false, roadName: '', roadHw: '', roadW: 0, crosswalkId: null };

    function update(x, z, dt) {
      dt = Math.max(0, dt || 0);
      if (cd > 0) cd = Math.max(0, cd - dt);
      var ev = api.evaluate(x, z);
      lastEval = ev;
      var out = null;
      if (ev.jaywalking) {
        inCrossing = false;
        if (cd <= 0) {
          cd = cooldownSec;
          out = { type: 'jaywalk', roadName: ev.roadName || '', roadHw: ev.roadHw || '', roadW: ev.roadW || 0, x: x, z: z, cooldownSec: cooldownSec };
        }
      } else if (ev.onRoad && ev.onCrosswalk) {
        if (!inCrossing) {
          inCrossing = true;
          crossingRoadName = ev.roadName || '';
          out = { type: 'crosswalk-enter', roadName: crossingRoadName, crosswalkId: ev.crosswalkId };
        }
      } else if (!ev.onRoad) {
        if (inCrossing) {
          inCrossing = false;
          out = { type: 'crosswalk-complete', roadName: crossingRoadName };
        }
      }
      return out;
    }

    return {
      update: update,
      evaluate: function (x, z) { return api.evaluate(x, z); },
      reset: function () { cd = 0; inCrossing = false; crossingRoadName = ''; },
      getCooldown: function () { return cd; },
      setCooldown: function (v) { cd = Math.max(0, +v || 0); },
      isInCrossing: function () { return inCrossing; },
      last: function () { return lastEval; },
      cooldownSec: cooldownSec
    };
  }

  root.V7Crosswalk = {
    build: build, createJudge: createJudge,
    BAR_LEN: BAR_LEN, BAR_W: BAR_W, ACROSS_MAX: ACROSS_MAX, MATCH_DIST: MATCH_DIST, DEDUPE_DIST: DEDUPE_DIST,
    ROAD_MARGIN: ROAD_MARGIN, CROSS_GRACE_LEN: CROSS_GRACE_LEN, CROSS_GRACE_ACROSS: CROSS_GRACE_ACROSS
  };
})(typeof window !== 'undefined' ? window : globalThis);
