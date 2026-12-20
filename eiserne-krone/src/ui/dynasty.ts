// Ansicht „Dynastie“: Herrscher, Ambition, Erbfolge, Familie (Erziehung, Heirat), Stammbaum, Chronik, Profile.
import { compareIds, dateLabel, playerRealm } from '../core/queries';
import type { Character, GameState, SkillId } from '../core/types';
import { ambitionById } from '../data/ambitions';
import { MONTH_NAMES } from '../data/balance';
import { LIFE, SKILL_NAMES, SUCCESSION_LAWS } from '../data/dynasty';
import { kingdomById } from '../data/kingdoms';
import { TRAITS } from '../data/traits';
import { ageOf, birthYearOf, childrenOf, dynastyMembers, effectiveSkill, governing, isAdult, isRulerSomewhere, opinionOf } from '../characters/family';
import { ambitionProgress, suggestedAmbitions } from '../characters/lifecycle';
import { checkMarriage, marriageableMember, marriageCandidates } from '../characters/marriage';
import { successionLine } from '../characters/succession';
import { esc } from './dom';
import { crestSvg } from './heraldry';
import { portraitSvg } from './portrait';

export type DynSub = 'house' | 'tree' | 'chronicle';
const SKILLS = Object.keys(SKILL_NAMES) as SkillId[];

function realmColor(st: GameState, c: Character): string {
  return c.courtId && st.realms[c.courtId] ? st.realms[c.courtId].color : '#4a4335';
}

function lifeSpan(c: Character): string {
  return `${birthYearOf(c)}–${c.deathTurn !== null ? 1080 + Math.floor(c.deathTurn / 12) : ''}`;
}

export function nameLink(_st: GameState, c: Character | undefined | null): string {
  if (!c) return '–';
  return `<button class="link" data-act="profile" data-id="${c.id}">${esc(c.firstName)}${c.epithet ? ` ${esc(c.epithet)}` : ''}</button>`;
}

function traitTags(c: Character): string {
  return c.traits.map((t) => `<span class="tag" title="${esc(TRAITS[t].text)}">${TRAITS[t].name}</span>`).join(' ') || '<span class="muted">keine Merkmale</span>';
}

function role(st: GameState, c: Character, heirId: string | null): string {
  const realmId = isRulerSomewhere(st, c.id);
  if (realmId) return `${c.gender === 'female' ? 'Königin' : 'König'} von ${esc(st.realms[realmId].name)}`;
  if (c.id === heirId) return 'Thronerbe';
  if (!isAdult(st, c)) return 'Kind';
  return c.courtId && c.courtId !== st.playerRealmId ? `lebt in ${esc(st.realms[c.courtId]?.name ?? '')}` : (c.courtId ? 'am Hof' : 'ohne Hof (verbannt)');
}

function house(st: GameState, ambitionList: boolean): string {
  const realm = playerRealm(st);
  const ruler = st.characters[realm.rulerId];
  const gov = governing(st, realm);
  const age = ageOf(st, ruler);
  const line = successionLine(st, realm);
  const heir = line[0] ?? null;
  const prog = ambitionProgress(st, realm);
  const amb = ruler.ambition ? ambitionById(ruler.ambition.id) : undefined;
  const offers = suggestedAmbitions(st, realm).filter((id) => id !== ruler.ambition?.id).slice(0, 4);
  const ambitionHtml = amb && prog && !ambitionList
    ? `<p><b>${esc(amb.name)}</b> – ${esc(amb.text)}</p>
       <div style="height:10px;background:#2b2820;border-radius:5px;overflow:hidden"><div style="height:100%;width:${Math.round((prog.current / prog.target) * 100)}%;background:var(--gold)"></div></div>
       <p class="muted">${prog.current} von ${prog.target} · Belohnung +${amb.prestige} Prestige, +${amb.legitimacy} Legitimität</p>
       <button data-act="amb-list">Andere Ambition wählen (−5 Prestige)</button>`
    : `${isAdult(st, ruler) ? '' : '<p class="muted">Ein minderjähriger Herrscher verfolgt noch keine Ambitionen.</p>'}
       <div class="list">${offers.map((id) => { const a = ambitionById(id)!; return `<div class="bld"><span><b>${esc(a.name)}</b><br><small>${esc(a.text)} Belohnung +${a.prestige} Prestige, +${a.legitimacy} Legitimität.</small></span>
       <button data-act="ambition" data-id="${id}" ${isAdult(st, ruler) ? '' : 'disabled'}>Wählen</button></div>`; }).join('')}</div>
       ${amb ? '<button data-act="amb-close">Zurück zur aktuellen Ambition</button>' : ''}`;
  const members = dynastyMembers(st, ruler.dynastyId).filter((c) => c.id !== ruler.id);
  return `
    <div class="card"><div class="row" style="flex-wrap:nowrap;align-items:flex-start">
      ${portraitSvg(ruler, realm.color, true, age, 'portrait big')}
      <div><h3 style="margin-top:0">${ruler.gender === 'female' ? 'Königin' : 'König'} ${esc(ruler.firstName)}${ruler.epithet ? ` ${esc(ruler.epithet)}` : ''}</h3>
        <p>Haus ${esc(st.dynasties[ruler.dynastyId].name)} · ${age} Jahre · Gesundheit ${ruler.health}</p>
        <p>${traitTags(ruler)}</p></div></div>
      ${realm.regentId ? `<p class="warn">Regentschaft: ${nameLink(st, gov)} regiert, bis ${esc(ruler.firstName)} mit ${LIFE.adultAge} Jahren mündig wird. Fähigkeiten und Merkmale des Regenten zählen.</p>` : ''}
      <div class="kv">${SKILLS.map((s) => `<span>${SKILL_NAMES[s]}</span><span>${effectiveSkill(gov, s)}</span>`).join('')}
        <span>Legitimität</span><span>${realm.legitimacy}</span><span>Prestige</span><span>${realm.prestige}</span></div>
      <button class="link" data-act="profile" data-id="${ruler.id}">Profil, Erinnerungen und Herrschaft</button></div>
    <div class="card"><h3 style="margin-top:0">Ambition</h3>${ambitionHtml}</div>
    <div class="card"><h3 style="margin-top:0">Erbfolge: ${SUCCESSION_LAWS[realm.successionLaw].name}</h3>
      <p class="muted">${esc(SUCCESSION_LAWS[realm.successionLaw].text)}</p>
      ${line.length ? `<ol>${line.slice(0, 5).map((c) => `<li>${nameLink(st, c)} <small>${ageOf(st, c)} Jahre${isAdult(st, c) ? '' : ' · minderjährig, Regentschaft nötig'}${c.courtId !== realm.id ? ` · lebt in ${esc(st.realms[c.courtId ?? '']?.name ?? 'der Fremde')}` : ''}</small></li>`).join('')}</ol>`
      : '<p class="warn">Kein Erbe! Stirbt der Herrscher, erlischt das Haus und das Spiel endet.</p>'}</div>
    <div class="card"><h3 style="margin-top:0">Familie</h3>${members.length ? `<div class="list">${members.map((c) => member(st, c, heir?.id ?? null)).join('')}</div>` : '<p class="muted">Keine lebenden Angehörigen.</p>'}
      ${marriageableMember(st, realm.id, ruler) === null ? `<p>${esc(ruler.firstName)} ist unverheiratet. <button data-act="marry-open" data-id="${ruler.id}">Heirat suchen</button></p>` : ''}</div>`;
}

function member(st: GameState, c: Character, heirId: string | null): string {
  const age = ageOf(st, c);
  const sp = c.spouseId ? st.characters[c.spouseId] : null;
  const edu = st.playerRealmId === c.courtId && age >= LIFE.educationStart && age < LIFE.adultAge
    ? `<div class="row" style="margin-top:4px"><small>Erziehung:</small>${SKILLS.map((s) => `<button data-act="educate" data-id="${c.id}" data-f="${s}" class="${c.education === s ? 'gold' : ''}">${SKILL_NAMES[s]}</button>`).join('')}</div>`
    : age < LIFE.educationStart ? `<small class="muted">Erziehung ab ${LIFE.educationStart} Jahren.</small>` : '';
  const canMarry = marriageableMember(st, st.playerRealmId, c) === null;
  return `<div><div class="row" style="flex-wrap:nowrap">${portraitSvg(c, realmColor(st, c), false, age, 'portrait small')}
    <span>${nameLink(st, c)} <small>${age} Jahre · ${role(st, c, heirId)}${sp ? ` · ∞ ${esc(sp.firstName)}` : ''}</small><br>${traitTags(c)}</span></div>
    ${edu}${canMarry ? `<button data-act="marry-open" data-id="${c.id}">Heirat suchen</button>` : ''}</div>`;
}

// ---------- Stammbaum ----------
const NW = 132;
const NH = 58;
const GX = 14;
const GY = 44;

function treeHtml(st: GameState, zoom: number): string {
  const realm = playerRealm(st);
  const dyn = st.characters[realm.rulerId].dynastyId;
  const all = dynastyMembers(st, dyn, false);
  const roots = all.filter((c) => ![c.fatherId, c.motherId].some((p) => p && st.characters[p]?.dynastyId === dyn));
  const kids = (c: Character) => (c.dynastyId === dyn ? childrenOf(st, c) : []);
  const width = new Map<string, number>();
  const w = (c: Character): number => {
    if (width.has(c.id)) return width.get(c.id)!;
    const ks = kids(c);
    const v = Math.max(1, ks.reduce((s, k) => s + w(k), 0));
    width.set(c.id, v);
    return v;
  };
  const nodes: string[] = [];
  const edges: string[] = [];
  let maxDepth = 0;
  const place = (c: Character, x0: number, depth: number) => {
    maxDepth = Math.max(maxDepth, depth);
    const cx = x0 + (w(c) * (NW + GX)) / 2;
    const y = depth * (NH + GY) + 10;
    const ruled = c.reigns.length > 0;
    const sp = c.spouseId ? st.characters[c.spouseId] : null;
    const other = c.dynastyId !== dyn;
    nodes.push(`<g data-act="profile" data-id="${c.id}" style="cursor:pointer" opacity="${c.alive ? 1 : 0.62}">
      <rect x="${cx - NW / 2}" y="${y}" width="${NW}" height="${NH}" rx="6" fill="${other ? '#1d1c18' : '#24211a'}" stroke="${c.id === realm.rulerId ? '#f2dc9b' : ruled ? '#b89a5a' : '#4a4335'}" stroke-width="${c.id === realm.rulerId ? 3 : 1.5}"/>
      ${ruled ? `<path d="M${cx - NW / 2 + 8} ${y + 16}l3-9 4 5 3-7 3 7 4-5 3 9z" fill="#c9a44e"/>` : ''}
      <text x="${cx}" y="${y + 20}" text-anchor="middle" fill="#efe2c2" font-size="14" font-family="EB Garamond, Georgia, serif" font-weight="600">${esc(c.firstName)}</text>
      <text x="${cx}" y="${y + 36}" text-anchor="middle" fill="#9c917d" font-size="12" font-family="EB Garamond, Georgia, serif">${lifeSpan(c)}${other ? ' · ' + esc(st.dynasties[c.dynastyId]?.name ?? '') : ''}</text>
      <text x="${cx}" y="${y + 51}" text-anchor="middle" fill="#9c917d" font-size="11" font-family="EB Garamond, Georgia, serif">${sp ? `∞ ${esc(sp.firstName)}` : ''}</text></g>`);
    let x = x0;
    for (const k of kids(c)) {
      const kcx = x + (w(k) * (NW + GX)) / 2;
      const ky = (depth + 1) * (NH + GY) + 10;
      edges.push(`<path d="M${cx} ${y + NH}V${y + NH + GY / 2}H${kcx}V${ky}" fill="none" stroke="#6b5a3a" stroke-width="1.5"/>`);
      place(k, x, depth + 1);
      x += w(k) * (NW + GX);
    }
  };
  let x = 0;
  for (const r of roots.sort((a, b) => a.birthTurn - b.birthTurn || compareIds(a.id, b.id))) { place(r, x, 0); x += w(r) * (NW + GX); }
  const W = Math.max(NW + 20, x);
  const H = (maxDepth + 1) * (NH + GY) + 10;
  return `<div class="row"><button data-act="tzoom" data-d="-0.2">Kleiner</button><button data-act="tzoom" data-d="0.2">Größer</button></div>
    <p class="muted">Haus ${esc(st.dynasties[dyn].name)}: ${all.length} Mitglieder, davon ${all.filter((c) => c.alive).length} lebend. Krone = hat regiert; blass = verstorben. Antippen für das Profil.</p>
    <div class="tree" style="overflow:auto;border:1px solid var(--line);border-radius:8px;max-height:70vh;-webkit-overflow-scrolling:touch">
      <svg width="${Math.round(W * zoom)}" height="${Math.round(H * zoom)}" viewBox="0 0 ${W} ${H}">${edges.join('')}${nodes.join('')}</svg></div>`;
}

function chronicle(st: GameState): string {
  const pid = st.playerRealmId;
  const notes = st.notices.filter((n) => n.realmId === pid).slice(-30).reverse();
  return `<div class="card chron"><h3 style="margin-top:0">Geschichte der Welt</h3>${st.chronicle.slice(-60).reverse().map((c) => `<p>${esc(c.text)}<small>${dateLabel(c.turn, MONTH_NAMES)}</small></p>`).join('')}</div>
    <div class="card chron"><h3 style="margin-top:0">Meldungen</h3>${notes.map((n) => `<p class="${n.kind === 'warning' ? 'warn' : ''}">${esc(n.text)}<small>${dateLabel(n.turn, MONTH_NAMES)}</small></p>`).join('') || '<p class="muted">Keine Meldungen.</p>'}</div>`;
}

export function dynastyPanel(st: GameState, sub: DynSub, treeZoom: number, ambitionList: boolean): string {
  const realm = playerRealm(st);
  const tabs: Array<[DynSub, string]> = [['house', 'Haus'], ['tree', 'Stammbaum'], ['chronicle', 'Chronik']];
  return `<div class="inner"><div class="row" style="flex-wrap:nowrap">${crestSvg(kingdomById(realm.templateId).charge, realm.color)}<h2>Haus ${esc(st.dynasties[st.characters[realm.rulerId].dynastyId].name)}</h2></div>
    <div class="row" style="margin:8px 0">${tabs.map(([k, n]) => `<button data-act="dsub" data-s="${k}" class="${k === sub ? 'gold' : ''}">${n}</button>`).join('')}</div>
    ${sub === 'house' ? house(st, ambitionList) : sub === 'tree' ? treeHtml(st, treeZoom) : chronicle(st)}</div>`;
}

// ---------- Dialoge ----------
const MEMORY_TEXT: Record<string, string> = {
  inherited_throne: 'erbte den Thron', heir_passed_over: 'wurde bei der Erbfolge übergangen', married: 'Heirat', marriage_arranged: 'Heiratsbündnis',
  claim_appeased: 'Anspruch abgefunden', claim_rejected: 'Anspruch zurückgewiesen', exiled: 'verbannt', parent_died: 'Tod eines Elternteils', educated: 'Erziehung am Hof',
};

export function profileHtml(st: GameState, id: string): string {
  const c = st.characters[id];
  if (!c) return '<p>Unbekannte Person.</p><button data-act="close">Schließen</button>';
  const age = ageOf(st, c);
  const realmId = isRulerSomewhere(st, c.id);
  const parents = [c.fatherId, c.motherId].map((p) => (p ? st.characters[p] : null));
  const sp = c.spouseId ? st.characters[c.spouseId] : null;
  const opinions = new Map<string, Array<{ t: string; v: number }>>();
  for (const m of c.memories) {
    if (!opinions.has(m.targetId)) opinions.set(m.targetId, []);
    opinions.get(m.targetId)!.push({ t: MEMORY_TEXT[m.type] ?? m.type, v: m.intensity });
  }
  return `<div class="row" style="flex-wrap:nowrap;align-items:flex-start">${portraitSvg(c, realmColor(st, c), !!realmId, age, 'portrait big')}
    <div><h2>${esc(c.firstName)}${c.epithet ? ` ${esc(c.epithet)}` : ''}</h2><p>Haus ${esc(st.dynasties[c.dynastyId]?.name ?? '?')} · ${c.alive ? `${age} Jahre` : `gestorben mit ${age} Jahren${c.deathCause ? ` (${esc(c.deathCause)})` : ''}`} · ${lifeSpan(c)}</p>
    <p>${realmId ? `${c.gender === 'female' ? 'Königin' : 'König'} von ${esc(st.realms[realmId].name)}` : c.courtId ? `am Hof von ${esc(st.realms[c.courtId]?.name ?? '')}` : 'ohne Hof'}${c.alive ? ` · Gesundheit ${c.health}` : ''}</p></div></div>
    <p>${traitTags(c)}</p>
    <ul>${c.traits.map((t) => `<li><b>${TRAITS[t].name}:</b> ${esc(TRAITS[t].text)}</li>`).join('')}</ul>
    ${isAdult(st, c) ? `<div class="kv">${SKILLS.map((s) => `<span>${SKILL_NAMES[s]}</span><span>${effectiveSkill(c, s)}</span>`).join('')}</div>` : `<p class="muted">Fähigkeiten zeigen sich mit ${LIFE.adultAge} Jahren.${c.education ? ` Erziehung: ${SKILL_NAMES[c.education]}.` : ''}</p>`}
    <p>Eltern: ${parents.map((p) => nameLink(st, p)).join(' und ')}<br>Ehepartner: ${nameLink(st, sp)}<br>Kinder: ${childrenOf(st, c).map((k) => nameLink(st, k)).join(', ') || '–'}</p>
    ${c.reigns.length ? `<h3>Herrschaft</h3>${c.reigns.map((r) => `<p>${esc(st.realms[r.realmId]?.name ?? '')}: ${dateLabel(r.startTurn, MONTH_NAMES)} – ${r.endTurn !== null ? dateLabel(r.endTurn, MONTH_NAMES) : 'heute'} · ${r.battlesWon} Siege, ${r.provincesGained} Provinzen gewonnen, ${r.buildingsBuilt} Bauwerke, ${r.peaces} Friedensschlüsse${r.ambitionsDone.length ? `, Ambitionen: ${r.ambitionsDone.map((a) => esc(ambitionById(a)?.name ?? a)).join(', ')}` : ''}</p>`).join('')}` : ''}
    ${opinions.size ? `<h3>Erinnerungen und Meinungen</h3>${[...opinions].map(([tid, list]) => `<p>Über ${nameLink(st, st.characters[tid])}: <b class="${opinionOf(c, tid) >= 0 ? 'pos' : 'neg'}">${opinionOf(c, tid)}</b> <small>(${list.map((x) => `${esc(x.t)} ${x.v > 0 ? '+' : ''}${x.v}`).join(', ')})</small></p>`).join('')}` : ''}
    <button class="opt" data-act="close">Schließen</button>`;
}

export function marriageHtml(st: GameState, memberId: string): string {
  const m = st.characters[memberId];
  const cands = marriageCandidates(st, st.playerRealmId, memberId);
  return `<h2>Heirat für ${esc(m.firstName)}</h2><p class="muted">Kosten des Hochzeitsfestes: ${LIFE.marriageCost} Gold. Eine Ehe mit einem fremden Herrscherhaus verbessert die Beziehung der Reiche (+${LIFE.foreignMarriageOpinion}) und bringt Prestige; Kinder sichern die Erbfolge.</p>
    <div class="list">${cands.map((c) => {
      const chk = checkMarriage(st, st.playerRealmId, memberId, c.id);
      const foreign = c.courtId !== st.playerRealmId;
      const status = chk.blocker ?? (chk.accept ? null : 'Der fremde Hof würde ablehnen.');
      return `<div class="bld"><span>${nameLink(st, c)} <small>${ageOf(st, c)} Jahre · Haus ${esc(st.dynasties[c.dynastyId].name)} · ${foreign ? `Herrscherhaus von ${esc(st.realms[c.courtId!].name)}` : 'Hofadel'}</small><br>
        ${c.traits.map((t) => `<span class="tag">${TRAITS[t].name}</span>`).join(' ')} <small>${SKILLS.map((s) => `${SKILL_NAMES[s]} ${effectiveSkill(c, s)}`).join(' · ')}</small>
        ${foreign ? `<br><small>${chk.reasons.map(esc).join(' · ')}</small>` : ''}${status ? `<br><span class="blocker">${esc(status)}</span>` : ''}</span>
        <button data-act="marry" data-a="${memberId}" data-b="${c.id}" ${status ? 'disabled' : ''}>Heiraten</button></div>`;
    }).join('') || '<p class="muted">Derzeit keine passenden Kandidaten. Jedes Jahr kommen neue Adlige an den Hof.</p>'}</div>
    <button class="opt" data-act="close">Schließen</button>`;
}

