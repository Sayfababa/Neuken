# PROJECT_STATUS

**Aktuelle Phase:** Phase 1 (Vertical Slice) fertiggestellt, wartet auf Abnahme durch den Auftraggeber auf dem iPhone.
**Stand:** 20.12.2026

## Erledigt
- Phase 0: Projekt (Vite + TypeScript, Vitest), Dokumentation, Datenmodell, Command-System, RNG-Ströme, Invarianten.
- Phase 1: spielbarer Kreislauf Neues Spiel → Welt → Provinz wählen → Produktion → Arbeitskräfte → Bauen → Ausbilden →
  Armee bewegen → Land nehmen / Krieg → KI reagiert → Nächster Monat → Speichern → Laden. Details je Kapitel in GAME_DESIGN.md.

## Testergebnisse (tatsächlich ausgeführt, dieser Stand)
- `npm run typecheck`: fehlerfrei.
- `npm test`: 47/47 bestanden (6 Dateien, ca. 17 s).
- `npm run e2e`: 60/60 Prüfungen bestanden auf 375×667, 390×844, 430×932, 1024×768 (Chromium-Emulation, kein echtes Gerät).
- `npm run sim -- 100 4`: 20 Läufe × 100 Runden ohne Invariantenfehler.
- Messwerte: Rundenberechnung 11–14 ms (Node) bzw. 6–8 ms (Chromium) bei 4 Reichen; Kartenbild-Zeichnen 0,4–0,7 ms
  (Median, Chromium auf Server-CPU, Gelände aus Cache; Cache-Neuaufbau bei Zoomstufenwechsel nicht separat gemessen);
  Spielstand 127–157 KB nach 100 Runden; JS-Bundle 150 KB (53 KB gzip).

## Getroffene Entscheidungen
- Neues Spiel im Unterordner `eiserne-krone/`; das frühere Projekt „Eternal Grind“ im Repository-Wurzelordner bleibt unverändert.
- TypeScript + Vite (Spec bevorzugt); keine Laufzeitbibliotheken außer lokalen Schriften.
- Kleine Karte (19×19) trägt genau 3 KI-Reiche; mehr Reiche ließen sich nicht ohne aneinandergrenzende Startgebiete platzieren.
- Inselwelt/mehrere Kontinente ausgelassen, da ohne Seefahrt nicht spielbar.
- Rekrutierung und Bauen nur über den Verwaltungssitz (Burg/Stadt-Symbol) bzw. passende Felder.
- Navigation im Prototyp: Reich · Wirtschaft · Krieg · Chronik. „Dynastie“ und „Rat“ (Spec) erscheinen erst mit ihren
  Kernfunktionen (Phase 2/3), um keine leeren Menüs zu zeigen.
- Steuer 0,045 statt erster Annahme 0,06, Soldatenunterhalt 0,5 (Simulation: Goldüberschuss).
- Command-IDs zur Doppelausführungs-Sperre liegen außerhalb des GameState (sonst wäre der Zustand nicht deterministisch).
- Bauaufträge brauchen im Prototyp keine Bauarbeiter (Spec Kap. 20 „Verfügbare Bauarbeiter“ folgt mit Phase 4).
- Herrscher sterben im Prototyp nicht (Tod/Erbfolge = Phase 2).

## Offene Punkte / bekannte Einschränkungen
- Kein Service Worker → noch nicht offline-fähig nach Installation (Phase 8).
- Nahrung und Gold werden mittelfristig zu reichlich (BALANCING.md) – Entscheidung über Spec-Werte steht aus.
- KI-Vorherrschaft beendet die Eroberungspartie nicht (nur eigener Untergang ist Niederlage).
- Keine Designbilder (`reference/`) im Repository; Grafiken sind vorläufige prozedurale Zeichnungen.
- Gelände-Cache wird beim Wechsel der Zoomstufe neu aufgebaut (kurzes Ruckeln möglich, auf Geräten zu prüfen).
- Auf echten iOS-Geräten noch nicht getestet.

## Bekannte Fehler
Keine bekannten Fehler offen. Während der Entwicklung behoben: Karten-Gesten fingen Berührungen des Auswahl-Panels ab;
Panel verdeckte „Nächster Monat“; zufällige Command-IDs machten Spielstände nicht-deterministisch; unbegrenzter
Marktfaktor aus manipulierten Importen.

## Nächste Schritte
Siehe ROADMAP.md → „Nächste konkrete Schritte“.
