# CHANGELOG

## 0.6.2 – 21.12.2026 – Karte: dünne Grenzen, natürliche Flüsse; Übergabe-Doku
- Reichsgrenzen als schlichte dünne Linie in Reichsfarbe (kein Leuchtrand mehr).
- Flüsse folgen dem Gefälle als geschwungene Läufe, werden zur Mündung hin breiter, gedämpftes Blaugrau.
- `AGENTS.md` (Projekt und Wurzel): Übergabe für jeden KI-Assistenten (z. B. ChatGPT) mit Regeln, Befehlen, Stand,
  Wünschen des Auftraggebers und nächsten Schritten; ARCHITECTURE/PROJECT_STATUS/ROADMAP auf aktuellem Stand.

## 0.6.1 – 21.12.2026 – Schlichte schwarze Oberfläche (Wunsch Auftraggeber)
- Papier-Optik entfernt: alle Fenster, Briefe, Berichte, Profile, Kanzler und Hinweise als schlichte schwarze Fenster.
- Flache Knöpfe, ruhige Ränder, einheitliche Flächen in allen Reitern; Wachssiegel/Federzeichnungen in Dialogen entfernt.
- Einheitliche Bildgrößen in Gebäude- und Heerlisten.

## 0.6.0 – 21.12.2026 – Düstere Optik, Stadtmauern (Rückmeldung Auftraggeber)
- Optik deutlich düsterer und ernster: alle gemalten Bilder entsättigt und abgedunkelt (Bild-Pipeline), gedämpftes Gold,
  gealtertes dunkles Pergament mit schwarzer Tinte und blutroten Überschriften, stärkere Vignette, gedämpfte Grenzen.
- Neues Gebäude „Stadtmauer“ am Verwaltungssitz: Palisade → Steinmauer → Festungsmauer. Jede Stufe verlängert
  Belagerungen um einen Monat und stärkt Verteidiger am Sitz um 20 %. Gestürmte Stein- und Festungsmauern verlieren eine
  Stufe. Mauern sind auf der Karte sichtbar. Die KI baut und verstärkt Mauern an ihren Grenzen.
- Belagerungsanzeige: „Monat X von Y“ und Hinweis auf Entsatz; Befestigung auch bei eigenen Provinzen angezeigt.
- Weibliche Amtsbezeichnungen im Rat (Kanzlerin, Hofärztin …).

## 0.5.0 – 21.12.2026 – Phase 3a (Königlicher Rat, Verträge, Bündnisse, Kriegsziele)
- Königlicher Rat (Kap. 45): Kanzler, Marschall, Schatzmeister, Spionagemeister, Hofgeistlicher, Hofarzt – echte
  Charaktere des Hofes mit messbarer Wirkung (Verhandlungen und Beziehungspflege, Kampfkraft, Steuern, Sichtweite,
  Stabilität und Legitimität, Sterblichkeit am Hof). Illoyale Räte (Meinung ≤ −20) wirken nur halb; Ernennung und
  Entlassung hinterlassen Erinnerungen. Stirbt ein Rat oder besteigt er einen Thron, wird das Amt frei. Hofadel wird
  jährlich auf mindestens 6 Erwachsene aufgestockt.
- Verträge (Kap. 47): Nichtangriffspakt (10 Jahre), Handelsvertrag (Handelsgold jeden Monat), Militärischer Zugang
  (Durchzug durch fremdes Gebiet), Verteidigungsbündnis (unbefristet). Annahme mit nachvollziehbaren Gründen; Ablehnung
  sperrt dieselbe Anfrage 6 Monate; Kündigung von Pakt/Bündnis kostet Beziehung, Prestige und wird nicht vergessen.
  Geschenke (100 Gold) und Kanzlerauftrag verbessern Beziehungen; Beziehungen nähern sich monatlich einem Grundwert.
- Bündnisse greifen: Wird ein Verbündeter angegriffen, tritt der Partner dem Krieg bei; der Bündniskrieg endet mit dem Hauptkrieg.
- Kriegsziele (Kap. 31): Grenzprovinzen erobern, Rückeroberung (nur mit Anspruch, keine Stabilitätskosten), Tribut,
  Handelsrechte. Abgetretene Provinzen hinterlassen dem früheren Besitzer 30 Jahre lang einen Anspruch.
- KI: besetzt den Rat, entsendet den Kanzler, schlägt Verträge vor (auch dem Spieler – als Entscheidung), schickt
  Geschenke, löst Bündnisse mit verfeindeten Reichen, wählt Kriegsziele nach Lage und Persönlichkeit.
- Oberfläche: neuer Navigationspunkt „Rat“ (Ämter mit Porträt, Fähigkeit, Loyalität, Wirkung; Ernennen/Ersetzen/Entlassen;
  Kanzlerauftrag; Diplomatie mit Beziehung, Verträgen, Vertragsangebot mit Vorschau der Gründe, Geschenk, Kündigung).
  Kriegserklärung mit Auswahl des Kriegsziels; Friedensforderung nach Kriegsziel. Der Ratgeber spricht mit dem Namen
  des echten Kanzlers (ohne Kanzler: Hofschreiber) und rät zu unbesetzten Ämtern. Handelsgold in der Wirtschaft.
- Spielstand Version 3 mit Migration 2 → 3 (Rat wird nachträglich besetzt).

## 0.4.0 – 20.12.2026 – Gemalte Grafik, Kanzler einklappbar, Monatsbericht
- 96 gemalte Bilder aus den Sprite-Sheets des Auftraggebers (Gelände, Burgen, Gebäude, Heere, Symbole, Wappen, Porträts, UI).
- Kanzler-Tipp lässt sich einklappen (rundes Porträt, roter Punkt bei dringendem Rat).
- Monatsbericht nach jedem Monatswechsel: Ressourcen, Bevölkerung, Stabilität vorher → nachher, Meldungen, Weltgeschehen, nächster Rat.

## 0.3.0 – 20.12.2026 – Atmosphäre und Führung (Rückmeldung Auftraggeber: „unübersichtlich, nicht dark medieval, leer“)
- Kanzler Wendelin: Ratgeber oben auf der Karte mit einem konkreten nächsten Schritt (Hunger, leere Kasse, Besatzung,
  fehlender Erbe, erster Bau, ruhende Arbeitskräfte, herrenloses Land, Ambition, Erziehung) und Sprungknopf zum Ziel;
  Monatsbericht mit Ressourcenveränderungen; Begrüßungsbrief zu Beginn jeder Partie.
- Neues Erscheinungsbild: Leder- und Eisentexturen, geschmiedete Rahmen mit Goldecken, genietete Metallknöpfe,
  Wachssiegel „Monat beenden“, Pergamentbriefe mit dunkler Tinte, Wachssiegel und Federzeichnungen für Ereignisse.
- Karte als gemalte Landkarte: nahtloses Land mit weichen Übergängen, Licht, Papierkorn, Küsten mit Sand und Gischt,
  Flachwasser, geschwungene Flüsse, dichte Wälder, mächtige Gebirge, größere Burgen, leuchtende Reichsgrenzen,
  Nebelwolken, Vignette; Karte füllt immer den Bildschirm. Kartenansichten hinter einem runden Knopf.
- Auswahl-Panel mit Reitern (Übersicht / Bauen / Truppen) und Bildkarten statt Textlisten; Wirtschaft als Bildkacheln.

## 0.2.0 – 20.12.2026 – Phase 2 (Dynastische Identität)
- Balancing: Bauernhof-Grundertrag 40 → 30 (Entscheidung Auftraggeber).
- Charaktermodell: Eltern, Ehepartner, Kinder, Hof, Gesundheit, 18 Persönlichkeitsmerkmale mit Wirkung, 4 Fähigkeiten
  (neu: Bildung), Erziehungsschwerpunkt, Ambition, Erinnerungen mit Verblassen, Herrschaften mit Errungenschaften, Beinamen.
- Lebenszyklus: Alterung, Gesundheit, Geburten, Sterblichkeit nach Alter, Volljährigkeit mit Erziehungsabschluss, Hofadel.
- Erbfolge: Erstgeburtsrecht, Jüngstenrecht, Wahlmonarchie; Regentschaft; übergangene Geschwister mit Groll; Erlöschen
  (Spieler: Spielende; KI: neues Haus); Nachrufe in der Chronik.
- Heirat (eigener Hofadel oder fremde Herrscherhäuser mit nachvollziehbarer Annahme), Ambitionen (8), Ereignisse
  „Der Anspruch eines Geschwisters“ und „Die Frage der Erbfolge“.
- KI: Erziehung, jährliche Heiratspolitik, Ambitionen, Merkmale beeinflussen Kriegsneigung, Heiratsbande dämpfen Kriege.
- Oberfläche: Navigationspunkt „Dynastie“ (Haus, Stammbaum, Chronik), Profile, Heiratsdialog, Neues Spiel mit Merkmalen,
  Bildung und Erbgesetz; vorläufige prozedurale Porträts.
- Spielstand Version 2 mit Migration von Version 1 (getestet mit echtem Version-1-Spielstand).
- Fehlerbehebungen: Wappen in Listen zu groß; Ereignis „Bewährter Hauptmann“ konnte bei leerer Kasse blockieren;
  untergegangene Reiche hinterließen blockierende Ereignisse.

## 0.1.0 – 20.12.2026 – Phase 0 + Phase 1 (Vertical Slice)
- Projektgrundlage: Vite, TypeScript (strict), Vitest, Playwright-E2E-Skript, Headless-Simulator.
- Verbindliche Dokumentation (12 Dateien).
- Seed-basierte Weltgeneration (5 Weltformen, Provinzen, Regionen, validierte Startpositionen).
- Wirtschaft mit Buchungsformel, Lagerlimits, Fehlbedarf; Arbeitskräfte mit 3 Verteilungsmodi; 8 Gebäude mit Ausbau/Abbruch.
- Bevölkerung, Stabilität, Integration; Markthandel ohne Arbeitsgewinn.
- 4 Einheitentypen, Rekrutierung aus der Bevölkerung, A*-Wegfindung, gleichzeitige Bewegung, Kampfsystem mit Gründen,
  Belagerung, Versorgung, Landnahme, Krieg/Frieden mit Besitz ≠ Kontrolle, Kriegsmüdigkeit, Untergang von Reichen.
- KI mit Persönlichkeiten über dieselben Commands; 7 Ereignisse + Friedensangebote.
- Speichern (IndexedDB, Autosave-Rotation, 3 Plätze, Export/Import mit Prüfung).
- Mobile Oberfläche: Hauptmenü, Neues Spiel, Karte mit Gesten/LOD/Nebel, Bottom Sheet, Wirtschaft, Krieg, Chronik, Kodex, Einstellungen.
