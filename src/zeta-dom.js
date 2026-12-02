// zeta 화면 DOM 어댑터 (유일한 DOM 선택자 보관 파일)
// 절대 원칙(CLAUDE.md 2장 4번):
// - zeta 화면 구조에 의존하는 코드는 이 파일 한 곳에만 둔다.
// - 선택자는 docs/dom-notes.md에서 실제 화면으로 확인한 것만 쓰고 확인 날짜를 남긴다.
// - 보내기 버튼은 절대 누르지 않는다 (자동 전송 금지).

export const SELECTORS = Object.freeze({
  // 2026-12-02 1차 확인 (docs/dom-notes.md)
  chatLog: '[role="log"][aria-label="Chat messages"]',
  messageItem: '[data-key^="message-"]',
  messageId: '[id^="message-MESSAGE-"]',
  introBlock: '[data-key="intro-info"]',
  avatar: 'img.rounded-full',
  speakerName: 'span.caption1',
  messageBody: '.chat',
  headerTitle: '[data-testid="chat-header-profile"] span',
  bottomDock: '[data-testid="chat-bottom-dock"]',

  // 2026-12-02 2차 확인 (docs/dom-notes.md)
  composerBox: '[data-testid="composer-input-box"]',
  composerInput: 'textarea[name="message"]',
  imageMessageButton: 'button[aria-label="View image"]',
});

const ROOM_URL_RE = /\/rooms\/([^/?#]+)/;

/** 바깥 페이지(zeta-ai.io) URL에서 방 UUID 추출. 대화방이 아니면 null */
export function extractRoomIdFromUrl(url) {
  if (typeof url !== 'string') return null;
  const match = url.match(ROOM_URL_RE);
  return match ? decodeURIComponent(match[1]) : null;
}

/** 가상 스크롤 대화 목록 컨테이너 찾기 */
export function getChatLog(root = document) {
  if (!root?.querySelector) return null;
  return root.querySelector(SELECTORS.chatLog);
}

/** 메시지 요소의 고유 messageId (`message-MESSAGE-...`) 읽기 */
export function getMessageId(messageEl) {
  if (!messageEl) return null;
  if (typeof messageEl.id === 'string' && messageEl.id.startsWith('message-MESSAGE-')) {
    return messageEl.id;
  }
  const inner = messageEl.querySelector?.(SELECTORS.messageId);
  if (inner && typeof inner.id === 'string' && inner.id) {
    return inner.id;
  }
  return null;
}

/**
 * .chat 내부 노드를 텍스트로 추출
 * - docs/dom-notes.md 2차 확인: 대사와 지문(em)이 섞일 수 있어 em은 *…*로 감싸 보존
 */
function serializeChatNode(node) {
  if (!node) return '';

  // 텍스트 노드 (nodeType === 3)
  if (node.nodeType === 3) {
    return String(node.textContent ?? '');
  }

  // 요소 노드 (nodeType === 1)
  if (node.nodeType !== 1) return '';

  const tag = String(node.tagName || '').toUpperCase();
  if (tag === 'BR') return '\n';

  const children = Array.from(node.childNodes || []);
  const inner = children.map(serializeChatNode).join('');

  if (tag === 'EM') {
    const trimmed = inner.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('*') && trimmed.endsWith('*')) return trimmed;
    return `*${trimmed}*`;
  }

  if (tag === 'P' || tag === 'DIV') {
    return `${inner}\n`;
  }

  return inner;
}

/** 요소 자체가 .chat이거나 하위에 .chat이 있으면 반환 (단일·다중 블록 공통) */
function findMessageBody(el) {
  if (!el) return null;
  if (typeof el.matches === 'function' && el.matches(SELECTORS.messageBody)) {
    return el;
  }
  const cls = typeof el.getAttribute === 'function' ? el.getAttribute('class') || '' : '';
  if (cls.split(/\s+/).includes('chat')) {
    return el;
  }
  return el.querySelector?.(SELECTORS.messageBody) || null;
}

function isDescendantOf(node, ancestor) {
  let cur = node?.parentElement ?? node?.parentNode;
  while (cur) {
    if (cur === ancestor) return true;
    cur = cur.parentElement ?? cur.parentNode;
  }
  return false;
}

/** 말풍선(또는 개별 블록) 본문 텍스트 추출 (지문 em은 *…* 보존) */
export function extractMessageText(messageEl) {
  const body = findMessageBody(messageEl);
  if (!body) return '';

  const raw = serializeChatNode(body);
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/**
 * 한 메시지(턴) 안의 개별 말풍선·지문 블록 목록 반환 (2026-12-02 다중 화자 응답 대응)
 * - 메시지 안 각 .chat마다 messageEl 안에서 "그 .chat 하나만 포함하는 가장 바깥 조상"을 블록으로 반환.
 * - .chat이 1개뿐이면 messageEl 자체를 [messageEl]로 반환해 기존 단일 말풍선과 동일하게 동작.
 */
export function getMessageBlocks(messageEl) {
  if (!messageEl?.querySelectorAll) return [];
  const allChats = Array.from(messageEl.querySelectorAll(SELECTORS.messageBody));
  const topChats = allChats.filter(
    (chat) => !allChats.some((other) => other !== chat && isDescendantOf(chat, other))
  );

  if (topChats.length === 0) return [];
  if (topChats.length === 1) {
    return extractMessageText(messageEl) ? [messageEl] : [];
  }

  const blocks = [];
  for (const chatEl of topChats) {
    let block = chatEl;
    let parent = block.parentElement ?? block.parentNode;
    while (parent && parent !== messageEl) {
      const chatCountInParent = topChats.filter(
        (c) => c === parent || isDescendantOf(c, parent)
      ).length;
      if (chatCountInParent > 1) break;
      block = parent;
      parent = block.parentElement ?? block.parentNode;
    }
    if (!blocks.includes(block) && extractMessageText(block)) {
      blocks.push(block);
    }
  }
  return blocks;
}

/** 핀 대상으로 적합한 말풍선인지 판별 (인트로·이미지 전용·빈 메시지 제외) */
export function isPinnableMessage(messageEl) {
  if (!messageEl || typeof messageEl.getAttribute !== 'function') return false;
  if (messageEl.getAttribute('data-key') === 'intro-info') return false;

  // 이미지 전용 메시지 제외 (docs/dom-notes.md 2차 확인)
  const hasImageButton = Boolean(messageEl.querySelector?.(SELECTORS.imageMessageButton));
  const text = extractMessageText(messageEl);
  if (hasImageButton && !text) return false;

  return text.length > 0;
}

/** 현재 DOM에 렌더링된 핀 가능 말풍선 목록 반환 */
export function getMessageElements(root = document) {
  if (!root?.querySelectorAll) return [];
  const all = Array.from(root.querySelectorAll(SELECTORS.messageItem));
  return all.filter(isPinnableMessage);
}

/**
 * 말풍선의 화자 이름 추출
 * - 캐릭터 말풍선: 아바타(img.rounded-full) + 이름(span.caption1)
 * - 내레이터(지문) 말풍선 또는 화자를 못 찾으면 null (docs/dom-notes.md)
 */
export function getSpeakerName(messageEl) {
  if (!messageEl?.querySelector) return null;
  const avatar = messageEl.querySelector(SELECTORS.avatar);
  if (!avatar) return null;
  const nameEl = messageEl.querySelector(SELECTORS.speakerName);
  const name = nameEl?.textContent?.trim();
  return name || null;
}

/**
 * 말풍선의 화자 아바타 이미지 주소 추출 (img.rounded-full, 2026-12-02 확인)
 * - CLAUDE.md 원칙 2 예외: zeta 화면에 이미 떠 있던 http(s) 이미지 주소만 반환
 * - 아바타가 없거나 주소가 비어 있으면 null
 */
export function getSpeakerAvatar(messageEl) {
  if (!messageEl?.querySelector) return null;
  const avatar = messageEl.querySelector(SELECTORS.avatar);
  if (!avatar) return null;
  const raw = String(
    avatar.currentSrc || avatar.src || avatar.getAttribute?.('src') || ''
  ).trim();
  if (!raw || !/^https?:\/\//i.test(raw)) return null;
  return raw;
}

/**
 * 내(유저) 말풍선인지 판별 (2026-12-02 확인, docs/dom-notes.md)
 * - 유저 말풍선은 오른쪽 정렬 + 아바타가 오른쪽에 위치한다.
 * - 1) 아바타와 본문(.chat)이 모두 있으면 아바타 가로 중심이 본문보다 오른쪽인지 확인
 * - 2) 본문(.chat) 가로 중심이 대화 목록(chatLog) 가로 중심보다 오른쪽이면 유저로 판단
 */
export function isUserMessage(messageEl, root = document) {
  if (!messageEl?.querySelector) return false;

  const body = findMessageBody(messageEl);
  const avatar = messageEl.querySelector(SELECTORS.avatar);

  if (
    avatar &&
    body &&
    typeof avatar.getBoundingClientRect === 'function' &&
    typeof body.getBoundingClientRect === 'function'
  ) {
    const avatarRect = avatar.getBoundingClientRect();
    const bodyRect = body.getBoundingClientRect();
    if (avatarRect.width > 0 && bodyRect.width > 0) {
      const avatarCenterX = avatarRect.left + avatarRect.width / 2;
      const bodyCenterX = bodyRect.left + bodyRect.width / 2;
      if (Math.abs(avatarCenterX - bodyCenterX) > 1) {
        return avatarCenterX > bodyCenterX;
      }
    }
  }

  const chatLog = getChatLog(root);
  if (
    body &&
    chatLog &&
    typeof body.getBoundingClientRect === 'function' &&
    typeof chatLog.getBoundingClientRect === 'function'
  ) {
    const bodyRect = body.getBoundingClientRect();
    const logRect = chatLog.getBoundingClientRect();
    if (bodyRect.width > 0 && logRect.width > 0) {
      const bodyCenterX = bodyRect.left + bodyRect.width / 2;
      const logCenterX = logRect.left + logRect.width / 2;
      return bodyCenterX > logCenterX + 1;
    }
  }

  return false;
}

/** 헤더의 플롯(방) 제목 추출 */
export function getRoomTitle(root = document) {
  if (!root?.querySelector) return null;
  const el = root.querySelector(SELECTORS.headerTitle);
  const title = el?.textContent?.trim();
  return title || null;
}

/** 하단 입력칸 textarea[name="message"] 찾기 */
export function getComposerInput(root = document) {
  if (!root?.querySelector) return null;
  return root.querySelector(SELECTORS.composerInput);
}

/** 하단 입력 영역 컨테이너 찾기 (바텀 시트를 입력칸 바로 위에 배치하는 기준) */
export function getComposerDock(root = document) {
  if (!root?.querySelector) return null;
  return (
    root.querySelector(SELECTORS.bottomDock) ||
    root.querySelector(SELECTORS.composerBox) ||
    getComposerInput(root)
  );
}

/**
 * zeta 입력칸에 텍스트 채우기 (React 제어 컴포넌트 대응: 네이티브 setter + input 이벤트)
 * - 이미 쓰던 글이 있으면 덮어쓰지 않고 그 앞에 기억 상기 문장 + 줄바꿈을 붙인다 (주도권 보호).
 * - 절대 원칙: 입력칸 채우기까지만 하며, 보내기 버튼은 절대 누르지 않는다.
 */
export function fillComposerInput(text, root = document) {
  const textarea = getComposerInput(root);
  if (!textarea) {
    return { ok: false, reason: 'NO_INPUT' };
  }

  const incoming = String(text ?? '');
  const existing = String(textarea.value ?? '');
  const hasExisting = existing.trim().length > 0;
  const nextValue = hasExisting ? `${incoming}\n${existing.replace(/^\s+/, '')}` : incoming;

  const proto =
    typeof HTMLTextAreaElement !== 'undefined' ? HTMLTextAreaElement.prototype : null;
  const nativeSetter = proto
    ? Object.getOwnPropertyDescriptor(proto, 'value')?.set
    : null;

  if (nativeSetter && typeof HTMLTextAreaElement !== 'undefined' && textarea instanceof HTMLTextAreaElement) {
    nativeSetter.call(textarea, nextValue);
  } else {
    textarea.value = nextValue;
  }

  const inputEvent =
    typeof Event !== 'undefined'
      ? new Event('input', { bubbles: true })
      : { type: 'input', bubbles: true };
  textarea.dispatchEvent?.(inputEvent);

  textarea.focus?.();
  if (typeof textarea.setSelectionRange === 'function') {
    const end = nextValue.length;
    textarea.setSelectionRange(end, end);
  }

  return { ok: true, prepended: hasExisting };
}
