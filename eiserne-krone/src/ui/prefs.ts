// Bedienungs-Einstellungen (nur Darstellung, kein Spielzustand).
export interface Prefs { largeText: boolean }
const KEY = 'eiserne-krone:prefs';

export function loadPrefs(): Prefs {
  const d: Prefs = { largeText: false };
  try { return { ...d, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return d; }
}

export function savePrefs(p: Prefs): void {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* Speicher nicht verfügbar */ }
  applyPrefs(p);
}

export function applyPrefs(p: Prefs): void {
  document.documentElement.classList.toggle('large-text', p.largeText);
}
