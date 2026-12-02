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

### 2026-12-02 · 2단계 `src/`·`panel/` (Mal-Mi-Jal/GeminiBranch `e3a7595`)

규칙 점검 결과는 모두 통과: 보내기 버튼 클릭·키 입력 없음(`chat-send-button`은 fixture·테스트에서 존재 확인만), `fetch`·외부 URL·외부 글꼴 없음, zeta 선택자는 `zeta-dom.js`에만(확인 날짜 주석 있음), fixture는 가짜 문장·빈 `src`. 1단계 지적 10건은 반영 확인(정적 import, `noteCount`, `countChars`, `FIXED_TIPS`, 닫기 확인, `hideOnboarding`, `messageId`).
`node --test` (브랜치를 `git archive`로 풀어 실행): 43개 중 42 통과, 1 실패 (아래 1번).

| 심각도 | 파일:줄 | 무엇이 문제 | 어떻게 재현 |
|---|---|---|---|
| 중간 | src/zeta-dom.js:94-97, test/zeta-dom.test.js:261 | 공백 정리 정규식이 `\n`만 보고 `\r`을 모름 → Windows(`core.autocrlf=true`)로 받은 fixture에서 `'…웃었다.*\n\r\n내일…'`이 나와 테스트 실패. 4단계 합치기에서 `node --test`가 막힘. `\r\n`→`\n` 정규화 또는 `.gitattributes`(`* text=auto eol=lf`) 필요 | Windows에서 브랜치를 받아 `node --test` → "지문(em)은 *…*로 감싸 보존한다" 실패 |
| 중간 | src/zeta-dom.js:159-170 | `fillComposerInput`이 입력칸 내용을 **통째로 덮어씀**. 사용자가 쓰던 문장이 경고 없이 사라짐 (주도권 원칙과도 어긋남). 기존 글 뒤에 줄바꿈하고 붙이거나, 비어 있지 않으면 패널에서 확인 필요 | zeta 입력칸에 글을 쓰다가 패널 [입력칸에 넣기] → 쓰던 글 없어짐 |
| 중간 | panel/panel.js:1214-1220, 611, 670 | 저장소가 바뀔 때마다 `renderAll()`이 노트 목록을 다시 그려, 수정 중인 노트 편집칸이 저장된 원문으로 되돌아감 (고치던 내용 사라짐) | 노트 A [수정]에서 글을 고치는 중 → 노트 B 체크박스 클릭(또는 zeta에서 📌 저장) → A 편집칸이 원문으로 돌아감 |
| 낮음 | src/storage.js:121-127 | 같은 말풍선에서 **일부 선택**을 먼저 저장하면, 나중에 말풍선 **전체**를 저장하려 할 때 `DUPLICATE`로 막힘 ("이미 저장된 말풍선이에요" — 전체는 저장된 적 없음) | 말풍선 일부 드래그 → 📌 저장 → 선택 해제 후 같은 말풍선 📌 → 거부 |
| 낮음 | src/storage.js:48-63 | 쓰기 순서를 맞추는 큐가 JS 실행 환경마다 따로 있음 → 패널과 content(iframe)가 거의 동시에 같은 `notes:<방ID>`를 읽고-고치고-쓰면 한쪽 변경이 사라질 수 있음. 드물지만 원인 찾기 어려움. 쓰기를 background 한 곳으로 모으거나 한계로 문서화 | 📌 저장과 거의 같은 순간에 패널 체크박스 클릭 → 새 핀 또는 체크 하나가 사라질 수 있음 (타이밍 의존) |
| 낮음 | src/content.js:521-526 | `FILL_INPUT`은 탭의 모든 frame.pingpong.ai 프레임에 감. 입력칸 없는 프레임도 바로 `{ ok:false, NO_INPUT }`을 응답 → zeta 플러그인 등 다른 pingpong iframe이 있으면 먼저 온 실패 응답이 채택될 수 있음. 입력칸이 없으면 응답하지 않는(`return false`) 편이 안전 | 같은 탭에 frame.pingpong.ai iframe이 2개 이상일 때 [입력칸에 넣기] (현재 화면에서 2개인지는 미확인) |
| 낮음 | src/content.js:231-241, 260-274 | 방 A→B 이동 직후 `ROOM_CHANGED`를 받은 순간 iframe 헤더가 아직 A 제목이면, B의 roomId와 A 제목을 함께 보냄 → background가 받아들이고 `syncRoomTitle`이 B 저장소에 A 제목을 씀 (헤더가 바뀌면 다시 고쳐지지만 잠깐 잘못 보임) | zeta 안에서 방 A → 방 B로 이동하며 패널 제목 확인 |
| 낮음 | src/content.js:404, src/storage.js:140-143 | 📌 저장 노트는 `selected: true`가 기본 → 핀을 모으다 보면 선택이 모르는 새 5개를 넘음. 의도라면 유지, 아니면 기본 false나 패널에 "n개 선택됨" 강조 | 핀 6개 저장 → [기억 상기 (6개 선택)] |
| 낮음 | src/room-id.js:39-49 | 문서 전체 MutationObserver와 1초 `setInterval`을 둘 다 계속 돌림 (주소 확인이 중복). 성능 문제는 작지만 하나로 충분 | 코드 확인 |

## Gemini가 본 것
