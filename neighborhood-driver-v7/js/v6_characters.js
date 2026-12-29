/* ==========================================================================
 * 멍멍골목 v7 — v6_characters.js (v7 리라이트 · 타요풍 3D 카툰)
 *  · 주인(사람): 둥근 캡슐/구 위주(큰 머리·짧은 팔다리·둥근 신발) + 툰 쉐이딩
 *      남/여 팔레트·헤어·우산 연출, 자체 3D 리그(외부 모듈 의존 없음)
 *  · 강아지: window.V7_BREEDS_20 프로시저럴 3D 모델(20견종, 툰 쉐이딩 + 외곽선 + 눈 하이라이트 2점)
 *      + 암/수 체형 스케일·리본/반다나
 *  · 장착 장비 3D 반영: 니트 의류·강아지 비옷·주인용 우산(비 올 때)
 *  · 동행 산책 배치(대표견 + 동행견), 목줄, 배변 메시, 미니 산책 스팟 링
 *  · 외부 .glb 교체 훅:
 *      window.V7_MODELS = { dog: { shiba: Object3D|fn }, character: { male: Object3D|fn, female: ... } }
 *      → V7Characters.loadDogModel(breedId, opts) / loadCharacterModel(gender, opts) 가 우선 사용
 *  · 노출 API(window.V6Characters / window.V7Characters):
 *      attach / sync / update / setVisible / isAttached / setOwnerGender / setSpot /
 *      ownerPalette / sexScale / loadDogModel / loadCharacterModel / state
 * ========================================================================== */
(function (root) {
  'use strict';

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  var PI = Math.PI;
  var OUTLINE_COLOR = '#3D2E25';

  var OWNER_PALETTES = {
    male: { height: 1.78, jacket: '#3d6fc4', pants: '#26324a', shoes: '#f1efe9', skin: '#efc29d', hair: '#22160e', longHair: false, accent: '#2c7f8c' },
    female: { height: 1.68, jacket: '#e2677f', pants: '#3b3558', shoes: '#f6f2ee', skin: '#f3cba8', hair: '#2a1712', longHair: true, accent: '#ffd166' }
  };

  var C = {
    THREE: null, scene: null,
    rootGroup: null, owner: null, ownerGender: null,
    dogModels: {}, leashKey: '', leash: null,
    poopMeshes: {}, spotGroup: null, spotData: null, attached: false
  };

  function ownerPalette(gender) { return OWNER_PALETTES[gender === 'female' ? 'female' : 'male']; }
  function sexScale(sex) { return sex === 'female' ? 0.94 : 1.05; }

  function attach(hooks) {
    var THREE = hooks.THREE;
    C.THREE = THREE; C.scene = hooks.scene;
    C.rootGroup = new THREE.Group(); C.rootGroup.name = 'v7-characters'; C.rootGroup.visible = true;
    C.scene.add(C.rootGroup);
    C.poopLayer = new THREE.Group(); C.poopLayer.name = 'v7-poops'; C.scene.add(C.poopLayer);
    C.attached = true;
  }

  function stdMat(color, opt) {
    return new C.THREE.MeshStandardMaterial(Object.assign({ color: new C.THREE.Color(color), roughness: 0.72, metalness: 0.04 }, opt || {}));
  }
  function toonMat(color, opt) {
    var THREE = C.THREE;
    var grad = (root.V7_BREEDS_20 && root.V7_BREEDS_20.makeToonGradient) ? root.V7_BREEDS_20.makeToonGradient(THREE) : null;
    if (grad) return new THREE.MeshToonMaterial(Object.assign({ color: new THREE.Color(color), gradientMap: grad }, opt || {}));
    return new THREE.MeshStandardMaterial(Object.assign({ color: new THREE.Color(color), roughness: 0.84, metalness: 0.03 }, opt || {}));
  }
  function addMesh(parent, geo, mat, x, y, z, sx, sy, sz, rx, ry, rz) {
    var m = new C.THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (sx !== undefined) m.scale.set(sx, sy === undefined ? sx : sy, sz === undefined ? sx : sz);
    if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
    parent.add(m);
    return m;
  }

  // ------------------------------------------------------------------ 주인(사람) 3D 리그 — v7.2 오리지널 블록·토이 스타일
  //  · 기존 Kenney 흰 더미(버텍스 컬러 덧칠) 폐기 → V7BlockOwner(둥근 모서리 블록 피규어 + Canvas 얼굴) 사용
  function buildDefaultOwner(gender) {
    if (root.V7BlockOwner && root.V7BlockOwner.build) {
      return root.V7BlockOwner.build(gender, C.THREE, { toonGradient: (root.V7_BREEDS_20 && root.V7_BREEDS_20.makeToonGradient) ? root.V7_BREEDS_20.makeToonGradient(C.THREE) : null });
    }
    return buildLegacyOwner(gender);
  }

  // 레거시(프로시저럴 캡슐) — V7BlockOwner 미로드 시에만 쓰는 안전 폴백
  function buildLegacyOwner(gender) {
    var THREE = C.THREE;
    var pal = ownerPalette(gender);
    var root = new THREE.Group(); root.name = 'v7-owner-' + (pal === OWNER_PALETTES.female ? 'female' : 'male');
    var hs = pal.height / 1.74;
    root.scale.setScalar(hs);
    var mSkin = toonMat(pal.skin);
    var mJacket = toonMat(pal.jacket);
    var mPants = toonMat(pal.pants);
    var mShoe = toonMat(pal.shoes);
    var mSole = toonMat('#e9e7e2');
    var mHair = toonMat(pal.hair);
    var mAccent = toonMat(pal.accent);
    var mZip = toonMat('#2a313d');
    var mOutline = new THREE.MeshBasicMaterial({ color: new THREE.Color(OUTLINE_COLOR), side: THREE.BackSide });
    var mEyeDark = stdMat('#1c1512', { roughness: 0.18, metalness: 0.05 });
    var mEyeWhite = stdMat('#ffffff', { roughness: 0.3, metalness: 0 });
    var mShine = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff') });
    var mBlush = toonMat('#f7b1a6');

    // 다리: 짧고 통통한 캡슐 + 둥근 신발
    function makeLeg(side) {
      var hip = new THREE.Group(); hip.position.set(side * 0.105, 0.70, 0); root.add(hip);
      addMesh(hip, new THREE.CapsuleGeometry(0.082, 0.16, 4, 10), mPants, 0, -0.11, 0);
      var knee = new THREE.Group(); knee.position.set(0, -0.28, 0); hip.add(knee);
      addMesh(knee, new THREE.CapsuleGeometry(0.072, 0.14, 4, 10), mPants, 0, -0.08, 0);
      addMesh(knee, new THREE.SphereGeometry(0.102, 12, 10), mShoe, 0, -0.245, -0.05, 1.04, 0.72, 1.42);
      addMesh(knee, new THREE.SphereGeometry(0.092, 10, 8), mSole, 0, -0.292, -0.05, 1.08, 0.32, 1.48);
      return { hip: hip, knee: knee };
    }
    var legL = makeLeg(-1), legR = makeLeg(1);
    // 몸통: 통통 캡슐 + 얇은 외곽선
    addMesh(root, new THREE.CapsuleGeometry(0.17, 0.24, 5, 14), mOutline, 0, 1.0, 0, 1.05, 1.05, 1.05);
    addMesh(root, new THREE.CapsuleGeometry(0.17, 0.24, 5, 14), mJacket, 0, 1.0, 0);
    addMesh(root, new THREE.BoxGeometry(0.032, 0.34, 0.02), mZip, 0, 1.0, -0.172);
    // 목덜미(스카프/칼라)
    addMesh(root, new THREE.TorusGeometry(0.135, 0.035, 8, 16), mAccent, 0, 1.29, 0, 1, 1, 1, PI / 2, 0, 0);

    // 머리: 큰 동그란 머리 + 외곽선
    var head = new THREE.Group(); head.position.set(0, 1.46, 0); root.add(head);
    addMesh(head, new THREE.SphereGeometry(0.195, 18, 14), mOutline, 0, 0.004, 0, 1.05, 1.05, 1.05);
    addMesh(head, new THREE.SphereGeometry(0.195, 18, 14), mSkin, 0, 0, 0, 1.0, 0.96, 0.98);
    // 귀
    addMesh(head, new THREE.SphereGeometry(0.042, 10, 8), mSkin, -0.192, -0.005, 0, 0.55, 0.85, 0.6);
    addMesh(head, new THREE.SphereGeometry(0.042, 10, 8), mSkin, 0.192, -0.005, 0, 0.55, 0.85, 0.6);
    // 볼터치
    addMesh(head, new THREE.SphereGeometry(0.034, 8, 6), mBlush, -0.118, -0.062, -0.163, 1.15, 0.62, 0.35);
    addMesh(head, new THREE.SphereGeometry(0.034, 8, 6), mBlush, 0.118, -0.062, -0.163, 1.15, 0.62, 0.35);
    // 큰 만화 눈: 흰자 + 검은 동공 + 흰 하이라이트 점 2개
    for (var sd = -1; sd <= 1; sd += 2) {
      var ex = sd * 0.074, ey = 0.012, ez = -0.168;
      addMesh(head, new THREE.SphereGeometry(0.044, 12, 10), mEyeWhite, ex, ey, ez + 0.008, 1, 1.06, 0.6);
      addMesh(head, new THREE.SphereGeometry(0.034, 12, 10), mEyeDark, ex, ey - 0.004, ez - 0.02, 1, 1.05, 0.62);
      var h1 = addMesh(head, new THREE.SphereGeometry(0.014, 8, 6), mShine, ex - sd * 0.012, ey + 0.014, ez - 0.045, 1, 1, 0.6); h1.name = 'owner-eye-catchlight';
      var h2 = addMesh(head, new THREE.SphereGeometry(0.007, 6, 5), mShine, ex + sd * 0.013, ey - 0.014, ez - 0.045, 1, 1, 0.6); h2.name = 'owner-eye-catchlight';
    }
    // 코(작고 둥근)
    addMesh(head, new THREE.SphereGeometry(0.02, 8, 6), toonMat('#e7a98c'), 0, -0.03, -0.19, 1, 0.9, 0.9);
    // 입(작은 미소)
    addMesh(head, new THREE.CapsuleGeometry(0.007, 0.045, 2, 6), mEyeDark, 0, -0.082, -0.178, 1, 1, 0.6, 0, 0, PI / 2);

    if (pal.longHair) {
      // 여성: 포니테일 + 앞머리 + 머리끈 리본
      addMesh(head, new THREE.SphereGeometry(0.212, 16, 12), mHair, 0, 0.055, 0.022, 1.0, 0.86, 1.0);
      addMesh(head, new THREE.SphereGeometry(0.11, 12, 10), mHair, 0, -0.075, 0.185, 1.0, 1.5, 0.9);
      addMesh(head, new THREE.CapsuleGeometry(0.062, 0.2, 4, 10), mHair, 0, -0.24, 0.175, 1, 1, 1, 0.18, 0, 0);
      for (var lk = -1; lk <= 1; lk += 2) addMesh(head, new THREE.CapsuleGeometry(0.045, 0.15, 4, 8), mHair, lk * 0.165, -0.075, -0.02, 1, 1, 0.8);
      addMesh(head, new THREE.TorusGeometry(0.045, 0.02, 6, 12), mAccent, 0, 0.02, 0.16, 1, 1, 1, 0.4, 0, 0);
      addMesh(head, new THREE.SphereGeometry(0.04, 8, 6), mAccent, -0.05, 0.02, 0.17, 1.25, 0.7, 0.5);
      addMesh(head, new THREE.SphereGeometry(0.04, 8, 6), mAccent, 0.05, 0.02, 0.17, 1.25, 0.7, 0.5);
    } else {
      // 남성: 캡 모자
      addMesh(head, new THREE.SphereGeometry(0.208, 16, 12, 0, PI * 2, 0, PI * 0.56), mAccent, 0, 0.045, 0.005);
      addMesh(head, new THREE.SphereGeometry(0.21, 14, 10), mHair, 0, 0.02, 0.035, 1.0, 0.7, 0.95);
      addMesh(head, new THREE.CapsuleGeometry(0.1, 0.12, 4, 10), mAccent, 0, 0.048, -0.185, 1.0, 0.22, 0.72, 0, 0, PI / 2);
    }

    // 팔: 짧고 둥근 캡슐
    function makeArm(side) {
      var sh = new THREE.Group(); sh.position.set(side * 0.245, 1.205, 0); root.add(sh);
      addMesh(sh, new THREE.CapsuleGeometry(0.062, 0.16, 4, 10), mJacket, 0, -0.1, 0);
      var el = new THREE.Group(); el.position.set(0, -0.21, 0); sh.add(el);
      addMesh(el, new THREE.CapsuleGeometry(0.054, 0.14, 4, 10), mJacket, 0, -0.075, 0);
      addMesh(el, new THREE.SphereGeometry(0.064, 10, 8), mSkin, 0, -0.185, 0, 0.92, 1.05, 0.9);
      return { sh: sh, el: el };
    }
    var armL = makeArm(-1), armR = makeArm(1);

    // 주인용 우산 (비 + 우산 장착 시에만 표시)
    var umb = new THREE.Group();
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.02, 8), stdMat('#3b4252', { roughness: 0.4, metalness: 0.5 }));
    pole.position.y = 0.51; umb.add(pole);
    var canopy = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.24, 16), toonMat('#4a8ff0'));
    canopy.position.y = 1.04; umb.add(canopy);
    var tip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), stdMat('#ffd166', { roughness: 0.4, metalness: 0.4 }));
    tip.position.y = 1.2; umb.add(tip);
    var handle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 6, 12, PI), stdMat('#f0a53a'));
    handle.position.set(0, 0.02, 0); handle.rotation.x = PI / 2; umb.add(handle);
    umb.position.set(0.34, 0.98, -0.22);
    umb.visible = false;
    root.add(umb);

    function update(phase, amp, o) {
      o = o || {};
      var sw = 0.56 * amp;
      legL.hip.rotation.x = Math.sin(phase) * sw;
      legR.hip.rotation.x = Math.sin(phase + PI) * sw;
      legL.knee.rotation.x = -0.06 - Math.max(0, -Math.sin(phase)) * 0.85 * amp;
      legR.knee.rotation.x = -0.06 - Math.max(0, -Math.sin(phase + PI)) * 0.85 * amp;
      var aL = o.armL !== undefined ? o.armL : 0.04, aR = o.armR !== undefined ? o.armR : 0.04;
      var eL = o.elbowL !== undefined ? o.elbowL : 0.22, eR = o.elbowR !== undefined ? o.elbowR : 0.22;
      var swL = o.swingL === undefined ? 1 : o.swingL, swR = o.swingR === undefined ? 1 : o.swingR;
      armL.sh.rotation.x = aL - Math.sin(phase + PI) * 0.42 * amp * swL;
      armR.sh.rotation.x = aR - Math.sin(phase) * 0.42 * amp * swR;
      armL.el.rotation.x = eL; armR.el.rotation.x = eR;
      head.position.y = 1.46 + Math.abs(Math.sin(phase)) * 0.012 * amp;
      head.rotation.z = Math.sin(phase) * 0.02 * amp;
    }

    return { group: root, head: head, hs: hs, umbrella: umb, gender: pal === OWNER_PALETTES.female ? 'female' : 'male', palette: pal, update: update, external: false };
  }

  /* 외부 .glb 교체 훅: window.V7_MODELS.character[gender] 가 있으면 우선 사용 */
  function loadCharacterModel(gender, opts) {
    opts = opts || {};
    var g = gender === 'female' ? 'female' : 'male';
    var reg = root.V7_MODELS && root.V7_MODELS.character;
    if (reg && reg[g]) {
      var ext = reg[g];
      if (typeof ext === 'function') ext = ext(opts);
      if (ext && ext.isObject3D) {
        var pal = ownerPalette(g);
        var ua = ext.userData && ext.userData.v7api;
        return {
          group: ext, head: ext.getObjectByName ? (ext.getObjectByName('Head') || ext) : ext, hs: pal.height / 1.74,
          umbrella: null, gender: g, palette: pal, external: true, glb: !!ua, glbApi: ua || null,
          update: function (phase, amp, o, dt, S) { if (ua && ua.update) ua.update(phase, amp, o, dt, S); }
        };
      }
    }
    return buildDefaultOwner(g);
  }

  function buildOwner(gender) {
    if (C.owner && C.owner.group) C.rootGroup.remove(C.owner.group);
    var built = loadCharacterModel(gender);
    C.rootGroup.add(built.group);
    C.owner = built;
    C.ownerGender = built.gender;
    return C.owner;
  }

  function setOwnerGender(gender) {
    var g = gender === 'female' ? 'female' : 'male';
    if (C.owner && C.ownerGender === g) return;
    buildOwner(g);
    rebuildLeash();
  }

  // ------------------------------------------------------------------ 강아지 모델 (V7_BREEDS_20 + .glb 훅)
  function loadDogModel(breedId, opts) {
    opts = opts || {};
    var V7B = root.V7_BREEDS_20;
    if (!V7B || !V7B.loadDogModel) throw new Error('V7_BREEDS_20 not loaded');
    return V7B.loadDogModel(breedId, Object.assign({ THREE: C.THREE }, opts));
  }

  function buildDogModel(dog) {
    var THREE = C.THREE;
    var V7B = root.V7_BREEDS_20;
    var breedId = V7B.normalizeId(dog.breed);
    if (!V7B.get(breedId)) breedId = V7B.ids()[0];
    var sc = sexScale(dog.sex);
    var api = loadDogModel(breedId, { scaleMul: sc });
    var g = api.group;
    var m = api.metrics || null;
    var s = m ? m.s : (api.breed ? api.breed.scale * sc : 1);
    var headR = m ? m.headR : 0.1, headY = m ? m.headY : 0.45, headZ = m ? m.headZ : -0.27;
    var collarY = m ? m.collarY : 0.38, collarZ = m ? m.collarZ : -0.2;

    // 암/수 표식: 암컷은 리본, 수컷은 반다나
    var markMat = stdMat(dog.sex === 'female' ? '#ff7fa8' : '#3f8ee0', { roughness: 0.55 });
    if (!api.external) {
      if (dog.sex === 'female') {
        var d1 = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.32, 8, 6), markMat);
        d1.scale.set(1.25, 0.78, 0.5); d1.position.set(headR * 0.72, headY + headR * 0.94, headZ + headR * 0.12); g.add(d1);
        var d2 = d1.clone(); d2.position.x = headR * 0.14; g.add(d2);
        var knot = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.14, 8, 6), stdMat('#ffe08a'));
        knot.position.set(headR * 0.43, headY + headR * 0.94, headZ + headR * 0.14); g.add(knot);
      } else {
        var bandana = new THREE.Mesh(new THREE.ConeGeometry(headR * 0.62, headR * 0.72, 4), markMat);
        bandana.rotation.x = Math.PI; bandana.scale.set(1, 1, 0.42);
        bandana.position.set(0, collarY - headR * 0.42, collarZ - headR * 0.28); g.add(bandana);
      }
    }

    var sweater = null, raincoat = null;
    if (!api.external) {
      var mm = api.metrics;
      // 니트 의류(스웨터) — 견종 체형에 맞춘 캡슐
      sweater = new THREE.Mesh(new THREE.CapsuleGeometry(mm.bodyR * 1.08, mm.bodyLenC * 0.82, 4, 12), toonMat('#f2a65a', { roughness: 0.92 }));
      sweater.rotation.x = Math.PI / 2; sweater.position.set(0, mm.bodyY, 0.008 * s); sweater.visible = false; g.add(sweater);
      // 강아지 비옷(쉘 + 후드)
      raincoat = new THREE.Group();
      var shell = new THREE.Mesh(new THREE.CapsuleGeometry(mm.bodyR * 1.16, mm.bodyLenC * 0.92, 4, 12), toonMat('#ffd23f'));
      shell.rotation.x = Math.PI / 2; shell.position.set(0, mm.bodyY, 0.008 * s); raincoat.add(shell);
      var hood = new THREE.Mesh(new THREE.SphereGeometry(headR * 1.14, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), toonMat('#ffd23f'));
      hood.position.set(0, headY + headR * 0.10, headZ + headR * 0.10); hood.rotation.x = -0.22; raincoat.add(hood);
      raincoat.visible = false; g.add(raincoat);
    }

    return {
      id: dog.id, breed: breedId, sex: dog.sex, key: breedId + '|' + dog.sex + '|' + sc,
      api: api, group: g, s: s, sweater: sweater, raincoat: raincoat, markMat: markMat, external: !!api.external
    };
  }

  function sync(state) {
    if (!C.attached || !state) return;
    var THREE = C.THREE;
    if (!C.owner || C.ownerGender !== (state.owner && state.owner.gender === 'female' ? 'female' : 'male')) setOwnerGender(state.owner && state.owner.gender);

    var seen = {};
    for (var i = 0; i < state.dogs.length; i++) {
      var dog = state.dogs[i]; seen[dog.id] = true;
      var breedKey = (root.V7_BREEDS_20 ? root.V7_BREEDS_20.normalizeId(dog.breed) : dog.breed) + '|' + dog.sex + '|' + sexScale(dog.sex);
      var m = C.dogModels[dog.id];
      if (m && m.key !== breedKey) {
        C.rootGroup.remove(m.group); delete C.dogModels[dog.id]; m = null;
      }
      if (!m) { m = buildDogModel(dog); C.dogModels[dog.id] = m; C.rootGroup.add(m.group); }
    }
    for (var id in C.dogModels) {
      if (!seen[id]) { C.rootGroup.remove(C.dogModels[id].group); delete C.dogModels[id]; }
    }

    var eq = state.equipped || {};
    var sweaterOn = eq.outfit === 'sweater', raincoatOn = eq.raincoat === 'raincoat';
    for (var did in C.dogModels) {
      var dm = C.dogModels[did];
      if (dm.sweater) dm.sweater.visible = sweaterOn;
      if (dm.raincoat) dm.raincoat.visible = raincoatOn;
    }

    // 배치: 대표견 오른쪽 앞, 동행견 뒤쪽
    var lead = C.dogModels[state.activeDogId];
    if (lead) {
      var ls = lead.s;
      lead.group.position.set(0.5 + 0.24 * ls, 0, -0.16 - 0.24 * ls);
      lead.group.rotation.y = 0;
    }
    var offsets = [[-0.66, 0.46], [1.04, 0.66], [-1.02, 0.92]];
    var compIdx = 0;
    (state.companionIds || []).forEach(function (cid) {
      var cm = C.dogModels[cid]; if (!cm) return;
      var o = offsets[compIdx % offsets.length]; compIdx++;
      cm.group.position.set(o[0], 0, o[1]); cm.group.rotation.y = 0;
    });
    C._leadDogId = state.activeDogId;
    rebuildLeash();
    syncPoops(state.poops || []);
  }

  function rebuildLeash() {
    if (!C.attached || !C.owner) return;
    var THREE = C.THREE;
    if (C.leash) { C.rootGroup.remove(C.leash); C.leash = null; }
    var lead = C._leadDogId ? C.dogModels[C._leadDogId] : null;
    if (!lead) { C.leashKey = ''; return; }
    var key = lead.id + '|' + lead.key;
    if (C.leashKey === key && C.leash) return;
    C.leashKey = key;
    var hs = C.owner.hs || 1;
    var hand = new THREE.Vector3(0.27 * hs, 0.9 * hs, -0.44 * hs);
    var col = lead.api.collarWorldLocal || [0, 0.4, -0.3];
    var sc = lead.s / (lead.api.breed ? lead.api.breed.scale : 1); // 성별 스케일 보정
    var lp = lead.group.position;
    var target = new THREE.Vector3(lp.x + col[0] * sc, col[1] * sc, lp.z + col[2] * sc);
    var mid = hand.clone().add(target).multiplyScalar(0.5); mid.y -= 0.12;
    var curve = new THREE.QuadraticBezierCurve3(hand, mid, target);
    var mat = stdMat('#d63a2f', { roughness: 0.6, metalness: 0 });
    var mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.014, 5, false), mat);
    C.rootGroup.add(mesh);
    C.leash = mesh;
  }

  // ------------------------------------------------------------------ 배변 / 미니 산책 스팟
  function buildPoopMesh() {
    var THREE = C.THREE;
    var g = new THREE.Group();
    var mat = toonMat('#7a4d2c');
    var parts = [[0, 0.07, 0, 0.085], [0.03, 0.15, 0.01, 0.065], [0.01, 0.21, -0.01, 0.045]];
    parts.forEach(function (p) {
      var m = new THREE.Mesh(new THREE.SphereGeometry(p[3], 10, 8), mat);
      m.position.set(p[0], p[1], p[2]); m.scale.set(1, 0.85, 1); g.add(m);
    });
    var ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd166'), transparent: true, opacity: 0.85, depthWrite: false });
    var ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.03, 6, 20), ringMat);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.03; g.add(ring);
    g.userData.ring = ring;
    return g;
  }

  function syncPoops(poops) {
    var seen = {};
    for (var i = 0; i < poops.length; i++) {
      var p = poops[i]; seen[p.id] = true;
      var g = C.poopMeshes[p.id];
      if (!g) {
        g = buildPoopMesh(); g.position.set(p.x, 0.01, p.z);
        g.rotation.y = (p.id.length * 1.7) % 6.28;
        C.poopLayer.add(g); C.poopMeshes[p.id] = g;
      }
    }
    for (var id in C.poopMeshes) {
      if (!seen[id]) { C.poopLayer.remove(C.poopMeshes[id]); delete C.poopMeshes[id]; }
    }
  }

  function makePawSprite() {
    var THREE = C.THREE;
    if (typeof document === 'undefined') return new THREE.Sprite();
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var x = c.getContext('2d');
    x.fillStyle = 'rgba(20,28,44,0.85)'; x.beginPath(); x.arc(64, 64, 56, 0, 6.283); x.fill();
    x.lineWidth = 7; x.strokeStyle = '#ffd166'; x.stroke();
    x.font = '64px Pretendard, "Apple SD Gothic Neo", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#ffe6ad'; x.fillText('🐾', 64, 68);
    var tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(2.4, 2.4, 1);
    return sp;
  }

  function buildSpotGroup() {
    var THREE = C.THREE;
    var g = new THREE.Group();
    var ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd166'), transparent: true, opacity: 0.95, depthWrite: false });
    var ring = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.13, 8, 40), ringMat);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.14; g.add(ring);
    var beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd166'), transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    var beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.5, 18, 12, 1, true), beamMat);
    beam.position.y = 9; g.add(beam);
    var paw = makePawSprite(); paw.position.y = 3.2; g.add(paw);
    g.userData.ring = ring; g.userData.paw = paw;
    return g;
  }

  function setSpot(spot) {
    if (!C.attached) return;
    if (!C.spotGroup) { C.spotGroup = buildSpotGroup(); C.scene.add(C.spotGroup); }
    if (!spot) { C.spotGroup.visible = false; C.spotData = null; return; }
    if (C.spotData && C.spotData.x === spot.x && C.spotData.z === spot.z) { C.spotGroup.visible = true; return; }
    C.spotData = spot; C.spotGroup.visible = true; C.spotGroup.position.set(spot.x, 0, spot.z);
  }

  // ------------------------------------------------------------------ 프레임 업데이트
  function update(dt, S, state) {
    if (!C.attached) return;
    C._leadDogId = state ? state.activeDogId : C._leadDogId;
    if (!C.rootGroup.visible) return;
    C.rootGroup.position.set(S.x, S.y || 0, S.z);
    C.rootGroup.rotation.y = -S.yaw;
    var phase = (S.walkPhase || 0) * 3.05;
    var amp = clamp(Math.abs(S.speed || 0) / 1.4, 0, 1);
    var rainNow = !!(state && state.env && state.env.weather === 'rain');
    var umbrellaOn = !!(state && state.equipped && state.equipped.umbrella === 'umbrella' && rainNow);
    if (C.owner) {
      if (C.owner.umbrella) C.owner.umbrella.visible = umbrellaOn;
      C.owner.update(phase, amp, umbrellaOn
        ? { armL: 0.04, elbowL: 0.25, swingL: 1.0, armR: -1.18, elbowR: -0.55, swingR: 0 }
        : { armL: 0.04, elbowL: 0.25, swingL: 1.0, armR: 0.56, elbowR: 0.58, swingR: 0.10 }, dt, S);
    }
    if (state) {
      var ids = [state.activeDogId].concat(state.companionIds || []);
      for (var i = 0; i < ids.length; i++) {
        var m = C.dogModels[ids[i]]; if (!m) continue;
        m.group.visible = true;
        if (m.api.update) m.api.update(dt, S, phase * 0.92 + i * 1.15, amp * (i === 0 ? 1 : 0.94));
      }
      for (var did in C.dogModels) {
        if (ids.indexOf(did) < 0) C.dogModels[did].group.visible = false;
      }
      syncPoops(state.poops || []);
    }
    for (var pid in C.poopMeshes) {
      var pg = C.poopMeshes[pid]; if (pg.userData.ring) pg.userData.ring.rotation.z += dt * 0.8;
    }
    if (C.spotGroup && C.spotGroup.visible) {
      C.spotGroup.userData.ring.rotation.z += dt * 1.1;
      C.spotGroup.userData.paw.position.y = 3.2 + Math.sin((S.walkPhase || 0) * 0.8) * 0.25;
    }
  }

  function setVisible(v) { if (C.rootGroup) C.rootGroup.visible = !!v; }
  function isAttached() { return C.attached; }

  root.V6Characters = {
    attach: attach, sync: sync, update: update, setVisible: setVisible, isAttached: isAttached,
    setOwnerGender: setOwnerGender, setSpot: setSpot,
    ownerPalette: ownerPalette, sexScale: sexScale,
    loadDogModel: loadDogModel, loadCharacterModel: loadCharacterModel,
    state: C
  };
  root.V7Characters = root.V6Characters;
})(typeof window !== 'undefined' ? window : globalThis);
