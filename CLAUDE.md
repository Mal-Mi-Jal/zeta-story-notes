# CLAUDE.md — 이야기 노트 (zeta 크롬 확장, 스캐터랩 사전과제)

이 폴더에서 시작한 세션은 이 파일부터 읽는다. 사용자 응대 규칙(한국어, 초보자 눈높이, Java/Spring 비유, 비밀 값 저장·출력 금지)은 상위 `D:\Claude\CLAUDE.md`를 따른다.

- **기획서: `docs/plan.md`** — 무엇을·왜·어떻게. 결정이 바뀌면 plan.md를 먼저 고치고 아래 진행 기록에 남긴다.
- **Orca 작업 지시서: `docs/orca-run.md`** — 역할, 파일 소유, 붙여 넣을 프롬프트. Gemini는 `GEMINI.md`에서 이리로 들어온다.

## 0. 기한

- **2026-12-03 ~ 12-06 (지원 마감 12-06 23:59).** 범위가 밀리면 P1(장면 카드 등)부터 버린다. P0(핀·노트 패널·기억 상기·가이드)만 끝나도 제출한다.
- 매일 끝날 때 아래 진행 기록에 "된 것 / 안 된 것 / 다음"을 남긴다. 이 기록이 설명서 PDF의 "어려웠던 점"의 재료가 된다.

## 1. 한 줄

대화 중 중요한 문장을 핀으로 모아 두고, 캐릭터가 잊었을 때 짧은 내레이터 문장으로 다시 넣게 도와주는 사이드 패널 + 잘 먹히는 문장 쓰는 법 가이드.

## 2. 절대 원칙

1. **자동으로 보내지 않는다.** 입력칸에 채우기까지만. 보내기는 사용자가 누른다 (zeta의 가장 큰 불만이 주도권 침해).
2. **대화 내용은 밖으로 나가지 않는다.** 외부로 보내는 요청, 분석 도구, LLM API 호출 없음. 저장은 `chrome.storage.local`만.
   - 예외 하나 (2026-12-02 사용자 결정): 패널에 인물 얼굴을 보이려고 **zeta 화면에 이미 떠 있던 프로필 이미지 주소를 `<img>`로 불러오는 것**만 허용. 이미지 주소 말고는 아무것도 보내지 않고, 못 불러오면 이름 첫 글자 원형으로 대체. README에 이 사실을 적는다.
3. **실제 대화 기록을 저장소에 커밋하지 않는다.** 테스트 fixture는 zeta 화면 구조만 남기고 문장은 가짜로 바꾼다. 사용자 닉네임·캐릭터 이름·프로필 사진 주소도 지운다.
4. **zeta 화면 구조에 의존하는 코드는 `src/zeta-dom.js` 한 곳에만.** 선택자는 추측하지 말고 실제 화면에서 확인한 것만 쓰고, 확인한 날짜를 주석으로 남긴다.
5. **로직은 순수 함수로 (`src/recap.js`, `src/guide.js`) + `node --test`.** 화면 코드는 얇게.
6. **빌드 단계 없음.** 프레임워크 없는 JavaScript + Manifest V3. 압축 해제된 확장으로 바로 로드되게 유지 (면접에서 즉석 수정하기 쉽게).
7. 근거 인용: 나무위키 문서는 "사용자 불만 정리"로만 인용하고 출처를 적는다. 회사 내부 사실처럼 쓰지 않는다. 숫자는 직접 잰 것만.
8. 저장소: 로컬 git, 커밋 작성자 `Mal-Mi-Jal <207973782+Mal-Mi-Jal@users.noreply.github.com>`. GitHub 생성·푸시·공개는 사용자에게 먼저 묻는다. 라이선스는 MIT 예정(사용자 확인 후).

## 2-1. 처음 쓰는 기술은 짧게 설명하고 쓰기

이 프로젝트에서 사용자가 처음 써 보는 것: Chrome Extension Manifest V3, content script, `chrome.sidePanel`, `chrome.storage`, MutationObserver.
처음 코드에 넣을 때 5~10줄로: (1) 한 줄 정의 + 비유 (예: content script = 남의 페이지에 끼워 넣는 내 스크립트, 서블릿 필터처럼 페이지 위에 한 겹 얹힘 / `chrome.storage.local` = 확장 전용 `Map<String, Object>` 저장소 / MutationObserver = DOM 변경 이벤트 리스너) (2) 여기서 왜 쓰는지 (3) 쓰는 API 3~5개 (4) 실제 코드 위치 (5) 흔한 실수 하나. 설명은 `docs/learn-notes.md`에 쌓는다.

## 3. 환경

- Windows, Chrome(사용자 로그인 상태), Node 22 (테스트용 `node --test`만).
- zeta는 사용자의 무료 계정으로 사용. 대화가 무료 한도에서 끊길 수 있음 → 테스트용 대화는 짧게.
- 확장 로드: `chrome://extensions` → 개발자 모드 → "압축해제된 확장 프로그램을 로드합니다" → 이 폴더(`manifest.json` 있는 곳).

## 4. 폴더 계획

```
manifest.json
src/
  zeta-dom.js        # zeta 화면 선택자·방 ID·입력칸 (유일한 DOM 의존)
  content.js         # 📌 버튼 주입, 입력칸 채우기 (zeta-dom 사용)
  storage.js         # 방별 노트 CRUD (chrome.storage.local)
  recap.js           # 노트 → 기억 상기 문장 (순수 함수)
  guide.js           # 가이드 힌트 계산 (순수 함수)
  background.js      # 사이드 패널 열기 등
panel/
  panel.html, panel.css, panel.js   # 사이드 패널 화면
test/
  recap.test.js, guide.test.js, zeta-dom.test.js
  fixtures/zeta-chat.html           # 가짜 문장으로 바꾼 화면 조각
docs/
  plan.md, orca-run.md, review-log.md, learn-notes.md, dom-notes.md
README.md
```

## 5. 진행 기록

| 날짜 | 된 것 | 안 된 것 / 다음 |
|---|---|---|
| 12-02 | 기획서(plan.md), 이 문서, orca-run.md 작성 | 12-03: 0단계 zeta DOM 확인 → 선택자 확정, 골격 |
| 12-02 | 1·2단계 구현 + 교차 검토 3회 반영, main에 합침 (node --test 50개 통과, 규칙 검사 통과) | 크롬에 확장 로드해 수동 QA (plan.md 7장), README |
| 12-02 | 첫 실사용 반영(기억할 한 줄·quote 원문 보관·QUOTE_LIKE 힌트·입력칸 앞붙이기) main에 합침 (node --test 55개 통과) | 패널 getHints에 notes 전달, 수동 QA, README |
| 12-02 | 실사용 수정 5건 반영(폼 제출 차단 대응, 바텀 시트, 유저 말풍선 📌 왼쪽, 한 턴 다중 화자 블록 분리, 사용 시점 안내) + 인물 아바타. 사용자 확인: 블록별 📌, 방별 노트 분리·재입장 시 유지 동작 | 남은 QA(Network 탭, 가이드 힌트), README·설명서 PDF, GitHub 공개(사용자 확인 후) |
