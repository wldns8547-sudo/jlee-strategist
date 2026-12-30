/* ==========================================================================
 * 우리동네 강아지 산책 v6 — v6_env.js
 *  · V6EnvCore: 날씨(맑음·흐림·비)·시간대(낮·노을·밤)·기온(°C) 상태 머신과 자동 순환
 *    — 순수 로직(THREE/DOM 없이 동작) → 단위 테스트 대상
 *  · V6Env: 3D 연출 레이어 — 하늘/조명/안개/구름/빗방울 파티클을 v5 world에 덧입힘
 *    (v5 World.applyTheme(name)를 먼저 호출한 뒤 날씨 보정을 위에 적용)
 *  · 카탈로그 상수: window.V6_CATALOG_DATA.env
 * ========================================================================== */
(function (root) {
  'use strict';

  function cat() { return root.V6_CATALOG_DATA; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function round2(v) { return Math.round(v * 100) / 100; }

  function envCfg() { return (cat() && cat().env) || {}; }
  function weatherList() { return envCfg().weathers || []; }
  function timeList() { return envCfg().times || []; }
  function weatherDef(id) {
    var list = weatherList();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0] || { id: 'clear', name: '맑음', icon: '☀️', tempDelta: 0, sunMul: 1, hemiMul: 1, fogMul: 1, exposureMul: 1, skyMix: 0, skyColor: '#9fb4c8', cloudMul: 1, cloudOpacityMul: 1, rainIntensity: 0 };
  }
  function timeDef(id) {
    var list = timeList();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0] || { id: 'day', theme: 'day', name: '낮', icon: '🌤️', baseTemp: 18 };
  }
  function autoCfg() {
    var a = envCfg().autoCycle || {};
    return {
      enabled: a.enabled !== false,
      weatherEverySec: a.weatherEverySec || 75,
      timeEverySec: a.timeEverySec || 120,
      weatherOrder: a.weatherOrder || ['clear', 'cloudy', 'rain'],
      timeOrder: a.timeOrder || ['day', 'sunset', 'night']
    };
  }

  function computeTempC(timeId, weatherId) {
    return round2((timeDef(timeId).baseTemp == null ? 18 : timeDef(timeId).baseTemp) + (weatherDef(weatherId).tempDelta || 0));
  }

  function nextInOrder(order, id) {
    var i = order.indexOf(id);
    return order[(i + 1 + order.length) % order.length];
  }

  // ------------------------------------------------------------------ 순수 상태 머신
  var V6EnvCore = {
    weatherDef: weatherDef, timeDef: timeDef, weatherList: weatherList, timeList: timeList, autoCfg: autoCfg,
    computeTempC: computeTempC,

    setWeather: function (envState, id, resetTimer) {
      var w = weatherDef(id);
      envState.weather = w.id;
      if (resetTimer !== false) envState.weatherTimer = 0;
      envState.tempC = computeTempC(envState.timeOfDay, envState.weather);
      return w;
    },
    setTime: function (envState, id, resetTimer) {
      var t = timeDef(id);
      envState.timeOfDay = t.id;
      if (resetTimer !== false) envState.timeTimer = 0;
      envState.tempC = computeTempC(envState.timeOfDay, envState.weather);
      return t;
    },
    nextWeather: function (id) { return nextInOrder(autoCfg().weatherOrder, id); },
    nextTime: function (id) { return nextInOrder(autoCfg().timeOrder, id); },

    /* 자동 순환 타이머 진행. 반환: 이벤트 배열 [{type:'weather'|'time', id, prev}] */
    step: function (envState, dt, opts) {
      var events = [];
      var a = autoCfg();
      var auto = opts && opts.auto !== undefined ? !!opts.auto : (envState.auto !== false && a.enabled);
      if (dt > 0) {
        envState.weatherTimer = (envState.weatherTimer || 0) + dt;
        envState.timeTimer = (envState.timeTimer || 0) + dt;
      }
      if (auto) {
        if (envState.weatherTimer >= a.weatherEverySec) {
          var prevW = envState.weather;
          var nw = nextInOrder(a.weatherOrder, envState.weather);
          envState.weather = nw; envState.weatherTimer = 0;
          events.push({ type: 'weather', id: nw, prev: prevW });
        }
        if (envState.timeTimer >= a.timeEverySec) {
          var prevT = envState.timeOfDay;
          var nt = nextInOrder(a.timeOrder, envState.timeOfDay);
          envState.timeOfDay = nt; envState.timeTimer = 0;
          events.push({ type: 'time', id: nt, prev: prevT });
        }
      }
      envState.tempC = computeTempC(envState.timeOfDay, envState.weather);
      return events;
    }
  };

  // ------------------------------------------------------------------ 3D 연출 레이어
  var V = {
    attached: false, scene: null, world: null, renderer: null, camera: null, THREE: null,
    rainLines: null, drops: [], currentTheme: 'day', currentWeather: 'clear'
  };

  function attach(hooks) {
    V.scene = hooks.scene; V.world = hooks.world; V.renderer = hooks.renderer;
    V.camera = hooks.camera; V.THREE = hooks.THREE;
    buildRain();
    V.attached = true;
  }

  function buildRain() {
    var THREE = V.THREE; if (!THREE || !V.scene) return;
    var COUNT = 700;
    var positions = new Float32Array(COUNT * 2 * 3);
    V.drops = [];
    for (var i = 0; i < COUNT; i++) {
      var d = {
        x: (Math.random() - 0.5) * 56, y: Math.random() * 32, z: (Math.random() - 0.5) * 56,
        len: 0.55 + Math.random() * 0.75, speed: 17 + Math.random() * 12
      };
      V.drops.push(d);
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    var mat = new THREE.LineBasicMaterial({ color: new THREE.Color('#cfe4ff'), transparent: true, opacity: 0, depthWrite: false, fog: false });
    var lines = new THREE.LineSegments(geo, mat);
    lines.frustumCulled = false; lines.visible = false; lines.name = 'v6-rain';
    V.scene.add(lines);
    V.rainLines = lines;
  }

  function colorOf(hex) { return new V.THREE.Color(hex); }

  /* 테마(낮/노을/밤) + 날씨 보정을 한 번에 적용 */
  function apply(theme, weatherId) {
    if (!V.attached) return;
    var world = V.world, THREE = V.THREE, renderer = V.renderer, scene = V.scene;
    var w = weatherDef(weatherId);
    world.applyTheme(theme);
    var t = world.THEMES[theme] || world.THEMES.day;
    V.currentTheme = theme; V.currentWeather = w.id;

    // 하늘 색을 날씨 색으로 섞기 (밤에는 어둡게)
    if (world.skyMat && w.skyMix > 0) {
      var u = world.skyMat.uniforms;
      var tint = colorOf(w.skyColor || '#9aa6b4');
      if (t.night) tint.multiplyScalar(0.32);
      u.uTop.value.lerp(tint, w.skyMix * 0.72);
      u.uMid.value.lerp(tint, w.skyMix * 0.84);
      u.uHor.value.lerp(tint, w.skyMix * 0.84);
    }
    if (world.skyMat) {
      world.skyMat.uniforms.uSunColor.value.multiplyScalar(weatherId === 'clear' ? 1 : Math.max(0.15, w.sunMul));
    }
    world.sun.intensity = (t.sunIntensity || 1) * (w.sunMul == null ? 1 : w.sunMul);
    world.hemi.intensity = (t.hemiIntensity || 1) * (w.hemiMul == null ? 1 : w.hemiMul);
    if (world.fill) world.fill.intensity = (t.fillIntensity || 0.4) * (w.hemiMul == null ? 1 : w.hemiMul);
    if (scene && scene.fog) {
      if (w.fogColor && w.skyMix > 0) scene.fog.color.lerp(colorOf(w.fogColor), w.skyMix * 0.8);
      scene.fog.density = (t.fogDensity || 0.0006) * (w.fogMul == null ? 1 : w.fogMul);
    }
    if (renderer) renderer.toneMappingExposure = (t.exposure || 1) * (w.exposureMul == null ? 1 : w.exposureMul) * 1.04;
    // 카툰 3D 화사한 파스텔 조명 보정: 반구광 하늘 #E8F6FF / 지면 #F3E2C7 + 따뜻한 방향광 #FFF3DD (낮·노을)
    if (!t.night) {
      if (world.hemi) {
        if (world.hemi.color) world.hemi.color.set('#E8F6FF');
        if (world.hemi.groundColor) world.hemi.groundColor.set('#F3E2C7');
        world.hemi.intensity = (world.hemi.intensity || 1) * 1.05;
      }
      if (world.sun && world.sun.color) { world.sun.color.set('#FFF3DD'); world.sun.intensity = (world.sun.intensity || 1) * 1.08; }
    }
    if (world.clouds) {
      var cloudTint = colorOf(w.skyColor || '#9aa6b4');
      if (t.night) cloudTint.multiplyScalar(0.3);
      for (var i = 0; i < world.clouds.length; i++) {
        var c = world.clouds[i];
        if (w.skyMix > 0 && c.material && c.material.color) c.material.color.lerp(cloudTint, w.skyMix * 0.8);
        if (c.material) c.material.opacity = clamp((t.cloudOpacity || 0.5) * (w.cloudOpacityMul || 1), 0, 1);
      }
    }
    var rainOn = (w.rainIntensity || 0) > 0.01;
    if (V.rainLines) {
      V.rainLines.visible = rainOn;
      if (V.rainLines.material) V.rainLines.material.opacity = 0.5 * (w.rainIntensity || 0);
    }
  }

  function update(dt, camPos) {
    if (!V.attached || !V.rainLines || !V.rainLines.visible) return;
    var cx = camPos ? camPos.x : 0, cz = camPos ? camPos.z : 0;
    var pos = V.rainLines.geometry.attributes.position;
    var arr = pos.array;
    var drops = V.drops;
    for (var i = 0; i < drops.length; i++) {
      var d = drops[i];
      d.y -= d.speed * dt;
      d.x -= 2.2 * dt;
      if (d.y < -1) { d.y = 30 + Math.random() * 4; d.x = (Math.random() - 0.5) * 56; d.z = (Math.random() - 0.5) * 56; }
      var wx = cx + d.x, wz = cz + d.z;
      var o = i * 6;
      arr[o] = wx; arr[o + 1] = d.y; arr[o + 2] = wz;
      arr[o + 3] = wx + 0.06; arr[o + 4] = d.y + d.len; arr[o + 5] = wz;
    }
    pos.needsUpdate = true;
  }

  root.V6EnvCore = V6EnvCore;
  root.V6Env = { attach: attach, apply: apply, update: update, state: V };
})(typeof window !== 'undefined' ? window : globalThis);
