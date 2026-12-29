/* ==========================================================================
 * 멍멍골목 v7 — v7_care.js
 *  · 원터치 돌봄 HUD 아이콘 슬롯 8종(V7_ICON_SLOTS): iconUrl(null) + iconFallback(이모지)
 *      → 추후 SVG 8종을 window.V7_ICONS = { poop: 'icons/poop.svg', ... } 또는
 *        V7Care.setIcons({...}) 로 꽂으면 상점·HUD·패널의 <img data-icon-slot> 이 자동 대체된다.
 *  · v7 신규 케어 로직(순수 함수, THREE/DOM 없음 → 단위 테스트 대상):
 *      - bath(state, dogId, nowMs): 목욕 — 청결 대폭 회복(+55)·기분 +6·건강 +2, 쿨다운
 *      - recordCheckup(state, dogId, 'health'|'vaccine', nowMs):
 *          건강검진(다음 권장 +180일) / 예방접종(다음 권장 +365일) 기록
 *          체크 시 건강 회복(검진 +12 / 접종 +8·기분 +2), 중복 기록 방지(최신이면 up_to_date)
 *      - safeWalkBonus(state, nowMs): 검진·접종이 모두 유효기간 내면 '안전 산책 보너스' ×1.1
 *      - status(state, nowMs): 남은 권장일·완료 여부·다음 권장일(YYYY-MM-DD)
 *  · 영속 저장: 모든 기록은 state.care 에 저장되며 V6State.save/load(localStorage)로 그대로 복원된다.
 * ========================================================================== */
(function (root) {
  'use strict';

  var DAY_MS = 24 * 60 * 60 * 1000;
  var CHECK_INTERVAL_DAYS = { health: 180, vaccine: 365 };
  var BATH = { cooldownSec: 20, cleanliness: 55, mood: 6, health: 2, score: 4 };
  var CHECKUP = { health: { health: 12, mood: 0, score: 12 }, vaccine: { health: 8, mood: 2, score: 10 } };
  var SAFE_WALK_MUL = 1.1;

  var ICON_SLOTS = [
    { slot: 'poop', key: 'care_poop', label: '배변 치우기', iconFallback: '🧻', iconUrl: null, hint: '근처 배변을 배변패드로 정리 (+3코인)' },
    { slot: 'equip', key: 'care_equip', label: '장착', iconFallback: '🎽', iconUrl: null, hint: '장비 빠른 장착/해제 패널 열기' },
    { slot: 'snack', key: 'care_snack', label: '간식', iconFallback: '🦴', iconUrl: null, hint: '간식 주기 · 포만감 +25, 기분 +5' },
    { slot: 'water', key: 'care_water', label: '물', iconFallback: '💧', iconUrl: null, hint: '물 주기 · 수분 +30' },
    { slot: 'pet', key: 'care_pet', label: '쓰다듬기', iconFallback: '🤚', iconUrl: null, hint: '쓰다듬기 · 기분 +7' },
    { slot: 'bath', key: 'care_bath', label: '목욕', iconFallback: '🛁', iconUrl: null, hint: '목욕 · 청결 회복(+55), 기분 +6' },
    { slot: 'health', key: 'care_health', label: '건강검진', iconFallback: '🩺', iconUrl: null, hint: '건강검진 체크 · 건강 회복, 다음 권장일 +180일' },
    { slot: 'vaccine', key: 'care_vaccine', label: '예방접종', iconFallback: '💉', iconUrl: null, hint: '예방접종 체크 · 건강 회복, 다음 권장일 +365일' }
  ];

  var iconOverrides = {};

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function round2(v) { return Math.round(v * 100) / 100; }
  function nowMs() { return Date.now(); }

  /* 아이콘 슬롯 --------------------------------------------------------- */
  function slots() {
    return ICON_SLOTS.map(function (s) {
      return Object.assign({}, s, { iconUrl: s.iconUrl || iconOverrides[s.slot] || (root.V7_ICONS && root.V7_ICONS[s.slot]) || null });
    });
  }
  function slotFor(slot) {
    var list = slots();
    for (var i = 0; i < list.length; i++) if (list[i].slot === slot) return list[i];
    return null;
  }
  function setIcons(map) {
    if (!map || typeof map !== 'object') return slots();
    for (var k in map) if (Object.prototype.hasOwnProperty.call(map, k)) iconOverrides[k] = map[k];
    return slots();
  }
  /* HTML 렌더링 헬퍼: iconUrl 있으면 <img data-icon-slot>, 실패(onerror) 시 iconFallback 으로 대체 */
  function iconHtml(slot, extraClass) {
    var s = slotFor(slot);
    if (!s) return '';
    var cls = 'v7ico' + (extraClass ? ' ' + extraClass : '');
    if (s.iconUrl) {
      return '<span class="' + cls + '" data-icon-slot="' + s.slot + '">'
        + '<img src="' + esc(s.iconUrl) + '" alt="" data-icon-slot="' + s.slot + '" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'flex\'">'
        + '<span class="v7ico-fb" data-icon-slot="' + s.slot + '" style="display:none">' + esc(s.iconFallback) + '</span></span>';
    }
    return '<span class="' + cls + '" data-icon-slot="' + s.slot + '"><span class="v7ico-fb" data-icon-slot="' + s.slot + '">' + esc(s.iconFallback) + '</span></span>';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* 날짜/기록 ----------------------------------------------------------- */
  function formatDate(ms) {
    var d = new Date(ms);
    var y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + dd;
  }
  function ensureCare(state) {
    if (!state.care || typeof state.care !== 'object') state.care = {};
    var c = state.care;
    if (!c.bath || typeof c.bath !== 'object') c.bath = { lastAtMs: null, lastClock: null, count: 0 };
    ['health', 'vaccine'].forEach(function (k) {
      if (!c[k] || typeof c[k] !== 'object') c[k] = { lastAtMs: null, nextDueMs: null, count: 0 };
    });
    return c;
  }
  function currentCheck(state, kind, atMs) {
    var c = ensureCare(state);
    var rec = c[kind];
    if (!rec || rec.nextDueMs == null) return false;
    return rec.nextDueMs > atMs;
  }
  function normalizeCare(raw) {
    var out = { bath: { lastAtMs: null, lastClock: null, count: 0 }, health: { lastAtMs: null, nextDueMs: null, count: 0 }, vaccine: { lastAtMs: null, nextDueMs: null, count: 0 } };
    if (!raw || typeof raw !== 'object') return out;
    function num(v) { var n = Number(v); return isFinite(n) && n > 0 ? n : null; }
    if (raw.bath && typeof raw.bath === 'object') {
      out.bath.lastAtMs = num(raw.bath.lastAtMs);
      out.bath.lastClock = isFinite(Number(raw.bath.lastClock)) ? Number(raw.bath.lastClock) : null;
      out.bath.count = Math.max(0, Math.floor(Number(raw.bath.count) || 0));
    }
    ['health', 'vaccine'].forEach(function (k) {
      var r = raw[k]; if (!r || typeof r !== 'object') return;
      out[k].lastAtMs = num(r.lastAtMs);
      out[k].nextDueMs = num(r.nextDueMs);
      out[k].count = Math.max(0, Math.floor(Number(r.count) || 0));
    });
    return out;
  }

  /* 점수 가산(안전 산책 보너스 반영) ------------------------------------ */
  function addScore(state, base, opts) {
    opts = opts || {};
    var pts = Number(base) || 0;
    if (pts <= 0) return 0;
    var mul = 1;
    if (opts.careBonus !== false) mul = safeWalkBonus(state, opts.nowMs != null ? opts.nowMs : nowMs()).mul;
    var gain = Math.round(pts * mul);
    state.score = Math.max(0, Math.round((Number(state.score) || 0) + gain));
    state.collection = state.collection || {};
    state.collection.score = state.score;
    return gain;
  }

  /* 목욕 ---------------------------------------------------------------- */
  function bath(state, dogId, atMs) {
    var S = root.V6State;
    var dog = (S && S.getDog && S.getDog(state, dogId)) || (S && S.activeDog ? S.activeDog(state) : null);
    if (!dog) return { ok: false, reason: 'no_dog' };
    var c = ensureCare(state);
    var clock = Number(state.clock) || 0;
    var last = c.bath.lastClock;
    var waitSec = (last != null) ? BATH.cooldownSec - (clock - last) : 0;
    if (waitSec > 0.001) return { ok: false, reason: 'cooldown', waitSec: round2(waitSec) };
    var st = dog.stats;
    var beforeC = st.cleanliness, beforeM = st.mood, beforeH = st.health;
    st.cleanliness = clamp(st.cleanliness + BATH.cleanliness, 0, 100);
    st.mood = clamp(st.mood + BATH.mood, 0, 100);
    st.health = clamp(st.health + BATH.health, 0, 100);
    var ms = atMs != null ? atMs : nowMs();
    c.bath = { lastAtMs: ms, lastClock: clock, count: (c.bath.count || 0) + 1, lastDate: formatDate(ms) };
    var gain = addScore(state, BATH.score, { nowMs: ms });
    state.updatedAt = nowMs();
    return {
      ok: true, action: 'bath', dogId: dog.id, count: c.bath.count,
      applied: { cleanliness: round2(st.cleanliness - beforeC), mood: round2(st.mood - beforeM), health: round2(st.health - beforeH) },
      score: gain
    };
  }

  /* 건강검진 / 예방접종 체크 ------------------------------------------- */
  function recordCheckup(state, dogId, kind, atMs) {
    if (kind !== 'health' && kind !== 'vaccine') return { ok: false, reason: 'unknown_kind' };
    var S = root.V6State;
    var dog = (S && S.getDog && S.getDog(state, dogId)) || (S && S.activeDog ? S.activeDog(state) : null);
    if (!dog) return { ok: false, reason: 'no_dog' };
    var c = ensureCare(state);
    var ms = atMs != null ? atMs : nowMs();
    var rec = c[kind];
    if (rec.nextDueMs != null && rec.nextDueMs > ms) {
      return { ok: false, reason: 'up_to_date', kind: kind, nextDueMs: rec.nextDueMs, nextDueDate: formatDate(rec.nextDueMs), count: rec.count || 0 };
    }
    var eff = CHECKUP[kind];
    var st = dog.stats;
    var beforeH = st.health, beforeM = st.mood;
    st.health = clamp(st.health + eff.health, 0, 100);
    st.mood = clamp(st.mood + eff.mood, 0, 100);
    var nextDueMs = ms + CHECK_INTERVAL_DAYS[kind] * DAY_MS;
    c[kind] = { lastAtMs: ms, nextDueMs: nextDueMs, count: (rec.count || 0) + 1, lastDate: formatDate(ms), nextDueDate: formatDate(nextDueMs) };
    var gain = addScore(state, eff.score, { nowMs: ms });
    state.updatedAt = nowMs();
    return {
      ok: true, kind: kind, dogId: dog.id, count: c[kind].count,
      applied: { health: round2(st.health - beforeH), mood: round2(st.mood - beforeM) },
      nextDueMs: nextDueMs, nextDueDate: formatDate(nextDueMs), score: gain
    };
  }
  function checkup(state, dogId, kind, atMs) { return recordCheckup(state, dogId, kind, atMs); }

  /* 안전 산책 보너스: 검진·접종 모두 유효기간 내 ---------------------------------- */
  function safeWalkBonus(state, atMs) {
    var now = atMs != null ? atMs : nowMs();
    var healthCurrent = currentCheck(state, 'health', now);
    var vaccineCurrent = currentCheck(state, 'vaccine', now);
    var active = healthCurrent && vaccineCurrent;
    return { active: active, mul: active ? SAFE_WALK_MUL : 1, healthCurrent: healthCurrent, vaccineCurrent: vaccineCurrent };
  }

  /* UI 상태 요약 -------------------------------------------------------- */
  function status(state, atMs) {
    var now = atMs != null ? atMs : nowMs();
    var c = ensureCare(state);
    function one(kind) {
      var r = c[kind];
      var current = r.nextDueMs != null && r.nextDueMs > now;
      return {
        done: r.lastAtMs != null, current: current, count: r.count || 0,
        lastAtMs: r.lastAtMs, lastDate: r.lastAtMs ? formatDate(r.lastAtMs) : null,
        nextDueMs: r.nextDueMs, nextDueDate: r.nextDueMs ? formatDate(r.nextDueMs) : null,
        daysLeft: r.nextDueMs != null ? Math.max(0, Math.ceil((r.nextDueMs - now) / DAY_MS)) : null,
        intervalDays: CHECK_INTERVAL_DAYS[kind]
      };
    }
    var bathStatus = { count: c.bath.count || 0, lastAtMs: c.bath.lastAtMs, lastDate: c.bath.lastAtMs ? formatDate(c.bath.lastAtMs) : null, cooldownLeftSec: 0 };
    if (c.bath.lastClock != null) bathStatus.cooldownLeftSec = Math.max(0, round2(BATH.cooldownSec - ((Number(state.clock) || 0) - c.bath.lastClock)));
    var bonus = safeWalkBonus(state, now);
    return {
      bath: bathStatus, health: one('health'), vaccine: one('vaccine'),
      safeWalkBonus: bonus, bonusPct: bonus.active ? Math.round((bonus.mul - 1) * 100) : 0,
      intervals: { healthDays: CHECK_INTERVAL_DAYS.health, vaccineDays: CHECK_INTERVAL_DAYS.vaccine }
    };
  }

  root.V7Care = {
    DAY_MS: DAY_MS, CHECK_INTERVAL_DAYS: CHECK_INTERVAL_DAYS, BATH: BATH, CHECKUP: CHECKUP, SAFE_WALK_MUL: SAFE_WALK_MUL,
    ICON_SLOTS: ICON_SLOTS, slots: slots, slotFor: slotFor, setIcons: setIcons, iconHtml: iconHtml,
    formatDate: formatDate, ensureCare: ensureCare, normalizeCare: normalizeCare,
    addScore: addScore, bath: bath, checkup: checkup, recordCheckup: recordCheckup,
    safeWalkBonus: safeWalkBonus, status: status, currentCheck: currentCheck
  };
  root.V7_ICON_SLOTS = ICON_SLOTS;
})(typeof window !== 'undefined' ? window : globalThis);
