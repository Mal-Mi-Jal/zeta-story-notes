# zeta 화면 구조 메모 (0단계)

## 2026-12-02 1차 확인 (tools/dom-probe, 프로필 선택 전 화면)

### 가장 중요한 사실: 대화 화면은 iframe 안
- 페이지 주소: `https://zeta-ai.io/ko/rooms/<방 UUID>` — 바깥 페이지에는 말풍선·입력칸이 없다.
- 대화 화면 전체: **`https://frame.pingpong.ai/v1/index.html`** iframe (다른 출처, 480×835).
- → 콘텐츠 스크립트는 `matches: ["https://frame.pingpong.ai/*"], all_frames: true` 로 iframe 안에서 돌아야 한다.
- → iframe 주소에는 방 ID가 없다. 방 ID는 바깥 페이지(zeta-ai.io) URL에만 있음.
  - 설계: zeta-ai.io에도 작은 콘텐츠 스크립트를 두고 방 ID를 읽어 background에 `tabId → roomId`로 알려 준다. iframe 스크립트는 background에 "내 탭의 방 ID"를 물어본다 (`sender.tab.id` 사용). 사이드 패널도 같은 tabId로 방을 안다.
  - 보조 키: 헤더의 플롯 제목.

### 선택자 (클래스는 Tailwind라 바뀌기 쉬움 → data-testid / role / aria-label / id 접두어 우선)

| 대상 | 선택자 | 비고 |
|---|---|---|
| 대화 목록 | `[role="log"][aria-label="Chat messages"]` | `flex-col-reverse` + 가상 스크롤(각 항목 `position:absolute`, `data-index`). **화면에 보이는 메시지만 DOM에 있음** → 핀은 보이는 말풍선에서만, 새 말풍선은 MutationObserver로 감지 |
| 메시지 1개 | `[data-key^="message-"]` (안쪽 `[id^="message-MESSAGE-"]`) | id가 메시지마다 고유 → 노트에 `messageId`로 저장해 중복 핀 방지 |
| 인트로 블록 | `[data-key="intro-info"]` | 핀 대상 아님 |
| 내레이터(지문) 말풍선 | 메시지 안에 아바타 `img`가 없고 `div.chat` 안에 `em` | 지문은 `em`(기울임, `text-white/60`) |
| 캐릭터 말풍선 | 메시지 안 `img.rounded-full`(아바타) + 이름 `span.caption1` + 본문 `div.chat` | 화자 이름 = 아바타 옆 `span.caption1` |
| 본문 텍스트 | 메시지 안 `.chat` | `whitespace-pre-wrap` |
| 헤더 플롯 제목 | `[data-testid="chat-header-profile"] span` | |
| 하단 입력 영역 | `[data-testid="chat-bottom-dock"]` | 프로필 선택 전이라 비어 있었음 → **입력칸은 2차 확인 필요** |
| 기타 | `--plugin-hud-height`, `--plugin-override-top-height` CSS 변수 | zeta 자체 플러그인 자리(HUD)가 있음. 우리 확장은 이 자리를 건드리지 않는다 |

### 스타일 (말풍선)
- 본문 글자 `15px/400`, 지문 색 `rgba(255,255,255,0.6)`, 캡션 `12px` `rgba(255,255,255,0.5~0.7)`, 말풍선 모서리 `12px` (`rounded-12`), 배경 `bg-gray-main`, 헤더 모델 버튼 `bg-gray-800 rounded-xl`, 글꼴 `font-pretendard`.

## 2026-12-02 2차 확인 (프로필 선택 후, 보내기 전)

| 대상 | 선택자 | 비고 |
|---|---|---|
| 입력 영역 | `[data-testid="composer-input-box"]` | |
| **입력칸** | `textarea[name="message"]` (aria-label·placeholder "내용 입력하기") | React 제어 컴포넌트일 가능성 큼 → `value`만 바꾸면 반영 안 될 수 있음. 네이티브 setter(`HTMLTextAreaElement.prototype`의 `value` setter) + `input` 이벤트로 넣고, 실제로 보내기 버튼이 활성화되는지 확인 |
| 보내기 | `[data-testid="chat-send-button"]` (aria-label "Send") | **우리 확장은 절대 누르지 않는다** (자동 전송 금지). 존재 확인용으로만 |
| 별표 넣기 | `button[aria-label="Insert asterisk"]` | zeta 자체 지문(*…*) 기능. 우리 기억 상기 문장도 같은 별표 형식을 쓰면 자연스럽다 |
| 추천 답변 | `button[aria-label="Suggested replies"]` | |
| 하단 플러그인 버튼 | `[data-testid="action-panel-button"]` (예: aria-label "웹툰") | zeta 자체 플러그인 자리. 우리 버튼을 여기에 끼워 넣지 않는다 |
| 메시지 메뉴 버튼 | `button[aria-label="Report message"|"Edit message"|"Regenerate answers"]` | 마지막 메시지에만 보임. 우리 📌 버튼은 이들과 겹치지 않는 위치(말풍선 오른쪽 위)에 |
| 이미지 메시지 | 메시지 안 `button[aria-label="View image"]` + `img.rounded-12` (아바타·이름 없음) | 핀 대상에서 제외 |
| 캐릭터 메시지 본문 | `.chat` 안 `p`, 지문은 `em`(`text-white/70`) | 한 말풍선 안에 대사와 지문이 섞일 수 있음 → 핀 저장 시 `em`은 `*…*`로 감싸서 보존 |

### 2026-12-02 실사용에서 발견한 제약
- **대화 iframe은 sandbox이고 `allow-forms`가 없다.** `<form>` + `type="submit"`으로 만든 핀 팝오버의 저장이 콘솔에 `Blocked form submission to '' because the form's frame is sandboxed and the 'allow-forms' permission is not set.`를 남기고 아무 일도 하지 않았다 → 콘텐츠 스크립트에서는 form 제출을 쓰지 않고 버튼 click·keydown으로 직접 처리한다.
- 확장을 새로고침(↻)하면 이미 열린 zeta 탭의 콘텐츠 스크립트는 확장과 끊긴다("Extension context invalidated") → 사용자에게 페이지 새로고침 안내를 띄운다.

### 2026-12-02 유저 말풍선 확인 (스크린샷)
- 오른쪽 정렬, 이름(대화 프로필 이름)과 아바타가 **오른쪽**, 말풍선 배경은 보라색 계열. 지문(`*…*`)은 같은 말풍선 안에서 기울임.
- 📌를 오른쪽 위에 붙이면 아바타와 겹침 → 유저 말풍선은 왼쪽 위에 배치. 판별은 구조 단서 + 위치(본문 박스 가로 중심이 대화 목록 중심보다 오른쪽).
- 기억 상기 문장 `*지금까지: …*` + 내 말이 한 말풍선으로 보내지는 것 확인, 다음 응답 지문이 해당 내용을 이어받는 것 1회 관찰(표본 1).

### 아직 못 본 것 (보내기 전이라) — 위에서 해결
- **유저 말풍선**: 캐릭터 말풍선처럼 아바타+이름 구조일 가능성(대화 프로필 이름). 첫 테스트 대화 때 확인하고 여기에 추가. 확인 전에는 화자 이름을 못 찾으면 `speaker: null`로 저장.

### 써 보며 발견한 다른 불편 (범위 밖, 설명서 '관찰' 칸에 기록)
1. 프로필 선택 카드: 밝은 그림 위에 흰 설명 글씨가 바로 올라가 읽기 어렵다 (어두운 그라데이션 없음).
2. 입력칸 옆 아이콘 버튼(웹툰, 추천 답변, 별표 등)과 스냅샷 기능이 무엇을 하는지 눌러 보기 전에는 알기 어렵다 (툴팁·첫 사용 안내 없음 — 사용자 관찰, 이미 안내가 있는데 못 봤을 가능성도 있음).
→ 우리 확장에는 반대로 적용: 모든 아이콘 버튼에 툴팁·aria-label, 처음 설치 시 3단계 안내(핀 → 노트 → 기억 상기).
