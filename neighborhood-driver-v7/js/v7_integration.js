/* ==========================================================================
 * 멍멍골목 v7 — js/v7_integration.js (4인 TFT 통합 글루)
 *  · 최비나님 원터치 돌봄·장착 SVG 아이콘 8종(assets/icons/icon_*.svg)
 *    → window.V7_ICONS / V7Care.setIcons(...) 로 원터치 HUD 8버튼 연결
 *    → icon_warning_cross.svg 는 무단횡단 경고 배너(#v7CrosswalkBanner .cw-ico) 연결
 *    → icon_walk_fast.svg 는 뛰기 버튼(#btnRun) 연결
 *    → icon_camera.svg 는 window.V7_ICONS.camera 로 보관(추후 산책 사진 기능용 · 현재 HUD 미배치)
 *  · v6 상점 SVG 아이콘 8종(assets/icons/item_*.svg) → V6_CATALOG_DATA.items[].iconUrl 연결
 *  · 김영숙님 확정본 data/v7_care_and_ad_slots.json → applyAdSlots(json) 호환 연결
 *    (sponsor_ad_slots 14개 · enabled 전부 false · 기본 브랜드 0건)
 *  · 견종 확정본 data/v7_korean_breeds_20.js 는 v7_breeds_20.js 로드 전에
 *    window.V7_BREEDS_OVERRIDE 로 주입된다(이 파일이 아니라 script 순서로 처리).
 * ========================================================================== */
(function (root) {
  'use strict';

  var ICONS = {
    poop: 'assets/icons/icon_poop_clean.svg',
    equip: 'assets/icons/icon_equip.svg',
    snack: 'assets/icons/item_snack.svg',
    water: 'assets/icons/item_water.svg',
    pet: 'assets/icons/icon_pet_hand.svg',
    bath: 'assets/icons/icon_bath.svg',
    health: 'assets/icons/item_medicine.svg',
    vaccine: 'assets/icons/icon_vaccine.svg',
    walk_fast: 'assets/icons/icon_walk_fast.svg',
    warning_cross: 'assets/icons/icon_warning_cross.svg',
    camera: 'assets/icons/icon_camera.svg'
  };
  root.V7_ICONS = Object.assign({}, root.V7_ICONS || {}, ICONS);

  var SHOP_ICONS = {
    snack: 'assets/icons/item_snack.svg',
    water: 'assets/icons/item_water.svg',
    pad: 'assets/icons/item_pee_pad.svg',
    medicine: 'assets/icons/item_medicine.svg',
    stroller: 'assets/icons/item_stroller.svg',
    sweater: 'assets/icons/item_clothes.svg',
    raincoat: 'assets/icons/item_raincoat.svg',
    umbrella: 'assets/icons/item_umbrella.svg'
  };

  function applyShopIcons() {
    var cat = root.V6_CATALOG_DATA;
    if (!cat || !Array.isArray(cat.items)) return 0;
    var n = 0;
    cat.items.forEach(function (it) {
      if (it && SHOP_ICONS[it.id]) { it.iconUrl = SHOP_ICONS[it.id]; n++; }
    });
    return n;
  }

  function applyIcons() {
    if (root.V7Care && root.V7Care.setIcons) root.V7Care.setIcons(root.V7_ICONS);
    var cw = document.querySelector('#v7CrosswalkBanner .cw-ico');
    if (cw && !cw.querySelector('img')) {
      cw.innerHTML = '<img class="cw-svg" src="' + ICONS.warning_cross + '" alt="" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'block\'"><span style="display:none">⚠️</span>';
    }
    var run = document.getElementById('btnRun');
    if (run && !run.querySelector('img')) {
      var img = document.createElement('img');
      img.src = ICONS.walk_fast; img.alt = ''; img.className = 'run-ico';
      img.onerror = function () { img.style.display = 'none'; };
      run.insertBefore(img, run.firstChild);
    }
  }

  var status = { icons: false, shopIcons: 0, adSlots: null, breedsOverride: false, errors: [] };
  root.V7_INTEGRATION = status;

  function init() {
    try { applyIcons(); status.icons = true; } catch (e) { status.errors.push('icons: ' + e.message); }
    try { status.shopIcons = applyShopIcons(); } catch (e) { status.errors.push('shop: ' + e.message); }
    status.breedsOverride = !!(root.V7_BREEDS_OVERRIDE && root.V7_BREEDS_20);
    try {
      if (root.fetch && root.applyAdSlots) {
        root.fetch('data/v7_care_and_ad_slots.json')
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (json) {
            if (!json) return;
            var res = root.applyAdSlots(json);
            status.adSlots = { applied: res.applied, total: res.total, enabled: res.slots.filter(function (s) { return s.enabled; }).length };
            if (root.V7Ads && root.V7Ads.setPendingBadge) root.V7Ads.setPendingBadge(false);
          })
          .catch(function (e) { status.errors.push('adSlots: ' + e.message); });
      }
    } catch (e) { status.errors.push('adSlots: ' + e.message); }
  }

  init();
})(typeof window !== 'undefined' ? window : globalThis);
