import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getHints, FIXED_TIPS, MESSAGES } from '../src/guide.js';

const codes = (hints) => hints.map((h) => h.code);

test('문제 없는 문장 → 힌트 없음', () => {
  assert.deepEqual(getHints('*지금까지: 유저와 하린은 대학 동기다. 하린은 존댓말을 쓴다.*', { noteCount: 2 }), []);
});

test('빈 문장 → 힌트 없음', () => {
  assert.deepEqual(getHints(''), []);
});

test('NEGATIVE: 부정형 발견, where에 찾은 표현', () => {
  for (const [text, where] of [
    ['하린은 반말을 하지 않는다.', '않는다'],
    ['하린은 반말 하지 마.', '하지 마'],
    ['반말 금지.', '금지'],
  ]) {
    const h = getHints(text);
    assert.deepEqual(codes(h), ['NEGATIVE'], text);
    assert.equal(h[0].where, where);
    assert.equal(h[0].message, MESSAGES.NEGATIVE);
  }
});

test('NEGATIVE: 이유가 붙은 문장은 권장 형태라 표시 안 함', () => {
  assert.deepEqual(getHints('하린은 욕설을 극도로 싫어해 쓰지 않는다.'), []);
  assert.deepEqual(getHints('하린은 술에 약해서 마시지 않는다.'), []);
});

test('NEGATIVE: 여러 번 나와도 힌트는 1개', () => {
  assert.equal(getHints('가지 않는다. 오지 않는다.').length, 1);
});

test('TOO_LONG: 상한 초과 (기본 300, 옵션 변경)', () => {
  assert.deepEqual(codes(getHints('가'.repeat(301))), ['TOO_LONG']);
  assert.deepEqual(getHints('가'.repeat(300)), []);
  assert.deepEqual(codes(getHints('가나다라', { maxChars: 3 })), ['TOO_LONG']);
});

test('REPEAT: 같은 단어 3번 이상 (조사 떼고 셈), where에 그 단어', () => {
  const h = getHints('하린은 웃었다. 하린이 걸었다. 하린에게 말했다.');
  assert.deepEqual(codes(h), ['REPEAT']);
  assert.equal(h[0].where, '하린');
});

test('REPEAT: 2번까지는 괜찮음, 한 글자 단어는 세지 않음', () => {
  assert.deepEqual(getHints('하린은 웃었다. 하린이 걸었다.'), []);
  assert.deepEqual(getHints('그 날 그 곳 그 때'), []);
});

test('REPEAT: 지금까지 머리말은 세지 않음', () => {
  assert.deepEqual(getHints('*지금까지: 가나. 지금까지 다라. 지금까지 마바.*'), []);
});

test('TOO_MANY: 노트 6개 이상', () => {
  assert.deepEqual(getHints('가나.', { noteCount: 5 }), []);
  assert.deepEqual(codes(getHints('가나.', { noteCount: 6 })), ['TOO_MANY']);
});

test('여러 힌트는 NEGATIVE → TOO_LONG → REPEAT → TOO_MANY 순서', () => {
  const text = '하린은 가지 않는다. 하린은 가지 않는다. 하린은 가지 않는다.';
  assert.deepEqual(codes(getHints(text, { maxChars: 10, noteCount: 7 })), ['NEGATIVE', 'TOO_LONG', 'REPEAT', 'TOO_MANY']);
});

test('고정 팁 5개, 문구는 문자열', () => {
  assert.equal(FIXED_TIPS.length, 5);
  assert.ok(FIXED_TIPS.every((t) => typeof t === 'string' && t.length > 0));
});
