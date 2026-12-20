# PROJECT_STATUS

**Aktuelle Phase:** Überarbeitung von Atmosphäre und Führung nach Rückmeldung des Auftraggebers (0.3.0); danach Phase 3.
**Stand:** 20.12.2026 (Phase 2)

## Erledigt
- Phase 0: Projekt (Vite + TypeScript, Vitest), Dokumentation, Datenmodell, Command-System, RNG-Ströme, Invarianten.
- Phase 1: spielbarer Kreislauf Neues Spiel → Welt → Provinz wählen → Produktion → Arbeitskräfte → Bauen → Ausbilden →
  Armee bewegen → Land nehmen / Krieg → KI reagiert → Nächster Monat → Speichern → Laden. Details je Kapitel in GAME_DESIGN.md.
- 0.3.0 (Rückmeldung „unübersichtlich, nicht dark medieval, man weiß nicht, was man tun kann“): Kanzler mit Rat und
  Sprungziel (`simulation/advisor.ts`), Monatsbericht, Begrüßungsbrief, neues Erscheinungsbild, gemalte Karte, Panel mit Reitern.
- Phase 2: Charaktere mit Familie, Merkmalen, Erinnerungen; Geburt, Erziehung, Tod; Heirat; Erbfolge mit drei
  Erbgesetzen und Regentschaft; Ambitionen; Stammbaum; Dynastie-Ansicht; Spielstand-Migration 1 → 2.
  Abnahme „Herrscher stirbt → korrekter Nachfolger → Weiterspielen ohne Datenfehler“ automatisiert (Vitest + Browser).

## Testergebnisse (tatsächlich ausgeführt, Stand Phase 2)
- `npm run typecheck`: fehlerfrei.
- `npm test`: 67/67 bestanden (8 Dateien, ca. 17 s).
- `npm run e2e`: 82/82 Prüfungen bestanden (inkl. Kanzler und Begrüßungsbrief) (Dynastie-Ablauf + 375×667, 390×844, 430×932, 1024×768; Chromium-Emulation, kein echtes Gerät).
- `npm run sim -- 120 4`: 20 Läufe ohne Invariantenfehler; zusätzlich 600 Runden (50 Jahre) × 4 Seeds und 300 Runden × 15 Läufe fehlerfrei.
- Messwerte: Rundenberechnung 12–24 ms (Node, steigt mit der Charakterzahl) bzw. 6–7 ms (Chromium, frühe Partie);
  Kartenbild 0,4–0,8 ms (Median, Chromium, Gelände aus Cache); nach 50 Jahren ca. 200–280 Charaktere (davon ca. 140–200
  lebend), Spielstand 310–360 KB; JS-Bundle 202 KB (70 KB gzip).

## Getroffene Entscheidungen
- Neues Spiel im Unterordner `eiserne-krone/`; das frühere Projekt „Eternal Grind“ im Repository-Wurzelordner bleibt unverändert.
- TypeScript + Vite (Spec bevorzugt); keine Laufzeitbibliotheken außer lokalen Schriften.
- Kleine Karte (19×19) trägt genau 3 KI-Reiche; mehr Reiche ließen sich nicht ohne aneinandergrenzende Startgebiete platzieren.
- Inselwelt/mehrere Kontinente ausgelassen, da ohne Seefahrt nicht spielbar.
- Rekrutierung und Bauen nur über den Verwaltungssitz (Burg/Stadt-Symbol) bzw. passende Felder.
- Navigation: Reich · Dynastie · Wirtschaft · Krieg (Chronik in „Dynastie“). „Rat“ (Spec) erscheint mit Phase 3.
- Steuer 0,045 statt erster Annahme 0,06, Soldatenunterhalt 0,5 (Simulation: Goldüberschuss).
- Command-IDs zur Doppelausführungs-Sperre liegen außerhalb des GameState (sonst wäre der Zustand nicht deterministisch).
- Bauaufträge brauchen im Prototyp keine Bauarbeiter (Spec Kap. 20 „Verfügbare Bauarbeiter“ folgt mit Phase 4).
- Erbfolge nur innerhalb der eigenen Dynastie; Gleichberechtigung der Geschlechter in allen Erbgesetzen.
- Heiratsangebote der KI an den Spieler gibt es noch nicht (nur Spieler → KI und KI ↔ KI).
- Verstorbene Hofadlige ohne Familie werden jährlich entfernt (begrenztes Speicherwachstum).
- Bauernhof-Ertrag 30 (Auftraggeber); seitdem treten in Langzeitläufen vereinzelt Hungerphasen bei KI-Reichen auf.

## Offene Punkte / bekannte Einschränkungen
- Kein Service Worker → noch nicht offline-fähig nach Installation (Phase 8).
- Gold wird mittelfristig zu reichlich (BALANCING.md); Goldsenken kommen mit Phase 4.
- KI-Vorherrschaft beendet die Eroberungspartie nicht (Niederlage: Untergang des Reiches oder Erlöschen der Dynastie).
- Testschnittstelle `window.__ek.killRuler()` existiert nur für die automatisierte Abnahme (keine Bedienung im Spiel).
- Keine Designbilder (`reference/`) im Repository; Grafiken sind vorläufige prozedurale Zeichnungen.
- Gelände-Cache wird beim Wechsel der Zoomstufe neu aufgebaut (kurzes Ruckeln möglich, auf Geräten zu prüfen).
- Auf echten iOS-Geräten noch nicht getestet.

## Bekannte Fehler
Keine bekannten Fehler offen. In Phase 2 behoben: zu große Wappen in Listen; Ereignis ohne kostenlose Option konnte
blockieren; untergegangene Reiche hinterließen offene Ereignisse; Mündigkeit einen Monat zu spät; Startfamilie mit zu
jungem Vater; unverständlicher Fehler beim Import unvollständiger Dateien; Löschen noch referenzierter Ehepartner.
In Phase 1 behoben: Karten-Gesten fingen Berührungen des Auswahl-Panels ab;
Panel verdeckte „Nächster Monat“; zufällige Command-IDs machten Spielstände nicht-deterministisch; unbegrenzter
Marktfaktor aus manipulierten Importen.

## Nächste Schritte
Siehe ROADMAP.md → „Nächste konkrete Schritte“.
