# 🐶 멍멍골목 v7 — 3D 코어 엔진 리팩토링 패키지

울산 북구 중산초등학교 3D 동네(실제 OpenStreetMap 도로·건물·상호)를 무대로 **주인(사람) + 강아지 20종**이 함께 걷고, 원터치로 돌보고, **OSM 횡단보도 지오메트리**로 안전 산책을 채점하는 **타요풍 3D 카툰 산책 웹게임**의 v7 코어 엔진입니다. v6 1차 MVP(`neighborhood-driver-v6/`)는 원본 보존을 위해 그대로 두고, 이 폴더(`meongmeong-alley-v7/`)는 복사 후 전면 리팩토링한 결과물입니다.

- 실결제·로그인·외부 배포·외부 CDN·외부 API 인증키·실제 브랜드 로고 **0건**. 모든 파일이 폴더 내 상대경로입니다.
- 저장은 브라우저 `localStorage` — **v7 키 `nd_v7_save_v1`** (기존 v6 키 `nd_v6_save_v1` 자동 이전 지원).
- 3D 엔진: `vendor/three.min.js` **r159** (그대로 보존).

---

## 1. v6 대비 변경점 (차량·탈것·후진 완전 삭제)

| 구분 | v6 1차 MVP | v7 (이 패키지) |
|---|---|---|
| 시작 | 탈것(승용차/13종)·3분 체크포인트 미션·자유 주행 선택 | **온보딩 완료 즉시 주인 + 대표 강아지가 중산초 정문(`DATA.school.gate`, 차도 아님)에 등장** |
| 이동 | WASD/방향키 가속·브레이크·**후진(R 키·후진 버튼)**·부스트, 3D 차량 모델 | **방향키/WASD + Shift(뛰기)** · 모바일 **◀ ▶ 회전 + 걷기 + 뛰기 버튼**(터치 타깃 ≥60px, `touch-action:none`, 버튼별 pointerId 멀티터치 안전) |
| HUD | 속도계·기어(D/R)·RPM 감각·미션 타이머·체크포인트 | 삭제 → **점수·콤보·코인 상태바**, **원터치 돌봄 8버튼**, **무단횡단 경고 배너**, 미니맵 |
| 강아지 | 4견종(시바·푸들·말티즈·골든) | **한국 인기 견종 20종 프로시저럴 3D** (`js/v7_breeds_20.js`) |
| 주인 3D | 각진 박스 리그 | **둥근 캡슐/구 카툰 리그 + 툰 쉐이딩 + 눈 하이라이트 2점** |
| 보상/감점 | 배변 정리·마일스톤·스팟 코인 | + **점수(score)·안전 산책 콤보(safeWalkCombo)·산책 시간 점수** · **OSM 횡단보도 밖 도로 진입 = 무단횡단 경고 배너 + 감점 + 콤보 리셋** |
| 케어 | 쓰다듬기·놀기·간식·물·약 | + **목욕 · 건강검진 · 예방접종 체크**(다음 권장일, 안전 산책 보너스 ×1.1, localStorage 영속) |
| 간판 | v4 실측 499곳 (181KB) | **v7 실측 1,080곳(공공데이터 층수 570곳·펫숍 2곳) + `V7World.reloadSigns()` 런타임 교체** |
| 스폰서 | 없음 | **Mock 슬롯 훅 14종**(`V7_AD_SLOTS`/`applyAdSlots`, 기본 빈 브랜드) |
| 카탈로그 | 4견종 | v7 로드 시 `V6_CATALOG_DATA.breeds`를 20견종으로 동기화 |

### 삭제/제외된 v5 차량 파일 (원본 v6 폴더에는 보존)
| 파일 | 조치 | 이유 |
|---|---|---|
| `js/car.js` | **폴더에서 삭제** | 차량 물리·기어/후진·차량 오디오 전용. 보행 코어(`js/game.js` 재작성)가 완전 대체 |
| `js/vehicles.js` | **폴더에서 삭제** | 탈것 13종·`Vehicles.buildDog/buildHuman/DOG_SPECS` 전용. 강아지는 `js/v7_breeds_20.js`, 주인은 `js/v6_characters.js` 자체 리그로 대체 |
| `js/vehicles2.js` | **폴더에서 삭제** | 추가 탈것 전용 |
| `css/v6.css` | **삭제 → `css/v7.css`로 대체** | v7 HUD·돌봄 버튼·경고 배너·조이스틱 스타일 |

`js/world.js`·`js/textures.js`·`data/jungsan_osm.js`·`data/jungsan_real_signs.js`·`vendor/*`는 v5 자산을 보존하되, `world.js`에는 v7 간판 로더(§3-6)만 추가했습니다.

### 파일 구조 (주요 산출물)
```
meongmeong-alley-v7/
├─ index.html                 v7 HUD·온보딩(20견종)·원터치 돌봄 8버튼·조이스틱·경고 배너 마크업
├─ css/v7.css                 v7 스타일 전체 (터치 타깃 48px·touch-action none 포함)
├─ data/
│   ├─ jungsan_osm.js         (v5 보존) 실제 OSM roads·crossings·buildings… 335 KB
│   ├─ jungsan_real_signs.js  (v4 보존) __JUNGSAN_REAL_SIGNS__ 499곳
│   ├─ jungsan_real_signs_v7.json  v7 통합 실측 간판 원본 JSON 1,080곳 (1,153,211 B)
│   ├─ jungsan_real_signs_v7.js    위 JSON을 그대로 감싼 JS 래퍼(window.V7_REAL_SIGNS_DATA, 1,153,451 B)
│   └─ v6_catalog_data.js     v6 카탈로그(+아이템 sponsorSlotId/brandBadge, v7 채팅 대사)
├─ js/
│   ├─ game.js                (재작성) 보행 코어: 입력·물리·카메라·미니맵·오디오·V6 훅
│   ├─ world.js               (v5 보존 + v7 간판 로더/층수/펫/reloadSigns)
│   ├─ textures.js            (v5 보존)
│   ├─ v7_breeds_20.js        20견종 데이터 + 프로시저럴 3D(툰 쉐이딩·외곽선·눈 하이라이트) + 보행
│   ├─ v7_crosswalk.js        OSM crossings/roads 지오메트리 판정 + 무단횡단 judge
│   ├─ v7_care.js             목욕·건강검진·예방접종·안전 산책 보너스 + V7_ICON_SLOTS 8종
│   ├─ v7_ads.js              스폰서 슬롯 훅 (V7_AD_SLOTS 14종·applyAdSlots·badgeHtml)
│   ├─ v6_state.js            상태(점수·콤보·케어)·저장(v7 키·v6 이전)
│   ├─ v6_env.js              날씨·시간·기온 + 타요풍 조명 보정
│   ├─ v6_shop.js / v6_chat.js 상점·로컬 채팅 (v6 로직 유지)
│   ├─ v6_characters.js       (재작성) 주인 카툰 리그 + 20견종 강아지·장비·목줄·배변·스팟 + .glb 훅
│   └─ v6_ui.js               (재작성) v7 통합 글루: 패널·돌봄 HUD·무단횡단 배너·광고 훅·저장
├─ vendor/three.min.js        (보존) r159
├─ vendor/GLTFLoader.js       Three r159 공식 GLTFLoader(MIT) classic 래퍼 — 외부 CDN 0건
├─ vendor/SkeletonUtils.js    Three r159 공식 SkeletonUtils(MIT) classic 래퍼 — 스킨드 메시 복제
├─ js/v7_models_loader.js     실제 3D .glb 모델 프리로드·정규화·AnimationMixer 크로스페이드 (window.V7_MODELS)
├─ assets/models/dogs/        강아지 GLB 5종 (시바·허스키→스피츠·골든리트리버·웰시코기·비글)
├─ assets/models/humans/      주인 Kenney GLB 4종 (Idle/Walk/Run/Jump — 같은 리그)
├─ CREDITS.md                 ATTRIBUTION.md 원문 (CC BY 3.0 필수 표기·CC0 권장 표기)
└─ README.md
```

---

## 2-0. v7.1 추가 통합 — 실제 3D `.glb` 실착 · 모바일 버튼 · 횡단보도 가시성
- **실제 3D GLB 모델** (`js/v7_models_loader.js`, `window.V7_MODELS`):
  - 강아지 5종: `shiba`(Quaternius CC0 · Idle/Walk/Gallop/Eating 등 12클립) · `spitz`(허스키 GLB, v7 20견종에 husky id가 없어 같은 스피츠형 슬롯에 매핑, 12클립) · `golden_retriever`(Google Data Arts CC BY 3.0 · 모프 클립 `goldenRetreiver_runA` 이동 시 재생·대기 시 정지) · `welsh_corgi`(madtrollstudio CC BY 3.0 · 정적→코드 보빙) · `beagle`(Poly by Google CC BY 3.0 · 정적→코드 보빙).
  - 주인: Kenney Animated Characters(CC0) `idle/walk/run/jump.glb` 4파일을 같은 리그로 묶어 `Idle`·`Walk`·`Run` 크로스페이드. 단일 흰 머티리얼이라 높이 구간별 버텍스 컬러(피부·재킷·바지·신발·머리) + 만화 얼굴(눈·코· 입·볼터치·모자/포니테일)을 코드로 입혔고, 남/여 색상 구분.
  - `Box3` 자동 높이 정규화(주인 1.76m/1.66m, 강아지 0.36~0.60m)·바닥 `y=0` 접지·모델 전방 `-Z` 정렬, `frustumCulled=false`(스킨드 메시 컬링 방지), `THREE.AnimationMixer` 크로스페이드.
  - 견종 선택 칩에 `.glb` 있는 5종은 초록 **`3D`** 배지(`.v7chip-3d`, `data-glb="1"`), 기본 선택 견종은 `shiba`. GLB 로드 실패 시 기존 프로시저럴 3D 모델로 자동 폴백.
  - 크레딧: 시작 화면 하단 접힘 `<details id="v7Credits">` + `CREDITS.md`에 CC BY 3.0 3종 정확한 문구(제작자·Poly Pizza 링크·라이선스·변형 사실) 수록.
- **모바일 버튼 교체**: `#v7Stick`(가상 조이스틱) 제거 → `#v7MovePad` `◀` `걷기` `뛰기` `▶` 4버튼(위 2-2 참고).
- **횡단보도 가시성**: `world.js`에서 횡단보도 줄무늬를 `lineB`에서 분리해 전용 `crossB` 메시(`mats.cross`: 흰색 vertexColor + emissive + `polygonOffset -10` + `depthWrite:false`, `y = 도로 + 0.07m`)로 렌더. `V7Crosswalk` 사각형 122곳 전부에 줄무늬 0.55m + 양끝 경계선 추가. 미니맵(`drawMinimap`)에 `window.V7_CROSSWALKS` 122곳을 시안(`#7df9ff`) 줄무늬 + 흰 테두리로 표시.

---

## 2. 필수 6개 요구사항 구현 내역

### 2-1. 차·탈것·후진 완전 삭제 → 즉시 '사람(주인) + 강아지' 등장
- `index.html`·`js/game.js`·`css/v7.css`·`js/v7_*.js`·`js/v6_*.js` 활성 경로에서 차량/탈것/후진/미션/속도계/RPM/기어/R 키 참조 **0건**(verify 정적 검사). `js/car.js`·`js/vehicles.js`·`js/vehicles2.js`는 폴더에서 삭제, `index.html` 로드도 끊었습니다.
- 스폰: `DATA.school.gate` = **[42.3, 51.3]**(중산초 정문, 실제 OSM 좌표). `V7Crosswalk.evaluate(42.3, 51.3)` = `onRoad:false` → **차도가 아닌 보도/정문 앞**이라 시작 즉시 무단횡단 판정이 없습니다. 바라보는 방향은 동쪽(마을·도로 방향, yaw = π/2).
- 온보딩 오버레이 뒤에서도 주인+강아지가 정문에 서 있고(선회 카메라), **산책 시작**을 누르면 오버레이만 닫고 바로 추적 카메라로 전환됩니다.

### 2-2. 사람+강아지 전용 컨트롤러 & 원터치 돌봄 HUD
- 데스크톱: `방향키`/`WASD`(카메라 기준 8방향 이동) + `Shift`(뛰기 4.6 m/s, 걷기 2.6 m/s). 카메라가 캐릭터 뒤를 부드럽게 추적하며, `V`(추적/탑뷰), `T`(낮/노을/밤), `M`(소리), `Backspace`(정문으로), `E`(배변 치우기), `F`(쓰다듬기).
- 모바일: 가상 조이스틱을 제거하고 `#v7MovePad` **4개 터치 버튼** — `◀`(#btnTurnLeft 왼쪽 회전) · `▶`(#btnTurnRight 오른쪽 회전) · `걷기`(#btnWalk 전진 2.6m/s) · `뛰기`(#btnRun 빠른 전진 4.6m/s). 모두 `touch-action:none`·높이 60px(≥54px), 포인터를 누르고 있는 동안만 동작(떼면 정지), 버튼별 `pointerId`를 따로 추적해 **멀티터치(예: ▶+걷기 동시)**를 지원합니다. 원터치 돌봄 8버튼과 겹침 0건. 후진·차량 조작 버튼은 없습니다.
- 모바일 버튼 회전: `BTN_TURN_SPEED = 2.5 rad/s`(약 143°/s). 제자리 회전 중에도 추적 카메라가 함께 돌고, 전진 버튼과 함께 누르면 바라보는 방향으로 회전하며 이동합니다.
- 원터치 돌봄 HUD `#v7CareBar` — 모바일·데스크톱 모두 1탭(pointerdown) 접근, **8버튼**:
  1. `poop` 배변 치우기 — 반경 6m 내 배변 있으면 버튼 강조(`ready`), 패드 1장 소모 +3코인 +점수 +콤보
  2. `equip` 장착 — 장착·인벤토리 패널 열기(빠른 장착 4종: 스웨터·비옷·우산·유모차)
  3. `snack` 간식 — 포만감 +25·기분 +5 (인벤토리 수량 배지)
  4. `water` 물 — 수분 +30
  5. `pet` 쓰다듬기 — 기분 +7
  6. `bath` **목욕** — 청결 +55·기분 +6·건강 +2, 쿨다운 20초(게임 시계), +4점
  7. `health` **건강검진 체크** — 건강 +12, 다음 권장일 +180일, +12점 (최신이면 `up_to_date` 안내)
  8. `vaccine` **예방접종 체크** — 건강 +8·기분 +2, 다음 권장일 +365일, +10점
- **안전 산책 보너스**: 검진·접종이 모두 유효기간 내면 `V7Care.safeWalkBonus(state)` = `{active:true, mul:1.1}` → 모든 양의 점수 가산에 ×1.1 반올림 적용. 만료 시 해제.
- 기록은 `state.care`에 저장되어 `localStorage`(`nd_v7_save_v1`)로 복원됩니다. 강아지 패널에도 케어 현황 칩(목욕 횟수·다음 권장일 D-day·보너스)이 표시됩니다.
- **아이콘 슬롯**: `V7_ICON_SLOTS`(8종) = `{slot, key, label, iconFallback, iconUrl:null, hint}`. 모든 버튼·패널 아이콘에 `data-icon-slot` 속성. `window.V7_ICONS = { bath:'icons/bath.svg', ... }` 또는 `V7Care.setIcons({...})`로 SVG를 꽂으면 `<img src>`로 렌더되고 `onerror` 시 `iconFallback`으로 자동 대체됩니다.

### 2-3. 한국 인기 견종 베스트 20종 프로시저럴 3D 모델 (`js/v7_breeds_20.js`)
- `window.V7_BREEDS_20` API: `BREEDS`, `ids()`, `list()`, `get(id)`, `findBreed(id)`, `normalizeId(id)`, `gaitFor(id)`, `buildDog(id, opts)`, `loadDogModel(id, opts)`, `mergeBreedData(data)`, `syncCatalog()`, `applyOverride()`, `makeToonGradient(THREE)`.
- 로드 시 `V6_CATALOG_DATA.breeds`를 20종으로 동기화 → 온보딩 칩·강아지 패널·입양 select·채팅 견종 이름이 모두 20종을 읽고, 칩을 누르면 `V6Characters.sync()`가 **실시간으로 3D 모델을 재생성**합니다.
- **타요풍 3D 카툰 비주얼**(성능 부담 최소):
  - 둥근 `CapsuleGeometry`/`SphereGeometry` 위주 비율(큰 머리·짧은 다리·둥근 코·둥근 발·귀·꼬리). 견종별 `bodyRound·bodyLen·legLen·headScale` 지원(닥스훈트 긴 몸통·짧은 다리, 코기 통통 체형 등).
  - **툰 쉐이딩**: `MeshToonMaterial` + **3단 `DataTexture` 그라데이션 맵(`NearestFilter`)** 공유. 광택이 필요한 코·목걸이·금속 태그·눈은 `MeshStandardMaterial`(roughness/metalness 튜닝).
  - **얇은 외곽선**: 몸통·머리에만 `BackSide` `#3D2E25` 메시를 1.045배로 2개 추가(견종당 메시 37~59개, 20종 전부 합계 987 메시).
  - **큰 만화 눈**: 흰자 + 검은 동공 + **흰 하이라이트 2점(큰 점 `eye-catchlight` + 작은 점 `eye-catchlight-small`)** × 양눈 = 4개/마리. 주인 캐릭터도 동일하게 `owner-eye-catchlight` 4개.
  - 귀 타입 9종 구현: `drop`(처진 귀)·`floppy`(긴 축 처진 귀)·`long_wavy`(긴 물결 귀)·`point`(쫑긋 삼각)·`bat`(박쥐 귀)·`round`(둥근 귀)·`fold`(세미 프릭 접힘)·`rose`(장미귀)·`tiny`(작은 귀). 20종 데이터에는 이 중 6종(drop·floppy·long_wavy·point·bat·fold)을 배정했고, 나머지 3종은 오버라이드·외부 데이터 대비 구현되어 있습니다.
  - 꼬리 타입 8종: `curl`(말린 꼬리)·`plume`(복슬 부채꼴)·`pom`(뭉치)·`bob`(짧은 밥테일)·`long`(긴 흔들림)·`saber`(짧게 위)·`feather`(깃털)·`whip`(가느다란 꼬리).
  - 무늬 9종: `none`·`cream_cheeks`(시바/진돗개 우라지로)·`tan_points`(요크셔·닥스훈트)·`saddle`(비글)·`white_collar`(보더콜리·코기)·`split_face`(시츄)·`black_mask`(프렌치불독)·`patches`·`brindle`.
  - **보행 애니메이션**: 견종별 `gait = { tempo, legAmp, bounce, tailAmp, tailSpeed, earFlop }` — 4다리 교대 스윙, 몸통 바운스(대기 시 호흡), 머리 끄덕임, 꼬리 흔들림(정지 시에도 천천히), 귀 흔들림. **20종 전원이 고유 gait 세트**(검증: 20/20 고유).

| # | id | 이름 | 영문 | 체구 | 스케일 | 귀 | 꼬리 | 무늬 | 볼륨 | tempo/bounce |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `maltese` | 말티즈 | Maltese | toy | 0.62 | drop | plume | none | 0.95 | 1.32 / 0.020 |
| 2 | `poodle` | 푸들 | Poodle | toy | 0.74 | long_wavy | pom | none | 1.00 | 1.28 / 0.022 |
| 3 | `pomeranian` | 포메라니안 | Pomeranian | toy | 0.58 | point | plume | cream_cheeks | 1.00 | 1.50 / 0.030 |
| 4 | `bichon_frise` | 비숑프리제 | Bichon Frise | small | 0.70 | drop | plume | none | 1.00 | 1.26 / 0.022 |
| 5 | `shih_tzu` | 시츄 | Shih Tzu | toy | 0.66 | drop | plume | split_face | 1.00 | 1.12 / 0.018 |
| 6 | `chihuahua` | 치와와 | Chihuahua | toy | 0.46 | bat | saber | cream_cheeks | 0.18 | 1.56 / 0.026 |
| 7 | `yorkshire_terrier` | 요크셔테리어 | Yorkshire Terrier | toy | 0.58 | point | bob | tan_points | 0.80 | 1.44 / 0.024 |
| 8 | `dachshund` | 닥스훈트 | Dachshund | small | 0.82 | long_wavy | long | tan_points | 0.22 | 1.34 / 0.014 |
| 9 | `welsh_corgi` | 웰시코기 | Welsh Corgi | small | 0.86 | point | bob | white_collar | 0.78 | 1.30 / 0.018 |
| 10 | `shiba` | 시바견 | Shiba Inu | medium | 0.98 | point | curl | cream_cheeks | 0.66 | 1.20 / 0.020 |
| 11 | `golden_retriever` | 골든리트리버 | Golden Retriever | large | 1.26 | floppy | feather | none | 0.58 | 1.02 / 0.024 |
| 12 | `labrador_retriever` | 래브라도 리트리버 | Labrador Retriever | large | 1.28 | floppy | whip | none | 0.24 | 1.04 / 0.022 |
| 13 | `samoyed` | 사모예드 | Samoyed | large | 1.22 | point | plume | none | 1.00 | 1.02 / 0.024 |
| 14 | `border_collie` | 보더콜리 | Border Collie | medium | 1.08 | fold | feather | white_collar | 0.62 | 1.16 / 0.024 |
| 15 | `beagle` | 비글 | Beagle | medium | 0.90 | long_wavy | saber | saddle | 0.34 | 1.22 / 0.022 |
| 16 | `french_bulldog` | 프렌치불독 | French Bulldog | small | 0.78 | bat | bob | black_mask | 0.14 | 1.18 / 0.016 |
| 17 | `spitz` | 스피츠 | Spitz | medium | 0.78 | point | curl | none | 0.90 | 1.34 / 0.026 |
| 18 | `jindo` | 진돗개 | Jindo | large | 1.10 | point | curl | cream_cheeks | 0.48 | 1.08 / 0.022 |
| 19 | `maltipoo` | 말티푸 | Maltipoo | toy | 0.66 | long_wavy | plume | none | 0.96 | 1.30 / 0.022 |
| 20 | `cocker_spaniel` | 코카스파니엘 | Cocker Spaniel | small | 0.86 | long_wavy | bob | none | 0.84 | 1.20 / 0.022 |

- **오버라이드 훅**: `window.V7_BREEDS_OVERRIDE = { breeds:[...] }`(또는 배열)를 `v7_breeds_20.js` 로드 전에 두면 자동 병합, 로드 후에는 `V7_BREEDS_20.mergeBreedData(data)` / `applyOverride()`. 같은 `id`의 기존 견종에 필드를 병합하며 `syncCatalog()`까지 호출합니다. 확정본 `v7_korean_breeds_20.json`의 `model_3d_params{coat_colors, coat_pattern, ear_type, tail_type, muzzle_length, leg_ratio, body_scale, fluffiness}`·`name_ko/name_en/size_tier`·`gait_tempo` 키를 경량 매핑하고, ear/tail 문자열 별칭(`prick→point`, `stub→bob`, `sickle→saber`, `folded→drop` 등)을 정규화합니다.

#### 우리 20종 ↔ 확정본 `v7_korean_breeds_20.json`(schema 7.0.0) 매핑 표
| 구분 | 내용 |
|---|---|
| 공통 id (14) | `maltese`, `poodle`, `pomeranian`, `shih_tzu`, `welsh_corgi`, `jindo`, `golden_retriever`, `shiba`, `french_bulldog`, `yorkshire_terrier`, `chihuahua`, `dachshund`, `border_collie`, `samoyed`, `beagle`, `maltipoo` |
| id 별칭 | 확정본 `bichon` ↔ 우리 `bichon_frise` (`normalizeId('bichon')→'bichon_frise'`) · v6 저장 `golden` → `golden_retriever` |
| 표기 차이 | 확정본 `poodle` = "푸들(토이·미니어처)" / 우리 `poodle` = "푸들"(토이 체구 0.74). 확정본 `shiba`=시바 이누, `jindo`=진돗개(Jindo Dog) — 같은 id |
| **차이 견종 3종 (우리만)** | `labrador_retriever`(래브라도 리트리버), `spitz`, `cocker_spaniel`(코카스파니엘) — 브리프 지정 20종에 포함 |
| **차이 견종 3종 (확정본만)** | `miniature_schnauzer`(미니어처 슈나우저), `standard_poodle`(스탠다드 푸들), `jack_russell_terrier`(잭 러셀 테리어) — 확정본에서는 우리 `labrador_retriever`를 아카이브하고 `golden_retriever`로 매핑한다고 명시 |
| 필드 매핑 | `name_ko→name`, `name_en→nameEn`, `size_tier→sizeClass`, `model_3d_params.ear_type→earType`, `tail_type→tailType`, `coat_pattern→pattern`, `fluffiness→volume`, `body_scale→scale`, `leg_ratio→legLen`, `muzzle_length→snout.len`, `coat_colors.{primary,secondary,belly,accent,nose,paw}→palette.{body,accent,belly,ear,nose,paw}`, `gait_tempo→gait.tempo` |
| 통합 시 | 확정본의 3종을 쓰려면 `mergeBreedData`에 해당 id가 새로 들어와도 추가되지 않으므로(기존 20종 오버라이드 전용) 새 id 3종의 스펙을 `js/v7_breeds_20.js` `BREEDS`에 추가하거나 `V7_MODELS.dog[id]` 외부 `.glb` 훅으로 연결하면 됩니다. 최종 목록 선택은 통합 담당(현재 4인 TFT 총괄)에서 결정 |

### 2-4. 보상 / 감점 게임 루프 + OSM 횡단보도 무단횡단 판정
**보상 루프** (`V6State` 점수 규칙 `SCORE_RULES` + `V7Care.addScore` × 안전 산책 보너스):

| 행동 | 코인 | 점수(기본) | 콤보 | 비고 |
|---|---|---|---|---|
| 산책 거리 마일스톤 60m (`milestoneMeters`) | +2 | +10 (+콤보 보너스) | +1 | `safeWalkCombo` n → 보너스 `min(20, (n-1)×2)` |
| 산책 시간 15초 누적 | — | +3 | — | `addWalkTime` |
| 미니 스팟 방문 (실제 교차로 4곳, 반경 9m) | +5 | +20 (+콤보 보너스) | +1 | `hitSpot` |
| 배변 정리 (패드 1장) | +3 | +8 (+콤보 보너스) | +1 | `cleanPoop` |
| 횡단보도 안전 통과 | — | +3 | — | `applyCrosswalkSafe` |
| 목욕 / 건강검진 / 예방접종 체크 | — | +4 / +12 / +10 | — | 보너스 ×1.1 반영 |
| **무단횡단 (횡단보도 밖 도로)** | — | **−15 (0 하한)** | **0으로 리셋** | `applyJaywalkPenalty`, 쿨다운 4초 |

코인은 기존 상점(`js/v6_shop.js`) 구매에 그대로 연동됩니다(가상 코인 목업).

**`data/jungsan_osm.js` 실제 구조** (global `window.__JUNGSAN_OSM__`, 2026-12-27 Overpass 생성):
- 최상위 키: `meta`, `school`, `roads`(705, 이 중 `drive:1` 346), `buildings`(777), `areas`(187), `water_lines`(7), `signals`(12), `crossings`(139), `pois`(34), `landmarks`(90), `route`
- `roads[]`: `{ id, hw, name, pts:[[x,z],...], w, bridge, tunnel, drive, oneway }` — 좌표는 Web Mercator 정합 로컬 미터(x=동, z=남). **차선/도로 폭 = `w`**(m).
- `crossings[]`: **`[x, z]` 점 배열 139개** (OSM crossing 노드). 별도 방향/폭 속성 없음 → `world.js`가 실제로 그리는 규칙으로 도로 세그먼트에 투영해 사각형을 만듭니다.
- **별도 `crosswalk` 키는 없습니다** — `crossings`(139)가 횡단보도 원천 데이터입니다.

**`js/v7_crosswalk.js` 판정 규칙** (`world.js` 횡단보도 드로잉과 동일 상수):
1. `crossings[i]`마다 `drive` 도로(`r.w >= 5 && !r.bridge`)의 최근접 세그먼트에 투영 — 거리 **9m 이내**(`MATCH_DIST`)만 채택.
2. 이전 채택 지점과 **5m 이내 중복 제거**(`DEDUPE_DIST`) → **139개 중 122개**가 실제 횡단보도 사각형으로 매핑.
3. 사각형: 중심 = 도로 중심선 최근접점 `(px,pz)`, 진행방향 `t=(dx,dz)/len`, 수직 `n=(tz,-tx)`, **진행방향 길이 `barLen=4.0m`**(±2.0), **폭 방향 `across=min(r.w−1, 20)m`** — world.js가 그리는 흰 바(barLen 4.0, across)와 일치.
4. 차도 판정: `drive` 도로 세그먼트와의 거리 `d ≤ r.w/2 + 0.15m`(보도는 도로 가장자리 밖 +2m라 차도로 잡히지 않음). 32m 공간 해시 그리드 사용.
5. `evaluate(x,z)` → `{ onRoad, onCrosswalk, jaywalking, roadName, roadHw, roadW, roadId, gap, crosswalkId }`. `jaywalking = onRoad && !onCrosswalk`.
   - 횡단보도 판정 여유: 진행방향 ±0.55m, 폭 방향 ±0.4m.
6. `createJudge(api, {cooldownSec:4.0})` — `update(x,z,dt)`:
   - `jaywalking`이면 쿨다운마다 `{type:'jaywalk', roadName, roadW, cooldownSec:4}` → 경고 배너 + 점수 −15 + `safeWalkCombo=0` + `jaywalkCount+1`. 도로에 계속 있으면 4초마다 재경고.
   - `onRoad && onCrosswalk` 진입 → `crosswalk-enter`, 도로를 벗어나면 → `crosswalk-complete` → +3점.
- 검증된 사실: 122개 횡단보도 중심 전부 `onRoad && onCrosswalk && !jaywalking`; 중산초 정문(스폰)은 `onRoad:false`; 횡단보도 바 길이 밖 도로 지점은 `jaywalking:true`.

### 2-5. 브랜드 스폰서드 슬롯 훅 (Mock)
- `window.V7_AD_SLOTS`: 확정본 `v7_care_and_ad_slots.json`의 `sponsor_ad_slots` 14개와 **같은 `sponsorSlotId`·`category`·`placement`·`disclosureLabel`**로 초기화된 맵. 각 슬롯 = `{ sponsorSlotId, category, placement, disclosureLabel, enabled:false, brandName:"", brandBadge:"", logoUrl:null }` — **기본 브랜드·로고 없음**.
- `window.V7Ads` / `window.applyAdSlots(data)`:
  - `applyAdSlots({ sponsor_ad_slots:[...] })`(또는 배열·`{slots}`·단일 슬롯) — 데이터에 명시된 브랜드 필드만 반영.
  - `setPendingBadge(bool)` — 값이 비어 있을 때 **"공식 협찬 대기"** 배지 표시 옵션(기본 OFF).
  - `badgeHtml(slotId)` → 활성 브랜드가 있으면 `<span class="v7adbadge live" data-sponsor-slot="..." data-brand-badge="...">` + `협찬/광고` 표기, pending 옵션이면 `v7adbadge pending` "공식 협찬 대기", 아니면 빈 문자열.
  - `itemBadgeHtml(item)` / `itemSlot(item)` — 상점 아이템 카드·장바구니·인벤토리 카드 훅. 카탈로그 아이템에 `sponsorSlotId`(기본 `""`)와 `brandBadge`(기본 `""`) 필드를 추가했습니다: `snack → spon_branded_treat_item`, `raincoat → spon_branded_raincoat_item`, `pad → spon_branded_poop_bag_item`.
  - 월드 간판/펫숍: `world.petSpots`(실측 펫숍 2곳) 근접 시 토스트에 `V7Ads.attributionText('spon_sign_petshop_local')`가 활성일 때만 협찬 문구가 붙습니다. 간판 자체에는 `sign.pet`/`sign.petSubtype` 메타만 유지합니다.
- 확정본 `v7_care_and_ad_slots.json` 연동 키 대응(짧게):

| 확정본 키 | 우리 훅 |
|---|---|
| `sponsor_ad_slots[].sponsorSlotId` | `V7_AD_SLOTS` 맵 키 / `data-sponsor-slot` |
| `sponsor_ad_slots[].enabled` | 슬롯 `enabled` |
| `sponsor_ad_slots[].disclosureLabel` | 배지의 `<i>협찬/광고/제휴</i>` |
| `sponsor_ad_slots[].category` / `placement` | 슬롯 메타(문서·툴팁용) |
| (브랜드 확정 시) `brandName` / `brandBadge` / `logoUrl` | 데이터에 추가되면 그대로 반영 |
| `care_actions[]` (18종) | `V7Care`의 `bath`(목욕)·`checkup('health'|'vaccine')`·`pet`·`snack`·`water`가 대응. 확정본은 `hunger/thirst/cleanliness/health/mood/...` 0~100 스탯명 — 우리는 v6의 `satiety/hydration/cleanliness/mood/health/bodyTemp` 6종만 사용 |
| `equipment_slots[]` (8슬롯) | 우리 장비 슬롯 4종(`stroller/outfit/raincoat/umbrella`)으로 매핑(확정본 `collar_leash→우리 기본 목줄 연출`, `harness→미구현`, `apparel→outfit`, `shoes/carrier/accessory→미구현`) |
| `reward_and_penalty_formulas` | 우리 `SCORE_RULES`(로컬 목업 상수) — 확정본 계수(100m당 6코인 등)는 최종 통합에서 교체 가능 |

### 2-6. 실제 간판 교체 인터페이스 (v4/v5 100% 호환 + v7 통합 실측)
- **실제 글로벌명 확인**: `data/jungsan_real_signs.js`의 전역은 `window.__JUNGSAN_REAL_SIGNS__` (앞뒤 더블 언더스코어) = `{ meta, places(499), apartments(15) }`. v6 README에 적힌 언더스코어 하나짜리 표기는 오기이며, v7 `world.js`는 `window.__JUNGSAN_REAL_SIGNS__`를 읽고 방어적으로 `window.JUNGSAN_REAL_SIGNS`도 함께 인식합니다.
- **소스 우선순위** (`world.js`의 `resolveSignSource()`): ① `window.V7_REAL_SIGNS_DATA`(places가 비어있지 않으면 최우선) → ② `window.__JUNGSAN_REAL_SIGNS__`(또는 방어 별칭). 각각 `normalizeRealSigns(data)`가 `{ places, apartments, kind, version }`으로 정규화(배열·`{signs}`·`{real_signs}` 입력도 허용).
- **기본 로드 결정**: `index.html`은 `data/jungsan_real_signs.js`(v4 폴백) 바로 뒤에 **`data/jungsan_real_signs_v7.js`**(JS 래퍼, 1,153,451 B, 1.15MB를 `window.V7_REAL_SIGNS_DATA = {...};`로 감싼 파일)를 `<script>`로 로드합니다. JSON 원본 `data/jungsan_real_signs_v7.json`(1,153,211 B)도 그대로 복사해 두었으며, `fetch()` 후 `V7World.reloadSigns(json)`로 런타임 교체가 가능합니다. **기본은 JS 래퍼 로드**(추가 네트워크 왕복 없음, 로컬 정적 서버에서 파싱 즉시)를 선택했고, v4 파일은 100% 호환 폴백으로 유지합니다.
- **v7 데이터 구조 반영**:
  - `places` 1,080곳 = v4 499 + 공공데이터 신규 581. 키: `id, name, kind, style, sub, short, lat, lon, x, z, address, category, phone, sources, source_ids, floor, pet, match, gov_id, gov_flr, gov_lcls/mcls/scls, gov_rdnm_adr, gov_bld_nm, gov_stdr_ym…`
  - **층수 기반 간판 높이**: `parseFloorNumber(place)`가 `gov_flr` 우선·`floor` 폴백으로 `'2'`·`'2층'`·`'B1'`·`'103'`·`'지하1층'`·빈값을 안전 파싱(지하→1, 미상→0, 숫자→정수). `signHeightForFloor(floor, h, signH)`:
    - 1층/미상 → 기존 **y=3.95m** 유지
    - 2층 → **6.95m**, 3층 → **9.95m**, 4층+ → **12.95m** (`SIGN_FLOOR_STEP=3.0`, `SIGN_MAX_FLOOR=4` 상한 클램프)
    - 건물 높이 상한 클램프: `y ≤ h + 0.05 − signH/2` (예: h=5.2m 건물의 2층 상호는 4.79m), 건물이 너무 낮으면 `null`(간판 생략)
  - 실 빌드 결과: 가로 간판 1,090개 중 **층수 상향 191곳**(2층 109 · 3층 41 · 4층+ 41) · 1층/미상 899곳은 y=3.95 유지. `sign.floor`(원값)·`sign.floorBand`(1~4 클램프) 기록.
  - **펫숍 메타**: `pet?.is_pet === true` 장소 2곳(`P0493 견생냥품 24시 무인펫샵 울산매곡점`, `P0796 리프패럿울산 매곡점`)을 `sign.pet/petSubtype`, `W.realSignMeta.petPlaces`, `W.petSpots[{id,name,x,z,subtype,floor}]`로 유지. 산책 중 근접 시 토스트 안내 + 스폰서 슬롯(`spon_sign_petshop_local`) 연동 지점.
- **런타임 교체 헬퍼**: `W.reloadSigns(data)` (별칭 `window.V7World.reloadSigns(data)`).
  - 새 데이터 정규화 → `layoutSigns()` 재실행(건물별 슬롯·세로 간판·단지명 재배치) → 기존 `gSigns` 아틀라스/프레임 메시 dispose → 새 프레임+아틀라스 메시 재생성 → `W.signs`/`W.signInfo`/`W.signMats`/`W.petSpots` 갱신 → 현재 테마 재적용.
  - 반환 `{ ok, signInfo, meta, signs, petSpots }`; 빈 places면 `{ ok:false, reason:'no_places' }`.
  - 검증: v7(1,080) 빌드 → `reloadSigns(v4)`(499곳 · 가로 522 · 층수 0) → `reloadSigns(v7)`(1,090 · 층수 191) 왕복 성공, `window.V7World`에 `reloadSigns/getSignInfo/getSignMeta/getPetSpots/getSignSource/parseFloorNumber/signHeightForFloor/normalizeRealSigns` 노출. `World` 전역에도 `normalizeRealSigns/parseFloorNumber/signHeightForFloor` 추가.

---

## 3. 연동 계약 요약 (통합 담당이 꽂을 위치)

| 데이터/에셋 | 꽂는 방법 | 위치 |
|---|---|---|
| `v7_korean_breeds_20.json` | 로드 전: `window.V7_BREEDS_OVERRIDE = json;` / 로드 후: `V7_BREEDS_20.mergeBreedData(json)` (같은 id 14+1종 별칭 병합, 차이 3종은 README 매핑 표 참고) | `js/v7_breeds_20.js` |
| `v7_care_and_ad_slots.json` | `applyAdSlots(json)` (또는 `V7Ads.applyAdSlots`) — `sponsor_ad_slots` 14개 키 정합 | `js/v7_ads.js` |
| 원터치 돌봄·장착 SVG 아이콘 8종 | `window.V7_ICONS = { poop:'icons/poop.svg', equip:'...', snack:'...', water:'...', pet:'...', bath:'...', health:'...', vaccine:'...' }` 또는 `V7Care.setIcons({...})`. HTML의 `data-icon-slot="poop|equip|snack|water|pet|bath|health|vaccine"` 및 `V7_ICON_SLOTS` 상수와 1:1 | `js/v7_care.js` / `css/v7.css` `.v7ico` |
| `jungsan_real_signs_v7.json` | 기본: `data/jungsan_real_signs_v7.js`(래퍼) 로드. 갱신 시: JSON 파일 교체 후 래퍼 재생성 또는 `fetch('data/jungsan_real_signs_v7.json').then(r=>r.json()).then(d=>V7World.reloadSigns(d))` | `data/` / `js/world.js` |
| 외부 `.glb` 고퀄 캐릭터/강아지 | `window.V7_MODELS = { character: { male: Object3D|fn, female: ... }, dog: { shiba: Object3D|fn, ... } }` → `V7Characters.loadCharacterModel(gender)` / `loadDogModel(breedId)`가 우선 사용(없으면 프로시저럴 모델). GLTFLoader는 번들에 포함하지 않았습니다 | `js/v6_characters.js` |
| 카탈로그 아이콘 | `V6_CATALOG_DATA.items[].iconUrl`(기본 null) + `iconFallback` | `data/v6_catalog_data.js` |
| 견종 카탈로그 | `V7_BREEDS_20.syncCatalog()` — `V6_CATALOG_DATA.breeds`를 20종으로 재동기화 | `js/v7_breeds_20.js` |

---

## 4. 조작법

| 동작 | PC | 모바일 |
|---|---|---|
| 회전 | `방향키`/`WASD` 좌우(카메라 기준 이동) | **◀**(왼쪽 회전) · **▶**(오른쪽 회전) 버튼 (누르는 동안) |
| 걷기 | `방향키`/`WASD` | **걷기** 버튼 (누르는 동안 2.6m/s) |
| 뛰기 | `Shift` (길게) | **뛰기** 버튼 (누르는 동안 4.6m/s) |
| 배변 치우기 | `E` 또는 돌봄 버튼 1번 | 돌봄 버튼 1번(근처 배변 시 강조) |
| 쓰다듬기 | `F` 또는 돌봄 버튼 5번 | 돌봄 버튼 5번 |
| 장착 패널 | 돌봄 버튼 2번 | 돌봄 버튼 2번 |
| 조명(낮/노을/밤) | `T` 또는 🌦 환경 패널 | 🌦 환경 패널 |
| 시점(추적/탑뷰) | `V` | 우상단 추적 버튼 |
| 소리 | `M` | 우상단 🔊 |
| 정문으로 | `Backspace` | 우상단 ↻ |
| 패널 닫기 | `Esc` / ✕ | ✕ |
| 산책 시작 | 온보딩 **🐶 산책 시작** (또는 `Enter`) | 동일 |

---

## 5. 자체 검증 결과 (`verify.mjs` — 핸드오프 폴더)

- 실행: `~/.local/bin/node verify.mjs` (Node 26.15.1). 결과 파일: 같은 폴더 `verify_report.json`.
- **최종 결과: PASS 400 / FAIL 0 (0 fail)**

| 섹션 | pass | fail | 내용 |
|---|---|---|---|
| files | 56 | 0 | 필수 파일·스크립트 순서·삭제 파일(car/vehicles/vehicles2/v6.css)·v7 JSON 구조 |
| syntax | 14 | 0 | 작성/수정 JS 전부 `node --check` |
| static | 58 | 0 | 개인정보·내부경로·PG·API키·금지 CSP 지시어·외부로드·브랜드명·차량 용어 0건, HUD id·돌봄 8버튼·48px/touch-action CSS |
| hooks | 21 | 0 | V6 훅·게이트 스폰·조이스틱 pointerId·.glb 훅·간판 로더·층수·펫·횡단보도·케어·광고·아이콘 연결 |
| breeds | 41 | 0 | 20종 스펙·카탈로그 동기화·전 20종 실제 Three.js 생성(툰·외곽선·눈 하이라이트 4·귀/꼬리·보행)·gait 20/20 고유·mergeBreedData/OVERRIDE |
| state | 38 | 0 | 보상(마일스톤·시간·스팟·배변·콤보)·감점/콤보 리셋·횡단보도 보너스·목욕/검진/접종·안전 산책 보너스 ×1.1·저장/복원·v6 이전·초기화 |
| crosswalk | 16 | 0 | 실제 OSM 139→122 사각형·중심 122 전부 안전·밖 도로 무단횡단·바 길이 밖·정문 스폰 안전·judge 쿨다운/이벤트 |
| ads | 22 | 0 | 14슬롯 기본 빈값·pending 토글·applyAdSlots·아이템 sponsorSlotId·V7_ICON_SLOTS 8종·setIcons/V7_ICONS |
| world-signs | 24 | 0 | 실 `world.js` 빌드: v7 1,080곳·가로 1,090(층수 상향 191)·펫 2곳·reloadSigns v4→v7 왕복 |
| runtime3d | 58 | 0 | 실 three.js r159 + 실 world.js + 미니 DOM: V6.init→패널 4종→돌봄 8종→저장/복원→산책 틱→무단횡단 배너·감점·콤보 리셋·쿨다운→안전 통과→견종 교체·동행·장비 3D·비/밤·주인 전환→reloadSigns→console.error 0 |
| readme | 52 | 0 | 삭제 파일·20견종·차이 견종·계약 키·미검증 한계·검증 결과 기재 |

- 검증 범위 상세:
  - `breeds`: 20종 전부 `MeshToonMaterial` 3단 DataTexture(NearestFilter) · 외곽선 2 · 눈 하이라이트 4 · 귀 2 · 꼬리 · 다리/몸통/꼬리/귀 보행 동작. 총 987 메시(견종당 37~59).
  - `state`: 초기 상태·마일스톤/시간/스팟/배변 보상·콤보 보너스·무단횡단 감점/콤보 리셋·횡단보도 보너스·목욕/검진/접종(다음 권장일·쿨다운·중복 방지·안전 산책 보너스 ×1.1)·localStorage 저장/복원·v6 저장 이전·초기화.
  - `world-signs`: 실 `world.js` 빌드(실 three.js r159 + 캔버스/PMREM 스텁, 약 5초)에서 `signInfo` = horizontal 1,090 · vertical 96 · labels 64 · total 1,250 · real 1,057 · floors 191 · pet 2 · sourceKind v7.

### 미검증 한계 (정직하게 기록)
- 이 작업 환경에는 **헤드리스 브라우저(Chromium/Playwright)가 없어** 실제 브라우저 WebGL 렌더링 픽셀·스크린샷·실제 DOM 클릭/터치 흐름·모바일 실기 동작은 **검증하지 못했습니다.**
- `runtime3d`는 실제 `vendor/three.min.js`(r159)·실제 `world.js`(PMREM·캔버스 2D를 스텁 처리)·실제 모든 v7/v6 모듈을 Node vm에서 실행한 것이며, WebGL 셰이더 컴파일·GPU 렌더 결과·`game.js`의 WebGLRenderer 초기화·`requestAnimationFrame` 루프·실제 이벤트 리스너(키보드/포인터) 배선은 코드 리뷰·정적 검사 수준입니다. 첫 브라우저 실행 시 콘솔 에러 0건과 터치 조이스틱 감도는 실기 확인이 필요합니다.
- `world.js`의 간판 아틀라스 텍스처(캔버스 `fillText`)는 Node 스텁에서 그려지지 않으므로 **한글 폰트 로드·간판 가독성·층수 간판이 건물 창문과 겹치지 않는지**의 시각 검증은 브라우저에서 확인해야 합니다(높이 수치는 데이터로 검증됨).
- 툰 쉐이딩 외곽선(BackSide 1.045배)은 메시 수를 견종당 +2개만 늘렸지만, 실제 GPU 드로우콜/저사양 모바일 프레임레이트는 미측정입니다.
- 지도·건물·상호 데이터의 정확도는 원본 OSM·공공데이터 실측(ODbL 1.0)에 따르며, 층수 없는 510곳(47.2%)은 기존 1층 높이(3.95m)로 배치됩니다.
- 확정본 `v7_korean_breeds_20.json`의 차이 견종 3종(`miniature_schnauzer`·`standard_poodle`·`jack_russell_terrier`)과 `v7_care_and_ad_slots.json`의 18개 케어 액션·8개 장비 슬롯 전체는 이 패키지에 강제 통합하지 않았습니다(경량 훅·매핑 표만 정렬, 최종 통합은 통합 담당).

---

## 6. 로컬 실행

```bash
# 이 폴더에서 정적 서버 실행 후 브라우저로 접속 (파일 경로는 상대경로만 사용)
python3 -m http.server 8080
```

- 외부 의존성 없음(모든 파일이 폴더 내 상대경로). `<meta>` CSP는 넣지 않았습니다(인라인 스타일·캔버스 텍스처·`onerror` 아이콘 대체 호환, 브라우저 콘솔 오류 방지). 정적 배포 보안 정책은 서버 응답 헤더에서 다루세요.
- `file://` 직접 열기보다 로컬 HTTP 서버 사용을 권장합니다.

---

## 7. 4인 TFT 통합 내역 — `neighborhood-driver-v7/` 테스트 배포 (2026-12-29)

> 이 폴더(`games/neighborhood-driver-v7/` → GitHub Pages `/neighborhood-driver-v7/`)는 위 v7 코어 엔진에 4인 TFT 산출물(최비나님 SVG 아이콘 · 김영숙님 확정본 데이터 · v6 상점 아이콘/OG)을 통합한 테스트 빌드입니다. `noindex, nofollow` 적용, 기존 v3(`/neighborhood-driver/`)·v4·v5·v6 경로는 변경하지 않았습니다.

### 7-1. 추가·교체 파일

| 파일 | 출처 | 비고 |
|---|---|---|
| `assets/icons/icon_poop_clean.svg` · `icon_equip.svg` · `icon_pet_hand.svg` · `icon_walk_fast.svg` · `icon_bath.svg` · `icon_vaccine.svg` · `icon_warning_cross.svg` · `icon_camera.svg` | 최비나님 `v7_brand_assets_2026-12-29` (2~9) | 256×256 라운드 벡터 SVG |
| `assets/icons/item_snack.svg` · `item_water.svg` · `item_stroller.svg` · `item_pee_pad.svg` · `item_medicine.svg` · `item_clothes.svg` · `item_raincoat.svg` · `item_umbrella.svg` | v6 브랜드 자산 (`v6_brand_assets_2026-12-29` 5~12) | 상점 카드·돌봄 버튼에 재사용 |
| `js/v7_integration.js` | 신규(통합 글루) | `window.V7_ICONS`/`V7Care.setIcons` 연결, 경고 배너·뛰기 버튼 SVG, 상점 `iconUrl` 연결, `applyAdSlots(json)` 호출 |
| `data/v7_korean_breeds_20.json` | 김영숙님 확정본 `1-v7_korean_breeds_20.json` (schema 7.0.0, 20종) | 원본 그대로 동봉 |
| `data/v7_korean_breeds_20.js` | 위 JSON의 **안전 매핑 오버라이드** 래퍼 | `window.V7_BREEDS_OVERRIDE` 로 주입(17종 병합, 신규 3종 미적용) |
| `data/v7_care_and_ad_slots.json` | 김영숙님 확정본 `2-v7_care_and_ad_slots.json` (schema 7.0.0) | 로드 시 `applyAdSlots(json)` 14슬롯 적용 · enabled 전부 false(기본 브랜드 0건) |
| `og-image.png` (1200×630) · `cover.png` (1600×900) | v6 브랜드 자산 | OG/Twitter 절대 URL 반영 |
| `css/v7.css` (수정) | — | SVG 아이콘 스타일 + 모바일(390×844) HUD 겹침 보정: `#v7Status top 64px`(브랜드와 4px 겹침 제거), `≤420px #v7CareBar bottom 140px`·`#attribution bottom 258px`(조이스틱·돌봄바 6px 겹침 제거), `≤720px #attribution bottom 204px` |
| `index.html` (수정) | — | OG/Twitter 절대 URL·og:url, `data/v7_korean_breeds_20.js`·`js/v7_integration.js` 태그, 경고 배너 `.cw-ico` → `icon_warning_cross.svg`, `#btnRun` → `icon_walk_fast.svg` |

`.glb` 샘플(`downloads/v7_glb_samples/` 13종)은 이번 첫 배포에 넣지 않았습니다(코어의 타요풍 3D 카툰 20견종 `MeshToonMaterial` 모델 유지, 로딩 속도·안정성 우선). 교체 훅 `window.V7_MODELS = { dog:{id:Object3D|fn}, character:{male,female} }` 는 §3 표 그대로 유효합니다.

### 7-2. 원터치 돌봄 HUD 8버튼 · 경고 배너 SVG 매핑

| 슬롯(`data-care`) | 버튼 | SVG |
|---|---|---|
| `poop` | 배변 치우기 | `assets/icons/icon_poop_clean.svg` |
| `equip` | 장착 | `assets/icons/icon_equip.svg` |
| `snack` | 간식 | `assets/icons/item_snack.svg` (v6) |
| `water` | 물 | `assets/icons/item_water.svg` (v6) |
| `pet` | 쓰다듬기 | `assets/icons/icon_pet_hand.svg` |
| `bath` | 목욕 | `assets/icons/icon_bath.svg` |
| `health` | 건강검진 | `assets/icons/item_medicine.svg` (v6 · 영양제·약) |
| `vaccine` | 예방접종 | `assets/icons/icon_vaccine.svg` |
| 경고 배너 `.cw-ico` | 무단횡단 경고 | `assets/icons/icon_warning_cross.svg` |
| 뛰기 버튼 `#btnRun` | 빠르게 걷기·뛰기 | `assets/icons/icon_walk_fast.svg` |
| `window.V7_ICONS.camera` | (보관) | `assets/icons/icon_camera.svg` — 코어에 산책 사진 버튼이 없어 HUD 미배치 |

- 상점 카드 아이콘: `snack→item_snack` · `water→item_water` · `pad→item_pee_pad` · `medicine→item_medicine` · `stroller→item_stroller` · `sweater→item_clothes` · `raincoat→item_raincoat` · `umbrella→item_umbrella` 8종 연결(삑삑이 공 `toy` 는 대응 SVG 없음 → 🎾 이모지 폴백 유지).
- SVG 로드 실패 시 각 버튼의 `iconFallback` 이모지/`onerror` 대체로 자동 폴백합니다.

### 7-3. 김영숙님 확정본 JSON 호환 점검 결과 (구조 차이 → 안전 부분만 매핑)

- `data/v7_korean_breeds_20.json`을 `window.V7_BREEDS_OVERRIDE` 로 그대로 넣으면 코어 `mapExternal` 이 다음처럼 변환해 **시각 회귀**가 생깁니다(실측):
  - `model_3d_params.body_scale` → `scale` 로 매핑되어 20종 전부 25~30% 축소(예: 말티즈 0.62 → 0.42).
  - `muzzle_length` → `snout.len = muzzle/0.13` 이 대부분 1.2 로 클램프되어 전 견종이 장구형 코가 됨.
  - `coat_pattern` 값(`solid_cream`, `red_urajiro`, `fawn_white_bib` …)이 코어 9종 무늬 어휘(`cream_cheeks`·`white_collar`·`saddle` 등)와 달라 무늬 장식이 사라짐(시바 우라지로·코기 흰 목 등).
- 그래서 `data/v7_korean_breeds_20.js` 는 확정본에서 **표기·안전 필드만** 병합합니다: `name_ko→name`, `name_en→nameEn`, `fluffiness→volume`, `coat_colors→palette`(primary→body·secondary→accent·accent→ear·belly·nose·paw), `ear_type/tail_type`(코어 별칭 정규화 후 유효값만; `prick→point`, `semi_pricked→fold`, `stub→bob`, `sickle→saber` 등).
- 코어 튜닝값 유지: `scale·snout·legLen·bodyLen·headScale·bodyRound·pattern·gait·desc·sizeClass`.
- 병합 17종(`bichon→bichon_frise` 별칭 포함) / 확정본에만 있는 신규 3종(`miniature_schnauzer`·`standard_poodle`·`jack_russell_terrier`)은 코어 20종(브리프 지정: 래브라도·스피츠·코카스파니엘 포함) 구성 유지차 미적용. 원본 JSON 은 `data/`에 그대로 보관합니다.
- `data/v7_care_and_ad_slots.json`은 구조가 코어 `applyAdSlots` 와 정합(`sponsor_ad_slots` 14개 · `sponsorSlotId` 동일) → 로드 시 `fetch` → `window.applyAdSlots(json)` 호출. 결과 `{applied:14, total:14, enabled:0}` (기본 브랜드 0, 배지 OFF). `care_actions` 18종·`equipment_slots` 8종은 §2-5 매핑 표대로 코어 6스탯·장비 4슬롯과 차이가 있어 강제 통합하지 않았습니다.

### 7-4. QA 결과 (Playwright · 390×844 모바일 · Chromium headless SwiftShader WebGL)

- 스크립트: `work/v7_qa/qa_v7.py` (페이지 단계별 실행 · `QA_MERGE=1` 합산), 보고서: `downloads/v7_qa/qa_report_local.json` · `downloads/v7_qa/qa_report_live.json`.
- **로컬 PASS 66 / FAIL 0** · **라이브 PASS 66 / FAIL 0** (콘솔 error 0 · pageerror 0 · 4xx/5xx 0 · 실패 요청 0).
- 검증 항목 요약: 첫 화면(차·탈것·후진 용어/스크립트 0, 20견종 칩·남/여·암수 UI, 돌봄 8버튼) / 시작 직후 중산초 정문(42.3, 51.3) 주인(41메시·툰 27·눈 하이라이트 4)+강아지(52메시·툰 35·하이라이트 4) 즉시 스폰 / 실제 간판 `places 1,080 · horizontal 1,090 · vertical 96 · total 1,250 · real 1,057 · floorSigns 191 · petSpots 2 · sourceKind v7` / 견종 전환(포메라니안·웰시코기·말티즈·골든리트리버 각 `v7-dog-<id>` 재생성, 하이라이트 4, 귀·꼬리·무늬 userData, 크기 차이 0.41→0.93m) / 동행 2마리 UI 입양·동행 / 돌봄 SVG 8종+배너+뛰기 `naturalWidth 256` / 돌봄 8버튼 동작(쓰담·간식·물·목욕·검진·접종·장착 패널·배변 정리 +3코인) / 상점 SVG 8종·카드 9 / 실제 간판 거리 샷(중산로 · 40m 내 실간판 12곳: 더벤티·가우라헤어·메콩짐24·본죽&비빔밥·라라토스트 등) / 펫숍(견생냥품 24시 무인펫샵 울산매곡점) 근접 토스트 / 무단횡단: 중산로 차도(횡단보도 밖) 진입 → 배너 `무단횡단! 횡단보도로 건너가세요 · 중산로 · 점수 −15점 · 안전 산책 콤보 1→0` · 점수 36→21 · 콤보 0 · 쿨다운 4초(1초 후 미재감점, 4.4초 후 재감점) / 횡단보도 안전 통과 +보너스 / HUD 겹침 0·뷰포트 이탈 0·터치 타깃 ≥48px.
- 증빙 스크린샷(`downloads/v7_qa/`): `v7_01_mobile_start.png`, `v7_02_mobile_spawn_cartoon.png`, `v7_03_mobile_breeds_care_icons.png`, `v7_04_mobile_real_signs_street.png`, `v7_05_mobile_crosswalk_warning.png` (+보조: `v7_03b_mobile_shop_icons.png`, `v7_04b_mobile_petshop.png`; 라이브는 `live_` 접두사).
- 한계: 이 환경의 headless Chromium SwiftShader에서는 페이지를 길게 두면 WebGL `CONTEXT_LOST_WEBGL` 경고가 간헐 발생합니다(v6 QA에서도 동일). 컨텍스트가 살아 있는 동안 촬영된 스크린샷만 증빙으로 채택했고, 실기 모바일 GPU 프레임레이트·터치 감도는 실기기 확인이 필요합니다.
- 보안: API 키·토큰·개인정보·외부 CDN 0건(모든 상대경로).

---

## 2-1. v7.2 추가 통합 (2026-12-29) — 블록 캐릭터 · ◀▶/걷기/뛰기 · 3인 TFT 모듈 전부

### 새 파일
- `js/v7_block_owner.js` — **오리지널 블록·토이 주인** (Kenney 휴먼 GLB 4종 삭제). 라운드-박스(베벨) 머리·몸통·팔·다리 + CanvasTexture 얼굴(눈·하이라이트·눈썹·코·미소·볼터치). 남(캡·후드·청바지·운동화) / 여(단발·머리핀·핑크 니트·화이트 이너·주름 스커트·레깅스). 어깨/엉덩이 피벗 스윙, 달리기 리얼·바운스, 우산 지원. `V7BlockOwner.build(gender, THREE, opts)`.
- `js/v7_underpass.js` + `js/v7_terrain.js` + `data/jungsan_underpasses.js` + `data/jungsan_dem.js` — 중산지하차도(way 814147669, 69.3m) · 중산지구지하차도(way 724532690, 39.8m) 절개 3D, 81×81 DEM 보간.
- `js/v7_traffic.js` — 5차종 AI 배경 통행 차량 16대, 스쿨존 서행·횡단보도 정차.
- `js/v7_npcs.js` + `data/v7_npc_greetings.js` — 어린이/어른/강아지 산책객 24명(8/8/8), 인사 84문장.
- `js/v7_bgm.js` — Web Audio BGM + SFX 8종(greet·bark·coin·poop_clean·equip·warning·horn·step). 상단 `#btnBgm`(🎵 BGM / 🔇 BGM) 토글, 첫 터치에 자동 재생.
- `js/v7_npc_graph.js` — OSM 인도 중심선을 실제 도로 폭만큼 옆으로 옮긴 보행 그래프(노드 1,680·엣지 1,643·횡단보도 엣지 31).
- `js/v7_corridor.js` — 절개장 판정 보조. 모듈 `isInCorridor()` 는 투영 s 를 램프 끝에서 clamp 해 종점 너머 10.25m 띠가 무한히 이어지듯 true 를 돌려주므로(정문 (42.3,51.3) 이 true), 실제 폴리라인 거리 d ≤ outerHalf+margin + s 범위로 판정한다.
- `data/jungsan_building_heights.js/.json` — 777동 높이 보강표 **동봉만**(미적용: 적용 시 건물 수백 동이 낮아져 간판 거치 조건 `h≥8/10` 이 탈락).

### world.js 변경
- 지면(`PlaneGeometry` 1장) → **`ShapeGeometry` + 지하차도 절개장 구멍 2개**(램프·개구부 ±15m, 데크 구간은 outerHalf ±10.25m). 구멍 다각형은 모듈 `getCorridors()` 의 실제 램프 곡선 샘플을 따라 생성.
- `inUnderpassCut()` (V7Corridor 기준, margin 0.5) — 도로 리본·차선·지그재그·횡단보도·인도가 절개장 안에서 잘림.
- `V7Underpass.build()` → `World.build()` → `V7Terrain.setData()` 순서.

### game.js 변경
- 이동: `WALK_SPEED 4.3` / `RUN_SPEED 8.8` / `BTN_TURN_SPEED 2.8` m/s, `groundYAt()` 로 램프·터널 바닥 y 추적(진입 금지가 아니라 내려간다).
- 추격 카메라: 동적 FOV `52 + runK*11 + spdK*2.5`(뛰기 최대 65.5°), 달리기 시 상하 바운스·롤, `#speedLines` 오버레이, 발밑 먼지 스프라이트 56개 풀.
- `V72_TICK`: 교통(terrainHeightFn = 절개장 안에서 램프/터널 바닥 높이 → 차량이 지하차도로 내려갔다 올라온다. 데크 위를 직교로 지나는 차량은 heading dot < 0.55 로 판별해 지면 유지) · NPC · 인사 버튼 5Hz 갱신 · BGM 무드 1초 · 발소리 SFX · 먼지 · 스피드라인.
- `#btnGreet`(👋 인사하기 {이름}) / NPC 탭 / `E` 키 → `doGreet()`: 5m 내 NPC 에게 말풍선·하트, `+점수 +코인`, 8초 쿨다운.
- `window.V72.state()`, `window.V7Game.doGreet/setBgm/v72`, `window.__ALLEY_DEBUG__.doGreet/setBgm/v72`.

### index.html / css
- `#v7MovePad`: 왼쪽 그룹 ◀ `#btnTurnLeft` / ▶ `#btnTurnRight`(62px) · 오른쪽 그룹 걷기 `#btnWalk`(78px) / 뛰기 `#btnRun`(86px), 높이 62px, `touch-action:none`, 멀티터치(pointerId 별) 완전 지원.
- `#speedLines`, `#btnGreetHost/#btnGreet`, `#btnBgm`, 상단 `v7.2` 표기.

### 의도적으로 안 한 것(한계)
- `downloads/v7_glb_mint_cc0/` 소형견 CC0 GLB 7종(12.4MB) **미연동** — 모바일 초기 페이로드 증가 대비 이득이 작아 기존 강아지 GLB 5종 유지.
- DEM 은 로드(81×81, `rel`)만 하고 월드·차량 y 에는 쓰지 않음(평면 월드, 문턱 ±16m). 지하차도 깊이만 모듈이 담당.
- 건물 높이 보강표 777동 미적용(위 참고).
- NPC 말풍선은 모듈의 256×128 캔버스 2줄 제한 → 아주 긴 인사(예: "…반짝반짝해!")는 끝이 잘려 보일 수 있음.
