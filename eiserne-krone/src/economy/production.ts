// Reine Berechnung von Produktion, Steuern, Unterhalt und Verbrauch.
// Wird von der Rundenberechnung UND der Oberfläche genutzt (keine abweichenden UI-Formeln).
import { armySize, productiveProvinces, realmArmies, seasonOf, ownedProvinces } from '../core/queries';
import { effectiveSkill, governing, traitSum } from '../characters/family';
import { councilEffects } from '../politics/council';
import { tradeIncome } from '../politics/diplomacy';
import { RESOURCE_IDS, type Building, type GameState, type Province, type Resources } from '../core/types';
import { BALANCE, SEASON_PROFILES } from '../data/balance';
import { BUILDINGS } from '../data/buildings';
import { UNITS } from '../data/units';

export function zeroResources(): Resources {
  return { gold: 0, food: 0, wood: 0, stone: 0, iron: 0 };
}

export function stabilityFactor(stability: number): number {
  return Math.max(0.7, Math.min(1.1, 0.7 + stability / 250));
}

export function integrationFactor(p: Province): number {
  return 0.5 + 0.5 * (p.integration / 100);
}

export function requiredWorkers(b: Building): number {
  return BUILDINGS[b.type].workers * b.level;
}

export function workerFactor(b: Building): number {
  const req = requiredWorkers(b);
  return req <= 0 ? 1 : Math.min(1, b.workers / req);
}

export function terrainFactor(state: GameState, b: Building): number {
  const def = BUILDINGS[b.type];
  if (def.urban) return 1;
  const t = state.tiles[b.tile];
  return (def.terrain[t.terrain] ?? 0) + (t.river && def.riverBonus ? def.riverBonus : 0);
}

export interface BuildingYield { resource: keyof Resources | null; amount: number; factors: Record<string, number> }

export function buildingYield(state: GameState, b: Building, turn = state.turn): BuildingYield {
  const def = BUILDINGS[b.type];
  const realm = state.realms[b.realmId];
  const p = state.provinces[b.provinceId];
  const entries = Object.entries(def.output) as Array<[keyof Resources, number]>;
  const factors = {
    Stufe: b.level,
    Gelände: terrainFactor(state, b),
    Jahreszeit: SEASON_PROFILES[def.seasonProfile][seasonOf(turn)],
    Arbeitskräfte: workerFactor(b),
    Technologie: 1,
    Stabilität: stabilityFactor(realm.stability),
    Integration: integrationFactor(p),
  };
  if (entries.length === 0) return { resource: null, amount: 0, factors };
  const active = b.buildMonthsLeft === 0 || b.upgrading;
  const controlled = p.ownerId === b.realmId && p.controllerId === b.realmId;
  if (!active || !controlled) return { resource: entries[0][0], amount: 0, factors };
  const mod = factors.Gelände * factors.Jahreszeit * factors.Arbeitskräfte * factors.Technologie * factors.Stabilität * factors.Integration;
  const clamped = factors.Arbeitskräfte === 0 ? 0 : Math.max(BALANCE.economy.modifierMin, Math.min(BALANCE.economy.modifierMax, mod));
  const [res, base] = entries[0];
  return { resource: res, amount: Math.floor(base * b.level * clamped), factors };
}

export function realmBuildings(state: GameState, realmId: string): Building[] {
  return Object.values(state.buildings).filter((b) => b.realmId === realmId);
}

export function provinceBuildings(state: GameState, provinceId: string): Building[] {
  return Object.values(state.buildings).filter((b) => b.provinceId === provinceId);
}

export function hasActiveBuilding(state: GameState, provinceId: string, type: Building['type']): Building | undefined {
  return provinceBuildings(state, provinceId).find((b) => b.type === type && b.buildMonthsLeft === 0);
}

/** Wirksame Befestigung eines Verwaltungssitzes: Grundbefestigung (Hauptstadt) + fertige Mauerstufe. */
export function fortLevelOf(state: GameState, provinceId: string): number {
  const p = state.provinces[provinceId];
  const w = provinceBuildings(state, provinceId).find((b) => b.type === 'walls' && (b.buildMonthsLeft === 0 || b.upgrading));
  return p.fortLevel + (w ? w.level : 0);
}

export function adminFactor(state: GameState, realmId: string): number {
  const g = governing(state, state.realms[realmId]);
  const admin = effectiveSkill(g, 'administration');
  return (1 + Math.max(-0.1, Math.min(0.15, (admin - 5) * 0.02))) * (1 + traitSum(g, 'tax')) * (1 + councilEffects.tax(state, state.realms[realmId]));
}

export function provinceTax(state: GameState, p: Province, realmId: string): number {
  if (p.ownerId !== realmId || p.controllerId !== realmId) return 0;
  const realm = state.realms[realmId];
  const hall = hasActiveBuilding(state, p.id, 'town_hall');
  const hallBonus = hall ? BALANCE.economy.townHallTaxBonus * workerFactor(hall) : 0;
  const civilians = Math.max(0, p.population - p.drafted);
  return Math.floor(civilians * BALANCE.economy.taxPerPerson * stabilityFactor(realm.stability) * integrationFactor(p) * adminFactor(state, realmId) * (1 + hallBonus));
}

export function realmSoldiers(state: GameState, realmId: string): number {
  let n = 0;
  for (const a of realmArmies(state, realmId)) n += armySize(a);
  for (const r of Object.values(state.recruitments)) if (r.realmId === realmId) n += r.count;
  return n;
}

export function realmCivilians(state: GameState, realmId: string): number {
  let n = 0;
  for (const p of ownedProvinces(state, realmId)) if (p.controllerId === realmId) n += Math.max(0, p.population - p.drafted);
  return n;
}

export interface RealmBalance {
  production: Resources;
  taxes: number;
  /** Gold aus Handelsverträgen */
  trade: number;
  upkeep: { buildings: number; soldiers: number };
  consumption: { civilians: number; soldiers: number };
  net: Resources;
}

export function realmBalance(state: GameState, realmId: string, turn = state.turn): RealmBalance {
  const production = zeroResources();
  let buildingUpkeep = 0;
  for (const b of realmBuildings(state, realmId)) {
    const y = buildingYield(state, b, turn);
    if (y.resource) production[y.resource] += y.amount;
    if (b.buildMonthsLeft === 0 || b.upgrading) buildingUpkeep += BUILDINGS[b.type].upkeepGold * b.level;
  }
  let taxes = 0;
  for (const p of productiveProvinces(state, realmId)) taxes += provinceTax(state, p, realmId);
  let soldierUpkeep = 0;
  for (const a of realmArmies(state, realmId)) {
    for (const [u, n] of Object.entries(a.units) as Array<[keyof typeof UNITS, number]>) soldierUpkeep += n * BALANCE.economy.soldierUpkeepGold * UNITS[u].upkeepFactor;
  }
  soldierUpkeep = Math.ceil(soldierUpkeep);
  const civ = Math.ceil(realmCivilians(state, realmId) / BALANCE.population.civiliansPerFood);
  const sol = Math.ceil(realmSoldiers(state, realmId) / BALANCE.population.soldiersPerFood);
  const net = { ...production };
  const trade = tradeIncome(state, realmId);
  net.gold += taxes + trade - buildingUpkeep - soldierUpkeep;
  net.food -= civ + sol;
  return { production, taxes, trade, upkeep: { buildings: buildingUpkeep, soldiers: soldierUpkeep }, consumption: { civilians: civ, soldiers: sol }, net };
}

export interface BookingResult { shortage: Resources; lost: Resources }

/** Bucht einen Monat: Endbestand = Anfang + Produktion − Verbrauch − Verluste (Lagerlimit). */
export function bookMonth(state: GameState, realmId: string): BookingResult {
  const realm = state.realms[realmId];
  const bal = realmBalance(state, realmId);
  const shortage = zeroResources();
  const lost = zeroResources();
  for (const r of RESOURCE_IDS) {
    let v = realm.resources[r] + bal.production[r];
    if (r === 'gold') v += bal.taxes + bal.trade - bal.upkeep.buildings - bal.upkeep.soldiers;
    if (r === 'food') v -= bal.consumption.civilians + bal.consumption.soldiers;
    if (v < 0) { shortage[r] = -v; v = 0; }
    const limit = BALANCE.economy.storageLimit[r];
    if (v > limit) { lost[r] = v - limit; v = limit; }
    realm.resources[r] = Math.floor(v);
  }
  realm.foodShortage = shortage.food;
  realm.shortageMonths = shortage.food > 0 ? realm.shortageMonths + 1 : 0;
  return { shortage, lost };
}

/** Ertragsschätzung für einen geplanten Bau (Jahresmittel, volle Besetzung) – für Bauentscheidungen. */
export function estimateYield(state: GameState, realmId: string, provinceId: string, tile: number, type: Building['type']): { resource: keyof Resources | null; perMonth: number } {
  const def = BUILDINGS[type];
  const entries = Object.entries(def.output) as Array<[keyof Resources, number]>;
  if (!entries.length) return { resource: null, perMonth: 0 };
  const prof = SEASON_PROFILES[def.seasonProfile];
  const seasonAvg = (prof.spring * 3 + prof.summer * 3 + prof.autumn * 3 + prof.winter * 3) / 12;
  const b: Building = { id: 'tmp', type, realmId, provinceId, tile, level: 1, workers: def.workers, buildMonthsLeft: 0, upgrading: false, paid: zeroResources() };
  const mod = terrainFactor(state, b) * seasonAvg * stabilityFactor(state.realms[realmId].stability) * integrationFactor(state.provinces[provinceId]);
  const clamped = Math.max(BALANCE.economy.modifierMin, Math.min(BALANCE.economy.modifierMax, mod));
  return { resource: entries[0][0], perMonth: Math.floor(entries[0][1] * clamped) };
}
