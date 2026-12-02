# zeta UI에 맞춘 패널 스타일 (2026-12-02, zeta-ai.io/ko 홈 화면 computed style에서 측정)

이야기 노트 패널·📌 버튼·팝오버는 zeta 화면 안에 섞여 보이므로 zeta와 같은 톤을 쓴다. 아래 값은 zeta 페이지에서 실제로 읽은 값이다(로그인 전 홈 + 동의 시트). 대화 화면 값은 0단계에서 추가로 확인한다.

## 색

| 토큰 | 값 | zeta에서 쓰인 곳 |
|---|---|---|
| `--sn-bg` | `#151516` (rgb 21,21,22) | 페이지 배경 |
| `--sn-surface` | `#212122` (rgb 33,33,34) | 카드·시트 안 항목 (가장 많이 쓰임) |
| `--sn-surface-2` | `#333333` | 구분선·한 단계 위 표면 |
| `--sn-overlay` | `rgba(0,0,0,0.5~0.6)` | 시트 뒤 딤 |
| `--sn-text` | `#ffffff` | 제목·본문 강조 |
| `--sn-text-2` | `rgba(255,255,255,0.7)` | 보조 본문 |
| `--sn-text-3` | `rgba(255,255,255,0.5)` | 설명·캡션 (가장 많이 쓰임) |
| `--sn-text-mute` | `#595b63` (rgb 89,91,99) | 비활성 |
| `--sn-accent` | `#6728ff` (rgb 103,40,255) | 주 버튼(동의하기·로그인) |
| `--sn-danger` | `#d92d20` (rgb 217,45,32) | 경고·삭제 |

## 글자

- 글꼴: `"Pretendard Variable", "Pretendard JP Variable", -apple-system, BlinkMacSystemFont, system-ui, Roboto, "Helvetica Neue", "Segoe UI", "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif`
  - 확장 패널(사이드 패널)은 zeta 페이지 밖이라 Pretendard가 없을 수 있음 → 같은 목록을 쓰되 없으면 Malgun Gothic으로 떨어지게 둔다(외부 글꼴 다운로드 안 함 — 네트워크 요청 금지 원칙).
- 크기/굵기 (많이 쓰인 순): 캡션 `12px/400`, 본문 `16px/400`, 라벨 `12px/500`, 항목 제목 `15px/600`, 작은 배지 `10px/500`, 보조 `14px/400`, 시트 제목 `18~20px/600`, 큰 제목 `24px/600`

## 모양

- 둥근 모서리: 버튼 `6px`, 카드 `12px`, 시트 상단 `12px 12px 0 0` / `16px`·`20px`, 칩 `9999px`
- 주 버튼: 높이 `48px`, `16px/500`, 배경 accent, 글자 흰색, 모서리 `6px`
- 다크 테마만 쓰는 화면 → 패널도 다크 기본

## 패널에 적용

- 패널 배경 `--sn-bg`, 노트 카드 `--sn-surface` + 모서리 12px, 카드 사이 8px
- 태그 칩: `--sn-surface-2` 배경, `12px/500`, 모서리 9999px. 선택된 칩만 accent
- [기억 상기] 하단 고정 버튼: zeta 주 버튼과 같은 스타일(48px, accent, 6px)
- 가이드 카드: `--sn-surface`, 왼쪽 3px accent 막대, 본문 `14px/400` `--sn-text-2`, 힌트 아이콘만 색
- 📌 버튼(대화 화면 안): 말풍선 위에 hover 시 나타나는 작은 원형(28px), `--sn-surface-2` 배경 + 흰 아이콘, 눌렀을 때 accent
- 토스트: 화면 아래 중앙, `--sn-surface`, `14px`, 1.5초
