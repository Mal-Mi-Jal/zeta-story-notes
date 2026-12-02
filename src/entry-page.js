// content_scripts 진입 파일 (classic, zeta-ai.io 바깥 페이지). 약속: docs/api.md 6장
import(chrome.runtime.getURL('src/room-id.js')).catch((e) => console.error('[이야기 노트] room-id.js 로드 실패', e));
