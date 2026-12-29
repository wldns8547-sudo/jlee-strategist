/* ==========================================================================
 * 멍멍골목 v7.2 — v7_terrain.js
 *  · 고저차(고도) 보간 경량 모듈 (Three.js 비의존 · 순수 JS)
 *      - window.V7_DEM_DATA / window.__JUNGSAN_DEM__ (그리드형 고도) 를 유연한 스키마로 정규화\n *        · 확정본(jungsan_dem.json: meta.grid + rel_m/elev_m 81×81) 직접 지원 — rel_m 기본, elev_m 옵션\n *        · ix=0 서쪽(x0) / iz=0 북쪽(z0), node = (x0+ix*step, z0+iz*step), row-major
 *      - getHeight(x,z)  : 쌍선형(bilinear) 보간
 *      - getNormal(x,z)  : 중앙차분 법선 { x, y, z } (단위벡터)
 *      - getSlope(x,z)   : 경사비(무차원, m/m) · getSlopeDegrees/getSlopeInfo 별칭
 *      - applyRoadOffset(baseY, x, z, opts) : 도로/지형 높이 오프셋 헬퍼
 *      - samplePath(points, opts)           : 경로 샘플링(누적거리·경사)
 *      - setData(data) / getData() / isLoaded() / reset()
 *  · 데이터가 없거나 좌표가 NaN/Infinity 여도 절대 NaN/Infinity/예외 없이
 *    안전한 완만한 폴백(기본: ±0.35m 사인 요철, 경사 ≤ 약 1.4%)을 반환한다.
 *    V7Terrain.setFallback({ amp: 0 }) 로 완전 평탄(0) 폴백으로 바꿀 수 있다.
 *  · 지원 스키마(별칭 자동 정규화):
 *      { originX, originZ, cellSize, cols, rows, heights }            (기본)
 *      { origin:[x,z] | {x,z}, cell:[cx,cz] | cellSize, cols|nx, rows|nz, heights|data|values }
 *      { x0, z0, dx, dz, cols, rows, data } / { minX, minZ, cellSize, width, depth, heights }
 *      heights: 1D 배열(row-major: iz*cols+ix) 또는 2D 배열 [row][col], 항목 {h} 도 허용
 *      order: 'row'(기본) | 'column' (열 우선), baseY|base|offset: 상대고도 기준면(m)
 * ========================================================================== */
(function (root) {
  'use strict';

  var VERSION = '7.2.0';
  var DEFAULTS = {
    fallback: { mode: 'gentle', amp: 0.35, wavelength: 160, phase: 0 },
    outsideHeight: 0,
    edgeFade: 0,        // >0 이면 경계 밖에서 edgeFade(m) 동안 outsideHeight 로 부드럽게 페이드
    eps: 0              // 0 = 자동 (셀 크기 * 0.5, 최소 0.25m)
  };

  var S = {
    loaded: false,
    originX: 0, originZ: 0,
    cellX: 1, cellZ: 1,
    cols: 0, rows: 0,
    heights: null,          // Float64Array(cols*rows), row-major
    baseY: 0,
    min: 0, max: 0,
    source: null,
    sanitized: 0,
    elevMode: 'rel', originElevM: 0, demMeta: null, absolute: false,
    opts: { fallback: Object.assign({}, DEFAULTS.fallback), outsideHeight: DEFAULTS.outsideHeight, edgeFade: DEFAULTS.edgeFade, eps: DEFAULTS.eps }
  };

  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function num(v, d) { v = typeof v === 'string' ? parseFloat(v) : v; return isNum(v) ? v : d; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function firstDef() {
    for (var i = 0; i < arguments.length; i++) if (arguments[i] !== undefined && arguments[i] !== null) return arguments[i];
    return undefined;
  }

  function pickOrigin(data) {
    var ox = firstDef(data.originX, data.x0, data.minX, data.xMin, data.startX);
    var oz = firstDef(data.originZ, data.z0, data.minZ, data.zMin, data.startZ);
    var o = data.origin;
    if (Array.isArray(o)) { if (ox === undefined) ox = o[0]; if (oz === undefined) oz = o[1]; }
    else if (o && typeof o === 'object') { if (ox === undefined) ox = o.x; if (oz === undefined) oz = o.z; }
    var b = data.bounds;
    if (b && typeof b === 'object') { if (ox === undefined) ox = firstDef(b.minX, b.x0, b.x); if (oz === undefined) oz = firstDef(b.minZ, b.z0, b.z); }
    return [num(ox, 0), num(oz, 0)];
  }
  function pickCell(data, cols, rows, wMeters, dMeters) {
    var c = firstDef(data.cellSize, data.cell, data.spacing, data.resolution);
    var cx, cz;
    if (Array.isArray(c)) { cx = c[0]; cz = c.length > 1 ? c[1] : c[0]; }
    else if (c && typeof c === 'object') { cx = firstDef(c.x, c.dx, c.w); cz = firstDef(c.z, c.dz, c.h); }
    else if (c !== undefined) { cx = c; cz = c; }
    cx = firstDef(num(cx, NaN), num(data.cellX, NaN), num(data.dx, NaN));
    cz = firstDef(num(cz, NaN), num(data.cellZ, NaN), num(data.dz, NaN));
    if (!isNum(cx) || cx <= 0) cx = (wMeters > 0 && cols > 1) ? wMeters / (cols - 1) : 1;
    if (!isNum(cz) || cz <= 0) cz = (dMeters > 0 && rows > 1) ? dMeters / (rows - 1) : (isNum(cx) && cx > 0 ? cx : 1);
    if (!(cx > 0)) cx = 1;
    if (!(cz > 0)) cz = 1;
    return [cx, cz];
  }

  /* 확정본 jungsan_dem.json { meta, elev_m[iz][ix], rel_m[iz][ix] } → 표준 그리드 스키마로 변환 */
  function adaptDemJson(data, opts) {
    opts = opts || {};
    var meta = data.meta || {};
    var grid = meta.grid || {};
    var wantElev = opts.field === 'elev' || opts.field === 'elev_m' || opts.use === 'elev' || opts.use === 'elev_m';
    var arr = wantElev ? (data.elev_m || data.rel_m) : (data.rel_m || data.elev_m);
    if (!Array.isArray(arr) || !arr.length) return null;
    var usedElev = wantElev && Array.isArray(data.elev_m);
    if (!Array.isArray(arr[0])) return null;
    var rows = arr.length, cols = Array.isArray(arr[0]) ? arr[0].length : 0;
    var originElev = (meta.elevation && isNum(meta.elevation.origin_elev_m)) ? meta.elevation.origin_elev_m : 0;
    var heights = arr;
    var absolute = !!opts.absolute && usedElev;
    if (usedElev && !absolute && originElev) {
      heights = arr.map(function (row) { return (Array.isArray(row) ? row : []).map(function (v) { var n = typeof v === 'number' ? v : parseFloat(v); return isFinite(n) ? n - originElev : 0; }); });
    }
    return {
      originX: num(grid.x0, num(grid.minX, -900)), originZ: num(grid.z0, num(grid.minZ, -900)),
      cellSize: num(grid.step_m, num(grid.step, 22.5)),
      cols: Math.round(num(grid.nx, num(grid.n, cols))), rows: Math.round(num(grid.nz, num(grid.n, rows))),
      heights: heights, baseY: 0,
      source: 'jungsan_dem.' + (usedElev ? 'elev_m' : 'rel_m') + (usedElev && !absolute ? '(rel 보정)' : ''),
      order: 'row',
      _dem: { elevMode: usedElev ? 'elev' : 'rel', absolute: absolute, originElevM: originElev, version: meta.version || '', title: meta.title || '', min_m: meta.elevation && meta.elevation.min_m, max_m: meta.elevation && meta.elevation.max_m }
    };
  }

  function normalize(data, opts) {
    if (!data) return null;
    if (!Array.isArray(data) && typeof data === 'object' && data.heights === undefined && data.data === undefined && data.values === undefined && data.elevation === undefined && data.elevations === undefined && data.dem === undefined && data.h === undefined && (data.rel_m !== undefined || data.elev_m !== undefined)) {
      var adapted = adaptDemJson(data, opts);
      if (!adapted) return null;
      data = adapted;
    }
    var warnings = [];
    var raw = null, rows2d = null;
    if (Array.isArray(data)) {
      if (data.length && Array.isArray(data[0])) rows2d = data;
      else if (data.length && typeof data[0] === 'number') raw = data;
      else return null;
      if (!rows2d && !raw) return null;
      data = rows2d ? { heights: rows2d } : { heights: raw, cols: 0, rows: 1 };
    }
    if (typeof data !== 'object') return null;

    var hSrc = firstDef(data.heights, data.data, data.values, data.value, data.elevation, data.elevations, data.dem, data.h);
    if (hSrc && !Array.isArray(hSrc) && typeof hSrc === 'object' && Array.isArray(hSrc.values)) hSrc = hSrc.values;
    if (Array.isArray(hSrc) && hSrc.length && Array.isArray(hSrc[0])) rows2d = hSrc;
    else if (Array.isArray(hSrc) && hSrc.some(function (v) { return v && typeof v === 'object'; })) {
      // [{h}] / [{height}] 형태
      hSrc = hSrc.map(function (v) { return v && typeof v === 'object' ? firstDef(v.h, v.height, v.y, v.value) : v; });
    }
    if (rows2d) {
      var rr = rows2d.length, cc = 0;
      for (var i = 0; i < rr; i++) if (Array.isArray(rows2d[i]) && rows2d[i].length > cc) cc = rows2d[i].length;
      if (rr < 1 || cc < 1) return null;
      var flat = new Array(rr * cc);
      for (var r = 0; r < rr; r++) for (var c = 0; c < cc; c++) flat[r * cc + c] = rows2d[r] && rows2d[r][c] !== undefined ? rows2d[r][c] : 0;
      hSrc = flat;
      if (data.cols === undefined && data.columns === undefined && data.nx === undefined && data.width === undefined) data = Object.assign({}, data, { cols: cc });
      if (data.rows === undefined && data.nz === undefined && data.depth === undefined && data.height === undefined) data = Object.assign({}, data, { rows: rr });
    }
    if (!Array.isArray(hSrc)) {
      // { cols, rows, cellSize } 만 있고 높이가 없으면 평탄(0) 그리드로 간주하지 않고 무효 처리
      return null;
    }

    var wMeters = num(firstDef(data.width, data.sizeX, data.spanX), NaN);
    var dMeters = num(firstDef(data.depth, data.sizeZ, data.spanZ), NaN);
    var cols = Math.round(num(firstDef(data.cols, data.columns, data.nx, data.colCount, data.width && data.cellSize ? Math.round(wMeters / (Array.isArray(data.cellSize) ? data.cellSize[0] : data.cellSize)) + 1 : undefined), 0));
    var rows = Math.round(num(firstDef(data.rows, data.nz, data.rowCount, data.depth && data.cellSize ? Math.round(dMeters / (Array.isArray(data.cellSize) ? (data.cellSize[1] || data.cellSize[0]) : data.cellSize)) + 1 : undefined), 0));
    if (cols <= 0 && rows <= 0) { cols = hSrc.length; rows = 1; }
    else if (rows <= 0) rows = Math.round(hSrc.length / cols);
    else if (cols <= 0) cols = Math.round(hSrc.length / rows);
    if (!(cols >= 1) || !(rows >= 1)) return null;
    var need = cols * rows;
    if (hSrc.length < need) {
      warnings.push('heights length ' + hSrc.length + ' < cols*rows ' + need + ' — 부족분 0으로 채움');
      hSrc = hSrc.slice();
      while (hSrc.length < need) hSrc.push(0);
    } else if (hSrc.length > need) {
      warnings.push('heights length ' + hSrc.length + ' > cols*rows ' + need + ' — 초과분 무시');
    }
    var order = String(firstDef(data.order, data.major, 'row')).toLowerCase();
    var heights = new Float64Array(need);
    var sanitized = 0, mn = Infinity, mx = -Infinity;
    for (var k = 0; k < need; k++) {
      var ix, iz;
      if (order === 'column' || order === 'col' || order === 'column-major') { ix = Math.floor(k / rows); iz = k % rows; }
      else { iz = Math.floor(k / cols); ix = k % cols; }
      var v = hSrc[k];
      if (typeof v === 'string') v = parseFloat(v);
      if (!isNum(v)) { v = 0; sanitized++; }
      heights[iz * cols + ix] = v;
      if (v < mn) mn = v; if (v > mx) mx = v;
    }
    var org = pickOrigin(data);
    var cell = pickCell(data, cols, rows, isNum(wMeters) ? wMeters : NaN, isNum(dMeters) ? dMeters : NaN);
    var baseY = num(firstDef(data.baseY, data.base, data.offset, data.baseHeight, data.referenceY), 0);
    return {
      originX: num(org[0], 0), originZ: num(org[1], 0), cellX: cell[0], cellZ: cell[1],
      cols: cols, rows: rows, heights: heights, baseY: baseY, min: mn, max: mx,
      sanitized: sanitized, warnings: warnings, source: data.source || data.name || 'V7_DEM_DATA',
      _dem: data._dem || null
    };
  }

  function fallbackHeight(x, z) {
    var f = S.opts.fallback || DEFAULTS.fallback;
    var mode = f.mode || 'gentle';
    if (mode === 'zero' || !(f.amp > 0)) return 0;
    if (!isNum(x)) x = 0; if (!isNum(z)) z = 0;
    var wl = f.wavelength > 0 ? f.wavelength : 160;
    var amp = clamp(num(f.amp, 0), 0, 50);
    var ph = num(f.phase, 0);
    var k = (Math.PI * 2) / wl;
    // 완만한 2D 사인 요철 — 최대 |y| = amp, 최대 경사 ≈ amp * k * sqrt(2)
    var y = amp * Math.sin(x * k + ph) * Math.cos(z * k * 1.17 + ph * 0.5);
    return isNum(y) ? y : 0;
  }

  function bilinearAt(gx, gz) {
    var cols = S.cols, rows = S.rows, H = S.heights;
    if (cols === 1 && rows === 1) return H[0];
    var cx = clamp(gx, 0, cols - 1), cz = clamp(gz, 0, rows - 1);
    var x0 = Math.floor(cx), z0 = Math.floor(cz);
    var x1 = x0 < cols - 1 ? x0 + 1 : x0, z1 = z0 < rows - 1 ? z0 + 1 : z0;
    var fx = cx - x0, fz = cz - z0;
    if (x0 === x1) fx = 0;
    if (z0 === z1) fz = 0;
    var h00 = H[z0 * cols + x0], h10 = H[z0 * cols + x1], h01 = H[z1 * cols + x0], h11 = H[z1 * cols + x1];
    var a = h00 + (h10 - h00) * fx;
    var b = h01 + (h11 - h01) * fx;
    return a + (b - a) * fz;
  }

  /* 내부용: 항상 유한한 숫자를 반환 */
  function heightRaw(x, z) {
    if (!isNum(x) || !isNum(z)) return S.loaded ? bilinearAt(0, 0) + S.baseY : fallbackHeight(0, 0);
    if (!S.loaded || !S.heights) return fallbackHeight(x, z);
    try {
      var gx = (x - S.originX) / S.cellX;
      var gz = (z - S.originZ) / S.cellZ;
      var outX = gx < 0 ? -gx : (gx > S.cols - 1 ? gx - (S.cols - 1) : 0);
      var outZ = gz < 0 ? -gz : (gz > S.rows - 1 ? gz - (S.rows - 1) : 0);
      var h = bilinearAt(gx, gz) + S.baseY;
      if (!isNum(h)) h = fallbackHeight(x, z);
      if (outX > 0 || outZ > 0) {
        // 경계 밖: 기본은 경계 클램프 값. edgeFade>0 이면 경계값→outsideHeight 로 부드럽게 페이드.
        var fade = S.opts.edgeFade;
        if (fade > 0) {
          var dist = Math.hypot(outX * S.cellX, outZ * S.cellZ);
          var w = clamp(1 - dist / fade, 0, 1);
          var w2 = w * w * (3 - 2 * w);
          var oh = num(S.opts.outsideHeight, 0);
          h = oh + (h - oh) * w2;
        }
      }
      return isNum(h) ? h : 0;
    } catch (e) {
      return fallbackHeight(isNum(x) ? x : 0, isNum(z) ? z : 0);
    }
  }

  function epsFor() {
    if (S.opts.eps > 0) return S.opts.eps;
    if (S.loaded) return Math.max(0.25, Math.min(S.cellX, S.cellZ) * 0.5);
    return 1.0;
  }
  function gradient(x, z, eps) {
    if (!isNum(x)) x = 0; if (!isNum(z)) z = 0;
    var e = isNum(eps) && eps > 0 ? eps : epsFor();
    var gx = (heightRaw(x + e, z) - heightRaw(x - e, z)) / (2 * e);
    var gz = (heightRaw(x, z + e) - heightRaw(x, z - e)) / (2 * e);
    if (!isNum(gx)) gx = 0; if (!isNum(gz)) gz = 0;
    return [gx, gz];
  }

  /* ------------------------------------------------------------------ 공개 API */
  function getHeight(x, z) {
    var y = heightRaw(x, z);
    return isNum(y) ? y : 0;
  }

  function getNormal(x, z, eps) {
    var g = gradient(x, z, eps);
    var nx = -g[0], ny = 1, nz = -g[1];
    var len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (!(len > 0) || !isNum(len)) return { x: 0, y: 1, z: 0 };
    return { x: nx / len, y: ny / len, z: nz / len };
  }

  /* 경사비(무차원, m/m): 0 = 평탄, 0.07 = 7% 경사 */
  function getSlope(x, z, eps) {
    var g = gradient(x, z, eps);
    var s = Math.sqrt(g[0] * g[0] + g[1] * g[1]);
    return isNum(s) ? s : 0;
  }
  function getSlopeDegrees(x, z, eps) { return Math.atan(getSlope(x, z, eps)) * 180 / Math.PI; }
  function getSlopeInfo(x, z, eps) {
    var g = gradient(x, z, eps);
    var ratio = Math.sqrt(g[0] * g[0] + g[1] * g[1]);
    if (!isNum(ratio)) ratio = 0;
    return {
      ratio: ratio, percent: ratio * 100, degrees: Math.atan(ratio) * 180 / Math.PI,
      gradientX: g[0], gradientZ: g[1],
      uphillX: ratio > 1e-9 ? g[0] / ratio : 0, uphillZ: ratio > 1e-9 ? g[1] / ratio : 0,
      slope: ratio
    };
  }

  /* 도로/지형 높이 오프셋 헬퍼.
   *  기본: baseY + getHeight(x,z) * scale * weight + lift
   *  opts.mode='absolute' : baseY 무시 → getHeight(x,z)*scale + lift
   *  opts.flatten = k (0~1) : 도로 평탄화 — 지형 오프셋을 k 비율만 반영
   *  opts.minY / maxY (또는 clampMin / clampMax) 로 결과 클램프 */
  function applyRoadOffset(baseY, x, z, opts) {
    opts = opts || {};
    var b = isNum(baseY) ? baseY : num(baseY, 0);
    var h = getHeight(x, z);
    var scale = isNum(opts.scale) ? opts.scale : 1;
    var lift = isNum(opts.lift) ? opts.lift : num(opts.offsetY, 0);
    var weight = isNum(opts.weight) ? clamp(opts.weight, 0, 1) : 1;
    var y;
    if (opts.mode === 'absolute') y = h * scale + lift;
    else if (opts.flatten !== undefined && opts.flatten !== null && opts.flatten !== false) {
      var k = opts.flatten === true ? 0.25 : clamp(num(opts.flatten, 0.25), 0, 1);
      y = b + h * scale * k + lift;
    } else y = b + h * scale * weight + lift;
    var lo = firstDef(opts.minY, opts.clampMin), hi = firstDef(opts.maxY, opts.clampMax);
    if (isNum(lo) && y < lo) y = lo;
    if (isNum(hi) && y > hi) y = hi;
    return isNum(y) ? y : b;
  }

  function samplePath(points, opts) {
    opts = opts || {};
    var src = [];
    if (Array.isArray(points)) {
      for (var i = 0; i < points.length; i++) {
        var p = points[i];
        if (Array.isArray(p)) { if (isNum(+p[0]) && isNum(+p[1])) src.push([+p[0], +p[1]]); }
        else if (p && typeof p === 'object' && isNum(+p.x) && isNum(+p.z)) src.push([+p.x, +p.z]);
      }
    }
    // 옵션 step(m) 로 폴리라인 등간격 재샘플
    if (opts.step > 0 && src.length >= 2) {
      var out = [src[0].slice()], step = +opts.step;
      for (var s = 0; s < src.length - 1; s++) {
        var a = src[s], b = src[s + 1];
        var segL = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (segL < 1e-6) continue;
        var n = Math.max(1, Math.ceil(segL / step));
        for (var k = 1; k <= n; k++) {
          var t = k / n;
          out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
      }
      src = out;
    }
    var samples = [], total = 0, minY = Infinity, maxY = -Infinity, maxSlope = 0, maxGrade = 0;
    var prev = null;
    for (var j = 0; j < src.length; j++) {
      var x = src[j][0], z = src[j][1];
      var y = getHeight(x, z);
      var g = gradient(x, z);
      var slope = Math.sqrt(g[0] * g[0] + g[1] * g[1]); if (!isNum(slope)) slope = 0;
      var nrm = getNormal(x, z);
      var seg = prev ? Math.hypot(x - prev.x, z - prev.z) : 0;
      total += seg;
      var grade = (prev && seg > 1e-6) ? ((y - prev.y) / seg) * 100 : 0;
      if (Math.abs(grade) > Math.abs(maxGrade)) maxGrade = grade;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (slope > maxSlope) maxSlope = slope;
      var smp = { index: j, x: x, z: z, y: y, nx: nrm.x, ny: nrm.y, nz: nrm.z, normal: nrm, slope: slope, slopeDeg: Math.atan(slope) * 180 / Math.PI, slopePct: slope * 100, gradePct: grade, segmentLength: seg, distance: total };
      samples.push(smp);
      prev = smp;
    }
    if (!samples.length) { minY = 0; maxY = 0; }
    return { samples: samples, count: samples.length, length: total, totalDistance: total, minY: minY || 0, maxY: maxY || 0, maxSlope: maxSlope, maxSlopeDeg: Math.atan(maxSlope) * 180 / Math.PI, maxGradePct: maxGrade };
  }

  var LAST_DATA = null;
  function pickGlobalDem() {
    if (root.V7_DEM_DATA !== undefined && root.V7_DEM_DATA !== null) return root.V7_DEM_DATA;
    if (root.__JUNGSAN_DEM__ !== undefined && root.__JUNGSAN_DEM__ !== null) return root.__JUNGSAN_DEM__;
    return null;
  }
  function setData(data, opts) {
    if (data === undefined || data === null) data = pickGlobalDem();
    if (data === undefined || data === null) { resetData(); return { ok: false, loaded: false, reason: 'no data' }; }
    var n = null;
    try { n = normalize(data, opts); } catch (e) { n = null; }
    if (!n) { resetData(); return { ok: false, loaded: false, reason: 'invalid schema' }; }
    S.loaded = true;
    S.originX = n.originX; S.originZ = n.originZ; S.cellX = n.cellX; S.cellZ = n.cellZ;
    S.cols = n.cols; S.rows = n.rows; S.heights = n.heights; S.baseY = n.baseY;
    S.min = n.min; S.max = n.max; S.source = n.source; S.sanitized = n.sanitized;
    LAST_DATA = data;
    S.elevMode = n._dem ? n._dem.elevMode : 'rel'; S.absolute = n._dem ? !!n._dem.absolute : false;
    S.originElevM = n._dem ? num(n._dem.originElevM, 0) : 0; S.demMeta = n._dem || null;
    return { ok: true, loaded: true, cols: n.cols, rows: n.rows, cellSize: [n.cellX, n.cellZ], origin: [n.originX, n.originZ], baseY: n.baseY, min: n.min, max: n.max, sanitized: n.sanitized, warnings: n.warnings, elevMode: S.elevMode, absolute: S.absolute, originElevM: S.originElevM, source: n.source };
  }

  function resetData() {
    S.loaded = false; S.heights = null; S.cols = 0; S.rows = 0;
    S.min = 0; S.max = 0; S.baseY = 0; S.source = null; S.sanitized = 0;
    S.elevMode = 'rel'; S.absolute = false; S.originElevM = 0; S.demMeta = null;
  }

  function reset() { resetData(); return true; }

  function getData() {
    if (!S.loaded || !S.heights) return null;
    var arr = new Array(S.heights.length);
    for (var i = 0; i < S.heights.length; i++) arr[i] = S.heights[i];
    return {
      loaded: true, originX: S.originX, originZ: S.originZ, cellX: S.cellX, cellZ: S.cellZ,
      cellSize: S.cellX === S.cellZ ? S.cellX : [S.cellX, S.cellZ],
      cols: S.cols, rows: S.rows, baseY: S.baseY, min: S.min, max: S.max,
      source: S.source, heights: arr,
      elevMode: S.elevMode, absolute: S.absolute, originElevM: S.originElevM, demMeta: S.demMeta ? Object.assign({}, S.demMeta) : null
    };
  }

  function isLoaded() { return !!(S.loaded && S.heights); }

  function getBounds() {
    if (!isLoaded()) return null;
    return { minX: S.originX, minZ: S.originZ, maxX: S.originX + (S.cols - 1) * S.cellX, maxZ: S.originZ + (S.rows - 1) * S.cellZ, width: (S.cols - 1) * S.cellX, depth: (S.rows - 1) * S.cellZ };
  }
  function heightRange() { return isLoaded() ? { min: S.min + S.baseY, max: S.max + S.baseY, baseY: S.baseY, minRelative: S.min, maxRelative: S.max } : null; }

  function setFallback(opts) {
    if (!opts || typeof opts !== 'object') return Object.assign({}, S.opts.fallback);
    if (typeof opts === 'number') opts = { amp: opts };
    if (opts.mode === 'zero' || opts.amp === 0) { S.opts.fallback = { mode: 'zero', amp: 0, wavelength: 160, phase: 0 }; return Object.assign({}, S.opts.fallback); }
    var f = Object.assign({}, S.opts.fallback, opts);
    f.mode = f.mode || 'gentle';
    if (!(f.wavelength > 0)) f.wavelength = 160;
    f.amp = clamp(num(f.amp, 0.35), 0, 50);
    f.phase = num(f.phase, 0);
    S.opts.fallback = f;
    return Object.assign({}, f);
  }
  function configure(opts) {
    opts = opts || {};
    if (opts.fallback !== undefined) setFallback(opts.fallback);
    if (opts.outsideHeight !== undefined) S.opts.outsideHeight = num(opts.outsideHeight, 0);
    if (opts.edgeFade !== undefined) S.opts.edgeFade = Math.max(0, num(opts.edgeFade, 0));
    if (opts.eps !== undefined) S.opts.eps = Math.max(0, num(opts.eps, 0));
    return { fallback: Object.assign({}, S.opts.fallback), outsideHeight: S.opts.outsideHeight, edgeFade: S.opts.edgeFade, eps: S.opts.eps };
  }
  function getState() {
    return {
      loaded: isLoaded(), cols: S.cols, rows: S.rows, originX: S.originX, originZ: S.originZ, cellX: S.cellX, cellZ: S.cellZ,
      baseY: S.baseY, min: S.min, max: S.max, source: S.source, sanitized: S.sanitized, bounds: getBounds(),
      elevMode: S.elevMode, absolute: S.absolute, originElevM: S.originElevM, demMeta: S.demMeta ? Object.assign({}, S.demMeta) : null,
      fallback: Object.assign({}, S.opts.fallback), edgeFade: S.opts.edgeFade, outsideHeight: S.opts.outsideHeight
    };
  }

  // 로드 시 window.V7_DEM_DATA / window.__JUNGSAN_DEM__ 가 이미 있으면 자동 반영
  try { var g0 = pickGlobalDem(); if (g0) setData(g0); } catch (e) {}
  function setElevationMode(mode, opts) {
    // 'rel'(기본, rel_m) | 'elev'(elev_m — 기본은 origin_elev 기준 상대화, opts.absolute=true 면 절대 해발)
    var data = LAST_DATA || pickGlobalDem();
    if (!data) return { ok: false, loaded: false, reason: 'no data' };
    var o = Object.assign({}, opts || {});
    if (mode === 'elev' || mode === 'elev_m' || mode === 'absolute') { o.field = 'elev'; if (mode === 'absolute') o.absolute = true; }
    else o.field = 'rel';
    return setData(data, o);
  }

  root.V7Terrain = {
    VERSION: VERSION,
    setData: setData, getData: getData, getHeight: getHeight, getNormal: getNormal, getSlope: getSlope,
    getSlopeDegrees: getSlopeDegrees, getSlopeInfo: getSlopeInfo, getGradient: gradient,
    applyRoadOffset: applyRoadOffset, samplePath: samplePath,
    isLoaded: isLoaded, reset: reset, resetData: resetData,
    setFallback: setFallback, configure: configure, getState: getState, getBounds: getBounds, heightRange: heightRange,
    reloadFromGlobal: function (opts) { return setData(pickGlobalDem(), opts); },
    setElevationMode: setElevationMode,
    normalize: normalize, adaptDemJson: adaptDemJson
  };
})(typeof window !== 'undefined' ? window : globalThis);
