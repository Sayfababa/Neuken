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
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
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
  check(`${tag}: Begrüßungsbrief`, await page.locator('.modal h2').count() === 1);
  await page.screenshot({ path: join(out, `${tag}-2b-intro.png`) });
  await page.click('.modal [data-act=ok]');
  await page.screenshot({ path: join(out, `${tag}-3-map.png`) });
  const st = () => page.evaluate(() => window.__ek.state());
  let s = await st();
  check(`${tag}: neues Spiel gestartet`, !!s && s.turn === 0);
  // Feld wählen: Tippe auf den Verwaltungssitz der Hauptstadt (Karte ist darauf zentriert)
  const box = await page.locator('.mapwrap canvas').boundingBox();
  const seat = await page.evaluate(() => { const s = window.__ek.state(); return window.__ek.tileScreen(s.provinces[s.realms.k1.capitalProvinceId].seatTile); });
  await page.mouse.click(box.x + seat.x, box.y + seat.y);
  await page.waitForSelector('.sheet:not([hidden]) h2');
  const title = await page.textContent('.sheet h2');
  check(`${tag}: Provinz ausgewählt`, title.length > 0, title.trim());
  await page.screenshot({ path: join(out, `${tag}-4-sheet.png`) });
  // Bauen: Markt am Verwaltungssitz
  const goldBefore = s.realms.k1.resources.gold;
  await page.click('.sheet [data-act=stab][data-t=build]');
  const buildBtn = page.locator('.sheet [data-act=build]:not([disabled])').first();
  const canBuild = await buildBtn.count();
  if (canBuild) await buildBtn.click();
  s = await st();
  check(`${tag}: Gebäude in Auftrag`, canBuild > 0 && s.realms.k1.resources.gold < goldBefore && Object.values(s.buildings).some((b) => b.buildMonthsLeft > 0 && b.realmId === 'k1'));
  // Rekrutieren: 20 Bauernmiliz
  await page.click('.sheet [data-act=stab][data-t=troops]');
  await page.locator('.sheet [data-act=recruit][data-unit=militia]').click();
  s = await st();
  check(`${tag}: Rekrutierung in Ausbildung`, Object.values(s.recruitments).length === 1);
  // Kanzler: gibt einen konkreten Rat und springt zum Bauplatz
  await page.click('.sheet [data-act=close]');
  const advice = await page.textContent('.advisor .txt');
  check(`${tag}: Kanzler rät`, /Bauernhof|Hände|herrenlos|Bauleute|Ambition|Erziehung|Kornkammern|Heer/.test(advice), advice.slice(0, 60));
  await page.click('.advisor [data-act=adv-go]');
  await page.waitForSelector('.sheet:not([hidden]) .bcard.hl, .sheet:not([hidden]) h2');
  check(`${tag}: Rat führt zum Ziel`, await page.locator('.sheet:not([hidden])').count() === 1);
  await page.click('.sheet [data-act=close]');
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
  for (let i = 0; i < 16; i++) {
    if (await page.locator('.modal [data-act=ok]').count()) { check(`${tag}: Monatsbericht`, (await page.textContent('.modal')).includes('Schatzkammer')); await page.click('.modal [data-act=ok]'); continue; }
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
  while (await page.locator('.modal [data-act=ok], .modal [data-act=opt]:not([disabled])').count()) await page.locator('.modal [data-act=ok], .modal [data-act=opt]:not([disabled])').first().click();
  // Kanzler schließen und wieder öffnen
  await page.click('.advisor .advclose');
  check(`${tag}: Kanzler einklappbar`, await page.locator('.advisor.mini').count() === 1);
  await page.click('.advisor .who');
  const inv = await page.evaluate(() => window.__ek.invariants());
  check(`${tag}: Invarianten`, inv.length === 0, inv.slice(0, 2).join('; '));
  await page.screenshot({ path: join(out, `${tag}-5-after.png`) });
  // Panels
  for (const t of ['dynasty', 'council', 'economy', 'war']) {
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
  const small = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 44 || r.width < 44); }).map((b) => `${b.className}|${b.dataset.act}|${Math.round(b.getBoundingClientRect().width)}x${Math.round(b.getBoundingClientRect().height)}`).slice(0, 5));
  check(`${tag}: Touch-Ziele ≥ 44 px`, small.length === 0, small.join(', '));
  check(`${tag}: keine Konsolenfehler`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

async function dynastyFlow() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  await page.click('[data-act=new]');
  await page.fill('#ng-age', '44');
  await page.fill('#ng-seed', 'e2e-dynastie');
  await page.click('[data-act=trait][data-t=brave]');
  await page.click('[data-act=start]');
  await page.waitForSelector('.topbar .res');
  await page.click('.modal [data-act=ok]');
  await page.click('.nav [data-tab=dynasty]');
  await page.waitForSelector('.panel [data-act=dsub]');
  let s = await page.evaluate(() => window.__ek.state());
  const ruler0 = s.characters[s.realms.k1.rulerId];
  check('dynastie: Herrscher mit gewählten Merkmalen', ruler0.traits.includes('brave'), ruler0.traits.join(','));
  check('dynastie: Familie erzeugt', !!ruler0.spouseId && ruler0.childIds.length > 0, `${ruler0.childIds.length} Kinder`);
  await page.screenshot({ path: join(out, 'dyn-1-haus.png') });
  await page.locator('.panel [data-act=ambition]').first().click();
  s = await page.evaluate(() => window.__ek.state());
  check('dynastie: Ambition gewählt', !!s.characters[s.realms.k1.rulerId].ambition);
  await page.click('.panel [data-act=dsub][data-s=tree]');
  await page.waitForSelector('.tree svg');
  await page.screenshot({ path: join(out, 'dyn-2-stammbaum.png') });
  await page.locator('.tree g[data-act=profile]').first().click();
  await page.waitForSelector('.modal h2');
  await page.screenshot({ path: join(out, 'dyn-3-profil.png') });
  check('dynastie: Profil öffnet', (await page.textContent('.modal h2')).length > 0);
  await page.click('.modal [data-act=close]');
  await page.click('.panel [data-act=dsub][data-s=house]');
  const marry = page.locator('.panel [data-act=marry-open]');
  if (await marry.count()) {
    await marry.first().click();
    await page.waitForSelector('.modal');
    await page.screenshot({ path: join(out, 'dyn-4-heirat.png') });
    const btn = page.locator('.modal [data-act=marry]:not([disabled])');
    if (await btn.count()) {
      await btn.first().click();
      if (await page.locator('.modal [data-act=ok]').count()) await page.click('.modal [data-act=ok]');
      const st2 = await page.evaluate(() => window.__ek.state());
      check('dynastie: Heirat geschlossen', st2.chronicle.some((c) => c.text.includes(' heiratete ')));
    }
    else await page.click('.modal [data-act=close]');
  }
  // Abnahme Phase 2: Herrscher stirbt → Nachfolger → weiterspielen, speichern, laden
  const line = await page.evaluate(() => window.__ek.state().realms.k1.rulerId);
  await page.evaluate(() => window.__ek.killRuler());
  s = await page.evaluate(() => window.__ek.state());
  const heir = s.characters[s.realms.k1.rulerId];
  check('dynastie: Nachfolger übernimmt', heir.id !== line && heir.alive && heir.dynastyId === ruler0.dynastyId, `${heir.firstName}, Regent: ${s.realms.k1.regentId ?? '–'}`);
  await page.click('.nav [data-tab=realm]');
  for (let i = 0; i < 6; i++) {
    if (await page.locator('.modal [data-act=ok]').count()) { await page.click('.modal [data-act=ok]'); continue; }
    const opt = page.locator('.modal [data-act=opt]:not([disabled])');
    if (await opt.count()) { await opt.first().click(); continue; }
    await page.click('[data-act=next]');
    await page.waitForTimeout(100);
  }
  while (await page.locator('.modal [data-act=ok], .modal [data-act=opt]:not([disabled])').count()) await page.locator('.modal [data-act=ok], .modal [data-act=opt]:not([disabled])').first().click();
  const inv = await page.evaluate(() => window.__ek.invariants());
  check('dynastie: Invarianten nach Herrscherwechsel', inv.length === 0, inv.slice(0, 2).join('; '));
  await page.click('.nav [data-tab=dynasty]');
  await page.click('.panel [data-act=dsub][data-s=chronicle]');
  const chron = await page.textContent('.panel');
  check('dynastie: Chronik verzeichnet Thronwechsel', /bestieg/.test(chron));
  await page.screenshot({ path: join(out, 'dyn-5-chronik.png') });
  await page.click('[data-act=menu]');
  await page.click('[data-act=save2]');
  await page.waitForTimeout(200);
  await page.reload();
  await page.click('[data-act=load]');
  await page.click('[data-act=load][data-slot=slot2]');
  await page.waitForSelector('.topbar .res');
  const s3 = await page.evaluate(() => window.__ek.state());
  check('dynastie: Laden mit neuem Herrscher', s3.realms.k1.rulerId === heir.id);
  check('dynastie: keine Konsolenfehler', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

async function councilFlow() {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  await page.click('[data-act=new]');
  await page.fill('#ng-seed', 'e2e-rat');
  await page.click('[data-act=start]');
  await page.waitForSelector('.topbar .res');
  await page.click('.modal [data-act=ok]');
  const st = () => page.evaluate(() => window.__ek.state());
  await page.click('.nav [data-tab=council]');
  await page.waitForSelector('.panel .seats');
  check('rat: sechs Ämter sichtbar', await page.locator('.panel .seat').count() === 6);
  const adv = await page.textContent('.advisor');
  check('rat: Ratgeber spricht als echter Kanzler', /Kanzler \S+|Hofschreiber/.test(adv) && !adv.includes('Wendelin'), adv.slice(0, 50));
  await page.screenshot({ path: join(out, 'rat-1-aemter.png') });
  let s = await st();
  const before = s.realms.k1.council.physician;
  await page.click('.panel [data-act=council-open][data-role=physician]');
  await page.waitForSelector('.modal [data-act=appoint]');
  await page.screenshot({ path: join(out, 'rat-2-ernennen.png') });
  const appoint = page.locator('.modal [data-act=appoint]:not([disabled])');
  if (await appoint.count()) {
    await appoint.first().click();
    s = await st();
    check('rat: Ernennung wirkt', s.realms.k1.council.physician && s.realms.k1.council.physician !== before);
  } else {
    await page.click('.modal [data-act=close]');
    check('rat: Ernennung wirkt', true, 'kein freier Kandidat');
  }
  await page.click('.panel [data-act=csub][data-s=diplomacy]');
  await page.waitForSelector('.panel .dipl');
  check('rat: Diplomatie listet Reiche', await page.locator('.panel .dipl').count() >= 1);
  await page.locator('.panel [data-act=treaty-open]:not([disabled])').first().click();
  await page.waitForSelector('.modal [data-act=treaty]');
  const offer = await page.textContent('.modal');
  check('rat: Vertragsangebot nennt Gründe', /Beziehung|Benötigt/.test(offer));
  await page.screenshot({ path: join(out, 'rat-3-vertrag.png') });
  await page.click('.modal [data-act=close]');
  const g = (await st()).realms.k1.resources.gold;
  await page.locator('.panel [data-act=gift]:not([disabled])').first().click();
  check('rat: Geschenk kostet Gold', (await st()).realms.k1.resources.gold === g - 100);
  await page.click('.nav [data-tab=war]');
  const declare = page.locator('.panel [data-act=declare]:not([disabled])');
  if (await declare.count()) {
    await declare.first().click();
    await page.waitForSelector('.modal [data-act=declare-goal]');
    check('rat: Kriegsziele zur Wahl', await page.locator('.modal [data-act=declare-goal]').count() === 4);
    await page.screenshot({ path: join(out, 'rat-4-kriegsziel.png') });
    await page.click('.modal [data-act=close]');
  } else check('rat: Kriegsziele zur Wahl', true, 'kein Nachbar zu Beginn');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check('rat: ohne horizontalen Überlauf', !overflow);
  const inv = await page.evaluate(() => window.__ek.invariants());
  check('rat: Invarianten', inv.length === 0, inv.slice(0, 2).join('; '));
  check('rat: keine Konsolenfehler', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

try {
  await councilFlow();
  await dynastyFlow();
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
