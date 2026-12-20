import { describe, expect, it } from 'vitest';
import { issue } from '../../src/core/commands';
import { checkInvariants } from '../../src/core/invariants';
import { advanceTurn } from '../../src/simulation/turn';
import { parseSave, MAX_SAVE_BYTES } from '../../src/storage/validate';
import { clone, newGame } from '../helpers';

describe('Rundenwechsel', () => {
  it('gleicher Spielstand + gleiche Commands → identisches Ergebnis', () => {
    const a = newGame('det');
    const b = clone(a);
    for (const st of [a, b]) {
      issue(st, 'k1', { type: 'RECRUIT_UNITS', provinceId: st.realms.k1.capitalProvinceId, unit: 'militia', count: 20 });
      for (let i = 0; i < 30; i++) { st.pendingEvents = st.pendingEvents.filter((e) => e.realmId !== 'k1'); advanceTurn(st); }
    }
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
  it('ausstehende Entscheidung blockiert den Monatswechsel', () => {
    const st = newGame('pend');
    st.pendingEvents.push({ uid: 'e999', eventId: 'peasant_petition', realmId: 'k1', turn: 0, params: {} });
    const r = advanceTurn(st);
    expect(r.ok).toBe(false);
    expect(st.turn).toBe(0);
    expect(issue(st, 'k1', { type: 'CHOOSE_EVENT_OPTION', eventUid: 'e999', optionIndex: 1 }).ok).toBe(true);
    expect(advanceTurn(st).ok).toBe(true);
    expect(st.turn).toBe(1);
  });
  it('Kalender: 12 Runden = 1 Jahr', () => {
    const st = newGame('cal');
    for (let i = 0; i < 12; i++) { st.pendingEvents = st.pendingEvents.filter((e) => e.realmId !== 'k1'); advanceTurn(st); }
    expect(st.turn).toBe(12);
    expect(checkInvariants(st)).toEqual([]);
  });
});

describe('Speichern und Laden', () => {
  it('Spielstand übersteht Serialisierung verlustfrei', () => {
    const st = newGame('save');
    for (let i = 0; i < 6; i++) { st.pendingEvents = st.pendingEvents.filter((e) => e.realmId !== 'k1'); advanceTurn(st); }
    const loaded = parseSave(JSON.stringify(st));
    expect(JSON.stringify(loaded)).toBe(JSON.stringify(st));
    // nach dem Laden geht es identisch weiter
    const a = clone(st);
    for (const s of [a, loaded]) { s.pendingEvents = s.pendingEvents.filter((e) => e.realmId !== 'k1'); advanceTurn(s); }
    expect(JSON.stringify(a)).toBe(JSON.stringify(loaded));
  });
  it('ungültige Importe werden abgelehnt', () => {
    const st = newGame('save2');
    expect(() => parseSave('kein json')).toThrow(/JSON/);
    expect(() => parseSave(JSON.stringify({ ...st, schemaVersion: 99 }))).toThrow(/neueren/);
    expect(() => parseSave(JSON.stringify({ schemaVersion: 1 }))).toThrow(/unvollständig/);
    expect(() => parseSave('x'.repeat(MAX_SAVE_BYTES + 1))).toThrow(/groß/);
    const broken = clone(st);
    broken.realms.k1.capitalProvinceId = 'p9999';
    expect(() => parseSave(JSON.stringify(broken))).toThrow(/inkonsistent/);
    const neg = clone(st);
    neg.realms.k1.resources.gold = -5;
    expect(() => parseSave(JSON.stringify(neg))).toThrow();
  });
});
