/* ==========================================================================
 * 멍멍골목 v7.2 — js/v7_models_loader.js (실제 3D .glb 모델 실착 로더)
 *  · 로컬 동봉 GLB만 사용 (외부 CDN 0건): 강아지 5종
 *      shiba(Quaternius CC0) · spitz←husky GLB(Quaternius CC0) ·
 *      golden_retriever(Google Data Arts CC BY 3.0) ·
 *      welsh_corgi(madtrollstudio CC BY 3.0) · beagle(Poly by Google CC BY 3.0)
 *  · 주인(사람)은 v7.2에서 Kenney GLB를 완전히 제거하고
 *      js/v7_block_owner.js 의 오리지널 블록·토이 캐릭터(V7BlockOwner)를 사용한다.
 *      → V7_MODELS.character 는 비어 있고, v6_characters.loadCharacterModel 이
 *        자동으로 V7BlockOwner 로 폴백한다.
 *  · Box3 자동 높이 정규화(강아지 0.36~0.60m) + 바닥 y=0 접지 + 전방(-Z) 정렬
 *  · THREE.AnimationMixer: 대기 Idle / 걷기 Walk / 뛰기 Gallop / 간식 Eating 자동 크로스페이드
 *    (골든리트리버 모프 클립 goldenRetreiver_runA: 이동 시 재생·대기 시 정지, 코기·비글 정적: 코드 보빙)
 *  · window.V7_MODELS = { ready, status, dog:{breedId:factory}, character:{}, triggerEat, hasDog, hasHuman }
 *    → v7_breeds_20.loadDogModel 의 외부 모델 훅이 그대로 사용.
 *    GLB 로드 실패(404 등) 시 해당 견종은 기존 프로시저럴 3D 모델로 자동 폴백.
 *  · 크레딧: CREDITS.md — CC BY 3.0 3종 표기 필수.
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

  var TPL = { dogs: {} };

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
        var running = moving && spd > 4.9;
        if (def.kind === 'quaternius') {
          if (eatT > 0) { eatT -= dt; fadeTo('Eating'); }
          else if (running) { fadeTo('Gallop'); }
          else if (moving) { fadeTo('Walk'); }
          else { fadeTo('Idle'); }
          var act = cur ? actions[cur] : null;
          if (act) {
            var ts = 1;
            if (cur === 'Walk') ts = Math.max(0.65, Math.min(1.9, spd / 2.6));
            else if (cur === 'Gallop') ts = Math.max(0.75, Math.min(1.9, spd / 5.0));
            act.setEffectiveTimeScale(ts);
          }
          mixer.update(dt);
        } else if (def.kind === 'golden') {
          var runAct = actions['goldenRetreiver_runA'];
          if (runAct) {
            if (moving) {
              if (runAct.paused) { runAct.paused = false; runAct.play(); }
              runAct.setEffectiveTimeScale(Math.max(0.65, Math.min(1.9, spd / 3.6)));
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
            var f = running ? 1.7 : 1.0;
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

  /* ---------- GLB 프리로드 (강아지 5종 전용 · 주인 Kenney GLB 제거) ---------- */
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
    return Promise.all(jobs).then(function () {
      STATUS.ready = true; STATUS.loading = false;
      STATUS.credits = Object.keys(STATUS.dogs).length;
      root.V7_MODELS.status = STATUS;
      try { root.dispatchEvent(new CustomEvent('v7-models-ready', { detail: STATUS })); } catch (e) {}
      return STATUS;
    });
  }

  root.V7_MODELS = {
    dog: {}, character: {}, status: STATUS,
    defs: DOG_DEFS,
    hasDog: function (breedId) { return !!(root.V7_MODELS.dog && root.V7_MODELS.dog[breedId]); },
    hasHuman: function () { return false; },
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
