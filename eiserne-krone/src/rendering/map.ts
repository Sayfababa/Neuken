// Weltkarte (Canvas 2D): Gelände-Cache, Level of Detail, politische Ebenen, Armeen, Auswahl.
// Die Karte liest den GameState nur; sie verändert ihn nie.
import { EDGE_TO_DIRECTION, AXIAL_DIRECTIONS, hexCorners, indexOf, pixelToHex } from '../core/hex';
import { armySize, compareIds } from '../core/queries';
import type { GameState } from '../core/types';
import { TERRAIN, isWater } from '../data/terrain';
import { visibleTiles } from '../simulation/visibility';
import { drawBuildingMark, drawSettlement, drawTerrainGlyph } from './glyphs';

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

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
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
    return Math.max(0.2, Math.min(this.w / ws.w, this.h / ws.h) * 0.95);
  }

  clampCam(): void {
    if (!this.state) return;
    const ws = this.worldSize();
    this.cam.zoom = Math.max(this.minZoom(), Math.min(3, this.cam.zoom));
    this.cam.x = Math.max(0, Math.min(ws.w, this.cam.x));
    this.cam.y = Math.max(-ws.h * 0.3, Math.min(ws.h * 1.3, this.cam.y));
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
    const want = this.h * (1 - coveredFraction) * 0.45;
    this.cam.y = c.y - (want - this.h / 2) / this.cam.zoom;
    this.clampCam();
    this.requestDraw();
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
    this.drawTerrain(ctx, true);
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

  private drawTerrain(ctx: CanvasRenderingContext2D, glyphs: boolean): void {
    const st = this.state!;
    const ws = this.worldSize();
    ctx.fillStyle = TERRAIN.sea.color;
    ctx.fillRect(0, 0, ws.w, ws.h);
    for (const t of st.tiles) {
      this.hexPath(ctx, t.index);
      const f = t.terrain === 'grassland' || t.terrain === 'farmland' ? Math.round((t.fertility - 0.6) * 30) : 0;
      ctx.fillStyle = shade(TERRAIN[t.terrain].color, f);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // Flüsse
    ctx.strokeStyle = '#4f7590';
    ctx.lineCap = 'round';
    ctx.lineWidth = S * 0.13;
    for (const t of st.tiles) {
      if (!t.river) continue;
      const a = this.center(t.index);
      for (const d of AXIAL_DIRECTIONS.slice(0, 3)) {
        const n = indexOf(st.world, t.q + d.q, t.r + d.r);
        if (n >= 0 && st.tiles[n].river) { const b = this.center(n); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
      for (const d of AXIAL_DIRECTIONS) {
        const n = indexOf(st.world, t.q + d.q, t.r + d.r);
        if (n >= 0 && isWater(st.tiles[n].terrain) && st.tiles[n].height < t.height) {
          const b = this.center(n); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo((a.x + b.x) / 2, (a.y + b.y) / 2); ctx.stroke(); break;
        }
      }
    }
    if (glyphs) for (const t of st.tiles) { const c = this.center(t.index); drawTerrainGlyph(ctx, t.terrain, c.x, c.y, S, t.index); }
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
        ctx.fillStyle = withAlpha(st.realms[p.ownerId].color, 0.32);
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
    // 3. Grenzen: Provinzen dünn, Reiche kräftig in Reichsfarbe
    for (const t of st.tiles) {
      if (!t.provinceId || !inView(t.index)) continue;
      const p = st.provinces[t.provinceId];
      const c = this.center(t.index);
      const pts = hexCorners(c.x, c.y, S);
      for (let e = 0; e < 6; e++) {
        const d = AXIAL_DIRECTIONS[EDGE_TO_DIRECTION[e]];
        const n = indexOf(st.world, t.q + d.q, t.r + d.r);
        const np = n >= 0 && st.tiles[n].provinceId ? st.provinces[st.tiles[n].provinceId!] : null;
        if (np && np.id === p.id) continue;
        const realmEdge = !np || np.ownerId !== p.ownerId;
        if (realmEdge && p.ownerId) { ctx.strokeStyle = st.realms[p.ownerId].color; ctx.lineWidth = S * 0.14; }
        else { ctx.strokeStyle = 'rgba(20,16,10,0.55)'; ctx.lineWidth = S * 0.04; }
        ctx.beginPath(); ctx.moveTo(pts[e][0], pts[e][1]); ctx.lineTo(pts[(e + 1) % 6][0], pts[(e + 1) % 6][1]); ctx.stroke();
      }
    }
    // 4. Siedlungen und Gebäude
    for (const p of Object.values(st.provinces)) {
      if (!inView(p.seatTile) || !this.explored.has(p.seatTile)) continue;
      const c = this.center(p.seatTile);
      const owner = p.ownerId ? st.realms[p.ownerId] : null;
      drawSettlement(ctx, c.x, c.y, S, p.population, !!owner && owner.capitalProvinceId === p.id, owner ? owner.color : null);
      if (p.siege) { ctx.strokeStyle = '#c0392b'; ctx.lineWidth = S * 0.06; ctx.setLineDash([S * 0.12, S * 0.08]); ctx.beginPath(); ctx.arc(c.x, c.y, S * 0.7, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
    }
    if (z >= 0.7) {
      for (const b of Object.values(st.buildings)) {
        if (!inView(b.tile) || !this.visible.has(b.tile)) continue;
        const prov = st.provinces[b.provinceId];
        if (b.tile === prov.seatTile) continue;
        const c = this.center(b.tile);
        drawBuildingMark(ctx, b.type, c.x, c.y + S * 0.42, S, b.buildMonthsLeft > 0 && !b.upgrading);
      }
    }
    // 5. Nebel des Krieges
    for (const t of st.tiles) {
      if (!inView(t.index)) continue;
      if (!this.explored.has(t.index)) { this.hexPath(ctx, t.index); ctx.fillStyle = '#16140f'; ctx.fill(); ctx.strokeStyle = '#211e17'; ctx.lineWidth = 1; ctx.stroke(); }
      else if (!this.visible.has(t.index)) { this.hexPath(ctx, t.index); ctx.fillStyle = 'rgba(16,16,14,0.45)'; ctx.fill(); }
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
        const x = c.x + (k - (ids.length - 1) / 2) * S * 0.62;
        this.drawArmy(ctx, x, c.y - S * 0.42, st.realms[a.ownerId].color, armySize(a), id === this.sel.armyId);
      });
    }
    // 8. Beschriftungen nach Zoomstufe
    ctx.textAlign = 'center';
    if (z >= 0.85) {
      ctx.font = `600 ${S * 0.3}px 'EB Garamond', Georgia, serif`;
      for (const p of Object.values(st.provinces)) {
        if (!this.explored.has(p.seatTile) || !inView(p.seatTile)) continue;
        const c = this.center(p.seatTile);
        label(ctx, p.name, c.x, c.y + S * 0.74);
      }
    } else {
      ctx.font = `700 ${Math.min(S * 1.1, 15 / z)}px Cinzel, Georgia, serif`;
      for (const r of Object.values(st.realms)) {
        if (!r.alive) continue;
        const cap = st.provinces[r.capitalProvinceId];
        if (!this.explored.has(cap.seatTile)) continue;
        const c = this.center(cap.seatTile);
        label(ctx, r.name, c.x, c.y + S * 0.95);
      }
    }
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
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(10,9,7,0.9)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = '#efe2c2';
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
