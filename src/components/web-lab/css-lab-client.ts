// CSS 滑桿：同一份 HTML 放在 shadow DOM 裡（gu-log 的 CSS 進不去，示範的 CSS 也漏不出來），
// 滑桿拉到第幾格，就把前幾條 CSS 放進去。CSS 原文和每一格的說明都讀 build 時畫好的 DOM。

interface CardCopy {
  heading: string;
  big: string;
  unit: string;
  bars: string[];
  button: string;
  link: string;
  percent: string[];
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function buildCard(card: CardCopy) {
  const article = el('article', '', 'card');
  const big = el('p', card.big + ' ', 'big');
  big.append(el('small', card.unit));
  const bars = el('ul', '', 'bars');
  card.bars.forEach((text, index) => {
    const item = el('li', text);
    item.style.setProperty('--p', card.percent[index] ?? '0%');
    bars.append(item);
  });
  const link = el('a', card.link);
  link.href = '#';
  article.append(el('h2', card.heading), big, bars, el('button', card.button), link);
  return article;
}

export function setupCssLab(root: HTMLElement) {
  const host = root.querySelector<HTMLElement>('.web-lab-host')!;
  const view = root.querySelector<HTMLElement>('.web-lab-view')!;
  const code = root.querySelector<HTMLElement>('.web-lab-code')!;
  const none = root.querySelector<HTMLElement>('.web-lab-none')!;
  const say = root.querySelector<HTMLElement>('.web-lab-say')!;
  const slide = root.querySelector<HTMLInputElement>('input[type="range"]')!;
  const prev = root.querySelector<HTMLButtonElement>('.web-lab-prev')!;
  const next = root.querySelector<HTMLButtonElement>('.web-lab-next')!;
  const rules = [...root.querySelectorAll<HTMLElement>('.web-lab-rule[data-i]')];
  const says = [...root.querySelectorAll<HTMLElement>('.web-lab-text li')];
  const css = rules.map((rule) => rule.querySelector('pre')?.textContent ?? '');

  const shadow = host.attachShadow({ mode: 'open' });
  const style = el('style');
  shadow.append(style, buildCard(JSON.parse(host.dataset.card ?? '{}') as CardCopy));

  // 卡片比假瀏覽器高時整張縮小，不讓它出現捲軸。
  const fit = () => {
    host.style.removeProperty('zoom');
    const pad = getComputedStyle(view);
    const room = view.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom);
    const need = host.offsetHeight;
    if (need > room && room > 60)
      host.style.setProperty('zoom', String(Math.max(0.55, room / need)));
  };

  // 說明文字一格一格換，高度先撐到最長那格，下面的文章才不會跟著跳。
  const holdHeight = () => {
    say.style.minHeight = '';
    let tallest = 0;
    for (const line of says) {
      say.replaceChildren(...[...line.cloneNode(true).childNodes]);
      tallest = Math.max(tallest, say.offsetHeight);
    }
    say.style.minHeight = `${tallest}px`;
  };

  let current = 0;
  const set = (wanted: number) => {
    const n = Math.max(0, Math.min(css.length, wanted));
    current = n;
    slide.value = String(n);
    style.textContent = css.slice(0, n).join('\n');
    rules.forEach((rule, index) => {
      rule.classList.toggle('is-on', index < n);
      rule.classList.toggle('is-new', index === n - 1);
    });
    none.classList.toggle('is-gone', n > 0);
    say.replaceChildren(...[...says[n].cloneNode(true).childNodes]);
    view.classList.toggle('is-grey', n >= 2);
    prev.disabled = n === 0;
    next.disabled = n === css.length;
    const newest = rules[n - 1];
    if (newest && code.scrollHeight > code.clientHeight) {
      code.scrollTo({ top: Math.max(0, newest.offsetTop - 8), behavior: 'smooth' });
    } else {
      code.scrollTo({ top: 0 });
    }
    fit();
  };

  slide.addEventListener('input', () => set(Number(slide.value)));
  prev.addEventListener('click', () => set(current - 1));
  next.addEventListener('click', () => set(current + 1));

  let size = '';
  new ResizeObserver(() => {
    const now = `${root.clientWidth}x${view.clientHeight}`;
    if (now === size || !root.clientWidth) return;
    size = now;
    holdHeight();
    set(current);
  }).observe(root);
}
