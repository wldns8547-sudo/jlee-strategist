/* ==========================================================================
 * 우리동네 드라이버 — textures.js
 * 절차적 텍스처 1회 베이크 (오프스크린 캔버스):
 *   1) Procedural Noise  : 타일형 value-noise fBm → 아스팔트·잔디·운동장 모래·콘크리트
 *   2) Normal Mapping    : 높이맵 → Sobel 노멀맵 (아스팔트·외벽 창문·연석·보도)
 *   3) Roughness Map     : 재질별 거칠기 분리 (유리 0.06 ↔ 벽 0.85 ↔ 아스팔트 0.9)
 *   4) SSS 보조 텍스처   : 깃발·글로우·구름 (가벼운 백라이트/림 셰이더와 함께 사용)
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

  // 타일 경계에서 이어지는(seamless) value noise fBm. 반환: 0..1 Float32Array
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

  function toCanvas(size, fn) {
    const c = makeCanvas(size), ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size), d = img.data;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x, col = fn(x, y, i);
      d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  // 높이(0..1 Float32Array) → Sobel 노멀맵 (타일 랩)
  function heightToNormal(size, height, strength) {
    return toCanvas(size, (x, y) => {
      const xm = (x - 1 + size) % size, xp = (x + 1) % size;
      const ym = (y - 1 + size) % size, yp = (y + 1) % size;
      const hL = height[y * size + xm], hR = height[y * size + xp];
      const hU = height[ym * size + x], hD = height[yp * size + x];
      const hC = height[y * size + x];
      let nx = (hL - hR) * strength, ny = (hD - hU) * strength, nz = 1.0;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      return [Math.round((nx * 0.5 + 0.5) * 255), Math.round((ny * 0.5 + 0.5) * 255), Math.round((nz * 0.5 + 0.5) * 255)];
    });
  }

  function grayCanvas(size, fn) { // R=G=B=값(0..255)
    return toCanvas(size, (x, y, i) => { const v = Math.max(0, Math.min(255, Math.round(fn(x, y, i)))); return [v, v, v]; });
  }

  function tex(canvas, opts) {
    opts = opts || {};
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (opts.repeat) t.repeat.set(opts.repeat[0], opts.repeat[1]);
    t.colorSpace = opts.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = opts.aniso || 4;
    t.needsUpdate = true;
    return t;
  }

  // ============ 1. 표면 (아스팔트 / 잔디 / 모래 / 콘크리트) ============
  function bakeSurfaceSet(size, spec) {
    const n1 = fbmTile(size, spec.cells, 4, 0.55, spec.seed);
    const n2 = fbmTile(size, spec.cells * 8, 2, 0.5, spec.seed + 91); // 미세 그레인
    const n3 = fbmTile(size, spec.cells * 2, 3, 0.6, spec.seed + 173); // 큰 얼룩
    const height = new Float32Array(size * size);
    const mapC = toCanvas(size, (x, y, i) => {
      const a = n1[i], b = n2[i], c = n3[i];
      const h = spec.height(a, b, c);
      height[i] = h;
      return spec.color(a, b, c, x, y);
    });
    const normalC = heightToNormal(size, height, spec.normalStrength || 2.2);
    const roughC = grayCanvas(size, (x, y, i) => spec.roughness(n1[i], n2[i], n3[i]) * 255);
    return {
      map: tex(mapC, { srgb: true, aniso: 8 }),
      normalMap: tex(normalC, { aniso: 8 }),
      roughnessMap: tex(roughC, { aniso: 4 }),
      size: size,
    };
  }

  const SURFACES = {
    asphalt: () => bakeSurfaceSet(512, {
      seed: 11, cells: 8, normalStrength: 1.6,
      height: (a, b, c) => 0.45 + (b - 0.5) * 0.5 + (a - 0.5) * 0.25,
      color: (a, b, c) => {
        const g = 58 + (a - 0.5) * 26 + (b - 0.5) * 58 + (c - 0.5) * 14;
        const speck = b > 0.82 ? 26 : 0;
        return [g + speck + 4, g + speck + 5, g + speck + 8];
      },
      roughness: (a, b, c) => 0.86 + (b - 0.5) * 0.16 + (c - 0.5) * 0.06,
    }),
    grass: () => bakeSurfaceSet(512, {
      seed: 23, cells: 6, normalStrength: 2.6,
      height: (a, b, c) => 0.3 + a * 0.3 + b * 0.45,
      color: (a, b, c) => {
        const g = 94 + a * 24 + (c - 0.5) * 20;
        return [74 + a * 16 + (c - 0.5) * 10, g + 2, 58 + a * 12 + (c - 0.5) * 8];
      },
      roughness: (a, b, c) => 0.93 + (b - 0.5) * 0.08,
    }),
    sand: () => bakeSurfaceSet(512, {
      seed: 37, cells: 10, normalStrength: 1.9,
      height: (a, b, c) => 0.4 + b * 0.4 + (a - 0.5) * 0.3,
      color: (a, b, c) => {
        const r = 196 + (a - 0.5) * 28 + (b - 0.5) * 30;
        return [r + 8, r - 28 + (c - 0.5) * 12, r - 78];
      },
      roughness: (a, b, c) => 0.9 + (b - 0.5) * 0.1,
    }),
    concrete: () => bakeSurfaceSet(512, {
      seed: 53, cells: 8, normalStrength: 1.4,
      height: (a, b, c, x, y) => {
        // 보도 타일 줄눈(2×2 격자) 홈
        const joint = (x % 128 < 3 || y % 128 < 3) ? -0.3 : 0;
        return 0.5 + joint + (a - 0.5) * 0.22 + (b - 0.5) * 0.2;
      },
      color: (a, b, c, x, y) => {
        const joint = (x % 128 < 3 || y % 128 < 3) ? -34 : 0;
        const g = 150 + (a - 0.5) * 26 + (b - 0.5) * 30 + joint;
        return [g + 4, g + 2, g - 4];
      },
      roughness: (a, b, c, x, y) => {
        const joint = (x % 128 < 3 || y % 128 < 3) ? 0.12 : 0;
        return 0.8 + joint + (b - 0.5) * 0.14;
      },
    }),
    roof: () => bakeSurfaceSet(256, {
      seed: 71, cells: 8, normalStrength: 2.2,
      height: (a, b, c) => 0.35 + b * 0.5 + (a - 0.5) * 0.25,
      color: (a, b, c) => {
        const g = 86 + (a - 0.5) * 30 + (b - 0.5) * 46;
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

  // ============ 2. 건물 외벽 (창문 1베이 = 3.2m × 3.2m) ============
  // variant: 'apartment' | 'commercial' | 'house' | 'industrial' | 'school'
  function bakeFacade(variant) {
    const S = 256;
    const wallC = makeCanvas(S), wctx = wallC.getContext('2d');
    const normH = new Float32Array(S * S).fill(0.62);
    const rough = new Float32Array(S * S).fill(0.86);
    const emisC = makeCanvas(S), ectx = emisC.getContext('2d');
    ectx.fillStyle = '#000'; ectx.fillRect(0, 0, S, S);

    // 벽 베이스 노이즈
    const nz = fbmTile(S, 6, 3, 0.5, variant.length * 13 + 5);
    const img = wctx.createImageData(S, S);
    for (let i = 0; i < S * S; i++) {
      const g = 0.86 + (nz[i] - 0.5) * 0.1;
      img.data[i * 4] = g * 235; img.data[i * 4 + 1] = g * 232; img.data[i * 4 + 2] = g * 226; img.data[i * 4 + 3] = 255;
      normH[i] = 0.6 + (nz[i] - 0.5) * 0.1;
    }
    wctx.putImageData(img, 0, 0);

    function fillRect(ctx, x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }
    function setH(x0, y0, w, h, val) { // 캔버스 좌표(y 아래) → 높이맵
      for (let y = Math.max(0, y0 | 0); y < Math.min(S, y0 + h); y++)
        for (let x = Math.max(0, x0 | 0); x < Math.min(S, x0 + w); x++) normH[y * S + x] = val;
    }
    function setR(x0, y0, w, h, val) {
      for (let y = Math.max(0, y0 | 0); y < Math.min(S, y0 + h); y++)
        for (let x = Math.max(0, x0 | 0); x < Math.min(S, x0 + w); x++) rough[y * S + x] = val;
    }
    function glass(x, y, w, h, lit) {
      const g = wctx.createLinearGradient(x, y, x + w * 0.4, y + h);
      g.addColorStop(0, '#7fa3c4'); g.addColorStop(0.45, '#3c5872'); g.addColorStop(1, '#1f3145');
      wctx.fillStyle = g; wctx.fillRect(x, y, w, h);
      // 유리 하이라이트
      wctx.fillStyle = 'rgba(220,240,255,0.22)';
      wctx.beginPath(); wctx.moveTo(x + w * 0.12, y + h); wctx.lineTo(x + w * 0.45, y); wctx.lineTo(x + w * 0.62, y); wctx.lineTo(x + w * 0.29, y + h); wctx.fill();
      setH(x, y, w, h, 0.3); setR(x, y, w, h, 0.06);
      if (lit) { ectx.fillStyle = lit; ectx.fillRect(x + 2, y + 2, w - 4, h - 4); }
    }
    function frame(x, y, w, h) { // 창틀(흰색)
      wctx.strokeStyle = '#e9e7e2'; wctx.lineWidth = 5; wctx.strokeRect(x, y, w, h);
      setH(x - 3, y - 3, 6, h + 6, 0.86); setH(x + w - 3, y - 3, 6, h + 6, 0.86);
      setH(x - 3, y - 3, w + 6, 6, 0.86); setH(x - 3, y + h - 3, w + 6, 6, 0.86);
      setR(x - 3, y - 3, w + 6, 6, 0.5); setR(x - 3, y + h - 3, w + 6, 6, 0.5);
    }
    function sill(x, y, w) { fillRect(wctx, x - 6, y + 4, w + 12, 8, '#cfcbc4'); setH(x - 6, y + 4, w + 12, 8, 0.95); setR(x - 6, y + 4, w + 12, 8, 0.7); }

    if (variant === 'apartment') {
      // 베이 하나에 발코니 큰 창 + 작은 창
      glass(38, 52, 122, 112, 'rgba(255,206,120,0.92)');
      frame(38, 52, 122, 112); sill(38, 164, 122);
      // 발코니 난간
      fillRect(wctx, 34, 148, 130, 5, '#d8d5cf'); setH(34, 148, 130, 5, 0.95);
      // 창살
      fillRect(wctx, 96, 52, 5, 112, '#e9e7e2'); setH(96, 52, 5, 112, 0.86);
      glass(184, 70, 48, 78, 'rgba(255,214,140,0.85)');
      frame(184, 70, 48, 78); sill(184, 148, 48);
      // 층간 띠
      fillRect(wctx, 0, 214, S, 12, '#d9d4cc'); setH(0, 214, S, 12, 0.72); setR(0, 214, S, 12, 0.8);
    } else if (variant === 'commercial') {
      // 1베이 = 큰 유리 쇼윈도
      glass(14, 42, 228, 150, 'rgba(255,220,150,0.8)');
      frame(14, 42, 228, 150);
      fillRect(wctx, 118, 42, 6, 150, '#e9e7e2'); setH(118, 42, 6, 150, 0.86);
      fillRect(wctx, 0, 20, S, 14, '#c9c5bd'); setH(0, 20, S, 14, 0.78);
      sill(14, 192, 228);
      // 간판 스트립(층 사이)
      fillRect(wctx, 0, 206, S, 20, '#b9b4ab'); setH(0, 206, S, 20, 0.7);
    } else if (variant === 'house') {
      // 단독주택: 작은 창 2개 + 벽돌 질감
      for (let y = 0; y < S; y += 16) { fillRect(wctx, 0, y, S, 1, 'rgba(120,95,80,0.25)'); }
      glass(52, 70, 70, 76, 'rgba(255,214,130,0.9)'); frame(52, 70, 70, 76); sill(52, 146, 70);
      glass(150, 70, 54, 76, null); frame(150, 70, 54, 76); sill(150, 146, 54);
      setR(0, 0, S, S, 0.88);
    } else if (variant === 'industrial') {
      // 창고: 상단 띠창 + 골판지 줄무늬
      for (let x = 0; x < S; x += 14) { fillRect(wctx, x, 0, 2, S, 'rgba(0,0,0,0.07)'); }
      glass(10, 26, 236, 40, null); frame(10, 26, 236, 40);
      fillRect(wctx, 0, 196, S, 60, '#a7a39c'); setH(0, 196, S, 60, 0.55); setR(0, 196, S, 60, 0.7);
    } else if (variant === 'school') {
      // 학교 교실: 큰 창 연속 + 파스텔 포인트 밴드
      glass(24, 56, 96, 104, 'rgba(255,235,170,0.9)'); frame(24, 56, 96, 104);
      glass(134, 56, 96, 104, 'rgba(255,235,170,0.65)'); frame(134, 56, 96, 104);
      fillRect(wctx, 0, 170, S, 14, '#ffb347'); // 주황 포인트 밴드
      setH(0, 170, S, 14, 0.72);
      fillRect(wctx, 0, 0, S, 26, '#f3e7d2');
      setH(0, 0, S, 26, 0.7);
    }

    // 창 유리 반사 하이라이트를 노멀에 미세 반영 + roughness
    const normalC = heightToNormal(S, normH, 5.5);
    const roughC = grayCanvas(S, (x, y, i) => rough[i] * 255);

    return {
      map: tex(wallC, { srgb: true, aniso: 8 }),
      normalMap: tex(normalC, { aniso: 8 }),
      roughnessMap: tex(roughC, { aniso: 4 }),
      emissiveMap: tex(emisC, { srgb: true, aniso: 4 }),
    };
  }

  // ============ 3. 글로우 / 먼지 / 구름 / 마커 ============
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
    // 깃발 엠블럼(간단한 해·파도 모양)
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(58, 58, 26, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#2b6cb0';
    ctx.beginPath(); ctx.moveTo(30, 86); ctx.quadraticCurveTo(58, 70, 86, 86); ctx.quadraticCurveTo(100, 94, 112, 86); ctx.lineTo(112, 98); ctx.quadraticCurveTo(80, 112, 30, 98); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.font = 'bold 46px "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('중산초', 176, 62);
    return c;
  }
  function signTexture(text, opts) {
    opts = opts || {};
    const w = opts.w || 512, h = opts.h || 128;
    const c = makeCanvas(w, h), ctx = c.getContext('2d');
    ctx.fillStyle = opts.bg || '#1d3557'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = opts.border || '#ffd166'; ctx.lineWidth = 8; ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = opts.fg || '#ffffff';
    ctx.font = 'bold ' + (opts.size || Math.round(h * 0.5)) + 'px "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2);
    return c;
  }
  function checkerTexture() { // 체크포인트 아치 배너
    const c = makeCanvas(256, 64), ctx = c.getContext('2d');
    const cols = ['#111827', '#f9fafb'];
    for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) {
      ctx.fillStyle = cols[(x + y) % 2]; ctx.fillRect(x * 32, y * 32, 32, 32);
    }
    return c;
  }

  global.Tex = {
    makeCanvas, fbmTile, toCanvas, heightToNormal, tex,
    SURFACES, bakeFacade, radialTexture, cloudTexture, flagTexture, signTexture, checkerTexture,
  };
})(window);
