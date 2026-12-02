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

// ---- 2차 (Gemini 검토 반영) ----
import { countChars } from '../src/guide.js';
import { buildRecap } from '../src/recap.js';

test('countChars: 사용자 체감 글자 수 (이모지·결합 문자 1자)', () => {
  assert.equal(countChars('가나'), 2);
  assert.equal(countChars('📌👍🏻👨‍👩‍👧'), 3);
  assert.equal(countChars(null), 0);
});

test('TOO_LONG: 이모지도 1자로 세고 where에 글자 수', () => {
  assert.deepEqual(getHints('📌'.repeat(300)), []);
  const h = getHints('📌'.repeat(301));
  assert.deepEqual(codes(h), ['TOO_LONG']);
  assert.equal(h[0].where, '301/300자');
});

test('TOO_MANY: where에 선택 개수', () => {
  assert.equal(getHints('가나.', { noteCount: 7 })[0].where, '7개 선택');
});

test('NEGATIVE: 명령·금지형은 이유가 있어도 표시', () => {
  assert.deepEqual(codes(getHints('피곤해서 반말하지 마.')), ['NEGATIVE']);
  assert.deepEqual(codes(getHints('술에 약해서 음주 금지.')), ['NEGATIVE']);
});

test('NEGATIVE: 이유가 아닌 "~서"(일어서서, 계속해서)는 예외로 치지 않음', () => {
  assert.deepEqual(codes(getHints('하린은 일어서서 말을 하지 않는다.')), ['NEGATIVE']);
  assert.deepEqual(codes(getHints('하린은 계속해서 웃지 않는다.')), ['NEGATIVE']);
});

test('NEGATIVE: 괄호로 끝난 앞 노트의 이유가 뒤 노트에 번지지 않음', () => {
  const r = buildRecap([
    { text: '하린은 단 음식을 싫어해(아메리카노만 마심)', tag: '인물' },
    { text: '유저에게 반말하지 마', tag: '약속' },
  ]);
  assert.deepEqual(codes(getHints(r.text)), ['NEGATIVE']);
});

test('REPEAT: 복합 조사(과는·에서는)도 떼고 셈', () => {
  const h = getHints('하린과는 친하다. 하린은 웃었다. 하린이 왔다.');
  assert.deepEqual(codes(h), ['REPEAT']);
  assert.equal(h[0].where, '하린');
});

test('REPEAT: 조사처럼 보이는 끝 글자를 잘라 내지 않음 (고양이 → 고양 X)', () => {
  const h = getHints('고양이 봤다. 고양이 좋다. 고양이 간식.');
  assert.equal(h[0].where, '고양이');
});

test('잘못된 인자 방어: opts null·NaN', () => {
  assert.deepEqual(getHints('가', null), []);
  assert.deepEqual(getHints(undefined, undefined), []);
  assert.deepEqual(getHints('가나', { maxChars: NaN, noteCount: NaN }), []);
});

test('고정 팁에 "대화 1턴" 안내 포함 (plan.md 4장 4번)', () => {
  assert.ok(FIXED_TIPS[2].includes('보내는 것도 대화 1턴'));
});

// ---- 3차 (Gemini 3단계 검토 반영) ----
test('NEGATIVE: ~·…로 끝난 앞 노트의 이유가 뒤 노트에 번지지 않음', () => {
  for (const end of ['~', '…']) {
    const r = buildRecap([
      { text: `하린은 단 음식을 싫어해 웃었다${end}`, tag: '인물' },
      { text: '하린은 반말을 하지 않는다', tag: '약속' },
    ]);
    assert.deepEqual(codes(getHints(r.text)), ['NEGATIVE'], end);
  }
});

test('NEGATIVE: 대해서·관해서·위해서·따라서는 이유로 치지 않음', () => {
  for (const w of ['대해서', '관해서', '위해서', '따라서']) {
    assert.deepEqual(codes(getHints(`하린은 그 일에 ${w} 말하지 않는다.`)), ['NEGATIVE'], w);
  }
});

test('REPEAT: 같은 조사가 3번이어도 where는 원형(하린은 → 하린)', () => {
  assert.equal(getHints('하린은 웃었다. 하린은 걸었다. 하린은 말했다.')[0].where, '하린');
  assert.equal(getHints('하린을 봤다. 하린을 불렀다. 하린을 따랐다.')[0].where, '하린');
});

test('maxChars 0·음수는 기본값(300)으로', () => {
  assert.deepEqual(getHints('가나', { maxChars: 0 }), []);
  assert.deepEqual(getHints('가나', { maxChars: -5 }), []);
});

test('고정 팁은 정책을 단정하지 않음 ("하루 턴 제한이 있어요" X)', () => {
  assert.ok(!FIXED_TIPS[2].includes('제한이 있어요'));
});

// ---- QUOTE_LIKE (대사처럼 보이는 노트) ----
const LONG_SPEECH = '하린은 유저를 바라보며 내일 저녁 여섯 시에 도서관 앞 분수대에서 꼭 다시 만나자고, 늦으면 기다리지 않고 먼저 축제 부스로 가 버릴 거라고 웃으면서 몇 번이고 말했어요'; // 80자 초과 + 요

test('QUOTE_LIKE: 80자 초과·요/!/?/~ 끝·따옴표 중 2개 이상이면 표시, where는 노트 앞부분', () => {
  const quoted = '"내일 저녁 6시에 도서관 앞에서 만나요."';
  for (const t of [quoted, LONG_SPEECH, '"정말?"', '"좋아~"']) {
    const h = getHints('*지금까지: 하린은 존댓말을 쓴다.*', { notes: [{ text: '유저는 25세다.' }, { text: t }] });
    assert.deepEqual(codes(h), ['QUOTE_LIKE'], t);
    assert.equal(h[0].message, MESSAGES.QUOTE_LIKE);
    assert.ok(t.startsWith(h[0].where.replace(/…$/, '')), h[0].where);
  }
  assert.ok(MESSAGES.QUOTE_LIKE.includes("'아이리엘은 교장이다'"));
});

test('QUOTE_LIKE: 1개만 해당하면 표시 안 함', () => {
  for (const t of ['"좋아"', '하린은 존댓말을 쓰나요?', '가'.repeat(81) + '다.']) {
    assert.deepEqual(getHints('가나.', { notes: [{ text: t }] }), [], t);
  }
});

test('QUOTE_LIKE: where는 20자까지 + …', () => {
  const h = getHints('가나.', { notes: [{ text: LONG_SPEECH }] });
  assert.equal(h[0].where, [...LONG_SPEECH].slice(0, 20).join('') + '…');
});

test('QUOTE_LIKE: notes가 없으면 미리보기 문장(지금까지: … 껍데기 제외)으로 검사', () => {
  assert.deepEqual(codes(getHints('*지금까지: "내일 꼭 만나요!"*')), ['QUOTE_LIKE']);
  assert.deepEqual(getHints('*지금까지: 하린은 존댓말을 쓴다.*'), []);
});

test('QUOTE_LIKE: 다른 힌트 뒤, 1개만', () => {
  const h = getHints('가나.', { noteCount: 6, notes: [{ text: '"가요!"' }, { text: '"와요!"' }] });
  assert.deepEqual(codes(h), ['TOO_MANY', 'QUOTE_LIKE']);
});
