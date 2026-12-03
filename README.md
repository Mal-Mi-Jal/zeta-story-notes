<h1 align="center">
  <img src="docs/media/logo.svg" alt="이야기 노트" width="52" valign="middle" /> 이야기 노트 (Story Notes)
</h1>

<p align="center">
  <img src="https://img.shields.io/badge/Chrome%20Extension-Manifest%20V3-4285F4?style=flat&logo=googlechrome&logoColor=white" alt="Chrome Extension Manifest V3" />
  <img src="https://img.shields.io/badge/JavaScript-no%20build-F7DF1E?style=flat&logo=javascript&logoColor=black" alt="JavaScript, no build" />
  <img src="https://img.shields.io/badge/node%20--test-60%20passing-339933?style=flat&logo=nodedotjs&logoColor=white" alt="node --test 60 passing" />
  <img src="https://img.shields.io/badge/storage-local%20only-6728ff?style=flat" alt="storage: local only" />
  <img src="https://img.shields.io/badge/auto%20send-never-555?style=flat" alt="auto send: never" />
</p>

<p align="center">
  <strong>중요한 사실은 📌로 모아 두고, 캐릭터가 잊으면 내 말 앞에 한 줄로 다시.</strong><br/>
  zeta 웹 대화에서 쓰는 크롬 확장 프로그램입니다.<br/>
  보내기는 언제나 사용자가 누르고, 대화 내용은 이 브라우저 밖으로 나가지 않습니다.
</p>

<p align="center">
  <img src="docs/media/04-before-send.png" alt="왼쪽 zeta 대화, 오른쪽 이야기 노트 패널. 고른 노트가 내 말 앞에 '*지금까지: …*' 한 줄로 붙어 있고 아직 보내지 않은 상태" width="860" />
</p>

<p align="center">
  <sub>위 화면: 고른 노트를 내레이터 문장으로 묶어 입력칸의 내 말 <b>앞에</b> 붙인 상태 (아직 안 보냄). 화면 속 대화와 인물은 테스트용입니다.</sub>
</p>

<p align="center">
  <a href="#화면">화면</a> ·
  <a href="#왜-만들었나">왜 만들었나</a> ·
  <a href="#핵심-설계">핵심 설계</a> ·
  <a href="#직접-써-보며-고친-것">직접 써 보며 고친 것</a> ·
  <a href="#설치">설치</a> ·
  <a href="#구조">구조</a> ·
  <a href="#테스트와-수동-qa">테스트와 QA</a> ·
  <a href="#한계">한계</a>
</p>

## 화면

<table>
  <tr>
    <th align="center">① 📌로 사실 한 줄 저장</th>
    <th align="center">② 패널에서 고르기</th>
    <th align="center">③ 미리보기 · 가이드</th>
    <th align="center">④ 직접 보낸 뒤</th>
  </tr>
  <tr>
    <td><img src="docs/media/02-pin-sheet.png" alt="핀 저장 시트 — 고른 말풍선은 보라색 테두리, 시트가 원문을 가리지 않음" /></td>
    <td><img src="docs/media/01-panel.png" alt="사이드 패널 — 태그 탭, 아바타, 원문 보기" /></td>
    <td><img src="docs/media/03-recap-preview.png" alt="기억 상기 미리보기와 가이드 힌트" /></td>
    <td><img src="docs/media/05-after-send.png" alt="보낸 뒤 캐릭터 응답" /></td>
  </tr>
</table>

**쓰는 순서 (3단계)**

1. **말풍선의 📌로 사실 한 줄 모으기** — 원문은 따로 보관되고, 저장하는 건 "기억할 한 줄"(사실 서술)입니다.
2. **패널에서 고르고 고치기** — 태그(`인물 · 관계 · 사건 · 약속 · 설정 · 기타`)로 정리하고, 다시 알려 줄 노트만 체크합니다.
3. **내 다음 말을 쓰고 → [기억 상기]로 앞에 붙여 → 직접 보내기** — `*지금까지: …*` 한 줄이 내 말 앞에 붙습니다.

## 왜 만들었나

> 근거 출처: 나무위키 「zeta(애플리케이션)/문제점 및 비판/성능」 7·8장 (2026-11-30 판). 사용자 커뮤니티의 불만 정리로만 인용하며, 서비스 내부 사실로 단정하지 않습니다.

- 긴 대화가 이어지면 캐릭터가 앞선 사건·약속이나 유저의 기본 설정(성별·호칭·관계 등)을 놓친다는 불만이 꾸준히 공유됩니다.
- 사용자들은 중간마다 상황을 요약해 내레이터 문장으로 다시 넣거나 설정집으로 우회하지만, 매번 직접 요약해야 하고 남이 만든 캐릭터에서는 설정집을 쓰기 어렵습니다.
- 확장 프로그램은 모델 출력을 바꿀 수 없으므로, 사람이 손으로 하던 **"모으기 → 정리 → 다시 넣기"** 의 수고를 줄이고 잘 먹히는 문장 쓰기를 돕는 데 집중했습니다.

## 핵심 설계

### 자동으로 보내지 않습니다
입력칸에 채우기까지만 하고 보내기 버튼(`chat-send-button`)은 존재 확인용으로만 찾습니다. 이미 쓰던 글은 지우지 않고 그 **앞에** 붙입니다. 대화의 주도권은 사용자에게 있어야 하기 때문입니다.

### 대화 내용은 브라우저 밖으로 나가지 않습니다
저장은 `chrome.storage.local`만, 외부 서버·분석 도구·LLM API 호출이 없고 `host_permissions`도 요청하지 않습니다. 코드에 `fetch`·`XMLHttpRequest`·`sendBeacon`·`WebSocket`이 0건인지 검사했고 Network 탭으로도 봤습니다.
유일한 예외는 패널에 화자 얼굴을 보이려고 **zeta 화면에 이미 떠 있던 프로필 이미지 주소**를 `<img referrerPolicy="no-referrer">`로 불러오는 것입니다. 못 불러오면 이름 첫 글자 원형으로 대체합니다.

### 대화 화면은 다른 출처의 iframe 안에 있습니다
실제 화면을 열어 보니 말풍선과 입력칸은 `zeta-ai.io`가 아니라 `frame.pingpong.ai` iframe 안에 있었고, iframe 주소에는 방 ID가 없었습니다. 그래서 콘텐츠 스크립트를 두 개로 나눴습니다.

- 바깥 페이지 스크립트: URL `/rooms/<id>`를 읽어 background에 `tabId → 방 ID`로 알림
- iframe 스크립트(`all_frames`): background에 "내 탭의 방 ID"를 물어 그 방의 노트에 저장
- 사이드 패널도 같은 tabId로 방을 알아서, 방을 옮기면 노트가 자동으로 바뀝니다.

### zeta 화면에 기대는 코드는 한 파일에만
선택자는 추측하지 않고 실제 화면에서 확인한 것만 `src/zeta-dom.js`에 두고 확인 날짜를 주석으로 남겼습니다(Tailwind 클래스 대신 `data-testid`·`role`·`aria-label` 우선). 문장 조합(`recap.js`)과 힌트 계산(`guide.js`)은 DOM·크롬 API가 없는 순수 함수라 `node --test`로 바로 검사합니다.

## 직접 써 보며 고친 것

| 발견 | 바꾼 것 |
|---|---|
| 말풍선 전체를 그대로 다시 넣으면 캐릭터 대사를 되풀이시키게 됨 | 📌 저장 때 **"기억할 한 줄"(사실 서술)** 을 적게 하고 원문은 따로 보관, 대사처럼 보이면 `QUOTE_LIKE` 힌트 |
| 저장 버튼이 아무 반응 없음 — 콘솔: `Blocked form submission … 'allow-forms' permission is not set` | zeta 대화 iframe이 **sandbox(폼 제출 금지)** 라서, `<form>` 제출 대신 버튼 클릭·단축키로 직접 저장 |
| 확장을 업데이트한 뒤 열린 탭에서 저장이 조용히 실패 | "확장 프로그램이 업데이트됐어요. 페이지를 새로고침해 주세요" 안내 |
| 저장 창이 원문 말풍선을 가려 보면서 쓰기 어려움 | 입력칸 위 **바텀 시트** + 고른 말풍선 강조 + 세로 드래그 |
| 한 턴 안 지문·여러 화자가 메시지 하나로 묶여 📌가 하나뿐, 화자도 첫 사람으로 잡힘 | 메시지 안 말풍선 **블록 단위**로 📌·화자·원문 분리 (`blockIndex`) |
| 내 말풍선에서 📌가 프로필 사진과 겹침 | 유저 말풍선은 왼쪽 위에 배치 |
| 언제 써야 할지 모르겠음 | 도움말에 **"이럴 때 써 보세요"**(이름·관계를 틀릴 때, 장면이 바뀐 뒤, 다시 이어 갈 때 …)와 좋은/아쉬운 노트 예시 |

## 기능

- **📌 사실 한 줄 저장**: 말풍선에 마우스를 올리면 블록마다 📌가 뜨고, 누르면 입력칸 위 바텀 시트에서 원문을 보면서 "기억할 한 줄"과 태그를 저장합니다.
- **노트 패널**: 대화방마다 노트를 자동 분리·보관. 태그 탭, 원문 접기, 화자 아바타(인물 탭은 캐릭터별 필터), 체크·수정·삭제·드래그 순서 변경·직접 메모 추가.
- **기억 상기**: 고른 노트의 한 줄만 `*지금까지: …*`로 묶어 미리보기에서 고친 뒤 입력칸의 내 말 앞에 붙입니다.
- **다시 넣기 가이드**: 고정 팁 5가지 + 규칙 기반 힌트 — 부정형 `NEGATIVE`, 글자 수 초과 `TOO_LONG`, 단어 반복 `REPEAT`, 노트 과다 `TOO_MANY`, 대사 원문 유사 `QUOTE_LIKE`.

## 설치

빌드 단계나 패키지 설치가 없는 Manifest V3 확장입니다. (Chrome 116 이상)

1. Chrome 주소창에 `chrome://extensions`를 엽니다.
2. 오른쪽 위 **개발자 모드**를 켭니다.
3. **압축해제된 확장 프로그램을 로드합니다** → 이 저장소 폴더(`manifest.json`이 있는 곳)를 고릅니다.
4. 툴바의 **이야기 노트** 아이콘을 누르면 오른쪽에 사이드 패널이 열립니다.
5. 이미 열려 있던 zeta 대화방 탭은 **새로고침(F5)** 한 뒤 씁니다.

> 확장을 업데이트하거나 `chrome://extensions`에서 ↻를 누른 뒤에도, 열려 있던 zeta 탭을 새로고침해야 새 확장과 다시 연결됩니다.

## 구조

| 경로 | 역할 |
|---|---|
| `manifest.json` | 권한: `storage`, `sidePanel`, `tabs` (host 권한 없음) |
| `src/zeta-dom.js` | zeta 화면 선택자·블록 분리(`getMessageBlocks`)·화자/아바타 추출·입력칸 채우기 (**유일한 DOM 의존**) |
| `src/entry-frame.js` → `src/content.js` | iframe 안: 블록별 📌, 저장 바텀 시트, `FILL_INPUT` 처리 |
| `src/entry-page.js` → `src/room-id.js` | 바깥 페이지: URL `/rooms/<id>` 변화 감지 → background |
| `src/background.js` | `tabId → 방 정보`(`chrome.storage.session`), 탭 전환 중계, 패널 열기 |
| `src/storage.js` | 방별 노트(`notes:<roomId>`)·설정 CRUD와 변경 구독 |
| `src/recap.js` | 노트 → `*지금까지: …*` 문장 (순수 함수) |
| `src/guide.js` | 고정 팁, 글자 수, 규칙 기반 힌트 (순수 함수) |
| `panel/` | zeta 다크 톤에 맞춘 사이드 패널 화면 |
| `test/` | 단위 테스트 + 가짜 문장 fixture 기반 DOM 어댑터 테스트 |

<sub>`entry-*.js`는 콘텐츠 스크립트가 ES 모듈을 직접 못 쓰기 때문에 둔 classic 진입 파일로, `import(chrome.runtime.getURL(...))`로 실제 모듈을 불러옵니다.</sub>

## 테스트와 수동 QA

```bash
node --test
```

외부 패키지 없이 Node 22 내장 러너로 돌립니다. **60개 통과, 0개 실패** (`recap` 15 · `guide` 32 · `zeta-dom` 13).

실제 zeta 웹(Chrome, 무료 계정)에서 직접 써 보며 확인한 결과입니다. 날짜·방법까지 적은 전체 표는 [docs/qa.md](docs/qa.md)에 있습니다.

| 항목 | 결과 |
|---|---|
| 말풍선 📌 저장 ("기억할 한 줄" + 원문 보관) | 통과 |
| 한 턴 안 지문·여러 화자 블록별 📌 분리 | 통과 (써 보다 발견해 수정) |
| 유저 말풍선 📌 왼쪽 위 배치 (아바타 겹침 없음) | 통과 (써 보다 발견해 수정) |
| 방 이동 시 노트 분리 / 새로고침·재입장 후 유지 | 통과 |
| 기억 상기 미리보기 편집, 가이드 힌트(부정형·반복) 표시 | 통과 |
| `[입력칸에 넣기]` 시 이미 쓴 글 앞에 붙음 | 통과 |
| 자동 전송 없음 | 통과 |
| 답변을 재생성해 원래 말풍선이 바뀌어도 노트 유지 | 통과 |
| 외부로 보내는 요청 없음 (프로필 이미지 예외 외) | 통과 — 코드 검사 + Network 탭 관찰 |
| 기억 상기 후 캐릭터가 내용을 반영하는지 | 관찰 2회, 어긋나지 않음 — 다만 최근 대화에도 있던 설정이라 **노트 덕분이라고 말할 수 없음** |

## 한계

- **모델 반영은 보장하지 못합니다.** 다시 넣은 문장을 캐릭터가 따를지는 zeta 모델에 달려 있고, 위 관찰 2회는 표본이 작습니다.
- **화면 구조가 바뀌면 선택자를 고쳐야 합니다.** 고칠 곳은 `src/zeta-dom.js` 한 곳이고, `test/zeta-dom.test.js`로 깨졌는지 빨리 확인할 수 있습니다.
- **가상 스크롤:** 대화 목록은 화면에 보이는 말풍선만 DOM에 있어서, 📌도 보이는 말풍선에만 뜹니다.

## 만든 방식

Orca로 나눈 두 워크트리에서 AI 도구의 역할을 나누고, 서로 만든 코드를 교차 검토하며 개발했습니다. 기획·화면 구조 확인·실사용 QA는 직접 했습니다.

- **Claude Code (조정 · 핵심 로직 · 검토):** `manifest.json`, `docs/api.md`, `src/recap.js`, `src/guide.js`, 단위 테스트, 교차 검토와 `main` 병합
- **Gemini CLI (화면 · DOM 연결):** `panel/`, `src/zeta-dom.js`, `src/content.js`, `src/room-id.js`, `src/background.js`, `src/storage.js`, fixture DOM 테스트
- **교차 검토 기록:** 서로의 코드에서 찾은 버그·규칙 위반·사용성 문제는 [docs/review-log.md](docs/review-log.md)에 남기고 반영했습니다.

<sub>zeta는 스캐터랩의 서비스이며, 이 저장소는 개인이 만든 비공식 확장입니다.</sub>
