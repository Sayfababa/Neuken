// Eigene, schlichte Strich-Symbole (keine Emojis). viewBox 0 0 24 24.
const P: Record<string, string> = {
  gold: '<circle cx="12" cy="12" r="8" fill="#c9a44e" stroke="#6b5420"/><circle cx="12" cy="12" r="4.5" fill="none" stroke="#8a6c2c"/>',
  food: '<path d="M12 21V8" stroke="#c7b46a" stroke-width="1.6"/><path d="M12 9c-3-1-4-4-4-6 3 0 4 3 4 6zm0 0c3-1 4-4 4-6-3 0-4 3-4 6zm0 5c-3-1-4-4-4-6 3 0 4 3 4 6zm0 0c3-1 4-4 4-6-3 0-4 3-4 6z" fill="#c7b46a"/>',
  wood: '<rect x="3" y="9" width="18" height="6" rx="3" fill="#7a5a36" stroke="#3e2c18"/><circle cx="18" cy="12" r="2.3" fill="#b98c55" stroke="#3e2c18"/>',
  stone: '<path d="M4 18l3-8 6-3 6 4 1 7z" fill="#8d8a82" stroke="#45433e"/><path d="M7 10l5 3 7-2M12 13v5" stroke="#5f5c55" fill="none"/>',
  iron: '<path d="M4 16h16l-2 4H6z" fill="#7d8790" stroke="#3a4046"/><path d="M6 16l2-5h8l2 5" fill="#9aa5ad" stroke="#3a4046"/>',
  prestige: '<path d="M4 17l2-9 4 4 2-6 2 6 4-4 2 9z" fill="#c9a44e" stroke="#6b5420"/><rect x="4" y="17" width="16" height="3" fill="#a8873e"/>',
  realm: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 11h8M12 7v9" stroke="currentColor" stroke-width="1.4"/>',
  economy: '<path d="M4 20h16M6 20V10M10 20V6M14 20v-8M18 20V8" stroke="currentColor" stroke-width="1.8" fill="none"/>',
  war: '<path d="M5 19L18 6M18 6h-4M18 6v4M19 19L6 6M6 6h4M6 6v4" stroke="currentColor" stroke-width="1.7" fill="none"/>',
  chronicle: '<path d="M6 3h10l3 3v15H6z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9 9h7M9 13h7M9 17h5" stroke="currentColor" stroke-width="1.3"/>',
  dynasty: '<path d="M4 18l2-10 4 4 2-6 2 6 4-4 2 10z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 21h14" stroke="currentColor" stroke-width="1.6"/>',
  more: '<path d="M6 7l5 5-5 5M13 7l5 5-5 5" stroke="currentColor" stroke-width="2" fill="none"/>',
};

export function icon(name: string, cls = ''): string {
  return `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${P[name] ?? ''}</svg>`;
}
