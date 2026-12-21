# AGENTS.md – Übergabe für jeden KI-Assistenten (ChatGPT, Codex, Claude, …)

Diese Datei ist der Einstieg für jede neue Sitzung, egal mit welchem Assistenten. Sie fasst alles zusammen, was man
braucht, um an **EISERNE KRONE** weiterzuarbeiten. `CLAUDE.md` enthält dieselben Regeln (für Claude) und gilt ebenso.

## 1. Was ist das?
Dark-Medieval-Grand-Strategy, Einzelspieler, offline, rundenbasiert (1 Runde = 1 Monat, Start Januar 1080), für
iPhone/iPad als HTML5-Web-App (später native iOS-App über Capacitor). Leitmotiv: „Könige sterben. Dynastien überdauern.“
Grundlage ist der „Master-Prompt 4.0“ des Auftraggebers (77 Kapitel); seine Regeln stehen in `GAME_DESIGN.md` mit
Umsetzungsstatus je Kapitel. Entwicklung in Phasen 0–8 (`ROADMAP.md`).

## 2. Der Auftraggeber
- Kann **nicht programmieren**, testet im iPhone-Browser, schreibt Deutsch (oft knapp, mit Screenshots).
- Antworten **auf Deutsch**, beschreiben, **was er sieht und testen kann** – keinen Code, keine Fachbegriffe.
- Er entscheidet über Spielinhalte; Rückmeldungen zur Optik werden ernst genommen und sofort umgesetzt.
- Bisherige Wünsche (chronologisch): Phase 0–2 · Bauernhof-Ertrag 30 · „zu leer, nicht dark medieval“ → Kanzler,
  gemalte Karte · eigene Sprite-Sheets eingebaut · Kanzler-Tipp schließbar · Monatsbericht · Phase 3a (Rat, Verträge,
  Kriegsziele) · „zu hell, zu fröhlich“ → düstere Bilder · Mauerbau/Belagerung · einheitliche Bildgrößen ·
  **„schwarz, normales Fenster, ohne Papier-Optik, alles clean“** · dünnere Grenzen, natürlichere Flüsse.
- Offene Fragen an ihn: Sind durchgehende **Grenzwälle** gewünscht (bisher nur Stadtmauern um Burgen)? Ist die Optik
  dunkel genug? Sollen kurze Meldungen (Toasts) nach oben wandern?

## 3. Verbindliche Regeln (Kurzfassung, vollständig in `CLAUDE.md`)
- Keine Werbung, Lootboxen, Premiumwährung, Pay-to-win, Echtzeit-Wartezeiten, Login-Belohnungen, Registrierung,
  Online-Pflicht, externen KI-APIs. **Keine toten Buttons**, keine vorgetäuschten Funktionen; Unfertiges bleibt unsichtbar.
- Spiellogik (`src/core`, `world`, `economy`, `military`, `politics`, `characters`, `simulation`, `ai`, `events`,
  `storage/validate`) kennt **kein DOM, kein Canvas, keine Uhrzeit**.
- **Jede Zustandsänderung über Commands** (`src/core/commands.ts`: `issue`/`dispatch`). KI und Spieler nutzen dieselben
  Commands. Einzige Ausnahme: die Rundenberechnung `advanceTurn` (`src/simulation/turn.ts`).
- **Determinismus:** Zufall nur aus `src/core/rng.ts` (Ströme world/combat/events/ai/misc/characters); Objekte immer
  sortiert durchlaufen (`compareIds`); kein `Math.random`/`Date` in der Simulation.
- Alle Spielwerte in `src/data/`. Die UI rechnet keine eigenen Formeln, sie ruft Simulationsfunktionen.
- GameState ist reines JSON, Referenzen nur über IDs, Invarianten in `src/core/invariants.ts`.
- **Besitz und Besatzung bleiben getrennt** (`ownerId` vs. `controllerId`).
- Touch-Ziele ≥ 44 px, kein horizontaler Überlauf, Safe Areas. UI-Texte deutsch. Eigene Inhalte, keine Kopien anderer Spiele.
- **Keine erfundenen Testergebnisse.** Keine destruktiven Aktionen ohne Zustimmung.

## 4. Technik und Befehle (im Ordner `eiserne-krone/`)
TypeScript + Vite, Canvas 2D, IndexedDB (Fallback localStorage/Arbeitsspeicher), Vitest, Playwright (E2E).
```
npm install
npm run dev                 # Entwicklungsserver (auch im WLAN per IP auf dem iPhone öffnen)
npm run typecheck           # TypeScript
npm test                    # Vitest: 81 Tests (Unit, Integration, Langzeit-Simulation)
npm run build               # statischer Build nach dist/
npm run e2e                 # Browser-Durchlauf (nach build), 128 Prüfungen, Screenshots in tests/e2e/out/
npm run sim -- 300 4        # Headless-Simulation: 5 Weltformen × 4 Seeds × 300 Monate, nur KI
python3 tools/slice_assets.py   # Bilder aus art-src/*.png neu zerlegen + düster einfärben (dauert > 2 Min.)
```
Arbeitsablauf je Schritt: implementieren → Tests → `typecheck && test` → `build && e2e` → bei Regeländerungen `sim` →
Doku (`PROJECT_STATUS.md`, `CHANGELOG.md`, betroffene Fach-Dokus) → Commit.

**Git:** Repository `sayfababa/neuken`, Arbeitsbranch `claude/stoic-wright-n7d7v3`. Commit-Präfixe `feat(...)`,
`fix(...)`, `style(...)`, `docs:`. Das alte Projekt „Eternal Grind“ im Wurzelordner nicht anfassen.

**Test-Link für den Auftraggeber:** https://claude.ai/artifact/PT4VUatWNiVNvzRdz6APAU – ein privates Claude-Artifact.
Es kann **nur aus einer Claude-Sitzung** aktualisiert werden (Werkzeug `publish_files` mit allen Dateien aus `dist/`).
Andere Assistenten brauchen einen eigenen Weg, z. B. `dist/` auf GitHub Pages, Netlify oder einen beliebigen
statischen Webserver legen (alle Pfade sind relativ, `vite.config.ts` hat `base: './'`, der Build funktioniert
auch aus einem Unterordner) oder den Auftraggeber `npm run dev` im WLAN öffnen lassen. Dem Auftraggeber dann den neuen Link nennen.

## 5. Architektur in einem Absatz
`src/ui` zeigt an und schickt Commands → `src/core/commands.ts` prüft und führt aus → GameState (JSON). Einmal pro Monat
läuft `advanceTurn` mit fester Phasenfolge: KI → Versorgung → Bewegung/Kampf → Belagerung → Wirtschaft → Bau/Rekrutierung
→ Bevölkerung → Charaktere → Politik (Kriegsmüdigkeit, Diplomatie, Rat) → Ereignisse → Sieg → `turn++` → Mündigkeit.
Karte: `src/rendering/map.ts` (Gelände-Cache, Grenzen, Flüsse, Siedlungen, Mauern, Heere, Nebel). Details:
`ARCHITECTURE.md`, Datenmodell: `DATA_MODELS.md` (Spielstand-Version 3, Migrationen in `src/storage/validate.ts`).

## 6. Stand (Version 0.6.2)
- **Fertig:** Phase 0–2, Phase 3a (Königlicher Rat, Verträge, Bündnisse, Geschenke, Kriegsziele, Ansprüche),
  Stadtmauern mit Belagerung/Bresche, Kanzler-Ratgeber, Monatsbericht, gemalte Grafik (düster eingefärbt),
  schlichte schwarze Oberfläche, dünne Reichsgrenzen, natürliche Flüsse. Details: `PROJECT_STATUS.md`, `CHANGELOG.md`.
- **Gestaltung jetzt:** schwarze Fenster (#131210) mit feinem Rand, flache Knöpfe, gedämpftes Gold, keine Papier-,
  Leder- oder Metalltexturen in der Oberfläche (letzter Block in `styles/main.css`). Gemalte Bilder bleiben.
  Nicht zurück zur Pergament-Optik wechseln – der Auftraggeber hat sie ausdrücklich abgelehnt.
- **Nicht getestet:** echte iOS-Geräte, Offline-Betrieb (kein Service Worker).

## 7. Nächste Schritte
1. Rückmeldung des Auftraggebers zur schwarzen Oberfläche, zu Grenzen und Flüssen abwarten bzw. einarbeiten.
2. Seine offenen Fragen klären (Grenzwälle? noch dunkler? Toasts nach oben?).
3. **Phase 3b:** Titel (Graf/Herzog/König) mit Erbgesetz je Titel, Vasallen mit Loyalität und Verträgen, Integration
   eroberter Provinzen, Gesetze mit Gewinnern/Verlierern, Adelsfraktionen mit Warnzeichen.
4. Danach Phase 4 (Wirtschaftliche Tiefe, Goldsenken – Gold häuft sich bei der KI an), siehe `ROADMAP.md`.

## 8. Dokumente
`PROJECT_STATUS.md` (Stand, Tests, Entscheidungen, offene Punkte) · `GAME_DESIGN.md` (alle Regeln mit Status) ·
`ARCHITECTURE.md` · `DATA_MODELS.md` · `BALANCING.md` · `AI_DESIGN.md` · `ART_DIRECTION.md` · `ART_PROMPTS.md`
(Prompts für die Sprite-Sheets) · `TESTING.md` · `ROADMAP.md` · `CHANGELOG.md` · `README.md`.
Zukünftige Funktionen nie als umgesetzt dokumentieren; nach jedem Abschnitt Status und Changelog aktualisieren.
