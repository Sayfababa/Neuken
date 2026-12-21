// Ereignisse entstehen nur aus tatsächlichen Spielsituationen (Bedingungen) und besitzen Abklingzeiten.
import { addChronicle, armySize, atWar, ownedProvinces, provinceNeighbors, realmArmies, realmWars, seasonOf } from '../core/queries';
import type { GameState, Realm } from '../core/types';
import { addMemory } from '../characters/create';
import { opinionOf } from '../characters/family';
import { realmBuildings } from '../economy/production';

export type EventParams = Record<string, string | number>;

export interface EventOption {
  label: string;
  effects: (s: GameState, r: Realm, p: EventParams) => string;
  blocker?: (s: GameState, r: Realm, p: EventParams) => string | null;
  apply: (s: GameState, r: Realm, p: EventParams) => void;
  aiWeight: (s: GameState, r: Realm, p: EventParams) => number;
}

export interface EventDef {
  id: string;
  category: 'Natur' | 'Wirtschaft' | 'Gesellschaft' | 'Politik' | 'Krieg' | 'Diplomatie';
  title: string;
  text: (s: GameState, r: Realm, p: EventParams) => string;
  /** Liefert Parameter, wenn die Voraussetzungen erfüllt sind, sonst null. */
  condition: (s: GameState, r: Realm) => EventParams | null;
  probability: number; // je Monat bei erfüllter Bedingung
  cooldown: number;    // Monate
  options: EventOption[];
}

const farms = (s: GameState, r: Realm) => realmBuildings(s, r.id).filter((b) => b.type === 'farm' && b.buildMonthsLeft === 0).length;
const clampStab = (r: Realm, d: number) => { r.stability = Math.max(0, Math.min(100, r.stability + d)); };

export const EVENTS: EventDef[] = [
  {
    id: 'bad_harvest', category: 'Natur', title: 'Eine schlechte Ernte',
    text: (_s, _r, p) => `Hagel und Fäulnis haben die Felder heimgesucht. Die Speicher verlieren ${p.loss} Nahrung. Die Bauern blicken bang auf den Winter.`,
    condition: (s, r) => (seasonOf(s.turn) === 'autumn' && farms(s, r) >= 1 && r.resources.food >= 100
      ? { loss: Math.max(40, Math.floor(r.resources.food * 0.2)) } : null),
    probability: 0.12, cooldown: 24,
    options: [
      { label: 'Die Krone hilft den Dörfern', effects: (_s, _r, p) => `−${p.loss} Nahrung, −60 Gold`,
        blocker: (_s, r) => (r.resources.gold < 60 ? 'Zu wenig Gold (60 benötigt).' : null),
        apply: (_s, r, p) => { r.resources.food -= Number(p.loss); r.resources.gold -= 60; }, aiWeight: (_s, r) => (r.resources.gold > 300 ? 2 : 0.5) },
      { label: 'Die Bauern müssen es tragen', effects: (_s, _r, p) => `−${p.loss} Nahrung, −6 Stabilität`,
        apply: (_s, r, p) => { r.resources.food -= Number(p.loss); clampStab(r, -6); }, aiWeight: () => 1 },
    ],
  },
  {
    id: 'wealthy_merchant', category: 'Wirtschaft', title: 'Ein wohlhabender Kaufmann',
    text: () => 'Ein Kaufmann aus der Ferne bittet um ein Handelsprivileg für seine Waren. Er bietet einen großzügigen Betrag, doch der heimische Adel sieht Fremde ungern bevorzugt.',
    condition: (s, r) => (realmBuildings(s, r.id).some((b) => b.type === 'market' && b.buildMonthsLeft === 0) ? {} : null),
    probability: 0.1, cooldown: 30,
    options: [
      { label: 'Privileg gewähren', effects: () => '+150 Gold, −3 Stabilität',
        apply: (_s, r) => { r.resources.gold += 150; clampStab(r, -3); }, aiWeight: (_s, r) => (r.stability > 60 ? 2 : 0.5) },
      { label: 'Höflich ablehnen', effects: () => '+1 Prestige',
        apply: (_s, r) => { r.prestige += 1; }, aiWeight: () => 1 },
    ],
  },
  {
    id: 'border_famine', category: 'Gesellschaft', title: 'Hunger im Grenzland',
    text: (_s, _r, p) => `Die Vorräte reichen nicht. Im letzten Monat fehlten ${p.shortage} Nahrung, die Menschen in den Grenzdörfern hungern.`,
    condition: (_s, r) => (r.foodShortage > 0 ? { shortage: r.foodShortage } : null),
    probability: 0.7, cooldown: 6,
    options: [
      { label: 'Getreide aus der Schatzkammer kaufen', effects: (_s, _r, p) => `bis zu ${Number(p.shortage) * 2} Gold für ${p.shortage} Nahrung`,
        blocker: (_s, r, p) => (r.resources.gold < Number(p.shortage) * 2 ? `Zu wenig Gold (${Number(p.shortage) * 2} benötigt).` : null),
        apply: (_s, r, p) => { r.resources.gold -= Number(p.shortage) * 2; r.resources.food += Number(p.shortage); }, aiWeight: () => 3 },
      { label: 'Abwarten und beten', effects: () => '−5 Stabilität',
        apply: (_s, r) => clampStab(r, -5), aiWeight: () => 1 },
    ],
  },
  {
    id: 'peasant_petition', category: 'Politik', title: 'Die Bittschrift der Bauern',
    text: () => 'Vertreter der Dörfer überreichen eine Bittschrift: Die Abgaben seien zu hoch, das Land zu unruhig. Sie bitten um einen Nachlass.',
    condition: (_s, r) => (r.stability < 60 ? {} : null),
    probability: 0.15, cooldown: 18,
    options: [
      { label: 'Steuernachlass gewähren', effects: () => '−80 Gold, +6 Stabilität',
        blocker: (_s, r) => (r.resources.gold < 80 ? 'Zu wenig Gold (80 benötigt).' : null),
        apply: (_s, r) => { r.resources.gold -= 80; clampStab(r, 6); }, aiWeight: () => 2 },
      { label: 'Die Bittschrift zurückweisen', effects: () => '−3 Stabilität, −2 Legitimität',
        apply: (_s, r) => { clampStab(r, -3); r.legitimacy = Math.max(0, r.legitimacy - 2); }, aiWeight: () => 1 },
    ],
  },
  {
    id: 'good_harvest', category: 'Natur', title: 'Eine reiche Ernte',
    text: () => 'Die Ähren stehen schwer auf den Feldern, die Scheunen füllen sich. Das Volk erwartet ein Erntefest.',
    condition: (s, r) => ((seasonOf(s.turn) === 'summer' || seasonOf(s.turn) === 'autumn') && farms(s, r) >= 2 && r.foodShortage === 0 ? {} : null),
    probability: 0.08, cooldown: 24,
    options: [
      { label: 'Ein Erntefest ausrichten', effects: () => '+100 Nahrung, −30 Gold, +3 Stabilität',
        blocker: (_s, r) => (r.resources.gold < 30 ? 'Zu wenig Gold (30 benötigt).' : null),
        apply: (_s, r) => { r.resources.food += 100; r.resources.gold -= 30; clampStab(r, 3); }, aiWeight: (_s, r) => (r.stability < 70 ? 2 : 1) },
      { label: 'Alles einlagern', effects: () => '+150 Nahrung',
        apply: (_s, r) => { r.resources.food += 150; }, aiWeight: () => 1 },
    ],
  },
  {
    id: 'veteran_captain', category: 'Krieg', title: 'Ein bewährter Hauptmann',
    text: () => 'Ein Unteroffizier hat sich in den jüngsten Kämpfen ausgezeichnet. Die Truppe verehrt ihn.',
    condition: (s, r) => {
      if (realmWars(s, r.id).length === 0) return null;
      const won = s.battles.some((b) => b.winnerId === r.id && s.turn - b.turn <= 2);
      return won && realmArmies(s, r.id).some((a) => armySize(a) > 0) ? {} : null;
    },
    probability: 0.35, cooldown: 12,
    options: [
      { label: 'Zum Hauptmann ernennen', effects: () => '−50 Gold, Moral aller Armeen +0,15',
        blocker: (_s, r) => (r.resources.gold < 50 ? 'Zu wenig Gold (50 benötigt).' : null),
        apply: (s, r) => { r.resources.gold -= 50; for (const a of realmArmies(s, r.id)) a.morale = Math.min(1, a.morale + 0.15); }, aiWeight: () => 2 },
      { label: 'Mit einer Börse Gold belohnen', effects: () => '−30 Gold, +1 Prestige',
        blocker: (_s, r) => (r.resources.gold < 30 ? 'Zu wenig Gold (30 benötigt).' : null),
        apply: (_s, r) => { r.resources.gold -= 30; r.prestige += 1; }, aiWeight: () => 1 },
      { label: 'Vor der Truppe ehren', effects: () => 'Moral aller Armeen +0,05',
        apply: (s, r) => { for (const a of realmArmies(s, r.id)) a.morale = Math.min(1, a.morale + 0.05); }, aiWeight: () => 0.5 },
    ],
  },
  {
    id: 'refugees', category: 'Gesellschaft', title: 'Flüchtlinge an der Grenze',
    text: (_s, _r, p) => `Der Krieg in ${p.realm} treibt Familien über die Grenze. Sie bitten um Aufnahme.`,
    condition: (s, r) => {
      if (r.stability < 50 || r.resources.food < 200) return null;
      for (const p of ownedProvinces(s, r.id)) {
        for (const n of provinceNeighbors(s, p.id)) {
          const o = s.provinces[n].ownerId;
          if (o && o !== r.id && realmWars(s, o).length > 0 && !atWar(s, o, r.id)) return { realm: s.realms[o].name };
        }
      }
      return null;
    },
    probability: 0.1, cooldown: 24,
    options: [
      { label: 'Die Flüchtlinge aufnehmen', effects: () => '+40 Bevölkerung in der Hauptstadt, −60 Nahrung',
        apply: (s, r) => { s.provinces[r.capitalProvinceId].population += 40; r.resources.food -= 60; addChronicle(s, `${r.name} nahm Flüchtlinge auf.`, [r.id]); },
        aiWeight: (_s, r) => (r.resources.food > 400 ? 2 : 0.5) },
      { label: 'Die Grenze schließen', effects: () => '−1 Prestige',
        apply: (_s, r) => { r.prestige = Math.max(0, r.prestige - 1); }, aiWeight: () => 1 },
    ],
  },
  {
    id: 'sibling_claim', category: 'Politik', title: 'Der Anspruch eines Geschwisters',
    text: (s, r, p) => {
      const c = s.characters[String(p.claimant)];
      return `${c.firstName}, ${c.gender === 'female' ? 'Schwester' : 'Bruder'} von ${s.characters[r.rulerId].firstName}, wurde bei der Erbfolge übergangen und sammelt Unzufriedene am Hof. ${c.gender === 'female' ? 'Sie' : 'Er'} fordert Entschädigung.`;
    },
    condition: (s, r) => {
      const ruler = s.characters[r.rulerId];
      const c = Object.values(s.characters).find((x) => x.alive && x.courtId === r.id && x.dynastyId === ruler.dynastyId && x.id !== ruler.id
        && x.memories.some((m) => m.type === 'heir_passed_over' && m.targetId === ruler.id) && opinionOf(x, ruler.id) <= -10);
      return c ? { claimant: c.id } : null;
    },
    probability: 0.12, cooldown: 30,
    options: [
      { label: 'Mit Gold und Ehren abfinden', effects: () => '−150 Gold, +2 Legitimität, versöhnt',
        blocker: (_s, r) => (r.resources.gold < 150 ? 'Zu wenig Gold (150 benötigt).' : null),
        apply: (s, r, p) => { r.resources.gold -= 150; r.legitimacy = Math.min(90, r.legitimacy + 2); addMemory(s, s.characters[String(p.claimant)], 'claim_appeased', r.rulerId, r.rulerId, 40, 0.1); },
        aiWeight: (_s, r) => (r.resources.gold > 400 ? 2 : 0.5) },
      { label: 'Vom Hof verbannen', effects: () => '−2 Prestige, −2 Stabilität; verlässt das Reich',
        apply: (s, r, p) => {
          const c = s.characters[String(p.claimant)];
          addMemory(s, c, 'exiled', r.rulerId, r.rulerId, -50, 0.05);
          const others = Object.values(s.realms).filter((x) => x.alive && x.id !== r.id).sort((a, b) => (a.id < b.id ? -1 : 1));
          c.courtId = others.length ? others[s.turn % others.length].id : null;
          const sp = c.spouseId ? s.characters[c.spouseId] : null;
          if (sp?.alive && sp.courtId === r.id && !Object.values(s.realms).some((x) => x.rulerId === sp.id)) sp.courtId = c.courtId;
          r.prestige = Math.max(0, r.prestige - 2); clampStab(r, -2);
          addChronicle(s, `${c.firstName} wurde aus ${r.name} verbannt.`, [r.id]);
        },
        aiWeight: (s, r) => (s.characters[r.rulerId].traits.includes('cruel') || s.characters[r.rulerId].traits.includes('paranoid') ? 2 : 1) },
      { label: 'Die Forderung übergehen', effects: () => '−4 Stabilität, −3 Legitimität',
        apply: (s, r, p) => { clampStab(r, -4); r.legitimacy = Math.max(0, r.legitimacy - 3); addMemory(s, s.characters[String(p.claimant)], 'claim_rejected', r.rulerId, r.rulerId, -20, 0.1); },
        aiWeight: () => 0.8 },
    ],
  },
  {
    id: 'succession_question', category: 'Politik', title: 'Die Frage der Erbfolge',
    text: (s, r) => `${s.characters[r.rulerId].firstName} ist nicht mehr jung, und ein erwachsener Erbe fehlt. Der Hof fürchtet eine Regentschaft und flüstert über die Zukunft des Hauses.`,
    condition: (s, r) => {
      const ruler = s.characters[r.rulerId];
      if (Math.floor((s.turn - ruler.birthTurn) / 12) < 50) return null;
      const heirAdult = ruler.childIds.some((id) => { const k = s.characters[id]; return k?.alive && k.dynastyId === ruler.dynastyId && s.turn - k.birthTurn >= 16 * 12; });
      return heirAdult ? null : {};
    },
    probability: 0.1, cooldown: 60,
    options: [
      { label: 'Einen Hofmeister zur Erziehung bestellen', effects: () => '−80 Gold, +5 Legitimität',
        blocker: (_s, r) => (r.resources.gold < 80 ? 'Zu wenig Gold (80 benötigt).' : null),
        apply: (_s, r) => { r.resources.gold -= 80; r.legitimacy = Math.min(90, r.legitimacy + 5); }, aiWeight: () => 2 },
      { label: 'Auf die Vorsehung vertrauen', effects: () => '−2 Stabilität',
        apply: (_s, r) => clampStab(r, -2), aiWeight: () => 1 },
    ],
  },
];

/** Friedensangebot einer KI an den Spieler: wird nicht zufällig, sondern von der KI ausgelöst. */
export const PEACE_OFFER_ID = 'peace_offer';
export const TREATY_OFFER_ID = 'treaty_offer';
/** Ereignisse, die Gesandte vorlegen (keine Zufallsereignisse) */
export const DIPLOMATIC_EVENT_IDS = [PEACE_OFFER_ID, TREATY_OFFER_ID];
