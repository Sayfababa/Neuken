import { assetUrl } from '../rendering/sprites';
// Kleine Federzeichnungen für Briefe und Ereignisse (eigene SVGs, Tinte auf Pergament) und das Wachssiegel.
const INK = '#3a2614';

const SCENES: Record<string, string> = {
  Natur: `<path d="M0 70h400" stroke="${INK}" stroke-width="1.5"/><circle cx="330" cy="26" r="14" fill="none" stroke="${INK}" stroke-width="1.5"/>
    ${Array.from({ length: 14 }, (_, i) => `<path d="M${30 + i * 18} 70v-26" stroke="${INK}" stroke-width="1.2"/><path d="M${30 + i * 18} 46c-4-2-5-7-3-10 3 2 4 6 3 10zm0 0c4-2 5-7 3-10-3 2-4 6-3 10z" fill="${INK}"/>`).join('')}
    <path d="M0 82c60-6 120 4 200 0s140-6 200 0" stroke="${INK}" stroke-width="1" fill="none"/>`,
  Wirtschaft: `<path d="M200 14v56M150 30h100" stroke="${INK}" stroke-width="2"/><path d="M150 30l-18 30h36zM250 30l-18 30h36z" fill="none" stroke="${INK}" stroke-width="1.5"/>
    <ellipse cx="150" cy="60" rx="18" ry="4" fill="${INK}"/><ellipse cx="250" cy="60" rx="18" ry="4" fill="${INK}"/><path d="M180 84h40" stroke="${INK}" stroke-width="3"/>
    <circle cx="80" cy="70" r="9" fill="none" stroke="${INK}" stroke-width="1.5"/><circle cx="96" cy="74" r="9" fill="none" stroke="${INK}" stroke-width="1.5"/><circle cx="320" cy="72" r="9" fill="none" stroke="${INK}" stroke-width="1.5"/>`,
  Gesellschaft: `<path d="M0 84h400" stroke="${INK}" stroke-width="1.5"/>
    ${[60, 130, 210, 290].map((x, i) => `<path d="M${x} 84v-24h40v24M${x - 6} 62l26-18 26 18" fill="none" stroke="${INK}" stroke-width="1.5"/><path d="M${x + 16} 84v-10h8v10" stroke="${INK}" stroke-width="1.2" fill="none"/>${i % 2 ? `<path d="M${x + 30} 50v-8" stroke="${INK}"/>` : ''}`).join('')}
    <path d="M200 30c-3-6 3-10 0-16M206 30c-3-6 3-10 0-16" stroke="${INK}" stroke-width="1" fill="none"/>`,
  Politik: `<path d="M160 60l8-34 18 18 14-26 14 26 18-18 8 34z" fill="none" stroke="${INK}" stroke-width="2"/><path d="M160 60h80v8h-80z" fill="${INK}"/>
    <path d="M60 40h60v40H60zM60 40c-8 0-8 10 0 10M120 80c8 0 8-10 0-10" fill="none" stroke="${INK}" stroke-width="1.5"/><path d="M70 52h40M70 60h40M70 68h28" stroke="${INK}"/>
    <path d="M286 84c18-30 40-56 70-70-8 22-30 46-62 66z" fill="none" stroke="${INK}" stroke-width="1.5"/><path d="M290 80c20-24 40-44 60-60" stroke="${INK}"/>`,
  Krieg: `<path d="M140 84l120-70M260 84L140 14" stroke="${INK}" stroke-width="3"/><path d="M150 72l16 10M250 72l-16 10" stroke="${INK}" stroke-width="4"/>
    <path d="M190 40c0 18 10 28 10 28s10-10 10-28l-10-6z" fill="none" stroke="${INK}" stroke-width="1.5"/>
    <path d="M40 84V40l20-10 20 10v44M320 84V44l20-10 20 10v40" fill="none" stroke="${INK}" stroke-width="1.2"/>`,
  Diplomatie: `<path d="M120 60c20-12 40-12 60 0l20 10c20 10 40 10 60 0" fill="none" stroke="${INK}" stroke-width="2"/><path d="M180 60l20-10 20 10" fill="none" stroke="${INK}" stroke-width="2"/>
    <circle cx="200" cy="28" r="12" fill="none" stroke="${INK}" stroke-width="1.5"/><path d="M196 24l4 8 4-8" stroke="${INK}" fill="none"/><path d="M60 80h80M260 80h80" stroke="${INK}"/>`,
};

export function vignetteSvg(category: string): string {
  return `<svg class="vignette" viewBox="0 0 400 96" preserveAspectRatio="xMidYMid meet" aria-hidden="true" style="opacity:.8">${SCENES[category] ?? SCENES.Politik}</svg>`;
}

export const WAX_SEAL_VECTOR = `<svg class="waxseal" viewBox="0 0 60 60" aria-hidden="true">
  <path d="M30 3c6 0 8 4 13 5s9 6 10 11 5 7 4 12-2 9-6 12-5 9-10 10-8 5-11 4-9-2-13-5-8-5-10-10-4-8-3-13 3-9 6-12 6-9 11-10 4-4 9-4z" fill="#7a231e"/>
  <circle cx="30" cy="30" r="17" fill="#8e2c25" stroke="#4e1512" stroke-width="2"/>
  <path d="M19 36l3-13 6 6 2-9 2 9 6-6 3 13z" fill="#5e1814"/><circle cx="25" cy="22" r="4" fill="rgba(255,200,180,.25)"/>
</svg>`;

export const WAX_SEAL = `<img class="waxseal" src="${assetUrl('ui/seal')}" alt="" aria-hidden="true">`;
