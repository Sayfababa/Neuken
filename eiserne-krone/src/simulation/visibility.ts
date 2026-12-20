// Sichtbereich (Fog of War): eigene/kontrollierte Provinzen und Armeen + Radius.
import { neighborIndices } from '../core/hex';
import type { GameState } from '../core/types';
import { BALANCE } from '../data/balance';

export function visibleTiles(state: GameState, realmId: string): Set<number> {
  const sources: number[] = [];
  for (const p of Object.values(state.provinces)) {
    if (p.ownerId === realmId || p.controllerId === realmId) sources.push(...p.tiles);
  }
  for (const a of Object.values(state.armies)) if (a.ownerId === realmId) sources.push(a.tile);
  const dist = new Map<number, number>();
  const queue: number[] = [];
  for (const s of sources) if (!dist.has(s)) { dist.set(s, 0); queue.push(s); }
  for (let qi = 0; qi < queue.length; qi++) {
    const c = queue[qi];
    const d = dist.get(c)!;
    if (d >= BALANCE.visibility.radius) continue;
    for (const j of neighborIndices(state.world, c)) {
      if (!dist.has(j)) { dist.set(j, d + 1); queue.push(j); }
    }
  }
  return new Set(dist.keys());
}

/** Merkt sich erkundete Felder des Spielers (sortiert, ohne Duplikate). */
export function updateExplored(state: GameState): void {
  const realm = state.realms[state.playerRealmId];
  const set = new Set(realm.explored);
  for (const t of visibleTiles(state, realm.id)) set.add(t);
  realm.explored = [...set].sort((a, b) => a - b);
}
