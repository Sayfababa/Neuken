// Rundenphasen 5–7 und 9 (Rekrutierung): Versorgung, Bewegung, Kämpfe, Belagerungen.
import { WALL_NAMES } from '../data/buildings';
import { fortLevelOf } from '../economy/production';
import { indexDistance } from '../core/hex';
import {
  addChronicle, addNotice, armySize, atWar, compareIds, newId,
} from '../core/queries';
import type { Army, GameState } from '../core/types';
import { BALANCE } from '../data/balance';
import { emptyUnits } from '../data/units';
import { allocateProvince } from '../economy/labor';
import { baseMorale, lossesByUnit, mergeInto, moveBudget, removeSoldiers } from '../military/army';
import { neutralSide, resolveBattle, sideOf } from '../military/combat';
import { canEnter, tileMoveCost } from '../military/pathfinding';
import { recordBattle, transferProvince } from '../military/war';
import { neighborIndices } from '../core/hex';
import { currentReign } from '../characters/succession';

const M = BALANCE.military;

function sortedArmies(state: GameState): Army[] {
  return Object.values(state.armies).sort((a, b) => compareIds(a.id, b.id));
}

export function isSupplied(state: GameState, army: Army): boolean {
  for (const p of Object.values(state.provinces)) {
    if (p.controllerId !== army.ownerId) continue;
    for (const t of p.tiles) if (indexDistance(state.world, t, army.tile) <= M.supplyRange) return true;
  }
  return false;
}

/** Phase 5: Versorgung, Abnutzung und Moralerholung. */
export function supplyPhase(state: GameState): void {
  for (const army of sortedArmies(state)) {
    if (isSupplied(state, army)) {
      army.morale = Math.min(baseMorale(army), army.morale + M.moraleRecovery);
    } else {
      const loss = Math.ceil((armySize(army) * M.attritionPerMille) / 1000);
      removeSoldiers(state, army, lossesByUnit(army, loss), true);
      army.morale = Math.max(0, army.morale - M.attritionMorale);
      addNotice(state, army.ownerId, `Eine Armee leidet unter Versorgungsmangel (−${loss} Mann).`, 'warning');
    }
    if (armySize(army) === 0) delete state.armies[army.id];
  }
}

function retreat(state: GameState, army: Army): void {
  army.path = [];
  army.movePoints = 0;
  const candidates = [army.lastTile, ...neighborIndices(state.world, army.tile)];
  for (const t of candidates) {
    if (t === army.tile || !canEnter(state, army.ownerId, t)) continue;
    const hostile = Object.values(state.armies).some((o) => o.tile === t && atWar(state, o.ownerId, army.ownerId));
    if (!hostile) { army.tile = t; return; }
  }
  // Kein Rückzugsweg: Die Armee wird aufgerieben.
  removeSoldiers(state, army, { ...army.units }, true);
}

function applyOutcome(state: GameState, attacker: Army, defender: Army | null, tile: number, provinceId: string | null): void {
  const fort = provinceId && state.provinces[provinceId].seatTile === tile && defender && state.provinces[provinceId].controllerId === defender.ownerId
    ? fortLevelOf(state, provinceId) : 0;
  const def = defender ? sideOf(state, defender, isSupplied(state, defender)) : neutralSide(state.provinces[provinceId!].neutralGarrison);
  const out = resolveBattle(state, tile, sideOf(state, attacker, isSupplied(state, attacker)), def, fort);
  removeSoldiers(state, attacker, out.attackerLosses, true);
  attacker.morale = out.attackerMorale;
  if (defender) {
    removeSoldiers(state, defender, out.defenderLosses, true);
    defender.morale = out.defenderMorale;
  } else {
    const p = state.provinces[provinceId!];
    const n = out.report.defenderLosses;
    p.neutralGarrison -= n;
    p.population = Math.max(0, p.population - n);
    if (!out.attackerWon) p.neutralGarrison = Math.max(0, p.neutralGarrison);
    else p.neutralGarrison = 0; // Das Aufgebot zerstreut sich nach der Niederlage
  }
  state.battles.push(out.report);
  if (state.battles.length > 60) state.battles.splice(0, state.battles.length - 60);
  state.statistics.battles++;
  const winner = out.report.winnerId;
  if (winner) { state.realms[winner].prestige += M.winPrestige; const rg = currentReign(state, winner); if (rg) rg.battlesWon++; }
  const loserRealm = out.attackerWon ? defender?.ownerId : attacker.ownerId;
  if (loserRealm) { state.realms[loserRealm].prestige = Math.max(0, state.realms[loserRealm].prestige - 1); const rg = currentReign(state, loserRealm); if (rg) rg.battlesLost++; }
  recordBattle(state, attacker.ownerId, defender?.ownerId ?? null, winner, out.report.attackerLosses, out.report.defenderLosses);
  const where = provinceId ? state.provinces[provinceId].name : 'im Grenzland';
  const text = `Schlacht bei ${where}: ${out.attackerWon ? 'Sieg' : 'Niederlage'} für ${state.realms[attacker.ownerId].name} (${out.report.attackerLosses} gegen ${out.report.defenderLosses} Gefallene).`;
  addNotice(state, attacker.ownerId, text, 'battle');
  if (defender) addNotice(state, defender.ownerId, text, 'battle');
  if (defender) addChronicle(state, text, [attacker.ownerId, defender.ownerId]);
  if (out.attackerWon) {
    if (defender && armySize(defender) > 0) retreat(state, defender);
  } else if (armySize(attacker) > 0) retreat(state, attacker);
  attacker.movePoints = 0;
  if (defender) defender.movePoints = 0;
  for (const a of [attacker, defender]) if (a && armySize(a) === 0) delete state.armies[a.id];
}

function resolveTile(state: GameState, tile: number, movers: Set<string>): void {
  for (let guard = 0; guard < 6; guard++) {
    const here = Object.values(state.armies).filter((a) => a.tile === tile).sort((a, b) => compareIds(a.id, b.id));
    let pair: [Army, Army] | null = null;
    for (const x of here) for (const y of here) if (!pair && x.ownerId < y.ownerId && atWar(state, x.ownerId, y.ownerId)) pair = [x, y];
    if (!pair) return;
    // Verteidiger: wer nicht gezogen ist; sonst der Kontrolleur des Feldes; sonst die kleinere ID.
    const pid = state.tiles[tile].provinceId;
    let [att, def] = pair;
    const ctrl = pid ? state.provinces[pid].controllerId : null;
    if (movers.has(def.id) && !movers.has(att.id)) [att, def] = [def, att];
    else if (movers.has(att.id) === movers.has(def.id) && ctrl === att.ownerId) [att, def] = [def, att];
    applyOutcome(state, att, def, tile, pid);
  }
}

function neutralClash(state: GameState, army: Army): void {
  const pid = state.tiles[army.tile].provinceId;
  if (!pid) return;
  const p = state.provinces[pid];
  if (p.ownerId !== null || p.seatTile !== army.tile || p.neutralGarrison <= 0) return;
  applyOutcome(state, army, null, army.tile, pid);
}

/** Phasen 6/7: gleichzeitige Bewegung in Teilschritten; Kämpfe nach jedem Teilschritt. */
export function movementPhase(state: GameState): void {
  for (const a of sortedArmies(state)) {
    const budget = moveBudget(a, state.turn);
    a.movePoints = a.path.length ? Math.min(a.movePoints + budget, budget + 5) : 0;
  }
  for (let step = 0; step < 16; step++) {
    const movers = new Set<string>();
    for (const a of sortedArmies(state)) {
      if (!state.armies[a.id] || a.path.length === 0) continue;
      const next = a.path[0];
      if (!canEnter(state, a.ownerId, next)) { a.path = []; a.movePoints = 0; addNotice(state, a.ownerId, 'Eine Armee hat ihren Marsch abgebrochen: Weg versperrt.', 'warning'); continue; }
      const cost = tileMoveCost(state, next)!;
      if (a.movePoints < cost) continue;
      a.lastTile = a.tile;
      a.tile = next;
      a.path.shift();
      a.movePoints -= cost;
      movers.add(a.id);
    }
    if (movers.size === 0) break;
    const tiles = [...new Set([...movers].map((id) => state.armies[id]?.tile).filter((t): t is number => t !== undefined))].sort((x, y) => x - y);
    for (const t of tiles) resolveTile(state, t, movers);
    for (const id of [...movers].sort(compareIds)) if (state.armies[id]) neutralClash(state, state.armies[id]);
  }
  // Armeen, die stehen bleiben, behalten keine Restpunkte
  for (const a of Object.values(state.armies)) if (a.path.length === 0) a.movePoints = 0;
}

/** Phase 7: Belagerung von Verwaltungssitzen. */
export function siegePhase(state: GameState): void {
  const sieged = new Set<string>();
  for (const army of sortedArmies(state)) {
    const pid = state.tiles[army.tile].provinceId;
    if (!pid || sieged.has(pid)) continue;
    const p = state.provinces[pid];
    if (p.seatTile !== army.tile || p.controllerId === army.ownerId) continue;
    const hostile = (p.controllerId === null && p.ownerId === null) || p.ownerId === army.ownerId || atWar(state, army.ownerId, p.controllerId);
    if (!hostile || p.neutralGarrison > 0) continue;
    const defenders = Object.values(state.armies).some((o) => o.tile === army.tile && o.ownerId !== army.ownerId);
    if (defenders) continue;
    sieged.add(pid);
    if (!p.siege || p.siege.realmId !== army.ownerId) p.siege = { realmId: army.ownerId, progress: 0 };
    p.siege.progress += 1;
    const needed = M.siegeMonths + (p.ownerId === army.ownerId ? 0 : fortLevelOf(state, pid));
    if (p.siege.progress < needed) continue;
    p.siege = null;
    // Bresche: eine gestürmte Stein- oder Festungsmauer verliert eine Stufe
    const wall = Object.values(state.buildings).find((b) => b.provinceId === pid && b.type === 'walls' && b.buildMonthsLeft === 0);
    if (wall && wall.level > 1) {
      wall.level -= 1;
      if (p.ownerId) addNotice(state, p.ownerId, `Die Mauern von ${p.name} wurden gebrochen (nur noch ${WALL_NAMES[wall.level]}).`, 'war');
    }
    const realm = state.realms[army.ownerId];
    if (p.ownerId === null) {
      transferProvince(state, pid, army.ownerId);
      p.integration = 0;
      realm.prestige += M.annexPrestige;
      state.statistics.annexations++;
      addChronicle(state, `${realm.name} nahm die herrenlose Provinz ${p.name} in Besitz.`, [realm.id]);
      addNotice(state, realm.id, `${p.name} gehört nun zu ${realm.name}.`, 'info');
    } else if (p.ownerId === army.ownerId) {
      p.controllerId = army.ownerId;
      addNotice(state, realm.id, `${p.name} wurde befreit.`, 'war');
    } else {
      const owner = state.realms[p.ownerId];
      p.controllerId = army.ownerId;
      addNotice(state, realm.id, `${p.name} ist von unseren Truppen besetzt.`, 'war');
      addNotice(state, owner.id, `${p.name} wurde von ${realm.name} besetzt!`, 'war');
      addChronicle(state, `${realm.name} besetzte ${p.name}, eine Provinz von ${owner.name}.`, [realm.id, owner.id]);
    }
    allocateProvince(state, p, p.ownerId ? state.realms[p.ownerId].laborMode : 'manual');
  }
  for (const p of Object.values(state.provinces)) {
    if (p.siege && !sieged.has(p.id)) p.siege = null;
  }
}

/** Phase 9 (Teil): Ausbildung abschließen; neue Truppen sammeln sich am Verwaltungssitz. */
export function recruitmentPhase(state: GameState): void {
  for (const r of Object.values(state.recruitments).sort((a, b) => compareIds(a.id, b.id))) {
    r.monthsLeft -= 1;
    if (r.monthsLeft > 0) continue;
    delete state.recruitments[r.id];
    const p = state.provinces[r.provinceId];
    const seat = p.seatTile;
    const host = Object.values(state.armies)
      .filter((a) => a.ownerId === r.realmId && a.tile === seat && a.path.length === 0)
      .sort((a, b) => compareIds(a.id, b.id))[0];
    const fresh: Army = {
      id: newId(state, 'a'), ownerId: r.realmId, tile: seat, units: emptyUnits(), levies: { [r.provinceId]: r.count },
      morale: 0, path: [], movePoints: 0, lastTile: seat,
    };
    fresh.units[r.unit] = r.count;
    fresh.morale = baseMorale(fresh);
    if (host) mergeInto(host, fresh);
    else state.armies[fresh.id] = fresh;
    addNotice(state, r.realmId, `In ${p.name} wurden ${r.count} Soldaten ausgebildet.`, 'info');
  }
}
