// Weltgenerierung Schritte 14–20: Königreiche, Bevölkerung, Charaktere, Beziehungen, Sicht.
import { createRngState, hashString, pick, rand, randInt, shuffle } from '../core/rng';
import { getRelation, newId } from '../core/queries';
import type {
  AiPersonality, Army, Building, BuildingType, GameMode, GameState, Realm, SkillId, SuccessionLaw, TraitId, WorldShape,
} from '../core/types';
import { addCharacter, addNoble, createStartFamily, randomTraits } from '../characters/create';
import { startAmbition, suggestedAmbitions } from '../characters/lifecycle';
import { startReign } from '../characters/succession';
import { emptyCouncil, fillCouncil } from '../politics/council';
import { SUCCESSION_LAWS } from '../data/dynasty';
import { TRAITS, traitsCompatible } from '../data/traits';
import { BALANCE, MAX_AI, RULES_VERSION, SCHEMA_VERSION, START_YEAR } from '../data/balance';
import { BUILDINGS } from '../data/buildings';
import { KINGDOMS, kingdomById } from '../data/kingdoms';
import { FEMALE_NAMES, MALE_NAMES } from '../data/names';
import { emptyUnits } from '../data/units';
import { allocateRealm } from '../economy/labor';
import { zeroResources } from '../economy/production';
import { generateWorld, tileAllows } from '../world/generate';
import { updateExplored } from './visibility';

export interface NewGameOptions {
  seed: string;
  worldShape: WorldShape;
  aiCount: number;
  mode: GameMode;
  rulerName: string;
  gender: 'male' | 'female';
  age: number;
  dynastyName: string;
  kingdomId: string;
  skills: Record<SkillId, number>;
  traits: TraitId[];
  successionLaw: SuccessionLaw;
}

export function validateNewGame(o: NewGameOptions): string | null {
  const r = BALANCE.ruler;
  if (!o.rulerName.trim() || o.rulerName.length > 24) return 'Bitte einen Herrschernamen (max. 24 Zeichen) eingeben.';
  if (!o.dynastyName.trim() || o.dynastyName.length > 24) return 'Bitte einen Dynastienamen (max. 24 Zeichen) eingeben.';
  if (!Number.isInteger(o.age) || o.age < 16 || o.age > 60) return 'Das Alter muss zwischen 16 und 60 liegen.';
  if (o.aiCount !== MAX_AI.small) return `Auf der kleinen Karte gibt es genau ${MAX_AI.small} KI-Reiche.`;
  const total = Object.values(o.skills).reduce((s, v) => s + v, 0);
  if (Object.values(o.skills).some((v) => !Number.isInteger(v) || v < r.skillMin || v > r.skillMax)) return `Fähigkeiten müssen zwischen ${r.skillMin} und ${r.skillMax} liegen.`;
  if (total > r.skillPoints) return `Höchstens ${r.skillPoints} Fähigkeitspunkte verteilen.`;
  if (!KINGDOMS.some((k) => k.id === o.kingdomId)) return 'Unbekanntes Königreich.';
  if (o.traits.length > r.maxTraits || o.traits.some((t) => !TRAITS[t]) || !traitsCompatible(o.traits)) return `Bis zu ${r.maxTraits} verträgliche Persönlichkeitsmerkmale wählen.`;
  if (!SUCCESSION_LAWS[o.successionLaw]) return 'Unbekanntes Erbgesetz.';
  return null;
}

function addBuilding(state: GameState, realmId: string, provinceId: string, tile: number, type: BuildingType): void {
  const b: Building = {
    id: newId(state, 'b'), type, realmId, provinceId, tile, level: 1, workers: 0,
    buildMonthsLeft: 0, upgrading: false, paid: zeroResources(),
  };
  state.buildings[b.id] = b;
}

export function createNewGame(o: NewGameOptions): GameState {
  const err = validateNewGame(o);
  if (err) throw new Error(err);
  const world = generateWorld(o.seed, o.worldShape, o.aiCount + 1);
  const rng = createRngState(`${o.seed}/game`);
  const state: GameState = {
    schemaVersion: SCHEMA_VERSION, rulesVersion: RULES_VERSION,
    gameId: `g${hashString(`${o.seed}|${o.rulerName}|${o.kingdomId}`).toString(36)}`,
    seed: o.seed, rng,
    settings: { worldSize: 'small', worldShape: o.worldShape, aiCount: o.aiCount, mode: o.mode },
    turn: 0, playerRealmId: 'k1',
    world: { width: world.size.width, height: world.size.height, mainLandmass: world.mainLandmass },
    tiles: world.tiles, regions: world.regions, provinces: world.provinces,
    realms: {}, characters: {}, dynasties: {}, buildings: {}, armies: {}, recruitments: {}, wars: {},
    relations: {}, treaties: {}, market: { food: 1, wood: 1, stone: 1, iron: 1 },
    pendingEvents: [], eventCooldowns: {}, aiMemory: {}, chronicle: [], battles: [], notices: [], nextId: 0,
    victory: { controlMonths: 0, winnerId: null, defeated: false, continued: false, reason: null },
    statistics: { battles: 0, annexations: 0, peaceTreaties: 0, wars: 0 },
  };
  const aiTemplates = shuffle(rng, 'world', KINGDOMS.filter((k) => k.id !== o.kingdomId).map((k) => k.id)).slice(0, o.aiCount);
  const templates = [o.kingdomId, ...aiTemplates];
  templates.forEach((tid, i) => {
    const k = kingdomById(tid);
    const isPlayer = i === 0;
    const realmId = `k${i + 1}`;
    const start = world.starts[i];
    const dynId = newId(state, 'd');
    const gender = isPlayer ? o.gender : rand(rng, 'world') < 0.3 ? 'female' : 'male';
    const aiSkill = () => randInt(rng, 'world', BALANCE.ruler.aiSkillMin, BALANCE.ruler.aiSkillMax);
    const skills = isPlayer ? { ...o.skills } : { diplomacy: aiSkill(), administration: aiSkill(), military: aiSkill(), learning: aiSkill() };
    const ruler = addCharacter(state, {
      firstName: isPlayer ? o.rulerName.trim() : pick(rng, 'world', gender === 'female' ? FEMALE_NAMES : MALE_NAMES),
      dynastyId: dynId, gender, courtId: realmId, skills,
      birthTurn: -12 * (isPlayer ? o.age : randInt(rng, 'world', 22, 50)) - randInt(rng, 'world', 0, 11),
      traits: isPlayer ? [...o.traits] : randomTraits(state, 2),
    });
    state.dynasties[dynId] = { id: dynId, name: isPlayer ? o.dynastyName.trim() : pick(rng, 'world', k.dynasties), founderId: ruler.id, minor: false };
    const charId = ruler.id;
    const resources = { ...(isPlayer ? BALANCE.start.resources : BALANCE.start.aiResources) };
    resources[k.bonus.resource] += k.bonus.amount;
    const realm: Realm = {
      id: realmId, name: k.name, templateId: k.id, color: k.color, isPlayer, alive: true,
      rulerId: charId, regentId: null, council: emptyCouncil(), chancellorTask: null, successionLaw: isPlayer ? o.successionLaw : k.successionLaw, capitalProvinceId: start.capital, resources,
      prestige: BALANCE.start.prestige, legitimacy: BALANCE.start.legitimacy, stability: BALANCE.start.stability,
      laborMode: 'balanced', personality: k.personality as AiPersonality, foodShortage: 0, shortageMonths: 0, explored: [],
    };
    state.realms[realmId] = realm;
    startReign(state, ruler, realmId);
    createStartFamily(state, ruler, realmId);
    addNoble(state, realmId, 'male');
    addNoble(state, realmId, 'female');
    for (let n = 0; n < 4; n++) addNoble(state, realmId, n % 2 ? 'female' : 'male'); // Hofadel für den Rat
    fillCouncil(state, realm);
    if (!isPlayer) startAmbition(state, realm, suggestedAmbitions(state, realm)[0]);
    // Gebiete und Bevölkerung
    const others = start.provinces.filter((p) => p !== start.capital);
    const capPop = Math.round(BALANCE.start.population * BALANCE.start.capitalShare);
    const restPop = Math.floor((BALANCE.start.population - capPop) / others.length);
    for (const pid of start.provinces) {
      const p = state.provinces[pid];
      p.ownerId = realmId;
      p.controllerId = realmId;
      p.population = pid === start.capital ? capPop + (BALANCE.start.population - capPop - restPop * others.length) : restPop;
      p.integration = 100;
    }
    state.provinces[start.capital].fortLevel = BALANCE.military.capitalFortLevel;
    // Startgebäude: zwei Bauernhöfe, ein Holzfällerlager, ein Amtshaus
    const sites = (type: BuildingType) => start.provinces
      .flatMap((pid) => state.provinces[pid].tiles.filter((t) => t !== state.provinces[pid].seatTile).map((t) => ({ pid, t })))
      .filter((s) => tileAllows(state.tiles[s.t], type) && !Object.values(state.buildings).some((b) => b.tile === s.t))
      .sort((a, b) => (BUILDINGS[type].terrain[state.tiles[b.t].terrain]! + (state.tiles[b.t].river ? 0.2 : 0))
        - (BUILDINGS[type].terrain[state.tiles[a.t].terrain]! + (state.tiles[a.t].river ? 0.2 : 0)) || a.t - b.t);
    for (let f = 0; f < 2; f++) { const s = sites('farm')[0]; addBuilding(state, realmId, s.pid, s.t, 'farm'); }
    const l = sites('lumber_camp')[0];
    addBuilding(state, realmId, l.pid, l.t, 'lumber_camp');
    const cap = state.provinces[start.capital];
    addBuilding(state, realmId, cap.id, cap.seatTile, 'town_hall');
    // Kleine Garnison aus der erwerbsfähigen Bevölkerung der Hauptstadt
    const army: Army = {
      id: newId(state, 'a'), ownerId: realmId, tile: cap.seatTile, units: emptyUnits(),
      levies: { [cap.id]: BALANCE.start.garrison }, morale: 0.6, path: [], movePoints: 0, lastTile: cap.seatTile,
    };
    army.units.militia = BALANCE.start.garrison;
    cap.drafted += BALANCE.start.garrison;
    state.armies[army.id] = army;
    allocateRealm(state, realmId);
  });
  // Herrenlose Provinzen: kleine Bevölkerung mit eigenem Aufgebot
  for (const p of Object.values(state.provinces)) {
    if (p.ownerId) continue;
    const fert = p.tiles.reduce((s, t) => s + state.tiles[t].fertility, 0) / Math.max(1, p.tiles.length);
    const span = BALANCE.population.neutralPopMax - BALANCE.population.neutralPopMin;
    p.population = Math.round(BALANCE.population.neutralPopMin + span * Math.min(1, fert * 1.3) * (0.7 + 0.3 * rand(rng, 'world')));
    p.neutralGarrison = Math.round(p.population * BALANCE.population.neutralGarrisonShare);
    p.integration = 0;
  }
  const ids = Object.keys(state.realms);
  for (const a of ids) for (const b of ids) if (a < b) getRelation(state, a, b);
  updateExplored(state);
  state.chronicle.push({
    turn: 0, realmIds: ['k1'],
    text: `Im Winter des Jahres ${START_YEAR} regierte ${o.gender === 'female' ? 'Königin' : 'König'} ${o.rulerName.trim()} aus dem Hause ${o.dynastyName.trim()} über ${state.realms.k1.name}.`,
  });
  return state;
}

export function randomSeed(): string {
  const words = ['Eisen', 'Krone', 'Rabe', 'Nebel', 'Distel', 'Wolf', 'Asche', 'Eule', 'Adler', 'Bär'];
  const w = words[Math.floor(Math.random() * words.length)];
  return `${w}-${Math.floor(Math.random() * 9000 + 1000)}`;
}
