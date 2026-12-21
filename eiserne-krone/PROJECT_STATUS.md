# PROJECT_STATUS

**Aktuelle Phase:** 0.6.2 (düstere Bilder, Stadtmauern, schlichte schwarze Oberfläche, dünne Grenzen, natürliche Flüsse);
als Nächstes Rückmeldung des Auftraggebers, dann Phase 3b. Einstieg für jeden Assistenten: `AGENTS.md`.
**Stand:** 21.12.2026 (0.6.2)

## Erledigt
- Phase 0: Projekt (Vite + TypeScript, Vitest), Dokumentation, Datenmodell, Command-System, RNG-Ströme, Invarianten.
- Phase 1: spielbarer Kreislauf Neues Spiel → Welt → Provinz wählen → Produktion → Arbeitskräfte → Bauen → Ausbilden →
  Armee bewegen → Land nehmen / Krieg → KI reagiert → Nächster Monat → Speichern → Laden. Details je Kapitel in GAME_DESIGN.md.
- 0.3.0 (Rückmeldung „unübersichtlich, nicht dark medieval, man weiß nicht, was man tun kann“): Kanzler mit Rat und
  Sprungziel (`simulation/advisor.ts`), Monatsbericht, Begrüßungsbrief, neues Erscheinungsbild, gemalte Karte, Panel mit Reitern.
- Phase 2: Charaktere mit Familie, Merkmalen, Erinnerungen; Geburt, Erziehung, Tod; Heirat; Erbfolge mit drei
  Erbgesetzen und Regentschaft; Ambitionen; Stammbaum; Dynastie-Ansicht; Spielstand-Migration 1 → 2.
  Abnahme „Herrscher stirbt → korrekter Nachfolger → Weiterspielen ohne Datenfehler“ automatisiert (Vitest + Browser).
- 0.4.0: gemalte Grafik aus den Sprite-Sheets des Auftraggebers; Kanzler einklappbar; Monatsbericht nach jedem Monat.
- Phase 3a (0.5.0): Königlicher Rat mit 6 Ämtern und messbarer Wirkung (`politics/council.ts`), Verträge (Pakt, Handel,
  Zugang, Bündnis), Geschenke, Kanzlerauftrag, Bündnisverteidigung, Kriegsziele (Eroberung, Rückeroberung mit
  Ansprüchen, Tribut, Handelsrechte), KI-Diplomatie inkl. Angeboten an den Spieler, Navigationspunkt „Rat“,
  Spielstand-Migration 2 → 3.
- 0.6.0: Optik düsterer (Bild-Pipeline + Palette), Stadtmauern in 3 Stufen mit Belagerungswirkung und Bresche, KI-Mauerbau.
- 0.6.1: Papier-Optik entfernt – schlichte schwarze Fenster, flache Knöpfe (Wunsch Auftraggeber). Einheitliche Bildgrößen.
- 0.6.2: dünne Reichsgrenzen ohne Leuchtrand, Flüsse als geschwungene Läufe nach Gefälle; Übergabe-Doku `AGENTS.md`.

## Testergebnisse (tatsächlich ausgeführt, Stand Phase 3a)
- `npm run typecheck`: fehlerfrei.
- `npm test`: 81/81 bestanden (10 Dateien; Stand 0.6.0).
- `npm run e2e`: 128/128 Prüfungen bestanden (auch nach 0.6.0) (Rat-Ablauf 375×667, Dynastie-Ablauf + 375×667, 390×844, 430×932, 1024×768; Chromium-Emulation, kein echtes Gerät).
- `npm run sim -- 300 4`: 20 Läufe (5 Weltformen × 4 Seeds, je 25 Jahre) ohne Invariantenfehler. Je Lauf 1–34 Verträge
  geschlossen, Bündniskriege in 15 von 20 Läufen, Rat fast immer voll besetzt (6/6). In 3 Läufen (gleiche Reichskonstellation)
  bleibt es 25 Jahre ohne Krieg – so war es schon vor Phase 3a.
- 0.6.0: `npm run sim -- 300 2` (10 Läufe) ohne Invariantenfehler; KI baut je Partie 9–17 Mauern (Testläufe über 15 Jahre).
- Frühere Messungen (Phase 2): 600 Runden (50 Jahre) × 4 Seeds und 300 Runden × 15 Läufe fehlerfrei.
- Messwerte: Rundenberechnung 12–24 ms (Node, steigt mit der Charakterzahl) bzw. 6–7 ms (Chromium, frühe Partie);
  Kartenbild 0,4–0,8 ms (Median, Chromium, Gelände aus Cache); nach 50 Jahren ca. 200–280 Charaktere (davon ca. 140–200
  lebend), Spielstand 310–360 KB; JS-Bundle 202 KB (70 KB gzip).

## Getroffene Entscheidungen
- Neues Spiel im Unterordner `eiserne-krone/`; das frühere Projekt „Eternal Grind“ im Repository-Wurzelordner bleibt unverändert.
- TypeScript + Vite (Spec bevorzugt); keine Laufzeitbibliotheken außer lokalen Schriften.
- Kleine Karte (19×19) trägt genau 3 KI-Reiche; mehr Reiche ließen sich nicht ohne aneinandergrenzende Startgebiete platzieren.
- Inselwelt/mehrere Kontinente ausgelassen, da ohne Seefahrt nicht spielbar.
- Rekrutierung und Bauen nur über den Verwaltungssitz (Burg/Stadt-Symbol) bzw. passende Felder.
- Navigation: Reich · Dynastie · Rat · Wirtschaft · Krieg (Chronik in „Dynastie“, Diplomatie in „Rat“).
- Steuer 0,045 statt erster Annahme 0,06, Soldatenunterhalt 0,5 (Simulation: Goldüberschuss).
- Command-IDs zur Doppelausführungs-Sperre liegen außerhalb des GameState (sonst wäre der Zustand nicht deterministisch).
- Bauaufträge brauchen im Prototyp keine Bauarbeiter (Spec Kap. 20 „Verfügbare Bauarbeiter“ folgt mit Phase 4).
- Erbfolge nur innerhalb der eigenen Dynastie; Gleichberechtigung der Geschlechter in allen Erbgesetzen.
- Heiratsangebote der KI an den Spieler gibt es noch nicht (nur Spieler → KI und KI ↔ KI). Vertragsangebote der KI an den Spieler gibt es (als Entscheidung).
- Vertragsbewertung wird dem Spieler vorab angezeigt („würde wohl angenommen“), damit Ablehnungen nachvollziehbar sind.
- Ein Reich hat in der Regel höchstens einen Verbündeten (jeder weitere senkt die Annahme um 15); sonst bildeten sich in
  Simulationen Bündnisblöcke aller KI-Reiche.
- Phase 3 wurde geteilt: 3a (Rat, Diplomatie, Kriegsziele) jetzt, 3b (Titel, Vasallen, Gesetze, Fraktionen) danach.
- Verstorbene Hofadlige ohne Familie werden jährlich entfernt (begrenztes Speicherwachstum).
- Bauernhof-Ertrag 30 (Auftraggeber); seitdem treten in Langzeitläufen vereinzelt Hungerphasen bei KI-Reichen auf.

## Offene Fragen an den Auftraggeber
- Durchgehende Grenzwälle gewünscht? Optik dunkel genug? Kurze Meldungen (Toasts) nach oben verschieben?

## Offene Punkte / bekannte Einschränkungen
- Durchgehende Grenzwälle (Idee des Auftraggebers, rote Linie im Screenshot) noch nicht umgesetzt; Mauern schützen bisher
  nur Verwaltungssitze. Belagerungsgerät und Aushungern fehlen.
- Kein Service Worker → noch nicht offline-fähig nach Installation (Phase 8).
- Gold wird mittelfristig zu reichlich (BALANCING.md; in Langzeitläufen erreichen viele Reiche die Lagergrenze 20 000); Goldsenken kommen mit Phase 4.
- Keine Koalitionen gegen übermächtige Reiche und keine Kriegsbeteiligung von Verbündeten des Angreifers (nur Verteidigung).
- KI-Vorherrschaft beendet die Eroberungspartie nicht (Niederlage: Untergang des Reiches oder Erlöschen der Dynastie).
- Testschnittstelle `window.__ek.killRuler()` existiert nur für die automatisierte Abnahme (keine Bedienung im Spiel).
- Keine Designbilder (`reference/`) im Repository; Grafiken sind vorläufige prozedurale Zeichnungen.
- Gelände-Cache wird beim Wechsel der Zoomstufe neu aufgebaut (kurzes Ruckeln möglich, auf Geräten zu prüfen).
- Auf echten iOS-Geräten noch nicht getestet.

## Bekannte Fehler
Keine bekannten Fehler offen. In Phase 3a behoben: verstorbene Räte wurden beim Aufräumen gelöscht, obwohl sie noch im Rat
standen; ein Erbe behielt nach der Thronbesteigung sein Ratsamt. In Phase 2 behoben: zu große Wappen in Listen; Ereignis ohne kostenlose Option konnte
blockieren; untergegangene Reiche hinterließen offene Ereignisse; Mündigkeit einen Monat zu spät; Startfamilie mit zu
jungem Vater; unverständlicher Fehler beim Import unvollständiger Dateien; Löschen noch referenzierter Ehepartner.
In Phase 1 behoben: Karten-Gesten fingen Berührungen des Auswahl-Panels ab;
Panel verdeckte „Nächster Monat“; zufällige Command-IDs machten Spielstände nicht-deterministisch; unbegrenzter
Marktfaktor aus manipulierten Importen.

## Nächste Schritte
Siehe ROADMAP.md → „Nächste konkrete Schritte“.
