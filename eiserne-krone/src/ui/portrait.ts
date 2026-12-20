// Vorläufiges, prozedurales Porträt (Platzhalter bis Phase 7): Büste mit Haar, Bart, Krone, Kleidung in Reichsfarbe.
import type { Character } from '../core/types';
import { esc } from './dom';
import { assetUrl } from '../rendering/sprites';

const HAIR = ['#2b1d14', '#4a3020', '#6b4a2b', '#8c6a3c', '#b89a5a', '#1b1b1b', '#7a7368'];
const SKIN = ['#e3c2a0', '#d4ad87', '#c09070', '#a87a5a'];

function h(id: string, k: number): number {
  let x = k * 2654435761;
  for (let i = 0; i < id.length; i++) x = Math.imul(x ^ id.charCodeAt(i), 16777619) >>> 0;
  return x >>> 0;
}

/** Gemaltes Porträt passend zu Geschlecht, Alter und Rolle (16 Vorlagen, fest je Charakter gewählt). */
export function portraitSvg(c: Character, _color: string, crowned: boolean, age: number, cls = 'portrait'): string {
  const female = c.gender === 'female';
  const pickOf = (list: string[]) => list[h(c.id, 5) % list.length];
  let name: string;
  if (age < 16) name = female ? 'girl' : 'boy';
  else if (crowned) name = female ? (age >= 55 ? 'widow' : 'queen') : age >= 55 ? 'old_king' : age < 25 ? 'young_king' : 'king';
  else if (female) name = age >= 55 ? 'widow' : age < 26 ? 'princess' : pickOf(['lady', 'princess', 'lady']);
  else name = age < 26 ? 'prince' : age >= 55 ? pickOf(['priest', 'physician', 'lord']) : pickOf(['lord', 'knight', 'prince', 'spymaster']);
  const dead = !c.alive ? ' style="filter:grayscale(1) brightness(.7)"' : '';
  return `<img src="${assetUrl(`portraits/${name}`)}" class="${esc(cls)}" alt=""${dead} aria-hidden="true">`;
}

export function portraitVector(c: Character, color: string, crowned: boolean, age: number, cls = 'portrait'): string {
  const grey = age >= 55;
  const hair = grey ? '#b8b4aa' : HAIR[h(c.id, 1) % HAIR.length];
  const skin = SKIN[h(c.id, 2) % SKIN.length];
  const female = c.gender === 'female';
  const beard = !female && age >= 18 && h(c.id, 3) % 3 !== 0;
  const child = age < 16;
  const scale = child ? 0.85 : 1;
  const dead = !c.alive;
  return `<svg viewBox="0 0 100 110" class="${esc(cls)}" aria-hidden="true" style="${dead ? 'filter:grayscale(1) brightness(0.7)' : ''}">
    <rect width="100" height="110" rx="6" fill="#1b1914"/>
    <g transform="translate(50 60) scale(${scale}) translate(-50 -60)">
      <path d="M14 110c2-24 16-34 36-34s34 10 36 34z" fill="${esc(color)}" stroke="#d4ba7d" stroke-width="1.5"/>
      <path d="M40 78l10 10 10-10" fill="none" stroke="#d4ba7d" stroke-width="2"/>
      ${female ? `<path d="M27 60c-2-26 10-38 23-38s25 12 23 38c-2 10-6 20-6 26H33c0-6-4-16-6-26z" fill="${hair}"/>` : ''}
      <ellipse cx="50" cy="52" rx="17" ry="21" fill="${skin}"/>
      ${female ? '' : `<path d="M32 50c0-18 8-26 18-26s18 8 18 26c-3-8-8-12-18-12s-15 4-18 12z" fill="${hair}"/>`}
      ${female ? `<path d="M33 46c2-14 9-20 17-20s15 6 17 20c-5-6-10-9-17-9s-12 3-17 9z" fill="${hair}"/>` : ''}
      ${beard ? `<path d="M34 56c2 14 8 20 16 20s14-6 16-20c-4 6-9 8-16 8s-12-2-16-8z" fill="${hair}"/>` : ''}
      <circle cx="43" cy="51" r="1.8" fill="#2a2018"/><circle cx="57" cy="51" r="1.8" fill="#2a2018"/>
      <path d="M45 64c3 2 7 2 10 0" stroke="#7a4a3a" stroke-width="1.5" fill="none"/>
      ${crowned ? '<path d="M33 30l4-12 7 8 6-11 6 11 7-8 4 12z" fill="#c9a44e" stroke="#6b5420"/><circle cx="50" cy="24" r="2" fill="#742c2c"/>' : ''}
    </g>
  </svg>`;
}

/** Kanzler Wendelin: alter Ratgeber mit Barett und Amtskette (eigene Zeichnung). */
export const CHANCELLOR_VECTOR = `<svg viewBox="0 0 100 110" aria-hidden="true">
  <rect width="100" height="110" fill="#2a2319"/>
  <path d="M10 110c3-26 18-36 40-36s37 10 40 36z" fill="#3a2a40"/>
  <path d="M30 84c8 10 32 10 40 0" fill="none" stroke="#c9a44e" stroke-width="3"/><circle cx="50" cy="94" r="5" fill="#c9a44e" stroke="#6b5420"/>
  <ellipse cx="50" cy="52" rx="17" ry="21" fill="#d4ad87"/>
  <path d="M33 56c2 18 9 26 17 26s15-8 17-26c-4 6-10 9-17 9s-13-3-17-9z" fill="#c8c2b6"/>
  <path d="M40 60c4 2 16 2 20 0" stroke="#8a7a6a" stroke-width="1.5" fill="none"/>
  <circle cx="43" cy="50" r="1.8" fill="#2a2018"/><circle cx="57" cy="50" r="1.8" fill="#2a2018"/>
  <path d="M38 45l9 1M53 46l9-1" stroke="#9a9286" stroke-width="2"/>
  <path d="M28 38c0-14 10-20 22-20s22 6 22 20c-6-4-14-6-22-6s-16 2-22 6z" fill="#5a1d18" stroke="#2a0d0a"/>
  <path d="M26 39c8-5 40-5 48 0" stroke="#c9a44e" stroke-width="2" fill="none"/>
</svg>`;

export const CHANCELLOR = `<img src="${assetUrl('portraits/chancellor')}" alt="Kanzler Wendelin" style="width:46px;height:50px;object-fit:cover;border:1px solid #7a5a32;border-radius:3px;display:block">`;
