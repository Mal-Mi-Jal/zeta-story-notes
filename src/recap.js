// 노트 → 기억 상기 문장 (순수 함수, DOM·chrome API 없음). 약속: docs/api.md "기억 상기 문장"

import { countChars, normalizeMaxChars, DEFAULT_MAX_CHARS } from './guide.js';

export { DEFAULT_MAX_CHARS };

/** 변하지 않는 것부터. 모르는 태그는 '기타' 자리. 태그를 추가하려면 여기만 고친다. */
export const TAG_ORDER = ['설정', '인물', '관계', '약속', '사건', '기타'];

const TERMINALS = '.!?。…~'; // guide.js findNegative의 문장 분리와 같게 유지
const CLOSERS = ')]"\'”’」』';

/** 노트 한 개의 text를 한 문장으로 정리. 이름·호칭은 그대로 두고 별표·공백·끝 마침표만 다듬는다. */
export function toSentence(text) {
  const s = String(text ?? '')
    .replace(/\*/g, '') // 바깥 *…* 지문이 중간에 끊기지 않게
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return '';
  // 닫는 괄호·따옴표 안쪽에 마침표가 있으면 그대로, 없으면 맨 뒤에 붙인다 → 문장 경계가 항상 생김
  let i = s.length - 1;
  while (i >= 0 && CLOSERS.includes(s[i])) i--;
  return i >= 0 && TERMINALS.includes(s[i]) ? s : s + '.';
}

function tagRank(tag) {
  const i = TAG_ORDER.indexOf(tag);
  return i === -1 ? TAG_ORDER.indexOf('기타') : i;
}

/**
 * @param {{text:string, tag?:string}[]} notes  넣을 노트만 (패널이 selected로 걸러서 넘김), 화면 순서대로
 * @param {{maxChars?:number}} [opts]
 * @returns {{text:string, length:number, overLimit:boolean, count:number}}
 *   length는 countChars 기준. 상한을 넘어도 자르지 않는다 (자르기는 사용자가).
 */
export function buildRecap(notes, opts) {
  const maxChars = normalizeMaxChars(opts?.maxChars);
  const sentences = (Array.isArray(notes) ? notes : [])
    .map((n, i) => ({ s: toSentence(n?.text), rank: tagRank(n?.tag), i }))
    .filter((x) => x.s)
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .map((x) => x.s);

  if (sentences.length === 0) return { text: '', length: 0, overLimit: false, count: 0 };

  const text = `*지금까지: ${sentences.join(' ')}*`;
  const length = countChars(text);
  return { text, length, overLimit: length > maxChars, count: sentences.length };
}
