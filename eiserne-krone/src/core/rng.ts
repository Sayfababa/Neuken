// Deterministischer, serialisierbarer Zufallsgenerator (mulberry32).
// Jeder Strom besitzt einen eigenen 32-Bit-Zustand, der im GameState gespeichert wird.

export type RngStream = 'world' | 'combat' | 'events' | 'ai' | 'misc' | 'characters';
export type RngState = Record<RngStream, number>;

export function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function createRngState(seed: string): RngState {
  const base = hashString(seed);
  const mk = (salt: string) => (hashString(salt) ^ base) >>> 0;
  return { world: mk('world'), combat: mk('combat'), events: mk('events'), ai: mk('ai'), misc: mk('misc'), characters: mk('characters') };
}

/** Liefert eine Zahl in [0, 1) und schreibt den Folgezustand zurück. */
export function rand(rng: RngState, stream: RngStream): number {
  let t = (rng[stream] = (rng[stream] + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randInt(rng: RngState, stream: RngStream, min: number, maxInclusive: number): number {
  return min + Math.floor(rand(rng, stream) * (maxInclusive - min + 1));
}

export function pick<T>(rng: RngState, stream: RngStream, arr: readonly T[]): T {
  return arr[Math.floor(rand(rng, stream) * arr.length)];
}

export function shuffle<T>(rng: RngState, stream: RngStream, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand(rng, stream) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Nicht spielrelevanter Zufall für Grafik (darf Math.random nutzen). */
export function fxRandom(): number {
  return Math.random();
}
