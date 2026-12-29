# 우리동네 강아지 산책 v6 — 1차 로컬 MVP

울산 북구 중산초등학교 3D 동네(`neighborhood-driver-v5` 자산 보존)를 무대로 **주인과 강아지가 함께 산책하고, 다견을 돌보고, 로컬 상점에서 장비를 사고, 날씨·밤낮·기온 변화와 동네 채팅에 반응하는** 로컬 실행형 웹게임 1차 MVP입니다.

- 실결제·로그인·외부 배포·외부 API 인증키 없음. 상점은 **가상 코인 목업**입니다.
- 저장은 브라우저 `localStorage` (`nd_v6_save_v1`) 자동 저장 + 초기화 버튼.
- 3D 엔진은 v5 `vendor/three.min.js`, 월드/모델은 v5 `js/world.js`·`js/vehicles*.js`·`js/car.js`를 그대로 보존하고 최소 훅만 연결했습니다.

---

## 1. v5 대비 변경점

| 구분 | v5 | v6 (1차 MVP) |
|---|---|---|
| 장르 | 3D 동네 주행 데모 (탈것 13종·3분 미션) | **3D 동네 강아지 키우기 + 산책 + 로컬 채팅** (v5 주행·탈것·미션도 그대로 플레이 가능) |
| 시작 화면 | 미션/자유 주행 선택 | 주인 남/여, 강아지 이름·견종·성별 설정 후 **🐕 우리동네 산책 시작** (+ v5 미션/자유 주행 유지) |
| 도보 모델 | 고정 외형 주인 1명 + 견종 1마리(칩 선택) | `v6_characters.js`의 **주인 남/여 모델 + 다견(대표견+동행견) + 목줄·장비 3D**로 교체 (v5 walk 모델은 산책 중 숨김) |
| 강아지 | 4견종 표시 전용 | 4견종 × 암/수, **상태 수치 6종**(포만감·수분·청결·기분·건강·체온), 돌봄 상호작용, 배변·배변패드 |
| 상점 | 없음 | `v6_shop.js` 로컬 상점(9종)·장바구니·구매·인벤토리·장착/사용 효과 |
| 환경 | 낮/노을/밤 수동 토글(T) | **날씨(맑음·흐림·비) + 낮/노을/밤 + 기온(°C)** 수동 토글 + 자동 순환, 비 파티클·하늘/안개/조명 보정, 비옷·의류·우산 연동 |
| 채팅 | 없음 | `v6_chat.js` 로컬 채팅 + 동네 주민(NPC) 자동 반응, `ChatAdapter` 교체 훅 |
| 저장 | 베스트 기록만 | 주인·다견·상태·인벤토리·장착·코인·환경·채팅 로그 전체 자동 저장 |
| HUD | 미션 바·미니맵·속도계 | + v6 상태바(코인·날씨·시간·기온·산책 스팟) + 좌측 도크 4버튼(강아지/상점/환경/채팅) + 토스트 |

### v5 자산 보존
`data/jungsan_osm.js`, `data/jungsan_real_signs.js`, `vendor/*`, `js/textures.js`, `js/world.js`, `js/vehicles.js`, `js/vehicles2.js`, `js/car.js`, `README-v5.md`, `og-image.png`는 원본 ZIP 그대로입니다.
`js/game.js`와 `index.html`에는 아래 최소 훅만 추가했습니다.
- `game.js`: `V6.init(hooks)` 1회 호출, `step(dt)` 끝에서 `V6.tick(dt)` 호출, `cycleTheme/setTheme` → `V6.onThemeChanged(name)`, `selectDogBreed` → `V6.onV5DogBreed(id)`, 입력창(INPUT/TEXTAREA/SELECT) 포커스 중 키 이벤트 무시.
- `index.html`: v6 상태바·도크·패널·온보딩 마크업, `css/v6.css`, 카탈로그/모듈 `<script>` 태그.

---

## 2. 파일 구조

```
neighborhood-driver-v6/
├─ index.html               v5 HTML + v6 마크업/스크립트 태그
├─ css/v6.css               v6 HUD·도크·패널·온보딩 스타일 (모바일 반응형 포함)
├─ data/v6_catalog_data.js  window.V6_CATALOG_DATA — 견종·상점·환경·NPC 대사 상수 테이블
├─ data/v6_catalog_data.json 위 JS와 1:1 동일한 JSON 미러 (교체용)
├─ js/v6_state.js           상태 스키마·다견·상태 수치 틱·배변·코인·localStorage (순수 로직)
├─ js/v6_env.js             V6EnvCore(날씨·시간·기온 상태 머신) + V6Env(3D 하늘/조명/안개/빗방울)
├─ js/v6_shop.js            V6Shop(카탈로그·장바구니·결제·인벤토리·장착/사용 효과) (순수 로직)
├─ js/v6_chat.js            V6ChatCore(메시지·NPC 반응) + ChatAdapter(로컬/WebSocket) + V6Chat 글루
├─ js/v6_characters.js      주인 남/여·다견·장비·배변·미니 체크포인트 3D 모델
├─ js/v6_ui.js              window.V6 — 통합 글루(HUD·패널·온보딩·틱·저장)
├─ MULTIPLAYER_DESIGN.md    ChatAdapter 인터페이스 명세(경량 연동 메모)
├─ README.md                이 문서
└─ (v5 원본 파일: js/game.js, js/car.js, js/world.js, js/vehicles*.js, js/textures.js, data/jungsan_*.js, vendor/*, og-image.png, README-v5.md)
```

모듈 역할이 분리되어 있어 뒤에 상점·날씨·멀티채팅 모듈을 교체할 때는 해당 `js/v6_*.js`(또는 `data/v6_catalog_data.*`)만 바꾸면 됩니다.

---

## 3. 기능 목록 (요구사항 대응)

### 3-1. 주인 캐릭터
- 남/여 선택: 시작 화면과 `🐕 강아지` 패널에서 즉시 변경 → 3D 모델 실시간 교체.
  - 남: 키 1.78m, 파란 재킷, 짧은 머리 + 캡. 여: 키 1.68m, 코랄 재킷, 긴 머리 + 머리끈.

### 3-2. 강아지 시스템 (다견)
- 최대 5마리 입양(무료) · **대표견 1마리 + 동행견 최대 3마리**까지 함께 산책. 패널에서 대표 전환·동행 추가/해제·이름 변경(최대 10자) 가능.
- 견종 4종(시바견·푸들·말티즈·골든리트리버 — 체형·색·귀/꼬리 형태 구분), 암/수 설정(체형 스케일 0.94 vs 1.05, 암컷 리본 · 수컷 반다나).
- 상태 수치 6종: **포만감·수분·청결·기분·건강·체온(°C)**. 매 틱(초당) 감소/회복되며 패널 막대·상태 문구로 표시.
- 상호작용: 쓰다듬기(기분+), 놀기(기분+·포만감/수분 소모, 삑삑이 공 보유 시 +6), 간식(포만감+25·기분+5), 물(수분+30), 약(건강+30·체온 38.6°C 안정). 각 동작 쿨다운 있음.
- 산책 중 배변: 강아지별 타이머(첫 22~40초, 이후 30~55초)로 발밑에 배변이 생기고 청결 -10. 반경 6m 안에서 **배변패드 1장으로 정리** → +3코인, 청결·기분 회복.
- 체온: 기온·날씨·의류·비옷·유모차·젖음에 따라 목표 체온이 달라지고 완만히 수렴. 38.0°C 미만/39.2°C 초과 시 건강·기분이 서서히 하락, 정상이면 건강이 천천히 회복.

### 3-3. 로컬 상점 (가상 코인 목업)
- 아이템 9종: 간식(2) · 생수(1) · 배변패드(3) · 약(6) · 강아지 유모차(30) · 니트 의류(14) · 강아지 비옷(16) · 주인용 우산(8) · 삑삑이 공(5).
- 상점 탭 / 장바구니(수량 ±, 삭제, 합계, 코인 부족 안내) / 인벤토리(장착·해제·사용) UI.
- 효과 실제 반영:
  - 유모차: 산책 최고속·가속 ×1.35, 상태 감소 ×0.7, 체온 +0.3°C(산책 중).
  - 의류: 추울 때 체온 보정 +1.6°C (3D 니트 표시).
  - 비옷: 비 젖음 차단, 추위 보정 +1.0°C (3D 비옷·후드 표시).
  - 우산: 비 올 때 주인 3D 우산 연출.
  - 공: 놀기 기분 효과 +6.
- 코인 획득: 산책 60m마다 +2코인 · 배변 정리 +3코인 · 미니 체크포인트(실제 교차로 4곳, 반경 9m) +5코인. 시작 코인 20.

### 3-4. 동적 환경
- 날씨 3종(맑음·흐림·비): 수동 버튼 + 75초 자동 순환(끄기 가능). 3D 하늘색 혼합·태양/반구광/노출/안개 밀도·구름 농도 조정, 비는 LineSegments 빗방울 700줄기.
- 시간대 3종(낮·노을·밤): 수동 버튼 + 120초 자동 순환. v5 `World.applyTheme` 호출 후 날씨 보정을 덧입힘.
- 기온: `시간대 baseTemp + 날씨 tempDelta` (예: 낮 맑음 20.5°C, 밤 비 4.0°C) — 가상의 게임 시간 기준이며 실시간 시계와 무관. 강아지 체온·젖음·의류/비옷 반응에 연동.
- 비 올 때 비옷 미착용 → 젖음 0→100%(약 3.6초), 젖는 동안 목표 체온 -1.2°C·기분 하락. 비옷 착용 시 젖지 않음. 우산은 주인 연출용.

### 3-5. 인게임 채팅
- 로컬 채팅 로그(닉네임·타임스탬프·최근 40건 저장, 입력/전송, Enter 전송). 게임 키 입력은 입력창 포커스 중 무시됩니다.
- 동네 주민(NPC) 자동 반응: 날씨·시간대·견종·산책 이벤트(배변·정리·추위·스팟·마일스톤·비 시작/그침·입양)와 사용자 문장 키워드(인사·날씨·산책·간식·작별)에 반응. 28초마다 앰비언트 한마디, 새 메시지는 채팅 버튼 배지로 알림.
- 멀티플레이 서버 연동은 `MULTIPLAYER_DESIGN.md`의 `ChatAdapter` 명세 참고.

### 3-6. 저장
- `localStorage['nd_v6_save_v1']`: 주인 성별, 강아지 목록/상태/쿨다운, 대표·동행, 인벤토리, 장착, 코인, 장바구니, 환경 설정, 채팅 최근 로그, 수집 기록, 배변 목록.
- 4초 간격(변경 시) + 주요 이벤트 + `beforeunload` 저장. `환경 패널 → 🗑 저장 초기화`로 전체 초기화.

### 3-7. UI/UX
- 좌측 세로 도크 4버튼: 🐕 강아지 · 🛒 상점 · 🌦 환경 · 💬 채팅. 같은 버튼을 다시 누르거나 ✕로 닫기.
- 상단 상태바: 🪙 코인 · 날씨 · 시간대 · 기온 · 🐾 스팟 거리.
- 모바일(≤640px): 도크 48px 버튼, 패널은 하단 시트(56vh), 채팅 로그 150px, v5 터치 조작 버튼 유지. v5 차량 패널(`G`)과 v6 도크 모두 사용 가능.

---

## 4. 조작법

| 동작 | PC | 모바일 |
|---|---|---|
| 이동/가속·브레이크 | WASD·방향키, Space(브레이크), Shift(빠르게/부스트) | 하단 버튼(◀ ▶ / 액셀 / 브레이크 / 부스트) |
| 시점 전환 | V | — |
| 조명(낮/노을/밤) 수동 순환 | T | 🌦 환경 패널 |
| 탈것·견종 패널(v5) | G | 🚗 탈것 버튼 |
| v6 패널 열기 | 좌측 도크 클릭 | 좌측 도크 탭 |
| 채팅 전송 | 입력창 + Enter / 전송 버튼 | 동일 |
| 처음 위치로 | Backspace | ↻ 버튼 |

첫 화면에서 주인 성별·강아지 이름·견종·성별을 고른 뒤 **🐕 우리동네 산책 시작**을 누르면 도보+강아지 산책 모드로 시작합니다. v5의 3분 미션은 차량으로만 사실상 완주 가능하므로 자유 산책을 기본으로 합니다.

---

## 5. 로컬 실행 / 배포 안내

```bash
# 이 폴더에서 정적 서버 실행 (예)
python3 -m http.server 8080
# 브라우저에서 http://localhost:8080/ 접속
```

- `file://`로 열면 일부 브라우저에서 폰트·모듈 로드가 제한될 수 있으니 로컬 HTTP 서버 사용을 권장합니다.
- 외부 의존성 없음(모든 파일이 폴더 내 상대경로). 정적 호스팅 폴더에 통째로 올리면 그대로 동작합니다.
- `<meta>` CSP는 넣지 않았습니다(인라인 SVG/스타일·캔버스 텍스처 호환). 정적 배포 시 보안 정책은 서버 응답 헤더에서 다루세요.

---

## 6. 카탈로그 스키마 (`data/v6_catalog_data.js` / `.json`, 우리 경량 schema `1.0.0`)

> 이 절은 우리 1차 MVP가 직접 읽는 경량 카탈로그(schema `1.0.0`) 설명입니다. 상대 팀 확정본 `v6_catalog_data.json`(schema `6.0.0`)과의 필드 대응은 **7절 매핑 표**를 보세요.

`window.V6_CATALOG_DATA` 객체 하나가 교체 단위입니다. 같은 내용의 `data/v6_catalog_data.json`이 있으며, 다른 팀에서 전달하는 `v6_catalog_data.json`은 **아래 최상위 키와 필드명을 그대로 유지**하면 1:1 교체됩니다. (JS 파일 교체 시 앞에 `window.V6_CATALOG_DATA = `, 끝에 `;`만 붙이면 동일 내용이 됩니다.)

| 키 | 타입 | 설명 / 단위 · 기본값 |
|---|---|---|
| `meta.schemaVersion` | string | 스키마 버전 `"1.0.0"` |
| `breeds[]` | array | `id`, `name`, `icon`, `desc`, `model` — `model`은 v5 `Vehicles.DOG_SPECS` 형식(`s` 배율, `body/belly/ear/collar` 색, `earType` point/drop/tiny/floppy, `tailType` curl/pom/plume/feather, `snout` m, `fluff` 0/1) |
| `items[]` | array | `id`, `name`, `category`(`consumable`/`gear`/`toy`), `slot`(`stroller`/`outfit`/`raincoat`/`umbrella`/null), `price`(코인), `iconUrl`(기본 `null` — SVG/PNG 경로), `iconFallback`(이모지/텍스트), `desc`, `effect`(객체), `cooldownSec`(초, 소모품) |
| `items[].effect` | object | 소모품: `satiety`/`hydration`/`cleanliness`/`mood`/`health`(+= 포인트, -4=감소), `bodyTemp`(°C로 즉시 설정). 장비: `walkSpeedMul`(배율 1.35), `statDrainMul`(배율 0.7), `bodyTempBonus`(°C), `rainProtect`(bool), `playMoodBonus`(포인트) |
| `env.weathers[]` | array | `id`(clear/cloudy/rain), `name`, `icon`, `tempDelta`(°C), `sunMul`/`hemiMul`/`fogMul`/`exposureMul`(배율), `skyMix`(0~1), `skyColor`/`fogColor`(hex), `cloudMul`/`cloudOpacityMul`(배율), `rainIntensity`(0~1), `wetRatePerSec`(초당 젖음 0~1) |
| `env.times[]` | array | `id`(= v5 테마명 `day`/`sunset`/`night`), `theme`, `name`, `icon`, `baseTemp`(°C) |
| `env.autoCycle` | object | `enabled`(bool), `weatherEverySec`(75), `timeEverySec`(120), `weatherOrder[]`, `timeOrder[]` |
| `env.dogTemp` | object | `normal`(38.6), `comfortMin`(38.0), `comfortMax`(39.2), `coldStartC`(14.0), `hotStartC`(30.0), `ambientFactor`(1.4), `hotFactor`(0.8), `wetColdPenalty`(1.2), `clothingBonus`(1.6), `raincoatBonus`(1.0), `strollerBonus`(0.3), `minTemp`(36.2), `maxTemp`(40.2), `warmingTauSec`(8.0), `wetDryPerSec`(0.34) — 온도 단위 °C |
| `stats.initial` | object | 초기 수치 `satiety`/`hydration`/`cleanliness`/`mood`/`health`(0~100), `bodyTemp`(°C 38.6) |
| `stats.ratesPerMin` | object | 분당 변화량: `satiety`(2.4), `hydration`(3.0), `cleanliness`(1.4), `mood`(0.9), `moodWalkBonus`(0.5), `moodStrollerBonus`(0.6), `moodWetPenalty`(2.0), `healthDecayWhenSick`(2.0), `healthRegenWhenWell`(0.4), `coldHealthDecay`(2.0), `coldMoodDecay`(1.0), `dirtyAuraMoodPenalty`(1.2) |
| `stats.poop` | object | `firstMinSec`(22), `firstMaxSec`(40), `intervalMinSec`(30), `intervalMaxSec`(55), `cleanlinessPenalty`(10) |
| `stats.thresholds` | object | `hungryBelow`(20), `thirstyBelow`(20), `dirtyBelow`(25), `sadBelow`(25), `sickBelow`(30) |
| `interactions` | object | `pet`/`play`/`snack`/`water`/`medicine` → `label`, `icon`, `cooldownSec`, `effect`(포인트), `item`(소모품 id, 선택) |
| `walk` | object | `startCoins`(20), `maxDogs`(5), `maxCompanions`(3), `maxChatLog`(40), `defaultNames[]`, `milestoneMeters`(60), `coinPerMilestone`(2), `poopCleanCoins`(3), `poopCleanRadius`(6), `poopCleanCleanliness`(12), `spotCoins`(5), `spotRadius`(9), `spotCount`(4), `strollerSpeedMul`(1.35) |
| `npc.names[]` | array | 동네 주민 닉네임 후보 |
| `npc.ambientEverySec` | number | 앰비언트 채팅 주기(초, 28) |
| `npc.lines` | object | 키별 대사 배열. `greet`, `weather:clear/cloudy/rain`, `time:day/sunset/night`, `breed:<id>`, `event:poop/clean/cold/spot/milestone/rainStart/clearUp/addDog`, `reply:hello/weather/walk/food/bye`, `fallback`. 토큰 `{dog}` `{breed}` `{temp}` `{place}` `{time}` |

### 아이콘 슬롯
각 아이템은 `iconUrl: null` + `iconFallback: "🦴"` 구조입니다. 다른 팀에서 준비한 SVG/PNG 경로를 `iconUrl`에 넣으면 상점·장바구니·인벤토리에서 `<img>`로 렌더링되고, 로드 실패(`onerror`) 시 자동으로 `iconFallback` 텍스트/이모지로 대체됩니다.

---

## 7. 확정 카탈로그(schema `6.0.0`) ↔ `window.V6_CATALOG_DATA` 필드 매핑

상대 팀 확정본 `v6_catalog_data.json`(schema `6.0.0`, 최상위 `meta` / `currencies` / `categories`(13) / `stats_model` / `economy_balance` / `breeds`(10) / `items`(54) / `environment_presets` / `npc_chat_packs`(장소 25·NPC 12))은 우리 1차 MVP 카탈로그보다 훨씬 넓은 세계관입니다. **1차 MVP에는 전부 강제 통합하지 않았고**(최종 통합은 상대 팀 담당), 교체 시에는 아래 매핑으로 `window.V6_CATALOG_DATA` 객체를 채우거나 어댑터를 한 겹 두면 6개 모듈이 그대로 동작합니다. 가벼운 정렬로 견종 id(`shiba`/`poodle`/`maltese`)와 장비 `slot`(`stroller`/`outfit`/`raincoat`/`umbrella`)은 확정본과 같은 이름을 사용합니다.

### 7-1. 최상위 구조

| 우리 `V6_CATALOG_DATA` | 확정본 `v6_catalog_data.json` (6.0.0) | 비고 |
|---|---|---|
| `meta.schemaVersion` `"1.0.0"` | `meta.schema_version` `"6.0.0"` | 경량 1차 스키마 / 확정 스키마 |
| — | `currencies`, `economy_balance`, `categories`(13) | 우리는 단일 코인(`state.coins`)·3분류(`consumable`/`gear`/`toy`)만 사용 |
| `stats.initial`, `stats.ratesPerMin`, `stats.poop`, `stats.thresholds` | `stats_model.stats`, `stats_model.base_decay_per_min`, `stats_model.penalties`, `stats_model.walk` | 확정본은 `energy`·`warmth`·`wetness` 추가, 감소율은 음수 표기 |
| `interactions` | `stats_model.recovery`, `items[].effects` | 소모품 사용 효과는 확정본 아이템 `effects`로 대체 |
| `walk` | `stats_model.walk`, `economy_balance` | 보상·속도·최대 마리 수 |
| `env` | `environment_presets` | `time_of_day`/`weather`/`auto_cycle`/`temp_bands` |
| `npc` | `npc_chat_packs` | `npcs`, `places`, `channel_lines`, `reaction_rules` 등 |

### 7-2. 견종 `breeds[]`

| 우리 필드 | 확정본 필드 | 비고 |
|---|---|---|
| `id` | `id` | `shiba`, `poodle`, `maltese` 동일 · `golden` ↔ `golden_retriever` (우리 3D 모델은 v5 `Vehicles.DOG_SPECS`의 4종 키 사용) |
| `name` | `name_ko` (`name_en` 추가) | — |
| `icon` | `emoji` | — |
| `desc` | `care.tips` (부분) | — |
| `model.s` | `scale` | 모델 배율 |
| `model.body` / `belly` / `ear` / `collar` | `palette.body` / `belly` / `ear` / `collar` | hex 색 |
| `model.earType` | `geometry.ear_type` | point/drop/tiny/floppy ↔ 확정본 문자열 |
| `model.tailType` | `geometry.tail_type` | curl/pom/plume/feather ↔ 확정본 문자열 |
| `model.snout` | `geometry.snout_len` | m ↔ 비율 |
| `model.fluff` | `geometry.fluff` | 0/1 ↔ 0~1 |
| — | `size_class`, `dimensions`, `stats`, `temp_sensitivity`, `sex_defaults` | 확정본 전용(성격·체온 민감도·성별 체중/액세서리) |

확정본 10종: `maltese`, `poodle`(토이푸들), `shiba`, `golden_retriever`, `welsh_corgi`, `pomeranian`, `bichon`, `jindo`, `dachshund`, `labrador_retriever`.

### 7-3. 상점 아이템 `items[]`

| 우리 필드 | 확정본 필드 | 비고 |
|---|---|---|
| `id` | `id` | 예: `snack`↔`snack_chicken_jerky` 계열, `water`↔`water_bottle`, `pad`↔`pee_pad_single`, `medicine`↔`med_cold`/`med_digestive`/`med_vitamin` 계열, `stroller`↔`stroller_basic`, `sweater`↔`outfit_sweater`, `raincoat`↔`raincoat_basic`, `umbrella`↔`umbrella_clear`, `toy`↔`toy_ball` (확정본은 54종 다수 변형) |
| `name` | `name` | — |
| `iconFallback` | `emoji` | — |
| `iconUrl` (`null` 슬롯) | (확정본에 없음) | 확정본에 `icon_url`(SVG/PNG 경로) 필드를 추가하면 그대로 `iconUrl`로 매핑 |
| `desc` | `description` | — |
| `price` (코인) | `price_coins` | 확정본은 `price_krw`, `is_premium`, `cash_only`, `purchase_channels` 별도 — 1차 MVP는 코인 전용 |
| `category` (`consumable`/`gear`/`toy`) | `category_id` + `kind` (`consumable`/`durable`/`pass`/`currency_pack`) | `gear`·`toy` ↔ `durable` |
| `slot` (`stroller`/`outfit`/`raincoat`/`umbrella`) | `slot` (동일 + `accessory`/`mat`/`toy`) | 이름 동일 |
| `cooldownSec` | (확정본에 없음) | 1차 MVP UI 쿨다운용 |
| `effect.walkSpeedMul` | `effects.speed_mod` | 예: 1.35배 ↔ +0.1 (비율) |
| `effect.statDrainMul` | `effects.stamina_relief` | 예: 0.7배 ↔ 0.85 |
| `effect.bodyTempBonus` (배율 아님 °C) | `effects.insulation` (0~1) + `effects.warmth_delta` | 확정본은 `temp_bands.insulation_required`와 비교하는 보온 계수 방식 |
| `effect.rainProtect` (bool) | `effects.wetness_resist` (0~0.95) | — |
| `effect.playMoodBonus` | `effects.mood` (장난감) | — |
| `effect.satiety` / `hydration` / `mood` / `health` / `cleanliness` / `bodyTemp` | `effects.hunger` / `thirst` / `mood` / `health` / `poop_clean` / `warmth_delta` | `satiety`→`hunger`, `hydration`→`thirst` |

### 7-4. 환경 `env` ↔ `environment_presets`

| 우리 필드 | 확정본 필드 | 비고 |
|---|---|---|
| `env.weathers[].id` (`clear`/`cloudy`/`rain`) | `weather[].id` (`sunny`/`cloudy`/`rain`/`shower`/`snow`/`coldwave` 등) | `clear`↔`sunny`, `rain`↔`rain` |
| `env.weathers[].name` / `icon` | `name_ko` / `emoji` | — |
| `env.weathers[].tempDelta` | `weather[].temp_c_by_time[time_of_day]` + `seasons[].temp_offset_c` | 우리는 `baseTemp + tempDelta`, 확정본은 시간대별 절대 기온 + 계절 보정 |
| `sunMul` / `fogMul` / `exposureMul` | `sun_intensity_mult` / `fog_mult` / `exposure_mult` | 배율 |
| `skyColor` / `skyMix` | `sky_tint` / `cloud_cover` | — |
| `rainIntensity` / `wetRatePerSec` | `precipitation.intensity` / `dog_effects.wetness_per_min ÷ 60` | — |
| `env.times[].id` (`day`/`sunset`/`night`) | `time_of_day[].world_theme` (`dawn`/`day`/`sunset`/`night`) | 확정본 `dawn`은 `world_theme="sunset"` + `theme_blend` 보간 |
| `env.times[].baseTemp` | `weather.temp_c_by_time[time]` (+ `seasons`) | 확정본은 겨울 기준 표 |
| `env.autoCycle.weatherEverySec` / `timeEverySec` | `auto_cycle.weather_change_interval_sec[150,300]` / `time_full_day_sec` (900) | 초 단위 |
| `env.dogTemp.comfortMin/Max` | `stats_model.stats.warmth.comfort_band[50,80]` | 확정본은 0~100 `warmth` 밴드 |
| `env.dogTemp.coldStartC/hotStartC` | `temp_bands[].temp_min_c/temp_max_c` | bands: extreme_cold/cold/cool/mild/warm/hot 등 |
| `env.dogTemp.clothingBonus` / `raincoatBonus` | `temp_bands[].effects.insulation_required` vs `effective_insulation` (formulas) | 확정본은 계수 비율 |
| `env.dogTemp.wetColdPenalty` | `stats_model.penalties[pen_wet]` (`wetness_above:70`) | — |

### 7-5. NPC `npc` ↔ `npc_chat_packs`

| 우리 필드 | 확정본 필드 | 비고 |
|---|---|---|
| `npc.names[]` | `npcs[].display_name` / `name` (12명) | — |
| `npc.lines.greet` | `npcs[].lines.greet` | — |
| `npc.lines["weather:clear"]` / `cloudy` / `rain` | `npcs[].lines.weather.sunny` / `cloudy` / `rain` (+ `shower`/`snow` 등) | — |
| `npc.lines["time:*"]` | `time_of_day[].tips` / `npcs[].lines.time`, `channel_lines.town_ambient[].time` | — |
| `npc.lines["breed:<id>"]` | `breed_reactions` | — |
| `npc.lines["event:*"]` (poop/clean/cold/spot/milestone/rainStart/clearUp/addDog) | `reaction_rules[]` (`line_pool` → `gear_reactions.*`/`breed_reactions.*`) + `channel_lines.system_events` | — |
| `npc.lines["reply:*"]` | `small_talk_keywords` | — |
| `npc.lines.fallback` | `npcs[].lines.idle`, `channel_lines.town_ambient` | — |
| `npc.ambientEverySec` (28) | `ambient_scheduler` | — |
| `npc.lines` 토큰 `{dog}` `{breed}` `{temp}` `{place}` `{time}` | `{dog}` `{place}` `{weather_ko}` `{temp_c}` 등 | 토큰 이름 일부 상이 |
| — (우리는 v5 `DATA.landmarks` 근접 조회 `nearestPlaceName()`) | `npc_chat_packs.places[]` (25곳, x/z 좌표) | — |

## 8. 검증 범위와 한계

- `verify.mjs`(핸드오프 폴더)로 JS 문법 검사, 6개 모듈 단위·시뮬레이션 검증, 정적 검사(개인정보·경로·실결제·특정 금지 단어·삽입 제한 지시어 0건)를 통과했습니다. (총 396/396 통과, 결과는 같은 폴더 `verify_report.json`)
- 추가로 `verify.mjs`의 `runtime3d` 구간에서 **실제 `vendor/three.min.js`(r159) + 미니 DOM 스텁**으로 `V6.init → 패널 4종 렌더 → V6.tick(산책 70초: 거리·배변·코인·NPC 채팅·3D 메시) → 장비 장착(유모차 물리 ×1.35, 스웨터·비옷·우산 3D, 빗방울) → 환경 자동 순환/수동 전환 → localStorage 저장`을 실행해 런타임 오류 0건을 확인했습니다.
- **미검증 한계**: 이 작업 환경에는 헤드리스 브라우저(Chromium/Playwright)가 없어 **실브라우저 WebGL 렌더링 픽셀·스크린샷·실제 DOM 클릭 흐름은 검증하지 못했습니다.** `v6_characters.js`·`v6_env.js`의 3D 연출과 `v6_ui.js`의 DOM 배선은 `node --check` 문법 검사와 코드 리뷰 수준이며, 첫 실행 시 콘솔 에러 0건 여부는 브라우저에서 확인이 필요합니다.
- 지도 데이터·건물 외관·상호는 v5 원본(OpenStreetMap 기반, ODbL 1.0)의 정확도에 좌우됩니다.
- 기온·날씨 자동 순환은 게임 내 가상 시간 기준이며 실제 기상 정보와 무관합니다.

---

## 9. 통합·QA·배포 노트 (2026-12-29, 4인 TFT 산출물 통합)

타이틀 가제 **「멍멍골목」** (MungMung Alley — 최비나님 비서 브랜드안 1안 채택). 테스트 전용 경로 `neighborhood-driver-v6/`에 배포하며 `<meta name="robots" content="noindex, nofollow">`로 검색 노출을 막았습니다. 기존 `/neighborhood-driver/`(v3)·`/neighborhood-driver-v4/`·`/neighborhood-driver-v5/`는 변경하지 않았습니다.

### 9-1. 통합한 항목
| 구분 | 원본 | 통합 위치 | 내용 |
|---|---|---|---|
| 상점 아이콘 8종 | 최비나님 `5-item_snack.svg` ~ `12-item_umbrella.svg` | `assets/icons/item_{snack,water,stroller,pee_pad,medicine,clothes,raincoat,umbrella}.svg` | `data/v6_catalog_data.*`의 아이템 `iconUrl`에 연결 → 상점·장바구니·인벤토리 카드에서 `V6Shop.itemIcon()`이 `<img>`로 렌더(실패 시 `iconFallback` 이모지로 자동 대체) |
| 아이콘 매핑 | `1-shop_items.json` (v6-mapped-1) | 카탈로그 `catalogKey` / `catalogKeys` | MVP `snack→snack_chicken_jerky`, `water→water_bottle`, `pad→pee_pad_single`, `medicine→med_vitamin`, `stroller→stroller_basic`, `sweater→outfit_sweater`, `raincoat→raincoat_basic`, `umbrella→umbrella_clear` (대표 1개 + 동일 카테고리 전체 ID 목록 보관) |
| 아이템 카피 | 최비나님 `0-brand_and_copy.md` tagline | 카탈로그 `tagline` 필드 → 상점 카드에 노출 | 예: 간식 "한입 먹으면 꼬리가 절로 흔들리는 뼈 비스킷". 수치가 있는 기존 `desc`(효과)는 그대로 유지 |
| OG 이미지 | `2-og_1200x630.png` (1200×630) | `og-image.png` | `<head>`에 `og:title`(멍멍골목 — 우리동네 3D 강아지 산책)·`og:description`·`og:url`·`og:image`·`og:image:width/height/alt`·`twitter:card/title/description/image` 절대 URL 반영 |
| 커버 이미지 | `3-cover_1600x900.png` | `cover.png` | 메뉴 배경/카드용으로 동봉(현재 화면에는 미사용) |
| NPC 채팅 대사 팩 | 김영숙님 `v6_catalog_data.json`(schema 6.0.0) `npc_chat_packs` | `data/v6_catalog_data.*` 의 `npc.names`·`npc.lines` | NPC 표시 이름 12명 추가(총 17명), `npcs[].lines`(greet/weather/time/breed/temp) · `breed_reactions` · `gear_reactions` · `small_talk_keywords` · `channel_lines.town_ambient` 중 **MVP 토큰 `{dog}{breed}{temp}{place}{time}`으로 정제 가능한 줄만** 병합(미지원 토큰 줄은 제외). `js/v6_chat.js`의 `classifyUserText()`에 `reply:stroller`(유모차) · `reply:raincoat`(비옷/우산) · `reply:dog`(강아지) · `reply:name`(이름) 키워드 4종 추가 |
| 확정 카탈로그 동봉본 | 김영숙님 `v6_catalog_data.json` (schema 6.0.0, 219KB) | `data/v6_catalog_data_full.json` | 코어 6개 모듈은 기존 경량 schema `1.0.0`(`data/v6_catalog_data.*`)만 읽으므로 확정본은 **동봉 보관만** (아래 9-2 보류 항목 참고) |

### 9-2. 보류한 항목 (확정 카탈로그 6.0.0 중 코어에 미통합)
- **견종 10종 중 6종**(웰시코기·포메라니안·비숑·진돗개·닥스훈트·래브라도) — 3D 모델(`Vehicles.DOG_SPECS` 4종: shiba/poodle/maltese/golden)과 `v6_characters.js` 체형이 4종 기준이라 미연결.
- **상점 아이템 54종**(확정 경제 `price_coins` 120~490 등) — MVP는 단일 코인 경제(2~30코인)와 9종 아이템 id(`snack`/`water`/`pad`/`medicine`/`stroller`/`sweater`/`raincoat`/`umbrella`/`toy`)에 로직이 결합되어 있어 가격·수량 로직은 교체하지 않음. 확정 `price_coins`는 각 아이템 `catalogPriceCoins`에 참고값으로만 기록.
- **환경 프리셋**(`sunny/cloudy/rain/shower/snow/coldwave`, `dawn`, `temp_bands`, `seasons`) — `v6_env.js`는 `clear/cloudy/rain` × `day/sunset/night` 3×3 상태 머신이라 미연결.
- **확정 재화/현금 결제(`price_krw`·`is_premium`·구독)·멀티플레이 서버(`MULTIPLAYER_CHAT_ARCH.md`의 WebSocket 어댑터)** — 실결제·서버 연동 없음(로컬 목업 어댑터만 동작).

### 9-3. 통합 중 최소 수정
- `css/v6.css`: SVG 아이콘이 어두운 카드에서도 또렷하도록 `.v6ico`를 크림 배경(38px)으로, `.v6item-tag`(브랜드 태그라인) 추가. 모바일(≤640px) HUD 겹침 수정 — `#v6Status` top 54→66, `body.touch #attribution` top 122, `#missionBar` top 112→150, `body.touch #introCaption` bottom 232(속도계와 겹침 해소).
- `index.html`: 타이틀·OG/트위터 메타, HUD 브랜드·시작 화면 제목 「멍멍골목」, 시작 카드 팩트 문구 줄바꿈 정리(`word-break: keep-all`, "다견 4종"·"상점 9종").
- `js/v6_chat.js`: 사용자 문장 키워드 분류 4종 추가(위 표).
- `js/v6_ui.js`: 상점 카드에 `tagline` 한 줄 표시.

### 9-4. QA (모바일 390×844, Playwright Chromium headless + SwiftShader WebGL)
- 스크립트: `work/neighborhood_driver_v6/qa_v6.py` · 결과: `downloads/v6_qa/qa_report_local.json` / `qa_report_live.json` · 스크린샷: `downloads/v6_qa/v6_01~05_mobile_*.png`
- 검증: 첫 로드/WebGL 컨텍스트, 주인 여성 전환·견종·이름·암컷 설정 → 산책 시작, 다견 추가(골든리트리버 수컷)·동행 추가·견종/성별 뱃지, 패널 내 성별 전환, 상점 SVG 8종 로드·태그라인·장바구니·결제(20→2코인)·인벤토리 반영·비옷 장착, 비/밤 전환·기온 20.5→4.0°C·비옷 젖음 차단, 채팅 전송·NPC 응답(`reply:hello`, `reply:stroller`), localStorage 자동 저장, 모바일 HUD/패널 겹침 0, 콘솔 에러 0 / pageerror 0 / 4xx·5xx 0.
