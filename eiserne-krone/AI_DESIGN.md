# AI_DESIGN

Lokale KI ohne externe Dienste (`src/ai/ai.ts`), läuft in Rundenphase 3/4 für jedes KI-Reich in fester ID-Reihenfolge.

## Grundsätze (umgesetzt)
- Nutzt ausschließlich `issue(...)` mit denselben Commands und Prüfungen wie der Spieler; keine versteckten Ressourcen.
- Sieht fremde Armeen nur im eigenen Sichtbereich (2 Felder um eigenes/kontrolliertes Gebiet und eigene Armeen).
  Geografie (Provinzen, Gelände) gilt als bekanntes Wissen.
- Deterministisch: Zufall nur über den Strom `ai`.

## Ebenen
1. **Wahrnehmung**: Sichtbereich, sichtbare fremde/feindliche Armeen, eigene Truppenstärke, mittlerer Nahrungssaldo
   über vier Jahreszeiten, Goldsaldo.
2. **Bedrohung**: Summe sichtbarer feindlicher Truppen; erhöht die Sollstärke.
3. **Ziele** (je Monat neu bewertet): Nahrung sichern, Rohstoffengpässe schließen, Sollstärke halten, herrenloses Land
   nehmen, im Krieg besetzte eigene Provinzen befreien und feindliche Sitze besetzen, Frieden bei Erfolg oder Erschöpfung.
4. **Nutzenbewertung**: Bauen = Bedarf(Ressource) × Geländefaktor × Persönlichkeitsgewicht × Arbeitskräfteverfügbarkeit;
   Ausbau, wenn nichts Neues lohnt. Marschziele = Basiswert (Befreien 140, Feindsitz 100 × Aggression, Feindarmee nahe
   Hauptstadt 110, Landnahme 80) − 2 × Wegkosten, nur bei Überlegenheit (eigene Stärke ≥ 1,4 × Verteidigung + 8).
5. **Aktionsauswahl / Validierung**: bestes Ziel je Armee über `MOVE_ARMY`; abgelehnte Commands ändern nichts.
6. **Gedächtnis** (`state.aiMemory`): Zeitpunkt der letzten Kriegserklärung (12 Monate Pause) und des letzten
   Friedensangebots je Krieg (6 Monate Pause) – verhindert sprunghaftes Verhalten und Angebotsspam.

## Persönlichkeiten
| | Militär | Wirtschaft | Aggression |
|---|---|---|---|
| Eroberer | 1,4 | 0,9 | 1,3 |
| Händler | 0,8 | 1,3 | 0,6 |
| Verteidiger | 1,15 | 1,0 | 0,6 |
| Diplomat | 0,9 | 1,1 | 0,8 |

## Krieg und Frieden
Kriegserklärung frühestens ab Monat 12, Wahrscheinlichkeit 12 % × Aggression je Monat (× 0,3 solange herrenloses Land
erreichbar ist), nur gegen ein Nachbarreich ohne Waffenstillstand, wenn eigene Stärke ≥ 1,6/Aggression × geschätzte
Stärke (sichtbare Truppen, mindestens 15 je Provinz), Gold ≥ 150 und Nahrungssaldo ≥ 0.
Friedensangebot: Abtretung bei Kriegspunkten ≥ 35 und gehaltenen Provinzen; ohne Bedingungen bei Kriegsmüdigkeit ≥ 45
oder Kriegspunkten ≤ −25. Angebote an den Spieler erscheinen als Entscheidung.

Kriegsziel (Phase 3a): Rückeroberung, wenn ein Anspruch besteht; Händler fordern Handelsrechte (bzw. Tribut, wenn schon
Handel besteht); Diplomaten Tribut von reichen Gegnern; sonst Grenzprovinzen. Abtretung/Forderung, sobald die
Kriegspunkte die Friedensschwelle des Ziels erreichen (Landforderungen nur mit besetzten Provinzen).

## Rat und Diplomatie (Phase 3a)
- Leere Ratssitze werden sofort mit dem fähigsten Kandidaten besetzt (gleicher Command wie beim Spieler).
- Kanzlerauftrag: das stärkste nicht feindliche Nachbarreich mit der schlechtesten Beziehung; Überprüfung alle 2 Jahre.
- Verträge höchstens ein Angebot je Halbjahr: Pakt mit stärkeren Nachbarn (> 1,3×, nicht Eroberer; Diplomaten ab
  Beziehung 10), Handel (Händler; Diplomaten mit Nachbarn), Bündnis ab Beziehung 25, solange noch kein Verbündeter
  besteht (nicht Eroberer). Anderen KI-Reichen wird nur angeboten, was sie annehmen würden; dem Spieler wird es als
  Entscheidung vorgelegt (nicht bei Beziehung < −10).
- Geschenk an einen Nachbarn mit Beziehung < 25, wenn Gold > 400 und Goldsaldo positiv (nicht Eroberer, höchstens jährlich).
- Bündnis wird gekündigt, wenn die Beziehung unter −20 fällt.

## Dynastie (Phase 2)
- Erziehung: Kinder 6–15 ohne Schwerpunkt erhalten ihn sofort (Eroberer/Verteidiger Militär, Händler Verwaltung,
  Diplomat Diplomatie; jedes zweite Kind Bildung).
- Heiratspolitik jedes Jahr im April: unverheiratete erwachsene Mitglieder des Herrscherhauses werden bevorzugt mit
  fremden Herrscherhäusern verheiratet, die annehmen würden (gleiche Bewertung wie beim Spieler), sonst mit Hofadel.
  Heiratsangebote an den Spieler: offen.
- Ambitionen: die nach Persönlichkeit passendste noch nicht erfüllte Ambition, sobald keine aktiv ist.
- Merkmale des Regierenden ändern die Kriegsneigung (Faktor 1 + Summe der Aggressionswerte); bestehende Heiratsbande
  zwischen den Häusern verlangen 1,6-fache Überlegenheit für eine Kriegserklärung.

## Ereignisse
KI-Reiche erhalten dieselben Ereignisse und wählen die zulässige Option mit dem höchsten Gewicht (`aiWeight`).

## Offen
Langfristige Pläne über mehrere Monate mit Ressourcenreservierung, Koalitionen gegen Übermächtige, Erinnerung an Fehlschläge
(gescheiterte Angriffe), Bedrohungskarten, Schwierigkeitsgrade über Entscheidungsqualität, Handel zwischen Reichen.
