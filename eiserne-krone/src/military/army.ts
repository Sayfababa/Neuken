// Armee-Hilfsfunktionen: Verluste buchen, Zusammenlegen, Bewegungsbudget, Moral.
import { armySize, compareIds, seasonOf } from '../core/queries';
import type { Army, GameState, UnitType } from '../core/types';
import { UNITS, UNIT_ORDER } from '../data/units';

/** Verteilt `total` proportional auf Gewichte (größte Reste, deterministisch). */
export function distribute(total: number, weights: Array<[string, number]>): Record<string, number> {
  const sum = weights.reduce((s, [, w]) => s + w, 0);
  const out: Record<string, number> = {};
  if (sum <= 0 || total <= 0) { for (const [k] of weights) out[k] = 0; return out; }
  const t = Math.min(total, sum);
  let given = 0;
  const rems: Array<[string, number]> = [];
  for (const [k, w] of weights) {
    const exact = (t * w) / sum;
    out[k] = Math.min(w, Math.floor(exact));
    given += out[k];
    rems.push([k, exact - out[k]]);
  }
  rems.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  for (let i = 0; given < t && i < rems.length * 2; i++) {
    const k = rems[i % rems.length][0];
    const cap = weights.find(([kk]) => kk === k)![1];
    if (out[k] < cap) { out[k]++; given++; }
  }
  return out;
}

/** Entfernt Soldaten: Einheiten, Herkunftsprovinzen (eingezogen) und – bei Tod – Bevölkerung. */
export function removeSoldiers(state: GameState, army: Army, byUnit: Partial<Record<UnitType, number>>, died: boolean): number {
  let total = 0;
  for (const u of UNIT_ORDER) {
    const n = Math.min(army.units[u], Math.max(0, byUnit[u] ?? 0));
    army.units[u] -= n;
    total += n;
  }
  const share = distribute(total, Object.entries(army.levies).sort((a, b) => compareIds(a[0], b[0])));
  for (const [pid, n] of Object.entries(share)) {
    army.levies[pid] -= n;
    if (army.levies[pid] <= 0) delete army.levies[pid];
    const p = state.provinces[pid];
    p.drafted = Math.max(0, p.drafted - n);
    if (died) p.population = Math.max(0, p.population - n);
  }
  return total;
}

export function lossesByUnit(army: Army, total: number): Record<UnitType, number> {
  const d = distribute(total, UNIT_ORDER.map((u) => [u, army.units[u]] as [string, number]));
  return { militia: d.militia ?? 0, spearmen: d.spearmen ?? 0, archers: d.archers ?? 0, light_cavalry: d.light_cavalry ?? 0 };
}

/** Demobilisierung: Überlebende kehren in die zivile Wirtschaft ihrer Provinz zurück. */
export function disbandArmy(state: GameState, army: Army): void {
  for (const [pid, n] of Object.entries(army.levies)) {
    state.provinces[pid].drafted = Math.max(0, state.provinces[pid].drafted - n);
  }
  delete state.armies[army.id];
}

export function mergeInto(target: Army, source: Army): void {
  const a = armySize(target);
  const b = armySize(source);
  for (const u of UNIT_ORDER) target.units[u] += source.units[u];
  for (const [pid, n] of Object.entries(source.levies)) target.levies[pid] = (target.levies[pid] ?? 0) + n;
  target.morale = a + b > 0 ? (target.morale * a + source.morale * b) / (a + b) : target.morale;
}

export function baseMorale(army: Army): number {
  const total = armySize(army);
  if (total === 0) return 0.5;
  let m = 0;
  for (const u of UNIT_ORDER) m += army.units[u] * UNITS[u].morale;
  return m / total;
}

export function moveBudget(army: Army, turn: number): number {
  let mp = Infinity;
  for (const u of UNIT_ORDER) if (army.units[u] > 0) mp = Math.min(mp, UNITS[u].movePoints);
  if (!isFinite(mp)) mp = 6;
  return seasonOf(turn) === 'winter' ? Math.floor(mp * 0.67) : mp;
}

export function armyLabel(army: Army): string {
  const parts: string[] = [];
  for (const u of UNIT_ORDER) if (army.units[u] > 0) parts.push(`${army.units[u]} ${UNITS[u].plural}`);
  return parts.join(', ') || 'leer';
}

/** Geschätzte Marschdauer in Monaten (gleiche Regeln wie die Bewegungsphase). */
export function estimateMonths(army: Army, costs: number[], turn: number): number {
  let months = 0;
  let mp = army.movePoints;
  let i = 0;
  while (i < costs.length && months < 60) {
    months++;
    const budget = moveBudget(army, turn + months - 1);
    mp = Math.min(mp + budget, budget + 5);
    while (i < costs.length && mp >= costs[i]) { mp -= costs[i]; i++; }
  }
  return months;
}
