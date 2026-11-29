/**
 * 屬性測試：PUBLIC_API_URL 的安全邊界（src/lib/public-api-url.ts）。
 *
 * 對應修過的 bug：
 * - f1a00571 `https://api.test/?`、`https://api.test/#` 這種空的 query／fragment 會過關
 *   （url.search、url.hash 是空字串），帶著 `?` 拼出去的 endpoint 就壞了
 * - 9b62f819 讀者同步的重新登入網址沒驗證，可以被導到任意網址
 *
 * 規則：
 * 1. 帳密、query、fragment（空的也算）、非 http(s)、非 loopback 的 http，一律丟錯。
 * 2. 合法的 base 正規化後不以 `/` 結尾，再正規化一次不變。
 * 3. 拼出來的 endpoint 一定是「正規化的 base + endpoint 路徑」，origin 不變。
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { pullFromReaderSyncApi } from '../../src/lib/gist-sync';
import { buildPublicApiEndpoint, normalizePublicApiBaseUrl } from '../../src/lib/public-api-url';

class MemStorage {
  private store = new Map<string, string>();
  getItem(k: string) {
    return this.store.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.store.set(k, v);
  }
  removeItem(k: string) {
    this.store.delete(k);
  }
}
(globalThis as any).localStorage = new MemStorage();
localStorage.setItem('gu-log-jwt', 'jwt-token');

afterEach(() => {
  vi.unstubAllGlobals();
});

const RUNS = { numRuns: Number(process.env.FC_NUM_RUNS ?? 500) };

const httpsHost = fc.constantFrom('api.gu-log.test', 'gu-log-api.example.org', 'a.b.c.test');
const loopbackHost = fc.oneof(
  fc.constantFrom('localhost', 'api.localhost', '[::1]'),
  fc.tuple(fc.nat(255), fc.nat(255), fc.nat(255)).map(([a, b, c]) => `127.${a}.${b}.${c}`)
);
const port = fc.oneof(
  fc.constant(''),
  fc.integer({ min: 1, max: 65535 }).map((p) => `:${p}`)
);
const basePath = fc
  .array(fc.stringMatching(/^[a-z0-9-]{1,6}$/), { maxLength: 3 })
  .chain((segments) =>
    fc
      .constantFrom('', '/', '//', '///')
      .map((tail) => (segments.length ? `/${segments.join('/')}` : '') + tail)
  );

const validBase = fc.oneof(
  fc.tuple(httpsHost, port, basePath).map(([h, p, path]) => `https://${h}${p}${path}`),
  fc.tuple(loopbackHost, port, basePath).map(([h, p, path]) => `http://${h}${p}${path}`)
);

const endpoint = fc
  .array(fc.stringMatching(/^[a-z0-9-]{1,8}$/), { minLength: 1, maxLength: 3 })
  .map((segments) => `/${segments.join('/')}` as `/${string}`);

describe('PUBLIC_API_URL 的屬性', () => {
  it('帳密、query、fragment（空的也算）、怪 scheme、非 loopback 的 http 一律拒絕', () => {
    const hostile = fc.oneof(
      validBase.chain((base) =>
        fc.constantFrom('?', '?x=1', '#', '#frag', '?#').map((tail) => `${base}${tail}`)
      ),
      fc.tuple(httpsHost, basePath).map(([h, path]) => `https://user:pass@${h}${path}`),
      fc.tuple(httpsHost, basePath).map(([h, path]) => `https://user@${h}${path}`),
      fc.tuple(httpsHost, basePath).map(([h, path]) => `http://${h}${path}`),
      fc.constantFrom(
        'http://127.0.0.1.evil.test/',
        'http://localhost.evil.test/',
        'javascript:alert(1)',
        'data:text/html,x',
        'ftp://api.gu-log.test/',
        '//api.gu-log.test/',
        '/relative/path',
        ''
      )
    );
    fc.assert(
      fc.property(hostile, endpoint, (raw, path) => {
        expect(() => normalizePublicApiBaseUrl(raw)).toThrow();
        expect(() => buildPublicApiEndpoint(raw, path)).toThrow();
      }),
      RUNS
    );
  });

  it('合法的 base 正規化後不以斜線結尾，而且再正規化一次不變', () => {
    fc.assert(
      fc.property(validBase, (raw) => {
        const normalized = normalizePublicApiBaseUrl(raw);
        expect(normalized.endsWith('/')).toBe(false);
        expect(normalizePublicApiBaseUrl(normalized)).toBe(normalized);
      }),
      RUNS
    );
  });

  it('endpoint 一律是「正規化的 base + 路徑」，origin 不會變', () => {
    fc.assert(
      fc.property(validBase, endpoint, (raw, path) => {
        const built = buildPublicApiEndpoint(raw, path);
        expect(built).toBe(`${normalizePublicApiBaseUrl(raw)}${path}`);
        expect(new URL(built).origin).toBe(new URL(raw).origin);
      }),
      RUNS
    );
  });
});

describe('讀者同步的重新登入網址', () => {
  // 後端 401 回來的 reauthorizeUrl：讀者會被導過去，所以只能是同一個 API 的 /auth/github。
  async function reauthorizeUrlFor(apiUrl: string, reauthorizeUrl: unknown) {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ detail: { code: 'SESSION_EXPIRED', reauthorizeUrl } }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          })
      )
    );
    try {
      await pullFromReaderSyncApi(apiUrl);
    } catch (error) {
      return (error as { reauthorizeUrl?: string }).reauthorizeUrl;
    }
    throw new Error('expected the pull to fail');
  }

  const candidate = fc.oneof(
    fc.constantFrom(
      '/auth/github',
      'auth/github',
      '/auth/github?next=%2Fposts%2F',
      '//evil.test/auth/github',
      '/\\evil.test/auth/github',
      'https://evil.test/auth/github',
      'javascript:alert(1)',
      '/auth/github/../../logout',
      '/%2e%2e/auth/github',
      '/auth/githubx',
      '/auth/github/',
      ''
    ),
    fc
      .tuple(
        fc.constantFrom('https://', 'http://', '//'),
        fc.constantFrom('user:pw@', 'x@', ''),
        fc.constantFrom('api.gu-log.test', 'evil.test', 'api.gu-log.test.evil.test')
      )
      .map(([scheme, userinfo, host]) => `${scheme}${userinfo}${host}/auth/github`),
    fc.string({ maxLength: 20 })
  );

  it('不管後端回什麼，讀者只會被導到同一個 API 的 /auth/github', async () => {
    await fc.assert(
      fc.asyncProperty(validBase, candidate, async (apiUrl, raw) => {
        const url = await reauthorizeUrlFor(apiUrl, raw);
        if (url === undefined) return;
        const parsed = new URL(url);
        const api = new URL(normalizePublicApiBaseUrl(apiUrl));
        expect(parsed.origin).toBe(api.origin);
        expect(parsed.pathname).toBe(`${api.pathname.replace(/\/$/, '')}/auth/github`);
        expect(parsed.username + parsed.password).toBe('');
      }),
      { numRuns: Number(process.env.FC_NUM_RUNS ?? 300) }
    );
  });
});
