# EISERNE KRONE – dauerhafte Entwicklungsregeln

Dark-Medieval-Grand-Strategy (Einzelspieler, offline, rundenbasiert) für iPhone/iPad als HTML5-Web-App.
Leitmotiv: „Könige sterben. Dynastien überdauern.“

Hinweis: `AGENTS.md` enthält dieselben Regeln plus eine vollständige Übergabe für andere Assistenten (z. B. ChatGPT).

## Zu Beginn jeder Sitzung lesen
`PROJECT_STATUS.md` (Stand, offene Punkte) → `GAME_DESIGN.md` (vollständige Regeln aus dem Master-Prompt 4.0,
mit Umsetzungsstatus je Kapitel) → `ARCHITECTURE.md` → bei Bedarf `DATA_MODELS.md`, `BALANCING.md`, `AI_DESIGN.md`,
`TESTING.md`, `ART_DIRECTION.md`, `ROADMAP.md`. Nach jedem relevanten Abschnitt Status/Changelog aktualisieren.
Zukünftige Funktionen nie als implementiert dokumentieren.

## Auftraggeber
Kann nicht programmieren, testet im iPhone-Browser. Rückmeldungen beschreiben, was er sieht und testen kann – keinen Code.
Test-Link (privates Artifact, nach jedem Abschnitt neu veröffentlichen, siehe unten): https://claude.ai/artifact/PT4VUatWNiVNvzRdz6APAU
(Artifact-Slug `b5cc8a38-2797-460c-b380-3da48f3afc95`).

## Verbindliche Regeln
- Keine Werbung, Lootboxen, Premiumwährung, Pay-to-win, Echtzeit-Wartezeiten, Login-Belohnungen, Pflichtregistrierung,
  Online-Pflicht oder externe KI-APIs. Keine toten Buttons, leeren Menüs, vorgetäuschten Funktionen. Unfertiges bleibt ausgeblendet.
- Spiellogik (`src/core`, `world`, `economy`, `military`, `simulation`, `ai`, `events`, `storage/validate`) kennt kein DOM,
  kein Canvas, keine Uhrzeit. Die Simulation läuft headless (`npm run sim`).
- Jede Zustandsänderung läuft über `src/core/commands.ts` (`issue`/`dispatch`). KI und Spieler nutzen dieselben Commands.
  Ausnahme: die Rundenberechnung `advanceTurn` (`src/simulation/turn.ts`) mit fester Phasenreihenfolge.
- Determinismus: nur `src/core/rng.ts` (Ströme world/combat/events/ai/misc) für Spielzufall. Iterationen über Objekte immer
  sortiert (`compareIds`). Kein `Math.random`, `Date` oder Iterationsreihenfolge in der Simulation. Grafik darf eigenen Zufall nutzen.
- Alle Spielwerte in `src/data/` (vor allem `balance.ts`). Die UI rechnet nie eigene Formeln, sondern ruft Simulationsfunktionen.
- GameState ist reines JSON (keine Funktionen, DOM, Timer). Referenzen nur über IDs. Invarianten in `src/core/invariants.ts`.
- UI-Texte deutsch. Spielinhalte (Namen, Wappen, Grafiken) sind eigene Schöpfungen; keine Kopien bestehender Spiele.
- Touch-Ziele ≥ 44 px, keine horizontalen Überläufe, Safe Areas beachten. Lesbarkeit vor Atmosphäre.
- Keine destruktiven Aktionen ohne Zustimmung. Nur notwendige Abhängigkeiten. Keine erfundenen Testergebnisse oder Messwerte.

## Arbeitsablauf je Schritt
Implementieren → Tests schreiben/anpassen → `npm run typecheck && npm test` → `npm run build && npm run e2e` →
bei Simulationsänderungen `npm run sim -- 100 4` → Fehler beheben → Doku (`PROJECT_STATUS.md`, `CHANGELOG.md`) → Commit.
Branch: `claude/stoic-wright-n7d7v3`. Commit-Präfix z. B. `feat(phase1): …`.

## Test-Link aktualisieren
`npm run build`, dann Artifact-Tool `publish_files` mit `slug` des Test-Links, allen Dateien aus `dist/`
(`index.html`, `assets/*`, `manifest.webmanifest`, `icon.svg`) und `mode: "replace"`. Vorher `get_artifact` für `base_version`.
Im Artifact-Rahmen sind Service Worker und Downloads gesperrt; IndexedDB kann fehlen (Spiel fällt auf localStorage/Arbeitsspeicher zurück).

## Befehle
`npm run dev` (Entwicklungsserver) · `npm run build` · `npm test` · `npm run e2e` (nach Build) · `npm run sim -- <runden> <seeds> [form]`
