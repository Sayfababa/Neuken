// Datengetriebenes Kampfsystem: Aufstellung → Fernkampf → Nahkampf (max. 3) → Moralprüfung → Ergebnis.
import { rand } from '../core/rng';
import { newId } from '../core/queries';
import { effectiveSkill, governing, traitSum } from '../characters/family';
import { councilEffects } from '../politics/council';
import type { Army, BattleReport, GameState, UnitType } from '../core/types';
import { BALANCE } from '../data/balance';
import { TERRAIN } from '../data/terrain';
import { CAVALRY_OPEN_FIELD, CAVALRY_ROUGH, UNITS, UNIT_ORDER, emptyUnits } from '../data/units';
import { lossesByUnit } from './army';

export interface Side {
  realmId: string | null;
  units: Record<UnitType, number>;
  morale: number;
  supplied: boolean;
  command: number;
}

const M = BALANCE.military;

export function commandFactor(state: GameState, realmId: string | null): number {
  if (!realmId) return 1;
  const g = governing(state, state.realms[realmId]);
  const mil = effectiveSkill(g, 'military');
  return Math.max(0.85, Math.min(M.commandMax + 0.1, 1 + (mil - 5) * M.commandPerPoint + traitSum(g, 'command') + councilEffects.command(state, state.realms[realmId])));
}

function total(u: Record<UnitType, number>): number {
  return u.militia + u.spearmen + u.archers + u.light_cavalry;
}

function avgDefense(u: Record<UnitType, number>): number {
  const n = total(u);
  if (n === 0) return 1;
  let d = 0;
  for (const k of UNIT_ORDER) d += u[k] * UNITS[k].defense;
  return d / n;
}

function meleePower(own: Record<UnitType, number>, enemy: Record<UnitType, number>, openField: boolean): number {
  const enemyCav = total(enemy) > 0 ? enemy.light_cavalry / total(enemy) : 0;
  let p = 0;
  for (const k of UNIT_ORDER) {
    const def = UNITS[k];
    let a = def.attack * (1 + def.antiCavalry * enemyCav);
    if (def.cavalry) a *= openField ? CAVALRY_OPEN_FIELD : CAVALRY_ROUGH;
    p += own[k] * a;
  }
  return p;
}

function rangedPower(own: Record<UnitType, number>): number {
  let p = 0;
  for (const k of UNIT_ORDER) p += own[k] * UNITS[k].ranged;
  return p;
}

export interface BattleOutcome {
  report: BattleReport;
  attackerLosses: Record<UnitType, number>;
  defenderLosses: Record<UnitType, number>;
  attackerWon: boolean;
  attackerMorale: number;
  defenderMorale: number;
}

/**
 * Berechnet eine Schlacht ohne den Zustand zu verändern (außer dem Kampf-Zufallsstrom).
 * Gleichstand nach der letzten Phase: Der Verteidiger hält das Feld.
 */
export function resolveBattle(state: GameState, tile: number, att: Side, def: Side, fortLevel: number): BattleOutcome {
  const terrain = TERRAIN[state.tiles[tile].terrain];
  const factors: string[] = [];
  const a = { ...att.units };
  const d = { ...def.units };
  const aStart = total(a);
  const dStart = total(d);
  let aMor = att.morale;
  let dMor = def.morale;
  const defBonus = terrain.defense * (1 + 0.2 * fortLevel);
  if (terrain.defense > 1) factors.push(`Gelände ${terrain.name}: Verteidiger +${Math.round((terrain.defense - 1) * 100)} %`);
  if (fortLevel > 0) factors.push(`Befestigung Stufe ${fortLevel}: Verteidiger +${fortLevel * 20} %`);
  const hasCav = (u: Record<UnitType, number>) => u.light_cavalry > 0;
  if (hasCav(a) || hasCav(d)) factors.push(terrain.openField ? 'Offenes Gelände begünstigt Kavallerie' : 'Unwegsames Gelände behindert Kavallerie');
  if ((hasCav(d) && a.spearmen > 0) || (hasCav(a) && d.spearmen > 0)) factors.push('Speerträger kontern Kavallerie');
  if (!att.supplied) factors.push('Angreifer schlecht versorgt (−20 %)');
  if (!def.supplied) factors.push('Verteidiger schlecht versorgt (−20 %)');
  if (att.command !== 1) factors.push(`Feldherr Angreifer: ${att.command > 1 ? '+' : ''}${Math.round((att.command - 1) * 100)} %`);
  if (def.command !== 1) factors.push(`Feldherr Verteidiger: ${def.command > 1 ? '+' : ''}${Math.round((def.command - 1) * 100)} %`);
  const aLoss = emptyUnits();
  const dLoss = emptyUnits();
  let phases = 0;
  let routed: 'att' | 'def' | null = null;
  for (let phase = 0; phase < M.maxPhases && !routed; phase++) {
    phases++;
    if (total(a) === 0 || total(d) === 0) break;
    const ranged = phase === 0;
    const rnd = () => 1 - M.randomSpread + 2 * M.randomSpread * rand(state.rng, 'combat');
    const mod = (s: Side, mor: number) => (0.5 + 0.5 * mor) * (s.supplied ? 1 : 0.8) * s.command;
    const aPow = (ranged ? rangedPower(a) * M.rangedRate : meleePower(a, d, terrain.openField) * M.casualtyRate) * mod(att, aMor) * rnd();
    const dPow = (ranged ? rangedPower(d) * M.rangedRate * 1.1 : meleePower(d, a, terrain.openField) * M.casualtyRate) * mod(def, dMor) * rnd();
    const toDef = Math.min(total(d), Math.round(aPow / avgDefense(d) / defBonus));
    const toAtt = Math.min(total(a), Math.round(dPow / avgDefense(a)));
    const dl = lossesByUnit({ units: d } as Army, toDef);
    const al = lossesByUnit({ units: a } as Army, toAtt);
    for (const k of UNIT_ORDER) { d[k] -= dl[k]; dLoss[k] += dl[k]; a[k] -= al[k]; aLoss[k] += al[k]; }
    aMor = Math.max(0, aMor - (toAtt / Math.max(1, aStart)) * M.moraleLossFactor);
    dMor = Math.max(0, dMor - (toDef / Math.max(1, dStart)) * M.moraleLossFactor);
    const aBroken = aMor < M.retreatMorale || total(a) === 0;
    const dBroken = dMor < M.retreatMorale || total(d) === 0;
    if (aBroken && dBroken) routed = total(a) === 0 || aMor <= dMor ? 'att' : 'def';
    else if (aBroken) routed = 'att';
    else if (dBroken) routed = 'def';
  }
  let attackerWon: boolean;
  if (routed) attackerWon = routed === 'def';
  else {
    const aRatio = total(a) / Math.max(1, aStart);
    const dRatio = total(d) / Math.max(1, dStart);
    attackerWon = aRatio > dRatio; // Gleichstand → Verteidiger
    factors.push('Keine Seite brach ein: Entscheidung nach verbliebener Stärke');
  }
  if (routed) factors.push(`${routed === 'att' ? 'Angreifer' : 'Verteidiger'} verlor die Moral und zog sich zurück`);
  const report: BattleReport = {
    id: newId(state, 's'), turn: state.turn, tile,
    attackerId: att.realmId ?? '', defenderId: def.realmId,
    winnerId: attackerWon ? att.realmId : def.realmId,
    attackerStart: aStart, defenderStart: dStart,
    attackerLosses: total(aLoss), defenderLosses: total(dLoss), phases, factors,
  };
  return { report, attackerLosses: aLoss, defenderLosses: dLoss, attackerWon, attackerMorale: aMor, defenderMorale: dMor };
}

export function sideOf(state: GameState, army: Army, supplied: boolean): Side {
  return { realmId: army.ownerId, units: { ...army.units }, morale: army.morale, supplied, command: commandFactor(state, army.ownerId) };
}

export function neutralSide(garrison: number): Side {
  const u = emptyUnits();
  u.militia = garrison;
  return { realmId: null, units: u, morale: 0.55, supplied: true, command: 1 };
}

