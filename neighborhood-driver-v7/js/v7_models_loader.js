/* ==========================================================================
 * 멍멍골목 v7 — js/v7_models_loader.js (실제 3D .glb 모델 실착 로더)
 *  · 로컬 동봉 GLB만 사용 (외부 CDN 0건):
 *      강아지 5종 — shiba(Quaternius CC0) · spitz←husky GLB(Quaternius CC0) ·
 *                   golden_retriever(Google Data Arts CC BY 3.0) ·
 *                   welsh_corgi(madtrollstudio CC BY 3.0) · beagle(Poly by Google CC BY 3.0)
 *      주인 — Kenney Animated Characters(CC0) idle/walk/run/jump 4클립을 한 리그로 크로스페이드
 *  · Box3 자동 높이 정규화(주인 1.66~1.76m · 강아지 0.36~0.60m) + 바닥 y=0 접지 + 전방(-Z) 정렬
 *  · THREE.AnimationMixer: 대기 Idle / 걷기 Walk / 뛰기 Gallop(Run) / 간식 Eating 자동 크로스페이드
 *    (골든리트리버 모프 클립 goldenRetreiver_runA: 이동 시 재생·대기 시 정지, 코기·비글 정적: 코드 보빙)
 *  · window.V7_MODELS = { ready, status, dog:{breedId:factory}, character:{male,female}, triggerEat, hasDog, hasHuman }
 *    → v7_breeds_20.loadDogModel / v6_characters.loadCharacterModel 의 외부 모델 훅이 그대로 사용.
 *    GLB 로드 실패(404 등) 시 해당 견종/주인은 기존 프로시저럴 3D 모델로 자동 폴백.
 *  · 크레딧: ATTRIBUTION.md / CREDITS.md — CC BY 3.0 3종 표기 필수.
 * ========================================================================== */
(function (root) {
  'use strict';

  var THREE = root.THREE;
  var STATUS = { ready: false, loading: false, dogs: {}, humans: {}, errors: [], credits: 0 };

  var DOG_DEFS = {
    shiba: {
      url: 'assets/models/dogs/dog_shiba_quaternius_cc0.glb', h: 0.52, kind: 'quaternius', yawFix: Math.PI,
      credit: 'Shiba Inu © Quaternius (CC0)', title: '시바견 3D GLB (12클립)'
    },
    spitz: {
      url: 'assets/models/dogs/dog_husky_quaternius_cc0.glb', h: 0.55, kind: 'quaternius', yawFix: Math.PI,
      credit: 'Husky © Quaternius (CC0)', title: '스피츠 — 허스키 GLB (12클립)'
    },
    golden_retriever: {
      url: 'assets/models/dogs/dog_golden_retriever_google-data-arts_ccby3.glb', h: 0.60, kind: 'golden', yawFix: Math.PI,
      credit: 'Golden Retriever © Google Data Arts Team, via Poly Pizza (CC BY 3.0)', title: '골든리트리버 3D GLB (모프 달리기)'
    },
    welsh_corgi: {
      url: 'assets/models/dogs/dog_corgi_madtrollstudio_ccby3.glb', h: 0.36, kind: 'static', yawFix: Math.PI,
      credit: 'Corgi © madtrollstudio, via Poly Pizza (CC BY 3.0)', title: '웰시코기 3D GLB (정적)'
    },
    beagle: {
      url: 'assets/models/dogs/dog_beagle_poly-by-google_ccby3.glb', h: 0.42, kind: 'static', yawFix: Math.PI,
      credit: 'Beagle © Poly by Google, via Poly Pizza (CC BY 3.0)', title: '비글 3D GLB (정적)'
    }
  };

  var HUMAN_FILES = {
    idle: 'assets/models/humans/human_kenney_anim_idle_cc0.glb',
    walk: 'assets/models/humans/human_kenney_anim_walk_cc0.glb',
    run: 'assets/models/humans/human_kenney_anim_run_cc0.glb',
    jump: 'assets/models/humans/human_kenney_anim_jump_cc0.glb'
  };
  var HUMAN_HEIGHT = { male: 1.76, female: 1.66 };
  var HUMAN_TINT = { male: new THREE.Color(0.80, 0.88, 1.0), female: new THREE.Color(1.0, 0.80, 0.86) };

  var TPL = { dogs: {}, humanScene: null, humanClips: {} };

  function cloneSkinned(obj) {
    if (THREE.SkeletonUtils && THREE.SkeletonUtils.clone) return THREE.SkeletonUtils.clone(obj);
    return obj.clone(true);
  }
  function splitName(n) { return String(n || '').split('|').pop(); }

  /* ---------- 높이 정규화 + 바닥 접지 + 중앙 정렬 ---------- */
  function normalizeGroup(model, targetH, yawFix, scaleMul) {
    var rootGroup = new THREE.Group();
    var norm = new THREE.Group(); rootGroup.add(norm);
    var yawG = new THREE.Group(); yawG.rotation.y = yawFix || 0; norm.add(yawG);
    yawG.add(model);
    rootGroup.updateMatrixWorld(true);
    var box = new THREE.Box3().setFromObject(model);
    var size = box.getSize(new THREE.Vector3());
    var s = targetH / Math.max(1e-4, size.y) * (scaleMul || 1);
    norm.scale.setScalar(s);
    // 바닥(y=0) 접지 + 중심 정렬 (yawG 로컬 기준)
    yawG.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    rootGroup.updateMatrixWorld(true);
    var box2 = new THREE.Box3().setFromObject(rootGroup);
    return { rootGroup: rootGroup, norm: norm, yawG: yawG, model: model, scale: s, box: box2, size: box2.getSize(new THREE.Vector3()) };
  }

  function prepMaterials(model, opts) {
    opts = opts || {};
    model.traverse(function (o) {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = false;
      o.frustumCulled = false;
      if (opts.cloneMaterial && o.material) o.material = o.material.clone();
      if (opts.tint && o.material) { o.material.color = opts.tint.clone(); }
      if (o.material && o.material.isMeshStandardMaterial) {
        if (o.material.roughness == null) o.material.roughness = 0.82;
      }
    });
  }

  /* ---------- 강아지 1마리 인스턴스 ---------- */
  function makeDogInstance(breedId, opts) {
    var def = DOG_DEFS[breedId]; var tpl = TPL.dogs[breedId];
    if (!def || !tpl) return null;
    opts = opts || {};
    var model = cloneSkinned(tpl.scene);
    prepMaterials(model);
    var G = normalizeGroup(model, def.h, def.yawFix, opts.scaleMul || 1);

    var mixer = new THREE.AnimationMixer(model);
    var actions = {};
    (tpl.animations || []).forEach(function (clip) {
      var key = splitName(clip.name);
      if (!key || key === '0.Targeting Pose' || !(clip.duration > 0.01)) return;
      actions[key] = mixer.clipAction(clip);
    });
    var cur = null, eatT = 0, tAcc = 0;
    function fadeTo(name, dur) {
      if (cur === name) return;
      var next = actions[name]; if (!next) return;
      var prev = cur ? actions[cur] : null;
      next.reset(); next.enabled = true; next.setEffectiveWeight(1); next.setEffectiveTimeScale(1); next.play();
      if (prev) { next.crossFadeFrom(prev, dur || 0.22, false); }
      cur = name;
    }
    var h = def.h * (opts.scaleMul || 1);
    var sz = G.size;
    var api = {
      breedId: breedId, kind: def.kind, title: def.title, credit: def.credit,
      group: G.rootGroup, norm: G.norm, yawG: G.yawG, model: model, mixer: mixer, actions: actions,
      size: { height: +sz.y.toFixed(3), length: +sz.z.toFixed(3), width: +sz.x.toFixed(3), scale: G.scale },
      collarWorldLocal: [0, +(h * 0.64).toFixed(3), -(sz.z * 0.24).toFixed(3)],
      eat: function (sec) { eatT = sec || 2.4; },
      getAction: function () { return cur; },
      update: function (dt, S, phase, amp) {
        dt = dt || 0; tAcc += dt;
        var spd = Math.abs(S && S.speed != null ? S.speed : 0);
        var moving = (amp == null ? 1 : amp) > 0.02 && spd > 0.08;
        var running = moving && spd > 3.35;
        if (def.kind === 'quaternius') {
          if (eatT > 0) { eatT -= dt; fadeTo('Eating'); }
          else if (running) { fadeTo('Gallop'); }
          else if (moving) { fadeTo('Walk'); }
          else { fadeTo('Idle'); }
          var act = cur ? actions[cur] : null;
          if (act) {
            var ts = 1;
            if (cur === 'Walk') ts = Math.max(0.65, Math.min(1.7, spd / 2.1));
            else if (cur === 'Gallop') ts = Math.max(0.75, Math.min(1.7, spd / 3.6));
            act.setEffectiveTimeScale(ts);
          }
          mixer.update(dt);
        } else if (def.kind === 'golden') {
          var runAct = actions['goldenRetreiver_runA'];
          if (runAct) {
            if (moving) {
              if (runAct.paused) { runAct.paused = false; runAct.play(); }
              runAct.setEffectiveTimeScale(Math.max(0.65, Math.min(1.6, spd / 3.0)));
            } else if (!runAct.paused) {
              runAct.paused = true; runAct.time = 0;
            }
          }
          mixer.update(dt);
          // 대기 중 미세 호흡 바운스
          if (!moving) G.norm.position.y = Math.sin(tAcc * 2.1) * 0.006;
          else G.norm.position.y = Math.abs(Math.sin(phase)) * 0.012 * (running ? 1.6 : 1.0);
        } else {
          // 정적 GLB(웰시코기·비글): 코드 보빙/틸트로 걷기·뛰기 연출
          if (moving) {
            var f = running ? 1.6 : 1.0;
            G.norm.position.y = Math.abs(Math.sin(phase)) * 0.028 * f;
            G.norm.rotation.x = Math.sin(phase * 2) * 0.035 * f;
            G.norm.rotation.z = Math.sin(phase) * 0.05 * f;
          } else {
            G.norm.position.y = Math.sin(tAcc * 1.9) * 0.005 + 0.003;
            G.norm.rotation.x *= 0.82; G.norm.rotation.z *= 0.82;
          }
        }
      }
    };
    return api;
  }

  /* ---------- Kenney 캐릭터: 단일 흰 머티리얼 → 높이 구간별 버텍스 컬러(피부·재킷·바지·신발·머리) ---------- */
  var HUMAN_PALETTE = {
    male: { jacket: [0.24, 0.44, 0.77], pants: [0.17, 0.21, 0.31], shoes: [0.95, 0.94, 0.91], hair: [0.13, 0.09, 0.06], skin: [0.95, 0.78, 0.63], hat: [0.17, 0.50, 0.55] },
    female: { jacket: [0.89, 0.40, 0.50], pants: [0.27, 0.22, 0.40], shoes: [0.96, 0.95, 0.93], hair: [0.16, 0.09, 0.07], skin: [0.96, 0.80, 0.66], hat: [1.0, 0.82, 0.40] }
  };
  function srgb(c) { return new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace); }
  function colorizeHuman(model, g) {
    var pal = HUMAN_PALETTE[g];
    var lin = {}; Object.keys(pal).forEach(function (k) { var c = srgb(pal[k]); lin[k] = [c.r, c.g, c.b]; });
    model.traverse(function (o) {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      var src = o.geometry;
      var geo = src.clone();
      var pos = geo.attributes.position;
      var col = new Float32Array(pos.count * 3);
      for (var i = 0; i < pos.count; i++) {
        var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        var c;
        if (y < 0.36) c = lin.shoes;
        else if (y < 1.56) c = lin.pants;
        else if (y < 2.92) c = (Math.abs(x) > 1.62) ? lin.skin : lin.jacket;
        else if (y > 3.42) c = lin.hair;
        else if (y > 3.26 && z > 0.20) c = lin.hair; // 뒤통수(모델 +Z) 머리카락
        else c = lin.skin;
        col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      o.geometry = geo;
      o.material = o.material.clone();
      o.material.vertexColors = true;
      o.material.color = new THREE.Color(1, 1, 1);
      o.material.roughness = 0.8; o.material.metalness = 0.0;
    });
    // 만화 얼굴( Kenney 캐릭터는 모델 -Z 가 정면 ) — 정규화 전 모델 단위
    var eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#1c1512') });
    var shineMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff') });
    for (var sd = -1; sd <= 1; sd += 2) {
      var eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), eyeMat);
      eye.position.set(sd * 0.20, 3.30, -0.455); eye.scale.set(0.85, 1.1, 0.55);
      model.add(eye);
      var sh = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 5), shineMat);
      sh.position.set(sd * 0.20 - 0.025, 3.34, -0.50); model.add(sh);
    }
    // 불쑥 나온 코
    var nose = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshStandardMaterial({ color: new THREE.Color('#e8a98d'), roughness: 0.6 }));
    nose.position.set(0, 3.17, -0.50); nose.scale.set(0.9, 0.8, 0.9); model.add(nose);
    // 미소 입
    var mouth = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.02, 6, 12, Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color('#7a3b2e') }));
    mouth.position.set(0, 3.06, -0.49); mouth.rotation.x = Math.PI; model.add(mouth);
    // 볼터치
    var blush = new THREE.MeshStandardMaterial({ color: new THREE.Color('#f2a7a0'), roughness: 0.9 });
    for (var sd2 = -1; sd2 <= 1; sd2 += 2) {
      var b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), blush);
      b.position.set(sd2 * 0.34, 3.16, -0.40); b.scale.set(1.2, 0.62, 0.35); model.add(b);
    }
    // 남: 캡 모자 챙 / 여: 포니테일 + 머리끈
    var accMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(g === 'female' ? '#ffd166' : '#2c7f8c'), roughness: 0.7 });
    if (g === 'male') {
      var cap = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), accMat);
      cap.position.set(0, 3.50, 0); cap.scale.set(1.0, 0.55, 1.0); model.add(cap);
      var brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.045, 14), accMat);
      brim.position.set(0, 3.50, -0.50); brim.scale.set(1.15, 1, 0.72); model.add(brim);
    } else {
      var tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.55, 4, 10), new THREE.MeshStandardMaterial({ color: new THREE.Color('#3a2216'), roughness: 0.85 }));
      tail.position.set(0, 3.05, 0.55); tail.rotation.x = -0.45; model.add(tail);
      var band = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.05, 6, 12), accMat);
      band.position.set(0, 3.40, 0.46); band.rotation.x = Math.PI / 2; model.add(band);
    }
  }

  /* ---------- 주인(Kenney) 인스턴스 ---------- */
  function makeHumanInstance(gender) {
    if (!TPL.humanScene) return null;
    var g = gender === 'female' ? 'female' : 'male';
    var model = cloneSkinned(TPL.humanScene);
    colorizeHuman(model, g);
    prepMaterials(model);
    var G = normalizeGroup(model, HUMAN_HEIGHT[g], 0, 1);
    // Kenney 캐릭터는 모델 -Z 가 정면 → yawFix 0 그대로 전방(-Z) 정렬
    var mixer = new THREE.AnimationMixer(model);
    var actions = {};
    ['Idle', 'Walk', 'Run', 'Jump'].forEach(function (n) {
      var clip = TPL.humanClips[n]; if (!clip) return;
      actions[n] = mixer.clipAction(clip);
    });
    var cur = null;
    function fadeTo(name, dur) {
      if (cur === name) return;
      var next = actions[name]; if (!next) return;
      var prev = cur ? actions[cur] : null;
      next.reset(); next.enabled = true; next.setEffectiveWeight(1); next.setEffectiveTimeScale(1); next.play();
      if (prev) next.crossFadeFrom(prev, dur || 0.2, false);
      cur = name;
    }
    fadeTo('Idle', 0.01);
    var api = {
      gender: g, kind: 'kenney', credit: 'Animated Characters © Kenney (CC0)',
      group: G.rootGroup, norm: G.norm, model: model, mixer: mixer, actions: actions,
      size: { height: HUMAN_HEIGHT[g] },
      getAction: function () { return cur; },
      // v6_characters.update 가 (phase, amp, opts, dt, S) 로 호출
      update: function (phase, amp, o, dt, S) {
        dt = dt || 0;
        var spd = Math.abs(S && S.speed != null ? S.speed : 0);
        var moving = spd > 0.15;
        var running = moving && spd > 3.35;
        fadeTo(running ? 'Run' : (moving ? 'Walk' : 'Idle'));
        var act = cur ? actions[cur] : null;
        if (act) {
          if (cur === 'Walk') act.setEffectiveTimeScale(Math.max(0.6, Math.min(1.65, spd / 2.2)));
          else if (cur === 'Run') act.setEffectiveTimeScale(Math.max(0.7, Math.min(1.6, spd / 4.0)));
          else act.setEffectiveTimeScale(1);
        }
        mixer.update(dt);
      }
    };
    return api;
  }

  /* ---------- GLB 프리로드 ---------- */
  function preload() {
    if (STATUS.loading || STATUS.ready) return Promise.resolve(STATUS);
    STATUS.loading = true;
    var Loader = (THREE && THREE.GLTFLoader) ? THREE.GLTFLoader : null;
    if (!Loader) {
      STATUS.errors.push('THREE.GLTFLoader 없음 — 프로시저럴 폴백');
      STATUS.ready = true; STATUS.loading = false;
      return Promise.resolve(STATUS);
    }
    var loader = new Loader();
    var jobs = [];
    Object.keys(DOG_DEFS).forEach(function (id) {
      var def = DOG_DEFS[id];
      jobs.push(loader.loadAsync(def.url).then(function (gltf) {
        TPL.dogs[id] = { scene: gltf.scene, animations: gltf.animations || [] };
        STATUS.dogs[id] = { url: def.url, clips: (gltf.animations || []).map(function (c) { return splitName(c.name); }), title: def.title, credit: def.credit };
        root.V7_MODELS.dog[id] = function (opts) {
          var inst = makeDogInstance(id, opts); if (!inst) return null;
          inst.group.userData.v7api = inst; inst.group.userData.v7glb = true; inst.group.userData.v7breed = id;
          return inst.group;
        };
      }).catch(function (err) {
        STATUS.errors.push('dog ' + id + ': ' + (err && err.message ? err.message : err));
      }));
    });
    var hKeys = Object.keys(HUMAN_FILES);
    var hPromises = hKeys.map(function (k) {
      return loader.loadAsync(HUMAN_FILES[k]).then(function (gltf) {
        if (k === 'walk') TPL.humanScene = gltf.scene;
        (gltf.animations || []).forEach(function (clip) {
          var n = splitName(clip.name);
          if (n === '0.Targeting Pose' || !(clip.duration > 0.01)) return;
          TPL.humanClips[n] = clip;
        });
        STATUS.humans[k] = { url: HUMAN_FILES[k], clips: (gltf.animations || []).map(function (c) { return splitName(c.name); }) };
        // walk 씬을 기준 캐릭터로 채택(없으면 처음 성공한 씬)
        if (!TPL.humanScene) TPL.humanScene = gltf.scene;
      }).catch(function (err) {
        STATUS.errors.push('human ' + k + ': ' + (err && err.message ? err.message : err));
      });
    });
    jobs = jobs.concat(hPromises);
    return Promise.all(jobs).then(function () {
      if (TPL.humanScene) {
        ['male', 'female'].forEach(function (g) {
          root.V7_MODELS.character[g] = function () {
            var inst = makeHumanInstance(g); if (!inst) return null;
            inst.group.userData.v7api = inst; inst.group.userData.v7glb = true;
            return inst.group;
          };
        });
      }
      STATUS.ready = true; STATUS.loading = false;
      STATUS.credits = Object.keys(STATUS.dogs).length + (TPL.humanScene ? 1 : 0);
      root.V7_MODELS.status = STATUS;
      try { root.dispatchEvent(new CustomEvent('v7-models-ready', { detail: STATUS })); } catch (e) {}
      return STATUS;
    });
  }

  root.V7_MODELS = {
    dog: {}, character: {}, status: STATUS,
    defs: DOG_DEFS,
    hasDog: function (breedId) { return !!(root.V7_MODELS.dog && root.V7_MODELS.dog[breedId]); },
    hasHuman: function (gender) { return !!(root.V7_MODELS.character && root.V7_MODELS.character[gender === 'female' ? 'female' : 'male']); },
    triggerEat: function (dogId) {
      // 현재 활성 대표견 인스턴스에 간식(Eating) 연출 트리거
      try {
        var st = root.V6 && root.V6.getState ? root.V6.getState() : null;
        var chars = root.V7Characters && root.V7Characters.state;
        if (!chars || !chars.dogModels) return false;
        var id = dogId || (st && st.activeDogId);
        var m = id ? chars.dogModels[id] : chars.dogModels[chars._leadDogId];
        if (!m) return false;
        var ua = m.group && m.group.userData && m.group.userData.v7api;
        if (ua && ua.eat) { ua.eat(2.4); return true; }
      } catch (e) {}
      return false;
    }
  };
  root.V7_MODELS.ready = preload();
})(typeof window !== 'undefined' ? window : globalThis);
