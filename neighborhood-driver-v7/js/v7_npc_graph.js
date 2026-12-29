/* ==========================================================================
 * 멍멍골목 v7.2 — js/v7_npc_graph.js (실제 OSM 인도·횡단보도 기반 NPC 보행 그래프)
 *  · V7NpcSystem 기본 그래프(원점 중심 합성 동네) 대신, 실제 중산초 주변 OSM 도로에서
 *      - 인도(sidewalk) 중심선을 따라 9m 간격 waypoint(건물·다른 도로·지하차도 절개장에 막히면 끊음)
 *      - OSM crossings(횡단보도) 위치마다 좌우 인도 노드를 잇는 isCrosswalk 엣지(유일한 도로 횡단 경로)
 *    를 만든다. 차도 엣지는 만들지 않으므로 NPC 무단횡단 0.
 *  · zone: school(중산초 부지·정문 근처) / park(녹지) / shop(상가 랜드마크 근처) / crosswalk / sidewalk
 *  · 노출: window.V7NpcGraph = { build(world, DATA, opts), VERSION }
 * ========================================================================== */
(function (root) {
  'use strict';

  var VERSION = '7.2.0';
  var CURB_W = 0.22;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function sideWidthOf(hw) {
    if (hw === 'trunk' || hw === 'primary') return 2.8;
    if (hw === 'trunk_link' || hw === 'secondary') return 2.2;
    if (hw === 'tertiary' || hw === 'tertiary_link') return 2.0;
    if (hw === 'residential' || hw === 'unclassified' || hw === 'living_street' || hw === 'road') return 2.0;
    return 0;
  }

  function offsetPolyline(pts, off) {
    var out = [];
    for (var i = 0; i < pts.length; i++) {
      var dx = 0, dz = 0, p = pts[i];
      if (i > 0) { var q = pts[i - 1]; dx += p[0] - q[0]; dz += p[1] - q[1]; }
      if (i < pts.length - 1) { var q2 = pts[i + 1]; dx += q2[0] - p[0]; dz += q2[1] - p[1]; }
      var l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      out.push([p[0] + dz * off, p[1] - dx * off]);
    }
    return out;
  }

  function build(world, DATA, opts) {
    opts = opts || {};
    var center = opts.center || (DATA.school && DATA.school.gate) || [42.3, 51.3];
    var radius = opts.radius || 300;
    var step = opts.step || 9.0;
    var nodes = [];     // {id, x, z, zone, roadId}
    var edges = [];     // {a, b, type, isCrosswalk}
    var edgeKeys = {};
    var wpId = 0;

    function inCut(x, z) {
      try {
        if (root.V7Corridor && root.V7Corridor.hit) return !!root.V7Corridor.hit(x, z, 0.5);
        var U = root.V7Underpass;
        if (!U || !U.getInfo || !U.isInCorridor) return false;
        var info = U.getInfo();
        return !!(info && info.built && U.isInCorridor(x, z, 0.5));
      } catch (e) { return false; }
    }
    function blocked(x, z, roadId) {
      if (inCut(x, z)) return true;
      if (world.inBuilding && world.inBuilding(x, z, 0.25)) return true;
      if (world.roadGapAt && world.roadGapAt(x, z, roadId, 1).gap < 0.45) return true;
      return false;
    }
    function nearestNode(x, z, maxD) {
      var best = null, bd = maxD * maxD;
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i]; var d = (n.x - x) * (n.x - x) + (n.z - z) * (n.z - z);
        if (d < bd) { bd = d; best = n; }
      }
      return best;
    }
    function addNode(x, z, zone, roadId, dedupe) {
      if (dedupe !== 0) {
        var ex = nearestNode(x, z, dedupe || 2.6);
        if (ex) { if (zone && ex.zone === 'sidewalk' && zone !== 'sidewalk') ex.zone = zone; return ex; }
      }
      var n = { id: 'wp_' + (wpId++), x: +x.toFixed(2), z: +z.toFixed(2), zone: zone || 'sidewalk', roadId: roadId || 0 };
      nodes.push(n);
      return n;
    }
    function addEdge(a, b, type, isCrosswalk) {
      if (!a || !b || a === b) return;
      var key = a.id < b.id ? (a.id + '|' + b.id) : (b.id + '|' + a.id);
      if (edgeKeys[key]) return;
      var d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d < 0.3 || d > 30) return;
      edgeKeys[key] = true;
      edges.push({ a: a.id, b: b.id, type: type || 'sidewalk', isCrosswalk: !!isCrosswalk });
    }
    function distToPoly(x, z, pts) {
      var best = 1e9;
      for (var i = 0; i < pts.length; i++) { var d = Math.hypot(pts[i][0] - x, pts[i][1] - z); if (d < best) best = d; }
      return best;
    }
    function zoneAt(x, z) {
      try {
        if (DATA.school && DATA.school.polygon && root.World && root.World.pointInPoly && root.World.pointInPoly(x, z, DATA.school.polygon)) return 'school';
        if (DATA.school && DATA.school.gate && Math.hypot(x - DATA.school.gate[0], z - DATA.school.gate[1]) < 26) return 'school';
        var areas = DATA.areas || [];
        for (var i = 0; i < areas.length; i++) {
          var a = areas[i];
          if (a.kind !== 'park' && a.kind !== 'grass' && a.kind !== 'wood') continue;
          if (root.World && root.World.pointInPoly && root.World.pointInPoly(x, z, a.pts)) return 'park';
        }
        var lms = DATA.landmarks || [];
        for (var k = 0; k < lms.length; k++) {
          var L = lms[k];
          if (Math.hypot(L.x - x, L.z - z) < Math.min(20, (L.r || 12))) {
            if (['convenience', 'cafe', 'restaurant', 'bakery', 'fast_food', 'commercial', 'pharmacy', 'books', 'bank'].indexOf(L.kind) >= 0) return 'shop';
          }
        }
      } catch (e) {}
      return 'sidewalk';
    }

    var roads = (DATA.roads || []).filter(function (r) {
      if (!r.drive || r.bridge) return false;
      if (sideWidthOf(r.hw) <= 0) return false;
      if (distToPoly(center[0], center[1], r.pts) > radius) return false;
      return true;
    });

    // 1) 인도 중심선 샘플링 → waypoint + sidewalk 엣지
    var nodeRoad = {};
    roads.forEach(function (r) {
      var swW = sideWidthOf(r.hw);
      var off = r.w / 2 + CURB_W + swW * 0.5;
      for (var sgn = 1; sgn >= -1; sgn -= 2) {
        var line = offsetPolyline(r.pts, sgn * off);
        // 누적 거리로 균등 재샘플
        var samples = [];
        var acc = 0, nextAt = 0;
        for (var i = 0; i < line.length - 1; i++) {
          var a = line[i], b = line[i + 1];
          var segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (segLen < 1e-3) continue;
          while (nextAt <= acc + segLen + 1e-6) {
            var t = clamp((nextAt - acc) / segLen, 0, 1);
            samples.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
            nextAt += step;
          }
          acc += segLen;
        }
        if (!samples.length) continue;
        var prev = null, prevOk = false;
        for (var k = 0; k < samples.length; k++) {
          var p = samples[k];
          var ok = !blocked(p[0], p[1], r.id);
          var nd = null;
          if (ok) {
            nd = addNode(p[0], p[1], zoneAt(p[0], p[1]), r.id, 2.4);
            nodeRoad[nd.id] = r.id;
            if (prevOk && prev && Math.hypot(prev.x - nd.x, prev.z - nd.z) <= step * 1.8) addEdge(prev, nd, 'sidewalk', false);
          }
          prev = nd; prevOk = ok && !!nd;
        }
      }
    });

    // 2) 횡단보도: OSM crossings → 도로 양옆 인도 노드 연결(isCrosswalk)
    var seenCw = [];
    (DATA.crossings || []).forEach(function (cr) {
      var cx = cr[0], cz = cr[1];
      if (Math.hypot(cx - center[0], cz - center[1]) > radius + 20) return;
      if (inCut(cx, cz)) return;
      var best = null;
      for (var ri = 0; ri < roads.length; ri++) {
        var r = roads[ri];
        if (r.w < 5) continue;
        for (var i = 0; i < r.pts.length - 1; i++) {
          var a = r.pts[i], b = r.pts[i + 1];
          var dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz; if (l2 < 1) continue;
          var t = clamp(((cx - a[0]) * dx + (cz - a[1]) * dz) / l2, 0, 1);
          var px = a[0] + dx * t, pz = a[1] + dz * t;
          var d = Math.hypot(cx - px, cz - pz);
          if (d < 8 && (!best || d < best.d)) best = { d: d, r: r, px: px, pz: pz, tx: dx / Math.sqrt(l2), tz: dz / Math.sqrt(l2) };
        }
      }
      if (!best) return;
      if (seenCw.some(function (s) { return Math.hypot(s[0] - best.px, s[1] - best.pz) < 6; })) return;
      seenCw.push([best.px, best.pz]);
      var r = best.r;
      var swW = sideWidthOf(r.hw);
      var off = r.w / 2 + CURB_W + swW * 0.5;
      var nx = best.tz, nz = -best.tx; // 도로 횡단 방향(법선)
      var ends = [];
      for (var sgn = -1; sgn <= 1; sgn += 2) {
        var ex = best.px + nx * sgn * off, ez = best.pz + nz * sgn * off;
        if (Math.hypot(ex - center[0], ez - center[1]) > radius + 30) { ends.push(null); continue; }
        var nd = nearestNode(ex, ez, 16);
        if (!nd) {
          if (!blocked(ex, ez, r.id)) {
            nd = addNode(ex, ez, 'crosswalk', r.id, 1.0);
            // 같은 쪽 인도 노드와 연결
            var nb = null, nbD = 26;
            for (var j = 0; j < nodes.length; j++) {
              var q = nodes[j]; if (q === nd) continue;
              var qd = Math.hypot(q.x - nd.x, q.z - nd.z);
              if (qd < nbD) { nbD = qd; nb = q; }
            }
            if (nb) addEdge(nb, nd, 'sidewalk', false);
          }
        }
        ends.push(nd || null);
      }
      if (ends[0] && ends[1] && ends[0] !== ends[1]) addEdge(ends[0], ends[1], 'crosswalk', true);
    });

    // 3) 가까운 인도 노드끼리 교차로 코너 연결(다른 도로 인도, 4.5m 이내 · 도로 횡단 아님)
    for (var i2 = 0; i2 < nodes.length; i2++) {
      var A = nodes[i2];
      for (var j2 = i2 + 1; j2 < nodes.length; j2++) {
        var B = nodes[j2];
        var dist = Math.hypot(A.x - B.x, A.z - B.z);
        if (dist > 6.0 || dist < 0.3) continue;
        if (A.roadId === B.roadId) continue;
        // 사이 중점이 차도 위면(도로 횡단) 연결하지 않음
        var mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
        var onRoad = false;
        try { onRoad = world.roadGapAt ? (world.roadGapAt(mx, mz, -2, 1).gap < 0.3) : false; } catch (e) { onRoad = false; }
        if (onRoad) continue;
        addEdge(A, B, 'sidewalk', false);
      }
    }

    // 4) 고립 노드 정리(엣지 없는 노드 제거)
    var deg = {};
    edges.forEach(function (e) { deg[e.a] = (deg[e.a] || 0) + 1; deg[e.b] = (deg[e.b] || 0) + 1; });
    var kept = nodes.filter(function (n) { return (deg[n.id] || 0) > 0; });
    var keptIds = {}; kept.forEach(function (n) { keptIds[n.id] = true; });
    var keptEdges = edges.filter(function (e) { return keptIds[e.a] && keptIds[e.b]; });

    var zones = { sidewalk: 0, school: 0, park: 0, shop: 0, crosswalk: 0 };
    kept.forEach(function (n) { zones[n.zone] = (zones[n.zone] || 0) + 1; });
    var cwCount = keptEdges.filter(function (e) { return e.isCrosswalk; }).length;

    return {
      version: VERSION,
      waypoints: kept,
      edges: keptEdges,
      meta: {
        source: 'OSM sidewalks + crossings (중산초 정문 반경 ' + radius + 'm)',
        nodes: kept.length, edges: keptEdges.length, crosswalkEdges: cwCount,
        roads: roads.length, zones: zones, center: center, radius: radius, step: step
      }
    };
  }

  root.V7NpcGraph = { VERSION: VERSION, build: build };
})(typeof window !== 'undefined' ? window : globalThis);
