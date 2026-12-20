# DATA_MODELS

Quelle der Wahrheit: `src/core/types.ts`. Alle Entitäten haben stabile IDs (`p12` Provinz, `r3` Region, `k1` Reich,
`c1` Charakter, `d1` Dynastie, `b17` Gebäude, `a5` Armee, `q9` Rekrutierung, `w4` Krieg, `e30` Ereignis, `s8` Schlacht);
neue IDs über `state.nextId`. Referenzen ausschließlich über IDs.

## GameState
`schemaVersion` (1), `rulesVersion` (1), `gameId`, `seed`, `rng` (5 Ströme), `settings` {worldSize, worldShape, aiCount, mode},
`turn` (0 = Januar 1080), `playerRealmId`, `world` {width, height, mainLandmass}, `tiles[]`, `regions{}`, `provinces{}`,
`realms{}`, `characters{}`, `dynasties{}`, `buildings{}`, `armies{}`, `recruitments{}`, `wars{}`, `relations{"a|b"}`,
`market{food,wood,stone,iron}` (Nachfragefaktor), `pendingEvents[]`, `eventCooldowns{"realm|event": turn}`,
`aiMemory{"realm|thema": turn}`, `chronicle[]` (max. 400), `battles[]` (max. 60), `notices[]` (max. 120), `nextId`,
`victory` {controlMonths, winnerId, defeated, continued}, `statistics` {battles, annexations, peaceTreaties, wars}.

## Tile
`index` (row × width + col), `q`, `r` (axial), `terrain`, `height`, `temperature`, `moisture`, `fertility` (0–1),
`river`, `coast`, `iron`, `provinceId | null`, `landmass` (−1 = unpassierbar).

## Province
`id`, `name`, `regionId`, `tiles[]`, `seatTile` (Verwaltungssitz), `ownerId` (rechtmäßig), `controllerId` (militärisch),
`population`, `popRemainder` (Promille-Rest), `drafted` (lebende Soldaten aus dieser Provinz, Teil der Bevölkerung),
`integration` 0–100, `neutralGarrison`, `fortLevel`, `siege {realmId, progress} | null`.

## Realm
`id`, `name`, `templateId`, `color`, `isPlayer`, `alive`, `rulerId`, `capitalProvinceId`, `resources`, `prestige`,
`legitimacy`, `stability`, `laborMode`, `personality`, `foodShortage`, `shortageMonths`, `explored[]` (nur Spieler).

## Building · Army · RecruitOrder · War
- Building: `type`, `realmId` (= Provinzeigentümer), `provinceId`, `tile`, `level`, `workers`, `buildMonthsLeft`, `upgrading`, `paid` (für Erstattung).
- Army: `ownerId`, `tile`, `units{militia, spearmen, archers, light_cavalry}`, `levies{provinceId: n}` (Summe = Stärke),
  `morale` 0–1, `path[]`, `movePoints`, `lastTile` (Rückzug).
- RecruitOrder: `realmId`, `provinceId`, `unit`, `count`, `monthsLeft` (Soldaten zählen bereits als eingezogen).
- War: `attackerId`, `defenderId`, `goal`, `startTurn`, `weariness{}`, `losses{}`, `battlesWon{}`.
- Relation: `opinion`, `truceUntil`. PendingEvent: `uid`, `eventId`, `realmId`, `turn`, `params`.
- BattleReport: Teilnehmer, Start-/Verluststärken, Phasen, `factors[]` (verständliche Gründe).

## Invarianten (`checkInvariants`)
Keine negativen/gebrochenen Bestände oder Truppen; `levies` = Stärke; `drafted` je Provinz = Summe aus Armeen +
Rekrutierungen; Soldaten ≤ Bevölkerung; zugewiesene Arbeiter ≤ zivile Arbeitskräfte; Feld↔Provinz-Zuordnung
konsistent; Gebäude gehören dem Provinzeigentümer und liegen in der Provinz; Besitzer/Kontrolleure existieren;
herrenlose Provinz hat keinen Kontrolleur; Hauptstadt gehört dem Reich; Herrscher und Dynastien existieren; Kriegsparteien
leben; Ereignis-IDs eindeutig; Zustand serialisierbar. Geprüft nach jeder Runde in Tests/Simulation und beim Laden.

## Spielstand
JSON des GameState. Speicher: Schlüssel `save:<slot>` + `meta:<slot>`; Slots `autosave`, `autosave-prev`, `slot1–3`.
Migrationen in `storage/validate.ts` (`MIGRATIONS[v]` hebt v → v+1).
