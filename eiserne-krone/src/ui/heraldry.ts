// Prozedurale Wappen: Schild in Reichsfarbe mit goldener Wappenfigur (eigene Pfade).
import type { HeraldryCharge } from '../data/kingdoms';
import { esc } from './dom';
import { assetUrl } from '../rendering/sprites';

const CHARGES: Record<HeraldryCharge, string> = {
  raven: 'M30 62c6-14 18-22 30-22l10-6 6 4-8 4c4 6 2 16-6 22l6 14h-6l-6-10c-8 2-18 0-26-6z',
  firs: 'M30 70l10-18h-6l10-16h-5l9-14 9 14h-5l10 16h-6l10 18zM46 70h8v8h-8z',
  thistle: 'M50 26l4 6 6-4-1 7 7 1-5 5 5 5-8 1 1 8-9-5-9 5 1-8-8-1 5-5-5-5 7-1-1-7 6 4zM48 54h4v26h-4zM52 66c6-6 12-6 16-2-6 2-10 4-16 6zM48 70c-6-6-12-6-16-2 6 2 10 4 16 6z',
  wolf: 'M30 74l6-20-4-16 10 8 6-14 6 14 10-8-4 16 6 20-12-6-6 10-6-10z',
  ship: 'M24 60h52l-8 14H32zM48 22h4v38h-4zM52 26c14 6 18 18 16 30H52zM48 30c-10 6-14 16-12 26h12z',
  flame: 'M50 20c4 14 20 20 18 38-1 12-10 20-18 20s-17-8-18-20c-1-10 6-14 8-22 2 6 4 8 6 8-2-8 0-16 4-24z',
  wheat: 'M48 30h4v50h-4zM50 30c-6-4-6-10-2-14 4 4 4 10 2 14zM50 40c-8-2-10-8-8-12 6 2 8 8 8 12zM50 40c8-2 10-8 8-12-6 2-8 8-8 12zM50 52c-8-2-10-8-8-12 6 2 8 8 8 12zM50 52c8-2 10-8 8-12-6 2-8 8-8 12zM50 64c-8-2-10-8-8-12 6 2 8 8 8 12zM50 64c8-2 10-8 8-12-6 2-8 8-8 12z',
  eagle: 'M50 30l5 6 20-8-6 12 10 2-12 8 4 8-14-4-3 18h-8l-3-18-14 4 4-8-12-8 10-2-6-12 20 8z',
  owl: 'M34 28l8 8h16l8-8v16c4 6 4 22-6 30H40c-10-8-10-24-6-30zM42 44a5 5 0 1 0 0.1 0zM58 44a5 5 0 1 0 0.1 0z',
  bear: 'M28 74l4-22c-4-4-4-10 0-12l6-2c4-8 12-12 20-10l6-6 4 6c6 4 8 10 6 16l2 14-6 16h-8l-2-12-10 2-4 10z',
};

export const SHIELD_PATH = 'M10 8h80v38c0 26-20 40-40 48C30 86 10 72 10 46z';

/** Gemaltes Wappen (public/assets/heraldry); Farbe gehört fest zum Königreich. */
export function crestSvg(charge: HeraldryCharge, _color: string, cls = 'crest'): string {
  return `<img src="${assetUrl(`heraldry/${charge}`)}" class="${esc(cls || 'crest')}" alt="" aria-hidden="true">`;
}

export function crestVector(charge: HeraldryCharge, color: string, cls = 'crest'): string {
  return `<svg viewBox="0 0 100 100" class="${esc(cls)}" aria-hidden="true">
    <path d="${SHIELD_PATH}" fill="${esc(color)}" stroke="#d4ba7d" stroke-width="4"/>
    <path d="M14 12h72v34c0 23-18 36-36 43-18-7-36-20-36-43z" fill="none" stroke="rgba(0,0,0,0.35)" stroke-width="2"/>
    <path d="${CHARGES[charge]}" fill="#d4ba7d" stroke="#5a4520" stroke-width="1.5" stroke-linejoin="round"/>
  </svg>`;
}
