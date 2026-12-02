// 백그라운드 서비스 워커 (Manifest V3, ES 모듈)
// 역할:
// 1) 툴바 아이콘 클릭 시 사이드 패널 열기
// 2) tabId → { roomId, roomTitle } 매핑을 chrome.storage.session에 보관
// 3) ROOM_INFO / GET_ROOM / ROOM_CHANGED 중계 및 탭 전환·닫힘 처리
// 약속: docs/api.md 1·4장

import { extractRoomIdFromUrl } from './zeta-dom.js';

const TAB_ROOMS_KEY = 'tabRooms';

function setupSidePanel() {
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }
}

setupSidePanel();
chrome.runtime.onInstalled.addListener(() => {
  setupSidePanel();
});

// session 저장소 읽기·쓰기 직렬화 큐 (동시 ROOM_INFO 덮어쓰기 방지)
let sessionQueue = Promise.resolve();

function withTabRooms(fn) {
  const next = sessionQueue.then(async () => {
    const res = await chrome.storage.session.get(TAB_ROOMS_KEY);
    const tabRooms =
      res?.[TAB_ROOMS_KEY] && typeof res[TAB_ROOMS_KEY] === 'object'
        ? { ...res[TAB_ROOMS_KEY] }
        : {};
    const result = await fn(tabRooms);
    await chrome.storage.session.set({ [TAB_ROOMS_KEY]: tabRooms });
    return result;
  });
  sessionQueue = next.catch(() => {});
  return next;
}

async function readTabRoom(tabId) {
  if (!Number.isInteger(tabId)) {
    return { tabId: null, roomId: null, roomTitle: null };
  }
  const res = await chrome.storage.session.get(TAB_ROOMS_KEY);
  const tabRooms = res?.[TAB_ROOMS_KEY] || {};
  const entry = tabRooms[String(tabId)];
  if (entry) {
    return {
      tabId,
      roomId: entry.roomId ?? null,
      roomTitle: entry.roomTitle ?? null,
    };
  }

  // 확장을 새로고침하기 전부터 열려 있던 zeta 탭 보완: tabs 권한으로 URL 확인
  try {
    const tab = await chrome.tabs.get(tabId);
    const url = tab?.url || '';
    if (url.startsWith('https://zeta-ai.io/')) {
      const roomId = extractRoomIdFromUrl(url);
      if (roomId) {
        await withTabRooms((map) => {
          if (!map[String(tabId)]) {
            map[String(tabId)] = { roomId, roomTitle: null };
          }
        });
        return { tabId, roomId, roomTitle: null };
      }
    }
  } catch {
    // 탭이 이미 닫혔거나 접근 불가
  }

  return { tabId, roomId: null, roomTitle: null };
}

function notifyPanelRoomChanged(payload) {
  chrome.runtime
    .sendMessage({ type: 'ROOM_CHANGED', ...payload })
    .catch(() => {
      // 사이드 패널이 닫혀 있으면 수신자가 없어 오류 발생 → 무시 (docs/api.md 4장)
    });
}

function notifyTabRoomChanged(tabId, payload) {
  if (!Number.isInteger(tabId)) return;
  chrome.tabs
    .sendMessage(tabId, { type: 'ROOM_CHANGED', ...payload })
    .catch(() => {
      // content script가 아직 없거나 zeta 탭이 아닌 경우 무시
    });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg.type !== 'string') return false;

  if (msg.type === 'ROOM_INFO') {
    const tabId = sender.tab?.id;
    if (!Number.isInteger(tabId)) return false;

    const key = String(tabId);
    const hasTitle = Object.prototype.hasOwnProperty.call(msg, 'roomTitle');

    withTabRooms((tabRooms) => {
      const current = tabRooms[key] || { roomId: null, roomTitle: null };

      if (hasTitle) {
        // content.js에서 온 제목: roomId가 현재 탭의 값과 같을 때만 반영 (docs/api.md:69)
        const nextTitle =
          typeof msg.roomTitle === 'string' && msg.roomTitle.trim()
            ? msg.roomTitle.trim()
            : null;
        if (!msg.roomId || current.roomId !== msg.roomId) return null;
        if (current.roomTitle === nextTitle) return null;

        tabRooms[key] = { roomId: current.roomId, roomTitle: nextTitle };
        return { tabId, roomId: current.roomId, roomTitle: nextTitle, notifyTab: false };
      }

      // room-id.js에서 온 방 ID: 바뀌면 roomTitle을 null로 통째 교체 (docs/api.md:68)
      const nextRoomId =
        typeof msg.roomId === 'string' && msg.roomId.trim() ? msg.roomId.trim() : null;
      if (tabRooms[key] && current.roomId === nextRoomId) return null;

      tabRooms[key] = { roomId: nextRoomId, roomTitle: null };
      return { tabId, roomId: nextRoomId, roomTitle: null, notifyTab: true };
    })
      .then((changed) => {
        if (!changed) return;
        const payload = {
          tabId: changed.tabId,
          roomId: changed.roomId,
          roomTitle: changed.roomTitle,
        };
        notifyPanelRoomChanged(payload);
        if (changed.notifyTab) {
          notifyTabRoomChanged(changed.tabId, payload);
        }
      })
      .catch(() => {});

    // 응답 없는 메시지에는 sendResponse를 부르지 않는다 (docs/api.md 4장)
    return false;
  }

  if (msg.type === 'GET_ROOM') {
    const tabId = Number.isInteger(msg.tabId) ? msg.tabId : sender.tab?.id;
    readTabRoom(tabId)
      .then((info) => sendResponse(info))
      .catch(() => sendResponse({ tabId: tabId ?? null, roomId: null, roomTitle: null }));
    return true;
  }

  return false;
});

// 탭 전환 시 사이드 패널에 새 활성 탭의 방 정보 전달 (docs/api.md:70)
chrome.tabs.onActivated.addListener(({ tabId }) => {
  readTabRoom(tabId)
    .then((info) => notifyPanelRoomChanged(info))
    .catch(() => {});
});

// 탭이 zeta 밖으로 이동하면 tabRooms에서 정리
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!changeInfo.url) return;
  if (changeInfo.url.startsWith('https://zeta-ai.io/')) return;

  const key = String(tabId);
  withTabRooms((tabRooms) => {
    if (!tabRooms[key]) return false;
    delete tabRooms[key];
    return true;
  })
    .then((removed) => {
      if (removed && tab?.active) {
        notifyPanelRoomChanged({ tabId, roomId: null, roomTitle: null });
      }
    })
    .catch(() => {});
});

// 닫힌 탭은 tabRooms에서 삭제 (docs/api.md:70)
chrome.tabs.onRemoved.addListener((tabId) => {
  const key = String(tabId);
  withTabRooms((tabRooms) => {
    delete tabRooms[key];
  }).catch(() => {});
});
