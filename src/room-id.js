// 바깥 페이지(zeta-ai.io)에서 URL의 방 ID를 읽어 background에 전달하는 스크립트
// 진입 파일: src/entry-page.js (docs/api.md 4·6장)
// 주의: FILL_INPUT 등 다른 메시지는 받지 않고 무시한다.

import { extractRoomIdFromUrl } from './zeta-dom.js';

let lastHref = '';
let lastRoomId = undefined;

function sendRoomInfo(roomId) {
  try {
    chrome.runtime.sendMessage({ type: 'ROOM_INFO', roomId }).catch?.(() => {});
  } catch {
    // 확장 새로고침 등으로 컨텍스트가 무효화된 경우 무시
  }
}

function checkUrl(force = false) {
  const href = window.location.href;
  if (!force && href === lastHref) return;
  lastHref = href;

  const roomId = extractRoomIdFromUrl(href);
  if (!force && roomId === lastRoomId) return;
  lastRoomId = roomId;

  sendRoomInfo(roomId);
}

// 초기 보고
checkUrl(true);

// 브라우저 뒤로·앞으로 이동 및 SPA(pushState) 라우팅 감지
window.addEventListener('popstate', () => checkUrl());
window.addEventListener('hashchange', () => checkUrl());
setInterval(() => checkUrl(), 500);
