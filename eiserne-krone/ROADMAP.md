# ROADMAP und Feature-Matrix

## Phasen (Master-Prompt Kap. 74)
| Phase | Inhalt | Stand |
|---|---|---|
| 0 Fundament | Doku, GameState, Commands, RNG, Tests | ✅ |
| 1 Vertical Slice | Menü, Neues Spiel, Hexwelt, 3 KI-Reiche, Regionen/Provinzen, 5 Ressourcen, Arbeitskräfte, 6 Wirtschaftsgebäude (+Kaserne, Amtshaus), 4 Einheiten, Rekrutierung, Bewegung, Kampf, Gebietskontrolle, Handel, Rundenwechsel, KI, Speichern/Laden, Grundoberfläche, Sieg/Niederlage | ✅ (Abnahme durch Auftraggeber offen) |
| 2 Dynastische Identität | Charaktere, Familien, Heirat, Kinder, Stammbaum, Alterung, Tod, Erbfolge, Ambitionen, erste Erinnerungen; Navigationspunkt „Dynastie“ | ✅ (Abnahme durch Auftraggeber offen) |
| 3 Politik & Diplomatie | Titel, Vasallen, Rat (Navigationspunkt „Rat“), Bündnisse, Kriegsziele, Verträge, Integration, Fraktionen, Gesetze | offen |
| 4 Wirtschaftliche Tiefe | regionale Wirtschaft, erweiterter Städtebau, Produktionsketten, Lager/Transport, Technologiebaum, Zeitalter, Versorgung | offen |
| 5 Lebendige Welt | Langzeit-KI, Intrigen, Vermächtnis, Gedächtnis, Krisen, Chronik-Biografien, Gilden, Religion/Kultur | offen |
| 6 Spielkomfort | Statthalter, Zeitautomatisierung, Tutorial, Statistiken, Schwierigkeitsgrade, weitere Siege | offen |
| 7 Art & Polish | gemalte Grafik, Porträts, Wappen, Illustrationen, Sound, Animationen | offen |
| 8 Release | Langzeitsimulationen, Performance, PWA/Service Worker, Offline-Tests, Gerätetests, Capacitor, Xcode-Doku | offen |

## Feature-Matrix (Abhängigkeiten → Priorität)
| Feature | hängt ab von | Priorität | Status |
|---|---|---|---|
| RNG, Hex, GameState, Commands, Invarianten | – | P0 | ✅ |
| Weltgeneration + Validierung | RNG, Hex | P0 | ✅ Klein |
| Wirtschaft (Buchung, Produktion, Lager) | GameState | P0 | ✅ |
| Arbeitskräfte | Wirtschaft, Bevölkerung | P0 | ✅ |
| Gebäude/Bau | Wirtschaft, Arbeitskräfte | P0 | ✅ |
| Rekrutierung | Arbeitskräfte, Gebäude | P0 | ✅ |
| Wegfindung, Bewegung | Hex, Gelände | P0 | ✅ |
| Kampf, Belagerung, Versorgung | Armeen | P0 | ✅ |
| Krieg/Frieden, Besitz vs. Kontrolle | Kampf | P0 | ✅ einfach |
| Handel (Markt) | Wirtschaft | P1 | ✅ einfach |
| KI (Wirtschaft, Militär, Krieg/Frieden) | alle Commands, Sicht | P0 | ✅ Grundstufe |
| Ereignisse | Bedingungen aus allen Systemen | P1 | ✅ 7 + Friedensangebote |
| Speichern/Laden/Import/Export | serialisierbarer State | P0 | ✅ |
| Karte (Canvas, Gesten, LOD, Nebel) | Welt | P0 | ✅ |
| Charaktere/Dynastie/Erbfolge | Charaktermodell | P1 | ✅ |
| Titel/Vasallen/Rat/Gesetze | Charaktere | P1 | Phase 3 |
| Diplomatie (Bündnisse, Verträge) | Beziehungen, Krieg | P1 | Phase 3 |
| Technologie, Zeitalter | Wirtschaft | P2 | Phase 4 |
| Produktionsketten, Transport | Wirtschaft, Wege | P2 | Phase 4 |
| Statthalter/Automatisierung, Tutorial | stabile Kernsysteme | P2 | Phase 6 |
| PWA/Offline | Build | P1 | Phase 8 (Manifest vorhanden) |
| Mittel/Groß/Episch, Inselwelten | Performance, Seefahrt | P3 | gesperrt |

## Nächste konkrete Schritte
1. Rückmeldung des Auftraggebers zu Phase 1 und 2 auf dem echten iPhone einarbeiten.
2. Phase 3 (Politik & Diplomatie): Titelobjekte (Graf/Herzog/König) mit Erbgesetz je Titel, Vasallen mit Verträgen,
   Königlicher Rat (6 Ämter mit echten Charakteren, Navigationspunkt „Rat“), Bündnisse/Nichtangriffspakte, weitere
   Kriegsziele, Gesetze mit Gewinnern/Verlierern, Adelsfraktionen mit Warnzeichen; Besitz/Besatzung bleiben getrennt.
