# DATA_MODELS

Quelle der Wahrheit: `src/core/types.ts`. Alle Entitäten haben stabile IDs (`p12` Provinz, `r3` Region, `k1` Reich,
`c1` Charakter, `d1` Dynastie, `b17` Gebäude, `a5` Armee, `q9` Rekrutierung, `w4` Krieg, `e30` Ereignis, `s8` Schlacht);
neue IDs über `state.nextId`. Referenzen ausschließlich über IDs.

## GameState
`schemaVersion` (3), `rulesVersion` (1), `gameId`, `seed`, `rng` (6 Ströme inkl. `characters`), `settings` {worldSize, worldShape, aiCount, mode},
`turn` (0 = Januar 1080), `playerRealmId`, `world` {width, height, mainLandmass}, `tiles[]`, `regions{}`, `provinces{}`,
`realms{}`, `characters{}`, `dynasties{}`, `buildings{}`, `armies{}`, `recruitments{}`, `wars{}`, `relations{"a|b"}`, `treaties{}`,
`market{food,wood,stone,iron}` (Nachfragefaktor), `pendingEvents[]`, `eventCooldowns{"realm|event": turn}`,
`aiMemory{"realm|thema": turn}`, `chronicle[]` (max. 400), `battles[]` (max. 60), `notices[]` (max. 120), `nextId`,
`victory` {controlMonths, winnerId, defeated, continued}, `statistics` {battles, annexations, peaceTreaties, wars}.

## Tile
`index` (row × width + col), `q`, `r` (axial), `terrain`, `height`, `temperature`, `moisture`, `fertility` (0–1),
`river`, `coast`, `iron`, `provinceId | null`, `landmass` (−1 = unpassierbar).

## Province
`id`, `name`, `regionId`, `tiles[]`, `seatTile` (Verwaltungssitz), `ownerId` (rechtmäßig), `controllerId` (militärisch),
`population`, `popRemainder` (Promille-Rest), `drafted` (lebende Soldaten aus dieser Provinz, Teil der Bevölkerung),
`integration` 0–100, `neutralGarrison`, `fortLevel`, `siege {realmId, progress} | null`,
`claims{realmId: bisRunde}` (Ansprüche früherer Besitzer).

## Realm
`id`, `name`, `templateId`, `color`, `isPlayer`, `alive`, `rulerId`, `capitalProvinceId`, `resources`, `prestige`,
`legitimacy`, `stability`, `laborMode`, `personality`, `foodShortage`, `shortageMonths`, `explored[]` (nur Spieler),
`council{chancellor, marshal, steward, spymaster, chaplain, physician}` (Charakter-IDs oder null), `chancellorTask` (Reich-ID oder null).

## Character (Phase 2)
`firstName`, `dynastyId`, `gender`, `birthTurn` (Runde, negativ = vor 1080), `deathTurn`, `deathCause`, `alive`,
`fatherId`, `motherId`, `spouseId` (aktuell bzw. bei Verstorbenen letzter; Überlebende werden bei Tod verwitwet),
`childIds[]`, `courtId` (Hof/Reich, null = verbannt), `skills{diplomacy, administration, military, learning}` 0–20,
`traits[]`, `health`, `education` (Schwerpunkt 6–15), `ambition{id, startTurn, base}`, `memories[]` (max. 20),
`reigns[]` {realmId, startTurn, endTurn, battlesWon/Lost, provincesGained/Lost, buildingsBuilt, warsDeclared, peaces,
ambitionsDone}, `epithet`. Dynasty: `name`, `founderId`, `minor` (Hofadel). Realm zusätzlich: `regentId`, `successionLaw`.
Memory: `id, type, actorId, targetId, createdTurn, intensity, decayRate, tags` (wie Spec Kap. 35).

## Building · Army · RecruitOrder · War
- Building: `type`, `realmId` (= Provinzeigentümer), `provinceId`, `tile`, `level`, `workers`, `buildMonthsLeft`, `upgrading`, `paid` (für Erstattung).
- Army: `ownerId`, `tile`, `units{militia, spearmen, archers, light_cavalry}`, `levies{provinceId: n}` (Summe = Stärke),
  `morale` 0–1, `path[]`, `movePoints`, `lastTile` (Rückzug).
- RecruitOrder: `realmId`, `provinceId`, `unit`, `count`, `monthsLeft` (Soldaten zählen bereits als eingezogen).
- War: `attackerId`, `defenderId`, `goal` (border_conquest | reconquest | tribute | trade_rights | alliance_defense), `parentWarId` (Bündniskrieg), `startTurn`, `weariness{}`, `losses{}`, `battlesWon{}`.
- Treaty: `id` (`t…`), `type` (non_aggression | trade | access | alliance), `a`, `b`, `startTurn`, `endTurn | null`.
- Relation: `opinion`, `truceUntil`. PendingEvent: `uid`, `eventId`, `realmId`, `turn`, `params`.
- BattleReport: Teilnehmer, Start-/Verluststärken, Phasen, `factors[]` (verständliche Gründe).

## Invarianten (`checkInvariants`)
Keine negativen/gebrochenen Bestände oder Truppen; `levies` = Stärke; `drafted` je Provinz = Summe aus Armeen +
Rekrutierungen; Soldaten ≤ Bevölkerung; zugewiesene Arbeiter ≤ zivile Arbeitskräfte; Feld↔Provinz-Zuordnung
konsistent; Gebäude gehören dem Provinzeigentümer und liegen in der Provinz; Besitzer/Kontrolleure existieren;
herrenlose Provinz hat keinen Kontrolleur; Hauptstadt gehört dem Reich; Herrscher und Dynastien existieren; Kriegsparteien
leben; Ereignis-IDs eindeutig; Zustand serialisierbar. Familie: Eltern existieren, haben passendes Geschlecht, führen das Kind,
sind ≥ 14 Jahre älter, Mutter lebte bei der Geburt (Vater ≤ 9 Monate vorher); Kinderverweise gültig; lebende Ehepaare
beidseitig; keine Zyklen; jeder Charakter herrscht höchstens über ein Reich; Herrscher lebt am eigenen Hof;
minderjährige Herrscher haben einen lebenden Regenten, volljährige keinen; Fähigkeiten 0–20. Rat: niemand in zwei Ämtern,
kein Herrscher im eigenen Rat, Ratsmitglieder existieren. Verträge: Parteien existieren, keine Duplikate, kein Krieg
zwischen Bündnis- oder Paktpartnern. Geprüft nach jeder Runde in Tests/Simulation und beim Laden.

## Spielstand
JSON des GameState. Speicher: Schlüssel `save:<slot>` + `meta:<slot>`; Slots `autosave`, `autosave-prev`, `slot1–3`.
Migrationen in `storage/validate.ts` (`MIGRATIONS[v]` hebt v → v+1). 1 → 2: Charaktermodell, Erbgesetz, Regent;
Familien und Hofadel werden für alte Spielstände deterministisch nachträglich erzeugt.
2 → 3: Rat, Kanzlerauftrag, Verträge, Ansprüche, Kriegsziel/`parentWarId`; je Reich 4 Hofadlige, Rat wird besetzt. Testfixture: `tests/fixtures/save-v1.json`.
