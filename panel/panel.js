/* 이야기 노트 사이드 패널 스크립트 (2단계: chrome.storage.local + 메시지 실제 연결)
 * - 프레임워크·빌드·외부 네트워크 요청 없음
 * - 자동 전송 금지 (입력칸 채우기까지만)
 * - 약속: docs/api.md 1~5장
 */

import { buildRecap, DEFAULT_MAX_CHARS } from '../src/recap.js';
import { getHints, FIXED_TIPS, countChars } from '../src/guide.js';
import {
  DEFAULT_SETTINGS,
  VALID_TAGS,
  roomKey,
  getRoomData,
  addNote,
  updateNote,
  deleteNote,
  reorderNotes as persistReorderNotes,
  setNotesSelected,
  getSettings,
  saveSettings as persistSettings,
  onStorageChanged,
} from '../src/storage.js';

// ============================================================================
// 상수 및 상태
// ============================================================================

const TAGS = VALID_TAGS;
const TAB_TAGS = ['전체', ...TAGS];

function clampMaxChars(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_MAX_CHARS;
  return Math.min(1000, Math.max(100, Math.round(num)));
}

const state = {
  activeTabId: null,
  roomId: null,
  roomTitle: null,
  notes: [],
  activeTag: '전체',
  activeSpeaker: null, // 인물 탭에서 특정 캐릭터 필터 시 사용
  newNoteTag: '사건', // plan.md 4장 1번 기본값: 사건
  addFormOpen: false,
  editingNoteId: null,
  editDraft: null, // 수정 중인 노트 임시 보관 (체크박스·외부 핀 저장 시 편집 유실 방지)
  expandedQuoteIds: new Set(), // "원문 보기"가 펼쳐진 노트 id 목록
  confirmDeleteId: null,
  draggingNoteId: null,
  onboardingVisible: true,
  guideCollapsed: false,
  lastHintsCount: 0,
  recapInitialText: '',
  settings: { ...DEFAULT_SETTINGS },
  toastTimer: null,
};

// ============================================================================
// DOM 참조
// ============================================================================

const els = {
  roomTitle: document.getElementById('room-title'),
  noteCountBadge: document.getElementById('note-count-badge'),
  btnToggleAdd: document.getElementById('btn-toggle-add'),
  btnOpenOnboarding: document.getElementById('btn-open-onboarding'),
  btnOpenSettings: document.getElementById('btn-open-settings'),
  tagTabs: document.getElementById('tag-tabs'),

  onboardingCard: document.getElementById('onboarding-card'),
  btnCloseOnboarding: document.getElementById('btn-close-onboarding'),
  btnDismissOnboarding: document.getElementById('btn-dismiss-onboarding'),

  addNotePanel: document.getElementById('add-note-panel'),
  addNoteForm: document.getElementById('add-note-form'),
  newNoteText: document.getElementById('new-note-text'),
  newNoteTags: document.getElementById('new-note-tags'),
  newNoteSpeaker: document.getElementById('new-note-speaker'),
  btnCancelAddX: document.getElementById('btn-cancel-add-x'),
  btnCancelAdd: document.getElementById('btn-cancel-add'),

  selectionSummary: document.getElementById('selection-summary'),
  btnSelectAll: document.getElementById('btn-select-all'),
  btnClearSelection: document.getElementById('btn-clear-selection'),
  btnInlineAdd: document.getElementById('btn-inline-add'),

  characterStrip: document.getElementById('character-strip'),
  noteList: document.getElementById('note-list'),
  emptyState: document.getElementById('empty-state'),
  emptyStateMessage: document.getElementById('empty-state-message'),
  btnEmptyAdd: document.getElementById('btn-empty-add'),

  btnOpenRecap: document.getElementById('btn-open-recap'),

  recapBackdrop: document.getElementById('recap-backdrop'),
  recapSelectedPill: document.getElementById('recap-selected-pill'),
  btnResetRecap: document.getElementById('btn-reset-recap'),
  btnCloseRecap: document.getElementById('btn-close-recap'),
  recapTextarea: document.getElementById('recap-textarea'),
  recapCharCount: document.getElementById('recap-char-count'),
  recapHints: document.getElementById('recap-hints'),
  guideCard: document.getElementById('guide-card'),
  guideHead: document.getElementById('guide-head'),
  btnToggleGuide: document.getElementById('btn-toggle-guide'),
  guideBody: document.getElementById('guide-body'),
  guideList: document.getElementById('guide-list'),
  btnHideGuide: document.getElementById('btn-hide-guide'),
  guideRestoreWrap: document.getElementById('guide-restore-wrap'),
  btnRestoreGuide: document.getElementById('btn-restore-guide'),
  recapDiscardConfirm: document.getElementById('recap-discard-confirm'),
  btnKeepRecap: document.getElementById('btn-keep-recap'),
  btnConfirmCloseRecap: document.getElementById('btn-confirm-close-recap'),
  btnCopyRecap: document.getElementById('btn-copy-recap'),
  btnInsertRecap: document.getElementById('btn-insert-recap'),

  settingsBackdrop: document.getElementById('settings-backdrop'),
  btnCloseSettings: document.getElementById('btn-close-settings'),
  settingMaxChars: document.getElementById('setting-max-chars'),
  settingShowGuide: document.getElementById('setting-show-guide'),
  settingShowOnboarding: document.getElementById('setting-show-onboarding'),
  btnSaveSettings: document.getElementById('btn-save-settings'),

  toast: document.getElementById('toast'),
};

// ============================================================================
// 안전한 SVG 아이콘 생성 도우미 (innerHTML 미사용)
// ============================================================================

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvgIcon(shapes, viewBox = '0 0 24 24') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('aria-hidden', 'true');
  for (const shape of shapes) {
    const node = document.createElementNS(SVG_NS, shape.tag);
    for (const [k, v] of Object.entries(shape.attrs)) {
      node.setAttribute(k, v);
    }
    svg.appendChild(node);
  }
  return svg;
}

const ICONS = {
  grip: () =>
    createSvgIcon([
      { tag: 'circle', attrs: { cx: '9', cy: '6', r: '1.5', fill: 'currentColor' } },
      { tag: 'circle', attrs: { cx: '15', cy: '6', r: '1.5', fill: 'currentColor' } },
      { tag: 'circle', attrs: { cx: '9', cy: '12', r: '1.5', fill: 'currentColor' } },
      { tag: 'circle', attrs: { cx: '15', cy: '12', r: '1.5', fill: 'currentColor' } },
      { tag: 'circle', attrs: { cx: '9', cy: '18', r: '1.5', fill: 'currentColor' } },
      { tag: 'circle', attrs: { cx: '15', cy: '18', r: '1.5', fill: 'currentColor' } },
    ]),
  edit: () =>
    createSvgIcon([
      {
        tag: 'path',
        attrs: {
          d: 'M12 20h9M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5Z',
          stroke: 'currentColor',
          'stroke-width': '1.8',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          fill: 'none',
        },
      },
    ]),
  trash: () =>
    createSvgIcon([
      {
        tag: 'path',
        attrs: {
          d: 'M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0v13a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6h12Z',
          stroke: 'currentColor',
          'stroke-width': '1.8',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          fill: 'none',
        },
      },
    ]),
  warn: () =>
    createSvgIcon([
      {
        tag: 'path',
        attrs: {
          d: 'M10.3 3.9 1.8 18.5A2 2 0 0 0 3.5 21.5h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0ZM12 9v4',
          stroke: 'currentColor',
          'stroke-width': '1.8',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          fill: 'none',
        },
      },
      { tag: 'circle', attrs: { cx: '12', cy: '17', r: '1', fill: 'currentColor' } },
    ]),
  check: () =>
    createSvgIcon([
      {
        tag: 'circle',
        attrs: {
          cx: '12',
          cy: '12',
          r: '9',
          stroke: 'currentColor',
          'stroke-width': '1.8',
          fill: 'none',
        },
      },
      {
        tag: 'path',
        attrs: {
          d: 'm8.5 12.5 2.3 2.3 4.7-5.3',
          stroke: 'currentColor',
          'stroke-width': '1.8',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          fill: 'none',
        },
      },
    ]),
  chevronUp: () =>
    createSvgIcon([
      {
        tag: 'path',
        attrs: {
          d: 'M6 15l6-6 6 6',
          stroke: 'currentColor',
          'stroke-width': '2',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          fill: 'none',
        },
      },
    ]),
  chevronDown: () =>
    createSvgIcon([
      {
        tag: 'path',
        attrs: {
          d: 'M6 9l6 6 6-6',
          stroke: 'currentColor',
          'stroke-width': '2',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          fill: 'none',
        },
      },
    ]),
};

// ============================================================================
// 유틸리티 & 확장 통신
// ============================================================================

function showToast(message) {
  if (state.toastTimer) {
    clearTimeout(state.toastTimer);
  }
  els.toast.textContent = message;
  els.toast.hidden = false;
  // docs/design-notes.md 기준: 1.5초 표시
  state.toastTimer = setTimeout(() => {
    els.toast.hidden = true;
    state.toastTimer = null;
  }, 1500);
}

function getVisibleNotes() {
  let list =
    state.activeTag === '전체'
      ? state.notes
      : state.notes.filter((note) => note.tag === state.activeTag);
  if (state.activeTag === '인물' && state.activeSpeaker) {
    list = list.filter((note) => note.speaker === state.activeSpeaker);
  }
  return list;
}

/** 같은 방 노트에 저장된 화자별 아바타 주소 매핑 (직접 메모에도 같은 화자 얼굴 재사용) */
function buildSpeakerAvatarMap() {
  const map = new Map();
  for (const note of state.notes) {
    if (
      note.speaker &&
      typeof note.speakerAvatar === 'string' &&
      /^https?:\/\//i.test(note.speakerAvatar) &&
      !map.has(note.speaker)
    ) {
      map.set(note.speaker, note.speakerAvatar);
    }
  }
  return map;
}

/** 28px 원형 아바타 요소 생성 (이미지 실패·없음이면 화자 이름 첫 글자 원형) */
function createAvatarElement(speaker, avatarUrl) {
  const wrap = document.createElement('span');
  wrap.className = 'sn-avatar';

  const trimmedName = typeof speaker === 'string' ? speaker.trim() : '';
  const initial = trimmedName ? [...trimmedName][0] : '?';
  const showFallback = () => {
    wrap.textContent = initial;
    if (trimmedName) wrap.title = trimmedName;
  };

  if (typeof avatarUrl === 'string' && /^https?:\/\//i.test(avatarUrl)) {
    const img = document.createElement('img');
    img.className = 'sn-avatar-img';
    img.src = avatarUrl;
    img.alt = trimmedName ? `${trimmedName} 프로필` : '화자 프로필';
    img.referrerPolicy = 'no-referrer';
    img.loading = 'lazy';
    img.addEventListener('error', () => {
      img.remove();
      showFallback();
    });
    wrap.appendChild(img);
    if (trimmedName) wrap.title = trimmedName;
  } else {
    showFallback();
  }

  return wrap;
}

function getSelectedNotes() {
  return state.notes.filter((note) => note.selected);
}

function countByTag(tag) {
  if (tag === '전체') return state.notes.length;
  return state.notes.filter((note) => note.tag === tag).length;
}

async function queryActiveTabId() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab?.id ?? null;
  } catch {
    return null;
  }
}

async function loadRoomFromBackground(tabId) {
  if (!Number.isInteger(tabId)) {
    await applyActiveRoom({ tabId: null, roomId: null, roomTitle: null });
    return;
  }
  try {
    const info = await chrome.runtime.sendMessage({ type: 'GET_ROOM', tabId });
    await applyActiveRoom({
      tabId,
      roomId: info?.roomId ?? null,
      roomTitle: info?.roomTitle ?? null,
    });
  } catch {
    await applyActiveRoom({ tabId, roomId: null, roomTitle: null });
  }
}

async function applyActiveRoom({ tabId, roomId, roomTitle }) {
  const prevRoomId = state.roomId;
  state.activeTabId = tabId ?? state.activeTabId;
  state.roomId = roomId ?? null;

  if (prevRoomId !== state.roomId) {
    state.activeTag = '전체';
    state.activeSpeaker = null;
    clearEditingNote();
    state.expandedQuoteIds.clear();
    state.confirmDeleteId = null;
    state.addFormOpen = false;
    closeRecapSheetImmediate();
  }

  if (!state.roomId) {
    state.roomTitle = null;
    state.notes = [];
    renderAll();
    return;
  }

  const stored = await getRoomData(state.roomId);
  state.notes = stored.notes;
  state.roomTitle = roomTitle || stored.roomTitle || 'zeta 대화방';
  renderAll();
}

// ============================================================================
// 렌더링
// ============================================================================

function startEditingNote(note) {
  state.editingNoteId = note.id;
  state.editDraft = {
    noteId: note.id,
    text: note.text,
    tag: note.tag,
    speaker: note.speaker || '',
    focusedField: 'text',
    selStart: note.text.length,
    selEnd: note.text.length,
    shouldRestoreFocus: true,
  };
}

function clearEditingNote() {
  state.editingNoteId = null;
  state.editDraft = null;
}

function renderFixedTips() {
  els.guideList.textContent = '';
  for (const tip of FIXED_TIPS) {
    const li = document.createElement('li');
    li.textContent = tip;
    els.guideList.appendChild(li);
  }
}

function renderAll() {
  renderHeader();
  renderTagTabs();
  renderOnboarding();
  renderAddForm();
  renderNoteList();
  renderFooter();
}

function renderHeader() {
  const hasRoom = Boolean(state.roomId);
  els.roomTitle.textContent = hasRoom
    ? state.roomTitle || 'zeta 대화방'
    : '대화방을 열어 주세요';
  els.noteCountBadge.textContent = `노트 ${state.notes.length}개`;
  els.btnToggleAdd.disabled = !hasRoom;
  els.btnToggleAdd.setAttribute('aria-expanded', String(state.addFormOpen));
  els.btnInlineAdd.disabled = !hasRoom;
}

function renderTagTabs() {
  els.tagTabs.textContent = '';
  for (const tag of TAB_TAGS) {
    const count = countByTag(tag);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sn-chip';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(state.activeTag === tag));
    btn.dataset.tag = tag;

    const labelSpan = document.createElement('span');
    labelSpan.textContent = tag;
    btn.appendChild(labelSpan);

    const countSpan = document.createElement('span');
    countSpan.className = 'sn-chip-count';
    countSpan.textContent = String(count);
    btn.appendChild(countSpan);

    btn.addEventListener('click', () => {
      state.activeTag = tag;
      if (tag !== '인물') state.activeSpeaker = null;
      renderTagTabs();
      renderNoteList();
    });

    els.tagTabs.appendChild(btn);
  }
}

function renderOnboarding() {
  els.onboardingCard.hidden = !state.onboardingVisible;
}

function renderTagPicker(container, selectedTag, onSelect) {
  container.textContent = '';
  for (const tag of TAGS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sn-chip';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(selectedTag === tag));
    btn.textContent = tag;
    btn.addEventListener('click', () => onSelect(tag));
    container.appendChild(btn);
  }
}

function renderAddForm() {
  els.addNotePanel.hidden = !state.addFormOpen || !state.roomId;
  if (els.addNotePanel.hidden) return;

  renderTagPicker(els.newNoteTags, state.newNoteTag, (tag) => {
    state.newNoteTag = tag;
    renderAddForm();
  });
}

function renderCharacterStrip(avatarMap) {
  els.characterStrip.textContent = '';

  if (!state.roomId || state.activeTag !== '인물') {
    els.characterStrip.hidden = true;
    return;
  }

  // 인물 태그 노트에 등장하는 화자 목록과 건수 집계
  const counts = new Map();
  for (const note of state.notes) {
    if (note.tag !== '인물' || !note.speaker) continue;
    counts.set(note.speaker, (counts.get(note.speaker) || 0) + 1);
  }

  if (counts.size === 0) {
    state.activeSpeaker = null;
    els.characterStrip.hidden = true;
    return;
  }

  if (state.activeSpeaker && !counts.has(state.activeSpeaker)) {
    state.activeSpeaker = null;
  }

  els.characterStrip.hidden = false;

  for (const [speaker, count] of counts.entries()) {
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'sn-character-pill';
    const isActive = state.activeSpeaker === speaker;
    pill.setAttribute('aria-pressed', String(isActive));
    pill.title = isActive ? `${speaker} 필터 해제` : `${speaker} 노트만 보기`;

    pill.appendChild(createAvatarElement(speaker, avatarMap.get(speaker) || null));

    const nameSpan = document.createElement('span');
    nameSpan.textContent = speaker;
    pill.appendChild(nameSpan);

    const countSpan = document.createElement('span');
    countSpan.className = 'sn-character-pill-count';
    countSpan.textContent = String(count);
    pill.appendChild(countSpan);

    pill.addEventListener('click', () => {
      state.activeSpeaker = state.activeSpeaker === speaker ? null : speaker;
      renderNoteList();
    });

    els.characterStrip.appendChild(pill);
  }
}

function renderNoteList() {
  const hasRoom = Boolean(state.roomId);
  const avatarMap = buildSpeakerAvatarMap();
  renderCharacterStrip(avatarMap);

  const visible = getVisibleNotes();
  const selectedTotal = getSelectedNotes().length;
  els.selectionSummary.textContent = `${selectedTotal}개 선택됨`;

  els.noteList.textContent = '';

  if (!hasRoom) {
    els.emptyState.hidden = false;
    els.emptyStateMessage.textContent = 'zeta 대화방을 열어 주세요.';
    els.btnEmptyAdd.hidden = true;
    return;
  }

  els.btnEmptyAdd.hidden = false;

  if (visible.length === 0) {
    els.emptyState.hidden = false;
    els.emptyStateMessage.textContent =
      state.activeTag === '전체'
        ? '아직 저장된 노트가 없어요.'
        : `'${state.activeTag}' 태그에 저장된 노트가 없어요.`;
    return;
  }

  els.emptyState.hidden = true;

  for (const note of visible) {
    const card = createNoteCardElement(note, avatarMap);
    els.noteList.appendChild(card);
  }
}

function createNoteCardElement(note, avatarMap = new Map()) {
  const isEditing = state.editingNoteId === note.id;
  const isConfirmingDelete = state.confirmDeleteId === note.id;

  const li = document.createElement('li');
  li.className = 'sn-note-card';
  if (note.selected) li.classList.add('is-selected');
  li.dataset.noteId = note.id;
  li.draggable = !isEditing;

  // 드래그 앤 드롭 순서 변경 이벤트
  li.addEventListener('dragstart', (e) => {
    if (isEditing) {
      e.preventDefault();
      return;
    }
    state.draggingNoteId = note.id;
    li.classList.add('is-dragging');
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', note.id);
    }
  });

  li.addEventListener('dragend', () => {
    state.draggingNoteId = null;
    li.classList.remove('is-dragging');
    clearDragOverClasses();
  });

  li.addEventListener('dragover', (e) => {
    if (!state.draggingNoteId || state.draggingNoteId === note.id) return;
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }
    clearDragOverClasses();
    const rect = li.getBoundingClientRect();
    const isTopHalf = e.clientY < rect.top + rect.height / 2;
    li.classList.add(isTopHalf ? 'is-drag-over-top' : 'is-drag-over-bottom');
  });

  li.addEventListener('dragleave', () => {
    li.classList.remove('is-drag-over-top', 'is-drag-over-bottom');
  });

  li.addEventListener('drop', async (e) => {
    e.preventDefault();
    const sourceId = state.draggingNoteId;
    if (!sourceId || sourceId === note.id || !state.roomId) return;

    const rect = li.getBoundingClientRect();
    const insertBefore = e.clientY < rect.top + rect.height / 2;
    clearDragOverClasses();
    await persistReorderNotes(state.roomId, sourceId, note.id, insertBefore);
    showToast('노트 순서를 바꿨어요');
  });

  // 카드 상단 행: 드래그 핸들 · 체크박스 · 태그/화자/출처 · 수정/삭제 아이콘
  const topRow = document.createElement('div');
  topRow.className = 'sn-note-top';

  const dragHandle = document.createElement('span');
  dragHandle.className = 'sn-drag-handle';
  dragHandle.setAttribute('role', 'button');
  dragHandle.tabIndex = 0;
  dragHandle.title = '드래그하거나 위·아래 방향키로 순서 변경';
  dragHandle.setAttribute('aria-label', '노트 순서 변경 (드래그 또는 위·아래 방향키)');
  dragHandle.appendChild(ICONS.grip());
  dragHandle.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      moveNoteByStep(note.id, e.key === 'ArrowUp' ? -1 : 1);
    }
  });
  topRow.appendChild(dragHandle);

  const checkLabel = document.createElement('label');
  checkLabel.className = 'sn-checkbox-label';
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.className = 'sn-checkbox';
  checkbox.checked = Boolean(note.selected);
  checkbox.title = '기억 상기에 포함';
  checkbox.setAttribute('aria-label', '기억 상기에 포함');
  checkbox.addEventListener('change', async () => {
    if (!state.roomId) return;
    note.selected = checkbox.checked;
    renderNoteList();
    renderFooter();
    await updateNote(state.roomId, note.id, { selected: checkbox.checked });
  });
  checkLabel.appendChild(checkbox);
  topRow.appendChild(checkLabel);

  const meta = document.createElement('div');
  meta.className = 'sn-note-meta';

  if (note.speaker || note.speakerAvatar) {
    const avatarUrl =
      note.speakerAvatar || (note.speaker ? avatarMap.get(note.speaker) : null) || null;
    meta.appendChild(createAvatarElement(note.speaker, avatarUrl));
  }

  const tagBadge = document.createElement('span');
  tagBadge.className = 'sn-tag-badge';
  tagBadge.textContent = note.tag;
  meta.appendChild(tagBadge);

  if (note.speaker) {
    const speakerSpan = document.createElement('span');
    speakerSpan.className = 'sn-speaker-label';
    speakerSpan.textContent = note.speaker;
    speakerSpan.title = `화자: ${note.speaker}`;
    meta.appendChild(speakerSpan);
  }

  const sourceSpan = document.createElement('span');
  sourceSpan.className = 'sn-source-badge';
  sourceSpan.textContent = note.source === 'pin' ? '📌' : '✏️';
  sourceSpan.title =
    note.source === 'pin' ? '대화 말풍선에서 핀으로 저장됨' : '패널에서 직접 작성한 메모';
  meta.appendChild(sourceSpan);

  topRow.appendChild(meta);

  const actions = document.createElement('div');
  actions.className = 'sn-note-actions';

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'sn-icon-btn sn-icon-btn-sm';
  editBtn.title = '노트 수정';
  editBtn.setAttribute('aria-label', '노트 수정');
  editBtn.appendChild(ICONS.edit());
  editBtn.addEventListener('click', () => {
    state.confirmDeleteId = null;
    if (isEditing) {
      clearEditingNote();
    } else {
      startEditingNote(note);
    }
    renderNoteList();
  });
  actions.appendChild(editBtn);

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'sn-icon-btn sn-icon-btn-sm sn-icon-btn-danger';
  deleteBtn.title = '노트 삭제';
  deleteBtn.setAttribute('aria-label', '노트 삭제');
  deleteBtn.appendChild(ICONS.trash());
  deleteBtn.addEventListener('click', () => {
    clearEditingNote();
    state.confirmDeleteId = isConfirmingDelete ? null : note.id;
    renderNoteList();
  });
  actions.appendChild(deleteBtn);

  topRow.appendChild(actions);
  li.appendChild(topRow);

  // 인라인 수정 모드 vs 본문 보기 모드
  if (isEditing) {
    li.appendChild(createInlineEditForm(note));
  } else {
    const textP = document.createElement('p');
    textP.className = 'sn-note-text';
    textP.textContent = note.text;
    li.appendChild(textP);

    if (typeof note.quote === 'string' && note.quote.trim()) {
      const quoteWrap = document.createElement('div');
      quoteWrap.className = 'sn-quote-wrap';

      const isOpen = state.expandedQuoteIds.has(note.id);
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'sn-quote-toggle';
      toggleBtn.setAttribute('aria-expanded', String(isOpen));
      toggleBtn.textContent = isOpen ? '원문 접기 ▴' : '원문 보기 ▾';
      toggleBtn.addEventListener('click', () => {
        if (state.expandedQuoteIds.has(note.id)) {
          state.expandedQuoteIds.delete(note.id);
        } else {
          state.expandedQuoteIds.add(note.id);
        }
        renderNoteList();
      });
      quoteWrap.appendChild(toggleBtn);

      if (isOpen) {
        const quoteBox = document.createElement('blockquote');
        quoteBox.className = 'sn-quote-box';
        quoteBox.textContent = note.quote;
        quoteWrap.appendChild(quoteBox);
      }

      li.appendChild(quoteWrap);
    }
  }

  // 인라인 삭제 확인 바
  if (isConfirmingDelete) {
    const confirmBar = document.createElement('div');
    confirmBar.className = 'sn-delete-confirm';

    const msg = document.createElement('span');
    msg.className = 'sn-delete-confirm-msg';
    msg.textContent = '이 노트를 삭제할까요?';
    confirmBar.appendChild(msg);

    const btnWrap = document.createElement('div');
    btnWrap.className = 'sn-delete-confirm-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'sn-btn sn-btn-secondary';
    cancelBtn.textContent = '취소';
    cancelBtn.addEventListener('click', () => {
      state.confirmDeleteId = null;
      renderNoteList();
    });

    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'sn-btn sn-btn-danger-sm';
    okBtn.textContent = '삭제';
    okBtn.addEventListener('click', async () => {
      if (!state.roomId) return;
      state.confirmDeleteId = null;
      await deleteNote(state.roomId, note.id);
      showToast('노트를 삭제했어요');
    });

    btnWrap.appendChild(cancelBtn);
    btnWrap.appendChild(okBtn);
    confirmBar.appendChild(btnWrap);
    li.appendChild(confirmBar);
  }

  return li;
}

function createInlineEditForm(note) {
  if (!state.editDraft || state.editDraft.noteId !== note.id) {
    startEditingNote(note);
  }
  const draft = state.editDraft;

  const form = document.createElement('form');
  form.className = 'sn-edit-box';

  const textarea = document.createElement('textarea');
  textarea.className = 'sn-textarea';
  textarea.rows = 3;
  textarea.value = draft.text;
  textarea.setAttribute('aria-label', '노트 내용 수정');
  const syncTextSelection = () => {
    draft.text = textarea.value;
    draft.focusedField = 'text';
    draft.selStart = textarea.selectionStart ?? textarea.value.length;
    draft.selEnd = textarea.selectionEnd ?? textarea.value.length;
  };
  textarea.addEventListener('input', syncTextSelection);
  textarea.addEventListener('focus', syncTextSelection);
  textarea.addEventListener('keyup', syncTextSelection);
  textarea.addEventListener('click', syncTextSelection);
  form.appendChild(textarea);

  const tagPicker = document.createElement('div');
  tagPicker.className = 'sn-tag-picker';
  tagPicker.setAttribute('role', 'radiogroup');
  tagPicker.setAttribute('aria-label', '노트 태그 변경');

  const rerenderPicker = () => {
    renderTagPicker(tagPicker, draft.tag, (tag) => {
      draft.tag = tag;
      draft.focusedField = null;
      rerenderPicker();
    });
  };
  rerenderPicker();
  form.appendChild(tagPicker);

  const speakerInput = document.createElement('input');
  speakerInput.type = 'text';
  speakerInput.className = 'sn-input';
  speakerInput.maxLength = 30;
  speakerInput.value = draft.speaker;
  speakerInput.placeholder = '화자 (선택, 비워 두면 표시 안 함)';
  speakerInput.setAttribute('aria-label', '화자 수정');
  const syncSpeakerSelection = () => {
    draft.speaker = speakerInput.value;
    draft.focusedField = 'speaker';
    draft.selStart = speakerInput.selectionStart ?? speakerInput.value.length;
    draft.selEnd = speakerInput.selectionEnd ?? speakerInput.value.length;
  };
  speakerInput.addEventListener('input', syncSpeakerSelection);
  speakerInput.addEventListener('focus', syncSpeakerSelection);
  speakerInput.addEventListener('keyup', syncSpeakerSelection);
  speakerInput.addEventListener('click', syncSpeakerSelection);
  form.appendChild(speakerInput);

  const actions = document.createElement('div');
  actions.className = 'sn-form-actions';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'sn-btn sn-btn-secondary';
  cancelBtn.textContent = '취소';
  cancelBtn.addEventListener('click', () => {
    clearEditingNote();
    renderNoteList();
  });

  const saveBtn = document.createElement('button');
  saveBtn.type = 'submit';
  saveBtn.className = 'sn-btn sn-btn-accent-sm';
  saveBtn.textContent = '저장';

  actions.appendChild(cancelBtn);
  actions.appendChild(saveBtn);
  form.appendChild(actions);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.roomId) return;
    const trimmed = textarea.value.trim();
    if (!trimmed) {
      showToast('내용을 입력해 주세요');
      textarea.focus();
      return;
    }
    const spk = speakerInput.value.trim();
    const nextTag = draft.tag;
    clearEditingNote();
    await updateNote(state.roomId, note.id, {
      text: trimmed,
      tag: nextTag,
      speaker: spk || null,
    });
    showToast('노트를 수정했어요');
  });

  textarea.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      form.requestSubmit();
    } else if (e.key === 'Escape') {
      clearEditingNote();
      renderNoteList();
    }
  });

  if (draft.shouldRestoreFocus) {
    const field = draft.focusedField;
    const start = draft.selStart;
    const end = draft.selEnd;
    draft.shouldRestoreFocus = false;
    queueMicrotask(() => {
      const target = field === 'speaker' ? speakerInput : field === 'text' ? textarea : null;
      if (!target) return;
      target.focus();
      if (typeof target.setSelectionRange === 'function') {
        target.setSelectionRange(start, end);
      }
    });
  }

  return form;
}

function clearDragOverClasses() {
  for (const el of els.noteList.querySelectorAll('.sn-note-card')) {
    el.classList.remove('is-drag-over-top', 'is-drag-over-bottom');
  }
}

async function moveNoteByStep(noteId, delta) {
  if (!state.roomId) return;
  const visible = getVisibleNotes();
  const visIdx = visible.findIndex((n) => n.id === noteId);
  const nextVisIdx = visIdx + delta;
  if (visIdx === -1 || nextVisIdx < 0 || nextVisIdx >= visible.length) return;

  const targetId = visible[nextVisIdx].id;
  await persistReorderNotes(state.roomId, noteId, targetId, delta < 0);

  queueMicrotask(() => {
    const movedHandle = els.noteList.querySelector(
      `[data-note-id="${noteId}"] .sn-drag-handle`
    );
    if (movedHandle) movedHandle.focus();
  });
}

function renderFooter() {
  const selectedCount = getSelectedNotes().length;
  const disabled = !state.roomId || selectedCount === 0;
  els.btnOpenRecap.textContent = `기억 상기 (${selectedCount}개 선택)`;
  els.btnOpenRecap.disabled = disabled;
  els.btnOpenRecap.title = !state.roomId
    ? 'zeta 대화방에서 사용할 수 있어요'
    : selectedCount === 0
      ? '다시 넣을 노트를 1개 이상 선택해 주세요'
      : '선택한 노트로 기억 상기 문장 미리보기';
}

// ============================================================================
// 기억 상기 미리보기 시트 + 가이드 카드
// ============================================================================

function openRecapSheet() {
  const selected = getSelectedNotes();
  if (selected.length === 0) {
    showToast('다시 넣을 노트를 먼저 선택해 주세요');
    return;
  }

  const maxChars = state.settings.recapMaxChars;
  const result = buildRecap(selected, { maxChars });

  state.recapInitialText = result.text;
  els.recapSelectedPill.textContent = `${selected.length}개 선택`;
  els.recapTextarea.value = result.text;
  els.recapDiscardConfirm.hidden = true;
  els.recapBackdrop.hidden = false;

  renderGuideVisibility();
  updateRecapMetaAndHints();
  els.recapTextarea.focus();
}

function isRecapDirty() {
  return els.recapTextarea.value !== state.recapInitialText;
}

function requestCloseRecapSheet() {
  if (isRecapDirty() && els.recapDiscardConfirm.hidden) {
    els.recapDiscardConfirm.hidden = false;
    return;
  }
  closeRecapSheetImmediate();
}

function closeRecapSheetImmediate() {
  els.recapDiscardConfirm.hidden = true;
  els.recapBackdrop.hidden = true;
}

function renderGuideVisibility() {
  const hideTips = state.settings.hideGuide;
  const hasActiveHints = state.lastHintsCount > 0;

  els.guideHead.hidden = hideTips;
  els.guideBody.hidden = hideTips || state.guideCollapsed;
  // 고정 팁을 숨겼더라도 규칙 힌트(QUOTE_LIKE 등)가 있으면 가이드 카드를 표시
  els.guideCard.hidden = hideTips && !hasActiveHints;
  els.guideRestoreWrap.hidden = !hideTips;

  if (!hideTips) {
    els.btnToggleGuide.setAttribute('aria-expanded', String(!state.guideCollapsed));
    const label = state.guideCollapsed ? '가이드 팁 펼치기' : '가이드 팁 접기';
    els.btnToggleGuide.title = label;
    els.btnToggleGuide.setAttribute('aria-label', label);
    els.btnToggleGuide.textContent = '';
    els.btnToggleGuide.appendChild(
      state.guideCollapsed ? ICONS.chevronDown() : ICONS.chevronUp()
    );
  }
}

function updateRecapMetaAndHints() {
  const text = els.recapTextarea.value;
  const maxChars = state.settings.recapMaxChars;
  const selectedNotes = getSelectedNotes();
  const noteCount = selectedNotes.length;
  const charCount = countChars(text);
  const isOver = charCount > maxChars;

  els.recapCharCount.textContent = `${charCount} / ${maxChars}자`;
  els.recapCharCount.classList.toggle('is-over', isOver);
  els.recapTextarea.classList.toggle('is-over', isOver);

  // 규칙 기반 힌트 계산 (docs/api.md 5장: noteCount, maxChars, notes → QUOTE_LIKE 노트별 검사)
  const hints = getHints(text, { noteCount, maxChars, notes: selectedNotes });
  renderHints(hints, text.trim().length > 0);
}

function renderHints(hints, hasText) {
  els.recapHints.textContent = '';
  const list = Array.isArray(hints) ? hints : [];
  state.lastHintsCount = hasText ? list.length : 0;
  renderGuideVisibility();

  if (!hasText) return;

  if (list.length === 0) {
    if (state.settings.hideGuide) return;
    const okRow = document.createElement('div');
    okRow.className = 'sn-hint-item';

    const iconSpan = document.createElement('span');
    iconSpan.className = 'sn-hint-icon is-ok';
    iconSpan.appendChild(ICONS.check());
    okRow.appendChild(iconSpan);

    const msgSpan = document.createElement('span');
    msgSpan.textContent = '문장이 깔끔해요. 확인한 뒤 입력칸에 넣어 보세요.';
    okRow.appendChild(msgSpan);

    els.recapHints.appendChild(okRow);
    return;
  }

  for (const hint of list) {
    const row = document.createElement('div');
    row.className =
      hint.code === 'QUOTE_LIKE' ? 'sn-hint-item is-quote' : 'sn-hint-item';

    const iconSpan = document.createElement('span');
    iconSpan.className =
      hint.code === 'TOO_LONG' ? 'sn-hint-icon is-danger' : 'sn-hint-icon';
    iconSpan.appendChild(ICONS.warn());
    row.appendChild(iconSpan);

    const body = document.createElement('div');
    if (hint.code === 'QUOTE_LIKE') {
      const tagSpan = document.createElement('span');
      tagSpan.className = 'sn-hint-tag';
      tagSpan.textContent = '대사 주의';
      body.appendChild(tagSpan);
    }

    const fallbackMsg =
      hint.code === 'QUOTE_LIKE'
        ? '대사 원문 대신 사실 한 줄로 바꿔 적어 보세요.'
        : '';
    body.appendChild(document.createTextNode(hint.message || fallbackMsg));

    if (hint.where) {
      const whereBadge = document.createElement('span');
      whereBadge.className = 'sn-hint-where';
      whereBadge.textContent = hint.where;
      body.appendChild(whereBadge);
    }

    row.appendChild(body);
    els.recapHints.appendChild(row);
  }
}

async function copyRecapToClipboard() {
  const text = els.recapTextarea.value.trim();
  if (!text) {
    showToast('복사할 내용이 없어요');
    return;
  }

  try {
    await navigator.clipboard.writeText(text);
    showToast('클립보드에 복사했어요');
  } catch {
    try {
      els.recapTextarea.select();
      const copied = document.execCommand('copy');
      showToast(
        copied
          ? '클립보드에 복사했어요'
          : '복사에 실패했어요. 직접 선택해 복사해 주세요'
      );
    } catch {
      showToast('복사에 실패했어요. 직접 선택해 복사해 주세요');
    }
  }
}

/**
 * zeta 입력칸에 미리보기 문장 채우기 (docs/api.md 4장 FILL_INPUT)
 * 절대 원칙: 입력칸 채우기까지만 하며, 자동으로 전송하지 않는다.
 */
async function insertRecapToZetaInput() {
  const text = els.recapTextarea.value.trim();
  if (!text) {
    showToast('입력칸에 넣을 문장이 비어 있어요');
    return;
  }

  const tabId = state.activeTabId ?? (await queryActiveTabId());
  if (!Number.isInteger(tabId)) {
    showToast('현재 대화방 탭을 찾지 못했어요');
    return;
  }

  try {
    const res = await chrome.tabs.sendMessage(tabId, {
      type: 'FILL_INPUT',
      text,
    });
    if (res?.ok) {
      state.recapInitialText = els.recapTextarea.value;
      closeRecapSheetImmediate();
      showToast(
        res.prepended
          ? '쓰던 글 앞에 기억 상기를 붙였어요. 확인 후 직접 보내세요.'
          : '입력칸에 채웠어요. 확인 후 직접 보내세요.'
      );
    } else if (res?.reason === 'NO_INPUT') {
      showToast('입력칸을 찾지 못했어요. 대화방에서 프로필을 선택했는지 확인해 주세요.');
    } else {
      showToast('입력칸에 채우지 못했어요. [복사]로 직접 붙여 넣어 보세요.');
    }
  } catch {
    showToast('대화방 화면과 연결되지 않았어요. 탭을 새로고침해 보세요.');
  }
}

// ============================================================================
// 설정 시트
// ============================================================================

function openSettingsSheet() {
  els.settingMaxChars.value = String(state.settings.recapMaxChars);
  els.settingShowGuide.checked = !state.settings.hideGuide;
  els.settingShowOnboarding.checked = state.onboardingVisible;
  els.settingsBackdrop.hidden = false;
}

function closeSettingsSheet() {
  els.settingsBackdrop.hidden = true;
}

// ============================================================================
// 이벤트 연결
// ============================================================================

function bindEvents() {
  const openAddForm = () => {
    if (!state.roomId) return;
    state.addFormOpen = true;
    state.newNoteTag = state.activeTag === '전체' ? '사건' : state.activeTag;
    renderHeader();
    renderAddForm();
    els.newNoteText.focus();
  };

  const closeAddForm = () => {
    state.addFormOpen = false;
    els.addNoteForm.reset();
    renderHeader();
    renderAddForm();
  };

  els.btnToggleAdd.addEventListener('click', () => {
    if (state.addFormOpen) closeAddForm();
    else openAddForm();
  });
  els.btnInlineAdd.addEventListener('click', openAddForm);
  els.btnEmptyAdd.addEventListener('click', openAddForm);
  els.btnCancelAdd.addEventListener('click', closeAddForm);
  els.btnCancelAddX.addEventListener('click', closeAddForm);

  els.addNoteForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.roomId) return;

    const text = els.newNoteText.value.trim();
    if (!text) {
      showToast('메모 내용을 입력해 주세요');
      els.newNoteText.focus();
      return;
    }

    const speaker = els.newNoteSpeaker.value.trim() || null;
    const tag = state.newNoteTag;
    const res = await addNote(
      state.roomId,
      {
        text,
        tag,
        speaker,
        source: 'manual',
        messageId: null,
        selected: false, // 직접 추가한 메모는 자동 선택하지 않음
      },
      { roomTitle: state.roomTitle }
    );

    if (res.added) {
      if (state.activeTag !== '전체' && state.activeTag !== tag) {
        state.activeTag = tag;
      }
      closeAddForm();
      showToast('노트에 추가했어요');
    }
  });

  // 처음 사용 3단계 안내
  els.btnOpenOnboarding.addEventListener('click', () => {
    state.onboardingVisible = !state.onboardingVisible;
    renderOnboarding();
  });

  els.btnCloseOnboarding.addEventListener('click', () => {
    state.onboardingVisible = false;
    renderOnboarding();
  });

  els.btnDismissOnboarding.addEventListener('click', async () => {
    state.onboardingVisible = false;
    state.settings = await persistSettings({ hideOnboarding: true });
    renderOnboarding();
    showToast('상단 ? 버튼으로 언제든 다시 볼 수 있어요');
  });

  // 전체 선택 / 선택 해제 (현재 보이는 태그 기준)
  els.btnSelectAll.addEventListener('click', async () => {
    if (!state.roomId) return;
    const ids = getVisibleNotes().map((n) => n.id);
    await setNotesSelected(state.roomId, ids, true);
  });

  els.btnClearSelection.addEventListener('click', async () => {
    if (!state.roomId) return;
    const ids = getVisibleNotes().map((n) => n.id);
    await setNotesSelected(state.roomId, ids, false);
  });

  // 기억 상기 시트
  els.btnOpenRecap.addEventListener('click', openRecapSheet);
  els.btnCloseRecap.addEventListener('click', requestCloseRecapSheet);
  els.recapBackdrop.addEventListener('click', (e) => {
    if (e.target === els.recapBackdrop) requestCloseRecapSheet();
  });
  els.btnKeepRecap.addEventListener('click', () => {
    els.recapDiscardConfirm.hidden = true;
    els.recapTextarea.focus();
  });
  els.btnConfirmCloseRecap.addEventListener('click', closeRecapSheetImmediate);

  els.btnResetRecap.addEventListener('click', () => {
    const selected = getSelectedNotes();
    const result = buildRecap(selected, {
      maxChars: state.settings.recapMaxChars,
    });
    state.recapInitialText = result.text;
    els.recapTextarea.value = result.text;
    els.recapDiscardConfirm.hidden = true;
    updateRecapMetaAndHints();
    showToast('선택한 노트로 문장을 다시 만들었어요');
  });

  els.recapTextarea.addEventListener('input', () => {
    if (!isRecapDirty()) els.recapDiscardConfirm.hidden = true;
    updateRecapMetaAndHints();
  });

  // 가이드 카드 접기 / 다시 보지 않기 / 다시 보기
  els.btnToggleGuide.addEventListener('click', () => {
    state.guideCollapsed = !state.guideCollapsed;
    renderGuideVisibility();
  });

  els.btnHideGuide.addEventListener('click', async () => {
    state.settings = await persistSettings({ hideGuide: true });
    renderGuideVisibility();
    showToast('가이드 카드를 숨겼어요');
  });

  els.btnRestoreGuide.addEventListener('click', async () => {
    state.guideCollapsed = false;
    state.settings = await persistSettings({ hideGuide: false });
    renderGuideVisibility();
  });

  els.btnCopyRecap.addEventListener('click', copyRecapToClipboard);
  els.btnInsertRecap.addEventListener('click', insertRecapToZetaInput);

  // 설정 시트
  els.btnOpenSettings.addEventListener('click', openSettingsSheet);
  els.btnCloseSettings.addEventListener('click', closeSettingsSheet);
  els.settingsBackdrop.addEventListener('click', (e) => {
    if (e.target === els.settingsBackdrop) closeSettingsSheet();
  });

  els.btnSaveSettings.addEventListener('click', async () => {
    const nextMaxChars = clampMaxChars(els.settingMaxChars.value);
    const hideGuide = !els.settingShowGuide.checked;
    const hideOnboarding = !els.settingShowOnboarding.checked;

    state.settings = await persistSettings({
      recapMaxChars: nextMaxChars,
      hideGuide,
      hideOnboarding,
    });
    state.onboardingVisible = !state.settings.hideOnboarding;
    renderOnboarding();
    if (!els.recapBackdrop.hidden) {
      renderGuideVisibility();
      updateRecapMetaAndHints();
    }
    closeSettingsSheet();
    showToast('설정을 저장했어요');
  });

  // Escape 키로 열린 시트·폼 닫기
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!els.settingsBackdrop.hidden) {
      closeSettingsSheet();
    } else if (!els.recapBackdrop.hidden) {
      requestCloseRecapSheet();
    } else if (state.addFormOpen) {
      closeAddForm();
    }
  });
}

// ============================================================================
// 백그라운드·스토리지 실시간 구독
// ============================================================================

function subscribeExtensionEvents() {
  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg?.type !== 'ROOM_CHANGED') return false;
      queryActiveTabId()
        .then((activeTabId) => {
          if (Number.isInteger(activeTabId) && msg.tabId !== activeTabId) return;
          return applyActiveRoom({
            tabId: msg.tabId,
            roomId: msg.roomId ?? null,
            roomTitle: msg.roomTitle ?? null,
          });
        })
        .catch(() => {});
      return false;
    });
  }

  // content.js에서 핀을 저장하거나 다른 패널 조작이 일어나면 자동 갱신 (docs/api.md 1장)
  onStorageChanged((changes) => {
    if (changes.settings?.newValue) {
      const next = changes.settings.newValue;
      state.settings = {
        recapMaxChars: clampMaxChars(next.recapMaxChars),
        hideGuide: Boolean(next.hideGuide),
        hideOnboarding: Boolean(next.hideOnboarding),
      };
      state.onboardingVisible = !state.settings.hideOnboarding;
      renderOnboarding();
      if (!els.recapBackdrop.hidden) {
        renderGuideVisibility();
        updateRecapMetaAndHints();
      }
    }

    if (state.roomId && changes[roomKey(state.roomId)]) {
      const nextData = changes[roomKey(state.roomId)].newValue;
      state.notes = Array.isArray(nextData?.notes) ? nextData.notes : [];
      if (nextData?.roomTitle) {
        state.roomTitle = nextData.roomTitle;
      }
      if (state.editingNoteId) {
        const stillExists = state.notes.some((n) => n.id === state.editingNoteId);
        if (!stillExists) {
          clearEditingNote();
        } else if (
          state.editDraft &&
          document.activeElement?.closest?.('.sn-edit-box')
        ) {
          // 사용자가 편집칸에 입력 중일 때 외부 저장이 와도 포커스와 커서 유지
          state.editDraft.shouldRestoreFocus = true;
        }
      }
      renderAll();
    }
  });
}

// ============================================================================
// 초기화
// ============================================================================

async function init() {
  renderFixedTips();
  bindEvents();
  subscribeExtensionEvents();

  try {
    state.settings = await getSettings();
    state.onboardingVisible = !state.settings.hideOnboarding;
  } catch {
    state.settings = { ...DEFAULT_SETTINGS };
    state.onboardingVisible = true;
  }

  renderAll();

  const tabId = await queryActiveTabId();
  await loadRoomFromBackground(tabId);
}

init();
