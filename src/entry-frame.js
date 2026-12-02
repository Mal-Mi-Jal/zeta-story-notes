// content_scripts 진입 파일 (classic). content script는 ES 모듈로 직접 못 올리므로 여기서 모듈을 불러온다.
// 불러오는 파일은 manifest.json web_accessible_resources에 있어야 한다. 약속: docs/api.md 6장
import(chrome.runtime.getURL('src/content.js')).catch((e) => console.error('[이야기 노트] content.js 로드 실패', e));
