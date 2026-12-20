// Gesamte Weltgenerierung mit Validierung der Startpositionen (Schritte 1–14).
import { indexDistance, type GridSize } from '../core/hex';
import { createRngState, rand, type RngState } from '../core/rng';
import type { Province, Region, Tile, WorldShape } from '../core/types';
import { BUILDINGS } from '../data/buildings';
import { generateProvinces, provinceNeighborsFromTiles } from './provinces';
import { generateTerrain } from './terrain-gen';

export interface StartPosition { capital: string; provinces: string[] }

export interface GeneratedWorld {
  size: GridSize;
  tiles: Tile[];
  provinces: Record<string, Province>;
  regions: Record<string, Region>;
  mainLandmass: number;
  starts: StartPosition[];
  attempts: number;
  rng: RngState;
}

export function tileAllows(tile: Tile, type: keyof typeof BUILDINGS): boolean {
  const def = BUILDINGS[type];
  if (def.urban) return false;
  if (def.terrain[tile.terrain] === undefined) return false;
  if (def.requires === 'iron' && !tile.iron) return false;
  if (def.requires === 'coast' && !tile.coast) return false;
  return true;
}

function startSites(tiles: Tile[], provinces: Province[]): { farms: number; forest: number; fert: number } {
  let farms = 0;
  let forest = 0;
  let fert = 0;
  for (const p of provinces) {
    for (const ti of p.tiles) {
      if (ti === p.seatTile) continue;
      if (tileAllows(tiles[ti], 'farm')) farms++;
      if (tileAllows(tiles[ti], 'lumber_camp')) forest++;
      fert += tiles[ti].fertility;
    }
  }
  return { farms, forest, fert };
}

function chooseStarts(
  size: GridSize, tiles: Tile[], provinces: Record<string, Province>, mainLandmass: number,
  count: number, rng: RngState,
): StartPosition[] | null {
  const nbCache = new Map<string, string[]>();
  const nbs = (id: string) => {
    if (!nbCache.has(id)) nbCache.set(id, provinceNeighborsFromTiles(size, tiles, provinces[id]));
    return nbCache.get(id)!;
  };
  const onMain = (id: string) => tiles[provinces[id].seatTile].landmass === mainLandmass;
  const fert = (id: string) => startSites(tiles, [provinces[id]]).fert;
  /** Hauptstadt + zwei Nachbarn, die nicht an fremde Startgebiete grenzen. */
  const buildGroup = (capital: string, taken: Set<string>): (StartPosition & { score: number }) | null => {
    const p = provinces[capital];
    if (!onMain(capital) || p.tiles.length < 4 || taken.has(capital)) return null;
    if (nbs(capital).some((n) => taken.has(n))) return null;
    const free = nbs(capital).filter((n) => onMain(n) && !taken.has(n) && !nbs(n).some((m) => taken.has(m)))
      .sort((a, b) => fert(b) - fert(a) || (a < b ? -1 : 1));
    if (free.length < 2 || nbs(capital).filter(onMain).length < 3) return null;
    const group = [capital, free[0], free[1]];
    const s = startSites(tiles, group.map((g) => provinces[g]));
    if (s.farms < 3 || s.forest < 1) return null; // Nahrungsquelle + bebaubares Gebiet
    return { capital, provinces: group, score: s.fert };
  };
  const ids = Object.keys(provinces).sort();
  const first = ids.map((id) => buildGroup(id, new Set())).filter((g): g is StartPosition & { score: number } => !!g)
    .sort((a, b) => b.score - a.score || (a.capital < b.capital ? -1 : 1));
  if (first.length < count) return null;
  const top = first.slice(0, Math.max(1, Math.ceil(first.length / 2)));
  const chosen: StartPosition[] = [top[Math.floor(rand(rng, 'world') * top.length)]];
  while (chosen.length < count) {
    const taken = new Set(chosen.flatMap((c) => c.provinces));
    let best: StartPosition | null = null;
    let bestVal = -Infinity;
    for (const id of ids) {
      const g = buildGroup(id, taken);
      if (!g) continue;
      let minD = Infinity;
      for (const o of chosen) minD = Math.min(minD, indexDistance(size, provinces[o.capital].seatTile, provinces[id].seatTile));
      const val = minD * 10 + g.score;
      if (val > bestVal) { bestVal = val; best = g; }
    }
    if (!best) return null;
    chosen.push(best);
  }
  return chosen;
}

export function generateWorld(seed: string, shape: WorldShape, realmCount: number, width = 19): GeneratedWorld {
  const size = { width, height: width };
  for (let attempt = 0; attempt < 60; attempt++) {
    const rng = createRngState(attempt === 0 ? seed : `${seed}#${attempt}`);
    const tiles = generateTerrain(size, shape, rng);
    const counts = new Map<number, number>();
    for (const t of tiles) if (t.landmass >= 0) counts.set(t.landmass, (counts.get(t.landmass) ?? 0) + 1);
    let mainLandmass = -1;
    let best = 0;
    for (const [k, v] of [...counts].sort((a, b) => a[0] - b[0])) if (v > best) { best = v; mainLandmass = k; }
    const { provinces, regions } = generateProvinces(size, tiles, rng);
    const starts = chooseStarts(size, tiles, provinces, mainLandmass, realmCount, rng);
    if (starts) return { size, tiles, provinces, regions, mainLandmass, starts, attempts: attempt + 1, rng };
  }
  throw new Error('Weltgenerierung: keine gültige Startverteilung gefunden');
}
