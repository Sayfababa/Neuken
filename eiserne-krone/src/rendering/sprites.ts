// Lädt die gemalten Bilder aus public/assets. Fehlt ein Bild oder lädt es (noch) nicht, zeichnet das Spiel
// die bisherige prozedurale Grafik – das Spiel bleibt also immer bedienbar.

const images = new Map<string, HTMLImageElement>();
const listeners = new Set<() => void>();
let pending = 0;
let notifyTimer = 0;

export function assetUrl(path: string): string {
  return `./assets/${path}.webp`;
}

function notify(): void {
  window.clearTimeout(notifyTimer);
  notifyTimer = window.setTimeout(() => listeners.forEach((l) => l()), 60);
}

/** Liefert ein fertig geladenes Bild oder null (startet beim ersten Aufruf das Laden). */
export function sprite(path: string): HTMLImageElement | null {
  let img = images.get(path);
  if (!img) {
    if (typeof Image === 'undefined') return null;
    img = new Image();
    img.decoding = 'async';
    pending++;
    img.onload = () => { pending--; notify(); };
    img.onerror = () => { pending--; };
    img.src = assetUrl(path);
    images.set(path, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export function onSpritesLoaded(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function preload(paths: string[]): void {
  for (const p of paths) sprite(p);
}

export function spritesPending(): number {
  return pending;
}

export const TERRAIN_SPRITES = ['grassland', 'farmland', 'forest', 'darkforest', 'hills', 'mountains', 'highmountains', 'swamp',
  'snow', 'wasteland', 'grassland_river', 'farmland_river', 'coast', 'lake', 'sea', 'shallows'];
export const SETTLEMENT_SPRITES = ['hamlet', 'village', 'town', 'city', 'capital', 'fortress', 'ruin', 'besieged'];
export const BUILDING_SPRITES = ['farm', 'lumber_camp', 'quarry', 'iron_mine', 'fishery', 'market', 'barracks', 'town_hall'];
export const UNIT_SPRITES = ['militia', 'spearmen', 'archers', 'light_cavalry', 'camp', 'march', 'battle', 'siege'];

export function preloadMap(): void {
  preload([
    ...TERRAIN_SPRITES.map((n) => `terrain/${n}`), ...SETTLEMENT_SPRITES.map((n) => `settlements/${n}`),
    ...BUILDING_SPRITES.map((n) => `buildings/${n}`), ...UNIT_SPRITES.map((n) => `units/${n}`),
  ]);
}
