/* ==========================================================================
 * 우리동네 강아지 산책 v6 — v6_chat.js
 *  · V6ChatCore: 로컬 채팅 메시지 생성/로그 보관/동네 주민(NPC) 자동 응답 목업
 *    — 날씨·시간대·견종·산책 이벤트·사용자 문장 키워드에 반응. 순수 로직(단위 테스트 대상)
 *  · ChatAdapter 인터페이스: 로컬 목업 ↔ WebSocket 서버 교체 훅
 *      { id, transport, connect(), disconnect(), isConnected(), getStatus(),
 *        send(message), onMessage(handler), onStatus(handler) }
 *  · 메시지 스키마: { id, roomId, from:'user'|'npc'|'system', nick, text, ts(ms epoch), kind }
 *  · 대사 테이블: window.V6_CATALOG_DATA.npc
 * ========================================================================== */
(function (root) {
  'use strict';

  var ROOM_ID = 'local-neighborhood';
  var seq = 0;

  function cat() { return root.V6_CATALOG_DATA; }
  function npcCfg() { return (cat() && cat().npc) || { names: ['동네 주민'], lines: {}, ambientEverySec: 28 }; }
  function nowMs() { return Date.now(); }

  function makeMessage(o) {
    o = o || {};
    seq += 1;
    var ts = o.ts || nowMs();
    return {
      id: o.id || ('m-' + ts.toString(36) + '-' + seq),
      roomId: o.roomId || ROOM_ID,
      from: o.from === 'npc' || o.from === 'system' ? o.from : 'user',
      nick: String(o.nick || (o.from === 'user' ? '나' : '')).slice(0, 20),
      text: String(o.text == null ? '' : o.text).replace(/\s+/g, ' ').trim().slice(0, 200),
      ts: ts,
      kind: o.kind || 'chat'
    };
  }

  function timestampLabel(ts) {
    var d = new Date(ts || nowMs());
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function maxLog() { return (cat() && cat().walk && cat().walk.maxChatLog) || 40; }

  function append(state, msg, max) {
    if (!state.chat) state.chat = [];
    state.chat.push(msg);
    var lim = max || maxLog();
    if (state.chat.length > lim) state.chat.splice(0, state.chat.length - lim);
    return msg;
  }

  function breedLabel(breedId) {
    var list = (cat() && cat().breeds) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === breedId) return list[i].name;
    return '강아지';
  }

  function formatLine(tpl, ctx) {
    ctx = ctx || {};
    return String(tpl || '')
      .replace(/\{dog\}/g, ctx.dogName || '강아지')
      .replace(/\{breed\}/g, ctx.breedName || breedLabel(ctx.dogBreed))
      .replace(/\{temp\}/g, ctx.tempC != null ? String(ctx.tempC) : '--')
      .replace(/\{place\}/g, ctx.place || '중산초 앞')
      .replace(/\{time\}/g, ctx.timeName || '');
  }

  function pick(arr) {
    if (!arr || !arr.length) return '';
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function classifyUserText(text) {
    var t = String(text || '');
    if (/안녕|하이|반가|헬로/.test(t)) return t.indexOf('안녕히') >= 0 || t.indexOf('잘') >= 0 ? 'reply:bye' : 'reply:hello';
    if (/잘\s?가|바이|들어가|수고/.test(t)) return 'reply:bye';
    if (/유모차/.test(t)) return 'reply:stroller';
    if (/비옷|우산|장화/.test(t)) return 'reply:raincoat';
    if (/이름/.test(t)) return 'reply:name';
    if (/날씨|비|기온|온도|추워|더워|바람/.test(t)) return 'reply:weather';
    if (/산책|코스|어디|걸어|공원|학교/.test(t)) return 'reply:walk';
    if (/간식|밥|먹|물|배고|출출/.test(t)) return 'reply:food';
    if (/강아지|견종|댕댕|품종/.test(t)) return 'reply:dog';
    return '';
  }

  /* 응답 대사 고르기: 이벤트 → 사용자 문장 → 날씨 → 시간대 → 견종 → 기본 */
  function chooseLine(ctx) {
    var lines = npcCfg().lines || {};
    ctx = ctx || {};
    if (ctx.event) {
      var ek = 'event:' + ctx.event;
      if (lines[ek] && lines[ek].length) return { key: ek, tpl: pick(lines[ek]) };
      if (lines[ctx.event] && lines[ctx.event].length) return { key: ctx.event, tpl: pick(lines[ctx.event]) };
    }
    if (ctx.userText) {
      var rk = classifyUserText(ctx.userText);
      if (rk && lines[rk] && lines[rk].length) return { key: rk, tpl: pick(lines[rk]) };
    }
    if (!ctx.event) {
      var roll = Math.random();
      var wk = 'weather:' + (ctx.weather || 'clear');
      if (roll < 0.5 && lines[wk] && lines[wk].length) return { key: wk, tpl: pick(lines[wk]) };
      var tk = 'time:' + (ctx.timeOfDay || 'day');
      if (roll < 0.72 && lines[tk] && lines[tk].length) return { key: tk, tpl: pick(lines[tk]) };
      var bk = 'breed:' + (ctx.dogBreed || 'shiba');
      if (roll < 0.88 && lines[bk] && lines[bk].length) return { key: bk, tpl: pick(lines[bk]) };
    }
    return { key: 'fallback', tpl: pick(lines.fallback) || '{dog}랑 즐거운 산책 되세요!' };
  }

  /* 순수 함수: 문맥 → NPC 응답 { nick, text, key } */
  function botReply(ctx) {
    ctx = ctx || {};
    var npc = npcCfg();
    var nick = ctx.nick || pick(npc.names) || '동네 주민';
    var picked = chooseLine(ctx);
    return { nick: nick, key: picked.key, text: formatLine(picked.tpl, ctx) };
  }

  function userSend(state, text, ts) {
    var t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!t) return null;
    var msg = makeMessage({ from: 'user', nick: '나', text: t, ts: ts || nowMs() });
    append(state, msg);
    return msg;
  }

  function npcRespond(state, ctx, ts) {
    var r = botReply(ctx);
    var msg = makeMessage({ from: 'npc', nick: r.nick, text: r.text, ts: ts || nowMs(), kind: 'chat' });
    msg.lineKey = r.key;
    append(state, msg);
    return msg;
  }

  function systemMessage(state, text, ts) {
    var msg = makeMessage({ from: 'system', nick: '알림', text: text, ts: ts || nowMs(), kind: 'system' });
    return append(state, msg);
  }

  // ==========================================================================
  // ChatAdapter — 로컬 목업 어댑터 / WebSocket 어댑터(교체 훅)
  // ==========================================================================
  function createBaseAdapter(id, transport) {
    var msgHandlers = [], statusHandlers = [], status = 'disconnected';
    return {
      id: id, transport: transport,
      _emitMessage: function (msg) { msgHandlers.slice().forEach(function (fn) { try { fn(msg); } catch (e) {} }); },
      _emitStatus: function (s) { status = s; statusHandlers.slice().forEach(function (fn) { try { fn(s); } catch (e) {} }); },
      onMessage: function (fn) { if (typeof fn === 'function') msgHandlers.push(fn); return function () { var i = msgHandlers.indexOf(fn); if (i >= 0) msgHandlers.splice(i, 1); }; },
      onStatus: function (fn) { if (typeof fn === 'function') statusHandlers.push(fn); return function () { var i = statusHandlers.indexOf(fn); if (i >= 0) statusHandlers.splice(i, 1); }; },
      getStatus: function () { return status; },
      isConnected: function () { return status === 'connected'; }
    };
  }

  /* 로컬 목업 어댑터: send(사용자 메시지) → 잠시 뒤 동네 주민 자동 응답 1건 emit */
  function createLocalAdapter(opts) {
    opts = opts || {};
    var base = createBaseAdapter('local-npc-adapter', 'local');
    var timers = [];
    var adapter = Object.assign(base, {
      connect: function () {
        if (base.isConnected()) return Promise.resolve(true);
        base._emitStatus('connecting');
        base._emitStatus('connected');
        return Promise.resolve(true);
      },
      disconnect: function () {
        timers.forEach(function (t) { clearTimeout(t); }); timers = [];
        base._emitStatus('disconnected');
      },
      send: function (message) {
        if (!base.isConnected()) return Promise.reject(new Error('adapter_not_connected'));
        if (!message || message.from !== 'user') return Promise.resolve(false);
        var delay = opts.delayMs != null ? opts.delayMs : (420 + Math.floor(Math.random() * 520));
        var ctx = (typeof opts.getContext === 'function' ? opts.getContext() : {}) || {};
        ctx = Object.assign({}, ctx, { userText: message.text, event: null });
        var timer = setTimeout(function () {
          var r = botReply(ctx);
          var reply = makeMessage({ from: 'npc', nick: r.nick, text: r.text, kind: 'chat' });
          reply.lineKey = r.key;
          base._emitMessage(reply);
        }, delay);
        timers.push(timer);
        if (timer && typeof timer.unref === 'function') timer.unref();
        return Promise.resolve(true);
      }
    });
    return adapter;
  }

  /* WebSocket 어댑터(설계 훅 — 서버 주소는 인자로만 받으며 기본 생성 시 연결하지 않음) */
  function createWebSocketAdapter(url, opts) {
    opts = opts || {};
    var base = createBaseAdapter('ws-adapter', 'websocket');
    var ws = null;
    var queue = [];
    var adapter = Object.assign(base, {
      connect: function () {
        if (typeof WebSocket === 'undefined' && typeof root.WebSocket === 'undefined') return Promise.reject(new Error('no_websocket'));
        var WS = root.WebSocket || WebSocket;
        base._emitStatus('connecting');
        return new Promise(function (resolve, reject) {
          try {
            ws = new WS(url, opts.protocols || undefined);
            ws.onopen = function () { base._emitStatus('connected'); while (queue.length) ws.send(queue.shift()); resolve(true); };
            ws.onclose = function () { base._emitStatus('disconnected'); };
            ws.onerror = function (err) { base._emitStatus('error'); reject(err); };
            ws.onmessage = function (ev) {
              try {
                var data = JSON.parse(ev.data);
                if (data && data.type === 'chat.message' && data.message) base._emitMessage(makeMessage(data.message));
                else if (data && data.from) base._emitMessage(makeMessage(data));
              } catch (e) {}
            };
          } catch (err) { base._emitStatus('error'); reject(err); }
        });
      },
      disconnect: function () { if (ws && ws.close) try { ws.close(); } catch (e) {} ws = null; base._emitStatus('disconnected'); },
      send: function (message) {
        if (!base.isConnected() || !ws) return Promise.reject(new Error('adapter_not_connected'));
        var frame = JSON.stringify({ type: 'chat.message', roomId: message.roomId, message: message });
        ws.send(frame);
        return Promise.resolve(true);
      }
    });
    return adapter;
  }

  // ==========================================================================
  // V6Chat — 런타임 글루(어댑터 연결 + 상태 로그 반영)
  // ==========================================================================
  var RT = { adapter: null, getState: null, getContext: null, onChange: null, offMessage: null, offStatus: null };

  function attach(opts) {
    RT.getState = opts.getState; RT.getContext = opts.getContext; RT.onChange = opts.onChange || function () {};
    var adapter = opts.adapter || createLocalAdapter({
      getContext: function () { return RT.getContext ? RT.getContext() : {}; }
    });
    setAdapter(adapter);
    adapter.connect();
    return adapter;
  }

  function setAdapter(adapter) {
    if (RT.offMessage) { RT.offMessage(); RT.offMessage = null; }
    if (RT.offStatus) { RT.offStatus(); RT.offStatus = null; }
    RT.adapter = adapter;
    RT.offMessage = adapter.onMessage(function (msg) {
      var state = RT.getState ? RT.getState() : null;
      if (state) append(state, msg);
      RT.onChange(msg);
    });
    RT.offStatus = adapter.onStatus(function (s) { RT.onChange(null, s); });
  }

  function send(text) {
    var state = RT.getState ? RT.getState() : null;
    if (!state || !RT.adapter) return null;
    var msg = userSend(state, text);
    if (!msg) return null;
    RT.onChange(msg);
    RT.adapter.send(msg);
    return msg;
  }

  function npcEvent(state, ctx) {
    var msg = npcRespond(state, ctx);
    RT.onChange(msg);
    return msg;
  }

  root.V6ChatCore = {
    ROOM_ID: ROOM_ID, makeMessage: makeMessage, timestampLabel: timestampLabel, append: append,
    formatLine: formatLine, classifyUserText: classifyUserText, chooseLine: chooseLine, botReply: botReply,
    breedLabel: breedLabel, userSend: userSend, npcRespond: npcRespond, systemMessage: systemMessage
  };
  root.V6Chat = {
    attach: attach, setAdapter: setAdapter, send: send, npcEvent: npcEvent,
    createLocalAdapter: createLocalAdapter, createWebSocketAdapter: createWebSocketAdapter,
    getAdapter: function () { return RT.adapter; }, getStatus: function () { return RT.adapter ? RT.adapter.getStatus() : 'disconnected'; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
