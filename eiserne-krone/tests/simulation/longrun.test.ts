import { describe, expect, it } from 'vitest';
import type { WorldShape } from '../../src/core/types';
import { simulate } from '../../src/simulation/headless';

const SHAPES: WorldShape[] = ['continent', 'inland_sea', 'mountainous', 'forested', 'coastal'];

describe('Headless-Langzeitsimulation (nur KI)', () => {
  for (const shape of SHAPES) {
    it(`${shape}: 3 Seeds × 60 Runden ohne Invariantenverletzung`, () => {
      for (let i = 1; i <= 3; i++) {
        const m = simulate(`lr-${shape}-${i}`, 60, shape);
        expect(m.invariantErrors).toEqual([]);
        expect(m.turns).toBe(60);
        // Die Welt entwickelt sich: Land wird genommen, Reiche wachsen
        expect(m.annexations).toBeGreaterThan(0);
        expect(m.msPerTurn).toBeLessThan(200);
      }
    }, 120_000);
  }
  it('100 Runden mit Kriegen bleiben stabil', () => {
    const m = simulate('lr-100', 100, 'continent');
    expect(m.invariantErrors).toEqual([]);
    expect(m.realms.filter((r) => r.alive).length).toBeGreaterThanOrEqual(1);
  }, 120_000);
});
