import { describe, expect, it } from 'vitest';
import { issue } from '../../src/core/commands';
import { checkInvariants } from '../../src/core/invariants';
import { getRelation, realmsBorder } from '../../src/core/queries';
import type { GameState } from '../../src/core/types';
import { COUNCIL_ORDER } from '../../src/data/politics';
import { TREATY_OFFER_ID } from '../../src/data/events';
import { describeEvent, playerPending } from '../../src/events/engine';
import { realmBalance } from '../../src/economy/production';
import { canEnter } from '../../src/military/pathfinding';
import { applyPeace, declareWar, transferProvince } from '../../src/military/war';
import { councilEffects, councillor } from '../../src/politics/council';
import { signTreaty, treatyBetween } from '../../src/politics/diplomacy';
import { advanceTurn } from '../../src/simulation/turn';
import { parseSave } from '../../src/storage/validate';
import { newGame } from '../helpers';

/** Ein Nachbarreich des Spielers (k1) */
function neighbor(st: GameState): string {
  const find = () => Object.keys(st.realms).sort().find((r) => r !== 'k1' && st.realms[r].alive && realmsBorder(st, 'k1', r));
  // Zu Spielbeginn trennen oft herrenlose Provinzen die Reiche: dann nacheinander dem Spieler zuschlagen
  for (const p of Object.values(st.provinces).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (find()) break;
    if (p.ownerId) continue;
    p.ownerId = 'k1'; p.controllerId = 'k1';
    if (!find()) { p.ownerId = null; p.controllerId = null; }
  }
  for (const p of Object.values(st.provinces).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (find()) break;
    if (!p.ownerId) { p.ownerId = 'k1'; p.controllerId = 'k1'; }
  }
  const id = find();
  if (!id) throw new Error('kein Nachbar');
  return id;
}

describe('Königlicher Rat', () => {
  it('jedes Reich startet mit besetztem Rat aus erwachsenen Hofleuten; Invarianten halten', () => {
    const st = newGame('council-start');
    for (const r of Object.values(st.realms)) {
      const filled = COUNCIL_ORDER.filter((role) => councillor(st, r, role));
      expect(filled.length).toBeGreaterThanOrEqual(4);
      for (const role of filled) expect(councillor(st, r, role)!.courtId).toBe(r.id);
      expect(Object.values(r.council)).not.toContain(r.rulerId);
    }
    expect(checkInvariants(st)).toEqual([]);
  });
  it('Ernennung prüft Regeln; Entlassung kränkt; Schatzmeister erhöht die Steuern messbar', () => {
    const st = newGame('council-rules');
    const realm = st.realms.k1;
    expect(issue(st, 'k1', { type: 'APPOINT_COUNCILLOR', role: 'steward', characterId: realm.rulerId }).ok).toBe(false);
    const steward = councillor(st, realm, 'steward')!;
    const other = councillor(st, realm, 'marshal')!;
    expect(issue(st, 'k1', { type: 'APPOINT_COUNCILLOR', role: 'steward', characterId: other.id }).error).toContain('anderes Amt');
    steward.skills.administration = 15;
    steward.traits = [];
    steward.memories = [];
    const withSteward = realmBalance(st, 'k1').taxes;
    expect(councilEffects.tax(st, realm)).toBeCloseTo(0.1);
    expect(issue(st, 'k1', { type: 'APPOINT_COUNCILLOR', role: 'steward', characterId: null }).ok).toBe(true);
    expect(realm.council.steward).toBeNull();
    expect(steward.memories.some((m) => m.type === 'title_revoked')).toBe(true);
    expect(realmBalance(st, 'k1').taxes).toBeLessThan(withSteward);
    expect(checkInvariants(st)).toEqual([]);
  });
  it('stirbt ein Rat, wird das Amt frei und der Spieler erfährt es', () => {
    const st = newGame('council-death');
    const c = councillor(st, st.realms.k1, 'chancellor')!;
    c.alive = false; c.deathTurn = st.turn; // simulierter Tod außerhalb der Phase
    advanceTurn(st);
    expect(st.realms.k1.council.chancellor).toBeNull();
    expect(checkInvariants(st)).toEqual([]);
  });
});

describe('Verträge', () => {
  it('Nichtangriffspakt verhindert die Kriegserklärung; Kündigung kostet Beziehung und Prestige', () => {
    const st = newGame('treaty-pact');
    const n = neighbor(st);
    getRelation(st, 'k1', n).opinion = 60;
    const res = issue(st, 'k1', { type: 'PROPOSE_TREATY', targetRealmId: n, treaty: 'non_aggression' });
    expect(res.ok).toBe(true);
    expect(res.reasons?.length).toBeGreaterThan(0);
    expect(issue(st, 'k1', { type: 'DECLARE_WAR', targetRealmId: n }).error).toContain('Nichtangriffspakt');
    const pact = treatyBetween(st, 'k1', n, 'non_aggression')!;
    const op = getRelation(st, 'k1', n).opinion;
    const prestige = st.realms.k1.prestige;
    expect(issue(st, 'k1', { type: 'CANCEL_TREATY', treatyId: pact.id }).ok).toBe(true);
    expect(getRelation(st, 'k1', n).opinion).toBeLessThan(op);
    expect(st.realms.k1.prestige).toBeLessThanOrEqual(prestige);
    expect(issue(st, 'k1', { type: 'DECLARE_WAR', targetRealmId: n }).ok).toBe(true);
    expect(checkInvariants(st)).toEqual([]);
  });
  it('abgelehnte Angebote sperren dieselbe Anfrage für 6 Monate', () => {
    const st = newGame('treaty-reject');
    const n = neighbor(st);
    getRelation(st, 'k1', n).opinion = -80;
    const res = issue(st, 'k1', { type: 'PROPOSE_TREATY', targetRealmId: n, treaty: 'alliance' });
    expect(res.ok).toBe(false);
    expect(res.reasons?.some((r) => r.startsWith('Beziehung'))).toBe(true);
    expect(issue(st, 'k1', { type: 'PROPOSE_TREATY', targetRealmId: n, treaty: 'alliance' }).error).toContain('kürzlich');
  });
  it('Handelsvertrag bringt monatliches Gold; Zugangsvertrag öffnet fremdes Gebiet', () => {
    const st = newGame('treaty-trade');
    const n = neighbor(st);
    const before = realmBalance(st, 'k1');
    signTreaty(st, 'k1', n, 'trade');
    const after = realmBalance(st, 'k1');
    expect(after.trade).toBeGreaterThan(0);
    expect(after.net.gold).toBe(before.net.gold + after.trade);
    const tile = st.provinces[st.realms[n].capitalProvinceId].tiles.find((t) => canEnter(st, n, t))!;
    expect(canEnter(st, 'k1', tile)).toBe(false);
    signTreaty(st, 'k1', n, 'access');
    expect(canEnter(st, 'k1', tile)).toBe(true);
  });
  it('Geschenk kostet Gold und hebt die Beziehung; Wiederholung wirkt schwächer', () => {
    const st = newGame('gift');
    const n = neighbor(st);
    st.realms.k1.resources.gold = 500;
    const op = getRelation(st, 'k1', n).opinion;
    expect(issue(st, 'k1', { type: 'SEND_GIFT', targetRealmId: n }).ok).toBe(true);
    const first = getRelation(st, 'k1', n).opinion - op;
    expect(first).toBeGreaterThan(0);
    expect(st.realms.k1.resources.gold).toBe(400);
    const op2 = getRelation(st, 'k1', n).opinion;
    issue(st, 'k1', { type: 'SEND_GIFT', targetRealmId: n });
    expect(getRelation(st, 'k1', n).opinion - op2).toBeLessThan(first);
  });
  it('KI-Angebote an den Spieler erscheinen als Entscheidung und werden bei Annahme geschlossen', () => {
    const st = newGame('treaty-offer');
    const n = neighbor(st);
    expect(issue(st, n, { type: 'PROPOSE_TREATY', targetRealmId: 'k1', treaty: 'trade' }).ok).toBe(true);
    const ev = playerPending(st).find((e) => e.eventId === TREATY_OFFER_ID)!;
    expect(ev).toBeDefined();
    const d = describeEvent(st, ev);
    expect(d.options[0].blocker).toBeNull();
    expect(issue(st, 'k1', { type: 'CHOOSE_EVENT_OPTION', eventUid: ev.uid, optionIndex: 0 }).ok).toBe(true);
    expect(treatyBetween(st, 'k1', n, 'trade')).toBeDefined();
    expect(checkInvariants(st)).toEqual([]);
  });
});

describe('Bündnisse und Kriegsziele', () => {
  it('Verbündete stehen dem Angegriffenen bei; der Bündniskrieg endet mit dem Hauptkrieg', () => {
    const st = newGame('alliance');
    const n = neighbor(st);
    const ally = Object.keys(st.realms).sort().find((r) => r !== 'k1' && r !== n)!;
    signTreaty(st, n, ally, 'alliance');
    const war = declareWar(st, 'k1', n);
    const helper = Object.values(st.wars).find((w) => w.parentWarId === war.id)!;
    expect(helper).toBeDefined();
    expect(helper.attackerId).toBe(ally);
    expect(helper.defenderId).toBe('k1');
    expect(helper.goal).toBe('alliance_defense');
    expect(checkInvariants(st)).toEqual([]);
    applyPeace(st, war, 'k1', 'white');
    expect(Object.keys(st.wars)).toHaveLength(0);
    expect(checkInvariants(st)).toEqual([]);
  });
  it('Tribut: der Unterlegene zahlt Gold statt Land', () => {
    const st = newGame('tribute');
    const n = neighbor(st);
    st.realms[n].resources.gold = 1000;
    const war = declareWar(st, 'k1', n, 'tribute');
    const g = st.realms.k1.resources.gold;
    applyPeace(st, war, 'k1', 'cede');
    expect(st.realms.k1.resources.gold).toBeGreaterThan(g + 150);
    expect(st.realms[n].resources.gold).toBeLessThan(1000);
  });
  it('Abgetretene Provinzen hinterlassen einen Anspruch; erst er erlaubt die Rückeroberung', () => {
    const st = newGame('claims');
    const n = neighbor(st);
    expect(issue(st, 'k1', { type: 'DECLARE_WAR', targetRealmId: n, goal: 'reconquest' }).error).toContain('Anspruch');
    // eine Provinz abtreten, nach der die Reiche weiterhin aneinandergrenzen
    const p = Object.values(st.provinces).filter((x) => x.ownerId === 'k1' && x.id !== st.realms.k1.capitalProvinceId).find((x) => {
      x.ownerId = n; const ok = realmsBorder(st, 'k1', n); x.ownerId = 'k1'; return ok;
    })!;
    transferProvince(st, p.id, n);
    expect(p.claims.k1).toBeGreaterThan(st.turn);
    expect(issue(st, 'k1', { type: 'DECLARE_WAR', targetRealmId: n, goal: 'reconquest' }).error).toBeUndefined();
    expect(checkInvariants(st)).toEqual([]);
  });
});

describe('Spielstand-Migration 2 → 3', () => {
  it('ergänzt Rat, Verträge, Ansprüche und Kriegsziele und läuft weiter', () => {
    const st = newGame('mig3');
    declareWar(st, 'k1', neighbor(st));
    const raw = JSON.parse(JSON.stringify(st));
    raw.schemaVersion = 2;
    delete raw.treaties;
    for (const r of Object.values(raw.realms) as Record<string, unknown>[]) { delete r.council; delete r.chancellorTask; }
    for (const p of Object.values(raw.provinces) as Record<string, unknown>[]) delete p.claims;
    for (const w of Object.values(raw.wars) as Record<string, unknown>[]) { delete w.goal; delete w.parentWarId; }
    const text = JSON.stringify(raw);
    const loaded = parseSave(text);
    expect(loaded.schemaVersion).toBe(3);
    expect(loaded.treaties).toEqual({});
    expect(councillor(loaded, loaded.realms.k1, 'chancellor')).not.toBeNull();
    expect(Object.values(loaded.wars)[0].goal).toBe('border_conquest');
    expect(JSON.stringify(parseSave(text))).toBe(JSON.stringify(loaded));
    for (let i = 0; i < 6; i++) { loaded.pendingEvents = []; expect(advanceTurn(loaded).ok).toBe(true); }
    expect(checkInvariants(loaded)).toEqual([]);
  });
});
