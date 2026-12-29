/* ==========================================================================
 * 멍멍골목 v7.2 — js/v7_block_owner.js (오리지널 블록·토이 스타일 주인 캐릭터)
 *  · 기존 Kenney GLB 흰 더미 + 버텍스 컬러 덧칠(목/어깨 색 번짐) 완전 제거
 *  · 특정 브랜드·로고·정확한 복제 없이, 둥근 모서리(bevel) 블록 피규어로 오리지널 제작:
 *      머리(둥근 사각) · 몸통 · 팔(어깨 피벗) · 다리(엉덩이 피벗) · 운동화
 *      얼굴은 CanvasTexture(눈 하이라이트·눈썹·코·미소·볼터치) — 색 번짐 0
 *      남자: 짧은 머리 + 캡모자, 후드 맨투맨 + 데님/조거 + 운동화
 *      여자: 포니테일 + 헤어핀, 니트/크롭 자켓 + 플리츠 스커트 + 레깅스 + 운동화
 *  · 걷기/뛰기/대기: 어깨·엉덩이 피벗 스윙 · 무릎/팔꿈치 굽힘 · 바운스 · 달리기 상체 기울기
 *    (속도 S.speed 로 걷기/뛰기 보행 강도 자동 전환 — 빠른 팔다리 스윙)
 *  · 노출: window.V7BlockOwner = { build(gender, THREE, opts), VERSION, PALETTES,
 *          roundedBoxGeometry(THREE,w,h,d,r,seg), _faceCanvas(gender) }
 * ========================================================================== */
(function (root) {
  'use strict';

  var VERSION = '7.2.0';
  var PI = Math.PI;
  var TOTAL_H = 1.92; // 로컬 모델 키(m) — pal.height 로 스케일

  var PALETTES = {
    male: {
      height: 1.78,
      skin: '#f1c29c', skinShade: '#e0a880',
      hair: '#2a1a12', top: '#4f7fd6', topDark: '#3c67b4', inner: '#f7f3ea',
      pants: '#2f3b57', shoes: '#f6f3ee', sole: '#2c3a52', accent: '#ffd166', cap: '#3c67b4'
    },
    female: {
      height: 1.68,
      skin: '#f6cfae', skinShade: '#e8b996',
      hair: '#2b1913', top: '#ef7a93', topDark: '#d9607b', inner: '#fff7f0',
      pants: '#f5d6c2', shoes: '#f8f5f2', sole: '#d9607b', accent: '#ffd166', cap: '#ef7a93'
    }
  };

  /* ---------------------------------------------------------------- 색/재질 */
  function makeColor(THREE, hex) { return new THREE.Color(hex); }
  function toonMat(F, hex, opt) {
    var THREE = F.THREE;
    if (F.grad && THREE.MeshToonMaterial) {
      return new THREE.MeshToonMaterial(Object.assign({ color: makeColor(THREE, hex), gradientMap: F.grad }, opt || {}));
    }
    return new THREE.MeshStandardMaterial(Object.assign({ color: makeColor(THREE, hex), roughness: 0.86, metalness: 0.02 }, opt || {}));
  }

  /* ---------------------------------------------------------------- 둥근 사각기둥 지오메트리(베벨 블록) */
  function roundedBoxGeometry(THREE, w, h, d, r, seg) {
    r = Math.min(r, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002);
    seg = seg || 3;
    var g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
    var pos = g.attributes.position;
    var hw = w / 2 - r, hh = h / 2 - r, hd = d / 2 - r;
    var map = {}, verts = [], idx = [];
    var origToNew = new Array(pos.count);
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      var cx = Math.max(-hw, Math.min(hw, x)), cy = Math.max(-hh, Math.min(hh, y)), cz = Math.max(-hd, Math.min(hd, z));
      var dx = x - cx, dy = y - cy, dz = z - cz;
      var dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      var nx = cx + (dx / dl) * r, ny = cy + (dy / dl) * r, nz = cz + (dz / dl) * r;
      var key = Math.round(nx * 2000) + ',' + Math.round(ny * 2000) + ',' + Math.round(nz * 2000);
      var k = map[key];
      if (k === undefined) { k = verts.length / 3; map[key] = k; verts.push(nx, ny, nz); }
      origToNew[i] = k;
    }
    var src = g.index ? g.index.array : null;
    if (src) {
      for (var t = 0; t < src.length; t += 3) {
        var a = origToNew[src[t]], b = origToNew[src[t + 1]], c = origToNew[src[t + 2]];
        if (a === b || b === c || a === c) continue;
        idx.push(a, b, c);
      }
    }
    g.dispose();
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    out.setIndex(idx);
    out.computeVertexNormals();
    return out;
  }

  /* ---------------------------------------------------------------- 얼굴 CanvasTexture (투명 배경) */
  var FACE_CACHE = {};
  function faceCanvas(gender) {
    if (typeof document === 'undefined') return null;
    if (FACE_CACHE[gender]) return FACE_CACHE[gender];
    var c = document.createElement('canvas');
    c.width = 512; c.height = 448;
    var x = c.getContext('2d');
    x.clearRect(0, 0, 512, 448);
    var female = gender === 'female';
    function ellipse(cx, cy, rx, ry, fill, rot) {
      x.beginPath(); x.ellipse(cx, cy, rx, ry, rot || 0, 0, PI * 2); x.fillStyle = fill; x.fill();
    }
    // 볼터치
    ellipse(112, 296, 46, 24, 'rgba(255,128,128,0.42)');
    ellipse(400, 296, 46, 24, 'rgba(255,128,128,0.42)');
    // 눈 (흰자 → 진한 동공 → 하이라이트 2점)
    [-1, 1].forEach(function (sd) {
      var ex = 256 + sd * 86, ey = 214;
      ellipse(ex, ey, 48, 58, '#ffffff');
      ellipse(ex, ey + 2, 37, 50, '#241713');
      ellipse(ex - 13, ey - 20, 14, 16, '#ffffff');
      ellipse(ex + 12, ey + 17, 7, 8, 'rgba(255,255,255,0.92)');
      // 눈썹
      x.strokeStyle = '#2a1a12'; x.lineCap = 'round'; x.lineWidth = female ? 9 : 12;
      x.beginPath();
      if (female) { x.moveTo(ex - 35, 136 - sd * 2); x.quadraticCurveTo(ex, 122, ex + 35, 134 + sd * 2); }
      else { x.moveTo(ex - 38, 138 - sd * 6); x.lineTo(ex + 36, 128 + sd * 6); }
      x.stroke();
      // 속눈썹(여)
      if (female) {
        x.lineWidth = 7;
        x.beginPath(); x.moveTo(ex + sd * 34, ey - 44); x.lineTo(ex + sd * 50, ey - 58); x.stroke();
      }
    });
    // 코
    ellipse(256, 270, 12, 9, '#e2a082');
    // 입 (미소)
    x.lineCap = 'round';
    if (female) {
      x.strokeStyle = '#d8577a'; x.lineWidth = 12;
      x.beginPath(); x.arc(256, 286, 44, PI * 0.16, PI * 0.84); x.stroke();
      x.fillStyle = 'rgba(216,87,122,0.35)';
      x.beginPath(); x.arc(256, 286, 30, PI * 0.18, PI * 0.82); x.closePath(); x.fill();
    } else {
      x.strokeStyle = '#7a3b2e'; x.lineWidth = 12;
      x.beginPath(); x.arc(256, 288, 46, PI * 0.17, PI * 0.83); x.stroke();
    }
    // 앞머리 그림자 살짝
    x.fillStyle = 'rgba(42,26,18,0.08)';
    x.fillRect(0, 0, 512, 86);
    FACE_CACHE[gender] = c;
    return c;
  }

  /* ---------------------------------------------------------------- 캐릭터 빌드 */
  function build(gender, THREE, opts) {
    opts = opts || {};
    var g = gender === 'female' ? 'female' : 'male';
    var pal = PALETTES[g];
    var grad = null;
    try {
      if (opts.toonGradient) grad = opts.toonGradient;
      else if (root.V7_BREEDS_20 && root.V7_BREEDS_20.makeToonGradient) grad = root.V7_BREEDS_20.makeToonGradient(THREE);
    } catch (e) { grad = null; }
    var F = { THREE: THREE, grad: grad };

    var rootG = new THREE.Group();
    rootG.name = 'v7-block-owner-' + g;
    var hs = pal.height / TOTAL_H;
    rootG.scale.setScalar(hs);

    var body = new THREE.Group(); body.name = 'block-body'; rootG.add(body);

    var mSkin = toonMat(F, pal.skin);
    var mHair = toonMat(F, pal.hair);
    var mTop = toonMat(F, pal.top);
    var mTopDark = toonMat(F, pal.topDark);
    var mInner = toonMat(F, pal.inner);
    var mPants = toonMat(F, pal.pants);
    var mShoe = toonMat(F, pal.shoes);
    var mSole = toonMat(F, pal.sole);
    var mAccent = toonMat(F, pal.accent);
    var mCap = toonMat(F, pal.cap);

    function geo(w, h, d, r, seg) { return roundedBoxGeometry(THREE, w, h, d, r === undefined ? Math.min(w, h, d) * 0.22 : r, seg || 3); }
    function add(parent, geometry, material, x, y, z) {
      var m = new THREE.Mesh(geometry, material);
      m.position.set(x || 0, y || 0, z || 0);
      m.castShadow = true; m.receiveShadow = false;
      parent.add(m);
      return m;
    }
    var GEO = {
      leg: geo(0.215, 0.66, 0.235, 0.055),
      shoe: geo(0.245, 0.145, 0.36, 0.055),
      sole: geo(0.26, 0.05, 0.375, 0.02),
      torso: geo(0.52, 0.58, 0.30, 0.10),
      arm: geo(0.165, 0.54, 0.185, 0.05),
      hand: geo(0.15, 0.13, 0.17, 0.045),
      head: geo(0.54, 0.50, 0.52, 0.085),
      neck: new THREE.CylinderGeometry(0.075, 0.08, 0.09, 12),
      hairCap: geo(0.585, 0.20, 0.565, 0.075),
      fringe: geo(0.46, 0.095, 0.11, 0.035),
      side: geo(0.07, 0.22, 0.30, 0.03),
      tail: geo(0.16, 0.42, 0.17, 0.06),
      tie: new THREE.TorusGeometry(0.075, 0.032, 8, 16),
      band: geo(0.12, 0.04, 0.16, 0.015),
      capCrown: geo(0.60, 0.17, 0.585, 0.075),
      capBrim: geo(0.44, 0.05, 0.26, 0.02),
      pocket: geo(0.30, 0.15, 0.045, 0.02),
      cord: geo(0.022, 0.15, 0.022, 0.008),
      hood: geo(0.36, 0.17, 0.18, 0.06),
      inner: geo(0.15, 0.50, 0.05, 0.02),
      collar: geo(0.30, 0.06, 0.05, 0.02),
      hem: geo(0.525, 0.07, 0.305, 0.03),
      pin: geo(0.10, 0.035, 0.035, 0.012),
      skirt: new THREE.CylinderGeometry(0.255, 0.33, 0.36, 8, 1, false),
      skirtTop: new THREE.CylinderGeometry(0.262, 0.262, 0.05, 8)
    };

    // -------- 다리 (엉덩이 피벗)
    function makeLeg(side) {
      var hip = new THREE.Group(); hip.position.set(side * 0.135, 0.80, 0); body.add(hip);
      add(hip, GEO.leg, mPants, 0, -0.33, 0);
      add(hip, GEO.shoe, mShoe, 0, -0.727, -0.05);
      add(hip, GEO.sole, mSole, 0, -0.777 + 0.012, -0.05);
      return hip;
    }
    var legL = makeLeg(-1), legR = makeLeg(1);

    // -------- 몸통
    var torso = add(body, GEO.torso, g === 'female' ? mTop : mTop, 0, 1.07, 0);
    torso.name = 'block-torso';
    if (g === 'female') {
      // 니트/크롭 자켓: 안쪽 흰 상의 + 카라 + 라이트 밴드 + 플리츠 스커트
      add(body, GEO.inner, mInner, 0, 1.06, -0.135);
      add(body, GEO.collar, mInner, 0, 1.335, -0.03);
      add(body, GEO.hem, mTopDark, 0, 0.795, 0);
      var skirt = add(body, GEO.skirt, mPants, 0, 0.635, 0);
      skirt.scale.set(1, 1, 0.72);
      skirt.name = 'block-pleated-skirt';
      var st = add(body, GEO.skirtTop, mAccent, 0, 0.80, 0); st.scale.set(1, 1, 0.72);
    } else {
      // 후드 맨투맨 + 캥거루 포켓 + 끈 + 밑단 밴드
      add(body, GEO.hood, mTopDark, 0, 1.345, 0.135);
      add(body, GEO.pocket, mTopDark, 0, 0.935, -0.155);
      add(body, GEO.cord, mInner, -0.075, 1.255, -0.158);
      add(body, GEO.cord, mInner, 0.075, 1.255, -0.158);
      add(body, GEO.hem, mTopDark, 0, 0.795, 0);
    }

    // -------- 팔 (어깨 피벗)
    function makeArm(side) {
      var sh = new THREE.Group(); sh.position.set(side * 0.355, 1.30, 0); body.add(sh);
      add(sh, GEO.arm, mTop, 0, -0.27, 0);
      add(sh, GEO.hand, mSkin, 0, -0.575, -0.005);
      // 소매 커프스
      add(sh, GEO.band, mTopDark, 0, -0.505, 0);
      return sh;
    }
    var armL = makeArm(-1), armR = makeArm(1);

    // -------- 목 + 머리
    add(body, GEO.neck, mSkin, 0, 1.395, 0);
    var head = new THREE.Group(); head.position.set(0, 1.655, 0); body.add(head);
    var headMesh = add(head, GEO.head, mSkin, 0, 0, 0);
    headMesh.name = 'block-head';

    // 얼굴 (CanvasTexture → 투명 평면)
    var faceTex = null;
    var fc = faceCanvas(g);
    if (fc) {
      try {
        faceTex = new THREE.CanvasTexture(fc);
        faceTex.colorSpace = THREE.SRGBColorSpace;
        faceTex.anisotropy = 4;
        var faceMat = new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false });
        var face = new THREE.Mesh(new THREE.PlaneGeometry(0.40, 0.35), faceMat);
        face.position.set(0, -0.012, -0.2625);
        face.rotation.y = PI; // PlaneGeometry 는 +Z 정면 → -Z(정면)로 뒤집기
        face.renderOrder = 3;
        face.name = 'owner-face';
        head.add(face);
      } catch (e) { /* 캔버스 불가 시 생략 */ }
    }

    // 머리카락 / 모자 / 포니테일
    if (g === 'female') {
      add(head, GEO.hairCap, mHair, 0, 0.175, 0.02);
      add(head, GEO.fringe, mHair, 0, 0.205, -0.21);
      add(head, GEO.side, mHair, -0.262, 0.055, 0.03);
      add(head, GEO.side, mHair, 0.262, 0.055, 0.03);
      // 포니테일 + 머리끈
      var tail = add(head, GEO.tail, mHair, 0, -0.03, 0.325);
      tail.rotation.x = -0.28;
      var tie = add(head, GEO.tie, mAccent, 0, 0.15, 0.27); tie.rotation.x = PI / 2;
      // 헤어핀
      var pin = add(head, GEO.pin, mAccent, 0.215, 0.20, -0.19); pin.rotation.z = -0.35;
    } else {
      add(head, GEO.hairCap, mCap, 0, 0.19, 0.01);
      add(head, GEO.capBrim, mCap, 0, 0.165, -0.325);
      add(head, GEO.fringe, mHair, 0, 0.155, -0.225);
      add(head, GEO.side, mHair, -0.262, 0.03, 0.04);
      add(head, GEO.side, mHair, 0.262, 0.03, 0.04);
      // 모자 앞 배지(작은 흰 원형)
      var badge = add(head, new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12), mInner, 0, 0.205, -0.292);
      badge.rotation.x = PI / 2;
    }

    // -------- 우산 (비 + 우산 장착 시 표시) — 오른손 위
    var umb = new THREE.Group();
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.02, 8), new THREE.MeshStandardMaterial({ color: makeColor(THREE, '#3b4252'), roughness: 0.4, metalness: 0.5 }));
    pole.position.y = 0.51; umb.add(pole);
    var canopy = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.24, 16), toonMat(F, '#4a8ff0'));
    canopy.position.y = 1.04; umb.add(canopy);
    var tip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshStandardMaterial({ color: makeColor(THREE, '#ffd166'), roughness: 0.4, metalness: 0.4 }));
    tip.position.y = 1.2; umb.add(tip);
    var handle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 6, 12, PI), new THREE.MeshStandardMaterial({ color: makeColor(THREE, '#f0a53a') }));
    handle.position.set(0, 0.02, 0); handle.rotation.x = PI / 2; umb.add(handle);
    umb.position.set(0.37, 0.99, -0.2);
    umb.visible = false;
    rootG.add(umb);

    // -------- 애니메이션
    var st = { lean: 0, bobPhase: 0 };
    function update(phase, amp, o, dt, S) {
      o = o || {};
      var spd = Math.abs(S && S.speed != null ? S.speed : 0);
      var moving = spd > 0.12;
      // 걷기(≈4.3m/s) / 뛰기(≈8.8m/s) 강도
      var runK = Math.max(0, Math.min(1, (spd - 4.9) / 3.4));
      var walkK = Math.max(0, Math.min(1, spd / 4.3));
      var act = moving ? amp : 0;
      // 빠른 팔다리 스윙: 걷기 ±0.62rad → 뛰기 ±1.12rad
      var legSwing = (0.62 * walkK + 0.55 * runK) * act;
      var armSwing = (0.55 * walkK + 0.62 * runK) * act;
      var ph = phase * (1 + runK * 0.22);

      legL.rotation.x = Math.sin(ph) * legSwing;
      legR.rotation.x = Math.sin(ph + PI) * legSwing;

      var swingL = o.swingL === undefined ? 1 : o.swingL;
      var swingR = o.swingR === undefined ? 1 : o.swingR;
      // o.armL / o.armR 는 기본 자세 오프셋(목줄 잡은 오른팔 · 우산 등) — 스윙에 더해진다
      var armLx = (o.armL || 0) - Math.sin(ph) * armSwing * swingL;
      var armRx = (o.armR || 0) - Math.sin(ph + PI) * armSwing * swingR;
      armL.rotation.x = armLx;
      armR.rotation.x = armRx;
      // 팔꿈치 느낌: 뛸수록 팔을 앞으로 접는다(어깨 회전만으로 구현)
      armL.rotation.z = -0.06 - 0.05 * runK;
      armR.rotation.z = 0.06 + 0.05 * runK;

      // 상체 달리기 기울기 + 상하 바운스
      var targetLean = -(0.045 * walkK + 0.10 * runK) * (moving ? 1 : 0);
      st.lean += (targetLean - st.lean) * Math.min(1, (dt || 0.016) * 8);
      body.rotation.x = st.lean;
      var bob = Math.abs(Math.sin(ph)) * (0.022 * walkK + 0.03 * runK) * act;
      body.position.y = bob;
      // 머리 끄덕임 / 좌우 흔들림
      head.position.y = 1.655 + Math.abs(Math.sin(ph)) * 0.012 * act;
      head.rotation.z = Math.sin(ph) * 0.025 * act;
      head.rotation.x = 0.03 * runK - st.lean * 0.55;
      // 대기 시 미세 호흡
      if (!moving) {
        var t = (S && S.walkPhase) || 0;
        body.position.y = Math.sin(t * 1.7) * 0.006;
      }
    }

    return {
      group: rootG, head: head, hs: hs, umbrella: umb, gender: g, palette: pal,
      external: false, block: true, version: VERSION,
      faceTexture: faceTex, update: update
    };
  }

  root.V7BlockOwner = {
    VERSION: VERSION,
    PALETTES: PALETTES,
    build: build,
    roundedBoxGeometry: roundedBoxGeometry,
    _faceCanvas: faceCanvas
  };
})(typeof window !== 'undefined' ? window : globalThis);
