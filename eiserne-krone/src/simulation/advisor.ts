// Der Kanzler: leitet aus der Spiellage konkrete, sofort ausführbare Ratschläge ab (Kap. 60 Einstieg, Kap. 58 Hilfen).
// Rein lesend, ohne DOM – die Oberfläche zeigt nur an und springt zum genannten Ziel.
import { buildBlocker, canAfford, recruitBlocker } from '../core/commands';
import { armySize, ownedProvinces, playerRealm, productiveProvinces, realmArmies, realmWars } from '../core/queries';
import type { BuildingType, GameState } from '../core/types';
import { BUILDINGS } from '../data/buildings';
import { LIFE } from '../data/dynasty';
import { ageOf, isAdult } from '../characters/family';
import { successionLine } from '../characters/succession';
import { freeWorkers } from '../economy/labor';
import { estimateYield, realmBalance, realmBuildings } from '../economy/production';
import { findPath } from '../military/pathfinding';
import { COUNCIL, COUNCIL_ORDER } from '../data/politics';
import { councilCandidates, councillor } from '../politics/council';

export type AdviceTarget =
  | { kind: 'build'; tile: number; building: BuildingType }
  | { kind: 'tile'; tile: number; armyId?: string }
  | { kind: 'tab'; tab: 'dynasty' | 'council' | 'economy' | 'war' }
  | { kind: 'endTurn' };

export interface Advice { id: string; urgent: boolean; text: string; action: string; target: AdviceTarget }

/** Bester Bauplatz für einen Gebäudetyp in eigenen Provinzen (höchster geschätzter Ertrag). */
export function bestSite(state: GameState, type: BuildingType): { tile: number; provinceId: string; perMonth: number } | null {
  const realm = playerRealm(state);
  let best: { tile: number; provinceId: string; perMonth: number } | null = null;
  for (const p of productiveProvinces(state, realm.id)) {
    const tiles = BUILDINGS[type].urban ? [p.seatTile] : p.tiles;
    for (const t of tiles) {
      if (buildBlocker(state, realm.id, p.id, t, type)) continue;
      const y = estimateYield(state, realm.id, p.id, t, type).perMonth + (freeWorkers(state, p) >= BUILDINGS[type].workers ? 5 : 0);
      if (!best || y > best.perMonth) best = { tile: t, provinceId: p.id, perMonth: y };
    }
  }
  return best;
}

function foodMonthsLeft(state: GameState): number {
  const realm = playerRealm(state);
  let stock = realm.resources.food;
  for (let m = 0; m < 24; m++) {
    stock += realmBalance(state, realm.id, state.turn + m).net.food;
    if (stock < 0) return m;
  }
  return 99;
}

export function advise(state: GameState): Advice[] {
  const realm = playerRealm(state);
  const out: Advice[] = [];
  if (!realm.alive || state.victory.defeated) return out;
  const bal = realmBalance(state, realm.id);
  const ruler = state.characters[realm.rulerId];
  const building = realmBuildings(state, realm.id).filter((b) => b.buildMonthsLeft > 0).length;
  // 1. Hunger droht
  const months = foodMonthsLeft(state);
  if (months < 8) {
    const farm = bestSite(state, 'farm');
    const fish = bestSite(state, 'fishery');
    const site = farm && (!fish || farm.perMonth >= fish.perMonth) ? { ...farm, type: 'farm' as const } : fish ? { ...fish, type: 'fishery' as const } : null;
    if (site && canAfford(realm.resources, BUILDINGS[site.type].cost)) {
      out.push({ id: 'food', urgent: months < 4, action: 'Bauplatz zeigen', target: { kind: 'build', tile: site.tile, building: site.type },
        text: `Majestät, die Kornkammern reichen nur noch ${months} ${months === 1 ? 'Mond' : 'Monde'}. Ein ${BUILDINGS[site.type].name} in ${state.provinces[site.provinceId].name} brächte etwa ${site.perMonth} Nahrung im Monat.` });
    } else {
      out.push({ id: 'food-buy', urgent: months < 4, action: 'Zum Markt', target: { kind: 'tab', tab: 'economy' },
        text: `Majestät, in ${months} ${months === 1 ? 'Mond' : 'Monden'} hungert das Volk. Kauft Getreide auf dem Markt, bis neue Höfe stehen.` });
    }
  }
  // 2. Schatzkammer blutet
  if (bal.net.gold < 0 && realm.resources.gold < -bal.net.gold * 6) {
    out.push({ id: 'gold', urgent: true, action: 'Zur Wirtschaft', target: { kind: 'tab', tab: 'economy' },
      text: `Die Schatzkammer verliert ${-bal.net.gold} Gold im Monat. Ein Markt, weniger Soldaten oder der Verkauf von Holz und Stein würden helfen.` });
  }
  // 3. Feind in der Nähe
  const occupied = ownedProvinces(state, realm.id).find((p) => p.controllerId !== realm.id);
  if (realmWars(state, realm.id).length && occupied) {
    out.push({ id: 'liberate', urgent: true, action: 'Provinz zeigen', target: { kind: 'tile', tile: occupied.seatTile },
      text: `Der Feind hält ${occupied.name} besetzt! Führt eine Armee zum Verwaltungssitz, um die Provinz zu befreien.` });
  }
  // 4. Erbfolge
  if (successionLine(state, realm).length === 0) {
    out.push({ id: 'heir', urgent: ageOf(state, ruler) > 45, action: 'Zur Dynastie', target: { kind: 'tab', tab: 'dynasty' },
      text: `Das Haus hat keinen Erben. Stirbt ${ruler.firstName}, erlischt die Dynastie. ${ruler.spouseId ? 'Betet um Nachwuchs – und verheiratet Eure Verwandten.' : 'Eine Heirat ist dringend geboten.'}` });
  }
  // 5. Erste Schritte und ruhende Hände
  const built = realmBuildings(state, realm.id).length;
  if (built <= 4 && building === 0 && state.turn < 24) {
    const site = bestSite(state, 'farm');
    if (site) out.push({ id: 'first-build', urgent: false, action: 'Bauplatz zeigen', target: { kind: 'build', tile: site.tile, building: 'farm' },
      text: `Willkommen auf dem Thron. Euer Volk braucht Brot: Ein Bauernhof auf fruchtbarem Boden in ${state.provinces[site.provinceId].name} brächte etwa ${site.perMonth} Nahrung im Monat.` });
  }
  const idleProvince = productiveProvinces(state, realm.id).find((p) => freeWorkers(state, p) >= 35);
  if (idleProvince && building < 2 && !out.some((o) => o.id === 'first-build')) {
    const prefs: BuildingType[] = realm.resources.wood < 200 ? ['lumber_camp', 'farm', 'quarry', 'fishery'] : ['farm', 'quarry', 'lumber_camp', 'fishery', 'iron_mine'];
    for (const type of prefs) {
      const sites = idleProvince.tiles.filter((t) => !buildBlocker(state, realm.id, idleProvince.id, t, type));
      if (!sites.length || !canAfford(realm.resources, BUILDINGS[type].cost)) continue;
      const tile = sites.sort((a, b) => estimateYield(state, realm.id, idleProvince.id, b, type).perMonth - estimateYield(state, realm.id, idleProvince.id, a, type).perMonth)[0];
      out.push({ id: 'idle', urgent: false, action: 'Bauplatz zeigen', target: { kind: 'build', tile, building: type },
        text: `In ${idleProvince.name} ruhen ${freeWorkers(state, idleProvince)} Hände ohne Arbeit. Ein ${BUILDINGS[type].name} gäbe ihnen Lohn und Brot.` });
      break;
    }
  }
  // 6. Herrenloses Land nehmen
  const armies = realmArmies(state, realm.id).filter((a) => a.path.length === 0);
  if (realmWars(state, realm.id).length === 0 && armies.length) {
    let best: { army: string; tile: number; name: string; garrison: number; len: number } | null = null;
    for (const p of Object.values(state.provinces)) {
      if (p.ownerId || !realm.explored.includes(p.seatTile)) continue;
      for (const a of armies) {
        if (armySize(a) < p.neutralGarrison * 1.6 + 8) continue;
        const path = findPath(state, realm.id, a.tile, p.seatTile);
        if (path && path.length && (!best || path.length < best.len)) best = { army: a.id, tile: a.tile, name: p.name, garrison: p.neutralGarrison, len: path.length };
      }
    }
    if (best) {
      out.push({ id: 'expand', urgent: false, action: 'Armee zeigen', target: { kind: 'tile', tile: best.tile, armyId: best.army },
        text: `${best.name} ist herrenlos und wird nur von ${best.garrison} Bauern verteidigt. Schickt Eure Truppen – hält die Armee den Verwaltungssitz, gehört das Land Euch.` });
    } else if (realm.resources.gold >= 60) {
      const cap = state.provinces[realm.capitalProvinceId];
      if (!recruitBlocker(state, realm.id, cap.id, 'militia', 20)) {
        out.push({ id: 'recruit', urgent: false, action: 'Hauptstadt zeigen', target: { kind: 'tile', tile: cap.seatTile },
          text: 'Unser Heer ist zu schwach, um neues Land zu nehmen. Hebt in der Hauptstadt Milizen aus – doch bedenkt: jeder Soldat fehlt auf dem Feld.' });
      }
    }
  }
  // 7. Hof und Dynastie
  if (isAdult(state, ruler) && !ruler.ambition) {
    out.push({ id: 'ambition', urgent: false, action: 'Zur Dynastie', target: { kind: 'tab', tab: 'dynasty' },
      text: `${ruler.firstName} verfolgt noch kein großes Ziel. Eine Ambition bringt Ruhm und Legitimität, wenn sie erfüllt wird.` });
  }
  const pupil = Object.values(state.characters).find((c) => c.alive && c.courtId === realm.id && c.dynastyId === ruler.dynastyId && !c.education
    && ageOf(state, c) >= LIFE.educationStart && ageOf(state, c) < LIFE.adultAge);
  if (pupil) {
    out.push({ id: 'educate', urgent: false, action: 'Zur Dynastie', target: { kind: 'tab', tab: 'dynasty' },
      text: `${pupil.firstName} ist alt genug für eine Erziehung. Bestimmt, worin ${pupil.gender === 'female' ? 'sie' : 'er'} unterwiesen wird.` });
  }
  // 8. Königlicher Rat
  const empty = COUNCIL_ORDER.find((r) => !councillor(state, realm, r) && councilCandidates(state, realm, r).length);
  if (empty) {
    out.push({ id: 'council', urgent: false, action: 'Zum Rat', target: { kind: 'tab', tab: 'council' },
      text: `Das Amt des ${COUNCIL[empty].gen} ist unbesetzt. Ein fähiger Kopf an dieser Stelle wirkt jeden Monat.` });
  } else if (realm.council.chancellor && !realm.chancellorTask && Object.values(state.realms).some((r) => r.alive && r.id !== realm.id)) {
    out.push({ id: 'chancellor-task', urgent: false, action: 'Zum Rat', target: { kind: 'tab', tab: 'council' },
      text: 'Euer Kanzler sitzt untätig bei Hofe. Entsendet ihn an einen fremden Hof, damit er die Beziehungen pflegt.' });
  }
  out.push({ id: 'wait', urgent: false, action: 'Monat beenden', target: { kind: 'endTurn' },
    text: building ? `Die Bauleute sind am Werk (${building} ${building === 1 ? 'Auftrag' : 'Aufträge'}). Lasst die Zeit voranschreiten.` : 'Das Reich ist bestellt. Lasst die Zeit voranschreiten.' });
  return out.sort((a, b) => Number(b.urgent) - Number(a.urgent));
}
