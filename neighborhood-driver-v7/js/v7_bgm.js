/*!
 * 멍멍골목 v7.2 — 산책 BGM · 효과음(SFX) 모듈 (v7_bgm.js)
 * 100% Web Audio API 오리지널 합성. 외부 음원/파일/CDN/URL 0건.
 * 전역 노출: window.V7Audio
 *
 * 공개 API
 *   V7Audio.init()                    AudioContext + 오디오 그래프 준비(수동 호출 허용) → boolean
 *   V7Audio.unlock()                  첫 사용자 제스처에서 컨텍스트 재개 → Promise<boolean>
 *   V7Audio.start()                   산책 BGM 루프 시작 → boolean
 *   V7Audio.stop()                    BGM 정지(짧은 페이드아웃) → boolean
 *   V7Audio.toggle()                  시작/정지 토글 → 재생 중 여부(boolean)
 *   V7Audio.isMuted()                 음소거 여부 → boolean
 *   V7Audio.setMuted(flag)            음소거 설정 → boolean
 *   V7Audio.setVolume(0..1)           전체 볼륨(0~1로 클램프) → 적용된 볼륨
 *   V7Audio.setMood(timeOfDay, weather)  낮/밤·비 전환(즉시 크로스페이드) → 상태 스냅샷
 *   V7Audio.getState()                현재 상태 스냅샷 → object
 *   V7Audio.play(eventName)           효과음 8종 재생 → boolean
 *   V7Audio.EVENTS                    효과음 이벤트 이름 목록(읽기 전용 복사본)
 *   V7Audio.VERSION                   모듈 버전 문자열
 *
 * timeOfDay: 'day' | 'morning' | 'afternoon' → 낮(밝은 로파이·마림바)
 *            'night' | 'evening'             → 밤(느리고 잔잔한 패드·저역 필터)
 * weather:   'rain' | 'rainy' ('drizzle', 'storm' 포함) → 빗소리 레이어 자동 추가
 *            그 밖의 값('sunny' 등)                   → 빗소리 끔
 */
(function (root) {
  'use strict';

  var VERSION = '7.2.0';

  var GESTURE_EVENTS = ['pointerdown', 'keydown', 'touchstart'];
  var SFX_NAMES = ['greet', 'bark', 'coin', 'poop_clean', 'equip', 'warning', 'horn', 'step'];

  var LOOKAHEAD = 0.30;          // 초: 스케줄러가 미리 예약해 두는 시간
  var TICK_MS = 25;              // ms: 스케줄러 주기
  var START_DELAY = 0.06;        // 초: start() 후 첫 스텝까지 여유
  var CROSSFADE = 0.8;           // 초: 낮↔밤 크로스페이드
  var RAIN_FADE = 1.0;           // 초: 빗소리 페이드
  var RAIN_LEVEL = 0.5;          // 빗소리 목표 게인
  var STEPS_PER_BAR = 8;         // 8분음표 기준 1마디 = 8스텝
  var BARS_PER_LOOP = 4;
  var STEPS_PER_LOOP = STEPS_PER_BAR * BARS_PER_LOOP; // 32스텝

  /* ───────────────────────── 무드 정의 ───────────────────────── */

  var MOODS = {
    day: { name: 'day', bpm: 92, swing: 0.16, filterHz: 2300, filterQ: 0.7 },
    night: { name: 'night', bpm: 66, swing: 0.08, filterHz: 850, filterQ: 0.8 }
  };

  // 낮: Cmaj7 – Am7 – Fmaj7 – G7 (따뜻한 로파이 진행)
  var DAY_CHORDS = [
    { bass: 48, tones: [60, 64, 67, 71] },   // Cmaj7
    { bass: 45, tones: [57, 60, 64, 67] },   // Am7
    { bass: 41, tones: [53, 57, 60, 64] },   // Fmaj7
    { bass: 43, tones: [55, 59, 62, 65] }    // G7
  ];
  var DAY_ARP = [0, 1, 2, 3, 2, 1, 2, 3];

  // C 메이저 펜타토닉(C D E G A) 멜로디 — 4마디 × 8스텝, 0은 쉼
  var DAY_MELODY_A = [
    76, 0, 79, 0, 81, 79, 76, 0,
    74, 0, 76, 72, 0, 0, 69, 0,
    72, 0, 76, 0, 79, 0, 76, 74,
    72, 0, 74, 76, 74, 0, 0, 0
  ];
  var DAY_MELODY_B = [
    79, 0, 0, 76, 74, 0, 76, 0,
    72, 0, 74, 0, 76, 74, 72, 0,
    69, 0, 72, 0, 74, 0, 76, 79,
    81, 0, 79, 0, 76, 0, 0, 0
  ];

  // 밤: Am9 – Fmaj7 – Cmaj7 – G6 (따뜻한 패드 진행)
  var NIGHT_CHORDS = [
    { bass: 45, pad: [57, 64, 67, 71] },     // Am9
    { bass: 41, pad: [53, 57, 60, 64] },     // Fmaj7
    { bass: 48, pad: [55, 60, 64, 71] },     // Cmaj7
    { bass: 43, pad: [55, 59, 62, 64] }      // G6
  ];
  var NIGHT_MELODY_A = [
    76, 0, 0, 0, 0, 0, 74, 0,
    72, 0, 0, 0, 0, 0, 69, 0,
    67, 0, 0, 0, 72, 0, 76, 0,
    74, 0, 0, 0, 0, 0, 0, 0
  ];
  var NIGHT_MELODY_B = [
    81, 0, 0, 79, 0, 0, 76, 0,
    74, 0, 0, 0, 72, 0, 0, 0,
    69, 0, 0, 0, 72, 0, 74, 0,
    76, 0, 0, 0, 0, 0, 0, 0
  ];

  /* ───────────────────────── 모듈 상태 ───────────────────────── */

  var state = {
    ctx: null,
    graph: null,
    noiseWhite: null,
    noisePink: null,
    rainSource: null,
    playing: false,
    muted: false,
    volume: 0.7,
    timeOfDay: 'day',
    weather: 'sunny',
    mood: 'day',
    rainActive: false,
    stepIndex: 0,
    loopCount: 0,
    nextStepTime: 0,
    timer: null,
    listenersAttached: false,
    gestureHandler: null,
    lastError: ''
  };

  /* ───────────────────────── 작은 유틸 ───────────────────────── */

  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function volumeToGain(v) {
    return Math.pow(v, 1.5) * 0.9;
  }

  function clampVolume(n) {
    if (n < 0) return 0;
    if (n > 1) return 1;
    return n;
  }

  function resolveMood(timeOfDay) {
    var s = String(timeOfDay || '').toLowerCase();
    if (s === 'night' || s === 'evening') return 'night';
    return 'day'; // day / morning / afternoon 및 미지정 값
  }

  function resolveRain(weather) {
    var s = String(weather || '').toLowerCase();
    if (!s) return false;
    if (s === 'rain' || s === 'rainy' || s === 'drizzle' || s === 'storm') return true;
    return s.indexOf('rain') !== -1;
  }

  function safeSetValue(param, value, t) {
    try { param.setValueAtTime(value, t); } catch (e) { /* 무시 */ }
  }

  // 현재 값에서 목표 값까지 부드럽게 램프(초 단위 시간)
  function rampParam(param, value, now, time) {
    var sec = Math.max(0.01, time || 0.01);
    if (!isFinite(value)) return;
    try {
      if (typeof param.cancelScheduledValues === 'function') param.cancelScheduledValues(now);
      var cur = (typeof param.value === 'number' && isFinite(param.value)) ? param.value : value;
      param.setValueAtTime(cur, now);
      param.linearRampToValueAtTime(value, now + sec);
    } catch (e) {
      try { param.value = value; } catch (e2) { /* 무시 */ }
    }
  }

  /* ───────────────────────── 노이즈 버퍼 ───────────────────────── */

  function makeWhiteNoise(ctx, seconds) {
    var len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // 폴 켈렛(Paul Kellet) 핑크 노이즈 근사 + 루프 이음새 완화
  function makePinkNoise(ctx, seconds) {
    var len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (var i = 0; i < len; i++) {
      var white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    var fade = Math.min(Math.floor(ctx.sampleRate * 0.04), Math.floor(len / 4));
    for (var j = 0; j < fade; j++) {
      var k = j / fade;
      d[len - fade + j] = d[len - fade + j] * (1 - k) + d[j] * k;
    }
    return buf;
  }

  /* ───────────────────────── 오디오 그래프 ───────────────────────── */

  function buildGraph(ctx) {
    var g = {};

    g.master = ctx.createGain();
    g.master.gain.value = state.muted ? 0 : volumeToGain(state.volume);

    if (typeof ctx.createDynamicsCompressor === 'function') {
      try {
        g.comp = ctx.createDynamicsCompressor();
        g.comp.threshold.value = -16;
        g.comp.knee.value = 24;
        g.comp.ratio.value = 3;
        g.comp.attack.value = 0.008;
        g.comp.release.value = 0.25;
        g.master.connect(g.comp);
        g.comp.connect(ctx.destination);
      } catch (e) {
        g.comp = null;
        g.master.connect(ctx.destination);
      }
    } else {
      g.comp = null;
      g.master.connect(ctx.destination);
    }

    // BGM 전체 버스 (stop() 페이드아웃용)
    g.bgmGain = ctx.createGain();
    g.bgmGain.gain.value = 0;
    g.bgmGain.connect(g.master);

    // 낮 버스: dayBus → dayLP(로우패스) → bgmGain
    g.dayBus = ctx.createGain();
    g.dayBus.gain.value = state.mood === 'day' ? 1 : 0;
    g.dayLP = ctx.createBiquadFilter();
    g.dayLP.type = 'lowpass';
    g.dayLP.frequency.value = MOODS.day.filterHz;
    g.dayLP.Q.value = MOODS.day.filterQ;
    g.dayBus.connect(g.dayLP);
    g.dayLP.connect(g.bgmGain);

    // 밤 버스: nightBus → nightLP(저역 로우패스) → bgmGain
    g.nightBus = ctx.createGain();
    g.nightBus.gain.value = state.mood === 'night' ? 1 : 0;
    g.nightLP = ctx.createBiquadFilter();
    g.nightLP.type = 'lowpass';
    g.nightLP.frequency.value = MOODS.night.filterHz;
    g.nightLP.Q.value = MOODS.night.filterQ;
    g.nightBus.connect(g.nightLP);
    g.nightLP.connect(g.bgmGain);

    // 빗소리 레이어: 소스 → rainHP → rainLP → rainGain → bgmGain
    g.rainHP = ctx.createBiquadFilter();
    g.rainHP.type = 'highpass';
    g.rainHP.frequency.value = 320;
    g.rainHP.Q.value = 0.5;
    g.rainLP = ctx.createBiquadFilter();
    g.rainLP.type = 'lowpass';
    g.rainLP.frequency.value = 4200;
    g.rainLP.Q.value = 0.4;
    g.rainGain = ctx.createGain();
    g.rainGain.gain.value = 0;
    g.rainHP.connect(g.rainLP);
    g.rainLP.connect(g.rainGain);
    g.rainGain.connect(g.bgmGain);

    // 효과음 버스
    g.sfxGain = ctx.createGain();
    g.sfxGain.gain.value = 1;
    g.sfxGain.connect(g.master);

    state.graph = g;
    state.noiseWhite = makeWhiteNoise(ctx, 1.0);
    state.noisePink = makePinkNoise(ctx, 2.5);
    return g;
  }

  function ensureContext() {
    if (state.ctx) return true;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (typeof AC !== 'function') {
      state.lastError = 'AudioContext를 사용할 수 없는 환경입니다.';
      return false;
    }
    var ctx = null;
    try {
      ctx = new AC({ latencyHint: 'interactive' });
    } catch (e1) {
      try { ctx = new AC(); } catch (e2) {
        state.lastError = 'AudioContext 생성 실패';
        return false;
      }
    }
    if (!ctx) return false;
    state.ctx = ctx;
    try {
      buildGraph(ctx);
    } catch (err) {
      state.lastError = (err && err.message) ? err.message : String(err);
      state.ctx = null;
      state.graph = null;
      return false;
    }
    return true;
  }

  /* ───────────────────────── 제스처 자동 unlock ───────────────────────── */

  function attachGestureUnlock() {
    if (state.listenersAttached) return;
    if (!root || typeof root.addEventListener !== 'function') return;
    state.gestureHandler = function () {
      var p = unlock();
      if (p && typeof p.then === 'function') {
        p.then(function (ok) { if (ok) detachGestureUnlock(); }, function () {});
      }
    };
    for (var i = 0; i < GESTURE_EVENTS.length; i++) {
      try { root.addEventListener(GESTURE_EVENTS[i], state.gestureHandler, { passive: true }); } catch (e) { /* 무시 */ }
    }
    state.listenersAttached = true;
  }

  function detachGestureUnlock() {
    if (!state.listenersAttached || !root || typeof root.removeEventListener !== 'function') {
      state.listenersAttached = false;
      state.gestureHandler = null;
      return;
    }
    for (var i = 0; i < GESTURE_EVENTS.length; i++) {
      try { root.removeEventListener(GESTURE_EVENTS[i], state.gestureHandler, { passive: true }); } catch (e) { /* 무시 */ }
    }
    state.listenersAttached = false;
    state.gestureHandler = null;
  }

  function unlock() {
    if (!ensureContext()) return Promise.resolve(false);
    var ctx = state.ctx;
    if (ctx.state === 'running') {
      detachGestureUnlock();
      return Promise.resolve(true);
    }
    try {
      if (typeof ctx.resume === 'function') {
        var p = ctx.resume();
        if (p && typeof p.then === 'function') {
          return p.then(function () {
            var ok = ctx.state === 'running';
            if (ok) detachGestureUnlock();
            return ok;
          }, function () { return false; });
        }
      }
    } catch (e) {
      state.lastError = (e && e.message) ? e.message : String(e);
    }
    var okNow = ctx.state === 'running';
    if (okNow) detachGestureUnlock();
    return Promise.resolve(okNow);
  }

  function init() {
    var ok = ensureContext();
    if (ok && state.ctx && state.ctx.state === 'running') detachGestureUnlock();
    return ok;
  }

  /* ───────────────────────── 악기 보이스 ───────────────────────── */

  // 마림바: 사인 기본음 + 4배음의 짧은 어택 (나무 타격감)
  function voiceMarimba(ctx, bus, t, freq, vel, dur) {
    var o1 = ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(freq, t);
    var g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, t);
    g1.gain.linearRampToValueAtTime(vel, t + 0.004);
    g1.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o1.connect(g1);
    g1.connect(bus);
    o1.start(t);
    o1.stop(t + dur + 0.05);

    var o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(freq * 4, t);
    var g2 = ctx.createGain();
    var d2 = Math.min(dur, 0.12);
    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.linearRampToValueAtTime(vel * 0.22, t + 0.003);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + d2);
    o2.connect(g2);
    g2.connect(bus);
    o2.start(t);
    o2.stop(t + d2 + 0.03);
  }

  // 밤 멜로디용 부드러운 종
  function voiceBell(ctx, bus, t, freq, vel, dur) {
    var o1 = ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(freq, t);
    var g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, t);
    g1.gain.linearRampToValueAtTime(vel, t + 0.012);
    g1.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o1.connect(g1);
    g1.connect(bus);
    o1.start(t);
    o1.stop(t + dur + 0.05);

    var o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(freq * 2, t);
    var g2 = ctx.createGain();
    var d2 = dur * 0.45;
    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.linearRampToValueAtTime(vel * 0.18, t + 0.01);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + d2);
    o2.connect(g2);
    g2.connect(bus);
    o2.start(t);
    o2.stop(t + d2 + 0.03);
  }

  // 베이스: 트라이앵글(낮) / 사인(밤)
  function voiceBass(ctx, bus, t, freq, vel, dur, type) {
    var o = ctx.createOscillator();
    o.type = type || 'triangle';
    o.frequency.setValueAtTime(freq, t);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(bus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  // 따뜻한 패드(밤): 완만한 어택과 긴 릴리즈
  function voicePad(ctx, bus, t, freqs, vel, barDur) {
    for (var i = 0; i < freqs.length; i++) {
      var f = freqs[i];
      var o1 = ctx.createOscillator();
      o1.type = 'sine';
      o1.frequency.setValueAtTime(f, t);
      var o2 = ctx.createOscillator();
      o2.type = 'triangle';
      o2.frequency.setValueAtTime(f * 1.003, t); // 살짝 어긋나게 해 따뜻한 맥놀이
      var g = ctx.createGain();
      var peak = vel * (i === 0 ? 1.1 : 0.85);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 1.1);
      g.gain.setValueAtTime(peak, t + barDur);
      g.gain.linearRampToValueAtTime(0.0001, t + barDur + 1.8);
      o1.connect(g);
      o2.connect(g);
      g.connect(bus);
      o1.start(t);
      o2.start(t);
      o1.stop(t + barDur + 1.85);
      o2.stop(t + barDur + 1.85);
    }
  }

  // 소프트 킥(낮)
  function voiceKick(ctx, bus, t, vel) {
    var o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(125, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.11);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    o.connect(g);
    g.connect(bus);
    o.start(t);
    o.stop(t + 0.28);
  }

  // 조용한 셰이커/햇(낮)
  function voiceHat(ctx, bus, t, vel, stepDur) {
    var src = ctx.createBufferSource();
    src.buffer = state.noiseWhite;
    var hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6500, t);
    hp.Q.value = 0.7;
    var g = ctx.createGain();
    var d = Math.min(0.06, stepDur * 0.6);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(hp);
    hp.connect(g);
    g.connect(bus);
    src.start(t, 0.05, d + 0.02);
    src.stop(t + d + 0.03);
  }

  /* ───────────────────────── 빗소리 레이어 ───────────────────────── */

  function ensureRainSource() {
    var ctx = state.ctx, g = state.graph;
    if (!ctx || !g || state.rainSource) return;
    var src = ctx.createBufferSource();
    src.buffer = state.noisePink;
    src.loop = true;
    src.connect(g.rainHP);
    try { src.start(ctx.currentTime); } catch (e) { /* 무시 */ }
    state.rainSource = src;
  }

  function stopRainSource(when) {
    if (!state.rainSource) return;
    var src = state.rainSource;
    state.rainSource = null;
    try { src.stop(when); } catch (e) { /* 무시 */ }
  }

  /* ───────────────────────── 무드 적용/스케줄 ───────────────────────── */

  function applyMood(now, fadeSec) {
    var g = state.graph;
    if (!state.ctx || !g) return;
    var t = (typeof now === 'number') ? now : state.ctx.currentTime;
    var fade = (typeof fadeSec === 'number') ? fadeSec : CROSSFADE;

    rampParam(g.dayBus.gain, state.mood === 'day' ? 1 : 0, t, fade);
    rampParam(g.nightBus.gain, state.mood === 'night' ? 1 : 0, t, fade);
    rampParam(g.dayLP.frequency, MOODS.day.filterHz, t, fade);
    rampParam(g.nightLP.frequency, MOODS.night.filterHz, t, fade);

    if (state.rainActive && state.playing) ensureRainSource();
    rampParam(g.rainGain.gain, state.rainActive ? RAIN_LEVEL : 0, t, state.rainActive ? RAIN_FADE : 0.8);
  }

  function scheduleDayStep(step, bar, s, t, stepDur, phrase) {
    var ctx = state.ctx;
    var bus = state.graph.dayBus;
    var chord = DAY_CHORDS[bar];

    // 마림바 아르페지오 (8분음표마다)
    var tone = chord.tones[DAY_ARP[s] % chord.tones.length];
    voiceMarimba(ctx, bus, t, midiToFreq(tone), 0.11, 0.42);

    // 베이스: 1박·3박
    if (s === 0) {
      voiceBass(ctx, bus, t, midiToFreq(chord.bass), 0.30, stepDur * 4.2, 'triangle');
    } else if (s === 4) {
      var bass2 = chord.bass + (bar === 3 ? 7 : 0); // 마지막 마디는 5도로 워킹
      voiceBass(ctx, bus, t, midiToFreq(bass2), 0.20, stepDur * 2.6, 'triangle');
    }

    // 펜타토닉 멜로디 (A/B 번갈아)
    var mel = (phrase === 0 ? DAY_MELODY_A : DAY_MELODY_B)[step];
    if (mel) voiceMarimba(ctx, bus, t, midiToFreq(mel), 0.17, 0.5);

    // 소프트 킥·셰이커
    if (s === 0 || s === 4) voiceKick(ctx, bus, t, 0.28);
    if (s % 2 === 1) voiceHat(ctx, bus, t, (s === 3 || s === 7) ? 0.05 : 0.032, stepDur);
  }

  function scheduleNightStep(step, bar, s, t, stepDur, phrase) {
    var ctx = state.ctx;
    var bus = state.graph.nightBus;
    var chord = NIGHT_CHORDS[bar];
    var barDur = stepDur * STEPS_PER_BAR;

    if (s === 0) {
      var freqs = [];
      for (var i = 0; i < chord.pad.length; i++) freqs.push(midiToFreq(chord.pad[i]));
      voicePad(ctx, bus, t, freqs, 0.05, barDur);
      voiceBass(ctx, bus, t, midiToFreq(chord.bass), 0.20, barDur * 0.95, 'sine');
    }

    var mel = (phrase === 0 ? NIGHT_MELODY_A : NIGHT_MELODY_B)[step];
    if (mel) voiceBell(ctx, bus, t, midiToFreq(mel), 0.15, 1.6);
  }

  function scheduleStep(step, time, stepDur) {
    var bar = Math.floor(step / STEPS_PER_BAR) % BARS_PER_LOOP;
    var s = step % STEPS_PER_BAR;
    var phrase = state.loopCount % 2;
    if (state.mood === 'night') {
      scheduleNightStep(step, bar, s, time, stepDur, phrase);
    } else {
      scheduleDayStep(step, bar, s, time, stepDur, phrase);
    }
  }

  function schedulerTick() {
    if (!state.playing || !state.ctx || !state.graph) return;
    try {
      var ctx = state.ctx;
      if (ctx.state !== 'running') return; // unlock 대기 중에는 예약하지 않음
      var mood = MOODS[state.mood] || MOODS.day;
      var stepDur = 60 / mood.bpm / 2;
      var now = ctx.currentTime;
      if (state.nextStepTime < now) state.nextStepTime = now + 0.02;
      var guard = 0;
      while (state.nextStepTime < now + LOOKAHEAD && guard < 64) {
        var step = state.stepIndex;
        var swing = (step % 2 === 1) ? stepDur * mood.swing : 0;
        scheduleStep(step, state.nextStepTime + swing, stepDur);
        state.nextStepTime += stepDur;
        state.stepIndex = (step + 1) % STEPS_PER_LOOP;
        if (state.stepIndex === 0) state.loopCount++;
        guard++;
      }
    } catch (err) {
      state.lastError = (err && err.message) ? err.message : String(err);
    }
  }

  function startScheduler() {
    stopScheduler();
    schedulerTick();
    if (typeof setInterval === 'function') {
      state.timer = setInterval(schedulerTick, TICK_MS);
      if (state.timer && typeof state.timer.unref === 'function') state.timer.unref();
    }
  }

  function stopScheduler() {
    if (state.timer !== null && state.timer !== undefined) {
      if (typeof clearInterval === 'function') clearInterval(state.timer);
      state.timer = null;
    }
  }

  /* ───────────────────────── 제어 API ───────────────────────── */

  function start() {
    if (state.playing) return true;
    if (!ensureContext()) return false;
    var ctx = state.ctx, g = state.graph;
    state.playing = true;
    state.stepIndex = 0;
    state.loopCount = 0;
    state.nextStepTime = ctx.currentTime + START_DELAY;
    var now = ctx.currentTime;

    rampParam(g.bgmGain.gain, 1, now, 0.25); // BGM 페이드 인
    applyMood(now, 0.05);                    // 현재 무드 즉시 반영
    startScheduler();
    return true;
  }

  function stop() {
    if (!state.playing) return false;
    state.playing = false;
    stopScheduler();
    if (state.ctx && state.graph) {
      var now = state.ctx.currentTime;
      rampParam(state.graph.bgmGain.gain, 0, now, 0.25);
      rampParam(state.graph.rainGain.gain, 0, now, 0.25);
      stopRainSource(now + 0.3);
    }
    state.stepIndex = 0;
    state.loopCount = 0;
    state.nextStepTime = 0;
    return true;
  }

  function toggle() {
    if (state.playing) {
      stop();
    } else {
      start();
    }
    return state.playing;
  }

  function isMuted() {
    return state.muted;
  }

  function applyMasterGain(fadeSec) {
    if (state.ctx && state.graph) {
      var target = state.muted ? 0 : volumeToGain(state.volume);
      rampParam(state.graph.master.gain, target, state.ctx.currentTime, fadeSec || 0.05);
    }
  }

  function setMuted(flag) {
    state.muted = !!flag;
    applyMasterGain(0.05);
    return state.muted;
  }

  function setVolume(v) {
    var n = NaN;
    if (typeof v === 'number') n = v;
    else if (typeof v === 'string' && v.trim() !== '') n = Number(v);
    if (!isFinite(n)) return state.volume; // 잘못된 입력은 무시
    state.volume = clampVolume(n);
    applyMasterGain(0.05);
    return state.volume;
  }

  function setMood(timeOfDay, weather) {
    if (typeof timeOfDay === 'string' && timeOfDay.length) state.timeOfDay = timeOfDay;
    if (typeof weather === 'string') state.weather = weather;
    var newMood = resolveMood(state.timeOfDay);
    var newRain = resolveRain(state.weather);
    var changed = (newMood !== state.mood) || (newRain !== state.rainActive);
    state.mood = newMood;
    state.rainActive = newRain;
    if (changed && state.ctx && state.graph && state.playing) {
      applyMood(state.ctx.currentTime, CROSSFADE);
    }
    return getState();
  }

  function getState() {
    var ctx = state.ctx;
    var mood = MOODS[state.mood] || MOODS.day;
    return {
      version: VERSION,
      supported: !!(root.AudioContext || root.webkitAudioContext),
      initialized: !!ctx,
      unlocked: !!(ctx && ctx.state === 'running'),
      contextState: ctx ? ctx.state : 'uninitialized',
      playing: state.playing,
      muted: state.muted,
      volume: state.volume,
      timeOfDay: state.timeOfDay,
      weather: state.weather,
      mood: state.mood,
      rain: state.rainActive,
      bpm: mood.bpm,
      loopStep: state.stepIndex,
      loopCount: state.loopCount,
      sfxEvents: SFX_NAMES.slice(),
      lastError: state.lastError
    };
  }

  /* ───────────────────────── 효과음(SFX) 8종 ───────────────────────── */

  function setQuickEnv(gainParam, t, attack, peak, dur) {
    var a = Math.max(0.001, attack);
    var d = Math.max(a + 0.02, dur);
    gainParam.setValueAtTime(0.0001, t);
    gainParam.linearRampToValueAtTime(peak, t + a);
    gainParam.exponentialRampToValueAtTime(0.0001, t + d);
  }

  function sfxBlip(ctx, dest, t, o) {
    var dur = o.dur || 0.15;
    var osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq, t);
    if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(o.freqEnd, t + (o.glide || dur * 0.8));
    var g = ctx.createGain();
    setQuickEnv(g.gain, t, o.attack || 0.005, o.vol || 0.15, dur);
    if (o.lowpass) {
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(o.lowpass, t);
      lp.Q.value = 0.7;
      osc.connect(lp);
      lp.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  function sfxNoise(ctx, dest, t, o) {
    var dur = o.dur || 0.08;
    var src = ctx.createBufferSource();
    src.buffer = state.noiseWhite;
    var f = ctx.createBiquadFilter();
    f.type = o.filterType || 'bandpass';
    f.frequency.setValueAtTime(o.filterFreq || 2000, t);
    f.Q.value = o.q || 0.8;
    var g = ctx.createGain();
    setQuickEnv(g.gain, t, o.attack || 0.004, o.vol || 0.1, dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest);
    src.start(t, 0.05, dur + 0.05);
    src.stop(t + dur + 0.06);
  }

  function sfxChime(ctx, dest, t, freq, vol, dur) {
    sfxBlip(ctx, dest, t, { freq: freq, type: 'sine', dur: dur, vol: vol, attack: 0.004 });
    sfxBlip(ctx, dest, t, { freq: freq * 2, type: 'sine', dur: dur * 0.45, vol: vol * 0.22, attack: 0.003 });
    sfxBlip(ctx, dest, t, { freq: freq * 3.01, type: 'sine', dur: dur * 0.2, vol: vol * 0.08, attack: 0.003 });
  }

  // 귀여운 '멍' 한 번 — 톱니파를 밴드패스로 걸러 강아지 울음 느낌
  function barkOnce(ctx, dest, t, pitch, vol) {
    var osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(185 * pitch, t + 0.11);
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(900 * pitch, t);
    bp.frequency.linearRampToValueAtTime(620 * pitch, t + 0.11);
    bp.Q.value = 1.6;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(bp);
    bp.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  var SFX = {
    // 인사 딩동: 위음 → 아래음 종소리
    greet: function (ctx, dest, t) {
      sfxChime(ctx, dest, t, 880.00, 0.20, 0.50);
      sfxChime(ctx, dest, t + 0.19, 659.25, 0.21, 0.75);
    },
    // 귀여운 멍멍!: 두 번의 짧은 '멍'
    bark: function (ctx, dest, t) {
      barkOnce(ctx, dest, t, 1.00, 0.24);
      barkOnce(ctx, dest, t + 0.20, 1.10, 0.22);
    },
    // 보너스 짤랑: 반음 위로 튀는 두 음 + 고음 반짝
    coin: function (ctx, dest, t) {
      sfxBlip(ctx, dest, t, { freq: 987.77, type: 'square', dur: 0.07, vol: 0.10, attack: 0.002, lowpass: 3600 });
      sfxBlip(ctx, dest, t + 0.075, { freq: 1318.51, type: 'square', dur: 0.42, vol: 0.11, attack: 0.002, lowpass: 4200 });
      sfxBlip(ctx, dest, t + 0.075, { freq: 2637.02, type: 'sine', dur: 0.25, vol: 0.05, attack: 0.002 });
    },
    // 반짝 정리: 낮은 퍼프 + 위로 올라가는 3연음
    poop_clean: function (ctx, dest, t) {
      sfxNoise(ctx, dest, t, { dur: 0.16, vol: 0.08, filterType: 'lowpass', filterFreq: 1300, q: 0.6, attack: 0.02 });
      sfxBlip(ctx, dest, t + 0.02, { freq: 1318.51, type: 'sine', dur: 0.28, vol: 0.12, attack: 0.003 });
      sfxBlip(ctx, dest, t + 0.08, { freq: 1567.98, type: 'sine', dur: 0.28, vol: 0.12, attack: 0.003 });
      sfxBlip(ctx, dest, t + 0.14, { freq: 2093.00, type: 'sine', dur: 0.36, vol: 0.13, attack: 0.003 });
    },
    // 장착 똑딱: 짧은 클릭 + 두 번의 또각
    equip: function (ctx, dest, t) {
      sfxNoise(ctx, dest, t, { dur: 0.018, vol: 0.10, filterType: 'bandpass', filterFreq: 3200, q: 1.2, attack: 0.001 });
      sfxBlip(ctx, dest, t, { freq: 1046.50, type: 'triangle', dur: 0.06, vol: 0.14, attack: 0.002 });
      sfxNoise(ctx, dest, t + 0.085, { dur: 0.018, vol: 0.09, filterType: 'bandpass', filterFreq: 2600, q: 1.2, attack: 0.001 });
      sfxBlip(ctx, dest, t + 0.085, { freq: 1318.51, type: 'triangle', dur: 0.085, vol: 0.14, attack: 0.002 });
    },
    // 무단횡단 삐비빅!: 급한 세 번의 경고음(마지막은 높게)
    warning: function (ctx, dest, t) {
      sfxBlip(ctx, dest, t, { freq: 880.00, type: 'square', dur: 0.08, vol: 0.085, attack: 0.004, lowpass: 2600 });
      sfxBlip(ctx, dest, t + 0.14, { freq: 880.00, type: 'square', dur: 0.08, vol: 0.085, attack: 0.004, lowpass: 2600 });
      sfxBlip(ctx, dest, t + 0.28, { freq: 1174.66, type: 'square', dur: 0.17, vol: 0.09, attack: 0.004, lowpass: 2800 });
    },
    // 차량 경적 빵!: 두 음을 겹친 톱니파 경적
    horn: function (ctx, dest, t) {
      var dur = 0.46;
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1700, t);
      lp.Q.value = 0.8;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.02);
      g.gain.setValueAtTime(0.16, t + dur - 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      var freqs = [392.00, 493.88];
      for (var i = 0; i < freqs.length; i++) {
        var o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(freqs[i], t);
        o.connect(lp);
        o.start(t);
        o.stop(t + dur + 0.02);
      }
      lp.connect(g);
      g.connect(dest);
    },
    // 부드러운 발소리: 낮은 노이즈 + 짧은 저음 툭
    step: function (ctx, dest, t) {
      sfxNoise(ctx, dest, t, { dur: 0.075, vol: 0.07, filterType: 'lowpass', filterFreq: 520, q: 0.8, attack: 0.01 });
      sfxBlip(ctx, dest, t, { freq: 120, freqEnd: 62, type: 'sine', dur: 0.075, vol: 0.08, attack: 0.006, glide: 0.05 });
    }
  };

  function play(eventName) {
    var name = String(eventName || '').toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(SFX, name)) return false;
    if (state.muted) return false;
    if (!ensureContext()) return false;
    var ctx = state.ctx;
    if (ctx.state !== 'running' && typeof ctx.resume === 'function') {
      try {
        var p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      } catch (e) { /* 무시 */ }
    }
    try {
      SFX[name](ctx, state.graph.sfxGain, ctx.currentTime + 0.015);
      return true;
    } catch (err) {
      state.lastError = (err && err.message) ? err.message : String(err);
      return false;
    }
  }

  /* ───────────────────────── 노출 ───────────────────────── */

  var V7Audio = {
    VERSION: VERSION,
    EVENTS: Object.freeze(SFX_NAMES.slice()),
    init: init,
    unlock: unlock,
    start: start,
    stop: stop,
    toggle: toggle,
    isMuted: isMuted,
    setMuted: setMuted,
    setVolume: setVolume,
    setMood: setMood,
    getState: getState,
    play: play
  };

  root.V7Audio = V7Audio;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = V7Audio;
  }

  // 첫 사용자 제스처(pointerdown / keydown / touchstart)에서 자동 unlock
  attachGestureUnlock();
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
