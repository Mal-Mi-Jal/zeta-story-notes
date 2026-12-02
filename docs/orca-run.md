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

| | Claude Code (조정자 + 로직·DOM) | Gemini CLI (화면 + 교차 검토) |
|---|---|---|
| 1단계 | `manifest.json`, `src/storage.js`, `src/recap.js`, `src/guide.js` + 테스트, `docs/api.md`(패널↔스크립트 메시지 약속) | `panel/` 화면 뼈대 (가짜 노트 데이터로), 가이드 카드 화면 |
| 2단계 | `src/zeta-dom.js`, `src/content.js`(📌 주입, 입력칸 채우기), `src/background.js`, fixture 테스트 | 패널을 실제 storage·메시지에 연결 (`docs/api.md`대로) |
| 3단계 (교차 검토) | Gemini가 만든 `panel/`을 읽고 문제를 `docs/review-log.md`에 적음 | Claude가 만든 `src/`를 읽고 문제를 `docs/review-log.md`에 적음 |
| 4단계 | 지적받은 것 고치기, 합치기, 수동 QA 체크리스트 실행 | 지적받은 것 고치기, README 사용법 초안 |

**왜 서로 검토하나**: 만든 쪽이 검토까지 하면 같은 착각을 놓친다 (AX 때 서로 검토해서 심각한 문제 4건을 찾음).

## 2. 파일 소유 (남의 칸은 읽기만)

| 경로 | 쓰는 쪽 |
|---|---|
| `manifest.json`, `src/*`, `test/*`, `docs/api.md`, `docs/dom-notes.md` | Claude |
| `panel/*` | Gemini |
| `docs/review-log.md` | 둘 다 — 자기 절(`## Claude가 본 panel`, `## Gemini가 본 src`)에만 추가 |
| `docs/learn-notes.md` | 처음 쓰는 API를 넣은 쪽이 자기 절만 추가 |
| `README.md` | Gemini 초안 → Claude가 숫자·설치 절차 확인 후 확정 |
| `CLAUDE.md`, `docs/plan.md`, 이 파일 | 사람(또는 사람이 시킨 Claude)만 |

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

### Claude Code — 1단계
```
CLAUDE.md, docs/plan.md, docs/orca-run.md를 읽고 "Claude Code" 역할 1단계를 해 줘.
manifest.json(MV3, 권한은 storage·sidePanel·activeTab과 zeta 도메인만), src/storage.js, src/recap.js, src/guide.js를 만들고
recap/guide는 node --test 테스트를 먼저 써서 통과시켜 줘. 형식은 orca-run.md 3장을 그대로 따라.
처음 쓰는 크롬 확장 API는 CLAUDE.md 2-1대로 설명하고 docs/learn-notes.md에 남겨 줘. 커밋은 [core] 접두어로, 푸시는 하지 마.
```

### Gemini CLI — 1단계
```
GEMINI.md를 읽고 "Gemini" 역할 1단계를 해 줘. panel/ 폴더에 사이드 패널 화면을 만들어:
태그 탭, 노트 목록(체크·수정·삭제·순서), 하단 [기억 상기] → 미리보기 편집칸 + 글자 수 + 가이드 카드.
아직 실제 저장소 대신 panel.js 안의 가짜 노트 5개로 동작하게 하고, 데이터 형식은 docs/orca-run.md 3장을 따라.
UI 문구는 한국어, 프레임워크·빌드 없이. 커밋은 [ui] 접두어로, 푸시는 하지 마.
```

### 3단계 교차 검토 (각자)
```
상대 역할이 만든 파일(Claude는 panel/, Gemini는 src/)을 읽고, 버그·규칙 위반(CLAUDE.md 2장)·사용자가 헷갈릴 부분을
docs/review-log.md의 자기 절에 "심각도 / 파일:줄 / 무엇이 문제 / 어떻게 재현"으로 적어 줘. 고치지는 말고 적기만.
```

## 5. 합치기와 확인 (Claude, 4단계)

1. 두 워크트리를 `main`에 합친다 (충돌 나면 파일 소유 표대로).
2. `node --test` 전부 통과.
3. 압축 해제 확장으로 로드 → plan.md 7장의 수동 QA 체크리스트를 실제 zeta 화면에서 돌리고 결과를 README 표에 적는다.
4. 자동 전송이 일어나지 않는지, 네트워크 요청이 없는지(개발자 도구 Network 탭) 직접 확인.
