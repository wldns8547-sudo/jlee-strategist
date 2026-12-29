/* ==========================================================================
 * 멍멍골목 v7 — v7_ads.js
 *  · 브랜드 스폰서드 슬롯 훅 (Mock) — 상점 아이템 카드 · 인벤토리 카드 · 월드 간판/펫숍 자리
 *  · 기본값은 전부 빈 브랜드(brandName: "", logoUrl: null, enabled: false) + 배지 옵션 OFF
 *    → 실제 브랜드명·로고는 절대 기본 삽입하지 않는다.
 *  · window.V7_AD_SLOTS: 14개 슬롯 맵(확정본 v7_care_and_ad_slots.json sponsor_ad_slots 키 정합)
 *      { sponsorSlotId, category, placement, disclosureLabel, enabled, brandName, brandBadge, logoUrl }
 *  · window.V7Ads / applyAdSlots(data):
 *      - applyAdSlots(data): data = { sponsor_ad_slots:[...] } | [...] | { slots:[...] } | {map}
 *      - setPendingBadge(bool): 값이 비어 있을 때 "공식 협찬 대기" 배지 표시 옵션 토글(기본 false)
 *      - badgeHtml(slotId, opts): 슬롯 카드용 배지 HTML (data-sponsor-slot 속성 포함)
 *      - itemSlot(item) / itemBadgeHtml(item, opts): 상점·인벤토리 아이템의 sponsorSlotId 훅
 *      - attributionText(slotId): enabled + brandName 이 있을 때만 표시 문구 반환
 * ========================================================================== */
(function (root) {
  'use strict';

  var PENDING_TEXT = '공식 협찬 대기';

  /* 확정본 v7_care_and_ad_slots.json sponsor_ad_slots(14) 와 같은 sponsorSlotId·category·placement·disclosureLabel */
  var DEFAULT_SLOT_LIST = [
    { sponsorSlotId: 'spon_sign_vet_local', category: 'signboard_ppl', placement: '3D 실제 동물병원 건물 간판·지도 핀', disclosureLabel: '협찬' },
    { sponsorSlotId: 'spon_sign_petshop_local', category: 'signboard_ppl', placement: '3D 실제 펫샵 건물 간판·지도 핀', disclosureLabel: '협찬' },
    { sponsorSlotId: 'spon_world_banner_park', category: 'world_banner', placement: '공원 입구 3D 배너', disclosureLabel: '광고' },
    { sponsorSlotId: 'spon_loading_tip_card', category: 'menu_banner', placement: '로딩 화면 하단 팁 카드', disclosureLabel: '광고' },
    { sponsorSlotId: 'spon_walk_summary_card', category: 'summary_card', placement: '산책 종료 정산 카드 하단', disclosureLabel: '광고' },
    { sponsorSlotId: 'spon_journal_banner', category: 'menu_banner', placement: '산책 일지·통계 화면 하단', disclosureLabel: '광고' },
    { sponsorSlotId: 'spon_branded_treat_item', category: 'branded_item', placement: '상점 간식 아이템 1종', disclosureLabel: '광고' },
    { sponsorSlotId: 'spon_branded_raincoat_item', category: 'branded_item', placement: '상점 비옷 아이템 1종', disclosureLabel: '광고' },
    { sponsorSlotId: 'spon_branded_poop_bag_item', category: 'branded_item', placement: '배변봉투 롤 스킨', disclosureLabel: '광고' },
    { sponsorSlotId: 'spon_vaccine_reminder_card', category: 'info_card', placement: '예방접종·구충 알림 카드', disclosureLabel: '협찬' },
    { sponsorSlotId: 'spon_breed_select_recommend', category: 'recommend_card', placement: '견종 선택 화면 추천 용품 카드', disclosureLabel: '광고' },
    { sponsorSlotId: 'spon_shop_featured_shelf', category: 'shop_shelf', placement: '상점 추천 진열대', disclosureLabel: '광고' },
    { sponsorSlotId: 'spon_photo_frame_sticker', category: 'photo_frame', placement: '사진·추억 앨범 프레임 스티커', disclosureLabel: '광고' },
    { sponsorSlotId: 'spon_map_partner_pin', category: 'map_pin', placement: '지도 제휴 매장 핀', disclosureLabel: '제휴' }
  ];

  function makeSlot(def) {
    return {
      sponsorSlotId: def.sponsorSlotId, category: def.category || '', placement: def.placement || '',
      disclosureLabel: def.disclosureLabel || '광고', enabled: def.enabled === true,
      brandName: typeof def.brandName === 'string' ? def.brandName : '',
      brandBadge: typeof def.brandBadge === 'string' ? def.brandBadge : '',
      logoUrl: def.logoUrl || null
    };
  }

  var SLOTS = {};
  DEFAULT_SLOT_LIST.forEach(function (d) { SLOTS[d.sponsorSlotId] = makeSlot(d); });
  var pendingBadge = false; // "공식 협찬 대기" 배지 기본 OFF (옵션 토글)

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function list() {
    return Object.keys(SLOTS).map(function (k) { return Object.assign({}, SLOTS[k]); });
  }
  function get(slotId) {
    return SLOTS[slotId] ? Object.assign({}, SLOTS[slotId]) : null;
  }
  function syncGlobal() {
    root.V7_AD_SLOTS = {};
    Object.keys(SLOTS).forEach(function (k) { root.V7_AD_SLOTS[k] = SLOTS[k]; });
    root.V7_AD_SLOTS.list = list;
    root.V7_AD_SLOTS.pendingText = PENDING_TEXT;
    return root.V7_AD_SLOTS;
  }

  /* 확정본 데이터(또는 부분 패치)를 슬롯 맵에 반영. 브랜드 필드는 데이터에 명시된 경우에만 복사한다. */
  function applyAdSlots(data) {
    if (!data) return { applied: 0, total: Object.keys(SLOTS).length, slots: list() };
    var arr = null;
    if (Array.isArray(data)) arr = data;
    else if (Array.isArray(data.sponsor_ad_slots)) arr = data.sponsor_ad_slots;
    else if (Array.isArray(data.slots)) arr = data.slots;
    else if (data.slots && typeof data.slots === 'object') arr = Object.keys(data.slots).map(function (k) { var o = Object.assign({}, data.slots[k]); if (!o.sponsorSlotId) o.sponsorSlotId = k; return o; });
    else if (data.sponsorSlotId) arr = [data];
    if (!arr) return { applied: 0, total: Object.keys(SLOTS).length, slots: list() };
    var applied = 0;
    for (var i = 0; i < arr.length; i++) {
      var inc = arr[i]; if (!inc || !inc.sponsorSlotId) continue;
      var cur = SLOTS[inc.sponsorSlotId];
      if (!cur) {
        // 확정본에 새 슬롯 id가 생기면 빈 브랜드로 등록(기본 비활성)
        cur = makeSlot({ sponsorSlotId: inc.sponsorSlotId, category: inc.category || 'custom', placement: inc.placement || '', disclosureLabel: inc.disclosureLabel || '광고' });
        SLOTS[inc.sponsorSlotId] = cur;
      }
      if (inc.category != null) cur.category = String(inc.category);
      if (inc.placement != null) cur.placement = String(inc.placement);
      if (inc.disclosureLabel != null) cur.disclosureLabel = String(inc.disclosureLabel);
      if (inc.enabled !== undefined) cur.enabled = inc.enabled === true;
      if (inc.brandName != null) cur.brandName = String(inc.brandName);
      if (inc.brandBadge != null) cur.brandBadge = String(inc.brandBadge);
      if (inc.logoUrl != null) cur.logoUrl = String(inc.logoUrl);
      applied++;
    }
    syncGlobal();
    return { applied: applied, total: Object.keys(SLOTS).length, slots: list() };
  }

  function setPendingBadge(on) { pendingBadge = !!on; return pendingBadge; }
  function showPendingBadge() { return pendingBadge; }

  /* 활성 브랜드가 있으면 브랜드 배지, 없으면 옵션이 켜진 경우에만 "공식 협찬 대기" 배지 */
  function badgeState(slotId) {
    var s = SLOTS[slotId];
    if (!s) return null;
    if (s.enabled && (s.brandName || s.brandBadge)) {
      return { show: true, pending: false, text: (s.brandBadge || s.brandName), disclosure: s.disclosureLabel, logoUrl: s.logoUrl, slotId: slotId };
    }
    if (pendingBadge) {
      return { show: true, pending: true, text: PENDING_TEXT, disclosure: '', logoUrl: null, slotId: slotId };
    }
    return { show: false, pending: false, text: '', disclosure: '', logoUrl: null, slotId: slotId };
  }

  function badgeHtml(slotId, opts) {
    opts = opts || {};
    var st = badgeState(slotId);
    if (!st || !st.show) return '';
    var cls = 'v7adbadge' + (st.pending ? ' pending' : ' live') + (opts.className ? ' ' + opts.className : '');
    var label = st.pending ? esc(st.text) : (st.disclosure ? '<i>' + esc(st.disclosure) + '</i> ' : '') + esc(st.text);
    var logo = (!st.pending && st.logoUrl) ? '<img class="v7adlogo" src="' + esc(st.logoUrl) + '" alt="">' : '';
    return '<span class="' + cls + '" data-sponsor-slot="' + esc(slotId) + '" data-brand-badge="' + (opts.badge || esc(st.badge || '')) + '">' + logo + label + '</span>';
  }

  /* 상점·인벤토리 아이템 훅: item.sponsorSlotId 가 있으면 그 슬롯의 배지를 렌더 */
  function itemSlot(item) {
    if (!item) return null;
    return item.sponsorSlotId || null;
  }
  function itemBadgeHtml(item, opts) {
    var slotId = itemSlot(item);
    if (!slotId) return '';
    return badgeHtml(slotId, opts);
  }
  function attributionText(slotId) {
    var s = SLOTS[slotId];
    if (!s || !s.enabled || !s.brandName) return '';
    return s.disclosureLabel + ' · ' + s.brandName;
  }
  function isEnabled(slotId) { var s = SLOTS[slotId]; return !!(s && s.enabled && (s.brandName || s.brandBadge)); }
  function hookAttr(slotId) {
    var s = SLOTS[slotId];
    if (!s) return '';
    var txt = (s.enabled && (s.brandBadge || s.brandName)) ? (s.brandBadge || s.brandName) : '';
    return ' data-sponsor-slot="' + esc(slotId) + '" data-brand-badge="' + esc(txt) + '"';
  }
  function reset() {
    DEFAULT_SLOT_LIST.forEach(function (d) { SLOTS[d.sponsorSlotId] = makeSlot(d); });
    pendingBadge = false;
    syncGlobal();
    return list();
  }

  root.V7Ads = {
    PENDING_TEXT: PENDING_TEXT,
    list: list, get: get, applyAdSlots: applyAdSlots, setPendingBadge: setPendingBadge, showPendingBadge: showPendingBadge,
    badgeState: badgeState, badgeHtml: badgeHtml, itemSlot: itemSlot, itemBadgeHtml: itemBadgeHtml,
    attributionText: attributionText, isEnabled: isEnabled, hookAttr: hookAttr, reset: reset,
    slotsRef: SLOTS
  };
  root.applyAdSlots = applyAdSlots;
  root.V7_AD_SLOTS = syncGlobal();
})(typeof window !== 'undefined' ? window : globalThis);
