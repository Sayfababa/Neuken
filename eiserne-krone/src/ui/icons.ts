import { assetUrl } from '../rendering/sprites';
// Eigene, gezeichnete Symbole (keine Emojis). viewBox 0 0 24 24 bzw. 0 0 48 48 für Bildkarten.
const G = '#d4ba7d';
const D = '#2a2116';
const P: Record<string, string> = {
  gold: '<circle cx="12" cy="13" r="7.5" fill="#8a6c2c"/><circle cx="12" cy="12" r="7.5" fill="#d1ad55" stroke="#6b5420"/><circle cx="12" cy="12" r="4.6" fill="none" stroke="#8a6c2c"/><path d="M10.5 10.5l3 3m0-3l-3 3" stroke="#8a6c2c" stroke-width="1"/>',
  food: '<path d="M12 22V9" stroke="#b8975a" stroke-width="1.6"/><path d="M12 10c-3-1-4-4-4-6 3 0 4 3 4 6zm0 0c3-1 4-4 4-6-3 0-4 3-4 6zm0 5c-3-1-4-4-4-6 3 0 4 3 4 6zm0 0c3-1 4-4 4-6-3 0-4 3-4 6zm0 5c-3-1-4-4-4-6 3 0 4 3 4 6zm0 0c3-1 4-4 4-6-3 0-4 3-4 6z" fill="#d9bd6a" stroke="#7a6030" stroke-width=".5"/>',
  wood: '<rect x="2.5" y="12" width="17" height="6" rx="3" fill="#6b4a2a" stroke="#2e1f10"/><rect x="4.5" y="6" width="17" height="6" rx="3" fill="#7d5732" stroke="#2e1f10"/><circle cx="19" cy="9" r="2.4" fill="#c8995c" stroke="#2e1f10"/><circle cx="17" cy="15" r="2.4" fill="#b98c55" stroke="#2e1f10"/>',
  stone: '<path d="M3 19l2-7 5-3 5 2 3-2 3 4-1 6z" fill="#8d8a82" stroke="#3a3833"/><path d="M5 12l5 2 5-3M10 14v5M15 11l3 3" stroke="#5f5c55" fill="none"/>',
  iron: '<path d="M3 17h18l-2 4H5z" fill="#5f6870" stroke="#2a3035"/><path d="M5 17l2-6h10l2 6" fill="#9aa5ad" stroke="#2a3035"/><path d="M8 13h8" stroke="#d0d8dd" stroke-width=".8"/>',
  prestige: '<path d="M3 17l2-10 4.5 4.5L12 5l2.5 6.5L19 7l2 10z" fill="#d1ad55" stroke="#6b5420"/><rect x="3" y="17" width="18" height="3" fill="#a8873e" stroke="#6b5420"/><circle cx="12" cy="13" r="1.5" fill="#742c2c"/>',
  realm: '<path d="M12 2.5l8 3v6.5c0 5-4 8.5-8 9.5-4-1-8-4.5-8-9.5V5.5z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 11h8M12 7v9" stroke="currentColor" stroke-width="1.4"/>',
  economy: '<path d="M5 20h14M6.5 20l1-9h9l1 9M8 11V8h8v3M10 8V5h4v3" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  war: '<path d="M5 19L18 6M18 6h-4M18 6v4M19 19L6 6M6 6h4M6 6v4" stroke="currentColor" stroke-width="1.7" fill="none"/>',
  dynasty: '<path d="M4 18l2-10 4 4 2-6 2 6 4-4 2 10z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 21h14" stroke="currentColor" stroke-width="1.6"/>',
  more: '<path d="M6 7l5 5-5 5M13 7l5 5-5 5" stroke="currentColor" stroke-width="2" fill="none"/>',
  hourglass: '<path d="M6 3h12M6 21h12M7 3c0 6 10 6 10 9s-10 3-10 9M17 3c0 6-10 6-10 9s10 3 10 9" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9 19c1-2 5-2 6 0z" fill="currentColor"/>',
  menu: '<path d="M5 7h14M5 12h14M5 17h14" stroke="currentColor" stroke-width="1.8"/>',
  map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M9 4v14M15 6v14" stroke="currentColor" stroke-width="1.2"/>',
  stability: '<path d="M12 3v18M5 8h14M7 8l-3 7h6zM17 8l-3 7h6z" fill="none" stroke="currentColor" stroke-width="1.4"/>',
  close: '<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2"/>',
  people: '<circle cx="9" cy="8" r="3" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="16" cy="9" r="2.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M3 20c0-4 3-6 6-6s6 2 6 6M14 14c3 0 6 2 6 6" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  council: '<path d="M4 20h16M6 20v-6h12v6M8 14V9a4 4 0 018 0v5" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="12" cy="6" r="1.4" fill="currentColor"/>',
  scroll: '<path d="M6 4h11a2 2 0 012 2v12a2 2 0 01-2 2H8a2 2 0 01-2-2V4zM6 4a2 2 0 00-2 2v2h2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M9 9h7M9 12h7M9 15h5" stroke="currentColor" stroke-width="1.2"/>',
  quill: '<path d="M19 3C11 5 7 11 6 18l2-1c1-5 4-9 9-12-3 4-5 7-6 11 5-2 8-7 8-13z" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M4 21l4-4" stroke="currentColor" stroke-width="1.5"/>',
  castle: '<path d="M3 21V9h3v2h2V9h3v3h2V9h3v2h2V9h3v12z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10 21v-4a2 2 0 014 0v4" fill="none" stroke="currentColor" stroke-width="1.4"/>',
};

/** Bildsymbole für Gebäude und Truppen (48er-Raster, Gold auf dunklem Grund). */
const BIG: Record<string, string> = {
  farm: `<path d="M6 36c8-4 28-4 36 0" stroke="${G}" stroke-width="2" fill="none"/><path d="M4 42c10-5 30-5 40 0" stroke="${G}" stroke-width="2" fill="none"/>
    <path d="M24 30V10" stroke="${G}" stroke-width="2"/><path d="M24 12c-4-1-6-5-5-8 3 1 5 4 5 8zm0 0c4-1 6-5 5-8-3 1-5 4-5 8zm0 6c-4-1-6-5-5-8 3 1 5 4 5 8zm0 0c4-1 6-5 5-8-3 1-5 4-5 8zm0 6c-4-1-6-5-5-8 3 1 5 4 5 8zm0 0c4-1 6-5 5-8-3 1-5 4-5 8z" fill="${G}"/>`,
  lumber_camp: `<path d="M14 40l6-24 6 24z" fill="#3b5534" stroke="${G}" stroke-width="1.5"/><path d="M26 40l5-18 5 18z" fill="#2f4a2a" stroke="${G}" stroke-width="1.5"/>
    <path d="M8 34l14-14" stroke="${G}" stroke-width="2.5"/><path d="M19 17l6 2-3 5z" fill="${G}"/><rect x="6" y="40" width="36" height="3" fill="${G}"/>`,
  quarry: `<path d="M6 40l6-16 10-6 10 6 10 16z" fill="#5b5650" stroke="${G}" stroke-width="1.5"/><path d="M14 40v-7h8v7M24 40v-10h9v10" fill="#8d8a82" stroke="${G}" stroke-width="1.5"/><path d="M30 12l8 8M34 10l-6 6" stroke="${G}" stroke-width="2"/>`,
  iron_mine: `<path d="M6 42h36L36 22H12z" fill="#2a2620" stroke="${G}" stroke-width="1.5"/><path d="M18 42v-10a6 6 0 0112 0v10" fill="#100f0d" stroke="${G}" stroke-width="1.5"/>
    <path d="M12 12l14 14M16 8c6 0 12 4 12 10" stroke="${G}" stroke-width="2" fill="none"/>`,
  fishery: `<path d="M4 34c6-3 10 3 16 0s10-3 16 0 6 2 8 1" stroke="#6f8ea3" stroke-width="2" fill="none"/><path d="M4 40c6-3 10 3 16 0s10-3 16 0" stroke="#6f8ea3" stroke-width="2" fill="none"/>
    <ellipse cx="22" cy="20" rx="10" ry="5" fill="${G}"/><path d="M31 20l8-5v10z" fill="${G}"/><circle cx="17" cy="19" r="1.2" fill="${D}"/>`,
  market: `<path d="M6 20h36l-4-8H10z" fill="#742c2c" stroke="${G}" stroke-width="1.5"/><path d="M10 20v20M38 20v20M6 40h36" stroke="${G}" stroke-width="2"/>
    <circle cx="20" cy="32" r="4" fill="${G}"/><circle cx="29" cy="33" r="3" fill="${G}"/>`,
  walls: `<path d="M4 42V20h6v-4h5v4h6v-4h6v4h6v-4h5v4h6v22z" fill="#3a3833" stroke="${G}" stroke-width="1.5"/><path d="M4 28h40M4 35h40M14 20v8M26 28v7M36 20v8M18 35v7M32 35v7" stroke="#6b665c" stroke-width="1.2"/>
    <path d="M19 42v-7a5 5 0 0110 0v7z" fill="#14110d" stroke="${G}" stroke-width="1.2"/>`,
  barracks: `<path d="M8 42V18l16-8 16 8v24z" fill="#292720" stroke="${G}" stroke-width="1.5"/><path d="M16 20l16 16M32 20L16 36" stroke="${G}" stroke-width="2.5"/>`,
  town_hall: `<path d="M6 42V22h36v20z" fill="#292720" stroke="${G}" stroke-width="1.5"/><path d="M4 22l20-12 20 12z" fill="#742c2c" stroke="${G}" stroke-width="1.5"/>
    <path d="M14 42V30M24 42V30M34 42V30" stroke="${G}" stroke-width="2"/><circle cx="24" cy="17" r="2" fill="${G}"/>`,
  militia: `<path d="M24 6v34" stroke="#8c6a3c" stroke-width="2.5"/><path d="M18 8h12M20 6l4-4 4 4" stroke="${G}" stroke-width="2" fill="none"/><path d="M12 40c2-10 6-14 12-14s10 4 12 14z" fill="#5a3a22" stroke="${G}" stroke-width="1.5"/>`,
  spearmen: `<path d="M24 2v42" stroke="#8c6a3c" stroke-width="2.5"/><path d="M20 10l4-8 4 8z" fill="${G}"/><path d="M12 22h16v12c0 5-4 8-8 9-4-1-8-4-8-9z" fill="#742c2c" stroke="${G}" stroke-width="1.5"/>`,
  archers: `<path d="M14 6c14 8 14 28 0 36" stroke="${G}" stroke-width="2.5" fill="none"/><path d="M14 6v36" stroke="#d8c6a0" stroke-width="1"/><path d="M10 24h28M34 20l4 4-4 4" stroke="${G}" stroke-width="2" fill="none"/>`,
  light_cavalry: `<path d="M8 40l4-14c2-6 8-10 16-10l6-6 4 2-2 6 4 6-4 2-4-4c-2 4-4 6-8 8l2 10h-4l-2-8-6 2-2 6z" fill="${G}"/>`,
};

/** Gemalte Symbole (public/assets/icons) für Ressourcen und Werte; Linien-Symbole für die Navigation bleiben SVG. */
const PAINTED_ICONS = new Set(['gold', 'food', 'wood', 'stone', 'iron', 'prestige', 'stability', 'people', 'hourglass']);
const PAINTED_BIG: Record<string, string> = {
  farm: 'buildings/farm', lumber_camp: 'buildings/lumber_camp', quarry: 'buildings/quarry', iron_mine: 'buildings/iron_mine',
  fishery: 'buildings/fishery', market: 'buildings/market', barracks: 'buildings/barracks', town_hall: 'buildings/town_hall',
  militia: 'units/militia', spearmen: 'units/spearmen', archers: 'units/archers', light_cavalry: 'units/light_cavalry',
};

export function icon(name: string, cls = ''): string {
  if (PAINTED_ICONS.has(name)) return `<img src="${assetUrl(`icons/${name}`)}" class="ico ${cls}" alt="" aria-hidden="true">`;
  return `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${P[name] ?? ''}</svg>`;
}

export function bigIcon(name: string, cls = 'bigicon'): string {
  if (PAINTED_BIG[name]) return `<img src="${assetUrl(PAINTED_BIG[name])}" class="${cls}" alt="" aria-hidden="true">`;
  return `<svg viewBox="0 0 48 48" class="${cls}" aria-hidden="true">${BIG[name] ?? ''}</svg>`;
}
