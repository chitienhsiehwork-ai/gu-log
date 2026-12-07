import type { WebLabCopy } from './copy';

export const WEB_LAB_ZH: WebLabCopy = {
  css: {
    title: 'CSS 一條一條加',
    hint: '拉滑桿，一次多加一條 CSS',
    url: 'gu-meal 示範頁（數字是範例）',
    browserLabel: '示範用的瀏覽器視窗',
    codeLabel: '已經加上的 CSS',
    none: '還沒有任何 CSS，按 › 加第一條',
    sliderLabel: '加上幾條 CSS',
    fewer: '少一條 CSS',
    more: '多一條 CSS',
    card: {
      heading: '今天還可以吃',
      big: '1,240',
      unit: '大卡',
      bars: ['蛋白質 72 / 100 g', '膳食纖維 10 / 25 g'],
      button: '記一餐',
      link: '看全部營養素',
    },
    why: [
      '換字型：預設的襯線字換成黑體',
      '變成卡片：白底、內距、圓角、影子',
      '標題縮小、變灰，讓位給數字',
      '數字放大，這頁的主角',
      '清單變進度條，長度用 HTML 裡的 --p',
      '按鈕變成 gu-meal 的紫色膠囊',
      '連結去掉底線，改成同一個紫色',
    ],
    say: [
      [
        '0 條 CSS。',
        '這就是瀏覽器拿到純 HTML 的樣子：襯線字（筆畫尾端帶小勾的字）、黑點清單、灰色按鈕、藍色底線連結。東西都在，只是沒人打扮。',
      ],
      ['1 條。', '只換字型，整頁就從論文的感覺變成 App 的感覺。'],
      ['2 條。', '同樣的內容，有了底色、圓角和影子，看起來就是一張卡片。'],
      ['3 條。', '標題退成小灰字。CSS 有一大半的工作，就是決定誰大誰小。'],
      ['4 條。', '數字放大，眼睛第一個看到的就是它。'],
      ['5 條。', 'HTML 裡的 `style="--p:72%"` 原本什麼都沒做，現在被 CSS 拿來當進度條的長度。'],
      ['6 條。', '按鈕換成膠囊。gu-meal 頁面上的按鈕真的就是 44 px 高、這個紫色。'],
      [
        '7 條，完成。',
        'HTML 一個字都沒改。拉回 0 條比比看：骨架（HTML）是同一副，換的只有外觀（CSS）。',
      ],
    ],
  },
  route: {
    open: {
      title: '打開網站',
      hint: '按播放，看 iPhone 怎麼拿到整份頁面',
      steps: [
        {
          edges: 'phone-gate',
          color: 'blue',
          tok: 'iPhone：首頁拿來',
          text: 'ShroomDog 在 iPhone 打開 gu-meal，手機跟 Vercel（放網站的雲端主機）要首頁。',
        },
        {
          pulse: 'gate',
          color: 'gold',
          tok: '登入保護：哪位？',
          text: 'Vercel 的登入保護（`Deployment Protection`）先確認 ShroomDog 登入過。沒登入，後面的東西一個都拿不到。',
        },
        {
          edges: 'gate-stat',
          color: 'green',
          tok: '登入保護：放行',
          text: '確認過了，放行。靜態檔案（static files）就是做好擺著的現成檔案，誰來要都給同一份。',
        },
        {
          edges: '-gate-stat -phone-gate',
          color: 'green',
          tok: '靜態檔案：食譜拿去',
          text: '`index.html` 整包送到 iPhone，頁面的程式也包在裡面。網頁送來的是「食譜」：程式碼本身，拿到的人每一行都翻得到。',
        },
        {
          pulse: 'phone',
          color: 'gold',
          tok: 'iPhone：照食譜開煮',
          text: 'iPhone 照著食譜現煮出畫面。gu-meal 的 App 還會把這份食譜存在手機裡：下次打開先用存著的，一邊再去問 Vercel 有沒有新版，所以幾乎不用等。',
        },
      ],
    },
    read: {
      title: '讀最新資料：/api/data',
      hint: '按播放，看資料怎麼從 GitHub 回到 iPhone',
      steps: [
        {
          edges: 'phone-gate gate-fn',
          color: 'blue',
          tok: '頁面：有新的嗎？',
          text: '頁面去敲 `/api/data` 這個 `endpoint`（後端開給人敲的網址）：「我手上是這一版的資料，有比較新的嗎？」',
        },
        {
          pulse: 'fn',
          color: 'gold',
          tok: 'Function：我來處理',
          text: '`/api/data` 背後是一個 Function（Vercel 文件叫 Vercel Functions，以前叫 Serverless Functions）：一小段只在伺服器上跑、不會送到手機的程式，有人來敲才醒來。登入在門口已經檢查過了，它直接開工。',
        },
        {
          edges: '-fn-vault',
          color: 'gold',
          tok: '環境變數：鑰匙借你',
          text: '環境變數（`Environment Variables`）是伺服器上的保險箱，鑰匙不寫進程式碼。Function 從裡面拿出 `GITHUB_TOKEN` 這把鑰匙。',
        },
        {
          edges: 'fn-github',
          color: 'gold',
          tok: 'Function：最新的給我',
          text: 'Function 帶著鑰匙去問 GitHub：私人 repo（放檔案的倉庫）最新一次存檔（commit）是哪一筆？',
        },
        {
          edges: '-fn-github',
          color: 'green',
          tok: 'GitHub：拿去',
          text: 'GitHub 把資料打包送回來。Function 還醒著的話，同一版資料會先記著，下次不用整包重新下載。',
        },
        {
          edges: '-gate-fn -phone-gate',
          color: 'green',
          tok: 'Function：資料給你',
          text: '只有資料回到 iPhone，鑰匙留在 Vercel。畫面上的數字就更新了。',
        },
      ],
    },
    write: {
      title: '在 App 記一餐：/api/write',
      hint: '按播放，看一餐怎麼存進 GitHub',
      steps: [
        {
          edges: 'phone-gate gate-fn',
          color: 'blue',
          tok: '頁面：這筆幫我存',
          text: 'ShroomDog 在頁面上記了一餐，頁面把它送到 `/api/write` 這個 `endpoint`，交給後面的 Function。',
        },
        {
          edges: '-fn-vault',
          color: 'gold',
          tok: '環境變數：鑰匙借你',
          text: 'Function 一樣先從保險箱拿 `GITHUB_TOKEN`。',
        },
        {
          edges: 'fn-github',
          color: 'gold',
          tok: 'Function：幫我存檔',
          text: 'Function 把這筆存進 GitHub。每存一次就是一個 commit（存檔紀錄），之後隨時翻得回去。',
        },
        {
          edges: '-fn-github',
          color: 'green',
          tok: 'GitHub：存好了',
          text: 'GitHub 回「存好了」。要是存之前，這個檔剛好被別人改過（例如 Claude 同時在改同一餐），GitHub 會退件，Function 重讀最新的再存，最多試四次。',
        },
        {
          edges: '-gate-fn -phone-gate',
          color: 'green',
          tok: 'Function：搞定',
          text: 'iPhone 收到回覆，這一餐就存好了。',
        },
      ],
    },
    claude: {
      title: 'Claude 記一餐：git push',
      hint: '按播放，看 Claude 怎麼不經過 Vercel 記一餐',
      steps: [
        {
          edges: 'claude-github',
          color: 'red',
          tok: 'Claude：這餐我直接存',
          text: 'ShroomDog 把餐點照片丟給 Claude。Claude 寫成一個資料檔，檢查過格式就直接存進 GitHub（`git push`）。存檔這一路，完全沒經過 Vercel。',
        },
        {
          edges: 'github-build',
          color: 'blue',
          tok: 'GitHub：有新東西喔',
          text: 'GitHub 通知 Vercel：有新的 commit。',
        },
        {
          pulse: 'build',
          color: 'gold',
          tok: '建置：只改資料？跳過',
          text: 'Vercel 先跑一行檢查：這次只改了 `data/` 資料夾，網頁本身沒變，build 直接取消。Vercel 把這一格設定叫 `Ignored Build Step`。',
        },
        {
          edges: 'phone-gate gate-fn fn-github',
          color: 'blue',
          tok: '頁面：有新的嗎？',
          text: '下次 ShroomDog 打開 App，頁面照樣去敲 `/api/data`。',
        },
        {
          edges: '-fn-github -gate-fn -phone-gate',
          color: 'green',
          tok: 'Function：多了一餐喔',
          text: 'Claude 剛記的那一餐，就出現在畫面上。',
        },
      ],
    },
    deploy: {
      title: '改程式上線：build',
      hint: '按播放，看新版頁面怎麼做出來',
      steps: [
        {
          edges: 'claude-github',
          color: 'red',
          tok: 'Claude：程式改好了',
          text: 'Claude 改了頁面的程式，例如調整頁面上「最近 7 天的平均鈉」怎麼算。測試全過，才送進 GitHub。',
        },
        {
          edges: 'github-build',
          color: 'blue',
          tok: 'GitHub：有新程式',
          text: 'GitHub 通知 Vercel。這次改到程式，不能跳過。',
        },
        {
          pulse: 'build',
          color: 'gold',
          tok: '建置：開工',
          text: 'Vercel 跑 gu-meal 的組裝腳本，把頁面、頁面上跑的程式和字型設定，組成一份 `index.html`。這個組裝的步驟就叫 build（建置）。',
        },
        {
          edges: 'build-stat',
          color: 'green',
          tok: '建置：新版上架',
          text: '新做好的檔案放上架。之後來要首頁的人，拿到的就是新版。',
        },
        {
          pulse: 'phone',
          color: 'gold',
          tok: 'iPhone：新版下次見',
          text: 'App 第一次打開還是先開手機裡存的舊版，順便把新版存起來；第二次打開才換上。',
        },
      ],
    },
  },
};
