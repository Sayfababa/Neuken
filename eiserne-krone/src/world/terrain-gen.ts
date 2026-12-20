// Weltgenerierung Schritte 1–10: Höhe, Klima, Feuchtigkeit, Landmassen, Gebirge,
// Biome, Flüsse, Seen/Küsten, Rohstoffe, Fruchtbarkeit.
import { neighborIndices, offsetToAxial, type GridSize } from '../core/hex';
import { rand, type RngState } from '../core/rng';
import type { TerrainId, Tile, WorldShape } from '../core/types';
import { RIVER_FERTILITY_BONUS, TERRAIN, isWater } from '../data/terrain';
import { fractalNoise } from './noise';

interface ShapeParams { land: number; falloff: number; centerSea: number; mountain: number; moisture: number; scale: number }

const SHAPES: Record<WorldShape, ShapeParams> = {
  continent:   { land: 0.56, falloff: 1.0, centerSea: 0, mountain: 1.0, moisture: 0, scale: 6 },
  inland_sea:  { land: 0.55, falloff: 0.7, centerSea: 0.9, mountain: 1.0, moisture: 0.05, scale: 6 },
  mountainous: { land: 0.6, falloff: 0.9, centerSea: 0, mountain: 1.6, moisture: 0, scale: 5 },
  forested:    { land: 0.58, falloff: 1.0, centerSea: 0, mountain: 0.9, moisture: 0.18, scale: 6 },
  coastal:     { land: 0.56, falloff: 0.8, centerSea: 0, mountain: 0.9, moisture: 0.05, scale: 3.5 },
};

export const WORLD_SHAPE_NAMES: Record<WorldShape, string> = {
  continent: 'Einzelner Kontinent', inland_sea: 'Binnenmeer', mountainous: 'Gebirgige Welt',
  forested: 'Waldreiche Welt', coastal: 'Küstenreiche Welt',
};

function quantile(values: number[], q: number): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * s.length)))];
}

export function generateTerrain(size: GridSize, shape: WorldShape, rng: RngState): Tile[] {
  const p = SHAPES[shape];
  const hSeed = Math.floor(rand(rng, 'world') * 1e9);
  const mSeed = Math.floor(rand(rng, 'world') * 1e9);
  const n = size.width * size.height;
  const cx = (size.width - 1) / 2;
  const cy = ((size.height - 1) / 2) * 0.866;
  const maxD = Math.hypot(cx, cy);

  // 1. Höhenkarte mit Formgebung
  const raw: number[] = [];
  const moistRaw: number[] = [];
  for (let i = 0; i < n; i++) {
    const col = i % size.width;
    const row = Math.floor(i / size.width);
    const x = col + 0.5 * (row & 1);
    const y = row * 0.866;
    const d = Math.hypot(x - cx, y - cy) / maxD;
    let h = fractalNoise(hSeed, x, y, 4, p.scale) * 0.8 - d * d * 0.9 * p.falloff;
    if (p.centerSea > 0) h -= Math.max(0, 0.35 - d) * p.centerSea * 1.6;
    const edge = Math.min(col, row, size.width - 1 - col, size.height - 1 - row);
    if (edge === 0) h -= 1; // Kartenrand ist immer Meer
    raw.push(h);
    moistRaw.push(fractalNoise(mSeed, x, y, 3, 5));
  }
  // 4. Landmassen: Meeresspiegel als Quantil für einen stabilen Landanteil
  const seaLevel = quantile(raw, 1 - p.land);
  const landHeights = raw.filter((h) => h >= seaLevel);
  const hMax = Math.max(...landHeights);
  const tiles: Tile[] = [];
  for (let i = 0; i < n; i++) {
    const a = offsetToAxial(i % size.width, Math.floor(i / size.width));
    const height = raw[i] >= seaLevel ? 0.3 + 0.7 * ((raw[i] - seaLevel) / Math.max(1e-6, hMax - seaLevel)) : 0.3 * Math.max(0, 1 + raw[i] - seaLevel);
    tiles.push({
      index: i, q: a.q, r: a.r, terrain: raw[i] >= seaLevel ? 'grassland' : 'sea', height,
      temperature: 0, moisture: Math.min(1, moistRaw[i] + p.moisture), fertility: 0,
      river: false, coast: false, iron: false, provinceId: null, landmass: -1,
    });
  }
  // 5. Gebirge nach Höhenrang
  const land = tiles.filter((t) => t.terrain !== 'sea');
  const hs = land.map((t) => t.height);
  const qHigh = quantile(hs, 1 - 0.05 * p.mountain);
  const qMount = quantile(hs, 1 - 0.13 * p.mountain);
  const qHill = quantile(hs, 1 - 0.28 * p.mountain);
  // 2./3. Klima und Feuchtigkeit (Norden kälter, Höhe kühlt)
  for (const t of tiles) {
    const row = Math.floor(t.index / size.width);
    t.temperature = Math.max(0, Math.min(1, 0.25 + 0.75 * (row / (size.height - 1)) - (t.height - 0.3) * 0.5));
  }
  for (const t of land) {
    let terrain: TerrainId;
    if (t.height >= qHigh) terrain = 'highmountains';
    else if (t.height >= qMount) terrain = 'mountains';
    else if (t.height >= qHill) terrain = 'hills';
    else if (t.temperature < 0.2) terrain = 'snow';
    else if (t.moisture > 0.74 && t.height < 0.45) terrain = 'swamp';
    else if (t.moisture > 0.66) terrain = 'darkforest';
    else if (t.moisture > 0.54) terrain = 'forest';
    else if (t.moisture < 0.24 && t.temperature > 0.6) terrain = 'wasteland';
    else terrain = 'grassland';
    t.terrain = terrain;
  }
  // 7. Flüsse: von hohen Feldern dem steilsten Gefälle folgend
  const sources = land
    .filter((t) => t.terrain === 'mountains' || t.terrain === 'hills')
    .sort((a, b) => b.height - a.height || a.index - b.index);
  const riverCount = Math.min(5, Math.floor(sources.length / 6));
  for (let k = 0; k < riverCount && sources.length > 0; k++) {
    const src = sources.splice(Math.floor(rand(rng, 'world') * sources.length), 1)[0];
    let cur = src.index;
    for (let step = 0; step < 30; step++) {
      const nb = neighborIndices(size, cur);
      let best = -1;
      for (const j of nb) if (best < 0 || tiles[j].height < tiles[best].height) best = j;
      if (best < 0 || tiles[best].height >= tiles[cur].height) break;
      if (tiles[cur].terrain !== 'highmountains' && tiles[cur].terrain !== 'mountains') tiles[cur].river = true;
      cur = best;
      if (isWater(tiles[cur].terrain)) break;
    }
  }
  // 8. Seen (Wasser ohne Verbindung zum Kartenrand bzw. kleine Becken) und Küsten
  const seen = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (seen[i] || tiles[i].terrain !== 'sea') continue;
    const comp: number[] = [];
    const stack = [i];
    seen[i] = 1;
    let touchesEdge = false;
    while (stack.length) {
      const c = stack.pop()!;
      comp.push(c);
      const col = c % size.width;
      const row = Math.floor(c / size.width);
      if (col === 0 || row === 0 || col === size.width - 1 || row === size.height - 1) touchesEdge = true;
      for (const j of neighborIndices(size, c)) if (!seen[j] && tiles[j].terrain === 'sea') { seen[j] = 1; stack.push(j); }
    }
    if (!touchesEdge && comp.length < 12) for (const c of comp) tiles[c].terrain = 'lake';
  }
  for (const t of tiles) {
    if (isWater(t.terrain)) continue;
    t.coast = neighborIndices(size, t.index).some((j) => isWater(tiles[j].terrain));
  }
  // 9./10. Rohstoffe und Fruchtbarkeit
  for (const t of tiles) {
    if (isWater(t.terrain)) continue;
    if ((t.terrain === 'hills' || t.terrain === 'mountains') && rand(rng, 'world') < 0.22) t.iron = true;
    let f = TERRAIN[t.terrain].baseFertility;
    if (t.river) f += RIVER_FERTILITY_BONUS;
    if (t.moisture > 0.35 && t.moisture < 0.6) f += 0.08;
    t.fertility = Math.round(Math.max(0, Math.min(1, f)) * 100) / 100;
    if (t.terrain === 'grassland' && t.fertility >= 0.75) t.terrain = 'farmland';
  }
  assignLandmasses(size, tiles);
  return tiles;
}

export function assignLandmasses(size: GridSize, tiles: Tile[]): number {
  let id = 0;
  let best = -1;
  let bestSize = 0;
  for (const t of tiles) t.landmass = -1;
  for (const t of tiles) {
    if (t.landmass >= 0 || TERRAIN[t.terrain].moveCost === null) continue;
    const stack = [t.index];
    t.landmass = id;
    let count = 0;
    while (stack.length) {
      const c = stack.pop()!;
      count++;
      for (const j of neighborIndices(size, c)) {
        if (tiles[j].landmass < 0 && TERRAIN[tiles[j].terrain].moveCost !== null) { tiles[j].landmass = id; stack.push(j); }
      }
    }
    if (count > bestSize) { bestSize = count; best = id; }
    id++;
  }
  return best;
}
