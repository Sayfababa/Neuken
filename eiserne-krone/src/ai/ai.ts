// Lokale, mehrschichtige KI: Wahrnehmung → Bedrohung → Ziele → Nutzenbewertung → Commands.
// Die KI nutzt ausschließlich dieselben Commands wie der Spieler und sieht nur ihren Sichtbereich.
import { buildBlocker, canAfford, issue, recruitBlocker, upgradeCost, warBlocker } from '../core/commands';
import { indexDistance } from '../core/hex';
import { rand } from '../core/rng';
import {
  armySize, atWar, compareIds, getRelation, monthOf, provinceNeighbors, realmsBorder, ownedProvinces, productiveProvinces, realmArmies, realmWars,
} from '../core/queries';
import type { AiPersonality, Army, BuildingType, GameState, Realm, SkillId, TreatyType, UnitType, WarGoal } from '../core/types';
import { ageOf, governing, traitSum } from '../characters/family';
import { checkMarriage, marriageableMember, marriageCandidates, marriageTie } from '../characters/marriage';
import { LIFE } from '../data/dynasty';
import { BUILDINGS } from '../data/buildings';
import { freeWorkers, civilianWorkforce } from '../economy/labor';
import { hasActiveBuilding, realmBalance, realmBuildings } from '../economy/production';
import { quote } from '../economy/trade';
import { findPath, pathCost } from '../military/pathfinding';
import { enemyOf, goalFor, warScore } from '../military/war';
import { COUNCIL_ORDER, WAR_GOALS } from '../data/politics';
import { councilCandidates } from '../politics/council';
import { allies, evaluateTreaty, giftBlocker, partnerOf, strength, treatiesOf, treatyBetween, treatyBlocker } from '../politics/diplomacy';
import { visibleTiles } from '../simulation/visibility';

interface Weights { military: number; economy: number; aggression: number }
const WEIGHTS: Record<AiPersonality, Weights> = {
  conqueror: { military: 1.4, economy: 0.9, aggression: 1.3 },
  merchant: { military: 0.8, economy: 1.3, aggression: 0.6 },
  defender: { military: 1.15, economy: 1.0, aggression: 0.6 },
  diplomat: { military: 0.9, economy: 1.1, aggression: 0.8 },
};

interface Perception {
  realm: Realm;
  w: Weights;
  visible: Set<number>;
  enemyArmies: Army[];  // sichtbare feindliche Armeen (im Krieg)
  foreignArmies: Army[]; // alle sichtbaren fremden Armeen
  soldiers: number;
  avgFoodNet: number;
  goldNet: number;
}

function memo(state: GameState, realm: Realm, key: string): number {
  return state.aiMemory[`${realm.id}|${key}`] ?? -999;
}
function remember(state: GameState, realm: Realm, key: string): void {
  state.aiMemory[`${realm.id}|${key}`] = state.turn;
}

function perceive(state: GameState, realm: Realm): Perception {
  const visible = visibleTiles(state, realm.id);
  const foreign = Object.values(state.armies).filter((a) => a.ownerId !== realm.id && visible.has(a.tile));
  let food = 0;
  for (let k = 0; k < 4; k++) food += realmBalance(state, realm.id, state.turn + k * 3).net.food;
  return {
    realm, w: WEIGHTS[realm.personality], visible,
    enemyArmies: foreign.filter((a) => atWar(state, realm.id, a.ownerId)),
    foreignArmies: foreign,
    soldiers: realmArmies(state, realm.id).reduce((s, a) => s + armySize(a), 0),
    avgFoodNet: food / 4,
    goldNet: realmBalance(state, realm.id).net.gold,
  };
}

// ---------- Wirtschaft ----------
function manageEconomy(state: GameState, pc: Perception): void {
  const { realm } = pc;
  const mode = pc.avgFoodNet < 0 ? 'food' : 'balanced';
  if (realm.laborMode !== mode) issue(state, realm.id, { type: 'SET_LABOR_MODE', mode });
  const building = realmBuildings(state, realm.id).filter((b) => b.buildMonthsLeft > 0).length;
  if (building >= 2) return;
  const res = realm.resources;
  const need: Partial<Record<BuildingType, number>> = {
    farm: pc.avgFoodNet < 15 ? 3 : pc.avgFoodNet < 40 ? 1.2 : 0.1,
    fishery: pc.avgFoodNet < 15 ? 2.6 : pc.avgFoodNet < 40 ? 1 : 0.1,
    lumber_camp: res.wood < 250 ? 1.4 : res.wood < 600 ? 0.5 : 0.05,
    quarry: res.stone < 200 ? 1.1 : res.stone < 500 ? 0.45 : 0.05,
    iron_mine: res.iron < 80 ? 0.9 : res.iron < 200 ? 0.5 : 0.05,
    market: pc.goldNet < 25 ? 1.3 : 0.5,
    town_hall: 0.7,
    barracks: pc.w.military > 1 ? 0.9 : 0.6,
    walls: realmWars(state, realm.id).length ? 1.3 : 0.6,
  };
  let best: { type: BuildingType; pid: string; tile: number; u: number } | null = null;
  for (const p of productiveProvinces(state, realm.id)) {
    const free = freeWorkers(state, p);
    for (const type of Object.keys(need) as BuildingType[]) {
      const def = BUILDINGS[type];
      if (def.urban) {
        if (buildBlocker(state, realm.id, p.id, p.seatTile, type)) continue;
        if (type === 'barracks' && realmBuildings(state, realm.id).some((b) => b.type === 'barracks')) continue;
        if (type === 'town_hall' && p.population < 120) continue;
        if (type === 'walls' && !borderProvince(state, realm, p.id)) continue;
        const u = need[type]! * (type === 'walls' ? pc.w.military : pc.w.economy) * (free >= def.workers ? 1 : 0.3);
        if (!best || u > best.u) best = { type, pid: p.id, tile: p.seatTile, u };
        continue;
      }
      for (const t of p.tiles) {
        if (buildBlocker(state, realm.id, p.id, t, type)) continue;
        const tf = (def.terrain[state.tiles[t].terrain] ?? 0) + (state.tiles[t].river && def.riverBonus ? def.riverBonus : 0);
        const u = need[type]! * tf * pc.w.economy * (free >= def.workers * 0.6 ? 1 : 0.25);
        if (!best || u > best.u) best = { type, pid: p.id, tile: t, u };
      }
    }
  }
  if (!best || best.u < 0.5) { manageUpgrades(state, pc); return; }
  const cost = BUILDINGS[best.type].cost;
  const reserve = { ...cost, gold: (cost.gold ?? 0) + 60 };
  if (canAfford(res, reserve)) issue(state, realm.id, { type: 'BUILD_STRUCTURE', provinceId: best.pid, tile: best.tile, building: best.type });
}

/** Grenzprovinz: grenzt an ein fremdes Reich (Mauerbau lohnt sich dort). */
function borderProvince(state: GameState, realm: Realm, provinceId: string): boolean {
  return provinceNeighbors(state, provinceId).some((n) => { const o = state.provinces[n].ownerId; return !!o && o !== realm.id; });
}

/** Ausbau bestehender Gebäude, wenn Arbeitskräfte und Mittel vorhanden sind. */
function manageUpgrades(state: GameState, pc: Perception): void {
  const res = pc.realm.resources;
  // Mauern an bedrohten Grenzen verstärken (im Krieg oder bei vollem Lager)
  const rich = res.gold > 700 && res.stone > 250;
  if (realmWars(state, pc.realm.id).length || rich) {
    const wall = realmBuildings(state, pc.realm.id).filter((b) => b.type === 'walls' && b.buildMonthsLeft === 0 && b.level < 3 && borderProvince(state, pc.realm, b.provinceId))
      .sort((a, b) => a.level - b.level || compareIds(a.id, b.id))[0];
    if (wall) {
      const cost = upgradeCost('walls', wall.level);
      if (canAfford(res, { ...cost, gold: (cost.gold ?? 0) + 150 })) { issue(state, pc.realm.id, { type: 'UPGRADE_STRUCTURE', buildingId: wall.id }); return; }
    }
  }
  const cands = realmBuildings(state, pc.realm.id)
    .filter((b) => b.buildMonthsLeft === 0 && b.level < BUILDINGS[b.type].maxLevel && Object.keys(BUILDINGS[b.type].output).length > 0)
    .filter((b) => freeWorkers(state, state.provinces[b.provinceId]) >= BUILDINGS[b.type].workers)
    .sort((a, b) => (BUILDINGS[a.type].output.food ? (pc.avgFoodNet < 40 ? 0 : 1) : 1) - (BUILDINGS[b.type].output.food ? (pc.avgFoodNet < 40 ? 0 : 1) : 1) || compareIds(a.id, b.id));
  for (const b of cands) {
    const cost = upgradeCost(b.type, b.level);
    if (canAfford(res, { ...cost, gold: (cost.gold ?? 0) + 150 })) { issue(state, pc.realm.id, { type: 'UPGRADE_STRUCTURE', buildingId: b.id }); return; }
  }
}

function manageTrade(state: GameState, pc: Perception): void {
  const r = pc.realm.resources;
  if (r.food < 150 && pc.avgFoodNet < 0) {
    const amount = 100;
    if (quote(state, pc.realm.id, 'food', amount, 'buy').total < r.gold - 80) issue(state, pc.realm.id, { type: 'TRADE_RESOURCE', resource: 'food', amount, direction: 'buy' });
  }
  for (const g of ['wood', 'stone', 'iron'] as const) {
    if (r[g] > 1500) issue(state, pc.realm.id, { type: 'TRADE_RESOURCE', resource: g, amount: 200, direction: 'sell' });
  }
  if (r.gold < 60 && r.food > 900) issue(state, pc.realm.id, { type: 'TRADE_RESOURCE', resource: 'food', amount: 200, direction: 'sell' });
}

// ---------- Militär ----------
function desiredSoldiers(state: GameState, pc: Perception): number {
  const provinces = ownedProvinces(state, pc.realm.id).length;
  let d = (30 + 12 * provinces) * pc.w.military;
  if (pc.realm.resources.gold > 1500) d *= 1.3; // Reichtum in Sicherheit umsetzen
  if (realmWars(state, pc.realm.id).length) d *= 1.6;
  const threat = pc.enemyArmies.reduce((s, a) => s + armySize(a), 0);
  return Math.max(d, threat * 1.2);
}

function manageRecruitment(state: GameState, pc: Perception): void {
  const { realm } = pc;
  if (pc.soldiers >= desiredSoldiers(state, pc)) return;
  if (pc.avgFoodNet < -10 && realm.resources.food < 300) return;
  if (realm.resources.gold < 120 || pc.goldNet < -5) return;
  const pending = Object.values(state.recruitments).filter((r) => r.realmId === realm.id).length;
  if (pending >= 2) return;
  const provinces = productiveProvinces(state, realm.id).sort((a, b) => civilianWorkforce(b) - civilianWorkforce(a) || compareIds(a.id, b.id));
  const counts: Record<UnitType, number> = { militia: 0, spearmen: 0, archers: 0, light_cavalry: 0 };
  for (const a of realmArmies(state, realm.id)) for (const u of Object.keys(counts) as UnitType[]) counts[u] += a.units[u];
  const order: UnitType[] = counts.spearmen <= counts.archers * 1.6 ? ['spearmen', 'archers', 'light_cavalry', 'militia'] : ['archers', 'spearmen', 'light_cavalry', 'militia'];
  for (const p of provinces) {
    if (civilianWorkforce(p) < 60) continue;
    for (const unit of order) {
      if (unit !== 'militia' && !hasActiveBuilding(state, p.id, 'barracks')) continue;
      const count = civilianWorkforce(p) > 150 ? 20 : 10;
      if (!recruitBlocker(state, realm.id, p.id, unit, count)) {
        issue(state, realm.id, { type: 'RECRUIT_UNITS', provinceId: p.id, unit, count });
        return;
      }
    }
  }
}

function strengthNear(armies: Army[], tile: number, state: GameState, radius: number): number {
  return armies.filter((a) => indexDistance(state.world, a.tile, tile) <= radius).reduce((s, a) => s + armySize(a), 0);
}

function manageArmies(state: GameState, pc: Perception): void {
  const { realm } = pc;
  const armies = realmArmies(state, realm.id);
  // Zusammenführen untätiger Armeen auf demselben Feld
  for (const a of armies) {
    if (!state.armies[a.id] || a.path.length) continue;
    const other = armies.find((b) => b.id !== a.id && state.armies[b.id] && b.tile === a.tile && b.path.length === 0);
    if (other) issue(state, realm.id, { type: 'MERGE_ARMIES', armyId: other.id, intoArmyId: a.id });
  }
  const capital = state.provinces[realm.capitalProvinceId];
  const targeted = new Set(Object.values(state.armies).filter((a) => a.ownerId === realm.id && a.path.length).map((a) => a.path[a.path.length - 1]));
  const wars = realmWars(state, realm.id);
  for (const army of realmArmies(state, realm.id)) {
    if (army.path.length) continue;
    const size = armySize(army);
    const here = state.tiles[army.tile].provinceId;
    const hereP = here ? state.provinces[here] : null;
    // Eine laufende Belagerung wird nicht verlassen
    if (hereP && hereP.seatTile === army.tile && hereP.controllerId !== realm.id && (hereP.ownerId === null || atWar(state, realm.id, hereP.controllerId) || hereP.ownerId === realm.id)) continue;
    const options: Array<{ tile: number; score: number }> = [];
    const consider = (tile: number, base: number, defense: number) => {
      if (targeted.has(tile)) return;
      if (size < defense * 1.4 + 8) return;
      const path = findPath(state, realm.id, army.tile, tile);
      if (!path || path.length === 0) return;
      options.push({ tile, score: base - pathCost(state, path) * 2 });
    };
    for (const p of ownedProvinces(state, realm.id)) {
      if (p.controllerId !== realm.id) consider(p.seatTile, 140, strengthNear(pc.enemyArmies, p.seatTile, state, 1));
    }
    if (wars.length) {
      for (const p of Object.values(state.provinces)) {
        if (!p.ownerId || p.controllerId === realm.id || !atWar(state, realm.id, p.controllerId)) continue;
        consider(p.seatTile, 100 * pc.w.aggression, strengthNear(pc.enemyArmies, p.seatTile, state, 2));
      }
      for (const e of pc.enemyArmies) {
        if (indexDistance(state.world, e.tile, capital.seatTile) <= 6) consider(e.tile, 110, armySize(e));
      }
    } else if (size >= 20) {
      for (const p of Object.values(state.provinces)) {
        if (p.ownerId || p.controllerId) continue;
        if (state.tiles[p.seatTile].landmass !== state.tiles[capital.seatTile].landmass) continue;
        consider(p.seatTile, 80, p.neutralGarrison * 1.1);
      }
    }
    options.sort((a, b) => b.score - a.score || a.tile - b.tile);
    const pick = options.find((o) => o.score > 20);
    if (pick) {
      if (issue(state, realm.id, { type: 'MOVE_ARMY', armyId: army.id, targetTile: pick.tile }).ok) targeted.add(pick.tile);
    } else if (!hereP || hereP.controllerId !== realm.id) {
      issue(state, realm.id, { type: 'MOVE_ARMY', armyId: army.id, targetTile: capital.seatTile });
    }
  }
}

// ---------- Diplomatie ----------
function manageDiplomacy(state: GameState, pc: Perception): void {
  const { realm } = pc;
  for (const war of realmWars(state, realm.id)) {
    if (state.turn - memo(state, realm, `peace:${war.id}`) < 6) continue;
    const score = warScore(state, war, realm.id);
    const weary = war.weariness[realm.id] ?? 0;
    const enemy = enemyOf(war, realm.id);
    const holds = Object.values(state.provinces).some((p) => p.ownerId === enemy && p.controllerId === realm.id);
    let terms: 'white' | 'cede' | null = null;
    const goal = goalFor(war, realm.id);
    const needsLand = goal === 'border_conquest' || goal === 'reconquest';
    if (goal !== 'alliance_defense' && score >= WAR_GOALS[goal].threshold && (holds || !needsLand)) terms = 'cede';
    else if (weary >= 45 || score <= -25) terms = 'white';
    if (!terms) continue;
    remember(state, realm, `peace:${war.id}`);
    issue(state, realm.id, { type: 'PROPOSE_PEACE', warId: war.id, terms });
  }
  if (realmWars(state, realm.id).length || state.turn < 12) return;
  if (state.turn - memo(state, realm, 'war') < 12) return;
  const expansionLeft = Object.values(state.provinces).some((p) => !p.ownerId && state.tiles[p.seatTile].landmass === state.tiles[state.provinces[realm.capitalProvinceId].seatTile].landmass);
  const temper = Math.max(0.1, 1 + traitSum(governing(state, realm), 'aggression'));
  const chance = 0.12 * pc.w.aggression * temper * (expansionLeft ? 0.3 : 1);
  if (rand(state.rng, 'ai') >= chance) return;
  let best: { id: string; ratio: number } | null = null;
  for (const other of Object.values(state.realms).sort((a, b) => compareIds(a.id, b.id))) {
    if (!other.alive || other.id === realm.id || warBlocker(state, realm.id, other.id)) continue;
    const seen = pc.foreignArmies.filter((a) => a.ownerId === other.id).reduce((s, a) => s + armySize(a), 0);
    const estimate = Math.max(seen, ownedProvinces(state, other.id).length * 15);
    const ratio = pc.soldiers / Math.max(1, estimate) / (marriageTie(state, realm.id, other.id) ? 1.6 : 1); // Heiratsbande dämpfen
    if (!best || ratio > best.ratio) best = { id: other.id, ratio };
  }
  if (!best || best.ratio < 1.6 / pc.w.aggression) return;
  if (realm.resources.gold < 150 || pc.avgFoodNet < 0) return;
  remember(state, realm, 'war');
  issue(state, realm.id, { type: 'DECLARE_WAR', targetRealmId: best.id, goal: chooseWarGoal(state, realm, best.id) });
}

/** Kriegsziel nach Lage und Persönlichkeit: Anspruch → Rückeroberung; Händler wollen Gold oder Handel. */
function chooseWarGoal(state: GameState, realm: Realm, target: string): WarGoal {
  if (!warBlocker(state, realm.id, target, 'reconquest')) return 'reconquest';
  if (realm.personality === 'merchant') return treatyBetween(state, realm.id, target, 'trade') ? 'tribute' : 'trade_rights';
  if (realm.personality === 'diplomat' && state.realms[target].resources.gold > 300) return 'tribute';
  return 'border_conquest';
}

// ---------- Rat und Verträge ----------
function manageCouncil(state: GameState, realm: Realm): void {
  for (const role of COUNCIL_ORDER) {
    if (realm.council[role] && state.characters[realm.council[role]!]?.alive) continue;
    const best = councilCandidates(state, realm, role)[0];
    if (best) issue(state, realm.id, { type: 'APPOINT_COUNCILLOR', role, characterId: best.id });
  }
  if (!realm.council.chancellor || (realm.chancellorTask && state.realms[realm.chancellorTask]?.alive && state.turn % 24 !== 0)) return;
  // Kanzler pflegt das wichtigste Nachbarreich: das stärkste nicht feindliche, bei Verteidigern das gefährlichste
  let best: { id: string; v: number } | null = null;
  for (const other of Object.values(state.realms).sort((a, b) => compareIds(a.id, b.id))) {
    if (!other.alive || other.id === realm.id || atWar(state, realm.id, other.id) || !realmsBorder(state, realm.id, other.id)) continue;
    const v = strength(state, other.id) - getRelation(state, realm.id, other.id).opinion;
    if (!best || v > best.v) best = { id: other.id, v };
  }
  if (best && best.id !== realm.chancellorTask) issue(state, realm.id, { type: 'SET_CHANCELLOR_TASK', targetRealmId: best.id });
}

function wantedTreaties(state: GameState, realm: Realm, other: Realm): TreatyType[] {
  const want: TreatyType[] = [];
  const ratio = strength(state, other.id) / Math.max(1, strength(state, realm.id));
  const opinion = getRelation(state, realm.id, other.id).opinion;
  const border = realmsBorder(state, realm.id, other.id);
  if (border && ratio > 1.3 && realm.personality !== 'conqueror') want.push('non_aggression');
  if (realm.personality === 'merchant' || (realm.personality === 'diplomat' && border)) want.push('trade');
  if (opinion >= 25 && realm.personality !== 'conqueror' && allies(state, realm.id).length === 0) want.push('alliance');
  if (opinion >= 10 && realm.personality === 'diplomat') want.push('non_aggression');
  return want;
}

function manageTreaties(state: GameState, pc: Perception): void {
  const { realm } = pc;
  if (state.turn - memo(state, realm, 'treaty') < 6) return;
  remember(state, realm, 'treaty');
  const others = Object.values(state.realms).filter((o) => o.alive && o.id !== realm.id && !atWar(state, realm.id, o.id)).sort((a, b) => compareIds(a.id, b.id));
  for (const other of others) {
    for (const type of wantedTreaties(state, realm, other)) {
      if (treatyBlocker(state, realm.id, other.id, type)) continue;
      // Die KI bietet nur an, was voraussichtlich angenommen wird (der Spieler entscheidet selbst)
      if (!other.isPlayer && !evaluateTreaty(state, realm.id, other.id, type).accept) {
        state.aiMemory[`${realm.id}|treaty:${other.id}:${type}`] = state.turn;
        continue;
      }
      if (other.isPlayer && getRelation(state, realm.id, other.id).opinion < -10) continue;
      issue(state, realm.id, { type: 'PROPOSE_TREATY', targetRealmId: other.id, treaty: type });
      return; // höchstens ein Angebot je Halbjahr
    }
  }
  // Geschenk an einen wichtigen Nachbarn, wenn Gold übrig ist und die Beziehung knapp unter einer Schwelle liegt
  if (realm.resources.gold > 400 && pc.goldNet > 0 && realm.personality !== 'conqueror') {
    const target = others.find((o) => realmsBorder(state, realm.id, o.id) && getRelation(state, realm.id, o.id).opinion < 25 && !giftBlocker(state, realm.id, o.id)
      && state.turn - (state.aiMemory[`${realm.id}|gift:${o.id}`] ?? -999) >= 12);
    if (target) issue(state, realm.id, { type: 'SEND_GIFT', targetRealmId: target.id });
  }
  // Bündnisse mit verfeindeten Reichen werden gelöst
  for (const t of treatiesOf(state, realm.id)) {
    if (t.type === 'alliance' && getRelation(state, realm.id, partnerOf(t, realm.id)).opinion < -20) {
      issue(state, realm.id, { type: 'CANCEL_TREATY', treatyId: t.id });
      return;
    }
  }
}

// ---------- Dynastie ----------
const FOCUS: Record<AiPersonality, SkillId> = { conqueror: 'military', merchant: 'administration', defender: 'military', diplomat: 'diplomacy' };

function manageDynasty(state: GameState, realm: Realm): void {
  const ruler = state.characters[realm.rulerId];
  const court = Object.values(state.characters).filter((c) => c.alive && c.courtId === realm.id && c.dynastyId === ruler.dynastyId).sort((a, b) => compareIds(a.id, b.id));
  for (const c of court) {
    const age = ageOf(state, c);
    if (!c.education && age >= LIFE.educationStart && age < LIFE.adultAge) {
      const focus = c.id === ruler.id ? 'administration' : (court.filter((x) => x.education).length % 2 === 0 ? FOCUS[realm.personality] : 'learning');
      issue(state, realm.id, { type: 'SET_EDUCATION', characterId: c.id, focus });
    }
  }
  if (monthOf(state.turn) !== 3) return; // Heiratspolitik einmal im Jahr (April)
  for (const c of court) {
    if (marriageableMember(state, realm.id, c) !== null) continue;
    const cands = marriageCandidates(state, realm.id, c.id);
    const foreign = cands.filter((x) => x.courtId !== realm.id).map((x) => ({ x, chk: checkMarriage(state, realm.id, c.id, x.id) })).filter((o) => !o.chk.blocker && o.chk.accept);
    const pickOne = foreign[0]?.x ?? cands.find((x) => x.courtId === realm.id && !checkMarriage(state, realm.id, c.id, x.id).blocker);
    if (pickOne) issue(state, realm.id, { type: 'ARRANGE_MARRIAGE', characterId: c.id, spouseId: pickOne.id });
  }
}

export function runAi(state: GameState, realm: Realm): void {
  const pc = perceive(state, realm);
  manageDynasty(state, realm);
  manageEconomy(state, pc);
  manageTrade(state, pc);
  manageRecruitment(state, pc);
  manageCouncil(state, realm);
  manageTreaties(state, pc);
  manageDiplomacy(state, pc);
  manageArmies(state, pc);
}
