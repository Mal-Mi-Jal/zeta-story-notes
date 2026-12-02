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
