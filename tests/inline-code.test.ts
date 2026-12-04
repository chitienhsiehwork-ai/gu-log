import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { describe, expect, it } from 'vitest';
import LevelUpQuiz from '../src/components/LevelUpQuiz.astro';
import { splitInlineCode } from '../src/lib/inline-code';

describe('splitInlineCode', () => {
  it('turns paired backticks into code segments', () => {
    expect(splitInlineCode('用 `top` 還是 `transform`？')).toEqual([
      { code: false, text: '用 ' },
      { code: true, text: 'top' },
      { code: false, text: ' 還是 ' },
      { code: true, text: 'transform' },
      { code: false, text: '？' },
    ]);
    expect(splitInlineCode('`Query`')).toEqual([{ code: true, text: 'Query' }]);
  });

  it('keeps the whole string as text when a backtick is unpaired or a span is empty', () => {
    for (const value of ['反引號 ` 落單', '``', 'a `` b', '沒有反引號']) {
      expect(splitInlineCode(value)).toEqual([{ code: false, text: value }]);
    }
  });
});

describe('LevelUpQuiz inline code', () => {
  it('renders backtick spans as <code> in question, options and explanation without injecting HTML', async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(LevelUpQuiz, {
      props: {
        question: '為什麼要 `--json`？',
        options: [
          { label: 'A', text: '改 `top`' },
          { label: 'B', text: '<b>不是標籤</b>' },
        ],
        answer: 'A',
        explanation: '`transform` 只走合成。',
      },
    });

    expect(html).toMatch(/class="quiz-question"[^>]*>為什麼要 <code[^>]*>--json<\/code>？<\/p>/);
    expect(html).toMatch(/<code[^>]*>top<\/code>/);
    expect(html.match(/<code[^>]*>transform<\/code>/g)).toHaveLength(2);
    expect(html).toContain('&lt;b&gt;不是標籤&lt;/b&gt;');
    expect(html).not.toContain('`');
  });
});
