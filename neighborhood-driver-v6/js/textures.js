/* ==========================================================================
 * 우리동네 드라이버 v3 — textures.js
 * 절차적 텍스처 베이크(오프스크린 캔버스) — 외부 이미지 0장.
 *   1) 아스팔트 도로(차로 폭 방향 512 × 진행 1024): 노이즈·골재 스페클·타이어 자국·러프니스 변주·노멀맵
 *   2) 보도블록 인도(512): 블록 격자 + 블록별 색 변주 + 줄눈 노멀
 *   3) 외벽 플라스터(256) / 벽돌(256) — 건물 정점 색과 곱해지는 무채색 질감
 *   4) 잔디·모래·지붕·물 — 기존 PBR 세트 유지
 *   5) 한국형 LED 간판 아틀라스(가로: 384×96 셀, 세로 돌출: 96×320 셀) + 현판/동번호 라벨
 *   6) 어린이보호구역 노면 표시 데칼("30" 원형, "어린이보호구역" 문구)
 * ========================================================================== */
(function (global) {
  'use strict';

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h || w;
    return c;
  }

  // ---- 결정적 해시 & 타일형 value noise ----
  function hash2(ix, iy, seed) {
    let h = (ix * 374761393 + iy * 668265263 + seed * 144665) | 0;
    h = (h ^ (h >>> 13)) | 0;
    h = Math.imul(h, 1274126177) | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  function smooth(t) { return t * t * (3 - 2 * t); }

  function fbmTile(size, baseCells, octaves, persistence, seed) {
    const out = new Float32Array(size * size);
    let amp = 1, norm = 0;
    for (let o = 0; o < octaves; o++) {
      const cells = baseCells * Math.pow(2, o);
      const step = cells / size;
      for (let y = 0; y < size; y++) {
        const fy = y * step, y0 = Math.floor(fy), ty = smooth(fy - y0);
        const ya = ((y0 % cells) + cells) % cells, yb = (ya + 1) % cells;
        for (let x = 0; x < size; x++) {
          const fx = x * step, x0 = Math.floor(fx), tx = smooth(fx - x0);
          const xa = ((x0 % cells) + cells) % cells, xb = (xa + 1) % cells;
          const v00 = hash2(xa, ya, seed + o * 17), v10 = hash2(xb, ya, seed + o * 17);
          const v01 = hash2(xa, yb, seed + o * 17), v11 = hash2(xb, yb, seed + o * 17);
          const v = (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
          out[y * size + x] += v * amp;
        }
      }
      norm += amp; amp *= persistence;
    }
    for (let i = 0; i < out.length; i++) out[i] /= norm;
    return out;
  }

  function toCanvas(w, h, fn) {
    if (h === undefined || typeof h === 'function') { fn = h; h = w; }
    const c = makeCanvas(w, h), ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h), d = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const col = fn(x, y, y * w + x);
      const i = (y * w + x) * 4;
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  // 높이(0..1 Float32Array, w×h) → Sobel 노멀맵 (타일 랩)
  function heightToNormal(w, h, height, strength) {
    if (height === undefined) { height = h; h = w; }
    return toCanvas(w, h, (x, y) => {
      const xm = (x - 1 + w) % w, xp = (x + 1) % w;
      const ym = (y - 1 + h) % h, yp = (y + 1) % h;
      const hL = height[y * w + xm], hR = height[y * w + xp];
      const hU = height[ym * w + x], hD = height[yp * w + x];
      let nx = (hL - hR) * strength, ny = (hD - hU) * strength, nz = 1.0;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      return [Math.round((nx * 0.5 + 0.5) * 255), Math.round((ny * 0.5 + 0.5) * 255), Math.round((nz * 0.5 + 0.5) * 255)];
    });
  }

  function toGray(w, h, fn) {
    if (typeof h === 'function') { fn = h; h = w; }
    return toCanvas(w, h, (x, y, i) => { const v = Math.max(0, Math.min(255, Math.round(fn(x, y, i)))); return [v, v, v]; });
  }

  function tex(canvas, opts) {
    opts = opts || {};
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = opts.wrapS || THREE.RepeatWrapping;
    t.wrapT = opts.wrapT || THREE.RepeatWrapping;
    if (opts.repeat) t.repeat.set(opts.repeat[0], opts.repeat[1]);
    t.colorSpace = opts.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = opts.aniso || 4;
    t.needsUpdate = true;
    return t;
  }

  // ============ 1. 기존 표면 세트(잔디 / 모래 / 지붕 / 물) ============
  function bakeSurfaceSet(size, spec) {
    const n1 = fbmTile(size, spec.cells, 4, 0.55, spec.seed);
    const n2 = fbmTile(size, spec.cells * 8, 2, 0.5, spec.seed + 91);
    const n3 = fbmTile(size, spec.cells * 2, 3, 0.6, spec.seed + 173);
    const height = new Float32Array(size * size);
    const mapC = toCanvas(size, size, (x, y, i) => {
      const a = n1[i], b = n2[i], c = n3[i];
      height[i] = spec.height(a, b, c);
      return spec.color(a, b, c, x, y);
    });
    const normalC = heightToNormal(size, size, height, spec.normalStrength || 2.2);
    const roughC = toGray(size, size, (x, y, i) => spec.roughness(n1[i], n2[i], n3[i]) * 255);
    return {
      map: tex(mapC, { srgb: true, aniso: 8 }),
      normalMap: tex(normalC, { aniso: 8 }),
      roughnessMap: tex(roughC, { aniso: 4 }),
      size: size,
    };
  }

  const SURFACES = {
    grass: () => bakeSurfaceSet(512, {
      seed: 23, cells: 8, normalStrength: 2.2,
      height: (a, b, c) => 0.3 + a * 0.3 + b * 0.45,
      color: (a, b, c) => {
        const g = 104 + a * 26 + (c - 0.5) * 20;
        const r = 78 + a * 18 + (c - 0.5) * 10;
        return [r, g + 6, 62 + a * 14 + (c - 0.5) * 8];
      },
      roughness: (a, b, c) => 0.93 + (b - 0.5) * 0.08,
    }),
    sand: () => bakeSurfaceSet(512, {
      seed: 37, cells: 10, normalStrength: 1.9,
      height: (a, b, c) => 0.4 + b * 0.4 + (a - 0.5) * 0.3,
      color: (a, b, c) => {
        const r = 208 + (a - 0.5) * 26 + (b - 0.5) * 28;
        return [r + 6, r - 34 + (c - 0.5) * 12, r - 92];
      },
      roughness: (a, b, c) => 0.9 + (b - 0.5) * 0.1,
    }),
    roof: () => bakeSurfaceSet(256, {
      seed: 71, cells: 8, normalStrength: 2.2,
      height: (a, b, c) => 0.35 + b * 0.5 + (a - 0.5) * 0.25,
      color: (a, b, c) => {
        const g = 150 + (a - 0.5) * 30 + (b - 0.5) * 46;
        return [g + 4, g + 2, g - 4];
      },
      roughness: (a, b, c) => 0.9 + (b - 0.5) * 0.1,
    }),
    water: () => bakeSurfaceSet(256, {
      seed: 97, cells: 6, normalStrength: 2.8,
      height: (a, b, c) => 0.5 + Math.sin(a * 6.28 * 2) * 0.18 + (c - 0.5) * 0.4,
      color: (a, b, c) => [40 + a * 20, 95 + a * 30, 140 + b * 40],
      roughness: (a, b, c) => 0.08 + b * 0.06,
    }),
  };

  // ============ 2. 아스팔트 도로 v3 ============
  // 가로(U)=차로 폭 0..1 (Clamp), 세로(V)=진행 방향 반복(Repeat).
  // 2차로 기준 바퀴 자국 4줄(0.18·0.32·0.68·0.82)의 검은 윤활 자국과 차선 중앙 마모를 굽는다.
  const ROAD_W = 512, ROAD_H = 1024;
  let _asphaltCache = null;
  function asphaltRoad() {
    if (_asphaltCache) return _asphaltCache;
    const W = ROAD_W, H = ROAD_H;
    const fine = fbmTile(256, 56, 2, 0.5, 301);
    const med = fbmTile(256, 14, 3, 0.55, 302);
    const streak = fbmTile(256, 12, 2, 0.5, 303);
    const wheel = [0.18, 0.32, 0.68, 0.82];
    const height = new Float32Array(W * H);
    const trackAt = (u, st) => {
      let t = 0;
      for (let k = 0; k < 4; k++) { const d = (u - wheel[k]) / 0.04; t += Math.exp(-d * d); }
      return Math.min(1, t * (0.55 + 0.45 * st));
    };
    const colorC = toCanvas(W, H, (x, y) => {
      const u = x / (W - 1);
      const f = fine[(y & 255) * 256 + ((x * 2) & 255)];
      const m = med[((y >> 1) & 255) * 256 + ((x >> 1) & 255)];
      const st = streak[((y >> 2) & 255) * 256 + ((x >> 1) & 255)];
      const tr = trackAt(u, st);
      // 중앙 마모(차선 가운데가 살짝 밝음)
      const lc = Math.exp(-Math.pow((u - 0.25) / 0.09, 2)) + Math.exp(-Math.pow((u - 0.75) / 0.09, 2));
      // 가장자리 먼지
      const edge = u < 0.035 ? 1 - u / 0.035 : (u > 0.965 ? (u - 0.965) / 0.035 : 0);
      let g = 44 + (f - 0.5) * 26 + (m - 0.5) * 20 + lc * 7 - tr * 15 - edge * 12;
      // 골재 스페클
      const sp = hash2(x, y, 977);
      if (sp > 0.985) g += 34; else if (sp > 0.955) g += 14; else if (sp < 0.02) g -= 12;
      // 미세 균열(드문 가로줄)
      const crack = (hash2((x >> 4), (y >> 7), 51) > 0.93 && ((x + (y >> 3)) % 47 === 0)) ? -18 : 0;
      g += crack;
      height[y * W + x] = 0.5 + (f - 0.5) * 0.55 + (m - 0.5) * 0.22 - tr * 0.28;
      const rr = Math.round(g * 1.0), gg = Math.round(g * 1.03 + 1), bb = Math.round(g * 1.12 + 4 - edge * 6);
      return [rr, gg, bb];
    });
    const normalC = heightToNormal(W, H, height, 2.0);
    const roughC = toGray(W, H, (x, y) => {
      const u = x / (W - 1);
      const f = fine[(y & 255) * 256 + ((x * 2) & 255)];
      const st = streak[((y >> 2) & 255) * 256 + ((x >> 1) & 255)];
      const tr = trackAt(u, st);
      return (0.9 - tr * 0.34 + (f - 0.5) * 0.1) * 255;
    });
    _asphaltCache = {
      map: tex(colorC, { srgb: true, aniso: 16, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.RepeatWrapping }),
      normalMap: tex(normalC, { aniso: 8, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.RepeatWrapping }),
      roughnessMap: tex(roughC, { aniso: 8, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.RepeatWrapping }),
    };
    return _asphaltCache;
  }

  // ============ 3. 보도블록 인도 (2.4m = 8×8 블록) ============
  let _sidewalkCache = null;
  function sidewalk() {
    if (_sidewalkCache) return _sidewalkCache;
    const S = 512, CELLS = 8, cs = S / CELLS;
    const nz = fbmTile(S, 16, 3, 0.55, 411);
    const height = new Float32Array(S * S);
    const mapC = toCanvas(S, S, (x, y, i) => {
      const cx = Math.floor(x / cs), cy = Math.floor(y / cs);
      const lx = x % cs, ly = y % cs;
      const joint = (lx < 3 || ly < 3);
      const tone = 0.9 + (hash2(cx, cy, 77) - 0.5) * 0.14; // 블록별 밝기 변주
      const t = (hash2(cx, cy, 131) > 0.88) ? 0.93 : 1.0;   // 가끔 다른 색 블록
      let g = 186 * tone * t + (nz[i] - 0.5) * 18;
      if (joint) g -= 58;
      height[i] = joint ? 0.2 : 0.7 + (nz[i] - 0.5) * 0.15;
      // 살짝 따뜻한 회색 보도블록
      return [Math.round(g + 6), Math.round(g + 2), Math.round(g - 8)];
    });
    const normalC = heightToNormal(S, S, height, 3.2);
    const roughC = toGray(S, S, (x, y, i) => {
      const joint = ((x % cs) < 3 || (y % cs) < 3);
      return (0.86 + (nz[i] - 0.5) * 0.12 + (joint ? 0.08 : 0)) * 255;
    });
    _sidewalkCache = { map: tex(mapC, { srgb: true, aniso: 16 }), normalMap: tex(normalC, { aniso: 8 }), roughnessMap: tex(roughC, { aniso: 4 }) };
    return _sidewalkCache;
  }

  // ============ 4. 외벽 플라스터(무채색 질감 — 정점 색과 곱) ============
  let _wallCache = null;
  function wallPlaster() {
    if (_wallCache) return _wallCache;
    const S = 256;
    const a = fbmTile(S, 8, 3, 0.55, 501), b = fbmTile(S, 40, 2, 0.5, 502);
    const height = new Float32Array(S * S);
    const mapC = toCanvas(S, S, (x, y, i) => {
      // 3m 타일당 층간 미세 이음선 1줄
      const seam = (y % 128 === 0) ? -14 : 0;
      const v = 236 + (a[i] - 0.5) * 16 + (b[i] - 0.5) * 14 + seam;
      height[i] = 0.5 + (b[i] - 0.5) * 0.35 + (a[i] - 0.5) * 0.2 + (seam ? -0.2 : 0);
      return [v, v, v * 0.99];
    });
    const normalC = heightToNormal(S, S, height, 1.6);
    const roughC = toGray(S, S, (x, y, i) => (0.88 + (a[i] - 0.5) * 0.1) * 255);
    _wallCache = { map: tex(mapC, { srgb: true, aniso: 8 }), normalMap: tex(normalC, { aniso: 4 }), roughnessMap: tex(roughC, { aniso: 4 }) };
    return _wallCache;
  }

  // ============ 5. 벽돌 (무채색 패턴 — 정점 색으로 벽돌색 결정) ============
  let _brickCache = null;
  function brick() {
    if (_brickCache) return _brickCache;
    const S = 256, ROW = 16, BW = 42;
    const nz = fbmTile(S, 20, 2, 0.5, 601);
    const height = new Float32Array(S * S);
    const mapC = toCanvas(S, S, (x, y, i) => {
      const row = Math.floor(y / ROW);
      const off = (row % 2) * (BW / 2);
      const lx = (x + off) % BW, ly = y % ROW;
      const mortar = (ly < 2 || lx < 2);
      const bi = Math.floor((x + off) / BW);
      const tone = 0.86 + (hash2(bi, row, 613) - 0.5) * 0.22;
      let v = 232 * tone + (nz[i] - 0.5) * 14;
      if (mortar) v = 176 + (nz[i] - 0.5) * 8;
      height[i] = mortar ? 0.25 : 0.72 + (nz[i] - 0.5) * 0.2;
      return [v, v * 0.985, v * 0.97];
    });
    const normalC = heightToNormal(S, S, height, 3.0);
    const roughC = toGray(S, S, (x, y, i) => (0.9 + (nz[i] - 0.5) * 0.08) * 255);
    _brickCache = { map: tex(mapC, { srgb: true, aniso: 8 }), normalMap: tex(normalC, { aniso: 4 }), roughnessMap: tex(roughC, { aniso: 4 }) };
    return _brickCache;
  }

  // ============ 6. 한국형 간판 스타일 팔레트 ============
  // a/b: 배경 그라디언트, fg: 글자, accent: 포인트, sub: 보조문구, light: 밝은 바탕(의원·약국·학원)
  const SIGN_THEMES = {
    cafe:         { a: '#4a2d1a', b: '#24140b', fg: '#fff3dc', accent: '#e8b46a', sub: '#f3d9b0' },
    bakery:       { a: '#1f3560', b: '#12203c', fg: '#ffffff', accent: '#f2c66d', sub: '#cfe0ff' },
    restaurant:   { a: '#8f1f18', b: '#57100c', fg: '#fff6e6', accent: '#ffcf5a', sub: '#ffe0b0' },
    restaurant2:  { a: '#1f1d1c', b: '#0d0c0b', fg: '#fff4dd', accent: '#ff9d3c', sub: '#f1d6b5' },
    chicken:      { a: '#d7261e', b: '#9c0f0a', fg: '#ffe14d', accent: '#ffffff', sub: '#fff2c2' },
    fastfood:     { a: '#e85d04', b: '#b83c03', fg: '#ffffff', accent: '#ffe066', sub: '#fff0d0' },
    convenience:  { a: '#0c63a8', b: '#073f6d', fg: '#ffffff', accent: '#6fe3ff', sub: '#c9edff' },
    convenience2: { a: '#128a4a', b: '#0a5c31', fg: '#ffffff', accent: '#ffe066', sub: '#d8ffe6' },
    pharmacy:     { a: '#ffffff', b: '#e9f6ec', fg: '#0a7a3a', accent: '#0a9a4a', sub: '#0a7a3a', light: true },
    clinic:       { a: '#ffffff', b: '#e7f1fa', fg: '#0c3b6e', accent: '#1f7fd1', sub: '#2b6aa3', light: true },
    bank:         { a: '#0e315c', b: '#071d3a', fg: '#ffffff', accent: '#4fd1c5', sub: '#bfe9ff' },
    post:         { a: '#c8232c', b: '#8f1118', fg: '#ffffff', accent: '#ffe066', sub: '#ffe3c2' },
    books:        { a: '#155248', b: '#0a2f28', fg: '#fff4d6', accent: '#e8c26a', sub: '#cfe9df' },
    academy:      { a: '#ffd60a', b: '#f2b200', fg: '#141414', accent: '#d62828', sub: '#3d2c00', light: true },
    academy2:     { a: '#1d4ed8', b: '#1a3690', fg: '#ffffff', accent: '#fde047', sub: '#dbeafe' },
    academy3:     { a: '#b91c1c', b: '#761414', fg: '#ffffff', accent: '#fde047', sub: '#fee2e2' },
    realestate:   { a: '#0f6594', b: '#0a4263', fg: '#ffffff', accent: '#8be9fd', sub: '#d0f0ff' },
    hair:         { a: '#341f3a', b: '#170d1a', fg: '#ffe8f2', accent: '#ff7eb6', sub: '#ffc2dc' },
    mart:         { a: '#d6336c', b: '#941b47', fg: '#ffffff', accent: '#ffe066', sub: '#ffd6e2' },
    sauna:        { a: '#7d2222', b: '#461010', fg: '#fff3e0', accent: '#ffb703', sub: '#ffd9b3' },
    golf:         { a: '#14532d', b: '#0a3a1e', fg: '#ffffff', accent: '#bef264', sub: '#d9f99d' },
    general:      { a: '#30363f', b: '#181c22', fg: '#ffffff', accent: '#ffb347', sub: '#cbd5e1' },
    building:     { a: '#3f2c1f', b: '#24170f', fg: '#ffe9c4', accent: '#d4a373', sub: '#e9d3b1' },
    public:       { a: '#1d3557', b: '#12233c', fg: '#ffffff', accent: '#ffb347', sub: '#cfe0f5' },
    dong:         { a: '#22344c', b: '#162435', fg: '#ffffff', accent: '#c9d6e3', sub: '#c9d6e3' },
    plaque:       { a: '#3a2c1a', b: '#221810', fg: '#ffe6a8', accent: '#e0b25a', sub: '#e8d4a8' },
  };
  const FONT = "'Pretendard', 'Noto Sans CJK KR', 'Malgun Gothic', sans-serif";

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function fitFont(ctx, text, maxW, startPx, minPx) {
    let px = startPx;
    ctx.font = '700 ' + px + 'px ' + FONT;
    let w = ctx.measureText(text).width;
    if (w > maxW) {
      px = Math.max(minPx || 14, Math.floor(px * maxW / w));
      ctx.font = '700 ' + px + 'px ' + FONT;
    }
    return px;
  }

  // 가로형 간판 셀 그리기 (384×96)
  function drawSignCell(ctx, x, y, w, h, item) {
    const th = SIGN_THEMES[item.style] || SIGN_THEMES.general;
    const pad = 3, lx = x + pad, ly = y + pad, lw = w - pad * 2, lh = h - pad * 2;
    // 배경 그라디언트
    const g = ctx.createLinearGradient(0, ly, 0, ly + lh);
    g.addColorStop(0, th.a); g.addColorStop(1, th.b);
    ctx.fillStyle = g; roundRect(ctx, lx, ly, lw, lh, 7); ctx.fill();
    // LED 점 매트릭스(어두운 바탕만)
    if (!th.light) {
      ctx.fillStyle = 'rgba(255,255,255,0.035)';
      for (let yy = ly + 5; yy < ly + lh - 4; yy += 5) for (let xx = lx + 5; xx < lx + lw - 4; xx += 5) ctx.fillRect(xx, yy, 1.4, 1.4);
    }
    // 테두리
    ctx.lineWidth = th.light ? 3 : 2;
    ctx.strokeStyle = th.accent; ctx.globalAlpha = th.light ? 0.9 : 0.55;
    roundRect(ctx, lx + 1.5, ly + 1.5, lw - 3, lh - 3, 6); ctx.stroke();
    ctx.globalAlpha = 1;
    // 왼쪽 포인트 바
    ctx.fillStyle = th.accent; roundRect(ctx, lx + 6, ly + 12, 6, lh - 24, 3); ctx.fill();

    let textLeft = lx + 22;
    // 약국·의원: 십자 마크
    const isCross = (item.style === 'pharmacy' || item.style === 'clinic');
    if (isCross) {
      const cx = lx + 34, cy = ly + lh / 2, s = 9, t = 5;
      ctx.fillStyle = th.accent;
      ctx.fillRect(cx - t / 2, cy - s, t, s * 2);
      ctx.fillRect(cx - s, cy - t / 2, s * 2, t);
      textLeft = lx + 52;
    }
    // 보조 문구(오른쪽)
    let subW = 0;
    const hasSub = item.sub && lw > 250 && item.text.length <= 9;
    if (hasSub) {
      ctx.font = '600 17px ' + FONT;
      subW = ctx.measureText(item.sub).width + 18;
      ctx.fillStyle = th.sub; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.globalAlpha = 0.92;
      ctx.fillText(item.sub, lx + lw - 14, ly + lh / 2 + 2);
      ctx.globalAlpha = 1;
    }
    // 메인 텍스트
    const maxW = lw - (textLeft - lx) - 14 - subW;
    const startPx = Math.floor(lh * 0.62);
    const px = fitFont(ctx, item.text, maxW, startPx, 15);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const cx = textLeft + maxW / 2;
    ctx.shadowColor = th.light ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 4; ctx.shadowOffsetY = 2;
    ctx.fillStyle = th.fg;
    ctx.fillText(item.text, cx, ly + lh / 2 + 2);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    // 작은 장식 라인(하단)
    if (!th.light) { ctx.fillStyle = th.accent; ctx.globalAlpha = 0.5; ctx.fillRect(lx + 22, ly + lh - 9, lw - 36, 2); ctx.globalAlpha = 1; }
  }

  // 세로 돌출 간판 셀 (96×320) — 글자 세로 적층
  function drawVerticalCell(ctx, x, y, w, h, item) {
    const th = SIGN_THEMES[item.style] || SIGN_THEMES.general;
    const pad = 2, lx = x + pad, ly = y + pad, lw = w - pad * 2, lh = h - pad * 2;
    const g = ctx.createLinearGradient(0, ly, 0, ly + lh);
    g.addColorStop(0, th.a); g.addColorStop(1, th.b);
    ctx.fillStyle = g; roundRect(ctx, lx, ly, lw, lh, 6); ctx.fill();
    if (!th.light) {
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      for (let yy = ly + 5; yy < ly + lh - 4; yy += 5) for (let xx = lx + 5; xx < lx + lw - 4; xx += 5) ctx.fillRect(xx, yy, 1.4, 1.4);
    }
    ctx.lineWidth = th.light ? 3 : 2; ctx.strokeStyle = th.accent; ctx.globalAlpha = th.light ? 0.9 : 0.6;
    roundRect(ctx, lx + 1.5, ly + 1.5, lw - 3, lh - 3, 5); ctx.stroke(); ctx.globalAlpha = 1;
    // 상단 포인트 블록
    ctx.fillStyle = th.accent; roundRect(ctx, lx + 10, ly + 8, lw - 20, 6, 3); ctx.fill();
    ctx.fillRect(lx + 10, ly + lh - 14, lw - 20, 6);
    const chars = Array.from(item.text).slice(0, 6);
    const n = chars.length;
    const areaTop = ly + 22, areaBot = ly + lh - 22;
    const fs = Math.min(66, Math.floor((areaBot - areaTop) / n) - 6);
    ctx.font = '700 ' + fs + 'px ' + FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = th.light ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 2;
    ctx.fillStyle = th.fg;
    const step = (areaBot - areaTop) / n;
    for (let i = 0; i < n; i++) ctx.fillText(chars[i], lx + lw / 2, areaTop + step * (i + 0.5) + 1);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  }

  // 아틀라스 베이크: items = [{text, sub, style}] → UV(좌하단/우상단) 목록
  function bakeSignAtlas(items, opts) {
    opts = opts || {};
    const cw = opts.cellW || 384, ch = opts.cellH || 96;
    const cols = opts.cols || Math.floor(1536 / cw), rows = opts.rows || Math.ceil(items.length / cols);
    const W = cols * cw, H = rows * ch;
    const c = makeCanvas(W, H), ctx = c.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#101216'; ctx.fillRect(0, 0, W, H); // 빈 셀은 어두운 판
    const uv = [];
    for (let i = 0; i < items.length; i++) {
      const r = Math.floor(i / cols), col = i % cols;
      const x = col * cw, y = r * ch;
      if (opts.vertical) drawVerticalCell(ctx, x, y, cw, ch, items[i]);
      else drawSignCell(ctx, x, y, cw, ch, items[i]);
      const pad = 2; // 텍스처 블리드 방지
      uv.push({
        u0: (x + pad) / W, u1: (x + cw - pad) / W,
        v1: 1 - (y + pad) / H, v0: 1 - (y + ch - pad) / H,
      });
    }
    return { canvas: c, cols, rows, cellW: cw, cellH: ch, w: W, h: H, uv, count: items.length };
  }

  // ============ 7. 어린이보호구역 노면 데칼 ============
  function schoolZoneDecal(kind) {
    if (kind === '30') {
      const S = 256, c = makeCanvas(S, S), ctx = c.getContext('2d');
      ctx.clearRect(0, 0, S, S);
      ctx.strokeStyle = 'rgba(245,245,240,0.96)'; ctx.lineWidth = 16;
      ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 16, 0, 6.283); ctx.stroke();
      ctx.fillStyle = 'rgba(245,245,240,0.96)';
      ctx.font = '700 118px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('30', S / 2, S / 2 + 6);
      return { canvas: c, aspect: 1 };
    }
    if (kind === 'schoolzone') {
      const W = 640, H = 128, c = makeCanvas(W, H), ctx = c.getContext('2d');
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(245,245,240,0.95)';
      ctx.font = '700 88px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('어린이보호구역', W / 2, H / 2 + 4);
      return { canvas: c, aspect: W / H };
    }
    if (kind === 'slow') {
      const W = 256, H = 512, c = makeCanvas(W, H), ctx = c.getContext('2d');
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(245,245,240,0.95)';
      ctx.font = '700 150px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('천', W / 2, 90); ctx.fillText('천', W / 2, 256); ctx.fillText('히', W / 2, 422);
      return { canvas: c, aspect: W / H };
    }
    return null;
  }

  // ============ 8. 기존 유틸(글로우/구름/깃발/교명판/체커) ============
  function radialTexture(size, stops) {
    const c = makeCanvas(size), ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(s => g.addColorStop(s[0], s[1]));
    ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
    return c;
  }
  function cloudTexture() {
    const c = makeCanvas(256, 128), ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 128);
    const blobs = [[70, 76, 46], [110, 60, 54], [150, 72, 46], [186, 84, 32], [46, 88, 30], [128, 86, 52], [96, 90, 40]];
    blobs.forEach(([x, y, r]) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.55, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
    });
    return c;
  }
  function flagTexture() {
    const c = makeCanvas(256, 160), ctx = c.getContext('2d');
    ctx.fillStyle = '#ff9f1c'; ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#fff3dc'; ctx.fillRect(0, 104, 256, 26);
    ctx.fillStyle = '#2b6cb0'; ctx.fillRect(0, 0, 256, 16);
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(58, 58, 26, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#2b6cb0';
    ctx.beginPath(); ctx.moveTo(30, 86); ctx.quadraticCurveTo(58, 70, 86, 86); ctx.quadraticCurveTo(100, 94, 112, 86); ctx.lineTo(112, 98); ctx.quadraticCurveTo(80, 112, 30, 98); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.font = '700 46px ' + FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('중산초', 176, 62);
    return c;
  }
  function signTexture(text, opts) {
    opts = opts || {};
    const w = opts.w || 512, h = opts.h || 128;
    const c = makeCanvas(w, h), ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, opts.bg || '#1d3557'); g.addColorStop(1, opts.bg2 || opts.bg || '#10223c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = opts.border || '#ffd166'; ctx.lineWidth = Math.max(4, Math.round(h * 0.055)); ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = opts.fg || '#ffffff';
    const fs = opts.size || Math.round(h * 0.5);
    let px = fs; ctx.font = '700 ' + px + 'px ' + FONT;
    const tw = ctx.measureText(text).width;
    if (tw > w - 60) { px = Math.floor(px * (w - 60) / tw); ctx.font = '700 ' + px + 'px ' + FONT; }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 3;
    ctx.fillText(text, w / 2, h / 2 + 4);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    return c;
  }
  function checkerTexture() {
    const c = makeCanvas(256, 64), ctx = c.getContext('2d');
    const cols = ['#111827', '#f9fafb'];
    for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) { ctx.fillStyle = cols[(x + y) % 2]; ctx.fillRect(x * 32, y * 32, 32, 32); }
    return c;
  }

  global.Tex = {
    makeCanvas, fbmTile, toCanvas, heightToNormal, tex, SIGN_THEMES, FONT,
    SURFACES, asphaltRoad, sidewalk, wallPlaster, brick,
    bakeSignAtlas, schoolZoneDecal,
    radialTexture, cloudTexture, flagTexture, signTexture, checkerTexture,
  };
})(window);
