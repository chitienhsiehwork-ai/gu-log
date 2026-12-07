/**
 * WebLab 按鈕和路線圖方塊上的字。build 時畫按鈕要用，瀏覽器端換按鈕字、畫路線圖也要用，
 * 所以只放短字串，兩種語言都會進前端的 JS。
 */
export const ROUTE_NODES = [
  'phone',
  'gate',
  'stat',
  'build',
  'fn',
  'vault',
  'github',
  'claude',
] as const;
export type RouteNode = (typeof ROUTE_NODES)[number];

export interface WebLabUi {
  play: string;
  pause: string;
  replay: string;
  prev: string;
  next: string;
  step: (n: number) => string;
  stageLabel: string;
  stepsLabel: string;
  region: string;
  nodes: Record<RouteNode, [string, string]>;
}

const ZH: WebLabUi = {
  play: '播放',
  pause: '暫停',
  replay: '重播',
  prev: '上一步',
  next: '下一步',
  step: (n) => `第 ${n} 步`,
  stageLabel: 'iPhone、Vercel、GitHub 之間的路線圖',
  stepsLabel: '跳到第幾步',
  region: 'Vercel 伺服器',
  nodes: {
    phone: ['iPhone', 'gu-meal App'],
    gate: ['登入保護', 'Vercel'],
    stat: ['靜態檔案', 'index.html'],
    build: ['建置', 'build'],
    fn: ['Vercel Functions', '/api/data・write'],
    vault: ['環境變數', 'GITHUB_TOKEN'],
    github: ['GitHub', '私人 repo'],
    claude: ['Claude／Codex', 'git push'],
  },
};

const EN: WebLabUi = {
  play: 'Play',
  pause: 'Pause',
  replay: 'Replay',
  prev: 'Previous step',
  next: 'Next step',
  step: (n) => `Step ${n}`,
  stageLabel: 'Route map between the iPhone, Vercel and GitHub',
  stepsLabel: 'Jump to a step',
  region: 'Vercel servers',
  nodes: {
    phone: ['iPhone', 'gu-meal app'],
    gate: ['Login wall', 'Vercel'],
    stat: ['Static files', 'index.html'],
    build: ['Build', 'build.mjs'],
    fn: ['Vercel Functions', '/api/data・write'],
    vault: ['Env variables', 'GITHUB_TOKEN'],
    github: ['GitHub', 'private repo'],
    claude: ['Claude / Codex', 'git push'],
  },
};

export function webLabUi(lang: string): WebLabUi {
  return lang === 'en' ? EN : ZH;
}
