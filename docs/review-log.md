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

### 2026-12-02 · 1단계 `manifest.json`, `docs/api.md`, `src/recap.js`, `src/guide.js`, `test/` (`Mal-Mi-Jal/claudeBranch` `5437da8`)

절대 원칙(`CLAUDE.md` 2장) 점검 결과: 자동 전송 없음(`api.md`에 `chat-send-button` 클릭 금지 명시), 외부 네트워크 요청·`host_permissions` 없음, 실제 대화 로그 없음, DOM 선택자 코드 없음, 순수 함수 + `node --test` 분리 준수.

| 심각도 | 파일:줄 | 무엇이 문제 | 어떻게 재현 |
|---|---|---|---|
| 높음 | manifest.json:20-23, package.json:4, docs/api.md:9 | `content_scripts`는 ES 모듈이 아닌 일반 스크립트로 로드됨. (1) `docs/api.md:9`에서 패널·content 모두 `src/storage.js`를 쓰기로 정했으나 `manifest.json:21`의 `js`에 `src/storage.js`가 빠져 있음. (2) `package.json:4`가 `"type": "module"`이라 `test/zeta-dom.test.js`에서 `src/zeta-dom.js`를 `import`하려면 `export`가 필요한데, `export`가 든 파일을 `content_scripts`에 직접 넣으면 크롬에서 구문 오류로 로드 실패(`web_accessible_resources` + 동적 `import()` 또는 모듈 분리 약속 필요) | `src/zeta-dom.js`에 `export`를 쓰고 압축 해제 확장을 로드해 `frame.pingpong.ai` 진입 시 콘솔에 `Unexpected token 'export'` 오류. `content.js`에서 `storage.js` 호출 시 미로드 오류 |
| 중간 | docs/api.md:61-67 | (1) `ROOM_INFO`를 기존 탭 정보에 덮어 합치기만 해서 방 A → 방 B 이동 시 `room-id.js`가 새 `roomId`를 먼저 보내면 iframe의 새 `roomTitle`이 오기 전까지 방 B ID에 방 A 제목이 섞여 남음. 방에서 홈(`/ko`)으로 나갔을 때 `roomId: null`과 함께 `roomTitle` 초기화 규칙도 누락. (2) 사이드 패널이 열린 상태에서 사용자가 다른 zeta 탭으로 전환할 때 `tabRooms`는 변하지 않아 `ROOM_CHANGED`가 오지 않는데, `tabs.onActivated` 감지 주체(background vs panel) 약속이 없음 | 방 A → 방 B 이동 직후 `GET_ROOM` 응답에 `{ roomId: "B", roomTitle: "방 A 제목" }` 혼재. 패널을 연 채 다른 zeta 탭 클릭 시 목록 미갱신 |
| 중간 | src/guide.js:25-36 | `findNegative()`가 이유 예외(`REASON_RE`)를 `않는다`뿐만 아니라 명령·금지형(`하지 마`, `하지 말`, `금지`)에도 함께 적용해 명령형 문장의 힌트가 누락됨. 또 `REASON_RE`의 `[해어아여라]서`가 이유와 무관한 단어(`일어서서`, `앉아서`, `계속해서`, `어서` 등)에도 매칭돼 부정형 힌트를 놓침 | `getHints('피곤해서 반말하지 마.')` → `[]`, `getHints('하린은 일어서서 말을 하지 않는다.')` → `[]` (둘 다 `NEGATIVE` 미감지) |
| 중간 | src/recap.js:7, 16, src/guide.js:33 | `recap.js:7`의 `ENDINGS`에 닫는 괄호 `)`가 들어 있어 괄호로 끝나는 노트에 마침표를 안 붙임. 다음 노트와 마침표 없이 이어지고, `guide.js:33`이 `/[.!?。\n]+/`로 문장을 쪼갤 때 두 노트가 한 문장으로 합쳐져 앞 노트의 이유 표현 때문에 뒤 노트의 부정형·명령형 감지가 깨짐 | `const r = buildRecap([{ text: '하린은 단 음식을 싫어해(아메리카노만 마심)', tag: '인물' }, { text: '유저에게 반말하지 마', tag: '약속' }]); getHints(r.text)` → `[]` |
| 중간 | src/guide.js:10 | `FIXED_TIPS[2]`에 `main` 최신 `docs/plan.md:58`(커밋 `a1c428a`)의 "보내는 것도 대화 1턴을 쓴다" 안내가 빠져 있음. 패널이 `FIXED_TIPS`를 import해 쓰려면 동기화 필요 | `src/guide.js:10`과 `docs/plan.md:58` 비교 |
| 낮음 | src/recap.js:39-40, src/guide.js:68-75, docs/api.md:79-81 | `recap.js`와 `guide.js`는 글자 수를 `[...text].length`(코드 포인트)로 세는데, `getHints()`는 계산한 글자 수·`overLimit`을 돌려주지 않고 `TOO_LONG`·`TOO_MANY`의 `where`도 `null`임. 패널이 편집칸에서 `textarea.value.length`(UTF-16)로 글자 수를 표시하면 이모지가 있을 때 화면 숫자와 `TOO_LONG` 판정이 어긋남(`countChars` 헬퍼 export 또는 `where` 제공 시 패널과 기준 일치) | `const t = '📌'.repeat(151)` → `t.length === 302`이지만 `getHints(t, { maxChars: 300 })` → `[]` |
| 낮음 | src/guide.js:29, 40-45 | `PARTICLES`에 복합 조사(`과는`, `와는`, `에서는`, `으로는`, `에게는`)가 없고 1회만 제거해 `"하린과는"`이 `"하린과"`로 남아 반복 횟수에서 빠짐. 반대로 1글자 조사(`이`, `가`, `도` 등)가 일반 3글자 명사 끝 글자도 잘라내어 `where`에 잘린 말이 뜸 | `getHints('하린과는 친하다. 하린은 웃었다. 하린이 왔다.')` → `[]`(3회 미감지). `getHints('고양이 봤다. 고양이 좋다. 고양이 간식.')` → `where: '고양'` |
| 낮음 | src/recap.js:30-31, src/guide.js:64 | `buildRecap(undefined)` / `buildRecap([], null)` / `getHints('테스트', null)`처럼 잘못된 인자가 들어올 때 방어 없이 `TypeError` 발생(`guide.js:69`가 `text`를 `String(text ?? '')`로 방어한 것과 비일관). `maxChars`가 `NaN`일 때 폴백도 없음 | Node에서 `buildRecap(undefined)` 또는 `getHints('가', null)` 호출 시 예외 발생 |

### 2026-12-02 · 3단계 교차 검토 `manifest.json`, `src/entry-*.js`, `src/recap.js`, `src/guide.js`, `test/` (`Mal-Mi-Jal/claudeBranch` `03a43b6`)

1차 지적 사항(ES 모듈 로딩, `countChars`, `FIXED_TIPS`, `ROOM_INFO` 덮어쓰기, `tabs.onActivated`, 인자 방어 등) 모두 반영 확인. 규칙 점검(`CLAUDE.md` 2장): 자동 전송·외부 네트워크·`host_permissions`·실제 대화 로그 없음, `web_accessible_resources` 대상이 `frame.pingpong.ai`·`zeta-ai.io`로 최소 한정됨.

| 심각도 | 파일:줄 | 무엇이 문제 | 어떻게 재현 |
|---|---|---|---|
| 중간 | src/recap.js:10, 23, src/guide.js:46 | `recap.js:10`의 `TERMINALS`에는 `~`·`…`가 들어 있어 해당 문자로 끝나는 노트에 마침표를 안 붙이는데, `guide.js:46`은 `/[.!?。\n]+/`로만 문장을 쪼갬. 앞 노트가 `~`·`…`로 끝나고 이유 표현을 포함하면 뒤 노트가 한 문장으로 붙어 부정형(`않는다`) 힌트가 누락됨 | `const r = buildRecap([{ text: '하린은 단 걸 싫어해서~', tag: '인물' }, { text: '반말을 하지 않는다.', tag: '약속' }]); getHints(r.text)` → `[]` (`…`도 동일) |
| 중간 | src/guide.js:38-39 | `REASON_RE`의 `해서`·`라서`가 이유와 무관한 흔한 표현(`대해서`, `관해서`, `위해서`, `향해서`, `따라서`)에도 매칭되어 `않는다` 부정형 힌트가 누락됨 | `getHints('하린은 과거에 대해서 말하지 않는다.')` → `[]`, `getHints('하린은 규칙에 따라서 말하지 않는다.')` → `[]` |
| 낮음 | src/guide.js:12 | `FIXED_TIPS[2]`의 `"웹 무료는 하루 턴 제한이 있어요"`는 출처·확인 시점 없는 zeta 정책 단정 표현(`CLAUDE.md` 2장 7번). `"보내는 것도 대화 1턴을 써요"` 또는 `"무료 사용량은 턴 제한이 있을 수 있어요"` 정도로 완화 권장 | `FIXED_TIPS[2]` 문구 확인 |
| 낮음 | src/guide.js:65-77 | `mostRepeated()`가 횟수 동률 시 더 긴 후보를 고르기 때문에 같은 조사가 3번 반복되면 원형(`하린`) 대신 조사가 붙은 표현(`하린은`)이 `where`로 반환됨 | `getHints('하린은 웃었다. 하린은 걸었다. 하린은 말했다.')` → `where: '하린은'` |
| 낮음 | src/recap.js:38, src/guide.js:88 | `Number.isFinite(opts?.maxChars)`만 확인해 `0`이나 음수가 들어와도 `DEFAULT_MAX_CHARS`로 폴백하지 않고 모든 문장을 초과(`2/0자`)로 판정함(`> 0` 조건 필요) | `buildRecap([{ text: '가.', tag: '사건' }], { maxChars: 0 }).overLimit` → `true`, `getHints('가.', { maxChars: 0 })[0].where` → `'2/0자'` |

## 합치기 기록

- 2026-12-02 main ← claudeBranch(`fd47160`) → GeminiBranch(`1e632ca`) 순서로 merge. 충돌 없음 (Gemini가 앞서 claudeBranch를 합쳐 두었고, Claude 소유 파일은 양쪽이 같음을 diff로 확인).
- 합친 뒤 `node --test` 50/50 통과, 규칙 grep(보내기 클릭·외부 요청·zeta-dom.js 밖 선택자)·fixture·manifest 파일 존재 모두 통과.

### 2026-12-02 · `docs/api.md` 필드 추가 요청 (첫 실사용 반영)

- **노트 `quote` 필드 추가 요청 (`docs/api.md` 2장)**: 핀 팝오버에서 사용자가 적은 "기억할 한 줄(사실 서술)"을 `text`에 저장하고, 말풍선 원문은 `quote`(`string | null`, `pin`일 때 말풍선 원문·`manual`은 `null`)에 따로 저장하도록 `src/storage.js`·`src/content.js`·`panel/panel.js`에 반영했습니다. 기억 상기(`recap.js`)에는 `text`만 사용합니다.
- **`FILL_INPUT` 응답 `prepended` 참고 (`docs/api.md` 4장)**: 입력칸에 이미 쓰던 글이 있으면 그 앞에 기억 상기 문장 + 줄바꿈을 붙이고 `{ ok: true, prepended: true | false }`로 응답하도록 맞췄습니다.
- 2026-12-02 (2차) main ← claudeBranch(`ae17d38`, QUOTE_LIKE·api.md quote/prepended) → GeminiBranch(`d188946`, 기억할 한 줄·quote 저장·앞붙이기). 충돌 없음, `node --test` 55/55, 규칙 검사 모두 통과.
- 남은 것: `panel.js:959` `getHints`에 `notes`를 안 넘겨 QUOTE_LIKE가 노트별이 아니라 미리보기 문장 전체로만 검사됨 (api.md 5장).
- 2026-12-02 사용자 요청으로 Claude가 Gemini 소유 `panel/panel.js`의 `getHints` 호출 한 곳만 고침: `notes: selectedNotes` 전달 (QUOTE_LIKE 노트별 검사).

### 2026-12-02 · `docs/dom-notes.md` 기록 요청 (iframe sandbox `allow-forms` 없음)

- `docs/dom-notes.md` 요청: **"iframe은 sandbox, allow-forms 없음 → form submit 금지"** (콘텐츠 스크립트에서는 `<form>` / `type="submit"` 대신 `<div>` + `type="button"` click + `keydown`으로 처리하도록 `src/content.js` 수정 완료).

### 2026-12-02 · `docs/api.md` 필드 추가 요청 (`speakerAvatar`)

- **노트 `speakerAvatar` 필드 추가 요청 (`docs/api.md` 2장)**: 핀 저장 시 말풍선 아바타 `img.rounded-full`의 `src`(`http(s)` 주소)를 `speakerAvatar: string | null`로 저장합니다(`manual`·내레이터·아바타 없음은 `null`). `CLAUDE.md` 원칙 2 예외에 따라 패널에서 `<img>` 표시 용도로만 사용하며, 로드 실패·없음이면 화자 이름 첫 글자 원형으로 대체합니다.

### 2026-12-02 · `docs/dom-notes.md` 보완 요청 (`isUserMessage` 판별 기준)

- `src/zeta-dom.js`에 `isUserMessage(messageEl)` 추가: Tailwind 클래스에 의존하지 않고 (1) 아바타(`img.rounded-full`)가 본문(`.chat`)보다 오른쪽에 있는지, (2) 본문(`.chat`) 가로 중심이 대화 목록(`[role="log"][aria-label="Chat messages"]`) 가로 중심보다 오른쪽인지로 유저 말풍선을 판별합니다. 유저 말풍선이면 📌 버튼을 왼쪽 위(`left: 8px`)에 배치합니다. `docs/dom-notes.md`의 유저 말풍선 절에 이 판별 기준 보완을 요청합니다.

### 2026-12-02 · `docs/api.md` 필드 추가 요청 (`blockIndex`)

- **노트 `blockIndex` 필드 추가 요청 (`docs/api.md` 2장)**: AI 응답 1턴(`messageId` 1개) 안에 지문·여러 화자 말풍선이 함께 들어가는 경우 블록마다 📌를 붙이기 위해 `blockIndex: number | null` 필드를 추가했습니다(`pin`일 때 0부터 시작하는 블록 순번, `manual`은 `null`). 중복 핀 판정은 `messageId + blockIndex + text` 기준으로 동작합니다.
