/* 이야기 노트 사이드 패널 스크립트 (1단계: 가짜 노트 5개 동작)
 * - 프레임워크·빌드·외부 네트워크 요청 없음
 * - 자동 전송 금지 (입력칸 채우기까지만)
 * - 실제 대화 로그 금지 (아래 MOCK_ROOM은 모두 가짜 문장)
 */

// ============================================================================
// 상수 정의 (docs/orca-run.md 3장 데이터 약속 기준)
// ============================================================================

const TAGS = ['인물', '관계', '사건', '약속', '설정', '기타'];
const TAB_TAGS = ['전체', ...TAGS];
const RECAP_TAG_ORDER = ['설정', '인물', '관계', '약속', '사건', '기타'];

const DEFAULT_SETTINGS = {
  recapMaxChars: 300,
  hideGuide: false,
  onboardingDismissed: false,
};

// 1단계용 로컬 UI 설정 키 (2단계에서 chrome.storage.local로 전환)
const LOCAL_SETTINGS_KEY = 'sn_stage1_settings_v1';

// 1단계 테스트용 가짜 데이터 (실제 대화 로그 아님 — 모두 가짜 문장)
const MOCK_ROOM = {
  roomId: 'mock-room-001',
  roomTitle: '하린과 대학 축제',
  notes: [
    {
      id: 'n_1733200000001',
      text: '유저는 25세 여성 대학생이며, 하린과는 서로 존댓말을 사용한다.',
      tag: '설정',
      speaker: null,
      source: 'manual',
      selected: true,
      createdAt: '2026-12-03T10:00:00+09:00',
    },
    {
      id: 'n_1733200000002',
      text: '하린은 사진 동아리 부원이고 단 음식을 싫어해 아메리카노만 마신다.',
      tag: '인물',
      speaker: '하린',
      source: 'pin',
      selected: true,
      createdAt: '2026-12-03T10:05:00+09:00',
    },
    {
      id: 'n_1733200000003',
      text: '유저와 하린은 같은 학과 동기로 이번 학기 조별 과제를 함께 맡았다.',
      tag: '관계',
      speaker: '하린',
      source: 'pin',
      selected: true,
      createdAt: '2026-12-03T10:12:00+09:00',
    },
    {
      id: 'n_1733200000004',
      text: '내일 저녁 6시에 도서관 앞 분수대에서 만나 축제 부스 준비를 하기로 약속했다.',
      tag: '약속',
      speaker: '하린',
      source: 'pin',
      selected: true,
      createdAt: '2026-12-03T10:20:00+09:00',
    },
    {
      id: 'n_1733200000005',
      text: '어제 소나기가 내려 편의점에서 투명 우산을 나눠 쓰고 역까지 함께 걸었다.',
      tag: '사건',
      speaker: '유저',
      source: 'pin',
      selected: false,
      createdAt: '2026-12-03T10:28:00+09:00',
    },
  ],
};

// ============================================================================
// [임시] recap / guide 폴백 함수
// Claude가 src/recap.js, src/guide.js를 만들기 전까지 사용하는 임시 구현입니다.
// 아래 loadLogicModules()가 src/recap.js·src/guide.js를 동적 import해 있으면 교체합니다.
// TODO(2단계): docs/api.md 확정 후 정적 import로 정리
// ============================================================================

const NEGATIVE_PATTERNS = [
  '하지 마',
  '하지마',
  '않는다',
  '금지',
  '안 된다',
  '안된다',
  '말아',
];

/**
 * [임시 함수] Claude의 src/recap.js가 아직 없을 때 사용하는 폴백
 * 약속(docs/orca-run.md 3장):
 * - 형식: `*지금까지: 문장1 문장2 …*`
 * - 순서: 설정 → 인물 → 관계 → 약속 → 사건 → 기타
 * - 이름·호칭 원문 유지, 상한 초과 시 자르지 않고 overLimit: true 반환
 */
function buildRecapFallback(notes, options = {}) {
  const maxChars =
    Number(typeof options === 'number' ? options : options.maxChars) || 300;
  const targets = (Array.isArray(notes) ? notes : []).filter(
    (note) => note && typeof note.text === 'string' && note.text.trim().length > 0
  );

  if (targets.length === 0) {
    return { text: '', length: 0, overLimit: false };
  }

  // 같은 태그 안에서는 사용자가 정한 순서를 유지(안정 정렬)
  const sorted = targets
    .map((note, idx) => ({ note, idx }))
    .sort((a, b) => {
      const orderA = RECAP_TAG_ORDER.indexOf(a.note.tag);
      const orderB = RECAP_TAG_ORDER.indexOf(b.note.tag);
      const rankA = orderA === -1 ? RECAP_TAG_ORDER.length : orderA;
      const rankB = orderB === -1 ? RECAP_TAG_ORDER.length : orderB;
      return rankA !== rankB ? rankA - rankB : a.idx - b.idx;
    })
    .map((item) => item.note.text.trim());

  const text = `*지금까지: ${sorted.join(' ')}*`;
  return {
    text,
    length: text.length,
    overLimit: text.length > maxChars,
  };
}

/**
 * [임시 함수] Claude의 src/guide.js가 아직 없을 때 사용하는 폴백
 * 약속(docs/orca-run.md 3장, docs/plan.md 4장 4번):
 * - 코드: NEGATIVE, TOO_LONG, REPEAT, TOO_MANY
 * - 반환: [{ code, message, where }, ...]
 */
function getGuideHintsFallback(text, options = {}) {
  const hints = [];
  const raw = typeof text === 'string' ? text : '';
  const maxChars = Number(options.maxChars) || 300;
  const selectedCount = Number(options.selectedCount) || 0;

  // 1) 부정형 표현 검사
  const foundNegative = NEGATIVE_PATTERNS.find((kw) => raw.includes(kw));
  if (foundNegative) {
    hints.push({
      code: 'NEGATIVE',
      message: '부정형 표현이 있어요. 긍정형과 이유를 함께 써 보세요.',
      where: foundNegative,
    });
  }

  // 2) 글자 수 상한 초과 검사
  if (raw.length > maxChars) {
    hints.push({
      code: 'TOO_LONG',
      message: '길면 핵심이 묻힐 수 있어요. 지금 장면에 필요한 것만 남겨 보세요.',
      where: `${raw.length}자 / ${maxChars}자`,
    });
  }

  // 3) 같은 단어 3번 이상 반복 검사
  const cleaned = raw.replace(/^\*지금까지:\s*/, '').replace(/\*$/, '');
  const tokens = cleaned.match(/[가-힣A-Za-z0-9]{2,}/g) || [];
  const freq = new Map();
  for (const token of tokens) {
    freq.set(token, (freq.get(token) || 0) + 1);
  }
  for (const [word, count] of freq.entries()) {
    if (count >= 3) {
      hints.push({
        code: 'REPEAT',
        message: '같은 단어가 여러 번 나와요. 반복을 줄여 보세요.',
        where: `${word} (${count}번)`,
      });
      break;
    }
  }

  // 4) 선택된 노트 6개 이상 검사
  if (selectedCount >= 6) {
    hints.push({
      code: 'TOO_MANY',
      message: '한 번에 3~5개를 권장해요.',
      where: `${selectedCount}개 선택`,
    });
  }

  return hints;
}

// 실제 실행 시 사용할 함수 참조 (동적 import 성공 시 Claude 모듈로 교체)
let buildRecap = buildRecapFallback;
let getGuideHints = getGuideHintsFallback;

async function loadLogicModules() {
  try {
    const recapMod = await import('../src/recap.js');
    const fn =
      recapMod.buildRecap ||
      recapMod.formatRecap ||
      recapMod.createRecap ||
      recapMod.default;
    if (typeof fn === 'function') {
      buildRecap = fn;
    }
  } catch {
    // 아직 src/recap.js 없음 → buildRecapFallback 유지
  }

  try {
    const guideMod = await import('../src/guide.js');
    const fn =
      guideMod.getGuideHints ||
      guideMod.analyzeGuide ||
      guideMod.checkGuide ||
      guideMod.getHints ||
      guideMod.default;
    if (typeof fn === 'function') {
      getGuideHints = fn;
    }
  } catch {
    // 아직 src/guide.js 없음 → getGuideHintsFallback 유지
  }
}

// ============================================================================
// 상태 관리
// ============================================================================

function loadSettings() {
  try {
    const saved = localStorage.getItem(LOCAL_SETTINGS_KEY);
    if (!saved) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(saved);
    return {
      recapMaxChars: clampMaxChars(parsed.recapMaxChars),
      hideGuide: Boolean(parsed.hideGuide),
      onboardingDismissed: Boolean(parsed.onboardingDismissed),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings) {
  try {
    localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // 스토리지 접근 불가 환경에서는 메모리 상태만 유지
  }
}

function clampMaxChars(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_SETTINGS.recapMaxChars;
  return Math.min(1000, Math.max(100, Math.round(num)));
}

const state = {
  roomId: MOCK_ROOM.roomId,
  roomTitle: MOCK_ROOM.roomTitle,
  notes: MOCK_ROOM.notes.map((n) => ({ ...n })),
  activeTag: '전체',
  newNoteTag: '사건', // plan.md 4장 1번 기본값: 사건
  addFormOpen: false,
  editingNoteId: null,
  confirmDeleteId: null,
  draggingNoteId: null,
  onboardingVisible: true,
  guideCollapsed: false,
  settings: loadSettings(),
  toastTimer: null,
};

state.onboardingVisible = !state.settings.onboardingDismissed;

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
  btnToggleGuide: document.getElementById('btn-toggle-guide'),
  guideBody: document.getElementById('guide-body'),
  btnHideGuide: document.getElementById('btn-hide-guide'),
  guideRestoreWrap: document.getElementById('guide-restore-wrap'),
  btnRestoreGuide: document.getElementById('btn-restore-guide'),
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
// 유틸리티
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
  if (state.activeTag === '전체') return state.notes;
  return state.notes.filter((note) => note.tag === state.activeTag);
}

function getSelectedNotes() {
  return state.notes.filter((note) => note.selected);
}

function countByTag(tag) {
  if (tag === '전체') return state.notes.length;
  return state.notes.filter((note) => note.tag === tag).length;
}

// ============================================================================
// 렌더링
// ============================================================================

function renderAll() {
  renderHeader();
  renderTagTabs();
  renderOnboarding();
  renderAddForm();
  renderNoteList();
  renderFooter();
}

function renderHeader() {
  els.roomTitle.textContent = state.roomTitle;
  els.noteCountBadge.textContent = `노트 ${state.notes.length}개`;
  els.btnToggleAdd.setAttribute('aria-expanded', String(state.addFormOpen));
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
  els.addNotePanel.hidden = !state.addFormOpen;
  if (!state.addFormOpen) return;

  renderTagPicker(els.newNoteTags, state.newNoteTag, (tag) => {
    state.newNoteTag = tag;
    renderAddForm();
  });
}

function renderNoteList() {
  const visible = getVisibleNotes();
  const selectedTotal = getSelectedNotes().length;
  els.selectionSummary.textContent = `${selectedTotal}개 선택됨`;

  els.noteList.textContent = '';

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
    const card = createNoteCardElement(note);
    els.noteList.appendChild(card);
  }
}

function createNoteCardElement(note) {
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

  li.addEventListener('drop', (e) => {
    e.preventDefault();
    const sourceId = state.draggingNoteId;
    if (!sourceId || sourceId === note.id) return;

    const rect = li.getBoundingClientRect();
    const insertBefore = e.clientY < rect.top + rect.height / 2;
    reorderNotes(sourceId, note.id, insertBefore);
    clearDragOverClasses();
    renderNoteList();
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
  checkbox.addEventListener('change', () => {
    note.selected = checkbox.checked;
    renderNoteList();
    renderFooter();
  });
  checkLabel.appendChild(checkbox);
  topRow.appendChild(checkLabel);

  const meta = document.createElement('div');
  meta.className = 'sn-note-meta';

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
    state.editingNoteId = isEditing ? null : note.id;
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
    state.editingNoteId = null;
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
    okBtn.addEventListener('click', () => {
      state.notes = state.notes.filter((n) => n.id !== note.id);
      state.confirmDeleteId = null;
      renderAll();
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
  let draftTag = note.tag;

  const form = document.createElement('form');
  form.className = 'sn-edit-box';

  const textarea = document.createElement('textarea');
  textarea.className = 'sn-textarea';
  textarea.rows = 3;
  textarea.value = note.text;
  textarea.setAttribute('aria-label', '노트 내용 수정');
  form.appendChild(textarea);

  const tagPicker = document.createElement('div');
  tagPicker.className = 'sn-tag-picker';
  tagPicker.setAttribute('role', 'radiogroup');
  tagPicker.setAttribute('aria-label', '노트 태그 변경');

  const rerenderPicker = () => {
    renderTagPicker(tagPicker, draftTag, (tag) => {
      draftTag = tag;
      rerenderPicker();
    });
  };
  rerenderPicker();
  form.appendChild(tagPicker);

  const speakerInput = document.createElement('input');
  speakerInput.type = 'text';
  speakerInput.className = 'sn-input';
  speakerInput.maxLength = 30;
  speakerInput.value = note.speaker || '';
  speakerInput.placeholder = '화자 (선택, 비워 두면 표시 안 함)';
  speakerInput.setAttribute('aria-label', '화자 수정');
  form.appendChild(speakerInput);

  const actions = document.createElement('div');
  actions.className = 'sn-form-actions';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'sn-btn sn-btn-secondary';
  cancelBtn.textContent = '취소';
  cancelBtn.addEventListener('click', () => {
    state.editingNoteId = null;
    renderNoteList();
  });

  const saveBtn = document.createElement('button');
  saveBtn.type = 'submit';
  saveBtn.className = 'sn-btn sn-btn-accent-sm';
  saveBtn.textContent = '저장';

  actions.appendChild(cancelBtn);
  actions.appendChild(saveBtn);
  form.appendChild(actions);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const trimmed = textarea.value.trim();
    if (!trimmed) {
      showToast('내용을 입력해 주세요');
      textarea.focus();
      return;
    }
    note.text = trimmed;
    note.tag = draftTag;
    const spk = speakerInput.value.trim();
    note.speaker = spk || null;
    state.editingNoteId = null;
    renderAll();
    showToast('노트를 수정했어요');
  });

  textarea.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      form.requestSubmit();
    } else if (e.key === 'Escape') {
      state.editingNoteId = null;
      renderNoteList();
    }
  });

  queueMicrotask(() => {
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  });

  return form;
}

function clearDragOverClasses() {
  for (const el of els.noteList.querySelectorAll('.sn-note-card')) {
    el.classList.remove('is-drag-over-top', 'is-drag-over-bottom');
  }
}

function reorderNotes(sourceId, targetId, insertBefore) {
  const fromIdx = state.notes.findIndex((n) => n.id === sourceId);
  if (fromIdx === -1) return;

  const [moved] = state.notes.splice(fromIdx, 1);
  let toIdx = state.notes.findIndex((n) => n.id === targetId);
  if (toIdx === -1) {
    state.notes.push(moved);
    return;
  }
  if (!insertBefore) toIdx += 1;
  state.notes.splice(toIdx, 0, moved);
}

function moveNoteByStep(noteId, delta) {
  const visible = getVisibleNotes();
  const visIdx = visible.findIndex((n) => n.id === noteId);
  const nextVisIdx = visIdx + delta;
  if (visIdx === -1 || nextVisIdx < 0 || nextVisIdx >= visible.length) return;

  const targetId = visible[nextVisIdx].id;
  reorderNotes(noteId, targetId, delta < 0);
  renderNoteList();

  const movedHandle = els.noteList.querySelector(
    `[data-note-id="${noteId}"] .sn-drag-handle`
  );
  if (movedHandle) movedHandle.focus();
}

function renderFooter() {
  const selectedCount = getSelectedNotes().length;
  els.btnOpenRecap.textContent = `기억 상기 (${selectedCount}개 선택)`;
  els.btnOpenRecap.disabled = selectedCount === 0;
  els.btnOpenRecap.title =
    selectedCount === 0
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
  const text = typeof result === 'string' ? result : result?.text || '';

  els.recapSelectedPill.textContent = `${selected.length}개 선택`;
  els.recapTextarea.value = text;
  els.recapBackdrop.hidden = false;

  renderGuideVisibility();
  updateRecapMetaAndHints();
  els.recapTextarea.focus();
}

function closeRecapSheet() {
  els.recapBackdrop.hidden = true;
}

function renderGuideVisibility() {
  const hidden = state.settings.hideGuide;
  els.guideCard.hidden = hidden;
  els.guideRestoreWrap.hidden = !hidden;

  if (!hidden) {
    els.guideBody.hidden = state.guideCollapsed;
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
  const selectedCount = getSelectedNotes().length;
  const isOver = text.length > maxChars;

  els.recapCharCount.textContent = `${text.length} / ${maxChars}자`;
  els.recapCharCount.classList.toggle('is-over', isOver);
  els.recapTextarea.classList.toggle('is-over', isOver);

  // 규칙 기반 힌트 계산 (src/guide.js 또는 임시 폴백)
  const hints = getGuideHints(text, { selectedCount, maxChars }) || [];
  renderHints(hints, text.trim().length > 0);
}

function renderHints(hints, hasText) {
  els.recapHints.textContent = '';

  if (!hasText) return;

  if (hints.length === 0) {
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

  for (const hint of hints) {
    const row = document.createElement('div');
    row.className = 'sn-hint-item';

    const iconSpan = document.createElement('span');
    iconSpan.className =
      hint.code === 'TOO_LONG' ? 'sn-hint-icon is-danger' : 'sn-hint-icon';
    iconSpan.appendChild(ICONS.warn());
    row.appendChild(iconSpan);

    const body = document.createElement('div');
    const textNode = document.createTextNode(hint.message || '');
    body.appendChild(textNode);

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
 * [1단계 임시 동작] 2단계에서 background/content.js 메시지로 zeta 입력칸 채우기 연결
 * 주의: 절대 자동 전송하지 않는다 (CLAUDE.md 2장 1번).
 */
function insertRecapToZetaInput() {
  const text = els.recapTextarea.value.trim();
  if (!text) {
    showToast('입력칸에 넣을 문장이 비어 있어요');
    return;
  }

  // TODO(2단계): chrome.runtime.sendMessage({ type: 'FILL_INPUT', text }) 연결
  closeRecapSheet();
  showToast('입력칸 채우기 준비 완료 (2단계에서 zeta 연결)');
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

let noteIdSeq = 1;

function bindEvents() {
  // 직접 메모 추가 폼 열기/닫기
  const openAddForm = () => {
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

  els.addNoteForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = els.newNoteText.value.trim();
    if (!text) {
      showToast('메모 내용을 입력해 주세요');
      els.newNoteText.focus();
      return;
    }

    const speaker = els.newNoteSpeaker.value.trim() || null;
    const newNote = {
      id: `n_${Date.now()}_${noteIdSeq++}`,
      text,
      tag: state.newNoteTag,
      speaker,
      source: 'manual',
      selected: true,
      createdAt: new Date().toISOString(),
    };

    state.notes.unshift(newNote);
    if (state.activeTag !== '전체' && state.activeTag !== newNote.tag) {
      state.activeTag = newNote.tag;
    }

    closeAddForm();
    renderAll();
    showToast('노트에 추가했어요');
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

  els.btnDismissOnboarding.addEventListener('click', () => {
    state.onboardingVisible = false;
    state.settings.onboardingDismissed = true;
    saveSettings(state.settings);
    renderOnboarding();
    showToast('상단 ? 버튼으로 언제든 다시 볼 수 있어요');
  });

  // 전체 선택 / 선택 해제 (현재 보이는 태그 기준)
  els.btnSelectAll.addEventListener('click', () => {
    const visible = getVisibleNotes();
    for (const note of visible) note.selected = true;
    renderNoteList();
    renderFooter();
  });

  els.btnClearSelection.addEventListener('click', () => {
    const visible = getVisibleNotes();
    for (const note of visible) note.selected = false;
    renderNoteList();
    renderFooter();
  });

  // 기억 상기 시트
  els.btnOpenRecap.addEventListener('click', openRecapSheet);
  els.btnCloseRecap.addEventListener('click', closeRecapSheet);
  els.recapBackdrop.addEventListener('click', (e) => {
    if (e.target === els.recapBackdrop) closeRecapSheet();
  });

  els.btnResetRecap.addEventListener('click', () => {
    const selected = getSelectedNotes();
    const result = buildRecap(selected, {
      maxChars: state.settings.recapMaxChars,
    });
    els.recapTextarea.value =
      typeof result === 'string' ? result : result?.text || '';
    updateRecapMetaAndHints();
    showToast('선택한 노트로 문장을 다시 만들었어요');
  });

  els.recapTextarea.addEventListener('input', updateRecapMetaAndHints);

  // 가이드 카드 접기 / 다시 보지 않기 / 다시 보기
  els.btnToggleGuide.addEventListener('click', () => {
    state.guideCollapsed = !state.guideCollapsed;
    renderGuideVisibility();
  });

  els.btnHideGuide.addEventListener('click', () => {
    state.settings.hideGuide = true;
    saveSettings(state.settings);
    renderGuideVisibility();
    showToast('가이드 카드를 숨겼어요');
  });

  els.btnRestoreGuide.addEventListener('click', () => {
    state.settings.hideGuide = false;
    state.guideCollapsed = false;
    saveSettings(state.settings);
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

  els.btnSaveSettings.addEventListener('click', () => {
    state.settings.recapMaxChars = clampMaxChars(els.settingMaxChars.value);
    state.settings.hideGuide = !els.settingShowGuide.checked;
    state.onboardingVisible = els.settingShowOnboarding.checked;
    state.settings.onboardingDismissed = !state.onboardingVisible;
    saveSettings(state.settings);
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
      closeRecapSheet();
    } else if (state.addFormOpen) {
      closeAddForm();
    }
  });
}

// ============================================================================
// 초기화
// ============================================================================

async function init() {
  bindEvents();
  await loadLogicModules();
  renderAll();
}

init();
