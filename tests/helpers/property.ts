/**
 * 迷你 property-based testing：用固定 seed 的亂數產生大量輸入，檢查某條規則是不是每次都成立。
 *
 * 不引入 fast-check 這類套件，是因為這裡只需要「可重現的亂數 + 失敗時印出 seed 與輸入」。
 * 失敗訊息會附上 seed 和第幾輪，本機用同一個 seed 重跑就能拿到同一組輸入。
 */

export interface Random {
  /** [0, 1) 的浮點數 */
  next(): number;
  /** [min, max] 的整數（含兩端） */
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  bool(probability?: number): boolean;
  /** 長度 [min, max] 的陣列 */
  array<T>(min: number, max: number, make: (random: Random) => T): T[];
}

/** mulberry32：32-bit seed、週期夠長，給測試用綽綽有餘。 */
export function createRandom(seed: number): Random {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const random: Random = {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: (items) => items[Math.floor(next() * items.length)],
    bool: (probability = 0.5) => next() < probability,
    array: (min, max, make) => Array.from({ length: random.int(min, max) }, () => make(random)),
  };
  return random;
}

export interface ForAllOptions {
  runs?: number;
  seed?: number;
}

/**
 * 產生 `runs` 組輸入，每組都要通過 `property`（丟例外或回傳 false 都算失敗）。
 * 失敗時把 seed、輪次和輸入一起丟出，方便重現。
 */
export function forAll<T>(
  generate: (random: Random) => T,
  property: (input: T) => boolean | void,
  { runs = 300, seed = 20261129 }: ForAllOptions = {}
): void {
  const random = createRandom(seed);
  for (let run = 0; run < runs; run += 1) {
    const input = generate(random);
    let failure: unknown = null;
    try {
      if (property(input) === false) failure = 'property returned false';
    } catch (error) {
      failure = error;
    }
    if (failure !== null) {
      const reason = failure instanceof Error ? failure.message : String(failure);
      throw new Error(
        `Property failed (seed=${seed}, run=${run}): ${reason}\ninput: ${JSON.stringify(input, null, 2)}`
      );
    }
  }
}
