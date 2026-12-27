import { visit } from 'unist-util-visit';

/**
 * rehype-quote-lang
 *
 * 幫引言和強調字標上它自己內容的語言（lang），讓 CSS 能照語言決定要不要斜體：
 * 英文維持斜體，中文改正的字（中文字型沒有真正的斜體，italic 只是瀏覽器把方塊字硬推歪）。
 *
 * 為什麼要逐段判斷而不是看整頁：中文文章裡大約四成的引言是整段英文原文，照頁面語言一刀切
 * 會讓那些英文也一起變正的。反過來英文頁偶爾也會引一段中文。
 *
 * 判斷規則刻意很單純：
 *   - 有任何漢字 → zh-TW（中文句子夾英文術語很常見，不能用字數比例判斷）
 *   - 沒有漢字、但有英文字母 → en
 *   - 兩者都沒有（純符號、數字）→ 不標，跟著外層
 * 顏文字不算：remark-kaomoji-nowrap 會在顏文字每個字元之間插 Word Joiner（U+2060），
 * 先把那種連在一起的字串拿掉，免得 ┐(￣ヘ￣)┌ 之類的片假名或全形符號干擾判斷。
 * 已經自己寫了 lang 的元素不動。
 */

const TAGS = new Set(['blockquote', 'em', 'i', 'cite']);
const HAN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u;
const LATIN = /[A-Za-z]/;
const WORD_JOINED_RUN = /(?:[^\s\u2060]\u2060)+[^\s\u2060]?/gu;

function collectText(node) {
  if (node.type === 'text') return node.value;
  if (!Array.isArray(node.children)) return '';
  return node.children.map(collectText).join('');
}

/** 回傳這段文字該標的語言，判斷不出來就回傳 null。 */
export function detectQuoteLang(text) {
  const withoutKaomoji = String(text).replace(WORD_JOINED_RUN, ' ');
  if (HAN.test(withoutKaomoji)) return 'zh-TW';
  if (LATIN.test(withoutKaomoji)) return 'en';
  return null;
}

export default function rehypeQuoteLang() {
  return (tree) => {
    visit(tree, 'element', (node) => {
      if (!TAGS.has(node.tagName)) return;
      node.properties ??= {};
      if (node.properties.lang) return;
      const lang = detectQuoteLang(collectText(node));
      if (lang) node.properties.lang = lang;
    });
  };
}
