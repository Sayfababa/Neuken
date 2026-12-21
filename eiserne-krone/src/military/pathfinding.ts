// A*-Wegfindung auf dem Hexagonraster mit Gelände-Bewegungskosten.
import { indexDistance, neighborIndices } from '../core/hex';
import { atWar } from '../core/queries';
import { treatyBetween } from '../politics/diplomacy';
import type { GameState } from '../core/types';
import { TERRAIN } from '../data/terrain';

export function tileMoveCost(state: GameState, tile: number): number | null {
  return TERRAIN[state.tiles[tile].terrain].moveCost;
}

/** Darf ein Reich ein Feld betreten? (Wasser, Hochgebirge und fremdes Gebiet ohne Krieg sind gesperrt) */
export function canEnter(state: GameState, realmId: string, tile: number): boolean {
  if (tileMoveCost(state, tile) === null) return false;
  const pid = state.tiles[tile].provinceId;
  if (!pid) return true;
  const p = state.provinces[pid];
  if (p.ownerId === null || p.ownerId === realmId || p.controllerId === realmId) return true;
  return atWar(state, realmId, p.ownerId) || atWar(state, realmId, p.controllerId) || !!treatyBetween(state, realmId, p.ownerId, 'access');
}

export function findPath(state: GameState, realmId: string, from: number, to: number): number[] | null {
  if (from === to) return [];
  if (!canEnter(state, realmId, to)) return null;
  const size = state.world;
  const g = new Map<number, number>([[from, 0]]);
  const came = new Map<number, number>();
  const open: Array<{ t: number; f: number }> = [{ t: from, f: indexDistance(size, from, to) * 2 }];
  const closed = new Set<number>();
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bi].f || (open[i].f === open[bi].f && open[i].t < open[bi].t)) bi = i;
    }
    const { t } = open.splice(bi, 1)[0];
    if (t === to) {
      const path: number[] = [];
      let c = to;
      while (c !== from) { path.push(c); c = came.get(c)!; }
      return path.reverse();
    }
    if (closed.has(t)) continue;
    closed.add(t);
    for (const n of neighborIndices(size, t)) {
      if (closed.has(n) || !canEnter(state, realmId, n)) continue;
      const cost = tileMoveCost(state, n)!;
      const ng = g.get(t)! + cost;
      if (ng < (g.get(n) ?? Infinity)) {
        g.set(n, ng);
        came.set(n, t);
        open.push({ t: n, f: ng + indexDistance(size, n, to) * 2 });
      }
    }
  }
  return null;
}

export function pathCost(state: GameState, path: number[]): number {
  return path.reduce((s, t) => s + (tileMoveCost(state, t) ?? 0), 0);
}
