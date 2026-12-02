// 다시 넣기 가이드: 고정 팁 + 미리보기 검사 힌트 (순수 함수). 근거: plan.md 4장 4번.
// 힌트 규칙을 추가하려면 MESSAGES에 문구, getHints에 검사 한 덩어리를 더한다.

import { DEFAULT_MAX_CHARS } from './recap.js';

/** 커뮤니티 경험담 기반 — "도움이 된다고 알려진 방법"으로만 표현한다. */
export const FIXED_TIPS = [
  '명령("~해라", "~하지 마")보다 사실 서술("하린은 존댓말을 쓴다")이 자연스럽게 이어진다고 알려져 있어요.',
  '막고 싶은 행동은 이유와 함께 긍정형으로 써 보세요. 예: "하린은 욕설을 극도로 싫어해 쓰지 않는다."',
  '한 번에 3~5개, 지금 장면에 필요한 것만 넣어 보세요. 매 턴이 아니라 이야기가 샐 때만.',
  '이름·호칭은 정확히 같은 표기로 써 주세요. 표기가 바뀌면 다른 인물로 처리되는 경우가 보고됐어요.',
  '같은 단어를 여러 번 반복하지 않는 게 좋아요. 키워드에 집착하게 될 수 있다는 경험담이 있어요.',
];

export const MAX_NOTES = 5;
export const REPEAT_MIN = 3;

export const MESSAGES = {
  NEGATIVE: '"~하지 않는다"보다 긍정형+이유로 바꿔 보세요.',
  TOO_LONG: '길면 핵심이 묻힐 수 있어요. 지금 장면에 필요한 것만 남겨 보세요.',
  REPEAT: '같은 단어가 여러 번 나와요. 반복을 줄여 보세요.',
  TOO_MANY: '한 번에 3~5개를 권장해요.',
};

const NEGATIVE_RE = /않는다|하지\s*마|하지\s*말|금지/;
// 이유가 붙은 문장("싫어해 쓰지 않는다", "약해서 마시지 않는다")은 권장 형태라 표시하지 않는다.
const REASON_RE = /때문|므로|니까|[해어아여라]서|싫어해|좋아해/;
// 단어 끝 조사 (긴 것부터). 떼고 남은 말이 2글자 이상일 때만 뗀다.
const PARTICLES = ['에게서', '에게', '한테', '께서', '에서', '으로', '이랑', '은', '는', '이', '가', '을', '를', '의', '와', '과', '도', '만', '에', '로', '랑'];
const IGNORE_WORDS = new Set(['지금까지']);

function findNegative(text) {
  for (const sentence of text.split(/[.!?。\n]+/)) {
    const m = sentence.match(NEGATIVE_RE);
    if (m && !REASON_RE.test(sentence)) return m[0];
  }
  return null;
}

function stem(word) {
  for (const p of PARTICLES) {
    if (word.endsWith(p) && [...word].length - [...p].length >= 2) return word.slice(0, -p.length);
  }
  return word;
}

function mostRepeated(text) {
  const counts = new Map();
  for (const w of text.match(/[\p{L}\p{N}]+/gu) ?? []) {
    const s = stem(w);
    if ([...s].length < 2 || IGNORE_WORDS.has(s)) continue;
    counts.set(s, (counts.get(s) ?? 0) + 1);
  }
  let best = null;
  for (const [w, c] of counts) if (c >= REPEAT_MIN && (!best || c > best.c)) best = { w, c };
  return best?.w ?? null;
}

/**
 * @param {string} text  미리보기 편집칸의 현재 문장 (사용자가 고친 것 포함)
 * @param {{noteCount?:number, maxChars?:number}} [opts]
 * @returns {{code:'NEGATIVE'|'TOO_LONG'|'REPEAT'|'TOO_MANY', message:string, where:string|null}[]}
 */
export function getHints(text, { noteCount = 0, maxChars = DEFAULT_MAX_CHARS } = {}) {
  const t = String(text ?? '');
  const hints = [];
  const add = (code, where = null) => hints.push({ code, message: MESSAGES[code], where });

  const neg = findNegative(t);
  if (neg) add('NEGATIVE', neg);
  if ([...t].length > maxChars) add('TOO_LONG');
  const rep = mostRepeated(t);
  if (rep) add('REPEAT', rep);
  if (noteCount > MAX_NOTES) add('TOO_MANY');
  return hints;
}
