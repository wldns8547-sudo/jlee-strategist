/* ==========================================================================
 * 우리동네 강아지 산책 v6 — 카탈로그 상수 테이블 (window.V6_CATALOG_DATA)
 *  · 견종 / 상점 아이템·가격·효과 / 날씨·시간대·기온 프리셋 / 상태 보정 / NPC 대사
 *  · 코어 로직(js/v6_*.js)은 이 테이블만 읽는다. 같은 내용의 JSON 미러:
 *    data/v6_catalog_data.json (1:1 교체용 — 스키마는 README.md 참조)
 *  · 아이템 아이콘 슬롯: iconUrl(기본 null, SVG/PNG 경로) + iconFallback(이모지/텍스트)
 * ========================================================================== */
window.V6_CATALOG_DATA = {
  meta: {
    schemaVersion: "1.0.0",
    locale: "ko-KR",
    note: "모든 수치는 로컬 목업용 기본값입니다. 단위는 필드명에 접미사로 표기(min=분, sec=초, M=m, C=섭씨)."
  },

  /* ---------------------------------------------------------------- 견종 */
  breeds: [
    {
      id: "shiba", name: "시바견", icon: "🐕", desc: "체구는 작지만 기운찬 시바견",
      model: { s: 1.0, body: "#d98a3d", belly: "#f6e8cb", ear: "#c27a32", collar: "#2f80d1", earType: "point", tailType: "curl", snout: 0.1, fluff: 0 }
    },
    {
      id: "poodle", name: "푸들", icon: "🐩", desc: "곱슬곱슬 붙임성 많은 푸들",
      model: { s: 0.86, body: "#e7c093", belly: "#f8ecd9", ear: "#f0d3ad", collar: "#d7476e", earType: "drop", tailType: "pom", snout: 0.088, fluff: 1 }
    },
    {
      id: "maltese", name: "말티즈", icon: "🐶", desc: "작고 하얀 말티즈",
      model: { s: 0.66, body: "#f7f4ec", belly: "#ffffff", ear: "#efeae0", collar: "#ff8fab", earType: "tiny", tailType: "plume", snout: 0.062, fluff: 1 }
    },
    {
      id: "golden", name: "골든리트리버", icon: "🦮", desc: "큼직하고 다정한 골든리트리버",
      model: { s: 1.28, body: "#d59e45", belly: "#f2d9a4", ear: "#b88235", collar: "#2d9e6b", earType: "floppy", tailType: "feather", snout: 0.135, fluff: 0 }
    }
  ],

  /* ---------------------------------------------------------------- 상점 아이템
   * category: "consumable"(소모품) | "gear"(장착 장비, slot 필수) | "toy"(한 번 사면 계속 쓰는 장난감)
   * slot: "stroller" | "outfit" | "raincoat" | "umbrella" | null
   * effect: 상태 수치 가감(포인트) 또는 장비 보정값
   */
  items: [
    {
      id: "snack", name: "간식", category: "consumable", slot: null, price: 2,
      sponsorSlotId: "spon_branded_treat_item", brandBadge: "",
      iconUrl: null, iconFallback: "🦴",
      desc: "맛있는 뼈다귀 간식 · 포만감 +25, 기분 +5",
      effect: { satiety: 25, mood: 5 }, cooldownSec: 1
    },
    {
      id: "water", name: "생수", category: "consumable", slot: null, price: 1,
      sponsorSlotId: "", brandBadge: "",
      iconUrl: null, iconFallback: "💧",
      desc: "시원한 생수 한 병 · 수분 +30",
      effect: { hydration: 30 }, cooldownSec: 1
    },
    {
      id: "pad", name: "배변패드", category: "consumable", slot: null, price: 3,
      sponsorSlotId: "spon_branded_poop_bag_item", brandBadge: "",
      iconUrl: null, iconFallback: "🧻",
      desc: "산책 중 배변을 깔끔하게 정리 · 정리할 때 1장 소모 (+3코인)",
      effect: {}, cooldownSec: 0.5
    },
    {
      id: "medicine", name: "약", category: "consumable", slot: null, price: 6,
      sponsorSlotId: "", brandBadge: "",
      iconUrl: null, iconFallback: "💊",
      desc: "컨디션 회복제 · 건강 +30, 체온 38.6°C로 안정",
      effect: { health: 30, bodyTemp: 38.6 }, cooldownSec: 2
    },
    {
      id: "stroller", name: "강아지 유모차", category: "gear", slot: "stroller", price: 30,
      sponsorSlotId: "", brandBadge: "",
      iconUrl: null, iconFallback: "🛒",
      desc: "장착하면 산책 속도 +35%, 체력 소모 30% 절약",
      effect: { walkSpeedMul: 1.35, statDrainMul: 0.7, bodyTempBonus: 0.3 }
    },
    {
      id: "sweater", name: "강아지 니트 의류", category: "gear", slot: "outfit", price: 14,
      sponsorSlotId: "", brandBadge: "",
      iconUrl: null, iconFallback: "🧥",
      desc: "보온 의류 · 추울 때 체온 보정 +1.6°C",
      effect: { bodyTempBonus: 1.6 }
    },
    {
      id: "raincoat", name: "강아지 비옷", category: "gear", slot: "raincoat", price: 16,
      sponsorSlotId: "spon_branded_raincoat_item", brandBadge: "",
      iconUrl: null, iconFallback: "☔",
      desc: "비 오는 날 젖음 방지 · 착용하면 비를 맞아도 젖지 않고 추위 보정 +1.0°C",
      effect: { rainProtect: true, bodyTempBonus: 1.0 }
    },
    {
      id: "umbrella", name: "주인용 우산", category: "gear", slot: "umbrella", price: 8,
      sponsorSlotId: "", brandBadge: "",
      iconUrl: null, iconFallback: "☂️",
      desc: "비 올 때 주인 캐릭터가 우산을 씁니다",
      effect: {}
    },
    {
      id: "toy", name: "삑삑이 공", category: "toy", slot: null, price: 5,
      sponsorSlotId: "", brandBadge: "",
      iconUrl: null, iconFallback: "🎾",
      desc: "놀기 기분 효과 +6 · 한 번 사면 계속 사용",
      effect: { playMoodBonus: 6 }
    }
  ],

  /* ---------------------------------------------------------------- 환경 프리셋 */
  env: {
    weathers: [
      {
        id: "clear", name: "맑음", icon: "☀️", tempDelta: 1.5,
        sunMul: 1.0, hemiMul: 1.0, fogMul: 1.0, exposureMul: 1.0,
        skyMix: 0.0, skyColor: "#9fb4c8", cloudMul: 1.0, cloudOpacityMul: 1.0,
        rainIntensity: 0, wetRatePerSec: 0
      },
      {
        id: "cloudy", name: "흐림", icon: "☁️", tempDelta: 0.0,
        sunMul: 0.56, hemiMul: 0.92, fogMul: 1.5, exposureMul: 0.97,
        skyMix: 0.68, skyColor: "#9aa6b4", fogColor: "#aab4c0", cloudMul: 1.35, cloudOpacityMul: 1.35,
        rainIntensity: 0, wetRatePerSec: 0
      },
      {
        id: "rain", name: "비", icon: "🌧️", tempDelta: -4.0,
        sunMul: 0.32, hemiMul: 0.78, fogMul: 2.4, exposureMul: 0.92,
        skyMix: 0.82, skyColor: "#6f7c8c", fogColor: "#8b97a6", cloudMul: 1.6, cloudOpacityMul: 1.65,
        rainIntensity: 1.0, wetRatePerSec: 0.28
      }
    ],
    times: [
      { id: "day", theme: "day", name: "낮", icon: "🌤️", baseTemp: 19.0 },
      { id: "sunset", theme: "sunset", name: "노을", icon: "🌇", baseTemp: 13.0 },
      { id: "night", theme: "night", name: "밤", icon: "🌙", baseTemp: 8.0 }
    ],
    autoCycle: {
      enabled: true,
      weatherEverySec: 75,
      timeEverySec: 120,
      weatherOrder: ["clear", "cloudy", "rain"],
      timeOrder: ["day", "sunset", "night"]
    },
    dogTemp: {
      normal: 38.6, comfortMin: 38.0, comfortMax: 39.2,
      coldStartC: 14.0, hotStartC: 30.0,
      ambientFactor: 1.4, hotFactor: 0.8,
      wetColdPenalty: 1.2, clothingBonus: 1.6, raincoatBonus: 1.0, strollerBonus: 0.3,
      minTemp: 36.2, maxTemp: 40.2,
      warmingTauSec: 8.0,
      wetDryPerSec: 0.34
    }
  },

  /* ---------------------------------------------------------------- 상태 수치 */
  stats: {
    initial: { satiety: 80, hydration: 80, cleanliness: 85, mood: 80, health: 90, bodyTemp: 38.6 },
    min: 0, max: 100,
    ratesPerMin: {
      satiety: 2.4, hydration: 3.0, cleanliness: 1.4, mood: 0.9,
      moodWalkBonus: 0.5, moodStrollerBonus: 0.6, moodWetPenalty: 2.0,
      healthDecayWhenSick: 2.0, healthRegenWhenWell: 0.4,
      coldHealthDecay: 2.0, coldMoodDecay: 1.0,
      dirtyAuraMoodPenalty: 1.2
    },
    poop: {
      firstMinSec: 22, firstMaxSec: 40,
      intervalMinSec: 30, intervalMaxSec: 55,
      cleanlinessPenalty: 10
    },
    thresholds: { hungryBelow: 20, thirstyBelow: 20, dirtyBelow: 25, sadBelow: 25, sickBelow: 30 }
  },

  /* ---------------------------------------------------------------- 상호작용 */
  interactions: {
    pet: { label: "쓰다듬기", icon: "🤚", cooldownSec: 1.5, effect: { mood: 7 } },
    play: { label: "놀기", icon: "🎾", cooldownSec: 4, effect: { mood: 12, satiety: -4, hydration: -2 } },
    snack: { label: "간식", icon: "🦴", item: "snack", cooldownSec: 1 },
    water: { label: "물", icon: "💧", item: "water", cooldownSec: 1 },
    medicine: { label: "약", icon: "💊", item: "medicine", cooldownSec: 2 }
  },

  /* ---------------------------------------------------------------- 산책 규칙 */
  walk: {
    startCoins: 20,
    maxDogs: 5,
    maxCompanions: 3,
    maxChatLog: 40,
    defaultNames: ["초코", "보리", "콩이", "두부", "단추"],
    milestoneMeters: 60,
    coinPerMilestone: 2,
    poopCleanCoins: 3,
    poopCleanRadius: 6,
    poopCleanCleanliness: 12,
    spotCoins: 5,
    spotRadius: 9,
    spotCount: 4,
    strollerSpeedMul: 1.35
  },

  /* ---------------------------------------------------------------- NPC 반응 목업
   * 대사 템플릿 토큰: {dog} {breed} {temp} {place} {time}
   * lines 키: greet | weather:clear|cloudy|rain | time:day|sunset|night
   *           breed:<breedId> | event:poop|clean|cold|spot|milestone|rainStart|clearUp|addDog
   *           reply:hello|weather|walk|food|bye | fallback
   */
  npc: {
    names: ["산책러 준호", "중산동 이웃", "아침산책 민지", "퇴근길 현우", "공원 지킴이"],
    ambientEverySec: 28,
    lines: {
      "greet": [
        "안녕하세요! 오늘도 {dog}랑 산책이네요 🐾",
        "어이쿠, {dog} 표정이 너무 귀엽네요!",
        "{breed} 키우시는군요! 중산초 앞 코스 좋죠~"
      ],
      "weather:clear": [
        "날이 맑아서 {dog}가 신났어요!",
        "오늘 같은 날은 한 바퀴 더 돌아야죠 ☀️",
        "햇살이 좋아서 산책하기 딱이에요."
      ],
      "weather:cloudy": [
        "구름이 꼈네요. 비 오기 전에 빨리 돌까요?",
        "흐린 날엔 {dog} 발이 조금 더 빠르네요 ㅎㅎ",
        "선선해서 걷기 좋은 날이에요."
      ],
      "weather:rain": [
        "비가 오네요! {dog} 비옷 챙기셨어요?",
        "우산 꼭 챙기세요. 길이 미끄러워요 ☔",
        "비 오는 날은 짧게 다녀오는 게 최고예요."
      ],
      "time:day": ["낮 산책은 역시 활기가 넘쳐요.", "학교 앞이 한낮에도 조용하네요."],
      "time:sunset": ["노을 질 때 산책하면 기분이 참 좋아요.", "하늘이 예뻐서 사진 찍고 싶네요 🌇"],
      "time:night": ["밤 산책은 가로등 아래로 다니세요.", "밤 공기가 차가워요. 체온 잘 살펴 주세요 🌙"],
      "breed:shiba": ["시바견 특유의 씩씩함이 좋죠!", "저 시바견 꼬리 보세요, 완전 동그랗게 말렸네요."],
      "breed:poodle": ["푸들 털이 복슬복슬하네요!", "푸들은 붙임성이 좋아서 귀여워요."],
      "breed:maltese": ["말티즈는 작아서 한 손에 쏙 들어가죠.", "하얀 털이 눈처럼 하얗네요!"],
      "breed:golden": ["골든리트리버는 정말 다정하죠!", "덩치만큼 마음도 큰 {breed}네요."],
      "event:poop": ["어머, {dog}가 볼일 봤네요! 배변패드로 꼭 치워 주세요 🧻", "배변 정리 깔끔하게 해 주시면 {dog}도 기분이 좋아져요!"],
      "event:clean": ["우와, 깔끔하게 치웠네요! 감사합니다 👏", "배변 정리 최고예요. 코인이 차곡차곡 쌓이겠어요."],
      "event:cold": ["{dog}가 추워 보여요. 의류나 비옷을 챙겨 주세요.", "체온이 떨어졌네요. 따뜻하게 해 주세요!"],
      "event:spot": ["{place} 스팟 도착! 산책 열심히 하시네요 🐾", "미니 체크포인트 완료! 보상 받으셨어요?"],
      "event:milestone": ["꾸준한 산책 멋져요! 오늘도 화이팅!"],
      "event:rainStart": ["앗, 비가 오기 시작했어요! 우산·비옷 챙기세요 ☔"],
      "event:clearUp": ["비가 그쳤어요! 이제 마음 편히 걸어요."],
      "event:addDog": ["새 가족 {dog} 환영해요! 다견 산책은 목줄이 중요해요."],
      "event:bath": ["{dog} 목욕 끍! 뽀송뽀송하네요 🛁", "목욕한 {dog}, 털 빛깔이 확 살았어요!"],
      "event:health": ["{dog} 건강검진 잘 받았네요 🩺 다음 권장일도 메모해 두세요.", "건강검진 체크 완료! 안전 산책 보너스가 뜹니다."],
      "event:vaccine": ["예방접종 기록 완료! 💉 {dog}가 더 든든해졌어요."],
      "event:jaywalk": ["어멋! 횡단보도 밖으로 건넜네요 ⚠️ 다음엔 꼭 횡단보도로 건너요!", "무단횡단 위험해요! 안전 산책 콤보가 초기화됐어요."],
      "event:speak": ["반가워요! 오늘 {dog}랑 어디까지 걸어볼까요?"],
      "reply:hello": ["네, 안녕하세요! 오늘 {dog} 기분은 어때요?", "안녕하세요~ 반가워요!"],
      "reply:weather": ["지금 {place} 날씨는 {temp}°C예요. {dog} 컨디션 잘 봐 주세요.", "지금 {temp}°C예요. 날씨가 변덕스러우니 패널에서 환경을 확인해 보세요."],
      "reply:walk": ["{place} 쪽으로 걸어가 보세요. 산책 스팟이 있어요!", "우리 동네는 학교 울타리 한 바퀴가 인기 코스예요."],
      "reply:food": ["간식은 상점에서 코인으로 살 수 있어요 🦴", "{dog} 포만감이 낮으면 간식이나 물을 챙겨 주세요."],
      "reply:bye": ["조심히 들어가세요! {dog} 안녕~ 👋"],
      "fallback": [
        "{dog}랑 산책 중이시군요. 즐거운 시간 보내세요!",
        "그렇군요! {place} 근처라면 한번 둘러보세요.",
        "오늘도 {dog} 컨디션 잘 살펴 주세요 🐾"
      ]
    }
  }
};
