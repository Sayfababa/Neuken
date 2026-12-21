// Einheitliches Command-System: Empfang → Validierung → atomare Ausführung → Ergebnis.
// Spieler und KI nutzen dieselben Commands und dieselbe Validierung.
import { BALANCE } from '../data/balance';
import { BUILDINGS } from '../data/buildings';
import { RECRUIT_LOT, RECRUIT_MAX, UNITS } from '../data/units';
import { allocateProvince, allocateRealm, civilianWorkforce, freeWorkers } from '../economy/labor';
import { hasActiveBuilding, provinceBuildings, requiredWorkers, workerFactor, zeroResources } from '../economy/production';
import { quote, type TradeGood, TRADE_GOODS } from '../economy/trade';
import { applyEventOption, offerPeaceToPlayer, offerTreatyToPlayer } from '../events/engine';
import { disbandArmy, mergeInto } from '../military/army';
import { findPath, canEnter } from '../military/pathfinding';
import { applyPeace, declareWar, evaluatePeace, hasClaimOn } from '../military/war';
import { appoint, councilBlocker } from '../politics/council';
import { cancelTreaty, evaluateTreaty, giftBlocker, sendGift, signTreaty, treatyBetween, treatyBlocker } from '../politics/diplomacy';
import { COUNCIL, roleTitle, TREATIES, WAR_GOALS } from '../data/politics';
import { addChronicle, armySize, atWar, getRelation, newId, realmWars, realmsBorder } from './queries';
import { RESOURCE_IDS, type BuildingType, type GameState, type LaborMode, type Resources, type SkillId, type UnitType, type CouncilRole, type TreatyType, type WarGoal } from './types';
import { ageOf, isAdult } from '../characters/family';
import { checkMarriage, performMarriage } from '../characters/marriage';
import { startAmbition } from '../characters/lifecycle';
import { LIFE, SKILL_NAMES } from '../data/dynasty';
import { ambitionById } from '../data/ambitions';
import { tileAllows } from '../world/generate';

export type CommandPayload =
  | { type: 'BUILD_STRUCTURE'; provinceId: string; tile: number; building: BuildingType }
  | { type: 'UPGRADE_STRUCTURE'; buildingId: string }
  | { type: 'CANCEL_CONSTRUCTION'; buildingId: string }
  | { type: 'ASSIGN_WORKERS'; buildingId: string; workers: number }
  | { type: 'SET_LABOR_MODE'; mode: LaborMode }
  | { type: 'RECRUIT_UNITS'; provinceId: string; unit: UnitType; count: number }
  | { type: 'MOVE_ARMY'; armyId: string; targetTile: number }
  | { type: 'MERGE_ARMIES'; armyId: string; intoArmyId: string }
  | { type: 'DISBAND_ARMY'; armyId: string }
  | { type: 'DECLARE_WAR'; targetRealmId: string; goal?: WarGoal }
  | { type: 'PROPOSE_PEACE'; warId: string; terms: 'white' | 'cede' }
  | { type: 'TRADE_RESOURCE'; resource: TradeGood; amount: number; direction: 'buy' | 'sell' }
  | { type: 'CHOOSE_EVENT_OPTION'; eventUid: string; optionIndex: number }
  | { type: 'ARRANGE_MARRIAGE'; characterId: string; spouseId: string }
  | { type: 'SET_EDUCATION'; characterId: string; focus: SkillId }
  | { type: 'CHOOSE_AMBITION'; ambitionId: string }
  | { type: 'APPOINT_COUNCILLOR'; role: CouncilRole; characterId: string | null }
  | { type: 'SET_CHANCELLOR_TASK'; targetRealmId: string | null }
  | { type: 'PROPOSE_TREATY'; targetRealmId: string; treaty: TreatyType }
  | { type: 'CANCEL_TREATY'; treatyId: string }
  | { type: 'SEND_GIFT'; targetRealmId: string };

export type Command = CommandPayload & { id: string; actorId: string; turn: number };
export interface CommandResult { ok: boolean; error?: string; info?: string; reasons?: string[] }

const fail = (error: string, reasons?: string[]): CommandResult => ({ ok: false, error, reasons });

export function canAfford(have: Resources, cost: Partial<Resources>): boolean {
  return RESOURCE_IDS.every((r) => have[r] >= (cost[r] ?? 0));
}

export function missingText(have: Resources, cost: Partial<Resources>): string {
  const names: Record<string, string> = { gold: 'Gold', food: 'Nahrung', wood: 'Holz', stone: 'Stein', iron: 'Eisen' };
  return RESOURCE_IDS.filter((r) => have[r] < (cost[r] ?? 0)).map((r) => `${(cost[r] ?? 0) - have[r]} ${names[r]}`).join(', ');
}

function pay(have: Resources, cost: Partial<Resources>): Resources {
  const paid = zeroResources();
  for (const r of RESOURCE_IDS) { const c = cost[r] ?? 0; have[r] -= c; paid[r] = c; }
  return paid;
}

export function upgradeCost(type: BuildingType, level: number): Partial<Resources> {
  const def = BUILDINGS[type];
  if (def.levelCosts?.[level - 1]) return { ...def.levelCosts[level - 1] };
  const out: Partial<Resources> = {};
  for (const r of RESOURCE_IDS) if (def.cost[r]) out[r] = Math.ceil(def.cost[r]! * Math.pow(def.upgradeCostFactor, level));
  return out;
}

export function recruitCost(unit: UnitType, count: number): Partial<Resources> {
  const out: Partial<Resources> = {};
  for (const r of RESOURCE_IDS) { const c = UNITS[unit].costPer10[r]; if (c) out[r] = Math.ceil((c * count) / 10); }
  return out;
}

/** Prüft einen Bauplatz; liefert eine verständliche Begründung, falls unzulässig. */
export function buildBlocker(state: GameState, realmId: string, provinceId: string, tile: number, type: BuildingType): string | null {
  const p = state.provinces[provinceId];
  if (!p) return 'Unbekannte Provinz.';
  if (p.ownerId !== realmId) return 'Die Provinz gehört nicht zu deinem Reich.';
  if (p.controllerId !== realmId) return 'Die Provinz ist feindlich besetzt.';
  if (!p.tiles.includes(tile)) return 'Das Feld liegt nicht in dieser Provinz.';
  const def = BUILDINGS[type];
  const here = provinceBuildings(state, provinceId);
  if (def.urban) {
    if (tile !== p.seatTile) return 'Nur am Verwaltungssitz der Provinz baubar.';
    if (here.some((b) => b.type === type)) return 'Dieses Gebäude existiert in der Provinz bereits.';
    return null;
  }
  if (tile === p.seatTile) return 'Der Verwaltungssitz ist städtischen Gebäuden vorbehalten.';
  if (here.some((b) => b.tile === tile)) return 'Auf diesem Feld steht bereits ein Gebäude.';
  if (!tileAllows(state.tiles[tile], type)) {
    if (def.requires === 'iron' && !state.tiles[tile].iron) return 'Kein Eisenvorkommen auf diesem Feld.';
    if (def.requires === 'coast' && !state.tiles[tile].coast) return 'Nur an Küsten oder Seeufern möglich.';
    return 'Das Gelände eignet sich nicht für dieses Gebäude.';
  }
  return null;
}

export function recruitBlocker(state: GameState, realmId: string, provinceId: string, unit: UnitType, count: number): string | null {
  const p = state.provinces[provinceId];
  if (!p || p.ownerId !== realmId || p.controllerId !== realmId) return 'Nur in eigenen, nicht besetzten Provinzen.';
  if (!Number.isInteger(count) || count < RECRUIT_LOT || count > RECRUIT_MAX || count % RECRUIT_LOT !== 0) return `Rekrutierung in Gruppen zu ${RECRUIT_LOT} (max. ${RECRUIT_MAX}).`;
  if (p.integration < 50) return 'Die Provinz ist noch nicht ausreichend integriert (mind. 50 %).';
  if (UNITS[unit].needsBarracks) {
    const k = hasActiveBuilding(state, provinceId, 'barracks');
    if (!k) return 'Benötigt eine fertige Kaserne in dieser Provinz.';
    if (workerFactor(k) < 0.5) return 'Die Kaserne ist unterbesetzt (mind. 50 % Ausbilder).';
  }
  if (civilianWorkforce(p) < count) return `Nicht genug erwerbsfähige Bevölkerung (${civilianWorkforce(p)} verfügbar).`;
  const cost = recruitCost(unit, count);
  if (!canAfford(state.realms[realmId].resources, cost)) return `Es fehlen: ${missingText(state.realms[realmId].resources, cost)}.`;
  return null;
}

export function warBlocker(state: GameState, realmId: string, targetId: string, goal: WarGoal = 'border_conquest'): string | null {
  const t = state.realms[targetId];
  if (!t || !t.alive || targetId === realmId) return 'Ungültiges Ziel.';
  if (atWar(state, realmId, targetId)) return 'Ihr befindet euch bereits im Krieg.';
  if (!WAR_GOALS[goal]?.declarable) return 'Dieses Kriegsziel kann nicht erklärt werden.';
  if (treatyBetween(state, realmId, targetId, 'alliance')) return 'Ihr seid verbündet – kündigt zuerst das Bündnis.';
  if (treatyBetween(state, realmId, targetId, 'non_aggression')) return 'Ein Nichtangriffspakt besteht – kündigt ihn zuerst.';
  if (goal === 'reconquest' && !hasClaimOn(state, realmId, targetId)) return 'Kein Anspruch auf Provinzen dieses Reiches.';
  if (!realmsBorder(state, realmId, targetId)) return 'Kein Kriegsgrund: Die Reiche haben keine gemeinsame Grenze.';
  const rel = getRelation(state, realmId, targetId);
  if (rel.truceUntil > state.turn) return `Waffenstillstand bis Monat ${rel.truceUntil - state.turn} von jetzt.`;
  if (realmWars(state, realmId).length >= 2) return 'Höchstens zwei Kriege gleichzeitig.';
  return null;
}

function execute(state: GameState, c: Command): CommandResult {
  const realm = state.realms[c.actorId];
  switch (c.type) {
    case 'BUILD_STRUCTURE': {
      if (!BUILDINGS[c.building]) return fail('Unbekanntes Gebäude.');
      const block = buildBlocker(state, c.actorId, c.provinceId, c.tile, c.building);
      if (block) return fail(block);
      const def = BUILDINGS[c.building];
      if (!canAfford(realm.resources, def.cost)) return fail(`Es fehlen: ${missingText(realm.resources, def.cost)}.`);
      const id = newId(state, 'b');
      state.buildings[id] = {
        id, type: c.building, realmId: c.actorId, provinceId: c.provinceId, tile: c.tile, level: 1, workers: 0,
        buildMonthsLeft: def.buildMonths, upgrading: false, paid: pay(realm.resources, def.cost),
      };
      return { ok: true, info: `${def.name} in Auftrag gegeben (${def.buildMonths} Monate).` };
    }
    case 'UPGRADE_STRUCTURE': {
      const b = state.buildings[c.buildingId];
      if (!b || b.realmId !== c.actorId) return fail('Gebäude nicht gefunden.');
      const def = BUILDINGS[b.type];
      if (b.buildMonthsLeft > 0) return fail('Das Gebäude ist noch im Bau.');
      if (b.level >= def.maxLevel) return fail('Höchste Ausbaustufe erreicht.');
      if (state.provinces[b.provinceId].controllerId !== c.actorId) return fail('Die Provinz ist feindlich besetzt.');
      const cost = upgradeCost(b.type, b.level);
      if (!canAfford(realm.resources, cost)) return fail(`Es fehlen: ${missingText(realm.resources, cost)}.`);
      b.paid = pay(realm.resources, cost);
      b.buildMonthsLeft = def.buildMonths + (b.type === 'walls' ? b.level : 0); // Steinmauern brauchen länger
      b.upgrading = true;
      return { ok: true, info: `Ausbau auf Stufe ${b.level + 1} begonnen.` };
    }
    case 'CANCEL_CONSTRUCTION': {
      const b = state.buildings[c.buildingId];
      if (!b || b.realmId !== c.actorId || b.buildMonthsLeft === 0) return fail('Kein laufender Bauauftrag.');
      for (const r of RESOURCE_IDS) realm.resources[r] += Math.floor(b.paid[r] * 0.75);
      if (b.upgrading) { b.upgrading = false; b.buildMonthsLeft = 0; b.paid = zeroResources(); }
      else delete state.buildings[b.id];
      allocateProvince(state, state.provinces[b.provinceId], realm.laborMode);
      return { ok: true, info: 'Bauauftrag abgebrochen, 75 % der Kosten erstattet.' };
    }
    case 'ASSIGN_WORKERS': {
      const b = state.buildings[c.buildingId];
      if (!b || b.realmId !== c.actorId) return fail('Gebäude nicht gefunden.');
      if (b.buildMonthsLeft > 0 && !b.upgrading) return fail('Gebäude im Bau benötigen noch keine Arbeiter.');
      if (!Number.isInteger(c.workers) || c.workers < 0) return fail('Ungültige Anzahl.');
      const p = state.provinces[b.provinceId];
      const max = Math.min(requiredWorkers(b), b.workers + freeWorkers(state, p));
      if (c.workers > max) return fail(`Höchstens ${max} Arbeitskräfte möglich.`);
      realm.laborMode = 'manual';
      b.workers = c.workers;
      return { ok: true, info: 'Arbeitskräfte zugewiesen (manuelle Verteilung aktiv).' };
    }
    case 'SET_LABOR_MODE': {
      if (!['balanced', 'food', 'manual'].includes(c.mode)) return fail('Unbekannter Modus.');
      realm.laborMode = c.mode;
      allocateRealm(state, c.actorId);
      return { ok: true };
    }
    case 'RECRUIT_UNITS': {
      if (!UNITS[c.unit]) return fail('Unbekannte Einheit.');
      const block = recruitBlocker(state, c.actorId, c.provinceId, c.unit, c.count);
      if (block) return fail(block);
      pay(realm.resources, recruitCost(c.unit, c.count));
      const p = state.provinces[c.provinceId];
      p.drafted += c.count; // Soldaten werden der zivilen Wirtschaft sofort entzogen
      const id = newId(state, 'q');
      state.recruitments[id] = { id, realmId: c.actorId, provinceId: c.provinceId, unit: c.unit, count: c.count, monthsLeft: UNITS[c.unit].trainMonths };
      allocateProvince(state, p, realm.laborMode);
      return { ok: true, info: `${c.count} ${UNITS[c.unit].plural} in Ausbildung (${UNITS[c.unit].trainMonths} Monat(e)).` };
    }
    case 'MOVE_ARMY': {
      const a = state.armies[c.armyId];
      if (!a || a.ownerId !== c.actorId) return fail('Armee nicht gefunden.');
      if (c.targetTile < 0 || c.targetTile >= state.tiles.length) return fail('Ungültiges Ziel.');
      if (c.targetTile === a.tile) { a.path = []; return { ok: true, info: 'Die Armee hält ihre Stellung.' }; }
      if (!canEnter(state, c.actorId, c.targetTile)) return fail('Das Ziel ist nicht erreichbar (Wasser, Hochgebirge oder fremdes Gebiet ohne Krieg).');
      const path = findPath(state, c.actorId, a.tile, c.targetTile);
      if (!path) return fail('Kein gangbarer Weg zum Ziel.');
      a.path = path;
      return { ok: true, info: 'Marschbefehl erteilt.' };
    }
    case 'MERGE_ARMIES': {
      const a = state.armies[c.armyId];
      const b = state.armies[c.intoArmyId];
      if (!a || !b || a.ownerId !== c.actorId || b.ownerId !== c.actorId || a.id === b.id) return fail('Armeen nicht gefunden.');
      if (a.tile !== b.tile) return fail('Die Armeen müssen auf demselben Feld stehen.');
      mergeInto(b, a);
      delete state.armies[a.id];
      return { ok: true, info: 'Armeen zusammengeführt.' };
    }
    case 'DISBAND_ARMY': {
      const a = state.armies[c.armyId];
      if (!a || a.ownerId !== c.actorId) return fail('Armee nicht gefunden.');
      const pid = state.tiles[a.tile].provinceId;
      if (!pid || state.provinces[pid].controllerId !== c.actorId) return fail('Demobilisierung nur auf eigenem, kontrolliertem Gebiet.');
      const n = armySize(a);
      disbandArmy(state, a);
      allocateRealm(state, c.actorId);
      return { ok: true, info: `${n} Soldaten kehren in ihre Heimatprovinzen zurück.` };
    }
    case 'DECLARE_WAR': {
      const goal = c.goal ?? 'border_conquest';
      const block = warBlocker(state, c.actorId, c.targetRealmId, goal);
      if (block) return fail(block);
      declareWar(state, c.actorId, c.targetRealmId, goal);
      return { ok: true, info: 'Der Krieg ist erklärt.' };
    }
    case 'PROPOSE_PEACE': {
      const w = state.wars[c.warId];
      if (!w || (w.attackerId !== c.actorId && w.defenderId !== c.actorId)) return fail('Krieg nicht gefunden.');
      const target = w.attackerId === c.actorId ? w.defenderId : w.attackerId;
      if (state.realms[target].isPlayer) {
        // Angebote an den Spieler werden zur Entscheidung vorgelegt.
        return offerPeaceToPlayer(state, c.actorId, w.id, c.terms)
          ? { ok: true, info: 'Das Angebot wurde übermittelt.' } : fail('Ein Angebot liegt bereits vor.');
      }
      const ev = evaluatePeace(state, w, c.actorId, c.terms);
      if (!ev.accept) return fail('Das Angebot wurde abgelehnt.', ev.reasons);
      applyPeace(state, w, c.actorId, c.terms);
      return { ok: true, info: 'Das Angebot wurde angenommen.', reasons: ev.reasons };
    }
    case 'TRADE_RESOURCE': {
      if (!TRADE_GOODS.includes(c.resource)) return fail('Diese Ware wird nicht gehandelt.');
      if (!Number.isInteger(c.amount) || c.amount <= 0 || c.amount > BALANCE.trade.maxLot) return fail(`Menge 1–${BALANCE.trade.maxLot}.`);
      const q = quote(state, c.actorId, c.resource, c.amount, c.direction);
      if (c.direction === 'buy') {
        if (realm.resources.gold < q.total) return fail(`Zu wenig Gold (benötigt ${q.total}).`);
        if (realm.resources[c.resource] + c.amount > BALANCE.economy.storageLimit[c.resource]) return fail('Das Lager ist dafür zu klein.');
        realm.resources.gold -= q.total;
        realm.resources[c.resource] += c.amount;
      } else {
        if (realm.resources[c.resource] < c.amount) return fail('Nicht genug Vorrat.');
        realm.resources[c.resource] -= c.amount;
        realm.resources.gold += q.total;
      }
      state.market[c.resource] = q.factorAfter;
      return { ok: true, info: `${c.direction === 'buy' ? 'Gekauft' : 'Verkauft'}: ${c.amount} für ${q.total} Gold.` };
    }
    case 'CHOOSE_EVENT_OPTION':
      return applyEventOption(state, c.actorId, c.eventUid, c.optionIndex);
    case 'ARRANGE_MARRIAGE': {
      const chk = checkMarriage(state, c.actorId, c.characterId, c.spouseId);
      if (chk.blocker) return fail(chk.blocker, chk.reasons.length ? chk.reasons : undefined);
      if (!chk.accept) return fail('Der fremde Hof lehnt die Verbindung ab.', chk.reasons);
      performMarriage(state, c.actorId, c.characterId, c.spouseId, chk.foreign);
      const a = state.characters[c.characterId];
      const b = state.characters[c.spouseId];
      addChronicle(state, `${a.firstName} (${state.dynasties[a.dynastyId].name}) heiratete ${b.firstName} (${state.dynasties[b.dynastyId].name}).`, chk.foreign ? [c.actorId, chk.foreign] : [c.actorId]);
      return { ok: true, info: `Die Hochzeit von ${a.firstName} und ${b.firstName} wurde gefeiert.`, reasons: chk.foreign ? chk.reasons : undefined };
    }
    case 'SET_EDUCATION': {
      const ch = state.characters[c.characterId];
      if (!ch || !ch.alive || ch.courtId !== c.actorId || ch.dynastyId !== state.characters[realm.rulerId].dynastyId) return fail('Nur Kinder des eigenen Hauses an Eurem Hof.');
      const age = ageOf(state, ch);
      if (age < LIFE.educationStart || age >= LIFE.adultAge) return fail(`Erziehung ist zwischen ${LIFE.educationStart} und ${LIFE.adultAge - 1} Jahren möglich.`);
      if (!SKILL_NAMES[c.focus]) return fail('Unbekannter Schwerpunkt.');
      ch.education = c.focus;
      return { ok: true, info: `${ch.firstName} wird nun in ${SKILL_NAMES[c.focus]} unterwiesen.` };
    }
    case 'CHOOSE_AMBITION': {
      const ruler = state.characters[realm.rulerId];
      if (!ambitionById(c.ambitionId)) return fail('Unbekannte Ambition.');
      if (!isAdult(state, ruler)) return fail('Ein minderjähriger Herrscher verfolgt noch keine Ambitionen.');
      if (ruler.reigns.some((r) => r.ambitionsDone.includes(c.ambitionId))) return fail('Diese Ambition wurde bereits erfüllt.');
      if (ruler.ambition?.id === c.ambitionId) return fail('Diese Ambition wird bereits verfolgt.');
      if (ruler.ambition) realm.prestige = Math.max(0, realm.prestige - 5);
      startAmbition(state, realm, c.ambitionId);
      return { ok: true, info: `Neue Ambition: ${ambitionById(c.ambitionId)!.name}.` };
    }
    case 'APPOINT_COUNCILLOR': {
      if (!COUNCIL[c.role]) return fail('Unbekanntes Amt.');
      if (c.characterId === null) {
        if (!realm.council[c.role]) return fail('Das Amt ist bereits unbesetzt.');
        appoint(state, realm, c.role, null);
        if (c.role === 'chancellor') realm.chancellorTask = null;
        return { ok: true, info: `Das Amt ${COUNCIL[c.role].name} ist nun unbesetzt.` };
      }
      const block = councilBlocker(state, realm, c.role, state.characters[c.characterId]);
      if (block) return fail(block);
      appoint(state, realm, c.role, c.characterId);
      const ch = state.characters[c.characterId];
      return { ok: true, info: `${ch.firstName} ist nun ${roleTitle(c.role, ch.gender)}.` };
    }
    case 'SET_CHANCELLOR_TASK': {
      if (c.targetRealmId === null) { realm.chancellorTask = null; return { ok: true, info: 'Der Kanzler kehrt an den Hof zurück.' }; }
      const t = state.realms[c.targetRealmId];
      if (!t || !t.alive || t.id === c.actorId) return fail('Ungültiges Reich.');
      if (!realm.council.chancellor) return fail('Ernennt zuerst einen Kanzler.');
      realm.chancellorTask = t.id;
      return { ok: true, info: `Der Kanzler pflegt nun die Beziehungen zu ${t.name}.` };
    }
    case 'PROPOSE_TREATY': {
      const block = treatyBlocker(state, c.actorId, c.targetRealmId, c.treaty);
      if (block) return fail(block);
      if (state.realms[c.targetRealmId].isPlayer) {
        return offerTreatyToPlayer(state, c.actorId, c.treaty)
          ? { ok: true, info: 'Das Angebot wurde übermittelt.' } : fail('Ein Angebot liegt bereits vor.');
      }
      const ev = evaluateTreaty(state, c.actorId, c.targetRealmId, c.treaty);
      if (!ev.accept) {
        state.aiMemory[`${c.actorId}|treaty:${c.targetRealmId}:${c.treaty}`] = state.turn;
        return fail(`${state.realms[c.targetRealmId].name} lehnt den ${TREATIES[c.treaty].name} ab.`, ev.reasons);
      }
      signTreaty(state, c.actorId, c.targetRealmId, c.treaty);
      return { ok: true, info: `${TREATIES[c.treaty].name} geschlossen.`, reasons: ev.reasons };
    }
    case 'CANCEL_TREATY': {
      const t = state.treaties[c.treatyId];
      if (!t || (t.a !== c.actorId && t.b !== c.actorId)) return fail('Vertrag nicht gefunden.');
      cancelTreaty(state, t, c.actorId);
      return { ok: true, info: `Der ${TREATIES[t.type].name} ist gekündigt.` };
    }
    case 'SEND_GIFT': {
      const block = giftBlocker(state, c.actorId, c.targetRealmId);
      if (block) return fail(block);
      const gain = sendGift(state, c.actorId, c.targetRealmId);
      return { ok: true, info: `Das Geschenk wurde überbracht (Beziehung +${gain}).` };
    }
    default:
      return fail('Unbekannter Befehl.');
  }
}

/**
 * Command-IDs dienen nur der Erkennung von Doppelausführungen. Sie werden bewusst NICHT im GameState
 * gespeichert, damit der Zustand vollständig deterministisch und frei von Sitzungsdaten bleibt.
 */
let commandSeq = 0;
const executed = new WeakMap<GameState, Set<string>>();

export function makeCommand(state: GameState, actorId: string, payload: CommandPayload): Command {
  commandSeq += 1;
  return { ...payload, id: `${actorId}-${state.turn}-${commandSeq}`, actorId, turn: state.turn };
}

export function dispatch(state: GameState, c: Command): CommandResult {
  let seen = executed.get(state);
  if (!seen) { seen = new Set(); executed.set(state, seen); }
  if (seen.has(c.id)) return fail('Befehl wurde bereits ausgeführt.');
  if (c.turn !== state.turn) return fail('Der Befehl gehört zu einer anderen Runde.');
  const realm = state.realms[c.actorId];
  if (!realm || !realm.alive) return fail('Unbekannter oder untergegangener Akteur.');
  if (state.victory.defeated && realm.isPlayer) return fail('Das Spiel ist beendet.');
  const res = execute(state, c);
  if (res.ok) seen.add(c.id);
  return res;
}

export function issue(state: GameState, actorId: string, payload: CommandPayload): CommandResult {
  return dispatch(state, makeCommand(state, actorId, payload));
}

