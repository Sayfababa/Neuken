import '@fontsource/cinzel/latin-700.css';
import '@fontsource/eb-garamond/latin-400.css';
import '@fontsource/eb-garamond/latin-600.css';
import '@fontsource/eb-garamond/latin-400-italic.css';
import '../styles/main.css';
import { App } from './ui/app';
import { checkInvariants } from './core/invariants';
import { issue } from './core/commands';
import { advanceTurn } from './simulation/turn';
import { killCharacter } from './characters/lifecycle';

const app = new App(document.getElementById('app')!);
void app.mainMenu();

// Schnittstelle für automatisierte Browser-Tests (liest/handelt nur über dieselben Regeln).
(window as unknown as { __ek: unknown }).__ek = {
  state: () => app.current(),
  invariants: () => { const s = app.current(); return s ? checkInvariants(s) : []; },
  issue: (payload: Parameters<typeof issue>[2]) => { const s = app.current(); return s ? issue(s, s.playerRealmId, payload) : null; },
  frameMs: () => app.frameMs(),
  tileScreen: (i: number) => app.tileScreen(i),
  // Nur für die automatisierte Abnahme „Herrscherwechsel“: lässt den Herrscher des Spielers sterben.
  killRuler: () => { const s = app.current(); if (s) killCharacter(s, s.characters[s.realms[s.playerRealmId].rulerId], 'Testlauf'); },
  advance: () => { const s = app.current(); return s ? advanceTurn(s) : null; },
};
