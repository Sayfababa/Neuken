import { describe, expect, it } from 'vitest';
import { issue } from '../../src/core/commands';
import { checkInvariants } from '../../src/core/invariants';
import { armySize } from '../../src/core/queries';
import type { GameState } from '../../src/core/types';
import { BUILDINGS } from '../../src/data/buildings';
import { assignedWorkers, civilianWorkforce } from '../../src/economy/labor';
import { bookMonth, buildingYield, realmBalance } from '../../src/economy/production';
import { quote } from '../../src/economy/trade';
import { advanceTurn } from '../../src/simulation/turn';
import { tileAllows } from '../../src/world/generate';
import { clone, newGame } from '../helpers';

function freeFarmSite(st: GameState): { pid: string; tile: number } {
  for (const pid of Object.keys(st.provinces)) {
    const p = st.provinces[pid];
    if (p.ownerId !== 'k1') continue;
    for (const t of p.tiles) {
      if (t !== p.seatTile && tileAllows(st.tiles[t], 'farm') && !Object.values(st.buildings).some((b) => b.tile === t)) return { pid, tile: t };
    }
  }
  throw new Error('kein Bauplatz');
}

describe('Wirtschaft', () => {
  it('Buchung: Endbestand = Anfang + Produktion − Verbrauch; nie negativ; Fehlbedarf erfasst', () => {
    const st = newGame('eco');
    const r = st.realms.k1;
    const bal = realmBalance(st, 'k1');
    const before = { ...r.resources };
    bookMonth(st, 'k1');
    expect(r.resources.wood).toBe(before.wood + bal.production.wood);
    expect(r.resources.gold).toBe(before.gold + bal.production.gold + bal.taxes - bal.upkeep.buildings - bal.upkeep.soldiers);
    r.resources.food = 5;
    bookMonth(st, 'k1');
    expect(r.resources.food).toBeGreaterThanOrEqual(0);
    if (realmBalance(st, 'k1').net.food < -5) expect(r.foodShortage).toBeGreaterThan(0);
  });
  it('Lagergrenze begrenzt Bestände', () => {
    const st = newGame('eco2');
    st.realms.k1.resources.wood = 3999;
    bookMonth(st, 'k1');
    expect(st.realms.k1.resources.wood).toBeLessThanOrEqual(4000);
  });
  it('Produktion folgt Arbeitskräften und Jahreszeit', () => {
    const st = newGame('eco3');
    const farm = Object.values(st.buildings).find((b) => b.realmId === 'k1' && b.type === 'farm')!;
    const full = buildingYield(st, farm, 9).amount; // Oktober (Herbst)
    const winter = buildingYield(st, farm, 0).amount;
    expect(full).toBeGreaterThan(winter);
    farm.workers = 0;
    expect(buildingYield(st, farm, 9).amount).toBe(0);
  });
});

describe('Commands', () => {
  it('Bauauftrag bezahlt Kosten, ungültige Aufträge ändern nichts', () => {
    const st = newGame('cmd');
    const site = freeFarmSite(st);
    const snapshot = JSON.stringify(st);
    const bad = issue(st, 'k1', { type: 'BUILD_STRUCTURE', provinceId: site.pid, tile: st.provinces[site.pid].seatTile, building: 'farm' });
    expect(bad.ok).toBe(false);
    expect(JSON.stringify(st)).toBe(snapshot);
    st.realms.k1.resources.gold = 10;
    const poor = issue(st, 'k1', { type: 'BUILD_STRUCTURE', provinceId: site.pid, tile: site.tile, building: 'farm' });
    expect(poor.ok).toBe(false);
    expect(poor.error).toMatch(/fehlen/);
    st.realms.k1.resources.gold = 500;
    const ok = issue(st, 'k1', { type: 'BUILD_STRUCTURE', provinceId: site.pid, tile: site.tile, building: 'farm' });
    expect(ok.ok).toBe(true);
    expect(st.realms.k1.resources.gold).toBe(500 - BUILDINGS.farm.cost.gold!);
    const again = issue(st, 'k1', { type: 'BUILD_STRUCTURE', provinceId: site.pid, tile: site.tile, building: 'farm' });
    expect(again.ok).toBe(false); // Feld belegt: keine doppelte Ressourcennutzung
  });
  it('Bau wird nach der Bauzeit fertig', () => {
    const st = newGame('cmd2');
    const site = freeFarmSite(st);
    issue(st, 'k1', { type: 'BUILD_STRUCTURE', provinceId: site.pid, tile: site.tile, building: 'farm' });
    const b = Object.values(st.buildings).find((x) => x.tile === site.tile)!;
    for (let i = 0; i < BUILDINGS.farm.buildMonths; i++) { st.pendingEvents = []; advanceTurn(st); }
    expect(b.buildMonthsLeft).toBe(0);
    expect(b.workers).toBeGreaterThan(0);
  });
  it('Abbruch erstattet 75 %', () => {
    const st = newGame('cmd3');
    const site = freeFarmSite(st);
    issue(st, 'k1', { type: 'BUILD_STRUCTURE', provinceId: site.pid, tile: site.tile, building: 'farm' });
    const b = Object.values(st.buildings).find((x) => x.tile === site.tile)!;
    const gold = st.realms.k1.resources.gold;
    expect(issue(st, 'k1', { type: 'CANCEL_CONSTRUCTION', buildingId: b.id }).ok).toBe(true);
    expect(st.realms.k1.resources.gold).toBe(gold + Math.floor(BUILDINGS.farm.cost.gold! * 0.75));
    expect(st.buildings[b.id]).toBeUndefined();
  });
  it('Doppelte Ausführung desselben Commands wird verhindert', async () => {
    const st = newGame('cmd4');
    const { makeCommand, dispatch } = await import('../../src/core/commands');
    const c = makeCommand(st, 'k1', { type: 'TRADE_RESOURCE', resource: 'wood', amount: 10, direction: 'sell' });
    expect(dispatch(st, c).ok).toBe(true);
    expect(dispatch(st, c).ok).toBe(false);
  });
});

describe('Arbeitskräfte und Rekrutierung', () => {
  it('Rekrutierung entzieht Arbeitskräfte, Demobilisierung gibt sie zurück', () => {
    const st = newGame('lab');
    const cap = st.provinces[st.realms.k1.capitalProvinceId];
    const civBefore = civilianWorkforce(cap);
    const pop = cap.population;
    expect(issue(st, 'k1', { type: 'RECRUIT_UNITS', provinceId: cap.id, unit: 'militia', count: 40 }).ok).toBe(true);
    expect(civilianWorkforce(cap)).toBe(civBefore - 40);
    expect(cap.population).toBe(pop); // keine zusätzliche Bevölkerung
    expect(assignedWorkers(st, cap)).toBeLessThanOrEqual(civilianWorkforce(cap));
    st.pendingEvents = [];
    advanceTurn(st);
    const army = Object.values(st.armies).find((a) => a.ownerId === 'k1')!;
    expect(armySize(army)).toBe(70);
    st.pendingEvents = [];
    expect(issue(st, 'k1', { type: 'DISBAND_ARMY', armyId: army.id }).ok).toBe(true);
    expect(cap.drafted).toBe(0);
    expect(checkInvariants(st)).toEqual([]);
  });
  it('Speerträger brauchen eine Kaserne', () => {
    const st = newGame('lab2');
    const r = issue(st, 'k1', { type: 'RECRUIT_UNITS', provinceId: st.realms.k1.capitalProvinceId, unit: 'spearmen', count: 10 });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/Kaserne/);
  });
  it('Manuelle Zuweisung kann die verfügbaren Arbeitskräfte nicht überschreiten', () => {
    const st = newGame('lab3');
    const farm = Object.values(st.buildings).find((b) => b.realmId === 'k1' && b.type === 'farm')!;
    expect(issue(st, 'k1', { type: 'ASSIGN_WORKERS', buildingId: farm.id, workers: 9999 }).ok).toBe(false);
    expect(issue(st, 'k1', { type: 'ASSIGN_WORKERS', buildingId: farm.id, workers: 10 }).ok).toBe(true);
    expect(st.realms.k1.laborMode).toBe('manual');
    expect(farm.workers).toBe(10);
  });
});

describe('Handel', () => {
  it('Kauf und sofortiger Rückverkauf bringen keinen Gewinn', () => {
    const st = newGame('trade');
    st.realms.k1.resources.gold = 5000;
    for (const amount of [10, 100, 500]) {
      const s2 = clone(st);
      const g0 = s2.realms.k1.resources.gold;
      expect(issue(s2, 'k1', { type: 'TRADE_RESOURCE', resource: 'iron', amount, direction: 'buy' }).ok).toBe(true);
      expect(issue(s2, 'k1', { type: 'TRADE_RESOURCE', resource: 'iron', amount, direction: 'sell' }).ok).toBe(true);
      expect(s2.realms.k1.resources.gold).toBeLessThan(g0);
    }
  });
  it('Preise sind begrenzt und Verkauf liegt unter Kauf', () => {
    const st = newGame('trade2');
    expect(quote(st, 'k1', 'food', 100, 'sell').total).toBeLessThan(quote(st, 'k1', 'food', 100, 'buy').total);
    st.market.food = 50;
    expect(quote(st, 'k1', 'food', 1, 'buy').unit).toBeLessThan(10);
  });
});

describe('Ereignisdaten', () => {
  it('jedes Ereignis hat eine Option ohne Voraussetzungen (kein Blockieren bei leerer Kasse)', async () => {
    const { EVENTS } = await import('../../src/data/events');
    for (const e of EVENTS) expect(e.options.some((o) => !o.blocker), e.id).toBe(true);
  });
});
