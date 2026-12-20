import { describe, expect, it } from 'vitest';
import { issue } from '../../src/core/commands';
import { checkInvariants } from '../../src/core/invariants';
import { realmsBorder } from '../../src/core/queries';
import { createRngState } from '../../src/core/rng';
import { emptyUnits } from '../../src/data/units';
import { neutralSide, resolveBattle, type Side } from '../../src/military/combat';
import { findPath, canEnter } from '../../src/military/pathfinding';
import { applyPeace, declareWar } from '../../src/military/war';
import { neighborIndices } from '../../src/core/hex';
import { TERRAIN } from '../../src/data/terrain';
import { advanceTurn } from '../../src/simulation/turn';
import { clone, newGame } from '../helpers';

const side = (realmId: string, u: Partial<ReturnType<typeof emptyUnits>>, morale = 0.7): Side => ({ realmId, units: { ...emptyUnits(), ...u }, morale, supplied: true, command: 1 });

describe('Wegfindung', () => {
  it('Pfade sind zusammenhängend und meiden Wasser', () => {
    const st = newGame('path');
    const from = st.provinces[st.realms.k1.capitalProvinceId].seatTile;
    for (const p of Object.values(st.provinces)) {
      if (p.ownerId && p.ownerId !== 'k1') continue;
      const path = findPath(st, 'k1', from, p.seatTile);
      if (!path) continue;
      let prev = from;
      for (const t of path) {
        expect(neighborIndices(st.world, prev)).toContain(t);
        expect(TERRAIN[st.tiles[t].terrain].moveCost).not.toBeNull();
        prev = t;
      }
    }
  });
  it('fremdes Gebiet ist ohne Krieg gesperrt', () => {
    const st = newGame('path2');
    const foreign = st.provinces[st.realms.k2.capitalProvinceId].seatTile;
    expect(canEnter(st, 'k1', foreign)).toBe(false);
  });
});

describe('Kampfsystem', () => {
  it('Verluste liegen zwischen 0 und der Truppenstärke; Ergebnis ist reproduzierbar', () => {
    const st = newGame('cb');
    const tile = st.provinces[st.realms.k1.capitalProvinceId].tiles[1];
    for (let i = 0; i < 50; i++) {
      st.rng = createRngState(`k${i}`);
      const a = side('k1', { militia: 10 + i, archers: i % 7 * 3 });
      const d = side('k2', { spearmen: 5 + (i * 3) % 40, light_cavalry: i % 5 });
      const r1 = resolveBattle(st, tile, a, d, i % 2);
      st.rng = createRngState(`k${i}`);
      const r2 = resolveBattle(st, tile, a, d, i % 2);
      expect(r1.report.attackerLosses).toBe(r2.report.attackerLosses);
      expect(r1.report.attackerLosses).toBeGreaterThanOrEqual(0);
      expect(r1.report.attackerLosses).toBeLessThanOrEqual(r1.report.attackerStart);
      expect(r1.report.defenderLosses).toBeLessThanOrEqual(r1.report.defenderStart);
      expect(r1.report.phases).toBeLessThanOrEqual(4);
      expect(r1.report.factors.length).toBeGreaterThan(0);
    }
  });
  it('Speerträger kontern Kavallerie, ohne automatischen Sieg', () => {
    const st = newGame('cb2');
    const tile = st.provinces[st.realms.k1.capitalProvinceId].seatTile;
    let spearWins = 0;
    for (let i = 0; i < 30; i++) {
      st.rng = createRngState(`s${i}`);
      const r = resolveBattle(st, tile, side('k1', { light_cavalry: 40 }), side('k2', { spearmen: 40 }), 0);
      if (!r.attackerWon) spearWins++;
    }
    expect(spearWins).toBeGreaterThan(15);
    st.rng = createRngState('big');
    const r = resolveBattle(st, tile, side('k1', { light_cavalry: 200 }), side('k2', { spearmen: 20 }), 0);
    expect(r.attackerWon).toBe(true);
  });
  it('Neutrales Aufgebot ist ein gültiger Gegner', () => {
    const st = newGame('cb3');
    const r = resolveBattle(st, 0, side('k1', { militia: 60 }), neutralSide(12), 0);
    expect(r.report.defenderId).toBeNull();
  });
});

describe('Krieg, Besatzung und Frieden', () => {
  function setupWar() {
    const st = newGame('war');
    const ids = Object.keys(st.realms).filter((k) => k !== 'k1');
    // Grenze herstellen: eine Provinz von k2 an k1 angrenzen lassen, falls nötig über Übergabe
    let enemy = ids.find((id) => realmsBorder(st, 'k1', id));
    if (!enemy) enemy = ids[0];
    return { st, enemy };
  }
  it('Besetzung ändert nicht den Eigentümer; Friedensvertrag überträgt', () => {
    const { st, enemy } = setupWar();
    const war = declareWar(st, 'k1', enemy);
    const target = Object.values(st.provinces).find((p) => p.ownerId === enemy && p.id !== st.realms[enemy].capitalProvinceId)!;
    target.controllerId = 'k1';
    expect(target.ownerId).toBe(enemy);
    const s2 = clone(st);
    applyPeace(st, st.wars[war.id], 'k1', 'cede');
    expect(target.ownerId).toBe('k1');
    expect(Object.values(st.buildings).filter((b) => b.provinceId === target.id).every((b) => b.realmId === 'k1')).toBe(true);
    expect(checkInvariants(st)).toEqual([]);
    applyPeace(s2, s2.wars[war.id], 'k1', 'white');
    expect(s2.provinces[target.id].ownerId).toBe(enemy);
    expect(s2.provinces[target.id].controllerId).toBe(enemy);
  });
  it('Waffenstillstand verhindert sofortigen neuen Krieg', () => {
    const { st, enemy } = setupWar();
    const war = declareWar(st, 'k1', enemy);
    applyPeace(st, war, 'k1', 'white');
    const r = issue(st, 'k1', { type: 'DECLARE_WAR', targetRealmId: enemy });
    expect(r.ok).toBe(false);
  });
  it('Landnahme: Armee besiegt Aufgebot und nimmt herrenlose Provinz in Besitz', () => {
    const st = newGame('annex');
    const army = Object.values(st.armies).find((a) => a.ownerId === 'k1')!;
    army.units.militia = 150;
    army.levies = { [st.realms.k1.capitalProvinceId]: 150 };
    st.provinces[st.realms.k1.capitalProvinceId].drafted = 150;
    st.provinces[st.realms.k1.capitalProvinceId].population = 600;
    const free = Object.values(st.provinces).filter((p) => !p.ownerId)
      .map((p) => ({ p, path: findPath(st, 'k1', army.tile, p.seatTile) })).filter((x) => x.path).sort((a, b) => a.path!.length - b.path!.length)[0];
    expect(issue(st, 'k1', { type: 'MOVE_ARMY', armyId: army.id, targetTile: free.p.seatTile }).ok).toBe(true);
    for (let i = 0; i < 12 && free.p.ownerId !== 'k1'; i++) { st.pendingEvents = []; advanceTurn(st); }
    expect(free.p.ownerId).toBe('k1');
    expect(free.p.neutralGarrison).toBe(0);
    expect(checkInvariants(st)).toEqual([]);
  });
});
