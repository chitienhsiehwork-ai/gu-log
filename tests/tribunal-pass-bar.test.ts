import { describe, it, expect } from 'vitest';
import {
  checkVibePassBar,
  checkFreshEyesPassBar,
  vibeDims,
  freshEyesDims,
} from '../src/lib/tribunal-pass-bar';

// ============================================================================
// Stage 1: Absolute pass bar (5-dim integer scoring)
// ============================================================================

describe('checkVibePassBar (Stage 1)', () => {
  it('passes when composite >=8 AND one dim >=9 AND all dims >=8', () => {
    const result = checkVibePassBar({
      persona: 9,
      moguNote: 8,
      vibe: 8,
      clarity: 8,
      narrative: 8,
    });
    // composite: floor((9+8+8+8+8)/5) = floor(8.2) = 8
    expect(result.pass).toBe(true);
    expect(result.composite).toBe(8);
    expect(result.hasHighlight).toBe(true);
    expect(result.failedDimensions).toEqual([]);
  });

  it('fails when no dim reaches 9 (no highlight)', () => {
    const result = checkVibePassBar({
      persona: 8,
      moguNote: 8,
      vibe: 8,
      clarity: 8,
      narrative: 8,
    });
    // composite=8, max=8 → no highlight → fail
    expect(result.pass).toBe(false);
    expect(result.composite).toBe(8);
    expect(result.hasHighlight).toBe(false);
    expect(result.failedDimensions).toEqual([]);
  });

  it('fails when one dim is 7 even if others are 10', () => {
    const result = checkVibePassBar({
      persona: 10,
      moguNote: 10,
      vibe: 10,
      clarity: 10,
      narrative: 7,
    });
    // composite: floor(47/5) = 9, highlight=true, but 7<8 → fail
    expect(result.pass).toBe(false);
    expect(result.composite).toBe(9);
    expect(result.hasHighlight).toBe(true);
    expect(result.failedDimensions).toEqual(['narrative']);
  });

  it('fails when composite <8', () => {
    const result = checkVibePassBar({
      persona: 9,
      moguNote: 8,
      vibe: 8,
      clarity: 7,
      narrative: 7,
    });
    // composite: floor(39/5) = 7
    expect(result.pass).toBe(false);
    expect(result.composite).toBe(7);
  });

  it('uses floor for composite (not round)', () => {
    // sum=42, avg=8.4 → floor=8
    const r1 = checkVibePassBar({
      persona: 9,
      moguNote: 9,
      vibe: 8,
      clarity: 8,
      narrative: 8,
    });
    expect(r1.composite).toBe(8);
    expect(r1.pass).toBe(true);

    // sum=43, avg=8.6 → floor=8 (not 9)
    const r2 = checkVibePassBar({
      persona: 9,
      moguNote: 9,
      vibe: 9,
      clarity: 8,
      narrative: 8,
    });
    expect(r2.composite).toBe(8);
    expect(r2.pass).toBe(true);
  });

  it('throws if any of the 5 dims is missing', () => {
    expect(() =>
      checkVibePassBar({
        persona: 9,
        moguNote: 8,
        vibe: 8,
        clarity: 8,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)
    ).toThrow('Missing required dimension: narrative');
  });

  it('passes with all 10s (perfect score)', () => {
    const result = checkVibePassBar({
      persona: 10,
      moguNote: 10,
      vibe: 10,
      clarity: 10,
      narrative: 10,
    });
    expect(result.pass).toBe(true);
    expect(result.composite).toBe(10);
  });

  it('reports multiple failed dimensions', () => {
    const result = checkVibePassBar({
      persona: 9,
      moguNote: 7,
      vibe: 6,
      clarity: 8,
      narrative: 8,
    });
    expect(result.failedDimensions).toEqual(['moguNote', 'vibe']);
  });
});

// ============================================================================
// Stage 2: FreshEyes pass bar
// ============================================================================

describe('checkFreshEyesPassBar (Stage 2)', () => {
  const fresh = (overrides: Partial<Parameters<typeof checkFreshEyesPassBar>[0]> = {}) =>
    checkFreshEyesPassBar({
      readability: 8,
      firstImpression: 8,
      payoffDensity: 8,
      lengthFit: 8,
      ...overrides,
    });

  it('passes when composite >= 8 and payoff/length dimensions pass', () => {
    const result = fresh({ readability: 9, firstImpression: 8, payoffDensity: 8, lengthFit: 8 });
    // floor((9+8+8+8)/4) = floor(8.25) = 8
    expect(result.pass).toBe(true);
    expect(result.composite).toBe(8);
  });

  it('fails when composite < 8', () => {
    const result = fresh({ readability: 7, firstImpression: 8, payoffDensity: 8, lengthFit: 7 });
    // floor((7+8+8+7)/4) = floor(7.5) = 7
    expect(result.pass).toBe(false);
    expect(result.composite).toBe(7);
  });

  it('uses floor not round', () => {
    const result = fresh({ readability: 9, firstImpression: 8, payoffDensity: 8, lengthFit: 7 });
    // floor((9+8+8+7)/4) = floor(8) = 8, but lengthFit is non-compensating.
    expect(result.pass).toBe(false);
    expect(result.composite).toBe(8);
  });

  it('fails when payoffDensity is below 8 even if composite passes', () => {
    const result = fresh({ readability: 10, firstImpression: 10, payoffDensity: 7, lengthFit: 8 });
    expect(result.pass).toBe(false);
    expect(result.composite).toBe(8);
  });

  it('fails when lengthFit is below 8 even if composite passes', () => {
    const result = fresh({ readability: 10, firstImpression: 10, payoffDensity: 8, lengthFit: 7 });
    expect(result.pass).toBe(false);
    expect(result.composite).toBe(8);
  });

  it('passes with perfect scores', () => {
    const result = fresh({
      readability: 10,
      firstImpression: 10,
      payoffDensity: 10,
      lengthFit: 10,
    });
    expect(result.pass).toBe(true);
    expect(result.composite).toBe(10);
  });

  it('fails with all 7s', () => {
    const result = fresh({ readability: 7, firstImpression: 7, payoffDensity: 7, lengthFit: 7 });
    expect(result.pass).toBe(false);
    expect(result.composite).toBe(7);
  });
});

// ============================================================================
// move-clarity-vibe-to-fresheyes — version-aware dimension ownership
// ============================================================================

describe('vibeDims / freshEyesDims resolvers', () => {
  it('v9+ Vibe owns 4 dims (no clarity)', () => {
    expect(vibeDims(9)).toEqual(['persona', 'moguNote', 'vibe', 'narrative']);
    expect(vibeDims(10)).toEqual(['persona', 'moguNote', 'vibe', 'narrative']);
  });

  it('v8 and below Vibe owns 5 dims (legacy, with clarity)', () => {
    expect(vibeDims(8)).toEqual(['persona', 'moguNote', 'vibe', 'clarity', 'narrative']);
    expect(vibeDims(3)).toEqual(['persona', 'moguNote', 'vibe', 'clarity', 'narrative']);
  });

  it('v9+ Fresh Eyes owns 5 dims (clarity added)', () => {
    expect(freshEyesDims(9)).toEqual([
      'readability',
      'firstImpression',
      'payoffDensity',
      'lengthFit',
      'clarity',
    ]);
  });

  it('v8 and below Fresh Eyes owns 4 dims (legacy, no clarity)', () => {
    expect(freshEyesDims(8)).toEqual([
      'readability',
      'firstImpression',
      'payoffDensity',
      'lengthFit',
    ]);
  });
});

describe('checkVibePassBar — v9 (4-dim, no clarity)', () => {
  it('composite = floor(sum of 4 dims / 4)', () => {
    const result = checkVibePassBar({ persona: 9, moguNote: 8, vibe: 8, narrative: 8 }, 9);
    // floor((9+8+8+8)/4) = floor(8.25) = 8
    expect(result.composite).toBe(8);
    expect(result.pass).toBe(true);
    expect(result.hasHighlight).toBe(true);
    expect(result.failedDimensions).toEqual([]);
  });

  it('does NOT require clarity at v9', () => {
    // No clarity key present — must not throw.
    expect(() =>
      checkVibePassBar({ persona: 9, moguNote: 8, vibe: 8, narrative: 8 }, 9)
    ).not.toThrow();
  });

  it('fails when any of the 4 dims < 8', () => {
    const result = checkVibePassBar({ persona: 10, moguNote: 10, vibe: 10, narrative: 7 }, 9);
    expect(result.pass).toBe(false);
    expect(result.failedDimensions).toEqual(['narrative']);
  });

  it('throws when a required v9 dim is missing', () => {
    expect(() =>
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      checkVibePassBar({ persona: 9, moguNote: 8, vibe: 8 } as any, 9)
    ).toThrow('Missing required dimension: narrative');
  });

  it('ignores clarity even if present in scores at v9', () => {
    const result = checkVibePassBar(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      { persona: 9, moguNote: 8, vibe: 8, narrative: 8, clarity: 2 } as any,
      9
    );
    // clarity=2 would drop composite/fail under legacy, but v9 ignores it.
    expect(result.composite).toBe(8);
    expect(result.pass).toBe(true);
    expect(result.failedDimensions).toEqual([]);
  });
});

describe('checkVibePassBar — v8 regression (5-dim, with clarity)', () => {
  it('defaults to legacy 5-dim math when no version passed', () => {
    const result = checkVibePassBar({
      persona: 9,
      moguNote: 8,
      vibe: 8,
      clarity: 8,
      narrative: 8,
    });
    // floor((9+8+8+8+8)/5) = 8
    expect(result.composite).toBe(8);
    expect(result.pass).toBe(true);
  });

  it('still requires clarity at v8', () => {
    expect(() =>
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      checkVibePassBar({ persona: 9, moguNote: 8, vibe: 8, narrative: 8 } as any, 8)
    ).toThrow('Missing required dimension: clarity');
  });
});

describe('checkFreshEyesPassBar — v9 (5-dim, clarity hard gate)', () => {
  const fresh9 = (
    overrides: Partial<{
      readability: number;
      firstImpression: number;
      payoffDensity: number;
      lengthFit: number;
      clarity: number;
    }> = {}
  ) =>
    checkFreshEyesPassBar(
      {
        readability: 8,
        firstImpression: 8,
        payoffDensity: 8,
        lengthFit: 8,
        clarity: 8,
        ...overrides,
      },
      9
    );

  it('composite = floor(sum of 5 dims / 5)', () => {
    const result = fresh9({ readability: 10, clarity: 10 });
    // floor((10+8+8+8+10)/5) = floor(8.8) = 8
    expect(result.composite).toBe(8);
    expect(result.pass).toBe(true);
  });

  it('passes when composite≥8 AND payoffDensity≥8 AND lengthFit≥8 AND clarity≥8', () => {
    const result = fresh9({
      readability: 8,
      firstImpression: 8,
      payoffDensity: 8,
      lengthFit: 8,
      clarity: 8,
    });
    expect(result.pass).toBe(true);
  });

  it('clarity=7 fails despite high composite (non-compensating)', () => {
    const result = fresh9({
      readability: 10,
      firstImpression: 10,
      payoffDensity: 10,
      lengthFit: 10,
      clarity: 7,
    });
    // composite floor((10+10+10+10+7)/5) = floor(9.4) = 9 ≥ 8, but clarity gate fails
    expect(result.composite).toBe(9);
    expect(result.pass).toBe(false);
  });
});

describe('checkFreshEyesPassBar — v8 regression (4-dim, no clarity gate)', () => {
  it('defaults to legacy 4-dim math and bar when no version passed', () => {
    const result = checkFreshEyesPassBar({
      readability: 9,
      firstImpression: 8,
      payoffDensity: 8,
      lengthFit: 8,
    });
    // floor((9+8+8+8)/4) = 8
    expect(result.composite).toBe(8);
    expect(result.pass).toBe(true);
  });

  it('has no clarity gate at v8 (clarity absence does not fail)', () => {
    const result = checkFreshEyesPassBar(
      { readability: 9, firstImpression: 8, payoffDensity: 8, lengthFit: 8 },
      8
    );
    expect(result.pass).toBe(true);
  });
});
