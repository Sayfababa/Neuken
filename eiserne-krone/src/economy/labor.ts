// Arbeitskräfte: jede erwerbsfähige Person ist höchstens einmal zugewiesen.
import { compareIds, ownedProvinces } from '../core/queries';
import type { Building, GameState, LaborMode, Province } from '../core/types';
import { BALANCE } from '../data/balance';
import { BUILDINGS, BUILDING_ORDER } from '../data/buildings';
import { provinceBuildings, requiredWorkers } from './production';

export function workforce(p: Province): number {
  return Math.floor(p.population * BALANCE.population.workforceShare);
}

/** Zivile Arbeitskräfte = Erwerbsfähige − Soldaten aus dieser Provinz. */
export function civilianWorkforce(p: Province): number {
  return Math.max(0, workforce(p) - p.drafted);
}

export function assignedWorkers(state: GameState, p: Province): number {
  let n = 0;
  for (const b of provinceBuildings(state, p.id)) n += b.workers;
  return n;
}

export function freeWorkers(state: GameState, p: Province): number {
  return Math.max(0, civilianWorkforce(p) - assignedWorkers(state, p));
}

function staffable(b: Building): boolean {
  return b.buildMonthsLeft === 0 || b.upgrading;
}

function priority(b: Building, mode: LaborMode): number {
  const food = !!BUILDINGS[b.type].output.food;
  const base = BUILDING_ORDER.indexOf(b.type);
  return mode === 'food' ? (food ? 0 : 100) + base : base;
}

export function sortedForLabor(buildings: Building[], mode: LaborMode): Building[] {
  return [...buildings].sort((a, b) => priority(a, mode) - priority(b, mode) || compareIds(a.id, b.id));
}

/** Verteilt die Arbeitskräfte einer Provinz gemäß Modus. Manuell: nur Kürzung bei Mangel. */
export function allocateProvince(state: GameState, p: Province, mode: LaborMode): void {
  const owner = p.ownerId;
  const all = provinceBuildings(state, p.id);
  for (const b of all) {
    if (!staffable(b) || b.realmId !== owner || p.controllerId !== owner) b.workers = 0;
  }
  const list = sortedForLabor(all.filter((b) => staffable(b) && b.realmId === owner && p.controllerId === owner), mode);
  let avail = civilianWorkforce(p);
  if (mode === 'manual') {
    for (const b of list) b.workers = Math.min(b.workers, requiredWorkers(b));
    let sum = list.reduce((s, b) => s + b.workers, 0);
    for (let i = list.length - 1; i >= 0 && sum > avail; i--) {
      const cut = Math.min(list[i].workers, sum - avail);
      list[i].workers -= cut;
      sum -= cut;
    }
    return;
  }
  for (const b of list) b.workers = 0;
  if (mode === 'food') {
    for (const b of list) {
      const give = Math.min(requiredWorkers(b), avail);
      b.workers = give;
      avail -= give;
    }
    return;
  }
  // Ausgewogen: reihum in Schritten von 5 Personen
  let progress = true;
  while (avail > 0 && progress) {
    progress = false;
    for (const b of list) {
      const need = requiredWorkers(b) - b.workers;
      if (need <= 0 || avail <= 0) continue;
      const give = Math.min(5, need, avail);
      b.workers += give;
      avail -= give;
      progress = true;
    }
  }
}

export function allocateRealm(state: GameState, realmId: string): void {
  const mode = state.realms[realmId].laborMode;
  for (const p of ownedProvinces(state, realmId)) allocateProvince(state, p, mode);
}

/** Sicherheitsnetz für Provinzen, deren Besitz/Kontrolle gewechselt hat. */
export function allocateAll(state: GameState): void {
  for (const p of Object.values(state.provinces)) {
    const mode = p.ownerId ? state.realms[p.ownerId].laborMode : 'manual';
    allocateProvince(state, p, mode);
  }
}
