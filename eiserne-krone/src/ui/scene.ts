// Titelbild: eine Burg auf einem Berg im Nebel (eigenes, gezeichnetes SVG).
export const MENU_SCENE = `
<svg class="scene" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0c0d10"/><stop offset="0.55" stop-color="#2a2a28"/><stop offset="1" stop-color="#3d3a32"/>
    </linearGradient>
    <radialGradient id="moon" cx="0.72" cy="0.2" r="0.35">
      <stop offset="0" stop-color="#e9dcb8" stop-opacity="0.55"/><stop offset="0.12" stop-color="#cdbb8c" stop-opacity="0.22"/><stop offset="1" stop-color="#000" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="fog" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#9c937f" stop-opacity="0"/><stop offset="0.5" stop-color="#8f8774" stop-opacity="0.55"/><stop offset="1" stop-color="#8f8774" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="rock" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#2c2a25"/><stop offset="0.6" stop-color="#1b1a17"/><stop offset="1" stop-color="#121210"/>
    </linearGradient>
    <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#151512"/><stop offset="1" stop-color="#0b0b09"/></linearGradient>
  </defs>
  <rect width="400" height="800" fill="url(#sky)"/>
  <rect width="400" height="800" fill="url(#moon)"/>
  <circle cx="290" cy="160" r="20" fill="#e6d9b4" opacity="0.85"/>
  <path d="M0 470 L60 400 L110 430 L170 360 L230 420 L300 350 L360 410 L400 380 V800 H0Z" fill="#3a3a36" opacity="0.7"/>
  <rect y="420" width="400" height="90" fill="url(#fog)"/>
  <path d="M30 800 L110 600 L140 470 L146 434 L268 434 L280 470 L310 560 L390 800Z" fill="url(#rock)"/>
  <path d="M232 434 L268 434 L280 470 L300 540 L262 500 L244 460Z" fill="#100f0d" opacity="0.6"/>
  <path d="M146 434 L168 434 L150 480 L132 520Z" fill="#3a3730"/>
  <g fill="#141311">
    <rect x="168" y="330" width="78" height="100"/>
    <path d="M168 330h6v-6h6v6h6v-6h6v6h6v-6h6v6h6v-6h6v6h6v-6h6v6h6v-6h6v6h4v4h-78z"/>
    <rect x="150" y="300" width="24" height="132"/><path d="M150 300l12-26 12 26z"/>
    <rect x="236" y="290" width="26" height="142"/><path d="M236 290l13-30 13 30z"/>
    <rect x="196" y="250" width="26" height="90"/><path d="M196 250l13-34 13 34z"/>
    <path d="M209 216v-22" stroke="#141311" stroke-width="2"/>
  </g>
  <path d="M210 196l16 5-16 5z" fill="#742c2c"/>
  <g fill="#d9a54a">
    <rect x="160" y="330" width="4" height="7" opacity="0.9"/><rect x="246" y="318" width="4" height="7" opacity="0.8"/>
    <rect x="206" y="276" width="4" height="7" opacity="0.95"/><rect x="186" y="370" width="4" height="6" opacity="0.7"/>
    <rect x="224" y="380" width="4" height="6" opacity="0.6"/>
  </g>
  <rect y="520" width="400" height="140" fill="url(#fog)"/>
  <path d="M0 640 C80 610 140 650 200 630 C270 606 330 650 400 620 V800 H0Z" fill="url(#ground)"/>
  <rect y="600" width="400" height="120" fill="url(#fog)" opacity="0.6"/>
</svg>`;
