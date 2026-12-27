/**
 * Search Relevance TDD Suite
 *
 * Every time a search query doesn't return expected results on gu-log,
 * add a test case here FIRST (red), then fix the algorithm (green).
 *
 * Run: pnpm test:search-relevance
 */

import { describe, it, expect, beforeAll } from 'vitest';
import Fuse from 'fuse.js/basic';
import { fuseOptions, type SearchEntry } from '../src/config/fuse-options';
import { rankSearchResults } from '../src/lib/search-ranking';
import { getSearchIndex } from './helpers/search-index-loader';
import { searchRankingGoldenCases } from './data/search-ranking-fixture';

let fuseZh: Fuse<SearchEntry>;
let fuseEn: Fuse<SearchEntry>;
let zhIndex: SearchEntry[];
let enIndex: SearchEntry[];

beforeAll(async () => {
  ({ zhIndex, enIndex } = await getSearchIndex());
  fuseZh = new Fuse(zhIndex, fuseOptions);
  fuseEn = new Fuse(enIndex, fuseOptions);
});

/** Helper: search and return ticketIds of top N results */
function searchTickets(
  index: readonly SearchEntry[],
  fuse: Fuse<SearchEntry>,
  query: string,
  limit = 10
): (string | null)[] {
  return rankSearchResults({
    query,
    searchIndex: index,
    fuzzyResults: fuse.search(query),
    maxResults: limit,
  }).results.map((result) => result.item.ticketId);
}

// ============================================================
// Test cases — add new ones here as regressions are found
// ============================================================

describe('Search Relevance — zh-tw', () => {
  it('should find MP-219 (SemiAnalysis interactivity) when searching "interactivity"', () => {
    const tickets = searchTickets(zhIndex, fuseZh, 'interactivity');
    expect(tickets).toContain('MP-219');
  });

  it('should find MP-219 when searching "interactivity dial"', () => {
    const tickets = searchTickets(zhIndex, fuseZh, 'interactivity dial');
    expect(tickets).toContain('MP-219');
  });

  it('should find Simon Willison posts when searching "simon willison"', () => {
    const results = fuseZh.search('simon willison', { limit: 10 });
    expect(results.length).toBeGreaterThan(0);
    // At least one result should mention Simon Willison in title, source, or tags
    const hasSimon = results.some(
      (r) =>
        r.item.title.toLowerCase().includes('simon') ||
        r.item.source.toLowerCase().includes('simon') ||
        r.item.tags.some((t) => t.toLowerCase().includes('simon'))
    );
    expect(hasSimon).toBe(true);
  });
});

describe('Search Relevance — en', () => {
  it('should find interactive explanation posts when searching "interactive"', () => {
    const results = fuseEn.search('interactive', { limit: 10 });
    expect(results.some((result) => result.item.ticketId === 'MP-317')).toBe(true);
  });
});

describe('Search Relevance — highlight quality', () => {
  it('should not produce single-character match indices for "interactivity"', () => {
    const results = fuseZh.search('interactivity', { limit: 5 });
    const mp219 = results.find((r) => r.item.ticketId === 'MP-219');
    expect(mp219).toBeDefined();

    // Check that match indices are meaningful (>= 3 chars each)
    for (const match of mp219!.matches || []) {
      const longIndices = match.indices.filter(([s, e]) => e - s >= 2);
      // At least one meaningful match should exist
      if (match.key === 'title' || match.key === 'summary') {
        expect(longIndices.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('Search Relevance — ticket ID', () => {
  it('should find exact ticket by ID prefix', () => {
    const tickets = searchTickets(zhIndex, fuseZh, 'MP-219');
    expect(tickets[0]).toBe('MP-219');
  });
});

describe('Search Relevance — source URL', () => {
  it('should trace a pasted source URL back to the gu-log post', () => {
    const sourceUrl = 'https://x.com/SemiAnalysis_/status/2037575752636301499';
    const tickets = searchTickets(zhIndex, fuseZh, sourceUrl);

    expect(tickets[0]).toBe('MP-219');
  });
});

describe('Search Relevance — stable golden ranking', () => {
  for (const golden of searchRankingGoldenCases) {
    it(`keeps ${golden.name}`, () => {
      const fuse = new Fuse<SearchEntry>([...golden.entries], fuseOptions);
      const tickets = searchTickets(golden.entries, fuse, golden.query, golden.tickets.length);

      expect(tickets).toEqual([...golden.tickets]);
    });
  }
});
