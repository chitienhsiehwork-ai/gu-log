// 路線圖：一顆會講話的小球沿著線走，一步一句。步驟（走哪幾條線、誰在講話、說明）都讀
// build 時畫好的 <ol class="web-lab-text">；這裡只管版面、動畫和按鈕。
import { ROUTE_NODES, webLabUi } from './ui';
import type { RouteNode } from './ui';

type Box = [number, number, number, number];
type Pt = [number, number];
/** 線的端點：落在某個方塊上（方塊、x 比例、y 比例），或直接是舞台上的點（x 比例、null、y 比例）。 */
type Anchor = [RouteNode, number, number] | [number, null, number];
type Layout = Record<RouteNode | 'region', Box>;

interface Step {
  edges: Array<[string, number]>;
  pulse: RouteNode | null;
  color: string;
  tok: string;
  caption: HTMLElement;
}

// 方塊位置是舞台寬高的比例 [x, y, w, h]。寬舞台左右排，窄舞台上下排。
const WIDE: Layout = {
  region: [0.22, 0.04, 0.51, 0.92],
  phone: [0.02, 0.33, 0.165, 0.3],
  gate: [0.25, 0.4, 0.12, 0.19],
  stat: [0.4, 0.09, 0.145, 0.23],
  build: [0.565, 0.09, 0.145, 0.23],
  fn: [0.4, 0.4, 0.31, 0.19],
  vault: [0.4, 0.69, 0.31, 0.2],
  github: [0.775, 0.4, 0.2, 0.2],
  claude: [0.775, 0.08, 0.2, 0.2],
};
const TALL: Layout = {
  region: [0.02, 0.16, 0.96, 0.68],
  phone: [0.27, 0.015, 0.46, 0.11],
  gate: [0.31, 0.2, 0.38, 0.11],
  stat: [0.05, 0.35, 0.42, 0.11],
  build: [0.53, 0.35, 0.42, 0.11],
  fn: [0.05, 0.5, 0.9, 0.11],
  vault: [0.12, 0.67, 0.44, 0.11],
  github: [0.53, 0.865, 0.42, 0.12],
  claude: [0.05, 0.865, 0.42, 0.12],
};
const EDGES: Record<string, (wide: boolean) => Anchor[]> = {
  'phone-gate': (w) =>
    w
      ? [
          ['phone', 1, 0.5],
          ['gate', 0, 0.5],
        ]
      : [
          ['phone', 0.5, 1],
          ['gate', 0.5, 0],
        ],
  'gate-stat': (w) =>
    w
      ? [
          ['gate', 0.7, 0],
          ['stat', 0.2, 1],
        ]
      : [
          ['gate', 0.15, 1],
          ['stat', 0.55, 0],
        ],
  'gate-fn': (w) =>
    w
      ? [
          ['gate', 1, 0.5],
          ['fn', 0, 0.5],
        ]
      : [
          ['gate', 0.5, 1],
          ['fn', 0.5, 0],
        ],
  'fn-vault': (w) =>
    w
      ? [
          ['fn', 0.5, 1],
          ['vault', 0.5, 0],
        ]
      : [
          ['fn', 0.32, 1],
          ['vault', 0.5, 0],
        ],
  'fn-github': (w) =>
    w
      ? [
          ['fn', 1, 0.5],
          ['github', 0, 0.5],
        ]
      : [
          ['fn', 0.767, 1],
          ['github', 0.5, 0],
        ],
  'claude-github': (w) =>
    w
      ? [
          ['claude', 0.5, 1],
          ['github', 0.5, 0],
        ]
      : [
          ['claude', 1, 0.5],
          ['github', 0, 0.5],
        ],
  'github-build': (w) =>
    w
      ? [
          ['github', 0.25, 0],
          ['build', 1, 0.7],
        ]
      : [
          ['github', 1, 0.3],
          [0.965, null, 0.901],
          [0.965, null, 0.405],
          ['build', 1, 0.5],
        ],
  'build-stat': () => [
    ['build', 0, 0.5],
    ['stat', 1, 0.5],
  ],
};
const COLORS: Record<string, string> = {
  blue: 'var(--color-status-info)',
  gold: 'var(--color-analogy-accent)',
  green: 'var(--color-status-success)',
  red: 'var(--color-status-danger)',
};
const SVG_NS = 'http://www.w3.org/2000/svg';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[m]!);
// 估字寬：中日文一個字算滿格，英數字算六成。
const textWidth = (s: string, size: number) =>
  [...s].reduce((sum, ch) => sum + (ch.charCodeAt(0) > 0x2e80 ? size : size * 0.6), 0);
const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) *
  Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));

function readSteps(root: HTMLElement): Step[] {
  return [...root.querySelectorAll<HTMLLIElement>('.web-lab-text li')].map((li) => {
    const caption = li.cloneNode(true) as HTMLElement;
    return {
      edges: (li.dataset.edges ?? '')
        .split(/\s+/)
        .filter(Boolean)
        .map((id): [string, number] => (id.startsWith('-') ? [id.slice(1), -1] : [id, 1])),
      pulse: (li.dataset.pulse as RouteNode | undefined) ?? null,
      color: COLORS[li.dataset.color ?? 'blue'] ?? COLORS.blue,
      tok: li.querySelector('strong')?.textContent?.trim() ?? '',
      caption,
    };
  });
}

export function setupRouteLab(root: HTMLElement) {
  const ui = webLabUi(root.dataset.lang ?? 'zh');
  const en = root.dataset.lang === 'en';
  const stage = root.querySelector<HTMLElement>('.web-lab-stage')!;
  const cap = root.querySelector<HTMLElement>('.web-lab-cap')!;
  const prog = root.querySelector<HTMLElement>('.web-lab-prog')!;
  const bar = prog.querySelector<HTMLElement>('i')!;
  const playBtn = root.querySelector<HTMLButtonElement>('.web-lab-play')!;
  const prevBtn = root.querySelector<HTMLButtonElement>('.web-lab-prev')!;
  const nextBtn = root.querySelector<HTMLButtonElement>('.web-lab-next')!;
  const count = root.querySelector<HTMLElement>('.web-lab-count')!;
  const dots = root.querySelector<HTMLElement>('.web-lab-dots')!;
  const steps = readSteps(root);
  const svg = document.createElementNS(SVG_NS, 'svg');
  stage.append(svg);
  dots.replaceChildren(
    ...steps.map((_, index) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.textContent = String(index + 1);
      dot.setAttribute('aria-label', ui.step(index + 1));
      dot.addEventListener('click', () => {
        stopPlay();
        show(index, true);
      });
      return dot;
    })
  );

  let W = 0;
  let H = 0;
  let wide = true;
  let L: Layout = WIDE;
  let st = 0;
  let playing = false;
  let animating = false;
  let pending = false;
  let raf = 0;
  let timer = 0;

  const box = (id: RouteNode | 'region'): Box => {
    const f = L[id];
    return [f[0] * W, f[1] * H, f[2] * W, f[3] * H];
  };
  const pt = (a: Anchor): Pt => {
    if (a[1] === null) return [a[0] * W, a[2] * H];
    const b = box(a[0]);
    return [b[0] + a[1] * b[2], b[1] + a[2] * b[3]];
  };
  const edgePts = (id: string, dir: number) => {
    const p = EDGES[id](wide).map(pt);
    return dir < 0 ? p.reverse() : p;
  };
  const flat = (step: Step) =>
    step.edges.reduce<Pt[]>((all, [id, dir], index) => {
      const p = edgePts(id, dir);
      return all.concat(index ? p.slice(1) : p);
    }, []);
  const along = (pts: Pt[], t: number) => {
    const seg: number[] = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const len = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      seg.push(len);
      total += len;
    }
    let d = t * total;
    let i = 0;
    while (i < seg.length - 1 && d > seg[i]) d -= seg[i++];
    const f = seg[i] ? d / seg[i] : 0;
    const a = pts[i];
    const b = pts[i + 1] ?? a;
    const cur: Pt = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    return { cur, done: pts.slice(0, i + 1).concat([cur]) };
  };

  const fontSizes = () => (wide && W >= 700 ? [14, 11.5] : [13, 10.5]);
  // 方塊分兩層畫：底框在小球走過的線下面，字在線上面（字有一圈底色描邊），
  // 小球穿過方塊時線不會被框蓋住，字也不會被線劃過去。
  const nodeSvg = (id: RouteNode, lit: boolean, color: string) => {
    const [x, y, w, h] = box(id);
    const [label, sub] = ui.nodes[id];
    const [f1, f2] = fontSizes();
    const s1 = Math.min(f1, ((w - 10) / textWidth(label, f1)) * f1);
    const s2 = Math.min(f2, ((w - 10) / textWidth(sub, f2)) * f2);
    const cx = x + w / 2;
    const cy = y + h / 2;
    const accent =
      id === 'vault' ? COLORS.gold : id === 'claude' ? COLORS.red : lit ? color : COLORS.blue;
    const cls = `wl-node${lit ? ' is-lit' : ''}${id === 'vault' ? ' is-vault' : ''}`;
    return [
      `<g class="${cls}" style="--wl-c:${accent}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="11"/></g>`,
      `<g class="${cls}"><text class="wl-n1" x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="${s1}">${esc(label)}</text>
      <text class="wl-n2" x="${cx}" y="${cy + s2 + 5}" text-anchor="middle" font-size="${s2}">${esc(sub)}</text></g>`,
    ];
  };

  // 對白框跟著小球走，但「放在小球哪一邊」整步只選一次，走的時候不會跳來跳去。
  // 選的時候避開方塊上的字、小球自己，和這一步要走的整條線。
  const chooseOffset = (path: Pt[], lw: number, around?: Box): Pt => {
    const lh = 24;
    const [f1, f2] = fontSizes();
    const words: Box[] = ROUTE_NODES.map((id) => {
      const [x, y, w, h] = box(id);
      const tw = Math.min(w, Math.max(...ui.nodes[id].map((s) => textWidth(s, f1))) + 10);
      return [x + w / 2 - tw / 2 - 3, y + h / 2 - f1 - 9, tw + 6, f1 + f2 + 22];
    });
    // 「Vercel 伺服器」是一直都在的小字，被蓋到很顯眼，所以重重扣分。
    const region = regionWords();
    for (let i = 0; i < 20; i++) words.push(region);
    const boxes = ROUTE_NODES.map(box);
    const line: Pt[] = [];
    for (let t = 0; t <= 1.0001; t += 0.04) line.push(along(path, t).cur);
    // 小球停下來之後讀者才會讀說明，所以終點那一格的位置最要緊。
    const samples = [0, 0.25, 0.5, 0.75, 1].map((t): [Pt, number] => [
      along(path, t).cur,
      t === 1 ? 6 : t === 0.75 ? 2 : 1,
    ]);
    // 候選位置：小球四周一整片格點，加上原地閃那一步的方塊四邊。離小球越遠扣越多分，
    // 所以沒東西擋的時候會貼在小球旁邊；蓋到字、蓋到這一步要走的線，扣得更重。
    const offsets: Pt[] = [];
    const reach = lw / 2 + 40;
    for (let oy = -54; oy <= 54; oy += 6)
      for (let ox = -reach; ox <= reach; ox += 8) offsets.push([ox, oy]);
    if (around) {
      const [tx, ty] = path[path.length - 1];
      const [bx, by, bw, bh] = around;
      offsets.push(
        [bx + bw / 2 - tx, by - 16 - ty],
        [bx + bw / 2 - tx, by + bh + 16 - ty],
        [bx - lw / 2 - 8 - tx, by + bh / 2 - ty],
        [bx + bw + lw / 2 + 8 - tx, by + bh / 2 - ty]
      );
    }
    const totalWeight = samples.reduce((sum, [, weight]) => sum + weight, 0);
    let best: Pt = [0, -30];
    let bestScore = Infinity;
    for (const off of offsets) {
      let score = Math.hypot(off[0], off[1]) * 40 * totalWeight;
      // 舞台邊會把對白框往內推。推的量整段一樣就沒事（框跟著小球平移）；
      // 推的量一路在變，框就會停在邊上、等小球走遠才跟上，看起來像在晃。
      const shifts: Pt[] = [];
      for (const [[px, py], weight] of samples) {
        if (score >= bestScore) break;
        const [cx, cy] = clampLabel(px + off[0], py + off[1], lw, lh);
        shifts.push([cx - px - off[0], cy - py - off[1]]);
        const rect: Box = [cx - lw / 2, cy - lh / 2, lw, lh];
        let cost = words.reduce((sum, b) => sum + overlap(rect, b), 0) * 40;
        cost += boxes.reduce((sum, b) => sum + overlap(rect, b), 0) * 0.5;
        cost += overlap(rect, [px - 15, py - 15, 30, 30]) * 60;
        cost += line.filter(([lx, ly]) => overlap(rect, [lx - 3, ly - 3, 6, 6]) > 0).length * 400;
        score += cost * weight;
      }
      if (shifts.length < samples.length) continue; // 半路就已經比目前最好的差
      const spread = (k: 0 | 1) =>
        Math.max(...shifts.map((p) => p[k])) - Math.min(...shifts.map((p) => p[k]));
      score += (spread(0) + spread(1)) * 600 * totalWeight;
      if (score < bestScore) {
        bestScore = score;
        best = off;
      }
    }
    return best;
  };
  // 「Vercel 伺服器」幾個字：寬舞台放左上角；窄舞台縮小一點放左下角，
  // iPhone 正下方和 GitHub 上方都要留給對白框。
  const regionSize = () => (wide ? 13 : 11);
  const regionLabel = (): Box => {
    const r = box('region');
    const w = textWidth(ui.region, regionSize()) + 6;
    return [r[0] + 8, wide ? r[1] + 4 : r[1] + r[3] - 24, w, 20];
  };
  // 「Vercel 伺服器」實際畫出來佔的位置（量不到就用估的），對白框要避開它。
  const regionWords = (): Box => {
    try {
      const b = svg.querySelector<SVGTextElement>('.wl-region text')?.getBBox();
      if (b && b.width) return [b.x - 4, b.y - 2, b.width + 8, b.height + 4];
    } catch {
      // 還沒排版（例如藏起來的時候）就量不到，改用估的。
    }
    const [rx, ry, rw, rh] = regionLabel();
    return [rx - 6, ry - 3, rw + 12, rh + 6];
  };
  const clampLabel = (x: number, y: number, lw: number, lh: number): Pt => [
    Math.max(lw / 2 + 4, Math.min(W - lw / 2 - 4, x)),
    Math.max(lh / 2 + 4, Math.min(H - lh / 2 - 4, y)),
  ];

  const draw = (step: Step) => {
    const lit = new Set<string>(step.pulse ? [step.pulse] : []);
    step.edges.forEach(([id]) => id.split('-').forEach((n) => lit.add(n)));
    const r = box('region');
    const [lx, ly] = regionLabel();
    let h = `<g class="wl-region"><rect x="${r[0]}" y="${r[1]}" width="${r[2]}" height="${r[3]}" rx="16"/>
      <text x="${lx + 3}" y="${ly + 15}" style="font-size:${regionSize()}px">${esc(ui.region)}</text></g>`;
    h += Object.keys(EDGES)
      .map((id) => `<polyline class="wl-edge" points="${edgePts(id, 1).join(' ')}"/>`)
      .join('');
    const nodes = ROUTE_NODES.map((id) => nodeSvg(id, lit.has(id), step.color));
    h += nodes.map(([frame]) => frame).join('');
    h += `<polyline class="wl-trail" style="--wl-c:${step.color}"/>`;
    h += nodes.map(([, words]) => words).join('');
    if (step.pulse) {
      const [x, y, w, hh] = box(step.pulse);
      h += `<rect class="wl-ring" x="${x}" y="${y}" width="${w}" height="${hh}" rx="11"/>`;
    }
    const c = step.pulse ? COLORS.gold : step.color;
    h += `<g class="wl-tok" style="--wl-c:${c}"><circle class="wl-halo" r="17"/><circle r="7.5"/></g>`;
    h += `<g class="wl-lab" style="--wl-c:${c}"><rect y="-12" height="24" rx="12"/><text y="4.5" text-anchor="middle"></text></g>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = h;
  };

  const show = (index: number, animate: boolean) => {
    cancelAnimationFrame(raf);
    animating = false;
    st = index;
    const step = steps[st];
    draw(step);
    cap.replaceChildren(...[...step.caption.cloneNode(true).childNodes]);
    updateControls();

    const tok = svg.querySelector('.wl-tok')!;
    const trail = svg.querySelector('.wl-trail')!;
    const lab = svg.querySelector('.wl-lab')!;
    const label = lab.querySelector('text')!;
    label.textContent = step.tok;
    let tw = 0;
    try {
      tw = label.getComputedTextLength();
    } catch {
      tw = 0;
    }
    const lw = Math.ceil((tw || textWidth(step.tok, 13)) + 22);
    const pill = lab.querySelector('rect')!;
    pill.setAttribute('x', String(-lw / 2));
    pill.setAttribute('width', String(lw));

    const path: Pt[] = step.pulse
      ? (() => {
          const [x, y, w] = box(step.pulse);
          return [[x + w - 14, y]];
        })()
      : flat(step);
    const off = chooseOffset(
      path.length > 1 ? path : [path[0], path[0]],
      lw,
      step.pulse ? box(step.pulse) : undefined
    );
    const put = (t: number) => {
      const r = path.length > 1 ? along(path, t) : { cur: path[0], done: [] as Pt[] };
      tok.setAttribute('transform', `translate(${r.cur[0]},${r.cur[1]})`);
      const [lx, ly] = clampLabel(r.cur[0] + off[0], r.cur[1] + off[1], lw, 24);
      lab.setAttribute('transform', `translate(${lx},${ly})`);
      if (r.done.length > 1) trail.setAttribute('points', r.done.join(' '));
    };
    if (!animate || reduceMotion.matches || path.length < 2) {
      put(1);
      return;
    }
    const duration = 700 + path.length * 350;
    const t0 = performance.now();
    animating = true;
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / duration);
      put(t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
        return;
      }
      animating = false;
      if (pending) {
        pending = false;
        layout();
      }
    };
    raf = requestAnimationFrame(tick);
  };

  const last = steps.length - 1;
  const updateControls = () => {
    prevBtn.disabled = st === 0;
    nextBtn.disabled = st === last;
    playBtn.textContent = playing ? ui.pause : st === last ? ui.replay : ui.play;
    count.textContent = `${st + 1} / ${steps.length}`;
    [...dots.children].forEach((dot, index) => {
      if (index === st) dot.setAttribute('aria-current', 'step');
      else dot.removeAttribute('aria-current');
    });
  };

  // 自動播放時每一步停多久：照說明的字數給閱讀時間。
  const dwell = (step: Step) => {
    const chars = (step.tok + (step.caption.textContent ?? '')).length;
    return Math.max(4500, 1800 + chars * (en ? 45 : 110));
  };
  const stopPlay = () => {
    playing = false;
    clearTimeout(timer);
    prog.classList.remove('is-on');
    bar.style.transition = 'none';
    bar.style.width = '0';
    updateControls();
  };
  const run = () => {
    if (!playing) return;
    show(st, true);
    const ms = dwell(steps[st]);
    prog.classList.add('is-on');
    bar.style.transition = 'none';
    bar.style.width = '0';
    void bar.offsetWidth;
    bar.style.transition = `width ${ms}ms linear`;
    bar.style.width = '100%';
    timer = window.setTimeout(() => {
      if (st < last) {
        st++;
        run();
      } else stopPlay();
    }, ms);
  };

  playBtn.addEventListener('click', () => {
    if (playing) return stopPlay();
    if (st === last) st = 0;
    playing = true;
    run();
  });
  prevBtn.addEventListener('click', () => {
    stopPlay();
    show(Math.max(0, st - 1), true);
  });
  nextBtn.addEventListener('click', () => {
    stopPlay();
    show(Math.min(last, st + 1), true);
  });

  // 說明高度撐到最長那步，換步時下面的文章不會上下跳。
  const holdCaption = () => {
    cap.style.minHeight = '';
    let tallest = 0;
    for (const step of steps) {
      cap.replaceChildren(...[...step.caption.cloneNode(true).childNodes]);
      tallest = Math.max(tallest, cap.offsetHeight);
    }
    cap.style.minHeight = `${tallest}px`;
  };
  const layout = () => {
    W = stage.clientWidth;
    H = stage.clientHeight;
    wide = W >= 500 && W / H >= 1.25;
    L = wide ? WIDE : TALL;
    holdCaption();
    show(st, false);
  };

  let size = '';
  new ResizeObserver(() => {
    const now = `${stage.clientWidth}x${stage.clientHeight}`;
    if (!stage.clientWidth || now === size) return;
    size = now;
    if (animating) pending = true;
    else layout();
  }).observe(stage);
  // 捲出畫面就停，不在讀者看不到的地方偷播。
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && playing) stopPlay();
  }).observe(root);
}
