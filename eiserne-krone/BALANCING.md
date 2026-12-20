# BALANCING

Alle Werte stehen in `src/data/` (`balance.ts`, `buildings.ts`, `units.ts`, `terrain.ts`, `kingdoms.ts`, `events.ts`).
Abweichungen von den Startwerten des Master-Prompts sind hier mit Grund vermerkt.

## Einheiten
Ressourcen ganzzahlig. 1 Nahrung versorgt 10 Zivilpersonen bzw. 5 Soldaten einen Monat (Verbrauch aufgerundet).
Gold: Steuern + Märkte − Gebäudeunterhalt − Soldatenunterhalt. Lagerlimits: Gold 20 000, Nahrung 6 000, Holz 4 000,
Stein 4 000, Eisen 2 000 (Überschuss geht verloren und wird als Verlust gebucht).

## Startbedingungen (Spec Kap. 17)
Gold 500 · Holz 250 · Stein 200 · Eisen 80 · Nahrung 600 · Prestige 10 · Legitimität 80 · Stabilität 75 ·
3 Provinzen (Hauptstadt + 2 Nachbarn) · 600 Einwohner (360 Hauptstadt, je 120) · 360 Erwerbsfähige · 30 Milizen aus der
Hauptstadt · 2 Bauernhöfe, 1 Holzfällerlager, 1 Amtshaus (Verwaltungsgebäude). Königreichsbonus moderat
(z. B. +30 Eisen, +100 Holz, +120 Gold, +150 Nahrung). KI-Reiche starten identisch (keine versteckten Boni).

## Produktion
Basis je Stufe und Monat: Bauernhof 30 Nahrung (Spec 40; Entscheidung Auftraggeber nach Simulation) · Holzfällerlager 25 Holz · Steinbruch 20 Stein · Eisenmine 12 Eisen ·
Markt 15 Gold · Fischerei 25 Nahrung. Saison Ackerbau: Frühling 1,0 · Sommer 1,2 · Herbst 1,5 · Winter 0,6;
Fischfang 1,0/1,1/1,0/0,7; Forst Winter 0,8; Bergbau/Markt ohne Saison. Geländefaktoren je Gebäude in `buildings.ts`
(Fluss +0,2 für Bauernhöfe). Stabilitätsfaktor = clamp(0,7 + Stabilität/250; 0,7; 1,1) → 75 = 1,0.
Integration (0,5 + 0,5 × Integration). Gesamtmodifikator begrenzt auf 0,2–2,5.

## Steuern, Unterhalt
Steuer 0,045 Gold je Zivilperson (Spec-Vorschlag nicht vorgegeben; erster Wert 0,06 führte in der Simulation zu
Goldbergen, siehe Erkenntnisse), × Stabilität × Integration × Verwaltungsfähigkeit (±2 %/Punkt um 5, −10…+15 %) ×
Amtshaus (+25 % bei voller Besetzung). Soldatenunterhalt 0,5 Gold × Einheitenfaktor (Miliz 0,6, Kavallerie 2).
Gebäudeunterhalt 0–3 Gold je Stufe.

## Bevölkerung
Wachstum 4 ‰/Monat × (1 − Bevölkerung/Wohnraum), ab Stabilität 40. Wohnraum = 60 + Σ(Fruchtbarkeit × 70) je Feld
(+350 Hauptstadt). Hunger −15 ‰/Monat. Herrenlose Provinzen 70–190 Einwohner, Aufgebot 12 %.

## Stabilität
Zielwert = 75 + (Verwaltung − 5) × 0,5 + (Legitimität − 50) × 0,1 − 3 − 15 (Hunger) − Kriegsmüdigkeit × 0,25 −
3 je Provinz mit Integration < 50; Annäherung 2 Punkte/Monat. Kriegserklärung −5 sofort.

## Militär
Siehe `units.ts`: Miliz A2/V2 (10 Gold je 10), Speer A3/V5 (+100 % gegen Kavallerieanteil), Bogen A1/V2/F4,
Leichte Kavallerie A5/V3, Bewegung 9. Verluste je Phase = Kampfkraft × 0,16 (Fernkampf 0,12) / Ø-Verteidigung des
Gegners / Verteidigungsbonus; Moralverlust = Verlustanteil × 1,6; Rückzug unter 0,25; max. 4 Phasen. Belagerung
1 Monat + Befestigung (Hauptstadt Stufe 1). Versorgung 2 Felder, Abnutzung 3 %/Monat.

## Krieg und Frieden
Kriegspunkte: 25 je besetzter Provinz, 6 je Schlachtsieg (±100). Abtretung ab 35 (abzüglich 0,3 × Kriegsmüdigkeit des
Empfängers, ±1,5 je Diplomatiepunkt um 5). Frieden ohne Bedingungen, wenn der Empfänger nicht > 15 vorn liegt und der Krieg
≥ 3 Monate läuft. Waffenstillstand 24 Monate.

## Erkenntnisse aus der Headless-Simulation (tatsächliche Messungen)
`npm run sim -- 100 4` (20 Läufe à 100 Runden, alle Weltformen, alle Reiche KI-gesteuert), Stand dieses Commits:
- 0 Invariantenverletzungen. 11–14 ms je Runde (Node, Container-CPU), Spielstand 127–157 KB nach 100 Runden.
- Je Lauf 2–10 Kriege, 17–71 Schlachten, 12–17 Landnahmen; nach 100 Monaten sind 0–4 herrenlose Provinzen übrig.
  In 1 von 20 Läufen ging ein Reich unter.
- **Nahrungsmangel trat in keinem Lauf auf**; Nahrungslager erreichen oft das Limit (6 000). Ursache: Spec-Werte
  (40 Nahrung je Hof bei 40 Arbeitern versorgen 400 Personen) sind sehr ertragreich. Saisonaler Druck entsteht nur im
  ersten Winter. **Offene Entscheidung** (nicht eigenmächtig geändert): Bauernhof-Grundertrag senken (Vorschlag 30)
  oder Verbrauch erhöhen; Auswirkung mit `npm run sim` prüfen, jeweils nur einen Faktor ändern.
- **Gold häuft sich ab Jahr 3 an** (oft 5 000–20 000). Mit Steuer 0,06 noch stärker; auf 0,045 gesenkt und Soldatenunterhalt
  0,3 → 0,5. Weitere Goldsenken (Forschung, Ausbau, Gilden, Kredite) kommen mit Phase 4.
- Frühphase Spieler (Monat 0–12, aus E2E-/Einzelläufen): Gold +15 bis +30/Monat, Nahrung im Winter −6 bis −38/Monat,
  ab Frühling positiv – das Startreich ist lebensfähig, aber nicht üppig.

## Charaktere und Dynastie (Phase 2, `data/dynasty.ts`, `data/traits.ts`)
Volljährig mit 16, Erziehung ab 6. Jährliche Sterblichkeit: < 5 Jahre 3 %, 5–15 Jahre 0,6 %, Erwachsene
0,4 % × 2^((Alter − 20)/7,5), max. 60 % (mit 60 Jahren ca. 16 %/Jahr); × (1,5 − Gesundheit/200). Gesundheit
= 100 − 2,2 je Jahr über 35. Geburten 2 %/Monat je fruchtbarem Paar (Mutter 16–45), ab 4 Kindern ×0,4, Kindbett 1 %.
Heirat 40 Gold; Auslandsheirat Beziehung +20, Prestige +3 (Hofadel +1); Annahme fremder Höfe ab Wert −5
(Beziehung + 2 × (Diplomatie − 5) + Prestige/5 (max. 10) + 15 bei regierendem Bräutigam/regierender Braut − 100 im Krieg).
Thronwechsel: Stabilität −5; Legitimität siehe GAME_DESIGN; Legitimität +1/Jahr (Fromm +1), Obergrenze 90.
Regentschaft: Stabilitätsziel −3. Ambitionen: Prestige +10 … +20, Legitimität +3 … +10; Wechsel kostet 5 Prestige.
Merkmalswirkungen: Steuern −5 … +8 %, Stabilitätsziel −3 … +3, Feldherr −5 … +5 %, Diplomatie/Verwaltung/Bildung +1 … +2,
Prestige/Legitimität +1/Jahr, KI-Kriegsneigung ×0,75 … ×1,25.

### Erkenntnisse Phase 2 (Simulation, tatsächlich gemessen)
- Mit Bauernhof 30 sinken die Nahrungsvorräte deutlich; die KI baut mehr Höfe. In 2 von 4 Läufen über 50 Jahre traten
  Hungerphasen bei einzelnen KI-Reichen auf (109 bzw. 162 Reich-Monate) – saisonaler Druck ist jetzt spürbar.
- 50 Jahre: 6–8 Thronwechsel (bei 4 Reichen), 1–2 Regentschaften, 53–81 Hochzeiten, keine Datenfehler.
