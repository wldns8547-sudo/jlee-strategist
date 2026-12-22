/* ============================================================
   어른의 표창장 — app.js
   2026년 수고한 당신에게, 아무도 안 준 표창장.
   No server. Everything is drawn in your browser.
   ============================================================ */
(() => {
  'use strict';

  /* ---------------- 데이터 ---------------- */

  const CATS = [
    { id: 'all', name: '전체' },
    { id: 'work', name: '일' },
    { id: 'money', name: '돈' },
    { id: 'heart', name: '마음' },
    { id: 'body', name: '몸' },
    { id: 'people', name: '곁' },
    { id: 'etc', name: '그 외' },
  ];

  // label: 고르는 칩에 보이는 말 · deed: 표창장에 새겨지는 말 · honor: 훈격
  const DEEDS = [
    { id: 'w1', cat: 'work', label: '출근을 빠짐없이 해냈다', deed: '출근을 빠짐없이 해낸 일', honor: '성실' },
    { id: 'w2', cat: 'work', label: '야근과 주말을 버텼다', deed: '늦은 밤과 주말을 버텨낸 일', honor: '버팀' },
    { id: 'w3', cat: 'work', label: '이직을 조용히 준비했다', deed: '다음 자리를 조용히 준비한 일', honor: '준비' },
    { id: 'w4', cat: 'work', label: '시험·자격증에 도전했다', deed: '시험과 자격증에 도전한 일', honor: '도전' },
    { id: 'w5', cat: 'work', label: '새 프로젝트를 시작했다', deed: '새로운 일을 시작한 일', honor: '시작' },
    { id: 'w6', cat: 'work', label: '팀을 이끌고 책임졌다', deed: '팀을 이끌고 책임진 일', honor: '책임' },
    { id: 'w7', cat: 'work', label: '첫 출근이라는 문을 열었다', deed: '첫 출근이라는 문을 연 일', honor: '첫걸음' },
    { id: 'w8', cat: 'work', label: '퇴사를 결심했다', deed: '떠날 용기를 낸 일', honor: '용기' },

    { id: 'm1', cat: 'money', label: '빚을 조금씩 갚아 나갔다', deed: '빚을 조금씩 갚아 나간 일', honor: '갚음' },
    { id: 'm2', cat: 'money', label: '적금을 한 달도 빠지지 않았다', deed: '한 달도 빠지지 않고 모은 일', honor: '꾸준함' },
    { id: 'm3', cat: 'money', label: '번 돈으로 살림을 꾸렸다', deed: '번 돈으로 살림을 꾸린 일', honor: '살림' },
    { id: 'm4', cat: 'money', label: '부업의 씨앗을 심었다', deed: '본업 옆에 씨앗을 심은 일', honor: '씨앗' },
    { id: 'm5', cat: 'money', label: '가족의 몫을 마련했다', deed: '가족의 몫을 마련한 일', honor: '울타리' },
    { id: 'm6', cat: 'money', label: '사고 싶은 걸 참아냈다', deed: '사고 싶은 마음을 참아낸 일', honor: '절제' },

    { id: 'h1', cat: 'heart', label: '이별의 계절을 견뎠다', deed: '이별의 계절을 견뎌낸 일', honor: '견딤' },
    { id: 'h2', cat: 'heart', label: '이름 없는 불안과 싸웠다', deed: '이름 없는 불안과 싸운 일', honor: '평정' },
    { id: 'h3', cat: 'heart', label: '먼저 도움을 청했다', deed: '먼저 도움을 청한 일', honor: '용기' },
    { id: 'h4', cat: 'heart', label: '사람들 앞에서 눈물을 삼켰다', deed: '사람들 앞에서 눈물을 삼킨 일', honor: '인내' },
    { id: 'h5', cat: 'heart', label: '넘어지고 다시 일어났다', deed: '넘어지고 다시 일어난 일', honor: '재기' },
    { id: 'h6', cat: 'heart', label: '아무것도 안 하고 쉬었다', deed: '아무것도 하지 않기로 한 일', honor: '휴식' },

    { id: 'b1', cat: 'body', label: '아픈 몸을 살폈다', deed: '아픈 몸을 살핀 일', honor: '돌봄' },
    { id: 'b2', cat: 'body', label: '운동을 이어 갔다', deed: '몸을 일으켜 운동한 일', honor: '꾸준함' },
    { id: 'b3', cat: 'body', label: '금연·금주를 지켜냈다', deed: '나쁜 습관을 끊어낸 일', honor: '결심' },
    { id: 'b4', cat: 'body', label: '수술과 치료를 버텼다', deed: '치료의 시간을 버텨낸 일', honor: '회복' },
    { id: 'b5', cat: 'body', label: '잠든 시간을 지키려 노력했다', deed: '잠을 붙들고 노력한 일', honor: '회복' },

    { id: 'p1', cat: 'people', label: '아이의 하루를 키웠다', deed: '아이의 하루를 키워낸 일', honor: '사랑' },
    { id: 'p2', cat: 'people', label: '부모님의 하루를 챙겼다', deed: '부모님의 하루를 챙긴 일', honor: '곁' },
    { id: 'p3', cat: 'people', label: '어색함을 뚫고 먼저 연락했다', deed: '어색함을 뚫고 먼저 연락한 일', honor: '용기' },
    { id: 'p4', cat: 'people', label: '누군가의 곁을 지켰다', deed: '누군가의 곁을 지킨 일', honor: '곁' },
    { id: 'p5', cat: 'people', label: '빈자리를 대신 메웠다', deed: '빈자리를 대신 메운 일', honor: '버팀' },
    { id: 'p6', cat: 'people', label: '고마움을 말로 전했다', deed: '고마움을 말로 전한 일', honor: '감사' },

    { id: 'x1', cat: 'etc', label: '그냥, 한 해를 무사히 넘겼다', deed: '아무 일 없이 한 해를 무사히 넘긴 일', honor: '무사함' },
  ];
  const DEED_BY_ID = Object.fromEntries(DEEDS.map(d => [d.id, d]));

  const WISHES = [
    '조금 덜 참기',
    '아무것도 안 하는 저녁 한 번',
    '일찍 자고 일찍 일어나기',
    '싫은 일에는 싫다고 말하기',
    '좋아하는 사람에게 먼저 인사하기',
    '올해만큼만, 더 무리하지 않기',
    '아끼지 않고 쓰고 싶은 곳에 쓰기',
    '하루에 한 번은 멍 때리기',
  ];

  const AI_LINES = [
    '세어 보니, 생각보다 멀리 왔습니다.',
    '당신이 버틴 시간은, 아무도 모르게 당신을 지켜 왔습니다.',
    '한 해를 무사히 넘긴 것도 대단한 일입니다. 정말로요.',
    '애쓴 사람에게는 애쓴 만큼의 저녁이 있어야 합니다.',
    '잘한 일만 세어도, 올해는 이미 충분합니다.',
    '내일의 당신에게는 조금 더 너그러워져도 좋습니다.',
    '아무도 몰라도, 2026년은 당신을 기억합니다.',
    '수고했습니다. 그 말을 아무도 해 주지 않았다면, 이 표창장이 대신합니다.',
    '지금의 당신은 작년보다 한 겹 더 단단해졌습니다.',
    '조금 느려도 괜찮습니다. 걸음은 앞으로 나 있었습니다.',
    '2027년의 당신은, 지금의 당신에게 고맙다고 할 겁니다.',
    '위로가 필요했던 날들을 지나, 여기까지 왔습니다.',
    '당신의 하루는 누구보다 성실했습니다.',
    '올해의 마지막 날에도, 당신 편은 당신입니다.',
    '울었던 날과 웃었던 날이 모두 당신의 한 해였습니다.',
    '다음 해에도, 당신의 편에서 응원하겠습니다.',
    '힘든 날을 버틴 방식이, 당신만의 방식이었습니다.',
    '2027년에는 웃는 날이 조금 더 많기를.',
  ];

  /* ---------------- 상태 ---------------- */

  const S = {
    mode: 'self',      // 'self' | 'other'
    name: '',
    from: '',
    deeds: [],         // ids, max 3
    msg: '',
    wish: '',
    aiLine: '',
    no: '',
    date: '',          // YYYY-MM-DD
    received: false,
    receivedFrom: '',
  };

  let activeCat = 'all';

  const $ = (id) => document.getElementById(id);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const screens = ['intro', 'step1', 'step2', 'step3', 'result'];

  function showScreen(name) {
    screens.forEach(s => {
      const el = $('screen-' + s);
      if (el) el.hidden = (s !== name);
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), 2600);
  }

  /* ---------------- 유틸 ---------------- */

  function todayISO() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  function koreanDate(iso) {
    const [y, m, d] = (iso || todayISO()).split('-').map(Number);
    return `${y}년 ${m}월 ${d}일`;
  }
  function b64e(obj) {
    const s = JSON.stringify(obj);
    return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64d(str) {
    return JSON.parse(decodeURIComponent(escape(atob(str.replace(/-/g, '+').replace(/_/g, '/')))));
  }
  function certNumber(seed) {
    let h = 7;
    for (let i = 0; i < seed.length; i++) h = (Math.imul(h, 31) + seed.charCodeAt(i)) >>> 0;
    const n = String((h % 9000) + 1000).padStart(4, '0');
    return `2026-1222-${n}`;
  }
  function pickLine(except) {
    if (AI_LINES.length < 2) return AI_LINES[0];
    let l;
    do { l = AI_LINES[Math.floor(Math.random() * AI_LINES.length)]; } while (l === except);
    return l;
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function resetState(mode) {
    S.mode = mode;
    S.name = '';
    S.from = '';
    S.deeds = [];
    S.msg = '';
    S.wish = '';
    S.aiLine = '';
    S.no = '';
    S.date = '';
    S.received = false;
    S.receivedFrom = '';
    activeCat = 'all';
  }

  /* ---------------- 인트로 ---------------- */

  function goIntro() {
    showScreen('intro');
    updateResume();
  }

  function updateResume() {
    let has = false;
    try { has = !!localStorage.getItem('eoreun-pyochanjang:last'); } catch (e) {}
    $('btn-resume').hidden = !has;
  }

  /* ---------------- step 1 ---------------- */

  function startFlow(mode) {
    resetState(mode);
    $('inp-name').value = '';
    $('inp-from').value = '';
    $('from-field').hidden = (mode !== 'other');
    $('s1-kicker').textContent = mode === 'other' ? '누군가에게 보내는 표창장' : '나에게 주는 표창장';
    $('lbl-name').textContent = mode === 'other' ? '받는 분' : '표창장에 새길 이름';
    $('btn-s1-next').disabled = true;
    showScreen('step1');
    setTimeout(() => $('inp-name').focus(), 60);
  }

  function onNameInput() {
    const v = $('inp-name').value.trim();
    $('btn-s1-next').disabled = v.length === 0;
  }

  function step1Next() {
    const name = $('inp-name').value.trim();
    if (!name) return;
    S.name = name;
    S.from = S.mode === 'other' ? $('inp-from').value.trim() : '';
    renderTabs();
    renderDeeds();
    showScreen('step2');
  }

  /* ---------------- step 2 ---------------- */

  function renderTabs() {
    const tabs = $('cat-tabs');
    tabs.innerHTML = '';
    CATS.forEach(c => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tab';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', c.id === activeCat ? 'true' : 'false');
      b.textContent = c.name;
      b.addEventListener('click', () => {
        activeCat = c.id;
        renderTabs();
        renderDeeds();
      });
      tabs.appendChild(b);
    });
  }

  function renderDeeds() {
    const box = $('deed-chips');
    box.innerHTML = '';
    const list = DEEDS.filter(d => activeCat === 'all' || d.cat === activeCat);
    const full = S.deeds.length >= 3;
    list.forEach(d => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = d.label;
      const on = S.deeds.includes(d.id);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (!on && full) b.disabled = true;
      b.addEventListener('click', () => toggleDeed(d.id));
      box.appendChild(b);
    });
    updatePicked();
  }

  function toggleDeed(id) {
    const i = S.deeds.indexOf(id);
    if (i >= 0) {
      S.deeds.splice(i, 1);
    } else {
      if (S.deeds.length >= 3) { toast('최대 3개까지 고를 수 있어요'); return; }
      S.deeds.push(id);
    }
    renderDeeds();
  }

  function updatePicked() {
    const el = $('deed-picked');
    if (S.deeds.length === 0) {
      el.innerHTML = '아직 고른 것이 없어요. 그대로 다음을 눌러도 괜찮아요 — <span class="picked-list">‘한 해를 무사히 넘겼다’</span>가 새겨집니다.';
    } else {
      const labels = S.deeds.map(id => DEED_BY_ID[id].label);
      el.innerHTML = `고른 일 <strong>${S.deeds.length}</strong> / 3 · <span class="picked-list">${escapeHtml(labels.join(' · '))}</span>`;
    }
  }

  function step2Next() {
    renderWishes();
    $('inp-msg').value = S.msg;
    $('msg-count').textContent = String(S.msg.length);
    showScreen('step3');
  }

  /* ---------------- step 3 ---------------- */

  function renderWishes() {
    const box = $('wish-chips');
    box.innerHTML = '';
    WISHES.forEach(w => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = w;
      b.setAttribute('aria-pressed', S.wish === w ? 'true' : 'false');
      b.addEventListener('click', () => {
        S.wish = (S.wish === w) ? '' : w;
        renderWishes();
      });
      box.appendChild(b);
    });
  }

  function issue() {
    S.msg = $('inp-msg').value.trim().slice(0, 40);
    if (!S.no) S.no = certNumber(S.name + '|' + S.deeds.join(',') + '|' + S.msg + '|' + S.wish);
    if (!S.date) S.date = todayISO();
    if (!S.aiLine) S.aiLine = pickLine('');
    S.received = false;

    try { localStorage.setItem('eoreun-pyochanjang:last', JSON.stringify(payload())); } catch (e) {}
    try { history.replaceState(null, '', '#c=' + b64e(payload())); } catch (e) {}

    showResult();
  }

  function payload() {
    return { n: S.name, f: S.from, d: S.deeds, m: S.msg, w: S.wish, a: S.aiLine, no: S.no, dt: S.date };
  }

  function applyPayload(p) {
    S.name = String(p.n || '').slice(0, 12) || '이름 없는 어른';
    S.from = String(p.f || '').slice(0, 12);
    S.deeds = Array.isArray(p.d) ? p.d.filter(id => DEED_BY_ID[id]).slice(0, 3) : [];
    S.msg = String(p.m || '').slice(0, 40);
    S.wish = WISHES.includes(p.w) ? p.w : '';
    S.aiLine = AI_LINES.includes(p.a) ? p.a : pickLine('');
    S.no = /^\d{4}-\d{4}-\d{4}$/.test(p.no || '') ? p.no : certNumber(S.name);
    S.date = /^\d{4}-\d{2}-\d{2}$/.test(p.dt || '') ? p.dt : todayISO();
  }

  /* ---------------- 결과 ---------------- */

  function showResult() {
    showScreen('result');
    const banner = $('recv-banner');
    if (S.received) {
      banner.hidden = false;
      const txt = S.from
        ? `<strong>${escapeHtml(S.from)}</strong>님이 <strong>${escapeHtml(S.name)}</strong>님에게 보낸 표창장입니다.`
        : `<strong>${escapeHtml(S.name)}</strong>님에게 도착한 표창장입니다.`;
      $('recv-text').innerHTML = txt;
      $('btn-reroll').hidden = true;
    } else {
      banner.hidden = true;
      $('btn-reroll').hidden = false;
    }
    $('result-ai-line').textContent = '“' + S.aiLine + '”';
    drawCertificate($('cert-canvas'), S);
    const last = S.deeds.length ? S.deeds.map(id => DEED_BY_ID[id].deed).join(', ') : DEED_BY_ID.x1.deed;
    $('cert-canvas').setAttribute('aria-label',
      `2026년 어른의 표창장. 성명 ${S.name}. 위 사람은 2026년 한 해 동안 ${last} 등을 해낸 일로 표창합니다.`);
  }

  /* ---------------- 표창장 그리기 ---------------- */

  const CW = 1200, CH = 1600;
  const C = {
    paper: '#FBF6EB',
    ink: '#2B2420',
    soft: '#4A4038',
    muted: '#8B7C6E',
    accent: '#A63B2A',
    serif: '"Nanum Myeongjo", "AppleMyungjo", "Batang", serif',
    sans: '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif',
  };

  function setFont(ctx, weight, size, family) {
    ctx.font = `${weight} ${size}px ${family}`;
  }

  // 글자 단위로 줄바꿈 (한글 자연스러운 줄바꿈: 공백·어절 유지)
  function wrapLines(ctx, text, maxWidth) {
    const out = [];
    const words = text.split(' ');
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width <= maxWidth || !line) {
        line = test;
      } else {
        out.push(line);
        line = w;
      }
    }
    if (line) out.push(line);
    return out;
  }

  function drawSeal(ctx, cx, cy, r, rot) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot || 0);
    ctx.strokeStyle = C.accent;
    ctx.fillStyle = C.accent;
    ctx.globalAlpha = 0.9;

    ctx.lineWidth = r * 0.072;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.955, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = r * 0.028;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.83, 0, Math.PI * 2); ctx.stroke();

    // 위쪽 둘레: 어른의 표창장 (글자는 바깥을 향해 바로 서게)
    const ring = '어른의 표창장';
    const total = Math.PI * 2 * 0.40;
    const start = -total / 2; // 0 = 맨 위 (rotate(0) 뒤 translate(0,-rad))
    setFont(ctx, 700, Math.round(r * 0.20), C.serif);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const rad = r * 0.70;
    for (let i = 0; i < ring.length; i++) {
      const a = start + total * (i / (ring.length - 1));
      ctx.save();
      ctx.rotate(a);
      ctx.translate(0, -rad);
      ctx.fillText(ring[i], 0, 0);
      ctx.restore();
    }

    // 가운데 賞, 아래 2026
    setFont(ctx, 700, Math.round(r * 0.54), C.serif);
    ctx.fillText('賞', 0, -r * 0.03);
    setFont(ctx, 700, Math.round(r * 0.16), C.serif);
    ctx.fillText('2026', 0, r * 0.37);
    ctx.restore();
  }

  function drawCertificate(canvas, st) {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, CW, CH);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';

    // 종이 바탕
    const g = ctx.createLinearGradient(0, 0, CW, CH);
    g.addColorStop(0, '#FCF8EF');
    g.addColorStop(0.55, C.paper);
    g.addColorStop(1, '#F6EFDF');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CW, CH);

    // 은은한 종이 결 (deterministic)
    let seed = 20261222;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 9000; i++) {
      const x = rnd() * CW, y = rnd() * CH;
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(120,90,50,0.035)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect(x, y, 1.4, 1.4);
    }
    // 모서리 비네트
    const v = ctx.createRadialGradient(CW / 2, CH / 2, CH * 0.34, CW / 2, CH / 2, CH * 0.78);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(120,88,44,0.10)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, CW, CH);

    // 테두리
    ctx.strokeStyle = 'rgba(166,59,42,0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(52, 52, CW - 104, CH - 104);
    ctx.strokeStyle = 'rgba(43,36,32,0.16)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(68, 68, CW - 136, CH - 136);

    // 위쪽: 번호 · 훈격
    setFont(ctx, 400, 24, C.sans);
    ctx.fillStyle = C.muted;
    ctx.textAlign = 'left';
    ctx.fillText(`제 ${st.no} 호`, 112, 128);
    if (st.from) {
      setFont(ctx, 400, 22, C.sans);
      ctx.fillText(`보내는 사람 · ${st.from}`, 112, 162);
    }

    const firstDeed = S.deeds.length ? DEED_BY_ID[S.deeds[0]] : DEED_BY_ID.x1;
    const honor = firstDeed ? firstDeed.honor : '무사함';
    setFont(ctx, 700, 24, C.sans);
    ctx.fillStyle = C.accent;
    ctx.textAlign = 'right';
    ctx.fillText(`훈격 · ${honor}`, CW - 112, 128);

    // 제목
    ctx.textAlign = 'center';
    setFont(ctx, 700, 112, C.serif);
    ctx.fillStyle = C.ink;
    ctx.fillText('표 창 장', CW / 2, 300);

    // 제목 아래 장식선
    ctx.strokeStyle = 'rgba(166,59,42,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(CW / 2 - 90, 330); ctx.lineTo(CW / 2 - 12, 330); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(CW / 2 + 12, 330); ctx.lineTo(CW / 2 + 90, 330); ctx.stroke();
    ctx.save();
    ctx.translate(CW / 2, 330); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = 'rgba(166,59,42,0.55)'; ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();

    // 성명
    let nameSize = 78;
    setFont(ctx, 700, nameSize, C.serif);
    let nw = ctx.measureText(st.name).width;
    if (nw > 760) { nameSize = Math.max(46, Math.floor(nameSize * 760 / nw)); setFont(ctx, 700, nameSize, C.serif); nw = ctx.measureText(st.name).width; }
    ctx.fillStyle = C.ink;
    ctx.fillText(st.name, CW / 2, 462);
    const uw = Math.max(300, nw + 110);
    ctx.strokeStyle = 'rgba(43,36,32,0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(CW / 2 - uw / 2, 492); ctx.lineTo(CW / 2 + uw / 2, 492); ctx.stroke();

    // 본문
    let y = 585;

    setFont(ctx, 400, 30, C.sans);
    ctx.fillStyle = C.soft;
    ctx.fillText('위 사람은 2026년 한 해 동안', CW / 2, y);
    y += 60;

    const deedIds = S.deeds.length ? S.deeds : ['x1'];
    deedIds.forEach(id => {
      const d = DEED_BY_ID[id];
      let size = 35;
      setFont(ctx, 700, size, C.sans);
      let w = ctx.measureText(d.deed).width;
      if (w > 960) { size = Math.floor(size * 960 / w); setFont(ctx, 700, size, C.sans); }
      ctx.fillStyle = C.ink;
      ctx.fillText(d.deed, CW / 2, y);
      y += 56;
    });

    y += 18;
    const body = ['그런 일들을 지나왔습니다.', '아무도 세어 주지 않은 그 하루들이 모여 한 해가 되었기에,', '이에 표창합니다.'];
    body.forEach((line, i) => {
      setFont(ctx, i === 2 ? 700 : 400, 28, C.sans);
      ctx.fillStyle = i === 2 ? C.ink : C.soft;
      ctx.fillText(line, CW / 2, y);
      y += 44;
    });

    // 스스로에게 건넨 한마디
    if (st.msg) {
      y += 26;
      const quote = `“${st.msg}”`;
      setFont(ctx, 700, 42, C.serif);
      let lines = wrapLines(ctx, quote, 860);
      if (lines.length > 2) lines = lines.slice(0, 2);
      ctx.fillStyle = C.ink;
      lines.forEach(l => { ctx.fillText(l, CW / 2, y); y += 54; });
      setFont(ctx, 400, 21, C.sans);
      ctx.fillStyle = C.muted;
      ctx.fillText('— 스스로에게 건넨 한마디', CW / 2, y + 2);
      y += 42;
    }

    // 2026년의 당신에게 (AI 한마디)
    y += 22;
    setFont(ctx, 700, 20, C.sans);
    ctx.fillStyle = C.accent;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '7px';
    ctx.fillText('2026년의 당신에게', CW / 2, y);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    y += 40;
    setFont(ctx, 700, 33, C.serif);
    ctx.fillStyle = C.ink;
    const aiLines = wrapLines(ctx, `“${st.aiLine}”`, 880);
    aiLines.forEach(l => { ctx.fillText(l, CW / 2, y); y += 46; });

    // 날짜 · 발급처
    ctx.textAlign = 'center';
    setFont(ctx, 400, 28, C.sans);
    ctx.fillStyle = C.soft;
    ctx.fillText(koreanDate(st.date), CW / 2, 1302);
    setFont(ctx, 700, 34, C.serif);
    ctx.fillStyle = C.ink;
    ctx.fillText('어른의 표창장 발급소', CW / 2, 1354);

    // 인장
    drawSeal(ctx, 938, 1286, 88, -0.14);

    // 2027년의 허락
    if (st.wish) {
      setFont(ctx, 400, 24, C.sans);
      ctx.fillStyle = C.muted;
      const prefix = '2027년의 허락 · ';
      const suffix = st.wish;
      setFont(ctx, 700, 26, C.sans);
      const wTotal = ctx.measureText(prefix).width + ctx.measureText(suffix).width;
      let x = CW / 2 - wTotal / 2;
      ctx.textAlign = 'left';
      setFont(ctx, 400, 24, C.sans);
      ctx.fillStyle = C.muted;
      ctx.fillText(prefix, x, 1436);
      x += ctx.measureText(prefix).width;
      setFont(ctx, 700, 26, C.sans);
      ctx.fillStyle = C.accent;
      ctx.fillText(suffix, x, 1436);
    }

    // 각주
    ctx.textAlign = 'center';
    setFont(ctx, 400, 22, C.sans);
    ctx.fillStyle = C.muted;
    ctx.fillText('※ 이 표창장은 공식 문서가 아니라, 마음에 남기려고 만든 기록입니다.', CW / 2, 1526);
  }

  /* ---------------- 저장 · 인쇄 · 공유 ---------------- */

  function saveImage() {
    const canvas = $('cert-canvas');
    const fname = `어른의표창장_${S.name.replace(/[\\/:*?"<>|]/g, '')}_2026.png`;
    const finish = (blob) => {
      if (!blob) { toast('이미지를 만들지 못했어요. 다시 시도해 주세요.'); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = fname;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast('표창장을 저장했어요. 다운로드 폴더를 확인해 주세요.');
    };
    if (canvas.toBlob) canvas.toBlob(finish, 'image/png');
    else {
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png'); a.download = fname; a.click();
      toast('표창장을 저장했어요.');
    }
  }

  function shareLink() {
    return location.origin + location.pathname + '#c=' + b64e(payload());
  }

  async function share() {
    const url = shareLink();
    try {
      await navigator.clipboard.writeText(url);
      toast('보낼 링크를 복사했어요. 받는 분에게 붙여넣어 보내 주세요.');
      return;
    } catch (e) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = url; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      toast(ok ? '보낼 링크를 복사했어요. 받는 분에게 붙여넣어 보내 주세요.' : '링크 복사에 실패했어요. 주소창의 주소를 복사해 주세요.');
    } catch (e) {
      toast('링크 복사에 실패했어요. 주소창의 주소를 복사해 주세요.');
    }
  }

  /* ---------------- 시작 ---------------- */

  async function ensureFonts() {
    if (!document.fonts || !document.fonts.load) return;
    try {
      await Promise.all([
        document.fonts.load('700 80px "Nanum Myeongjo"', '표창장 賞'),
        document.fonts.load('400 30px "Pretendard"', '위 사람은'),
        document.fonts.load('700 30px "Pretendard"', '위 사람은'),
      ]);
      await document.fonts.ready;
    } catch (e) {}
  }

  function onHash() {
    const m = location.hash.match(/^#c=(.+)$/);
    if (!m) return false;
    try {
      const p = b64d(decodeURIComponent(m[1]));
      resetState('self');
      applyPayload(p);
      let mine = false;
      try {
        const last = JSON.parse(localStorage.getItem('eoreun-pyochanjang:last') || 'null');
        if (last && JSON.stringify(last) === JSON.stringify(p)) mine = true;
      } catch (e) {}
      S.received = !mine;
      showResult();
      return true;
    } catch (e) {
      console.warn('bad payload', e);
      return false;
    }
  }

  function wire() {
    $('btn-start-self').addEventListener('click', () => startFlow('self'));
    $('btn-start-other').addEventListener('click', () => startFlow('other'));
    $('btn-resume').addEventListener('click', () => {
      try {
        const p = JSON.parse(localStorage.getItem('eoreun-pyochanjang:last'));
        resetState('self'); applyPayload(p); S.received = false;
        showResult();
      } catch (e) { toast('저장된 표창장을 불러오지 못했어요.'); }
    });

    $('inp-name').addEventListener('input', onNameInput);
    $('inp-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!$('btn-s1-next').disabled) step1Next(); } });
    $('btn-s1-next').addEventListener('click', step1Next);

    $('btn-s2-next').addEventListener('click', step2Next);

    $('inp-msg').addEventListener('input', () => {
      const v = $('inp-msg').value;
      if (v.length > 40) $('inp-msg').value = v.slice(0, 40);
      $('msg-count').textContent = String($('inp-msg').value.length);
    });

    $('btn-issue').addEventListener('click', issue);

    $('btn-reroll').addEventListener('click', () => {
      S.aiLine = pickLine(S.aiLine);
      $('result-ai-line').textContent = '“' + S.aiLine + '”';
      drawCertificate($('cert-canvas'), S);
      try { localStorage.setItem('eoreun-pyochanjang:last', JSON.stringify(payload())); } catch (e) {}
      try { history.replaceState(null, '', '#c=' + b64e(payload())); } catch (e) {}
    });

    $('btn-save').addEventListener('click', saveImage);
    $('btn-print').addEventListener('click', () => window.print());
    $('btn-share').addEventListener('click', share);
    $('btn-again').addEventListener('click', () => {
      try { history.replaceState(null, '', location.pathname); } catch (e) {}
      resetState('self');
      goIntro();
    });

    $$('[data-back]').forEach(b => b.addEventListener('click', () => {
      const t = b.getAttribute('data-back');
      if (t === 'intro') goIntro();
      else if (t === 'step1') showScreen('step1');
      else if (t === 'step2') showScreen('step2');
    }));

    $('brand-home').addEventListener('click', () => {
      try { history.replaceState(null, '', location.pathname); } catch (e) {}
      resetState('self');
      goIntro();
    });

    $('btn-recv-mine').addEventListener('click', () => {
      try { history.replaceState(null, '', location.pathname); } catch (e) {}
      startFlow('self');
    });

    window.addEventListener('hashchange', () => { if (!onHash()) goIntro(); });
  }

  async function init() {
    wire();
    await ensureFonts();
    // 폰트가 늦게 준비되면 결과 화면을 다시 그린다
    if (document.fonts && document.fonts.addEventListener) {
      document.fonts.addEventListener('loadingdone', () => {
        if (!$('screen-result').hidden) drawCertificate($('cert-canvas'), S);
      });
    }
    const fromHash = onHash();
    if (!fromHash) {
      showScreen('intro');
      updateResume();
    }
    window.__eoreun = { S, drawCertificate, issue, startFlow }; // 디버그·검수용
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
