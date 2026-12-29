/* ==========================================================================
 * 우리동네 강아지 산책 v6 — v6_shop.js
 *  · 로컬 상점(가상 코인 목업, 실결제 없음): 카탈로그·장바구니·구매·인벤토리·장착·사용 효과
 *  · 순수 상태 로직만 담는다(THREE/DOM 없음) → 단위 테스트 대상. 렌더링은 v6_ui.js.
 *  · 아이템 아이콘 슬롯: item.iconUrl(기본 null) + item.iconFallback(이모지/텍스트)
 *  · 카탈로그: window.V6_CATALOG_DATA.items / walk
 * ========================================================================== */
(function (root) {
  'use strict';

  function cat() { return root.V6_CATALOG_DATA; }
  function items() { return (cat() && cat().items) || []; }
  function getItem(id) {
    var list = items();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function itemIcon(item) {
    if (!item) return { url: null, fallback: '❔' };
    return { url: item.iconUrl || null, fallback: item.iconFallback || '❔' };
  }
  function isGear(item) { return !!item && item.category === 'gear' && !!item.slot; }
  function isDurable(item) { return isGear(item) || (!!item && item.category === 'toy'); }

  function ownedCount(state, itemId) {
    return (state && state.inventory && state.inventory[itemId]) || 0;
  }
  function cartLine(state, itemId) {
    var cart = state.cart || [];
    for (var i = 0; i < cart.length; i++) if (cart[i].itemId === itemId) return cart[i];
    return null;
  }
  function cartCount(state) {
    return (state.cart || []).reduce(function (n, l) { return n + (l.qty || 0); }, 0);
  }
  function cartTotal(state) {
    return (state.cart || []).reduce(function (n, l) {
      var it = getItem(l.itemId);
      return n + (it ? it.price * l.qty : 0);
    }, 0);
  }

  function cartAdd(state, itemId, qty) {
    var it = getItem(itemId);
    if (!it) return { ok: false, reason: 'unknown_item' };
    qty = Math.max(1, Math.floor(qty || 1));
    if (isDurable(it) && (ownedCount(state, itemId) > 0 || cartLine(state, itemId))) {
      return { ok: false, reason: 'already_owned', itemId: itemId };
    }
    if (!state.cart) state.cart = [];
    var line = cartLine(state, itemId);
    if (line) line.qty = Math.min(99, line.qty + qty);
    else state.cart.push({ itemId: itemId, qty: Math.min(99, qty) });
    return { ok: true, count: cartCount(state), total: cartTotal(state), itemId: itemId };
  }
  function cartSetQty(state, itemId, qty) {
    var line = cartLine(state, itemId);
    if (!line) return { ok: false, reason: 'not_in_cart' };
    if (qty <= 0) return cartRemove(state, itemId);
    line.qty = Math.min(99, Math.floor(qty));
    return { ok: true, count: cartCount(state), total: cartTotal(state) };
  }
  function cartRemove(state, itemId) {
    state.cart = (state.cart || []).filter(function (l) { return l.itemId !== itemId; });
    return { ok: true, count: cartCount(state), total: cartTotal(state) };
  }
  function cartClear(state) { state.cart = []; return { ok: true, count: 0, total: 0 }; }

  /* 장바구니 결제(가상 코인 차감 + 인벤토리 반영) */
  function checkout(state) {
    var cart = state.cart || [];
    if (!cart.length) return { ok: false, reason: 'empty_cart' };
    var total = cartTotal(state);
    if (total > state.coins) {
      return { ok: false, reason: 'insufficient_coins', total: total, coins: state.coins, short: total - state.coins };
    }
    if (!state.inventory) state.inventory = {};
    state.coins -= total;
    var bought = [];
    for (var i = 0; i < cart.length; i++) {
      var line = cart[i];
      var it = getItem(line.itemId);
      if (!it) continue;
      if (isGear(it)) state.inventory[it.id] = 1;
      else if (it.category === 'toy') state.inventory[it.id] = 1;
      else state.inventory[it.id] = (state.inventory[it.id] || 0) + line.qty;
      bought.push({ itemId: it.id, name: it.name, qty: line.qty, price: it.price });
    }
    state.cart = [];
    state.updatedAt = Date.now();
    return { ok: true, total: total, bought: bought, coins: state.coins };
  }

  /* 장착/해제: slot(stroller·outfit·raincoat·umbrella)별 1개 */
  function equip(state, itemId) {
    var it = getItem(itemId);
    if (!it || !it.slot) return { ok: false, reason: 'not_equippable' };
    if (ownedCount(state, itemId) <= 0) return { ok: false, reason: 'not_owned' };
    if (!state.equipped) state.equipped = { stroller: null, outfit: null, raincoat: null, umbrella: null };
    var slot = it.slot;
    if (state.equipped[slot] === itemId) {
      state.equipped[slot] = null;
      return { ok: true, equipped: false, slot: slot, itemId: itemId };
    }
    state.equipped[slot] = itemId;
    return { ok: true, equipped: true, slot: slot, itemId: itemId };
  }
  function unequip(state, slot) {
    if (!state.equipped || !state.equipped[slot]) return { ok: false, reason: 'not_equipped' };
    var prev = state.equipped[slot];
    state.equipped[slot] = null;
    return { ok: true, slot: slot, prev: prev };
  }
  function isEquipped(state, itemId) {
    if (!state.equipped) return false;
    for (var k in state.equipped) if (state.equipped[k] === itemId) return true;
    return false;
  }
  function equippedList(state) {
    var out = [];
    if (!state.equipped) return out;
    for (var k in state.equipped) if (state.equipped[k]) out.push(state.equipped[k]);
    return out;
  }

  /* 소모품 사용(간식·물·약) — V6State.interact가 쿨다운·수량 차감·효과 반영 */
  function useItem(state, dogId, itemId) {
    var it = getItem(itemId);
    if (!it) return { ok: false, reason: 'unknown_item' };
    if (it.id === 'pad') return { ok: false, reason: 'use_by_clean_poop' };
    if (it.id === 'toy') return { ok: false, reason: 'auto_on_play' };
    if (it.category !== 'consumable') return { ok: false, reason: 'not_usable' };
    if (['snack', 'water', 'medicine'].indexOf(it.id) < 0) return { ok: false, reason: 'not_usable' };
    return root.V6State.interact(state, dogId, it.id);
  }

  /* 장착 효과: 산책 물리(유모차) · 보온(의류·비옷·유모차) · 비 보호(비옷) */
  function strollerEquipped(state) { return !!(state.equipped && state.equipped.stroller === 'stroller'); }
  function rainProtected(state) { return !!(state.equipped && state.equipped.raincoat === 'raincoat'); }
  function effectiveWalkSpeed(phys, state) {
    var w = (cat() && cat().walk) || {};
    var mul = strollerEquipped(state) ? (w.strollerSpeedMul || 1.35) : 1;
    return {
      maxV: phys.maxV * mul,
      boostV: phys.boostV * mul,
      accel: phys.accel * (strollerEquipped(state) ? 1.15 : 1),
      mul: mul
    };
  }
  function bodyTempBonus(state) {
    var sum = 0;
    equippedList(state).forEach(function (id) { var it = getItem(id); if (it && it.effect && it.effect.bodyTempBonus) sum += it.effect.bodyTempBonus; });
    return Math.round(sum * 100) / 100;
  }
  function playMoodBonus(state) {
    if (ownedCount(state, 'toy') <= 0) return 0;
    var toy = getItem('toy');
    return (toy && toy.effect && toy.effect.playMoodBonus) || 0;
  }

  root.V6Shop = {
    items: items, getItem: getItem, itemIcon: itemIcon, isGear: isGear, isDurable: isDurable,
    ownedCount: ownedCount, cartLine: cartLine, cartCount: cartCount, cartTotal: cartTotal,
    cartAdd: cartAdd, cartSetQty: cartSetQty, cartRemove: cartRemove, cartClear: cartClear,
    checkout: checkout, equip: equip, unequip: unequip, isEquipped: isEquipped, equippedList: equippedList,
    useItem: useItem, strollerEquipped: strollerEquipped, rainProtected: rainProtected,
    effectiveWalkSpeed: effectiveWalkSpeed, bodyTempBonus: bodyTempBonus, playMoodBonus: playMoodBonus
  };
})(typeof window !== 'undefined' ? window : globalThis);
