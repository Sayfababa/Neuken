# CHANGELOG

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
