# GAME_DESIGN – EISERNE KRONE

Verdichtete, verbindliche Fassung des „Ultimate Game Development Master Prompt 4.0“ (77 Kapitel).
Status je Kapitel: **[umgesetzt]**, **[teilweise]** (was genau, steht dabei), **[offen]** (Phase laut ROADMAP).

## Vision (Kap. 1–5)
- Eigenständige Dark-Medieval-Grand-Strategy: Dynastie über Jahrhunderte, Startjahr 1080, fiktive Welt.
- Inspiration (nur Prinzipien, keine Kopien): Crusader Kings 35 % (Charaktere, Dynastie, Erbfolge, Politik),
  Age of Empires 30 % (Wirtschaft, Arbeitskräfte, Forschung, Konter), Catan 20 % (Hexkarte, Rohstoffverteilung, Handel),
  Risiko 15 % (Gebiete, Grenzen, Truppen). Weiter: Old World (begrenzte Handlungskapazität, Ambitionen, Erinnerungen),
  Manor Lords (organisches Wachstum, Produktionsketten), Against the Storm (saisonaler Druck).
- Fünf verbundene Machtsäulen: Wirtschaft, Militär, Dynastie, Bevölkerung, Politik. Vor jedem neuen System seine Wirkung
  auf die anderen festlegen. Qualitätsmerkmal: organische Geschichten aus Systemverkettungen
  (Krieg → Rekrutierung → weniger Bauern → Hunger → Unruhe → Thronanwärter …).
- Designregeln: keine Monetarisierung/Online-Pflicht/KI-APIs; keine toten Buttons; Tiefe statt Mikromanagement.

### Umgesetzte Systemverkettungen (Prototyp)
Rekrutierung entzieht Provinzen Arbeitskräfte → Produktion sinkt · Soldaten essen doppelt → Nahrungsdruck ·
Nahrungsmangel → Stabilität −15 Zielwert, Bevölkerungsverlust, Ereignis „Hunger im Grenzland“ ·
Stabilität → Produktions- und Steuerfaktor · Krieg → Kriegsmüdigkeit → Stabilität · Besetzung → keine Produktion/Steuern
beim Eigentümer → Kriegsmüdigkeit · Eroberung → geringe Integration → weniger Ertrag, Stabilitätsmalus.

## Technik (Kap. 6, 62–67, 72) – siehe ARCHITECTURE.md
TypeScript + Vite, Canvas 2D, IndexedDB (Fallback localStorage/Arbeitsspeicher), Vitest, Playwright. Spiellogik ohne DOM.
**[teilweise]** PWA: Manifest vorhanden; Service Worker/Offline-Cache **[offen, Phase 8]**. Capacitor **[offen]**.

## Hauptmenü und Spielstart (Kap. 9) **[teilweise]**
Startbild: Burg auf Berg im Nebel (eigenes SVG). Menü: Neues Spiel, Fortsetzen, Spiel laden, Chronik (des letzten
Spielstands), Kodex (Regeln, Gelände, Gebäude, Truppen), Einstellungen (größere Schrift, Speicherort).
Neues Spiel: Herrschername, Geschlecht, Alter, Dynastiename, Königreich (Wappen + Farbe), Fähigkeiten (24 Punkte auf
Diplomatie/Verwaltung/Militär, je 1–12), Weltform, Seed, Spielmodus (Eroberung/Sandbox).
**Offen:** Herkunft, freie Wappen-/Farbwahl, Persönlichkeitsmerkmale, Charaktereditor (Gesicht, Haare …),
Weltgröße > Klein, KI-Anzahl wählbar, Schwierigkeitsgrad, Sandbox-Editor, Intrige/Bildung als Fähigkeiten.

## Weltgeneration (Kap. 10–12) **[umgesetzt für Klein 19×19]**
Pipeline: Höhenkarte (Value-Noise + Formgebung) → Klima (Nord kälter, Höhe kühlt) → Feuchtigkeit → Landmassen
(Meeresspiegel als Quantil für stabilen Landanteil) → Gebirge nach Höhenrang → Biome → Flüsse (steilster Abstieg) →
Seen/Küsten → Eisenvorkommen → Fruchtbarkeit → Siedlungsstandorte (Farthest-Point) → Provinzen (Mehrquellen-Dijkstra
nach Bewegungskosten) → Regionen (≤ 4 Provinzen) → Königreiche (Hauptstadt + 2 Nachbarprovinzen, nicht an fremde
Startgebiete grenzend) → Startbevölkerung → Charaktere → Beziehungen → Sicht.
Validierung je Start: Hauptstadt, erreichbare fremde Nachbarn, ≥ 3 Ackerbauplätze, ≥ 1 Waldfeld; sonst neuer Versuch
(Seed#n, max. 60). Gleicher Seed + Einstellungen = identische Welt (getestet).
Weltformen: Kontinent, Binnenmeer, Gebirgig, Waldreich, Küstenreich. **Offen:** Inselwelt/mehrere Kontinente (brauchen
Seefahrt), Zufällig, Mittel/Groß/Episch (erst nach Performance-/KI-Tests). Klein trägt genau 3 KI-Reiche.
Hierarchie: Welt → Region → Provinz → Hexfeld → Gebäude. Jedes passierbare Landfeld gehört genau einer Provinz;
Hochgebirge, Seen, Meer gehören keiner. Provinz hat Eigentümer **und** Kontrolleur (getrennt).
Gelände (12): Grasland, Ackerland, Wald, Dunkelwald, Hügel, Gebirge, Hochgebirge, Sumpf, Schnee, Ödland, See, Meer;
Fluss und Küste sind Feldeigenschaften. Wirkung auf Bewegung, Kampf (Verteidigung, offenes Feld), Fruchtbarkeit,
Bebaubarkeit (Werte: `src/data/terrain.ts`). **Offen:** Pässe, Brücken, Straßen, Sichtweite je Gelände, Verwaltungskosten isolierter Provinzen.

## Weltkarte (Kap. 13) **[teilweise]**
Hexkarte (Canvas), Verschieben, Pinch-Zoom, Mausrad, Doppeltippen (Zoom), Tippen (Auswahl), langes Drücken (großes Panel),
Reichsgrenzen in Reichsfarbe, Provinzgrenzen, Besatzung schraffiert, Belagerung als roter Ring, Flüsse, Siedlungen nach
Größe, Hauptstadt mit Banner, Gebäudemarken, Armeemarker (Schild + Stärke), Marschwege, Nebel des Krieges (unerforscht /
nicht sichtbar), Kartenmodi Politisch/Gelände/Ressourcen, Beschriftung nach Zoom (Reichsnamen ↔ Provinznamen),
Gelände-Cache je Zoomstufe. **Offen:** Straßen, Handelswege, weitere Kartenmodi (Wirtschaft, Bevölkerung, Militär,
Versorgung, Diplomatie, Religion, Kultur, Unruhe), interaktive Wappen auf der Karte.

## Königreiche (Kap. 14) **[teilweise]**
10 Vorlagen (Rabenmark, Eisenwald, Dornfels, Frostheim, Silberküste, Aschenland, Goldtal, Sturmkrone, Nachtforst,
Schwarzfels) mit Wappen, Farbe, Schwerpunkt, KI-Persönlichkeit und moderatem Startbonus (`src/data/kingdoms.ts`).
Reiche können untergehen. **Offen:** Entstehen/Vereinigen/Zerfallen, Kultur, Religion, Technologie je Reich.

## Zeit (Kap. 15) **[umgesetzt]**
1 Runde = 1 Monat, Jahreszeiten (Dez–Feb Winter, Mär–Mai Frühling, Jun–Aug Sommer, Sep–Nov Herbst).
Steuerung: Nächster Monat, bis nächste Jahreszeit, bis nächster Bauabschluss. Stopp bei Krieg/Schlacht/Besetzung/
Entscheidung/neuem Nahrungsmangel. Phasenreihenfolge (`advanceTurn`): 1 Entscheidungen prüfen (blockiert) · 2 Spieleraufträge
sind bereits validiert · 3/4 KI (sortiert, gleiche Commands) · 5 Versorgung · 6/7 Bewegung in Teilschritten mit Kämpfen,
Belagerung · 8 Produktion/Verbrauch · 9 Bau/Rekrutierung · 10 Forschung (fehlt) · 11 Bevölkerung · 12/13 Charaktere
(nur Alter über Geburtsjahr) · 14 Politik (Untergang, Kriegsmüdigkeit, Stabilität, Markt) · 15 Ereignisse · 16 Sieg ·
17 Chronik (laufend) · 18 Autosave (UI). Gleichzeitigkeit: Bewegung aller Armeen je Teilschritt, Kämpfe danach;
Verteidiger = wer stand, sonst Kontrolleur des Feldes, sonst kleinere ID.

## Wirtschaft (Kap. 16–25) **[teilweise]**
Ressourcen: Gold, Holz, Stein, Eisen, Nahrung (Ganzzahl). Werte: Bevölkerung, Prestige, Legitimität, Stabilität
(nicht handelbar). Endbestand = Anfang + Produktion + Importe − Verbrauch − Exporte − Verluste (Lagerlimit).
Pflichtverbrauch ohne Deckung = Fehlbedarf (Nahrung → Hunger; Gold → Stabilität −3, Armeemoral −0,1).
Produktion = Basis × Stufe × Gelände × Saison × Arbeitskräfte × Technologie(1) × Stabilität × Integration, Modifikator
begrenzt 0,2–2,5. Steuern je Zivilperson; Amtshaus +25 %. Startwerte siehe BALANCING.md.
Arbeitskräfte: Erwerbsfähige = 60 % der Bevölkerung; Soldaten stammen aus ihnen und sind Teil der Bevölkerung;
zivile Arbeitskräfte = Erwerbsfähige − Soldaten der Provinz. Jede Person höchstens eine Stelle. Modi: Ausgewogen,
Nahrung zuerst, Manuell (manuelle Zuweisung schaltet auf Manuell). **Offen:** Fokus Wirtschaft/Militär/Infrastruktur, Bauarbeiter.
Bevölkerung aggregiert je Provinz: Wachstum 4 ‰ × (1 − Bev/Wohnraum) ab Stabilität 40, Hunger −15 ‰, Besatzung stoppt Wachstum.
**Offen:** soziale Gruppen, Migration, Gesundheit.
Städtebau: 8 Gebäude (Bauernhof, Holzfällerlager, Steinbruch, Eisenmine, Fischerei, Markt, Kaserne, Amtshaus) mit Kosten,
Bauzeit, Unterhalt, Stufen (max. 3 bzw. 1), Arbeiterbedarf, Geländeanforderung; Bau zahlt bei Auftrag, Abbruch erstattet 75 %,
ein Gebäude je Feld, städtische nur am Verwaltungssitz. **Offen:** Siedlungsstufen als Spielmechanik (Anzeige über Größe),
übrige Gebäude, Beschädigung/Reparatur, Produktionsketten (Kap. 21), regionale Lager/Transport (Kap. 22), Gilden (24), Kredite (25).
Handel (Kap. 23) **[teilweise]**: Kauf/Verkauf gegen Gold auf einem gemeinsamen Markt; Preis = Basis × pfadgemittelter
Nachfragefaktor (0,6–2,0) × Spanne (Kauf 1,15 / Verkauf 0,85, Markt verbessert um 2 % je Markt, max. 6 %) × Saison
(Nahrung Winter ×1,15, Herbst ×0,9). Faktor erholt sich 10 %/Monat. Keine Arbitrage (getestet). **Offen:** Tausch, Lieferverträge, Zölle, Routen.

## Technologie (Kap. 26) **[offen, Phase 4]**

## Militär (Kap. 27–33) **[teilweise]**
Einheiten: Bauernmiliz, Speerträger (Konter gegen Kavallerie), Bogenschützen (Fernkampfphase), Leichte Kavallerie
(offenes Gelände ×1,25, sonst ×0,8). Rekrutierung in Gruppen zu 10 am Verwaltungssitz: Kosten sofort, Soldaten sofort der
Wirtschaft entzogen, Ausbildungszeit, Kaserne (≥ 50 % besetzt) für ausgebildete Truppen, Integration ≥ 50 %.
Verluste sterben (Bevölkerung sinkt), Demobilisierung gibt Überlebende zurück. Armeen: Position, Einheiten, Herkunft je
Provinz, Moral, Pfad, Bewegungspunkte (langsamste Einheit; Winter ×0,67). A* mit Geländekosten; Meer/See/Hochgebirge
unpassierbar; fremdes Gebiet nur im Krieg. Zusammenführen, Demobilisieren. **Offen:** Teilen, Generäle, Erfahrung,
Kontrollzonen, Straßen, Schwertkämpfer/Armbrust/Ritter/Söldner/Belagerung/Garde.
Kampf: Fernkampf + bis 3 Nahkampfphasen, Moralprüfung nach jeder Phase (Rückzug < 0,25), Gleichstand → Verteidiger.
Faktoren: Gelände, Befestigung (+20 %/Stufe), Konter, Moral, Versorgung (−20 %), Feldherr (Militärfähigkeit ±2 %/Punkt,
max. +20 %), ±10 % seed-basierter Zufall je Phase. Bericht nennt Gründe. Verlierer zieht sich zurück (oder wird aufgerieben).
Versorgung: ≤ 2 Felder von eigenem kontrolliertem Gebiet, sonst 3 % Abnutzung und Moralverlust je Monat.
Belagerung: Armee auf Verwaltungssitz ohne Verteidiger: 1 Monat + Befestigungsstufe → Besetzung (Kontrolle, nicht Besitz).
Befestigungsstufe = Grundbefestigung (Hauptstadt 1) + Stadtmauer (0.6.0): Palisade (Stufe 1; 70 Gold, 80 Holz, 20 Stein),
Steinmauer (2; 150 Gold, 30 Holz, 160 Stein), Festungsmauer (3; 300 Gold, 320 Stein, 30 Eisen), nur am Verwaltungssitz,
Ausbau dauert 2 Monate + aktuelle Stufe. Je Stufe +1 Belagerungsmonat und +20 % Verteidigung am Sitz. Gelingt die
Belagerung, verliert eine Stein-/Festungsmauer eine Stufe (Bresche). KI baut Mauern in Grenzprovinzen, im Krieg bevorzugt,
und verstärkt sie im Krieg oder bei vollem Lager. **Offen:** durchgehende Grenzwälle, Belagerungsgerät, Aushungern.
Herrenlose Provinzen: Aufgebot (12 % der Bevölkerung) besiegen, Sitz 1 Monat halten → Besitz (Integration 0).
Krieg (Kap. 31/32): Kriegsziele Grenzprovinzen erobern (5 Stabilität, Friedensschwelle 35), Rückeroberung (nur mit
Anspruch, 0 Stabilität, 25), Tribut (3, 25; Gold 150 + 40 je Provinz, höchstens der Schatz), Handelsrechte (2, 20;
Handelsvertrag + 50 Gold), Bündnisbeistand (automatisch, endet mit dem Hauptkrieg). Braucht gemeinsame Grenze, kein
Waffenstillstand, kein Bündnis/Pakt mit dem Ziel, max. 2 Kriege. Abgetretene Provinzen: Anspruch des Vorbesitzers 30 Jahre. Kriegspunkte = 25 je besetzter Provinz ± 6 je gewonnener Schlacht. Frieden: ohne Bedingungen oder Abtretung
besetzter Provinzen; Annahme mit nachvollziehbaren Gründen (Kriegspunkte, Kriegsmüdigkeit, Diplomatie). 24 Monate
Waffenstillstand. Kriegsmüdigkeit: +2/Monat, +4 je besetzter eigener Provinz, +0,15 je Gefallenem → Stabilität.
Integration (Kap. 33) **[teilweise]**: 0–100 %, +10/Monat, Ertrag × (0,5 + 0,5 × Integration). **Offen:** Rechte, Statthalter, Kultur.

## Charaktere und Dynastie (Kap. 34–40) **[teilweise – Phase 2]**
- **Charaktere** (Kap. 34): Vorname, Dynastie, Geschlecht, Geburts-/Todesmonat, Todesursache, Gesundheit (sinkt ab 35),
  Eltern, Ehepartner, Kinder, Hof (Wohnort), Fähigkeiten 0–20 (Diplomatie, Verwaltung, Militär, Bildung), bis 3
  Persönlichkeitsmerkmale (alle 18 der Spec, je mit Wirkung, siehe `data/traits.ts`), Erinnerungen, Herrschaften, Beinamen.
  **Offen:** Intrige, Titel/Ansprüche, Kultur/Religion, Loyalität und Prestige je Charakter.
- **Gedächtnis** (Kap. 35): Datenmodell wie Spec (id, type, actorId, targetId, createdTurn, intensity, decayRate, tags).
  Typen: Thron geerbt, bei Erbfolge übergangen, Heirat, Heiratsbündnis, Anspruch abgefunden/zurückgewiesen, verbannt,
  Tod eines Elternteils, Erziehung. Meinung = Summe der Erinnerungen; jährliches Verblassen; max. 20 je Charakter;
  Loyale ×0,5 / Eifersüchtige ×1,5 Groll. Wirkung: Anspruchs-Ereignis. **Offen:** Bündnis-/Verratserinnerungen, Wirkung auf Diplomatie.
- **Psychologie/Belastung** (Kap. 36): **offen** (Phase 5).
- **Familie** (Kap. 37): Heirat ab 16 (Mann/Frau, keine nahen Verwandten bis Cousin, nicht zwei Regierende), Kosten 40 Gold.
  Kandidaten: Hofadel des eigenen Hofes oder Herrscherhäuser anderer Reiche; fremde Höfe bewerten nach Beziehung,
  Diplomatie, Prestige, Krieg (Gründe sichtbar). Folgen: Beziehung +20, Prestige, Erinnerungen, Wohnortwechsel.
  Geburten: Paare am selben Hof, Mutter 16–45, 2 %/Monat (ab 4 Kindern ×0,4), 1 % Kindbettsterblichkeit. Kinder erben
  Merkmale (25 % je erblichem Merkmal), Dynastie des Vaters (bzw. der Mutter, wenn sie dem Herrscherhaus angehört).
  Erziehung 6–15 Jahre (Schwerpunkt +4, Lehrer = beste Bildung von Eltern/Regierendem), mit 16 Fähigkeiten aus Anlagen.
  Konsistenzprüfungen: gültige Eltern, Altersabstand ≥ 14, keine Geburt nach Tod der Mutter, keine Zyklen, beidseitige Ehen.
- **Stammbaum und Erbfolge** (Kap. 38): scrollbarer, zoombarer Stammbaum der Spielerdynastie (Krone = hat regiert,
  verstorbene blass, Ehepartner, Lebensdaten, Antippen = Profil). Erbgesetze: Erstgeburt, Jüngstenrecht, Wahlmonarchie
  (fähigstes erwachsenes Mitglied). Bei Tod: Erben ermitteln (nur eigene Dynastie, Nachkommen-Linien, dann Geschwister-,
  Onkel-Linien, dann übrige Mitglieder; Gleichberechtigung der Geschlechter) → Titel übertragen → Erbe an den Hof holen →
  übergangene ältere Geschwister erhalten Groll → Legitimität (Kind 75, Enkel 70, Geschwister 60, gewählt 70, sonst 50,
  minderjährig −10) → Stabilität −5 → Regent (Elternteil am Hof, sonst Verwandter, sonst Hofadel) bei Minderjährigen →
  Chronik mit Nachruf und Beinamen. Kein Erbe: Spieler verliert (Dynastie erloschen), KI-Reich erhält neues Haus aus dem Hofadel.
  **Offen:** Erbteilung, Vasallenloyalität/Verträge beim Wechsel (Phase 3), Weiterspielen über Familienzweige in anderen Reichen.
- **Ambitionen** (Kap. 39): 8 messbare Ziele (Region vereinen, Reich mehren, Baukunst, Siege, Wohlstand, Kornkammern,
  friedliche Erbfolge, mächtiges Heer) mit Fortschritt, Belohnung (Prestige, Legitimität), Vorschlag nach Persönlichkeit.
- **Vermächtnis** (Kap. 40): **offen** (Phase 5); Beinamen entstehen bereits aus Errungenschaften.

## Politik und Diplomatie (Kap. 41–50) **[teilweise: Rat, Verträge, Bündnisse – Phase 3a]**
- **Königlicher Rat** (Kap. 45) **[umgesetzt]**: 6 Ämter (`data/politics.ts`, `politics/council.ts`) mit Charakteren des
  eigenen Hofes (erwachsen, nicht Herrscher, ein Amt je Person). Wirkung aus der Fähigkeit: Kanzler (Diplomatie) −5…+
  auf Verhandlungen, ohne Kanzler −3, Auftrag „Beziehungen pflegen“ +2/Monat (ab 10: +3); Marschall (Militär) +1 %
  Kampfkraft je Punkt über 5, max. +10 %; Schatzmeister (Verwaltung) +1 % Steuern je Punkt über 5, max. +10 %;
  Spionagemeister (Diplomatie) ab 8 Sicht +1; Hofgeistlicher (Bildung) Stabilitätsziel +0,3 je Punkt über 5, ab 10
  Legitimität +1/Jahr; Hofarzt (Bildung) Sterblichkeit am Hof −2 % je Punkt, max. −30 %. Meinung ≤ −20 zum Herrscher:
  halbe Wirkung. Ernennung +20, Entlassung −25 Meinung (Erinnerung). Frei werdende Ämter werden gemeldet.
- **Verträge** (Kap. 47) **[umgesetzt]**: Nichtangriffspakt (120 Monate, Schwelle 0), Handel (120, 5; je Partner
  6 + 1 Gold je Provinz des Partners pro Monat), Militärischer Zugang (60, 15), Verteidigungsbündnis (unbefristet, 30).
  Bewertung: Beziehung + Kanzler + Heiratsbande (+15) + Haltung der Persönlichkeit + Furcht (Pakt, Stärke > 1,3×) +
  gemeinsamer Feind (Bündnis +20) − Schwäche/Krieg des Anbietenden − bestehende Verbündete (−15 je) − fehlende Grenze
  (Handel −5). Ablehnung sperrt 6 Monate. Kündigung Pakt/Bündnis: −35 Beziehung, −3 Prestige, Erinnerung.
  Geschenk 100 Gold: +15 (+ Kanzlerbonus), innerhalb von 12 Monaten halbiert. Grundwert der Beziehung: Bündnis +25,
  Handel +10, Heirat +10, Krieg −50; Annäherung 1 Punkt/Monat.
- **Offen** (Phase 3b und später): Titel, Vasallen, Fraktionen, Gesetze, Kronenautorität, Machtgleichgewicht/Koalitionen,
  Intrigen, Religion/Kultur – unverändert laut Master-Prompt (Zusammenfassung in ROADMAP.md).

## Ereignisse (Kap. 51/52) **[teilweise]**
9 echte Ereignisse mit Bedingungen, Wahrscheinlichkeit, Abklingzeit, Optionen mit Kosten/Wirkung und Sperrgründen:
Schlechte Ernte, Wohlhabender Kaufmann, Hunger im Grenzland, Bittschrift der Bauern, Reiche Ernte, Bewährter Hauptmann,
Flüchtlinge, Der Anspruch eines Geschwisters, Die Frage der Erbfolge. Jedes Ereignis hat eine Option ohne
Voraussetzungen (getestet). Dazu Friedensangebote der KI als Entscheidung. Max. 1 neues Ereignis je Reich und Monat; KI entscheidet
nach Gewichten. **Offen:** Folgeereignisse, Illustrationen, große Krisen, 20–50 Ereignisse (Grundspiel).

## KI (Kap. 53) – siehe AI_DESIGN.md **[teilweise]**

## Automatisierung (Kap. 54) **[offen, Phase 6]** · Chronik (Kap. 55) **[teilweise]**: Thronbesteigung, Kriege,
Schlachten, Besetzungen, Landnahmen, Frieden, Untergänge mit Datum. **Offen:** Herrscherbiografien, Beinamen.

## Spielmodi (Kap. 56/57) **[teilweise]**
Eroberung: 65 % der Provinzen des Hauptkontinents 12 Monate in Folge kontrollieren, oder alle anderen Reiche untergegangen;
danach Weiterspielen möglich. Sandbox: ohne Sieg. Niederlage (Prototyp): eigenes Reich hat keine Provinz mehr.
**Offen:** Dynastie-, Handels-, Kaiserreich-Sieg; Comeback über Familienzweige; KI-Vorherrschaft als Niederlage.

## Oberfläche (Kap. 58–60) **[teilweise]**
Hochformat-first: Ressourcenleiste (Gold, Nahrung, Holz, Stein, Eisen, Prestige mit Monatssaldo), Datum/Jahreszeit,
Stabilität, Menü; Karte nimmt den größten Teil ein; „Nächster Monat“ immer sichtbar; Bottom-Sheet für Auswahl (Feld,
Provinz, Bauen mit Kosten/Dauer/Ertrag/Sperrgrund, Arbeiter ±, Ausbau/Abbruch, Rekrutierung, Armeen mit Marschziel,
Dauer, Halt, Vereinen, Demobilisieren). Navigation: Reich · Wirtschaft (Bilanz, Reich, Arbeitskräfte, Handel, Gebäude) ·
Krieg (Armeen, Ausbildung, Kriege mit Friedensangeboten, Reiche mit Kriegserklärung, Schlachtberichte mit Gründen) ·
Dynastie (Haus mit Herrscher, Ambition, Erbfolge, Familie mit Erziehung und Heirat; Stammbaum; Chronik).
Navigation: Reich · Dynastie · Wirtschaft · Krieg. „Rat“ (Spec) erscheint mit Phase 3. Querformat/iPad: Sheet rechts. **Offen:** Tutorial (Phase 6),
reduzierte Animationen (es gibt noch keine Animationen), Audio (Phase 7).

## Führung und Einstieg (Kap. 58/60) **[teilweise]**
Kanzler Wendelin gibt jederzeit einen priorisierten, konkreten Rat (dringend: Hunger, leere Kasse, Besatzung; dann
fehlender Erbe, erster Bau, ruhende Arbeitskräfte, Landnahme oder Aushebung, Ambition, Erziehung; sonst „Monat
beenden“) mit Sprung zum Ziel (Bauplatz mit hervorgehobener Bildkarte, Armee, Ansicht). Nach jedem Monat berichtet er
die Veränderungen. Begrüßungsbrief erklärt Karte, Rat und Zeit. **Offen:** geführtes Tutorial mit Schritten (Phase 6).

## Speichern (Kap. 66) **[umgesetzt bis auf Mehrfach-Spielstände je Spiel]**
IndexedDB (atomare Transaktion), Autosave nach jedem Monat und beim Verlassen der Seite, vorheriger Autosave bleibt erhalten,
3 manuelle Plätze, Laden, Löschen, Export (Datei/Zwischenablage), Import (Datei/Text) mit Prüfung (Größe ≤ 5 MB, Struktur,
Schema-Version, Referenzintegrität, Wertebereiche, Invarianten), Migrationsgerüst. Nur gültige Zustände werden geschrieben.
