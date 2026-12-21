// Ereignis-Engine: Auslösung (Phase 15), Entscheidungen (Command CHOOSE_EVENT_OPTION).
import { rand } from '../core/rng';
import { addNotice, compareIds, newId } from '../core/queries';
import type { GameState, PendingEvent, Realm } from '../core/types';
import { DIPLOMATIC_EVENT_IDS, EVENTS, PEACE_OFFER_ID, TREATY_OFFER_ID, type EventDef } from '../data/events';
import { TREATIES } from '../data/politics';
import { applyPeace, goalFor } from '../military/war';
import { signTreaty, treatyBlocker } from '../politics/diplomacy';
import type { TreatyType } from '../core/types';

export interface ResolvedOption { label: string; effects: string; blocker: string | null }
export interface ResolvedEvent { uid: string; title: string; category: string; text: string; options: ResolvedOption[] }

function eventDef(id: string): EventDef | undefined {
  return EVENTS.find((e) => e.id === id);
}

export function describeEvent(state: GameState, ev: PendingEvent): ResolvedEvent {
  const realm = state.realms[ev.realmId];
  if (ev.eventId === PEACE_OFFER_ID) {
    const from = state.realms[String(ev.params.from)];
    const cede = ev.params.terms === 'cede';
    const war = state.wars[String(ev.params.warId)];
    const goal = war ? goalFor(war, from.id) : 'border_conquest';
    const demand: Record<string, string> = {
      border_conquest: 'und verlangen alle von ihnen besetzten Provinzen',
      reconquest: 'und verlangen die von ihnen beanspruchten Provinzen zurück',
      tribute: 'und verlangen einen Tribut in Gold',
      trade_rights: 'und verlangen Handelsrechte und 50 Gold',
      alliance_defense: '',
    };
    const PAY: Record<string, string> = {
      border_conquest: 'Besetzte Provinzen werden abgetreten', reconquest: 'Beanspruchte Provinzen werden abgetreten',
      tribute: 'Ihr zahlt Tribut in Gold', trade_rights: 'Handelsvertrag und 50 Gold', alliance_defense: 'Alle Besetzungen enden',
    };
    return {
      uid: ev.uid, title: 'Ein Friedensangebot', category: 'Diplomatie',
      text: `Gesandte aus ${from.name} bieten Frieden an${cede && demand[goal] ? ' ' + demand[goal] : ' ohne Forderungen'}.`,
      options: [
        { label: 'Frieden annehmen', effects: cede ? PAY[goal] : 'Alle Besetzungen enden', blocker: war ? null : 'Der Krieg ist bereits beendet.' },
        { label: 'Ablehnen und weiterkämpfen', effects: 'Der Krieg geht weiter', blocker: null },
      ],
    };
  }
  if (ev.eventId === TREATY_OFFER_ID) {
    const from = state.realms[String(ev.params.from)];
    const type = String(ev.params.treaty) as TreatyType;
    const def = TREATIES[type];
    const dur = def.months ? `für ${Math.round(def.months / 12)} Jahre` : 'auf unbestimmte Zeit';
    return {
      uid: ev.uid, title: `Angebot: ${def.name}`, category: 'Diplomatie',
      text: `Gesandte aus ${from.name} bieten einen ${def.name} ${dur} an. ${def.text}`,
      options: [
        { label: 'Vertrag annehmen', effects: `Beziehung +${def.signOpinion}`, blocker: from.alive ? treatyBlocker(state, from.id, realm.id, type) : 'Das Reich besteht nicht mehr.' },
        { label: 'Höflich ablehnen', effects: 'Kein Vertrag', blocker: null },
      ],
    };
  }
  const def = eventDef(ev.eventId)!;
  return {
    uid: ev.uid, title: def.title, category: def.category, text: def.text(state, realm, ev.params),
    options: def.options.map((o) => ({ label: o.label, effects: o.effects(state, realm, ev.params), blocker: o.blocker?.(state, realm, ev.params) ?? null })),
  };
}

export function applyEventOption(state: GameState, actorId: string, uid: string, index: number): { ok: boolean; error?: string; info?: string } {
  const ev = state.pendingEvents.find((e) => e.uid === uid);
  if (!ev || ev.realmId !== actorId) return { ok: false, error: 'Ereignis nicht gefunden.' };
  const realm = state.realms[actorId];
  if (ev.eventId === PEACE_OFFER_ID) {
    if (index !== 0 && index !== 1) return { ok: false, error: 'Ungültige Wahl.' };
    state.pendingEvents = state.pendingEvents.filter((e) => e !== ev);
    const war = state.wars[String(ev.params.warId)];
    if (index === 0 && war) applyPeace(state, war, String(ev.params.from), ev.params.terms as 'white' | 'cede');
    return { ok: true, info: index === 0 ? 'Frieden geschlossen.' : 'Das Angebot wurde abgelehnt.' };
  }
  if (ev.eventId === TREATY_OFFER_ID) {
    if (index !== 0 && index !== 1) return { ok: false, error: 'Ungültige Wahl.' };
    const from = String(ev.params.from);
    const type = String(ev.params.treaty) as TreatyType;
    if (index === 0) {
      const block = state.realms[from]?.alive ? treatyBlocker(state, from, actorId, type) : 'Das Reich besteht nicht mehr.';
      if (block) return { ok: false, error: block };
    }
    state.pendingEvents = state.pendingEvents.filter((e) => e !== ev);
    if (index === 0) { signTreaty(state, from, actorId, type); return { ok: true, info: `${TREATIES[type].name} geschlossen.` }; }
    state.aiMemory[`${from}|treaty:${actorId}:${type}`] = state.turn;
    return { ok: true, info: 'Das Angebot wurde abgelehnt.' };
  }
  const def = eventDef(ev.eventId);
  const opt = def?.options[index];
  if (!def || !opt) return { ok: false, error: 'Ungültige Wahl.' };
  const block = opt.blocker?.(state, realm, ev.params);
  if (block) return { ok: false, error: block };
  opt.apply(state, realm, ev.params);
  for (const r of ['gold', 'food', 'wood', 'stone', 'iron'] as const) realm.resources[r] = Math.max(0, realm.resources[r]);
  state.pendingEvents = state.pendingEvents.filter((e) => e !== ev);
  return { ok: true, info: opt.effects(state, realm, ev.params) };
}

function aiChoose(state: GameState, realm: Realm, ev: PendingEvent): void {
  const def = eventDef(ev.eventId)!;
  let best = -1;
  let bestW = -Infinity;
  def.options.forEach((o, i) => {
    if (o.blocker?.(state, realm, ev.params)) return;
    const w = o.aiWeight(state, realm, ev.params);
    if (w > bestW) { bestW = w; best = i; }
  });
  if (best < 0) best = def.options.length - 1;
  applyEventOption(state, realm.id, ev.uid, best);
}

/** Phase 15: höchstens ein neues Ereignis je Reich und Monat. KI entscheidet sofort. */
export function eventPhase(state: GameState): void {
  for (const realm of Object.values(state.realms).sort((a, b) => compareIds(a.id, b.id))) {
    if (!realm.alive) continue;
    if (state.pendingEvents.some((e) => e.realmId === realm.id && !DIPLOMATIC_EVENT_IDS.includes(e.eventId))) continue;
    for (const def of EVENTS) {
      const key = `${realm.id}|${def.id}`;
      if ((state.eventCooldowns[key] ?? -1) > state.turn) continue;
      const params = def.condition(state, realm);
      if (!params) continue;
      if (rand(state.rng, 'events') >= def.probability) continue;
      const ev: PendingEvent = { uid: newId(state, 'e'), eventId: def.id, realmId: realm.id, turn: state.turn, params };
      state.eventCooldowns[key] = state.turn + def.cooldown;
      state.pendingEvents.push(ev);
      if (!realm.isPlayer) aiChoose(state, realm, ev);
      else addNotice(state, realm.id, `Ereignis: ${def.title}`, 'info');
      break;
    }
  }
}

export function offerPeaceToPlayer(state: GameState, fromId: string, warId: string, terms: 'white' | 'cede'): boolean {
  const player = state.playerRealmId;
  if (state.pendingEvents.some((e) => e.eventId === PEACE_OFFER_ID && e.params.warId === warId)) return false;
  state.pendingEvents.push({ uid: newId(state, 'e'), eventId: PEACE_OFFER_ID, realmId: player, turn: state.turn, params: { from: fromId, warId, terms } });
  addNotice(state, player, `${state.realms[fromId].name} bietet Frieden an.`, 'war');
  return true;
}

export function offerTreatyToPlayer(state: GameState, fromId: string, type: TreatyType): boolean {
  const player = state.playerRealmId;
  if (state.pendingEvents.some((e) => e.eventId === TREATY_OFFER_ID && e.params.from === fromId)) return false;
  state.pendingEvents.push({ uid: newId(state, 'e'), eventId: TREATY_OFFER_ID, realmId: player, turn: state.turn, params: { from: fromId, treaty: type } });
  addNotice(state, player, `${state.realms[fromId].name} bietet einen ${TREATIES[type].name} an.`, 'info');
  return true;
}

export function playerPending(state: GameState): PendingEvent[] {
  return state.pendingEvents.filter((e) => e.realmId === state.playerRealmId);
}

