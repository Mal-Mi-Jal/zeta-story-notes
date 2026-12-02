import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  extractRoomIdFromUrl,
  getChatLog,
  getMessageElements,
  getMessageBlocks,
  isPinnableMessage,
  getMessageId,
  getSpeakerName,
  getSpeakerAvatar,
  isUserMessage,
  extractMessageText,
  getRoomTitle,
  getComposerInput,
  getComposerDock,
  fillComposerInput,
} from '../src/zeta-dom.js';

// ============================================================================
// 외부 패키지 없이 fixture HTML을 파싱하는 경량 DOM 구현 (node --test 전용)
// ============================================================================

const VOID_TAGS = new Set(['IMG', 'BR', 'INPUT', 'META', 'LINK', 'HR', 'AREA', 'BASE', 'COL', 'EMBED', 'PARAM', 'SOURCE', 'TRACK', 'WBR']);

function splitDescendantSelectors(selector) {
  const parts = [];
  let buf = '';
  let inBracket = false;
  for (const ch of selector.trim()) {
    if (ch === '[') inBracket = true;
    else if (ch === ']') inBracket = false;
    if (!inBracket && /\s/.test(ch)) {
      if (buf) {
        parts.push(buf);
        buf = '';
      }
    } else {
      buf += ch;
    }
  }
  if (buf) parts.push(buf);
  return parts;
}

function matchesSimpleSelector(el, selector) {
  let rest = selector.trim();
  if (!rest) return false;

  // 태그명
  const tagMatch = rest.match(/^[a-zA-Z][a-zA-Z0-9-]*/);
  if (tagMatch) {
    if (el.tagName !== tagMatch[0].toUpperCase()) return false;
    rest = rest.slice(tagMatch[0].length);
  }

  // 클래스(.cls), 속성([k="v"], [k^="v"], [k])
  while (rest.length > 0) {
    if (rest.startsWith('.')) {
      const m = rest.match(/^\.([a-zA-Z0-9_-]+)/);
      if (!m) return false;
      const classes = (el.attrs.class || '').split(/\s+/).filter(Boolean);
      if (!classes.includes(m[1])) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith('[')) {
      const m = rest.match(/^\[([a-zA-Z0-9_-]+)(?:(\^?=)"([^"]*)")?\]/);
      if (!m) return false;
      const [, attrName, op, expected] = m;
      const actual = el.getAttribute(attrName);
      if (actual === null) return false;
      if (op === '=' && actual !== expected) return false;
      if (op === '^=' && !actual.startsWith(expected)) return false;
      rest = rest.slice(m[0].length);
    } else {
      return false;
    }
  }
  return true;
}

class MiniElement {
  constructor(tagName, attrs = {}, parent = null) {
    this.nodeType = 1;
    this.tagName = tagName.toUpperCase();
    this.attrs = attrs;
    this.parentNode = parent;
    this.childNodes = [];
    this.value = '';
    this._listeners = new Map();
    this._focused = false;
    this._clicked = false;
  }

  get id() {
    return this.attrs.id || '';
  }

  getAttribute(name) {
    return Object.prototype.hasOwnProperty.call(this.attrs, name)
      ? this.attrs[name]
      : null;
  }

  get textContent() {
    return this.childNodes
      .map((n) => (n.nodeType === 3 ? n.textContent : n.textContent))
      .join('');
  }

  addEventListener(type, fn) {
    if (!this._listeners.has(type)) this._listeners.set(type, []);
    this._listeners.get(type).push(fn);
  }

  dispatchEvent(event) {
    for (const fn of this._listeners.get(event.type) || []) {
      fn(event);
    }
    return true;
  }

  focus() {
    this._focused = true;
  }

  click() {
    this._clicked = true;
  }

  querySelectorAll(selector) {
    const parts = splitDescendantSelectors(selector);
    const out = [];

    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType !== 1) continue;
        if (matchesDescendant(child, parts, this)) {
          out.push(child);
        }
        walk(child);
      }
    };

    walk(this);
    return out;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

function matchesDescendant(el, parts, root) {
  if (!matchesSimpleSelector(el, parts[parts.length - 1])) return false;
  let idx = parts.length - 2;
  let cur = el.parentNode;
  while (idx >= 0 && cur && cur !== root) {
    if (matchesSimpleSelector(cur, parts[idx])) {
      idx -= 1;
    }
    cur = cur.parentNode;
  }
  return idx < 0;
}

function parseFixtureHtml(html) {
  const cleaned = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<!DOCTYPE[^>]*>/i, '');
  const root = new MiniElement('DOCUMENT');
  const stack = [root];
  const tokenRe = /<\/([a-zA-Z0-9-]+)\s*>|<([a-zA-Z0-9-]+)([^>]*?)(\/?)>|([^<]+)/g;

  let m;
  while ((m = tokenRe.exec(cleaned))) {
    const parent = stack[stack.length - 1];
    if (m[1]) {
      // 닫는 태그
      const closeTag = m[1].toUpperCase();
      while (stack.length > 1) {
        const top = stack.pop();
        if (top.tagName === closeTag) break;
      }
    } else if (m[2]) {
      // 여는 태그
      const tagName = m[2];
      const attrStr = m[3] || '';
      const selfClose = Boolean(m[4]) || VOID_TAGS.has(tagName.toUpperCase());
      const attrs = {};
      const attrRe = /([a-zA-Z0-9_-]+)(?:="([^"]*)")?/g;
      let am;
      while ((am = attrRe.exec(attrStr))) {
        attrs[am[1]] = am[2] ?? '';
      }
      const el = new MiniElement(tagName, attrs, parent);
      parent.childNodes.push(el);
      if (!selfClose) stack.push(el);
    } else if (m[5]) {
      parent.childNodes.push({ nodeType: 3, textContent: m[5] });
    }
  }
  return root;
}

const here = dirname(fileURLToPath(import.meta.url));
const fixtureHtml = readFileSync(join(here, 'fixtures', 'zeta-chat.html'), 'utf8');

// ============================================================================
// 테스트
// ============================================================================

test('extractRoomIdFromUrl: 방 URL에서 ID 추출, 방 밖이면 null', () => {
  assert.equal(
    extractRoomIdFromUrl('https://zeta-ai.io/ko/rooms/3f2a-test-room-001'),
    '3f2a-test-room-001'
  );
  assert.equal(
    extractRoomIdFromUrl('https://zeta-ai.io/ko/rooms/room_abc?tab=chat#top'),
    'room_abc'
  );
  assert.equal(extractRoomIdFromUrl('https://zeta-ai.io/ko'), null);
  assert.equal(extractRoomIdFromUrl('https://example.com/chat'), null);
  assert.equal(extractRoomIdFromUrl(null), null);
});

test('fixture: 대화 목록·헤더 제목·입력칸·하단 입력 영역을 모두 찾는다', () => {
  const doc = parseFixtureHtml(fixtureHtml);
  assert.ok(getChatLog(doc));
  assert.equal(getRoomTitle(doc), '하린과 대학 축제');
  assert.ok(getComposerInput(doc));
  assert.ok(getComposerDock(doc));
  assert.equal(getComposerDock(doc).getAttribute('data-testid'), 'chat-bottom-dock');
});

test('fixture: 인트로와 이미지 전용 메시지는 제외하고 핀 가능 말풍선 3개만 고른다', () => {
  const doc = parseFixtureHtml(fixtureHtml);
  const messages = getMessageElements(doc);
  assert.equal(messages.length, 3);
  assert.deepEqual(
    messages.map(getMessageId),
    ['message-MESSAGE-101', 'message-MESSAGE-102', 'message-MESSAGE-104']
  );

  const intro = doc.querySelector('[data-key="intro-info"]');
  const imageMsg = doc.querySelector('[data-key="message-103"]');
  assert.equal(isPinnableMessage(intro), false);
  assert.equal(isPinnableMessage(imageMsg), false);
});

test('fixture: 캐릭터 말풍선 화자 추출, 내레이터·아바타 없는 말풍선은 null', () => {
  const doc = parseFixtureHtml(fixtureHtml);
  const [narrator, character, plain] = getMessageElements(doc);
  assert.equal(getSpeakerName(narrator), null);
  assert.equal(getSpeakerName(character), '하린');
  assert.equal(getSpeakerName(plain), null);
});

test('fixture: 캐릭터 아바타 이미지 주소 추출, 없거나 안전하지 않은 주소는 null', () => {
  const doc = parseFixtureHtml(fixtureHtml);
  const [narrator, character, plain] = getMessageElements(doc);
  assert.equal(getSpeakerAvatar(narrator), null);
  assert.equal(
    getSpeakerAvatar(character),
    'https://example.invalid/avatar-mock-harin.png'
  );
  assert.equal(getSpeakerAvatar(plain), null);

  const unsafeDoc = parseFixtureHtml(
    '<div data-key="message-999"><img class="rounded-full" src="javascript:alert(1)" /><div class="chat"><p>테스트</p></div></div>'
  );
  assert.equal(getSpeakerAvatar(unsafeDoc.querySelector('[data-key="message-999"]')), null);
});

test('isUserMessage: 본문 가로 중심이 대화 목록보다 오른쪽이거나 아바타가 오른쪽이면 유저 말풍선', () => {
  const doc = parseFixtureHtml(fixtureHtml);
  const chatLog = getChatLog(doc);
  const [narrator, character, plain] = getMessageElements(doc);

  // 대화 목록 가로 0~480 (중심 240)
  chatLog.getBoundingClientRect = () => ({ left: 0, width: 480, top: 0, height: 800 });

  // 1) 캐릭터 말풍선: 아바타 왼쪽(12~40), 본문 오른쪽(48~260) → false
  character.querySelector('img.rounded-full').getBoundingClientRect = () => ({
    left: 12,
    width: 28,
  });
  character.querySelector('.chat').getBoundingClientRect = () => ({
    left: 48,
    width: 212,
  });
  assert.equal(isUserMessage(character, doc), false);

  // 2) 유저 말풍선(아바타 없음): 본문이 오른쪽 정렬(260~468, 중심 364 > 240) → true
  plain.querySelector('.chat').getBoundingClientRect = () => ({
    left: 260,
    width: 208,
  });
  assert.equal(isUserMessage(plain, doc), true);

  // 3) 긴 유저 말풍선(아바타 있음): 본문(40~430) 오른쪽에 아바타(440~468) → true
  const longUserDoc = parseFixtureHtml(
    '<div role="log" aria-label="Chat messages"><div data-key="message-201"><div class="chat"><p>아주 긴 유저 대사입니다.</p></div><img class="rounded-full" src="https://example.invalid/u.png" /></div></div>'
  );
  const longUserLog = getChatLog(longUserDoc);
  const longUserMsg = getMessageElements(longUserDoc)[0];
  longUserLog.getBoundingClientRect = () => ({ left: 0, width: 480 });
  longUserMsg.querySelector('.chat').getBoundingClientRect = () => ({ left: 40, width: 390 });
  longUserMsg.querySelector('img.rounded-full').getBoundingClientRect = () => ({
    left: 440,
    width: 28,
  });
  assert.equal(isUserMessage(longUserMsg, longUserDoc), true);

  // 4) 내레이터 말풍선: 왼쪽 정렬(16~240, 중심 128 < 240) → false
  narrator.querySelector('.chat').getBoundingClientRect = () => ({
    left: 16,
    width: 224,
  });
  assert.equal(isUserMessage(narrator, doc), false);
});

test('fixture: 본문 추출 시 지문(em)은 *…*로 감싸 보존한다 (Windows CRLF 포함)', () => {
  for (const html of [fixtureHtml, fixtureHtml.replace(/\r?\n/g, '\r\n')]) {
    const doc = parseFixtureHtml(html);
    const [narrator, character, plain] = getMessageElements(doc);
    assert.equal(
      extractMessageText(narrator),
      '*가을 바람이 캠퍼스 광장을 스쳐 지나갔다.*'
    );
    assert.equal(
      extractMessageText(character),
      '*도서관 앞 분수대를 가리키며 웃었다.*\n내일 저녁 6시에 여기서 만나 축제 부스 준비해요.'
    );
    assert.equal(
      extractMessageText(plain),
      '좋아요, 내일 6시에 도서관 앞에서 뵐게요.'
    );
  }
});

test('fillComposerInput: 입력칸에 값을 채우고 input 이벤트를 발생시키며 보내기 버튼은 절대 누르지 않는다', () => {
  const doc = parseFixtureHtml(fixtureHtml);
  const input = getComposerInput(doc);
  const sendBtn = doc.querySelector('[data-testid="chat-send-button"]');

  const events = [];
  input.addEventListener('input', (e) => events.push(e));

  const res = fillComposerInput('*지금까지: 하린은 존댓말을 쓴다.*', doc);
  assert.deepEqual(res, { ok: true, prepended: false });
  assert.equal(input.value, '*지금까지: 하린은 존댓말을 쓴다.*');
  assert.equal(events.length, 1);
  assert.equal(events[0].bubbles, true);
  assert.equal(input._focused, true);
  assert.equal(sendBtn._clicked, false);
});

test('fillComposerInput: 이미 쓰던 글이 있으면 그 앞에 기억 상기 문장 + 줄바꿈을 붙인다', () => {
  const doc = parseFixtureHtml(fixtureHtml);
  const input = getComposerInput(doc);
  const sendBtn = doc.querySelector('[data-testid="chat-send-button"]');
  input.value = '내가 먼저 쓰던 대사';

  const res = fillComposerInput('*지금까지: 하린은 존댓말을 쓴다.*', doc);
  assert.deepEqual(res, { ok: true, prepended: true });
  assert.equal(input.value, '*지금까지: 하린은 존댓말을 쓴다.*\n내가 먼저 쓰던 대사');
  assert.equal(sendBtn._clicked, false);
});

test('fillComposerInput: 입력칸이 없으면 { ok: false, reason: "NO_INPUT" }', () => {
  const emptyDoc = parseFixtureHtml('<div>프로필 선택 화면</div>');
  assert.deepEqual(fillComposerInput('테스트', emptyDoc), {
    ok: false,
    reason: 'NO_INPUT',
  });
});

test('getMessageBlocks: 단일 말풍선은 메시지 요소 자체 1개를 반환한다', () => {
  const doc = parseFixtureHtml(fixtureHtml);
  const [narrator, character] = getMessageElements(doc);
  assert.deepEqual(getMessageBlocks(narrator), [narrator]);
  assert.deepEqual(getMessageBlocks(character), [character]);
});

test('getMessageBlocks: 한 메시지 안 지문 + 화자 2명을 3개 블록으로 나누고 각 화자·아바타·본문을 판별한다', () => {
  // 가짜 문장과 가짜(.invalid) 이미지 주소만 사용한 다중 화자 응답 fixture
  const multiBlockHtml = `
    <div role="log" aria-label="Chat messages">
      <div data-key="message-300" data-index="0">
        <div id="message-MESSAGE-300">
          <div class="narrator-row">
            <div class="chat">
              <p><em>두 사람이 복도 끝에서 마주쳤다.</em></p>
            </div>
          </div>
          <div class="speaker-row">
            <img class="rounded-full" alt="화자1" src="https://example.invalid/avatar-aria.png" />
            <div class="speaker-col">
              <span class="caption1">아리아</span>
              <div class="chat">
                <p>레이나, 오늘 마법학 과제 챙겼어?</p>
              </div>
            </div>
          </div>
          <div class="speaker-row">
            <img class="rounded-full" alt="화자2" src="https://example.invalid/avatar-reina.png" />
            <div class="speaker-col">
              <span class="caption1">레이나</span>
              <div class="chat">
                <p><em>가방을 톡톡 두드리며 웃었다.</em></p>
                <p>당연하지, 아침에 다 끝냈어.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  const doc = parseFixtureHtml(multiBlockHtml);
  const messages = getMessageElements(doc);
  assert.equal(messages.length, 1);
  assert.equal(getMessageId(messages[0]), 'message-MESSAGE-300');

  const blocks = getMessageBlocks(messages[0]);
  assert.equal(blocks.length, 3);

  // 블록 0: 지문 (화자·아바타 없음)
  assert.equal(getSpeakerName(blocks[0]), null);
  assert.equal(getSpeakerAvatar(blocks[0]), null);
  assert.equal(extractMessageText(blocks[0]), '*두 사람이 복도 끝에서 마주쳤다.*');

  // 블록 1: 화자 1 (아리아)
  assert.equal(getSpeakerName(blocks[1]), '아리아');
  assert.equal(getSpeakerAvatar(blocks[1]), 'https://example.invalid/avatar-aria.png');
  assert.equal(extractMessageText(blocks[1]), '레이나, 오늘 마법학 과제 챙겼어?');

  // 블록 2: 화자 2 (레이나)
  assert.equal(getSpeakerName(blocks[2]), '레이나');
  assert.equal(getSpeakerAvatar(blocks[2]), 'https://example.invalid/avatar-reina.png');
  assert.equal(
    extractMessageText(blocks[2]),
    '*가방을 톡톡 두드리며 웃었다.*\n당연하지, 아침에 다 끝냈어.'
  );
});

test('getMessageBlocks: 래퍼 없이 .chat이 바로 놓인 지문 블록도 본문을 추출한다', () => {
  const html = `
    <div data-key="message-301">
      <div id="message-MESSAGE-301">
        <div class="chat"><p><em>종이 울렸다.</em></p></div>
        <div class="speaker-row">
          <img class="rounded-full" src="https://example.invalid/avatar-aria.png" />
          <span class="caption1">아리아</span>
          <div class="chat"><p>수업 시작한다!</p></div>
        </div>
      </div>
    </div>
  `;
  const doc = parseFixtureHtml(html);
  const [msg] = getMessageElements(doc);
  const blocks = getMessageBlocks(msg);
  assert.equal(blocks.length, 2);
  assert.equal(getSpeakerName(blocks[0]), null);
  assert.equal(extractMessageText(blocks[0]), '*종이 울렸다.*');
  assert.equal(getSpeakerName(blocks[1]), '아리아');
  assert.equal(extractMessageText(blocks[1]), '수업 시작한다!');
});
