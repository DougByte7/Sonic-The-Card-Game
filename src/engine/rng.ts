/**
 * Seeded pseudo random generator (sfc32). The state is four 32-bit words so it can be stored
 * inside the serializable game state, and is wide enough that a player cannot recover the seed
 * from the cards they see.
 */
export type RngState = [number, number, number, number];

/** Hashes any string into a generator state (cyrb128). */
export function createRng(seed: string): RngState {
  let a = 1779033703;
  let b = 3144134277;
  let c = 1013904242;
  let d = 2773480762;
  for (let i = 0; i < seed.length; i++) {
    const code = seed.charCodeAt(i);
    a = b ^ Math.imul(a ^ code, 597399067);
    b = c ^ Math.imul(b ^ code, 2869860233);
    c = d ^ Math.imul(c ^ code, 951274213);
    d = a ^ Math.imul(d ^ code, 2716044179);
  }
  const state: RngState = [a >>> 0, b >>> 0, c >>> 0, d >>> 0];
  for (let i = 0; i < 15; i++) nextFloat(state);
  return state;
}

/** Advances the generator in place and returns a number in [0, 1). */
export function nextFloat(state: RngState): number {
  const [a, b, c, d] = state;
  const t = (((a + b) | 0) + d) | 0;
  state[0] = (b ^ (b >>> 9)) >>> 0;
  state[1] = (c + (c << 3)) >>> 0;
  state[2] = (((c << 21) | (c >>> 11)) + t) >>> 0;
  state[3] = (d + 1) >>> 0;
  return (t >>> 0) / 4294967296;
}

/** Fisher-Yates shuffle in place, advancing the generator. */
export function shuffle(items: unknown[], rng: RngState): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(nextFloat(rng) * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
}
