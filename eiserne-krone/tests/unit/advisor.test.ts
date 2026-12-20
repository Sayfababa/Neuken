import { describe, expect, it } from 'vitest';
import { buildBlocker } from '../../src/core/commands';
import { advise } from '../../src/simulation/advisor';
import { newGame } from '../helpers';

describe('Kanzler (Ratgeber)', () => {
  it('rät zu Spielbeginn zu einem gültigen, konkreten Bau', () => {
    const st = newGame('adv');
    const list = advise(st);
    const first = list.find((a) => a.id === 'first-build')!;
    expect(first).toBeDefined();
    expect(first.target.kind).toBe('build');
    if (first.target.kind === 'build') {
      const pid = st.tiles[first.target.tile].provinceId!;
      expect(buildBlocker(st, 'k1', pid, first.target.tile, first.target.building)).toBeNull();
    }
    expect(list[list.length - 1].target.kind).toBe('endTurn');
  });
  it('warnt dringend vor Hunger und nennt die verbleibenden Monate', () => {
    const st = newGame('adv2');
    st.realms.k1.resources.food = 40;
    const a = advise(st)[0];
    expect(a.urgent).toBe(true);
    expect(a.text).toMatch(/Kornkammern|hungert/);
  });
  it('schlägt Landnahme mit einer ausreichend starken Armee vor', () => {
    const st = newGame('adv3');
    const army = Object.values(st.armies).find((x) => x.ownerId === 'k1')!;
    army.units.militia = 120;
    army.levies = { [st.realms.k1.capitalProvinceId]: 120 };
    st.provinces[st.realms.k1.capitalProvinceId].drafted = 120;
    for (const p of Object.values(st.provinces)) for (const t of p.tiles) if (!st.realms.k1.explored.includes(t)) st.realms.k1.explored.push(t);
    expect(advise(st).some((a) => a.id === 'expand')).toBe(true);
  });
  it('gibt nichts aus, wenn das Spiel verloren ist', () => {
    const st = newGame('adv4');
    st.victory.defeated = true;
    expect(advise(st)).toEqual([]);
  });
});
