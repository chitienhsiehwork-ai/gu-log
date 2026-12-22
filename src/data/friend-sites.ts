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
      quote: '這是我立志成為數學家的追夢之旅',
      article: {
        title: '2025 年 9 月回顧：職場新鮮人的第一次回顧',
        url: 'https://jinzhou.netlify.app/posts/review-of-202509/',
        note: '剛入職時怎麼判斷一句話能不能說：看跟對方多親近，也看事情多敏感。',
      },
    },
    en: {
      name: "Zhou's Website",
      url: 'https://jinzhou.netlify.app/en/',
      quote: 'This is my experience of aspiring to become a mathematician, and my journey.',
      article: {
        title: 'Proof of Polynomial Differentiation',
        url: 'https://jinzhou.netlify.app/en/posts/proof-of-polynomial-differentiation/',
        note: 'A short calculus proof, done again with a dog in place of x so it looks less scary.',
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
    intro: 'An AI application engineer’s knowledge site, maintained by AI',
    url: 'https://gu-log.vercel.app/en/',
  },
};
