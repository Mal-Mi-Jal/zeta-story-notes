# API 약속 — 데이터·설정·메시지 (확정 2026-12-02, Claude)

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
      "tag": "약속",
      "speaker": "하린",
      "source": "pin",
      "messageId": "message-MESSAGE-…",
      "selected": true,
      "createdAt": "2026-12-03T10:00:00+09:00"
    }
  ]
}
```

| 필드 | 규칙 |
|---|---|
| `id` | `n_<Date.now()>`, 같은 ms 충돌 시 `_2` 등 덧붙임 |
| `text` | 핀: 말풍선(또는 드래그 선택) 텍스트. 지문 `em`은 `*…*`로 감싸 보존 (recap이 별표를 지움) |
| `tag` | `인물` \| `관계` \| `사건` \| `약속` \| `설정` \| `기타` (기본 `사건`) |
| `speaker` | 화자 이름, 못 찾으면 `null` |
| `source` | `pin` \| `manual` |
| `messageId` | 핀일 때 말풍선 `[id^="message-MESSAGE-"]`의 id (중복 핀 방지). manual은 `null` |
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
| `ROOM_INFO` | `content.js`(iframe) → background | `{ roomTitle }` — 헤더 플롯 제목 | 없음 |
| `GET_ROOM` | content.js 또는 panel → background | `{ tabId? }` — content는 생략(`sender.tab.id` 사용), panel은 현재 탭 id | `{ tabId, roomId, roomTitle }` (모르면 `roomId: null`) |
| `ROOM_CHANGED` | background → panel | `{ tabId, roomId, roomTitle }` — `tabRooms`가 바뀔 때 | 없음 (패널이 닫혀 있으면 오류 → background에서 무시) |
| `FILL_INPUT` | panel → content.js (`chrome.tabs.sendMessage(tabId, …)`) | `{ text }` | `{ ok: true }` \| `{ ok: false, reason: "NO_INPUT" }` |

- `ROOM_INFO`는 같은 탭의 기존 값에 **덮어 합친다** (roomId·roomTitle이 다른 프레임에서 따로 옴).
- `FILL_INPUT`은 입력칸 `textarea[name="message"]`에 네이티브 setter + `input` 이벤트로 채우기만 한다. **보내기 버튼(`chat-send-button`)은 절대 누르지 않는다.** 탭의 모든 프레임에 가므로 frame.pingpong.ai의 content.js만 응답하고, `room-id.js`는 이 메시지를 무시한다.
- 사이드 패널은 툴바 아이콘 클릭으로 연다: background에서 `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`.

## 5. 순수 함수 (Claude 소유, 패널은 `import`)

```js
import { buildRecap, TAG_ORDER, DEFAULT_MAX_CHARS } from '../src/recap.js';
import { getHints, FIXED_TIPS } from '../src/guide.js';

const picked = notes.filter((n) => n.selected);                 // 화면 순서 그대로
const r = buildRecap(picked, { maxChars: settings.recapMaxChars });
// r = { text: '*지금까지: …*', length, overLimit, count }       // 넘어도 자르지 않음
const hints = getHints(editedText, { noteCount: picked.length, maxChars: settings.recapMaxChars });
// hints = [{ code: 'NEGATIVE'|'TOO_LONG'|'REPEAT'|'TOO_MANY', message, where }]  // where는 찾은 표현 또는 null
```
- 둘 다 ES 모듈 → `panel.html`에서 `<script type="module" src="panel.js">`.
- `getHints`는 사용자가 고친 편집칸 문장으로 다시 부른다 (recap 결과가 아니라).
