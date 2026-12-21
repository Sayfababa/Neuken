// Weltgenerierung Schritte 11–13: Siedlungsstandorte, Provinzbildung, Regionen.
import { indexDistance, neighborIndices, type GridSize } from '../core/hex';
import { rand, type RngState } from '../core/rng';
import type { Province, Region, Tile } from '../core/types';
import { PLACE_PREFIX, PLACE_SUFFIX, REGION_NAMES } from '../data/names';
import { TERRAIN } from '../data/terrain';

const TILES_PER_PROVINCE = 7;

function siteScore(t: Tile): number {
  return t.fertility + (t.river ? 0.25 : 0) + (t.coast ? 0.1 : 0);
}

export function makePlaceName(rng: RngState, used: Set<string>): string {
  for (let i = 0; i < 50; i++) {
    const a = PLACE_PREFIX[Math.floor(rand(rng, 'world') * PLACE_PREFIX.length)];
    const b = PLACE_SUFFIX[Math.floor(rand(rng, 'world') * PLACE_SUFFIX.length)];
    const name = a + b;
    if (!used.has(name)) { used.add(name); return name; }
  }
  const fallback = `Neuland ${used.size + 1}`;
  used.add(fallback);
  return fallback;
}

export function generateProvinces(
  size: GridSize, tiles: Tile[], rng: RngState,
): { provinces: Record<string, Province>; regions: Record<string, Region> } {
  const passable = tiles.filter((t) => TERRAIN[t.terrain].moveCost !== null);
  const byMass = new Map<number, Tile[]>();
  for (const t of passable) {
    if (!byMass.has(t.landmass)) byMass.set(t.landmass, []);
    byMass.get(t.landmass)!.push(t);
  }
  const seeds: number[] = [];
  const masses = [...byMass.keys()].sort((a, b) => a - b);
  for (const m of masses) {
    const group = byMass.get(m)!;
    if (group.length < 3) continue;
    const target = Math.max(1, Math.round(group.length / TILES_PER_PROVINCE));
    const cands = group.filter((t) => TERRAIN[t.terrain].settleable);
    const pool = cands.length >= target ? cands : group;
    // erster Standort: zufällig unter den besten Lagen
    const ranked = [...pool].sort((a, b) => siteScore(b) - siteScore(a) || a.index - b.index);
    const top = ranked.slice(0, Math.max(1, Math.ceil(ranked.length / 4)));
    const local: number[] = [top[Math.floor(rand(rng, 'world') * top.length)].index];
    while (local.length < target) {
      let best = -1;
      let bestVal = -Infinity;
      for (const t of pool) {
        if (local.includes(t.index)) continue;
        let minD = Infinity;
        for (const s of local) minD = Math.min(minD, indexDistance(size, s, t.index));
        const val = minD + siteScore(t) * 0.8;
        if (val > bestVal) { bestVal = val; best = t.index; }
      }
      if (best < 0) break;
      local.push(best);
    }
    seeds.push(...local);
  }
  // Mehrquellen-Dijkstra (Bewegungskosten) – jedes passierbare Feld gehört genau einer Provinz.
  const owner = new Int32Array(tiles.length).fill(-1);
  const dist = new Float64Array(tiles.length).fill(Infinity);
  const open: Array<[number, number, number]> = []; // [dist, tile, seedIdx]
  seeds.forEach((s, k) => { dist[s] = 0; owner[s] = k; open.push([0, s, k]); });
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i][0] < open[bi][0] || (open[i][0] === open[bi][0] && open[i][1] < open[bi][1])) bi = i;
    }
    const [d, c, k] = open.splice(bi, 1)[0];
    if (d > dist[c] || owner[c] !== k) continue;
    for (const j of neighborIndices(size, c)) {
      const mc = TERRAIN[tiles[j].terrain].moveCost;
      if (mc === null || tiles[j].landmass !== tiles[c].landmass) continue;
      const nd = d + mc;
      if (nd < dist[j]) { dist[j] = nd; owner[j] = k; open.push([nd, j, k]); }
    }
  }
  const used = new Set<string>();
  const provinces: Record<string, Province> = {};
  seeds.forEach((s, k) => {
    const id = `p${k + 1}`;
    const tilesOf = passable.filter((t) => owner[t.index] === k).map((t) => t.index);
    for (const ti of tilesOf) tiles[ti].provinceId = id;
    provinces[id] = {
      id, name: makePlaceName(rng, used), regionId: '', tiles: tilesOf, seatTile: s,
      ownerId: null, controllerId: null, population: 0, popRemainder: 0, drafted: 0,
      integration: 100, neutralGarrison: 0, fortLevel: 0, siege: null, claims: {},
    };
  });
  // Regionen: benachbarte Provinzen zu Gruppen von bis zu vier zusammenfassen
  const regions: Record<string, Region> = {};
  const assigned = new Set<string>();
  let rIdx = 0;
  for (const pid of Object.keys(provinces)) {
    if (assigned.has(pid)) continue;
    const rid = `r${rIdx + 1}`;
    const members: string[] = [];
    const queue = [pid];
    assigned.add(pid);
    while (queue.length && members.length < 4) {
      const cur = queue.shift()!;
      members.push(cur);
      for (const nb of provinceNeighborsFromTiles(size, tiles, provinces[cur])) {
        if (!assigned.has(nb) && members.length + queue.length < 4) { assigned.add(nb); queue.push(nb); }
      }
    }
    for (const q of queue) assigned.delete(q);
    for (const m of members) provinces[m].regionId = rid;
    regions[rid] = { id: rid, name: REGION_NAMES[rIdx % REGION_NAMES.length] + (rIdx >= REGION_NAMES.length ? ` ${Math.floor(rIdx / REGION_NAMES.length) + 1}` : ''), provinceIds: members };
    rIdx++;
  }
  return { provinces, regions };
}

export function provinceNeighborsFromTiles(size: GridSize, tiles: Tile[], p: Province): string[] {
  const out = new Set<string>();
  for (const ti of p.tiles) {
    for (const j of neighborIndices(size, ti)) {
      const pid = tiles[j].provinceId;
      if (pid && pid !== p.id) out.add(pid);
    }
  }
  return [...out].sort();
}
