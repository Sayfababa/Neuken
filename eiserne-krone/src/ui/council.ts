// Ansicht „Rat“: Königlicher Rat (Ämter, Wirkung, Ernennung) und Diplomatie (Beziehungen, Verträge, Geschenke).
import { warBlocker } from '../core/commands';
import { compareIds, getRelation, ownedProvinces, playerRealm, realmsBorder } from '../core/queries';
import type { CouncilRole, GameState, Realm } from '../core/types';
import { SKILL_NAMES } from '../data/dynasty';
import { kingdomById } from '../data/kingdoms';
import { COUNCIL, COUNCIL_ORDER, POLITICS, roleTitle, TREATIES, TREATY_ORDER, WAR_GOAL_ORDER, WAR_GOALS } from '../data/politics';
import { ageOf, effectiveSkill, opinionOf } from '../characters/family';
import { marriageTie } from '../characters/marriage';
import { councilBlocker, councilCandidates, councilEffects, councillor } from '../politics/council';
import { evaluateTreaty, giftBlocker, partnerOf, treatiesOf, treatyBlocker } from '../politics/diplomacy';
import { esc, signed } from './dom';
import { crestSvg } from './heraldry';
import { icon } from './icons';
import { portraitSvg } from './portrait';
import { nameLink } from './dynasty';

export type CouncilSub = 'council' | 'diplomacy';

const pct = (v: number) => `${Math.round(v * 100)} %`;

/** Aktuelle, gemessene Wirkung eines Amtes (aus den Simulationsfunktionen). */
function effectText(st: GameState, realm: Realm, role: CouncilRole): string {
  switch (role) {
    case 'chancellor': {
      const task = realm.chancellorTask ? st.realms[realm.chancellorTask] : null;
      return `Verhandlungen ${signed(councilEffects.diplomacy(st, realm))}${task ? ` · pflegt ${esc(task.name)}` : ' · ohne Auftrag'}`;
    }
    case 'marshal': return `Kampfkraft +${pct(councilEffects.command(st, realm))}`;
    case 'steward': return `Steuern +${pct(councilEffects.tax(st, realm))}`;
    case 'spymaster': return councilEffects.vision(st, realm) ? 'Sicht +1 Feld' : 'Noch keine Wirkung (ab Diplomatie 8)';
    case 'chaplain': return `Stabilität +${councilEffects.stability(st, realm).toFixed(1).replace('.', ',')}${councilEffects.legitimacyYear(st, realm) ? ' · Legitimität +1 je Jahr' : ''}`;
    case 'physician': return `Sterblichkeit am Hof −${pct(1 - councilEffects.mortality(st, realm))}`;
  }
}

function seat(st: GameState, realm: Realm, role: CouncilRole): string {
  const def = COUNCIL[role];
  const c = councillor(st, realm, role);
  if (!c) {
    return `<div class="seat empty"><div class="row" style="flex-wrap:nowrap">${icon(def.icon, 'seatico')}<span><b>${def.name}</b><br><small class="warn">Unbesetzt – keine Wirkung${role === 'chancellor' ? ' (Verhandlungen −3)' : ''}</small></span></div>
      <small class="muted">${esc(def.text)}</small>
      <button class="gold" data-act="council-open" data-role="${role}">Ernennen</button></div>`;
  }
  const loyalty = opinionOf(c, realm.rulerId);
  const disloyal = loyalty <= POLITICS.disloyalOpinion;
  return `<div class="seat"><div class="row" style="flex-wrap:nowrap">${portraitSvg(c, realm.color, false, ageOf(st, c), 'portrait small')}
    <span><b>${roleTitle(role, c.gender)}</b> · ${nameLink(st, c)}<br><small>${SKILL_NAMES[def.skill]} <b>${effectiveSkill(c, def.skill)}</b> · Loyalität <b class="${loyalty >= 0 ? 'pos' : 'neg'}">${signed(loyalty)}</b>${disloyal ? ' · <span class="neg">illoyal: wirkt nur halb</span>' : ''}</small></span></div>
    <div class="effect">${esc(effectText(st, realm, role))}</div>
    <small class="muted">${esc(def.text)}</small>
    <div class="row"><button data-act="council-open" data-role="${role}">Ersetzen</button>${role === 'chancellor' ? '<button data-act="task-open">Auftrag</button>' : ''}<button data-act="council-dismiss" data-role="${role}">Entlassen</button></div></div>`;
}

function realmCard(st: GameState, me: Realm, r: Realm): string {
  const rel = getRelation(st, me.id, r.id);
  const k = kingdomById(r.templateId);
  const ruler = st.characters[r.rulerId];
  const treaties = treatiesOf(st, me.id).filter((t) => partnerOf(t, me.id) === r.id);
  const gift = giftBlocker(st, me.id, r.id);
  const war = warBlocker(st, me.id, r.id) === 'Ihr befindet euch bereits im Krieg.';
  const facts = [
    `${ownedProvinces(st, r.id).length} Provinzen`,
    realmsBorder(st, me.id, r.id) ? 'Nachbar' : 'keine gemeinsame Grenze',
    marriageTie(st, me.id, r.id) ? 'Heiratsbande' : '',
    me.chancellorTask === r.id ? 'Euer Kanzler pflegt die Beziehung' : '',
  ].filter(Boolean).join(' · ');
  return `<div class="dipl"><div class="row" style="flex-wrap:nowrap">${crestSvg(k.charge, r.color)}<span><b>${esc(r.name)}</b> <small>${ruler ? esc(ruler.firstName) : ''}</small><br>
      <small>Beziehung <b class="${rel.opinion >= 0 ? 'pos' : 'neg'}">${signed(rel.opinion)}</b> · ${facts}</small>${war ? '<br><span class="warn">Im Krieg</span>' : ''}</span></div>
    ${treaties.length ? `<div class="list">${treaties.map((t) => `<div class="bld"><span><b>${TREATIES[t.type].name}</b><br><small>${t.endTurn === null ? 'unbefristet' : `noch ${t.endTurn - st.turn} Monate`}</small></span>
      <button data-act="treaty-cancel" data-id="${t.id}">Kündigen</button></div>`).join('')}</div>` : '<small class="muted">Keine Verträge.</small>'}
    <div class="row"><button class="gold" data-act="treaty-open" data-id="${r.id}" ${war ? 'disabled' : ''}>Vertrag anbieten</button>
      <button data-act="gift" data-id="${r.id}" ${gift ? 'disabled' : ''}>Geschenk (${POLITICS.giftGold} Gold)</button></div>
    ${gift && !war ? `<span class="blocker">${esc(gift)}</span>` : ''}</div>`;
}

export function councilPanel(st: GameState, sub: CouncilSub): string {
  const realm = playerRealm(st);
  const tabs: Array<[CouncilSub, string]> = [['council', 'Königlicher Rat'], ['diplomacy', 'Diplomatie']];
  const others = Object.values(st.realms).filter((r) => r.alive && r.id !== realm.id).sort((a, b) => compareIds(a.id, b.id));
  const body = sub === 'council'
    ? `<p class="muted">Sechs Ämter, besetzt mit Menschen Eures Hofes. Ihre Fähigkeit bestimmt die Wirkung; wer Euch grollt, dient nur halbherzig. Ernennung erfreut, Entlassung kränkt.</p>
      <div class="seats">${COUNCIL_ORDER.map((r) => seat(st, realm, r)).join('')}</div>`
    : `<p class="muted">Beziehungen entscheiden, ob Verträge angenommen werden. Sie nähern sich jeden Monat ihrem Grundwert (Bündnis, Handel und Heirat heben ihn, Krieg senkt ihn). Geschenke und ein beauftragter Kanzler helfen.</p>
      ${others.map((r) => realmCard(st, realm, r)).join('') || '<p class="muted">Kein anderes Reich besteht mehr.</p>'}`;
  return `<div class="inner"><h2>Rat und Diplomatie</h2>
    <div class="row" style="margin:8px 0">${tabs.map(([k, n]) => `<button data-act="csub" data-s="${k}" class="${k === sub ? 'gold' : ''}">${n}</button>`).join('')}</div>
    ${body}</div>`;
}

// ---------- Dialoge ----------
export function candidatesHtml(st: GameState, role: CouncilRole): string {
  const realm = playerRealm(st);
  const def = COUNCIL[role];
  const current = councillor(st, realm, role);
  const list = councilCandidates(st, realm, role).filter((c) => c.id !== current?.id).slice(0, 12);
  return `<h2>${def.name} ernennen</h2><p class="muted">${esc(def.text)} Maßgeblich: ${SKILL_NAMES[def.skill]}.${current ? ` Derzeit: ${esc(current.firstName)} (${effectiveSkill(current, def.skill)}).` : ''}</p>
    <div class="list">${list.map((c) => {
      const block = councilBlocker(st, realm, role, c);
      const loyalty = opinionOf(c, realm.rulerId);
      const other = COUNCIL_ORDER.find((r) => r !== role && realm.council[r] === c.id);
      return `<div class="bld"><span class="row" style="flex-wrap:nowrap">${portraitSvg(c, realm.color, false, ageOf(st, c), 'portrait small')}<span>${nameLink(st, c)} <small>${ageOf(st, c)} Jahre</small><br>
        <small>${SKILL_NAMES[def.skill]} <b>${effectiveSkill(c, def.skill)}</b> · Loyalität ${signed(loyalty)}</small>${other ? `<br><small class="muted">derzeit ${COUNCIL[other].name}</small>` : ''}${block ? `<br><span class="blocker">${esc(block)}</span>` : ''}</span></span>
        <button data-act="appoint" data-role="${role}" data-id="${c.id}" ${block ? 'disabled' : ''}>Ernennen</button></div>`;
    }).join('') || '<p class="muted">Niemand an Eurem Hof kommt in Frage. Jedes Jahr kommen neue Adlige an den Hof.</p>'}</div>
    <button class="opt" data-act="close">Schließen</button>`;
}

export function chancellorTaskHtml(st: GameState): string {
  const realm = playerRealm(st);
  const others = Object.values(st.realms).filter((r) => r.alive && r.id !== realm.id).sort((a, b) => compareIds(a.id, b.id));
  const gain = councilEffects.diplomacy(st, realm) >= 5 ? 3 : 2;
  return `<h2>Auftrag des Kanzlers</h2><p class="muted">Der Kanzler reist an einen fremden Hof und verbessert die Beziehung jeden Monat um ${gain}.</p>
    <div class="list">${others.map((r) => `<div class="bld"><span><b>${esc(r.name)}</b><br><small>Beziehung ${signed(getRelation(st, realm.id, r.id).opinion)}</small></span>
      <button data-act="task" data-id="${r.id}" class="${realm.chancellorTask === r.id ? 'gold' : ''}">${realm.chancellorTask === r.id ? 'Aktueller Auftrag' : 'Entsenden'}</button></div>`).join('')}</div>
    ${realm.chancellorTask ? '<button class="opt" data-act="task" data-id="">Zurück an den Hof holen</button>' : ''}
    <button class="opt" data-act="close">Schließen</button>`;
}

export function treatyOfferHtml(st: GameState, targetId: string): string {
  const me = st.playerRealmId;
  const t = st.realms[targetId];
  return `<h2>Vertrag mit ${esc(t.name)}</h2><p class="muted">Der fremde Hof wägt sorgfältig ab. Wird ein Angebot abgelehnt, ist dieselbe Anfrage erst nach 6 Monaten wieder möglich.</p>
    <div class="list">${TREATY_ORDER.map((type) => {
      const def = TREATIES[type];
      const block = treatyBlocker(st, me, targetId, type);
      const ev = block ? null : evaluateTreaty(st, me, targetId, type);
      return `<div><b>${def.name}</b><br><small>${esc(def.text)}</small>
        ${block ? `<br><span class="blocker">${esc(block)}</span>` : `<br><small>${ev!.reasons.map(esc).join(' · ')}</small><br><b class="${ev!.accept ? 'pos' : 'neg'}">${ev!.accept ? 'Würde wohl angenommen' : 'Würde wohl abgelehnt'} (${signed(Math.round(ev!.score))} von ${ev!.needed})</b>`}
        <div class="row"><button class="${ev?.accept ? 'gold' : ''}" data-act="treaty" data-id="${targetId}" data-type="${type}" ${block ? 'disabled' : ''}>Anbieten</button></div></div>`;
    }).join('')}</div>
    <button class="opt" data-act="close">Schließen</button>`;
}

export function warGoalHtml(st: GameState, targetId: string): string {
  const me = st.playerRealmId;
  const t = st.realms[targetId];
  return `<h2>Krieg gegen ${esc(t.name)}</h2><p class="muted">Das Kriegsziel bestimmt, was Ihr im Frieden fordern könnt und wie viel Stabilität die Erklärung kostet. Verbündete von ${esc(t.name)} werden ihm beistehen.</p>
    <div class="list">${WAR_GOAL_ORDER.filter((g) => WAR_GOALS[g].declarable).map((g) => {
      const def = WAR_GOALS[g];
      const block = warBlocker(st, me, targetId, g);
      return `<div><b>${def.name}</b><br><small>${esc(def.text)} Stabilität −${def.stability}. Für den Frieden nötig: ${def.threshold} Kriegspunkte.</small>
        ${block ? `<br><span class="blocker">${esc(block)}</span>` : ''}
        <div class="row"><button class="primary" data-act="declare-goal" data-id="${targetId}" data-goal="${g}" ${block ? 'disabled' : ''}>Krieg erklären</button></div></div>`;
    }).join('')}</div>
    <button class="opt" data-act="close">Schließen</button>`;
}
