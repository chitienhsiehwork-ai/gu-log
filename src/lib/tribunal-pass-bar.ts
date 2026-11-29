/**
 * Tribunal pass bar — 網站判定評分卡與 publish bar 用的純函式。
 *
 * 門檻的正本是 openspec `tribunal-scoring-dimensions`；`scripts/tribunal.sh`
 * 有自己的 shell 版本，tests/tribunal-pass-bar-parity.test.ts 鎖住兩邊一致。
 * 所有 composite 都用 Math.floor()（整數制）。
 */

// ---------------------------------------------------------------------------
// Version-aware dimension ownership (move-clarity-vibe-to-fresheyes)
//
// `clarity` (pronoun / voice attribution) moves from Vibe → Fresh Eyes for
// posts scored at tribunalVersion >= 9. Older posts keep the legacy ownership.
// The dimension lists below are the SINGLE source for *this module*; gate
// scripts hold their own (intentionally duplicated — see design.md) copies.
// ---------------------------------------------------------------------------

const NEW_RULES_MIN_VERSION = 9;

/** Vibe 與 Fresh Eyes 的門檻（composite 與單一維度都用同一個數字）。 */
const PASS_BAR = 8;
/** Vibe 至少要有一個維度到這個分數（要有亮點）。 */
const VIBE_HIGHLIGHT = 9;

/**
 * Version assumed for posts without `scores.tribunalVersion`: legacy
 * (pre-clarity-move). Mirrors LEGACY_TRIBUNAL_VERSION in
 * scripts/tribunal-version.mjs; tests/tribunal-version.test.ts keeps them equal.
 */
export const LEGACY_TRIBUNAL_VERSION = 8;

const VIBE_DIMS_V8 = ['persona', 'moguNote', 'vibe', 'clarity', 'narrative'] as const;
const VIBE_DIMS_V9 = ['persona', 'moguNote', 'vibe', 'narrative'] as const;
const FRESH_EYES_DIMS_V8 = [
  'readability',
  'firstImpression',
  'payoffDensity',
  'lengthFit',
] as const;
const FRESH_EYES_DIMS_V9 = [
  'readability',
  'firstImpression',
  'payoffDensity',
  'lengthFit',
  'clarity',
] as const;

/** Vibe 各維度分數；`clarity` 只屬於 tribunalVersion <= 8。 */
export type VibeScores = {
  persona: number;
  moguNote: number;
  vibe: number;
  clarity?: number;
  narrative: number;
};

/** Vibe-owned dimensions for the given tribunalVersion. */
export function vibeDims(version: number = LEGACY_TRIBUNAL_VERSION): readonly string[] {
  return version >= NEW_RULES_MIN_VERSION ? VIBE_DIMS_V9 : VIBE_DIMS_V8;
}

/** Fresh-Eyes-owned dimensions for the given tribunalVersion. */
export function freshEyesDims(version: number = LEGACY_TRIBUNAL_VERSION): readonly string[] {
  return version >= NEW_RULES_MIN_VERSION ? FRESH_EYES_DIMS_V9 : FRESH_EYES_DIMS_V8;
}

/** Check if Vibe scores pass the bar */
export function checkVibePassBar(
  scores: VibeScores,
  version: number = LEGACY_TRIBUNAL_VERSION
): {
  pass: boolean;
  composite: number;
  hasHighlight: boolean;
  failedDimensions: string[];
} {
  const dims = vibeDims(version);
  // The owned-dim list is version-resolved (readonly string[]); index the
  // scores object through a string-keyed view so TS doesn't widen to `any`.
  const s = scores as Record<string, number>;

  // Validate all owned dims present
  for (const dim of dims) {
    if (s[dim] === undefined || s[dim] === null) {
      throw new Error(`Missing required dimension: ${dim}`);
    }
  }

  const values = dims.map((d) => s[d]);
  const composite = Math.floor(values.reduce((a, b) => a + b, 0) / values.length);
  const hasHighlight = Math.max(...values) >= VIBE_HIGHLIGHT;
  const failedDimensions = dims.filter((d) => s[d] < PASS_BAR);

  const pass = composite >= PASS_BAR && hasHighlight && failedDimensions.length === 0;

  return { pass, composite, hasHighlight, failedDimensions };
}

/**
 * Check if Fresh Eyes passes.
 *
 * For tribunalVersion >= 9 the composite spans 5 dims and `clarity` joins
 * `payoffDensity` / `lengthFit` as a non-compensating hard gate. For <= 8 the
 * legacy 4-dim composite and 2-gate bar apply (no clarity).
 */
export function checkFreshEyesPassBar(
  scores: {
    readability: number;
    firstImpression: number;
    payoffDensity: number;
    lengthFit: number;
    clarity?: number;
  },
  version: number = LEGACY_TRIBUNAL_VERSION
): {
  pass: boolean;
  composite: number;
} {
  const dims = freshEyesDims(version);
  const values = dims.map((d) => (scores as Record<string, number>)[d]);
  const composite = Math.floor(values.reduce((a, b) => a + b, 0) / values.length);

  const isV9 = version >= NEW_RULES_MIN_VERSION;
  const clarityGate = !isV9 || (scores.clarity ?? 0) >= PASS_BAR;

  return {
    pass:
      composite >= PASS_BAR &&
      scores.payoffDensity >= PASS_BAR &&
      scores.lengthFit >= PASS_BAR &&
      clarityGate,
    composite,
  };
}
