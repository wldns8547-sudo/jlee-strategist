/* ==========================================================================
 * 멍멍골목 v7 — v7_breeds_20.js
 *  · 한국 인기 견종 베스트 20종 데이터 + Three.js(r159) 프로시저럴 3D 메시 생성기
 *    — 둥근 캡슐/구/라운디드 비율, MeshStandardMaterial(부드러운 쉐이딩·roughness/metalness 튜닝)
 *    — 눈: 동공 + 흰 스페큘러 캐치라이트(하이라이트) 2겹
 *    — 귀 타입 9종(drop·floppy·long_wavy·point·bat·round·fold·rose·tiny)
 *    — 꼬리 타입 8종(curl·plume·pom·bob·long·saber·feather·whip)
 *    — 견종별 보행 파라미터(tempo·legAmp·bounce·tailAmp·tailSpeed·earFlop)
 *  · window.V7_BREEDS_20 API:
 *      list(), get(id), findBreed(id), normalizeId(id), ids(),
 *      specFor(id), gaitFor(id), buildDog(id, opts), mergeBreedData(data), syncCatalog(),
 *      applyOverride(), BREEDS
 *  · 외부 JSON(v7_korean_breeds_20.json) 오버라이드 훅:
 *      window.V7_BREEDS_OVERRIDE = window.V7_BREEDS_OVERRIDE || data;
 *      window.V7_BREEDS_20.mergeBreedData(data);
 *  · 카탈로그 정렬: 로드 시 window.V6_CATALOG_DATA.breeds 를 20종으로 동기화한다.
 * ========================================================================== */
(function (root) {
  'use strict';

  var DEFAULT_COLLAR = '#2f80d1';

  function def(o) { return o; }

  /* ------------------------------------------------------------------ 20종 데이터 */
  var BREEDS = [
    def({
      id: 'maltese', name: '말티즈', nameEn: 'Maltese', icon: '🐶', sizeClass: 'toy', scale: 0.62,
      desc: '순백의 긴 털과 작은 체구, 사람을 잘 따르는 말티즈',
      earType: 'drop', tailType: 'plume',
      snout: { len: 0.52, width: 0.62 }, bodyLen: 1.0, legLen: 0.96, headScale: 1.02, bodyRound: 1.0,
      palette: { body: '#f7f4ec', belly: '#ffffff', ear: '#eee9dd', muzzle: '#f3eee4', paw: '#f7f4ec', nose: '#2a2422', collar: '#ff8fab', accent: '#e9e1d2' },
      pattern: 'none', volume: 0.95,
      gait: { tempo: 1.32, legAmp: 0.56, bounce: 0.020, tailAmp: 0.72, tailSpeed: 7.4, earFlop: 0.14 }
    }),
    def({
      id: 'poodle', name: '푸들', nameEn: 'Poodle', icon: '🐩', sizeClass: 'toy', scale: 0.74,
      desc: '곱슬곱슬 골드빛 털, 영리하고 붙임성 많은 토이 푸들',
      earType: 'long_wavy', tailType: 'pom',
      snout: { len: 0.86, width: 0.56 }, bodyLen: 1.0, legLen: 1.06, headScale: 0.98, bodyRound: 0.94,
      palette: { body: '#efc79a', belly: '#f9e7cd', ear: '#e3b383', muzzle: '#e8bb8a', paw: '#e9bd8e', nose: '#241d1a', collar: '#d7476e', accent: '#c9996a' },
      pattern: 'none', volume: 1.0,
      gait: { tempo: 1.28, legAmp: 0.6, bounce: 0.022, tailAmp: 0.6, tailSpeed: 7.0, earFlop: 0.18 }
    }),
    def({
      id: 'pomeranian', name: '포메라니안', nameEn: 'Pomeranian', icon: '🦊', sizeClass: 'toy', scale: 0.58,
      desc: '동그란 복슬 털과 쫑긋 귀, 활발한 포메라니안',
      earType: 'point', tailType: 'plume',
      snout: { len: 0.5, width: 0.56 }, bodyLen: 0.98, legLen: 0.88, headScale: 1.04, bodyRound: 1.04,
      palette: { body: '#e8973f', belly: '#f9e2ba', ear: '#d18432', muzzle: '#eeb877', paw: '#e8a357', nose: '#231c18', collar: '#3aa0c9', accent: '#f5d49c' },
      pattern: 'cream_cheeks', volume: 1.0,
      gait: { tempo: 1.5, legAmp: 0.62, bounce: 0.030, tailAmp: 0.86, tailSpeed: 9.2, earFlop: 0.08 }
    }),
    def({
      id: 'bichon_frise', name: '비숑프리제', nameEn: 'Bichon Frise', icon: '☁️', sizeClass: 'small', scale: 0.70,
      desc: '구름 같은 새하얀 곱슬 털의 비숑프리제',
      earType: 'drop', tailType: 'plume',
      snout: { len: 0.55, width: 0.7 }, bodyLen: 1.0, legLen: 0.98, headScale: 1.02, bodyRound: 1.06,
      palette: { body: '#fbfaf6', belly: '#ffffff', ear: '#f1eee6', muzzle: '#f6f4ee', paw: '#fbfaf6', nose: '#262120', collar: '#7cc6a4', accent: '#e8e4d9' },
      pattern: 'none', volume: 1.0,
      gait: { tempo: 1.26, legAmp: 0.58, bounce: 0.022, tailAmp: 0.68, tailSpeed: 7.6, earFlop: 0.12 }
    }),
    def({
      id: 'shih_tzu', name: '시츄', nameEn: 'Shih Tzu', icon: '🐶', sizeClass: 'toy', scale: 0.66,
      desc: '납작한 얼굴과 풍성한 장모, 느긋한 시츄',
      earType: 'drop', tailType: 'plume',
      snout: { len: 0.34, width: 0.86 }, bodyLen: 1.02, legLen: 0.86, headScale: 1.04, bodyRound: 1.02,
      palette: { body: '#c99a5d', belly: '#f4e7cf', ear: '#b3854a', muzzle: '#f1e3c9', paw: '#e6d3b3', nose: '#231d1a', collar: '#d05a7a', accent: '#fbf4e6' },
      pattern: 'split_face', volume: 1.0,
      gait: { tempo: 1.12, legAmp: 0.52, bounce: 0.018, tailAmp: 0.72, tailSpeed: 6.6, earFlop: 0.1 }
    }),
    def({
      id: 'chihuahua', name: '치와와', nameEn: 'Chihuahua', icon: '🐕', sizeClass: 'toy', scale: 0.46,
      desc: '세상에서 가장 작은 견종, 큰 박쥐 귀의 치와와',
      earType: 'bat', tailType: 'saber',
      snout: { len: 0.6, width: 0.5 }, bodyLen: 0.94, legLen: 0.9, headScale: 1.08, bodyRound: 0.9,
      palette: { body: '#d9b382', belly: '#f5e4c8', ear: '#c69c6b', muzzle: '#ecd2ad', paw: '#d9b382', nose: '#241e1c', collar: '#ff6b6b', accent: '#f0d6b1' },
      pattern: 'cream_cheeks', volume: 0.18,
      gait: { tempo: 1.56, legAmp: 0.66, bounce: 0.026, tailAmp: 0.62, tailSpeed: 8.8, earFlop: 0.03 }
    }),
    def({
      id: 'yorkshire_terrier', name: '요크셔테리어', nameEn: 'Yorkshire Terrier', icon: '🐕', sizeClass: 'toy', scale: 0.58,
      desc: '스틸블루와 탠 컬러의 실키한 장모, 요크셔테리어',
      earType: 'point', tailType: 'bob',
      snout: { len: 0.64, width: 0.54 }, bodyLen: 1.0, legLen: 0.94, headScale: 0.98, bodyRound: 0.92,
      palette: { body: '#6f7686', belly: '#c9cdd6', ear: '#b07b3c', muzzle: '#b8843f', paw: '#b8843f', nose: '#201b19', collar: '#f2b33d', accent: '#d9a35c' },
      pattern: 'tan_points', volume: 0.8,
      gait: { tempo: 1.44, legAmp: 0.6, bounce: 0.024, tailAmp: 0.5, tailSpeed: 8.2, earFlop: 0.06 }
    }),
    def({
      id: 'dachshund', name: '닥스훈트', nameEn: 'Dachshund', icon: '🌭', sizeClass: 'small', scale: 0.82,
      desc: '길쭉한 몸통과 짧은 다리, 용감한 닥스훈트',
      earType: 'long_wavy', tailType: 'long',
      snout: { len: 1.0, width: 0.66 }, bodyLen: 1.32, legLen: 0.56, headScale: 0.96, bodyRound: 0.92,
      palette: { body: '#a85c2c', belly: '#d9a26b', ear: '#8a4a22', muzzle: '#b46a37', paw: '#9e5527', nose: '#1f1917', collar: '#3c8f6b', accent: '#c98044' },
      pattern: 'tan_points', volume: 0.22,
      gait: { tempo: 1.34, legAmp: 0.7, bounce: 0.014, tailAmp: 0.7, tailSpeed: 7.8, earFlop: 0.22 }
    }),
    def({
      id: 'welsh_corgi', name: '웰시코기', nameEn: 'Welsh Corgi', icon: '🐕', sizeClass: 'small', scale: 0.86,
      desc: '짧은 다리와 빵빵한 엉덩이, 사랑스러운 웰시코기',
      earType: 'point', tailType: 'bob',
      snout: { len: 0.88, width: 0.72 }, bodyLen: 1.16, legLen: 0.58, headScale: 1.02, bodyRound: 0.98,
      palette: { body: '#d58e44', belly: '#faf2e2', ear: '#c07d38', muzzle: '#f3e7d2', paw: '#f3e7d2', nose: '#221c19', collar: '#4a90d9', accent: '#f7ecda' },
      pattern: 'white_collar', volume: 0.78,
      gait: { tempo: 1.3, legAmp: 0.66, bounce: 0.018, tailAmp: 0.42, tailSpeed: 8.0, earFlop: 0.05 }
    }),
    def({
      id: 'shiba', name: '시바견', nameEn: 'Shiba Inu', icon: '🐕', sizeClass: 'medium', scale: 0.98,
      desc: '동그랗게 말린 꼬리와 씩씩한 표정의 시바견',
      earType: 'point', tailType: 'curl',
      snout: { len: 0.86, width: 0.68 }, bodyLen: 1.02, legLen: 1.0, headScale: 1.0, bodyRound: 0.98,
      palette: { body: '#d98a3d', belly: '#f6e8cb', ear: '#c27a32', muzzle: '#f3e2c4', paw: '#f1ddbc', nose: '#221b18', collar: '#2f80d1', accent: '#f6e8cb' },
      pattern: 'cream_cheeks', volume: 0.66,
      gait: { tempo: 1.2, legAmp: 0.6, bounce: 0.02, tailAmp: 0.5, tailSpeed: 7.2, earFlop: 0.05 }
    }),
    def({
      id: 'golden_retriever', name: '골든리트리버', nameEn: 'Golden Retriever', icon: '🦮', sizeClass: 'large', scale: 1.26,
      desc: '햇살 같은 골드 털과 다정한 성격의 골든리트리버',
      earType: 'floppy', tailType: 'feather',
      snout: { len: 1.0, width: 0.8 }, bodyLen: 1.04, legLen: 1.06, headScale: 1.0, bodyRound: 1.0,
      palette: { body: '#d59e45', belly: '#f2d9a4', ear: '#b88235', muzzle: '#e9c98f', paw: '#d8a954', nose: '#221c18', collar: '#2d9e6b', accent: '#f0d6a3' },
      pattern: 'none', volume: 0.58,
      gait: { tempo: 1.02, legAmp: 0.58, bounce: 0.024, tailAmp: 0.86, tailSpeed: 6.2, earFlop: 0.2 }
    }),
    def({
      id: 'labrador_retriever', name: '래브라도 리트리버', nameEn: 'Labrador Retriever', icon: '🦮', sizeClass: 'large', scale: 1.28,
      desc: '든든한 체구와 온순한 성격의 래브라도 리트리버',
      earType: 'floppy', tailType: 'whip',
      snout: { len: 1.0, width: 0.86 }, bodyLen: 1.04, legLen: 1.04, headScale: 1.0, bodyRound: 1.04,
      palette: { body: '#e2c27c', belly: '#f5e5bf', ear: '#c9a562', muzzle: '#ecd8aa', paw: '#dfbe79', nose: '#231d1a', collar: '#e0574f', accent: '#f2dfb6' },
      pattern: 'none', volume: 0.24,
      gait: { tempo: 1.04, legAmp: 0.6, bounce: 0.022, tailAmp: 0.8, tailSpeed: 6.4, earFlop: 0.16 }
    }),
    def({
      id: 'samoyed', name: '사모예드', nameEn: 'Samoyed', icon: '🤍', sizeClass: 'large', scale: 1.22,
      desc: '눈처럼 하얀 복슬 털과 웃는 얼굴의 사모예드',
      earType: 'point', tailType: 'plume',
      snout: { len: 0.78, width: 0.72 }, bodyLen: 1.04, legLen: 1.0, headScale: 1.0, bodyRound: 1.06,
      palette: { body: '#fbfaf7', belly: '#ffffff', ear: '#f0eee8', muzzle: '#f7f5ef', paw: '#fbfaf7', nose: '#262221', collar: '#6aa8e0', accent: '#ebe8df' },
      pattern: 'none', volume: 1.0,
      gait: { tempo: 1.02, legAmp: 0.56, bounce: 0.024, tailAmp: 0.68, tailSpeed: 6.6, earFlop: 0.05 }
    }),
    def({
      id: 'border_collie', name: '보더콜리', nameEn: 'Border Collie', icon: '🐕‍🦺', sizeClass: 'medium', scale: 1.08,
      desc: '블랙&화이트 지능파, 세미 프릭 귀의 보더콜리',
      earType: 'fold', tailType: 'feather',
      snout: { len: 0.98, width: 0.64 }, bodyLen: 1.06, legLen: 1.06, headScale: 0.98, bodyRound: 0.94,
      palette: { body: '#25262b', belly: '#f7f5f0', ear: '#1e1f23', muzzle: '#f2efe9', paw: '#f5f2ec', nose: '#121214', collar: '#ff9f1c', accent: '#f5f2ec' },
      pattern: 'white_collar', volume: 0.62,
      gait: { tempo: 1.16, legAmp: 0.66, bounce: 0.024, tailAmp: 0.8, tailSpeed: 7.4, earFlop: 0.12 }
    }),
    def({
      id: 'beagle', name: '비글', nameEn: 'Beagle', icon: '🐕', sizeClass: 'medium', scale: 0.9,
      desc: '삼색 털과 큰 처진 귀, 낙천적인 비글',
      earType: 'long_wavy', tailType: 'saber',
      snout: { len: 0.9, width: 0.76 }, bodyLen: 1.04, legLen: 0.94, headScale: 1.0, bodyRound: 0.98,
      palette: { body: '#f3ead8', belly: '#ffffff', ear: '#9c6a3a', muzzle: '#f6efe1', paw: '#f4ecdb', nose: '#231d1a', collar: '#2f9e8f', accent: '#c98a4b' },
      pattern: 'saddle', volume: 0.34,
      gait: { tempo: 1.22, legAmp: 0.64, bounce: 0.022, tailAmp: 0.78, tailSpeed: 8.0, earFlop: 0.24 }
    }),
    def({
      id: 'french_bulldog', name: '프렌치불독', nameEn: 'French Bulldog', icon: '🐶', sizeClass: 'small', scale: 0.78,
      desc: '박쥐 귀와 납작한 코, 듬직한 프렌치불독',
      earType: 'bat', tailType: 'bob',
      snout: { len: 0.26, width: 0.92 }, bodyLen: 1.0, legLen: 0.72, headScale: 1.08, bodyRound: 1.08,
      palette: { body: '#c9a57a', belly: '#ead7bb', ear: '#b18f66', muzzle: '#4a403b', paw: '#c9a57a', nose: '#1d1817', collar: '#d9534f', accent: '#e8d5b9' },
      pattern: 'black_mask', volume: 0.14,
      gait: { tempo: 1.18, legAmp: 0.52, bounce: 0.016, tailAmp: 0.35, tailSpeed: 7.4, earFlop: 0.02 }
    }),
    def({
      id: 'spitz', name: '스피츠', nameEn: 'Spitz', icon: '❄️', sizeClass: 'medium', scale: 0.78,
      desc: '새하얀 복슬 털과 말린 꼬리, 영리한 스피츠',
      earType: 'point', tailType: 'curl',
      snout: { len: 0.72, width: 0.58 }, bodyLen: 1.0, legLen: 0.96, headScale: 1.0, bodyRound: 1.02,
      palette: { body: '#faf8f2', belly: '#ffffff', ear: '#eeeae0', muzzle: '#f6f3ec', paw: '#faf8f2', nose: '#231f1d', collar: '#e07a5f', accent: '#ece7db' },
      pattern: 'none', volume: 0.9,
      gait: { tempo: 1.34, legAmp: 0.6, bounce: 0.026, tailAmp: 0.66, tailSpeed: 8.4, earFlop: 0.05 }
    }),
    def({
      id: 'jindo', name: '진돗개', nameEn: 'Jindo', icon: '🐕', sizeClass: 'large', scale: 1.1,
      desc: '충직하고 용맹한 한국 토종견, 진돗개',
      earType: 'point', tailType: 'curl',
      snout: { len: 0.94, width: 0.7 }, bodyLen: 1.04, legLen: 1.04, headScale: 1.0, bodyRound: 0.96,
      palette: { body: '#e6c98f', belly: '#fbf1dc', ear: '#d2b47c', muzzle: '#f4e6ca', paw: '#ecd5a7', nose: '#211b18', collar: '#3b6fb5', accent: '#f7ead0' },
      pattern: 'cream_cheeks', volume: 0.48,
      gait: { tempo: 1.08, legAmp: 0.62, bounce: 0.022, tailAmp: 0.52, tailSpeed: 6.8, earFlop: 0.05 }
    }),
    def({
      id: 'maltipoo', name: '말티푸', nameEn: 'Maltipoo', icon: '🧸', sizeClass: 'toy', scale: 0.66,
      desc: '말티즈와 푸들의 사랑스러운 만남, 말티푸',
      earType: 'long_wavy', tailType: 'plume',
      snout: { len: 0.68, width: 0.6 }, bodyLen: 1.0, legLen: 0.98, headScale: 1.02, bodyRound: 1.0,
      palette: { body: '#f2e0c4', belly: '#fdf6ea', ear: '#e6cda9', muzzle: '#f7ead4', paw: '#f2e0c4', nose: '#26201d', collar: '#c98bd9', accent: '#ecd6b5' },
      pattern: 'none', volume: 0.96,
      gait: { tempo: 1.3, legAmp: 0.58, bounce: 0.022, tailAmp: 0.7, tailSpeed: 7.6, earFlop: 0.16 }
    }),
    def({
      id: 'cocker_spaniel', name: '코카스파니엘', nameEn: 'Cocker Spaniel', icon: '🐶', sizeClass: 'small', scale: 0.86,
      desc: '긴 물결 귀와 부드러운 골드 털, 다정한 코커',
      earType: 'long_wavy', tailType: 'bob',
      snout: { len: 0.84, width: 0.72 }, bodyLen: 1.04, legLen: 0.94, headScale: 1.0, bodyRound: 1.0,
      palette: { body: '#c98b45', belly: '#f0d7ae', ear: '#b07435', muzzle: '#e7c690', paw: '#c98b45', nose: '#221c19', collar: '#4f8fd6', accent: '#eed2a4' },
      pattern: 'none', volume: 0.84,
      gait: { tempo: 1.2, legAmp: 0.6, bounce: 0.022, tailAmp: 0.56, tailSpeed: 7.4, earFlop: 0.26 }
    })
  ];

  var ALIASES = { golden: 'golden_retriever', bichon: 'bichon_frise', bichon_frise: 'bichon_frise', corgi: 'welsh_corgi', yorkie: 'yorkshire_terrier', jindo_dog: 'jindo', prussian_spitz: 'spitz', toy_poodle: 'poodle', husky: 'spitz', siberian_husky: 'spitz' };
  // 외부(확정본 v7_korean_breeds_20.json) ear_type / tail_type 문자열 → 내부 타입 별칭
  var EAR_ALIAS = { erect: 'point', prick: 'point', prick_ear: 'point', semi_prick: 'fold', semi_pricked: 'fold', folded: 'drop', long_drop: 'long_wavy', drop_long: 'long_wavy', long: 'floppy', button: 'tiny', small: 'tiny', bat_ear: 'bat', rose_ear: 'rose', round_ear: 'round', hanging: 'floppy' };
  var TAIL_ALIAS = { stub: 'bob', docked: 'bob', short: 'bob', otter: 'whip', taper: 'whip', sickle: 'saber', upright: 'saber', long_tail: 'long', curled: 'curl', fan: 'plume', flagged: 'feather' };
  var MAX_FLOOR = 4;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
  function deepMerge(dst, src) {
    if (!isObj(src)) return dst;
    for (var k in src) {
      if (!Object.prototype.hasOwnProperty.call(src, k)) continue;
      if (src[k] === undefined) continue;
      if (isObj(src[k]) && isObj(dst[k])) deepMerge(dst[k], src[k]);
      else dst[k] = src[k];
    }
    return dst;
  }

  function byId(id) {
    var nid = normalizeId(id);
    for (var i = 0; i < BREEDS.length; i++) if (BREEDS[i].id === nid) return BREEDS[i];
    return null;
  }
  function normalizeId(id) {
    var s = String(id == null ? '' : id).trim();
    if (ALIASES[s]) return ALIASES[s];
    return s;
  }
  function ids() { return BREEDS.map(function (b) { return b.id; }); }
  function list() { return BREEDS.slice(); }
  function get(id) { return byId(id); }
  function findBreed(id) { return byId(id); }
  function gaitFor(id) { var b = byId(id) || BREEDS[0]; return clone(b.gait); }

  /* 외부 JSON(v7_korean_breeds_20.json)의 다양한 키 이름을 내부 스키마로 매핑 */
  function mapExternal(inc) {
    if (!isObj(inc)) return null;
    var out = {};
    if (inc.name_ko != null && inc.name == null) out.name = inc.name_ko;
    if (inc.name_en != null && inc.nameEn == null) out.nameEn = inc.name_en;
    if (inc.size_class != null && inc.sizeClass == null) out.sizeClass = inc.size_class;
    if (inc.ear_type != null && inc.earType == null) out.earType = inc.ear_type;
    if (inc.tail_type != null && inc.tailType == null) out.tailType = inc.tail_type;
    if (inc.snout_len != null) { out.snout = out.snout || {}; out.snout.len = inc.snout_len; }
    if (inc.snout_width != null) { out.snout = out.snout || {}; out.snout.width = inc.snout_width; }
    if (inc.fluff != null && inc.volume == null) out.volume = inc.fluff;
    if (inc.fluff_volume != null && inc.volume == null) out.volume = inc.fluff_volume;
    if (inc.gait_tempo != null) { out.gait = out.gait || {}; out.gait.tempo = inc.gait_tempo; }
    if (inc.bounce != null) { out.gait = out.gait || {}; out.gait.bounce = inc.bounce; }
    if (inc.scale != null && inc.scale_ratio != null) out.scale = inc.scale_ratio;
    /* 확정본 v7_korean_breeds_20.json: model_3d_params{ coat_colors, coat_pattern, ear_type, tail_type, muzzle_length, leg_ratio, body_scale, fluffiness } 경량 매핑 */
    if (isObj(inc.model_3d_params)) {
      var mp = inc.model_3d_params;
      if (mp.ear_type && out.earType == null) out.earType = mp.ear_type;
      if (mp.tail_type && out.tailType == null) out.tailType = mp.tail_type;
      if (mp.coat_pattern && out.pattern == null) out.pattern = mp.coat_pattern;
      if (mp.fluffiness != null && out.volume == null) out.volume = mp.fluffiness;
      if (mp.body_scale != null && out.scale == null) out.scale = mp.body_scale;
      if (mp.leg_ratio != null && out.legLen == null) out.legLen = Math.max(0.5, Math.min(1.2, mp.leg_ratio / 0.55));
      if (mp.muzzle_length != null) { out.snout = out.snout || {}; if (out.snout.len == null) out.snout.len = Math.max(0.2, Math.min(1.2, mp.muzzle_length / 0.13)); }
      if (isObj(mp.coat_colors)) {
        var cc = mp.coat_colors; out.palette = out.palette || {};
        var pm = { primary: 'body', secondary: 'accent', accent: 'ear', belly: 'belly', nose: 'nose', paw: 'paw', muzzle: 'muzzle', eye: null };
        for (var pk in pm) if (pm[pk] && cc[pk] && out.palette[pm[pk]] == null) out.palette[pm[pk]] = cc[pk];
      }
    }
    var keys = ['id', 'name', 'nameEn', 'icon', 'sizeClass', 'scale', 'desc', 'earType', 'tailType', 'snout', 'bodyLen', 'legLen', 'headScale', 'bodyRound', 'palette', 'pattern', 'volume', 'gait'];
    for (var i = 0; i < keys.length; i++) { var k = keys[i]; if (inc[k] !== undefined) out[k] = inc[k]; }
    if (inc.colors && isObj(inc.colors)) { out.palette = out.palette || {}; deepMerge(out.palette, inc.colors); }
    // 타입 별칭 정규화 (point/drop/bat/round/fold/rose/tiny/floppy/long_wavy · curl/plume/pom/bob/long/saber/feather/whip)
    if (out.earType && EAR_ALIAS[out.earType]) out.earType = EAR_ALIAS[out.earType];
    if (out.tailType && TAIL_ALIAS[out.tailType]) out.tailType = TAIL_ALIAS[out.tailType];
    var EAR_OK = ['drop', 'floppy', 'long_wavy', 'point', 'bat', 'round', 'fold', 'rose', 'tiny'];
    var TAIL_OK = ['curl', 'plume', 'pom', 'bob', 'long', 'saber', 'feather', 'whip'];
    if (out.earType && EAR_OK.indexOf(out.earType) < 0) delete out.earType;
    if (out.tailType && TAIL_OK.indexOf(out.tailType) < 0) delete out.tailType;
    return out;
  }

  /* 견종 데이터 오버라이드 훅: 같은 id의 기존 견종에 필드를 병합한다(새 브랜드/임의 견종 추가 없음) */
  function mergeBreedData(data) {
    if (!data) return BREEDS.slice();
    var arr = Array.isArray(data) ? data : (Array.isArray(data.breeds) ? data.breeds : (isObj(data.breeds) ? Object.keys(data.breeds).map(function (k) { var o = clone(data.breeds[k]); if (!o.id) o.id = k; return o; }) : null));
    if (!arr) return BREEDS.slice();
    var applied = 0;
    for (var i = 0; i < arr.length; i++) {
      var inc = mapExternal(arr[i]);
      if (!inc || !inc.id) continue;
      var base = byId(inc.id);
      if (!base) continue;
      deepMerge(base, inc);
      applied++;
    }
    syncCatalog();
    return { applied: applied, breeds: BREEDS.length };
  }

  /* 카탈로그(window.V6_CATALOG_DATA.breeds)를 20종으로 동기화 — v6_state/v6_ui가 자동으로 20종을 읽는다 */
  function syncCatalog() {
    var cat = root.V6_CATALOG_DATA;
    if (!cat) return false;
    cat.breeds = BREEDS.map(function (b) {
      return {
        id: b.id, name: b.name, nameEn: b.nameEn, icon: b.icon, desc: b.desc, sizeClass: b.sizeClass,
        model: {
          s: b.scale, body: b.palette.body, belly: b.palette.belly, ear: b.palette.ear, collar: b.palette.collar,
          earType: b.earType, tailType: b.tailType, snout: Math.round((0.05 + 0.06 * b.snout.len) * 1000) / 1000, fluff: b.volume
        },
        v7: { earType: b.earType, tailType: b.tailType, snout: clone(b.snout), pattern: b.pattern, volume: b.volume, gait: clone(b.gait), palette: clone(b.palette), scale: b.scale, sizeClass: b.sizeClass, bodyLen: b.bodyLen, legLen: b.legLen, headScale: b.headScale, bodyRound: b.bodyRound }
      };
    });
    return true;
  }
  function applyOverride() {
    if (root.V7_BREEDS_OVERRIDE) return mergeBreedData(root.V7_BREEDS_OVERRIDE);
    return { applied: 0, breeds: BREEDS.length };
  }

  /* ==========================================================================
   * 프로시저럴 3D 모델 생성기 (Three.js r159) — 타요버스풍 3D 카툰
   *  · 둥근 캡슐/구 비율(큰 머리·짧은 다리·둥근 코/귀)
   *  · MeshToonMaterial + 3단 DataTexture 그라데이션(NearestFilter) 툰 쉐이딩
   *    (광택이 필요한 코·목걸이·금속 태그·눈은 MeshStandardMaterial)
   *  · 얇은 외곽선(BackSide, #3D2E25, 1.04~1.05배) — 몸통·머리에만 적용해 부하 최소화
   *  · 큰 만화 눈: 검은 동공 + 흰 하이라이트 점 2개(큰 점·작은 점)
   * ========================================================================== */
  var OUTLINE_COLOR = '#3D2E25';
  var _toonGrad = null;
  function makeToonGradient(THREE) {
    if (_toonGrad && _toonGrad.three === THREE) return _toonGrad.tex;
    var data = new Uint8Array([96, 176, 255]); // 3단 명암(어두움·중간·밝음)
    var tex = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
    tex.minFilter = THREE.NearestFilter; tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
    _toonGrad = { three: THREE, tex: tex };
    return tex;
  }
  function makeKit(THREE) {
    var grad = makeToonGradient(THREE);
    return {
      THREE: THREE, gradient: grad,
      toon: function (hex, o) {
        return new THREE.MeshToonMaterial(Object.assign({ color: new THREE.Color(hex), gradientMap: grad }, o || {}));
      },
      std: function (hex, o) {
        return new THREE.MeshStandardMaterial(Object.assign({ color: new THREE.Color(hex), roughness: 0.86, metalness: 0.02 }, o || {}));
      },
      smooth: function (hex, o) {
        return new THREE.MeshStandardMaterial(Object.assign({ color: new THREE.Color(hex), roughness: 0.32, metalness: 0.08 }, o || {}));
      },
      outline: function () {
        return new THREE.MeshBasicMaterial({ color: new THREE.Color(OUTLINE_COLOR), side: THREE.BackSide });
      }
    };
  }

  function loadDogModel(breedId, opts) {
    opts = opts || {};
    var THREE = opts.THREE || root.THREE;
    var reg = root.V7_MODELS && root.V7_MODELS.dog;
    if (reg) {
      var ext = reg[normalizeId(breedId)] || reg[breedId];
      if (typeof ext === 'function') ext = ext(opts);
      if (ext && ext.isObject3D) {
        var b0 = byId(breedId) || BREEDS[0];
        var ua = ext.userData && ext.userData.v7api;
        return {
          id: b0.id, breed: b0, group: ext, external: true, glb: !!ua,
          size: (ua && ua.size) ? { height: ua.size.height, length: ua.size.length, scale: b0.scale } : { height: 0.5, length: 0.8, scale: b0.scale },
          collarWorldLocal: (ua && ua.collarWorldLocal) ? ua.collarWorldLocal : [0, 0.34, -0.25],
          eyeHighlights: [], legs: [], earPivots: [], tailPiv: new THREE.Group(), bodyG: new THREE.Group(), head: new THREE.Group(),
          gait: clone(b0.gait),
          glbApi: ua || null,
          update: function (dt, S, phase, amp) { if (ua && ua.update) ua.update(dt, S, phase, amp); }
        };
      }
    }
    return buildDog(breedId, opts);
  }

  function buildDog(breedId, opts) {
    opts = opts || {};
    var THREE = opts.THREE || root.THREE;
    if (!THREE) throw new Error('V7_BREEDS_20.buildDog: THREE is required');
    var b = byId(breedId) || byId(opts.fallback) || BREEDS[0];
    var s = b.scale * (opts.scaleMul || 1);
    var kit = makeKit(THREE);
    var pal = b.palette, g = b.gait;
    var gGroup = new THREE.Group();
    gGroup.name = 'v7-dog-' + b.id;
    gGroup.userData = { v7breed: b.id, earType: b.earType, tailType: b.tailType, pattern: b.pattern, part: 'root', toon: true };

    var mBody = kit.toon(pal.body);
    var mBelly = kit.toon(pal.belly);
    var mEar = kit.toon(pal.ear);
    var mMuzzle = kit.toon(pal.muzzle || pal.belly);
    var mPaw = kit.toon(pal.paw || pal.belly);
    var mAccent = kit.toon(pal.accent || pal.belly);
    var mPatternDark = kit.toon('#25262b');
    var mOutline = kit.outline();
    var mDark = kit.std(pal.nose || '#201b19', { roughness: 0.22, metalness: 0.1 });
    var mCollar = kit.std(pal.collar || DEFAULT_COLLAR, { roughness: 0.44, metalness: 0.2 });
    var mGold = kit.std('#e7b93c', { roughness: 0.26, metalness: 0.78 });
    var mWhite = kit.std('#ffffff', { roughness: 0.3, metalness: 0.0 });
    var mEyeShine = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff') });
    var mPink = kit.toon('#f2a7b3');

    function add(parent, geo, mat, x, y, z, sx, sy, sz, rx, ry, rz) {
      var m = new THREE.Mesh(geo, mat);
      m.position.set(x || 0, y || 0, z || 0);
      if (sx !== undefined) m.scale.set(sx, sy === undefined ? sx : sy, sz === undefined ? sx : sz);
      if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
      parent.add(m);
      return m;
    }

    /* ---- 비율 ---- */
    var bodyR = 0.125 * s * b.bodyRound;
    var bodyLenC = 0.30 * s * b.bodyLen;
    var hipY = 0.225 * s * b.legLen;
    var bodyY = hipY + bodyR * 0.95;
    var legR = 0.037 * s * (b.legLen < 0.7 ? 1.06 : 1);
    var headR = 0.095 * s * b.headScale;

    var bodyG = new THREE.Group(); bodyG.name = 'body'; bodyG.userData.part = 'body'; gGroup.add(bodyG);
    // 몸통 (캡슐, 옆으로 눕힘) + 얇은 카툰 외곽선(1.045배, BackSide #3D2E25)
    var bodyOutline = add(bodyG, new THREE.CapsuleGeometry(bodyR, bodyLenC, 5, 16), mOutline, 0, bodyY, 0, 1.045, 1.045, 1.045, Math.PI / 2, 0, 0);
    bodyOutline.name = 'outline-body'; bodyOutline.userData = { part: 'outline' };
    add(bodyG, new THREE.CapsuleGeometry(bodyR, bodyLenC, 5, 16), mBody, 0, bodyY, 0, 1, 1, 1, Math.PI / 2, 0, 0);
    // 배 (아래 라운드)
    add(bodyG, new THREE.SphereGeometry(bodyR * 0.92, 14, 10), mBelly, 0, bodyY - bodyR * 0.28, -bodyLenC * 0.5 - bodyR * 0.42, 0.92, 0.86, 0.85);
    add(bodyG, new THREE.SphereGeometry(bodyR * 0.72, 14, 10), mBelly, 0, bodyY - bodyR * 0.5, 0, 0.82, 0.62, Math.max(1.15, 1.55 * b.bodyLen));
    // 가슴 복슬/앞가슴
    if (b.volume > 0.3) add(bodyG, new THREE.SphereGeometry(bodyR * (0.72 + 0.24 * b.volume), 14, 10), b.pattern === 'white_collar' ? mBelly : mAccent, 0, bodyY - bodyR * 0.02, -bodyLenC * 0.5 - bodyR * 0.66, 0.92, 0.96, 0.8);

    /* ---- 무늬/볼륨 ---- */
    if (b.pattern === 'saddle') {
      // 등 어두운 안장 무늬(비글)
      add(bodyG, new THREE.CapsuleGeometry(bodyR * 0.7, bodyLenC * 0.66, 4, 12), mPatternDark, 0, bodyY + bodyR * 0.42, 0.01 * s, 1.02, 0.62, 0.86, Math.PI / 2, 0, 0);
      add(bodyG, new THREE.SphereGeometry(bodyR * 0.5, 10, 8), mPatternDark, 0, bodyY + bodyR * 0.5, bodyLenC * 0.38, 0.9, 0.6, 0.7);
    }
    if (b.pattern === 'brindle') {
      for (var bi = -1; bi <= 1; bi++) add(bodyG, new THREE.CapsuleGeometry(bodyR * 0.12, bodyLenC * 0.62, 3, 6), mEar, bi * bodyR * 0.52, bodyY + bodyR * 0.62, 0, 1, 0.45, 1, Math.PI / 2, 0, 0.25 * bi);
    }
    if (b.volume > 0.55) {
      // 넥 러프(복슬 갈기)
      var ruffN = b.volume > 0.85 ? 7 : 5;
      for (var ri = 0; ri < ruffN; ri++) {
        var ang = (ri / ruffN) * Math.PI * 2;
        add(bodyG, new THREE.SphereGeometry(bodyR * (0.36 + 0.16 * b.volume), 10, 8), mAccent,
          Math.cos(ang) * bodyR * 0.8, bodyY + bodyR * 0.52 + Math.sin(ang) * bodyR * 0.36, -bodyLenC * 0.42 - bodyR * 0.28,
          1, 1, 0.95);
      }
    }

    /* ---- 목 / 목걸이 ---- */
    var headZ = -(bodyLenC / 2 + bodyR * 0.55 + headR * 0.52);
    var headY = bodyY + bodyR * 0.52 + headR * 0.34;
    add(bodyG, new THREE.CapsuleGeometry(headR * 0.62, headR * 0.55, 4, 10), mBody, 0, bodyY + bodyR * 0.16, -bodyLenC / 2 - bodyR * 0.28, 1, 1, 1, 0.55, 0, 0);
    var collarZ = headZ + headR * 0.92, collarY = headY - headR * 0.82;
    var collar = add(bodyG, new THREE.TorusGeometry(headR * 0.86, headR * 0.17, 7, 16), mCollar, 0, collarY, collarZ, 1, 1, 1, Math.PI / 2 - 0.22, 0, 0);
    add(bodyG, new THREE.SphereGeometry(headR * 0.19, 8, 6), mGold, 0, collarY - headR * 0.82, collarZ - 0.01, 0.9, 1.1, 0.5);

    /* ---- 머리 ---- */
    var head = new THREE.Group(); head.position.set(0, headY, headZ); head.userData.part = 'head'; bodyG.add(head);
    var headOutline = add(head, new THREE.SphereGeometry(headR, 16, 12), mOutline, 0, 0, 0, 1.045, 0.985, 1.065);
    headOutline.name = 'outline-head'; headOutline.userData = { part: 'outline' };
    add(head, new THREE.SphereGeometry(headR, 16, 12), mBody, 0, 0, 0, 1.0, 0.94, 1.02);
    if (b.volume > 0.62) {
      // 볼 털
      add(head, new THREE.SphereGeometry(headR * 0.46, 10, 8), mAccent, -headR * 0.72, -headR * 0.18, -headR * 0.12, 0.9, 0.9, 0.9);
      add(head, new THREE.SphereGeometry(headR * 0.46, 10, 8), mAccent, headR * 0.72, -headR * 0.18, -headR * 0.12, 0.9, 0.9, 0.9);
      // 앞머리 복슬
      add(head, new THREE.SphereGeometry(headR * 0.5, 10, 8), mAccent, 0, headR * 0.78, headR * 0.02, 1.02, 0.74, 0.96);
    }
    if (b.pattern === 'split_face' || b.pattern === 'white_collar') {
      // 이마 흰 줄무늬
      add(head, new THREE.SphereGeometry(headR * 0.24, 10, 8), mBelly, 0, headR * 0.42, -headR * 0.82, 0.62, 1.35, 0.5);
    }
    if (b.pattern === 'patches') {
      add(head, new THREE.SphereGeometry(headR * 0.36, 10, 8), mAccent, -headR * 0.42, headR * 0.2, -headR * 0.62, 0.9, 0.9, 0.55);
    }

    // 주둥이(캡슐) + 코 + 입
    var sn = (0.05 + 0.075 * b.snout.len) * s * b.headScale;
    var muzzleR = headR * 0.42 * b.snout.width;
    var muzzleZ = -(headR * 0.78 + sn * 0.48);
    var muzzleMat = (b.pattern === 'black_mask') ? mDark : (b.pattern === 'cream_cheeks' || b.pattern === 'tan_points' ? mMuzzle : (b.snout.len < 0.5 ? mMuzzle : mBody));
    add(head, new THREE.CapsuleGeometry(muzzleR, Math.max(0.01, sn * 0.72), 4, 10), muzzleMat, 0, -headR * 0.2, muzzleZ, 1, 0.86, 1, Math.PI / 2, 0, 0);
    add(head, new THREE.SphereGeometry(muzzleR * 0.92, 10, 8), muzzleMat, 0, -headR * 0.16, -(headR * 0.78 + sn * 0.36), 1.0, 0.84, 0.9);
    // 코
    add(head, new THREE.SphereGeometry(headR * 0.21 * (0.86 + 0.2 * b.snout.width), 10, 8), mDark, 0, -headR * 0.12, -(headR * 0.78 + sn + muzzleR * 0.18), 1.08, 0.86, 0.86);
    // 입 라인(작은 어두운 캡슐)
    add(head, new THREE.CapsuleGeometry(headR * 0.035, headR * 0.26 * b.snout.width, 2, 6), mDark, 0, -headR * 0.34, muzzleZ - sn * 0.22, 1, 1, 0.5, 0, 0, Math.PI / 2);
    if (b.snout.len < 0.5) {
      // 납작 주둥이 주름(시츄·불독)
      add(head, new THREE.CapsuleGeometry(headR * 0.04, headR * 0.5 * b.snout.width, 2, 6), mDark, 0, -headR * 0.06, muzzleZ - sn * 0.4, 1, 1, 0.5, 0, 0, Math.PI / 2);
    }

    // 큰 만화 눈: 흰자 + 동공 + 흰 하이라이트 점 2개(큰 점·작은 점)
    var eyeR = headR * 0.22;
    var eyeHighlights = [];
    for (var sd = -1; sd <= 1; sd += 2) {
      var ex = sd * headR * 0.42, ey = headR * 0.14, ez = -headR * 0.79;
      add(head, new THREE.SphereGeometry(eyeR * 1.08, 12, 10), mWhite, ex, ey, ez + eyeR * 0.1, 1, 1, 0.62);
      add(head, new THREE.SphereGeometry(eyeR, 12, 10), kit.std(b.id === 'shiba' || b.id === 'jindo' ? '#3a2415' : '#241a14', { roughness: 0.15, metalness: 0.05 }), ex, ey, ez - eyeR * 0.12, 1, 1, 0.72);
      add(head, new THREE.SphereGeometry(eyeR * 0.62, 10, 8), mDark, ex, ey, ez - eyeR * 0.42, 1, 1, 0.6);
      // 흰 스페큘러 캐치라이트(큰 점) — 좌상단 광점
      var hl = add(head, new THREE.SphereGeometry(eyeR * 0.42, 8, 6), mEyeShine, ex - sd * eyeR * 0.26, ey + eyeR * 0.34, ez - eyeR * 0.86, 1, 1, 0.7);
      hl.name = 'eye-catchlight'; hl.userData.part = 'eye-catchlight';
      eyeHighlights.push(hl);
      // 흰 스페큘러 캐치라이트(작은 점)
      var hl2 = add(head, new THREE.SphereGeometry(eyeR * 0.2, 6, 5), mEyeShine, ex + sd * eyeR * 0.3, ey - eyeR * 0.24, ez - eyeR * 0.86, 1, 1, 0.7);
      hl2.name = 'eye-catchlight-small'; hl2.userData.part = 'eye-catchlight';
      eyeHighlights.push(hl2);
      // 눈썹 점(시바·진돗개 계열 크림 반점)
      if (b.pattern === 'cream_cheeks' || b.pattern === 'tan_points') {
        add(head, new THREE.SphereGeometry(headR * 0.12, 8, 6), b.pattern === 'tan_points' ? mMuzzle : mBelly, ex, ey + eyeR * 1.9, ez + eyeR * 0.1, 1.1, 0.8, 0.5);
      }
      // 볼 크림 패치
      if (b.pattern === 'cream_cheeks') add(head, new THREE.SphereGeometry(headR * 0.36, 10, 8), mBelly, sd * headR * 0.58, -headR * 0.2, -headR * 0.42, 0.9, 0.86, 0.72);
    }

    /* ---- 귀 (타입별) ---- */
    var earPivots = [];
    function makeEar(sd) {
      var piv = new THREE.Group();
      piv.position.set(sd * headR * 0.6, headR * 0.62, headR * 0.04);
      piv.userData.part = 'ear';
      head.add(piv);
      var et = b.earType;
      if (et === 'point') {
        var eh = headR * (1.02 + 0.1 * b.volume);
        var c = add(piv, new THREE.ConeGeometry(headR * 0.4, eh, 4), mEar, sd * headR * 0.12, eh * 0.42, 0, 1, 1, 0.78, 0, Math.PI / 4, -sd * 0.24);
        add(piv, new THREE.ConeGeometry(headR * 0.22, eh * 0.62, 4), mPink, sd * headR * 0.12, eh * 0.38, -headR * 0.07, 1, 1, 0.5, 0, Math.PI / 4, -sd * 0.24);
      } else if (et === 'bat') {
        var bh = headR * (1.0 + 0.12 * (b.id === 'french_bulldog' ? 1 : 0.4));
        add(piv, new THREE.ConeGeometry(headR * 0.52, bh, 7), mEar, sd * headR * 0.2, bh * 0.4, 0, 1.0, 1, 0.42, 0, Math.PI / 7, -sd * 0.34);
        add(piv, new THREE.ConeGeometry(headR * 0.3, bh * 0.66, 7), mPink, sd * headR * 0.2, bh * 0.38, -headR * 0.05, 1.0, 1, 0.36, 0, Math.PI / 7, -sd * 0.34);
      } else if (et === 'round') {
        add(piv, new THREE.SphereGeometry(headR * 0.36, 12, 10), mEar, sd * headR * 0.12, headR * 0.16, 0, 0.92, 0.8, 0.68, 0, 0, -sd * 0.3);
      } else if (et === 'tiny') {
        add(piv, new THREE.SphereGeometry(headR * 0.3, 10, 8), mEar, sd * headR * 0.16, headR * 0.1, 0.02, 0.56, 0.86, 0.6, 0, 0, -sd * 0.35);
      } else if (et === 'drop') {
        add(piv, new THREE.SphereGeometry(headR * 0.4, 12, 10), mEar, sd * headR * 0.28, headR * 0.02, headR * 0.05, 0.66, 1.42, 0.9, 0.12, 0, -sd * 0.16);
      } else if (et === 'floppy') {
        add(piv, new THREE.SphereGeometry(headR * 0.44, 12, 10), mEar, sd * headR * 0.3, -headR * 0.12, headR * 0.08, 0.72, 1.95, 1.0, 0.14, 0, -sd * 0.14);
        add(piv, new THREE.SphereGeometry(headR * 0.3, 10, 8), mEar, sd * headR * 0.28, -headR * 1.0, headR * 0.12, 0.8, 0.9, 0.9);
      } else if (et === 'long_wavy') {
        // 긴 물결 귀: 3~4개 구를 물결지게 이어 붙임
        var segs = [[0.05, 0.42, 0.82], [-0.36, 0.40, 0.9], [-0.82, 0.36, 0.86], [-1.22, 0.3, 0.78]];
        for (var ei = 0; ei < segs.length; ei++) {
          var ss = segs[ei];
          add(piv, new THREE.SphereGeometry(headR * 0.4, 10, 8), mEar, sd * (headR * 0.3 + Math.sin(ei * 1.4) * headR * 0.06), headR * ss[0], headR * (0.06 + ei * 0.03), ss[2], ss[1], 0.86, -sd * (0.16 + ei * 0.02));
        }
      } else if (et === 'fold') {
        var fh = headR * 0.86;
        add(piv, new THREE.ConeGeometry(headR * 0.38, fh, 4), mEar, sd * headR * 0.12, fh * 0.34, 0, 1, 1, 0.78, 0, Math.PI / 4, -sd * 0.2);
        add(piv, new THREE.SphereGeometry(headR * 0.26, 10, 8), mEar, sd * headR * 0.34, fh * 0.62, -headR * 0.26, 1.15, 0.62, 0.9, 0.9, 0, -sd * 0.4);
      } else {
        // rose: 뒤로 접힌 작은 장미귀
        add(piv, new THREE.SphereGeometry(headR * 0.32, 10, 8), mEar, sd * headR * 0.2, headR * 0.06, headR * 0.18, 0.9, 0.62, 0.8, 0.5, 0, -sd * 0.3);
      }
      earPivots.push({ piv: piv, baseZ: piv.rotation.z, sd: sd });
    }
    makeEar(-1); makeEar(1);

    /* ---- 꼬리 (타입별) ---- */
    var tailPiv = new THREE.Group();
    tailPiv.position.set(0, bodyY + bodyR * 0.44, bodyLenC / 2 + bodyR * 0.56);
    tailPiv.userData.part = 'tail';
    bodyG.add(tailPiv);
    (function buildTail() {
      var tt = b.tailType;
      var fl = 0.75 + 0.5 * b.volume;
      if (tt === 'curl') {
        var tor = add(tailPiv, new THREE.TorusGeometry(0.078 * s, 0.032 * s, 7, 18, Math.PI * 1.55), mBody, 0, 0.058 * s, 0.04 * s, 1, 1, 1, 0.2, Math.PI / 2, Math.PI * 0.28);
        add(tailPiv, new THREE.SphereGeometry(bodyR * 0.34 * fl, 10, 8), mBody, 0, 0.03 * s, 0.03 * s, 1, 1, 1.2);
        if (b.volume > 0.5) add(tailPiv, new THREE.SphereGeometry(bodyR * 0.5 * fl, 10, 8), mAccent, 0, 0.06 * s, 0.01 * s, 0.9, 0.9, 0.9);
      } else if (tt === 'plume') {
        // 복슬 부채꼴: 줄기 + 위로 부채처럼 퍼지는 3~4개 복슬 구
        add(tailPiv, new THREE.CapsuleGeometry(0.032 * s, 0.07 * s, 4, 8), mBody, 0, 0.04 * s, 0.03 * s, 1, 1, 1, -0.9, 0, 0);
        var fans = [[0, 0.13, 0.05, 0.075], [0, 0.22, 0.10, 0.062], [0, 0.29, 0.14, 0.05], [0, 0.20, 0.02, 0.05]];
        for (var fi = 0; fi < fans.length; fi++) {
          var f = fans[fi];
          add(tailPiv, new THREE.SphereGeometry(f[3] * s * fl, 10, 8), fi === 0 ? mAccent : mEar, f[0] * s, f[1] * s, f[2] * s, 0.86, 1.12, 0.86);
        }
      } else if (tt === 'pom') {
        add(tailPiv, new THREE.CapsuleGeometry(0.03 * s, 0.1 * s, 4, 8), mBody, 0, 0.06 * s, 0.04 * s, 1, 1, 1, -0.8, 0, 0);
        add(tailPiv, new THREE.SphereGeometry(0.088 * s * fl, 12, 10), mEar, 0, 0.19 * s, 0.11 * s, 1, 1, 1);
      } else if (tt === 'bob') {
        add(tailPiv, new THREE.SphereGeometry(0.052 * s * fl, 10, 8), mBody, 0, 0.035 * s, 0.03 * s, 0.95, 0.95, 1.05);
      } else if (tt === 'long') {
        add(tailPiv, new THREE.CapsuleGeometry(0.034 * s, 0.2 * s, 4, 8), mBody, 0, -0.015 * s, 0.06 * s, 1, 1, 1, 1.15, 0, 0);
        add(tailPiv, new THREE.SphereGeometry(0.05 * s * fl, 10, 8), mEar, 0, -0.07 * s, 0.21 * s, 0.85, 0.85, 1.5);
      } else if (tt === 'saber') {
        add(tailPiv, new THREE.CapsuleGeometry(0.036 * s, 0.16 * s, 4, 8), mBody, 0, 0.08 * s, 0.05 * s, 1, 1, 1, -0.45, 0, 0);
        add(tailPiv, new THREE.SphereGeometry(0.048 * s, 8, 6), mEar, 0, 0.18 * s, 0.08 * s, 0.9, 0.9, 0.9);
      } else if (tt === 'feather') {
        add(tailPiv, new THREE.CapsuleGeometry(0.042 * s, 0.24 * s, 4, 8), mBody, 0, -0.02 * s, 0.1 * s, 1, 1, 1, 1.2, 0, 0);
        add(tailPiv, new THREE.SphereGeometry(0.062 * s * fl, 10, 8), mEar, 0, -0.09 * s, 0.29 * s, 0.86, 0.8, 1.8);
        add(tailPiv, new THREE.SphereGeometry(0.05 * s * fl, 10, 8), mAccent, 0, -0.05 * s, 0.34 * s, 0.8, 0.65, 1.55);
        add(tailPiv, new THREE.SphereGeometry(0.042 * s * fl, 8, 6), mEar, 0, -0.12 * s, 0.16 * s, 0.8, 0.72, 1.3);
      } else {
        // whip: 가늘고 긴 꼬리
        add(tailPiv, new THREE.CapsuleGeometry(0.028 * s, 0.3 * s, 4, 8), mBody, 0, -0.04 * s, 0.12 * s, 1, 1, 1, 1.28, 0, 0);
        add(tailPiv, new THREE.SphereGeometry(0.036 * s, 8, 6), mBody, 0, -0.1 * s, 0.28 * s, 0.85, 0.85, 1.5);
      }
    })();

    /* ---- 다리 4개 ---- */
    var legTotal = hipY;
    var legCylLen = Math.max(0.02, legTotal - legR * 1.7);
    var legs = [];
    var legDefs = [[-1, -1], [1, -1], [-1, 1], [1, 1]]; // [좌우, 앞뒤(-1 앞)]
    for (var li = 0; li < legDefs.length; li++) {
      var ls = legDefs[li][0], lf = legDefs[li][1];
      var piv = new THREE.Group();
      piv.position.set(ls * bodyR * 0.62, bodyY - bodyR * 0.34, lf * (bodyLenC / 2 + bodyR * 0.26));
      piv.userData.part = 'leg';
      gGroup.add(piv);
      add(piv, new THREE.CapsuleGeometry(legR, legCylLen, 4, 9), mBody, 0, -legTotal / 2, 0);
      // 발(둥근 발바닥)
      var pawMat = (b.pattern === 'tan_points' || b.pattern === 'socks') ? mPaw : (b.volume > 0.75 ? mBody : mBelly);
      add(piv, new THREE.SphereGeometry(legR * 1.24, 10, 8), pawMat, 0, -legTotal + legR * 0.5, -legR * 0.55, 1.06, 0.72, 1.5);
      if (b.volume > 0.62) add(piv, new THREE.SphereGeometry(legR * 1.46, 9, 7), mAccent, 0, -legTotal + legR * 2.4, 0, 1, 0.9, 1);
      legs.push({ piv: piv, phase: lf < 0 ? (ls < 0 ? 0 : Math.PI) : (ls < 0 ? Math.PI : 0) });
    }

    var size = {
      height: Math.round((headY + headR + (b.earType === 'point' || b.earType === 'bat' ? headR * 0.9 : 0)) * 1000) / 1000,
      length: Math.round((bodyLenC + 2 * bodyR) * 1.7 * 1000) / 1000, scale: s
    };

    var api = {
      id: b.id, breed: b, group: gGroup, size: size, t: 0, phase: 0,
      collarWorldLocal: [0, collarY, collarZ],
      metrics: { bodyR: bodyR, bodyLenC: bodyLenC, bodyY: bodyY, hipY: hipY, headR: headR, headY: headY, headZ: headZ, collarY: collarY, collarZ: collarZ, s: s, legR: legR },
      head: head, bodyG: bodyG, tailPiv: tailPiv, legs: legs, earPivots: earPivots,
      eyeHighlights: eyeHighlights, gait: clone(g),
      materials: { body: mBody, belly: mBelly, ear: mEar, muzzle: mMuzzle, paw: mPaw, accent: mAccent, collar: mCollar, nose: mDark, eyeShine: mEyeShine },
      parts: { head: head, body: bodyG, tail: tailPiv, legs: legs, ears: earPivots, eyeHighlights: eyeHighlights },
      /* 보행 애니메이션: 견종별 tempo·legAmp·bounce·tailAmp·tailSpeed·earFlop */
      update: function (dt, S, phase, amp) {
        dt = dt || 0; api.t += dt;
        var spd = Math.abs(S ? (S.speed != null ? S.speed : (S.vF != null ? S.vF : 0)) : 0);
        var a = Math.max(0, Math.min(1, amp == null ? 1 : amp));
        var gp = (phase != null ? phase : api.phase) * g.tempo;
        api.phase = (phase != null ? phase : api.phase + spd * dt);
        var moving = a > 0.02;
        // 꼬리 흔들림: 이동 시 빠르게, 정지 시 천천히 (강아지 상시 흔들기)
        var wagSpeed = g.tailSpeed * (moving ? (0.7 + Math.min(1.1, spd * 0.24)) : 0.34);
        tailPiv.rotation.y = Math.sin(api.t * wagSpeed) * g.tailAmp * (moving ? (0.5 + 0.5 * a) : 0.34);
        tailPiv.rotation.x = moving ? Math.sin(gp) * 0.05 * a : 0;
        // 몸통 바운스 + 대기 호흡
        bodyG.position.y = Math.abs(Math.sin(gp)) * g.bounce * s * a + Math.sin(api.t * 1.9) * 0.004 * s * (1 - a);
        bodyG.rotation.x = moving ? Math.sin(gp * 2) * 0.012 * a * g.bounce * 20 : 0;
        // 머리 끄덕임
        head.rotation.z = Math.sin(gp) * 0.045 * a;
        head.rotation.x = Math.sin(gp * 2) * 0.03 * a + Math.sin(api.t * 1.3) * 0.012 * (1 - a);
        // 귀 흔들림
        for (var i = 0; i < earPivots.length; i++) {
          var E = earPivots[i];
          E.piv.rotation.z = E.baseZ + Math.sin(gp * 2 + i) * g.earFlop * a + Math.sin(api.t * 2.2 + i) * 0.01;
        }
        // 네 다리 교대 보행
        for (var L = 0; L < legs.length; L++) {
          legs[L].piv.rotation.x = Math.sin(gp + legs[L].phase) * g.legAmp * a;
        }
        // 달리기 시 앞다리 살짝 들썩(바운스 보강)
        if (moving && spd > 4.2) bodyG.position.y += Math.abs(Math.sin(gp * 2)) * 0.012 * s;
      }
    };
    return api;
  }

  /* 로드 시: 카탈로그 동기화 + 오버라이드 적용 */
  if (root.V7_BREEDS_OVERRIDE) applyOverride();
  else syncCatalog();

  root.V7_BREEDS_20 = {
    BREEDS: BREEDS, DEFAULT_COLLAR: DEFAULT_COLLAR, OUTLINE_COLOR: OUTLINE_COLOR,
    list: list, get: get, findBreed: findBreed, normalizeId: normalizeId, ids: ids,
    specFor: function (id) { return byId(id); }, gaitFor: gaitFor,
    buildDog: buildDog, loadDogModel: loadDogModel, makeToonGradient: makeToonGradient,
    mergeBreedData: mergeBreedData, syncCatalog: syncCatalog, applyOverride: applyOverride,
    STATUS: 'v7-breeds-20'
  };
})(typeof window !== 'undefined' ? window : globalThis);
