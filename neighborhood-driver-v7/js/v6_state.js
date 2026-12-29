/* ==========================================================================
 * 멍멍골목 v7 — v6_state.js
 *  · 게임 상태 스키마(주인·다견·인벤토리·장착·코인·환경·채팅·배변·수집·점수·콤보·케어)
 *  · 다견 추가/전환/동행, 상태 수치 틱(포만감·수분·청결·기분·건강·체온), 돌봄 상호작용
 *  · 배변 발생/배변패드 정리, 산책 거리 마일스톤·미니 스팟 방문
 *  · v7 보상/감점 루프: 점수(score)·안전 산책 콤보(safeWalkCombo)·산책 시간 점수·
 *    무단횡당 감점(applyJaywalkPenalty) / 횡단보도 안전 통과 보너스(applyCrosswalkSafe)
 *  · v7 케어 기록(state.care: 목욕·건강검진·예방접종) — V7Care 모듈과 함께 localStorage 영속
 *  · localStorage 직렬화/복원/초기화 (v7 키 nd_v7_save_v1, v6 키 nd_v6_save_v1 자동 이전)
 *  · 카탈로그 상수는 window.V6_CATALOG_DATA(data/v6_catalog_data.js)만 읽는다(20견종은 v7_breeds_20 동기화).
 * ========================================================================== */
(function (root) {
  'use strict';

  var SAVE_KEY = 'nd_v7_save_v1';
  var LEGACY_KEY = 'nd_v6_save_v1';
  var SAVE_VERSION = 2;
  var SCORE_RULES = {
    milestoneScore: 10, spotScore: 20, poopCleanScore: 8,
    comboStepScore: 2, comboBonusCap: 20, comboMaxCount: 10,
    walkTimeEverySec: 15, walkTimeScore: 3,
    jaywalkPenalty: 15, crosswalkSafeScore: 3
  };

  function cat() { return root.V6_CATALOG_DATA; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function nowMs() { return Date.now(); }
  function round2(v) { return Math.round(v * 100) / 100; }
  function uniqId(prefix) { return prefix + '-' + nowMs().toString(36) + '-' + Math.floor(Math.random() * 1e6).toString(36); }
  function randRange(a, b) { return a + Math.random() * (b - a); }

  function findBreed(id) {
    var list = (cat() && cat().breeds) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    // v6 저장 데이터 호환(golden → golden_retriever, bichon → bichon_frise 등)
    if (root.V7_BREEDS_20 && root.V7_BREEDS_20.normalizeId) {
      var nid = root.V7_BREEDS_20.normalizeId(id);
      if (nid !== id) { for (var j = 0; j < list.length; j++) if (list[j].id === nid) return list[j]; }
    }
    return null;
  }
  function findItem(id) {
    var list = (cat() && cat().items) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function weatherDef(id) {
    var list = (cat() && cat().env && cat().env.weathers) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0] || { id: 'clear', tempDelta: 0, rainIntensity: 0 };
  }
  function timeDef(id) {
    var list = (cat() && cat().env && cat().env.times) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0] || { id: 'day', baseTemp: 18 };
  }
  function calcTemp(timeId, weatherId) {
    return round2((timeDef(timeId).baseTemp || 18) + (weatherDef(weatherId).tempDelta || 0));
  }

  function normalizeName(name) {
    var s = String(name == null ? '' : name).replace(/\s+/g, ' ').trim();
    if (!s) return '';
    return s.slice(0, 10);
  }
  function defaultDogName(index) {
    var names = (cat() && cat().walk && cat().walk.defaultNames) || ['초코', '보리', '콩이', '두부', '단추'];
    return names[Math.abs(index || 0) % names.length];
  }
  function defaultStats() {
    var init = (cat() && cat().stats && cat().stats.initial) || { satiety: 80, hydration: 80, cleanliness: 85, mood: 80, health: 90, bodyTemp: 38.6 };
    return { satiety: init.satiety, hydration: init.hydration, cleanliness: init.cleanliness, mood: init.mood, health: init.health, bodyTemp: init.bodyTemp };
  }

  function makeDog(opts, index) {
    opts = opts || {};
    var breedIds = ((cat() && cat().breeds) || []).map(function (b) { return b.id; });
    var wantBreed = opts.breed;
    if (root.V7_BREEDS_20 && root.V7_BREEDS_20.normalizeId) wantBreed = root.V7_BREEDS_20.normalizeId(wantBreed);
    var breed = breedIds.indexOf(wantBreed) >= 0 ? wantBreed : (breedIds.indexOf(opts.breed) >= 0 ? opts.breed : (breedIds[0] || 'shiba'));
    var sex = opts.sex === 'female' ? 'female' : 'male';
    var name = normalizeName(opts.name) || defaultDogName(index || 0);
    return {
      id: opts.id || uniqId('dog'),
      name: name,
      breed: breed,
      sex: sex,
      stats: defaultStats(),
      poopTimer: -1,
      cooldowns: {},
      adoptedAt: nowMs()
    };
  }

  function createInitialState() {
    var c = cat() || {};
    var walk = c.walk || {};
    var envCfg = c.env || {};
    var auto = envCfg.autoCycle || {};
    var firstDog = makeDog({ name: defaultDogName(0), breed: 'shiba', sex: 'male' }, 0);
    var weather = (auto.weatherOrder && auto.weatherOrder[0]) || 'clear';
    var timeOfDay = (auto.timeOrder && auto.timeOrder[0]) || 'day';
    return {
      version: SAVE_VERSION,
      createdAt: nowMs(),
      updatedAt: nowMs(),
      clock: 0,
      owner: { gender: 'male' },
      coins: walk.startCoins == null ? 20 : walk.startCoins,
      dogs: [firstDog],
      activeDogId: firstDog.id,
      companionIds: [],
      inventory: { snack: 2, water: 2, pad: 1 },
      equipped: { stroller: null, outfit: null, raincoat: null, umbrella: null },
      cart: [],
      env: {
        weather: weather,
        timeOfDay: timeOfDay,
        tempC: calcTemp(timeOfDay, weather),
        auto: auto.enabled !== false,
        wetness: 0,
        weatherTimer: 0,
        timeTimer: 0
      },
      collection: {
        distanceM: 0,
        totalDistM: 0,
        nextMilestoneM: walk.milestoneMeters || 60,
        milestones: 0,
        poopCleaned: 0,
        spotsHit: 0,
        spotIndex: 0,
        coinsEarned: 0,
        score: 0
      },
      /* v7: 점수·안전 산책 콤보·산책 시간·무단횡단/횡단보도 기록·케어 기록 */
      score: 0,
      safeWalkCombo: 0,
      maxSafeWalkCombo: 0,
      walkSeconds: 0,
      walkTimeScoreAcc: 0,
      jaywalkCount: 0,
      crosswalkSafeCount: 0,
      care: (root.V7Care && root.V7Care.normalizeCare) ? root.V7Care.normalizeCare(null) : { bath: { lastAtMs: null, lastClock: null, count: 0 }, health: { lastAtMs: null, nextDueMs: null, count: 0 }, vaccine: { lastAtMs: null, nextDueMs: null, count: 0 } },
      poops: [],
      chat: []
    };
  }

  // ------------------------------------------------------------------ 조회
  function getDog(state, id) {
    if (!state || !state.dogs) return null;
    for (var i = 0; i < state.dogs.length; i++) if (state.dogs[i].id === id) return state.dogs[i];
    return null;
  }
  function activeDog(state) { return getDog(state, state.activeDogId) || (state.dogs && state.dogs[0]) || null; }
  function walkingDogIds(state) {
    var out = [];
    if (!state || !state.dogs) return out;
    if (state.activeDogId) out.push(state.activeDogId);
    (state.companionIds || []).forEach(function (id) { if (id !== state.activeDogId && getDog(state, id)) out.push(id); });
    return out;
  }
  function dogSum(stats) { return stats.satiety + stats.hydration + stats.cleanliness + stats.mood + stats.health; }

  function condition(dog) {
    var c = cat();
    var th = (c && c.stats && c.stats.thresholds) || {};
    var dtCfg = (c && c.env && c.env.dogTemp) || { comfortMin: 38.0, comfortMax: 39.2 };
    if (!dog) return { code: 'none', label: '-', icon: '❔' };
    var s = dog.stats;
    if (s.health < (th.sickBelow || 30)) return { code: 'sick', label: '컨디션 나쁨', icon: '🤒' };
    if (s.bodyTemp < (dtCfg.comfortMin || 38.0)) return { code: 'cold', label: '추워해요', icon: '🥶' };
    if (s.bodyTemp > (dtCfg.comfortMax || 39.2)) return { code: 'hot', label: '더워해요', icon: '🥵' };
    if (s.satiety < (th.hungryBelow || 20)) return { code: 'hungry', label: '배고파요', icon: '🍽️' };
    if (s.hydration < (th.thirstyBelow || 20)) return { code: 'thirsty', label: '목말라요', icon: '💦' };
    if (s.cleanliness < (th.dirtyBelow || 25)) return { code: 'dirty', label: '지저분해요', icon: '🧼' };
    if (s.mood < (th.sadBelow || 25)) return { code: 'sad', label: '기분이 가라앉음', icon: '😢' };
    if (dogSum(s) > 420) return { code: 'great', label: '아주 좋아요', icon: '😄' };
    return { code: 'good', label: '컨디션 좋음', icon: '🙂' };
  }

  // ------------------------------------------------------------------ 다견 관리
  function addDog(state, opts) {
    var walk = cat().walk || {};
    var maxDogs = walk.maxDogs || 5;
    if (state.dogs.length >= maxDogs) return { ok: false, reason: 'max_dogs', maxDogs: maxDogs };
    var used = {};
    state.dogs.forEach(function (d) { used[d.name] = true; });
    var o = Object.assign({}, opts || {});
    if (!normalizeName(o.name)) {
      for (var i = 0; i < 20; i++) { var nm = defaultDogName(i); if (!used[nm]) { o.name = nm; break; } }
    }
    var dog = makeDog(o, state.dogs.length);
    var base = dog.name, n = 2;
    while (used[dog.name] && opts && normalizeName(opts.name)) { dog.name = normalizeName(base + ' ' + n).slice(0, 10); n++; if (n > 9) break; }
    state.dogs.push(dog);
    state.updatedAt = nowMs();
    return { ok: true, dog: dog };
  }
  function renameDog(state, id, name) {
    var dog = getDog(state, id);
    if (!dog) return { ok: false, reason: 'no_dog' };
    var nm = normalizeName(name);
    if (!nm) return { ok: false, reason: 'empty_name' };
    dog.name = nm; state.updatedAt = nowMs();
    return { ok: true, dog: dog };
  }
  function setDogSex(state, id, sex) {
    var dog = getDog(state, id);
    if (!dog) return { ok: false, reason: 'no_dog' };
    dog.sex = sex === 'female' ? 'female' : 'male'; state.updatedAt = nowMs();
    return { ok: true, dog: dog };
  }
  function setDogBreed(state, id, breedId) {
    var dog = getDog(state, id);
    if (!dog) return { ok: false, reason: 'no_dog' };
    if (!findBreed(breedId)) return { ok: false, reason: 'unknown_breed' };
    dog.breed = breedId; state.updatedAt = nowMs();
    return { ok: true, dog: dog };
  }
  function setOwnerGender(state, gender) {
    state.owner = state.owner || {};
    state.owner.gender = gender === 'female' ? 'female' : 'male';
    state.updatedAt = nowMs();
    return state.owner.gender;
  }
  function setActiveDog(state, id) {
    if (!getDog(state, id)) return { ok: false, reason: 'no_dog' };
    state.activeDogId = id;
    state.companionIds = (state.companionIds || []).filter(function (x) { return x !== id; });
    state.updatedAt = nowMs();
    return { ok: true, activeDogId: id };
  }
  function toggleCompanion(state, id) {
    if (!getDog(state, id)) return { ok: false, reason: 'no_dog' };
    if (id === state.activeDogId) return { ok: false, reason: 'active_dog' };
    var list = state.companionIds || (state.companionIds = []);
    var i = list.indexOf(id);
    if (i >= 0) { list.splice(i, 1); state.updatedAt = nowMs(); return { ok: true, added: false, companionIds: list.slice() }; }
    var maxC = (cat().walk && cat().walk.maxCompanions) || 3;
    if (list.length >= maxC) return { ok: false, reason: 'max_companions', maxCompanions: maxC };
    list.push(id); state.updatedAt = nowMs();
    return { ok: true, added: true, companionIds: list.slice() };
  }

  // ------------------------------------------------------------------ 효과/상호작용
  function applyEffect(stats, effect) {
    var c = cat();
    var dtCfg = c.env.dogTemp;
    var out = {};
    for (var k in effect) {
      if (!Object.prototype.hasOwnProperty.call(effect, k)) continue;
      var v = effect[k];
      if (k === 'bodyTemp') {
        stats.bodyTemp = round2(clamp(v, dtCfg.minTemp, dtCfg.maxTemp));
        out.bodyTemp = stats.bodyTemp;
      } else if (Object.prototype.hasOwnProperty.call(stats, k)) {
        var before = stats[k];
        stats[k] = clamp(before + v, c.stats.min, c.stats.max);
        out[k] = round2(stats[k] - before);
      }
    }
    return out;
  }

  function interact(state, dogId, action) {
    var c = cat();
    var dog = getDog(state, dogId) || activeDog(state);
    if (!dog) return { ok: false, reason: 'no_dog' };
    var def = c.interactions && c.interactions[action];
    if (!def) return { ok: false, reason: 'unknown_action' };
    var now = state.clock || 0;
    if (!dog.cooldowns) dog.cooldowns = {};
    if (dog.cooldowns[action] && now < dog.cooldowns[action]) {
      return { ok: false, reason: 'cooldown', waitSec: round2(dog.cooldowns[action] - now) };
    }
    var effect = {};
    if (def.effect) for (var k in def.effect) effect[k] = def.effect[k];
    var consumed = null;
    if (def.item) {
      if ((state.inventory[def.item] || 0) <= 0) return { ok: false, reason: 'no_item', item: def.item };
      var item = findItem(def.item);
      if (item && item.effect) {
        for (var ek in item.effect) {
          if (['satiety', 'hydration', 'cleanliness', 'mood', 'health', 'bodyTemp'].indexOf(ek) >= 0) effect[ek] = (effect[ek] || 0) + item.effect[ek];
        }
      }
      state.inventory[def.item] -= 1;
      consumed = def.item;
    }
    if (action === 'play' && (state.inventory.toy || 0) > 0) {
      var toy = findItem('toy');
      if (toy && toy.effect && toy.effect.playMoodBonus) effect.mood = (effect.mood || 0) + toy.effect.playMoodBonus;
    }
    var applied = applyEffect(dog.stats, effect);
    dog.cooldowns[action] = now + (def.cooldownSec || 1);
    state.updatedAt = nowMs();
    return { ok: true, action: action, dogId: dog.id, applied: applied, consumed: consumed };
  }

  // ------------------------------------------------------------------ 배변
  function spawnPoop(state, dogId, x, z) {
    var p = { id: uniqId('poop'), dogId: dogId, x: round2(x), z: round2(z), ts: nowMs() };
    state.poops.push(p);
    state.updatedAt = nowMs();
    return p;
  }
  function cleanPoop(state, poopId) {
    var idx = -1;
    for (var i = 0; i < state.poops.length; i++) if (state.poops[i].id === poopId) { idx = i; break; }
    if (idx < 0) return { ok: false, reason: 'not_found' };
    if ((state.inventory.pad || 0) <= 0) return { ok: false, reason: 'no_pad' };
    var poop = state.poops[idx];
    state.inventory.pad -= 1;
    state.poops.splice(idx, 1);
    var w = cat().walk || {};
    var coins = w.poopCleanCoins == null ? 3 : w.poopCleanCoins;
    state.coins += coins;
    state.collection.coinsEarned = (state.collection.coinsEarned || 0) + coins;
    state.collection.poopCleaned = (state.collection.poopCleaned || 0) + 1;
    var dog = getDog(state, poop.dogId) || activeDog(state);
    if (dog) {
      dog.stats.cleanliness = clamp(dog.stats.cleanliness + (w.poopCleanCleanliness || 12), 0, 100);
      dog.stats.mood = clamp(dog.stats.mood + 3, 0, 100);
    }
    // v7 보상: 배변 정리 = 안전 산책 콤보 +1 · 점수(기본 8 + 콤보 보너스)
    var combo = bumpCombo(state);
    var gain = awardScore(state, SCORE_RULES.poopCleanScore + comboBonus(combo));
    state.updatedAt = nowMs();
    return { ok: true, coins: coins, score: gain, combo: combo, poopId: poop.id, dogId: poop.dogId, padsLeft: state.inventory.pad };
  }

  // ------------------------------------------------------------------ v7 점수·콤보·감점
  function awardScore(state, base, opts) {
    if (!(base > 0)) return 0;
    if (root.V7Care && root.V7Care.addScore) return root.V7Care.addScore(state, base, opts);
    var gain = Math.round(base);
    state.score = Math.max(0, Math.round((Number(state.score) || 0) + gain));
    state.collection.score = state.score;
    return gain;
  }
  function comboBonus(combo) {
    return Math.min(SCORE_RULES.comboBonusCap, Math.max(0, combo - 1) * SCORE_RULES.comboStepScore);
  }
  function bumpCombo(state) {
    state.safeWalkCombo = Math.max(0, Math.floor(Number(state.safeWalkCombo) || 0)) + 1;
    state.maxSafeWalkCombo = Math.max(Number(state.maxSafeWalkCombo) || 0, state.safeWalkCombo);
    return state.safeWalkCombo;
  }
  function resetCombo(state) {
    state.safeWalkCombo = 0;
    return 0;
  }
  /* 무단횡당 판정: 점수 감점 + 안전 산책 콤보 리셋 */
  function applyJaywalkPenalty(state, ev) {
    var pen = SCORE_RULES.jaywalkPenalty;
    var before = Math.max(0, Math.round(Number(state.score) || 0));
    var after = Math.max(0, before - pen);
    state.score = after; state.collection = state.collection || {}; state.collection.score = after;
    state.jaywalkCount = Math.max(0, Math.floor(Number(state.jaywalkCount) || 0)) + 1;
    var prevCombo = state.safeWalkCombo || 0;
    resetCombo(state);
    state.updatedAt = nowMs();
    return { ok: true, penalty: before - after, score: after, comboBefore: prevCombo, combo: 0, jaywalkCount: state.jaywalkCount, roadName: (ev && ev.roadName) || '', cooldownSec: (ev && ev.cooldownSec) || 0 };
  }
  /* 횡단보도로 안전하게 건넜을 때 보너스 */
  function applyCrosswalkSafe(state, ev) {
    state.crosswalkSafeCount = Math.max(0, Math.floor(Number(state.crosswalkSafeCount) || 0)) + 1;
    var gain = awardScore(state, SCORE_RULES.crosswalkSafeScore);
    state.updatedAt = nowMs();
    return { ok: true, score: gain, total: state.score, crosswalkSafeCount: state.crosswalkSafeCount, roadName: (ev && ev.roadName) || '' };
  }
  /* 산책 시간 누적 → 15초마다 +3점 */
  function addWalkTime(state, seconds) {
    var events = [];
    if (!(seconds > 0) || !isFinite(seconds)) return events;
    state.walkSeconds = Math.max(0, (Number(state.walkSeconds) || 0) + seconds);
    state.walkTimeScoreAcc = Math.max(0, (Number(state.walkTimeScoreAcc) || 0) + seconds);
    while (state.walkTimeScoreAcc >= SCORE_RULES.walkTimeEverySec) {
      state.walkTimeScoreAcc -= SCORE_RULES.walkTimeEverySec;
      var gain = awardScore(state, SCORE_RULES.walkTimeScore);
      events.push({ type: 'walkTime', at: state.walkSeconds, score: gain });
    }
    return events;
  }

  // ------------------------------------------------------------------ 코인 수집
  function recordDistance(state, meters) {
    var w = cat().walk || {};
    var events = [];
    if (!(meters > 0) || !isFinite(meters)) return events;
    var col = state.collection;
    col.distanceM += meters;
    col.totalDistM = (col.totalDistM || 0) + meters;
    var step = w.milestoneMeters || 60;
    var reward = w.coinPerMilestone == null ? 2 : w.coinPerMilestone;
    while (col.distanceM >= col.nextMilestoneM) {
      col.milestones += 1;
      state.coins += reward;
      col.coinsEarned = (col.coinsEarned || 0) + reward;
      var combo = bumpCombo(state);
      var gain = awardScore(state, SCORE_RULES.milestoneScore + comboBonus(combo));
      events.push({ type: 'milestone', at: col.nextMilestoneM, coins: reward, score: gain, combo: combo });
      col.nextMilestoneM += step;
    }
    return events;
  }
  function hitSpot(state, spotIndex, totalSpots) {
    var w = cat().walk || {};
    var total = totalSpots || w.spotCount || 4;
    var cur = state.collection.spotIndex || 0;
    if (spotIndex !== cur) return { ok: false, reason: 'wrong_spot' };
    var coins = w.spotCoins == null ? 5 : w.spotCoins;
    state.coins += coins;
    state.collection.coinsEarned = (state.collection.coinsEarned || 0) + coins;
    state.collection.spotsHit = (state.collection.spotsHit || 0) + 1;
    state.collection.spotIndex = (cur + 1) % total;
    var combo = bumpCombo(state);
    var gain = awardScore(state, SCORE_RULES.spotScore + comboBonus(combo));
    state.updatedAt = nowMs();
    return { ok: true, coins: coins, score: gain, combo: combo, nextSpotIndex: state.collection.spotIndex };
  }

  // ------------------------------------------------------------------ 상태 틱
  function tick(state, dt, ctx) {
    ctx = ctx || {};
    dt = Math.max(0, Math.min(dt || 0, 1));
    var c = cat();
    var events = [];
    if (!state || !state.dogs || !state.dogs.length || dt <= 0) return events;
    state.clock = (state.clock || 0) + dt;

    var walking = !!ctx.walking;
    var weatherId = ctx.weatherId || (state.env && state.env.weather) || 'clear';
    var timeId = ctx.timeOfDay || (state.env && state.env.timeOfDay) || 'day';
    var tempC = ctx.tempC != null ? ctx.tempC : calcTemp(timeId, weatherId);
    var wdef = weatherDef(weatherId);
    var rain = (wdef.rainIntensity || 0) > 0.01;
    var equipped = state.equipped || {};
    var stroller = equipped.stroller === 'stroller';
    var raincoat = equipped.raincoat === 'raincoat';
    var outfit = equipped.outfit === 'sweater';
    var strollerItem = findItem('stroller');
    var drainMul = stroller && strollerItem && strollerItem.effect && strollerItem.effect.statDrainMul ? strollerItem.effect.statDrainMul : (stroller ? 0.7 : 1);
    var dtCfg = c.env.dogTemp;
    var rates = c.stats.ratesPerMin;
    var th = c.stats.thresholds;
    var pc = c.stats.poop;

    // 젖음(비 + 비옷 미착용 + 산책 중)
    var envState = state.env;
    var wet = envState.wetness || 0;
    if (rain && !raincoat && walking) wet += (wdef.wetRatePerSec || 0.28) * dt;
    else wet -= (dtCfg.wetDryPerSec || 0.34) * dt;
    envState.wetness = clamp(wet, 0, 1);
    wet = envState.wetness;

    // 기온 기반 목표 체온
    var coldSev = clamp(((dtCfg.coldStartC || 14) - tempC) / 8, 0, 1);
    var delta = 0;
    var coldPenalty = 0;
    if (tempC < (dtCfg.coldStartC || 14)) { coldPenalty = coldSev * (dtCfg.ambientFactor || 1.4); delta -= coldPenalty; }
    if (tempC > (dtCfg.hotStartC || 30)) delta += clamp((tempC - dtCfg.hotStartC) / 10, 0, 1) * (dtCfg.hotFactor || 0.8);
    var warm = 0;
    if (outfit) warm += (dtCfg.clothingBonus || 1.6) * coldSev;
    if (raincoat) warm += (dtCfg.raincoatBonus || 1.0) * coldSev;
    delta += Math.min(coldPenalty, warm);
    if (stroller && walking) delta += dtCfg.strollerBonus || 0.3;
    if (wet > 0.01) delta -= wet * (dtCfg.wetColdPenalty || 1.2);
    var targetTemp = clamp((dtCfg.normal || 38.6) + delta, dtCfg.minTemp || 36.2, dtCfg.maxTemp || 40.2);
    var warmK = 1 - Math.exp(-dt / Math.max(0.01, dtCfg.warmingTauSec || 8));

    for (var i = 0; i < state.dogs.length; i++) {
      var dog = state.dogs[i];
      var st = dog.stats;
      st.satiety = clamp(st.satiety - rates.satiety * drainMul * dt / 60, 0, 100);
      st.hydration = clamp(st.hydration - rates.hydration * drainMul * dt / 60, 0, 100);
      st.cleanliness = clamp(st.cleanliness - rates.cleanliness * drainMul * dt / 60, 0, 100);

      var moodRate = -rates.mood * drainMul;
      if (walking) {
        moodRate += rates.moodWalkBonus || 0;
        if (stroller) moodRate += rates.moodStrollerBonus || 0;
      }
      if (wet > 0.35 || (rain && !raincoat && walking)) moodRate -= (rates.moodWetPenalty || 2) * Math.max(0.5, wet);
      st.mood = clamp(st.mood + moodRate * dt / 60, 0, 100);

      // 치우지 않은 배변 방치 페널티
      var dirtyCount = 0;
      for (var p = 0; p < state.poops.length; p++) if (state.poops[p].dogId === dog.id) dirtyCount++;
      if (dirtyCount > 0) st.mood = clamp(st.mood - (rates.dirtyAuraMoodPenalty || 1.2) * dt / 60, 0, 100);

      // 체온 이동
      st.bodyTemp = round2(clamp(st.bodyTemp + (targetTemp - st.bodyTemp) * warmK, dtCfg.minTemp || 36.2, dtCfg.maxTemp || 40.2));

      // 건강/기분: 추위·더위·굶주림·갈증
      var cold = st.bodyTemp < (dtCfg.comfortMin || 38.0) || st.bodyTemp > (dtCfg.comfortMax || 39.2);
      if (cold) {
        st.health -= (rates.coldHealthDecay || 2) * dt / 60;
        st.mood -= (rates.coldMoodDecay || 1) * dt / 60;
      }
      var starving = st.satiety < (th.hungryBelow || 20);
      var parched = st.hydration < (th.thirstyBelow || 20);
      if (starving) st.health -= (rates.healthDecayWhenSick || 2) * dt / 60;
      if (parched) st.health -= (rates.healthDecayWhenSick || 2) * dt / 60;
      if (!cold && !starving && !parched && st.health < 100) st.health += (rates.healthRegenWhenWell || 0.4) * dt / 60;
      st.health = clamp(st.health, 0, 100);
      st.mood = clamp(st.mood, 0, 100);

      // 산책 중 배변 타이머
      if (walking) {
        if (!(dog.poopTimer >= 0)) dog.poopTimer = randRange(pc.firstMinSec || 22, pc.firstMaxSec || 40);
        dog.poopTimer -= dt;
        if (dog.poopTimer <= 0) {
          events.push({ type: 'poop', dogId: dog.id });
          st.cleanliness = clamp(st.cleanliness - (pc.cleanlinessPenalty || 10), 0, 100);
          dog.poopTimer = randRange(pc.intervalMinSec || 30, pc.intervalMaxSec || 55);
        }
      }

      // 추위 진입 이벤트(전환 시 1회)
      var wasCold = !!dog._wasCold;
      if (cold && !wasCold) events.push({ type: 'cold', dogId: dog.id });
      dog._wasCold = cold;
    }
    state.updatedAt = nowMs();
    return events;
  }

  // ------------------------------------------------------------------ 직렬화/저장
  function serialize(state) { return JSON.stringify(state); }

  function deserialize(str) {
    var raw;
    try { raw = typeof str === 'string' ? JSON.parse(str) : str; } catch (e) { return null; }
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.dogs)) return null;
    var base = createInitialState();
    var out = Object.assign({}, base, raw);
    out.version = SAVE_VERSION;
    out.owner = Object.assign({}, base.owner, raw.owner || {});
    if (out.owner.gender !== 'female') out.owner.gender = 'male';
    out.inventory = Object.assign({}, base.inventory, raw.inventory || {});
    out.equipped = Object.assign({ stroller: null, outfit: null, raincoat: null, umbrella: null }, raw.equipped || {});
    out.cart = Array.isArray(raw.cart) ? raw.cart.filter(function (l) { return l && typeof l.itemId === 'string' && l.qty > 0; }).map(function (l) { return { itemId: l.itemId, qty: Math.min(99, Math.max(1, Math.floor(l.qty))) }; }) : [];
    out.poops = Array.isArray(raw.poops) ? raw.poops.filter(function (p) { return p && typeof p.id === 'string' && isFinite(p.x) && isFinite(p.z); }) : [];
    var maxLog = (cat().walk && cat().walk.maxChatLog) || 40;
    out.chat = Array.isArray(raw.chat) ? raw.chat.slice(-maxLog) : [];
    out.collection = Object.assign({}, base.collection, raw.collection || {});
    out.env = Object.assign({}, base.env, raw.env || {});
    if (!out.env.weather || !weatherDef(out.env.weather).id) out.env.weather = base.env.weather;
    if (!out.env.timeOfDay || !timeDef(out.env.timeOfDay).id) out.env.timeOfDay = base.env.timeOfDay;
    out.env.tempC = calcTemp(out.env.timeOfDay, out.env.weather);
    out.env.wetness = clamp(Number(out.env.wetness) || 0, 0, 1);

    out.dogs = [];
    raw.dogs.forEach(function (d, idx) {
      if (!d || typeof d !== 'object') return;
      var dog = makeDog({ id: (typeof d.id === 'string' && d.id) ? d.id : undefined, name: d.name, breed: d.breed, sex: d.sex }, idx);
      var st = defaultStats();
      var ds = d.stats || {};
      ['satiety', 'hydration', 'cleanliness', 'mood', 'health'].forEach(function (k) {
        var v = Number(ds[k]); st[k] = clamp(isFinite(v) ? v : st[k], 0, 100);
      });
      var bt = Number(ds.bodyTemp);
      st.bodyTemp = clamp(isFinite(bt) ? bt : st.bodyTemp, 36.0, 41.0);
      dog.stats = st;
      dog.poopTimer = typeof d.poopTimer === 'number' ? d.poopTimer : -1;
      dog.cooldowns = (d.cooldowns && typeof d.cooldowns === 'object') ? d.cooldowns : {};
      out.dogs.push(dog);
    });
    if (!out.dogs.length) out.dogs = base.dogs;
    if (!out.dogs.some(function (d) { return d.id === out.activeDogId; })) out.activeDogId = out.dogs[0].id;
    out.companionIds = (Array.isArray(raw.companionIds) ? raw.companionIds : []).filter(function (id) {
      return id !== out.activeDogId && out.dogs.some(function (d) { return d.id === id; });
    });
    out.coins = Math.max(0, Math.floor(Number(raw.coins) || 0));
    out.clock = Number(raw.clock) || 0;
    // v7: 점수·콤보·산책 시간·무단횡단/횡단보도·케어 기록 복원
    out.score = Math.max(0, Math.floor(Number(raw.score) || 0));
    out.safeWalkCombo = Math.max(0, Math.floor(Number(raw.safeWalkCombo) || 0));
    out.maxSafeWalkCombo = Math.max(out.safeWalkCombo, Math.floor(Number(raw.maxSafeWalkCombo) || 0));
    out.walkSeconds = Math.max(0, Number(raw.walkSeconds) || 0);
    out.walkTimeScoreAcc = Math.max(0, Number(raw.walkTimeScoreAcc) || 0);
    out.jaywalkCount = Math.max(0, Math.floor(Number(raw.jaywalkCount) || 0));
    out.crosswalkSafeCount = Math.max(0, Math.floor(Number(raw.crosswalkSafeCount) || 0));
    out.care = (root.V7Care && root.V7Care.normalizeCare) ? root.V7Care.normalizeCare(raw.care) : (raw.care || base.care);
    out.collection.score = out.score;
    out.updatedAt = nowMs();
    return out;
  }

  function save(state, storage) {
    var s = storage || root.localStorage;
    if (!s || typeof s.setItem !== 'function') return false;
    try { s.setItem(SAVE_KEY, serialize(state)); return true; } catch (e) { return false; }
  }
  function load(storage) {
    var s = storage || root.localStorage;
    if (!s || typeof s.getItem !== 'function') return null;
    try {
      var raw = s.getItem(SAVE_KEY);
      if (!raw) raw = s.getItem(LEGACY_KEY); // v6 저장 자동 이전
      if (!raw) return null;
      return deserialize(raw);
    } catch (e) { return null; }
  }
  function reset(storage) {
    var s = storage || root.localStorage;
    if (s && typeof s.removeItem === 'function') { try { s.removeItem(SAVE_KEY); s.removeItem(LEGACY_KEY); } catch (e) {} }
    return createInitialState();
  }

  root.V6State = {
    SAVE_KEY: SAVE_KEY, LEGACY_KEY: LEGACY_KEY, SAVE_VERSION: SAVE_VERSION, SCORE_RULES: SCORE_RULES,
    findBreed: findBreed, findItem: findItem, weatherDef: weatherDef, timeDef: timeDef, calcTemp: calcTemp,
    defaultStats: defaultStats, defaultDogName: defaultDogName, normalizeName: normalizeName, makeDog: makeDog,
    createInitialState: createInitialState,
    getDog: getDog, activeDog: activeDog, walkingDogIds: walkingDogIds, condition: condition, dogSum: dogSum,
    addDog: addDog, renameDog: renameDog, setDogSex: setDogSex, setDogBreed: setDogBreed, setOwnerGender: setOwnerGender,
    setActiveDog: setActiveDog, toggleCompanion: toggleCompanion,
    applyEffect: applyEffect, interact: interact,
    spawnPoop: spawnPoop, cleanPoop: cleanPoop,
    recordDistance: recordDistance, hitSpot: hitSpot,
    awardScore: awardScore, bumpCombo: bumpCombo, resetCombo: resetCombo, comboBonus: comboBonus,
    applyJaywalkPenalty: applyJaywalkPenalty, applyCrosswalkSafe: applyCrosswalkSafe, addWalkTime: addWalkTime,
    tick: tick,
    serialize: serialize, deserialize: deserialize, save: save, load: load, reset: reset
  };
})(typeof window !== 'undefined' ? window : globalThis);
