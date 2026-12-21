// Weltkarte (Canvas 2D): Gelände-Cache, Level of Detail, politische Ebenen, Armeen, Auswahl.
// Die Karte liest den GameState nur; sie verändert ihn nie.
import { EDGE_TO_DIRECTION, AXIAL_DIRECTIONS, hexCorners, indexOf, neighborIndices, pixelToHex } from '../core/hex';
import { fortLevelOf } from '../economy/production';
import { armySize, compareIds } from '../core/queries';
import type { GameState } from '../core/types';
import { TERRAIN, isWater } from '../data/terrain';
import { visibleTiles } from '../simulation/visibility';
import { drawBuildingMark, drawSettlement, drawTerrainGlyph, jitter } from './glyphs';
import { fxRandom } from '../core/rng';
import { TERRAIN_SPRITES, onSpritesLoaded, preloadMap, sprite } from './sprites';

export type MapMode = 'political' | 'terrain' | 'resources';
export const S = 36; // Hex-Radius in Weltpixeln
const MARGIN = S * 1.5;

export interface Selection { tile: number | null; armyId: string | null; path: number[] }

export class MapRenderer {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private w = 0;
  private h = 0;
  cam = { x: 0, y: 0, zoom: 1 };
  mode: MapMode = 'political';
  state: GameState | null = null;
  sel: Selection = { tile: null, armyId: null, path: [] };
  private visible = new Set<number>();
  private explored = new Set<number>();
  private cache: { canvas: HTMLCanvasElement; scale: number } | null = null;
  private raf = 0;
  lastFrameMs = 0;
  /** Zusätzlicher Spielraum unten (Anteil der Höhe), solange ein Panel den unteren Bereich verdeckt. */
  bottomSlack = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    preloadMap();
    this.unsub = onSpritesLoaded(() => { this.cache = null; this.requestDraw(); });
  }

  private unsub: (() => void) | null = null;

  dispose(): void { this.unsub?.(); }

  /** Sind alle Geländebilder geladen? Dann wird die gemalte Karte gezeichnet. */
  private painted(): boolean {
    return TERRAIN_SPRITES.every((n) => sprite(`terrain/${n}`));
  }

  private drawPaintedTerrain(ctx: CanvasRenderingContext2D): void {
    const st = this.state!;
    const ws = this.worldSize();
    ctx.fillStyle = '#0f1a22';
    ctx.fillRect(0, 0, ws.w, ws.h);
    const water = (i: number) => i < 0 || isWater(st.tiles[i].terrain);
    const w = S * Math.sqrt(3) * 1.05;
    const h = S * 2 * 1.05;
    const draw = (index: number, name: string) => {
      const img = sprite(`terrain/${name}`)!;
      const c = this.center(index);
      ctx.drawImage(img, c.x - w / 2, c.y - h / 2, w, h);
    };
    // erst Wasser, dann Land (Land überdeckt die Ränder)
    for (const t of st.tiles) {
      if (!isWater(t.terrain)) continue;
      const nearLand = [0, 1, 2, 3, 4, 5].some((e) => !water(this.edgeNeighbor(t.index, e)));
      draw(t.index, t.terrain === 'lake' ? 'lake' : nearLand ? 'shallows' : 'sea');
    }
    for (const t of st.tiles) {
      if (isWater(t.terrain)) continue;
      draw(t.index, t.terrain);
    }
    // Flüsse: dem Gefälle folgend (wie bei der Erzeugung), geschwungen, zur Mündung hin breiter
    this.drawRivers(ctx);
    // dezente dunkle Küstenkante
    for (const t of st.tiles) {
      if (isWater(t.terrain)) continue;
      const c = this.center(t.index);
      const pts = hexCorners(c.x, c.y, S);
      for (let e = 0; e < 6; e++) {
        if (!water(this.edgeNeighbor(t.index, e))) continue;
        ctx.strokeStyle = 'rgba(20,14,8,0.45)'; ctx.lineWidth = S * 0.05;
        ctx.beginPath(); ctx.moveTo(pts[e][0], pts[e][1]); ctx.lineTo(pts[(e + 1) % 6][0], pts[(e + 1) % 6][1]); ctx.stroke();
      }
    }
  }

  /** Flusslauf je Feld: Abfluss zum tiefsten tieferen Nachbarn (gleiche Regel wie in world/terrain-gen.ts). */
  private drawRivers(ctx: CanvasRenderingContext2D): void {
    const st = this.state!;
    const down = new Map<number, number>();
    for (const t of st.tiles) {
      if (!t.river) continue;
      let best = -1;
      for (const j of neighborIndices(st.world, t.index)) if (best < 0 || st.tiles[j].height < st.tiles[best].height) best = j;
      if (best >= 0 && st.tiles[best].height < t.height) down.set(t.index, best);
    }
    // Wasserführung: Anzahl der Flussfelder oberhalb (bestimmt die Breite)
    const flow = new Map<number, number>();
    const order = [...down.keys()].sort((a, b) => st.tiles[b].height - st.tiles[a].height || a - b);
    for (const i of order) {
      const f = (flow.get(i) ?? 0) + 1;
      flow.set(i, f);
      const d = down.get(i)!;
      if (st.tiles[d].river) flow.set(d, (flow.get(d) ?? 0) + f);
    }
    const ups = new Map<number, number[]>();
    for (const [i, d] of down) { if (!ups.has(d)) ups.set(d, []); ups.get(d)!.push(i); }
    const pt = (i: number) => {
      const c = this.center(i);
      if (isWater(st.tiles[i].terrain)) return c;
      return { x: c.x + (jitter(i, 71) - 0.5) * S * 0.5, y: c.y + (jitter(i, 72) - 0.5) * S * 0.4 };
    };
    const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const segs: Array<{ a: { x: number; y: number }; c: { x: number; y: number }; b: { x: number; y: number }; w: number }> = [];
    for (const i of order) {
      const p = pt(i);
      const d = down.get(i)!;
      const end = isWater(st.tiles[d].terrain) ? mid(p, this.center(d)) : mid(p, pt(d));
      const w = S * Math.min(0.2, 0.05 + 0.022 * (flow.get(i) ?? 1));
      const from = ups.get(i)?.length ? null : p;
      if (from) segs.push({ a: from, c: from, b: end, w: w * 0.7 });
      else for (const u of ups.get(i)!) segs.push({ a: mid(pt(u), p), c: p, b: end, w });
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [k, col] of [[1.9, 'rgba(14,18,18,0.55)'], [1, '#34474f'], [0.35, 'rgba(120,145,150,0.35)']] as const) {
      ctx.strokeStyle = col;
      for (const g of segs) {
        ctx.lineWidth = g.w * k;
        ctx.beginPath(); ctx.moveTo(g.a.x, g.a.y); ctx.quadraticCurveTo(g.c.x, g.c.y, g.b.x, g.b.y); ctx.stroke();
      }
    }
  }

  worldSize(): { w: number; h: number } {
    const st = this.state!;
    return { w: st.world.width * S * Math.sqrt(3) + S * Math.sqrt(3) / 2 + MARGIN * 2, h: st.world.height * S * 1.5 + S / 2 + MARGIN * 2 };
  }

  center(index: number): { x: number; y: number } {
    const st = this.state!;
    const col = index % st.world.width;
    const row = Math.floor(index / st.world.width);
    return { x: MARGIN + S * Math.sqrt(3) * (col + 0.5 * (row & 1)) + S * Math.sqrt(3) / 2, y: MARGIN + S + row * S * 1.5 };
  }

  setState(state: GameState, resetCache = false): void {
    const fresh = this.state?.gameId !== state.gameId;
    this.state = state;
    if (fresh || resetCache) this.cache = null;
    this.visible = visibleTiles(state, state.playerRealmId);
    this.explored = new Set(state.realms[state.playerRealmId].explored);
    this.requestDraw();
  }

  resize(): void {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.w = r.width;
    this.h = r.height;
    this.canvas.width = Math.round(r.width * this.dpr);
    this.canvas.height = Math.round(r.height * this.dpr);
    this.clampCam();
    this.requestDraw();
  }

  minZoom(): number {
    if (!this.state) return 0.3;
    const ws = this.worldSize();
    // Die Karte füllt den Bildschirm stets aus (kein leerer Rand)
    return Math.max(0.2, Math.max(this.w / ws.w, this.h / ws.h));
  }

  clampCam(): void {
    if (!this.state) return;
    const ws = this.worldSize();
    this.cam.zoom = Math.max(this.minZoom(), Math.min(3, this.cam.zoom));
    const hw = this.w / 2 / this.cam.zoom;
    const hh = this.h / 2 / this.cam.zoom;
    this.cam.x = ws.w <= hw * 2 ? ws.w / 2 : Math.max(hw, Math.min(ws.w - hw, this.cam.x));
    // unten etwas Spielraum, damit Felder über dem Auswahl-Panel liegen können
    this.cam.y = Math.max(hh, Math.min(ws.h - hh + this.h * this.bottomSlack / this.cam.zoom, this.cam.y));
  }

  focusTile(index: number, zoom?: number): void {
    const c = this.center(index);
    this.cam.x = c.x;
    this.cam.y = c.y;
    if (zoom) this.cam.zoom = zoom;
    this.clampCam();
    this.requestDraw();
  }

  /** Rückt ein Feld in den oberen Kartenbereich, falls ein Panel den unteren Teil verdeckt. */
  revealTile(index: number, coveredFraction: number): void {
    const c = this.center(index);
    const sy = (c.y - this.cam.y) * this.cam.zoom + this.h / 2;
    const limit = this.h * (1 - coveredFraction) - S * this.cam.zoom;
    if (sy <= limit && sy > S * this.cam.zoom) return;
    this.bottomSlack = coveredFraction;
    const want = this.h * (1 - coveredFraction) * 0.45;
    this.cam.y = c.y - (want - this.h / 2) / this.cam.zoom;
    this.clampCam();
    this.requestDraw();
  }

  worldToScreen(index: number): { x: number; y: number } {
    const c = this.center(index);
    return { x: (c.x - this.cam.x) * this.cam.zoom + this.w / 2, y: (c.y - this.cam.y) * this.cam.zoom + this.h / 2 };
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: (sx - this.w / 2) / this.cam.zoom + this.cam.x, y: (sy - this.h / 2) / this.cam.zoom + this.cam.y };
  }

  tileAt(sx: number, sy: number): number | null {
    if (!this.state) return null;
    const wpt = this.screenToWorld(sx, sy);
    const x = wpt.x - MARGIN - S * Math.sqrt(3) / 2;
    const y = wpt.y - MARGIN - S;
    const a = pixelToHex(x, y, S);
    const i = indexOf(this.state.world, a.q, a.r);
    return i >= 0 ? i : null;
  }

  requestDraw(): void {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(); });
  }

  private buildCache(scale: number): void {
    const ws = this.worldSize();
    const c = document.createElement('canvas');
    c.width = Math.ceil(ws.w * scale);
    c.height = Math.ceil(ws.h * scale);
    const ctx = c.getContext('2d')!;
    ctx.scale(scale, scale);
    if (this.painted()) this.drawPaintedTerrain(ctx);
    else this.drawTerrain(ctx, true);
    this.cache = { canvas: c, scale };
  }

  private hexPath(ctx: CanvasRenderingContext2D, index: number, inset = 0): void {
    const c = this.center(index);
    const pts = hexCorners(c.x, c.y, S - inset);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < 6; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }

  /** Kornige Papierstruktur (einmal erzeugt, nicht spielrelevanter Grafikzufall). */
  private grainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const g = c.getContext('2d')!;
    const img = g.createImageData(96, 96);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 128 + (fxRandom() - 0.5) * 70;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return ctx.createPattern(c, 'repeat');
  }

  private edgeNeighbor(index: number, e: number): number {
    const st = this.state!;
    const t = st.tiles[index];
    const d = AXIAL_DIRECTIONS[EDGE_TO_DIRECTION[e]];
    return indexOf(st.world, t.q + d.q, t.r + d.r);
  }

  /** Gemalte Geländeebene: Tiefwasser, nahtloses Land mit weichen Übergängen, Küsten, Flüsse, Symbole. */
  private drawTerrain(ctx: CanvasRenderingContext2D, glyphs: boolean): void {
    const st = this.state!;
    const ws = this.worldSize();
    const sea = ctx.createRadialGradient(ws.w / 2, ws.h / 2, ws.h * 0.2, ws.w / 2, ws.h / 2, ws.w * 0.75);
    sea.addColorStop(0, '#1d2e3a');
    sea.addColorStop(1, '#0b141b');
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, ws.w, ws.h);
    const water = (i: number) => i < 0 || isWater(st.tiles[i].terrain);
    // Flachwasser an Küsten
    for (const t of st.tiles) {
      if (!isWater(t.terrain)) continue;
      const nearLand = [0, 1, 2, 3, 4, 5].some((e) => !water(this.edgeNeighbor(t.index, e)));
      if (!nearLand && t.terrain !== 'lake') continue;
      const c = this.center(t.index);
      const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, S * 1.35);
      g.addColorStop(0, t.terrain === 'lake' ? 'rgba(62,92,108,.95)' : 'rgba(52,82,96,.85)');
      g.addColorStop(1, 'rgba(40,64,78,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(c.x, c.y, S * 1.35, 0, Math.PI * 2); ctx.fill();
    }
    // Land: leicht vergrößerte Felder ohne Kanten, dann weiche Farbflecken für fließende Übergänge
    const landColor = (t: (typeof st.tiles)[number]) => {
      const f = t.terrain === 'grassland' || t.terrain === 'farmland' ? Math.round((t.fertility - 0.6) * 30) : 0;
      const h = Math.round((t.height - 0.5) * 24);
      return shade(TERRAIN[t.terrain].color, f + h + Math.round((jitter(t.index, 7) - 0.5) * 10));
    };
    for (const t of st.tiles) {
      if (isWater(t.terrain)) continue;
      this.hexPath(ctx, t.index, -1.2);
      ctx.fillStyle = landColor(t);
      ctx.fill();
    }
    ctx.save();
    this.landClip(ctx);
    for (const t of st.tiles) {
      if (isWater(t.terrain)) continue;
      const c = this.center(t.index);
      const g = ctx.createRadialGradient(c.x, c.y, S * 0.2, c.x, c.y, S * 1.25);
      g.addColorStop(0, withAlpha(rgbToHex(landColor(t)), 0.55));
      g.addColorStop(1, withAlpha(rgbToHex(landColor(t)), 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(c.x, c.y, S * 1.25, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // Licht von links oben: helle Hänge, dunkle Senken
    for (const t of st.tiles) {
      if (isWater(t.terrain)) continue;
      const c = this.center(t.index);
      const g = ctx.createLinearGradient(c.x - S, c.y - S, c.x + S, c.y + S);
      g.addColorStop(0, 'rgba(255,240,200,0.07)');
      g.addColorStop(1, 'rgba(0,0,0,0.12)');
      this.hexPath(ctx, t.index, -1.2);
      ctx.fillStyle = g;
      ctx.fill();
    }
    // Küstenlinie: Sandsaum, dunkle Kante, Gischt
    ctx.lineCap = 'round';
    for (const t of st.tiles) {
      if (isWater(t.terrain)) continue;
      const c = this.center(t.index);
      const pts = hexCorners(c.x, c.y, S);
      for (let e = 0; e < 6; e++) {
        if (!water(this.edgeNeighbor(t.index, e))) continue;
        const [a, b] = [pts[e], pts[(e + 1) % 6]];
        const seg = (w: number, color: string, inset: number) => {
          const ax = a[0] + (c.x - a[0]) * inset; const ay = a[1] + (c.y - a[1]) * inset;
          const bx = b[0] + (c.x - b[0]) * inset; const by = b[1] + (c.y - b[1]) * inset;
          ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
        };
        seg(S * 0.22, 'rgba(176,152,104,0.55)', 0.08);
        seg(S * 0.06, 'rgba(30,22,14,0.75)', 0);
        seg(S * 0.05, 'rgba(210,225,225,0.28)', -0.12);
      }
    }
    // Flüsse als geschwungene Linien
    const river = (draw: (w: number, col: string) => void) => { draw(S * 0.2, 'rgba(18,28,34,0.8)'); draw(S * 0.12, '#4d7590'); };
    river((w, col) => {
      ctx.strokeStyle = col; ctx.lineWidth = w;
      for (const t of st.tiles) {
        if (!t.river) continue;
        const a = this.center(t.index);
        for (const d of AXIAL_DIRECTIONS) {
          const n = indexOf(st.world, t.q + d.q, t.r + d.r);
          if (n < 0) continue;
          const nt = st.tiles[n];
          if ((nt.river && n > t.index) || (isWater(nt.terrain) && nt.height < t.height)) {
            const b = this.center(n);
            const end = isWater(nt.terrain) ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : b;
            const mx = (a.x + end.x) / 2 + (jitter(t.index, n) - 0.5) * S * 0.5;
            const my = (a.y + end.y) / 2 + (jitter(n, t.index) - 0.5) * S * 0.5;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx, my, end.x, end.y); ctx.stroke();
          }
        }
      }
    });
    // Papierkorn
    const pat = this.grainPattern(ctx);
    if (pat) {
      ctx.save();
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, ws.w, ws.h);
      ctx.restore();
    }
    if (glyphs) {
      // von oben nach unten zeichnen, damit Berge und Bäume einander überlappen
      for (const t of st.tiles) { const c = this.center(t.index); drawTerrainGlyph(ctx, t.terrain, c.x, c.y, S, t.index); }
    }
  }

  private landClip(ctx: CanvasRenderingContext2D): void {
    const st = this.state!;
    ctx.beginPath();
    for (const t of st.tiles) {
      if (isWater(t.terrain)) continue;
      const c = this.center(t.index);
      const pts = hexCorners(c.x, c.y, S + 1.2);
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < 6; k++) ctx.lineTo(pts[k][0], pts[k][1]);
      ctx.closePath();
    }
    ctx.clip();
  }

  draw(): void {
    const t0 = performance.now();
    const ctx = this.ctx;
    const st = this.state;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0d1218';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (!st) return;
    const z = this.cam.zoom;
    ctx.setTransform(this.dpr * z, 0, 0, this.dpr * z, this.dpr * (this.w / 2 - this.cam.x * z), this.dpr * (this.h / 2 - this.cam.y * z));
    // 1. Gelände (zwischengespeichert; Detailstufe nach Zoom)
    const want = Math.min(2, Math.max(0.5, Math.round(z * this.dpr * 2) / 2));
    if (!this.cache || this.cache.scale !== want) this.buildCache(want);
    const ws = this.worldSize();
    ctx.drawImage(this.cache!.canvas, 0, 0, ws.w, ws.h);
    const view = this.viewRect();
    const inView = (i: number) => { const c = this.center(i); return c.x > view.x0 - S && c.x < view.x1 + S && c.y > view.y0 - S && c.y < view.y1 + S; };
    // 2. Politische Ebene / Ressourcen
    for (const t of st.tiles) {
      if (!t.provinceId || !inView(t.index)) continue;
      const p = st.provinces[t.provinceId];
      if (this.mode === 'political' && p.ownerId) {
        this.hexPath(ctx, t.index);
        ctx.fillStyle = withAlpha(st.realms[p.ownerId].color, 0.12);
        ctx.fill();
        if (p.controllerId && p.controllerId !== p.ownerId) this.hatch(ctx, t.index, st.realms[p.controllerId].color);
      }
      if (this.mode === 'resources') {
        this.hexPath(ctx, t.index, S * 0.55);
        ctx.fillStyle = `rgba(212,186,125,${(0.15 + t.fertility * 0.6).toFixed(2)})`;
        ctx.fill();
        if (t.iron) { const c = this.center(t.index); ctx.fillStyle = '#9aa5ad'; ctx.beginPath(); ctx.arc(c.x + S * 0.42, c.y - S * 0.3, S * 0.12, 0, Math.PI * 2); ctx.fill(); }
      }
    }
    // 3. Grenzen: Provinzgrenzen als feine Tintenpunkte, Reichsgrenzen als leuchtendes Band in Reichsfarbe
    const realmSegs: Array<[number, number, number, number, string]> = [];
    ctx.setLineDash([S * 0.08, S * 0.1]);
    ctx.strokeStyle = 'rgba(25,18,10,0.6)';
    ctx.lineWidth = S * 0.035;
    ctx.beginPath();
    for (const t of st.tiles) {
      if (!t.provinceId || !inView(t.index)) continue;
      const p = st.provinces[t.provinceId];
      const c = this.center(t.index);
      const pts = hexCorners(c.x, c.y, S);
      for (let e = 0; e < 6; e++) {
        const n = this.edgeNeighbor(t.index, e);
        const np = n >= 0 && st.tiles[n].provinceId ? st.provinces[st.tiles[n].provinceId!] : null;
        if (np && np.id === p.id) continue;
        const [a, b] = [pts[e], pts[(e + 1) % 6]];
        if ((!np || np.ownerId !== p.ownerId) && p.ownerId) {
          // leicht nach innen versetzt, damit beide Reichsfarben nebeneinander sichtbar sind
          const k = 0.06;
          realmSegs.push([a[0] + (c.x - a[0]) * k, a[1] + (c.y - a[1]) * k, b[0] + (c.x - b[0]) * k, b[1] + (c.y - b[1]) * k, st.realms[p.ownerId].color]);
        } else if (np && n > t.index) { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
      }
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineCap = 'round';
    // schlichte, dünne Linie in Reichsfarbe mit feinem dunklen Unterstrich (kein Leuchtrand)
    for (const [w, dark] of [[0.075, true], [0.04, false]] as const) {
      for (const [x1, y1, x2, y2, col] of realmSegs) {
        ctx.strokeStyle = dark ? 'rgba(8,7,6,0.7)' : withAlpha(col, 0.95);
        ctx.lineWidth = S * w;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
    }
    // 4. Siedlungen und Gebäude
    for (const p of Object.values(st.provinces)) {
      if (!inView(p.seatTile) || !this.explored.has(p.seatTile)) continue;
      const c = this.center(p.seatTile);
      const owner = p.ownerId ? st.realms[p.ownerId] : null;
      const capital = !!owner && owner.capitalProvinceId === p.id;
      const name = p.siege ? 'besieged' : capital ? 'capital' : p.fortLevel > 0 ? 'fortress'
        : p.population < 150 ? 'hamlet' : p.population < 400 ? 'village' : p.population < 900 ? 'town' : 'city';
      const walls = p.ownerId ? fortLevelOf(st, p.id) - p.fortLevel : 0;
      if (walls > 0) drawWalls(ctx, c.x, c.y + S * 0.08, S, walls);
      const img = sprite(`settlements/${name}`);
      if (img) {
        const w = S * (capital || name === 'city' ? 1.9 : name === 'hamlet' ? 1.25 : 1.55);
        const h = w * img.height / img.width;
        ctx.drawImage(img, c.x - w / 2, c.y + S * 0.45 - h, w, h);
      } else drawSettlement(ctx, c.x, c.y, S, p.population, capital, owner ? owner.color : null);
      if (p.siege) { ctx.strokeStyle = '#c0392b'; ctx.lineWidth = S * 0.06; ctx.setLineDash([S * 0.12, S * 0.08]); ctx.beginPath(); ctx.arc(c.x, c.y, S * 0.7, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
    }
    if (z >= 0.7) {
      for (const b of Object.values(st.buildings)) {
        if (!inView(b.tile) || !this.visible.has(b.tile)) continue;
        const prov = st.provinces[b.provinceId];
        if (b.tile === prov.seatTile) continue;
        const c = this.center(b.tile);
        const img = sprite(`buildings/${b.type}`);
        const building = b.buildMonthsLeft > 0 && !b.upgrading;
        if (img) {
          const w = S * 1.25;
          const h = w * img.height / img.width;
          ctx.save();
          if (building) ctx.globalAlpha = 0.55;
          ctx.drawImage(img, c.x - w / 2, c.y + S * 0.5 - h, w, h);
          ctx.restore();
          if (building) drawBuildingMark(ctx, b.type, c.x + S * 0.45, c.y + S * 0.35, S * 0.8, true);
        } else drawBuildingMark(ctx, b.type, c.x, c.y + S * 0.42, S, building);
      }
    }
    // 5. Nebel des Krieges: dunkle Wolken mit weichem Rand und hellen Schwaden statt Kästchen
    const fog = st.tiles.filter((t) => inView(t.index) && !this.explored.has(t.index));
    for (const t of fog) {
      const c = this.center(t.index);
      const g = ctx.createRadialGradient(c.x, c.y, S * 0.6, c.x, c.y, S * 1.7);
      g.addColorStop(0, 'rgba(14,13,11,1)');
      g.addColorStop(1, 'rgba(14,13,11,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(c.x, c.y, S * 1.7, 0, Math.PI * 2); ctx.fill();
    }
    for (const t of fog) {
      this.hexPath(ctx, t.index, -1.5);
      ctx.fillStyle = '#0e0d0b';
      ctx.fill();
    }
    for (const t of fog) {
      if (jitter(t.index, 51) > 0.55) continue;
      const c = this.center(t.index);
      const ox = (jitter(t.index, 52) - 0.5) * S;
      const oy = (jitter(t.index, 53) - 0.5) * S;
      const g = ctx.createRadialGradient(c.x + ox, c.y + oy, 0, c.x + ox, c.y + oy, S * 1.4);
      g.addColorStop(0, 'rgba(70,66,58,0.16)');
      g.addColorStop(1, 'rgba(70,66,58,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(c.x + ox, c.y + oy, S * 1.4, 0, Math.PI * 2); ctx.fill();
    }
    for (const t of st.tiles) {
      if (!inView(t.index) || !this.explored.has(t.index) || this.visible.has(t.index)) continue;
      this.hexPath(ctx, t.index, -1);
      ctx.fillStyle = 'rgba(14,13,11,0.38)';
      ctx.fill();
    }
    // 6. Auswahl und Marschweg
    if (this.sel.tile !== null) { this.hexPath(ctx, this.sel.tile, S * 0.06); ctx.strokeStyle = '#f2dc9b'; ctx.lineWidth = S * 0.09; ctx.stroke(); }
    const pathOf = (tiles: number[], from: number, color: string) => {
      if (!tiles.length) return;
      ctx.strokeStyle = color; ctx.lineWidth = S * 0.08; ctx.setLineDash([S * 0.16, S * 0.12]);
      ctx.beginPath(); const a = this.center(from); ctx.moveTo(a.x, a.y);
      for (const t of tiles) { const c = this.center(t); ctx.lineTo(c.x, c.y); }
      ctx.stroke(); ctx.setLineDash([]);
    };
    const selArmy = this.sel.armyId ? st.armies[this.sel.armyId] : null;
    if (selArmy) pathOf(selArmy.path, selArmy.tile, 'rgba(242,220,155,0.85)');
    if (selArmy && this.sel.path.length) pathOf(this.sel.path, selArmy.tile, '#e07a5f');
    // 7. Armeen (nur sichtbare)
    const byTile = new Map<number, string[]>();
    for (const a of Object.values(st.armies).sort((x, y) => compareIds(x.id, y.id))) {
      if (!this.visible.has(a.tile) || !inView(a.tile)) continue;
      if (!byTile.has(a.tile)) byTile.set(a.tile, []);
      byTile.get(a.tile)!.push(a.id);
    }
    for (const [tile, ids] of byTile) {
      const c = this.center(tile);
      ids.forEach((id, k) => {
        const a = st.armies[id];
        const onSeat = !!st.tiles[tile].provinceId && st.provinces[st.tiles[tile].provinceId!].seatTile === tile;
        const x = c.x + (k - (ids.length - 1) / 2) * S * 0.75 + (onSeat ? S * 0.62 : 0);
        const kind = a.path.length ? 'march' : (['light_cavalry', 'spearmen', 'archers', 'militia'] as const).reduce((m, u) => (a.units[u] > a.units[m] ? u : m), 'militia' as 'light_cavalry' | 'spearmen' | 'archers' | 'militia');
        const img = sprite(`units/${kind}`);
        if (img) {
          const w = S * (onSeat ? 0.95 : 1.15);
          const h = w * img.height / img.width;
          if (id === this.sel.armyId) {
            ctx.strokeStyle = '#f2dc9b'; ctx.lineWidth = S * 0.06;
            ctx.beginPath(); ctx.ellipse(x, c.y - S * 0.05, w * 0.52, w * 0.22, 0, 0, Math.PI * 2); ctx.stroke();
          }
          ctx.drawImage(img, x - w / 2, c.y + (onSeat ? S * 0.55 : -S * 0.1) - h, w, h);
          this.drawArmy(ctx, x + w * 0.38, c.y + (onSeat ? -S * 0.3 : -S * 0.85), st.realms[a.ownerId].color, armySize(a), id === this.sel.armyId);
        } else this.drawArmy(ctx, x, c.y - S * 0.42, st.realms[a.ownerId].color, armySize(a), id === this.sel.armyId);
      });
    }
    // 8. Beschriftungen nach Zoomstufe
    ctx.textAlign = 'center';
    if (z >= 0.85) {
      ctx.font = `italic 600 ${S * 0.32}px 'EB Garamond', Georgia, serif`;
      for (const p of Object.values(st.provinces)) {
        if (!this.explored.has(p.seatTile) || !inView(p.seatTile)) continue;
        const c = this.center(p.seatTile);
        label(ctx, p.name, c.x, c.y + S * 0.74);
      }
    } else {
      ctx.font = `700 ${Math.min(S * 1.1, 16 / z)}px Cinzel, Georgia, serif`;
      for (const r of Object.values(st.realms)) {
        if (!r.alive) continue;
        const cap = st.provinces[r.capitalProvinceId];
        if (!this.explored.has(cap.seatTile)) continue;
        const c = this.center(cap.seatTile);
        label(ctx, r.name, c.x, c.y + S * 0.95);
      }
    }
    // 9. Vignette (Bildschirmraum)
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const vg = ctx.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.22, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(0.55, 'rgba(4,4,3,0.25)');
    vg.addColorStop(1, 'rgba(2,2,1,0.78)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, this.w, this.h);
    this.lastFrameMs = performance.now() - t0;
  }

  private viewRect() {
    const a = this.screenToWorld(0, 0);
    const b = this.screenToWorld(this.w, this.h);
    return { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
  }

  private hatch(ctx: CanvasRenderingContext2D, index: number, color: string): void {
    ctx.save();
    this.hexPath(ctx, index);
    ctx.clip();
    const c = this.center(index);
    ctx.strokeStyle = withAlpha(color, 0.85);
    ctx.lineWidth = S * 0.1;
    for (let k = -3; k <= 3; k++) { ctx.beginPath(); ctx.moveTo(c.x + k * S * 0.35 - S, c.y + S); ctx.lineTo(c.x + k * S * 0.35 + S, c.y - S); ctx.stroke(); }
    ctx.restore();
  }

  private drawArmy(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, n: number, selected: boolean): void {
    const w = S * 0.5;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y - w * 0.55); ctx.lineTo(x + w / 2, y - w * 0.55); ctx.lineTo(x + w / 2, y);
    ctx.quadraticCurveTo(x + w / 2, y + w * 0.45, x, y + w * 0.62); ctx.quadraticCurveTo(x - w / 2, y + w * 0.45, x - w / 2, y); ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = selected ? '#fff2c8' : '#d4ba7d'; ctx.lineWidth = selected ? S * 0.09 : S * 0.05; ctx.stroke();
    ctx.font = `700 ${S * 0.3}px 'EB Garamond', Georgia, serif`;
    ctx.textAlign = 'center';
    label(ctx, String(n), x, y + w * 1.15);
  }
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number): void {
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(12,10,7,0.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = '#cbbd9c';
  ctx.fillText(text, x, y);
}


function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, v + amt));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

export function withAlpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

function rgbToHex(rgb: string): string {
  const m = rgb.match(/\d+/g)!.map(Number);
  return '#' + m.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('');
}

/** Stadtmauer um einen Verwaltungssitz: 1 Palisade (Holz), 2 Steinmauer, 3 Festungsmauer mit Türmen. */
function drawWalls(ctx: CanvasRenderingContext2D, x: number, y: number, S: number, level: number): void {
  const pts = hexCorners(x, y, S * 0.84).map(([px, py]) => [px, y + (py - y) * 0.72] as [number, number]);
  const ring = () => { ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.closePath(); };
  ctx.save();
  ctx.lineJoin = 'miter';
  // Schlagschatten, Mauerkörper, Zinnen bzw. Pfahlspitzen
  ring(); ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = S * (level === 1 ? 0.13 : 0.17); ctx.stroke();
  ring(); ctx.strokeStyle = level === 1 ? '#3a2a1a' : '#3b3833'; ctx.lineWidth = S * (level === 1 ? 0.08 : 0.11); ctx.stroke();
  ctx.setLineDash(level === 1 ? [S * 0.025, S * 0.035] : [S * 0.05, S * 0.045]);
  ring(); ctx.strokeStyle = level === 1 ? '#5c4429' : '#59554c'; ctx.lineWidth = S * (level === 1 ? 0.05 : 0.055); ctx.stroke();
  ctx.setLineDash([]);
  if (level >= 2) {
    for (const [px, py] of pts) {
      const r = S * (level === 3 ? 0.1 : 0.065);
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(px - r * 1.1, py - r * 0.6, r * 2.2, r * 2.2);
      ctx.fillStyle = level === 3 ? '#4a463f' : '#423f39'; ctx.fillRect(px - r, py - r, r * 2, r * 2);
      ctx.strokeStyle = '#1c1a17'; ctx.lineWidth = S * 0.015; ctx.strokeRect(px - r, py - r, r * 2, r * 2);
      if (level === 3) { ctx.fillStyle = '#5e2a20'; ctx.beginPath(); ctx.moveTo(px - r * 1.1, py - r); ctx.lineTo(px, py - r * 2.3); ctx.lineTo(px + r * 1.1, py - r); ctx.closePath(); ctx.fill(); }
    }
  }
  ctx.restore();
}
