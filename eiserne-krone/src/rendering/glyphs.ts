// Gezeichnete Geländesymbole, Siedlungen und Gebäudemarken (eigene, prozedurale Grafik).
import type { BuildingType, TerrainId } from '../core/types';

type Ctx = CanvasRenderingContext2D;

/** Deterministischer, nicht spielrelevanter Grafik-Zufall je Feld. */
export function jitter(seed: number, k: number): number {
  let h = (seed * 374761393 + k * 668265263) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function tree(ctx: Ctx, x: number, y: number, s: number, dark: boolean): void {
  ctx.fillStyle = '#2a1d12';
  ctx.fillRect(x - s * 0.06, y, s * 0.12, s * 0.22);
  ctx.beginPath();
  ctx.moveTo(x, y - s * 0.55);
  ctx.lineTo(x + s * 0.28, y + s * 0.04);
  ctx.lineTo(x - s * 0.28, y + s * 0.04);
  ctx.closePath();
  ctx.fillStyle = dark ? '#142014' : '#253a22';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x, y - s * 0.55);
  ctx.lineTo(x - s * 0.28, y + s * 0.04);
  ctx.lineTo(x - s * 0.05, y + s * 0.04);
  ctx.closePath();
  ctx.fillStyle = dark ? '#1f301e' : '#3b5534';
  ctx.fill();
}

function peak(ctx: Ctx, x: number, y: number, w: number, h: number, snow: boolean): void {
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.lineTo(x, y - h);
  ctx.lineTo(x + w, y);
  ctx.closePath();
  ctx.fillStyle = '#6d675d';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w * 0.15, y);
  ctx.closePath();
  ctx.fillStyle = '#4a463f';
  ctx.fill();
  if (snow) {
    ctx.beginPath();
    ctx.moveTo(x, y - h);
    ctx.lineTo(x + w * 0.32, y - h * 0.62);
    ctx.lineTo(x, y - h * 0.7);
    ctx.lineTo(x - w * 0.34, y - h * 0.6);
    ctx.closePath();
    ctx.fillStyle = '#dcdcd4';
    ctx.fill();
  }
}

export function drawTerrainGlyph(ctx: Ctx, t: TerrainId, x: number, y: number, s: number, seed: number): void {
  const j = (k: number) => jitter(seed, k) - 0.5;
  switch (t) {
    case 'forest':
    case 'darkforest': {
      const dark = t === 'darkforest';
      const n = dark ? 9 : 7;
      const pts: Array<[number, number]> = [];
      for (let i = 0; i < n; i++) pts.push([j(i) * 1.2, j(i + 40) * 1.05]);
      pts.sort((a, b) => a[1] - b[1]);
      for (const [i, [dx, dy]] of pts.entries()) tree(ctx, x + dx * s * 0.8, y + dy * s * 0.75, s * (dark ? 0.5 : 0.44) * (0.85 + jitter(seed, i + 60) * 0.3), dark);
      break;
    }
    case 'hills':
      for (const [dx, dy, r] of [[-0.22, 0.18, 0.34], [0.26, 0.3, 0.28]]) {
        const cx = x + dx * s; const cy = y + dy * s;
        ctx.beginPath(); ctx.ellipse(cx, cy, r * s, r * s * 0.55, 0, Math.PI, 0); ctx.closePath();
        const g = ctx.createLinearGradient(cx - r * s, cy - r * s * 0.5, cx + r * s, cy);
        g.addColorStop(0, 'rgba(150,134,92,0.75)'); g.addColorStop(1, 'rgba(70,60,40,0.75)');
        ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = 'rgba(40,32,20,0.45)'; ctx.lineWidth = s * 0.025; ctx.stroke();
      }
      break;
    case 'mountains':
      peak(ctx, x - s * 0.28, y + s * 0.35, s * 0.46, s * 0.85, jitter(seed, 3) < 0.3);
      peak(ctx, x + s * 0.3, y + s * 0.45, s * 0.42, s * 0.7, false);
      break;
    case 'highmountains':
      peak(ctx, x - s * 0.1, y + s * 0.45, s * 0.7, s * 1.3, true);
      peak(ctx, x + s * 0.42, y + s * 0.5, s * 0.42, s * 0.8, true);
      break;
    case 'swamp':
      ctx.fillStyle = '#2c3b35';
      ctx.beginPath(); ctx.ellipse(x - s * 0.15, y + s * 0.15, s * 0.22, s * 0.08, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#6a7a48';
      ctx.lineWidth = s * 0.04;
      for (let i = 0; i < 4; i++) { const xx = x + (i - 1.5) * s * 0.16; ctx.beginPath(); ctx.moveTo(xx, y + s * 0.05); ctx.lineTo(xx + j(i) * s * 0.1, y - s * 0.22); ctx.stroke(); }
      break;
    case 'snow':
      ctx.fillStyle = '#e8e8e2';
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(x + j(i) * s * 0.9, y + j(i + 5) * s * 0.8, s * 0.04, 0, Math.PI * 2); ctx.fill(); }
      break;
    case 'wasteland':
      ctx.strokeStyle = '#4e4232';
      ctx.lineWidth = s * 0.035;
      ctx.beginPath(); ctx.moveTo(x - s * 0.3, y); ctx.lineTo(x - s * 0.05, y + s * 0.08); ctx.lineTo(x + s * 0.1, y - s * 0.06); ctx.lineTo(x + s * 0.32, y + s * 0.04); ctx.stroke();
      break;
    case 'farmland':
      ctx.strokeStyle = 'rgba(60,50,20,0.55)';
      ctx.lineWidth = s * 0.04;
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(x - s * 0.45, y + i * s * 0.14 + s * 0.1); ctx.lineTo(x + s * 0.45, y + i * s * 0.14 - s * 0.1); ctx.stroke(); }
      break;
    case 'grassland':
      ctx.strokeStyle = 'rgba(120,140,80,0.7)';
      ctx.lineWidth = s * 0.03;
      for (let i = 0; i < 3; i++) { const xx = x + j(i) * s * 0.8; const yy = y + j(i + 3) * s * 0.7; ctx.beginPath(); ctx.moveTo(xx - s * 0.06, yy); ctx.lineTo(xx, yy - s * 0.1); ctx.lineTo(xx + s * 0.06, yy); ctx.stroke(); }
      break;
    case 'sea':
    case 'lake':
      ctx.strokeStyle = t === 'lake' ? 'rgba(140,170,190,0.35)' : 'rgba(110,140,160,0.25)';
      ctx.lineWidth = s * 0.03;
      for (let i = 0; i < 2; i++) { const xx = x + j(i) * s * 0.6; const yy = y + j(i + 2) * s * 0.6; ctx.beginPath(); ctx.arc(xx, yy, s * 0.12, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
      break;
  }
}

export function drawSettlement(ctx: Ctx, x: number, y: number, s: number, pop: number, capital: boolean, color: string | null): void {
  const k = Math.min(1.6, 0.95 + pop / 900) * s;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(x, y + k * 0.32, k * 0.5, k * 0.12, 0, 0, Math.PI * 2); ctx.fill();
  const wall = '#8f846d';
  const dark = '#5c5444';
  if (color === null) {
    // Weiler: zwei Hütten
    for (const dx of [-0.17, 0.15]) {
      ctx.fillStyle = wall; ctx.fillRect(x + dx * k - k * 0.11, y - k * 0.04, k * 0.22, k * 0.2);
      ctx.fillStyle = '#5a3a22'; ctx.beginPath(); ctx.moveTo(x + dx * k - k * 0.15, y - k * 0.03); ctx.lineTo(x + dx * k, y - k * 0.2); ctx.lineTo(x + dx * k + k * 0.15, y - k * 0.03); ctx.fill();
    }
    return;
  }
  ctx.fillStyle = wall;
  ctx.fillRect(x - k * 0.34, y - k * 0.12, k * 0.68, k * 0.42);
  ctx.fillStyle = dark;
  ctx.fillRect(x + k * 0.05, y - k * 0.12, k * 0.29, k * 0.42);
  for (const dx of [-0.38, 0.28]) {
    ctx.fillStyle = wall; ctx.fillRect(x + dx * k, y - k * 0.3, k * 0.12, k * 0.6);
    ctx.fillStyle = '#3c2c20'; ctx.beginPath(); ctx.moveTo(x + dx * k - k * 0.03, y - k * 0.3); ctx.lineTo(x + dx * k + k * 0.06, y - k * 0.45); ctx.lineTo(x + dx * k + k * 0.15, y - k * 0.3); ctx.fill();
  }
  if (capital) {
    ctx.fillStyle = wall; ctx.fillRect(x - k * 0.1, y - k * 0.5, k * 0.2, k * 0.4);
    ctx.fillStyle = color; ctx.fillRect(x - k * 0.01, y - k * 0.78, k * 0.22, k * 0.12);
    ctx.strokeStyle = '#2a2116'; ctx.lineWidth = k * 0.03; ctx.beginPath(); ctx.moveTo(x - k * 0.01, y - k * 0.5); ctx.lineTo(x - k * 0.01, y - k * 0.8); ctx.stroke();
  }
  ctx.fillStyle = '#2a2116';
  ctx.fillRect(x - k * 0.06, y + k * 0.12, k * 0.12, k * 0.18);
}

export function drawBuildingMark(ctx: Ctx, type: BuildingType, x: number, y: number, s: number, building: boolean): void {
  const r = s * 0.2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20,18,14,0.85)'; ctx.fill();
  ctx.strokeStyle = '#b89a5a'; ctx.lineWidth = s * 0.03;
  if (building) ctx.setLineDash([s * 0.05, s * 0.04]);
  ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = '#d4ba7d'; ctx.fillStyle = '#d4ba7d'; ctx.lineWidth = s * 0.035;
  ctx.beginPath();
  switch (type) {
    case 'farm':
      ctx.moveTo(x, y + r * 0.6); ctx.lineTo(x, y - r * 0.6);
      for (const k of [-0.3, 0, 0.3]) { ctx.moveTo(x, y + k * r); ctx.lineTo(x - r * 0.35, y + k * r - r * 0.3); ctx.moveTo(x, y + k * r); ctx.lineTo(x + r * 0.35, y + k * r - r * 0.3); }
      ctx.stroke(); break;
    case 'lumber_camp':
      ctx.moveTo(x - r * 0.5, y + r * 0.5); ctx.lineTo(x + r * 0.4, y - r * 0.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + r * 0.15, y - r * 0.6); ctx.lineTo(x + r * 0.6, y - r * 0.15); ctx.lineTo(x + r * 0.3, y - r * 0.1); ctx.closePath(); ctx.fill(); break;
    case 'quarry':
      ctx.rect(x - r * 0.5, y, r * 0.45, r * 0.4); ctx.rect(x + r * 0.05, y, r * 0.45, r * 0.4); ctx.rect(x - r * 0.22, y - r * 0.42, r * 0.45, r * 0.4); ctx.stroke(); break;
    case 'iron_mine':
      ctx.moveTo(x - r * 0.4, y + r * 0.5); ctx.lineTo(x + r * 0.3, y - r * 0.3); ctx.moveTo(x - r * 0.1, y - r * 0.55); ctx.quadraticCurveTo(x + r * 0.5, y - r * 0.5, x + r * 0.55, y + r * 0.1); ctx.stroke(); break;
    case 'fishery':
      ctx.ellipse(x - r * 0.05, y, r * 0.42, r * 0.22, 0, 0, Math.PI * 2); ctx.moveTo(x + r * 0.35, y); ctx.lineTo(x + r * 0.6, y - r * 0.2); ctx.lineTo(x + r * 0.6, y + r * 0.2); ctx.closePath(); ctx.stroke(); break;
    default:
      ctx.arc(x, y, r * 0.3, 0, Math.PI * 2); ctx.fill();
  }
}
