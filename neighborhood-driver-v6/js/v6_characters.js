/* ==========================================================================
 * 우리동네 강아지 산책 v6 — v6_characters.js
 *  · 주인 캐릭터(남/여): 외형 팔레트·헤어·우산 연출, 실시간 3D 교체
 *  · 다견 모델: v5 Vehicles.buildDog(4견종) 재사용 + 암/수 구분(체형·리본/반다나)
 *  · 장착 장비 3D 반영: 니트 의류(스웨터)·강아지 비옷·주인용 우산(비 올 때)
 *  · 동행 산책 배치(대표견 + 동행견), 목줄, 배변 메시, 미니 체크포인트 링
 *  · v5 walk 모델은 호출부(v6_ui.js)에서 숨기고 이 그룹으로 대체한다.
 * ========================================================================== */
(function (root) {
  'use strict';

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  var OWNER_PALETTES = {
    male: { height: 1.78, jacket: '#3d6fc4', pants: '#26324a', shoes: '#f1efe9', skin: '#efc29d', hair: '#22160e', longHair: false, accent: '#2c7f8c' },
    female: { height: 1.68, jacket: '#e2677f', pants: '#3b3558', shoes: '#f6f2ee', skin: '#f3cba8', hair: '#2a1712', longHair: true, accent: '#ffd166' }
  };

  var C = {
    THREE: null, scene: null, car: null, Veh: null, kit: null,
    rootGroup: null, owner: null, ownerGender: null,
    dogModels: {}, leashKey: '', leash: null,
    poopMeshes: {}, spotGroup: null, spotData: null, attached: false, tbl: null
  };

  function ownerPalette(gender) { return OWNER_PALETTES[gender === 'female' ? 'female' : 'male']; }
  function sexScale(sex) { return sex === 'female' ? 0.94 : 1.05; }

  function attach(hooks) {
    var THREE = hooks.THREE;
    C.THREE = THREE; C.scene = hooks.scene; C.car = hooks.car; C.Veh = root.Vehicles;
    C.kit = C.Veh.createKit(null);
    C.rootGroup = new THREE.Group(); C.rootGroup.name = 'v6-characters'; C.rootGroup.visible = false;
    C.scene.add(C.rootGroup);
    C.poopLayer = new THREE.Group(); C.poopLayer.name = 'v6-poops'; C.scene.add(C.poopLayer);
    C.attached = true;
  }

  function stdMat(color, opt) {
    return new C.THREE.MeshStandardMaterial(Object.assign({ color: new C.THREE.Color(color), roughness: 0.7, metalness: 0.05 }, opt || {}));
  }

  // ------------------------------------------------------------------ 주인 캐릭터
  function buildOwner(gender) {
    var THREE = C.THREE;
    if (C.owner && C.owner.group) C.rootGroup.remove(C.owner.group);
    var pal = ownerPalette(gender);
    var human = C.Veh.buildHuman(C.kit, {
      height: pal.height, jacket: pal.jacket, pants: pal.pants, shoes: pal.shoes, skin: pal.skin, hair: pal.hair
    });
    var head = human.head;
    if (pal.longHair) {
      var hairM = stdMat(pal.hair, { roughness: 0.85 });
      var back = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 10), hairM);
      back.position.set(0, -0.075, 0.075); back.scale.set(1.02, 1.5, 0.74); head.add(back);
      for (var sd = -1; sd <= 1; sd += 2) {
        var lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.24, 4, 8), hairM);
        lock.position.set(sd * 0.146, -0.105, 0.02); lock.rotation.z = sd * 0.06; head.add(lock);
      }
      var tieM = stdMat(pal.accent, { roughness: 0.5 });
      var tie = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), tieM);
      tie.position.set(0.13, 0.085, 0.115); tie.scale.set(1.5, 0.7, 0.55); head.add(tie);
    } else {
      var capM = stdMat(pal.accent, { roughness: 0.7 });
      var cap = new THREE.Mesh(new THREE.SphereGeometry(0.162, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), capM);
      cap.position.set(0, 0.045, 0.005); head.add(cap);
      var brim = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.022, 0.15), capM);
      brim.position.set(0, 0.055, -0.175); head.add(brim);
    }
    C.rootGroup.add(human.group);

    // 주인용 우산 (비 + 우산 장착 시에만 표시)
    var umb = new THREE.Group();
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.08, 8), stdMat('#3b4252', { roughness: 0.4, metalness: 0.5 }));
    pole.position.y = 0.54; umb.add(pole);
    var canopy = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.24, 16), stdMat('#2f6fed', { roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide }));
    canopy.position.y = 1.1; umb.add(canopy);
    var tip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), stdMat('#ffd166', { roughness: 0.4, metalness: 0.4 }));
    tip.position.y = 1.26; umb.add(tip);
    var handle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 6, 12, Math.PI), stdMat('#f0a53a'));
    handle.position.set(0, 0.02, 0); handle.rotation.x = Math.PI / 2; umb.add(handle);
    umb.position.set(0.36, 1.02, -0.24);
    umb.visible = false;
    human.group.add(umb);

    C.owner = { group: human.group, human: human, umbrella: umb, gender: pal === OWNER_PALETTES.female ? 'female' : 'male', palette: pal };
    C.ownerGender = C.owner.gender;
    return C.owner;
  }

  function setOwnerGender(gender) {
    var g = gender === 'female' ? 'female' : 'male';
    if (C.owner && C.ownerGender === g) return;
    buildOwner(g);
    rebuildLeash();
  }

  // ------------------------------------------------------------------ 강아지 모델
  function buildDogModel(dog) {
    var THREE = C.THREE;
    var Veh = C.Veh;
    var breedId = Veh.DOG_SPECS[dog.breed] ? dog.breed : 'shiba';
    var spec = Veh.DOG_SPECS[breedId];
    var api = Veh.buildDog(C.kit, breedId);
    var g = api.group;
    var sc = sexScale(dog.sex);
    g.scale.setScalar(sc);
    var s = spec.s;
    var headR = 0.095 * s, headY = 0.441 * s, headZ = -0.268 * s;
    var collarY = headY - headR * 0.82, collarZ = headZ + headR * 0.92;

    // 암/수 표식: 암컷은 리본, 수컷은 반다나
    var markMat = stdMat(dog.sex === 'female' ? '#ff7fa8' : '#3f8ee0', { roughness: 0.55 });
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

    // 니트 의류(스웨터)
    var sweater = new THREE.Mesh(new THREE.CapsuleGeometry(0.134 * s, 0.20 * s, 4, 12), stdMat('#e8a45c', { roughness: 0.92, metalness: 0 }));
    sweater.rotation.x = Math.PI / 2; sweater.position.set(0, 0.344 * s, 0.012 * s); sweater.visible = false; g.add(sweater);

    // 강아지 비옷(쉘 + 후드)
    var raincoat = new THREE.Group();
    var shell = new THREE.Mesh(new THREE.CapsuleGeometry(0.146 * s, 0.22 * s, 4, 12), stdMat('#ffd23f', { roughness: 0.5, metalness: 0.05 }));
    shell.rotation.x = Math.PI / 2; shell.position.set(0, 0.344 * s, 0.012 * s); raincoat.add(shell);
    var hood = new THREE.Mesh(new THREE.SphereGeometry(0.112 * s, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), stdMat('#ffd23f', { roughness: 0.5 }));
    hood.position.set(0, headY + headR * 0.10, headZ + headR * 0.10); hood.rotation.x = -0.22; raincoat.add(hood);
    raincoat.visible = false; g.add(raincoat);

    return {
      id: dog.id, breed: breedId, sex: dog.sex, key: breedId + '|' + dog.sex,
      api: api, group: g, spec: spec, s: s, sweater: sweater, raincoat: raincoat, markMat: markMat
    };
  }

  function sync(state) {
    if (!C.attached || !state) return;
    var THREE = C.THREE;
    if (!C.owner || C.ownerGender !== (state.owner && state.owner.gender === 'female' ? 'female' : 'male')) setOwnerGender(state.owner && state.owner.gender);

    var seen = {};
    for (var i = 0; i < state.dogs.length; i++) {
      var dog = state.dogs[i]; seen[dog.id] = true;
      var m = C.dogModels[dog.id];
      if (m && m.key !== (dog.breed + '|' + dog.sex)) {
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
      dm.sweater.visible = sweaterOn; dm.raincoat.visible = raincoatOn;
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
    // 대표견은 state에서 알 수 없으므로 호출부가 마지막 sync의 대표견을 넘겨준다
    var lead = C._leadDogId ? C.dogModels[C._leadDogId] : null;
    if (!lead) { C.leashKey = ''; return; }
    var key = lead.id + '|' + lead.key;
    if (C.leashKey === key && C.leash) return;
    C.leashKey = key;
    var hs = C.owner.human.hs || 1;
    var hand = new THREE.Vector3(0.27 * hs, 0.99 * hs, -0.48 * hs);
    var col = lead.api.collarWorldLocal || [0, 0.4, -0.3];
    var sc = sexScale(lead.sex);
    var lp = lead.group.position;
    var target = new THREE.Vector3(lp.x + col[0] * sc, col[1] * sc, lp.z + col[2] * sc);
    var mid = hand.clone().add(target).multiplyScalar(0.5); mid.y -= 0.14;
    var curve = new THREE.QuadraticBezierCurve3(hand, mid, target);
    var mat = stdMat('#d63a2f', { roughness: 0.6, metalness: 0 });
    var mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.014, 5, false), mat);
    C.rootGroup.add(mesh);
    C.leash = mesh;
  }

  // ------------------------------------------------------------------ 배변 / 미니 체크포인트
  function buildPoopMesh() {
    var THREE = C.THREE;
    var g = new THREE.Group();
    var mat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#6b4326'), roughness: 0.95 });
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
    C.rootGroup.position.set(S.x, 0, S.z);
    C.rootGroup.rotation.y = -S.yaw;
    var phase = (S.wheelSpin || 0) * 3.05;
    var amp = clamp(Math.abs(S.vF || 0) / 1.3, 0, 1);
    var rainNow = !!(state && state.env && state.env.weather === 'rain');
    var umbrellaOn = !!(state && state.equipped && state.equipped.umbrella === 'umbrella' && rainNow);
    if (C.owner) {
      if (C.owner.umbrella) C.owner.umbrella.visible = umbrellaOn;
      C.owner.human.update(phase, amp, umbrellaOn
        ? { armL: 0.04, elbowL: 0.25, swingL: 1.0, armR: -1.18, elbowR: -0.55, swingR: 0 }
        : { armL: 0.04, elbowL: 0.25, swingL: 1.0, armR: 0.56, elbowR: 0.58, swingR: 0.10 });
    }
    if (state) {
      var ids = [state.activeDogId].concat(state.companionIds || []);
      for (var i = 0; i < ids.length; i++) {
        var m = C.dogModels[ids[i]]; if (!m) continue;
        m.group.visible = true;
        m.api.update(dt, S, phase * 1.22 + i * 1.15, amp * (i === 0 ? 1 : 0.94));
      }
      for (var did in C.dogModels) {
        if (ids.indexOf(did) < 0) C.dogModels[did].group.visible = false;
      }
    }
    for (var pid in C.poopMeshes) {
      var pg = C.poopMeshes[pid]; if (pg.userData.ring) pg.userData.ring.rotation.z += dt * 0.8;
    }
    if (C.spotGroup && C.spotGroup.visible) {
      C.spotGroup.userData.ring.rotation.z += dt * 1.1;
      C.spotGroup.userData.paw.position.y = 3.2 + Math.sin((S.wheelSpin || 0) * 0.8) * 0.25;
    }
  }

  function setVisible(v) { if (C.rootGroup) C.rootGroup.visible = !!v; }
  function isAttached() { return C.attached; }

  root.V6Characters = {
    attach: attach, sync: sync, update: update, setVisible: setVisible, isAttached: isAttached,
    setOwnerGender: setOwnerGender, setSpot: setSpot,
    ownerPalette: ownerPalette, sexScale: sexScale,
    state: C
  };
})(typeof window !== 'undefined' ? window : globalThis);
