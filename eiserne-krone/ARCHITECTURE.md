# ARCHITECTURE

## Überblick
```
UI (src/ui)  ──issue(cmd)──▶  Command-System (src/core/commands.ts)  ──▶  GameState (reines JSON)
   │  liest                                  ▲                                   │
   ├─ MapRenderer (src/rendering) ── liest ──┘          advanceTurn (src/simulation/turn.ts)
   └─ Storage (src/storage) ◀── JSON ──────────────────  KI (src/ai) nutzt dieselben Commands
```
- Keine Framework-Abhängigkeit. Laufzeit-Abhängigkeiten: nur Schriftdateien (@fontsource, OFL). Entwicklung: Vite, TypeScript, Vitest.
- Spiellogik ist DOM-frei und läuft in Node (Tests, `npm run sim`). UI und Karte lesen den Zustand und schicken Commands.

## Module
| Ordner | Inhalt |
|---|---|
| `core/` | `types.ts` (Datenmodell), `rng.ts` (seed-basierte Ströme), `hex.ts` (axiale Koordinaten, Nachbarn, Pixel), `queries.ts` (lesende Helfer, IDs, Kalender), `commands.ts` (Validierung + Ausführung), `invariants.ts` |
| `data/` | alle Spielwerte: `balance.ts`, `terrain.ts`, `buildings.ts` (inkl. Stadtmauer), `units.ts`, `kingdoms.ts`, `events.ts`, `names.ts`, `traits.ts`, `dynasty.ts`, `ambitions.ts`, `politics.ts` (Rat, Verträge, Kriegsziele) |
| `world/` | `noise.ts`, `terrain-gen.ts` (Schritte 1–10), `provinces.ts` (11–13), `generate.ts` (Starts + Validierung) |
| `economy/` | `production.ts` (Erträge, Bilanz, Buchung, Ertragsschätzung), `labor.ts` (Arbeitskräfteverteilung), `trade.ts` |
| `military/` | `pathfinding.ts` (A*), `army.ts` (Verluste, Demobilisierung, Bewegungsbudget), `combat.ts`, `war.ts` (Kriegspunkte, Frieden, Untergang) |
| `simulation/` | `advisor.ts` (Kanzler: Ratschläge aus der Spiellage, ohne DOM), `newgame.ts` (Schritte 14–20), `turn.ts` (Phasen), `military-phase.ts`, `visibility.ts`, `headless.ts` |
| `characters/` | `family.ts` (Alter, Verwandtschaft, regierender Charakter, Merkmalswirkung, Meinung), `create.ts` (Startfamilien, Hofadel, Erziehung, Erinnerungen), `lifecycle.ts` (Geburt, Tod, Mündigkeit, Jahreswechsel, Ambitionen, Aufräumen), `succession.ts` (Erbfolge, Regentschaft, Nachruf, Beiname), `marriage.ts` |
| `politics/` | `council.ts` (Ratsämter, Wirkungen `councilEffects`, Ernennung, Pflege), `diplomacy.ts` (Verträge, Bewertung, Geschenke, Handelsgold, Bündnisbeistand, monatliche Beziehungspflege) |
| `events/` | `engine.ts` (Auslösung, Beschreibung, Entscheidung, Friedensangebote an den Spieler) |
| `ai/` | `ai.ts` (Wahrnehmung → Bedrohung → Ziele → Nutzen → Commands) |
| `storage/` | `saves.ts` (IndexedDB/localStorage/Arbeitsspeicher, Slots, Rotation), `validate.ts` (Import-Prüfung, Migration) |
| `rendering/` | `map.ts` (Canvas-Renderer: Gelände-Cache, dünne Reichsgrenzen, Flussläufe nach Gefälle, Siedlungen, Stadtmauern, Heere, Nebel), `sprites.ts` (gemalte Bilder laden, Rückfall auf Zeichnungen), `glyphs.ts`, `input.ts` (Gesten) |
| `ui/` | `app.ts` (Bildschirme), `game.ts` (Spielansicht), `sheet.ts`, `panels.ts`, `council.ts` (Reiter „Rat“: Ämter, Diplomatie, Kriegszieldialog), `newgame.ts`, `dynasty.ts`, `portrait.ts`, `vignettes.ts`, `heraldry.ts`, `icons.ts`, `scene.ts`, `dom.ts`, `prefs.ts` |

## Command-Ablauf
`issue(state, actor, payload)` → `makeCommand` (ID) → `dispatch`: Doppelausführung (ID je Sitzung, nicht im State) → Runde
stimmt → Akteur lebt → `execute`: vollständige Prüfung **vor** jeder Änderung, dann atomare Änderung → `CommandResult`
(`ok`, `error`, `info`, `reasons`). Sofort wirksam: Bauen/Ausbauen/Abbrechen (Kosten sofort), Arbeiter, Rekrutierung
(Kosten + Einzug sofort, Truppen nach Ausbildung), Marschbefehl (Bewegung beim Monatswechsel), Zusammenführen,
Demobilisieren, Krieg, Frieden (sofortige Bewertung; an den Spieler als Entscheidung), Handel, Ereigniswahl.
Monatswechsel: `advance(state, mode)` → `advanceTurn` (nicht als Command, da er Phasen über alle Akteure ausführt).

## Determinismus
Alle Zufallszahlen über `rand(state.rng, stream)`; Zustände im GameState. Iteration immer über sortierte IDs
(`compareIds`, natürliche Sortierung). Test: gleicher Zustand + gleiche Commands ⇒ byte-identisches JSON; Speichern/Laden
mitten im Spiel ändert den weiteren Verlauf nicht. Die Karte nutzt für Grafikvarianz eine eigene Hash-Funktion.

## Rendering
Ein `<canvas>`; Welt-Pixelkoordinaten je Feld, Kamera (Mittelpunkt + Zoom 0,2–3). Geländeebene wird je Zoomstufe
(Maßstab 0,5–2 in 0,5-Schritten, Pixelobergrenze beachtet) in ein Offscreen-Canvas gerendert und wiederverwendet.
Dynamische Ebenen (Politik, Grenzen, Siedlungen, Gebäude, Nebel, Auswahl, Armeen, Beschriftung) mit Viewport-Culling.
Neuzeichnen nur auf Anforderung (`requestAnimationFrame`, keine Dauerschleife). Gemessen: siehe PROJECT_STATUS.md.

## Plattform
Safe Areas über `env(safe-area-inset-*)`, `viewport-fit=cover`, Höhe über `position: fixed; inset: 0`.
Speicher: Autosave bei `visibilitychange`/`pagehide` (iOS-Lebenszyklus). Service Worker folgt in Phase 8;
im Artifact-Rahmen sind Service Worker und Downloads gesperrt (Export dort über Zwischenablage).
