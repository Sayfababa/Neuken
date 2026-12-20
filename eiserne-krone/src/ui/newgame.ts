// Bildschirm "Neues Spiel": Herrscher, Dynastie, Königreich, Fähigkeiten, Welt.
import type { GameMode, SkillId, SuccessionLaw, TraitId, WorldShape } from '../core/types';
import { SKILL_EFFECTS, SKILL_NAMES, SUCCESSION_LAWS } from '../data/dynasty';
import { TRAITS, TRAIT_IDS } from '../data/traits';
import { BALANCE, MAX_AI } from '../data/balance';
import { KINGDOMS } from '../data/kingdoms';
import { createNewGame, randomSeed, validateNewGame, type NewGameOptions } from '../simulation/newgame';
import { WORLD_SHAPE_NAMES } from '../world/terrain-gen';
import type { GameState } from '../core/types';
import { el, esc, toast } from './dom';
import { crestSvg } from './heraldry';

const SKILLS = Object.keys(SKILL_NAMES) as SkillId[];

export function showNewGame(root: HTMLElement, onBack: () => void, onStart: (s: GameState) => void): void {
  const o: NewGameOptions = {
    seed: randomSeed(), worldShape: 'continent', aiCount: MAX_AI.small, mode: 'conquest',
    rulerName: 'Konrad', gender: 'male', age: 28, dynastyName: 'von Eschenfels', kingdomId: 'rabenmark',
    skills: { diplomacy: 8, administration: 8, military: 7, learning: 7 },
    traits: ['dutiful'], successionLaw: 'primogeniture',
  };
  const page = el('div', 'page');
  root.replaceChildren(page);
  const used = () => Object.values(o.skills).reduce((s, v) => s + v, 0);
  const render = () => {
    const k = KINGDOMS.find((x) => x.id === o.kingdomId)!;
    page.innerHTML = `<div class="inner">
      <header><button data-act="back" aria-label="Zurück">Zurück</button><h2>Neues Spiel</h2></header>
      <div class="card">
        <h3>Herrscher</h3>
        <label for="ng-name">Name</label><input id="ng-name" maxlength="24" value="${esc(o.rulerName)}">
        <div class="grid2">
          <div><label for="ng-gender">Geschlecht</label><select id="ng-gender">
            <option value="male" ${o.gender === 'male' ? 'selected' : ''}>König</option>
            <option value="female" ${o.gender === 'female' ? 'selected' : ''}>Königin</option></select></div>
          <div><label for="ng-age">Alter</label><input id="ng-age" type="number" inputmode="numeric" min="16" max="60" value="${o.age}"></div>
        </div>
        <label for="ng-dyn">Dynastie</label><input id="ng-dyn" maxlength="24" value="${esc(o.dynastyName)}">
      </div>
      <div class="card">
        <h3>Königreich und Wappen</h3>
        <div class="chips">${KINGDOMS.map((x) => `<button class="chip ${x.id === o.kingdomId ? 'sel' : ''}" data-act="kingdom" data-id="${x.id}">
          ${crestSvg(x.charge, x.color, '')}<span>${esc(x.name)}<br><small>${esc(x.focus)}</small></span></button>`).join('')}</div>
        <p class="muted">${esc(k.name)}: Wappen ${esc(k.chargeName)}, Farbe ${esc(k.colorName)}. Startvorteil: ${esc(k.bonus.text)}.</p>
      </div>
      <div class="card">
        <h3>Fähigkeiten</h3>
        <p class="muted">${used()} von ${BALANCE.ruler.skillPoints} Punkten verteilt (je ${BALANCE.ruler.skillMin}–${BALANCE.ruler.skillMax}).</p>
        ${SKILLS.map((s) => `<div class="stepper"><span>${SKILL_NAMES[s]}<br><small>${SKILL_EFFECTS[s]}</small></span>
          <button data-act="dec" data-skill="${s}" aria-label="${SKILL_NAMES[s]} senken" ${o.skills[s] <= BALANCE.ruler.skillMin ? 'disabled' : ''}>−</button>
          <b>${o.skills[s]}</b>
          <button data-act="inc" data-skill="${s}" aria-label="${SKILL_NAMES[s]} erhöhen" ${o.skills[s] >= BALANCE.ruler.skillMax || used() >= BALANCE.ruler.skillPoints ? 'disabled' : ''}>+</button></div>`).join('')}
      </div>
      <div class="card">
        <h3>Persönlichkeit</h3>
        <p class="muted">Bis zu ${BALANCE.ruler.maxTraits} Merkmale; Gegensätze schließen sich aus. Gewählt: ${o.traits.map((t) => TRAITS[t].name).join(', ') || 'keine'}.</p>
        <div class="chips">${TRAIT_IDS.map((t) => {
          const sel = o.traits.includes(t);
          const blocked = !sel && (o.traits.length >= BALANCE.ruler.maxTraits || o.traits.includes(TRAITS[t].opposite as TraitId));
          return `<button class="chip ${sel ? 'sel' : ''}" data-act="trait" data-t="${t}" ${blocked ? 'disabled' : ''}><span>${TRAITS[t].name}<br><small>${esc(TRAITS[t].text)}</small></span></button>`;
        }).join('')}</div>
      </div>
      <div class="card">
        <h3>Erbfolge</h3>
        <label for="ng-law">Erbgesetz des Reiches</label><select id="ng-law">${(Object.keys(SUCCESSION_LAWS) as SuccessionLaw[]).map((l) => `<option value="${l}" ${l === o.successionLaw ? 'selected' : ''}>${SUCCESSION_LAWS[l].name}</option>`).join('')}</select>
        <p class="muted">${esc(SUCCESSION_LAWS[o.successionLaw].text)} Ehepartner und Kinder entstehen passend zum Alter.</p>
      </div>
      <div class="card">
        <h3>Welt</h3>
        <label for="ng-shape">Weltform</label><select id="ng-shape">${(Object.keys(WORLD_SHAPE_NAMES) as WorldShape[]).map((s) => `<option value="${s}" ${s === o.worldShape ? 'selected' : ''}>${WORLD_SHAPE_NAMES[s]}</option>`).join('')}</select>
        <label for="ng-mode">Spielmodus</label><select id="ng-mode">
          <option value="conquest" ${o.mode === 'conquest' ? 'selected' : ''}>Eroberung: ${Math.round(BALANCE.victory.conquestShare * 100)} % der Provinzen ${BALANCE.victory.conquestMonths} Monate halten</option>
          <option value="sandbox" ${o.mode === 'sandbox' ? 'selected' : ''}>Sandbox: freies Spiel ohne Siegbedingung</option></select>
        <label for="ng-seed">Weltseed</label>
        <div class="row"><input id="ng-seed" value="${esc(o.seed)}" maxlength="40"><button data-act="reseed" style="flex:0 0 auto">Neu würfeln</button></div>
        <p class="muted">Kleine Karte (19 × 19 Felder), ${MAX_AI.small} KI-Reiche. Gleicher Seed erzeugt die gleiche Welt.</p>
      </div>
      <button class="primary" data-act="start" style="width:100%">Dynastie gründen</button>
    </div>`;
  };
  const read = () => {
    const v = (id: string) => (page.querySelector(`#${id}`) as HTMLInputElement | null)?.value ?? '';
    o.rulerName = v('ng-name');
    o.gender = v('ng-gender') === 'female' ? 'female' : 'male';
    o.age = parseInt(v('ng-age'), 10);
    o.dynastyName = v('ng-dyn');
    o.worldShape = v('ng-shape') as WorldShape;
    o.mode = v('ng-mode') as GameMode;
    o.seed = v('ng-seed').trim() || randomSeed();
    o.successionLaw = v('ng-law') as SuccessionLaw;
  };
  page.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!b || (b as HTMLButtonElement).disabled) return;
    const act = b.dataset.act;
    if (act === 'back') { onBack(); return; }
    read();
    const scroll = page.scrollTop;
    if (act === 'kingdom') o.kingdomId = b.dataset.id!;
    if (act === 'inc') o.skills[b.dataset.skill as SkillId]++;
    if (act === 'dec') o.skills[b.dataset.skill as SkillId]--;
    if (act === 'reseed') o.seed = randomSeed();
    if (act === 'trait') { const t = b.dataset.t as TraitId; o.traits = o.traits.includes(t) ? o.traits.filter((x) => x !== t) : [...o.traits, t]; }
    if (act === 'start') {
      const err = validateNewGame(o);
      if (err) { toast(err, true); return; }
      const busy = el('div', 'busy', 'Die Welt wird erschaffen …');
      document.body.appendChild(busy);
      setTimeout(() => {
        try { onStart(createNewGame(o)); } catch (ex) { toast((ex as Error).message, true); } finally { busy.remove(); }
      }, 30);
      return;
    }
    render();
    page.scrollTop = scroll;
  });
  render();
}
