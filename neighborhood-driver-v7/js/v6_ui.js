/* ==========================================================================
 * 멍멍골목 v7 — v6_ui.js (v7 통합 글루)
 *  · 상태(V6State)·환경(V6Env)·상점(V6Shop)·채팅(V6Chat)·캐릭터(V6Characters)·
 *    견종 20종(V7_BREEDS_20)·횡단보도 판정(V7Crosswalk)·케어(V7Care)·스폰서 슬롯(V7Ads) 연결
 *  · HUD: 상태바(코인·점수·콤보·날씨·시간·기온·스팟), 좌측 도크 4패널, 원터치 돌봄 HUD 8버튼,
 *        무단횡단 경고 배너, 온보딩(주인·이름·20견종·성별)
 *  · 보상 루프: 산책 거리 마일스톤(60m)·산책 시간(15초)·스팟 방문·배변 정리·안전 산책 콤보·횡단보도 안전 통과
 *  · 감점 루프: OSM 횡단보도 밖 도로 진입 → 경고 배너 + 점수 감점 + 콤보 리셋 (쿨다운 4초)
 *  · 노출 API(window.V6): init / tick / onThemeChanged / onRespawn / getState / openPanel / closePanel /
 *      showToast / quickAction / doInteract / getJudge / handleJaywalk / getCareStatus / _forceSave
 * ========================================================================== */
(function (root) {
  'use strict';

  var H = null;
  var state = null;
  var inited = false;
  var panel = null;            // null | 'dogs' | 'shop' | 'env' | 'chat'
  var shopTab = 'shop';        // shop | cart | inv
  var chatUnread = 0;
  var chatDraft = '';
  var dirty = false;
  var uiAcc = 0, saveAcc = 0, ambientAcc = 0;
  var charDirty = false;
  var lastPos = { x: NaN, z: NaN };
  var nearPoopId = null;
  var spots = [];
  var lastColdToastAt = -999;
  var toastTimer = null;
  var bannerTimer = null;
  var lastPetSpotId = '';
  var lastPetSpotAt = -999;
  var crosswalk = null, judge = null;
  var lastJaywalk = null;
  var lastBanner = null;
  var ui = {};

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function $(id) { return document.getElementById(id); }
  function cfg() { return root.V6_CATALOG_DATA; }
  function walker() { return H && H.walker ? H.walker : null; }
  function G() { return H ? H.G : null; }

  // ------------------------------------------------------------------ 초기화
  function init(hooks) {
    H = hooks;
    state = root.V6State.load(root.localStorage) || root.V6State.createInitialState();
    state.env.tempC = root.V6EnvCore.computeTempC(state.env.timeOfDay, state.env.weather);
    if (root.V7Care && root.V7Care.ensureCare) root.V7Care.ensureCare(state);

    root.V6Env.attach({ scene: H.scene, world: H.world, renderer: H.renderer, camera: H.camera, THREE: H.THREE });
    root.V6Characters.attach({ scene: H.scene, THREE: H.THREE });

    // 산책 미니 스팟: 실제 도로 교차로(route.checkpoints) 앞 n곳
    var route = (H.DATA && H.DATA.route) || { checkpoints: [] };
    var n = (cfg().walk && cfg().walk.spotCount) || 4;
    spots = (route.checkpoints || []).slice(0, n).map(function (cp) { return { x: cp.x, z: cp.z, label: cp.label }; });
    if (!spots.length && route.start) spots = [{ x: route.start.x + 30, z: route.start.z + 30, label: '정문 앞 광장' }];

    // OSM 횡단보도 지오메트리 판정기
    if (root.V7Crosswalk && H.DATA) {
      crosswalk = root.V7Crosswalk.build(H.DATA);
      judge = root.V7Crosswalk.createJudge(crosswalk, { cooldownSec: 4.0 });
      root.V7_CROSSWALKS = crosswalk.crosswalks;
    }

    buildDomRefs();
    bindGlobalUi();
    buildOnboarding();
    buildCareBar();
    applyEnv();
    root.V6Characters.sync(state);
    charDirty = false;

    root.V6Chat.attach({
      getState: function () { return state; },
      getContext: chatContext,
      onChange: onChatChange
    });
    if (state.chat.length === 0) root.V6Chat.npcEvent(state, Object.assign(chatContext(), { event: 'greet' }));
    updateStatusBar();
    updateCareBar();
    renderPanel();
    saveNow();
    inited = true;
    window.addEventListener('beforeunload', function () { saveNow(); });
  }

  function buildDomRefs() {
    ui.coins = $('v7Coins'); ui.score = $('v7Score'); ui.combo = $('v7Combo');
    ui.weather = $('v7Weather'); ui.time = $('v7Time'); ui.temp = $('v7Temp'); ui.spot = $('v7Spot');
    ui.dock = $('v7Dock'); ui.panel = $('v7Panel'); ui.panelBody = $('v7PanelBody'); ui.panelTitle = $('v7PanelTitle');
    ui.toast = $('v7Toast'); ui.careBar = $('v7CareBar');
    ui.banner = $('v7CrosswalkBanner'); ui.bannerSub = $('v7CrosswalkSub');
  }

  function bindGlobalUi() {
    if (ui.dock) {
      ui.dock.querySelectorAll('button[data-panel]').forEach(function (b) {
        b.addEventListener('click', function () {
          var name = b.getAttribute('data-panel');
          if (panel === name) closePanel(); else openPanel(name);
        });
      });
    }
    var closeBtn = $('v7PanelClose');
    if (closeBtn) closeBtn.addEventListener('click', closePanel);
    if (ui.careBar) {
      ui.careBar.querySelectorAll('button[data-care]').forEach(function (b) {
        var fire = function (e) { e.preventDefault(); quickAction(b.getAttribute('data-care')); };
        b.addEventListener('pointerdown', fire);
        b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      });
    }
    if (ui.panelBody) {
      ui.panelBody.addEventListener('click', function (e) {
        var t = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
        if (!t) return;
        handleAction(t.getAttribute('data-act'), t);
      });
      ui.panelBody.addEventListener('change', function (e) {
        var t = e.target;
        var ch = t.getAttribute && t.getAttribute('data-change');
        if (ch === 'name') {
          var r = root.V6State.renameDog(state, t.getAttribute('data-dog'), t.value);
          if (r.ok) { charDirty = true; saveSoon(); } else showToast('이름을 입력해 주세요');
          renderPanel();
        } else if (ch === 'qty') {
          root.V6Shop.cartSetQty(state, t.getAttribute('data-item'), parseInt(t.value, 10) || 0);
          renderPanel(); saveSoon();
        }
      });
      ui.panelBody.addEventListener('keydown', function (e) {
        if (e.target && e.target.id === 'v7ChatInput' && e.key === 'Enter') { e.preventDefault(); sendChat(); }
      });
      ui.panelBody.addEventListener('input', function (e) {
        if (e.target && e.target.id === 'v7ChatInput') chatDraft = e.target.value;
      });
    }
  }

  // ------------------------------------------------------------------ 온보딩(시작 화면 · 20견종)
  function breedList() { return (cfg() && cfg().breeds) || []; }
  function buildOnboarding() {
    var chips = $('v7BreedChips');
    var dog = root.V6State.activeDog(state);
    if (chips) {
      var has3d = root.V7_MODELS && root.V7_MODELS.hasDog;
      chips.innerHTML = breedList().map(function (b) {
        var is3d = !!(has3d && root.V7_MODELS.hasDog(b.id));
        return '<button type="button" class="v7chip' + (dog && dog.breed === b.id ? ' on' : '') + (is3d ? ' has3d' : '') + '" data-breed="' + esc(b.id) + '" data-glb="' + (is3d ? '1' : '0') + '" title="' + esc((is3d ? '[3D GLB] ' : '') + (b.desc || b.name)) + '">' + esc((b.icon || '🐕') + ' ' + b.name) + (is3d ? '<i class="v7chip-3d">3D</i>' : '') + '</button>';
      }).join('');
      chips.querySelectorAll('.v7chip').forEach(function (c) {
        c.addEventListener('click', function () {
          var d = root.V6State.activeDog(state);
          if (!d) return;
          root.V6State.setDogBreed(state, d.id, c.getAttribute('data-breed'));
          chips.querySelectorAll('.v7chip').forEach(function (x) { x.classList.toggle('on', x === c); });
          charDirty = true; saveSoon();
          var b = root.V6State.findBreed(c.getAttribute('data-breed'));
          if (b) showToast((b.icon || '🐕') + ' ' + b.name + ' 선택 — ' + (c.getAttribute('data-glb') === '1' ? '실제 3D GLB 모델로 바로 바뀌었어요' : '3D 모델이 바로 바뀌었어요'), 1400);
        });
      });
    }
    var seg = $('v7GenderSeg');
    if (seg) seg.querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () { setGender(b.getAttribute('data-gender')); syncOnboarding(); });
    });
    var sexSeg = $('v7SexSeg');
    if (sexSeg) sexSeg.querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () {
        var d = root.V6State.activeDog(state); if (!d) return;
        root.V6State.setDogSex(state, d.id, b.getAttribute('data-sex'));
        syncOnboarding(); charDirty = true; saveSoon();
      });
    });
    var nameInp = $('v7DogName');
    if (nameInp) nameInp.addEventListener('input', function () {
      var d = root.V6State.activeDog(state); if (!d) return;
      var nm = root.V6State.normalizeName(nameInp.value);
      if (nm) { d.name = nm; dirty = true; }
    });
    var startBtn = $('btnStartWalk');
    if (startBtn) startBtn.addEventListener('click', startWalk);
    syncOnboarding();
  }

  function syncOnboarding() {
    var seg = $('v7GenderSeg');
    if (seg) seg.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-gender') === state.owner.gender); });
    var sexSeg = $('v7SexSeg'); var dog = root.V6State.activeDog(state);
    if (sexSeg) sexSeg.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', dog && b.getAttribute('data-sex') === dog.sex); });
    var chips = $('v7BreedChips');
    if (chips) chips.querySelectorAll('.v7chip').forEach(function (x) { x.classList.toggle('on', dog && x.getAttribute('data-breed') === dog.breed); });
    var nameInp = $('v7DogName');
    if (nameInp && document.activeElement !== nameInp) nameInp.value = dog ? dog.name : '';
  }

  function startWalk() {
    var nameInp = $('v7DogName'); var dog = root.V6State.activeDog(state);
    if (nameInp && dog) { var nm = root.V6State.normalizeName(nameInp.value); if (nm) dog.name = nm; }
    closePanel();
    if (H.startWalk) H.startWalk();
    charDirty = true;
    saveNow();
    showToast('🐶 산책 시작! 정문 앞이에요 — 아래 원터치 돌봄 버튼과 횡단보도를 지켜 걸어 보세요', 3200);
  }

  function setGender(g) {
    var gender = g === 'female' ? 'female' : 'male';
    root.V6State.setOwnerGender(state, gender);
    if (root.V6Characters.isAttached()) root.V6Characters.setOwnerGender(gender);
    charDirty = true; saveSoon();
  }

  // ------------------------------------------------------------------ 원터치 돌봄 HUD (8슬롯)
  function buildCareBar() {
    if (!ui.careBar || !root.V7Care) return;
    ui.careBar.querySelectorAll('button[data-care]').forEach(function (b) {
      var slot = b.getAttribute('data-care');
      var ico = b.querySelector('.v7care-ico');
      if (ico) ico.innerHTML = root.V7Care.iconHtml(slot);
      var s = root.V7Care.slotFor(slot);
      if (s) { b.title = s.hint || s.label; b.setAttribute('aria-label', s.label); }
    });
  }

  function updateCareBar() {
    if (!ui.careBar) return;
    var active = root.V6State.activeDog(state);
    var st = root.V7Care ? root.V7Care.status(state) : null;
    function setBtn(slot, mods, badgeText, badgeCls) {
      var b = ui.careBar.querySelector('button[data-care="' + slot + '"]');
      if (!b) return;
      b.classList.toggle('ready', !!(mods && mods.ready));
      b.classList.toggle('done', !!(mods && mods.done));
      b.classList.toggle('on', !!(mods && mods.on));
      var bd = $('v7CareBadge-' + slot);
      if (bd) {
        if (badgeText === '' || badgeText == null) bd.classList.add('hidden');
        else { bd.classList.remove('hidden'); bd.textContent = String(badgeText); }
        bd.classList.toggle('ok', badgeCls === 'ok');
        bd.classList.toggle('zero', badgeCls === 'zero');
      }
    }
    var near = nearPoopObj();
    setBtn('poop', { ready: !!(near && (state.inventory.pad || 0) > 0), on: !!near }, near ? String(state.poops.length) : '');
    setBtn('snack', {}, String(state.inventory.snack || 0), (state.inventory.snack || 0) > 0 ? '' : 'zero');
    setBtn('water', {}, String(state.inventory.water || 0), (state.inventory.water || 0) > 0 ? '' : 'zero');
    if (st) {
      setBtn('health', { done: st.health.current }, st.health.current ? '✓' : '', 'ok');
      setBtn('vaccine', { done: st.vaccine.current }, st.vaccine.current ? '✓' : '', 'ok');
      setBtn('bath', { on: st.bath.cooldownLeftSec > 0, ready: active && active.stats.cleanliness < 55 }, '', '');
    }
  }

  /* 원터치 돌봄/액션: poop · equip · snack · water · pet · bath · health · vaccine */
  function quickAction(kind) {
    if (!inited) return null;
    var active = root.V6State.activeDog(state);
    if (!active) return null;
    var r = null;
    if (kind === 'poop') {
      if (!nearPoopId) { showToast('🧻 근처에 치울 배변이 없어요 — 산책하다 배변이 생기면 버튼이 빛나요'); return { ok: false, reason: 'no_near_poop' }; }
      r = root.V6State.cleanPoop(state, nearPoopId);
      if (r.ok) {
        nearPoopId = null; charDirty = true;
        if (H.Sound && H.Sound.chime) H.Sound.chime();
        if (root.V7_SFX) root.V7_SFX('poop_clean');
        showToast('🧻 배변 정리 완료! +' + r.coins + '코인 · +' + r.score + '점 · 콤보 ×' + r.combo + ' · 패드 ' + r.padsLeft + '장', 2600);
        root.V6Chat.npcEvent(state, Object.assign(chatContext(), { event: 'clean' }));
      } else showToast(errText(r));
      renderPanel(); saveNow(); updateCareBar();
      return r;
    }
    if (kind === 'equip') {
      shopTab = 'inv';
      if (panel === 'shop' && !ui.panel.classList.contains('hidden')) { renderPanel(); }
      else openPanel('shop');
      showToast('🎽 장착 패널 — 보유 장비를 눌러 바로 장착/해제하세요');
      return { ok: true, action: 'equip-panel' };
    }
    if (kind === 'snack' || kind === 'water' || kind === 'pet') {
      return doInteract(state.activeDogId, kind);
    }
    if (kind === 'bath') {
      r = root.V7Care.bath(state, state.activeDogId, Date.now());
      if (r.ok) {
        if (H.Sound && H.Sound.bark) H.Sound.bark();
        if (root.V7_SFX) root.V7_SFX('bark');
        showToast('🛁 목욕 완료! 청결 +' + Math.round(r.applied.cleanliness) + ' · 기분 +' + Math.round(r.applied.mood) + ' · +' + r.score + '점 (' + r.count + '회차)', 2400);
        root.V6Chat.npcEvent(state, Object.assign(chatContext(), { event: 'bath' }));
        charDirty = true; saveNow();
      } else if (r.reason === 'cooldown') showToast('🛁 목욕은 잠시 후에 또 할 수 있어요 (' + Math.ceil(r.waitSec) + '초)');
      else showToast(errText(r));
      renderPanel(); updateCareBar();
      return r;
    }
    if (kind === 'health' || kind === 'vaccine') {
      r = root.V7Care.checkup(state, state.activeDogId, kind, Date.now());
      var label = kind === 'health' ? '건강검진' : '예방접종';
      if (r.ok) {
        if (H.Sound && H.Sound.chime) H.Sound.chime();
        if (root.V7_SFX) root.V7_SFX('coin');
        showToast((kind === 'health' ? '🩺 ' : '💉 ') + label + ' 체크 완료! 건강 +' + Math.round(r.applied.health) + ' · 다음 권장일 ' + r.nextDueDate + ' · +' + r.score + '점', 3000);
        root.V6Chat.npcEvent(state, Object.assign(chatContext(), { event: kind }));
        saveNow();
      } else if (r.reason === 'up_to_date') {
        showToast((kind === 'health' ? '🩺 ' : '💉 ') + label + '은 이미 최신 상태예요 — 다음 권장일 ' + r.nextDueDate);
      } else showToast(errText(r));
      renderPanel(); updateCareBar();
      return r;
    }
    return null;
  }

  // ------------------------------------------------------------------ 패널
  var PANEL_TITLES = { dogs: '🐕 강아지 · 주인', shop: '🛒 로컬 상점', env: '🌦 날씨 · 시간 · 기온', chat: '💬 동네 채팅' };

  function openPanel(name) {
    if (!inited) return;
    panel = name;
    if (ui.panel) ui.panel.classList.remove('hidden');
    if (ui.panelTitle) ui.panelTitle.textContent = PANEL_TITLES[name] || name;
    if (name === 'chat') { chatUnread = 0; updateStatusBar(); }
    renderPanel();
    updateDock();
  }
  function closePanel() {
    panel = null;
    if (ui.panel) ui.panel.classList.add('hidden');
    updateDock();
  }
  function updateDock() {
    if (!ui.dock) return;
    ui.dock.querySelectorAll('button[data-panel]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-panel') === panel); });
  }

  function renderPanel() {
    if (!ui.panel || ui.panel.classList.contains('hidden')) return;
    if (!panel) return;
    var scroll = ui.panelBody ? ui.panelBody.scrollTop : 0;
    if (panel === 'dogs') renderDogs();
    else if (panel === 'shop') renderShop();
    else if (panel === 'env') renderEnv();
    else if (panel === 'chat') renderChat();
    if (ui.panelBody) ui.panelBody.scrollTop = scroll;
  }

  function iconHtml(item) {
    var ic = root.V6Shop.itemIcon(item);
    if (ic.url) {
      return '<span class="v7ico"><img src="' + esc(ic.url) + '" alt="" data-icon-slot="item-' + esc(item.id) + '" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'flex\'"><span class="v7ico-fb" style="display:none">' + esc(ic.fallback) + '</span></span>';
    }
    return '<span class="v7ico"><span class="v7ico-fb">' + esc(ic.fallback) + '</span></span>';
  }

  var STAT_ROWS = [['satiety', '포만감', '#ffb347'], ['hydration', '수분', '#5fd8e8'], ['cleanliness', '청결', '#9be37a'], ['mood', '기분', '#ff8fab'], ['health', '건강', '#7aa7ff']];

  var SIZE_LABEL = { toy: '초소형', small: '소형', medium: '중형', large: '대형' };

  function renderDogs() {
    var V6S = root.V6State;
    var w = cfg().walk || {};
    var maxDogs = w.maxDogs || 5, maxComp = w.maxCompanions || 3;
    var dog = V6S.activeDog(state);
    var st = root.V7Care ? root.V7Care.status(state) : null;
    var h = '';
    h += '<div class="v7sec"><div class="v7sec-t">주인 캐릭터</div><div class="v7seg">'
      + '<button type="button" data-act="gender" data-gender="male" class="' + (state.owner.gender === 'male' ? 'on' : '') + '">👨 남</button>'
      + '<button type="button" data-act="gender" data-gender="female" class="' + (state.owner.gender === 'female' ? 'on' : '') + '">👩 여</button>'
      + '</div></div>';

    h += '<div class="v7sec"><div class="v7sec-t">우리 강아지 ' + state.dogs.length + '/' + maxDogs + ' · 견종 20종</div>';
    state.dogs.forEach(function (d) {
      var cond = V6S.condition(d); var isActive = d.id === state.activeDogId;
      var isComp = (state.companionIds || []).indexOf(d.id) >= 0;
      var breed = V6S.findBreed(d.breed);
      h += '<div class="v7dog' + (isActive ? ' active' : '') + '">';
      h += '<div class="v7dog-head"><span class="v7dog-ico">' + esc(breed ? breed.icon : '🐕') + '</span>'
        + '<input class="v7dog-name" data-change="name" data-dog="' + esc(d.id) + '" value="' + esc(d.name) + '" maxlength="10" aria-label="강아지 이름">'
        + '<span class="v7badge">' + esc(breed ? breed.name : d.breed) + ' · ' + (d.sex === 'female' ? '♀ 암' : '♂ 수') + '</span>'
        + (isActive ? '<span class="v7tag on">대표</span>' : '<span class="v7tag">' + (isComp ? '동행중' : '대기') + '</span>')
        + '</div>';
      h += '<div class="v7cond" data-live="cond-' + esc(d.id) + '">' + cond.icon + ' ' + esc(cond.label) + ' · 체온 <b>' + d.stats.bodyTemp.toFixed(1) + '</b>°C</div>';
      STAT_ROWS.forEach(function (row) {
        var val = Math.round(d.stats[row[0]]);
        h += '<div class="v7bar"><span>' + row[1] + '</span><div class="v7bar-track"><i data-live="bar-' + esc(d.id) + '-' + row[0] + '" style="width:' + val + '%;background:' + row[2] + '"></i></div><em data-live="num-' + esc(d.id) + '-' + row[0] + '">' + val + '</em></div>';
      });
      h += '<div class="v7acts">';
      ['pet', 'play', 'snack', 'water', 'medicine'].forEach(function (act) {
        var def = cfg().interactions[act];
        var label = def.icon + ' ' + def.label + (def.item ? ' (' + (state.inventory[def.item] || 0) + ')' : '');
        h += '<button type="button" class="v7btn" data-act="interact" data-dog="' + esc(d.id) + '" data-action="' + act + '">' + esc(label) + '</button>';
      });
      h += '</div>';
      if (!isActive) {
        h += '<div class="v7acts">'
          + '<button type="button" class="v7btn primary" data-act="setactive" data-dog="' + esc(d.id) + '">🐾 대표로 산책</button>'
          + '<button type="button" class="v7btn' + (isComp ? ' on' : '') + '" data-act="companion" data-dog="' + esc(d.id) + '">' + (isComp ? '동행 해제' : '동행 추가') + '</button>'
          + '</div>';
      } else if ((state.companionIds || []).length < maxComp) {
        h += '<div class="v7hint">아래에서 다른 강아지를 <b>동행 추가</b>하면 최대 ' + maxComp + '마리까지 함께 걸어요.</div>';
      }
      h += '</div>';
    });
    h += '</div>';

    // v7 케어(목욕·건강검진·예방접종) 기록
    if (st) {
      h += '<div class="v7sec"><div class="v7sec-t">v7 돌봄 기록 — 목욕 · 건강검진 · 예방접종</div>'
        + '<div class="v7care-status">'
        + '<div class="v7care-chip' + (st.bath.count > 0 ? ' ok' : '') + '"><b>🛁 목욕 ' + st.bath.count + '회</b>' + (st.bath.lastDate ? '최근 ' + esc(st.bath.lastDate) : '아직 목욕 기록 없음') + '</div>'
        + '<div class="v7care-chip ' + (st.health.current ? 'ok' : 'due') + '"><b>🩺 건강검진 ' + (st.health.current ? '완료' : '필요') + '</b>' + (st.health.nextDueDate ? '다음 권장일 ' + esc(st.health.nextDueDate) + ' (D-' + st.health.daysLeft + ')' : '미기록 · 다음 권장일 +180일') + '</div>'
        + '<div class="v7care-chip ' + (st.vaccine.current ? 'ok' : 'due') + '"><b>💉 예방접종 ' + (st.vaccine.current ? '완료' : '필요') + '</b>' + (st.vaccine.nextDueDate ? '다음 권장일 ' + esc(st.vaccine.nextDueDate) + ' (D-' + st.vaccine.daysLeft + ')' : '미기록 · 다음 권장일 +365일') + '</div>'
        + '<div class="v7care-chip ' + (st.safeWalkBonus.active ? 'ok' : '') + '"><b>🛡 안전 산책 보너스</b>' + (st.safeWalkBonus.active ? '발동 중 · 점수 ×' + st.safeWalkBonus.mul : '검진·접종 둘 다 유효하면 점수 ×' + root.V7Care.SAFE_WALK_MUL) + '</div>'
        + '</div><div class="v7acts">'
        + '<button type="button" class="v7btn" data-act="quick" data-care="bath">🛁 목욕하기</button>'
        + '<button type="button" class="v7btn" data-act="quick" data-care="health">🩺 건강검진 체크</button>'
        + '<button type="button" class="v7btn" data-act="quick" data-care="vaccine">💉 예방접종 체크</button>'
        + '</div></div>';
    }

    var near = nearPoopObj();
    h += '<div class="v7sec"><div class="v7sec-t">배변 정리</div>'
      + '<div class="v7row"><span data-live="nearpoop">' + (near ? '근처에 치울 배변 1곳 · 패드 ' + (state.inventory.pad || 0) + '장' : '근처에 치울 배변이 없어요') + '</span>'
      + '<button type="button" class="v7btn" data-act="clean" data-live="cleanbtn"' + (near && (state.inventory.pad || 0) > 0 ? '' : ' disabled') + '>🧻 정리 (+' + (w.poopCleanCoins || 3) + '코인)</button></div>'
      + '<div class="v7hint">산책 중 배변이 생기면 근처에서 <b>정리</b>하세요. 패드 1장 소모, <b>+3코인 · +점수 · 콤보 +1</b>. (누적 ' + (state.collection.poopCleaned || 0) + '회 · 전체 배변 ' + state.poops.length + '곳)</div></div>';

    h += '<div class="v7sec"><div class="v7sec-t">강아지 추가 (입양 · 20견종)</div>'
      + '<div class="v7row"><input id="v7AddName" class="v7inp" type="text" maxlength="10" placeholder="이름 (비우면 자동)">'
      + '<select id="v7AddBreed" class="v7inp">' + breedList().map(function (b) { return '<option value="' + esc(b.id) + '">' + esc((b.icon || '🐕') + ' ' + b.name + (b.sizeClass ? ' · ' + (SIZE_LABEL[b.sizeClass] || b.sizeClass) : '')) + '</option>'; }).join('') + '</select>'
      + '<select id="v7AddSex" class="v7inp"><option value="male">♂ 수컷</option><option value="female">♀ 암컷</option></select></div>'
      + '<button type="button" class="v7btn primary" data-act="adddog">➕ 새 강아지 맞이하기</button>'
      + '<div class="v7hint">입양은 무료 · 최대 ' + maxDogs + '마리까지 키울 수 있어요.</div></div>';

    ui.panelBody.innerHTML = h;
    refreshLive();
  }

  function renderShop() {
    var V6Shop = root.V6Shop;
    var ads = root.V7Ads;
    var h = '<div class="v7tabs">'
      + '<button type="button" class="v7tab' + (shopTab === 'shop' ? ' on' : '') + '" data-act="shoptab" data-tab="shop">🛍 상점</button>'
      + '<button type="button" class="v7tab' + (shopTab === 'cart' ? ' on' : '') + '" data-act="shoptab" data-tab="cart">🧺 장바구니 (' + V6Shop.cartCount(state) + ')</button>'
      + '<button type="button" class="v7tab' + (shopTab === 'inv' ? ' on' : '') + '" data-act="shoptab" data-tab="inv">🎒 장착·인벤토리</button>'
      + '</div>';

    if (shopTab === 'shop') {
      h += '<div class="v7coinsline">보유 코인 <b>🪙 ' + state.coins + '</b> · 점수 <b>⭐ ' + state.score + '</b> · 가상 코인 목업(실결제 없음)</div>';
      if (ads) h += '<div class="v7ad-banner">' + ads.badgeHtml('spon_shop_featured_shelf') + '</div>';
      h += '<div class="v7shop">';
      V6Shop.items().forEach(function (it) {
        var owned = V6Shop.ownedCount(state, it.id);
        var inCart = V6Shop.cartLine(state, it.id);
        var dup = (V6Shop.isDurable(it) && (owned > 0 || inCart));
        var badge = ads ? ads.itemBadgeHtml(it) : '';
        h += '<div class="v7item" data-sponsor-slot="' + esc(it.sponsorSlotId || '') + '">'
          + '<div class="v7item-top">' + iconHtml(it) + '<div class="v7item-name">' + esc(it.name) + '<small>' + esc(categoryLabel(it)) + '</small></div><div class="v7price">🪙 ' + it.price + '</div></div>'
          + '<div class="v7item-desc">' + esc(it.desc) + '</div>' + (badge ? '<div>' + badge + '</div>' : '')
          + '<div class="v7item-foot"><span class="v7own">' + (owned > 0 ? '보유 ' + owned : (inCart ? '장바구니 ' + inCart.qty : '미보유')) + '</span>'
          + '<button type="button" class="v7btn primary" data-act="addcart" data-item="' + esc(it.id) + '"' + (dup ? ' disabled' : '') + '>장바구니 담기</button></div></div>';
      });
      h += '</div>';
    } else if (shopTab === 'cart') {
      var total = V6Shop.cartTotal(state);
      h += '<div class="v7coinsline">보유 코인 <b>🪙 ' + state.coins + '</b> · 합계 <b>🪙 ' + total + '</b>' + (total > state.coins ? ' <span class="v7warn">부족 ' + (total - state.coins) + '코인</span>' : '') + '</div>';
      if (!state.cart.length) h += '<div class="v7empty">장바구니가 비어 있어요. 상점 탭에서 필요한 물건을 담아 보세요.</div>';
      else {
        state.cart.forEach(function (line) {
          var it = V6Shop.getItem(line.itemId); if (!it) return;
          h += '<div class="v7cartline" data-sponsor-slot="' + esc(it.sponsorSlotId || '') + '">' + iconHtml(it) + '<div class="v7cart-info"><b>' + esc(it.name) + '</b><small>🪙 ' + it.price + ' × ' + line.qty + ' = ' + (it.price * line.qty) + '</small>' + (ads ? ads.itemBadgeHtml(it) : '') + '</div>'
            + '<div class="v7qty"><button type="button" class="v7btn sq" data-act="qty" data-item="' + esc(it.id) + '" data-delta="-1">−</button>'
            + '<span>' + line.qty + '</span>'
            + '<button type="button" class="v7btn sq" data-act="qty" data-item="' + esc(it.id) + '" data-delta="1">＋</button></div>'
            + '<button type="button" class="v7btn danger sq" data-act="remove" data-item="' + esc(it.id) + '">✕</button></div>';
        });
        h += '<div class="v7row end"><button type="button" class="v7btn" data-act="cartclear">비우기</button><button type="button" class="v7btn primary" data-act="checkout">🪙 ' + total + ' 결제하고 받기</button></div>';
      }
    } else {
      // 장착 퀵 패널 + 인벤토리 카드
      h += '<div class="v7sec"><div class="v7sec-t">빠른 장착</div><div class="v7acts">'
        + quickEquipBtn('sweater') + quickEquipBtn('raincoat') + quickEquipBtn('umbrella') + quickEquipBtn('stroller')
        + '</div></div>';
      var ownedIds = Object.keys(state.inventory || {}).filter(function (id) { return (state.inventory[id] || 0) > 0; });
      if (!ownedIds.length) h += '<div class="v7empty">인벤토리가 비어 있어요. 상점에서 물건을 사 보세요.</div>';
      ownedIds.forEach(function (id) {
        var it = V6Shop.getItem(id); if (!it) return;
        var qty = state.inventory[id]; var eq = V6Shop.isEquipped(state, id);
        var btns = '';
        if (it.category === 'gear') btns += '<button type="button" class="v7btn' + (eq ? ' on' : '') + '" data-act="equip" data-item="' + esc(id) + '">' + (eq ? '장착 해제' : '장착') + '</button>';
        else if (it.category === 'consumable' && ['snack', 'water', 'medicine'].indexOf(id) >= 0) btns += '<button type="button" class="v7btn primary" data-act="useitem" data-item="' + esc(id) + '">' + esc(root.V6State.activeDog(state) ? root.V6State.activeDog(state).name : '강아지') + '에게 사용</button>';
        else if (id === 'pad') btns += '<span class="v7own">배변 정리 시 자동 사용</span>';
        else if (id === 'toy') btns += '<span class="v7own">놀기 시 자동 효과</span>';
        h += '<div class="v7cartline" data-sponsor-slot="' + esc(it.sponsorSlotId || '') + '">' + iconHtml(it) + '<div class="v7cart-info"><b>' + esc(it.name) + (eq ? ' <span class="v7tag on">장착중</span>' : '') + '</b><small>' + esc(it.desc) + '</small>' + (ads ? ads.itemBadgeHtml(it) : '') + '</div><span class="v7qty-num">×' + qty + '</span>' + btns + '</div>';
      });
    }
    ui.panelBody.innerHTML = h;
  }

  function categoryLabel(it) {
    if (it.category === 'gear') return '장착 장비';
    if (it.category === 'toy') return '장난감';
    return '소모품';
  }

  function renderEnv() {
    var c = cfg().env; var V6EnvCore = root.V6EnvCore; var V6Shop = root.V6Shop;
    var wdef = V6EnvCore.weatherDef(state.env.weather), tdef = V6EnvCore.timeDef(state.env.timeOfDay);
    var dog = root.V6State.activeDog(state); var cond = root.V6State.condition(dog);
    var h = '';
    h += '<div class="v7sec"><div class="v7sec-t">날씨 (수동 토글)</div><div class="v7seg wrap">';
    c.weathers.forEach(function (w) {
      h += '<button type="button" data-act="weather" data-weather="' + esc(w.id) + '" class="' + (state.env.weather === w.id ? 'on' : '') + '">' + esc(w.icon + ' ' + w.name) + '</button>';
    });
    h += '</div></div>';
    h += '<div class="v7sec"><div class="v7sec-t">시간대 (수동 토글)</div><div class="v7seg wrap">';
    c.times.forEach(function (t) {
      h += '<button type="button" data-act="time" data-time="' + esc(t.id) + '" class="' + (state.env.timeOfDay === t.id ? 'on' : '') + '">' + esc(t.icon + ' ' + t.name) + '</button>';
    });
    h += '</div></div>';
    h += '<div class="v7sec"><div class="v7row"><button type="button" class="v7btn' + (state.env.auto ? ' on' : '') + '" data-act="auto">' + (state.env.auto ? '🔄 자동 순환 켜짐' : '⏸ 자동 순환 꺼짐') + '</button></div>'
      + '<div class="v7hint">자동 순환: 날씨 ' + c.autoCycle.weatherEverySec + '초 · 시간대 ' + c.autoCycle.timeEverySec + '초마다 전환. 수동 버튼을 누르면 해당 타이머가 초기화됩니다.</div></div>';
    h += '<div class="v7sec"><div class="v7sec-t">지금 환경</div>'
      + '<div class="v7kv"><span>기온</span><b>' + state.env.tempC.toFixed(1) + '°C</b></div>'
      + '<div class="v7kv"><span>날씨 · 시간</span><b>' + esc(wdef.icon + ' ' + wdef.name + ' · ' + tdef.name) + '</b></div>'
      + '<div class="v7kv"><span>' + esc(dog ? dog.name : '강아지') + ' 체온</span><b>' + (dog ? dog.stats.bodyTemp.toFixed(1) : '--') + '°C · ' + esc(cond.icon + ' ' + cond.label) + '</b></div>'
      + '<div class="v7kv"><span>젖음 정도</span><b>' + Math.round((state.env.wetness || 0) * 100) + '%</b></div>'
      + '<div class="v7kv"><span>비옷 · 우산</span><b>' + (V6Shop.rainProtected(state) ? '비옷 착용' : '비옷 없음') + ' · ' + (state.equipped.umbrella === 'umbrella' ? '우산 장착' : '우산 없음') + '</b></div>'
      + '<div class="v7hint">비 올 때 비옷이 없으면 젖어서 체온·기분이 떨어져요. 의류는 추울 때 체온 보정 +' + (c.dogTemp.clothingBonus || 1.6) + '°C, 비옷은 젖음 차단 +' + (c.dogTemp.raincoatBonus || 1.0) + '°C.</div></div>';
    h += '<div class="v7sec"><div class="v7sec-t">빠른 장착</div><div class="v7acts">'
      + quickEquipBtn('sweater') + quickEquipBtn('raincoat') + quickEquipBtn('umbrella') + quickEquipBtn('stroller')
      + '</div></div>';
    h += '<div class="v7sec"><div class="v7sec-t">저장</div><button type="button" class="v7btn danger" data-act="reset">🗑 저장 초기화</button>'
      + '<div class="v7hint">강아지·코인·점수·인벤토리·케어 기록·채팅 기록을 모두 지우고 처음 상태로 되돌립니다. (localStorage 자동 저장 중)</div></div>';
    ui.panelBody.innerHTML = h;
  }

  function quickEquipBtn(itemId) {
    var it = root.V6Shop.getItem(itemId); if (!it) return '';
    var owned = root.V6Shop.ownedCount(state, itemId) > 0; var eq = root.V6Shop.isEquipped(state, itemId);
    return '<button type="button" class="v7btn' + (eq ? ' on' : '') + '" data-act="equip" data-item="' + esc(itemId) + '"' + (owned ? '' : ' disabled') + '>' + esc((it.iconFallback || '') + ' ' + it.name + ' ' + (owned ? (eq ? '해제' : '장착') : '미보유')) + '</button>';
  }

  function renderChat() {
    var h = '<div class="v7chat-log" id="v7ChatLog"></div>'
      + '<div class="v7chat-status" id="v7ChatStatus">💬 로컬 목업 모드 · 동네 주민이 날씨·강아지·산책 위치에 반응해요</div>'
      + '<div class="v7chat-input"><input id="v7ChatInput" type="text" maxlength="200" placeholder="동네 주민에게 한마디…" value="' + esc(chatDraft) + '">'
      + '<button type="button" class="v7btn primary" data-act="sendchat">전송</button></div>';
    ui.panelBody.innerHTML = h;
    var log = $('v7ChatLog');
    if (log) state.chat.forEach(function (m) { log.appendChild(chatMsgEl(m)); });
    scrollChatBottom();
  }

  function chatMsgEl(m) {
    var div = document.createElement('div');
    div.className = 'v7msg from-' + (m.from || 'npc');
    div.innerHTML = '<span class="v7msg-meta"><b>' + esc(m.nick || (m.from === 'user' ? '나' : '주민')) + '</b> <time>' + esc(root.V6ChatCore.timestampLabel(m.ts)) + '</time></span>'
      + '<span class="v7msg-text">' + esc(m.text) + '</span>';
    return div;
  }
  function scrollChatBottom() {
    var log = $('v7ChatLog');
    if (log) log.scrollTop = log.scrollHeight;
  }
  function sendChat() {
    var inp = $('v7ChatInput'); if (!inp) return;
    var txt = inp.value;
    if (!txt.trim()) return;
    chatDraft = ''; inp.value = '';
    root.V6Chat.send(txt);
    inp.focus();
  }

  function onChatChange(msg, status) {
    if (status) {
      var st = $('v7ChatStatus');
      if (st) st.textContent = status === 'connected' ? '💬 로컬 목업 모드 · 연결됨' : '💬 연결 상태: ' + status;
      return;
    }
    if (!msg) return;
    if (panel === 'chat') {
      var log = $('v7ChatLog');
      if (log) { log.appendChild(chatMsgEl(msg)); scrollChatBottom(); }
    } else if (msg.from === 'npc') {
      chatUnread += 1;
    }
    updateStatusBar();
    saveSoon();
  }

  // ------------------------------------------------------------------ 라이브 갱신
  function refreshLive() {
    if (!ui.panel || ui.panel.classList.contains('hidden') || !ui.panelBody) return;
    var V6S = root.V6State;
    ui.panelBody.querySelectorAll('[data-live]').forEach(function (el) {
      var key = el.getAttribute('data-live');
      var m;
      if ((m = /^bar-(.+)-([a-z]+)$/.exec(key))) {
        var d = V6S.getDog(state, m[1]); if (d) el.style.width = clamp(d.stats[m[2]], 0, 100) + '%';
      } else if ((m = /^num-(.+)-([a-z]+)$/.exec(key))) {
        var d2 = V6S.getDog(state, m[1]); if (d2) el.textContent = String(Math.round(d2.stats[m[2]]));
      } else if ((m = /^cond-(.+)$/.exec(key))) {
        var d3 = V6S.getDog(state, m[1]);
        if (d3) { var c = V6S.condition(d3); el.textContent = c.icon + ' ' + c.label + ' · 체온 ' + d3.stats.bodyTemp.toFixed(1) + '°C'; }
      } else if (key === 'nearpoop') {
        var near = nearPoopObj();
        el.textContent = near ? '근처에 치울 배변 1곳 · 패드 ' + (state.inventory.pad || 0) + '장' : '근처에 치울 배변이 없어요';
      } else if (key === 'cleanbtn') {
        el.disabled = !(nearPoopObj() && (state.inventory.pad || 0) > 0);
      }
    });
  }

  function nearPoopObj() {
    if (!nearPoopId) return null;
    for (var i = 0; i < state.poops.length; i++) if (state.poops[i].id === nearPoopId) return state.poops[i];
    return null;
  }

  // ------------------------------------------------------------------ 액션 처리
  function handleAction(act, el) {
    var V6S = root.V6State, V6Shop = root.V6Shop;
    var r;
    switch (act) {
      case 'gender':
        setGender(el.getAttribute('data-gender')); renderPanel(); break;
      case 'setactive':
        r = V6S.setActiveDog(state, el.getAttribute('data-dog'));
        if (r.ok) { charDirty = true; var d0 = V6S.activeDog(state); showToast('🐾 ' + (d0 ? d0.name : '강아지') + '가 대표견이 되었어요'); }
        renderPanel(); saveSoon(); break;
      case 'companion':
        r = V6S.toggleCompanion(state, el.getAttribute('data-dog'));
        if (r.ok) { charDirty = true; var d1 = V6S.getDog(state, el.getAttribute('data-dog')); showToast((r.added ? '🐕‍🦺 ' + (d1 ? d1.name : '') + ' 동행 추가!' : '동행 해제')); }
        else showToast(errText(r));
        renderPanel(); saveSoon(); break;
      case 'interact':
        doInteract(el.getAttribute('data-dog'), el.getAttribute('data-action'));
        renderPanel(); break;
      case 'quick':
        quickAction(el.getAttribute('data-care')); break;
      case 'clean':
        quickAction('poop'); break;
      case 'adddog':
        r = V6S.addDog(state, { name: ($('v7AddName') || {}).value || '', breed: ($('v7AddBreed') || {}).value || 'shiba', sex: ($('v7AddSex') || {}).value || 'male' });
        if (r.ok) {
          charDirty = true;
          var bsel = V6S.findBreed(r.dog.breed) || {};
          showToast('🎉 새 가족 ' + r.dog.name + ' (' + (bsel.icon || '🐕') + ' ' + (bsel.name || r.dog.breed) + ') 입양!');
          root.V6Chat.npcEvent(state, Object.assign(chatContext(), { event: 'addDog', dogName: r.dog.name, dogBreed: r.dog.breed }));
        } else showToast(errText(r));
        renderPanel(); saveSoon(); break;
      case 'shoptab':
        shopTab = el.getAttribute('data-tab'); renderPanel(); break;
      case 'addcart':
        r = V6Shop.cartAdd(state, el.getAttribute('data-item'), 1);
        if (r.ok) showToast('🧺 장바구니에 담았어요'); else showToast(errText(r));
        renderPanel(); saveSoon(); break;
      case 'qty':
        var line = V6Shop.cartLine(state, el.getAttribute('data-item'));
        if (line) V6Shop.cartSetQty(state, line.itemId, line.qty + (parseInt(el.getAttribute('data-delta'), 10) || 0));
        renderPanel(); saveSoon(); break;
      case 'remove':
        V6Shop.cartRemove(state, el.getAttribute('data-item')); renderPanel(); saveSoon(); break;
      case 'cartclear':
        V6Shop.cartClear(state); renderPanel(); saveSoon(); break;
      case 'checkout':
        r = V6Shop.checkout(state);
        if (r.ok) {
          showToast('🛍 구매 완료! -' + r.total + '코인 · ' + r.bought.map(function (b) { return b.name + '×' + b.qty; }).join(', '), 3000);
          if (root.V7_SFX) root.V7_SFX('coin');
          charDirty = true; shopTab = 'inv';
        } else showToast(errText(r));
        renderPanel(); saveSoon(); break;
      case 'equip':
        r = V6Shop.equip(state, el.getAttribute('data-item'));
        if (r.ok) {
          charDirty = true;
          var it = V6Shop.getItem(r.itemId);
          if (root.V7_SFX) root.V7_SFX('equip');
          showToast((r.equipped ? '장착: ' : '해제: ') + (it ? it.name : r.itemId));
        } else showToast(errText(r));
        renderPanel(); saveSoon(); break;
      case 'useitem':
        r = V6Shop.useItem(state, state.activeDogId, el.getAttribute('data-item'));
        if (r.ok) {
          var it2 = V6Shop.getItem(el.getAttribute('data-item'));
          showToast((it2 ? it2.iconFallback + ' ' + it2.name : '사용') + ' 완료 · ' + effText(r.applied));
          charDirty = true;
        } else showToast(errText(r));
        renderPanel(); saveSoon(); break;
      case 'weather':
        var wid = el.getAttribute('data-weather');
        root.V6EnvCore.setWeather(state.env, wid, true);
        applyEnv(); renderPanel(); saveSoon();
        showToast((root.V6EnvCore.weatherDef(wid).icon || '') + ' 날씨: ' + root.V6EnvCore.weatherDef(wid).name);
        if (wid === 'rain') root.V6Chat.npcEvent(state, Object.assign(chatContext(), { event: 'rainStart' }));
        break;
      case 'time':
        var tid = el.getAttribute('data-time');
        root.V6EnvCore.setTime(state.env, tid, true);
        applyEnv(); renderPanel(); saveSoon();
        showToast((root.V6EnvCore.timeDef(tid).icon || '') + ' 시간대: ' + root.V6EnvCore.timeDef(tid).name);
        break;
      case 'auto':
        state.env.auto = !state.env.auto; renderPanel(); saveSoon();
        showToast(state.env.auto ? '🔄 자동 순환을 켰어요' : '⏸ 자동 순환을 껐어요');
        break;
      case 'reset':
        if (typeof root.confirm === 'function' && !root.confirm('저장된 모든 진행(강아지·코인·점수·인벤토리·케어 기록·채팅)을 지우고 처음부터 시작할까요?')) break;
        state = root.V6State.reset(root.localStorage);
        if (root.V7Care && root.V7Care.ensureCare) root.V7Care.ensureCare(state);
        nearPoopId = null; lastPos.x = NaN; lastPos.z = NaN; chatDraft = ''; chatUnread = 0; shopTab = 'shop';
        if (judge) judge.reset();
        applyEnv(); charDirty = true;
        root.V6State.save(state, root.localStorage);
        renderPanel(); updateStatusBar(); updateCareBar();
        root.V6Chat.npcEvent(state, Object.assign(chatContext(), { event: 'greet' }));
        showToast('🗑 저장을 초기화했어요');
        break;
      case 'sendchat':
        sendChat(); break;
      default: break;
    }
  }

  function doInteract(dogId, action) {
    var V6S = root.V6State;
    var def = cfg().interactions[action];
    var r = V6S.interact(state, dogId, action);
    if (r.ok) {
      showToast((def ? def.icon + ' ' + def.label : action) + ' 완료 · ' + effText(r.applied));
      if (H.Sound) { if (action === 'pet' && H.Sound.bark) H.Sound.bark(); else if (H.Sound.pop) H.Sound.pop(); }
      if (root.V7_SFX) root.V7_SFX(action === 'snack' || action === 'pet' ? 'bark' : 'coin');
      if (action === 'snack' && root.V7_MODELS && root.V7_MODELS.triggerEat) root.V7_MODELS.triggerEat(dogId);
      charDirty = true; saveNow();
    } else showToast(errText(r));
    updateCareBar();
    return r;
  }

  function effText(applied) {
    if (!applied) return '';
    var NAMES = { satiety: '포만감', hydration: '수분', cleanliness: '청결', mood: '기분', health: '건강' };
    var parts = [];
    for (var k in applied) {
      if (k === 'bodyTemp') parts.push('체온 ' + Number(applied.bodyTemp).toFixed(1) + '°C');
      else {
        var v = applied[k];
        parts.push((NAMES[k] || k) + ' ' + (v >= 0 ? '+' : '') + Math.round(v));
      }
    }
    return parts.join(' · ');
  }

  function errText(r) {
    if (!r) return '실행할 수 없어요';
    switch (r.reason) {
      case 'cooldown': return '아직 쿨다운이에요 (' + r.waitSec + '초)';
      case 'no_item': return '인벤토리에 없어요 — 상점에서 구매하세요';
      case 'no_pad': return '배변패드가 없어요 — 상점에서 구매하세요';
      case 'max_dogs': return '강아지는 최대 ' + r.maxDogs + '마리까지 키울 수 있어요';
      case 'max_companions': return '동행견은 최대 ' + r.maxCompanions + '마리까지 가능해요';
      case 'active_dog': return '대표견은 이미 함께 산책 중이에요';
      case 'insufficient_coins': return '코인이 부족해요 (부족 ' + r.short + '코인)';
      case 'already_owned': return '이미 보유 중이에요';
      case 'empty_cart': return '장바구니가 비어 있어요';
      case 'not_owned': return '아직 보유하지 않았어요';
      case 'not_equippable': return '장착할 수 없는 아이템이에요';
      case 'not_found': return '대상을 찾지 못했어요';
      case 'no_dog': return '강아지가 없어요';
      case 'up_to_date': return '이미 최신 기록이에요';
      case 'unknown_kind': return '알 수 없는 케어 종류예요';
      default: return '할 수 없어요 (' + (r.reason || 'unknown') + ')';
    }
  }

  // ------------------------------------------------------------------ 무단횡단 경고 / 감점
  function showCrosswalkBanner(ev, res) {
    if (!ui.banner) return;
    lastBanner = { at: G() ? G().clock : 0, roadName: ev.roadName || '', penalty: res.penalty, comboBefore: res.comboBefore, until: (G() ? G().clock : 0) + 3.0 };
    if (ui.bannerSub) {
      var roadTxt = ev.roadName ? (ev.roadName + ' · ') : '';
      ui.bannerSub.textContent = roadTxt + '점수 −' + res.penalty + '점' + (res.comboBefore > 0 ? ' · 안전 산책 콤보 ' + res.comboBefore + '→0' : ' · 안전 산책 콤보 초기화');
    }
    ui.banner.classList.remove('hidden');
    // 다음 프레임에 transition 이 걸리도록 강제 리플로우 없이 클래스 추가
    ui.banner.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () {
      if (ui.banner) { ui.banner.classList.remove('show'); ui.banner.classList.add('hidden'); }
      bannerTimer = null;
    }, 3000);
  }

  function handleJaywalk(ev) {
    var res = root.V6State.applyJaywalkPenalty(state, ev);
    lastJaywalk = res;
    showCrosswalkBanner(ev, res);
    if (H.Sound && H.Sound.pop) H.Sound.pop();
    if (root.V7_SFX) root.V7_SFX('warning');
    root.V6Chat.npcEvent(state, Object.assign(chatContext(), { event: 'jaywalk' }));
    saveNow();
    updateStatusBar();
    return res;
  }

  function hideBanner() {
    if (ui.banner) { ui.banner.classList.remove('show'); ui.banner.classList.add('hidden'); }
    if (bannerTimer) { clearTimeout(bannerTimer); bannerTimer = null; }
  }

  // ------------------------------------------------------------------ HUD / 토스트
  function updateStatusBar() {
    if (!ui.coins) return;
    var w = root.V6EnvCore.weatherDef(state.env.weather), t = root.V6EnvCore.timeDef(state.env.timeOfDay);
    ui.coins.textContent = '🪙 ' + state.coins;
    if (ui.score) ui.score.textContent = '⭐ ' + (state.score || 0) + '점';
    if (ui.combo) {
      ui.combo.textContent = '🔥 콤보 ' + (state.safeWalkCombo || 0);
      ui.combo.classList.toggle('hot', (state.safeWalkCombo || 0) >= 3);
    }
    ui.weather.textContent = w.icon + ' ' + w.name;
    ui.time.textContent = t.icon + ' ' + t.name;
    ui.temp.textContent = state.env.tempC.toFixed(1) + '°C';
    var S = walker();
    if (ui.spot) {
      if (spots.length && S) {
        var sp = spots[(state.collection.spotIndex || 0) % spots.length];
        var d = Math.hypot(S.x - sp.x, S.z - sp.z);
        var mode = G() ? G().mode : 'menu';
        ui.spot.textContent = '🐾 스팟 ' + ((mode === 'walk') ? (d > 1000 ? (d / 1000).toFixed(1) + 'km' : Math.round(d) + 'm') : '--');
      } else ui.spot.textContent = '🐾 스팟 --';
    }
    var badge = $('v7ChatBadge');
    if (badge) { badge.classList.toggle('hidden', chatUnread <= 0); badge.textContent = chatUnread > 9 ? '9+' : String(chatUnread); }
    if (H && H.setHudScore) H.setHudScore(state.score || 0, state.safeWalkCombo || 0);
    if (H && H.setNextSpot) H.setNextSpot(spots.length ? spots[(state.collection.spotIndex || 0) % spots.length] : null);
  }

  function showToast(text, ms) {
    if (!ui.toast) return;
    ui.toast.textContent = text;
    ui.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { ui.toast.classList.remove('show'); }, ms || 2200);
  }

  // ------------------------------------------------------------------ 환경 적용/콜백
  function applyEnv() {
    state.env.tempC = root.V6EnvCore.computeTempC(state.env.timeOfDay, state.env.weather);
    if (root.V6Env.state.attached) root.V6Env.apply(state.env.timeOfDay, state.env.weather);
    if (H && H.syncThemeUi) H.syncThemeUi(state.env.timeOfDay);
    charDirty = true;
  }

  function onThemeChanged(name) {
    if (!inited) return;
    if (!root.V6EnvCore.timeDef(name) || root.V6EnvCore.timeDef(name).id !== name) return;
    if (state.env.timeOfDay !== name) {
      state.env.timeOfDay = name;
      state.env.timeTimer = 0;
      saveSoon();
    }
    applyEnv();
    updateStatusBar();
  }

  function onRespawn() {
    if (!inited) return;
    lastPos.x = NaN; lastPos.z = NaN;
    if (judge) judge.reset();
    hideBanner();
  }

  function chatContext() {
    var dog = root.V6State.activeDog(state);
    var tdef = root.V6EnvCore.timeDef(state.env.timeOfDay);
    return {
      weather: state.env.weather, timeOfDay: state.env.timeOfDay, timeName: tdef.name,
      tempC: state.env.tempC,
      dogName: dog ? dog.name : '강아지', dogBreed: dog ? dog.breed : 'shiba',
      breedName: dog ? ((root.V6State.findBreed(dog.breed) || {}).name || '강아지') : '강아지',
      place: nearestPlaceName()
    };
  }

  function nearestPlaceName() {
    var lm = (H && H.DATA && H.DATA.landmarks) || [];
    var S = walker(); if (!S) return '중산초 앞';
    var best = null, bestScore = 1e9;
    for (var i = 0; i < lm.length; i++) {
      var L = lm[i]; if (!L.name) continue;
      var d = Math.hypot(S.x - L.x, S.z - L.z);
      var score = Math.max(0, d - (L.r || 0) * 0.5);
      if (score < bestScore) { bestScore = score; best = L; }
    }
    if (best && bestScore < 260) return best.name;
    return '중산초 앞';
  }

  // ------------------------------------------------------------------ 저장
  function saveSoon() { dirty = true; }
  function saveNow() { if (!state) return; dirty = false; root.V6State.save(state, root.localStorage); }

  // ------------------------------------------------------------------ 프레임 틱
  function tick(dt) {
    if (!inited) return;
    dt = Math.min(dt || 0, 0.1);
    var g = G(), S = walker(); if (!S || !g) return;
    var playing = g.mode === 'walk';

    // 1) 환경 자동 순환
    var auto = state.env.auto && playing && panel !== 'env' ? true : (state.env.auto && playing);
    var envEvents = root.V6EnvCore.step(state.env, playing ? dt : 0, { auto: auto });
    if (envEvents.length) {
      for (var i = 0; i < envEvents.length; i++) {
        var ev = envEvents[i];
        if (ev.type === 'weather') {
          applyEnv();
          var wdef = root.V6EnvCore.weatherDef(ev.id);
          showToast(wdef.icon + ' 날씨가 ' + wdef.name + '(으)로 바뀌었어요');
          if (ev.id === 'rain') root.V6Chat.npcEvent(state, Object.assign(chatContext(), { event: 'rainStart' }));
          else if (ev.prev === 'rain') root.V6Chat.npcEvent(state, Object.assign(chatContext(), { event: 'clearUp' }));
          saveSoon();
        } else if (ev.type === 'time') {
          applyEnv();
          var tdef = root.V6EnvCore.timeDef(ev.id);
          showToast(tdef.icon + ' 시간대가 ' + tdef.name + '(으)로 바뀌었어요');
          saveSoon();
        }
      }
      if (panel === 'env') renderPanel();
    }

    // 2) 산책 거리 마일스톤 + 산책 시간 점수
    if (playing) {
      if (isFinite(lastPos.x)) {
        var dx = S.x - lastPos.x, dz = S.z - lastPos.z;
        var dist = Math.hypot(dx, dz);
        if (dist > 0.0001 && dist < 8) {
          state.collection = state.collection || {};
          state.collection.distance = (state.collection.distance || 0) + dist;
          var mev = root.V6State.recordDistance(state, dist);
          if (mev.length) {
            for (var mi = 0; mi < mev.length; mi++) {
              showToast('🐾 산책 ' + Math.round(mev[mi].at) + 'm 달성! +' + mev[mi].coins + '코인 · +' + mev[mi].score + '점 (콤보 ×' + mev[mi].combo + ')', 2400);
              if (H.Sound && H.Sound.chime) H.Sound.chime();
              root.V6Chat.npcEvent(state, Object.assign(chatContext(), { event: 'milestone' }));
            }
            dirty = true;
          }
          var tev = root.V6State.addWalkTime(state, dt);
          for (var ti = 0; ti < tev.length; ti++) { showToast('⏱ 산책 시간 보너스 +' + tev[ti].score + '점', 1500); dirty = true; }
          if (mev.length || tev.length) { if (panel === 'dogs') refreshLive(); updateStatusBar(); }
        }
      }
      lastPos.x = S.x; lastPos.z = S.z;
    } else { lastPos.x = NaN; lastPos.z = NaN; }

    // 3) 강아지 상태 틱
    var ctx = { walking: playing, weatherId: state.env.weather, timeOfDay: state.env.timeOfDay, tempC: state.env.tempC };
    var events = root.V6State.tick(state, playing ? dt : 0, ctx);
    for (var ei = 0; ei < events.length; ei++) {
      var pe = events[ei];
      var dog = root.V6State.getDog(state, pe.dogId);
      if (pe.type === 'poop') {
        var yaw = S.yaw;
        var idx = 0; state.poops.forEach(function (p) { if (p.dogId === pe.dogId) idx++; });
        var back = 0.55 + (idx % 3) * 0.35;
        var side = 0.32 + idx * 0.28;
        var px = S.x - Math.sin(yaw) * back + Math.cos(yaw) * side;
        var pz = S.z + Math.cos(yaw) * back + Math.sin(yaw) * side;
        root.V6State.spawnPoop(state, pe.dogId, px, pz);
        charDirty = true; dirty = true;
        showToast('💩 ' + (dog ? dog.name : '강아지') + '가 배변했어요! 근처에서 🧻 배변 치우기 버튼을 누르세요');
        root.V6Chat.npcEvent(state, Object.assign(chatContext(), { event: 'poop' }));
      } else if (pe.type === 'cold') {
        var clockNow = (state.clock || 0);
        if (clockNow - lastColdToastAt > 18) {
          lastColdToastAt = clockNow;
          showToast('🥶 ' + (dog ? dog.name : '강아지') + '가 추워해요 — 의류·비옷을 챙겨 주세요');
          root.V6Chat.npcEvent(state, Object.assign(chatContext(), { event: 'cold' }));
        }
      }
    }

    // 4) 미니 스팟 / 배변 근접
    if (playing && spots.length) {
      var si = (state.collection.spotIndex || 0) % spots.length;
      var sp = spots[si];
      var sdist = Math.hypot(S.x - sp.x, S.z - sp.z);
      if (sdist < ((cfg().walk && cfg().walk.spotRadius) || 9)) {
        var hres = root.V6State.hitSpot(state, si, spots.length);
        if (hres.ok) {
          showToast('🐾 ' + sp.label + ' 스팟 도착! +' + hres.coins + '코인 · +' + hres.score + '점 (콤보 ×' + hres.combo + ')', 2600);
          if (H.Sound && H.Sound.chime) H.Sound.chime();
          root.V6Chat.npcEvent(state, Object.assign(chatContext(), { event: 'spot', place: sp.label }));
          saveSoon();
        }
      }
    }
    nearPoopId = null;
    var rad = (cfg().walk && cfg().walk.poopCleanRadius) || 6;
    var bestD = 1e9;
    for (var pi = 0; pi < state.poops.length; pi++) {
      var pp = state.poops[pi];
      var pd = Math.hypot(S.x - pp.x, S.z - pp.z);
      if (pd < rad && pd < bestD) { bestD = pd; nearPoopId = pp.id; }
    }

    // 5) OSM 횡단보도 판정 (무단횡단 감점 + 콤보 리셋 / 안전 횡단 보너스)
    if (judge && playing) {
      var cwEv = judge.update(S.x, S.z, dt);
      if (cwEv) {
        if (cwEv.type === 'jaywalk') handleJaywalk(cwEv);
        else if (cwEv.type === 'crosswalk-complete') {
          var cres = root.V6State.applyCrosswalkSafe(state, cwEv);
          showToast('🚸 ' + (cwEv.roadName ? cwEv.roadName + ' ' : '') + '횡단보도 안전 통과! +' + cres.score + '점', 1800);
          if (H.Sound && H.Sound.chime) H.Sound.chime();
          if (root.V7_SFX) root.V7_SFX('coin');
        }
      }
    }
    // 배너 자동 숨김 (3초)
    if (ui.banner && !ui.banner.classList.contains('hidden') && lastBanner && g.clock >= lastBanner.until + 0.05) {
      ui.banner.classList.remove('show'); ui.banner.classList.add('hidden');
    }

    // 6) 펫숍(실측 펫 플래그 장소) 근접 안내
    var petSpots = (H.world && H.world.petSpots) || [];
    if (playing) {
      for (var psi = 0; psi < petSpots.length; psi++) {
        var ps = petSpots[psi];
        if (Math.hypot(S.x - ps.x, S.z - ps.z) < 12 && (lastPetSpotId !== ps.id || g.clock - lastPetSpotAt > 40)) {
          lastPetSpotId = ps.id; lastPetSpotAt = g.clock;
          var adAttr = (root.V7Ads && root.V7Ads.attributionText('spon_sign_petshop_local')) || '';
          showToast('🐾 펫숍: ' + ps.name + (ps.subtype ? ' (' + ps.subtype + ')' : '') + (adAttr ? ' · ' + adAttr : ''), 2600);
        }
      }
    }

    // 7) 캐릭터(주인 + 강아지 20견종) · 환경 연출
    root.V6Characters.setVisible(true);
    if (charDirty) { root.V6Characters.sync(state); charDirty = false; }
    root.V6Characters.setSpot(spots.length ? spots[(state.collection.spotIndex || 0) % spots.length] : null);
    root.V6Characters.update(dt, S, state);
    if (root.V6Env.update) root.V6Env.update(dt, H.camera.position);

    // 8) 동네 주민 앰비언트 채팅
    if (playing) {
      ambientAcc += dt;
      var every = (cfg().npc && cfg().npc.ambientEverySec) || 28;
      if (ambientAcc >= every) {
        ambientAcc = 0;
        root.V6Chat.npcEvent(state, chatContext());
      }
    }

    // 9) UI / 저장 주기
    uiAcc += dt;
    if (uiAcc >= 0.25) { uiAcc = 0; updateStatusBar(); updateCareBar(); if (panel) refreshLive(); }
    saveAcc += dt;
    if (saveAcc >= 4) { saveAcc = 0; if (dirty || playing) saveNow(); }
  }

  root.V6 = {
    init: init, tick: tick, onThemeChanged: onThemeChanged, onRespawn: onRespawn,
    getState: function () { return state; }, openPanel: openPanel, closePanel: closePanel,
    showToast: showToast, quickAction: quickAction, doInteract: doInteract,
    handleJaywalk: handleJaywalk, getJudge: function () { return judge; }, getCrosswalk: function () { return crosswalk; },
    getSpots: function () { return spots; }, getNearPoopId: function () { return nearPoopId; },
    getCareStatus: function () { return root.V7Care ? root.V7Care.status(state) : null; },
    getLastJaywalk: function () { return lastJaywalk; }, getLastBanner: function () { return lastBanner; },
    updateCareBar: updateCareBar, updateStatusBar: updateStatusBar, renderPanel: renderPanel,
    _forceSave: saveNow
  };
})(typeof window !== 'undefined' ? window : globalThis);
