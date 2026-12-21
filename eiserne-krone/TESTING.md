# TESTING

## Befehle
| Befehl | Inhalt |
|---|---|
| `npm run typecheck` | TypeScript strikt |
| `npm test` | Vitest: `tests/unit`, `tests/integration`, `tests/simulation` |
| `npm run build && npm run e2e` | Playwright-Durchlauf im echten Chromium auf vier Viewports |
| `npm run sim -- 100 4 [form]` | Headless-Balancing-Simulator, nur KI, druckt Kennzahlen, Exit-Code ≠ 0 bei Invariantenfehlern |

## Abdeckung (Vitest, 81 Tests)
- **core**: Offset↔axial, Nachbarn (Anzahl, Symmetrie), Distanz, Pixel↔Hex, RNG-Determinismus, unabhängige Ströme,
  Serialisierbarkeit des RNG-Zustands, Wertebereiche.
- **world**: gleicher Seed = gleiche Welt, verschiedene Seeds verschieden; je Weltform 5 Seeds: Invarianten, Provinzen
  zusammenhängend, Startreiche mit 3 Provinzen, Hauptstadt, Nahrungsquelle, erreichbaren fremden Nachbarn, positiver
  Goldbilanz; Startbesitz exakt laut Spec.
- **rules**: Buchungsformel, keine negativen Bestände, Fehlbedarf, Lagerlimit, Saison- und Arbeitskräfteeinfluss;
  Bauaufträge (Kosten, ungültig ändert nichts, kein Doppelbau), Fertigstellung, Abbruch mit 75 %, Doppelausführung;
  Rekrutierung entzieht Arbeitskräfte ohne neue Bevölkerung, Demobilisierung gibt zurück, Kaserne nötig,
  manuelle Arbeiter begrenzt; Handel ohne Arbeitsgewinn (Arbitrage), Preisgrenzen.
- **military**: Pfade zusammenhängend/ohne Wasser, fremdes Gebiet ohne Krieg gesperrt, Verluste in Grenzen und
  reproduzierbar (50 Kämpfe), Konter ohne Automatik-Sieg, neutrales Aufgebot; Besetzung ≠ Besitz, Abtretung per Frieden,
  Waffenstillstand, Landnahme einer herrenlosen Provinz.
- **integration**: Determinismus (gleicher Zustand + Commands → identisches JSON über 30 Runden), ausstehende Entscheidung
  blockiert, Kalender, Speichern/Laden verlustfrei und mit identischem Fortgang, Import-Ablehnung (kein JSON,
  neuere Version, unvollständig, zu groß, kaputte Referenz, negative Werte).
- **dynasty**: Startfamilien und Hofadel; Erbfolge-Reihenfolgen für Erstgeburt, Jüngstenrecht, Wahl; **Abnahme Phase 2**
  (Herrscher stirbt → richtiger Erbe, Herrschaft beendet, Legitimität, Chronik, Witwenstand, 36 weitere Monate fehlerfrei);
  minderjähriger Erbe mit Regent und Mündigkeit; Erlöschen (Spieler verliert, KI neues Haus); Heiratsregeln, Bewertung
  fremder Höfe, Krieg verhindert Heirat; Geburten und Erziehung; Erinnerungen (Verblassen, Obergrenze, Loyalität);
  Merkmalswirkung (Gier → Steuern); Ambition wählen/erfüllen; Migration eines echten Version-1-Spielstands; Aufräumen.
- **advisor**: erster Rat ist ein gültiger Bauplatz, Hunger wird dringend gemeldet, Landnahme bei starkem Heer, nichts nach Niederlage.
- **events**: jedes Ereignis hat eine Option ohne Voraussetzungen.
- **walls** (0.6.0): Mauer nur am Sitz, Wirkung erst nach Fertigstellung, Steinkosten, alte Stufe während des Ausbaus;
  Belagerung dauert 1 + Befestigung Monate, Bresche senkt die Mauerstufe.
- **politics** (Phase 3a): Startrat besetzt und regelkonform; Ernennungsregeln, Entlassung mit Erinnerung, Schatzmeister
  erhöht Steuern messbar; frei werdendes Amt nach Tod; Pakt verhindert Kriegserklärung, Kündigung kostet Beziehung/Prestige;
  Ablehnungssperre 6 Monate; Handelsgold in der Bilanz; Zugangsvertrag öffnet Gebiet; Geschenk inkl. Abschwächung;
  KI-Vertragsangebot an den Spieler als Entscheidung; Bündnisbeistand und Ende mit dem Hauptkrieg; Tribut; Anspruch nach
  Abtretung ermöglicht Rückeroberung; Migration 2 → 3 deterministisch und spielbar.
- **simulation**: 5 Weltformen × 3 Seeds × 60 Runden + 1 × 100 Runden, nur KI, Invarianten nach jeder Runde.

## E2E (`tests/e2e/run.mjs`, 128 Prüfungen)
Rat-Ablauf (375×667): Reiter „Rat“ → sechs Ämter → Hofarzt ernennen → Diplomatie → Vertragsangebot mit Gründen →
Geschenk → Kriegserklärung zeigt Kriegsziele (falls schon ein Nachbar) → kein Überlauf, Invarianten, keine Konsolenfehler.

Dynastie-Ablauf (390×844): Neues Spiel mit Merkmal → Dynastie → Ambition wählen → Stammbaum → Profil → Heirat →
Herrscher stirbt (Testschnittstelle) → Nachfolger → Monate → Invarianten → Chronik → Speichern in Platz 2 → Neuladen → Laden.

Viewports 375×667, 390×844, 430×932 (Touch, Mobil-Emulation) und 1024×768 (iPad quer). Ablauf: Hauptmenü → Neues Spiel
(Name, Geschlecht, Seed) → Karte → Tippen auf Provinz → Bauen → Rekrutieren → Marschbefehl → 8× „Nächster Monat“ mit
Ereignisentscheidungen → Invarianten → Dynastie/Rat/Wirtschaft/Krieg ohne horizontalen Überlauf → Speichern in Platz 1 →
Seite neu laden → Fortsetzen → gleicher Monat. Außerdem: alle Buttons ≥ 44 px, keine Konsolenfehler,
Messung von Kartenbild-Zeichenzeit und Rundenberechnung. Screenshots in `tests/e2e/out/` (nicht versioniert).
**Hinweis:** Das ist Browser-Emulation in Chromium, **kein Test auf einem echten iPhone/iPad**.

## Noch nicht getestet
Echte iOS-Geräte (Safari), Offline-Betrieb (kein Service Worker), Pinch-Zoom mit echten Fingern (nur Code-Pfad),
Speicherquote-Überschreitung, Bildschirmtastatur-Verhalten, Mittel/Groß-Karten.
