// 방별 노트·설정 저장 모듈 (chrome.storage.local 전용)
// 약속: docs/api.md 1~3장 (패널·content 모두 이 모듈을 통해서만 저장소에 접근)

export const DEFAULT_SETTINGS = {
  recapMaxChars: 300,
  hideGuide: false,
  hideOnboarding: false,
};

export const VALID_TAGS = ['인물', '관계', '사건', '약속', '설정', '기타'];

let lastIdTimestamp = 0;
let sameMsCount = 1;

/** docs/api.md 2장: n_<Date.now()>, 같은 ms 충돌 시 _2 등 덧붙임 */
export function generateNoteId() {
  const now = Date.now();
  if (now === lastIdTimestamp) {
    sameMsCount += 1;
    return `n_${now}_${sameMsCount}`;
  }
  lastIdTimestamp = now;
  sameMsCount = 1;
  return `n_${now}`;
}

export function roomKey(roomId) {
  return `notes:${roomId}`;
}

function clampMaxChars(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_SETTINGS.recapMaxChars;
  return Math.min(1000, Math.max(100, Math.round(num)));
}

function normalizeTag(tag) {
  return VALID_TAGS.includes(tag) ? tag : '사건';
}

function getLocalStorage() {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    throw new Error('chrome.storage.local을 사용할 수 없는 환경입니다.');
  }
  return chrome.storage.local;
}

// 같은 JS 실행 컨텍스트 안에서 연속 쓰기 경쟁 조건을 막는 큐.
// 한계: 패널과 content(iframe)는 별도 실행 컨텍스트이므로, 같은 순간에 양쪽에서
// 동시에 읽고 쓰면 한쪽 변경이 덮일 수 있다(완전한 직렬화는 background 단일 writer로 이관 필요).
const writeQueues = new Map();

function enqueueRoomWrite(roomId, task) {
  const prev = writeQueues.get(roomId) ?? Promise.resolve();
  const next = prev.then(task, task);
  writeQueues.set(
    roomId,
    next.finally(() => {
      if (writeQueues.get(roomId) === next) {
        writeQueues.delete(roomId);
      }
    })
  );
  return next;
}

/** 방 노트 데이터 읽기. 아직 저장된 적 없으면 빈 구조 반환 */
export async function getRoomData(roomId) {
  if (!roomId) {
    return { roomId: null, roomTitle: null, notes: [] };
  }
  const storage = getLocalStorage();
  const key = roomKey(roomId);
  const res = await storage.get(key);
  const data = res?.[key];
  if (!data || typeof data !== 'object') {
    return { roomId, roomTitle: null, notes: [] };
  }
  return {
    roomId,
    roomTitle: typeof data.roomTitle === 'string' ? data.roomTitle : null,
    notes: Array.isArray(data.notes) ? data.notes : [],
  };
}

/** 방 노트 데이터 전체 저장 */
export async function saveRoomData(roomId, roomData) {
  if (!roomId) return null;
  const storage = getLocalStorage();
  const key = roomKey(roomId);
  const payload = {
    roomId,
    roomTitle: typeof roomData.roomTitle === 'string' ? roomData.roomTitle : null,
    notes: Array.isArray(roomData.notes) ? roomData.notes : [],
  };
  await storage.set({ [key]: payload });
  return payload;
}

/**
 * 노트 1개 추가
 * - source === 'pin': 같은 messageId에 동일한 text가 이미 있을 때만 중복 방지
 *   (일부 드래그 저장 후 나중에 말풍선 전체 저장은 허용)
 * - selected는 기본 false (모르는 새 선택이 5개를 넘지 않도록 사용자가 직접 선택)
 */
export function addNote(roomId, input, options = {}) {
  if (!roomId) {
    return Promise.resolve({ added: false, reason: 'NO_ROOM', note: null });
  }
  const text = String(input?.text ?? '').trim();
  if (!text) {
    return Promise.resolve({ added: false, reason: 'EMPTY_TEXT', note: null });
  }

  return enqueueRoomWrite(roomId, async () => {
    const data = await getRoomData(roomId);
    const source = input?.source === 'pin' ? 'pin' : 'manual';
    const messageId =
      source === 'pin' && typeof input?.messageId === 'string' && input.messageId
        ? input.messageId
        : null;
    const blockIndex =
      source === 'pin' && Number.isInteger(input?.blockIndex) && input.blockIndex >= 0
        ? input.blockIndex
        : null;

    if (source === 'pin' && messageId) {
      const targetBlock = blockIndex ?? 0;
      const duplicate = data.notes.find(
        (n) =>
          n.messageId === messageId &&
          (n.blockIndex ?? 0) === targetBlock &&
          n.text === text
      );
      if (duplicate) {
        return { added: false, reason: 'DUPLICATE', note: duplicate };
      }
    }

    const quote =
      typeof input?.quote === 'string' && input.quote.trim()
        ? input.quote.trim()
        : null;

    const speakerAvatar =
      typeof input?.speakerAvatar === 'string' &&
      /^https?:\/\//i.test(input.speakerAvatar.trim())
        ? input.speakerAvatar.trim()
        : null;

    const note = {
      id: generateNoteId(),
      text,
      quote,
      tag: normalizeTag(input?.tag),
      speaker:
        typeof input?.speaker === 'string' && input.speaker.trim()
          ? input.speaker.trim()
          : null,
      speakerAvatar,
      source,
      messageId,
      blockIndex,
      selected: Boolean(input?.selected),
      createdAt: new Date().toISOString(),
    };

    const nextTitle =
      typeof options.roomTitle === 'string' && options.roomTitle.trim()
        ? options.roomTitle.trim()
        : data.roomTitle;

    const nextNotes =
      options.prepend === false ? [...data.notes, note] : [note, ...data.notes];

    await saveRoomData(roomId, {
      roomId,
      roomTitle: nextTitle,
      notes: nextNotes,
    });

    return { added: true, reason: null, note };
  });
}

/** 노트 1개 수정 (text, tag, speaker, selected) */
export function updateNote(roomId, noteId, patch) {
  if (!roomId || !noteId) return Promise.resolve(null);
  return enqueueRoomWrite(roomId, async () => {
    const data = await getRoomData(roomId);
    let updated = null;
    const notes = data.notes.map((n) => {
      if (n.id !== noteId) return n;
      const next = { ...n };
      if (typeof patch.text === 'string' && patch.text.trim()) {
        next.text = patch.text.trim();
      }
      if (patch.tag !== undefined) {
        next.tag = normalizeTag(patch.tag);
      }
      if (patch.speaker !== undefined) {
        next.speaker =
          typeof patch.speaker === 'string' && patch.speaker.trim()
            ? patch.speaker.trim()
            : null;
        if (!next.speaker) {
          next.speakerAvatar = null;
        }
      }
      if (typeof patch.selected === 'boolean') {
        next.selected = patch.selected;
      }
      updated = next;
      return next;
    });
    if (!updated) return null;
    await saveRoomData(roomId, { ...data, notes });
    return updated;
  });
}

/** 노트 1개 삭제 */
export function deleteNote(roomId, noteId) {
  if (!roomId || !noteId) return Promise.resolve(false);
  return enqueueRoomWrite(roomId, async () => {
    const data = await getRoomData(roomId);
    const notes = data.notes.filter((n) => n.id !== noteId);
    if (notes.length === data.notes.length) return false;
    await saveRoomData(roomId, { ...data, notes });
    return true;
  });
}

/** 노트 순서 변경 */
export function reorderNotes(roomId, sourceId, targetId, insertBefore) {
  if (!roomId || !sourceId || !targetId || sourceId === targetId) {
    return Promise.resolve(false);
  }
  return enqueueRoomWrite(roomId, async () => {
    const data = await getRoomData(roomId);
    const notes = [...data.notes];
    const fromIdx = notes.findIndex((n) => n.id === sourceId);
    if (fromIdx === -1) return false;

    const [moved] = notes.splice(fromIdx, 1);
    let toIdx = notes.findIndex((n) => n.id === targetId);
    if (toIdx === -1) {
      notes.push(moved);
    } else {
      if (!insertBefore) toIdx += 1;
      notes.splice(toIdx, 0, moved);
    }
    await saveRoomData(roomId, { ...data, notes });
    return true;
  });
}

/** 여러 노트의 selected 일괄 변경 */
export function setNotesSelected(roomId, noteIds, selected) {
  if (!roomId || !Array.isArray(noteIds) || noteIds.length === 0) {
    return Promise.resolve(false);
  }
  const idSet = new Set(noteIds);
  return enqueueRoomWrite(roomId, async () => {
    const data = await getRoomData(roomId);
    const notes = data.notes.map((n) =>
      idSet.has(n.id) ? { ...n, selected: Boolean(selected) } : n
    );
    await saveRoomData(roomId, { ...data, notes });
    return true;
  });
}

/** 방 제목만 갱신 (노트가 이미 있을 때만 저장해 빈 방 쓰레기 키 방지) */
export function syncRoomTitle(roomId, roomTitle) {
  if (!roomId || typeof roomTitle !== 'string' || !roomTitle.trim()) {
    return Promise.resolve(false);
  }
  return enqueueRoomWrite(roomId, async () => {
    const storage = getLocalStorage();
    const key = roomKey(roomId);
    const res = await storage.get(key);
    const existing = res?.[key];
    if (!existing) return false;
    const trimmed = roomTitle.trim();
    if (existing.roomTitle === trimmed) return false;
    await storage.set({ [key]: { ...existing, roomTitle: trimmed } });
    return true;
  });
}

/** 설정 읽기 (docs/api.md 3장) */
export async function getSettings() {
  const storage = getLocalStorage();
  const res = await storage.get('settings');
  const raw = res?.settings;
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SETTINGS };
  }
  return {
    recapMaxChars: clampMaxChars(raw.recapMaxChars),
    hideGuide: Boolean(raw.hideGuide),
    hideOnboarding: Boolean(raw.hideOnboarding),
  };
}

/** 설정 저장 */
export async function saveSettings(patch) {
  const current = await getSettings();
  const next = {
    recapMaxChars:
      patch.recapMaxChars !== undefined
        ? clampMaxChars(patch.recapMaxChars)
        : current.recapMaxChars,
    hideGuide:
      patch.hideGuide !== undefined ? Boolean(patch.hideGuide) : current.hideGuide,
    hideOnboarding:
      patch.hideOnboarding !== undefined
        ? Boolean(patch.hideOnboarding)
        : current.hideOnboarding,
  };
  const storage = getLocalStorage();
  await storage.set({ settings: next });
  return next;
}

/** chrome.storage.local 변경 구독. 해제 함수를 돌려준다. */
export function onStorageChanged(callback) {
  if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) {
    return () => {};
  }
  const listener = (changes, areaName) => {
    if (areaName !== 'local') return;
    callback(changes);
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
