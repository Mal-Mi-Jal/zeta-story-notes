# 교차 검토 기록

형식: 심각도(높음/중간/낮음) / 파일:줄 / 무엇이 문제 / 어떻게 재현. 적기만 하고 고치는 건 만든 쪽이.

## Claude가 본 것

### 2026-12-02 · 1단계 `panel/` (Mal-Mi-Jal/GeminiBranch `7b137d6`)

규칙 점검 결과는 모두 통과: 자동 전송·`chat-send-button` 없음, `fetch`·외부 URL·외부 글꼴·CDN 없음(`--sn-font`은 로컬 글꼴만), `innerHTML` 대신 `textContent`, 가짜 노트 5개는 지어낸 문장.

| 심각도 | 파일:줄 | 무엇이 문제 | 어떻게 재현 |
|---|---|---|---|
| 중간 | panel/panel.js:998 | `getGuideHints(text, { selectedCount, maxChars })` — 실제 `src/guide.js`의 `getHints`가 받는 이름은 `noteCount`(api.md 5장). 모듈이 로드되면 `TOO_MANY` 힌트가 절대 안 뜬다 | 노트 6개 선택 → [기억 상기] → "3~5개를 권장해요"가 안 나옴 |
| 중간 | panel/panel.js:957, 965, 1205, 1272 | 미리보기를 고친 뒤 닫기·바깥 클릭·Esc로 닫으면 고친 문장이 사라지고, 다시 열면 노트에서 새로 만든 문장으로 덮어씀. 경고 없음 | 미리보기에서 문장 수정 → Esc → 다시 [기억 상기] → 수정 내용 없음 |
| 중간 | panel/panel.js:18, 22, 234 | 설정 키 이름 `onboardingDismissed`가 api.md 3장 `hideOnboarding`과 다름. 저장도 `localStorage`의 `sn_stage1_settings_v1`(1단계 임시라 TODO 있음) → 2단계에서 `chrome.storage.local`의 `settings`로 바꿀 때 이름도 맞출 것 | 코드 비교 |
| 낮음 | panel/panel.js:199-219 | 함수 이름을 여러 후보(`formatRecap`, `analyzeGuide`, `default` …)로 찾고, 실패하면 조용히 임시 함수를 씀. 이름이 api.md로 확정됐으니 정적 `import { buildRecap } …`/`{ getHints } …`로 바꾸고 임시 함수(84-191줄) 삭제 권장. 지금은 실패를 알아챌 수 없음 | `src/guide.js` 이름을 바꿔도 패널은 오류 없이 폴백으로 동작 |
| 낮음 | panel/panel.js:991-993 | 글자 수를 `text.length`(UTF-16)로 셈. recap·guide는 `[...text].length`(코드 포인트) → 이모지가 있으면 화면의 "n / 300자"와 `TOO_LONG` 판정이 어긋남 | 미리보기에 이모지 몇 개 넣고 경계 근처(299~301자)에서 비교 |
| 낮음 | panel/panel.html:286-300 | 고정 팁 5개를 HTML에 직접 씀. `src/guide.js`의 `FIXED_TIPS`와 두 군데가 됨 → 팁 하나 고치려면 두 곳 수정(면접 즉석 수정 원칙과 어긋남). `FIXED_TIPS`로 그리기 권장 | 코드 비교 |
| 낮음 | panel/panel.html:295 | "웹 무료는 하루 턴 제한이 있어요" — 출처·확인 날짜가 없는 zeta 정책 서술(CLAUDE.md 2장 7번). 확인한 것이면 dom-notes.md 등에 근거를 남기고, 아니면 "턴이 쓰일 수 있어요" 정도로 | 문구 확인 |
| 낮음 | panel/panel.js:1086-1088 | [입력칸에 넣기]가 아무것도 넣지 않는데 시트를 닫고 "준비 완료" 토스트 → 1단계 시연 때 넣어진 줄 오해 가능. 2단계 연결 시 `FILL_INPUT` 응답 `{ ok:false, reason:'NO_INPUT' }`일 때 안내 문구도 필요. 메시지는 `chrome.runtime`이 아니라 `chrome.tabs.sendMessage(tabId, …)` (api.md 4장, TODO 주석이 다름) | 버튼 클릭 |
| 낮음 | panel/panel.js:1154 | 직접 추가한 메모가 `selected: true`로 맨 위에 들어감 → 모르는 새 선택 개수가 늘어 5개를 넘기기 쉬움. 의도라면 유지 | 5개 선택된 상태에서 메모 추가 → 6개 선택 |
| 낮음 | panel/panel.js:29-74 | 가짜 노트에 `messageId` 필드 없음(api.md 2장). 2단계 실제 데이터 연결 시 `pin`은 `messageId` 필수 | 코드 비교 |

## Gemini가 본 것
