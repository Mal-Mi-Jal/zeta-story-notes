// 다시 넣기 가이드: 고정 팁 + 미리보기 검사 힌트 + 글자 수 (순수 함수). 근거: plan.md 4장 4번.
// 힌트 규칙을 추가하려면 MESSAGES에 문구, getHints에 검사 한 덩어리를 더한다.

export const DEFAULT_MAX_CHARS = 300;
export const MAX_NOTES = 5;
export const REPEAT_MIN = 3;

/** 고정 팁의 유일한 출처. 패널은 이 배열을 그린다. 커뮤니티 경험담 기반 — "알려진 방법"으로만 표현. */
export const FIXED_TIPS = [
  '명령("~해라", "~하지 마")보다 사실 서술("하린은 존댓말을 쓴다")이 자연스럽게 이어진다고 알려져 있어요.',
  '막고 싶은 행동은 이유와 함께 긍정형으로 써 보세요. 예: "하린은 욕설을 극도로 싫어해 쓰지 않는다."',
  '한 번에 3~5개, 지금 장면에 필요한 것만 넣어 보세요. 매 턴이 아니라 이야기가 샐 때만 (보내는 것도 대화 1턴을 써요 — 무료 이용은 대화 횟수가 제한될 수 있어요).',
  '이름·호칭은 정확히 같은 표기로 써 주세요. 표기가 바뀌면 다른 인물로 처리되는 경우가 보고됐어요.',
  '같은 단어를 여러 번 반복하지 않는 게 좋아요. 키워드에 집착하게 될 수 있다는 경험담이 있어요.',
];

export const MESSAGES = {
  NEGATIVE: '"~하지 않는다"보다 긍정형+이유로 바꿔 보세요.',
  TOO_LONG: '길면 핵심이 묻힐 수 있어요. 지금 장면에 필요한 것만 남겨 보세요.',
  REPEAT: '같은 단어가 여러 번 나와요. 반복을 줄여 보세요.',
  TOO_MANY: '한 번에 3~5개를 권장해요.',
  QUOTE_LIKE: "대사를 그대로 넣으면 캐릭터가 같은 말을 되풀이할 수 있어요. '아이리엘은 교장이다'처럼 사실 한 줄로 바꿔 보세요.",
};

// QUOTE_LIKE: 아래 3개 중 2개 이상이면 대사처럼 보는 것으로 판단 (plan.md 4장 6번)
export const QUOTE_LONG_CHARS = 80;
const QUOTE_MARKS_RE = /["'“”‘’「」『』]/;
const SPEECH_END_RE = /[요!?~]$/;
const TRAILING_RE = /["'“”‘’「」『』)\].…\s*]+$/; // 끝의 닫는 따옴표·괄호·마침표·별표는 떼고 본다
const WHERE_CHARS = 20;

const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('ko', { granularity: 'grapheme' }) : null;

/** 상한 인자: 양수가 아니면(0·음수·NaN·없음) 기본값 */
export function normalizeMaxChars(v) {
  return Number.isFinite(v) && v > 0 ? v : DEFAULT_MAX_CHARS;
}

/** 사용자가 보는 글자 수 (이모지·결합 문자 1자). 글자 수는 이 함수 하나로만 센다. */
export function countChars(text) {
  const s = String(text ?? '');
  if (!segmenter) return [...s].length;
  let n = 0;
  for (const _ of segmenter.segment(s)) n++;
  return n;
}

// 명령·금지형은 이유가 있어도 표시. 서술 부정형(않는다)만 이유가 붙으면 권장 형태로 보고 넘긴다.
const COMMAND_RE = /하지\s*마|하지\s*말|금지/;
const DESCRIBE_NEG_RE = /않는다/;
const REASON_RE = /때문|므로|니까|라서|해서|싫어해|좋아해|싫어하여|좋아하여/;
const NOT_REASON_RE = /계속해서|이어서|일어서서|앉아서|대해서|관해서|위해서|통해서|의해서|따라서/g; // 이유가 아닌 "~서"
const IGNORE_WORDS = new Set(['지금까지']);
// 단어 끝 조사. 떼고 남은 말이 2글자 이상일 때만 후보로.
// SURE: 거의 항상 조사 → 동률이면 뗀 형태(하린은 → 하린).
// UNSURE: 명사 끝 글자일 수도 있음(고양이, 사과) → 동률이면 원형.
const SURE_PARTICLES = ['에서는', '에게는', '으로는', '에게서', '과는', '와는', '에는', '로는', '에게', '한테', '께서', '에서', '으로', '이랑', '까지', '부터', '처럼', '보다',
  '은', '는', '을', '를'];
const UNSURE_PARTICLES = ['이', '가', '의', '와', '과', '도', '만', '에', '로', '랑'];
const RANK = { UNSURE: 0, WORD: 1, SURE: 2 };

function findNegative(text) {
  // 문장 끝은 recap.js TERMINALS와 같게 유지
  for (const sentence of text.split(/[.!?。…~\n]+/)) {
    const cmd = sentence.match(COMMAND_RE);
    if (cmd) return cmd[0];
    const neg = sentence.match(DESCRIBE_NEG_RE);
    if (neg && !REASON_RE.test(sentence.replace(NOT_REASON_RE, ''))) return neg[0];
  }
  return null;
}

/** 단어 하나의 후보 → 순위. "고양이" → {고양이: WORD, 고양: UNSURE}, "하린은" → {하린은: WORD, 하린: SURE}. */
function candidates(word) {
  const out = new Map([[word, RANK.WORD]]);
  const strip = (list, rank) => {
    for (const p of list) {
      if (word.endsWith(p) && countChars(word) - countChars(p) >= 2) {
        const stem = word.slice(0, -p.length);
        out.set(stem, Math.max(out.get(stem) ?? -1, rank));
      }
    }
  };
  strip(SURE_PARTICLES, RANK.SURE);
  strip(UNSURE_PARTICLES, RANK.UNSURE);
  return out;
}

/** 3번 이상 나온 후보 중 가장 많이 나온 것. 같으면 순위(SURE > WORD > UNSURE), 그다음 먼저 나온 것. */
function mostRepeated(text) {
  const stats = new Map(); // 후보 → { c: 횟수, r: 가장 높은 순위 }
  for (const w of text.match(/[\p{L}\p{N}]+/gu) ?? []) {
    if (IGNORE_WORDS.has(w)) continue;
    for (const [cand, rank] of candidates(w)) {
      if (countChars(cand) < 2) continue;
      const s = stats.get(cand) ?? { c: 0, r: -1 };
      stats.set(cand, { c: s.c + 1, r: Math.max(s.r, rank) });
    }
  }
  let best = null;
  for (const [w, s] of stats) {
    if (s.c < REPEAT_MIN) continue;
    if (!best || s.c > best.c || (s.c === best.c && s.r > best.r)) best = { w, ...s };
  }
  return best?.w ?? null;
}

function graphemes(s) {
  return segmenter ? Array.from(segmenter.segment(s), (x) => x.segment) : [...s];
}

/** 대사처럼 보이는지: 80자 초과 · 요/!/?/~ 끝 · 따옴표 포함 중 2개 이상 */
export function isQuoteLike(text) {
  const s = String(text ?? '').trim();
  if (!s) return false;
  const score =
    (countChars(s) > QUOTE_LONG_CHARS) +
    SPEECH_END_RE.test(s.replace(TRAILING_RE, '')) +
    QUOTE_MARKS_RE.test(s);
  return score >= 2;
}

/** 검사 대상: notes가 있으면 각 노트 text, 없으면 미리보기에서 "*지금까지: …*" 껍데기를 뗀 문장 */
function findQuoteLike(text, notes) {
  const units = Array.isArray(notes)
    ? notes.map((n) => String(n?.text ?? '').trim())
    : [text.trim().replace(/^\*?\s*지금까지:\s*/, '').replace(/\*$/, '').trim()];
  const hit = units.find(isQuoteLike);
  if (!hit) return null;
  const g = graphemes(hit);
  return g.length > WHERE_CHARS ? g.slice(0, WHERE_CHARS).join('') + '…' : hit;
}

/**
 * @param {string} text  미리보기 편집칸의 현재 문장 (사용자가 고친 것 포함)
 * @param {{noteCount?:number, maxChars?:number, notes?:{text:string}[]}} [opts]
 *   notes: 고른 노트 (있으면 QUOTE_LIKE를 노트별로 검사)
 * @returns {{code:'NEGATIVE'|'TOO_LONG'|'REPEAT'|'TOO_MANY'|'QUOTE_LIKE', message:string, where:string|null}[]}
 */
export function getHints(text, opts) {
  const t = String(text ?? '');
  const maxChars = normalizeMaxChars(opts?.maxChars);
  const noteCount = Number.isFinite(opts?.noteCount) ? opts.noteCount : 0;
  const hints = [];
  const add = (code, where = null) => hints.push({ code, message: MESSAGES[code], where });

  const neg = findNegative(t);
  if (neg) add('NEGATIVE', neg);
  const len = countChars(t);
  if (len > maxChars) add('TOO_LONG', `${len}/${maxChars}자`);
  const rep = mostRepeated(t);
  if (rep) add('REPEAT', rep);
  if (noteCount > MAX_NOTES) add('TOO_MANY', `${noteCount}개 선택`);
  const quote = findQuoteLike(t, opts?.notes);
  if (quote) add('QUOTE_LIKE', quote);
  return hints;
}
