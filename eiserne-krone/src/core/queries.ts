// Lesende Hilfsfunktionen auf dem GameState (keine Zustandsänderungen außer newId).
import { START_YEAR, SEASON_OF_MONTH } from '../data/balance';
import { neighborIndices } from './hex';
import type { Army, GameState, Province, Realm, Relation, Season, War } from './types';

export function newId(state: GameState, prefix: string): string {
  state.nextId += 1;
  return `${prefix}${state.nextId}`;
}

export function monthOf(turn: number): number { return turn % 12; }
export function yearOf(turn: number): number { return START_YEAR + Math.floor(turn / 12); }
export function seasonOf(turn: number): Season { return SEASON_OF_MONTH[monthOf(turn)]; }

export function relationKey(a: string, b: string): string { return a < b ? `${a}|${b}` : `${b}|${a}`; }

export function getRelation(state: GameState, a: string, b: string): Relation {
  const k = relationKey(a, b);
  if (!state.relations[k]) state.relations[k] = { opinion: 0, truceUntil: -1 };
  return state.relations[k];
}

export function findWar(state: GameState, a: string, b: string): War | undefined {
  return Object.values(state.wars).find(
    (w) => (w.attackerId === a && w.defenderId === b) || (w.attackerId === b && w.defenderId === a),
  );
}

export function atWar(state: GameState, a: string | null, b: string | null): boolean {
  if (!a || !b || a === b) return false;
  return !!findWar(state, a, b);
}

export function realmWars(state: GameState, realmId: string): War[] {
  return Object.values(state.wars).filter((w) => w.attackerId === realmId || w.defenderId === realmId);
}

export function sortedRealms(state: GameState): Realm[] {
  return Object.keys(state.realms).sort(compareIds).map((k) => state.realms[k]);
}

/** Natürliche Sortierung von IDs wie "p2" < "p10" für deterministische Reihenfolgen. */
export function compareIds(a: string, b: string): number {
  const na = parseInt(a.replace(/^\D+/, ''), 10);
  const nb = parseInt(b.replace(/^\D+/, ''), 10);
  const pa = a.replace(/\d+$/, '');
  const pb = b.replace(/\d+$/, '');
  if (pa !== pb) return pa < pb ? -1 : 1;
  if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
  return a < b ? -1 : a > b ? 1 : 0;
}

export function ownedProvinces(state: GameState, realmId: string): Province[] {
  return Object.values(state.provinces).filter((p) => p.ownerId === realmId).sort((a, b) => compareIds(a.id, b.id));
}

/** Provinzen, die der Eigentümer auch tatsächlich kontrolliert (Produktion, Steuern). */
export function productiveProvinces(state: GameState, realmId: string): Province[] {
  return ownedProvinces(state, realmId).filter((p) => p.controllerId === realmId);
}

export function realmArmies(state: GameState, realmId: string): Army[] {
  return Object.values(state.armies).filter((a) => a.ownerId === realmId).sort((a, b) => compareIds(a.id, b.id));
}

export function armySize(a: Army): number {
  return a.units.militia + a.units.spearmen + a.units.archers + a.units.light_cavalry;
}

export function armiesOnTile(state: GameState, tile: number): Army[] {
  return Object.values(state.armies).filter((a) => a.tile === tile).sort((a, b) => compareIds(a.id, b.id));
}

const adjacencyCache = new WeakMap<object, Map<string, string[]>>();

export function provinceNeighbors(state: GameState, provinceId: string): string[] {
  let cache = adjacencyCache.get(state.tiles);
  if (!cache) { cache = new Map(); adjacencyCache.set(state.tiles, cache); }
  const hit = cache.get(provinceId);
  if (hit) return hit;
  const out = new Set<string>();
  for (const ti of state.provinces[provinceId].tiles) {
    for (const j of neighborIndices(state.world, ti)) {
      const pid = state.tiles[j].provinceId;
      if (pid && pid !== provinceId) out.add(pid);
    }
  }
  const res = [...out].sort(compareIds);
  cache.set(provinceId, res);
  return res;
}

/** Zwei Reiche grenzen aneinander, wenn eine ihrer Provinzen benachbart ist. */
export function realmsBorder(state: GameState, a: string, b: string): boolean {
  for (const p of ownedProvinces(state, a)) {
    for (const n of provinceNeighbors(state, p.id)) if (state.provinces[n].ownerId === b) return true;
  }
  return false;
}

export function playerRealm(state: GameState): Realm {
  return state.realms[state.playerRealmId];
}

export function rulerOf(state: GameState, realm: Realm) {
  return state.characters[realm.rulerId];
}

export function rulerName(state: GameState, realm: Realm): string {
  const c = rulerOf(state, realm);
  const title = c.gender === 'female' ? 'Königin' : 'König';
  return `${title} ${c.firstName}`;
}

export function dateLabel(turn: number, monthNames: string[]): string {
  return `${monthNames[monthOf(turn)]} ${yearOf(turn)}`;
}

export function addNotice(state: GameState, realmId: string, text: string, kind: 'info' | 'warning' | 'battle' | 'war' | 'dynasty' = 'info'): void {
  state.notices.push({ turn: state.turn, realmId, text, kind });
  if (state.notices.length > 120) state.notices.splice(0, state.notices.length - 120);
}

export function addChronicle(state: GameState, text: string, realmIds: string[]): void {
  state.chronicle.push({ turn: state.turn, text, realmIds });
  if (state.chronicle.length > 400) state.chronicle.splice(0, state.chronicle.length - 400);
}
