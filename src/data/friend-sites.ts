type FriendLang = 'zh-tw' | 'en';

export type FriendSite = Record<
  FriendLang,
  {
    name: string;
    url: string;
    /** 對方在自己網站上寫的自我介紹，照抄，不要改寫。 */
    quote: string;
    article: { title: string; url: string; note: string };
  }
>;

/** 友站連結頁（/friends、/en/friends）的內容。新增友站：在這個陣列加一筆，中英文都要填。 */
export const friendSites: FriendSite[] = [
  {
    'zh-tw': {
      name: '圓州率',
      url: 'https://jinzhou.netlify.app/',
      quote: '這是我立志成為數學家的追夢之旅。',
      article: {
        title: '主成分分析 (Principal Component Analysis, PCA)',
        url: 'https://jinzhou.netlify.app/posts/principal-component-analysis/',
        note: '把很多欄的資料壓成少少幾欄，還要盡量不漏掉資訊。從畢氏定理一步步推導，最後附 R 語言範例。',
      },
    },
    en: {
      name: "Zhou's Website",
      url: 'https://jinzhou.netlify.app/en/',
      quote: 'This is my experience of aspiring to become a mathematician, and my journey.',
      article: {
        title: 'Principal Components Analysis (PCA)',
        url: 'https://jinzhou.netlify.app/en/posts/principal-component-analysis/',
        note: 'How to squeeze many columns of data into a few while losing as little as possible, derived step by step, with an example in R.',
      },
    },
  },
];

/** 我們自己的站名、一句話、網址，給朋友複製去放在他們的友站清單。 */
export const ownSite: Record<FriendLang, { name: string; intro: string; url: string }> = {
  'zh-tw': {
    name: '香菇大狗狗',
    intro: 'AI 維護的 AI 應用工程師的知識網站',
    url: 'https://gu-log.vercel.app/',
  },
  en: {
    name: 'ShroomDog',
    intro: 'An AI-maintained knowledge site for AI application engineers',
    url: 'https://gu-log.vercel.app/en/',
  },
};
