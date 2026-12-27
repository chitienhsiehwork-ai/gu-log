import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

import { formatLayer1Block, layer1Match, loadPublishedArticles } from '../scripts/dedup-gate.mjs';
import { useTestTempDirectories } from './helpers/temp-directories';

const makeTempDirectory = useTestTempDirectories({ cleanup: 'afterAll' });

describe('historical takedown source blocklist', () => {
  it('blocks an identity-only source without reusing an old GP ticket', () => {
    const root = makeTempDirectory('gu-log-dedup-blocklist-');
    const postsDir = path.join(root, 'src', 'content', 'posts');
    fs.mkdirSync(postsDir, { recursive: true });
    fs.mkdirSync(path.join(root, 'quality'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'quality', 'takedown-source-blocklist.json'),
      JSON.stringify(['t:123456789'])
    );

    const articles = loadPublishedArticles(postsDir);
    const [match] = layer1Match('https://twitter.com/mogu/status/123456789', articles);
    expect(match?.article.ticketId).toBe('historical takedown');
    expect(formatLayer1Block(match)).toBe(
      'BLOCK: Source blocked — historical takedown was taken down (tweet ID match)'
    );
    expect(formatLayer1Block(match)).not.toMatch(/GP-\d+/);
  });
});
