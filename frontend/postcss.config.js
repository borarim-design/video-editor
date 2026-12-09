import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

/**
 * 카드뉴스 스타일 격리 플러그인.
 *
 * 카드뉴스 스튜디오의 `styles.css` 는 `body`·`:root` 같은 전역 선택자와
 * 156개의 클래스를 그대로 쓴다. 통합 앱에서 그대로 불러오면 모두비 컷 화면의
 * 배경·글꼴까지 바뀌므로, 카드뉴스 CSS 만 골라 모든 선택자 앞에 `.cn-scope`
 * 를 붙인다. 두 모드가 한 번들에서 서로의 스타일을 건드리지 않는다.
 */
const SCOPE = '.cn-scope';

function scopeSelector(selector) {
  return selector
    .split(',')
    .map((part) => {
      const sel = part.trim();
      if (!sel) return part;
      if (sel.startsWith(SCOPE)) return sel;
      if (sel === ':root' || sel === 'html' || sel === 'body' || sel === '#root') return SCOPE;
      if (/^html\s+body$/.test(sel)) return SCOPE;
      if (sel === '*') return `${SCOPE} *`;
      if (sel.startsWith('html ')) return `${SCOPE} ${sel.slice(5)}`;
      if (sel.startsWith('body ')) return `${SCOPE} ${sel.slice(5)}`;
      return `${SCOPE} ${sel}`;
    })
    .join(', ');
}

const cardnewsScope = () => ({
  postcssPlugin: 'cardnews-scope',
  Once(root, { result }) {
    const from = result?.opts?.from ?? '';
    if (!from.replace(/\\/g, '/').includes('cardnews/styles.css')) return;
    root.walkRules((rule) => {
      const parent = rule.parent;
      if (parent && parent.type === 'atrule' && /keyframes$/i.test(parent.name)) return;
      if (!rule.selector) return;
      rule.selector = scopeSelector(rule.selector);
    });
  },
});

cardnewsScope.postcss = true;

export default {
  // 카드뉴스 CSS 는 먼저 스코프를 붙이고, 그다음 Tailwind 가 나머지를 처리한다.
  plugins: [cardnewsScope(), tailwindcss(), autoprefixer()],
};
