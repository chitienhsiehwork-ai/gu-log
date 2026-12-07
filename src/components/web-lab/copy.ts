/**
 * WebLab 的文案和情境資料。元件在 build 時挑一種語言畫進 HTML，瀏覽器端的程式只讀畫好的 DOM，
 * 所以這份不會進前端的 JS。
 *
 * 路線圖的一步：`edges` 是這一步走過的線，用空白隔開，照順序走；前面加 `-` 代表反方向走
 * （例如 `-gate-stat` 是從 stat 走回 gate）。`pulse` 是原地閃一下的方塊。兩個至少要有一個。
 * 文字裡的 `x` 會畫成行內程式碼。
 */
import { WEB_LAB_EN } from './copy-en';
import { WEB_LAB_ZH } from './copy-zh';

export const ROUTE_SCENARIOS = ['open', 'read', 'write', 'claude', 'deploy'] as const;
export type RouteScenario = (typeof ROUTE_SCENARIOS)[number];
export type WebLabScenario = 'css' | RouteScenario;

export type StepColor = 'blue' | 'gold' | 'green' | 'red';

export interface RouteStep {
  edges?: string;
  pulse?: string;
  color: StepColor;
  tok: string;
  text: string;
}

export interface WebLabCopy {
  css: {
    title: string;
    hint: string;
    url: string;
    browserLabel: string;
    codeLabel: string;
    none: string;
    sliderLabel: string;
    fewer: string;
    more: string;
    card: {
      heading: string;
      big: string;
      unit: string;
      bars: [string, string];
      button: string;
      link: string;
    };
    why: string[];
    /** 每一格是 [粗體開頭, 後面的說明]，第 0 格是一條 CSS 都還沒加的時候。 */
    say: [string, string][];
  };
  route: Record<RouteScenario, { title: string; hint: string; steps: RouteStep[] }>;
}

/** 七條 CSS 本身是程式碼，兩種語言共用；`why`、`say` 照順序對應。 */
export const CSS_RULES = [
  `.card {\n  font-family: system-ui, "PingFang TC", sans-serif;\n}`,
  `.card {\n  background: #fff;\n  padding: 18px;\n  border-radius: 16px;\n  box-shadow: 0 4px 16px #0002;\n  max-width: 300px;\n}`,
  `.card h2 {\n  font-size: 15px;\n  font-weight: 500;\n  color: #666;\n  margin: 0;\n}`,
  `.big {\n  font-size: 44px;\n  font-weight: 700;\n  margin: 2px 0 10px;\n}`,
  `.bars { padding: 0; margin: 0 0 12px; }\n.bars li {\n  list-style: none;\n  margin: 6px 0;\n  padding: 5px 12px;\n  border-radius: 99px;\n  background: linear-gradient(90deg,\n    #d9cdf0 var(--p), #eee 0);\n}`,
  `button {\n  background: #6b4ca0;\n  color: #fff;\n  border: 0;\n  border-radius: 99px;\n  height: 44px;\n  padding: 0 22px;\n  font: inherit;\n}`,
  `a {\n  margin-left: 12px;\n  color: #6b4ca0;\n  text-decoration: none;\n}`,
] as const;

/** 示範卡片兩條進度條的長度，寫在 HTML 的 style="--p:…" 裡。 */
export const CARD_BAR_PERCENT = ['72%', '40%'] as const;

export function webLabCopy(lang: 'zh' | 'en'): WebLabCopy {
  return lang === 'en' ? WEB_LAB_EN : WEB_LAB_ZH;
}
