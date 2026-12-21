import { describe, expect, it } from 'vitest';
import { issue, upgradeCost } from '../../src/core/commands';
import { checkInvariants } from '../../src/core/invariants';
import { fortLevelOf } from '../../src/economy/production';
import { declareWar } from '../../src/military/war';
import { siegePhase } from '../../src/simulation/military-phase';
import { newGame } from '../helpers';

describe('Stadtmauern und Belagerung', () => {
  it('Mauer nur am Verwaltungssitz; fertige Stufen erhöhen die Befestigung; Steinmauer kostet Stein', () => {
    const st = newGame('walls');
    const p = Object.values(st.provinces).find((x) => x.ownerId === 'k1' && x.id !== st.realms.k1.capitalProvinceId)!;
    const other = p.tiles.find((t) => t !== p.seatTile)!;
    expect(issue(st, 'k1', { type: 'BUILD_STRUCTURE', provinceId: p.id, tile: other, building: 'walls' }).ok).toBe(false);
    expect(issue(st, 'k1', { type: 'BUILD_STRUCTURE', provinceId: p.id, tile: p.seatTile, building: 'walls' }).ok).toBe(true);
    expect(fortLevelOf(st, p.id)).toBe(p.fortLevel); // im Bau: noch keine Wirkung
    const w = Object.values(st.buildings).find((b) => b.type === 'walls')!;
    w.buildMonthsLeft = 0;
    expect(fortLevelOf(st, p.id)).toBe(p.fortLevel + 1);
    expect(upgradeCost('walls', 1).stone).toBeGreaterThan(100);
    Object.assign(st.realms.k1.resources, { gold: 2000, wood: 500, stone: 1000, iron: 100 });
    expect(issue(st, 'k1', { type: 'UPGRADE_STRUCTURE', buildingId: w.id }).ok).toBe(true);
    expect(fortLevelOf(st, p.id)).toBe(p.fortLevel + 1); // während des Ausbaus gilt die alte Stufe
    expect(checkInvariants(st)).toEqual([]);
  });
  it('Belagerung dauert je Mauerstufe länger; gestürmte Steinmauer verliert eine Stufe', () => {
    const st = newGame('siege-walls');
    const enemy = 'k2';
    const p = Object.values(st.provinces).find((x) => x.ownerId === enemy && x.id !== st.realms[enemy].capitalProvinceId)!;
    st.buildings.bw = { id: 'bw', type: 'walls', realmId: enemy, provinceId: p.id, tile: p.seatTile, level: 2, workers: 0, buildMonthsLeft: 0, upgrading: false, paid: { gold: 0, food: 0, wood: 0, stone: 0, iron: 0 } };
    declareWar(st, 'k1', enemy);
    for (const a of Object.values(st.armies)) if (a.tile === p.seatTile) delete st.armies[a.id];
    const army = Object.values(st.armies).find((a) => a.ownerId === 'k1')!;
    army.tile = p.seatTile;
    army.path = [];
    const needed = 1 + fortLevelOf(st, p.id);
    for (let m = 1; m < needed; m++) { siegePhase(st); expect(p.controllerId).toBe(enemy); }
    siegePhase(st);
    expect(p.controllerId).toBe('k1');
    expect(st.buildings.bw.level).toBe(1);
  });
});
