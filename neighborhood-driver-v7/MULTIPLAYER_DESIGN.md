# MULTIPLAYER_DESIGN — v6_chat.js ChatAdapter 연동 메모

이 문서는 v6 1차 MVP의 로컬 채팅(`js/v6_chat.js`)을 추후 멀티플레이 서버 채팅으로 **모듈 교체**하기 위한 최소 인터페이스 명세입니다.
서버 아키텍처·방 구조·모더레이션·비용 산정의 상세 설계는 별도 전담 문서(`MULTIPLAYER_CHAT_ARCH.md`)를 따르며, 여기서는 코어 모듈이 노출하는 **교체 훅과 메시지 스키마**만 정의합니다.

## 1. 현재 구조 (로컬 목업)

```
v6_ui.js  ──(V6Chat.attach / send / npcEvent)──►  V6Chat (런타임 글루)
                                                     │  adapter.send(msg)
                                                     ▼
                                        ChatAdapter (현재: createLocalAdapter)
                                                     │  adapter.onMessage(msg)
                                                     ▼
                                   state.chat[] (localStorage 최근 40건) + UI 렌더
```

- `V6ChatCore`: 순수 함수(메시지 생성, 로그 보관, NPC 대사 선택·토큰 치환, 키워드 분류). 서버가 붙어도 그대로 유지됩니다.
- `V6Chat`: 어댑터 연결/해제, 수신 메시지 → `state.chat` 반영, UI 콜백(`onChange`) 호출.

## 2. ChatAdapter 인터페이스

로컬 목업과 WebSocket 구현이 같은 형태(duck typing)를 가집니다. `createBaseAdapter(id, transport)`가 공통 껍데기를 제공합니다.

| 멤버 | 시그니처 | 설명 |
|---|---|---|
| `id` | string | 어댑터 식별자 (`local-npc-adapter`, `ws-adapter`) |
| `transport` | `'local' \| 'websocket'` | 전송 방식 |
| `connect()` | `() => Promise<boolean>` | 연결 시작. 성공 시 `onStatus('connected')` |
| `disconnect()` | `() => void` | 타이머/소켓 정리, `onStatus('disconnected')` |
| `isConnected()` | `() => boolean` | 현재 연결 여부 |
| `getStatus()` | `() => 'disconnected' \| 'connecting' \| 'connected' \| 'error'` | 상태 문자열 |
| `send(message)` | `(message: ChatMessage) => Promise<boolean>` | 사용자 메시지 전송. 미연결이면 reject(`adapter_not_connected`) |
| `onMessage(handler)` | `(msg: ChatMessage) => void` 등록, 해제 함수 반환 | 서버/목업이 만든 **수신** 메시지 전달 |
| `onStatus(handler)` | `(status: string) => void` 등록, 해제 함수 반환 | 연결 상태 변화 |

### 교체 방법 (로컬 → WebSocket)

```js
// v6_ui.js init() 안에서 attach 이후 한 줄 교체
const ws = V6.createWebSocketAdapter('wss://<서버주소>/rooms/<roomId>');
V6Chat.setAdapter(ws);          // 기존 어댑터 리스너 해제 후 교체
ws.connect();                   // 연결되면 onStatus('connected')
```

- `V6Chat.setAdapter(adapter)`가 이전 어댑터의 `onMessage/onStatus` 등록을 해제하고 새 어댑터를 연결합니다.
- `V6Chat.send(text)`는 로컬 echo(`userSend`)로 `state.chat`에 먼저 넣고 `adapter.send(msg)`를 호출하므로, 서버가 같은 메시지를 echo로 되돌려 보내는 경우 **메시지 id 기준 중복 제거**가 서버 어댑터 쪽에 필요합니다.
- `createWebSocketAdapter(url, opts)`는 프레임 `{ type: 'chat.message', roomId, message }`를 보내고, 수신 프레임 `{ type: 'chat.message', message }` 또는 평면 메시지 객체를 `makeMessage()`로 정규화해 `onMessage`로 전달합니다. 서버 주소는 인자로만 받으며 기본값으로 연결하지 않습니다.

## 3. 메시지 스키마

```jsonc
{
  "id": "m-mc4k2x-17",          // 클라이언트 생성 고유 id (중복 제거 키)
  "roomId": "local-neighborhood", // 방 id (서버 연동 시 동네/반경 방 id로 치환)
  "from": "user",                // "user" | "npc" | "system"
  "nick": "나",                  // 표시 닉네임 (최대 20자)
  "text": "안녕하세요!",           // 최대 200자, 공백 정규화
  "ts": 1766966400000,           // epoch ms
  "kind": "chat",                // "chat" | "system"
  "lineKey": "reply:hello"       // (선택) NPC 응답 분류 키 — 서버 메시지에서는 생략 가능
}
```

- `V6ChatCore.makeMessage()`가 길이 제한·기본값을 강제합니다.
- 로컬 저장은 `state.chat` 최근 `walk.maxChatLog`(기본 40)건. 서버 연동 시에도 동일 배열을 최근 로그 캐시로 씁니다.
- 표시 타임스탬프는 `V6ChatCore.timestampLabel(ts)` (로컬 시간 `HH:MM`).

## 4. 상태 동기화 이벤트 훅

이벤트 소스는 두 가지이며, 서버 어댑터는 아래 훅만 알면 됩니다.

| 훅 | 호출 시점 | 용도 |
|---|---|---|
| `V6Chat.attach({ getState, getContext, onChange, adapter? })` | 부팅 1회 | 상태 접근자·문맥 공급자·UI 콜백 등록 |
| `onChange(message)` | 메시지 1건이 `state.chat`에 반영된 직후 | 채팅 패널 DOM 추가 / 미읽음 배지 |
| `onChange(null, status)` | 어댑터 `onStatus` 변화 | 채팅 패널 상태 문구 표시 |
| `getContext()` | 어댑터가 응답을 만들 때 | `{ weather, timeOfDay, timeName, tempC, dogName, dogBreed, breedName, place }` — 로컬 NPC 반응용 문맥 |
| `V6Chat.npcEvent(state, ctx)` | 로컬 이벤트(배변·정리·추위·스팟·날씨 변화 등) | 로컬 NPC 메시지 1건 추가. 서버 모드에서는 서버 브로드캐스트로 대체 가능 |

게임 상태 변경(강아지 추가·장착·날씨 등)은 `V6State`(localStorage `nd_v6_save_v1`)에만 반영되며, 서버로 보낼 필요가 있는 이벤트가 생기면 이 표에 행을 추가해 어댑터의 선택 메서드(`sendPresence(statePatch)` 등)로 확장하는 방식을 권장합니다. 1차 MVP에는 구현되어 있지 않습니다.

## 5. 모더레이션·스팸 방지 최소 훅

- **길이/공백 제한**은 `makeMessage()`에서 이미 적용(텍스트 200자, 닉네임 20자).
- **전송 속도 제한**: `V6Chat.send()` 진입점 또는 서버 어댑터 `send()` 앞에 최소 간격(예: 1초)과 분당 상한을 두는 것을 권장합니다(1차 MVP 미구현).
- **로컬 목업 응답 지연**: `createLocalAdapter({ delayMs })`로 조절하며 기본 420~940ms 지연으로 연속 응답을 완화합니다.
- 신고·차단·금칙어 처리는 서버 전담 문서(`MULTIPLAYER_CHAT_ARCH.md`)의 규칙을 따릅니다.
