import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'quality',
  'takedown-source-blocklist.json'
);
const BLOCKLIST_KINDS = new Set(['u', 't', 'y']);

/**
 * Parse the compact, identity-only historical takedown list. It deliberately
 * contains no article text, title, or ticket number.
 *
 * dedup-gate uses these as taken-down posts: layer 1 still blocks a matching
 * source across all series. There is no content to compare in the topic or
 * queue similarity checks, and no public article to redirect to.
 *
 * Keys are u:<normalized URL>, t:<tweet ID>, or y:<YouTube video ID>.
 */
export function parseTakedownSourceBlocklist(raw, sourceName = DEFAULT_PATH) {
  if (raw === null || raw === undefined || raw === '') return null;
  let data;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    throw new Error(`${sourceName}: invalid JSON (${error.message})`);
  }
  if (!Array.isArray(data)) throw new Error(`${sourceName}: blocklist must be an array`);
  const identities = data.map((key, index) => {
    if (typeof key !== 'string') throw new Error(`${sourceName}: invalid identity ${index}`);
    const separator = key.indexOf(':');
    const kind = key.slice(0, separator);
    const identity = key.slice(separator + 1);
    if (!BLOCKLIST_KINDS.has(kind) || !identity) {
      throw new Error(`${sourceName}: invalid identity ${index}`);
    }
    if (kind === 'u' && !identity.startsWith('https://')) {
      throw new Error(`${sourceName}: URL identity ${index} is not normalized`);
    }
    if (kind === 't' && !/^\d+$/.test(identity)) {
      throw new Error(`${sourceName}: tweet identity ${index} is invalid`);
    }
    if (kind === 'y' && !/^[A-Za-z0-9_-]{11}$/.test(identity)) {
      throw new Error(`${sourceName}: YouTube identity ${index} is invalid`);
    }
    return { kind, identity };
  });
  if (new Set(data).size !== data.length) throw new Error(`${sourceName}: duplicate identities`);
  return Object.freeze(
    identities.map(({ kind, identity }) =>
      Object.freeze({
        file: sourceName,
        ticketId: 'historical takedown',
        title: '',
        tags: [],
        sourceUrl: kind === 'u' ? identity : '',
        normalizedUrl: kind === 'u' ? identity : '',
        tweetId: kind === 't' ? identity : null,
        youtubeVideoId: kind === 'y' ? identity : null,
        takenDown: true,
        blocklistOnly: true,
        keywordText: '',
      })
    )
  );
}

export function readTakedownSourceBlocklist(file = DEFAULT_PATH) {
  if (!fs.existsSync(file)) return null;
  return parseTakedownSourceBlocklist(fs.readFileSync(file, 'utf8'), file);
}

export function blocklistPathForPosts(postsDir) {
  return path.join(
    path.resolve(postsDir, '..', '..', '..'),
    'quality',
    'takedown-source-blocklist.json'
  );
}
