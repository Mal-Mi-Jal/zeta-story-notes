# Orca로 두 에이전트(Claude Code + Gemini CLI) 같이 돌리기 — 이야기 노트

> 이 파일은 "누가 무엇을, 어느 파일에, 어떤 순서로"만 정한다. 설계는 `docs/plan.md`, 규칙은 `CLAUDE.md`.
> 에이전트에게: 이 파일과 `CLAUDE.md`, `docs/plan.md`를 먼저 읽고 **자기 역할의 칸만** 하세요.

## 0. 시작 전 (사람이 한 번)

| 할 일 | 방법 | 확인 |
|---|---|---|
| 저장소 만들기 | `D:\Claude\zeta-story-notes`에서 `git init` (Claude 세션에 부탁해도 됨) → Orca에 repo로 추가 | Orca에 파일 목록이 보임 |
| Claude Code | Orca 안에서 `claude` → `/status`로 **Pro 로그인**(API 키 과금 아님) 확인 | |
| Gemini CLI | `gemini` → Google 계정 로그인 | |
| **0단계: zeta 화면 확인** | 사용자가 Chrome에서 zeta에 로그인해 대화방 하나를 열어 둠 → Claude(이 기획 세션 또는 Orca의 Claude)가 화면 구조를 읽어 `docs/dom-notes.md`에 선택자 기록 | 말풍선·화자 이름·입력칸·방 ID 선택자가 적혀 있음 |

0단계가 끝나야 DOM 코드를 쓴다. 추측한 선택자로 먼저 만들지 않는다.

## 1. 역할

**분담 원칙 (2026-12-02, 사용자 요청):** Claude 사용량(토큰)을 아끼기 위해 **코드 양이 많은 일은 Gemini**, Claude는 **작고 정확해야 하는 핵심 로직 + 검토 + 합치기**만 한다.

| | Claude Code (조정자 · 핵심 로직 · 검토) — 가벼움 | Gemini CLI (작성자 · 화면 · DOM 연결) — 무거움 |
|---|---|---|
| 1단계 | `manifest.json`, `docs/api.md`(메시지·데이터 약속), `src/recap.js`, `src/guide.js` + `node --test` 테스트 | `panel/` 전체(태그 탭, 노트 목록, 기억 상기 미리보기, 가이드 카드, 처음 사용 안내) — 가짜 노트 데이터로 먼저 |
| 2단계 | (대기) 1단계 리뷰만: Gemini `panel/`을 읽고 `docs/review-log.md`에 적기 | `src/storage.js`, `src/zeta-dom.js`(dom-notes.md 선택자 그대로), `src/content.js`(📌 주입·입력칸 채우기), `src/room-id.js`(바깥 페이지 방 ID), `src/background.js`, 패널을 실제 저장소에 연결, `test/zeta-dom.test.js` + 가짜 문장 fixture |
| 3단계 (교차 검토) | Gemini가 만든 `src/`를 검토 → `docs/review-log.md` | Claude가 만든 `recap.js`·`guide.js`·`manifest.json`을 검토 → `docs/review-log.md` |
| 4단계 | 합치기, `node --test`, 수동 QA 체크리스트 실행 확인 | 지적받은 것 고치기, README 사용법 초안 |

**왜 서로 검토하나**: 만든 쪽이 검토까지 하면 같은 착각을 놓친다 (AX 때 서로 검토해서 심각한 문제 4건을 찾음).
**Claude가 검토 때 꼭 볼 것**: 자동 전송 코드가 없는지(`chat-send-button` 클릭 금지), 외부 네트워크 요청(`fetch`, 외부 글꼴·CDN) 없는지, 선택자가 `zeta-dom.js` 밖에 없는지, 실제 대화 문장이 fixture·커밋에 없는지.

## 2. 파일 소유 (남의 칸은 읽기만)

| 경로 | 쓰는 쪽 |
|---|---|
| `manifest.json`, `src/recap.js`, `src/guide.js`, `test/recap.test.js`, `test/guide.test.js`, `docs/api.md` | Claude |
| `panel/*`, `src/storage.js`, `src/zeta-dom.js`, `src/content.js`, `src/room-id.js`, `src/background.js`, `test/zeta-dom.test.js`, `test/fixtures/*` | Gemini |
| `manifest.json`에 스크립트 추가가 필요할 때 | Gemini가 `docs/review-log.md`에 "manifest 요청"으로 적으면 Claude가 반영 |
| `docs/review-log.md` | 둘 다 — 자기 절(`## Claude가 본 것`, `## Gemini가 본 것`)에만 추가 |
| `docs/learn-notes.md` | 처음 쓰는 API를 넣은 쪽이 자기 절만 추가 |
| `README.md` | Gemini 초안 → Claude가 숫자·설치 절차 확인 후 확정 |
| `CLAUDE.md`, `docs/plan.md`, `docs/dom-notes.md`, 이 파일 | 사람(또는 사람이 시킨 Claude)만 |

## 3. 약속 (둘 다 따를 것)

### 노트 데이터 (`chrome.storage.local`, 키 `notes:<방ID>`)

```json
{
  "roomId": "abc123",
  "roomTitle": "하린과 대학 축제",
  "notes": [
    {
      "id": "n_1733200000000",
      "text": "어제 둘은 축제에서 다시 만나기로 약속했다.",
      "tag": "약속",
      "speaker": "하린",
      "source": "pin",
      "selected": true,
      "createdAt": "2026-12-03T10:00:00+09:00"
    }
  ]
}
```

- `tag`: `인물` | `관계` | `사건` | `약속` | `설정` | `기타`
- `source`: `pin`(말풍선에서) | `manual`(패널에서 직접)
- 설정 키 `settings`: `{ "recapMaxChars": 300, "hideGuide": false }`

### 기억 상기 문장 (`recap.js`의 출력)

- 형식: `*지금까지: 문장1 문장2 …*` — 별표 지문(내레이터) 한 덩어리.
- 순서: 설정 → 인물 → 관계 → 약속 → 사건 → 기타 (변하지 않는 것부터).
- 이름·호칭 표기는 노트 원문 그대로 (바꾸지 않는다).
- 상한을 넘어도 잘라내지 않고 `overLimit: true`만 돌려준다 (자르기는 사용자가).

### 가이드 힌트 (`guide.js`의 출력)

`[{ "code": "NEGATIVE", "message": "…", "where": "하지 마" }, …]` — 코드: `NEGATIVE`(부정형), `TOO_LONG`, `REPEAT`(같은 단어 3번+), `TOO_MANY`(노트 6개+). 문구는 plan.md 4장 4번.

## 4. 붙여 넣을 프롬프트

### Claude Code — 1단계 (짧게 끝나는 일)
```
CLAUDE.md, docs/plan.md, docs/orca-run.md를 읽고 "Claude Code" 역할 1단계만 해 줘. 토큰을 아껴야 하니 설명은 짧게.
1) docs/api.md: 노트 데이터·설정·패널↔content↔background 메시지 이름과 모양을 orca-run.md 3장 기준으로 확정
2) manifest.json: MV3, 권한은 storage·sidePanel·tabs만, content_scripts는 https://frame.pingpong.ai/* (all_frames)와 https://zeta-ai.io/* 두 개 (dom-notes.md 참고)
3) src/recap.js, src/guide.js: 순수 함수 + test/*.test.js를 먼저 쓰고 node --test 통과
처음 쓰는 크롬 확장 API는 CLAUDE.md 2-1대로 learn-notes.md에 5줄로. 커밋은 [core] 접두어, 푸시 금지. 끝나면 "Gemini에게 넘길 것"을 3줄로 요약.
```

### Gemini CLI — 1단계 (화면 전체)
```
GEMINI.md를 읽고 "Gemini" 역할 1단계를 해 줘. docs/design-notes.md의 zeta 색·글꼴·모서리 값을 CSS 변수로 그대로 써서 panel/ 사이드 패널을 만들어:
태그 탭, 노트 목록(체크·수정·삭제·드래그 순서·직접 메모 추가), 하단 고정 [기억 상기] 버튼 → 미리보기 편집칸 + 글자 수 + 가이드 카드(plan.md 4장 4번 고정 팁),
처음 사용 3단계 안내(plan.md 4장 5번), 모든 아이콘 버튼에 title·aria-label.
아직은 panel.js 안 가짜 노트 5개(가짜 문장)로 동작하게. recap/guide 함수는 Claude가 만드는 src/recap.js·src/guide.js를 import해서 쓰되, 아직 없으면 같은 이름의 임시 함수로 두고 표시해 둬.
프레임워크·빌드·외부 글꼴 금지. UI 문구는 한국어. 커밋은 [ui] 접두어, 푸시 금지.
```

### Gemini CLI — 2단계 (DOM 연결, 1단계 리뷰 반영 후)
```
docs/dom-notes.md, docs/api.md를 읽고 "Gemini" 역할 2단계를 해 줘.
src/zeta-dom.js(dom-notes.md 선택자만 사용, 확인 날짜 주석), src/content.js(frame.pingpong.ai 안에서 말풍선 hover 시 📌 버튼, 저장, 입력칸 채우기 — 보내기 버튼은 절대 누르지 않기),
src/room-id.js(zeta-ai.io 바깥 페이지에서 /rooms/<id> 읽어 background에 전달), src/background.js(tabId→roomId 보관, 사이드 패널 열기), src/storage.js,
패널을 가짜 데이터 대신 실제 storage·메시지로 연결. test/zeta-dom.test.js는 가짜 문장으로 만든 fixture HTML로.
manifest.json 수정이 필요하면 직접 고치지 말고 docs/review-log.md에 "manifest 요청"으로 적어. 커밋은 [dom] 접두어, 푸시 금지.
```

### 교차 검토 (각자, 상대가 끝난 뒤)
```
상대 역할이 만든 파일을 읽고(Claude는 Gemini의 panel/·src/, Gemini는 Claude의 recap.js·guide.js·manifest.json),
버그·규칙 위반(CLAUDE.md 2장)·사용자가 헷갈릴 부분을 docs/review-log.md의 자기 절에 "심각도 / 파일:줄 / 무엇이 문제 / 어떻게 재현"으로 적어 줘. 고치지는 말고 적기만.
```

## 5. 합치기와 확인 (Claude, 4단계)

1. 두 워크트리를 `main`에 합친다 (충돌 나면 파일 소유 표대로).
2. `node --test` 전부 통과.
3. 압축 해제 확장으로 로드 → plan.md 7장의 수동 QA 체크리스트를 실제 zeta 화면에서 돌리고 결과를 README 표에 적는다.
4. 자동 전송이 일어나지 않는지, 네트워크 요청이 없는지(개발자 도구 Network 탭) 직접 확인.
