import { describe, expect, it } from 'vitest';
import { neighborIndices } from '../../src/core/hex';
import { ownedProvinces, provinceNeighbors } from '../../src/core/queries';
import type { WorldShape } from '../../src/core/types';
import { checkInvariants } from '../../src/core/invariants';
import { realmBalance } from '../../src/economy/production';
import { tileAllows } from '../../src/world/generate';
import { findPath } from '../../src/military/pathfinding';
import { newGame } from '../helpers';

const SHAPES: WorldShape[] = ['continent', 'inland_sea', 'mountainous', 'forested', 'coastal'];

describe('Weltgeneration', () => {
  it('identischer Seed erzeugt identische Welt', () => {
    expect(JSON.stringify(newGame('same'))).toBe(JSON.stringify(newGame('same')));
  });
  it('verschiedene Seeds erzeugen verschiedene Welten', () => {
    expect(JSON.stringify(newGame('a').tiles)).not.toBe(JSON.stringify(newGame('b').tiles));
  });
  for (const shape of SHAPES) {
    it(`${shape}: gültige, zusammenhängende Provinzen und spielbare Starts (5 Seeds)`, () => {
      for (let s = 0; s < 5; s++) {
        const st = newGame(`w-${shape}-${s}`, { worldShape: shape });
        expect(checkInvariants(st)).toEqual([]);
        for (const p of Object.values(st.provinces)) {
          // zusammenhängend
          const seen = new Set([p.tiles[0]]);
          const q = [p.tiles[0]];
          while (q.length) { const c = q.pop()!; for (const n of neighborIndices(st.world, c)) if (st.tiles[n].provinceId === p.id && !seen.has(n)) { seen.add(n); q.push(n); } }
          expect(seen.size).toBe(p.tiles.length);
          expect(p.tiles).toContain(p.seatTile);
        }
        for (const realm of Object.values(st.realms)) {
          const provs = ownedProvinces(st, realm.id);
          expect(provs).toHaveLength(3);
          expect(provs.map((p) => p.id)).toContain(realm.capitalProvinceId);
          // Nahrungsquelle, Bauland, erreichbare Nachbarn
          expect(provs.some((p) => p.tiles.some((t) => t !== p.seatTile && tileAllows(st.tiles[t], 'farm')))).toBe(true);
          const outside = provs.flatMap((p) => provinceNeighbors(st, p.id)).filter((id) => st.provinces[id].ownerId !== realm.id);
          expect(outside.length).toBeGreaterThan(0);
          const cap = st.provinces[realm.capitalProvinceId];
          expect(findPath(st, realm.id, cap.seatTile, st.provinces[outside[0]].seatTile)).not.toBeNull();
          // nicht sofort kollabierend: Gold positiv, Nahrung reicht mehrere Monate
          const bal = realmBalance(st, realm.id);
          expect(bal.net.gold).toBeGreaterThan(0);
          let yearFood = 0;
          for (let m = 0; m < 12; m++) yearFood += realmBalance(st, realm.id, m).net.food;
          expect(realm.resources.food + yearFood).toBeGreaterThan(0); // erstes Jahr ohne Zubau überlebbar
        }
      }
    });
  }
  it('Startbesitz entspricht der Spezifikation', () => {
    const st = newGame('start');
    const r = st.realms.k1;
    expect(r.resources).toEqual({ gold: 500, food: 600, wood: 250, stone: 200, iron: 110 }); // Rabenmark: +30 Eisen
    expect([r.prestige, r.legitimacy, r.stability]).toEqual([10, 80, 75]);
    expect(ownedProvinces(st, 'k1').reduce((s, p) => s + p.population, 0)).toBe(600);
    const types = Object.values(st.buildings).filter((b) => b.realmId === 'k1').map((b) => b.type).sort();
    expect(types).toEqual(['farm', 'farm', 'lumber_camp', 'town_hall']);
    const armies = Object.values(st.armies).filter((a) => a.ownerId === 'k1');
    expect(armies).toHaveLength(1);
    expect(armies[0].units.militia).toBe(30);
    expect(st.provinces[r.capitalProvinceId].drafted).toBe(30);
  });
});
