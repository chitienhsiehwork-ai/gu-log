import { describe, expect, it } from 'vitest';
import {
  isWithdrawnPostReferenceCleanup as check,
  withdrawnPostFileFromHref,
  withdrawnPostMetadata,
} from '../scripts/lib/withdrawn-post-links.mjs';

const file = 'src/content/posts/gp-47-old.mdx';
const targets = [{ file, ticket: 'GP-47', url: 'https://example.org/post', english: false }];
const link = '[GP-47: 舊文章](/posts/gp-47-old/)';

describe('withdrawn post reference cleanup proof', () => {
  it('requires a canonical gu-log route with matching locale', () => {
    expect(withdrawnPostFileFromHref('/posts/gp-47-old/')).toBe(file);
    expect(withdrawnPostFileFromHref('/en/posts/en-gp-48-old/')).toBe(
      'src/content/posts/en-gp-48-old.mdx'
    );
    for (const href of [
      '/en/posts/gp-48-old/',
      '/posts/en-gp-48-old/',
      'https://example.com/posts/gp-47-old/',
      '/posts/gp-47-old/?x=1',
    ]) {
      expect(withdrawnPostFileFromHref(href)).toBeNull();
    }
  });

  it('requires a genuine frontmatter takedown, matching ticket and safe source', () => {
    const raw =
      '---\nticketId: GP-47\nstatus: taken-down\nsourceUrl: https://example.org/post\n---\n';
    expect(withdrawnPostMetadata(file, raw)).toEqual(targets[0]);
    expect(withdrawnPostMetadata(file, raw.replace('GP-47', 'GP-48'))).toBeNull();
    expect(withdrawnPostMetadata(file, raw.replace('https:', 'javascript:'))).toBeNull();
    expect(
      withdrawnPostMetadata(file, '---\nticketId: GP-47\n---\nstatus: taken-down\n')
    ).toBeNull();
  });

  it('removes a recommendation, not its surrounding text', () => {
    const before = '前文。\n\n- ' + link + '\n\n後文。\n';
    const after = '前文。\n\n後文。\n';
    expect(check(before, after, targets)).toBe(true);
    expect(check(before, after + '多寫的字', targets)).toBe(false);
    expect(check(before.replace(link, link + ' — 說明'), after, targets)).toBe(false);
    expect(check(before, after, [])).toBe(false);
  });

  it('retains the title and takes an inline URL exclusively from the former target', () => {
    const after = '讀[舊文章](https://example.org/post)';
    expect(check('讀' + link, after, targets)).toBe(true);
    expect(check('讀' + link, after.replace('org', 'io'), targets)).toBe(false);
    expect(check('讀' + link, after.replace('舊', '新'), targets)).toBe(false);
  });

  it('distinguishes archived numbers from code samples and other tickets', () => {
    const example = '\n~~~\nGP-47\n~~~\nGP-99';
    const before = 'GP-47 的例子' + example;
    const after = '舊版第 47 篇的例子' + example;
    expect(check(before, after, targets)).toBe(true);
    expect(check(before, after.replace('GP-47', '舊版第 47 篇'), targets)).toBe(false);
    expect(check(before, after.replace('GP-99', 'GP-9'), targets)).toBe(false);
    expect(check(before, '[原始來源](https://example.org/post)的例子' + example, targets)).toBe(
      true
    );
  });

  it('keeps a deprecated post out of listings when withdrawing both its replacement and a reference', () => {
    const before =
      '---\nstatus: "deprecated"\ndeprecatedReason: "duplicate"\ndeprecatedBy: "GP-47"\n---\n- ' +
      link +
      '\n';
    const after = '---\nstatus: deprecated\ndeprecatedReason: "原替代文章已撤除。"\n---\n';
    expect(check(before, after, targets)).toBe(true);
    expect(check(before, after.replace('status: deprecated', 'status: published'), targets)).toBe(
      false
    );
  });

  it('can close a series gap along with a removed link but cannot rename the series', () => {
    const before = '---\nseries:\n  name: Guide\n  order: 5\n---\n- ' + link + '\n';
    const after = '---\nseries:\n  name: Guide\n  order: 3\n---\n';
    expect(check(before, after, targets)).toBe(true);
    expect(check(before, after.replace('Guide', 'Other'), targets)).toBe(false);
    expect(check(before, after.replace('3', '6'), targets)).toBe(false);
  });
});
