// zeta 대화 iframe(frame.pingpong.ai) 콘텐츠 스크립트 (ES 모듈)
// 진입 파일: src/entry-frame.js (docs/api.md 6장)
// 절대 원칙:
// - zeta DOM 선택자는 ./zeta-dom.js만 사용 (이 파일에 선택자 직접 작성 금지)
// - 입력칸 채우기까지만 하며 보내기 버튼은 절대 누르지 않는다
// - 외부 네트워크 요청 없음

import {
  getChatLog,
  getComposerInput,
  getComposerDock,
  getMessageElements,
  getMessageBlocks,
  getMessageId,
  getSpeakerName,
  getSpeakerAvatar,
  isUserMessage,
  extractMessageText,
  getRoomTitle,
  fillComposerInput,
} from './zeta-dom.js';

import {
  VALID_TAGS,
  getRoomData,
  addNote,
  syncRoomTitle,
  onStorageChanged,
  roomKey,
} from './storage.js';

const STYLE_ID = 'sn-content-style';
const PIN_ATTR = 'data-sn-pinned-btn';
const DEFAULT_TAG = '사건'; // plan.md 4장 1번 기본값

let currentRoomId = null;
let lastSentTitle = null;
let staleTitleFromPrevRoom = null;
let staleTitleTimer = null;
let pinnedBlockKeys = new Set();
let activePopover = null;
let highlightedMessageEl = null;
let cleanupSheetObservers = null;
let toastEl = null;
let toastTimer = null;
let scanScheduled = false;

// ============================================================================
// 스타일 주입 (docs/design-notes.md zeta 토큰 그대로, 외부 글꼴·CDN 없음)
// ============================================================================

function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .sn-msg-host {
      position: relative !important;
    }
    .sn-pin-btn {
      position: absolute;
      top: 6px;
      right: 8px;
      z-index: 20;
      width: 28px;
      height: 28px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 9999px;
      background: #333333;
      color: #ffffff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      cursor: pointer;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.15s ease, background-color 0.15s ease, transform 0.12s ease;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
      font-size: 13px;
      line-height: 1;
    }
    [data-sn-has-pin="true"]:hover > .sn-pin-btn,
    [data-sn-has-pin="true"]:focus-within > .sn-pin-btn,
    .sn-pin-btn.is-pinned,
    .sn-pin-btn:focus-visible {
      opacity: 1;
      pointer-events: auto;
    }
    .sn-pin-btn:hover {
      background: #6728ff;
      transform: scale(1.05);
    }
    .sn-pin-btn.is-pinned {
      background: #6728ff;
      border-color: rgba(255, 255, 255, 0.25);
    }
    .sn-pin-btn.is-user-msg {
      right: auto;
      left: 8px;
    }
    .sn-pin-btn:focus-visible {
      outline: 2px solid #6728ff;
      outline-offset: 2px;
    }

    .sn-pin-target {
      outline: 2px solid #6728ff !important;
      outline-offset: -2px;
      border-radius: 12px;
    }

    .sn-popover {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 99999;
      width: 100%;
      max-height: 60vh;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      background: #212122;
      color: #ffffff;
      border-top: 1px solid #333333;
      border-radius: 12px 12px 0 0;
      box-shadow: 0 -8px 28px rgba(0, 0, 0, 0.55);
      font-family: "Pretendard Variable", "Pretendard JP Variable", -apple-system, BlinkMacSystemFont, system-ui, Roboto, "Helvetica Neue", "Segoe UI", "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif;
    }
    .sn-sheet-handle {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 8px 0 4px;
      cursor: ns-resize;
      touch-action: none;
      flex-shrink: 0;
      user-select: none;
    }
    .sn-sheet-handle-bar {
      width: 36px;
      height: 4px;
      border-radius: 9999px;
      background: rgba(255, 255, 255, 0.35);
      transition: background-color 0.12s ease;
    }
    .sn-sheet-handle:hover .sn-sheet-handle-bar,
    .sn-sheet-handle.is-dragging .sn-sheet-handle-bar {
      background: #6728ff;
    }
    .sn-sheet-handle:focus-visible {
      outline: 2px solid #6728ff;
      outline-offset: -2px;
      border-radius: 12px 12px 0 0;
    }
    .sn-popover-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 4px 14px 8px;
      flex-shrink: 0;
    }
    .sn-popover-body {
      padding: 0 14px 14px;
      overflow-y: auto;
      flex: 1 1 auto;
    }
    .sn-popover-title {
      font-size: 14px;
      font-weight: 600;
      color: #ffffff;
    }
    .sn-popover-close {
      width: 28px;
      height: 28px;
      border: none;
      border-radius: 6px;
      background: transparent;
      color: rgba(255, 255, 255, 0.7);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      padding: 0;
    }
    .sn-popover-close:hover {
      background: #333333;
      color: #ffffff;
    }
    .sn-popover-label {
      display: block;
      font-size: 12px;
      font-weight: 500;
      color: #ffffff;
      margin-bottom: 4px;
    }
    .sn-popover-hint {
      margin: 0 0 6px;
      font-size: 12px;
      line-height: 1.4;
      color: rgba(255, 255, 255, 0.55);
    }
    .sn-popover-input {
      width: 100%;
      box-sizing: border-box;
      margin: 0 0 10px;
      padding: 8px 10px;
      border: 1px solid #333333;
      border-radius: 6px;
      background: #151516;
      color: #ffffff;
      font-family: inherit;
      font-size: 14px;
      line-height: 1.45;
      resize: vertical;
      min-height: 56px;
    }
    .sn-popover-input:focus {
      outline: none;
      border-color: #6728ff;
    }
    .sn-popover-input::placeholder {
      color: #595b63;
    }
    .sn-popover-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 12px;
    }
    .sn-popover-chip {
      border: none;
      border-radius: 9999px;
      background: #333333;
      color: rgba(255, 255, 255, 0.8);
      font-size: 12px;
      font-weight: 500;
      padding: 6px 11px;
      cursor: pointer;
      transition: background-color 0.12s ease, color 0.12s ease;
    }
    .sn-popover-chip:hover {
      color: #ffffff;
    }
    .sn-popover-chip.is-selected {
      background: #6728ff;
      color: #ffffff;
    }
    .sn-popover-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    .sn-popover-btn {
      height: 36px;
      padding: 0 14px;
      border: none;
      border-radius: 6px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
    }
    .sn-popover-btn-cancel {
      background: #333333;
      color: rgba(255, 255, 255, 0.85);
    }
    .sn-popover-btn-save {
      background: #6728ff;
      color: #ffffff;
    }
    .sn-popover-btn-save:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .sn-toast {
      position: fixed;
      left: 50%;
      bottom: 84px;
      transform: translateX(-50%);
      z-index: 99999;
      padding: 10px 16px;
      border-radius: 9999px;
      background: #212122;
      border: 1px solid #333333;
      color: #ffffff;
      font-size: 14px;
      font-weight: 500;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
      pointer-events: none;
      font-family: "Pretendard Variable", "Pretendard JP Variable", -apple-system, BlinkMacSystemFont, system-ui, Roboto, "Helvetica Neue", "Segoe UI", "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif;
    }
  `;
  (document.head || document.documentElement).appendChild(style);
}

// ============================================================================
// 토스트 (docs/design-notes.md: 아래 중앙, --sn-surface, 14px, 1.5초)
// ============================================================================

function showToast(message, durationMs = 1500) {
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.className = 'sn-toast';
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastEl);
  }
  toastEl.textContent = message;
  toastEl.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    if (toastEl) toastEl.hidden = true;
    toastTimer = null;
  }, durationMs);
}

function isContextInvalidatedError(err) {
  const msg = String(err?.message ?? err ?? '');
  return msg.includes('Extension context invalidated');
}

function handleSaveError(label, err) {
  if (isContextInvalidatedError(err)) {
    showToast('확장 프로그램이 업데이트됐어요. 페이지를 새로고침해 주세요', 3000);
    return;
  }
  console.error(`[이야기 노트] ${label}`, err);
  showToast('노트를 저장하지 못했어요', 2500);
}

// ============================================================================
// 방 정보 & 핀 상태 동기화
// ============================================================================

async function fetchCurrentRoom({ throwOnError = false } = {}) {
  try {
    const info = await chrome.runtime.sendMessage({ type: 'GET_ROOM' });
    if (info && info.roomId) {
      await applyRoomId(info.roomId);
    }
  } catch (err) {
    if (throwOnError) throw err;
    if (!isContextInvalidatedError(err)) {
      console.error('[이야기 노트] 방 정보 조회 실패', err);
    }
  }
}

async function applyRoomId(nextRoomId) {
  const normalized = typeof nextRoomId === 'string' && nextRoomId ? nextRoomId : null;
  const changed = currentRoomId !== normalized;
  const switchedBetweenRooms = Boolean(currentRoomId && normalized && changed);
  const prevTitle = lastSentTitle || getRoomTitle();

  currentRoomId = normalized;
  if (changed) {
    lastSentTitle = null;
    closePopover();
    if (staleTitleTimer) {
      clearTimeout(staleTitleTimer);
      staleTitleTimer = null;
    }
    if (switchedBetweenRooms && prevTitle) {
      // 방 A→B 전환 직후 헤더 DOM이 아직 A 제목을 보여 줄 때 B에 A 제목을 쓰지 않도록 보류
      staleTitleFromPrevRoom = prevTitle;
      staleTitleTimer = setTimeout(() => {
        staleTitleFromPrevRoom = null;
        staleTitleTimer = null;
        reportRoomTitleIfNeeded();
      }, 1500);
    } else {
      staleTitleFromPrevRoom = null;
    }
  }
  await refreshPinnedSet();
  reportRoomTitleIfNeeded();
}

function pinBlockKey(messageId, blockIndex) {
  return `${messageId}#${Number.isInteger(blockIndex) ? blockIndex : 0}`;
}

async function refreshPinnedSet() {
  if (!currentRoomId) {
    pinnedBlockKeys = new Set();
    updateAllPinButtons();
    return;
  }
  try {
    const data = await getRoomData(currentRoomId);
    pinnedBlockKeys = new Set(
      data.notes
        .filter((n) => typeof n.messageId === 'string' && n.messageId)
        .map((n) => pinBlockKey(n.messageId, n.blockIndex))
    );
  } catch (err) {
    pinnedBlockKeys = new Set();
    if (!isContextInvalidatedError(err)) {
      console.error('[이야기 노트] 핀 상태 불러오기 실패', err);
    }
  }
  updateAllPinButtons();
}

function reportRoomTitleIfNeeded() {
  if (!currentRoomId) return;
  const title = getRoomTitle();
  if (!title) return;
  if (staleTitleFromPrevRoom && title === staleTitleFromPrevRoom) return;
  if (staleTitleFromPrevRoom && title !== staleTitleFromPrevRoom) {
    staleTitleFromPrevRoom = null;
    if (staleTitleTimer) {
      clearTimeout(staleTitleTimer);
      staleTitleTimer = null;
    }
  }
  if (title === lastSentTitle) return;
  lastSentTitle = title;

  try {
    const sendPromise = chrome.runtime.sendMessage({
      type: 'ROOM_INFO',
      roomId: currentRoomId,
      roomTitle: title,
    });
    sendPromise?.catch?.((err) => {
      if (!isContextInvalidatedError(err)) {
        console.error('[이야기 노트] 방 제목 전달 실패', err);
      }
    });
  } catch (err) {
    if (!isContextInvalidatedError(err)) {
      console.error('[이야기 노트] 방 제목 전달 실패', err);
    }
  }

  try {
    syncRoomTitle(currentRoomId, title).catch((err) => {
      if (!isContextInvalidatedError(err)) {
        console.error('[이야기 노트] 방 제목 저장 실패', err);
      }
    });
  } catch (err) {
    if (!isContextInvalidatedError(err)) {
      console.error('[이야기 노트] 방 제목 저장 실패', err);
    }
  }
}

// ============================================================================
// 말풍선 안 드래그 선택 텍스트 추출
// ============================================================================

function getSelectedTextInside(messageEl) {
  const sel = window.getSelection?.();
  if (!sel || sel.isCollapsed) return '';
  const text = sel.toString().trim();
  if (!text) return '';

  const anchorInside = sel.anchorNode && messageEl.contains(sel.anchorNode);
  const focusInside = sel.focusNode && messageEl.contains(sel.focusNode);
  return anchorInside && focusInside ? text : '';
}

// ============================================================================
// 핀 저장 바텀 시트 ("기억할 한 줄" + 태그 선택, 원문은 quote로 보관)
// - 입력칸(composer) 바로 위에 붙고, 고른 말풍선은 시트 위로 스크롤·강조
// - 상단 손잡이(━)로 세로 드래그 이동, 화면 밖 이탈 방지
// ============================================================================

/** 드래그 선택이 없을 때 "<화자>은(는) " 접두어 생성 (받침 유무 반영, 화자 없으면 빈 문자열) */
function formatSpeakerPrefix(speaker) {
  const name = typeof speaker === 'string' ? speaker.trim() : '';
  if (!name) return '';
  const lastCode = name.charCodeAt(name.length - 1);
  if (lastCode >= 0xac00 && lastCode <= 0xd7a3) {
    const hasBatchim = (lastCode - 0xac00) % 28 !== 0;
    return `${name}${hasBatchim ? '은 ' : '는 '}`;
  }
  return `${name}은(는) `;
}

function getComposerBottomOffset() {
  const dock = getComposerDock();
  if (!dock) return 0;
  const rect = dock.getBoundingClientRect();
  if (rect.height <= 0) return 0;
  return Math.max(0, window.innerHeight - rect.top);
}

function findScrollableAncestor(el) {
  let cur = el?.parentElement;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = window.getComputedStyle(cur);
    const overflowY = style.overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && cur.scrollHeight > cur.clientHeight) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return null;
}

function scrollMessageAboveSheet(messageEl, sheetEl) {
  if (!messageEl || !sheetEl) return;
  const sheetRect = sheetEl.getBoundingClientRect();
  const msgRect = messageEl.getBoundingClientRect();
  const scrollParent = findScrollableAncestor(messageEl);
  const parentTop = scrollParent ? scrollParent.getBoundingClientRect().top : 0;
  const visibleTop = Math.max(parentTop + 12, 56);
  const visibleBottom = Math.max(visibleTop + 40, sheetRect.top - 12);

  if (msgRect.top >= visibleTop && msgRect.bottom <= visibleBottom) {
    return;
  }

  let delta = 0;
  if (msgRect.height > visibleBottom - visibleTop) {
    delta = msgRect.top - visibleTop;
  } else if (msgRect.bottom > visibleBottom) {
    delta = msgRect.bottom - visibleBottom;
  } else if (msgRect.top < visibleTop) {
    delta = msgRect.top - visibleTop;
  }

  if (scrollParent && delta !== 0) {
    scrollParent.scrollBy({ top: delta, behavior: 'smooth' });
  } else if (delta !== 0) {
    messageEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

function closePopover() {
  if (cleanupSheetObservers) {
    cleanupSheetObservers();
    cleanupSheetObservers = null;
  }
  if (highlightedMessageEl) {
    highlightedMessageEl.classList.remove('sn-pin-target');
    highlightedMessageEl = null;
  }
  if (activePopover) {
    activePopover.remove();
    activePopover = null;
  }
}

function openTagPopover(_anchorBtn, blockEl, selectedText, { messageId = null, blockIndex = 0 } = {}) {
  closePopover();

  const fullQuote = extractMessageText(blockEl);
  const speaker = getSpeakerName(blockEl);
  const speakerAvatar = getSpeakerAvatar(blockEl);
  const initialFact = selectedText ? selectedText.trim() : formatSpeakerPrefix(speaker);
  if (!fullQuote && !initialFact) {
    showToast('저장할 텍스트가 없어요');
    return;
  }

  const resolvedMessageId = messageId || getMessageId(blockEl);
  let selectedTag = DEFAULT_TAG;
  let dragOffsetY = 0;

  const sheet = document.createElement('div');
  sheet.className = 'sn-popover';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-label', '이야기 노트에 사실 한 줄 저장');

  // 맨 위 세로 드래그 손잡이 (━)
  const handle = document.createElement('div');
  handle.className = 'sn-sheet-handle';
  handle.setAttribute('role', 'button');
  handle.tabIndex = 0;
  handle.title = '끌어서 위치 옮기기';
  handle.setAttribute('aria-label', '끌어서 위치 옮기기');

  const handleBar = document.createElement('span');
  handleBar.className = 'sn-sheet-handle-bar';
  handleBar.setAttribute('aria-hidden', 'true');
  handle.appendChild(handleBar);
  sheet.appendChild(handle);

  const head = document.createElement('div');
  head.className = 'sn-popover-head';

  const title = document.createElement('span');
  title.className = 'sn-popover-title';
  title.textContent = '이야기 노트에 저장';
  head.appendChild(title);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'sn-popover-close';
  closeBtn.textContent = '✕';
  closeBtn.title = '저장 창 닫기';
  closeBtn.setAttribute('aria-label', '저장 창 닫기');
  closeBtn.addEventListener('click', closePopover);
  head.appendChild(closeBtn);

  sheet.appendChild(head);

  // 주의: 대화 iframe은 sandbox에 allow-forms가 없어 <form>/submit이 차단된다.
  // 일반 div + button(type="button") click + keydown으로만 처리한다.
  const body = document.createElement('div');
  body.className = 'sn-popover-body';

  const label = document.createElement('label');
  label.className = 'sn-popover-label';
  label.textContent = '기억할 한 줄';
  body.appendChild(label);

  const hint = document.createElement('p');
  hint.className = 'sn-popover-hint';
  hint.textContent = '대사 대신 사실 한 줄로 적어 주세요 (예: 아이리엘은 교장이다)';
  body.appendChild(hint);

  const input = document.createElement('textarea');
  input.className = 'sn-popover-input';
  input.rows = 2;
  input.value = initialFact;
  input.placeholder = '예: 아이리엘은 교장이다';
  input.setAttribute('aria-label', '기억할 한 줄');
  body.appendChild(input);

  const tagsWrap = document.createElement('div');
  tagsWrap.className = 'sn-popover-tags';
  tagsWrap.setAttribute('role', 'radiogroup');
  tagsWrap.setAttribute('aria-label', '태그 선택');

  const chipButtons = [];
  const updateChipSelection = () => {
    for (const chip of chipButtons) {
      const isSelected = chip.dataset.tag === selectedTag;
      chip.classList.toggle('is-selected', isSelected);
      chip.setAttribute('aria-checked', String(isSelected));
    }
  };

  for (const tag of VALID_TAGS) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'sn-popover-chip';
    chip.dataset.tag = tag;
    chip.setAttribute('role', 'radio');
    chip.textContent = tag;
    chip.addEventListener('click', () => {
      selectedTag = tag;
      updateChipSelection();
    });
    chipButtons.push(chip);
    tagsWrap.appendChild(chip);
  }
  updateChipSelection();
  body.appendChild(tagsWrap);

  const actions = document.createElement('div');
  actions.className = 'sn-popover-actions';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'sn-popover-btn sn-popover-btn-cancel';
  cancelBtn.textContent = '취소';
  cancelBtn.addEventListener('click', closePopover);

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'sn-popover-btn sn-popover-btn-save';
  saveBtn.textContent = '저장';

  actions.appendChild(cancelBtn);
  actions.appendChild(saveBtn);
  body.appendChild(actions);

  const submitSave = async () => {
    const factLine = input.value.trim();
    if (!factLine) {
      showToast('기억할 한 줄을 입력해 주세요');
      input.focus();
      return;
    }
    saveBtn.disabled = true;
    try {
      const saved = await handleSavePin({
        text: factLine,
        quote: fullQuote,
        tag: selectedTag,
        speaker,
        speakerAvatar,
        messageId: resolvedMessageId,
        blockIndex,
      });
      if (saved) {
        closePopover();
      }
    } catch (err) {
      handleSaveError('핀 저장 처리 실패', err);
    } finally {
      saveBtn.disabled = false;
    }
  };

  saveBtn.addEventListener('click', () => {
    submitSave();
  });

  input.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      submitSave();
    }
  });

  sheet.appendChild(body);
  document.body.appendChild(sheet);
  activePopover = sheet;

  // 입력칸 바로 위에 배치 + 화면 밖으로 못 나가게 보정
  const applySheetPosition = () => {
    const baseBottom = getComposerBottomOffset();
    const sheetHeight = sheet.offsetHeight || 0;
    const minBottom = 0;
    const maxBottom = Math.max(0, window.innerHeight - sheetHeight);
    const clampedBottom = Math.min(maxBottom, Math.max(minBottom, baseBottom + dragOffsetY));
    dragOffsetY = clampedBottom - baseBottom;
    sheet.style.bottom = `${Math.round(clampedBottom)}px`;
  };

  // 상단 손잡이 세로 드래그 이동 (마우스·터치·키보드 지원)
  let dragging = false;
  let dragStartY = 0;
  let dragStartOffset = 0;

  handle.addEventListener('pointerdown', (e) => {
    dragging = true;
    dragStartY = e.clientY;
    dragStartOffset = dragOffsetY;
    handle.classList.add('is-dragging');
    handle.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  });

  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const deltaY = dragStartY - e.clientY; // 위로 끌면 양수(bottom 증가)
    dragOffsetY = dragStartOffset + deltaY;
    applySheetPosition();
  });

  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    handle.classList.remove('is-dragging');
    if (e?.pointerId !== undefined) {
      try {
        handle.releasePointerCapture?.(e.pointerId);
      } catch {
        // 무시
      }
    }
  };
  handle.addEventListener('pointerup', endDrag);
  handle.addEventListener('pointercancel', endDrag);

  handle.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      dragOffsetY += e.key === 'ArrowUp' ? 24 : -24;
      applySheetPosition();
    }
  });

  // 입력칸 높이·화면 크기·시트 크기 변경 시 위치 자동 재계산
  const onWindowResize = () => applySheetPosition();
  window.addEventListener('resize', onWindowResize);

  let resizeObserver = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => applySheetPosition());
    const dock = getComposerDock();
    if (dock) resizeObserver.observe(dock);
    resizeObserver.observe(sheet);
  }

  cleanupSheetObservers = () => {
    window.removeEventListener('resize', onWindowResize);
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
  };

  applySheetPosition();

  // 고른 블록을 accent 2px 외곽선으로 강조하고 시트 위 보이는 영역으로 스크롤
  highlightedMessageEl = blockEl;
  highlightedMessageEl.classList.add('sn-pin-target');
  requestAnimationFrame(() => {
    applySheetPosition();
    scrollMessageAboveSheet(blockEl, sheet);
  });

  // 커서를 입력값 맨 끝에 배치
  input.focus();
  const endPos = input.value.length;
  input.setSelectionRange(endPos, endPos);
}

async function handleSavePin({
  text,
  quote,
  tag,
  speaker,
  speakerAvatar,
  messageId,
  blockIndex,
}) {
  try {
    if (!currentRoomId) {
      await fetchCurrentRoom({ throwOnError: true });
    }
    if (!currentRoomId) {
      showToast('대화방을 확인하는 중이에요. 잠시 후 다시 눌러 주세요');
      return false;
    }

    const roomTitle = getRoomTitle();
    const safeRoomTitle =
      staleTitleFromPrevRoom && roomTitle === staleTitleFromPrevRoom ? null : roomTitle;
    const res = await addNote(
      currentRoomId,
      {
        text,
        quote,
        tag,
        speaker,
        speakerAvatar,
        source: 'pin',
        messageId,
        blockIndex,
        selected: false, // 모르는 새 선택이 5개를 넘지 않도록 사용자가 패널에서 선택
      },
      { roomTitle: safeRoomTitle }
    );

    if (res.added) {
      if (messageId) pinnedBlockKeys.add(pinBlockKey(messageId, blockIndex));
      updateAllPinButtons();
      showToast('노트에 저장됨');
      return true;
    }
    if (res.reason === 'DUPLICATE') {
      showToast('이미 같은 내용으로 저장된 말풍선이에요');
      return false;
    }
    showToast('노트를 저장하지 못했어요');
    return false;
  } catch (err) {
    handleSaveError('핀 저장 실패', err);
    return false;
  }
}

// ============================================================================
// 📌 버튼 주입 및 갱신 (블록 단위)
// ============================================================================

function updateButtonState(btn, blockEl, messageId, blockIndex) {
  btn.dataset.snMsgId = messageId || '';
  btn.dataset.snBlockIndex = String(blockIndex);
  const pinned = Boolean(messageId && pinnedBlockKeys.has(pinBlockKey(messageId, blockIndex)));
  btn.classList.toggle('is-pinned', pinned);
  btn.classList.toggle('is-user-msg', isUserMessage(blockEl));
  const label = pinned
    ? '이야기 노트에 저장됨 (드래그 선택으로 일부 다시 저장 가능)'
    : '이 말풍선을 이야기 노트에 저장';
  btn.title = label;
  btn.setAttribute('aria-label', label);
}

function updateAllPinButtons() {
  for (const messageEl of getMessageElements()) {
    const messageId = getMessageId(messageEl);
    const blocks = getMessageBlocks(messageEl);
    blocks.forEach((blockEl, blockIndex) => {
      const btn = blockEl.querySelector(`:scope > .sn-pin-btn[${PIN_ATTR}]`);
      if (btn) updateButtonState(btn, blockEl, messageId, blockIndex);
    });
  }
}

function decorateBlock(blockEl, messageId, blockIndex) {
  let btn = blockEl.querySelector(`:scope > .sn-pin-btn[${PIN_ATTR}]`);
  if (btn) {
    updateButtonState(btn, blockEl, messageId, blockIndex);
    return;
  }

  // 가상 스크롤 요소(position: absolute)를 깨지 않도록 static일 때만 relative 적용
  const pos = window.getComputedStyle(blockEl).position;
  if (pos === 'static') {
    blockEl.classList.add('sn-msg-host');
  }
  blockEl.setAttribute('data-sn-has-pin', 'true');

  btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'sn-pin-btn';
  btn.setAttribute(PIN_ATTR, 'true');
  btn.textContent = '📌';
  updateButtonState(btn, blockEl, messageId, blockIndex);

  // 버튼 클릭 시 블록 안 드래그 선택이 풀리지 않게 mousedown에서 선택 보존
  let capturedSelection = '';
  btn.addEventListener('mousedown', (e) => {
    capturedSelection = getSelectedTextInside(blockEl);
    if (capturedSelection) {
      e.preventDefault();
    }
  });

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const selText = capturedSelection || getSelectedTextInside(blockEl);
    capturedSelection = '';
    const latestMsgId = btn.dataset.snMsgId || null;
    const latestBlockIndex = Number.parseInt(btn.dataset.snBlockIndex || '0', 10) || 0;
    openTagPopover(btn, blockEl, selText, {
      messageId: latestMsgId,
      blockIndex: latestBlockIndex,
    });
  });

  blockEl.appendChild(btn);
}

function decorateMessage(messageEl) {
  const messageId = getMessageId(messageEl);
  const blocks = getMessageBlocks(messageEl);

  // 응답 스트리밍 중 1개 블록 → 여러 블록으로 늘어났을 때 바깥 메시지에 남아 있던 핀 버튼 정리
  if (blocks.length > 1 || (blocks.length === 1 && blocks[0] !== messageEl)) {
    const strayBtn = messageEl.querySelector(`:scope > .sn-pin-btn[${PIN_ATTR}]`);
    if (strayBtn) {
      strayBtn.remove();
      messageEl.removeAttribute('data-sn-has-pin');
    }
  }

  blocks.forEach((blockEl, blockIndex) => {
    decorateBlock(blockEl, messageId, blockIndex);
  });
}

function scanMessagesAndTitle() {
  scanScheduled = false;
  for (const messageEl of getMessageElements()) {
    decorateMessage(messageEl);
  }
  reportRoomTitleIfNeeded();
}

function scheduleScan() {
  if (scanScheduled) return;
  scanScheduled = true;
  requestAnimationFrame(scanMessagesAndTitle);
}

// ============================================================================
// 이벤트 · 메시지 수신
// ============================================================================

document.addEventListener('click', (e) => {
  if (!activePopover) return;
  if (activePopover.contains(e.target)) return;
  if (highlightedMessageEl && highlightedMessageEl.contains(e.target)) return;
  if (e.target.closest?.('.sn-pin-btn')) return;
  closePopover();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && activePopover) {
    closePopover();
  }
});

try {
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || typeof msg.type !== 'string') return false;

    if (msg.type === 'ROOM_CHANGED') {
      applyRoomId(msg.roomId).catch((err) => {
        if (!isContextInvalidatedError(err)) {
          console.error('[이야기 노트] 방 변경 반영 실패', err);
        }
      });
      return false;
    }

    if (msg.type === 'FILL_INPUT') {
      try {
        // 입력칸도 대화 목록도 없는 보조 iframe이면 응답하지 않아 실제 대화 프레임의 응답이 채택되게 한다.
        const hasInput = Boolean(getComposerInput());
        if (!hasInput && !getChatLog()) return false;

        // 입력칸에 채우기만 한다. 보내기 버튼은 절대 누르지 않는다.
        const result = fillComposerInput(msg.text);
        sendResponse(result);
      } catch (err) {
        if (isContextInvalidatedError(err)) {
          showToast('확장 프로그램이 업데이트됐어요. 페이지를 새로고침해 주세요', 3000);
        } else {
          console.error('[이야기 노트] 입력칸 채우기 실패', err);
          showToast('입력칸에 채우지 못했어요', 2500);
        }
        try {
          sendResponse({ ok: false, reason: 'ERROR' });
        } catch {
          // 응답 채널이 이미 닫힌 경우 무시
        }
      }
      return false;
    }

    return false;
  });
} catch (err) {
  if (!isContextInvalidatedError(err)) {
    console.error('[이야기 노트] 메시지 리스너 등록 실패', err);
  }
}

try {
  onStorageChanged((changes) => {
    try {
      if (!currentRoomId) return;
      if (changes[roomKey(currentRoomId)]) {
        refreshPinnedSet().catch((err) => {
          if (!isContextInvalidatedError(err)) {
            console.error('[이야기 노트] 저장소 변경 반영 실패', err);
          }
        });
      }
    } catch (err) {
      if (!isContextInvalidatedError(err)) {
        console.error('[이야기 노트] 저장소 변경 처리 실패', err);
      }
    }
  });
} catch (err) {
  if (!isContextInvalidatedError(err)) {
    console.error('[이야기 노트] 저장소 리스너 등록 실패', err);
  }
}

// ============================================================================
// 초기화
// ============================================================================

function init() {
  injectStyles();
  fetchCurrentRoom();
  scanMessagesAndTitle();

  const observer = new MutationObserver(() => {
    scheduleScan();
  });

  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }
}

init();
