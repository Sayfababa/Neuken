// Aufruf: npm run sim -- [runden] [seeds] [form]
// Beispiel: npm run sim -- 120 8 continent
import { simulate } from '../src/simulation/headless';
import type { WorldShape } from '../src/core/types';

const args = process.argv.slice(2).filter((a) => a !== '--');
const turns = Number(args[0] ?? 100);
const seeds = Number(args[1] ?? 6);
const shapes: WorldShape[] = args[2] ? [args[2] as WorldShape] : ['continent', 'inland_sea', 'mountainous', 'forested', 'coastal'];

let failures = 0;
for (const shape of shapes) {
  for (let i = 1; i <= seeds; i++) {
    const m = simulate(`sim-${i}`, turns, shape);
    if (m.invariantErrors.length) failures++;
    const realms = m.realms.map((r) => `${r.name}:${r.alive ? '' : '†'}P${r.provinces}/B${r.population}/S${r.soldiers}/G${r.gold}/N${r.food}/St${Math.round(r.stability)}`).join(' ');
    const ch = m.characters;
    console.log(`  Charaktere lebend ${ch.alive}/gesamt ${ch.total}, Thronwechsel ${ch.successions}, Regentschaften ${ch.regencies}, Hochzeiten ${ch.marriages}${ch.defeated ? `, Ende: ${ch.defeated}` : ''}`);
    console.log(`${shape} ${m.seed} T${m.turns} ${m.msPerTurn.toFixed(1)}ms/R ${Math.round(m.saveBytes / 1024)}KB Kriege${m.wars} Schl${m.battles} Annex${m.annexations} Fried${m.peace} frei${m.neutralLeft} Mangel${m.foodShortageRealmMonths} | ${realms}`);
    const po = m.politics;
    console.log(`  Verträge aktiv [${po.treaties}] geschlossen ${po.signed} gekündigt ${po.broken} Bündnis-Chronik ${po.allianceWars} laufende Kriegsziele [${po.goals}] Rat ${po.councilFilled}`);
    for (const e of m.invariantErrors.slice(0, 5)) console.log('  FEHLER', e);
  }
}
console.log(failures ? `${failures} Läufe mit Invariantenfehlern` : 'Alle Läufe ohne Invariantenfehler');
process.exit(failures ? 1 : 0);
