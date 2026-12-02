# 처음 쓰는 기술 메모

## Claude가 넣은 것

### Manifest V3 (`manifest.json`)
1. 확장의 설정 파일 = Spring의 `application.yml` + `web.xml`. 권한·스크립트·화면 위치를 여기서 선언해야 크롬이 실행해 준다.
2. 여기서: 권한 `storage`(노트 저장)·`sidePanel`(패널)·`tabs`(탭 id로 방 구분)만. `host_permissions`는 없음 — 외부로 요청할 일이 없어서.
3. 쓰는 항목: `permissions`, `background.service_worker`, `side_panel.default_path`, `content_scripts`, `action`.
4. 위치: `manifest.json`
5. 흔한 실수: 고친 뒤 `chrome://extensions`에서 새로고침(↻)을 안 누르면 옛 설정 그대로 돈다. content script는 zeta 탭도 새로고침해야 반영.

### content_scripts의 `all_frames`
1. 남의 페이지에 끼워 넣는 내 스크립트(서블릿 필터처럼 페이지 위에 한 겹). `all_frames: true`면 페이지 안의 iframe에도 들어간다.
2. 여기서: zeta 대화 화면은 `frame.pingpong.ai` iframe 안이라 이게 없으면 말풍선을 못 본다. 방 ID는 바깥 `zeta-ai.io` 주소에만 있어 스크립트를 두 벌 둔다.
3. 쓰는 항목: `matches`, `js`, `all_frames`, `run_at`
4. 위치: `manifest.json`의 `content_scripts` 두 칸 (`docs/dom-notes.md` 1차 확인 참고)
5. 흔한 실수: 두 스크립트는 서로 변수를 공유하지 못한다(다른 출처·다른 프레임). 대화는 background를 거쳐 메시지로 (`docs/api.md` 4장).

### content script에서 ES 모듈 쓰기 (`web_accessible_resources` + 동적 `import()`)
1. content script는 옛날식 `<script>`처럼 실행돼 `import` 문을 못 쓴다. 대신 진입 파일에서 `import(chrome.runtime.getURL('src/content.js'))`로 모듈을 불러온다 — 런타임에 클래스를 로드하는 `Class.forName()`과 비슷.
2. 여기서: `zeta-dom.js`를 Node 테스트에서도 `import`하려면 `export`가 필요해서.
3. 쓰는 항목: `chrome.runtime.getURL`, 동적 `import()`, manifest `web_accessible_resources`(`resources`, `matches`)
4. 위치: `src/entry-frame.js`, `src/entry-page.js`, `manifest.json`, `docs/api.md` 6장
5. 흔한 실수: 불러올 파일을 `web_accessible_resources`에 안 넣으면 "Denied load" 오류. 모듈이 또 다른 모듈을 import해도 그 파일까지 넣어야 한다.

## Gemini가 넣은 것

### `chrome.storage.local` · `chrome.storage.session` · `onChanged`
1. 확장 전용 비동기 `Map<String, Object>` 저장소. `local`은 브라우저를 꺼도 남는 디스크 저장(로컬 DB), `session`은 브라우저를 끄면 사라지는 메모리 세션 캐시(Spring의 `HttpSession` 비슷).
2. 여기서: 방별 노트(`notes:<roomId>`)와 설정(`settings`)은 `local`에 두고, 서비스 워커가 잠들었다 깨어나도 `tabId → 방 정보`를 잃지 않게 `tabRooms`는 `session`에 보관.
3. 쓰는 API: `chrome.storage.local.get/set`, `chrome.storage.session.get/set`, `chrome.storage.onChanged.addListener`.
4. 위치: `src/storage.js`, `src/background.js`, `panel/panel.js`, `src/content.js`.
5. 흔한 실수: `localStorage`와 달리 전부 `Promise`(비동기)라 `await`를 빼먹으면 저장 전 값을 읽는다. 또 패널과 content(iframe)는 서로 다른 JS 실행 컨텍스트이므로 같은 순간에 양쪽에서 동시에 읽고-수정-쓰기 하면 한쪽 변경이 덮일 수 있다는 한계가 있다(완전한 직렬화가 필요하면 background 단일 writer로 모아야 한다).

### `chrome.sidePanel`
1. 크롬 오른쪽에 붙는 확장 전용 사이드 패널 API(브라우저 기본 북마크 패널과 같은 자리).
2. 여기서: 대화 화면을 가리지 않고 옆에서 노트를 정리·편집하기 위해 사용.
3. 쓰는 API: `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`, manifest의 `side_panel.default_path`.
4. 위치: `src/background.js`, `panel/panel.html`.
5. 흔한 실수: 패널이 닫혀 있을 때 background에서 `chrome.runtime.sendMessage`를 보내면 "Receiving end does not exist" 오류가 나므로 반드시 `.catch(() => {})`로 무시해야 한다.

### `MutationObserver`
1. DOM 트리가 바뀔 때마다 콜백을 호출해 주는 브라우저 내장 이벤트 리스너(Java의 옵저버 패턴).
2. 여기서: zeta 대화 목록은 가상 스크롤이라 화면에 보이는 말풍선만 DOM에 생겼다 사라진다. 새 말풍선이 마운트될 때마다 📌 버튼을 다는 데 사용.
3. 쓰는 API: `new MutationObserver(cb)`, `observer.observe(target, { childList: true, subtree: true })`.
4. 위치: `src/content.js`.
5. 흔한 실수: 콜백 안에서 DOM을 바로 수정하면 변경이 연쇄 호출돼 느려지므로, 이미 붙은 요소는 건너뛰고 `requestAnimationFrame`으로 한 프레임에 한 번만 스캔한다.

### React 제어 입력칸 채우기 (네이티브 `value` setter + `input` 이벤트)
1. React가 상태를 쥔 `<textarea>`는 `el.value = '...'`만 바꾸면 내부 값 추적기가 변화를 눈치채지 못한다. 브라우저 원본(네이티브) `value` setter로 값을 쓰고 `input` 이벤트를 직접 보내야 React `onChange`가 실행된다.
2. 여기서: `[입력칸에 넣기]`를 눌렀을 때 텍스트만 보이는 게 아니라 zeta의 보내기 버튼도 정상 활성화되게 하기 위해 사용(보내기 클릭은 절대 안 함).
3. 쓰는 API: `Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set`, `new Event('input', { bubbles: true })`, `el.dispatchEvent()`.
4. 위치: `src/zeta-dom.js`(`fillComposerInput`).
5. 흔한 실수: `bubbles: true`를 빼먹으면 React 루트 위임 리스너까지 이벤트가 올라가지 않아 입력이 무시된다.
