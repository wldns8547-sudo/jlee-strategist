/* ==========================================================================
 * 우리동네 강아지 산책 v6 — v6_ui.js
 *  · v6 코어 모듈 통합: 상태·환경·상점·채팅·캐릭터를 game.js 훅에 연결
 *  · HUD 상태바(코인·날씨·시간·기온·산책 스팟), 좌측 도크 + 4개 패널(강아지/상점/환경/채팅)
 *  · 시작 화면 온보딩(주인 성별·강아지 이름·견종·성별 → 우리동네 산책 시작)
 *  · localStorage 자동 저장(4초 간격 + 주요 이벤트), 초기화 버튼
 *  · 노출 API(window.V6): init(hooks) / tick(dt) / onThemeChanged(name) / onV5DogBreed(id) / getState()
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
  var walkPhysBase = null;
  var toastTimer = null;
  var ui = {};

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function $(id) { return document.getElementById(id); }
  function cfg() { return root.V6_CATALOG_DATA; }

  // ------------------------------------------------------------------ 초기화
  function init(hooks) {
    H = hooks;
    state = root.V6State.load(root.localStorage) || root.V6State.createInitialState();
    state.env.tempC = root.V6EnvCore.computeTempC(state.env.timeOfDay, state.env.weather);

    root.V6Env.attach({ scene: H.scene, world: H.world, renderer: H.renderer, camera: H.camera, THREE: H.THREE });
    root.V6Characters.attach({ scene: H.scene, THREE: H.THREE, car: H.car });

    // 산책 미니 체크포인트: 실제 도로 교차로(route.checkpoints) 앞 n곳
    var route = (H.DATA && H.DATA.route) || { checkpoints: [] };
    var n = (cfg().walk && cfg().walk.spotCount) || 4;
    spots = (route.checkpoints || []).slice(0, n).map(function (cp) { return { x: cp.x, z: cp.z, label: cp.label }; });
    if (!spots.length && route.start) spots = [{ x: route.start.x + 30, z: route.start.z + 30, label: '정문 앞 광장' }];

    var walkPreset = (H.car.presets || []).filter(function (p) { return p.id === 'walk'; })[0];
    var wp = (walkPreset && walkPreset.phys) || { maxV: 3.4, boostV: 5.0, accel: 5.2 };
    walkPhysBase = { maxV: wp.maxV, boostV: wp.boostV, accel: wp.accel };

    buildDomRefs();
    bindGlobalUi();
    buildOnboarding();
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
    renderPanel();
    saveNow();
    inited = true;
    window.addEventListener('beforeunload', function () { saveNow(); });
  }

  function buildDomRefs() {
    ui.coins = $('v6Coins'); ui.weather = $('v6Weather'); ui.time = $('v6Time'); ui.temp = $('v6Temp'); ui.spot = $('v6Spot');
    ui.dock = $('v6Dock'); ui.panel = $('v6Panel'); ui.panelBody = $('v6PanelBody'); ui.panelTitle = $('v6PanelTitle');
    ui.toast = $('v6Toast');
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
    var closeBtn = $('v6PanelClose');
    if (closeBtn) closeBtn.addEventListener('click', closePanel);
    if (ui.panelBody) {
      ui.panelBody.addEventListener('click', function (e) {
        var t = e.target.closest ? e.target.closest('[data-act]') : null;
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
        if (e.target && e.target.id === 'v6ChatInput' && e.key === 'Enter') { e.preventDefault(); sendChat(); }
      });
      ui.panelBody.addEventListener('input', function (e) {
        if (e.target && e.target.id === 'v6ChatInput') chatDraft = e.target.value;
      });
    }
  }

  // ------------------------------------------------------------------ 온보딩(시작 화면)
  function buildOnboarding() {
    var chips = $('v6BreedChips');
    var dog = root.V6State.activeDog(state);
    if (chips) {
      chips.innerHTML = cfg().breeds.map(function (b) {
        return '<button type="button" class="v6chip' + (dog && dog.breed === b.id ? ' on' : '') + '" data-breed="' + esc(b.id) + '">' + esc(b.icon + ' ' + b.name) + '</button>';
      }).join('');
      chips.querySelectorAll('.v6chip').forEach(function (c) {
        c.addEventListener('click', function () {
          var d = root.V6State.activeDog(state);
          if (!d) return;
          root.V6State.setDogBreed(state, d.id, c.getAttribute('data-breed'));
          chips.querySelectorAll('.v6chip').forEach(function (x) { x.classList.toggle('on', x === c); });
          charDirty = true; saveSoon();
        });
      });
    }
    var seg = $('v6GenderSeg');
    if (seg) seg.querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () { setGender(b.getAttribute('data-gender')); syncOnboarding(); });
    });
    var sexSeg = $('v6SexSeg');
    if (sexSeg) sexSeg.querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () {
        var d = root.V6State.activeDog(state); if (!d) return;
        root.V6State.setDogSex(state, d.id, b.getAttribute('data-sex'));
        syncOnboarding(); charDirty = true; saveSoon();
      });
    });
    var nameInp = $('v6DogName');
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
    var seg = $('v6GenderSeg');
    if (seg) seg.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-gender') === state.owner.gender); });
    var sexSeg = $('v6SexSeg'); var dog = root.V6State.activeDog(state);
    if (sexSeg) sexSeg.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', dog && b.getAttribute('data-sex') === dog.sex); });
    var chips = $('v6BreedChips');
    if (chips) chips.querySelectorAll('.v6chip').forEach(function (x) { x.classList.toggle('on', dog && x.getAttribute('data-breed') === dog.breed); });
    var nameInp = $('v6DogName');
    if (nameInp && document.activeElement !== nameInp) nameInp.value = dog ? dog.name : '';
  }

  function startWalk() {
    var nameInp = $('v6DogName'); var dog = root.V6State.activeDog(state);
    if (nameInp && dog) { var nm = root.V6State.normalizeName(nameInp.value); if (nm) dog.name = nm; }
    closePanel();
    H.startFree();
    H.setVehicle('walk');
    saveNow();
    showToast('🐕 산책 시작! 왼쪽 버튼에서 강아지 돌봄·상점·환경·채팅을 열 수 있어요', 3000);
  }

  function setGender(g) {
    var gender = g === 'female' ? 'female' : 'male';
    root.V6State.setOwnerGender(state, gender);
    if (root.V6Characters.isAttached()) root.V6Characters.setOwnerGender(gender);
    charDirty = true; saveSoon();
  }

  // ------------------------------------------------------------------ 패널
  var PANEL_TITLES = { dogs: '🐕 강아지 · 주인', shop: '🛒 로컬 상점', env: '🌦 날씨 · 시간 · 기온', chat: '💬 동네 채팅' };

  function openPanel(name) {
    if (!inited) return;
    if (H.G && H.G.vehicleOpen && H.closeVehiclePanel) H.closeVehiclePanel();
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
      return '<span class="v6ico"><img src="' + esc(ic.url) + '" alt="" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'flex\'"><span class="v6ico-fb" style="display:none">' + esc(ic.fallback) + '</span></span>';
    }
    return '<span class="v6ico"><span class="v6ico-fb">' + esc(ic.fallback) + '</span></span>';
  }

  var STAT_ROWS = [['satiety', '포만감', '#ffb347'], ['hydration', '수분', '#5fd8e8'], ['cleanliness', '청결', '#9be37a'], ['mood', '기분', '#ff8fab'], ['health', '건강', '#7aa7ff']];

  function renderDogs() {
    var V6S = root.V6State;
    var w = cfg().walk || {};
    var maxDogs = w.maxDogs || 5, maxComp = w.maxCompanions || 3;
    var dog = V6S.activeDog(state);
    var h = '';
    h += '<div class="v6sec"><div class="v6sec-t">주인 캐릭터</div><div class="v6seg">'
      + '<button type="button" data-act="gender" data-gender="male" class="' + (state.owner.gender === 'male' ? 'on' : '') + '">👨 남</button>'
      + '<button type="button" data-act="gender" data-gender="female" class="' + (state.owner.gender === 'female' ? 'on' : '') + '">👩 여</button>'
      + '</div></div>';

    h += '<div class="v6sec"><div class="v6sec-t">우리 강아지 ' + state.dogs.length + '/' + maxDogs + '</div>';
    state.dogs.forEach(function (d) {
      var cond = V6S.condition(d); var isActive = d.id === state.activeDogId;
      var isComp = (state.companionIds || []).indexOf(d.id) >= 0;
      var breed = V6S.findBreed(d.breed);
      h += '<div class="v6dog' + (isActive ? ' active' : '') + '">';
      h += '<div class="v6dog-head"><span class="v6dog-ico">' + esc(breed ? breed.icon : '🐕') + '</span>'
        + '<input class="v6dog-name" data-change="name" data-dog="' + esc(d.id) + '" value="' + esc(d.name) + '" maxlength="10" aria-label="강아지 이름">'
        + '<span class="v6badge">' + esc(breed ? breed.name : d.breed) + ' · ' + (d.sex === 'female' ? '♀ 암' : '♂ 수') + '</span>'
        + (isActive ? '<span class="v6tag on">대표</span>' : '<span class="v6tag">' + (isComp ? '동행중' : '대기') + '</span>')
        + '</div>';
      h += '<div class="v6cond" data-live="cond-' + esc(d.id) + '">' + cond.icon + ' ' + esc(cond.label) + ' · 체온 <b>' + d.stats.bodyTemp.toFixed(1) + '</b>°C</div>';
      STAT_ROWS.forEach(function (row) {
        var val = Math.round(d.stats[row[0]]);
        h += '<div class="v6bar"><span>' + row[1] + '</span><div class="v6bar-track"><i data-live="bar-' + esc(d.id) + '-' + row[0] + '" style="width:' + val + '%;background:' + row[2] + '"></i></div><em data-live="num-' + esc(d.id) + '-' + row[0] + '">' + val + '</em></div>';
      });
      h += '<div class="v6acts">';
      ['pet', 'play', 'snack', 'water', 'medicine'].forEach(function (act) {
        var def = cfg().interactions[act];
        var label = def.icon + ' ' + def.label + (def.item ? ' (' + (state.inventory[def.item] || 0) + ')' : '');
        h += '<button type="button" class="v6btn" data-act="interact" data-dog="' + esc(d.id) + '" data-action="' + act + '">' + esc(label) + '</button>';
      });
      h += '</div>';
      if (!isActive) {
        h += '<div class="v6acts">'
          + '<button type="button" class="v6btn primary" data-act="setactive" data-dog="' + esc(d.id) + '">🐾 대표로 산책</button>'
          + '<button type="button" class="v6btn' + (isComp ? ' on' : '') + '" data-act="companion" data-dog="' + esc(d.id) + '">' + (isComp ? '동행 해제' : '동행 추가') + '</button>'
          + '</div>';
      } else if ((state.companionIds || []).length < maxComp) {
        h += '<div class="v6hint">아래에서 다른 강아지를 <b>동행 추가</b>하면 최대 ' + maxComp + '마리까지 함께 걸어요.</div>';
      }
      h += '</div>';
    });
    h += '</div>';

    var near = nearPoopObj();
    h += '<div class="v6sec"><div class="v6sec-t">배변 정리</div>'
      + '<div class="v6row"><span data-live="nearpoop">' + (near ? '근처에 치울 배변 1곳 · 패드 ' + (state.inventory.pad || 0) + '장' : '근처에 치울 배변이 없어요') + '</span>'
      + '<button type="button" class="v6btn" data-act="clean" data-live="cleanbtn"' + (near && (state.inventory.pad || 0) > 0 ? '' : ' disabled') + '>🧻 정리 (+' + (w.poopCleanCoins || 3) + '코인)</button></div>'
      + '<div class="v6hint">산책 중 배변이 생기면 근처에서 <b>정리</b>하세요. 배변패드 1장이 소모되고 청결·기분이 회복됩니다. (누적 정리 ' + (state.collection.poopCleaned || 0) + '회 · 전체 배변 ' + state.poops.length + '곳)</div></div>';

    h += '<div class="v6sec"><div class="v6sec-t">강아지 추가 (입양)</div>'
      + '<div class="v6row"><input id="v6AddName" class="v6inp" type="text" maxlength="10" placeholder="이름 (비우면 자동)">'
      + '<select id="v6AddBreed" class="v6inp">' + cfg().breeds.map(function (b) { return '<option value="' + esc(b.id) + '">' + esc(b.icon + ' ' + b.name) + '</option>'; }).join('') + '</select>'
      + '<select id="v6AddSex" class="v6inp"><option value="male">♂ 수컷</option><option value="female">♀ 암컷</option></select></div>'
      + '<button type="button" class="v6btn primary" data-act="adddog">➕ 새 강아지 맞이하기</button>'
      + '<div class="v6hint">입양은 무료 · 최대 ' + maxDogs + '마리까지 키울 수 있어요.</div></div>';

    ui.panelBody.innerHTML = h;
    refreshLive();
  }

  function renderShop() {
    var V6Shop = root.V6Shop;
    var h = '<div class="v6tabs">'
      + '<button type="button" class="v6tab' + (shopTab === 'shop' ? ' on' : '') + '" data-act="shoptab" data-tab="shop">🛍 상점</button>'
      + '<button type="button" class="v6tab' + (shopTab === 'cart' ? ' on' : '') + '" data-act="shoptab" data-tab="cart">🧺 장바구니 (' + V6Shop.cartCount(state) + ')</button>'
      + '<button type="button" class="v6tab' + (shopTab === 'inv' ? ' on' : '') + '" data-act="shoptab" data-tab="inv">🎒 인벤토리</button>'
      + '</div>';

    if (shopTab === 'shop') {
      h += '<div class="v6coinsline">보유 코인 <b>🪙 ' + state.coins + '</b> · 가상 코인 목업(실결제 없음)</div><div class="v6shop">';
      V6Shop.items().forEach(function (it) {
        var owned = V6Shop.ownedCount(state, it.id);
        var inCart = V6Shop.cartLine(state, it.id);
        var dup = (V6Shop.isDurable(it) && (owned > 0 || inCart));
        h += '<div class="v6item">'
          + '<div class="v6item-top">' + iconHtml(it) + '<div class="v6item-name">' + esc(it.name) + '<small>' + esc(categoryLabel(it)) + '</small></div><div class="v6price">🪙 ' + it.price + '</div></div>'
          + (it.tagline ? '<div class="v6item-tag">' + esc(it.tagline) + '</div>' : '')
          + '<div class="v6item-desc">' + esc(it.desc) + '</div>'
          + '<div class="v6item-foot"><span class="v6own">' + (owned > 0 ? '보유 ' + owned : (inCart ? '장바구니 ' + inCart.qty : '미보유')) + '</span>'
          + '<button type="button" class="v6btn primary" data-act="addcart" data-item="' + esc(it.id) + '"' + (dup ? ' disabled' : '') + '>장바구니 담기</button></div></div>';
      });
      h += '</div>';
    } else if (shopTab === 'cart') {
      var total = V6Shop.cartTotal(state);
      h += '<div class="v6coinsline">보유 코인 <b>🪙 ' + state.coins + '</b> · 합계 <b>🪙 ' + total + '</b>' + (total > state.coins ? ' <span class="v6warn">부족 ' + (total - state.coins) + '코인</span>' : '') + '</div>';
      if (!state.cart.length) h += '<div class="v6empty">장바구니가 비어 있어요. 상점 탭에서 필요한 물건을 담아 보세요.</div>';
      else {
        state.cart.forEach(function (line) {
          var it = V6Shop.getItem(line.itemId); if (!it) return;
          h += '<div class="v6cartline">' + iconHtml(it) + '<div class="v6cart-info"><b>' + esc(it.name) + '</b><small>🪙 ' + it.price + ' × ' + line.qty + ' = ' + (it.price * line.qty) + '</small></div>'
            + '<div class="v6qty"><button type="button" class="v6btn sq" data-act="qty" data-item="' + esc(it.id) + '" data-delta="-1">−</button>'
            + '<span>' + line.qty + '</span>'
            + '<button type="button" class="v6btn sq" data-act="qty" data-item="' + esc(it.id) + '" data-delta="1">＋</button></div>'
            + '<button type="button" class="v6btn danger sq" data-act="remove" data-item="' + esc(it.id) + '">✕</button></div>';
        });
        h += '<div class="v6row end"><button type="button" class="v6btn" data-act="cartclear">비우기</button><button type="button" class="v6btn primary" data-act="checkout">🪙 ' + total + ' 결제하고 받기</button></div>';
      }
    } else {
      var ownedIds = Object.keys(state.inventory || {}).filter(function (id) { return (state.inventory[id] || 0) > 0; });
      if (!ownedIds.length) h += '<div class="v6empty">인벤토리가 비어 있어요.</div>';
      ownedIds.forEach(function (id) {
        var it = V6Shop.getItem(id); if (!it) return;
        var qty = state.inventory[id]; var eq = V6Shop.isEquipped(state, id);
        var btns = '';
        if (it.category === 'gear') btns += '<button type="button" class="v6btn' + (eq ? ' on' : '') + '" data-act="equip" data-item="' + esc(id) + '">' + (eq ? '장착 해제' : '장착') + '</button>';
        else if (it.category === 'consumable' && ['snack', 'water', 'medicine'].indexOf(id) >= 0) btns += '<button type="button" class="v6btn primary" data-act="useitem" data-item="' + esc(id) + '">' + esc(root.V6State.activeDog(state) ? root.V6State.activeDog(state).name : '강아지') + '에게 사용</button>';
        else if (id === 'pad') btns += '<span class="v6own">배변 정리 시 자동 사용</span>';
        else if (id === 'toy') btns += '<span class="v6own">놀기 시 자동 효과</span>';
        h += '<div class="v6cartline">' + iconHtml(it) + '<div class="v6cart-info"><b>' + esc(it.name) + (eq ? ' <span class="v6tag on">장착중</span>' : '') + '</b><small>' + esc(it.desc) + '</small></div><span class="v6qty-num">×' + qty + '</span>' + btns + '</div>';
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
    h += '<div class="v6sec"><div class="v6sec-t">날씨 (수동 토글)</div><div class="v6seg wrap">';
    c.weathers.forEach(function (w) {
      h += '<button type="button" data-act="weather" data-weather="' + esc(w.id) + '" class="' + (state.env.weather === w.id ? 'on' : '') + '">' + esc(w.icon + ' ' + w.name) + '</button>';
    });
    h += '</div></div>';
    h += '<div class="v6sec"><div class="v6sec-t">시간대 (수동 토글)</div><div class="v6seg wrap">';
    c.times.forEach(function (t) {
      h += '<button type="button" data-act="time" data-time="' + esc(t.id) + '" class="' + (state.env.timeOfDay === t.id ? 'on' : '') + '">' + esc(t.icon + ' ' + t.name) + '</button>';
    });
    h += '</div></div>';
    h += '<div class="v6sec"><div class="v6row"><button type="button" class="v6btn' + (state.env.auto ? ' on' : '') + '" data-act="auto">' + (state.env.auto ? '🔄 자동 순환 켜짐' : '⏸ 자동 순환 꺼짐') + '</button></div>'
      + '<div class="v6hint">자동 순환: 날씨 ' + c.autoCycle.weatherEverySec + '초 · 시간대 ' + c.autoCycle.timeEverySec + '초마다 전환. 수동 버튼을 누르면 해당 타이머가 초기화됩니다.</div></div>';
    h += '<div class="v6sec"><div class="v6sec-t">지금 환경</div>'
      + '<div class="v6kv"><span>기온</span><b>' + state.env.tempC.toFixed(1) + '°C</b></div>'
      + '<div class="v6kv"><span>날씨 · 시간</span><b>' + esc(wdef.icon + ' ' + wdef.name + ' · ' + tdef.name) + '</b></div>'
      + '<div class="v6kv"><span>' + esc(dog ? dog.name : '강아지') + ' 체온</span><b>' + (dog ? dog.stats.bodyTemp.toFixed(1) : '--') + '°C · ' + esc(cond.icon + ' ' + cond.label) + '</b></div>'
      + '<div class="v6kv"><span>젖음 정도</span><b>' + Math.round((state.env.wetness || 0) * 100) + '%</b></div>'
      + '<div class="v6kv"><span>비옷 · 우산</span><b>' + (V6Shop.rainProtected(state) ? '비옷 착용' : '비옷 없음') + ' · ' + (state.equipped.umbrella === 'umbrella' ? '우산 장착' : '우산 없음') + '</b></div>'
      + '<div class="v6hint">비 올 때 비옷이 없으면 젖어서 체온·기분이 떨어져요. 의류는 추울 때 체온 보정 +' + (c.dogTemp.clothingBonus || 1.6) + '°C, 비옷은 젖음 차단 +' + (c.dogTemp.raincoatBonus || 1.0) + '°C.</div></div>';
    h += '<div class="v6sec"><div class="v6sec-t">빠른 장착</div><div class="v6acts">'
      + quickEquipBtn('sweater') + quickEquipBtn('raincoat') + quickEquipBtn('umbrella') + quickEquipBtn('stroller')
      + '</div></div>';
    h += '<div class="v6sec"><div class="v6sec-t">저장</div><button type="button" class="v6btn danger" data-act="reset">🗑 저장 초기화</button>'
      + '<div class="v6hint">강아지·코인·인벤토리·채팅 기록을 모두 지우고 처음 상태로 되돌립니다. (현재 localStorage 자동 저장 중)</div></div>';
    ui.panelBody.innerHTML = h;
  }

  function quickEquipBtn(itemId) {
    var it = root.V6Shop.getItem(itemId); if (!it) return '';
    var owned = root.V6Shop.ownedCount(state, itemId) > 0; var eq = root.V6Shop.isEquipped(state, itemId);
    return '<button type="button" class="v6btn' + (eq ? ' on' : '') + '" data-act="equip" data-item="' + esc(itemId) + '"' + (owned ? '' : ' disabled') + '>' + esc((it.iconFallback || '') + ' ' + it.name + ' ' + (owned ? (eq ? '해제' : '장착') : '미보유')) + '</button>';
  }

  function renderChat() {
    var h = '<div class="v6chat-log" id="v6ChatLog"></div>'
      + '<div class="v6chat-status" id="v6ChatStatus">💬 로컬 목업 모드 · 동네 주민이 날씨·강아지·산책 위치에 반응해요</div>'
      + '<div class="v6chat-input"><input id="v6ChatInput" type="text" maxlength="200" placeholder="동네 주민에게 한마디…" value="' + esc(chatDraft) + '">'
      + '<button type="button" class="v6btn primary" data-act="sendchat">전송</button></div>';
    ui.panelBody.innerHTML = h;
    var log = $('v6ChatLog');
    if (log) state.chat.forEach(function (m) { log.appendChild(chatMsgEl(m)); });
    scrollChatBottom();
  }

  function chatMsgEl(m) {
    var div = document.createElement('div');
    div.className = 'v6msg from-' + (m.from || 'npc');
    div.innerHTML = '<span class="v6msg-meta"><b>' + esc(m.nick || (m.from === 'user' ? '나' : '주민')) + '</b> <time>' + esc(root.V6ChatCore.timestampLabel(m.ts)) + '</time></span>'
      + '<span class="v6msg-text">' + esc(m.text) + '</span>';
    return div;
  }
  function scrollChatBottom() {
    var log = $('v6ChatLog');
    if (log) log.scrollTop = log.scrollHeight;
  }
  function sendChat() {
    var inp = $('v6ChatInput'); if (!inp) return;
    var txt = inp.value;
    if (!txt.trim()) return;
    chatDraft = '';
    inp.value = '';
    root.V6Chat.send(txt);
    inp.focus();
  }

  function onChatChange(msg, status) {
    if (status) {
      var st = $('v6ChatStatus');
      if (st) st.textContent = status === 'connected' ? '💬 로컬 목업 모드 · 연결됨' : '💬 연결 상태: ' + status;
      return;
    }
    if (!msg) return;
    if (panel === 'chat') {
      var log = $('v6ChatLog');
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
      case 'clean':
        if (!nearPoopId) { showToast('근처에 치울 배변이 없어요'); break; }
        r = V6S.cleanPoop(state, nearPoopId);
        if (r.ok) {
          nearPoopId = null; charDirty = true;
          showToast('🧻 배변 정리 완료! +' + r.coins + '코인 · 패드 ' + r.padsLeft + '장 남음');
          root.V6Chat.npcEvent(state, Object.assign(chatContext(), { event: 'clean' }));
        } else showToast(errText(r));
        renderPanel(); saveSoon(); break;
      case 'adddog':
        r = V6S.addDog(state, { name: ($('v6AddName') || {}).value || '', breed: ($('v6AddBreed') || {}).value || 'shiba', sex: ($('v6AddSex') || {}).value || 'male' });
        if (r.ok) {
          charDirty = true;
          showToast('🎉 새 가족 ' + r.dog.name + ' (' + (V6S.findBreed(r.dog.breed) || {}).name + ') 입양!');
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
          charDirty = true; shopTab = 'inv';
        } else showToast(errText(r));
        renderPanel(); saveSoon(); break;
      case 'equip':
        r = V6Shop.equip(state, el.getAttribute('data-item'));
        if (r.ok) {
          charDirty = true;
          var it = V6Shop.getItem(r.itemId);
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
        if (typeof root.confirm === 'function' && !root.confirm('저장된 모든 진행(강아지·코인·인벤토리·채팅)을 지우고 처음부터 시작할까요?')) break;
        state = root.V6State.reset(root.localStorage);
        nearPoopId = null; lastPos.x = NaN; lastPos.z = NaN; chatDraft = ''; chatUnread = 0; shopTab = 'shop';
        applyEnv(); charDirty = true;
        root.V6State.save(state, root.localStorage);
        renderPanel(); updateStatusBar();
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
      charDirty = true; saveSoon();
    } else showToast(errText(r));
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
      default: return '할 수 없어요 (' + (r.reason || 'unknown') + ')';
    }
  }

  // ------------------------------------------------------------------ HUD / 토스트
  function updateStatusBar() {
    if (!ui.coins) return;
    var w = root.V6EnvCore.weatherDef(state.env.weather), t = root.V6EnvCore.timeDef(state.env.timeOfDay);
    ui.coins.textContent = '🪙 ' + state.coins;
    ui.weather.textContent = w.icon + ' ' + w.name;
    ui.time.textContent = t.icon + ' ' + t.name;
    ui.temp.textContent = state.env.tempC.toFixed(1) + '°C';
    if (ui.spot) {
      if (spots.length) {
        var sp = spots[(state.collection.spotIndex || 0) % spots.length];
        var cs = H.car.state;
        var d = Math.hypot(cs.x - sp.x, cs.z - sp.z);
        var mode = H.G.mode;
        ui.spot.textContent = '🐾 스팟 ' + ((mode === 'free' || mode === 'mission') ? (d > 1000 ? (d / 1000).toFixed(1) + 'km' : Math.round(d) + 'm') : '--');
      } else ui.spot.textContent = '🐾 스팟 --';
    }
    var badge = $('v6ChatBadge');
    if (badge) { badge.classList.toggle('hidden', chatUnread <= 0); badge.textContent = chatUnread > 9 ? '9+' : String(chatUnread); }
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

  function onV5DogBreed(breedId) {
    if (!inited) return;
    var dog = root.V6State.activeDog(state); if (!dog) return;
    if (root.V6State.setDogBreed(state, dog.id, breedId).ok) {
      charDirty = true; saveSoon();
      if (panel === 'dogs') renderPanel();
      showToast('견종 변경: ' + ((root.V6State.findBreed(breedId) || {}).name || breedId));
    }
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
    var cs = H.car.state; var best = null, bestScore = 1e9;
    for (var i = 0; i < lm.length; i++) {
      var L = lm[i]; if (!L.name) continue;
      var d = Math.hypot(cs.x - L.x, cs.z - L.z);
      var score = Math.max(0, d - (L.r || 0) * 0.5);
      if (score < bestScore) { bestScore = score; best = L; }
    }
    if (best && bestScore < 260) return best.name;
    return '중산초 앞';
  }

  // ------------------------------------------------------------------ 저장
  function markDirty() { dirty = true; }
  function saveSoon() { dirty = true; }
  function saveNow() { if (!state) return; dirty = false; root.V6State.save(state, root.localStorage); }

  // ------------------------------------------------------------------ 프레임 틱
  function tick(dt) {
    if (!inited) return;
    dt = Math.min(dt || 0, 0.1);
    var G = H.G, car = H.car;
    var playing = G.mode === 'mission' || G.mode === 'free';
    var walking = playing && car.state.vehicle === 'walk';

    // 1) 환경 자동 순환
    var auto = state.env.auto && playing && !G.vehicleOpen;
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

    // 2) 산책 거리 마일스톤
    if (walking) {
      if (isFinite(lastPos.x)) {
        var dx = car.state.x - lastPos.x, dz = car.state.z - lastPos.z;
        var dist = Math.hypot(dx, dz);
        if (dist > 0.0001 && dist < 6) {
          var mev = root.V6State.recordDistance(state, dist);
          for (var mi = 0; mi < mev.length; mi++) {
            showToast('🐾 산책 ' + Math.round(mev[mi].at) + 'm 달성! +' + mev[mi].coins + '코인');
            root.V6Chat.npcEvent(state, Object.assign(chatContext(), { event: 'milestone' }));
          }
          if (mev.length) { dirty = true; if (panel === 'dogs') refreshLive(); }
        }
      }
      lastPos.x = car.state.x; lastPos.z = car.state.z;
    } else { lastPos.x = NaN; lastPos.z = NaN; }

    // 3) 강아지 상태 틱
    var ctx = { walking: walking, weatherId: state.env.weather, timeOfDay: state.env.timeOfDay, tempC: state.env.tempC };
    var events = root.V6State.tick(state, playing ? dt : 0, ctx);
    for (var ei = 0; ei < events.length; ei++) {
      var pe = events[ei];
      var dog = root.V6State.getDog(state, pe.dogId);
      if (pe.type === 'poop') {
        var yaw = car.state.yaw;
        var idx = 0; state.poops.forEach(function (p) { if (p.dogId === pe.dogId) idx++; });
        var back = 0.55 + (idx % 3) * 0.35;
        var side = 0.32 + idx * 0.28;
        var px = car.state.x - Math.sin(yaw) * back + Math.cos(yaw) * side;
        var pz = car.state.z + Math.cos(yaw) * back + Math.sin(yaw) * side;
        root.V6State.spawnPoop(state, pe.dogId, px, pz);
        charDirty = true; dirty = true;
        showToast('💩 ' + (dog ? dog.name : '강아지') + '가 배변했어요! 근처에서 배변패드로 정리하세요');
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

    // 4) 미니 체크포인트 / 배변 정리 근접
    if (walking && spots.length) {
      var si = (state.collection.spotIndex || 0) % spots.length;
      var sp = spots[si];
      var sdist = Math.hypot(car.state.x - sp.x, car.state.z - sp.z);
      if (sdist < ((cfg().walk && cfg().walk.spotRadius) || 9)) {
        var hres = root.V6State.hitSpot(state, si, spots.length);
        if (hres.ok) {
          showToast('🐾 ' + sp.label + ' 스팟 도착! +' + hres.coins + '코인');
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
      var pd = Math.hypot(car.state.x - pp.x, car.state.z - pp.z);
      if (pd < rad && pd < bestD) { bestD = pd; nearPoopId = pp.id; }
    }

    // 5) 유모차 장착 효과 + v5 도보 모델 대체
    if (walking) {
      var ph = car.activePhys && car.activePhys();
      if (ph && ph.kind === 'ground' && walkPhysBase) {
        var eff = root.V6Shop.effectiveWalkSpeed(walkPhysBase, state);
        ph.maxV = eff.maxV; ph.boostV = eff.boostV; ph.accel = eff.accel;
      }
      var am = car.activeModel && car.activeModel();
      if (am && am.group) am.group.visible = false;
      root.V6Characters.setVisible(true);
      if (charDirty) { root.V6Characters.sync(state); charDirty = false; }
      root.V6Characters.setSpot(spots.length ? spots[(state.collection.spotIndex || 0) % spots.length] : null);
    } else {
      root.V6Characters.setVisible(false);
          root.V6Characters.setSpot(null);
      if (charDirty) { root.V6Characters.sync(state); charDirty = false; }
    }
    root.V6Characters.update(dt, car.state, state);
    root.V6Env.update(dt, H.camera.position);

    // 6) 동네 주민 앰비언트 채팅
    if (playing && !G.vehicleOpen) {
      ambientAcc += dt;
      var every = (cfg().npc && cfg().npc.ambientEverySec) || 28;
      if (ambientAcc >= every) {
        ambientAcc = 0;
        root.V6Chat.npcEvent(state, chatContext());
      }
    }

    // 7) UI / 저장 주기
    uiAcc += dt;
    if (uiAcc >= 0.25) { uiAcc = 0; updateStatusBar(); if (panel) refreshLive(); }
    saveAcc += dt;
    if (saveAcc >= 4) { saveAcc = 0; if (dirty || playing) saveNow(); }
  }

  root.V6 = {
    init: init, tick: tick, onThemeChanged: onThemeChanged, onV5DogBreed: onV5DogBreed,
    getState: function () { return state; }, openPanel: openPanel, closePanel: closePanel,
    showToast: showToast, _forceSave: saveNow
  };
})(typeof window !== 'undefined' ? window : globalThis);
