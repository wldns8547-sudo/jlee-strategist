/* ==========================================================================
 * 멍멍골목 v7.2 — js/v7_corridor.js
 *  · V7Underpass.getCorridors() 샘플(실제 램프 곡선·터널 축)을 그대로 따라가
 *    "절개장 + 여유(margin) 안쪽"인지 정확히 판정하는 보조 모듈.
 *  · 왜 따로 두나: 모듈의 isInCorridor()/getSurfaceInfo() 는 투영 s 를 램프 끝에서 clamp 해서
 *    램프 종점 너머(도심 방향)로 10.25m 폭 띠가 무한히 이어지는 것처럼 true 를 돌려준다.
 *    (예: 중산초 정문 (42.3, 51.3) 이 isInCorridor=true 로 나와 도로 리본·차량 높이가 오염됨)
 *    → 여기서는 실제 중심선 폴리라인까지의 유클리드 거리 d ≤ outerHalf+margin + s 범위 로 판정한다.
 *  · 노출: window.V7Corridor = { VERSION, hit(x,z,margin), nearest(x,z) }
 * ========================================================================== */
(function (root) {
  'use strict';
  var VERSION = '7.2.0';

  function nearest(x, z) {
    var U = root.V7Underpass;
    if (!U || !U.getInfo || !U.getCorridors) return null;
    try {
      var info = U.getInfo();
      if (!info || !info.built) return null;
      var cors = U.getCorridors();
      var best = null;
      for (var c = 0; c < cors.length; c++) {
        var C = cors[c], sm = C.samples;
        if (!sm || sm.length < 2) continue;
        for (var i = 0; i < sm.length - 1; i++) {
          var a = sm[i], b = sm[i + 1];
          var dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
          if (l2 < 1e-9) continue;
          var tt = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
          var px = a.x + dx * tt, pz = a.z + dz * tt;
          var d = Math.sqrt((x - px) * (x - px) + (z - pz) * (z - pz));
          if (!best || d < best.d) {
            var l = Math.sqrt(l2);
            best = { d: d, s: a.s + (b.s - a.s) * tt, corridor: C, ux: dx / l, uz: dz / l };
          }
        }
      }
      return best;
    } catch (e) { return null; }
  }

  function hit(x, z, margin) {
    var mg = (typeof margin === 'number' && isFinite(margin)) ? margin : 0;
    var b = nearest(x, z);
    if (!b) return false;
    var C = b.corridor;
    if (b.d > C.outerHalf + mg) return false;
    if (b.s < -C.rampRun - mg || b.s > C.length + C.rampRun + mg) return false;
    return true;
  }

  root.V7Corridor = { VERSION: VERSION, hit: hit, nearest: nearest };
})(typeof window !== 'undefined' ? window : globalThis);
