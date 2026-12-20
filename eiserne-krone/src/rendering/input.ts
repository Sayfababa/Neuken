// Touch- und Maussteuerung der Karte: Verschieben, Pinch-Zoom, Tippen, Doppeltippen, langes Drücken.
import type { MapRenderer } from './map';

export interface MapInputHandlers {
  onTap(tile: number | null): void;
  onLongPress(tile: number | null): void;
}

export function attachMapInput(r: MapRenderer, el: HTMLElement, h: MapInputHandlers): () => void {
  const pts = new Map<number, { x: number; y: number }>();
  let start: { x: number; y: number; t: number } | null = null;
  let moved = false;
  let pinch: { d: number; zoom: number; wx: number; wy: number } | null = null;
  let longTimer = 0;
  let lastTap = { t: 0, x: 0, y: 0 };
  const local = (e: PointerEvent) => { const b = el.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };

  const zoomAt = (sx: number, sy: number, zoom: number) => {
    const before = r.screenToWorld(sx, sy);
    r.cam.zoom = zoom;
    r.clampCam();
    const after = r.screenToWorld(sx, sy);
    r.cam.x += before.x - after.x;
    r.cam.y += before.y - after.y;
    r.clampCam();
    r.requestDraw();
  };

  const down = (e: PointerEvent) => {
    el.setPointerCapture(e.pointerId);
    const p = local(e);
    pts.set(e.pointerId, p);
    if (pts.size === 1) {
      start = { ...p, t: performance.now() };
      moved = false;
      window.clearTimeout(longTimer);
      longTimer = window.setTimeout(() => { if (!moved && pts.size === 1) { moved = true; h.onLongPress(r.tileAt(p.x, p.y)); } }, 550);
    } else if (pts.size === 2) {
      window.clearTimeout(longTimer);
      const [a, b] = [...pts.values()];
      const mid = r.screenToWorld((a.x + b.x) / 2, (a.y + b.y) / 2);
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: r.cam.zoom, wx: mid.x, wy: mid.y };
      moved = true;
    }
  };

  const move = (e: PointerEvent) => {
    const prev = pts.get(e.pointerId);
    if (!prev) return;
    const p = local(e);
    pts.set(e.pointerId, p);
    if (pts.size === 2 && pinch) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      r.cam.zoom = pinch.zoom * (d / Math.max(1, pinch.d));
      r.clampCam();
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const now = r.screenToWorld(mx, my);
      r.cam.x += pinch.wx - now.x;
      r.cam.y += pinch.wy - now.y;
      r.clampCam();
      r.requestDraw();
      return;
    }
    if (start && Math.hypot(p.x - start.x, p.y - start.y) > 8) moved = true;
    if (moved && pts.size === 1) {
      r.cam.x -= (p.x - prev.x) / r.cam.zoom;
      r.cam.y -= (p.y - prev.y) / r.cam.zoom;
      r.clampCam();
      r.requestDraw();
    }
  };

  const up = (e: PointerEvent) => {
    const p = pts.get(e.pointerId);
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    window.clearTimeout(longTimer);
    if (!p || pts.size > 0 || moved || !start) return;
    const now = performance.now();
    if (now - lastTap.t < 320 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 30) {
      zoomAt(p.x, p.y, Math.min(3, r.cam.zoom * 1.8));
      lastTap = { t: 0, x: 0, y: 0 };
      return;
    }
    lastTap = { t: now, x: p.x, y: p.y };
    h.onTap(r.tileAt(p.x, p.y));
  };

  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    const b = el.getBoundingClientRect();
    zoomAt(e.clientX - b.left, e.clientY - b.top, r.cam.zoom * Math.exp(-e.deltaY * 0.0015));
  };

  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', wheel, { passive: false });
  return () => {
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    el.removeEventListener('wheel', wheel);
  };
}
