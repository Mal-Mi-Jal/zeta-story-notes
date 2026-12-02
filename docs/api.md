# API 약속 — 데이터·설정·메시지 (확정 2026-12-02, Claude · 2차: Gemini 검토 반영)

> 바꾸려면 이 파일을 먼저 고치고 커밋 메시지에 적는다. 기준: `docs/orca-run.md` 3장.

## 1. 저장소

| 저장소 | 키 | 값 | 쓰는 곳 |
|---|---|---|---|
| `chrome.storage.local` | `notes:<roomId>` | 방 노트 (아래 2) | `src/storage.js` (패널·content 둘 다 이 모듈로만) |
| `chrome.storage.local` | `settings` | 설정 (아래 3) | `src/storage.js` |
| `chrome.storage.session` | `tabRooms` | `{ "<tabId>": { "roomId": "…", "roomTitle": "…" } }` | `src/background.js`만 (서비스 워커가 잠들어도 유지되게 session에) |

- 패널은 저장 후 다시 그리기를 `chrome.storage.onChanged`로 한다 (content가 핀을 저장해도 패널이 자동 갱신). 별도 "저장됨" 메시지 없음.

## 2. 노트 데이터 `notes:<roomId>`

```json
{
  "roomId": "3f2a…(zeta URL의 방 UUID)",
  "roomTitle": "하린과 대학 축제",
  "notes": [
    {
      "id": "n_1733200000000",
      "text": "어제 둘은 축제에서 다시 만나기로 약속했다.",
      "quote": "내일 축제에서 다시 만나요!",
      "tag": "약속",
      "speaker": "하린",
      "speakerAvatar": "https://…(zeta 화면의 아바타 img 주소)",
      "source": "pin",
      "messageId": "message-MESSAGE-…",
      "blockIndex": 0,
      "selected": true,
      "createdAt": "2026-12-03T10:00:00+09:00"
    }
  ]
}
```

| 필드 | 규칙 |
|---|---|
| `id` | `n_<Date.now()>`, 같은 ms 충돌 시 `_2` 등 덧붙임 |
| `text` | 기억할 한 줄(사실 서술). 핀일 때 팝오버에서 사용자가 적음. **기억 상기(recap)는 이것만 쓴다** |
| `quote` | 핀: 말풍선(또는 드래그 선택) 원문, 지문 `em`은 `*…*`로 보존. 참고용으로만 보관, recap에 안 들어감. manual은 `null` (plan.md 4장 6번) |
| `tag` | `인물` \| `관계` \| `사건` \| `약속` \| `설정` \| `기타` (기본 `사건`) |
| `speaker` | 화자 이름, 못 찾으면 `null` |
| `speakerAvatar` | 핀일 때 말풍선 아바타 `img`의 http(s) 주소, 없으면 `null` (manual·내레이터 포함). 패널 `<img>` 표시에만 사용, 못 불러오면 이름 첫 글자 원형 (CLAUDE.md 2장 2번 예외) |
| `source` | `pin` \| `manual` |
| `messageId` | 핀일 때 말풍선 `[id^="message-MESSAGE-"]`의 id (중복 핀 방지). manual은 `null` |
| `blockIndex` | 핀일 때 한 턴(`messageId` 1개) 안의 블록 순번(지문·화자 말풍선별, 0부터). manual은 `null`. 중복 핀 판정은 `messageId` + `blockIndex`(없으면 0) + `text` |
| `selected` | 기억 상기에 넣을지 (체크박스) |
| `createdAt` | ISO 8601 |
| 배열 순서 | 패널에서 드래그한 순서 = recap의 같은 태그 안 순서 |

## 3. 설정 `settings`

```json
{ "recapMaxChars": 300, "hideGuide": false, "hideOnboarding": false }
```
- 없으면 위 기본값. `hideOnboarding`은 처음 사용 3단계 안내 "다시 보지 않기".

## 4. 메시지 (`chrome.runtime.sendMessage` / `chrome.tabs.sendMessage`)

모든 메시지는 `{ type: "대문자_이름", ... }`. 응답이 없는 메시지에는 `sendResponse`를 부르지 않는다.

| type | 보내는 쪽 → 받는 쪽 | 보내는 값 | 응답 |
|---|---|---|---|
| `ROOM_INFO` | `room-id.js`(zeta-ai.io) → background | `{ roomId }` — URL `/rooms/<id>`에서, URL 바뀔 때마다 | 없음 |
| `ROOM_INFO` | `content.js`(iframe) → background | `{ roomId, roomTitle }` — roomId는 `GET_ROOM`/`ROOM_CHANGED`로 받은 값, roomTitle은 헤더 플롯 제목 | 없음 |
| `GET_ROOM` | content.js 또는 panel → background | `{ tabId? }` — content는 생략(`sender.tab.id` 사용), panel은 현재 탭 id | `{ tabId, roomId, roomTitle }` (모르면 `roomId: null`) |
| `ROOM_CHANGED` | background → panel (`runtime.sendMessage`) + 그 탭의 content (`tabs.sendMessage`) | `{ tabId, roomId, roomTitle }` — `tabRooms`가 바뀔 때, 그리고 `tabs.onActivated`로 탭이 바뀔 때 | 없음 (받는 쪽이 없으면 오류 → background에서 무시) |
| `FILL_INPUT` | panel → content.js (`chrome.tabs.sendMessage(tabId, …)`) | `{ text }` | `{ ok: true, prepended: boolean }` \| `{ ok: false, reason: "NO_INPUT" }` |

- `ROOM_INFO`는 **방 ID별로 덮어쓴다 (합치지 않는다).**
  - `room-id.js`의 `roomId`가 지금 값과 다르면 `tabRooms[tabId] = { roomId, roomTitle: null }`로 통째로 바꾼다 (방 A 제목이 방 B에 남지 않게). 같으면 무시. 방 밖(`/rooms/` 아님)이면 `roomId: null`.
  - content.js의 `{ roomId, roomTitle }`는 `roomId`가 지금 탭의 값과 같을 때만 제목을 넣고, 다르면 버린다.
- 탭 전환은 **background가 `chrome.tabs.onActivated`로 감지**해 `ROOM_CHANGED`를 보낸다 (패널은 듣기만). 닫힌 탭은 `tabs.onRemoved`에서 `tabRooms`에서 지운다.
- `FILL_INPUT`은 입력칸 `textarea[name="message"]`에 네이티브 setter + `input` 이벤트로 채우기만 한다. 쓰던 글이 있으면 덮어쓰지 않고 **그 앞에** 기억 상기 문장 + 줄바꿈을 붙이고 `prepended: true`. **보내기 버튼(`chat-send-button`)은 절대 누르지 않는다.** 탭의 모든 프레임에 가므로 frame.pingpong.ai의 content.js만 응답하고, `room-id.js`는 이 메시지를 무시한다.
- 사이드 패널은 툴바 아이콘 클릭으로 연다: background에서 `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`.

## 5. 순수 함수 (Claude 소유, 패널은 `import`)

```js
import { buildRecap, TAG_ORDER, DEFAULT_MAX_CHARS } from '../src/recap.js';
import { getHints, FIXED_TIPS, countChars } from '../src/guide.js';

const picked = notes.filter((n) => n.selected);                 // 화면 순서 그대로
const r = buildRecap(picked, { maxChars: settings.recapMaxChars });
// r = { text: '*지금까지: …*', length, overLimit, count }       // 넘어도 자르지 않음
const hints = getHints(editedText, { noteCount: picked.length, maxChars: settings.recapMaxChars, notes: picked });
// hints = [{ code, message, where }]  — 순서: NEGATIVE → TOO_LONG → REPEAT → TOO_MANY → QUOTE_LIKE (코드마다 최대 1개)
//   NEGATIVE where='하지 마' 등 찾은 표현 · TOO_LONG where='312/300자' · REPEAT where='하린' · TOO_MANY where='7개 선택'
//   QUOTE_LIKE where=대사처럼 보이는 노트 앞 20자+'…' (80자 초과 · 요/!/?/~ 끝 · 따옴표 포함 중 2개 이상, plan.md 4장 6번)
const shown = `${countChars(editedText)} / ${settings.recapMaxChars}자`;  // 글자 수 표시
```
- `notes`(고른 노트)를 넘기면 `QUOTE_LIKE`를 노트별로 검사하고, 없으면 편집칸 문장(`*지금까지: …*` 껍데기 제외)으로 검사. 노트 하나만 검사하려면 `isQuoteLike(text)`.
- **인자 이름은 `noteCount`** (selectedCount 아님). 잘못된 인자(null·NaN, maxChars 0·음수)는 기본값으로 처리.
- **글자 수는 `guide.js`의 `countChars` 하나만** 쓴다 (이모지·결합 문자 1자 = 사용자 체감). `textarea.value.length` 금지. recap의 `length`도 같은 기준.
- **고정 팁은 `guide.js`의 `FIXED_TIPS` 하나만** (패널 HTML에 직접 쓰지 않는다). "보내는 것도 대화 1턴" 안내 포함.
- 함수 이름은 위 그대로 정적 `import` (후보 이름 찾기·임시 함수 폴백 없이).
- 둘 다 ES 모듈 → `panel.html`에서 `<script type="module" src="panel.js">`.
- `getHints`는 사용자가 고친 편집칸 문장으로 다시 부른다 (recap 결과가 아니라).

## 6. 콘텐츠 스크립트 로딩 (ES 모듈)

`content_scripts`는 일반(classic) 스크립트로만 실행돼 `export`/`import` 문을 못 쓴다. 그래서:

| manifest `content_scripts.js` (classic 진입 파일, Claude) | 불러오는 ES 모듈 (Gemini) |
|---|---|
| `src/entry-frame.js` (frame.pingpong.ai, all_frames) | `src/content.js` → 그 안에서 `import`로 `zeta-dom.js`, `storage.js` |
| `src/entry-page.js` (zeta-ai.io) | `src/room-id.js` |

- 진입 파일은 `import(chrome.runtime.getURL('src/content.js'))` 한 줄. 불러온 모듈도 content script 권한(`chrome.runtime`, `chrome.storage`)을 그대로 쓴다.
- 불러오는 모든 모듈(간접 import 포함)은 `web_accessible_resources`(matches: frame.pingpong.ai, zeta-ai.io)에 있어야 한다. 지금: `content.js`, `zeta-dom.js`, `storage.js`, `room-id.js`. **새 모듈을 만들면 review-log에 "manifest 요청"**.
- 모듈끼리는 상대 경로 `import`(`./zeta-dom.js`) → `test/zeta-dom.test.js`에서 Node로 그대로 `import` 가능.
- `background.js`는 `"type": "module"`이라 바로 `import` 가능.
