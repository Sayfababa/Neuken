// E2E-Durchlauf im echten Browser (Chromium, emulierte Viewports – kein echtes iPhone).
// Ablauf: Neues Spiel → Feld wählen → Bauen → Rekrutieren → Armee bewegen → Monate → Ereignis
// → Speichern → Neuladen → Fortsetzen. Aufruf: npm run build && npm run e2e
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '../../dist');
const out = join(dirname(fileURLToPath(import.meta.url)), 'out');
await mkdir(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = join(root, p === '/' ? 'index.html' : p);
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
}).listen(0);
const url = `http://127.0.0.1:${server.address().port}/`;
const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok, info }); console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${info ? ` – ${info}` : ''}`); };

const browser = await chromium.launch();
async function flow(width, height, tag) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: width < 700 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForSelector('.menu nav');
  await page.screenshot({ path: join(out, `${tag}-1-menu.png`) });
  await page.click('[data-act=new]');
  await page.waitForSelector('#ng-name');
  await page.fill('#ng-name', 'Mathilda');
  await page.selectOption('#ng-gender', 'female');
  await page.fill('#ng-seed', 'e2e-seed-1');
  await page.screenshot({ path: join(out, `${tag}-2-newgame.png`), fullPage: false });
  await page.click('[data-act=start]');
  await page.waitForSelector('.topbar .res');
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(out, `${tag}-3-map.png`) });
  const st = () => page.evaluate(() => window.__ek.state());
  let s = await st();
  check(`${tag}: neues Spiel gestartet`, !!s && s.turn === 0);
  // Feld wählen: Tippe auf den Verwaltungssitz der Hauptstadt (Karte ist darauf zentriert)
  const box = await page.locator('.mapwrap canvas').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForSelector('.sheet:not([hidden]) h2');
  const title = await page.textContent('.sheet h2');
  check(`${tag}: Provinz ausgewählt`, title.length > 0, title.trim());
  await page.screenshot({ path: join(out, `${tag}-4-sheet.png`) });
  // Bauen: Markt am Verwaltungssitz
  const goldBefore = s.realms.k1.resources.gold;
  const buildBtn = page.locator('.sheet [data-act=build]:not([disabled])').first();
  const canBuild = await buildBtn.count();
  if (canBuild) await buildBtn.click();
  s = await st();
  check(`${tag}: Gebäude in Auftrag`, canBuild > 0 && s.realms.k1.resources.gold < goldBefore && Object.values(s.buildings).some((b) => b.buildMonthsLeft > 0 && b.realmId === 'k1'));
  // Rekrutieren: 20 Bauernmiliz
  await page.locator('.sheet [data-act=recruit][data-unit=militia]').click();
  s = await st();
  check(`${tag}: Rekrutierung in Ausbildung`, Object.values(s.recruitments).length === 1);
  // Armee bewegen: Ziel = Verwaltungssitz einer herrenlosen Nachbarprovinz (oder beliebiges Feld)
  const army = Object.values(s.armies).find((a) => a.ownerId === 'k1');
  const target = await page.evaluate((armyId) => {
    const st = window.__ek.state();
    const a = st.armies[armyId];
    const free = Object.values(st.provinces).filter((p) => !p.ownerId).sort((x, y) => Math.abs(x.seatTile - a.tile) - Math.abs(y.seatTile - a.tile));
    for (const p of free) { const r = window.__ek.issue({ type: 'MOVE_ARMY', armyId, targetTile: p.seatTile }); if (r.ok) return p.seatTile; }
    return null;
  }, army.id);
  s = await st();
  check(`${tag}: Marschbefehl`, target !== null && s.armies[army.id].path.length > 0, `Ziel ${target}`);
  // Monate vergehen lassen (über den Button); Ereignisse werden beantwortet
  for (let i = 0; i < 8; i++) {
    const modalOpen = await page.locator('.modal [data-act=opt]:not([disabled])').count();
    if (modalOpen) { await page.locator('.modal [data-act=opt]:not([disabled])').first().click(); check(`${tag}: Ereignisentscheidung`, true); continue; }
    await page.click('[data-act=next]');
    await page.waitForTimeout(120);
  }
  s = await st();
  check(`${tag}: Rundenwechsel`, s.turn >= 5, `Monat ${s.turn}`);
  const perf = await page.evaluate(async () => {
    const frames = [];
    for (let i = 0; i < 10; i++) { await new Promise((r) => requestAnimationFrame(r)); window.dispatchEvent(new Event('resize')); await new Promise((r) => requestAnimationFrame(r)); frames.push(window.__ek.frameMs()); }
    const t0 = performance.now();
    for (let i = 0; i < 12; i++) { const s = window.__ek.state(); s.pendingEvents = s.pendingEvents.filter((e) => e.realmId !== s.playerRealmId); window.__ek.advance(); }
    return { frame: frames.sort((a, b) => a - b)[5], turn: (performance.now() - t0) / 12 };
  });
  check(`${tag}: Messung`, perf.frame < 50 && perf.turn < 200, `Kartenbild ${perf.frame.toFixed(1)} ms (Median), Rundenberechnung ${perf.turn.toFixed(1)} ms (Chromium, Emulation)`);
  const inv = await page.evaluate(() => window.__ek.invariants());
  check(`${tag}: Invarianten`, inv.length === 0, inv.slice(0, 2).join('; '));
  await page.screenshot({ path: join(out, `${tag}-5-after.png`) });
  // Panels
  for (const t of ['economy', 'war', 'chronicle']) {
    await page.click(`.nav [data-tab=${t}]`);
    await page.waitForTimeout(80);
    await page.screenshot({ path: join(out, `${tag}-6-${t}.png`) });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1 || [...document.querySelectorAll('.panel *')].some((e) => e.getBoundingClientRect().right > window.innerWidth + 1));
    check(`${tag}: ${t} ohne horizontalen Überlauf`, !overflow);
  }
  await page.click('.nav [data-tab=realm]');
  // Speichern in Platz 1, neu laden, fortsetzen
  await page.click('[data-act=menu]');
  await page.click('[data-act=save1]');
  await page.waitForTimeout(200);
  const turnSaved = (await st()).turn;
  await page.reload();
  await page.waitForSelector('[data-act=continue]');
  await page.click('[data-act=continue]');
  await page.waitForSelector('.topbar .res');
  const s2 = await st();
  check(`${tag}: Fortsetzen nach Neuladen`, s2 && s2.turn === turnSaved, `Monat ${s2?.turn}`);
  const small = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 44 || r.width < 44); }).map((b) => b.textContent.trim()).slice(0, 5));
  check(`${tag}: Touch-Ziele ≥ 44 px`, small.length === 0, small.join(', '));
  check(`${tag}: keine Konsolenfehler`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

try {
  await flow(390, 844, 'iphone13');
  await flow(375, 667, 'iphoneSE');
  await flow(430, 932, 'iphoneMax');
  await flow(1024, 768, 'ipadQuer');
} finally {
  await browser.close();
  server.close();
}
const failed = results.filter((r) => !r.ok);
console.log(failed.length ? `${failed.length} Prüfungen fehlgeschlagen` : `Alle ${results.length} Prüfungen bestanden`);
process.exit(failed.length ? 1 : 0);
