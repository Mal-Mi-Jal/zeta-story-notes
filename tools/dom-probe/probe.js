// 0단계용 임시 도구: zeta 대화 iframe(frame.pingpong.ai) 안의 화면 "구조"만 모은다.
// 문장 내용은 모으지 않고 글자 수로만 바꾼다. 외부로 아무것도 보내지 않는다.
// 사용: 대화방을 연 상태에서 화면 오른쪽 아래 [구조 복사] 버튼 → 클립보드에 복사됨 → 대화창에 붙여 넣기.
(() => {
  if (window.top === window) return; // iframe 안에서만

  const MAX_DEPTH = 14;
  const MAX_CHILDREN = 6;

  function label(el) {
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 6).join('.') : '';
    const attrs = [...el.attributes]
      .filter(a => /^(data-|role$|aria-label$|aria-role$|id$|contenteditable$|placeholder$|type$|name$)/.test(a.name))
      .map(a => `${a.name}="${a.name === 'placeholder' || a.name === 'aria-label' ? a.value.slice(0, 20) : a.value.slice(0, 40)}"`)
      .join(' ');
    return `<${el.tagName.toLowerCase()}${cls ? ' .' + cls : ''}${attrs ? ' ' + attrs : ''}>`;
  }

  function textInfo(el) {
    const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join('');
    return own ? ` [텍스트 ${own.length}자]` : '';
  }

  function walk(el, depth, out) {
    if (depth > MAX_DEPTH) return;
    if (['SCRIPT', 'STYLE', 'SVG', 'PATH', 'NOSCRIPT'].includes(el.tagName)) return;
    out.push('  '.repeat(depth) + label(el) + textInfo(el));
    const kids = [...el.children];
    kids.slice(0, MAX_CHILDREN).forEach(k => walk(k, depth + 1, out));
    if (kids.length > MAX_CHILDREN) out.push('  '.repeat(depth + 1) + `… (+${kids.length - MAX_CHILDREN}개 형제 생략)`);
  }

  function styleOf(el) {
    const s = getComputedStyle(el);
    return `bg=${s.backgroundColor} color=${s.color} radius=${s.borderRadius} font=${s.fontSize}/${s.fontWeight}`;
  }

  function collect() {
    const out = [];
    out.push('# 위치: ' + location.origin + location.pathname);
    out.push('# 입력칸 후보');
    document.querySelectorAll('textarea, [contenteditable="true"], input[type="text"]').forEach(e => {
      out.push(label(e) + ' :: ' + styleOf(e));
    });
    out.push('# 버튼 (aria-label 있는 것)');
    document.querySelectorAll('button[aria-label]').forEach(b => out.push(label(b)));
    out.push('# 텍스트가 긴 블록 (말풍선 후보, 위에서 6개)');
    const blocks = [...document.querySelectorAll('body *')]
      .filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 15))
      .slice(0, 6);
    blocks.forEach(b => {
      const chain = [];
      let n = b;
      for (let i = 0; i < 8 && n && n !== document.body; i++) { chain.push(label(n)); n = n.parentElement; }
      out.push(chain.join(' < ') + textInfo(b) + ' :: ' + styleOf(b));
    });
    out.push('# 전체 트리 (일부)');
    walk(document.body, 0, out);
    return out.join('\n');
  }

  const btn = document.createElement('button');
  btn.textContent = '구조 복사';
  Object.assign(btn.style, {
    position: 'fixed', right: '12px', bottom: '120px', zIndex: 2147483647,
    background: '#6728ff', color: '#fff', border: 'none', borderRadius: '6px',
    padding: '8px 12px', fontSize: '12px', cursor: 'pointer'
  });
  btn.addEventListener('click', async () => {
    const text = collect();
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = '복사됨 ✓';
    } catch (e) {
      console.log(text);
      btn.textContent = '콘솔에 출력됨';
    }
    setTimeout(() => (btn.textContent = '구조 복사'), 2000);
  });
  document.documentElement.appendChild(btn);
})();
