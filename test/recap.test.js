import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRecap, TAG_ORDER } from '../src/recap.js';

const note = (text, tag) => ({ text, tag });

test('빈 목록 → 빈 문장', () => {
  assert.deepEqual(buildRecap([]), { text: '', length: 0, overLimit: false, count: 0 });
});

test('형식: *지금까지: 문장 …* 한 덩어리', () => {
  const r = buildRecap([note('하린은 유저에게 존댓말을 쓴다.', '인물')]);
  assert.equal(r.text, '*지금까지: 하린은 유저에게 존댓말을 쓴다.*');
  assert.equal(r.count, 1);
});

test('태그 순서: 설정 → 인물 → 관계 → 약속 → 사건 → 기타, 같은 태그는 원래 순서', () => {
  const r = buildRecap([
    note('사건1.', '사건'), note('기타1.', '기타'), note('약속1.', '약속'),
    note('관계1.', '관계'), note('인물1.', '인물'), note('설정1.', '설정'), note('사건2.', '사건'),
  ]);
  assert.equal(r.text, '*지금까지: 설정1. 인물1. 관계1. 약속1. 사건1. 사건2. 기타1.*');
  assert.deepEqual(TAG_ORDER, ['설정', '인물', '관계', '약속', '사건', '기타']);
});

test('모르는 태그·태그 없음은 기타 자리', () => {
  const r = buildRecap([note('가.', '???'), note('나.'), note('다.', '설정')]);
  assert.equal(r.text, '*지금까지: 다. 가. 나.*');
});

test('끝에 마침표가 없으면 붙이고, 있으면 그대로', () => {
  const r = buildRecap([note('하린은 웃었다', '사건'), note('정말?', '사건'), note('"좋아."', '사건')]);
  assert.equal(r.text, '*지금까지: 하린은 웃었다. 정말? "좋아."*');
});

test('괄호·따옴표로 끝나도 안쪽에 마침표가 없으면 뒤에 붙임', () => {
  assert.equal(
    buildRecap([note('하린은 단 음식을 싫어해(아메리카노만 마심)', '인물'), note('"좋아"', '사건')]).text,
    '*지금까지: 하린은 단 음식을 싫어해(아메리카노만 마심). "좋아".*',
  );
});

test('잘못된 인자 방어: undefined·null·NaN', () => {
  const empty = { text: '', length: 0, overLimit: false, count: 0 };
  assert.deepEqual(buildRecap(undefined), empty);
  assert.deepEqual(buildRecap([], null), empty);
  assert.deepEqual(buildRecap([null, { tag: '사건' }]), empty);
  assert.equal(buildRecap([note('가.', '사건')], { maxChars: NaN }).overLimit, false);
});

test('글자 수는 countChars(이모지 1개 = 1자)', () => {
  assert.equal(buildRecap([note('👍🏻', '사건')]).length, 10); // *지금까지: 👍🏻.*
});

test('줄바꿈·연속 공백은 한 칸으로, 별표는 지워서 지문이 깨지지 않게', () => {
  const r = buildRecap([note('  *하린이 고개를 든다*\n\n "안녕하세요"  ', '사건')]);
  assert.equal(r.text, '*지금까지: 하린이 고개를 든다 "안녕하세요".*');
});

test('이름·호칭 표기는 바꾸지 않음', () => {
  const r = buildRecap([note('하린ㅡ선배는 유저를 "꼬맹이"라고 부른다.', '관계')]);
  assert.ok(r.text.includes('하린ㅡ선배는 유저를 "꼬맹이"라고 부른다.'));
});

test('빈 텍스트 노트는 건너뜀', () => {
  const r = buildRecap([note('   ', '사건'), note('가.', '사건')]);
  assert.equal(r.text, '*지금까지: 가.*');
  assert.equal(r.count, 1);
});

test('상한: 넘어도 자르지 않고 overLimit만 true (기본 300자)', () => {
  const long = '가'.repeat(400);
  const r = buildRecap([note(long, '사건')]);
  assert.ok(r.text.includes(long));
  assert.equal(r.length, [...r.text].length);
  assert.equal(r.overLimit, true);
  assert.equal(buildRecap([note('가.', '사건')]).overLimit, false);
});

test('상한은 옵션으로 변경, 정확히 같으면 넘지 않음', () => {
  const r = buildRecap([note('가.', '사건')]); // *지금까지: 가.* = 10자
  assert.equal(r.length, 10);
  assert.equal(buildRecap([note('가.', '사건')], { maxChars: 10 }).overLimit, false);
  assert.equal(buildRecap([note('가.', '사건')], { maxChars: 9 }).overLimit, true);
});

test('입력 배열을 바꾸지 않음', () => {
  const notes = [note('b.', '사건'), note('a.', '설정')];
  const copy = structuredClone(notes);
  buildRecap(notes);
  assert.deepEqual(notes, copy);
});

test('maxChars 0·음수는 기본값(300)으로', () => {
  assert.equal(buildRecap([note('가.', '사건')], { maxChars: 0 }).overLimit, false);
  assert.equal(buildRecap([note('가.', '사건')], { maxChars: -1 }).overLimit, false);
});
