/* ==========================================================================
 * 멍멍골목 (우리동네 강아지 산책 v6) — 카탈로그 상수 테이블 (window.V6_CATALOG_DATA)
 *  · 견종 / 상점 아이템·가격·효과 / 날씨·시간대·기온 프리셋 / 상태 보정 / NPC 대사
 *  · 코어 로직(js/v6_*.js)은 이 테이블만 읽는다. 같은 내용의 JSON 미러:
 *    data/v6_catalog_data.json (1:1 교체용 — 스키마는 README.md 참조)
 *  · data/v6_catalog_data_full.json = 확정 본 카탈로그(schema 6.0.0) 동봉본(참고/확장용)
 *  · 아이템 아이콘 슬롯: iconUrl(assets/icons/item_*.svg) + iconFallback(이모지/텍스트)
 * ========================================================================== */
window.V6_CATALOG_DATA = {
  "meta": {
    "schemaVersion": "1.0.0",
    "locale": "ko-KR",
    "note": "모든 수치는 로컬 목업용 기본값입니다. 단위는 필드명에 접미사로 표기(min=분, sec=초, M=m, C=섭씨).",
    "integratedFrom": {
      "designCatalog": "data/v6_catalog_data_full.json (schema 6.0.0 — 참고 보관, 코어 로직 미사용)",
      "brandIcons": "assets/icons/item_*.svg (8종) — V6Shop.itemIcon(item) → iconUrl 로 렌더",
      "brandCopy": "downloads/v6_brand_assets_2026-12-29/0-brand_and_copy.md (타이틀 「멍멍골목」)",
      "npcChatPack": "npc_chat_packs(NPC 12명·town_ambient·small_talk·breed/gear reactions) → npc.lines 보강(지원 토큰만)"
    }
  },
  "breeds": [
    {
      "id": "shiba",
      "name": "시바견",
      "icon": "🐕",
      "desc": "체구는 작지만 기운찬 시바견",
      "model": {
        "s": 1,
        "body": "#d98a3d",
        "belly": "#f6e8cb",
        "ear": "#c27a32",
        "collar": "#2f80d1",
        "earType": "point",
        "tailType": "curl",
        "snout": 0.1,
        "fluff": 0
      }
    },
    {
      "id": "poodle",
      "name": "푸들",
      "icon": "🐩",
      "desc": "곱슬곱슬 붙임성 많은 푸들",
      "model": {
        "s": 0.86,
        "body": "#e7c093",
        "belly": "#f8ecd9",
        "ear": "#f0d3ad",
        "collar": "#d7476e",
        "earType": "drop",
        "tailType": "pom",
        "snout": 0.088,
        "fluff": 1
      }
    },
    {
      "id": "maltese",
      "name": "말티즈",
      "icon": "🐶",
      "desc": "작고 하얀 말티즈",
      "model": {
        "s": 0.66,
        "body": "#f7f4ec",
        "belly": "#ffffff",
        "ear": "#efeae0",
        "collar": "#ff8fab",
        "earType": "tiny",
        "tailType": "plume",
        "snout": 0.062,
        "fluff": 1
      }
    },
    {
      "id": "golden",
      "name": "골든리트리버",
      "icon": "🦮",
      "desc": "큼직하고 다정한 골든리트리버",
      "model": {
        "s": 1.28,
        "body": "#d59e45",
        "belly": "#f2d9a4",
        "ear": "#b88235",
        "collar": "#2d9e6b",
        "earType": "floppy",
        "tailType": "feather",
        "snout": 0.135,
        "fluff": 0
      }
    }
  ],
  "items": [
    {
      "id": "snack",
      "name": "간식",
      "category": "consumable",
      "slot": null,
      "price": 2,
      "iconUrl": "assets/icons/item_snack.svg",
      "iconFallback": "🦴",
      "desc": "맛있는 뼈다귀 간식 · 포만감 +25, 기분 +5",
      "effect": {
        "satiety": 25,
        "mood": 5
      },
      "cooldownSec": 1,
      "tagline": "한입 먹으면 꼬리가 절로 흔들리는 뼈 비스킷",
      "catalogKey": "snack_chicken_jerky",
      "catalogKeys": [
        "snack_chicken_jerky",
        "snack_sweet_potato",
        "snack_salmon_bite",
        "snack_dental_stick",
        "meal_daily_kibble",
        "meal_premium_chicken"
      ],
      "catalogPriceCoins": 150
    },
    {
      "id": "water",
      "name": "생수",
      "category": "consumable",
      "slot": null,
      "price": 1,
      "iconUrl": "assets/icons/item_water.svg",
      "iconFallback": "💧",
      "desc": "시원한 생수 한 병 · 수분 +30",
      "effect": {
        "hydration": 30
      },
      "cooldownSec": 1,
      "tagline": "한 모금이면 다시 신나는 물그릇",
      "catalogKey": "water_bottle",
      "catalogKeys": [
        "water_bottle",
        "water_jelly",
        "water_electrolyte",
        "water_warm_broth"
      ],
      "catalogPriceCoins": 70
    },
    {
      "id": "pad",
      "name": "배변패드",
      "category": "consumable",
      "slot": null,
      "price": 3,
      "iconUrl": "assets/icons/item_pee_pad.svg",
      "iconFallback": "🧻",
      "desc": "산책 중 배변을 깔끔하게 정리 · 정리할 때 1장 소모 (+3코인)",
      "effect": {},
      "cooldownSec": 0.5,
      "tagline": "우리 집 구석까지 깔끔하게, 배변패드",
      "catalogKey": "pee_pad_single",
      "catalogKeys": [
        "pee_pad_single",
        "pee_pad_pack5",
        "deodorant_spray",
        "poop_bag_roll"
      ],
      "catalogPriceCoins": 100
    },
    {
      "id": "medicine",
      "name": "약",
      "category": "consumable",
      "slot": null,
      "price": 6,
      "iconUrl": "assets/icons/item_medicine.svg",
      "iconFallback": "💊",
      "desc": "컨디션 회복제 · 건강 +30, 체온 38.6°C로 안정",
      "effect": {
        "health": 30,
        "bodyTemp": 38.6
      },
      "cooldownSec": 2,
      "tagline": "작은 알약에 담긴 건강한 하루",
      "catalogKey": "med_vitamin",
      "catalogKeys": [
        "med_deworm",
        "med_digestive",
        "med_vitamin",
        "med_cold",
        "med_skin",
        "med_oral_gel"
      ],
      "catalogPriceCoins": 600
    },
    {
      "id": "stroller",
      "name": "강아지 유모차",
      "category": "gear",
      "slot": "stroller",
      "price": 30,
      "iconUrl": "assets/icons/item_stroller.svg",
      "iconFallback": "🛒",
      "desc": "장착하면 산책 속도 +35%, 체력 소모 30% 절약",
      "effect": {
        "walkSpeedMul": 1.35,
        "statDrainMul": 0.7,
        "bodyTempBonus": 0.3
      },
      "tagline": "힘든 날엔 편하게, 포근한 낮잠 유모차",
      "catalogKey": "stroller_basic",
      "catalogKeys": [
        "stroller_basic",
        "stroller_wagon",
        "stroller_deluxe"
      ],
      "catalogPriceCoins": 2200
    },
    {
      "id": "sweater",
      "name": "강아지 니트 의류",
      "category": "gear",
      "slot": "outfit",
      "price": 14,
      "iconUrl": "assets/icons/item_clothes.svg",
      "iconFallback": "🧥",
      "desc": "보온 의류 · 추울 때 체온 보정 +1.6°C",
      "effect": {
        "bodyTempBonus": 1.6
      },
      "tagline": "동네에서 제일 귀여운 세이지 니트 한 장",
      "catalogKey": "outfit_sweater",
      "catalogKeys": [
        "outfit_sweater",
        "outfit_padded_jacket",
        "outfit_cooling_bandana",
        "outfit_shoes",
        "outfit_party_bow",
        "outfit_knit_hat"
      ],
      "catalogPriceCoins": 1200
    },
    {
      "id": "raincoat",
      "name": "강아지 비옷",
      "category": "gear",
      "slot": "raincoat",
      "price": 16,
      "iconUrl": "assets/icons/item_raincoat.svg",
      "iconFallback": "☔",
      "desc": "비 오는 날 젖음 방지 · 착용하면 비를 맞아도 젖지 않고 추위 보정 +1.0°C",
      "effect": {
        "rainProtect": true,
        "bodyTempBonus": 1
      },
      "tagline": "비 오는 날에도 산책은 계속, 노란 비옷",
      "catalogKey": "raincoat_basic",
      "catalogKeys": [
        "raincoat_basic",
        "raincoat_premium",
        "raincoat_disposable"
      ],
      "catalogPriceCoins": 1400
    },
    {
      "id": "umbrella",
      "name": "주인용 우산",
      "category": "gear",
      "slot": "umbrella",
      "price": 8,
      "iconUrl": "assets/icons/item_umbrella.svg",
      "iconFallback": "☂️",
      "desc": "비 올 때 주인 캐릭터가 우산을 씁니다",
      "effect": {},
      "tagline": "빗방울을 막아 주는 빨간 장우산",
      "catalogKey": "umbrella_clear",
      "catalogKeys": [
        "umbrella_clear",
        "umbrella_folding",
        "umbrella_large",
        "umbrella_uv"
      ],
      "catalogPriceCoins": 450
    },
    {
      "id": "toy",
      "name": "삑삑이 공",
      "category": "toy",
      "slot": null,
      "price": 5,
      "iconUrl": null,
      "iconFallback": "🎾",
      "desc": "놀기 기분 효과 +6 · 한 번 사면 계속 사용",
      "effect": {
        "playMoodBonus": 6
      }
    }
  ],
  "env": {
    "weathers": [
      {
        "id": "clear",
        "name": "맑음",
        "icon": "☀️",
        "tempDelta": 1.5,
        "sunMul": 1,
        "hemiMul": 1,
        "fogMul": 1,
        "exposureMul": 1,
        "skyMix": 0,
        "skyColor": "#9fb4c8",
        "cloudMul": 1,
        "cloudOpacityMul": 1,
        "rainIntensity": 0,
        "wetRatePerSec": 0
      },
      {
        "id": "cloudy",
        "name": "흐림",
        "icon": "☁️",
        "tempDelta": 0,
        "sunMul": 0.56,
        "hemiMul": 0.92,
        "fogMul": 1.5,
        "exposureMul": 0.97,
        "skyMix": 0.68,
        "skyColor": "#9aa6b4",
        "fogColor": "#aab4c0",
        "cloudMul": 1.35,
        "cloudOpacityMul": 1.35,
        "rainIntensity": 0,
        "wetRatePerSec": 0
      },
      {
        "id": "rain",
        "name": "비",
        "icon": "🌧️",
        "tempDelta": -4,
        "sunMul": 0.32,
        "hemiMul": 0.78,
        "fogMul": 2.4,
        "exposureMul": 0.92,
        "skyMix": 0.82,
        "skyColor": "#6f7c8c",
        "fogColor": "#8b97a6",
        "cloudMul": 1.6,
        "cloudOpacityMul": 1.65,
        "rainIntensity": 1,
        "wetRatePerSec": 0.28
      }
    ],
    "times": [
      {
        "id": "day",
        "theme": "day",
        "name": "낮",
        "icon": "🌤️",
        "baseTemp": 19
      },
      {
        "id": "sunset",
        "theme": "sunset",
        "name": "노을",
        "icon": "🌇",
        "baseTemp": 13
      },
      {
        "id": "night",
        "theme": "night",
        "name": "밤",
        "icon": "🌙",
        "baseTemp": 8
      }
    ],
    "autoCycle": {
      "enabled": true,
      "weatherEverySec": 75,
      "timeEverySec": 120,
      "weatherOrder": [
        "clear",
        "cloudy",
        "rain"
      ],
      "timeOrder": [
        "day",
        "sunset",
        "night"
      ]
    },
    "dogTemp": {
      "normal": 38.6,
      "comfortMin": 38,
      "comfortMax": 39.2,
      "coldStartC": 14,
      "hotStartC": 30,
      "ambientFactor": 1.4,
      "hotFactor": 0.8,
      "wetColdPenalty": 1.2,
      "clothingBonus": 1.6,
      "raincoatBonus": 1,
      "strollerBonus": 0.3,
      "minTemp": 36.2,
      "maxTemp": 40.2,
      "warmingTauSec": 8,
      "wetDryPerSec": 0.34
    }
  },
  "stats": {
    "initial": {
      "satiety": 80,
      "hydration": 80,
      "cleanliness": 85,
      "mood": 80,
      "health": 90,
      "bodyTemp": 38.6
    },
    "min": 0,
    "max": 100,
    "ratesPerMin": {
      "satiety": 2.4,
      "hydration": 3,
      "cleanliness": 1.4,
      "mood": 0.9,
      "moodWalkBonus": 0.5,
      "moodStrollerBonus": 0.6,
      "moodWetPenalty": 2,
      "healthDecayWhenSick": 2,
      "healthRegenWhenWell": 0.4,
      "coldHealthDecay": 2,
      "coldMoodDecay": 1,
      "dirtyAuraMoodPenalty": 1.2
    },
    "poop": {
      "firstMinSec": 22,
      "firstMaxSec": 40,
      "intervalMinSec": 30,
      "intervalMaxSec": 55,
      "cleanlinessPenalty": 10
    },
    "thresholds": {
      "hungryBelow": 20,
      "thirstyBelow": 20,
      "dirtyBelow": 25,
      "sadBelow": 25,
      "sickBelow": 30
    }
  },
  "interactions": {
    "pet": {
      "label": "쓰다듬기",
      "icon": "🤚",
      "cooldownSec": 1.5,
      "effect": {
        "mood": 7
      }
    },
    "play": {
      "label": "놀기",
      "icon": "🎾",
      "cooldownSec": 4,
      "effect": {
        "mood": 12,
        "satiety": -4,
        "hydration": -2
      }
    },
    "snack": {
      "label": "간식",
      "icon": "🦴",
      "item": "snack",
      "cooldownSec": 1
    },
    "water": {
      "label": "물",
      "icon": "💧",
      "item": "water",
      "cooldownSec": 1
    },
    "medicine": {
      "label": "약",
      "icon": "💊",
      "item": "medicine",
      "cooldownSec": 2
    }
  },
  "walk": {
    "startCoins": 20,
    "maxDogs": 5,
    "maxCompanions": 3,
    "maxChatLog": 40,
    "defaultNames": [
      "초코",
      "보리",
      "콩이",
      "두부",
      "단추"
    ],
    "milestoneMeters": 60,
    "coinPerMilestone": 2,
    "poopCleanCoins": 3,
    "poopCleanRadius": 6,
    "poopCleanCleanliness": 12,
    "spotCoins": 5,
    "spotRadius": 9,
    "spotCount": 4,
    "strollerSpeedMul": 1.35
  },
  "npc": {
    "names": [
      "산책러 준호",
      "중산동 이웃",
      "아침산책 민지",
      "퇴근길 현우",
      "공원 지킴이",
      "매곡 아빠 김민수",
      "매곡 엄마 박지은",
      "온누리공원 할머니",
      "매곡중 학생 한도윤",
      "커피베이 바리스타 윤서아",
      "매곡약국 약사 강현우",
      "배달 라이더 이강호",
      "플랜제로 코치 정우",
      "매곡도서관 사서 이하늘",
      "GS25 야간 알바 김태리",
      "농소2동 우편원 박우편",
      "매곡고 교사 최유진"
    ],
    "ambientEverySec": 28,
    "lines": {
      "greet": [
        "안녕하세요! 오늘도 {dog}랑 산책이네요 🐾",
        "어이쿠, {dog} 표정이 너무 귀엽네요!",
        "{breed} 키우시는군요! 중산초 앞 코스 좋죠~",
        "어이, 오늘도 초코랑 산책이야? 같이 걸어요!",
        "중산초 정문 앞이 산책 코스로 딱이에요.",
        "안녕하세요! 보리랑 한울소공원 한 바퀴 돌아요.",
        "오늘도 강아지 귀여우시네요!",
        "아이고 어서 오세요. 강아지 참 복스럽게 생겼네.",
        "온누리공원은 우리 동네 보물이지요.",
        "안녕하세요! 강아지 진짜 귀여워요.",
        "저 매곡중 다녀요. 쉬는 시간에 여기서 산책해요.",
        "어서 오세요! 라떼야, 손님 인사해."
      ],
      "weather:clear": [
        "날이 맑아서 {dog}가 신났어요!",
        "오늘 같은 날은 한 바퀴 더 돌아야죠 ☀️",
        "햇살이 좋아서 산책하기 딱이에요.",
        "날씨 좋죠! 초코도 기분 좋아 보여요.",
        "해가 딱 좋아요. 운동장 한 바퀴 어때요?",
        "햇살 좋아서 보리를 유모차에 태워 왔어요.",
        "이런 날은 소공원이 제일 좋아요.",
        "날씨 좋아서 복순이도 해바라기를 좋아해요.",
        "햇볕 좋으니 창가에 보냈어야 했는데.",
        "날씨 좋으니까 체육시간 같은데요."
      ],
      "weather:cloudy": [
        "구름이 꼈네요. 비 오기 전에 빨리 돌까요?",
        "흐린 날엔 {dog} 발이 조금 더 빠르네요 ㅎㅎ",
        "선선해서 걷기 좋은 날이에요.",
        "흐리지만 걸기는 괜찮네요.",
        "구름이 있어서 자외선은 덜하네요.",
        "흐려도 산책하기 딱 좋은 날이에요.",
        "흐리면 관절이 시려요. 강아지도 비슷해요.",
        "흐려도 운동하기 좋아요.",
        "흐린 날엔 따뜻한 라떼가 잘 팔려요.",
        "흐린 날엔 활동량이 줄기 쉬워요. 짧게라도 산책하세요."
      ],
      "weather:rain": [
        "비가 오네요! {dog} 비옷 챙기셨어요?",
        "우산 꼭 챙기세요. 길이 미끄러워요 ☔",
        "비 오는 날은 짧게 다녀오는 게 최고예요.",
        "비 오는데 우산 챙겼어요? 비옷 입히면 훨씬 낫더라고요.",
        "비 오면 초코 발 씻기는 게 일이죠.",
        "소나기라니! 저 처마 밑으로 잠깐 피해요.",
        "이런 날은 5분 안에 그치더라고요.",
        "비 오니까 유모차 덮개 씌워 왔어요.",
        "우산만 있으면 비 와도 산책 가능하죠.",
        "소나기 와서 놀이터로 대피했어요.",
        "소나기는 금방 그치니까요.",
        "비 오는 날엔 미끄러워요. 조심히 다녀오세요.",
        "소나기 오기 전에 들어가세요!",
        "소나기 오면 못 나오게 해요."
      ],
      "time:day": [
        "낮 산책은 역시 활기가 넘쳐요.",
        "학교 앞이 한낮에도 조용하네요.",
        "중산초 앞은 낮에도 한적해서 걷기 좋아요.",
        "낮엔 소공원에 아이들이 많아요. 강아지는 천천히 지나가요.",
        "아침 운동하시는 어르신들이 많아요.",
        "점심시간엔 학교 앞이 시끌시끌해요.",
        "오후 2시쯤이 제일 한가해요.",
        "처방전 받은 분들이 오후에 많아요."
      ],
      "time:sunset": [
        "노을 질 때 산책하면 기분이 참 좋아요.",
        "하늘이 예뻐서 사진 찍고 싶네요 🌇",
        "노을 질 때 매곡2로가 참 예뻐요.",
        "노을 질 때 한울소공원이 제일 예뻐요.",
        "노을이 참 고와요. 한 번 서서 보구 가세요.",
        "방과 후에 친구들이랑 여기서 놀아요.",
        "해 질 무렵 커피베이 창가가 노을로 물들어요.",
        "문 닫기 전 산책 다녀오는 손님이 많아요."
      ],
      "time:night": [
        "밤 산책은 가로등 아래로 다니세요.",
        "밤 공기가 차가워요. 체온 잘 살펴 주세요 🌙",
        "밤 산책은 밝은 길로만 다녀요.",
        "밤엔 유모차 바퀴 소리에 보리가 깨요.",
        "밤엔 공원 불빛이 좋아요. 사람이 적어 무서울 정도예요.",
        "야자 끝나면 길이 조용해요.",
        "라떼는 이 시간이면 잠들어 있어요.",
        "야간에는 문을 닫습니다. 응급 시 매곡119안전센터를 이용하세요."
      ],
      "breed:shiba": [
        "시바견 특유의 씩씩함이 좋죠!",
        "저 시바견 꼬리 보세요, 완전 동그랗게 말렸네요.",
        "시바견 특유의 미소가 너무 귀엽네요!",
        "시바는 고집이 세지만 그만큼 매력적이죠.",
        "시바견이네요! 씩씩해 보여요.",
        "시바견이요? 초코랑 똑같이 생겼네요!"
      ],
      "breed:poodle": [
        "푸들 털이 복슬복슬하네요!",
        "푸들은 붙임성이 좋아서 귀여워요.",
        "푸들은 머리 모양이 참 예쁘네요.",
        "토이푸들은 영리해서 훈련이 잘 돼요.",
        "푸들은 털이 덜 빠져서 좋죠.",
        "푸들은 머리 염색한 것처럼 귀엽죠.",
        "푸들끼리 인사! 라떼야, 친구야."
      ],
      "breed:maltese": [
        "말티즈는 작아서 한 손에 쏙 들어가죠.",
        "하얀 털이 눈처럼 하얗네요!",
        "말티즈 하얀 털 너무 귀여워요!",
        "말티즈는 작고 앙증맞아서 사진이 잘 나와요.",
        "말티즈는 추위에 약하니 겨울엔 니트를 입혀 주세요.",
        "말티즈 끼리 인사해요! 보리야, 인사해."
      ],
      "breed:golden": [
        "골든리트리버는 정말 다정하죠!",
        "덩치만큼 마음도 큰 {breed}네요.",
        "골든 리트리버 크고 다정해 보여요.",
        "골든은 식탐이 많아요. 간식을 조심하세요!",
        "골든 리트리버, 진짜 골든한테 잘 어울려요.",
        "골든 리트리버 크다! 나도 키우고 싶다.",
        "골든끼리 인사! 콩이야, 인사해.",
        "골든 리트리버는 커서 안기 힘들어요.",
        "골든과 래브라도는 형제 같아요."
      ],
      "event:poop": [
        "어머, {dog}가 볼일 봤네요! 배변패드로 꼭 치워 주세요 🧻",
        "배변 정리 깔끔하게 해 주시면 {dog}도 기분이 좋아져요!"
      ],
      "event:clean": [
        "우와, 깔끔하게 치웠네요! 감사합니다 👏",
        "배변 정리 최고예요. 코인이 차곡차곡 쌓이겠어요."
      ],
      "event:cold": [
        "{dog}가 추워 보여요. 의류나 비옷을 챙겨 주세요.",
        "체온이 떨어졌네요. 따뜻하게 해 주세요!",
        "입김이 하얗네요. 초코 귀가 시려 보여요.",
        "5분만 걷고 집에 들어가요.",
        "쌀쌀하네요. 스웨터 챙겨 주세요.",
        "한파엔 보리 패딩 입혀야 해요.",
        "추워요. 말티즈는 특히 추위에 약해요.",
        "추운 날은 복순이 니트를 꼭 입혀요."
      ],
      "event:spot": [
        "{place} 스팟 도착! 산책 열심히 하시네요 🐾",
        "미니 체크포인트 완료! 보상 받으셨어요?"
      ],
      "event:milestone": [
        "꾸준한 산책 멋져요! 오늘도 화이팅!"
      ],
      "event:rainStart": [
        "앗, 비가 오기 시작했어요! 우산·비옷 챙기세요 ☔",
        "비 맞으면 털 말리기 힘들어요. 비옷 하나 추천해요.",
        "우산을 씌워 줘도 발은 젖어요. 비옷이 답이에요.",
        "비 오는 날 비옷 없이 나오면 감기 위험!"
      ],
      "event:clearUp": [
        "비가 그쳤어요! 이제 마음 편히 걸어요."
      ],
      "event:addDog": [
        "새 가족 {dog} 환영해요! 다견 산책은 목줄이 중요해요."
      ],
      "reply:hello": [
        "네, 안녕하세요! 오늘 {dog} 기분은 어때요?",
        "안녕하세요~ 반가워요!",
        "안녕하세요! 오늘도 좋은 산책 되세요.",
        "어서 오세요! 강아지 반가워하네요.",
        "안녕하세요! 날씨 좋네요."
      ],
      "reply:weather": [
        "지금 {place} 날씨는 {temp}°C예요. {dog} 컨디션 잘 봐 주세요.",
        "지금 {temp}°C예요. 날씨가 변덕스러우니 패널에서 환경을 확인해 보세요.",
        "오늘 날씨는 예보 확인해 보세요. 산책엔 비옷이 안전해요.",
        "날씨가 바뀔 땐 옷을 한 겹 챙기세요.",
        "기온에 따라 산책 시간을 조절하세요.",
        "추울 땐 니트나 패딩 입히고 10분만 걷는 게 좋아요.",
        "한파엔 물그릇이 얼지 않게 신경 쓰세요.",
        "추운 날은 따뜻한 국물 간식도 좋아요.",
        "더울 땐 물을 자주 주고 그늘로 걸어주세요.",
        "포장도로가 뜨거우니 신발 신기면 안전해요.",
        "폭염엔 해가 진 뒤에 산책하세요."
      ],
      "reply:walk": [
        "{place} 쪽으로 걸어가 보세요. 산책 스팟이 있어요!",
        "우리 동네는 학교 울타리 한 바퀴가 인기 코스예요.",
        "산책 코스는 한울소공원 한 바퀴가 딱 좋아요.",
        "매곡2로는 차가 많으니 보도로 다니세요.",
        "오늘은 온누리공원까지 걸어 보세요."
      ],
      "reply:food": [
        "간식은 상점에서 코인으로 살 수 있어요 🦴",
        "{dog} 포만감이 낮으면 간식이나 물을 챙겨 주세요.",
        "간식은 하루 2~3번으로 나눠 주면 좋아요.",
        "육포 좋아하는 강아지 많죠. 물도 같이 주세요.",
        "간식을 너무 많이 주면 밥을 안 먹어요."
      ],
      "reply:bye": [
        "조심히 들어가세요! {dog} 안녕~ 👋"
      ],
      "fallback": [
        "{dog}랑 산책 중이시군요. 즐거운 시간 보내세요!",
        "그렇군요! {place} 근처라면 한번 둘러보세요.",
        "오늘도 {dog} 컨디션 잘 살펴 주세요 🐾",
        "초코가 이쪽 냄새를 엄청 맡네요. 신기하죠?",
        "아침마다 여기서 15분씩 걷는 게 습관이 됐어요.",
        "보리는 유모차 타면 바로 잠들어요.",
        "한울소공원 벤치가 산책 중 쉬기 좋아요.",
        "복순이는 10년째 이 공원을 산책해요.",
        "공원 벤치에 앉아 있으면 동네 사람 다 만나요.",
        "저도 커서 강아지 키우고 싶어요.",
        "학교 끝나고 여기서 친구들 기다려요.",
        "라떼는 가게 앞에서 손님을 제일 먼저 반겨요.",
        "오늘 원두 향 좋은 게 들어왔어요.",
        "양치·구강 관리는 노령견 건강의 기본이에요.",
        "비 맞고 들어오면 타월로 잘 말려 주세요.",
        "비 오는 날 주문이 제일 많아요.",
        "길이 엄청 익숙해요. 다리 하나만 있으면 어디든 가요.",
        "콩이는 공만 보면 미쳐요.",
        "{place} 근처에 벚꽃 산책로 조명이 켜졌어요.",
        "오늘 {place} 쪽 바람이 cool~ 바람막이 하나 챙기세요.",
        "{place} 앞 편의점에 강아지 간식이 들어왔다고 해요.",
        "매곡2로 횡단보도 신호가 바뀌었어요. 산책 시 확인하세요.",
        "중산초 운동장 주변은 방과 후에 강아지 산책 명소로 유명하죠.",
        "{place} 공원에 새 배변함이 생겼어요. 배변봉투 챙겨요!",
        "{temp}도! 오늘 같은 날 {place}에서 만나요."
      ],
      "reply:stroller": [
        "유모차는 소형견·노령견 체력 관리에 정말 좋아요.",
        "유모차 탄 강아지는 낯가림만 없으면 안정적이에요.",
        "2인승 왜건이면 두 마리도 한 번에 나들이!"
      ],
      "reply:raincoat": [
        "비옷은 강아지 감기·피부병 예방에 최고예요.",
        "비옷에는 반사 스트립 있으면 밤에 안전해요.",
        "비 맞고 들어오면 타월로 잘 말려 주세요."
      ],
      "reply:dog": [
        "강아지 키우는 삶, 정말 매력적이죠.",
        "강아지 이름이 뭐예요?",
        "강아지 표정만 봐도 기분을 알 수 있어요."
      ],
      "reply:name": [
        "우리 강아지 이름은 좋은 이름이에요, 부르면 온대요?",
        "이름 한 번 불러 보세요. 꼬리 흔들겠어요."
      ]
    }
  }
};
