/*!
 * V7NpcSystem v7.2.0 — 멍멍골목 v7.2 동네 주민 NPC · 인사하기 모듈
 * ---------------------------------------------------------------------------
 * - 브라우저 바로 실행 가능한 단일 IIFE (외부 의존 없음, 전역 THREE만 사용)
 * - 전역 인터페이스: window.V7NpcSystem
 * - 좌표계: Three.js Y-up, 미터(m), x=동, z=남, y=상 (v5/v7 월드와 동일)
 * - 동네 주민 NPC 3유형: child(어린이) / adult(어른) / dog_walker(강아지 산책객)
 * - 인도·공원·스쿨존·상가 waypoint 그래프 보행, 횡단보도(crosswalk)로만 차도 횡단
 * - NPC 간 분리 스티어링, 팔다리 스윙·강아지 트로트/꼬리 흔들기/목줄, 말풍선, 인사하기
 * - 외부 대사 팩: window.V7_NPC_GREETINGS (또는 setGreetingPack)
 *
 * 사용 예:
 *   <script src="three.min.js"></script>
 *   <script src="js/v7_npcs.js"></script>
 *   V7NpcSystem.init({ THREE, scene, getGroundHeight: (x, z) => 0 });
 *   function frame(dt, playerPos, elapsed) {
 *     V7NpcSystem.update(dt, playerPos, elapsed);
 *     if (greetPressed) { const res = V7NpcSystem.greetNearest(playerPos); }
 *   }
 */
(function (scope, factory) {
  'use strict';
  var api = factory(scope);
  if (typeof window !== 'undefined' && window) { window.V7NpcSystem = api; }
  if (scope && (typeof window === 'undefined' || scope !== window)) { scope.V7NpcSystem = api; }
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function (SCOPE) {
  'use strict';

  /* ========================================================================
   * 0. 상수 · 기본값
   * ===================================================================== */
  var VERSION = '7.2.0';
  var TAU = Math.PI * 2;

  var DEFAULTS = {
    count: 24,
    minCount: 18,
    maxCount: 28,
    greetRadius: 5.0,
    greetRadiusMin: 4.0,
    greetRadiusMax: 6.0,
    cooldownSeconds: 8.0,
    rewardMin: 3,
    rewardMax: 5,
    friendshipPerGreet: 1,
    popularityPerGreet: 1,
    separationRadius: 1.8,
    separationStrength: 3.6,
    hardSeparation: 0.72,
    hardSeparationBudget: 0.24,
    maxPathOffset: 1.1,
    turnRate: 8.0,
    arriveRadius: 0.25,
    seed: 20261229,
    bubbleHoldSeconds: 3.5,
    waveSeconds: 1.1,
    pauseSeconds: 0.95,
    feedbackSeconds: 1.15,
    minSpawnSpacing: 8.0,
    autoEdgeRange: 20.0,
    maxSimDt: 0.1,
    maxStep: 0.05
  };

  var NPC_TYPES = ['child', 'adult', 'dog_walker'];
  var TYPE_LABEL = { child: '어린이', adult: '어른', dog_walker: '강아지 산책객' };

  /* 유형별 구역(zone) 선호 가중치 — 다음 길 선택 확률에 사용 */
  var TYPE_ZONE_WEIGHTS = {
    child: { school: 6.0, sidewalk: 2.4, crosswalk: 1.6, shop: 0.35, park: 0.7, default: 1.0 },
    adult: { shop: 6.0, sidewalk: 3.0, crosswalk: 1.6, school: 0.6, park: 0.9, default: 1.0 },
    dog_walker: { park: 6.0, sidewalk: 3.0, crosswalk: 1.6, shop: 0.6, school: 0.6, default: 1.0 }
  };

  var ROAD_TYPES = {
    road: 1, roadway: 1, carriageway: 1, drive: 1, driveway: 1, lane: 1, street: 1,
    motorway: 1, highway: 1, arterial: 1, service: 1
  };
  var NON_WALK_TYPES = { water: 1, river: 1, rail: 1, railway: 1, fence: 1, wall: 1, building: 1 };

  var BUBBLE_COOLDOWN_TEXT = '잠시 후 또 봐요!';
  var BUBBLE_FONT = "'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', system-ui, sans-serif";

  /* ========================================================================
   * 1. 기본 제공 대사 팩(내장 폴백) — 한국어 짧은 구어체 · 존댓말
   * ===================================================================== */
  var BUILTIN_PACK = {
    lines: {
      child: [
        '안녕하세요! 오늘도 강아지랑 산책이에요?',
        '학교 끝나고 여기서 자주 봐요!',
        '강아지 이름이 뭐예요? 너무 귀여워요!',
        '스쿨존에서는 천천히 걸어요! 약속!',
        '같이 한 바퀴 걸어요!',
        '오늘 숙제 다 했어요! 칭찬해 주세요!',
        '횡단보도는 초록불일 때만 건너요!',
        '책가방에 간식 있어요. 강아지 간식은 없어요~'
      ],
      adult: [
        '안녕하세요, 좋은 하루 보내고 계세요?',
        '이쪽 길이 걷기 참 좋아요.',
        '강아지가 사람을 잘 따르네요!',
        '상가에 새 가게가 생겼더라고요.',
        '오늘 날씨에 산책하기 딱이에요.',
        '천천히 걸으셔도 괜찮아요, 시간은 충분해요.',
        '횡단보도가 가까워서 다니기 편해요.',
        '동네가 참 깨끗해졌어요.'
      ],
      dog_walker: [
        '어머, 강아지 너무 귀여워요! 몇 살이에요?',
        '저희도 공원 한 바퀴 도는 중이에요.',
        '목줄이 잘 되어 있네요, 멋져요!',
        '공원 산책로가 한적해서 좋아요.',
        '오늘은 냄새 맡을 게 많나 봐요!',
        '같이 걸으면 강아지들이 더 신나겠어요.',
        '횡단보도에서는 꼭 안고 건너요.',
        '산책 후에는 발 씻기는 필수예요!'
      ]
    },
    replies: {
      child: ['네! 또 만나요!', '다음에 같이 걸어요!', '감사합니다!', '네, 조심히 다녀올게요!'],
      adult: ['네, 반가웠어요!', '조심히 들어가세요!', '다음에 또 뵈어요.', '좋은 하루 되세요!'],
      dog_walker: ['네, 또 만나요! 멍멍!', '강아지도 반가워하네요!', '좋은 산책 되세요!', '다음에 같이 걸어요!']
    }
  };

  /* ========================================================================
   * 2. 기본 waypoint 그래프 (합성 동네 — 미터, x=동, z=남, 원점 = 동네 중심)
   *    · 북측/남측 인도: z = -8.5 / +8.5 (주 도로 차도 구간은 z -6..+6)
   *    · 횡단보도 3곳: x=-86, x=-30, x=+30 (n* <-> s*)
   *    · 북동: 중산초 정문·스쿨존 루프 / 북서: 공원 산책로 루프 / 남측: 상가 블록
   *    · n_w4 <-> s_w4 의 'roadway' 링크는 필터에서 제외됨(무단횡단 금지 예시)
   * ===================================================================== */
  var DEFAULT_WAYPOINTS = [
    /* 북측 인도 */
    { id: 'n_w1', x: -86, z: -8.5, zone: 'sidewalk' },
    { id: 'n_w2', x: -58, z: -8.5, zone: 'sidewalk' },
    { id: 'n_w3', x: -30, z: -8.5, zone: 'sidewalk' },
    { id: 'n_w4', x: -8, z: -8.5, zone: 'sidewalk' },
    { id: 'n_e1', x: 12, z: -8.5, zone: 'sidewalk' },
    { id: 'n_e2', x: 30, z: -8.5, zone: 'sidewalk' },
    { id: 'n_e3', x: 54, z: -8.5, zone: 'sidewalk' },
    { id: 'n_e4', x: 82, z: -8.5, zone: 'sidewalk' },
    /* 남측 인도 */
    { id: 's_w1', x: -86, z: 8.5, zone: 'sidewalk' },
    { id: 's_w2', x: -58, z: 8.5, zone: 'sidewalk' },
    { id: 's_w3', x: -30, z: 8.5, zone: 'sidewalk' },
    { id: 's_w4', x: -8, z: 8.5, zone: 'sidewalk' },
    { id: 's_e1', x: 12, z: 8.5, zone: 'sidewalk' },
    { id: 's_e2', x: 30, z: 8.5, zone: 'sidewalk' },
    { id: 's_e3', x: 54, z: 8.5, zone: 'sidewalk' },
    { id: 's_e4', x: 82, z: 8.5, zone: 'sidewalk' },
    /* 중산초 정문 · 스쿨존 (북동) */
    { id: 'sch_approach', x: 30, z: -26, zone: 'sidewalk' },
    { id: 'sch_gate', x: 34, z: -42, zone: 'school' },
    { id: 'sch_1', x: 44, z: -52, zone: 'school' },
    { id: 'sch_2', x: 60, z: -54, zone: 'school' },
    { id: 'sch_3', x: 68, z: -40, zone: 'school' },
    { id: 'sch_4', x: 60, z: -26, zone: 'school' },
    { id: 'sch_5', x: 44, z: -20, zone: 'school' },
    /* 공원 산책로 (북서) */
    { id: 'park_entry', x: -30, z: -24, zone: 'sidewalk' },
    { id: 'park_1', x: -44, z: -30, zone: 'park' },
    { id: 'park_2', x: -62, z: -34, zone: 'park' },
    { id: 'park_3', x: -72, z: -48, zone: 'park' },
    { id: 'park_4', x: -58, z: -62, zone: 'park' },
    { id: 'park_5', x: -38, z: -58, zone: 'park' },
    { id: 'park_6', x: -26, z: -44, zone: 'park' },
    /* 상가 거리 (남측) */
    { id: 'shop_1', x: -30, z: 22, zone: 'shop' },
    { id: 'shop_2', x: -10, z: 22, zone: 'shop' },
    { id: 'shop_3', x: 10, z: 22, zone: 'shop' },
    { id: 'shop_4', x: 30, z: 22, zone: 'shop' }
  ];

  var DEFAULT_EDGES = [
    /* 북측 인도 체인 */
    { a: 'n_w1', b: 'n_w2', type: 'sidewalk', zone: 'sidewalk' },
    { a: 'n_w2', b: 'n_w3', type: 'sidewalk', zone: 'sidewalk' },
    { a: 'n_w3', b: 'n_w4', type: 'sidewalk', zone: 'sidewalk' },
    { a: 'n_w4', b: 'n_e1', type: 'sidewalk', zone: 'sidewalk' },
    { a: 'n_e1', b: 'n_e2', type: 'sidewalk', zone: 'sidewalk' },
    { a: 'n_e2', b: 'n_e3', type: 'sidewalk', zone: 'sidewalk' },
    { a: 'n_e3', b: 'n_e4', type: 'sidewalk', zone: 'sidewalk' },
    /* 남측 인도 체인 */
    { a: 's_w1', b: 's_w2', type: 'sidewalk', zone: 'sidewalk' },
    { a: 's_w2', b: 's_w3', type: 'sidewalk', zone: 'sidewalk' },
    { a: 's_w3', b: 's_w4', type: 'sidewalk', zone: 'sidewalk' },
    { a: 's_w4', b: 's_e1', type: 'sidewalk', zone: 'sidewalk' },
    { a: 's_e1', b: 's_e2', type: 'sidewalk', zone: 'sidewalk' },
    { a: 's_e2', b: 's_e3', type: 'sidewalk', zone: 'sidewalk' },
    { a: 's_e3', b: 's_e4', type: 'sidewalk', zone: 'sidewalk' },
    /* 횡단보도 3곳 — 차도를 건너는 유일한 허용 경로 */
    { a: 'n_w1', b: 's_w1', type: 'crosswalk', isCrosswalk: true, zone: 'crosswalk' },
    { a: 'n_w3', b: 's_w3', type: 'crosswalk', isCrosswalk: true, zone: 'crosswalk' },
    { a: 'n_e2', b: 's_e2', type: 'crosswalk', isCrosswalk: true, zone: 'crosswalk' },
    /* 중산초 정문 · 스쿨존 루프 */
    { a: 'n_e2', b: 'sch_approach', type: 'sidewalk', zone: 'sidewalk' },
    { a: 'sch_approach', b: 'sch_gate', type: 'school', zone: 'school' },
    { a: 'sch_gate', b: 'sch_1', type: 'school', zone: 'school' },
    { a: 'sch_1', b: 'sch_2', type: 'school', zone: 'school' },
    { a: 'sch_2', b: 'sch_3', type: 'school', zone: 'school' },
    { a: 'sch_3', b: 'sch_4', type: 'school', zone: 'school' },
    { a: 'sch_4', b: 'sch_5', type: 'school', zone: 'school' },
    { a: 'sch_5', b: 'sch_approach', type: 'school', zone: 'school' },
    { a: 'sch_5', b: 'n_e3', type: 'sidewalk', zone: 'sidewalk' },
    /* 공원 산책로 루프 */
    { a: 'n_w3', b: 'park_entry', type: 'sidewalk', zone: 'sidewalk' },
    { a: 'park_entry', b: 'park_1', type: 'park', zone: 'park' },
    { a: 'park_1', b: 'park_2', type: 'park', zone: 'park' },
    { a: 'park_2', b: 'park_3', type: 'park', zone: 'park' },
    { a: 'park_3', b: 'park_4', type: 'park', zone: 'park' },
    { a: 'park_4', b: 'park_5', type: 'park', zone: 'park' },
    { a: 'park_5', b: 'park_6', type: 'park', zone: 'park' },
    { a: 'park_6', b: 'park_entry', type: 'park', zone: 'park' },
    /* 상가 거리 블록 */
    { a: 's_w3', b: 'shop_1', type: 'shop', zone: 'shop' },
    { a: 'shop_1', b: 'shop_2', type: 'shop', zone: 'shop' },
    { a: 'shop_2', b: 'shop_3', type: 'shop', zone: 'shop' },
    { a: 'shop_3', b: 'shop_4', type: 'shop', zone: 'shop' },
    { a: 'shop_4', b: 's_e2', type: 'shop', zone: 'shop' },
    { a: 'shop_2', b: 's_w4', type: 'shop', zone: 'shop' },
    { a: 'shop_3', b: 's_e1', type: 'shop', zone: 'shop' },
    /* 무단횡단 금지 예시: 차도 직선 링크(필터에서 제외되어 보행에 사용되지 않음) */
    { a: 'n_w4', b: 's_w4', type: 'roadway', zone: 'road' }
  ];

  /* ========================================================================
   * 3. NPC 프로필 (모두 가상의 애칭 — 실제 인물 정보 없음)
   * ===================================================================== */
  var PROFILES = {
    child: [
      { name: '준우', height: 1.28, skin: '#f2c9a4', hair: '#2a2320', outfit: '#ff7a59', pants: '#3d5a80', backpack: '#ffd23f', speed: 1.32 },
      { name: '서아', height: 1.22, skin: '#f5d3b3', hair: '#3b2a1e', outfit: '#ffd23f', pants: '#4a4e69', backpack: '#ff5d73', ponytail: true, speed: 1.26 },
      { name: '하린', height: 1.30, skin: '#e8b58f', hair: '#1d1a18', outfit: '#4ecdc4', pants: '#2f3e5c', backpack: '#ff9f1c', speed: 1.36 },
      { name: '도현', height: 1.26, skin: '#f2c9a4', hair: '#2a2320', outfit: '#5b8cff', pants: '#3a3a3a', backpack: '#ffd23f', speed: 1.30 },
      { name: '예은', height: 1.24, skin: '#f5d3b3', hair: '#5a3b28', outfit: '#ff6fb5', pants: '#4a4e69', backpack: '#4ecdc4', ponytail: true, speed: 1.24 },
      { name: '시윤', height: 1.31, skin: '#dba57d', hair: '#1d1a18', outfit: '#7bd389', pants: '#33415c', backpack: '#ff5d73', speed: 1.38 },
      { name: '수아', height: 1.23, skin: '#f2c9a4', hair: '#2a2320', outfit: '#ffb347', pants: '#3d5a80', backpack: '#9b7bff', ponytail: true, speed: 1.25 },
      { name: '지호', height: 1.29, skin: '#e8b58f', hair: '#6b4a2f', outfit: '#9b7bff', pants: '#3a3a3a', backpack: '#7bd389', speed: 1.34 },
      { name: '윤슬', height: 1.25, skin: '#f5d3b3', hair: '#3b2a1e', outfit: '#4ecdc4', pants: '#4a4e69', backpack: '#ffd23f', ponytail: true, speed: 1.27 },
      { name: '태오', height: 1.32, skin: '#dba57d', hair: '#2a2320', outfit: '#ff7a59', pants: '#33415c', backpack: '#5b8cff', speed: 1.40 }
    ],
    adult: [
      { name: '은정', height: 1.64, skin: '#f5d3b3', hair: '#3b2a1e', outfit: '#2f4a6d', pants: '#2b2d42', style: 'office', ponytail: true, speed: 1.34 },
      { name: '성호', height: 1.73, skin: '#e8b58f', hair: '#1d1a18', outfit: '#3d5a40', pants: '#3a3a3a', style: 'casual', hat: 'cap', hatColor: '#2f4a6d', speed: 1.42 },
      { name: '미라', height: 1.62, skin: '#f2c9a4', hair: '#5a3b28', outfit: '#8d99ae', pants: '#4a4e69', style: 'casual', hat: 'bucket', hatColor: '#6b4f3b', speed: 1.28 },
      { name: '재현', height: 1.74, skin: '#f2c9a4', hair: '#2a2320', outfit: '#415a77', pants: '#2b2d42', style: 'office', speed: 1.40 },
      { name: '수빈', height: 1.65, skin: '#f5d3b3', hair: '#2a2320', outfit: '#a26769', pants: '#33415c', style: 'casual', ponytail: true, speed: 1.32 },
      { name: '경수', height: 1.71, skin: '#dba57d', hair: '#6b4a2f', outfit: '#5c6f82', pants: '#3a3a3a', style: 'office', hat: 'beanie', hatColor: '#3d5a40', speed: 1.36 },
      { name: '하나', height: 1.63, skin: '#f2c9a4', hair: '#3b2a1e', outfit: '#6b4f3b', pants: '#2b2d42', style: 'casual', speed: 1.30 },
      { name: '동혁', height: 1.72, skin: '#e8b58f', hair: '#1d1a18', outfit: '#7f8c8d', pants: '#33415c', style: 'casual', hat: 'cap', hatColor: '#a26769', speed: 1.44 },
      { name: '정아', height: 1.66, skin: '#f5d3b3', hair: '#5a3b28', outfit: '#3d5a40', pants: '#4a4e69', style: 'office', ponytail: true, speed: 1.35 },
      { name: '영준', height: 1.70, skin: '#dba57d', hair: '#2a2320', outfit: '#2f4a6d', pants: '#2b2d42', style: 'casual', speed: 1.38 }
    ],
    dog_walker: [
      { name: '보리 엄마', dogName: '보리', height: 1.66, skin: '#f5d3b3', hair: '#3b2a1e', outfit: '#6b8f71', pants: '#33415c', style: 'casual', ponytail: true, speed: 1.22, dogColor: '#c98b5a', dogEar: '#8f5f3a', dogSnout: '#f1d7b7', dogScale: 1.00, leashColor: '#e4572e' },
      { name: '두부 아빠', dogName: '두부', height: 1.74, skin: '#e8b58f', hair: '#1d1a18', outfit: '#5c6f82', pants: '#3a3a3a', style: 'casual', hat: 'cap', hatColor: '#3d5a40', speed: 1.26, dogColor: '#f2efe9', dogEar: '#d9d2c7', dogSnout: '#ffffff', dogScale: 0.86, leashColor: '#3d7ea6' },
      { name: '콩이 언니', dogName: '콩이', height: 1.63, skin: '#f2c9a4', hair: '#2a2320', outfit: '#a26769', pants: '#2b2d42', style: 'casual', ponytail: true, speed: 1.20, dogColor: '#3a3a3a', dogEar: '#1f1f1f', dogSnout: '#c9a17a', dogScale: 0.94, leashColor: '#ffb703' },
      { name: '단비 오빠', dogName: '단비', height: 1.76, skin: '#dba57d', hair: '#2a2320', outfit: '#3d5a40', pants: '#33415c', style: 'casual', speed: 1.28, dogColor: '#d9a066', dogEar: '#a66f3a', dogSnout: '#f3dfc4', dogScale: 1.08, leashColor: '#e4572e' },
      { name: '모카 엄마', dogName: '모카', height: 1.64, skin: '#f5d3b3', hair: '#5a3b28', outfit: '#8d99ae', pants: '#4a4e69', style: 'office', speed: 1.18, dogColor: '#7a5236', dogEar: '#4f3320', dogSnout: '#d8b592', dogScale: 0.90, leashColor: '#ff6fb5' },
      { name: '포포 아빠', dogName: '포포', height: 1.72, skin: '#f2c9a4', hair: '#3b2a1e', outfit: '#415a77', pants: '#2b2d42', style: 'casual', hat: 'bucket', hatColor: '#6b4f3b', speed: 1.25, dogColor: '#f0d7b0', dogEar: '#c9a271', dogSnout: '#ffffff', dogScale: 0.82, leashColor: '#3d7ea6' },
      { name: '해피 언니', dogName: '해피', height: 1.65, skin: '#f2c9a4', hair: '#1d1a18', outfit: '#ffb347', pants: '#3d5a80', style: 'casual', ponytail: true, speed: 1.21, dogColor: '#e6b25e', dogEar: '#b8843a', dogSnout: '#f8e6c9', dogScale: 0.98, leashColor: '#9b7bff' },
      { name: '라떼 오빠', dogName: '라떼', height: 1.75, skin: '#e8b58f', hair: '#6b4a2f', outfit: '#6b4f3b', pants: '#3a3a3a', style: 'casual', speed: 1.27, dogColor: '#c9a27a', dogEar: '#8a6644', dogSnout: '#f1dec7', dogScale: 1.05, leashColor: '#e4572e' },
      { name: '치즈 엄마', dogName: '치즈', height: 1.62, skin: '#f5d3b3', hair: '#3b2a1e', outfit: '#4a7c8c', pants: '#33415c', style: 'casual', speed: 1.19, dogColor: '#f0c46a', dogEar: '#c99a3e', dogSnout: '#fbe9c4', dogScale: 0.88, leashColor: '#ff5d73' },
      { name: '별이 삼촌', dogName: '별이', height: 1.73, skin: '#dba57d', hair: '#1d1a18', outfit: '#7f8c8d', pants: '#2b2d42', style: 'office', hat: 'beanie', hatColor: '#2f4a6d', speed: 1.24, dogColor: '#5b5b66', dogEar: '#3a3a44', dogSnout: '#c7c7d1', dogScale: 0.96, leashColor: '#ffb703' }
    ]
  };

  /* ========================================================================
   * 4. 작은 유틸리티
   * ===================================================================== */
  function isFiniteNum(v) { return typeof v === 'number' && isFinite(v); }
  function toNum(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function readNumOpt(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function r4(v) { return Math.round(v * 10000) / 10000; }
  function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  function mulberry32(seed) {
    var a = (typeof seed === 'number' && isFinite(seed)) ? (seed >>> 0) : 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function wrapAngle(a) {
    a = a % TAU;
    if (a > Math.PI) a -= TAU;
    else if (a < -Math.PI) a += TAU;
    return a;
  }

  function dist2D(ax, az, bx, bz) {
    var dx = ax - bx, dz = az - bz;
    return Math.sqrt(dx * dx + dz * dz);
  }

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function safeDispose(o) {
    if (o && typeof o.dispose === 'function') {
      try { o.dispose(); } catch (e) { /* noop */ }
    }
  }

  function makeGeo(T, name, args, fallback) {
    var Ctor = T[name];
    if (typeof Ctor !== 'function') { return fallback; }
    try { return new Ctor(args[0], args[1], args[2], args[3]); } catch (e) { return fallback; }
  }

  function normalizePlayerPos(p) {
    if (p === null || p === undefined) { return null; }
    var x = NaN, z = NaN, y = 0;
    if (Array.isArray(p)) {
      if (p.length >= 3) { x = toNum(p[0], NaN); y = toNum(p[1], 0); z = toNum(p[2], NaN); }
      else { x = toNum(p[0], NaN); z = toNum(p[1], NaN); }
    } else if (typeof p === 'object') {
      x = toNum(p.x, NaN);
      z = toNum(p.z, NaN);
      if (!isFiniteNum(z) && p.z === undefined && p.y !== undefined) { z = toNum(p.y, NaN); }
      y = toNum(p.y, 0);
    }
    if (!isFiniteNum(x) || !isFiniteNum(z)) { return null; }
    return { x: x, y: y, z: z };
  }

  /* ========================================================================
   * 5. 상태(State)
   * ===================================================================== */
  function createEmptyState() {
    return {
      initialized: false,
      THREE: null,
      scene: null,
      root: null,
      sceneAttached: false,
      options: {},
      time: 0,
      rng: mulberry32(DEFAULTS.seed),
      greetRadius: DEFAULTS.greetRadius,
      cooldownSeconds: DEFAULTS.cooldownSeconds,
      rewardMin: DEFAULTS.rewardMin,
      rewardMax: DEFAULTS.rewardMax,
      friendshipPerGreet: DEFAULTS.friendshipPerGreet,
      popularityPerGreet: DEFAULTS.popularityPerGreet,
      separationRadius: DEFAULTS.separationRadius,
      separationStrength: DEFAULTS.separationStrength,
      hardSeparation: DEFAULTS.hardSeparation,
      hardSeparationBudget: DEFAULTS.hardSeparationBudget,
      maxPathOffset: DEFAULTS.maxPathOffset,
      turnRate: DEFAULTS.turnRate,
      arriveRadius: DEFAULTS.arriveRadius,
      minSpawnSpacing: DEFAULTS.minSpawnSpacing,
      castShadow: false,
      bubbleHoldSeconds: DEFAULTS.bubbleHoldSeconds,
      waveSeconds: DEFAULTS.waveSeconds,
      pauseSeconds: DEFAULTS.pauseSeconds,
      feedbackSeconds: DEFAULTS.feedbackSeconds,
      maxSimDt: DEFAULTS.maxSimDt,
      maxStep: DEFAULTS.maxStep,
      getGroundHeight: null,
      canDom: false,
      geo: null,
      sharedGeoCount: 0,
      matCache: {},
      materials: [],
      geometries: [],
      textures: [],
      spriteMaterials: [],
      sprites: [],
      feedback: [],
      feedbackCursor: 0,
      meshCount: 0,
      spriteCount: 0,
      lineCount: 0,
      graph: null,
      hasWaypointY: false,
      counts: { child: 0, adult: 0, dog_walker: 0 },
      requestedCount: DEFAULTS.count,
      npcs: [],
      player: null,
      stats: {
        totalGreetings: 0,
        neighborhoodPopularity: 0,
        totalFriendship: 0,
        totalPoints: 0,
        totalCoins: 0,
        activeBubbles: 0
      },
      packOverride: null,
      packOverrideNorm: null,
      globalPackRef: undefined,
      globalPackNorm: null,
      activeSource: 'builtin',
      activeNorm: null
    };
  }

  var state = createEmptyState();

  /* ========================================================================
   * 6. 대사 팩 정규화 (window.V7_NPC_GREETINGS / setGreetingPack 공용)
   * ===================================================================== */
  function canonTypeKey(key) {
    var k = String(key === undefined || key === null ? '' : key).toLowerCase().replace(/[\s\-]+/g, '_');
    if (k === 'child' || k === 'children' || k === 'kid' || k === 'kids' || k === 'student' || k === 'students') { return 'child'; }
    if (k === 'adult' || k === 'adults' || k === 'grownup' || k === 'grownups' || k === 'person' || k === 'people') { return 'adult'; }
    if (k === 'dog_walker' || k === 'dogwalker' || k === 'dog_walkers' || k === 'dogwalkers' || k === 'walker' || k === 'walkers' || k === 'dog') { return 'dog_walker'; }
    if (k === 'default' || k === 'defaults' || k === 'common' || k === 'general' || k === 'all' || k === 'any' || k === '기타' || k === '공통') { return 'default'; }
    return null;
  }

  function normalizeGreetingPack(pack) {
    var out = {
      lines: { child: [], adult: [], dog_walker: [], default: [] },
      replies: { child: [], adult: [], dog_walker: [], default: [] },
      totalLines: 0,
      totalReplies: 0
    };
    if (pack === null || pack === undefined) { return out; }

    var seenLines = { child: {}, adult: {}, dog_walker: {}, default: {} };
    var seenReplies = { child: {}, adult: {}, dog_walker: {}, default: {} };

    function cleanText(v) {
      if (typeof v !== 'string') { return null; }
      var t = v.replace(/\s+/g, ' ').trim();
      if (!t) { return null; }
      if (t.length > 160) { t = t.slice(0, 158) + '…'; }
      return t;
    }
    function firstString() {
      for (var i = 0; i < arguments.length; i++) {
        var v = arguments[i];
        if (typeof v === 'string' && v.replace(/\s+/g, ' ').trim()) { return v; }
      }
      return null;
    }

    function pushLine(bucket, rawText, rawReply) {
      var t = cleanText(rawText);
      if (!t) { return; }
      if (seenLines[bucket][t]) { return; }
      seenLines[bucket][t] = 1;
      out.lines[bucket].push({ text: t, reply: rawReply ? cleanText(rawReply) : null });
    }
    function pushReply(bucket, rawText) {
      var t = cleanText(rawText);
      if (!t) { return; }
      if (seenReplies[bucket][t]) { return; }
      seenReplies[bucket][t] = 1;
      out.replies[bucket].push(t);
    }

    function addLinesSource(source, defaultBucket) {
      if (source === null || source === undefined) { return; }
      if (typeof source === 'string' || Array.isArray(source)) { addLineBucket(defaultBucket, source); return; }
      if (typeof source !== 'object') { return; }
      var hasTypeKey = false, k;
      for (k in source) { if (hasOwn(source, k) && canonTypeKey(k)) { hasTypeKey = true; break; } }
      if (hasTypeKey) {
        for (k in source) {
          if (!hasOwn(source, k)) { continue; }
          if (k === 'replies' || k === 'replyLines' || k === 'responses') { continue; }
          var ck = canonTypeKey(k);
          if (ck) { addLineBucket(ck, source[k]); }
          else { addLineBucket(defaultBucket, source[k]); }
        }
      } else {
        addLineBucket(defaultBucket, source);
      }
    }
    function addRepliesSource(source, defaultBucket) {
      if (source === null || source === undefined) { return; }
      if (typeof source === 'string' || Array.isArray(source)) { addReplyBucket(defaultBucket, source); return; }
      if (typeof source !== 'object') { return; }
      var hasTypeKey = false, k;
      for (k in source) { if (hasOwn(source, k) && canonTypeKey(k)) { hasTypeKey = true; break; } }
      if (hasTypeKey) {
        for (k in source) {
          if (!hasOwn(source, k)) { continue; }
          var ck = canonTypeKey(k);
          if (ck) { addReplyBucket(ck, source[k]); }
          else { addReplyBucket(defaultBucket, source[k]); }
        }
      } else {
        addReplyBucket(defaultBucket, source);
      }
    }
    function addLineBucket(bucket, entry) {
      if (entry === null || entry === undefined) { return; }
      if (typeof entry === 'string') { pushLine(bucket, entry, null); return; }
      if (Array.isArray(entry)) {
        for (var i = 0; i < entry.length; i++) { addLineBucket(bucket, entry[i]); }
        return;
      }
      if (typeof entry === 'object') {
        var text = firstString(entry.text, entry.line, entry.greeting, entry.message, entry.say, entry.ko, entry.content);
        var reply = firstString(entry.reply, entry.replyLine, entry.response, entry.answer);
        if (text) { pushLine(bucket, text, reply); }
        if (entry.lines !== undefined) { addLinesSource(entry.lines, bucket); }
        if (entry.replies !== undefined) { addRepliesSource(entry.replies, bucket); }
      }
    }
    function addReplyBucket(bucket, entry) {
      if (entry === null || entry === undefined) { return; }
      if (typeof entry === 'string') { pushReply(bucket, entry); return; }
      if (Array.isArray(entry)) {
        for (var i = 0; i < entry.length; i++) { addReplyBucket(bucket, entry[i]); }
        return;
      }
      if (typeof entry === 'object') {
        var text = firstString(entry.text, entry.reply, entry.line, entry.message, entry.say);
        if (text) { pushReply(bucket, text); }
        if (entry.replies !== undefined) { addRepliesSource(entry.replies, bucket); }
      }
    }

    if (typeof pack === 'string' || Array.isArray(pack)) {
      addLinesSource(pack, 'default');
    } else if (typeof pack === 'object') {
      var linesSrc = null;
      if (pack.lines !== undefined) { linesSrc = pack.lines; }
      else if (pack.greetings !== undefined) { linesSrc = pack.greetings; }
      else if (pack.dialog !== undefined) { linesSrc = pack.dialog; }
      else if (pack.dialogues !== undefined) { linesSrc = pack.dialogues; }

      if (linesSrc !== null && linesSrc !== undefined) {
        addLinesSource(linesSrc, 'default');
        /* { lines: [...], child: [...] } 처럼 최상위 유형 키가 함께 있으면 병합 */
        for (var k in pack) {
          if (!hasOwn(pack, k)) { continue; }
          if (k === 'lines' || k === 'greetings' || k === 'dialog' || k === 'dialogues') { continue; }
          if (k === 'replies' || k === 'replyLines' || k === 'responses' || k === 'meta' || k === 'version') { continue; }
          var ck = canonTypeKey(k);
          if (ck) { addLineBucket(ck, pack[k]); }
        }
      } else {
        var hasTypeKey = false, kk;
        for (kk in pack) { if (hasOwn(pack, kk) && canonTypeKey(kk)) { hasTypeKey = true; break; } }
        if (hasTypeKey) {
          for (kk in pack) {
            if (!hasOwn(pack, kk)) { continue; }
            if (kk === 'replies' || kk === 'replyLines' || kk === 'responses' || kk === 'meta' || kk === 'version') { continue; }
            var ck2 = canonTypeKey(kk);
            if (ck2) { addLineBucket(ck2, pack[kk]); }
            else { addLineBucket('default', pack[kk]); }
          }
        } else {
          addLineBucket('default', pack);
        }
      }

      var repliesSrc = null;
      if (pack.replies !== undefined) { repliesSrc = pack.replies; }
      else if (pack.replyLines !== undefined) { repliesSrc = pack.replyLines; }
      else if (pack.responses !== undefined) { repliesSrc = pack.responses; }
      if (repliesSrc !== null && repliesSrc !== undefined) { addRepliesSource(repliesSrc, 'default'); }
    }

    out.totalLines = out.lines.child.length + out.lines.adult.length + out.lines.dog_walker.length + out.lines.default.length;
    out.totalReplies = out.replies.child.length + out.replies.adult.length + out.replies.dog_walker.length + out.replies.default.length;
    return out;
  }

  var BUILTIN_NORM = normalizeGreetingPack(BUILTIN_PACK);

  function getGlobalPack() {
    try {
      if (typeof window !== 'undefined' && window && window.V7_NPC_GREETINGS !== undefined) { return window.V7_NPC_GREETINGS; }
      if (SCOPE && SCOPE.V7_NPC_GREETINGS !== undefined) { return SCOPE.V7_NPC_GREETINGS; }
    } catch (e) { /* noop */ }
    return undefined;
  }

  function ensurePack(s) {
    var prevNorm = s.activeNorm;
    var g = getGlobalPack();
    if (g !== undefined && g !== null) {
      if (g !== s.globalPackRef) {
        s.globalPackRef = g;
        s.globalPackNorm = normalizeGreetingPack(g);
      }
    } else {
      s.globalPackRef = undefined;
      s.globalPackNorm = null;
    }
    var globalOk = !!(s.globalPackNorm && s.globalPackNorm.totalLines > 0);
    if (s.packOverride) {
      s.activeSource = 'setGreetingPack';
      s.activeNorm = s.packOverrideNorm || BUILTIN_NORM;
    } else if (globalOk) {
      s.activeSource = 'window.V7_NPC_GREETINGS';
      s.activeNorm = s.globalPackNorm;
    } else {
      s.activeSource = 'builtin';
      s.activeNorm = BUILTIN_NORM;
    }
    if (prevNorm !== s.activeNorm && s.npcs && s.npcs.length) { refreshPreviews(s); }
    return s.activeNorm;
  }

  /* 대사 풀 우선순위: setGreetingPack(유형→기본) → window 팩(유형→기본) → 내장 폴백 */
  function resolveLines(s, type) {
    ensurePack(s);
    var ov = s.packOverrideNorm;
    if (ov) {
      var b1 = ov.lines[type];
      if (b1 && b1.length) { return b1; }
      if (ov.lines.default && ov.lines.default.length) { return ov.lines.default; }
    }
    var gp = s.globalPackNorm;
    if (gp && gp.totalLines > 0) {
      var b2 = gp.lines[type];
      if (b2 && b2.length) { return b2; }
      if (gp.lines.default && gp.lines.default.length) { return gp.lines.default; }
    }
    return BUILTIN_NORM.lines[type] || BUILTIN_NORM.lines.default;
  }

  function resolveReplies(s, type) {
    ensurePack(s);
    var ov = s.packOverrideNorm;
    if (ov) {
      var b1 = ov.replies[type];
      if (b1 && b1.length) { return b1; }
      if (ov.replies.default && ov.replies.default.length) { return ov.replies.default; }
    }
    var gp = s.globalPackNorm;
    if (gp && gp.totalLines > 0) {
      var b2 = gp.replies[type];
      if (b2 && b2.length) { return b2; }
      if (gp.replies.default && gp.replies.default.length) { return gp.replies.default; }
    }
    return BUILTIN_NORM.replies[type] || BUILTIN_NORM.replies.default;
  }

  function applyTemplate(text, npc) {
    if (typeof text !== 'string') { return ''; }
    return text
      .replace(/\{name\}/g, npc.name)
      .replace(/\{dog\}/g, npc.dogName || '강아지')
      .replace(/\{type\}/g, TYPE_LABEL[npc.type] || '주민');
  }

  function previewFor(s, npc) {
    var pool = resolveLines(s, npc.type);
    if (!pool || !pool.length) { return '안녕하세요!'; }
    var idx = (npc.index * 5 + npc.greetCount + 3) % pool.length;
    return applyTemplate(pool[idx].text, npc);
  }

  function refreshPreviews(s) {
    for (var i = 0; i < s.npcs.length; i++) {
      s.npcs[i].previewLine = previewFor(s, s.npcs[i]);
      s.npcs[i].bubbleKey = '';
    }
  }

  function pickReply(s, npc) {
    var pool = resolveReplies(s, npc.type);
    if (!pool || !pool.length) { return '반가워요!'; }
    var n = pool.length;
    var idx = Math.floor(s.rng() * n);
    if (idx < 0) { idx = 0; }
    if (idx >= n) { idx = n - 1; }
    if (n > 1) {
      var guard = 0;
      while (pool[idx] === npc.lastReply && guard < n) { idx = (idx + 1) % n; guard++; }
    }
    return applyTemplate(pool[idx], npc);
  }

  function pickGreeting(s, npc) {
    var pool = resolveLines(s, npc.type);
    var chosen = null;
    if (pool && pool.length) {
      var n = pool.length;
      var idx = Math.floor(s.rng() * n);
      if (idx < 0) { idx = 0; }
      if (idx >= n) { idx = n - 1; }
      if (n > 1) {
        var guard = 0;
        while (pool[idx].text === npc.lastLine && guard < n) { idx = (idx + 1) % n; guard++; }
      }
      chosen = pool[idx];
    }
    var text = applyTemplate(chosen ? chosen.text : '안녕하세요!', npc);
    var reply = chosen && chosen.reply ? applyTemplate(chosen.reply, npc) : '';
    if (!reply) { reply = pickReply(s, npc); }
    return { text: text, reply: reply };
  }

  /* ========================================================================
   * 7. waypoint 그래프 정규화
   * ===================================================================== */
  function isRoadType(t) {
    if (!t) { return false; }
    if (ROAD_TYPES[t]) { return true; }
    return /road|carriage|drive|lane|street|motor|highway/.test(t);
  }

  function edgeIsWalkable(ec, walkableFlag) {
    if (walkableFlag === false) { return false; }
    if (ec.isCrosswalk || ec.isSidewalk) { return true; }
    if (ec.isRoad) { return false; }
    var t = ec.type || '';
    if (!t) { return true; }
    if (ROAD_TYPES[t]) { return false; }
    if (isRoadType(t)) { return false; }
    if (NON_WALK_TYPES[t]) { return false; }
    return true;
  }

  function deriveZone(ec, na, nb) {
    if (ec.isCrosswalk) { return 'crosswalk'; }
    var t = ec.type || '';
    if (t === 'crosswalk' || t === 'crossing' || na.zone === 'crosswalk' || nb.zone === 'crosswalk') { return 'crosswalk'; }
    if (t === 'park' || (na.zone === 'park' && nb.zone === 'park')) { return 'park'; }
    if (t === 'school' || (na.zone === 'school' && nb.zone === 'school')) { return 'school'; }
    if (t === 'shop' || t === 'shops' || t === 'commercial' || (na.zone === 'shop' && nb.zone === 'shop')) { return 'shop'; }
    return 'sidewalk';
  }

  function zoneWeight(type, zone) {
    var w = TYPE_ZONE_WEIGHTS[type] || TYPE_ZONE_WEIGHTS.adult;
    if (zone && w[zone] !== undefined) { return w[zone]; }
    return w.default !== undefined ? w.default : 1.0;
  }

  function autoBuildEdges(nodes, range) {
    var edges = [];
    var seen = {};
    for (var i = 0; i < nodes.length; i++) {
      var cands = [];
      for (var j = 0; j < nodes.length; j++) {
        if (j === i) { continue; }
        var d = dist2D(nodes[i].x, nodes[i].z, nodes[j].x, nodes[j].z);
        if (d > 0.01 && d <= range) { cands.push({ j: j, d: d }); }
      }
      cands.sort(function (p, q) { return p.d - q.d; });
      var added = 0;
      for (var k = 0; k < cands.length && added < 3; k++) {
        var jj = cands[k].j;
        var key = i < jj ? i + '_' + jj : jj + '_' + i;
        if (seen[key]) { continue; }
        seen[key] = 1;
        var za = nodes[i].zone, zb = nodes[jj].zone;
        var type = 'sidewalk';
        var isCrosswalk = false;
        if (za === 'crosswalk' || zb === 'crosswalk') { type = 'crosswalk'; isCrosswalk = true; }
        else if (isRoadType(za) || isRoadType(zb) || za === 'road' || zb === 'road') { type = 'roadway'; }
        else if (za === 'park' && zb === 'park') { type = 'park'; }
        else if (za === 'school' && zb === 'school') { type = 'school'; }
        else if (za === 'shop' && zb === 'shop') { type = 'shop'; }
        edges.push({ a: i, b: jj, type: type, isCrosswalk: isCrosswalk });
        added++;
      }
    }
    return edges;
  }

  function buildGraph(s, options) {
    var raw = null;
    if (options.graph && typeof options.graph === 'object' && (options.graph.waypoints || options.graph.edges)) {
      raw = options.graph;
    } else if (options.waypoints || options.edges) {
      raw = { waypoints: options.waypoints, edges: options.edges };
    }
    var useDefault = !raw || !Array.isArray(raw.waypoints) || raw.waypoints.length === 0;
    var rawWaypoints = useDefault ? DEFAULT_WAYPOINTS : raw.waypoints;
    var rawEdges = null;
    if (raw && Array.isArray(raw.edges) && raw.edges.length) { rawEdges = raw.edges; }
    else if (useDefault) { rawEdges = DEFAULT_EDGES; }
    else { rawEdges = null; } /* waypoints만 넘긴 경우 → 자동 연결 */

    var nodes = [];
    var idToIndex = {};
    var srcToIndex = {};
    var hasY = false;

    for (var i = 0; i < rawWaypoints.length; i++) {
      var e = rawWaypoints[i];
      var id = 'wp_' + i, x = NaN, z = NaN, y = 0, zone = 'sidewalk';
      if (Array.isArray(e)) {
        x = toNum(e[0], NaN);
        z = toNum(e[1], NaN);
      } else if (e && typeof e === 'object') {
        if (e.id !== undefined && e.id !== null) { id = String(e.id); }
        x = toNum(e.x, NaN);
        var zz = toNum(e.z, NaN);
        if (!isFiniteNum(zz) && e.z === undefined && isFiniteNum(e.y)) { zz = toNum(e.y, NaN); }
        else if (isFiniteNum(zz)) { y = toNum(e.y, 0); }
        z = zz;
        var rz = e.zone !== undefined ? e.zone : (e.kind !== undefined ? e.kind : e.type);
        if (rz !== undefined && rz !== null) { zone = String(rz).toLowerCase(); }
        if (e.isCrosswalk === true || e.crosswalk === true) { zone = 'crosswalk'; }
      }
      if (!isFiniteNum(x) || !isFiniteNum(z)) { continue; }
      if (idToIndex[id] !== undefined) { id = id + '_' + i; }
      var node = { id: id, x: x, z: z, y: y, zone: zone, adj: [] };
      if (y !== 0) { hasY = true; }
      idToIndex[id] = nodes.length;
      srcToIndex[i] = nodes.length;
      nodes.push(node);
    }

    if (nodes.length === 0) {
      /* 잘못된 waypoint만 들어온 경우 → 기본 그래프로 폴백 */
      s.warnings = s.warnings || [];
      s.warnings.push('invalid_waypoints_fallback_to_default_graph');
      return buildGraph(s, {});
    }

    if (!rawEdges) { rawEdges = autoBuildEdges(nodes, readNumOpt(options.autoEdgeRange, DEFAULTS.autoEdgeRange)); }

    function resolveRef(ref) {
      if (typeof ref === 'number') {
        if (srcToIndex[ref] !== undefined) { return srcToIndex[ref]; }
        if (ref >= 0 && ref < nodes.length) { return ref; }
        return -1;
      }
      if (typeof ref === 'string') {
        if (idToIndex[ref] !== undefined) { return idToIndex[ref]; }
        var asNum = Number(ref);
        if (isFiniteNum(asNum) && srcToIndex[asNum] !== undefined) { return srcToIndex[asNum]; }
      }
      return -1;
    }

    var edges = [];
    var seenPair = {};
    var droppedEdges = 0;
    var blockedRoadEdges = 0;

    for (var ei = 0; ei < rawEdges.length; ei++) {
      var re = rawEdges[ei];
      var aRef = null, bRef = null, type = '', isCrosswalk = false, isSidewalk = false, isRoadFlag = false;
      var walkableFlag, zoneStr = '', edgeId = null;
      if (Array.isArray(re)) {
        aRef = re[0]; bRef = re[1];
        if (typeof re[2] === 'string') { type = re[2].toLowerCase(); }
      } else if (re && typeof re === 'object') {
        aRef = re.a !== undefined ? re.a : (re.from !== undefined ? re.from : re[0]);
        bRef = re.b !== undefined ? re.b : (re.to !== undefined ? re.to : re[1]);
        var rt = re.type !== undefined ? re.type : (re.kind !== undefined ? re.kind : (re.surface !== undefined ? re.surface : re.edgeType));
        if (rt !== undefined && rt !== null) { type = String(rt).toLowerCase(); }
        isCrosswalk = re.isCrosswalk === true || re.crosswalk === true || re.isCrossing === true || type === 'crosswalk' || type === 'crossing';
        isSidewalk = re.isSidewalk === true || re.sidewalk === true || type === 'sidewalk' || type === 'footway';
        isRoadFlag = re.isRoad === true || re.road === true || re.isCarriageway === true;
        walkableFlag = re.walkable;
        if (re.zone !== undefined && re.zone !== null) { zoneStr = String(re.zone).toLowerCase(); }
        if (re.id !== undefined && re.id !== null) { edgeId = String(re.id); }
      }
      var ai = resolveRef(aRef), bi = resolveRef(bRef);
      if (ai < 0 || bi < 0 || ai === bi) { droppedEdges++; continue; }
      var pairKey = ai < bi ? ai + '_' + bi : bi + '_' + ai;
      if (seenPair[pairKey]) { droppedEdges++; continue; }
      seenPair[pairKey] = 1;

      var ec = {
        a: ai, b: bi,
        type: type || (isCrosswalk ? 'crosswalk' : 'sidewalk'),
        isCrosswalk: isCrosswalk, isSidewalk: isSidewalk, isRoad: isRoadFlag
      };
      if (!edgeIsWalkable(ec, walkableFlag)) {
        blockedRoadEdges++;
        continue;
      }
      if (ec.isCrosswalk) { ec.type = 'crosswalk'; }
      ec.zone = zoneStr || deriveZone(ec, nodes[ai], nodes[bi]);
      var na = nodes[ai], nb = nodes[bi];
      ec.length = dist2D(na.x, na.z, nb.x, nb.z);
      ec.id = edgeId !== null ? edgeId : ('e' + edges.length);
      ec.index = edges.length;
      edges.push(ec);
      na.adj.push(ec.index);
      nb.adj.push(ec.index);
    }

    return {
      nodes: nodes,
      edges: edges,
      hasY: hasY,
      blockedRoadEdges: blockedRoadEdges,
      droppedEdges: droppedEdges,
      inputEdgeCount: rawEdges.length,
      usedDefaultWaypoints: useDefault
    };
  }

  /* ========================================================================
   * 8. 공유 지오메트리 · 머티리얼 (toon 우선, 표준 폴백)
   * ===================================================================== */
  function createSharedAssets(s) {
    var T = s.THREE;
    var box = makeGeo(T, 'BoxGeometry', [1, 1, 1], null);
    var cyl = makeGeo(T, 'CylinderGeometry', [1, 1, 1, 8], box);
    var sphere = makeGeo(T, 'SphereGeometry', [1, 10, 8], cyl || box);
    var cone = makeGeo(T, 'ConeGeometry', [1, 1, 8], cyl || box);
    s.geo = { box: box, cyl: cyl || box, sphere: sphere || box, cone: cone || box };
    var list = [s.geo.box, s.geo.cyl, s.geo.sphere, s.geo.cone];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && s.geometries.indexOf(list[i]) < 0) { s.geometries.push(list[i]); }
    }
    s.sharedGeoCount = s.geometries.length;
  }

  function mat(s, color, kind) {
    var key = (kind || 'toon') + ':' + color;
    if (s.matCache[key]) { return s.matCache[key]; }
    var T = s.THREE;
    var m = null;
    try {
      if (kind === 'eye') {
        if (typeof T.MeshBasicMaterial === 'function') { m = new T.MeshBasicMaterial({ color: color }); }
        else if (typeof T.MeshToonMaterial === 'function') { m = new T.MeshToonMaterial({ color: color }); }
        else if (typeof T.MeshStandardMaterial === 'function') { m = new T.MeshStandardMaterial({ color: color, roughness: 1.0, metalness: 0.0 }); }
      } else if (typeof T.MeshToonMaterial === 'function') {
        m = new T.MeshToonMaterial({ color: color });
      } else if (typeof T.MeshStandardMaterial === 'function') {
        m = new T.MeshStandardMaterial({ color: color, roughness: 0.9, metalness: 0.0 });
      }
      if (!m) { m = { color: color }; }
    } catch (e) { m = { color: color }; }
    s.matCache[key] = m;
    s.materials.push(m);
    return m;
  }

  function addMesh(s, parent, geo, material, px, py, pz, sx, sy, sz) {
    var T = s.THREE;
    var m = new T.Mesh(geo, material);
    if (m.position && typeof m.position.set === 'function') { m.position.set(px, py, pz); }
    if (m.scale && typeof m.scale.set === 'function') { m.scale.set(sx, sy, sz); }
    if (s.castShadow) { m.castShadow = true; }
    parent.add(m);
    s.meshCount++;
    return m;
  }

  function addPivot(s, parent, px, py, pz) {
    var g = new s.THREE.Group();
    if (g.position && typeof g.position.set === 'function') { g.position.set(px, py, pz); }
    parent.add(g);
    return g;
  }

  /* ========================================================================
   * 9. 사람 · 강아지 · 목줄 지오메트리 조립 (모두 공유 지오메트리 + 공유 머티리얼)
   * ===================================================================== */
  function buildHuman(s, npc) {
    var T = s.THREE;
    var geo = s.geo;
    var P = npc.profile;
    var H = npc.height;
    var child = npc.type === 'child';
    var root = npc.group;

    var hipY = H * (child ? 0.42 : 0.50);
    var legLen = hipY;
    var legR = H * (child ? 0.046 : 0.040);
    var legX = H * (child ? 0.060 : 0.050);
    var torsoH = H * 0.30;
    var torsoW = H * (child ? 0.235 : 0.215);
    var torsoD = H * (child ? 0.130 : 0.120);
    var torsoY = hipY + torsoH * 0.5;
    var shoulderY = hipY + torsoH * 0.86;
    var armLen = H * (child ? 0.33 : 0.335);
    var armR = H * (child ? 0.036 : 0.031);
    var armX = torsoW * 0.5 + armR + 0.01;
    var headR = H * (child ? 0.108 : 0.095);
    var headY = H - headR * 1.04;

    var mOutfit = mat(s, P.outfit, 'toon');
    var mPants = mat(s, P.pants, 'toon');
    var mSkin = mat(s, P.skin, 'toon');
    var mHair = mat(s, P.hair, 'toon');
    var mEye = mat(s, '#23222a', 'eye');

    /* 다리 2개 */
    var legL = addPivot(s, root, -legX, hipY, 0);
    addMesh(s, legL, geo.cyl, mPants, 0, -legLen * 0.5, 0, legR, legLen, legR);
    var legR_ = addPivot(s, root, legX, hipY, 0);
    addMesh(s, legR_, geo.cyl, mPants, 0, -legLen * 0.5, 0, legR, legLen, legR);

    /* 몸통 */
    addMesh(s, root, geo.box, mOutfit, 0, torsoY, 0, torsoW, torsoH, torsoD);

    /* 팔 2개 (어깨 피벗) */
    var armL = addPivot(s, root, -armX, shoulderY, 0);
    armL.rotation.z = -0.10;
    addMesh(s, armL, geo.cyl, mOutfit, 0, -armLen * 0.5, 0, armR, armLen, armR);
    var armR = addPivot(s, root, armX, shoulderY, 0);
    armR.rotation.z = 0.10;
    addMesh(s, armR, geo.cyl, mOutfit, 0, -armLen * 0.5, 0, armR, armLen, armR);

    /* 머리 피벗 + 머리·머리카락·눈 */
    var head = addPivot(s, root, 0, headY, 0);
    addMesh(s, head, geo.sphere, mSkin, 0, 0, 0, headR, headR * 1.04, headR * 0.98);
    addMesh(s, head, geo.sphere, mHair, 0, headR * 0.42, -headR * 0.10, headR * 1.06, headR * 0.80, headR * 1.05);
    addMesh(s, head, geo.box, mEye, -headR * 0.36, headR * 0.04, headR * 0.90, headR * 0.19, headR * 0.24, headR * 0.12);
    addMesh(s, head, geo.box, mEye, headR * 0.36, headR * 0.04, headR * 0.90, headR * 0.19, headR * 0.24, headR * 0.12);
    if (P.ponytail) {
      addMesh(s, head, geo.sphere, mHair, 0, headR * 0.02, -headR * 1.08, headR * 0.34, headR * 0.72, headR * 0.34);
    }

    if (child) {
      /* 책가방 */
      var mPack = mat(s, P.backpack || '#ffd23f', 'toon');
      addMesh(s, root, geo.box, mPack, 0, torsoY + torsoH * 0.03, -(torsoD * 0.5 + 0.07), torsoW * 0.82, torsoH * 0.85, 0.14);
    } else {
      /* 어른: 정장 톤 이너 셔츠 */
      if (P.style === 'office') {
        var mShirt = mat(s, '#f2efe9', 'toon');
        addMesh(s, root, geo.box, mShirt, 0, torsoY + torsoH * 0.02, torsoD * 0.5 + 0.006, torsoW * 0.26, torsoH * 0.72, 0.03);
      }
      /* 모자 변형 */
      if (P.hat) {
        var mHat = mat(s, P.hatColor || P.outfit, 'toon');
        if (P.hat === 'cap') {
          addMesh(s, head, geo.sphere, mHat, 0, headR * 0.62, 0, headR * 1.03, headR * 0.55, headR * 1.03);
          addMesh(s, head, geo.box, mHat, 0, headR * 0.50, headR * 0.78, headR * 1.45, 0.035, headR * 0.95);
        } else if (P.hat === 'bucket') {
          addMesh(s, head, geo.cyl, mHat, 0, headR * 0.78, 0, headR * 0.82, headR * 0.55, headR * 0.82);
          addMesh(s, head, geo.cyl, mHat, 0, headR * 0.52, 0, headR * 1.42, 0.03, headR * 1.42);
        } else if (P.hat === 'beanie') {
          addMesh(s, head, geo.sphere, mHat, 0, headR * 0.52, 0, headR * 1.07, headR * 0.62, headR * 1.05);
          addMesh(s, head, geo.sphere, mHat, 0, headR * 1.10, 0, headR * 0.26, headR * 0.26, headR * 0.26);
        }
      }
    }

    return {
      legL: legL, legR: legR_, armL: armL, armR: armR, head: head,
      armLBaseZ: -0.10, armRBaseZ: 0.10,
      legAmp: child ? 0.62 : 0.50,
      armAmp: child ? 0.55 : 0.42
    };
  }

  function buildDog(s, npc) {
    var T = s.THREE;
    var geo = s.geo;
    var P = npc.profile;
    var sc = P.dogScale || 1;
    var g = new T.Group();
    if (g.name !== undefined) { g.name = npc.id + '_dog'; }
    g.scale.set(sc, sc, sc);
    npc.group.add(g);

    var mBody = mat(s, P.dogColor || '#c98b5a', 'toon');
    var mEar = mat(s, P.dogEar || '#8f5f3a', 'toon');
    var mSnout = mat(s, P.dogSnout || '#f1d7b7', 'toon');
    var mEye = mat(s, '#23222a', 'eye');
    var mCollar = mat(s, P.leashColor || '#e4572e', 'toon');

    /* 몸통 */
    addMesh(s, g, geo.box, mBody, 0, 0.32, 0, 0.24, 0.20, 0.48);

    /* 머리 피벗 */
    var head = addPivot(s, g, 0, 0.44, 0.26);
    addMesh(s, head, geo.sphere, mBody, 0, 0, 0.02, 0.125, 0.12, 0.12);
    addMesh(s, head, geo.box, mSnout, 0, -0.025, 0.14, 0.085, 0.065, 0.10);
    addMesh(s, head, geo.box, mEye, 0, -0.01, 0.195, 0.035, 0.03, 0.03);
    addMesh(s, head, geo.box, mEye, -0.05, 0.02, 0.115, 0.02, 0.024, 0.016);
    addMesh(s, head, geo.box, mEye, 0.05, 0.02, 0.115, 0.02, 0.024, 0.016);
    var earL = addMesh(s, head, geo.cone, mEar, -0.085, 0.115, 0.01, 0.048, 0.13, 0.048);
    earL.rotation.z = 0.25; earL.rotation.x = -0.12;
    var earR = addMesh(s, head, geo.cone, mEar, 0.085, 0.115, 0.01, 0.048, 0.13, 0.048);
    earR.rotation.z = -0.25; earR.rotation.x = -0.12;

    /* 꼬리 피벗 */
    var tail = addPivot(s, g, 0, 0.38, -0.23);
    tail.rotation.x = 0.85;
    addMesh(s, tail, geo.cyl, mBody, 0, 0.085, 0, 0.026, 0.19, 0.026);

    /* 다리 4개 (FL/FR/BL/BR) */
    var legFL = addPivot(s, g, -0.085, 0.26, 0.16);
    addMesh(s, legFL, geo.cyl, mBody, 0, -0.13, 0, 0.036, 0.26, 0.036);
    var legFR = addPivot(s, g, 0.085, 0.26, 0.16);
    addMesh(s, legFR, geo.cyl, mBody, 0, -0.13, 0, 0.036, 0.26, 0.036);
    var legBL = addPivot(s, g, -0.085, 0.26, -0.16);
    addMesh(s, legBL, geo.cyl, mBody, 0, -0.13, 0, 0.036, 0.26, 0.036);
    var legBR = addPivot(s, g, 0.085, 0.26, -0.16);
    addMesh(s, legBR, geo.cyl, mBody, 0, -0.13, 0, 0.036, 0.26, 0.036);

    /* 목걸이 */
    addMesh(s, g, geo.box, mCollar, 0, 0.375, 0.235, 0.13, 0.035, 0.10);

    g.position.set(npc.dogSide * 0.46, 0, 0.86);

    return {
      group: g, head: head, headBaseY: 0.44, tail: tail,
      legFL: legFL, legFR: legFR, legBL: legBL, legBR: legBR
    };
  }

  function buildLeash(s, npc) {
    var T = s.THREE;
    if (typeof T.Line !== 'function' || typeof T.BufferGeometry !== 'function' || typeof T.LineBasicMaterial !== 'function') { return; }
    var Attr = T.Float32BufferAttribute || T.BufferAttribute;
    if (typeof Attr !== 'function') { return; }
    var geo = new T.BufferGeometry();
    var arr = new Float32Array(9);
    var attr;
    try { attr = new Attr(arr, 3); } catch (e) { return; }
    if (typeof geo.setAttribute === 'function') { geo.setAttribute('position', attr); }
    else { return; }
    var mLine = new T.LineBasicMaterial({ color: npc.profile.leashColor || '#e4572e' });
    s.materials.push(mLine);
    s.geometries.push(geo);
    var line = new T.Line(geo, mLine);
    line.frustumCulled = false;
    if (line.name !== undefined) { line.name = npc.id + '_leash'; }
    npc.group.add(line);
    npc.leashLine = line;
    npc.leashGeo = geo;
    npc.leashAttr = attr;
    npc.leashMat = mLine;
    s.lineCount++;
  }

  /* ========================================================================
   * 10. 말풍선 스프라이트 · 인사 피드백(하트/반짝이) 풀
   * ===================================================================== */
  function hasDomCanvas(T) {
    return typeof document !== 'undefined' && document && typeof document.createElement === 'function' &&
      typeof T.Sprite === 'function' && typeof T.SpriteMaterial === 'function' && typeof T.CanvasTexture === 'function';
  }

  function rrPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function wrapBubbleLines(ctx, text, maxW, maxLines) {
    var words = String(text).split(/\s+/);
    var lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (!w) { continue; }
      var test = cur ? cur + ' ' + w : w;
      if (!cur || ctx.measureText(test).width <= maxW) { cur = test; }
      else {
        lines.push(cur);
        cur = w;
        if (lines.length >= maxLines) { break; }
      }
    }
    if (cur && lines.length < maxLines) { lines.push(cur); }
    if (lines.length > maxLines) { lines = lines.slice(0, maxLines); }
    while (lines.length && ctx.measureText(lines[lines.length - 1]).width > maxW && lines[lines.length - 1].length > 1) {
      lines[lines.length - 1] = lines[lines.length - 1].slice(0, -1);
    }
    return lines;
  }

  function drawBubble(s, npc, text) {
    var ctx = npc.bubbleCtx;
    if (!ctx) { return; }
    var W = 256, H = 128;
    ctx.clearRect(0, 0, W, H);
    var bx = 10, by = 8, bw = W - 20, bh = 88;
    rrPath(ctx, bx, by, bw, bh, 24);
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#2f3440';
    ctx.stroke();
    /* 꼬리 */
    ctx.beginPath();
    ctx.moveTo(bx + bw / 2 - 14, by + bh - 2);
    ctx.lineTo(bx + bw / 2, by + bh + 16);
    ctx.lineTo(bx + bw / 2 + 14, by + bh - 2);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#2f3440';
    ctx.stroke();
    /* 왼쪽 포인트 바 */
    var accent = npc.type === 'child' ? '#ffb703' : (npc.type === 'dog_walker' ? '#ff6fb5' : '#4a90d9');
    ctx.fillStyle = accent;
    ctx.fillRect(bx + 16, by + 20, 6, bh - 40);

    var maxW = bw - 52;
    var size = 24;
    var lines = null;
    for (; size >= 15; size--) {
      ctx.font = '700 ' + size + 'px ' + BUBBLE_FONT;
      lines = wrapBubbleLines(ctx, text, maxW, 2);
      var lastLine = lines[lines.length - 1] || '';
      if (lines.length <= 2 && ctx.measureText(lastLine).width <= maxW + 0.5) { break; }
    }
    ctx.fillStyle = '#23262f';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var lh = size + 5;
    var startY = by + bh / 2 - ((lines.length - 1) * lh) * 0.5 + 1;
    for (var i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], bx + bw / 2 + 6, startY + i * lh);
    }
    if (npc.bubbleTexture) { npc.bubbleTexture.needsUpdate = true; }
  }

  function createBubbleSprite(s, npc) {
    if (!s.canDom) { return; }
    var T = s.THREE;
    try {
      var canvas = document.createElement('canvas');
      canvas.width = 256; canvas.height = 128;
      var ctx = canvas.getContext ? canvas.getContext('2d') : null;
      if (!ctx) { return; }
      var tex = new T.CanvasTexture(canvas);
      if (T.SRGBColorSpace !== undefined) { tex.colorSpace = T.SRGBColorSpace; }
      if (T.LinearFilter !== undefined) { tex.minFilter = T.LinearFilter; tex.magFilter = T.LinearFilter; }
      var mSpr = new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
      var sp = new T.Sprite(mSpr);
      sp.position.set(0, npc.bubbleY, 0);
      if (sp.center && typeof sp.center.set === 'function') { sp.center.set(0.5, 0.0); }
      sp.scale.set(1.7, 0.85, 1);
      sp.visible = false;
      if (sp.renderOrder !== undefined) { sp.renderOrder = 10; }
      npc.group.add(sp);
      npc.bubbleCanvas = canvas;
      npc.bubbleCtx = ctx;
      npc.bubbleTexture = tex;
      npc.bubbleMat = mSpr;
      npc.bubbleSprite = sp;
      s.textures.push(tex);
      s.spriteMaterials.push(mSpr);
      s.spriteCount++;
    } catch (e) { npc.bubbleSprite = null; }
  }

  function makeFeedbackTexture(s, glyph, color) {
    if (typeof document === 'undefined' || !document.createElement) { return null; }
    var T = s.THREE;
    if (typeof T.CanvasTexture !== 'function') { return null; }
    try {
      var c = document.createElement('canvas');
      c.width = 128; c.height = 128;
      var ctx = c.getContext ? c.getContext('2d') : null;
      if (!ctx) { return null; }
      ctx.clearRect(0, 0, 128, 128);
      ctx.font = '900 92px ' + BUBBLE_FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.strokeText(glyph, 64, 68);
      ctx.fillStyle = color;
      ctx.fillText(glyph, 64, 68);
      var tex = new T.CanvasTexture(c);
      if (T.SRGBColorSpace !== undefined) { tex.colorSpace = T.SRGBColorSpace; }
      s.textures.push(tex);
      return tex;
    } catch (e) { return null; }
  }

  function createFeedbackPool(s) {
    if (!s.canDom) { return; }
    var T = s.THREE;
    try {
      var texHeart = makeFeedbackTexture(s, '♥', '#ff5d8f');
      var texSpark = makeFeedbackTexture(s, '✦', '#ffd23f');
      if (!texHeart && !texSpark) { return; }
      for (var i = 0; i < 8; i++) {
        var m = new T.SpriteMaterial({ map: texHeart || texSpark, transparent: true, depthWrite: false, opacity: 1 });
        s.spriteMaterials.push(m);
        var sp = new T.Sprite(m);
        sp.visible = false;
        sp.scale.set(0.5, 0.5, 1);
        if (sp.renderOrder !== undefined) { sp.renderOrder = 12; }
        if (sp.center && typeof sp.center.set === 'function') { sp.center.set(0.5, 0.5); }
        s.root.add(sp);
        s.sprites.push(sp);
        s.spriteCount++;
        s.feedback.push({
          sprite: sp, material: m, active: false, t: 0, dur: s.feedbackSeconds,
          x: 0, y: 0, z: 0, vy: 0.55, textures: [texHeart, texSpark]
        });
      }
    } catch (e) { /* noop */ }
  }

  function spawnFeedback(s, npc) {
    if (!s.feedback.length) { return; }
    var fx = null;
    var n = s.feedback.length;
    for (var i = 0; i < n; i++) {
      var cand = s.feedback[(s.feedbackCursor + i) % n];
      if (!cand.active) { fx = cand; s.feedbackCursor = (s.feedbackCursor + i + 1) % n; break; }
    }
    if (!fx) {
      fx = s.feedback[s.feedbackCursor % n];
      s.feedbackCursor = (s.feedbackCursor + 1) % n;
    }
    fx.active = true;
    fx.t = 0;
    fx.dur = Math.max(0.1, s.feedbackSeconds);
    fx.x = npc.x;
    fx.y = npc.y + npc.height + 0.35;
    fx.z = npc.z;
    if (fx.textures && fx.material) {
      var tex = (npc.greetCount % 2 === 0) ? fx.textures[1] : fx.textures[0];
      if (tex) { fx.material.map = tex; }
    }
    fx.sprite.visible = true;
    fx.sprite.position.set(fx.x, fx.y, fx.z);
    fx.sprite.scale.set(0.5, 0.5, 1);
    if (fx.material) { fx.material.opacity = 1; }
  }

  function updateFeedback(s, h) {
    for (var i = 0; i < s.feedback.length; i++) {
      var f = s.feedback[i];
      if (!f.active) { continue; }
      f.t += h;
      var k = f.t / f.dur;
      if (k >= 1) {
        f.active = false;
        f.sprite.visible = false;
        continue;
      }
      f.y += f.vy * h;
      f.sprite.position.set(f.x, f.y, f.z);
      var pop = 0.5 + 0.22 * Math.sin(Math.min(1, k * 3) * Math.PI * 0.5);
      f.sprite.scale.set(pop, pop, 1);
      if (f.material) { f.material.opacity = k < 0.6 ? 1 : Math.max(0, 1 - (k - 0.6) / 0.4); }
    }
  }

  /* ========================================================================
   * 11. NPC 생성 · 배치 · 길 선택
   * ===================================================================== */
  function computeAffinities(s) {
    var graph = s.graph;
    var out = {};
    for (var ti = 0; ti < NPC_TYPES.length; ti++) {
      var type = NPC_TYPES[ti];
      var arr = [];
      for (var i = 0; i < graph.nodes.length; i++) { arr.push(0); }
      for (var ei = 0; ei < graph.edges.length; ei++) {
        var e = graph.edges[ei];
        var w = zoneWeight(type, e.zone);
        arr[e.a] += w;
        arr[e.b] += w;
      }
      out[type] = arr;
    }
    return out;
  }

  function pickSpawnNodes(s, type, n, affinity, used) {
    var nodes = s.graph.nodes;
    var order = [];
    for (var i = 0; i < nodes.length; i++) { order.push(i); }
    var aff = affinity[type] || [];
    order.sort(function (a, b) {
      var d = (aff[b] || 0) - (aff[a] || 0);
      if (d !== 0) { return d; }
      return nodes[a].id < nodes[b].id ? -1 : (nodes[a].id > nodes[b].id ? 1 : a - b);
    });
    var chosen = [];
    var i2;
    /* 1차: 미사용 + 최소 간격 유지 */
    for (i2 = 0; i2 < order.length && chosen.length < n; i2++) {
      var idx = order[i2];
      if (used[idx]) { continue; }
      var ok = true;
      for (var c = 0; c < chosen.length; c++) {
        var a = nodes[idx], b = nodes[chosen[c]];
        if (dist2D(a.x, a.z, b.x, b.z) < s.minSpawnSpacing) { ok = false; break; }
      }
      if (!ok) { continue; }
      chosen.push(idx);
    }
    /* 2차: 간격 완화 */
    if (chosen.length < n) {
      for (i2 = 0; i2 < order.length && chosen.length < n; i2++) {
        var idx2 = order[i2];
        if (used[idx2] || chosen.indexOf(idx2) >= 0) { continue; }
        chosen.push(idx2);
      }
    }
    /* 3차: 노드 부족 시 재사용(같은 노드에 여러 명 — 지터 오프셋) */
    var occurrences = {};
    for (i2 = 0; i2 < chosen.length; i2++) { occurrences[chosen[i2]] = 1; }
    while (chosen.length < n) {
      var pick = order[chosen.length % order.length];
      chosen.push(pick);
      occurrences[pick] = (occurrences[pick] || 1) + 1;
    }
    for (i2 = 0; i2 < chosen.length; i2++) { used[chosen[i2]] = true; }
    return chosen;
  }

  function resolveCounts(options) {
    var minC = DEFAULTS.minCount, maxC = DEFAULTS.maxCount;
    var counts = { child: 0, adult: 0, dog_walker: 0 };
    var custom = options.counts && typeof options.counts === 'object';
    if (custom) {
      var c = Math.max(0, Math.round(toNum(options.counts.child, 0)));
      var a = Math.max(0, Math.round(toNum(options.counts.adult, 0)));
      var d = Math.max(0, Math.round(toNum(options.counts.dog_walker, 0)));
      var total = c + a + d;
      if (total > 0) {
        if (total > 40) {
          var k = 40 / total;
          c = Math.floor(c * k); a = Math.floor(a * k); d = Math.floor(d * k);
          if (c + a + d < 1) { c = 1; }
        }
        counts.child = c; counts.adult = a; counts.dog_walker = d;
        return counts;
      }
    }
    var n = Math.round(toNum(options.count, DEFAULTS.count));
    n = clamp(n, minC, maxC);
    var base = Math.round(n / 3);
    counts.child = base;
    counts.adult = base;
    counts.dog_walker = n - base - base;
    if (counts.dog_walker < 0) { counts.dog_walker = 0; }
    return counts;
  }

  function groundAt(s, x, z, hint) {
    if (s.getGroundHeight) {
      try {
        var g = s.getGroundHeight(x, z);
        if (isFiniteNum(g)) { return g; }
      } catch (e) { /* noop */ }
    }
    return isFiniteNum(hint) ? hint : 0;
  }

  function assignEdge(s, npc, nodeIdx) {
    var graph = s.graph;
    var node = graph.nodes[nodeIdx];
    if (!node) { return; }
    var adj = node.adj || [];
    if (!adj.length) {
      npc.fromNode = nodeIdx; npc.toNode = nodeIdx; npc.edgeIdx = -1; npc.edgeId = null;
      return;
    }
    var prev = npc.fromNode;
    var list = [];
    var total = 0;
    for (var i = 0; i < adj.length; i++) {
      var ei = adj[i];
      var e = graph.edges[ei];
      var other = e.a === nodeIdx ? e.b : e.a;
      var w = zoneWeight(npc.type, e.zone);
      if (other === prev && adj.length > 1) { w *= 0.15; }
      if (w < 0.02) { w = 0.02; }
      list.push({ ei: ei, other: other, w: w });
      total += w;
    }
    var r = s.rng() * total;
    var pick = list[list.length - 1];
    for (var k = 0; k < list.length; k++) {
      r -= list[k].w;
      if (r <= 0) { pick = list[k]; break; }
    }
    npc.fromNode = nodeIdx;
    npc.toNode = pick.other;
    npc.edgeIdx = pick.ei;
    npc.edgeId = graph.edges[pick.ei].id;
  }

  function createNpc(s, type, profile, id, spawnNodeIdx, ordinal, jitterX, jitterZ) {
    var T = s.THREE;
    var graph = s.graph;
    var node = graph.nodes[spawnNodeIdx];
    var group = new T.Group();
    if (group.name !== undefined) { group.name = id; }
    var sx = node.x + (jitterX || 0);
    var sz = node.z + (jitterZ || 0);
    var npc = {
      id: id, index: s.npcs.length, type: type, name: profile.name, dogName: profile.dogName || null,
      profile: profile, group: group,
      height: profile.height, bubbleY: profile.height + 0.34,
      speed: Math.max(0.2, toNum(profile.speed, 1.25)),
      cadence: type === 'child' ? 11.0 : (type === 'dog_walker' ? 8.8 : 9.0),
      x: sx, z: sz, y: groundAt(s, sx, sz, node.y),
      yaw: 0, yawTarget: 0,
      fromNode: -1, toNode: spawnNodeIdx, edgeIdx: -1, edgeId: null,
      phase: s.rng() * TAU, walkBlend: 1, seedPhase: s.rng() * TAU,
      dogSide: (ordinal % 2 === 0) ? 1 : -1,
      pauseTimer: 0, waveTimer: 0,
      cooldownUntil: 0, cooldownRemaining: 0, greetCount: 0, friendship: 0,
      lastLine: null, lastReply: null, previewLine: '안녕하세요!',
      bubbleVisible: false, bubbleKey: '', bubbleText: '', bubbleHoldUntil: -1,
      inGreetRange: false, distanceToPlayer: Infinity,
      parts: null, dog: null,
      bubbleSprite: null, bubbleTexture: null, bubbleMat: null, bubbleCanvas: null, bubbleCtx: null,
      leashLine: null, leashGeo: null, leashAttr: null, leashMat: null,
      _px: 0, _pz: 0, _moving: false
    };
    npc.parts = buildHuman(s, npc);
    if (type === 'dog_walker') {
      npc.dog = buildDog(s, npc);
      buildLeash(s, npc);
    }
    createBubbleSprite(s, npc);
    assignEdge(s, npc, spawnNodeIdx);
    var nt = graph.nodes[npc.toNode];
    var ddx = nt.x - npc.x, ddz = nt.z - npc.z;
    npc.yawTarget = (Math.abs(ddx) + Math.abs(ddz) > 1e-6) ? Math.atan2(ddx, ddz) : 0;
    npc.yaw = npc.yawTarget;
    group.position.set(npc.x, npc.y, npc.z);
    group.rotation.y = npc.yaw;
    s.root.add(group);
    animateNpc(s, npc, 0);
    return npc;
  }

  function spawnNpcs(s, counts) {
    var affinity = computeAffinities(s);
    var used = {};
    var ordinal = 0;
    var idCounter = 0;
    for (var ti = 0; ti < NPC_TYPES.length; ti++) {
      var type = NPC_TYPES[ti];
      var n = counts[type] || 0;
      if (n <= 0) { continue; }
      var picks = pickSpawnNodes(s, type, n, affinity, used);
      var seenOnNode = {};
      var pool = PROFILES[type];
      for (var k = 0; k < picks.length; k++) {
        var nodeIdx = picks[k];
        var occ = seenOnNode[nodeIdx] || 0;
        seenOnNode[nodeIdx] = occ + 1;
        var jx = 0, jz = 0;
        if (occ > 0) {
          var ang = (ordinal * 2.399963) % TAU;
          jx = Math.cos(ang) * (0.7 + 0.35 * (occ - 1));
          jz = Math.sin(ang) * (0.7 + 0.35 * (occ - 1));
        }
        var profile = pool[k % pool.length];
        ordinal++;
        idCounter++;
        var npc = createNpc(s, type, profile, 'npc_' + pad2(idCounter), nodeIdx, ordinal, jx, jz);
        s.npcs.push(npc);
      }
    }
  }

  /* ========================================================================
   * 12. 이동 · 분리 · 애니메이션
   * ===================================================================== */
  function clampToCorridor(s, a) {
    if (a.edgeIdx < 0 || a.fromNode < 0 || a.fromNode === a.toNode) { return; }
    var A = s.graph.nodes[a.fromNode], B = s.graph.nodes[a.toNode];
    var ex = B.x - A.x, ez = B.z - A.z;
    var len2 = ex * ex + ez * ez;
    if (len2 < 1e-9) { return; }
    var t = ((a.x - A.x) * ex + (a.z - A.z) * ez) / len2;
    if (t < -0.05 || t > 1.05) { return; }
    var tc = t < 0 ? 0 : (t > 1 ? 1 : t);
    var px = A.x + ex * tc, pz = A.z + ez * tc;
    var ox = a.x - px, oz = a.z - pz;
    var off = Math.sqrt(ox * ox + oz * oz);
    if (off < 1e-9) { return; }
    var e = s.graph.edges[a.edgeIdx];
    var maxOff = e && e.isCrosswalk ? Math.max(s.maxPathOffset, 1.6) : s.maxPathOffset;
    if (off > maxOff) {
      var k = maxOff / off;
      a.x = px + ox * k;
      a.z = pz + oz * k;
    }
  }

  function animateNpc(s, a, t) {
    var p = a.parts;
    if (!p) { return; }
    var ph = a.phase;
    var blend = a.walkBlend;
    var legSwing = Math.sin(ph) * p.legAmp * blend;
    p.legL.rotation.x = legSwing;
    p.legR.rotation.x = -legSwing;
    var armSwing = Math.sin(ph) * p.armAmp * blend;
    p.armL.rotation.x = -armSwing;
    p.armL.rotation.z = p.armLBaseZ;
    var armRX = armSwing;
    var armRZ = p.armRBaseZ;
    var headRX = 0, headRY = 0;
    if (a.waveTimer > 0) {
      var elapsed = Math.max(0, s.waveSeconds - a.waveTimer);
      var env = Math.min(1, elapsed * 6) * Math.min(1, a.waveTimer * 5);
      var wob = Math.sin(elapsed * 17) * 0.24;
      armRX = armRX * (1 - env) + (-2.45 + wob * 0.9) * env;
      armRZ = armRZ * (1 - env) + (p.armRBaseZ - 0.38 + wob) * env;
      headRX = Math.sin(elapsed * 9) * 0.11 * env;
      headRY = Math.sin(elapsed * 4.5) * 0.07 * env;
    }
    p.armR.rotation.x = armRX;
    p.armR.rotation.z = armRZ;
    p.head.rotation.x = headRX;
    p.head.rotation.y = headRY;

    if (a.type === 'dog_walker' && a.dog) {
      var d = a.dog;
      var dp = ph * 1.22;
      var dsw = Math.sin(dp) * 0.58 * blend;
      d.legFL.rotation.x = dsw;
      d.legBR.rotation.x = dsw;
      d.legFR.rotation.x = -dsw;
      d.legBL.rotation.x = -dsw;
      d.tail.rotation.z = Math.sin(t * 9.5 + a.seedPhase) * 0.5;
      if (d.head) {
        d.head.position.y = d.headBaseY + Math.sin(dp * 2) * 0.012;
        d.head.rotation.y = Math.sin(t * 1.7 + a.seedPhase) * 0.14;
        d.head.rotation.x = Math.sin(dp * 2 + 0.4) * 0.05;
      }
      var sc = a.profile.dogScale || 1;
      var side = a.dogSide;
      var wx = side * 0.46 + Math.sin(t * 0.8 + a.seedPhase) * 0.10;
      var wz = 0.86 + Math.cos(t * 0.65 + a.seedPhase) * 0.06;
      var bob = Math.abs(Math.sin(dp)) * 0.022 * blend;
      d.group.position.set(wx, bob, wz);
      if (a.leashAttr) {
        var arr = a.leashAttr.array;
        var hx = side * 0.25;
        var hy = a.height * 0.53;
        var hz = 0.14;
        var cx = wx;
        var cy = bob + 0.375 * sc;
        var cz = wz + 0.235 * sc;
        arr[0] = hx; arr[1] = hy; arr[2] = hz;
        arr[3] = (hx + cx) * 0.5; arr[4] = (hy + cy) * 0.5 - 0.10; arr[5] = (hz + cz) * 0.5;
        arr[6] = cx; arr[7] = cy; arr[8] = cz;
        a.leashAttr.needsUpdate = true;
      }
    }
  }

  function stepSim(h) {
    var s = state;
    var npcs = s.npcs;
    var n = npcs.length;
    if (!n) { updateFeedback(s, h); return; }
    var i, j, a, b;

    var sepR = s.separationRadius;
    var sepR2 = sepR * sepR;
    var sepV = s.separationStrength;
    for (i = 0; i < n; i++) { npcs[i]._px = 0; npcs[i]._pz = 0; }

    if (sepV > 0 && sepR > 0) {
      for (i = 0; i < n; i++) {
        a = npcs[i];
        for (j = i + 1; j < n; j++) {
          b = npcs[j];
          var dx = b.x - a.x, dz = b.z - a.z;
          var d2 = dx * dx + dz * dz;
          if (d2 >= sepR2 || d2 < 1e-10) { continue; }
          var d = Math.sqrt(d2);
          var push = (sepR - d) / sepR;
          var k = (push * sepV) / d;
          a._px -= dx * k; a._pz -= dz * k;
          b._px += dx * k; b._pz += dz * k;
          /* 가로 방향 패싱 바이어스(서로 반대 방향) */
          var lat = (push * sepV * 0.45) / d;
          var tx = -dz * lat, tz = dx * lat;
          a._px += tx; a._pz += tz;
          b._px -= tx; b._pz -= tz;
        }
      }
    }

    /* 엣지를 따라 이동 */
    for (i = 0; i < n; i++) {
      a = npcs[i];
      if (a.pauseTimer > 0) { a.pauseTimer = Math.max(0, a.pauseTimer - h); }
      if (a.waveTimer > 0) { a.waveTimer = Math.max(0, a.waveTimer - h); }
      var moved = false;
      if (a.pauseTimer <= 0 && a.edgeIdx >= 0 && a.toNode !== a.fromNode) {
        var to = s.graph.nodes[a.toNode];
        var ex = to.x - a.x, ez = to.z - a.z;
        var elen = Math.sqrt(ex * ex + ez * ez);
        var step = a.speed * h;
        if (elen <= s.arriveRadius + step) {
          a.x = to.x; a.z = to.z;
          assignEdge(s, a, a.toNode);
          var nt = s.graph.nodes[a.toNode];
          var nx = nt.x - a.x, nz = nt.z - a.z;
          if (Math.abs(nx) + Math.abs(nz) > 1e-6) {
            a.yawTarget = Math.atan2(nx, nz);
            moved = true;
          }
        } else if (elen > 1e-9) {
          a.x += (ex / elen) * step;
          a.z += (ez / elen) * step;
          a.yawTarget = Math.atan2(ex, ez);
          moved = true;
        }
      }
      if (!moved && a.waveTimer > 0 && s.player) {
        a.yawTarget = Math.atan2(s.player.x - a.x, s.player.z - a.z);
      }
      a._moving = moved;
      if (a._px !== 0 || a._pz !== 0) {
        a.x += a._px * h;
        a.z += a._pz * h;
      }
    }

    /* 경로 회랑(인도/횡단보도 폭) 안으로 제한 */
    for (i = 0; i < n; i++) { clampToCorridor(s, npcs[i]); }

    /* 하드 겹침 해소 (프레임당 NPC별 이동 예산으로 급격한 튐 방지) */
    var hs = s.hardSeparation;
    if (hs > 0) {
      var hBudget = s.hardSeparationBudget;
      for (i = 0; i < n; i++) { npcs[i]._hb = hBudget; }
      for (var iter = 0; iter < 2; iter++) {
        for (i = 0; i < n; i++) {
          a = npcs[i];
          for (j = i + 1; j < n; j++) {
            b = npcs[j];
            var hx = b.x - a.x, hz = b.z - a.z;
            var hd2 = hx * hx + hz * hz;
            if (hd2 >= hs * hs) { continue; }
            var hd = Math.sqrt(hd2);
            var ux, uz;
            if (hd < 1e-6) {
              var ang = (i * 7 + j * 13) * 0.6180339887 * Math.PI;
              ux = Math.cos(ang); uz = Math.sin(ang);
            } else {
              ux = hx / hd; uz = hz / hd;
            }
            var need = (hs - hd) * 0.5;
            if (need <= 1e-6) { continue; }
            var mvA = Math.min(need, a._hb);
            var mvB = Math.min(need, b._hb);
            if (mvA > 0) { a.x -= ux * mvA; a.z -= uz * mvA; a._hb -= mvA; }
            if (mvB > 0) { b.x += ux * mvB; b.z += uz * mvB; b._hb -= mvB; }
          }
        }
      }
    }

    /* 자세·지면·애니메이션 */
    for (i = 0; i < n; i++) {
      a = npcs[i];
      var dy = wrapAngle(a.yawTarget - a.yaw);
      a.yaw += dy * Math.min(1, s.turnRate * h);
      if (Math.abs(dy) < 0.0005) { a.yaw = a.yawTarget; }
      a.yaw = wrapAngle(a.yaw);

      var targetBlend = a._moving ? 1 : 0;
      a.walkBlend += (targetBlend - a.walkBlend) * Math.min(1, 10 * h);
      if (a.walkBlend < 0.001) { a.walkBlend = 0; }
      if (a.walkBlend > 1) { a.walkBlend = 1; }
      a.phase += h * a.speed * a.cadence * (0.35 + 0.65 * a.walkBlend);

      if (s.getGroundHeight) {
        a.y = groundAt(s, a.x, a.z, a.y);
      } else if (a.edgeIdx >= 0 && a.fromNode >= 0) {
        var A = s.graph.nodes[a.fromNode], B = s.graph.nodes[a.toNode];
        var ellen = s.graph.edges[a.edgeIdx].length || 1;
        var rdx = B.x - a.x, rdz = B.z - a.z;
        var rem = Math.sqrt(rdx * rdx + rdz * rdz);
        var pr = clamp(1 - rem / ellen, 0, 1);
        a.y = A.y + (B.y - A.y) * pr;
      } else {
        a.y = s.graph.nodes[a.toNode] ? s.graph.nodes[a.toNode].y : 0;
      }

      a.group.position.set(a.x, a.y, a.z);
      a.group.rotation.y = a.yaw;
      animateNpc(s, a, s.time);
    }

    updateFeedback(s, h);
  }

  /* ========================================================================
   * 13. 말풍선 자동 표시 · 인사하기
   * ===================================================================== */
  function updateBubbles(now) {
    var s = state;
    if (!s.initialized) { return; }
    ensurePack(s);
    var player = s.player;
    var active = 0;
    for (var i = 0; i < s.npcs.length; i++) {
      var npc = s.npcs[i];
      var d = Infinity, inRange = false;
      if (player) {
        d = dist2D(npc.x, npc.z, player.x, player.z);
        inRange = d <= s.greetRadius + 1e-9;
      }
      npc.distanceToPlayer = d;
      npc.inGreetRange = inRange;
      var cdRemain = npc.cooldownUntil - now;
      if (cdRemain < 0) { cdRemain = 0; }
      npc.cooldownRemaining = r4(cdRemain);
      var hold = npc.bubbleHoldUntil > now;
      var text = null, key = '';
      if (hold && npc.lastLine) {
        text = npc.lastLine;
        key = 's:' + text;
      } else if (inRange) {
        if (cdRemain <= 1e-9) {
          text = npc.previewLine;
          key = 'h:' + text;
        } else {
          text = BUBBLE_COOLDOWN_TEXT;
          key = 'c';
        }
      }
      var vis = !!text;
      npc.bubbleVisible = vis;
      if (vis) {
        active++;
        if (key !== npc.bubbleKey) {
          npc.bubbleKey = key;
          npc.bubbleText = text;
          drawBubble(s, npc, text);
        }
      } else {
        npc.bubbleKey = '';
        npc.bubbleText = '';
      }
      if (npc.bubbleSprite) { npc.bubbleSprite.visible = vis; }
    }
    s.stats.activeBubbles = active;
  }

  function failResult(reason, npc, remain, dist) {
    var s = state;
    return {
      ok: false,
      reason: reason,
      npcId: npc ? npc.id : null,
      type: npc ? npc.type : null,
      name: npc ? npc.name : null,
      dogName: npc ? npc.dogName : null,
      line: null,
      replyLine: null,
      reward: { points: 0, coins: 0 },
      friendshipDelta: 0,
      popularityDelta: 0,
      friendship: npc ? npc.friendship : 0,
      cooldownRemaining: r4(remain || 0),
      cooldownMs: Math.round((remain || 0) * 1000),
      totalGreetings: s.stats.totalGreetings,
      neighborhoodPopularity: s.stats.neighborhoodPopularity,
      distance: (dist === undefined || dist === null || !isFinite(dist)) ? null : r4(dist)
    };
  }

  function greetNearest(playerPos, ctx) {
    var s = state;
    if (!s.initialized) { return failResult('not_initialized', null, 0, null); }
    var p = normalizePlayerPos(playerPos);
    if (!p) { return failResult('invalid_player_position', null, 0, null); }
    var now = s.time;
    if (ctx && isFiniteNum(ctx.time)) {
      now = ctx.time;
      if (now > s.time) { s.time = now; }
    }
    s.player = p;

    var best = null, bestD = Infinity;
    var nearAny = null, nearAnyD = Infinity, nearAnyRemain = 0;
    for (var i = 0; i < s.npcs.length; i++) {
      var npc = s.npcs[i];
      var d = dist2D(npc.x, npc.z, p.x, p.z);
      if (d > s.greetRadius + 1e-9) { continue; }
      var remain = npc.cooldownUntil - now;
      if (remain < 0) { remain = 0; }
      if (d < nearAnyD) { nearAnyD = d; nearAny = npc; nearAnyRemain = remain; }
      if (remain <= 1e-9 && d < bestD) { bestD = d; best = npc; }
    }
    if (!best) {
      if (nearAny) { updateBubbles(now); return failResult('cooldown', nearAny, nearAnyRemain, nearAnyD); }
      updateBubbles(now);
      return failResult('out_of_range', null, 0, null);
    }

    var chosen = pickGreeting(s, best);
    var points = s.rewardMin + Math.floor(s.rng() * (s.rewardMax - s.rewardMin + 1));
    var coins = s.rewardMin + Math.floor(s.rng() * (s.rewardMax - s.rewardMin + 1));
    points = clamp(points, s.rewardMin, s.rewardMax);
    coins = clamp(coins, s.rewardMin, s.rewardMax);
    var fDelta = s.friendshipPerGreet;
    var pDelta = s.popularityPerGreet;

    best.greetCount += 1;
    best.friendship += fDelta;
    best.cooldownUntil = now + s.cooldownSeconds;
    best.lastLine = chosen.text;
    best.lastReply = chosen.reply;
    best.pauseTimer = Math.max(best.pauseTimer, s.pauseSeconds);
    best.waveTimer = s.waveSeconds;
    best.bubbleHoldUntil = now + s.bubbleHoldSeconds;
    best.yawTarget = Math.atan2(p.x - best.x, p.z - best.z);

    s.stats.totalGreetings += 1;
    s.stats.neighborhoodPopularity += pDelta;
    s.stats.totalFriendship += fDelta;
    s.stats.totalPoints += points;
    s.stats.totalCoins += coins;

    spawnFeedback(s, best);
    best.previewLine = previewFor(s, best);
    best.bubbleKey = '';
    updateBubbles(now);

    var result = {
      ok: true,
      npcId: best.id,
      type: best.type,
      name: best.name,
      dogName: best.dogName,
      line: chosen.text,
      replyLine: chosen.reply,
      reward: { points: points, coins: coins },
      friendshipDelta: fDelta,
      popularityDelta: pDelta,
      friendship: best.friendship,
      cooldownRemaining: s.cooldownSeconds,
      cooldownMs: Math.round(s.cooldownSeconds * 1000),
      totalGreetings: s.stats.totalGreetings,
      neighborhoodPopularity: s.stats.neighborhoodPopularity,
      distance: r4(bestD)
    };
    if (typeof s.options.onGreet === 'function') {
      try { s.options.onGreet(result, ctx || null); } catch (e) { /* 리스너 오류는 무시 */ }
    }
    return result;
  }

  function getNearestGreetable(playerPos) {
    var s = state;
    if (!s.initialized) { return null; }
    var p = normalizePlayerPos(playerPos);
    if (!p) { return null; }
    var now = s.time;
    var best = null, bestD = Infinity;
    for (var i = 0; i < s.npcs.length; i++) {
      var npc = s.npcs[i];
      var d = dist2D(npc.x, npc.z, p.x, p.z);
      if (d > s.greetRadius + 1e-9) { continue; }
      if (now < npc.cooldownUntil - 1e-9) { continue; }
      if (d < bestD) { bestD = d; best = npc; }
    }
    if (!best) { return null; }
    return {
      npcId: best.id,
      type: best.type,
      name: best.name,
      dogName: best.dogName,
      distance: r4(bestD),
      previewLine: best.previewLine,
      cooldownRemaining: 0
    };
  }

  /* ========================================================================
   * 14. 공개 API
   * ===================================================================== */
  function init(options) {
    options = options || {};
    if (state.initialized && state.root) { dispose(); }

    var T = options.THREE ||
      (typeof window !== 'undefined' && window && window.THREE) ||
      (SCOPE && SCOPE.THREE) || null;
    if (!T) {
      throw new Error('V7NpcSystem.init: THREE is required. Pass { THREE } or load three.js on window.THREE first.');
    }

    state = createEmptyState();
    var s = state;
    s.THREE = T;
    s.options = options;
    s.rng = mulberry32(toNum(options.seed, DEFAULTS.seed));
    s.greetRadius = clamp(toNum(options.greetRadius, DEFAULTS.greetRadius), DEFAULTS.greetRadiusMin, DEFAULTS.greetRadiusMax);

    var cd = toNum(options.cooldownSeconds, NaN);
    if (!isFiniteNum(cd) && isFiniteNum(options.cooldownMs)) { cd = options.cooldownMs / 1000; }
    if (!isFiniteNum(cd)) { cd = DEFAULTS.cooldownSeconds; }
    s.cooldownSeconds = Math.max(0, cd);

    s.rewardMin = Math.max(0, Math.round(toNum(options.rewardMin, DEFAULTS.rewardMin)));
    s.rewardMax = Math.max(s.rewardMin, Math.round(toNum(options.rewardMax, DEFAULTS.rewardMax)));
    s.friendshipPerGreet = toNum(options.friendshipPerGreet, DEFAULTS.friendshipPerGreet);
    s.popularityPerGreet = toNum(options.popularityPerGreet, DEFAULTS.popularityPerGreet);
    s.separationRadius = Math.max(0.1, toNum(options.separationRadius, DEFAULTS.separationRadius));
    s.separationStrength = Math.max(0, toNum(options.separationStrength, DEFAULTS.separationStrength));
    s.hardSeparation = Math.max(0, toNum(options.hardSeparation, DEFAULTS.hardSeparation));
    s.hardSeparationBudget = Math.max(0.02, toNum(options.hardSeparationBudget, DEFAULTS.hardSeparationBudget));
    s.maxPathOffset = Math.max(0.2, toNum(options.maxPathOffset, DEFAULTS.maxPathOffset));
    s.turnRate = Math.max(0.1, toNum(options.turnRate, DEFAULTS.turnRate));
    s.arriveRadius = Math.max(0.05, toNum(options.arriveRadius, DEFAULTS.arriveRadius));
    s.minSpawnSpacing = Math.max(0, toNum(options.minSpawnSpacing, DEFAULTS.minSpawnSpacing));
    s.castShadow = options.castShadow === true;
    s.bubbleHoldSeconds = Math.max(0, toNum(options.bubbleHoldSeconds, DEFAULTS.bubbleHoldSeconds));
    s.waveSeconds = Math.max(0.1, toNum(options.waveSeconds, DEFAULTS.waveSeconds));
    s.pauseSeconds = Math.max(0, toNum(options.pauseSeconds, DEFAULTS.pauseSeconds));
    s.feedbackSeconds = Math.max(0.1, toNum(options.feedbackSeconds, DEFAULTS.feedbackSeconds));
    s.maxSimDt = Math.max(0.01, toNum(options.maxSimDt, DEFAULTS.maxSimDt));
    s.maxStep = Math.max(0.005, toNum(options.maxStep, DEFAULTS.maxStep));
    s.getGroundHeight = typeof options.getGroundHeight === 'function' ? options.getGroundHeight : null;
    s.scene = options.scene || null;
    s.requestedCount = toNum(options.count, DEFAULTS.count);

    createSharedAssets(s);
    s.canDom = hasDomCanvas(T);

    s.root = new T.Group();
    if (s.root.name !== undefined) { s.root.name = 'V7NpcRoot'; }
    if (s.scene && typeof s.scene.add === 'function') {
      s.scene.add(s.root);
      s.sceneAttached = true;
    }

    s.graph = buildGraph(s, options);
    s.hasWaypointY = !!s.graph.hasY;
    s.counts = resolveCounts(options);

    spawnNpcs(s, s.counts);
    createFeedbackPool(s);

    if (options.greetingPack !== undefined && options.greetingPack !== null) {
      var norm = normalizeGreetingPack(options.greetingPack);
      if (norm.totalLines > 0) {
        s.packOverride = options.greetingPack;
        s.packOverrideNorm = norm;
      }
    }
    ensurePack(s);
    refreshPreviews(s);
    s.initialized = true;
    updateBubbles(0);
    return api;
  }

  function update(dt, playerPos, elapsedTime) {
    var s = state;
    if (!s.initialized) { return null; }
    var rawDt = toNum(dt, 0);
    if (rawDt < 0) { rawDt = 0; }

    if (isFiniteNum(elapsedTime)) { s.time = elapsedTime; }
    else { s.time += rawDt; }

    var simDt = Math.min(rawDt, s.maxSimDt);
    var guard = 0;
    while (simDt > 1e-7 && guard < 64) {
      var h = Math.min(simDt, s.maxStep);
      stepSim(h);
      simDt -= h;
      guard++;
    }

    if (playerPos !== undefined && playerPos !== null) {
      var p = normalizePlayerPos(playerPos);
      if (p) { s.player = p; }
    }
    updateBubbles(s.time);
    return getStats();
  }

  function setGreetingPack(pack) {
    var s = state;
    if (pack === null || pack === undefined) {
      s.packOverride = null;
      s.packOverrideNorm = null;
      ensurePack(s);
      refreshPreviews(s);
      if (s.initialized) { updateBubbles(s.time); }
      return {
        ok: true, cleared: true, source: s.activeSource,
        lineCount: s.activeNorm ? s.activeNorm.totalLines : 0,
        replyCount: s.activeNorm ? s.activeNorm.totalReplies : 0
      };
    }
    var norm = normalizeGreetingPack(pack);
    if (norm.totalLines === 0) {
      return { ok: false, error: 'empty_or_invalid_pack' };
    }
    s.packOverride = pack;
    s.packOverrideNorm = norm;
    ensurePack(s);
    refreshPreviews(s);
    if (s.initialized) { updateBubbles(s.time); }
    return {
      ok: true, source: 'setGreetingPack',
      lineCount: norm.totalLines, replyCount: norm.totalReplies,
      types: {
        child: norm.lines.child.length, adult: norm.lines.adult.length,
        dog_walker: norm.lines.dog_walker.length, default: norm.lines.default.length
      },
      replyTypes: {
        child: norm.replies.child.length, adult: norm.replies.adult.length,
        dog_walker: norm.replies.dog_walker.length, default: norm.replies.default.length
      }
    };
  }

  function getGreetingPackInfo() {
    var s = state;
    var norm = s.initialized ? ensurePack(s) : (s.packOverrideNorm || null);
    return {
      source: s.initialized ? s.activeSource : (s.packOverride ? 'setGreetingPack' : 'builtin'),
      hasOverride: !!s.packOverride,
      hasGlobal: getGlobalPack() !== undefined && getGlobalPack() !== null,
      lineCount: norm ? norm.totalLines : BUILTIN_NORM.totalLines,
      replyCount: norm ? norm.totalReplies : BUILTIN_NORM.totalReplies,
      types: norm ? {
        child: norm.lines.child.length, adult: norm.lines.adult.length,
        dog_walker: norm.lines.dog_walker.length, default: norm.lines.default.length
      } : null
    };
  }

  function getStats() {
    var s = state;
    var counts = { child: 0, adult: 0, dog_walker: 0 };
    for (var i = 0; i < s.npcs.length; i++) { counts[s.npcs[i].type]++; }
    var norm = s.initialized ? (s.activeNorm || ensurePack(s)) : null;
    return {
      version: VERSION,
      initialized: !!s.initialized,
      time: r3(s.time),
      npcCount: s.npcs.length,
      countsByType: counts,
      waypointCount: s.graph ? s.graph.nodes.length : 0,
      walkableEdgeCount: s.graph ? s.graph.edges.length : 0,
      blockedRoadEdgeCount: s.graph ? s.graph.blockedRoadEdges : 0,
      droppedEdgeCount: s.graph ? s.graph.droppedEdges : 0,
      usedDefaultWaypoints: s.graph ? !!s.graph.usedDefaultWaypoints : false,
      greetRadius: s.greetRadius,
      cooldownSeconds: s.cooldownSeconds,
      rewardRange: [s.rewardMin, s.rewardMax],
      totalGreetings: s.stats.totalGreetings,
      neighborhoodPopularity: s.stats.neighborhoodPopularity,
      totalFriendship: s.stats.totalFriendship,
      totalRewards: { points: s.stats.totalPoints, coins: s.stats.totalCoins },
      activeBubbles: s.stats.activeBubbles,
      greetingPackSource: s.initialized ? s.activeSource : 'builtin',
      greetingLineCount: norm ? norm.totalLines : BUILTIN_NORM.totalLines,
      meshes: s.meshCount,
      sprites: s.spriteCount,
      lines: s.lineCount,
      sharedGeometries: s.sharedGeoCount,
      geometries: s.geometries.length,
      materials: s.materials.length,
      textures: s.textures.length,
      sceneAttached: !!s.sceneAttached
    };
  }

  function getNpcSnapshots() {
    var s = state;
    var out = [];
    for (var i = 0; i < s.npcs.length; i++) {
      var a = s.npcs[i];
      var edge = a.edgeIdx >= 0 && s.graph ? s.graph.edges[a.edgeIdx] : null;
      out.push({
        id: a.id,
        type: a.type,
        name: a.name,
        dogName: a.dogName,
        x: r4(a.x), y: r4(a.y), z: r4(a.z),
        yaw: r4(a.yaw),
        speed: a.speed,
        waypointFrom: (s.graph && a.fromNode >= 0) ? s.graph.nodes[a.fromNode].id : null,
        waypointTo: (s.graph && a.toNode >= 0) ? s.graph.nodes[a.toNode].id : null,
        edgeId: a.edgeId,
        edgeType: edge ? edge.type : null,
        edgeZone: edge ? edge.zone : null,
        isCrosswalk: edge ? !!edge.isCrosswalk : false,
        inGreetRange: a.inGreetRange,
        bubbleVisible: a.bubbleVisible,
        bubbleText: a.bubbleVisible ? a.bubbleText : '',
        onCooldown: a.cooldownRemaining > 0,
        cooldownRemaining: a.cooldownRemaining,
        greetable: a.inGreetRange && a.cooldownRemaining <= 0,
        friendship: a.friendship,
        greetCount: a.greetCount,
        lastLine: a.lastLine,
        previewLine: a.previewLine,
        hasDog: a.type === 'dog_walker',
        hasLeash: !!a.leashLine,
        hasBubbleSprite: !!a.bubbleSprite
      });
    }
    return out;
  }

  function getGraph() {
    var s = state;
    if (!s.graph) { return null; }
    return {
      waypoints: s.graph.nodes.map(function (n) {
        return { id: n.id, x: n.x, z: n.z, y: n.y, zone: n.zone, degree: n.adj.length };
      }),
      edges: s.graph.edges.map(function (e) {
        return {
          id: e.id, a: s.graph.nodes[e.a].id, b: s.graph.nodes[e.b].id,
          type: e.type, zone: e.zone, isCrosswalk: !!e.isCrosswalk, length: r3(e.length)
        };
      }),
      blockedRoadEdgeCount: s.graph.blockedRoadEdges,
      droppedEdgeCount: s.graph.droppedEdges
    };
  }

  function getDefaultGraph() {
    var wps = [], eds = [];
    for (var i = 0; i < DEFAULT_WAYPOINTS.length; i++) {
      var w = DEFAULT_WAYPOINTS[i];
      wps.push({ id: w.id, x: w.x, z: w.z, zone: w.zone });
    }
    for (var j = 0; j < DEFAULT_EDGES.length; j++) {
      var e = DEFAULT_EDGES[j];
      eds.push({ a: e.a, b: e.b, type: e.type, zone: e.zone, isCrosswalk: !!e.isCrosswalk });
    }
    return { waypoints: wps, edges: eds };
  }

  function getRoot() { return state.root; }

  function dispose() {
    var s = state;
    if (!s.root && !s.initialized) { return { ok: true, alreadyDisposed: true }; }
    var root = s.root;
    if (root) {
      if (root.parent && typeof root.parent.remove === 'function') { root.parent.remove(root); }
      else if (s.scene && typeof s.scene.remove === 'function') { s.scene.remove(root); }
    }
    var i;
    for (i = 0; i < s.geometries.length; i++) { safeDispose(s.geometries[i]); }
    for (i = 0; i < s.materials.length; i++) { safeDispose(s.materials[i]); }
    for (i = 0; i < s.textures.length; i++) { safeDispose(s.textures[i]); }
    for (i = 0; i < s.spriteMaterials.length; i++) { safeDispose(s.spriteMaterials[i]); }
    var summary = {
      ok: true, disposed: true,
      npcs: s.npcs.length,
      geometries: s.geometries.length,
      materials: s.materials.length + s.spriteMaterials.length,
      textures: s.textures.length,
      sprites: s.spriteCount
    };
    state = createEmptyState();
    return summary;
  }

  /* ========================================================================
   * 15. 전역 인터페이스
   * ===================================================================== */
  var api = {
    VERSION: VERSION,
    version: VERSION,
    greetRadiusRange: [DEFAULTS.greetRadiusMin, DEFAULTS.greetRadiusMax],
    TYPE_LABELS: TYPE_LABEL,
    BUILTIN_GREETINGS: BUILTIN_PACK,
    init: init,
    update: update,
    greetNearest: greetNearest,
    getNearestGreetable: getNearestGreetable,
    setGreetingPack: setGreetingPack,
    getGreetingPackInfo: getGreetingPackInfo,
    getStats: getStats,
    getNpcSnapshots: getNpcSnapshots,
    getGraph: getGraph,
    getDefaultGraph: getDefaultGraph,
    getRoot: getRoot,
    dispose: dispose,
    isInitialized: function () { return !!state.initialized; }
  };
  try {
    Object.defineProperty(api, 'initialized', {
      get: function () { return !!state.initialized; },
      enumerable: true
    });
  } catch (e) { /* noop */ }

  return api;
});
