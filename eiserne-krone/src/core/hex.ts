// Hexagon-Geometrie: axiale Koordinaten (q, r), spitze Oberseite ("pointy top").
// Die Karte wird als Rechteck aus Zeilen gespeichert (odd-r-Versatz); Index = row * width + col.

export interface Axial { q: number; r: number }

export const AXIAL_DIRECTIONS: readonly Axial[] = [
  { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 },
  { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 },
];

export function offsetToAxial(col: number, row: number): Axial {
  return { q: col - (row - (row & 1)) / 2, r: row };
}

export function axialToOffset(q: number, r: number): { col: number; row: number } {
  return { col: q + (r - (r & 1)) / 2, row: r };
}

export function hexDistance(a: Axial, b: Axial): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export interface GridSize { width: number; height: number }

export function indexOf(size: GridSize, q: number, r: number): number {
  const { col, row } = axialToOffset(q, r);
  if (row < 0 || row >= size.height || col < 0 || col >= size.width) return -1;
  return row * size.width + col;
}

export function axialOfIndex(size: GridSize, index: number): Axial {
  return offsetToAxial(index % size.width, Math.floor(index / size.width));
}

/** Nachbarindizes in fester Richtungsreihenfolge (deterministisch). */
export function neighborIndices(size: GridSize, index: number): number[] {
  const a = axialOfIndex(size, index);
  const out: number[] = [];
  for (const d of AXIAL_DIRECTIONS) {
    const n = indexOf(size, a.q + d.q, a.r + d.r);
    if (n >= 0) out.push(n);
  }
  return out;
}

export function indexDistance(size: GridSize, a: number, b: number): number {
  return hexDistance(axialOfIndex(size, a), axialOfIndex(size, b));
}

/** Pixelmittelpunkt eines Feldes bei Radius `s` (Mittelpunkt-zu-Ecke). */
export function hexToPixel(q: number, r: number, s: number): { x: number; y: number } {
  return { x: s * Math.sqrt(3) * (q + r / 2), y: s * 1.5 * r };
}

export function pixelToHex(x: number, y: number, s: number): Axial {
  const qf = ((Math.sqrt(3) / 3) * x - y / 3) / s;
  const rf = ((2 / 3) * y) / s;
  return axialRound(qf, rf);
}

export function axialRound(qf: number, rf: number): Axial {
  const sf = -qf - rf;
  let q = Math.round(qf);
  let r = Math.round(rf);
  const s = Math.round(sf);
  const dq = Math.abs(q - qf);
  const dr = Math.abs(r - rf);
  const ds = Math.abs(s - sf);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return { q, r };
}

export function hexCorners(cx: number, cy: number, s: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 6; i++) {
    const ang = (Math.PI / 180) * (60 * i - 30);
    pts.push([cx + s * Math.cos(ang), cy + s * Math.sin(ang)]);
  }
  return pts;
}

/** Ecke i und i+1 bilden die Kante in Richtung EDGE_DIR[i]. */
export const EDGE_TO_DIRECTION = [0, 5, 4, 3, 2, 1] as const;
