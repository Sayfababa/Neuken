import { describe, expect, it } from 'vitest';
import { axialOfIndex, axialToOffset, hexDistance, hexToPixel, indexDistance, indexOf, neighborIndices, offsetToAxial, pixelToHex } from '../../src/core/hex';
import { createRngState, rand, randInt } from '../../src/core/rng';

describe('Hexagon-Geometrie', () => {
  const size = { width: 19, height: 19 };
  it('Offset ↔ axial ist umkehrbar', () => {
    for (let row = 0; row < 19; row++) for (let col = 0; col < 19; col++) {
      const a = offsetToAxial(col, row);
      expect(axialToOffset(a.q, a.r)).toEqual({ col, row });
    }
  });
  it('innere Felder haben 6 Nachbarn im Abstand 1, Ecken weniger', () => {
    const mid = 9 * 19 + 9;
    const n = neighborIndices(size, mid);
    expect(n).toHaveLength(6);
    for (const j of n) expect(indexDistance(size, mid, j)).toBe(1);
    expect(neighborIndices(size, 0).length).toBeLessThan(6);
    expect(new Set(n).size).toBe(6);
  });
  it('Nachbarschaft ist symmetrisch', () => {
    for (let i = 0; i < 361; i++) for (const j of neighborIndices(size, i)) expect(neighborIndices(size, j)).toContain(i);
  });
  it('Distanz erfüllt die Dreiecksungleichung', () => {
    const a = { q: 0, r: 0 }, b = { q: 3, r: -1 }, c = { q: -2, r: 4 };
    expect(hexDistance(a, c)).toBeLessThanOrEqual(hexDistance(a, b) + hexDistance(b, c));
    expect(hexDistance(a, b)).toBe(3);
  });
  it('Pixel ↔ Hex trifft das richtige Feld', () => {
    for (let i = 0; i < 361; i += 7) {
      const a = axialOfIndex(size, i);
      const p = hexToPixel(a.q, a.r, 30);
      expect(indexOf(size, pixelToHex(p.x + 5, p.y - 4, 30).q, pixelToHex(p.x + 5, p.y - 4, 30).r)).toBe(i);
    }
  });
});

describe('Zufallszahlen', () => {
  it('gleicher Seed → gleiche Folge, Ströme unabhängig', () => {
    const a = createRngState('x');
    const b = createRngState('x');
    const seqA = Array.from({ length: 20 }, () => rand(a, 'combat'));
    rand(b, 'world'); // anderer Strom beeinflusst 'combat' nicht
    const seqB = Array.from({ length: 20 }, () => rand(b, 'combat'));
    expect(seqA).toEqual(seqB);
  });
  it('Zustand ist serialisierbar und setzt die Folge fort', () => {
    const a = createRngState('y');
    rand(a, 'ai');
    const copy = JSON.parse(JSON.stringify(a));
    expect(rand(a, 'ai')).toBe(rand(copy, 'ai'));
  });
  it('Werte liegen im Bereich', () => {
    const a = createRngState('z');
    for (let i = 0; i < 1000; i++) {
      const v = rand(a, 'misc');
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      const k = randInt(a, 'misc', 3, 7);
      expect(k).toBeGreaterThanOrEqual(3);
      expect(k).toBeLessThanOrEqual(7);
    }
  });
});
