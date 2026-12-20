// Bildschirmsteuerung: Hauptmenü, Neues Spiel, Laden, Chronik, Kodex, Einstellungen, Spiel.
import { dateLabel } from '../core/queries';
import type { GameState } from '../core/types';
import { BALANCE, MONTH_NAMES } from '../data/balance';
import { BUILDINGS, BUILDING_ORDER } from '../data/buildings';
import { TERRAIN } from '../data/terrain';
import { UNITS, UNIT_ORDER } from '../data/units';
import {
  SLOT_NAMES, deleteSave, explainStorageError, exportJson, latestSave, listSaves, loadGame, saveGame, storageKind,
} from '../storage/saves';
import { parseSave } from '../storage/validate';
import { confirmDialog, el, esc, modal, toast } from './dom';
import { Game } from './game';
import { applyPrefs, loadPrefs, savePrefs } from './prefs';
import { MENU_SCENE } from './scene';
import { assetUrl } from '../rendering/sprites';
import { showNewGame } from './newgame';
import { costText } from './sheet';

export class App {
  private root: HTMLElement;
  private game: Game | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    applyPrefs(loadPrefs());
    const save = () => { if (this.game) void saveGame(this.game.state, 'autosave').catch(() => undefined); };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
    window.addEventListener('pagehide', save);
  }

  current(): GameState | null { return this.game?.state ?? null; }

  /** Gemessene Zeichenzeit des letzten Kartenbildes in ms (für Performance-Messungen). */
  /** Bildschirmposition eines Feldes relativ zur Karte (nur für automatisierte Tests). */
  tileScreen(i: number): { x: number; y: number } | null { return this.game ? this.game.renderer.worldToScreen(i) : null; }

  frameMs(): number | null { return this.game ? this.game.renderer.lastFrameMs : null; }

  private leaveGame(): void {
    this.game?.destroy();
    this.game = null;
  }

  startGame(state: GameState): void {
    this.leaveGame();
    this.game = new Game(this.root, state, { openMenu: (g) => this.gameMenu(g) });
    if (state.turn === 0) this.game.showIntro();
    void this.game.autosave();
  }

  async mainMenu(): Promise<void> {
    this.leaveGame();
    const latest = await latestSave().catch(() => null);
    const menu = el('div', 'menu', `<img class="titlebg" src="${assetUrl('backgrounds/title')}" alt="">${MENU_SCENE}<div class="title"><h1>Eiserne Krone</h1><p>Könige sterben. Dynastien überdauern.</p></div>
      <nav>
        <button class="primary" data-act="new">Neues Spiel</button>
        ${latest ? `<button data-act="continue">Fortsetzen <small>– ${esc(latest.realm)}, ${esc(latest.date)}</small></button>` : ''}
        ${latest ? '<button data-act="load">Spiel laden</button>' : ''}
        ${latest ? '<button data-act="chronicle">Chronik</button>' : ''}
        <button data-act="codex">Kodex</button>
        <button data-act="settings">Einstellungen</button>
      </nav>`);
    this.root.replaceChildren(menu);
    menu.addEventListener('click', async (e) => {
      const b = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
      if (!b) return;
      const act = b.dataset.act;
      if (act === 'new') showNewGame(this.root, () => void this.mainMenu(), (s) => this.startGame(s));
      if (act === 'continue' && latest) this.tryLoad(latest.slot);
      if (act === 'load') void this.loadPage();
      if (act === 'chronicle' && latest) void this.chroniclePage(latest.slot);
      if (act === 'codex') this.codexPage();
      if (act === 'settings') void this.settingsPage(() => void this.mainMenu());
    });
  }

  private async tryLoad(slot: string): Promise<void> {
    try { this.startGame(await loadGame(slot)); } catch (e) { toast((e as Error).message, true, 5000); }
  }

  private page(title: string, body: string, onBack: () => void, onClick?: (b: HTMLElement) => void): HTMLElement {
    const p = el('div', 'page', `<div class="inner"><header><button data-act="back">Zurück</button><h2>${esc(title)}</h2></header>${body}</div>`);
    this.root.replaceChildren(p);
    p.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
      if (!b || (b as HTMLButtonElement).disabled) return;
      if (b.dataset.act === 'back') onBack(); else onClick?.(b);
    });
    return p;
  }

  async loadPage(back: () => void = () => void this.mainMenu()): Promise<void> {
    const saves = await listSaves();
    const body = `${saves.map((s) => `<div class="card"><b>${esc(SLOT_NAMES[s.slot])}</b><br><small>${esc(s.ruler)} von ${esc(s.realm)} · ${esc(s.date)} · gespeichert ${new Date(s.savedAt).toLocaleString('de-DE')}</small>
      <div class="row" style="margin-top:8px"><button class="gold" data-act="load" data-slot="${s.slot}">Laden</button><button data-act="del" data-slot="${s.slot}">Löschen</button></div></div>`).join('') || '<p class="muted">Keine Spielstände vorhanden.</p>'}
      <div class="card"><h3>Spielstand importieren</h3><p class="muted">Eine zuvor exportierte Datei (.json) auswählen oder den kopierten Text einfügen.</p>
        <input type="file" id="imp-file" accept="application/json,.json">
        <label for="imp-text">Oder Text einfügen</label><textarea id="imp-text" rows="3" style="width:100%;background:#15140f;color:inherit;border:1px solid var(--line);border-radius:6px;font-size:16px"></textarea>
        <button data-act="import" style="margin-top:8px">Importieren</button></div>`;
    const p = this.page('Spiel laden', body, back, async (b) => {
      const slot = b.dataset.slot!;
      if (b.dataset.act === 'load') void this.tryLoad(slot);
      if (b.dataset.act === 'del' && await confirmDialog('Spielstand löschen', `${SLOT_NAMES[slot]} endgültig löschen?`, 'Löschen')) {
        await deleteSave(slot);
        void this.loadPage(back);
      }
      if (b.dataset.act === 'import') {
        const file = (p.querySelector('#imp-file') as HTMLInputElement).files?.[0];
        const text = file ? await file.text() : (p.querySelector('#imp-text') as HTMLTextAreaElement).value;
        try { this.startGame(parseSave(text)); toast('Spielstand importiert.'); } catch (e) { toast((e as Error).message, true, 5000); }
      }
    });
  }

  private async chroniclePage(slot: string): Promise<void> {
    try {
      const st = await loadGame(slot);
      this.page('Chronik', `<div class="card chron">${st.chronicle.slice().reverse().map((c) => `<p>${esc(c.text)}<small>${dateLabel(c.turn, MONTH_NAMES)}</small></p>`).join('')}</div>`, () => void this.mainMenu());
    } catch (e) { toast((e as Error).message, true); }
  }

  private codexPage(): void {
    const terr = Object.values(TERRAIN).map((t) => `<div class="bld"><span><b>${t.name}</b><br><small>${t.moveCost === null ? 'Für Landarmeen unpassierbar' : `Bewegung ${t.moveCost}`} · Verteidigung ×${t.defense} · Fruchtbarkeit ${Math.round(t.baseFertility * 100)} %${t.openField ? ' · offenes Gelände' : ''}</small></span></div>`).join('');
    const blds = BUILDING_ORDER.map((id) => { const d = BUILDINGS[id]; return `<div><b>${d.name}</b><br><small>${esc(d.description)} Kosten: ${costText(d.cost)} · ${d.buildMonths} Monate · ${d.workers} Arbeiter je Stufe · Unterhalt ${d.upkeepGold} Gold${Object.keys(d.output).length ? ` · Ertrag ${Object.entries(d.output).map(([k, v]) => `${v} ${({ gold: 'Gold', food: 'Nahrung', wood: 'Holz', stone: 'Stein', iron: 'Eisen' } as Record<string, string>)[k]}`).join('')} je Stufe` : ''}${d.urban ? ' · nur am Verwaltungssitz' : ''}</small></div>`; }).join('');
    const units = UNIT_ORDER.map((id) => { const u = UNITS[id]; return `<div><b>${u.name}</b><br><small>${esc(u.description)} Angriff ${u.attack}, Verteidigung ${u.defense}, Fernkampf ${u.ranged}, Bewegung ${u.movePoints}. Kosten je 10: ${costText(u.costPer10)}. ${u.needsBarracks ? 'Benötigt Kaserne.' : ''}</small></div>`; }).join('');
    const rules = [
      'Eine Runde ist ein Monat. Produktion = Grundwert × Stufe × Gelände × Jahreszeit × Arbeitskräfte × Stabilität × Integration.',
      `Eine Nahrungseinheit versorgt ${BALANCE.population.civiliansPerFood} Zivilpersonen oder ${BALANCE.population.soldiersPerFood} Soldaten für einen Monat.`,
      'Soldaten stammen aus der erwerbsfähigen Bevölkerung ihrer Provinz und fehlen dort als Arbeitskräfte.',
      'Besetzung ist nicht Besitz: Eine besetzte Provinz wechselt den Eigentümer erst durch einen Friedensvertrag.',
      'Herrenlose Provinzen werden in Besitz genommen, indem eine Armee ihr Aufgebot besiegt und den Verwaltungssitz einen Monat hält.',
      'Kämpfe: Fernkampf, bis zu drei Nahkampfphasen, Moralprüfung. Gelände, Befestigung, Konter, Moral, Versorgung und Feldherr zählen.',
      'Herrscher altern und sterben. Erben werden nach dem Erbgesetz bestimmt; minderjährige Erben regiert ein Regent bis zum 16. Lebensjahr.',
      'Ohne lebenden Erben des eigenen Hauses erlischt die Dynastie – das Spiel endet. Heiraten und Kinder sichern die Erbfolge.',
      'Kinder werden zwischen 6 und 15 Jahren in einem Schwerpunkt erzogen; mit 16 erhalten sie ihre Fähigkeiten.',
      'Persönlichkeitsmerkmale wirken auf Steuern, Stabilität, Schlachten, Friedensverhandlungen, Prestige und das Verhalten der KI.',
    ];
    this.page('Kodex', `<div class="card"><h3>Grundregeln</h3>${rules.map((r) => `<p>${esc(r)}</p>`).join('')}</div>
      <div class="card"><h3>Gelände</h3><div class="list">${terr}</div></div><div class="card"><h3>Gebäude</h3><div class="list">${blds}</div></div>
      <div class="card"><h3>Truppen</h3><div class="list">${units}</div></div>`, () => void this.mainMenu());
  }

  private async settingsPage(back: () => void): Promise<void> {
    const prefs = loadPrefs();
    const kind = await storageKind();
    const where = { indexeddb: 'Gerätespeicher (IndexedDB)', localstorage: 'Browser-Speicher (localStorage)', memory: 'Nur Arbeitsspeicher – Spielstände gehen beim Schließen verloren. Bitte exportieren.' }[kind];
    this.page('Einstellungen', `<div class="card"><h3>Darstellung</h3>
        <button data-act="large" class="${prefs.largeText ? 'gold' : ''}" style="width:100%">Größere Schrift: ${prefs.largeText ? 'an' : 'aus'}</button></div>
      <div class="card"><h3>Speicherort</h3><p>${esc(where)}</p><p class="muted">Das Betriebssystem kann Browserdaten löschen. Exportiere wichtige Spielstände regelmäßig (Menü im Spiel).</p></div>`,
    back, (b) => {
      if (b.dataset.act === 'large') { savePrefs({ ...prefs, largeText: !prefs.largeText }); void this.settingsPage(back); }
    });
  }

  private gameMenu(g: Game): void {
    const close = modal(`<h2>Menü</h2>
      <button class="opt gold" data-act="save1">In ${SLOT_NAMES.slot1} speichern</button>
      <button class="opt" data-act="save2">In ${SLOT_NAMES.slot2} speichern</button>
      <button class="opt" data-act="save3">In ${SLOT_NAMES.slot3} speichern</button>
      <button class="opt" data-act="load">Spiel laden</button>
      <button class="opt" data-act="export">Spielstand exportieren</button>
      <button class="opt" data-act="settings">Einstellungen</button>
      <button class="opt" data-act="main">Zum Hauptmenü</button>
      <button class="opt" data-act="close">Zurück zum Spiel</button>`, async (b, c) => {
      const act = b.dataset.act!;
      if (act.startsWith('save')) {
        try { await saveGame(g.state, `slot${act.slice(4)}`); toast('Gespeichert.'); c(); } catch (e) { toast(explainStorageError(e), true, 5000); }
      }
      if (act === 'load') { c(); await g.autosave(); void this.loadPage(() => this.resume(g)); }
      if (act === 'export') { c(); this.exportDialog(g.state); }
      if (act === 'settings') { c(); void this.settingsPage(() => this.resume(g)); }
      if (act === 'main') { c(); await g.autosave(); void this.mainMenu(); }
      if (act === 'close') c();
    });
    void close;
  }

  private resume(g: Game): void {
    if (this.game === g) this.startGame(g.state);
  }

  private exportDialog(state: GameState): void {
    const json = exportJson(state);
    const blob = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const name = `eiserne-krone-${state.turn}.json`;
    modal(`<h2>Spielstand exportieren</h2><p class="text">Größe: ${Math.round(json.length / 1024)} KB. Die Datei kann über „Spiel laden“ wieder importiert werden.</p>
      <a class="opt" href="${blob}" download="${name}" style="display:block;text-align:center;padding:10px;border:1px solid var(--line);border-radius:6px;color:var(--gold-hi)">Als Datei speichern</a>
      <button class="opt gold" data-act="copy">In die Zwischenablage kopieren</button><button class="opt" data-act="close">Schließen</button>`,
    async (b, c) => {
      if (b.dataset.act === 'copy') {
        try { await navigator.clipboard.writeText(json); toast('Kopiert.'); } catch { toast('Kopieren wurde vom Browser verweigert.', true); }
      } else c();
    });
  }
}
